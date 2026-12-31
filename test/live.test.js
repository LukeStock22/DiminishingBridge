import test from 'node:test'
import { playerIcons } from '../public/avatars.js'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createServer } from 'node:http'
import { legal } from '../public/rules.js'

// Stands in for the sign-in service. The session token names the account.
async function signIn(t) {
  const service = createServer((req, res) => {
    const email = /session_token=([^;]+)/.exec(req.headers.cookie)?.[1]
    const user = email && { id: email, name: 'Player', email, emailVerified: !email.startsWith('unverified') }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(user ? { user: { ...user, email: email.replace('unverified-', '') }, session: { id: email, userId: email, token: email, expiresAt: new Date(Date.now() + 3600000) } } : null))
  })
  service.listen(0, '127.0.0.1')
  await once(service, 'listening')
  t.after(() => service.close())
  return {
    NEON_AUTH_BASE_URL: 'http://127.0.0.1:' + service.address().port,
    NEON_AUTH_COOKIE_SECRET: 'test-secret-that-is-long-enough-to-use',
    APP_ORIGIN: 'http://127.0.0.1',
    CREATOR_EMAIL: 'Creator@example.org',
  }
}
const account = (email) => ({ headers: { cookie: '__Secure-neon-auth.session_token=' + email } })
const creator = account('creator@example.org')

test(
  'private multiplayer, reconnect, hidden calls, full game and review',
  { timeout: 120000 },
  async (t) => {
    const server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
    })
    t.after(() => server.kill())
    const [startup] = await once(server.stdout, 'data')
    const url = 'ws://127.0.0.1:' + startup.toString().trim().split(' ').at(-1)
    const clients = []
    async function connect(i, fields) {
      const ws = new WebSocket(url)
      const client = {
        ws,
        send(type, value) {
          ws.send(JSON.stringify({ type, value, version: client.state.version }))
        },
      }
      clients[i] = client
      ws.on('message', (raw) => {
        const state = JSON.parse(raw)
        if (state.error) client.error = state.error
        else client.state = state
      })
      await once(ws, 'open')
      const received = once(ws, 'message')
      ws.send(JSON.stringify(fields))
      await received
      return client
    }
    t.after(() => clients.forEach((c) => c.ws.terminate()))
    const host = await connect(0, { type: 'create', name: 'Host' })
    const { code } = host.state
    for (let i = 1; i < 10; i++) await connect(i, { type: 'join', code, name: 'Guest ' + i })
    async function waitFor(client, predicate) {
      while (!predicate(client.state)) await once(client.ws, 'message')
    }
    // Everyone has to be up to date first, or the last joiner's update is mistaken for the reply below.
    await Promise.all(clients.map((c) => waitFor(c, (s) => s.players.length === 10)))
    clients[2].send('analysis', 0)
    await once(clients[2].ws, 'message')
    assert.match(clients[2].error, /host/)
    host.send('analysis', 3)
    await waitFor(host, (s) => s.players[3].analysis)
    await waitFor(clients[2], (s) => s.version === host.state.version)
    clients[2].send('start')
    await once(clients[2].ws, 'message')
    assert.match(clients[2].error, /host/)
    host.send('start')
    await Promise.all(clients.map((c) => waitFor(c, (s) => s.view)))
    assert.equal(new Set(clients.flatMap((c) => c.state.view.hand)).size, 50)
    const { token, view } = clients[3].state
    clients[3].ws.close()
    await waitFor(host, (s) => !s.players[3].online)
    const resumed = await connect(3, { type: 'resume', code, token })
    assert.deepEqual(resumed.state.view.hand, view.hand)
    assert.deepEqual(resumed.state.players.map((p) => p.analysis), Array.from({ length: 10 }, (_, i) => i === 3))
    await waitFor(host, (s) => s.players[3].online)
    while (host.state.view.phase !== 'over') {
      const { view: v, version } = host.state
      assert.equal(host.state.history, undefined)
      assert.equal(v.known, undefined)
      const active = v.active.map((i) => clients[i])
      if (v.phase === 'call') {
        active[0].send('call', { round: v.round, call: 1 })
        await waitFor(active[1], (s) => s.view.called[0] && s.version > version)
        assert.equal(active[1].state.view.calls[0], null)
        for (const c of active.slice(1)) c.send('call', { round: v.round, call: 0 })
        await waitFor(host, (s) => s.view.phase === 'play')
        assert.equal(host.state.view.turn, 0)
        continue
      }
      if (v.phase === 'play') {
        if (host.state.bidReveal) {
          await waitFor(host, (s) => !s.bidReveal)
          continue
        }
        const current = active[v.turn]
        await waitFor(current, (s) => s.version === version)
        const card = legal(current.state.view.hand, v.trick)[0]
        current.send('play', card)
      }
      if (v.phase === 'round') host.send('next')
      await waitFor(host, (s) => s.version > version)
    }
    assert.equal(host.state.finalists.length, 1)
    assert.ok(host.state.history.length >= 200)
    assert.deepEqual(host.state.history[0].before.known[3], view.hand)
    assert.deepEqual(host.state.history[1].before.calls, Array(10).fill(null))
  },
)

