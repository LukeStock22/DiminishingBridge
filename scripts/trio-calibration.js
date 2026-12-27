// One preselected seat-zero decision per fresh game. Replay only its actual
// action so wider validation is affordable. Compare with the recorded outcome.
import { playGame } from './value-games.js'
import { withForecast } from '../public/forecast.js'
import { seeded, futureScores } from '../public/model.js'
import { methods, search } from './trio.js'
import assert from 'node:assert/strict'
const budget = 384
export function evaluate(i) {
  const seats = 3 + (i % 4),
    size = 4 + (Math.floor(i / 4) % 5),
    bid = !!(Math.floor(i / 20) % 2),
    balanced = !!(Math.floor(i / 40) % 2)
  const id = 47100000 + i
  let v, a, earned
  const winner = playGame(
    id,
    (scores, _, left) => {
      if (left === size - 1) earned = scores[0] - v.scores[0]
    },
    (view, action) => {
      if (view.size === size && view.played.length === 0 && (view.phase === 'call') === bid) {
        v = view
        a = action
      }
    },
    balanced,
    undefined,
    seats,
  )
  const hit = Number(earned === (bid ? a : v.calls[0]) + 10)
  assert(Number.isInteger(earned))
  const levels = v.calls.map(() => null)
  const searches = methods(v).map((fn) =>
    withForecast(v, levels, search(v, seeded(12957452 + Math.imul(i, 887)), fn, a)),
  )
  for (const search of searches) if (search.warmup) for (let k = 0; k < budget; k++) search.warmup()
  const random = seeded(69750113 + Math.imul(i, 6467))
  for (let k = 0; k < budget; k++) {
    const future = futureScores(size, levels, random)
    for (const search of searches) search.add(future)
  }
  const metrics = searches.map((s) => {
    const { rows } = s.results()
    assert.equal(rows.length, 1)
    const r = rows[0]
    const eq = r.forecast.equity
    return {
      eq,
      hitProbability: r.exact,
      exact: (hit - r.exact) ** 2,
      actor: (Number(winner === 0) - r.forecast.win) ** 2,
      brier: eq.reduce((sum, p, j) => sum + (Number(winner === j) - p) ** 2, 0),
      loss: -Math.log(Math.max(eq[winner], 1e-6)),
      points: (earned - r.score) ** 2,
    }
  })
  return { i, seats, size, bid, balanced, winner, hit, metrics }
}
