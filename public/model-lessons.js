import valueModel from './value-weights.js'
import { features, names, predict } from './game-value.js'
import { emptyProfile } from './opponents.js'

const players = ['You', 'West', 'North', 'East']
const pct = (n) => (100 * n).toFixed(1) + '%'

export function valueExample(lead = 0) {
  const scores = [60 + lead, 60, 55, 50]
  const history = scores.map(() => ({
    ...emptyProfile(),
    rounds: 8,
    exact: 4,
    voidPlays: 6,
    ruffs: 3,
    onTarget: 6,
    overtakes: 1,
  }))
  const xs = features(scores, history, 4)
  const probabilities = predict(xs, valueModel.weights)
  return { scores, xs, probabilities }
}

export function valueDemo(lead = 0) {
  const { scores, xs, probabilities } = valueExample(lead)
  const average = scores.reduce((a, b) => a + b) / 4
  const steps = [
    'A fixed 1 lets the network learn a starting value.',
    '4 players ÷ 5',
    '4 later rounds ÷ 10',
    '(' + scores[0] + ' − ' + average + ') ÷ 12',
    '(' + scores[0] + ' − 60) ÷ 12',
    scores.slice(1).filter((s) => s > scores[0]).length + ' opponents above your score ÷ 3',
    '4 hits in 8 earlier rounds → (4 + 2) ÷ (8 + 4)',
    'Two overbids cancel two underbids → 0 ÷ (8 + 6)',
    'Neutral evidence in this example → 0.5',
    'Used spades on 3 of 6 opportunities → (3 + 3) ÷ (6 + 6)',
    'Overtook once in 6 replies → (1 + 1) ÷ (6 + 6)',
    '8 earlier rounds ÷ 10',
  ]
  return `<div class="value-demo lab">
  <div class="lab-tabs">${[-10, 0, 10].map((d) => `<button data-gap="${d}" aria-pressed="${lead === d}">${d === 0 ? 'Level' : d < 0 ? '10 behind' : '10 ahead'}</button>`).join('')}</div>
  <p>Four rounds left · Only your score changes</p>
  <div aria-live="polite">${players.map((name, i) => `<div class="value-row"><span>${name} · ${scores[i]}</span><span><i style="width:${pct(probabilities[i])}"></i></span><b>${pct(probabilities[i])}</b></div>`).join('')}</div>
  <p>These estimates come from the experimental network. All seats have the same example history. Rounded percentages may differ from 100% by a tenth.</p>
  <details><summary>Inspect all 12 inputs for your seat</summary>
  <p>The model gets the same 12 measurements for each seat. It sees the projected score after this round and uses earlier public history. No future cards, opponent identities or CPU settings enter the network.</p>
  <ol>${names.map((name, i) => `<li><b>${name}</b><br>${steps[i]}<br><code>x[${i}] = ${xs[0][i]}</code></li>`).join('')}</ol>
  <p>For a score gap, divide by 6 × √rounds left, then limit the result to −4 through 4. Here 6 × √4 = 12. A ten-point lead generally matters more near the end, when opponents have fewer chances to catch up.</p>
  <p>We add a few imagined observations to keep small samples from dominating. For example, a player who has hit one call in one round starts at (1 + 2) ÷ (1 + 4) = 60% for input 7. Input 9 uses the style calculation in Compare. With zero evidence, 0.05 + 0.9 ÷ (1 + exp(0)) = 0.5.</p>
  </details></div>`
}

