import { share, signals, inputNames } from './dynamic-share.js'
import liveWeights from './dynamic-weights.js'
import researchWeights from './research-blend.js'

const pct = (x) => (x * 100).toFixed(1) + '%'
const controls = [
  [
    'third',
    'Weighting rule',
    [
      [0, 'Live'],
      [1, 'In testing'],
    ],
  ],
  [
    'p',
    'Evidence of mixed strategies',
    [
      [0.2, 'Low'],
      [0.5, 'Unclear'],
      [0.8, 'High'],
    ],
  ],
  [
    'size',
    'Rounds after this one',
    [
      [2, '1'],
      [6, '5'],
      [11, '10'],
    ],
  ],
  [
    'trials',
    'Trials per choice',
    [
      [32, '32'],
      [384, '384'],
      [100000, '100k'],
    ],
  ],
  [
    'bid',
    'Decision',
    [
      [1, 'Bid'],
      [0, 'Card'],
    ],
  ],
]
export function blendDemo(options = {}) {
  const state = { third: 0, p: 0.5, size: 6, trials: 384, bid: 0, ...options }
  const row = { ...state, equity: [0.4, 0.3, 0.2, 0.1], second: [0.55, 0.2, 0.15, 0.1] }
  const weights = state.third ? researchWeights : liveWeights
  const version = 'Winner forecast'
  const alpha = share(row, weights)
  const x = signals(row)
  const raw = x.reduce((s, v, i) => s + v * weights[i], 0)
  const values = [
    'A constant 1',
    '√(32 ÷ trials)',
    '2 × mixed probability − 1',
    'Rounds left ÷ 12',
    '(4 players − 4.5) ÷ 1.5',
    '1 for a bid, 0 for a card',
    'Half the sum of absolute forecast gaps × 4, capped at 1',
    'Highest simulated win probability',
    'Sampling noise × mixed evidence',
  ]
  return `<div class="lab blend-demo">
  ${controls.map(([key, name, choices]) => `<p>${name}</p><div role="group" aria-label="${name}" class="lab-tabs">${choices.map(([v, label]) => `<button data-mix="${key}" data-value="${v}" aria-pressed="${state[key] === v}">${label}</button>`).join('')}</div>`).join('')}
  <div aria-live="polite">
  <div class="value-row"><span>${version}</span><span><i style="width:${pct(alpha)}"></i></span><b>${pct(alpha)}</b></div>
  <div class="value-row"><span>Simulation</span><span><i style="width:${pct(1 - alpha)}"></i></span><b>${pct(1 - alpha)}</b></div>
  <div class="equation">Your estimated game win<br>40% + ${alpha.toFixed(3)} × (55% − 40%) = ${pct(0.4 + 0.15 * alpha)}</div></div>
  <p>${state.third ? 'Not live. This rule learned from 5,120 games. A weight of 100% means this rule uses the network alone for this example.' : state.trials === 100000 ? 'Trained at 32–384 trials and tested separately at 100,000.' : 'For reference, the earlier fixed blend gives 51.1%.'}</p>
  <details><summary>Inspect all nine inputs and weights</summary>
  <p>For this four-player example, simulation gives 40%, 30%, 20%, 10%. The example network gives 55%, 20%, 15%, 10%. Multiply each input by its learned weight. Add all nine products and limit the result to 0–1.</p>
  <ol>${x.map((v, i) => `<li><b>${inputNames[i]}</b><br>${values[i]}<br><code>x[${i}] = ${v.toFixed(4)}</code><br>${v.toFixed(4)} × ${weights[i].toFixed(4)} = ${(v * weights[i]).toFixed(4)}</li>`).join('')}</ol>
  <p>Sum ${raw.toFixed(4)} · ${version} share ${pct(alpha)}. Values shown are rounded.</p></details>
  </div>`
}
export function updateBlend(button, root) {
  const lab = button.closest('.blend-demo')
  const state = Object.fromEntries(
    [...lab.querySelectorAll('button[aria-pressed=true]')].map((b) => [
      b.dataset.mix,
      Number(b.dataset.value),
    ]),
  )
  state[button.dataset.mix] = Number(button.dataset.value)
  const open = lab.querySelector('details').open
  lab.outerHTML = blendDemo(state)
  root.querySelector('.blend-demo details').open = open
  root
    .querySelector('[data-mix="' + button.dataset.mix + '"][aria-pressed=true]')
    .focus({ preventScroll: true })
}
export function blendLesson(creator) {
  return `<h3>When should we trust the network?</h3>
  <p>Suppose simulation gives your move a 40% chance of winning and a network gives it 55%. Switch between weighting rules to see how much each trusts that same forecast. The underlying networks can give different answers in real play.</p>
  <p>Personal view uses this blend for game-win percentages at 3–6 seats when later rounds remain. Simulation still ranks moves. ${creator ? 'All hands, other' : 'Other'} table sizes and the last round use simulation alone.</p>
  ${blendDemo()}
  <details><summary>What do the two methods share?</summary>
  <p>For each possible deal, finish this round using your chosen action. Simulation plays later rounds. The winner forecast uses the new scoreboard and public history to estimate the winner. Neither sees the true future. A single table-wide weight blends their probabilities so the seats still add to 100%.</p>
  <p>One method can be more accurate on average and still be worse in some positions. A blend helps when their mistakes differ. If both misread the same hidden hand, mixing cannot undo that.</p></details>
  <details><summary>How did the model learn?</summary>
  <p>The live rule used 8,800 simulated games. We tried several trial counts on some games and gave each game equal total weight. A lookup estimates whether past bids resemble a mixed table using earlier public results. It never reads CPU labels.</p>
  <p>For each game, subtract the simulated probabilities from the actual winner vector (1 for the winner, 0 elsewhere). Predict that difference by multiplying the gap between the winner forecast and simulation by a weighted sum of nine inputs.</p>
  <div class="equation">s = simulation · v = winner forecast<br>α = sum of input × weight<br>prediction = s + α × (v − s)</div>
  <p>Ridge regression minimizes squared errors plus a penalty for large coefficients. We picked the penalty by splitting games into five groups and testing each group against a fit on the other four. All snapshots from one game stay together. We checked 3,200 separate games, then kept the weights frozen for the 8,192-game test.</p>
  <p>A noisy forecast does not automatically mean the winner forecast is more accurate. The model was fitted at 32 to 384 trials. A separate 100,000-trial test checked how well it carried over. A large weight on it describes a forecasting choice, not certainty that a play is right.</p></details>`
}

