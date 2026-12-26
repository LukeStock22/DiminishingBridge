// Offline paired games. Only this process sees the candidate weights.
import { forecastSearch } from '../public/forecast.js'
import { futureScores } from '../public/model.js'
import { legal } from '../public/rules.js'
import { valueDecision } from './value-search.js'
import secondValue from '../public/value-v2.js'
import firstValue from '../public/value-weights.js'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { Game } from '../game.js'
import { botMove, hardDecision, seeded } from '../public/model.js'
import cardPolicy from '../public/play-weights.js'
import bidder from '../public/weights.js'
const dynamic = process.argv.includes('--dynamic')
const valueTest = dynamic || process.argv.includes('--value')
const bidTest = process.argv.includes('--bidder')
const policy = bidTest ? bidder : cardPolicy

const [path, gamesText = '1000', seedText = '93618253'] = process.argv.slice(2)
const games = Number(gamesText),
  seed = Number(seedText)
assert(
  (path?.startsWith('experiments/') || (bidTest && path === 'research/bid-refresh-250000.json')) &&
    path.endsWith('.json'),
  'Expected a local experiment checkpoint',
)
assert(Number.isSafeInteger(games) && games >= 2 && Number.isSafeInteger(seed))
if (dynamic) assert.equal(path, 'experiments/dynamic-v2.json')
const valueFiles = {
  ...(dynamic ? { 'experiments/dynamic-v2.json': secondValue } : {}),
  'experiments/value-v1.json': firstValue,
  'experiments/value-v2.json': secondValue,
}
if (valueTest) assert(valueFiles[path])
const data = valueTest ? valueFiles[path] : JSON.parse(readFileSync(path, 'utf8'))
const { generation, model, baseGeneration } = valueTest
  ? { generation: path, model: data, baseGeneration: cardPolicy.generation }
  : bidTest
    ? { generation: 'bid-refresh-' + data.deals, model: data, baseGeneration: data.cardGeneration }
    : data
assert.equal(baseGeneration, cardPolicy.generation)
if (valueTest) {
  assert(
    !bidTest &&
      !model.blind &&
      model.inputs === 12 &&
      model.width === 16 &&
      model.weights.length === 208 &&
      model.weights.every(Number.isFinite),
  )
} else if (bidTest) {
  assert.equal(model.weights.length, bidder.weights.length)
  assert(model.weights.every(Number.isFinite))
} else {
  assert([32, 44].includes(model.inputs) && [16, 32].includes(model.width))
  assert(
    model.weights.length === (model.inputs + 1) * model.width + 1 &&
      model.weights.every(Number.isFinite),
  )
}
const base = { ...policy }
if (bidTest || valueTest) mkdirSync('experiments', { recursive: true })
const file = (bidTest ? 'experiments/' + generation : path.slice(0, -5)) + '.hard-' + seed + '.json'
const progress = existsSync(file)
  ? JSON.parse(readFileSync(file, 'utf8'))
  : { generation, baseGeneration, seed, completed: 0, liveWins: 0, candidateWins: 0, changed: 0 }
assert.equal(progress.generation, generation)
assert.equal(progress.baseGeneration, baseGeneration)
assert.equal(progress.seed, seed)

// Match Hard's sampling budget, random stream and tie breaks. Change ranking only.
function blendedDecision(view, random, futures) {
  const cards = view.phase === 'play' && legal(view.hand, view.trick)
  if (cards.length === 1) return cards[0]
  const levels = view.calls.map(() => null)
  const search = forecastSearch(view, levels, random)
  const trials = view.size > 16 ? 384 : view.size > 8 ? 1024 : 2048
  if (search.warmup) for (let i = 0; i < Math.min(trials, 512); i++) search.warmup()
  for (let i = 0; i < trials; i++) {
    futures[i] ??= futureScores(view.size, levels, random)
    search.add(futures[i])
    if (search.finished) break
  }
  const rows = search.results().rows
  return rows.reduce((best, r) => (r.forecast?.win > best.forecast?.win ? r : best)).action
}

function play(network, pair) {
  if (!valueTest) Object.assign(policy, network)
  // The deal and lead tie-break stream is independent of search and CPU play.
  const game = new Game(4, seeded(seed + Math.imul(pair, 872623)))
  const cpu = seeded(seed + Math.imul(pair, 658651) + 1)
  let futures = []
  while (game.phase !== 'over') {
    if (game.phase === 'trick') {
      game.collect()
      continue
    }
    if (game.phase === 'round') {
      game.nextRound()
      futures = []
    }
    const call = game.phase === 'call'
    const seat = call ? game.calls.indexOf(null) : game.turn
    const view = game.view(seat)
    // Reuse the same search seed at matching decisions even if earlier choices diverged.
    const searchSeed = seed + Math.imul(pair, 169087) + Math.imul(game.history.length, 32452843)
    const random = seeded(searchSeed)
    const action =
      game.active[seat] === 0
        ? valueTest && network === model
          ? dynamic
            ? blendedDecision(view, random, futures)
            : valueDecision(view, searchSeed, futures, model)
          : hardDecision(
              view,
              game.active.map(() => null),
              random,
              undefined,
              futures,
            )
        : botMove(
            view,
            game.active.map(() => 'Medium'),
            cpu,
          )
    if (call) game.call(seat, action)
    else game.play(seat, action)
  }
  return Number(game.finalists[0] === 0)
}

while (progress.completed < games) {
  const live = play(base, progress.completed)
  const candidate = play(model, progress.completed)
  progress.liveWins += live
  progress.candidateWins += candidate
  progress.changed += Number(live !== candidate)
  const n = ++progress.completed
  const gain = (progress.candidateWins - progress.liveWins) / n
  progress.target = games
  progress.gain = gain
  progress.margin =
    n > 1 ? 1.96 * Math.sqrt(Math.max(0, progress.changed / n - gain ** 2) / (n - 1)) : null
  writeFileSync(file + '.tmp', JSON.stringify(progress, null, 2) + '\n')
  renameSync(file + '.tmp', file)
  if (n % 10 === 0 || n === games) console.log(progress)
}
