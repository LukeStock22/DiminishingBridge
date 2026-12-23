import { deck, label } from './rules.js'
import { icon } from './icons.js'

const pct = (n) => (100 * n).toFixed(1) + '%'
const worker = new Worker('/worker.js', { type: 'module' })
let enabled = localStorage.coach !== 'off',
  open = false,
  key,
  prediction,
  id = 0
let state, refresh
worker.onerror = (event) => console.error(event.message, event.filename, event.lineno)

export function toggleCoach() {
  enabled = !enabled
  localStorage.coach = enabled ? 'on' : 'off'
}
export function changeView() {
  open = !open
}

worker.onmessage = ({ data }) => {
  if (id !== data.id) return
  prediction = data
  refresh()
}

function recommend(row, title) {
  const text = state.view.phase === 'call' ? 'Call ' + row.action : 'Play ' + label(row.action)
  return `<div class="recommend"><span>${title}</span><b>${text}</b></div>`
}

function graph(row) {
  const data = row.distribution
  const peak = Math.max(...data)
  return `<div class="graph" aria-label="Distribution of tricks won">${data
    .map(
      (p, i) =>
        `<div title="${i} tricks · ${pct(p)}"><i class="${p === peak ? 'peak' : ''}" style="height:${Math.max(3, (100 * p) / peak)}%"></i><small>${data.length <= 15 || i % 2 === 0 ? i : ''}</small></div>`,
    )
    .join('')}</div>`
}

function bestPoints(rows) {
  return rows.reduce((a, b) => (a.score >= b.score ? a : b))
}

export function coachPanel(context, onUpdate) {
  state = context
  refresh = onUpdate
  const { view, levels, review, choice } = state
  const { phase, me, known } = view
  const full = open && !!known
  const header = `<div class="paneltitle"><h2>${icon('activity')}${review ? 'Move analysis' : 'Live analysis'}</h2>
    <button role="switch" aria-label="Live analysis" aria-checked="${enabled}" data-do="coach"><i></i></button></div>`
  if (!enabled) return header
  if (me < 0 || !['call', 'play'].includes(phase)) {
    return (
      header +
      `<p class="muted">${phase === 'over' ? 'Open game review to compare decisions.' : me < 0 ? 'Watching the playoff.' : 'Analysis resumes at your next decision.'}</p>`
    )
  }
  const pending = phase === 'call' && view.called[me]
  const nextKey = JSON.stringify([
    me,
    view.turn,
    view.hand,
    view.trick,
    view.played,
    view.scores,
    view.calls,
    levels,
    phase,
    full && known,
  ])
  if (key !== nextKey) {
    key = nextKey
    prediction = null
    worker.postMessage({ view, levels, open: full, id: ++id })
  }
  const scope = known
    ? `<div class="tabs"><button data-do="scope" ${full ? '' : 'disabled'}>Personal</button><button data-do="scope" ${full ? 'disabled' : ''}>All hands</button></div>`
    : ''
  if (!prediction) return header + scope + '<p class="muted">Simulating possible games…</p>'
  const { rows, trials, done } = prediction
  const best = rows[0]
  const selected = rows.find((r) => r.action === (pending ? view.calls[me] : choice)) || best
  const decision = !pending && best.action !== null
  const heading = review ? 'Played' : phase === 'call' ? 'Call' : 'Preview'
  const delta = best.win - selected.win
  const diff = bestPoints(rows).score - selected.score
  return (
    header +
    scope +
    `
    <div class="metrics"><div><span>Game win</span><strong>${pct(selected.win)}</strong></div>
    <div><span>Exact call</span><strong>${pct(selected.exact)}</strong></div></div>
    ${review ? `<p class="reviewdiff">${delta < 0.00001 ? 'Top win estimate' : '−' + (100 * delta).toFixed(1) + ' pp win chance'} · ${diff < 0.00001 ? 'Top points' : '−' + diff.toFixed(2) + ' pts'}</p>` : graph(selected)}
    ${
      decision
        ? recommend(best, 'Best for game win') + recommend(bestPoints(rows), 'Best for round points')
        : '<div class="recommend">Expected points<b>' + selected.score.toFixed(1) + '</b></div>'
    }
    <button class="detail" data-do="details">${done ? `${trials.toLocaleString()} simulations` : 'Simulating…'}${selected.action !== null ? ' · ' + heading + ' ' + (phase === 'call' ? selected.action : label(selected.action)) : ''} ${icon('right')}</button>`
  )
}

export function comparison(names) {
  if (!prediction) return ''
  const { view, choice } = state
  const { rows, trials } = prediction
  const call = view.phase === 'call'
  const selected =
    rows.find((r) => r.action === (call && view.called[view.me] ? view.calls[view.me] : choice)) ||
    rows[0]
  const visible = rows.filter((r) => !call || !view.called[view.me] || r === selected)
  const format = (r) => (r.action === null ? 'Waiting' : call ? r.action : label(r.action))
  let holdings = ''
  if (open && view.known) {
    const seen = new Set([...view.known.flat(), ...[...view.played, ...view.trick].map((p) => p.card)])
    const dead = deck.filter((c) => !seen.has(c))
    const line = (name, cards) =>
      `<p><b>${name}</b> · ${
        [...cards]
          .sort((a, b) => b - a)
          .map(label)
          .join(' ') || 'None'
      }</p>`
    holdings =
      '<h3>Cards remaining</h3>' +
      names.map((name, i) => line(name, view.known[i])).join('') +
      line('Out of play', dead)
  }
  return `<p>Estimated from ${trials} simulations using ${open && view.known ? 'all current hands' : 'this hand, public plays and inferred missing suits'}. Close differences may be noise. The highlighted choice is ${state.review ? 'the action taken' : 'the current preview'}.</p>
  <table><thead><tr><th>${call ? 'Call' : 'Play'}</th><th>Win game</th><th>Exact</th><th>Round pts</th></tr></thead><tbody>
  ${visible
    .map(
      (r) =>
        `<tr class="${r === selected ? 'highlight' : ''}"><td>${format(r)}</td><td>${pct(r.win)}</td><td>${pct(r.exact)}</td><td>${r.score.toFixed(2)}</td></tr>`,
    )
    .join('')}</tbody></table>
  <h3>Game win estimates by choice</h3>
  <div class="scroll"><table><thead><tr><th>Player</th>${visible.map((r) => `<th>${format(r)}</th>`).join('')}</tr></thead>
  <tbody>${names.map((name, i) => `<tr><td>${name}</td>${visible.map((r) => `<td class="${r === selected ? 'highlight' : ''}">${pct(r.equity[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${holdings}
  <h3>Tricks won</h3>${graph(selected)}
  <p>Each row simulates a different choice with the same sample of deals. Bots approximate future play and calls. The model respects known voids but doesn’t yet infer strength from bids. Tied leaders split the estimated chance of winning a fresh playoff.</p>`
}
