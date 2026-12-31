import { aliasMove, realGrade } from './alias.js'
import { oddsMoments } from './game-odds.js'
import { playerMoves } from './review-navigation.js'

// Everything a finished game's review shows is worked out once, in this browser, and shared
// by the Overall page and every player's page. The server does none of this work.
export const scores = new Map()
export const odds = []
export let moments = []
export let byPlayer = []
export let failed = false

let gameKey, game, queue = [], workers = [], oddsWorker, everyone = false, frame
const listeners = new Set()
const limit = Math.max(1, Math.min(3, (globalThis.navigator?.hardwareConcurrency || 2) - 2))

export function onAnalysis(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
// Results wait while a finger or mouse button is down, so redrawing never swallows a tap.
let held = false
function changed() {
  if (held) return
  frame ??= setTimeout(() => {
    frame = undefined
    if (!held) for (const listener of listeners) listener()
  }, 100)
}
if (globalThis.addEventListener) {
  addEventListener('pointerdown', () => { held = true }, true)
  for (const type of ['pointerup', 'pointercancel', 'blur'])
    addEventListener(type, () => setTimeout(() => { held = false; changed() }), true)
}

export function record(index, result) {
  if ((scores.get(index)?.trials ?? 0) >= result.trials) return
  scores.set(index, result)
  changed()
}

function stop() {
  for (const worker of workers) worker.terminate()
  workers = []
  oddsWorker?.terminate()
  oddsWorker = null
  queue = []
}
function fail() {
  stop()
  failed = true
  changed()
}

// One job is one player's bid and cards in one round, so the queue can change direction quickly.
function jobs(seat) {
  const rounds = new Map()
  for (const { index, move } of byPlayer[seat]) {
    if (scores.has(index)) continue
    const { round } = move.before
    if (!rounds.has(round)) rounds.set(round, [])
    rounds.get(round).push({ index, move: aliasMove({ action: move.action, before: { ...move.before, known: undefined } }) })
  }
  return [...rounds.values()].map((items) => ({ seat, items }))
}

function next(worker) {
  const job = queue.shift()
  if (job) return worker.postMessage(job)
  worker.terminate()
  workers = workers.filter((other) => other !== worker)
}
function work() {
  while (workers.length < Math.min(limit, workers.length + queue.length)) {
    const worker = new Worker('/review-worker.js', { type: 'module' })
    worker.onmessage = ({ data }) => (data.done ? next(worker) : record(data.index, realGrade(data, game.history[data.index].before)))
    worker.onerror = fail
    workers.push(worker)
    next(worker)
  }
}
function startOdds() {
  if (odds.filter(Boolean).length === moments.length) return
  oddsWorker = new Worker('/odds-worker.js', { type: 'module' })
  oddsWorker.onmessage = ({ data }) => {
    odds[data.id] = data.odds
    changed()
  }
  oddsWorker.onerror = fail
  oddsWorker.postMessage({ history: game.history.map(aliasMove), results: game.results })
}

// Your own moves start as soon as the game ends. The rest wait until the review is opened.
export function syncAnalysis(data) {
  if (data?.view?.phase !== 'over' || !Array.isArray(data.history)) {
    if (gameKey) stop()
    gameKey = undefined
    game = undefined
    return
  }
  const key = data.code + '-' + data.history.length + '-' + data.scores.join()
  if (key === gameKey) return
  stop()
  gameKey = key
  game = data
  everyone = false
  failed = false
  scores.clear()
  odds.length = 0
  moments = oddsMoments(data.history, data.results)
  byPlayer = data.players.map((_, seat) => playerMoves(data.history, seat))
  startOdds()
  queue = jobs(data.seat)
  work()
}

export function analyzeEveryone() {
  if (everyone || !game) return
  everyone = true
  queue.push(...game.players.flatMap((_, seat) => (seat === game.seat ? [] : jobs(seat))))
  work()
}
// Whoever is on screen goes first.
export function prioritize(seat) {
  queue.sort((a, b) => Number(b.seat === seat) - Number(a.seat === seat))
}
export function retryAnalysis() {
  if (!game) return
  failed = false
  everyone = true
  startOdds()
  queue = [game.seat, ...game.players.keys()].filter((seat, i, all) => all.indexOf(seat) === i).flatMap(jobs)
  work()
  changed()
}
