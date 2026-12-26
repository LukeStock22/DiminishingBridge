import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

test('forecast checkpoints exclude incomplete blocks and never change the final report', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'bridge-confirm-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const dir = join(cwd, 'experiments/odds-confirm')
  mkdirSync(dir, { recursive: true })
  mkdirSync(join(cwd, 'research'))
  const model = readFileSync('research/odds-frozen.json')
  for (const folder of ['research', 'experiments'])
    writeFileSync(join(cwd, folder, 'odds-frozen.json'), model)
  for (let i = 0; i < 32; i++) {
    if (i === 17) continue
    const n = 3 + (i % 4)
    const equity = Array(n).fill(1 / n)
    const row = {
      id: 5400000 + i,
      size: 2,
      winningSeat: 0,
      p: 0.5,
      bid: Boolean(i & 8),
      balanced: Boolean(i & 4),
      history: equity.map(() => Array(5).fill(0)),
      snapshots: { 100000: { equity, second: equity, third: equity } },
    }
    writeFileSync(join(dir, i + '.json'), JSON.stringify(row))
  }
  const run = (...args) =>
    execFileSync(process.execPath, [resolve('scripts/score-forecasts.js'), 'confirm', ...args], {
      cwd,
      stdio: 'pipe',
      encoding: 'utf8',
    })
  const rows = run('--checkpoint').trim().split('\n').map(JSON.parse)
  assert.equal(rows.length, 5)
  assert.ok(rows.every((r) => r.interim && r.n === 16 && r.targetGames === 1024 && r.delta === 0))
  assert.throws(() => run('--checkpoint', '32'), /complete 16-game blocks/)
  assert.throws(() => run(), /ENOENT/)
})
