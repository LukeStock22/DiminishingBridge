// A paired comparison isolates the learned bidding policy. All four seats use
// the same card policy so a change in play strength cannot explain a win.
import { learnedCall } from '../public/bidding.js'
import { estimateCall, finish, seeded } from '../public/strategy.js'
import { deal, leader, points } from '../public/rules.js'

import prior from './baseline.js'
import live from '../public/weights.js'
const challenge = process.argv.includes('--candidate')
const previous = process.argv.includes('--previous')
const model = challenge ? (await import('./candidate.js')).default : live
const rng = seeded(challenge || previous ? 891951 : 89127)
const priorCall =
  challenge || previous ? (h, n) => learnedCall(h, n, previous ? prior : live) : estimateCall
const games = Number(process.argv[2] ?? 10000)
const levels = Array(4).fill('Medium')
let changed = 0,
  baseWins = 0,
  learnedWins = 0,
  gapSq = 0
for (let g = 0; g < games; g++) {
  const rounds = Array.from({ length: 13 }, (_, i) => ({
    hands: deal(4, 13 - i, rng),
    seed: Math.floor(rng() * 2 ** 32),
  }))
  const playoff = Array.from({ length: 3 }, (_, i) => ({
    hands: deal(i + 2, 1, rng),
    seed: Math.floor(rng() * 2 ** 32),
  }))
  function play(bid) {
    const score = [0, 0, 0, 0]
    let seats = [0, 1, 2, 3]
    let i = 0
    while (seats.length > 1) {
      const { hands, seed } = i < 13 ? rounds[i++] : playoff[seats.length - 2]
      const random = seeded(seed)
      const calls = hands.map((h, j) =>
        seats[j] === 0 ? bid(h, hands.length) : estimateCall(h, hands.length),
      )
      const won = finish(
        hands.map((h) => [...h]),
        calls,
        seats.map(() => 0),
        leader(calls, random),
        [],
        random,
        levels,
      )
      seats.forEach((seat, j) => (score[seat] += points(calls[j], won[j])))
      if (i === 13) {
        const high = Math.max(...score)
        seats = seats.filter((seat) => score[seat] === high)
      }
    }
    return Number(seats[0] === 0)
  }
  const a = play(priorCall),
    b = play((h, n) => learnedCall(h, n, model))
  baseWins += a
  learnedWins += b
  changed += a !== b
  gapSq += (b - a) ** 2
}
const gain = (learnedWins - baseWins) / games
const margin = 1.96 * Math.sqrt((gapSq / games - gain * gain) / (games - 1))
console.log({ games, baseWins, learnedWins, changed, gain, margin })
