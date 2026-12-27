import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inputs, ensemble, calibrate, temperature, trainGate } from '../scripts/stack.js'
import { challenger, focus, predict } from '../scripts/focus-cards.js'
import { game } from '../scripts/game-strategy.js'
import { observations } from '../public/strategy.js'
import { legal } from '../public/rules.js'

const { gate } = JSON.parse(readFileSync(new URL('../research/stack.json', import.meta.url)))
const row = {
  equity: [0.1, 0.4, 0.5],
  second: [0.3, 0.1, 0.6],
  third: [0.2, 0.3, 0.5],
  p: 0.6,
  bid: true,
  size: 4,
  trials: 384,
}
test('ensemble cannot use labels, player identities or private roster assignments', () => {
  const x = inputs(row)
  assert.deepEqual(x, inputs({ ...row, balanced: true, winningSeat: 0, history: [1] }))
  const result = ensemble(x, gate)
  const swap = { ...row }
  for (const key of ['equity', 'second', 'third']) swap[key] = row[key].slice().reverse()
  const flipped = ensemble(inputs(swap), gate)
  for (const p of [result.weights, result.odds, calibrate(result.odds, 0.9)]) {
    assert.ok(p.every((v) => v >= 0 && v <= 1))
    assert.ok(Math.abs(p.reduce((a, b) => a + b) - 1) < 1e-10)
  }
  result.odds.forEach((v, i) => assert.ok(Math.abs(v - flipped.odds[2 - i]) < 1e-12))
  assert.deepEqual(
    inputs({ ...row, equity: [0.5, 0.5], second: [0.2, 0.8], third: [0.1, 0.9] }).baseline,
    [0.5, 0.5],
  )
})
test('gate learns the better forecast and inverse temperature softens overconfidence', () => {
  const x = inputs(row)
  const fitted = trainGate([{ ...x, winningSeat: 0 }])
  assert.ok(ensemble(x, fitted).weights[1] > 0.9)
  const p = [0.9, 0.1]
  const beta = temperature([0, 0, 0, 1].map((winningSeat) => ({ p, winningSeat })))
  assert.ok(Math.abs(calibrate(p, beta)[0] - 0.75) < 1e-7)
})
test('card challenger only switches between legal alternatives with two cards left', () => {
  const ctx = { seat: 0, won: [0, 1, 0, 0], calls: [1, 1, 1, 0], info: observations(4) }
  const scores = [10, 5, 3, 8]
  const pass = challenger([]),
    flip = challenger([0.02])
  for (const hand of [[0, 14], [0, 14, 51], [14], [14, 26]]) {
    const pile = [{ seat: 3, card: 13 }]
    const a = pass(hand, pile, ctx, scores, 3),
      b = flip(hand, pile, ctx, scores, 3)
    assert.ok(legal(hand, pile).includes(b))
    assert.equal(a !== b, hand.length === 2 && legal(hand, pile).length === 2)
  }
  assert.equal(game(239, 4), game(239, 4, pass))
  const bank = Object.assign([], { focus })
  let pairs = 0
  game(
    239,
    4,
    null,
    (x, card, y) => {
      pairs++
      assert.equal(x.length, 38)
      assert.ok(x.every((v) => Number.isInteger(v) && v >= 0 && v < 1024))
      assert.ok(Math.abs(y) <= 1)
      assert.equal(predict([[0, 1, 0, 1]], x), 1)
    },
    bank,
  )
  assert.ok(pairs > 0)
})

test('the guide examples reproduce the frozen models and the actual two-card position', () => {
  const { trees, threshold } = JSON.parse(
    readFileSync(new URL('../research/focus-trees.json', import.meta.url)),
  )
  const example = inputs({
    equity: [0.4, 0.3, 0.2, 0.1],
    second: [0.5, 0.2, 0.2, 0.1],
    third: [0.45, 0.25, 0.2, 0.1],
    bid: false,
    size: 7,
    p: 0.5,
    trials: 384,
  })
  assert.equal((ensemble(example, gate).odds[0] * 100).toFixed(2), '46.47')
  let found = false
  const bank = Object.assign([], {
    focus: (hand, pile, ctx, scores, size, a, b) => {
      const x = focus(hand, pile, ctx, scores, size, a, b)
      if (size === 3 && ctx.seat === 0 && a === 49 && b === 4) {
        found = true
        assert.deepEqual(
          pile.map((p) => p.card),
          [21, 32, 16],
        )
        assert.deepEqual(
          x,
          [
            3, 4, 3, 27, 1, 0, 12, 2, 25, 0, 83, 17, 2, 1, 0, 1, 1, 1, 12, 2, 10, 0, 0, 4, 4, 0, 12, 0,
            0, 6, 5, 4, 1, 1, 11, 38, 1, 9,
          ],
        )
        assert.equal((predict(trees, x) * 100).toFixed(1), '10.0')
        assert.equal(challenger(trees, threshold)(hand, pile, ctx, scores, size), b)
      }
      return x
    },
  })
  game(8218, 4, null, () => {}, bank)
  assert.ok(found)
})
