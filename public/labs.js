import { sampler } from './model.js'
import { observations, observe, estimateCall, seeded, finish } from './strategy.js'
import { cardInputs } from './card-policy.js'
import { candidate, features, evaluate, width } from './features.js'
import { label, points, winner, rank, suit } from './rules.js'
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
    'Cards in trick ÷ players',
    'Last to play',
    'Void in led suit',
    'Current winner needs zero',
    'Current winner needs one',
    'Current winner needs all',
    'Rank ÷ 14',
    '1 − higher unplayed in suit ÷ 12',
    'All higher cards of suit seen',
    'Is a spade',
    'Takes the lead',
    'Suit length ÷ 5',
    'Only card of this suit',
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
    'Spade Q/K/A count ÷ 2',
    'Plain J/Q/K/A weighted 1/2/3/4 ÷ 10',
    'Plain 2–5 count ÷ 5',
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

// Worked substitutions for the fixed lab hand. Values still come from the live encoders.
export function workedInputs(kind, choice) {
  if (kind === 'bid') {
    const guess = estimateCall(hand, 4)
    const diff = choice - guess
    return [
      'Always 1. Its weight sets the neuron’s starting value.',
      'Four seats → 4 ÷ 5',
      'Three cards → 3 ÷ 10',
      '12 dealt → 12 ÷ 52',
      '3 ÷ 4 ÷ 5',
      'Only 8♠ → 1 ÷ 4',
      '8♠ → (8 − 2) ÷ 12 ÷ 3',
      'No high spades → 0 ÷ 2',
      'A♣ contributes 4 → 4 ÷ 10',
      'Only 2♣ → 1 ÷ 5',
      'One A♣',
      'No kings outside spades',
      'No A and K together in a plain suit',
      'Hearts and diamonds have at most one card',
      'Two clubs → 2 ÷ 5',
      'No king with a suit companion',
      'No A♠',
      'No K♠',
      'Three cards, so false',
      'No hearts or diamonds → 2',
      'No non-spade suit has exactly one card',
      'One trump against two short suits → min(1, 2)',
      'Only A♣ starts a run → 1 ÷ 2',
      'No plain suit with four or more cards → 0 ÷ 2',
      'A♣ and 2♣ → (1 + 0) ÷ 4',
      'Two clubs including an ace → one qualifying suit',
      '8♠ present, so false',
      'Three cards, so false',
      '12 of 52 dealt, so false',
      'One spade in three cards → 1 ÷ 3',
      choice + ' ÷ 5',
      '(' + choice + ' − ' + guess + ') ÷ 3',
      '|' + diff + '| ÷ 3',
      'Did you bid zero? ' + (choice === 0 ? 'Yes → 1' : 'No → 0'),
      'Did you bid one? ' + (choice === 1 ? 'Yes → 1' : 'No → 0'),
    ]
  }
  const r = rank(choice)
  const spade = suit(choice) === 3
  const stronger = 14 - r
  return [
    'Always 1. Its weight sets the neuron’s starting value.',
    'Four seats → 4 ÷ 5',
    'Three cards → 3 ÷ 6',
    'Called 2, won 0 → (2 − 0) ÷ 4',
    'Still need two, so false',
    'Two wins in three tricks is feasible',
    'Can lose one trick, so false',
    'Two wins from three → 2 ÷ 3',
    '(0.35 + 8 ÷ 24 + 0.6) ÷ 4 for 8♠ and A♣',
    '(2 − (0.35 + 8 ÷ 24 + 0.6)) ÷ 3',
    'Only 8♠ → 1 ÷ 4',
    'Nobody has played yet',
    'Empty trick → 0 ÷ 4',
    'First of four, so false',
    'No led suit yet, so false',
    'Nobody has played yet. The model uses zero here, so this flag is on.',
    'Default need 0 ≠ 1',
    'Default need 0 ≠ 3',
    label(choice) + ' → ' + r + ' ÷ 14',
    'No plays yet → 1 − ' + stronger + ' ÷ 12',
    stronger + ' higher ranks unplayed, including any in your hand. Is that zero?',
    label(choice) + ' is ' + (spade ? 'trump' : 'a club'),
    'The first card is winning until someone beats it',
    spade ? 'One spade → 1 ÷ 5' : 'Two clubs → 2 ÷ 5',
    spade ? '8♠ is your only spade' : 'You hold both A♣ and 2♣',
    spade ? 'A spade cannot empty a plain suit' : 'Another club remains',
    'No leads yet → 0 ÷ 3',
    'Nobody has failed to follow this suit yet',
    'Takes lead but still need two',
    'Takes lead with target still possible',
    'Takes lead but need only two of three',
    'Takes lead as first player, not last',
  ]
}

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

