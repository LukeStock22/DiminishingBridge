import test from 'node:test'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { roundSizes } from '../public/rules.js'
import { Game } from '../game.js'
import { GameStore, restoreRoom, roomSnapshot } from '../storage.js'
import { dailyHands } from '../public/daily.js'
import { scoreDaily } from '../daily-authority.js'

function room() {
  const players = [
    { name: 'Player', level: null, avatar: 0, analysis: false, token: 'private-seat-token', ws: { socket: true } },
    { name: 'CPU', level: 'Medium', strategy: 'Medium', avatar: 1, analysis: true, token: 'bot-token', ws: null },
  ]
  return { code: 'ABC234', open: false, players, host: players[0], version: 3, updated: Date.now(), gameId: randomUUID(), game: new Game(2) }
}

test('a restored table preserves its game and seat identity but not live sockets or timers', () => {
  const original = room()
  original.players[0].userId = 'verified-user'
  original.timer = { notSerializable: 1n }
  original.pendingCalls = new Map([[1, {}]])
  original.game.call(0, 0)
  const snapshot = roomSnapshot(original)
  assert.equal(snapshot.players[0].ws, undefined)
  assert.equal(snapshot.timer, undefined)
  assert.equal(snapshot.pendingCalls, undefined)
  const restored = restoreRoom(snapshot)
  assert.equal(restored.host, restored.players[0])
  assert.equal(restored.players[0].ws, null)
  assert.equal(restored.players[0].token, original.players[0].token)
  assert.deepEqual(restored.game.view(0), original.game.view(0))
  restored.game.call(1, 0)
  assert.equal(restored.game.phase, 'play')
  assert.throws(() => restoreRoom({ ...snapshot, code: '../bad' }), /Invalid saved table/)
})

test('Postgres commits rooms and immutable completed games, and rejects stale revisions', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: (...args) => db.query(...args), release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  const original = room()
  original.players[0].userId = 'verified-user'
  assert.equal(await store.exists(original.code), false)
  await store.save(original)
  assert.equal(await store.exists(original.code), true)
  assert.deepEqual(await store.activeRooms('verified-user'), [{ code: original.code, players: 2, round: 1, rounds: 26, sizes: roundSizes('down', 2), phase: 'call' }])
  assert.deepEqual(await store.activeRooms('another-user'), [])
  const stale = await store.load(original.code)
  const restored = await store.load(original.code)
  assert.deepEqual(restored.game.view(0), original.game.view(0))
  restored.game.call(0, 0)
  await store.save(restored)
  await assert.rejects(store.save(stale), /Stale table revision/)
  const finishedId = restored.gameId
  restored.game.phase = 'over'
  restored.game.scores = [40, 52]
  await store.save(restored)
  assert.deepEqual(await store.activeRooms('verified-user'), [])
  restored.game = new Game(2)
  restored.gameId = randomUUID()
  await store.save(restored)
  const archived = await db.query('SELECT game_id FROM bridge_game_archives')
  assert.deepEqual(archived.rows.map((row) => row.game_id), [finishedId])
  const [listed, ...others] = await store.listArchives('verified-user')
  assert.equal(others.length, 0)
  assert.deepEqual([listed.place, listed.players, listed.points], [2, 2, 40])
  assert.equal((await store.loadArchive(finishedId, 'verified-user')).seat, 0)
  assert.equal(await store.loadArchive(finishedId, 'another-user'), null)
  assert.equal((await store.load(original.code)).gameId, restored.gameId)
})

