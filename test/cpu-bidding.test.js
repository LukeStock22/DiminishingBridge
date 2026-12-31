import test from 'node:test'
import assert from 'node:assert/strict'
import { bidOptions, cpuCall, selectBid, toleranceFor } from '../public/cpu-bidding.js'
import { botMove, cardSearch, cardSims, futureScores, liveDecision, seeded } from '../public/model.js'
import { estimateCall } from '../public/strategy.js'
import { forecastSearch } from '../public/forecast.js'
import { resolveProfile, revealedCPU } from '../public/opponents.js'
import { deal, laterSizes } from '../public/rules.js'
import { Game } from '../game.js'

test('bidding tolerances are absolute percentage points and choose the extremes', () => {
  const rows = [
    { call: 0, exact: 0.54, score: 5.4 }, { call: 1, exact: 0.58, score: 6.8 },
    { call: 2, exact: 0.60, score: 8 }, { call: 3, exact: 0.56, score: 8.6 },
    { call: 4, exact: 0.50, score: 9 },
  ]
  assert.equal(selectBid(rows, 'Cautious', 0.03), 1)
  assert.equal(selectBid(rows, 'Bold', 0.05), 3)
  assert.equal(selectBid(rows, 'Medium'), 4)
  assert.equal(selectBid(rows, 'Bold', 0), 2)
})

test('CPU bids stay legal across table sizes and are invariant to hand order', () => {
  const random = seeded(26122901)
  for (let count = 2; count <= 10; count++) for (let n = 0; n < 100; n++) {
    const size = 1 + n % Math.floor(52 / count), hand = deal(count, size, random)[0]
    const rows = bidOptions(hand, count), best = Math.max(...rows.map((r) => r.exact))
    for (const style of ['Medium', 'Bold', 'Cautious']) {
      const call = cpuCall(hand, count, style)
      assert.ok(Number.isInteger(call) && call >= 0 && call <= size)
      assert.equal(call, cpuCall([...hand].reverse(), count, style))
      if (style !== 'Medium') assert.ok(rows.find((r) => r.call === call).exact >= best - toleranceFor(style, count))
    }
    const view = { hand, me: 0, phase: 'call', size, calls: Array(count).fill(null) }
    for (const draw of [0, 0.34, 0.67, 0.99999]) {
      assert.equal(botMove(view, Array(count).fill('Easy'), () => draw),
        Math.max(0, Math.min(size, estimateCall(hand, count) + Math.floor(draw * 3) - 1)))
      assert.equal(botMove(view, Array(count).fill('Random'), () => draw), Math.floor(draw * (size + 1)))
    }
  }
})

test('Hard bids like Medium, and Hard, Bold and Cautious search their cards', () => {
  assert.deepEqual(cardSims, { Hard: 128, Bold: 32, Cautious: 32 })
  const game = new Game(4, seeded(26122911)), all = (type) => Array(4).fill(type)
  for (let seat = 0; seat < 4; seat++) {
    const view = game.view(seat)
    assert.equal(botMove(view, all('Hard')), botMove(view, all('Medium')))
    assert.ok(botMove(view, all('Cautious')) <= botMove(view, all('Bold')))
  }
  for (let seat = 0; seat < 4; seat++) game.call(seat, 3)
  const view = game.view(game.turn)
  for (const type of ['Hard', 'Bold', 'Cautious']) {
    const { action, trials } = cardSearch(view, type, { random: seeded(5) })
    assert.equal(trials, cardSims[type])
    assert.equal(botMove(view, all(type), seeded(5)), action)
  }
})

test('God recommendations match the live panel at the same simulation budget', () => {
  const game = new Game(4, seeded(26122907))
  for (const view of [game.view(0), (() => {
    game.size = 3
    game.hands = game.hands.map((h) => h.slice(0, 3))
    for (let seat = 0; seat < 4; seat++) game.call(seat, 1)
    return game.view(game.turn)
  })()]) {
    const levels = view.calls.map(() => null), search = forecastSearch(view, levels, seeded(858193))
    if (search.warmup) for (let i = 0; i < 1024; i++) search.warmup()
    const rng = seeded(4928347), budget = search.finished ? 1 : 96
    for (let i = 0; i < budget; i++) search.add(futureScores(laterSizes(view), levels, rng))
    assert.equal(liveDecision(view, { budget }).action, search.results().rows[0].action)
  }
})

test('Mystery excludes God and reveals its identity only after game end', () => {
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => resolveProfile('Mystery', () => (i + 0.5) / 6)),
    ['Easy', 'Medium', 'Hard', 'Cautious', 'Bold', 'Random'])
  const player = { level: 'Mystery', strategy: 'Hard' }
  assert.deepEqual(revealedCPU(player, false), {})
  assert.deepEqual(revealedCPU(player, true), { revealedProfile: 'Hard' })
  assert.deepEqual(revealedCPU({ level: 'Mystery' }, true), {})
  assert.deepEqual(revealedCPU({ level: 'Medium', strategy: 'Medium' }, true), {})
})
