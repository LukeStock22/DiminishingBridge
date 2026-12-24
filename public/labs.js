import { sampler } from './model.js'
import { observations, observe, estimateCall, seeded, finish } from './strategy.js'
import { cardInputs } from './card-policy.js'
import { candidate, features, evaluate, width } from './features.js'
import { label, points, winner } from './rules.js'
import bidder from './weights.js'
import player from './play-weights.js'

const featureNames = {
  card: [
    'Constant bias',
    'Players ÷ 5',
    'Cards left ÷ 6',
    'Wins needed ÷ 4',
    'On target',
    'Target impossible',
    'Must win all',
    'Wins needed per card',
    'Hand strength ÷ 4',
    '(Need − strength) ÷ 3',
    'Spades ÷ 4',
    'On lead',
    'Fraction already played',
    'Last to play',
    'Void in led suit',
    'Current winner needs zero',
    'Current winner needs one',
    'Current winner needs all',
    'Rank ÷ 14',
    '1 − unseen higher ranks ÷ 12',
    'No higher rank unplayed',
    'Is a spade',
    'Takes the lead',
    'Suit length ÷ 5',
    'Singleton',
    'Last plain card in suit with trump in hand',
    'Times led ÷ 3',
    'Known void with possible spade',
    'Takes lead while on target',
    'Takes lead with target impossible',
    'Takes lead needing all',
    'Takes lead as last player',
  ],
  bid: [
    'Constant bias',
    'Players ÷ 5',
    'Hand size ÷ 10',
    'Fraction of deck dealt',
    'Hand size ÷ players ÷ 5',
    'Spades ÷ 4',
    'Spade strength ÷ 3',
    'Top spades ÷ 2',
    'High plain cards weighted ÷ 10',
    'Low plain cards ÷ 5',
    'Plain aces',
    'Plain kings',
    'Plain ace-king pairs',
    'Short plain suits',
    'Longest plain suit ÷ 5',
    'Protected plain kings',
    'Ace of spades',
    'King of spades',
    'One-card hand',
    'Plain voids',
    'Plain singletons',
    'Potential ruffs',
    'Top run length ÷ 2',
    'Top runs in long plain suits ÷ 2',
    'Plain strength ÷ 4',
    'Short plain suits with honors',
    'No spades',
    'Two-card hand',
    'Whole deck dealt',
    'Fraction spades',
    'Bid ÷ 5',
    'Bid deviation ÷ 3',
    'Absolute deviation ÷ 3',
    'Bid zero',
    'Bid one',
  ],
}

const hand = [45, 25, 13]
const calls = [2, 1, 0, 1]
const seats = ['You', 'West', 'North', 'East']
const example = { hand, calls, me: 0, size: 3, played: [], trick: [] }
const draw = sampler(example)
const fixed = (n) => n.toFixed(3)
const sign = (v) => (v < 0 ? '#ff947e' : '#69dfcf')
const button = (name, key, value, active) =>
  `<button data-${key}="${value}" aria-pressed="${active}">${name}</button>`

export function networkValues(kind, action) {
  const bid = kind === 'bid'
  const model = bid ? bidder : player
  const x = bid
    ? candidate(features(hand, 4, bidder.version), action, estimateCall(hand, 4))
    : cardInputs(hand, [], { seat: 0, calls, won: [0, 0, 0, 0], info: observations(4) })(action)
  const hidden = new Float64Array(width)
  const raw = evaluate(model.weights, x, hidden)
  const parts = Array.from(hidden, (h, i) => h * model.weights[width * x.length + i])
  return { x, hidden, raw, parts, output: bid ? action + 10 * raw : raw, weights: model.weights }
}

function activationCurve(sum) {
  const extent = Math.max(4, Math.ceil(Math.abs(sum)))
  const x = (z) => 165 + (130 * z) / extent
  const y = (z) => 72 - 50 * Math.tanh(z)
  const curve = Array.from({ length: 161 }, (_, i) => {
    const z = extent * (i / 80 - 1)
    return fixed(x(z)) + ',' + fixed(y(z))
  }).join(' ')
  return `<div class="activation">
    <svg viewBox="0 0 330 158" role="img" aria-label="tanh maps ${fixed(sum)} to ${fixed(Math.tanh(sum))}">
      <path d="M35 72H295M165 12V132" stroke="#718886"/>
      <path d="M35 22H295M35 122H295" stroke="#617270" stroke-dasharray="2 5"/>
      <text x="6" y="26">+1</text><text x="6" y="126">−1</text>
      <text x="25" y="148">−${extent}</text><text x="161" y="148">0</text><text x="283" y="148">+${extent}</text>
      <polyline fill="none" stroke="#69dfcf" stroke-width="2.5" points="${curve}"/>
      <path class="trace" pathLength="1" d="M${x(sum)} 72V${y(sum)}H165" fill="none" stroke="#ffd68e" stroke-width="2"/>
      <circle cx="${x(sum)}" cy="${y(sum)}" r="5" fill="#ffd68e"/>
    </svg>
    <p><b>Sum → activation</b><br>${fixed(sum)} → ${fixed(Math.tanh(sum))}<br>Near zero, small changes matter. Far from zero, the curve flattens. Try another neuron.</p>
  </div>`
}

