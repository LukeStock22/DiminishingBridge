import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { plans } from './next-studies.js'

// Six primary contrasts. The other bid objectives are diagnostics.
const criteria = {
  habits: [['fullExactDelta', 'fullDelta', 'fullLossDelta', 'fullActorDelta']],
  strategic: [['winWinDelta', 'winPointsDelta', 'winMarginDelta']],
  forecasts: ['tuned', 'three', 'joint'].map((k) => [k + 'Delta', k + 'LossDelta', k + 'ActorDelta']),
  six: [['fixedDelta', 'fixedLossDelta', 'fixedActorDelta']],
}
export function review({ task, config, results }) {
  assert(Object.hasOwn(criteria, task))
  assert.deepEqual(config, plans[task])
  const seats = task === 'six' ? [6] : task === 'forecasts' ? [3, 4, 5, 6] : [2, 3, 4, 5, 6, 7, 8, 9, 10]
  const sign = task === 'strategic' ? 1 : -1
  function check(group, key) {
    const { n, mean, margin95 } = results[group][key]
    assert(n === config[1] / (group === 'all' ? 1 : seats.length))
    assert(Number.isFinite(mean) && Number.isFinite(margin95) && margin95 >= 0)
    return { gain: mean * sign, margin: (2.65 * margin95) / 1.96 }
  }
  return criteria[task].map(([metric, ...guards]) => {
    const { gain, margin } = check('all', metric)
    const regressions = seats.filter((seat) => {
      const x = check(seat, metric)
      return x.gain < -x.margin
    })
    const adverse = guards.filter((k) => check('all', k).gain < 0)
    return {
      metric,
      gain,
      margin,
      regressions,
      adverse,
      passed: gain > margin && !adverse.length && !regressions.length,
    }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const task in plans) {
    const file = resolve(process.env.NEXT_DIR || 'experiments/next-v1', task + '-report.json')
    if (!existsSync(file)) {
      console.log(task, 'pending')
      continue
    }
    const report = JSON.parse(readFileSync(file))
    assert.equal(report.task, task)
    console.log(task, review(report))
  }
}
