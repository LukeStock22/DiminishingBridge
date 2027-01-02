import { openDaily, ordinal } from './daily-game.js'
import { sceneMarkup, startScene } from './home-scene.js'
import { bidReveal, firstWheel } from './bid-reveal.js'
import { liveScores, movement, standings } from './standings.js'
import { openOpportunities, syncOpportunities } from './hand-opportunities.js'
import { analyzeEveryone, byPlayer, retryAnalysis, scores as grades, syncAnalysis } from './game-analysis.js'
import { closeOverview, renderOverview } from './overview.js'
import { showExplanation } from './explain.js'
import { openGuide } from './guide.js'
import { openRecords } from './records.js'
import { openRetry, retryList } from './retry.js'
import { shownExample, whyNote, whyPanel } from './why.js'
import { deckStyle, fixedColors, setArt, setDeck } from './deck.js'
import { motionLeft, playMotion, queueMotion } from './motion.js'
import {
  completedTrick,
  navigation,
  playerMoves,
  reviewTabs,
  reviewTools,
  switchPlayer,
} from './review-navigation.js'
import { playerTiming, timingNote, timingPanel } from './timing.js'
import { callRecord, cpuProfiles, playerTags } from './opponents.js'
import { mapNote } from './decision-map.js'
import { mapPanel, renderReview, toggleChart, updateGrade } from './recap.js'
import { icon } from './icons.js'
import { playSound, soundFor, soundOn, toggleSound } from './sound.js'
import { burst } from './celebrate.js'
import { judge, ownChoice } from './judge.js'
import { playReaction, stopReactions } from './reactions.js'
import { reconnect, watchPage } from './reconnect.js'
import { wakeFetch } from './wake.js'
import { gameShareText } from './game-share.js'
import { shareDaily } from './daily-share.js'
import { readPlace, reviewId, savePlace } from './review-place.js'
import { createLesson, lessonNote, lessonResult } from './first-hand.js'
import { loadPrivate, openGallery } from './deck-gallery.js'
import { advanced, cpuChoices, cpuSetup, deckChoice, deckPreview, orderChoice, quickDeck, setupText, wantsExtra, wantsHiddenTrump } from './quick-start.js'
import { backFile, file, glowTimes, label, landing, legal, orderOf, privateDecks, roundOrders, suit, tableDecks, winner } from './rules.js'
import {
  markCards,
  coachPanel,
  stopCoach,
  deepen,
  inspect,
  comparison,
  setCoach,
  changeView,
  comparisonNote,
} from './coach.js'
import { roundMade, roundMarks, teamRules, unclaimed } from './team.js'
import { findIcons, iconFor, iconGroups, iconTaken, playerIcons } from './avatars.js'

const $ = (selector) => document.querySelector(selector)
const root = $('#root'),
  modal = $('#modal')
const escape = (str) =>
  String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const avatar = (p) => `<img class="avatar" alt="" style="--bg:${iconFor(p).color}" src="${iconFor(p).src}">`
const countText = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's')
const rankOrder = (hand) => [...hand].sort((a, b) => b - a)
const archiveId = new URLSearchParams(location.search).get('history') ?? undefined
const getCode = () => new URLSearchParams(location.search).get('room')?.toUpperCase()
let socket,
  data,
  view,
  tableView,
  showCompleted = false,
  timing,
  bid = 0,
  review = -1,
  overall = false,
  section = 'all',
  nav,
  preview,
  messageTimer,
  queued,
  leavingHome = false,
  triedCode,
  ready = false
const smallScreen = matchMedia('(max-width: 680px), (pointer: coarse) and (max-width: 960px)')
let mobilePanel = 'coach'
let name = localStorage.bridgeName || 'You'
const recentRoomKey = 'bridge.lastRoom'
const recentRoomInfoKey = 'bridge.lastRoomInfo'
let signedIn = false
let accountRoom
let isCreator = () => false
let identity
const identityReady = wakeFetch('/api/config').then(async (response) => {
  if (!(await response.json()).identity) return
  identity = await import('/identity-sdk.js')
  signedIn = Boolean(await identity.initializeIdentity(playerIcons))
  isCreator = identity.isCreator
}).catch(() => {})
document.querySelectorAll('[data-icon]').forEach((i) => {
  i.outerHTML = icon(i.dataset.icon)
})

// A game left in another tab says when it needs you.
const pageTitle = document.title
function showTurn() {
  const mine = document.hidden && data?.view && !data.archive && !waiting && (isTurn() || (review < 0 && isCalling()))
  document.title = mine ? 'Your turn · ' + pageTitle : pageTitle
}
document.addEventListener('visibilitychange', showTurn)

function toast(text) {
  $('#toast').textContent = text
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => {
    $('#toast').textContent = ''
  }, 3600)
}

// The practice hand runs here and never reaches the server.
let lesson, lessonTimer
function startLesson() {
  clearTimeout(lessonTimer)
  // Back leaves the practice hand instead of the site.
  if (!history.state?.lesson) history.pushState({ lesson: true }, '')
  if (modal.open) modal.close()
  lesson = createLesson()
  setArt()
  overall = false
  bid = 0
  preview = undefined
  review = -1
  data = {
    code: '', seat: 0, scores: [0, 0, 0], results: [], host: false,
    players: [{ name: 'You', avatar: 0, online: true }, { name: 'Olive', avatar: 2, level: 'Practice' }, { name: 'Felix', avatar: 1, level: 'Practice' }],
    view: lesson.view(),
  }
  document.body.classList.remove('at-home')
  render()
  scrollTo(0, 0)
}
function stepLesson() {
  clearTimeout(lessonTimer)
  const before = data.view
  data.view = lesson.view()
  preview = undefined
  queueMotion(before, data.view, root)
  playSound(soundFor(before, data.view, data.scores, 0))
  render()
  if (data.view.phase === 'round') {
    localStorage['bridge.played'] = '1'
    if (data.view.calls[0] === data.view.won[0]) burst($('.first-result h2'), { count: 40, duration: 1700, power: 0.6 })
  }
  if (lesson.cpuTurn()) lessonTimer = setTimeout(() => { lesson.cpu(); stepLesson() }, 950)
}
function endLesson() {
  clearTimeout(lessonTimer)
  lesson = undefined
  data = view = null
}
function send(type, value, fields) {
  if (lesson) {
    if (type === 'call') lesson.call(value.call)
    if (type === 'play') lesson.play(value)
    if (type === 'call' || type === 'play') return stepLesson()
    endLesson()
  }
  if (!ready || socket.readyState !== 1) {
    // Keep a choice made on the home page while the server is still waking up.
    if (!data && ['practice', 'create', 'join', 'resume'].includes(type)) {
      queued = [type, value, fields]
      clearTimeout(messageTimer)
      $('#toast').textContent = 'Connecting…'
      return
    }
    return toast('Reconnecting…')
  }
  socket.send(JSON.stringify({ type, value, version: data?.version, ...fields }))
}
// Other people are still playing this game, so leaving it by accident would hold them up.
const othersPlaying = () => Boolean(data?.view && !lesson && !data.archive && data.view.phase !== 'over' &&
  data.players.some((p, i) => i !== data.seat && !p.level && p.online))
