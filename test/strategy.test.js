import test from 'node:test'
import assert from 'node:assert/strict'
import { intent, chooseCard, seeded, observations } from '../public/strategy.js'
import { solveEndgame } from '../public/endgame.js'
import { suitCoverage, bidWeight, createSearch, hardDecision } from '../public/model.js'
import { learnedCall } from '../public/bidding.js'
import { deck, legal, points, winner, deal } from '../public/rules.js'

test('Easy uses the random branch below 35%, Medium otherwise, and never breaks suit', () => {
  const rng = seeded(309)
  let randomBranches = 0
  const hand = [0, 12, 51]
  const trick = [{ seat: 1, card: 4 }]
  for (let i = 0; i < 10000; i++) {
    const draw = rng()
    const seq = [draw, 0, 0, 0]
    const chosen = chooseCard(hand, trick, 1, 2, () => seq.shift(), true)
    assert.equal(chosen, draw < 0.35 ? 0 : 12)
    if (chosen === 0) randomBranches++
  }
  assert.ok(Math.abs(randomBranches / 10000 - 0.35) < 0.015)
  const seq = [0.35, 0, 0]
  assert.equal(
    chooseCard(hand, trick, 1, 2, () => seq.shift(), true),
    12,
  )
  assert.equal(
    chooseCard([1, 51], trick, 1, 2, () => assert.fail('forced play should not draw'), true),
    1,
  )
})

test('an exact caller ducks, a busted caller wins, and an unreachable call maximizes tricks', () => {
  const play = (need) => chooseCard([0, 12], [{ seat: 1, card: 5 }], need, 2, () => 0)
  assert.equal(play(0), 0)
  assert.equal(play(-1), 12)
  assert.equal(play(3), 12)
  assert.equal(intent(2, 2), 'must')
  assert.equal(intent(1, 2), 'seek')
})

test('a losing discard can create a club void, and a known void changes the lead', () => {
  // The ace of spades is unbeatable. Burn the singleton club and keep trump.
  assert.equal(
    chooseCard(
      [0, 1, 16, 40],
      [
        { seat: 1, card: 26 },
        { seat: 2, card: 51 },
      ],
      1,
      3,
      () => 0,
    ),
    16,
  )
  const info = observations(3, [
    { seat: 0, card: 5 },
    { seat: 1, card: 26 },
    { seat: 2, card: 3 },
  ])
  const ctx = { seat: 0, calls: [1, 1, 2], won: [0, 0, 1], info }
  assert.equal(
    chooseCard([12, 24], [], 1, 3, () => 0, false, ctx),
    24,
  )
  ctx.won[1] = 1
  assert.equal(
    chooseCard([12, 24], [], 1, 3, () => 0, false, ctx),
    12,
  )
})

test('Hard can sacrifice its own exact call to take the game lead', () => {
  // Both spades and diamonds are legal. Splitting gives the rival 11 more.
  const view = {
    phase: 'play',
    turn: 0,
    me: 0,
    size: 2,
    hand: [1, 51],
    known: [[1, 51], [27], [13]],
    calls: [1, 1, 1],
    scores: [12, 13, 0],
    won: [0, 0, 0],
    trick: [
      { seat: 1, card: 26 },
      { seat: 2, card: 14 },
    ],
    played: [],
  }
  const search = createSearch(view, [null, null, null], seeded(8))
  search.add([0, 0, 0])
  const { rows } = search.results()
  assert.equal(rows[0].method, 'forced')
  assert.equal(rows[0].hits[1], 0)
  assert.equal(rows[1].hits[1], 1)
  assert.equal(rows[0].win, 1)
  assert.equal(rows[1].score, 11)
  assert.equal(hardDecision(view, ['Hard', null, null], seeded(9), 1, [[0, 0, 0]]), 51)
})

