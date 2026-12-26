import test from 'node:test'
import assert from 'node:assert/strict'
import { checks, seats } from '../public/level-check.js'
import { bidAnalysis } from '../public/daily-worker.js'
import { forecastSearch } from '../public/forecast.js'
import { simulateRounds, seeded } from '../public/model.js'
import { emptyProfile } from '../public/opponents.js'
import { learned, remember } from '../public/learned.js'
import { gameShareText } from '../public/game-share.js'
import { readPlace, reviewId, savePlace } from '../public/review-place.js'

export function solve({ view, hand }, trials = 6000) {
  const n = seats.length
  const full = {
    phase: 'play', me: 0, turn: 0, rounds: 13, trick: [], active: [0, 1, 2, 3], called: Array(n).fill(true),
    profiles: seats.map(emptyProfile), hand, ...view, played: view.played.map((card, i) => ({ card, seat: i % n })),
  }
  const search = forecastSearch(full, Array(n).fill(null), seeded(31))
  const random = seeded(5)
  const west = new Map()
  for (let i = 0; i < 256; i++) search.warmup?.()
  for (let i = 0; i < trials; i++)
    search.add(simulateRounds(view.size - 1, 1, n, random), false, ({ action, won, weight }) => {
      const entry = west.get(action) ?? [0, 0]
      entry[0] += weight * Number(won[1] === view.calls[1])
      entry[1] += weight
      west.set(action, entry)
    })
  return search.results().rows.map((row) => ({ action: row.action, win: 100 * row.win, exact: 100 * row.exact, score: row.score, west: 100 * west.get(row.action)[0] / west.get(row.action)[1] }))
}

test('the odds shown after each level question match the engine', () => {
  const { deal, hand, options, best } = checks['Start here']
  const { rates } = bidAnalysis({ ...deal, hand }, deal.trials)
  for (const [call, chance] of options) assert.ok(Math.abs(100 * rates[call] - chance) < 0.1, `${call}: ${100 * rates[call]}`)
  assert.equal(rates.indexOf(Math.max(...rates)), best)
  for (const name of ['Read the odds', 'How it works']) {
    const check = checks[name]
    const rows = solve(check)
    if (process.env.SHOW) console.log(name, rows)
    for (const [card, win, exact] of check.options) {
      const row = rows.find(({ action }) => action === card)
      assert.ok(Math.abs(row.win - win) < 0.1 && Math.abs(row.exact - exact) < 0.1, `${name} ${card}: ${row.win} ${row.exact}`)
    }
    assert.equal(rows.reduce((a, b) => (b.win > a.win ? b : a)).action, check.best)
  }
  // The explanation says Q♠ costs points and takes West's trick.
  const [queen, six] = [49, 30].map((card) => solve(checks['Read the odds']).find(({ action }) => action === card))
  assert.ok(six.score > queen.score && queen.west < six.west - 5)
})

const memory = () => {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }
}

test('chapters are ticked once and the last one opened is remembered', () => {
  const storage = memory()
  remember({ last: 'Simulation' }, storage)
  remember({ read: 'Simulation' }, storage)
  assert.deepEqual(remember({ read: 'Simulation' }, storage), { read: ['Simulation'], last: 'Simulation' })
  storage.setItem('bridge.learned', '{broken')
  assert.deepEqual(learned(storage), { read: [], last: undefined })
})

test('a review place returns only to the same game and a move that exists', () => {
  const storage = memory()
  const data = { code: 'ABCDEF', history: Array(20), scores: [10, 20] }
  const id = reviewId(data)
  savePlace(id, { open: true, overall: false, index: 7, section: 'play' }, storage)
  assert.deepEqual(readPlace(id, 20, storage), { open: true, overall: false, index: 7, section: 'play' })
  assert.equal(readPlace(id, 5, storage), null)
  assert.equal(readPlace(reviewId({ ...data, scores: [11, 20] }), 20, storage), null)
  savePlace(id, { open: false, overall: false, index: -1, section: 'all' }, storage)
  assert.deepEqual(readPlace(id, 20, storage), { open: false })
})

test('a shared game shows place, score and exact calls without other names', () => {
  const round = (calls, won) => ({ active: [0, 1, 2], calls, won, earned: won.map((w, i) => w + (w === calls[i] ? 10 : 0)) })
  const players = [{ name: 'Sam' }, { name: 'Robin', level: undefined }, { name: 'Atlas', level: 'Hard' }]
  const results = [round([1, 1, 0], [1, 2, 0]), round([2, 0, 0], [1, 0, 1]), round([3, 0, 0], [0, 1, 1])]
  const text = gameShareText({ players, scores: [12, 13, 12], results, seat: 0 }, 'https://example.org')
  assert.equal(text, 'Diminishing Bridge\n2nd of 3 against 2 players · 12 points\nExact calls: 1 of 3\n🟩🟨🟥\nhttps://example.org')
  assert.doesNotMatch(text, /Robin|Atlas/)
})
