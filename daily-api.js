import { DailyAnalysis } from './daily-analysis.js'
import { beginDailyHand, submitDailyBid, scoreAnalysis } from './daily-authority.js'
import { handCount } from './public/daily.js'
import { publicName } from './auth.js'
import { randomUUID } from 'node:crypto'

class Conflict extends Error {}

const guestCookie = 'bridge-daily-guest'
const guestId = (req) => {
  const id = new RegExp('(?:^|;\\s*)' + guestCookie + '=([0-9a-f-]{36})(?:;|$)').exec(req.headers.cookie ?? '')?.[1]
  return id && 'guest:' + id
}

function visibleHand({ count, size, hand }) {
  return { count, size, hand }
}

export function createDailyHandler({ store, identity, origin, clock = Date.now, simulate, hold, ahead = false, patience = 2000 }) {
  const analysis = new DailyAnalysis({ store, simulate, hold })
  const finishing = new Map()
  // The score is saved even if the player leaves while it is being worked out.
  function finish(job, id, day, bids) {
    const key = id + ' ' + day
    if (!finishing.has(key)) {
      const score = job.promise.then(async (analysis) => {
        const result = scoreAnalysis(analysis, bids)
        // A guest's run stays unpublished until it belongs to an account.
        if (id.startsWith('guest:') || await store.finishDaily(id, day, result)) return result
        return (await store.peekDaily(id, day)).result
      }).finally(() => finishing.delete(key))
      score.catch(() => {})
      finishing.set(key, score)
    }
    return finishing.get(key)
  }

  return async function handleDaily(req, res) {
    let cookie
    function reply(status, body) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {}) })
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
      if (ahead) void analysis.prepare(day)
      if (req.url?.split('?')[0].endsWith('/history')) {
        if (post) return reply(405, { error: 'Unsupported method.' })
        if (!user?.id) return reply(401, { error: 'Sign in to see your past scores.' })
        const chosen = new URL(req.url, 'http://localhost').searchParams.get('day')
        if (chosen === null) return reply(200, await store.dailyHistory(user.id, day))
        if (!/^\d{4}-\d{2}-\d{2}$/.test(chosen) || chosen > day) return reply(400, { error: 'Choose an earlier day.' })
        return reply(200, { day: chosen, ...await store.dailyLeaderboard(chosen, user.id) })
      }
      const url = new URL(req.url ?? '/', 'http://localhost')
      if (url.pathname.endsWith('/past')) {
        if (post) return reply(405, { error: 'Unsupported method.' })
        const past = url.searchParams.get('day')
        if (!past) return reply(200, { days: await store.pastDays(day, user?.id) })
        // Today's answers stay secret until the day is over.
        if (!/^\d{4}-\d{2}-\d{2}$/.test(past) || past >= day) return reply(400, { error: 'Choose an earlier day.' })
        const deals = await store.pastDeals(past)
        if (!deals) return reply(404, { error: 'No hands were dealt that day.' })
        return reply(200, { day: past, hands: deals, analysis: await store.loadDailyAnalysis(past), bids: await store.dailyBids(past, deals) })
      }
      if (post && input.day !== day) throw new Conflict()
      const hands = await store.dailyDeals(day)
      const setGuest = (value, age) => {
        cookie = `${guestCookie}=${value}; Path=/api/daily; Max-Age=${age}; HttpOnly; SameSite=Lax${origin?.startsWith('https:') ? '; Secure' : ''}`
      }
      let guest = guestId(req), id, name, state, result
      if (user?.id) {
        id = user.id
        const ownName = publicName(user)
        name = (await store.profile(id)).username ?? ownName
        if (guest) {
          await store.claimDaily(guest, id, day, ownName)
          setGuest('', 0)
        }
        ;({ state, result } = await store.dailyAttempt(id, day, ownName))
      } else {
        // Opening Daily Bid stores nothing. A run is only kept once its first hand is dealt.
        if (!guest && input?.action === 'start') {
          const value = randomUUID()
          guest = 'guest:' + value
          setGuest(value, 172800)
        }
        id = guest
        const saved = id && await store.peekDaily(id, day)
        if (!saved && input?.action === 'bid') throw new Conflict()
        state = saved?.state ?? { day, bids: [], deadline: 0 }
        if (!saved && post) ({ state } = await store.dailyAttempt(id, day, 'Guest'))
      }
      if (post || (state.deadline && state.deadline <= received)) {
        const updated = await store.updateDaily(id, day, (current) => {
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
        if (input?.action === 'start') analysis.job(day, hands, true)
      }
      // Recover if the process stopped between the last locked bid and publication.
      if (!result && state.bids.length === handCount) {
        const job = analysis.job(day, hands, true)
        let timer
        const wait = new Promise((resolve) => { timer = setTimeout(resolve, patience) })
        result = await Promise.race([finish(job, id, day, state.bids), wait]).finally(() => clearTimeout(timer))
        // Scoring can take minutes on a slow server, so say how far it is and let the page ask again.
        if (!result)
          return reply(200, { guest: !user?.id, state: { day, bids: state.bids, deadline: 0 }, now: clock(), name, handCount, result: null, scoring: job.done })
      }
      const leaderboard = user?.id && (!post || result) ? await store.dailyLeaderboard(day, id) : undefined
      const now = clock()
      if (state.deadline && state.deadline <= now) throw new Conflict()
      const complete = state.bids.length === handCount
      if (!user?.id)
        // The best bids stay hidden, so a run without an account cannot be used to look up the answers.
        return reply(200, {
          guest: true, state: { day, bids: state.bids, deadline: state.deadline }, now, handCount,
          result: complete ? { total: result.total } : null,
          currentHand: !complete && state.deadline > now ? visibleHand(hands[state.bids.length]) : null,
        })
      return reply(200, {
        history: complete || !post ? await store.dailyHistory(id, day) : undefined,
        bids: complete ? await store.dailyBids(day, hands) : undefined,
        state: { day, bids: state.bids, deadline: state.deadline },
        result: complete ? result : null, now, name, handCount,
        leaderboard: leaderboard?.rows, players: leaderboard?.players, rank: leaderboard?.rank,
        previousDay: leaderboard?.previous,
        currentHand: !complete && state.deadline > now ? visibleHand(hands[state.bids.length]) : null,
        reviewHands: complete ? hands.map(visibleHand) : undefined,
      })
    } catch (error) {
      if (error instanceof Conflict) return reply(409, { error: 'Reload the current daily hand.' })
      return reply(503, { error: 'Daily rankings are temporarily unavailable.' })
    }
  }
}
