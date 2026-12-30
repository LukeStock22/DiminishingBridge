import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { PGlite } from '@electric-sql/pglite'
import { Game } from '../game.js'
import { botMove, createSearch, futureScores, liveDecision, seeded, simulateRounds, simulateSizes } from '../public/model.js'
import { forecastSearch } from '../public/forecast.js'
import { gameOdds, oddsMoments } from '../public/game-odds.js'
import { gameShareText } from '../public/game-share.js'
import { orderChoice } from '../public/quick-start.js'
import { blunderLimit, reviewer } from '../public/review.js'
import { laterSizes, orderOf, roundOrders, roundSizes, twoWay } from '../public/rules.js'
import { RecordBook, gameRecord } from '../records.js'
import { GameStore, restoreRoom, roomSnapshot } from '../storage.js'

const orders = Object.keys(roundOrders)
const blank = (n) => Array(n).fill(null)

function playRound(game, levels, random) {
  while (!['round', 'over'].includes(game.phase)) {
    if (game.phase === 'call') game.calls.forEach((_, seat) => game.call(seat, botMove(game.view(seat), levels, random)))
    else if (game.phase === 'play') game.play(game.turn, botMove(game.view(game.turn), levels, random))
    else game.collect()
  }
}

test('each order has the right rounds and plays the turning point once', () => {
  assert.deepEqual(roundSizes('down', 10), [5, 4, 3, 2, 1])
  assert.deepEqual(roundSizes('up', 10), [1, 2, 3, 4, 5])
  assert.deepEqual(roundSizes('down-up', 10), [5, 4, 3, 2, 1, 2, 3, 4, 5])
  assert.deepEqual(roundSizes('up-down', 10), [1, 2, 3, 4, 5, 4, 3, 2, 1])
  for (const order of orders)
    for (let n = 2; n <= 10; n++) {
      const sizes = roundSizes(order, n)
      const most = Math.floor(52 / n)
      assert.equal(sizes.length, twoWay(order) ? 2 * most - 1 : most)
      assert.equal(orderOf(sizes), order)
    }
  assert.throws(() => new Game(4, seeded(1), 'sideways'))
})

test('every order plays through at every table size and only the last round can end the game', () => {
  for (const order of orders)
    for (let n = 2; n <= 10; n++) {
      const random = seeded(n * 31 + order.length)
      const game = new Game(n, random, order)
      const sizes = roundSizes(order, n)
      const levels = Array(n).fill('Random')
      for (let i = 0; i < sizes.length; i++) {
        assert.equal(game.size, sizes[i])
        assert.deepEqual(laterSizes(game.view(0)), sizes.slice(i + 1))
        playRound(game, levels, random)
        assert.deepEqual(laterSizes(game.view(0)), sizes.slice(i + 1))
        if (i < sizes.length - 1) {
          assert.equal(game.phase, 'round')
          assert.equal(game.finalists, undefined)
          game.nextRound()
        }
      }
      while (game.phase === 'round') {
        game.nextRound()
        assert.equal(game.size, 1, 'playoffs deal one card')
        assert.deepEqual(laterSizes(game.view(0)), [])
        playRound(game, Array(game.count).fill('Random'), random)
      }
      assert.equal(game.finalists.length, 1)
    }
})

test('a tie after the last round goes to playoffs until one player leads', () => {
  const game = new Game(3, seeded(1), 'up')
  game.results = Array(game.rounds - 1).fill({})
  game.size = 1
  const tie = () => {
    game.calls = Array(game.count).fill(null)
    game.hands = game.active.map((_, i) => [i])
    // The trick goes to the seat with the best diamond, so correct bids keep the scores level.
    game.scores = [5, 5, 0]
    game.active.forEach((_, i) => game.call(i, 0))
    while (game.phase === 'play') game.play(game.turn, game.hands[game.turn][0])
    game.scores = [5, 5, 0].map((n, i) => n - (game.active.includes(i) ? 0 : 0))
    game.won.forEach((w, i) => { game.scores[game.active[i]] -= w + (w ? 0 : 10) })
    game.collect()
  }
  tie()
  assert.deepEqual(game.finalists, [0, 1])
  assert.equal(game.phase, 'round')
  game.nextRound()
  assert.deepEqual([game.size, game.count], [1, 2])
  tie()
  assert.equal(game.phase, 'round', 'still level, so another playoff follows')
})

