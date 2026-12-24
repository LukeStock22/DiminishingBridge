import test from 'node:test'
import assert from 'node:assert/strict'
import active from '../public/play-weights.js'
import { cardInputs, neuralPlay } from '../public/card-policy.js'
import { evaluate } from '../public/features.js'
import { observations, seeded } from '../public/strategy.js'
import { expandWeights, trainCards } from '../scripts/play-training.js'
import { challenge } from '../scripts/card-challenge.js'
import { grade, blunderLimit } from '../public/review.js'
import { futureScores, simulateRounds } from '../public/model.js'

const hand = [51, 50, 13]
const ctx = { seat: 0, calls: [2, 2, 3, 0], won: [1, 2, 1, 1], info: observations(4) }

test('live Generation 6 retains its exact outputs when expanded for training', () => {
  assert.equal(active.generation, 6)
  assert.equal(active.weights.length, 529)
  assert.ok(active.weights.every(Number.isFinite))
  for (const width of [16, 32]) {
    const weights = expandWeights(active, 44, width, seeded(13))
    for (const card of hand) {
      const a = evaluate(active.weights, cardInputs(hand, [], ctx)(card), new Float64Array(16))
      const b = evaluate(weights, cardInputs(hand, [], ctx, 44)(card), new Float64Array(width))
      assert.equal(a, b)
    }
    assert.equal(
      neuralPlay(hand, [], ctx, { inputs: 44, width, weights }),
      neuralPlay(hand, [], ctx, active),
    )
  }
})

test('public pressure features separate net demand, infeasible calls and remaining trump control', () => {
  const encode = cardInputs(hand, [], ctx, 44)
  const a = encode(51)
  assert.equal(a.length, 44)
  assert.deepEqual(a.slice(32, 40), [0, 0.25, 0, 1 / 3, 1 / 3, 0, 0, 1 / 3])
  assert.equal(a[42], 1 / 3)
  assert.equal(encode(13)[42], 2 / 3)
  const pile = [{ seat: 3, card: 1 }]
  const b = cardInputs(hand, pile, { ...ctx, calls: [2, 7, 3, 2] }, 44)(51)
  assert.equal(b[32], 1.5)
  assert.equal(b[33], 0)
  assert.equal(b[37], 1 / 3)
  assert.equal(b[40], 1)
})

test('training and evaluation accept a wider strategic challenger without changing live weights', () => {
  const copy = active.weights.slice()
  const candidate = trainCards(1024, 517, active, [active], { inputs: 44, width: 32 })
  assert.equal(candidate.weights.length, 1441)
  assert.ok(candidate.weights.every(Number.isFinite))
  assert.ok(Number.isFinite(challenge(candidate, active, 128, 81).overall.gain))
  assert.equal(challenge(active, active, 128, 81).overall.gain, 0)
  assert.deepEqual(active.weights, copy)
})

test('grade limits scale early losses but keep the same raw gap, uncertainty and forced plays', () => {
  const stats = {
    seatCount: 4,
    roundSize: 13,
    rows: [
      { action: 0, score: 9, win: 0.36 },
      { action: 1, score: 7, win: 0.3 },
    ],
    playedGap: { gap: 0.06, margin: 0.01 },
  }
  const first = grade(stats, 1)
  assert.equal(first.grade, 'Blunder')
  assert.ok(first.limit > 0.049 && first.limit < 0.05)
  const final = grade({ ...stats, roundSize: 1 }, 1)
  assert.equal(final.grade, 'Mistake')
  assert.equal(first.gap, final.gap)
  assert.equal(grade({ ...stats, playedGap: { gap: 0.06, margin: 0.08 } }, 1).grade, 'Close')
  assert.equal(grade({ ...stats, rows: stats.rows.slice(0, 1), playedGap: null }, 0).grade, 'Forced')
  for (let players = 2; players <= 10; players++) {
    assert.equal(blunderLimit(players, 1), 0.1)
    for (let size = 1; size <= Math.floor(52 / players); size++)
      assert.ok(blunderLimit(players, size) > 0 && blunderLimit(players, size) <= 0.1)
  }
})

test('one-round calibration draws compose the same future as the game simulator', () => {
  const seats = Array(4).fill(null),
    rng = seeded(42414)
  const results = futureScores(14, seats, seeded(42414))
  const sums = seats.map(() => 0)
  for (let size = 13; size > 0; size--)
    simulateRounds(size, size, seats.length, rng).forEach((s, i) => (sums[i] += s))
  assert.deepEqual(sums, results)
})
