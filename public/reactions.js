// Extra animations: a full-screen joke about the player who just made a very good or very bad
// choice. It sits above the page, so a table update cannot cut it short, and a tap ends it.
const still = matchMedia('(prefers-reduced-motion: reduce)')

// Where each animal's eyes and nose are, as shares of its picture, so everything lands on the face.
const faces = {
  lion: { eyes: [0.375, 0.635, 0.45], nose: [0.53, 0.57] },
  fox: { eyes: [0.38, 0.605, 0.57], nose: [0.495, 0.71] },
  owl: { eyes: [0.305, 0.665, 0.285], nose: [0.5, 0.37], hat: -2 },
  bear: { eyes: [0.375, 0.625, 0.51], nose: [0.5, 0.63] },
  panda: { eyes: [0.38, 0.62, 0.57], nose: [0.5, 0.63] },
  tiger: { eyes: [0.14, 0.28, 0.41], nose: [0.06, 0.45], hat: 14, lean: -28, small: 0.62 },
  frog: { eyes: [0.295, 0.705, 0.29], nose: [0.5, 0.46] },
  koala: { eyes: [0.31, 0.685, 0.575], nose: [0.5, 0.7] },
  rabbit: { eyes: [0.1, 0.24, 0.42], nose: [0.07, 0.5], hat: 6, lean: -24, small: 0.62 },
  wolf: { eyes: [0.375, 0.62, 0.49], nose: [0.495, 0.68] },
}
const tomato = '<svg viewBox="0 0 100 100"><circle cx="50" cy="55" r="38" fill="#e23b2e"/><path d="M22 45q8-20 26-22" stroke="#ff9b8c" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M50 26 38 12l10 6 4-14 4 14 12-6-8 13 14 4-16 2-8 9-7-9-16-1z" fill="#3f9b48"/></svg>'
const peelArt = '<svg viewBox="0 0 120 70"><path d="M58 14C40 20 20 38 6 60c18 2 38-8 50-24 2 12 10 24 24 30 4-14 0-26-8-34 12 10 28 14 42 10-8-14-28-28-50-28z" fill="#ffd93b" stroke="#c9971a" stroke-width="3" stroke-linejoin="round"/><path d="M55 16 54 2l10 1 0 12z" fill="#8a6a1c"/></svg>'
const shadesArt = '<svg viewBox="0 0 200 66"><path d="M4 6h192v12l-6 4c0 28-14 42-38 42-26 0-40-14-44-40h-16c-4 26-18 40-44 40C24 64 10 50 10 22l-6-4z" fill="#0b0d10"/><path d="M26 18 52 54M40 16 64 48M126 18l26 36M140 16l24 32" stroke="#fff" stroke-opacity=".4" stroke-width="6" stroke-linecap="round"/></svg>'
const balloonArt = '<svg viewBox="0 0 100 124"><path d="M50 2C23 2 6 22 6 46c0 27 24 46 40 52l-7 11h22l-7-11c16-6 40-25 40-52C94 22 77 2 50 2z" fill="#ff5e57"/><path d="M20 40q3-20 20-26" stroke="#ffc1ba" stroke-width="6" stroke-linecap="round" fill="none"/></svg>'
const hues = ['#ff5a5f', '#ffb52e', '#3dc1ff', '#7a5cff', '#ffffff']
const wigArt = `<svg viewBox="0 0 100 100">${[[10, 42, 11], [6, 30, 12], [12, 17, 13], [24, 8, 12], [90, 42, 11], [94, 30, 12], [88, 17, 13], [76, 8, 12]]
  .map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${hues[i % 3]}"/>`).join('')}<path d="M42 14 50-17 58 14z" fill="#7a5cff"/><circle cx="50" cy="-17" r="4.5" fill="#fff"/><circle cx="48" cy="4" r="2.3" fill="#ffd84d"/><circle cx="53" cy="9" r="2.3" fill="#ffd84d"/></svg>`

const random = (a, b) => a + Math.random() * (b - a)
function splat() {
  const points = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * 2 * Math.PI, b = a + 0.285, tip = random(34, 48), dip = random(19, 25)
    return [[50 + Math.cos(a) * tip, 50 + Math.sin(a) * tip], [50 + Math.cos(b) * dip, 50 + Math.sin(b) * dip]]
  }).flat()
  const middle = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`
  const edge = points.map((p, i) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${middle(p, points[(i + 1) % points.length])}`).join('')
  return `<svg viewBox="0 0 100 130">${[34, 52, 66].map((x) => `<rect class="drip" x="${x}" y="54" width="7" height="${random(24, 62)}" rx="3.5" fill="#d8342a"/>`).join('')}
    <path d="M${middle(points.at(-1), points[0])}${edge}" fill="#e23b2e"/><circle cx="50" cy="50" r="17" fill="#f2604d"/>
    ${Array.from({ length: 7 }, () => `<ellipse cx="${random(36, 64)}" cy="${random(36, 64)}" rx="2.2" ry="3.4" fill="#ffd98a" transform="rotate(${random(0, 90)} 50 50)"/>`).join('')}</svg>`
}

let stage, timers = [], next, busyUntil = 0
function clear() {
  timers.forEach(clearTimeout)
  timers = []
  stage?.remove()
  stage = null
}
const later = (action, wait) => timers.push(setTimeout(action, wait))
function add(html, style = {}, to = stage) {
  const item = document.createElement('div')
  item.innerHTML = html
  const { className, ...rest } = style
  if (className) item.className = className
  Object.assign(item.style, rest)
  to.append(item)
  return item
}
const px = (n) => n + 'px'
const go = (item, frames, duration, options = {}) => item.animate(frames, { duration, fill: 'both', easing: 'ease-out', ...options })
const veil = () => go(add('', { className: 'veil' }), [{ opacity: 0 }, { opacity: 1 }], 180)

const scenes = {
  tomatoes({ s, W, H, face, say, name }) {
    veil()
    const head = face()
    go(head, [{ transform: `translateY(${H * 0.75}px)` }, { transform: 'translateY(-22px)', offset: 0.7 }, { transform: 'none' }], 420)
    const mess = add('', { inset: 0 })
    for (let i = 0; i < 11; i++) {
      const at = 480 + i * 95 + (i > 7 ? 120 : 0), z = s * random(0.3, 0.42)
      const x = W / 2 + random(-0.42, 0.42) * s - z / 2, y = H * 0.46 + random(-0.42, 0.36) * s - z / 2
      const from = i % 2 ? -z : W + z, start = random(0.1, 0.95) * H, turn = i % 2 ? 1 : -1
      go(add(tomato, { left: 0, top: 0, width: px(z) }, mess), [
        { transform: `translate(${from}px, ${start}px) scale(1.7)`, opacity: 1 },
        { transform: `translate(${(from + x) / 2}px, ${Math.min(start, y) - H * 0.12}px) scale(1.3) rotate(${turn * 300}deg)` },
        { transform: `translate(${x}px, ${y}px) scale(0.9) rotate(${turn * 560}deg)`, opacity: 1, offset: 0.999 },
        { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
      ], 330, { delay: at, easing: 'linear' })
      const k = z * random(1.05, 1.4)
      const mark = add(splat(), { width: px(k), left: px(x + z / 2 - k / 2), top: px(y + z / 2 - k / 2) }, mess)
      go(mark, [{ scale: 0.2, opacity: 0 }, { scale: 1.2, opacity: 1, offset: 0.5 }, { scale: 1, opacity: 1 }], 170, { delay: at + 325 })
      for (const drip of mark.querySelectorAll('.drip')) go(drip, [{ transform: 'scaleY(0.05)' }, { transform: 'scaleY(1)' }], 1300, { delay: at + 400 })
      later(() => head.firstElementChild.animate([{ transform: 'none' }, { transform: `translate(${turn * 14}px, 5px) rotate(${-turn * 7}deg)` }, { transform: 'none' }], 150), at + 325)
    }
    say(name ? `Oh, ${name}.` : 'Oh, you.', 1750)
    return 2900
  },
  clown({ s, W, H, face, look, say }) {
    veil()
    const head = face()
    go(head, [{ transform: `translateY(${-H * 0.8}px)` }, { transform: 'translateY(16px) scale(1.08, 0.92)', offset: 0.65 }, { transform: 'none' }], 440)
    const small = look.small ?? 1
    const wig = add(wigArt, { width: 128 * small + '%', left: 50 - 64 * small + (look.lean ?? 0) + '%', top: (look.hat ?? 4) - 16 * small + '%' }, head)
    go(wig, [{ transform: `translateY(${-H * 0.7}px) rotate(-40deg)` }, { transform: 'translateY(7px)', offset: 0.75 }, { transform: 'none' }], 420, { delay: 520 })
    const r = s * 0.27 * small
    const nose = add('', { className: 'red-nose', width: px(r), height: px(r), left: px(look.nose[0] * s - r / 2), top: px(look.nose[1] * s - r / 2) }, head)
    go(nose, [{ scale: 0 }, { scale: 1.7, offset: 0.6 }, { scale: 1 }], 260, { delay: 1040 })
    for (const delay of [1420, 1720]) {
      nose.animate([{ scale: 1 }, { scale: '1.5 0.55' }, { scale: 1.25 }, { scale: 1 }], { duration: 260, delay })
      head.animate([{ scale: 1 }, { scale: 1.09 }, { scale: 1 }], { duration: 260, delay })
    }
    for (let i = 0; i < 46; i++) {
      const a = random(0, 2 * Math.PI), v = random(0.25, 0.7) * Math.max(W, H), x = Math.cos(a) * v, y = Math.sin(a) * v
      go(add('', { left: '50%', top: '46%', width: px(random(8, 15)), height: px(random(8, 18)), background: hues[i % 5] }), [
        { transform: 'none', opacity: 0 },
        { transform: `translate(${x * 0.7}px, ${y * 0.7 - 60}px) rotate(${random(200, 500)}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x}px, ${y + H * 0.4}px) rotate(${random(600, 1200)}deg)`, opacity: 0 },
      ], 1500, { delay: 1130 })
    }
    say('Honk honk.', 1420)
    return 2700
  },
  banana({ s: full, W, H, face, say, name }) {
    veil()
    const s = full * 0.72, floor = H * 0.66, hit = W * 0.42 - s * 0.5, y = floor - s * 0.55
    const peel = add(peelArt, { left: px(W * 0.42 - s * 0.3), top: px(floor + s * 0.27), width: px(s * 0.62) })
    go(peel, [{ transform: 'none' }, { transform: 'none', offset: 0.28 }, { transform: `translate(${-W * 0.18}px, ${-H * 0.8}px) rotate(-900deg)` }], 2000, { easing: 'linear' })
    const head = face(s)
    Object.assign(head.style, { left: 0, top: 0, margin: 0 })
    const land = (extra) => Math.min(W - s, hit + W * extra)
    go(head, [
      { transform: `translate(${-s * 1.2}px, ${y}px) rotate(0deg)`, easing: 'linear' },
      { transform: `translate(${hit * 0.45 - s * 0.3}px, ${y - 26}px) rotate(5deg)`, offset: 0.13, easing: 'linear' },
      { transform: `translate(${hit}px, ${y}px) rotate(-4deg)`, offset: 0.27, easing: 'cubic-bezier(.2,.7,.5,1)' },
      { transform: `translate(${hit + W * 0.16}px, ${H * 0.05}px) rotate(-430deg)`, offset: 0.52, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: `translate(${land(0.27)}px, ${floor - s * 0.42}px) rotate(-900deg)`, offset: 0.74, easing: 'ease-out' },
      { transform: `translate(${land(0.29)}px, ${floor - s * 0.62}px) rotate(-900deg)`, offset: 0.82, easing: 'ease-in' },
      { transform: `translate(${land(0.3)}px, ${floor - s * 0.42}px) rotate(-900deg)` },
    ], 2000, { easing: 'linear' })
    say(name ? `Whoops, ${name}.` : 'Whoops.', 1480, { top: '14%' })
    return 2300
  },
  shades({ s, H, face, look, say, name }) {
    go(add('', { className: 'rays' }), [{ opacity: 0, rotate: '0deg' }, { opacity: 1, offset: 0.1 }, { opacity: 1, rotate: '40deg' }], 2900, { easing: 'linear' })
    go(add('', { className: 'glow' }), [{ opacity: 0 }, { opacity: 1 }], 250)
    const head = face()
    go(head, [{ transform: 'scale(0) rotate(-200deg)' }, { transform: 'scale(1.12) rotate(8deg)', offset: 0.7 }, { transform: 'none' }], 460)
    const [left, right, height] = look.eyes
    const w = look.small ? s * 0.36 : Math.max((right - left) * s * 2.25, s * 0.56)
    const glasses = add(shadesArt, { width: px(w), left: px(((left + right) / 2) * s - w / 2), top: px(height * s - w * 0.15) }, head)
    go(glasses, [
      { transform: `translateY(${-H * 0.7}px) rotate(-14deg)`, easing: 'cubic-bezier(.3,.3,.5,1)' },
      { transform: 'translateY(-14px) rotate(4deg)', offset: 0.86 }, { transform: 'translateY(5px)', offset: 0.94 }, { transform: 'none' },
    ], 1050, { delay: 480, easing: 'linear' })
    head.animate([{ transform: 'none' }, { transform: 'translateY(10px) rotate(-7deg)' }, { transform: 'translateY(-4px) rotate(3deg)' }, { transform: 'none' }], { duration: 420, delay: 1530 })
    say(name ? `Smooth, ${name}.` : 'Smooth.', 1580)
    return 2900
  },
  balloon({ s, W, H, face, say, name }) {
    veil()
    const balloon = face()
    balloon.classList.add('balloon')
    balloon.insertAdjacentHTML('afterbegin', balloonArt)
    go(balloon, [0.25, 0.55, 0.5, 0.85, 0.8, 1.15, 1.1, 1.32].map((v) => ({ transform: `scale(${v})` })), 1150, { easing: 'ease-in-out' })
    later(() => go(balloon, Array.from({ length: 9 }, (_, i) => ({ transform: `translate(${i % 2 ? 7 : -7}px, ${(i % 3) * 3 - 3}px) scale(1.32)` })), 300), 1150)
    // Let go, it whips around the screen, always pointing where it flies.
    const at = (t) => [Math.sin(t * 15.2) * W * 0.4 * (1 - t * 0.45), -Math.sin(t * 10.6) * H * 0.36 * (1 - t * 0.45)]
    const path = [], n = 72
    for (let i = 0; i <= n; i++) {
      const t = i / n, [x, y] = at(t), [x2, y2] = at(Math.min(1, t + 0.01)), [x1, y1] = at(Math.max(0, t - 0.01))
      let angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 90
      if (i) angle -= 360 * Math.round((angle - path[i - 1].angle) / 360)
      path.push({ x, y, angle, size: 1.32 * (1 - t) + 0.16 })
    }
    const pose = ({ x, y, angle, size }) => ({ transform: `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${size})` })
    later(() => {
      go(balloon, path.map(pose), 1500, { easing: 'linear' })
      for (let i = 3; i < n; i += 3) {
        const { x, y, size } = path[i], r = 34 * size
        go(add('', { className: 'puff', left: px(W / 2 + x - r / 2), top: px(H * 0.46 + y - r / 2), width: px(r), height: px(r) }),
          [{ opacity: 0, scale: 0.3 }, { opacity: 0.55, offset: 0.05 }, { opacity: 0, scale: 1.9 }], 520, { delay: (1500 * i) / n })
      }
    }, 1450)
    later(() => go(balloon, [pose(path.at(-1)), pose({ ...path.at(-1), y: H * 0.7, angle: path.at(-1).angle + 200 })], 420, { easing: 'ease-in' }), 2950)
    say(name ? `There goes ${name}’s bid.` : 'There goes your bid.', 1900, { top: '40%', fontSize: 'clamp(30px, 6.5vw, 64px)' })
    return 3500
  },
}
export const sceneFor = (kind, variant) =>
  ({ blunder: variant ? 'clown' : 'tomatoes', mistake: 'banana', great: 'shades', bust: 'balloon' })[kind]

function show({ kind, variant, animal, name }) {
  clear()
  stage = document.createElement('div')
  stage.className = 'reaction'
  stage.setAttribute('role', 'status')
  stage.addEventListener('click', finish)
  document.body.append(stage)
  const W = innerWidth, H = innerHeight, s = Math.min(W * 0.56, H * 0.42, 340)
  const face = (size = s) => add(`<img src="/avatars/${animal}.png" alt="">`, { className: 'who', width: px(size), height: px(size), margin: px(-size / 2) })
  // Names come from other players, so they are only ever text.
  const say = (text, delay, style = {}) => {
    const line = add('', { className: 'line', top: px(H * 0.46 + s * 0.62), ...style })
    line.textContent = text
    go(line, [{ scale: 0, rotate: '-8deg' }, { scale: 1.18, rotate: '3deg', offset: 0.6 }, { scale: 1, rotate: '-2deg' }], 420, { delay })
  }
  const time = scenes[sceneFor(kind, variant)]({ s, W, H, face, look: faces[animal], say, name })
  busyUntil = performance.now() + time
  if (still.matches) {
    // No movement, only the face and the line for a moment.
    timers.forEach(clearTimeout)
    timers = []
    const line = stage.querySelector('.line').textContent
    stage.replaceChildren()
    veil()
    face()
    say(line, 0)
    for (const animation of stage.getAnimations({ subtree: true })) animation.finish()
  }
  later(finish, time)
}
function finish() {
  if (!stage) return
  const done = stage
  stage = null
  timers.forEach(clearTimeout)
  timers = []
  busyUntil = 0
  done.style.pointerEvents = 'none'
  done.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished.then(() => done.remove(), () => done.remove())
  const waiting = next
  next = undefined
  if (waiting && performance.now() < waiting.until && waiting.wanted()) show(waiting)
}

// One at a time. A second one waits briefly, and is dropped if its moment has passed.
export function playReaction(reaction, wait = 0, wanted = () => true) {
  if (document.hidden) return
  setTimeout(() => {
    if (!wanted() || document.hidden) return
    if (performance.now() < busyUntil) next = { ...reaction, wanted, until: performance.now() + 4000 }
    else show(reaction)
  }, wait)
}
export function stopReactions() {
  next = undefined
  if (stage) finish()
}
