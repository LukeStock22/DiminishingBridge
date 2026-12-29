export const deck = Array.from({ length: 52 }, (_, i) => i)
export const suit = (card) => Math.floor(card / 13)
export const rank = (card) => (card % 13) + 2
export const face = (card) => (rank(card) <= 10 ? String(rank(card)) : 'JQKA'[rank(card) - 11])
export const label = (card) => face(card) + '♦♣♥♠'[suit(card)]
// Court drawings are large, so the page uses images made from their SVG files.
// With four colors, diamonds are blue and clubs are green.
let four = false
export const useFourColors = (on) => { four = on }
export const file = (card) => '/cards/' + face(card) + 'DCHS'[suit(card)] + (four && suit(card) < 2 ? '-4' : '') + (/[JQK]/.test(face(card)) ? '.webp' : '.svg')
export const points = (call, won) => won + (call === won ? 10 : 0)

export function shuffle(cards, random = Math.random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const temp = cards[i]
    cards[i] = cards[j]
    cards[j] = temp
  }
  return cards
}

export function legal(hand, trick) {
  if (!trick.length) return hand
  const matching = hand.filter((c) => suit(c) === suit(trick[0].card))
  return matching.length ? matching : hand
}

export function beats(card, best) {
  return suit(card) === suit(best) ? card > best : suit(card) === 3
}

export function winner(trick) {
  return trick.reduce((best, play) => (beats(play.card, best.card) ? play : best))
}

export function leader(calls, random = Math.random) {
  const high = Math.max(...calls)
  const tied = calls.flatMap((value, i) => (value === high ? [i] : []))
  return tied[Math.floor(random() * tied.length)]
}

export function deal(count, size, random = Math.random) {
  const cards = shuffle([...deck], random)
  return Array.from({ length: count }, (_, i) => cards.slice(i * size, (i + 1) * size))
}
