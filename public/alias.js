import { suit } from './rules.js'

// Hidden trump games. The models only know spades as trump, so whichever suit is trump trades places
// with spades on the way in, and back on the way out. Normal games have no `trump` and pass through.
export const tradeSuit = (s, trump = 3) => (s === trump ? 3 : s === 3 ? trump : s)
export const trade = (card, trump = 3) => card + 13 * (tradeSuit(suit(card), trump) - suit(card))

export function asSpades(view, trump = view.trump) {
  if (trump === undefined) return view
  const cards = (list) => list.map((card) => trade(card, trump))
  const plays = (list) => list.map((play) => ({ ...play, card: trade(play.card, trump) }))
  const { secret, trump: _, glow, ...rest } = view
  return { ...rest, hand: cards(view.hand), trick: plays(view.trick), played: plays(view.played),
    ...(view.known ? { known: view.known.map(cards) } : {}) }
}
// Bids stay as they are. Cards change suits.
export const tradeAction = (action, { phase, trump }) => (phase === 'play' && Number.isInteger(action) ? trade(action, trump) : action)
export const aliasMove = ({ before, action, ...rest }) => ({ ...rest, before: asSpades(before), action: tradeAction(action, before) })

// A grade of one move, back in the suits that were really played.
export function realGrade(grade, before) {
  if (before.trump === undefined) return grade
  const back = (x) => ({ ...x, action: tradeAction(x.action, before) })
  return { ...grade, best: tradeAction(grade.best, before),
    ...(grade.choices ? { choices: grade.choices.map(back) } : {}),
    ...(grade.why ? { why: { played: back(grade.why.played), best: back(grade.why.best) } } : {}) }
}
// The analysis panel's numbers, back in the suits that were really played.
export function realPrediction(data, view) {
  const { trump } = view
  if (trump === undefined || !data.rows) return data
  const act = (action) => tradeAction(action, view)
  const gap = (pair) => pair && { ...pair, first: act(pair.first), second: act(pair.second) }
  return { ...data,
    rows: data.rows.map((row) => ({ ...row, action: act(row.action),
      cards: row.cards?.map((c) => ({ ...c, card: trade(c.card, trump) })) ?? row.cards,
      ending: row.ending && { ...row.ending, line: row.ending.line?.map((card) => trade(card, trump)) } })),
    winGap: gap(data.winGap), scoreGap: gap(data.scoreGap), playedGap: gap(data.playedGap),
    coverage: data.coverage?.map((c) => ({ ...c, suit: tradeSuit(c.suit, trump) })) ?? data.coverage,
    unseen: data.unseen?.map((c) => ({ ...c, card: trade(c.card, trump) })) }
}
