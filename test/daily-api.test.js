import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { PGlite } from '@electric-sql/pglite'
import { GameStore } from '../storage.js'
import { createDailyHandler } from '../daily-api.js'
import { handTime, handCount, dailyTrials, scoreBid } from '../public/daily.js'

const origin = 'https://example.org'
const day = '2026-12-24'

test('authenticated daily attempts persist deadlines, bids and server scores', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: pool.query, release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  // Small private hands keep the full 10,000-trial worker test fast.
  const hands = Array.from({ length: handCount }, (_, i) => ({ count: 3, size: 1, hand: [i], seed: i + 100 }))
  await db.query('INSERT INTO bridge_daily_deals (day, hands) VALUES ($1, $2)', [day, JSON.stringify(hands)])
  let now = Date.parse(day + 'T12:00:00Z')
  let user = null
  let handle = createDailyHandler({ store, identity: { user: async () => user }, origin, clock: () => now })

  async function request(input, expected = 200, from = origin) {
    const req = Readable.from(input ? [JSON.stringify({ day, ...input })] : [])
    req.method = input ? 'POST' : 'GET'
    req.headers = { origin: from, 'content-type': 'application/json' }
    let status, data
    await handle(req, { writeHead(code) { status = code }, end(body) { data = JSON.parse(body) } })
    assert.equal(status, expected, JSON.stringify(input))
    return data
  }

  await request(undefined, 401)
  user = { id: 'account', name: '', email: 'pat.lee@example.org' }
  const start = { action: 'start', index: 0 }
  const bid = { action: 'bid', index: 0, bid: 0, score: 9999, now: 0, player: 'other' }
  await request(start, 403, 'https://other.example.org')
  await request({ ...start, day: '2026-12-25' }, 409)
  await request(bid, 409)
  const intro = await request()
  assert.equal(intro.currentHand, null)
  assert.equal(intro.result, null)
  assert.equal(intro.reviewHands, undefined)
  assert.deepEqual(intro.state, { day, bids: [], deadline: 0 })
  const first = await request(start)
  const deadline = first.state.deadline
  assert.deepEqual(first.currentHand, { count: 3, size: 1, hand: [0] })
  assert.equal(first.reviewHands, undefined)
  assert.equal(first.result, null)
  assert.deepEqual((await request()).currentHand, first.currentHand)
  await request({ ...bid, bid: 2 }, 409)
  assert.equal(deadline, now + handTime)
  now += 2000
  assert.equal((await request(start)).state.deadline, deadline)
  await request({ ...bid, bid: 99 }, 409)
  now = deadline
  const expired = await request(bid)
  assert.deepEqual(expired.state.bids, [null])
  assert.equal(expired.currentHand, null)
  assert.equal(expired.reviewHands, undefined)
  await request(start, 409)
  await request(bid, 409)
  await request({ ...start, index: 1 })
  now += handTime
  assert.deepEqual((await request()).state.bids, [null, null])

  let final
  for (let index = 2; index < handCount; index++) {
    await request({ ...start, index })
    final = await request({ ...bid, index })
  }
  assert.equal(final.result.trials, dailyTrials)
  assert.equal(final.currentHand, null)
  assert.deepEqual(final.reviewHands, hands.map(({ count, size, hand }) => ({ count, size, hand })))
  assert.equal(JSON.stringify(final).includes('"seed"'), false)
  assert.ok(final.result.analysis.every((entry) => entry.rates.length === 2))
  assert.deepEqual(await store.saveDailyAnalysis(day, []), final.result.analysis)
  const expected = final.result.analysis.slice(2).reduce((sum, row) => sum + scoreBid(row.rates, 0).score, 0)
  assert.equal(final.result.total, expected)
  assert.equal(final.leaderboard.length, 1)
  assert.equal(final.leaderboard[0].display_name, 'pat.lee')
  assert.equal(JSON.stringify(final).includes('example.org'), false)
  assert.deepEqual([final.rank, final.players, final.leaderboard[0].you], [1, 1, true])
  assert.equal(final.leaderboard[0].score, expected)
  await request(start, 409)
  assert.deepEqual((await request()).result, final.result)
  handle = createDailyHandler({
    store: new GameStore({}, pool), identity: { user: async () => user }, origin, clock: () => now,
    simulate: () => { throw Error('Should reload persisted analysis') },
  })
  await db.query('UPDATE bridge_daily_attempts SET result = NULL, score = NULL')
  assert.deepEqual((await request()).result, final.result)
  user = { id: 'other', name: 'Lee' }
  const waiting = await request()
  assert.equal(waiting.result, null)
  assert.deepEqual([waiting.rank, waiting.players, waiting.leaderboard[0].you], [null, 1, false])
  const other = await request(start)
  assert.deepEqual(other.currentHand, first.currentHand)
  assert.equal(other.result, null)
  assert.equal(other.reviewHands, undefined)
  now += 86400000
  assert.deepEqual((await request()).state.bids, [])
})
