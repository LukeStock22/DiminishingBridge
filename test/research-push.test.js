import { test } from 'node:test'
import assert from 'node:assert/strict'
import { predict, inputs } from '../public/game-value.js'
import { indicators, observeAction, estimate } from '../scripts/history-prediction.js'
import { playGame } from '../scripts/value-games.js'
import { emptyProfile } from '../public/opponents.js'

test('wider value networks use their entire hidden layer and conserve win shares', () => {
  for (const width of [16, 32, 64]) {
    const w = new Float64Array((inputs + 1) * width)
    w[(width - 1) * inputs] = 1
    w[w.length - 1] = 1
    const xs = [1, -1].map((v) => Array(inputs).fill(v))
    const cache = []
    const [a, b] = predict(xs, w, cache)
    assert.ok(a > b)
    assert.ok(Math.abs(a + b - 1) < 1e-12)
    assert.equal(cache[0].length, width)
  }
  assert.throws(() => predict([], new Float64Array(12)), /Invalid/)
})

test('public prediction works without private cards and never reads the outcome as evidence', () => {
  const view = {
    me: 1,
    profiles: [emptyProfile(), emptyProfile()],
    calls: [1, 0],
    won: [0, 0],
    size: 3,
    played: [
      { seat: 0, card: 0 },
      { seat: 1, card: 15 },
    ],
    trick: [{ seat: 0, card: 7 }],
  }
  assert.equal(indicators(view).ruff[0][1], 1)
  const a = {},
    b = {}
  observeAction(view, 40, a)
  observeAction({ ...view, hand: [17] }, 17, b)
  for (const k of ['push', 'ruff']) {
    assert.equal(a[k].personal, b[k].personal)
    assert.equal(a[k].outcome, 1)
    assert.equal(b[k].outcome, 0)
    assert.deepEqual(estimate({}, a[k]), [0.5, 0.5])
  }
  const [context, personal] = estimate({ [a.push.base]: [49, 98], [a.push.personal]: [25, 25] }, a.push)
  assert.equal(context, 0.5)
  assert.equal(personal, 0.75)
})

test('expanded training population plays complete games at both size limits', () => {
  for (const id of [720000, 720008]) {
    const n = (id % 9) + 2
    let states = 0
    const winner = playGame(
      id,
      (scores, profiles, left) => {
        assert.equal(scores.length, n)
        assert.equal(profiles.length, n)
        assert.equal(left, Math.floor(52 / n) - ++states)
      },
      null,
      'expanded',
    )
    assert.ok(winner >= 0 && winner < n)
    assert.equal(states, Math.floor(52 / n) - 1)
  }
})
