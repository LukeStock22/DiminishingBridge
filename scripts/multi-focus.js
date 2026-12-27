import { focus, predict } from './focus-cards.js'
import { suit, legal } from '../public/rules.js'
import { neuralPlay, cardInputs } from '../public/card-policy.js'
import { evaluate } from '../public/features.js'
import champion from '../public/play-weights.js'

export function comparison(hand, pile, ctx, scores, size, a, b) {
  const x = focus(hand, pile, ctx, scores, size, a, b)
  const { calls, won, seat, info } = ctx
  const need = calls[seat] - won[seat]
  const left = hand.length
  const needs = calls.map((c, i) => c - won[i])
  const leaders = Math.max(...scores.filter((_, i) => i !== seat))
  const encode = cardInputs(hand, pile, ctx, champion.inputs)
  const hidden = new Float64Array(champion.width)
  const score = (c) => evaluate(champion.weights, encode(c), hidden)
  const fraction =
    (left * (calls.length - 1) - pile.length) /
    (52 - size * calls.length + left * (calls.length - 1) - pile.length)
  const strength = hand.map((c) => {
    let higher = 0
    for (let i = c + 1; i < 13 * (suit(c) + 1); i++) if (!info.seen[i] && !hand.includes(i)) higher++
    return (1 - fraction) ** higher
  })
  function saved(card, takes) {
    const rest = hand.filter((c) => c !== card)
    const potential = hand.reduce((total, c, i) => (c === card ? total : total + strength[i]), 0)
    const trumps = rest.filter((c) => suit(c) === 3)
    return [
      rest.filter((c) => suit(c) === suit(card)).length,
      trumps.length,
      new Set(rest.map(suit)).size,
      Math.round(32 * potential),
      Math.round(32 * trumps.reduce((s, c) => s + strength[hand.indexOf(c)], 0)),
      Math.round(32 * (potential + takes - Math.max(0, Math.min(left, need))) + (left > 5 ? 256 : 160)),
      Number(takes && need === 0),
      Number(!takes && need === left),
    ]
  }
  return [
    ...x,
    left,
    needs.reduce((s, v) => s + v, 0) - left + 52,
    needs.filter((v) => v < 0).length,
    needs.filter((v) => v >= left).length,
    needs.find((_, i) => i !== seat && scores[i] === leaders) + 26,
    Math.min(1023, Math.round(256 * Math.abs(score(a) - score(b)))),
    ...saved(a, x[16]),
    ...saved(b, x[27]),
  ]
}

export function policy(models, threshold, record) {
  return (hand, pile, ctx, scores, size) => {
    const a = neuralPlay(hand, pile, ctx, champion)
    const model = models[hand.length]
    if (!model) return a
    if (model.seats !== scores.length || model.left !== hand.length) throw Error('Wrong specialist')
    let choice = a,
      best = threshold
    for (const b of legal(hand, pile)) {
      if (b === a) continue
      const value = predict(model.trees, comparison(hand, pile, ctx, scores, size, a, b))
      if (value > best) {
        choice = b
        best = value
      }
    }
    if (choice !== a) record?.(hand.length)
    return choice
  }
}
