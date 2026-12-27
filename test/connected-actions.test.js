import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actionGroup, connectedAudit, groupPicks } from '../scripts/connected-actions.js'
import { beats, deck } from '../public/rules.js'

test('adjacent same-suit ranks have identical matchups against every outside card', () => {
  for (const low of deck) {
    if (low % 13 === 12) continue
    const high = low + 1
    const pair = new Set([low, high])
    assert.equal(actionGroup(high, pair), low)
    for (const other of deck) {
      if (pair.has(other)) continue
      assert.equal(beats(low, other), beats(high, other))
      assert.equal(beats(other, low), beats(other, high))
    }
  }
})

test('join runs through owned and removed cards only, never across suits or bids', () => {
  assert.equal(actionGroup(32, new Set([30, 31, 32])), 30)
  assert.equal(actionGroup(32, new Set([30, 32])), 32)
  assert.equal(actionGroup(32, new Set([30, 32]), new Set([31])), 30)
  assert.equal(actionGroup(39, new Set([38, 39])), 39)
  assert.deepEqual(groupPicks({ bid: true, picks: [1, 2, 3] }), [1, 2, 3])
})

test('a third distinct action keeps the disagreement even if two players choose connected cards', () => {
  const r = {
    picks: [30, 31, 34],
    bid: false,
    approaches: [[30, 31, 34].map((action) => ({ action }))],
    referenceRows: [30, 31, 34].map((action) => ({ action, wins: 5 })),
  }
  const result = connectedAudit([r])
  assert.equal(result.mixed, 1)
  assert.equal(result.onlyConnected, 0)
  assert.equal(result.distinctCardChanges, 1)
  assert.equal(result.pairs[0].connected, 1)
  assert.equal(result.pairs[1].distinctCards, 1)
})
test('reproduce connected disagreements from the previous 160-position benchmark', () => {
  const { rows } = JSON.parse(readFileSync(new URL('../research/rollout-report.json', import.meta.url)))
  const audit = connectedAudit(
    rows.map((r) => ({ ...r, picks: r.approaches.map((options) => options[0].action) })),
  )
  assert.equal(audit.pairs[1].rawCards, 15)
  assert.equal(audit.pairs[1].connected, 6)
  assert.equal(audit.pairs[1].differentReplayWins, 0)
})
