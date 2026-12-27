import { connectedAudit, groupPicks } from './connected-actions.js'
import { config, load, root } from './trio.js'
import { pathToFileURL } from 'node:url'
import { renameSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

export const names = ['production', 'everyone', 'personal']
export function paired(rows, metric) {
  const n = rows.length
  assert(n > 1)
  const means = names.map((_, k) => rows.reduce((sum, row) => sum + metric(row, k), 0) / n)
  const changes = [1, 2].map((k) => {
    const gain = means[k] - means[0]
    const ss = rows.reduce((s, r) => s + (metric(r, k) - metric(r, 0) - gain) ** 2, 0)
    const margin = 2.241403 * Math.sqrt(ss / (n * (n - 1)))
    return { gain, margin, lower: gain - margin, upper: gain + margin }
  })
  return { means, changes }
}
function groups(rows, grade) {
  const sets = { all: rows, play: rows.filter((r) => !r.bid), bid: rows.filter((r) => r.bid) }
  for (let n = 3; n <= 6; n++) sets['seats' + n] = rows.filter((r) => r.seats === n)
  return Object.fromEntries(
    Object.entries(sets).map(([name, g]) => [name, g.length > 1 ? grade(g) : null]),
  )
}
export function recommendations(rows) {
  return groups(rows, (g) => {
    const score = (r, k) => r.referenceRows.find((x) => x.action === r.picks[k])
    const win = paired(g, (r, k) => score(r, k).wins / r.replays)
    const adjustedWin = paired(g, (r, k) => {
      const groups = groupPicks(r)
      return score(r, groups[k] === groups[0] ? 0 : k).wins / r.replays
    })
    const top = paired(g, (r, k) =>
      Number(score(r, k).wins === Math.max(...r.referenceRows.map((x) => x.wins))),
    )
    const changes = [1, 2].map((k) => {
      const d = g.filter((r) => r.picks[0] !== r.picks[k])
      const diff = (r) => score(r, k).wins - score(r, 0).wins
      return {
        changed: d.length,
        better: d.filter((r) => diff(r) > 0).length,
        worse: d.filter((r) => diff(r) < 0).length,
        tied: d.filter((r) => diff(r) === 0).length,
      }
    })
    return {
      n: g.length,
      win,
      adjustedWin,
      connected: connectedAudit(g),
      top,
      changes,
      points: paired(g, (r, k) => score(r, k).points / r.replays),
      exact: paired(g, (r, k) => score(r, k).exact / r.replays),
    }
  })
}
function gap(g, k, which) {
  const bins = Array(10).fill(0)
  for (const r of g) {
    const m = r.metrics[k]
    const p = which === 'exact' ? [m.hitProbability] : m.eq
    p.forEach(
      (x, j) =>
        (bins[Math.min(9, Math.floor(10 * x))] +=
          (x - (which === 'exact' ? r.hit : Number(j === r.winner))) / p.length),
    )
  }
  return bins.reduce((s, x) => s + Math.abs(x), 0) / g.length
}
export function calibration(rows) {
  return groups(rows, (g) => {
    const result = {
      n: g.length,
      observedHit: g.reduce((s, r) => s + r.hit, 0) / g.length,
      predictedHit: names.map(
        (_, k) => g.reduce((s, r) => s + r.metrics[k].hitProbability, 0) / g.length,
      ),
      observedWin: g.reduce((s, r) => s + Number(r.winner === 0), 0) / g.length,
      predictedWin: names.map((_, k) => g.reduce((s, r) => s + r.metrics[k].eq[0], 0) / g.length),
      tableGap: names.map((_, k) => gap(g, k, 'table')),
      exactGap: names.map((_, k) => gap(g, k, 'exact')),
    }
    for (const key of ['actor', 'brier', 'exact', 'points', 'loss'])
      result[key] = paired(g, (r, k) => r.metrics[k][key])
    return result
  })
}
export function gate({ calibration: c, screen: s, confirmation: d }, k) {
  const all = [c, s, d].flatMap((x) => Object.values(x))
  if (all.some((g) => !g)) return false
  return (
    [s, d].every(
      (g) =>
        g.all.win.changes[k].lower > 0 && Object.values(g).every((r) => r.win.changes[k].upper >= 0),
    ) &&
    c.all.brier.changes[k].upper < 0 &&
    Object.values(c).every((g) => ['actor', 'brier', 'exact'].every((t) => g[t].changes[k].lower <= 0))
  )
}
function read(kind, i) {
  const row = load(kind, i)
  assert(row?.complete, 'Incomplete ' + kind + ' ' + i)
  return row
}
export function screenRows() {
  return Array.from({ length: config.screen }, (_, i) => read('screen', i))
}
export function report() {
  const result = { names, config }
  result.calibration = calibration(
    Array.from({ length: config.calibration }, (_, i) => read('calibration', i)),
  )
  const initial = [],
    confirmed = []
  for (let i = 0; i < config.screen; i++) {
    const r = read('screen', i)
    assert(
      r.budget === config.block &&
        r.replays === 2048 &&
        r.picks.length === 3 &&
        r.disagree === new Set(r.picks).size > 1,
    )
    initial.push(r)
    if (r.disagree) {
      const d = read('confirmation', i)
      assert(d.seed === r.seed && d.budget === config.confirmation && d.picks.length === 3)
      confirmed.push({ ...d, referenceRows: r.referenceRows, replays: r.replays })
    }
  }
  result.screen = recommendations(initial)
  result.confirmation = recommendations(confirmed)
  result.qualifiesForRuntimeReview = [gate(result, 0), gate(result, 1)]
  return result
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const screenOnly = process.argv.includes('--screen')
  const result = screenOnly ? { names, screen: recommendations(screenRows()) } : report()
  const file = root + (screenOnly ? '/screen-results.json' : '/results.json')
  writeFileSync(file + '.tmp', JSON.stringify(result, null, 2) + '\n', { flush: true })
  renameSync(file + '.tmp', file)
  console.log('Saved', file)
}
