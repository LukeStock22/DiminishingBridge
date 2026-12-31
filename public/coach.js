import { asSpades, realPrediction, tradeAction } from './alias.js'
import { liveScores } from './standings.js'
import { playRanks, trickOutcomes } from './trick-outcomes.js'
import { tableEvidence } from './insights.js'
import { intent } from './strategy.js'
import { deck, label, laterSizes, suit, winner } from './rules.js'
import { icon } from './icons.js'

const pct = (n) => (100 * n).toFixed(1) + '%'
const worker = new Worker('/worker.js', { type: 'module' })
let enabled = true,
  open = false,
  key,
  prediction,
  id = 0
let state, refresh, inspected
worker.onerror = (event) => console.error(event.message, event.filename, event.lineno)

export function stopCoach(pause = false) {
  if (!key) return
  worker.postMessage({ id: ++id, pause })
  key = null
  prediction = null
}

export function setCoach(on) {
  enabled = on
  if (!on) open = false
}
export function changeView() {
  open = !open
}

worker.onmessage = ({ data }) => {
  if (id !== data.id) return
  prediction = realPrediction(data, state.view)
  if (state.review && !(open && state.view.known)) state.onGrade?.(prediction, state.choice)
  refresh()
}

let tagView, tagScope, outcomes
// The win and loss marks can take a while to work out, so they wait for moving cards.
export function markCards(hand, wait = 0) {
  if (!hand) return
  const { view, review } = state
  const active = enabled && !review && view.turn === view.me && view.phase === 'play'
  if (active && (tagView !== view || tagScope !== open)) {
    tagView = view
    tagScope = open
    outcomes = null
    const find = () => {
      if (tagView !== view) return
      outcomes = trickOutcomes(view, tagScope)
      const latest = document.querySelector('.hand')
      if (wait && state.view === view) markCards(latest)
    }
    if (wait) setTimeout(find, wait)
    else find()
  }
  const ranks = playRanks(active ? (prediction?.rows ?? []) : [])
  for (const button of hand.querySelectorAll('.held:enabled')) {
    const card = Number(button.dataset.id)
    const result = active && outcomes?.get(card)
    const rank = ranks.get(card)
    const detail = [
      result && 'Guaranteed ' + result + ' this trick',
      rank && rank + ' estimated game win',
    ]
      .filter(Boolean)
      .join(' · ')
    if (result) button.dataset.trick = result
    else delete button.dataset.trick
    if (rank) button.dataset.rank = rank
    else delete button.dataset.rank
    button.setAttribute('aria-label', 'Play ' + label(card) + (detail ? ', ' + detail : ''))
  }
}

function recommend(row, title) {
  const text = state.view.phase === 'call' ? 'Call ' + row.action : 'Play ' + label(row.action)
  return `<div class="recommend"><span>${title}</span><b>${text}</b></div>`
}

function graph(row) {
  const data = row.distribution
  const peak = Math.max(...data)
  return `<div class="graph" aria-label="Distribution of tricks won">${data
    .map(
      (p, i) =>
        `<div title="${i} tricks · ${pct(p)}"><i class="${p === peak ? 'peak' : ''}" style="height:${Math.max(3, (100 * p) / peak)}%"></i><small>${data.length <= 15 || i % 2 === 0 ? i : ''}</small></div>`,
    )
    .join('')}</div>`
}

function bestPoints(rows) {
  return rows.reduce((a, b) => (a.score >= b.score ? a : b))
}

