import { bidAnalysis } from './daily-worker.js'

export function analyzeOpportunity({ index, count, size, hand }, trials) {
  const { rates, scores } = bidAnalysis({ count, size, hand, seed: 858193 }, trials)
  const exact = Math.max(...rates)
  const points = Math.max(...scores)
  return {
    index,
    exact,
    points,
    exactBids: rates.flatMap((value, bid) => value === exact ? [bid] : []),
    pointBids: scores.flatMap((value, bid) => Math.abs(value - points) < 1e-10 ? [bid] : []),
  }
}

if (typeof self !== 'undefined')
  self.onmessage = ({ data: { hands, count } }) => {
    for (const hand of hands) self.postMessage(analyzeOpportunity(hand, count))
  }
