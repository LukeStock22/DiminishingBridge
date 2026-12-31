import { parentPort, workerData } from 'node:worker_threads'
import { Game } from './game.js'
import { cardSearch, hardSearch, liveDecision, seeded } from './public/model.js'
import { laterSizes } from './public/rules.js'
import { withoutTrump } from './secret-trump.js'

// Future deals are independent of the hands currently at this table.
let pool = [],
  key,
  scheduled = false
const limit = workerData?.limit || Infinity
const queue = []
const god = workerData?.god ?? false
let futureRandom = seeded(4928347)

// Searches waiting together share the time left, so several CPUs still answer
// within about one limit. `at` is when the server asked.
parentPort.on('message', (job) => {
  queue.push(job)
  if (!scheduled) setImmediate(next)
  scheduled = true
})
function next() {
  const { id, view, strategy = 'Hard', objective = 'win', at = Date.now() } = queue.shift()
  const levels = view.calls.map(() => null)
  const start = Date.now()
  const until = start + Math.max(0, at + limit - start) / (queue.length + 1)
  try {
    const rounds = laterSizes(view).join() + '-' + levels.length
    if (key !== rounds) {
      key = rounds
      pool = []
      futureRandom = seeded(4928347)
    }
    let trials = 0, target = 0
    const action = withoutTrump(view, (view, left) => {
      const end = Date.now() + (until - Date.now()) / left
      const result = god
        ? liveDecision(view, { objective, futures: pool, futureRandom, until: end })
        : cardSearch(view, strategy, { futures: pool, until: end })
      trials += result.trials
      target += result.target
      return result.action
    })
    parentPort.postMessage({ id, value: action, search: { trials, target, ms: Date.now() - start, waited: start - at,
      limit: Number.isFinite(limit) ? limit : 0 } })
  } catch (error) {
    parentPort.postMessage({ id, error: error.message })
  }
  scheduled = queue.length > 0
  if (scheduled) setImmediate(next)
}

// The first search after a restart runs several times slower, because the code has not been
// optimized yet. Practice in short turns, and stop as soon as a real search arrives.
const practice = [new Game(4), new Game(4)]
practice[1].calls.forEach((_, seat) => practice[1].call(seat, 3))
let turns = workerData?.practice ?? 40
function warmUp() {
  if (!turns-- || scheduled) return
  const game = practice[turns % 2]
  hardSearch(game.view(game.turn ?? 0), [null, null, null, null], { until: Date.now() + 50, focus: true })
  setTimeout(warmUp, 100)
}
if (!god && limit < Infinity) setTimeout(warmUp, 500)