test('solve only public certainties or visible layouts and distinguish a forced result', () => {
  const view = {
    phase: 'play',
    turn: 0,
    me: 0,
    size: 1,
    hand: [51],
    calls: [1, 0, 1],
    scores: [0, 0, 0],
    won: [0, 0, 0],
    trick: [],
    played: [],
  }
  const forced = solveEndgame(view)
  assert.deepEqual(forced.actions.get(51), { won: [1, 0, 0], forced: true })
  assert.equal(solveEndgame({ ...view, hand: [12] }), null)
  const duel = {
    ...view,
    size: 26,
    hand: [0, 13],
    calls: [10, 15],
    won: [10, 14],
    scores: [0, 0],
    played: deck.filter((card) => card % 13 !== 0).map((card, i) => ({ seat: i % 2, card })),
  }
  assert.ok(solveEndgame(duel))
  assert.equal(solveEndgame({ ...duel, hand: [0, 1, 2, 3, 4, 5] }), null)
})

test('backward induction agrees with independent enumeration of two-trick head-to-head games', () => {
  const random = seeded(718)
  for (let i = 0; i < 300; i++) {
    const hands = deal(2, 2, random)
    const calls = [i % 3, Math.floor(i / 3) % 3]
    const scores = [10, 20]
    const result = solveEndgame({
      phase: 'play',
      me: 0,
      turn: 0,
      hand: hands[0],
      size: 2,
      known: hands,
      calls,
      scores,
      won: [0, 0],
      trick: [],
      played: [],
    })
    for (const card of hands[0]) {
      const possible = legal(hands[1], [{ seat: 0, card }]).map((reply) => {
        const first = winner([
          { seat: 0, card },
          { seat: 1, card: reply },
        ]).seat
        const remaining = hands.map((h, j) => ({ seat: j, card: h.find((c) => c !== [card, reply][j]) }))
        const second = winner(first === 0 ? remaining : remaining.reverse()).seat
        return [2 - first - second, first + second]
      })
      const best = Math.max(...possible.map((w) => points(calls[1], w[1])))
      const actual = result.actions.get(card)
      assert.equal(points(calls[1], actual.won[1]), best)
      assert.equal(
        actual.forced,
        possible.every((w) => w[0] === possible[0][0]),
      )
    }
  }
})

test('learned calls ignore order and bid evidence includes previously played cards', () => {
  const h = [0, 5, 11, 38, 22, 49]
  assert.equal(learnedCall(h, 4), learnedCall([...h].reverse(), 4))
  const weight = bidWeight([[], h], [[], []], [0, 3], [null, 'Hard'], 0)
  assert.equal(weight, bidWeight([[], h.slice(2)], [[], h.slice(0, 2)], [0, 3], [null, 'Hard'], 0))
})

test('progressive samples retain earlier results and reduce uncertainty', () => {
  const view = {
    phase: 'call',
    turn: null,
    me: 0,
    size: 2,
    hand: [51, 20],
    calls: [null, null],
    won: [0, 0],
    scores: [0, 0],
    trick: [],
    played: [],
  }
  const search = createSearch(view, [null, 'Medium'], seeded(7))
  for (let i = 0; i < 48; i++) search.add([0, 0])
  const first = search.results()
  for (let i = 48; i < 10000; i++) search.add([0, 0])
  const final = search.results()
  assert.equal(final.trials, 10000)
  assert.equal(first.trials, 48)
  assert.ok(final.rows[0].winError < first.rows[0].winError)
  for (const row of final.rows) assert.ok(Math.abs(row.equity[0] + row.equity[1] - 1) < 1e-10)
})

test('paired margin uses per-deal differences, including ties', () => {
  const view = {
    phase: 'play',
    turn: 0,
    me: 0,
    size: 2,
    hand: [1, 51],
    known: [[1, 51], [27], [13]],
    calls: [1, 1, 1],
    scores: [12, 13, 0],
    won: [0, 0, 0],
    trick: [
      { seat: 1, card: 26 },
      { seat: 2, card: 14 },
    ],
    played: [],
  }
  const search = createSearch(view, [null, null, null])
  // The two actions differ on one deal, tie both ways on the other.
  search.add([0, 0, 0])
  search.add([25, 0, 0])
  const stats = search.results()
  assert.equal(stats.winGap.first, 51)
  assert.equal(stats.winGap.gap, 0.5)
  assert.equal(stats.winGap.margin, 0.98)
  assert.equal(stats.scoreGap.first, 1)
  assert.equal(stats.scoreGap.margin, 0)
})

