// Each server update replaces the whole table. Motion is therefore kept as a list of
// timed effects, and playMotion() picks each one up where it was after every render.
// Every effect measures first and returns a function that starts it, so that all the
// measuring happens in one layout pass.
import { backFile, glowDelay, glowTimes, landing } from './rules.js'

const still = matchMedia('(prefers-reduced-motion: reduce)')
let running = []

const ease = (t) => 1 - (1 - t) ** 3
const sway = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
const mix = (a, b, t) => a + (b - a) * t
const steps = Array.from({ length: 21 }, (_, i) => i / 20)

// Position relative to the table, so scrolling does not move a flight.
function spot(element, root) {
  const rect = element?.getBoundingClientRect()
  const stage = root.querySelector('.stage')?.getBoundingClientRect()
  return rect?.width && stage
    ? {
        x: rect.left + rect.width / 2 - stage.left,
        y: rect.top + rect.height / 2 - stage.top,
        width: rect.width,
      }
    : null
}
// Where a played card rests. Its own box is no use while the card is turning over.
function rest(item, root) {
  const place = spot(item, root)
  if (place) place.y += place.width * 0.7 - item.offsetHeight / 2
  return place
}
function run(element, frames, elapsed, duration, delay = 0, fill = 'both', easing = 'linear') {
  if (!element || (elapsed >= delay + duration && (fill === 'none' || fill === 'backwards'))) return
  element.animate(frames, { duration, delay, fill, easing }).currentTime = elapsed
}
// A card turns over by narrowing to its edge, so no 3D context is needed.
function back(card) {
  const image = new Image()
  image.src = backFile()
  image.alt = ''
  image.className = 'turning'
  card.after(image)
  return image
}
function turn(card, elapsed, duration, delay, toBack = false) {
  const front = [
    { scale: '0 1', offset: 0 },
    { scale: '0 1', offset: 0.5 },
    { scale: '1 1', offset: 1 },
  ]
  const reverse = [
    { scale: '1 1', offset: 0 },
    { scale: '0 1', offset: 0.5 },
    { scale: '0 1', offset: 1 },
  ]
  run(card, toBack ? reverse : front, elapsed, duration, delay)
  run(back(card), toBack ? front : reverse, elapsed, duration, delay)
}

function deal(root, elapsed) {
  const stage = root.querySelector('.stage')?.getBoundingClientRect()
  if (!stage) return
  const from = { x: stage.width / 2, y: stage.height * 0.44 }
  const cards = [...root.querySelectorAll('.held, .fan img')]
  const places = new Map(
    cards.map((card) => {
      const rect = card.getBoundingClientRect()
      return [
        card,
        {
          x: rect.left + rect.width / 2 - stage.left,
          y: rect.top + rect.height / 2 - stage.top,
          shown: rect.width,
        },
      ]
    }),
  )
  const fly = (card, delay, duration) => {
    const to = places.get(card)
    if (!to.shown) return
    run(
      card,
      steps.map((t) => ({
        translate: `${mix(from.x - to.x, 0, ease(t))}px ${mix(from.y - to.y, 0, ease(t)) - Math.sin(t * Math.PI) * 14}px`,
        rotate: mix(-70, 0, ease(t)) + 'deg',
        scale: String(mix(0.55, 1, ease(t))),
        opacity: Math.min(1, t * 8),
      })),
      elapsed,
      duration,
      delay,
      'backwards',
    )
  }
  return () => {
    const seats = [...root.querySelectorAll('.seat')]
    const held = [...root.querySelectorAll('.held')]
    const gap = Math.min(52, 460 / Math.max(1, held.length))
    held.forEach((card, i) => {
      const delay = i * gap
      if (elapsed >= delay + 700) return
      card.classList.add('dealing')
      setTimeout(() => card.classList.remove('dealing'), delay + 700 - elapsed)
      fly(card, delay, 480)
      turn(card.querySelector('.card'), elapsed, 300, delay + 330)
    })
    seats.forEach((seat, s) => {
      const fan = [...seat.querySelectorAll('.fan img')]
      fan.forEach((card, i) => fly(card, i * Math.min(70, 460 / fan.length) + (s + 1) * 14, 420))
    })
    run(
      root.querySelector('.call'),
      [
        { opacity: 0, translate: '0 10px' },
        { opacity: 1, translate: '0 0' },
      ],
      elapsed,
      320,
      260,
      'backwards',
      'ease-out',
    )
  }
}

