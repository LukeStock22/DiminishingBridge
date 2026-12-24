import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyHands, handCount, handTime, lockBid, scoreBid } from '../public/daily.js'
import { bidRates } from '../public/daily-worker.js'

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
