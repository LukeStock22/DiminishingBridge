// One coefficient per table keeps each seat's probability nonnegative and the total at one.
export const inputNames = [
  'Starting weight',
  'Sampling noise',
  'Evidence of mixed strategies',
  'Fraction of rounds remaining',
  'Player count',
  'Bidding',
  'Forecast disagreement',
  'Current favorite',
  'Noise × mixed evidence',
]
export function signals({ equity, second, bid, p, size, later = size - 1, total = Math.floor(52 / equity.length), trials }) {
  const n = equity.length
  const noise = Math.sqrt(32 / trials)
  const spread = 2 * p - 1
  const disagreement = equity.reduce((s, v, i) => s + Math.abs(v - second[i]), 0) / 2
  const x = [
    1,
    noise,
    spread,
    later / (total - 1),
    (n - 4.5) / 1.5,
    Number(bid),
    Math.min(1, 4 * disagreement),
    Math.max(...equity),
    noise * spread,
  ]
  if (!x.every(Number.isFinite) || trials <= 0 || second.length !== n)
    throw Error('Invalid forecast inputs')
  return x
}
export function share(row, weights) {
  const x = signals(row)
  if (weights.length !== x.length || !weights.every(Number.isFinite)) throw Error('Invalid mixing model')
  return Math.min(
    1,
    Math.max(
      0,
      x.reduce((s, v, i) => s + v * weights[i], 0),
    ),
  )
}