test('daily attempts enforce one run per identity and server-timed bids', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: (...args) => db.query(...args), release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  const day = '2026-12-25', player = 'verified-identity'
  const [hands, concurrent] = await Promise.all([store.dailyDeals(day), new GameStore({}, pool).dailyDeals(day)])
  assert.deepEqual(concurrent, hands)
  assert.notDeepEqual(hands, dailyHands(day))
  assert.deepEqual(await new GameStore({}, pool).dailyDeals(day), hands)
  assert.equal((await store.dailyAttempt(player, day, 'Player')).state.bids.length, 0)
  assert.equal((await store.startDailyHand(player, day, 1000)).value, 16000)
  assert.equal((await store.startDailyHand(player, day, 2000)).value, 16000)
  await assert.rejects(store.submitDaily(player, day, 0, hands[0].size + 1, 3000), /unavailable/)
  assert.equal((await store.submitDaily(player, day, 0, 0, 3000)).value, 0)
  await assert.rejects(store.submitDaily(player, day, 0, 0, 3000), /unavailable/)
  assert.deepEqual((await store.dailyAttempt(player, day, 'Changed')).state.bids, [0])
  for (let i = 1; i < hands.length; i++) {
    await store.startDailyHand(player, day, i * 20000)
    await store.submitDaily(player, day, i, 0, i * 20000 + (i === 1 ? 15000 : 100))
  }
  const attempt = await store.dailyAttempt(player, day, 'Player')
  assert.equal(attempt.state.bids[1], null)
  const score = scoreDaily(hands, attempt.state.bids, 8)
  assert.equal(await store.finishDaily(player, day, score), true)
  assert.equal(await store.finishDaily(player, day, { ...score, total: 99999 }), false)
  const { rows: leaderboard } = await store.dailyLeaderboard(day, player)
  assert.equal(leaderboard.length, 1)
  assert.equal(leaderboard[0].display_name, 'Player')
  assert.equal(leaderboard[0].score, score.total)
  await store.dailyAttempt(player, day, 'Renamed')
  assert.equal((await store.dailyLeaderboard(day)).rows[0].display_name, 'Renamed')
  // Later finishers move the standing, equal scores share it, and nobody's id is returned.
  for (const [id, points] of [['ahead', 9999], ['tied', score.total], ['behind', -1]])
    await db.query(`INSERT INTO bridge_daily_attempts (player_id, day, display_name, state, result, score, completed_at)
      VALUES ($1, $2, $1, '{}', '{}', $3, now())`, [id, day, points])
  const later = await store.dailyLeaderboard(day, player)
  assert.deepEqual([later.rank, later.players], [2, 4])
  assert.deepEqual(later.rows.map((row) => row.rank), [1, 2, 2, 4])
  assert.ok(later.rows.every((row) => !('player_id' in row)))
  // Stepping between days skips one that was opened but never finished.
  assert.deepEqual([later.previous, later.next], [null, null])
  const add = (when, result) => db.query(`INSERT INTO bridge_daily_attempts (player_id, day, display_name, state, result, score, completed_at)
    VALUES ('ahead', $1, 'ahead', '{}', $2, 5, now())`, [when, result])
  await add('2020-01-01', '{}')
  await add('2020-01-02', null)
  await add('2020-01-03', '{}')
  const between = await store.dailyLeaderboard('2020-01-01')
  assert.deepEqual([between.previous, between.next, between.players], [null, '2020-01-03', 1])
  await db.query("DELETE FROM bridge_daily_attempts WHERE day < '2021'")
  assert.equal((await store.dailyAttempt(player, day, 'Player')).result.total, score.total)

  const legacyDay = '2026-12-24'
  await store.dailyAttempt(player, legacyDay, 'Player')
  await store.updateDaily(player, legacyDay, (state) => state.bids.push(0))
  assert.deepEqual(await store.dailyDeals(legacyDay), dailyHands(legacyDay))
})

test('a database that drops an idle connection does not stop the server', async (t) => {
  // Speaks just enough of the Postgres protocol to answer once and then hang up.
  const message = (type, body) => {
    const head = Buffer.alloc(5)
    head.write(type)
    head.writeInt32BE(body.length + 4, 1)
    return Buffer.concat([head, body])
  }
  const ready = message('Z', Buffer.from('I'))
  let connections = 0
  const database = createServer((socket) => {
    connections++
    socket.on('error', () => {})
    socket.once('data', () => {
      socket.write(Buffer.concat([message('R', Buffer.alloc(4)), ready]))
      socket.on('data', () => {
        socket.write(Buffer.concat([message('C', Buffer.from('SELECT 0\0')), ready]))
        setTimeout(() => socket.destroy(), 20)
      })
    })
  })
  await new Promise((resolve) => database.listen(0, '127.0.0.1', resolve))
  const store = new GameStore({ connectionString: `postgresql://u@127.0.0.1:${database.address().port}/d?sslmode=disable` })
  t.after(async () => { await store.close(); database.close() })
  await store.pool.query('SELECT 1')
  await new Promise((resolve) => setTimeout(resolve, 150))
  // Without the listener the test process itself would have stopped by now.
  await store.pool.query('SELECT 1')
  assert.equal(connections, 2)
})

test('a save is tried again after a short outage, and a save that did land is not mistaken for a conflict', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  let fail = () => false, released = []
  const pool = { query: (...args) => db.query(...args), connect: async () => {
    if (fail('connect')) throw Error('offline')
    return { release: (broken) => released.push(Boolean(broken)), async query(...args) {
      if (fail(args[0]) === 'before') throw Error('dropped')
      const result = await db.query(...args)
      if (fail(args[0]) === 'after') throw Error('dropped')
      return result
    } }
  } }
  const store = new GameStore({}, pool)
  await store.initialize()
  const table = room()
  let left = 2
  fail = (sql) => sql === 'connect' && left-- > 0
  await store.save(table, [1, 1, 1])
  assert.equal(table.persistenceRevision, 1)
  // The database commits, then the connection drops before the reply.
  let once = true, seen = 0
  fail = (sql) => (sql === 'COMMIT' && once && ++seen === 2 ? ((once = false), 'after') : false)
  released = []
  await store.save(table, [1, 1])
  assert.equal(table.persistenceRevision, 2)
  assert.deepEqual(released, [true, false])
  // A conflict with a newer save still stops at once.
  const other = await store.load(table.code)
  fail = () => false
  await store.save(table)
  await assert.rejects(store.save(other, [1, 1]), /Stale table revision/)
  // An outage that outlasts every attempt is reported.
  let tries = 0
  fail = (sql) => sql === 'connect' && Boolean(++tries)
  await assert.rejects(store.save(table, [1, 1]), /offline/)
  assert.equal(tries, 3)
  assert.equal(table.persistenceRevision, 3)
})
