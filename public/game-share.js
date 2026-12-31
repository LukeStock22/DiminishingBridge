import { ordinal } from './daily-share.js'
import { orderOf, roundOrders, twoWay } from './rules.js'
import { standings } from './standings.js'
import { teamShareText } from './team.js'

// One square per round in the same colors as the site. Other people's names are left out.
export function gameShareText({ players, scores, results, seat, view }, url) {
  if (view?.team) return teamShareText({ players, scores, results, view }, url)
  const order = orderOf(view?.sizes)
  // A game that goes both ways turns around on a new line.
  const turn = twoWay(order) ? (view.sizes.length + 1) / 2 : 0
  const final = standings(players, scores, results.at(-1))
  const own = final.find((row) => row.seat === seat)
  const place = 1 + final.filter((row) => row.score > own.score).length
  let exact = 0, rounds = 0
  const squares = results.flatMap((result, round) => {
    const i = result.active.indexOf(seat)
    if (i < 0) return []
    const miss = Math.abs(result.won[i] - result.calls[i])
    rounds++
    if (!miss) exact++
    return [(miss ? (miss === 1 ? '🟨' : '🟥') : '🟩') + (round + 1 === turn ? '\n' : '')]
  })
  const rivals = players.filter((_, i) => i !== seat)
  const cpus = rivals.filter((p) => p.level).length
  const against = cpus === rivals.length ? `${cpus} ${cpus === 1 ? 'CPU' : 'CPUs'}` : `${rivals.length} ${rivals.length === 1 ? 'player' : 'players'}`
  return `Diminishing Bridge\n${ordinal(place)} of ${players.length} against ${against} · ${own.score} points${order === 'down' ? '' : '\n' + roundOrders[order] + ' rounds'}${view?.secret ? '\nHidden trump' : ''}\nExact calls: ${exact} of ${rounds}\n${squares.join('')}\n${url}`
}
