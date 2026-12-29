import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../game.js'
import { forecastSearch } from '../public/forecast.js'
import { createSearch, seeded, futureScores } from '../public/model.js'
import { equity } from '../public/game-value.js'
import model from '../public/value-v2.js'
import { share } from '../public/dynamic-share.js'
import weights from '../public/dynamic-weights.js'
import counts from '../public/table-counts.js'
import { mixedChance, displayShares } from '../public/table-evidence.js'
import { readFileSync } from 'node:fs'
import { grade } from '../public/review.js'

test('production uses the benchmark table evidence and blend coefficients', () => {
  assert.deepEqual(counts, JSON.parse(readFileSync('research/table-counts.json')))
  assert.deepEqual(weights, JSON.parse(readFileSync('research/dynamic-model.json')).weights)
})

for (const bid of [true, false])
  test('paired forecast parity for ' + (bid ? 'calls' : 'plays'), () => {
    const game = new Game(4, seeded(1034))
    delete game.sizes // As in a game saved before round orders, three cards means two more rounds.
    game.size = 3
    game.hands = game.hands.map((h) => h.slice(0, 3))
    if (!bid) [0, 2, 0, 1].forEach((c, i) => game.call(i, c))
    const view = game.view(1)
    const levels = view.calls.map(() => null)
    const live = forecastSearch(view, levels, seeded(234))
    const base = createSearch(view, levels, seeded(234))
    const rng = seeded(932)
    const sums = new Map()
    for (let i = 0; i < 32; i++) {
      live.warmup?.()
      base.warmup?.()
    }
    for (let i = 1; i <= 256; i++) {
      const extra = futureScores(view.size, levels, rng)
      live.add(extra)
      base.add(extra, false, ({ scores, action, weight }) => {
        const value = equity(
          scores.map((s, j) => s - extra[j]),
          view.profiles,
          view.size - 1,
          model.weights,
        )
        if (!sums.has(action)) sums.set(action, { mass: 0, sum: levels.map(() => 0) })
        const item = sums.get(action)
        item.mass += weight
        value.forEach((x, j) => (item.sum[j] += x * weight))
      })
      if (i !== 48 && i !== 256) continue
      const action = bid ? 1 : view.hand[0]
      const result = live.results(action)
      const ref = base.results(action)
      const played = result.rows.find((r) => r.action === action)
      assert.equal(grade(result, action).win, played.forecast.win)
      for (const row of result.rows) {
        const { mass, sum } = sums.get(row.action)
        const second = sum.map((x) => x / mass)
        const alpha = share(
          {
            equity: row.equity,
            second,
            bid,
            p: mixedChance(view.profiles, counts),
            size: view.size,
            trials: i,
          },
          weights,
        )
        const expected = displayShares(row.equity, second, alpha)
        assert.deepEqual(row.forecast.equity, expected)
        assert.equal(row.forecast.win, expected[view.me])
        assert.ok(Math.abs(expected.reduce((a, b) => a + b) - 1) < 1e-10)
        delete row.forecast
      }
      assert.deepEqual(result, ref)
    }
  })

test('unvalidated table sizes, open hands and final rounds keep simulated odds', () => {
  for (const [n, open, size] of [
    [2, false, 3],
    [7, false, 3],
    [4, true, 3],
    [4, false, 1],
  ]) {
    const game = new Game(n, seeded(42))
    delete game.sizes
    game.size = size
    game.hands = game.hands.map((h) => h.slice(0, size))
    const search = forecastSearch(game.view(0, open), game.calls, seeded(10))
    search.add(game.scores)
    assert.ok(search.results().rows.every((row) => !row.forecast))
  }
})
