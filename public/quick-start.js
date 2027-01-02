import { backFile, file, privateDecks, roundOrders, roundSizes, tableDecks } from './rules.js'

// Quick start deals at once against CPUs. The last setup is kept for next time.
const key = 'bridge.quickStart'
const mix = ['Medium', 'Hard', 'Easy']
export const standard = { count: 3, level: 'Mixed' }

export function practiceLevels(setup, levels) {
  const count = Number.isInteger(setup?.count) && setup.count >= 1 && setup.count <= 9 ? setup.count : standard.count
  const level = levels.includes(setup?.level) ? setup.level : null
  return Array.from({ length: count }, (_, i) => level ?? mix[i % mix.length])
}
export function cpuSetup(next) {
  if (next) localStorage.setItem(key, JSON.stringify(next))
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (saved && saved.count >= 1 && saved.count <= 9 && typeof saved.level === 'string') return { count: Math.trunc(saved.count), level: saved.level }
  } catch {}
  return { ...standard }
}
export const setupText = ({ count, level }) =>
  `You against ${count} ${/^[A-Za-z]+$/.test(level) && level !== standard.level ? level + ' ' : ''}${count === 1 ? 'CPU' : 'CPUs'}`

const extraKey = 'bridge.extra'
export function wantsExtra(on) {
  if (on !== undefined) localStorage.setItem(extraKey, on ? 'on' : 'off')
  return localStorage.getItem(extraKey) === 'on'
}
const hiddenKey = 'bridge.hiddenTrump'
export function wantsHiddenTrump(on) {
  if (on !== undefined) localStorage.setItem(hiddenKey, on ? 'on' : 'off')
  return localStorage.getItem(hiddenKey) === 'on'
}
// The host's choice of round order, with the number of rounds it makes at this table.
export const orderChoice = (order, players) => `<label class="order-choice"><b>Round order<small>${roundSizes(order, Math.max(2, players)).length} rounds</small></b><select id="round-order">${
  Object.entries(roundOrders).map(([id, name]) => `<option value="${id}" ${id === order ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`

const deckKey = 'bridge.tableDeck'
export function quickDeck(id) {
  if (id !== undefined) localStorage.setItem(deckKey, id)
  const saved = localStorage.getItem(deckKey)
  return Object.hasOwn(tableDecks, saved ?? '') || Object.hasOwn(privateDecks, saved ?? '') ? saved : null
}
// The private decks only have pictures once the server has given the creator their links.
let keys = {}
export const setDeckKeys = (links) => { keys = links ?? {} }
// What the picture helpers need for a deck: nothing for the standard one, undefined if it cannot be shown yet.
export const previewDeck = (id) => (!id ? null : !Object.hasOwn(privateDecks, id) ? { id } : keys[id] ? { id, key: keys[id] } : undefined)
// Four cards and the back.
const shown = [51, 36, 9, 18]
export function deckPreview(id) {
  const deck = previewDeck(id)
  return deck === undefined ? '' : [backFile(deck), ...shown.map((card) => file(card, deck))].map((src) => `<img src="${src}" alt="">`).join('')
}
// Only the site's creator is offered any private decks.
export function deckChoice(deck, own = []) {
  if (deck?.key) keys[deck.id] = deck.key
  return `<label class="order-choice"><b>Card deck</b><select id="card-deck"><option value="">Standard</option>${
    Object.entries({ ...tableDecks, ...Object.fromEntries(own.map((id) => [id, privateDecks[id]])) }).map(([id, name]) => `<option value="${id}" ${id === deck?.id ? 'selected' : ''}>${name.replace('&', '&amp;')}</option>`).join('')}</select></label>
    <button type="button" class="deck-preview" data-do="gallery" aria-label="See every card">${deckPreview(deck?.id)}</button>`
}

// Less common choices stay folded away. The same block serves the options here and the lobby.
const option = (id, action, name, note, on) => `<div class="analysis-choice"><span><b id="${id}">${name}</b><small>${note}</small></span><button type="button" role="switch" aria-labelledby="${id}" aria-checked="${Boolean(on)}" data-do="${action}"><i></i></button></div>`
export const advanced = ({ extra, hiddenTrump, team }, open, more = '') => `<details class="advanced" ${open ? 'open' : ''}><summary>Advanced settings</summary>
    ${more}
    ${team ? '' : option('hidden-choice', 'hidden-trump', 'Hidden trump', 'A random secret trump suit every round. A trump glows when it beats another suit. No live analysis, and these games have their own section in the record book.', hiddenTrump)}
    ${option('extra-choice', 'extra', 'Extra animations', (team ? 'Reacts to bids, close calls and how each round ends.' : 'Reacts to good and bad plays.') + ' May hint at hidden cards, so these games stay out of the record book.', extra)}</details>`

export function cpuChoices(profiles, analysis, { extra, hiddenTrump }, own = []) {
  const id = quickDeck()
  const deck = id && (own.includes(id) || Object.hasOwn(tableDecks, id)) ? { id } : null
  const { count, level } = cpuSetup()
  const levels = [standard.level, ...Object.keys(profiles)]
  return `<form id="quick-setup">
    <fieldset class="chips counts"><legend>CPU players</legend>${Array.from({ length: 9 }, (_, i) => `<label><input type="radio" name="count" value="${i + 1}" ${i + 1 === count ? 'checked' : ''}><span>${i + 1}</span></label>`).join('')}</fieldset>
    <fieldset class="chips"><legend>Playing style</legend>${levels.map((name) => `<label><input type="radio" name="level" value="${name}" ${name === level ? 'checked' : ''}><span>${name}</span></label>`).join('')}</fieldset>
    <p id="quick-hint">${profiles[level] ?? 'Medium, Hard and Easy in turn.'}</p>
    <div class="analysis-choice"><b id="analysis-choice">Live analysis</b><button type="button" role="switch" aria-labelledby="analysis-choice" aria-checked="${analysis}" data-do="setup-analysis" ${hiddenTrump ? 'disabled' : ''}><i></i></button></div>
    ${advanced({ extra, hiddenTrump }, Boolean(extra || hiddenTrump || deck), deckChoice(deck, own))}
    <button type="button" class="gold full" data-do="setup-start">Deal</button>
  </form>`
}
