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
  let handle = createDailyHandler({ store, identity: { user: async () => user }, origin, clock: () => now, patience: 60000 })

  async function request(input, expected = 200, from = origin) {
    const req = Readable.from(input ? [JSON.stringify({ day, ...input })] : [])
    req.method = input ? 'POST' : 'GET'
    req.headers = { origin: from, 'content-type': 'application/json' }
    let status, data
    await handle(req, { writeHead(code) { status = code }, end(body) { data = JSON.parse(body) } })
    assert.equal(status, expected, JSON.stringify(input))
    return data
  }

  // Looking without an account stores nothing.
  const visitor = await request()
  assert.equal(visitor.guest, true)
  assert.equal(visitor.leaderboard, undefined)
  assert.equal((await db.query('SELECT 1 FROM bridge_daily_attempts')).rows.length, 0)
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

test('a run played before signing in can be claimed once and never shows the answers', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: pool.query, release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  const hands = Array.from({ length: handCount }, (_, i) => ({ count: 3, size: 1, hand: [i], seed: i + 100 }))
  await db.query('INSERT INTO bridge_daily_deals (day, hands) VALUES ($1, $2)', [day, JSON.stringify(hands)])
  const analysis = hands.map(() => ({ rates: [0.75, 0.25], scores: [8, 3] }))
  const now = Date.parse(day + 'T12:00:00Z')
  let user = null, cookie = ''
  const handle = createDailyHandler({ store, identity: { user: async () => user }, origin, clock: () => now, simulate: async () => analysis })
  async function request(input, url = '/api/daily') {
    const req = Readable.from(input ? [JSON.stringify({ day, ...input })] : [])
    Object.assign(req, { url, method: input ? 'POST' : 'GET', headers: { origin, cookie, 'content-type': 'application/json' } })
    let status, data
    await handle(req, {
      writeHead(code, headers) {
        status = code
        if (headers['Set-Cookie']) {
          assert.match(headers['Set-Cookie'], /HttpOnly; SameSite=Lax; Secure/)
          cookie = headers['Set-Cookie'].split(';')[0]
        }
      },
      end(body) { data = JSON.parse(body) },
    })
    return { status, data }
  }
  async function play(bid) {
    let last
    for (let index = 0; index < handCount; index++) {
      assert.equal((await request({ action: 'start', index })).status, 200)
      last = await request({ action: 'bid', index, bid })
    }
    return last.data
  }
  assert.equal((await request({ action: 'bid', index: 0, bid: 0 })).status, 409)
  const run = await play(0)
  assert.deepEqual(run.result, { total: 700 })
  assert.equal(run.reviewHands, undefined)
  assert.equal(JSON.stringify(run).includes('rates'), false)
  assert.equal((await store.dailyLeaderboard(day)).players, 0)
  assert.equal((await request(undefined, '/api/daily/history')).status, 401)

  // Opening the page first leaves an empty row, which must not block the claim.
  await store.dailyAttempt('account', day, 'pat')
  user = { id: 'account', name: '', email: 'pat@example.org' }
  const claimed = (await request()).data
  assert.equal(claimed.result.total, 700)
  assert.equal(claimed.rank, 1)
  assert.equal(claimed.history.streak, 1)
  assert.equal(claimed.leaderboard[0].display_name, 'pat')
  assert.match(cookie, /=$/)

  // A second run cannot replace a score that already counts.
  user = null
  cookie = ''
  await play(1)
  user = { id: 'account', name: '', email: 'pat@example.org' }
  assert.equal((await request()).data.result.total, 700)
  const past = (await request(undefined, '/api/daily/history')).data
  assert.deepEqual(past.days, [{ day, score: 100, rank: 1, players: 1 }])
  assert.equal(past.average, 100)
})
