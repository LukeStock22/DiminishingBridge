import { parentPort } from 'node:worker_threads'
import { hardDecision } from './public/model.js'

// Future deals are independent of the hands currently at this table.
let pool = [],
  key
parentPort.on('message', ({ id, view, levels }) => {
  try {
    const next = JSON.stringify([
      view.size,
      levels,
      view.profiles?.map((p, i) => (levels[i] ? null : p)),
    ])
    if (key !== next) {
      key = next
      pool = []
    }
    parentPort.postMessage({ id, value: hardDecision(view, levels, Math.random, undefined, pool) })
  } catch (error) {
    parentPort.postMessage({ id, error: error.message })
  }
})
