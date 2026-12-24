import { beats, legal, rank, suit, winner } from './rules.js'
import { evaluate, width as defaultWidth } from './features.js'

export const strategicInputs = 44

// At the actor's turn, hand length includes the current unclaimed trick.
function pressure(calls, won, seat, left, pile, hand, info) {
  let balance = -left,
    demand = 0,
    onTarget = 0,
    over = 0,
    short = 0,
    must = 0,
    seeking = 0
  for (let i = 0; i < calls.length; i++) {
    const need = calls[i] - won[i]
    balance += need
    demand += Math.max(0, Math.min(left, need))
    if (i === seat) continue
    if (need === 0) onTarget++
    if (need < 0) over++
    if (need > left) short++
    if (need === left) must++
    if (need > 0 && !pile.some((p) => p.seat === i)) seeking++
  }
  let controls = 0
  for (let c = 51; c >= 39; c--) {
    if (info.seen[c]) continue
    if (!hand.includes(c)) break
    controls++
  }
  const rivals = calls.length - 1
  return {
    shared: [
      Math.max(0, balance) / calls.length,
      Math.max(0, -balance) / calls.length,
      (demand - left) / left,
      onTarget / rivals,
      over / rivals,
      short / rivals,
      must / rivals,
      seeking / rivals,
    ],
    controls,
  }
}

// All features are computed from this actor's hand and public observations.
export function cardInputs(hand, pile, { calls, won, info, seat }, inputs = 32) {
  const count = calls.length,
    left = hand.length,
    need = calls[seat] - won[seat]
  const lengths = [0, 0, 0, 0],
    voidRisk = [0, 0, 0, 0]
  let strength = 0
  for (const card of hand) {
    lengths[suit(card)]++
    strength += suit(card) === 3 ? 0.35 + rank(card) / 24 : rank(card) >= 13 ? 0.6 : 0
  }
  for (let i = 0; i < count; i++)
    if (i !== seat && !(info.voids[i] & 8)) {
      for (let s = 0; s < 3; s++) if (info.voids[i] & (1 << s)) voidRisk[s] = 1
    }
  const best = pile.length ? winner(pile) : null
  const lead = best ? suit(pile[0].card) : -1
  const avoid = need === 0,
    busted = need < 0 || need > left
  const winningNeed = best ? calls[best.seat] - won[best.seat] : 0
  const table = inputs === strategicInputs && pressure(calls, won, seat, left, pile, hand, info)
  return (card) => {
    const s = suit(card),
      trump = s === 3,
      takes = !best || beats(card, best.card)
    let higher = 14 - rank(card)
    for (let i = card + 1; i < (s + 1) * 13; i++) higher -= info.seen[i]
    const values = [
      1,
      count / 5,
      left / 6,
      need / 4,
      +avoid,
      +busted,
      +(need === left),
      need / left,
      strength / 4,
      (need - strength) / 3,
      lengths[3] / 4,
      +!best,
      pile.length / count,
      +(pile.length === count - 1),
      +(lead >= 0 && !lengths[lead]),
      +(winningNeed === 0),
      +(winningNeed === 1),
      +(winningNeed === left),
      rank(card) / 14,
      1 - higher / 12,
      +(higher === 0),
      +trump,
      +takes,
      lengths[s] / 5,
      +(lengths[s] === 1),
      +(!trump && lengths[s] === 1 && lengths[3] > 0),
      info.led[s] / 3,
      voidRisk[s],
      +(takes && avoid),
      +(takes && busted),
      +(takes && need === left),
      +(takes && pile.length === count - 1),
    ]
    if (table) {
      const keeps = table.controls - Number(trump && higher < table.controls)
      values.push(
        ...table.shared,
        Number(!!best && takes && winningNeed === 1),
        Number(!!best && !takes && winningNeed === 0),
        keeps / left,
        (takes * keeps) / left,
      )
    }
    return values
  }
}

export function neuralPlay(hand, trick, ctx, model) {
  const options = legal(hand, trick)
  if (options.length === 1) return options[0]
  const encode = cardInputs(hand, trick, ctx, model.inputs)
  const width = model.width ?? defaultWidth
  const hidden = new Float64Array(width)
  let pick,
    high = -Infinity
  for (const card of options) {
    const score = evaluate(model.weights, encode(card), hidden)
    if (score > high || (score === high && card < pick)) {
      pick = card
      high = score
    }
  }
  return pick
}
