import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Game } from '../game.js'
import { seeded } from '../public/model.js'
import { legal } from '../public/rules.js'
import { oddsStudy, decide, schedule } from '../scripts/confirm-odds.js'
import { plans, shards, grade, merge } from '../scripts/confirm-run.js'
import { training, counterfactual, marginal } from '../scripts/confirm-training.js'
import { run } from '../scripts/observed-run.js'

test('the full-budget cohort crosses each acting style with each opponent pool and phase', () => {
  const cells = new Map()
  for (let i = 0; i < shards.length * 960; i++) {
    const { n, level, population, call } = schedule(i)
    const key = [n, level, population, call].join('/')
    cells.set(key, (cells.get(key) ?? 0) + 1)
  }
  assert.equal(cells.size, 96)
  for (const [k, v] of cells) assert.equal(v, k.startsWith('6/') ? 120 : 40)
})
test('split runs reproduce state, including learned weights and the training cutoff', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-confirm-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['heads', 'calls', 'actions', 'odds0']) {
    const start = plans[name][3],
      train = name === 'odds0' ? 0 : 8
    const config = [train, 4, 2, start]
    const study = () => (train ? training(name, 4) : oddsStudy(0, 4))
    const full = await run(name, join(dir, 'full'), config, Infinity, study())
    await run(name, dir, config, train ? 3 : 1, study())
    const frozen = await run(name, dir, config, train + 1, study())
    const resumed = await run(name, dir, config, Infinity, study())
    assert.deepEqual(resumed.net, frozen.net)
    assert.deepEqual(resumed, full)
    assert.equal(Object.values(full.stats.all)[0][0], 4)
    if (!train)
      for (const key of ['live', 'fixed', 'joint']) {
        let total = 0
        for (let j = 0; j < 10; j++) total += full.stats.all[key + 'Bin' + j][1]
        assert(Math.abs(total) < 1e-9)
      }
  }
})
test('counterfactuals keep bids sealed and reuse the same deterministic trials', () => {
  const g = new Game(4, seeded(23)),
    v = g.view(0)
  const rows = counterfactual(v, 101, 6)
  assert.equal(rows.length, v.size + 1)
  g.call(1, 4)
  assert.deepEqual(rows, counterfactual(g.view(0), 101, 6))
  assert.throws(() => counterfactual(g.view(0, true), 101, 6))
})
test('public prediction integrates over legal hands and excludes observer cards', () => {
  const g = new Game(4, seeded(73))
  for (let i = 0; i < 4; i++) g.call(i, i)
  const v = g.view(0),
    state = {}
  for (const p of marginal(state, v, 3, 98, 24)) {
    assert(Math.abs(p.reduce((a, b) => a + b) - 1) < 1e-9)
    assert(v.hand.every((c) => p[c] === 0))
  }
  assert.throws(() => marginal(state, g.view(0, true), 3, 98, 24))
  g.play(3, g.hands[3][0])
  const next = g.view(0),
    options = legal(next.hand, next.trick)
  assert(options.includes(decide(next, 'NoisyHard', () => 0.1)))
})
test('aggregate raw paired statistics before computing uncertainty and reject incomplete screens', () => {
  const states = [{ stats: { all: { delta: [2, -2, 2] } } }, { stats: { all: { delta: [2, -4, 8] } } }]
  const { all } = merge(states)
  assert.equal(all.delta.mean, -1.5)
  assert.throws(() => grade(all, 'delta', -1, 5, []))
  assert(grade(all, 'delta', -1, 4, []).screenPassed)
  assert(!grade({ ...all, guard: { ...all.delta, mean: 0.01 } }, 'delta', -1, 4, ['guard']).screenPassed)
})

test('the lesson matches the actual frozen model, including the acting-seat diagnostic', async () => {
  const { symmetric } = await import('../scripts/confirm-symmetry.js')
  const { historyLesson } = await import('../public/model-lessons.js')
  const html = historyLesson()
  for (const n of [3, 4, 5, 6]) {
    const { masked, joint, xs } = symmetric(n, 100000, 0)
    assert(html.includes((100 * joint[0]).toFixed(2) + '%'))
    assert(joint[0] > 1 / n)
    assert(masked.every((p) => Math.abs(p - 1 / n) < 1e-12))
    assert(Math.abs(symmetric(n, 100000, n - 1).joint[n - 1] - joint[0]) < 1e-12)
    if (n === 4)
      xs[0].forEach((x, i) =>
        assert(html.includes('x[' + i + '] = ' + Number(x.toFixed(6)) + '</code>')),
      )
  }
})
test('secondary control is reproducible from archived evidence without the outcome', async (t) => {
  const { readFileSync } = await import('node:fs')
  const { corrected } = await import('../scripts/confirm-odds.js')
  const dir = mkdtempSync(join(tmpdir(), 'bridge-audit-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const s = oddsStudy(0, 10, dir)
  s.step({}, 3, 82542, 0, 144)
  const { xs, base, masked, joint } = JSON.parse(readFileSync(join(dir, 'features/0/144.json')))
  assert.deepEqual(corrected(xs, base), joint)
  assert.deepEqual(corrected(xs, base, true), masked)
})

test('lesson quotes matched forecasts and completed studies retain their release guards', async () => {
  const { decisions } = await import('../scripts/confirm-run.js')
  const { historyLesson } = await import('../public/model-lessons.js')
  const { readFileSync } = await import('node:fs')
  const read = (name) =>
    JSON.parse(readFileSync(new URL('../research/confirm-v1/' + name + '.json', import.meta.url)))
  const { matched, completed, excludedPerShard } = read('odds-interim')
  const html = historyLesson()
  const n = completed.reduce((sum, count) => sum + count - excludedPerShard, 0)
  for (const key of ['actual', 'baseActor', 'jointActor', 'maskedActor']) {
    assert.equal(matched[key].n, n)
    assert(html.includes((100 * matched[key].mean).toFixed(2) + '%'))
  }
  for (const label of ['heads', 'actions', 'calls']) {
    const { results, summary } = read(label + '-review')
    assert.deepEqual(decisions(label, results), summary)
    assert.equal(summary.screenPassed, false)
  }
})
