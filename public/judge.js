import { legal } from './rules.js'

// At a table with extra animations, this browser grades its own player's bids and cards and tells
// the server only the verdict. The hand itself is never sent.
let worker, id = 0
const waiting = new Map()

// The choice this player just made, if the new table state shows one.
export function ownChoice(before, next) {
  if (!before || before.me < 0 || before.me !== next?.me || before.round !== next.round) return null
  const { me } = before
  const { past, hidden, known, ...view } = before
  const seen = { ...view, played: past ?? view.played }
  if (before.phase === 'call') {
    if (before.called[me] || !next.called[me]) return null
    // In a collaborative game a bid can also be given, once nothing is left to choose.
    if (before.team && (before.turn !== me || next.calls[me] === null)) return null
    return { round: before.round, move: 0, before: seen, action: next.calls[me] }
  }
  // Card play there has no single best move to grade.
  if (before.team || before.phase !== 'play' || before.turn !== me) return null
  const last = next.trick.length === before.trick.length + 1 && next.trick.at(-1)
  if (!last || last.seat !== me || legal(before.hand, before.trick).length < 2) return null
  return { round: before.round, move: seen.played.length / before.active.length + 1, before: seen, action: last.card }
}

export function judge({ round, move, before, action }, done) {
  if (!worker) {
    worker = new Worker('/review-worker.js', { type: 'module' })
    worker.onmessage = ({ data }) => {
      if (data.done) return
      const finish = waiting.get(data.index)
      waiting.delete(data.index)
      if (data.reaction) finish?.(data.reaction)
    }
    worker.onerror = () => {
      worker = null
      waiting.clear()
    }
  }
  waiting.set(++id, (kind) => done({ round, move, kind }))
  worker.postMessage({ items: [{ index: id, move: { before, action } }] })
}
