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

// The deployed 32-input model, laid out for speed. The first 18 inputs describe the table and are
// the same for every card, so each hidden unit adds them up once per turn. Sums run in the same
// order as `evaluate`, so scores match it exactly.
const tableInputs = 18
const packed = new WeakMap()
function pack(model) {
  let entry = packed.get(model)
  if (!entry || entry.source !== model.weights) {
    const width = model.width ?? defaultWidth
    entry = { source: model.weights, width, weights: Float64Array.from(model.weights), start: new Float64Array(width), sums: new Float64Array(width) }
    packed.set(model, entry)
  }
  return entry
}
const tableValues = new Float64Array(tableInputs)
const lengths = new Int32Array(4), voidRisk = new Int32Array(4)
function fastPlay(options, hand, pile, { calls, won, info, seat }, model) {
  const { width, weights, start, sums } = pack(model)
  const count = calls.length, left = hand.length, need = calls[seat] - won[seat]
  lengths.fill(0)
  voidRisk.fill(0)
  let strength = 0
  for (let i = 0; i < left; i++) {
    const s = suit(hand[i]), r = rank(hand[i])
    lengths[s]++
    strength += s === 3 ? 0.35 + r / 24 : r >= 13 ? 0.6 : 0
  }
  for (let i = 0; i < count; i++) {
    const lacks = info.voids[i]
    if (i !== seat && !(lacks & 8)) for (let s = 0; s < 3; s++) if (lacks & (1 << s)) voidRisk[s] = 1
  }
  const best = pile.length ? winner(pile) : null
  const lead = best ? suit(pile[0].card) : -1
  const winningNeed = best ? calls[best.seat] - won[best.seat] : 0
  const avoid = need === 0, busted = need < 0 || need > left, last = pile.length === count - 1
  const x = tableValues
  x[0] = 1
  x[1] = count / 5
  x[2] = left / 6
  x[3] = need / 4
  x[4] = +avoid
  x[5] = +busted
  x[6] = +(need === left)
  x[7] = need / left
  x[8] = strength / 4
  x[9] = (need - strength) / 3
  x[10] = lengths[3] / 4
  x[11] = +!best
  x[12] = pile.length / count
  x[13] = +last
  x[14] = +(lead >= 0 && !lengths[lead])
  x[15] = +(winningNeed === 0)
  x[16] = +(winningNeed === 1)
  x[17] = +(winningNeed === left)
  for (let i = 0; i < width; i++) {
    let a = 0
    for (let j = 0, w = i * 32; j < tableInputs; j++) a += weights[w + j] * x[j]
    start[i] = a
  }
  const output = width * 32
  let pick, high = -Infinity
  for (let o = 0; o < options.length; o++) {
    const card = options[o]
    const s = suit(card), r = rank(card), trump = s === 3
    const takes = !best || beats(card, best.card)
    let higher = 14 - r
    for (let i = card + 1; i < (s + 1) * 13; i++) higher -= info.seen[i]
    const own = r / 14, above = 1 - higher / 12, long = lengths[s] / 5, led = info.led[s] / 3
    const alone = lengths[s] === 1
    let score = weights[output + width]
    for (let i = 0; i < width; i++) {
      const w = i * 32
      let a = start[i] + weights[w + 18] * own + weights[w + 19] * above
      // Inputs that are 0 leave the sum unchanged.
      if (higher === 0) a += weights[w + 20]
      if (trump) a += weights[w + 21]
      if (takes) a += weights[w + 22]
      a += weights[w + 23] * long
      if (alone) {
        a += weights[w + 24]
        if (!trump && lengths[3] > 0) a += weights[w + 25]
      }
      a += weights[w + 26] * led
      if (voidRisk[s]) a += weights[w + 27]
      if (takes) {
        if (avoid) a += weights[w + 28]
        if (busted) a += weights[w + 29]
        if (need === left) a += weights[w + 30]
        if (last) a += weights[w + 31]
      }
      sums[i] = a
    }
    for (let i = 0; i < width; i++) score += Math.tanh(sums[i]) * weights[output + i]
    if (score > high || (score === high && card < pick)) {
      pick = card
      high = score
    }
  }
  return pick
}

export function neuralPlay(hand, trick, ctx, model) {
  const options = legal(hand, trick)
  if (options.length === 1) return options[0]
  if (model.inputs === 32) return fastPlay(options, hand, trick, ctx, model)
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
