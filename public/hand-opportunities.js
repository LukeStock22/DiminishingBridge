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

let cachedGame, cache = new Map(), worker
export function openOpportunities(data, dialog, escape) {
  const gameId = data.code + '-' + data.version
  if (cachedGame !== gameId) {
    cachedGame = gameId
    cache = new Map()
  }
  worker?.terminate()
  const items = opportunityHands(data.history)
  const byPlayer = data.players.map((_, player) => items.filter((item) => item.player === player))
  const cardImages = (hand) => [...hand].sort((a, b) => b - a)
    .map((card) => `<img src="${file(card)}" alt="${label(card)}" loading="lazy">`).join('')
  const html = `<div id="hand-opportunities">
    <p>Each hand is evaluated before bidding using only that player's cards and the round setup. These are simulation estimates, not measures of skill or guarantees of optimal play.</p>
    <p>Regular-round averages and totals exclude playoffs. Changes compare each player's previous hand. The best bid for exact calls may differ from the best bid for points. Each hand uses ${opportunityTrials.toLocaleString()} shared simulated deals.</p>
    <p class="opportunity-progress" role="status"></p>
    <div class="opportunity-players">${byPlayer.map((hands, player) => `
      <details class="opportunity-player">
        <summary><strong>${escape(data.players[player].name)}</strong><span data-summary="${player}">Analyzing…</span></summary>
        <div class="opportunity-rounds">${hands.map((item) => `
          <details class="opportunity-round">
            <summary><span>${item.playoff ? 'Playoff ' + (item.round - data.history[item.index].before.rounds) : 'Round ' + item.round} · ${item.size} ${item.size === 1 ? 'card' : 'cards'}</span><span data-round="${item.index}">Analyzing…</span></summary>
            <div class="opportunity-hand"><div class="opportunity-cards">${cardImages(item.hand)}</div>
              <p data-detail="${item.index}">Analyzing this hand…</p>
            </div>
          </details>`).join('') || '<p>No rounds played.</p>'}</div>
      </details>`).join('')}</div>
    <p class="opportunity-error" role="alert" hidden>Analysis stopped. Close and reopen this section to retry.</p>
  </div>`
  dialog('Hand opportunities', html)
  const root = document.querySelector('#hand-opportunities')
  function update() {
    if (!root.isConnected) return
    const pending = items.filter((item) => !cache.has(item.index)).length
    root.querySelector('.opportunity-progress').textContent = pending
      ? `Analyzed ${items.length - pending} of ${items.length} hands…`
      : `Analysis complete · ${items.length} hands`
    byPlayer.forEach((hands, player) => {
      const summary = opportunitySummary(hands, cache)
      const regular = hands.filter((hand) => !hand.playoff)
      const done = regular.filter((hand) => cache.has(hand.index)).length
      root.querySelector(`[data-summary="${player}"]`).textContent = summary
        ? `${pct(summary.exact)} exact · ${summary.points.toFixed(1)} pts total · ${summary.averagePoints.toFixed(1)} avg`
        : regular.length ? `Analyzing ${done}/${regular.length} rounds…` : 'No regular rounds'
    })
    for (const hands of byPlayer) hands.forEach((item, position) => {
      const result = cache.get(item.index)
      if (!result) return
      const previous = position && cache.get(hands[position - 1].index)
      const change = previous ? (result.exact - previous.exact) * 100 : null
      const difference = change === null ? '' : ` · ${change >= 0 ? '+' : ''}${change.toFixed(1)} pp`
      root.querySelector(`[data-round="${item.index}"]`).textContent = `${pct(result.exact)} exact${difference} · ${result.points.toFixed(1)} pts`
      root.querySelector(`[data-detail="${item.index}"]`).textContent =
        `Best exact-call chance ${pct(result.exact)} with bid ${result.exactBids.join(' or ')}. Best expected round points ${result.points.toFixed(2)} with bid ${result.pointBids.join(' or ')}.`
    })
  }
  update()
  const pending = items.filter((item) => !cache.has(item.index))
  if (!pending.length) return
  const activeWorker = new Worker('/hand-opportunities-worker.js', { type: 'module' })
  worker = activeWorker
  activeWorker.onmessage = ({ data: result }) => {
    if (worker !== activeWorker) return
    cache.set(result.index, result)
    update()
    if (items.every((item) => cache.has(item.index))) {
      activeWorker.terminate()
      worker = null
    }
  }
  activeWorker.onerror = () => {
    if (worker !== activeWorker) return
    activeWorker.terminate()
    worker = null
    if (root.isConnected) {
      root.querySelector('.opportunity-progress').textContent = 'Analysis stopped.'
      root.querySelector('.opportunity-error').hidden = false
      for (const pending of root.querySelectorAll('[data-summary], [data-round], [data-detail]'))
        if (pending.textContent.startsWith('Analyzing')) pending.textContent = 'Not analyzed'
    }
  }
  root.closest('dialog').addEventListener('close', () => {
    if (worker === activeWorker) {
      activeWorker.terminate()
      worker = null
    }
  }, { once: true })
  activeWorker.postMessage({ hands: pending, count: opportunityTrials })
}
