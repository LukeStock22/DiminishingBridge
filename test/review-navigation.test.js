import test from 'node:test'
import assert from 'node:assert/strict'
import { navigation, playerMoves, reviewTools, switchPlayer } from '../public/review-navigation.js'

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
