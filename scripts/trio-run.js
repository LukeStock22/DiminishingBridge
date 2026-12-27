import { availableParallelism } from 'node:os'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { config, load, save, root } from './trio.js'
import { appendFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const [stage, slot] = process.argv.slice(2)
assert(['calibration', 'screen', 'confirmation'].includes(stage))
const n = stage === 'calibration' ? config.calibration : config.screen
const workers = Number(process.env.TRIO_WORKERS || Math.min(8, availableParallelism()))
assert(Number.isInteger(workers) && workers > 0 && workers <= 16)
mkdirSync(root, { recursive: true })
if (slot === undefined) {
  const log = (message) => {
    const line = new Date().toISOString() + ' ' + stage + ' ' + message
    console.log(line)
    appendFileSync(root + '/run.log', line + '\n')
  }
  const queue = []
  for (let i = 0; i < n; i++) {
    if (stage === 'confirmation') {
      const screen = load('screen', i)
      assert(screen, 'Screen incomplete')
      if (!screen.disagree) continue
    }
    if (!load(stage, i)?.complete) queue.push(i)
  }
  log(queue.length + ' pending, ' + workers + ' workers')
  let done = 0
  await Promise.all(
    Array.from(
      { length: Math.min(workers, queue.length) },
      (_, k) =>
        new Promise((resolve, reject) => {
          const child = fork(fileURLToPath(import.meta.url), [stage, String(k)])
          let busy
          child.on('message', (message) => {
            if (message === 'saved') {
              done++
              if (done % 100 === 0 || stage === 'confirmation') log(done + ' saved, last ' + busy)
            }
            if (!queue.length) {
              child.disconnect()
              return
            }
            busy = queue.shift()
            child.send(busy)
          })
          child.on('error', reject)
          child.on('exit', (code, signal) =>
            code === 0
              ? resolve()
              : reject(Error('worker ' + k + ' position ' + busy + ' stopped ' + (signal || code))),
          )
        }),
    ),
  )
  log('complete')
} else {
  const work =
    stage === 'calibration'
      ? (await import('./trio-calibration.js')).evaluate
      : (await import('./trio-decisions.js')).evaluate
  process.on('message', (i) => {
    if (!load(stage, i)?.complete) save(stage, i, { ...work(i, stage), complete: true })
    process.send('saved')
  })
  process.send('ready')
}
