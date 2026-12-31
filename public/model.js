import { style, playEvidence } from './opponents.js'
import { informationTree } from './search-tree.js'
import { deal, deck, laterSizes, leader, legal, orderOf, points, shuffle, suit } from './rules.js'
import { chooseCard, estimateCall, finish, observations, observe, seeded } from './strategy.js'
import { learnedCall } from './bidding.js'
import { cpuCall } from './cpu-bidding.js'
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

function policyFor(styles, random) {
  return { styles, strong: styles.map((p) => random() < p.strong) }
}
function predictCalls(hands, random, me, policy) {
  return hands.map((hand, i) => {
    if (i === me) return null
    const shift = policy.styles[i].shift
    const bid = policy.strong[i] ? learnedCall(hand, hands.length) : estimateCall(hand, hands.length)
    return Math.min(hand.length, Math.max(0, bid + (random() < Math.abs(shift) ? Math.sign(shift) : 0)))
  })
}

// Calls are soft evidence about the original hand. Keep support for off-model
// bids and avoid collapsing the effective sample size at large tables.
export function bidWeight(hands, playedBy, calls, seats, me, styles) {
  let penalty = 0
  for (let i = 0; i < hands.length; i++) {
    if (i === me || calls[i] === null) continue
    const hand = hands[i].concat(playedBy[i])
    let predicted = learnedCall(hand, hands.length)
    if (styles) {
      const profile = styles[i]
      predicted =
        profile.strong * predicted +
        (1 - profile.strong) * estimateCall(hand, hands.length) +
        profile.shift
    }
    const noise = 1.5
    penalty += Math.log1p(((calls[i] - predicted) / noise) ** 2)
  }
  return Math.exp(-penalty / Math.max(1, (hands.length - 1) / 4))
}

// Apply one common policy to every seat in each new round. No roster
// identities, observed tendencies or actual future outcomes cross this boundary.
// `later` lists the cards each in every round still to come. A number means the rounds after a
// round of that size in a decreasing game.
export function futureScores(later, seats, random) {
  return typeof later === 'number' ? simulateRounds(later - 1, 1, seats.length, random) : simulateSizes(later, seats.length, random)
}

export function simulateRounds(maximumSize, minimumSize, seatCount, random, onRound) {
  const sizes = Array.from({ length: Math.max(0, maximumSize - minimumSize + 1) }, (_, i) => maximumSize - i)
  return simulateSizes(sizes, seatCount, random, onRound)
}

export function simulateSizes(sizes, seatCount, random, onRound) {
  const levels = Array(seatCount).fill(null)
  const styles = levels.map(() => style())
  const scores = levels.map(() => 0)
  for (const n of sizes) {
    const hands = deal(levels.length, n, random)
    const policy = { styles, strong: Array(levels.length).fill(random() < 0.5) }
    const calls = predictCalls(hands, random, -1, policy)
    const won = finish(
      hands,
      calls,
      levels.map(() => 0),
      leader(calls, random),
      [],
      random,
      levels,
      undefined,
      undefined,
      policy,
    )
    onRound?.({ size: n, calls, won, neural: policy.strong[0] })
    won.forEach((w, i) => {
      scores[i] += points(calls[i], w)
    })
  }
  return scores
}

