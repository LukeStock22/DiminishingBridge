import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { PGlite } from '@electric-sql/pglite'
import { GameStore } from '../storage.js'
import { createDailyHandler } from '../daily-api.js'
import { DailyAnalysis, nextDay } from '../daily-analysis.js'
import { bidAnalysis } from '../public/daily-worker.js'
import { dailyTrials, handCount } from '../public/daily.js'
import { cardInputs, neuralPlay } from '../public/card-policy.js'
import { evaluate } from '../public/features.js'
import playModel from '../public/play-weights.js'
import { deal, legal } from '../public/rules.js'
import { observations, seeded } from '../public/strategy.js'

const day = '2026-12-24', origin = 'https://example.org'
const small = Array.from({ length: handCount }, (_, i) => ({ count: 3, size: 1, hand: [i], seed: i + 100 }))
const until = async (check) => {
  for (let i = 0; i < 500 && !(await check()); i++) await new Promise((resolve) => setTimeout(resolve, 20))
  assert.ok(await check())
}

async function open(t) {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: pool.query, release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  await db.query('INSERT INTO bridge_daily_deals (day, hands) VALUES ($1, $2)', [day, JSON.stringify(small)])
  return { db, store }
}

test('the faster card choice matches the full model exactly', () => {
  const random = seeded(7)
  for (let n = 0; n < 3000; n++) {
    const count = 3 + Math.floor(random() * 6), size = 2 + Math.floor(random() * (Math.floor(52 / count) - 1))
    const hands = deal(count, size, random)
    const pile = [], info = observations(count, [])
    for (let i = Math.floor(random() * count); i > 0; i--) pile.push({ seat: count - i, card: hands[count - i][0] })
    for (let c = 0; c < 52; c++) if (!hands[0].includes(c)) info.seen[c] = Number(random() < 0.4)
    for (let i = 0; i < count; i++) info.voids[i] = Math.floor(random() * 16)
    for (let s = 0; s < 4; s++) info.led[s] = Math.floor(random() * 4)
    const ctx = { info, seat: 0, calls: hands.map(() => Math.floor(random() * (size + 1))), won: hands.map(() => Math.floor(random() * 3)) }
    const encode = cardInputs(hands[0], pile, ctx), hidden = new Float64Array(16)
    let pick, high = -Infinity
    for (const card of legal(hands[0], pile)) {
      const score = evaluate(playModel.weights, encode(card), hidden)
      if (score > high || (score === high && card < pick)) [pick, high] = [card, score]
    }
    assert.equal(neuralPlay(hands[0], pile, ctx, playModel), pick)
  }
})

test('slow scoring reports progress, and the score is saved even if the player leaves', async (t) => {
  const { db, store } = await open(t)
  let user = { id: 'account', email: 'pat@example.org' }, release, onHand
  const now = Date.parse(day + 'T12:00:00Z')
  const handle = createDailyHandler({
    store, identity: { user: async () => user }, origin, clock: () => now, patience: 10,
    simulate: (hands, options) => new Promise((resolve) => { onHand = options.onHand; release = () => resolve(hands.map(() => ({ rates: [0.75, 0.25], scores: [8, 3] }))) }),
  })
  async function request(input) {
    const req = Readable.from(input ? [JSON.stringify({ day, ...input })] : [])
    Object.assign(req, { url: '/api/daily', method: input ? 'POST' : 'GET', headers: { origin, 'content-type': 'application/json' } })
    let data
    await handle(req, { writeHead(status) { assert.equal(status, 200) }, end(body) { data = JSON.parse(body) } })
    return data
  }
  let last
  for (let index = 0; index < handCount; index++) {
    await request({ action: 'start', index })
    last = await request({ action: 'bid', index, bid: 0 })
  }
  assert.deepEqual([last.scoring, last.result, last.state.bids.length], [0, null, handCount])
  onHand(3)
  const waiting = await request()
  assert.equal(waiting.scoring, 3)
  assert.equal(waiting.reviewHands, undefined)
  release()
  await until(async () => (await db.query('SELECT score FROM bridge_daily_attempts')).rows[0].score === 700)
  const done = await request()
  assert.equal(done.scoring, undefined)
  assert.deepEqual([done.result.total, done.rank], [700, 1])
})

test('today and then tomorrow are scored before anyone plays, without opening either early', async (t) => {
  const { store } = await open(t)
  const seen = []
  const analysis = new DailyAnalysis({ store, simulate: async (hands) => { seen.push(hands); return hands.map(() => ({ rates: [1], scores: [10] })) } })
  await Promise.all([analysis.prepare(day), analysis.prepare(day)])
  assert.equal(seen.length, 2)
  assert.deepEqual(seen[0], small)
  const tomorrow = nextDay(day)
  assert.deepEqual(await new GameStore({}, store.pool).dailyDeals(tomorrow), seen[1])
  assert.equal((await store.loadDailyAnalysis(tomorrow)).length, handCount)
  assert.deepEqual((await store.pastDays(day)).map((row) => row.day), [])
  // After a restart the saved scores are used.
  await new DailyAnalysis({ store, simulate: () => { throw Error('Already scored') } }).job(tomorrow, seen[1]).promise
})

test('preparing waits while Hard thinks, hurries once a player needs it, and scores the same', async (t) => {
  const { store } = await open(t)
  const hold = new Int32Array(new SharedArrayBuffer(4))
  Atomics.store(hold, 0, 1)
  const analysis = new DailyAnalysis({ store, hold })
  const job = analysis.job(day, small)
  await new Promise((resolve) => setTimeout(resolve, 1000))
  assert.equal(job.done, 0)
  assert.equal(analysis.job(day, small, true), job)
  assert.deepEqual(await job.promise, small.map((hand) => bidAnalysis(hand, dailyTrials)))
})