export function valueLesson() {
  return `<h3>What is a lead worth?</h3>
  <p>The card network ranks individual plays. This experimental network estimates who will win the whole game after this round. Try changing your lead over West.</p>
  ${valueDemo()}
  <h4>Where it fits</h4>
  <div class="flow"><b>Sample hands</b><b>Play this round</b><b>Score it</b><b>Predict the winner</b></div>
  <p>One decision can produce many different scoreboards. The coach can ask the network about each scoreboard, then average the answers using the same deal weights as the simulation.</p>
  <details><summary>Follow one decision through the search</summary>
  <ol><li>You could lead 8♠ or 2♣. Fill unseen hands and the pile of unused cards in a way that fits what you saw. Someone who failed to follow hearts cannot have a heart left.</li>
  <li>Try both leads on that same deal. Simulate legal replies until the round ends. Add each player’s tricks and 10 points for an exact call.</li>
  <li>Suppose 8♠ leads to 60, 60, 55, 50 with the example histories above. With four rounds left, this network gives you ${pct(valueExample(0).probabilities[0])}. Record that number for 8♠. Do the same for 2♣ with its own resulting scores.</li>
  <li>Repeat across possible deals. Give more weight to those that better explain public bids and plays. For example, chances of 40% and 20% with weights 3 and 1 average to (3 × 40% + 1 × 20%) ÷ 4 = 35%.</li></ol>
  <p>The live coach plays out later rounds on sampled deals. In this experiment the network estimates those later rounds in one calculation. Both methods still need many possible deals for this round.</p></details>
  <details><summary>Why giving up a trick can help</summary><p>If West needs one more trick to hit a bid, beating West might deny an 11-point finish. Giving that trick to a distant rival could help you even if you gain no points. The network sees the resulting standings. The card search must still discover which plays produce them.</p></details>
  <details><summary>How 12 inputs become a table of chances</summary>
  <p>Each player goes through the same 16 neurons. This keeps the model from favoring a particular seat number. Each neuron multiplies the inputs by learned weights, adds the products and applies tanh, a curve that limits the result to −1 through 1.</p>
  <div class="equation">h = tanh(Wx)<br>seat score z = v · h<br>P(i wins) = exp(zᵢ) ÷ Σ exp(zⱼ)</div>
  <p>The last step is called softmax. It turns the scores into positive shares that sum to one. For example, if the four exponentials are 4, 3, 2 and 1, the first player gets 4 ÷ 10 = 40%.</p>
  <p>12 × 16 input weights plus 16 output weights give 208 learned numbers. Input 1 is constant. Adding an identical extra output bias to all seats would cancel in softmax.</p></details>
  <details><summary>How it learns and where it can fail</summary>
  <p>We played 12,000 games with three to six seats and stored 132,000 scoreboards. The training answer was the final winner after playoffs. We minimized log loss, so a wrong prediction made with strong confidence mattered more.</p>
  <p>For each seat, the update starts with predicted probability minus 1 if it won, or minus 0 otherwise. If the winner had a 30% forecast, that difference is −0.70. Backpropagation carries these differences through the weights. Adam adjusts their step sizes over six passes in batches of 128.</p>
  <p>The model saw simulated players. It can mistake a lucky streak for skill. The experiment skips the network when no ordinary rounds remain and splits tied win credit evenly. The real game plays off ties. We keep this model out of live recommendations while testing.</p></details>`
}

