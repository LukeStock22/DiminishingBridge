import { accuracyHighlights, decisionMap, roundMisses } from './decision-map.js'
import { about } from './explain.js'
import { onAnalysis, prioritize, record, scores } from './game-analysis.js'
import { sections } from './review-navigation.js'
import { grade } from './review.js'
import { retryList } from './retry.js'
import { icon } from './icons.js'
import { label } from './rules.js'

let redraw
let wholeGame = true
export function toggleChart() {
  wholeGame = !wholeGame
  redraw?.()
}
const pct = (x) => (x * 100).toFixed(1) + '%'
const pp = (x) => (x * 100).toFixed(1) + ' pp'
export function mapPanel(nav) {
  return '<div id="decision-map">' + decisionMap(nav, scores) + '</div>'
}
export function updateGrade(index, stats, action, view) {
  if (stats.trials >= 256) record(index, grade(stats, action, view))
}
onAnalysis(() => redraw?.())
export function renderReview(data, nav, escape) {
  const root = document.querySelector('#recap')
  if (!nav || !root) {
    if (!data?.history) wholeGame = true
    redraw = null
    return
  }
  const {
    seat,
    section,
    moves,
    current: { index },
  } = nav
  prioritize(seat)
  // Redraw in the current selection even if analysis started on a different move.
  redraw = draw
  let shown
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
    const content = map && decisionMap(nav, scores)
    // Other players' analysis redraws this too, and replacing a button mid-tap loses the tap.
    if (map && content !== map.written) {
      map.written = content
      const offset = map.querySelector('.map-grid').scrollLeft
      const { id, explain } = map.contains(document.activeElement) ? document.activeElement.dataset : {}
      map.innerHTML = content
      map.querySelector('.map-grid').scrollLeft = offset
      if (id ?? explain) map.querySelector(id ? `[data-id="${id}"]` : `[data-explain="${explain}"]`)?.focus({ preventScroll: true })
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
        ${current.why && current.gap > current.margin ? `<button class="outline see-why" data-do="why">See why ${icon('right')}</button>` : ''}
        <div class="move-rates">Game win${about('win')} <b>${pct(current.win)}</b> · Exact call <b>${pct(current.exact)}</b></div>
        ${forced ? '<p>Only legal card. No accuracy penalty.</p>' : ''}`
      : '<p>Evaluating this decision…</p>'
    const missed = `<table class="missed-table" aria-label="Missed opportunities in ${current.round}">
      <thead><tr><th>Missed${about('missed')}</th><th>Expected pts</th><th>Win chance</th></tr></thead>
      <tbody><tr><td>This ${current.trick ? 'play' : 'bid'}</td>${current.grade ? `<td>${current.points.toFixed(2)}</td><td>${pp(current.gap)}</td>` : '<td colspan="2">Analyzing…</td>'}</tr>
      ${bidding ? '' : `<tr><td>${round} · Card plays</td>${totals.pending ? `<td colspan="2">${totals.total - totals.pending}/${totals.total} analyzed</td>` : `<td>${totals.points.toFixed(2)}</td><td>${pp(totals.gap)}</td>`}</tr>`}
      </tbody></table>`
    if (!root.querySelector('.review-body'))
      root.innerHTML = `<h2>${seat === data.seat ? 'Your game' : escape(data.players[seat].name) + '’s game'}</h2>
   <div class="review-body"></div>
   <details class="review-help"><summary>How to read this review</summary>
   <p>Both accuracy scores cover the full game. The chart and top choices follow your move filter. The arrow points from the actual move to the top simulated game-win estimate. Select a bar to replay that decision. Height shows the displayed game win, which includes the winner forecast at 3–6 seats when later rounds remain. Coral marks a gap larger than sampling uncertainty.</p>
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
    // Offered once every move is graded, so the list does not change under someone.
    const replay = seat === data.seat && nav.allMoves.every((m) => scores.has(m.index)) ? retryList(nav.allMoves, scores).length : 0
    const html = `
   ${accuracyHighlights(nav, scores)}
   <button class="outline map-open" data-do="map">Bids &amp; plays by round <span aria-hidden="true">↗</span></button>
   <div class="recap-title">${bidding ? 'Game win by bid' : `${wholeGame ? 'Full game' : current.round} · Game win <button class="plain" data-do="chart">${wholeGame ? 'Show round' : 'Show full game'}</button>`}</div>
   <div class="win-chart"><div aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div><div class="timeline${wholeGame && !bidding ? ' whole' : ''}">${select}</div></div>
   ${bidding ? `<div class="bid-results"><b>${made}/${results.length} exact calls</b><span>${current.round} · Called ${current.move.action}, won ${results[nav.position].won}</span></div>` : ''}
   ${detail}
   ${missed}
   <div class="recap-title">${sections[section]} <span>${ready.length}/${moves.length} analyzed</span></div>
   <div class="recap-metrics"><div>Top choices${about('top')}<b>${scored.length ? picks + '/' + scored.length : '–'}</b></div><div>Close${about('close')}<b>${scored.filter((r) => r.grade === 'Close').length}</b></div><div>Avg. win drop${about('drop')}<b>${scored.length ? pp(loss / scored.length) : '–'}</b></div></div>
   <div class="recap-title"><span>Biggest misses${about('grades')}</span> <span>Full game</span></div>
   ${
     important
       .slice(0, 3)
       .map(
         (r) =>
           `<button class="moment" data-do="jump" data-id="${r.index}"><span>${r.round.replace('Round ', 'R')}${r.trick ? ' · T' + r.trick : ''} · ${fmt(r, r.move.action)} → ${fmt(r, r.best)}</span><b>−${pp(r.gap)}</b></button>`,
       )
       .join('') ||
     (ready.length < moves.length ? '<p>Analyzing decisions…</p>' : '<p>No clear misses found.</p>')
   }
   ${replay ? `<button class="outline map-open" data-do="replay-mistakes">Replay your ${replay > 1 ? replay + ' biggest mistakes' : 'mistake'}</button>` : ''}
   <button class="outline map-open" data-do="opportunities">Hand opportunities <span aria-hidden="true">↗</span></button>`
    // Replacing a button mid-tap loses the tap, so leave the page alone unless something changed.
    if (html === shown) return
    shown = html
    body.innerHTML = html
    const chart = body.querySelector('.timeline')
    const chosen = chart.querySelector('.chosen')
    if (scroll !== undefined) chart.scrollLeft = scroll
    else if (chosen) chart.scrollLeft = chosen.offsetLeft - (chart.clientWidth - chosen.clientWidth) / 2
    if (focused) {
      const button =
        focused.dataset.do === 'jump'
          ? `${focusTarget}[data-id="${focused.dataset.id}"]`
          : focused.dataset.explain
            ? `[data-explain="${focused.dataset.explain}"]`
            : `[data-do="${focused.dataset.do}"]`
      body.querySelector(button)?.focus({ preventScroll: true })
    }
  }
  draw()
}