// Keep the drawing still while the visitor compares inputs. A native select
// gives touch and keyboard users the same reach as the diagram's narrow rows.
export function bindInputs(root) {
  function inspect(lab, index) {
    const select = lab.querySelector('[data-feature-picker]')
    if (!select || !select.options[index]) return
    select.selectedIndex = index
    const option = select.options[index]
    lab.querySelector('[data-feature-example]').textContent = option.dataset.example
    lab.querySelector('[data-feature-value]').textContent = option.dataset.value
    lab.querySelector('[data-feature].reading')?.classList.remove('reading')
    lab.querySelector('[data-feature="' + index + '"]').classList.add('reading')
  }
  for (const event of ['pointerover', 'click']) {
    root.addEventListener(event, (e) => {
      const dot = e.target.closest('[data-feature]')
      if (dot) inspect(dot.closest('.lab'), Number(dot.dataset.feature))
    })
  }
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-feature-picker]'))
      inspect(e.target.closest('.lab'), e.target.selectedIndex)
  })
}

export function networkLab(kind = 'card', choice = 45, unit = 0) {
  const bid = kind === 'bid'
  const examples = workedInputs(kind, choice)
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
  const reading = x.map(
    (v, i) =>
      `Input ${i + 1} = ${fixed(v)} · weight ${fixed(weights[unit * x.length + i])} · product ${fixed(contributions[i])}`,
  )
  const inputDots = x
    .map(
      (
        v,
        i,
      ) => `<g data-feature="${i}" class="${i === strongest ? 'reading' : ''}" transform="translate(94 ${Y(i, x.length)})">
    <title>${featureNames[kind][i]} · ${examples[i]} · ${v}</title>
    ${circle(0, 0, 3.6, v)}
    <rect x="-34" y="${-153 / (x.length - 1)}" width="70" height="${306 / (x.length - 1)}" fill="transparent"/>
  </g>`,
    )
    .join('')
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
    ${paths}${inputDots}${nodes}
    <circle class="selected-unit" cx="335" cy="${Y(unit, width)}" r="9" stroke="#ffd68e" fill="none" stroke-width="2"/>
    ${circle(557, 195, 16, raw)}<text x="557" y="240" text-anchor="middle" class="net-value">${fixed(raw)}</text>
    <text pointer-events="none" x="3" y="${Y(strongest, x.length) + 4}">x${strongest + 1} = ${fixed(x[strongest])}</text>
    </svg>
    <section class="feature-reader">
      <label>Explore an input
      <select data-feature-picker aria-label="Network input">${x.map((_, i) => `<option data-example="${examples[i]}" data-value="${reading[i]}" ${i === strongest ? 'selected' : ''}>${i + 1}. ${featureNames[kind][i]}</option>`).join('')}</select></label>
      <div aria-live="polite"><b data-feature-example>${examples[strongest]}</b><small data-feature-value>${reading[strongest]}</small></div>
    </section>
    <div class="lab-tabs"><button data-step="-1" aria-label="Previous neuron">←</button><b>Neuron ${unit + 1} / 16</b><button data-step="1" aria-label="Next neuron">→</button><button data-step="0">Replay</button></div>
    <details class="inputs"><summary>Inspect all ${x.length} inputs · neuron ${unit + 1}</summary>
    <p>Cards [45, 25, 13] represent 8♠, A♣, 2♣. IDs count from 0 using 13 × suit index + rank − 2. Suit order is ♦ ♣ ♥ ♠. Only the derived numbers below reach the network.</p>
    <p>${bid ? 'Candidate bid ' + choice + ' · formula bid ' + estimateCall(hand, 4) : 'Candidate ' + label(choice) + ' (ID ' + choice + ') · calls [2,1,0,1] · won [0,0,0,0] · empty trick and play history'}</p>
    <details><summary>See each calculation and the exact list of numbers</summary>
    <ol>${examples.map((e, j) => `<li><b>${featureNames[kind][j]}</b><br>${e}<br><code>${'x[' + j + '] = ' + x[j]}</code></li>`).join('')}</ol>
    <p>Ordered numeric vector · zero-based indices</p>
    <code style="overflow-wrap:anywhere;display:block">${JSON.stringify(x).replaceAll(',', ', ')}</code></details>
    <p>Flags are 0 or 1. Rank runs from 2 to 14. Plain suits exclude spades. The weight table below rounds to three decimals.</p>
    <p>${bid ? 'Strength sums (rank − 2) / 12. Short means zero or one card. A protected king has a suit companion. Potential ruffs = min(spades, short suits). A top run starts at the ace and counts consecutive ranks. Long means at least four cards. Short with honors counts plain suits of one or two cards containing Q, K or A. Bid deviation = bid − formula estimate (' + estimateCall(hand, 4) + ').' : 'Need = call − tricks won. Impossible means need is negative or exceeds cards left. Strength adds 0.35 + rank / 24 per spade and 0.6 per plain ace or king. Higher ranks count all cards above this one except cards already played. A lead takes first place provisionally. With no current winner the encoder uses zero for that player’s need. A void signals risk unless that rival also showed a spade void.'}</p>
    <table><thead><tr><th>Input</th><th>Value</th><th>Weight</th><th>Product</th></tr></thead>
    <tbody>${x.map((v, j) => `<tr class="${j === strongest ? 'highlight' : ''}"><td>${j + 1}. ${featureNames[kind][j]}</td><td>${fixed(v)}</td><td>${fixed(weights[unit * x.length + j])}</td><td>${fixed(contributions[j])}</td></tr>`).join('')}</tbody></table>
    <p>Sum = ${fixed(sum)} → tanh = ${fixed(hidden[unit])}. Gold marks the biggest effect, whether positive or negative. Other neurons may use different features.</p></details>
    <p>The gold ring marks the input you’re exploring. The bright line stays on the biggest influence for this neuron. Teal adds and coral subtracts.</p>
    <details class="math-trace"><summary>How the network calculates this score</summary>
    ${activationCurve(sum)}
    <div class="equation"><b>Input ${strongest + 1} · ${featureNames[kind][strongest]}</b><br>Value × weight = ${fixed(x[strongest])} × ${fixed(weights[unit * x.length + strongest])} = ${fixed(contributions[strongest])}<br>
    All inputs → tanh(${fixed(sum)}) = ${fixed(hidden[unit])}<br>
    Neuron × output weight = ${fixed(hidden[unit])} × ${fixed(weights[width * x.length + unit])} = ${fixed(parts[unit])}<br>
    All 16 contributions + bias = ${fixed(parts.reduce((a, b) => a + b, 0))} + (${fixed(weights[width * (x.length + 1)])}) = ${fixed(raw)}<br>
    <b>${bid ? `Expected points ≈ ${choice} + 10 × ${fixed(raw)} = ${fixed(output)}` : 'Relative card score = ' + fixed(output)}</b></div>
    </details><p>Network-only illustration. Live analysis compares whole simulated games, so its ranking can differ.</p>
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
  <p>Teaching example with uniform deals and Medium replies. It omits bid weighting, follow-up search and later rounds to isolate how the opening lead changes the result. Live analysis uses more information.</p></section>`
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
    const index = lab.querySelector('[data-feature-picker]')?.selectedIndex
    const math = lab.querySelector('.math-trace')?.open
    const expanded = lab.querySelector('.inputs')?.open
    const worked = lab.querySelector('.inputs details')?.open
    lab.outerHTML = networkLab(kind, choice, unit)
    const picker = parent.querySelector('[data-feature-picker]')
    if (!d.kind && index >= 0) {
      picker.selectedIndex = index
      picker.dispatchEvent(new Event('change', { bubbles: true }))
    }
    if (math) parent.querySelector('.math-trace').open = true
    if (expanded) parent.querySelector('.inputs').open = true
    if (worked) parent.querySelector('.inputs details').open = true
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
