import { Game } from '../game.js'
import { botMove, seeded, hardDecision } from '../public/model.js'
import { learnedCall } from '../public/bidding.js'
import { neuralPlay } from '../public/card-policy.js'
import policy from '../public/play-weights.js'
import { observations } from '../public/strategy.js'

// The callback receives public observations at round start and post-round
// scores. It never sees the policy assignment or any sealed rival calls.
export function playGame(id, boundary, decision, balanced = false, afterGame, seatCount) {
  const third = balanced === 'v3'
  const expanded = third || balanced === 'expanded' || balanced === 'search'
  const count = seatCount ?? (expanded ? 2 + (id % 9) : 3 + (id % 4))
  const search = seeded(Math.imul(id, 795341) + 191)
  let futures = []
  const rng = seeded(Math.imul(id, 159733) + 89591939)
  const assignment = seeded(Math.imul(id, 338981) + 39384731)
  const game = new Game(count, rng)
  const roster = game.active.map(() => {
    if (balanced === true) return 'Medium'
    const strategies = ['Learned', 'Medium', 'Easy']
    if (balanced === 'behavior') strategies.push('Bold', 'Cautious', 'Random')
    if (expanded) {
      const group = Math.floor(id / 9) % 8
      if (group < 3 && balanced !== 'search') return strategies[group]
      if (group === 3) strategies.push('Bold', 'Cautious', 'Random')
    }
    if (balanced === 'diverse') {
      const block = Math.floor(id / 4) % 8
      if (block < 3) return strategies[block]
      if (block === 3) return 'Medium'
      if (block === 4) strategies.push('Bold', 'Cautious', 'Random')
    }
    return strategies[Math.floor(assignment() * strategies.length)]
  })
  if (balanced === 'search' || (expanded && Math.floor(id / 9) % (third ? 8 : 32) === 7))
    roster[Math.floor(assignment() * count)] = 'Search'
  let profiles
  while (game.phase !== 'over') {
    if (game.phase === 'trick') {
      game.collect()
      if (game.phase === 'round' && game.size > 1) boundary?.([...game.scores], profiles, game.size - 1)
      continue
    }
    if (game.phase === 'round') {
      futures = []
      game.nextRound()
      continue
    }
    const call = game.phase === 'call'
    const seat = call ? game.calls.indexOf(null) : game.turn
    const view = game.view(seat)
    if (call && !seat) profiles = view.profiles
    const levels = game.active.map((i) => roster[i])
    const action =
      levels[seat] === 'Search'
        ? hardDecision(
            view,
            levels.map(() => null),
            search,
            third ? 32 : 16,
            futures,
          )
        : levels[seat] !== 'Learned'
          ? botMove(view, levels, rng)
          : call
            ? learnedCall(view.hand, levels.length)
            : neuralPlay(
                view.hand,
                view.trick,
                {
                  seat,
                  calls: view.calls,
                  won: view.won,
                  info: observations(levels.length, [...view.played, ...view.trick]),
                },
                policy,
              )
    if (seat === 0 && game.size > 1) decision?.(view, action)
    if (call) game.call(seat, action)
    else game.play(seat, action)
  }
  afterGame?.(game.history)
  return game.finalists[0]
}
