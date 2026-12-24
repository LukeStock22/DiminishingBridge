import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyHands, dailyTrials, handCount, handTime, lockBid, prepareAnalysis, scoreBid, scoreColor, trials } from '../public/daily.js'
import { bidAnalysis, bidRates } from '../public/daily-worker.js'

test('daily deals repeat by UTC date, cover every legal size and follow the seat mix', () => {
  assert.equal(handCount, 7)
  assert.deepEqual(dailyHands('2026-12-24'), dailyHands('2026-12-24'))
  assert.notDeepEqual(dailyHands('2026-12-24'), dailyHands('2026-12-25'))
  const totals = Array(9).fill(0),
    sizes = totals.map(() => new Set())
  for (let i = 0; i < 1000; i++) {
    const hands = dailyHands(new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10))
    assert.equal(hands.length, 7)
    for (const { count, size, hand } of hands) {
      assert.ok(count >= 3 && count <= 8 && size >= 1 && size * count <= 52)
      assert.equal(hand.length, size)
      assert.equal(new Set(hand).size, size)
      assert.ok(hand.every((c) => c >= 0 && c < 52))
      totals[count]++
      sizes[count].add(size)
    }
  }
  for (let i = 3; i <= 8; i++) {
    assert.ok(Math.abs(totals[i] / 7000 - (i <= 6 ? 0.2 : 0.1)) < 0.02)
    assert.equal(sizes[i].size, Math.floor(52 / i))
  }
})

test('bid lock enforces one legal choice or a timeout per hand including on resume', () => {
  const hands = dailyHands('2026-11-03')
  assert.equal(handTime, 15000)
  const game = { bids: [], deadline: handTime }
  assert.equal(lockBid(game, hands, hands[0].size + 1, 50), false)
  assert.equal(lockBid(game, hands, 0, 14999), true)
  assert.equal(lockBid(game, hands, 1, 14999), false)
  game.deadline = 30000
  const resumed = JSON.parse(JSON.stringify(game))
  assert.equal(lockBid(resumed, hands, 1, 30000), true)
  assert.deepEqual(resumed.bids, [0, null])
  for (let i = 2; i < handCount; i++) {
    resumed.deadline = 60000
    assert.equal(lockBid(resumed, hands, hands[i].size, 55555), true)
  }
  assert.equal(lockBid(resumed, hands, 1, 55555), false)
})

test('daily score uses exact-call gaps and gives full credit for ties', () => {
  assert.deepEqual(scoreBid([0.25, 0.5, 0.5], 0), {
    best: 0.5,
    optimal: [1, 2],
    chance: 0.25,
    score: 75,
  })
  assert.equal(scoreBid([0.25, 0.5, 0.5], 2).score, 100)
  assert.equal(scoreBid([0.25, 0.5, 0.5], null).score, 0)
  assert.equal(scoreBid([1, 0], 1).score, 0)
})

test('score colors distinguish perfect results and interpolate between performance cutoffs', () => {
  assert.equal(scoreColor(100), '#cfb8ff')
  assert.equal(scoreColor(95), 'rgb(129 217 169)')
  assert.equal(scoreColor(90), 'rgb(241 206 115)')
  assert.equal(scoreColor(80), 'rgb(255 142 129)')
  assert.equal(scoreColor(0), scoreColor(80))
  assert.equal(scoreColor(92.5), 'rgb(185 212 142)')
  assert.notEqual(scoreColor(100, false), scoreColor(100))
})

test('daily worker evaluates every legal bid with stable personal simulations', () => {
  for (const { count, size, hand, seed } of dailyHands('2026-12-19')) {
    const rates = bidRates({ count, size, hand, seed }, 16)
    assert.equal(rates.length, size + 1)
    assert.ok(rates.every((p) => p >= 0 && p <= 1))
    assert.deepEqual(rates, bidRates({ count, size, hand, seed }, 16))
  }
  assert.deepEqual(bidRates({ count: 5, size: 1, hand: [51], seed: 14 }, 64), [0, 1])
})

test('custom daily challenges respect both ranges, fixed sizes and deck capacity', () => {
  const config = { rounds: 30, minPlayers: 4, maxPlayers: 8, minCards: 8, maxCards: 9 }
  const hands = dailyHands('2026-12-24', config)
  assert.equal(hands.length, 30)
  assert.ok(
    hands.every(
      (h) => h.count >= 4 && h.count <= 6 && h.size >= 8 && h.size <= 9 && h.count * h.size <= 52,
    ),
  )
  assert.throws(() => dailyHands('2026-12-24', { ...config, minPlayers: 7 }))
  const [one] = dailyHands('2026-12-24', {
    rounds: 1,
    minPlayers: 8,
    maxPlayers: 8,
    minCards: 1,
    maxCards: 1,
  })
  assert.equal(one.count, 8)
  assert.equal(one.hand.length, 1)
})

test('untimed hands accept valid bids without expiring', () => {
  const hands = dailyHands('2026-12-24')
  const game = { bids: [], deadline: -1 }
  assert.equal(lockBid(game, hands, hands[0].size + 1, Date.now()), false)
  assert.equal(lockBid(game, hands, 0, Date.now()), true)
  assert.deepEqual(game.bids, [0])
  assert.equal(game.deadline, 0)
})

test('unlimited seeds produce repeatable deals distinct from the fixed daily challenge', () => {
  const day = '2026-12-24'
  assert.deepEqual(dailyHands(day, undefined, 42), dailyHands(day, undefined, 42))
  assert.notDeepEqual(dailyHands(day, undefined, 42), dailyHands(day, undefined, 43))
  assert.notDeepEqual(dailyHands(day, undefined, 42), dailyHands(day))
})

test('changing the simulation count clears old analysis while preserving the daily run', () => {
  assert.equal(dailyTrials, 10000)
  assert.equal(trials, 4096)
  const game = { bids: [0], deadline: 123, rates: [[0.4, 0.6]], scores: [[2, 3]] }
  prepareAnalysis(game, dailyTrials)
  assert.deepEqual(game, { bids: [0], deadline: 123, rates: [], scores: [], analysisTrials: 10000 })
  game.rates.push([0.4, 0.6])
  game.scores.push([2, 3])
  prepareAnalysis(game, dailyTrials)
  assert.equal(game.rates.length, 1)
  prepareAnalysis(game, trials)
  assert.deepEqual(game.rates, [])
  assert.deepEqual(game.scores, [])
})

test('daily worker uses the requested simulation count', async () => {
  const hand = dailyHands('2026-12-19')[0]
  const messages = []
  globalThis.self = { postMessage: (message) => messages.push(message) }
  try {
    await import('../public/daily-worker.js?worker-test')
    self.onmessage({ data: { hands: [hand], count: 16 } })
    assert.deepEqual(messages, [{ index: 0, ...bidAnalysis(hand, 16) }])
  } finally {
    delete globalThis.self
  }
})
