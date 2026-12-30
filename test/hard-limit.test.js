import test from 'node:test'
import assert from 'node:assert/strict'
import { Worker } from 'node:worker_threads'
import { PGlite } from '@electric-sql/pglite'
import { Game } from '../game.js'
import { createSearch, hardDecision, hardSearch, seeded } from '../public/model.js'
import { SearchStats } from '../search-stats.js'

const blank = [null, null, null, null]

test('without a limit the Hard search is unchanged', () => {
  const view = new Game(4, seeded(3)).view(0)
  const full = hardSearch(view, blank, { random: seeded(7), budget: 60 })
  assert.equal(full.trials, 60)
  assert.equal(full.action, hardDecision(view, blank, seeded(7), 60))
})

test('an expired limit still compares every choice on a few simulations', () => {
  const view = new Game(4, seeded(3)).view(0)
  const cut = hardSearch(view, blank, { random: seeded(7), until: Date.now() - 1 })
  assert.equal(cut.trials, 16)
  assert.equal(cut.target, 1024)
  assert.equal(cut.action, hardDecision(view, blank, seeded(7), 16))
})

test('focusing does the same work, on fewer choices as it goes', () => {
  const view = new Game(4, seeded(3)).view(0)
  const futures = []
  const focused = hardSearch(view, blank, { random: seeded(7), budget: 64, futures, focus: true })
  assert.equal(focused.trials, 64)
  assert.ok(futures.length > 100)
  // Two choices leave nothing to drop, so the search is the plain one.
  const small = new Game(4, seeded(3))
  small.size = 1
  small.hands = small.hands.map((hand) => hand.slice(0, 1))
  const plain = hardSearch(small.view(0), blank, { random: seeded(7), budget: 40 })
  assert.deepEqual(hardSearch(small.view(0), blank, { random: seeded(7), budget: 40, focus: true }), plain)
})

test('dropped choices keep the others comparable', () => {
  const view = new Game(4, seeded(3)).view(0)
  const run = (drop) => {
    const search = createSearch(view, blank, seeded(5))
    for (let i = 0; i < 40; i++) search.add()
    if (drop) search.keep(3)
    for (let i = 0; i < 40; i++) search.add()
    return search.results().rows
  }
  const all = run(false), some = run(true)
  assert.equal(some.length, 3)
  for (const row of some) assert.deepEqual(row, all.find(({ action }) => action === row.action))
})

test('Hard CPUs that ask together all answer within about one limit', { timeout: 30000 }, async (t) => {
  const worker = new Worker(new URL('../bot-worker.js', import.meta.url), { workerData: { limit: 100, bidLimit: 300 } })
  t.after(() => worker.terminate())
  const game = new Game(4, seeded(3))
  await new Promise((resolve) => {
    worker.once('message', resolve)
    worker.postMessage({ id: 0, view: game.view(0), at: Date.now() })
  })
  const at = Date.now()
  const replies = await new Promise((resolve) => {
    const all = []
    worker.on('message', (reply) => all.push(reply) === 3 && resolve(all))
    for (const id of [1, 2, 3]) worker.postMessage({ id, view: game.view(id), at })
  })
  assert.deepEqual(replies.map((reply) => reply.id), [1, 2, 3])
  for (const { value, search } of replies) {
    assert.ok(Number.isInteger(value) && value >= 0 && value <= 13)
    assert.equal(search.limit, 300)
    assert.ok(search.trials < search.target)
  }
  // Generous, because a busy test machine can pause a worker.
  assert.ok(Date.now() - at < 2000)
})

test('Hard uses separate bid and play limits, including an unlimited phase', { timeout: 30000 }, async (t) => {
  const worker = new Worker(new URL('../bot-worker.js', import.meta.url), {
    workerData: { limit: 25, bidLimit: 0, practice: 0 },
  })
  t.after(() => worker.terminate())
  const game = new Game(4, seeded(3))
  game.size = 1
  game.hands = game.hands.map((hand) => hand.slice(0, 1))
  const ask = (view) => new Promise((resolve) => {
    worker.once('message', resolve)
    worker.postMessage({ id: 1, view, at: Date.now() })
  })
  const bid = await ask(game.view(0))
  assert.equal(bid.error, undefined)
  assert.equal(bid.search.limit, 0)
  assert.equal(bid.search.trials, bid.search.target)
  for (let seat = 0; seat < 4; seat++) game.call(seat, 0)
  const play = await ask(game.view(game.turn))
  assert.equal(play.error, undefined)
  assert.equal(play.search.limit, 25)
})

test('search statistics keep bid and play limits separate', async () => {
  const stats = new SearchStats(null, 3000, 5000)
  const view = { phase: 'call', size: 13, active: [0, 1, 2, 3] }
  const search = { trials: 100, target: 1024, ms: 50, waited: 0 }
  stats.add(view, search)
  stats.add({ ...view, phase: 'play' }, search)
  stats.add(view, { ...search, limit: 0 })
  const { limit, bidLimit, rows } = await stats.summary()
  assert.equal(limit, 3000)
  assert.equal(bidLimit, 5000)
  assert.deepEqual(rows.map((row) => [row.phase, row.limit_ms]), [['call', 5000], ['play', 3000], ['call', 0]])
})

test('God worker uses 5,000 simulations and stops at its own time limit', { timeout: 30000 }, async (t) => {
  const ask = (limit, view, at) => new Promise((resolve) => {
    const worker = new Worker(new URL('../bot-worker.js', import.meta.url), { workerData: { god: true, limit, practice: 0 } })
    t.after(() => worker.terminate())
    worker.once('message', resolve)
    worker.postMessage({ id: 1, view, at })
  })
  const big = new Game(4, seeded(29)).view(0), game = new Game(4, seeded(29))
  game.size = 1
  game.hands = game.hands.map((hand) => hand.slice(0, 1))
  const [full, cut] = await Promise.all([ask(0, game.view(0), Date.now()), ask(30000, big, Date.now() - 60000)])
  assert.equal(full.error, undefined)
  assert.equal(full.search.limit, 0)
  assert.equal(full.search.trials, 5000)
  assert.ok(full.value === 0 || full.value === 1)
  // A job that has already used up its time still gets a few simulations and a legal bid.
  assert.equal(cut.error, undefined)
  assert.equal(cut.search.limit, 30000)
  assert.equal(cut.search.trials, 16)
  assert.equal(cut.search.target, 5000)
  assert.ok(cut.value >= 0 && cut.value <= big.size)
})

test('limit counts add up across restarts and survive a failed write', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const view = { phase: 'call', size: 13, active: [0, 1, 2, 3] }
  let down = false
  const pool = { query: (...args) => (down ? Promise.reject(Error('down')) : db.query(...args)) }
  const first = new SearchStats(pool, 3000)
  await first.initialize()
  first.add(view, { trials: 1024, target: 1024, ms: 900, waited: 0 })
  first.add(view, { trials: 600, target: 1024, ms: 3000, waited: 5 })
  first.add(view, { trials: 0, target: 0, ms: 1, waited: 0 })
  down = true
  await assert.rejects(first.flush())
  first.add(view, { trials: 300, target: 1024, ms: 3000, waited: 0 })
  down = false
  await first.flush()
  const second = new SearchStats(pool, 3000)
  await second.initialize()
  second.add(view, { trials: 100, target: 1024, ms: 3000, waited: 0 })
  const { total, rows } = await second.summary()
  assert.equal(rows.length, 1)
  assert.deepEqual([total.searches, total.limited, total.within2, total.within4], [4, 3, 1, 2])
  assert.equal(total.trials, 2024)
})
