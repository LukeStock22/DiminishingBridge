import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { AccountAnalysis } from '../account-analysis.js'
import { Game } from '../game.js'
import { legal } from '../public/rules.js'
import { GameStore } from '../storage.js'
import { RecordBook, careerBoards, gameRecord } from '../records.js'
import { busiestSize, recordList } from '../public/records.js'
import { publicName } from '../auth.js'

const everyone = (count) => Array.from({ length: count }, (_, i) => i)
function round(count, assisted, exact = []) {
  const calls = Array(count).fill(1)
  return { active: everyone(count), calls, won: calls.map((_, i) => (exact.includes(i) ? 1 : 0)), assisted }
}
function finished({ scores, results, cpus = [], cutoffs = null, prefix = 'user' }) {
  return {
    format: 1, gameOwnerCutoffs: cutoffs,
    players: scores.map((_, i) => ({ name: 'Seat ' + i, level: cpus.includes(i) ? 'Medium' : undefined, userId: prefix + i })),
    game: { active: everyone(scores.length), hands: [], history: [], results, scores, phase: 'over' },
  }
}

test('a game counts only when every round is known to have had live analysis off for that seat', () => {
  const clean = finished({ scores: [30, 20], results: [round(2, [false, true], [0]), round(2, [false, false], [0, 1])] })
  assert.deepEqual(gameRecord(clean, 0), { team: false, hidden: false, seatName: 'Seat 0', players: 2, cpus: 0, points: 30, exact: 2, rounds: 2, twoWay: false, clean: true })
  assert.equal(gameRecord(clean, 1).clean, false, 'one round with analysis rules the game out')
  const older = finished({ scores: [30, 20], results: [round(2, [false, false]), round(2, undefined)] })
  assert.equal(gameRecord(older, 0).clean, false, 'a round without the field is unknown')
  const replaced = finished({ scores: [30, 20], results: [round(2, [false, false])], cutoffs: [4, null] })
  assert.equal(gameRecord(replaced, 0).clean, false)
  assert.equal(gameRecord(replaced, 1).clean, true)
  const playoff = finished({ scores: [30, 20, 30], results: [round(3, [false, false, false]), { active: [0, 2], calls: [1, 0], won: [1, 0], assisted: [false, true] }] })
  assert.deepEqual([0, 1, 2].map((seat) => gameRecord(playoff, seat).clean), [true, true, false])
  assert.deepEqual([0, 1].map((seat) => gameRecord(playoff, seat).rounds), [2, 1])
})

