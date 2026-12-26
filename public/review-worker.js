import { reviewer } from './review.js'
const analyze = reviewer()
self.onmessage = ({ data: { items } }) => {
  for (const { index, move } of items) self.postMessage({ index, ...analyze(move) })
  self.postMessage({ done: true })
}
