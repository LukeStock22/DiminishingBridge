import { createSearch, seeded } from './model.js'
import { trials } from './daily.js'

// Every bid sees identical hidden deals. Later rounds cannot affect exact calls.
export function bidRates({ count, size, hand, seed }, n = trials) {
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
  for (let i = 0; i < n; i++) search.add()
  const rates = []
  for (const row of search.results().rows) rates[row.action] = row.exact
  return rates
}

if (typeof self !== 'undefined')
  self.onmessage = ({ data: hands }) => {
    for (const [index, hand] of hands.entries()) self.postMessage({ index, rates: bidRates(hand) })
  }
