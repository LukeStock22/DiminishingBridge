import { backFile, deck as cards, face, file, plainFile, suit, useArt, useFourColors } from './rules.js'

// Which deck this browser shows. The classic two colors unless someone asks for four.
const key = 'bridge.deck'
export const deckStyle = () => (localStorage.getItem(key) === 'four' ? 'four' : 'two')
let art
function apply() {
  // The private decks only come in two colors and Color block in four, so the lists beside them match.
  const four = art?.id === 'block' || (deckStyle() === 'four' && !art?.key)
  useFourColors(four)
  document.documentElement.classList.toggle('four-colors', four)
  document.documentElement.classList.toggle('dark-deck', ['midnight', 'neon', 'cities', 'minds', 'space'].includes(art?.id))
}
export function setDeck(style) {
  localStorage.setItem(key, style)
  apply()
}
apply()

// The table's own deck, or none. Its pictures load ahead so that no card turns over blank.
export function setArt(deck) {
  if (art?.key === deck?.key && art?.id === deck?.id) return
  art = deck
  useArt(deck)
  apply()
  if (deck) for (const src of [...cards.map((card) => file(card)), backFile()]) new Image().src = src
}
// Decks with a fixed set of colors leave nothing for the four-color button to change.
export const fixedColors = () => Boolean(art?.key || art?.id === 'block')
// A picture that cannot load must never hide a card, so the standard one takes its place.
document.addEventListener('error', ({ target }) => {
  const name = target.tagName === 'IMG' && /\/deck\/[^/]+\/(?:disney-)?(\w+)\.webp$/.exec(target.src)?.[1]
  if (!name) return
  const card = cards.find((c) => face(c) + 'DCHS'[suit(c)] === name)
  target.src = card === undefined ? '/back.svg' : plainFile(card)
}, true)
