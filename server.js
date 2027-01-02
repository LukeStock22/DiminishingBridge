import { createServer } from 'node:http'
import { glowDelay, privateDecks, roundOrders, tableDecks } from './public/rules.js'
import { practiceLevels } from './public/quick-start.js'
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { WebSocketServer } from 'ws'
import { Worker } from 'node:worker_threads'
import { Game, hidePast } from './game.js'
import { cpuProfiles, resolveProfile, revealedCPU } from './public/opponents.js'
import { cpuName } from './cpu-names.js'
import { playerIcons } from './public/avatars.js'
import { botMove, cardSims } from './public/model.js'
import { withoutTrump } from './secret-trump.js'
import { SearchStats } from './search-stats.js'
import { DeckImages } from './deck-images.js'
import { roundMade } from './public/team.js'
import { Referee, bustedSeat, dodgeSeat, judgedKinds, movesMade } from './reactions.js'

const fonts = {
  '/sans.woff2': 'manrope/files/manrope-latin-wght-normal.woff2',
  '/serif.woff2': 'source-serif-4/files/source-serif-4-latin-wght-normal.woff2',
}
const mime = {
  html: 'text/html',
  js: 'text/javascript',
  json: 'application/manifest+json',
  css: 'text/css',
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  woff2: 'font/woff2',
}
// no-cache lets a browser keep its copy but ask first, so an update shows on the next visit.
function sendFile(req, res, body, type, cache) {
  const tag = createHash('sha1').update(body).digest('base64url')
  const headers = { 'Content-Type': type, 'Cache-Control': cache, ETag: `"${tag}"` }
  // Compression in front of the server can mark the tag as weak.
  if (req.headers['if-none-match']?.split(',').some((value) => value.trim().replace(/^W\//, '') === headers.ETag))
    return res.writeHead(304, headers).end()
  res.writeHead(200, headers)
  res.end(body)
}
const server = createServer(async (req, res) => {
  try {
    let path = req.url.split('?')[0]
    if (path === '/api/daily' || path === '/api/daily/history' || path === '/api/daily/past') return await handleDaily(req, res)
    if (path === '/api/session') {
      const user = identity ? await identity.user(req) : null
      if (user && recordBook) void recordBook.remember(user.id, publicName(user)).catch(() => {})
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify({ user, creator: isCreator(user) }))
    }
    // Lets the creator see the private decks before choosing one.
    if (path === '/api/deck-key') {
      const own = isCreator(identity ? await identity.user(req) : null) ? await deckImages.ready() : []
      res.writeHead(own.length ? 200 : 404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify(own.length ? { keys: Object.fromEntries(own.map((id) => [id, deckImages.key(id)])) } : {}))
    }
    if (path === '/api/config') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify({ identity: Boolean(identity), rankedDaily: Boolean(identity && store) }))
    }
    if (path === '/api/hard-searches') {
      if (req.method !== 'GET') return res.writeHead(405).end()
      const summary = await hardStats.summary()
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify(summary))
    }
    if (path === '/api/account/analytics') {
      if (req.method !== 'GET') return res.writeHead(405).end()
      const user = identity && await identity.user(req)
      if (!user) return res.writeHead(401).end()
      if (!recordBook) return res.writeHead(503).end()
      const summary = await recordBook.account(user.id)
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify(summary))
    }
    if (path === '/api/account/profile') {
      if (!['GET', 'POST'].includes(req.method)) return res.writeHead(405).end()
      const user = identity && await identity.user(req)
      if (!user) return res.writeHead(401).end()
      if (!store) return res.writeHead(503).end()
      const reply = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify(body))
      }
      let profile
      if (req.method === 'GET') profile = await store.profile(user.id)
      else {
        if (req.headers.origin !== new URL(appOrigin).origin) return res.writeHead(403).end()
        let body = '', input
        for await (const chunk of req) {
          body += chunk
          if (body.length > 1024) return res.writeHead(413).end()
        }
        try { input = JSON.parse(body) } catch {}
        if (validIcon(input?.icon)) profile = await store.saveIcon(user.id, input.icon)
        else {
          const username = cleanUsername(input?.username)
          if (username === undefined) return reply(400, { error: 'Use 2 to 18 letters, numbers or spaces.' })
          profile = await store.saveUsername(user.id, username)
          if (!profile) return reply(409, { error: 'That username is taken.' })
        }
      }
      return reply(200, { ...profile, name: publicName(user) })
    }
    if (path === '/api/records') {
      if (req.method !== 'GET') return res.writeHead(405).end()
      const user = identity && await identity.user(req)
      if (!user) return res.writeHead(401).end()
      if (!recordBook) return res.writeHead(503).end()
      await recordBook.remember(user.id, publicName(user))
      const records = await recordBook.top(user.id, new URL(req.url, 'http://localhost').searchParams.get('cpus') === '1')
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify(records))
    }
    if (path === '/api/rooms') {
      if (req.method !== 'GET') return res.writeHead(405).end()
      const user = identity && await identity.user(req)
      if (!user) return res.writeHead(401).end()
      if (!store) return res.writeHead(503).end()
      const rooms = await store.activeRooms(user.id)
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      return res.end(JSON.stringify(rooms))
    }
    if (path === '/api/games' || /^\/api\/games\/[0-9a-f-]{36}$/.test(path)) {
      if (req.method !== 'GET') return res.writeHead(405).end()
      const user = identity && await identity.user(req)
      if (!user) return res.writeHead(401).end()
      if (!store) return res.writeHead(503).end()
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('Cache-Control', 'no-store')
      if (path === '/api/games') return res.end(JSON.stringify(await store.listArchives(user.id)))
      const saved = await store.loadArchive(path.slice('/api/games/'.length), user.id)
      if (!saved || saved.room.game?.phase !== 'over') return res.writeHead(404).end()
      const { room, seat } = saved, game = room.game
      return res.end(JSON.stringify({
        code: room.code, seat, host: false, version: room.version,
        players: room.players.map((p) => ({ name: p.name, level: p.level, avatar: p.avatar, analysis: p.analysis,
          online: false, ...revealedCPU(p, true) })),
        view: game.view(game.active.indexOf(seat)), scores: game.scores, results: game.results,
        finalists: game.finalists, history: game.history, archive: true, deck: deckView(room), creator: isCreator(user),
      }))
    }
    if (path === '/identity-sdk.js' && identityBundle) {
      return sendFile(req, res, identityBundle, 'text/javascript', 'no-cache')
    }
    if (path.startsWith('/api/auth/') && identity) {
      const method = req.method || 'GET'
      if (Number(req.headers['content-length'] || 0) > 65536) return res.writeHead(413).end()
      let body
      if (!['GET', 'HEAD'].includes(method)) {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 65536) return res.writeHead(413).end()
          chunks.push(chunk)
        }
        body = Buffer.concat(chunks)
      }
      const request = new Request(new URL(req.url, appOrigin), {
        method, headers: req.headers,
        ...(body ? { body } : {}),
      })
      const response = await identity.proxy(request, path.slice('/api/auth/'.length))
      const headers = Object.fromEntries([...response.headers].filter(([key]) => key !== 'set-cookie'))
      const cookies = response.headers.getSetCookie()
      if (cookies.length) headers['set-cookie'] = cookies
      res.writeHead(response.status, headers)
      return res.end(Buffer.from(await response.arrayBuffer()))
    }
    const picture = /^\/deck\/([\w.-]+)\/([\w-]+)\.webp$/.exec(path)
    if (picture) {
      const image = await deckImages.image(picture[1], picture[2])
      return image ? sendFile(req, res, image, 'image/webp', 'private, max-age=172800, immutable') : res.writeHead(404, { 'Cache-Control': 'no-store' }).end()
    }
    if (path === '/') path = '/index.html'
    if (!/^\/(cards\/([a-z]+\/)?|avatars\/)?[\w-]+\.(html|js|json|css|svg|png|webp|woff2)$/.test(path)) throw Error()
    const file = fonts[path] ? './node_modules/@fontsource-variable/' + fonts[path] : './public' + path
    const body = await readFile(new URL(file, import.meta.url))
    return sendFile(req, res, body, mime[path.split('.').pop()], /\.(svg|png|webp|woff2)$/.test(path) ? 'public, max-age=86400' : 'no-cache')
  } catch {
    if (!res.headersSent) res.writeHead(req.url.startsWith('/api/') ? 503 : 404)
    res.end()
  }
})

