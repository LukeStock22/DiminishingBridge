import { reconnect } from './reconnect.js'
import { dailyHands, dailyTrials, defaults, handCount as dailyHandCount, lockBid, prepareAnalysis, scoreBid, scoreColor, trials } from './daily.js'
import { file, label } from './rules.js'
import { icon } from './icons.js'
import { dailyShareText, ordinal, shareDaily } from './daily-share.js'
import { historyPanel, untilNext } from './daily-history.js'

const percent = (p) => (p * 100).toFixed(1) + '%'
export { ordinal }
const baseKey = 'bridge.daily.v1'
const today = () => new Date().toISOString().slice(0, 10)
const timeOptions = [5, 10, 15, 20, 30, 0]
const dailySettings = { ...defaults, timeLimit: 15 }
let settings = { ...dailySettings }
let unlimitedSession
let stopDaily
try {
  const stored = JSON.parse(localStorage.getItem(baseKey + '.settings'))
  if (stored) {
    const next = { ...Object.fromEntries(Object.keys(defaults).map((k) => [k, stored[k]])), timeLimit: stored.timeLimit ?? 15 }
    if (!timeOptions.includes(next.timeLimit)) throw Error('Invalid time limit')
    dailyHands(today(), next)
    settings = next
  }
} catch {}

function loadDay(day, hands, key) {
  const handCount = hands.length
  let game
  try {
    game = JSON.parse(localStorage.getItem(key))
  } catch {}
  if (
    game?.day !== day ||
    !Array.isArray(game.bids) ||
    game.bids.length > handCount ||
    !game.bids.every((b, i) => b === null || (Number.isInteger(b) && b >= 0 && b <= hands[i].size)) ||
    !Number.isFinite(game.deadline) ||
    !Array.isArray(game.rates) ||
    !game.rates.every(
      (r, i) =>
        Array.isArray(r) &&
        r.length === hands[i]?.size + 1 &&
        r.every((p) => Number.isFinite(p) && p >= 0 && p <= 1),
    )
  )
    game = { day, bids: [], rates: [], deadline: 0 }
  return game
}

function cards(hand) {
  const perRow = hand.length > 9 ? Math.ceil(hand.length / 2) : hand.length
  const mobile = Math.ceil(hand.length / Math.ceil(hand.length / 6))
  return `<div class="daily-hand" style="--columns:${perRow};--mobile:${mobile}">${hand
    .map((c, i) => `<img src="${file(c)}" alt="${label(c)}" style="--delay:${i * 22}ms">`)
    .join('')}</div>`
}

