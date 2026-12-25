import assert from 'node:assert/strict'
import test from 'node:test'
import { inputs, fit, report } from '../scripts/forecast-pilot.js'
import { traceTrial, trialLesson } from '../public/trial-lesson.js'
import { networkLab, workedInputs, networkValues } from '../public/labs.js'
import { deck, suit, legal, points, winner } from '../public/rules.js'

test('the worked trial has a legal shared deal, void, scores and divergent winners', () => {
  const { paths, view, future, dead } = traceTrial()
  assert.equal(dead.length, 40)
  assert.deepEqual(paths[0].hands, paths[1].hands)
  assert.equal(paths[0].weight, paths[1].weight)
  assert.ok(Math.abs(paths[0].weight - 0.2916 * Math.sqrt(0.325)) < 1e-10)
  assert.deepEqual(paths[0].hands, [[45, 13], [1, 43], [9, 25], [51, 39]])
  assert.deepEqual(
    paths.map((r) => r.scores.indexOf(Math.max(...r.scores))),
    [0, 1],
  )
  for (const path of paths) {
    const hands = path.hands.map((h) => h.slice())
    assert.ok(hands[1].every((c) => suit(c) !== 2))
    assert.deepEqual(
      [...dead, ...hands.flat(), ...view.played.map((p) => p.card)].sort((a, b) => a - b),
      deck,
    )
    const won = [...view.won]
    for (const trick of path.tricks) {
      trick.forEach(({ seat, card }, i) => {
        assert.ok(legal(hands[seat], trick.slice(0, i)).includes(card))
        hands[seat].splice(hands[seat].indexOf(card), 1)
      })
      won[winner(trick).seat]++
    }
    assert.deepEqual(won, path.won)
    assert.deepEqual(
      won.map((w, i) => points(view.calls[i], w) + future[i] + view.scores[i]),
      path.scores,
    )
  }
  assert.doesNotMatch(trialLesson(), /NaN|undefined/)
})

test('every teaching choice illustrates every input with its actual encoder value', () => {
  for (const [kind, actions] of [
    ['bid', [0, 1, 2, 3]],
    ['card', [45, 25, 13]],
  ]) {
    for (const action of actions) {
      const html = networkLab(kind, action)
      const { x } = networkValues(kind, action)
      const examples = workedInputs(kind, action)
      assert.equal(examples.length, x.length)
      x.forEach((v, i) => assert.ok(examples[i] && html.includes('x[' + i + '] = ' + v + '</code>')))
    }
  }
})

test('calibration uses public observations only and compares paired probabilities', () => {
  const row = { win: 0.25, size: 4, profiles: [{ logOdds: 0 }, { logOdds: 0 }], winner: 1 }
  assert.deepEqual(inputs(row, 'win'), inputs({ ...row, winner: 0, strong: true }, 'win'))
  const rows = [row, { ...row, winner: 0 }]
  const r = report(rows, 'win', [0, 0, 0, 0])
  assert.equal(r.brier[0], 0.3125)
  assert.ok(Math.abs(r.delta) < 1e-10)
  assert.ok(fit(rows, 'win').every(Number.isFinite))
})
