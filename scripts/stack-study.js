import { readFileSync, writeFileSync } from 'node:fs'
import { measure } from './check-joint.js'
import { inputs, ensemble, trainGate, temperature, calibrate } from './stack.js'
import assert from 'node:assert/strict'
function load(group, n, trials = 384) {
  return Array.from({ length: n }, (_, i) => {
    const g = JSON.parse(readFileSync('experiments/odds-' + group + '/' + i + '.json'))
    assert.equal(
      g.id,
      {
        fit: 5100000,
        check: 5200000,
        wide: 5300000,
        confirm: 5400000,
        ensemble: 6100000,
        expansion: 6200000,
        deep: 6300000,
      }[group] + i,
    )
    const row = { ...g, ...g.snapshots[trials], trials }
    return { ...row, ...inputs(row) }
  })
}
const mode = process.argv[2]
if (mode === 'fit') {
  const train = [...load('fit', 4096), ...load('wide', 2000), ...load('confirm', 1024, 100000)]
  const gate = trainGate(train)
  const tune = load('check', 4096)
  const fit = (f) => temperature(tune.map((r) => ({ p: f(r), winningSeat: r.winningSeat })))
  const result = {
    gate,
    liveBeta: fit((r) => r.baseline),
    stackBeta: fit((r) => ensemble(r, gate).odds),
  }
  writeFileSync('experiments/stack.json', JSON.stringify(result, null, 2) + '\n')
  console.log(result)
} else {
  const { gate, liveBeta, stackBeta } = JSON.parse(readFileSync('research/stack.json'))
  const rows = mode === 'deep' || mode === 'deep-preview'
    ? load('deep', 1024, mode === 'deep' ? 100000 : 384)
    : load(mode, mode === 'ensemble' ? 8192 : 2000)
  for (const r of rows) {
    const { weights, odds } = ensemble(r, gate)
    r.mix = weights
    r.plain = odds
    r.cal = calibrate(r.baseline, liveBeta)
    r.stack = calibrate(odds, stackBeta)
  }
  const groups = {
    all: rows,
    bid: rows.filter((r) => r.bid),
    play: rows.filter((r) => !r.bid),
    balanced: rows.filter((r) => r.balanced),
    mixed: rows.filter((r) => !r.balanced),
  }
  for (const n of new Set(rows.map((r) => r.equity.length)))
    groups['seats' + n] = rows.filter((r) => r.equity.length === n)
  for (const [i, name] of ['late', 'middle', 'early'].entries())
    groups[name] = rows.filter(
      (r) => Math.ceil((3 * (r.size - 1)) / (Math.floor(52 / r.equity.length) - 1)) === i + 1,
    )
  for (const [group, subset] of Object.entries(groups)) {
    const mix = [0, 1, 2].map((i) => subset.reduce((s, r) => s + r.mix[i], 0) / subset.length)
    for (const key of ['cal', 'plain', 'stack']) {
      const stats = measure(
        subset.map((r) => ({ ...r, equity: r.baseline })),
        (r) => r[key],
      )
      const actor = subset.map(
        (r) =>
          (r[key][0] - Number(r.winningSeat === 0)) ** 2 -
          (r.baseline[0] - Number(r.winningSeat === 0)) ** 2,
      )
      console.log(
        JSON.stringify({
          group,
          key,
          mix,
          ...stats,
          actor: actor.reduce((a, b) => a + b) / subset.length,
        }),
      )
    }
  }
}
