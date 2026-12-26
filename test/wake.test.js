import test from 'node:test'
import assert from 'node:assert/strict'
import { wakeFetch } from '../public/wake.js'

const site = (body = {}, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const page = (status = 200) => new Response('<p>Waking</p>', { status, headers: { 'content-type': 'text/html' } })
const stuck = ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
const quick = { again: 20, pause: 5, refusedPause: 5, limit: 1000 }

test('an awake site is asked once', async () => {
  let asked = 0, waits = 0
  const response = await wakeFetch('/x', { ...quick, onWaiting: () => waits++, fetcher: async () => { asked++; return site({ ok: 1 }) } })
  assert.deepEqual([await response.json(), asked, waits], [{ ok: 1 }, 1, 0])
})

test('a stuck request does not hold up a later answer, and is dropped', async () => {
  const signals = []
  let waits = 0
  const response = await wakeFetch('/x', { ...quick, onWaiting: () => waits++, fetcher: (url, options) => {
    signals.push(options.signal)
    return signals.length < 3 ? stuck(options) : Promise.resolve(site({ ok: 1 }))
  } })
  assert.deepEqual(await response.json(), { ok: 1 })
  assert.equal(waits, 2)
  assert.deepEqual(signals.map((signal) => signal.aborted), [true, true, false])
})

test('failures and the host page mean ask again, but every answer from the site counts', async () => {
  const answers = [() => { throw TypeError('Failed to fetch') }, () => page(), () => page(503), () => new Response('Too Many Requests', { status: 429, headers: { 'content-type': 'text/plain' } }), () => new Response('', { status: 502 }), () => new Response(null, { status: 401 })]
  let asked = 0
  assert.equal((await wakeFetch('/x', { ...quick, fetcher: async () => answers[asked++]() })).status, 401)
  assert.equal(asked, 6)
  assert.equal((await wakeFetch('/x', { ...quick, fetcher: async () => site({}, 503) })).status, 503)
})

test('it stops when the player leaves, and gives up in the end', async () => {
  const leave = new AbortController()
  let asked = 0
  const asking = wakeFetch('/x', { ...quick, signal: leave.signal, fetcher: (url, options) => { asked++; return stuck(options) } })
  leave.abort()
  await assert.rejects(asking, { name: 'AbortError' })
  await new Promise((resolve) => setTimeout(resolve, 60))
  assert.equal(asked, 1)
  await assert.rejects(wakeFetch('/x', { ...quick, limit: 50, fetcher: (url, options) => stuck(options) }), /did not answer/)
})
