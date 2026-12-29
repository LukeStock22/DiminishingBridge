import { accuracy, accuracyText } from './decision-map.js'
import { analyzeEveryone, byPlayer, failed, moments, odds, onAnalysis, scores } from './game-analysis.js'
import { momentX } from './game-odds.js'
import { onOpportunities, opportunityTotals } from './hand-opportunities.js'
import { icon } from './icons.js'
import { label } from './rules.js'
import { retryList } from './retry.js'
import { movement, standings } from './standings.js'

// You are always gold. Rivals keep one color each in seat order, and the sixth onward are dashed.
const palette = ['#338ced', '#00a888', '#9887ef', '#0aac23', '#e24d8b']
export function lineStyle(seat, own) {
  if (seat === own) return { color: '#f3cb84', width: 3, dash: '' }
  const place = seat - Number(own >= 0 && seat > own)
  return { color: palette[place % palette.length], width: 2, dash: place < palette.length ? '' : '6 4' }
}

const pp = (gap) => (gap * 100).toFixed(1) + ' pp'
const chance = (p) => (p > 0 && p < 0.01 ? '<1%' : p < 1 && p > 0.99 ? '>99%' : Math.round(p * 100) + '%')

const percent = (group) => (group.pending ? '…' : accuracyText(group).replace('100.0', '100'))

// Every clear mistake in the game, placed at the step when that bid or trick was finished.
export function mistakes(players, results) {
  return players.flatMap((moves, seat) => moves.flatMap((item) => {
    const score = scores.get(item.index)
    if (score?.grade !== 'Mistake' && score?.grade !== 'Blunder') return []
    const { round, size } = item.move.before
    // Bids are in at step 0, and trick 1 is finished at step 1.
    return results[round - 1] ? [{ ...item, seat, score, x: momentX(round - 1, item.trick, size) }] : []
  }))
}

// A player's chance at any point, drawn straight between the moments that are ready.
export function chanceAt(line, x) {
  const after = line.findIndex((p) => p.x >= x)
  if (after < 0) return line.at(-1).y
  if (!after || line[after].x === x) return line[after].y
  const a = line[after - 1], b = line[after]
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)
}

const action = ({ trick }, value) => (trick ? label(value) : 'Bid ' + value)
const change = (m) => `${action(m, m.move.action)} → ${m.trick ? label(m.score.best) : m.score.best}`
const shortRound = (round) => round.replace('Round ', 'R').replace('Playoff ', 'P')
const place = (m) => `${shortRound(m.round)}${m.trick ? ' · T' + m.trick : ''}`

// Replacing a button mid-tap loses the tap, so only write what changed.
function write(element, html) {
  if (element.written === html) return
  element.written = html
  element.innerHTML = html
}

let mounted

export function closeOverview() {
  mounted?.stop()
  mounted = null
}

