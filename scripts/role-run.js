import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { run } from './observed-run.js'
import { grade, merge } from './confirm-run.js'
import { train, points, count, forecastStudy } from './role-free.js'

const root = resolve(process.env.ROLE_DIR || 'experiments/role-v1')
const read = (k) => JSON.parse(readFileSync(resolve(root, k + '.json')))
export const shards = Array.from({ length: 6 }, (_, i) => 'fresh' + i)
export const plans = {
  fit: [4 * count, 0, 104, 141000000],
  points: [120000, 48000, 20, 142000000],
  must: [0, 48000, 10, 145000000],
  context: [36000, 12000, 10, 143000000],
  ...Object.fromEntries(shards.map((k, i) => [k, [0, 1152, 1, 144000000 + i * 1152]])),
}
export function screen(k, r) {
  const groups = (keys) => keys.map((g) => r[g])
  if (k === 'points')
    return grade(
      r.all,
      'pointsDelta',
      1,
      48000,
      ['hitDelta', 'winDelta'],
      groups(['Medium', 'Easy', 'Learned', 'NoisyMedium', 'early', 'late']),
    )
  if (k === 'must') {
    assert.equal(r.all.logDelta.n, 48000)
    return grade(r.must, 'logDelta', -1, r.must.logDelta.n, ['cardDelta'])
  }
  if (k === 'context') return grade(r.all, 'logDelta', -1, 12000, ['cardDelta'], groups([3, 4, 5, 6]))
  assert.equal(k, 'fresh')
  const result = grade(
    r.all,
    'delta',
    -1,
    6912,
    ['actorDelta', 'logDelta'],
    groups([
      3,
      4,
      5,
      6,
      'mirror',
      'mixed',
      'stress',
      'bid',
      'play',
      'Hard',
      'NoisyHard',
      'Medium',
      'Learned',
      'Drift',
      'Aggressive',
      'RunnerUp',
    ]),
  )
  const ece = (key) =>
    Array.from({ length: 10 }, (_, i) => Math.abs(r.all[key + 'Bin' + i].mean)).reduce((a, b) => a + b)
  const base = ece('base'),
    clean = ece('clean')
  return { ...result, base, clean, screenPassed: result.screenPassed && clean <= base }
}
function status() {
  const states = []
  for (const [k, config] of Object.entries(plans)) {
    if (!existsSync(resolve(root, k + '.json'))) {
      console.log(k, 'pending first checkpoint')
      continue
    }
    const s = read(k)
    assert.deepEqual(s.config, config)
    const total = config[0] + config[1]
    let label = s.done === total ? 'complete' : 'paused'
    if (s.done < total)
      try {
        process.kill(Number(readFileSync(resolve(root, k + '.pid'))), 0)
        label = 'running'
      } catch (e) {
        if (e.code === 'EPERM') label = 'PID unverified'
        else if (!['ESRCH', 'ENOENT'].includes(e.code)) throw e
      }
    console.log(k, s.done + '/' + total, ((100 * s.done) / total).toFixed(2) + '%', label)
    if (shards.includes(k)) states.push(s)
    else if (k !== 'fit' && s.done === total) console.log(screen(k, merge([s])))
  }
  if (states.length) {
    const r = merge(states)
    if (r.all.delta.n === 6912) console.log(screen('fresh', r))
    for (const group of ['all', 'mirror', 'mixed', 'stress', 'NoisyHard', 'Hard'])
      if (r[group]) console.log(group, r[group].delta, 'live bias', r[group].bias.mean)
  }
}
async function main(k) {
  if (k === 'status') return status()
  assert(Object.hasOwn(plans, k))
  let study
  if (k === 'fit') study = train(root)
  else if (k === 'points') study = points
  else if (k === 'must') {
    const state = read('context')
    assert.deepEqual(state.config, plans.context)
    assert.equal(state.done, 48000)
    const studyContext = (await import('./role-context.js')).contextStudy()
    study = { seats: studyContext.seats, step: (_, ...args) => studyContext.step(state.net, ...args) }
  } else if (k === 'context') study = (await import('./role-context.js')).contextStudy()
  else {
    const fit = read('fit')
    assert.deepEqual(fit.config, plans.fit)
    assert.equal(fit.done, 4 * count)
    study = forecastStudy(fit.net, shards.indexOf(k) * 1152)
  }
  await run(k, root, plans[k], Infinity, study)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv[2])
