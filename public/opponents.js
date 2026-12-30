import ratios from './style-weights.js'
import { beats, legal, suit, winner } from './rules.js'

export function emptyProfile() {
  return { logOdds: 0, rounds: 0, exact: 0, miss: 0, voidPlays: 0, ruffs: 0, onTarget: 0, overtakes: 0 }
}

// Never inspect a player's unplayed cards, even to decide if a play was forced.
export function recordPlay(p, trick, card, need) {
  if (!trick.length) return
  if (need === 0) {
    p.onTarget++
    if (beats(card, winner(trick).card)) p.overtakes++
  }
  if (suit(card) !== suit(trick[0].card) && suit(trick[0].card) !== 3) {
    p.voidPlays++
    if (suit(card) === 3) p.ruffs++
  }
}
export function recordRound(p, call, won, count, size) {
  const row = ratios[count + '-' + size]
  if (row) p.logOdds += row[Math.min(call, 6) * 2 + Number(call === won)]
  p.rounds++
  p.exact += Number(call === won)
  p.miss += Math.sign(call - won)
}

export function style(p) {
  // Shrink noisy observations toward a common prior in short games.
  return {
    strong: p ? 0.05 + 0.9 / (1 + Math.exp(-0.8 * p.logOdds)) : 0.5,
    shift: p ? p.miss / (p.rounds + 6) : 0,
    ruff: p ? (p.ruffs + 3) / (p.voidPlays + 6) : 0.5,
    push: p ? (p.overtakes + 1) / (p.onTarget + 6) : 1 / 6,
  }
}

// Reconstruct each observed hand in reverse. Conditional on a proposed
// allocation, would the player have had a choice to win or duck?
export function playEvidence(view, levels, styles) {
  const history = [...view.played, ...view.trick]
  if (!history.length) return () => 1
  const count = levels.length,
    past = view.won.slice(),
    clues = []
  for (let end = history.length; end > 0 && clues.length < 6;) {
    const start = Math.floor((end - 1) / count) * count
    const pile = history.slice(start, end)
    if (pile.length === count) past[winner(pile).seat]--
    for (let i = pile.length - 1; i >= 1; i--) {
      const { seat, card } = pile[i]
      if (seat === view.me) continue
      const before = pile.slice(0, i),
        best = winner(before).card
      const need = view.calls[seat] - past[seat]
      const trumping = suit(card) !== suit(before[0].card) && suit(before[0].card) !== 3
      const profile = styles[seat]
      const chance = need === 0 ? profile.push : trumping ? 0.4 + 0.55 * profile.ruff : 0.78
      const later = history
        .slice(start + i + 1)
        .filter((p) => p.seat === seat)
        .map((p) => p.card)
      clues.push({ seat, card, before, best, later, prob: beats(card, best) ? chance : 1 - chance })
    }
    end = start
  }
  return (hands) => {
    let likelihood = 1
    for (const { seat, card, before, best, later, prob } of clues) {
      const options = legal([card, ...later, ...hands[seat]], before)
      if (options.some((c) => beats(c, best) !== beats(card, best))) likelihood *= prob
    }
    return Math.sqrt(likelihood)
  }
}

// Actual CPU settings are used only to run the table. A Mystery seat draws
// once when the game starts and keeps its public label for the whole game.
export const cpuProfiles = {
  Easy: 'Plays like Medium 65% of the time. Otherwise picks a random legal card. Bids vary by up to one.',
  Medium: 'Chooses a bid using learned exact-call and trick estimates, then plays toward its target.',
  Hard: 'Searches legal choices for the best chance to win the game.',
  Cautious: 'Bids a little lower when it is close, holds strong cards back, and sheds risky ones when it wants to lose tricks.',
  Bold: 'Bids a little higher when it is close, and plays strong cards early to take control.',
  Random: 'Chooses uniformly among legal calls and legal cards.',
  Mystery: 'Draws one hidden CPU profile at the start of each game.',
  God: '⚠ Live-analysis recommendations at up to 5,000 simulations per choice. A move can take 30 seconds.',
  Greedy: '⚠ Maximizes expected round points using the same deep analysis as God, even when it reduces the chance of winning. A move can take 30 seconds.',
}

export function resolveProfile(level, random) {
  if (level !== 'Mystery') return level
  // Slow God mode is opt-in; Mystery retains its original six possibilities.
  const choices = Object.keys(cpuProfiles).filter((p) => !['Mystery', 'God', 'Greedy'].includes(p))
  return choices[Math.floor(random() * choices.length)]
}

export function revealedCPU(player, finished) {
  return finished && player.level === 'Mystery' && player.strategy in cpuProfiles && player.strategy !== 'Mystery'
    ? { revealedProfile: player.strategy } : {}
}

export function callRecord(profile) {
  const { rounds, exact, miss } = profile
  return { under: (rounds - exact - miss) / 2, over: (rounds - exact + miss) / 2, exact, rounds }
}

export function playerTags(profile, timing) {
  if (!profile) return []
  const { under, over, exact, rounds } = callRecord(profile)
  const tags = []
  const add = (label, detail) => tags.push({ label, detail })
  if (rounds >= 3) {
    if (under - over >= 2 && under * 2 >= rounds)
      add('Undercalls', `Won more tricks than called in ${under} of ${rounds} rounds.`)
    if (over - under >= 2 && over * 2 >= rounds)
      add('Overcalls', `Won fewer tricks than called in ${over} of ${rounds} rounds.`)
    if (exact >= rounds * 0.75)
      add('Accurate caller', `Hit the exact call in ${exact} of ${rounds} rounds.`)
  }
  const { ruffs, voidPlays, onTarget, overtakes } = profile
  if (voidPlays >= 5) {
    if (ruffs >= 0.75 * voidPlays)
      add('Trumps often', `Played a spade on ${ruffs} of ${voidPlays} off-suit opportunities.`)
    if (ruffs <= 0.2 * voidPlays)
      add('Rarely trumps', `Played a spade on ${ruffs} of ${voidPlays} off-suit opportunities.`)
  }
  if (onTarget >= 5 && overtakes === 0)
    add('Stays low', `Never overtook the winning card in ${onTarget} replies while on target.`)
  if (onTarget >= 5 && overtakes >= onTarget / 2)
    add('Overtakes', `Took the lead on ${overtakes} of ${onTarget} replies while on target.`)
  return tags.concat(timing?.tags ?? [])
}
