import { game } from './game-strategy.js'
import { comparison } from './multi-focus.js'
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const seats = Number(process.argv[2])
assert(Number.isInteger(seats) && seats >= 2 && seats <= 10)
const extended = process.argv.includes('--extended')
if (extended) assert(seats <= 8)
const dir = 'experiments/multi-' + seats + '/'
mkdirSync(dir, { recursive: true })
const depths = (extended ? [6, 7, 8] : [3, 4, 5]).filter((k) => seats * k <= 52)
const bank = Object.assign([], { focus: comparison, accept: (k) => depths.includes(k), capacity: 31 })
const lines = Object.fromEntries(depths.map((k) => [k, []]))
for (const k in lines) writeFileSync(dir + k + '.jsonl', '')
for (let i = 0; i < 8000; i++) {
  game(
    Math.imul((extended ? 21000000 : 9100000) + seats * 100000 + i, 159733) + 735193,
    seats,
    null,
    (x, b, target) => {
      lines[x[38]].push(JSON.stringify([x, -target]))
    },
    bank,
  )
  if (i % 500 === 499) {
    for (const k in lines) {
      if (lines[k].length) appendFileSync(dir + k + '.jsonl', lines[k].join('\n') + '\n')
      lines[k] = []
    }
    console.log(seats, i + 1)
  }
}