test(
  'a Mystery bot never sends its underlying profile, even at an open table',
  { timeout: 20000 },
  async (t) => {
    const server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1', ...(await signIn(t)) },
    })
    t.after(() => server.kill())
    const [start] = await once(server.stdout, 'data')
    const ws = new WebSocket('ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1), creator)
    t.after(() => ws.terminate())
    await once(ws, 'open')
    let version
    async function send(type, value) {
      const reply = once(ws, 'message')
      ws.send(JSON.stringify({ type, value, name: 'Player', version }))
      const [raw] = await reply
      const next = JSON.parse(raw)
      assert.equal(next.error, undefined)
      version = next.version
      return next
    }
    await send('create')
    await send('analysis', 0)
    assert.equal((await send('allHands', 0)).players[0].allHands, true)
    for (const profile of ['Random', 'Cautious', 'Bold', 'Mystery']) await send('cpu', profile)
    const game = await send('start')
    assert.deepEqual(
      game.players.map((p) => p.level),
      [undefined, 'Random', 'Cautious', 'Bold', 'Mystery'],
    )
    assert.equal(game.view.known.length, 5)
    for (const player of game.players) assert.ok(!('strategy' in player))
    assert.ok(game.view.profiles.every((p) => p.rounds === 0 && !('strategy' in p)))
  },
)