test('records rank clean games by table size, and keep CPU games behind the toggle', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args) }
  const store = new GameStore({}, pool)
  await store.initialize()
  await db.query(`CREATE TABLE bridge_game_analysis (game_id uuid NOT NULL, player_id text NOT NULL, version integer NOT NULL,
    result jsonb NOT NULL, PRIMARY KEY (game_id, player_id, version))`)
  const scheduled = []
  const book = new RecordBook(store, { schedule: (...args) => scheduled.push(args) })
  await book.initialize()
  const { gzipSync } = await import('node:zlib')
  async function archive(saved, owners, losses) {
    const id = randomUUID()
    await db.query('INSERT INTO bridge_game_archives (game_id, room_code, snapshot) VALUES ($1, $2, $3)', [id, 'ABC234', gzipSync(JSON.stringify(saved))])
    for (const [seat, owner] of owners.entries()) {
      if (!owner) continue
      await db.query('INSERT INTO bridge_game_players (game_id, player_id, seat) VALUES ($1, $2, $3)', [id, owner, seat])
      if (losses) await db.query('INSERT INTO bridge_game_analysis VALUES ($1, $2, 1, $3)', [id, owner,
        { call: { count: 4, loss: losses[seat] }, play: { count: seat ? 0 : 3, loss: 0.02 } }])
    }
    return id
  }
  const off = (count) => [round(count, Array(count).fill(false), [0])]
  for (let i = 0; i < 6; i++) await archive(finished({ scores: [50 + i, 40], results: off(2) }), ['ann', 'bob'], [0.1, 0.1004])
  await archive(finished({ scores: [90, 10, 10], results: off(3), cpus: [1, 2] }), ['ann', null, null], [0.01])
  await archive(finished({ scores: [999, 40], results: [round(2, undefined)] }), ['ann', 'bob'], [0, 0])
  const waiting = await archive(finished({ scores: [1, 2], results: off(2) }), ['ann', null])
  await book.remember('ann', 'ann.smith')

  const humans = await book.top('ann', false)
  assert.deepEqual(Object.keys(humans.points), ['2'])
  assert.deepEqual(humans.points[2].map((row) => row.value), [55, 54, 53, 52, 51])
  assert.deepEqual([humans.points[2][0].name, humans.points[2][0].you, humans.points[2][0].rank], ['ann.smith', true, 1])
  assert.equal(JSON.stringify(humans).includes('player_id'), false)
  assert.equal(humans.calls[2][0].value, 1)
  assert.equal(humans.calls[2][0].rank, humans.calls[2][4].rank, 'equal scores share a rank')
  assert.deepEqual(new Set(humans.bidding.map((row) => row.value)), new Set([90]))
  assert.equal(humans.bidding.length, 5)
  assert.equal(humans.cardPlay.every((row) => row.you), true, 'a player with no scored choices has no accuracy')
  assert.equal(humans.pending, 1)
  assert.deepEqual(scheduled, [[waiting, 'ann', 0]])

  // Seven clean games for ann, six for bob. The game against CPUs only counts with the switch on.
  assert.deepEqual(humans.career.points.map((row) => [row.name, row.value, row.games, row.you]),
    [['ann.smith', 316, 7, true], ['Seat 1', 240, 6, false]])
  assert.deepEqual(humans.career.bidding.map((row) => [row.value, row.games]), [[90, 6], [90, 6]])
  assert.deepEqual(humans.career.cardPlay.map((row) => row.name), ['ann.smith'])
  assert.deepEqual(humans.career.sizes[2].points, humans.career.points)
  assert.equal(humans.career.sizes[3], undefined)
  const all = await book.top('bob', true)
  assert.deepEqual(all.points[3].map((row) => [row.value, row.you]), [[90, false]])
  assert.equal(all.bidding[0].value, 99)
  assert.equal(all.career.points[0].value, 406)
  assert.equal(all.career.bidding[0].value, 91.3)
  // The one 3-player game joins the total but is too few for a record of its own.
  assert.equal(all.career.sizes[2].points[0].value, 316)
  assert.equal(all.career.sizes[2].bidding[0].value, 90)
  assert.deepEqual([all.career.sizes[3].games, all.career.sizes[3].points], [0, []])
  assert.equal((await book.top('ann', true)).career.sizes[3].games, 1)
  assert.equal((await db.query('SELECT count(*)::int AS n FROM bridge_game_records')).rows[0].n, 16)
})

test('record names never show a full email and are escaped in the page', () => {
  assert.equal(publicName({ name: '', email: 'sam@example.com' }), 'sam')
  assert.equal(publicName({ name: 'sam@example.com' }), 'sam')
  const escape = (text) => text.replaceAll('<', '&lt;')
  const html = recordList('Points', [{ rank: 1, name: '<b>', value: 5, you: true }], (row) => row.value, () => '', escape)
  assert.match(html, /class="you"/)
  assert.doesNotMatch(html, /<strong><b>/)
  assert.match(recordList('Points', undefined), /No records yet/)
  assert.equal(busiestSize({}), 4)
  assert.equal(busiestSize({ 3: [1], 6: [1, 2] }), 6)
})

