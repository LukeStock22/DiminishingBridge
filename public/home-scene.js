import game from './home-game.js'
import { face, suit, winner } from './rules.js'
import { icon } from './icons.js'

// Replays a recorded CPU game on a 3D table. Every percentage comes from the
// production search, saved by scripts/home-game.js, so nothing is simulated here.
const players = [
  { name: 'Felix', avatar: 'fox', color: '#75dab0' },
  { name: 'Olive', avatar: 'owl', color: '#7fa9e6' },
  { name: 'Atlas', avatar: 'lion', color: '#f3cb84' },
  { name: 'Bruno', avatar: 'bear', color: '#e8937c' },
]
const suits = ['♦', '♣', '♥', '♠']
const cardName = (c) => face(c) + suits[suit(c)] + '︎'
const percent = (p) => Math.round(p * 100) + '%'
const tilt = 46

export const sceneMarkup = `<div class="scene" aria-hidden="true">
    <div class="scene-hud"><div class="scene-steps">${Array.from({ length: game.total }, (_, i) => `<i style="--h:${(game.total - i) / game.total}"></i>`).join('')}</div>
      <p><b data-round></b><span data-size></span></p></div>
    <div class="scene-stage"><div class="scene-world">
      ${[5, 4, 3, 2, 1].map((i) => `<div class="scene-edge" style="transform:translateZ(${-i * 7}px)"></div>`).join('')}
      <div class="scene-felt"></div></div>
      ${players.map((p, i) => `<div class="scene-seat" data-player="${i}" style="--tone:${p.color}"><img src="/avatars/${p.avatar}.png" alt="" width="40" height="40"><span><b>${p.name}</b><small></small></span><em></em></div>`).join('')}
    </div>
    <p class="scene-status"></p>
  </div>
  <div class="home-analysis">
    <div class="home-share" aria-hidden="true"><h3>Win chance</h3>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none">${players.map((p) => `<path fill="${p.color}"/>`).join('')}</svg>
      <ul>${players.map((p) => `<li style="--tone:${p.color}">${p.name}<b></b></li>`).join('')}</ul></div>
    <div class="home-choices" aria-hidden="true"><h3><span></span><small></small></h3><div></div></div>
    <div class="home-analysis-foot"><span>CPU game replay</span>
      <button class="plain" data-do="guide">How the analysis works</button>
      <button class="plain scene-pause" aria-label="Pause animation">${icon('pause')}</button></div>
  </div>`