const rooms = new Map()
let identity, identityBundle, publicName, cleanUsername
const appOrigin = process.env.APP_ORIGIN
if (process.env.NEON_AUTH_BASE_URL || process.env.NEON_AUTH_COOKIE_SECRET) {
  try {
    const auth = await import('./auth.js')
    publicName = auth.publicName
    cleanUsername = auth.cleanUsername
    const { build } = await import('esbuild')
    identity = auth.createIdentityService({ baseUrl: process.env.NEON_AUTH_BASE_URL, secret: process.env.NEON_AUTH_COOKIE_SECRET, origin: appOrigin })
    const bundle = await build({ entryPoints: ['./public/identity-entry.js'], bundle: true, write: false, platform: 'browser', format: 'esm', minify: true })
    identityBundle = bundle.outputFiles[0].contents
  } catch {
    console.error('Could not initialize sign-in.')
    process.exit(1)
  }
}
let store
let accountAnalysis, recordBook
if (process.env.DATABASE_URL) {
  try {
    const { GameStore, preparedPool } = await import('./storage.js')
    store = new GameStore({ connectionString: process.env.DATABASE_URL, idleTimeoutMillis: 10000 })
    store.pool = preparedPool(store.pool, async (pool) => {
      await store.initialize(pool)
      await accountAnalysis.initialize(pool)
      await recordBook.initialize(pool)
      // Losing these counts must never stop a game.
      await hardStats.initialize(pool).catch(() => console.warn('Could not prepare the Hard search counts.'))
    })
    const { AccountAnalysis } = await import('./account-analysis.js')
    accountAnalysis = new AccountAnalysis(store)
    const { RecordBook } = await import('./records.js')
    recordBook = new RecordBook(store, accountAnalysis)
  } catch {
    console.error('Could not initialize game storage.')
    process.exit(1)
  }
}
// The secret already exists for sign-in, and only the creator, who signs in, can choose these decks.
const deckImages = new DeckImages(store, process.env.NEON_AUTH_COOKIE_SECRET)
const isPrivate = (deck) => Object.hasOwn(privateDecks, deck ?? '')
const deckView = ({ deck }) => (deck ? { id: deck, ...(isPrivate(deck) ? { key: deckImages.key(deck) } : {}) } : undefined)
// Any host can choose a deck, but only the creator can choose a private one.
const mayUse = (player, deck) => deck === null || (typeof deck === 'string' &&
  (Object.hasOwn(tableDecks, deck) || Boolean(isPrivate(deck) && player.creator && player.ownDecks?.includes(deck))))
