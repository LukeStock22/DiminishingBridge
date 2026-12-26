import { file, label } from './rules.js'

export const opportunityTrials = 1024
const pct = (value) => (100 * value).toFixed(1) + '%'

export function opportunityHands(history) {
  return history.flatMap(({ before }, index) => {
    if (before.phase !== 'call') return []
    const { active, me, round, rounds, size, hand } = before
    return [{
      index,
      player: active[me],
      round,
      playoff: round > rounds,
      count: active.length,
      size,
      hand: [...hand],
    }]
  })
}

export function opportunitySummary(items, results) {
  const regular = items.filter((item) => !item.playoff)
  const completed = regular.filter((item) => results.has(item.index))
  if (!regular.length || completed.length !== regular.length) return null
  const exact = completed.reduce((sum, item) => sum + results.get(item.index).exact, 0)
  const points = completed.reduce((sum, item) => sum + results.get(item.index).points, 0)
  return { rounds: regular.length, exact: exact / regular.length, points, averagePoints: points / regular.length }
}

export function opportunityOrder(byPlayer, results, metric) {
  return byPlayer.map((hands, player) => ({ player, summary: opportunitySummary(hands, results) }))
    .sort((a, b) => {
      if (!a.summary || !b.summary) return Number(Boolean(b.summary)) - Number(Boolean(a.summary)) || a.player - b.player
      return b.summary[metric] - a.summary[metric] || a.player - b.player
    }).map(({ player }) => player)
}