test(
  'two browsers and one CPU accept concurrent sealed bids and enforce coach permissions',
  { timeout: 15000 },
  async (t) => {
    const server = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1', ...(await signIn(t)) },
    })
    t.after(() => server.kill())
    const [start] = await once(server.stdout, 'data')
    const url = 'ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1)
    async function connect(options) {
      const ws = new WebSocket(url, options)
      t.after(() => ws.terminate())
      await once(ws, 'open')
      ws.on('message', (raw) => {
        ws.state = JSON.parse(raw)
      })
      return ws
    }
    const host = await connect(creator),
      guest = await connect()
    async function action(ws, type, value, fields = {}) {
      const response = once(ws, 'message')
      ws.send(JSON.stringify({ type, value, version: ws.state?.version, name: type, ...fields }))
      await response
      assert.ok(!ws.state.error, ws.state.error)
    }
    await action(host, 'create')
    await action(guest, 'join', null, { code: host.state.code })
    while (host.state.players.length < 2) await once(host, 'message')
    await action(host, 'cpu', 'Medium')
    while (guest.state.players.length < 3) await once(guest, 'message')
    await action(guest, 'avatar', 2)
    while (host.state.players[1].avatar !== 2) await once(host, 'message')
    // A CPU's icon is refused while that CPU is at the table.
    {
      const before = guest.state
      const reply = once(guest, 'message')
      guest.send(JSON.stringify({ type: 'avatar', value: playerIcons.findIndex((p) => p.cpu === before.players[2].name), version: before.version }))
      assert.match(JSON.parse((await reply)[0]).error, /CPU/)
      guest.state = before
    }
    // Live analysis starts off for everyone, and only the host can change it.
    assert.deepEqual(host.state.players.map((p) => p.analysis), [false, false, false])
    for (const message of [{ type: 'coach', value: true }, { type: 'analysis', value: 1, version: guest.state.version }]) {
      const before = guest.state
      const reply = once(guest, 'message')
      guest.send(JSON.stringify(message))
      assert.match(JSON.parse((await reply)[0]).error, /host/)
      guest.state = before
    }
    for (const seat of [0, 1]) await action(host, 'analysis', seat)
    // All Hands is its own switch, starts off, and cannot outlast live analysis.
    assert.deepEqual(host.state.players.map((p) => p.allHands), [false, false, false])
    await action(host, 'allHands', 0)
    await action(host, 'allHands', 1)
    assert.equal(host.state.players[1].allHands, true)
    await action(host, 'analysis', 1)
    assert.equal(host.state.players[1].analysis, false)
    assert.equal(host.state.players[1].allHands, false)
    assert.equal(host.state.players[0].allHands, true)
    const lobby = host.state
    const refused = once(host, 'message')
    host.send(JSON.stringify({ type: 'allHands', value: 1, version: lobby.version }))
    assert.match(JSON.parse((await refused)[0]).error, /unavailable/)
    host.state = lobby
    await action(host, 'start')
    while (!guest.state.view) await once(guest, 'message')
    assert.ok(host.state.view.known)
    assert.equal(guest.state.view.known, undefined)
    assert.equal(guest.state.players[1].avatar, 2)
    assert.equal(new Set(host.state.players.map((p) => p.avatar)).size, 3)
    // The player's own switch cannot override the host.
    const seated = guest.state
    assert.deepEqual([host.state.withoutAnalysis, seated.withoutAnalysis], [false, true])
    const denied = once(guest, 'message')
    guest.send(JSON.stringify({ type: 'coach', value: true }))
    assert.match(JSON.parse((await denied)[0]).error, /without live analysis/)
    guest.state = seated
    assert.equal(guest.state.live, false)
    assert.equal(guest.state.view.known, undefined)
    const version = host.state.version
    for (const ws of [host, guest])
      ws.send(JSON.stringify({ type: 'call', version, value: { round: 1, call: ws === host ? 2 : 1 } }))
    for (const ws of [host, guest]) {
      while (ws.state.view?.phase === 'call') await once(ws, 'message')
      assert.equal(ws.state.view.phase, 'play')
      assert.deepEqual(ws.state.view.calls.slice(0, 2), [2, 1])
    }
  },
)

test('tied bids reveal together and play waits for the chosen leader', { timeout: 15000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
  })
  t.after(() => server.kill())
  const [start] = await once(server.stdout, 'data')
  const url = 'ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1)
  async function connect(fields) {
    const ws = new WebSocket(url)
    t.after(() => ws.terminate())
    ws.on('message', (raw) => {
      const message = JSON.parse(raw)
      if (message.error) ws.errorMessage = message.error
      else ws.state = message
    })
    await once(ws, 'open')
    const received = once(ws, 'message')
    ws.send(JSON.stringify(fields))
    await received
    return ws
  }
  const host = await connect({ type: 'create', name: 'Host' })
  const guest = await connect({ type: 'join', code: host.state.code, name: 'Guest' })
  async function waitFor(ws, predicate) {
    while (!predicate(ws.state)) await once(ws, 'message')
  }
  await waitFor(host, (s) => s.players.length === 2)
  host.send(JSON.stringify({ type: 'start', version: host.state.version }))
  await waitFor(host, (s) => s.view?.phase === 'call')
  await waitFor(guest, (s) => s.view?.phase === 'call')
  const round = host.state.view.round
  host.send(JSON.stringify({ type: 'call', value: { round, call: 1 }, version: host.state.version }))
  await waitFor(guest, (s) => s.view.called[0])
  assert.equal(guest.state.view.calls[0], null)
  guest.send(JSON.stringify({ type: 'call', value: { round, call: 1 }, version: guest.state.version }))
  await waitFor(host, (s) => s.bidReveal)
  assert.deepEqual(host.state.view.calls, [1, 1])
  assert.ok([0, 1].includes(host.state.view.turn))
  assert.equal(host.state.bidReveal.duration, 5600)
  const current = host.state.view.turn === 0 ? host : guest
  await waitFor(current, (s) => s.bidReveal)
  const earlyReply = once(current, 'message')
  current.send(JSON.stringify({ type: 'play', value: current.state.view.hand[0], version: current.state.version }))
  await earlyReply
  assert.match(current.errorMessage, /Wait for the bids/)
  assert.equal(current.state.view.trick.length, 0)
  await waitFor(current, (s) => !s.bidReveal)
  const next = once(current, 'message')
  current.send(JSON.stringify({ type: 'play', value: current.state.view.hand[0], version: current.state.version }))
  await next
  assert.equal(current.state.view.trick.length, 1)
})

