export const deck = Array.from({ length: 52 }, (_, i) => i)
export const suit = (card) => Math.floor(card / 13)
export const rank = (card) => (card % 13) + 2
export const face = (card) => (rank(card) <= 10 ? String(rank(card)) : 'JQKA'[rank(card) - 11])
export const label = (card) => face(card) + '♦♣♥♠'[suit(card)]
// Court drawings are large, so the page uses images made from their SVG files.
// With four colors, diamonds are blue and clubs are green.
let four = false
export const useFourColors = (on) => { four = on }
// Other decks a host can choose for the table. Each has its own folder of pictures.
export const tableDecks = { midnight: 'Midnight', deco: 'Art deco', large: 'Large print', block: 'Color block', courses: 'Golf courses', holes: 'Famous golf holes', neon: 'Neon', blueprint: 'Blueprint', glass: 'Stained glass', pixel: 'Pixel', botanical: 'Botanical',
  states: 'US states', parks: 'National parks', landmarks: 'World landmarks', cities: 'World cities', wonders: 'Wonders of the world', copenhagen: 'Copenhagen', venues: 'Sports venues', animals: 'Animals', leaders: 'World leaders', minds: 'Great minds', myths: 'Mythology', stocks: 'S&P 500', space: 'Space' }
// Decks drawn with photos as references. Their photographers are named on the credits page.
export const photoDecks = ['states', 'parks', 'landmarks', 'cities', 'wonders', 'copenhagen', 'venues', 'animals', 'leaders', 'minds', 'myths', 'stocks', 'space', 'disney']
// Only the site's creator can choose these. Their pictures come from a private link that the table provides.
export const familyDecks = { navy: 'Family travel, navy back', red: 'Family travel, red back' }
export const privateDecks = { ...familyDecks, disney: 'Disney World' }
let art = null
// Textured drawings only suit a picture format.
const type = (deck) => (deck.id === 'holes' || photoDecks.includes(deck.id) ? '.webp' : '.svg')
export const useArt = (deck) => { art = deck ?? null }
export const backFile = (deck = art) => (!deck ? '/back.svg' : deck.key ? `/deck/${deck.key}/${deck.id}.webp` : `/cards/${deck.id}/back${type(deck)}`)
export const file = (card, deck = art) => {
  if (!deck) return plainFile(card)
  const name = face(card) + 'DCHS'[suit(card)]
  // Color block already gives each suit its own color.
  return deck.key ? `/deck/${deck.key}/${deck.id === 'disney' ? 'disney-' : ''}${name}.webp` : `/cards/${deck.id}/${name}${four && suit(card) < 2 && deck.id !== 'block' ? '-4' : ''}${type(deck)}`
}
export const plainFile = (card) => '/cards/' + face(card) + 'DCHS'[suit(card)] + (four && suit(card) < 2 ? '-4' : '') + (/[JQK]/.test(face(card)) ? '.webp' : '.svg')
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

export function beats(card, best, trump = 3) {
  return suit(card) === suit(best) ? card > best : suit(card) === trump
}

// Hidden trump games pass their own suit, or null while no trump has shown itself yet.
export function winner(trick, trump = 3) {
  return trick.reduce((best, play) => (beats(play.card, best.card, trump) ? play : best))
}

// When a trump beats the suit led in a hidden trump game its outline glows, longer the first time each round.
// The trick stays on the table until the glow ends. Times are in milliseconds.
export const glowTimes = { first: 3000, again: 1500 }
export const landing = 460
const clearing = 1010
export const glowDelay = (glow) => (glow ? landing + glowTimes[glow] - clearing : 0)

export function leader(calls, random = Math.random) {
  const high = Math.max(...calls)
  const tied = calls.flatMap((value, i) => (value === high ? [i] : []))
  return tied[Math.floor(random() * tied.length)]
}

export function deal(count, size, random = Math.random) {
  const cards = shuffle([...deck], random)
  return Array.from({ length: count }, (_, i) => cards.slice(i * size, (i + 1) * size))
}

// The orders a host can pick. Going both ways plays the turning-point round once.
export const roundOrders = { down: 'Decreasing', up: 'Increasing', 'down-up': 'Decreasing, then increasing', 'up-down': 'Increasing, then decreasing' }
export const twoWay = (order) => order === 'down-up' || order === 'up-down'

// Cards each in every regular round. One-card playoffs are never listed.
export function roundSizes(order, count) {
  const up = Array.from({ length: Math.floor(52 / count) }, (_, i) => i + 1)
  const down = [...up].reverse()
  return { down, up, 'down-up': [...down, ...up.slice(1)], 'up-down': [...up, ...down.slice(1)] }[order]
}

export function orderOf(sizes) {
  if (!sizes) return 'down'
  if (sizes[0] === 1) return sizes.at(-1) === 1 ? 'up-down' : 'up'
  return sizes.at(-1) === 1 ? 'down' : 'down-up'
}

// The rounds still to come after this one. Games saved before round orders have no list, and
// always counted down to one card.
export const laterSizes = ({ sizes, round, size }) =>
  sizes ? sizes.slice(round) : Array.from({ length: Math.max(0, size - 1) }, (_, i) => size - 1 - i)
