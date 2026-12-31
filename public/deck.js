import { backFile, deck as cards, face, file, plainFile, suit, useArt, useFourColors } from './rules.js'

// Which deck this browser shows. The classic two colors unless someone asks for four.
const key = 'bridge.deck'
export const deckStyle = () => (localStorage.getItem(key) === 'four' ? 'four' : 'two')
let art
function apply() {
  // The family deck only comes in two colors, so the lists beside it match.
  const four = deckStyle() === 'four' && !art
  useFourColors(four)
  document.documentElement.classList.toggle('four-colors', four)
}
export function setDeck(style) {
  localStorage.setItem(key, style)
  apply()
}
apply()

// The table's own deck, or none. Its pictures load ahead so that no card turns over blank.
export function setArt(deck) {
  if (art?.key === deck?.key && art?.back === deck?.back) return
  art = deck
  useArt(deck)
  apply()
  if (deck) for (const src of [...cards.map(file), backFile()]) new Image().src = src
}
// A picture that cannot load must never hide a card, so the standard one takes its place.
document.addEventListener('error', ({ target }) => {
  const name = target.tagName === 'IMG' && /\/deck\/[^/]+\/(\w+)\.webp$/.exec(target.src)?.[1]
  if (!name) return
  const card = cards.find((c) => face(c) + 'DCHS'[suit(c)] === name)
  target.src = card === undefined ? '/back.svg' : plainFile(card)
}, true)
