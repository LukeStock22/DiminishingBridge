import { forecastSearch } from './forecast.js'
import { simulateRounds, seeded } from './model.js'
import { emptyProfile } from './opponents.js'
import { file, label, points, winner } from './rules.js'
import { networkValues } from './labs.js'

// One hand, used for every step. The numbers come from the same code as a live game.
const seats = ['You', 'West', 'North', 'East']
const hand = [45, 25, 13]
const view = {
  phase: 'play', me: 0, turn: 0, size: 3, round: 11, rounds: 13, active: [0, 1, 2, 3],
  hand, trick: [], played: [], won: [0, 0, 0, 0], calls: [1, 1, 0, 1], called: [true, true, true, true],
  scores: [61, 64, 52, 58], profiles: seats.map(emptyProfile),
}
export const dots = 100
export const target = 4000
const still = matchMedia('(prefers-reduced-motion: reduce)')
const pct = (p) => (100 * p).toFixed(1) + '%'
const card = (c, extra = '') => `<img src="${file(c)}" alt="${label(c)}" ${extra}>`

export function createRun(kept = dots) {
  const random = seeded(4417)
  const search = forecastSearch(view, seats.map(() => null), seeded(858193))
  const trials = []
  let warm = 256, count = 0
  return {
    trials,
    get count() { return count },
    warmup() {
      if (warm > 0) { search.warmup?.(); warm-- }
      return warm > 0
    },
    add() {
      const future = simulateRounds(2, 1, 4, random)
      const paths = count < kept ? [] : undefined
      search.add(future, false, paths && ((path) => paths.push(path)))
      if (paths) trials.push({ paths, future })
      count++
    },
    results: () => (count ? search.results().rows : []),
  }
}
// Win credit for one simulated game. Tied leaders share it.
export function credit(scores) {
  const best = Math.max(...scores)
  return scores[0] === best ? 1 / scores.filter((s) => s === best).length : 0
}

const steps = [
  ['Your hand', 'networks'],
  ['The hidden cards', 'deal'],
  ['One possible game', 'simulation'],
  ['Many possible games', 'simulation'],
  ['The answer', 'numbers'],
  ['The number you see', 'blend'],
]
const chapters = { networks: 'Neural networks', deal: 'Deal lab', simulation: 'Simulation', numbers: 'The numbers', blend: 'Dynamic odds' }

