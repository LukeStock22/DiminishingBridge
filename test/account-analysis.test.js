import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { Game } from '../game.js'
import { GameStore } from '../storage.js'
import { AccountAnalysis } from '../account-analysis.js'
import { RecordBook } from '../records.js'
import { legal } from '../public/rules.js'

// Ten players keep a full game to five short rounds.
function finishedGame(assistedRounds) {
  const game = new Game(10)
  while (game.phase !== 'over') {
    if (game.phase === 'round') game.nextRound()
    if (assistedRounds.includes(game.results.length)) game.assist(0)
    while (game.phase === 'call') game.call(game.calls.indexOf(null), 0)
    while (['play', 'trick'].includes(game.phase)) {
      if (game.phase === 'trick') game.collect()
      else game.play(game.turn, legal(game.hands[game.turn], game.trick)[0])
    }
  }
  return game
}

test('account accuracy covers only games with live analysis off, including games against CPUs', { timeout: 60000 }, async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const pool = { query: (...args) => db.query(...args), connect: async () => ({ query: pool.query, release() {} }) }
  const store = new GameStore({}, pool)
  await store.initialize()
  const analysis = new AccountAnalysis(store)
  await analysis.initialize()
  const book = new RecordBook(store, analysis)
  await book.initialize()
  let version = 0
  async function save(game) {
    const players = game.scores.map((_, i) => ({ name: 'P' + i, token: 't' + i, ...(i ? { level: 'Medium' } : { userId: 'owner' }) }))
    const owners = players.map((player) => player.userId ?? null)
    const room = { code: 'ABC23' + ++version, players, host: players[0], version, updated: Date.now(), gameId: randomUUID(), gameOwners: owners, gameOwnerCutoffs: owners.map(() => null), game }
    await store.save(room)
    return room
  }
  assert.deepEqual(await book.account('other'), { games: 0, counted: 0, analyzed: 0, bidding: null, cardPlay: null })

  const helped = await save(finishedGame([2]))
  const older = finishedGame([])
  for (const round of older.results) delete round.assisted
  await save(older)
  book.finished(helped)
  assert.equal(analysis.pending.size, 0, 'a game with live analysis is not analyzed')
  assert.deepEqual(await book.account('owner'), { games: 2, counted: 0, analyzed: 0, bidding: null, cardPlay: null })
  assert.equal(analysis.pending.size, 0)

  const clean = await save(finishedGame([]))
  book.finished(clean)
  assert.equal(analysis.pending.size, 1)
  while (analysis.pending.size) await new Promise((resolve) => setTimeout(resolve, 50))
  const summary = await book.account('owner')
  assert.deepEqual([summary.games, summary.counted, summary.analyzed], [3, 1, 1])
  assert.ok(summary.bidding >= 0 && summary.bidding <= 100)
  const { result } = (await db.query('SELECT result FROM bridge_game_analysis')).rows[0]
  assert.equal(summary.bidding, Math.max(0, 100 - result.call.loss * 100))
})
