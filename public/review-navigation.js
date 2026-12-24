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

export const sections = { all: 'All moves', call: 'Bidding', play: 'Card play' }

export function navigation(history, index, section = 'all') {
  const { before } = history[index]
  const seat = before.active[before.me]
  const allMoves = playerMoves(history, seat)
  const moves = allMoves.filter((m) => section === 'all' || m.move.before.phase === section)
  const roundMoves = moves.filter((m) => m.move.before.round === before.round)
  // When switching sections, keep the same round even if the decision type changes.
  const current = roundMoves.find((m) => m.index === index) ?? roundMoves[0]
  const position = moves.indexOf(current)
  return {
    seat,
    section,
    allMoves,
    moves,
    position,
    current,
    roundMoves,
    previous: moves[position - 1]?.index,
    forward: moves[position + 1]?.index,
  }
}

export function switchPlayer(history, index, seat, section = 'all') {
  const { current } = navigation(history, index)
  const moves = playerMoves(history, seat).filter(
    (m) => section === 'all' || m.move.before.phase === section,
  )
  // A player eliminated before this playoff has no decision in it.
  return (moves.find((m) => m.round === current.round && m.trick === current.trick) ?? moves.at(-1))
    ?.index
}

export function reviewTools(nav) {
  const { section, moves, position, current, roundMoves, previous, forward } = nav
  const bidding = section === 'call'
  const unit = bidding ? 'Bid' : section === 'play' ? 'Card' : 'Move'
  const filters = Object.entries(sections)
    .map(
      ([key, name]) =>
        `<button data-do="section" data-section="${key}" aria-pressed="${section === key}">${name}</button>`,
    )
    .join('')
  const rounds = moves
    .filter((m) => m.trick === (section === 'play' ? 1 : 0))
    .map(
      (m) =>
        `<option value="${m.index}" ${m.round === current.round ? 'selected' : ''}>${m.round}</option>`,
    )
    .join('')
  const choices = (bidding ? moves : roundMoves)
    .map((m) => {
      const title = bidding ? m.round + ' · ' + m.description : m.description
      const caption = bidding
        ? m.round.replace('Round ', 'R').replace('Playoff ', 'P')
        : m.trick || 'Call'
      const card = m.trick ? label(m.move.action) : m.move.action
      const red = m.trick && /[♥♦]/.test(card)
      return `<button data-do="jump" data-id="${m.index}" aria-label="${title}" title="${title}" aria-current="${m === current ? 'step' : 'false'}">
      <small>${caption}</small><b class="${red ? 'red' : ''}">${card}</b></button>`
    })
    .join('')
  return `<div class="reviewtools">
    <div class="review-sections" role="group" aria-label="Review section">${filters}</div>
    <select id="review-round" aria-label="Jump to round">${rounds}</select>
    <button class="outline" data-do="previous" aria-label="Previous move" title="Previous move (←)" ${previous === undefined ? 'disabled' : ''}>${icon('left')}</button>
    <strong aria-live="polite">${unit} ${position + 1} of ${moves.length}</strong>
    <button class="outline" data-do="forward" aria-label="Next move" title="Next move (→)" ${forward === undefined ? 'disabled' : ''}>${icon('right')}</button>
    <button class="plain" data-do="exit">Exit review</button>
  </div>
  <div class="round-moves" role="group" aria-label="${bidding ? 'Bids by round' : current.round + (section === 'play' ? ' cards' : ' call and tricks')}">${choices}</div>`
}
