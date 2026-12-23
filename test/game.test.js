import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../game.js'
import { deck, legal, points, winner, leader, suit } from '../public/rules.js'
import { analyze, bidWeight, botMove, sampler, seeded, voids } from '../public/model.js'

test('follow suit, trump, aces high, off-suit discards, random ties', () => {
  const trick = (cards) => cards.map((card, seat) => ({ seat, card }))
  assert.deepEqual(legal([0, 1, 51], trick([12])), [0, 1])
  assert.deepEqual(legal([13, 51], trick([12])), [13, 51])
  assert.equal(winner(trick([0, 12, 38])).seat, 1)
  assert.equal(winner(trick([12, 39, 38])).seat, 1)
  assert.equal(winner(trick([40, 51, 50])).seat, 1)
  assert.equal(
    leader([4, 2, 4], () => 0),
    0,
  )
  assert.equal(
    leader([4, 2, 4], () => 0.99),
    2,
  )
  assert.deepEqual([points(2, 2), points(2, 4), points(2, 0), points(0, 0)], [12, 4, 0, 10])
})

test('hidden calls, private hands, illegal actions and trick winner leads', () => {
  const g = new Game(3)
  g.hands = [
    [1, 40],
    [12, 51],
    [13, 39],
  ]
  g.call(0, 2)
  assert.deepEqual(g.view(1).calls, [null, null, null])
  assert.equal(g.view(1).known, undefined)
  assert.deepEqual(g.view(1).hand, [12, 51])
  assert.throws(() => g.call(0, 1))
  for (const v of [-1, 18, null, 0.3, '2']) assert.throws(() => g.call(1, v))
  g.call(1, 0)
  g.call(2, 1)
  assert.deepEqual(g.view(1).calls, [2, 0, 1])
  assert.equal(g.turn, 0)
  assert.throws(() => g.play(1, 12))
  assert.throws(() => g.play(0, 12))
  g.play(0, 1)
  assert.throws(() => g.play(1, 51))
  g.play(1, 12)
  g.play(2, 39)
  assert.equal(g.phase, 'trick')
  g.collect()
  assert.equal(g.turn, 2)
  assert.deepEqual(g.won, [0, 0, 1])
  assert.deepEqual(g.history[0].before.known[0], [1, 40])
})

test('playoffs only include tied leaders and preserve scoreboard seats', () => {
  const g = new Game(3)
  g.results = Array(g.rounds - 1).fill({})
  g.size = 1
  g.scores = [1, 0, 0]
  g.hands = [[0], [1], [51]]
  g.call(0, 1)
  g.call(1, 1)
  g.call(2, 0)
  while (g.phase === 'play') g.play(g.turn, g.hands[g.turn][0])
  g.collect()
  assert.deepEqual(g.scores, [1, 0, 1])
  g.nextRound()
  assert.deepEqual(g.active, [0, 2])
  assert.equal(g.view(-1).hand.length, 0)
  g.hands = [[0], [51]]
  g.call(0, 0)
  g.call(1, 1)
  g.play(1, 51)
  g.play(0, 0)
  g.collect()
  assert.equal(g.phase, 'over')
  assert.deepEqual(g.finalists, [2])
  assert.deepEqual(g.scores, [11, 0, 12])
})

test('complete games for all table sizes, including blind cards, replay and scoring', () => {
  for (let n = 2; n <= 10; n++) {
    const g = new Game(n)
    const total = Math.floor(52 / n)
    for (let size = total; size >= 1; size--) {
      assert.equal(new Set(g.hands.flat()).size, n * size)
      assert.ok(g.hands.every((hand) => hand.length === size))
      const levels = g.active.map((i) => (i % 2 ? 'Easy' : 'Medium'))
      for (let i = 0; i < n; i++) g.call(i, botMove(g.view(i), levels))
      for (let j = 0; j < size; j++) {
        for (let k = 0; k < n; k++) {
          const me = g.turn
          const v = g.view(me)
          if (k === 1 && j === size - 1) {
            const sampled = sampler(v)(seeded(513))
            assert.deepEqual(
              sampled.map((h) => h.length),
              g.hands.map((h) => h.length),
            )
          }
          g.play(me, botMove(v, levels))
        }
        g.collect()
      }
      assert.equal(
        g.won.reduce((a, b) => a + b),
        size,
      )
      assert.equal(g.results.length, total - size + 1)
      if (size > 1) g.nextRound()
    }
    assert.equal(g.history.length, (n * total * (total + 3)) / 2)
    for (let i = 0; i < n; i++)
      assert.equal(
        g.scores[i],
        g.results.reduce((sum, r) => sum + r.earned[i], 0),
      )
  }
})