test('the server withholds earlier tricks and other hands while live analysis is off', { timeout: 40000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', ...(await signIn(t)) },
  })
  t.after(() => server.kill())
  const [start] = await once(server.stdout, 'data')
  const url = 'ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1)
  async function connect(fields, options) {
    const ws = new WebSocket(url, options)
    t.after(() => ws.terminate())
    ws.on('message', (raw) => {
      const message = JSON.parse(raw)
      if (!message.error) ws.state = message
    })
    await once(ws, 'open')
    ws.send(JSON.stringify(fields))
    await once(ws, 'message')
    return ws
  }
  const act = (ws, type, value) => ws.send(JSON.stringify({ type, value, version: ws.state.version }))
  async function until(ws, predicate) {
    while (!predicate(ws.state)) await once(ws, 'message')
  }
  const host = await connect({ type: 'create', name: 'Host' }, creator)
  // The host leaves live analysis off for the guest, whatever the guest asks for.
  const guest = await connect({ type: 'join', code: host.state.code, name: 'Guest', coach: true })
  await until(host, (s) => s.players.length === 2)
  act(host, 'analysis', 0)
  await until(host, (s) => s.players[0].analysis)
  act(host, 'allHands', 0)
  await until(host, (s) => s.players[0].allHands)
  act(host, 'start')
  await until(host, (s) => s.view)
  await until(guest, (s) => s.view)
  assert.equal(host.state.live, true)
  assert.equal(host.state.view.known.length, 2)
  assert.equal(guest.state.live, false)
  for (const ws of [host, guest]) act(ws, 'call', { round: 1, call: 0 })
  for (const ws of [host, guest]) await until(ws, (s) => s.view.phase === 'play' && !s.bidReveal)
  const tricks = async (n) => {
    while (host.state.view.played.length < 2 * n) {
      const { view, version } = host.state
      if (view.phase === 'play') {
        const ws = view.turn === 0 ? host : guest
        await until(ws, (s) => s.version === version)
        act(ws, 'play', legal(ws.state.view.hand, view.trick)[0])
      }
      await until(host, (s) => s.version > version)
      await until(guest, (s) => s.version === host.state.version)
      const seen = guest.state.view
      assert.ok(seen.played.length <= (seen.phase === 'trick' ? 0 : 2))
    }
  }
  await tricks(3)
  assert.equal(host.state.view.hidden, undefined)
  assert.equal(guest.state.view.hidden, 2)
  assert.deepEqual(guest.state.view.played, host.state.view.played.slice(-2))
  // Turned off during the game: earlier tricks and other hands stop at once.
  const { version } = host.state
  act(host, 'coach', false)
  await until(host, (s) => !s.live)
  assert.equal(host.state.version, version)
  // Everyone at the table can see who has it on.
  await until(guest, (s) => !s.players[0].live)
  assert.equal(host.state.view.known, undefined)
  assert.equal(host.state.view.hidden, 2)
  assert.equal(host.state.view.played.length, 2)
  act(host, 'coach', true)
  await until(host, (s) => s.live)
  assert.equal(host.state.view.known.length, 2)
  assert.equal(host.state.view.played.length, 6)
  await until(guest, (s) => s.players[0].live)
  assert.equal(guest.state.players[1].live, false)
})

