import { deal, deck, leader, legal, points, shuffle, suit } from './rules.js'
import { chooseCard, estimateCall, finish, observations, observe, seeded } from './strategy.js'
import { learnedCall } from './bidding.js'
import { solveEndgame } from './endgame.js'

export { chooseCard, estimateCall, seeded } from './strategy.js'

function choose(n, k) {
  let ways = 1
  for (let i = 1; i <= k; i++) ways = (ways * (n - i + 1)) / i
  return ways
}

// Count positions for all unseen cards in one suit. Each opponent contributes
// a block of hand slots. Leftover slots are dead cards with no minimum.
export function suitCoverage(view) {
  const opponents = view.calls.length - 1
  const blind = 52 - view.size * view.calls.length
  function chance(s, minimum) {
    const count = (h) => h.filter((c) => suit(c) === s).length
    if (view.known) return Number(view.known.every((h, i) => i === view.me || count(h) >= minimum))
    const unseen = 13 - count(view.hand)
    let ways = Array.from({ length: unseen + 1 }, (_, k) => choose(blind, k))
    for (let seat = 0; seat < opponents; seat++) {
      ways = ways.map((_, k) => {
        let sum = 0
        for (let n = minimum; n <= Math.min(k, view.size); n++) sum += choose(view.size, n) * ways[k - n]
        return sum
      })
    }
    return ways[unseen] / choose(52 - view.size, unseen)
  }
  return [3, 2, 1, 0].map((s) => ({ suit: s, one: chance(s, 1), two: chance(s, 2) }))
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

function expectedCall(hand, level, count) {
  return level === 'Easy' || level === 'Medium' ? estimateCall(hand, count) : learnedCall(hand, count)
}

function predictCalls(hands, levels, random, me = -1) {
  return hands.map((hand, i) => {
    if (i === me) return null
    const call = expectedCall(hand, levels[i], hands.length)
    return levels[i] === 'Easy'
      ? Math.min(hand.length, Math.max(0, call + Math.floor(random() * 3) - 1))
      : call
  })
}

// Calls are soft evidence about the original hand. Keep support for off-model
// bids and avoid collapsing the effective sample size at large tables.
export function bidWeight(hands, playedBy, calls, levels, me) {
  let penalty = 0
  for (let i = 0; i < hands.length; i++) {
    if (i === me || calls[i] === null) continue
    const hand = hands[i].concat(playedBy[i])
    const predicted = expectedCall(hand, levels[i], hands.length)
    const noise = levels[i] === 'Medium' ? 0.7 : levels[i] === 'Easy' ? 1.15 : 1.5
    penalty += Math.log1p(((calls[i] - predicted) / noise) ** 2)
  }
  return Math.exp(-penalty / Math.max(1, (hands.length - 1) / 4))
}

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

// Incremental, paired Monte Carlo. Candidates share deals, sampled future
// scores, and random seeds. Never show a simulated actor the other hands.
export function createSearch(view, levels, random = Math.random) {
  const { me, size, trick, phase, turn } = view
  const calling = phase === 'call'
  const actions = calling
    ? Array.from({ length: size + 1 }, (_, i) => i)
    : turn === me
      ? legal(view.hand, trick)
      : [null]
  const coverage = calling ? suitCoverage(view) : null
  const sum = actions.map((action) => ({
    action,
    score: 0,
    scoreSq: 0,
    equity: levels.map(() => 0),
    hits: levels.map(() => 0),
    distribution: Array(size + 1).fill(0),
    wins: new Float64Array(52),
    trumped: new Float64Array(52),
  }))
  // Differences on the same deals are usually much less noisy than two
  // independently estimated percentages. Use squared weights for variance.
  const pairs = actions.map((_, i) =>
    Array.from({ length: i }, () => ({ win: 0, winSq: 0, score: 0, scoreSq: 0 })),
  )
  const solved = solveEndgame(view)
  const sample = solved ? null : sampler(view)
  const history = [...view.played, ...view.trick]
  const playedBy = levels.map(() => [])
  for (const { seat, card } of history) playedBy[seat].push(card)
  const observed = observations(levels.length, history)
  let trials = 0,
    total = 0,
    squared = 0,
    hasFuture = false

  function add(future) {
    if (future) hasFuture = true
    const hands = sample?.(random)
    const calls = calling ? predictCalls(hands, levels, random, me) : view.calls
    const weight = solved || calling || view.known ? 1 : bidWeight(hands, playedBy, calls, levels, me)
    total += weight
    squared += weight * weight
    trials++
    const base = view.scores.map((s, i) => s + (future?.[i] ?? 0))
    const seed = Math.floor(random() * 4294967296)
    for (let index = 0; index < sum.length; index++) {
      const row = sum[index]
      let won = solved?.actions.get(row.action).won
      if (!won) {
        const rng = seeded(seed)
        const copy = hands.map((h) => [...h])
        const pile = [...trick]
        const info = {
          seen: observed.seen.slice(),
          voids: observed.voids.slice(),
          led: observed.led.slice(),
        }
        let first = turn
        if (calling) {
          calls[me] = row.action
          first = leader(calls, rng)
        } else if (row.action !== null) {
          observe(info, me, row.action, trick[0]?.card ?? row.action, !trick.length)
          pile.push({ seat: me, card: row.action })
          copy[me].splice(copy[me].indexOf(row.action), 1)
          first = (me + 1) % levels.length
        }
        won = finish(copy, calls, [...view.won], first, pile, rng, levels, info, {
          seat: me,
          weight,
          wins: row.wins,
          trumped: row.trumped,
        })
      }
      const scores = won.map((w, i) => base[i] + points(calls[i], w))
      const earned = points(calls[me], won[me])
      row.score += weight * earned
      row.scoreSq += weight * earned * earned
      row.distribution[won[me]] += weight
      const high = Math.max(...scores)
      const share = weight / scores.filter((s) => s === high).length
      row.lastWin = scores[me] === high ? share / weight : 0
      row.lastScore = earned
      for (let j = 0; j < index; j++) {
        const pair = pairs[index][j]
        const winDiff = row.lastWin - sum[j].lastWin
        const scoreDiff = earned - sum[j].lastScore
        pair.win += weight * weight * winDiff
        pair.winSq += weight * weight * winDiff * winDiff
        pair.score += weight * weight * scoreDiff
        pair.scoreSq += weight * weight * scoreDiff * scoreDiff
      }
      for (let i = 0; i < levels.length; i++) {
        if (won[i] === calls[i]) row.hits[i] += weight
        if (scores[i] === high) row.equity[i] += share
      }
    }
  }

  function results() {
    const effective = total ** 2 / squared
    const average = (arr) => arr.map((x) => x / total)
    const rows = sum.map((r) => {
      const equity = average(r.equity)
      const hits = average(r.hits)
      const score = r.score / total
      const win = equity[me]
      const exact = hits[me]
      const line = solved?.actions.get(r.action)
      // Approximate pointwise Monte Carlo errors, not strategy uncertainty.
      const radius = (p) =>
        (1.96 * Math.sqrt((p * (1 - p)) / effective + 0.96 / effective ** 2)) / (1 + 3.84 / effective)
      return {
        action: r.action,
        score,
        win,
        exact,
        equity,
        hits,
        distribution: average(r.distribution),
        cards: line
          ? null
          : view.hand.map((card) => ({
              card,
              win: r.wins[card] / total,
              trumped: r.trumped[card] / total,
            })),
        ending: line && {
          min: line.min ?? line.won[me],
          max: line.max ?? line.won[me],
          canForce: line.canForce ?? line.won[me] === view.calls[me],
          line: line.line,
        },
        method: line ? (line.forced ? 'forced' : 'search') : 'sample',
        winError: solved && size === 1 ? 0 : radius(win),
        exactError: solved ? 0 : radius(exact),
        scoreError: solved
          ? 0
          : 1.96 * Math.sqrt(Math.max(0, r.scoreSq / total - score * score) / effective),
      }
    })
    rows.sort((a, b) => (hasFuture && b.win - a.win) || b.score - a.score || b.exact - a.exact)
    function compare(key) {
      if (rows.length < 2) return null
      const [a, b] = [...rows].sort((a, b) => b[key] - a[key])
      const i = actions.indexOf(a.action),
        j = actions.indexOf(b.action)
      const pair = pairs[Math.max(i, j)][Math.min(i, j)]
      const gap = a[key] - b[key]
      const signed = i > j ? gap : -gap
      const residual = pair[key + 'Sq'] - 2 * signed * pair[key] + signed * signed * squared
      const margin =
        (1.96 * Math.sqrt((Math.max(0, residual) * trials) / Math.max(1, trials - 1))) / total
      return { first: a.action, second: b.action, gap, margin }
    }
    return {
      rows,
      coverage,
      trials,
      effective,
      leaves: solved?.leaves,
      winGap: compare('win'),
      scoreGap: compare('score'),
    }
  }
  return { add, results, finished: !!solved && size === 1 }
}

export function analyze(view, levels, trials, random = Math.random, futures = null) {
  const search = createSearch(view, levels, random)
  for (let t = 0; t < trials; t++) {
    search.add(futures?.[t])
    if (search.finished) break
  }
  return search.results().rows
}

export function hardDecision(view, levels, random = Math.random, budget, futures = []) {
  const options = view.phase === 'play' ? legal(view.hand, view.trick) : null
  if (options?.length === 1) return options[0]
  const search = createSearch(view, levels, random)
  const trials = budget ?? (view.size > 16 ? 384 : view.size > 8 ? 1024 : 2048)
  for (let t = 0; t < trials; t++) {
    futures[t] ??= futureScores(view.size, levels, random)
    search.add(futures[t])
    if (search.finished) break
  }
  return search.results().rows[0].action
}

export function botMove(view, levels, random = Math.random) {
  const { me, hand, calls, trick, won } = view
  const level = levels[me]
  if (level === 'Hard') return hardDecision(view, levels, random)
  if (view.phase === 'call') {
    const prediction = estimateCall(hand, levels.length)
    return level === 'Easy'
      ? Math.max(0, Math.min(view.size, prediction + Math.floor(random() * 3) - 1))
      : prediction
  }
  const info = observations(levels.length, [...view.played, ...trick])
  return chooseCard(hand, trick, calls[me] - won[me], levels.length, random, level === 'Easy', {
    seat: me,
    info,
    calls,
    won,
  })
}
