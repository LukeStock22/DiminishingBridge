import { icon } from './icons.js'
import { deckPreview, previewDeck, setFamilyKey } from './quick-start.js'
import { backFile, deck as cards, face, familyDecks, file, label, suit, tableDecks } from './rules.js'

// Every card of every deck, opened from the small preview beside the deck choice.
const box = document.createElement('dialog')
box.id = 'deck-gallery'
box.setAttribute('aria-labelledby', 'gallery-title')
document.body.append(box)
const order = [...cards].sort((a, b) => suit(b) - suit(a) || b - a)
let ids, at, choice

function show(step = 0) {
  at = (at + step + ids.length) % ids.length
  const id = ids[at], deck = previewDeck(id)
  const picture = (src, name) => `<button type="button" data-card="${src}" aria-label="${name}"><img src="${src}" alt=""></button>`
  box.innerHTML = `<div class="paneltitle"><button type="button" class="plain" data-step="-1" aria-label="Previous deck">${icon('left')}</button><h2 id="gallery-title" tabindex="-1" autofocus>${{ ...tableDecks, ...familyDecks }[id] ?? 'Standard'}</h2><button type="button" class="plain" data-step="1" aria-label="Next deck">${icon('right')}</button><button type="button" class="plain" data-shut aria-label="Close">${icon('x')}</button></div>
    <div class="gallery-cards">${picture(backFile(deck), 'Card back')}${order.map((card) => picture(file(card, deck), label(card))).join('')}</div>
    <button type="button" class="gold full" data-use>${choice.value === id ? 'Keep this deck' : 'Use this deck'}</button>`
  box.scrollTop = 0
}
export async function openGallery(select) {
  if ([...select.options].some(({ value }) => previewDeck(value) === undefined)) await loadFamily()
  if (box.open || !select.isConnected) return
  choice = select
  ids = [...select.options].map((option) => option.value).filter((id) => previewDeck(id) !== undefined)
  at = Math.max(0, ids.indexOf(select.value))
  show()
  box.showModal()
}
// The creator's family deck needs a link before its pictures can be shown.
export async function loadFamily() {
  const response = await fetch('/api/deck-key').catch(() => null)
  if (!response?.ok) return
  setFamilyKey((await response.json()).key)
  const select = document.querySelector('#card-deck')
  if (select && Object.hasOwn(familyDecks, select.value)) document.querySelector('.deck-preview').innerHTML = deckPreview(select.value)
}

box.addEventListener('click', ({ target }) => {
  const large = box.querySelector('.gallery-large')
  if (large) return large.remove()
  const button = target.closest('button')
  if (!button) return
  if (button.dataset.card) {
    const zoom = document.createElement('div')
    zoom.className = 'gallery-large'
    zoom.append(button.firstElementChild.cloneNode())
    box.append(zoom)
  } else if (button.dataset.step) {
    show(Number(button.dataset.step))
    box.querySelector(`[data-step="${button.dataset.step}"]`).focus()
  } else {
    // The lobby may have been drawn again behind the gallery.
    const select = document.querySelector('#card-deck')
    if ('use' in button.dataset && select && select.value !== ids[at]) {
      select.value = ids[at]
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
    box.close()
  }
})
box.addEventListener('cancel', (event) => {
  const large = box.querySelector('.gallery-large')
  if (!large) return
  event.preventDefault()
  large.remove()
})
