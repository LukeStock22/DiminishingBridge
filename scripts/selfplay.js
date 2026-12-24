import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { trainCards } from './play-training.js'
import active from '../public/play-weights.js'
import { deal, leader, points } from '../public/rules.js'
import { learnedCall } from '../public/bidding.js'
import { finish, seeded } from '../public/strategy.js'

const [generations = 12, pairs = 600000, tests = 40000, seed = 31957773] = process.argv
  .slice(2)
  .map(Number)
if (
  ![generations, pairs, tests, seed].every(Number.isSafeInteger) ||
  generations < 1 ||
  pairs < 1024 ||
  tests < 100 ||
  seed < 1
)
  throw Error('Expected positive generations, at least 1024 pairs, 100 tests and a positive seed.')
const folder = new URL(`../experiments/selfplay-${seed}-${pairs}-${tests}/`, import.meta.url)
mkdirSync(folder, { recursive: true })
const file = (name) => new URL(name + '.json', folder)
function save(name, value) {
  writeFileSync(file(name + '.tmp'), JSON.stringify(value) + '\n')
  renameSync(file(name + '.tmp'), file(name))
}
function read(name) {
  return JSON.parse(readFileSync(file(name), 'utf8'))
}

// Change only one seat. Evaluate on fresh paired deals against a fixed field
// of champion and original policies, holding all calls and the lead constant.
function challenge(candidate, champion, generation) {
  const random = seeded(seed + generation * 79691 + 100000001)
  const buckets = Array.from({ length: 11 }, () => ({ n: 0, total: 0, squares: 0, hits: 0, points: 0 }))
  for (let i = 0; i < tests; i++) {
    const count = 3 + (i % 8)
    const size = 2 + Math.floor(random() * (Math.floor(52 / count) - 1))
    const hands = deal(count, size, random)
    const calls = hands.map((h) => learnedCall(h, count))
    const first = leader(calls, random)
    const lineup = hands.map(() => (random() < 0.6 ? champion : active))
    const seat = Math.floor(random() * count)
    function play(model) {
      lineup[seat] = model
      const won = finish(
        hands.map((h) => [...h]),
        calls,
        hands.map(() => 0),
        first,
        [],
        random,
        [],
        undefined,
        undefined,
        { lineup },
      )
      const scores = won.map((w, j) => points(calls[j], w))
      const others = scores.reduce((a, b) => a + b, 0) - scores[seat]
      return {
        relative: scores[seat] - others / (count - 1),
        own: scores[seat],
        hit: Number(won[seat] === calls[seat]),
      }
    }
    const a = play(champion),
      b = play(candidate)
    const d = b.relative - a.relative
    for (const bucket of [buckets[0], buckets[count]]) {
      bucket.n++
      bucket.total += d
      bucket.squares += d * d
      bucket.hits += b.hit - a.hit
      bucket.points += b.own - a.own
    }
  }
  function result({ n, total, squares, hits, points }) {
    return {
      n,
      gain: total / n,
      margin: 1.96 * Math.sqrt(Math.max(0, squares - (total * total) / n) / (n * (n - 1))),
      points: points / n,
      hitGain: hits / n,
    }
  }
  return {
    overall: result(buckets[0]),
    bySeats: Object.fromEntries(buckets.slice(3).map((b, i) => [i + 3, result(b)])),
  }
}

let parent = active,
  champion = active,
  championId = 0
const archive = [active]
console.log('Experiment', folder.pathname)
for (let g = 1; g <= generations; g++) {
  const name = 'generation-' + g
  let record
  if (existsSync(file(name))) {
    record = read(name)
  } else {
    console.log('Training generation', g, 'of', generations)
    const model = trainCards(pairs, seed + g * 1299709, parent, archive)
    if (!model.weights.every(Number.isFinite)) throw Error('Training diverged')
    const metrics = challenge(model, champion, g)
    const { gain, margin, points } = metrics.overall
    const passed =
      gain > margin && points >= 0 && Object.values(metrics.bySeats).every((r) => r.gain >= -r.margin)
    record = { generation: g, seed, model, metrics, against: championId, passed }
    save(name, record)
  }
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
    latest: record.metrics,
  })
}
