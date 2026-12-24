// Each training arm uses the same frozen lineup, sampled decisions and
// comparison targets. All paired tests face the unmodified live field.
import { mkdirSync, writeFileSync } from 'node:fs'
import { trainCards } from './play-training.js'
import { challenge } from './card-challenge.js'
import active from '../public/play-weights.js'
const seed = Number(process.argv[2] ?? 17091823),
  samples = 60000,
  tests = 16000
const dir = new URL(`../experiments/capacity-${seed}/`, import.meta.url)
mkdirSync(dir, { recursive: true })
const train = (inputs, width) => trainCards(samples, seed, active, [active], { inputs, width })
const control = train(32, 16)
const strategic = train(44, 16)
const wide = train(44, 32)
if (new Set([control, strategic, wide].map((m) => m.deals)).size !== 1)
  throw Error('Inconsistent training deals')
const paired = (a, b) => challenge(a, b, tests, seed + 1234567, active)
const report = {
  seed,
  samples,
  tests,
  base: active.generation,
  deals: control.deals,
  features: paired(strategic, control),
  capacity: paired(wide, strategic),
}
writeFileSync(new URL('results.json', dir), JSON.stringify(report, null, 2) + '\n')
console.log({ features: report.features.overall, capacity: report.capacity.overall })
