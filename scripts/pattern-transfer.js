import { Game } from '../game.js'
import { beats, legal, winner } from '../public/rules.js'
import { seeded, estimateCall } from '../public/model.js'
import { scoreReply } from './patterns.js'

// A separate synthetic population where each player has continuous, independent
// propensities below, at and above target. These rates only generate the labels.
export function transfer(state, n, seed) {
  const rng = seeded(seed)
  const g = new Game(n, rng)
  const rates = g.active.map(() => [rng(), rng(), rng()])
  const size = 2 + Math.floor(rng() * (g.rounds - 1))
  const trick = Math.floor(rng() * (size - 1)),
    reply = 1 + Math.floor(rng() * (n - 1))
  function next() {
    const seat = g.turn,
      options = legal(g.hands[seat], g.trick)
    const pick = (cards) => cards[Math.floor(rng() * cards.length)]
    if (!g.trick.length) return pick(options)
    const high = winner(g.trick).card
    const takes = rng() < rates[seat][1 + Math.sign(g.calls[seat] - g.won[seat])]
    const matching = options.filter((c) => beats(c, high) === takes)
    return pick(matching.length ? matching : options)
  }
  while (true) {
    if (g.phase === 'round') g.nextRound()
    else if (g.phase === 'trick') g.collect()
    else if (g.phase === 'call') {
      const seat = g.calls.indexOf(null)
      g.call(seat, estimateCall(g.hands[seat], n))
    } else if (g.size === size && g.played.length === trick * n && g.trick.length === reply)
      return scoreReply(state, g, seed, 0, next)
    else g.play(g.turn, next())
  }
}