export function cpuLesson() {
  return `<h3>How each CPU makes a move</h3>
  <p>All seven options follow suit and use only their own hand and public information. Select a profile to see how it bids and plays.</p>
  ${[
    [
      'Easy',
      'Formula with occasional random moves',
      'Starts with Medium’s bid and adds −1, 0 or 1 with equal chances. Values stop at zero and the hand size. With several legal cards, it picks uniformly at random 35% of the time and follows Medium 65%. A random pick can still match Medium.',
    ],
    [
      'Medium',
      'Rules of thumb',
      'Estimates wins from high ranks, spades and empty suits. It scores legal cards using its target, the current winner, remaining higher cards and observed voids. A small random addition below 0.7 can change close scores. No network or simulated deals are needed.',
    ],
    [
      'Hard',
      'Monte Carlo search',
      'Tries every legal call or card on shared possible deals. It uses learned and formula strategies inside those simulations, plus a solver when the ending is small and known. It ranks game win first, then round points and exact calls. A forced move needs no search.',
    ],
    [
      'Cautious',
      'Lower bid',
      'Subtracts one from Medium’s bid, stopping at zero. Then plays using Medium’s card rules with the lower target.',
    ],
    [
      'Bold',
      'Higher bid',
      'Adds one to Medium’s bid, capped at the number of cards. Then plays using Medium’s card rules with the higher target.',
    ],
    [
      'Random',
      'Equal chances',
      'Each legal bid is equally likely, including zero. Each legal card is equally likely. With three legal cards, each has a one-in-three chance.',
    ],
    [
      'Mystery',
      'A hidden style',
      'Chooses one of the other six profiles with equal probability at the start of the game and sticks with that strategy until the game ends.',
    ],
  ]
    .map(([name, kind, body]) => `<details><summary>${name} · ${kind}</summary><p>${body}</p></details>`)
    .join('')}
  <h4>What changes after a call?</h4>
  <p>Suppose Medium calls two. With one win, it seeks another. With two, it tries to lose. With three, the bonus is gone and it seeks extra points. Needing every remaining trick makes winning urgent.</p>
  <details><summary>Hard’s search budget</summary><p>Count the cards originally dealt to each seat in this round. Hard runs 384 trials per choice above 16 cards, 1,024 for 9–16 and 2,048 for 1–8. A solved final trick can stop after one evaluation. Hidden-hand follow-up search can use up to 512 extra practice trials. See Simulation for the formulas and Endgames for search limits.</p></details>
  <p>The live analysis panel has its own larger budget. It ignores the CPU labels and uses what players have revealed through play. Its recommendation can differ from Hard’s move.</p>`
}

export function metricExample(p = 0.7) {
  const brier = 0.6 * (1 - p) ** 2 + 0.4 * p ** 2
  const loss = -0.6 * Math.log(p) - 0.4 * Math.log(1 - p)
  return `<section class="lab metric-demo">
  <p>Imagine 100 similar games. You won 60. Try predicting the same chance before each game.</p>
  <div class="lab-tabs">${[0.5, 0.6, 0.7, 0.99].map((v) => `<button data-prob="${v}" aria-pressed="${v === p}">${Math.round(v * 100)}%</button>`).join('')}</div>
  <div class="lesson-example" aria-live="polite"><b>Gap<br>${Math.round(Math.abs(0.6 - p) * 100)} pp</b><b>Brier<br>${brier.toFixed(3)}</b><b>Log loss<br>${loss.toFixed(3)}</b></div>
  <p>${p === 0.6 ? 'The estimate matches the observed rate. Some games are still lost, so Brier and log loss remain above zero.' : p === 0.99 ? 'The 40 losses were each given just a 1% chance. Log loss penalizes that confidence heavily.' : p < 0.6 ? 'You won more often than predicted. The estimate was too low.' : 'You won less often than predicted. The estimate was too high.'}</p>
  </section>`
}

export function metricsLesson() {
  return `<h3>Can I trust a 70% prediction?</h3>
  <p>One loss tells you very little. Across many similar forecasts, about seven out of ten should win. Here are three checks. Lower is better for all three.</p>
  ${metricExample()}
  <details><summary>Calibration error · Do the percentages match reality?</summary>
  <p>If we predict 70% and see 60 wins in 100 games, the gap is 10 percentage points (pp). We group forecasts into ten ranges, compare the average prediction to the observed win rate in each range, and average the absolute gaps by group size. When tables differ in size, each game has the same total weight, shared evenly among its players.</p>
  <div class="equation">80% of cases miss by 5 pp<br>20% miss by 10 pp<br>ECE = 0.8 × 5 + 0.2 × 10 = 6 pp</div>
  <p>ECE means expected calibration error. Its value depends on the groups and sample size. A system that always says 25% at an evenly matched four-player table can be well calibrated while missing who has a strong hand.</p></details>
  <details><summary>Brier score · How far off were individual forecasts?</summary>
  <p>Write a win as 1 and a loss as 0. Subtract the result from the forecast, square the gap and average. Squaring makes large errors more costly.</p>
  <div class="equation">Predict 70%<br>Win → (0.7 − 1)² = 0.09<br>Loss → (0.7 − 0)² = 0.49<br>60 wins, 40 losses → 0.250</div>
  <p>The example scores one player. For a whole table we add the squared errors of every seat before averaging across games. Those scores use a different scale. Compare like with like.</p></details>
  <details><summary>Log loss · How surprised was the model?</summary>
  <p>Take the negative natural logarithm of the probability assigned to what happened. A player given 70% loses, so the observed result had probability 30%. The loss is −ln(0.30) ≈ 1.204. If the forecast was 99%, losing costs −ln(0.01) ≈ 4.605.</p>
  <p>For the whole table we use the chance assigned to the actual winner. We average across games and use a floor of 0.000001 to avoid taking the logarithm of zero.</p></details>
  <p>Better forecasts and stronger play are separate tests. The Model history tab shows both.</p>`
}