test('games saved before round orders keep counting down', () => {
  const saved = JSON.parse(JSON.stringify(new Game(4, seeded(5))))
  delete saved.sizes
  const game = Game.restore(saved, seeded(6))
  assert.deepEqual(game.sizes, roundSizes('down', 4))
  const view = game.view(0)
  const { sizes, ...older } = view
  assert.deepEqual(laterSizes(older), laterSizes(view))
})

test('simulated later rounds follow the real schedule', () => {
  assert.deepEqual(simulateSizes([3, 2, 1], 4, seeded(9)), simulateRounds(3, 1, 4, seeded(9)))
  assert.deepEqual(futureScores([3, 2, 1], blank(4), seeded(9)), futureScores(4, blank(4), seeded(9)))
  const seen = []
  simulateSizes([1, 2, 3], 4, seeded(9), ({ size }) => seen.push(size))
  assert.deepEqual(seen, [1, 2, 3])
})

test('a one-card round that is not the last keeps the forecast going', () => {
  const game = new Game(4, seeded(12), 'up')
  const view = game.view(0)
  const search = forecastSearch(view, blank(4), seeded(3))
  assert.equal(search.finished, false)
  const random = seeded(4)
  for (let i = 0; i < 64; i++) search.add(futureScores(laterSizes(view), blank(4), random))
  const result = search.results()
  assert.equal(result.remaining, 13)
  assert.equal(result.order, 'up')
  assert.ok(result.rows.every((row) => row.forecast && row.win > 0 && row.win < 1))
  game.calls.forEach((_, seat) => game.call(seat, 0))
  const open = game.view(game.turn, true)
  assert.equal(createSearch(open, blank(4)).finished, false)
  // The last round of an increasing game has nothing after it, however many cards it deals.
  assert.equal(createSearch({ ...open, sizes: [2, 1], round: 2 }, blank(4)).finished, true)
})

test('mistake limits exist for every round of every order', () => {
  for (const order of orders)
    for (let n = 2; n <= 10; n++)
      roundSizes(order, n).forEach((_, i, { length }) => {
        const limit = blunderLimit(n, length - i, order)
        assert.ok(limit > 0.03 && limit <= 0.1, `${order} ${n} ${i} ${limit}`)
        if (!i) assert.ok(limit < 0.1, 'an early round is judged more gently')
      })
})

test('reviews and the chance to win chart cover a whole two way game', () => {
  const random = seeded(77)
  const game = new Game(5, random, 'down-up')
  const levels = Array(5).fill('Medium')
  while (game.phase !== 'over') {
    playRound(game, levels, random)
    if (game.phase === 'round') game.nextRound()
  }
  const middle = game.history.find(({ before }) => before.size === 1 && before.round === 10)
  const grade = reviewer()(middle)
  assert.ok(grade.win > 0 && grade.win < 1)
  assert.ok(grade.limit < 0.1)
  const moments = oddsMoments(game.history, game.results)
  const odds = gameOdds(game.history, game.results, 24)
  const ends = moments.filter((m) => m.index === undefined)
  assert.equal(ends.length, game.results.length)
  const middleOdds = odds(ends[9])
  assert.ok(Math.max(...middleOdds) < 1, 'the one-card round in the middle settles nothing')
  for (const m of [moments[0], ends[9]]) assert.ok(Math.abs(odds(m).reduce((a, b) => a + b) - 1) < 1e-9)
  assert.equal(Math.max(...odds(ends.at(-1))), 1)
})

test('the chosen order survives a restart, and older tables count down', () => {
  const player = { name: 'Ann', token: 't' }
  const room = { code: 'ABC234', players: [player], host: player, version: 1, updated: 1, game: null, order: 'up-down' }
  const saved = JSON.parse(JSON.stringify(roomSnapshot(room)))
  assert.equal(restoreRoom(saved).order, 'up-down')
  delete saved.order
  assert.equal(restoreRoom(saved).order, 'down')
  const html = orderChoice('up', 4)
  assert.equal(html.match(/<option/g).length, 4)
  assert.match(html, /13 rounds.*value="up" selected>Increasing</s)
  assert.match(orderChoice('down-up', 4), /25 rounds/)
})

