import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { playGame } from './value-games.js'
import { seeded } from '../public/model.js'
import { features, predict } from '../public/game-value.js'
import v2 from '../public/value-v2.js'
import { measure } from './check-joint.js'
import assert from 'node:assert/strict'
const confirm = process.argv.includes('--confirm')
const file = confirm
  ? 'experiments/held-out-boundaries-confirm.json'
  : 'experiments/held-out-boundaries.json'
if (process.argv[2] === 'generate') {
  const states = []
  // One preselected score boundary per game keeps uncertainty at game level.
  for (const [group, n, start] of [
    ['core', 8000, 900000],
    ['expanded', 3600, 920000],
    ['search', 180, 930000],
  ]) {
    for (let i = 0; i < n; i++) {
      const id = start + i + (confirm ? 300000 : 0)
      const count = group === 'core' ? 3 + (id % 4) : 2 + (id % 9)
      const random = seeded(Math.imul(id, 2767349) + 113)
      const target = 1 + Math.floor(random() * (Math.floor(52 / count) - 1))
      let xs
      const winningSeat = playGame(
        id,
        (scores, profiles, left) => {
          if (left === target) xs = features(scores, profiles, left)
        },
        null,
        group === 'core' ? 'diverse' : group,
      )
      assert.equal(xs.length, count)
      states.push({ xs, winningSeat, group, id })
      if (i % 500 === 499) console.log(group, i + 1)
    }
  }
  mkdirSync('experiments', { recursive: true })
  writeFileSync(file, JSON.stringify(states))
} else {
  const states = JSON.parse(readFileSync(file))
  const load = async (name) => (await import('../experiments/value-' + name + '.js')).default
  const models = {
    v2,
    w32: await load('32w-v2-40000'),
    w64: await load('64w-v2-40000'),
    control: await load('v2-16000'),
    expanded: await load('expanded-16000'),
  }
  if (confirm) models.wideExpanded = await load('expanded-64w-16000')
  for (const m of Object.values(models)) assert.equal(m.weights.length, m.width * 13)
  const rows = states.map(({ xs, winningSeat, group }) => ({
    winningSeat,
    group,
    ...Object.fromEntries(Object.entries(models).map(([k, m]) => [k, predict(xs, m.weights)])),
  }))
  for (const group of ['core', 'expanded', 'search']) {
    for (const [a, b] of [
      ['v2', 'w32'],
      ['v2', 'w64'],
      ['control', 'expanded'],
      ['v2', 'expanded'],
      ...(confirm
        ? [
            ['v2', 'wideExpanded'],
            ['expanded', 'wideExpanded'],
            ['w64', 'wideExpanded'],
          ]
        : []),
    ]) {
      const subset = rows.filter((r) => r.group === group).map((r) => ({ ...r, equity: r[a] }))
      console.log(JSON.stringify({ group, a, b, ...measure(subset, (r) => r[b]) }))
    }
  }
}
