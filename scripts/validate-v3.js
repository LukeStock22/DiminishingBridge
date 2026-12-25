import { playGame } from './value-games.js'
import { seeded } from '../public/model.js'
import { features, predict } from '../public/game-value.js'
import { measure } from './check-joint.js'
import original from '../public/value-v2.js'
import broad from '../research/value-expanded-16000.js'
import wide from '../research/value-64w-v2-40000.js'
import candidate from '../experiments/value-v3-64w-48000.js'
import { writeFileSync } from 'node:fs'
for (const [group, start, n] of [
  ['core', 2200000, 8000],
  ['expanded', 2300000, 5400],
  ['search', 2400000, 450],
]) {
  const rows = []
  for (let i = 0; i < n; i++) {
    const id = start + i
    const count = group === 'core' ? 3 + (id % 4) : 2 + (id % 9)
    const random = seeded(Math.imul(id, 2767349) + 113)
    const target = 1 + Math.floor(random() * (Math.floor(52 / count) - 1))
    let x
    const winningSeat = playGame(
      id,
      (s, p, l) => {
        if (l === target) x = features(s, p, l)
      },
      null,
      group === 'core' ? 'diverse' : group,
    )
    const estimates = Object.fromEntries(
      Object.entries({ original, broad, wide, candidate }).map(([k, m]) => [k, predict(x, m.weights)]),
    )
    rows.push({ id, winningSeat, ...estimates })
  }
  writeFileSync('experiments/v3-' + group + '.json', JSON.stringify(rows))
  for (const base of ['original', 'broad', 'wide'])
    console.log(
      JSON.stringify({
        base,
        group,
        ...measure(
          rows.map((r) => ({ ...r, equity: r[base] })),
          (r) => r.candidate,
        ),
      }),
    )
}
