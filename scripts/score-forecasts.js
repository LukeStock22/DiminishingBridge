import { personal, fitHistory } from './seat-adjustment.js'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fitBlend, trainingRow } from './fit-blend.js'
import { measure } from './check-joint.js'
import { share } from '../public/dynamic-share.js'
import live from '../public/dynamic-weights.js'
import { playGame } from './value-games.js'
import counts from '../public/table-counts.js'
import { displayShares, mixedChance } from '../public/table-evidence.js'
import assert from 'node:assert/strict'

const read = (path) => JSON.parse(readFileSync('experiments/' + path + '.json'))
const load = (name, n) => Array.from({ length: n }, (_, i) => read('odds-' + name + '/' + i))
function sample(game, trials) {
  const r = { ...game, ...game.snapshots[trials], trials }
  const value = { ...r, second: r.third }
  const blend = (r, w) => displayShares(r.equity, r.second, share(r, w))
  return { ...r, live: blend(r, live), inherited: blend(value, live), refit: blend(value, weights) }
}
const group = process.argv[2]
const file = 'odds-frozen'
let weights
if (group === 'fit') {
  const games = load('fit', 4096)
  const data = []
  for (const g of games)
    for (const trials of [32, 384]) {
      const s = g.snapshots[trials]
      data.push(trainingRow({ ...g, ...s, second: s.third, trials }, 0.5))
    }
  // Archived 100k V3 games are now training data, never a new validation set.
  for (let i = 0; i < 1024; i++) {
    const g = read('high-budget-v3/' + i)
    const s = g.snapshots[100000]
    let p
    const winner = playGame(
      g.id,
      null,
      (v) => {
        if (v.size === g.size && v.phase === 'call') p = mixedChance(v.profiles, counts)
      },
      g.balanced,
    )
    assert.equal(winner, g.winningSeat)
    data.push(trainingRow({ ...g, ...s, p, second: s.v3, trials: 100000 }, 1))
  }
  const model = fitBlend(data, 5120)
  weights = model.weights
  const history = fitHistory(games.map((g) => sample(g, 384)))
  assert([...weights, ...history].every(Number.isFinite))
  writeFileSync('experiments/' + file + '.json', JSON.stringify({ ...model, history }, null, 2) + '\n')
  console.log({ weights, history, penalty: model.losses[0] })
} else {
  const model = read(file)
  weights = model.weights
  const targetGames = { check: 4096, wide: 2000, confirm: 1024 }[group]
  assert(targetGames)
  let n = targetGames
  if (process.argv[3] === '--checkpoint') {
    assert.equal(group, 'confirm')
    // Keep every seat count, roster and phase equally represented despite worker speed.
    let contiguous = 0
    while (contiguous < targetGames && existsSync('experiments/odds-confirm/' + contiguous + '.json'))
      contiguous++
    const available = contiguous - (contiguous % 16)
    n = Number(process.argv[4] ?? available)
    assert(n >= 16 && n <= available && n % 16 === 0, 'Expected complete 16-game blocks')
    assert.deepEqual(model, JSON.parse(readFileSync('research/odds-frozen.json')))
  }
  const trials = group === 'confirm' ? 100000 : 384
  const rows = load(group, n).map((g) => sample(g, trials))
  if (group === 'confirm') {
    rows.forEach((r, i) => {
      assert.equal(r.id, 5400000 + i)
      assert.equal(r.equity.length, 3 + (i % 4))
      assert.equal(r.balanced, Boolean(i & 4))
      assert.equal(r.bid, Boolean(i & 8))
    })
  }
  if (group === 'confirm' && process.argv[3] === '--sensitivity') {
    assert.deepEqual(model, JSON.parse(readFileSync('research/odds-frozen.json')))
    const { sensitivity } = await import('./forecast-sensitivity.js')
    console.log(JSON.stringify(sensitivity(rows)))
  } else report(rows, model, n, trials, targetGames)
}

function report(rows, model, n, trials, targetGames) {
  for (const r of rows) r.personal = personal(r, model.history)
  for (const size of group === 'wide' ? [0, 2, 7, 8, 9, 10] : [0]) {
    const subset = rows.filter((r) => !size || r.live.length === size)
    for (const [base, target] of [
      ['inherited', 'refit'],
      ['live', 'refit'],
      ['live', 'personal'],
      ['equity', 'live'],
      ['equity', 'refit'],
    ]) {
      const average = (key, coefficients) =>
        subset.reduce((sum, r) => sum + share({ ...r, second: r[key] }, coefficients), 0) / subset.length
      const stats = measure(
        subset.map((r) => ({ ...r, equity: r[base] })),
        (r) => r[target],
      )
      console.log(
        JSON.stringify({
          group,
          targetGames,
          interim: n < targetGames,
          trials,
          size,
          base,
          target,
          v2Share: average('second', live),
          v3Share: average('third', weights),
          ...stats,
        }),
      )
    }
  }
}
