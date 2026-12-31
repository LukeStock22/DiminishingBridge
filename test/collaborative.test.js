import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { Game } from '../game.js'
import { gameRecord } from '../records.js'
import { restoreRoom, roomSnapshot } from '../storage.js'
import { seeded } from '../public/model.js'
import { legal } from '../public/rules.js'
import { gameShareText } from '../public/game-share.js'
import { liveScores } from '../public/standings.js'
import { dodgeSeat } from '../reactions.js'
import { teamBidReaction } from '../public/team-bid.js'
import { roundMade, unclaimed } from '../public/team.js'
import { navigation } from '../public/review-navigation.js'

test('bids go around in the open, and the last player gets what is left', () => {
  const game = new Game(4, () => 0.3, 'down', false, true)
  assert.equal(game.turn, 1)
  assert.throws(() => game.call(0, 1), /turn/)
  game.call(1, 5)
  assert.deepEqual(game.view(0).calls, [null, 5, null, null])
  assert.equal(unclaimed(game.view(0)), 8)
  assert.throws(() => game.call(2, 9), /Invalid/)
  game.call(2, 2)
  game.call(3, 4)
  assert.deepEqual(game.calls, [2, 5, 2, 4])
  assert.equal(game.phase, 'play')
  assert.equal(game.turn, 1)
  assert.deepEqual(game.history.map(({ action, given }) => [action, Boolean(given)]), [[5, false], [2, false], [4, false], [2, true]])
})

test('once every trick is claimed, everyone left bids zero', () => {
  const game = new Game(4, () => 0, 'down', false, true)
  game.call(0, 13)
  assert.deepEqual(game.calls, [13, 0, 0, 0])
  assert.equal(game.phase, 'play')
})

for (const secret of [false, true])
  test(`whole games score one shared point per made round, hidden trump ${secret}`, () => {
    const random = seeded(7)
    let made = 0, lost = 0, early = 0
    for (let n = 2; n <= 10; n++) {
      const game = new Game(n, random, 'down', secret, true)
      while (game.phase !== 'over') {
        if (game.phase === 'call') {
          assert.equal(game.view(0).trump, secret ? null : undefined)
          game.call(game.turn, Math.floor(random() * (unclaimed(game.view(0)) + 1)))
        }
        else if (game.phase === 'play') {
          assert.equal(game.calls.reduce((a, b) => a + b), game.size)
          assert.deepEqual(liveScores(game.view(0)), game.scores)
          game.play(game.turn, legal(game.hands[game.turn], game.trick)[0])
        }
        else if (game.phase === 'trick') game.collect()
        else game.nextRound()
      }
      assert.equal(game.results.length, game.rounds)
      for (const result of game.results) {
        const ok = roundMade(result)
        assert.ok(result.earned.every((points) => points === Number(ok)))
        ok ? made++ : lost++
        if (!ok && result.won.reduce((a, b) => a + b) < result.calls.reduce((a, b) => a + b)) early++
      }
      const wins = game.results.filter(roundMade).length
      assert.deepEqual(game.scores, Array(n).fill(wins))
      assert.equal(gameRecord({ players: game.scores.map(() => ({ name: 'A' })), game }, 0).clean, false)
      // Every bid and card can be replayed, including a bid that was given.
      game.history.forEach((_, i) => assert.ok(navigation(game.history, i, 'call').current && navigation(game.history, i, 'play').current))
      const text = gameShareText({ players: game.scores.map(() => ({})), scores: game.scores, results: game.results, seat: 0, view: game.view(0) }, 'x')
      assert.match(text, new RegExp(`${wins} of ${game.rounds} rounds made`))
      const back = restoreRoom(JSON.parse(JSON.stringify(roomSnapshot({ code: 'ABCDEF', players: [], version: 1, updated: 1, team: true, game }))))
      assert.ok(back.team && back.game.team)
    }
    assert.ok(made && lost && early)
  })

test('a normal game is unchanged', () => {
  const game = new Game(3, seeded(1))
  assert.ok(!('team' in game) && !('team' in game.view(0)))
  assert.equal(game.turn, null)
})

