import { label } from './rules.js'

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
    color = win && points ? 'both' : win ? 'win' : points ? 'points' : 'drop'
    if (color === 'drop') style = `--hue:${Math.round(112 * (1 - Math.min(1, score.gap / 0.1)))}`
    detail = `${score.grade} · ${(score.gap * 100).toFixed(2)} percentage points below best game win · ${score.points.toFixed(2)} expected points below best round score`
  }
  const hint = item.round + ' · ' + item.description + ' · ' + detail
  return `<button class="map-cell ${color}" style="${style}" data-do="map-jump" data-id="${item.index}" title="${hint}" aria-label="${hint}" aria-current="${selected ? 'step' : 'false'}">${bid ? `<small>${text}</small>${item.move.action}` : text}</button>`
}

export function decisionMap(nav, scores) {
  const cell = (m) => tile(m, scores.get(m.index), nav.current === m)
  const rounds = nav.allMoves.filter((m) => !m.trick)
  return `<div class="map-legend">
    <span class="win">Best game win</span><span class="points">Best round points</span><span class="both">Both</span><span class="forced">Forced</span>
  </div>
  <div class="map-scale">Small win drop <i></i> 10+ pp</div>
  <p>Select a tile to review it. Blue and green mark the highest estimates, including ties. Other choices show the drop in game win chance. Gray means only one legal play. Outlined empty backgrounds are still being analyzed.</p>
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
