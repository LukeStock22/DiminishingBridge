// Offline value experiment. Share weights across seats to avoid learning seat IDs.
import { style } from './opponents.js'
export const width = 16
export const names = [
  'Starting value',
  'Players ÷ 5',
  'Rounds left ÷ 10',
  'Gap from the table average',
  'Gap from the best rival',
  'Fraction of rivals ahead',
  'Past calls hit',
  'Past calls too high versus too low',
  'Similarity to learned bidding',
  'Spade use when void',
  'Taking the lead while on target',
  'Observed rounds ÷ 10',
]
export const inputs = names.length
const scale = (d, left) => Math.max(-4, Math.min(4, d / (6 * Math.sqrt(left))))

export function features(scores, profiles, left) {
  if (left < 1 || scores.length !== profiles.length) throw Error('Expected a nonterminal round boundary')
  const mean = scores.reduce((a, b) => a + b) / scores.length
  return scores.map((s, i) => {
    const p = profiles[i],
      tendencies = style(p)
    const others = scores.filter((_, j) => i !== j)
    return [
      1,
      scores.length / 5,
      left / 10,
      scale(s - mean, left),
      scale(s - Math.max(...others), left),
      others.filter((x) => x > s).length / others.length,
      (p.exact + 2) / (p.rounds + 4),
      tendencies.shift,
      tendencies.strong,
      tendencies.ruff,
      tendencies.push,
      p.rounds / 10,
    ]
  })
}

export function predict(xs, w, cache) {
  const width = w.length / (inputs + 1)
  if (!Number.isInteger(width) || width <= 0) throw Error('Invalid value weights')
  const logits = xs.map((x) => {
    const hidden = new Float64Array(width)
    cache?.push(hidden)
    let y = 0
    for (let i = 0; i < width; i++) {
      let a = 0
      for (let j = 0; j < inputs; j++) a += x[j] * w[i * inputs + j]
      hidden[i] = Math.tanh(a)
      y += hidden[i] * w[width * inputs + i]
    }
    return y
  })
  const max = Math.max(...logits)
  const mass = logits.map((l) => Math.exp(l - max))
  const sum = mass.reduce((a, b) => a + b)
  return mass.map((v) => v / sum)
}

export function equity(scores, profiles, left, w) {
  if (left > 0) return predict(features(scores, profiles, left), w)
  const best = Math.max(...scores),
    n = scores.filter((s) => s === best).length
  return scores.map((s) => (s === best ? 1 / n : 0))
}
