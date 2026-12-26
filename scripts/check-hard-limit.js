// What stopping early costs Hard, in chance of winning a four-player game.
// Each game of Medium players gives one random decision by seat 0. We simulate it in blocks of
// 32 deals, choose from a random few blocks, and score that choice on the half that was not used
// for choosing. The full search is scored the same way, so noise does not favor either side.
// `focus` spends the same time differently: it drops the weaker half of the choices several times
// and gives their share to the rest.
// Times are scaled by a reference search to what this computer needs when it is not busy.
// Positions small enough to use practice deals are skipped, because those searches are quick.
//   node scripts/check-hard-limit.js SEED SECONDS >> FILE     one JSON line per decision
//   node scripts/check-hard-limit.js report SLOWDOWN FILE...  SLOWDOWN is the server's time over this computer's
import { readFileSync } from 'node:fs'
import { Game } from '../game.js'
import { botMove, createSearch, futureScores, seeded } from '../public/model.js'
import { legal } from '../public/rules.js'

const block = 32
const blank = [null, null, null, null]
const budgets = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]
const [first, second, ...files] = process.argv.slice(2)

function choose(rows, blocks) {
  let best = 0
  const sum = (action, key) => blocks.reduce((total, b) => total + rows[b][action][key], 0)
  const win = rows[0].map((_, action) => sum(action, 0))
  win.forEach((value, action) => {
    if (value > win[best] || (value === win[best] && sum(action, 1) > sum(best, 1))) best = action
  })
  return best
}

// Total work equals trying every choice on `budget` blocks. About 5% of a deal's time is shared.
function focused(values, blocks, budget) {
  let left = values[0].map((_, action) => action), done = 0, work = budget
  const count = left.length, rounds = Math.max(1, Math.ceil(Math.log2(count)))
  const cost = (k) => 0.05 + (0.95 * k) / count
  for (let k = 0; k < rounds && left.length > 1; k++) {
    const more = Math.min(blocks.length - done, Math.max(k ? 0 : 1, Math.floor(work / (rounds - k) / cost(left.length))))
    done += more
    work -= more * cost(left.length)
    const total = (action, key) => blocks.slice(0, done).reduce((sum, b) => sum + values[b][action][key], 0)
    left = left.map((a) => [a, total(a, 0), total(a, 1)]).sort((a, b) => b[1] - a[1] || b[2] - a[2])
      .slice(0, k === rounds - 1 ? 1 : Math.ceil(left.length / 2)).map(([a]) => a)
  }
  return left[0]
}
const cpuTime = (work) => {
  const start = process.cpuUsage()
  work()
  const { user, system } = process.cpuUsage(start)
  return (user + system) / 1000
}
function reference() {
  const view = new Game(4, seeded(2)).view(0), random = seeded(5)
  const futures = Array.from({ length: 40 }, () => futureScores(13, blank, random))
  const search = createSearch(view, blank, random)
  return cpuTime(() => futures.forEach((future) => search.add(future))) / 40
}
// Measured on this computer when idle.
const idle = 1.76

function collect(seed, seconds) {
  reference()
  const end = Date.now() + seconds * 1000
  for (let n = 0; Date.now() < end; n++) {
    const id = seed * 100000 + n
    const game = new Game(4, seeded(id)), random = seeded(id + 5e8), found = []
    while (game.phase !== 'over') {
      if (game.phase === 'trick') { game.collect(); continue }
      if (game.phase === 'round') { game.nextRound(); if (game.active.length < 4) break; continue }
      const call = game.phase === 'call'
      const seat = call ? game.calls.indexOf(null) : game.turn
      const view = game.view(seat)
      const action = botMove(view, blank.map(() => 'Medium'), random)
      if (seat === 0 && (call || legal(view.hand, view.trick).length > 1)) found.push([view, action])
      if (call) game.call(seat, action)
      else game.play(seat, action)
    }
    const slow = found.filter(([view]) => !createSearch(view, blank, random).warmup)
    const [view, medium] = slow[Math.floor(random() * slow.length)]
    const full = (view.size > 8 ? 1024 : 2048) / block
    let ms = 0, futureMs = 0
    const speed = idle / reference()
    const rows = Array.from({ length: full * 2 }, () => {
      const search = createSearch(view, blank, random)
      let futures
      futureMs += cpuTime(() => { futures = Array.from({ length: block }, () => futureScores(view.size, blank, random)) })
      ms += cpuTime(() => futures.forEach((future) => search.add(future)))
      return [...search.results().rows].sort((a, b) => a.action - b.action)
    })
    const actions = rows[0].map((row) => row.action)
    const values = rows.map((r) => r.map((row) => [row.win, row.score]))
    const loss = Object.fromEntries(budgets.filter((b) => b < full).map((b) => [b * block, 0]))
    const focus = { ...loss }
    let mediumLoss = 0
    const repeats = 200
    for (let k = 0; k < repeats; k++) {
      const order = values.map((_, i) => i)
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]]
      }
      const judge = order.slice(full)
      const worth = (action) => judge.reduce((sum, b) => sum + values[b][action][0], 0) / full
      const best = worth(choose(values, order.slice(0, full)))
      mediumLoss += (best - worth(actions.indexOf(medium))) / repeats
      for (const trials of Object.keys(loss))
        loss[trials] += (best - worth(choose(values, order.slice(0, trials / block)))) / repeats
      for (const trials of Object.keys(focus))
        focus[trials] += (best - worth(focused(values, order.slice(0, full), trials / block))) / repeats
    }
    console.log(JSON.stringify({ id, phase: view.phase, size: view.size, weight: slow.length, full: full * block,
      choices: actions.length,
      // Later decisions in a round reuse the bid's simulated future rounds.
      ms: (speed * (ms + (view.phase === 'call' ? futureMs : 0))) / (full * 2 * block), medium: mediumLoss, loss, focus }))
  }
}

function report(slowdown, files) {
  const rows = files.flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)))
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
  const show = (list) => {
    const m = mean(list)
    return [m, 1.96 * Math.sqrt(mean(list.map((x) => (x - m) ** 2)) / (list.length - 1))].map((x) => (100 * x).toFixed(2)).join(' ± ')
  }
  console.log(rows.length, 'decisions, one per game;', mean(rows.map((r) => r.weight)).toFixed(1), 'slow decisions a game')
  console.log('Medium choices cost', show(rows.map((r) => r.medium * r.weight)), 'points of game-win chance')
  for (const limit of [1000, 2000, 3000, 4000, 5000, 8000, 12000]) {
    const cost = (key) => rows.map(({ ms, full, weight, [key]: loss }) => {
      const trials = limit / slowdown / ms
      if (trials >= full) return 0
      const usable = Object.keys(loss).map(Number).filter((n) => n <= trials)
      return weight * loss[usable.length ? Math.max(...usable) : block]
    })
    const hit = rows.reduce((sum, r) => sum + r.weight * Number(limit / slowdown / r.ms < r.full), 0) / rows.reduce((sum, r) => sum + r.weight, 0)
    console.log(limit / 1000 + ' s', 'costs', show(cost('loss')), '| focused', show(cost('focus')), '| limited', (100 * hit).toFixed(0) + '% of slow decisions')
  }
}

if (first === 'report') report(Number(second), files)
else collect(Number(first), Number(second))
