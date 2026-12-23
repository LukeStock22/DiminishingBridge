import { estimateCall } from './strategy.js'
import { features, evaluate, width, candidate } from './features.js'
import trained from './weights.js'

// This network estimates E[(round points - call) / 10]. Restrict predictions
// to the support of the randomized calls seen in training.
export function learnedCall(hand, count, model = trained) {
  const base = features(hand, count, model.version)
  const guess = estimateCall(hand, count)
  const hidden = new Float64Array(width)
  let best = -Infinity,
    pick = guess
  for (let c = Math.max(0, guess - 3); c <= Math.min(hand.length, guess + 3); c++) {
    const predicted = c + 10 * evaluate(model.weights, candidate(base, c, guess), hidden)
    if (predicted > best) {
      best = predicted
      pick = c
    }
  }
  return pick
}
