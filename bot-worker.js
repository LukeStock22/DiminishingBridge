import { parentPort, workerData } from 'node:worker_threads'
import { hardSearch } from './public/model.js'

// Future deals are independent of the hands currently at this table.
let pool = [],
  key,
  scheduled = false
const limit = workerData?.limit || Infinity
const queue = []

// Searches waiting together share the time left, so several Hard CPUs still answer
// within about one limit. `at` is when the server asked.
parentPort.on('message', (job) => {
  queue.push(job)
  if (!scheduled) setImmediate(next)
  scheduled = true
})
function next() {
  const { id, view, at = Date.now() } = queue.shift()
  const levels = view.calls.map(() => null)
  const start = Date.now()
  const until = start + Math.max(0, at + limit - start) / (queue.length + 1)
  try {
    const size = view.size + '-' + levels.length
    if (key !== size) {
      key = size
      pool = []
    }
    const { action, trials, target } = hardSearch(view, levels, Math.random, undefined, pool, until)
    parentPort.postMessage({ id, value: action, search: { trials, target, ms: Date.now() - start, waited: start - at } })
  } catch (error) {
    parentPort.postMessage({ id, error: error.message })
  }
  scheduled = queue.length > 0
  if (scheduled) setImmediate(next)
}
