import { suit, winner } from './rules.js'

// A compact public trace for each seat. Only cards already on the table count.
export function trickTiming(history, count) {
  const rows = Array.from({ length: count }, () => ({ plays: '', wins: '' }))
  for (let i = 0; i < history.length; i += count) {
    const trick = history.slice(i, i + count)
    const taken = trick.length === count ? winner(trick).seat : null
    trick.forEach(({ seat, card }, j) => {
      rows[seat].plays += suit(card) !== 3 ? '.' : j === 0 ? 'L' : suit(trick[0].card) === 3 ? 'F' : 'R'
      if (taken !== null) rows[seat].wins += taken === seat ? '1' : '0'
    })
  }
  return rows
}

// With no draws during a round, a later plain card proves there was an
// alternative to leading or trumping with a spade. Following spades never counts.
function optionalSpade(plays, i) {
  return (plays[i] === 'L' || plays[i] === 'R') && plays.includes('.', i + 1)
}

export function timingSummary(rows) {
  const wins = [0, 0, 0],
    spades = [0, 0, 0]
  let leads = 0,
    multi = 0,
    runs = 0,
    spread = 0,
    longest = 0,
    winRounds = 0,
    spadeRounds = 0
  for (const { plays, wins: won } of rows) {
    const n = plays.length
    if (n < 3) continue
    let count = 0,
      streak = 0,
      best = 0,
      early = false,
      late = false,
      played = false
    for (let i = 0; i < n; i++) {
      const third = Math.floor(((i + 0.5) * 3) / n)
      if (optionalSpade(plays, i)) {
        spades[third]++
        if (plays[i] === 'L') leads++
        played = true
      }
      if (won[i] === '1') {
        wins[third]++
        count++
        best = Math.max(best, ++streak)
        if (third === 0) early = true
        if (third === 2) late = true
      } else streak = 0
    }
    if (played) spadeRounds++
    if (count) winRounds++
    longest = Math.max(longest, best)
    if (count >= 2) {
      multi++
      if (best >= 2) runs++
      else if (early && late) spread++
    }
  }
  const tags = []
  function timingTag(bins, rounds, labels, event) {
    const total = bins.reduce((a, b) => a + b, 0)
    if (rounds < 3 || total < 5) return
    const i = bins.indexOf(Math.max(...bins))
    if (bins[i] / total >= 0.6)
      tags.push({
        label: labels[i],
        detail: `${bins[i]} of ${total} ${event} came in the ${['first', 'middle', 'last'][i]} third.`,
      })
  }
  timingTag(wins, winRounds, ['Wins early', 'Wins mid-round', 'Wins late'], 'wins')
  timingTag(spades, spadeRounds, ['Spades early', 'Spades mid-round', 'Spades late'], 'optional spades')
  if (multi >= 3 && runs * 3 >= multi * 2)
    tags.push({
      label: 'Wins in runs',
      detail: `Won consecutive tricks in ${runs} of ${multi} rounds with multiple wins.`,
    })
  if (multi >= 3 && spread * 3 >= multi * 2)
    tags.push({
      label: 'Spreads wins',
      detail: `Won early and late without consecutive wins in ${spread} of ${multi} rounds with multiple wins.`,
    })
  return { rows, wins, spades, leads, multi, runs, spread, longest, tags }
}

export function playerTiming(view, results) {
  // Review receives the final results too. Only use rounds over at this decision.
  const completed = results.slice(0, view.round - Number(!['round', 'over'].includes(view.phase)))
  return view.active.map((id) =>
    timingSummary(
      completed.flatMap((r, j) => {
        const seat = r.active.indexOf(id)
        const row = r.timing?.[seat]
        return row ? [{ ...row, round: j + 1, miss: Math.abs(r.calls[seat] - r.won[seat]) }] : []
      }),
    ),
  )
}

function timeline({ plays, wins, round, miss }, size = plays.length) {
  const cells = Array.from({ length: size }, (_, i) => {
    const play = plays[i]
    const spade = play && play !== '.'
    const won = wins[i] === '1'
    const optional = optionalSpade(plays, i)
    const action = { L: 'Led spades', R: 'Trumped', F: 'Followed spades', '.': 'Played a plain suit' }[
      play
    ]
    const status = !play ? 'Awaiting play' : !wins[i] ? 'In progress' : won ? 'Won' : 'Lost'
    const label = [`Trick ${i + 1}`, action, optional && 'Had a plain card', status]
      .filter(Boolean)
      .join(' · ')
    return `<span role="img" aria-label="${label}" title="${label}" class="${won ? 'taken' : ''} ${optional ? 'optional' : ''}">${spade ? '♠' : won ? '✓' : play ? '·' : ''}</span>`
  }).join('')
  const accuracy = !round ? '' : miss === 0 ? 'exact' : miss === 1 ? 'near' : 'missed'
  return `<div class="trick-strip"><b class="${accuracy}" title="${round ? (miss ? 'Off by ' + miss : 'Exact call') : 'In play'}">${round ? 'R' + round : 'Now'}</b>${cells}</div>`
}

export function timingPanel(view, i, summary) {
  const { rows, wins, spades, leads, multi, runs, longest } = summary
  const history = [...view.played, ...view.trick]
  // Without live analysis the earlier tricks of this round are withheld.
  const current =
    view.hidden === undefined && ['play', 'trick'].includes(view.phase) && history.length
      ? timeline(trickTiming(history, view.active.length)[i], view.size)
      : ''
  if (!current && !rows.length)
    return '<h3>Trick timing</h3><p>Wins and spade plays will appear here as tricks are played.</p>'
  const total = spades.reduce((a, b) => a + b, 0)
  const chart = (name, bins) => `<tr><td>${name}</td>${bins.map((n) => `<td>${n}</td>`).join('')}</tr>`
  return `<h3>Trick timing</h3>
  <div class="timing-key"><span>✓ Win</span><span>♠ Spade</span><span>♠ Optional spade</span></div>
  <div class="timelines">${current}${rows
    .slice()
    .reverse()
    .map((r) => timeline(r))
    .join('')}</div>
  <p class="timing-note">Round labels show exact calls in green, off by one in yellow and larger misses in red. One box per trick, earliest first. Green marks a win. Gold marks a spade led or played off-suit when a later card proved a plain suit was available.</p>
  ${
    rows.some((r) => r.plays.length >= 3)
      ? `<table><thead><tr><th>Timing</th><th>Early</th><th>Middle</th><th>Late</th></tr></thead><tbody>${chart('Wins', wins)}${chart('Optional ♠', spades)}</tbody></table>
  <p class="timing-note">Longest run · ${longest} ${longest === 1 ? 'win' : 'wins'}${multi ? `<br>Consecutive wins · ${runs} of ${multi} rounds with multiple wins` : ''}
  ${total ? `<br>Optional spades · ${leads} led, ${total - leads} played off-suit` : ''}</p>
  <p class="timing-note">Counts use thirds of completed rounds with at least three tricks. Timing tags need five events across at least three rounds. Run and spread tags need three rounds with multiple wins.</p>`
      : ''
  }
  `
}