function land(root, elapsed, { id, start, angle, own }) {
  const card = root.querySelector(`.played[data-card="${id}"] .card`)
  const to = rest(card?.closest('.played'), root)
  if (!to || !start) return
  return () => {
    const size = start.width / to.width
    const frames = steps.map((t) => {
      const e = ease(t)
      return {
        transform: `translate(${mix(start.x - to.x, 0, e)}px, ${mix(start.y - to.y, 0, e) - Math.sin(e * Math.PI) * 26}px)
        rotate(${mix(angle, 0, e)}deg) scale(${mix(size, 1, e) * (1 + Math.sin(e * Math.PI) * 0.16)})`,
      }
    })
    run(card, frames, elapsed, 460, 0, 'none')
    if (!own && elapsed < 460) {
      turn(card, elapsed, 340, 40)
      run(card.nextElementSibling, frames, elapsed, 460, 0, 'none')
    }
    run(
      card.closest('.played').querySelector('small'),
      [{ opacity: 0 }, { opacity: 1 }],
      elapsed,
      200,
      300,
      'backwards',
    )
  }
}

// Cards already on the table, and those left in the hand, slide to their new places.
function settle(root, elapsed, { places }) {
  const moves = places.map(([selector, old]) => {
    const item = root.querySelector(selector)
    return [item, old, spot(item, root)]
  })
  return () => {
    for (const [item, old, now] of moves) {
      if (!now) continue
      const x = old.x - now.x
      const y = old.y - now.y
      if (Math.abs(x) + Math.abs(y) > 1)
        run(
          item,
          [{ translate: `${x}px ${y}px` }, { translate: '0 0' }],
          elapsed,
          340,
          0,
          'none',
          'cubic-bezier(.22,.8,.24,1)',
        )
    }
  }
}

// A trump that beats another suit in a hidden trump game. The first one each round has its outline drawn
// around the card. After that the whole outline lights up at once.
function shine(root, elapsed, { glow }) {
  const outline = root.querySelector('.trump-glow')
  if (!outline) return
  const time = glowTimes[glow]
  return () => {
    const [far, near, line, spark] = ['.glow-far', '.glow-near', '.glow-line', '.glow-spark'].map((name) => outline.querySelector(name))
    const pulse = (from, delay, length) => run(far, [{ opacity: from }, { opacity: 0.75, offset: 0.4 }, { opacity: 0.55 }], elapsed, length, delay, 'none', 'ease-in-out')
    if (glow === 'first') {
      const path = 'cubic-bezier(.45,.05,.35,1)'
      for (const layer of [far, near, line]) run(layer, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], elapsed, 1700, landing, 'backwards', path)
      run(spark, [{ strokeDashoffset: 1.02, opacity: 1 }, { strokeDashoffset: 0.02, opacity: 1 }], elapsed, 1700, landing, 'none', path)
      run(spark, [{ strokeDashoffset: 0.02, opacity: 1 }, { strokeDashoffset: 0.02, opacity: 0 }], elapsed, 250, landing + 1700, 'none')
      pulse(0.55, landing + 1700, time - 1700)
    } else {
      run(outline, [{ opacity: 0 }, { opacity: 1 }], elapsed, 260, landing, 'backwards', 'ease-out')
      pulse(0.55, landing, time)
    }
    run(outline, [{ opacity: 1 }, { opacity: 0 }], elapsed, 200, landing + time - 160, 'forwards')
  }
}

function collect(root, now, { end, winner, wait }) {
  const elapsed = now - wait
  const best = root.querySelector(`.played[data-seat="${winner}"] .card`)
  const pile = rest(best?.closest('.played'), root)
  if (!pile || !end) return
  const items = [...root.querySelectorAll('.played')].map((item) => [item, rest(item, root)])
  return () => {
    run(
      best,
      [{ scale: 1 }, { scale: 1.09 }, { scale: 1 }],
      elapsed,
      460,
      470,
      'none',
      'ease-in-out',
    )
    items.forEach(([item, at], i) => {
      const card = item.querySelector('.card')
      // The trick closes onto the winning card, turns over, then goes to the winner.
      const frames = steps.map((t) => {
        const close = sway(Math.min(1, t / 0.45))
        const go = sway(Math.max(0, (t - 0.35) / 0.65))
        return {
          transform: `translate(${mix(mix(0, pile.x - at.x, close), end.x - at.x, go)}px, ${mix(mix(0, pile.y - at.y, close), end.y - at.y, go)}px)
          rotate(${mix(0, (i % 3) * 5 - 5, close)}deg) scale(${mix(1, 0.42, go)})`,
          opacity: t < 0.88 ? 1 : (1 - t) / 0.12,
        }
      })
      run(card, frames, elapsed, 460, 1010, 'forwards')
      if (elapsed < 1470) {
        const reverse = back(card)
        run(
          card,
          [
            { scale: '1 1', offset: 0 },
            { scale: '0 1', offset: 0.5 },
            { scale: '0 1', offset: 1 },
          ],
          elapsed,
          220,
          1060,
          'forwards',
        )
        run(
          reverse,
          [
            { scale: '0 1', offset: 0 },
            { scale: '0 1', offset: 0.5 },
            { scale: '1 1', offset: 1 },
          ],
          elapsed,
          220,
          1060,
        )
        run(reverse, frames, elapsed, 460, 1010)
      }
      run(
        item.querySelector('small'),
        [{ opacity: 1 }, { opacity: 0 }],
        elapsed,
        160,
        1010,
        'forwards',
      )
    })
  }
}
function credit(root, now, { winner, wait }) {
  const elapsed = now - wait
  return () =>
    run(
      root.querySelector(`[data-seat="${winner}"] .badge`),
      [{ scale: 1 }, { scale: 1.09 }, { scale: 1 }],
      elapsed,
      360,
      1420,
      'none',
      'ease-out',
    )
}
function reveal(root, elapsed, { selector, gap }) {
  return () =>
    root.querySelectorAll(selector).forEach((item, i) =>
      run(
        item,
        [
          { opacity: 0, translate: '0 8px' },
          { opacity: 1, translate: '0 0' },
        ],
        elapsed,
        380,
        i * gap,
        'backwards',
        'ease-out',
      ),
    )
}

