import { suit } from '../public/rules.js'

// For follow-suit play, every card in the chosen suit is a legal option.
// A rank on the current trick can still beat one card but lose to the other.
// Skip only cards from completed tricks (or independently established dead cards).
export function actionGroup(action, legalCards, removed = new Set()) {
  let low = action
  for (let c = action - 1; c >= 0 && suit(c) === suit(action); c--) {
    if (legalCards.has(c)) low = c
    else if (!removed.has(c)) break
  }
  return low
}

export function groupPicks(row) {
  if (row.bid) return row.picks
  const cards = new Set(row.approaches[0].map((r) => r.action))
  // Both benchmark datasets sample the first play of a round.
  return row.picks.map((c) => actionGroup(c, cards))
}

// Keep raw comparisons intact for reproducibility. Suppress differences within
// a run only in the separate sensitivity check. Do not merge equal replay scores.
export function connectedAudit(rows) {
  const result = {
    positions: rows.length,
    bids: 0,
    bidChanges: 0,
    cardChanges: 0,
    onlyConnected: 0,
    mixed: 0,
    distinctCardChanges: 0,
  }
  const pairs = [
    [0, 1],
    [0, 2],
    [1, 2],
  ].map(([a, b]) => ({
    a,
    b,
    rawCards: 0,
    connected: 0,
    differentReplayWins: 0,
    distinctCards: 0,
    bidChanges: 0,
  }))
  for (const row of rows) {
    const groups = groupPicks(row)
    const raw = new Set(row.picks).size
    const distinct = new Set(groups).size
    if (row.bid) {
      result.bids++
      if (raw > 1) result.bidChanges++
    } else if (raw > 1) {
      result.cardChanges++
      if (distinct === 1) result.onlyConnected++
      else result.distinctCardChanges++
      if (distinct > 1 && distinct < raw) result.mixed++
    }
    for (const p of pairs) {
      if (row.picks[p.a] === row.picks[p.b]) continue
      if (row.bid) {
        p.bidChanges++
        continue
      }
      p.rawCards++
      if (groups[p.a] !== groups[p.b]) {
        p.distinctCards++
        continue
      }
      p.connected++
      const wins = (i) => row.referenceRows.find((r) => r.action === row.picks[i]).wins
      if (wins(p.a) !== wins(p.b)) p.differentReplayWins++
    }
  }
  return { ...result, pairs }
}
