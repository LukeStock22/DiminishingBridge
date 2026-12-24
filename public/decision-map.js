import { label } from './rules.js'

export function accuracyHighlights(nav, scores, detailed = false) {
  // Use the selected player's entire game even when the timeline is filtered.
  const bids = { count: 0, loss: 0, pending: 0 }
  const plays = { count: 0, loss: 0, pending: 0 }
  for (const { index, trick } of nav.allMoves) {
    const group = trick ? plays : bids
    const score = scores.get(index)
    if (!score) group.pending++
    else if (score.grade !== 'Forced') {
      group.count++
      group.loss += score.gap
    }
  }

  function card(name, { count, loss, pending }) {
    const total = loss * 100
    const accuracy = count ? Math.max(0, 100 - total).toFixed(1) + '%' : '—'
    const summary = pending ? `${pending} pending` : count ? `${total.toFixed(1)} pp drop` : 'No choices'
    const average =
      detailed && count
        ? `<small>${(total / count).toFixed(2)} pp per decision · ${count} scored</small>`
        : ''
    return `<div><span>${name} accuracy</span><strong>${accuracy}</strong><small>${summary}</small>${average}</div>`
  }
  return `<div class="review-accuracy" role="group" aria-label="Full game accuracy" title="100% minus the sum of game win gaps for each category, down to 0%. Forced plays excluded.">
    ${card('Bidding', bids)}${card('Card play', plays)}
  </div>`
}

function tile(item, score, selected) {
  const bid = !item.trick
  const text = bid ? item.round.replace('Round ', 'R').replace('Playoff ', 'P') : label(item.move.action)
  let color = 'pending',
    detail = 'Analyzing',
    style = ''
  if (score?.grade === 'Forced') {
    color = 'forced'
    detail = 'Only legal move'
  } else if (score) {
    const win = score.gap < 1e-10,
      points = score.points < 1e-10
    color = points ? 'points' : win ? 'win' : 'drop'
    const limit = score.limit ?? 0.1
    if (color === 'drop') {
      const severity = Math.min(score.grade === 'Close' ? 0.39 : 1, score.gap / limit)
      style = `--hue:${Math.round(112 * (1 - severity))}`
    }
    detail = `${score.grade} · ${(score.gap * 100).toFixed(2)} percentage points below best game win · ${score.points.toFixed(2)} expected points below best round score · Blunder from ${(100 * limit).toFixed(2)} pp`
  }
  const hint = item.round + ' · ' + item.description + ' · ' + detail
  return `<button class="map-cell ${color}" style="${style}" data-do="map-jump" data-id="${item.index}" title="${hint}" aria-label="${hint}" aria-current="${selected ? 'step' : 'false'}">${bid ? `<small>${text}</small>${item.move.action}` : text}</button>`
}

export function decisionMap(nav, scores) {
  const cell = (m) => tile(m, scores.get(m.index), nav.current === m)
  const rounds = nav.allMoves.filter((m) => !m.trick)
  return `${accuracyHighlights(nav, scores, true)}
  <p>Each score starts at 100%. Subtract the game win gap to the best choice at every decision, down to 0%. Forced plays are excluded. Compare average drops when the decision counts differ.</p>
  <div class="map-legend">
    <span class="points">Best round points</span><span class="win">Best game win only</span><span class="forced">Forced</span>
  </div>
  <div class="map-scale">Small win drop <i></i> Blunder</div>
  <p>Select a tile to review it. Dark green includes choices that maximize both goals. Red starts at the round’s blunder threshold, which adjusts for table size and rounds left. Close estimates stay on the green side. Gray moves were forced.</p>
  <h3>Bidding</h3><div class="map-bids">${rounds.map(cell).join('')}</div>
  <h3>Card play</h3><p>One row per round, in trick order. Hover a tile for both gaps. Small differences can be sampling noise.</p>
  <div class="map-grid">${rounds
    .map(
      (r) =>
        `<div class="map-row"><b>${r.round.replace('Round ', 'R').replace('Playoff ', 'P')}</b>${nav.allMoves
          .filter((m) => m.trick && r.round === m.round)
          .map(cell)
          .join('')}</div>`,
    )
    .join('')}</div>`
}
