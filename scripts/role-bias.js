import { readFileSync } from 'node:fs'
import { report } from './observed-run.js'
const sums = {}
const root = process.env.ROLE_DIR || 'experiments/role-v1'
for (let s = 0; s < 6; s++)
  for (let i = 24; i < 960; i++) {
    const { me, y, base, strata } = JSON.parse(readFileSync(root + '/features/' + s + '/' + i + '.json'))
    const [policy, pool, phase] = strata
    for (const k of ['all', policy, pool, phase, pool + '-' + policy, base.length]) {
      const group = (sums[k] ??= {})
      const actual = +(y === me)
      for (const [name, x] of Object.entries({ actual, predicted: base[me], bias: base[me] - actual })) {
        const a = (group[name] ??= [0, 0, 0])
        a[0]++
        a[1] += x
        a[2] += x * x
      }
    }
  }
console.log(JSON.stringify(report(sums), null, 2))
