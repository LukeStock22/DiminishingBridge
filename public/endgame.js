import { beats, deck, legal, points, suit, winner } from './rules.js'
import { observations } from './strategy.js'

// Deduce a complete layout only when cards are forced by public information.
// Never solve a sampled private deal as if its hidden cards were observable.
function layout(view) {
  if (view.known) return view.known.map((h) => [...h])
  const history = [...view.played, ...view.trick]
  const count = view.calls.length
  const { seen, voids } = observations(count, history)
  const hands = view.calls.map(() => [])
  const left = view.calls.map(() => view.size)
  for (const { seat } of history) left[seat]--
  hands[view.me] = [...view.hand]
  left[view.me] = 0
  for (const card of view.hand) seen[card] = 1
  if (left.every((x) => x === 0)) return hands
  let remaining = deck.filter((c) => !seen[c])
  if (remaining.length !== left.reduce((a, b) => a + b, 0)) return null
  while (remaining.length) {
    const next = []
    for (const card of remaining) {
      const seats = left.flatMap((n, i) => (n && !(voids[i] & (1 << suit(card))) ? [i] : []))
      if (seats.length !== 1) next.push(card)
      else {
        hands[seats[0]].push(card)
        left[seats[0]]--
      }
    }
    if (next.length === remaining.length) return null
    remaining = next
  }
  return hands
}

// Exhaustive multiplayer backward induction. Each actor maximizes their own
// round points, then minimizes the strongest rival's cumulative score.
export function solveEndgame(view, maxNodes = 100000) {
  if (view.phase !== 'play' || view.turn !== view.me || view.hand.length > 7) return null
  if (view.hand.length === 1) {
    const card = view.hand[0]
    const best = winner([...view.trick, { seat: view.me, card }])
    const seen = new Set([...view.played, ...view.trick].map((t) => t.card))
    seen.add(card)
    if (!deck.some((c) => !seen.has(c) && beats(c, best.card))) {
      const won = [...view.won]
      won[best.seat]++
      return { actions: new Map([[card, { won, forced: true }]]), leaves: 1 }
    }
  }
  const hands = layout(view)
  if (!hands) return null
  // A factorial bound rejects many easy positions. Count actual legal branches,
  // sharing subtrees only at trick boundaries, where the lead is unambiguous.
  for (const h of hands) h.sort((a, b) => a - b)
  const { calls, scores, me } = view
  const cache = new Map()
  const limit = Symbol('node limit')
  let nodes = 0

  function branch(seat, pile, won, card) {
    if (++nodes > maxNodes) throw limit
    const hand = hands[seat]
    const index = hand.indexOf(card)
    hand.splice(index, 1)
    const next = [...pile, { seat, card }]
    let result
    if (next.length === hands.length) {
      const lead = winner(next).seat
      const updated = [...won]
      updated[lead]++
      if (!hands[lead].length) {
        result = {
          won: updated,
          forced: true,
          leaves: 1,
          canForce: updated[me] === calls[me],
          min: updated[me],
          max: updated[me],
          line: [],
        }
      } else {
        const key = lead + '|' + updated.join(',') + '|' + hands.map((h) => h.join(',')).join('/')
        result = cache.get(key)
        if (!result) {
          result = search(lead, [], updated)
          cache.set(key, result)
        }
      }
    } else result = search((seat + 1) % hands.length, next, won)
    hand.splice(index, 0, card)
    return { ...result, line: [card, ...result.line] }
  }

  function search(seat, pile, won) {
    let best,
      high = -Infinity,
      threat = Infinity,
      forced = true,
      leaves = 0
    let min = Infinity,
      max = -Infinity,
      canForce = seat !== me
    for (const card of [...legal(hands[seat], pile)]) {
      const child = branch(seat, pile, won, card)
      leaves += child.leaves
      if (!child.forced || (best && child.won.some((w, i) => w !== best.won[i]))) forced = false
      // This proof is independent of how rational, helpful or adversarial the
      // other players are. The actor needs one reply, opponents require all.
      canForce = seat === me ? canForce || child.canForce : canForce && child.canForce
      min = Math.min(min, child.min)
      max = Math.max(max, child.max)
      const value = points(calls[seat], child.won[seat])
      const rival = Math.max(
        ...child.won.map((w, i) => (i === seat ? -Infinity : scores[i] + points(calls[i], w))),
      )
      if (value > high || (value === high && rival < threat)) {
        best = child
        high = value
        threat = rival
      }
    }
    return { won: best.won, line: best.line, forced, leaves, min, max, canForce }
  }
  const actions = new Map()
  let leaves = 0
  try {
    for (const card of [...legal(hands[me], view.trick)]) {
      const result = branch(me, view.trick, view.won, card)
      actions.set(card, result)
      leaves += result.leaves
    }
  } catch (error) {
    if (error !== limit) throw error
    // A partial tree cannot certify a result. Evaluate all moves by sampling.
    return null
  }
  return { actions, leaves, nodes }
}
