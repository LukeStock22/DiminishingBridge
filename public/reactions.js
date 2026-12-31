// Extra animations: a full-screen joke about the player who just made a very good or very bad
// choice. It sits above the page, so a table update cannot cut it short, and a tap ends it.
import { faceOf } from './faces.js'

const still = matchMedia('(prefers-reduced-motion: reduce)')

// Where each plain animal's eyes and nose are, as shares of its picture, so everything lands on the face.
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
  cat: { eyes: [0.37, 0.622, 0.531], nose: [0.501, 0.611], hat: 26, lean: 0.1, small: 0.89 },
  dog: { eyes: [0.397, 0.594, 0.458], nose: [0.491, 0.603], hat: 17.9, lean: 0.1, small: 0.81 },
  raccoon: { eyes: [0.367, 0.632, 0.632], nose: [0.5, 0.721], hat: 21.2, lean: 0, small: 1.11 },
  monkey: { eyes: [0.396, 0.596, 0.415], nose: [0.501, 0.51], hat: 11, lean: 0.1, small: 0.99 },
  'polar-bear': { eyes: [0.364, 0.638, 0.498], nose: [0.501, 0.63], hat: 15.9, lean: 0.1, small: 1.09 },
  hamster: { eyes: [0.363, 0.635, 0.627], nose: [0.501, 0.755], hat: 31.7, lean: 0.1, small: 0.89 },
  mouse: { eyes: [0.359, 0.633, 0.665], nose: [0.501, 0.807], hat: 31.4, lean: 0.1, small: 0.73 },
  cow: { eyes: [0.371, 0.621, 0.533], nose: [0.501, 0.733], hat: 26.3, lean: 0.1, small: 0.78 },
  pig: { eyes: [0.38, 0.623, 0.532], nose: [0.501, 0.711], hat: 17.2, lean: 0.1, small: 0.99 },
  horse: { eyes: [0.234, 0.378, 0.33], nose: [0.028, 0.567], hat: 2.2, lean: -14.3, small: 0.58 },
  unicorn: { eyes: [0.28, 0.42, 0.438], nose: [0.09, 0.628], hat: 12.8, lean: -9, small: 0.56 },
  dragon: { eyes: [0.083, 0.453, 0.429], nose: [0.043, 0.449], hat: 23.9, lean: -19.7, small: 0.67 },
  moose: { eyes: [0.201, 0.371, 0.538], nose: [0.101, 0.618], hat: 39.8, lean: -15.9, small: 0.67 },
  gorilla: { eyes: [0.007, 0.097, 0.14], nose: [0.027, 0.25], hat: 3, lean: -36.3, small: 0.31 },
  orangutan: { eyes: [0.451, 0.551, 0.167], nose: [0.501, 0.257], hat: -0.3, lean: 0.1, small: 0.4 },
  sloth: { eyes: [0.151, 0.341, 0.589], nose: [0.241, 0.609], hat: 41.9, lean: -24.9, small: 0.47 },
  otter: { eyes: [0.085, 0.206, 0.38], nose: [0.146, 0.391], hat: 22.7, lean: -34.9, small: 0.42 },
  beaver: { eyes: [0.18, 0.301, 0.211], nose: [0.14, 0.211], hat: 12, lean: -18.9, small: 0.44 },
  hedgehog: { eyes: [0.06, 0.202, 0.582], nose: [0.049, 0.582], hat: 38.5, lean: -32, small: 0.44 },
  squirrel: { eyes: [0.034, 0.174, 0.268], nose: [0.014, 0.348], hat: 12.8, lean: -32.6, small: 0.47 },
  kangaroo: { eyes: [0.072, 0.192, 0.238], nose: [0.05, 0.281], hat: 10.7, lean: -33, small: 0.34 },
  llama: { eyes: [0.057, 0.147, 0.223], nose: [0.047, 0.263], hat: 10.3, lean: -35.3, small: 0.29 },
  giraffe: { eyes: [0.115, 0.205, 0.172], nose: [0.095, 0.212], hat: 11.2, lean: -29.5, small: 0.27 },
  elephant: { eyes: [0.115, 0.226, 0.327], nose: [0.135, 0.548], hat: 10.6, lean: -27.4, small: 0.5 },
  rhino: { eyes: [0.087, 0.207, 0.319], nose: [0.054, 0.385], hat: 17.7, lean: -33.7, small: 0.39 },
  hippo: { eyes: [0.213, 0.335, 0.383], nose: [0.279, 0.527], hat: 23.9, lean: -24.3, small: 0.55 },
  zebra: { eyes: [0.095, 0.185, 0.205], nose: [0.085, 0.255], hat: 7.5, lean: -29.5, small: 0.31 },
  leopard: { eyes: [0.056, 0.19, 0.275], nose: [0.034, 0.319], hat: 10.7, lean: -28.8, small: 0.47 },
  bison: { eyes: [0.113, 0.249, 0.317], nose: [0.166, 0.421], hat: 13, lean: -28.2, small: 0.46 },
  camel: { eyes: [0.126, 0.246, 0.157], nose: [0.106, 0.197], hat: 7.7, lean: -29.4, small: 0.33 },
  deer: { eyes: [0.05, 0.14, 0.283], nose: [0.05, 0.323], hat: 18.3, lean: -35, small: 0.31 },
  skunk: { eyes: [0.044, 0.166, 0.546], nose: [0.024, 0.597], hat: 43.4, lean: -33.4, small: 0.34 },
  bat: { eyes: [0.564, 0.654, 0.616], nose: [0.654, 0.656], hat: 49.6, lean: 8.4, small: 0.33 },
  penguin: { eyes: [0.442, 0.561, 0.163], nose: [0.501, 0.283], hat: 2, lean: 0.1, small: 0.67 },
  chick: { eyes: [0.377, 0.625, 0.228], nose: [0.501, 0.262], hat: 4.8, lean: 0.1, small: 0.63 },
  chicken: { eyes: [0.226, 0.366, 0.442], nose: [0.106, 0.502], hat: 16.2, lean: -5.4, small: 0.67 },
  duck: { eyes: [0.237, 0.364, 0.176], nose: [0.143, 0.218], hat: 2.9, lean: -17.8, small: 0.42 },
  swan: { eyes: [0.098, 0.226, 0.262], nose: [0.109, 0.336], hat: 11.3, lean: -27.4, small: 0.38 },
  flamingo: { eyes: [0.232, 0.32, 0.079], nose: [0.211, 0.101], hat: 2.5, lean: -18, small: 0.26 },
  parrot: { eyes: [0.199, 0.364, 0.137], nose: [0.122, 0.192], hat: 0.5, lean: -14.7, small: 0.52 },
  peacock: { eyes: [0.378, 0.468, 0.291], nose: [0.367, 0.302], hat: 21.1, lean: -5.4, small: 0.27 },
  eagle: { eyes: [0.048, 0.133, 0.501], nose: [0.037, 0.543], hat: 41.5, lean: -36.7, small: 0.33 },
  dodo: { eyes: [0.192, 0.315, 0.193], nose: [0.13, 0.224], hat: 4.9, lean: -18.5, small: 0.41 },
  turtle: { eyes: [0.039, 0.14, 0.539], nose: [0.039, 0.585], hat: 42.7, lean: -39.4, small: 0.33 },
  't-rex': { eyes: [0.202, 0.345, 0.201], nose: [0.141, 0.262], hat: 12.9, lean: -18.6, small: 0.48 },
  'long-neck': { eyes: [0.18, 0.26, 0.103], nose: [0.14, 0.133], hat: 5.3, lean: -29, small: 0.27 },
  lizard: { eyes: [0.235, 0.368, 0.18], nose: [0.301, 0.268], hat: 2.5, lean: -19.9, small: 0.34 },
  snail: { eyes: [0.116, 0.226, 0.116], nose: [0.146, 0.306], hat: 6.6, lean: -33.4, small: 0.33 },
  octopus: { eyes: [0.198, 0.802, 0.398], nose: [0.5, 0.538], hat: 5.3, lean: 0, small: 0.84 },
  jellyfish: { eyes: [0.377, 0.625, 0.354], nose: [0.501, 0.406], hat: 2.4, lean: 0.1, small: 0.74 },
  crab: { eyes: [0.433, 0.569, 0.358], nose: [0.501, 0.493], hat: 33.5, lean: 0.1, small: 0.76 },
  lobster: { eyes: [0.451, 0.551, 0.463], nose: [0.501, 0.553], hat: 34.3, lean: 0.1, small: 0.44 },
  whale: { eyes: [0.297, 0.517, 0.404], nose: [0.317, 0.494], hat: 28.4, lean: -12.3, small: 0.67 },
  dolphin: { eyes: [0.221, 0.354, 0.189], nose: [0.129, 0.271], hat: 5.6, lean: -16.7, small: 0.51 },
  shark: { eyes: [0.169, 0.316, 0.364], nose: [0.064, 0.385], hat: 17.5, lean: -18.4, small: 0.59 },
  seal: { eyes: [0.178, 0.342, 0.283], nose: [0.265, 0.344], hat: 12.9, lean: -23, small: 0.51 },
  blowfish: { eyes: [0.05, 0.219, 0.479], nose: [0.005, 0.501], hat: 16.3, lean: -17.9, small: 0.69 },
  bee: { eyes: [0.035, 0.149, 0.521], nose: [0.035, 0.601], hat: 35, lean: -38.5, small: 0.35 },
  butterfly: { eyes: [0.453, 0.553, 0.25], nose: [0.503, 0.29], hat: 18, lean: 0.3, small: 0.27 },
  ladybug: { eyes: [0.421, 0.581, 0.178], nose: [0.501, 0.238], hat: 8.8, lean: 0.1, small: 0.44 },
  alien: { eyes: [0.241, 0.761, 0.525], nose: [0.501, 0.706], hat: 0.5, lean: 0.1, small: 1.13 },
  ghost: { eyes: [0.39, 0.6, 0.192], nose: [0.5, 0.272], hat: 0.2, lean: 0, small: 0.69 },
  snowman: { eyes: [0.45, 0.552, 0.253], nose: [0.58, 0.343], hat: 12.9, lean: 0.1, small: 0.53 },
  pumpkin: { eyes: [0.304, 0.698, 0.4], nose: [0.501, 0.499], hat: 15.9, lean: 0.1, small: 1.03 },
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
    const w = look.small ? Math.max(s * 0.58 * look.small, (right - left) * s * 1.9) : Math.max((right - left) * s * 2.25, s * 0.56)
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

function show({ kind, variant, animal, src, name }) {
  clear()
  stage = document.createElement('div')
  stage.className = 'reaction'
  stage.setAttribute('role', 'status')
  stage.addEventListener('click', finish)
  document.body.append(stage)
  const W = innerWidth, H = innerHeight, s = Math.min(W * 0.56, H * 0.42, 340)
  const face = (size = s) => add(`<img src="${src}" alt="">`, { className: 'who', width: px(size), height: px(size), margin: px(-size / 2) })
  // Names come from other players, so they are only ever text.
  const say = (text, delay, style = {}) => {
    const line = add('', { className: 'line', top: px(H * 0.46 + s * 0.62), ...style })
    line.textContent = text
    go(line, [{ scale: 0, rotate: '-8deg' }, { scale: 1.18, rotate: '3deg', offset: 0.6 }, { scale: 1, rotate: '-2deg' }], 420, { delay })
  }
  const time = scenes[sceneFor(kind, variant)]({ s, W, H, face, look: faces[animal] ?? faceOf(animal), say, name })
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