// The winner and an exact call land with a little weight.
function stamp(root, elapsed) {
  return () => {
    for (const item of root.querySelectorAll('.winner, .exact-stamp'))
      run(
        item,
        [
          { opacity: 0, scale: 1.7 },
          { opacity: 1, scale: 0.94, offset: 0.45 },
          { opacity: 1, scale: 1.04, offset: 0.7 },
          { opacity: 1, scale: 1 },
        ],
        elapsed,
        620,
        item.matches('.winner') ? 0 : 160,
        'backwards',
        'ease-out',
      )
  }
}

const add = (play, duration, options = {}) => running.push({ play, duration, options, start: null })

// Call before the new table is drawn, while the old one can still be measured.
export function queueMotion(previous, next, root) {
  if (!next || still.matches) {
    running = []
    return
  }
  const sameRound = previous?.round === next.round
  if (!sameRound) running = []
  if (next.phase === 'call' && !sameRound) return add(deal, 1300)
  if (!sameRound) return
  if (previous.phase === 'call' && next.phase === 'play')
    return add(reveal, 380, { selector: '.board td:nth-child(2)', gap: 0 })
  if (previous.phase !== next.phase && (next.phase === 'round' || next.phase === 'over')) {
    running = []
    add(stamp, 900)
    return add(reveal, 1400, {
      selector: '.results > h2, .results > button, .results tbody tr',
      gap: 60,
    })
  }
  // After a slow frame the next trick can start before the last one finished clearing.
  if (next.trick.length < previous.trick.length)
    running = running.filter(({ play }) => play === credit)
  if (next.trick.length !== previous.trick.length + 1) return
  const { seat, card } = next.trick.at(-1)
  const own = seat === next.me
  const held = root.querySelector(`.held[data-id="${card}"]`)
  const from = own ? held : root.querySelector(`.seat[data-seat="${seat}"]`)
  const start = spot(own ? from?.querySelector('.card') : from, root)
  const fan = root.querySelector(`.seat[data-seat="${seat}"] .fan img`)
  if (start) start.width = (own ? held : fan)?.offsetWidth || 24
  const places = []
  for (const item of root.querySelectorAll('.held, .played')) {
    const place = spot(item, root)
    if (place)
      places.push([
        item.dataset.id
          ? `.held[data-id="${item.dataset.id}"]`
          : `.played[data-card="${item.dataset.card}"]`,
        place,
      ])
  }
  add(land, 460, {
    id: card,
    start,
    own,
    angle: own ? Number(held?.style.getPropertyValue('--x') || 0) * 2.15 : -18,
  })
  if (next.phase === 'trick') {
    const taker = root.querySelector(
      next.turn === next.me ? '.own-seat' : `.seat[data-seat="${next.turn}"]`,
    )
    const wait = glowDelay(next.glow)
    if (next.glow) add(shine, landing + glowTimes[next.glow] + 180, { glow: next.glow })
    add(collect, 1600 + wait, { end: spot(taker, root), winner: next.turn, wait })
    add(credit, 1800 + wait, { winner: next.turn, wait })
  }
  add(settle, 340, { places })
}
// How long until nothing on the table is moving.
export function motionLeft() {
  const now = performance.now()
  return Math.max(0, ...running.map(({ start, duration }) => (start ?? now) + duration - now))
}
export function playMotion(root) {
  const now = performance.now()
  for (const effect of running) effect.start ??= now
  running = running.filter((effect) => now - effect.start < effect.duration)
  for (const begin of running.map(({ play, start, options }) => play(root, now - start, options)))
    begin?.()
}
