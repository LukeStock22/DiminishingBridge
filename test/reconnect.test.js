import test from 'node:test'
import assert from 'node:assert/strict'
import { createReconnect, idleAfter } from '../public/reconnect.js'

function page() {
  let time = 0, connects = 0
  const timers = []
  const link = createReconnect({ connect: () => connects++, now: () => time, later: (run) => timers.push(run) })
  return { link, timers, pass: (ms) => { time += ms }, connects: () => connects }
}

test('a page in use reconnects by itself', () => {
  const { link, timers, pass, connects } = page()
  pass(idleAfter - 1)
  assert.equal(link.closed(), true)
  timers[0]()
  assert.equal(connects(), 1)
})

test('a forgotten page leaves the server asleep until it is used', () => {
  const { link, timers, pass, connects } = page()
  pass(15 * 60000)
  assert.equal(link.idle(), true)
  assert.equal(link.closed(), false)
  assert.equal(timers.length, 0)
  pass(8 * 3600000)
  assert.equal(connects(), 0)
  link.use()
  link.use()
  assert.equal(connects(), 1)
  assert.equal(link.idle(), false)
  assert.equal(link.closed(), true)
})

test('retries stop once an unattended page has been idle long enough', () => {
  const { link, timers, pass } = page()
  while (link.closed()) pass(60000)
  assert.equal(timers.length, 5)
})

test('a page the server put to rest waits for its next use', () => {
  const { link, timers, connects } = page()
  link.rest()
  assert.equal(timers.length, 0)
  link.use()
  assert.equal(connects(), 1)
})
