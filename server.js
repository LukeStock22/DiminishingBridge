import { createServer } from 'node:http'
import { randomBytes, randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { WebSocketServer } from 'ws'
import { Worker } from 'node:worker_threads'
import { Game } from './game.js'
import { cpuProfiles, resolveProfile } from './public/opponents.js'
import { botMove } from './public/model.js'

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
  woff2: 'font/woff2',
}
const server = createServer(async (req, res) => {
  try {
    let path = req.url.split('?')[0]
    if (path === '/') path = '/index.html'
    if (!/^\/(cards\/|avatars\/)?[\w-]+\.(html|js|json|css|svg|png|woff2)$/.test(path)) throw Error()
    const file = fonts[path] ? './node_modules/@fontsource-variable/' + fonts[path] : './public' + path
    const body = await readFile(new URL(file, import.meta.url))
    res.writeHead(200, {
      'Content-Type': mime[path.split('.').pop()],
      'Cache-Control': /\.(svg|png|woff2)$/.test(path) ? 'public, max-age=86400' : 'no-store',
    })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
})

const rooms = new Map()
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const cpuNames = ['Atlas', 'Felix', 'Olive', 'Bruno', 'Pip', 'Luna', 'Jasper', 'Otis', 'Nora', 'Oscar']
const levels = Object.keys(cpuProfiles)
function startGame(room) {
  for (const p of room.players) p.strategy = resolveProfile(p.level, () => randomInt(2 ** 32) / 2 ** 32)
  room.game = new Game(room.players.length)
}
const send = (ws, payload) => ws.send(JSON.stringify(payload))
function createRoom(open) {
  let code
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (rooms.has(code))
  const room = { code, open, players: [], updated: Date.now(), version: 0 }
  rooms.set(code, room)
  return room
}

function add(room, name, ws, level) {
  if (room.game || room.players.length >= 10) throw Error('This table is full or in play.')
  const avatar = cpuNames.findIndex((_, i) => !room.players.some((p) => p.avatar === i))
  if (level)
    name = room.players.some((p) => p.name === cpuNames[avatar])
      ? cpuNames.find((n) => !room.players.some((p) => p.name === n))
      : cpuNames[avatar]
  if (typeof name !== 'string' || !name.trim()) throw Error('Enter a player name.')
  const player = {
    name: name.trim().slice(0, 18),
    ws,
    level,
    avatar,
    analysis: true,
    token: randomBytes(24).toString('hex'),
  }
  room.players.push(player)
  return player
}

// Keep search off the socket thread, and discard replies to obsolete positions.
const jobs = new Map()
let nextJob = 0
const botWorker = new Worker(new URL('./bot-worker.js', import.meta.url))
botWorker.on('message', ({ id, value, error }) => {
  const job = jobs.get(id)
  jobs.delete(id)
  if (!job) return
  if (job.calling) {
    const pending = job.room.pendingCalls?.get(job.seat)
    if (pending?.id !== id) return
  } else if (job.room.pendingPlay?.id !== id) return
  const finish = () => {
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
        game.active[seat] === job.player && game.calls[seat] === null && room.players[job.player]?.strategy === 'Hard'
      : room.game === game && game.phase === 'play' && game.turn === seat &&
        game.results.length === job.round && game.history.length === job.historyLength &&
        game.active[seat] === job.player && room.players[job.player]?.strategy === 'Hard'
    if (!valid || !room.players.some((p) => p.ws)) return
    if (error) {
      console.warn('CPU search failed, using the strategic policy')
      value = botMove(job.view, job.view.calls.map(() => 'Medium'))
    }
    if (job.calling) submitCall(room, seat, value)
    else game.play(seat, value)
    update(room)
  }
  const remaining = job.readyAt - Date.now()
  if (remaining > 0) setTimeout(finish, remaining)
  else finish()
})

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
    player: game.active[seat], readyAt: Date.now() + (calling ? 200 : 700),
  }
  if (calling) room.pendingCalls.set(seat, job)
  else room.pendingPlay = job
  jobs.set(id, job)
  botWorker.postMessage({ id, view })
}

