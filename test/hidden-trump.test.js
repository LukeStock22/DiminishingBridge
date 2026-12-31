import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { Game, hidePast } from '../game.js'
import { gameRecord } from '../records.js'
import { possibleTrumps, withoutTrump } from '../secret-trump.js'
import { aliasMove, asSpades, realGrade, realPrediction, trade } from '../public/alias.js'
import { forecastSearch } from '../public/forecast.js'
import { reviewer } from '../public/review.js'
import { restoreRoom, roomSnapshot } from '../storage.js'
import { botMove, seeded } from '../public/model.js'
import { completedTrick } from '../public/review-navigation.js'
import { glowDelay, legal, suit, winner } from '../public/rules.js'

const medium = (game, seat) => withoutTrump(game.view(seat), (view) => botMove(view, view.calls.map(() => 'Medium'), game.random), game.random)

test('every round draws a trump, and players learn it only when a trump beats another suit', () => {
  const seen = new Set()
  let repeats = 0
  for (let seed = 1; seed <= 12; seed++) {
    const game = new Game(4, seeded(seed), 'down', true)
    let last, found, glows = []
    while (game.phase !== 'over') {
      const view = game.view(0)
      assert.equal(view.trump, game.found ? game.trump : null)
      if (game.phase === 'call') {
        if (game.trump === last) repeats++
        last = game.trump
        seen.add(last)
        found = false
        glows = []
        game.calls.forEach((_, seat) => game.call(seat, medium(game, seat)))
      } else if (game.phase === 'play') {
        assert.ok(possibleTrumps(game.view(game.turn)).includes(game.trump))
        const card = medium(game, game.turn)
        assert.ok(legal(game.hands[game.turn], game.trick).includes(card))
        game.play(game.turn, card)
      } else if (game.phase === 'trick') {
        const trumps = game.trick.filter(({ card }) => suit(card) === game.trump)
        const best = game.trick.find(({ seat }) => seat === game.turn).card
        // The latest finished trick can be replayed from what the browser knows.
        assert.equal(winner(game.trick, game.view(0).trump).seat, game.turn)
        if (trumps.length) assert.equal(best, Math.max(...trumps.map(({ card }) => card)))
        const matters = trumps.length && suit(game.trick[0].card) !== game.trump
        assert.equal(game.glow, matters ? (found ? 'again' : 'first') : null)
        if (matters) { glows.push(game.glow); found = true }
        game.collect()
        assert.equal(game.glow, null)
      } else game.nextRound()
    }
    assert.ok(game.results.every(({ timing, trump }) => timing === null && trump >= 0))
    assert.equal(gameRecord({ players: [{ name: 'A' }, {}, {}, {}], game }, 0).clean, false)
  }
  assert.equal(seen.size, 4)
  // Fully random, so about a quarter of rounds repeat the last suit.
  assert.ok(repeats > 20 && repeats < 60, 'repeats ' + repeats)
})

test('a normal game is unchanged', () => {
  const game = new Game(4, seeded(3))
  for (const key of ['secret', 'trump', 'glow']) assert.ok(!(key in game) && !(key in game.view(0)))
  assert.equal(glowDelay(undefined), 0)
})

test('the glow lasts 3 seconds, then 1.5, once the card has landed', () => {
  assert.equal(1500 + glowDelay('first'), 460 + 3000 + 490)
  assert.equal(1500 + glowDelay('again'), 460 + 1500 + 490)
})

test('CPUs rule out suits only from what the table has seen', () => {
  const view = { secret: true, trump: null, calls: [1, 1], played: [{ seat: 0, card: 5 }, { seat: 1, card: 30 }, { seat: 0, card: 6 }, { seat: 1, card: 45 }, { seat: 0, card: 14 }, { seat: 1, card: 15 }], trick: [{ seat: 1, card: 14 }], hand: [0, 13, 39], phase: 'play' }
  // Hearts and spades were thrown on diamonds without a glow. Diamonds and clubs were only led.
  assert.deepEqual(possibleTrumps(view), [0, 1])
  assert.deepEqual(possibleTrumps({ ...view, trump: 1 }), [1])
  const clubs = asSpades(view, 1)
  assert.deepEqual(clubs.hand, [0, 39, 13])
  assert.deepEqual(clubs.trick, [{ seat: 1, card: 40 }])
  assert.ok(!('trump' in clubs))
  assert.equal(withoutTrump(view, ({ hand }) => hand[1]), 13)
})

test('review shows who won with the round’s real trump', () => {
  const before = { phase: 'play', active: [0, 1], me: 1, trick: [{ seat: 0, card: 51 }], won: [0, 0], hand: [0] }
  assert.equal(completedTrick([{ before: { ...before, trump: 0 }, action: 0 }], 0).turn, 1)
  assert.equal(completedTrick([{ before, action: 0 }], 0).turn, 0)
})

