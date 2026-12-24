import test from 'node:test'
import assert from 'node:assert/strict'
import {
  completedTrick,
  navigation,
  playerMoves,
  reviewTools,
  switchPlayer,
} from '../public/review-navigation.js'
import { Game } from '../game.js'

const history = []
function round(n, active, orders) {
  const played = []
  const add = (id, phase, action) =>
    history.push({
      before: { round: n, rounds: 2, active, me: active.indexOf(id), phase, played: [...played] },
      action,
    })
  for (const id of active.slice().reverse()) add(id, 'call', id % 2)
  for (const order of orders) {
    for (const id of order) add(id, 'play', 13 * id + played.length / active.length)
    played.push(...order)
  }
}
round(
  1,
  [0, 1, 2],
  [
    [1, 2, 0],
    [2, 0, 1],
  ],
)
round(2, [0, 1, 2], [[0, 1, 2]])
round(3, [1, 2], [[2, 1]])

test('replay the same trick from every seat without changing the position used for grading', () => {
  const game = new Game(4)
  game.hands = [
    [46, 39, 17, 11],
    [29, 12, 10, 9],
    [48, 42, 44, 15],
    [1, 0, 3, 2],
  ]
  game.calls = [3, 3, 4, 5]
  game.won = [1, 3, 1, 4]
  game.phase = 'play'
  game.turn = 0
  const cards = [46, 29, 48, 1] // 9♠, 5♥, J♠, 3♦
  cards.forEach((card, seat) => game.play(seat, card))
  const original = structuredClone(game.history)
  for (const seat of game.active) {
    const replay = completedTrick(game.history, seat)
    assert.equal(replay.me, seat)
    assert.equal(replay.phase, 'trick')
    assert.equal(replay.turn, 2)
    assert.deepEqual(replay.trick, game.trick)
    assert.deepEqual(replay.hand, game.hands[seat])
    assert.deepEqual(replay.won, [1, 3, 2, 4])
  }
  assert.deepEqual(game.history, original)
})

test('the final playoff trick needs no following snapshot and keeps local seat numbers', () => {
  const game = new Game(3)
  game.results = Array(game.rounds).fill({})
  game.finalists = [0, 2]
  game.phase = 'round'
  game.nextRound()
  game.hands = [[39], [12]]
  game.call(0, 0)
  game.call(1, 1)
  game.play(1, 12)
  game.play(0, 39)
  game.collect()
  const replay = completedTrick(game.history, 3)
  assert.deepEqual(replay.active, [0, 2])
  assert.deepEqual(replay.trick, [
    { seat: 1, card: 12 },
    { seat: 0, card: 39 },
  ])
  assert.deepEqual(replay.hand, [])
  assert.equal(replay.turn, 0)
  assert.equal(completedTrick(game.history, 0).phase, 'call')
})

test('step across changing leaders, round boundaries and playoffs without switching players', () => {
  const indices = [1, 3, 8, 10, 13, 16, 18]
  assert.deepEqual(
    playerMoves(history, 1).map((m) => m.index),
    indices,
  )
  indices.forEach((index, i) => {
    const current = navigation(history, index)
    assert.equal(current.position, i)
    assert.equal(current.previous, indices[i - 1])
    assert.equal(current.forward, indices[i + 1])
    assert.equal(current.seat, 1)
  })
  assert.equal(navigation(history, 18).current.round, 'Playoff 1')
  assert.equal(navigation(history, 12).forward, undefined)
})

test('the picker lists only available rounds and the strip contains one call and the selected player’s cards', () => {
  const nav = navigation(history, 8)
  assert.deepEqual(
    nav.roundMoves.map((m) => m.description),
    ['Call 1', 'Trick 1 · 2♣', 'Trick 2 · 3♣'],
  )
  const html = reviewTools(nav)
  assert.match(html, /Move 3 of 7/)
  assert.equal(html.match(/<option /g).length, 3)
  assert.equal(html.match(/data-do="jump"/g).length, 3)
  assert.equal(html.match(/aria-current="step"/g).length, 1)
  assert.doesNotMatch(reviewTools(navigation(history, 2)), /Playoff/)
})

test('explicit player changes preserve the selected trick and fall back to the last decision for eliminated players', () => {
  assert.equal(switchPlayer(history, 8, 2), 6)
  assert.equal(switchPlayer(history, 10, 2), 9)
  assert.equal(switchPlayer(history, 18, 0), 12)
  assert.equal(switchPlayer(history, 18, 2), 17)
})

test('bidding jumps from call to call and includes only bids in the strip and totals', () => {
  const nav = navigation(history, 8, 'call')
  assert.deepEqual(
    nav.moves.map((m) => m.index),
    [1, 10, 16],
  )
  assert.equal(nav.allMoves.length, 7)
  assert.equal(nav.current.index, 1)
  assert.equal(nav.previous, undefined)
  assert.equal(nav.forward, 10)
  const html = reviewTools(nav)
  assert.match(html, /Bid 1 of 3/)
  assert.match(html, /Round 2 · Call 1/)
  assert.match(html, /Playoff 1 · Call 1/)
  assert.doesNotMatch(html, /Trick [0-9]/)
  assert.equal(html.match(/aria-current="step"/g).length, 1)
  assert.equal(switchPlayer(history, 16, 0, 'call'), 11)
})

test('card play skips all calls, stays in the selected round and links to each first card', () => {
  const nav = navigation(history, 10, 'play')
  assert.deepEqual(
    nav.moves.map((m) => m.index),
    [3, 8, 13, 18],
  )
  assert.equal(nav.current.index, 13)
  assert.equal(nav.previous, 8)
  assert.equal(nav.forward, 18)
  const html = reviewTools(nav)
  assert.match(html, /Card 3 of 4/)
  assert.match(html, /option value="3"/)
  assert.match(html, /option value="13" selected/)
  assert.match(html, /option value="18"/)
  assert.equal(html.match(/data-do="jump"/g).length, 1)
  assert.doesNotMatch(html, /Call /)
  assert.equal(navigation(history, 8, 'play').current.trick, 2)
  assert.equal(navigation(history, 13, 'all').current.index, 13)
  assert.equal(switchPlayer(history, 18, 0, 'play'), 12)
})
