import { createHash } from 'node:crypto'
import { historyLesson } from '../public/model-lessons.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { game } from '../scripts/game-strategy.js'
import { policy, comparison } from '../scripts/multi-focus.js'
import { legal, label } from '../public/rules.js'
import { predict } from '../scripts/focus-cards.js'
import { observations } from '../public/strategy.js'
import { pairedLog10 } from '../scripts/specialist-results.js'
import { Game } from '../game.js'
import { seeded } from '../public/strategy.js'
import { learnedCall } from '../public/bidding.js'

const model = JSON.parse(readFileSync(new URL('../research/specialists/4-4.json', import.meta.url)))
const base = policy({}, 0.01)

test('one four-card switch changes two rival bonuses and the game winner in the guide replay', () => {
  const candidate = policy({ 4: model }, 0.01)
  for (const use of [false, true]) {
    let after
    let changes = 0
    const winner = game(6712, 4, (hand, pile, ctx, scores, size) => {
      const a = base(hand, pile, ctx, scores, size)
      if (size === 6 && !after) after = scores.slice()
      if (size !== 7 || hand.length !== 4) return a
      const b = candidate(hand, pile, ctx, scores, size)
      assert.equal(label(a), 'A♣')
      assert.equal(label(b), 'J♠')
      assert.deepEqual(hand.map(label), ['J♠', 'Q♠', 'A♣', '2♦'])
      assert.deepEqual(
        pile.map((p) => label(p.card)),
        ['10♥', '5♥', '6♥'],
      )
      const x = comparison(hand, pile, ctx, scores, size, a, b)
      assert.deepEqual(
        x,
        [
          7, 4, 3, 28, 1, 0, 11, 9, 28, 0, 51, 41, 1, 1, 2, 1, 0, 0, 14, 0, 8, 0, 0, 0, 96, 1, 8, 1, 1,
          11, 2, 9, 0, 0, 17, 17, 0, 11, 4, 53, 0, 0, 27, 4, 0, 2, 2, 36, 34, 132, 0, 0, 1, 1, 3, 51, 17,
          179, 0, 0,
        ],
      )
      assert.equal((predict(model.trees, x) * 100).toFixed(2), '2.68')
      changes++
      return use ? b : a
    })
    assert.equal(changes, 1)
    assert.deepEqual(after, use ? [54, 45, 38, 63] : [54, 56, 47, 63])
    assert.equal(winner, use ? 0 : 1)
  }
})

test('never use another seat count or depth, override a forced play or switch at the threshold', () => {
  const ctx = { seat: 0, won: [0, 0, 0, 0], calls: [1, 0, 2, 1], info: observations(4) }
  const scores = [0, 0, 0, 0],
    hand = [1, 2, 3, 14]
  const run = (m, trick = []) => policy(m, 0.01)(hand, trick, ctx, scores, 4)
  const synthetic = { seats: 4, left: 4, trees: [0.01] }
  assert.equal(run({ 4: synthetic }), run({}))
  assert.equal(run({ 3: synthetic }), run({}))
  assert.throws(() => run({ 4: { ...synthetic, seats: 3 } }), /Wrong specialist/)
  assert.throws(() => run({ 4: { ...synthetic, left: 5 } }), /Wrong specialist/)
  assert.equal(run({ 4: { ...synthetic, trees: [1] } }, [{ seat: 3, card: 23 }]), 14)
})

test('all 27 training groups encode only integer public features with correct remaining card counts', () => {
  for (let n = 2; n <= 10; n++) {
    const found = new Set()
    const bank = Object.assign([], {
      accept: (k) => k >= 3 && k <= 5,
      focus: (h, p, c, s, size, a, b) => {
        const x = comparison(h, p, c, s, size, a, b)
        assert.equal(x.length, 60)
        assert.equal(x[1], n)
        assert.equal(x[38], h.length)
        const live = (n - 1) * h.length - p.length
        assert.equal(x[7], Math.round((32 * live) / (live + 52 - size * n)))
        assert.ok(x.every((v) => Number.isInteger(v) && v >= 0 && v < 1024))
        assert.ok(legal(h, p).includes(a) && legal(h, p).includes(b) && a !== b)
        found.add(h.length)
        return x
      },
    })
    for (let seed = 0; seed < 5 && found.size < 3; seed++)
      game(seed, n, null, (x, b, y) => assert.ok(Math.abs(y) <= 1), bank)
    assert.deepEqual([...found].sort(), [3, 4, 5])
  }
})

test('exact paired probabilities handle ties, symmetry and underflow', () => {
  assert.equal(pairedLog10(0, 0), 0)
  assert.ok(Math.abs(pairedLog10(1, 4) - Math.log10(12 / 32)) < 1e-12)
  assert.equal(pairedLog10(18, 3), pairedLog10(3, 18))
  assert.ok(Math.abs(pairedLog10(5000, 0) + 4999 * Math.log10(2)) < 1e-10)
})

test('all specialist policies play legal cards and match the live rules engine on the same deals', () => {
  for (let n = 2; n <= 10; n++) {
    const models = {}
    for (const k of [3, 4, 5])
      models[k] = JSON.parse(
        readFileSync(new URL('../research/specialists/' + n + '-' + k + '.json', import.meta.url)),
      )
    const pick = policy(models, 0.01)
    const actor = n - 1
    const seed = 52900 + n
    const match = new Game(n, seeded(seed))
    const trace = []
    const result = game(
      seed,
      n,
      (h, p, c, s, z) => {
        const action = pick(h, p, c, s, z)
        trace.push(action)
        return action
      },
      null,
      null,
      null,
      null,
      actor,
    )
    const actions = []
    while (!match.finalists) {
      if (match.phase === 'round') match.nextRound()
      else if (match.phase === 'call') {
        for (let i = 0; i < n; i++) match.call(i, learnedCall(match.hands[i], n))
      } else if (match.phase === 'trick') match.collect()
      else {
        const seat = match.turn,
          v = match.view(seat)
        const ctx = {
          seat,
          calls: v.calls,
          won: v.won,
          info: observations(n, [...v.played, ...v.trick]),
        }
        const action = (seat === actor ? pick : base)(v.hand, v.trick, ctx, v.scores, v.size)
        if (seat === actor) actions.push(action)
        match.play(seat, action)
      }
    }
    assert.deepEqual(actions, trace)
    assert.ok(match.finalists.includes(result))
  }
})

test('archived results cover every frozen model, both matched comparisons and the guide totals', () => {
  const report = JSON.parse(
    readFileSync(new URL('../research/specialists/results.json', import.meta.url)),
  )
  assert.equal(report.models.length, 27)
  assert.equal(
    report.models.reduce((sum, m) => sum + m.examples, 0),
    5167613,
  )
  for (const model of report.models) {
    const bytes = readFileSync(
      new URL('../research/specialists/' + model.seats + '-' + model.left + '.json', import.meta.url),
    )
    assert.equal(createHash('sha256').update(bytes).digest('hex'), model.sha256)
  }
  const lesson = historyLesson()
  for (const k of ['combined', 'repeat']) {
    const sizes = report.studies[k].filter((r) => r.count)
    assert.equal(sizes.length, 9)
    for (const r of sizes)
      assert.ok(
        r.n === 32000 && r.gained > r.lost && pairedLog10(r.gained, r.lost) < Math.log10(0.05 / 9),
      )
  }
  assert.match(lesson, /1,022 extra wins/)
  assert.doesNotMatch(lesson, /MULTI_RESULTS|undefined|NaN/)
})
