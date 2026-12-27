import { pathToFileURL } from 'node:url'
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

// Under equal win rates the direction of a changed result is a fair coin.
// Sum the smaller binomial tail in log space to keep very small p-values.
export function pairedLog10(gained, lost) {
  const n = gained + lost
  const k = Math.min(gained, lost)
  let logMass = -n * Math.LN2
  for (let i = 1; i <= k; i++) logMass += Math.log((n - i + 1) / i)
  let relative = 1,
    tail = 1
  for (let i = k; i > 0; i--) {
    relative *= i / (n - i + 1)
    tail += relative
  }
  return Math.min(0, (logMass + Math.log(2 * tail)) / Math.LN10)
}

export function summary(extended = false) {
  const models = []
  for (let seats = 2; seats <= 10; seats++)
    for (let left = extended ? 6 : 3; left <= (extended ? 8 : 5) && seats * left <= 52; left++) {
      const bytes = readFileSync('research/specialists/' + seats + '-' + left + '.json')
      const m = JSON.parse(bytes)
      assert(m.seats === seats && m.left === left && m.trees.length === 80)
      models.push({
        seats,
        left,
        examples: m.n,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      })
    }
  const studies = {}
  for (const name of extended
    ? ['extended', 'depth', 'confirmation', 'varied']
    : ['combined', 'repeat', 'isolated', 'mixed', 'mirror']) {
    const groups = execFileSync(process.execPath, ['scripts/multi-eval.js', name, 'report'], {
      encoding: 'utf8',
    })
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l))
    const tests = groups.filter((r) => r.count !== 0).length
    studies[name] = groups.map((r) => {
      const log10P = pairedLog10(r.gained, r.lost)
      const significant = r.count !== 0 && log10P < Math.log10(0.05 / tests)
      return { ...r, log10P, significantWithinStudy: significant }
    })
  }
  return { models, threshold: 0.01, studies }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const extended = process.argv.includes('--extended')
  writeFileSync(
    'research/specialists/' + (extended ? 'extended' : 'results') + '.json',
    JSON.stringify(summary(extended), null, 2) + '\n',
  )
}
