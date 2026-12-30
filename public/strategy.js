import { neuralPlay } from './card-policy.js'
import playModel from './play-weights.js'
import { beats, legal, rank, suit, winner } from './rules.js'
// Opponent policy used for simulated continuations and the medium bot.
export function estimateCall(hand, count) {
  if (hand.length === 1) {
    // With one card, a high spade almost always wins. Non-spades need the lead.
    const c = hand[0]
    const stronger = 14 - rank(c) + (suit(c) === 3 ? 0 : 13)
    return Number((1 - stronger / 51) ** (count - 1) > 0.5)
  }
  const length = [0, 0, 0, 0]
  for (const card of hand) length[suit(card)]++
  const density = Math.min(1, ((count - 1) * hand.length) / 36)
  let total = 0
  for (const card of hand) {
    const s = suit(card)
    const top = (1 - density) ** (14 - rank(card))
    const high = (rank(card) - 2) / 12
    if (s === 3) total += 0.26 + 0.49 * high + 0.25 * top
    else total += (0.65 * top + 0.35 * high ** (count - 1)) * (1 - 0.55 / count)
  }
  if (length[3]) total += length.slice(0, 3).filter((n) => n === 0).length * 0.15
  return Math.min(hand.length, Math.round(total))
}

export const easyRandomRate = 0.35

export function intent(needed, remaining) {
  if (needed < 0 || needed > remaining) return 'maximize'
  if (needed === 0) return 'avoid'
  return needed === remaining ? 'must' : 'seek'
}

// Only observed information passes into each seat's playing policy.
export function observations(count, history = []) {
  const state = { voids: new Uint8Array(count), seen: new Uint8Array(52), led: new Uint8Array(4) }
  for (let i = 0; i < history.length; i++) {
    const { seat, card } = history[i]
    observe(state, seat, card, history[i - (i % count)].card, i % count === 0)
  }
  return state
}

export function observe(state, seat, card, lead, first) {
  state.seen[card] = 1
  if (first) state.led[suit(card)]++
  else if (suit(card) !== suit(lead)) state.voids[seat] |= 1 << suit(lead)
}

export function chooseCard(hand, trick, needed, count, random = Math.random, easy = false, ctx, personality) {
  const choices = legal(hand, trick)
  if (choices.length === 1) return choices[0]
  if (easy && random() < easyRandomRate) return choices[Math.floor(random() * choices.length)]

  const goal = intent(needed, hand.length)
  const avoid = goal === 'avoid'
  const best = trick.length ? winner(trick) : null
  const last = trick.length === count - 1
  const lengths = [0, 0, 0, 0]
  for (const c of hand) lengths[suit(c)]++
  const canTrump = lengths[3] > 0
  const discard = best && suit(choices[0]) !== suit(trick[0].card)
  const info = ctx?.info
  let pick,
    max = -Infinity
  const alternatives = personality ? [] : null
  for (const c of choices) {
    const s = suit(c),
      trump = s === 3
    const takes = !best || beats(c, best.card)
    let r = rank(c)
    // A promoted lower card can now be the highest remaining card.
    if (info) {
      for (let j = c + 1; j < (s + 1) * 13; j++) if (info.seen[j]) r++
    }
    const strength = r + (trump ? 16 : 0)
    let value
    if (!best) {
      value = avoid ? -strength : r
      if (!avoid && trump) value += lengths[3] > hand.length / count + 1 && r >= 13 ? 3 : -2
      if (ctx)
        for (let i = 0; i < count; i++) {
          if (i === ctx.seat) continue
          const lacks = info.voids[i]
          const other = intent(ctx.calls[i] - ctx.won[i], hand.length)
          if (!trump && lacks & (1 << s) && !(lacks & 8) && other !== 'avoid') {
            value += avoid ? 2 : -7
          }
          // Prefer a low lead into an opponent trying to duck, or deny a needed trick.
          if (!(lacks & (1 << s)) && other === 'avoid' && r < 7 && !trump) value += 0.65
          if (other === 'must' && r === 14) value += 0.6
        }
    } else if (avoid) {
      // Shed a dangerous loser. If forced to win in last seat, keep other winners.
      value = takes ? (last ? -strength : -strength - 35) : 50 + strength
    } else if (takes) {
      value = 60 + (last ? -strength : r - (trump ? 5 : 0))
      if (ctx && ctx.won[best.seat] === ctx.calls[best.seat] && goal === 'seek' && !last) value -= 3
    } else {
      value = -strength
      // Discard the last low club before a lower diamond from a long suit, for example.
      if (discard && !trump && lengths[s] === 1 && canTrump && r < 13) value += 9
    }
    value += random() * 0.7
    if (alternatives) alternatives.push({ card: c, value, strength, singleton: s !== 3 && lengths[s] === 1 })
    if (value > max) {
      max = value
      pick = c
    }
  }
  if (personality) {
    // This is a heuristic-score window, not an estimated probability or point loss.
    // Strength costs must be established in whole games before selecting a setting.
    // `focus` keeps the ordinary choice where a deviation only wastes cards: when
    // Bold is ducking, and when either style is choosing how to win as last player.
    if (personality.focus) {
      if (personality.style === 'Bold' && avoid) return pick
      if (last && !avoid && beats(pick, best.card)) return pick
    }
    const eligible = alternatives.filter((r) => r.value >= max - personality.slack)
    const preference = (r) => personality.style === 'Bold'
      ? r.strength
      : avoid ? r.strength + 8 * Number(r.singleton) : -r.strength
    eligible.sort((a, b) => preference(b) - preference(a) || b.value - a.value)
    return eligible[0].card
  }
  return pick
}

