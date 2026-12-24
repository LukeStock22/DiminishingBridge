// Compare matched first-generation branches. Later generations train against
// different parents and can no longer isolate an architecture change.
import { readFileSync, writeFileSync } from 'node:fs'
import { challenge } from './card-challenge.js'
import active from '../public/play-weights.js'
const root = new URL('../experiments/', import.meta.url)
const read = (shape) =>
  JSON.parse(
    readFileSync(
      new URL(`selfplay-g${active.generation}-${shape}-42891283-600000-40000/generation-1.json`, root),
    ),
  )
const arms = ['32x16', '44x16', '44x32'].map(read)
if (new Set(arms.map((a) => a.model.deals)).size !== 1) throw Error('Training sets differ')
const [control, strategic, wide] = arms.map((r) => r.model)
const seed = 63907593,
  tests = 80000
const features = challenge(strategic, control, tests, seed, active)
const capacity = challenge(wide, strategic, tests, seed, active)
const results = { seed, tests, features, capacity }
writeFileSync(new URL('full-comparison.json', root), JSON.stringify(results, null, 2) + '\n')
console.log(features.overall, capacity.overall)
