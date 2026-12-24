// Offline paired games. Only this process sees the candidate weights.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { Game } from '../game.js'
import { botMove, hardDecision, seeded } from '../public/model.js'
import policy from '../public/play-weights.js'

const [path, gamesText = '1000', seedText = '93618253'] = process.argv.slice(2)
const games = Number(gamesText),
  seed = Number(seedText)
assert(
  path?.startsWith('experiments/') && path.endsWith('.json'),
  'Expected a local experiment checkpoint',
)
assert(Number.isSafeInteger(games) && games >= 2 && Number.isSafeInteger(seed))
const { generation, model, baseGeneration } = JSON.parse(readFileSync(path, 'utf8'))
assert.equal(baseGeneration, policy.generation)
assert([32, 44].includes(model.inputs) && [16, 32].includes(model.width))
assert(
  model.weights.length === (model.inputs + 1) * model.width + 1 && model.weights.every(Number.isFinite),
)
const base = { ...policy }
const file = path.slice(0, -5) + `.hard-${seed}.json`
const progress = existsSync(file)
  ? JSON.parse(readFileSync(file, 'utf8'))
  : { generation, baseGeneration, seed, completed: 0, liveWins: 0, candidateWins: 0, changed: 0 }
assert.equal(progress.generation, generation)
assert.equal(progress.baseGeneration, baseGeneration)
assert.equal(progress.seed, seed)

function play(network, pair) {
  Object.assign(policy, network)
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
    const random = seeded(seed + Math.imul(pair, 169087) + Math.imul(game.history.length, 32452843))
    const action =
      game.active[seat] === 0
        ? hardDecision(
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
