import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../game.js'
import { emptyProfile, playerTags } from '../public/opponents.js'
import { playerTiming, timingPanel, timingSummary, trickTiming } from '../public/timing.js'

const labels = (summary) => playerTags(emptyProfile(), summary).map((t) => t.label)
const rounds = (wins, plays = '.'.repeat(wins.length), n = 3) =>
  Array.from({ length: n }, () => ({ wins, plays }))

test('spade timing distinguishes following, trumping, leading and holding only spades', () => {
  const row = trickTiming(
    [
      { seat: 1, card: 39 },
      { seat: 0, card: 40 },
      { seat: 0, card: 41 },
      { seat: 1, card: 42 },
      { seat: 1, card: 0 },
      { seat: 0, card: 43 },
      { seat: 0, card: 15 },
      { seat: 1, card: 16 },
      { seat: 1, card: 1 },
      { seat: 0, card: 44 },
      { seat: 0, card: 45 },
      { seat: 1, card: 46 },
    ],
    2,
  )[0]
  assert.deepEqual(row, { plays: 'FLR.RL', wins: '101010' })
  const result = timingSummary([row])
  assert.deepEqual(result.spades, [1, 1, 0])
  assert.equal(result.leads, 1)
  assert.deepEqual(result.wins, [1, 1, 1])
  assert.deepEqual(labels(result), [])
})

test('timing tags require repeat evidence, use each round’s length and distinguish runs from spread', () => {
  const early = rounds('110000', 'LR....')
  assert.deepEqual(labels(timingSummary(early.slice(0, 2))), [])
  assert.deepEqual(labels(timingSummary(early)), ['Wins early', 'Spades early', 'Wins in runs'])
  const late = rounds('000000011', '......LR.')
  assert.deepEqual(labels(timingSummary(late)), ['Wins late', 'Spades late', 'Wins in runs'])
  assert.deepEqual(labels(timingSummary([...early, ...late])), ['Wins in runs'])
  const spread = timingSummary([...rounds('100001'), ...rounds('11'), ...rounds('1')])
  assert.deepEqual(labels(spread), ['Spreads wins'])
  assert.equal(spread.longest, 1)
  assert.deepEqual(spread.wins, [3, 0, 3])
  assert.deepEqual(labels(timingSummary(rounds('001100'))), ['Wins mid-round', 'Wins in runs'])
  assert.deepEqual(labels(timingSummary(rounds('101000'))), [])
})

test('partial tricks do not credit wins and replay hides later evidence', () => {
  const game = new Game(2)
  game.size = 3
  game.hands = [
    [51, 1, 2],
    [40, 3, 4],
  ]
  game.call(0, 1)
  game.call(1, 0)
  game.play(0, 51)
  const partial = game.view(1, true)
  game.play(1, 40)
  game.collect()
  game.play(0, 1)
  game.play(1, 3)
  game.collect()
  game.play(1, 4)
  game.play(0, 2)
  game.collect()
  const completed = playerTiming(game.view(0), game.results)[0]
  assert.deepEqual(completed.spades, [1, 0, 0])
  assert.deepEqual(completed.wins, [1, 0, 0])
  assert.equal(completed.rows.length, 1)
  const atDecision = playerTiming(partial, game.results)[0]
  assert.deepEqual(atDecision.rows, [])
  const html = timingPanel(partial, 0, atDecision)
  assert.match(html, /Led spades · In progress/)
  assert.doesNotMatch(html, /Had a plain card|· Won|<b>R1/)
  game.nextRound()
  assert.deepEqual(playerTiming(game.view(1), game.results)[0], completed)
})

test('timing follows original seat IDs into a playoff', () => {
  const results = [
    {
      active: [0, 1, 2],
      calls: [0, 1, 3],
      won: [1, 1, 1],
      timing: rounds('010').map((r, i) => ({ ...r, wins: ['100', '010', '001'][i] })),
    },
  ]
  const summaries = playerTiming({ active: [1, 2], round: 2, phase: 'call' }, results)
  assert.equal(summaries[0].rows[0].miss, 0)
  assert.equal(summaries[1].rows[0].miss, 2)
  assert.deepEqual(summaries[0].wins, [0, 1, 0])
  assert.deepEqual(summaries[1].wins, [0, 0, 1])
})