export function coachPanel(context, onUpdate) {
  state = context
  refresh = onUpdate
  const { view, review, choice } = state
  const { phase, me, known } = view
  const full = open && !!known
  const header = `<div class="paneltitle"><h2>${icon('activity')}${review ? 'Move analysis' : 'Live analysis'}</h2>
    <button role="switch" aria-label="Live analysis" aria-checked="${enabled}" data-do="coach" data-on="${enabled ? 0 : 1}"><i></i></button></div>`
  if (!enabled || me < 0 || !['call', 'play'].includes(phase)) stopCoach(!enabled)
  if (!enabled) return header
  if (me < 0 || !['call', 'play'].includes(phase)) {
    return (
      header +
      `<p class="muted">${phase === 'over' ? 'Open game review to compare decisions.' : me < 0 ? 'Watching the playoff.' : 'Analysis resumes at your next decision.'}</p>`
    )
  }
  const pending = phase === 'call' && view.called[me]
  const nextKey = JSON.stringify([
    me,
    view.round,
    view.active,
    view.profiles,
    view.won,
    view.size,
    view.turn,
    view.hand,
    view.trick,
    view.played,
    view.scores,
    view.calls,
    phase,
    full && known,
    review ? choice : null,
  ])
  if (key !== nextKey) {
    inspected = undefined
    key = nextKey
    prediction = null
    worker.postMessage({
      view: asSpades(full ? view : { ...view, known: undefined }),
      open: full,
      id: ++id,
      played: review ? tradeAction(choice, view) : undefined,
    })
  }
  const scope = known
    ? `<div class="tabs"><button title="Your cards and public clues" data-do="scope" ${full ? '' : 'disabled'}>Personal</button><button title="Every remaining hand and all out-of-play cards" data-do="scope" ${full ? 'disabled' : ''}>All hands</button></div>`
    : ''
  if (!prediction) return header + scope + '<p class="muted">Simulating possible games…</p>'
  const { rows, trials, done } = prediction
  const best = rows[0]
  const selected = rows.find((r) => r.action === (pending ? view.calls[me] : choice)) || best
  context.onEstimate?.(pct(selected.forecast?.win ?? selected.win), pct(selected.exact))
  const decision = !pending && best.action !== null
  const close = decision && prediction.winGap && prediction.winGap.gap <= prediction.winGap.margin
  const delta = best.win - selected.win
  const diff = bestPoints(rows).score - selected.score
  return (
    header +
    scope +
    `
    <div class="readout"><span>${selected.action === null ? 'Current position' : (phase === 'call' ? 'Call ' + selected.action : label(selected.action)) + ' · ' + (review ? (phase === 'call' ? 'bid' : 'played') : pending ? 'locked' : 'preview')}</span><span>${selected.method === 'forced' ? 'Forced round result' : selected.method === 'search' ? 'Endgame search' : close ? 'Close for game win' : 'Estimated'}</span></div>
    <div class="metrics"><div><span>Game win${learn('win', 'game win')}</span><strong>${pct(selected.forecast?.win ?? selected.win)}</strong></div>
    <div><span>Exact call${learn('exact', 'exact call')}</span><strong>${pct(selected.exact)}</strong></div></div>
    ${review ? `<p class="reviewdiff">${delta < 0.00001 ? 'Top simulation' : '−' + (100 * delta).toFixed(1) + ' pp simulated'} · ${diff < 0.00001 ? 'Top points' : '−' + diff.toFixed(2) + ' pts'}</p>` : '<div class="graph-caption">Tricks won · probability by count' + learn('tricks', 'tricks won') + '</div>' + graph(selected)}
    ${
      decision
        ? recommend(best, selected.forecast ? 'Best in simulation' : 'Best for game win') + recommend(bestPoints(rows), 'Best for round points')
        : '<div class="recommend">Expected points<b>' + selected.score.toFixed(1) + '</b></div>'
    }
    ${!review && phase === 'play' && me === view.turn ? '<div class="tag-key"><b>W</b> Guaranteed win · <b>L</b> Guaranteed loss this trick<br>Best ↑ / Worst ↓ · Simulated game win chance</div>' : ''}
    <button class="detail" data-do="details">${prediction.leaves && !laterSizes(view).length ? 'Final trick' : trials.toLocaleString() + ' simulations' + (done ? '' : '…')} · Details ${icon('right')}</button>`
  )
}

