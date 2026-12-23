import { intent } from './strategy.js'
import { deck, label, suit } from './rules.js'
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

export function stopCoach() {
  if (!key) return
  worker.postMessage({ id: ++id })
  key = null
  prediction = null
}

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
  if (!enabled || me < 0 || !['call', 'play'].includes(phase)) stopCoach()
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
  const close = decision && prediction.winGap && prediction.winGap.gap <= prediction.winGap.margin
  const delta = best.win - selected.win
  const diff = bestPoints(rows).score - selected.score
  return (
    header +
    scope +
    `
    <div class="readout"><span>${selected.action === null ? 'Current position' : (phase === 'call' ? 'Call ' + selected.action : label(selected.action)) + ' · ' + (review ? 'played' : pending ? 'locked' : 'preview')}</span><span>${selected.method === 'forced' ? 'Forced round result' : selected.method === 'search' ? 'Endgame search' : close ? 'Close for game win' : 'Estimated'}</span></div>
    <div class="metrics"><div><span>Game win</span><strong>${pct(selected.win)}</strong></div>
    <div><span>Exact call</span><strong>${pct(selected.exact)}</strong></div></div>
    ${review ? `<p class="reviewdiff">${delta < 0.00001 ? 'Top win estimate' : '−' + (100 * delta).toFixed(1) + ' pp win chance'} · ${diff < 0.00001 ? 'Top points' : '−' + diff.toFixed(2) + ' pts'}</p>` : graph(selected)}
    ${
      decision
        ? recommend(best, 'Best for game win') + recommend(bestPoints(rows), 'Best for round points')
        : '<div class="recommend">Expected points<b>' + selected.score.toFixed(1) + '</b></div>'
    }
    <button class="detail" data-do="details">${prediction.leaves && view.size === 1 ? 'Final trick' : trials.toLocaleString() + ' simulations' + (done ? '' : '…')} · Compare ${icon('right')}</button>`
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
  const { effective, leaves } = prediction
  const spacing = selected.winError ? ' ± ' + (100 * selected.winError).toFixed(2) + ' pp' : ''
  const metrics = leaves
    ? `Searched ${leaves.toLocaleString()} legal continuations. ${selected.method === 'forced' ? 'Every reply to this choice leads to the same round totals.' : 'Replies maximize each player’s own round points, then minimize the leading rival’s score.'} ${view.size > 1 ? 'Later deals remain simulated.' : ''}`
    : `${trials.toLocaleString()} simulations using ${open && view.known ? 'all current hands' : 'the acting hand and public information'}. ${effective < trials - 1 ? 'After weighting by revealed calls, about ' + Math.round(effective).toLocaleString() + ' samples are effective.' : ''}`
  const best = visible[0],
    pointsPick = bestPoints(visible)
  function compareGap(pair, metric, scale, units) {
    if (!pair || visible.length < 2) return ''
    const move = (a) => format({ action: a })
    const gap = (pair.gap * scale).toFixed(2)
    const margin = (pair.margin * scale).toFixed(2)
    const close = pair.gap <= pair.margin
    return `<div class="recommend"><span>${metric} · ${move(pair.first)} vs ${move(pair.second)}</span><b>${gap} ± ${margin} ${units}${close ? ' · close' : ''}</b></div>`
  }
  let reason = ''
  if (best.action !== pointsPick.action) {
    const drops = pointsPick.hits.map((hit, i) => (i === view.me ? 0 : hit - best.hits[i]))
    const biggest = Math.max(...drops)
    reason = `<p>Choosing ${format(best)} over ${format(pointsPick)} trades ${(pointsPick.score - best.score).toFixed(2)} expected points for ${((best.win - pointsPick.win) * 100).toFixed(2)} percentage points of game win chance. ${biggest > 0.01 ? names[drops.indexOf(biggest)] + ' loses ' + (100 * biggest).toFixed(1) + ' percentage points of exact-call chance.' : ''}</p>`
  }
  if (
    !call &&
    selected.action !== null &&
    view.hand.length > 1 &&
    view.hand.filter((c) => suit(c) === suit(selected.action)).length === 1
  ) {
    reason += `<p>Playing ${format(selected)} leaves you void in ${['diamonds', 'clubs', 'hearts', 'spades'][suit(selected.action)]}. ${suit(selected.action) !== 3 && view.hand.some((c) => suit(c) === 3) ? 'You could trump or discard the next time that suit is led.' : ''}</p>`
  }
  const targets = !call
    ? names
        .map((name, i) => {
          const remaining = view.size - view.played.length / names.length
          const need = view.calls[i] - view.won[i]
          const status = {
            avoid: 'Avoid wins',
            maximize: 'Maximize tricks',
            must: 'Win every trick',
            seek: 'Needs ' + need,
          }
          return `<tr><td>${name}</td><td>${view.won[i]}/${view.calls[i]}</td><td>${status[intent(need, remaining)]}</td><td>${pct(selected.hits[i])}</td></tr>`
        })
        .join('')
    : ''
  return `<p>${metrics} Highlighted row shows ${state.review ? 'the move played' : 'the current preview'}.</p>
  <table><thead><tr><th>${call ? 'Call' : 'Play'}</th><th>Win game</th><th>Exact</th><th>Round pts</th></tr></thead><tbody>
  ${visible.map((r) => `<tr class="${r === selected ? 'highlight' : ''}"><td>${format(r)}</td><td>${pct(r.win)}</td><td>${pct(r.exact)}</td><td>${r.score.toFixed(2)}</td></tr>`).join('')}</tbody></table>
  ${spacing ? `<p>Approximate 95% sampling margins for this choice · game win${spacing}, exact call ± ${(100 * selected.exactError).toFixed(2)} pp, round score ± ${selected.scoreError.toFixed(2)}. These exclude errors in the strategy model.</p>` : ''}
  ${spacing && visible.length > 1 ? `<h3>Top two on the same deals</h3>${compareGap(prediction.winGap, 'Game win', 100, 'pp')}${compareGap(prediction.scoreGap, 'Round', 1, 'pts')}<p>Close means the estimated difference is within the paired sampling margin. Rankings can still change as more deals are simulated.</p>` : ''}
  ${reason}
  ${targets ? `<h3>Likely targets</h3><table><thead><tr><th>Player</th><th>Won/call</th><th>Goal</th><th>Exact</th></tr></thead><tbody>${targets}</tbody></table>` : ''}
  ${['equity', 'hits']
    .map(
      (metric, i) => `
    <h3>${i ? 'Exact call' : 'Game win'} by choice</h3>
    <div class="scroll"><table><thead><tr><th>Player</th>${visible.map((r) => `<th>${format(r)}</th>`).join('')}</tr></thead>
    <tbody>${names.map((name, j) => `<tr><td>${name}</td>${visible.map((r) => `<td class="${r === selected ? 'highlight' : ''}">${pct(r[metric][j])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
    )
    .join('')}
  ${holdings}
  <h3>Tricks won</h3>${graph(selected)}
  <p>Each choice uses the same deals. Simulations approximate future play and split tied leaders’ win chances equally. Small differences may be noise.</p>`
}
