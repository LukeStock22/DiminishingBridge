import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../game.js'
import { createSearch, seeded } from '../public/model.js'
import { neuralPlay } from '../public/card-policy.js'
import weights from '../public/play-weights.js'
import { observations } from '../public/strategy.js'
import { emptyProfile, recordRound, style, playEvidence } from '../public/opponents.js'
import { grade, reviewer } from '../public/review.js'
import { legal } from '../public/rules.js'

test('the trained policy uses legal cards and ignores hand order', () => {
  const hand = [2, 8, 13, 51]
  const trick = [{ seat: 2, card: 4 }]
  const ctx = { seat: 0, info: observations(3, trick), calls: [1, 0, 2], won: [0, 0, 0] }
  const card = neuralPlay(hand, trick, ctx, weights)
  assert.ok(legal(hand, trick).includes(card))
  assert.equal(neuralPlay([...hand].reverse(), trick, ctx, weights), card)
})

test('public tendencies update after a play and preserve prior snapshots', () => {
  const game = new Game(3, seeded(412))
  game.hands = [
    [0, 1],
    [39, 40],
    [3, 4],
  ]
  for (let i = 0; i < 3; i++) game.call(i, i === 0 ? 1 : 0)
  game.play(0, 0)
  game.play(1, 39)
  const before = game.history.at(-1).before
  assert.equal(before.profiles[1].ruffs, 0)
  const v = game.view(2)
  assert.equal(v.profiles[1].ruffs, 1)
  assert.equal(v.profiles[1].overtakes, 1)
  assert.deepEqual(v.profiles[1], game.view(0).profiles[1])
  assert.equal(v.known, undefined)
  assert.ok(style(v.profiles[1]).ruff > style(v.profiles[0]).ruff)
  const p = emptyProfile()
  recordRound(p, 1, 2, 4, 6)
  assert.ok(style(p).shift < 0)
  assert.notEqual(style(p).strong, 0.5)
})

test('a surprising overtake is weaker evidence against a hand when it was forced', () => {
  const trick = [
    { seat: 0, card: 5 },
    { seat: 1, card: 11 },
  ]
  const v = { trick, me: 2, played: [], won: [0, 0, 0], calls: [1, 0, 2] }
  const weight = playEvidence(v, [null, null, null], [style(), style(), style()])
  assert.ok(weight([[3], [1], [2]]) < weight([[3], [12], [2]]))
})

test('tree learning is separate from evaluation and unseen hands cannot influence its choices', () => {
  const view = {
    phase: 'play',
    hand: [0, 1, 2],
    turn: 0,
    me: 0,
    size: 3,
    played: [],
    trick: [],
    scores: [0, 0],
    won: [0, 0],
    calls: [1, 2],
  }
  const search = createSearch(view, ['Medium', 'Medium'], seeded(27))
  for (let i = 0; i < 4096; i++) search.warmup()
  for (let i = 0; i < 512; i++) search.add([1, 3])
  const stats = search.results(0)
  assert.equal(stats.trials, 512)
  assert.equal(stats.tree.trained, 4096)
  assert.ok(stats.tree.revisits > 0)
  assert.ok(stats.rows.every((r) => Math.abs(r.lead.reduce((a, b) => a + b, 0) - 1) < 1e-10))
  assert.ok(stats.playedGap.margin >= 0)
})

test('recap uses only personal information, with no hindsight from revealed cards', () => {
  const g = new Game(4, seeded(10))
  g.call(0, 2)
  const move = g.history[0]
  const a = reviewer()(move, Array(4).fill('Medium'))
  move.before.known[1] = []
  const b = reviewer()(move, Array(4).fill('Medium'))
  assert.deepEqual(a, b)
  assert.ok(Number.isFinite(a.win) && a.trials >= 256)
  const mock = {
    trials: 256,
    rows: [
      { action: 1, score: 8, win: 0.5 },
      { action: 2, score: 7, win: 0.49 },
    ],
    playedGap: { gap: 0.01, margin: 0.02 },
  }
  assert.equal(grade(mock, 2).grade, 'Close')
  mock.playedGap = { gap: 0.12, margin: 0.02 }
  assert.equal(grade(mock, 2).grade, 'Blunder')
})

test('switching perspectives resumes each accumulator and invalidates them on new positions', async () => {
  const messages = []
  globalThis.self = { postMessage: (r) => messages.push(r) }
  await import('../public/worker.js')
  const view = {
    me: 0,
    hand: [25, 13],
    known: [
      [25, 13],
      [51, 0],
    ],
    size: 2,
    phase: 'call',
    played: [],
    trick: [],
    won: [0, 0],
    scores: [0, 0],
    calls: [null, null],
  }
  const send = (id, open) =>
    self.onmessage({ data: { id, open, view: structuredClone(view), levels: ['Medium', 'Medium'] } })
  try {
    async function start(id, open, min) {
      send(id, open)
      for (let i = 0; i < 100 && !messages.some((m) => m.id === id && m.trials >= min); i++)
        await new Promise((resolve) => setTimeout(resolve, 5))
    }
    await start(1, false, 96)
    await start(2, true, 96)
    self.onmessage({ data: { id: 22, pause: true } })
    await start(3, false, 96)
    assert.ok(messages.find((m) => m.id === 3).trials >= 96)
    await start(4, true, 96)
    assert.ok(messages.find((m) => m.id === 3 && m.trials > 48))
    assert.ok(messages.find((m) => m.id === 4 && m.trials > 48))
    assert.equal(
      messages.find((m) => m.id === 3).coverage[0].one,
      messages.find((m) => m.id === 1).coverage[0].one,
    )
    assert.equal(messages.find((m) => m.id === 4).coverage[0].one, 1)
    view.scores[0] = 5
    await start(5, false, 48)
    assert.equal(messages.find((m) => m.id === 5).trials, 48)
  } finally {
    self.onmessage({ data: { id: 6 } })
    delete globalThis.self
  }
})
