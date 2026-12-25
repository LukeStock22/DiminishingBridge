import { Worker } from 'node:worker_threads'
import { createHash } from 'node:crypto'
import { beginDailyHand, submitDailyBid, scoreAnalysis } from './daily-authority.js'
import { handCount } from './public/daily.js'

// Everyone plays identical deals. Share one simulation without blocking live tables.
function analyze(hands) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./daily-authority.js', import.meta.url), {
      workerData: { dailyAnalysis: hands },
    })
    worker.once('message', resolve)
    worker.once('error', reject)
    worker.once('exit', () => reject(Error('Daily analysis stopped.')))
  })
}

class Conflict extends Error {}

function visibleHand({ count, size, hand }) {
  return { count, size, hand }
}

export function createDailyHandler({ store, identity, origin, clock = Date.now, simulate = analyze }) {
  let cachedDay, pending
  async function analysis(day, hands) {
    if (!pending || cachedDay !== day) {
      cachedDay = day
      pending = (async () => {
        const saved = await store.loadDailyAnalysis(day)
        return saved ?? await store.saveDailyAnalysis(day, await simulate(hands))
      })()
    }
    try {
      return await pending
    } catch (error) {
      if (cachedDay === day) pending = null
      throw error
    }
  }

  return async function handleDaily(req, res) {
    function reply(status, body) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    if (!store || !identity) return reply(503, { error: 'Daily rankings are unavailable.' })
    if (!['GET', 'POST'].includes(req.method)) return reply(405, { error: 'Unsupported method.' })
    const post = req.method === 'POST'
    let input
    if (post) {
      if (!origin || req.headers.origin !== new URL(origin).origin)
        return reply(403, { error: 'Invalid origin.' })
      if (req.headers['content-type']?.split(';')[0] !== 'application/json')
        return reply(415, { error: 'Expected JSON.' })
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 1024) return reply(413, { error: 'Request too large.' })
      }
      try {
        input = JSON.parse(body)
      } catch {}
      if (!['start', 'bid'].includes(input?.action) || !Number.isInteger(input.index))
        return reply(400, { error: 'Invalid daily action.' })
    }

    const received = clock()
    const day = new Date(received).toISOString().slice(0, 10)
    try {
      const user = await identity.user(req)
      if (!user?.id) return reply(401, { error: 'Sign in to play the ranked Daily Bid.' })
      if (post && input.day !== day) throw new Conflict()
      const candidate = user.name?.trim()
      const name = candidate && !candidate.includes('@') ? candidate.slice(0, 18)
        : 'Player ' + createHash('sha256').update(user.id).digest('hex').slice(0, 6).toUpperCase()
      const hands = await store.dailyDeals(day)
      let { state, result } = await store.dailyAttempt(user.id, day, name)
      if (post || (state.deadline && state.deadline <= received)) {
        const updated = await store.updateDaily(user.id, day, (current) => {
          // Check the index under the row lock so a retry cannot start the next hand.
          if (!post) {
            if (current.deadline && current.deadline <= received)
              submitDailyBid(current, current.bids.length, null, received, hands)
            return
          }
          if (input.index !== current.bids.length || input.index >= handCount) throw new Conflict()
          if (input.action === 'start') {
            if (current.deadline && current.deadline <= received) throw new Conflict()
            return beginDailyHand(current, clock())
          }
          try {
            submitDailyBid(current, input.index, input.bid, received, hands)
          } catch {
            throw new Conflict()
          }
        })
        state = updated.state
        // Start the shared simulation while players are still making their bids.
        if (input?.action === 'start') void analysis(day, hands).catch(() => {})
      }
      // Recover if the process stopped between the last locked bid and publication.
      if (!result && state.bids.length === handCount) {
        result = scoreAnalysis(await analysis(day, hands), state.bids)
        if (!(await store.finishDaily(user.id, day, result)))
          result = (await store.dailyAttempt(user.id, day, name)).result
      }
      const leaderboard = !post || result ? await store.dailyLeaderboard(day) : undefined
      const now = clock()
      if (state.deadline && state.deadline <= now) throw new Conflict()
      const complete = state.bids.length === handCount
      return reply(200, {
        state: { day, bids: state.bids, deadline: state.deadline },
        result: complete ? result : null, now, leaderboard, handCount,
        currentHand: !complete && state.deadline > now ? visibleHand(hands[state.bids.length]) : null,
        reviewHands: complete ? hands.map(visibleHand) : undefined,
      })
    } catch (error) {
      if (error instanceof Conflict) return reply(409, { error: 'Reload the current daily hand.' })
      return reply(503, { error: 'Daily rankings are temporarily unavailable.' })
    }
  }
}
