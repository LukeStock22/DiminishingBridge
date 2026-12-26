import { style } from './opponents.js'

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
export function displayShares(simulated, value, share) {
  if (!(share >= 0 && share <= 1)) throw Error('Invalid value share')
  return simulated.map((p, i) => p + share * (value[i] - p))
}