export function openDaily(mode = 'daily') {
  stopDaily?.()
  const dialog = document.querySelector('#daily-game')
  const standard = mode === 'daily'
  const simulationCount = standard ? dailyTrials : trials
  const activeSettings = standard ? dailySettings : settings
  let day = today(), ranked = false, busy = false, result, leaderboard = [], players = 0, rank = null, ownName = '', tab = 'results', refresher, countdown, guest = false, history
  let hands, currentHand, handCount = dailyHandCount, game, date, serverOffset = 0
  const controller = new AbortController()
  if (!standard && !unlimitedSession) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]
    const hands = dailyHands(day, activeSettings, seed)
    unlimitedSession = { hands, game: { day, bids: [], rates: [], scores: [], deadline: 0 } }
  }
  const customize = standard
    ? '<button class="outline full" data-daily="unlimited">Play unlimited</button>'
    : '<button class="outline full" data-daily="settings">Customize challenge</button><button class="outline full" data-daily="daily">Daily challenge</button>'
  function configure() {
    const field = (key, title, min, max) =>
      `<label>${title}<select name="${key}">${Array.from({ length: max - min + 1 }, (_, i) => `<option ${settings[key] === min + i ? 'selected' : ''}>${min + i}</option>`).join('')}</select></label>`
    show(`<form class="daily-config">
      ${field('rounds', 'Rounds', 1, 30)}
      <label>Time per hand<select name="timeLimit">${timeOptions.map((seconds) => `<option value="${seconds}" ${settings.timeLimit === seconds ? 'selected' : ''}>${seconds ? seconds + 's' : 'None'}</option>`).join('')}</select></label>
      <fieldset><legend>Players</legend>${field('minPlayers', 'Min', 3, 8)}${field('maxPlayers', 'Max', 3, 8)}</fieldset>
      <fieldset><legend>Cards per player</legend>${field('minCards', 'Min', 1, 17)}${field('maxCards', 'Max', 1, 17)}</fieldset>
      <p>Only combinations that fit 52 cards are dealt. Settings apply to unlimited play. The daily challenge always uses the default setup.</p>
      <p role="alert"></p>
      <button class="gold full">Apply settings</button>
      <button type="button" class="outline full" data-daily="reset">Restore defaults</button>
    </form>`)
    body.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      const values = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, Number(v)]))
      const next = { ...Object.fromEntries(Object.keys(defaults).map((k) => [k, values[k]])), timeLimit: values.timeLimit }
      try {
        dailyHands(day, next)
        if (!timeOptions.includes(next.timeLimit)) throw Error('Choose a valid time limit.')
      } catch (err) {
        body.querySelector('[role=alert]').textContent = err.message
        return
      }
      restart(next)
    }
  }
  function restart(next) {
    settings = next
    unlimitedSession = null
    try {
      localStorage.setItem(baseKey + '.settings', JSON.stringify(settings))
    } catch {}
    openDaily('unlimited')
  }
  let timer,
    transition,
    worker,
    failed = false,
    shareText = ''
  dialog.innerHTML = `<div class="paneltitle"><h2 tabindex="-1" autofocus>${icon('calendar')}${standard ? 'Daily Bid' : 'Unlimited Bid'}</h2><button class="plain" aria-label="Close daily" data-daily="close">${icon('x')}</button></div>
    <div class="daily-body"></div>`
  const body = dialog.querySelector('.daily-body')
  const atTable = Boolean(document.querySelector('.stage, .lobby'))
  // The rules of a run sit behind one info button on every screen.
  const infoButton = (name) => `<button class="plain daily-info" data-daily="info" aria-expanded="false" aria-controls="daily-info" aria-label="${name}" title="${name}">${icon('info')}</button>`
  const active = () => dialog.open && body.isConnected && !controller.signal.aborted
  const request = (url, options) => fetch(url, {
    cache: 'no-store', signal: controller.signal, ...options,
  })
  function rankings() {
    if (!ranked) return ''
    if (!leaderboard.length) return '<p class="daily-empty">No scores yet today.</p>'
    const list = document.createElement('ol')
    list.className = 'daily-ranks'
    for (const row of leaderboard) {
      const entry = document.createElement('li')
      const place = document.createElement('span'), name = document.createElement('strong'), score = document.createElement('b')
      place.textContent = row.rank
      name.textContent = row.display_name
      score.textContent = percent(row.score / (100 * handCount))
      if (row.you) {
        entry.className = 'you'
        const you = document.createElement('small')
        you.textContent = 'You'
        name.append(you)
      }
      entry.append(place, name, score)
      list.append(entry)
    }
    return list.outerHTML
  }
  const standing = () => rank ? `${ordinal(rank)}<small>/${players}</small>` : '—'
  function takeRankings(data) {
    leaderboard = data.leaderboard ?? leaderboard
    players = data.players ?? players
    rank = data.rank ?? rank
    ownName = data.name ?? ownName
  }
  function shareLine() {
    return { rank, players, streak: history?.streak }
  }
  // Later finishers can move everyone, so keep a finished day's standing current while it is open.
  async function refreshRankings() {
    if (!active() || document.hidden || reconnect.idle() || busy || day !== today()) return
    try {
      const response = await request('/api/daily')
      if (!response.ok) return
      const data = await response.json()
      if (!active() || data.state.day !== day) return
      takeRankings(data)
      const place = body.querySelector('[data-daily-rank]'), board = body.querySelector('[data-panel=leaderboard]')
      if (place) place.innerHTML = standing()
      updateShare()
      if (board) board.innerHTML = rankings()
    } catch {}
  }
  function selectTab(next, focus) {
    tab = next
    for (const button of body.querySelectorAll('[role=tab]')) {
      const selected = button.dataset.tab === tab
      button.setAttribute('aria-selected', selected)
      button.tabIndex = selected ? 0 : -1
      if (selected && focus) button.focus()
    }
    for (const panel of body.querySelectorAll('[role=tabpanel]')) panel.hidden = panel.dataset.panel !== tab
  }
  function unavailable() {
    show(`<div class="daily-intro"><h3>Couldn’t sync Daily Bid</h3><p>Reload to check your saved bids. An active timer keeps running.</p>
      <button class="gold" data-daily="reload">Reload challenge</button>${customize}</div>`)
  }
  async function sync(action, bid) {
    if (!active() || busy) return false
    busy = true
    clearInterval(timer)
    const index = game?.bids.length
    const status = action === 'start' ? 'Dealing…' : action === 'bid' && index === handCount - 1 ? 'Scoring your bids…' : 'Saving bid…'
    if (action) show(`<div class="daily-lock" role="status">${status}</div>`)
    try {
      const response = await request('/api/daily', action ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day, action, index, bid }),
      } : {})
      if (!active()) return false
      if (response.status === 409) {
        openDaily()
        return false
      }
      if (!response.ok) throw Error()
      const data = await response.json()
      if (!active()) return false
      serverOffset = data.now - Date.now()
      result = data.result
      guest = Boolean(data.guest)
      history = data.history ?? history
      takeRankings(data)
      game = {
        ...data.state,
        rates: result?.analysis?.map((entry) => entry.rates) ?? [],
        scores: result?.analysis?.map((entry) => entry.scores) ?? [],
      }
      day = game.day
      currentHand = data.currentHand
      hands = data.reviewHands
      if (game.deadline && !currentHand) throw Error('Missing active hand.')
      if (complete() && !guest && (hands?.length !== handCount || game.rates.length !== handCount))
        throw Error('Incomplete daily review.')
      return true
    } catch {
      if (active()) unavailable()
      return false
    } finally {
      busy = false
    }
  }
  const save = () => {
    try {
      if (standard) localStorage.setItem(baseKey, JSON.stringify(game))
    } catch {}
  }
  const complete = () => game.bids.length === handCount
  const steps = () =>
    `<div class="daily-steps">${Array.from({ length: handCount }, (_, i) => `<i class="${i < game.bids.length ? (game.bids[i] === null ? 'late' : 'done') : i === game.bids.length ? 'active' : ''}"></i>`).join('')}</div>`
  function show(html) {
    body.innerHTML = html
    dialog.scrollTop = 0
  }
  function analyze() {
    if (ranked || worker || game.rates.length === handCount) return
    failed = false
    const offset = game.rates.length
    worker = new Worker('/daily-worker.js', { type: 'module' })
    worker.onmessage = ({ data }) => {
      if (offset + data.index !== game.rates.length) return
      game.rates.push(data.rates)
      game.scores.push(data.scores)
      if (game.bids.length || game.deadline) save()
      if (game.rates.length === handCount) worker.terminate()
      if (complete() && !transition) finish()
    }
    worker.onerror = () => {
      failed = true
      worker.terminate()
      worker = null
      if (complete()) finish()
    }
    worker.postMessage({ hands: hands.slice(offset), count: simulationCount })
  }
  function intro() {
    const resume = game.bids.length > 0
    const range = (low, high) => (low === high ? low : low + '–' + high)
    show(`<div class="daily-intro">
      <div class="daily-date">${standard ? date + ' · UTC' : 'Unlimited practice'}${infoButton('How it works')}</div>
      <div class="daily-info-text" id="daily-info" hidden>
        <p>Choose the bid most likely to be exactly right. Each hand starts at 100 points and loses one point per percentage point below the best exact-call chance.${activeSettings.timeLimit ? ' Timeouts score zero, and the timer keeps running if you leave.' : ''}</p>
        ${standard ? `<p>Everyone gets the same hands. You get one run a day.${ranked ? ' The leaderboard is public and shows the part of your email before the @.' : ''}</p>` : ''}${atTable ? '<p>Your table stays live.</p>' : ''}
      </div>
      ${cards([51, 37, 23, 9])}
      <h3>${resume ? 'Ready for the next hand?' : 'How well can you bid?'}</h3>
      <div class="daily-facts"><b>${handCount} ${handCount === 1 ? 'hand' : 'hands'}</b><b>${activeSettings.timeLimit ? activeSettings.timeLimit + 's each' : 'No time limit'}</b><b>${range(activeSettings.minPlayers, activeSettings.maxPlayers)} players</b><b>${range(activeSettings.minCards, activeSettings.maxCards)} ${activeSettings.maxCards === 1 ? 'card' : 'cards'}</b></div>
      <button class="gold" data-daily="start">${resume ? 'Resume · Hand ' + (game.bids.length + 1) : standard ? 'Start today’s challenge' : 'Play'} ${icon('right')}</button>
      ${customize}${ranked && !guest ? '<small>On the public leaderboard as <b data-own-name></b></small>' : ''}</div>${ranked && !guest ? '<h3>Today’s leaderboard</h3>' + rankings() : ''}`)
    const own = body.querySelector('[data-own-name]')
    if (own) own.textContent = ownName
  }
  async function startHand() {
    if (!active() || busy) return
    if (complete()) return finish()
    const index = game.bids.length
    if (ranked && !game.deadline) {
      if (!(await sync('start')) || !active()) return
    } else if (!game.deadline) {
      game.deadline = activeSettings.timeLimit ? Date.now() + activeSettings.timeLimit * 1000 : -1
      save()
    }
    if (ranked && !currentHand) return unavailable()
    const { hand, count, size } = ranked ? currentHand : hands[index]
    show(`${steps()}<div class="daily-head"><div><span class="daily-date">Hand ${index + 1} of ${handCount}</span>
      <h3>${count} players · ${size} ${size === 1 ? 'card' : 'cards'} each</h3></div>
      <b class="daily-clock" role="timer"></b></div>
      ${activeSettings.timeLimit ? '<div class="daily-timer"><i></i></div>' : ''}
      <div class="daily-felt">${cards(hand)}<small>♠ Spades trump · ${52 - count * size} out of play</small></div>
      <h4>How many tricks? <span>Tap once to lock</span></h4>
      <div class="daily-options">${Array.from({ length: size + 1 }, (_, i) => `<button data-bid="${i}" aria-label="Bid ${i}">${i}</button>`).join('')}</div>`)
    const clock = body.querySelector('.daily-clock'),
      bar = body.querySelector('.daily-timer i')
    if (!activeSettings.timeLimit) {
      clock.textContent = 'No limit'
      return
    }
    function tick() {
      const left = game.deadline - (Date.now() + serverOffset)
      if (left <= 0) return submit(null)
      clock.textContent = Math.ceil(left / 1000) + 's'
      clock.classList.toggle('late', left <= 4000)
      bar.style.transform = `scaleX(${left / (activeSettings.timeLimit * 1000)})`
    }
    timer = setInterval(tick, 80)
    tick()
  }
  async function submit(bid) {
    if (!active() || busy || transition) return
    if (ranked) {
      if (!(await sync('bid', bid)) || !active()) return
    } else {
      if (!lockBid(game, hands, bid, Date.now())) return
      clearInterval(timer)
      save()
    }
    const chosen = game.bids.at(-1)
    show(
      `${steps()}<div class="daily-lock" role="status">${chosen === null ? 'Time’s up' : 'Bid ' + chosen + ' locked ' + icon('check')}</div>`,
    )
    transition = setTimeout(() => {
      transition = null
      if (complete()) finish()
      else if (document.hidden) intro()
      else startHand()
    }, 650)
  }
  function updateShare() {
    if (shareText) shareText = shareResult()
  }
  let shareResult
  // The score is worth keeping, so signing in comes here instead of before the first hand.
  function finishGuest() {
    const score = result.total / handCount
    show(`<div class="daily-result"><span class="daily-date">${date} · UTC</span>
      <h3 class="daily-guest-score" style="color:${scoreColor(score)}">${score.toFixed(1)}%</h3><b>Exact call score</b></div>
      <div class="daily-guest"><p>Sign in to save this score, see your rank and compare every bid with the best one.</p>
      <button class="gold full" data-daily="signin">Sign in to save</button>${customize}
      <button class="outline full" data-daily="close">${atTable ? 'Back to table' : 'Close'}</button></div>`)
  }
  function finish() {
    if (guest) return finishGuest()
    if (game.rates.length < handCount) {
      show(`<div class="daily-intro"><h3>${failed ? 'Scoring interrupted' : 'Scoring your bids…'}</h3><p>${game.rates.length} of ${handCount} ${handCount === 1 ? 'hand' : 'hands'} analyzed · ${simulationCount.toLocaleString()} deals per bid</p>
       ${failed ? '<button class="gold" data-daily="retry">Retry scoring</button>' : ''}</div>`)
      return
    }
    const rows = game.rates.map((rates, i) => scoreBid(rates, game.bids[i]))
    const total = result?.total ?? rows.reduce((a, b) => a + b.score, 0)
    const maxPoints = result?.maximum ?? game.scores.reduce((sum, scores) => sum + Math.max(...scores), 0)
    const earnedPoints = result?.earned ?? game.scores.reduce((sum, scores, i) => sum + (game.bids[i] === null ? 0 : scores[game.bids[i]]), 0)
    const lostPoints = maxPoints - earnedPoints
    const callScore = total / handCount
    const pointsScore = maxPoints ? (earnedPoints / maxPoints) * 100 : 100
    if (standard) {
      shareResult = () => dailyShareText(game.day, rows, earnedPoints, maxPoints, new URL('/?daily=1', location.origin).href, shareLine())
      shareText = shareResult()
    }
    show(`<div class="daily-result"><span class="daily-date">${standard ? date + ' · UTC' : 'Unlimited practice'}${infoButton('How scores work')}</span>
      <div class="daily-result-stats${ranked ? ' ranked' : ''}">
        <div><h3 style="color:${scoreColor(callScore)}">${percent(total / (100 * handCount))}</h3><b>Exact call score</b><small>${total.toFixed(1)} / ${100 * handCount} points</small></div>
        <div><h3 style="color:${scoreColor(pointsScore, lostPoints === 0)}">${maxPoints ? percent(lostPoints / maxPoints) : '0.0%'}</h3><b>Expected points lost</b><small>${lostPoints.toFixed(1)} / ${maxPoints.toFixed(1)} points</small></div>
        ${ranked ? `<div><h3 data-daily-rank>${standing()}</h3><b>Players today</b></div>` : ''}
      </div></div>
      <div class="daily-info-text" id="daily-info" hidden>
        <p>Open a hand to see every bid. Percentages estimate exact calls from ${simulationCount.toLocaleString()} shared simulated deals per hand. Equal estimates share credit. ${standard ? 'A new daily challenge arrives at midnight UTC.' : ''}</p>
        <p>Expected points earned ${earnedPoints.toFixed(1)} / ${maxPoints.toFixed(1)} possible.</p>
      </div>
      ${ranked ? `<div class="daily-tabs" role="tablist" aria-label="Daily Bid">
        <button role="tab" id="daily-tab-results" data-tab="results" aria-controls="daily-panel-results">Results</button>
        <button role="tab" id="daily-tab-leaderboard" data-tab="leaderboard" aria-controls="daily-panel-leaderboard">Leaderboard</button>
        <button role="tab" id="daily-tab-history" data-tab="history" aria-controls="daily-panel-history">History</button></div>
      <div role="tabpanel" id="daily-panel-results" data-panel="results" aria-labelledby="daily-tab-results">` : '<div>'}
      <div class="daily-row daily-key"><span>Hand</span><span>Your bid</span><span>Best bid</span><span>Score</span></div>
      ${rows
        .map(
          (
            row,
            i,
          ) => `<details><summary class="daily-row"><span>${i + 1} ${icon('right')}</span><span>${game.bids[i] ?? 'Time'}<small>${row.chance === null ? '—' : percent(row.chance)}</small></span>
      <span>${row.optimal.join(' / ')}<small>${percent(row.best)}</small></span><b style="color:${scoreColor(row.score)}">${row.score.toFixed(1)}</b></summary>
      <div class="daily-detail">${hands[i].count} players · ${hands[i].size} ${hands[i].size === 1 ? 'card' : 'cards'} each${cards(hands[i].hand)}
      ${game.rates[i].map((p, j) => `<div><span>Bid ${j}</span><i style="width:${percent(p)}"></i><b>${percent(p)}</b></div>`).join('')}</div></details>`,
        )
        .join('')}
      ${standard ? '<button class="gold full" data-daily="share">Share result</button><p class="daily-share-status" role="status"></p><textarea class="daily-share-copy" aria-label="Result to copy" readonly hidden></textarea>' : ''}
      ${standard ? '' : '<button class="gold full" data-daily="again">Play again</button>'}
      </div>
      ${ranked ? `<div role="tabpanel" id="daily-panel-leaderboard" data-panel="leaderboard" aria-labelledby="daily-tab-leaderboard">${rankings()}</div>
      <div role="tabpanel" id="daily-panel-history" data-panel="history" aria-labelledby="daily-tab-history">${history?.played ? historyPanel(history, day, scoreColor) : '<p class="daily-empty">Past scores are unavailable.</p>'}</div>` : ''}
      ${standard ? '<p class="daily-next">Next hands in <b role="timer"></b></p>' : ''}
      ${customize}<button class="outline full" data-daily="close">${atTable ? 'Back to table' : 'Close'}</button>`)
    if (standard) {
      const clock = body.querySelector('.daily-next b')
      const tick = () => {
        if (day !== today()) return clock.closest('p').innerHTML = '<button class="gold full" data-daily="reload">Play today’s hands</button>', clearInterval(countdown)
        clock.textContent = untilNext(Date.now())
      }
      clearInterval(countdown)
      countdown = setInterval(tick, 1000)
      tick()
    }
    if (ranked) {
      selectTab(tab)
      clearInterval(refresher)
      refresher = setInterval(refreshRankings, 30000)
    }
  }
  dialog.onkeydown = (event) => {
    if (event.target.getAttribute('role') !== 'tab' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    event.preventDefault()
    const tabs = ['results', 'leaderboard', 'history']
    selectTab(tabs[(tabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : 2)) % 3], true)
  }
  dialog.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.tab) {
      selectTab(button.dataset.tab)
      if (tab === 'leaderboard') refreshRankings()
      return
    }
    if (button.dataset.daily === 'info') {
      const text = body.querySelector('#daily-info')
      text.hidden = !text.hidden
      button.setAttribute('aria-expanded', !text.hidden)
      return
    }
    if (button.dataset.daily === 'share' && standard && shareText) {
      const status = body.querySelector('.daily-share-status')
      const copy = body.querySelector('.daily-share-copy')
      return shareDaily(shareText).then((result) => {
        if (!status.isConnected) return
        status.textContent = result === 'copied' ? 'Result copied to clipboard.' : result === 'manual' ? 'Select and copy your result below.' : ''
        copy.hidden = result !== 'manual'
        if (result === 'manual') {
          copy.value = shareText
          copy.focus()
          copy.select()
        }
      })
    }
    if (button.dataset.daily === 'reload') return openDaily()
    if (button.dataset.daily === 'signin') {
      const account = document.querySelector('#identity-button')
      if (!account) return openDaily()
      // Signing in reloads the page. This brings the player back to their score.
      sessionStorage['daily-return'] = '1'
      dialog.close()
      account.click()
      return
    }
    if (button.dataset.daily === 'close') return dialog.close()
    if (button.dataset.daily === 'unlimited' || button.dataset.daily === 'daily' || button.dataset.daily === 'again') {
      if (button.dataset.daily === 'again') unlimitedSession = null
      return openDaily(button.dataset.daily === 'daily' ? 'daily' : 'unlimited')
    }
    if (button.dataset.daily === 'settings') return configure()
    if (button.dataset.daily === 'reset') return restart({ ...defaults, timeLimit: 15 })
    if (button.dataset.daily === 'start') {
      analyze()
      startHand()
    }
    if (button.dataset.daily === 'retry') {
      analyze()
      finish()
    }
    if (button.dataset.bid !== undefined) submit(Number(button.dataset.bid))
  }
  stopDaily = () => {
    controller.abort()
    clearInterval(timer)
    clearInterval(refresher)
    clearInterval(countdown)
    clearTimeout(transition)
    worker?.terminate()
    dialog.onclick = null
    dialog.onkeydown = null
    stopDaily = null
  }
  dialog.onclose = () => {
    if (!dialog.open) stopDaily?.()
  }
  if (!dialog.open) dialog.showModal()
  async function load() {
    if (standard) {
      show('<div class="daily-lock" role="status">Loading Daily Bid…</div>')
      const response = await request('/api/config')
      if (!response.ok) throw Error()
      ranked = (await response.json()).rankedDaily
      if (ranked && !(await sync())) return
      if (!active()) return
    }
    if (!ranked) {
      hands = standard ? dailyHands(day, activeSettings) : unlimitedSession.hands
      handCount = hands.length
      game = standard ? loadDay(day, hands, baseKey) : unlimitedSession.game
      prepareAnalysis(game, simulationCount)
    }
    date = new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
    })
    if (complete() || game.deadline) analyze()
    if (complete()) finish()
    else if (game.deadline) startHand()
    else intro()
  }
  return load().catch(() => {
    if (active()) unavailable()
  })
}
