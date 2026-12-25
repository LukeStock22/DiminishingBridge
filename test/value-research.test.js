import test from 'node:test'
import assert from 'node:assert/strict'
import { bucket, mixedChance, fitShare, validationShare, candidates } from '../scripts/table-evidence.js'
import { forecast, recommendation, valueDecision } from '../scripts/value-search.js'
import { game, initialWeights } from '../scripts/game-strategy.js'
import { emptyProfile } from '../public/opponents.js'
import { Game } from '../game.js'
import { seeded, hardDecision } from '../public/model.js'
import first from '../public/value-weights.js'
import second from '../public/value-v2.js'
import blind from '../public/value-v2-blind.js'

test('opponent evidence is permutation invariant and standings-only estimates ignore behavior', () => {
  const profiles = [
    { ...emptyProfile(), rounds: 5, exact: 4, logOdds: 6 },
    { ...emptyProfile(), rounds: 5, exact: 2, logOdds: -4 },
    { ...emptyProfile(), rounds: 5 },
  ]
  const key = bucket(profiles)
  assert.equal(bucket([...profiles].reverse()), key)
  assert.equal(mixedChance(profiles, {}), 0.5)
  const counts = { [key]: [8, 10] }
  assert.equal(mixedChance(profiles, counts), 0.6)
  const score = (p) => candidates([50, 50, 50], p, 3, { first, second, blind, counts })
  const row = score(profiles)
  assert.deepEqual(row.blind, score([...profiles].reverse()).blind)
  assert.notDeepEqual(row.second, score([...profiles].reverse()).second)
  for (const v of Object.values(row)) assert.ok(Math.abs(v.reduce((a, b) => a + b) - 1) < 1e-12)
})
test('calibration is bounded and cannot change move selection', () => {
  const rows = [
    { action: 0, equity: [0.75, 0.25], value: [0.4, 0.6] },
    { action: 1, equity: [0.35, 0.65], value: [0.7, 0.3] },
  ]
  assert.equal(recommendation(rows, 0).action, 1)
  assert.deepEqual(recommendation(rows, 0).forecast, rows[1].equity)
  assert.equal(recommendation(rows, 0, validationShare).action, 1)
  assert.throws(() => recommendation(rows, 0, 2))
  const sample = { equity: [0.2, 0.8], second: [0.8, 0.2] }
  assert.equal(fitShare([{ ...sample, winningSeat: 0 }]), 1)
  assert.equal(fitShare([{ ...sample, winningSeat: 1 }]), 0)
  assert.ok(Math.abs(fitShare([0, 1].map((winningSeat) => ({ ...sample, winningSeat }))) - 0.5) < 1e-10)
})
test('Hard control shares production draws with value ranking', () => {
  const v = new Game(4, seeded(423)).view(0)
  const a = [],
    b = []
  const base = hardDecision(v, [null, null, null, null], seeded(29), 12, a)
  const rows = forecast(v, 12, 29, false, undefined, b, second, true)
  assert.equal(base, rows[0].action)
  assert.deepEqual(a, b)
  assert.equal(valueDecision(v, 29, [], second, 12), recommendation(rows, 0).action)
})
test('scoreboard training preserves the frozen game and uses matched alternative payouts', () => {
  const frozen = initialWeights()
  const outcomes = []
  const target = (a, b, t) => outcomes.push(t)
  const evaluate = (s) => s.map((x) => x / 100)
  const first = game(301, 4, null, target, null, { evaluate, frozen })
  assert.equal(first, game(301, 4))
  assert.ok(outcomes.some((t) => Math.abs(t) > 1e-5))
  assert.ok(outcomes.every((t) => Math.abs(t) <= 0.24))
  const residual = []
  game(301, 4, null, (_, __, t) => residual.push(t), null, {
    evaluate,
    frozen,
    residual: true,
    original: frozen,
  })
  const zero = []
  game(301, 4, null, (_, __, t) => zero.push(t), null, {
    evaluate: (s) => s.map(() => 0),
    frozen,
    residual: true,
    original: frozen,
  })
  assert.ok(residual.every((v, i) => Math.abs(v - zero[i]) < 1e-10))
})
