import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run } from '../scripts/observed-run.js'
import { inference, sample, groups, hidden } from '../scripts/observed-tasks.js'
import { strategy, replies } from '../scripts/observed-extra.js'
import { seeded, voids } from '../public/model.js'
import { suit } from '../public/rules.js'
import { network } from '../scripts/observed-net.js'

test('training and scoring reproduce on resume including frozen test weights', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'observed-'))
  try {
    for (const task of ['bids', 'hidden', 'behavior', 'value']) {
      const cfg = [9, 9, 3, 789238]
      const reference = await run(task, dir + '/full', cfg)
      const partial = await run(task, dir + '/split', cfg, 5)
      assert.equal(partial.done, 5)
      const trained = await run(task, dir + '/split', cfg, 9)
      const resumed = await run(task, dir + '/split', cfg)
      assert.deepEqual(trained.net, resumed.net)
      assert.deepEqual(resumed, reference)
      assert.equal(JSON.parse(readFileSync(dir + '/split/' + task + '-report.json')).task, task)
      await assert.rejects(run(task, dir + '/split', [9, 10, 3, 789238]))
    }
    writeFileSync(dir + '/bids.pid', String(process.pid))
    await assert.rejects(run('bids', dir), /active PID/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('inference evaluation never draws the true deal from the scoring labels', () => {
  const s = sample(4, 1903)
  const { v, g } = s
  const { draw, encode } = inference(v)
  const forbidden = voids(v)
  const hs = draw(seeded(98))
  assert.deepEqual(
    hs.map((h) => h.length),
    g.hands.map((h) => h.length),
  )
  assert.equal(new Set(hs.flat()).size, hs.flat().length)
  for (const [i, h] of hs.entries()) for (const c of h) assert(!forbidden[i].has(suit(c)))
  assert.deepEqual(encode(hs), inference({ ...v, levels: ['Hard'] }).encode(hs))
  assert.throws(() => inference(g.view(0, true)))
  const m = hidden({}, s, 31, 0, 16)
  assert(Math.abs(m.brierDelta) < 1e-10)
  const pub = { ...v, turn: 1 }
  assert.deepEqual(replies(pub, true), replies({ ...pub, levels: ['Hard'], hands: g.hands }, true))
  assert.throws(() => replies({ ...pub, known: g.hands }, true))
})

test('separate heads share hidden features but keep output weights separate', () => {
  const s = {},
    x = [
      [1, 1],
      [1, -1],
    ]
  const net = network(s, 'check', 4, 'heads', 2)
  for (let i = 0; i < 20; i++) net(x, [0, 0], 0.03, 1)
  assert(net(x, [0, 0])[1] > 0.5)
  assert.deepEqual(network(s, 'check', 3, 'heads', 2)(x, [0, 0]), [0.5, 0.5])
})
test('paired play and grouping repeat the same decisions across runs independent of timing', () => {
  function withoutTime(o) {
    return Object.fromEntries(Object.entries(o).filter(([k]) => !k.endsWith('Ms')))
  }
  function pair() {
    return withoutTime(strategy({}, 6, 8998, 0, 3, 1, 2))
  }
  assert.deepEqual(pair(), pair())
  for (let i = 0; i < 8; i++) {
    const s = sample(4, 999 + i, true)
    const r = groups(s, 874, 4)
    assert.deepEqual(withoutTime(r), withoutTime(groups(s, 874, 4)))
    if (!r.forced) assert(r.groups <= r.cards)
  }
})

import { historyLesson, valueExample } from '../public/model-lessons.js'
import { features, candidate } from '../public/features.js'
import { estimateCall } from '../public/model.js'
import { actor } from '../scripts/observed-tasks.js'

test('research lesson examples match the bidding, inference, response and scoreboard inputs', () => {
  const { g, v, levels } = sample(4, 1903)
  const f = inference(v)
  const xs = [
    candidate(features(v.hand, 4, 2), 0, estimateCall(v.hand, 4)),
    f.encode(f.draw(seeded(98))).x,
  ]
  g.play(0, actor(v, levels, seeded(1)))
  xs.push(replies(g.view(0), true).xs[0])
  xs.push([...valueExample().xs[0], ...[0, 5, 10, 0, 0, 0, 0, 0, 0].map((x) => Math.tanh(x / 12))])
  const html = historyLesson().split('Should the coach')[0]
  const expected = xs.flatMap((x) => x.map((n, i) => 'x[' + i + '] = ' + Number(n.toFixed(5))))
  assert.deepEqual(
    [...html.matchAll(/<code>(x\[\d+\] = [^<]+)<\/code>/g)].map((m) => m[1]),
    expected,
  )
})

import { blend } from '../scripts/observed-blend.js'
test('substituting V2 in the paired study reproduces live odds on both bids and plays', () => {
  for (const i of [0, 21, 42, 63]) {
    const args = [{}, 3 + (i % 4), 3724, 0, i, 123456, 32]
    const control = blend(...args, true)
    assert.equal(control.brierDelta, 0)
    assert.equal(control.lossDelta, 0)
    assert.equal(control.actorDelta, 0)
    const candidate = blend(...args)
    assert.equal(candidate.live, control.live)
    assert(Number.isFinite(candidate.model))
  }
})

import { plan, qualifies } from '../scripts/observed-run.js'
test('high-budget trial waits for a complete positive screen with both safeguards', () => {
  const metric = { n: 4800, mean: -0.0005, margin95: 0.0002 }
  const r = {
    task: 'blend',
    config: plan.blend,
    results: { all: { brierDelta: metric, actorDelta: metric, lossDelta: metric } },
  }
  assert(qualifies(r))
  for (const k of Object.keys(r.results.all)) {
    const bad = structuredClone(r)
    bad.results.all[k] = { ...metric, mean: 0.0003 }
    assert(!qualifies(bad))
  }
  r.results.all.brierDelta = { ...metric, mean: -0.0001 }
  assert(!qualifies(r))
  r.results.all.brierDelta.n = 4799
  assert.throws(() => qualifies(r))
})

test('the research lesson reports the completed blend, grouping and hidden-card checks', () => {
  const read = (file) => JSON.parse(readFileSync(new URL('../research/observed-v1/' + file + '-report.json', import.meta.url)))
  const blendReport = read('blend')
  assert.equal(qualifies(blendReport), false)
  const html = historyLesson()
  const hiddenReport = read('hidden').results
  for (const row of [blendReport.results.all, hiddenReport.all, hiddenReport[2]]) {
    for (const key of ['live', 'model']) assert.ok(html.includes(row[key].mean.toFixed(5)))
  }
  const { distinct } = read('groups').results.all
  assert.ok(html.includes('Only ' + Math.round(distinct.mean * distinct.n) + ' recommendations'))
  assert.match(html, /Keep the live blend/)
})
