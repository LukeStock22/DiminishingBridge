import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { WebSocket } from 'ws'

test('a committed private game resumes after an abrupt server restart', { timeout: 60000 }, async (t) => {
  const db = await PGlite.create()
  const postgres = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 })
  await postgres.start()
  t.after(async () => { await postgres.stop(); await db.close() })
  const databaseUrl = `postgresql://postgres@${postgres.getServerConn()}/postgres?sslmode=disable`
  const servers = []
  const sockets = []
  t.after(() => { for (const ws of sockets) ws.terminate(); for (const server of servers) server.kill('SIGKILL') })
  async function start() {
    const server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, DATABASE_URL: databaseUrl, PORT: '0', HOST: '127.0.0.1' },
    })
    servers.push(server)
    let failure = ''
    server.stderr.on('data', (bytes) => { failure += bytes.toString() })
    const startup = await Promise.race([
      once(server.stdout, 'data').then(([data]) => data),
      once(server, 'exit').then(() => { throw Error('Server failed to start: ' + failure) }),
    ])
    return { server, url: 'ws://127.0.0.1:' + startup.toString().trim().split(' ').at(-1) }
  }
  async function connect(url, message) {
    const ws = new WebSocket(url)
    sockets.push(ws)
    await once(ws, 'open')
    const received = once(ws, 'message')
    ws.send(JSON.stringify(message))
    const [raw] = await received
    return { ws, state: JSON.parse(raw) }
  }
  async function action(client, type, value) {
    const received = once(client.ws, 'message')
    client.ws.send(JSON.stringify({ type, value, version: client.state.version }))
    const [raw] = await received
    client.state = JSON.parse(raw)
    assert.equal(client.state.error, undefined)
    return client.state
  }
  const first = await start()
  const host = await connect(first.url, { type: 'create', name: 'Host' })
  const { code, token } = host.state
  const roster = once(host.ws, 'message')
  const guest = await connect(first.url, { type: 'join', code, name: 'Guest' })
  // The host receives the roster update after the guest joins.
  host.state = JSON.parse((await roster)[0])
  const playing = await action(host, 'start')
  const hand = playing.view.hand
  const called = await action(host, 'call', { round: 1, call: 0 })
  assert.equal(called.view.called[0], true)
  first.server.kill('SIGKILL')
  await once(first.server, 'exit')
  const second = await start()
  const resumed = await connect(second.url, { type: 'resume', code, token })
  assert.deepEqual(resumed.state.view.hand, hand)
  assert.equal(resumed.state.view.calls[0], 0)
  assert.equal(resumed.state.view.called[0], true)
  assert.equal(resumed.state.view.known, undefined)
  assert.equal(resumed.state.history, undefined)
  // Someone opening an invite has no seat yet, so the page must not treat it as a lost one.
  const visitor = await connect(second.url, { type: 'resume', code })
  assert.equal(visitor.state.error, 'Your seat is no longer available.')
  assert.equal(visitor.state.unseated, true)
  const denied = await connect(second.url, { type: 'resume', code, token: 'invalid' })
  assert.equal(denied.state.unseated, false)
  assert.equal(denied.state.expired, true)
  assert.equal(guest.state.players[0].name, 'Host')
})