test('post-game analysis sees a normal spades game, and answers in the real suits', () => {
  // The same game twice: once with spades trump, once with hearts and spades traded.
  const before = { phase: 'play', active: [0, 1, 2], me: 0, turn: 0, round: 11, rounds: 17, size: 7, sizes: undefined,
    hand: [3, 17, 38, 40, 50, 25, 9], trick: [], played: [], calls: [2, 3, 2], called: [true, true, true], won: [0, 0, 0], scores: [40, 45, 38] }
  const hearts = { ...before, secret: true, trump: 2, hand: before.hand.map((c) => trade(c, 2)) }
  const plain = { before, action: 50 }, hidden = { before: hearts, action: trade(50, 2) }
  assert.deepEqual(aliasMove(hidden), plain)
  assert.equal(aliasMove(plain).before, before)
  const expected = reviewer()(plain), graded = realGrade(reviewer()(aliasMove(hidden)), hearts)
  assert.equal(graded.best, trade(expected.best, 2))
  assert.equal(graded.gap, expected.gap)
  assert.equal(graded.why.played.action, hidden.action)
  assert.ok(graded.choices.every(({ action }) => hearts.hand.includes(action)))
  const search = forecastSearch(before, [null, null, null], seeded(1))
  for (let i = 0; i < 20; i++) search.add([0, 0, 0])
  const prediction = realPrediction(search.results(50), hearts)
  for (const row of prediction.rows) {
    assert.ok(hearts.hand.includes(row.action))
    assert.deepEqual(new Set(row.cards.map(({ card }) => card)), new Set(hearts.hand))
  }
  assert.ok(prediction.unseen.every(({ card }) => !hearts.hand.includes(card)))
  // Bids are numbers of tricks, not cards.
  assert.equal(realGrade({ best: 3 }, { ...hearts, phase: 'call' }).best, 3)
})

test('a saved table keeps its secret', () => {
  const room = { code: 'ABCDEF', players: [], version: 1, updated: 1, hiddenTrump: true, game: new Game(3, seeded(1), 'down', true) }
  const back = restoreRoom(JSON.parse(JSON.stringify(roomSnapshot(room))))
  assert.equal(back.hiddenTrump, true)
  assert.equal(back.game.trump, room.game.trump)
  assert.ok(hidePast(back.game.view(0)).secret)
})

async function table(t, first, react) {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', HOST: '127.0.0.1' } })
  t.after(() => server.kill())
  const [startup] = await once(server.stdout, 'data')
  const ws = new WebSocket('ws://127.0.0.1:' + startup.toString().trim().split(' ').at(-1))
  t.after(() => ws.close())
  await once(ws, 'open')
  const states = []
  let acted
  const done = new Promise((resolve, reject) => ws.on('message', (raw) => {
    const state = JSON.parse(raw)
    if (state.error) return reject(Error(state.error))
    states.push({ ...state, at: Date.now() })
    const { view, version } = state
    const send = (type, value) => {
      if (acted === version || state.bidReveal) return
      acted = version
      ws.send(JSON.stringify({ type, value, version }))
    }
    if (react(state, send, states)) return resolve()
    if (view?.phase === 'call' && !view.called[view.me]) send('call', { round: view.round, call: 1 })
    if (view?.phase === 'play' && view.turn === view.me) send('play', legal(view.hand, view.trick)[0])
  }))
  ws.send(JSON.stringify(first))
  await done
  return states
}

test('the server holds a glowing trick longer and never sends the suit early', { timeout: 90000 }, async (t) => {
  const states = await table(t, { type: 'practice', name: 'Test', coach: true, hiddenTrump: true, cpus: { count: 7, level: 'Easy' } },
    ({ view }, send, states) => {
      if (view.phase === 'round') send('next')
      return view.glow === null && states.some((s) => s.view.glow)
    })
  let found, round
  states.forEach(({ view, at, withoutAnalysis }, i) => {
    if (view.round !== round) { round = view.round; found = false }
    assert.equal(withoutAnalysis, true)
    if (view.glow) {
      assert.equal(suit(view.trick.find(({ seat }) => seat === view.turn).card), view.trump)
      const shown = states[i + 1].at - at
      assert.ok(Math.abs(shown - 1500 - glowDelay(view.glow)) < 400, 'shown for ' + shown)
      found = true
    }
    assert.equal(view.trump === null, !found)
  })
})

test('a host can hide trump, which turns live analysis off and keeps finished rounds secret', { timeout: 60000 }, async (t) => {
  const setup = [['analysis', 0], ['hiddenTrump', true], ['order', 'up'], ['cpu', 'Easy'], ['start']]
  const states = await table(t, { type: 'create', name: 'Test' }, ({ view }, send) => {
    if (!view) send(...setup.shift())
    return view?.phase === 'round'
  })
  assert.equal(states[1].players[0].analysis, true)
  assert.equal(states[2].players[0].analysis, false)
  assert.equal(states.at(-1).results.length, 1)
  assert.ok(!('trump' in states.at(-1).results[0]))
})

test('hidden trump and collaborative are separate modes', { timeout: 60000 }, async (t) => {
  const setup = [['hiddenTrump', true], ['team', true]]
  const states = await table(t, { type: 'create', name: 'Test' }, (state, send) => {
    if (setup.length) send(...setup.shift())
    return state.team
  })
  assert.deepEqual(states.map((s) => [s.hiddenTrump, s.team]), [[false, false], [true, false], [false, true]])
  await assert.rejects(table(t, { type: 'create', name: 'Test' }, (state, send) => {
    send(...(state.team ? ['hiddenTrump', true] : ['team', true]))
  }))
  const saved = { code: 'ABCDEF', players: [], version: 1, updated: 1, hiddenTrump: true, team: true, game: null }
  assert.deepEqual([restoreRoom(roomSnapshot(saved)).hiddenTrump, restoreRoom(roomSnapshot(saved)).team], [false, true])
})