export function mountWalk(root) {
  let step = 0, sample = 0, lead = 45, run, shown = 0, timer
  const start = () => {
    if (run) return
    run = createRun()
    while (run.warmup());
    for (let i = 0; i < 12; i++) run.add()
  }
  const path = () => run.trials[sample].paths.find(({ action }) => action === lead)

  const views = [
    () => {
      const rates = [0, 1, 2, 3].map((bid) => networkValues('bid', bid).output)
      const best = rates.indexOf(Math.max(...rates))
      return `<p>Four players hold three cards each. Spades beat every other suit. How many tricks will you win?</p>
        <div class="walk-hand">${hand.map((c) => card(c)).join('')}</div>
        <p>A small <b>network</b> looks at the hand and guesses the round points for each call.</p>
        <div class="walk-bars">${rates.map((value, bid) => `<div class="${bid === best ? 'best' : ''}"><span>Call ${bid}</span><i style="--p:${(100 * value) / 13}%"></i><b>${value.toFixed(1)}</b></div>`).join('')}</div>
        <p>An exact call earns 10 extra points. You call <b>${view.calls[0]}</b>. West, North and East call 1, 0 and 1.</p>`
    },
    () => {
      start()
      const { hands } = run.trials[sample].paths[0]
      return `<p>You see 3 of the 52 cards. The other players hold 9, and 40 are out of play. So we imagine a deal that fits everything you know.</p>
        <div class="walk-deal">${hands.map((cards, seat) => `<div class="${seat ? '' : 'you'}"><b>${seats[seat]} <small>called ${view.calls[seat]}</small></b><span>${cards.map((c, i) => card(c, `style="--i:${seat * 3 + i}"`)).join('')}</span></div>`).join('')}</div>
        <button class="outline" data-walk="deal">Deal another possibility</button>
        <p>Some deals are likelier than others. A player who called 0 probably does not hold high spades, so deals that explain the calls count for more.</p>`
    },
    () => {
      start()
      const { won, tricks, scores, calls } = path()
      const { future } = run.trials[sample]
      const earned = points(calls[0], won[0])
      const share = credit(scores)
      const best = Math.max(...scores)
      const leaders = seats.filter((_, i) => scores[i] === best)
      return `<p>Now play that deal to the end. Each simulated player only uses the cards it could really see. Try all three leads.</p>
        <div class="lab-tabs">${hand.map((c) => `<button data-walk="lead" data-card="${c}" aria-pressed="${c === lead}">Lead ${label(c)}</button>`).join('')}</div>
        <div class="walk-tricks">${tricks.map((trick, i) => { const taker = winner(trick).seat; return `<div><small>Trick ${i + 1}</small>${trick.map((play, j) => `<figure class="${play.seat === taker ? 'taken' : ''}">${card(play.card, `style="--i:${i * 4 + j}"`)}<figcaption>${seats[play.seat]}</figcaption></figure>`).join('')}</div>` }).join('')}</div>
        <div class="walk-sum"><div><small>Now</small><b>${view.scores[0]}</b></div><i>+</i><div><small>This round, ${won[0]} of ${calls[0]}</small><b>${earned}</b></div><i>+</i><div><small>Two later rounds</small><b>${future[0]}</b></div><i>=</i><div class="${share === 1 ? 'win' : ''}"><small>Final</small><b>${scores[0]}</b></div></div>
        <p>${share === 1 ? 'You win this simulated game.' : share ? 'You tie for first, so this game counts as part of a win.' : `${leaders.join(' and ')} finish${leaders.length > 1 ? '' : 'es'} ahead with ${best}.`} One game is mostly luck. The next step repeats it.</p>
        <button class="outline" data-walk="deal">Try a different deal</button>`
    },
    () => {
      start()
      return `<p>Every dot is one simulated game. <span class="walk-key win"></span> you win, <span class="walk-key tie"></span> you share first, <span class="walk-key"></span> you lose. All three leads are tried on the same deals, which keeps the comparison fair.</p>
        ${hand.map((c) => `<div class="walk-row" data-card="${c}"><div><b>Lead ${label(c)}</b><span></span></div><div class="walk-dots">${'<i></i>'.repeat(dots)}</div><div class="walk-win"><i></i></div></div>`).join('')}
        <p class="walk-count" aria-live="off"></p>
        <button class="outline" data-walk="replay">Replay</button>
        <p>The bars jump at first, then settle. A live game keeps going to 100,000 games for each choice.</p>`
    },
    () => {
      start()
      return '<div data-answer></div>'
    },
    () => {
      start()
      return '<div data-blend></div>'
    },
  ]

  function paintDots() {
    const rows = run.results()
    for (const row of root.querySelectorAll('.walk-row')) {
      const action = Number(row.dataset.card)
      const marks = row.querySelectorAll('.walk-dots i')
      let sum = 0, mass = 0
      for (let i = 0; i < Math.min(shown, dots); i++) {
        const { weight, scores } = run.trials[i].paths.find((p) => p.action === action)
        const share = credit(scores)
        sum += weight * share
        mass += weight
        marks[i].className = share === 1 ? 'win' : share ? 'tie' : 'lose'
      }
      const win = shown < dots ? sum / (mass || 1) : rows.find((r) => r.action === action).win
      row.querySelector('span').textContent = shown ? pct(win) : ''
      row.querySelector('.walk-win i').style.width = pct(win)
    }
    root.querySelector('.walk-count').textContent = `${Math.max(shown, shown < dots ? 0 : run.count).toLocaleString()} simulated games for each lead`
  }
  function paintNumbers() {
    const rows = run.results()
    const [best, second] = rows
    const answer = root.querySelector('[data-answer]')
    if (answer) answer.innerHTML = `<p>Average the games and you have the numbers shown beside the table.</p>
      <table><thead><tr><th>Lead</th><th>Simulated win</th><th>Exact call</th><th>Round points</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r === best ? 'highlight' : ''}"><td>${label(r.action)}</td><td>${pct(r.win)}</td><td>${pct(r.exact)}</td><td>${r.score.toFixed(1)}</td></tr>`).join('')}</tbody></table>
      <p><b>Simulated win</b> is how often you finish the whole game first. <b>Exact call</b> is how often you win exactly ${view.calls[0]} trick. <b>Round points</b> is your average score this round.</p>
      <p>Leading <b>${label(best.action)}</b> comes out on top here, ${(100 * (best.win - second.win)).toFixed(1)} pp ahead of ${label(second.action)}. That is what the Best mark on a card means.</p>
      <p class="walk-count">${run.count.toLocaleString()} of ${target.toLocaleString()} games</p>`
    const blend = root.querySelector('[data-blend]')
    if (blend) {
      const { win, value, alpha } = best.forecast
      blend.innerHTML = `<p>Simulated later rounds are noisy. A second network has studied thousands of finished games, and guesses the winner straight from the scoreboard. Live analysis mixes both.</p>
        <div class="walk-mix"><div><small>Simulation</small><b>${pct(best.win)}</b><span>counts ${pct(1 - alpha)}</span></div><i>+</i><div><small>Scoreboard network</small><b>${pct(value)}</b><span>counts ${pct(alpha)}</span></div><i>=</i><div class="win"><small>Game win for ${label(best.action)}</small><b>${pct(win)}</b></div></div>
        <div class="walk-split" style="--a:${pct(1 - alpha)}"><i></i><i></i></div>
        <p>The mix only sets the percentage you see. The recommended card always comes from the simulated games.</p>
        <p>Then someone plays a card, the facts change, and all six steps run again.</p>
        <p class="walk-count">${run.count.toLocaleString()} of ${target.toLocaleString()} games</p>`
    }
  }
  // Short slices keep the page responsive on a phone.
  function work() {
    clearTimeout(timer)
    if (!root.isConnected || step < 3) return
    const until = performance.now() + 14
    if (step === 3 && shown < dots && !still.matches) {
      // The first games land one at a time, then faster.
      shown = Math.min(dots, shown + (shown < 12 ? 1 : shown < 40 ? 2 : 5))
      while (run.count < shown) run.add()
      paintDots()
      timer = setTimeout(work, shown < 6 ? 420 : shown < 12 ? 220 : 110)
      return
    }
    while (run.count < target && (run.count < dots || performance.now() < until)) run.add()
    shown = dots
    if (step === 3) paintDots()
    else paintNumbers()
    if (run.count < target) timer = setTimeout(work, 60)
  }
  function show(focus) {
    const [name, chapter] = steps[step]
    root.className = 'walk'
    root.innerHTML = `<div class="walk-steps">${steps.map(([title], i) => `<button data-walk="step" data-step-to="${i}" aria-label="Step ${i + 1}, ${title}" ${i === step ? 'aria-current="step"' : ''} class="${i < step ? 'done' : ''}"></button>`).join('')}</div>
      <h4 tabindex="-1">${step + 1} · ${name}</h4>
      <div class="walk-body">${views[step]()}</div>
      <div class="walk-next">${step ? '<button class="plain" data-walk="back">Back</button>' : ''}<button class="plain walk-more" data-open="${chapters[chapter]}">More in ${chapters[chapter]}</button>${step + 1 < steps.length ? `<button class="gold" data-walk="next">${steps[step + 1][0]}</button>` : '<button class="outline" data-walk="step" data-step-to="0">Start again</button>'}</div>`
    if (focus) {
      root.querySelector('h4').focus({ preventScroll: true })
      root.scrollIntoView({ block: 'start' })
    }
    if (step === 3) shown = still.matches ? dots : 0
    if (step >= 3) work()
  }
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-walk]')
    if (!button) return
    event.stopPropagation()
    const action = button.dataset.walk
    if (action === 'replay') {
      shown = 0
      for (const dot of root.querySelectorAll('.walk-dots i')) dot.className = ''
      return work()
    }
    if (action === 'deal') sample = (sample + 1) % 12
    if (action === 'lead') lead = Number(button.dataset.card)
    if (action === 'next') step++
    if (action === 'back') step--
    if (action === 'step') step = Number(button.dataset.stepTo)
    const inPlace = action === 'deal' || action === 'lead'
    show(!inPlace)
    if (inPlace) root.querySelector(action === 'deal' ? '[data-walk=deal]' : `[data-card="${lead}"]`).focus({ preventScroll: true })
  })
  show()
}
