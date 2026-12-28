import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { plan, qualifies } from './observed-run.js'
import assert from 'node:assert/strict'

const dir = resolve(process.env.OBSERVED_DIR || 'experiments/observed-v1')
const load = (file) => JSON.parse(readFileSync(file, 'utf8'))
const columns = {
  groups: ['cards', 'groups', 'allMs', 'groupMs', 'distinct', 'winDelta'],
  bids: [
    'liveHit',
    'livePoints',
    ...['shared', 'heads', 'separate'].flatMap((k) => [k + 'HitDelta', k + 'PointsDelta']),
  ],
  hidden: ['live', 'model', 'brierDelta', 'lossDelta'],
  behavior: ['contextBrier', 'personalBrier', 'brierDelta', 'lossDelta'],
  deep: ['live', 'model', 'brierDelta', 'lossDelta', 'actorDelta'],
  blend: ['live', 'model', 'brierDelta', 'lossDelta', 'actorDelta'],
  strategy: ['hard', 'specialist', 'winDelta', 'hardMs', 'specialistMs'],
  value: [
    'v2Brier',
    ...['shared', 'heads', 'separate'].flatMap((k) => [k + 'BrierDelta', k + 'LossDelta']),
  ],
}
for (const [task, config] of Object.entries(plan)) {
  if (task === 'deep') {
    const report = resolve(dir, 'blend-report.json')
    if (!existsSync(report)) {
      console.log('deep awaiting blend')
      continue
    }
    if (!qualifies(load(report))) {
      console.log('deep skipped after screen')
      continue
    }
  }
  const path = resolve(dir, task)
  const s = existsSync(path + '.json') ? load(path + '.json') : null
  if (s) assert.deepEqual(s.config, config)
  const total = config[0] + config[1]
  console.log(task, s?.done ?? 0, '/', total)
  if (!existsSync(path + '-report.json')) continue
  const r = load(path + '-report.json')
  assert.deepEqual(r.config, config)
  assert.equal(s.done, total)
  assert.equal(r.task, task)
  for (const key of process.argv.includes('--seats') ? Object.keys(r.results) : ['all']) {
    const values = r.results[key]
    for (const c of columns[task]) {
      const x = values[c]
      console.log(' ', key, c, x.mean.toFixed(6), '±', x.margin95.toFixed(6), 'n=' + x.n)
    }
  }
}
