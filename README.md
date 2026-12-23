# Diminishing Bridge

Play a complete game in a browser with 2–10 human and CPU players. A single Node process serves the site, deals cards and validates every action over WebSockets. No account, database or model training is required.

## Start a table

Use Node 22 or newer.

```sh
npm ci
npm start
```

Open [the game](http://127.0.0.1:3000). If that port is occupied, use `PORT=3102 npm start` and open [port 3102](http://127.0.0.1:3102). The first visit deals a four-player practice game. **New game** creates a lobby where you can name yourself, invite friends, and add Easy, Medium or Hard CPUs individually. Two players can start immediately. Pick **Join table** to enter a code. To simulate two humans locally, use a separate browser or private window for the invite.

The default server listens only on this computer. For a trusted local network, start it with `HOST=0.0.0.0 PORT=3000 npm start` and open the computer’s LAN address on the host browser before copying the invite. A link to 127.0.0.1 only works on the host computer.

For internet play, run one always-on Node instance with npm ci and npm start, HOST set to 0.0.0.0 and the platform's assigned PORT. Use HTTPS with WebSocket upgrade support and preserve the original Host header. A static host alone cannot run the game server. This is a prototype for trusted groups. Anyone with a code can join a lobby. Add abuse limits and persistent storage before operating a public service.

## Rules and recovery

- Shuffle all 52 cards for every round. Start with floor(52 / player count) cards each and decrease by one to a final one-card round. Unknown leftover cards are out of play.
- Call from zero to the hand size. Reveal all calls together. Randomly choose among the highest callers to lead.
- Play clockwise. Follow the led suit whenever possible. The highest spade wins, otherwise the highest card of the led suit wins. Aces are high. The winner leads next.
- Earn one point per trick plus ten for hitting the exact call. Only tied leaders play an additional one-card round. Repeat if needed.
- The host advances rounds. If the host disconnects, another connected player takes over. Reload the same tab to recover your seat. The host can replace an offline player with a Medium CPU.
- Tables and move history live in memory. They expire after six hours with no connections and are lost when the server restarts. Review a game before the host starts a rematch.

## Reading the coach

The switch hides or shows analysis. Use the call stepper or hover a legal card to preview a choice. Without a hovered card, play estimates use the recommended move for game win. Select the simulation count for the full comparison, including each player's estimated chance of winning. The histogram shows tricks won this round under the selected action. After the game, **Review game** steps through calls and plays from each actor’s perspective.

**Personal** uses the acting hand, known plays, remaining card counts and inferred voids. In a private live game the server withholds other hands. **All hands** uses every remaining hand and the resulting dead cards. It is available in quick practice, in a lobby whose host explicitly opted in, and after the final score. In either view, simultaneous calls are hidden until everyone commits. CPU players always use personal information.

**Compare** lets you inspect a different call or card without playing it. Under, Exact and Over refer to the total number of tricks relative to the call. Expected points include tricks already won and the expected ten-point bonus. In simulations the card chart shows each remaining card’s chance to win under the selected plan. Its “Trumped” column counts plays in the led plain suit where a spade won, even if another plain card also beat yours. The individual percentages depend on the strategy after the chosen action, so a high card can be worth less when you are trying to duck.

In **Game win by choice**, each column is one possible action by the acting player. The player rows divide 100% of game wins, subject to rounding. In **Exact call by choice**, those same rows are each player's chance to match their own bid for the round. Multiple players can succeed. During bidding the model estimates opponents' simultaneous calls independently of your choice. Changing your bid can still change the lead, the way you play and their results.

**How much does skill matter?** compares the modeled result to a sensitivity check. The check rotates the simulated scores of later rounds among seats, keeping the current choice, current round results and scoreboard fixed. That gives every seat the same marginal distribution of future performance over many draws. It is an approximation to equal skill. It does not replay the whole game with identical players. A large difference means the estimate depends heavily on which strategies the simulator assigns to seats.

Switching between Personal and All hands pauses the previous analysis. Returning to a perspective in the same position resumes it, including extended searches. Changing the position, refreshing the page, or turning analysis off clears the two searches.

During bidding, **Can everyone follow suit?** counts all ways to distribute the unseen cards of each suit among the opponents and unused deck slots. In Personal this gives an exact initial deal probability for everyone to hold at least one or at least two. It ignores subsequent discards and tells you nothing about when you will gain the lead. In All hands the condition is already known and displays 0% or 100%.

### How the model works

1. **Infer possible hands.** Exclude visible cards and respect failures to follow suit. Sample feasible suit allocations in proportion to their number of completions. Set leftover cards aside. Once calls are public, reconstruct each sampled starting hand and give more weight to deals consistent with those bids. The likelihood is a heuristic, with wider tolerances for uncertain bidders. A surprising bid cannot rule out a deal entirely.
2. **Model each seat's target.** A player on target tries to lose. A player over target or unable to reach it seeks extra tricks. The policy considers public voids, promoted cards, trump length, shedding a singleton and whether someone needs every remaining trick. The goals shown under **Compare** describe tendencies. A player can choose another line to win the overall game.
3. **Compare legal choices.** The coach and Hard evaluate each candidate on the same deals, including future rounds. They track each player's exact-call probability, expected points for the acting seat and each player's chance of finishing first. A play that denies someone else ten points can be preferred for the game while another earns more this round. The actual game plays out tiebreakers. The simulator divides projected ties equally.
4. **Solve short endings.** For visible or deducible layouts with up to seven cards left in the acting hand, search legal replies and cache repeated positions between tricks. After 100,000 nodes, discard the unfinished search and use sampling for every action. Backward induction assumes each player maximizes their own round points, then minimizes the top rival's cumulative score. Remaining ties use ascending card ID. “Forced round result” requires every reply to give identical round totals, or a provably unbeatable final trick. “Endgame search” depends on the reply assumptions. The displayed line follows those assumptions. A separate proof checks whether there exists a strategy to hit the call against every legal reply, including deliberately hostile play. The minimum and maximum include even unlikely lines. Later deals remain uncertain.
5. **Refine while you think.** The browser worker starts at 48 trials and doubles toward 100,000 per choice, reusing independent future deals across decisions in a round. Use **Refine to 500,000 per choice** in Compare to keep all previous samples and run longer. This can take minutes on large hands. Waiting for another player uses up to 2,048 trials. Changing position or switching off stops the old job. A solved final trick needs only one evaluation.

The selected call or card determines the percentages and histogram. Recommendations are ranked separately for game win and round score. **Compare** reports approximate 95% sampling margins and the gap between the top two choices using matched deals. “Close” indicates the paired margin includes zero. Weighted deals reduce effective sample size. Results are exploratory and can change with more samples. The margins do not account for model assumptions, multiple comparisons or continuously checking results. A gap in pp means percentage points.

### CPU levels

- Easy perturbs the formula call by −1, 0 or +1 within bounds. When multiple moves are legal, it chooses uniformly at random 35% of the time and follows Medium otherwise. The random branch can pick the strategic card too.
- Medium uses the hand-strength formula and the target-aware card policy.
- Hard ranks choices by game win probability with round score as a tiebreaker. It uses 384 simulations per action for deals above 16 cards, 1,024 for 9–16 and 2,048 otherwise. A separate Node worker keeps search off the WebSocket event loop. Every CPU gets a private view.

### Training and evidence

The included second-generation bidder trained locally on **1,000,000 seeded deals** across 2–10 players, evaluating **4,715,717 calls**. No user data was used. Each deal tests all legal bids within three of the formula on the same cards and random seed. Training opponents mix Easy, formula and previous-network bids. The network learns the expected difference between round points and the bid, divided by ten. Its 16 hidden units use 30 hand and table features plus five call features. New features include consecutive top cards, exposed honors, potential trump opportunities and whether the full deck is in play. Inference compares only bids in the training range.

The network estimates bids for simulated Hard players and some simulated humans. It also helps weight hidden deals after calls. The coach and Hard search all legal root actions. Simulated Hard continuations use the learned bidding and card policies without recursively invoking Hard. Unmodeled play styles, deliberate denial and bluffing can bias the results.

The following commands use fixed evaluation seeds separate from training. The bidding benchmarks vary only one seat’s calls. All four seats use the same Medium card policy, the three opponents always use Medium bids, and paired games use the same deals and play out tiebreakers.

- `npm run validate:model` compares against the formula. In 10,000 four-player deals the network earned 7.8236 points per round versus 6.8699. In 10,000 pairs of games it won 45.44% versus 24.86%.
- `npm run validate:upgrade` compares the active bidder against the frozen first version. In 25,000 matched deals per seat count, the four-player exact-call rate improved from 61.33% to 61.98%. Point gains exceeded the approximate 95% paired margin only at three and four seats. Across 20,000 paired four-player games the win rate increased from 44.36% to 45.945%, a gain of 1.585 ± 0.598 percentage points. These results measure bidding under the specified opponents. They do not establish Hard’s win rate or the accuracy of predictions against humans.
- `npm run validate:endgames` independently enumerates 20,000 seeded positions with two to four players, including partially played tricks. It checks the optimal line under the stated policy, reachable extremes, forced totals and guarantees against arbitrary replies. The default run checks 39,570 legal actions across 199,871 terminal lines. This is a correctness check, not training data.

To reproduce training, run `npm run train` (up to six CPU workers). The candidate is written to the ignored file `scripts/candidate.js`. Run `npm run validate:candidate` to compare it with the active bidder before promoting with `cp scripts/candidate.js public/weights.js`. Restart the server between games and refresh the page to load the same weights everywhere. Reserve fresh independent deals for confirmation if using these benchmarks repeatedly to tune models.

### Card play and opponent inference

- `npm run train:play` produces `scripts/play-candidate.js`. The card network learns relative action values from 600,000 pairs on 109,764 simulated deals. Each pair compares a policy move with another legal card under matched continuations. The target is the change in your points less 35% of the change in opponents’ mean points, divided by ten. It uses 32 public and own-hand inputs and 16 hidden units. This is one step of policy improvement with simulated players. Further generations of self-play could change the policy.
- `node scripts/check-play.js 20000 --candidate` compares the candidate against the Medium play policy. `npm run validate:play` runs the same test using `public/play-weights.js`. For each seat count, the focal seat uses identical learned bids and the others play Medium. Across 20,000 four-seat deals of two or more cards, the new policy made 66.725% of calls versus 60.32% and earned 0.574 ± 0.061 more round points. In heads-up games the rival gained more points than the focal player, so heads-up rollouts keep the original card policy. Live Easy and Medium are unchanged.
- `npm run train:style` generates `scripts/style-candidate.js` from 106,500 paired deals at 3–10 seats. The active table in `public/style-weights.js` estimates how much a public bid and its success favor one simulated style over another for the given deal size and player count. A human starts at an even mix. Damped log likelihoods update the mixture after each round. The model separately tracks overcalls, undercalls, overtaking while on target and trumping while void. It uses smoothed estimates because public observations can include forced plays. Profiles last one game and follow seats into playoffs. No hidden cards or future moves enter a profile.
- The hidden-hand sampler still enforces voids and available card counts. It now also reconstructs recent choices for each proposed deal and softly discounts unlikely wins or ducks when alternatives existed. With three to six cards left in unsolved Personal play, bounded information-set search explores up to two later decisions by the acting player. The tree keys on the chosen play and subsequent observable cards. It uses a balance of exploration and estimated return for up to 4,096 nodes. A warmup of 1,024 sampled layouts in the coach or up to 512 for Hard trains the follow-ups before separate evaluation trials. Sparse branches fall back to the rollout policy. This is a limited lookahead. It cannot prove optimality.

### Calibration and review

`npm run calibrate` evaluates a formula player, alternately identified as Medium or as an unknown human. `npm run calibrate:mixed` alternates the formula and neural styles behind the human label. `npm run calibrate:confirm` uses a separate confirmation seed. Each samples one decision per complete 3–6 player game, uses 128 forecast trials and independent game randomness, and plays through tiebreaks. Reports include ten reliability bins with Wilson intervals, Brier score, clipped log loss and expected calibration error (ECE). The default opponents are Medium and Easy. `node scripts/calibrate.js 100 128 --hard` adds an actual Hard opponent and is considerably slower.

| Confirmation run | Mean forecast | Observed | Brier | ECE |
| --- | ---: | ---: | ---: | ---: |
| Win, 4,000 games | 46.77% | 47.43% | 0.1458 | 1.64 pp |
| Exact call, 4,000 games | 60.75% | 61.63% | 0.1463 | 1.68 pp |
| Win, neural style | 59.69% | 65.85% | 0.1516 | 6.23 pp |
| Win, formula style | 33.86% | 29.00% | 0.1401 | 5.26 pp |

The aggregate hides errors in opposite directions for different skill levels. These results validate a synthetic population only. They do not establish accuracy against real people or the full Hard search. Recheck on fresh seeds after tuning.

After the game, **Review game** analyzes the selected player's decisions with only information available at the time. Choose another player, a timeline bar or a missed opportunity to replay a position. The overview runs 256 trials per move, extending apparent losses of at least 2.5 percentage points to 1,024. Deeper Personal results for the selected decision replace earlier grades. **All hands** stays separate from the overview. The top estimate is labeled Top choice. Other choices within the approximate paired sampling margin are Close. Larger losses are Inaccuracy below four percentage points, Mistake from four to under ten, or Blunder at ten or more. These are display thresholds. Forced moves are excluded from averages. The bar height is estimated win probability conditional on the chosen action. Changes between adjacent bars can reflect cards and opponents' decisions too.

## Development

- `npm run dev` watches the Node server. Refresh the page for client edits.
- `npm test` runs rule, simulation and complete-game tests, including independent two-trick enumeration and a ten-client WebSocket game on an ephemeral loopback port. Allow about a minute.
- `game.js` owns authoritative game state and decision snapshots. `server.js` owns rooms, CPU timing, broadcasts and reconnects.
- `public/strategy.js` implements the play policy, `public/endgame.js` searches small endings and `public/bidding.js` loads the trained bidder. `bot-worker.js` handles live Hard decisions. Training and evaluation live in `scripts/`.
- `public/rules.js` and `public/model.js` are shared by browsers and Node. `public/worker.js` runs analysis off the page thread. `public/app.js`, `public/coach.js`, `public/icons.js`, `public/index.html` and `public/style.css` implement the table and review.

## Assets

- Card faces from [Austin Gabriel’s public domain deck](https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards), CC0.
- Animal avatars from [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji), [MIT](public/avatars/LICENSE).
- Manrope and Source Serif 4 are served from local Fontsource packages under the SIL Open Font License. The game uses its own mark, card backs and felt pattern.