export function startScene(root) {
  const $ = (selector) => root.querySelector(selector)
  const stage = $('.scene-stage')
  const world = $('.scene-world')
  const pause = $('.scene-pause')
  const status = $('.scene-status')
  const columns = $('.home-choices > div')
  const seats = [...root.querySelectorAll('.scene-seat')]
  const shares = [...root.querySelectorAll('.home-share li b')]
  const areas = [...root.querySelectorAll('.home-share path')]
  const steps = [...root.querySelectorAll('.scene-steps i')]
  let cards = []
  let narrow = false
  let history = []
  let held = false
  let visible = true
  // With reduced motion, jump to a finished decision and wait for Play.
  let instant = matchMedia('(prefers-reduced-motion: reduce)').matches

  // Time advances only while the scene is on screen and playing.
  function wait(ms) {
    return new Promise((resolve, reject) => {
      let last
      function frame(now) {
        if (!root.isConnected) return reject(stopped)
        if (visible && !held) ms -= Math.min(50, now - (last ?? now))
        last = now
        if (instant || ms <= 0) resolve()
        else requestAnimationFrame(frame)
      }
      if (instant) resolve()
      else requestAnimationFrame(frame)
    })
  }
  function hold(value) {
    held = value
    pause.innerHTML = icon(held ? 'play' : 'pause')
    pause.setAttribute('aria-label', held ? 'Play animation' : 'Pause animation')
  }
  pause.onclick = () => hold(!held)

  const pose = (x, y, z, rx, rz, flip, scale = 1) =>
    `translate3d(${x}px,${y}px,${z}px) rotateX(${rx}deg) rotateZ(${rz}deg) rotateY(${flip}deg) scale(${scale})`
  function place(card) {
    const { at, seat, i, n } = card
    const edge = narrow ? 205 : 345
    if (at === 'deck') return pose(0, 0, 4 + card.order * 0.8, 0, card.turn / 3, 180, 0.9)
    if (at === 'hand') {
      const r = i - (n - 1) / 2
      if (seat === 0) return pose(r * (narrow ? 84 : 98), (narrow ? 246 : 266) + Math.abs(r) * 2, 66 + i * 1.5 + (card.lift ? 26 : 0), -tilt + 4, r * 2.6, 0, 1.12)
      const [x, y] = [[], [-edge, -14], [0, narrow ? -222 : -236], [edge, -14]][seat]
      return pose(x + r * 21, y, 48 + i * 1.5, -tilt + 6, r * 7, 180, 0.62)
    }
    const [x, y] = [[0, 24], [-96, -44], [0, -112], [96, -44]][at === 'won' ? card.taker : seat]
    if (at === 'trick') return pose(x, y, 8 + card.order * 1.5, 0, card.turn, 0)
    const [tx, ty] = [[0, 330], [-edge - 40, 0], [0, -300], [edge + 40, 0]][card.taker]
    return pose(tx, ty, 30, 0, card.turn, 0, 0.4)
  }
  function move(card, change, { duration = 620, delay = 0, lift = 0, easing = 'cubic-bezier(.22,.8,.24,1)' } = {}) {
    const from = card.el.style.transform
    Object.assign(card, change)
    const to = place(card)
    card.el.style.transform = to
    if (instant || !from) return
    const middle = lift && { transform: to.replace(/translate3d\((.*?)px,(.*?)px,(.*?)px\)/, (_, x, y, z) => {
      const [, fx, fy, fz] = from.match(/translate3d\((.*?)px, ?(.*?)px, ?(.*?)px\)/).map(Number)
      return `translate3d(${(fx + +x) / 2}px,${(fy + +y) / 2}px,${Math.max(fz, +z) + lift}px)`
    }), offset: 0.55 }
    card.el.animate([{ transform: from }, ...(middle ? [middle] : []), { transform: to }], { duration, delay, easing, fill: 'backwards' })
  }
  function addCard(id, seat, i, n, order) {
    const el = document.createElement('div')
    el.className = 'scene-card' + (suit(id) % 2 ? '' : ' red')
    el.innerHTML = `<div class="scene-face"><span>${face(id)}<small>${suits[suit(id)]}︎</small></span><b>${suits[suit(id)]}︎</b></div><div class="scene-back"></div>${seat ? '' : '<div class="scene-chip"></div>'}`
    const card = { id, seat, i, n, order, at: 'deck', turn: ((id * 37) % 17) - 8, el }
    el.style.transform = place(card)
    world.append(el)
    cards.push(card)
    return card
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = stage
    if (!w || !h) return
    const next = w < 620
    stage.style.setProperty('--fit', Math.min(w / (next ? 540 : 940), h / (next ? 520 : 590)))
    if (next === narrow) return
    narrow = next
    root.classList.toggle('narrow', narrow)
    for (const card of cards) card.el.style.transform = place(card)
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(stage)
  const sight = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting))
  sight.observe(root)

  // The four shares fill the height, so the areas always add to 100%. The game so far fills the width.
  function drawShares(rows, span = rows.length - 1) {
    if (rows.length === 1) rows = [rows[0], rows[0]]
    const x = (i) => (i / Math.max(1, span)) * 300
    let base = rows.map(() => 100)
    areas.forEach((path, seat) => {
      const top = rows.map((row, i) => base[i] - row[seat] * 100)
      const line = (ys) => ys.map((y, i) => x(i).toFixed(1) + ' ' + y.toFixed(1))
      path.setAttribute('d', 'M' + [...line(top), ...line(base).reverse()].join('L') + 'Z')
      base = top
    })
    shares.forEach((b, seat) => (b.textContent = percent(rows.at(-1)[seat])))
  }
  async function pushShare(share) {
    const from = history.at(-1) ?? share
    history.push(share)
    if (instant) return drawShares(history)
    const start = performance.now()
    const settled = history.slice(0, -1)
    const length = history.length
    await new Promise((resolve) => {
      function frame(now) {
        const t = Math.min(1, (now - start) / 520)
        const ease = 1 - (1 - t) ** 3
        const row = share.map((p, i) => from[i] + (p - from[i]) * ease)
        drawShares([...settled, row], settled.length - 1 + ease)
        if (t < 1 && root.isConnected && length === history.length) requestAnimationFrame(frame)
        else resolve()
      }
      requestAnimationFrame(frame)
    })
  }

  async function analyze(record, kind) {
    const [title, count] = $('.home-choices h3').children
    title.textContent = kind === 'bid' ? 'Win chance by bid' : 'Win chance by card'
    // Cards read left to right in the same order as the hand.
    const checks = kind === 'bid' ? record.steps : record.steps.map((rows) => [...rows].reverse())
    const last = checks.at(-1)
    const best = last.reduce((a, b) => (b[1] > a[1] ? b : a))[0]
    const chosen = kind === 'bid' ? record.choice : record.card
    const high = Math.max(0.05, ...last.map((row) => row[1]))
    columns.innerHTML = last.map(([action]) => `<div class="${kind === 'card' && suit(action) % 2 === 0 ? 'red' : ''}"><b></b><i></i><span>${kind === 'bid' ? action : cardName(action)}</span></div>`).join('')
    const mine = cards.filter((c) => c.seat === 0 && c.at === 'hand')
    for (const card of mine) card.el.classList.toggle('blocked', kind === 'card' && !last.some(([action]) => action === card.id))
    for (const [k, rows] of checks.entries()) {
      count.textContent = game.checkpoints[k].toLocaleString('en-US') + ' simulations'
      rows.forEach(([action, win], i) => {
        const column = columns.children[i]
        column.style.setProperty('--level', Math.min(1.1, win / high))
        column.firstChild.textContent = percent(win)
        if (kind === 'bid') return
        const card = mine.find((c) => c.id === action)
        card.el.lastChild.textContent = percent(win)
        card.el.classList.add('rated')
      })
      await wait(k ? 230 : 380)
    }
    columns.children[last.findIndex(([action]) => action === (chosen ?? best))].classList.add('chosen')
    if (kind === 'card') {
      const pick = mine.find((c) => c.id === chosen)
      pick.el.classList.add('chosen')
      move(pick, { lift: true }, { duration: 260 })
    }
    if (instant && kind === 'card') {
      drawShares(history)
      instant = false
      hold(true)
    }
    await wait(kind === 'bid' ? 750 : 620)
  }

  const tally = (seat, text) => (seats[seat].querySelector('small').textContent = text)
  async function playRound(round, index) {
    const number = game.total - round.size + 1
    for (const { el } of cards) el.remove()
    cards = []
    steps.forEach((step, i) => (step.className = i < number - 1 ? 'past' : i === number - 1 ? 'now' : ''))
    $('[data-round]').textContent = `Round ${number} of ${game.total}`
    $('[data-size]').textContent = round.size + (round.size === 1 ? ' card each' : ' cards each')
    seats.forEach((el, i) => {
      el.classList.remove('hit', 'turn')
      tally(i, round.scores[i] + ' pts')
    })
    status.textContent = 'Dealing'
    let order = 0
    for (let i = 0; i < round.size; i++)
      for (let seat = 0; seat < 4; seat++) addCard(round.hands[seat][i], seat, i, round.size, order++)
    // The next choices are already laid out while the cards go round.
    $('.home-choices h3').innerHTML = '<span>Win chance by bid</span><small></small>'
    columns.innerHTML = round.bid.steps[0].map(([action], i) => `<div class="waiting" style="--i:${i}"><b></b><i></i><span>${action}</span></div>`).join('')
    await wait(index ? 260 : 120)
    cards.forEach((card, i) => move(card, { at: 'hand' }, { delay: i * 46, duration: 640, lift: 90 }))
    await wait(cards.length * 46 + 620)

    status.textContent = 'Felix is choosing a bid'
    await analyze({ ...round.bid, choice: round.calls[0] }, 'bid')
    pushShare(round.bid.share)
    round.calls.forEach((call, i) => tally(i, 'Bid ' + call))
    status.textContent = 'Bids revealed'
    await wait(1100)

    const won = [0, 0, 0, 0]
    let turn = round.lead
    for (let t = 0; t < round.size; t++) {
      const trick = []
      for (let k = 0; k < 4; k++) {
        const play = round.plays[t * 4 + k]
        seats.forEach((el, i) => el.classList.toggle('turn', i === turn))
        status.textContent = players[turn].name + (k ? ' to play' : ' leads')
        if (play.steps && play.choice) await analyze(play, 'card')
        else await wait(turn ? 170 : 300)
        const card = cards.find((c) => c.id === play.card)
        for (const { el } of cards) el.classList.remove('rated', 'blocked', 'chosen')
        move(card, { at: 'trick', lift: false, order: k }, { lift: 70 })
        trick.push({ seat: turn, card: play.card })
        const hand = cards.filter((c) => c.seat === turn && c.at === 'hand')
        hand.forEach((c, i) => move(c, { i, n: hand.length }, { duration: 420 }))
        if (play.share) pushShare(play.share)
        turn = (turn + 1) % 4
        await wait(340)
      }
      turn = winner(trick).seat
      won[turn]++
      const best = cards.find((c) => c.id === winner(trick).card)
      best.el.classList.add('winning')
      status.textContent = players[turn].name + ' wins the trick'
      seats.forEach((el, i) => el.classList.toggle('turn', i === turn))
      won.forEach((n, i) => tally(i, `${n} of ${round.calls[i]} won`))
      await wait(680)
      for (const { card } of trick) {
        const item = cards.find((c) => c.id === card)
        item.el.classList.add('gone')
        move(item, { at: 'won', taker: turn }, { duration: 460, easing: 'cubic-bezier(.5,0,.8,.5)' })
      }
      await wait(380)
    }
    seats.forEach((el, i) => {
      el.classList.remove('turn')
      el.classList.toggle('hit', round.earned[i] >= 10)
      el.querySelector('em').textContent = '+' + round.earned[i]
      el.querySelector('em').className = ''
      void el.offsetWidth
      el.querySelector('em').className = 'show'
      tally(i, round.scores[i] + round.earned[i] + ' pts')
    })
    status.textContent = 'Exact bids earn 10 extra'
    await wait(1700)
  }

  const stopped = Symbol('stopped')
  async function run() {
    for (;;) {
      history = [game.rounds[0].bid.share]
      drawShares(history)
      for (const [i, round] of game.rounds.entries()) await playRound(round, i)
      const champion = game.final.indexOf(Math.max(...game.final))
      await pushShare(players.map((_, i) => Number(i === champion)))
      status.textContent = `${players[champion].name} wins, ${game.final[champion]} to ${Math.max(...game.final.filter((_, i) => i !== champion))}`
      seats[champion].classList.add('turn')
      await wait(3600)
    }
  }
  function lean(event) {
    if (event.pointerType !== 'mouse' || held || instant) return
    root.classList.add('leaning')
    const box = stage.getBoundingClientRect()
    world.style.setProperty('--lean-x', ((event.clientX - box.left) / box.width - 0.5) * 7 + 'deg')
    world.style.setProperty('--lean-y', ((event.clientY - box.top) / box.height - 0.5) * -5 + 'deg')
  }
  root.addEventListener('pointermove', lean)
  hold(false)
  resize()
  run().catch((error) => {
    sizes.disconnect()
    sight.disconnect()
    if (error !== stopped) throw error
  })
}
