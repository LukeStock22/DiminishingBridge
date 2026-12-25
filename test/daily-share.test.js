import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyShareText, shareDaily } from '../public/daily-share.js'

test('daily sharing summarizes scores without exposing bids or cards', () => {
  const rows = [
    { chance: 0.9, score: 100 }, { chance: 0.8, score: 95 },
    { chance: 0.7, score: 90 }, { chance: 0.6, score: 89 }, { chance: null, score: 0 },
  ]
  assert.equal(dailyShareText('2026-12-24', rows, 49, 50, 'https://example.com/?daily=1'),
    'Daily Bid · 2026-12-24 UTC\nExact call score: 74.8%\nExpected points lost: 2.0%\n🟪🟩🟨🟥⬛\nhttps://example.com/?daily=1')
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
