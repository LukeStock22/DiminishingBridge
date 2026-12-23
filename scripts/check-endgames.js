// Independent exhaustive reference. Copy each position, never cache or prune,
// and test both the projected policy and guarantees against arbitrary replies.
import assert from 'node:assert/strict'
import { deal, legal, winner, points } from '../public/rules.js'
import { seeded } from '../public/strategy.js'
import { solveEndgame } from '../public/endgame.js'

function reference(view, hands, trick, seat, won, card) {
  const after = hands.map((hand, i) => (i === seat ? hand.filter((c) => c !== card) : hand))
  const pile = [...trick, { seat, card }]
  const full = pile.length === hands.length
  const next = full ? winner(pile).seat : (seat + 1) % hands.length
  const updated = won.map((n, i) => n + Number(full && next === i))
  if (!after[next].length) {
    return {
      won: updated,
      line: [card],
      min: updated[view.me],
      max: updated[view.me],
      canForce: updated[view.me] === view.calls[view.me],
      forced: true,
      leaves: 1,
    }
  }
  const table = full ? [] : pile
  const outcomes = legal(after[next], table).map((reply) =>
    reference(view, after, table, next, updated, reply),
  )
  const score = (r, i) => points(view.calls[i], r.won[i])
  const rival = (r) => Math.max(...view.scores.map((s, i) => (i === next ? -Infinity : s + score(r, i))))
  outcomes.sort(
    (a, b) => score(b, next) - score(a, next) || rival(a) - rival(b) || a.line[0] - b.line[0],
  )
  const best = outcomes[0]
  return {
    won: best.won,
    line: [card, ...best.line],
    min: Math.min(...outcomes.map((r) => r.min)),
    max: Math.max(...outcomes.map((r) => r.max)),
    canForce: next === view.me ? outcomes.some((r) => r.canForce) : outcomes.every((r) => r.canForce),
    forced: outcomes.every((r) => r.forced && r.won.every((w, i) => w === best.won[i])),
    leaves: outcomes.reduce((n, r) => n + r.leaves, 0),
  }
}

const random = seeded(230498)
const pick = (n) => Math.floor(random() * n)
const positions = Number(process.argv[2] ?? 20000)
assert(Number.isSafeInteger(positions) && positions > 0)
let moves = 0,
  lines = 0,
  guarantees = 0,
  partial = 0
for (let i = 0; i < positions; i++) {
  const count = 2 + pick(3)
  const size = count === 4 ? 2 : 2 + pick(2)
  const known = deal(count, size, random)
  const trick = []
  let me = pick(count)
  const start = pick(count)
  for (let j = 0; j < start; j++) {
    const options = legal(known[me], trick)
    const card = options[pick(options.length)]
    trick.push({ seat: me, card })
    known[me].splice(known[me].indexOf(card), 1)
    me = (me + 1) % count
  }
  if (start) partial++
  const view = {
    phase: 'play',
    me,
    turn: me,
    hand: known[me],
    known,
    trick,
    size,
    played: [],
    won: known.map(() => 0),
    calls: known.map(() => pick(size + 1)),
    scores: known.map(() => pick(50)),
  }
  const result = solveEndgame(view)
  const choices = legal(view.hand, trick)
  assert.equal(result.actions.size, choices.length)
  for (const card of choices) {
    const expected = reference(view, known, trick, me, view.won, card)
    assert.deepEqual(result.actions.get(card), expected, 'Position ' + i + ' card ' + card)
    if (expected.canForce) guarantees++
    moves++
    lines += expected.leaves
  }
}
console.log({ positions, partial, moves, lines, guarantees })