// Longest time Hard, Bold or Cautious may think about a card, in milliseconds. 0 removes the limit.
const hardLimit = Number(process.env.HARD_LIMIT_MS ?? 3000)
const hardStats = new SearchStats(store?.pool, hardLimit)
const flushStats = () => hardStats.flush().catch(() => console.warn('Could not save the Hard search counts.'))
setInterval(flushStats, 60000).unref()
process.once('SIGTERM', async () => {
  await Promise.race([flushStats(), new Promise((resolve) => setTimeout(resolve, 2000))])
  process.exit(0)
})
const { createDailyHandler } = await import('./daily-api.js')
// Set while Hard is thinking, so that scoring a coming Daily Bid waits for it.
const hardThinking = new Int32Array(new SharedArrayBuffer(4))
const handleDaily = createDailyHandler({ store, identity, origin: appOrigin, hold: hardThinking, ahead: true })
// All game mutations, including timer and worker replies, are ordered with saves.
let actions = Promise.resolve()
function enqueue(action) {
  actions = actions.then(action).catch(() => {
    console.error('Game processing failed.')
  })
}
const saveWaits = [250, 750, 2000, 4000, 8000]
async function save(room) {
  if (!store) return
  try {
    // About 15 seconds in all, enough for the database to wake up or reconnect.
    await store.save(room, saveWaits)
  } catch {
    // A failed or ambiguous write must not be acknowledged as a durable move.
    console.error('Game storage is unavailable; stopping to protect saved games.')
    process.exit(1)
  }
}
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const validIcon = (value) => Number.isInteger(value) && value >= 0 && value < playerIcons.length
const levels = Object.keys(cpuProfiles)
// Live analysis assumes spades are trump and everyone plays to win alone.
const withoutAnalysis = (room) => Boolean(room.hiddenTrump || room.team)
function stopAnalysis(room) {
  if (withoutAnalysis(room)) for (const p of room.players) p.analysis = p.allHands = false
}
function hideTrump(room, on) {
  room.hiddenTrump = on
  stopAnalysis(room)
}
// Collaborative tables are for people only, so any CPUs already added leave. Hidden trump is a separate mode.
function playTogether(room, on) {
  room.team = on
  stopAnalysis(room)
  if (!on) return
  room.hiddenTrump = false
  room.players = room.players.filter((p) => !p.level)
}
function startGame(room) {
  for (const p of room.players) {
    p.strategy = resolveProfile(p.level, () => randomInt(2 ** 32) / 2 ** 32)
    p.coach = true
  }
  room.game = new Game(room.players.length, undefined, room.order, room.hiddenTrump, room.team)
  spinForFirst(room)
  room.gameId = randomUUID()
  room.gameOwners = room.players.map((p) => p.userId || null)
  room.gameOwnerCutoffs = room.players.map(() => null)
}
const send = (ws, payload) => ws.send(JSON.stringify(payload))
async function createRoom() {
  let code
  try {
    do {
      code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
    } while (rooms.has(code) || (store && await store.exists(code)))
  } catch {
    throw Error('Saved tables are temporarily unavailable. Please try again.')
  }
  const room = { code, players: [], updated: Date.now(), version: 0 }
  rooms.set(code, room)
  return room
}

