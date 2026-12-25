import test from 'node:test'
import assert from 'node:assert/strict'
import { replayEvidence } from '../public/replay-evidence.js'
import { playEvidence, style } from '../public/opponents.js'
import { createSearch, seeded } from '../public/model.js'

const levels = [null, null]
const profile = levels.map(() => style())
const view = {
  phase: 'play',
  me: 1,
  turn: 1,
  size: 2,
  hand: [0, 1],
  calls: [0, 0],
  scores: [0, 0],
  won: [0, 0],
  played: [],
  trick: [{ seat: 0, card: 8 }],
}

test('a zero caller leading low supports a higher remaining card without ruling out surprises', () => {
  const weight = replayEvidence(view, levels, profile)
  assert.equal(weight([[10], view.hand]), (0.35 / 2 + 0.65) ** 0.4)
  const surprise = weight([[3], view.hand])
  assert.ok(surprise > 0 && surprise < weight([[10], view.hand]))
  assert.equal(surprise, weight([[3], [22, 23]]))
})

test('reconstructs public trick winners and the cards still held at each past move', () => {
  const v = {
    ...view,
    calls: [1, 0],
    size: 3,
    played: [
      { seat: 0, card: 12 },
      { seat: 1, card: 5 },
    ],
    won: [1, 0],
  }
  const weight = replayEvidence(v, levels, profile)
  // First lead maximizes rank, second minimizes it after the call is reached.
  const expected = ((0.35 / 3 + 0.65) * (0.35 / 2 + 0.65)) ** 0.4
  assert.ok(Math.abs(weight([[10], v.hand]) - expected) < 1e-12)
  assert.ok(weight([[3], v.hand]) < weight([[10], v.hand]))
})

test('a forced follow earns full likelihood and private search remains opt-in', () => {
  const following = {
    ...view,
    me: 0,
    played: [
      { seat: 0, card: 10 },
      { seat: 1, card: 8 },
    ],
    trick: [],
    won: [1, 0],
    hand: [1],
  }
  assert.equal(replayEvidence(following, levels, profile)([[1], [27]]), 1)
  function run(method) {
    const search = createSearch(view, levels, seeded(991), undefined, method)
    for (let i = 0; i < 100; i++) search.add()
    return search.results()
  }
  assert.deepEqual(run(), run(playEvidence))
  const replay = run(replayEvidence)
  assert.notDeepEqual(replay.unseen, run().unseen)
  assert.ok(Math.abs(replay.unseen.reduce((sum, row) => sum + row.inPlay, 0) - 1) < 1e-12)
})
