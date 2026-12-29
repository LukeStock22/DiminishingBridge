import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { Referee, bustedSeat, movesMade } from '../reactions.js'
import { Game } from '../game.js'
import { roomSnapshot, restoreRoom } from '../storage.js'
import { grade } from '../public/review.js'
import { ownChoice } from '../public/judge.js'
import { legal } from '../public/rules.js'

test('one reaction per trick, and one mistake and one bust per round', () => {
  const referee = new Referee()
  referee.start(1)
  assert.deepEqual(referee.offer({ seat: 0, move: 1, kind: 'mistake' }), { seat: 0, kind: 'mistake' })
  assert.equal(referee.offer({ seat: 1, move: 1, kind: 'blunder' }), null)
  assert.equal(referee.offer({ seat: 1, move: 2, kind: 'mistake' }), null)
  assert.ok(referee.offer({ seat: 2, move: 2, kind: 'blunder' }))
  assert.ok(referee.offer({ seat: 2, move: 3, kind: 'blunder' }))
  assert.ok(referee.offer({ seat: 2, move: 4, kind: 'bust' }))
  assert.equal(referee.offer({ seat: 1, move: 5, kind: 'bust' }), null)
  assert.equal(referee.offer({ seat: 1, move: 6, kind: 'nonsense' }), null)
  referee.start(1)
  assert.equal(referee.offer({ seat: 0, move: 7, kind: 'mistake' }), null)
  referee.start(2)
  assert.ok(referee.offer({ seat: 0, move: 1, kind: 'mistake' }))
})

test('bid reactions wait for the reveal, and the strongest one wins', () => {
  const referee = new Referee()
  referee.start(1)
  for (const [seat, kind] of [[0, 'mistake'], [1, 'great'], [2, 'blunder']]) referee.hold({ seat, move: 0, kind })
  assert.deepEqual(referee.release(), { seat: 2, kind: 'blunder' })
  assert.equal(referee.release(), null)
})

test('a bid busts on the trick that makes it impossible, and never on the last one', () => {
  assert.equal(bustedSeat({ calls: [1, 1, 0], won: [2, 0, 0], size: 4, turn: 0 }), 0)
  assert.equal(bustedSeat({ calls: [1, 1, 0], won: [1, 0, 0], size: 4, turn: 0 }), -1)
  // A CPU's bust is skipped, and does not hide a person's on the same trick.
  assert.equal(bustedSeat({ calls: [1, 1, 0], won: [2, 0, 0], size: 4, turn: 0 }, (seat) => seat !== 0), -1)
  assert.equal(bustedSeat({ calls: [0, 3, 0], won: [1, 0, 0], size: 3, turn: 0 }, (seat) => seat !== 0), 1)
  // Two short with one trick left. It was still possible before this trick.
  assert.equal(bustedSeat({ calls: [3, 2, 0], won: [3, 0, 0], size: 4, turn: 0 }), 1)
  // Already out of reach a trick ago, so it is not news.
  assert.equal(bustedSeat({ calls: [3, 3, 0], won: [3, 0, 0], size: 4, turn: 0 }), -1)
  assert.equal(bustedSeat({ calls: [0, 1], won: [1, 0], size: 1, turn: 0 }), -1)
})

test('points alone never earn a joke, and great needs three choices', () => {
  const row = (action, win, score) => ({ action, win, score, exact: 0.5, distribution: [1], hits: [0.5, 0.5] })
  const stats = (rows, played, winGap) => ({ seatCount: 4, roundSize: 1, trials: 256, rows, winGap, playedGap: played })
  const best = [row(1, 0.6, 3), row(2, 0.4, 5), row(3, 0.3, 2)]
  const lead = { first: 1, second: 2, gap: 0.2, margin: 0.05 }
  assert.equal(grade(stats(best, { gap: 0, margin: 0 }, lead), 1).reaction, 'great')
  assert.equal(grade(stats(best.slice(0, 2), { gap: 0, margin: 0 }, lead), 1).reaction, null)
  assert.equal(grade(stats(best, { gap: 0.2, margin: 0.05 }, lead), 2).reaction, 'blunder')
  // Two points worse, but the win chance is too close to call.
  assert.equal(grade(stats(best, { gap: 0.02, margin: 0.05 }, lead), 2).reaction, null)
  assert.equal(grade(stats([row(1, 0.6, 3), row(2, 0.58, 1.5)], { gap: 0.02, margin: 0.01 }, lead), 2).reaction, 'mistake')
  assert.equal(grade(stats([row(1, 0.6, 3), row(2, 0.58, 2.5)], { gap: 0.02, margin: 0.01 }, lead), 2).reaction, null)
})

