// Evaluate the same real hidden deal after two possible recommendations.
// Only one decision changes. All subsequent players use Medium, even in playoffs.
import { Game } from '../game.js'
import { botMove, seeded, futureScores } from '../public/model.js'
import { forecastSearch } from '../public/forecast.js'
import { legal } from '../public/rules.js'
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'

const shard = process.argv[2],
  budget = Number(process.argv[3] ?? 100000)
const dir = 'experiments/move-' + budget
mkdirSync(dir, { recursive: true })
function finish(game, stop) {
  while (game.phase !== 'over') {
    if (game.phase === 'round') game.nextRound()
    if (game.phase === 'trick') {
      game.collect()
      continue
    }
    const bid = game.phase === 'call'
    const seat = bid ? game.calls.indexOf(null) : game.turn
    const v = game.view(seat)
    if (stop?.(v)) return v
    const action = botMove(
      v,
      game.active.map(() => 'Medium'),
      game.random,
    )
    if (bid) game.call(seat, action)
    else game.play(seat, action)
  }
  return Number(game.finalists[0] === 0)
}
const n = 512
if (shard === 'report') {
  const limit = Number(process.argv[4] ?? n)
  assert(Number.isInteger(limit) && limit > 0 && limit <= n)
  let skipped = 0,
    pairs = 0,
    changed = 0,
    swings = 0,
    wins = [0, 0]
  for (let i = 0; i < limit; i++) {
    const path = dir + '/' + i + '.json'
    if (!existsSync(path)) {
      assert(!process.argv[4], 'Requested checkpoint has unfinished games')
      break
    }
    const r = JSON.parse(readFileSync(path))
    if (r.skip) {
      skipped++
      continue
    }
    pairs++
    changed += Number(r.a !== r.b)
    swings += Number(r.left !== r.right)
    wins[0] += r.left
    wins[1] += r.right
  }
  const delta = (wins[1] - wins[0]) / pairs
  console.log({
    budget,
    scenarios: pairs + skipped,
    skipped,
    pairs,
    changed,
    swings,
    wins,
    delta,
    // Zero observed reversals does not mean zero uncertainty.
    margin: swings && pairs > 1 ? 1.96 * Math.sqrt((swings / pairs - delta ** 2) / (pairs - 1)) : null,
  })
} else {
  assert(['0', '1'].includes(shard))
  for (let i = Number(shard); i < n; i += 2) {
    const path = dir + '/' + i + '.json'
    if (existsSync(path)) continue
    const seed = Math.imul(i, 510703) + 32819017 + budget
    const game = new Game(4, seeded(seed))
    const bid = !!((i >> 1) & 1)
    const size = 2 + (Math.floor(i / 4) % 5)
    // For card play take the first non-forced choice from this round onward.
    const view = finish(
      game,
      (v) =>
        v.me === 0 &&
        v.size <= size &&
        v.size > 1 &&
        (bid ? v.phase === 'call' : v.phase === 'play' && legal(v.hand, v.trick).length > 1),
    )
    if (typeof view !== 'object') {
      writeFileSync(path, JSON.stringify({ skip: true, left: view, right: view }))
      continue
    }
    const levels = view.calls.map(() => null)
    const rng = seeded(seed ^ 0x13017)
    const search = forecastSearch(view, levels, rng)
    if (search.warmup) for (let k = 0; k < 1024; k++) search.warmup()
    for (let k = 0; k < budget; k++) search.add(futureScores(view.size, levels, rng))
    const { rows } = search.results()
    const a = rows[0].action
    const b = rows.reduce((best, r) => (r.forecast.win > best.forecast.win ? r : best)).action
    function branch(action) {
      const copy = Game.restore(JSON.parse(JSON.stringify(game)), seeded(seed ^ 0x82173))
      if (bid) copy.call(0, action)
      else copy.play(0, action)
      return finish(copy)
    }
    const left = branch(a),
      right = a === b ? left : branch(b)
    writeFileSync(path + '.tmp', JSON.stringify({ bid, size: view.size, a, b, left, right }))
    renameSync(path + '.tmp', path)
  }
}
