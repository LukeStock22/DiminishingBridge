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

let gameKey, items = [], cache = new Map(), worker, redraw, failed = false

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

export function openOpportunities(data, dialog, escape) {
  syncOpportunities(data)
  const byPlayer = data.players.map((_, player) => items.filter((item) => item.player === player))
  const rounds = [...new Set(items.map((item) => item.round))].sort((a, b) => a - b)
  const roundName = (item) => item.playoff ? 'P' + (item.round - data.history[item.index].before.rounds) : 'R' + item.round
  const cards = (hand) => [...hand].sort((a, b) => b - a)
    .map((card) => `<img src="${file(card)}" alt="${label(card)}" loading="lazy">`).join('')
  let metric = 'exact', grid = false, selected
  const expandedPlayers = new Set(), expandedHands = new Set()
  dialog('Hand opportunities', `<div id="hand-opportunities">
    <p>Estimates use only each player's starting hand and the round setup. They describe opportunities, not playing skill or guaranteed outcomes. Regular-round averages and totals exclude playoffs.</p>
    <div class="opportunity-controls">
      <div class="review-sections opportunity-metric" role="group" aria-label="Opportunity metric">
        <button type="button" data-metric="exact" aria-pressed="true">Exact call %</button>
        <button type="button" data-metric="points" aria-pressed="false">Expected points</button>
      </div>
      <button type="button" class="outline" data-opportunity-grid aria-expanded="false" aria-controls="opportunity-content">Show all players</button>
    </div>
    <p class="opportunity-progress" role="status"></p>
    <div id="opportunity-content" class="opportunity-content"></div>
    <p class="opportunity-error" role="alert" hidden>Analysis stopped. <button type="button" class="plain" data-opportunity-retry>Retry</button></p>
    <p class="opportunity-note">Each hand uses ${opportunityTrials.toLocaleString()} shared simulated deals. Changes compare the previous hand. A check means the actual bid matches a best bid for the selected metric. Close estimates can change.</p>
  </div>`)
  const root = document.querySelector('#hand-opportunities')
  const content = root.querySelector('.opportunity-content')

  function drawContent() {
    if (grid) {
      content.innerHTML = `<p class="opportunity-legend">Colors compare players in the same round. Green is higher and red is lower. Gray means one player, incomplete analysis, or a spread below ${metric === 'exact' ? '3 percentage points' : '0.5 points'}.</p>
        <div class="opportunity-grid" tabindex="0" role="region" aria-label="Hand opportunities by player and round">
          <div class="opportunity-grid-row opportunity-grid-head" style="--rounds:${rounds.length}">
            <span>${metric === 'exact' ? 'Player / avg' : 'Player / total'}</span>${rounds.map((round) => `<span>${roundName(items.find((item) => item.round === round))}</span>`).join('')}
          </div>
          ${byPlayer.map((hands, player) => `<div class="opportunity-grid-row" style="--rounds:${rounds.length}">
            <div class="opportunity-grid-player" title="${escape(data.players[player].name)}"><strong>${escape(data.players[player].name)}</strong><small data-grid-summary="${player}">…</small></div>
            ${rounds.map((round) => {
              const hand = hands.find((item) => item.round === round)
              return hand ? `<button type="button" class="opportunity-cell" data-hand="${hand.index}"><span>…</span><i hidden aria-hidden="true">✓</i></button>` : '<span class="opportunity-empty">—</span>'
            }).join('')}
          </div>`).join('')}
        </div>
        <div class="opportunity-selected"></div>`
    } else {
      content.innerHTML = `<div class="opportunity-players">${byPlayer.map((hands, player) => `
        <details class="opportunity-player" data-player="${player}" ${expandedPlayers.has(player) ? 'open' : ''}>
          <summary><strong>${escape(data.players[player].name)}</strong><span data-summary="${player}">Analyzing…</span></summary>
          <div class="opportunity-rounds">${hands.map((item) => `
            <details class="opportunity-round" data-detail-hand="${item.index}" ${expandedHands.has(item.index) ? 'open' : ''}>
              <summary><span>${roundName(item)} · ${item.size} ${item.size === 1 ? 'card' : 'cards'}</span><span data-round="${item.index}">Analyzing…</span></summary>
              <div class="opportunity-hand"><div class="opportunity-cards">${cards(item.hand)}</div><p data-detail="${item.index}">Analyzing this hand…</p></div>
            </details>`).join('') || '<p>No rounds played.</p>'}</div>
        </details>`).join('')}</div>`
    }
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
    if (!grid) {
      byPlayer.forEach((hands, player) => {
        const summary = opportunitySummary(hands, cache)
        const regular = hands.filter((hand) => !hand.playoff)
        const done = regular.filter((hand) => cache.has(hand.index)).length
        root.querySelector(`[data-summary="${player}"]`).textContent = summary
          ? metric === 'exact' ? `${pct(summary.exact)} average` : `${summary.points.toFixed(1)} pts total · ${summary.averagePoints.toFixed(1)} avg`
          : regular.length ? failed ? 'Not analyzed' : `Analyzing ${done}/${regular.length} rounds…` : 'No regular rounds'
      })
      for (const hands of byPlayer) hands.forEach((hand, position) => {
        const result = cache.get(hand.index)
        const previous = position ? cache.get(hands[position - 1].index) : undefined
        const difference = result && previous ? result[metric] - previous[metric] : null
        const change = difference === null ? '' : ` · ${difference >= 0 ? '+' : ''}${(metric === 'exact' ? difference * 100 : difference).toFixed(1)} ${metric === 'exact' ? 'pp' : 'pts'}`
        const row = root.querySelector(`[data-round="${hand.index}"]`)
        row.textContent = result ? (metric === 'exact' ? pct(result.exact) : result.points.toFixed(1) + ' pts') + change : failed ? 'Not analyzed' : 'Analyzing…'
        root.querySelector(`[data-detail="${hand.index}"]`).textContent = detail(hand, result)
      })
      return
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
      cell.setAttribute('aria-pressed', String(selected === hand.index))
      cell.setAttribute('aria-label', `${data.players[hand.player].name}, ${roundName(hand)}, ${result ? value + (metric === 'exact' ? ' best exact-call chance' : ' expected points') : failed ? 'not analyzed' : 'analyzing'}${matches ? ', actual bid matches a best bid' : ''}. Show starting hand.`)
    }
    const target = root.querySelector('.opportunity-selected')
    const hand = items.find((item) => item.index === selected)
    target.innerHTML = hand ? `<div class="opportunity-hand"><strong>${escape(data.players[hand.player].name)} · ${roundName(hand)}</strong><div class="opportunity-cards">${cards(hand.hand)}</div><p></p></div>` : '<p>Select a cell to see the starting hand.</p>'
    if (hand) target.querySelector('p').textContent = detail(hand, cache.get(hand.index))
  }

  root.addEventListener('toggle', (event) => {
    const details = event.target
    const set = details.dataset.player !== undefined ? expandedPlayers : details.dataset.detailHand !== undefined ? expandedHands : null
    const key = Number(details.dataset.player ?? details.dataset.detailHand)
    if (set) details.open ? set.add(key) : set.delete(key)
  }, true)
  root.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.metric) {
      metric = button.dataset.metric
      root.querySelectorAll('[data-metric]').forEach((option) => option.setAttribute('aria-pressed', String(option.dataset.metric === metric)))
      drawContent()
    } else if (button.hasAttribute('data-opportunity-grid')) {
      grid = !grid
      button.setAttribute('aria-expanded', String(grid))
      button.textContent = grid ? 'Show player list' : 'Show all players'
      drawContent()
    } else if (button.dataset.hand !== undefined) {
      selected = Number(button.dataset.hand)
      update()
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
