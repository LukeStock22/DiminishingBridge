import { reviewer } from './review.js'
import { teamBidReaction } from './team-bid.js'
const analyze = reviewer()
self.onmessage = ({ data: { items } }) => {
  for (const { index, move } of items)
    self.postMessage({ index, ...(move.before.team ? { reaction: teamBidReaction(move) } : analyze(move)) })
  self.postMessage({ done: true })
}
