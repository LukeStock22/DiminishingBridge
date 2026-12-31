import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { roleFree, points, forecastStudy, scenario } from '../scripts/role-free.js'
import { contextStudy, situation } from '../scripts/role-context.js'
import { run } from '../scripts/observed-run.js'
const fit = JSON.parse(readFileSync(new URL('../research/role-v1/fit-weights.json', import.meta.url)))
test('the seat marker is absent in both learning and prediction', () => {
  const x = Array.from({ length: 3 }, (_, i) => Array(24).fill(i / 4))
  const alt = x.map((row, i) => row.map((z, j) => (j === 5 ? +(i === 1) : z)))
  const p = [0.2, 0.3, 0.5],
    a = structuredClone(fit),
    b = structuredClone(fit)
  assert.deepEqual(roleFree(a, x, p, 0.01, 1), roleFree(b, alt, p, 0.01, 1))
  assert.deepEqual(a, b)
  assert.equal(a['clean-heads'].w.length, 23 * 24)
})
test('every forecast worker balances phase, table size and population', () => {
  const counts = {}
  for (let i = 0; i < 1152; i++) {
    const { n, call, group } = scenario(i)
    const key = [n, call, group].join('-')
    counts[key] = (counts[key] ?? 0) + 1
  }
  assert.equal(Object.keys(counts).length, 24)
  assert(Object.values(counts).every((n) => n === 48))
})
test('situations distinguish protecting a call from a lost bonus', () => {
  const v = { me: 0, calls: [2], hand: [1, 2] }
  assert.deepEqual(
    [0, 1, 2, 3].map((x) => situation({ ...v, won: [x] })),
    ['must', 'chase', 'protect', 'missed'],
  )
})
test('split runs restore identical parameters and held-out statistics', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'role-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const [key, make, train] of [
    ['points', () => points, 8],
    ['context', () => contextStudy(8), 8],
    ['fresh', () => forecastStudy(structuredClone(fit), 0, 8), 0],
  ]) {
    const config = [train, 4, 1, 149000000]
    const start = await run(key, dir, config, train ? 5 : 2, make())
    const ref = await run(key, join(dir, 'ref'), config, Infinity, make())
    const restored = await run(key, dir, config, Infinity, make())
    assert.deepEqual(restored, ref)
    assert(start.done < restored.done)
  }
})

test('partial results cannot clear the points release screen', async () => {
  const { screen } = await import('../scripts/role-run.js')
  assert.throws(() => screen('points', { all: { pointsDelta: { n: 47999 } } }), assert.AssertionError)
})

test('the follow-up scores only the preselected must-win subset after all games', async () => {
  const { screen } = await import('../scripts/role-run.js')
  const r = JSON.parse(readFileSync(new URL('../research/role-v1/context-report.json', import.meta.url))).results
  assert.equal(screen('context', r).screenPassed, false)
  assert.throws(() => screen('must', r), assert.AssertionError)
  r.all.logDelta.n = 48000
  assert.equal(screen('must', r).gain, -r.must.logDelta.mean)
})
