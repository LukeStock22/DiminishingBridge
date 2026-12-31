import { trickTiming } from './public/timing.js'
import { emptyProfile, recordPlay, recordRound } from './public/opponents.js'
import { randomInt } from 'node:crypto'
import { deal, leader, legal, points, roundSizes, suit, winner } from './public/rules.js'

const random = () => randomInt(2 ** 32) / 2 ** 32

// What a player without live analysis receives. Only the latest completed trick is kept,
// so earlier cards never reach that browser. hidden counts the tricks left out.
export function hidePast(view) {
  const done = view.played.length / view.active.length
  const kept = view.phase === 'trick' ? 0 : Math.min(1, done)
  return { ...view, hidden: done - kept, played: view.played.slice((done - kept) * view.active.length) }
}

export class Game {
  static restore(state, rng = random) {
    if (!state || typeof state !== 'object' || !Array.isArray(state.active) ||
        !Array.isArray(state.hands) || !Array.isArray(state.history) ||
        !Array.isArray(state.results) || !Array.isArray(state.scores) ||
        !['call', 'play', 'trick', 'round', 'over'].includes(state.phase))
      throw Error('Invalid saved game.')
    const game = Object.create(Game.prototype)
    Object.assign(game, state, { random: rng })
    // Games saved before round orders always counted down.
    game.sizes ??= roundSizes('down', game.scores.length)
    return game
  }

  constructor(count, rng = random, order = 'down', secret = false, team = false) {
    this.random = rng
    if (!Number.isInteger(count) || count < 2 || count > 10) throw Error('Choose 2–10 players.')
    this.active = Array.from({ length: count }, (_, i) => i)
    this.sizes = roundSizes(order, count)
    if (!this.sizes) throw Error('Choose a round order.')
    this.rounds = this.sizes.length
    this.scores = Array(count).fill(0)
    this.profiles = this.active.map(emptyProfile)
    this.results = []
    this.history = []
    // Hidden trump: every round draws its trump suit at random, and nobody is told which.
    if (secret) this.secret = true
    // Collaborative: bids go around the table in the open and add up to the tricks, and
    // the whole table scores one point if everyone makes theirs.
    if (team) this.team = true
    this.phase = 'round'
    this.nextRound()
  }

  nextRound() {
    if (this.phase !== 'round') throw Error('Round still in progress.')
    if (this.finalists) this.active = this.finalists
    this.count = this.active.length
    this.size = this.sizes[this.results.length] ?? 1
    this.hands = deal(this.count, this.size, this.random)
    this.calls = Array(this.count).fill(null)
    this.won = Array(this.count).fill(0)
    this.turn = null
    this.trick = []
    this.played = []
    this.assisted = Array(this.count).fill(false)
    this.phase = 'call'
    if (this.team) this.turn = Math.floor(this.random() * this.count)
    if (this.secret) {
      this.trump = Math.floor(this.random() * 4)
      this.found = false
      this.glow = null
    }
  }

  // Records that a player had live analysis at some point in this round. It is never undone,
  // so switching analysis off later cannot make the round look unassisted.
  assist(player) {
    const seat = this.active.indexOf(player)
    if (this.assisted && seat >= 0 && ['call', 'play', 'trick'].includes(this.phase))
      this.assisted[seat] = true
  }

  // Tricks nobody has bid for yet in this round.
  unclaimed() {
    return this.size - this.calls.reduce((total, call) => total + (call ?? 0), 0)
  }

  // The only game data a client or bot receives before the game ends.
  view(me, open = false) {
    return {
      me,
      active: this.active,
      round: this.results.length + (['round', 'over'].includes(this.phase) ? 0 : 1),
      ...(open ? { known: this.hands.map((h) => [...h]) } : {}),
      phase: this.phase,
      rounds: this.rounds,
      sizes: this.sizes,
      size: this.size,
      turn: this.turn,
      profiles: this.active.map((i) => ({ ...this.profiles[i] })),
      scores: this.active.map((i) => this.scores[i]),
      won: [...this.won],
      hand: [...(this.hands[me] || [])],
      called: this.calls.map((c) => c !== null),
      calls: this.calls.map((c, i) => (this.team || this.phase !== 'call' || i === me ? c : null)),
      trick: [...this.trick],
      played: [...this.played],
      // The suit itself stays here until a trump beats another suit, which everyone sees.
      ...(this.secret ? { secret: true, trump: this.found ? this.trump : null, glow: this.glow } : {}),
      ...(this.team ? { team: true } : {}),
    }
  }

