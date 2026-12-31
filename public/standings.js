// Final scores use original player seats, even when a playoff has fewer players.
export function standings(players, scores, latest) {
  return players.map((player, seat) => {
    const roundSeat = latest.active.indexOf(seat)
    return {
      player,
      seat,
      score: scores[seat],
      roundSeat,
      call: roundSeat < 0 ? null : latest.calls[roundSeat],
      won: roundSeat < 0 ? null : latest.won[roundSeat],
      earned: roundSeat < 0 ? null : latest.earned[roundSeat],
    }
  }).sort((a, b) => b.score - a.score || a.seat - b.seat)
}

// Places are shared on a tie, so nobody appears to move because of their seat.
const places = (scores) => scores.map((score) => 1 + scores.filter((other) => other > score).length)

// Each seat's place now, and how many places it climbed (negative for dropped) in the
// latest round. There is nothing to compare with after the first round.
export function movement(scores, results) {
  const latest = results.at(-1)
  const now = places(scores)
  const before = places(scores.map((score, seat) => score - (latest.earned[latest.active.indexOf(seat)] ?? 0)))
  return now.map((place, seat) => ({ place, moved: results.length > 1 ? before[seat] - place : null }))
}

// Points to show while a round is in progress: one for each trick won so far. The 10 for an
// exact call arrives with the round's results, which already include the tricks.
export const liveScores = ({ phase, scores, won, team }) =>
  !team && ['play', 'trick'].includes(phase) ? scores.map((score, i) => score + won[i]) : scores
