import { deal } from './rules.js'
import { seeded } from './strategy.js'

export const handCount = 7
export const handTime = 15000
export const trials = 4096

// The same UTC day gives everybody the same hands, independent of wall
// clock, seat, past play and simulation duration.
export const defaults = { rounds: handCount, minPlayers: 3, maxPlayers: 8, minCards: 1, maxCards: 17 }
export function dailyHands(day, settings = defaults) {
  const { rounds, minPlayers, maxPlayers, minCards, maxCards } = settings
  const counts = [3, 3, 4, 4, 5, 5, 6, 6, 7, 8].filter(
    (n) => n >= minPlayers && n <= maxPlayers && n * minCards <= 52,
  )
  if (
    ![rounds, minPlayers, maxPlayers, minCards, maxCards].every(Number.isInteger) ||
    minPlayers < 3 ||
    maxPlayers > 8 ||
    rounds < 1 ||
    rounds > 30 ||
    minCards < 1 ||
    maxCards > 17 ||
    minCards > maxCards ||
    !counts.length
  )
    throw Error('Choose a range that fits a 52-card deck.')
  const dayNumber = Date.parse(day + 'T00:00:00Z') / 86400000
  const random = seeded(Math.imul(dayNumber, 17315833))
  return Array.from({ length: rounds }, () => {
    const count = counts[Math.floor(random() * counts.length)]
    const size =
      minCards + Math.floor(random() * (Math.min(maxCards, Math.floor(52 / count)) - minCards + 1))
    const hand = deal(count, size, random)[0].sort((a, b) => b - a)
    return { count, size, hand, seed: Math.floor(random() * 2 ** 32) }
  })
}

export function scoreBid(rates, bid) {
  const best = Math.max(...rates)
  const optimal = rates.flatMap((p, i) => (p === best ? [i] : []))
  const chance = bid === null ? null : rates[bid]
  return { best, optimal, chance, score: chance === null ? 0 : 100 * (1 - (best - chance)) }
}

export function lockBid(game, hands, bid, now) {
  const hand = hands[game.bids.length]
  if (
    !hand ||
    !game.deadline ||
    (now < game.deadline && (!Number.isInteger(bid) || bid < 0 || bid > hand.size))
  )
    return false
  game.bids.push(now < game.deadline ? bid : null)
  game.deadline = 0
  return true
}