  call(me, value) {
    if (
      this.phase !== 'call' ||
      this.calls[me] !== null ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > (this.team ? this.unclaimed() : this.size)
    )
      throw Error('Invalid call.')
    if (this.team && me !== this.turn) throw Error('Wait for your turn to bid.')
    this.history.push({ before: this.view(me, true), action: value })
    this.calls[me] = value
    if (this.team) {
      // The last player takes whatever is left. Once nothing is left, everyone else bids zero.
      while (this.calls.includes(null)) {
        this.turn = (this.turn + 1) % this.count
        const left = this.unclaimed()
        if (left && this.calls.filter((c) => c === null).length > 1) break
        this.history.push({ before: this.view(this.turn, true), action: left, given: true })
        this.calls[this.turn] = left
      }
    }
    if (this.calls.every((c) => c !== null)) {
      this.turn = leader(this.calls, this.random)
      this.phase = 'play'
    }
  }

  play(me, card) {
    if (this.phase !== 'play' || me !== this.turn) throw Error('Wait for your turn.')
    const hand = this.hands[me]
    if (!legal(hand, this.trick).includes(card)) throw Error('Choose a legal card and follow suit.')
    this.history.push({ before: this.view(me, true), action: card })
    // These habits are about spades, and would give a hidden suit away.
    if (!this.secret) recordPlay(this.profiles[this.active[me]], this.trick, card, this.calls[me] - this.won[me])
    hand.splice(hand.indexOf(card), 1)
    this.trick.push({ seat: me, card })
    if (this.trick.length === this.count) {
      const best = winner(this.trick, this.trump)
      this.turn = best.seat
      // Only a trump that beats another suit gives itself away. One that was led could win anyway.
      if (this.secret && suit(best.card) === this.trump && suit(this.trick[0].card) !== this.trump) {
        this.glow = this.found ? 'again' : 'first'
        this.found = true
      }
      this.won[this.turn]++
      this.phase = 'trick'
    } else {
      this.turn = (me + 1) % this.count
    }
  }

  collect() {
    if (this.phase !== 'trick') throw Error('Trick still in progress.')
    this.played.push(...this.trick)
    this.trick = []
    if (this.secret) this.glow = null
    // The bids add up to the tricks, so one player over means another must fall short.
    const lost = this.team && this.won.some((w, i) => w > this.calls[i])
    if (this.hands[0].length && !lost) {
      this.phase = 'play'
      return
    }
    const earned = this.won.map((w, i) => (this.team ? Number(!lost) : points(this.calls[i], w)))
    // A lost round stops early, so its counts say little about how anyone plays.
    if (!this.team) this.active.forEach((seat, i) =>
      recordRound(this.profiles[seat], this.calls[i], this.won[i], this.count, this.size),
    )
    const timing = this.secret || this.team ? null : trickTiming(this.played, this.count)
    this.results.push({ active: this.active, calls: this.calls, won: this.won, earned, timing, assisted: this.assisted, ...(this.secret ? { trump: this.trump } : {}) })
    earned.forEach((value, i) => {
      this.scores[this.active[i]] += value
    })
    this.phase = 'round'
    if (this.team) {
      if (this.results.length >= this.rounds) this.phase = 'over'
    } else if (this.results.length >= this.rounds) {
      const high = Math.max(...this.scores)
      this.finalists = this.active.filter((i) => this.scores[i] === high)
      if (this.finalists.length === 1) this.phase = 'over'
    }
    this.turn = null
  }
}
