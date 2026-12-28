import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { studies } from '../scripts/pattern-run.js'
import { run } from '../scripts/observed-run.js'
import { actor, sample } from '../scripts/observed-tasks.js'
import { transfer } from '../scripts/pattern-transfer.js'
import { observer, opportunity, habits, residualInputs, headsUp } from '../scripts/patterns.js'
import { eligible, focused } from '../scripts/pattern-guided.js'
import { hardSearch, seeded } from '../public/model.js'
import { historyLesson } from '../public/model-lessons.js'

test('interrupted networks restore training and held-out scoring without changing weights', async () => {
  const root = mkdtempSync(join(tmpdir(), 'bridge-pattern-'))
  try {
    for (const name of ['residual', 'context']) {
      const cfg = [18, 9, 3, 83100000]
      const fixture = { ...studies[name] }
      if (name === 'residual') fixture.step = (...args) => studies[name].step(...args, 8)
      const a = await run(name, root + '/a', cfg, Infinity, fixture)
      await run(name, root + '/b', cfg, 7, fixture)
      const trained = await run(name, root + '/b', cfg, 18, fixture)
      const b = await run(name, root + '/b', cfg, Infinity, fixture)
      assert.deepEqual(a, b)
      assert.deepEqual(b.net, trained.net)
      if (name === 'context') {
        for (let i = 2; i <= 10; i++) assert(Number.isFinite(transfer(b.net, i, 1800 + i).patternDelta))
        assert.deepEqual(b.net, trained.net)
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
test('history extraction retains only the observer hand', () => {
  const { g } = sample(4, 1903)
  const before = g.history.find((r) => r.before.phase === 'play' && r.before.trick.length).before
  const v = observer(before, (before.turn + 1) % 4)
  assert(!v.known)
  assert.deepEqual(v.hand, before.known[v.me])
  assert.throws(() => opportunity({ ...v, known: before.known }, seeded(1), 4))
  const other = structuredClone(before)
  other.known[before.turn] = []
  other.hand = []
  assert.deepEqual(observer(other, v.me), v)
})
test('reserving a search slot does not change the work budget, and an unreserved run matches Hard', () => {
  for (let i = 0; i < 14; i++) {
    const { v } = eligible(3 + (i % 4), 81033 + i, true)
    const options = v.hand.filter(
      (c) => !v.trick.length || Math.floor(c / 13) === Math.floor(v.trick[0].card / 13),
    )
    const base = hardSearch(
      v,
      v.calls.map(() => null),
      { random: seeded(i), focus: true, budget: 32 },
    )
    const same = focused(v, i, undefined, 32)
    assert.equal(base.action, same.action)
    assert.equal(focused(v, i, options[0] ?? v.hand[0], 32).work, same.work)
  }
})
test('frozen two-player adjustment reproduces from a saved seed', () => {
  const go = () => headsUp({}, 2, 788213, 0, 0, 0, 64, 32)
  const a = go()
  assert.deepEqual(a, go())
  assert(Object.values(a).every(Number.isFinite))
})
test('research input walkthroughs match the encoders', () => {
  const seed = 1903,
    { g, levels } = sample(4, seed)
  if (!g.trick.length) g.play(g.turn, actor(g.view(g.turn), levels, seeded(seed ^ 2719)))
  const v = g.view((g.turn + 3) % 4)
  const prior = g.history
    .filter(({ before: b }) => b.phase === 'play' && b.turn === v.turn && b.trick.length)
    .map((r) => ({ view: observer(r.before, v.me), card: r.action }))
  const x = habits(v, prior, seed)
  const input = residualInputs(
    { scores: [20, 20, 20, 20], me: 0, size: 6, phase: 'call', played: [] },
    {
      hits: [0.65, 0.5, 0.6, 0.5],
      equity: [0.4, 0.3, 0.2, 0.1],
      forecast: { alpha: 0.6, equity: [0.34, 0.3, 0.2, 0.16] },
    },
    384,
    288,
  )[0]
  const html = historyLesson()
  for (const [label, data] of [
    ['reply', x],
    ['forecast', input],
  ])
    data.forEach((val, j) =>
      assert.ok(html.includes(label + '[' + j + '] = ' + Number(val.toFixed(5)) + '</code>'), label + j),
    )
})

test('the opponent lesson uses the frozen main and transfer scores', async () => {
  const { readFileSync } = await import('node:fs')
  const html = historyLesson()
  for (const name of ['context', 'transfer']) {
    const { results } = JSON.parse(
      readFileSync(new URL('../research/patterns-v1/' + name + '-report.json', import.meta.url)),
    )
    for (const key of ['baseBrier', 'patternBrier'])
      assert(html.includes(results.all[key].mean.toFixed(5)))
    assert(results.all.patternDelta.mean + results.all.patternDelta.margin95 < 0)
  }
})
