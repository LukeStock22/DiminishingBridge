import { deckBacks, roundOrders, roundSizes } from './rules.js'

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
// The host's choice of round order, with the number of rounds it makes at this table.
export const orderChoice = (order, players) => `<label class="order-choice"><b>Round order<small>${roundSizes(order, Math.max(2, players)).length} rounds</small></b><select id="round-order">${
  Object.entries(roundOrders).map(([id, name]) => `<option value="${id}" ${id === order ? 'selected' : ''}>${name}</option>`).join('')}</select></label>`

// Only the site's creator is offered this one.
export const deckChoice = (deck) => `<label class="order-choice"><b>Card deck</b><select id="card-deck"><option value="">Standard</option>${
  Object.entries(deckBacks).map(([id, name]) => `<option value="${id}" ${id === deck?.back ? 'selected' : ''}>Family travel, ${name}</option>`).join('')}</select></label>`

// Less common choices stay folded away. The same block serves the options here and the lobby.
export const advanced = (extra, open, more = '') => `<details class="advanced" ${open ? 'open' : ''}><summary>Advanced settings</summary>
    ${more}    <div class="analysis-choice"><span><b id="extra-choice">Extra animations</b><small>Reacts to good and bad plays. May hint at hidden cards, so these games stay out of the record book.</small></span><button type="button" role="switch" aria-labelledby="extra-choice" aria-checked="${Boolean(extra)}" data-do="extra"><i></i></button></div></details>`

export function cpuChoices(profiles, analysis, extra) {
  const { count, level } = cpuSetup()
  const levels = [standard.level, ...Object.keys(profiles)]
  return `<form id="quick-setup">
    <fieldset class="chips counts"><legend>CPU players</legend>${Array.from({ length: 9 }, (_, i) => `<label><input type="radio" name="count" value="${i + 1}" ${i + 1 === count ? 'checked' : ''}><span>${i + 1}</span></label>`).join('')}</fieldset>
    <fieldset class="chips"><legend>Playing style</legend>${levels.map((name) => `<label><input type="radio" name="level" value="${name}" ${name === level ? 'checked' : ''}><span>${name}</span></label>`).join('')}</fieldset>
    <p id="quick-hint">${profiles[level] ?? 'Medium, Hard and Easy in turn.'}</p>
    <div class="analysis-choice"><b id="analysis-choice">Live analysis</b><button type="button" role="switch" aria-labelledby="analysis-choice" aria-checked="${analysis}" data-do="setup-analysis"><i></i></button></div>
    ${advanced(extra, extra)}
    <button type="button" class="gold full" data-do="setup-start">Deal</button>
  </form>`
}
