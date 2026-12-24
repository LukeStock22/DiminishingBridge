import { dailyHands, defaults, handTime, lockBid, scoreBid, trials } from './daily.js'
import { file, label } from './rules.js'
import { icon } from './icons.js'

const percent = (p) => (p * 100).toFixed(1) + '%'
const baseKey = 'bridge.daily.v1'
const today = () => new Date().toISOString().slice(0, 10)
let settings = defaults
try {
  const stored = JSON.parse(localStorage.getItem(baseKey + '.settings'))
  if (stored) {
    const next = Object.fromEntries(Object.keys(defaults).map((k) => [k, stored[k]]))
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

export function openDaily() {
  const dialog = document.querySelector('#daily-game')
  const standard = JSON.stringify(settings) === JSON.stringify(defaults)
  const key = standard ? baseKey : baseKey + '.' + Object.values(settings).join('-')
  const day = today()
  const hands = dailyHands(day, settings)
  const handCount = hands.length
  const game = loadDay(day, hands, key)
  const customize = '<button class="outline full" data-daily="settings">Customize challenge</button>'
  function configure() {
    const field = (key, title, min, max) =>
      `<label>${title}<select name="${key}">${Array.from({ length: max - min + 1 }, (_, i) => `<option ${settings[key] === min + i ? 'selected' : ''}>${min + i}</option>`).join('')}</select></label>`
    show(`<form class="daily-config">
      ${field('rounds', 'Rounds', 1, 30)}
      <fieldset><legend>Players</legend>${field('minPlayers', 'Min', 3, 8)}${field('maxPlayers', 'Max', 3, 8)}</fieldset>
      <fieldset><legend>Cards per player</legend>${field('minCards', 'Min', 1, 17)}${field('maxCards', 'Max', 1, 17)}</fieldset>
      <p>Only combinations that fit 52 cards are dealt. Each setup has its own daily score. The standard seven hands stay separate.</p>
      <p role="alert"></p>
      <button class="gold full">Apply settings</button>
      <button type="button" class="outline full" data-daily="reset">Restore defaults</button>
    </form>`)
    body.querySelector('form').onsubmit = (e) => {
      e.preventDefault()
      const next = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, Number(v)]))
      try {
        dailyHands(day, next)
      } catch (err) {
        body.querySelector('[role=alert]').textContent = err.message
        return
      }
      restart(next)
    }
  }
  function restart(next) {
    settings = next
    try {
      localStorage.setItem(baseKey + '.settings', JSON.stringify(settings))
    } catch {}
    worker?.terminate()
    openDaily()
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
    failed = false
  dialog.innerHTML = `<div class="paneltitle"><h2>${icon('calendar')}${standard ? 'Daily Bid' : 'Custom Bid'}</h2><button class="plain" aria-label="Close daily" data-daily="close">${icon('x')}</button></div>
    <div class="daily-body"></div>`
  const body = dialog.querySelector('.daily-body')
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify(game))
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
    worker.postMessage(hands.slice(offset))
  }
  function intro() {
    const resume = game.bids.length > 0
    const range = (low, high) => (low === high ? low : low + '–' + high)
    show(`<div class="daily-intro">
      <div class="daily-date">${date} · UTC</div>
      ${cards([51, 37, 23, 9])}
      <h3>${resume ? 'Ready for the next hand?' : 'How well can you bid?'}</h3>
      <div class="daily-facts"><b>${handCount} ${handCount === 1 ? 'hand' : 'hands'}</b><b>15s each</b><b>${range(settings.minPlayers, settings.maxPlayers)} players</b><b>${range(settings.minCards, settings.maxCards)} ${settings.maxCards === 1 ? 'card' : 'cards'}</b></div>
      <p>Choose the bid most likely to be exactly right. Each hand starts at 100 points. Lose one point per percentage point below the best exact-call chance. Timeouts score zero.</p>
      <button class="gold" data-daily="start">${resume ? 'Resume · Hand ' + (game.bids.length + 1) : 'Start today’s challenge'} ${icon('right')}</button>
      ${customize}<small>One run per setup each day on this browser. The current timer continues if you leave. Your table stays live.</small></div>`)
  }
  function startHand() {
    if (complete()) return finish()
    const index = game.bids.length
    const { hand, count, size } = hands[index]
    if (!game.deadline) {
      game.deadline = Date.now() + handTime
      save()
    }
    show(`${steps()}<div class="daily-head"><div><span class="daily-date">Hand ${index + 1} of ${handCount}</span>
      <h3>${count} players · ${size} ${size === 1 ? 'card' : 'cards'} each</h3></div>
      <b class="daily-clock" role="timer"></b></div>
      <div class="daily-timer"><i></i></div>
      <div class="daily-felt">${cards(hand)}<small>♠ Spades trump · ${52 - count * size} out of play</small></div>
      <h4>How many tricks? <span>Tap once to lock</span></h4>
      <div class="daily-options">${Array.from({ length: size + 1 }, (_, i) => `<button data-bid="${i}" aria-label="Bid ${i}">${i}</button>`).join('')}</div>`)
    const clock = body.querySelector('.daily-clock'),
      bar = body.querySelector('.daily-timer i')
    function tick() {
      const left = game.deadline - Date.now()
      if (left <= 0) return submit(null)
      clock.textContent = Math.ceil(left / 1000) + 's'
      clock.classList.toggle('late', left <= 4000)
      bar.style.transform = `scaleX(${left / handTime})`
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
      show(`<div class="daily-intro"><h3>${failed ? 'Scoring interrupted' : 'Scoring your bids…'}</h3><p>${game.rates.length} of ${handCount} ${handCount === 1 ? 'hand' : 'hands'} analyzed · ${trials.toLocaleString()} deals per bid</p>
       ${failed ? '<button class="gold" data-daily="retry">Retry scoring</button>' : ''}</div>`)
      return
    }
    const rows = game.rates.map((rates, i) => scoreBid(rates, game.bids[i]))
    const total = rows.reduce((a, b) => a + b.score, 0)
    show(`<div class="daily-result"><span class="daily-date">${date} · UTC</span>
      <h3>${total.toFixed(1)} <small>/ ${100 * handCount}</small></h3>
      <b>${rows.filter((r) => r.score === 100).length} of ${handCount} best bids</b></div>
      <div class="daily-row daily-key"><span>Hand</span><span>Your bid</span><span>Best bid</span><span>Score</span></div>
      ${rows
        .map(
          (
            row,
            i,
          ) => `<details><summary class="daily-row"><span>${i + 1} ${icon('right')}</span><span>${game.bids[i] ?? 'Time'}<small>${row.chance === null ? '—' : percent(row.chance)}</small></span>
      <span>${row.optimal.join(' / ')}<small>${percent(row.best)}</small></span><b>${row.score.toFixed(1)}</b></summary>
      <div class="daily-detail">${hands[i].count} players · ${hands[i].size} ${hands[i].size === 1 ? 'card' : 'cards'} each${cards(hands[i].hand)}
      ${game.rates[i].map((p, j) => `<div><span>Bid ${j}</span><i style="width:${percent(p)}"></i><b>${percent(p)}</b></div>`).join('')}</div></details>`,
        )
        .join('')}
      <p>Open a hand to see every bid. Percentages estimate exact calls from ${trials.toLocaleString()} shared simulated deals per hand. Equal estimates share credit. A new challenge arrives at midnight UTC.</p>
      ${customize}<button class="outline full" data-daily="close">Back to table</button>`)
  }
  dialog.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.dataset.daily === 'close') dialog.close()
    if (button.dataset.daily === 'settings') return configure()
    if (button.dataset.daily === 'reset') return restart(defaults)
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
