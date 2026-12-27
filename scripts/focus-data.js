import { game } from './game-strategy.js'
import { focus } from './focus-cards.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const shard = Number(process.argv[2])
assert([0, 1, 2, 3].includes(shard))
mkdirSync('experiments/focus', { recursive: true })
const bank = Object.assign([], { focus, capacity: 31 })
const lines = []
for (let i = 0; i < 8000; i++) {
  game(
    1323101 + Math.imul(i * 4 + shard, 937121),
    4,
    null,
    (x, b, target) => {
      // Positive targets favor switching. Retain ties to estimate unconditional gain.
      lines.push(JSON.stringify([x, -target]))
    },
    bank,
  )
  if (i % 1000 === 999) console.log(i + 1, lines.length)
}
writeFileSync('experiments/focus/' + shard + '.jsonl', lines.join('\n'))
