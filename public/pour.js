import { createRun, credit } from './hand-walk.js'
import { face, suit } from './rules.js'

// The idea behind every percentage on the site, on one real hand. Deals are imagined, played out and
// dropped into piles, and the share of wins settles down.
export const games = 300
const lead = 45
const seats = ['You', 'West', 'North', 'East']
const tones = ['#75dab0', '#f3cb84', '#5b7a78']
const names = ['Win', 'Tie', 'Loss']
const high = 262
const fall = 420
// The first games are slow enough to follow. Then they pour.
export const starts = []
for (let i = 0, at = 300; i < games; i++) {
  starts.push(at)
  at += i < 3 ? 1150 : i < 8 ? 420 : i < 28 ? 130 : 19
}
const length = starts.at(-1) + 700
const flight = (i) => (i < 3 ? 800 : i < 8 ? 300 : 90)

export function playGames() {
  const run = createRun(games)
  const results = []
  let sum = 0
  return {
    results,
    warmup: run.warmup,
    add() {
      run.add()
      const { scores, hands } = run.trials.at(-1).paths.find(({ action }) => action === lead)
      const share = credit(scores)
      sum += share
      results.push({ hands, pile: share === 1 ? 0 : share ? 1 : 2, rate: sum / (results.length + 1) })
    },
  }
}

export function mountPour(root) {
  root.className = 'pour'
  root.innerHTML = '<canvas role="img" aria-label="Simulated games drop into win, tie and loss piles"></canvas><div class="pour-foot"><span></span><button class="outline" data-pour>Replay</button></div>'
  const canvas = root.querySelector('canvas')
  const pen = canvas.getContext('2d')
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const font = getComputedStyle(root).fontFamily
  const play = playGames()
  let begun, seen = false, warm = true, wide = 0
  const text = (words, x, y, { size = 12, weight = 400, color = '#f7f5ec', align = 'center' } = {}) => {
    pen.font = `${weight} ${size}px ${font}`
    pen.fillStyle = color
    pen.textAlign = align
    pen.fillText(words, x, y)
  }
  const box = (x, y, w, h, r, color) => {
    pen.fillStyle = color
    pen.beginPath()
    pen.roundRect(x, y, w, h, r)
    pen.fill()
  }
  const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3

  function hands(i, t) {
    const { hands } = play.results[i]
    const w = wide > 480 ? 26 : 21, h = w * 1.36
    hands.forEach((cards, seat) => {
      const x = (wide * (seat + 0.5)) / 4
      text(seats[seat], x, 11, { size: 11, color: '#9daead' })
      cards.forEach((card, k) => {
        const p = i < 8 ? ease((t - (k * 4 + seat) * flight(i) * 0.045) / (flight(i) * 0.5)) : 1
        if (!p) return
        const cx = wide / 2 + (x + (k - 1) * (w + 2) - wide / 2) * p - w / 2, cy = 66 + (18 - 66) * p
        pen.globalAlpha = p
        box(cx, cy, w, h, 3, '#f7f5ec')
        const color = suit(card) % 2 ? '#17211f' : '#c8352b'
        text(face(card), cx + w / 2, cy + h * 0.45, { size: w * 0.48, weight: 700, color })
        text('♦♣♥♠'[suit(card)] + '\ufe0e', cx + w / 2, cy + h * 0.88, { size: w * 0.46, color })
        pen.globalAlpha = 1
      })
    })
  }
  function draw(now) {
    const floor = 166, top = 64
    pen.clearRect(0, 0, wide, high)
    let landed = 0, current = -1
    const gap = 10, bin = (wide - 2 * gap) / 3
    const step = Math.min(8, Math.floor(bin / 14)), size = step - 1.5
    const across = Math.floor((bin - 8) / step)
    const piles = [0, 0, 0]
    for (let k = 0; k < 3; k++) box(k * (bin + gap), top + 6, bin, floor - top - 2, 8, '#ffffff0a')
    for (let i = 0; i < play.results.length; i++) {
      const since = now - starts[i]
      if (since < 0) break
      current = i
      const { pile } = play.results[i]
      const drop = since - flight(i)
      if (drop < 0) continue
      const n = piles[pile]++
      const x = pile * (bin + gap) + (bin - across * step) / 2 + (n % across) * step
      const y = floor - step * (Math.floor(n / across) + 1)
      const t = Math.min(1, drop / fall)
      if (t === 1) landed = i + 1
      box(wide / 2 + (x - wide / 2) * ease(t * 1.4), 56 + (y - 56) * t * t, size, size, 1.5, tones[pile])
    }
    if (current >= 0) hands(current, now - starts[current])
    piles.forEach((n, k) => text(`${names[k]} ${n}`, k * (bin + gap) + bin / 2, floor + 18, { weight: 700, color: k === 2 ? '#a9c0be' : tones[k] }))
    // The share of wins so far.
    const left = 0, right = wide - 66, low = high - 6, tall = 56
    pen.strokeStyle = '#ffffff24'
    pen.lineWidth = 1
    pen.beginPath()
    for (const y of [low, low - tall / 2, low - tall]) { pen.moveTo(left, y); pen.lineTo(right, y) }
    pen.stroke()
    if (landed) {
      pen.strokeStyle = tones[0]
      pen.lineWidth = 2.5
      pen.lineJoin = 'round'
      pen.beginPath()
      for (let i = 0; i < landed; i++) pen.lineTo(left + ((right - left) * i) / (games - 1), low - tall * play.results[i].rate)
      pen.stroke()
      const { rate } = play.results[landed - 1]
      box(left + ((right - left) * (landed - 1)) / (games - 1) - 3, low - tall * rate - 3, 6, 6, 3, tones[0])
      text(Math.round(100 * rate) + '%', wide, low - tall / 2 + 2, { size: 24, weight: 800, align: 'right' })
      text('wins', wide, low - tall / 2 + 18, { size: 12, color: '#9daead', align: 'right' })
    }
    const words = `${landed} simulated ${landed === 1 ? 'game' : 'games'}`
    const label = root.querySelector('.pour-foot span')
    if (label.textContent !== words) label.textContent = words
  }
  function resize() {
    const next = canvas.clientWidth
    if (!next || next === wide) return
    wide = next
    const scale = devicePixelRatio || 1
    canvas.width = wide * scale
    canvas.height = high * scale
    pen.setTransform(scale, 0, 0, scale, 0, 0)
    if (begun !== undefined && performance.now() - begun > length) draw(length)
  }
  let running = false
  function frame() {
    running = false
    if (!root.isConnected) return watch.disconnect(), sizes.disconnect()
    if (!seen) return
    const until = performance.now() + 9
    while (warm && performance.now() < until) warm = play.warmup()
    if (!warm) while (play.results.length < games && performance.now() < until) play.add()
    const ready = still ? play.results.length === games : play.results.length > 12
    if (ready) {
      begun ??= performance.now() - (still ? length : 0)
      const now = performance.now() - begun
      draw(now)
      if (now > length && play.results.length === games) {
        canvas.setAttribute('aria-label', `Of ${games} simulated games, ${names.map((name, k) => `${name.toLowerCase()} ${play.results.filter(({ pile }) => pile === k).length}`).join(', ')}. The win chance settles at ${Math.round(100 * play.results.at(-1).rate)}%.`)
        return
      }
    }
    go()
  }
  function go() {
    if (running) return
    running = true
    requestAnimationFrame(frame)
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(canvas)
  const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) go() }, { threshold: 0.3 })
  watch.observe(canvas)
  root.querySelector('[data-pour]').addEventListener('click', () => {
    begun = performance.now()
    go()
  })
}
