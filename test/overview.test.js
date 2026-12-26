import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../game.js'
import { gameOdds, oddsMoments, oddsOrder } from '../public/game-odds.js'
import { botMove, seeded } from '../public/model.js'
import { scores } from '../public/game-analysis.js'
import { chanceAt, lineStyle, mistakes } from '../public/overview.js'
import { playerMoves, reviewTabs } from '../public/review-navigation.js'
import { reviewer } from '../public/review.js'
import { accuracy, accuracyText } from '../public/decision-map.js'

function finished(count, seed) {
  const rng = seeded(seed)
  const game = new Game(count, rng)
  const levels = game.active.map(() => 'Medium')
  while (game.phase !== 'over') {
    if (game.phase === 'call') game.calls.forEach((_, i) => game.call(i, botMove(game.view(i), levels, rng)))
    else if (game.phase === 'play') game.play(game.turn, botMove(game.view(game.turn), levels, rng))
    else if (game.phase === 'trick') game.collect()
    else game.nextRound()
  }
  return game
}

test('every moment of a finished game gives the table chances that add up to one', () => {
  const { history, results, scores: final } = finished(8, 5)
  const moments = oddsMoments(history, results)
  assert.deepEqual([...oddsOrder(moments)].sort((a, b) => a - b), moments.map((_, i) => i))
  assert.equal(moments.at(-1).x, results.length)
  for (let i = 1; i < moments.length; i++) assert.ok(moments[i].x > moments[i - 1].x)
  const odds = moments.map(gameOdds(history, results, 32))
  for (const row of odds) {
    assert.equal(row.length, 8)
    assert.ok(Math.abs(row.reduce((a, b) => a + b) - 1) < 1e-9)
  }
  assert.equal(odds.at(-1)[final.indexOf(Math.max(...final))], 1)
})

test('playoffs keep original seats and leave eliminated players at zero', () => {
  let game
  for (let seed = 1; !game || game.results.length === game.rounds; seed++) game = finished(9, seed)
  const { history, results, scores: final, rounds } = game
  const moments = oddsMoments(history, results)
  const evaluate = gameOdds(history, results, 16)
  const tied = evaluate(moments.find((m) => m.round === rounds - 1 && m.trick === m.size))
  const { active } = results[rounds]
  tied.forEach((p, seat) => assert.equal(p, active.includes(seat) ? 1 / active.length : 0))
  assert.equal(evaluate(moments.at(-1))[final.indexOf(Math.max(...final))], 1)
})

test('long two-player rounds stay a manageable number of moments', () => {
  const { history, results } = finished(2, 3)
  const moments = oddsMoments(history, results)
  assert.ok(moments.length < 300)
  assert.equal(moments.filter((m) => m.trick === m.size).length, results.length)
})

test('only mistakes and blunders are marked, at the step where the choice was finished', () => {
  const { history, results } = finished(4, 9)
  const players = [0, 1, 2, 3].map((seat) => playerMoves(history, seat))
  const [bid, card, close] = players[2]
  scores.clear()
  scores.set(bid.index, { grade: 'Mistake', gap: 0.05 })
  scores.set(card.index, { grade: 'Blunder', gap: 0.2 })
  scores.set(close.index, { grade: 'Inaccuracy', gap: 0.02 })
  assert.deepEqual(mistakes(players, results).map(({ index, seat, x }) => ({ index, seat, x })), [
    { index: bid.index, seat: 2, x: 1 / 14 },
    { index: card.index, seat: 2, x: 2 / 14 },
  ])
  scores.clear()
})

test('chances between finished moments follow the drawn line', () => {
  const line = [{ x: 0, y: 0.2 }, { x: 1, y: 0.6 }]
  assert.equal(chanceAt(line, 0), 0.2)
  assert.ok(Math.abs(chanceAt(line, 0.5) - 0.4) < 1e-12)
  assert.equal(chanceAt(line, 3), 0.6)
})

test('every rival line looks different and you are always gold', () => {
  for (const own of [0, 4, 9]) {
    const styles = Array.from({ length: 10 }, (_, seat) => lineStyle(seat, own))
    assert.equal(styles[own].color, '#f3cb84')
    assert.equal(new Set(styles.map((s) => s.color + s.dash)).size, 10)
  }
})

test('grades do not depend on the order moves are analyzed', () => {
  const { history } = finished(10, 2)
  const sample = history.slice(-30).map(({ before, action }) => ({ before, action }))
  const forward = reviewer(), backward = reviewer()
  const a = sample.map(forward)
  const b = [...sample].reverse().map(backward).reverse()
  assert.deepEqual(a, b)
})

test('accuracy adds up win chance given up and ignores forced cards', () => {
  const moves = [{ index: 0, trick: 0 }, { index: 1, trick: 1 }, { index: 2, trick: 2 }]
  const graded = new Map([[0, { grade: 'Mistake', gap: 0.25 }], [1, { grade: 'Forced', gap: 0 }]])
  const { bids, plays } = accuracy(moves, graded)
  assert.equal(accuracyText(bids), '75.0%')
  assert.equal(plays.pending, 1)
  assert.equal(accuracyText(plays), '—')
})

test('review tabs lead with Overall, then you, and escape names', () => {
  const data = { seat: 1, players: [{ name: '<b>' }, { name: 'Me' }, { name: 'Rex' }] }
  const html = reviewTabs(data, undefined, { avatar: () => '', escape: (s) => s.replaceAll('<', '&lt;') })
  assert.deepEqual([...html.matchAll(/<span>(.*?)<\/span>/g)].map((m) => m[1]), ['Overall', 'You', '&lt;b>', 'Rex', 'Exit review'])
  assert.match(html, /data-do="overall" aria-current="page"/)
  assert.match(reviewTabs(data, 1, { avatar: () => '', escape: String }), /data-id="1" class="own" aria-current="page"/)
})
