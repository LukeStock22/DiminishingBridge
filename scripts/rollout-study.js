import { Game } from '../game.js'
import { botMove, createSearch, futureScores, seeded } from '../public/model.js'
import { legal, points, leader } from '../public/rules.js'
import { observations, observe, estimateCall, finish } from '../public/strategy.js'
import { playoff } from './game-strategy.js'
import { policy } from './multi-focus.js'
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

export const count = 160
const root = 'experiments/rollout-study/'
export function specialist(seats, limit = 8) {
  const models = {}
  for (let k = 3; k <= limit && k * seats <= 52; k++)
    models[k] = JSON.parse(readFileSync('research/specialists/' + seats + '-' + k + '.json'))
  return policy(models, 0.01)
}

// Sample a real reachable position before inspecting any recommendation.
export function position(index, start = 27000000) {
  const seats = 3 + (index % 4)
  const size = 4 + (Math.floor(index / 4) % 5)
  const bid = Math.floor(index / 20) % 4 === 0
  const levels = Array(seats).fill('Medium')
  for (let attempt = 0; attempt < 100; attempt++) {
    const seed = Math.imul(start + index * 100 + attempt, 159733) + 735193
    const g = new Game(seats, seeded(seed))
    while (g.size >= size) {
      if (g.phase === 'round') {
        g.nextRound()
        continue
      }
      if (g.phase === 'trick') {
        g.collect()
        continue
      }
      const call = g.phase === 'call'
      const seat = call ? g.calls.indexOf(null) : g.turn
      const v = g.view(seat)
      if (g.size === size && seat === 0 && bid === call) {
        if (!call && legal(v.hand, v.trick).length < 2) break
        return { g, v, seed }
      }
      const action = botMove(v, levels, g.random)
      if (call) g.call(seat, action)
      else g.play(seat, action)
    }
  }
  throw Error('No eligible position')
}

// Evaluation only. Fix the real hidden cards and test every legal action
// against independent Medium continuations. Share later points and tie seeds.
export function reference(g, v, actions, seed, replays) {
  const seats = v.calls.map(() => null),
    levels = seats.map(() => 'Medium')
  const random = seeded(seed ^ 0x724233)
  const totals = actions.map((action) => ({ action, wins: 0, points: 0, exact: 0 }))
  const info = observations(seats.length, [...v.played, ...v.trick])
  const calling = v.phase === 'call'
  const calls = calling ? g.hands.map((h) => estimateCall(h, seats.length)) : v.calls
  for (let i = 0; i < replays; i++) {
    const future = futureScores(v.size, seats, random)
    const key = Math.floor(random() * 2 ** 32),
      tie = Math.floor(random() * 2 ** 32)
    for (const r of totals) {
      const rng = seeded(key),
        hands = g.hands.map((h) => h.slice()),
        trick = v.trick.slice()
      const seen = { seen: info.seen.slice(), voids: info.voids.slice(), led: info.led.slice() }
      let turn = 1
      if (calling) {
        calls[0] = r.action
        turn = leader(calls, rng)
      } else {
        observe(seen, 0, r.action, trick[0]?.card ?? r.action, !trick.length)
        trick.push({ seat: 0, card: r.action })
        hands[0].splice(hands[0].indexOf(r.action), 1)
      }
      const won = finish(hands, calls, v.won.slice(), turn, trick, rng, levels, seen)
      const scores = won.map((w, s) => v.scores[s] + points(calls[s], w) + future[s])
      r.wins += Number(playoff(scores, tie) === 0)
      r.points += points(calls[0], won[0])
      r.exact += Number(won[0] === calls[0])
    }
  }
  return totals
}

export function evaluatePosition(index, budget = 100000, replays = 2048) {
  const { g, v, seed } = position(index)
  const seats = v.calls.map(() => null)
  const methods = [undefined, specialist(seats.length, 5)]
  if (v.size >= 6) methods.push(specialist(seats.length))
  const searches = methods.map((fn) =>
    createSearch(v, seats, seeded(seed ^ 736261), undefined, undefined, undefined, fn),
  )
  for (const s of searches) if (s.warmup) for (let j = 0; j < 1024; j++) s.warmup()
  const random = seeded(seed ^ 123744289)
  for (let i = 0; i < budget; i++) {
    const future = futureScores(v.size, seats, random)
    for (const s of searches) s.add(future)
  }
  const approaches = searches.map((s) => {
    const { rows, trials } = s.results()
    assert.equal(trials, budget)
    return rows.map(({ action, win, exact, score }) => ({ action, win, exact, score }))
  })
  if (v.size < 6) approaches.push(approaches[1])
  const referenceRows = reference(
    g,
    v,
    approaches[0].map((r) => r.action),
    seed,
    replays,
  )
  return {
    index,
    seats: seats.length,
    size: v.size,
    bid: v.phase === 'call',
    budget,
    replays,
    approaches,
    referenceRows,
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const worker = Number(process.argv[2])
  assert(Number.isInteger(worker) && worker >= 0 && worker < 8)
  mkdirSync(root, { recursive: true })
  for (let i = worker; i < count; i += 8) {
    const index = i - (i % 8) + ((worker + Math.floor(i / 8)) % 8)
    const file = root + index + '.json'
    if (existsSync(file)) continue
    const start = Date.now()
    const result = evaluatePosition(index)
    writeFileSync(file + '.tmp', JSON.stringify(result))
    renameSync(file + '.tmp', file)
    console.log(index, Date.now() - start)
  }
}
