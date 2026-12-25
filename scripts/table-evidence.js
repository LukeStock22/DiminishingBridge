import { style } from '../public/opponents.js'
import { features, predict } from '../public/game-value.js'

// Coarse public summaries. Scores and private CPU assignments are excluded.
export function bucket(profiles) {
  const history = profiles[0].rounds
  const bins = profiles.map((p) => style(p).strong)
  const range = Math.max(...bins) - Math.min(...bins)
  const hit = profiles.reduce((sum, p) => sum + p.exact, 0) / (profiles.length * (history || 1))
  return [
    profiles.length,
    Math.min(4, Math.floor(history / 2)),
    Math.floor(range * 5),
    Math.floor(hit * 4),
  ].join('/')
}
export function mixedChance(profiles, counts) {
  const [mixed, total] = counts[bucket(profiles)] ?? [0, 0]
  return (mixed + 10) / (total + 20)
}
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
export function displayShares(simulated, value, share) {
  if (!(share >= 0 && share <= 1)) throw Error('Invalid value share')
  return simulated.map((p, i) => p + share * (value[i] - p))
}
