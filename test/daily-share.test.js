import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyShareText, shareDaily } from '../public/daily-share.js'
import { dailyStreak, untilNext } from '../public/daily-history.js'

test('daily sharing summarizes scores without exposing bids or cards', () => {
  const rows = [
    { chance: 0.9, score: 100 }, { chance: 0.8, score: 95 },
    { chance: 0.7, score: 90 }, { chance: 0.6, score: 89 }, { chance: null, score: 0 },
  ]
  assert.equal(dailyShareText('2026-12-24', rows, 49, 50, 'https://example.com/?daily=1'),
    'Daily Bid · 2026-12-24 UTC\nExact call score: 74.8%\nExpected points lost: 2.0%\n🟪🟩🟨🟥⬛\nhttps://example.com/?daily=1')
})

test('daily sharing adds the rank and a streak of two or more days', () => {
  const rows = [{ chance: 0.9, score: 100 }]
  const text = (extra) => dailyShareText('2026-12-24', rows, 1, 1, 'u', extra).split('\n')
  assert.equal(text({ rank: 3, players: 12, streak: 5 })[3], 'Rank: 3rd / 12 · 5-day streak')
  assert.equal(text({ rank: 11, players: 12, streak: 1 })[3], 'Rank: 11th / 12')
  assert.equal(text({})[3], '🟪')
})

test('streaks survive until today ends and reset after a missed day', () => {
  assert.equal(dailyStreak(['2026-03-01', '2026-02-28', '2026-02-26'], '2026-03-01'), 2)
  assert.equal(dailyStreak(['2026-02-28', '2026-02-27'], '2026-03-01'), 2)
  assert.equal(dailyStreak(['2026-02-27'], '2026-03-01'), 0)
  assert.equal(dailyStreak([], '2026-03-01'), 0)
  assert.equal(untilNext(Date.parse('2026-03-01T20:58:55Z')), '3:01:05')
})

test('native sharing, cancellation, clipboard and manual fallback', async () => {
  let shared, copied
  assert.equal(await shareDaily('result', { share: async (value) => { shared = value } }), 'shared')
  assert.deepEqual(shared, { text: 'result' })
  assert.equal(await shareDaily('result', { share: async () => { throw { name: 'AbortError' } }, clipboard: { writeText: async () => { throw Error('must not copy') } } }), 'cancelled')
  assert.equal(await shareDaily('result', { clipboard: { writeText: async (text) => { copied = text } } }), 'copied')
  assert.equal(copied, 'result')
  assert.equal(await shareDaily('result', { share: async () => { throw Error('unsupported') }, clipboard: { writeText: async () => { throw Error('denied') } } }), 'manual')
  assert.equal(await shareDaily('result', {}), 'manual')
})
