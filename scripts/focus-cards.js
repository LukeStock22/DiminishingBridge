import { suit, rank, winner, beats, legal } from '../public/rules.js'
import { neuralPlay } from '../public/card-policy.js'
import champion from '../public/play-weights.js'

// First card is the incumbent's choice. With two remaining the other card is
// the entire next hand. No actual reply, opponent cards or future deal is read.
export function focus(hand, pile, { seat, calls, won, info }, scores, size, a, b) {
  const current = pile.length ? winner(pile) : null
  const n = calls.length
  const needs = calls.map((c, i) => c - won[i])
  const need = needs[seat]
  const rivals = scores.filter((_, i) => i !== seat)
  const gap = scores[seat] - Math.max(...rivals)
  const unseen = [0, 0, 0, 0]
  for (let c = 0; c < 52; c++) if (!info.seen[c] && !hand.includes(c)) unseen[suit(c)]++
  const live = hand.length * (n - 1) - pile.length
  const unknown = unseen.reduce((x, y) => x + y)
  function features(card) {
    const s = suit(card)
    let higher = 0,
      voids = 0,
      trump = 0
    for (let c = card + 1; c < 13 * (s + 1); c++) if (!info.seen[c] && !hand.includes(c)) higher++
    for (let i = 0; i < n; i++)
      if (i !== seat && info.voids[i] & (1 << s)) {
        voids++
        if (!(info.voids[i] & 8)) trump++
      }
    const takes = !current || beats(card, current.card)
    const risks = higher + (s === 3 ? 0 : unseen[3])
    return [
      +takes,
      Number(s === 3),
      rank(card),
      higher,
      unseen[s] - higher,
      voids,
      trump,
      Math.round((32 * higher * live) / unknown),
      Math.round((32 * risks * live) / unknown),
      info.led[s],
      unseen[s],
    ]
  }
  const x = features(a),
    y = features(b)
  const top = current?.seat
  return [
    size,
    n,
    pile.length,
    need + 26,
    +!!current,
    Number(suit(a) === suit(b)),
    unseen[3],
    Math.round((live / unknown) * 32),
    current ? needs[top] + 26 : 0,
    current ? Number(suit(current.card) === 3) : 0,
    Math.max(0, Math.min(100, gap + 50)),
    current ? Math.max(0, Math.min(100, scores[top] - scores[seat] + 50)) : 0,
    needs.filter((v) => v === 0).length,
    needs.filter((v) => v === 1).length,
    needs.filter((v) => v === 2).length,
    Number(x[0] !== y[0]),
    ...x,
    ...y,
  ]
}

export function predict(trees, x) {
  let score = 0
  for (let node of trees) {
    while (Array.isArray(node)) node = x[node[0]] <= node[1] ? node[2] : node[3]
    score += node
  }
  return score
}
export function challenger(trees, threshold = 0.01) {
  return (hand, pile, ctx, scores, size) => {
    const a = neuralPlay(hand, pile, ctx, champion)
    if (hand.length !== 2 || legal(hand, pile).length !== 2) return a
    const b = hand.find((c) => c !== a)
    return predict(trees, focus(hand, pile, ctx, scores, size, a, b)) > threshold ? b : a
  }
}
