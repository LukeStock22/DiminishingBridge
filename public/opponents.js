import ratios from './style-weights.js'
import { beats, legal, suit, winner } from './rules.js'

export function emptyProfile() {
  return { logOdds: 0, rounds: 0, exact: 0, miss: 0, voidPlays: 0, ruffs: 0, onTarget: 0, overtakes: 0 }
}

// Never inspect a player's unplayed cards, even to decide if a play was forced.
export function recordPlay(p, trick, card, need) {
  if (!trick.length) return
  if (need === 0) {
    p.onTarget++
    if (beats(card, winner(trick).card)) p.overtakes++
  }
  if (suit(card) !== suit(trick[0].card) && suit(trick[0].card) !== 3) {
    p.voidPlays++
    if (suit(card) === 3) p.ruffs++
  }
}
export function recordRound(p, call, won, count, size) {
  const row = ratios[count + '-' + size]
  if (row) p.logOdds += row[Math.min(call, 6) * 2 + Number(call === won)]
  p.rounds++
  p.exact += Number(call === won)
  p.miss += Math.sign(call - won)
}

export function style(p) {
  // Shrink noisy observations toward a common prior in short games.
  return {
    strong: p ? 0.05 + 0.9 / (1 + Math.exp(-0.8 * p.logOdds)) : 0.5,
    shift: p ? p.miss / (p.rounds + 6) : 0,
    ruff: p ? (p.ruffs + 3) / (p.voidPlays + 6) : 0.5,
    push: p ? (p.overtakes + 1) / (p.onTarget + 6) : 1 / 6,
  }
}

// Reconstruct each observed hand in reverse. Conditional on a proposed
// allocation, would the player have had a choice to win or duck?
export function playEvidence(view, levels, styles) {
  const history = [...view.played, ...view.trick]
  if (!history.length) return () => 1
  const count = levels.length,
    past = view.won.slice(),
    clues = []
  for (let end = history.length; end > 0 && clues.length < 6;) {
    const start = Math.floor((end - 1) / count) * count
    const pile = history.slice(start, end)
    if (pile.length === count) past[winner(pile).seat]--
    for (let i = pile.length - 1; i >= 1; i--) {
      const { seat, card } = pile[i]
      if (seat === view.me) continue
      const before = pile.slice(0, i),
        best = winner(before).card
      const need = view.calls[seat] - past[seat]
      const trumping = suit(card) !== suit(before[0].card) && suit(before[0].card) !== 3
      const profile = styles[seat]
      const chance = need === 0 ? profile.push : trumping ? 0.4 + 0.55 * profile.ruff : 0.78
      const rate = levels[seat] === 'Easy' ? 0.5 + 0.65 * (chance - 0.5) : chance
      const later = history
        .slice(start + i + 1)
        .filter((p) => p.seat === seat)
        .map((p) => p.card)
      clues.push({ seat, card, before, best, later, prob: beats(card, best) ? rate : 1 - rate })
    }
    end = start
  }
  return (hands) => {
    let likelihood = 1
    for (const { seat, card, before, best, later, prob } of clues) {
      const options = legal([card, ...later, ...hands[seat]], before)
      if (options.some((c) => beats(c, best) !== beats(card, best))) likelihood *= prob
    }
    return Math.sqrt(likelihood)
  }
}
