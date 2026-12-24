import { label } from './rules.js'
import { icon } from './icons.js'

// Keep the original history index for grading, even when the lead changes
// or the remaining seats are renumbered for a playoff.
export function playerMoves(history, seat) {
  return history.flatMap((move, index) => {
    const { before, action } = move
    if (before.active[before.me] !== seat) return []
    const trick = before.phase === 'call' ? 0 : 1 + before.played.length / before.active.length
    const round =
      before.round > before.rounds
        ? 'Playoff ' + (before.round - before.rounds)
        : 'Round ' + before.round
    const description = trick ? 'Trick ' + trick + ' · ' + label(action) : 'Call ' + action
    return [{ index, move, round, trick, description }]
  })
}

export function navigation(history, index) {
  const { before } = history[index]
  const seat = before.active[before.me]
  const moves = playerMoves(history, seat)
  const position = moves.findIndex((m) => m.index === index)
  const current = moves[position]
  const roundMoves = moves.filter((m) => m.round === current.round)
  return {
    seat,
    moves,
    position,
    current,
    roundMoves,
    previous: moves[position - 1]?.index,
    forward: moves[position + 1]?.index,
  }
}

export function switchPlayer(history, index, seat) {
  const { current } = navigation(history, index)
  const moves = playerMoves(history, seat)
  // A player eliminated before this playoff has no decision in it.
  return (moves.find((m) => m.round === current.round && m.trick === current.trick) ?? moves.at(-1))
    ?.index
}

export function reviewTools(nav) {
  const { moves, position, current, roundMoves, previous, forward } = nav
  const rounds = moves
    .filter((m) => !m.trick)
    .map(
      (m) =>
        `<option value="${m.index}" ${m.round === current.round ? 'selected' : ''}>${m.round}</option>`,
    )
    .join('')
  const choices = roundMoves
    .map((m) => {
      const card = m.trick ? label(m.move.action) : m.move.action
      const red = m.trick && /[♥♦]/.test(card)
      return `<button data-do="jump" data-id="${m.index}" aria-label="${m.description}" title="${m.description}" aria-current="${m === current ? 'step' : 'false'}">
      <small>${m.trick || 'Call'}</small><b class="${red ? 'red' : ''}">${card}</b></button>`
    })
    .join('')
  return `<div class="reviewtools">
    <select id="review-round" aria-label="Jump to round">${rounds}</select>
    <button class="outline" data-do="previous" aria-label="Previous move" title="Previous move (←)" ${previous === undefined ? 'disabled' : ''}>${icon('left')}</button>
    <strong aria-live="polite">Move ${position + 1} of ${moves.length}</strong>
    <button class="outline" data-do="forward" aria-label="Next move" title="Next move (→)" ${forward === undefined ? 'disabled' : ''}>${icon('right')}</button>
    <button class="plain" data-do="exit">Exit review</button>
  </div>
  <div class="round-moves" role="group" aria-label="${current.round} call and tricks">${choices}</div>`
}
