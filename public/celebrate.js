// A burst of card suits over the table. It sits above the page, so a table update cannot cut it short.
const still = matchMedia('(prefers-reduced-motion: reduce)')
const suits = [['♠', '#f1ead9'], ['♥', '#ff8d80'], ['♦', '#f3cb84'], ['♣', '#75dab0']]

export function burst(target, { count = 90, duration = 2600, power = 1 } = {}) {
  const box = target?.getBoundingClientRect()
  if (still.matches || !box?.width) return
  document.querySelector('.celebration')?.remove()
  const canvas = document.createElement('canvas')
  canvas.className = 'celebration'
  canvas.setAttribute('aria-hidden', 'true')
  const width = innerWidth, height = innerHeight
  const ratio = Math.min(2, devicePixelRatio)
  canvas.width = width * ratio
  canvas.height = height * ratio
  document.body.append(canvas)
  const draw = canvas.getContext('2d')
  draw.scale(ratio, ratio)
  draw.textAlign = 'center'
  draw.textBaseline = 'middle'
  const x = box.left + box.width / 2, y = box.top + box.height / 2
  const pieces = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.3
    const speed = (280 + Math.random() * 520) * power
    return { suit: suits[i % 4], vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 13 + Math.random() * 15, spin: (Math.random() - 0.5) * 9, flip: 3 + Math.random() * 6 }
  })
  const begin = performance.now()
  requestAnimationFrame(function frame(now) {
    const t = Math.max(0, now - begin) / 1000
    if (t * 1000 >= duration || !canvas.isConnected) return canvas.remove()
    draw.clearRect(0, 0, width, height)
    draw.globalAlpha = Math.min(1, (duration / 1000 - t) / 0.7)
    for (const p of pieces) {
      // Drag slows the first throw, then gravity takes over.
      const reach = (1 - Math.exp(-1.9 * t)) / 1.9
      draw.save()
      draw.translate(x + p.vx * reach, y + p.vy * reach + 300 * t * t)
      draw.rotate(p.spin * t)
      draw.scale(Math.cos(p.flip * t), 1)
      draw.fillStyle = p.suit[1]
      draw.font = p.size + 'px Arial, sans-serif'
      draw.fillText(p.suit[0], 0, 0)
      draw.restore()
    }
    requestAnimationFrame(frame)
  })
}
