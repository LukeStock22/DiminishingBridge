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

// Settings confirmed on 12,000 fresh games each at 3, 4, 6 and 8 players
// (research/cpu-program/round-4). `tolerance` is the exact-call chance a bid may
// give up; `slack` is how far a card may fall below the ordinary choice in
// heuristic score; `focus` skips deviations that only waste cards.
export const personalities = {
  Bold: {
    3: { tolerance: 0.03, slack: 5, focus: true }, 4: { tolerance: 0.05, slack: 6, focus: true },
    6: { tolerance: 0.1, slack: 8, focus: true }, 8: { tolerance: 0.1, slack: 8, focus: false },
  },
  Cautious: {
    3: { tolerance: 0.01, slack: 4, focus: true }, 4: { tolerance: 0.03, slack: 5, focus: true },
    6: { tolerance: 0.03, slack: 6, focus: true }, 8: { tolerance: 0.03, slack: 8, focus: true },
  },
}

// Untested sizes, including smaller playoff tables, use the nearest tested size below.
export function personalityFor(style, count) {
  const sizes = personalities[style]
  return sizes && { style, ...sizes[count >= 8 ? 8 : count >= 6 ? 6 : count >= 4 ? 4 : 3] }
}

export function cpuCall(hand, count, style = 'Medium') {
  return selectBid(bidOptions(hand, count), style, personalityFor(style, count)?.tolerance)
}
