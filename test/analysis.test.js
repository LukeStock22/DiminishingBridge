import test from 'node:test'
import assert from 'node:assert/strict'
import { deck, legal, winner } from '../public/rules.js'
import { trickOutcomes, playRanks } from '../public/trick-outcomes.js'
import { endingLab, endings, networkValues, networkLab, sampleLeads } from '../public/labs.js'
import { accuracyHighlights, decisionMap, roundMisses } from '../public/decision-map.js'

const position = {
  me: 0,
  turn: 0,
  phase: 'play',
  hand: [45, 25, 13],
  played: [],
  trick: [],
  calls: [2, 1, 0, 1],
}

test('guarantees distinguish the last trump, a vulnerable ace and a forced low club loss', () => {
  const unseen = [39, 30, 28, 26, 22, 20, 19, 18, 17, 15, 9, 8, 6]
  const seen = deck.filter((c) => !position.hand.includes(c) && !unseen.includes(c))
  // Nine completed tricks. Keep the third seat void in clubs and able to ruff.
  const bySuit = [0, 1, 2, 3].map((s) => seen.filter((c) => Math.floor(c / 13) === s))
  const past = []
  function trick(...suits) {
    for (const [seat, s] of suits.entries()) past.push({ seat, card: bySuit[s].pop() })
  }
  trick(0, 0, 0, 0)
  trick(0, 0, 0, 0)
  trick(1, 1, 1, 1)
  trick(2, 2, 2, 2)
  trick(2, 2, 2, 2)
  trick(3, 3, 3, 3)
  trick(3, 3, 3, 3)
  trick(3, 3, 3, 1)
  trick(2, 2, 0, 0)
  assert.deepEqual(bySuit, [[], [], [], []])
  const v = { ...position, played: past }
  const proof = trickOutcomes(v)
  assert.equal(proof.get(45), 'win')
  assert.equal(proof.get(13), 'loss')
  assert.ok(!proof.has(25))
  const known = [v.hand, [30, 28, 26], [39, 9, 8], [22, 20, 19]]
  assert.deepEqual(trickOutcomes({ ...v, known }), proof)
  assert.ok(!trickOutcomes({ ...v, known }, true).has(25))
  known[2] = [6, 9, 8]
  assert.equal(trickOutcomes({ ...v, known }, true).get(25), 'win')
})

test('public certainty never assumes unknown cards are in play or uses a sampled probability', () => {
  assert.equal(trickOutcomes(position).size, 0)
  const v = {
    ...position,
    trick: [
      { card: 1, seat: 1 },
      { card: 0, seat: 2 },
      { card: 7, seat: 3 },
    ],
    hand: [11, 5, 51],
  }
  assert.deepEqual(
    [...trickOutcomes(v)],
    [
      [11, 'win'],
      [5, 'loss'],
    ],
  )
  assert.equal(trickOutcomes({ ...v, turn: 1 }).size, 0)
})

test('hidden matching agrees with enumerating every legal reply on a full two-seat deal', () => {
  for (const hand of [deck.slice(0, 26), deck.filter((c) => c % 2), deck.slice(26)]) {
    const other = deck.filter((c) => !hand.includes(c))
    const proof = trickOutcomes({ ...position, calls: [1, 1], hand })
    for (const card of hand) {
      const lead = [{ card, seat: 0 }]
      const wins = legal(other, lead).map((c) => winner([...lead, { seat: 1, card: c }]).seat === 0)
      assert.equal(
        proof.get(card),
        wins.every(Boolean) ? 'win' : wins.some(Boolean) ? undefined : 'loss',
      )
    }
  }
})

test('rank labels allow ties and omit choices with no spread', () => {
  const ranks = (...wins) => [...playRanks(wins.map((win, action) => ({ win, action })))]
  assert.deepEqual(ranks(0.5, 0.5), [])
  assert.deepEqual(ranks(0.6, 0.6, 0.4, 0.5), [
    [0, 'Best'],
    [1, 'Best'],
    [2, 'Worst'],
  ])
})

test('each teaching network exposes the deployed dot products, bias and output', () => {
  for (const [kind, action, size] of [
    ['card', 25, 32],
    ['bid', 2, 35],
  ]) {
    const { weights, hidden, raw, parts, output, x } = networkValues(kind, action)
    assert.equal(x.length, size)
    assert.equal(hidden.length, 16)
    assert.equal(weights.length, 16 * size + 17)
    assert.ok(Math.abs(parts.reduce((a, b) => a + b, weights.at(-1)) - raw) < 1e-10)
    assert.equal(output, kind === 'card' ? raw : 2 + 10 * raw)
    for (let i = 0; i < 16; i++) assert.doesNotMatch(networkLab(kind, action, i), /NaN|undefined/)
  }
})

test('deal lesson uses reproducible valid hands and scores all three alternatives', () => {
  const sample = sampleLeads(100, 4261)
  assert.deepEqual(sample, sampleLeads(100, 4261))
  assert.equal(new Set(sample.hands.flat()).size, 12)
  assert.deepEqual(
    sample.rows.map((r) => r.card),
    position.hand,
  )
  for (const r of sample.rows)
    assert.ok(r.hits <= 100 && r.total >= 12 * r.hits && r.total <= 300 + 10 * r.hits)
})

