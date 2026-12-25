import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { game, trainer, inputs } from './game-strategy.js'
import champion from '../public/play-weights.js'

const [train = 1000, holdout = 1000, seed = 9813923] = process.argv
  .slice(2)
  .filter((a) => a !== '--freeze' && a !== '--average')
  .map(Number)
assert([train, holdout, seed].every((v) => Number.isSafeInteger(v) && v > 1 && v < 2 ** 30))
const freeze = process.argv.includes('--freeze')
const bank = process.argv.includes('--average') ? [] : null
const dir =
  'experiments/game-strategy-' +
  [train, holdout, seed].join('-') +
  (freeze ? '-freeze' : '') +
  (bank ? '-average' : '')
mkdirSync(dir, { recursive: true })
const save = (name, value) =>
  writeFileSync(dir + '/' + name + '.json', JSON.stringify(value, null, 2) + '\n')
const { weights, stats, learn } = trainer(freeze)
const start = Date.now()
// Mix the index before seeding the LCG. Simple offsets produce correlated
// random streams, especially when the offset is a large power of two.
const gameSeed = (i) => {
  let x = (seed + Math.imul(i, 728381)) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
for (let i = 0; i < train; i++) {
  game(gameSeed(i), 4, null, learn, bank)
  if ((i + 1) % 500 === 0) console.log('trained', i + 1, Date.now() - start)
}
assert(weights.every(Number.isFinite))
const metadata = {
  freeze,
  futures: bank ? 16 : 1,
  base: champion.generation,
  inputs,
  width: champion.width,
  train,
  holdout,
  seed,
  ...stats,
}
save('model', { ...metadata, weights: [...weights] })
console.log(metadata)
let baseline = 0,
  candidate = 0,
  changed = 0
for (let i = 0; i < holdout; i++) {
  const s = gameSeed(i + 2 ** 30)
  const a = Number(game(s, 4) === 0)
  const b = Number(game(s, 4, weights) === 0)
  baseline += a
  candidate += b
  changed += Number(a !== b)
  const n = i + 1
  if (n % 500 === 0 || n === holdout) {
    const gain = (candidate - baseline) / n
    const margin = 1.96 * Math.sqrt((changed / n - gain ** 2) / (n - 1))
    const result = {
      ...metadata,
      completed: n,
      baseline,
      candidate,
      changed,
      gain,
      margin,
      ms: Date.now() - start,
    }
    save('report', result)
    console.log(result)
  }
}
