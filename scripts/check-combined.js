// Equal-budget paired games. Only seat zero changes its search. Both searches
// have independent future and current-deal streams so samples stay matched.
import { Game } from '../game.js'
import { botMove, seeded } from '../public/model.js'
import { legal } from '../public/rules.js'
import { forecast, rank } from './value-search.js'

const n = Number(process.argv[2] || 100),
  budget = Number(process.argv[3] || 24)
const seed = Number(process.argv[4] || 4725731)
const mode = process.argv.includes('--value-only') ? 'value' : 'blend'
function play(i, experiment) {
  const game = new Game(4, seeded(seed + Math.imul(i, 720319)))
  const bots = seeded(seed + Math.imul(i, 195387) + 1)
  let pool = []
  while (game.phase !== 'over') {
    if (game.phase === 'trick') {
      game.collect()
      continue
    }
    if (game.phase === 'round') {
      game.nextRound()
      pool = []
      continue
    }
    const call = game.phase === 'call'
    const seat = call ? game.calls.indexOf(null) : game.turn
    const view = game.view(seat)
    let action
    if (view.active[seat] !== 0)
      action = botMove(
        view,
        game.active.map(() => 'Medium'),
        bots,
      )
    else if (!call && legal(view.hand, view.trick).length === 1) action = legal(view.hand, view.trick)[0]
    else {
      const rows = forecast(
        view,
        budget,
        seed + Math.imul(i, 927731) + game.history.length,
        experiment && mode === 'blend',
        undefined,
        pool,
      )
      action = experiment ? rank(rows, seat, mode) : rows[0].action
    }
    if (call) game.call(seat, action)
    else game.play(seat, action)
  }
  return Number(game.finalists[0] === 0)
}
let base = 0,
  candidate = 0,
  changed = 0
for (let i = 0; i < n; i++) {
  const a = play(i, false),
    b = play(i, true)
  base += a
  candidate += b
  changed += Number(a !== b)
  const completed = i + 1,
    delta = (candidate - base) / completed
  if (completed % 5 === 0 || completed === n)
    console.log(
      JSON.stringify({
        completed,
        mode,
        budget,
        seed,
        base,
        candidate,
        changed,
        delta,
        margin: 1.96 * Math.sqrt((changed / completed - delta ** 2) / (completed - 1)),
      }),
    )
}
