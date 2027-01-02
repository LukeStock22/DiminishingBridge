# Diminishing Bridge

Play a complete game in a browser with 2–10 human and CPU players. A single Node process serves the site, deals cards and validates every action over WebSockets. No account, database or model training is required.

## Start a table

Use Node 22 or newer.

```sh
npm ci
npm start
```

Open [the game](http://127.0.0.1:3000). If that port is occupied, use `PORT=3106 npm start` and open [port 3106](http://127.0.0.1:3106). The home page offers **Quick start** for a four-player game against CPUs, **Create room**, **Join room**, **Daily Bid** and, when this browser or your account has an unfinished table, **Continue game**. **Create room** opens a lobby where you can name yourself, invite friends, and choose a profile for each CPU. Two players can start immediately. Pick **Join room** to enter a code. To simulate two humans locally, use a separate browser or private window for the invite.

The default server listens only on this computer. For a trusted local network, start it with `HOST=0.0.0.0 PORT=3000 npm start` and open the computer’s LAN address on the host browser before copying the invite. A link to 127.0.0.1 only works on the host computer.

For internet play, run one Node instance with npm ci and npm start, HOST set to 0.0.0.0 and the platform's assigned PORT. Use HTTPS with WebSocket upgrade support and preserve the original Host header. A static host alone cannot run the game server. Anyone with a code can join an open lobby; the service does not yet provide comprehensive abuse protection.

To persist tables and completed games, set `DATABASE_URL` to a PostgreSQL connection string with permission to create the application's tables. Set `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` (at least 32 random characters), and `APP_ORIGIN` to enable Neon managed sign-in. Set `CREATOR_EMAIL` to the creator's sign-in address to let that account offer All Hands; without it nobody can. Store credentials in the host's secret settings, never in the repository. The Neon trusted-domain list must include `APP_ORIGIN`; configure a production email provider for reliable verification codes. Only one application instance may write a table at a time. Without a database, tables remain in memory and disappear on restart.

Signed-in players can resume a seat using its table link and review their completed games from Account. Account accuracy is calculated after the game, from games where the player had live analysis off in every round. Ranked Daily Bid uses a server-timed attempt per account and a shared set of server-generated hands per UTC day. Scores and display names are visible on its leaderboard. Multiple accounts or sharing revealed hands can still be used to gain an advantage.

Live analysis starts off for everyone. In a room only the host can change that, with the **Live analysis** button in the lobby, which sets it separately for each person. In Quick start the player sets it in the options, and the last choice is remembered. All Hands is offered only while the account whose verified address matches `CREATOR_EMAIL` is hosting. It starts off and needs live analysis. When a table has more than one person, an icon marks other players who have live analysis on. A game started without live analysis shows none of it until review, and it cannot be turned on partway. A player who starts with it can switch it off and on during the game. While it is off, the server sends that player no other hands and only the latest completed trick, and Trick history marks earlier tricks as hidden. Each finished round stores `assisted` in `game.results`, in the order of that round's `active` seats: true if live analysis was on at any point in the round. Rounds without it predate this record. Players can still analyze their own visible cards independently. Everyone gets review at game end. Change your icon in the lobby or from your own scoreboard profile.

**Extra animations** is under **Advanced settings** in Quick start and in the lobby, where only the host can change it. It starts off. At a table with it on, everyone sees a short full-screen reaction to a blunder, a mistake, a great play or a busted bid. At most one plays per trick, and only the first mistake and the first busted bid of a round count. Each person's browser grades that player's own choices with the game review's grades and sends the server only the verdict. CPU players never get a reaction. A reaction can hint at hidden cards, so every seat's rounds are stored as `assisted` and stay out of accuracy and the record book.

To check a hosted build, join a room from two separate browser sessions, add a Medium CPU, disable analysis for one guest and start. Lock both calls together. Check that the table advances, the guest has no coach and reloading the same tab restores the seat.

## Daily Bid

Choose **Daily Bid** in the header. By default everyone gets the same seven hands each UTC day. Each hand gives you 15 seconds to tap a bid. Tables of 3, 4, 5 and 6 players each occur with 20% probability, and 7 and 8 each occur with 10%. Every possible deal size at that table is equally likely.

A browser worker compares every legal bid on the same 4,096 seeded simulations of the hidden deal and play. Each hand earns 100 minus the gap in **exact-call probability** in percentage points. If the best bid hits 55% of the time and yours hits 43%, you earn 88. Tied best bids earn full credit. A timeout earns zero. After seven hands, inspect the probability of each bid and your score out of 700. Rates are model estimates.

Each day is dealt and scored a day early in a background worker, which rests half the time and waits while Hard is thinking. If a day is not ready when a player begins, the worker runs at full speed and the page shows how many hands are scored. The score is saved even if the player leaves.

**Customize challenge** selects 1–30 hands, 3–8 players and 1–17 cards per player. Set both ends equal to fix a range. Player weights are renormalized over feasible tables and the deck limits the maximum hand size. Each setup has its own daily score. **Restore defaults** returns to the standard challenge.

Progress and results stay in this browser. Closing the dialog leaves the current timer running. The normal table also remains live.

On the daily result screen, Share result opens the device share sheet or copies the result when sharing is unavailable. The link opens Daily Bid without sharing the hand or bids.

To add the game to an iPhone home screen, open it in Safari and choose Share → Add to Home Screen. On supported Android browsers, use Install app or Add to Home screen from the browser menu. The home-screen app needs an internet connection and uses its own browser storage; it does not currently sync games or Daily Bid results across devices.

## Home page

The table on the home page replays the last five rounds of a recorded CPU game. The percentages are the production search's own estimates at 50 to 20,000 simulations per choice, saved in `public/home-game.js`, so the page runs no analysis itself. `public/home-scene.js` animates it. It pauses off screen and holds still under reduced motion until someone presses Play. Run `node scripts/home-game.js write 4556` to regenerate the recording, or `scan` to look for another game.

## Rules and recovery

- Shuffle all 52 cards for every round. Start with floor(52 / player count) cards each and decrease by one to a final one-card round. Unknown leftover cards are out of play.
- Call from zero to the hand size. Reveal all calls together. Randomly choose among the highest callers to lead.
- Play clockwise. Follow the led suit whenever possible. The highest spade wins, otherwise the highest card of the led suit wins. Aces are high. The winner leads next.
- Earn one point per trick plus ten for hitting the exact call. Only tied leaders play an additional one-card round. Repeat if needed.
- The host advances rounds. If the host disconnects, another connected player takes over. Reload the same tab to recover your seat. The host can replace an offline player with a Medium CPU.
- Tables and move history live in memory. They expire after six hours with no connections and are lost when the server restarts. Review a game before the host starts a rematch.

## Reading the coach

Open **Analysis guide** in the header for an overview and seven lessons. **Deal lab** replays three leads on shared samples with Medium replies. **Neural networks** uses the deployed weights to trace each candidate through the hidden layer. Expand the inspector to see each input, weight and product for any neuron. Both examples are separate from the live table. The animations respect reduced motion.

On your turn, **W** and **L** certify the outcome of this trick under every legal reply. Personal checks possible hidden deals with matching against available hand slots and known voids. All hands checks the actual remaining cards. **Best** and **Worst** rank the current estimates for game win. In review, **Bids & plays by round** opens a clickable map. Dark green marks the highest expected round score, including choices that also maximize game win. Blue marks game-win-only optima and gray marks forced moves. Other tiles shade toward red at the current round’s blunder threshold. Close estimates stay on the green side.

Switching analysis off pauses the worker. Switching it back on resumes the stored trials for the same position. Use the call stepper or hover a legal card to preview a choice. Without a hovered card, play estimates use the recommended move for game win. Select the simulation count for the full comparison, including each player's estimated chance of winning. The histogram shows tricks won this round under the selected action. After the game, **Review game** steps through calls and plays from each actor’s perspective.

**Personal** uses the acting hand, known plays, remaining card counts and inferred voids. In a private live game the server withholds other hands. **All hands** uses every remaining hand and the resulting dead cards. It is available in the creator’s own quick practice, for players the site's creator gave All Hands in a lobby they host, and after the final score. In either view, simultaneous calls are hidden until everyone commits. CPU players always use personal information.

**Compare** lets you inspect a different call or card without playing it. Under, Exact and Over refer to the total number of tricks relative to the call. Expected points include tricks already won and the expected ten-point bonus. In simulations the card chart shows each remaining card’s chance to win under the selected plan. Its “Trumped” column counts plays in the led plain suit where a spade won, even if another plain card also beat yours. The individual percentages depend on the strategy after the chosen action, so a high card can be worth less when you are trying to duck.

In **Game win by choice**, each column is one possible action by the acting player. The player rows divide 100% of game wins, subject to rounding. In **Exact call by choice**, those same rows are each player's chance to match their own bid for the round. Multiple players can succeed. During bidding the model estimates opponents' simultaneous calls independently of your choice. Changing your bid can still change the lead, the way you play and their results.

**Round lead and game win** separates the chance of leading on cumulative points after this round from the chance of winning the whole game. Tied leaders split the credit. Both views ignore configured CPU profiles. This round uses public observations up to the decision. Each later round draws a fresh deal and uses one common strategy for everyone, with an even draw between formula and learned policies and the original card policy for two seats. This is the simulation component. Personal game-win percentages at 3–6 seats with future rounds also use V2, evaluated on projected end-of-round scores and public profiles. Details → Method shows the two estimates and the fitted weight. All hands, other sizes and final rounds retain simulation. Recommendations, grades and uncertainty margins use paired simulations throughout. The forecast can disagree with the ranking.

**Public clues** shows confirmed voids and cards left. In Personal, **Unseen cards** separates the known number of cards held by rivals from the number out of play. Hover a rank for its estimated chance of still being in someone's hand. When sampling, **Estimated trump risk** gives the chance that a player is void in a suit and holds at least one spade now. They may still choose to discard. In All hands the card counts are known.

Select a scoreboard name for that seat's history at the displayed position. Calling tags require three completed rounds. **Undercalls** means the player won more than they called in at least half their rounds, with at least two more undercalls than overcalls. **Overcalls** reverses that test. **Accurate caller** requires at least 75% exact. Trump and overtaking tags need five relevant plays. These are descriptions, and some plays may have been forced. Tags update as evidence changes and reset each game.

**Trick timing** shows a row for each round, with the earliest trick on the left. Green marks wins. Every spade is shown. A gold spade indicates a choice proven by public play. The player led a spade or played it off-suit and subsequently showed a non-spade in the same round. Following spades never counts as an optional spade. In review, later cards are hidden until the selected decision reaches them.

Timing tags describe observed outcomes. They have no effect on forecasts or CPU choices. Each trick is assigned to a third of its round by its midpoint. Only completed rounds of at least three tricks count toward the tags. **Wins early**, **Wins mid-round** and **Wins late** need at least 60% of five or more wins in one third across at least three rounds with wins. The same thresholds apply to optional spades. **Wins in runs** means at least one consecutive pair in at least two thirds of rounds with multiple wins. **Spreads wins** requires early and late wins without any adjacent wins at the same frequency. Both need at least three rounds with multiple wins. Cards dealt, who gets the lead and the guaranteed lack of choice on the final card all affect these patterns.

Switching between Personal and All hands pauses the previous analysis. Returning to a perspective in the same position resumes it, including extended searches. Changing the position, refreshing the page, or turning analysis off clears the two searches.

During bidding, **Can everyone follow suit?** counts all ways to distribute the unseen cards of each suit among the opponents and unused deck slots. In Personal this gives an exact initial deal probability for everyone to hold at least one or at least two. It ignores subsequent discards and tells you nothing about when you will gain the lead. In All hands the condition is already known and displays 0% or 100%.

### How the model works

1. **Infer possible hands.** Exclude visible cards and respect failures to follow suit. Sample feasible suit allocations in proportion to their number of completions. Set leftover cards aside. Once calls are public, reconstruct each sampled starting hand and give more weight to deals consistent with those bids. The likelihood is a heuristic, with wider tolerances for uncertain bidders. A surprising bid cannot rule out a deal entirely.
2. **Model each seat's target.** A player on target tries to lose. A player over target or unable to reach it seeks extra tricks. The policy considers public voids, promoted cards, trump length, shedding a singleton and whether someone needs every remaining trick. The goals shown under **Compare** describe tendencies. A player can choose another line to win the overall game.
3. **Compare legal choices.** The coach and Hard evaluate each candidate on the same deals, including future rounds. They track each player's exact-call probability, expected points for the acting seat and each player's chance of finishing first. A play that denies someone else ten points can be preferred for the game while another earns more this round. The actual game plays out tiebreakers. The simulator divides projected ties equally.
4. **Solve short endings.** For visible or deducible layouts with up to seven cards left in the acting hand, search legal replies and cache repeated positions between tricks. After 100,000 nodes, discard the unfinished search and use sampling for every action. Backward induction assumes each player maximizes their own round points, then minimizes the top rival's cumulative score. Remaining ties use ascending card ID. “Forced round result” requires every reply to give identical round totals, or a provably unbeatable final trick. “Endgame search” depends on the reply assumptions. The displayed line follows those assumptions. A separate proof checks whether there exists a strategy to hit the call against every legal reply, including deliberately hostile play. The minimum and maximum include even unlikely lines. Later deals remain uncertain.
5. **Refine while you think.** The browser worker starts at 48 trials and doubles toward 100,000 per choice, reusing independent future deals across decisions in a round. Use **Refine to 500,000 per choice** in Compare to keep all previous samples and run longer. This can take minutes on large hands. Waiting for another player uses up to 2,048 trials. Changing position or switching off stops the old job. A solved final trick needs only one evaluation.

The selected call or card determines the percentages and histogram. Recommendations are ranked separately for game win and round score. **Compare** reports approximate 95% sampling margins and the gap between the top two choices using matched deals. “Close” indicates the paired margin includes zero. Weighted deals reduce effective sample size. Results are exploratory and can change with more samples. The margins do not account for model assumptions, multiple comparisons or continuously checking results. A gap in pp means percentage points.

### CPU profiles

The server waits 1.6 seconds before a CPU plays a card and 0.38 seconds before a CPU bids. Hard, Bold and Cautious search their card plays with a soft three-second limit (`HARD_LIMIT_MS`, 0 for none), separate from the presentation delays. The search drops weaker choices along the way and spends their time on the rest. Bids need no search. `/api/hard-searches` reports the limit and daily totals of how often one of Hard's searches was cut short, and how often a server two or four times faster would have finished it. Rows from before 31 December 2026 describe the older Hard, which searched up to 2,048 simulations and searched its bids too. See [CPU type strength](research/cpu-types/README.md) for its historical win rates. Human turns have no artificial delay.

- Easy perturbs the formula call by −1, 0 or +1 within bounds. When multiple moves are legal, it chooses uniformly at random 35% of the time and follows Medium otherwise. The random branch can pick the strategic card too.
- Medium uses a separate calibrated bidding network to estimate exact-call probability and expected tricks, choosing the highest expected round score. It retains the target-aware card policy. This CPU-only model does not change Easy or the policies inside live-analysis simulations.
- Hard bids like Medium and searches its cards, ranking them by game win probability with round score as a tiebreaker. It averages 128 simulations per legal card (`cardSims` in `public/model.js`). A separate Node worker keeps search off the WebSocket event loop. Every CPU gets a private view.
- Cautious chooses the lowest candidate bid, and Bold the highest, within a set number of percentage points of the best estimated exact-call probability (`tolerances` in `public/cpu-bidding.js`, by table size). These stretched bids cost exact calls. Both make up for it with Hard's card search at 32 simulations per legal card. The tolerances are model estimates, not guaranteed bounds on actual success.
- Random draws uniformly among legal calls and among legal cards.
- Mystery draws Easy, Medium, Hard, Cautious, Bold or Random uniformly at game start. It stays fixed and hidden until game end, when the result screen and review reveal its identity. It never selects God or Greedy mode.
- God mode is an explicit slow option with a warning: it follows the live panel's recommendation algorithm at up to 5,000 simulations per choice, with up to 1,024 warmup trials when needed and no early elimination. A 30-second soft limit per move (`GOD_LIMIT_MS`, 0 for none) can stop it sooner; several deep CPUs bidding together share it. It has the same private information as other CPUs. Its separate worker keeps long jobs out of Hard's queue. It is not a mathematically optimal player, and the live panel can search beyond this budget.
- Greedy mode uses the same deep search and worker as God, but ranks choices by expected points in the current round instead of the chance of winning the game.

See [CPU calibration and search-depth research](research/cpu-calibration/README.md) for the 240,000-deal training run, independent whole-game benchmarks, personality tolerance comparisons, and the limits of the Hard-versus-live-analysis evidence. `node --test test/cpu-bidding.test.js test/hard-limit.test.js test/bot-scheduling.test.js` checks bidding, live-panel parity and scheduling.

### Training and evidence

The included second-generation bidder trained locally on **1,000,000 seeded deals** across 2–10 players, evaluating **4,715,717 calls**. No user data was used. Each deal tests all legal bids within three of the formula on the same cards and random seed. Training opponents mix Easy, formula and previous-network bids. The network learns the expected difference between round points and the bid, divided by ten. Its 16 hidden units use 30 hand and table features plus five call features. New features include consecutive top cards, exposed honors, potential trump opportunities and whether the full deck is in play. Inference compares only bids in the training range.

The network helps estimate hidden bids and weight hidden deals after calls. Current-round simulations draw each seat's style from a mixture informed by public history. The coach and Hard search all legal root actions. Simulated players use inexpensive policies to finish the round. Unmodeled play styles, deliberate denial and bluffing can bias the results.

The following commands use fixed evaluation seeds separate from training. The bidding benchmarks vary only one seat’s calls. All four seats use the same Medium card policy, the three opponents always use Medium bids, and paired games use the same deals and play out tiebreakers.

- `npm run validate:model` compares against the formula. In 10,000 four-player deals the network earned 7.8236 points per round versus 6.8699. In 10,000 pairs of games it won 45.44% versus 24.86%.
- `npm run validate:upgrade` compares the active bidder against the frozen first version. In 25,000 matched deals per seat count, the four-player exact-call rate improved from 61.33% to 61.98%. Point gains exceeded the approximate 95% paired margin only at three and four seats. Across 20,000 paired four-player games the win rate increased from 44.36% to 45.945%, a gain of 1.585 ± 0.598 percentage points. These results measure bidding under the specified opponents. They do not establish Hard’s win rate or the accuracy of predictions against humans.
- `npm run validate:endgames` independently enumerates 20,000 seeded positions with two to four players, including partially played tricks. It checks the optimal line under the stated policy, reachable extremes, forced totals and guarantees against arbitrary replies. The default run checks 39,570 legal actions across 199,871 terminal lines. This is a correctness check, not training data.

To reproduce training, run `npm run train` (up to six CPU workers). The candidate is written to the ignored file `scripts/candidate.js`. Run `npm run validate:candidate` to compare it with the active bidder before promoting with `cp scripts/candidate.js public/weights.js`. Restart the server between games and refresh the page to load the same weights everywhere. Reserve fresh independent deals for confirmation if using these benchmarks repeatedly to tune models.

### Card play and opponent inference

- `npm run train:play` produces `scripts/play-candidate.js`. The original card network learned relative action values from 600,000 pairs on 109,764 simulated deals. Each pair compares a policy move with another legal card under matched continuations. The target is the change in your points less 35% of the change in opponents’ mean points, divided by ten. It uses 32 public and own-hand inputs and 16 hidden units. This is one step of policy improvement with simulated players.
- `node scripts/check-play.js 20000 --candidate` compares the candidate against the Medium play policy. `npm run validate:play` runs the same test using `public/play-weights.js`. For each seat count, the focal seat uses identical learned bids and the others play Medium. In the original benchmark across 20,000 four-seat deals of two or more cards, the base card policy made 66.725% of calls versus 60.32% and earned 0.574 ± 0.061 more round points. In heads-up games the rival gained more points than the focal player, so heads-up rollouts keep the original card policy. Live Easy and Medium are unchanged.
- `npm run train:style` generates `scripts/style-candidate.js` from 106,500 paired deals at 3–10 seats. The active table in `public/style-weights.js` estimates how much a public bid and its success favor one simulated style over another for the given deal size and player count. Every seat starts at an even mix. Damped log likelihoods update the mixture after each round. The model separately tracks overcalls, undercalls, overtaking while on target and trumping while void. It uses smoothed estimates because public observations can include forced plays. Profiles last one game and follow seats into playoffs. No hidden cards or future moves enter a profile.
- The hidden-hand sampler still enforces voids and available card counts. It now also reconstructs recent choices for each proposed deal and softly discounts unlikely wins or ducks when alternatives existed. With three to six cards left in unsolved Personal play, bounded information-set search explores up to two later decisions by the acting player. The tree keys on the chosen play and subsequent observable cards. It uses a balance of exploration and estimated return for up to 4,096 nodes. A warmup of 1,024 sampled layouts in the coach or up to 512 for Hard trains the follow-ups before separate evaluation trials. Sparse branches fall back to the rollout policy. This is a limited lookahead. It cannot prove optimality.

### Iterative card self-play

Run `npm run train:selfplay` to train 12 generations locally. The optional arguments are generations, comparison pairs per generation, evaluation deals per generation, seed, input count and hidden width. Defaults are `12 600000 40000 42891283 44 16`. A short smoke test is `npm run train:selfplay -- 2 2048 256 297321`. Rerunning with the same seed and sample counts resumes from completed generations under `experiments/`. Use a new seed when the training code or starting weights change. Avoid concurrent writers to the same run.

Each network starts from its immediate parent. Seats draw the parent 75% of the time and a random archived network otherwise. Training explores a random legal move 8% of the time when alternatives exist. Matched action comparisons keep the lineup fixed and use the same round objective as train:play. This experiment covers 3–10 seats and rounds of at least two cards.

Each generation plays fresh paired deals against the experiment's current champion. Only one seat changes, with the same opponents, calls and opening leader. The primary metric is that seat’s points minus mean rival points. A challenger advances when its average gain exceeds its approximate 95% paired margin, its own average points do not drop, and no seat count loses by more than its margin. This is a screening test across repeated comparisons. The selected model stays in the experiment directory. Live weights remain unchanged.

**Generation 6 from the original 12-generation run is live.** Its card policy is used for learned continuations in the coach, Hard search, review and Daily Bid. The bidder is unchanged. The new series starts from Generation 6 and adds 12 inputs for public bid imbalance, feasible remaining targets, rival behavior and trump control. Each experiment writes a generation log to `history.md` alongside its checkpoints. See [Model history](MODEL_HISTORY.md) for results, limitations and the controlled network size comparison.

Check a candidate against the current live network with `node scripts/check-selfplay.js experiments/selfplay-g6-44x16-42891283-600000-40000/generation-1.json 10000 14288817`. Substitute the selected checkpoint and a fresh seed for confirmation. The test changes one seat’s card policy, keeps the learned bidder and three live card networks fixed, and plays through one-card playoffs.

### Calibration and review

`npm run calibrate:balanced` uses all Medium seats. `npm run calibrate:confirm` alternates the focal seat between formula and learned play against Medium and Easy opponents. Both use the same confirmation seeds. Each samples one decision per complete 3–6 player game, uses 128 forecast trials with independent randomness and plays through tiebreaks. Reports include ten reliability bins with Wilson intervals, Brier score, clipped log loss and expected calibration error (ECE). `npm run calibrate:mixed` uses separate seeds. `node scripts/calibrate.js 100 128 --hard` adds a Hard opponent and is considerably slower.

| Forecast across 4,000 games per table mix | Mean forecast | Observed | Brier | ECE |
| --- | ---: | ---: | ---: | ---: |
| Win, balanced | 24.27% | 23.18% | 0.1244 | 2.64 pp |
| Exact call, balanced | 51.42% | 51.43% | 0.1611 | 1.29 pp |
| Win, mixed | 38.64% | 49.33% | 0.1645 | 10.68 pp |
| Exact call, mixed | 61.19% | 61.78% | 0.1467 | 1.42 pp |

Against the mixed field the forecast substantially underestimates the focal seat's wins. Equal future skill deliberately omits persistent skill differences. More simulation trials alone cannot correct that assumption. These benchmarks cover simulated players only. Human games need separate calibration.

After the game, **Review game** opens on **Overall**. Its chart follows every player's chance to win. These chances are estimated with every hand face up, from 512 simulations at each step, so they add up to 100%. Each round has the same width. Red dots mark each Mistake and Blunder, judged from what that player could see. Point at or tap the chart to read any moment, select a player below it to follow one line, and open a dot to replay that move. The table below shows each player's points, bidding accuracy, card play accuracy and mistakes, and each row opens that player's page. **Biggest mistakes** opens the move. **Hand opportunities** summarizes the cards each player was dealt and opens the full grid.

The tabs above the review lead to Overall, you and everyone else. **See your analysis** opens your page. Your own moves start being analyzed when the game ends and everyone else's when the review opens. All of this runs in background workers in your browser, not on the server. `public/game-analysis.js` runs the work, `public/game-odds.js` estimates the chart and `public/overview.js` draws the page.

On a player's page, choose a round, then select a card by trick number. The arrows and the left and right arrow keys step through your decisions across rounds. The tabs switch players at the same trick. If the selected player missed a playoff, you land on their last decision. The chart follows the selected round. Use **Show full game** for the complete timeline. Select a bar or one of the biggest misses to replay that decision.

Use **Bidding** to step through one call per round, see the tricks actually won against the bid and count exact calls. Use **Card play** to step through just the cards. **All moves** restores chronological review. The arrows, move counts, chart, grade totals and biggest misses follow the selected section. Switching sections stays in the same round. Actual results are displayed separately and are never inputs to the pre-decision evaluation.

Switch between **Before play** and **Completed trick** under the table to see the recorded cards and winner while staying on one decision. The selected mode carries across cards and rounds. The coach and grades keep using the original position.

Under the win chart, **Missed** compares the selected move with the highest expected round points and the highest game win chance independently. Round totals sum the selected player's card-play gaps including Close choices. Forced plays count as zero. Bids are separate. **Bids & plays by round** shows all rounds side by side with the numbered tricks. Gaps measure missed opportunities. Adding them can count the same opportunity more than once.

**Compare** groups the decision breakdown into Choices, Players, Cards and Method. Use Players to see who stands to gain, Cards to inspect suit risk and Method to check uncertainty.

**Bidding accuracy** and **Card play accuracy** each start at 100% for the selected player. Subtract the sum of estimated game win gaps in percentage points for that category, with a floor of 0%. For example, bid gaps of 3, 0 and 5 pp yield 92% bidding accuracy. Both scores use the entire game, include Close choices, skip forced actions and update as decisions are analyzed. These are cumulative decision scores. The map also shows mean drop per decision for comparing different numbers of opportunities. Actual exact calls are counted separately.

The overview analyzes the selected player's decisions with only information available at the time. It runs 256 trials per move, extending to 1,024 when the gap reaches the smaller of 2.5 pp and that round’s Mistake threshold. Deeper Personal results for the selected decision replace earlier grades. **All hands** stays separate from the overview. The top estimate is labeled Top choice. Other choices within the approximate paired sampling margin are Close. Larger losses are Inaccuracy below the Mistake threshold, Mistake up to the Blunder threshold and Blunder from that point onward. Forced moves have just one legal action and are excluded from averages and top-choice counts. The bar height is estimated win probability conditional on the chosen action. Changes between adjacent bars can reflect cards and opponents’ decisions too.

To regenerate the stage adjustment, run `node scripts/grade-scale.js`. From tied scores, measure the average win credit added by a ten-point bonus on 4,096 matched paths per player count, splitting ties. Multiply the final thresholds of 4 and 10 pp by the square root of the current impact divided by the last-round impact, capped at 1. Four-player thresholds start near 2.0 and 4.9 pp. This partially compensates for the smaller early impact without changing the underlying win chances or accuracy deductions.

## Development

- `npm run dev` watches the Node server. Refresh the page for client edits.
- `npm test` runs rule, simulation and complete-game tests, including independent two-trick enumeration and a ten-client WebSocket game on an ephemeral loopback port. Allow about a minute.
- `game.js` owns authoritative game state and decision snapshots. `server.js` owns rooms, CPU timing, broadcasts and reconnects.
- `public/strategy.js` implements the play policy, `public/endgame.js` searches small endings and `public/bidding.js` loads the trained bidder. `bot-worker.js` handles live Hard decisions. Training and evaluation live in `scripts/`.
- `public/rules.js` and `public/model.js` are shared by browsers and Node. `public/worker.js` runs analysis off the page thread. `public/app.js`, `public/coach.js`, `public/icons.js`, `public/index.html` and `public/style.css` implement the table and review.

## Assets

- Card faces from [Austin Gabriel’s public domain deck](https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards), CC0.
- The extra card decks are original artwork drawn by `scripts/make-decks.py`. The famous holes follow OpenStreetMap data from Overture Maps (© OpenStreetMap contributors, ODbL; outlines in `scripts/real_holes.json`), simplified for a card, and no course is affiliated with this site.
- The thirteen themed decks (states, parks, landmarks and the rest) were drawn for the game, with Wikimedia Commons photos and artworks as references, each credited in `public/credits.html`. A drawing that follows a CC BY-SA photo is shared under that license. None of the places, companies or people shown are affiliated with this site.
- Avatars from [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji), [MIT](public/avatars/LICENSE). CPU icons combine them with pieces drawn to match.
- Manrope and Source Serif 4 are served from local Fontsource packages under the SIL Open Font License. The game uses its own mark and card backs.
