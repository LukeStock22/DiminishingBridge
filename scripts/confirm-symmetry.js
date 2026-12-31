import { pathToFileURL } from 'node:url'
import { corrected } from './confirm-odds.js'
import { signals, share } from '../public/dynamic-share.js'
import weights from '../public/dynamic-weights.js'
import { residualInputs } from './patterns.js'

// Synthetic sensitivity check. All seats have identical evidence and scores.
export function symmetric(n, trials, me = 0) {
  const base = Array(n).fill(1 / n),
    size = 6
  const input = { equity: base, second: base, bid: true, p: 0.5, size, trials }
  const x = signals(input),
    v = { scores: Array(n).fill(20), size, phase: 'call', played: [], me }
  const row = {
    equity: base,
    hits: Array(n).fill(0.6),
    forecast: { equity: base, alpha: share(input, weights) },
  }
  const xs = residualInputs(v, row, trials, trials).map((r) => [
    ...r,
    1 / n,
    1 / n,
    0,
    ...x.slice(2, 4),
    ...x.slice(6, 8),
    0,
  ])
  return { n, trials, me, base, xs, joint: corrected(xs, base), masked: corrected(xs, base, true) }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const n of [3, 4, 5, 6])
    for (const trials of [384, 100000]) {
      const { base, joint, masked } = symmetric(n, trials)
      console.log(n, trials, base[0], joint[0], masked[0])
    }
}