let leave
function beforeLeaving(go) {
  if (!othersPlaying()) return go()
  leave = go
  dialog('Leave this game?', `<p>The others will be left waiting for you. To come back, open this table’s link again.</p>
    <div class="leave-choices"><button class="gold" data-do="close">Keep playing</button><button class="outline" data-do="leave-game">Leave</button></div>`)
}
// The choice for the next quick start. In a room the host decides instead.
const wantsAnalysis = () => localStorage.coach === 'on' && !wantsHiddenTrump()
const practiceSetup = () => ({ name, icon: lastIcon(), coach: wantsAnalysis(), extra: wantsExtra(), hiddenTrump: wantsHiddenTrump(), deck: quickDeck(), cpus: cpuSetup() })
function savedRoom() {
  let local
  try { local = JSON.parse(localStorage.getItem(recentRoomInfoKey)) } catch {}
  const code = accountRoom?.code || localStorage.getItem(recentRoomKey)
  if (!code || !/^[A-Z2-9]{6}$/.test(code)) return null
  const token = local?.code === code ? local.token : undefined
  const details = accountRoom || (local?.code === code ? local : {})
  return { ...details, code, token }
}
function roundSteps(round, { rounds, sizes }) {
  // Tables remembered from before round orders have no list. Their rounds counted down.
  const heights = sizes ?? Array.from({ length: rounds }, (_, i) => rounds - i)
  const most = Math.max(...heights)
  return `<span class="continue-steps ${rounds > 26 ? 'many' : ''}" aria-hidden="true">${heights.map((height, i) => `<i class="${i < round - 1 ? 'past' : i === round - 1 ? 'now' : ''}" style="--h:${height / most}"></i>`).join('')}</span>`
}
let dailyHistory
function guestDaily(day) {
  try {
    const played = JSON.parse(localStorage.getItem('bridge.dailyGuest'))
    return !signedIn && played?.day === day && Number.isFinite(played.score) ? played : null
  } catch { return null }
}
function dailyLine() {
  const left = Math.ceil((86400000 - (Date.now() % 86400000)) / 60000)
  const next = `${left >= 60 ? Math.floor(left / 60) + 'h ' : ''}${left % 60}m`
  const today = dailyHistory?.days.find(({ day }) => day === new Date().toISOString().slice(0, 10))
  if (today) return `${today.score.toFixed(1)}% · ${ordinal(today.rank)}/${today.players} · Next in ${next}`
  const guest = guestDaily(new Date().toISOString().slice(0, 10))
  if (guest) return `${guest.score.toFixed(1)}% · Next in ${next}`
  const day = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  return `${dailyHistory?.streak ? dailyHistory.streak + '-day streak' : day} · New hands in ${next}`
}
async function loadDailyHistory() {
  if (!signedIn) {
    const line = $('.home-daily small')
    if (line) line.textContent = dailyLine()
    return
  }
  try {
    const response = await fetch('/api/daily/history', { cache: 'no-store' })
    if (!response.ok) return
    dailyHistory = await response.json()
    const line = $('.home-daily small')
    if (line) line.textContent = dailyLine()
  } catch {}
}
$('#daily-game').addEventListener('close', () => { if ($('.home')) void loadDailyHistory() })
function homeActions() {
  const room = savedRoom()
  const playing = room && Number.isInteger(room.round)
  const summary = !room || !Number.isInteger(room.players)
    ? 'Return to your table'
    : `${countText(room.players, 'player')} · ${!playing ? 'In lobby' : room.round > room.rounds ? 'Playoff' : `Round ${room.round} of ${room.rounds}`}`
  return `${room ? `<button class="gold home-main" data-do="continue"><span><b>Continue game</b><small>${escape(summary)}</small></span>${playing && room.round <= room.rounds ? roundSteps(room.round, room) : icon('right')}</button>` : ''}
    <div class="home-quick"><button class="${room ? 'home-second' : 'gold'} home-main" data-do="practice"><span><b>Quick start</b><small>${setupText(cpuSetup())} · <i>${wantsHiddenTrump() ? 'Hidden trump' : 'Live analysis ' + (wantsAnalysis() ? 'on' : 'off')}</i></small></span>${icon('right')}</button>
    <button class="home-setup" data-do="setup" aria-label="Quick start options" title="Quick start options">${icon('sliders')}</button></div>
    <div class="home-pair">
      <button data-do="new">${icon('group')}<b>Create room</b></button>
      <button data-do="join">${icon('join')}<b>Join room</b></button>
    </div>
    <button class="home-daily" data-do="daily"><span><b>Daily Bid</b><small>${dailyLine()}</small></span>
      <span class="home-week" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</span></button>
    ${room || signedIn || localStorage['bridge.played'] ? '' : '<button class="plain home-first" data-do="first-hand">New here? Play a practice hand</button>'}`
}
function home() {
  document.body.classList.add('at-home')
  const actions = $('#home-actions')
  if (actions) {
    // The connection, sign-in and saved game each arrive on their own after the page opens. Only the
    // first drawing gets the entrance animation, or the buttons would seem to reload every time.
    const next = document.createElement('div')
    next.innerHTML = homeActions()
    if (next.innerHTML === actions.innerHTML) return
    actions.classList.add('settled')
    actions.replaceChildren(...next.childNodes)
    return
  }
  const letters = (word, start) => `<span class="home-word">${[...word].map((c, i) => `<i style="--i:${start + i}">${c}</i>`).join('')}</span>`
  root.innerHTML = `<div class="home">
    <h2 class="home-title" aria-label="Diminishing Bridge"><span aria-hidden="true">${letters('Diminishing', 0)} ${letters('Bridge', 11)}</span></h2>
    <div class="home-actions" id="home-actions">${homeActions()}</div>
    <section class="home-table" aria-label="Example game with live win chances">${sceneMarkup}</section>
  </div>`
  startScene($('.home-table'))
}
// A table opened from the homepage gets its own step, so Back returns there.
function openTable(code) {
  const step = getCode() || history.state?.lesson ? 'replaceState' : 'pushState'
  history[step](null, '', '/?room=' + code)
}
addEventListener('popstate', () => {
  // The practice hand has no table to leave. Anything else loads the page it went back to.
  if (!lesson) return location.reload()
  endLesson()
  if (modal.open) modal.close()
  home()
})
// The host can start again while someone is still reviewing. The new game waits until they join it.
let waiting
const reviewing = () => review >= 0 || overall
const nextGame = document.body.appendChild(document.createElement('div'))
nextGame.id = 'next-game'
nextGame.setAttribute('role', 'status')
function showWaiting() {
  const text = waiting && (waiting.view ? 'The new game has started.' : 'The host is setting up a new game.')
  if (nextGame.dataset.text === (text ?? '')) return
  nextGame.dataset.text = text ?? ''
  nextGame.innerHTML = text ? `<span>${text}</span><button class="gold" data-do="join-next">Join</button>` : ''
}
function joinNext() {
  const next = waiting
  waiting = undefined
  showWaiting()
  review = -1
  overall = false
  if (modal.open) modal.close()
  receive(next)
}
let restored = false
// Runs once per page, so finishing a game never opens its review by itself.
function restoreReview() {
  if (restored) return
  restored = true
  if (!data.history?.length) return
  const place = readPlace(reviewId(data, archiveId), data.history.length)
  if (!place && !data.archive) return
  if (place && !place.open) return
  mobilePanel = 'recap'
  setCoach(true)
  if (data.view.team && !place) review = playerMoves(data.history, data.seat)[0].index
  else if (!place || place.overall) overall = true
  else {
    review = place.index
    section = place.section
    analyzeEveryone()
  }
}
function connect() {
  ready = false
  socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host)
  // An attempt made while the host wakes can get stuck. Once the site answers, start a new one.
  const attempt = socket
  const stuck = setTimeout(async () => {
    await wakeFetch('/api/config').catch(() => {})
    setTimeout(() => { if (attempt.readyState === 0) attempt.close() }, 1500)
  }, 3000)
  socket.onopen = async () => {
    clearTimeout(stuck)
    reconnect.opened()
    await identityReady
    // Until here a choice waits in the queue. Sent any earlier, it would be followed by a second resume.
    ready = true
    const code = getCode()
    const token = sessionStorage['seat-' + code]
    // A saved game stays on screen until the player starts something else.
    if (data?.archive) return
    if (code) queued = undefined
    if (code && (token || signedIn)) send('resume', null, { code, token })
    else if (code) showJoin(code)
    else {
      if (!lesson) home()
      if (queued) {
        toast('')
        send(...queued)
        queued = undefined
      }
      if (signedIn) {
        void loadDailyHistory()
        fetch('/api/rooms', { cache: 'no-store' }).then((response) => response.ok ? response.json() : [])
          .then((rooms) => {
            if (!getCode() && !data && rooms[0]?.code) {
              accountRoom = rooms[0]
              home()
            }
          }).catch(() => {})
      }
    }
  }
  socket.onmessage = ({ data: raw }) => {
    reconnect.use()
    const next = JSON.parse(raw)
    if (next.reaction) return showReaction(next.reaction)
    if (next.error) {
      if (next.expired) {
        if (signedIn && getCode() && !sessionStorage['seat-' + getCode()]) {
          showJoin(getCode())
          // Someone opening an invite never had a seat to lose.
          return next.unseated ? undefined : toast(next.error)
        }
        delete sessionStorage['seat-' + getCode()]
        accountRoom = null
        waiting = undefined
        showWaiting()
        if (localStorage.getItem(recentRoomKey) === getCode()) localStorage.removeItem(recentRoomKey)
        data = null
        setArt()
        history.replaceState(null, '', '/')
        modal.close()
        home()
      } else if (!data) showJoin(getCode() ?? triedCode)
      if (data && !next.expired) render()
      return toast(next.error)
    }
    if (waiting ? next.code === data.code : reviewing() && next.code === data?.code && data.view?.phase === 'over' && next.view?.phase !== 'over') {
      waiting = next
      sessionStorage['seat-' + next.code] = next.token
      return showWaiting()
    }
    waiting = undefined
    showWaiting()
    receive(next)
  }
  socket.onclose = ({ code, reason }) => {
    // Nobody has used this table or page for a while. It stays as it is, and resumes on the next touch.
    if (code === 4001 && reason === 'idle') return reconnect.rest()
    if (code === 4001 || code === 4002) {
      delete sessionStorage['seat-' + getCode()]
      waiting = undefined
      showWaiting()
      modal.close()
      root.innerHTML =
        '<p class="loading">This seat is no longer connected. <a href="/">Return home</a></p>'
      return
    }
    if (reconnect.closed() && !queued) toast('Connection lost. Reconnecting…')
  }
}
function showReaction({ code, player, kind, variant }) {
  const here = () => data?.code === code && !data.archive && review < 0 && !overall && ['play', 'trick', ...(data.view?.team ? ['round', 'over'] : [])].includes(data.view?.phase) && Boolean($('.stage'))
  const person = data?.players[player]
  if (!here() || !person) return
  const own = player === data.seat
  playReaction({ kind, variant, animal: iconFor(person).id, src: iconFor(person).src, name: own ? '' : person.name, team: data.players.map((p) => iconFor(p).src), at: player }, Math.min(data.view.glow ? landing + glowTimes[data.view.glow] : 500, motionLeft()), here)
}
function judgeOwn(before, next) {
  const choice = next.extra && !next.view?.secret && ownChoice(before, next.view)
  if (choice) judge(choice, (verdict) => {
    if (data?.code === next.code && !data.archive && ready) send('judged', verdict)
  })
}
function analyzeGame() {
  // The end of a hidden trump game tells which suit each round had. Its review uses it throughout.
  if (data.view?.secret && data.history)
    for (const { before } of data.history) before.trump = data.results[before.round - 1].trump
  // The models assume everyone plays to win alone, so a collaborative review only replays the moves.
  if (data.view?.team && data.view.phase === 'over') return
  syncOpportunities(data)
  syncAnalysis(data)
}
function receive(next) {
  if (next.code !== data?.code || next.view?.round !== data?.view?.round) {
    bid = 0
    preview = undefined
    review = -1
    overall = false
    mobilePanel = 'coach'
    // Help, records, sign-in and a new game being set up have nothing to do with the round, so they stay open.
    // Arriving at another table is different, because these forms are how someone gets there.
    const same = next.code === data?.code
    if (!modal.querySelector('.help-tabs, #records, .account, .for-account, #identity-email, #identity-code' + (same ? ', #roomform, #quick-setup' : ''))) modal.close()
  }
  if (next.view && $('#access')) modal.close()
  if (next.view) localStorage['bridge.played'] = '1'
  const chosen = next.code === data?.code && next.version === data.version ? preview : undefined
  if (review < 0) queueMotion(data?.view, next.view, root)
  const before = next.code === data?.code ? data.view : undefined
  if (review < 0) playSound(soundFor(before, next.view, next.scores, next.seat))
  const ended = before && next.view?.phase === 'over' && before.phase !== 'over'
  const exact = before && next.view?.phase === 'round' && before.phase !== 'round' && next.view.me >= 0 && (next.view.team ? roundMade(next.view) : next.view.calls[next.view.me] === next.view.won[next.view.me])
  judgeOwn(before, next)
  if (data?.bidReveal?.first && before && !next.bidReveal && next.view?.phase === 'call' && next.view.turn === next.view.me) playSound('turn')
  // How a collaborative round ended is shown over its results.
  if ((next.view?.team ? ['call'] : ['round', 'over']).includes(next.view?.phase) || next.code !== data?.code) stopReactions()
  data = next
  setArt(data.deck)
  if (data.view?.phase !== 'over') setCoach(data.live)
  else if (!before) restoreReview()
  restored = true
  analyzeGame()
  preview = undefined
  sessionStorage['seat-' + data.code] = data.token
  if (data.view?.phase === 'over') {
    if (localStorage.getItem(recentRoomKey) === data.code) localStorage.removeItem(recentRoomKey)
    localStorage.removeItem(recentRoomInfoKey)
  } else {
    localStorage.setItem(recentRoomKey, data.code)
    localStorage.setItem(recentRoomInfoKey, JSON.stringify({ code: data.code, token: data.token, players: data.players.length,
      round: data.view?.round ?? null, rounds: data.view?.rounds ?? null, sizes: data.view?.sizes, phase: data.view?.phase ?? 'lobby' }))
  }
  if (getCode() !== data.code) openTable(data.code)
  const show = () => {
    leavingHome = false
    document.body.classList.remove('at-home')
    render()
    // Another player's icon or analysis switch should not clear a card chosen on a phone.
    if (smallScreen.matches && chosen !== undefined && isTurn()) selectCard(chosen)
    if (ended && (!data.view.team || (data.scores[0] && !data.extra))) burst($('.winner'), { count: 110 })
    else if (exact && !(data.view.team && data.extra)) burst($('.exact-stamp'), { count: 26, duration: 1500, power: 0.5 })
  }
  // A newer update can arrive before the transition draws. It uses the latest data.
  if (leavingHome) return
  leavingHome = Boolean($('.home') && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  // Resizing the window cancels the animation, but the table is still drawn.
  if (leavingHome) document.startViewTransition(show).ready.catch(() => {})
  else show()
}

const player = (i) => data.players[view.active[i]]
const playerName = (i) => escape(player(i).name)
const selfName = (i) => (view.active[i] === data.seat ? 'You' : playerName(i))
const title = (v) => (v.round > v.rounds ? 'Playoff ' + (v.round - v.rounds) : 'Round ' + v.round)
const tricksDone = (v) => (v.hidden ?? 0) + v.played.length / v.active.length
const isTurn = () => review < 0 && !data.bidReveal && !lesson?.state.waiting && view.phase === 'play' && view.turn === view.me
// Someone who left a finished game is not offline in its review or in a saved game.
const isAway = (p) => !p.level && !p.online && !data.archive && review < 0
const isCalling = () => view.phase === 'call' && view.me >= 0 && !view.called[view.me] && (!view.team || (view.turn === view.me && !spinning()))
// While the wheel spins, nothing else may say who it lands on.
const spinning = () => review < 0 && Boolean(data.bidReveal?.first) && view.phase === 'call'

// Decreasing games are the usual kind, so only the others point out where the next round goes.
function direction({ sizes, round, size }) {
  if (!sizes || orderOf(sizes) === 'down' || round >= sizes.length) return ''
  const up = sizes[round] > size
  return ` <i class="direction" role="img" aria-label="${up ? 'More' : 'Fewer'} cards next round" title="${up ? 'More' : 'Fewer'} cards next round">${up ? '↑' : '↓'}</i>`
}
function tableInfo() {
  return `<div class="tableinfo">
    <strong>${title(view)} ${view.round <= view.rounds ? `<span>of ${view.rounds}${direction(view)}</span>` : ''}</strong>
    <span class="divider"></span>
    <span>${icon('cards')}${countText(view.size, 'card')}${view.team ? '' : ' each'}</span>
    <span class="trump">${view.secret ? icon('lock') + 'Trump hidden' : icon('spade') + 'Spades trump'}</span>
    ${view.team && data.results.length ? `<span class="team-score">${icon('check')}${view.scores[0]}/${view.round - Number(!['round', 'over'].includes(view.phase))} made</span>` : ''}
  </div>`
}
function fan(count) {
  const n = Math.min(7, count)
  return `<div class="fan" role="img" aria-label="${count} cards">${Array.from({ length: n }, (_, i) => {
    const r = i - (n - 1) / 2
    return `<img alt="" src="${backFile()}" style="--i:${r};--dy:${r * r * 0.85}px">`
  }).join('')}</div>`
}
// On phones a full table sits in rows above the cards: two columns for an even number of
// opponents, three for an odd number with only the top row using the middle.
// On a phone held sideways, players sit down both sides and leave the middle for the cards.
function sideSpot(j, n) {
  const left = Math.ceil(n / 2)
  return j < left ? { side: 0, level: left - 1 - j } : { side: 1, level: j - left }
}
function phoneSpot(j, n) {
  if (n < 4) return { x: [[50], [27, 73], [20.5, 50, 79.5]][n - 1][j], row: 0 }
  // Nine fill a square. Each column starts beside the end of the last, so turns stay adjacent.
  if (n === 9) {
    const column = Math.floor(j / 3)
    return { x: [17, 50, 83][column], row: column === 1 ? j - 3 : 2 - (j % 3) }
  }
  const rows = Math.floor(n / 2)
  const side = n % 2 ? 17 : 26.5
  if (n % 2 && j === rows) return { x: 50, row: 0 }
  return j < rows ? { x: side, row: rows - 1 - j } : { x: 100 - side, row: j - (n - rows) }
}
function badge(i) {
  const { phase, calls, called, won } = tableView
  // A reviewed bid is shown as made, like the headline above it.
  const made = review >= 0 && i === view.me ? data.history[review].action : calls[i]
  const status =
    isAway(player(i))
      ? 'Offline'
      : phase === 'call'
        ? called[i] || made !== null
          ? `<span class="ready">Called ${made ?? icon('check')}</span>`
          : tableView.team && tableView.turn !== i ? 'Waiting' : 'Calling…'
        : tableView.team && won[i] === calls[i] ? `<span class="ready">${won[i]} / ${calls[i]}<span class="unit"> tricks</span></span>`
        : won[i] + ' / ' + calls[i] + '<span class="unit"> tricks</span>'
  return `${avatar(player(i))}<div><strong>${selfName(i)}</strong><small>${status}</small></div>${tableView.team ? '' : `<span class="points"><b>${liveScores(tableView)[i]}</b><small>pts</small></span>`}`
}
function seat(i, pos, phone) {
  const p = player(i)
  const { turn, trick, size } = tableView
  const count = size - tricksDone(tableView) - Number(trick.some((t) => t.seat === i))
  const active = turn === i
  const analyzing =
    review < 0 && p.live && view.active[i] !== data.seat && data.players.filter((other) => !other.level).length > 1
  return `<div data-seat="${i}" class="seat ${active ? 'active' : ''}" style="left:${pos[0]}%;top:${pos[1]}%;--pos:${pos[0]}%;--phone-x:${phone.x}%;--row:${phone.row};--side:${phone.side};--level:${phone.level}">
    ${fan(count)}
    <div class="badge">${analyzing ? `<span class="analyzing" role="img" aria-label="Live analysis on" title="Live analysis on">${icon('activity')}</span>` : ''}${badge(i)}</div>
  </div>`
}
// The player's own bubble sits on the rail below their hand.
const ownSeat = () => view.me < 0 ? '' :
  `<div data-seat="${view.me}" class="own-seat ${tableView.turn === view.me ? 'active' : ''}"><div class="badge">${badge(view.me)}</div></div>`

function seats() {
  const count = view.active.length
  const players = []
  const locations = {
    1: [[50, 11]],
    2: [
      [18, 36],
      [82, 36],
    ],
    3: [
      [13, 44],
      [50, 11],
      [87, 44],
    ],
    4: [
      [12, 50],
      [32, 13],
      [68, 13],
      [88, 50],
    ],
    5: [
      [11, 53],
      [21, 23],
      [50, 9],
      [79, 23],
      [89, 53],
    ],
    6: [
      [11, 55],
      [17, 28],
      [38, 11],
      [62, 11],
      [83, 28],
      [89, 55],
    ],
    7: [
      [11, 59],
      [12, 34],
      [29, 14],
      [50, 8],
      [71, 14],
      [88, 34],
      [89, 59],
    ],
    8: [
      [10, 61],
      [11, 37],
      [22, 18],
      [40, 9],
      [60, 9],
      [78, 18],
      [89, 37],
      [90, 61],
    ],
    9: [
      [9, 63],
      [10, 42],
      [15, 23],
      [31, 11],
      [50, 8],
      [69, 11],
      [85, 23],
      [90, 42],
      [91, 63],
    ],
  }
  const n = view.me < 0 ? count : count - 1
  const coords = locations[n]
  for (let j = 0; j < n; j++) players.push(seat((view.me + j + 1) % count, coords[j], { ...phoneSpot(j, n), ...sideSpot(j, n) }))
  return players.join('')
}
function cardImage(c) {
  return `<img class="card" src="${file(c)}" alt="${label(c)}" draggable="false" decoding="sync">`
}
function hand() {
  const cards = rankOrder(tableView.hand)
  const valid = legal(cards, view.trick)
  const dense = cards.length > 14
  const lines = dense
    ? [cards.slice(0, Math.ceil(cards.length / 2)), cards.slice(Math.ceil(cards.length / 2))]
    : [cards]
  return `<div class="hand ${dense ? 'dense' : ''}">${lines
    .map((line) => {
      const n = line.length
      return `<div class="line" style="--n:${n}">${line
        .map((card, i) => {
          const x = i - (n - 1) / 2
          const enabled = isTurn() && valid.includes(card)
          const marked = review >= 0 && view.phase === 'play' && card === data.history[review].action
          return `<button data-do="play" data-id="${card}" aria-label="Play ${label(card)}" ${enabled ? '' : 'disabled'}
        class="held ${isTurn() && !enabled ? 'illegal' : ''} ${marked ? 'marked' : ''}"
        style="--x:${x};--curve:${x * x}">${cardImage(card)}</button>`
        })
        .join('')}</div>`
    })
    .join('')}</div>`
}

const outline = { far: 2, near: 1.5, line: 1, spark: 1 }
const trumpGlow = `<svg class="trump-glow" viewBox="0 0 100 140" aria-hidden="true">${Object.entries(outline).map(([name, out]) => `<rect class="glow-${name}" x="-${out}" y="-${out}" width="${100 + 2 * out}" height="${140 + 2 * out}" rx="${5 + out}" pathLength="1"/>`).join('')}</svg>`
const shownTrump = () => (review >= 0 && view.secret ? ' · Trump ' + '♦♣♥♠'[view.trump] : '')
function center() {
  const { phase, me, calls, turn, trick, won, size } = tableView
  if (phase === 'call') {
    const left = unclaimed(tableView)
    const open = `<p class="unclaimed">${left} of ${countText(size, 'trick')} unclaimed</p>`
    if (review >= 0 && view.team)
      return `<div class="call"><h2>${selfName(me)} ${data.history[review].given ? 'got the remaining' : 'called'} ${data.history[review].action}</h2>${open}${view.secret ? `<p>${title(view)}${shownTrump()}</p>` : ''}</div>`
    if (spinning()) return firstWheel(view, selfName, (i) => avatar(player(i)), data.bidReveal)
    if (view.team && !isCalling())
      return `<div class="call"><h2>${selfName(turn)} is calling</h2>${open}</div>`
    const most = view.team ? left : size
    if (review >= 0)
      return `<div class="call"><h2>${selfName(me)} called ${data.history[review].action}</h2>${view.secret ? `<p>${title(view)}${shownTrump()}</p>` : ''}</div>`
    if (isCalling())
      return `<div class="call">
      <div class="flourish">◆</div>
      <h2>Make your call</h2>${view.team ? open : '<p>How many tricks will you win?</p>'}
      <div class="actions"><div class="stepper">
        <button data-do="minus" aria-label="Decrease call" ${bid === 0 ? 'disabled' : ''}>${icon('minus')}</button>
        <output>${bid}</output>
        <button data-do="plus" aria-label="Increase call" ${bid === most ? 'disabled' : ''}>${icon('plus')}</button>
      </div><button class="gold" data-do="lock">${icon('lock')}Lock call</button></div>
    </div>`
    return `<div class="call"><h2>${me < 0 ? 'Playoff' : 'You called ' + calls[me]}</h2><p>Waiting for calls…</p></div>`
  }
  const status =
    phase === 'trick'
      ? view.team && won[turn] > calls[turn] ? selfName(turn) + ' went over' : selfName(turn) + ' won the trick'
      : isTurn()
        ? trick.length && view.hand.some((c) => suit(c) === suit(trick[0].card))
          ? 'Follow ' + ['diamonds', 'clubs', 'hearts', 'spades'][suit(trick[0].card)]
          : trick.length
            ? 'Play any card'
            : 'Your lead'
        : review >= 0
          ? selfName(me) + ' played ' + label(data.history[review].action)
          : lesson && turn === me ? 'Your lead' : selfName(turn) + ' to play'
  // With the suit still hidden, only a finished trick shows who is winning.
  const best = !trick.length || (view.secret && phase !== 'trick' && tableView.trump === null) ? null : winner(trick, tableView.trump)
  const glowing = view.secret && phase === 'trick' && suit(best.card) === tableView.trump && suit(trick[0].card) !== tableView.trump
  return `<div class="plays">
    <div class="tricklabel">Trick ${tricksDone(view) + 1} of ${size}${shownTrump()}</div>
    <div class="pile" style="--count:${trick.length};--columns:${trick.length > 5 ? Math.ceil(trick.length / 2) : Math.max(1, trick.length)}">
      ${trick.map(({ seat, card }) => `<div data-seat="${seat}" data-card="${card}" class="played ${seat !== best?.seat ? '' : glowing ? 'trumped' : 'winning'}">${cardImage(card)}${glowing && seat === best.seat ? trumpGlow : ''}<small>${selfName(seat)}</small></div>`).join('') || icon(view.secret ? 'lock' : 'spade')}
    </div><h2 aria-live="polite">${status}</h2>
    ${review < 0 && me >= 0 ? `<small>You’ve won ${won[me]} of ${calls[me]} called</small>` : ''}
  </div>`
}

function panelPicker() {
  const panels =
    review >= 0
      ? { recap: 'Review', coach: 'Analysis', board: 'Scores' }
      : { coach: 'Live analysis', board: 'Scores' }
  return `<div class="review-sections panel-picker" role="group" aria-label="Table panels">
    ${Object.entries(panels)
      .map(
        ([id, name]) =>
          `<button data-do="panel" data-panel="${id}" aria-pressed="${mobilePanel === id}">${name}</button>`,
      )
      .join('')}
  </div>`
}

function board() {
  const { active, phase, calls, won, called } = tableView
  if (view.team)
    return `<section class="panel board">
    <div class="paneltitle"><h2>${icon('group')}Table</h2><button class="plain" aria-label="Every round" data-do="scores">${icon('expand')}</button></div>
    <table><thead><tr><th>Player</th><th>Call</th><th>Won</th></tr></thead><tbody>${active.map((_, i) => {
      const p = player(i)
      return `<tr class="${i === view.me ? 'you' : ''}"><td><button class="identity player-link" data-do="profile" data-id="${i}" aria-label="View ${view.active[i] === data.seat ? 'your' : selfName(i)} rounds">${avatar(p)}<span><strong>${selfName(i)}</strong><small>${isAway(p) ? 'Offline' : phase === 'call' && tableView.turn === i ? 'Calling…' : 'Human'}</small></span></button></td>
      <td>${calls[i] ?? '–'}</td><td>${phase === 'call' ? '–' : won[i]}</td></tr>`
    }).join('')}</tbody></table></section>`
  const scores = liveScores(tableView)
  if (review < 0 && (phase === 'over' || active.length < data.players.length)) {
    const rows = data.players.map((p, seat) => ({ p, seat, i: active.indexOf(seat) }))
      .map((row) => ({ ...row, score: row.i < 0 ? data.scores[row.seat] : scores[row.i] }))
      .sort((a, b) => b.score - a.score || a.seat - b.seat)
    return `<section class="panel board">
      <div class="paneltitle"><h2>${icon('trophy')}Scoreboard</h2><button class="plain" aria-label="Full scoreboard" data-do="scores">${icon('expand')}</button></div>
      <table><thead><tr><th>Player</th><th>Call</th><th>Won</th><th>Score</th></tr></thead><tbody>
      ${rows.map(({ p, seat, i, score }) => {
        const name = seat === data.seat ? 'You' : escape(p.name)
        const tag = i >= 0 && playerTags(view.profiles?.[i], timing[i])[0]
        const identity = `${avatar(p)}<span><strong>${name}</strong><small>${tag ? escape(tag.label) : i < 0 ? 'Not in playoff' : p.level ? escape(p.level) + ' CPU' : isAway(p) ? 'Offline' : 'Human'}</small></span>`
        return `<tr class="${seat === data.seat ? 'you' : ''}"><td>${i < 0 ? `<div class="identity">${identity}</div>` : `<button class="identity player-link" data-do="profile" data-id="${i}" aria-label="View ${name} profile">${identity}</button>`}</td>
          <td>${i < 0 ? '–' : calls[i] ?? (called[i] ? icon('lock') : '–')}</td><td>${i < 0 || phase === 'call' ? '–' : won[i]}</td><td>${score}</td></tr>`
      }).join('')}</tbody></table></section>`
  }
  const current = active.map((_, i) => i).sort((a, b) => scores[b] - scores[a])
  return `<section class="panel board">
    <div class="paneltitle"><h2>${icon('trophy')}Scoreboard</h2><button class="plain" aria-label="Full scoreboard" data-do="scores">${icon('expand')}</button></div>
    <table><thead><tr><th>Player</th><th>Call</th><th>Won</th><th>Score</th></tr></thead>
    <tbody>${current
      .map((i) => {
        const p = player(i)
        const tag = playerTags(view.profiles?.[i], timing[i])[0]
        return `<tr class="${i === view.me ? 'you' : ''}">
      <td><button class="identity player-link" data-do="profile" data-id="${i}" aria-label="View ${view.active[i] === data.seat ? 'your' : selfName(i)} profile">${avatar(p)}<span><strong>${selfName(i)}</strong>
      ${tag ? `<small class="tendency" title="${tag.detail}">${tag.label}</small>` : `<small>${p.level ? p.level + ' CPU' : isAway(p) ? 'Offline' : i === view.me || !p.online ? 'Human' : 'Online'}</small>`}</span></button></td>
      <td>${calls[i] ?? (called[i] ? icon('lock') : '–')}</td>
      <td>${phase === 'call' ? '–' : won[i]}</td><td>${scores[i]}</td></tr>`
      })
      .join('')}</tbody></table></section>`
}

function selectCard(value) {
  preview = value
  for (const card of root.querySelectorAll('.held:enabled'))
    card.setAttribute('aria-pressed', String(preview === Number(card.dataset.id)))
  const confirm = $('.tap-play button')
  confirm.disabled = false
  confirm.textContent = 'Play ' + label(preview)
  $('.tap-play span').textContent = 'Tap card again or board to play'
  refreshCoach()
}

function refreshCoach() {
  if (!$('#coach')) return stopCoach()
  const tapHint = smallScreen.matches && preview !== undefined && isTurn() && $('.tap-play span')
  if (tapHint) tapHint.textContent = 'Tap card again or board to play'
  const choice = review >= 0 ? data.history[review].action : view.phase === 'call' ? bid : preview
  $('#coach').innerHTML = coachPanel(
    {
      // All hands is only offered to the site's creator once a game is under review.
      view: review >= 0 && !data.creator ? { ...view, known: undefined } : view,
      timing,
      choice,
      review: review >= 0,
      onEstimate: (win, exact) => {
        if (tapHint) tapHint.textContent = 'Tap again to play · Win ' + win + ' · Exact ' + exact
      },
      onGrade: (stats, action) => updateGrade(review, stats, action, view),
    },
    refreshCoach,
  )
  markCards($('.hand'), motionLeft())
  const details = $('#comparison')
  if (modal.open && details) {
    const html = comparison(
      view.active.map((_, i) => selfName(i)),
      details.dataset.section,
    )
    if (!html) return modal.close()
    const focused = details.contains(document.activeElement)
      ? document.activeElement.dataset.id
      : undefined
    const offsets = Array.from(details.querySelectorAll('.scroll'), (table) => table.scrollLeft)
    details.innerHTML = html
    details.querySelectorAll('.scroll').forEach((table, i) => {
      table.scrollLeft = offsets[i] ?? 0
    })
    if (focused !== undefined)
      details.querySelector('[data-id="' + focused + '"]')?.focus({ preventScroll: true })
  }
}

function lessonStrip() {
  const { state } = lesson
  if (state.phase === 'round') return ''
  const [heading, text] = lessonNote(state)
  return `<section class="lesson-note" aria-live="polite"><div>${heading ? `<b>${heading}</b>` : ''}<p>${text}</p></div>
    ${state.waiting ? '<button class="gold" data-do="lesson-next">Continue</button>' : ''}
    <button class="plain" data-do="leave-lesson" aria-label="Leave practice hand" title="Leave">${icon('x')}</button></section>`
}
function render() {
  if (!data) return
  if (data.history?.length && data.view.phase === 'over')
    savePlace(reviewId(data, archiveId), { open: reviewing(), overall, index: review, section })
  if (overall) {
    nav = null
    view = tableView = data.view
    stopCoach()
    renderReview(data, null, escape)
    return renderOverview(root, data, { avatar, escape, tabs: reviewTabs(data, undefined, { avatar, escape }) })
  }
  closeOverview()
  nav = review >= 0 ? navigation(data.history, review, section) : null
  if (nav) review = nav.current.index
  view = nav ? nav.current.move.before : data.view
  const reviewingPlay = nav && view.phase === 'play'
  tableView = reviewingPlay && showCompleted ? completedTrick(data.history, review) : view
  if (view && spinning()) tableView = { ...view, turn: null }
  if (!view) {
    stopCoach()
    lobby()
    return renderReview(data, null, escape)
  }
  timing = playerTiming(view, data.results)
  const profile = modal.open && $('#player-history')
  if (profile) {
    const strips = profile.querySelector('.timelines')
    const left = strips?.scrollLeft,
      top = strips?.scrollTop
    profile.innerHTML = profileDetails(Number(profile.dataset.id))
    const next = profile.querySelector('.timelines')
    if (strips && next) {
      next.scrollLeft = left
      next.scrollTop = top
    }
  }
  const finished = ['round', 'over'].includes(view.phase)
  const away = data.players.findIndex((p) => !p.level && !p.online)
  const practice = data.players.filter((p) => !p.level).length === 1
  const plain = review < 0 && data.withoutAnalysis
  // Live analysis has nothing to say between rounds, so a phone goes straight to the scores.
  const resting = review < 0 && finished
  const others = view.active.length - (view.me < 0 ? 0 : 1)
  const graded = nav && !view.team
  root.innerHTML = `${nav ? reviewTabs(data, nav.seat, { avatar, escape }) : ''}<div class="layout ${lesson ? 'solo' : ''}"><div class="game">
    ${nav ? reviewTools(nav) : lesson ? lessonStrip() : tableInfo()}
    <section class="stage ${isTurn() || isCalling() ? 'my-turn' : ''} ${view.active.length > 4 ? 'crowd' : ''} ${view.active.length > 5 ? 'many' : ''} ${view.hand.length > 14 ? 'deep' : ''} ${review >= 0 ? 'reviewing' : ''} ${others % 2 && others > 1 ? 'narrow-seats' : ''} ${others > 7 ? 'packed' : ''} ${view.active.length > 7 ? 'two-rows' : ''}" style="--rows:${others === 9 ? 3 : Math.floor(others / 2)};--levels:${Math.ceil(others / 2)};--lines:${view.active.length > 5 ? 2 : 1};--across:${view.active.length > 5 ? Math.ceil(view.active.length / 2) : view.active.length}">
      <div class="felt"></div>
      ${finished ? (lesson ? lessonResult(lesson.state) : results()) : seats() + center() + hand() + ownSeat()}
      ${!nav && data.bidReveal && view.phase === 'play' ? bidReveal(view, data.players, data.seat, escape, data.bidReveal) : ''}
    </section>
    ${isTurn() ? '<div class="tap-play"><span>Tap a card to select</span><button class="gold" data-do="confirm-play" disabled>Play card</button></div>' : ''}
    <div class="footer">
      ${
        reviewingPlay
          ? `<div class="review-sections trick-switch" role="group" aria-label="Trick view">
            <button data-do="trick-view" data-id="0" aria-pressed="${!showCompleted}">Before play</button>
            <button data-do="trick-view" data-id="1" aria-pressed="${showCompleted}">Completed trick</button>
          </div>`
          : `<span><i class="dot"></i>${review >= 0 ? 'Game review' : lesson ? 'Practice hand' : practice ? 'Practice table' : 'Table ' + data.code}${review < 0 && view.known && !practice ? ' · All Hands' : ''}</span>`
      }
      ${away >= 0 && data.host && review < 0 && !view.team ? `<button class="plain" data-do="replace" data-id="${away}">Replace offline player with CPU</button>` : ''}
      <button class="plain" data-do="history">${icon('history')}Trick history</button>
      ${review < 0 ? `<button class="plain sound-toggle" data-do="sound" aria-label="Sound and vibration" title="Sound and vibration" aria-pressed="${soundOn()}">${icon(soundOn() ? 'sound' : 'mute')}</button>` : ''}
      ${fixedColors() ? '' : `<button class="plain deck-toggle" data-do="deck" aria-label="Four-color deck" title="Four-color deck" aria-pressed="${deckStyle() === 'four'}"><i>♦</i><i>♣</i><i>♥</i><i>♠</i></button>`}
    </div>
  </div>${lesson ? '' : `<aside data-panel="${plain || resting || view.team ? 'board' : mobilePanel}">${plain || resting || view.team ? '' : panelPicker()}${graded ? '<section id="recap" class="panel"></section>' : board()}${plain || view.team ? '' : '<section class="panel" id="coach"></section>'}${graded ? board() : ''}</aside>`}</div>`
  if (nav) {
    const tabs = $('.review-tab-list')
    const tab = tabs.querySelector('[aria-current="page"]')
    tabs.scrollLeft = tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2
    const strip = $('.round-moves')
    const selected = strip.querySelector('[aria-current="step"]')
    strip.scrollLeft = selected.offsetLeft - (strip.clientWidth - selected.offsetWidth) / 2
  }
  renderReview(data, nav, escape)
  refreshCoach()
  if (!nav) playMotion(root)
  showTurn()
}

// Phones and tablets have a share sheet that people already use for links.
const canShare = () => Boolean(navigator.share && matchMedia('(pointer: coarse)').matches)

let advancedOpen = false
// The lobby is redrawn whenever the table changes, so the chosen CPU type is kept here.
let cpuLevel = 'Medium'
document.addEventListener('toggle', (event) => {
  if (event.target.matches?.('.lobby .advanced')) advancedOpen = event.target.open
}, true)
// Opening it in the options can push the button that deals out of view.
document.addEventListener('click', (event) => {
  if (event.target.closest('#quick-setup summary')) setTimeout(() => $('[data-do=setup-start]')?.scrollIntoView({ block: 'nearest' }))
})
function accessPanel() {
  const toggle = (action, label, p, i, on, disabled) =>
    `<span><button role="switch" aria-label="${label} for ${escape(p.name)}" aria-checked="${on}" data-do="${action}" data-id="${i}" ${disabled ? 'disabled' : ''}><i></i></button></span>`
  return `<div id="access">${data.allowAllHands ? '<div class="access-head" aria-hidden="true"><span>Live analysis</span><span>All Hands</span></div>' : ''}
    ${data.players.map((p, i) => (p.level ? '' : `<div class="member">${avatar(p)}<strong>${escape(p.name)}</strong>${toggle('analysis', 'Live analysis', p, i, p.analysis !== false)}${data.allowAllHands ? toggle('allHands', 'All Hands', p, i, Boolean(p.allHands), p.analysis === false) : ''}</div>`)).join('')}
    ${data.allowAllHands ? '<p>All Hands lets a player see every card during play.</p>' : ''}</div>`
}
function lobby() {
  if (modal.open && $('#access')) {
    if (data.host) $('#access').outerHTML = accessPanel()
    else modal.close()
  }
  const { code, players, host } = data
  const { analysis, allHands } = players[data.seat]
  const allowed = players.filter((p) => !p.level && p.analysis).length
  root.innerHTML = `<section class="panel lobby">
    <h2>Table lobby</h2>
    <button class="outline copy" data-do="copy">Table ${code} ${canShare() ? icon('share') + ' Share invite' : icon('copy') + ' Copy invite link'}</button>
    <div class="lobby-tools"><button class="outline" data-do="icons">Change icon</button>
    ${host ? `<button class="outline" data-do="access" ${data.hiddenTrump || data.team ? 'disabled' : ''}>Live analysis · ${allowed ? allowed + ' on' : 'Off'}</button>` : `<span>${!analysis ? 'Live analysis off' : allHands ? 'Live analysis and All Hands on' : 'Live analysis on'}</span>`}</div>
    ${host || data.team ? `<div class="team-choice">${host ? `<div class="review-sections" role="group" aria-label="Game mode"><button data-do="team" data-id="0" aria-pressed="${!data.team}">Competitive</button><button data-do="team" data-id="1" aria-pressed="${data.team}">Collaborative</button></div>` : '<b>Collaborative</b>'}<button class="plain" data-do="team-rules" aria-label="About collaborative games">${icon('info')}</button></div>` : ''}
    ${players
      .map(
        (p, i) => `<div class="member">${avatar(p)}<strong>${escape(p.name)}</strong>
    <span>${p.level ? p.level + ' CPU' : p.online ? (i === data.seat ? 'You' : 'Online') : 'Offline'}</span>
    ${host && i !== data.seat ? `<button class="plain" data-do="remove" data-id="${i}" aria-label="Remove player">${icon('x')}</button>` : ''}</div>`,
      )
      .join('')}
    ${
      host
        ? `${data.team ? '' : `<div class="addcpu"><select id="difficulty" aria-label="CPU difficulty">
    ${Object.keys(cpuProfiles)
      .map((level) => `<option value="${level}" ${level === cpuLevel ? 'selected' : ''}>${level === 'God' ? 'God mode ⚠' : level === 'Greedy' ? 'Greedy ⚠' : level}</option>`)
      .join('')}
    </select><button class="outline" data-do="cpu" ${players.length === 10 ? 'disabled' : ''}>${icon('plus')}Add CPU</button></div>
    <p class="profile-hint" id="profile-hint">${cpuProfiles[cpuLevel]}</p>`}
    <button class="gold full" data-do="start" ${players.length < 2 || players.some((p) => !p.online && !p.level) ? 'disabled' : ''}>Start game · ${players.length}/10 players</button>`
        : '<p>Waiting for the host to start…</p>'
    }
    ${host ? advanced(data, advancedOpen, orderChoice(data.order, players.length) + deckChoice(data.deck, data.ownDecks))
      : [data.order && data.order !== 'down' && 'Round order: ' + roundOrders[data.order].toLowerCase(), data.deck && (data.deck.key ? (data.deck.id === 'disney' ? 'Disney World deck' : 'Family travel deck') : tableDecks[data.deck.id] + ' deck'), data.hiddenTrump && 'Hidden trump on', data.extra && 'Extra animations on'].filter(Boolean).map((line) => `<p>${line}</p>`).join('')}
  </section>`
}

function moveMark({ place, moved }) {
  if (moved === null) return `<td class="place">${place}</td>`
  const text = moved ? `${moved > 0 ? 'Up' : 'Down'} ${countText(Math.abs(moved), 'place')}` : 'No change'
  return `<td class="place">${place}<i class="move ${moved > 0 ? 'up' : moved < 0 ? 'down' : ''}" role="img" aria-label="${text}" title="${text}"></i></td>`
}
const placeHead = '<th class="place" aria-label="Place"></th>'

// The whole table shares one result, so there are no places or points for each player.
function teamResults() {
  const { results, scores, players } = data
  const over = view.phase === 'over'
  const made = roundMade(view)
  const slip = view.won.findIndex((w, i) => w > view.calls[i])
  const latest = `<p class="${made ? 'exact-stamp' : 'team-lost'}">${made ? icon('check') + 'Everyone made it <b>+1</b>' : selfName(slip) + ' went over'}</p>`
  const table = `<table><thead><tr><th>Player</th><th>Call</th><th>Won</th></tr></thead><tbody>${view.active.map((seat, i) =>
    `<tr class="${seat === data.seat ? 'you' : ''}"><td>${selfName(i)}</td><td>${view.calls[i]}</td><td class="${i === slip ? 'over' : ''}">${view.won[i]}</td></tr>`).join('')}</tbody></table>`
  if (over)
    return `<div class="results team-results"><div class="winner"><div class="team-faces">${players.map(avatar).join('')}</div><h2>${scores[0]} of ${view.rounds} rounds made</h2></div>
      ${roundMarks(results, view.rounds)}
      <div class="result-actions"><button class="gold" data-do="review">Review game</button>${data.host ? '<button class="outline" data-do="rematch">Play again</button>' : ''}<button class="outline" data-do="share-result">Share result</button></div></div>`
  return `<div class="results round-results team-results"><h2>${title(view)} ${made ? 'made' : 'lost'}</h2>${latest}
    ${data.host ? `<button class="gold" data-do="next">Next round ${icon('right')}</button>` : 'Waiting for the host…'}
    ${roundMarks(results, view.rounds)}<div class="results-table">${table}</div></div>`
}
function results() {
  if (view.team) return teamResults()
  const over = view.phase === 'over'
  const latest = data.results.at(-1)
  const moves = movement(data.scores, data.results)
  if (over) {
    const final = standings(data.players, data.scores, latest)
    const name = (row) => row.seat === data.seat ? 'You' : escape(row.player.name)
    const winner = final[0]
    const mysteries = data.players.filter((p) => p.revealedProfile)
    return `<div class="results"><div class="winner">${avatar(winner.player)}<h2>${name(winner)} ${winner.seat === data.seat ? 'win' : 'wins'}!</h2></div>
      <div class="result-actions"><button class="gold" data-do="review">Review game</button>${data.host ? '<button class="outline" data-do="rematch">Play again</button>' : ''}<button class="outline" data-do="share-result">Share result</button></div>
      <table><thead><tr>${placeHead}<th>Player</th><th>Call</th><th>Won</th><th>Points</th><th>Total</th></tr></thead>
      <tbody>${final.map((row) => `<tr class="${row.seat === data.seat ? 'you' : ''}">${moveMark(moves[row.seat])}<td>${name(row)}</td><td>${row.call ?? '–'}</td><td>${row.won ?? '–'}</td><td>${row.earned === null ? '–' : '+' + row.earned}</td><td>${row.score}</td></tr>`).join('')}</tbody></table>
      ${mysteries.length ? `<p>Mystery revealed: ${mysteries.map((p) => `${escape(p.name)} was ${escape(p.revealedProfile)}`).join(' · ')}.</p>` : ''}</div>`
  }
  const rows = latest.active.map((_, i) => i).sort((a, b) => view.scores[b] - view.scores[a])
  const headline = title(view) + ' complete'
  return `<div class="results round-results"><h2>${headline}</h2>
    ${view.me >= 0 && view.calls[view.me] === view.won[view.me] ? `<p class="exact-stamp">${icon('check')}Exact call <b>+10</b></p>` : ''}${(data.finalists ? '<p>Tied leaders play one card each.</p>' : '') +
      (data.host
        ? `<button class="gold" data-do="next">${data.finalists ? 'Start playoff' : 'Next round'} ${icon('right')}</button>`
        : 'Waiting for the host…')}
    <div class="results-table"><table><thead><tr>${placeHead}<th>Player</th><th>Call</th><th>Won</th><th>Points</th><th>Total</th></tr></thead>
    <tbody>${rows.map((i) => `<tr class="${i === view.me ? 'you' : ''}">${moveMark(moves[view.active[i]])}<td>${selfName(i)}</td><td>${view.calls[i]}</td><td>${view.won[i]}</td><td>+${latest.earned[i]}</td><td>${view.scores[i]}</td></tr>`).join('')}</tbody></table>
    </div></div>`
}

function goToMove(index, focus) {
  if (index === undefined) return
  review = index
  render()
  if (focus) $(focus)?.focus({ preventScroll: true })
}

document.addEventListener('keydown', (event) => {
  if (
    !nav ||
    modal.open ||
    event.target.closest('#daily-game') ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.target.closest('select, input, textarea, [contenteditable]')
  )
    return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  goToMove(event.key === 'ArrowLeft' ? nav.previous : nav.forward, '.round-moves [aria-current="step"]')
})

const outside = (dialog, { clientX, clientY }) => {
  if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return false
  const { left, right, top, bottom } = dialog.getBoundingClientRect()
  return clientX < left || clientX > right || clientY < top || clientY > bottom
}
// Selecting text and letting go outside also ends in a click there, so the press has to start outside.
let pressedOutside = false
document.addEventListener('pointerdown', (event) => { pressedOutside = outside(event.target, event) }, true)
document.addEventListener('click', (event) => {
  if (pressedOutside && outside(event.target, event)) event.target.close()
})

// Explanations stay behind the info button until someone asks for them.
function dialog(heading, html, about) {
  modal.innerHTML =
    `<div class="paneltitle"><h2 tabindex="-1" autofocus>${heading}</h2>${about ? `<button class="plain info-toggle" data-do="about" aria-label="About this" aria-expanded="false" aria-controls="about">${icon('info')}</button>` : ''}<button class="plain" data-do="close" aria-label="Close">${icon('x')}</button></div>${about ? `<div id="about" class="about" hidden>${about}</div>` : ''}` +
    html
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
// The last icon chosen here, for the next table. An account's own icon comes first.
const iconKey = 'bridge.icon'
const lastIcon = () => {
  const saved = localStorage.getItem(iconKey)
  return saved !== null && playerIcons[saved] ? Number(saved) : undefined
}
let iconForAccount = false
function openIcons(account) {
  iconForAccount = account
  dialog(
    'Choose your icon',
    `<div class="icon-tools"><input type="search" id="icon-search" placeholder="Search" aria-label="Search icons" autocomplete="off" enterkeyhint="search">
      <div class="icon-groups" role="group" aria-label="Icon groups">${iconGroups.map((g, i) => `<button data-do="icon-group" aria-pressed="${!i}">${g}</button>`).join('')}</div></div>
    <div class="icon-picker${account ? ' for-account' : ''}">${iconChoices()}</div>`,
  )
}
const iconChoices = (text, group) =>
  findIcons(text, group)
    .map((i) => {
      const { label, color, src } = playerIcons[i]
      return `<button data-do="avatar" data-id="${i}" title="${label}" aria-label="${label}" aria-pressed="${(iconForAccount ? identity.accountIcon() : data.players[data.seat].avatar) === i}" ${!iconForAccount && iconTaken(i, data.players, data.seat) ? 'disabled' : ''}><img class="avatar" alt="" loading="lazy" style="--bg:${color}" src="${src}"></button>`
    })
    .join('') || '<p>No icons found.</p>'
function showIcons() {
  modal.querySelector('.icon-picker').innerHTML = iconChoices(
    modal.querySelector('#icon-search').value,
    modal.querySelector('.icon-groups [aria-pressed=true]').textContent,
  )
  modal.scrollTop = 0
}
modal.addEventListener('input', (event) => event.target.id === 'icon-search' && showIcons())
function help(page, html) {
  dialog(
    'How to play',
    `<div class="review-sections help-tabs" role="group" aria-label="Help section">
      ${[['rules', 'Rules'], ['guide', 'Learn the analysis']].map(([id, title]) => `<button data-do="${id}" aria-pressed="${id === page}">${title}</button>`).join('')}
    </div>${html}`,
  )
}
function roomForm(code) {
  const join = code !== undefined
  dialog(
    join ? 'Join table' : 'New game',
    `<form id="roomform">
    <label>Your name<input name="name" autocomplete="nickname" maxlength="18" placeholder="Player name" required value="${escape(name === 'You' ? identity?.username() ?? '' : name)}"></label>
    ${
      join
        ? `<label>Table code<input name="code" maxlength="6" minlength="6" required value="${escape(code)}" placeholder="ABC123"></label>`
        : ''
    }
    <button class="gold full">${join ? 'Join table' : 'Create room for friends'}</button>
    ${join ? '' : '<button type="button" class="outline full" data-do="setup">Quick start against CPUs</button><button type="button" class="plain full" data-do="join">Join with a table code</button>'}
    </form>`,
    join ? '' : '<p>Create a room to invite friends with a link. You can still add CPUs in the lobby. Quick start deals right away against CPUs only. Each table seats 2–10 players.</p>',
  )
  $('#roomform').onsubmit = (event) => {
    event.preventDefault()
    const form = new FormData(event.target)
    name = form.get('name').trim()
    if (!name) return
    localStorage.bridgeName = name
    triedCode = form.get('code')?.toUpperCase()
    modal.close()
    beforeLeaving(() => send(join ? 'join' : 'create', null, {
      name,
      icon: lastIcon(),
      code: form.get('code')?.toUpperCase(),
    }))
  }
}
function showJoin(code = '') {
  if (!data) home()
  roomForm(code)
}
function showProfile(i) {
  if (view.team) {
    const rounds = (review < 0 ? data.results : data.results.slice(0, view.round - 1)).map(({ calls, won }, j) =>
      `<tr><td>${j + 1}</td><td>${calls[i]}</td><td>${won[i]}</td><td>${won[i] > calls[i] ? 'Went over' : won[i] === calls[i] ? 'Exact' : 'Cut short'}</td></tr>`)
    return dialog(selfName(i) + ' · Rounds', `${view.active[i] === data.seat && review < 0 && !data.archive ? '<button class="outline full" data-do="icons">Change icon</button>' : ''}${
      rounds.length ? `<table><thead><tr><th>Round</th><th>Call</th><th>Won</th><th>Result</th></tr></thead><tbody>${rounds.join('')}</tbody></table>` : '<p>Finished rounds will appear here.</p>'}`)
  }
  if (!view.profiles?.[i])
    return dialog(selfName(i), '<p>Player history is available at new tables.</p>')
  dialog(
    selfName(i) + ' · Player history',
    `${view.active[i] === data.seat && review < 0 && !data.archive ? '<button class="outline full" data-do="icons">Change icon</button>' : player(i).level ? '<p>' + cpuProfiles[player(i).level] + '</p>' : ''}${player(i).revealedProfile ? `<p>Mystery revealed: ${escape(player(i).revealedProfile)}.</p>` : ''}<div id="player-history" data-id="${i}">${profileDetails(i)}</div>`,
    '<p>Based on this game through the selected position. These patterns can change as you play. Some cards may have been forced. Calling tags need at least three rounds. Trump and overtake tags need five opportunities.</p>' + (view.secret ? '' : timingNote),
  )
}
function profileDetails(i) {
  const info = view.profiles[i]
  const { under, over, exact, rounds } = callRecord(info)
  const tags = playerTags(info, timing[i])
  const rows = data.results.slice(0, rounds).flatMap((result, j) => {
    const seat = result.active.indexOf(view.active[i])
    if (seat < 0) return []
    const call = result.calls[seat],
      won = result.won[seat]
    return [
      `<tr><td>${j + 1}</td><td>${call}</td><td>${won}</td><td>${call === won ? 'Exact' : won > call ? 'Undercall' : 'Overcall'}</td></tr>`,
    ]
  })
  return `<div class="risk">${[
   ['Undercalls', under],
   ['Exact', exact],
   ['Overcalls', over],
 ]
   .map(([name, n]) => `<div>${name}<b>${n}</b></div>`)
   .join('')}</div>
 <div class="points-breakdown">${rounds} completed ${rounds === 1 ? 'round' : 'rounds'}</div>
 <h3>Observed patterns</h3>
 ${tags.map((t) => `<p><b class="tendency">${t.label}</b> · ${t.detail}</p>`).join('') || '<p>No clear pattern yet.</p>'}
 ${view.secret ? '' : `<p>Played a spade when void in a plain suit · ${info.ruffs}/${info.voidPlays}<br>Overtook while on target · ${info.overtakes}/${info.onTarget}</p>
 ${timingPanel(view, i, timing[i])}`}
 ${rows.length ? `<table><thead><tr><th>Round</th><th>Call</th><th>Won</th><th>Result</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : ''}`
}
function showScores() {
  const { players } = data
  const results = review < 0 ? data.results : data.results.slice(0, view.round - 1)
  if (view.team)
    return dialog('Every round', `<div class="scroll" id="full-scores"><table><thead><tr><th>Round</th>${players.map((p, j) => `<th${j === data.seat ? ' class="you"' : ''}>${j === data.seat ? 'You' : escape(p.name)}</th>`).join('')}<th>Table</th></tr></thead><tbody>
      ${results.map((r, i) => `<tr><td>${i + 1}</td>${r.calls.map((call, j) => `<td${j === data.seat ? ' class="you"' : ''}>${r.won[j]}/${call}</td>`).join('')}<td>${roundMade(r) ? '+1' : '–'}</td></tr>`).join('')}
      <tr class="highlight"><td>Total</td><td colspan="${players.length}"></td><td>${results.filter(roundMade).length}</td></tr></tbody></table></div>`,
      '<p>Tricks won out of tricks called. The table scores 1 when everyone matches.</p>')
  // The round being played counts its tricks so far, so the total matches the scoreboard.
  const playing = ['play', 'trick'].includes(tableView.phase)
  const rounds = playing ? [...results, { active: view.active, earned: tableView.won }] : results
  const scores = players.map((_, i) =>
    rounds.reduce((total, r) => total + (r.earned[r.active.indexOf(i)] ?? 0), 0),
  )
  const own = (j) => (j === data.seat ? ' class="you"' : '')
  dialog(
    'Scoreboard',
    `<div class="scroll" id="full-scores"><table><thead><tr><th>Round</th>${players.map((p, j) => `<th${own(j)}>${j === data.seat ? 'You' : escape(p.name)}</th>`).join('')}</tr></thead><tbody>
    ${rounds.map((r, i) => `<tr><td>${i < view.rounds ? i + 1 : 'Playoff' + (rounds.length > view.rounds + 1 ? ' ' + (i - view.rounds + 1) : '')}</td>${players.map((_, j) => `<td${own(j)}>${r.earned[r.active.indexOf(j)] ?? '–'}</td>`).join('')}</tr>`).join('')}
    <tr class="highlight"><td>Total</td>${scores.map((s, j) => `<td${own(j)}>${s}</td>`).join('')}</tr></tbody></table></div>`,
    '<p>One point for each trick won. The 10 for an exact call is added when the round ends.</p>',
  )
}
function showHistory() {
  const n = view.active.length
  const tricks = []
  const plays = tableView.phase === 'trick' ? [...view.played, ...tableView.trick] : view.played
  for (let i = 0; i < plays.length; i += n) {
    const trick = plays.slice(i, i + n)
    const winningSeat = winner(trick, view.trump).seat
    tricks.unshift(
      `<h3>Trick ${(view.hidden ?? 0) + i / n + 1} · ${selfName(winningSeat)} won</h3><div class="past">${trick
        .map(
          ({ card, seat }) =>
            `<div class="${seat === winningSeat ? 'winning' : ''}">${cardImage(card)}<small>${selfName(seat)}</small></div>`,
        )
        .join('')}</div>`,
    )
  }
  if (view.hidden) {
    tricks.push(`<div class="past-hidden"><b>${view.hidden === 1 ? 'Trick 1' : 'Tricks 1–' + view.hidden}</b><span>${icon('lock')}Hidden</span></div>`)
  }
  dialog('Trick history', tricks.join('') || '<p>Completed tricks will appear here, in play order.</p>')
}
const rules = `<h3>Goal</h3>
<p>Have the most points when the game ends. You earn points by winning tricks and by accurately predicting how many you will win.</p>
<h3>Cards and rounds</h3>
<p>A standard deck has 52 cards. Its four suits are diamonds ♦, clubs ♣, hearts ♥ and spades ♠. In each suit, 2 is lowest, then 3 through 10, Jack, Queen, King and Ace is highest. Spades are trump, a special suit that can beat the other suits.</p>
<p>Each round everyone receives the same number of cards. The first round deals as many as fit evenly among 2–10 players. Unused cards stay out of play. Each later round deals one fewer card, down to one card each. The host of a room can choose to count up instead, or to do both in one game.</p>
<h3>Make a bid</h3>
<p>Look at your hand and predict how many tricks you will win this round. You may bid zero. Bids are hidden until everyone has locked one in. The highest bidder leads the first trick. If the highest bid is tied, the game randomly chooses a leader among those players.</p>
<h3>Play a trick</h3>
<ol><li>The leader plays one card. Its suit is the suit led.</li>
<li>Play continues clockwise. Each other player plays one card. If you have a card in the suit led, you must play one. Otherwise, you may play any card.</li>
<li>If any spades were played, the highest spade wins. Otherwise, the highest card in the suit led wins. Cards from other suits cannot win the trick.</li>
<li>The winner takes the trick and leads the next one. Continue until every card has been played.</li></ol>
<h3>Score and win</h3>
<p>Earn one point for each trick won, plus 10 points if your trick total exactly matches your bid. For example, bid 2 and win 2 for 12 points. Bid 0 and win 0 for 10 points. Bid 2 and win 3 for 3 points.</p>
<p>After the last round, the highest total wins. If players tie for the lead, only those players play one-card playoff rounds until one player leads.</p>
<h3>Collaborative games</h3>
${teamRules}
<h3>Using live analysis</h3>
<p>Live analysis estimates outcomes for your choices. On mobile, tap a card to select it, then tap it again, tap the middle of the board, or press Play to confirm. Open Details for more information. The numbers are estimates, so you can make a good decision and still miss your bid.</p>`

document.addEventListener('click', async (event) => {
  const explain = event.target.closest('[data-explain]')
  if (explain) return showExplanation(explain)
  const button = event.target.closest('[data-do]')
  if (!button) {
    if (smallScreen.matches && event.target.closest('.stage .plays') && isTurn() && preview !== undefined) {
      const confirm = root.querySelector('.tap-play button')
      if (confirm && !confirm.disabled) confirm.click()
    }
    return
  }
  const action = button.dataset.do
  const value = Number(button.dataset.id)
  switch (action) {
    case 'icons':
      return openIcons(false)
    case 'account-icon':
      return openIcons(true)
    case 'icon-group':
      for (const b of modal.querySelectorAll('.icon-groups button')) b.setAttribute('aria-pressed', b === button)
      return showIcons()
    case 'avatar':
      if (iconForAccount) return identity.chooseIcon(value)
      modal.close()
      localStorage.setItem(iconKey, value)
      identity?.iconChosen(value)
      return send('avatar', value)
    case 'access':
      return dialog('Live analysis', accessPanel())
    case 'analysis':
    case 'allHands':
      button.disabled = true
      return send(action, value)
    case 'daily':
      return openDaily()
    case 'opportunities':
      if (data?.history) return openOpportunities(data, dialog, escape)
      return
    case 'guide':
      return openGuide((_, html) => help('guide', html), { creator: isCreator(), playing: Boolean($('.stage')) && !lesson })
    case 'learn':
      return openGuide((_, html) => help('guide', html), { creator: isCreator(), topic: button.dataset.topic, playing: Boolean(data), example: button.closest('.why') ? shownExample() : '' })
    case 'map':
      return dialog('Bids &amp; plays by round', mapPanel(nav), mapNote)
    case 'map-jump':
      modal.close()
      if (overall) {
        overall = false
        section = 'all'
        goToMove(value, '.round-moves [aria-current="step"]')
        return scrollTo({ top: 0 })
      }
      section = data.history[value].before.phase
      goToMove(value, '.round-moves [aria-current="step"]')
      return $('.reviewtools').scrollIntoView({ block: 'nearest' })
    case 'about': {
      const about = modal.querySelector('#about')
      about.hidden = !about.hidden
      return button.setAttribute('aria-expanded', String(!about.hidden))
    }
    case 'sound': {
      const on = toggleSound()
      button.innerHTML = icon(on ? 'sound' : 'mute')
      button.setAttribute('aria-pressed', String(on))
      return toast(on ? 'Sound on' : 'Sound off')
    }
    case 'rules':
      return help('rules', (data ? '' : '<button class="outline full" data-do="first-hand">Play a practice hand</button>') + rules)
    case 'first-hand':
      return startLesson()
    case 'lesson-next':
      lesson.next()
      stepLesson()
      return $('[data-do=lesson-next]')?.focus({ preventScroll: true })
    case 'leave-lesson':
      if (history.state?.lesson) return history.back()
      endLesson()
      return home()
    case 'records':
      return openRecords(dialog, escape)
    case 'gallery':
      return openGallery($('#card-deck'))
    case 'close':
      return modal.close()
    case 'new':
      return roomForm()
    case 'join':
      return showJoin()
    case 'continue': {
      const room = savedRoom()
      if (!room) return home()
      button.disabled = true
      if (room.token) sessionStorage['seat-' + room.code] = room.token
      openTable(room.code)
      return send('resume', null, { code: room.code, token: room.token })
    }
    case 'practice':
      if (button.closest('#home-actions')) {
        button.disabled = true
        button.querySelector('small').textContent = 'Dealing…'
      }
      name = $('input[name=name]')?.value.trim() || name
      localStorage.bridgeName = name
      if (modal.open) modal.close()
      return beforeLeaving(() => send('practice', null, practiceSetup()))
    case 'leave-game':
      modal.close()
      return leave?.()
    case 'setup':
      name = $('input[name=name]')?.value.trim() || name
      if (isCreator()) void loadPrivate()
      return dialog('Quick start', cpuChoices(cpuProfiles, wantsAnalysis(), { extra: wantsExtra(), hiddenTrump: wantsHiddenTrump() }, isCreator() ? Object.keys(privateDecks) : []),
        '<p>With live analysis off, it stays out of the whole game. When you are signed in, finished games without it count toward your accuracy and the record book. You can still review every move afterwards.</p>')
    case 'setup-analysis':
      localStorage.coach = wantsAnalysis() ? 'off' : 'on'
      button.setAttribute('aria-checked', String(wantsAnalysis()))
      if (!data) home()
      return
    case 'extra': {
      const on = button.getAttribute('aria-checked') !== 'true'
      if (button.closest('.lobby')) return send('extra', on)
      return button.setAttribute('aria-checked', String(wantsExtra(on)))
    }
    case 'team':
      return send('team', Boolean(value))
    case 'team-rules':
      return dialog('Collaborative', teamRules)
    case 'hidden-trump': {
      const on = button.getAttribute('aria-checked') !== 'true'
      if (button.closest('.lobby')) return send('hiddenTrump', on)
      button.setAttribute('aria-checked', String(wantsHiddenTrump(on)))
      const analysis = $('[data-do=setup-analysis]')
      analysis.disabled = on
      analysis.setAttribute('aria-checked', String(wantsAnalysis()))
      if (!data) home()
      return
    }
    case 'setup-start':
      if (modal.open) modal.close()
      return beforeLeaving(() => send('practice', null, practiceSetup()))
    case 'copy':
      if (canShare()) {
        try {
          return await navigator.share({ title: 'Diminishing Bridge', text: 'Join my Diminishing Bridge table', url: location.href })
        } catch (error) {
          if (error?.name === 'AbortError') return
        }
      }
      try {
        await navigator.clipboard.writeText(location.href)
        toast('Invite link copied')
      } catch {
        dialog('Invite link', `<input readonly value="${escape(location.href)}">`)
      }
      return
    case 'cpu':
      return send('cpu', $('#difficulty').value)
    case 'minus':
    case 'plus':
      bid = Math.min(view.team ? unclaimed(view) : view.size, Math.max(0, bid + (action === 'plus' ? 1 : -1)))
      $('.call').outerHTML = center()
      ;($(`.stepper [data-do=${action}]:enabled`) ?? $('.stepper button:enabled'))?.focus({ preventScroll: true })
      return refreshCoach()
    case 'lock':
      if (!lesson && socket.readyState === 1) {
        button.disabled = true
        button.textContent = 'Locking…'
      }
      return send('call', { call: bid, round: view.round })
    case 'panel':
      mobilePanel = button.dataset.panel
      $('aside').dataset.panel = mobilePanel
      for (const option of root.querySelectorAll('.panel-picker button'))
        option.setAttribute('aria-pressed', String(option === button))
      return
    case 'play':
      if (smallScreen.matches) {
        if (value === preview) return $('.tap-play button')?.click()
        return selectCard(value)
      }
      preview = undefined
      return send('play', value)
    case 'confirm-play':
      if (!isTurn() || preview === undefined || (!lesson && socket.readyState !== 1)) return
      button.disabled = true
      return send('play', preview)
    case 'coach':
    {
      const on = button.dataset.on === '1'
      if (review < 0 && view.phase !== 'over') {
        // The server decides what this seat receives, so the panel follows its reply.
        return send('coach', on)
      }
      setCoach(on)
      return refreshCoach()
    }
    case 'scope':
      changeView()
      return refreshCoach()
    case 'deepen':
      deepen()
      return refreshCoach()
    case 'inspect':
      inspect(value)
      refreshCoach()
      return modal.querySelector('.inspect-options [aria-pressed=true]')?.focus({ preventScroll: true })
    case 'compare-section': {
      const details = $('#comparison')
      details.dataset.section = button.dataset.page
      for (const tab of modal.querySelectorAll('[data-page]'))
        tab.setAttribute('aria-pressed', String(tab === button))
      details.innerHTML = comparison(
        view.active.map((_, i) => selfName(i)),
        details.dataset.section,
      )
      details.scrollTop = 0
      return
    }
    case 'details':
      inspect()
      return dialog(
        'Decision analysis',
        `<div class="review-sections compare-nav" role="group" aria-label="Analysis section">
          ${['Choices', 'Players', 'Cards', 'Method'].map((title, i) => `<button data-do="compare-section" data-page="${title.toLowerCase()}" aria-pressed="${i === 0}">${title}</button>`).join('')}
        </div>
        <div id="comparison" data-section="choices">${comparison(view.active.map((_, i) => selfName(i)))}</div>`,
        comparisonNote,
      )
    case 'profile':
      return showProfile(value)
    case 'scores':
      return showScores()
    case 'history':
      return showHistory()
    case 'trick-view':
      showCompleted = Boolean(value)
      return goToMove(review, '.trick-switch [aria-pressed="true"]')
    case 'section':
      section = button.dataset.section
      return goToMove(review, `[data-section="${section}"]`)
    case 'chart':
      return toggleChart()
    case 'jump':
      goToMove(value, '.round-moves [aria-current="step"]')
      if (!button.closest('.round-moves')) $('.reviewtools').scrollIntoView({ block: 'nearest' })
      return
    case 'review':
      mobilePanel = 'recap'
      setCoach(true)
      section = 'all'
      showCompleted = false
      review = -1
      if (view.team) {
        goToMove(playerMoves(data.history, data.seat)[0].index)
        return scrollTo({ top: 0 })
      }
    // falls through
    case 'overall':
      overall = true
      render()
      return scrollTo({ top: 0 })
    case 'review-player': {
      const fresh = review < 0
      const from = overall
      overall = false
      analyzeEveryone()
      goToMove(
        fresh ? playerMoves(data.history, value)[0]?.index : switchPlayer(data.history, review, value, section),
        `.review-tabs [data-id="${value}"]`,
      )
      if (from) scrollTo({ top: 0 })
      return
    }
    case 'why': {
      const score = grades.get(review)
      if (!score?.why) return
      const bidding = view.phase === 'call'
      return dialog(`Why ${bidding ? 'calling ' + score.best : label(score.best)} was better`,
        whyPanel(score.why, { bidding, names: view.active.map((_, i) => selfName(i)), mine: nav.seat === data.seat,
          hand: view.hand, title: `${nav.seat === data.seat ? 'Your' : escape(data.players[nav.seat].name) + '’s'} hand · ${nav.current.round}${nav.current.trick ? ' · Trick ' + nav.current.trick : ''}` }), whyNote)
    }
    case 'replay-mistakes': {
      const list = retryList(byPlayer[data.seat], grades)
      if (list.length) openRetry(list, { dialog, players: data.players, seat: data.seat, avatar, escape })
      return
    }
    case 'deck': {
      const four = deckStyle() !== 'four'
      setDeck(four ? 'four' : 'two')
      toast(four ? 'Four-color deck' : 'Classic deck')
      render()
      return $('[data-do=deck]')?.focus({ preventScroll: true })
    }
    case 'retry-analysis':
      return retryAnalysis()
    case 'previous':
    case 'forward':
      return goToMove(nav[action], `[data-do="${action}"]`)
    case 'join-next':
      return joinNext()
    case 'share-result':
      return shareDaily(gameShareText(data, location.origin)).then((result) => {
        if (result === 'copied') toast('Result copied')
        if (result === 'manual') dialog('Share result', `<textarea class="share-copy" aria-label="Result to copy" readonly>${escape(gameShareText(data, location.origin))}</textarea>`)
      })
    case 'exit':
      if (waiting) return joinNext()
      mobilePanel = 'coach'
      review = -1
      overall = false
      break
    default:
      return send(action, value)
  }
  render()
})
document.addEventListener('change', (event) => {
  if (event.target.closest('#quick-setup')) {
    const form = new FormData($('#quick-setup'))
    cpuSetup({ count: Number(form.get('count')), level: form.get('level') })
    $('#quick-hint').textContent = cpuProfiles[form.get('level')] ?? 'Medium, Hard and Easy in turn.'
    if (!data) home()
  }
  if (event.target.id === 'round-order') send('order', event.target.value)
  if (event.target.id === 'card-deck') {
    const id = event.target.value
    if (!event.target.closest('#quick-setup')) return send('deck', id || null)
    quickDeck(id)
    $('#quick-setup .deck-preview').innerHTML = deckPreview(id)
  }
  if (event.target.id === 'difficulty') {
    cpuLevel = event.target.value
    $('#profile-hint').textContent = cpuProfiles[cpuLevel]
  }
  if (event.target.id === 'review-round')
    goToMove(Number(event.target.value), '.round-moves [aria-current="step"]')
})
smallScreen.addEventListener('change', () => {
  if (!view || !isTurn()) return
  preview = undefined
  render()
})
for (const type of ['mouseover', 'focusin', 'mouseout', 'focusout']) {
  root.addEventListener(type, (event) => {
    if (smallScreen.matches) return
    const card = event.target.closest('.held:enabled')
    if (!card || card.contains(event.relatedTarget)) return
    preview = type.endsWith('out') ? undefined : Number(card.dataset.id)
    refreshCoach()
  })
}
setInterval(() => {
  const line = !document.hidden && $('.home-daily small')
  if (line) line.textContent = dailyLine()
}, 20000)
const params = new URLSearchParams(location.search)
if (params.get('daily') === '1') openDaily()
else if (sessionStorage['daily-return']) {
  delete sessionStorage['daily-return']
  void identityReady.then(() => { if (signedIn) openDaily() })
}
if (params.has('history')) {
  identityReady.then(async () => {
    const response = await wakeFetch('/api/games/' + encodeURIComponent(params.get('history')))
    if (!response.ok) throw Error()
    data = await response.json()
    setArt(data.deck)
    analyzeGame()
    restoreReview()
    render()
    // New game and Quick start need the server from here too.
    watchPage(connect)
    connect()
  }).catch(() => { root.innerHTML = '<p class="loading">This saved game is unavailable. <a href="/">Return home</a></p>' })
} else {
  if (!getCode()) home()
  watchPage(connect)
  connect()
}
