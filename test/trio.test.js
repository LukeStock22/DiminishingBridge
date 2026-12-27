import { gate } from '../scripts/trio-report.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { simulate } from '../scripts/trio-decisions.js'
import { methods, search } from '../scripts/trio.js'
import { position } from '../scripts/rollout-study.js'
import { createSearch, seeded } from '../public/model.js'
import { observations } from '../public/strategy.js'
import { legal } from '../public/rules.js'

test('actor-only override delegates every rival, even if actor is not seat zero', () => {
  const v = { me: 1, calls: [1, 1, 2, 0] }
  const [baseline, all, personal] = methods(v)
  assert.equal(baseline, undefined)
  const hand = [0, 1, 2, 13, 26, 39]
  for (let seat = 0; seat < 4; seat++) {
    const args = [
      hand,
      [],
      { seat, calls: v.calls, won: [0, 1, 0, 0], info: observations(4) },
      [12, 4, 7, 11],
      6,
    ]
    const pick = all(...args)
    assert.ok(legal(hand, []).includes(pick))
    assert.equal(personal(...args), seat === v.me ? pick : undefined)
  }
})

test('baseline remains production and hidden draws align across the three policies', () => {
  const { v } = position(0, 43100000)
  const draws = []
  const runs = [
    createSearch(
      v,
      v.calls.map(() => null),
      seeded(861),
    ),
    ...methods(v).map((fn) => search(v, seeded(861), fn)),
  ]
  for (const s of runs) {
    const deals = []
    for (let i = 0; i < 12; i++)
      s.add(
        v.calls.map(() => 0),
        false,
        ({ hands }) => deals.push(hands),
      )
    draws.push(deals)
  }
  for (const d of draws.slice(1)) assert.deepEqual(d, draws[0])
  assert.deepEqual(runs[0].results(), runs[1].results())
})

test('a stopped job restarts from raw totals with byte-identical final rankings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-resume-'))
  try {
    const run = (body) =>
      spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
 import {load,save} from './scripts/trio.js'
 import {simulate} from './scripts/trio-decisions.js'
 const opts={warmup:12,budget:64,block:16}
 ${body}`,
        ],
        { encoding: 'utf8', env: { ...process.env, TRIO_DATA: dir } },
      )
    const first = run(`simulate(49,'confirmation',{...opts,checkpoint:r=>{
 if(r.trials===32){save('confirmation',49,r);process.exit(23)}
 }})`)
    assert.equal(first.status, 23, first.stderr)
    const path = join(dir, 'confirmation', '0', '49.json')
    assert.equal(JSON.parse(readFileSync(path)).trials, 32)
    const second = run(`const prior=load('confirmation',49)
 const r=simulate(49,'confirmation',{...opts,prior})
 save('confirmation',49,{...r,complete:true})`)
    assert.equal(second.status, 0, second.stderr)
    const actual = JSON.parse(readFileSync(path))
    const full = simulate(49, 'confirmation', { warmup: 12, budget: 64, block: 16 })
    assert.deepEqual(actual.approaches, full.approaches)
    assert.deepEqual(actual.picks, full.picks)
    assert.ok(actual.complete)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the promotion gate blocks uncertainty, a subgroup reversal or worse calibration', () => {
  const change = (lower, upper) => ({
    changes: [
      { lower, upper },
      { lower, upper },
    ],
  })
  const win = change(0.002, 0.005)
  const brier = change(-0.003, -0.001)
  const scores = { brier, actor: brier, exact: brier }
  const r = { calibration: { all: scores }, screen: { all: { win } }, confirmation: { all: { win } } }
  assert.ok(gate(r, 1))
  assert.equal(gate({ ...r, screen: { all: { win: change(-0.001, 0.001) } } }, 1), false)
  assert.equal(
    gate({ ...r, confirmation: { all: { win }, bid: { win: change(-0.006, -0.001) } } }, 1),
    false,
  )
  assert.equal(
    gate({ ...r, calibration: { all: { ...scores, brier: change(-0.002, 0.001) } } }, 1),
    false,
  )
})

test('the completed calibration gate blocks both research approaches', () => {
  const result = JSON.parse(readFileSync(new URL('../research/trio-calibration.json', import.meta.url)))
  assert.equal(result.all.n, 50000)
  assert.equal(result.trials, 384)
  for (const metric of ['actor', 'exact', 'brier']) {
    assert.ok(result.all[metric].changes.every((change) => change.lower > 0))
  }
  assert.ok(result.all.predictedHit[2] - result.all.observedHit > 0.05)
})