let gameKey, items = [], cache = new Map(), worker, redraw, failed = false
const listeners = new Set()
export function onOpportunities(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
// Each player's regular-round totals for the Overall page, or null while they are being worked out.
export const opportunityTotals = (players) =>
  players.map((_, player) => opportunitySummary(items.filter((item) => item.player === player), cache))

function stopWorker() {
  worker?.terminate()
  worker = null
}

function runAnalysis() {
  if (worker || !items.length) return
  const pending = items.filter((item) => !cache.has(item.index))
  if (!pending.length) return
  failed = false
  const active = new Worker('/hand-opportunities-worker.js', { type: 'module' })
  worker = active
  active.onmessage = ({ data }) => {
    if (worker !== active) return
    cache.set(data.index, data)
    if (cache.size === items.length) stopWorker()
    redraw?.()
    for (const listener of listeners) listener()
  }
  active.onerror = () => {
    if (worker !== active) return
    stopWorker()
    failed = true
    redraw?.()
  }
  active.postMessage({ hands: pending, count: opportunityTrials })
}

export function syncOpportunities(data) {
  if (data?.view?.phase !== 'over' || !Array.isArray(data.history)) {
    stopWorker()
    gameKey = undefined
    items = []
    cache = new Map()
    failed = false
    return
  }
  const next = opportunityHands(data.history)
  const key = JSON.stringify([data.code, next])
  if (key === gameKey) return
  stopWorker()
  gameKey = key
  items = next
  cache = new Map()
  failed = false
  runAnalysis()
}

export function opportunityColor(value, values, metric = 'exact') {
  if (values.length < 2) return ''
  const low = Math.min(...values), high = Math.max(...values)
  if (high - low < (metric === 'exact' ? 0.03 : 0.5)) return ''
  return `hsl(${Math.round(8 + 132 * (value - low) / (high - low))} 66% 70%)`
}

export function matchesOpportunityBid(result, metric, actual) {
  return Boolean(result && (metric === 'exact' ? result.exactBids : result.pointBids).includes(actual))
}

export function openOpportunities(data, dialog, escape, startMetric = 'exact') {
  syncOpportunities(data)
  const byPlayer = data.players.map((_, player) => items.filter((item) => item.player === player))
  const rounds = [...new Set(items.map((item) => item.round))].sort((a, b) => a - b)
  const roundName = (item) => item.playoff ? 'P' + (item.round - data.history[item.index].before.rounds) : 'R' + item.round
  const cards = (hand) => [...hand].sort((a, b) => b - a)
    .map((card) => `<img src="${file(card)}" alt="${label(card)}" loading="lazy">`).join('')
  let metric = startMetric, selected
  dialog('Hand opportunities', `<div id="hand-opportunities">
    <p>Estimates use only each player's starting hand and the round setup. They describe opportunities, not playing skill or guaranteed outcomes. Regular-round averages and totals exclude playoffs.</p>
    <div class="opportunity-controls">
      <div class="review-sections opportunity-metric" role="group" aria-label="Opportunity metric">
        <button type="button" data-metric="exact" aria-pressed="${metric === 'exact'}">Exact call %</button>
        <button type="button" data-metric="points" aria-pressed="${metric === 'points'}">Expected points</button>
      </div>
    </div>
    <p class="opportunity-progress" role="status"></p>
    <div id="opportunity-content" class="opportunity-content"></div>
    <p class="opportunity-error" role="alert" hidden>Analysis stopped. <button type="button" class="plain" data-opportunity-retry>Retry</button></p>
    <p class="opportunity-note">Each hand uses ${opportunityTrials.toLocaleString()} shared simulated deals. A check means the actual bid matches a best bid for the selected metric. Close estimates can change.</p>
    <dialog class="opportunity-dialog" aria-labelledby="opportunity-dialog-title">
      <div class="paneltitle"><h2 id="opportunity-dialog-title"></h2><button type="button" class="plain" data-close-hand aria-label="Close hand details">×</button></div>
      <div class="opportunity-hand"><div class="opportunity-cards"></div><p></p></div>
    </dialog>
  </div>`)
  const root = document.querySelector('#hand-opportunities')
  const content = root.querySelector('.opportunity-content')
  const handDialog = root.querySelector('.opportunity-dialog')

  function drawContent() {
    content.innerHTML = `<p class="opportunity-legend">Colors compare players in the same round. Green is higher and red is lower. Gray means one player, incomplete analysis, or a spread below ${metric === 'exact' ? '3 percentage points' : '0.5 points'}.</p>
        <div class="opportunity-grid" tabindex="0" role="region" aria-label="Hand opportunities by player and round">
          <div class="opportunity-grid-row opportunity-grid-head" style="--rounds:${rounds.length}">
            <span>${metric === 'exact' ? 'Player / avg' : 'Player / total'}</span>${rounds.map((round) => `<span>${roundName(items.find((item) => item.round === round))}</span>`).join('')}
          </div>
          ${byPlayer.map((hands, player) => `<div class="opportunity-grid-row" data-player-row="${player}" style="--rounds:${rounds.length}">
            <div class="opportunity-grid-player ${player === data.seat ? 'opportunity-self' : ''}" title="${escape(data.players[player].name)}"><strong>${escape(data.players[player].name)}</strong><small data-grid-summary="${player}">…</small></div>
            ${rounds.map((round) => {
              const hand = hands.find((item) => item.round === round)
              return hand ? `<button type="button" class="opportunity-cell" data-hand="${hand.index}"><span>…</span><i hidden aria-hidden="true">✓</i></button>` : '<span class="opportunity-empty">—</span>'
            }).join('')}
          </div>`).join('')}
        </div>
        `
    update()
  }

  function detail(item, result) {
    const actual = data.history[item.index].action
    if (!result) return `Called ${actual}. Analysis is ${failed ? 'unavailable' : 'in progress'}.`
    return `Called ${actual}. Best exact-call chance ${pct(result.exact)} with bid ${result.exactBids.join(' or ')}. Best expected round points ${result.points.toFixed(2)} with bid ${result.pointBids.join(' or ')}.`
  }

  function update() {
    if (!root.isConnected) return
    const pending = items.length - cache.size
    root.querySelector('.opportunity-progress').textContent = failed
      ? 'Analysis stopped.'
      : pending ? `Analyzed ${cache.size} of ${items.length} hands…` : `Analysis complete · ${items.length} hands`
    root.querySelector('.opportunity-error').hidden = !failed
    const parent = content.querySelector('.opportunity-grid')
    const rows = [...parent.querySelectorAll('[data-player-row]')]
    const order = opportunityOrder(byPlayer, cache, metric)
    if (order.some((player, index) => Number(rows[index].dataset.playerRow) !== player)) {
      const focused = document.activeElement
      order.forEach((player) => parent.append(rows.find((row) => Number(row.dataset.playerRow) === player)))
      if (focused && focused !== document.body && !focused.matches(':focus')) focused.focus({ preventScroll: true })
    }
    byPlayer.forEach((hands, player) => {
      const summary = opportunitySummary(hands, cache)
      root.querySelector(`[data-grid-summary="${player}"]`).textContent = summary
        ? metric === 'exact' ? pct(summary.exact) : summary.points.toFixed(1) + ' pts'
        : failed ? '—' : '…'
    })
    for (const hand of items) {
      const result = cache.get(hand.index)
      const cell = root.querySelector(`[data-hand="${hand.index}"]`)
      const peers = items.filter((item) => item.round === hand.round)
      const values = peers.every((item) => cache.has(item.index)) ? peers.map((item) => cache.get(item.index)[metric]) : []
      const actual = data.history[hand.index].action
      const matches = matchesOpportunityBid(result, metric, actual)
      const value = result ? metric === 'exact' ? pct(result.exact) : result.points.toFixed(1) : failed ? '—' : '…'
      cell.querySelector('span').textContent = value
      cell.querySelector('i').hidden = !matches
      cell.style.background = result ? opportunityColor(result[metric], values, metric) : ''
      cell.classList.toggle('opportunity-colored', Boolean(cell.style.background))
      cell.setAttribute('aria-haspopup', 'dialog')
      cell.setAttribute('aria-label', `${data.players[hand.player].name}, ${roundName(hand)}, ${result ? value + (metric === 'exact' ? ' best exact-call chance' : ' expected points') : failed ? 'not analyzed' : 'analyzing'}${matches ? ', actual bid matches a best bid' : ''}. Show starting hand.`)
    }
    const hand = items.find((item) => item.index === selected)
    if (hand && handDialog.open) {
      handDialog.querySelector('p').textContent = detail(hand, cache.get(hand.index))
    }
  }

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.metric) {
      metric = button.dataset.metric
      root.querySelectorAll('[data-metric]').forEach((option) => option.setAttribute('aria-pressed', String(option.dataset.metric === metric)))
      drawContent()
    } else if (button.dataset.hand !== undefined) {
      selected = Number(button.dataset.hand)
      const hand = items.find((item) => item.index === selected)
      handDialog.querySelector('h2').textContent = `${data.players[hand.player].name} · ${roundName(hand)}`
      handDialog.querySelector('.opportunity-cards').innerHTML = cards(hand.hand)
      handDialog.querySelector('p').textContent = detail(hand, cache.get(hand.index))
      handDialog.showModal()
    } else if (button.hasAttribute('data-close-hand')) {
      handDialog.close()
    } else if (button.hasAttribute('data-opportunity-retry')) {
      failed = false
      runAnalysis()
      update()
    }
  })
  redraw = update
  root.closest('dialog').addEventListener('close', () => {
    if (redraw === update) redraw = null
  }, { once: true })
  drawContent()
}
