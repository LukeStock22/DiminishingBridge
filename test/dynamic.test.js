import test from 'node:test'
import assert from 'node:assert/strict'
import { signals, share } from '../public/dynamic-share.js'
import { blendDemo } from '../public/blend-lesson.js'
import weights from '../public/dynamic-weights.js'
import { dynamicRecommendation } from '../scripts/dynamic-recommendation.js'
import { Game } from '../game.js'
import { seeded } from '../public/model.js'
import { style } from '../public/opponents.js'
import { calibratedProfile } from '../scripts/behavior-search.js'

const row = {
  equity: [0.4, 0.3, 0.2, 0.1],
  second: [0.55, 0.2, 0.15, 0.1],
  size: 6,
  p: 0.5,
  bid: false,
  trials: 384,
}
test('share uses public forecasts only, with a single bounded weight for every seat', () => {
  const w = share(row, weights)
  assert.ok(w > 0 && w < 1)
  assert.equal(w, share({ ...row, winningSeat: 0, balanced: true }, weights))
  assert.equal(
    w,
    share(
      { ...row, equity: row.equity.slice().reverse(), second: row.second.slice().reverse() },
      weights,
    ),
  )
  assert.ok(share({ ...row, p: 0.8 }, weights) > share({ ...row, p: 0.2 }, weights))
  assert.throws(() => share({ ...row, trials: 0 }, weights))
  assert.equal(
    share(
      row,
      weights.map(() => 0),
    ),
    0,
  )
  assert.equal(
    share(
      row,
      weights.map((_, i) => (i === 0 ? 3 : 0)),
    ),
    1,
  )
  assert.equal(signals(row).length, 9)
  assert.equal(blendDemo().match(/<code>x\[/g).length, 9)
})
test('moving the display odds leaves the V2 rank intact and preserves table totals', () => {
  const view = new Game(4, seeded(9248)).view(0)
  const { action, choices } = dynamicRecommendation(view, 32, 45351)
  const best = choices.find((c) => c.action === action)
  for (const c of choices) {
    assert.ok(c.value[0] <= best.value[0])
    assert.ok(Math.abs(c.display.reduce((a, b) => a + b) - 1) < 1e-10)
    c.display.forEach((p, i) =>
      assert.ok(
        p >= Math.min(c.simulation[i], c.value[i]) - 1e-12 &&
          p <= Math.max(c.simulation[i], c.value[i]) + 1e-12,
      ),
    )
  }
})
test('behavior adjustment leaves sealed calls and own style alone', () => {
  const game = new Game(4, seeded(948))
  const before = game.view(0)
  assert.deepEqual(calibratedProfile(before, 1), style(before.profiles[1]))
  for (let i = 0; i < 4; i++) game.call(i, 2)
  const v = game.view(0)
  assert.deepEqual(calibratedProfile(v, 0), style(v.profiles[0]))
  assert.deepEqual(calibratedProfile(v, 1), calibratedProfile({ ...v, hand: [] }, 1))
})
