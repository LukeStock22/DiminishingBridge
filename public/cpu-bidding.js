import { features, candidate } from './features.js'
import { estimateCall } from './strategy.js'
import trained from './cpu-bid-weights.js'

// A separate model for actual CPU bids; rollout policies and Easy keep their original formula.
export function bidOptions(hand, count, model = trained) {
  const base = features(hand, count, 2), guess = estimateCall(hand, count)
  const { weights, width } = model, inputs = base.length + 5, offset = inputs * width
  const rows = []
  for (let call = Math.max(0, guess - 3); call <= Math.min(hand.length, guess + 3); call++) {
    const x = candidate(base, call, guess)
    let exact = weights[offset + 2 * width], tricks = weights[offset + 2 * width + 1]
    for (let i = 0; i < width; i++) {
      let a = 0
      for (let j = 0; j < inputs; j++) a += weights[i * inputs + j] * x[j]
      const h = Math.tanh(a)
      exact += h * weights[offset + i]
      tricks += h * weights[offset + width + i]
    }
    exact = 1 / (1 + Math.exp(-exact))
    tricks = Math.max(0, Math.min(hand.length, tricks * 5))
    rows.push({ call, exact, tricks, score: 10 * exact + tricks })
  }
  return rows
}

export function selectBid(rows, style = 'Medium', tolerance = 0.05) {
  if (style === 'Medium') return [...rows].sort((a, b) => b.score - a.score || b.exact - a.exact || a.call - b.call)[0].call
  const best = Math.max(...rows.map((r) => r.exact))
  const choices = rows.filter((r) => r.exact >= best - tolerance)
  return (style === 'Bold' ? Math.max : Math.min)(...choices.map((r) => r.call))
}

// How much of the best exact-call chance each style gives up for a higher or lower bid.
// Stronger card play (`cardSims` in model.js) makes up for it. Measured at these table sizes;
// others, including smaller playoff tables, use the nearest size below.
export const tolerances = {
  Bold: { 3: 0.08, 4: 0.12, 6: 0.2, 8: 0.4 },
  Cautious: { 3: 0.1, 4: 0.1, 6: 0.1, 8: 0.1 },
}
const sizeFor = (count) => (count >= 8 ? 8 : count >= 6 ? 6 : count >= 4 ? 4 : 3)
export const toleranceFor = (style, count) => tolerances[style]?.[sizeFor(count)]

// Hard bids like Medium.
export function cpuCall(hand, count, style = 'Medium') {
  return selectBid(bidOptions(hand, count), style in tolerances ? style : 'Medium', toleranceFor(style, count))
}