export function blendResearch() {
  return `<details><summary>Why give V3 a different rule?</summary>
  <p>V3 can make different errors from V2. A rule trained to correct V2’s errors may trust V3 too much or too little. We kept V3 frozen and relearned the nine multipliers above.</p>
  <p>4,096 games each contribute two estimates, after 32 and 384 trials. Each gets half a vote. Another 1,024 earlier games contribute one estimate at 100,000 trials. Those games now count as training data. We tested on 1,024 new games.</p></details>
  <details><summary>Why use V2 at 100,000 trials?</summary>
  <p>On the latest 1,024 games V2 had lower squared error and log loss than V3. V3 had a smaller calibration gap. Neither established a clear advantage. See Research studies for the Dec 26 results.</p>
  <p>In the earlier release test on 896 games the average V2 weight was 74.6%. Whole-table Brier fell from 0.50538 with simulation to 0.49939 with the blend. The calibration gap fell from 1.84 to 0.99 percentage points.</p></details>
  <details><summary>Did changing the weight help?</summary>
  <h4>8,192 new games · 1,024 trials each</h4>
  <p>Yes, by a small amount. We predicted the winner after one recorded bid or play per game. Lower Brier means the odds were closer to the result. A smaller calibration gap means groups of similar predictions matched how often those players won.</p>
  <table><thead><tr><th>Forecast</th><th>Brier</th><th>Gap</th></tr></thead><tbody>
  <tr><td>Simulation</td><td>0.52995</td><td>0.37 pp</td></tr>
  <tr><td>V2</td><td>0.52576</td><td>0.50 pp</td></tr>
  <tr><td>Fixed blend</td><td>0.52581</td><td>0.21 pp</td></tr>
  <tr><td>Dynamic</td><td>0.52535</td><td>0.29 pp</td></tr>
  </tbody></table>
  <p>Dynamic weighting reduced Brier by 0.00047 ± 0.00034 compared with a fixed weight. Most of the gain came from mixed strategies. At all-Medium tables the two were effectively tied. The fixed blend had the smallest overall calibration gap.</p>
  <p>These games tested the accuracy of odds for a move already chosen. To learn whether a strategy wins more games, we play the same deals again and let it choose its own moves.</p>
  <h4>Earlier test · fewer trials</h4>
  <p>We tested the same 3,200 fresh games at three trial counts. Lower whole-table Brier means smaller squared forecast errors. The fixed blend always uses 74.05% V2.</p>
  <table><thead><tr><th>Trials</th><th>Fixed</th><th>V2</th><th>Dynamic</th></tr></thead><tbody>
  <tr><td>32</td><td>0.5169</td><td>0.5155</td><td>0.5159</td></tr>
  <tr><td>96</td><td>0.5138</td><td>0.5134</td><td>0.5132</td></tr>
  <tr><td>384</td><td>0.5129</td><td>0.5128</td><td>0.5125</td></tr>
  </tbody></table>
  <p>At 384 trials the dynamic blend beat simulation alone (0.5178). Its advantage over the fixed blend was 0.00039 ± 0.00056. That range includes zero. Small differences in this table may be luck.</p>
  <p>At 384 trials, average V2 weight was 83.2% at mixed tables and 67.9% at all-Medium tables. We used the actual table types only to summarize results. The model infers the mix from public history.</p></details>`
}
