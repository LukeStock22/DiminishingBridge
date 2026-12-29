// What reached the game, in order. The studies behind these numbers are in Research studies.
export const releases = [
  { day: 'Dec 23', part: 'Calls', title: 'First bid network', text: 'Learned to value a hand from round scores. It replaced a fixed formula inside the simulated games.' },
  { day: 'Dec 23', part: 'Calls', title: 'Sharper bids', text: 'Started to notice empty suits, long suits and runs of high cards.', stat: { name: 'Games won', from: 44.36, to: 45.945, unit: '%' } },
  { day: 'Dec 23', part: 'Card play', title: 'First card network', text: 'Compared two cards on the same deal, 600,000 times, and learned which one worked out better.' },
  { day: 'Dec 24', part: 'Card play', title: 'Trained against itself', text: 'Six more steps of practice against earlier versions. This is Generation 6, still live today.', stat: { name: 'Games won', from: 24.66, to: 30.88, unit: '%' } },
  { day: 'Dec 25', part: 'Win chance', title: 'Winner forecast', text: 'A second network, V2, began reading the scoreboard. The odds now mix it with simulation.', stat: { name: 'Gap between odds and results', from: 1.84, to: 0.99, unit: ' pp' } },
  { day: 'Dec 26', part: 'Hard CPU', title: 'Focused search', text: 'Hard now spends its thinking time on the choices that are still close. The estimated gain, 1.2 points of win rate with four players, is small enough to be luck.' },
]
const number = (n) => (n % 1 ? n.toFixed(n > 10 ? 1 : 2) : n)

export function releaseCard(index) {
  const { day, part, title, text, stat } = releases[index]
  const high = stat && Math.max(stat.from, stat.to)
  return `<small>${day} · ${part}</small><h4>${title}</h4><p>${text}</p>
    ${stat ? `<div class="release-stat"><span>${stat.name}</span>${[['Before', stat.from], ['After', stat.to]].map(([name, value]) => `<div><small>${name}</small><i style="--p:${(100 * value) / high}%"></i><b>${number(value)}${stat.unit}</b></div>`).join('')}</div>` : ''}`
}
export function timelineLesson() {
  const last = releases.length - 1
  return `<h3>How the analysis got here</h3>
    <div class="release-track" role="group" aria-label="Releases">${releases.map(({ day, title }, i) => `<button data-release="${i}" aria-pressed="${i === last}" style="--i:${i}"><i></i><b>${title}</b><small>${i && releases[i - 1].day === day ? '<span class="sr-only">' + day + '</span>' : day}</small></button>`).join('')}</div>
    <div class="release-card" aria-live="polite">${releaseCard(last)}</div>`
}
export function openRelease(button) {
  for (const other of button.parentElement.children) other.setAttribute('aria-pressed', String(other === button))
  const card = button.parentElement.nextElementSibling
  card.innerHTML = releaseCard(Number(button.dataset.release))
}
