import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} })
globalThis.document ??= { addEventListener() {} }
const { grade } = await import('../public/review.js')
const { reasons, whyPanel, shownExample } = await import('../public/why.js')
const { judge, retryList, retryLimit } = await import('../public/retry.js')
const { playGames, games, starts } = await import('../public/pour.js')
const { releases, releaseCard, timelineLesson } = await import('../public/release-timeline.js')
const { file, useFourColors } = await import('../public/rules.js')
const { forecastSearch } = await import('../public/forecast.js')
const { simulateRounds, seeded } = await import('../public/model.js')
const { emptyProfile } = await import('../public/opponents.js')
const { existsSync } = await import('node:fs')

const names = ['You', 'Ana', 'Ben', 'Cal']
const side = (change) => ({ action: 45, win: 0.3, score: 5, under: 0.2, exact: 0.6, over: 0.2, hits: [0, 0.5, 0.5, 0.5], ...change })
const view = {
  phase: 'play', me: 0, turn: 0, size: 3, round: 11, rounds: 13, active: [0, 1, 2, 3],
  hand: [45, 25, 13], trick: [], played: [], won: [0, 0, 0, 0], calls: [1, 1, 0, 1], called: [true, true, true, true],
  scores: [61, 64, 52, 58], profiles: names.map(emptyProfile),
}

test('a grade keeps every choice and what the played and best ones led to', () => {
  const search = forecastSearch(view, names.map(() => null), seeded(3)), random = seeded(4)
  while (search.warmup?.());
  for (let i = 0; i < 300; i++) search.add(simulateRounds(2, 1, 4, random))
  for (const action of view.hand) {
    const stats = search.results(action)
    const result = grade(stats, action, view)
    assert.equal(result.choices.length, 3)
    assert.equal(result.choices[0].action, result.best)
    assert.equal(result.why.played.action, action)
    for (const x of Object.values(result.why)) assert.ok(Math.abs(x.under + x.exact + x.over - 1) < 1e-6)
    const { lines } = reasons(result.why, false, names)
    assert.ok(lines.length)
    assert.doesNotMatch(whyPanel(result.why, { bidding: false, names, mine: true, hand: view.hand, title: 'Your hand' }) + shownExample(), /undefined|NaN/)
  }
  assert.equal(grade(search.results(45), 45).choices, undefined)
})

test('the reason names the largest real difference and admits when there is none', () => {
  const over = reasons({ played: side({ exact: 0.4, over: 0.4 }), best: side({ action: 25 }) }, false, names)
  assert.match(over.lines.join(' '), /20 points less often/)
  assert.match(over.lines.join(' '), /Going over happens 40%/)
  assert.equal(over.topic, 'tricks')
  const rival = reasons({ played: side({ hits: [0, 0.5, 0.7, 0.5] }), best: side({ action: 25 }) }, false, names)
  assert.match(rival.lines[0], /helps Ben/)
  const call = reasons({ played: side({ action: 3, exact: 0.2, under: 0.7, over: 0.1 }), best: side({ action: 1 }) }, true, names)
  assert.match(call.lines[1], /usually too many/)
  assert.equal(call.topic, 'exact')
  const none = reasons({ played: side(), best: side({ action: 25 }) }, false, names)
  assert.equal(none.clear, false)
  assert.match(none.lines.at(-1), /No single reason/)
})

test('replay picks the biggest mistakes, in the order they happened', () => {
  const scores = new Map(), moves = []
  for (let index = 0; index < 12; index++) {
    moves.push({ index })
    scores.set(index, { grade: index % 4 ? 'Mistake' : 'Close', gap: index / 100, choices: [] })
  }
  const list = retryList(moves, scores)
  assert.equal(list.length, retryLimit)
  assert.deepEqual(list.map(({ index }) => index), [3, 5, 6, 7, 9, 10, 11].slice(-retryLimit))
})

test('a choice within the margin counts as found', () => {
  const score = { best: 1, margin: 0.01, gap: 0.1, why: { played: { action: 3 } }, choices: [{ action: 1, win: 0.5 }, { action: 2, win: 0.495 }, { action: 4, win: 0.45 }, { action: 3, win: 0.4 }] }
  assert.deepEqual([1, 2, 4, 3].map((a) => judge(score, a).found), [true, true, false, false])
  assert.equal(judge(score, 3).text, 'Same as last time')
})

test('the falling games add up to the percentage shown', () => {
  const play = playGames()
  while (play.warmup());
  for (let i = 0; i < games; i++) play.add()
  const piles = [0, 1, 2].map((k) => play.results.filter(({ pile }) => pile === k).length)
  assert.equal(piles[0] + piles[1] + piles[2], games)
  const rate = play.results.at(-1).rate
  assert.ok(rate >= piles[0] / games && rate <= (piles[0] + piles[1]) / games)
  assert.ok(starts.every((at, i) => !i || at > starts[i - 1]))
})

test('every release opens a complete card', () => {
  assert.equal(timelineLesson().match(/data-release/g).length, releases.length)
  for (const i of releases.keys()) assert.doesNotMatch(releaseCard(i), /undefined|NaN/)
})

test('four colors only change diamonds and clubs, and every image exists', () => {
  const classic = Array.from({ length: 52 }, (_, c) => file(c))
  useFourColors(true)
  const four = classic.map((_, c) => file(c))
  useFourColors(false)
  assert.equal(four.filter((path, i) => path !== classic[i]).length, 26)
  for (const path of [...classic, ...four]) assert.ok(existsSync('public' + path), path)
})
