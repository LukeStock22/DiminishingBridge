import assert from 'node:assert/strict'
import test from 'node:test'
import { Game } from '../game.js'
import { botMove, createSearch, futureScores, seeded, estimateCall } from '../public/model.js'
import {
  recordRound,
  recordPlay,
  emptyProfile,
  playerTags,
  resolveProfile,
  callRecord,
} from '../public/opponents.js'
import { tableEvidence } from '../public/insights.js'
import { legal } from '../public/rules.js'
import { trainCards } from '../scripts/play-training.js'
import weights from '../public/play-weights.js'

test('future deals ignore labels, previous player profiles and seat identities', () => {
  const a = seeded(871),
    b = seeded(871)
  const p = emptyProfile()
  recordRound(p, 4, 0, 4, 5)
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(
      futureScores(5, [null, 'Easy', 'Medium', 'Hard'], a, [p, p, p, p]),
      futureScores(5, ['Random', 'Hard', 'Easy', 'Mystery'], b),
    )
  }
})

test('private and all-hands forecasts cannot use CPU levels or sealed calls', () => {
  const g = new Game(4, seeded(781))
  const lineups = [
    [null, 'Easy', 'Hard', 'Random'],
    ['Cautious', 'Hard', 'Medium', 'Mystery'],
  ]
  function run(open, levels) {
    const view = g.view(0, open)
    const search = createSearch(view, levels, seeded(1213))
    const future = seeded(7124)
    for (let t = 0; t < 16; t++) search.add(futureScores(view.size, levels, future))
    return search.results()
  }
  const before = run(false, lineups[0])
  g.call(1, 13)
  assert.deepEqual(before, run(false, lineups[1]))
  const all = run(true, lineups[0])
  assert.deepEqual(all, run(true, lineups[1]))
  assert.notDeepEqual(all.holdings, before.holdings)
  g.call(0, 2)
  g.call(2, 1)
  g.call(3, 0)
  g.play(1, g.hands[1][0])
  assert.deepEqual(run(false, lineups[0]), run(false, lineups[1]))
})

test('counts and trump estimates reconcile unknown cards and observed voids', () => {
  const view = {
    size: 3,
    me: 0,
    turn: 0,
    phase: 'play',
    hand: [0, 39],
    played: [
      { seat: 0, card: 1 },
      { seat: 1, card: 41 },
      { seat: 2, card: 2 },
    ],
    trick: [],
    calls: [1, 1, 1],
    won: [0, 1, 0],
    scores: [1, 2, 3],
  }
  const search = createSearch(view, [null, null, null], seeded(412))
  for (let t = 0; t < 1024; t++) search.add([0, 1, 2])
  const result = search.results()
  assert.equal(result.unseen.length, 47)
  assert.ok(Math.abs(result.unseen.reduce((s, c) => s + c.inPlay, 0) - 4) < 1e-9)
  const [_, seat] = result.holdings
  assert.ok(Math.abs(seat.ruff[0] + seat.noTrump - 1) < 1e-9)
  assert.ok(result.rows.every((r) => Math.abs(r.lead.reduce((a, b) => a + b) - 1) < 1e-9))
  const html = tableEvidence(view, ['You', 'Felix', 'Olive'], result, false)
  assert.match(html, /47 unseen · 4 in other hands · 43 out of play/)
  assert.match(html, /Felix<\/td><td>2<\/td><td>♦/)
})

test('tags depend on previous public outcomes and can disappear', () => {
  const p = emptyProfile()
  const labels = () => playerTags(p).map((t) => t.label)
  for (let i = 0; i < 2; i++) recordRound(p, 1, 2, 4, 13 - i)
  assert.deepEqual(labels(), [])
  recordRound(p, 1, 1, 4, 11)
  assert.deepEqual(labels(), ['Undercalls'])
  assert.deepEqual(callRecord(p), { rounds: 3, exact: 1, under: 2, over: 0 })
  recordRound(p, 2, 0, 4, 10)
  assert.deepEqual(labels(), [])
  for (let i = 0; i < 4; i++) recordRound(p, 2, 1, 4, 9 - i)
  assert.deepEqual(labels(), ['Overcalls'])
  for (let i = 0; i < 5; i++) recordPlay(p, [{ seat: 0, card: 0 }], 40, 1)
  assert.ok(labels().includes('Trumps often'))
})

test('random is uniform over legal choices, mystery draws one concrete profile, other bids stay in range', () => {
  const levels = ['Random', 'Medium']
  const v = { me: 0, phase: 'call', hand: [2, 8, 51], size: 3, calls: [null, null] }
  const draws = [0, 0.25, 0.5, 0.75]
  assert.deepEqual(
    draws.map((n) => botMove(v, levels, () => n)),
    [0, 1, 2, 3],
  )
  const play = { ...v, phase: 'play', trick: [{ seat: 1, card: 1 }] }
  assert.deepEqual(
    draws.map((n) => botMove(play, levels, () => n)),
    [2, 2, 8, 8],
  )
  assert.ok(legal(play.hand, play.trick).includes(botMove(play, levels, () => 0.99999)))
  assert.equal(
    resolveProfile('Mystery', () => 0),
    'Easy',
  )
  assert.equal(
    resolveProfile('Mystery', () => 0.999999),
    'Random',
  )
  assert.equal(
    resolveProfile('Bold', () => assert.fail()),
    'Bold',
  )
  const bold = botMove(v, ['Bold', null]), cautious = botMove(v, ['Cautious', null])
  assert.ok(bold >= cautious)
  for (const call of [bold, cautious]) assert.ok(Number.isInteger(call) && call >= 0 && call <= v.size)
})

test('self-play updates a copy and is reproducible from the same parent and seed', () => {
  const original = weights.weights.slice()
  const run = () => trainCards(1024, 297321, weights, [weights])
  const trained = run()
  assert.deepEqual(trained, run())
  assert.deepEqual(original, weights.weights)
  assert.notDeepEqual(trained.weights, original)
  assert.ok(trained.weights.every(Number.isFinite))
})