// Gives a person this icon, or says why they can't have it. A CPU showing its own icon gives up its number.
function takeIcon(room, player, value) {
  const { cpu } = playerIcons[value]
  if (cpu && room.players.some((p) => p.level && p.name === cpu)) return 'A CPU at this table has this icon.'
  const other = room.players.find((p) => p.avatar === value)
  if (other && !other.level && other !== player) return 'Another player uses this icon.'
  if (other) other.avatar = player.avatar
  player.avatar = value
}

function add(room, name, ws, level, user, icon) {
  if (room.game || room.players.length >= 10) throw Error('This table is full or in play.')
  const avatar = playerIcons.findIndex((_, i) => !room.players.some((p) => p.avatar === i))
  if (level) name = cpuName(level, room.players, randomInt)
  if (typeof name !== 'string' || !name.trim()) throw Error('Enter a player name.')
  const player = {
    name: name.trim().slice(0, 18),
    ws,
    level,
    avatar,
    analysis: false, // Set by the host before the game, and fixed once it starts.
    allHands: false, // Allowed by the host, and only while analysis is allowed.
    coach: true, // Lets a player who has live analysis switch it off and on during the game.
    token: randomBytes(24).toString('hex'),
    userId: user?.id,
  }
  room.players.push(player)
  // If someone here already has it, the first free icon stays.
  if (validIcon(icon)) takeIcon(room, player, icon)
  return player
}

// Keep search off the socket thread, and discard replies to obsolete positions.
const jobs = new Map()
let nextJob = 0
const botWorker = new Worker(new URL('./bot-worker.js', import.meta.url), { workerData: { limit: hardLimit } })
let godWorker
const deepLimit = Number(process.env.GOD_LIMIT_MS ?? 30000)
const isDeepCPU = (type) => type === 'God' || type === 'Greedy'
// Hard, Bold and Cautious search their cards but bid at once.
const isSearchCPU = (type, calling) => isDeepCPU(type) || (!calling && type in cardSims)
const handleBotReply = ({ id, value, error, search }) => {
  const job = jobs.get(id)
  jobs.delete(id)
  Atomics.store(hardThinking, 0, jobs.size)
  if (!job) return
  if (job.strategy === 'Hard') hardStats.add(job.view, search)
  if (job.calling) {
    const pending = job.room.pendingCalls?.get(job.seat)
    if (pending?.id !== id) return
  } else if (job.room.pendingPlay?.id !== id) return
  const finish = () => enqueue(async () => {
    const { room, game, seat } = job
    if (job.calling) {
      if (room.pendingCalls?.get(seat)?.id !== id) return
      room.pendingCalls.delete(seat)
    } else {
      if (room.pendingPlay?.id !== id) return
      room.pendingPlay = null
    }
    const valid = job.calling
      ? room.game === game && game.phase === 'call' && game.results.length === job.round &&
        game.active[seat] === job.player && game.calls[seat] === null && room.players[job.player]?.strategy === job.strategy
      : room.game === game && game.phase === 'play' && game.turn === seat &&
        game.results.length === job.round && game.history.length === job.historyLength &&
        game.active[seat] === job.player && room.players[job.player]?.strategy === job.strategy
    if (!valid || !room.players.some((p) => p.ws)) return
    if (error) {
      console.warn('CPU search failed, using the strategic policy')
      value = withoutTrump(job.view, (view) => botMove(view, view.calls.map(() => 'Medium')))
    }
    if (job.calling) submitCall(room, seat, value)
    else game.play(seat, value)
    await update(room)
  })
  const remaining = job.readyAt - Date.now()
  if (remaining > 0) setTimeout(finish, remaining)
  else finish()
}
botWorker.on('message', handleBotReply)