export function networkLab(kind = 'card', choice = 45, unit = 0) {
  const bid = kind === 'bid'
  const options = bid ? [0, 1, 2, 3] : hand
  const { x, hidden, output, parts, raw, weights } = networkValues(kind, choice)
  const Y = (i, count) => 42 + (i * 306) / (count - 1)
  const circle = (cx, cy, r, v) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" stroke="${sign(v)}" fill="${sign(v)}" fill-opacity="${Math.min(1, Math.abs(v))}"/>`
  const wire = (a, b, c, d, v, hot) =>
    `<path class="${hot ? 'signal' + (c === 557 ? ' output' : '') : ''}" d="M${a} ${b} C${a + 80} ${b},${c - 80} ${d},${c} ${d}" fill="none" stroke="${sign(v)}" stroke-width="${hot ? 1.8 : 0.55}" opacity="${hot ? 0.9 : Math.min(0.27, Math.abs(v) * 0.3)}"/>`
  const contributions = x.map((v, j) => v * weights[unit * x.length + j])
  const sum = contributions.reduce((a, b) => a + b, 0)
  const strongest = contributions.reduce(
    (a, v, j) => (Math.abs(v) > Math.abs(contributions[a]) ? j : a),
    0,
  )
  const paths = parts
    .map(
      (v, i) =>
        x
          .map((n, j) =>
            wire(
              94,
              Y(j, x.length),
              335,
              Y(i, width),
              n * weights[i * x.length + j],
              i === unit && j === strongest,
            ),
          )
          .join('') + wire(335, Y(i, width), 557, 195, v, i === unit),
    )
    .join('')
  const nodes = parts
    .map(
      (v, i) =>
        `<g data-node="${i}"><title>Unit ${i + 1} · activation ${fixed(hidden[i])}</title>${circle(335, Y(i, width), 7, hidden[i])}<text x="353" y="${Y(i, width) + 4}">${fixed(hidden[i])}</text></g>`,
    )
    .join('')
  return `<section class="lab" data-lab="net" data-kind="${kind}" data-choice="${choice}" data-unit="${unit}">
    <div class="lab-tabs">${button('Card network', 'kind', 'card', !bid)}${button('Bid network', 'kind', 'bid', bid)}</div>
    <p>8♠ &nbsp; A♣ &nbsp; 2♣ · Four seats · ${bid ? 'Choose a bid' : 'You called two. Choose a lead'}</p>
    <div class="lab-tabs">${options.map((a) => button(bid ? 'Call ' + a : label(a), 'choice', a, a === choice)).join('')}</div>
    <svg viewBox="0 0 650 380" class="network" role="img" aria-label="${x.length} inputs to sixteen tanh neurons to one linear output">
    <text x="12" y="18">${x.length} inputs</text><text x="287" y="18">16 neurons</text><text x="515" y="18">1 output</text>
    ${paths}${x.map((v, i) => circle(94, Y(i, x.length), 3.6, v)).join('')}${nodes}
    <circle class="selected-unit" cx="335" cy="${Y(unit, width)}" r="9" stroke="#ffd68e" fill="none" stroke-width="2"/>
    ${circle(557, 195, 16, raw)}<text x="557" y="240" text-anchor="middle" class="net-value">${fixed(raw)}</text>
    <text x="3" y="${Y(strongest, x.length) + 4}">x${strongest + 1} = ${fixed(x[strongest])}</text>
    </svg>
    <div class="lab-tabs"><button data-step="-1" aria-label="Previous neuron">←</button><b>Neuron ${unit + 1} / 16</b><button data-step="1" aria-label="Next neuron">→</button><button data-step="0">Replay</button></div>
    <p>The bright path traces the largest contribution to this neuron. Teal adds and coral subtracts. Dot brightness shows magnitude up to 1.</p>
    ${activationCurve(sum)}
    <div class="equation"><b>Input ${strongest + 1} · ${featureNames[kind][strongest]}</b><br>Value × weight = ${fixed(x[strongest])} × ${fixed(weights[unit * x.length + strongest])} = ${fixed(contributions[strongest])}<br>
    All inputs → tanh(${fixed(sum)}) = ${fixed(hidden[unit])}<br>
    Neuron × output weight = ${fixed(hidden[unit])} × ${fixed(weights[width * x.length + unit])} = ${fixed(parts[unit])}<br>
    All 16 contributions + bias = ${fixed(parts.reduce((a, b) => a + b, 0))} + (${fixed(weights[width * (x.length + 1)])}) = ${fixed(raw)}<br>
    <b>${bid ? `Expected points ≈ ${choice} + 10 × ${fixed(raw)} = ${fixed(output)}` : 'Relative card score = ' + fixed(output)}</b></div>
    <p>Network-only illustration. The coach compares whole simulated games, so its ranking can differ.</p>
  </section>`
}

