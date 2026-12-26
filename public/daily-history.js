import { icon } from './icons.js'

const dayBefore = (day) => new Date(Date.parse(day + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)

// Finished days in a row. Today only has to be played before it ends, so an unplayed today keeps the streak.
export function dailyStreak(days, today) {
  const played = new Set(days)
  let day = played.has(today) ? today : dayBefore(today)
  let streak = 0
  while (played.has(day)) {
    streak++
    day = dayBefore(day)
  }
  return streak
}
export function untilNext(now) {
  const left = Math.ceil((86400000 - (now % 86400000)) / 1000)
  const two = (n) => String(n).padStart(2, '0')
  return `${Math.floor(left / 3600)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`
}
// The last two weeks as bars, with gaps for days not played.
export function historyPanel({ streak, played, average, best, days }, today, color) {
  const scores = new Map(days.map((row) => [row.day, row]))
  let day = today
  const fortnight = Array.from({ length: 14 }, () => {
    const current = day
    day = dayBefore(day)
    return current
  }).reverse()
  const name = (value) => new Date(value + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  return `<div class="daily-history-stats">${[[streak, 'Day streak'], [played, 'Played'], [average.toFixed(1) + '%', 'Average'], [best.toFixed(1) + '%', 'Best']].map(([value, title]) => `<div><b>${value}</b><span>${title}</span></div>`).join('')}</div>
    <div class="daily-bars" role="img" aria-label="Exact call score for the last 14 days">${fortnight.map((value, i) => {
      const row = scores.get(value)
      return `<i style="--i:${i};--h:${row ? Math.max(4, row.score) : 0};--c:${row ? color(row.score) : 'transparent'}" title="${name(value)} · ${row ? row.score.toFixed(1) + '%' : 'Not played'}"></i>`
    }).join('')}</div>
    <div class="daily-bars-key"><span>${name(fortnight[0])}</span><span>Today</span></div>
    <ol class="daily-past">${days.slice(0, 10).map((row) => `<li><button data-board="${row.day}" title="See this day’s leaderboard"><span>${name(row.day)}</span><span>${row.rank} of ${row.players}</span><b style="color:${color(row.score)}">${row.score.toFixed(1)}%</b>${icon('right')}</button></li>`).join('')}</ol>`
}
