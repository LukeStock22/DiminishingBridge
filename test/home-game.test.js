import test from 'node:test'
import assert from 'node:assert/strict'
import recorded from '../public/home-game.js'
import { legal, points, winner } from '../public/rules.js'

test('The home page replays a legal game whose scores and shares add up', () => {
  let scores = recorded.rounds[0].scores
  for (const round of recorded.rounds) {
    assert.deepEqual(round.scores, scores)
    assert.equal(new Set(round.hands.flat()).size, round.size * 4)
    assert.equal(round.calls[round.lead], Math.max(...round.calls))
    const hands = round.hands.map((hand) => [...hand])
    const won = [0, 0, 0, 0]
    let turn = round.lead
    for (let i = 0; i < round.plays.length; i += 4) {
      const trick = []
      for (const play of round.plays.slice(i, i + 4)) {
        const options = legal(hands[turn], trick)
        assert(options.includes(play.card))
        if (play.steps) {
          assert.equal(turn, 0)
          for (const rows of play.steps) assert.deepEqual(rows.map((r) => r[0]), [...options].sort((a, b) => a - b))
        }
        hands[turn].splice(hands[turn].indexOf(play.card), 1)
        trick.push({ seat: turn, card: play.card })
        turn = (turn + 1) % 4
      }
      turn = winner(trick).seat
      won[turn]++
    }
    assert.deepEqual(round.earned, won.map((n, i) => points(round.calls[i], n)))
    scores = scores.map((score, i) => score + round.earned[i])
    for (const { share } of [round.bid, ...round.plays].filter((x) => x.share))
      assert(Math.abs(share.reduce((a, b) => a + b) - 1) < 0.003)
  }
  assert.deepEqual(recorded.final, scores)
})