export function sampleLeads(n, seed) {
  const random = seeded(seed)
  const rows = hand.map((card) => ({ card, hits: 0, total: 0 }))
  let hands
  for (let i = 0; i < n; i++) {
    hands = draw(random)
    const shared = Math.floor(random() * 2 ** 32)
    for (const row of rows) {
      const copy = hands.map((h) => h.slice())
      copy[0].splice(copy[0].indexOf(row.card), 1)
      const info = observations(4)
      observe(info, 0, row.card, row.card, true)
      const won = finish(
        copy,
        calls,
        [0, 0, 0, 0],
        1,
        [{ seat: 0, card: row.card }],
        seeded(shared),
        Array(4).fill('Medium'),
        info,
      )
      row.hits += Number(won[0] === calls[0])
      row.total += points(calls[0], won[0])
    }
  }
  return { hands, rows }
}

export function dealLab(n = 1, seed = 4261) {
  const { hands, rows } = sampleLeads(n, seed)
  return `<section class="lab" data-lab="deal" data-seed="${seed}">
  <div class="lab-tabs">${[1, 100, 1000].map((m) => button(m === 1 ? 'Deal once' : m + ' deals', 'deals', m, n === m)).join('')}</div>
  <div class="lab-deal">${hands.map((h, i) => `<div><b>${seats[i]} · bid ${calls[i]}</b><div>${h.map((c, j) => `<i class="${/[♥♦]/.test(label(c)) ? 'red' : ''}" style="--delay:${(4 * j + i) * 45}ms">${label(c)}</i>`).join('')}</div></div>`).join('')}</div>
  <p>Last sample · 12 cards dealt, 40 out of play. Replay each deal with all three leads.</p>
  <table><thead><tr><th>Lead</th><th>Exact calls</th><th>Mean points</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${label(r.card)}</td><td><div class="lab-bar" style="--p:${(100 * r.hits) / n}%">${r.hits} / ${n}</div></td><td>${(r.total / n).toFixed(2)}</td></tr>`).join('')}</tbody></table>
  <p>Teaching example with uniform deals and Medium replies. It omits bid weighting, follow-up search and later rounds to isolate how the opening lead changes the result. The live coach uses more information.</p></section>`
}

export function labClick(button) {
  const lab = button.closest('.lab')
  if (!lab) return
  const d = button.dataset
  const parent = lab.parentElement
  const key = Object.keys(d)[0]
  if (d.plan) lab.outerHTML = endingLab(d.plan)
  else if (d.deals) lab.outerHTML = dealLab(Number(d.deals), Number(lab.dataset.seed) + 173)
  else {
    const kind = d.kind ?? lab.dataset.kind
    const choice = d.kind ? (kind === 'card' ? 45 : 2) : Number(d.choice ?? lab.dataset.choice)
    const unit = (Number(lab.dataset.unit) + Number(d.step ?? 0) + width) % width
    lab.outerHTML = networkLab(kind, choice, unit)
  }
  parent.querySelector(`[data-${key}="${d[key]}"]`)?.focus({ preventScroll: true })
}

// Two legal continuations on one illustrative deal, in order of play.
export const endings = {
  club: [
    [13, 22, 28, 15],
    [20, 39, 18, 25],
    [30, 19, 45, 17],
  ],
  spade: [
    [45, 17, 39, 15],
    [25, 20, 28, 18],
    [13, 22, 30, 19],
  ],
}

export function endingLab(plan = 'club') {
  const explanations =
    plan === 'club'
      ? [
          'West wins. North can discard a heart and save the only remaining spade.',
          'West leads another club. North ruffs with 2♠. You have to follow with A♣.',
          'Your spade wins, but you finish one short.',
        ]
      : [
          'North must follow with 2♠. You win and keep the lead.',
          'No trump remains. Your ace wins.',
          'West still has a club, so your two loses. On a different deal it could win.',
        ]
  let leader = 0,
    won = 5
  const lines = endings[plan].map((cards, i) => {
    const plays = cards.map((card, j) => ({ card, seat: (leader + j) % 4 }))
    leader = winner(plays).seat
    if (leader === 0) won++
    return `<div class="end-row"><div>${plays.map(({ card, seat }, j) => `<span class="${leader === seat ? 'taken' : ''}" style="--delay:${(i * 5 + j) * 145}ms">${seats[seat]}<strong>${label(card)}</strong></span>`).join('')}</div>
    <p><b>Trick ${10 + i} · ${won}/7</b> ${explanations[i]}</p></div>`
  })
  return `<section class="lab" data-lab="ending"><div class="lab-tabs">${button('Lead 2♣', 'plan', 'club', plan === 'club')}${button('Lead 8♠', 'plan', 'spade', plan === 'spade')}</div>
  <p>Same example deal · Play runs left to right · Gold wins</p>
  ${lines.join('')}<div class="equation">${won} tricks + ${won === 7 ? 10 : 0} bonus = ${points(7, won)} points</div></section>`
}
