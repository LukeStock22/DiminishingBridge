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

test('a quiet table is let go and can be resumed, while one move keeps everyone connected', { timeout: 30000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, DATABASE_URL: '', PORT: '0', HOST: '127.0.0.1', FORGOTTEN_MS: '1000' },
  })
  t.after(() => server.kill())
  const [startup] = await once(server.stdout, 'data')
  async function sit(message) {
    const ws = new WebSocket('ws://127.0.0.1:' + startup.toString().trim().split(' ').at(-1))
    await once(ws, 'open')
    ws.send(JSON.stringify(message))
    return { ws, state: JSON.parse((await once(ws, 'message'))[0]) }
  }
  const host = await sit({ type: 'create', name: 'Host' })
  const guest = await sit({ type: 'join', code: host.state.code, name: 'Guest' })
  const closed = once(guest.ws, 'close')
  for (let i = 0; i < 12; i++) {
    host.ws.send(JSON.stringify({ type: 'coach', value: i % 2 === 0 }))
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  assert.equal(host.ws.readyState, 1)
  assert.equal(guest.ws.readyState, 1)
  const [code, reason] = await closed
  assert.equal(code, 4001)
  assert.equal(reason.toString(), 'idle')
  const back = await sit({ type: 'resume', code: guest.state.code, token: guest.state.token })
  assert.equal(back.state.error, undefined)
  assert.equal(back.state.seat, guest.state.seat)
})