function startHardSearch(room, seat, calling) {
  const game = room.game
  const round = game.results.length
  if (calling) {
    room.pendingCalls ??= new Map()
    const pending = room.pendingCalls.get(seat)
    if (pending?.game === game && pending.round === round) return
  } else {
    const pending = room.pendingPlay
    if (pending?.game === game && pending.round === round && pending.historyLength === game.history.length &&
        pending.player === game.active[seat]) return
  }
  const id = ++nextJob
  const view = game.view(seat)
  const job = {
    id, room, game, seat, view, calling, round, historyLength: game.history.length,
    strategy: room.players[game.active[seat]].strategy,
    player: game.active[seat], readyAt: Date.now() + (calling ? 200 : 700),
  }
  if (calling) room.pendingCalls.set(seat, job)
  else room.pendingPlay = job
  jobs.set(id, job)
  Atomics.store(hardThinking, 0, jobs.size)
  // An opt-in long search must not sit in front of timed Hard searches.
  if (isDeepCPU(job.strategy) && !godWorker) {
    godWorker = new Worker(new URL('./bot-worker.js', import.meta.url), { workerData: { god: true, limit: deepLimit } })
    godWorker.on('message', handleBotReply)
  }
  const worker = isDeepCPU(job.strategy) ? godWorker : botWorker
  worker.postMessage({ id, view, strategy: job.strategy, objective: job.strategy === 'Greedy' ? 'score' : 'win', at: Date.now() })
}

// Only the site's creator, signed in with this verified address, can offer All Hands to a table.
const creatorEmail = process.env.CREATOR_EMAIL?.trim().toLowerCase()
const isCreator = (user) => Boolean(creatorEmail && user?.email?.toLowerCase() === creatorEmail)

const live = (p) => !p.level && p.analysis !== false && p.coach !== false
function markAssisted(room) {
  room.players.forEach((p, seat) => {
    // Reactions hint at hidden cards, so a table with them counts as helped too.
    if (live(p) || room.extra) room.game?.assist(seat)
  })
}
// Which suit was trump in a finished round stays secret until the game ends.
const publicResults = (game) => (game?.secret && game.phase !== 'over' ? game.results.map(({ trump, ...result }) => result) : game?.results)
function playerView(game, seat, p, extra) {
  const view = game?.view(game.active.indexOf(seat), live(p) && p.allHands)
  if (!view || live(p) || game.phase === 'over') return view
  // The browser needs the whole round to judge its own player's choice. It never shows it.
  return { ...hidePast(view), ...(extra ? { past: view.played } : {}) }
}

function sendTable(room, p) {
  if (!p.ws) return
  const { players, game, code } = room
  const seat = players.indexOf(p)
  send(p.ws, {
    code,
    seat,
    token: p.token,
    players: players.map((other) => ({
      name: other.name,
      level: other.level,
      ...revealedCPU(other, game?.phase === 'over'),
      avatar: other.avatar,
      analysis: other.analysis,
      allHands: other.allHands,
      live: live(other),
      online: !!other.ws,
    })),
    host: room.host === p,
    allowAllHands: room.host === p && Boolean(p.creator),
    ownDecks: room.host === p && p.creator ? p.ownDecks : [],
    deck: deckView(room),
    creator: Boolean(p.creator),
    version: room.version,
    live: live(p),
    withoutAnalysis: Boolean(game && p.analysis === false),
    view: playerView(game, seat, p, room.extra),
    extra: Boolean(room.extra),
    hiddenTrump: Boolean(room.hiddenTrump),
    team: Boolean(room.team),
    order: room.order ?? 'down',
    scores: game?.scores,
    results: publicResults(game),
    finalists: game?.finalists,
    bidReveal: room.bidReveal && {
      round: room.bidReveal.round,
      first: Boolean(room.bidReveal.first),
      duration: room.bidReveal.duration,
      remaining: Math.max(0, room.bidReveal.endsAt - Date.now()),
    },
    history: game?.phase === 'over' ? game.history : undefined,
  })
}

