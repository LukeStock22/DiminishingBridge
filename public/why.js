import { icon } from './icons.js'
import { file, label } from './rules.js'

// What a choice led to across the simulated deals. This is all a review can honestly say about
// why a move was worse. It knows results, not what a player was thinking.
export function outcome(row, target, me) {
  const sum = (from, to) => row.distribution.slice(from, to).reduce((x, y) => x + y, 0)
  return {
    action: row.action,
    win: row.win,
    score: row.score,
    under: sum(0, target),
    exact: row.exact,
    over: sum(target + 1),
    hits: row.hits.map((p, i) => (i === me ? 0 : p)),
    // How often the card itself takes a trick.
    takes: row.cards?.find((c) => c.card === row.action)?.win,
  }
}

const whole = (p) => Math.round(p * 100) + '%'
const points = (gap) => {
  const n = Math.max(1, Math.round(gap * 100))
  return n + (n === 1 ? ' point' : ' points')
}

// The main causes, largest first, and the lesson that explains the idea. `names` are seats in view order.
export function reasons({ played, best }, bidding, names, mine = true) {
  const name = (x) => (bidding ? 'Calling ' + x.action : label(x.action))
  const own = mine ? 'your' : 'their', who = mine ? 'you' : 'they'
  const lines = []
  let topic = 'win'
  const exact = best.exact - played.exact
  const over = played.over - best.over, under = played.under - best.under
  if (exact >= 0.03) {
    if (bidding) {
      lines.push(`${name(played)} comes true ${whole(played.exact)} of the time. ${name(best)} comes true ${whole(best.exact)} of the time.`)
      lines.push(under > over
        ? `${played.action} is usually too many for this hand. It falls short ${whole(played.under)} of the time.`
        : `This hand usually wins more than ${played.action}. It goes over ${whole(played.over)} of the time.`)
      topic = 'exact'
    } else {
      lines.push(`${name(played)} makes ${own} call ${points(exact)} less often, ${whole(played.exact)} instead of ${whole(best.exact)}.`)
      lines.push(over > under
        ? `It more often wins ${mine ? 'you' : 'them'} a trick ${who} no longer need. Going over happens ${whole(played.over)} of the time instead of ${whole(best.over)}.`
        : `It more often leaves ${mine ? 'you' : 'them'} short. That happens ${whole(played.under)} of the time instead of ${whole(best.under)}.`)
      topic = 'tricks'
    }
  } else if (exact <= -0.03) {
    lines.push(`${name(played)} makes ${own} own call ${points(-exact)} more often, but still wins fewer games.`)
  }
  const rivals = played.hits.map((p, i) => ({ i, gap: p - best.hits[i] })).sort((a, b) => b.gap - a.gap)
  const rival = rivals[0]
  if (rival.gap >= 0.03)
    lines.push(`It helps ${names[rival.i]}, who makes their call ${whole(played.hits[rival.i])} of the time instead of ${whole(best.hits[rival.i])}.`)
  if (!lines.length && best.score - played.score >= 0.3)
    lines.push(`${name(played)} earns ${(best.score - played.score).toFixed(1)} fewer points this round on average.`)
  if (!bidding && lines.length < 3 && played.takes !== undefined && best.takes !== undefined && Math.abs(played.takes - best.takes) >= 0.15)
    lines.push(`${label(played.action)} wins a trick ${whole(played.takes)} of the time, and ${label(best.action)} ${whole(best.takes)}.`)
  const clear = exact >= 0.03 || rival.gap >= 0.03 || best.score - played.score >= 0.3
  if (!clear) lines.push('No single reason stands out. Small differences in how the game ends add up.')
  return { lines, topic, clear }
}

export const lessonNames = { win: 'Game win', exact: 'Exact call', tricks: 'Tricks won, under and over' }

const split = (x) => `<div class="why-split" role="img" aria-label="Under ${whole(x.under)}, exact ${whole(x.exact)}, over ${whole(x.over)}">${['under', 'exact', 'over'].map((k) => `<i class="${k}" style="flex-grow:${x[k].toFixed(4)}"></i>`).join('')}</div>`

// The same move, shown inside the lesson it points to.
let shown = ''
export const shownExample = () => shown
function whyExample(why, { bidding, names, mine, hand, title }) {
  const { lines } = reasons(why, bidding, names, mine)
  const row = (x) => `<div><b>${bidding ? x.action : label(x.action)}</b>${split(x)}<span>${whole(x.exact)} exact</span></div>`
  return `<div class="why why-example"><h4>${title}</h4>
    <div class="retry-hand" style="--n:${hand.length > 8 ? Math.ceil(hand.length / 2) : hand.length}">${[...hand].sort((a, b) => b - a).map((c) => `<img src="${file(c)}" alt="${label(c)}">`).join('')}</div>
    ${row(why.played)}${row(why.best)}${key}<p>${lines[0]}</p></div>`
}
const key = '<div class="why-key"><span class="under">Under</span><span class="exact">Exact</span><span class="over">Over</span></div>'

export function whyPanel(why, { bidding, names, mine, hand, title }) {
  shown = whyExample(why, { bidding, names, mine, hand, title })
  const { lines, topic } = reasons(why, bidding, names, mine)
  const side = (x, title) => `<div class="${x === why.best ? 'best' : ''}">
    <small>${title}</small>${bidding ? `<output>${x.action}</output>` : `<img src="${file(x.action)}" alt="${label(x.action)}">`}
    <strong>${(100 * x.win).toFixed(1)}%</strong><span>Win chance</span>${split(x)}<b>${whole(x.exact)} exact</b></div>`
  return `<div class="why"><div class="why-pair">${side(why.played, bidding ? 'Called' : 'Played')}${side(why.best, 'Best')}</div>
    ${key}
    ${lines.map((line) => `<p>${line}</p>`).join('')}
    <button class="outline full" data-do="learn" data-topic="${topic}">Learn about ${lessonNames[topic].toLowerCase()} ${icon('right')}</button></div>`
}
export const whyNote = '<p>These are results across the simulated deals, using only what the player could see. They show what each choice led to, not what anyone was thinking. The win chance here comes from simulation alone.</p>'