const generations = [
  [1, 0, 0.1175, 0.0295, 1.06],
  [2, 1, 0.0801, 0.0271, 0.57],
  [3, 2, 0.014, 0.0259, 0.24],
  [4, 2, -0.0061, 0.0259, -0.04],
  [5, 2, -0.0018, 0.0257, 0.1],
  [6, 2, 0.0699, 0.0284, 0.64],
  [7, 6, -0.043, 0.0261, -0.34],
  [8, 6, -0.021, 0.0246, -0.32],
  [9, 6, 0.0291, 0.0247, 0.08],
  [10, 6, 0.0054, 0.0268, 0.05],
  [11, 6, 0.0024, 0.0254, -0.04],
  [12, 6, -0.0076, 0.0263, -0.16],
]
const signed = (x, n) => (x > 0 ? '+' : '') + x.toFixed(n)
export function historyLesson() {
  return `<h3>What changed in the game?</h3>
  <p><b>Live today</b> · Second learned bidder and Generation 6 card play. These dates track releases in the game code. The experiments below run separately.</p>
  <div class="release-line">
    <h4>Dec 23, 2026 · First learned bidder</h4>
    <p>Replaced a hand-strength estimate for some simulated calls with a network that learns from round scores. The original formula remains in use for Medium.</p>
    <h4>Dec 23 · Bidder update</h4>
    <p>Added information about empty suits, long suits and runs of high cards. Four-player exact calls rose from 61.33% to 61.98% across 25,000 paired deals. In 20,000 paired games, wins rose from 44.36% to 45.945%.</p>
    <h4>Dec 23 · First card network</h4>
    <p>Learned from 600,000 pairs of plays. Each pair tried two cards on the same deal. The model rewarded your points and subtracted 35% of the opponents’ average points, then divided by 10 for training.</p>
    <h4>Dec 24 · Generation 6 released</h4>
    <p>Six training steps added 3.6 million comparisons. Against the original network, wins rose from 24.66% to 30.88% in one test and from 24.44% to 30.89% in a repeat.</p>
  </div>
  <details><summary>How we measured the 6.22-point gain</summary>
  <p>Replay 10,000 four-player games twice, with the same deals, same bidder and same three rivals. Only the first player’s card network changes. Count winners after playoffs.</p>
  <div class="equation">(3,088 − 2,466) ÷ 10,000<br>= 0.0622 = +6.22 percentage points<br>Approximate 95% margin ±0.94 pp</div>
  <p>A second seed gave +6.45 ± 0.95 pp. Comparing the same deals reduces noise from luck. The result applies to these simulated opponents. It cannot tell us which individual weight caused the gain.</p></details>
  <details><summary>See all 12 self-play generations</summary>
  <p>Each row compares 40,000 paired rounds against the strongest model selected so far. Relative points means your score minus the opponents’ average. Exact measures the change in hitting a call, in percentage points.</p>
  <table><thead><tr><th>Gen / rival</th><th>Relative points</th><th>Exact</th></tr></thead><tbody>
  ${generations.map(([g, base, d, m, hit]) => `<tr><td>${g} / ${base}${[1, 2, 6].includes(g) ? ' ✓' : ''}</td><td>${signed(d, 4)} ± ${m.toFixed(4)}</td><td>${signed(hit, 2)}</td></tr>`).join('')}</tbody></table>
  <p>✓ advanced in testing. Generations 1 and 2 were intermediate choices. Generation 6 shipped. A gain had to exceed the uncertainty margin, keep personal points from falling and avoid a clear loss at any table size. The comparisons use different rivals, so adding rows would be misleading.</p>
  <p>For each pair, subtract the old result from the new one. The margin is approximately 1.96 times the standard deviation of those differences divided by the square root of the pair count.</p></details>
  <h4>Under evaluation · no release yet</h4>
  <details><summary>New bidder and Hard CPU</summary><p>The updated bidder hit about six more exact calls per thousand rounds at four-player tables. The change in game wins remains uncertain. Hard uses the bidder inside its simulations, so it needs a separate full-game comparison.</p></details>
  <details><summary>Hidden cards and probability checks</summary>
  <p>When calls look unusual, the new estimator puts less trust in guesses about why people played a card. On 1,200 unseen positions, card-location Brier fell from 0.4980 to 0.4896. A less cautious replay model reached 0.4885 but relied on fewer heavily weighted deals.</p>
  <p>In 1,024 separate games at 768 trials per choice, adjusting win shares with public play history lowered calibration error from 1.48 to 0.96 pp. Whole-table Brier fell from 0.4539 to 0.4487. The uncertainty margin of ±0.0076 on the difference includes no improvement.</p></details>
  <details><summary>Whole-game value network and combined test</summary>
  <p>On 1,600 games with 96 trials per decision, the value network lowered whole-table Brier from 0.5133 to 0.5066. It helped at mixed tables and was essentially level at all-Medium tables. The combined forecast scored 0.5079. It averaged the network with adjusted simulations using the new bidder and adaptive card estimates.</p>
  <p>To get the relative error reduction, divide the drop by the original error. Here (0.51328 − 0.50663) ÷ 0.51328 ≈ 1.30%. This measures forecast quality. To check whether the model makes better decisions, we also played entire games.</p>
  <p>We replayed 100 games against three Medium players at 24 trials per choice. Each row uses the same deal seeds. The ± number is an approximate 95% margin on the change in win rate.</p>
  <h4>Did it hold up on fresh games?</h4>
  <p>We tested 2,400 new games with 384 trials per choice. Lower Brier means better forecasts. Each table type contributed 1,200 games.</p>
  <table><thead><tr><th>Table</th><th>Simulation</th><th>Value</th></tr></thead><tbody>
  <tr><td>Mixed styles</td><td>0.4913</td><td>0.4816</td></tr>
  <tr><td>All Medium</td><td>0.5670</td><td>0.5745</td></tr>
  <tr><td>Overall</td><td>0.5292</td><td>0.5281</td></tr></tbody></table>
  <p>Value helped at mixed tables and hurt at all-Medium tables. The overall drop of 0.0011 was smaller than the ±0.0046 margin. Calibration error rose from 0.81 to 1.60 pp. A model can rank moves well and still give unreliable percentages.</p>
  <h4>Which version actually won more games?</h4>
  <table><thead><tr><th>Search</th><th>Wins / 100</th><th>Change</th></tr></thead><tbody>
  <tr><td>Simulation</td><td>49</td><td>—</td></tr>
  <tr><td>Combined</td><td>54</td><td>+5 ± 10.9 pp</td></tr>
  <tr><td>Value only</td><td>70</td><td>+21 ± 10.9 pp</td></tr>
  </tbody></table>
  <p>When we changed only how the search values the scoreboard, 28 losses became wins and 7 wins became losses. That gives (28 − 7) ÷ 100 = 21 percentage points. This was a follow-up using the same games. With only 24 trials, noisy forecasts may hurt the baseline. We are checking larger searches before using it live.</p>
  <p>These are simulated games. Different test groups and budgets make scores across studies hard to compare. See Forecast accuracy for the math.</p></details>`
}
