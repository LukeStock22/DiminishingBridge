// Whole games between CPU types, and against a player who follows the live analysis.
//   node scripts/cpu-strength.js run SEED SECONDS HERO:RIVALS:PLAYERS...  one JSON line per game
//   node scripts/cpu-strength.js report FILE...
//   node scripts/cpu-strength.js choices SEED SECONDS PLAYERS:TOGETHER...
//   node scripts/cpu-strength.js compare FILE...
// `choices` takes one random decision from a game, lets the plain and the focused search answer it
// several times each, and scores the answers with a separate long search. TOGETHER is how many
// Hard CPUs share the limit when bidding.
// Seat 0 is the hero and every other seat has the rival type. Hard runs the live search on a
// simulated clock: its own processor time, scaled to the live server. HardPlain is the same
// search without dropping weak choices. HardFull has no time limit.
// Coach takes the live analysis's top choice for game win. It has no time limit, and drops weak
// choices so that the last few get several times the usual simulations.
import { readFileSync } from 'node:fs'
import { Game } from '../game.js'
import { botMove, createSearch, futureScores, hardSearch, seeded } from '../public/model.js'
import { resolveProfile } from '../public/opponents.js'

const slowdown = Number(process.env.SLOWDOWN ?? 12), limit = Number(process.env.HARD_LIMIT_MS ?? 3000)
const bidLimit = Number(process.env.HARD_BID_LIMIT_MS ?? 5000)
const cpu = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000 }
// This computer's time per simulation when idle, against now.
function reference() {
  const view = new Game(4, seeded(2)).view(0), random = seeded(5), blank = [null, null, null, null]
  const futures = Array.from({ length: 40 }, () => futureScores(13, blank, random))
  const search = createSearch(view, blank, random), start = cpu()
  for (const future of futures) search.add(future)
  return (cpu() - start) / 40
}
let speed = 1, measured = 0
const clock = () => cpu() * slowdown * speed
const isHard = (type) => type.startsWith('Hard')

function play(hero, rivals, players, seed) {
  const random = seeded(seed + 7e8), game = new Game(players, seeded(seed))
  const types = Array.from({ length: players }, (_, i) => resolveProfile(i ? rivals : hero, random))
  let pool = [], size
  const tally = { decisions: 0, limited: 0, trials: 0, target: 0 }
  while (game.phase !== 'over') {
    if (game.phase === 'trick') { game.collect(); continue }
    if (game.phase === 'round') { game.nextRound(); continue }
    if (game.phase === 'call' && Date.now() - measured > 15000) { speed = 1.76 / reference(); measured = Date.now() }
    if (size !== game.size + '-' + game.count) { size = game.size + '-' + game.count; pool = [] }
    const call = game.phase === 'call', seat = call ? game.calls.indexOf(null) : game.turn
    const type = types[game.active[seat]], view = game.view(seat), blank = view.calls.map(() => null)
    let action
    if (type === 'Coach') {
      const budget = (view.size > 16 ? 384 : view.size > 8 ? 1024 : 2048) / 2
      action = hardSearch(view, blank, { random, budget, futures: pool, focus: true }).action
    } else if (isHard(type)) {
      // Hard CPUs bid at the same moment, so they share one limit.
      const together = call ? game.active.filter((i) => isHard(types[i])).length : 1
      const until = type === 'HardFull' ? Infinity : clock() + (call ? bidLimit : limit) / together
      const found = hardSearch(view, blank, { random, futures: pool, until, focus: type === 'Hard', clock })
      action = found.action
      if (found.target) {
        tally.decisions++
        tally.limited += Number(found.trials < found.target)
        tally.trials += found.trials
        tally.target += found.target
      }
    } else action = botMove(view, view.calls.map(() => type), random)
    if (call) game.call(seat, action)
    else game.play(seat, action)
  }
  return { win: Number(game.finalists[0] === 0), points: game.scores[0], rival: game.scores.slice(1).reduce((a, b) => a + b, 0) / (players - 1), ...tally }
}

