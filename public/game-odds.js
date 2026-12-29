import { createSearch, seeded, simulateSizes } from './model.js'
import { points, roundSizes } from './rules.js'

export const oddsTrials = 512

// The moments on the game chart. Every round takes the same width: its first step is when
// the bids are in, then one step per completed trick. The last step is the end of the round.
export function oddsMoments(history, results) {
  const moments = []
  results.forEach((_, round) => {
    const plays = history.flatMap(({ before }, index) =>
      before.phase === 'play' && before.round === round + 1 && !before.trick.length ? [index] : [])
    const size = plays.length
    // Long two-player rounds use every other trick, which is finer than the chart can show.
    const stride = size > 13 ? 2 : 1
    plays.forEach((index, trick) => {
      if (trick % stride === 0) moments.push({ round, trick, size, index, x: momentX(round, trick, size) })
    })
    moments.push({ round, trick: size, size, x: round + 1 })
  })
  return moments
}

export const momentX = (round, trick, size) => round + (trick + 1) / (size + 1)

// Fill in the shape of the whole game first, then the detail inside each round.
export function oddsOrder(moments) {
  const rank = (m) => (m.index === undefined ? 0 : m.trick === 0 ? 1 : 2)
  return moments.map((m, id) => ({ m, id })).sort((a, b) => rank(a.m) - rank(b.m) || a.id - b.id).map(({ id }) => id)
}

function shares(scores, active) {
  const high = Math.max(...active.map((seat) => scores[seat]))
  const leaders = active.filter((seat) => scores[seat] === high)
  return scores.map((_, seat) => (leaders.includes(seat) ? 1 / leaders.length : 0))
}

// One estimate for the whole table, made with every hand face up, so the chances add up to 100%.
// The same simulated later rounds are used from start to finish, which keeps sampling noise
// from looking like a change in the game.
export function gameOdds(history, results, trials = oddsTrials) {
  const { active: seats, sizes = roundSizes('down', seats.length) } = history[0].before
  const count = seats.length
  const rounds = sizes.length
  const random = seeded(4928347)
  const later = Array.from({ length: trials }, () => {
    const earned = Array.from({ length: rounds }, () => Array(count).fill(0))
    let next = 0
    simulateSizes(sizes.slice(1), count, random, ({ calls, won }) => {
      earned[next++] = won.map((w, i) => points(calls[i], w))
    })
    // From here, each entry is everything earned after that round.
    for (let round = rounds - 2; round >= 0; round--) earned[round] = earned[round].map((n, i) => n + earned[round + 1][i])
    return earned
  })
  const totals = []
  results.reduce((before, { active, earned }) => {
    const after = before.map((n, seat) => n + (earned[active.indexOf(seat)] ?? 0))
    totals.push(after)
    return after
  }, Array(count).fill(0))

  return ({ round, index }) => {
    if (index === undefined) {
      const { active } = results[round]
      if (round >= rounds - 1) return shares(totals[round], active)
      const sum = Array(count).fill(0)
      for (const earned of later)
        shares(totals[round].map((n, i) => n + earned[round][i]), active).forEach((n, i) => { sum[i] += n / trials })
      return sum
    }
    const { before } = history[index]
    const { active, turn } = before
    // Watch from a seat that isn't leading, so the search plays the trick out instead of comparing cards.
    const view = { ...before, me: (turn + 1) % active.length }
    const search = createSearch(view, active.map(() => null), seeded(858193))
    for (let i = 0; i < trials; i++) {
      search.add(round < rounds ? later[i][round] : undefined)
      if (search.finished) break
    }
    const { equity } = search.results().rows[0]
    const result = Array(count).fill(0)
    active.forEach((seat, i) => { result[seat] = equity[i] })
    return result
  }
}
