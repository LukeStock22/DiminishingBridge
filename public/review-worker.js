import { reviewer } from './review.js'
self.onmessage = ({ data: { items } }) => {
  const analyze = reviewer()
  for (const { index, move } of items) self.postMessage({ index, ...analyze(move) })
}