export function renderOverview(root, data, { avatar, escape, tabs }) {
  const old = root.querySelector('#overview')
  if (old && mounted?.root === old) return mounted.update()
  closeOverview()
  analyzeEveryone()

  const { players, results, seat: own } = data
  const name = (seat) => (seat === own ? 'You' : escape(players[seat].name))
  const final = standings(players, data.scores, results.at(-1))
  const places = movement(data.scores, results)
  const { rounds } = data.history[0].before
  const winner = final[0]
  const note = (id, text) => `<p class="overview-note" id="${id}" hidden>${text}</p>`
  const info = (id, text) => `<button class="plain overview-info" data-note="${id}" aria-expanded="false" aria-controls="${id}" aria-label="${text}" title="${text}">${icon('info')}</button>`
  const person = (seat) => `${avatar(players[seat])}<b>${name(seat)}</b>`
  const style = (seat) => lineStyle(seat, own)
  const swatch = (seat) => {
    const { color, width, dash } = style(seat)
    return `<svg class="swatch" viewBox="0 0 16 4" aria-hidden="true"><path d="M0 2h16" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash ? '5 3' : ''}"/></svg>`
  }

  root.innerHTML = `${tabs}<div id="overview">
    <div class="overview-head">
      <h2>${name(winner.seat)} ${winner.seat === own ? 'win' : 'wins'}!</h2>
      <button class="outline" data-do="share-result">Share result</button>
      <button class="gold" data-do="review-player" data-id="${own}">See your analysis ${icon('right')}</button>
    </div>
    <section class="panel overview-odds">
      <div class="overview-title"><h3>Chance to win ${info('odds-note', 'About this chart')}</h3><span class="mistake-key"><i></i>Mistake <i class="blunder"></i>Blunder</span></div>
      ${note('odds-note', 'Estimated with every hand face up, so the chances add up to 100%. A player’s own page uses only what they could see at the time, so its numbers differ. Red dots are judged that way too: a mistake can still turn out well.')}
      <div class="odds-chart" tabindex="0" role="slider" aria-label="Moment in the game" aria-valuemin="0" aria-valuemax="${moments.length}"></div>
      <div class="odds-moment"><strong></strong><div></div></div>
      <div class="odds-legend" role="group" aria-label="Highlight a player">${final.map(({ seat }) =>
        `<button data-line="${seat}" class="${seat === own ? 'own' : ''}" aria-pressed="false">${swatch(seat)}<span>${name(seat)}</span><b>…</b></button>`).join('')}</div>
    </section>
    <section class="panel overview-players">
      <div class="overview-title"><h3>Players ${info('accuracy-note', 'About accuracy')}</h3><small role="status"></small></div>
      ${note('accuracy-note', 'Accuracy is 100% minus the total win chance given up by those choices. Forced cards don’t count. Choose a player to see every move.')}
      <table><thead><tr><th aria-label="Place"></th><th>Player</th><th>Points</th><th>Bidding</th><th>Card play</th><th>Mistakes</th><th aria-hidden="true"></th></tr></thead>
      <tbody>${final.map(({ seat, score }) => `<tr data-do="review-player" data-id="${seat}" class="${seat === own ? 'you' : ''}">
        <td>${places[seat].place}</td><td><button class="player-link" data-do="review-player" data-id="${seat}" aria-label="${seat === own ? 'See your analysis' : 'See ' + escape(players[seat].name) + '’s analysis'}">${person(seat)}</button></td>
        <td>${score}</td><td data-bids="${seat}">…</td><td data-plays="${seat}">…</td><td data-mistakes="${seat}">…</td><td>${icon('right')}</td></tr>`).join('')}</tbody></table>
      <p class="overview-error" role="alert" hidden>Analysis stopped. <button class="plain" data-do="retry-analysis">Try again</button></p>
    </section>
    <div class="overview-pair">
      <section class="panel overview-mistakes"><div class="overview-title"><h3>Biggest mistakes</h3><small>Win chance lost</small></div><div class="overview-moves"></div><button class="outline map-open" data-do="replay-mistakes" hidden></button></section>
      <section class="panel overview-hands">
        <div class="overview-title"><h3>Hand opportunities ${info('hands-note', 'About hand opportunities')}</h3></div>
        ${note('hands-note', 'What each player’s starting hands were worth before any card was played. It shows how good the cards were, not how well they were used. Playoffs are left out.')}
        <table><thead><tr><th>Player</th><th>Best exact call</th><th>Expected points</th></tr></thead>
        <tbody>${final.map(({ seat }) => `<tr class="${seat === own ? 'you' : ''}"><td>${name(seat)}</td><td data-exact="${seat}">…</td><td data-expected="${seat}">…</td></tr>`).join('')}</tbody></table>
        <button class="outline map-open" data-do="opportunities">See every hand ${icon('right')}</button>
      </section>
    </div>
  </div>`

  const page = root.querySelector('#overview')
  const chart = page.querySelector('.odds-chart')
  const stops = [{ x: 0 }, ...moments]
  let cursor = stops.length - 1, line = null, hovered = null, geometry, dots = []

  // Until a player's chance is worked out for a moment, the line runs straight past it.
  function lines() {
    const start = { x: 0, odds: players.map(() => 1 / players.length) }
    const ready = [start, ...moments.flatMap((m, i) => (odds[i] ? [{ x: m.x, odds: odds[i] }] : []))]
    return players.map((_, seat) => ready.map((p) => ({ x: p.x, y: p.odds[seat] })))
  }
  function momentName(i) {
    const m = stops[i]
    if (!i) return 'Start'
    if (i === stops.length - 1) return 'Final'
    const round = m.round < rounds ? 'Round ' + (m.round + 1) : 'Playoff ' + (m.round + 1 - rounds)
    return round + ' · ' + (m.trick === m.size ? 'Finished' : m.trick ? 'After trick ' + m.trick : 'Bids in')
  }
  // Mistakes belong to the nearest moment on the chart, which matters when long rounds skip tricks.
  const nearest = (x) => stops.reduce((best, stop, i) => (Math.abs(stop.x - x) < Math.abs(stops[best].x - x) ? i : best), 0)

  function draw() {
    const width = chart.clientWidth
    if (!width) return
    const height = width < 560 ? 230 : Math.min(340, Math.max(270, innerHeight * 0.36))
    const box = { left: 38, right: width - 8, top: 10, bottom: height - 24 }
    const X = (x) => box.left + ((box.right - box.left) * x) / results.length
    const Y = (y) => box.bottom - (box.bottom - box.top) * y
    const paths = lines()
    geometry = { box, X, Y, paths }
    const step = Math.ceil(24 / ((box.right - box.left) / results.length))
    const focus = hovered ?? line
    const found = mistakes(byPlayer, results)
    dots = found.map((m) => ({ ...m, cx: X(m.x), cy: Y(chanceAt(paths[m.seat], m.x)) }))
    // Draw you last, so your line stays on top.
    const order = [...players.keys()].sort((a, b) => Number(a === own) - Number(b === own) || Number(a === focus) - Number(b === focus))
    chart.innerHTML = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
      ${[0, 0.25, 0.5, 0.75, 1].map((y) => `<path class="grid" d="M${box.left} ${Y(y)}H${box.right}"/>${y % 0.5 ? '' : `<text x="${box.left - 7}" y="${Y(y) + 4}" text-anchor="end">${y * 100}%</text>`}`).join('')}
      ${results.map((_, r) => `${r ? `<path class="round" d="M${X(r)} ${box.top}V${box.bottom}"/>` : ''}${r % step === 0 || r >= rounds ? `<text x="${X(r + 0.5)}" y="${height - 6}" text-anchor="middle">${r < rounds ? (r || step > 1 ? '' : 'R') + (r + 1) : 'P' + (r + 1 - rounds)}</text>` : ''}`).join('')}
      ${order.map((seat) => {
        const { color, width: thick, dash } = style(seat)
        return `<path class="odds-line ${focus !== null && focus !== seat ? 'dim' : ''}" d="${paths[seat].map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join('')}" stroke="${color}" stroke-width="${thick}" stroke-dasharray="${dash}"/>`
      }).join('')}
      ${dots.filter((d) => focus === null || d.seat === focus).map((d) => `<circle class="mistake" cx="${d.cx}" cy="${d.cy}" r="${d.score.grade === 'Blunder' ? 5 : 3.5}"/>`).join('')}
      <g class="cursor"></g></svg>`
    drawCursor()
  }

  function drawCursor() {
    if (!geometry) return
    const { box, X, Y, paths } = geometry
    const { x } = stops[cursor]
    const last = cursor === stops.length - 1
    const focus = hovered ?? line
    const here = dots.filter((d) => nearest(d.x) === cursor && (focus === null || d.seat === focus))
    chart.querySelector('.cursor').innerHTML = (last ? '' : `<path d="M${X(x)} ${box.top}V${box.bottom}"/>`) +
      (last ? '' : paths.map((path, seat) => (focus === null || focus === seat ? `<circle cx="${X(x)}" cy="${Y(chanceAt(path, x))}" r="4" fill="${style(seat).color}"/>` : '')).join('')) +
      here.map((d) => `<circle class="here" cx="${d.cx}" cy="${d.cy}" r="8"/>`).join('')
    const title = momentName(cursor)
    page.querySelector('.odds-moment strong').textContent = title
    write(page.querySelector('.odds-moment div'), here.map((d) =>
      `<button class="plain" data-do="map-jump" data-id="${d.index}"><i class="${d.score.grade === 'Blunder' ? 'blunder' : ''}"></i>${name(d.seat)} · ${change(d)} ${icon('right')}</button>`).join(''))
    for (const button of page.querySelectorAll('[data-line]')) {
      const seat = Number(button.dataset.line)
      const ready = !cursor || odds[cursor - 1]
      button.querySelector('b').textContent = ready ? chance(chanceAt(paths[seat], x)) : '…'
      button.setAttribute('aria-pressed', String(line === seat))
    }
    chart.setAttribute('aria-valuenow', cursor)
    chart.setAttribute('aria-valuetext', title + ', ' + players.map((p, seat) => (seat === own ? 'you' : p.name) + ' ' + chance(chanceAt(paths[seat], x))).join(', '))
  }

  function update() {
    draw()
    const all = mistakes(byPlayer, results)
    let done = 0, total = 0
    byPlayer.forEach((moves, seat) => {
      const { bids, plays } = accuracy(moves, scores)
      const left = bids.pending + plays.pending
      total += moves.length
      done += moves.length - left
      page.querySelector(`[data-bids="${seat}"]`).textContent = percent(bids)
      page.querySelector(`[data-plays="${seat}"]`).textContent = percent(plays)
      page.querySelector(`[data-mistakes="${seat}"]`).textContent = left ? '…' : all.filter((m) => m.seat === seat).length
    })
    page.querySelector('.overview-players small').textContent = done < total && !failed ? `Analyzing ${Math.floor((100 * done) / total)}%` : ''
    page.querySelector('.overview-error').hidden = !failed
    const worst = all.sort((a, b) => b.score.gap - a.score.gap).slice(0, Math.max(5, players.length))
    const list = page.querySelector('.overview-moves')
    const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : null
    write(list, worst.map((m) => `<button class="moment ${m.seat === own ? 'own' : ''}" data-do="map-jump" data-id="${m.index}">
        ${avatar(players[m.seat])}<span><strong>${name(m.seat)}</strong><small>${place(m)}</small></span><span>${change(m)}</span><b>−${pp(m.score.gap)}</b></button>`).join('') ||
      `<p>${done < total ? 'Analyzing…' : 'No clear mistakes in this game.'}</p>`)
    const again = byPlayer[own]?.every((m) => scores.has(m.index)) ? retryList(byPlayer[own], scores).length : 0
    const replay = page.querySelector('[data-do=replay-mistakes]')
    replay.hidden = !again
    write(replay, `Replay your ${again > 1 ? again + ' biggest mistakes' : 'mistake'} ${icon('right')}`)
    if (focused && !list.contains(document.activeElement)) list.querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true })
    opportunityTotals(players).forEach((summary, seat) => {
      page.querySelector(`[data-exact="${seat}"]`).textContent = summary ? (summary.exact * 100).toFixed(1) + '%' : '…'
      page.querySelector(`[data-expected="${seat}"]`).textContent = summary ? summary.points.toFixed(1) : '…'
    })
  }

  const local = (event) => {
    const { left, top } = chart.getBoundingClientRect()
    return [event.clientX - left, event.clientY - top]
  }
  const dotNear = ([x, y], reach) => {
    const focus = hovered ?? line
    const near = dots.filter((d) => focus === null || d.seat === focus)
      .map((d) => ({ d, far: Math.hypot(d.cx - x, d.cy - y) })).sort((a, b) => a.far - b.far)[0]
    return near?.far <= reach ? near.d : null
  }
  function point(event) {
    if (!geometry) return
    const at = local(event)
    const dot = dotNear(at, event.pointerType === 'mouse' ? 9 : 18)
    const { box } = geometry
    cursor = nearest(dot ? dot.x : ((at[0] - box.left) / (box.right - box.left)) * results.length)
    chart.classList.toggle('on-dot', Boolean(dot))
    drawCursor()
  }
  chart.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || event.buttons) point(event)
  })
  let pointer
  chart.addEventListener('pointerdown', (event) => {
    pointer = event.pointerType
    point(event)
  })
  // With a mouse, a red dot opens its move. On a touch screen the first tap shows what it was.
  chart.addEventListener('click', (event) => {
    if (pointer !== 'mouse') return
    const dot = dotNear(local(event), 9)
    if (dot) page.querySelector(`.odds-moment [data-id="${dot.index}"]`)?.click()
  })
  chart.addEventListener('keydown', (event) => {
    const move = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -stops.length, End: stops.length }[event.key]
    if (!move || event.altKey || event.metaKey || event.ctrlKey) return
    event.preventDefault()
    cursor = Math.max(0, Math.min(stops.length - 1, cursor + move))
    drawCursor()
  })
  page.addEventListener('click', (event) => {
    const button = event.target.closest('[data-note], [data-line]')
    if (!button) return
    if (button.dataset.note) {
      const text = page.querySelector('#' + button.dataset.note)
      text.hidden = !text.hidden
      button.setAttribute('aria-expanded', String(!text.hidden))
    } else {
      const seat = Number(button.dataset.line)
      line = line === seat ? null : seat
      hovered = null
      draw()
    }
  })
  for (const type of ['pointerover', 'pointerout'])
    page.querySelector('.odds-legend').addEventListener(type, (event) => {
      if (event.pointerType !== 'mouse') return
      const button = type === 'pointerover' && event.target.closest('[data-line]')
      const next = button ? Number(button.dataset.line) : null
      if (next === hovered) return
      hovered = next
      draw()
    })

  const resize = new ResizeObserver(draw)
  resize.observe(chart)
  const offs = [onAnalysis(update), onOpportunities(update)]
  mounted = { root: page, update, stop: () => { resize.disconnect(); offs.forEach((off) => off()) } }
  update()
}
