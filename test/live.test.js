import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { legal } from '../public/rules.js'

test(
  'private multiplayer, reconnect, hidden calls, full game and review',
  { timeout: 60000 },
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
    await waitFor(host, (s) => s.players.length === 10)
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
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
    })
    t.after(() => server.kill())
    const [start] = await once(server.stdout, 'data')
    const ws = new WebSocket('ws://127.0.0.1:' + start.toString().trim().split(' ').at(-1))
    t.after(() => ws.terminate())
    await once(ws, 'open')
    let version
    async function send(type, value) {
      const reply = once(ws, 'message')
      ws.send(JSON.stringify({ type, value, name: 'Player', open: true, version }))
      const [raw] = await reply
      const next = JSON.parse(raw)
      assert.equal(next.error, undefined)
      version = next.version
      return next
    }
    await send('create')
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
