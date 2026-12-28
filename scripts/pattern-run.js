import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync, existsSync } from 'node:fs'
import { run } from './observed-run.js'
import { context, residual, headsUp } from './patterns.js'
const seats = (i) => 2 + (i % 9)
export const studies = {
  residual: { config: [36072, 9072, 20, 71100000], seats, step: residual },
  context: { config: [72000, 18000, 100, 73100000], seats, step: context },
  transfer: {
    config: [0, 9000, 100, 81100000],
    seats,
    step: async (state, n, seed) => (await import('./pattern-transfer.js')).transfer(state, n, seed),
  },
  headsUp: { config: [0, 6000, 10, 75100000], seats: () => 2, step: headsUp },
  guided: {
    config: [0, 2400, 5, 77100000],
    seats: (i) => 3 + (i % 4),
    step: async (...args) => (await import('./pattern-guided.js')).guided(...args),
  },
  browser: {
    config: [0, 600, 1, 79100000],
    seats,
    step: async (...args) => (await import('./pattern-browser.js')).measure(...args),
  },
}
export function status(root) {
  for (const [task, { config }] of Object.entries(studies)) {
    const f = resolve(root, task)
    const state = existsSync(f + '.json') ? JSON.parse(readFileSync(f + '.json')) : null
    let running = false
    if (existsSync(f + '.pid'))
      try {
        process.kill(Number(readFileSync(f + '.pid')), 0)
        running = true
      } catch (e) {
        if (e.code !== 'ESRCH') throw e
      }
    const pending = task === 'transfer' && !existsSync(resolve(root, 'context-report.json'))
    console.log(
      task,
      state?.done ?? 0,
      '/',
      config[0] + config[1],
      existsSync(f + '-report.json')
        ? 'finished'
        : running
          ? 'running'
          : pending
            ? 'awaiting context'
            : 'paused',
    )
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.env.PATTERN_DIR || 'experiments/patterns-v1')
  const name = process.argv[2]
  if (name === 'status') status(root)
  else {
    const study = studies[name]
    if (!study) throw Error('Unknown study')
    try {
      if (name === 'transfer') {
        const { setTimeout: wait } = await import('node:timers/promises')
        const path = resolve(root, 'context-report.json')
        let frozen
        await run(name, root, study.config, Infinity, {
          ...study,
          async step(_, n, seed) {
            if (!frozen) {
              while (!existsSync(path)) {
                await wait(15000)
                if (!existsSync(path) && !existsSync(resolve(root, 'context.pid')))
                  throw Error('Resume context first')
              }
              const saved = JSON.parse(readFileSync(resolve(root, 'context.json')))
              if (saved.done !== 90000 || saved.task !== 'context' || !saved.net['reply-pattern-shared'])
                throw Error('Incomplete context training')
              frozen = saved.net
            }
            return study.step(frozen, n, seed)
          },
        })
      } else await run(name, root, study.config, Infinity, study)
    } finally {
      if (name === 'browser') await (await import('./pattern-browser.js')).close()
    }
  }
}
