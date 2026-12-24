import test from 'node:test'
import assert from 'node:assert/strict'
import { bidReveal } from '../public/bid-reveal.js'

const players = [{ name: 'Alice' }, { name: '<Bob>' }, { name: 'Cara' }]
const escape = (s) => s.replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const timing = { duration: 4800, remaining: 2800 }

test('tied highest bids show only tied contenders and point to the chosen leader', () => {
  const html = bidReveal({ active: [2, 0, 1], calls: [3, 1, 3], turn: 2 }, players, 2, escape, timing)
  assert.match(html, /Highest bid tied/)
  assert.match(html, />1<\/i> You/)
  assert.match(html, />2<\/i> &lt;Bob&gt;/)
  assert.match(html, /&lt;Bob&gt; leads the first trick/)
  assert.match(html, /--spin:810deg/)
  assert.match(html, /--elapsed:-2000ms/)
  assert.doesNotMatch(html, />3<\/i> Alice/)
})

test('a unique highest bid reveals the leader without a wheel', () => {
  const html = bidReveal({ active: [0, 1], calls: [2, 1], turn: 0 }, players, 0, escape, timing)
  assert.match(html, /You lead the first trick/)
  assert.doesNotMatch(html, /reveal-wheel/)
})
