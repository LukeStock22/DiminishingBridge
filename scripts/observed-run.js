import { sample, bids, groups, hidden } from './observed-tasks.js'
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, unlinkSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

export const plan = {
  groups: [0, 9000, 20, 53100000],
  bids: [450000, 90000, 500, 55100000],
  hidden: [90000, 18000, 100, 57100000],
  behavior: [90000, 18000, 100, 59100000],
  value: [90000, 18000, 100, 61100000],
  deep: [0, 1600, 1, 67100000],
  blend: [0, 4800, 10, 65100000],
  strategy: [0, 1200, 1, 63100000],
}
function add(stats, key, row) {
  const s = (stats[key] ??= {})
  for (const [metric, x] of Object.entries(row)) {
    assert(Number.isFinite(x), metric)
    const a = (s[metric] ??= [0, 0, 0])
    a[0]++
    a[1] += x
    a[2] += x * x
  }
}
export function report(stats) {
  return Object.fromEntries(
    Object.entries(stats).map(([key, s]) => [
      key,
      Object.fromEntries(
        Object.entries(s).map(([metric, [n, sum, sq]]) => {
          const mean = sum / n
          return [
            metric,
            {
              n,
              mean,
              margin95: n < 2 ? null : 1.96 * Math.sqrt(Math.max(0, sq - sum * mean) / (n * (n - 1))),
            },
          ]
        }),
      ),
    ]),
  )
}
function save(path, obj) {
  const tmp = path + '.' + process.pid + '.tmp'
  writeFileSync(tmp, JSON.stringify(obj), { flush: true })
  renameSync(tmp, path)
}
export function qualifies(r) {
  assert.equal(r.task, 'blend')
  assert.deepEqual(r.config, plan.blend)
  const { brierDelta, lossDelta, actorDelta } = r.results.all
  for (const metric of [brierDelta, lossDelta, actorDelta]) {
    assert.equal(metric.n, plan.blend[1])
    assert(Number.isFinite(metric.mean) && Number.isFinite(metric.margin95) && metric.margin95 >= 0)
  }
  return brierDelta.mean + brierDelta.margin95 < 0 && lossDelta.mean <= 0 && actorDelta.mean <= 0
}
export async function run(task, root, config = plan[task], stop = Infinity, study) {
  const [train, test, batch, start] = config
  const total = train + test
  mkdirSync(root, { recursive: true })
  const file = resolve(root, task),
    lock = file + '.pid'
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, 'utf8'))
    try {
      process.kill(pid, 0)
      throw Error(task + ' active PID ' + pid)
    } catch (e) {
      if (e.code !== 'ESRCH') throw e
    }
    unlinkSync(lock)
  }
  writeFileSync(lock, String(process.pid), { flag: 'wx' })
  try {
    const forecast = task === 'blend' || task === 'deep'
    if (task === 'deep') {
      const report = resolve(root, 'blend-report.json')
      const { setTimeout: pause } = await import('node:timers/promises')
      while (!existsSync(report)) {
        await pause(10000)
        if (!existsSync(report) && !existsSync(resolve(root, 'blend.pid')))
          throw Error('Resume the blend study first')
      }
      if (!qualifies(JSON.parse(readFileSync(report)))) {
        console.log('Screen failed. No high-budget run.')
        return
      }
    }
    const path = file + '.json'
    const state = existsSync(path)
      ? JSON.parse(readFileSync(path))
      : { task, config, done: 0, net: {}, stats: {} }
    assert.equal(task, state.task)
    assert.deepEqual(state.config, config)
    const extra = forecast
      ? await import('./observed-blend.js')
      : ['value', 'behavior', 'strategy'].includes(task)
        ? await import('./observed-extra.js')
        : null
    for (let i = state.done; i < Math.min(stop, total); i++) {
      const n = study ? study.seats(i) : task === 'strategy' || forecast ? 3 + (i % 4) : 2 + (i % 9)
      const seed = Math.imul(start + i, 159733) + 735193
      const rate = i < train ? 0.012 * (1 - (0.9 * i) / train) : 0
      const result = study
        ? await study.step(state.net, n, seed, rate, i, start)
        : task === 'groups'
          ? groups(sample(n, seed, true), seed)
          : task === 'bids'
            ? bids(state.net, n, seed, rate)
            : task === 'hidden'
              ? hidden(state.net, sample(n, seed), seed, rate)
              : extra[task](state.net, n, seed, rate, i, start)
      if (!rate) {
        const { strata = [], ...metrics } = result
        for (const label of strata) add(state.stats, label, metrics)
        add(state.stats, 'all', metrics)
        add(state.stats, n, metrics)
        if (forecast) {
          add(state.stats, Math.floor(i / 20) % 2 ? 'bid' : 'play', result)
          add(state.stats, Math.floor(i / 40) % 2 ? 'medium' : 'mixed', result)
        }
      }
      state.done = i + 1
      if (
        state.done % batch === 0 ||
        state.done === train ||
        state.done === total ||
        state.done === stop
      ) {
        save(path, state)
        if (state.done % (batch * 10) === 0 || state.done === total)
          console.log(new Date().toISOString(), task, state.done, total)
      }
    }
    if (state.done === total) save(file + '-report.json', { task, config, results: report(state.stats) })
    return state
  } finally {
    unlinkSync(lock)
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.env.OBSERVED_DIR || 'experiments/observed-v1')
  for (const task of process.argv.slice(2)) await run(task, root)
}
