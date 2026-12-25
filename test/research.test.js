import test from 'node:test'
import assert from 'node:assert/strict'
import { adjust, measure } from '../scripts/check-joint.js'
import { strategicEncoder } from '../scripts/game-strategy.js'
import { observations } from '../public/strategy.js'
import { extraInputs } from '../public/research-lesson.js'
import { networkLab, networkValues } from '../public/labs.js'

test('all input nodes have a matching picker entry and worked value', () => {
  for (const [kind, choice, length] of [
    ['bid', 2, 35],
    ['card', 45, 32],
  ]) {
    const html = networkLab(kind, choice)
    assert.equal(html.match(/data-feature="/g).length, length)
    assert.equal(html.match(/<option data-example=/g).length, length)
    assert.ok(html.includes('data-feature-picker'))
    assert.doesNotMatch(html, /undefined|NaN/)
  }
})

test('research examples reproduce the actual 44 and 52 feature encodings', () => {
  const ctx = { seat: 0, calls: [2, 1, 0, 1], won: [0, 0, 0, 0], info: observations(4) }
  const values = strategicEncoder([45, 25, 13], [], ctx, [80, 90, 70, 85], 3)(45)
  const expected = [...networkValues('card', 45).x, ...extraInputs.map((row) => row[2])]
  assert.equal(values.length, expected.length)
  values.forEach((v, i) => assert.equal(Math.abs(v - expected[i]), 0))
})

test('joint forecasts conserve total probability, zeros and last-round estimates', () => {
  const row = {
    profiles: [2, -2, 0].map((logOdds) => ({ logOdds })),
    size: 4,
    equity: [0.5, 0.5, 0],
    winningSeat: 0,
  }
  const p = adjust(row)
  assert.ok(Math.abs(p.reduce((a, b) => a + b) - 1) < 1e-12)
  assert.ok(p[0] > 0.5)
  assert.equal(p[2], 0)
  assert.deepEqual(adjust({ ...row, size: 1 }), row.equity)
  assert.deepEqual(adjust({ ...row, winningSeat: 2 }), p)
  assert.ok(measure([row, row]).delta < 0)
})