async function update(room, cosmetic = false) {
  const { players, game } = room
  if (room.bidReveal && room.bidReveal.endsAt <= Date.now()) room.bidReveal = null
  room.updated = Date.now()
  if (!cosmetic) room.version++
  // If the creator hands over a lobby, All Hands and any private deck go with them.
  if (!game && !room.host?.creator) {
    for (const p of players) p.allHands = false
    if (isPrivate(room.deck)) room.deck = null
  }
  markAssisted(room)
  await save(room)
  if (game?.phase === 'over' && room.gameId) recordBook?.finished(room)
  for (const p of players) sendTable(room, p)
  if (cosmetic) return
  reactToTable(room)
  clearTimeout(room.timer)
  if (!game || !players.some((p) => p.ws)) return
  if (room.bidReveal) {
    room.timer = setTimeout(() => enqueue(() => update(room)), Math.max(0, room.bidReveal.endsAt - Date.now()))
    return
  }
  const active = game.active.map((i) => players[i])
  const bots = active.map((p) => p.strategy)
  if (game.phase === 'trick') {
    room.timer = setTimeout(() => enqueue(async () => {
      if (room.game !== game || game.phase !== 'trick') return
      game.collect()
      await update(room)
      cheerTable(room)
    }), 1500 + glowDelay(game.glow))
    return
  }
  const calling = game.phase === 'call'
  if (calling) {
    bots.forEach((level, seat) => {
      if (isSearchCPU(level, true) && game.calls[seat] === null) startHardSearch(room, seat, true)
    })
  }
  const seat = calling ? bots.findIndex((level, i) => level && !isSearchCPU(level, true) && game.calls[i] === null) : game.turn
  if (calling && seat < 0) return
  if (seat === null || !bots[seat]) return
  if (!calling && isSearchCPU(bots[seat], false)) return startHardSearch(room, seat, false)
  room.timer = setTimeout(
    () => enqueue(async () => {
      if (room.game !== game || !players.some((p) => p.ws) ||
          (calling ? game.phase !== 'call' || game.calls[seat] !== null : game.phase !== 'play' || game.turn !== seat)) return
      const view = game.view(seat)
      const move = (view) => botMove(view, bots)
      const value = bots[seat] === 'Random' ? move(view) : withoutTrump(view, move)
      if (calling) submitCall(room, seat, value)
      else game.play(seat, value)
      await update(room)
    }),
    calling ? 200 : 700,
  )
}

// Extra animations, for people's choices only. Their own browsers judge them, because they already
// know that hand.
const bidding = (room) => room.game.phase === 'call' || Boolean(room.bidReveal)
function react(room, { round, seat, move, kind }) {
  const { game } = room
  // Bids and cards are judged with spades as trump. Busted bids need no judging.
  if (game.secret && kind !== 'bust') return
  // In a collaborative game only bids are graded.
  if (game.team && move !== 0) return
  if (!room.extra || !['call', 'play', 'trick'].includes(game.phase) || round !== game.results.length + 1) return
  room.referee ??= new Referee()
  room.referee.start(round)
  if (bidding(room)) return room.referee.hold({ seat, move, kind })
  // A joke that arrives long after its card has missed its moment.
  if (Math.floor(game.played.length / game.count) + 1 - move > 1) return
  announce(room, room.referee.offer({ seat, move, kind }))
}
function announce(room, reaction) {
  if (!reaction) return
  const player = room.game.active[reaction.seat]
  const payload = { reaction: { code: room.code, player, kind: reaction.kind, variant: randomInt(2) } }
  for (const p of room.players) if (p.ws) send(p.ws, payload)
}
// A collaborative table shares its moments: the last trick with everyone still on course, and how
// the round ended. Called once, right after a trick is taken.
function cheerTable(room) {
  const { game } = room
  if (!room.extra || !game?.team) return
  if (game.phase === 'round' || game.phase === 'over') {
    const result = game.results.at(-1)
    const over = result.won.findIndex((w, i) => w > result.calls[i])
    return announce(room, { seat: Math.max(0, over), kind: roundMade(result) ? 'made' : 'over' })
  }
  const last = game.played.length / game.count + 1
  if (last < 3 || last !== game.size) return
  room.referee ??= new Referee()
  room.referee.start(game.results.length + 1)
  // One right after another would be too much.
  if (!room.referee.tricks.has(last - 1)) announce(room, room.referee.offer({ seat: game.turn, move: last, kind: 'final' }))
}
function reactToTable(room) {
  const { game } = room
  if (!room.extra || !game || !['play', 'trick'].includes(game.phase) || bidding(room)) return
  const round = game.results.length + 1
  room.referee ??= new Referee()
  room.referee.start(round)
  announce(room, room.referee.release())
  if (game.phase !== 'trick') return
  if (game.team) {
    const seat = dodgeSeat(game)
    if (seat >= 0 && !game.won.some((w, i) => w > game.calls[i])) announce(room, room.referee.offer({ seat, move: game.played.length / game.count + 1, kind: 'dodge' }))
    return
  }
  const seat = bustedSeat(game, (seat) => !room.players[game.active[seat]].level)
  if (seat >= 0) react(room, { round, seat, move: game.played.length / game.count + 1, kind: 'bust' })
}

// Collaborative rounds start with a wheel that lands on whoever bids first.
function spinForFirst(room) {
  if (!room.team) return
  const duration = 5000
  room.bidReveal = { round: room.game.results.length + 1, duration, endsAt: Date.now() + duration, first: true }
}
function submitCall(room, seat, value) {
  const game = room.game
  game.call(seat, value)
  if (game.phase !== 'play') return
  const highest = Math.max(...game.calls)
  const tied = game.calls.filter((call) => call === highest).length > 1
  const duration = tied ? 5600 : 2600
  room.bidReveal = { round: game.results.length + 1, duration, endsAt: Date.now() + duration }
}

