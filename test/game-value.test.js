import test from 'node:test'
import assert from 'node:assert/strict'
import { equity, features, inputs, width } from '../public/game-value.js'
import model from '../public/value-weights.js'
import bidder from '../public/weights.js'
import { emptyProfile } from '../public/opponents.js'
import { replayTrust } from '../public/replay-evidence.js'
import { valueExample, valueDemo, cpuLesson, metricExample } from '../public/model-lessons.js'
import { forecast, rank } from '../scripts/value-search.js'
import { playGame } from '../scripts/value-games.js'

function distribution(p) {
  assert.ok(p.every((x) => x >= 0 && x <= 1))
  assert.ok(Math.abs(p.reduce((a, b) => a + b) - 1) < 1e-10)
}
test('shared value weights preserve seat symmetry and ignore a common score offset', () => {
  const profiles = [emptyProfile(), { ...emptyProfile(), rounds: 3, exact: 2 }, emptyProfile()]
  const scores = [11, 15, 19]
  assert.equal(model.weights.length, (inputs + 1) * width)
  assert.deepEqual(features(scores, profiles, 3), features([21, 25, 29], profiles, 3))
  const p = equity(scores, profiles, 3, model.weights)
  distribution(p)
  const swapped = equity([...scores].reverse(), profiles, 3, model.weights)
  p.forEach((v, i) => assert.ok(Math.abs(v - swapped[2 - i]) < 1e-10))
  assert.deepEqual(equity([9, 8, 9], profiles, 0, model.weights), [0.5, 0, 0.5])
})
test('replay trust falls for unusual calls or a history of missing bids', () => {
  const view = {
    me: 0,
    size: 5,
    calls: [1, 2, 2],
    profiles: [emptyProfile(), emptyProfile(), emptyProfile()],
  }
  assert.equal(replayTrust(view), 1)
  assert.ok(replayTrust({ ...view, calls: [1, 4, 5] }) < 0.5)
  view.profiles[1].rounds = 6
  assert.ok(replayTrust(view) < 1)
})
test('paired forecasts conserve probability and leave the live bidder intact', () => {
  const before = structuredClone(bidder)
  const positions = []
  const winner = playGame(81, null, (v) => {
    if (v.size === 3 && v.played.length === 0) positions.push(v)
  })
  assert.equal(winner, playGame(81))
  assert.equal(positions.length, 2)
  for (const view of positions) {
    const rows = forecast(view, 16, 123, true)
    for (const row of rows)
      for (const k of ['equity', 'calibrated', 'blend', 'value']) distribution(row[k])
    assert.ok(rows.some((r) => r.action === rank(rows, view.me)))
  }
  assert.deepEqual(bidder, before)
})
test('guide examples use the experimental weights and report the worked losses', () => {
  const level = valueExample()
  assert.equal(level.probabilities[0], level.probabilities[1])
  assert.ok(valueExample(10).probabilities[0] > level.probabilities[0])
  assert.equal(valueDemo().match(/<code>x\[/g).length, inputs)
  assert.match(metricExample(), /10 pp.*0.250.*0.696/)
  for (const name of ['Easy', 'Medium', 'Hard', 'Bold', 'Cautious', 'Random', 'Mystery'])
    assert.ok(cpuLesson().includes('<summary>' + name))
})

test('isolated value experiment can disagree with the combined search', () => {
  const rows = [
    { action: 4, blend: [0.6, 0.4], value: [0.3, 0.7] },
    { action: 7, blend: [0.4, 0.6], value: [0.7, 0.3] },
  ]
  assert.equal(rank(rows, 0), 4)
  assert.equal(rank(rows, 0, 'value'), 7)
  assert.equal(rank(rows, 1, 'value'), 4)
})