// Incremental, paired Monte Carlo. Candidates share deals, sampled future
// scores, and random seeds. Never show a simulated actor the other hands.
export function createSearch(
  view, seats, random = Math.random, onlyAction, evidenceFor = playEvidence, profileFor = style, continuation, simulateCard,
) {
  // This round may use public history, never the actual policy behind a seat.
  const levels = Array(seats.length).fill(null)
  const { me, size, trick, phase, turn } = view
  const calling = phase === 'call'
  const later = laterSizes(view)
  const last = !later.length
  const actions =
    onlyAction !== undefined
      ? [onlyAction]
      : calling
        ? Array.from({ length: size + 1 }, (_, i) => i)
        : turn === me
          ? legal(view.hand, trick)
          : [null]
  const coverage = calling ? suitCoverage(view) : null
  const sum = actions.map((action) => ({
    action,
    score: 0,
    scoreSq: 0,
    lead: levels.map(() => 0),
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
  const styles = levels.map((_, i) => profileFor(view.profiles?.[i], i))
  const holdings = levels.map(() => ({ spades: 0, noTrump: 0, ruff: [0, 0, 0] }))
  const unseen = deck.filter((c) => !observed.seen[c] && !view.hand.includes(c))
  const owners = new Float64Array(52)
  function track(hands, weight) {
    for (let seat = 0; seat < hands.length; seat++) {
      if (seat === me) continue
      let mask = 0,
        trumps = 0
      for (const c of hands[seat]) {
        mask |= 1 << suit(c)
        if (suit(c) === 3) trumps++
        owners[c] += weight
      }
      const h = holdings[seat]
      h.spades += weight * trumps
      if (!trumps) h.noTrump += weight
      else for (let s = 0; s < 3; s++) if (!(mask & (1 << s))) h.ruff[s] += weight
    }
  }
  const evidence = calling || view.known || solved ? null : evidenceFor(view, levels, styles)
  const tree =
    !calling && !view.known && !solved && me === turn && view.hand.length >= 3 && view.hand.length <= 6
      ? informationTree(me)
      : null
  let trained = 0
  let trials = 0,
    total = 0,
    squared = 0,
    hasFuture = false

  function add(future, train = false, onTrial, onStanding) {
    if (future) hasFuture = true
    const hands = sample?.(random)
    const policy = policyFor(styles, random)
    // Only the public scores at round start may inform score-aware play.
    // Future points are sampled separately and never enter the card policy.
    if (simulateCard) policy.simulateCard = (hand, pile, ctx) => simulateCard(hand, pile, ctx, view.scores, size)
    if (continuation) {
      policy.continuation = (hand, pile, ctx) => continuation(hand, pile, ctx, view.scores, size)
    }
    const calls = calling ? predictCalls(hands, random, me, policy) : view.calls
    const weight =
      solved || calling || view.known
        ? 1
        : bidWeight(hands, playedBy, calls, levels, me, view.profiles ? styles : undefined) *
          evidence(hands)
    if (train) trained++
    else {
      if (hands) track(hands, weight)
      total += weight
      squared += weight * weight
      trials++
    }
    const base = view.scores.map((s, i) => s + (future?.[i] ?? 0))
    const seed = Math.floor(random() * 4294967296)
    for (let index = 0; index < sum.length; index++) {
      const row = sum[index]
      if (row.dropped) continue
      const tricks = onTrial ? [] : null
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
        policy.path = tree?.path(row.action, weight, train)
        won = finish(
          copy,
          calls,
          [...view.won],
          first,
          pile,
          rng,
          levels,
          info,
          train
            ? undefined
            : {
                seat: me,
                weight,
                tricks,
                wins: row.wins,
                trumped: row.trumped,
              },
          policy,
        )
      }
      const scores = won.map((w, i) => base[i] + points(calls[i], w))
      onTrial?.({ action: row.action, hands, calls: [...calls], weight, neural: policy.strong, tricks, won, scores })
      const earned = points(calls[me], won[me])
      if (train) {
        const rival = Math.max(...scores.filter((_, i) => i !== me))
        const share = scores[me] === rival ? 0.5 : Number(scores[me] > rival)
        policy.path.update(share + 0.1 * (earned / 10) + 0.2 * Math.tanh((scores[me] - rival) / 10))
        continue
      }
      // End-of-round standings, with tied leaders sharing the lead.
      const standing = scores.map((s, i) => s - (future?.[i] ?? 0))
      onStanding?.(row.action, standing, weight)
      const top = Math.max(...standing),
        part = weight / standing.filter((s) => s === top).length
      for (let i = 0; i < levels.length; i++) if (standing[i] === top) row.lead[i] += part
      row.score += weight * earned
      row.scoreSq += weight * earned * earned
      row.distribution[won[me]] += weight
      const high = Math.max(...scores)
      const share = weight / scores.filter((s) => s === high).length
      row.lastWin = scores[me] === high ? share / weight : 0
      row.lastScore = earned
      for (let j = 0; j < index; j++) {
        if (sum[j].dropped) continue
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

  function results(played) {
    const effective = total ** 2 / squared
    const average = (arr) => arr.map((x) => x / total)
    const rows = sum.filter((r) => !r.dropped).map((r) => {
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
        lead: average(r.lead),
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
        winError: solved && last ? 0 : radius(win),
        exactError: solved ? 0 : radius(exact),
        scoreError: solved
          ? 0
          : 1.96 * Math.sqrt(Math.max(0, r.scoreSq / total - score * score) / effective),
      }
    })
    rows.sort((a, b) => (hasFuture && b.win - a.win) || b.score - a.score || b.exact - a.exact)
    function compare(key, choice) {
      if (rows.length < 2) return null
      const [a, second] = [...rows].sort((a, b) => b[key] - a[key])
      const b = choice === undefined ? second : rows.find((r) => r.action === choice)
      if (a === b) return { first: a.action, second: b.action, gap: 0, margin: 0 }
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
      seatCount: levels.length,
      roundSize: size,
      remaining: later.length + 1,
      // A playoff is one more one-card round, as at the end of a decreasing game.
      order: view.sizes && view.round <= view.sizes.length ? orderOf(view.sizes) : 'down',
      tree: tree && { ...tree.stats(), trained },
      coverage,
      holdings: solved
        ? null
        : holdings.map((h, i) =>
            i === me
              ? null
              : { spades: h.spades / total, noTrump: h.noTrump / total, ruff: average(h.ruff) },
          ),
      unseen: unseen.map((card) => ({ card, inPlay: solved ? null : owners[card] / total })),
      trials,
      effective,
      leaves: solved?.leaves,
      winGap: compare('win'),
      scoreGap: compare('score'),
      playedGap: played === undefined ? null : compare('win', played),
    }
  }
  // Stop simulating all but the best few choices. The ones left keep all their results.
  function keep(count, reserved = []) {
    // Offline studies can reserve a candidate before filling the remaining slots.
    const best = new Set(reserved)
    if (best.size < count) {
      for (const row of results().rows) {
        best.add(row.action)
        if (best.size === count) break
      }
    }
    for (const row of sum) if (!best.has(row.action)) row.dropped = true
  }
  return {
    add,
    keep,
    choices: sum.length,
    warmup: tree ? (future) => add(future, true) : null,
    results,
    finished: !!solved && last,
  }
}

export function analyze(view, levels, trials, random = Math.random, futures = null) {
  const search = createSearch(view, levels, random)
  for (let t = 0; t < trials; t++) {
    search.add(futures?.[t])
    if (search.finished) break
  }
  return search.results().rows
}

// Every choice still in the running is tried on each simulated deal, so stopping early is fair.
// `until` is a time on `clock`. A few simulations always run.
//
// With `focus`, the weaker half of the choices is dropped at even steps through the search and
// the time they would have used goes to the rest. The whole search does no more work than
// trying every choice `target` times. `trials` is that work per original choice.
export function hardSearch(view, levels, { random = Math.random, budget, futures = [], until = Infinity, focus = false, clock = Date.now } = {}) {
  const options = view.phase === 'play' ? legal(view.hand, view.trick) : null
  const target = budget ?? (view.size > 16 ? 384 : view.size > 8 ? 1024 : 2048)
  if (options?.length === 1) return { action: options[0], trials: 0, target: 0 }
  const search = createSearch(view, levels, random)
  // Practice deals get the same third of the time that they take in a full search.
  let start = clock()
  if (search.warmup)
    for (let i = 0; i < Math.min(target, 512) && clock() < start + (until - start) / 3; i++) search.warmup()
  start = clock()
  const choices = search.choices
  const steps = focus ? Math.ceil(Math.log2(choices)) : 1
  const later = laterSizes(view)
  let deals = 0, work = 0, left = choices, step = 1
  while (work < target * choices && (deals < 16 || clock() < until)) {
    futures[deals] ??= futureScores(later, levels, random)
    search.add(futures[deals++])
    work += left
    if (search.finished) return { action: search.results().rows[0].action, trials: deals, target: deals }
    if (step < steps && deals >= 16) {
      const progress = Math.max(work / (target * choices), (clock() - start) / (until - start))
      if (progress >= step / steps) search.keep((left = Math.ceil(choices / 2 ** step++)))
    }
  }
  return { action: search.results().rows[0].action, trials: Math.min(target, Math.round(work / choices)), target }
}

// Simulations per legal card for the CPUs that search their card play. All three bid without a search.
export const cardSims = { Hard: 128, Bold: 32, Cautious: 32 }
export const cardSearch = (view, type, options) =>
  hardSearch(view, view.calls.map(() => null), { ...options, budget: cardSims[type], focus: true })

export function hardDecision(view, levels, random = Math.random, budget, futures = []) {
  return hardSearch(view, levels, { random, budget, futures }).action
}

// Same ranking, warmup and paired trials as the live panel. forecastSearch's
// extra model only affects displayed percentages, not the recommended action.
// `until` is a time on `clock`; practice deals get at most a third of it and a few simulations always run.
export const deepBudget = 5000
export function liveDecision(view, { budget = deepBudget, objective = 'win', futures = [], random = seeded(858193),
  futureRandom = seeded(4928347), until = Infinity, clock = Date.now } = {}) {
  if (!['win', 'score'].includes(objective)) throw Error('Unknown live-search objective')
  if (view.phase === 'play') {
    const choices = legal(view.hand, view.trick)
    if (choices.length === 1) return { action: choices[0], trials: 0, target: 0 }
  }
  const levels = view.calls.map(() => null), search = createSearch(view, levels, random)
  const start = clock()
  if (search.warmup) for (let i = 0; i < 1024 && clock() < start + (until - start) / 3; i++) search.warmup()
  const target = search.finished ? 1 : budget
  const later = laterSizes(view)
  let trials = 0
  while (trials < target && (trials < 16 || clock() < until)) search.add(futures[trials++] ??= futureScores(later, levels, futureRandom))
  const rows = search.results().rows
  if (objective === 'score') rows.sort((a, b) => b.score - a.score || b.win - a.win || b.exact - a.exact)
  return { action: rows[0].action, trials, target }
}

export function botMove(view, levels, random = Math.random) {
  const { me, hand, calls, trick, won } = view
  const level = levels[me]
  if (level === 'Random') {
    if (view.phase === 'call') return Math.floor(random() * (view.size + 1))
    const choices = legal(hand, trick)
    return choices[Math.floor(random() * choices.length)]
  }
  if (level === 'God') return liveDecision(view).action
  if (level === 'Greedy') return liveDecision(view, { objective: 'score' }).action
  if (view.phase === 'call') {
    if (['Medium', 'Hard', 'Cautious', 'Bold'].includes(level)) return cpuCall(hand, levels.length, level)
    const prediction = estimateCall(hand, levels.length)
    return level === 'Easy'
      ? Math.max(0, Math.min(view.size, prediction + Math.floor(random() * 3) - 1))
      : prediction
  }
  if (cardSims[level]) return cardSearch(view, level, { random }).action
  const info = observations(levels.length, [...view.played, ...trick])
  return chooseCard(hand, trick, calls[me] - won[me], levels.length, random, level === 'Easy', {
    seat: me,
    info,
    calls,
    won,
  })
}
