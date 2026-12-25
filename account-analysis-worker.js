import { parentPort, workerData } from 'node:worker_threads'
import { reviewer } from './public/review.js'

const analyze = reviewer()
const groups = { call: { count: 0, loss: 0 }, play: { count: 0, loss: 0 } }
for (const move of workerData.history) {
  if (move.before.active[move.before.me] !== workerData.seat) continue
  const grade = analyze(move)
  if (grade.grade === 'Forced') continue
  const group = groups[move.before.phase]
  if (!group) continue
  group.count++
  group.loss += grade.gap
}
parentPort.postMessage(groups)