test('people play a collaborative game together, without CPUs or analysis', { timeout: 60000 }, async (t) => {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1' } })
  t.after(() => server.kill())
  const [startup] = await once(server.stdout, 'data')
  const url = 'ws://127.0.0.1:' + startup.toString().trim().split(' ').at(-1)
  const seats = []
  async function sit(first) {
    const ws = new WebSocket(url)
    t.after(() => ws.close())
    await once(ws, 'open')
    const seat = { errors: [], reactions: [], act(type, value) { ws.send(JSON.stringify({ type, value, version: seat.state.version })) },
      async until(ready) { while (!(seat.state && ready(seat.state))) await once(ws, 'message') } }
    ws.on('message', (raw) => {
      const next = JSON.parse(raw)
      if (next.reaction) return seat.reactions.push(next.reaction)
      next.error ? seat.errors.push(next.error) : (seat.state = next)
    })
    ws.send(JSON.stringify(first))
    await seat.until(Boolean)
    seats.push(seat)
    return seat
  }
  const host = await sit({ type: 'create', name: 'Ann' })
  const step = async (type, value, ready) => { host.act(type, value); await host.until(ready) }
  await step('cpu', 'Easy', (s) => s.players.length === 2)
  await step('analysis', 0, (s) => s.players[0].analysis)
  await step('extra', true, (s) => s.extra)
  await step('team', true, (s) => s.team)
  assert.equal(host.state.players.length, 1)
  assert.equal(host.state.players[0].analysis, false)
  assert.equal(host.state.extra, true)
  host.act('cpu', 'Easy')
  while (!host.errors.length) await new Promise((r) => setTimeout(r, 10))
  await sit({ type: 'join', name: 'Bo', code: host.state.code })
  await sit({ type: 'join', name: 'Cy', code: host.state.code })
  await host.until((s) => s.players.length === 3)
  await step('order', 'up', (s) => s.order === 'up')
  await step('start', null, (s) => s.view)
  assert.ok(host.state.bidReveal.first)
  const eager = seats[host.state.view.turn]
  await eager.until((s) => s.view)
  const before = eager.errors.length
  eager.act('call', { round: 1, call: 0 })
  while (eager.errors.length === before) await new Promise((r) => setTimeout(r, 10))
  assert.match(eager.errors.pop(), /wheel/)
  await host.until((s) => !s.bidReveal)
  for (let i = 0; i < 3 && host.state.view.phase === 'call'; i++) {
    const { version, view } = host.state
    const seat = seats[view.turn]
    await seat.until((s) => s.version === version)
    assert.deepEqual(seat.state.view.calls, view.calls)
    seat.act('call', { round: 1, call: 0 })
    await host.until((s) => s.version > version)
  }
  // One card: two passed, so the last player was given the trick.
  assert.equal(host.state.view.phase, 'play')
  assert.deepEqual([...host.state.view.calls].sort(), [0, 0, 1])
  await host.until((s) => !s.bidReveal)
  while (host.state.view.phase === 'play') {
    const { version, view } = host.state
    const seat = seats[view.turn]
    await seat.until((s) => s.version === version)
    seat.act('play', seat.state.view.hand[0])
    await host.until((s) => s.version > version)
  }
  await host.until((s) => s.view.phase === 'round')
  assert.equal(host.state.scores[0], Number(roundMade(host.state.results[0])))
  while (!host.reactions.length) await new Promise((r) => setTimeout(r, 10))
  assert.equal(host.reactions.at(-1).kind, roundMade(host.state.results[0]) ? 'made' : 'over')
  assert.deepEqual(seats.slice(1).flatMap((s) => s.errors), [])
})

test('a dodge is a high card that was winning for someone who already has their tricks', () => {
  const trick = [{ seat: 0, card: 9 }, { seat: 1, card: 10 }, { seat: 2, card: 12 }]
  assert.equal(dodgeSeat({ calls: [1, 1, 2], won: [0, 1, 1], trick, turn: 2 }), 1)
  assert.equal(dodgeSeat({ calls: [1, 2, 2], won: [0, 1, 1], trick, turn: 2 }), -1, 'still needs a trick')
  assert.equal(dodgeSeat({ calls: [1, 1, 2], won: [0, 1, 1], trick: [trick[2], trick[1], trick[0]], turn: 2 }), -1, 'never winning')
  assert.equal(dodgeSeat({ calls: [1, 1, 2], won: [0, 1, 1], trick: [{ seat: 1, card: 2 }, trick[2]], turn: 2 }), -1, 'a low card was no danger')
})

test('bid reactions judge how likely the bid was, and never punish helping the table', () => {
  const view = (hand, calls, extra) => ({ before: { team: true, phase: 'call', me: 0, active: [0, 1, 2, 3], round: 9, rounds: 13, size: hand.length, hand, trick: [], played: [], won: [0, 0, 0, 0], scores: [3, 3, 3, 3], calls, called: calls.map((c) => c !== null), turn: 0, ...extra } })
  const aces = [51, 50, 49, 48, 47], nothing = [0, 1, 13, 14, 26]
  const react = (hand, calls, action) => teamBidReaction({ ...view(hand, calls), action })
  assert.equal(react(aces, [null, null, null, null], 0), 'blunder')
  assert.equal(react(aces, [null, null, null, null], 5), 'great')
  assert.equal(react(aces, [null, 1, 1, null], 3), null, 'as many as were left')
  assert.equal(react(nothing, [null, null, null, null], 4), 'blunder')
  assert.equal(react(nothing, [null, 0, 0, null], 2), null, 'the table still had five tricks to cover')
})