test('a long but constrained layout is solved completely or discarded at the search limit', () => {
  const known = Array.from({ length: 4 }, (_, i) => [0, 13, 26, 39].map((c) => c + i))
  const view = {
    phase: 'play',
    me: 0,
    turn: 0,
    size: 4,
    hand: known[0],
    known,
    trick: [],
    played: [],
    calls: [0, 1, 2, 3],
    scores: [0, 0, 0, 0],
    won: [0, 0, 0, 0],
  }
  const original = structuredClone(view)
  const result = solveEndgame(view)
  assert.equal(result.leaves, 24)
  assert.equal(result.actions.get(0).line.length, 16)
  assert.equal(result.actions.get(0).canForce, true)
  assert.equal(solveEndgame(view, result.nodes - 1), null)
  assert.deepEqual(view, original)
})

test('card win probabilities add up to remaining tricks under every choice', () => {
  const view = {
    phase: 'play',
    turn: 0,
    me: 0,
    size: 4,
    hand: [0, 38, 25],
    trick: [],
    played: [
      { seat: 0, card: 51 },
      { seat: 1, card: 39 },
      { seat: 2, card: 40 },
    ],
    calls: [2, 1, 1],
    scores: [0, 0, 0],
    won: [1, 0, 0],
  }
  const search = createSearch(view, [null, 'Medium', 'Easy'], seeded(808))
  for (let i = 0; i < 2000; i++) search.add([0, 0, 0])
  for (const row of search.results().rows) {
    const remaining = row.cards.reduce((n, c) => n + c.win, 0)
    assert.ok(Math.abs(remaining + 1 + 10 * row.exact - row.score) < 1e-10)
    assert.ok(row.cards.every((c) => c.win + c.trumped <= 1 + 1e-10))
    assert.ok(row.cards.every((c) => c.trumped > 0))
  }
})

test('the coach distinguishes a win under modeled play from a guarantee', () => {
  const known = [
    [0, 4],
    [1, 5],
  ]
  const view = {
    phase: 'play',
    me: 0,
    turn: 0,
    size: 2,
    hand: known[0],
    known,
    trick: [],
    played: [],
    calls: [1, 1],
    scores: [0, 0],
    won: [0, 0],
  }
  const search = createSearch(view, [null, null])
  search.add([0, 0])
  const row = search.results().rows.find((r) => r.action === 0)
  assert.equal(row.exact, 1)
  assert.equal(row.ending.canForce, false)
  assert.equal(row.ending.min, 0)
  assert.equal(row.ending.max, 1)
  assert.deepEqual(row.ending.line, [0, 5, 1, 4])
})

test('suit coverage counts dead slots and honors the selected perspective', () => {
  const view = { phase: 'call', size: 2, me: 0, hand: [38, 37], calls: [null, null] }
  const heart = suitCoverage(view).find((r) => r.suit === 2)
  // With 11 hearts unseen in 50 cards, only two of the slots are in play.
  assert.ok(Math.abs(heart.one - (1 - (39 * 38) / (50 * 49))) < 1e-12)
  assert.ok(Math.abs(heart.two - (11 * 10) / (50 * 49)) < 1e-12)
  const open = suitCoverage({ ...view, known: [view.hand, [26, 27]] })
  assert.deepEqual(
    open.find((r) => r.suit === 2),
    { suit: 2, one: 1, two: 1 },
  )
  assert.deepEqual(
    open.find((r) => r.suit === 3),
    { suit: 3, one: 0, two: 0 },
  )
  const full = suitCoverage({
    hand: [43, 38, 37, 33, 26, 25, 21, 15, 14, 6, 5, 1, 0],
    size: 13,
    calls: [null, null, null, null],
  })
  assert.ok(Math.abs(full.find((r) => r.suit === 2).two - 0.6728415222) < 1e-9)
})
