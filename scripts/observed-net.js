import { seeded } from '../public/model.js'

// Serializable online SGD. A head maps shared hidden activations to one logit.
// Each alternative has its own features but uses the same scoring function.
export function network(state, key, n, mode, d) {
  const id = key + '-' + mode + (mode === 'separate' ? '-' + n : '')
  const random = seeded(19453 + d)
  const width = 24
  const model = (state[id] ??= {
    w: Array.from({ length: width * d }, () => ((random() - 0.5) * 2) / Math.sqrt(d)),
    heads: {},
  })
  const { w, heads } = model
  const out = (heads[mode === 'heads' ? n : 0] ??= Array(width).fill(0))
  return (xs, offsets, rate = 0, target = 0) => {
    const hidden = xs.map((x) => {
      if (x.length !== d) throw Error('Input dimension')
      const h = new Float64Array(width)
      for (let j = 0; j < width; j++) {
        let a = 0
        for (let k = 0; k < d; k++) a += x[k] * w[j * d + k]
        h[j] = Math.tanh(a)
      }
      return h
    })
    const logits = hidden.map((h, i) => h.reduce((s, a, j) => s + a * out[j], offsets[i]))
    const peak = Math.max(...logits)
    const mass = logits.map((x) => Math.exp(x - peak)),
      sum = mass.reduce((a, b) => a + b)
    const p = mass.map((x) => x / sum)
    if (rate)
      for (let j = 0; j < width; j++) {
        let delta = 0
        for (let i = 0; i < xs.length; i++) {
          const a = hidden[i][j],
            g = rate * (Number(i === target) - p[i])
          delta += g * a
          const scale = g * out[j] * (1 - a * a)
          for (let k = 0; k < d; k++) w[j * d + k] += scale * xs[i][k]
        }
        out[j] += delta
      }
    return p
  }
}
export const modes = ['shared', 'heads', 'separate']
export const best = (xs) => xs.indexOf(Math.max(...xs))
export const brier = (p, y) => p.reduce((s, x, i) => s + (x - Number(i === y)) ** 2, 0)
export const loss = (p, y) => -Math.log(Math.max(1e-12, p[y]))