test('a real finished game reaches the record book with its accuracy', { timeout: 60000 }, async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const query = (...args) => db.query(...args)
  const store = new GameStore({}, { query, connect: async () => ({ query, release() {} }) })
  await store.initialize()
  const analysis = new AccountAnalysis(store)
  await analysis.initialize()
  const book = new RecordBook(store, analysis)
  await book.initialize()

  const game = new Game(10)
  while (game.phase !== 'over') {
    if (game.phase === 'round') game.nextRound()
    game.assist(1)
    while (game.phase === 'call') game.call(game.calls.indexOf(null), 0)
    while (['play', 'trick'].includes(game.phase)) {
      if (game.phase === 'trick') game.collect()
      else game.play(game.turn, legal(game.hands[game.turn], game.trick)[0])
    }
  }
  const owners = game.scores.map((_, i) => (i < 2 ? 'user' + i : null))
  const players = game.scores.map((_, i) => ({ name: 'P' + i, avatar: i, token: 't' + i, userId: owners[i] ?? undefined }))
  await store.save({ code: 'ABC234', players, host: players[0], version: 1, updated: Date.now(), gameId: randomUUID(), gameOwners: owners, gameOwnerCutoffs: owners.map(() => null), game })

  assert.equal((await book.top('user0', false)).pending, 1)
  while (analysis.pending.size) await new Promise((resolve) => setTimeout(resolve, 50))
  const records = await book.top('user0', false)
  assert.equal(records.pending, 0)
  assert.deepEqual(records.points[10].map((row) => [row.name, row.value, row.you]), [['P0', game.scores[0], true]])
  assert.equal(records.calls[10][0].value, game.results.filter((r) => r.won[r.active.indexOf(0)] === 0 && r.active.includes(0)).length)
  assert.equal(records.bidding.length, 1)
  assert.ok(Number.isFinite(records.bidding[0].value) && records.bidding[0].value <= 100)
})

test('career records need five games in each measure and share ranks on a tie', () => {
  const player = (id, games, extra = {}) => ({ player_id: id, name: id, games, points: games * 50, exact: games * 4, rounds: games * 10,
    bidding: 90, bidding_games: games, card_play: 80, card_play_games: games, ...extra })
  const career = careerBoards([player('ann', 5), player('bob', 4, { points: 9999, exact: 40 }), player('cat', 8, { bidding: 95.04, bidding_games: 4 }),
    player('dan', 5, { exact: 30 })], 'bob')
  assert.deepEqual(career.points.map((row) => [row.name, row.value, row.rank]), [['cat', 400, 1], ['ann', 250, 2], ['dan', 250, 2]])
  assert.deepEqual(career.calls.map((row) => [row.name, row.value]), [['dan', 60], ['cat', 40], ['ann', 40]])
  assert.deepEqual(career.bidding.map((row) => row.name), ['ann', 'dan'], 'four analyzed games are not enough for an average')
  assert.equal(career.games, 4)
  assert.equal(JSON.stringify(career).includes('player_id'), false)
})

test('collaborative games have their own section, with one line per game', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const store = new GameStore({}, { query: (...args) => db.query(...args) })
  await store.initialize()
  await db.query(`CREATE TABLE bridge_game_analysis (game_id uuid NOT NULL, player_id text NOT NULL, version integer NOT NULL,
    result jsonb NOT NULL, PRIMARY KEY (game_id, player_id, version))`)
  const scheduled = []
  const book = new RecordBook(store, { schedule: (...args) => scheduled.push(args) })
  await book.initialize()
  const { gzipSync } = await import('node:zlib')
  async function archive(made, extra = {}) {
    const id = randomUUID()
    const saved = finished({ scores: [made, made, made], results: Array.from({ length: 17 }, () => round(3, [false, false, false])) })
    Object.assign(saved.game, { team: true, rounds: 17, sizes: Array.from({ length: 17 }, (_, i) => 17 - i) }, extra)
    await db.query('INSERT INTO bridge_game_archives (game_id, room_code, snapshot) VALUES ($1, $2, $3)', [id, 'ABC234', gzipSync(JSON.stringify(saved))])
    for (const [seat, owner] of ['ann', 'bob'].entries()) await db.query('INSERT INTO bridge_game_players (game_id, player_id, seat) VALUES ($1, $2, $3)', [id, owner, seat])
  }
  for (const made of [3, 9, 9, 5, 4, 1]) await archive(made)
  await archive(17, { secret: true })
  await book.remember('ann', 'ann.smith')
  const records = await book.top('ann', true)
  assert.deepEqual([{ ...records.points }, records.career.games, records.pending, scheduled], [{}, 0, 0, []], 'the other boards ignore them')
  const { oneWay, twoWay, career } = records.together
  assert.deepEqual({ ...twoWay }, {})
  assert.deepEqual(oneWay[3].map((row) => [row.rank, row.value, row.rounds]), [[1, 9, 17], [1, 9, 17], [3, 5, 17], [4, 4, 17], [5, 3, 17]])
  assert.deepEqual([oneWay[3][0].names, oneWay[3][0].guests, oneWay[3][0].you], [['ann.smith', 'Seat 1'], 1, true])
  assert.deepEqual(career.made.map((row) => [row.name, row.value, row.games]), [['ann.smith', 30.4, 6], ['Seat 1', 30.4, 6]])
  assert.equal(JSON.stringify(records).includes('player_id'), false)
  assert.deepEqual((await store.listArchives('ann')).map((row) => [row.team, row.made, row.rounds, row.players]).filter((row) => row[1] === 9)[0], [true, 9, 17, 3])
})

