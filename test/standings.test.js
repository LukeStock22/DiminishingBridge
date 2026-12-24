import test from 'node:test'
import assert from 'node:assert/strict'
import { standings } from '../public/standings.js'

test('final standings retain every player after a playoff and map scores to original seats', () => {
  const players = ['A', 'B', 'C', 'D', 'E', 'F'].map((name) => ({ name }))
  const latest = { active: [2, 0], calls: [1, 0], won: [1, 0], earned: [11, 10] }
  const result = standings(players, [75, 60, 76, 54, 55, 70], latest)
  assert.deepEqual(result.map((r) => r.player.name), ['C', 'A', 'F', 'B', 'E', 'D'])
  assert.deepEqual(result.map((r) => r.score), [76, 75, 70, 60, 55, 54])
  assert.deepEqual([result[0].call, result[0].won, result[0].earned], [1, 1, 11])
  assert.deepEqual([result[1].call, result[1].won, result[1].earned], [0, 0, 10])
  assert.ok(result.slice(2).every((r) => r.roundSeat === -1 && r.call === null && r.won === null && r.earned === null))
})

test('standings use original seat order to break equal-score display ties', () => {
  const result = standings([{ name: 'A' }, { name: 'B' }], [10, 10], {
    active: [0, 1], calls: [0, 1], won: [0, 1], earned: [10, 11],
  })
  assert.deepEqual(result.map((r) => r.seat), [0, 1])
})