// Small and quiet, and only beside a label, so it is hard to press while choosing a card.
const learn = (topic, name) => `<button class="learn" data-do="learn" data-topic="${topic}" aria-label="What ${name} means" title="What this means">${icon('info')}</button>`

function outlook(row, view, names) {
  const target = view.phase === 'call' ? row.action : view.calls[view.me]
  const under = row.distribution.slice(0, target).reduce((x, y) => x + y, 0)
  const over = row.distribution.slice(target + 1).reduce((x, y) => x + y, 0)
  const bonus = row.exact * 10
  const risk = [
    ['Under', under],
    ['Exact', row.exact],
    ['Over', over],
  ]
  const summary = `<h3>Target · ${target} ${target === 1 ? 'trick' : 'tricks'}</h3><div class="risk">${risk.map(([name, p]) => `<div>${name}<b>${pct(p)}</b></div>`).join('')}</div>
    <div class="points-breakdown">${(row.score - bonus).toFixed(2)} tricks + ${bonus.toFixed(2)} bonus ≈ <b>${row.score.toFixed(2)} expected points</b></div>`
  if (row.ending) {
    const { min, max, canForce, line } = row.ending
    const guarantee = canForce
      ? 'You can guarantee your call against every reply with the right follow-up.'
      : target < min || target > max
        ? 'Your call is out of reach.'
        : 'You cannot guarantee your call against every reply.'
    let pile = [...view.trick],
      seat = view.me
    const sequence = []
    for (const card of line ?? []) {
      pile.push({ seat, card })
      seat = (seat + 1) % names.length
      if (pile.length === names.length) {
        seat = winner(pile, view.trump).seat
        sequence.push(
          `<div>${pile.map((p) => `<span class="${p.seat === seat ? 'highlight' : ''}">${names[p.seat]} <b>${label(p.card)}</b></span>`).join('')}</div>`,
        )
        pile = []
      }
    }
    return (
      summary +
      `<p>Final trick count · ${min === max ? min : min + '–' + max}. ${guarantee}</p>
      ${sequence.length ? `<h3>Projected play</h3><div class="sequence">${sequence.join('')}</div><p>Gold marks each trick winner. This line assumes players pursue round points.</p>` : ''}`
    )
  }
  const cards = [...row.cards].sort((a, b) => b.win - a.win || b.card - a.card)
  return (
    summary +
    `<h3>Where the tricks come from</h3>
    <div class="card-odds"><div><span>Card</span><span>Wins</span><span>Trumped</span></div>
    ${cards.map((c) => `<div><b>${label(c.card)}</b><div><i style="width:${pct(c.win)}"></i></div><span>${pct(c.win)}</span><span>${pct(c.trumped)}</span></div>`).join('')}</div>
    <p>Trumped means a trump beat your card while you followed the led suit. Other losses include discards.</p>`
  )
}

export function deepen() {
  worker.postMessage({ id, deeper: true })
  prediction.limit = 500000
  prediction.done = false
}

export function inspect(action) {
  inspected = action
}