function decision(players, together, seed) {
  const random = seeded(seed + 3e8), game = new Game(players, seeded(seed)), found = []
  while (game.phase !== 'over') {
    if (game.phase === 'trick') { game.collect(); continue }
    if (game.phase === 'round') { game.nextRound(); if (game.count < players) break; continue }
    const call = game.phase === 'call', seat = call ? game.calls.indexOf(null) : game.turn, view = game.view(seat)
    const blank = view.calls.map(() => null)
    if (seat === 0) {
      const search = createSearch(view, blank, random)
      if (search.choices > 1 && !search.finished) found.push(view)
    }
    const action = botMove(view, view.calls.map(() => 'Medium'), random)
    if (call) game.call(seat, action)
    else game.play(seat, action)
  }
  const view = found[Math.floor(random() * found.length)], blank = view.calls.map(() => null)
  const judge = createSearch(view, blank, random)
  if (judge.warmup) for (let i = 0; i < 512; i++) judge.warmup()
  for (let i = 0; i < 1536; i++) judge.add(futureScores(view.size, blank, random))
  const worth = Object.fromEntries(judge.results().rows.map((row) => [row.action, row.win]))
  const answers = { plain: [], focus: [] }, times = []
  const share = view.phase === 'call' ? bidLimit / together : limit
  for (let i = 0; i < 12; i++) {
    const focus = i % 2 === 1, start = clock()
    const { action } = hardSearch(view, blank, { random, until: start + share, focus, clock })
    times.push((clock() - start) / share)
    answers[focus ? 'focus' : 'plain'].push(worth[action])
  }
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
  return { phase: view.phase, size: view.size, choices: judge.choices, weight: found.length, plain: mean(answers.plain),
    focus: mean(answers.focus), over: Math.max(...times) }
}

const [mode, ...args] = process.argv.slice(2)
if (mode === 'run') {
  const [seed, seconds, ...tables] = args
  const end = Date.now() + seconds * 1000
  reference()
  for (let n = 0; Date.now() < end; n++)
    for (const table of tables) {
      if (Date.now() >= end) break
      const [hero, rivals, players] = table.split(':'), start = cpu()
      const result = play(hero, rivals, Number(players), Number(seed) * 1e6 + n)
      console.log(JSON.stringify({ table, n: Number(seed) * 1e6 + n, ...result, cpu: Math.round(cpu() - start) }))
    }
} else if (mode === 'choices') {
  const [seed, seconds, ...tables] = args
  const end = Date.now() + seconds * 1000
  reference()
  for (let n = 0; Date.now() < end; n++)
    for (const table of tables) {
      if (Date.now() >= end) break
      const start = cpu()
      if (Date.now() - measured > 6000) { speed = 1.76 / reference(); measured = Date.now() }
      const [players, together] = table.split(':').map(Number)
      const result = decision(players, together, Number(seed) * 1e6 + n)
      console.log(JSON.stringify({ table, n: Number(seed) * 1e6 + n, ...result, cpu: Math.round(cpu() - start) }))
    }
} else if (mode === 'compare') {
  const rows = args.flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line)))
  const show = (name, list) => {
    if (list.length < 2) return
    const gains = list.map((r) => 100 * (r.focus - r.plain) * r.weight), m = gains.reduce((a, b) => a + b, 0) / gains.length
    const error = 1.96 * Math.sqrt(gains.reduce((sum, x) => sum + (x - m) ** 2, 0) / gains.length / (gains.length - 1))
    const over = list.map((r) => r.over).sort((a, b) => a - b)
    console.log(name.padEnd(12), list.length, 'decisions, focused gains', m.toFixed(2), '±', error.toFixed(2), 'points a game;',
      'worst single loss', Math.max(...list.map((r) => 100 * (r.plain - r.focus))).toFixed(1),
      'time over limit: median', over[over.length >> 1].toFixed(2), 'max', over.at(-1).toFixed(2))
  }
  for (const table of [...new Set(rows.map((r) => r.table))].sort()) {
    show(table, rows.filter((r) => r.table === table))
    for (const phase of ['call', 'play']) show('  ' + phase, rows.filter((r) => r.table === table && r.phase === phase))
  }
} else {
  const groups = new Map()
  for (const file of args)
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line) continue
      const row = JSON.parse(line)
      if (!groups.has(row.table)) groups.set(row.table, [])
      groups.get(row.table).push(row)
    }
  for (const [table, rows] of [...groups].sort()) {
    const total = (key) => rows.reduce((sum, row) => sum + row[key], 0), n = rows.length, p = total('win') / n
    // Wilson interval, which stays sensible near 0% and 100%.
    const z = 1.96, middle = (p + z * z / 2 / n) / (1 + z * z / n)
    const half = (z / (1 + z * z / n)) * Math.sqrt((p * (1 - p)) / n + (z * z) / 4 / n / n)
    const pct = (x) => (100 * x).toFixed(1)
    console.log(table.padEnd(22), String(n).padStart(6), 'games', pct(p).padStart(5) + '%', `(${pct(middle - half)}–${pct(middle + half)})`,
      'fair ' + pct(1 / table.split(':')[2]), 'points', (total('points') / n).toFixed(1), 'vs', (total('rival') / n).toFixed(1),
      total('decisions') ? `limited ${pct(total('limited') / total('decisions'))}%` : '', (total('cpu') / n / 1000).toFixed(2) + ' s/game')
  }
}
