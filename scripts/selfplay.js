import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { writeNotes } from './experiment-notes.js'
import { trainCards } from './play-training.js'
import active from '../public/play-weights.js'
import { challenge } from './card-challenge.js'

const [generations = 12, pairs = 600000, tests = 40000, seed = 42891283, inputs = 44, width = 16] =
  process.argv.slice(2).map(Number)
if (
  ![generations, pairs, tests, seed].every(Number.isSafeInteger) ||
  ![32, 44].includes(inputs) ||
  ![16, 32].includes(width) ||
  generations < 1 ||
  pairs < 1024 ||
  tests < 100 ||
  seed < 1
)
  throw Error('Expected positive generations, at least 1024 pairs, 100 tests and a positive seed.')
const folder = new URL(
  `../experiments/selfplay-g${active.generation}-${inputs}x${width}-${seed}-${pairs}-${tests}/`,
  import.meta.url,
)
mkdirSync(folder, { recursive: true })
const file = (name) => new URL(name + '.json', folder)
function save(name, value) {
  writeFileSync(file(name + '.tmp'), JSON.stringify(value) + '\n')
  renameSync(file(name + '.tmp'), file(name))
}
function read(name) {
  return JSON.parse(readFileSync(file(name), 'utf8'))
}

let parent = active,
  champion = active,
  championId = 0
const archive = [active]
const records = []
console.log('Experiment', folder.pathname)
for (let g = 1; g <= generations; g++) {
  const name = 'generation-' + g
  let record
  if (existsSync(file(name))) {
    record = read(name)
  } else {
    console.log('Training generation', g, 'of', generations)
    const model = trainCards(pairs, seed + g * 1299709, parent, archive, { inputs, width })
    if (!model.weights.every(Number.isFinite)) throw Error('Training diverged')
    const metrics = challenge(model, champion, tests, seed + g * 79691 + 100000001)
    const { gain, margin, points } = metrics.overall
    const passed =
      gain > margin && points >= 0 && Object.values(metrics.bySeats).every((r) => r.gain >= -r.margin)
    record = {
      generation: g,
      seed,
      model,
      metrics,
      against: championId,
      passed,
      baseGeneration: active.generation,
    }
    save(name, record)
  }
  records.push(record)
  writeNotes(folder, records, `live generation ${active.generation} (row 0)`)
  parent = record.model
  archive.push(parent)
  if (record.passed) {
    champion = parent
    championId = g
  }
  console.log({ generation: g, champion: championId, ...record.metrics.overall })
  save('progress', {
    generation: g,
    champion: championId,
    generations,
    pairs,
    tests,
    seed,
    inputs,
    width,
    baseGeneration: active.generation,
    latest: record.metrics,
  })
}
