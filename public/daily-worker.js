import { createSearch, seeded } from './model.js'
import { trials } from './daily.js'

// Every bid sees identical hidden deals. Later rounds cannot affect exact calls.
export function bidAnalysis({ count, size, hand, seed }, n = trials, afterDeal) {
  const seats = Array(count).fill(null)
  const view = {
    me: 0,
    phase: 'call',
    turn: null,
    hand,
    size,
    trick: [],
    played: [],
    calls: seats,
    won: seats.map(() => 0),
    scores: seats.map(() => 0),
  }
  const search = createSearch(view, seats, seeded(seed))
  for (let i = 0; i < n; i++) {
    search.add()
    afterDeal?.()
  }
  const rates = [], scores = []
  for (const row of search.results().rows) {
    rates[row.action] = row.exact
    scores[row.action] = row.score
  }
  return { rates, scores }
}

export const bidRates = (hand, n = trials) => bidAnalysis(hand, n).rates

if (typeof self !== 'undefined')
  self.onmessage = ({ data: { hands, count } }) => {
    for (const [index, hand] of hands.entries()) self.postMessage({ index, ...bidAnalysis(hand, count) })
  }
