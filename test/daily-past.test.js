import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { PGlite } from '@electric-sql/pglite'
import { GameStore } from '../storage.js'
import { createDailyHandler } from '../daily-api.js'
import { handCount } from '../public/daily.js'

const today = '2026-12-24', past = '2026-12-23'

test('earlier days can be practiced without touching ranks, and today stays secret', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: pool.query, release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  const hands = Array.from({ length: handCount }, (_, i) => ({ count: 3, size: 2, hand: [i, i + 13], seed: i }))
  for (const day of [today, past]) await db.query('INSERT INTO bridge_daily_deals (day, hands) VALUES ($1, $2)', [day, JSON.stringify(hands)])
  const finish = (player, day, first) => db.query(`INSERT INTO bridge_daily_attempts (player_id, day, display_name, state, result, score, completed_at)
    VALUES ($1, $2, $1, $3, $4, 630, now())`, [player, day, { day, bids: [first, ...Array(handCount - 1).fill(1)], deadline: 0 }, { total: 630 }])
  await finish('ann', past, 0)
  await finish('bob', past, 0)
  await finish('cat', past, null)
  await finish('ann', today, 2)
  // Someone still playing is not counted.
  await db.query(`INSERT INTO bridge_daily_attempts (player_id, day, display_name, state) VALUES ('dan', $1, 'dan', $2)`, [past, { day: past, bids: [2], deadline: 0 }])

  let user = null
  const handle = createDailyHandler({ store, identity: { user: async () => user }, origin: 'https://example.org', clock: () => Date.parse(today + 'T12:00:00Z') })
  async function get(url, expected = 200) {
    const req = Readable.from([])
    Object.assign(req, { method: 'GET', url, headers: {} })
    let status, data
    await handle(req, { writeHead(code) { status = code }, end(body) { data = JSON.parse(body) } })
    assert.equal(status, expected, url)
    return data
  }
  const rows = async () => (await db.query('SELECT count(*) AS n FROM bridge_daily_attempts')).rows[0].n
  const before = await rows()
  assert.deepEqual((await get('/api/daily/past')).days, [{ day: past, score: null }])
  user = { id: 'ann', email: 'ann@example.org' }
  assert.deepEqual((await get('/api/daily/past')).days, [{ day: past, score: 90 }])
  const run = await get('/api/daily/past?day=' + past)
  assert.equal(run.hands.length, handCount)
  assert.deepEqual(run.bids[0], { counts: [2, 0, 0], late: 1 })
  assert.deepEqual(run.bids[1], { counts: [0, 3, 0], late: 0 })
  // Today, the future, unknown days and anything that is not a day are refused.
  await get('/api/daily/past?day=' + today, 400)
  await get('/api/daily/past?day=2026-12-25', 400)
  await get('/api/daily/past?day=2026', 400)
  await get('/api/daily/past?day=2020-01-01', 404)
  // Anyone signed in can see an earlier day's final leaderboard, without emails or account ids.
  const final = await get('/api/daily/history?day=' + past)
  assert.equal(final.players, 3)
  assert.equal(final.rows.filter((row) => row.you).length, 1)
  assert.deepEqual(Object.keys(final.rows[0]).sort(), ['display_name', 'rank', 'score', 'you'])
  assert.equal(JSON.stringify(final).includes('@'), false)
  await get('/api/daily/history?day=2099-01-01', 400)
  await get('/api/daily/history?day=yesterday', 400)
  assert.equal(await rows(), before)
  // Before finishing today, a player sees their history but not how others bid.
  user = { id: 'bob', email: 'bob@example.org' }
  const intro = await get('/api/daily')
  assert.equal(intro.history.played, 1)
  assert.equal(intro.bids, undefined)
  user = null
  assert.equal((await get('/api/daily')).bids, undefined)
})
