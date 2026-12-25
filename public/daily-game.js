import { dailyHands, dailyTrials, defaults, lockBid, prepareAnalysis, scoreBid, scoreColor, trials } from './daily.js'
import { file, label } from './rules.js'
import { icon } from './icons.js'
import { dailyShareText, shareDaily } from './daily-share.js'

const percent = (p) => (p * 100).toFixed(1) + '%'
const baseKey = 'bridge.daily.v1'
const today = () => new Date().toISOString().slice(0, 10)
const timeOptions = [5, 10, 15, 20, 30, 0]
const dailySettings = { ...defaults, timeLimit: 15 }
let settings = { ...dailySettings }
let unlimitedSession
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
  const dialog = document.querySelector('#daily-game')
  const standard = mode === 'daily'
  const simulationCount = standard ? dailyTrials : trials
  const activeSettings = standard ? dailySettings : settings
  const day = today()
  if (!standard && !unlimitedSession) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]
    const hands = dailyHands(day, activeSettings, seed)
    unlimitedSession = { hands, game: { day, bids: [], rates: [], scores: [], deadline: 0 } }
  }
  const hands = standard ? dailyHands(day, activeSettings) : unlimitedSession.hands
  const handCount = hands.length
  const game = standard ? loadDay(day, hands, baseKey) : unlimitedSession.game
  prepareAnalysis(game, simulationCount)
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
    clearInterval(timer)
    clearTimeout(transition)
    worker?.terminate()
    openDaily('unlimited')
  }
  const date = new Date(game.day + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
  let timer,
    transition,
    worker,
    failed = false,
    shareText = ''
  dialog.innerHTML = `<div class="paneltitle"><h2>${icon('calendar')}${standard ? 'Daily Bid' : 'Unlimited Bid'}</h2><button class="plain" aria-label="Close daily" data-daily="close">${icon('x')}</button></div>
    <div class="daily-body"></div>`
  const body = dialog.querySelector('.daily-body')
  const save = () => {
    try {
      if (standard) localStorage.setItem(baseKey, JSON.stringify(game))
    } catch {}
  }
  const complete = () => game.bids.length === handCount
  const steps = () =>
    `<div class="daily-steps">${hands.map((_, i) => `<i class="${i < game.bids.length ? (game.bids[i] === null ? 'late' : 'done') : i === game.bids.length ? 'active' : ''}"></i>`).join('')}</div>`
  function show(html) {
    body.innerHTML = html
    dialog.scrollTop = 0
  }
  function analyze() {
    if (worker || game.rates.length === handCount) return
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
      <div class="daily-date">${standard ? date + ' · UTC' : 'Unlimited practice'}</div>
      ${cards([51, 37, 23, 9])}
      <h3>${resume ? 'Ready for the next hand?' : 'How well can you bid?'}</h3>
      <div class="daily-facts"><b>${handCount} ${handCount === 1 ? 'hand' : 'hands'}</b><b>${activeSettings.timeLimit ? activeSettings.timeLimit + 's each' : 'No time limit'}</b><b>${range(activeSettings.minPlayers, activeSettings.maxPlayers)} players</b><b>${range(activeSettings.minCards, activeSettings.maxCards)} ${activeSettings.maxCards === 1 ? 'card' : 'cards'}</b></div>
      <p>Choose the bid most likely to be exactly right. Each hand starts at 100 points. Lose one point per percentage point below the best exact-call chance.  ${activeSettings.timeLimit ? 'Timeouts score zero.' : ''}</p>
      <button class="gold" data-daily="start">${resume ? 'Resume · Hand ' + (game.bids.length + 1) : standard ? 'Start today’s challenge' : 'Play'} ${icon('right')}</button>
      ${customize}<small>${standard ? 'One daily run on this browser.' : 'Play as often as you like.'} ${activeSettings.timeLimit ? 'The current timer continues if you leave.' : 'There is no time limit.'} Your table stays live.</small></div>`)
  }
  function startHand() {
    if (complete()) return finish()
    const index = game.bids.length
    const { hand, count, size } = hands[index]
    if (!game.deadline) {
      game.deadline = activeSettings.timeLimit ? Date.now() + activeSettings.timeLimit * 1000 : -1
      save()
    }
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
      const left = game.deadline - Date.now()
      if (left <= 0) return submit(null)
      clock.textContent = Math.ceil(left / 1000) + 's'
      clock.classList.toggle('late', left <= 4000)
      bar.style.transform = `scaleX(${left / (activeSettings.timeLimit * 1000)})`
    }
    timer = setInterval(tick, 80)
    tick()
  }
  function submit(bid) {
    if (!lockBid(game, hands, bid, Date.now())) return
    clearInterval(timer)
    save()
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
  function finish() {
    if (game.rates.length < handCount) {
      show(`<div class="daily-intro"><h3>${failed ? 'Scoring interrupted' : 'Scoring your bids…'}</h3><p>${game.rates.length} of ${handCount} ${handCount === 1 ? 'hand' : 'hands'} analyzed · ${simulationCount.toLocaleString()} deals per bid</p>
       ${failed ? '<button class="gold" data-daily="retry">Retry scoring</button>' : ''}</div>`)
      return
    }
    const rows = game.rates.map((rates, i) => scoreBid(rates, game.bids[i]))
    const total = rows.reduce((a, b) => a + b.score, 0)
    const maxPoints = game.scores.reduce((sum, scores) => sum + Math.max(...scores), 0)
    const earnedPoints = game.scores.reduce((sum, scores, i) => sum + (game.bids[i] === null ? 0 : scores[game.bids[i]]), 0)
    const lostPoints = maxPoints - earnedPoints
    const callScore = total / handCount
    const pointsScore = maxPoints ? (earnedPoints / maxPoints) * 100 : 100
    if (standard) shareText = dailyShareText(game.day, rows, earnedPoints, maxPoints, new URL('/?daily=1', location.origin).href)
    show(`<div class="daily-result"><span class="daily-date">${standard ? date + ' · UTC' : 'Unlimited practice'}</span>
      <div class="daily-result-stats">
        <div><h3 style="color:${scoreColor(callScore)}">${percent(total / (100 * handCount))}</h3><b>Exact call score</b><small>${total.toFixed(1)} / ${100 * handCount} points</small></div>
        <div><h3 style="color:${scoreColor(pointsScore, lostPoints === 0)}">${maxPoints ? percent(lostPoints / maxPoints) : '0.0%'}</h3><b>Expected points lost</b><small>${lostPoints.toFixed(1)} / ${maxPoints.toFixed(1)} points</small></div>
      </div></div>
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
      <p>Open a hand to see every bid. Percentages estimate exact calls from ${simulationCount.toLocaleString()} shared simulated deals per hand. Equal estimates share credit. ${standard ? 'A new daily challenge arrives at midnight UTC.' : ''}</p>
      <p>Expected points earned ${earnedPoints.toFixed(1)} / ${maxPoints.toFixed(1)} possible.</p>
      ${standard ? '<button class="gold full" data-daily="share">Share result</button><p class="daily-share-status" role="status"></p><textarea class="daily-share-copy" aria-label="Result to copy" readonly hidden></textarea>' : ''}
      ${standard ? '' : '<button class="gold full" data-daily="again">Play again</button>'}
      ${customize}<button class="outline full" data-daily="close">Back to table</button>`)
  }
  dialog.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button) return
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
    if (button.dataset.daily === 'close') dialog.close()
    if (button.dataset.daily === 'unlimited' || button.dataset.daily === 'daily' || button.dataset.daily === 'again') {
      clearInterval(timer)
      clearTimeout(transition)
      worker?.terminate()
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
  dialog.onclose = () => {
    clearInterval(timer)
    clearTimeout(transition)
    worker?.terminate()
    dialog.onclick = null
  }
  if (!dialog.open) dialog.showModal()
  if (complete() || game.deadline) analyze()
  if (complete()) finish()
  else if (game.deadline) startHand()
  else intro()
}
