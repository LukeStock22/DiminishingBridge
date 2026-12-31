import { asSpades, trade } from './public/alias.js'
import { suit } from './public/rules.js'

// Hidden trump games. CPUs are never told the suit. They work it out from the table as a person
// would, then play as if each suit that is still possible were trump.

// A trump that beats another suit lights up. In a trick that stays dark, every card that did not
// follow suit was no trump. The suit led still could be.
export function possibleTrumps(view) {
  if (view.trump !== null) return [view.trump]
  const count = view.calls.length
  const led = (i) => suit(view.played[i - (i % count)].card)
  const out = new Set(view.played.flatMap(({ card }, i) => (suit(card) === led(i) ? [] : [suit(card)])))
  return [0, 1, 2, 3].filter((s) => !out.has(s))
}

// Asks `choose` once per possible suit. Bids are averaged, and the card with the most votes is played.
// `choose` also learns how many suits are left, so a timed search can share out its time.
export function withoutTrump(view, choose, random = Math.random) {
  if (!view.secret) return choose(view, 1)
  const suits = possibleTrumps(view)
  const picks = suits.map((trump, i) => {
    const value = choose(asSpades(view, trump), suits.length - i)
    return view.phase === 'call' ? value : trade(value, trump)
  })
  if (view.phase === 'call') return Math.round(picks.reduce((a, b) => a + b, 0) / picks.length)
  const votes = (card) => picks.filter((pick) => pick === card).length
  const most = Math.max(...picks.map(votes))
  const tied = picks.filter((card) => votes(card) === most)
  return tied[Math.floor(random() * tied.length)]
}
