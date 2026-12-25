// Test the previously fitted public-style effect on joint game-win forecasts.
// Leave the original forecast untouched when there are no future rounds.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { style } from '../public/opponents.js'

export function adjust({ equity, profiles, size }) {
  if (size <= 1) return [...equity]
  const effect = 0.2763620196439572 + 0.5448881403113507 * Math.log(size)
  const weights = equity.map((p, i) => p * Math.exp(effect * (style(profiles[i]).strong - 0.5)))
  const sum = weights.reduce((a, b) => a + b, 0)
  return weights.map((w) => w / sum)
}

export function measure(rows, forecast = adjust) {
  const bins = [new Float64Array(10), new Float64Array(10)]
  const brier = [0, 0],
    loss = [0, 0]
  let squared = 0
  for (const row of rows) {
    const errors = [row.equity, forecast(row)].map((ps, k) => {
      loss[k] -= Math.log(Math.max(1e-6, ps[row.winningSeat])) / rows.length
      let error = 0
      ps.forEach((p, i) => {
        const diff = p - Number(i === row.winningSeat)
        error += diff ** 2
        bins[k][Math.min(9, Math.floor(p * 10))] += diff / ps.length / rows.length
      })
      brier[k] += error / rows.length
      return error
    })
    squared += (errors[1] - errors[0]) ** 2
  }
  const delta = brier[1] - brier[0]
  const margin = 1.96 * Math.sqrt(Math.max(0, squared / rows.length - delta ** 2) / (rows.length - 1))
  return {
    n: rows.length,
    brier,
    delta,
    margin,
    loss,
    ece: bins.map((b) => b.reduce((s, x) => s + Math.abs(x), 0)),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = readFileSync(process.argv[2], 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  const confirm = process.argv.includes('--confirm')
  assert(
    rows.length === (confirm ? 1024 : 3072) &&
      rows.every((r, i) => r.id === (confirm ? 30000 : 16000) + i && Number.isInteger(r.winningSeat)),
  )
  for (const subset of [rows, rows.filter((r) => r.atCall), rows.filter((r) => !r.atCall)])
    console.log(JSON.stringify(measure(subset)))
}
