import { grade } from './review.js'
import { label } from './rules.js'

let worker, game, owner, redraw
const scores = new Map()
const pct = (x) => (x * 100).toFixed(1) + '%'
const pp = (x) => (x * 100).toFixed(1) + ' pp'
export function updateGrade(index, stats, action) {
  if (stats.trials < 256 || stats.trials <= (scores.get(index)?.trials ?? 0)) return
  scores.set(index, grade(stats, action))
  redraw?.()
}
function stopReview() {
  redraw = null
  worker?.terminate()
  worker = null
  owner = null
}
export function renderReview(data, index, escape) {
  const root = document.querySelector('#recap')
  if (!root) {
    stopReview()
    return
  }
  const id = data.code + '-' + data.version
  if (game !== id) {
    stopReview()
    game = id
    scores.clear()
  }
  const focus = data.history[index].before
  const seat = focus.active[focus.me]
  const moves = data.history.flatMap((move, i) =>
    move.before.active[move.before.me] === seat ? [{ index: i, move }] : [],
  )
  if (owner !== seat || !worker) {
    stopReview()
    owner = seat
    const items = moves.filter((m) => !scores.has(m.index))
    worker = new Worker('/review-worker.js', { type: 'module' })

    worker.postMessage({
      items: items.map(({ index, move }) => ({
        index,
        move: { action: move.action, before: { ...move.before, known: undefined } },
      })),
    })
  }
  // Redraw in the current selection even if analysis started on a different move.
  redraw = draw
  worker.onmessage = ({ data: result }) => {
    if ((scores.get(result.index)?.trials ?? 0) >= result.trials) return
    scores.set(result.index, result)
    draw()
  }
  function draw() {
    const rows = moves.map((m) => ({ ...m, ...scores.get(m.index) }))
    const ready = rows.filter((r) => r.grade)
    const scored = ready.filter((r) => r.grade !== 'Forced')
    const important = scored.filter((r) => r.gap > r.margin).sort((a, b) => b.gap - a.gap)
    const current = rows.find((r) => r.index === index)
    const fmt = (m, a) => (m.move.before.phase === 'call' ? 'Call ' + a : label(a))
    const name = escape(data.players[seat].name)
    const loss = scored.reduce((x, r) => x + r.gap, 0)
    const gradeClass = (r) => (r.gap > r.margin ? 'miss' : 'good')
    const picks = ready.filter((r) => r.grade === 'Top choice').length
    const select = rows
      .map((r, i) => {
        const height = r.grade ? Math.max(2, r.win * 100) : 0
        const text =
          'Round ' +
          r.move.before.round +
          ' · ' +
          fmt(r, r.move.action) +
          (r.grade ? ' · ' + pct(r.win) + ' · ' + r.grade : '')
        return `<button class="${r.grade ? gradeClass(r) : ''} ${r === current ? 'chosen' : ''}" data-do="jump" data-id="${r.index}" title="${text}" aria-label="Decision ${i + 1}, ${text}"><i style="height:${height}%"></i></button>`
      })
      .join('')
    const detail = current.grade
      ? `<div class="verdict ${gradeClass(current)}"><b>${current.grade}</b> · ${fmt(current, current.move.action)}${current.gap > 0 ? ' → ' + fmt(current, current.best) + ' · ' + pp(current.gap) + (current.grade === 'Close' ? ' gap within uncertainty' : ' better for game win') : ''}</div>
     <p>Game win ${pct(current.win)} · Exact ${pct(current.exact)} · Round points missed ${current.points.toFixed(2)} · ${current.trials.toLocaleString()} trials</p>`
      : '<p>Evaluating this decision…</p>'
    if (!root.querySelector('#review-player'))
      root.innerHTML = `<div class="paneltitle"><h2>Game review</h2><select aria-label="Review player" id="review-player">${data.players.map((p, i) => `<option value="${i}" ${i === seat ? 'selected' : ''}>${escape(p.name)}</option>`).join('')}</select></div>
   <div class="review-body"></div>`
    root.querySelector('.review-body').innerHTML =
      `<p>${name} · ${ready.length}/${moves.length} evaluated · Personal view</p>
   <div class="recap-metrics"><div>Top choices<b>${picks}/${scored.length}</b></div><div>Close<b>${scored.filter((r) => r.grade === 'Close').length}</b></div><div>Avg. win drop<b>${scored.length ? pp(loss / scored.length) : '–'}</b></div></div>
   <div class="recap-title">Game win after each choice <span>0–100%</span></div>
   <div class="timeline">${select}</div>
   ${detail}
   <div class="recap-title">Biggest opportunities</div>
   ${
     important
       .slice(0, 4)
       .map(
         (r) =>
           `<button class="moment" data-do="jump" data-id="${r.index}"><span>R${r.move.before.round} · ${fmt(r, r.move.action)} → ${fmt(r, r.best)}</span><b>+${pp(r.gap)}</b></button>`,
       )
       .join('') || '<p>No clear misses so far.</p>'
   }
   <p>Choose a bar to replay. Coral marks gaps beyond the paired sampling margin. Grades exclude forced plays from averages and can change with deeper analysis.</p>`
  }
  draw()
}
