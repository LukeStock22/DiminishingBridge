import test from 'node:test'
import assert from 'node:assert/strict'
import { about, explanations } from '../public/explain.js'
globalThis.matchMedia ??= () => ({ matches: false })
const { topics } = await import('../public/guide.js')
import { accuracyText, percentText } from '../public/decision-map.js'
import { careerBoards } from '../records.js'

test('every explained number has plain words, an example and a lesson to open', () => {
  for (const [id, { name, text, example, topic }] of Object.entries(explanations)) {
    assert.ok(name && text && example, id)
    assert.ok(topics[topic], id)
    assert.match(about(id), new RegExp(`data-explain="${id}"`))
  }
})

test('accuracy can go below zero and never reads as minus zero', () => {
  assert.equal(accuracyText({ count: 3, loss: 0.08 }), '92.0%')
  assert.equal(accuracyText({ count: 9, loss: 1.4 }), '−40.0%')
  assert.equal(accuracyText({ count: 0, loss: 0 }), '—')
  assert.equal(percentText(-0.04), '0.0%')
  assert.equal(percentText(-0.5), '−0.5%')
})

test('a career average below zero still ranks', () => {
  const player = (id, bidding) => ({ player_id: id, name: id, games: 6, points: 1, exact: 1, rounds: 10, bidding, bidding_games: 6, card_play: null, card_play_games: 0 })
  assert.deepEqual(careerBoards([player('a', -20), player('b', 10)], 'a').bidding.map((r) => [r.name, r.value]), [['b', 10], ['a', -20]])
})
