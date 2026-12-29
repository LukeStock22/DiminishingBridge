import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { study, studies, qualifies, replyPolicy } from '../scripts/validate-models.js'
import { run } from '../scripts/observed-run.js'

test('all five comparisons resume from identical seeded game boundaries', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'bridge-validation-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [task, config] of Object.entries(studies)) {
    const options = task === 'combined' ? Object.keys(studies).slice(0, 4) : [task]
    const s = study(task, options, 4),
      plan = [0, 12, 3, config[3]]
    const full = await run(task, join(root, 'full'), plan, 12, s)
    await run(task, root, plan, 5, s)
    const resumed = await run(task, root, plan, 12, study(task, options, 4))
    assert.deepEqual(resumed, full)
    assert.equal(full.stats.all.live[0], 12)
    if (task === 'correction' || task === 'oddsCheck') assert(full.stats.all.brierDelta[2] > 0)
  }
})
test('reply adjustments require prior observations and a following seat', () => {
  assert.equal(
    replyPolicy({ phase: 'play', calls: [1, 2], trick: [{ seat: 1, card: 15 }] }, 18, [], 0),
    undefined,
  )
  assert.equal(replyPolicy({ phase: 'play', calls: [1, 2], trick: [] }, 18, [], 0), undefined)
})
test('qualification requires complete evidence, safeguards and no clear table-size harm', () => {
  for (const task of ['bidCheck', 'replies', 'correction', 'oddsCheck']) {
    const config = studies[task],
      width = task === 'oddsCheck' ? 4 : 9
    const metrics = (n) =>
      Object.fromEntries(
        [
          'winDelta',
          'pointsDelta',
          'hitDelta',
          'lossDelta',
          'actorDelta',
          'exactDelta',
          'brierDelta',
        ].map((k) => [k, { n, mean: task === 'bidCheck' ? 0.02 : -0.02, margin95: 0.01 }]),
      )
    const results = { all: metrics(config[1]) }
    for (let i = 0; i < width; i++) results[i + (width === 4 ? 3 : 2)] = metrics(config[1] / width)
    const r = { task, config, results }
    assert(qualifies(r))
    const name = task === 'bidCheck' ? 'hitDelta' : task === 'replies' ? 'exactDelta' : 'brierDelta'
    results.all[name].margin95 = 0.019
    assert(!qualifies(r))
    results.all[name].margin95 = 0.01
    results[3][name].mean *= -1
    assert(!qualifies(r))
    results[3][name].mean *= -1
    results.all[task === 'bidCheck' ? 'pointsDelta' : 'actorDelta'].mean *= -1
    assert(!qualifies(r))
    results.all[name].n--
    assert.throws(() => qualifies(r))
  }
})

test('context affects continuations without changing the matched live forecast', () => {
  const measure = (options) => study('replies', options, 64).step({}, 4, 482331, 0, 20)
  const baseline = measure([])
  const adjusted = measure(['replies'])
  assert.equal(baseline.live, baseline.model)
  assert.equal(adjusted.live, baseline.live)
  assert.notEqual(adjusted.model, baseline.live)
})