test('a shared result names the order and turns around with the rounds', () => {
  const players = [{ name: 'Ann' }, { name: 'Bob', level: 'Hard' }]
  const results = Array.from({ length: 5 }, () => ({ active: [0, 1], calls: [1, 0], won: [1, 0], earned: [11, 10] }))
  const base = { players, results, scores: [55, 50], seat: 0 }
  assert.doesNotMatch(gameShareText(base, ''), /rounds/)
  assert.match(gameShareText({ ...base, view: { sizes: [1, 2, 3, 2, 1] } }, ''), /Increasing, then decreasing rounds\nExact calls: 5 of 5\n🟩🟩🟩\n🟩🟩\n/)
})

test('two way games have their own records', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const store = new GameStore({}, { query: (...args) => db.query(...args) })
  await store.initialize()
  await db.query(`CREATE TABLE bridge_game_analysis (game_id uuid NOT NULL, player_id text NOT NULL, version integer NOT NULL,
    result jsonb NOT NULL, PRIMARY KEY (game_id, player_id, version))`)
  // A record book from before round orders gains the new column.
  await db.query(`CREATE TABLE bridge_game_records (game_id uuid NOT NULL REFERENCES bridge_game_archives(game_id), player_id text NOT NULL,
    seat integer NOT NULL, seat_name text NOT NULL, players integer NOT NULL, cpus integer NOT NULL, points integer NOT NULL,
    exact integer NOT NULL, rounds integer NOT NULL, clean boolean NOT NULL, finished_at timestamptz NOT NULL, PRIMARY KEY (game_id, player_id))`)
  const book = new RecordBook(store, { schedule() {} })
  await book.initialize()
  await book.initialize()
  async function archive(points, sizes) {
    const id = randomUUID()
    const saved = { format: 1, players: [{ name: 'Ann' }, { name: 'Bob' }], game: { sizes, scores: [points, 1],
      results: [{ active: [0, 1], calls: [1, 0], won: [1, 0], assisted: [false, false] }] } }
    await db.query('INSERT INTO bridge_game_archives (game_id, room_code, snapshot) VALUES ($1, $2, $3)', [id, 'ABC234', gzipSync(JSON.stringify(saved))])
    await db.query("INSERT INTO bridge_game_players (game_id, player_id, seat) VALUES ($1, 'ann', 0)", [id])
    await db.query('INSERT INTO bridge_game_analysis VALUES ($1, $2, 1, $3)', [id, 'ann', { call: { count: 1, loss: points / 1000 }, play: { count: 0, loss: 0 } }])
    return saved
  }
  const both = await archive(500, [1, 2, 1])
  assert.equal(gameRecord(both, 0).twoWay, true)
  for (let i = 0; i < 4; i++) await archive(400 + i, [2, 1, 2])
  for (let i = 0; i < 3; i++) await archive(100 + i, [1, 2])
  for (let i = 0; i < 2; i++) await archive(200 + i, undefined)
  const top = await book.top('ann', false)
  assert.deepEqual(top.points[2].map((row) => row.value), [201, 200, 102, 101, 100])
  assert.deepEqual(top.twoWay.points[2].map((row) => row.value), [500, 403, 402, 401, 400])
  assert.deepEqual([top.points[2][0].rank, top.twoWay.points[2][0].rank], [1, 1])
  assert.equal(top.bidding[0].value, 90)
  assert.equal(top.twoWay.bidding[0].value, 60)
  assert.equal(top.career.points[0].games, 10)
  assert.deepEqual([top.career.oneWay, top.career.twoWay].map(({ points }) => points[0].value), [704, 2106])
  assert.equal(top.career.twoWay.sizes[2].games, 5)
  assert.deepEqual(top.career.twoWay.sizes[3], undefined)
})

test('God plans for the rounds that are really left', () => {
  const decide = (order) => {
    const futures = []
    liveDecision(new Game(4, seeded(12), order).view(0), { budget: 8, futures })
    return futures
  }
  const expected = (order) => {
    const random = seeded(4928347), later = laterSizes(new Game(4, seeded(12), order).view(0))
    return Array.from({ length: 8 }, () => futureScores(later, blank(4), random))
  }
  for (const order of ['down', 'up']) assert.deepEqual(decide(order), expected(order))
  assert.notDeepEqual(decide('down'), decide('up'))
})