test('round totals sum separate card regrets and exclude bids, forced moves and other rounds', () => {
  const allMoves = [0, 1, 2, 3, 4, 0, 1].map((trick, index) => ({
    trick,
    index,
    round: index < 5 ? 'Round 1' : 'Round 2',
    move: { action: index },
  }))
  const scores = new Map([
    [0, { grade: 'Mistake', gap: 0.05, points: 6 }],
    [1, { grade: 'Top choice', gap: 0, points: 1.25 }],
    [2, { grade: 'Mistake', gap: 0.034, points: 0 }],
    [3, { grade: 'Forced', gap: 0, points: 0 }],
    [6, { grade: 'Blunder', gap: 0.21, points: 8 }],
  ])
  const nav = { allMoves, current: allMoves[2] }
  assert.deepEqual(roundMisses(allMoves, scores, 'Round 1'), {
    points: 1.25,
    gap: 0.034,
    total: 4,
    pending: 1,
  })
  assert.match(decisionMap(nav, scores), /1 pending/)
  scores.set(4, { grade: 'Close', gap: 0.003, points: 0.5 })
  assert.match(decisionMap(nav, scores), /R1<\/b><span>1.75<\/span><span>3.7 pp/)
  assert.equal(roundMisses(allMoves, scores, 'Round 2').gap, 0.21)
})

test('accuracy accumulates game win gaps by category across the selected player’s full game', () => {
  const allMoves = [0, 1, 2, 0, 1, 0].map((trick, index) => ({ trick, index }))
  const nav = { allMoves, moves: [allMoves[1]] }
  const scores = new Map([
    [0, { grade: 'Inaccuracy', gap: 0.03 }],
    [1, { grade: 'Top choice', gap: 0 }],
    [2, { grade: 'Forced', gap: 0 }],
    [3, { grade: 'Top choice', gap: 0 }],
    [4, { grade: 'Close', gap: 0.012 }],
    [5, { grade: 'Mistake', gap: 0.05 }],
    [6, { grade: 'Blunder', gap: 0.5 }],
  ])
  const html = accuracyHighlights(nav, scores, true)
  assert.match(html, /Bidding accuracy.*92.0%.*8.0 pp drop.*2.67 pp per decision · 3 scored/)
  assert.match(html, /Card play accuracy.*98.8%.*1.2 pp drop.*0.60 pp per decision · 2 scored/)
  scores.set(4, { grade: 'Top choice', gap: 0 })
  assert.match(accuracyHighlights(nav, scores), /Card play accuracy.*100.0%/)
})

test('accuracy distinguishes pending, forced-only and cumulative losses greater than 100 pp', () => {
  const nav = { allMoves: [0, 1, 0].map((trick, index) => ({ trick, index })) }
  const scores = new Map([[1, { grade: 'Forced', gap: 0 }]])
  const html = accuracyHighlights(nav, scores)
  assert.match(html, /Bidding accuracy.*—.*2 pending/)
  assert.match(html, /Card play accuracy.*—.*No choices/)
  scores.set(0, { grade: 'Blunder', gap: 0.8 })
  assert.match(accuracyHighlights(nav, scores), /Bidding accuracy.*20.0%.*1 pending/)
  scores.set(2, { grade: 'Blunder', gap: 0.6 })
  assert.match(accuracyHighlights(nav, scores), /Bidding accuracy.*<strong>−40.0%.*140.0 pp drop/)
})

test('map prioritizes points for dual optima and reserves blue for game win alone', () => {
  const allMoves = Array.from({ length: 6 }, (_, index) => ({
    index,
    trick: index,
    round: 'Round 1',
    move: { action: index },
    description: 'Move',
  }))
  const scores = new Map([
    [0, { grade: 'Top choice', points: 0, gap: 0 }],
    [1, { grade: 'Top choice', points: 1, gap: 0 }],
    [2, { grade: 'Close', points: 0, gap: 0.001 }],
    [3, { grade: 'Blunder', points: 2, gap: 0.15 }],
    [4, { grade: 'Forced' }],
  ])
  const html = decisionMap({ allMoves, current: allMoves[3] }, scores)
  assert.doesNotMatch(html, /map-cell both|class="both"/)
  assert.match(html, /map-cell points"[^>]*data-id="0"/)
  assert.match(html, /map-cell win"[^>]*data-id="1"/)
  assert.match(html, /map-cell points"[^>]*data-id="2"/)
  for (const key of ['win', 'points', 'drop', 'forced', 'pending'])
    assert.ok(html.includes('map-cell ' + key))
  assert.match(html, /--hue:0.*data-id="3".*aria-current="step"/)
  assert.match(html, /Bidding.*\n.*Card play/)
})

test('both ending demonstrations play the same cards legally and score the result', () => {
  for (const [plan, line] of Object.entries(endings)) {
    const hands = [
      [45, 25, 13],
      [22, 20, 17],
      [39, 30, 28],
      [19, 18, 15],
    ]
    let leader = 0
    for (const cards of line) {
      const trick = []
      for (const card of cards) {
        const seat = (leader + trick.length) % 4
        assert.ok(legal(hands[seat], trick).includes(card))
        hands[seat].splice(hands[seat].indexOf(card), 1)
        trick.push({ seat, card })
      }
      leader = winner(trick).seat
    }
    assert.match(endingLab(plan), plan === 'club' ? /= 6 points/ : /= 17 points/)
  }
})
