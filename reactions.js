// Extra animations. Decides which plays earn a full-screen reaction, and keeps them rare
// enough to stay funny: one per trick, and one mistake and one busted bid per round.
export const reactionKinds = ['blunder', 'great', 'mistake', 'bust']
// Only these come from a player's own browser. The rest are worked out here.
export const judgedKinds = ['blunder', 'great', 'mistake']
// Collaborative card play has its own, about the whole table.
const teamKinds = ['dodge', 'final']

export class Referee {
  constructor() {
    this.round = 0
  }

  // A round starts with nothing shown. Trick 0 is the bidding.
  start(round) {
    if (this.round === round) return
    this.round = round
    this.shown = new Set()
    this.tricks = new Set()
    this.judged = new Set()
    this.held = []
  }

  // `move` counts one seat's choices this round: 0 is the bid, 1 the first card.
  offer({ seat, move, kind }) {
    const key = seat + '-' + move
    if (![...reactionKinds, ...teamKinds].includes(kind) || this.judged.has(key)) return null
    if (kind !== 'bust') this.judged.add(key)
    if (this.tricks.has(move) || (['mistake', 'bust', ...teamKinds].includes(kind) && this.shown.has(kind))) return null
    this.tricks.add(move)
    this.shown.add(kind)
    return { seat, kind }
  }

  // Bids stay secret until they are all revealed, so their reactions wait and the strongest one wins.
  hold(entry) {
    if (reactionKinds.includes(entry.kind)) this.held.push(entry)
  }
  release() {
    const order = (entry) => reactionKinds.indexOf(entry.kind)
    const [best] = this.held.sort((a, b) => order(a) - order(b))
    this.held = []
    return best ? this.offer(best) : null
  }
}

// A seat whose bid became impossible with the trick just finished. The last trick is left to
// the results, where every missed bid shows anyway.
export function bustedSeat({ calls, won, size, turn }, counts = () => true) {
  const left = size - won.reduce((a, b) => a + b, 0)
  if (left < 1) return -1
  const out = (seat, tricks, remaining) => tricks > calls[seat] || calls[seat] - tricks > remaining
  const order = [turn, ...won.keys()].filter((seat, i, all) => all.indexOf(seat) === i)
  return order.find((seat) => counts(seat) && out(seat, won[seat], left) && !out(seat, won[seat] - Number(seat === turn), left + 1)) ?? -1
}

// Collaborative: someone who already has their tricks was winning with a high card of the suit led,
// until a teammate took the trick. Everyone saw it, so it gives nothing away.
export function dodgeSeat({ calls, won, trick, turn }) {
  let best = trick[0]
  const led = [best]
  for (const play of trick.slice(1)) {
    if (Math.floor(play.card / 13) !== Math.floor(best.card / 13) || play.card < best.card) continue
    best = play
    led.push(play)
  }
  return led.find(({ seat, card }) => seat !== turn && calls[seat] > 0 && won[seat] === calls[seat] && card % 13 >= 9)?.seat ?? -1
}

// How many choices a seat has made this round.
export const movesMade = (game, seat) =>
  Number(game.calls[seat] !== null) + [...game.played, ...game.trick].filter((play) => play.seat === seat).length
