import { mixedChance } from '../public/table-evidence.js'
export { bucket, mixedChance, displayShares } from '../public/table-evidence.js'
import { features, predict } from '../public/game-value.js'

export function candidates(scores, profiles, left, models) {
  const xs = features(scores, profiles, left)
  const first = predict(xs, models.first.weights)
  const second = predict(xs, models.second.weights)
  for (const x of xs) x.fill(0, 6, 11)
  const blind = predict(xs, models.blind.weights)
  const p = mixedChance(profiles, models.counts)
  const gated = blind.map((v, i) => v + (second[i] - v) * p)
  return { first, second, blind, gated }
}

// Fit a single mixing coefficient using a separate set of finished games.
export function fitShare(rows) {
  let numerator = 0,
    denominator = 0
  for (const { equity, second, winningSeat } of rows)
    equity.forEach((v, i) => {
      const d = second[i] - v
      numerator += d * (Number(i === winningSeat) - v)
      denominator += d * d
    })
  return denominator ? Math.max(0, Math.min(1, numerator / denominator)) : 0
}

// Fixed before the 4,800-game confirmation, using the 2,400 calibration games.
export const validationShare = 0.740524369605771