async function leave(room, player, ws) {
  if (!player || player.ws !== ws) return
  player.ws = null
  if (room.host === player) room.host = room.players.find((p) => p.ws) || player
  await update(room)
}

const sockets = new WebSocketServer({ server, maxPayload: 2048 })
sockets.on('connection', (ws, request) => {
  ws.used = Date.now()
  ws.on('error', () => ws.terminate())
  ws.alive = true
  ws.on('pong', () => {
    ws.alive = true
  })
  const origin = request.headers.origin
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.host))
    return ws.close()
  let room, player
  ws.on('close', () => enqueue(() => leave(room, player, ws)))
  ws.on('message', (bytes) => enqueue(async () => {
    ws.used = Date.now()
    try {
      const { type, name, code, token, value, version, coach, cpus, extra, hiddenTrump, deck, icon } = JSON.parse(bytes)
      const user = identity ? await identity.user(request).catch(() => undefined) : null
      if (identity && user === undefined) return send(ws, { error: 'Sign-in is temporarily unavailable. Please reconnect.' })
      if (['create', 'join', 'practice', 'resume'].includes(type)) {
        let next
        if (['join', 'resume'].includes(type)) {
          next = rooms.get(code)
          if (!next && store && typeof code === 'string' && /^[A-Z2-9]{6}$/.test(code)) {
            try {
              next = await store.load(code)
            } catch {
              return send(ws, { error: 'Saved tables are temporarily unavailable. Please try again.' })
            }
            if (next) rooms.set(code, next)
          }
        } else next = await createRoom()
        if (!next)
          return send(ws, { error: 'Table not found. Check the room code.', expired: type === 'resume' })
        if (next === room) throw Error('You are already at this table.')
        let member
        if (type === 'resume') {
          member = next.players.find((p) => !p.level && (p.userId ? user?.id === p.userId : p.token === token))
          if (!member) return send(ws, { error: 'Your seat is no longer available.', expired: true, unseated: !token })
          if (!member.userId && user) {
            if (next.players.some((p) => p !== member && p.userId === user.id && !p.level))
              throw Error('Your account already has a seat at this table.')
            member.userId = user.id
            if (next.game && next.gameOwners) next.gameOwners[next.players.indexOf(member)] = user.id
          }
          if (member.ws && member.ws !== ws) member.ws.close(4001)
          member.ws = ws
        } else {
          if (user && next.players.some((p) => p.userId === user.id && !p.level)) throw Error('Your account already has a seat at this table.')
          // The account's icon goes with the player to any device. Without one, the browser remembers its last.
          const saved = user && store ? await store.profile(user.id).catch(() => null) : null
          member = add(next, name, ws, undefined, user, saved?.icon ?? icon)
          if (type === 'practice') {
            member.analysis = coach === true
            next.extra = extra === true
            member.allHands = member.analysis && isCreator(user)
            hideTrump(next, hiddenTrump === true)
            for (const level of practiceLevels(cpus, levels)) add(next, null, null, level)
            startGame(next)
          }
        }
        if (room && room !== next) await leave(room, player, ws)
        member.creator = isCreator(user)
        member.ownDecks = member.creator ? await deckImages.ready() : []
        if (type === 'practice' && mayUse(member, deck ?? null)) next.deck = deck
        room = next
        player = member
        if (!room.host?.ws) room.host = player
        return await update(room)
      }
      if (!room || player.ws !== ws) throw Error('Join a table first.')
      if (player.userId && player.userId !== user?.id) throw Error('Please sign in again to continue.')
      const { players, game } = room
      if (type === 'avatar' && validIcon(value)) {
        const problem = takeIcon(room, player, value)
        if (problem) throw Error(problem)
        // Not remembering it for next time must not stop this change.
        if (user && store) await store.saveIcon(user.id, value).catch(() => console.warn('Could not save an icon.'))
        return await update(room, true)
      }
      // The version stays the same, so other players' moves in flight stay valid.
      if (type === 'coach' && typeof value === 'boolean') {
        if (!game) throw Error('The host sets live analysis for this table.')
        if (player.analysis === false) throw Error('This game started without live analysis.')
        player.coach = value
        markAssisted(room)
        await save(room)
        for (const p of players) sendTable(room, p)
        return
      }
      const index = players.indexOf(player)
      if (type === 'judged') {
        const seat = game?.active.indexOf(index) ?? -1
        const { round, move, kind } = value ?? {}
        if (seat >= 0 && judgedKinds.includes(kind) && Number.isInteger(move) && move >= 0 && move < movesMade(game, seat)) react(room, { round, seat, move, kind })
        return
      }
      const me = game?.active.indexOf(index)
      if (
        type === 'call' &&
        me >= 0 &&
        game.phase === 'call' &&
        value.round === game.results.length + 1
      ) {
        if (room.bidReveal && room.bidReveal.endsAt > Date.now()) throw Error('Wait for the wheel to stop.')
        submitCall(room, me, value.call)
      } else if (version !== room.version) {
        throw Error('The table changed. Try again.')
      } else if (type === 'play' && me >= 0) {
        if (room.bidReveal && room.bidReveal.endsAt > Date.now()) throw Error('Wait for the bids to finish revealing.')
        game.play(me, value)
      } else if (room.host !== player) {
        throw Error('Only the host can do that.')
      } else if (
        type === 'analysis' &&
        !game &&
        Number.isInteger(value) &&
        players[value] &&
        !players[value].level &&
        !withoutAnalysis(room)
      ) {
        players[value].analysis = !players[value].analysis
        if (!players[value].analysis) players[value].allHands = false
      } else if (
        type === 'allHands' &&
        player.creator &&
        !game &&
        Number.isInteger(value) &&
        players[value]?.analysis &&
        !players[value].level
      ) {
        players[value].allHands = !players[value].allHands
      } else if (type === 'extra' && !game && typeof value === 'boolean') {
        room.extra = value
      } else if (type === 'hiddenTrump' && !game && !room.team && typeof value === 'boolean') {
        hideTrump(room, value)
      } else if (type === 'team' && !game && typeof value === 'boolean') {
        playTogether(room, value)
      } else if (type === 'order' && !game && typeof value === 'string' && Object.hasOwn(roundOrders, value)) {
        room.order = value
      } else if (type === 'deck' && !game && mayUse(player, value)) {
        room.deck = value
      } else if (type === 'cpu' && !game && !room.team && levels.includes(value)) {
        add(room, null, null, value)
      } else if (
        type === 'remove' &&
        !game &&
        players[value] &&
        players[value] !== player &&
        Number.isInteger(value)
      ) {
        const [removed] = players.splice(value, 1)
        removed.ws?.close(4002)
      } else if (type === 'replace' && !game?.team && Number.isInteger(value) && players[value] && !players[value].ws && !players[value].level) {
        if (game && room.gameOwnerCutoffs) room.gameOwnerCutoffs[value] = game.history.length
        players[value].level = players[value].strategy = 'Medium'
        delete players[value].userId
      } else if (type === 'start' && !game && players.every((p) => p.level || p.ws)) {
        startGame(room)
      } else if (type === 'next' && game?.phase === 'round') {
        game.nextRound()
        spinForFirst(room)
      } else if (type === 'rematch' && game?.phase === 'over') {
        room.game = null
      } else {
        throw Error('That action is unavailable.')
      }
      await update(room)
    } catch (err) {
      send(ws, {
        error: err instanceof TypeError || err instanceof SyntaxError ? 'Invalid action.' : err.message,
      })
    }
  }))
})

