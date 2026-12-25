import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { Game } from '../game.js'
import { GameStore } from '../storage.js'
import { AccountAnalysis } from '../account-analysis.js'

test('account statistics use completed owned games and are computed with coaching disabled', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: pool.query, release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  const analysis = new AccountAnalysis(store)
  await analysis.initialize()
  const players = [{ name: 'A', token: 'a', userId: 'owner', analysis: false }, { name: 'B', token: 'b', level: 'Medium' }]
  const game = new Game(2)
  game.phase = 'over'
  const room = { code: 'ABC234', players, host: players[0], open: false, version: 1, updated: Date.now(), gameId: randomUUID(), gameOwners: ['owner', null], game }
  await store.save(room)
  assert.deepEqual(await analysis.summary('other'), { games: 0, analyzed: 0, bidding: null, cardPlay: null })
  assert.equal((await analysis.summary('owner')).games, 1)
  for (let i = 0; i < 100 && analysis.pending.size; i++) await new Promise((resolve) => setTimeout(resolve, 20))
  assert.deepEqual(await analysis.summary('owner'), { games: 1, analyzed: 1, bidding: null, cardPlay: null })
})
