// Measure the old table before a server update replaces its elements.
export function tableMotion(previous, next, root) {
  if (!next || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const sameRound = previous?.round === next.round
  if (next.phase === 'call' && !sameRound)
    return () => {
      root.querySelectorAll('.held, .seat .fan img').forEach((card, i) => {
        card.style.setProperty('--delay', (i % 14) * 32 + 'ms')
        card.classList.add('dealt')
      })
    }
  if (!sameRound) return
  if (previous.phase === 'call' && next.phase === 'play')
    return () => root.querySelector('.board')?.classList.add('revealed')
  if (next.phase === 'round' || next.phase === 'over')
    return () => root.querySelector('.results')?.classList.add('scored')
  if (next.trick.length !== previous.trick.length + 1) return
  const { seat, card } = next.trick.at(-1)
  function origin(seat) {
    const selector = seat === next.me ? `.held[data-id="${card}"]` : `.seat[data-seat="${seat}"]`
    const rect =
      root.querySelector(selector)?.getBoundingClientRect() ??
      root.querySelector('.hand')?.getBoundingClientRect()
    return rect && [rect.left + rect.width / 2, rect.top + rect.height / 2]
  }
  const start = origin(seat)
  const end = next.phase === 'trick' && origin(next.turn)
  return () => {
    const pile = root.querySelectorAll('.played')
    pile.forEach((item, i) => {
      const rect = item.getBoundingClientRect()
      for (const [key, pos] of [
        ['from', start],
        ['to', end],
      ]) {
        if (!pos) continue
        item.style.setProperty('--' + key + '-x', pos[0] - rect.left - rect.width / 2 + 'px')
        item.style.setProperty('--' + key + '-y', pos[1] - rect.top - rect.height / 2 + 'px')
      }
      if (start && i === pile.length - 1) item.classList.add('land')
      if (end) item.classList.add('collect')
    })
  }
}
