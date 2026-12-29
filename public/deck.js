import { useFourColors } from './rules.js'

// Which deck this browser shows. The classic two colors unless someone asks for four.
const key = 'bridge.deck'
export const deckStyle = () => (localStorage.getItem(key) === 'four' ? 'four' : 'two')
function apply() {
  useFourColors(deckStyle() === 'four')
  document.documentElement.classList.toggle('four-colors', deckStyle() === 'four')
}
export function setDeck(style) {
  localStorage.setItem(key, style)
  apply()
}
apply()
