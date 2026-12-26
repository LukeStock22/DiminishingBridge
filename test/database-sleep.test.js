import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { WebSocket } from 'ws'
import { preparedPool } from '../storage.js'

test('tables are prepared once, on first use, and again after a failure', async () => {
  const calls = []
  let fail = true
  const pool = { query: async (sql) => { calls.push(sql); return sql }, connect: async () => 'client' }
  const lazy = preparedPool(pool, async (raw) => {
    await raw.query('prepare')
    if (fail) throw Error('asleep')
  })
  assert.deepEqual(calls, [])
  await assert.rejects(lazy.query('one'), /asleep/)
  fail = false
  assert.deepEqual(await Promise.all([lazy.query('two'), lazy.query('three'), lazy.connect()]), ['two', 'three', 'client'])
  assert.deepEqual(calls, ['prepare', 'prepare', 'two', 'three'])
})

test('starting up and showing the home page leave the database alone, and a forgotten page is let go', { timeout: 30000 }, async (t) => {
  let reached = 0
  const database = createServer((socket) => { reached++; socket.destroy() })
  database.listen(0, '127.0.0.1')
  await once(database, 'listening')
  t.after(() => database.close())
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', FORGOTTEN_MS: '400',
      DATABASE_URL: `postgresql://player@127.0.0.1:${database.address().port}/bridge?sslmode=disable` },
  })
  t.after(() => server.kill())
  const [startup] = await once(server.stdout, 'data')
  const host = '127.0.0.1:' + startup.toString().trim().split(' ').at(-1)
  assert.equal((await fetch(`http://${host}/`)).status, 200)
  assert.equal((await fetch(`http://${host}/api/config`)).status, 200)
  const home = new WebSocket('ws://' + host)
  const [code] = await once(home, 'close')
  assert.equal(code, 4001)
  assert.equal(reached, 0)
  // A real need still reaches it, and a failure is reported.
  const player = new WebSocket('ws://' + host)
  await once(player, 'open')
  player.send(JSON.stringify({ type: 'create', name: 'Host' }))
  const [reply] = await once(player, 'message')
  assert.match(JSON.parse(reply).error, /temporarily unavailable/)
  assert.ok(reached > 0)
})

test('a seated player is never let go for thinking', { timeout: 30000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, DATABASE_URL: '', PORT: '0', HOST: '127.0.0.1', FORGOTTEN_MS: '200' },
  })
  t.after(() => server.kill())
  const [startup] = await once(server.stdout, 'data')
  const player = new WebSocket('ws://127.0.0.1:' + startup.toString().trim().split(' ').at(-1))
  await once(player, 'open')
  player.send(JSON.stringify({ type: 'create', name: 'Host' }))
  await once(player, 'message')
  await new Promise((resolve) => setTimeout(resolve, 1200))
  assert.equal(player.readyState, 1)
})
