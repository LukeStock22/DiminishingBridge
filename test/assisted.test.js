import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, hidePast } from '../game.js'
import { restoreRoom, roomSnapshot } from '../storage.js'
import { legal } from '../public/rules.js'

function finishRound(game) {
  while (!['round', 'over'].includes(game.phase)) {
    if (game.phase === 'trick') game.collect()
    else if (game.phase === 'call') game.call(game.calls.indexOf(null), 0)
    else game.play(game.turn, legal(game.hands[game.turn], game.trick)[0])
  }
}

test('each round records who had live analysis at any point, starting with the bids', () => {
  const game = new Game(3)
  game.assist(1)
  finishRound(game)
  assert.deepEqual(game.results[0].assisted, [false, true, false])
  // Switching it on between rounds does not change the finished round.
  game.assist(2)
  assert.deepEqual(game.results[0].assisted, [false, true, false])
  game.nextRound()
  finishRound(game)
  assert.deepEqual(game.results[1].assisted, [false, false, false])
})

test('the record follows seats in a playoff and survives a restart', () => {
  const game = new Game(4)
  game.active = [1, 3]
  game.count = 2
  game.assisted = [false, false]
  game.assist(3)
  game.assist(0)
  assert.deepEqual(game.assisted, [false, true])
  const players = [{ name: 'A', analysis: true, allHands: false, coach: false, token: 'a' }]
  const saved = JSON.parse(JSON.stringify(roomSnapshot({ code: 'ABC234', players, host: players[0], version: 1, updated: 1, game })))
  const room = restoreRoom(saved)
  assert.deepEqual(room.game.assisted, [false, true])
  assert.equal(room.players[0].coach, false)
  assert.equal(room.players[0].allHands, false)
})

test('a round already in progress before this record existed stays unknown', () => {
  const game = new Game(2)
  delete game.assisted
  const restored = Game.restore(JSON.parse(JSON.stringify(game)))
  restored.assist(0)
  finishRound(restored)
  assert.equal(restored.results[0].assisted, undefined)
  restored.nextRound()
  assert.deepEqual(restored.assisted, [false, false])
})

test('an open table saved by an earlier version keeps All Hands only where analysis was on', () => {
  const player = (analysis, level) => ({ name: 'P', analysis, level, token: 't' })
  const room = restoreRoom({ format: 1, code: 'ABC234', open: true, host: 0, version: 1, updated: 1,
    players: [player(true), player(false), player(true, 'Medium')], game: null })
  assert.deepEqual(room.players.map((p) => p.allHands), [true, false, false])
})

test('hiding earlier tricks keeps the latest one and counts the rest', () => {
  const played = Array.from({ length: 6 }, (_, i) => ({ seat: i % 2, card: i }))
  const view = { active: [0, 1], phase: 'play', played, trick: [] }
  assert.deepEqual(hidePast(view).played, played.slice(4))
  assert.equal(hidePast(view).hidden, 2)
  // Once a trick is complete on the table, it is the latest one.
  assert.deepEqual(hidePast({ ...view, phase: 'trick' }).played, [])
  assert.equal(hidePast({ ...view, phase: 'trick' }).hidden, 3)
  assert.equal(hidePast({ ...view, played: [] }).hidden, 0)
})
