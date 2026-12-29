import { icon } from './icons.js'
import { file, label, legal } from './rules.js'
import { whyPanel } from './why.js'

// The biggest mistakes, back in the order they happened.
export const retryLimit = 6
export function retryList(moves, scores) {
  return moves.map((item) => ({ ...item, score: scores.get(item.index) }))
    .filter(({ score }) => score?.choices && ['Mistake', 'Blunder'].includes(score.grade))
    .sort((a, b) => b.score.gap - a.score.gap).slice(0, retryLimit)
    .sort((a, b) => a.index - b.index)
}

// A choice as good as the best one, within the sampling margin, counts as found.
export function judge(score, action) {
  const row = score.choices.find((r) => r.action === action)
  const gap = score.choices[0].win - row.win
  if (action === score.best) return { found: true, text: 'Best move' }
  if (gap <= score.margin) return { found: true, text: 'Just as good' }
  if (action === score.why.played.action) return { found: false, text: 'Same as last time' }
  return { found: false, text: gap < score.gap ? 'Better, but not best' : 'Not this one' }
}

const pct = (p) => (100 * p).toFixed(1) + '%'

export function openRetry(list, { dialog, players, seat: own, avatar, escape }) {
  let at = 0, pick, found = 0
  dialog('Replay your mistakes', '<div id="retry"></div>', '<p>You are back at each moment with only what you could see then. Pick again, then compare the win chances. A choice within the margin of the best one counts as found.</p>')
  const root = document.querySelector('#retry')

  function position({ before }, names) {
    const { trick, calls, won, scores, active, phase } = before
    return `<div class="retry-seats" style="--cols:${active.length > 4 || active.length === 3 ? 3 : 2}">${active.map((id, i) => `<div class="${i === before.me ? 'you' : ''}">${avatar(players[id])}<span><b>${names[i]}</b><small>${phase === 'call' ? '' : `${won[i]}/${calls[i]} · `}${scores[i]} pts</small></span></div>`).join('')}</div>
      ${phase === 'call' ? '' : `<div class="retry-trick">${trick.map(({ seat, card }) => `<figure><img src="${file(card)}" alt="${label(card)}"><figcaption>${names[seat]}</figcaption></figure>`).join('') || '<p>You lead this trick.</p>'}</div>`}`
  }
  function answer(item) {
    const { score } = item
    const verdict = judge(score, pick)
    const played = score.why.played.action
    const bidding = !item.trick
    // A long list of calls only needs the ones being compared.
    const rows = score.choices.length > 8 ? score.choices.filter(({ action }, i) => i < 3 || [pick, played].includes(action)) : score.choices
    const high = score.choices[0].win || 1
    return `<h3 class="${verdict.found ? 'found' : ''}" tabindex="-1">${verdict.found ? icon('check') : ''}${verdict.text}</h3>
      <div class="retry-rows">${rows.map(({ action, win }) => `<div class="${action === score.best ? 'best' : ''} ${action === pick ? 'pick' : ''}"><b>${bidding ? action : label(action)}</b><i><i style="--p:${(100 * win) / high}%"></i></i><span>${pct(win)}</span><small>${[action === pick && 'Your pick', action === played && 'In the game', action === score.best && 'Best'].filter(Boolean).join(' · ')}</small></div>`).join('')}</div>
      <details><summary>Why ${bidding ? 'calling ' + played : label(played)} cost ${(100 * score.gap).toFixed(1)} points of win chance</summary>${whyPanel(score.why, { bidding, names: names(item), mine: true, hand: item.move.before.hand, title: `Your hand · ${item.round}${item.trick ? ' · Trick ' + item.trick : ''}` })}</details>
      <button class="gold full" data-retry="next">${at + 1 < list.length ? 'Next' : 'Finish'}</button>`
  }
  const names = ({ move: { before } }) => before.active.map((id) => (id === own ? 'You' : escape(players[id].name)))

  function show() {
    const steps = `<div class="retry-steps" aria-hidden="true">${list.map((_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('')}</div>`
    if (at === list.length) {
      root.innerHTML = `${steps}<div class="retry-end"><strong>${found} of ${list.length}</strong><p>${found === list.length ? 'You found every one.' : 'found the second time around.'}</p>
        <button class="gold full" data-do="close">Done</button><button class="outline full" data-retry="again">Go again</button></div>`
      return
    }
    const item = list[at]
    const { before } = item.move
    const bidding = !item.trick
    const hand = [...before.hand].sort((a, b) => b - a)
    const valid = bidding ? hand : legal(hand, before.trick)
    const done = pick !== undefined
    root.innerHTML = `${steps}<p class="retry-place">${item.round}${bidding ? ` · ${before.size === 1 ? '1 card' : before.size + ' cards'} each` : ' · Trick ' + item.trick}</p>
      ${position(item.move, names(item))}
      ${done ? '' : `<h3>${bidding ? 'How many will you call?' : 'What do you play?'}</h3>`}
      <div class="retry-hand" style="--n:${hand.length > 8 ? Math.ceil(hand.length / 2) : hand.length}">${hand.map((c) => {
        const image = `<img src="${file(c)}" alt="${label(c)}">`
        return bidding ? `<span>${image}</span>` : `<button data-retry="pick" data-value="${c}" aria-pressed="${c === pick}" ${done || !valid.includes(c) ? 'disabled' : ''} class="${valid.includes(c) ? '' : 'blocked'}">${image}</button>`
      }).join('')}</div>
      ${bidding && !done ? `<div class="retry-bids">${Array.from({ length: before.size + 1 }, (_, i) => `<button class="outline" data-retry="pick" data-value="${i}">${i}</button>`).join('')}</div>` : ''}
      ${done ? answer(item) : ''}`
    if (done) {
      const title = root.querySelector('h3')
      title.focus({ preventScroll: true })
      title.scrollIntoView({ block: 'nearest' })
      root.querySelector('[data-retry=next]').scrollIntoView({ block: 'nearest' })
    } else root.closest('dialog').scrollTop = 0
  }
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-retry]')
    if (!button) return
    const { retry, value } = button.dataset
    if (retry === 'pick') {
      pick = Number(value)
      if (judge(list[at].score, pick).found) found++
    } else {
      at = retry === 'again' ? 0 : at + 1
      if (retry === 'again') found = 0
      pick = undefined
    }
    show()
  })
  show()
}