export const comparisonNote = '<p>Choices are sorted by simulation. Game win also uses the winner forecast, so the highest percentage can differ from the recommended move.</p><p>Each choice uses the same deals. Simulated later rounds assume equal skill and tied leaders share win credit. CPU settings stay hidden. Method has the sampling details.</p>'
export function comparison(names, section = 'choices') {
  if (!prediction) return ''
  const { view, choice } = state
  const { rows, trials } = prediction
  const call = view.phase === 'call'
  const current =
    rows.find((r) => r.action === (call && view.called[view.me] ? view.calls[view.me] : choice)) ||
    rows[0]
  const visible = rows.filter((r) => !call || !view.called[view.me] || r === current)
  const selected = visible.find((r) => r.action === inspected) ?? current
  const format = (r) => (r.action === null ? 'Now' : call ? r.action : label(r.action))
  let holdings = ''
  if (open && view.known) {
    const seen = new Set([...view.known.flat(), ...[...view.played, ...view.trick].map((p) => p.card)])
    const dead = deck.filter((c) => !seen.has(c))
    const line = (name, cards) =>
      `<p><b>${name}</b> · ${
        [...cards]
          .sort((a, b) => b - a)
          .map(label)
          .join(' ') || 'None'
      }</p>`
    holdings =
      '<h3>Cards remaining</h3>' +
      names.map((name, i) => line(name, view.known[i])).join('') +
      line('Out of play', dead)
  }
  const { effective, leaves } = prediction
  const spacing = selected.winError ? ' ± ' + (100 * selected.winError).toFixed(2) + ' pp' : ''
  const metrics = leaves
    ? `Searched ${leaves.toLocaleString()} legal continuations. ${selected.method === 'forced' ? 'Every reply to this choice leads to the same round totals.' : 'Replies maximize each player’s own round points, then minimize the leading rival’s score.'} ${laterSizes(view).length ? 'Later deals remain simulated.' : ''}`
    : `${trials.toLocaleString()} simulations using ${open && view.known ? 'all current hands' : 'the acting hand and public information'}. ${effective < trials - 1 ? 'After weighting by public calls and plays, about ' + Math.round(effective).toLocaleString() + ' samples are effective.' : ''}`
  const best = visible[0],
    pointsPick = bestPoints(visible)
  function compareGap(pair, metric, scale, units) {
    if (!pair || visible.length < 2) return ''
    const move = (a) => format({ action: a })
    const gap = (pair.gap * scale).toFixed(2)
    const margin = (pair.margin * scale).toFixed(2)
    const close = pair.gap <= pair.margin
    return `<div class="recommend"><span>${metric} · ${move(pair.first)} vs ${move(pair.second)}</span><b>${gap} ± ${margin} ${units}${close ? ' · close' : ''}</b></div>`
  }
  let reason = ''
  if (best.action !== pointsPick.action) {
    const drops = pointsPick.hits.map((hit, i) => (i === view.me ? 0 : hit - best.hits[i]))
    const biggest = Math.max(...drops)
    reason = `<p>Choosing ${format(best)} over ${format(pointsPick)} trades ${(pointsPick.score - best.score).toFixed(2)} expected points for ${((best.win - pointsPick.win) * 100).toFixed(2)} percentage points of simulated game win chance. ${biggest > 0.01 ? names[drops.indexOf(biggest)] + ' loses ' + (100 * biggest).toFixed(1) + ' percentage points of exact-call chance.' : ''}</p>`
  }
  if (
    !call &&
    selected.action !== null &&
    view.hand.length > 1 &&
    view.hand.filter((c) => suit(c) === suit(selected.action)).length === 1
  ) {
    reason += `<p>Playing ${format(selected)} leaves you void in ${['diamonds', 'clubs', 'hearts', 'spades'][suit(selected.action)]}. ${suit(selected.action) !== (view.trump ?? 3) && view.hand.some((c) => suit(c) === (view.trump ?? 3)) ? 'You could trump or discard the next time that suit is led.' : ''}</p>`
  }
  const effects = names
    .map((name, i) => {
      const p = view.profiles?.[i]
      const profile = p?.rounds ? p.exact + '/' + p.rounds : '–'
      const rate = (n, k) => (k ? n + '/' + k : '–')
      return `<tr><td>${name}</td><td>${profile}</td><td>${rate(p?.overtakes, p?.onTarget)}</td><td>${rate(p?.ruffs, p?.voidPlays)}</td></tr>`
    })
    .join('')
  const now = liveScores(view)
  const outlookBySeat = `<h3>Round lead and game win</h3>
  <p>After ${selected.action === null ? 'this position' : (call ? 'call ' : 'playing ') + format(selected)}, who finishes this round ahead on total points? Tied leaders share credit.</p>
  <table><thead><tr><th>Player</th><th>Now</th><th>Lead after round</th><th>Win game</th></tr></thead><tbody>
  ${names.map((name, i) => `<tr><td>${name}</td><td>${now[i]}</td><td>${pct(selected.lead[i])}</td><td>${pct((selected.forecast ?? selected).equity[i])}</td></tr>`).join('')}</tbody></table>`
  const totalCalls = call ? 0 : view.calls.reduce((a, b) => a + b, 0)
  const balance = totalCalls - view.size
  const balanceText = !balance
    ? 'Calls match the trick count.'
    : `The table ${balance > 0 ? 'overcalled' : 'undercalled'} by ${Math.abs(balance)}. At least one player must miss.`
  const targets = !call
    ? names
        .map((name, i) => {
          const remaining = view.size - view.played.length / names.length
          const need = view.calls[i] - view.won[i]
          const status = {
            avoid: 'Avoid wins',
            maximize: 'Maximize tricks',
            must: 'Win every trick',
            seek: 'Needs ' + need,
          }
          return `<tr><td>${name}</td><td>${view.won[i]}/${view.calls[i]}</td><td>${status[intent(need, remaining)]}</td><td>${pct(selected.hits[i])}</td></tr>`
        })
        .join('')
    : ''
  const options =
    visible.length > 1
      ? `<div class="inspect-options">${[...visible]
          .sort((a, b) => (call ? a.action - b.action : b.action - a.action))
          .map(
            (r) =>
              `<button data-do="inspect" data-id="${r.action}" aria-pressed="${r === selected}">${format(r)}</button>`,
          )
          .join('')}</div>`
      : ''
  const scope =
    open && view.known
      ? 'All hands · All remaining cards and dead cards are known.'
      : 'Personal · Other hands and dead cards are inferred from public clues.'
  const title =
    selected.action === null ? 'Current position' : (call ? 'Call ' : 'Play ') + format(selected)
  const played =
    state.review && current !== selected ? (call ? ' · Called ' : ' · Played ') + format(current) : ''
  const header = `<p class="scope-note">${scope}</p>
  ${section === 'method' ? '' : options}
  <div class="comparison-pick"><b>${title}${played}</b><span>Game win <strong>${pct(selected.forecast?.win ?? selected.win)}</strong></span></div>`
  const refine =
    prediction.limit === 100000
      ? '<button data-do="deepen" class="outline full">Refine to 500,000 per choice</button>'
      : prediction.limit === 500000 && !prediction.done
        ? '<p>Refining to 500,000 per choice. Changing positions stops this search.</p>'
        : ''
  if (section === 'players')
    return (
      header +
      `
  ${targets ? `<h3>Likely targets</h3><p>${totalCalls} called · ${view.size} tricks. ${balanceText}</p><table><thead><tr><th>Player</th><th>Won/call</th><th>Goal</th><th>Exact</th></tr></thead><tbody>${targets}</tbody></table>` : ''}
  ${laterSizes(view).length ? outlookBySeat : ''}
  ${['equity', 'hits']
    .map(
      (metric, i) => `
    <h3>${i ? 'Exact call' : 'Game win'} by choice</h3>
    <p>${visible.length > 1 ? `Each column is ${state.review ? 'the acting player’s' : 'your'} ${call ? 'call' : 'card'}. ` : ''}${i ? 'Each row shows the chance that player makes their own call this round. Several players can succeed.' : 'Each row shows the chance that player finishes first. Each column totals about 100%.'}</p>
    <div class="scroll choices"><table><thead><tr><th>Player</th>${visible.map((r) => `<th>${call && r.action !== null ? 'Call ' : ''}${format(r)}</th>`).join('')}</tr></thead>
    <tbody>${names.map((name, j) => `<tr><td>${name}</td>${visible.map((r) => `<td class="${r === selected ? 'highlight' : ''}">${pct((r.forecast?.[metric] ?? r[metric])[j])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
    )
    .join('')}
  ${view.profiles ? `<h3>Observed play</h3><table><thead><tr><th>Player</th><th>Exact</th><th>Overtakes</th><th>Ruffs</th></tr></thead><tbody>${effects}</tbody></table><p>Exact counts completed rounds. Overtakes count plays that took the lead while already on target. A ruff is a spade played because you cannot follow a non-spade lead. It can still lose to a higher spade. Some plays may have been forced.</p>` : ''}`
    )
  if (section === 'cards')
    return `
  <p class="scope-note">${scope}</p>
  ${holdings}
  ${tableEvidence(view, names, prediction, open && view.known, state.timing)}
  ${
    prediction.coverage
      ? `<h3>Can everyone follow suit?</h3>
  <p>${open && view.known ? 'Actual starting holdings.' : 'Exact deal odds before anyone plays, including out-of-play cards.'} Each column asks whether every opponent holds at least that many cards in the suit.</p>
  <table><thead><tr><th>Suit</th><th>At least 1</th><th>At least 2</th></tr></thead><tbody>
  ${prediction.coverage.map((r) => `<tr><td>${['♦ Diamonds', '♣ Clubs', '♥ Hearts', '♠ Spades'][r.suit]}</td><td>${pct(r.one)}</td><td>${pct(r.two)}</td></tr>`).join('')}</tbody></table>`
      : ''
  }`
  if (section === 'method')
    return (
      header +
      `
  <h3>How the estimate was made</h3>
  <p>${metrics}</p>
  ${selected.forecast ? `<h3>How we got ${pct(selected.forecast.win)}</h3>
  <div class="recommend">Simulation<b>${pct(selected.win)}</b></div>
  <div class="recommend">Winner forecast<b>${pct(selected.forecast.value)}</b></div>
  <p>The winner forecast reads each projected scoreboard and public play history. Its weight for this choice is ${pct(selected.forecast.alpha)}. Simulation supplies the other ${pct(1-selected.forecast.alpha)}. Rankings, gaps and margins use simulation alone.</p>` : ''}
  ${prediction.tree?.trained ? `<p>Hidden-hand search explored ${prediction.tree.nodes.toLocaleString()} public positions in ${prediction.tree.trained} practice deals. It used a learned follow-up ${prediction.tree.revisits.toLocaleString()} times in the evaluation.</p>` : ''}
  ${spacing ? `<p>Approximate 95% sampling margins for this choice · simulated win${spacing}, exact call ± ${(100 * selected.exactError).toFixed(2)} pp, round score ± ${selected.scoreError.toFixed(2)}. These exclude errors in the strategy model.</p>` : ''}
  ${spacing && visible.length > 1 ? `<h3>Top two on the same deals</h3>${compareGap(prediction.winGap, 'Simulated win', 100, 'pp')}${compareGap(prediction.scoreGap, 'Round', 1, 'pts')}<p>Close means the estimated difference is within the paired sampling margin. Rankings can still change as more deals are simulated.</p>` : ''}
  ${refine}`
    )
  return (
    header +
    `
  ${
    visible.length > 1
      ? `<h3>Choice comparison</h3>
  <div class="scroll"><table><thead><tr><th>${call ? 'Call' : 'Play'}</th><th>Win game</th>${selected.forecast ? '<th>Sim.</th>' : ''}<th>Exact</th><th>Round pts</th></tr></thead><tbody>
  ${visible.map((r) => `<tr class="${r === selected ? 'highlight' : ''}"><td>${format(r)}</td><td>${pct(r.forecast?.win ?? r.win)}</td>${r.forecast ? `<td>${pct(r.win)}</td>` : ''}<td>${pct(r.exact)}</td><td>${r.score.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>`
      : ''
  }
  ${reason}
  ${outlook(selected, view, names)}
  <h3>Tricks won</h3>${graph(selected)}
  <p>${trials.toLocaleString()} ${prediction.limit === 1 ? 'evaluation' : 'simulations per choice'}</p>
  ${refine}`
  )
}
