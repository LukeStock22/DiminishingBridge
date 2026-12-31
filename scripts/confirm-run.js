import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { run, report } from './observed-run.js'
import { oddsStudy } from './confirm-odds.js'

export const shards = Array.from({ length: 6 }, (_, i) => 'odds' + i)
export const plans = {
  ...Object.fromEntries(shards.map((k, i) => [k, [0, 960, 1, 131000000 + i * 960]])),
  heads: [64000, 24000, 20, 132000000],
  actions: [24000, 7200, 5, 133000000],
  calls: [36000, 18000, 5, 134000000],
}
const root = resolve(process.env.CONFIRM_DIR || 'experiments/confirm-v1')
const read = (p) => JSON.parse(readFileSync(p))
export function merge(states) {
  const total = {}
  for (const { stats } of states)
    for (const [key, group] of Object.entries(stats)) {
      const out = (total[key] ??= {})
      for (const [name, values] of Object.entries(group)) {
        const sums = (out[name] ??= [0, 0, 0])
        values.forEach((v, i) => (sums[i] += v))
      }
    }
  return report(total)
}
const calibration = (r, model) =>
  Array.from({ length: 10 }, (_, i) => Math.abs(r[model + 'Bin' + i].mean)).reduce((a, b) => a + b)
export function grade(r, metric, sign, total, guards, groups = []) {
  function score(group, key) {
    const x = group[key]
    assert(x.n > 1 && Number.isFinite(x.mean) && Number.isFinite(x.margin95) && x.margin95 >= 0)
    return { gain: sign * x.mean, margin: (2.6 * x.margin95) / 1.96 }
  }
  assert.equal(r[metric].n, total)
  const { gain, margin } = score(r, metric)
  const adverse = guards.filter((k) => score(r, k).gain < 0)
  const harm = groups.filter((g) => {
    const s = score(g, metric)
    return s.gain < -s.margin
  })
  return {
    gain,
    margin,
    adverse,
    regressions: harm.length,
    screenPassed: gain > margin && !adverse.length && !harm.length,
  }
}
// Interim futility decisions are final. Shared draws continue for the masked control.
const retired = {
  joint: 'Acting-seat bias, retired at 4,381 games',
  fixed: 'Six-player Brier regression, retired at 2,188 games',
}
export function decisions(name, r) {
  const every = (keys) => keys.map((k) => r[k])
  if (name === 'odds') {
    const groups = ['Medium', 'Learned', 'NoisyHard', 'Hard', 'mirror', 'mixed', 'varied', 'bid', 'play']
    return ['joint', 'fixed'].map((k) => {
      const six = k === 'fixed',
        row = six ? r[6] : r.all
      const screen = grade(
        row,
        k + 'Delta',
        -1,
        six ? 2880 : 5760,
        [k + 'LossDelta', k + 'ActorDelta'],
        every(six ? groups.map((g) => 'six-' + g) : [3, 4, 5, 6, ...groups]),
      )
      const baseECE = calibration(row, 'live'),
        modelECE = calibration(row, k)
      return {
        candidate: k,
        ...screen,
        baseECE,
        modelECE,
        statisticalScreen: screen.screenPassed && modelECE <= baseECE,
        retired: retired[k],
        screenPassed: false,
      }
    })
  }
  const n = plans[name][1]
  if (name === 'heads')
    return grade(
      r.all,
      'pointsDelta',
      1,
      n,
      ['winDelta', 'hitDelta'],
      every(['Medium', 'Learned', 'NoisyMedium', 'Easy']),
    )
  if (name === 'actions')
    return grade(
      r.all,
      'logDelta',
      -1,
      n,
      ['cardDelta', 'exactDelta', 'winnerDelta'],
      every([3, 4, 5, 6]),
    )
  if (name === 'calls')
    return grade(r.all, 'winDelta', 1, n, ['pointsDelta', 'marginDelta'], every([3, 4, 5, 6]))
  throw Error('Unknown study')
}
function active(task) {
  const file = resolve(root, task + '.pid')
  if (!existsSync(file)) return false
  try {
    process.kill(Number(readFileSync(file)), 0)
    return true
  } catch (e) {
    if (e.code === 'EPERM') return null
    if (e.code === 'ENOENT' || e.code === 'ESRCH') return false
    throw e
  }
}
function status() {
  const states = {}
  for (const [task, config] of Object.entries(plans)) {
    const file = resolve(root, task + '.json')
    if (!existsSync(file)) continue
    const s = read(file)
    assert.equal(s.task, task)
    assert.deepEqual(s.config, config)
    states[task] = s
  }
  for (const label of ['odds', 'heads', 'actions', 'calls']) {
    const names = label === 'odds' ? shards : [label]
    const list = names.map((k) => states[k]).filter(Boolean)
    const total = names.reduce((sum, k) => sum + plans[k][0] + plans[k][1], 0)
    const done = list.reduce((sum, s) => sum + s.done, 0)
    const pending = names.filter((k) => (states[k]?.done ?? 0) < plans[k][0] + plans[k][1])
    const idle = pending.filter((k) => active(k) === false)
    const status =
      done === total
        ? 'complete'
        : idle.length
          ? 'check ' + idle.join(', ')
          : pending.some((k) => active(k) === null)
            ? 'worker PID unverified'
            : 'running'
    console.log(label, done + '/' + total, ((100 * done) / total).toFixed(2) + '%', status)
    if (label !== 'odds') {
      const [train, test] = plans[label]
      console.log(
        '  training',
        Math.min(train, done) + '/' + train,
        'held out',
        Math.max(0, done - train) + '/' + test,
      )
    }
    if (label === 'odds') {
      const masked = list.reduce((sum, s) => sum + (s.stats.all?.maskedDelta?.[0] ?? 0), 0)
      console.log('  hidden flag', masked + '/5616', ((100 * masked) / 5616).toFixed(2) + '%')
      for (const [name, reason] of Object.entries(retired)) console.log(' ', name, reason)
      const six = list.reduce((sum, s) => sum + (s.stats[6]?.live[0] ?? 0), 0)
      console.log('  six-seat subset', six + '/2880', ((100 * six) / 2880).toFixed(2) + '%')
    }
    if (done !== total) continue
    const results = merge(list),
      summary = decisions(label, results)
    console.log(summary)
    const file = resolve(root, label + '-review.json')
    const tmp = file + '.' + process.pid + '.tmp'
    writeFileSync(tmp, JSON.stringify({ label, summary, results }, null, 2) + '\n', { flush: true })
    renameSync(tmp, file)
  }
}
async function main(task) {
  if (task === 'status') return status()
  assert(Object.hasOwn(plans, task))
  const study = shards.includes(task)
    ? oddsStudy(shards.indexOf(task), 100000, root)
    : (await import('./confirm-training.js')).training(task)
  await run(task, root, plans[task], Infinity, study)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv[2])
