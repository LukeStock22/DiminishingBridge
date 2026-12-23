import { beats, deal, deck, leader, legal, points, rank, shuffle, suit, winner } from './rules.js'

// Opponent policy used for simulated continuations and the medium bot.
export function estimateCall(hand, count) {
  if (hand.length === 1) {
    // With one card, a high spade almost always wins. Non-spades need the lead.
    const c = hand[0]
    const stronger = 14 - rank(c) + (suit(c) === 3 ? 0 : 13)
    return Number((1 - stronger / 51) ** (count - 1) > 0.5)
  }
  const length = [0, 0, 0, 0]
  for (const card of hand) length[suit(card)]++
  const density = Math.min(1, ((count - 1) * hand.length) / 36)
  let total = 0
  for (const card of hand) {
    const s = suit(card)
    const top = (1 - density) ** (14 - rank(card))
    const high = (rank(card) - 2) / 12
    if (s === 3) total += 0.26 + 0.49 * high + 0.25 * top
    else total += (0.65 * top + 0.35 * high ** (count - 1)) * (1 - 0.55 / count)
  }
  if (length[3]) total += length.slice(0, 3).filter((n) => n === 0).length * 0.15
  return Math.min(hand.length, Math.round(total))
}

export function chooseCard(hand, trick, needed, count, random = Math.random, easy = false) {
  const choices = legal(hand, trick)
  if (choices.length === 1) return choices[0]
  if (easy && random() < 0.65) return choices[Math.floor(random() * choices.length)]
  const best = trick.length ? winner(trick).card : null
  const last = trick.length === count - 1
  const lengths = [0, 0, 0, 0]
  for (const c of hand) lengths[suit(c)]++
  let pick,
    max = -Infinity
  for (const c of choices) {
    const trump = suit(c) === 3
    const strength = rank(c) + (trump ? 14 : 0)
    const takes = best === null || beats(c, best)
    let value
    if (!trick.length) {
      value = needed > 0 ? rank(c) - (trump && needed < hand.length ? 2 : 0) : -strength
    } else if (needed > 0) {
      value = takes ? 40 + (last ? -strength : rank(c) - (trump ? 5 : 0)) : -strength
    } else {
      value = takes ? (last ? strength : -strength) : 40 + strength
    }
    if (!takes && !trump && lengths[suit(c)] === 1 && lengths[3] && needed > 0) value += 4
    value += random() * 2
    if (value > max) {
      max = value
      pick = c
    }
  }
  return pick
}

// Infer voids from failures to follow suit. Completed tricks are stored in lead order.
export function voids(view) {
  const empty = view.calls.map(() => new Set())
  let lead
  ;[...view.played, ...view.trick].forEach(({ card, seat }, i) => {
    if (i % empty.length === 0) lead = suit(card)
    if (lead !== suit(card)) empty[seat].add(lead)
  })
  return empty
}

// Weight every legal allocation by the number of ways to finish it. This avoids
// biasing the last constrained player or guessing which cards are out of play.
export function sampler(view) {
  if (view.known) return () => view.known
  const empty = voids(view)
  const left = view.calls.map(() => view.size)
  const seen = new Set(view.hand)
  for (const { card, seat } of [...view.played, ...view.trick]) {
    seen.add(card)
    left[seat]--
  }
  const groups = [[], [], [], []]
  for (const c of deck) if (!seen.has(c)) groups[suit(c)].push(c)
  const others = left.map((_, i) => i).filter((i) => i !== view.me && left[i])
  const constrained = others.filter((i) => empty[i].size).sort((a, b) => empty[b].size - empty[a].size)
  const free = others.filter((i) => !empty[i].size)
  const memo = new Map()
  function build(index, stock) {
    if (index === constrained.length) return { total: 1 }
    const key = [index, ...stock].join()
    if (memo.has(key)) return memo.get(key)
    const seat = constrained[index]
    const node = { total: 0, options: [], seat }
    function fill(s, remaining, counts, ways) {
      if (s === 4) {
        if (remaining) return
        const next = build(
          index + 1,
          stock.map((n, i) => n - counts[i]),
        )
        if (!next.total) return
        node.total += ways * next.total
        node.options.push({ counts, next, end: node.total })
        return
      }
      const limit = empty[seat].has(s) ? 0 : Math.min(stock[s], remaining)
      let combinations = 1
      for (let n = 0; n <= limit; n++) {
        fill(s + 1, remaining - n, [...counts, n], ways * combinations)
        combinations *= (stock[s] - n) / (n + 1)
      }
    }
    fill(0, left[seat], [], 1)
    memo.set(key, node)
    return node
  }
  const root = build(
    0,
    groups.map((g) => g.length),
  )
  if (!root.total) throw Error('Inconsistent play history.')
  return (random) => {
    const hands = left.map(() => [])
    hands[view.me] = view.hand
    const stock = groups.map((g) => shuffle([...g], random))
    let node = root
    while (node.options) {
      const target = random() * node.total
      const { counts, next } = node.options.find((o) => o.end > target)
      counts.forEach((num, s) => hands[node.seat].push(...stock[s].splice(0, num)))
      node = next
    }
    const rest = shuffle(stock.flat(), random)
    for (const i of free) hands[i] = rest.splice(0, left[i])
    return hands
  }
}