test('only the creator can offer All Hands, and it leaves the lobby with them', { timeout: 15000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', ...(await signIn(t)) },
  })
  t.after(() => server.kill())
  const [start] = await once(server.stdout, 'data')
  const url = 'ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1)
  async function connect(fields, options) {
    const ws = new WebSocket(url, options)
    t.after(() => ws.terminate())
    ws.on('message', (raw) => {
      const message = JSON.parse(raw)
      if (message.error) ws.problem = message.error
      else ws.state = message
    })
    await once(ws, 'open')
    ws.send(JSON.stringify(fields))
    await once(ws, 'message')
    return ws
  }
  for (const options of [undefined, account('friend@example.org'), account('unverified-creator@example.org')]) {
    const host = await connect({ type: 'create', name: 'Host' }, options)
    assert.equal(host.state.allowAllHands, false)
    assert.equal(host.state.creator, false)
    host.send(JSON.stringify({ type: 'analysis', value: 0, version: host.state.version }))
    while (!host.state.players[0].analysis) await once(host, 'message')
    host.send(JSON.stringify({ type: 'allHands', value: 0, version: host.state.version }))
    await once(host, 'message')
    assert.match(host.problem, /unavailable/)
    assert.equal(host.state.players[0].allHands, false)
    const practice = await connect({ type: 'practice', name: 'Player', coach: true }, options)
    assert.equal(practice.state.live, true)
    assert.equal(practice.state.view.known, undefined)
  }
  const own = await connect({ type: 'practice', name: 'Player', coach: true }, creator)
  assert.equal(own.state.view.known.length, 4)
  const host = await connect({ type: 'create', name: 'Host' }, creator)
  const guest = await connect({ type: 'join', code: host.state.code, name: 'Guest' })
  while (host.state.players.length < 2) await once(host, 'message')
  assert.equal(host.state.allowAllHands, true)
  assert.equal(guest.state.allowAllHands, false)
  assert.deepEqual([host.state.creator, guest.state.creator], [true, false])
  host.send(JSON.stringify({ type: 'analysis', value: 1, version: host.state.version }))
  while (!host.state.players[1].analysis) await once(host, 'message')
  host.send(JSON.stringify({ type: 'allHands', value: 1, version: host.state.version }))
  while (!guest.state.players[1].allHands) await once(guest, 'message')
  host.close()
  while (!guest.state.host) await once(guest, 'message')
  assert.equal(guest.state.allowAllHands, false)
  assert.equal(guest.state.players[1].allHands, false)
})

test('a game started without live analysis stays without it until the next game', { timeout: 20000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
  })
  t.after(() => server.kill())
  const [start] = await once(server.stdout, 'data')
  const url = 'ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1)
  async function connect(fields) {
    const ws = new WebSocket(url)
    t.after(() => ws.terminate())
    ws.ask = async (message) => {
      const reply = once(ws, 'message')
      ws.send(JSON.stringify({ version: ws.state?.version, ...message }))
      const next = JSON.parse((await reply)[0])
      if (!next.error) ws.state = next
      return next
    }
    await once(ws, 'open')
    await ws.ask(fields)
    return ws
  }
  const off = await connect({ type: 'practice', name: 'Off', cpus: { count: 1, level: 'Easy' } })
  assert.deepEqual([off.state.live, off.state.withoutAnalysis], [false, true])
  assert.match((await off.ask({ type: 'coach', value: true })).error, /without live analysis/)
  // It also holds after coming back to the table.
  const { code, token } = off.state
  const back = await connect({ type: 'resume', code, token })
  assert.deepEqual([back.state.live, back.state.withoutAnalysis], [false, true])
  assert.match((await back.ask({ type: 'coach', value: true })).error, /without live analysis/)
  // A game that started with it can still switch it off and on.
  const on = await connect({ type: 'practice', name: 'On', coach: true, cpus: { count: 1, level: 'Easy' } })
  assert.deepEqual([on.state.live, on.state.withoutAnalysis], [true, false])
  const until = async (ws, live) => { while (ws.state.live !== live) await ws.ask({ type: 'coach', value: live }) }
  await until(on, false)
  assert.equal(on.state.withoutAnalysis, false)
  await until(on, true)
})
