import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { game } from './game-strategy.js'
import { challenger } from './focus-cards.js'
const dir = 'experiments/focus/'
mkdirSync(dir, { recursive: true })
const { trees, threshold } = JSON.parse(readFileSync('research/focus-trees.json'))
const confirm = process.argv.includes('--confirm')
const rounds = confirm ? 16000 : 8000
const output = dir + (confirm ? 'confirmation-' : 'wins-')
const choose = challenger(trees, threshold)
const shard = process.argv[2]
if (shard === 'report') {
  const rows = [0, 1, 2, 3].map((i) => JSON.parse(readFileSync(output + i + '.json')))
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0)
  const n = sum('n'),
    live = sum('live'),
    candidate = sum('candidate'),
    changed = sum('changed')
  assert.equal(n, rounds * 4)
  const gain = (candidate - live) / n
  console.log({
    n,
    live,
    candidate,
    changed,
    gain,
    margin: 1.96 * Math.sqrt((changed / n - gain ** 2) / (n - 1)),
  })
} else {
  assert(['0', '1', '2', '3'].includes(shard))
  let live = 0,
    candidate = 0,
    changed = 0
  for (let i = 0; i < rounds; i++) {
    const seed = 712911939 + Math.imul((confirm ? 300000 : 0) + i * 4 + Number(shard), 937121)
    const a = game(seed, 4) === 0,
      b = game(seed, 4, choose) === 0
    live += Number(a)
    candidate += Number(b)
    changed += Number(a !== b)
    if (i % 500 === 499)
      writeFileSync(output + shard + '.json', JSON.stringify({ n: i + 1, live, candidate, changed }))
  }
}