function finish(hands, calls, won, turn, trick, random, levels) {
  const count = hands.length
  while (trick.length || hands[turn].length) {
    if (trick.length === count) {
      turn = winner(trick).seat
      won[turn]++
      trick = []
      continue
    }
    const hand = hands[turn]
    const card = chooseCard(hand, trick, calls[turn] - won[turn], count, random, levels[turn] === 'Easy')
    hand.splice(hand.indexOf(card), 1)
    trick.push({ seat: turn, card })
    turn = (turn + 1) % count
  }
  return won
}

function predictCalls(hands, levels, random) {
  return hands.map((hand, i) => {
    const call = estimateCall(hand, hands.length)
    return levels[i] === 'Easy'
      ? Math.min(hand.length, Math.max(0, call + Math.floor(random() * 3) - 1))
      : call
  })
}

// Future rounds are independent of this deal. Reuse paired samples across
// candidate actions and across moves in the same round.
export function futureScores(size, levels, random) {
  const scores = levels.map(() => 0)
  for (let n = size - 1; n > 0; n--) {
    const hands = deal(levels.length, n, random)
    const calls = predictCalls(hands, levels, random)
    const won = finish(
      hands,
      calls,
      levels.map(() => 0),
      leader(calls, random),
      [],
      random,
      levels,
    )
    won.forEach((w, i) => {
      scores[i] += points(calls[i], w)
    })
  }
  return scores
}

export function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function analyze(view, levels, trials, random = Math.random, futures = null) {
  const { me, size, trick, phase, turn } = view
  const calling = phase === 'call'
  const actions = calling
    ? Array.from({ length: size + 1 }, (_, i) => i)
    : turn === me
      ? legal(view.hand, trick)
      : [null]
  const rows = actions.map((action) => ({
    action,
    exact: 0,
    win: 0,
    score: 0,
    equity: levels.map(() => 0),
    distribution: Array(size + 1).fill(0),
  }))
  const sample = sampler(view)
  for (let t = 0; t < trials; t++) {
    const hands = sample(random)
    const calls = calling ? predictCalls(hands, levels, random) : [...view.calls]
    const base = view.scores.map((score, i) => score + (futures ? futures[t][i] : 0))
    const seed = Math.floor(random() * 4294967296)
    for (const row of rows) {
      const rng = seeded(seed)
      const copy = hands.map((h) => [...h])
      let first = turn
      const pile = [...trick]
      if (calling) {
        calls[me] = row.action
        first = leader(calls, rng)
      } else if (row.action !== null) {
        pile.push({ seat: me, card: row.action })
        copy[me].splice(copy[me].indexOf(row.action), 1)
        first = (me + 1) % hands.length
      }
      const won = finish(copy, calls, [...view.won], first, pile, rng, levels)
      const scores = won.map((w, i) => base[i] + points(calls[i], w))
      row.distribution[won[me]]++
      row.score += points(calls[me], won[me])
      if (won[me] === calls[me]) row.exact++
      // Equally skilled tied leaders have equal equity in a fresh playoff.
      const high = Math.max(...scores)
      const share = 1 / scores.filter((s) => s === high).length
      scores.forEach((s, i) => {
        if (s === high) row.equity[i] += share
      })
    }
  }
  for (const row of rows) {
    row.exact /= trials
    row.score /= trials
    row.equity = row.equity.map((x) => x / trials)
    row.win = row.equity[me]
    row.distribution = row.distribution.map((x) => x / trials)
  }
  return rows.sort((a, b) => (futures && b.win - a.win) || b.score - a.score || b.exact - a.exact)
}

export function botMove(view, levels) {
  const { me, hand, calls, trick, won, size } = view
  const difficulty = levels[me]
  if (difficulty === 'Hard') {
    return analyze(view, levels, Math.max(12, Math.floor(420 / size)))[0].action
  }
  if (view.phase === 'call') {
    const prediction = estimateCall(hand, levels.length)
    return difficulty === 'Easy'
      ? Math.max(0, Math.min(size, prediction + Math.floor(Math.random() * 3) - 1))
      : prediction
  }
  return chooseCard(hand, trick, calls[me] - won[me], levels.length, Math.random, difficulty === 'Easy')
}
