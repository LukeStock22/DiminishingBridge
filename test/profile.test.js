import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { WebSocket } from 'ws'
import { cleanUsername } from '../auth.js'
import { playerIcons } from '../public/avatars.js'

test('usernames are tidied, and emails, markup and odd lengths are refused', () => {
  assert.equal(cleanUsername('  Big   Luke '), 'Big Luke')
  assert.equal(cleanUsername('Zoë_7'), 'Zoë_7')
  assert.equal(cleanUsername('   '), null)
  for (const bad of ['a', 'x'.repeat(19), 'a@b.com', '<b>hi', '...', 'You', 'guest', undefined, 5])
    assert.equal(cleanUsername(bad), undefined, String(bad))
})

test('a username shows on the leaderboards, and the last icon comes back at the next table', { timeout: 60000 }, async (t) => {
  const service = createServer((req, res) => {
    const email = /session_token=([^;]+)/.exec(req.headers.cookie)?.[1]
    const user = email && { id: email, name: '', email, emailVerified: true }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(user ? { user, session: { id: email, userId: email, token: email, expiresAt: new Date(Date.now() + 3600000) } } : null))
  }).listen(0, '127.0.0.1')
  await once(service, 'listening')
  const db = await PGlite.create()
  const postgres = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0, maxConnections: 10 })
  await postgres.start()
  const origin = 'http://127.0.0.1'
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1',
    DATABASE_URL: `postgresql://postgres@${postgres.getServerConn()}/postgres?sslmode=disable`,
    NEON_AUTH_BASE_URL: 'http://127.0.0.1:' + service.address().port, NEON_AUTH_COOKIE_SECRET: 'test-secret-that-is-long-enough-to-use', APP_ORIGIN: origin } })
  const sockets = []
  t.after(async () => {
    for (const ws of sockets) ws.terminate()
    server.kill('SIGKILL')
    service.close()
    await postgres.stop()
    await db.close()
  })
  const [startup] = await once(server.stdout, 'data')
  const port = startup.toString().trim().split(' ').at(-1)
  const cookie = (id) => ({ cookie: '__Secure-neon-auth.session_token=' + id })
  const ann = 'ann@example.org', bob = 'bob@example.org'
  const get = async (id, path) => (await fetch(`http://127.0.0.1:${port}${path}`, { headers: cookie(id) })).json()
  async function save(id, change, from = origin) {
    const response = await fetch(`http://127.0.0.1:${port}/api/account/profile`, { method: 'POST',
      headers: { ...cookie(id), origin: from, 'content-type': 'application/json' }, body: JSON.stringify(change) })
    return { status: response.status, ...await response.json().catch(() => ({})) }
  }
  async function sit(id, message) {
    const ws = new WebSocket('ws://127.0.0.1:' + port, id ? { headers: cookie(id) } : {})
    sockets.push(ws)
    await once(ws, 'open')
    ws.send(JSON.stringify(message))
    const state = JSON.parse((await once(ws, 'message'))[0])
    assert.equal(state.error, undefined)
    return { ws, state, icon: state.players[state.seat].avatar }
  }

  assert.equal((await fetch(`http://127.0.0.1:${port}/api/account/profile`)).status, 401)
  assert.deepEqual(await get(ann, '/api/account/profile'), { username: null, icon: null, name: 'ann' })
  await get(bob, '/api/records')
  assert.equal((await save(ann, { username: 'Ann' }, 'http://other.example')).status, 403)
  assert.equal((await save(ann, { username: 'a@b.com' })).status, 400)
  assert.equal((await save(ann, { username: 'BOB' })).status, 409, 'the name in another email is taken')
  assert.equal((await save(ann, { username: 'Aces High' })).username, 'Aces High')
  assert.equal((await save(bob, { username: 'aces high' })).status, 409)

  // The name covers days played before it was chosen.
  for (const [id, name] of [[ann, 'ann'], [bob, 'bob']])
    await db.query("INSERT INTO bridge_daily_attempts VALUES ($1, '2026-01-02', $2, '{}', '{}', 5, now())", [id, name])
  const names = async () => (await get(bob, '/api/daily/history?day=2026-01-02')).rows.map((row) => row.display_name).sort()
  assert.deepEqual(await names(), ['Aces High', 'bob'])
  assert.equal((await get(ann, '/api/daily')).name, 'Aces High')

  // Icons: a pick at a table is kept, survives a clash, and beats what the browser remembers.
  const first = await sit(ann, { type: 'create', name: 'Ann', icon: 12 })
  assert.equal(first.icon, 12, 'without an icon in the account, the browser has one')
  const changed = once(first.ws, 'message')
  first.ws.send(JSON.stringify({ type: 'avatar', value: 30, version: first.state.version }))
  await changed
  assert.deepEqual(await get(ann, '/api/account/profile'), { username: 'Aces High', icon: 30, name: 'ann' })
  assert.equal((await sit(ann, { type: 'create', name: 'Ann', icon: 12 })).icon, 30)
  const table = await sit(null, { type: 'create', name: 'Guest', icon: 30 })
  assert.notEqual((await sit(ann, { type: 'join', name: 'Ann', code: table.state.code })).icon, 30)
  assert.equal((await get(ann, '/api/account/profile')).icon, 30, 'a clash does not change the saved icon')
  assert.equal((await sit(null, { type: 'create', name: 'Guest', icon: playerIcons.length })).icon, 0)
  assert.equal((await save(ann, { icon: 41 })).username, 'Aces High')

  // A CPU never takes the name behind the icon someone brought.
  const otto = playerIcons.findIndex((p) => p.cpu === 'Otto')
  const practice = await sit(null, { type: 'practice', name: 'Guest', icon: otto, cpus: { count: 3, level: 'Bold' } })
  assert.equal(practice.icon, otto)
  assert.equal(practice.state.players.some((p) => p.level && p.name === 'Otto'), false)

  assert.equal((await save(ann, { username: ' ' })).username, null)
  assert.deepEqual(await names(), ['ann', 'bob'])
})
