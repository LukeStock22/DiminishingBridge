import { writeFileSync, mkdirSync } from 'node:fs'
import { playGame } from './value-games.js'
import { bucket } from './table-evidence.js'

const counts = {}
for (let i = 0; i < 16000; i++) {
  const mixed = Number(!!(i & 4))
  playGame(
    300000 + i,
    (_, profiles) => {
      const cell = (counts[bucket(profiles)] ??= [0, 0])
      cell[0] += mixed
      cell[1]++
    },
    null,
    !mixed,
  )
}
mkdirSync('experiments', { recursive: true })
writeFileSync('experiments/table-counts.json', JSON.stringify(counts))
