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
