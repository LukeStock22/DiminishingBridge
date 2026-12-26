import { file, label } from './rules.js'

// One question at the end of a level, on a real hand. The odds are stored so the page opens at once,
// and a test plays the same hands out again to check them.
const seats = ['You', 'West', 'North', 'East']
export const checks = {
  'Start here': {
    ask: 'Four players, five cards each. What would you call?',
    hand: [38, 25, 17, 12, 1],
    deal: { count: 4, size: 5, seed: 12, trials: 10000 },
    head: ['Call', 'Chance it’s exact'],
    options: [[0, 41.7], [1, 59.1], [2, 53.3], [3, 14.0]],
    best: 1,
    why: 'Three aces look like three tricks. But with five cards each, an opponent often has none of the suit you lead and can play a spade. Three aces come home only about one time in seven.',
  },
  'Read the odds': {
    ask: 'Two cards left, then one last round. You and West both called 1, and West is two points ahead. You lead. Which card gives you the best chance to win the game?',
    hand: [49, 30],
    view: { round: 12, size: 2, calls: [1, 1, 0, 0], won: [0, 0, 0, 0], scores: [71, 73, 58, 58], played: [] },
    head: ['Lead', 'Game win', 'Exact call'],
    options: [[49, 45.6, 46.9], [30, 39.4, 75.6]],
    best: 49,
    why: 'The 6♥ makes your own call far more often, so it is best for points. The Q♠ often takes the trick West needs, and that matters more when West is ahead. This is why live analysis can name one card for game win and another for round points.',
  },
  'How it works': {
    ask: 'You called 2 and already have 2. You lead with two cards left. Which one?',
    hand: [23, 14],
    view: { round: 10, size: 4, calls: [2, 1, 1, 0], won: [2, 0, 0, 0], scores: [60, 62, 55, 50], played: [38, 29, 33, 27, 43, 40, 41, 6] },
    head: ['Lead', 'Game win', 'Exact call'],
    options: [[23, 45.1, 49.1], [14, 52.9, 85.0]],
    best: 14,
    why: 'Now you want to lose both. Leading the Q♣ first hopes someone holds the K♣ or A♣, but in most of the simulated deals neither card is in play. The engine has no rule for this. It counts how often each lead works.',
  },
}
export { seats }

export function levelCheck(level) {
  const check = checks[level]
  if (!check) return ''
  const cards = check.view ? '' : `<div class="check-hand">${check.hand.map((c) => `<img src="${file(c)}" alt="${label(c)}">`).join('')}</div>`
  return `<section class="level-check" data-check="${level}"><h4>Try it</h4><p>${check.ask}</p>${cards}
    <div class="check-options ${check.view ? 'cards' : ''}" role="group" aria-label="Your answer">${check.options.map(([value]) =>
      `<button class="outline" data-answer="${value}">${check.view ? `<img src="${file(value)}" alt="${label(value)}">` : value}</button>`).join('')}</div>
    <div class="check-answer" role="status"></div></section>`
}

export function answerCheck(button) {
  const section = button.closest('[data-check]')
  const { options, best, head, why, view } = checks[section.dataset.check]
  const choice = Number(button.dataset.answer)
  for (const option of section.querySelectorAll('[data-answer]')) option.setAttribute('aria-pressed', String(option === button))
  const name = (value) => (view ? label(value) : value)
  section.querySelector('.check-answer').innerHTML = `<table><thead><tr>${head.map((title) => `<th>${title}</th>`).join('')}</tr></thead><tbody>${options.map(([value, ...odds]) =>
    `<tr class="${value === best ? 'highlight' : ''}"><td>${name(value)}${value === choice ? ' <small>Your pick</small>' : ''}</td>${odds.map((p) => `<td><i style="--p:${p}%"></i>${p.toFixed(1)}%</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p>${why}</p>`
}