test('hidden trump games have their own section and never reach the other records', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const store = new GameStore({}, { query: (...args) => db.query(...args) })
  await store.initialize()
  await db.query(`CREATE TABLE bridge_game_analysis (game_id uuid NOT NULL, player_id text NOT NULL, version integer NOT NULL,
    result jsonb NOT NULL, PRIMARY KEY (game_id, player_id, version))`)
  const scheduled = []
  const book = new RecordBook(store, { schedule: (...args) => scheduled.push(args) })
  await book.initialize()
  const { gzipSync } = await import('node:zlib')
  async function archive(points, { cpus = [], cutoffs, assisted = false, ...extra } = {}) {
    const id = randomUUID()
    const saved = finished({ scores: [points, 5, 5], cpus, cutoffs, results: [round(3, [assisted, assisted, assisted], [0]), round(3, [assisted, assisted, assisted])] })
    Object.assign(saved.game, { secret: true }, extra)
    await db.query('INSERT INTO bridge_game_archives (game_id, room_code, snapshot) VALUES ($1, $2, $3)', [id, 'ABC234', gzipSync(JSON.stringify(saved))])
    await db.query('INSERT INTO bridge_game_players (game_id, player_id, seat) VALUES ($1, $2, 0)', [id, 'ann'])
    return id
  }
  for (const points of [10, 20, 30, 40]) await archive(points)
  const first = await archive(50, { cpus: [1, 2] })
  await archive(60, { sizes: [2, 1, 2] })
  await archive(900, { team: true })
  await archive(901, { assisted: true })
  await archive(902, { cutoffs: [4, null, null] })
  await archive(7, { secret: false })

  const people = await book.top('ann', false)
  assert.deepEqual(people.hiddenTrump.oneWay.points[3].map((row) => [row.rank, row.value, row.you]), [[1, 40, true], [2, 30, true], [3, 20, true], [4, 10, true]])
  assert.deepEqual(people.hiddenTrump.twoWay.points[3].map((row) => row.value), [60])
  assert.deepEqual([people.hiddenTrump.oneWay.calls[3][0].value, people.hiddenTrump.oneWay.calls[3][0].rounds], [1, 2])
  assert.deepEqual(people.hiddenTrump.career.points.map((row) => [row.value, row.games]), [[160, 5]])
  const all = await book.top('ann', true)
  assert.equal(all.hiddenTrump.oneWay.points[3][0].value, 50)
  assert.deepEqual([all.hiddenTrump.career.points[0].value, all.hiddenTrump.career.calls[0].value], [210, 50])
  // Only the normal game is in the main records, on Account and in line for analysis.
  assert.deepEqual([all.points[3].map((row) => row.value), all.career.games, all.pending], [[7], 1, 1])
  assert.equal((await book.account('ann')).counted, 1)
  assert.equal(new Set(scheduled.map(([id]) => id)).size, 1)
  assert.equal(JSON.stringify(all).includes('player_id'), false)

  // A game saved by the version before this section is read once more. Older ones can't be hidden trump.
  await db.query('UPDATE bridge_game_records SET hidden = NULL')
  await db.query("UPDATE bridge_game_records SET finished_at = '2026-12-30' WHERE game_id <> $1", [first])
  await book.initialize()
  const { rows } = await db.query('SELECT game_id, hidden FROM bridge_game_records WHERE hidden IS DISTINCT FROM false')
  assert.deepEqual(rows, [{ game_id: first, hidden: null }])
  await book.sync()
  assert.equal((await db.query('SELECT hidden FROM bridge_game_records WHERE game_id = $1', [first])).rows[0].hidden, true)
})