function update(room, cosmetic = false) {
  const { players, game, code, open } = room
  if (room.bidReveal && room.bidReveal.endsAt <= Date.now()) room.bidReveal = null
  room.updated = Date.now()
  if (!cosmetic) room.version++
  const roster = players.map(({ name, level, ws, avatar, analysis }) => ({
    name,
    level,
    avatar,
    analysis,
    online: !!ws,
  }))
  players.forEach((p, seat) => {
    if (!p.ws) return
    const me = game?.active.indexOf(seat)
    send(p.ws, {
      code,
      open,
      seat,
      token: p.token,
      players: roster,
      host: room.host === p,
      version: room.version,
      view: game?.view(me, open && p.analysis),
      scores: game?.scores,
      results: game?.results,
      finalists: game?.finalists,
      bidReveal: room.bidReveal && {
        round: room.bidReveal.round,
        duration: room.bidReveal.duration,
        remaining: Math.max(0, room.bidReveal.endsAt - Date.now()),
      },
      history: game?.phase === 'over' ? game.history : undefined,
    })
  })
  if (cosmetic) return
  clearTimeout(room.timer)
  if (!game || !players.some((p) => p.ws)) return
  if (room.bidReveal) {
    room.timer = setTimeout(() => update(room), Math.max(0, room.bidReveal.endsAt - Date.now()))
    return
  }
  const active = game.active.map((i) => players[i])
  const bots = active.map((p) => p.strategy)
  if (game.phase === 'trick') {
    room.timer = setTimeout(() => {
      game.collect()
      update(room)
    }, 1500)
    return
  }
  const calling = game.phase === 'call'
  if (calling) {
    bots.forEach((level, seat) => {
      if (level === 'Hard' && game.calls[seat] === null) startHardSearch(room, seat, true)
    })
  }
  const seat = calling ? bots.findIndex((level, i) => level && level !== 'Hard' && game.calls[i] === null) : game.turn
  if (calling && seat < 0) return
  if (seat === null || !bots[seat]) return
  if (!calling && bots[seat] === 'Hard') return startHardSearch(room, seat, false)
  room.timer = setTimeout(
    () => {
      const view = game.view(seat)
      const value = botMove(view, bots)
      if (calling) submitCall(room, seat, value)
      else game.play(seat, value)
      update(room)
    },
    calling ? 200 : 700,
  )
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

function leave(room, player, ws) {
  if (!player || player.ws !== ws) return
  player.ws = null
  if (room.host === player) room.host = room.players.find((p) => p.ws) || player
  update(room)
}

const sockets = new WebSocketServer({ server, maxPayload: 2048 })
sockets.on('connection', (ws, request) => {
  ws.on('error', () => ws.terminate())
  ws.alive = true
  ws.on('pong', () => {
    ws.alive = true
  })
  const origin = request.headers.origin
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.host))
    return ws.close()
  let room, player
  ws.on('close', () => leave(room, player, ws))
  ws.on('message', (bytes) => {
    try {
      const { type, name, code, token, value, version, open } = JSON.parse(bytes)
      if (['create', 'join', 'practice', 'resume'].includes(type)) {
        const next = ['join', 'resume'].includes(type)
          ? rooms.get(code)
          : createRoom(type === 'practice' || open === true)
        if (!next)
          return send(ws, { error: 'Table not found. Check the room code.', expired: type === 'resume' })
        if (next === room) throw Error('You are already at this table.')
        let member
        if (type === 'resume') {
          member = next.players.find((p) => p.token === token && !p.level)
          if (!member) return send(ws, { error: 'Your seat is no longer available.', expired: true })
          if (member.ws && member.ws !== ws) member.ws.close(4001)
          member.ws = ws
        } else {
          member = add(next, name, ws)
          if (type === 'practice') {
            for (const level of ['Medium', 'Hard', 'Easy']) add(next, null, null, level)
            startGame(next)
          }
        }
        if (room && room !== next) leave(room, player, ws)
        room = next
        player = member
        if (!room.host?.ws) room.host = player
        return update(room)
      }
      if (!room || player.ws !== ws) throw Error('Join a table first.')
      const { players, game } = room
      if (type === 'avatar' && Number.isInteger(value) && value >= 0 && value < cpuNames.length) {
        const other = players.find((p) => p.avatar === value)
        if (other && !other.level && other !== player) throw Error('Another player uses this icon.')
        if (other) other.avatar = player.avatar
        player.avatar = value
        return update(room, true)
      }
      const index = players.indexOf(player)
      const me = game?.active.indexOf(index)
      if (
        type === 'call' &&
        me >= 0 &&
        game.phase === 'call' &&
        value.round === game.results.length + 1
      ) {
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
        !players[value].level
      ) {
        players[value].analysis = !players[value].analysis
      } else if (type === 'cpu' && !game && levels.includes(value)) {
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
      } else if (type === 'replace' && Number.isInteger(value) && players[value] && !players[value].ws) {
        players[value].level = players[value].strategy = 'Medium'
      } else if (type === 'start' && !game && players.every((p) => p.level || p.ws)) {
        startGame(room)
      } else if (type === 'next' && game?.phase === 'round') {
        game.nextRound()
      } else if (type === 'rematch' && game?.phase === 'over') {
        room.game = null
      } else {
        throw Error('That action is unavailable.')
      }
      update(room)
    } catch (err) {
      send(ws, {
        error: err instanceof TypeError || err instanceof SyntaxError ? 'Invalid action.' : err.message,
      })
    }
  })
})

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
