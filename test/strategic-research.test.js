import { readFileSync } from 'node:fs'
import researchWeights from '../public/research-blend.js'
import { blendDemo } from '../public/blend-lesson.js'

import test from 'node:test'
import assert from 'node:assert/strict'
import { fitBlend, trainingRow } from '../scripts/fit-blend.js'
import { personal, fitHistory } from '../scripts/seat-adjustment.js'
import { game } from '../scripts/game-strategy.js'
import { playGame } from '../scripts/value-games.js'
import { reviewer } from '../public/review.js'
import { Game } from '../game.js'
import { seeded, futureScores } from '../public/model.js'
import { forecastSearch } from '../public/forecast.js'

test('a repeated game stays in one fold and a perfect forecast gets full weight', () => {
  const rows = []
  for (let id = 0; id < 20; id++) {
    for (const trials of [32, 384]) {
      const row = trainingRow(
        {
          id,
          winningSeat: 0,
          trials,
          bid: false,
          p: 0.5,
          size: 4,
          equity: [0.5, 0.25, 0.25],
          second: [1, 0, 0],
        },
        0.5,
      )
      assert.equal(row.fold, id % 5)
      rows.push(row)
    }
  }
  const { weights } = fitBlend(rows, 20)
  assert.ok(Math.abs(weights[0] - 1) < 1e-8)
})
test('the history correction follows the player and respects the table total', () => {
  const row = { history: [[0.3], [-0.3]], live: [0.5, 0.5], winningSeat: 0 }
  const w = fitHistory([row])
  const p = personal(row, w)
  assert.ok(p[0] > 0.5)
  assert.ok(Math.abs(p[0] + p[1] - 1) < 1e-12)
  assert.deepEqual(personal({ ...row, winningSeat: 1 }, w), p)
  assert.deepEqual(personal({ ...row, history: row.history.slice().reverse() }, w), p.slice().reverse())
})
test('a score reset leaves the first-round advantage unchanged', () => {
  const bank = Object.assign([], { capacity: 3, neutral: true })
  let first = 0
  for (let seed = 1; seed <= 6; seed++) {
    const winner = game(
      seed,
      4,
      null,
      (a, b, win, even) => {
        assert.ok(Math.abs(even) <= 1)
        if (a[44] === 1) {
          first++
          assert.equal(win, even)
        }
      },
      bank,
    )
    assert.equal(winner, game(seed, 4))
  }
  assert.equal(bank.length, 3)
  assert.ok(first > 0)
})
test('outside the core seat range each player count produces a valid game', () => {
  for (const n of [2, 7, 8, 9, 10]) {
    const winner = playGame(
      5300000 + n,
      null,
      (v) => assert.equal(v.calls.length, n),
      false,
      undefined,
      n,
    )
    assert.ok(winner >= 0 && winner < n)
  }
})
test('review uses the same Personal game-win forecast as the live worker', () => {
  const g = new Game(4, seeded(23))
  delete g.sizes
  g.size = 3
  g.hands = g.hands.map((h) => h.slice(0, 3))
  const before = g.view(0, true)
  const review = reviewer()({ before, action: 1 })
  const rng = seeded(4928347)
  const live = forecastSearch(g.view(0), g.calls, seeded(858193))
  for (let i = 0; i < review.trials; i++) live.add(futureScores(3, g.calls, rng))
  const row = live.results().rows.find((r) => r.action === 1)
  assert.equal(review.win, row.forecast.win)
  assert.equal(review.exact, row.exact)
  assert.notEqual(review.win, row.win)
})

test('the guide compares fitted V3 coefficients while defaulting to live V2', () => {
  assert.deepEqual(researchWeights, JSON.parse(readFileSync('research/odds-frozen.json')).weights)
  assert.match(blendDemo(), /Winner forecast</)
  assert.match(blendDemo({ third: 1 }), /In testing.*aria-pressed="true"|aria-pressed="true">In testing/)
  assert.match(blendDemo({ third: 1 }), /Not live/)
})
