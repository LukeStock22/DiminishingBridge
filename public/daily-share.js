export const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

export function dailyShareText(day, rows, earnedPoints, maxPoints, url, { rank, players, streak } = {}) {
  const score = rows.reduce((sum, row) => sum + row.score, 0) / rows.length
  const lost = maxPoints ? (maxPoints - earnedPoints) / maxPoints * 100 : 0
  const squares = rows.map(({ chance, score }) =>
    chance === null ? '⬛' : score === 100 ? '🟪' : score >= 95 ? '🟩' : score >= 90 ? '🟨' : '🟥',
  ).join('')
  const place = [rank && players ? `Rank: ${ordinal(rank)} / ${players}` : '', streak > 1 ? `${streak}-day streak` : ''].filter(Boolean).join(' · ')
  return `Daily Bid · ${day} UTC\nExact call score: ${score.toFixed(1)}%\nExpected points lost: ${lost.toFixed(1)}%\n${place ? place + '\n' : ''}${squares}\n${url}`
}

export async function shareDaily(text, browser = navigator) {
  if (browser.share) {
    try {
      await browser.share({ text })
      return 'shared'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
    }
  }
  try {
    if (browser.clipboard?.writeText) {
      await browser.clipboard.writeText(text)
      return 'copied'
    }
  } catch {}
  return 'manual'
}
