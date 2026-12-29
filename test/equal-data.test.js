import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { plans, selected, study } from '../scripts/equal-data.js'
import { run } from '../scripts/observed-run.js'

test('each specialist receives exactly the shared budget and the shared subset is balanced', () => {
  for (const [per, test] of Object.values(plans)) {
    const counts = Array(9).fill(0)
    assert.equal(test % 9, 0)
    for (let i = 0; i < 9 * per; i++) if (selected(i)) counts[i % 9]++
    assert.deepEqual(counts, Array(9).fill(per / 9))
  }
})
test('equal-data experiment restores both pools and freezes them at evaluation', async () => {
  const root = mkdtempSync(join(tmpdir(), 'equal-check-'))
  try {
    const task = study('context', 9),
      cfg = [81, 9, 9, 96330000]
    const fresh = await run('context', root + '/a', cfg, Infinity, task)
    await run('context', root + '/b', cfg, 35, task)
    const trained = await run('context', root + '/b', cfg, 81, task)
    const resumed = await run('context', root + '/b', cfg, Infinity, task)
    assert.deepEqual(fresh, resumed)
    assert.deepEqual(trained.net, resumed.net)
    assert.equal(resumed.stats.all.vsEqualBrier[0], 9)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('the guide reflects the four completed comparisons and Chrome benchmark', async () => {
  const { readFileSync } = await import('node:fs')
  const { historyLesson } = await import('../public/model-lessons.js')
  const html = historyLesson()
  const read = (name) => JSON.parse(readFileSync(new URL('../research/' + name + '-report.json', import.meta.url)))
  for (const [name, [, count]] of Object.entries(plans)) {
    const r = read('equal-v1/' + name).results.all
    const bid = name === 'bids'
    const metric = bid ? 'Hit' : 'Brier'
    const delta = r['vsEqual' + metric]
    assert.equal(delta.n, count)
    assert((bid ? 1 : -1) * delta.mean > 2.498 * delta.margin95 / 1.96)
    for (const key of ['equalShared', 'specialist']) {
      const mean = r[key + metric].mean
      assert(html.includes(bid ? (mean * 100).toFixed(2) + '%' : mean.toFixed(6)))
    }
  }
  const chrome = read('patterns-v1/browser').results
  assert.equal(chrome.all.distinct.mean, 0)
  assert(html.includes(chrome.connected.deltaMs.n + ' hands'))
})
