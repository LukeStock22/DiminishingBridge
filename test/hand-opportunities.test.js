import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesOpportunityBid, opportunityColor, opportunityHands, opportunityOrder, opportunitySummary, syncOpportunities } from '../public/hand-opportunities.js'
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

test('opportunities sort by the chosen completed regular-round metric', () => {
  const players = [[{ index: 0 }, { index: 1 }], [{ index: 2 }], [{ index: 3 }], [{ index: 4 }]]
  const results = new Map([
    [0, { exact: 0.8, points: 5 }], [1, { exact: 0.8, points: 5 }],
    [2, { exact: 0.9, points: 6 }], [3, { exact: 0.8, points: 11 }],
  ])
  assert.deepEqual(opportunityOrder(players, results, 'exact'), [1, 0, 2, 3])
  assert.deepEqual(opportunityOrder(players, results, 'points'), [2, 0, 1, 3])
  results.set(4, { exact: 0.95, points: 12 })
  assert.deepEqual(opportunityOrder(players, results, 'exact'), [3, 1, 0, 2])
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

test('grid colors compare completed values within a round and checks follow the selected metric', () => {
  assert.equal(opportunityColor(0.4, [0.4, 0.8]), 'hsl(8 66% 70%)')
  assert.equal(opportunityColor(0.8, [0.4, 0.8]), 'hsl(140 66% 70%)')
  assert.equal(opportunityColor(0.5, [0.5, 0.5]), '')
  assert.equal(opportunityColor(0.5, []), '')
  assert.equal(opportunityColor(0.5, [0.5, 0.52]), '')
  assert.equal(opportunityColor(5, [5, 5.4], 'points'), '')
  assert.notEqual(opportunityColor(5, [5, 5.6], 'points'), '')
  const result = { exactBids: [0, 1], pointBids: [2] }
  assert.equal(matchesOpportunityBid(result, 'exact', 1), true)
  assert.equal(matchesOpportunityBid(result, 'points', 1), false)
  assert.equal(matchesOpportunityBid(result, 'points', 2), true)
  assert.equal(matchesOpportunityBid(undefined, 'exact', 0), false)
})

test('postgame analysis starts in the background and survives unrelated updates', () => {
  const original = globalThis.Worker
  const workers = []
  globalThis.Worker = class {
    constructor(path, options) { this.path = path; this.options = options; workers.push(this) }
    postMessage(message) { this.message = message }
    terminate() { this.terminated = true }
  }
  try {
    const data = { code: 'ABCD', version: 1, view: { phase: 'over' }, history: [{ before: before(1, [0, 1], 0, [4]), action: 0 }] }
    syncOpportunities(data)
    assert.equal(workers.length, 1)
    assert.equal(workers[0].message.hands.length, 1)
    assert.equal('action' in workers[0].message.hands[0], false)
    assert.equal('known' in workers[0].message.hands[0], false)
    syncOpportunities({ ...data, version: 2 })
    assert.equal(workers.length, 1)
    syncOpportunities({ view: { phase: 'call' } })
    assert.equal(workers[0].terminated, true)
  } finally {
    syncOpportunities(null)
    if (original === undefined) delete globalThis.Worker
    else globalThis.Worker = original
  }
})
