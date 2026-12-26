import { accuracyHighlights, decisionMap, roundMisses } from './decision-map.js'
import { sections } from './review-navigation.js'
import { grade } from './review.js'
import { label } from './rules.js'

let worker, game, owner, redraw
let wholeGame = true
export function toggleChart() {
  wholeGame = !wholeGame
  redraw?.()
}
const scores = new Map()
const pct = (x) => (x * 100).toFixed(1) + '%'
const pp = (x) => (x * 100).toFixed(1) + ' pp'
export function mapPanel(nav) {
  return '<div id="decision-map">' + decisionMap(nav, scores) + '</div>'
}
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
export function renderReview(data, nav, escape) {
  const root = document.querySelector('#recap')
  if (!root) {
    wholeGame = true
    stopReview()
    return
  }
  const id = data.code + '-' + data.version
  if (game !== id) {
    stopReview()
    game = id
    scores.clear()
  }
  const {
    seat,
    section,
    moves,
    current: { index },
  } = nav
  if (owner !== seat || !worker) {
    stopReview()
    owner = seat
    const items = nav.allMoves.filter((m) => !scores.has(m.index))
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
  const bidding = section === 'call'
  const results = bidding
    ? moves.map(({ move: { before, action } }) => ({
        bid: action,
        won: data.results[before.round - 1].won[before.me],
      }))
    : []
  const made = results.filter((r) => r.bid === r.won).length
  function draw() {
    const map = document.querySelector('dialog[open] #decision-map')
    if (map) {
      const offset = map.querySelector('.map-grid').scrollLeft
      const focus = document.activeElement?.dataset?.id
      map.innerHTML = decisionMap(nav, scores)
      map.querySelector('.map-grid').scrollLeft = offset
      if (focus) map.querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true })
    }
    const full = bidding || wholeGame
    const rows = moves.map((m) => ({ ...m, ...scores.get(m.index) }))
    const ready = rows.filter((r) => r.grade)
    const scored = ready.filter((r) => r.grade !== 'Forced')
    const important = scored.filter((r) => r.gap > r.margin).sort((a, b) => b.gap - a.gap)
    const current = rows.find((r) => r.index === index)
    const fmt = (m, a) => (m.move.before.phase === 'call' ? 'Bid ' + a : label(a))
    const loss = scored.reduce((x, r) => x + r.gap, 0)
    const gradeClass = (r) => (r.gap > r.margin ? 'miss' : 'good')
    const picks = ready.filter((r) => r.grade === 'Top choice').length
    const select = rows
      .filter((r) => full || r.round === current.round)
      .map((r) => {
        const height = r.grade ? Math.max(2, r.win * 100) : 0
        const text =
          r.round + ' · ' + r.description + (r.grade ? ' · ' + pct(r.win) + ' · ' + r.grade : '')
        return `<button class="${r.grade ? gradeClass(r) : ''} ${r === current ? 'chosen' : ''}" aria-current="${r === current ? 'step' : 'false'}" data-do="jump" data-id="${r.index}" title="${text}" aria-label="${text}"><i style="height:${height}%"></i></button>`
      })
      .join('')
    const totals = roundMisses(nav.allMoves, scores, current.round)
    const round = current.round.replace('Round ', 'R').replace('Playoff ', 'P')
    const played = fmt(current, current.move.action)
    const forced = current.grade === 'Forced'
    const better = current.gap > 0 && !forced
    const detail = current.grade
      ? `<div class="verdict ${gradeClass(current)}">
          <span>${current.trick ? 'Trick ' + current.trick + ' · ' : ''}${played}${better ? ' → ' + fmt(current, current.best) : ''}</span>
          <b>${current.grade}</b>
        </div>
        <div class="move-rates">Game win <b>${pct(current.win)}</b> · Exact call <b>${pct(current.exact)}</b></div>
        ${forced ? '<p>Only legal card. No accuracy penalty.</p>' : ''}`
      : '<p>Evaluating this decision…</p>'
    const missed = `<table class="missed-table" aria-label="Missed opportunities in ${current.round}">
      <thead><tr><th>Missed</th><th>Expected pts</th><th>Win chance</th></tr></thead>
      <tbody><tr><td>This ${current.trick ? 'play' : 'bid'}</td>${current.grade ? `<td>${current.points.toFixed(2)}</td><td>${pp(current.gap)}</td>` : '<td colspan="2">Analyzing…</td>'}</tr>
      ${bidding ? '' : `<tr><td>${round} · Card plays</td>${totals.pending ? `<td colspan="2">${totals.total - totals.pending}/${totals.total} analyzed</td>` : `<td>${totals.points.toFixed(2)}</td><td>${pp(totals.gap)}</td>`}</tr>`}
      </tbody></table>`
    if (!root.querySelector('#review-player'))
      root.innerHTML = `<div class="paneltitle"><h2>Game review</h2><select aria-label="Review player" id="review-player">${data.players.map((p, i) => `<option value="${i}" ${i === seat ? 'selected' : ''}>${i === data.seat ? 'My moves' : escape(p.name)}</option>`).join('')}</select></div>
   <div class="review-body"></div>
   <details class="review-help"><summary>How to read this review</summary>
   <p>Both accuracy scores cover the full game. The chart and top choices follow your move filter. The arrow points from the actual move to the top simulated game-win estimate. Select a bar to replay that decision. Height shows the game-win forecast, including V2 at 3–6 seats when later rounds remain. Coral marks a gap larger than sampling uncertainty.</p>
   <p>Missed points compare each choice with the best expected round score. Grades and win gaps compare simulated win rates alone. One pp means one percentage point. Round totals sum card decisions only, including small uncertain gaps. Forced plays add zero. These totals measure missed opportunities and can exceed the possible score or 100 pp.</p>
   <p>Grades use Personal information before the move, even when you show the completed trick. Estimates may change as more deals are simulated.</p>
   <p class="review-thresholds"></p></details>`
    const body = root.querySelector('.review-body')
    const focused = body.contains(document.activeElement) ? document.activeElement : null
    const focusTarget = focused?.closest('.timeline') ? '.timeline button' : '.moment'
    root.querySelector('.review-thresholds').textContent = current.grade
      ? current.round +
        ' · Mistake from ' +
        pp(0.4 * current.limit) +
        ' · Blunder from ' +
        pp(current.limit) +
        ' · ' +
        current.trials.toLocaleString() +
        ' trials for this decision.'
      : ''
    const scroll = body.querySelector(
      wholeGame && !bidding ? '.timeline.whole' : '.timeline:not(.whole)',
    )?.scrollLeft
    body.innerHTML = `
   ${accuracyHighlights(nav, scores)}
   <button class="outline map-open" data-do="map">Bids &amp; plays by round <span aria-hidden="true">↗</span></button>
   <button class="outline map-open" data-do="opportunities">Hand opportunities</button>
   <div class="recap-title">${bidding ? 'Game win by bid' : `${wholeGame ? 'Full game' : current.round} · Game win <button class="plain" data-do="chart">${wholeGame ? 'Show round' : 'Show full game'}</button>`}</div>
   <div class="win-chart"><div aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div><div class="timeline${wholeGame && !bidding ? ' whole' : ''}">${select}</div></div>
   ${bidding ? `<div class="bid-results"><b>${made}/${results.length} exact calls</b><span>${current.round} · Called ${current.move.action}, won ${results[nav.position].won}</span></div>` : ''}
   ${detail}
   ${missed}
   <div class="recap-title">${sections[section]} <span>${ready.length}/${moves.length} analyzed</span></div>
   <div class="recap-metrics"><div>Top choices<b>${scored.length ? picks + '/' + scored.length : '–'}</b></div><div>Close<b>${scored.filter((r) => r.grade === 'Close').length}</b></div><div>Avg. win drop<b>${scored.length ? pp(loss / scored.length) : '–'}</b></div></div>
   <div class="recap-title">Biggest opportunities <span>Full game</span></div>
   ${
     important
       .slice(0, 3)
       .map(
         (r) =>
           `<button class="moment" data-do="jump" data-id="${r.index}"><span>${r.round.replace('Round ', 'R')}${r.trick ? ' · T' + r.trick : ''} · ${fmt(r, r.move.action)} → ${fmt(r, r.best)}</span><b>+${pp(r.gap)}</b></button>`,
       )
       .join('') ||
     (ready.length < moves.length ? '<p>Analyzing decisions…</p>' : '<p>No clear misses found.</p>')
   }`
    const chart = body.querySelector('.timeline')
    const chosen = chart.querySelector('.chosen')
    if (scroll !== undefined) chart.scrollLeft = scroll
    else if (chosen) chart.scrollLeft = chosen.offsetLeft - (chart.clientWidth - chosen.clientWidth) / 2
    if (focused) {
      const button =
        focused.dataset.do === 'jump'
          ? `${focusTarget}[data-id="${focused.dataset.id}"]`
          : `[data-do="${focused.dataset.do}"]`
      body.querySelector(button)?.focus({ preventScroll: true })
    }
  }
  draw()
}
