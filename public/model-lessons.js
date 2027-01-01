import { tolerances } from './cpu-bidding.js'
import { cpuStats } from './cpu-stats.js'
import second from './value-v2.js'
import blind from './value-v2-blind.js'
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
  const updated = predict(xs, second.weights)
  const noHistory = predict(
    xs.map((x) => x.slice().fill(0, 6, 11)),
    blind.weights,
  )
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
  <p>The bars use the first version. All seats have identical histories. For your seat, changing the training data gives these estimates.</p>
  <div class="lesson-example" aria-live="polite"><b>First version<br>${pct(probabilities[0])}</b><b>Live version<br>${pct(updated[0])}</b><b>Scores only<br>${pct(noHistory[0])}</b></div>
  <p>The live version trained on a wider mix of tables. The scores-only version also knows the table size and rounds remaining. It ignores playing habits.</p>
  <details><summary>Inspect all 12 inputs for your seat</summary>
  <p>Both versions use the same 12 measurements for each seat. In the scores-only comparison, inputs 7–11 (x[6] through x[10]) are all set to zero during training and prediction. It sees the projected score after this round and uses earlier public history. No future cards, opponent identities or CPU settings enter the network.</p>
  <ol>${names.map((name, i) => `<li><b>${name}</b><br>${steps[i]}<br><code>x[${i}] = ${xs[0][i]}</code></li>`).join('')}</ol>
  <p>For a score gap, divide by 6 × √rounds left, then limit the result to −4 through 4. Here 6 × √4 = 12. A ten-point lead generally matters more near the end, when opponents have fewer chances to catch up.</p>
  <p>We add a few imagined observations to keep small samples from dominating. For example, a player who has hit one call in one round starts at (1 + 2) ÷ (1 + 4) = 60% for input 7. Input 9 uses the style calculation in Details. With zero evidence, 0.05 + 0.9 ÷ (1 + exp(0)) = 0.5.</p>
  </details></div>`
}

export function valueLesson() {
  return `<h3>What is a lead worth?</h3>
  <p>The card network ranks individual plays. The winner forecast is a second network. It estimates who will win the whole game after this round. Try changing your lead over West.</p>
  ${valueDemo()}
  <details><summary>One hand · 100,000 trials per bid</summary>
  <p>You hold A♥, 10♠, 8♠ and 5♠. You lead on points, 89 to 64, 78 and 60. Three rounds will follow. Which bid gives you the best chance of winning the game?</p>
  <ol><li>Deal the other hands and unused cards in one possible way. Simulate the other bids. Try your five bids against the same deal. Resolve the opening lead for each bid, play out the round and score it.</li>
  <li><b>Simulation</b> adds points from simulated later rounds. Record a win as 1, a loss as 0 and a tied lead as a fraction.</li>
  <li><b>Winner forecast</b> takes each resulting scoreboard, the number of rounds left and public history. Its trained weights stay fixed. Record its estimated win chance instead of that single future result.</li>
  <li>Average each column separately over 100,000 scenarios. The final column combines the two percentages for each bid. This is an offline experiment.</li></ol>
  <table><thead><tr><th>Bid</th><th>Sim.</th><th>Forecast</th><th>Blend</th></tr></thead><tbody>
  <tr><td>0</td><td>73.58%</td><td>84.02%</td><td>81.31%</td></tr>
  <tr><td>1</td><td>77.09%</td><td>86.35%</td><td>83.95%</td></tr>
  <tr><td>2</td><td>83.82%</td><td>90.35%</td><td>88.66%</td></tr>
  <tr><td><b>3</b></td><td><b>84.92%</b></td><td><b>90.87%</b></td><td><b>89.32%</b></td></tr>
  <tr><td>4</td><td>80.13%</td><td>87.96%</td><td>85.93%</td></tr>
  </tbody></table>
  <p>Both favor calling 3. You hit that call 56.13% of the time. Your chance of winning the game is higher because you already lead by 11 points. This hand shows how the estimates differ. It cannot establish which is more accurate.</p></details>
  <details><summary>Why mix two estimates?</summary>
  <p>Simulation samples one future per scenario. The winner forecast learned from many finished games, so it can average away some luck. It can also misread a table that differs from training. Mixing helps when the two methods make different errors. They share the same simulated round, so both can be wrong together.</p>
  <p>In the 4,800-game study the winner forecast had the smallest squared error. The blend had the smallest calibration gap. At 100,000 trials there is less sampling noise, so the best weight could change. We keep the original weight fixed to test that question fairly.</p></details>
  <h4>Where it fits</h4>
  <div class="flow"><b>Sample hands</b><b>Play this round</b><b>Score it</b><b>Predict the winner</b></div>
  <p>One decision can produce many different scoreboards. Live analysis can ask the network about each scoreboard, then average the answers using the same deal weights as the simulation.</p>
  <details><summary>Follow one decision through the search</summary>
  <ol><li>You could lead 8♠ or 2♣. Fill unseen hands and the pile of unused cards in a way that fits what you saw. Someone who failed to follow hearts cannot have a heart left.</li>
  <li>Try both leads on that same deal. Simulate legal replies until the round ends. Add each player’s tricks and 10 points for an exact call.</li>
  <li>Suppose 8♠ leads to 60, 60, 55, 50 with the example histories above. With four rounds left, this network gives you ${pct(valueExample(0).probabilities[0])}. Record that number for 8♠. Do the same for 2♣ with its own resulting scores.</li>
  <li>Repeat across possible deals. Give more weight to those that better explain public bids and plays. For example, chances of 40% and 20% with weights 3 and 1 average to (3 × 40% + 1 × 20%) ÷ 4 = 35%.</li></ol>
  <p>Live analysis combines two estimates in eligible Personal games. Simulation plays out later rounds. The winner forecast works directly from each projected scoreboard. Both methods still need many possible deals for this round.</p></details>
  <details><summary>Why giving up a trick can help</summary><p>If West needs one more trick to hit a bid, beating West might deny an 11-point finish. Giving that trick to a distant rival could help you even if you gain no points. The network sees the resulting standings. The card search must still discover which plays produce them.</p></details>
  <details><summary>How 12 inputs become a table of chances</summary>
  <p>Each player goes through the same 16 neurons. This keeps the model from favoring a particular seat number. Each neuron multiplies the inputs by learned weights, adds the products and applies tanh, a curve that limits the result to −1 through 1.</p>
  <div class="equation">h = tanh(Wx)<br>seat score z = v · h<br>P(i wins) = exp(zᵢ) ÷ Σ exp(zⱼ)</div>
  <p>The last step is called softmax. It turns the scores into positive shares that sum to one. For example, if the four exponentials are 4, 3, 2 and 1, the first player gets 4 ÷ 10 = 40%.</p>
  <p>12 × 16 input weights plus 16 output weights give 208 learned numbers. Input 1 is constant. Adding an identical extra output bias to all seats would cancel in softmax.</p></details>
  <details><summary>How it learns and where it can fail</summary>
  <p>We played 12,000 games with three to six seats and stored 132,000 scoreboards. The training answer was the final winner after playoffs. We minimized log loss, so a wrong prediction made with strong confidence mattered more.</p>
  <p>For each seat, the update starts with predicted probability minus 1 if it won, or minus 0 otherwise. If the winner had a 30% forecast, that difference is −0.70. Backpropagation carries these differences through the weights. Adam adjusts their step sizes over six passes in batches of 128.</p>
  <p>The model saw simulated players. It can mistake a lucky streak for skill. The experiment skips the network when no ordinary rounds remain and splits tied win credit evenly. The real game plays off ties. Live analysis uses it for part of the displayed odds. It does not choose the recommended move.</p></details>`
}

export function valueResearch() {
  return `<h3>What we tried along the way</h3>
  <p>These studies shaped the live models or were left out of them. You do not need them to read the odds.</p>
  <details><summary>What changed in Generation 2?</summary>
  <p>Imagine someone hits four calls in a row. They might be stronger than their opponents, or simply have received favorable cards. V1 trained on 12,000 games where each player independently drew a strategy. In V2, half of 40,000 games deliberately gave everyone the same strategy.</p>
  <p>Both V2 models saw the same 440,000 scoreboards. We hid the five behavior inputs in one version to measure how much public history helps. The player labels stay hidden from both models. The network still has 16 hidden neurons.</p></details>
  <details><summary>How can live analysis pick a move and report different odds?</summary>
  <p>Suppose the value model prefers 8♠ (60%) to 2♣ (55%). The simulations give 8♠ a 50% chance. In our experiment, the model chooses 8♠ first. A separate calculation sets the number shown for that card.</p>
  <div class="equation">50% + 0.7405 × (60% − 50%) ≈ 57.4%</div>
  <p>We picked the weight that minimized squared forecast errors in 2,400 games. We then locked it before testing on fresh games. Changing that weight cannot change the chosen card. This is a research example. Live analysis ranks moves by simulation and uses a dynamic weight for eligible Personal forecasts.</p></details>
  <details><summary>How do we tell skill from a lucky streak?</summary>
  <p>One experiment compares tables of all Medium players with tables where each seat draws a strategy. It looks up similar past situations using the number of players, completed rounds, the spread in bidding styles and how often calls succeeded.</p>
  <p>For example, with four players, five rounds played, a 0.42 difference between the highest and lowest learned-style estimates and 60% successful calls, the lookup key is [4, 2, 2, 2]. Divide rounds by two and cap at four, multiply spread by five and hit rate by four, rounding each down.</p>
  <p>If 30 out of 40 matches came from mixed training tables, we estimate (30 + 10) ÷ (40 + 20) ≈ 67%. The extra ten examples of each type keep sparse evidence near 50%. This test gives two-thirds weight to V2 and one-third to scores only. It cannot identify a real person’s skill.</p></details>
  <details><summary>How does a scoreboard teach card play?</summary>
  <p>Freeze the card strategy for one training generation. On the same deal, finish the round twice, once with the preferred card and once with an alternative. The scores-only network estimates the acting player’s game chances after each finish.</p>
  <p>Suppose the difference is 8 percentage points. The first training method teaches that difference directly. The second asks what happens if everyone started the round tied. If the same cards then differ by 6 points of probability, only the extra 2 are added to the original card preference. That way, the update focuses on how the standings change a decision.</p>
  <p>The card model keeps its original 32 inputs and learns weights for 20 extra inputs about calls and scores. See the network lesson’s offline experiments for all 52. We test each generation against the live card policy on separate deals.</p></details>`
}

export function liveLesson() {
  return `<h3>Which models are live?</h3>
  <table class="live-table"><thead><tr><th>Part</th><th>Live now</th><th>Also tested</th></tr></thead><tbody>
  <tr><td><b>Calls</b><small>Bid network</small></td><td>Second version</td><td>A longer-trained bidder. No clear gain in wins.</td></tr>
  <tr><td><b>Card play</b><small>Card network</small></td><td>Generation 6</td><td>Generations 7–12 and 45 specialist models. No proven improvement in advice.</td></tr>
  <tr><td><b>Game win</b><small>Scoreboard network</small></td><td>V2</td><td>V3. Within the margin of V2.</td></tr>
  <tr><td><b>Final odds</b><small>Mix of simulation and V2</small></td><td>Dynamic weight</td><td>A fixed weight. Slightly larger errors.</td></tr>
  <tr><td><b>Small endings</b><small>Exact search</small></td><td>Solver</td><td>–</td></tr>
  </tbody></table>
  <p>A new model only replaces a live one after it does better on fresh games. The other pages in this archive show the tests.</p>`
}

const sizes = [3, 4, 6, 8]
const share = (p) => (p === undefined ? '…' : p < 0.005 ? '<1%' : Math.round(p * 100) + '%')
const statRows = (table, types) => types
  .map((type) => `<tr><td><b>${type}</b></td>${sizes.map((n) => `<td>${share(cpuStats[table][type]?.[n])}</td>`).join('')}</tr>`)
  .join('')

// Measured results for each CPU type. A run that has not finished shows as "…".
export function cpuResults() {
  const types = ['God', 'Greedy', 'Hard', 'Bold', 'Cautious', 'Medium', 'Easy', 'Random'].filter((type) => cpuStats.medium[type])
  const head = `<thead><tr><th>Players</th>${sizes.map((n) => `<th>${n}</th>`).join('')}</tr></thead>`
  const even = `<tr><td>Equal share</td>${sizes.map((n) => `<td>${share(1 / n)}</td>`).join('')}</tr>`
  const styles = types.filter((type) => cpuStats.style[type]?.[4])
  const missing = (table, names) => names.filter((type) => sizes.some((n) => !cpuStats[table][type]?.[n]))
    .join(', ').replace(/, ([^,]*)$/, ' and $1')
  const strength = missing('medium', ['God', 'Greedy', 'Hard', 'Bold', 'Cautious'])
  const live = missing('live', ['Hard', 'Bold', 'Cautious'])
  return `<h3>How strong is each CPU?</h3>
  <p>One CPU plays complete games against a table of Medium. An equal player would win an equal share.</p>
  <table class="cpu-table">${head}<tbody>${even}${statRows('medium', types)}</tbody></table>
  ${strength ? `<p>Results for ${strength} will be added later.</p>` : ''}
  <h4>Following live analysis</h4>
  <p>One player always takes live analysis’s top choice against a full table of one type.</p>
  <table class="cpu-table">${head}<tbody>${even}${statRows('live', types.filter((type) => cpuStats.live[type]))}</tbody></table>
  ${live ? `<p>Live analysis results against ${live} will be added later.</p>` : ''}
  ${styles.length ? `<h4>How each type bids</h4>
  <p>Averages per round with four players, at a table of Medium.</p>
  <table class="cpu-table"><thead><tr><th>Type</th><th>Bid</th><th>Won</th><th>Exact</th><th>Points</th></tr></thead><tbody>${styles.map((type) => {
    const s = cpuStats.style[type][4]
    return `<tr><td><b>${type}</b></td><td>${s.bid.toFixed(2)}</td><td>${s.won.toFixed(2)}</td><td>${share(s.exact)}</td><td>${s.points.toFixed(1)}</td></tr>`
  }).join('')}</tbody></table>` : ''}
  <details><summary>How these were measured</summary><p>Medium, Easy and Random each played 12,000 games per table size against Medium, on the same deals, so those results are within about 1 point. Hard, Bold and Cautious each played 4,000 games per table size against Medium, so theirs are within about 1.5 points. God and Greedy think much longer, so they each played 300 games with 3 players, 500 with 4, and 1,000 with 6 and with 8. Theirs are within about 3 to 4 points, and their bids were not recorded. Live analysis played 453 games per table size against each type shown, within about 5 points. It used 4,000 simulations per choice, which may slightly understate it with 3 or 4 players.</p></details>`
}

export function cpuLesson() {
  return `<h3>How each CPU makes a move</h3>
  <p>All nine options follow suit and use only their own hand and public information. Select a profile to see how it bids and plays.</p>
  ${[
    [
      'Easy',
      'Formula with occasional random moves',
      'Starts with the original hand-strength formula and adds −1, 0 or 1 with equal chances. Values stop at zero and the hand size. With several legal cards, it picks uniformly at random 35% of the time and follows Medium’s card policy 65%. A random pick can still match Medium.',
    ],
    [
      'Medium',
      'Calibrated bidding',
      'A small network estimates exact-call probability and expected tricks for bids within three of the original formula. Medium chooses the highest estimated round score. It scores legal cards using its target, the current winner, remaining higher cards and observed voids. A small random addition below 0.7 can change close card scores.',
    ],
    [
      'Hard',
      'Medium’s bids, searched cards',
      'Bids exactly like Medium. For cards, it tries every legal choice on shared possible deals, averaging 128 simulations per choice. It uses learned and formula strategies inside those simulations, plus a solver when the ending is small and known. It ranks game win first, then round points and exact calls. A forced move needs no search.',
    ],
    [
      'Cautious',
      'Lower bids, stronger cards',
      'Uses Medium’s bid estimates, then chooses the lowest bid that gives up no more than a set part of the best exact-call chance. That costs it some exact calls. It makes up for them with better card play, using the same search as Hard with 32 simulations per choice.',
    ],
    [
      'Bold',
      'Higher bids, stronger cards',
      'Uses Medium’s bid estimates, then chooses the highest bid that gives up no more than a set part of the best exact-call chance. That costs it some exact calls. It makes up for them with better card play, using the same search as Hard with 32 simulations per choice.',
    ],
    [
      'Random',
      'Equal chances',
      'Each legal bid is equally likely, including zero. Each legal card is equally likely. With three legal cards, each has a one-in-three chance.',
    ],
    [
      'Mystery',
      'A hidden style',
      'Chooses Easy, Medium, Hard, Cautious, Bold or Random with equal probability at game start. It keeps that identity hidden until the game ends, when review reveals it. Mystery never chooses the slower God or Greedy modes.',
    ],
    [
      'God',
      '⚠ Deep live analysis',
      'Uses the live panel’s recommendation algorithm, personal information, 1,024 practice trials when needed, and up to 5,000 simulations per choice, stopping after 30 seconds. It never drops a choice early. More simulations reduce sampling noise but do not make its opponent model or decisions mathematically perfect.',
    ],
    [
      'Greedy',
      '⚠ Deep search for points',
      'Runs the same deep search as God but picks the move with the most expected points this round, even when another move gives a better chance of winning the game. It has the same 30-second limit.',
    ],
  ]
    .map(([name, kind, body]) => `<details><summary>${name} · ${kind}</summary><p>${body}</p></details>`)
    .join('')}
  <h4>What changes after a call?</h4>
  <p>Suppose Medium calls two. With one win, it seeks another. With two, it tries to lose. With three, the bonus is gone and it seeks extra points. Needing every remaining trick makes winning urgent.</p>
  <details><summary>How far Bold and Cautious stretch</summary><p>If the best bid has a 60% chance of being exact and the limit is 10 points, any bid with at least a 50% chance is allowed. Bold takes the highest of them and Cautious the lowest.</p>
  <table class="cpu-table"><thead><tr><th>Players</th>${sizes.map((n) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${Object.entries(tolerances).map(([type, by]) =>
    `<tr><td><b>${type}</b></td>${sizes.map((n) => `<td>${Math.round(by[n] * 100)} pts</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p>Other table sizes use the nearest smaller size shown.</p></details>
  <details><summary>The card search</summary><p>Hard averages 128 simulations per legal card, Bold and Cautious 32. Along the way the search drops the weaker half of the choices several times and gives their trials to the rest. Choices still in the running are always compared on the same simulated deals. A solved final trick can stop after one evaluation. Hidden-hand follow-up search adds up to as many practice trials. A three-second limit can stop it sooner. See Simulation for the formulas and Endgames for search limits.</p></details>
  <p>The live analysis panel has its own larger budget. It ignores the CPU labels and uses what players have revealed through play. Its recommendation can differ from Hard’s move.</p>
  ${cpuResults()}`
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
  <p>Better forecasts and stronger play are separate tests. Research studies shows both.</p>`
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
function observationLesson() {
  function inputs(labels, values) {
    return '<ul>' + labels.map((label, i) =>
      `<li>${label} · <code>x[${i}] = ${Number(values[i].toFixed(5))}</code></li>`
    ).join('') + '</ul>'
  }
  const { xs } = valueExample()
  const bidder = inputs([
    'Constant', 'Players ÷ 5', 'Hand size ÷ 10', 'Fraction of deck dealt', 'Hand size ÷ players ÷ 5',
    'Spades ÷ 4', 'Spade strength ÷ 3', 'Spades Q or higher ÷ 2', 'Side-suit ranks above 10, excess ÷ 10',
    'Side cards 2–5 ÷ 5', 'Side aces', 'Side kings', 'Side A–K pairs', 'Side suits with 0 or 1 card',
    'Longest side suit ÷ 5', 'Side kings with company', 'Has A♠', 'Has K♠', 'One card',
    'Empty side suits', 'Single-card side suits', 'Smaller of spades and short side suits',
    'Cards in runs from aces ÷ 2', 'Cards in long side suits led by an ace', 'Side strength ÷ 4',
    'Short side suits (up to two cards) with Q or higher', 'No spades', 'Two cards', 'Whole deck dealt',
    'Spade fraction', 'Bid ÷ 5', 'Difference from Medium bid ÷ 3', 'Absolute difference ÷ 3',
    'Bid zero', 'Bid one',
  ], [1,.8,.2,8/52,.1,0,0,0,0,0,0,0,0,3,.2,0,0,0,0,1,2,0,0,0,.25,0,1,1,0,0,0,0,0,1,0])
  const deal = inputs([
    'Constant', 'Players ÷ 10', 'Initial hand size ÷ 26', 'Fraction of hand left',
    'Log bid weight ÷ 4', 'Log play weight ÷ 4', 'Absolute Medium bid error',
    'Absolute learned bid error', 'Medium bid difference × past bid tendency',
    'Absolute learned error × learned similarity', 'Absolute Medium error × remaining similarity',
    'Remaining spades × observed trump tendency', 'Absolute gap between tricks needed and spades',
    'Absolute gap between tricks needed and cards Q or higher',
  ], [1,.4,2/26,1,-.12304646606429889,0,.375,.125,-.02205882352941177,.0356259013361101,
    .11065382000518835,.019230769230769232,.25,.25])
  const reply = inputs([
    'Constant', 'Players ÷ 10', 'Starting cards ÷ 26', 'Fraction of trick played', 'Rank ÷ 14',
    'Spade', 'Beats current high card', 'Follows suit', 'Tricks needed ÷ 5', 'At target', 'Above target',
    'Bid ÷ 5', 'Fraction of tricks completed', 'Similarity to learned bids', 'Tendency to bid high',
    'Overtakes at target', 'Uses trump when out of suit',
  ], [1,.4,2/26,.5,2/14,0,0,0,0,1,0,0,0,.9230183612603006,.35294117647058826,.3,.15384615384615385])
  const gaps = [0,5,10,0,0,0,0,0,0].map(x => Math.tanh(x/12))
  const board = inputs([...names, ...gaps.map((_, i) => 'Score gap to rival ranked ' + (i+1))], [...xs[0], ...gaps])
  return `<details><summary>Dec 28 · Five research questions and results</summary>
    <p><b>Research only.</b> A strong player might save a spade. A rival may spend it early. We test choosing a move separately from predicting somebody else’s move. All games here are simulated.</p>
    <details><summary>1 · Can we analyze 6♥ and 7♥ just once?</summary>
      <p>When you hold both, no other heart falls between them. We try the lower card as a stand-in. With 6♥ and 8♥ we can skip a 7♥ from a completed trick. A 7♥ still on the table can change who wins.</p>
      <p>Of 9,000 positions, 6,313 offered a choice. Grouping saved about 9% of the time in a test that analyzed cards separately. Only 15 recommendations switched to a different group. The live coach shares work between cards, so its speedup still needs testing.</p>
    </details>
    <details><summary>2 · Does each table size need its own bidder?</summary>
      <p>Try one network for everyone, a shared network with a different final layer per table size, and nine independent networks. Train on 450,000 deals, then test on 90,000 fresh deals with 2–10 players.</p>
      <p>Each predicts the chance of hitting a bid within three of Medium’s estimate. Compare the most likely exact bid with the live bidder, which aims for points. Measure both hits and points.</p>
      <p><b>90,000 test deals.</b> Live bids hit 70.14%. The shared model hit 69.98%, separate final layers 70.28% and independent bidders 69.30%. The small lead over live could be chance. Live bids earned the most points on average.</p>
      <details><summary>35 inputs · Bid zero with 9♣ and 7♥ at a four-player table</summary>
        <p>Side suits are all suits except spades. Strength adds (rank − 2) ÷ 12 for each card. Yes is 1, no is 0. Examples round to five decimal places.</p>${bidder}</details>
    </details>
    <details><summary>3 · Where could the unseen cards be?</summary>
      <p>Imagine a rival fails to follow hearts. Every deal we draw leaves them without hearts. Among legal deals, a network learns which ones better explain public actions. In training it looks for the true deal among 15 alternatives.</p>
      <p>On each new test hand it reweights 256 possible deals. If a rival holds A♣ in deals carrying 70% of the total weight, we predict a 70% chance they hold it. We score every unseen card, including cards left out of play.</p>
      <p><b>18,000 test games.</b> Card-location error rose from 0.53824 to 0.54036 on the Brier scale. Two-player tables showed a promising exception. Error fell from 0.26833 to 0.26514. We need a fresh two-player test to confirm it.</p>
      <details><summary>14 inputs · One possible deal after 10♥ leads</summary>
        <p>You hold 9♣ and 7♥. Calls in seat order are 0, 0, 0, 1. Imagine the other hands are 2♠ J♣, A♣ 4♣ and 3♦ after the lead. Rebuild their starting hands to compare bids. For the last eight inputs, add the rivals’ values and divide by twice the player count. Bid difference means actual minus estimated.</p>${deal}</details>
    </details>
    <details><summary>4 · What should I play? What will they play?</summary>
      <p><b>Choose.</b> Replay 1,200 pairs of games with 3–6 players. Compare Hard’s full search budget with using specialists at 3–8 cards left. Bidding stays with Hard. Hard won 885 games and the specialist version won 784. Each played its own copy of the same games, so both could win. We kept Hard unchanged.</p>
      <p><b>Predict.</b> Guess a rival’s next card using public context, then see whether their observed habits help. Their settings, hand and legal options stay hidden.</p>
      <p><b>Result across 18,000 replies.</b> Adding four habits raised prediction error slightly. Brier rose from 0.93655 to 0.93734. Lower is better. We kept the live system unchanged. These tests used simulated opponents.</p>
      <details><summary>Can one person have several habits?</summary>
        <p>Imagine someone often trumps when they need two more tricks and saves spades once they reach their bid. A single label would miss that pattern.</p>
        <p>What you see matters. Someone who discarded a club might have had no spades. We would want to estimate how often they had a choice, then see whether their earlier actions help predict the next similar situation. This idea still needs testing with human play.</p>
      </details>
      <details><summary>13 + 4 inputs · Could the next player discard 2♦?</summary>
        <p>10♥ leads and you play 7♥. The next player bid zero. They could play 2♦ if out of hearts. Score each possible reply. Only the second network sees the last four inputs.</p>${reply}</details>
    </details>
    <details><summary>5 · Who can still catch the leader?</summary>
      <p>Test the same three ways of sharing weights as the bidder. Each learns an adjustment to V2’s prediction at a round boundary. We compare the odds with the eventual winner. The coach must also predict which scores the round might produce.</p>
      <p><b>18,000 test games.</b> V2 scored 0.44274 on Brier. With the new adjustment, one shared model scored 0.43726, separate final layers 0.43804 and independent models 0.43838. Lower is better. The shared adjustment reduced error by 1.24% relative to V2 alone.</p>
      <p><b>Decision · Keep the live blend.</b> In 4,800 fresh games at 384 trials per action, the current blend scored 0.52245. The challenger scored 0.52570. Errors also rose for the acting player and on winner log loss. The planned 100,000-trial follow-up did not qualify.</p>
      <details><summary>How can a better network make the coach worse?</summary>
        <p>The first test gives the network an actual scoreboard. During play, the coach averages predictions across possible scoreboards and combines them with simulations. If both estimates make the same mistakes, mixing them can make those mistakes larger.</p>
        <p>The two tests also used different table sizes and opponent mixes. We know which blend performed better here. We haven’t isolated the reason.</p>
      </details>
      <details><summary>21 inputs · Scores 60, 60, 55, 50 with four rounds left</summary>
        <p>The first 12 inputs follow the V2 lesson. Sort rivals by score, divide each gap by 6 times the square root of rounds left, then use tanh to keep it between −1 and 1. Missing rivals get zero.</p>${board}</details>
    </details>
    <details><summary>How the research networks learn</summary>
      <p>Each input list feeds 24 neurons. Each neuron multiplies inputs by learned weights, adds the products and applies tanh. A weighted sum of the 24 outputs gives a score. For hidden deals and game winners we add the natural log of the existing weight or probability.</p>
      <p>Softmax turns scores into probabilities by dividing each exponential by their sum. For bids, compare the score with zero for missing the bid. After each training example, adjust the weights to reduce the negative log probability of the actual result. The learning rate falls from 0.012 toward 0.0012.</p>
      <p>Hidden deals, replies and winners each use 90,000 training games and 18,000 separate tests. Lower Brier score and log loss mean better predictions. No test result trains the network.</p>
    </details>
  </details>`
}

function patternLesson() {
  const inspect = (name, labels, xs) => '<ul>' + labels.map((label, i) =>
    `<li>${label} · <code>${name}[${i}] = ${Number(xs[i].toFixed(5))}</code></li>`
  ).join('') + '</ul>'
  const correction = inspect('forecast', [
    'Constant', 'Players ÷ 10', 'Starting hand size ÷ 26', 'Bidding now', 'Fraction of tricks completed',
    'Acting seat', 'Simulated win share', 'Currently displayed chance', 'Displayed minus simulated',
    'Weight on V2', 'Score gap from average, scaled', 'Simulated exact-call rate',
    'Sampling noise √(32 ÷ trials)', 'Effective fraction of trials', 'Highest simulated chance',
    'Simulated share × (1 − share)',
  ], [1,.4,6/26,1,0,1,.4,.34,-.06,.6,0,.65,Math.sqrt(32/384),.75,.4,.24])
  const reply = inspect('reply', [
    'Constant', 'Players ÷ 10', 'Tricks still needed ÷ 8', 'At target', 'Already over target',
    'Fraction of trick played', 'Current top rank ÷ 14', 'Spade winning', 'Fraction of tricks completed',
    'Last to play', 'Estimated chance of having to overtake', 'Estimated chance of a choice',
    'Earlier tendency to overtake', 'Estimated optional replies ÷ 12', 'Recent tendency',
    'Recent tendency at the same target status', 'Weight of those comparable replies ÷ 12',
  ], [1,.4,0,1,0,.25,10/14,0,0,0,8/48,11/48,.07541,.23426,.01526,-.04244,.04233])
  return `<details><summary>Dec 28 · How the coach combines its predictions</summary>
    <p><b>Live today</b> · In Personal view with 3–6 players and later rounds still to come, the coach combines two estimates for each choice.</p>
    <ol>
      <li><b>Play this round.</b> Draw hands consistent with your cards and public clues. Try the choice. Players follow the rules. Depending on the position, the coach uses a solved ending, searches future decisions or simulates replies using a mix of the Generation 6 card network and simpler strategies.</li>
      <li><b>Estimate who wins in two ways.</b> From the resulting scores, add simulated points from later rounds and count wins, sharing ties. Separately, V2 reads those same round-end scores, rounds left and prior public tendencies to predict the winner.</li>
      <li><b>Combine the averages.</b> Give greater weight to deals that fit the evidence. The displayed blend depends on trial count, disagreement, table size, round, bidding and public history. Ranking still uses matched simulations.</li>
    </ol>
    <p>Example · Simulation gives you 40%. V2 gives you 30%. If V2 gets 60% weight, the display shows 0.4 × 40% + 0.6 × 30% = <b>34%</b>. The actual weight varies. Other table sizes and final rounds use simulation or solved results directly.</p>
    <details><summary>Study 1 · Can a network learn the remaining error?</summary>
      <p>A residual is the difference between a forecast and the outcome. With 34% displayed, a win leaves +0.66 and a loss leaves −0.34. Over many games, consistent errors can reveal which predictions need adjusting.</p>
      <p>One model starts from simulation. Three start from the live estimate and compare shared weights, separate output layers and separate networks for each player count. A shared network can learn common patterns from every game. An independent four-player network only trains on four-player games.</p>
      <p>Each seat gets 24 tanh neurons and a correction to its log probability. Softmax divides the adjusted weights by their sum so chances add to 100%. We trained on 36,072 simulated games and tested on 9,072 new ones.</p>
      <p><b>Result at 384 trials per action.</b> Lower Brier means less prediction error. Live odds scored 0.555266. The shared correction scored 0.555023, separate output layers 0.555068 and independent networks 0.555071. The shared lead over live was within sampling uncertainty. No change to live odds.</p>
      <details><summary>16 inputs · The 34% example</summary>
        <p>Four players tied at 20 points, bidding on six cards. The simulated chances are 40%, 30%, 20% and 10%. Assume 384 trials with an effective sample size of 288. Score gaps use tanh of the gap divided by six times the square root of the round size.</p>${correction}
      </details>
    </details>
    <details><summary>Study 2 · Will this person overtake?</summary>
      <p>Consider someone who takes the lead when below their bid and ducks when on target. We compare predictions with and without their last 12 replies. Older observations lose 15% of their weight per step in the recent measures.</p>
      <p>For the current reply, draw 48 possible deals to estimate whether the player could choose. For each earlier reply draw 12, using only information available then. A forced play says little about preference. We use the real hand for scoring and generating the actual play only.</p>
      <p><b>Results after 72,000 training games.</b> Across 18,000 new replies, adding history lowered Brier error from 0.13159 to 0.13124. A shared model performed best overall. Separate output layers scored 0.13246 and independent networks 0.14176.</p>
      <p>Would that help against unfamiliar players? In 9,000 more games, each synthetic player had independent tendencies below, at and above target. Without retraining, history lowered error from 0.14091 to 0.14026. This small gain still needs testing with human play and in the coach.</p>
      <details><summary>What if the player had a choice?</summary>
        <p>Of the first 18,000 replies, 3,762 allowed either direction. In those cases, history lowered error from 0.26755 to 0.26655. We checked actual cards only to sort the test results. During prediction the model had to estimate whether both options were possible.</p>
      </details>
      <details><summary>17 inputs · You led 10♥ and have 10♠ left</summary>
        <p>The next player bid zero. Eight of 48 possible deals forced them to beat 10♥. Eleven allowed a choice. The last five numbers describe earlier behavior. Positive tendencies favor overtaking. Sparse evidence pulls estimates toward zero.</p>${reply}
      </details>
    </details>
    <details><summary>Studies 3–5 · Speed, hidden cards and search</summary>
      <ul>
        <li><b>Connected cards.</b> The Chrome comparison finished. See the Dec 29 results for timing and recommendations.</li>
        <li><b>Two players.</b> Across 6,000 games the model located unseen cards more accurately. Brier fell from 0.26699 to 0.26355. We could not establish that this improved exact-call forecasts.</li>
        <li><b>Guided search.</b> Protecting one suggestion from the first cut changed the recommended group in 108 of 2,400 decisions. Replay wins showed no clear gain.</li>
      </ul>
    </details>
    <p>All five studies run offline. They have no effect on current games or review grades.</p>
  </details>`
}

function confirmationLesson() {
  const fields = [
    ['Constant', 1], ['Player count ÷ 10', .4], ['Cards each ÷ 26', 6 / 26],
    ['Bidding now', 1], ['Fraction of tricks complete', 0], ['Seat under analysis', 1],
    ['Simulated win share', .25], ['Current displayed share', .25], ['Display minus simulation', 0],
    ['V2 weight in the current blend', .7015548], ['Scaled gap from the average score', 0],
    ['Simulated chance of an exact bid', .6], ['Sampling noise √(32 ÷ 100,000)', Math.sqrt(32 / 100000)],
    ['Effective trials ÷ total trials', 1], ['Largest simulated win share', .25],
    ['Simulated share × (1 − share)', .1875], ['V2 forecast', .25], ['Specialist forecast', .25],
    ['Specialist minus V2', 0], ['Evidence of mixed play, centered at zero', 0],
    ['Rounds left after this round ÷ 12', 5 / 12], ['Scaled disagreement between specialist and simulation', 0],
    ['Largest simulated share, also used by the mixing model', .25], ['Excess bids ÷ tricks, zero before reveal', 0],
  ]
  return `<details><summary>Dec 31 · Why test the same forecasts at 100,000 simulations?</summary>
    <p><b>Why marking your seat mattered.</b> An experimental correction cut prediction error by 6.70% in an earlier test at 384 simulations. At 100,000 with more varied opponents, it gave too much credit to whoever we asked it to analyze.</p>
    <details open><summary>What happened in 5,616 matched games?</summary>
      <p>The player under analysis won <b>22.44%</b> of these games. Here are the average chances each method gave that player before the result was known.</p>
      <div class="lesson-example"><b>Live odds<br>23.82%</b><b>Seat marked<br>35.05%</b><b>Flag hidden<br>23.79%</b></div>
      <p>We changed only one input on the same deals. Hiding the marker fixed most of the extra optimism. Across the whole table, prediction error (Brier, lower is better) fell from 0.60632 to 0.57625. Live scored 0.57638. That last gap is small enough to be chance.</p>
      <p>We stopped considering the marked model and the separate six-player model for release. The latter also increased error. The hidden-flag test is complete. Calibration error rose slightly from 0.929% to 0.962%, so we kept live odds unchanged.</p>
    </details>
    <details><summary>Where did the extra 1.38 percentage points come from?</summary>
      <p>Live odds averaged 23.82% for a player who won 22.44% of the time. The gap depended on how we generated the games.</p>
      <ul><li><b>Hard with occasional mistakes</b> · In 1,440 games we predicted 19.91% and observed 14.79%. That is 5.12 percentage points high.</li>
      <li><b>Other players combined</b> · In 4,176 games the gap was only 0.10 percentage points.</li></ul>
      <p>This is a clue from simulations. It would be premature to subtract 1.38 points from a human player’s odds. We are checking fresh games, including tables where everyone uses the same strategy.</p>
    </details>
    <details><summary>Next tests · Can we improve without identifying your seat?</summary>
      <p><b>Fresh network.</b> We removed the marker before learning. Each seat supplies 23 values to 24 shared neurons. A separate output for each table size adjusts that seat’s log probability. We convert the adjusted numbers back to probabilities that sum to 100%.</p>
      <details><summary>See all 23 inputs in the four-player example</summary>
        <ol start="0">${fields.filter((_, i) => i !== 5).map(([label, value], i) => `<li>${label} · <code>x[${i}] = ${Number(value.toFixed(6))}</code></li>`).join('')}</ol>
      </details>
      <p>Four shuffled passes over 5,616 archived games train the model. We then freeze it for 6,912 new games with 100,000 simulated continuations per decision.</p>
      <ul><li><b>Varied play.</b> Some simulated players occasionally take the second-ranked distinct choice, try to win with high cards, or shift from bold to cautious as hands shrink. These are artificial stress tests.</li>
      <li><b>Two players.</b> A new bid must predict more than 0.05 extra points and at least the same chance of hitting the call. For example, a gain of 0.3 points with a fall from 40% to 39% exact is rejected. We check actual outcomes on 48,000 new pairs.</li>
      <li><b>Reading a rival.</b> We separate chasing a bid, needing every trick, protecting an exact bid and having already missed. In each situation we track overtakes, spades, card rank and overtaking someone one trick short. A forced play can look deliberate, so we compared predictions against a model without these memories. Across 12,000 games there was no clear gain. The model predicted cards better in 467 cases where the player needed every remaining trick. We are testing this clue on fresh games before drawing conclusions.</li></ul>
    </details>
    <details><summary>See the effect of changing one input</summary>
      <p>Imagine four players tied on 20 points, bidding with six cards each. Simulation, V2 and the specialist all give everyone 25%. We supply identical inputs for every seat except a flag marking your seat.</p>
      <div class="lesson-example"><b>Current forecast<br>25.00%</b><b>Research model<br>44.77%</b><b>Flag hidden<br>25.00%</b></div>
      <p>The model learned on games where the player being analyzed always used the same strategy. It may have learned to treat that flag as a clue about skill. This example measures the model’s response to invented inputs at the 100,000-trial setting. It does not measure your true win chance.</p>
      <details><summary>Inspect all 24 inputs</summary>
        <p>Every seat passes through the same 24 hidden neurons. The network adjusts each seat’s log probability, then converts all the scores into shares adding up to 100%. Hide the flag by setting input 5 to zero for everyone.</p>
        <ol start="0">${fields.map(([label, value], i) => `<li>${label} · <code>x[${i}] = ${Number(value.toFixed(6))}</code></li>`).join('')}</ol>
      </details>
      <details><summary>Does it happen at other table sizes?</summary>
        <p>Equal starting odds → prediction for the marked player, with the same six-card example.</p>
        <ul><li>3 players · 33.33% → 54.27%</li><li>4 players · 25.00% → 44.77%</li><li>5 players · 20.00% → 36.64%</li><li>6 players · 16.67% → 31.39%</li></ul>
      </details>
    </details>
    <details><summary>1 and 2 · Test the forecasts against different playing styles</summary>
      <p>We sample one bid or play in each of 5,760 games. For each decision we simulate 100,000 possible continuations and compare the forecasts with the eventual winner. The 2,880 six-player games also test the specialist on its own inside the current blend.</p>
      <p>We vary the seat and strategy under analysis. One version of Hard makes a random legal play or shifts its bid by one on 30% of decisions. This tests sensitivity to mistakes. Real people may play differently.</p>
      <p>The forecasting models see your hand and public evidence. They never receive the other players’ assigned strategies. We also check whether hiding the seat flag helps.</p>
    </details>
    <details><summary>3 · Does a two-player bidder help?</summary>
      <p>Train on 64,000 pairs of games. In each pair, change one call and keep the deals identical. Test on 24,000 new scenarios. The new bidder gained 6,305 trick points but made 220 fewer exact calls, giving up 2,200 bonus points. That leaves 4,105 extra points, or 0.171 per round tested. Its 36 extra game wins could be chance. We required it to protect exact calls too, so it stays in research.</p>
    </details>
    <details><summary>4 · Predict an opponent’s next card</summary>
      <p>We draw 128 possible hidden deals. On each, a network assigns a probability to each legal card. If a card is absent or illegal, it gets zero on that deal. We average the probabilities across deals.</p>
      <p>Two networks learn from 24,000 games. Both see the situation. One also sees four clues from earlier play, including how often the rival trumped when out of the led suit. On 7,200 fresh games we check the actual card and whether the resulting simulations improve call and winner forecasts. Those four clues gave no clear benefit on any of these tests.</p>
    </details>
    <details><summary>5 · What if you had bid differently?</summary>
      <p>Suppose calling three wins 15 of 32 simulated games and calling four wins 13 on the same deals. The training example favors three by 2 ÷ 32, or 6.25 percentage points. Repeating this across 36,000 scenarios gives the model information about alternatives even when the actual game ended in a loss.</p>
      <p>We then change one bid in each of 18,000 fresh paired games and count real simulated game victories through tiebreaks. The new bidder won just seven extra games and averaged 0.021 fewer points. We cannot establish a win advantage.</p>
    </details>
    <p>All studies use simulated players and decreasing hand sizes. Live advice and review grades remain unchanged.</p>
  </details>`
}

export function historyLesson() {
  return `<h3>What did each test show?</h3>
  <p><b>Live today</b> · Second learned bidder and Generation 6 card play.</p>
  ${confirmationLesson()}
  <details><summary>Dec 30 · Five studies completed. Which forecasts improved?</summary>
    <p><b>Two forecasts passed.</b> The largest gain came from correcting the combined forecast. The six-player specialist also improved the odds at 100,000 simulations. Neither has changed live analysis or review.</p>
    <p>We measure forecast error with the Brier score. Lower is better. A 6.70% reduction in error does not mean you win 6.70% more games.</p>
    <details><summary>Earlier card-play test · Why keep Generation 6?</summary>
    <p>The first strategic test covered 10,000 decisions. Using specialist card play for everyone reduced the estimated chance of winning by 0.27 percentage points. Using it only for your seat cost 0.17. We kept Generation 6.</p>
    <p>We stopped the 100,000-trial follow-up after 3,983 of 4,371 disagreements. Both strategies had already failed a required test across all decisions. More trials on disagreements alone could not change that result.</p>
    </details>
    <details><summary>1 · Do habits matter across a whole round?</summary>
      <p><b>No clear gain.</b> Error in predicting an exact bid went from 0.113025 to 0.113079. The tiny difference could be noise.</p>
      <p>Suppose Felix often wins another trick after reaching his bid. We estimate whether he had a choice from 16 possible deals per past reply. We track each rival separately when below, at or above their bid.</p>
      <p>Across 21,600 fresh games, we compare ordinary play, adjusting only the next reply, and adjusting every eligible reply for the rest of the round. A forced play stays forced. The test measures how accurately we predict whether you hit your bid.</p>
    </details>
    <details><summary>2 and 3 · Who should set the odds?</summary>
      <p>Imagine simulation gives you 30%, the live winner network gives 36% and the specialist gives 42%. With weights of 50%, 30% and 20%, your forecast is 34.2%.</p>
      <ul>
        <li><b>Dynamic weighting</b> learns how much to trust each source for each table size. We also test simulation plus the specialist alone.</li>
        <li><b>Joint correction</b> starts with live odds. A network looks at all three forecasts and game clues, including how many tricks the table called once bids are public. It learns to correct repeated errors.</li>
      </ul>
      <p>We trained on 48,000 games, froze the models and tested on 12,000 fresh games at 384 simulations per decision. Each approach saw the same simulated deals.</p>
      <ul>
        <li>Existing forecast · 0.44385</li>
        <li>Simulation and specialist with new weights · 0.45221</li>
        <li>All three sources with new weights · 0.44412</li>
        <li><b>Joint correction · 0.41411, or 6.70% less error.</b></li>
      </ul>
      <p>Joint correction improved average forecasts at every tested size from three to six players. We still need to check whether the gain holds at 100,000 simulations and when different players occupy the seat being analyzed.</p>
    </details>
    <details><summary>4 · Can six-player results repeat?</summary>
      <p><b>Yes, with a smaller gain.</b> At 100,000 simulations per decision the specialist reduced error from 0.55225 to 0.55054, a 0.31% improvement across 2,400 fresh six-player games. Both bidding and play improved on average. This test used the original mixing rule.</p>
    </details>
    <details><summary>5 · Which bid helps you win?</summary>
      <p>We replay a game with one bid changed. The same cards are dealt, but the lead and later plays can change. A network learns four differences from 108,000 pairs.</p>
      <ul><li>Chance of hitting your target</li><li>Your round points</li><li>Your points minus the average rival’s points that round</li><li>Chance of winning the game, including any tiebreak</li></ul>
      <p><b>Keep the current bidder.</b> We tested one bid change per game on 36,000 fresh deals. The win-focused model changed 5,696 bids and finished with 44 fewer game wins overall. It also missed 545 more bids.</p>
      <p>The points-focused model earned 0.033 more points per tested round on average. The gain came from two-player games, where it earned 0.321 more points. At six to ten seats it always kept the original bid.</p>
      <p>We tested calls within two tricks of the original bid plus the rule-based estimate. A better choice outside that set could be missed.</p>
    </details>
    <p>These studies used decreasing hand sizes, the same learned strategy in the seat being analyzed and simulated rivals from before the CPU update. We need to check the results against today’s players before release.</p>
  </details>
  <details><summary>Dec 29 · Can the new models beat the live game?</summary>
    <p><b>Research only.</b> We froze the models before dealing fresh games. The same cards and opponents give each comparison a common starting point.</p>
    <ol>
      <li><b>Bids · 36,000 paired games.</b> A separate output layer per table size raised exact bids from 74.56% to 75.07%. The live bidder stays in place.</li>
      <li><b>Game win · 9,600 games.</b> Winner forecasts got worse overall. Six-player tables showed a promising exception.</li>
      <li><b>Odds correction · stopped at 1,605 of 2,160 games.</b> At 100,000 simulations per action, the original correction raised the acting player’s squared prediction error by 0.00095. Overall error barely changed. This interim finding led us to stop early. The newer joint correction is a separate test.</li>
      <li><b>Opponent habits · 10,800 games.</b> Using the next player’s habits gave a small, uncertain improvement in predicting whether you hit your bid.</li>
      <li><b>Combined test · skipped.</b> Only the bidder passed the initial checks. We needed two qualifying candidates.</li>
    </ol>
    <details><summary>Game win · Why did the new network fall short?</summary>
      <p>Imagine 384 possible endings to this round. For each scoreboard, the network estimates who wins the game. We average those estimates and mix them with the simulated win rates. Both versions saw the same endings. We kept the live mixing rule and changed the network’s estimate.</p>
      <p><b>Lower is better.</b> We add up the squared errors for all players’ win chances. This Brier score rose from 0.4430 to 0.4514, about 1.9% worse. Each table size had 2,400 games.</p>
      <ul>
        <li>3 players · 0.3031 → 0.3282 · worse</li>
        <li>4 players · 0.4413 → 0.4513 · worse</li>
        <li>5 players · 0.4927 → 0.4931 · unclear</li>
        <li>6 players · 0.5349 → 0.5329 · better in this sample</li>
      </ul>
      <p>The earlier test used actual round-end scores. Here the model had to work with simulated scores and a mixing rule tuned for the previous network. We need a separate test to isolate each effect.</p>
    </details>
    <details><summary>Opponent habits · How far does one reply matter?</summary>
      <p>Predicting whether Felix will take the lead is one step. Predicting whether you will finish on exactly three tricks depends on every card that follows.</p>
      <p>We adjusted only the next reply. In 4,816 of 10,800 positions the rule could do nothing. In the other 5,984 it could act only when the simulated player had a legal choice to take the lead or stay below it.</p>
      <p>Across 384 simulations per position, the average squared error for hitting your bid fell by 0.000053. We needed a drop greater than 0.000067 to clear the uncertainty check. These are changes in prediction error, not percentage points of win chance.</p>
    </details>
    <details><summary>Why keep the current bidder if more calls were right?</summary>
      <p>Each game counts equally. The new bidder hit about one extra call per 200 rounds. The estimated gain was 0.50 percentage points, with a 95% interval of 0.43 to 0.58.</p>
      <p>A correct bid of two earns 12 points. A correct bid of three earns 13. A bidder can hit its target more often yet give up tricks. Overall points and game wins showed no clear gain. At three-player tables the new bidder scored about 0.064 fewer points per round.</p>
    </details>
    <details><summary>Example · How can a habit change a simulation?</summary>
      <p>Suppose Felix often takes the lead after reaching his bid. We estimate how often he had a choice using cards you could have seen. We compare two predictions for his next reply, one with this history and one without it.</p>
      <p>If history raises his chance of overtaking from 30% to 34% and we estimate he has a choice half the time, we try the cheapest winning card in 4 ÷ 0.5 = 8% of flexible replies. The usual strategy handles the rest. The adjustment is capped at 25%. Forced plays stay forced.</p>
    </details>
    <details><summary>What counts as evidence?</summary>
      <p>Each game contributes one comparison. For odds we score how far the predicted chances were from the actual result using squared error (Brier score). A candidate must improve its main measure by more than 2.5 standard errors, a stricter check because we test four ideas. We also check for harm by table size and on other measures.</p>
      <p>These are simulated opponents. Passing a screen qualifies a model for more testing. No test automatically changes live play.</p>
    </details>
  </details>
  <details><summary>Dec 29 · Does each table size need its own network?</summary>
    <p><b>Separate networks won all four equal-data tests.</b> Take a four-player table. Its specialist studied 36,072 four-player games to correct win forecasts. The shared model studied 36,072 games spread across two to ten players. Both took the same test.</p>
    <p>Each line shows the shared result first, then the specialist result. Higher is better for exact bids. Lower Brier scores mean smaller probability errors.</p>
    <ul>
      <li>Exact bids · 69.89% → 70.41% over 90,000 deals.</li>
      <li>Predicting who overtakes · 0.129755 → 0.129199 over 36,000 replies.</li>
      <li>Predicting the winner from round-end scores · 0.432265 → 0.429187 over 36,000 games.</li>
      <li>Correcting game-win odds · 0.546486 → 0.545876 over 18,144 games.</li>
    </ul>
    <details><summary>What if we use all the training examples?</summary>
      <p>Nine specialists together use nine times the examples of one specialist. We also gave the entire pool to one shared network and to a network with a separate output layer for each table size.</p>
      <p>Separate output layers gave the best average bidding accuracy (70.61%) and round-end winner score (0.427795). A single shared model best predicted overtakes (0.127405). Independent models narrowly led on correcting odds (0.545876 versus 0.545884 with separate output layers).</p>
    </details>
    <details><summary>Why keep the current odds?</summary>
      <p>At 384 trials per action, the correction lowered game-win error from 0.546396 to 0.545876. The improvement was small and varied by player count. We still need an independent test at the live budget. These measurements use synthetic games.</p>
    </details>
  </details>
  <details><summary>Dec 29 · Does grouping connected cards speed up Chrome?</summary>
    <p>In 600 paired tests, grouping never changed the recommended card group. On 127 hands with connected choices, grouping saved about 0.67 seconds on average. Across all 600, the average saving was 0.09 seconds, small enough to be chance.</p>
    <p>We tested 540 pairs at 2,048 trials and 60 at 100,000. The timing includes worker startup and depends on other activity on the test computer.</p>
  </details>
  ${patternLesson()}
  ${observationLesson()}
  <details><summary>Dec 27 · Should the coach play differently for you?</summary>
    <p><b>Release decision · Keep the live model.</b> Imagine you can save a spade for the last trick. The coach must predict both what you’ll do with it and how opponents will respond.</p>
    <ul>
      <li><b>Live</b> · Use the usual mix of strategies and public clues for every player.</li>
      <li><b>Specialists for everyone</b> · Use the stronger card models for each eligible player, even if that player typically plays differently.</li>
      <li><b>Specialists for you</b> · Use the stronger models for your later decisions. Predict rivals from their public bids and plays as usual. No opponent difficulty settings or hidden cards enter your advice.</li>
    </ul>
    <details><summary>What happened in 50,000 fresh games?</summary>
      <p>Players made their bids exactly <b>48.69%</b> of the time. Here’s what the three methods predicted on average.</p>
      <ul>
        <li>Live · 50.96%, too high by 2.27 percentage points.</li>
        <li>Specialists for everyone · 51.52%, too high by 2.83 points.</li>
        <li>Specialists for you · 53.74%, too high by 5.05 points.</li>
      </ul>
      <p>When we assumed you would use the specialist’s strategy, the forecast was too optimistic for these simulated players. We also checked each prediction against its outcome. Exact-call Brier scores were 0.19993, 0.20461 and 0.20538 respectively. Lower is better.</p>
      <p>At 384 trials per action, both alternatives also made larger game-win errors across the table. These differences exceeded sampling uncertainty. We kept the live model. The separate 100,000-trial study tests which moves the coach recommends.</p>
    </details>
    <details><summary>Does playing 6♥ instead of 7♥ count as a different strategy?</summary>
      <p>If you hold both, no opponent can play a heart between them. Swap the two now and later and the same cards beat them. A rival could still read the rank as a signal.</p>
      <p>In one test you held 6♥, 7♥, 8♥ and K♥. The live model picked 6♥ and both challengers picked 7♥. Each won the game in 241 of 2,048 replays.</p>
      <p>We found 3,865 card decisions where the models named different cards. In 584, every choice came from the same run. That leaves 3,281 disagreements across runs. Bids are always compared by number.</p>
      <p>We keep the original results and also count equivalent plays as ties. Neither comparison supported changing the live model. Cards that merely lost the same trick count separately if saving one could matter later.</p>
    </details>
    <details><summary>How do we decide whether to release a change?</summary>
      <p>We compare all three methods on 10,000 positions with 2,000 trials per legal choice. When the recommended bids or cards differ, we repeat the comparison with 100,000 fresh trials per choice. The recommendations use only what you could know at the time.</p>
      <p>To grade the decisions we restore the actual deal and replay each option 2,048 times. We compare how often the player wins with each recommendation. That tells us how the choices fared on those deals. It cannot identify a guaranteed best move.</p>
      <p>Separately, 50,000 fresh games check whether predicted probabilities match outcomes. An update has to improve decisions and prediction errors beyond sampling uncertainty. We also check each table size, both bidding and play, and how long the calculation takes.</p>
    </details>
  </details>
  <details><summary>Dec 26 · Do stronger players give better predictions?</summary>
    <p><b>Release decision · Keep Generation 6 and dynamic V2.</b> The new card models won more games when they played. We also tested them inside the simulations that recommend your next move. That test did not establish better advice.</p>
    <details><summary>What changed with six to eight cards left?</summary>
      <p>We added 18 specialists to the original 27. Each specialist looks at a particular table size and number of cards left. With a 52-card deck, six cards each can fit up to eight players, seven up to seven, and eight up to six.</p>
      <p>We trained on 2,837,928 comparisons from 56,000 games. The models reuse the 60 inputs in the three-to-five-card lesson. For inputs 49 and 57 we add 256 instead of 160, so the numbers can represent a shortage of eight tricks.</p>
      <p><b>Direct play</b> · We gave one player the earlier specialists in one game and added the new ones in a replay with the same deals. Everyone else kept playing Generation 6. In 448,000 fresh pairs, the new models added 6,214 wins (+1.39 percentage points).</p>
      <ul>
        <li>Two players · +6.40 percentage points</li>
        <li>Three · +1.72</li>
        <li>Four · +0.98, or 624 extra wins in 64,000 pairs</li>
        <li>Five through eight · +0.10 to +0.22</li>
      </ul>
      <p>After accounting for seven comparisons, the confirmation test showed clear gains at two, three, four and eight seats. Against a mix of card strategies only two and three seats cleared that test.</p>
    </details>
    <details><summary>100,000 simulations per choice · How we graded advice</summary>
      <p>Imagine the simulation recommends the ace and the specialist recommends the jack. We put the real hidden cards back and try both. We repeat the finish 2,048 times, giving both plays the same later deals. Whichever wins more often earns credit. A tie gives both credit.</p>
      <p>We tested 40 bids and 120 card plays at tables of three to six, with four to eight cards each. The recommendations used Personal information. Only the replay check saw the real deal. Medium players finished the current round. Later rounds used the usual shared simulations.</p>
      <ul>
        <li>Live strategy · 114 of 160 recommendations tied for best or won outright.</li>
        <li>Specialists with three to five cards · 117 of 160.</li>
        <li>Specialists with three to eight cards · 117 of 160.</li>
      </ul>
      <p>The full set changed 16 recommendations. Three did better, one did worse and 12 tied. The estimated average gain was 0.23 percentage points. The approximate 95% range went from a loss of 0.15 to a gain of 0.61.</p>
      <p>More simulations sharpen the estimate for one choice. They cannot turn 160 positions into more independent tests. In 57 positions every legal action had the same replay win rate. The replay is a check against a particular deal and strategy, not proof of the best move in every possible deal.</p>
    </details>
    <details><summary>Did the displayed percentages get more accurate?</summary>
      <p>We separately checked 4,800 new games at 384 trials per played choice. Lower Brier scores mean less prediction error.</p>
      <ul>
        <li>Whole table · 0.519571 live, 0.519555 with all specialists.</li>
        <li>Your game win · 0.112460 live, 0.112474 with all specialists.</li>
        <li>Your exact call · 0.198681 live, 0.198462 with all specialists.</li>
      </ul>
      <p>All three differences were within sampling uncertainty. Live analysis and game review keep the same prediction models.</p>
    </details>
  </details>
  <details><summary>Dec 26 · Three, four or five cards left</summary>
    <p><b>Research only</b> · The best way to save a trump can depend on how many people still have to play. We trained 27 separate models, one for each combination of 2–10 players and 3–5 cards left.</p>
    <p><b>Four players</b> · The tested player won 25.20% of games with Generation 6 and 26.80% with the specialists. That’s 1,022 extra wins in 64,000 matched games. The new rule improved win rates at every table size in two separate tests.</p>
    <details><summary>Compare all nine table sizes</summary>
      <p>Same deals, same bids, same opponents. We changed only one player’s card choices. The first test used the first seat. The repeat rotated seats. Each row combines 32,000 pairs from each test.</p>
      <ul>
        <li>2 players · 49.98% → 62.07%</li>
        <li>3 players · 33.42% → 37.33%</li>
        <li>4 players · 25.20% → 26.80%</li>
        <li>5 players · 20.25% → 21.31%</li>
        <li>6 players · 16.68% → 17.48%</li>
        <li>7 players · 14.44% → 14.93%</li>
        <li>8 players · 12.63% → 13.33%</li>
        <li>9 players · 11.21% → 11.73%</li>
        <li>10 players · 10.24% → 10.85%</li>
      </ul>
      <p>All rivals used Generation 6. That matters especially heads-up, where the live simulator normally skips that network. These are simulated game wins. They do not measure the accuracy of the live odds.</p>
      <p>Against a mix of Generation 6, Medium and Easy card strategies the average gain was 1.53 percentage points. Against other specialists it was 2.29. Both tests used the learned bidder for everyone and gave each table size equal weight.</p>
    </details>
    <details><summary>Which decisions helped most?</summary>
      <p>On the same 108,000 deals, we enabled one hand size at a time. Three cards left added 910 wins, four added 1,060 and five added 930. Four cards had the largest measured gain. Effects overlap because an earlier play changes the next choice.</p>
      <p>All three hand sizes helped on average. Only 14 of 27 individual combinations cleared the stricter statistical test for many comparisons. No move is guaranteed to work on every deal.</p>
    </details>
    <details><summary>How can a play help if you earn the same points?</summary>
      <p>You have J♠ Q♠ A♣ 2♦. You need two more tricks to hit your bid. You play last after 10♥, 5♥ and 6♥. You have no hearts. Discard the ace or win with a spade?</p>
      <details><summary>Replay both options</summary>
        <p>Generation 6 discards A♣. The four-player specialist wins with J♠ instead. It estimates a gain of 2.68 percentage points in game-win chance. That estimate uses only information available when you play.</p>
        <ul>
          <li><b>Discard A♣</b> · You earn 2 points. Rivals earn 13, 10 and 12. The first rival wins the game.</li>
          <li><b>Play J♠</b> · You still earn 2. Rivals earn 2, 1 and 12. Two rivals miss their bonuses. You win the game.</li>
        </ul>
        <p>We chose this example to show how a win can flip. Replaying one actual deal shows what happened here. Only a comparison across fresh games tells us how often the strategy helps.</p>
      </details>
      <details><summary>Inspect all 60 inputs for this decision</summary>
        <p>Numbers follow the model’s order, starting at 0. For yes/no questions 1 means yes. Adding 26, 50, 52 or 160 lets us store negative differences as positive numbers.</p>
        <ul>
          <li><b>0–7</b> · Starting cards, players, cards on table, wins needed +26, trick started, options share suit, unseen spades, fraction of unseen cards in rival hands ×32.<br><code>7, 4, 3, 28, 1, 0, 11, 9</code></li>
          <li><b>8–15</b> · Current trick leader’s need +26, spade winning, your lead over best rival +50, trick leader’s lead over you +50, counts needing zero, one and two, options differ on taking the lead. Score gaps stop at ±50.<br><code>28, 0, 51, 41, 1, 1, 2, 1</code></li>
          <li><b>16–37</b> · For each option, takes lead now, spade, rank, unseen higher and lower in suit, rivals known to lack the suit, how many of those might hold spades, estimated higher cards in rival hands ×32, same including possible trumps, times suit led, unseen in suit.<br>A♣ <code>0, 0, 14, 0, 8, 0, 0, 0, 96, 1, 8</code><br>J♠ <code>1, 1, 11, 2, 9, 0, 0, 17, 17, 0, 11</code></li>
          <li><b>38–43</b> · Cards left now, total bids minus round size +52, players already over, players needing at least all remaining tricks, highest-scoring rival’s need +26, absolute difference in Generation 6 card scores ×256 (capped at 1,023).<br><code>4, 53, 0, 0, 27, 4</code></li>
          <li><b>44–59</b> · After each option, cards kept in its suit, spades kept, different suits kept, total strength ×32, trump strength ×32, surplus ×32 +160, takes lead when already exact, fails to take lead when every trick is needed.<br>After A♣ <code>0, 2, 2, 36, 34, 132, 0, 0</code><br>After J♠ <code>1, 1, 3, 51, 17, 179, 0, 0</code></li>
        </ul>
        <p>There are 9 cards with rivals and 24 out of play. We multiply unseen counts by 9/33 to estimate how many are held. For each kept card we approximate strength as (1 − 9/33) raised to the number of unseen higher cards in its suit. This shortcut ignores trumps and treats locations as independent. It is a clue, not a win probability.</p>
        <p>Surplus adds 1 to total kept strength if the play takes the lead, then subtracts the number still needed before playing, limited to 0–4 here. Round scaled values to the nearest integer.</p>
      </details>
    </details>
    <details><summary>What did the models learn from?</summary>
      <p>In 72,000 training games we compared Generation 6 with one randomly chosen legal alternative at each eligible decision. We kept ties, giving 5,167,613 comparisons. Both plays face the same cards and up to 32 matching sets of later rounds. The target is how often switching changes a loss to a win minus how often it does the opposite.</p>
      <p>Each specialist adds the corrections of 80 small decision trees. In a test game it scores every legal alternative against Generation 6 and switches only if the largest estimated gain exceeds one percentage point. It cannot see hidden hands or the actual outcome. The two-card experiment stays separate.</p>
    </details>
  </details>
  <details><summary>Dec 26 · Can changing one card win more games?</summary>
    <p><b>Research only.</b> With two cards left and both legal, the card you play also decides what you keep. We trained a second opinion for Generation 6 on 1,257,882 such decisions.</p>
    <p>In 32,000 four-player games, we replayed the same deals with one seat using the new rule. It gained 98 wins and gave up 48. That’s 50 extra wins, from 24.78% to 24.93% (+0.156 percentage points).</p>
    <p><b>Repeat test</b> · In 64,000 fresh four-player games it gained 189 wins and gave up 72. That’s 117 extra wins (+0.183 percentage points). All rivals used Generation 6. Across other table sizes results varied, including 9 fewer wins in 4,000 heads-up games.</p>
    <details><summary>Try the decision · Q♠ or 6♦?</summary>
      <p>You need one win in the last two tricks. You play last after 10♣, 8♥ and 5♣. You have no clubs. Which card would you save?</p>
      <details><summary>See what each model chose</summary>
        <p>Generation 6 takes the trick with Q♠ and must lead 6♦. If nobody beats it, you win twice and lose the bonus. The new rule discards 6♦ and saves Q♠. That risks losing both if someone has a higher spade.</p>
        <p>Here you led the scoreboard by 33. The trees estimated about a 10 percentage point advantage for discarding. This is a prediction for one position. We measure success by counting actual wins across many replayed games.</p>
      </details>
    </details>
    <details><summary>How the second opinion learns · 38 inputs</summary>
      <p>Try both cards on the same deal. Finish with Generation 6. Compare who wins after up to 32 shared sets of later rounds, including tiebreaks. If switching wins 4 extra times in 32, the training target is +0.125.</p>
      <p>Each of 80 small decision trees asks up to six yes/no questions to correct errors left by the earlier trees. Add their answers. Switch only if the estimated gain exceeds one percentage point.</p>
      <p>The lists below follow the input order for the example. A 1 means yes and a 0 means no for yes/no questions.</p>
      <ul>
      <li><b>Table</b> · Starting hand size, seats, cards on table, wins still needed plus 26, trick started, same suit in hand, unseen spades, share of unseen cards in other hands × 32.<br><code>3, 4, 3, 27, 1, 0, 12, 2</code></li>
      <li><b>Score</b> · Current trick leader’s need plus 26, spade winning, your lead over best rival plus 50, trick leader’s lead over you plus 50, players needing zero, one and two wins, cards differ on taking the lead.<br><code>25, 0, 83, 17, 2, 1, 0, 1</code></li>
      <li><b>Each card</b> · Takes lead now, spade, rank, unseen higher and lower cards in suit, opponents known to lack the suit, how many of those might have spades, estimated higher cards in other hands × 32, same including possible trumps, times suit led, unseen in suit.<br>Q♠ <code>1, 1, 12, 2, 10, 0, 0, 4, 4, 0, 12</code><br>6♦ <code>0, 0, 6, 5, 4, 1, 1, 11, 38, 1, 9</code></li>
      </ul>
      <p>Offsets keep negative values easy to store. Score gaps stop at ±50. Estimates multiply unseen counts by the fraction still held by rivals, then scale by 32 and round. They don’t reveal anyone’s cards.</p>
    </details>
  </details>
  <details><summary>Dec 26 · Can three forecasts beat two?</summary>
    <p>Live Personal odds use simulation and V2 at tables of 3–6 with future rounds. We tested adding V3, then separately tested softening overconfident percentages.</p>
    <p><b>8,192 new games · 384 trials each</b> · Lower Brier scores mean smaller probability errors. At 3–6 seats the live forecast scored 0.53095. Softening it scored 0.53058. Adding V3 and softening scored 0.53100. The three-way mix did better at all-Medium tables and worse against mixed opponents. We kept live odds unchanged.</p>
    <p><b>100,000 trials per choice · complete</b> · On 1,024 fresh games, live V2 had the smallest average probability error. Adding V3 did not earn a release. The 27 card specialists above were tested on whether they win more games. This test measures how closely forecasts match outcomes.</p>
    <details><summary>Why did the calibration result change?</summary>
      <p>On these same games the live rule also beat the softened rule after just 384 trials. Changing which games we tested mattered. We cannot attribute the reversal to running more simulations.</p>
      <ul>
        <li>Live V2 plus simulation · Brier 0.50917</li>
        <li>V2, V3 and simulation · 0.50998</li>
        <li>Softened live V2 · 0.51002</li>
        <li>Softened three-way blend · 0.51020</li>
      </ul>
      <p>We simulated 102.4 million possible continuations, but only 1,024 games supplied actual winners. More trials refine an estimate for one position. More games test whether the estimates hold up across positions.</p>
    </details>
    <details><summary>Follow one forecast from three numbers to one</summary>
      <p>Imagine four players with six later rounds, 384 trials and no clear evidence of mixed playing styles. During card play the three forecasts for you are 40%, 50% and 45%. Their learned weights here are about 15.34%, 44.67% and 39.98%.</p>
      <p><b>40% × .1534 + 50% × .4467 + 45% × .3998 ≈ 46.47%</b></p>
      <p>Every player gets the same weights, so the whole table still adds up to 100%. The rule learns from actual winners by penalizing tiny probabilities assigned to the winner.</p>
      <p>The rule looks at evidence of mixed strategies, rounds left, player count, bid or play, how much each pair of forecasts disagrees, the simulation favorite’s chance and separate flags for heads-up tables and tables above six players. A constant sets each model’s starting weight.</p>
      <p>To soften the result, raise each probability to the power 0.99059, then divide by the new total. This moves predictions slightly toward equal chances without changing who leads. We tested the live forecast separately with power 0.96151.</p>
    </details>
  </details>
  <details><summary>Dec 24 · How Generation 6 was chosen</summary>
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
  </details>
  <details><summary>Dec 26 · V3 results at 100,000 simulations</summary>
  <p><b>Decision · Keep dynamic V2.</b> We tested one decision in each of 1,024 new games with 3–6 players. Half were bids and half were card plays. All methods saw the same scenarios. Lower numbers are better.</p>
  <table><thead><tr><th>Forecast</th><th>Brier</th><th>Log loss</th><th>Gap</th></tr></thead><tbody>
  <tr><td>Simulation</td><td>0.51841</td><td>0.95565</td><td>1.21 pp</td></tr>
  <tr><td>Live V2</td><td><b>0.51438</b></td><td><b>0.94737</b></td><td>1.80 pp</td></tr>
  <tr><td>V3 with V2 rule</td><td>0.51565</td><td>0.94963</td><td>1.19 pp</td></tr>
  <tr><td>V3 with own rule</td><td>0.51587</td><td>0.94982</td><td><b>1.10 pp</b></td></tr>
  </tbody></table>
  <p>Brier measures squared error across all seats. Log loss penalizes giving the eventual winner very low odds. The gap compares predicted and actual win rates in ten probability ranges.</p>
  <p>V3’s own rule gave the network 88.3% of the weight on average. Live V2 gave its network 74.8%. V3’s Brier score was higher by 0.00148 ± 0.00193. The range includes zero, so neither has a clear advantage.</p>
  <details><summary>Why not switch for the smaller calibration gap?</summary>
  <p>Imagine grouping 41% and 49% predictions together. An underestimate in one group can cancel an overestimate in the other. With ten ranges V3’s gap was 0.70 percentage points smaller. With twenty it was only 0.07 points smaller.</p>
  <p>We also drew 10,000 repeat samples from the same games, keeping each game’s forecasts together. The middle 95% ranged from V3 doing 1.04 points better to 0.29 worse. We need more evidence before changing the displayed odds.</p></details>
  <p>Open Dynamic odds to compare the weighting rules. The earlier 1,024-game study below supplied training data for V3’s new rule. We kept those games out of this test.</p></details>
  <details><summary>Dec 25–26 · Other forecast and strategy tests</summary>
  <details><summary>Did V3 benefit from its own weighting rule at 384 trials?</summary>
  <p>We predicted the winner of 4,096 new games at 384 trials per choice. V3’s own rule gave the network 87.9% of the weight on average. The live rule gave V2 75.4%. Lower Brier means a smaller squared error across players.</p>
  <table><thead><tr><th>Method</th><th>Brier</th><th>Calibration gap</th></tr></thead><tbody>
  <tr><td>Simulation</td><td>0.52937</td><td>0.48 pp</td></tr>
  <tr><td>Live V2</td><td>0.52501</td><td>0.69 pp</td></tr>
  <tr><td>V3 with V2 rule</td><td>0.52439</td><td>0.45 pp</td></tr>
  <tr><td>V3 with own rule</td><td>0.52436</td><td>0.51 pp</td></tr>
  </tbody></table>
  <p>Changing the rule reduced V3’s error by only 0.000024 ± 0.000288. Its small edge over live V2 also falls within the uncertainty margin. The Dec 26 results above cover the full budget.</p></details>
  <details><summary>What about 2 or 7–10 players?</summary>
  <p>We tried 400 new games per size at 384 simulations each. Compare squared forecast error within each row. Lower is better. These tables still use simulation in the app.</p>
  <table><thead><tr><th>Seats</th><th>Simulation</th><th>V2 blend</th><th>V3 blend</th></tr></thead><tbody>
  <tr><td>2</td><td>0.3449</td><td>0.3428</td><td>0.3340</td></tr>
  <tr><td>7</td><td>0.6298</td><td>0.6268</td><td>0.6254</td></tr>
  <tr><td>8</td><td>0.6556</td><td>0.6552</td><td>0.6550</td></tr>
  <tr><td>9</td><td>0.7025</td><td>0.7020</td><td>0.7031</td></tr>
  <tr><td>10</td><td>0.6902</td><td>0.6896</td><td>0.6881</td></tr></tbody></table>
  <p>V3 helped most at two seats, where the calibration gap fell from 4.83 to 2.32 percentage points. At nine seats it had slightly higher error. We need more games at each size before changing the live forecast.</p></details>
  <details><summary>Does a closer look at each opponent help?</summary>
  <p>V2 already uses public history. We tested one extra adjustment for each seat using five clues. Does the player bid like the learned policy, bid too high or low, trump when out of suit, overtake after reaching their target, or make their call often?</p>
  <p>Multiply each player’s V2 blend by a factor learned from their record. Divide by the new table total so everyone’s odds add to 100%. No CPU labels enter the calculation.</p>
  <p>On the same 4,096 games Brier moved from 0.52501 to 0.52489. At 100,000 trials on 1,024 fresh games the direction reversed, from 0.51438 to 0.51456. Both changes are too small to call. The extra adjustment stays in research.</p></details>
  <details><summary>Can learning from final wins improve card play?</summary>
  <p>Suppose you can duck a trick to force a rival over their call. Does it matter whether that rival leads by two points or trails by 30? We tried two ways to teach that distinction.</p>
  <ul><li><b>Direct</b> · Play two cards on the same deal and count how often each leads to a game win.</li>
  <li><b>Score adjustment</b> · Repeat that comparison with prior scores erased. Add only the difference caused by the actual standings to Generation 6’s preference.</li></ul>
  <p>For example, if ducking helps by 8 percentage points with real scores and 3 when tied, the adjustment is +0.05. Both learners used 307,623 comparisons in 12,000 games and up to 64 matched futures per comparison.</p>
  <table><thead><tr><th>Strategy</th><th>Wins in 20,000</th><th>Rate</th></tr></thead><tbody>
  <tr><td>Generation 6</td><td>5,048</td><td>25.24%</td></tr>
  <tr><td>Direct</td><td>4,897</td><td>24.49%</td></tr>
  <tr><td>Score adjustment</td><td>5,005</td><td>25.03%</td></tr></tbody></table>
  <p>Adjusting for the score recovered 108 wins over direct training. It still finished 43 behind Generation 6, within the uncertainty margin. Generation 6 stays in play.</p></details>
  <details><summary>Should the highest displayed odds pick the move?</summary>
  <p>In 501 four-player games we changed one decision, then played to the end. At 384 simulations the two methods chose differently 63 times. Seven changes affected whether the tested player won. Simulation won 144 games and the blend won 143.</p>
  <p>At 100,000 simulations, 501 of 512 scenarios offered an eligible choice. The blend changed 38 decisions, but only one changed whether the tested player won. The blend won 122 games versus 121 for simulation. We kept simulation for recommendations and review grades.</p></details>
  </details>
  <details><summary>Dec 25 · Dynamic V2 game-win forecasts</summary>
  <p>In Personal view at 3–6 seats, live analysis blends V2 with simulation whenever later rounds remain. Open Details → Method to see both estimates and their weights. Other positions keep the simulation estimate.</p>
  <p>The bidder and Generation 6 card network still help play out deals. Simulated wins determine recommendations and review grades. We tested the new forecast on moves already chosen.</p>
  <details><summary>Earlier V2 release test · 1,024 games at 100,000 trials</summary>
  <p>One recorded decision in each of 1,024 simulated games. We compared each prediction with the eventual winner. Lower is better in both columns. The gap measures how closely predicted odds matched actual win rates in ten probability ranges.</p>
  <table><thead><tr><th>Forecast</th><th>Brier</th><th>Gap</th></tr></thead><tbody>
  <tr><td>Simulation</td><td>0.51295</td><td>1.65 pp</td></tr>
  <tr><td>V2</td><td>0.50746</td><td>1.02 pp</td></tr>
  <tr><td>V3</td><td>0.50952</td><td>1.17 pp</td></tr>
  <tr><td>Dynamic V3</td><td>0.50913</td><td>1.26 pp</td></tr>
  <tr><td><b>Dynamic V2</b></td><td><b>0.50721</b></td><td><b>0.91 pp</b></td></tr>
  </tbody></table>
  <p>We had seen early results while designing the blend. Excluding the first 128 games, dynamic V2 still reduced whole-table Brier by 0.00599 ± 0.00415 versus simulation. Its advantage over V2 alone was too small to call. The strongest gains came at mixed tables.</p>
  <p>The same mixing rule was trained with V2. The fresh V3 study above tests its own weighting rule. Each game supplies just one winner, even with 100,000 simulated futures. These results do not establish an improvement for every individual player.</p></details>
  <details><summary>Can we locate cards better and still predict worse?</summary>
  <p>Yes. In 1,200 new games, we reconstructed which hands would explain the cards opponents played. Their unplayed cards were used only for grading. We also tried adjusting how opponents bid and play from their public tendencies.</p>
  <table><thead><tr><th>Method</th><th>Card location</th><th>Game winner</th></tr></thead><tbody>
  <tr><td>Live</td><td>0.47856</td><td>0.47669</td></tr>
  <tr><td>History</td><td>0.47854</td><td>0.47681</td></tr>
  <tr><td>Replay</td><td>0.47190</td><td>0.48122</td></tr>
  <tr><td>Both</td><td>0.47190</td><td>0.48109</td></tr></tbody></table>
  <p>Lower is better within each column. A forecast can locate more cards correctly yet give too much weight to a few deals. These tests used 128 scenarios per move. We kept the live estimator.</p></details>
  <details><summary>Can a card model learn from many possible hands?</summary>
  <p>One learner saw one plausible deal per position. The other averaged 256 possible deals, weighted by public evidence. Both saw the same 2,000 positions and compared each alternative against the original preferred card. We taught only the change in value caused by the standings.</p>
  <p>In 5,000 paired games, the live player won 1,236, the one-deal learner won 1,230 and the 256-deal learner won 1,237. Seven extra wins over one deal are within the uncertainty margin. The live card network stays in place.</p></details>
  <details><summary>How did V3 perform?</summary>
  <p>V3 learned from 469,332 positions in 48,000 games with 2–10 players. It uses V2’s 12 inputs and increases the hidden layer from 16 to 64 neurons. In 6,003 training games one player simulated 32 scenarios per choice.</p>
  <p>We gave each model the scores after a round and the history known when it started. We checked its odds against the final winner. Compare Brier scores within each row. Lower is better.</p>
  <table><thead><tr><th>New games</th><th>V2</th><th>V3</th></tr></thead><tbody>
  <tr><td>8,000 · 3–6 seats</td><td>0.47500</td><td>0.47321</td></tr>
  <tr><td>5,400 · 2–10 seats</td><td>0.49733</td><td>0.49095</td></tr>
  <tr><td>450 · search rival</td><td>0.46769</td><td>0.45937</td></tr>
  </tbody></table>
  <p>V3 improved on standard V2 in the first two groups. The broader test showed the largest gain at 7–10 seats. A wider V2 came close in the first group, so we cannot credit the whole gain to training on more types of players.</p>
  <p>In the third group one rival simulated 16 scenarios per choice. The difference was too uncertain to call. Hard searches much further.</p>
  <p>In play, live analysis must also predict how this round ends. Our separate 100,000-trial replay tests that step at 3–6 seats. Across 1,024 matched games dynamic V2 scored better than dynamic V3. See the 100,000-trial comparison above.</p></details>
  </details>
  <details><summary>Research · Testing stronger play</summary>
  <details><summary>How are the Hard challengers doing?</summary>
  <p>One seat plays each game twice against three Medium opponents. We change its strategy and match the deals. At 96 trials per choice V1 won 245 of 300 games versus 211 for simulation. At full Hard budgets all four comparisons finished without a clear gain.</p>
  <table><thead><tr><th>Challenger</th><th>Wins vs live</th><th>Change (pp)</th></tr></thead><tbody>
  <tr><td>Value V1</td><td>412 vs 409</td><td>+0.6 ± 3.6</td></tr>
  <tr><td>Value V2</td><td>413 vs 409</td><td>+0.8 ± 3.5</td></tr>
  <tr><td>Bidder</td><td>405 vs 418</td><td>−2.6 ± 3.6</td></tr>
  <tr><td>Card model</td><td>819 vs 823</td><td>−0.4 ± 2.7</td></tr></tbody></table>
  <p>500 pairs each, except 1,000 for cards. All four approximate 95% ranges include zero. Hard keeps its current strategy. These tests measure wins after changing decisions. The odds test measures predictions for the same decision.</p></details>
  <details><summary>What can we predict about one player?</summary>
  <p>Take the first time someone replies after reaching their bid. We know which card is winning, whether it is a spade and who still gets to play. Does that person’s past behavior help us predict whether they will overtake?</p>
  <p>In our first test, relying too much on small groups made that prediction worse. We combined similar groups and gave the general pattern more weight. For example, suppose the table average is 10% and a similar group took the lead 4 times in 10 chances.</p>
  <div class="equation">(4 + 100 × 0.10) ÷ (10 + 100) ≈ 12.7%</div>
  <p>The 100 added examples are a way of staying near the average until there is enough evidence. In the second test we trained on 48,000 games. Across 16,000 new games, public history lowered average squared error for all three events.</p>
  <table><thead><tr><th>Event</th><th>Situation alone</th><th>With history</th></tr></thead><tbody>
  <tr><td>Hit bid</td><td>0.2049</td><td>0.1995</td></tr>
  <tr><td>Overtake</td><td>0.1063</td><td>0.1057</td></tr>
  <tr><td>Ruff</td><td>0.0887</td><td>0.0881</td></tr></tbody></table>
  <p>A ruff means playing a spade when another suit was led. Some plays are forced. This experiment predicts what happens, including forced plays. It cannot tell us what someone wanted to do. The table uses simulated players and only games where that event could be measured.</p></details>
  <details><summary>Does a wider network help?</summary>
  <p>Each hidden neuron combines the same 12 inputs in a different way. A wider layer can learn more combinations, but also costs more per evaluation. We kept the 40,000 training games fixed and tested one scoreboard from each of 8,000 new games with 3–6 players.</p>
  <table><thead><tr><th>Neurons</th><th>Weights</th><th>Brier</th></tr></thead><tbody>
  <tr><td>16</td><td>208</td><td>0.47521</td></tr>
  <tr><td>32</td><td>416</td><td>0.47435</td></tr>
  <tr><td>64</td><td>832</td><td>0.47402</td></tr></tbody></table>
  <p>64 neurons reduced squared error by about 0.25% relative to 16. The 32-neuron difference was within the uncertainty margin. These are forecasts from a known scoreboard, so compare them only within this study.</p>
  <p>We also compared two 16,000-game training sets. Expanding from 3–6 to 2–10 players and adding 495 games with a search opponent reduced Brier from 0.49677 to 0.48602 on 3,600 new broad-table games. Those opponents tried 16 scenarios per choice. Full Hard searches many more.</p>
  <p>On a fresh sample, the original training with 64 neurons again helped at standard tables. At broader tables, the 16-neuron model trained across 2–10 players scored 0.49045. Increasing it to 64 neurons scored 0.49050, effectively tied. A larger network alone cannot guarantee better play.</p></details>
  <details><summary>Should training focus on denying bonuses?</summary>
  <p>For each sampled turn, play two different cards on the same deal. If any rival earns their ten-point bonus in just one version, flag the pair. One learner favors flagged pairs and another draws randomly. Both get 47,994 updates from the same 4,000 games.</p>
  <p>Prioritizing those situations more than doubled the number of bonus examples, from 14,726 to 30,794. Across 8,000 separate games, the live model won 2,021, random sampling won 2,017 and targeted training won 2,009. The eight-win difference between learners was −0.10 ± 0.19 percentage points. We found no clear advantage.</p></details>
  </details>
  <details><summary>Research · Value Generation 2</summary>
  <p>V2 gave better forecasts overall in 4,800 fresh games. The strongest improvement came from tables with a mix of strategies. Full-budget Hard tests found no clear gain in play. These models are available in the Game value lesson.</p>
  <details><summary>Compare forecasts on the same decisions</summary>
  <p>We sampled one bid or card play per game and tried 384 possible scenarios. Each method saw the same simulated round results. Lower scores are better. The last column measures calibration error in percentage points.</p>
  <table><thead><tr><th>Method</th><th>Brier</th><th>Log loss</th><th>Gap</th></tr></thead><tbody>
  <tr><td>Simulation</td><td>0.5327</td><td>0.993</td><td>0.79</td></tr>
  <tr><td>V1</td><td>0.5289</td><td>0.984</td><td>1.19</td></tr>
  <tr><td>V2</td><td>0.5270</td><td>0.978</td><td>0.73</td></tr>
  <tr><td>Scores only</td><td>0.5310</td><td>0.985</td><td>0.75</td></tr>
  <tr><td>Odds blend</td><td>0.5273</td><td>0.978</td><td>0.62</td></tr>
  </tbody></table>
  <p>V2 reduced squared error by (0.53268 − 0.52703) ÷ 0.53268 ≈ 1.06%. This is a relative reduction in error, not an increase in the chance of winning.</p>
  <p>The change in Brier was −0.00565 ± 0.00252 overall. At mixed tables it was −0.01283 ± 0.00420. At all-Medium tables it was +0.00152 ± 0.00275, too close to call. Each margin is an approximate 95% interval around the change.</p>
  <p>The odds blend uses 74.05% V2 and 25.95% simulation, fitted on 2,400 earlier games. It had the smallest overall calibration gap. On all-Medium tables that gap rose slightly. We need more evidence before replacing live odds.</p></details>
  <details><summary>What did player history add?</summary>
  <p>Removing the five behavior inputs from V2 increased Brier by 0.00393 ± 0.00193. A separate test used 16,000 games to learn how often different strategies appear together. Letting that estimate control how much history matters scored 0.5274, slightly worse than using V2 directly. See Game value for a worked example.</p></details>
  <details><summary>Did the card model learn better moves?</summary>
  <p>We trained two methods for three generations each, with 3,000 games per generation. Each version replayed the same 5,000 separate games. The live card strategy won 1,294.</p>
  <table><thead><tr><th>Step</th><th>Direct wins</th><th>Score adjustment wins</th></tr></thead><tbody>
  <tr><td>1</td><td>1,247</td><td>1,286</td></tr>
  <tr><td>2</td><td>1,250</td><td>1,290</td></tr>
  <tr><td>3</td><td>1,243</td><td>1,279</td></tr></tbody></table>
  <p>Teaching only the adjustment for the current scores came closest. Its best result was four wins behind the live model, a difference of −0.08 ± 0.37 percentage points. Generation 6 stays live.</p></details>
  </details>
  <details><summary>Earlier experiments · no release</summary>
  <details><summary>New bidder and Hard CPU</summary><p>The updated bidder hit about six more exact calls per thousand rounds at four-player tables. The change in game wins remains uncertain. Hard uses the bidder inside its simulations, so it needs a separate full-game comparison.</p></details>
  <details><summary>Hidden cards and probability checks</summary>
  <p>When calls look unusual, the new estimator puts less trust in guesses about why people played a card. On 1,200 unseen positions, card-location Brier fell from 0.4980 to 0.4896. A less cautious replay model reached 0.4885 but relied on fewer heavily weighted deals.</p>
  <p>In 1,024 separate games at 768 trials per choice, adjusting win shares with public play history lowered calibration error from 1.48 to 0.96 pp. Whole-table Brier fell from 0.4539 to 0.4487. The uncertainty margin of ±0.0076 on the difference includes no improvement.</p></details>
  <details><summary>Whole-game value network and combined test</summary>
  <p>On 1,600 games with 96 trials per decision, the value network lowered whole-table Brier from 0.5133 to 0.5066. It helped at mixed tables and was essentially level at all-Medium tables. The combined forecast scored 0.5079. It averaged the network with adjusted simulations using the new bidder and adaptive card estimates.</p>
  <p>To get the relative error reduction, divide the drop by the original error. Here (0.51328 − 0.50663) ÷ 0.51328 ≈ 1.30%. This measures forecast quality. To check whether the model makes better decisions, we also played entire games.</p>
  <p>We replayed 100 games against three Medium players at 24 trials per choice. Each row uses the same deal seeds. The ± number is an approximate 95% margin on the change in win rate.</p>
  </details>
  <details><summary>Did it hold up on fresh games?</summary>
  <p>We tested 2,400 new games with 384 trials per choice. Lower Brier means better forecasts. Each table type contributed 1,200 games.</p>
  <table><thead><tr><th>Table</th><th>Simulation</th><th>Value</th></tr></thead><tbody>
  <tr><td>Mixed styles</td><td>0.4913</td><td>0.4816</td></tr>
  <tr><td>All Medium</td><td>0.5670</td><td>0.5745</td></tr>
  <tr><td>Overall</td><td>0.5292</td><td>0.5281</td></tr></tbody></table>
  <p>Value helped at mixed tables and hurt at all-Medium tables. The overall drop of 0.0011 was smaller than the ±0.0046 margin. Calibration error rose from 0.81 to 1.60 pp. A model can rank moves well and still give unreliable percentages.</p>
  </details>
  <details><summary>Which version actually won more games?</summary>
  <table><thead><tr><th>Search</th><th>Wins / 100</th><th>Change</th></tr></thead><tbody>
  <tr><td>Simulation</td><td>49</td><td>—</td></tr>
  <tr><td>Combined</td><td>54</td><td>+5 ± 10.9 pp</td></tr>
  <tr><td>Value only</td><td>70</td><td>+21 ± 10.9 pp</td></tr>
  </tbody></table>
  <p>When we changed only how the search values the scoreboard, 28 losses became wins and 7 wins became losses. That gives (28 − 7) ÷ 100 = 21 percentage points. This was a follow-up using the same games. With only 24 trials, noisy forecasts may hurt the baseline. At 96 trials, V1 won 245 games versus 211 in 300 new pairs. That is +11.33 ± 6.21 percentage points. This comparison measures game wins against three Medium players. Full Hard comparisons use up to 2,048 trials per choice.</p>
  <p>These are simulated games. Different test groups and budgets make scores across studies hard to compare. See Forecast accuracy for the math.</p></details>
  </details>`
}
