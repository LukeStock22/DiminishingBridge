const colors = ['#75dab0', '#f3cb84', '#8fc6ed', '#eaa7a3', '#c1b0ee', '#9dc99b', '#e7b77c', '#9ed2d1', '#d2b7a2', '#e6a9cc']

export function bidReveal(view, players, seat, escape, timing) {
  const high = Math.max(...view.calls)
  const tied = view.calls.flatMap((call, i) => call === high ? [i] : [])
  const name = (i) => view.active[i] === seat ? 'You' : escape(players[view.active[i]].name)
  const selected = tied.indexOf(view.turn)
  const wheel = tied.length > 1
    ? `<div class="reveal-wheel-wrap"><div class="reveal-pointer" aria-hidden="true"></div>
      <div class="reveal-wheel" aria-hidden="true" style="--spin:${3 * 360 - (selected + 0.5) * 360 / tied.length}deg;background:conic-gradient(${tied.map((_, i) => `${colors[i]} ${i * 100 / tied.length}% ${(i + 1) * 100 / tied.length}%`).join(',')})">
        ${tied.map((_, i) => `<span style="--angle:${(i + 0.5) * 360 / tied.length}deg">${i + 1}</span>`).join('')}
      </div></div>`
    : ''
  const elapsed = Math.max(0, timing.duration - timing.remaining)
  return `<section class="bid-reveal ${view.calls.length <= 5 ? 'reveal-few' : ''}" role="status" aria-live="polite" style="--elapsed:-${elapsed}ms">
    <h2>${view.team ? 'Bids are in' : 'Bids revealed'}</h2>
    <div class="reveal-bids">${view.calls.map((call, i) => `<div class="${call === high ? 'highest' : ''}"><span>${tied.length > 1 && call === high ? `<i style="background:${colors[tied.indexOf(i)]}">${tied.indexOf(i) + 1}</i> ` : ''}${name(i)}</span><b>${call}</b></div>`).join('')}</div>
    ${tied.length > 1 ? '<p>Highest bid tied · choosing the first leader</p>' + wheel : ''}
    <strong class="reveal-leader ${tied.length > 1 ? 'spinning' : ''}">${view.active[view.turn] === seat ? 'You lead' : name(view.turn) + ' leads'} the first trick</strong>
  </section>`
}
