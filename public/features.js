import { rank, suit } from './rules.js'

// Features are invariant under hand order and permutations of the three plain suits.
export function features(hand, count, version = 1) {
  const len = [0, 0, 0, 0],
    mask = [0, 0, 0, 0]
  let high = 0,
    low = 0,
    honors = 0,
    control = 0
  for (const c of hand) {
    const s = suit(c),
      r = rank(c)
    len[s]++
    mask[s] |= 1 << r
    if (s === 3) {
      control += (r - 2) / 12
      if (r > 11) honors++
    } else {
      high += Math.max(0, r - 10)
      if (r <= 5) low++
    }
  }
  let aces = 0,
    kings = 0,
    runs = 0,
    short = 0,
    long = 0,
    protectedKings = 0
  for (let s = 0; s < 3; s++) {
    if (mask[s] & 16384) aces++
    if (mask[s] & 8192) {
      kings++
      if (len[s] > 1) protectedKings++
    }
    if ((mask[s] & 24576) === 24576) runs++
    if (len[s] <= 1) short++
    long = Math.max(long, len[s])
  }
  const base = [
    1,
    count / 5,
    hand.length / 10,
    (hand.length * count) / 52,
    hand.length / count / 5,
    len[3] / 4,
    control / 3,
    honors / 2,
    high / 10,
    low / 5,
    aces,
    kings,
    runs,
    short,
    long / 5,
    protectedKings,
    Number(!!(mask[3] & 16384)),
    Number(!!(mask[3] & 8192)),
    Number(hand.length === 1),
  ]
  if (version === 1) return base
  // Short-suit trump opportunities, established runs, exposed low and high cards.
  let voids = 0,
    singletons = 0,
    topRun = 0,
    vulnerable = 0,
    sideControl = 0,
    highShort = 0
  for (let s = 0; s < 4; s++) {
    let run = 0
    for (let r = 14; r >= 2 && mask[s] & (1 << r); r--) run++
    topRun += run
    if (s === 3) continue
    if (!len[s]) voids++
    if (len[s] === 1) singletons++
    if (len[s] <= 2 && mask[s] >= 4096) highShort++
    if (len[s] >= 4 && run > 0) vulnerable += run
    for (let r = 2; r <= 14; r++) if (mask[s] & (1 << r)) sideControl += (r - 2) / 12
  }
  return [
    ...base,
    voids,
    singletons,
    Math.min(len[3], voids + singletons),
    topRun / 2,
    vulnerable / 2,
    sideControl / 4,
    highShort,
    Number(!len[3]),
    Number(hand.length === 2),
    Number(hand.length * count === 52),
    len[3] / hand.length,
  ]
}
export const width = 16
export function evaluate(weights, x, hidden) {
  const width = hidden.length
  const offset = width * x.length
  let result = weights[offset + width]
  for (let i = 0; i < width; i++) {
    let a = 0
    for (let j = 0; j < x.length; j++) a += weights[i * x.length + j] * x[j]
    hidden[i] = Math.tanh(a)
    result += hidden[i] * weights[offset + i]
  }
  return result
}

export function candidate(base, call, estimate) {
  const d = call - estimate
  return [...base, call / 5, d / 3, Math.abs(d) / 3, Number(call === 0), Number(call === 1)]
}
