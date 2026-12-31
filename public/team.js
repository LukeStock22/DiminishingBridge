import { orderOf, roundOrders, twoWay } from './rules.js'

// Collaborative games. Bids go around the table in the open and add up to the tricks, and
// the whole table scores a point when everyone makes theirs.
export const roundMade = ({ calls, won }) => calls.every((call, i) => call === won[i])
export const unclaimed = ({ size, calls }) => size - calls.reduce((total, call) => total + (call ?? 0), 0)

export const teamRules = `<p>Everyone plays on the same side, and there are no CPUs.</p>
<p>Bids go around the table, starting with whoever the wheel picks each round, and everyone sees them. You can only bid tricks that nobody has claimed yet. The last player gets whatever is left, so the bids always add up to the number of tricks.</p>
<p>The highest bidder leads and the cards play as usual. If everyone wins exactly what they bid, the table scores 1 point. As soon as someone goes over, the round is lost and ends.</p>
<p>No hints about your cards. The bids are the clues.</p>
<p>There is no live analysis or move grading, and these games have their own section in the record book.</p>`

export const listNames = (names, guests = 0) =>
  [...names, ...(guests ? [guests === 1 ? '1 guest' : guests + ' guests'] : [])].join(', ')

// One mark for each round so far.
export const roundMarks = (results, rounds) =>
  `<div class="team-marks" role="img" aria-label="${results.filter(roundMade).length} of ${results.length} rounds made">${Array.from({ length: rounds }, (_, i) =>
    `<i class="${!results[i] ? '' : roundMade(results[i]) ? 'made' : 'lost'}"></i>`).join('')}</div>`

export function teamShareText({ players, scores, results, view }, url) {
  const order = orderOf(view.sizes)
  const turn = twoWay(order) ? (view.sizes.length + 1) / 2 : 0
  const squares = results.map((result, i) => (roundMade(result) ? '🟩' : '🟥') + (i + 1 === turn ? '\n' : '')).join('')
  return `Diminishing Bridge\nCollaborative · ${players.length} players · ${scores[0]} of ${results.length} rounds made${order === 'down' ? '' : '\n' + roundOrders[order] + ' rounds'}${view.secret ? '\nHidden trump' : ''}\n${squares}\n${url}`
}
