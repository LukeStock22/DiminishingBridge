import { playEvidence } from './opponents.js'
import { neuralPlay } from './card-policy.js'
import playModel from './play-weights.js'
import { legal, winner } from './rules.js'
import { chooseCard, observations } from './strategy.js'

// Experimental replacement for playEvidence. Never give a past actor a
// present-day public state or another seat's cards when replaying its choice.
export function replayEvidence(view, levels, styles) {
  const history = [...view.played, ...view.trick]
  const count = levels.length
  const won = levels.map(() => 0)
  const clues = []
  for (let i = 0; i < history.length; i++) {
    const { seat, card } = history[i]
    const pile = history.slice(i - (i % count), i)
    if (seat !== view.me) {
      const later = history
        .slice(i)
        .filter((p) => p.seat === seat)
        .map((p) => p.card)
      const info = observations(count, history.slice(0, i))
      const ctx = { seat, calls: view.calls, won: [...won], info }
      clues.push({ seat, card, pile, later, ctx })
    }
    if (pile.length === count - 1) won[winner([...pile, history[i]]).seat]++
  }
  const recent = clues.slice(-12)
  return (hands) => {
    let logWeight = 0
    for (const { seat, card, pile, later, ctx } of recent) {
      const hand = later.concat(hands[seat]).sort((a, b) => a - b)
      const n = legal(hand, pile).length
      if (n === 1) continue
      const needed = ctx.calls[seat] - ctx.won[seat]
      const formula = chooseCard(hand, pile, needed, count, () => 0.5, false, ctx)
      const strong = count >= 3 ? styles[seat].strong : 0
      const neural = strong ? neuralPlay(hand, pile, ctx, playModel) : null
      const support = (1 - strong) * (formula === card) + strong * (neural === card)
      // Leave room for surprising plays. Temper correlated decisions so one
      // unlikely choice cannot eliminate an otherwise plausible allocation.
      logWeight += Math.log(0.35 / n + 0.65 * support)
    }
    return Math.exp(0.4 * logWeight)
  }
}

// Only public signals set trust. Avoid deciding a player is "random" because
// the particular hypothetical hand being evaluated makes their move unlikely.
export function replayTrust(view) {
  const excess = Math.abs(view.calls.reduce((s, v) => s + v, 0) - view.size)
  const imbalance = Math.max(0, excess - 1) / Math.sqrt(view.size)
  const rivals = view.profiles?.filter((_, i) => i !== view.me) ?? []
  const unreliable =
    rivals.reduce((sum, p) => {
      // A deliberate player may still be forced to win. Shrink small histories.
      const misses = Math.max(0, 0.45 * p.rounds - p.exact) / (p.rounds + 4)
      const pushes = Math.max(0, p.overtakes - 0.3 * p.onTarget) / (p.onTarget + 5)
      return sum + misses + pushes
    }, 0) / Math.max(1, rivals.length)
  return 1 / (1 + imbalance ** 2 + 5 * unreliable)
}

export function adaptiveEvidence(view, levels, styles) {
  const trust = replayTrust(view)
  const replay = replayEvidence(view, levels, styles)
  const original = playEvidence(view, levels, styles)
  return (hands) => replay(hands) ** trust * original(hands) ** (1 - trust)
}