export function finish(
  hands,
  calls,
  won,
  turn,
  trick,
  random,
  levels,
  info = observations(hands.length, trick),
  trace,
  policy,
) {
  const count = hands.length
  const ctx = { calls, won, info, seat: turn }
  while (trick.length || hands[turn].length) {
    if (trick.length === count) {
      const taken = winner(trick)
      turn = taken.seat
      if (trace) {
        trace.tricks?.push(trick)
        if (turn === trace.seat) trace.wins[taken.card] += trace.weight
        else if (suit(taken.card) === 3 && suit(trick[0].card) !== 3) {
          // Count only a card played in the led suit that a spade beats.
          const mine = trick[(trace.seat - trick[0].seat + count) % count].card
          if (suit(mine) === suit(trick[0].card)) trace.trumped[mine] += trace.weight
        }
      }
      won[turn]++
      trick = []
      continue
    }
    ctx.seat = turn
    const hand = hands[turn]
    const choose = () => {
      if (policy?.lineup) return neuralPlay(hand, trick, ctx, policy.lineup[turn])
      const proposed = policy?.simulateCard?.(hand, trick, ctx)
      if (proposed !== undefined) return proposed
      const profile = policy?.styles[turn]
      const human = profile && !levels[turn]
      const need = calls[turn] - won[turn]
      if (human && trick.length && hand.length > 1) {
        const options = legal(hand, trick)
        const best = winner(trick).card
        if (need === 0 && profile.push > 1 / 6 && random() < profile.push - 1 / 6) {
          const takes = options.find((c) => beats(c, best))
          if (takes !== undefined) return takes
        }
        if (
          need > 0 &&
          suit(options[0]) !== suit(trick[0].card) &&
          suit(trick[0].card) !== 3 &&
          profile.ruff !== 0.5 &&
          random() < Math.abs(profile.ruff - 0.5)
        ) {
          const discard = options.find((c) => (suit(c) === 3) === profile.ruff > 0.5)
          if (discard !== undefined) return discard
        }
      }
      if (count >= 3 && policy && (levels[turn] === 'Hard' || (human && policy.strong[turn])))
        return policy.continuation?.(hand, trick, ctx) ?? neuralPlay(hand, trick, ctx, playModel)
      return chooseCard(hand, trick, need, count, random, levels[turn] === 'Easy', ctx)
    }
    const card = policy?.path ? policy.path.choose(hand, trick, ctx, choose) : choose()
    policy?.path?.observe(card)
    observe(info, turn, card, trick[0]?.card ?? card, !trick.length)
    hand.splice(hand.indexOf(card), 1)
    trick.push({ seat: turn, card })
    turn = (turn + 1) % count
  }
  return won
}

export function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
