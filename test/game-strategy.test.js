import test from 'node:test'
import assert from 'node:assert/strict'
import {
  game,
  initialWeights,
  inputs,
  playoff,
  trainer,
  strategicEncoder,
} from '../scripts/game-strategy.js'
import { observations } from '../public/strategy.js'
import champion from '../public/play-weights.js'

test('expanded inputs preserve the champion before training and sampled branches never change its outcome', () => {
  const weights = initialWeights()
  const model = trainer(true)
  for (const count of [3, 4, 8]) {
    const seed = 71385 + count
    const first = game(seed, count)
    assert.equal(game(seed, count, weights), first)
    assert.equal(
      game(seed, count, null, (a, b, target) => {
        assert.equal(a.length, inputs)
        assert.equal(b.length, inputs)
        assert.ok([...a, ...b].every(Number.isFinite))
        assert.ok([-1, 0, 1].includes(target))
        model.learn(a, b, target)
      }),
      first,
    )
  }
  assert.ok(model.stats.pairs > 0)
  assert.notDeepEqual(weights, model.weights)
  for (let i = 0; i < weights.length; i++)
    if (i % inputs < champion.inputs || i >= inputs * champion.width)
      assert.equal(weights[i], model.weights[i])
})
test('score context distinguishes the threatening player from an unrelated rival', () => {
  const pile = [{ seat: 1, card: 5 }]
  const ctx = { seat: 2, calls: [1, 1, 0], won: [0, 0, 0], info: observations(3, pile) }
  const high = strategicEncoder([6, 1], pile, ctx, [50, 100, 90], 2)
  const low = strategicEncoder([6, 1], pile, ctx, [100, 50, 90], 2)
  assert.equal(high(6).at(-2), 0.5)
  assert.equal(low(6).at(-2), -1)
  assert.equal(high(1).at(-2), 0)
  assert.deepEqual(high(6).slice(0, 44), low(6).slice(0, 44))
})
test('only tied leaders play off, even when another seat is just one point behind', () => {
  const wins = new Set()
  for (let i = 1; i < 50; i++) wins.add(playoff([21, 20, 21, 19], i))
  assert.deepEqual(wins, new Set([0, 2]))
})

test('averaging matched future rounds keeps the original game intact', () => {
  const bank = []
  let fractional = 0
  for (let i = 1; i <= 18; i++) {
    const first = game(
      i,
      4,
      null,
      (a, b, target) => {
        assert.ok(Math.abs(target) <= 1)
        if (!Number.isInteger(target)) fractional++
      },
      bank,
    )
    assert.equal(first, game(i, 4))
  }
  assert.equal(bank.length, 15)
  assert.ok(fractional > 0)
})
