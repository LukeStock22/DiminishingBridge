import { beats, deck, legal, suit, winner } from './rules.js'
import { observations } from './strategy.js'

// Assign a distinct unseen card to every remaining hand slot. Unassigned
// cards may be out of play. Reassign earlier matches when a slot needs them.
function canDeal(slots) {
  const owner = new Int16Array(52).fill(-1)
  const visited = new Uint8Array(52)
  slots.sort((a, b) => a.length - b.length)
  function place(i, pass) {
    for (const c of slots[i]) {
      if (visited[c] === pass) continue
      visited[c] = pass
      if (owner[c] < 0 || place(owner[c], pass)) {
        owner[c] = i
        return true
      }
    }
    return false
  }
  return slots.every((_, i) => place(i, i + 1))
}

function hiddenOutcome(opponents, card, lead) {
  // For one opponent to beat us, one feasible reply is enough. For us to
  // win, every remaining opponent must be able to duck on the SAME deal.
  function possible(target) {
    const slots = []
    function assign(i) {
      if (i === opponents.length) return canDeal([...slots])
      const { cards, left, played } = opponents[i]
      const length = slots.length
      if (played || (target !== null && target !== i)) {
        slots.push(...Array(left).fill(cards))
        if (assign(i + 1)) return true
        slots.length = length
        return false
      }
      for (const follow of [true, false]) {
        // An off-suit reply requires the entire hand to be void in the lead.
        const rest = follow ? cards : cards.filter((c) => suit(c) !== lead)
        const replies = rest.filter(
          (c) => (suit(c) === lead) === follow && beats(c, card) === (target === i),
        )
        if (!replies.length || rest.length < left) continue
        slots.push(replies, ...Array(left - 1).fill(rest))
        if (assign(i + 1)) return true
        slots.length = length
      }
      return false
    }
    return assign(0)
  }
  if (!opponents.some((p, i) => !p.played && possible(i))) return 'win'
  return possible(null) ? null : 'loss'
}

// Certainty is about this trick only. No bid weights, simulations or
// predicted strategies can eliminate a legal reply.
export function trickOutcomes(view, allHands = false) {
  const { hand, trick, me, turn, phase } = view
  const outcomes = new Map()
  if (phase !== 'play' || me < 0 || me !== turn) return outcomes
  const known = allHands && view.known
  const { seen, voids } = observations(view.calls.length, [...view.played, ...trick])
  const unseen = deck.filter((c) => !seen[c] && !hand.includes(c))
  const opponents = view.calls.flatMap((_, seat) => {
    if (seat === me) return []
    const played = trick.some((p) => p.seat === seat)
    const cards = known ? known[seat] : unseen.filter((c) => !(voids[seat] & (1 << suit(c))))
    return [{ cards, played, left: hand.length - Number(played) }]
  })
  const best = trick.length && winner(trick).card
  for (const card of legal(hand, trick)) {
    if (trick.length && !beats(card, best)) outcomes.set(card, 'loss')
    else if (trick.length === opponents.length) outcomes.set(card, 'win')
    else if (known) {
      const pile = [...trick, { seat: me, card }]
      const replies = opponents.filter((o) => !o.played).map((o) => legal(o.cards, pile))
      if (replies.every((choices) => choices.every((c) => !beats(c, card)))) outcomes.set(card, 'win')
      else if (replies.some((choices) => choices.every((c) => beats(c, card))))
        outcomes.set(card, 'loss')
    } else {
      const result = hiddenOutcome(opponents, card, suit(trick[0]?.card ?? card))
      if (result) outcomes.set(card, result)
    }
  }
  return outcomes
}

export function playRanks(rows) {
  const ranks = new Map()
  const high = Math.max(...rows.map((r) => r.win))
  const low = Math.min(...rows.map((r) => r.win))
  if (high - low < 1e-10) return ranks
  for (const { action, win } of rows) {
    if (high - win < 1e-10) ranks.set(action, 'Best')
    else if (win - low < 1e-10) ranks.set(action, 'Worst')
  }
  return ranks
}
