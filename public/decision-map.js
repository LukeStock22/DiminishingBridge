import { about } from './explain.js'
import { label } from './rules.js'

// Each metric has its own best alternative. These gaps add across decisions,
// not across simulated game outcomes.
export function roundMisses(moves, scores, round) {
  const plays = moves.filter((m) => m.trick && m.round === round)
  let points = 0,
    gap = 0,
    pending = 0
  for (const { index } of plays) {
    const score = scores.get(index)
    if (!score) pending++
    else if (score.grade !== 'Forced') {
      points += score.points
      gap += score.gap
    }
  }
  return { points, gap, pending, total: plays.length }
}

// One player's whole game. Accuracy is 100% minus the sum of the game win gaps, so it can go below zero.
export function accuracy(moves, scores) {
  const bids = { count: 0, loss: 0, pending: 0 }
  const plays = { count: 0, loss: 0, pending: 0 }
  for (const { index, trick } of moves) {
    const group = trick ? plays : bids
    const score = scores.get(index)
    if (!score) group.pending++
    else if (score.grade !== 'Forced') {
      group.count++
      group.loss += score.gap
    }
  }
  return { bids, plays }
}
export const percentText = (value) => (value.toFixed(1) + '%').replace(/^-0\.0%/, '0.0%').replace('-', '−')
export const accuracyText = ({ count, loss }) => (count ? percentText(100 - loss * 100) : '—')

export function accuracyHighlights(nav, scores, detailed = false) {
  // Use the selected player's entire game even when the timeline is filtered.
  const { bids, plays } = accuracy(nav.allMoves, scores)

  function card(id, name, { count, loss, pending }) {
    const total = loss * 100
    const summary = pending ? `${pending} pending` : count ? `${total.toFixed(1)} pp drop` : 'No choices'
    const average =
      detailed && count
        ? `<small>${(total / count).toFixed(2)} pp per decision · ${count} scored</small>`
        : ''
    return `<div><span>${name} accuracy${about(id)}</span><strong>${accuracyText({ count, loss })}</strong><small>${summary}</small>${average}</div>`
  }
  return `<div class="review-accuracy" role="group" aria-label="Full game accuracy">
    ${card('bidding', 'Bidding', bids)}${card('cardPlay', 'Card play', plays)}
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

export const mapNote = '<p>Choose a bid or card to replay it. Green includes moves best for both goals. Red adjusts for table size and rounds left.</p><p>Points and win gaps are added across the card plays in a round, without the bid. Each column of cards is one trick.</p>'
export function decisionMap(nav, scores) {
  const cell = (m) => tile(m, scores.get(m.index), nav.current === m)
  const rounds = nav.allMoves.filter((m) => !m.trick)
  const columns = Math.max(0, ...nav.allMoves.map((m) => m.trick))
  return `${accuracyHighlights(nav, scores, true)}
  <div class="map-legend">
    <span class="points">Best round points</span><span class="win">Best game win only</span><span class="forced">Forced</span>
  </div>
  <div class="map-scale">Small win drop <i></i> Blunder</div>
  <h3>Bidding</h3><div class="map-bids">${rounds.map(cell).join('')}</div>
  <h3>Card play</h3>
  <div class="map-grid"><div class="map-row map-head"><div class="map-totals"><span>Rd</span><span>Pts missed</span><span>Win gap</span></div>${Array.from({ length: columns }, (_, i) => `<span>T${i + 1}</span>`).join('')}</div>${rounds
    .map((r) => {
      const { points, gap, pending } = roundMisses(nav.allMoves, scores, r.round)
      return `<div class="map-row"><div class="map-totals"><b>${r.round.replace('Round ', 'R').replace('Playoff ', 'P')}</b>${pending ? `<small>${pending} pending</small>` : `<span>${points.toFixed(2)}</span><span>${(gap * 100).toFixed(1)} pp</span>`}</div>${nav.allMoves
        .filter((m) => m.trick && r.round === m.round)
        .map(cell)
        .join('')}</div>`
    })
    .join('')}</div>`
}
