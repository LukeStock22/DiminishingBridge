import { parentPort, workerData } from 'node:worker_threads'
import { randomInt } from 'node:crypto'
import { deal } from './public/rules.js'
import { handCount, dailyTrials, handTime, lockBid, scoreBid } from './public/daily.js'
import { bidAnalysis } from './public/daily-worker.js'

// Independent draws keep a revealed hand from disclosing later deals.
export function rankedHands() {
  const counts = [3, 3, 4, 4, 5, 5, 6, 6, 7, 8]
  return Array.from({ length: handCount }, () => {
    const count = counts[randomInt(counts.length)]
    const size = randomInt(1, Math.floor(52 / count) + 1)
    const hand = deal(count, size, () => randomInt(2 ** 32) / 2 ** 32)[0].sort((a, b) => b - a)
    return { count, size, hand, seed: randomInt(2 ** 32) }
  })
}

export function beginDailyHand(state, now) {
  if (state.bids.length >= handCount) throw Error('Daily challenge complete.')
  if (!state.deadline) state.deadline = now + handTime
  return state.deadline
}

export function submitDailyBid(state, index, bid, now, hands) {
  if (index !== state.bids.length || now < state.deadline - handTime ||
    !lockBid(state, hands, bid, now))
    throw Error('That daily bid is unavailable.')
  return state.bids.at(-1)
}

// This runs on the server. Clients never supply the leaderboard score.
export function scoreDaily(hands, bids, count = dailyTrials) {
  if (bids.length !== hands.length) throw Error('Daily challenge is incomplete.')
  return scoreAnalysis(hands.map((hand) => bidAnalysis(hand, count)), bids, count)
}

export function scoreAnalysis(analysis, bids, count = dailyTrials) {
  const total = analysis.reduce((sum, result, i) => sum + scoreBid(result.rates, bids[i]).score, 0)
  const maximum = analysis.reduce((sum, result) => sum + Math.max(...result.scores), 0)
  const earned = analysis.reduce((sum, result, i) => sum + (bids[i] === null ? 0 : result.scores[bids[i]]), 0)
  return { total, maximum, earned, trials: count, analysis }
}

if (workerData?.dailyAnalysis) {
  const { dailyAnalysis: hands, gate, hold } = workerData
  let from = performance.now()
  // Until a player needs the scores, rest as long as each deal took and stay out of Hard's way.
  const yieldTime = () => {
    if (Atomics.load(gate, 0)) return
    Atomics.wait(gate, 0, 0, performance.now() - from)
    while (hold && Atomics.load(hold, 0) && !Atomics.load(gate, 0)) Atomics.wait(gate, 0, 0, 200)
    from = performance.now()
  }
  for (const hand of hands) parentPort.postMessage(bidAnalysis(hand, dailyTrials, yieldTime))
}
