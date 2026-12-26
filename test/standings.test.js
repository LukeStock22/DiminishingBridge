import test from 'node:test'
import assert from 'node:assert/strict'
import { liveScores, movement, standings } from '../public/standings.js'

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

test('movement compares places before and after the latest round', () => {
  const round = { active: [0, 1, 2], earned: [0, 12, 1] }
  assert.deepEqual(movement([10, 14, 6], [{}, round]), [
    { place: 2, moved: -1 }, { place: 1, moved: 2 }, { place: 3, moved: -1 },
  ])
})

test('movement treats ties as one shared place and has nothing to compare after round one', () => {
  const round = { active: [0, 1], earned: [1, 1] }
  assert.deepEqual(movement([1, 1], [round]), [{ place: 1, moved: null }, { place: 1, moved: null }])
  assert.deepEqual(movement([11, 11], [{}, round]), [{ place: 1, moved: 0 }, { place: 1, moved: 0 }])
})

test('movement keeps players outside a playoff in place', () => {
  const playoff = { active: [2, 0], earned: [11, 0] }
  assert.deepEqual(movement([20, 5, 31], [{}, playoff]).map((m) => [m.place, m.moved]), [[2, -1], [3, 0], [1, 0]])
})

test('tricks count as they are won, and the exact-call 10 waits for the round to end', () => {
  const view = { scores: [20, 5], calls: [2, 0], won: [2, 1] }
  assert.deepEqual(liveScores({ ...view, phase: 'call', won: [0, 0] }), [20, 5])
  assert.deepEqual(liveScores({ ...view, phase: 'play' }), [22, 6])
  assert.deepEqual(liveScores({ ...view, phase: 'trick' }), [22, 6])
  // The server has added the round by now, so nothing is counted twice.
  assert.deepEqual(liveScores({ ...view, phase: 'round', scores: [32, 6] }), [32, 6])
})
