import { blendLesson, blendResearch, updateBlend } from './blend-lesson.js'
import { cpuLesson, valueLesson, valueResearch, valueDemo, liveLesson, metricsLesson, metricExample, historyLesson } from './model-lessons.js'
import { markTerms, showTerm } from './glossary.js'
import { mountWalk } from './hand-walk.js'
import { researchLesson } from './research-lesson.js'
import { mountPour } from './pour.js'
import { openRelease, timelineLesson } from './release-timeline.js'
import { trialLesson } from './trial-lesson.js'
import { answerCheck, levelCheck } from './level-check.js'
import { learned, remember } from './learned.js'
import { icon } from './icons.js'
import { bindInputs, networkValues, networkLab, dealLab, endingLab, labClick } from './labs.js'

// Phones and tablets have no pointer to hover with.
const touch = () => matchMedia('(hover: none)').matches
// All hands is only offered to the site's creator, so nobody else reads about it.
let creator = false
const own = (text, others = '') => (creator ? text : others)
const used = 'Earlier scores, revealed bids, current trick and observed patterns are available. Review uses a snapshot before the decision.'
const pages = [
  ['Follow one hand', () => '<div id="walk"></div>'],
  [
    'The big picture',
    () => `
   <h3>From a hand to a recommendation</h3>
   <p>The networks choose actions inside simulated games. Simulation ranks moves. A winner forecast helps with the final odds. A solver handles small, known endings.</p>
   <details><summary>Which three networks are live?</summary>
   <ul><li><b>Bid network</b> · 35 inputs → 16 hidden units → one score per bid. It estimates round points for simulated calls.</li>
   <li><b>Card network</b> · 32 → 16 → one preference score per card. Higher means the network prefers the play.</li>
   <li><b>Winner forecast</b> · 12 → 16 → one score per seat. Convert the scores into probabilities that add to 100%.</li></ul>
   <p>One fitted formula controls how much the winner forecast contributes to the displayed odds. Open Dynamic odds to try it. These forecasts appear in both live analysis and game review for Personal decisions at 3–6 seats when later rounds remain.</p>
   <p>For a fair review we go back to the information available at your turn. Move grades use simulation. The game-win chart uses the displayed forecast. As more samples arrive the percentage can change.</p></details>
   <div class="flow"><b>Known cards</b><b>Legal choices</b><b>Play out deals</b><b>Compare odds</b></div>
   <details><summary>What does 100,000 mean?</summary>
    <p>Live analysis aims for 100,000 shared scenarios. It plays out each legal choice in each scenario, so four choices can produce 400,000 outcomes. Results appear as the work progresses. While waiting for another player or when an ending is solved, fewer scenarios may be used. A network evaluation scores a possible bid or card using weights fixed after training. Simulated players can also use rule-based strategies.</p></details>
   <details><summary>Example of network evaluations</summary>
   <p>In an earlier four-player, seven-card example, we counted evaluations over 1,000 scenarios and scaled the count to 100,000. These are illustrative estimates, not fixed costs for every decision.</p>
   <table><thead><tr><th>Position</th><th>Choices</th><th>Bid network</th><th>Card network</th></tr></thead><tbody><tr><td>Choosing a bid</td><td>8 bids</td><td>5.8 million</td><td>34.0 million</td></tr><tr><td>Leading a card</td><td>7 cards</td><td>6.8 million</td><td>29.2 million</td></tr></tbody></table>
   <p>Each evaluation scores one possible action, not an entire game. Simulated players may evaluate several legal actions at many decisions across the current and future rounds. Some use a rule-based policy instead. Counts vary with the position, policies, cached future rounds and model version. Training weights stay fixed during these evaluations.</p></details>
   <details><summary>How many trials turn into a percentage</summary>
   <ol><li>${own('In Personal view, sample', 'Sample')} opponents’ hands that fit what you know.${own(' In All hands view, use the actual remaining hands.')} Cards not dealt stay out of play.</li><li>Choose simulated playing styles. If bids are still hidden, estimate opponents’ bids. Simulate the later rounds once for this scenario.</li><li>Try each of your legal bids or cards separately in the same scenario. Finish each version of the current round using legal plays. A different bid can change who leads.</li><li>Add each player’s points from earlier rounds, the simulated current round and simulated later rounds. The highest final total gets win credit. If players tie, they share that credit equally. The real game uses a playoff instead.</li><li>Repeat with more scenarios. Average the results to estimate game-win chance, exact-call chance and round points. Personal view weights possible hands using evidence from public bids and plays.</li></ol>
   <div class="equation">Estimate = Σ(weight × result) / Σ(weight)</div>
   <p>With equal weights, 38 outright wins and four two-way ties in 100 trials give (38 + 4/2) / 100 = 40% simulated game win.</p><p>For Personal forecasts at 3–6 seats with later rounds left, also run the winner forecast on each projected end-of-round scoreboard. Average those predictions using the same deal weights. Blend the two averages using public play history and the signals in Dynamic odds. For example, 40% simulated and 60% from the winner forecast with 75% weight gives 55%.</p></details>
   <details><summary>Which engine decides what?</summary>
   <ul><li><b>Bid network</b> ranks plausible calls by expected round points.</li><li><b>Card network</b> ranks legal plays by relative advantage. Formula policies can also act. Each simulated player chooses using its own cards and public information, even though the simulation knows the full deal.</li><li><b>Endgame search</b> replaces sampled play for a solvable current round. Later rounds can still require simulation. A proof against every legal reply is stronger than a prediction under the search policy.</li><li><b>Live analysis</b> ranks choices by average game win credit and separately by round score. Daily Bid ranks by exact-call rate.</li></ul></details>
   <details><summary>Where to dig deeper</summary><p>Try Deal lab to see hidden layouts. Open Neural networks to change a candidate and inspect every input, weight and product. Endgames shows how forced outcomes differ from predictions. Review grades explains scoring and uncertainty.</p></details>`,
  ],
  [
    'The numbers',
    () => `
    <h3>What would change if I played this?</h3>
    <p>${touch() ? 'Tap a legal card once to preview it.' : 'Hover a legal card, or focus it with the keyboard.'} Your hand stays put. Live analysis looks up that action in the same set of simulations. Without a preview it shows the highest estimated game win chance. During bidding it shows the call in the stepper.</p>
    <div class="lesson-example"><b>Game win 45.0%</b><b>Exact call 90.7%</b><b>Round score 16.15</b></div>
    <p>These answer three questions. How often do I finish first overall? How often do I take exactly my target this round? What is my average score for this round? Open a number below for the details.</p>
    <details><summary>Round score</summary>
    <p><b>Round score</b> is the average number of points you earn this round. For every trial count the tricks already won plus the simulated ones. Add 10 if the total matches your call. Average using the deal weights described in the next chapter.</p>
    <div class="equation">E[points] = E[tricks] + 10 × P(exact)<br>7.08 + 10 × 0.907 ≈ 16.15 points</div>
    </details>
    <details id="learn-exact"><summary>Exact call</summary>
    <p><b>Exact call</b> is the chance of winning exactly the number of tricks you called. Each call that comes true earns 10 extra points.</p>
    </details>
    <details id="learn-tricks"><summary>Tricks won, under, exact and over</summary>
    <p><b>Under / Exact / Over</b> split the distribution at your target. The histogram gives the chance of each final trick total. Its tallest bar fills the available height. Bars are relative to that peak. ${touch() ? 'The number under a bar is the trick total.' : 'Hover to read the probability.'}</p>
    </details>
    <details id="learn-win"><summary>Game win</summary>
    <p><b>Game win</b> is your chance of finishing the whole game in first place. It combines simulation and the winner forecast in Personal view at 3–6 seats when later rounds remain. Otherwise it uses simulation alone. Simulation adds current scores, round points and simulated later rounds. A tie among k leaders earns each 1/k in the model. The game itself plays one-card playoffs. <b>Lead after round</b> runs the same calculation before adding later rounds. “Now” is the scoreboard entering this round.</p>
    </details>
    <details id="learn-marks"><summary>Best, Worst, W and L marks</summary>
    <p><b>Best / Worst</b> mark the highest and lowest simulated game win chance among legal cards. Narrow hands use ↑ and ↓. Ties share the label. A small gap may be noise. <b>W / L</b> mean guaranteed win or loss of this trick under every legal reply. Losing a trick can protect a ten-point bonus.</p>
    </details>
    <details><summary>Percentage points and score points</summary>
    <p>Going from 67% to 100% gains 33 percentage points (pp). A lead large enough to survive a bad round can make a costly scoring mistake barely change your chance of finishing first. The round-points recommendation maximizes expected points. The game recommendation can also benefit from denying a rival a bonus.</p>
    </details>`,
  ],
  [
    'Daily Bid',
    () => `
    <h3>How Daily Bid is scored</h3>
    <p>Daily Bid uses the same seven hands for everyone on a given UTC day. Unlimited practice lets you change the number of hands, player and card ranges, and time limit.</p>
    <p>In the daily challenge, three through six players each occur with 20% probability, seven and eight with 10% each. Each legal round size is equally likely for that table. You have 15 seconds per hand. For every bid, live analysis samples the same 10,000 possible deals in Daily Bid or 4,096 in unlimited practice and plays out this round with the bid as your target. This can change both the leader and the cards played. The chance for each bid is the fraction that hit exactly. The chances across bids need not sum to 100%.</p>
    <p>Start at 100 points per hand and subtract the difference between the best and chosen exact-call percentages. At 65% versus 50% you earn 85 points. A timeout earns zero. The maximum is 100 times the number of hands, normally 700. These are estimates and a very small gap may be sampling noise.</p>`,
  ],
  [
    'Deal lab',
    () => `
    <h3>One hidden deal, three possible leads</h3>
    <p>Try a fresh three-card round. You called two and lead 8♠, A♣ or 2♣. Draw a world, inspect the hands, then average hundreds of worlds. Everyone must follow suit. A <b>ruff</b> is playing a spade when void in the non-spade suit led. A higher spade can still beat it.</p>
    ${dealLab()}
    <h4>How the live sampler works</h4>
    <details><summary>Personal</summary>
    <p><b>Personal</b> starts with your hand and publicly played cards. Remove both from the deck. A player who failed to follow a suit cannot hold it now. For each constrained seat, enumerate possible suit counts and weight each by the product of the ways to select those cards times the number of ways to complete the remaining constrained hands. Shuffle ranks within suits. Deal the free slots uniformly and leave the remainder out of play.</p>
    </details>
    ${own(`<details><summary>All hands</summary>
    <p><b>All hands</b> fixes the real hands and out-of-play cards. Both modes keep sealed bids hidden and ignore CPU settings. ${used} Switching views pauses and preserves each calculation at that position.</p>
    </details>`, `<details><summary>What else is used?</summary>
    <p>Sealed bids stay hidden and CPU settings are ignored. ${used}</p>
    </details>`)}
    <details><summary>Why weight a deal?</summary>
    <p>Once bids are public, restore already played cards to each proposed hand and estimate a bid. A big discrepancy makes that deal less plausible. A recent overtake or duck contributes evidence only when the reconstructed hand could do either. Forced behavior carries no such penalty.</p>
    </details>
    <details><summary>Deal weight formula</summary><p>For each rival let d be actual minus estimated bid. The estimate blends learned and formula bids by the inferred style and adds a smoothed signed bias. Multiply 1 / (1 + (d/1.5)²) over opponents and raise to 1 / max(1, opponents/4). Multiply by the square root of the likelihood product for up to six recent replies in public tricks. The default chance of taking the lead when given a choice is 0.78, replaced by the on-target overtake rate or 0.4 + 0.55 × ruff rate on an off-suit opportunity. A duck uses the complement. Bidding, open hands and solved layouts use unit weight.</p></details>`,
  ],
  [
    'Simulation',
    () => `
    <h3>Run the future many times</h3>
    <div id="pour"></div>
    <p>Monte Carlo means estimating an average by sampling. For each deal, try every legal choice using the same rival bids, future scores and starting random seed. A higher call can change who leads. Each simulated player sees its own hand and the public position. Choices can lead to different subsequent decisions.</p>
    ${trialLesson()}
    <details><summary>Who plays the simulated hands?</summary>
    <p>For the current round, a simulated seat draws a formula or neural policy from its observed style. In later rounds each new deal gets one common policy for all seats, chosen evenly between the two. Two-seat card play uses the formula. Later scores can be reused across choices because every round is freshly shuffled. Equal future skill can understate an advantage over weaker players.</p></details>
    <details><summary>Does the total bid matter?</summary>
    <p>Yes, indirectly. With 11 calls for 12 tricks, at least one player must win more than called. With 13 calls someone must fall short. When totals match, everyone can still miss. The engine plays out individual targets and shared trick winners. The live card network infers this indirectly. An experimental 44-input version also sees explicit excess demand, rivals on target and remaining trump control. The Details panel displays the imbalance after calls are public.</p>
    <p>Need zero more? Try to duck. Need every remaining trick? Try to win them all. Already over or unable to reach the target? Seek extra points. These are tendencies. The formula also considers higher cards already seen, holding a long suit, shedding a singleton, likely trump threats and other players’ targets.</p></details>
    <details><summary>How many trials?</summary>
    <p>The animation gives 300 games one vote each. Live analysis gives likelier deals a bigger vote.</p>
    <p>Live analysis publishes at 48 trials per choice, then doubles with increments capped at 25,000 until 100,000. Refine continues to 500,000. Waiting for another player caps at 2,048. A solved last trick needs only one evaluation. A position change clears the search. The shared scores for up to 100,000 future deals are cached by table and hand size.</p>
    <p>Hard bids like Medium and searches its cards with 128 trials per choice. Bold and Cautious use 32. A time limit can stop them sooner, and forced plays need no search. Medium bids from a small learned network and plays cards by a formula. Easy takes a uniform random legal play 35% of the time and uses Medium otherwise. CPU identities are excluded from the forecast.</p></details>
    <details><summary>How the formula player bids and plays</summary>
    <p>Let n be player count, k hand size and r rank from 2 to 14. Set h = (r − 2) / 12 and t = (1 − min(1, (n − 1) × k / 36)) raised to 14 − r. A spade contributes 0.26 + 0.49h + 0.25t. Other cards contribute (0.65t + 0.35 × hⁿ⁻¹) × (1 − 0.55/n). With a spade, add 0.15 per void plain suit. Round to the nearest legal bid. With one card, count higher cards of its suit plus all spades if it is a plain card. Call one if (1 − count / 51) raised to n − 1 exceeds 0.5. These are heuristics.</p>
    <p>Easy shifts this call randomly by −1, 0 or 1. Medium, Hard, Cautious and Bold bid from a separate learned estimate instead. Random samples every bid and play uniformly from legal choices. Mystery draws a profile once per game.</p>
    <p>Medium promotes rank by one per higher card already seen in that suit. Strength adds 16 for a spade. On lead, prefer high promoted rank when seeking wins and low strength when avoiding. A known void with possible trump costs 7 when the rival wants wins. Leading low into someone avoiding gets a 0.65 boost. On reply, avoiding favors the strongest loser. Seeking favors winners and, in last seat, the cheapest winner. A low singleton discard with a spade held gets a 9 boost. Random noise from 0 to 0.7 breaks close decisions. These values rank plays internally.</p></details>
    <details><summary>Learning a follow-up with hidden hands</summary><p>With 3–6 cards left in an unsolved Personal decision, a tree considers up to two later decisions by the actor. Keys contain only the chosen play and subsequent visible cards. Live analysis uses 1,024 warmup deals, Hard up to 128, and Bold and Cautious up to 32. At most 4,096 nodes are stored. During training, try unvisited moves then add √(1.4 × ln(parent visits + 1) / move visits) to each weighted mean. The reward is end-of-round first-place credit (a tie counts as half here) + 0.01 × round score + 0.2 × tanh(score lead / 10). Evaluation uses separate samples, no exploration bonus and a fallback policy when a node has fewer than eight visits per option on average.</p></details>`,
  ],
  [
    'Neural networks',
    () => `
    <h3>Follow a choice through the network</h3>
    <p>Try a bid or a card. Each dot on the left describes one fact, such as how many tricks you need. The middle dots combine those facts. The right dot gives a score for that choice.</p>
    <p><b>${touch() ? 'Tap' : 'Hover or tap'} a left dot</b> to see what it means. You can also choose an input below the diagram. Switch cards to see which numbers change.</p>
    <details><summary>What do the numbers mean?</summary>
    <p>An <b>input</b> is one fact written as a number. Yes becomes 1 and no becomes 0. Counts are often divided by a fixed number. Four players becomes 4 ÷ 5 = 0.8. That does not mean an 80% chance.</p>
    <p>A <b>plain suit</b> is any suit except spades. A <b>void</b> means you have none of a suit. A <b>ruff</b> means you play a spade because you cannot follow the plain suit led. A <b>singleton</b> is your only card of a suit.</p>
    <p>A <b>weight</b> is a multiplier learned from practice games. Multiply an input by its weight to get its <b>product</b>, the amount it adds or subtracts. A <b>neuron</b> adds these products and turns the sum into a number between −1 and 1. All 16 middle neurons contribute to the final score.</p>
    <p>For bids, the score estimates round points. For cards, a higher score means the model prefers that play. Live analysis gets percentages by counting outcomes across simulated games.</p></details>
    ${networkLab()}
    <details><summary>Compare every candidate in this example</summary>${['bid', 'card']
      .map((kind) => {
        const choices = kind === 'bid' ? [0, 1, 2, 3] : [45, 25, 13]
        const rows = choices.map((action) => networkValues(kind, action))
        const best = Math.max(...rows.map((r) => r.output))
        return `<h4>${kind === 'bid' ? 'Bid network' : 'Card network'}</h4><table><thead><tr><th>Choice</th><th>Raw</th><th>${kind === 'bid' ? 'Expected pts' : 'Relative score'}</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.output === best ? 'highlight' : ''}"><td>${kind === 'bid' ? i : ['8♠', 'A♣', '2♣'][i]}</td><td>${r.raw.toFixed(4)}</td><td>${r.output.toFixed(4)}</td></tr>`).join('')}</tbody></table>`
      })
      .join(
        '',
      )}<p>Gold marks the highest score. The card model learns which of two plays is better. Only the gap between their scores matters. A score of 0.8 does not mean an 80% chance of winning.</p></details>
    <details><summary>Inside one neuron · the equations</summary>
    <p>Multiply every input by its learned connection weight, add the products, then apply tanh to compress the result between −1 and +1. The output is a weighted sum of 16 such values plus a bias. A constant 1 input provides hidden biases. The output ranks actions. Live analysis obtains win percentages by simulation.</p>
    <div class="equation">hᵢ = tanh(Σⱼ wᵢⱼ xⱼ)<br>score = b + Σᵢ vᵢ hᵢ</div>
    </details>
    <details><summary>Bid network · 35 → 16 → 1 · 577 weights</summary>
    <p>30 inputs describe hand and table, including player count, fraction dealt, spade control, short suits, longest suit, exposed honors and consecutive top cards. Five describe the candidate call, its signed and absolute differences from the formula, and flags for zero and one. The network predicts (round points − bid) / 10. Recover expected points by multiplying by 10 and adding the bid.</p>
    <p>The learned policy tests calls within three of a formula guess, clipped to legal calls. The live comparison searches every legal bid.</p></details>
    <details><summary>Reproduce the formula bid</summary>
    <p>Let n be players, m cards per player, r rank, h = (r − 2)/12 and t = (1 − min(1, (n − 1)m/36)) raised to (14 − r).</p>
    <ul><li>Spade contribution = 0.26 + 0.49h + 0.25t.</li><li>Plain contribution = (0.65t + 0.35h raised to (n − 1)) × (1 − 0.55/n). Only h is exponentiated in the second term.</li><li>Sum the contributions. With a spade, add 0.15 per empty plain suit. Round to nearest integer and cap at m.</li><li>For one card only, let k = 14 − r for a spade, otherwise k = 27 − r. Bid one if (1 − k/51) raised to (n − 1) exceeds 0.5, else zero.</li></ul></details>
    <details><summary>Card network · 32 → 16 → 1 · 529 weights</summary>
    <p>Inputs include remaining cards, need, hand strength, voids, trump length, current winner’s target, card rank, remaining higher ranks and whether winning now is useful. Every legal card receives a relative score. Higher wins the model’s vote. The number has no direct probability interpretation.</p></details>`,
  ],
  [
    'Endgames',
    () => `
    <h3>Which outcomes can be proved?</h3>
    <div class="flow"><b>Visible cards</b><b>Legal replies</b><b>Trick winner</b><b>Round scores</b></div>
    <details><summary>One trick</summary>
    <p>A card that cannot beat the current winner is a guaranteed loss. Otherwise ask whether any player still to act can beat it, and whether all can legally duck together. In Personal the test matches unseen cards to distinct hand slots, respecting known voids and follow-suit obligations. Extra cards may be dead.${own(' All hands checks the actual legal replies.')} A displayed 100.0% from sampling alone never earns the W tag.</p>
    </details>
    <h4>Why lead the spade?</h4>
    <p>You have five wins, called seven and hold 8♠ A♣ 2♣. Six higher clubs are unseen and only four cards are out of play. At least two clubs must be live, so leading 2♣ guarantees a loss. But who leads next? Switch between the two lines below to see why it matters.</p>
    ${endingLab()}
    <p>Here 2♠ is the only unseen spade. Leading 8♠ draws it if live. Cashing A♣ next secures at least seven tricks. You still risk winning the last trick. This example demonstrates one possible sequence, while Monte Carlo estimates how frequently each outcome happens across many deals and replies.</p>
    <details><summary>Whole round</summary>
    <p>With at most seven cards in the acting hand the solver tries a full layout, either visible, or deduced by assigning cards with only one possible owner when no cards are dead. It can also recognize an unbeatable last trick. It searches legal replies, caches positions between tricks and falls back to sampling for every action if it exceeds 100,000 nodes.</p>
    <p>At each turn pick the continuation maximizing that player’s round points, then minimizing the strongest rival’s cumulative score. Remaining ties use ascending card ID. <b>Projected play</b> illustrates that assumption. A <b>forced round result</b> means all legal replies agree. The min–max trick range includes hostile play. A separate proof asks whether some strategy can make the call against every reply. Later rounds still require simulation.</p>
    </details>`,
  ],
  [
    'Details panel',
    () => `
    <h3>Reading the comparison</h3>
    <p>Open <b>Choices</b> to compare actions, <b>Players</b> for opponents’ goals and odds, <b>Cards</b> for suit information, or <b>Method</b> for assumptions and sampling error. The selected choice follows you between sections.</p>
    <details><summary>Choice comparison</summary>
    <p>Select any action to inspect it without playing it. Each row shows estimated game win, exact call and expected round score. Win ties are ordered by expected points, then exact-call probability.</p>
    </details>
    <details><summary>Where the tricks come from</summary>
    <p>Wins is the chance that card eventually takes its trick under the selected plan. Trumped counts cases where it followed the non-spade lead and a spade won. Other losses include discards. These are conditional on the plan, so each card’s row can change.</p>
    </details>
    <details><summary>Public clues and unseen cards</summary>
    <p>Left counts cards in each hand. Void means a player has failed to follow. Unseen excludes your cards and every exposed play. Led counts tricks opened in the suit. Live is the sum of the estimated probabilities that each unseen rank is held by a rival. If one spade remains and Live is 0.4, roughly 40% of the weight puts it in play.</p>
    </details>
    <details><summary>Trump risk</summary>
    <p>Spades is the mean count left, No ♠ the probability of none. Each other suit shows the joint chance of holding a spade and being void in that suit. A player may still decline to trump.${own(' In All hands you can inspect the actual remaining and unused cards.')}</p>
    </details>
    <details><summary>Can everyone follow suit?</summary>
    <p>At bidding, count ways to place the 13 minus your suit count among all unseen slots. For each rival allocate at least one or two of the suit, multiply the binomial counts for those seats and the unused slots, sum valid allocations and divide by all placements. This exact initial probability ignores subsequent plays.</p>
    </details>
    <details><summary>Likely targets</summary>
    <p><b>Likely targets</b> shows tricks won versus called, a possible goal and estimated chance to hit it. <b>By choice</b> puts your actions in columns. The game-win rows divide 100% per column. Exact-call rows need not add to 100% because several players can succeed or miss together.</p>
    </details>
    <details><summary>Observed play</summary>
    <p>Exact counts completed calls hit. Overtakes counts replies taking the lead while on target. Ruffs counts spades played when void in a plain suit. Denominators are the relevant observed opportunities. Forced plays can enter these counts.</p>
    </details>
    <details><summary>Player tags and trick timing</summary>
    <p>After three rounds, hitting at least 75% earns Accurate caller. For Undercalls, at least half the rounds must end above the bid and these misses must outnumber the opposite misses by two or more. Overcalls reverses this rule. After five off-suit opportunities, playing a spade at least 75% of the time earns Trumps often. At most 20% earns Rarely trumps. After five replies on target, taking the lead zero times earns Stays low and at least half earns Overtakes.</p>
    <p>Each box is one trick. A green check or underlined spade is a win. Gold indicates an optional spade, proved by playing a plain card later after leading or ruffing with a spade. Each completed round label is green for exact, yellow for off by one and red otherwise.</p>
    <p>For rounds with at least three tricks, place each trick’s midpoint in the first, middle or final third. A timing tag requires at least five wins or optional spades across three or more rounds, with at least 60% in one third. Among at least three multi-win rounds, two thirds must have consecutive wins for Wins in runs, or early and late wins with no consecutive wins for Spreads wins.</p></details>
    <details><summary>How history changes a simulation</summary><p>A table trained on 106,500 paired deals compares two simulated styles by seat count, hand size, call capped at six and exact result. Add the log likelihood ratios and use 0.05 + 0.9 / (1 + exp(−0.8 × sum)) for learned style probability. Bid shift = (overcalls − undercalls) / (rounds + 6). Smoothed ruff rate = (ruffs + 3) / (void plays + 6). On-target push rate = (overtakes + 1) / (on-target replies + 6). Timing tags describe history only. They reset on a new game.</p></details>`,
  ],
  ['CPU styles', cpuLesson],
  ['Game value', valueLesson],
  ['Dynamic odds', () => blendLesson(creator)],
  ['What is live', liveLesson],
  ['Forecast accuracy', metricsLesson],
  [
    'Training',
    () => `
    <h3>How the networks learned</h3>
    <p>Both networks practiced on simulated deals. Their weights were then frozen, so nothing is trained while you play.</p>
    <details><summary>The bid network</summary><p>Training used 1,000,000 seeded deals at 2–10 seats and 4,715,717 bid examples. Opponents mixed formula, Easy and previous-network bidding.</p></details>
    <details><summary>The card network</summary>
    <p>The base model compared 600,000 action pairs on 109,764 deals. Six more generations added 3.6 million pairs along the live model’s training path. Each target is the difference in (own round points − 0.35 × mean opponent points) / 10 from two plays with matched continuations. Both networks trained for four passes using squared error and Adam. Batch sizes were 256 bids and 128 card pairs. The initial learning rate was 0.003.</p>
    </details>
    <details><summary>How the weights change</summary><p>The bidder learns from the gap between its predicted value and the observed value. The card network learns from the gap between two cards’ predicted score difference and their observed difference. Squaring the error penalizes big misses more. Backpropagation works backward from that error to find which changes to the weights would reduce it. At a tanh unit with activation h, the gradient gets multiplied by 1 − h².</p><p>Adam smooths these gradients and their squares using decay factors 0.9 and 0.999. It corrects for starting at zero, scales the step by the root of the second average and adds 10⁻⁸ to the denominator. At pass index e starting from zero, the base rate is divided by 1 + 0.5e for bidding or 1 + 0.35e for play. The browser runs the resulting fixed weights. It updates player tendencies during a game without retraining either network.</p></details>
    <details><summary>Iterative self-play and validation</summary><p>A separate 12-generation experiment started each network from its parent. Each seat drew the parent 75% of the time and an archived policy otherwise. Exploration took a random legal play 8% of the time when possible. The starting learning rate was 0.0007. Each generation used 600,000 pairs and 40,000 paired evaluation deals at 3–10 seats. Generation 6 won the screening test. In a fresh 10,000 matched four-player games it won 30.89% versus 24.44% for the base model. This measures play strength against a fixed field. Generation 6 now supplies the neural card choices in simulated continuations for the live analysis, Hard search, review and Daily Bid. Heads-up play keeps the formula policy.</p></details>
    ${researchLesson()}`,
  ],
  ['Experiments', () => valueResearch() + blendResearch()],
  ['Model history', timelineLesson],
  ['Research studies', historyLesson],
  [
    'Review grades',
    () => `
    <h3>How much did the choice matter?</h3>
    <details><summary>Before play</summary>
    <p><b>Before play</b> shows the table at your decision. <b>Completed trick</b> reveals the cards in play order and highlights the actual winner. The analysis always starts before the decision.</p>
    </details>
    <details id="learn-missed"><summary>Missed</summary>
    <p><b>Missed</b> shows the gap to the best expected round score and the gap to the best game win chance. Different moves can maximize these goals. Card play totals add the gaps across a round, excluding the bid. For example, two plays costing 0.5 and 1.2 expected points add to 1.7 points of missed opportunities. This sum can exceed the score available because later decisions can revisit the same opportunity.</p>
    </details>
    <details id="learn-accuracy"><summary>Bidding accuracy and card play accuracy</summary>
    <p><b>Bidding accuracy and card play accuracy</b> each start at 100%. For every decision, subtract the difference in percentage points between the best estimated game win chance and the chosen action’s chance. Use the information the player had at the time. Each score covers the full game for the selected player, even when browsing just one round. Forced plays are skipped. Close choices count at their estimated gap, so sampling noise can lower the score.</p>
    <div class="equation">Bid gaps of 3 pp, 0 pp and 5 pp<br>100% − 8 pp = 92% bidding accuracy</div>
    <p>This measures cumulative missed opportunities. A player can make the best bid and still miss the call. The percentages update as analysis finishes. If the gaps add up to more than 100 pp, the score goes below zero. More decisions create more chances to lose accuracy. Use the average drop in the map to compare categories or games with different decision counts.</p>
    </details>
    <details id="learn-top"><summary>Top choices, Close and average win drop</summary>
    <p><b>Top choices</b> counts non-forced decisions tied for the highest estimated game win. <b>Close</b> counts smaller estimates whose gap is within its approximate paired sampling margin. <b>Avg. win drop</b> averages the percentage-point gap to the best game choice across all evaluated non-forced decisions, including zero gaps. It is a per-decision average. Adding the drops cannot tell you how the game would have ended.</p>
    </details>
    <details id="learn-grades"><summary>Mistakes and blunders</summary>
    <p>Forced means you had one legal action. Changes in win chance can come from other players’ moves. Forced plays carry no penalty and do not inflate your top-choice count. After checking for a tie or Close result, the grade is Inaccuracy below the round’s mistake threshold, Mistake up to the blunder threshold, then Blunder. On the final round these thresholds are 4 and 10 pp. Expected points missed uses the best round score independently. The timeline plots the chosen action’s game win chance. Adjacent bars also reflect new information and opponents’ actions.</p>
    </details>
    <details><summary>Why the thresholds change</summary><p>Starting from tied scores, simulate 4,096 game paths per table size. For each number of rounds left, including the current one, compare your win credit with and without ten additional points. Average over seats and split ties. At four seats this bonus changes win credit by 16.9 pp over 13 rounds and 69.4 pp over just one round. This is a reference based on equal skill, not a prediction about the current leader.</p><div class="equation">Scale = min(1, √(current bonus impact ÷ final bonus impact))<br>Mistake = 4 pp × scale<br>Blunder = 10 pp × scale</div><p>Games with another round order use the same measurement, taken for that order. The square root softens the adjustment. Four-player first-round thresholds are approximately 2.0 and 4.9 pp. The choice of thresholds is a grading convention. The displayed win estimates and accuracy deductions stay in original units.</p></details>
    <details><summary>Bids &amp; plays by round</summary>
    <p><b>Bids &amp; plays by round</b> uses dark green for every choice tied for the highest expected round score, including choices that also maximize game win. Blue marks choices that maximize game win alone. The gradient turns red at this round’s blunder threshold. Close estimates stay on the green side. Gray means forced. Bidding results show actual hits separately from forecast quality.</p>
    <p>Review starts with 256 trials per decision and extends to 1,024 trials when the gap reaches the smaller of 2.5 pp and the round’s mistake threshold. Deeper Personal evaluations replace earlier grades.${own(' All hands stays separate.')} Late grades can change as estimates settle.</p>
    </details>
    <details id="learn-odds"><summary>The chance to win chart</summary>
    <p>The chart on the overall page follows every player at once. It simulates the rest of the game from the real hands, so one player’s gain is another’s loss and the chances add up to 100%. A player’s own page hides what they could not see, so the two can differ for the same moment. Red dots use the player’s own view: they mark choices that were wrong at the time, whatever happened next.</p>
    </details>
    <details id="learn-hands"><summary>Hand opportunities</summary>
    <p>Each starting hand is judged before any card is played. Best exact call is the chance of making the bid that is easiest to hit, averaged over the rounds. Expected points adds up what the best bid was worth in each round. High numbers mean good cards. Compare them with the points scored to see how much came from the deal.</p>
    </details>
    <h4>How confident is the comparison?</h4>
    <p>Effective samples = (Σ weights)² / Σ squared weights. Uneven weights reduce this count. Top two on the same deals compares the best and runner-up for each goal. It uses their paired differences, so a favorable deal for both does not inflate uncertainty as much as two independent samples would.</p>
    <details><summary>Approximate 95% margins</summary><p>For probability p and effective count n, the displayed half-width is 1.96 × √(p(1−p)/n + 0.96/n²) / (1 + 3.84/n). For points it is 1.96 × √(weighted variance / n). For N paired outcomes with differences d and weighted gap g, the margin is 1.96 × √(N × Σ w²(d−g)² / (N−1)) / Σ w. A solved round has no sampling margin for its own score. Alternative strategies, repeated checking and selecting the best of many noisy choices can create other errors.</p></details>
    <details><summary>Calibration</summary>
    <p>Group forecasts into ten probability bins. Compare average prediction with actual frequency per bin. Expected calibration error is the count-weighted mean absolute difference. Brier score averages squared probability error. In 4,000 simulated balanced games the win forecast averaged 24.27% versus 23.18% observed. In 4,000 mixed games it was 38.64% versus 49.33%. Extra samples reduce random error, but skill assumptions can still be wrong.</p>
    </details>`,
  ],
]

const levels = [
  ['Start here', ['Follow one hand', 'The big picture']],
  ['Read the odds', ['The numbers', 'Details panel', 'Review grades', 'Daily Bid']],
  ['How it works', ['Deal lab', 'Simulation', 'Neural networks', 'Game value', 'Dynamic odds', 'Endgames', 'CPU styles']],
  ['Research archive', ['What is live', 'Forecast accuracy', 'Training', 'Model history', 'Experiments', 'Research studies']],
]
// Reading order follows the levels.
export const order = levels.flatMap(([, names]) => names)
const lessons = new Map(pages)
export const lesson = (name, asCreator = creator) => {
  creator = asCreator
  return lessons.get(name)()
}
// Where each number beside the table and after a game is explained.
export const topics = {
  win: ['The numbers', 'learn-win'],
  exact: ['The numbers', 'learn-exact'],
  tricks: ['The numbers', 'learn-tricks'],
  marks: ['The numbers', 'learn-marks'],
  accuracy: ['Review grades', 'learn-accuracy'],
  missed: ['Review grades', 'learn-missed'],
  top: ['Review grades', 'learn-top'],
  grades: ['Review grades', 'learn-grades'],
  odds: ['Review grades', 'learn-odds'],
  hands: ['Review grades', 'learn-hands'],
}

export function openGuide(dialog, { topic, playing, example, creator: asCreator } = {}) {
  creator = Boolean(asCreator)
  dialog('How analysis works', '<div id="guide"></div>')
  const root = document.querySelector('#guide')
  bindInputs(root)
  const [topicPage, anchor] = topics[topic] ?? []
  let page = topicPage ?? order[0]
  // An offer, not a detour. The guide still opens at the start.
  const { last } = learned()
  let resume = !topic && order.includes(last) && last !== order[0] ? last : undefined
  let seen, dwell
  // A chapter counts as read once its end has been on screen for a few seconds.
  function track() {
    seen?.disconnect()
    clearTimeout(dwell)
    const name = page
    seen = new IntersectionObserver(([entry]) => {
      clearTimeout(dwell)
      if (entry.isIntersecting) dwell = setTimeout(() => {
        seen.disconnect()
        if (root.isConnected && root.closest('dialog').open) tick(remember({ read: name }).read)
      }, 4000)
    }, { root: root.closest('dialog') })
    seen.observe(root.querySelector('.guide-next'))
  }
  function tick(read) {
    for (const button of root.querySelectorAll('.guide-tabs button')) {
      const done = read.includes(button.dataset.open)
      button.classList.toggle('read', done)
      if (done && !button.querySelector('.icon')) button.insertAdjacentHTML('beforeend', icon('check') + '<span class="sr-only"> (read)</span>')
    }
    root.querySelectorAll('.guide-levels button').forEach((button, i) => {
      if (levels[i][1].every((name) => read.includes(name))) button.querySelector('i').innerHTML = icon('check')
    })
  }
  function show(anchor) {
    const at = order.indexOf(page)
    const level = levels.findIndex(([, names]) => names.includes(page))
    const go = (name, text, style) => `<button class="${style}" data-open="${name}">${text}</button>`
    root.innerHTML = `<div class="guide-levels" role="group" aria-label="Level">${levels.map(([name, names], i) => `<button data-open="${names[0]}" aria-pressed="${i === level}"><i>${i + 1}</i>${name}</button>`).join('')}</div>
      <div class="guide-tabs" role="group" aria-label="${levels[level][0]}">${levels[level][1].map((name) => `<button data-open="${name}" aria-pressed="${name === page}">${name}</button>`).join('')}</div>
      ${resume ? `<button class="plain guide-resume" data-open="${resume}">Pick up at ${resume} ${icon('right')}</button>` : ''}
      <article>${lesson(page)}</article>
      ${levels[level][1].at(-1) === page ? levelCheck(levels[level][0]) : ''}
      <div class="guide-next">${at ? go(order[at - 1], '← Back', 'plain') : '<span></span>'}${at + 1 < order.length ? go(order[at + 1], order[at + 1] + ' →', 'outline') : ''}</div>
      ${playing ? '<div class="guide-return"><button class="gold full" data-do="close">Back to game</button></div>' : ''}`
    const walk = root.querySelector('#walk')
    if (walk) mountWalk(walk)
    const pour = root.querySelector('#pour')
    if (pour) mountPour(pour)
    markTerms(root.querySelector('article'))
    const folds = root.querySelectorAll('article details')
    if (folds.length > 2) root.querySelector('article').insertAdjacentHTML('afterbegin', '<button class="plain guide-expand" data-expand aria-pressed="false">Open all details</button>')
    resume = undefined
    tick(topic || page !== order[0] ? remember({ last: page }).read : learned().read)
    track()
    const scroller = root.closest('dialog')
    scroller.scrollTop = 0
    const target = anchor && root.querySelector('#' + anchor)
    if (target) {
      target.open = true
      if (example) target.querySelector('summary').insertAdjacentHTML('afterend', example)
      target.classList.add('found')
      scroller.scrollTop = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 90
    }
  }
  root.addEventListener('click', (e) => {
    const button = e.target.closest('button')
    if (!button) return
    if (button.dataset.term) return showTerm(button, root.closest('dialog'))
    if (button.dataset.answer) return answerCheck(button)
    if (button.dataset.release) return openRelease(button)
    if (button.dataset.pour !== undefined) return
    if (button.dataset.expand !== undefined) {
      const open = button.getAttribute('aria-pressed') !== 'true'
      for (const fold of root.querySelectorAll('article details')) fold.open = open
      button.setAttribute('aria-pressed', String(open))
      button.textContent = open ? 'Close all details' : 'Open all details'
      return
    }
    if (button.dataset.mix) return updateBlend(button, root)
    if (button.dataset.gap !== undefined || button.dataset.prob !== undefined) {
      const isGap = button.dataset.gap !== undefined
      const key = isGap ? 'gap' : 'prob'
      const choice = button.dataset[key]
      const lab = button.closest('.lab')
      const expanded = lab.querySelector('details')?.open
      lab.outerHTML = isGap ? valueDemo(Number(choice)) : metricExample(Number(choice))
      if (expanded) root.querySelector('.value-demo details').open = true
      root.querySelector('[data-' + key + '="' + choice + '"]').focus({ preventScroll: true })
      return
    }
    if (button.dataset.open) {
      page = button.dataset.open
      show()
      root.querySelector('.guide-tabs [aria-pressed=true]').focus({ preventScroll: true })
    } else labClick(button)
  })
  show(anchor)
}
