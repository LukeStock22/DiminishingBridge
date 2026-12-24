import test from 'node:test'
import assert from 'node:assert/strict'
import { opportunityHands, opportunitySummary } from '../public/hand-opportunities.js'
import { analyzeOpportunity } from '../public/hand-opportunities-worker.js'

const before = (round, active, me, hand) => ({
  phase: 'call', round, rounds: 2, active, me, size: hand.length, hand,
  known: [[50, 49], [48, 47]], calls: [1, null], called: [true, false],
  played: [], trick: [], scores: [100, 10],
})

test('opportunity inputs use starting hands and stable player identities across playoffs', () => {
  const history = [
    { before: before(1, [0, 1, 2], 2, [0, 1]), action: 2 },
    { before: { ...before(1, [0, 1, 2], 0, [2, 3]), phase: 'play' }, action: 2 },
    { before: before(3, [1, 2], 1, [4]), action: 0 },
  ]
  const items = opportunityHands(history)
  assert.deepEqual(items, [
    { index: 0, player: 2, round: 1, playoff: false, count: 3, size: 2, hand: [0, 1] },
    { index: 2, player: 2, round: 3, playoff: true, count: 2, size: 1, hand: [4] },
  ])
  assert.equal('known' in items[0], false)
  history[0].before.hand.push(5)
  assert.deepEqual(items[0].hand, [0, 1])
})

test('summaries use only fully analyzed regular rounds and exclude playoffs', () => {
  const items = [
    { index: 0, playoff: false }, { index: 1, playoff: false }, { index: 2, playoff: true },
  ]
  const results = new Map([[0, { exact: 0.7, points: 8 }], [2, { exact: 1, points: 11 }]])
  assert.equal(opportunitySummary(items, results), null)
  results.set(1, { exact: 0.9, points: 10 })
  assert.deepEqual(opportunitySummary(items, results), { rounds: 2, exact: 0.8, points: 18, averagePoints: 9 })
})

test('the hand estimate is independent of hidden cards, recorded calls and actual choice', () => {
  const one = { before: before(1, [0, 1], 0, [4]), action: 0 }
  const two = { before: { ...one.before, known: [[4], [50]], calls: [null, 1], scores: [5, 9] }, action: 1 }
  const [a] = opportunityHands([one])
  const [b] = opportunityHands([two])
  assert.deepEqual(a, b)
  const result = analyzeOpportunity(a, 32)
  assert.deepEqual(result, analyzeOpportunity(b, 32))
  assert.ok(result.exact >= 0 && result.exact <= 1)
  assert.ok(Number.isFinite(result.points))
  assert.ok(result.exactBids.length && result.pointBids.length)
})
