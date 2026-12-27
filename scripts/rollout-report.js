import { count } from './rollout-study.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

function paired(deltas) {
  const n = deltas.length
  const gain = deltas.reduce((a, b) => a + b, 0) / n
  const variance = deltas.reduce((s, x) => s + (x - gain) ** 2, 0)
  return { gain, margin: variance > 0 && n > 1 ? 1.96 * Math.sqrt(variance / (n * (n - 1))) : null }
}

// A position, not a replay or an individual action, is one unit of evidence.
export function compare(rows, a, b) {
  const metrics = rows.map(({ approaches, referenceRows, replays }) => {
    const best = Math.max(...referenceRows.map((r) => r.wins))
    const grade = (k) => {
      const action = approaches[k][0].action
      const paid = referenceRows.find((r) => r.action === action)
      return {
        action,
        correct: Number(paid.wins === best),
        win: paid.wins / replays,
        regret: (best - paid.wins) / replays,
        points: paid.points / replays,
        exact: paid.exact / replays,
      }
    }
    return [grade(a), grade(b)]
  })
  const changes = metrics.filter(([x, y]) => x.action !== y.action)
  const scores = [0, 1].map((i) => ({
    top: metrics.reduce((s, r) => s + r[i].correct, 0),
    regret: metrics.reduce((s, r) => s + r[i].regret, 0) / metrics.length,
    win: metrics.reduce((s, r) => s + r[i].win, 0) / metrics.length,
  }))
  const delta = (k) => paired(metrics.map(([x, y]) => y[k] - x[k]))
  return {
    n: rows.length,
    scores,
    changes: changes.length,
    better: changes.filter(([x, y]) => x.win < y.win).length,
    worse: changes.filter(([x, y]) => x.win > y.win).length,
    win: delta('win'),
    top: delta('correct'),
    points: delta('points'),
    exact: delta('exact'),
  }
}

export function report(rows) {
  const groups = {
    all: rows,
    bid: rows.filter((r) => r.bid),
    card: rows.filter((r) => !r.bid),
    long: rows.filter((r) => r.size >= 6),
  }
  for (let s = 3; s <= 6; s++) groups[s + ' seats'] = rows.filter((r) => r.seats === s)
  return Object.fromEntries(
    Object.entries(groups).map(([key, g]) => [
      key,
      {
        shortVsLive: compare(g, 0, 1),
        extendedVsLive: compare(g, 0, 2),
        extendedVsShort: compare(g, 1, 2),
      },
    ]),
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = Array.from({ length: count }, (_, index) => {
    const r = JSON.parse(readFileSync('experiments/rollout-study/' + index + '.json'))
    assert(r.index === index && r.budget === 100000 && r.replays === 2048)
    assert(r.approaches.length === 3 && r.referenceRows.length >= 2)
    const actions = r.referenceRows.map((r) => r.action).sort()
    for (const m of r.approaches) assert.deepEqual(m.map((r) => r.action).sort(), actions)
    return r
  })
  const groups = report(rows)
  writeFileSync('research/rollout-report.json', JSON.stringify({ groups, rows }, null, 2) + '\n')
  console.log(groups.all)
}
