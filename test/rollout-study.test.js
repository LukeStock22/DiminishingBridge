import { createHash } from 'node:crypto'
import { historyLesson, liveLesson } from '../public/model-lessons.js'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../game.js'
import { seeded, createSearch } from '../public/model.js'
import { forecastSearch, withForecast } from '../public/forecast.js'
import { specialist, evaluatePosition } from '../scripts/rollout-study.js'
import { compare } from '../scripts/rollout-report.js'
import { comparison } from '../scripts/multi-focus.js'
import { game } from '../scripts/game-strategy.js'
import { legal } from '../public/rules.js'

test('trained specialists cover exactly the feasible longer hands and play legal cards', () => {
  let groups = 0
  for (let n = 2; n <= 8; n++) {
    const pick = specialist(n)
    const depths = new Set()
    const bank = Object.assign([], {
      accept: (k) => k >= 6 && k <= 8,
      focus: (h, p, c, s, z, a, b) => {
        const x = comparison(h, p, c, s, z, a, b)
        assert.equal(x.length, 60)
        assert.ok(x.every((v) => Number.isInteger(v) && v >= 0 && v < 1024))
        assert.ok(legal(h, p).includes(pick(h, p, c, s, z)))
        depths.add(h.length)
        return x
      },
    })
    for (let seed = 1; seed <= 3; seed++) game(seed, n, null, () => {}, bank)
    assert.deepEqual(
      [...depths].sort(),
      [6, 7, 8].filter((k) => k * n <= 52),
    )
    groups += depths.size
  }
  assert.equal(groups, 18)
})

test('search uses public scores only and preserves the live policy when the override declines', () => {
  const g = new Game(4, seeded(101))
  g.size = 6
  g.hands = g.hands.map((h) => h.slice(0, g.size))
  g.scores = [5, 12, 19, 3]
  const v = g.view(0)
  const levels = Array(4).fill(null)
  const live = forecastSearch(v, levels, seeded(230))
  let seen = 0
  const research = withForecast(
    v,
    levels,
    createSearch(v, levels, seeded(230), undefined, undefined, undefined, (h, p, c, s, z) => {
      assert.deepEqual(s, [5, 12, 19, 3])
      assert.equal(z, 6)
      assert.deepEqual(Object.keys(c).sort(), ['calls', 'info', 'seat', 'won'])
      seen++
    }),
  )
  const pick = specialist(4)
  const upgraded = createSearch(v, levels, seeded(230), undefined, undefined, undefined, pick)
  for (let i = 0; i < 32; i++) {
    const future = [111, 222, 333, 444]
    for (const search of [live, research, upgraded]) search.add(future)
  }
  assert.ok(seen > 0)
  assert.deepEqual(live.results(), research.results())
  assert.notDeepEqual(
    live.results().rows.map((r) => r.score),
    upgraded.results().rows.map((r) => r.score),
  )
})

test('recommendation comparisons replay every action and count ties for either top choice', () => {
  const r = evaluatePosition(0, 40, 8)
  assert.deepEqual(r.approaches[1], r.approaches[2])
  assert.equal(r.referenceRows.length, 5)
  const pair = {
    approaches: [[{ action: 0 }], [{ action: 1 }]],
    replays: 8,
    referenceRows: [0, 1].map((action) => ({ action, wins: 4, points: 12, exact: 2 })),
  }
  const score = compare([pair], 0, 1)
  assert.equal(score.changes, 1)
  assert.equal(score.scores[1].top, 1)
  assert.equal(score.scores[0].top, 1)
  assert.equal(score.win.gain, 0)
  assert.equal(score.win.margin, null)
})

test('published studies and guide agree on tested depths, budgets and release decision', () => {
  const load = (name) =>
    JSON.parse(readFileSync(new URL('../research/' + name + '.json', import.meta.url)))
  const extension = load('specialists/extended')
  assert.equal(extension.models.length, 18)
  assert.equal(
    extension.models.reduce((s, m) => s + m.examples, 0),
    2837928,
  )
  for (const { seats, left, sha256 } of extension.models) {
    const bytes = readFileSync(
      new URL('../research/specialists/' + seats + '-' + left + '.json', import.meta.url),
    )
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256)
  }
  const confirmation = extension.studies.confirmation.find((r) => r.count === 0)
  assert.equal(confirmation.n, 448000)
  assert.equal(confirmation.gained - confirmation.lost, 6214)
  const { rows, groups } = load('rollout-report')
  assert.equal(rows.length, 160)
  assert.equal(
    rows.reduce((s, r) => s + r.referenceRows.length, 0),
    777,
  )
  assert.ok(rows.every((r, i) => r.index === i && r.budget === 100000 && r.replays === 2048))
  const result = compare(rows, 0, 2)
  assert.deepEqual(result, groups.all.extendedVsLive)
  assert.deepEqual(
    result.scores.map((r) => r.top),
    [114, 117],
  )
  assert.equal(result.changes, 16)
  assert.ok(result.win.margin > Math.abs(result.win.gain))
  const guide = historyLesson()
  assert.match(guide, /117 of 160/)
  assert.match(guide, /Keep Generation 6 and dynamic V2/)
  assert.match(liveLesson(), /45 specialist models/)
  for (const value of load('continuation-check').groups.all.brier.means.filter((_, i) => i !== 1)) {
    assert.ok(guide.includes(value.toFixed(6)))
  }
})