test('personal analysis respects known voids, never reuses seen cards, and leaves blind cards', () => {
  const view = {
    size: 3,
    hand: [1, 2],
    me: 0,
    played: [
      { seat: 0, card: 0 },
      { seat: 1, card: 39 },
      { seat: 2, card: 8 },
    ],
    trick: [
      { seat: 1, card: 40 },
      { seat: 2, card: 14 },
    ],
    calls: [1, 1, 0],
  }
  assert.deepEqual(voids(view), [new Set(), new Set([0]), new Set([3])])
  const draw = sampler(view)
  const random = seeded(385)
  for (let i = 0; i < 250; i++) {
    const hands = draw(random)
    assert.notEqual(suit(hands[1][0]), 0)
    assert.notEqual(suit(hands[2][0]), 3)
    assert.equal(new Set([...hands.flat(), 0, 39, 8, 40, 14]).size, 9)
  }
})

test('deterministic final play can prioritize denying a bonus over personal points', () => {
  const v = {
    size: 2,
    me: 0,
    hand: [1, 51],
    known: [[1, 51], [27], [13]],
    calls: [1, 1, 1],
    scores: [12, 13, 0],
    won: [0, 0, 0],
    trick: [
      { seat: 1, card: 26 },
      { seat: 2, card: 14 },
    ],
    turn: 0,
    phase: 'play',
    played: [],
  }
  // Winning both tricks denies the leader an exact call. Splitting gives both 11 points.
  const rows = analyze(v, [null, null, null], 30, seeded(2), Array(30).fill([0, 0, 0]))
  assert.equal(rows.length, 2)
  for (const row of rows) {
    assert.ok(Math.abs(row.equity.reduce((a, b) => a + b) - 1) < 1e-9)
    assert.ok(row.exact >= 0 && row.exact <= 1)
  }
  assert.equal(rows[0].action, 51)
  assert.equal(rows[0].win, 1)
  assert.equal(rows[0].score, 2)
  assert.equal(rows[1].win, 0)
  assert.equal(rows[1].score, 11)
})

test('all-hands estimates use actual cards while personal estimates sample unseen cards', () => {
  const v = {
    size: 1,
    me: 0,
    hand: [39],
    known: [[39], [51]],
    calls: [1, 1],
    scores: [0, 0],
    won: [0, 0],
    trick: [],
    turn: 0,
    phase: 'play',
    played: [],
  }
  const open = analyze(v, [null, null], 128, seeded(3))[0]
  assert.equal(open.win, 0)
  assert.equal(open.exact, 0)
  const personal = { ...v }
  delete personal.known
  const draw = sampler(personal)
  const random = seeded(3)
  const wins = Array.from({ length: 5000 }, () => draw(random)[1][0] < 39).filter(Boolean)
  // Without conditioning on bids, only the twelve larger spades beat a led two.
  assert.ok(Math.abs(wins.length / 5000 - 39 / 51) < 0.02)
  let total = 0,
    winning = 0
  for (const c of deck) {
    if (c === 39) continue
    const weight = bidWeight([[39], [c]], [[], []], personal.calls, [null, null], 0)
    if (c < 39) winning += weight
    total += weight
  }
  const estimate = analyze(personal, [null, null], 10000, seeded(3))[0]
  assert.ok(winning / total < 39 / 51)
  assert.ok(Math.abs(estimate.win - winning / total) < 0.02)
  assert.equal(estimate.win, estimate.exact)
  assert.deepEqual(v.known, [[39], [51]])
})

test('hard CPU decisions stay legal throughout a deal with blind cards', () => {
  const game = new Game(5)
  const levels = game.active.map(() => 'Hard')
  for (const seat of game.active) game.call(seat, botMove(game.view(seat), levels))
  while (game.phase !== 'round') {
    if (game.phase === 'trick') game.collect()
    else game.play(game.turn, botMove(game.view(game.turn), levels))
  }
  assert.equal(game.results.length, 1)
})
