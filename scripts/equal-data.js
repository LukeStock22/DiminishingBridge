import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
import { run } from './observed-run.js'
import { residual, context } from './patterns.js'
import { bids } from './observed-tasks.js'
import { value } from './observed-extra.js'

// Training counts below are per independent network. Each cycle contains all nine sizes.
export const plans = {
  residual: [36072, 18144, 20, 85100000],
  context: [72000, 36000, 100, 86100000],
  value: [90000, 36000, 100, 87100000],
  bids: [450000, 90000, 500, 89100000],
}
const steps = { residual, context, value, bids }
export function selected(i) {
  const cycle = Math.floor(i / 9)
  // Rotate the starting seat count every nine cycles to break correlations with game strata.
  return i % 9 === (cycle + Math.floor(cycle / 9)) % 9
}
export function study(name, per = plans[name][0]) {
  const execute = steps[name]
  return {
    seats: (i) => 2 + (i % 9),
    step(state, n, seed, rate, i, start) {
      const full = (state.full ??= {}),
        subset = (state.subset ??= {})
      const cycle = Math.floor(i / 9)
      const current = rate ? 0.012 * (1 - (0.9 * cycle) / per) : 0
      const a = execute(full, n, seed, current, i, start)
      if (rate && !selected(i)) return {}
      const b = execute(subset, n, seed, current, i, start)
      if (rate) return {}
      const shared = name === 'context' ? 'pattern' : 'shared'
      const metrics =
        name === 'bids'
          ? ['Hit', 'Points', 'Brier']
          : ['Brier', name === 'context' ? 'Loss' : 'LossDelta']
      const row = { strata: a.strata ?? [] }
      for (const key of metrics) {
        const one = b[shared + key],
          ind = a['separate' + key]
        row['equalShared' + key] = one
        row['specialist' + key] = ind
        row['vsEqual' + key] = ind - one
        row['vsPooled' + key] = ind - a[shared + key]
        row['vsSmaller' + key] = ind - b['separate' + key]
        row['headsVsEqual' + key] = a['heads' + key] - one
      }
      if (name === 'residual') {
        row.vsLive = a.separateDelta
        row.actorDelta = a.separateActorDelta
        row.activeLossDelta = a.separateLossDelta
      }
      return row
    },
  }
}
export function status(root) {
  for (const [name, [per, test]] of Object.entries(plans)) {
    const f = resolve(root, name)
    const done = existsSync(f + '.json') ? JSON.parse(readFileSync(f + '.json')).done : 0
    let running = false
    if (existsSync(f + '.pid'))
      try {
        process.kill(Number(readFileSync(f + '.pid')), 0)
        running = true
      } catch (e) {
        if (e.code !== 'ESRCH') throw e
      }
    console.log(
      name,
      done,
      '/',
      per * 9 + test,
      existsSync(f + '-report.json') ? 'finished' : running ? 'running' : 'paused',
    )
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.env.EQUAL_DIR || 'experiments/equal-v1'),
    name = process.argv[2]
  if (name === 'status') status(root)
  else {
    const [per, test, batch, start] = plans[name]
    await run(name, root, [per * 9, test, batch, start], Infinity, study(name))
  }
}