// Tell forgotten pages to stop just before the host sleeps at 15 quiet minutes. Otherwise a tab
// from before the page learned to wait would wake the server at once. Tables are already saved.
const forgottenAfter = Number(process.env.FORGOTTEN_MS ?? 13 * 60000)
setInterval(() => {
  const quiet = (at) => Date.now() - at >= forgottenAfter
  const seated = new Set()
  for (const room of rooms.values()) {
    const present = room.players.filter((p) => p.ws)
    for (const p of present) seated.add(p.ws)
    // One person's move keeps everyone at the table connected.
    if (!quiet(Math.max(room.updated, ...present.map((p) => p.ws.used)))) continue
    for (const p of present) {
      const { ws } = p
      // Letting go of the seat first means the close saves nothing, so the database stays asleep.
      p.ws = null
      ws.close(4001, 'idle')
    }
  }
  for (const ws of sockets.clients)
    if (!seated.has(ws) && quiet(ws.used)) ws.close(4001, 'idle')
}, Math.min(60000, forgottenAfter)).unref()

// Clear stale seats even if a sleeping client never sends a close frame.
setInterval(() => {
  for (const ws of sockets.clients) {
    if (!ws.alive) {
      ws.terminate()
      continue
    }
    ws.alive = false
    ws.ping()
  }
  for (const room of rooms.values()) {
    if (!room.players.some((p) => p.ws) && Date.now() - room.updated > 6 * 3600000)
      rooms.delete(room.code)
  }
}, 60000).unref()

server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () =>
  console.log('Diminishing Bridge listening on port ' + server.address().port),
)
