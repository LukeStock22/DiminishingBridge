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
export function solveEndgame(view) {
  if (view.phase !== 'play' || view.turn !== view.me || view.hand.length > 5) return null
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
  let bound = 1
  for (const h of hands) {
    for (let k = 2; k <= h.length; k++) bound *= k
    h.sort((a, b) => a - b)
  }
  if (bound > 20000) return null
  const { calls, scores, me } = view
  let leaves = 0
  function branch(seat, pile, won, card) {
    const hand = hands[seat],
      index = hand.indexOf(card)
    hand.splice(index, 1)
    const next = [...pile, { seat, card }]
    let result
    if (next.length === hands.length) {
      const lead = winner(next).seat
      const updated = [...won]
      updated[lead]++
      if (!hands[lead].length) {
        leaves++
        result = { won: updated, forced: true }
      } else result = search(lead, [], updated)
    } else result = search((seat + 1) % hands.length, next, won)
    hand.splice(index, 0, card)
    return result
  }
  function search(seat, pile, won) {
    let best,
      high = -Infinity,
      threat = Infinity,
      forced = true
    for (const card of [...legal(hands[seat], pile)]) {
      const line = branch(seat, pile, won, card)
      if (!line.forced || (best && line.won.some((w, i) => w !== best[i]))) forced = false
      const value = points(calls[seat], line.won[seat])
      const rival = Math.max(
        ...line.won.map((w, i) => (i === seat ? -Infinity : scores[i] + points(calls[i], w))),
      )
      if (value > high || (value === high && rival < threat)) {
        best = line.won
        high = value
        threat = rival
      }
    }
    return { won: best, forced }
  }
  const actions = new Map()
  for (const card of [...legal(hands[me], view.trick)])
    actions.set(card, branch(me, view.trick, view.won, card))
  return { actions, leaves }
}