test('a browser recognizes its own choice and judges it with the whole round', () => {
  const game = new Game(3)
  const before = game.view(0)
  game.call(0, 2)
  assert.deepEqual(ownChoice(before, game.view(0)).action, 2)
  assert.equal(ownChoice(before, before), null)
  game.call(1, 0)
  game.call(2, 0)
  while (game.turn !== 0 || !game.played.length) game.phase === 'trick' ? game.collect() : game.play(game.turn, legal(game.hands[game.turn], game.trick)[0])
  const hidden = { ...game.view(0), played: [], hidden: 1, past: game.view(0).played, known: [[1]] }
  const card = legal(game.hands[0], game.trick)
  const options = card.length
  game.play(0, card[0])
  const choice = ownChoice(hidden, game.view(0))
  if (options < 2) assert.equal(choice, null)
  else {
    assert.equal(choice.move, movesMade(game, 0) - 1)
    assert.equal(choice.before.played.length, hidden.past.length)
    assert.equal(choice.before.known, undefined)
  }
})

test('the setting survives a restart and is off for older tables', () => {
  const players = [{ name: 'A', token: 'a' }]
  const saved = roomSnapshot({ code: 'ABC234', players, host: players[0], version: 1, updated: 1, extra: true })
  assert.equal(restoreRoom(saved).extra, true)
  delete saved.extra
  assert.equal(restoreRoom(saved).extra, false)
})

test('everyone at the table sees a reaction, and the rounds count as assisted', { timeout: 60000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1' } })
  t.after(() => server.kill())
  const [startup] = await once(server.stdout, 'data')
  const url = 'ws://127.0.0.1:' + startup.toString().trim().split(' ').at(-1)
  async function connect(fields) {
    const ws = new WebSocket(url)
    const client = { ws, reactions: [], errors: [], send: (type, value) => ws.send(JSON.stringify({ type, value, version: client.state.version })) }
    t.after(() => ws.terminate())
    ws.on('message', (raw) => {
      const state = JSON.parse(raw)
      if (state.reaction) client.reactions.push(state.reaction)
      else if (state.error) client.errors.push(state.error)
      else client.state = state
    })
    client.until = async (check) => { while (!check(client.state)) await once(ws, 'message') }
    await once(ws, 'open')
    ws.send(JSON.stringify(fields))
    await client.until(Boolean)
    return client
  }
  const host = await connect({ type: 'create', name: 'Host' })
  const guest = await connect({ type: 'join', code: host.state.code, name: 'Guest' })
  await host.until((s) => s.players.length === 2)
  assert.equal(host.state.extra, false)
  guest.send('extra', true)
  while (!guest.errors.length) await once(guest.ws, 'message')
  assert.match(guest.errors[0], /host/)
  host.send('extra', true)
  await Promise.all([host, guest].map((c) => c.until((s) => s.extra)))
  host.send('start')
  await Promise.all([host, guest].map((c) => c.until((s) => s.view)))
  // Verdicts on bids wait for the reveal, and a bid nobody made is ignored.
  guest.send('judged', { round: 1, move: 0, kind: 'blunder' })
  host.send('call', { round: 1, call: 0 })
  await host.until((s) => s.view.called[0])
  host.send('judged', { round: 1, move: 0, kind: 'mistake' })
  guest.send('call', { round: 1, call: 0 })
  await guest.until((s) => s.view.phase === 'play')
  assert.equal(guest.reactions.length, 0)
  await guest.until((s) => !s.bidReveal)
  while (!guest.reactions.length) await once(guest.ws, 'message')
  assert.equal(guest.reactions[0].kind, 'mistake')
  assert.equal(guest.reactions[0].player, 0)
  while (!host.reactions.length) await once(host.ws, 'message')
  // The first trick busts whoever wins it, since both called zero.
  while (guest.state.view.phase !== 'trick') {
    const { view } = guest.state
    const player = [host, guest][view.turn]
    await player.until((s) => s.version >= guest.state.version)
    player.send('play', legal(player.state.view.hand, player.state.view.trick)[0])
    await guest.until((s) => s.version > guest.state.version || s.view !== view)
  }
  while (guest.reactions.length < 2) await once(guest.ws, 'message')
  assert.deepEqual([guest.reactions[1].kind, guest.reactions[1].player], ['bust', guest.state.view.turn])
  assert.ok(Array.isArray(guest.state.view.past))
})
