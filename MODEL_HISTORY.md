# Card play model history

The live policy is **original Generation 6**. It scores a legal card from the player's own hand and public evidence using 32 inputs, 16 tanh units and one output. It supplies learned card choices inside simulations. A separate network bids. The coach estimates probabilities by simulating outcomes.

## How to read the experiments

Each training pair compares a chosen play with a different legal play from the same position. The target is the difference in (own round points − 0.35 × mean rival points) / 10. Four passes of Adam use batches of 128 and a starting rate of 0.0007 for self-play. Each seat uses the parent 75% of the time and otherwise draws from the archive. With alternatives, 8% of training moves explore a random legal play.

Each evaluation changes one randomly chosen seat on the same deal with the same bids, leader and opponents. Relative points are that seat’s round points minus the mean of the others. The table reports changes per round. Exact-call changes are percentage points (pp). A candidate advances when its relative gain exceeds the approximate paired 95% margin, its own score holds or improves, and no table size shows a loss beyond its margin. A failed candidate can still be the training parent. These repeated tests screen candidates. A fresh full-game comparison checks the selected one.

## Original series

Seed 31957773. The baseline (0) is the original 600,000-pair card network. 32 inputs × 16 tanh units. Each generation adds 600,000 matched training pairs. Each comparison uses 40,000 fresh paired rounds across 3–10 seats.

Uses the original actor and card features. Each generation initializes from the preceding generation and trains against a refreshed mix of parent and archived policies. The reward stays fixed. Each row compares against the champion entering that test. Deltas are not additive. These comparisons cannot isolate the cause of a gain.

| Gen | Parent | Tested against | Training deals | Relative points ± 95% margin | Own points | Exact call Δ (pp) | Advanced |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | 0 | 0 | 111972 | 0.1175 ± 0.0295 | 0.1052 | 1.06 | Yes |
| 2 | 1 | 1 | 111711 | 0.0801 ± 0.0271 | 0.0619 | 0.57 | Yes |
| 3 | 2 | 2 | 111974 | 0.0140 ± 0.0259 | 0.0276 | 0.24 | No |
| 4 | 3 | 2 | 111743 | -0.0061 ± 0.0259 | 0.0070 | -0.04 | No |
| 5 | 4 | 2 | 112053 | -0.0018 ± 0.0257 | 0.0172 | 0.10 | No |
| 6 | 5 | 2 | 111201 | 0.0699 ± 0.0284 | 0.0644 | 0.64 | Yes |
| 7 | 6 | 6 | 110771 | -0.0430 ± 0.0261 | -0.0361 | -0.34 | No |
| 8 | 7 | 6 | 111493 | -0.0210 ± 0.0246 | -0.0255 | -0.32 | No |
| 9 | 8 | 6 | 110788 | 0.0291 ± 0.0247 | 0.0092 | 0.08 | No |
| 10 | 9 | 6 | 110351 | 0.0054 ± 0.0268 | 0.0047 | 0.05 | No |
| 11 | 10 | 6 | 111448 | 0.0024 ± 0.0254 | -0.0002 | -0.04 | No |
| 12 | 11 | 6 | 110853 | -0.0076 ± 0.0263 | -0.0225 | -0.16 | No |

The original network used 109,764 deals. Generation 6 added six steps of self-play, or 3.6 million additional comparisons along its training path. Generations 1, 2 and 6 advanced. The later challengers did not clear all the checks.

### Full-game confirmation before promotion

Each comparison paired 10,000 four-player games through any playoffs. Seat zero switched from the original network to Generation 6. All seats used the same bidder and the three opponents kept the original card policy. The baseline is available at commit `307c302`.

| Seed | Baseline wins | Generation 6 wins | Paired gain ± approximate 95% margin |
| ---: | ---: | ---: | ---: |
| 32509741 | 2,466 | 3,088 | +6.22 ± 0.94 pp |
| 74193281 | 2,444 | 3,089 | +6.45 ± 0.95 pp |

This measures performance against the fixed simulated opponents. Forecast reliability is a separate question. See the [calibration results](README.md#calibration-and-review) for the mixed-skill limitation.

## Testing strategic information and network size

We added 12 inputs. They separate collective overcalls from undercalls, estimate remaining demand after clipping impossible targets, count rivals at or past their targets, unable to reach them, needing every trick or still to act and seeking wins, and flag two ways to interfere with an opponent's target. The last two inputs measure how many consecutive top spades the play retains and whether the card also takes the lead. No extra private information is supplied.

Two pilot runs with 60,000 training comparisons each and 16,000 paired test rounds found conflicting effects of doubling hidden width (+0.0278 and −0.0218 relative points, seeds 17091823 and 76128719). The larger comparison below held the parent, training deals, target values and update schedule fixed. New inputs and added hidden units initially leave the parent’s outputs unchanged.

Each first-generation branch trained on 600,000 pairs from the same 110,504 deals. Each contrast used 80,000 paired rounds against Generation 6 opponents, seed 63907593.

| Change | Relative points ± 95% margin | Own points | Exact call Δ (pp) |
| --- | ---: | ---: | ---: |
| 32 to 44 inputs at 16 hidden units | +0.04752 ± 0.01762 | +0.0383 | +0.476 |
| 16 to 32 hidden units at 44 inputs | +0.00155 ± 0.01429 | −0.0088 | −0.035 |

The strategic inputs helped as a group. This test cannot isolate a single input's contribution. Keep 16 hidden units for now. The width comparison is inconclusive and its margin covers both losses and gains. These margins reflect evaluation deals for fixed checkpoints. Variation across training seeds may be larger.

To reproduce with the live Generation 6 weights, run each command once. The first generation of the longer series can supply the middle checkpoint. Avoid running a second writer on the same series.

```sh
node scripts/selfplay.js 1 600000 40000 42891283 32 16
node scripts/selfplay.js 1 600000 40000 42891283 44 16
node scripts/selfplay.js 1 600000 40000 42891283 44 32
node scripts/compare-checkpoints.js
```

## Strategic series results

Seed 42891283. The baseline (0) is live Generation 6. 44 inputs × 16 tanh units. Each generation adds 600,000 matched training pairs. Each comparison uses 40,000 fresh paired rounds across 3–10 seats.

Includes public bid imbalance, remaining demand, rival targets, overtakes and retained trump control. Each generation initializes from the preceding generation and trains against a refreshed mix of parent and archived policies. The reward stays fixed. Each row compares against the champion entering that test. Deltas are not additive. These comparisons cannot isolate the cause of a gain.

| Gen | Parent | Tested against | Training deals | Relative points ± 95% margin | Own points | Exact call Δ (pp) | Advanced |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | 0 | 0 | 110504 | 0.0674 ± 0.0262 | 0.0544 | 0.61 | Yes |
| 2 | 1 | 1 | 111489 | 0.0160 ± 0.0239 | 0.0038 | 0.12 | No |
| 3 | 2 | 1 | 111502 | 0.0139 ± 0.0259 | 0.0097 | 0.27 | No |
| 4 | 3 | 1 | 110369 | -0.0033 ± 0.0273 | -0.0119 | -0.05 | No |
| 5 | 4 | 1 | 110899 | 0.0361 ± 0.0279 | 0.0159 | 0.29 | Yes |
| 6 | 5 | 5 | 110901 | 0.0146 ± 0.0228 | 0.0087 | 0.12 | No |
| 7 | 6 | 5 | 110958 | -0.0131 ± 0.0271 | -0.0143 | -0.07 | No |
| 8 | 7 | 5 | 111362 | -0.0185 ± 0.0251 | -0.0053 | -0.03 | No |
| 9 | 8 | 5 | 110938 | -0.0213 ± 0.0277 | -0.0138 | 0.00 | No |
| 10 | 9 | 5 | 110226 | 0.0069 ± 0.0272 | 0.0079 | 0.12 | No |
| 11 | 10 | 5 | 111193 | 0.0083 ± 0.0261 | 0.0130 | 0.21 | No |
| 12 | 11 | 5 | 110988 | -0.0034 ± 0.0259 | 0.0054 | 0.08 | No |

This series completed 7.2 million training pairs and 480,000 paired round evaluations. The strategic series starts numbering from 1 again. Its Generation 5 is the champion. It inherited the 12 new inputs from Generation 1, with four more steps of self-play. Later candidates never passed the screen. Further training alone showed no reliable gain in those seven tests.

### Direct comparison against the live policy

On fresh matched four-player games, changing only seat zero from original Generation 6 to strategic Generation 5 improved its chance of finishing first in two tests.

| Seed | Live wins | Challenger wins | Gain ± approximate 95% margin |
| ---: | ---: | ---: | ---: |
| 111467861 | 2,446 / 10,000 | 2,654 / 10,000 | +2.08 ± 0.90 pp |
| 82563091 | 2,540 / 10,000 | 2,752 / 10,000 | +2.12 ± 0.89 pp |

On another 80,000 paired rounds (seed 101164247) with original Generation 6 opponents, strategic Generation 5 gained 0.0860 ± 0.0212 relative points, 0.0643 own points and 0.81 pp of exact calls. Each row below uses 10,000 pairs. Margins are approximate and unadjusted for multiple comparisons. Evidence is strongest at smaller tables. Heads-up play was outside this experiment.

| Players | Relative points ± 95% margin | Exact call Δ (pp) |
| ---: | ---: | ---: |
| 3 | +0.3241 ± 0.1110 | +2.73 |
| 4 | +0.1445 ± 0.0809 | +1.24 |
| 5 | +0.0877 ± 0.0607 | +0.81 |
| 6 | +0.0445 ± 0.0467 | +0.51 |
| 7 | +0.0188 ± 0.0397 | +0.31 |
| 8 | +0.0361 ± 0.0307 | +0.44 |
| 9 | +0.0185 ± 0.0260 | +0.25 |
| 10 | +0.0141 ± 0.0272 | +0.18 |

### Forecast checks

The challenger was loaded only inside the evaluation processes. Each condition used 4,000 games with 128 trials at one sampled decision. The confirmation seeds match the live results in the [README](README.md#calibration-and-review). In mixed games, changing the network also changes the simulated learned player's actual moves, so differences in calibration there cannot be attributed to forecast quality alone.

| Challenger forecast | Mean | Observed | Brier | Calibration error |
| --- | ---: | ---: | ---: | ---: |
| Win, balanced | 24.34% | 23.18% | 0.1244 | 2.65 pp |
| Exact call, balanced | 51.37% | 51.43% | 0.1612 | 1.36 pp |
| Win, mixed | 37.09% | 47.28% | 0.1681 | 10.18 pp |
| Exact call, mixed | 60.28% | 60.63% | 0.1487 | 0.75 pp |

**Next test.** Strategic Generation 5 inside Hard's full search. The head-to-head gains above measure direct network play. Balanced win forecasting is essentially unchanged, and the shared equal-skill assumption still underestimates the focal seat in mixed games. For forecast improvements, compare predictions on the same fixed game histories, with public observations as the only source of information about player tendencies. Keep this separate from experiments measuring playing strength.

Run artifacts are local under `experiments/selfplay-g6-44x16-42891283-600000-40000/`. Reproduce them with `npm run train:selfplay` followed by `node scripts/check-selfplay.js experiments/selfplay-g6-44x16-42891283-600000-40000/generation-5.json 10000 82563091`.

### Hard CPU benchmark

Run `node scripts/check-hard.js experiments/selfplay-g6-44x16-42891283-600000-40000/generation-5.json 1000 93618253` to start or resume the separate full-search test. One Hard seat faces three Medium seats in 1,000 pairs of four-player games. Both versions use the production decision budgets, bidding and card play, independent randomness for dealing, and matched search seeds. Only the rollout network changes. Results update after each pair in `generation-5.hard-93618253.json` next to the checkpoint. Do not run two writers on the same report. The predefined endpoint is the paired change in game win rate over all 1,000 pairs. Small differences may remain inconclusive.

## Public-information research cycle · Generation 6 baseline

All new models in this cycle are offline candidates. The browser still uses Generation 6. A lower Brier score means smaller squared errors in predicted probabilities. Margins below are approximate 95% paired intervals expressed as a half-width.

### Probability calibration

Generate one forecast in each of 4,096 independent simulated games. Draw a stable Easy, Medium or learned policy separately for each seat. Use 3–6 players, half bidding and half playing, with up to 128 simulations per decision. The outcome includes actual one-card playoffs. Use only the first 2,048 games to fit separate logistic corrections to the game-win and exact-call forecasts. Evaluate each correction against the original predictions on the same remaining 2,048 games.

The original probability is clipped to [0.001, 0.999] before taking its log odds. Add a learned correction based on a constant, those log odds, the difference between the focal seat's public style estimate and the mean rival estimate, and that difference times log(round size). Train with logistic loss and L2 regularization. The correction receives no roster identities, private opponent cards, policy assignments or future actions. Each forecast is for one seat. Applying independent corrections to a whole table could violate the requirement that win shares sum to one.

| Forecast | Brier before → after | Paired change ± margin | Log loss | Ten-bin absolute calibration error |
| --- | --- | --- | --- | --- |
| Game win | 0.103760 → 0.101942 | −0.001818 ± 0.002012 | 0.32274 → 0.31803 | 1.45 → 1.21 pp |
| Exact call | 0.151546 → 0.151790 | +0.000243 ± 0.001004 | 0.44262 → 0.44326 | 2.33 → 1.91 pp |

Both Brier intervals include zero. Binning alone would make exact calls look better despite slightly worse squared and logarithmic losses. The confirmation below rechecks the frozen corrections with 8,192 new games at 512 trials. Production uses much larger budgets. Synthetic evidence does not establish calibration for people. Never apply an empirical correction to a proved event.

Run from the repository root. The generator refuses to overwrite an existing sample file. For an existing sample, run only the reporting step.

```sh
node scripts/calibrate.js 4096 128 --pilot
node scripts/forecast-pilot.js experiments/public-calibration-4096-128.jsonl
node scripts/calibrate.js 8192 512 --pilot --confirm
node scripts/forecast-pilot.js experiments/public-calibration-4096-128.jsonl experiments/public-calibration-confirm-8192-512.jsonl
```

The confirmation uses indices 4096–12287 and the original fit. Results are in experiments/public-confirm-results.log.

| Confirmation | Brier before → after | Paired change ± margin | Log loss | Ten-bin absolute calibration error |
| --- | --- | --- | --- | --- |
| Game win | 0.106441 → 0.104529 | −0.001912 ± 0.001003 | 0.32981 → 0.32515 | 1.16 → 1.41 pp |
| Exact call | 0.149669 → 0.150159 | +0.000490 ± 0.000486 | 0.44196 → 0.44330 | 1.02 → 0.86 pp |

The correction lowered game-win Brier by 1.8% relative, particularly during play (−0.002526 ± 0.001439). The bidding subset was inconclusive (−0.001297 ± 0.001399). Grouped win calibration worsened despite better average squared error. Keep testing the game-win candidate offline and reject this exact-call correction. Require improved Brier score on independent forecasts, inspect bidding and play separately, and test joint table normalization before deployment.

### Hidden cards, game strategy and Hard

- [Hidden-card inference](INFERENCE.md) replays voluntary choices against each candidate layout. On 1,200 fresh synthetic positions, location Brier fell from 0.500822 to 0.491134. Effective samples fell from 400 to 259 per 512 draws. Test equal-time forecast accuracy and random opponents before promotion.
- [Score-aware card play](STRATEGY.md) adds 20 features to the live 32, including collective demand, score gaps and threats. Full fine-tuning lost 1.85 pp in the pilot. Freezing the original weights helped preserve strength, but the larger 10,000-pair test gained only 0.03 ± 0.60 pp. Averaging up to 16 matched futures yielded −0.17 ± 0.60 pp on the same holdout.
- Existing strategic Generation 5 inside Hard reached 527/1,000 pairs at the restart checkpoint. Candidate 429 wins versus 442 for live, −2.47 ± 3.54 pp. This is an interim observation only. Keep the original 1,000-pair endpoint.

### Bidder roadmap

Keep the existing bidder as the baseline. Refresh bid training with the current card policy and matched counterfactual bids on the same deals. Recompute the first leader and all replies for each bid. Measure exact hits, expected round points and final game wins separately. Compare a score-aware bidder only after isolating the card policy, especially in one- and two-card rounds and late games with narrow score gaps. Never expose simultaneous rival calls during training as inference inputs.

## Bidding refresh and joint win forecasts

### Bidder trained against Generation 6

The [candidate checkpoint](research/bid-refresh-250000.json) stays separate from production. Run the following from the root to reproduce training and the paired evaluation. Only the first seat changes bidder. Both versions get identical shuffled rounds. Resolve lead ties afresh on each branch with matched seeds. Game wins include actual playoffs. Per-round scores and exact rates exclude playoffs. Margins are approximate 95% paired intervals across games.

```sh
node scripts/train.js 250000 --refresh
node scripts/check-bid-refresh.js experiments/bid-refresh-250000.json 3000 92301171
node scripts/check-bid-refresh.js experiments/bid-refresh-250000.json 10000 18573461 --four
```

Started at live weights, retained 35 inputs, 16 hidden units, and one output. Training seed 65109833, 32 shards, 250,000 deals at 2–10 seats, 1,178,431 bids within three of the formula estimate. The acting player used Generation 6 when at least three players were present. Rivals mixed Easy, formula and learned strategies. Heads-up used formula play. Four Adam passes, initial rate 0.0005, batches of 256. Training mean squared error on the scaled target fell from 0.118846 to 0.118275. This measures fit, not playing strength.

Exploratory comparisons used 3,000 paired games per row. Learned tables use the incumbent bidder for all rivals and the learned card policy for all seats except heads-up. Mixed tables alternate learned and formula seats. Neither uses Hard's extra search.

| Players | Exact change (pp) | Points per round change | Game win change ± margin (pp) |
| --- | ---: | ---: | ---: |
| 4 | +0.605 | +0.0274 | +1.367 ± 1.159 |
| 4 mixed | +0.561 | +0.0228 | +0.267 ± 1.307 |
| 3 | +0.533 | +0.0067 | +0.567 ± 1.363 |
| 6 | +0.004 | -0.0019 | -0.533 ± 0.569 |
| 8 | -0.028 | -0.0016 | -0.233 ± 0.375 |
| 2 | +0.185 | +0.0090 | +0.200 ± 1.101 |
| 5 | +0.220 | +0.0096 | -0.300 ± 0.814 |
| 7 | +0.009 | +0.0002 | +0.433 ± 0.543 |
| 9 | +0.047 | +0.0051 | +0.033 ± 0.327 |
| 10 | +0.033 | +0.0033 | +0.567 ± 0.418 |

Four-player confirmation on fresh seeds, 10,000 paired games per row.

| Opponents | Exact change (pp) | Round points change | Game win change (pp) |
| --- | ---: | ---: | ---: |
| Learned | +0.626 ± 0.122 | +0.0301 ± 0.0118 | +0.44 ± 0.65 |
| Mixed | +0.540 ± 0.124 | +0.0195 ± 0.0122 | +0.60 ± 0.72 |

The refreshed bidder called about 0.065 fewer tricks per round. Exact calls and points improved on both four-player checks. Win intervals include zero. Gains were inconsistent across seat counts. Retain the incumbent pending more evidence on larger tables, full-search behavior and how a new bidder affects inference. The trainer now passes the requested deal count explicitly to each worker, so short runs honor their requested size.

### Joint calibration

```sh
node scripts/calibrate.js 3072 96 --joint
node scripts/check-joint.js experiments/public-calibration-joint-3072-96.jsonl
```

Use indices 16000–19071 on the public-profile experiment streams above. One forecast per game, 3–6 seats, 96 trials, half bids and half card plays. Multiply each seat's simulated share by exp((0.276362 + 0.544888 × ln(round size)) × (public style estimate − 0.5)), then normalize across all seats. Keep zero shares and skip the final round. Coefficients were frozen from the earlier pilot. A high estimate indicates past public bids and outcomes resemble the learned policy. No assigned CPU type enters the correction.

| Forecast | Whole-table Brier before → after | Paired change ± margin |
| --- | --- | --- |
| All | 0.452995 → 0.445191 | −0.007805 ± 0.004375 |
| Bidding | 0.463082 → 0.455506 | −0.007576 ± 0.006297 |
| Card play | 0.442909 → 0.434876 | −0.008033 ± 0.006079 |

Sum squared errors across seats, then average across games. This differs from the earlier single-seat Brier. Winner log loss fell from 0.83573 to 0.82330. Ten-bin absolute calibration error, weighting each game equally across seats, fell from 0.986 to 0.556 pp. Test at higher simulation budgets, on evenly matched tables and against human histories before deployment. This experiment leaves exact calls unchanged.

Hard CPU strategic challenger at 537/1,000 pairs, 438 wins versus 447 live (−1.68 ± 3.56 pp). Interim only. The original worker continues. See [inference notes](INFERENCE.md) for the separate replay weighting comparison.

## Whole-game value experiment V1

**Status** · Experimental. The game still uses the second bidder and Generation 6 card network. The guide loads V1 weights for an interactive example only. All tests use synthetic opponents. No human games entered training or evaluation.

### 1. New bidder inside Hard

Run `node scripts/check-hard.js research/bid-refresh-250000.json 500 18971239 --bidder`. It resumes from `experiments/bid-refresh-250000.hard-18971239.json`. Change only the bidder inside one Hard seat’s simulated decisions, including future rounds. Match seeds against three Medium opponents. Score actual game wins after playoffs. At 7/500 both versions won seven. This is far too early to interpret. The separate strategic Generation 5 card challenger reached 554/1,000 with 453 wins vs 462 live (−1.62 ± 3.45 pp). Keep both original endpoints. Never start a second writer for an active report.

### 2. Higher-budget joint calibration

Run `node scripts/calibrate.js 1024 768 --joint --confirm` then `node scripts/check-joint.js experiments/public-calibration-joint-confirm-1024-768.jsonl --confirm`. Fresh IDs 30000–31023, 512 bids and 512 plays. Eight times the earlier trial budget. Multiply each simulated win share by exp((0.27636 + 0.54489 × ln(hand size)) × (public learned-style estimate − 0.5)), then divide by the sum. This preserves the table total. Skip the adjustment in one-card rounds.

Whole-table Brier .453855 → .448699 (−.005156 ± .007585), log loss .840221 → .832487, calibration error 1.479 → 0.959 pp. The Brier interval includes zero. The effect may depend on the mix of opponent strengths.

### 3. Adaptive hidden hands

See [the paired inference test](INFERENCE.md#adaptive-replay-check--seed-75298623). Fixed replay gave lower average card-location error. Adaptive replay traded some precision for less concentration of weight on a few deals. The combined test uses adaptive replay.

### 4. Whole-game value network

Run `node scripts/train-value.js 12000` to write `experiments/value-12000.js`. The lesson snapshot is `public/value-weights.js`. Game IDs 0–11999, initialization and shuffle seed 637524. For three through six players each seat independently draws a persistent Easy, Medium or learned policy. Save each nonterminal round boundary, 132,000 in all. The target is the eventual winner including playoffs. Larger tables have fewer rounds and contribute fewer training rows per game.

Each seat gets 12 numbers including score gaps scaled by 6√rounds remaining, standings, table size, remaining rounds and public behavior. Use pre-round profiles in training and available observations at decision time in evaluation. No seat ID, strategy label, hidden hand or future deals enter the net. One shared 12 → 16 tanh → 1 network and a softmax across seats produce win shares. Train 208 parameters on −ln P(winner) using Adam over six shuffled passes, batches of 128. Training loss fell from .756446 to .732723. This is a training diagnostic.

At search time, remove simulated future points from each trial’s final scores to recover the projected end of this round. Apply the network and average using the trial weights. This estimates the value of a scoreboard under the training population. It does not learn a best response to every opponent. Split ties at terminal boundaries for evaluation. The actual game still plays out ties.

### 5. Forecast and play comparisons

Run `node scripts/check-value.js 1600 96` for the pilot and `node scripts/check-value.js 2400 384 --confirm` for the independent repeat. Use fresh output paths or archive earlier JSONL files first. Starting IDs 70000 and 90000. One observed action per game from seat zero, evenly split between bidding and card play and between all-Medium and mixed tables. Excludes final rounds. Compare against the realized winner, with each game weighted equally. Whole-table Brier sums seat squared errors. Log loss uses natural logs with probability floor 0.000001. Calibration error uses ten bins with equal total weight per game. Margins are 1.96 paired standard errors, exploratory without multiple-test adjustment.

| Pilot · 1,600 games | Brier | Δ vs simulation | Log loss | Calibration error |
| --- | ---: | ---: | ---: | ---: |
| Simulation | .513280 | — | .96373 | 1.414 pp |
| Replace future with value | .506627 | −.006653 ± .006482 | .93973 | .900 pp |
| Joint calibration only | .512401 | −.000879 ± .005162 | .96135 | 1.321 pp |
| Updated bidder + adaptive inference | .515555 | +.002276 ± .002813 | .96995 | .922 pp |
| Updated search, average calibrated forecast and value equally | .507863 | −.005416 ± .005656 | .94350 | .841 pp |

Value alone cut Brier 1.30% relative. Mixed .49800 → .48467, all-Medium .52856 → .52859. A lower calibration gap can coexist with a worse Brier score. The blend did not beat value alone on pilot Brier.

Run `node scripts/check-combined.js 100 24 4725731`. In 100 paired four-seat games against three Medium players the baseline won 49 and the blend won 54. Outcomes differed in 31 pairs. Gain +5 ± 10.92 pp. Each side used 24 trials per choice and separate random streams for future and current deals. This small search budget tests integration and does not establish a win-rate gain at Hard settings.

**Isolating the value estimate.** Repeating the combined run reproduced 49 vs 54. Adding `--value-only` to the same command leaves the live bidder, inference and current-round search in place. Change only how we rank the resulting scoreboards. The value seat won 70 vs 49 for simulation. In 35 changed outcomes, 28 switched to wins and 7 switched to losses, giving (28 − 7)/100 = **+21 ± 10.90 pp**. This is a follow-up on the same games. The 24-trial baseline is much weaker than full-budget Hard. With few trials, using a smooth win share for every future instead of one simulated win or loss may reduce noisy rankings. This is a hypothesis, not a measured cause.

Independent test started with `node scripts/check-combined.js 300 96 8915317 --value-only >experiments/isolated-value-300-96.log`. Preselect paired win rate over all 300 games. Do not pool these results with the pilot. Do not change live recommendations without confirming at higher budgets and testing more opponent styles and seat counts.

### Independent forecast repeat · 2,400 games × 384 trials

| Method | Brier | Δ vs simulation | Log loss | Calibration error |
| --- | ---: | ---: | ---: | ---: |
| Simulation | .529155 | — | .97331 | .811 pp |
| Value | .528057 | −.001099 ± .004620 | .97204 | 1.602 pp |
| Joint calibration | .528642 | −.000513 ± .004288 | .97413 | 1.666 pp |
| Updated bidder + adaptive inference | .528408 | −.000747 ± .001166 | .97161 | .676 pp |
| Blend | .526599 | −.002556 ± .004261 | .96929 | 1.547 pp |

None clears the overall Brier margin. Value reduced error at mixed tables (.491279 → .481629, Δ −.009650 ± .007711) and increased it at all-Medium tables (.567031 → .574484, Δ +.007453 ± .005047). Each subgroup had 1,200 games. Treat subgroups as exploratory. Bidding Δ −.003305 ± .006374 and play Δ +.001108 ± .006690. Neither shows a clear separate benefit. Different game IDs and budgets prevent attributing the change from the pilot solely to more trials.

The network trained on mixed opponents may infer persistent ability from lucky results at equal-strength tables. Test that hypothesis by retraining with more homogeneous games and comparing against an otherwise identical model without style inputs. Use new games. Keep recommendation win rate and displayed calibration as separate release criteria.

Interim Hard checkpoints after the forecast repeat were 458 vs 468 live at 562/1,000 for card play and 13 vs 16 live at 16/500 for bidding. Both tests remain open.

## Value V2 · training, opponent evidence and strategic self-play

Research only. The live bidder, Generation 6 card network, ranking and percentages stay unchanged. Local CPU runs include no human data. Unless noted, margins below are approximate 95% paired margins. Subgroups and repeated generations are exploratory. A smaller Brier score is better.

### 1. Broader training and a matched control

Run `node scripts/train-value.js 40000 --v2`, then repeat with `--blind`. Compare the resulting files under experiments to the two snapshots in public/value-v2*.js. Both use games 200000–239999 and seed 637524 for training. The order, initialization, 12 → 16 tanh → shared scalar architecture, softmax, Adam optimizer and six passes are identical. Each run uses the same 440,000 scoreboards from 40,000 distinct games with 3–6 seats.

One eighth of games are all learned, one eighth all Easy, one quarter all Medium, three eighths independently sample learned/Medium/Easy and one eighth additionally allow Bold/Cautious/Random. A sampled table can still draw identical strategies by chance. The control sets inputs x[6] through x[10] to zero during both training and evaluation, preserving round count and standings. Epoch mean training log loss fell .830542 → .820587 with behavior and .834772 → .826701 without it. V1 used easier-to-distinguish mixed opponents, so raw training loss across generations is not a fair comparison.

### 2. Opponent inference

`node scripts/fit-evidence.js` writes experiments/table-counts.json. The frozen lookup is research/table-counts.json. It uses 16,000 independent games starting at ID 300000. Half always play Medium and half draw each player independently from Easy, Medium and learned. Each nonterminal round supplies a pre-round public profile. The lookup groups by seat count, completed rounds in pairs (cap 4), range of learned-style probabilities in fifths, and table hit rate in quarters. The share (mixed + 10)/(total + 20) weights V2 against its control. It estimates which simulated population generated the table, not whether any particular player is talented. It cannot distinguish hidden CPU settings reliably in general. Different types of homogeneous tables still need testing.

### 3. Separate ranking and displayed probability

The offline recommendation ranks each action using the value network, with expected points then exact call as tie breaks. The displayed vector can be simulation only or a convex blend for that chosen action. Let s be simulation, v be V2 and y the one-hot winner. Minimize the sum of squared errors of s + a(v−s) over all games and seats. Setting its derivative to zero gives a = sum[(v−s)(y−s)] / sum[(v−s)²], clipped to [0,1]. This targets Brier, not calibration error directly. The 2,400-game development set fixed a = .740524369605771 before the independent test. Unadjusted V2 is the primary forecast comparison with V1. Also compare V2 to simulation, the control and the table-weighted estimate.

To reproduce, run `node scripts/check-v2.js 0` through shard 3, then `node scripts/check-v2.js report`. For the independent sample append `--confirm` to all five commands. Output files use exclusive creation. Archive existing outputs before repeating. One decision per independent game, half bids, half cards, half all-Medium tables and half mixed. No final rounds. Use the recorded action and simulate possible current hands once per trial. Apply each estimator to the same resulting scores. Monte Carlo plays future rounds, while each value estimate averages the network predictions at those boundaries with the same deal weights. The target includes actual playoffs.

| Development · IDs 400000–402399 · 192 trials | Brier | Log loss | ECE (pp) |
| --- | ---: | ---: | ---: |
| Simulation | .528056 | .98626 | 1.033 |
| V1 | .527431 | .97496 | 1.625 |
| V2 | .524503 | .96676 | 1.200 |
| V2 without behavior | .528661 | .97482 | 1.148 |
| Table-weighted | .525018 | .96814 | 1.219 |

V2 minus V1 −.002928 ± .002170, minus control −.004158 ± .002706, minus simulation −.003553 ± .003770. Mixed tables improved vs simulation by .010771, all-Medium worsened by .003665. The table classifier scored .16634 binary Brier vs .250 for a constant half, but using it did not improve overall winner Brier over V2. Ability to classify a simulated roster and ability to predict winners are separate questions.

### 4. Full-budget games and running checks

Start or resume each value challenger separately with `node scripts/check-hard.js experiments/value-v1.json 500 41920417 --value` and `node scripts/check-hard.js experiments/value-v2.json 500 41920417 --value`. The path identifies the experiment. Weights come from the frozen public snapshots. Each report in experiments ends with .hard-41920417.json. Never run two writers to one report. These tests replay the same deal and decision seeds across versions. The control runs hardDecision. The challenger uses its random stream order, hidden-hand search, round-level future pool and production budgets (1,024 per choice with 9–13 cards, 2,048 with 1–8 at four seats). Only the ranking uses the value estimate. All face three Medium opponents with actual playoffs. Outcomes are paired, so compare once at 500 games per model. Small early leads and streaks of unchanged outcomes carry little information.

### 5. Iterative value-guided card play

Run `node scripts/value-selfplay.js 3000 5000 3 7438293` and repeat with `--residual`. Separate experiment directories hold weights and reports for every generation. Each method used three sets of 3,000 four-seat training games. Sample 10% of card turns, skip forced actions, compare the frozen choice with a random legal alternative. Finish both rounds under the same frozen card network. Advance the frozen policy after each generation. A standings-only V2 teacher estimates the probability of eventually winning from each scoreboard, which avoids inferring different skill among identical self-play policies. Training splits terminal ties, evaluation plays actual playoffs.

The learner starts with Generation 6 and 20 zero-weighted inputs for group calls and the scoreboard. Only weights on those 20 inputs change. Minimize squared error of predicted differences with step .0005. Direct target = difference in win shares. Residual target = original Gen 6 preference + that difference − the same difference if all initial scores were equal. This forces training to isolate the effect of standings. It also mixes units of card preference and probability, a limitation worth tuning on separate training data.

| Method | Generation | Cumulative comparisons | Wins / 5,000 | Change vs 1,294 baseline wins |
| --- | ---: | ---: | ---: | ---: |
| Direct | 1 | 77,293 | 1,247 | −0.94 ± 0.73 pp |
| Direct | 2 | 154,456 | 1,250 | −0.88 ± 0.89 pp |
| Direct | 3 | 231,051 | 1,243 | −1.02 ± 0.97 pp |
| Residual | 1 | 77,293 | 1,286 | −0.16 ± 0.30 pp |
| Residual | 2 | 154,397 | 1,290 | −0.08 ± 0.37 pp |
| Residual | 3 | 230,873 | 1,279 | −0.30 ± 0.42 pp |

Each comparison uses the same 5,000 independent evaluation seeds. These are six paired evaluations, not 30,000 unique games. The narrower update reduced drift but did not establish stronger play. Keep Generation 6. A targeted next test would sample more choices where different rivals can be denied an exact-call bonus and compare against uniformly sampled choices on fresh games.

### Independent forecast confirmation · IDs 500000–504799

4,800 new games, 384 trials per recorded action. No retuning on the confirmation set. Lower values are better for all three metrics.

| Forecast | Brier | Δ vs simulation | Log loss | ECE (pp) |
| --- | ---: | ---: | ---: | ---: |
| Simulation | .532680 | — | .99296 | .786 |
| V1 | .528940 | −.003740 ± .003329 | .98358 | 1.193 |
| V2 | .527026 | −.005655 ± .002519 | .97792 | .734 |
| V2 without behavior | .530958 | −.001722 ± .001582 | .98533 | .747 |
| Table-weighted | .527376 | −.005304 ± .002238 | .97909 | .839 |
| Fixed display blend | .527270 | −.005410 ± .001874 | .97837 | .624 |

V2 beat V1 by .001915 ± .001551 Brier and the matched control by .003933 ± .001926. This supports the use of public history in these simulated games. V2 reduced overall Brier by 1.06% relative to simulation. Mixed Δ −.012829 ± .004201, all-Medium +.001520 ± .002753, bids −.003509 ± .003435 and plays −.007801 ± .003685, each on 2,400 games. The all-Medium estimate still favors simulation by a small, inconclusive amount. The table classifier scored .166645 but did not improve on V2 overall. No release for that adjustment.

The fixed blend had the lowest aggregate ECE. This is descriptive, since binning and sample size affect ECE. Aggregate gaps can cancel across groups. Mixed ECE went 1.994 → 1.427 pp and all-Medium went 1.811 → 1.909 pp. Display Brier changed −.011176 ± .003131 mixed and +.000355 ± .002036 all-Medium. Keep testing before promotion. These forecasts are for observed actions at 3–6 simulated seats, not optimized actions on human tables or the live 100,000-trial budget.

Progress snapshot after confirmation. The 96-trial V1 search had 162 vs 139 wins after 200/300 paired games (+11.50 ± 7.76 pp interim). Full Hard V1 and V2 had respectively 5 and 3 completed pairs with no changed outcomes. Separate Hard bidder challenger 22 vs 29 at 32/500. Earlier card challenger 470 vs 480 at 576/1,000. No interim stopping or promotion.

## Research follow-up · simulation budget, training population and player history

All models below are offline. The game keeps the existing simulation-based odds and Generation 6 card network. Larger numbers of trials help estimate an individual position under the simulated policies. Establishing forecast quality requires many actual winners from independent games.

### Previous game experiments

The independent 96-trial search experiment finished. V1 won 245/300 vs 211/300, a gain of 11.33 ± 6.21 percentage points. The winner indicator changed in 94 pairs, with 64 gains and 30 losses. At full Hard budgets, the 500-pair V1 and V2 trials, 500-pair bidder trial and 1,000-pair strategic card trial still have their original stopping rules. They use three Medium opponents. Do not equate the 96-trial gain with a full-budget result.

### Why blend two predictions?

For every candidate action, simulate the remainder of the current round on sampled deals. Simulation uses one sampled sequence of future rounds per trial. V2 applies frozen weights to the resulting scoreboard, public profile and remaining round count. Average each forecast with the same deal weights. The experimental ranker maximizes the V2 estimate. The experimental display uses 0.7405243696 × V2 + 0.2594756304 × simulation for that same action. The fit minimizes whole-table Brier on 2,400 positions using 192 trials. On 4,800 independent games at 384 trials V2 had the lowest Brier and log loss, while the blend had the lowest observed aggregate calibration gap. Each has correlated errors because the current round is shared. No universal optimal weight follows from this study.

Run `node scripts/worked-forecast.js` for the four-player worked example (game 951001, search seed 728341). Three spades and A♥, scoreboard 89/64/78/60. Both methods preferred three at 384, 10,000 and 100,000 trials per bid. For bid 3 the estimates (simulation / V2 / display) went 87.11 / 90.31 / 89.48%, 85.11 / 90.78 / 89.31% and 84.92 / 90.87 / 89.32%. The final exact-call estimate was 56.13%. These are forecasts on a case study, not a validation sample.

### Budget study · 1,024 games scheduled

Run `node scripts/high-budget.js 0` through worker 3, one process for each shard. Files in experiments/high-budget are atomic per game and existing games are skipped on resume. Never duplicate active workers. Use `node scripts/high-budget.js report` to include only the contiguous prefix of complete 16-game blocks or append a specific block endpoint. Game IDs 600000–601023, 3–6 players, half mixed and half all-Medium, half bids and half card plays, with at least two cards left. Each game measures the same recorded action at 384, 10,000 and 100,000 cumulative trials. Use 1,024 warmups for eligible hidden-hand follow-up searches as in the live worker. The trial counts exclude warmups. Cache only identical projected scores for the same decision. V2 never sees later-round outcomes. The test targets probability quality, not whether a different move would win.

First balanced block (16 games) at 100,000 trials gave 0.56979 simulation, 0.57635 V2 and 0.57411 display. V2 minus simulation +0.00656 ± 0.02923 Brier. Far too early to select a model. The full endpoint entails 102.4 million current-round trials plus future rounds. Keep the share fixed and report the paired interval at completion.

### Targeting opponents’ ten-point bonuses

`node scripts/bonus-training.js` samples legal alternatives with the frozen Generation 6 policy and scores-only teacher using the previous residual objective. Training seed 498273. A pair is flagged if any rival hits their bid on one branch and misses it on the other. This includes both directions and forced consequences. The hidden future label is only used to select training examples. No such feature enters the model. Choose up to 12 pairs per game uniformly or by flag then identical random tie order. Across 4,000 games each learner received 47,994 updates, with 14,726 vs 30,794 flagged examples. This controls for training volume.

With 8,000 new four-seat games the live champion won 2,021, uniform 2,017 and targeted 2,009. Targeted vs uniform −0.10 ± 0.19 pp. Targeted vs champion −0.15 ± 0.28 pp. No advantage from this sampling change alone. Search over plausible hidden hands remains a promising alternative to teaching a single card preference from one realized deal.

### Hidden widths and broader tables

Run `node scripts/train-value.js 40000 --v2 --width=32` and repeat with 64. Compare with the frozen 16-neuron V2. All use the same 440,000 states, optimizer schedule and 12 inputs. Initial random seed 637524 is fixed but extra weight initialization consumes more draws, so shuffled row order can differ. This checks one training run at each width. To separate population from game count, also run `node scripts/train-value.js 16000 --v2` and `node scripts/train-value.js 16000 --expanded`. The original distribution gives 176,000 scoreboards vs 156,453 for expanded. The expanded run cycles 2–10 players on IDs 700000–715999. In 495 games a random seat uses a reduced 16-trial search with shared future scores. This is much cheaper than full Hard. The population, player counts and row counts change together. The experiment cannot isolate the search players’ contribution.

Run `node scripts/check-boundaries.js generate` then `node scripts/check-boundaries.js`. Evaluate one randomly preselected nonterminal scoreboard per unseen game and the winner after playoffs, with prior public history frozen before the scored round. There is no simulated current hand or action choice here. This measures network quality at a known scoreboard directly. The three test groups start at IDs 900000, 920000 and 930000. The last has one reduced-budget search seat in every game.

| Network | Core (8,000) | Expanded (3,600) | Search seat (180) |
| --- | ---: | ---: | ---: |
| V2, 16 neurons | .475213 | .491303 | .442442 |
| Same data, 32 | .474350 | .490795 | .442640 |
| Same data, 64 | .474022 | .487848 | .437987 |
| 16k original distribution, 16 | .476314 | .496772 | .446357 |
| 16k expanded distribution, 16 | .476118 | .486019 | .429621 |

The 64-neuron model reduced Brier on core by .001190 ± .000723. The 32-neuron change was −.000862 ± .000965. Expanding training reduced error on broader tables by .010753 ± .003549 vs its 16k control. The search-only group is small. These observations motivate a separate joint test. Run `node scripts/train-value.js 16000 --expanded --width=64` and both boundary commands with `--confirm` appended. The repeat uses new IDs offset by 300000.

### Predicting a person's next action using public history

Run `node scripts/check-history.js` and repeat with `--confirm`. Each simulated player draws a stable style from Easy, Medium, Learned, Cautious, Bold or Random. One seat and a prespecified round per independent 3–6 seat game. Use only the first qualifying reply per event. Inputs exclude the hand, strategy and outcome. The context forecast pools event counts by current public situation with one imagined success and one failure. The personalized estimate groups comparable prior behavior and adds 25 examples at the context rate for stability. Hit uses table size, round size, call, earlier accuracy and similarity to learned bidding. Push predicts overtaking the current leader when exactly on target, using trump status, winning rank, position and previous overtaking rate. Ruff predicts playing a spade on a non-spade lead, using tricks needed, demonstrated void, current winner's suit, round size, earlier ruff rate and hit rate. Includes forced choices. These predict events rather than intent. A lower binary Brier means improved prediction.

First study (IDs 800000–831999, 24k train, 8k test). Personal minus context Brier for hitting the call −.004650 ± .001269, overtaking +.000867 ± .000693, ruff −.000550 ± .000487. The initial overtaking estimate split sparse observations by bid accuracy as well as previous overtaking rate.

Follow-up (IDs 1000000–1063999, 48k train, 16k test). Remove that extra split for overtaking and use 100 context examples instead of 25 for that event. Training size also doubled so this does not attribute change to one factor. Separate test outcomes:

| Event | Eligible games | Context Brier | Personal Brier | Paired change |
| --- | ---: | ---: | ---: | ---: |
| Exact call | 16,000 | .204870 | .199514 | −.005356 ± .000975 |
| Overtake | 7,748 | .106282 | .105694 | −.000588 ± .000348 |
| Ruff | 15,723 | .088704 | .088087 | −.000617 ± .000264 |

The largest relative gain is 2.61% for exact calls. These predictors have not been tested inside the deal sampler or against real people. Feeding correlated public evidence into a second likelihood term without validation risks counting it twice.

### 100,000-trial follow-up · first 32 games

Use `node scripts/high-budget.js report 32` for this fixed snapshot. Positions were chosen in advance. Finish all four groups of player counts before reading each block so slow hands are represented. Total 3.2 million trials and 32 realized winners.

| Cumulative trials per action | Simulation Brier | V2 Brier | Fixed blend Brier |
| --- | ---: | ---: | ---: |
| 384 | .557757 | .554487 | .554408 |
| 10,000 | .570020 | .556689 | .559511 |
| 100,000 | .570012 | .557173 | .559873 |

At 100,000, paired V2 Δ −.012839 ± .024836 and blend Δ −.010139 ± .018537 vs simulation. Neither distinguishes a winner. The ordering reversed after the first 16. Mean absolute movement of seat zero's estimate from 384 to 100k was 1.437, .502 and .671 pp respectively. From 10k to 100k it was .175, .069 and .075 pp. These are changes between nested estimates, not errors against the true probability. This sample says very little about calibration. No reweighting based on interim data.

### Fresh scoreboard validation

Repeat set after training the combined model. Each row uses the same 8,000 core games, 3,600 broader games and 180 games with one reduced-budget search opponent. These games were not in the first test.

| Model | Core | Broader | Search |
| --- | ---: | ---: | ---: |
| V2 | .471064 | .495495 | .445367 |
| 32 neurons, V2 training | .470106 | .495626 | .444836 |
| 64 neurons, V2 training | .470088 | .492990 | .440495 |
| 16 neurons, broader training | .471552 | .490446 | .430701 |
| 64 neurons, broader training | .472286 | .490501 | .432552 |

64 vs 16 on V2 data, core Δ −.000976 ± .000712. Broader training with 16 neurons vs V2 on broad tables Δ −.005050 ± .002413. Adding width on top of broader training Δ +.000055 ± .001074 there. The combined model regressed on core vs V2 by .001221 ± .000923. Keep the 64-neuron V2 and 16-neuron broader checkpoints under research/ for further offline studies. These are repeated test populations but only one initialization per training configuration. No change to live strategy.

### Full Hard snapshot at 08:20 local time, December 25

| Candidate | Completed / planned | Candidate vs live wins | Paired difference |
| --- | ---: | ---: | ---: |
| Value V1 | 193 / 500 | 160 vs 155 | +2.59 ± 5.47 pp |
| Value V2 | 185 / 500 | 151 vs 149 | +1.08 ± 5.41 pp |
| Bidder refresh | 226 / 500 | 188 vs 196 | −3.54 ± 5.05 pp |
| Strategic card challenger | 754 / 1,000 | 614 vs 626 | −1.59 ± 2.96 pp |

All four are interim, with approximate paired 95% margins overlapping zero. They do not establish a benefit or equivalence. Different completion counts prevent direct unpaired model rankings. Check experiments/*.hard-*.json and the strategic card subdirectory for later progress.

## Position-dependent win forecasts · December 25

**Status** Research only. Live game rankings and displayed odds are unchanged. The lesson uses the fitted model. No player identities, actual CPU settings or later cards are included in the prediction inputs.

### How the dynamic weight works

For every seat let s be the ordinary game-win estimate, v the frozen Generation 2 estimate on the same projected scoreboards and y the one-hot winner after playoffs. Compute one weight α for the entire table. Display s + α(v − s). A single convex combination keeps all seats nonnegative and their probabilities summing to one. The experimental recommendation maximizes v before the display adjustment. Evaluations below assess the actual recorded action, not the policy of choosing the highest forecast. See scripts/dynamic-recommendation.js.

Fit α = clip(x·w,0,1) with nine inputs. These are 1, √(32/trials), twice the mixed-table estimate minus one, ordinary rounds remaining divided by the maximum after round one, (players − 4.5)/1.5, a bid indicator, four times the total variation distance between the forecasts capped at one, the highest simulated win probability and the product of the noise and mixed evidence terms. The learned table estimate uses public evidence from the 16,000-game table study. It is an estimate of the simulated population, not a rating of a person.

The fitting objective before clipping sums squared residuals ||(y−s) − (v−s)(x·w)||² with ridge regularization on all slopes. The penalty is λ times the sum of weighted ||v−s||². Solve the small normal equations by coordinate descent. Select λ from .001 to 1 using five folds grouped by game ID and clipped Brier error. Chosen λ = .1. The display limits the fitted weight to 0–1. Coefficients are in public/dynamic-weights.js and research/dynamic-model.json. A separate weight fitted by trial budget alone was .91548, .89823 and .61819 at 32, 96 and 384 trials. These are useful controls, not the dynamic model.

Training uses earlier V2 development and validation games (2,400 at 192 and 4,800 at 384). Those earlier results are now development data for this model. Add 1,600 new games at three budgets with weight 1/3 per snapshot. Total 8,800 distinct games. Test on 3,200 untouched games (IDs 1501600–1504799), half bids and half cards, half all-Medium and half mixed. Results at the three budgets reuse games. The 32 and 96 checkpoints include the same 384 warmups as the 384 checkpoint when applicable, so they are not CPU runtime comparisons. The simulation and V2 forecasts use the same deal weights.

| Trials | Simulation Brier | Fixed .7405 | V2 | Budget only | Dynamic | Mean V2 weight |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 32 | .536951 | .516937 | .515484 | .515640 | .515934 | 78.60% |
| 96 | .522419 | .513830 | .513419 | .513420 | .513158 | 76.75% |
| 384 | .517769 | .512864 | .512752 | .513206 | .512473 | 75.52% |

Primary comparison at 384 trials. Dynamic minus fixed Brier −.000391 ± .000558, minus simulation −.005296 ± .002552, minus V2 −.000279 ± .000641. Approximate paired 95% margins are exploratory. Dynamic log loss .94206 vs fixed .94345 and V2 .94254. ECE .541 pp vs fixed .584, V2 .589 and simulation .510. Dynamic weights averaged 83.16% mixed vs 67.89% all-Medium. Exploratory Δ vs fixed −.001189 ± .000938 mixed, +.000407 ± .000602 all-Medium. The one weight per game is predictive, not a causal explanation of playing strength. Do not promote on the small overall difference.

For reproducibility, generate both older V2 studies as above, then run `node scripts/dynamic-games.js 0` through shard 3 and `node scripts/train-share.js fit` followed by `node scripts/train-share.js report`. Each position has its own atomic output and can be resumed. The reporting script falls back to the checked-in model if the local fit is absent. The locked second test uses 8,192 new games beginning at ID 4000000 with 1,024 trials and up to 1,024 warmups. Append `--confirm` to each generation command and run `node scripts/train-share.js confirm`. The local run is chained to report automatically after all shards. Primary endpoint is change from the fixed blend in Brier at 1,024. These observations extrapolate beyond 384. No tuning on the second test.

### High-budget dynamic check

Use `node scripts/train-share.js high`. Reconstruct only public table-mix inputs from the same game IDs, check replay winners and reuse the 100k forecasts. The first 128 are exploratory because earlier blocks were already inspected. The script additionally reports games after the first 128 separately. At 96 fully blocked games, simulation / V2 / fixed / dynamic Brier = .579705 / .569663 / .571440 / .569292. Dynamic minus fixed −.002148 ± .002173 and minus V2 −.000371 ± .003273. Corresponding log losses 1.05633 / 1.04316 / 1.04485 / 1.04080. Calibration error 3.772 / 3.544 / 3.399 / 3.484 pp. Little evidence for a best method at this budget. Do not mix partial, faster worker blocks into the comparison.

### Behavioral estimates inside search

Run `node scripts/check-behavior-search.js` with the checked-in lookup from the 48,000-game behavior training set. 1,200 fresh games (IDs 3200000–3201199), one recorded midround play each, 128 sampled deals, shared future scores and seeds. Use the exact-call forecast lift to adjust the prior for learned play by half the difference in predicted hit rates, bounded to .05–.95. For push and ruff, pool the history group’s predicted rate over public contexts relative to the matching context-only rate, multiply the observed style by the square root of that ratio, limit to .03–.97. This avoids treating a raw rate on all leads as the chance of trumping when void. Use those adjusted tendencies in bid evidence, play evidence and simulated replies. Compare ordinary evidence and the alternative that replays earlier legal choices. The original hidden hand is used only for scoring. A style prior remains an assumption. These tests do not change production defaults.

| Method | Location Brier | Winner Brier | Winner ECE (pp) |
| --- | ---: | ---: | ---: |
| Live | .478564 | .476689 | 1.221 |
| Adjusted profiles | .478539 | .476806 | 1.104 |
| Replay | .471901 | .481218 | 1.007 |
| Both | .471901 | .481092 | .804 |

Profile-only location Δ −.000025 ± .000018, winner +.000117 ± .000620. Replay location Δ −.006664 ± .001108, winner +.004529 ± .004270. Both winner +.004403 ± .004335. The profile adjustment alone had little effect. Better card estimates do not guarantee better game-win odds. Test higher effective sample sizes and held-out human play before any release.

### Strategic training across hidden deals

`node scripts/hidden-training.js` uses 2,000 four-player mixed games, one nonforced midround choice per game with 2–8 cards initially. Rank all legal cards using the frozen champion as a reference. Compare 4,164 action pairs. The reference learner gets the first plausible allocation. The other averages 256 allocations per position with public evidence weights, shared between actions. For each finish, V2 estimates the difference between game win with actual standings and a tied starting scoreboard. The difference of these adjustments for the two actions is added to the original card preference. Only 20 extra inputs receive updates over eight passes. Simulation rollouts use the current round only. The true hidden hand and future winner are not training labels.

On 5,000 fresh paired games the live model won 1,236, single-deal 1,230 and multi-deal 1,237. Multi minus single +.14 ± .26 pp. Multi minus live +.02 ± .34 pp. No basis for replacing Generation 6.

### V3 candidate and continuing full-budget trials

`node scripts/train-value.js 48000 --v3 --width=64` uses IDs 2000000–2047999, 2–10 seats, 6,003 games containing one 32-trial search opponent. The earlier expanded sample used 495 games with one 16-trial seat. The 64-neuron network uses the existing 12 inputs. The run is chained to `node scripts/validate-v3.js` on completion with 8,000 standard, 5,400 broader and 450 dedicated reduced-search games. It compares against V2, the previous broader network and the previous 64-neuron V2. No V3 performance claim until training and evaluation finish.

08:33 local checkpoint, candidate vs live. Hard V1 169 vs 164 after 204/500 (+2.45 ± 5.35 pp), V2 160 vs 158 after 196/500 (+1.02 ± 5.30 pp), bidder 196 vs 204 after 237/500 (−3.38 ± 4.81 pp), strategic cards 621 vs 632 after 764/1,000 (−1.44 ± 2.96 pp). All comparisons remain open.

### Dec 25 · Frozen dynamic weighting, confirmation

All 8,192 games finished. One recorded move per game, matched outcomes. No refitting. `node scripts/train-share.js confirm` at the specified 1,024-trial endpoint gave the following. Smaller is better for all three metrics. ECE groups player probabilities into ten bins and weights each game equally.

| Forecast | Table Brier | Log loss | ECE (pp) |
| --- | ---: | ---: | ---: |
| Simulation | .529951 | .981463 | .372 |
| V2 | .525758 | .971733 | .497 |
| Fixed | .525811 | .971917 | .214 |
| Dynamic | .525346 | .971155 | .290 |

Dynamic minus fixed Brier −.000465 ± .000342, paired approximate 95% margin. A small gain on the primary endpoint. Secondary comparisons vs simulation −.004605 ± .001557 and vs V2 −.000412 ± .000377. Average V2 share 74.89%. In 4,096 mixed games the share reached 82.34% and Brier changed by −.000978 ± .000580 vs fixed. In 4,096 all-Medium games it was 67.45% and +.000048 ± .000363. Subgroups are exploratory. No claim about better move selection or improved calibration over fixed.

### Dec 25 · 100,000 simulations per recorded action, interim

`node scripts/high-budget.js report 336` and `node scripts/train-share.js high` at 21 complete blocks. Exclude the first 128 games for the prospective comparison. Hold the 32–384 trial fit constant. The remaining 208 average 74.39% V2 weight.

| Method | All 336 Brier | Fresh 208 Brier | Fresh log loss | Fresh ECE (pp) |
| --- | ---: | ---: | ---: | ---: |
| Simulation | .532796 | .512406 | .943268 | 2.204 |
| V2 | .528662 | .508304 | .933481 | 3.279 |
| Fixed | .528826 | .508450 | .934645 | 2.625 |
| Dynamic | .528322 | .507626 | .932656 | 2.983 |

Fresh paired Brier change for dynamic vs fixed −.000824 ± .001795, vs V2 −.000679 ± .002254, vs simulation −.004780 ± .009186. All three include zero. Repeated interim looks are descriptive. No release. Across 336, mean absolute shift in the acting player's simulation odds to 100k was 1.261 pp from 384 and .215 pp from 10k. More draws per game cannot replace independent winners.

### Matched V3 replay protocol

Run `node scripts/high-budget.js 0 --v3` through shard 3 after training. Each worker stops at its first missing V2 record and resumes on rerun. `node scripts/high-budget.js report --v3` compares only complete 16-game blocks. Keep the V2 archives untouched. Check winner, action type, deal size, game ID, table type, simulated probabilities and effective draws at every checkpoint before pairing. Replace V2 in the forecast, using the same frozen coefficients and recalculating forecast disagreement. This tests transfer without fitting a V3-specific blend. The main comparison is V3 vs V2 Brier at 100,000. Blended forecasts and lower budgets are exploratory. The same games informed past V2 research, so use fresh games before a release.

09:52 local, Hard against three Medium players. Candidate vs live wins, matched difference ± approximate 95% margin. V1 216 vs 212 after 263/500 (+1.52 ± 5.17 pp), V2 207 vs 203 after 254/500 (+1.57 ± 5.24 pp), refreshed bidder 244 vs 254 after 299/500 (−3.34 ± 4.34 pp), strategic cards 668 vs 680 after 820/1,000 (−1.46 ± 2.89 pp). Each interval still includes zero.

09:54 checkpoint, 384 complete games at 100k. All Brier in the same order (simulation, V2, fixed, dynamic) .529812 / .525705 / .525874 / .525130. Fresh 256 Brier .511753 / .507686 / .507842 / .506718. Fresh log loss .94181 / .93206 / .93331 / .93091. ECE 1.786 / 2.653 / 2.262 / 2.559 pp. Average fresh V2 share 74.55%. Dynamic vs fixed −.001124 ± .001624, vs V2 −.000968 ± .002079, vs simulation −.005035 ± .007973. Still inconclusive. Mean absolute simulation shifts on all 384 were 1.230 and .210 pp.

### V3 · Completed training and independent scoreboard validation

48,000 simulated games yielded 469,332 round boundaries. Six passes reduced training log loss from .771209 to .760004. Archived in research/value-v3-64w-48000.js. To reproduce validation without retraining, copy the archive to experiments/ under the same name and run `node scripts/validate-v3.js`. Each independent game contributes one randomly selected round boundary with true post-round scores and history available at that round’s start. Compare to the eventual winner. These are easier inputs than forecasting unknown end-of-round scores from a live choice.

| Games | V2 → V3 Brier | V3 minus V2 ± 95% | V2 → V3 log loss | V2 → V3 ECE (pp) |
| --- | ---: | ---: | ---: | ---: |
| 8,000 core | .474997 → .473211 | −.001786 ± .001258 | .869900 → .867069 | .964 → .437 |
| 5,400 expanded | .497331 → .490951 | −.006380 ± .002534 | .943589 → .931376 | .299 → .444 |
| 450 with a 16-trial rival | .467690 → .459373 | −.008316 ± .009398 | .885344 → .866975 | 1.150 → 1.274 |

Against wide V2 the corresponding changes were −.000353 ± .000906, −.003970 ± .001977 and −.004410 ± .006890. Against the 16-unit broader model they were −.001461 ± .001275, −.002065 ± .001649 and +.000100 ± .005648. The core test does not isolate an advantage over wider V2. In an exploratory split of the expanded set by seat count, changes vs standard V2 were −.009202 ± .007297 for 2, −.000856 ± .002291 for 3–6 and −.011199 ± .004884 for 7–10. Extend live-choice testing beyond 3–6 before generalizing.

First 16 matched replays at 100,000 trials, Dec 25. V2 .576347 → V3 .572518 (−.003829 ± .015142). Dynamic V2 .571355 → dynamic V3 .569390 (−.001964 ± .010753). Simulation .569789 → dynamic V3 .569390 (−.000399 ± .018378). First block validates the comparison machinery. No evidence sufficient for promotion. Keep the live estimator and Hard unchanged.

### Dec 25 · Final results and release of dynamic V2 odds

All eight shards finished. Reproduce with `node scripts/high-budget.js report --v3` and `node scripts/train-share.js high`. At 100,000 weighted trials for one recorded action in each of 1,024 independent simulated games, 3–6 seats, half bids and half plays, lower is better. Each replay matched simulated probabilities and effective sample counts. Whole-table Brier sums squared errors across seats. ECE weights each game equally and is in percentage points.

| Method | Brier | Log loss | ECE (pp) |
| --- | ---: | ---: | ---: |
| Simulation | .512949 | .940866 | 1.650 |
| V2 | .507457 | .931503 | 1.016 |
| V3 | .509524 | .936269 | 1.169 |
| Fixed V2 | .507987 | .932514 | .924 |
| Dynamic V3 | .509128 | .934908 | 1.256 |
| Dynamic V2 | .507210 | .930637 | .911 |

The primary V3 vs V2 Brier difference was +.002067 ± .002454. No clear win for V3. With the V2-fitted mixing rule, V3 minus V2 was +.001918 ± .001916, a borderline exploratory difference. Dynamic V3 vs simulation −.003822 ± .002917. Dynamic V2 vs simulation −.005739 ± .003962. Margins are approximate paired 95% intervals, without multiple comparison correction.

Excluding the 128 earlier games, dynamic V2 vs simulation on 896 games reduced Brier from .505381 to .499389 (−.005991 ± .004155), log loss .928283 to .917569 and ECE 1.839 to .991 pp. Average V2 weight 74.60%. Against fixed V2 −.000891 ± .000887, against standalone V2 −.000313 ± .001026. Small blend differences warrant caution. Dynamic V3 vs simulation on the same subset −.00403 ± .00309. For the acting seat alone, dynamic V2 Brier .113615 → .112727 (−.000888 ± .001772), inconclusive. On all games, mixed and all-Medium table Brier changes vs simulation were −.01066 ± .00705 and −.00081 ± .00357 respectively. Subgroups are descriptive. No human-player validation.

Release decision: dynamic V2 for displayed Personal game-win odds with 3–6 players and future rounds, including review. Use the same sampled scores and weights for both forecasts, with a bounded per-position cache. Keep raw simulated rankings, paired uncertainty, grades, CPU strategy, exact calls and round metrics. All hands, unsupported table sizes, missing profiles and final rounds retain their previous calculation. The live worker also shows interim estimates and can refine past 100k. The 500k budget has not been separately validated. Next test a V3-specific fit on separate data and evaluate on fresh games including 7–10 seats.

### Dec 25 · Completed full-budget Hard comparisons

| Candidate | Pairs | Candidate wins | Control wins | Changed results | Win difference ± 95% (pp) |
| --- | ---: | ---: | ---: | ---: | ---: |
| V1 | 500 | 412 | 409 | 85 | +.60 ± 3.62 |
| V2 | 500 | 413 | 409 | 80 | +.80 ± 3.51 |
| Refreshed bidder | 500 | 405 | 418 | 85 | −2.60 ± 3.61 |
| Strategic card generation 5 | 1,000 | 819 | 823 | 184 | −.40 ± 2.66 |

No clear win-rate improvement against three Medium opponents. Keep Hard, the current bidder and the Generation 6 card policy unchanged. These experiments did not test dynamic V3 as a move selector.

### Dec 25 · V3 weighting, table coverage and public player history

Frozen design. Use four local workers, each running `node scripts/forecast-study.js GROUP SHARD` in group order fit, check, wide, confirm with SHARD 0 through 3. Run `sh scripts/finish-forecast-study.sh` alongside them for automatic reporting. Files are atomic per game. Re-run the same commands to resume. One preselected seat-zero action per simulated game. Split evenly between calls and cards, all-Medium and randomized Learn/Medium/Easy rosters. Include forced actions. The evaluator never reads the actual CPU assignment. Inputs are the same weighted end-of-round scores for both networks, before the simulated future is added. The policy for later simulated rounds is shared. Partial worker totals overrepresent fast games, so use complete sets for evaluation.

| Set | IDs starting at | Games | Seats | Trials |
| --- | ---: | ---: | --- | ---: |
| Fit | 5100000 | 4096 | 3–6 | 32 and 384 nested |
| Check | 5200000 | 4096 | 3–6 | 384 |
| Wide | 5300000 | 2000 | 2, 7, 8, 9, 10 equally | 384 |
| Confirm | 5400000 | 1024 | 3–6 | 100000 |

1. V3-specific weights. Freeze V3 and fit the nine mixing coefficients anew. Give each fit game one vote across its two checkpoints. Also include the old 1,024 high-budget games at one vote each. They are now training data. Reconstruct public history from their seeds and assert the winners. Choose the ridge penalty by five-fold validation grouped by game. Main endpoint is paired whole-table Brier at 100,000 vs V3 with inherited weights. Also compare to released dynamic V2. No weight tuning on check, wide or confirm.
2. Table expansion. Compare both blends with simulation alone at each additional seat count. V2 is extrapolating. An unseen table bucket has neutral mix probability .5. A pooled result alone cannot qualify all sizes.
3. Player history. Fit a separate five-coefficient correction to the released blend on the 4,096 fit games at 384. Multiply each probability by exp(w·x) then renormalize across seats. Features are style strength minus .5, signed bid miss, smoothed ruff and on-target overtake rates minus their priors, and (hits+2)/(rounds+4) minus .5. Gradient ascent on winner log likelihood for 150 steps, rate 2, L2 gradient .01w. Evaluate paired winner forecasts on fresh check and confirm games. A supplement to the existing public style features. No CPU labels or private cards.

### Dec 25 · Learning directly from terminal wins

Run `node scripts/terminal-strategy.js`. Train on 12,000 four-seat games with Generation 6 continuations. For each sampled decision play the champion and one other legal card on the same deal. Compare eventual wins including actual playoff rounds on up to 64 matched sets of subsequent scores (this game and up to 63 prior training games). Reusing future scores is valid here because all downstream policies ignore standings. Recompute playoffs on each changed scoreboard. Two learners share the same data and update only the weights connecting 20 extra inputs to the 16 hidden units. Direct target = average win difference. Score adjustment target = original preference gap + win difference − win difference with prior scores erased. Starting tied should preserve the original preference. Evaluate each frozen learner in seat zero on 20,000 disjoint paired games. Primary endpoint is score adjustment vs Generation 6. Do not add the overlapping 1,000-game development pilot to evaluation totals.

### Dec 25 · Two tests of using forecasts to select moves

Run `node scripts/choice-study.js 0 384` and shard 1, then repeat without the last argument for 100,000 per choice. Report with `node scripts/choice-study.js report 384` or omit the budget for the large study. Each budget has 512 separate four-seat games. Change a single bid or first eligible nonforced card decision in a round of 2–6 cards or later, excluding the final round. Compare the highest simulation win frequency with the highest dynamic V2 forecast from the same search. Restore the game including the true hidden hands only for scoring each continuation. Use shared future seeds and Medium for every other decision. The smaller pilot had 11 games without a qualifying choice. Of 501 comparisons, 63 choices differed, seven changed whether seat zero won, and dynamic won 143 vs 144 (−.20 ± 1.04 pp). A second complementary test runs `node scripts/check-hard.js experiments/dynamic-v2.json 500 78205121 --dynamic` against three Medium rivals, changing every eligible Hard decision at the usual 384/1,024/2,048 budgets. This is a full-game test with separate seeds, not the one-action comparison.

### Terminal strategy results

Of 307,623 training pairs, 83,952 (27.29%) had different average win gaps after erasing earlier scores. A change in magnitude does not imply a reversal. Across 20,000 evaluation games the live policy won 5,048, direct 4,897 and score-adjusted 5,005. Direct minus live −0.755 ± 0.521 pp. Score-adjusted minus live −0.215 ± 0.228 pp. Adjusted minus direct +0.540 ± 0.513 pp. The primary comparison does not show improvement. Keep Generation 6. The same gameplay after the sampled choice was used to teach both strategies, whereas the learned policy may change many subsequent decisions during evaluation. Test training on its own continuations before increasing network size.

V3 fit selected λ=.01. Archived coefficients in research/odds-frozen.json and the guide copy in public/research-blend.js. The 5,120 fit games include all prior 100k games. Their scores cannot validate this fit.

### 4,096 held-out games at 384 trials per action

| Estimate | Table Brier | Log loss | ECE (pp) |
| --- | ---: | ---: | ---: |
| Simulation | .529371 | .984425 | .479 |
| Dynamic V2 | .525014 | .972480 | .692 |
| V3 with inherited rule | .524388 | .971634 | .452 |
| V3 with its own rule | .524364 | .971448 | .507 |
| V2 plus individual adjustment | .524886 | .972277 | .673 |

V3-specific minus inherited −.000024 ± .000288. V3-specific minus dynamic V2 −.000651 ± .001061. V2 plus individual adjustment minus V2 −.000128 ± .000411. All three include zero. Mean live share .75393 vs fitted V3 .87940. A larger share alone is no evidence of improvement. V3-specific minus simulation −.005007 ± .002052. Keep the frozen rules for 100k confirmation. The original release benchmark is now in training and cannot establish superiority here.

### 2,000 expansion games at 384 trials

| Seats | Simulation | Dynamic V2 | Refit V3 | Refit V3 minus simulation ± 95% |
| --- | ---: | ---: | ---: | ---: |
| 2 | .344916 | .342763 | .334005 | −.010911 ± .010728 |
| 7 | .629784 | .626753 | .625384 | −.004400 ± .004429 |
| 8 | .655558 | .655201 | .655016 | −.000542 ± .003674 |
| 9 | .702477 | .701954 | .703055 | +.000577 ± .003106 |
| 10 | .690235 | .689608 | .688067 | −.002167 ± .002442 |
| Pooled | .604594 | .603256 | .601106 | −.003488 ± .002563 |

The two-seat group contributes most of the reduction and has a borderline interval before correcting for five comparisons. Its ECE drops from 4.835 to 2.324 pp. The eight-seat ECE goes from .897 to 1.388 pp. Neither the pooled result nor one 400-game subgroup warrants a release across all five sizes. Prioritize a fresh two-player replication. No change to the live seat ranges.

Continuing runs are checkpointed in experiments/odds-confirm (1,024 new games at 100,000 trials, automatic report in odds-confirm.log), experiments/move-100000 (512 one-action scenarios) and experiments/dynamic-v2.hard-78205121.json (500 paired games). The foreground guide distinguishes these from completed tests. Recheck completed counts before interpreting results.

### Dec 25, 21:17 local · Fresh 100,000-trial interim check

Run `node scripts/score-forecasts.js confirm --checkpoint 96`. Omit the number for the latest complete groups of 16. This leaves the final report and frozen weights untouched. Six complete blocks out of 64, IDs 5400000–5400095. At this check 127 files existed. Faster workers finish different game types first, so the comparison excludes all incomplete blocks. The earlier 1,024-game release study contributed to fitting the new coefficients. Its results cannot validate the refit.

| Forecast | Whole-table Brier | Log loss | Calibration gap (pp) |
| --- | ---: | ---: | ---: |
| Simulation | .479331 | .873180 | 4.311 |
| Live V2 | .479743 | .869858 | 3.628 |
| V3 with inherited rule | .478644 | .870874 | 2.530 |
| V3 with dedicated rule | .479402 | .871960 | 2.835 |
| V2 plus history correction | .480259 | .870262 | 3.475 |

Refit V3 minus inherited Brier +.000758 ± .001492. Refit V3 minus live −.000341 ± .005764. V2 plus history minus live +.000516 ± .002404. Approximate paired 95% margins are descriptive at interim looks. In the first 80 games refit V3 minus live was +.000097. Its sign changed with one more block. Mean network shares V3 88.41%, V2 74.66%. Keep the current estimator and seat limits. No tuning on these results.

Run `node scripts/choice-study.js report 100000 200`. Five scenarios lacked an eligible choice. In 195 comparisons the recommended action changed 12 times. The tested player won the same 54 games under both strategies. Zero observed outcome changes do not establish equivalence, so the report omits the normal margin when none occur. Continue the 512-scenario test. Separately the preexisting dynamic-ranking run at 25/500 paired games had 23 vs 19 wins, +16.0 ± 18.5 pp, inconclusive. No CPU changes.

### Dec 26 · Final V3 confirmation and release decision

All 64 blocks finished, 1,024 fresh simulated games at 100,000 trials for one recorded choice each (102.4 million trials total). Equal mix of bids and plays, 3–6 seats and two roster types. The 1,024 games used to fit the new weighting rule are separate. Ran `node scripts/score-forecasts.js confirm --checkpoint` and verified every metric against the original worker report and the archived coefficients. This supersedes the 96-game checkpoint.

| Forecast | Whole-table Brier | Log loss | Ten-bin ECE (pp) |
| --- | ---: | ---: | ---: |
| Simulation | .518412 | .955654 | 1.214 |
| Dynamic V2 | .514383 | .947366 | 1.803 |
| V3 with inherited rule | .515645 | .949630 | 1.194 |
| V3 with dedicated rule | .515867 | .949823 | 1.102 |
| V2 with extra history adjustment | .514563 | .947430 | 1.646 |

Primary paired comparison, dedicated V3 minus inherited V3 Brier +.000221 ± .000460. Versus live V2 +.001484 ± .001927. Extra history adjustment minus live +.000180 ± .000836. V2 minus simulation −.004029 ± .004287. Approximate paired 95% margins. Lower is better. Mean network weights 88.28% for refit V3 and 74.83% for live V2. V3's lower calibration gap is promising, but the fit did not improve Brier or log loss over either comparison. Keep live V2 in the existing Personal range and keep review consistent.

Additional checks with `node scripts/score-forecasts.js confirm --sensitivity`. Acting-seat binary Brier .117372 for live V2 and .117590 for refit V3, paired change +.000218 ± .000831. Calibration gap in pp for V2 vs V3 using 5 bins 1.496 vs .949, 10 bins 1.803 vs 1.102, 20 bins 2.101 vs 2.034. Resampled whole games with replacement 10,000 times within each of the 16 design cells using seed 29731051. The central 95% of paired ten-bin ECE differences spanned −1.037 to +.294 pp. Treat this as a sensitivity check. The apparent size of the calibration benefit depends on grouping.

### Dec 26 · Completed move selection studies

`node scripts/choice-study.js report` covered 512 scenarios, 11 skipped and 501 eligible. At 100,000 trials the blend changed 38 recommendations. Only one changed whether the tested seat won. Simulation won 121 vs dynamic V2 122, +.20 pp. The normal approximation is unreliable with one discordant pair. No recommendation or grading change.

The separate full-game dynamic-ranking research run (seed 78205121) finished 500 matched pairs. Dynamic V2 won 427 vs 415 for control, 82 discordant pairs, +2.40 ± 3.55 pp. This comparison used the search policy at the time of launch, before subsequent CPU changes. It cannot establish the strength of current CPU variants. No CPU changes or new benchmarks.

### Dec 26 · Decision-focused training with two cards left

We compared the Generation 6 card and its only legal alternative whenever two cards remained and both were legal. We used 32,000 four-player training games with the learned bidder, 1,257,882 decisions and no evaluation deals in the training bank. Both branches see identical hands and use Generation 6 continuations. The target is the change in the acting seat’s game-win indicator averaged over the actual future and up to 31 earlier games’ remaining score sequences, replaying tied finishes. Sharing later scores works here because the frozen continuation policies ignore earlier scores. These reused futures are **not** independent evaluation games.

The 38 inputs use the acting hand, publicly observed ranks, voids, score gaps, trick position and remaining needs. Each of 80 depth-six regression trees fits squared residuals on a seeded 20% sample with at least 150 examples per leaf, shrinkage n/(n+30) and step .16. The frozen rule switches only above +.01 estimated gain. During training, the first integer buffer check caught risk counts above 127. Widened the representation before fitting, with no clipping of those counts.

Only seat zero changes policy during evaluation. Both games use the same seed, subsequent deals, learned bidding and playoff procedure, with Generation 6 in every opposing seat. The unit for uncertainty is a paired game, never a decision. Gains are net changes in game-win probability. Approximate paired 95% half-widths use 1.96 × sqrt((fraction of differing results − gain²)/(pairs − 1)).

| Test | Pairs | Gen 6 wins | With trees | Gained / lost | Change in pp |
| --- | ---: | ---: | ---: | ---: | ---: |
| Four players | 32,000 | 7,928 | 7,978 | 98 / 48 | +.156 ± .074 |
| Independent four-player confirmation | 64,000 | 15,844 | 15,961 | 189 / 72 | +.183 ± .049 |
| Transfer across 2–10 | 40,000 | 8,661 | 8,672 | 64 / 53 | +.028 ± .053 |

The second four-seat test was run after seeing transfer results, without refitting or changing the threshold. Of 261 games that flipped, 189 favored the new rule. Under equal directional chances the two-sided exact paired test gives 2 × sum(C(261, k), k=0…72) / 2^261 ≈ 2.77 × 10⁻¹³. The effect is reproducible but small.

Transfer used 8,000 pairs at four seats and 4,000 at each other size. Net wins for 2 through 10 seats were −9, +6, +7, −3, +6, +6, −2, +2, −2. Small counts make individual seat estimates noisy. A four-player benefit cannot establish that replacing a simulation policy improves human suggestions, that it beats a search CPU, or that it transfers to heads-up play. Keep this specialist separate from general rollouts.

Reproduce with shards 0 through 3 of `node scripts/focus-data.js SHARD`, then `node scripts/train-focus.js`. Compare experiments/focus/trees.json with research/focus-trees.json. Run each shard of `node scripts/evaluate-focus.js SHARD` with and without `--confirm` and `node scripts/repeat-focus.js SHARD`. Replace SHARD with report to aggregate each test. Frozen weights and the guide’s seed 8218 example are covered by test/ensemble.test.js.

### Dec 26 · V2, V3 and simulation together, with separate calibration

Fitted 22 coefficients on 7,120 older games (fit, wide and confirm). Eleven public signals produce two linear scores. Simulation’s reference score is zero. Softmax converts all three scores into shared table weights, trained for 180 steps on penalized winner log loss. On 4,096 separate check games, fit inverse temperatures by minimizing winner log loss after raising probabilities to a power and renormalizing. Live exponent .96151, ensemble .99059. Froze both in research/stack.json before evaluating new games.

One seat-zero action per game, equally split bids and card plays, all-Medium and random Learned/Medium/Easy rosters. The baseline is dynamic V2 for 3–6 seats and simulation elsewhere. Lower is better throughout. ECE is the ten-bin calibration gap, in percentage points. Trials are per chosen action. Final one-card rounds are excluded because there are no later rounds to forecast.

| Seats and method at 384 trials | Games | Brier | Paired Brier change ± 95% margin | Log loss | ECE |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3–6 live | 8,192 | .530946 | — | .978292 | .794 |
| Live softened | 8,192 | .530579 | −.000367 ± .000234 | .977799 | .723 |
| Three-way | 8,192 | .531066 | +.000120 ± .000427 | .978897 | .629 |
| Three-way softened | 8,192 | .531000 | +.000054 ± .000456 | .978821 | .631 |
| 2 and 7–10 simulation | 2,000 | .601976 | — | 1.226262 | .639 |
| Simulation softened | 2,000 | .601734 | −.000242 ± .000458 | 1.225420 | .745 |
| Three-way | 2,000 | .597846 | −.004130 ± .002272 | 1.221554 | .886 |
| Three-way softened | 2,000 | .597862 | −.004114 ± .002289 | 1.221632 | .923 |

At 3–6 seats average weights were 16.19% simulation, 44.13% V2 and 39.68% V3. The softened ensemble helped all-Medium (−.000762) but hurt mixed (+.000870). It lowered acting-seat Brier by .000133 overall while slightly worsening whole-table Brier and log loss. The simpler live probability adjustment lowered whole-table Brier in each seat count, bidding, play and each stage, but results split between all-Medium (−.000831) and mixed (+.000096). These descriptive subgroups overlap and do not imply separate statistically significant gains. In the expansion sample the softened ensemble benefited heads-up most (−.015681), with worse Brier for 9 and 10 seats and in late rounds. No general release from this trial budget.

Reproduce from scripts/forecast-study.js with each group and workers 0–3. Run scripts/stack-study.js fit after generating fit, wide, confirm and check. Compare experiments/stack.json against research/stack.json. Run `node scripts/stack-study.js ensemble` and `node scripts/stack-study.js expansion` to print all comparisons. Independent deep group reserved for 1,024 new 3–6 seat games at 100,000 trials each. Run `node scripts/stack-study.js deep` after all snapshots exist. Compare frozen rules with live V2 before considering changes to game or review.

### Dec 26 · Separate game-win specialists for 3, 4 and 5 cards remaining

**Result.** The combined strategy improved win rates at all nine table sizes against the Generation 6 card policy in the initial and rotating-seat tests. It is the stronger research policy for this comparison. This does not establish that replacing the rollout policy improves advice, displayed odds or a search CPU. Live game and review settings stay unchanged. In particular the usual two-player rollout does not use Generation 6.

**Training.** 8,000 games per player count, 72,000 games total. At each eligible decision compare Generation 6 with a uniformly sampled different legal card. Use the two-card study’s shared game-win target with up to 32 continuations, retain ties and fit separate trees for every (seats, cards remaining) pair. There were 5,167,613 training comparisons. No table size shares weights. We generalized the live rival card count to cards left × (seats − 1) less cards already on the table. Training and play see only the acting hand and public observations. The 38 original inputs gain 6 context features and 8 per choice describing the hand kept, likely controls, target pressure and a possible void. The learning section gives a full example. Strength estimates use an independence approximation for unseen higher ranks, not an exact distribution.

Each model has 80 least-squares residual trees with depth up to 6, 40% row subsampling each step, minimum 65 per leaf, learning rate .16 and leaf shrinkage n/(n+30). At evaluation score every legal alternative against Generation 6 and switch only above +.01 estimated game-win gain. One fixed threshold for all 27 models. No two-card override in this study. Models and sample counts are archived with checksums in [specialists/results.json](research/specialists/results.json).

**Validation.** Each pair used the same shuffled deals, learned bids, lead randomness and playoff seed. Only the tested seat changed. Each game was played to completion. Primary comparison used seat zero, then fresh games rotating the tested seat. Both tested 32,000 pairs per table size. Separate tests used 16,000 pairs per size against mixed rivals (independent uniform choice of Generation 6, Medium or Easy card play per rival, keyed random draws per seat and trick) and against rivals all playing the specialist strategy. Neither study changes rival bidding.

| Players | Gen 6 → specialists, both primary runs | First Δ pp | Repeat Δ pp | Mixed Δ pp | Specialist rivals Δ pp |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2 | 49.981% → 62.070% | +11.928 ± 0.416 | +12.250 ± 0.423 | +5.087 ± 0.495 | +11.744 ± 0.595 |
| 3 | 33.420% → 37.325% | +4.059 ± 0.340 | +3.750 ± 0.337 | +2.906 ± 0.461 | +3.506 ± 0.487 |
| 4 | 25.198% → 26.795% | +1.753 ± 0.273 | +1.441 ± 0.270 | +1.825 ± 0.442 | +1.512 ± 0.399 |
| 5 | 20.253% → 21.314% | +1.078 ± 0.252 | +1.044 ± 0.252 | +0.844 ± 0.408 | +0.694 ± 0.366 |
| 6 | 16.680% → 17.483% | +0.816 ± 0.224 | +0.791 ± 0.223 | +0.388 ± 0.358 | +0.656 ± 0.333 |
| 7 | 14.442% → 14.927% | +0.378 ± 0.201 | +0.591 ± 0.199 | +0.688 ± 0.315 | +0.775 ± 0.292 |
| 8 | 12.627% → 13.330% | +0.681 ± 0.193 | +0.725 ± 0.192 | +0.775 ± 0.283 | +0.625 ± 0.274 |
| 9 | 11.208% → 11.733% | +0.500 ± 0.181 | +0.550 ± 0.182 | +0.581 ± 0.263 | +0.438 ± 0.255 |
| 10 | 10.239% → 10.848% | +0.581 ± 0.175 | +0.637 ± 0.189 | +0.675 ± 0.260 | +0.688 ± 0.251 |
| Equal weight | 21.561% → 23.981% | +2.419 ± 0.088 | +2.420 ± 0.089 | +1.530 ± 0.125 | +2.293 ± 0.127 |

Changes are absolute percentage points with approximate paired 95% half-widths. The pooled estimate weights table sizes equally, so the large two-player gain has substantial influence. Significance checks use the exact two-sided binomial test on the direction of changed results with a Bonferroni cutoff .05/9 for each study. All nine cleared this in each primary run and against specialist rivals. Eight cleared it against mixed rivals, with six seats the exception. These are simulated opponents. No human or search CPU claim follows.

**Individual specialist tests.** Same 108,000 fresh pairs per depth (12,000 per size). The three-card override alone gained 910 wins (+.843 ± .079 pp), four gained 1,060 (+.981 ± .097), five gained 930 (+.861 ± .101). These tests share the same baseline games, so their gains cannot be added. Only 14 of 27 individual cells passed .05/27. Combining the specialists is the primary result. The studies do not isolate which specific feature caused the gain.

**Replay check.** Seed 6712, four seats, seven-card round. Switching only A♣ to J♠ at four cards kept the actor’s round score at 2 while changing rivals’ points from 13/10/12 to 2/1/12. The eventual winner flipped. This is a selected illustration. A separate test checks action sequences and finalists against the application’s Game engine across all nine counts.

**Reproduction.** Use Node 22. For N from 2 to 10 run `node scripts/multi-data.js N`, then `node scripts/train-focus.js N K` for K from 3 to 5. Compare experiments/multi-N/K.json with research/specialists/N-K.json. For each of combined, repeat, mixed, mirror and isolated run `node scripts/multi-eval.js STUDY SHARD` for shards 0–3, then `node scripts/multi-eval.js STUDY report`. Use a fresh experiments directory when changing the method. The report checks model digests, table size and batch completeness. Run `node scripts/specialist-results.js` to rebuild the archive.

### Dec 26 · Completed independent 100,000-trial confirmation

All 1,024 snapshots from game IDs 6300000–6301023 completed, 256 per table size from 3 through 6. Each is one played choice per game, 512 bids and 512 plays. The 102.4 million trials share 1,024 observed winners. Models and calibration exponents were frozen before testing. Forecasts used the existing rollout policy throughout. The new strategic specialists did not participate.

| Forecast | Brier | Change vs live ± paired 95% margin | Log loss | Ten-bin calibration gap (pp) |
| --- | ---: | ---: | ---: | ---: |
| Live simulation + dynamic V2 | .509167 | — | .952075 | 1.453 |
| Softened live | .510016 | +.000849 ± .000651 | .953017 | 1.477 |
| Simulation + V2 + V3 | .509981 | +.000814 ± .001041 | .952683 | 1.444 |
| Softened three-way | .510200 | +.001033 ± .001121 | .952945 | 1.471 |

**Decision.** Keep live odds and review unchanged. The three-way weights averaged 16.26%, 44.27%, 39.47% respectively. Its small calibration gap advantage did not carry through to Brier, log loss or acting-seat Brier. Both three-way paired Brier intervals include zero. The frozen live adjustment made Brier worse on this sample. The same games at their first 384 trials also favored the live rule (.509916 vs .510732 softened). The sign change from the earlier 8,192-game study cannot be explained solely by simulation count. This comparison uses the first 384 trials of the longer search and its warmup.

Recompute with `node scripts/stack-study.js deep` and `node scripts/stack-study.js deep-preview`. [Archived results](research/stack-confirmation.json) include table size, bid, play, stage and lineup comparisons. A second set of workers processed the same fixed IDs in reverse order to fill missing snapshots. The loader requires every unique expected ID and the exact trial budget.

### Dec 26 · Six, seven and eight remaining cards

**Candidate.** Trained 18 additional specialists from 56,000 games and 2,837,928 comparisons. At six cards there are 7 table sizes (2–8 players, 1,128,711 comparisons), at seven there are 6 (2–7 players, 933,334 comparisons) and at eight there are 5 (2–6 players, 775,883 comparisons). The 52-card deck rules out all other combinations. The original 27 artifacts remain frozen. All 45 models stay in research. No data from the recommendation study went into training.

Each longer model uses the same 60 inputs and training procedure as the short models. Surplus features at indices 49 and 57 use an offset of 256 instead of 160 to represent deficits of up to eight tricks. Example with eight cards, needing all eight, a losing card and zero estimated retained strength, gives 256 + 32 × (0 + 0 − 8) = 0. Every comparison keeps the same deal and up to 32 later score sequences, finishing both branches with Generation 6. The target measures game wins. We scored the best challenger above a one percentage point switch threshold.

**Direct play.** Compare 3–8 versus 3–5 overrides on the same deals. Only the rotating tested player changes. All players bid with the learned network. Rivals play Generation 6 except in the varied study, which assigns Medium, Easy or Generation 6 per rival. Each pair includes playoffs. Equal pairs per table size, so heads-up has an outsized effect on the pooled change. The ± figures below are paired approximate 95% margins in percentage points.

| Players | Initial 16,000 pairs per size | Confirmation 64,000 per size | Varied 24,000 per size |
| --- | ---: | ---: | ---: |
| 2 | +6.013 ± 0.586 | +6.403 ± 0.292 | +2.525 ± 0.430 |
| 3 | +2.106 ± 0.566 | +1.716 ± 0.282 | +1.058 ± 0.474 |
| 4 | +0.950 ± 0.493 | +0.975 ± 0.247 | +0.533 ± 0.437 |
| 5 | +0.356 ± 0.430 | +0.105 ± 0.214 | +0.046 ± 0.380 |
| 6 | -0.019 ± 0.341 | +0.216 ± 0.166 | +0.071 ± 0.291 |
| 7 | +0.406 ± 0.263 | +0.163 ± 0.129 | +0.008 ± 0.228 |
| 8 | +0.131 ± 0.174 | +0.133 ± 0.088 | +0.125 ± 0.151 |
| All | +1.421 ± 0.164 | +1.387 ± 0.082 | +0.624 ± 0.136 |

The extension gained 1,591 wins in 112,000 initial pairs, 6,214 in 448,000 confirmation pairs and 1,048 in 168,000 varied pairs. The exact two-sided paired test with .05/7 per comparison cleared for 2, 3, 4 and 8 players in confirmation, and 2 and 3 with varied opponents. For four players confirmation rose from 17,246 to 17,870 wins. This is direct policy evidence. The program that estimates outcomes for a human move has a different job.

With only one additional depth activated at a time, on 8,000 fresh matched pairs per eligible size, six gained 310 wins in 56,000 (+.554 ± .158 pp), seven gained 242 in 48,000 (+.504 ± .180 pp), and eight gained 147 in 40,000 (+.368 ± .217 pp). The studies share baseline games within each size. Only 3 of 18 individual cells cleared .05/18. [Results and model hashes](research/specialists/extended.json).

**Reproduce.** For N from 2 through 8 use `node scripts/multi-data.js N --extended`, then `node scripts/train-focus.js N K` for K from 6 through 8 with N × K ≤ 52. Compare experiments/multi-N/K.json with research/specialists/N-K.json. For each of extended, confirmation, varied and depth run `node scripts/multi-eval.js STUDY SHARD` with shards 0–3. Run `node scripts/specialist-results.js --extended` to verify the batches and rebuild the report.

### Dec 26 · Testing specialist continuations for recommendations

An offline policy callback replaces just the usual Generation 6 fallback inside the current simulated round. Every decision sees only its acting hand, public cards and scores at the start of this round. Future points, dead cards, rivals’ hands and their true policies stay hidden. We preserve role sampling, public behavior adjustments, the information tree, solved endings and common future score samples. Later rounds stay on the shared neutral policy. Giving the specialist pre-sampled future points would leak the future. No production settings or user controls select a research model.

**Forecast check.** 4,800 fresh games at 384 trials for the actual chosen action, evenly split calls vs first plays and all-Medium vs mixed tables. Equal representation for 3–6 players and 4–8 cards. The same 384 warmups for eligible card searches, full V2 display blend, one observed winner per game and paired errors. Lower is better. [Results](research/continuation-check.json). Run `node scripts/continuation-check.js SHARD` on shards 0–3 then replace SHARD with report.

| Metric | Live | 3–5 | 3–8 | 3–8 minus live, paired 95% margin |
| --- | ---: | ---: | ---: | ---: |
| Table Brier | 0.519571 | 0.519569 | 0.519555 | -0.000016 ± 0.000251 |
| Actor Brier | 0.112460 | 0.112466 | 0.112474 | +0.000014 ± 0.000106 |
| Exact-call Brier | 0.198681 | 0.198482 | 0.198462 | -0.000219 ± 0.000566 |
| Winner log loss | 0.976032 | 0.976053 | 0.975929 | -0.000103 ± 0.000551 |
| Round points MSE | 20.616171 | 20.589891 | 20.593034 | -0.023137 ± 0.056805 |

**Recommendation benchmark.** 160 fresh Personal positions (40 bids, 120 first card plays with multiple legal options, 3–6 seats, 4–8 cards, 777 total choices). Generated by Medium play, retrying forced first plays. Live and candidate searches had matching seeds, initial deals and later score samples. Each legal choice received 100,000 scored trials, plus 1,024 warmups for eligible information trees. When the round starts below six cards the two candidates are identical and share results. Rank by simulated game win, then points and exact-call probability as in live analysis. The V2 display blend does not rank moves.

For evaluation only, restore the actual hidden cards. Every legal choice gets 2,048 paired finishes under Medium play for the rest of the round with fresh matched later scores and playoff seeds. Count any tie for highest replay win frequency as a top choice. This measures hindsight agreement under that continuation strategy, not a mathematical optimum. Positions, not replays, are independent units. 57 positions had identical win frequencies for every legal action and 78 had a unique top choice.

| Strategy | Top overall | Bids | Card plays | Changed vs live | Better / worse / tied | Mean win Δ pp ± approximate 95% margin |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Live | 114/160 | 26/40 | 88/120 | — | — | — |
| 3–5 | 117/160 | 27/40 | 90/120 | 15 | 3 / 1 / 11 | +.232 ± .380 |
| 3–8 | 117/160 | 27/40 | 90/120 | 16 | 3 / 1 / 12 | +.232 ± .380 |

Only three top-choice matches changed, all in favor of the candidate (two-sided exact paired p = .25). Only one recommendation differed between the two specialist ranges. It tied in replay. Among the four changes with different replay win rates, the two-sided exact paired test gives p = .625. One bid supplies 501 of the net 761 additional replay wins. More simulations on these deals cannot fix the small number of informative positions. [Results including each action and replay](research/rollout-report.json). Run `node scripts/rollout-study.js SHARD` for shards 0–7 and then `node scripts/rollout-report.js`.

**Decision.** No release. The new strategy is a better direct player on the measured aggregate, but neither improved advice nor improved prediction error is established. Existing live and review behavior remains on Generation 6 and dynamic V2. No production model selector. The research scripts supply the candidate for offline comparisons only.

### Dec 27 · Three-way continuation study launched

[Evaluation plan and release criteria](scripts/trio-protocol.md). No production selection setting or release. The previous study changed only the Generation 6 fallback. This study compares production with two distinct policies on the same Personal draws. One uses specialists for every eligible simulated seat in the current round and the other only for the decision maker. In the latter, rival play still uses the existing public-history model. Solvers and trained information-tree choices retain priority, so only fallback decisions with 3–8 cards change. Later rounds keep shared neutral scores.

Screen 10,000 independent positions from Medium games (IDs starting at 43100000). Trial budget 2,000 per action and 1,024 warmups for active trees. Each position has 2,048 held-out Medium finishes per choice with shared later score draws and playoffs. If any top actions differ, the same position gets an independent 100,000-trial rerank for every action. The rerank reuses the original evaluation outcomes. It measures sensitivity to search noise in a selected subset, not independent replication on new positions. Calibration uses 50,000 separate game IDs starting at 47100000, scored at 384 trials on the actual action. Compare full displayed V2 forecasts, acting seat and whole table, log loss, ten-bin calibration, exact-call Brier and round points MSE. The unit for paired uncertainty is a position or a calibration game. No release from interim or subgroup results.

Run with Node 22 from the project root using `node scripts/trio-manage.js resume`. Check with `node scripts/trio-manage.js status`. The default data folder is experiments/trio-v1, or set TRIO_DATA to a dedicated path. Reuse only the same code and weights for a given data folder. Data writes use flushed temporary files followed by atomic rename. Completed positions and games are skipped. Confirmations save raw weighted scores every 2,000 trials and rebuild their fixed-seed tree warmup before continuing. A separate-process test exits midway, reloads from disk and compares all action estimates and picks with an uninterrupted search. The final report requires all positions and writes results.json. The automated gate can qualify a model for further runtime review only. It cannot deploy a change.

### Dec 27 · Completed calibration gate for all three policies

**No release.** All 50,000 fresh games completed. Each supplied one seat-zero action at 384 trials. Half were bids, half first plays. Half used all Medium, half independently sampled Learned, Medium and Easy. These are simulated players, not human sessions. [Frozen calibration results](research/trio-calibration.json) include stage, seat-count and opponent breakdowns. The actor-only strategy overestimated exact calls on both all-Medium (52.65% vs 46.60% observed) and mixed tables (54.83% vs 50.79%).

| Metric | Live | All seats | Actor only |
| --- | ---: | ---: | ---: |
| Mean exact forecast (48.692% observed) | 50.963% | 51.523% | 53.742% |
| Mean actor win forecast (24.072% observed) | 24.432% | 24.395% | 24.898% |
| Exact Brier | .199934 | .204611 | .205384 |
| Actor win Brier | .115501 | .115650 | .115674 |
| Whole-table Brier | .517864 | .518150 | .518099 |
| Winner log loss | .969883 | .970581 | .970316 |
| Ten-bin table calibration gap (pp) | .372 | .315 | .395 |

For whole-table Brier, positive changes favor live. Paired 97.5% intervals were +.000039 to +.000532 for all seats and +.000043 to +.000427 for actor only. Actor-only exact Brier rose by .005451 (interval +.004832 to +.006069). A lower binned table gap for all seats did not translate into improved Brier or log loss. This fails the preregistered calibration condition independently of the separate recommendation results. The 384-trial calibration check does not estimate prediction errors at 100,000 trials.

### Dec 27 · Full 10,000-position screen and connected-rank audit

[Screen and sensitivity report](research/trio-screen.json). At 2,000 trials per choice and 2,048 matched evaluation finishes, live moves achieved 25.1887% average replay win share. Everyone achieved 24.9166% (−.2722 pp, paired 97.5% interval −.3956 to −.1487) and actor-only 25.0150% (−.1737 pp, interval −.2812 to −.0662). Best-or-tied replay action rates were 67.89%, 66.74% and 67.03%, respectively. This benchmark scores one real hidden deal per position and Medium follow-up. Both candidates missed the screen and calibration criteria independently.

**Post hoc audit.** The original screen compares card IDs. All studied card positions are first plays, so all owned cards in the chosen suit are legal and there are no completed tricks. Map each recommendation to the lowest card of its uninterrupted same-suit run. The rules preserve every matchup under a rank swap within that run. Opponents may infer a signal and rank-sensitive controllers can still behave differently. For later positions, ranks from completed tricks or certainly dead cards can be skipped, never automatically bridge unseen ranks or ranks in the active trick. Equal replay totals alone are not evidence of interchangeability.

Of 7,500 card positions, 3,865 had at least two different IDs. In 584 (15.11% of 3,865) all picks were within a single run. Of the remaining 3,281, 169 included a connected pair plus a third distinct choice. Across 2,500 bids there were 506 differences. Thus 3,787 of the original 4,371 flagged positions involved different bids or different groups. The preregistered confirmation queue is preserved. Its report now includes this separate audit. Production and grades are unchanged.

| Pair | Different card IDs | Same run | Different runs | Same run with unequal replay wins |
| --- | ---: | ---: | ---: | ---: |
| Live vs everyone | 3,153 | 454 | 2,699 | 13 |
| Live vs actor only | 2,489 | 442 | 2,047 | 16 |
| Everyone vs actor only | 2,753 | 450 | 2,303 | 11 |

The sensitivity check assigns a zero paired win difference whenever the two picks share a run. Adjusted changes were −.2722 pp and −.1738 pp vs live. This does not rerank or combine simulations. In the earlier 160-position test, six of the 15 live vs extended card differences were connected and all six already had equal replay win counts. Screen position 9579 reproduces the exact 6♥ vs 7♥ example (241 wins each out of 2,048). Run `node scripts/trio-report.js --screen` with the completed screen data.

### Dec 27 · Five new research questions, six isolated runs

**Status.** Offline screens only. The three-policy 100,000-trial confirmation retains its frozen queue, workers and results in trio-v1. The new studies use synthetic games with independent seed ranges and local files in observed-v1. No candidate replaces a live model here. A direct-play win over Generation 6 does not establish a win over Hard's search or a better forecast of a human reply. The specialists are boosted trees that compare alternatives with Generation 6. We have coverage at 3–8 cards wherever the deck allows it.

**Design.** Except for the paired Hard study, allocate equal numbers to each seat count from 2 through 10. Rotate through counts within each run. Simulated rosters draw independently from learned, Medium, Easy, Cautious, Bold and Random. Actual strategies generate labels only. Predictions use the observer’s own cards, public state, observed tendencies and population priors. Unobserved behavior remains uncertain. In particular the six simulated controllers do not define the true distribution of human play.

| Study | Training | Fresh evaluation | Main comparison |
| --- | ---: | ---: | --- |
| groups | — | 9,000 decisions | Runtime and paired replay wins on nonforced choices |
| bids | 450,000 deals | 90,000 deals | Exact hit difference vs current learned call, plus points |
| hidden | 90,000 games | 18,000 games | Per-game mean multiclass Brier for each unseen card’s location |
| behavior | 90,000 games | 18,000 games | Next-card log loss with vs without four public tendencies |
| strategy | — | 1,200 pairs | Actual match wins vs full-budget focused Hard |
| value | 90,000 games | 18,000 games | Whole-table Brier vs V2 alone at a round boundary |

1. **Connected cards.** Sample a reachable personal position with 2–9 starting cards, including partially played tricks. Compare all legal cards to one lowest representative per connected run, bridging only completed ranks. Each card gets its own search with identical seeds and 384 shared future scores, plus 128 warmups if eligible. Alternate execution order. This isolates the choice count. The live search shares more work across cards, so measure that path separately before projecting browser latency. Score changed picks on the actual deal using 512 matched Medium finishes. Identical picks get zero difference. Record within-group forecast variation and changes across groups. Timing excludes generation of common future scores and replay. Forced positions contribute only to the forced rate.
2. **Bids.** Recompute the opening leader and round play for every bid within three of the Medium estimate on the same deal. Fit binary exact-call probabilities with the existing 35 inputs. Compare the highest predicted hit rate against the points-oriented live bidder. A gain in hits alone cannot justify replacing the points objective or recommending a bid for overall game wins.
3. **Hidden cards.** Condition on legal hand sizes and observed voids. Score each deal with existing bid and play evidence and learn an additive correction in log space from 14 features. Training distinguishes the recorded allocation among 15 uniform legal draws. Evaluation never inserts the answer. Use 256 identical draws for both methods, sum probability by owner or dead pile, average within a game first. Clip probabilities at 1e-12 only when taking log loss. A positive result requires confirmation at more draws and downstream testing inside move search.
4. **Separate prediction from choice.** Predict the next rival card from 13 public context and card features, then add four observed tendencies. The observer can exclude cards in hand, visible plays and proven voids. The actual legal set stays hidden. Separately replay 300 full game pairs per size for 3–6 players. Rotate the tested seat, share deal and decision seeds, include playoffs and keep Hard bidding on both sides. One arm uses the 3–8 specialists for nonforced eligible plays. Both otherwise use focused Hard at the normal trial targets without a wall-clock cutoff. This measures the algorithm under fixed budgets. Runtime under server deadlines and against other opponent populations needs independent validation.
5. **Scoreboards.** Add nine sorted, bounded score gaps to V2’s 12 seat features. Use one random nonterminal round boundary per game, observed profiles from round start and actual final winners. Learn adjustments to V2 log probabilities across all seats. Test the bare network first. The live dynamic simulation blend is a separate benchmark.

**Training.** One pass with 24 tanh units, softmax cross entropy and online gradient descent. Learning rate 0.012 × (1 − 0.9 × training fraction). The bidder and value studies compare shared weights, shared hidden weights with seat-count-specific final weights, and independent networks per count. Hidden inference uses separate final weights. Behavior uses two shared models. Fixed weights during evaluation. Reports show paired differences (candidate minus baseline) with descriptive normal 95% margins from independent observations. Negative Brier or log-loss deltas favor a candidate. Comparisons across multiple models and counts are exploratory. For promotion require an independent, multiplicity-adjusted confirmation against the deployed objective, agreement on relevant secondary metrics and acceptable latency. Do not tune against the confirmation games.

**Resume and inspect.** Use Node 22. Run `bash scripts/observed-start.sh groups bids hidden` then `bash scripts/observed-start.sh strategy behavior value` in a second terminal. Repeating the commands skips active and completed tasks. The local launchers use a frozen source copy. Each worker flushes a temporary file then renames it over the checkpoint with weights, metric totals, squared sums, seed plan and next index. Checkpoints every 20 positions for groups, 500 deals for bids, 100 games for hidden, behavior and value, and one complete pair for strategy. An interrupted batch replays from its first deterministic seed. Wall time varies. Run `node scripts/observed-status.js --seats` for counts and finished comparisons, and `node --test test/observed.test.js` to verify recovery and the teaching examples.

### Dec 27 · Rival card prediction, 18,000 independent tests

[Final by-count results](research/observed-v1/behavior-report.json). Predict the exact next card among cards the observer cannot exclude. Average Brier was .936545 for context only and .937340 with four personal tendencies. The paired change was +.000796 ± .000266 and log loss changed by +.004574 ± .001751. Both favor context only. Individual log-loss changes were positive at 2–5 players and inconsistent above five. These are separate trained fits with different input widths and initialization. The comparison does not establish that a particular tendency hurts predictions. The controller mix also includes settings that alter bids while leaving card play identical. No live change. A follow-up should match initialization, separate forced plays in evaluation and predict decisions such as whether to take a trick when possible. Do not reveal the actual legal list to the predictor.

### Dec 27 · Specializing by player count

[Bid results](research/observed-v1/bids-report.json) from 90,000 new deals and [winner results](research/observed-v1/value-report.json) from 18,000 other games. Nine equally represented table sizes. The forecast baseline is the raw V2 component even at table sizes where the UI normally uses simulation alone.

| Architecture | Exact bids | Points per deal | Winner Brier | Log loss change vs V2 |
| --- | ---: | ---: | ---: | ---: |
| Current bidder / V2 component | 70.141% | 8.6743 | .442738 | — |
| Shared | 69.983% | 8.5999 | .437263 | −.016077 ± .002145 |
| Shared with separate heads | 70.284% | 8.6600 | .438039 | −.014191 ± .002167 |
| Independent per count | 69.301% | 8.5575 | .438380 | −.013312 ± .002004 |

**Bids.** Keep the live bidder. Separate heads improved hits by +.143 ± .153 percentage points and changed points by −.0144 ± .0150 per round. Both intervals include zero. Completely separate bidders lost .840 ± .178 percentage points in hit rate. Each independent bidder saw only 50,000 deals. This tests fixed data volume, not unlimited training per count.

**Winner prediction.** All three improved on V2 alone. The [shared adjustment](research/observed-v1/value-shared.json) had the best observed mean, −.005475 ± .001036 Brier (1.24% relative). Its point estimate improved at all nine counts. The per-count intervals include zero at 6, 7 and 8 players. This test changes both training and inputs, so it cannot attribute gains to the sorted gaps alone. It does not establish superiority between the three candidates.

**Follow-up.** Freeze only the shared adjustment. Run `bash scripts/observed-start.sh blend` on IDs 65100000–65104799, evenly split 3–6 seats, 4–8 cards, bid or first play and all-Medium or mixed learned/Medium/Easy opponents. One actual action per game. Compare the deployed dynamic V2 blend and the same formula recomputed with the corrected network on identical weighted round endings and future-score simulations. Use 384 trials and up to 384 warmups per action. Checkpoint every ten games. First require a negative upper paired 95% bound on table Brier and no material loss or acting-seat regression. A successful screen still needs independent 100,000-trial validation. No live switch.

**Conditional confirmation.** Before reading any paired blend metrics, freeze the gate at a negative upper 95% bound on Brier change and nonpositive point estimates for both winner log loss and acting-seat Brier changes. The local launcher includes `bash scripts/observed-start.sh blend deep`. The deep worker waits for all 4,800 screens and skips if the gate fails. Otherwise it evaluates fresh IDs 67100000–67101599 (1,600 games, 20 per combination), each with 100,000 shared trials on a single action, up to 1,024 warmups and one checkpoint per game. Only these aggregate comparisons advance automatically. Nothing deploys. Inspect by table size, phase and opponent mix before considering a release.

### Dec 28 · Release review of the observed-v1 studies

**Keep dynamic V2.** The [completed live-blend screen](research/observed-v1/blend-report.json) failed all three criteria on 4,800 independent simulated games at 384 trials per recorded action. Differences are candidate minus live. Lower errors are better. The intervals below are paired approximate 95% intervals.

| Error | Change | Interval |
| --- | ---: | ---: |
| Whole-table Brier | +.003255 | +.001905 to +.004604 |
| Winner log loss | +.007273 | +.004711 to +.009836 |
| Acting player Brier | +.000965 | +.000383 to +.001547 |

Table Brier rose from .522445 to .525700. The mean difference favored live on both bids (+.003208) and plays (+.003301), on all-Medium (+.002120) and mixed (+.004389) lineups, and at every tested table size (3–6). The conditional 1,600-game follow-up at 100,000 trials was skipped. There is no high-budget result for this adjustment.

**Why the earlier improvement did not settle this.** The earlier screen used a known round-end scoreboard, 2–10 players and a broader population of controllers. The new test starts at a decision and averages over uncertain round endings. The same simulation outcomes feed both arms. Changing the value probabilities also changes the existing formula’s weight through its disagreement input. Better standalone predictions can duplicate simulation’s strengths or share its errors. This test cannot separate these effects. A future study should compare standalone and blended predictions on the same positions, measure whether the adjustment corrects simulation errors and fit any new weights on separate games.

**Connected plays.** [Final results](research/observed-v1/groups-report.json). Of 9,000 positions, 2,687 were forced. In 6,313 choices grouping reduced searches from 18,545 to 16,926. Timed work fell from 114.95 to 104.44 ms per choice (9.15%). Of 452 changes, 437 stayed within the same run and 15 crossed groups. The paired replay win change was about −.00009 percentage points, with a 95% margin of .00058 points. This isolated benchmark runs one search per card. The browser shares work between cards. Verify actual device latency, quality and review grades on that path before shipping.

**Hidden cards.** [Final results](research/observed-v1/hidden-report.json). At 256 legal allocations on 18,000 games, mean ownership Brier rose from .538236 to .540364 (+.002128 ± .000165) and log loss rose by .009474 ± .000493. At two seats alone, Brier fell from .268334 to .265139 (−.003195 ± .000616) and log loss fell by .004242 ± .000760. This subgroup is exploratory. Replicate on fresh heads-up games with more allocations and test downstream exact-call and move quality before considering a release.

**Two active comparisons at this checkpoint.** [Hard interim](research/observed-v1/strategy-interim.json), 533 of 1,200 paired games. Hard won 399, the specialist version 343. In 88 pairs the tested player's win status differed, 72 favoring Hard and 16 favoring specialists. The specialist version spent about 26% less time deciding but trailed by 10.51 percentage points. This is a snapshot with synthetic rivals and no server deadline. Independently, trio-v1 had saved 1,128 of 4,371 disagreement confirmations at 100,000 trials. Its calibration and full-screen criteria already failed. Both runs remain resumable.

**Human patterns to test.** Model separate tendencies by situation. A player could trump early when behind target and save spades at target. Compare what happens on the next comparable opportunity against a context-only forecast, using earlier observations only. Public information usually cannot establish whether a different play was legal. Average over plausible hands when estimating whether the player had a choice. Shrink sparse estimates toward the table average and test whether giving recent actions more weight helps. The completed next-card experiment used simulated controllers. It cannot establish whether human patterns persist. No human data or new behavioral rules were used here.

### Dec 28 · Correcting simulations and learning situational habits

**Launch.** Five offline studies plus a transfer check, in experiments/patterns-v1. The original trio-v1 confirmation and observed-v1 Hard match continue separately. No new weights drive live play, review or odds. All games use synthetic opponents. For the neural studies each count from 2–10 receives equal representation. Independent networks have one ninth as many examples each as the shared network. A shared hidden layer plus one output layer per count offers a middle ground. Direct play already uses 45 research specialists indexed by seats and remaining cards. These are boosted trees and do not supply the live odds.

| Study | Seed IDs start | Training | Held-out sample | Primary comparison |
| --- | ---: | ---: | ---: | --- |
| residual | 71100000 | 36,072 games | 9,072 games | Winner Brier, corrected live vs live |
| context | 73100000 | 72,000 games | 18,000 games | Overtake Brier, shared history vs identical context without history |
| transfer | 81100000 | Frozen context models | 9,000 games | Same contrast on independently generated tendencies |
| headsUp | 75100000 | Frozen deal model | 6,000 games | Card ownership Brier and actual exact-call prediction error |
| guided | 77100000 | Frozen specialists | 2,400 choices | Replay win difference across connected groups |
| browser | 79100000 | None | 600 pairs | Time to final forecast, changes in recommendations and replay quality |

**Residual study.** Take one played action per game, split equally between bids and plays. Sample a round of two or more cards and a play before the last trick. Include later decisions. Rotate all-Medium, mixed and broader synthetic controller pools. The label is the eventual winner after playoffs. The simulated hands never see controller IDs or the future. Score 96 trials in training and 384 at test, with matching warmups when applicable. One arm starts from simulated wins. Three start from currently displayed odds, testing shared, count-specific heads and independent architectures. All see the same 16 signals including simulated and displayed probabilities, effective sample fraction, exact bids and public scores. For reference p, add a learned correction to log(max(p, 1e−6)) per seat and normalize with softmax. The network starts with zero output weights. The training signal for seat j is 1 if j won (0 otherwise) minus its current prediction. A 24-unit tanh layer uses online cross entropy with rate .003 falling toward .0003. Report Brier, log loss and acting-seat Brier changes by count, phase and population. The raw-offset arm also sees displayed probabilities. This tests where to apply the correction.

**Context.** Predict whether a reply beats the current high card, even if a later play could beat it again. Use the previous seat as observer, so two-player positions are covered even when seat zero is always last to play. An initial pilot exhausted such a round and was corrected before the first checkpoint. Keep only that observer’s hand and public information from the historical prefix. Never give the model the rival hand, legal list or controller. A uniform constrained sampler gives 48 plausible current layouts and 12 per earlier reply. Estimate P(forced to take), P(choice) and P(forced to duck). For an observed overtake assign optional weight 0.5 × P(choice) divided by P(forced to take) + 0.5 × P(choice). For a duck substitute P(forced to duck). This is a neutral approximation, not knowledge of intent. Use signed optional weights for the last 12 replies and downweight older evidence by .85 per step. Match below, at or above bid. Shrink by adding four to the total weight or two for matching status. The 17-input shared baseline sees zeros for the last five history signals. Compare shared, output-head and independent networks with the same initial weights, 24 tanh units and a .006 to .0006 rate. Actual options label forced/optional reporting strata only.

**Transfer.** Freeze all context networks. Each synthetic player receives three independent random rates for taking the lead when below, at and above their bid. They bid using Medium, lead randomly and choose a random legal reply meeting their sampled intent when possible. Evaluate without retraining. The predictor sees none of the rates. A gain here would demonstrate transfer to another artificial population, with human validation still outstanding.

**Heads-up.** [Frozen weights](research/patterns-v1/deal-heads.json) from the previous experiment on two-player positions. Test ownership using 1,024 matched allocations and follow the actual action to the end of the round. Feed the same learned likelihood adjustment into paired 384-trial searches to score the probability of making the call. A better location estimate alone cannot justify release.

**Guided.** Sample 3–6 players, 3–8 cards left and at least three legal actions. Match focused Hard’s trial targets, warming and random stream. Reserve the specialist suggestion for the first elimination only. Hard retains the final decision. When picks change, use 1,024 matched Medium finishes on the actual held-out deal with common future scores. Keep raw differences and tie equivalent plays. This is a decision screen, not a full match comparison.

**Browser.** Run two fresh copies of the analysis worker in a dedicated headless Chrome profile on loopback. Preserve joint deal sampling and the live display formula. One copy keeps only the lowest card of each interchangeable run. Alternate order every ten pairs. Use 540 pairs at 2,048 trials and 60 at 100,000. Report first result and total time, connected vs unchanged positions and 1,024 matched replay finishes when groups change. Timings include worker start under concurrent local load. Test interactive grades and mobile latency separately.

**Decision rule.** Use game-level paired differences and descriptive 95% margins. Negative Brier and log-loss changes favor the challenger. Positive win changes favor guided search. Prioritize the shared correction and shared context model. Other architectures and subgroups are exploratory. Require independent confirmation on the relevant deployment population and budget, no meaningful secondary regressions and acceptable runtime before release. Do not promote from a partial run.

**Recovery.** Node 22, from the project root run `bash scripts/pattern-start.sh` and `node scripts/pattern-run.js status`. Set CHROME to the local executable if outside macOS. The Mac launchers use a separate source snapshot. Atomic saves include weights, progress and sums of paired metrics every 20 residual games, 100 context or transfer games, 10 heads-up games, five guided decisions or one browser pair. In-flight batches repeat deterministically except elapsed time. Test with `node --test test/patterns.test.js`.

### Dec 28 · Context-aware overtake prediction

[Held-out results](research/patterns-v1/context-report.json) and [shared weights](research/patterns-v1/context-shared.json). On 18,000 fresh replies, the shared model using prior replies reduced binary Brier from .131593 to .131240 (−.000352 ± .000130, about 0.27% relative) and log loss by .000913 ± .000340. Count-specific output layers scored .132458 and wholly independent networks .141762. All networks used identical initial hidden weights and the same training stream. These are predictions of taking the lead now, not exact card selection or the eventual trick winner. Do not compare the absolute error to the previous multiclass card test.

| Held-out slice | Replies | Brier change vs context without history ± 95% |
| --- | ---: | ---: |
| Could choose either direction | 3,762 | −.000993 ± .000427 |
| Could only take or only stay below | 14,238 | −.000183 ± .000120 |
| Four or more earlier replies | 15,885 | −.000400 ± .000145 |
| Fewer than four earlier replies | 2,115 | +.000004 ± .000234 |

These slices overlap and are exploratory. In the optional subset the model with separate output heads had a lower sample Brier (.265812) than the shared history model (.266552). The forecaster cannot sort real decisions by true options without seeing a rival’s cards. A valid deployment study must use only estimated opportunities. Preserve the existing policy until downstream probability and decision tests succeed.

**Independent synthetic transfer.** The [9,000-game transfer check](research/patterns-v1/transfer-report.json) used the frozen models. Shared history reduced Brier from .140912 to .140261 (−.000652 ± .000216) and log loss by .001674 ± .000544. On 1,829 replies where either direction was possible the Brier change was −.001680 ± .000730. Independent models were much better on optional replies (−.029307 vs baseline) but much worse on forced replies (+.011019), worsening the overall result (+.002824). Test conditioning on estimated option probability on fresh games before using this observation. These results support measuring repeated situational behavior on synthetic tables. They do not show a gain in game wins, real human forecasts or live advice.

### Dec 28 · Final residual, heads-up and specialist screens

[Residual forecasts](research/patterns-v1/residual-report.json) at 384 trials per action on 9,072 held-out games (1,008 per size). Lower is better. Paired differences versus live with descriptive 95% margins.

| Correction | Brier | Brier change | Winner log loss change | Acting seat Brier change |
| --- | ---: | ---: | ---: | ---: |
| Live baseline | .555266 | — | — | — |
| From simulation | .558159 | +.002893 ± .001073 | +.002005 ± .005811 | +.001080 ± .000432 |
| From live, shared | .555023 | −.000243 ± .000331 | −.005127 ± .005221 | +.000032 ± .000164 |
| Separate output heads | .555068 | −.000197 ± .000131 | −.004995 ± .005196 | −.000041 ± .000055 |
| Separate networks | .555071 | −.000195 ± .000130 | −.004990 ± .005196 | −.000041 ± .000055 |

Keep live. The primary shared correction had the lowest mean, with an interval crossing zero. The exploratory independent model reduced Brier about 0.035% relative to live. The point estimate worsened at 5–7 seats. Log loss and acting-seat differences were uncertain. The previous report has no direct paired interval between architectures. These results do not establish superiority for independent networks or accuracy at 100,000 trials.

- [Two players](research/patterns-v1/headsUp-report.json). In 6,000 fresh positions, 1,024 allocations replicated the ownership improvement (.266988 to .263547, −.003441 ± .000377). Ownership log loss improved by .004544 ± .000455. The 384-trial exact-call Brier difference was −.000150 ± .000651. Keep research-only pending evidence for actual choices.
- [Guided search](research/patterns-v1/guided-report.json). Protected suggestions survived 594 extra first cuts. Of 2,400 decisions, 121 changed card and 108 changed group. Group-adjusted replay win difference −.0278 ± .0534 percentage points. No clear gain.
- [Hard matches](research/observed-v1/strategy-report.json). In all 1,200 pairs Hard won 885 games vs 784 with replacements, a change of −8.417 ± 2.207 percentage points. The replacement spent 26.5% less decision time under load but lost more games. Retain focused Hard.
- Chrome timed out after 116 of 600 pairs. Resumed at the saved index. The separate trio-v1 high-budget confirmation remains active. Neither partial run selects a release.

### Dec 28 · Equal training data per network

Run `bash scripts/equal-start.sh` and check `node scripts/equal-data.js status` outside the sandbox. Node 22, four local jobs under experiments/equal-v1. The frozen local launcher skips active and completed jobs. Use the same commands after interruption. Each batch atomically saves weights, index and paired moments. Seed ranges are separate from earlier studies.

| Task | Starting ID | Training per independent network and matched shared control | Total training | Held out | Save every |
| --- | ---: | ---: | ---: | ---: | ---: |
| Residual correction | 85100000 | 36,072 | 324,648 | 18,144 | 20 |
| Overtaking | 86100000 | 72,000 | 648,000 | 36,000 | 100 |
| Round-end value | 87100000 | 90,000 | 810,000 | 36,000 | 100 |
| Bidding | 89100000 | 450,000 | 4,050,000 | 90,000 | 500 |

Each cycle gives one game or deal to each 2–10 player specialist. Select one per cycle for the shared control, rotating sizes in balanced blocks. Same encoders, hidden width, starting weights, learning schedule by cycle and test games. Equal counts refer to games or deals. The number of possible bids varies by hand. The larger pooled model and separate heads see all nine times the data. A smaller independent control sees only the selected subset. Compare specialist minus equal shared (vsEqual), versus pooled (vsPooled), versus smaller specialists (vsSmaller), and pooled heads versus equal shared (headsVsEqual). Primary endpoints are paired Brier differences except bidding where exact hits are primary and points a safeguard. For four primary tasks use two-sided 98.75% intervals (about 2.498 standard errors) before independent confirmation. By-count results are exploratory. No automatic promotion.

### Dec 29 · Equal-data results and release decision

All four studies completed. Rebuilt each report from its saved paired sums and verified equality with the final report. The equal-budget control uses the training count of one specialist. The pooled controls use all nine times as many examples, the same total as the nine specialists together. The last column compares independent minus equal-budget shared with the planned two-sided 98.75% normal margin (2.498 standard errors). Higher exact bids and lower Brier are better.

| Task | Tests | Equal shared | Independent | Pooled shared | Pooled with separate outputs | Paired change ± margin |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Exact bids](research/equal-v1/bids-report.json) | 90,000 | 69.893% | 70.411% | 70.203% | 70.607% | +0.518 ± 0.202 pp |
| [Overtake Brier](research/equal-v1/context-report.json) | 36,000 | .129755 | .129199 | .127405 | .127859 | −.000556 ± .000346 |
| [Round-end winner Brier](research/equal-v1/value-report.json) | 36,000 | .432265 | .429187 | .428896 | .427795 | −.003078 ± .000716 |
| [Corrected odds Brier](research/equal-v1/residual-report.json) | 18,144 | .546486 | .545876 | .546408 | .545884 | −.000610 ± .000407 |

All four primary comparisons cleared the threshold. Exact bidding also earned +.0708 points per deal against equal shared. The pooled models change the conclusion about the best architecture. Mean leaders vary by task and the report lacks direct paired uncertainty for every pair. These are simulated examples. The equal-budget control is a research model, not the shipped system.

**Odds.** Against live on the same positions, independent correction reduced Brier from .546396 to .545876 (−.000520 ± .000477), about 0.095% relative. Log loss changed by −.005174 ± .004405. Acting-seat Brier changed by −.000148 ± .000166. Mean table Brier was worse at 3, 6 and 8 seats. This test used 384 trials per action. The original 100,000-trial continuation study tests other candidates and cannot confirm these corrections. Keep production unchanged until a fresh full-budget comparison. The strongest bidding and value candidates also need direct tests against the deployed objectives.

**Browser.** [All 600 pairs](research/patterns-v1/browser-report.json) completed after resuming from 298 saved pairs. Zero recommendations changed groups. Mean paired time change was −85.7 ± 213.2 ms overall and −674.2 ± 351.5 ms among 127 positions with connected cards (95% margins). First output changed by +57.1 ± 252.6 ms. Of the 600 pairs only 60 used 100,000 trials. This is evidence for a targeted optimization. Broad latency improvement and mobile review behavior remain unverified. No release.

**Health check.** All observed-v1, patterns-v1 and equal-v1 jobs have completed or were deliberately skipped by a gate. Only the original trio-v1 confirmation remains active. Its eight workers were writing partial checkpoints. No recovery needed.

## Dec 29 · Independent comparisons against live behavior (validation-v1)

Research only. The existing trio-v1 confirmation continues separately. The four new workers use the [frozen full-pool models](research/validation-v1/frozen.json) from the completed equal-v1 checkpoints. Verified all four source reports against the archive. No further fitting or selection on these games. Reference code at 3dba609. [Protocol and gates](scripts/validate-models.js).

| Test | Fresh sample | Primary comparison | Safeguards |
| --- | ---: | --- | --- |
| bidCheck | 36,000 pairs of full games | Mean within-game exact rate vs learnedCall, excluding playoffs | Points per round and final win rate including playoffs |
| oddsCheck | 9,600 games, 384 trials | Whole-table winner Brier after replacing V2 with V2 plus the table-size output layer inside dynamic weighting | Log loss and acting seat Brier |
| correction | 2,160 games, 100,000 trials | Whole-table winner Brier after independent per-count residual on displayed odds | Log loss and acting seat Brier |
| replies | 10,800 games, 384 trials | Acting seat exact-call Brier after adjusting the immediate next rival reply | Whole-table winner Brier, log loss and acting seat Brier |
| combined | Conditional 1,440 games, 100,000 trials | Whole-table winner Brier against current display on identical actions | Manual review of component effects and all strata required |

**Sampling.** Independent index blocks starting at 101, 102, 103, 104 and 105 million. Equal representation of 2–10 seats, restricted to 3–6 when testing the live blend. Seat zero uses learned play. Rivals are Medium, a three-policy mix or a six-policy mix. Paired bidding reruns each game with the same round deals. Forecasts score one action in a randomly selected 2+ card round per game, half bids and half plays except replies (plays only). Final tricks excluded. Search warmup when available uses up to 1,024 extra draws. The outcome includes tiebreaks. The combined study uses the qualifying bidder for the acting seat in both forecast arms if eligible. That tests forecast quality under the new bidder, not its incremental win effect. Corrections follow any blend change.

**Reply rule.** Before the real reply, reconstruct at most 12 previous public replies by seat one with seat zero's own hand at each point. Estimate choice from 48 possible current deals and 12 per past observation. With previous optional evidence, compare history and situation-only networks. On simulated flexible replies only, probability min(.25, |difference| / max(.15, estimated choice rate)) favors the lowest winning or highest losing card. Otherwise keep the incumbent policy. Include unchanged positions in the primary result. No actual rival hand or policy label enters the forecast.

**Decision rule.** Require complete reports. For each primary paired gain require mean > 2.5 × standard error (approximate two-sided Bonferroni threshold across four screens), no table size worse beyond that margin, and no adverse average safeguard movement. Only qualifying components enter a combined run, with at least two required. No automatic promotion. A 384-trial screen alone cannot establish live-budget improvement. Subgroup power and transfer to human opponents remain limitations.

**Recovery.** Run `bash scripts/validation-start.sh` or the local validation-v1 Resume experiments.command from the frozen snapshot. Check with `node scripts/validate-models.js status`. Saves are atomic after 10 bid pairs, five low-budget positions or one high-budget position. A partial batch replays from fixed seeds. The combination records its candidate list in its checkpoint. A split-run test reproduced uninterrupted statistics for all five paths at reduced cost.

**[Bidding completed](research/validation-v1/bidCheck-report.json) · screen passed, release held.** Across 36,000 paired games (4,000 per count), mean exact rate rose from 74.5633% to 75.0671% (+0.5037 ± 0.0763 percentage points, paired 95% margin). The gain is 12.9 standard errors. All nine point estimates were positive, with inconclusive gains at 9 and 10. Average points per round changed by +0.00045 ± 0.00754 and game wins by +0.103 ± 0.327 percentage points. The aggregate guards pass, so the bidder can enter the conditional research combination.

**Why hold?** Three-player points fell by 0.0643 ± 0.0301 per round and four-player points by 0.0334 ± 0.0257. Across the six-policy mixture, points fell by 0.0246 ± 0.0131 and wins by 0.609 ± 0.548 percentage points. These subgroup margins are descriptive, unadjusted for multiple comparisons. More exact calls can still surrender valuable tricks. Require independent confirmation of points and wins before changing the live bidder. Keep the frozen study protocol unchanged.

**Operations.** All 257 project tests passed. The original trio-v1 manager and eight workers continue writing checkpoints. The separate automatic supervisor logs an error opening its Desktop command. Use trio-v1/Resume experiments.command for manual recovery if needed.

### Dec 29 · Validation results for winner forecasts and opponent habits

Both frozen comparisons completed at 384 simulations per sampled decision in synthetic games. Neither qualifies for the combined study. The live models stay unchanged. Differences below are candidate minus reference with paired 95% margins. Lower is better. The primary test requires a reduction greater than 2.5 standard errors, plus the safeguards above.

**[Winner forecasts](research/validation-v1/oddsCheck-report.json)** · 9,600 games. Whole-table Brier rose from .442999 to .451388 (+.008389 ± .001467, 1.89% worse). Log loss rose by .012793 ± .002629 and acting-seat Brier by .004200 ± .000848. Both bidding (+.007939) and play (+.008840) worsened, as did all three rival mixes.

| Players | Games | Paired table Brier change |
| --- | ---: | ---: |
| 3 | 2,400 | +.025161 ± .004023 |
| 4 | 2,400 | +.010016 ± .003711 |
| 5 | 2,400 | +.000381 ± .001641 |
| 6 | 2,400 | −.002001 ± .001028 |

The earlier equal-data ranking measured predictions on realized standings across 2–10 players. Validation used a learned focal player, simulated standings and the existing dynamic mixing function at 3–6 seats. Its weights stayed fixed but the actual mixing fraction can change with forecast disagreement. This design cannot identify which difference drove the reversal. Next, score both models on actual and sampled standings from identical games. Compare the current blend with separately fitted weights on held-out games. Preselect six seats for independent replication at 100,000 trials before considering a targeted change.

**[Opponent habits](research/validation-v1/replies-report.json)** · 10,800 games. Acting-seat exact-call Brier changed by −.000052745 ± .000052736 (1.9603 standard errors, required reduction >.000067265). The report stores paired exact-call differences only. The live and model columns refer to whole-table winner Brier (.494503 → .494501, −.0000018 ± .0000350). Log loss +.0000059 ± .0000750 also missed the non-worsening guard, with no convincing evidence of harm. Acting-seat winner Brier changed by −.0000075 ± .0000154.

Only 5,984 positions (55.4%) enabled the immediate reply rule. This is eligibility, not an observed override count. The remaining 4,816 had zero change. Even eligible positions require a flexible simulated hand and a probabilistic intervention. Exact-call Brier in eligible positions moved by −.0000952 ± .0000952. Next, log actual changes, score legal card probabilities against observed replies and compare one reply against multiple replies using only public history available at the decision. Keep forced actions fixed and measure exact-call error and winner error separately. No inference about human behavior from synthetic opponents alone.

## Dec 30 · Strategic and correction check, next-v1 launch

**No promotion.** The original trio-v1 screen across 10,000 decisions showed −0.272 and −0.174 percentage points of replay win probability for everyone and personal specialists respectively. Both fail the required positive screen. At 3,969/4,371 completed disagreements the 100,000-trial confirmation shows 24.077% reference, 23.528% everyone, 23.784% personal. Treating connected plays as equivalent gives −0.550 and −0.293 pp versus live. These interim comparisons use 2,048 reference replays per position and selected disagreements only. The running study will finish for diagnosis.

**Correction snapshot.** At 1,579/2,160 independent games with 100,000 trials per action, table Brier .515613 → .515890 (+.000277 ± .001268), log loss +.001724 ± .002263, acting-seat Brier +.000966 ± .000596. Positive differences are worse. Margins are descriptive paired 95% margins at an interim look. The combination still requires two completed individual passes. Only bidding has passed its aggregate screen, with earlier subgroup concerns still unresolved.

### Five new research questions

[Runner](scripts/next-studies.js) using the b5b4113 reference. Four low-priority workers, five experiments. Random index blocks begin at 121, 122, 123 and 124 million. One decision per independent descending-order synthetic game. Equal table-size coverage and three rival mixtures. No policy IDs or actual rival hands enter predictors.

1. **Full-round opponent history** · 21,600 games, 2–10 seats, 384 trials per play. Compare unchanged, previous next-reply network and a full-round contextual rule. Per opponent and sign of bid minus wins, infer optionality from 16 possible deals per past reply. Decay past mass by .9 per matching observation. Divide the signed optional evidence (±.5) by mass + 4 and cap intervention probability at .25. Apply only to simulated replies with both legal directions. Count eligible opportunities and interventions, including any warmup. An intervention can choose the same card the baseline would have played. This tests a different rule as well as a longer horizon. It cannot isolate the effect of horizon alone.
2. **Dynamic weighting** · Per size at 3–6 seats, train two softmax mixtures on actual winners by gradient descent on log loss. Compare simulation + specialist, and simulation + V2 + specialist. Inputs are the nine live mixing signals plus effective sample fraction, both networks’ favorite probabilities and their absolute disagreement summed across seats. Record the old specialist blend as a control.
3. **Joint correction** · Same draws as weighting. A 24-unit tanh network with a separate output layer per size adds logit adjustments to live odds. Its 24 inputs are the previous 16 correction inputs plus V2 and specialist probabilities, their difference, mixed-policy signal, fraction remaining, simulation disagreement with specialist, simulation favorite and normalized bid surplus (zero while sealed). Both forecast studies train on 48,000 games rotating 64/128/384 trials and freeze for 12,000 fresh tests at 384 trials. These are screens, not full-budget release tests.
4. **Six-seat replication** · 2,400 new games at 100,000 trials each. Original frozen table-size head and unchanged dynamic formula against the current blend. No refitting on the selected table size.
5. **Strategic bidding** · 108,000 training pairs and 36,000 fresh test scenarios at 2–10 seats. Change only one sealed call, with subsequent play free to react and round deals matched. Alternatives within ±2 of the learned call plus the heuristic guess. A 40-input, 24-tanh-unit network predicts four paired differences with linear outputs and squared loss. Features extend the 35 bid inputs with displacement from the incumbent, incumbent call, gaps to leading and mean rival, and reciprocal hand size. Targets are exact hit, points / 10, own minus average rival points / 10 and game victory including playoffs. Only positive predictions displace the current call. Primary measure is actual paired win change for the victory output. Other objectives are diagnostic.

**Decision and recovery.** [Review](scripts/next-review.js) requires full reports. Six primary contrasts including both weighting alternatives use 2.65 standard errors, no clear primary harm per count and no adverse average safeguards. Forecasts use table Brier with log loss and actor safeguards. Habits use exact-call Brier with winner safeguards. Bidding requires points and relative points to hold up. No automatic release. Validate winners independently before deployment. Run `bash scripts/next-start.sh`, `node scripts/next-studies.js status` and `node scripts/next-review.js`. Local next-v1 has a frozen source copy and Check progress / Resume experiments commands. Checkpoints every 5 habits games, 10 shared forecast games, 1 six-seat game and 20 bidding scenarios. Split-run tests verify exact recovery and frozen evaluation.

### Dec 30 · Early stopping decisions

- **trio-v1** stopped at 3,983/4,371 disagreement positions with 486,000 additional trials checkpointed. Both strategies already failed the mandatory full screen. No result on the remaining disagreements could reverse that gate.
- **validation-v1** [original correction](research/validation-v1/correction-interim.json) stopped at 1,605/2,160 games. Acting-seat Brier worsened by .000952 ± .000588. To break even on this safeguard the remaining 555 games would need a mean improvement of .002752. Whole-table Brier changed from .515592 to .515869 (+.000277 ± .001249), log loss by +.001768 ± .002229. Overall harm is uncertain. This was a discretionary futility stop after interim checks. The descriptive 95% margins are not sequentially adjusted. Only the bidder passed, so skip the conditional combination. No release.
- Local STOPPED.md markers distinguish deliberate stops from interrupted jobs. Both original data folders retain their frozen source and checkpoints. Ordinary resume leaves these jobs stopped. For an explicit reconsideration use the local Resume experiments.command with --resume-stopped. All five next-v1 studies continue, including the separate joint correction.
- **Future studies** should record intended benefit, safety criteria and interim checks before launch. Stop when a mandatory gate is irreversibly missed or substantial held-out evidence makes meaningful benefit implausible. Document the data, rationale and uncertainty. No promotion based on interim wins. Keep long studies running where further evidence could resolve the question.

### Dec 30 · next-v1 completed and audited

All four checkpoint files reached their planned sample sizes. Regenerating the four reports from saved accumulators reproduced every statistic. Two of six primary contrasts passed the predeclared 2.65-standard-error screen and safeguards. No production changes. Differences below are candidate minus reference with paired 95% margins unless stated otherwise. The four [reports and frozen weights](research/next-v1/) are archived. Run `NEXT_DIR=research/next-v1 node scripts/next-review.js` to reproduce the decisions.

**[Strategic bidding](research/next-v1/strategic-report.json) · failed.** 108,000 training pairs, 36,000 held-out games, 4,000 per seat count. Change one randomly selected regulation bid per game, replay through playoffs. The same later deals give a paired comparison. Live won 18,798 games and the victory output won 18,754. It changed 5,696 bids and lost 545 exact hits. The primary win change was −0.122 ± 0.116 percentage points. Own points (−0.158 ± 0.029) and relative points (−0.149 ± 0.032) both failed safeguards. Four-player points fell most (−0.516), with −0.418 at three seats.

| Selection objective | Changed calls | Exact change (pp) | Own points | Relative points | Game win change (pp) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Exact | 3.75% | +0.036 | +0.007 | +0.013 | −0.017 |
| Points | 3.72% | +0.156 | +0.033 | +0.047 | +0.017 |
| Relative points | 3.83% | +0.103 | +0.030 | +0.047 | +0.014 |
| Game win | 15.82% | −1.514 | −0.158 | −0.149 | −0.122 |

The points output gained .0330 ± .0121 per decision. At two seats it gained .3213 ± .1011, changing 29.88% of calls. Across the other eight counts the mean was −.0030 and at 6–10 seats it never intervened. This is an exploratory subgroup, worth an independent heads-up test against current policies. There is no established gain in overall games won. Results concern one intervention, not replacing every bid throughout a game.

**[Forecast comparisons](research/next-v1/forecasts-report.json)** · 48,000 training games and 12,000 held-out games at 384 trials per decision. Live table Brier .443853. The two-source mixture reached .452210 and the three-source mixture .444122. Both failed at 3 and 4 seats. Joint correction passed at .414108 (−.029745 ± .003784, 6.70% relative reduction), with log loss −.054992 ± .005912 and acting-seat Brier −.022813 ± .002427. Table Brier changes by ascending size 3–6 were −.02671, −.04445, −.02254 and −.02528. The mixed group improved less (−.00586 ± .00656). [Weights](research/next-v1/forecasts-weights.json).

**[Six-seat replication](research/next-v1/six-report.json) · passed** at 100,000 trials on 2,400 fresh games. Table Brier .552252 → .550544 (−.001708 ± .001032, 0.31% relative). Log loss −.005294 ± .003150 and acting-seat Brier −.002058 ± .000646. Bidding, card play and each rival mix favored the candidate on average. This is the strongest full-budget candidate. The two passing models were tested on different games at different budgets, so the relative reductions cannot rank them head to head.

**[Full-round habits](research/next-v1/habits-report.json) · failed** on 21,600 games. Exact Brier .113025 → .113079 (+.000054 ± .000104). Table winner Brier changed by −.000046 ± .000044. The secondary signal cannot substitute for the primary objective.

**Release review.** All studies assigned the focal seat the learned bidder and card policy. The correction sees an acting-seat indicator. It could learn a persistent skill advantage that would not transfer to a human or to other player types. The benchmark also predates the Medium, Bold and Cautious CPU changes. First compare the frozen six-seat candidate and joint correction with the current display on fresh 100,000-trial games, rotating the focal strategy independently of rival strength. Keep any improvement limited to validated round orders and player counts. Check calibration and runtime before shipping. No automatic promotion.

## Dec 31 · confirm-v1 · Full-budget and current-policy validation

**Decision.** No promotion from partial evidence. Reference c541831, decreasing games, synthetic play only. The archived [joint network](research/next-v1/forecasts-weights.json) and [six-player head](research/validation-v1/frozen.json) are fixed. The existing forecast and game-review grading stay in place. [Study launcher](scripts/confirm-start.sh) · [primary tests](scripts/confirm-run.js) · [odds protocol](scripts/confirm-odds.js) · [training](scripts/confirm-training.js).

### A failure mode discovered during validation

We gave each player identical evidence in a synthetic six-card bidding example. Each has 20 points, equal simulated, V2 and specialist win shares, a .6 exact rate, neutral evidence of mixed play and full effective sample size. Input 5 marks the analyzed seat. Rotating that flag alone moved the largest forecast to the newly marked seat. These are network outputs on controlled inputs. No deals were sampled in this diagnostic.

| Players | Equal starting probability | Marked at 384 | Marked at 100,000 | Flag hidden at 100,000 |
| --- | ---: | ---: | ---: | ---: |
| 3 | 33.33% | 54.27% | 54.27% | 33.33% |
| 4 | 25.00% | 44.78% | 44.77% | 25.00% |
| 5 | 20.00% | 36.66% | 36.64% | 20.00% |
| 6 | 16.67% | 31.41% | 31.39% | 16.67% |

Reproduce with `node scripts/confirm-symmetry.js`. The earlier focal policy was always Learned. Its win advantage over older rivals could have become a shortcut. This check establishes sensitivity to the flag but cannot attribute the entire earlier 6.70% error reduction to that effect. An unexplained advantage of this size blocks release of the unchanged correction.

We added a secondary control after launch. It zeros input 5 for every seat while keeping all other features, the search and weights unchanged. The six forecast jobs restarted from saved checkpoints. All original observations remain in the primary comparison. Exclude the first 24 positions of every shard from this new control, leaving 5,616 paired observations. Preserve feature matrices and predictions separately from labels in each local features record to audit without repeating the simulations. The flag-hidden result is exploratory and would need independent replication. The primary endpoints stayed fixed.

### Five studies and their decision criteria

1. **Joint correction at 100,000 trials.** Six independent workers, 960 new games each. A single decision per game, split evenly between bids and card plays. 960 games each at 3, 4 and 5 seats, plus 2,880 at six seats, for 576 million total scored continuations. Coverage excludes one-card rounds and the last trick. Use identical simulated deals and future scores across forecasts, with up to 1,024 additional practice trials where applicable. Vary the physical seat and cross Medium, Learned, Hard and noisy Hard with three rival pools. Mirror uses the focal policy at every seat. Mixed draws from the four focal types. Varied uses Easy, Medium, Bold, Cautious, Hard and noisy Hard. Each combination has equal weight within each size. No CPU labels enter prediction.
2. **Six-player compatibility.** The original table-size output layer with the deployed mixing formula, compared against the deployed V2 blend on those 2,880 six-player games. No double counting. CPU moves use current deterministic search budgets without wall-clock truncation. Noisy Hard follows Hard 70% of the time, otherwise samples a legal play uniformly (possibly the same card) or moves one bid higher or lower within bounds. This is a stress test, not a sample of human play.
3. **Two-player bidding.** Train on 64,000 paired games and test on 24,000 new scenarios. Compare a points-focused network against the incumbent learned bidder, with the previous network as a diagnostic. One changed bid per pair, identical later deals. Opponents cycle through Medium, Learned, noisy Medium and Easy. The new candidate must predict over .05 additional points to displace the reference. Primary endpoint is paired round points. Safeguards are exact rate and eventual wins.
4. **Learned card probabilities.** Train on 24,000 games, test on 7,200 at 3–6 players. Two 24-unit tanh networks score each legal card and normalize via softmax. Both receive 44 strategic features. One adds four smoothed public tendencies (strength, bid drift, trump use when void and overtaking at target). Use each actor’s hand for supervised training. At evaluation average over 128 possible holdings from the observer’s perspective, assigning zero probability to unavailable cards, with a 1e−12 log-loss floor. Score the actual next card against the no-history network. Separately compare history-conditioned rival rollouts against live continuations at 384 trials. Require lower log loss, no average increase in card Brier, exact-call Brier or game-winner Brier.
5. **Counterfactual bidding.** Train on 36,000 positions, evaluate on 18,000 separate game pairs at 3–6 seats. Score every legal call on 32 matched continuations with sealed bids. Use expected differences relative to the incumbent as targets. Future ties split credit in training. Held-out games play through tiebreaks. Require predicted win uplift over .2 percentage points and predicted point cost at most .1 before changing a bid. Primary endpoint is actual win change. Guard own and relative round points.

Both new bidders use 47 inputs, 24 tanh units and four outputs. Extend the original 40 inputs with the previous network’s four predicted differences and three CPU-bid features (candidate coverage, exact chance change and points change divided by ten). Consider valid alternatives within two tricks of the incumbent plus the heuristic estimate. All three training studies use the four faster opponent types listed in study 3. Noisy Medium follows the same disturbance rule as noisy Hard. No model sees an opponent’s assigned policy.

**Evidence and release.** The five primary comparisons require a paired improvement greater than 2.6 standard errors on the complete test sample, no adverse safeguard means and no primary regression beyond that margin in the specified subgroups. Both forecast comparisons use whole-table Brier, with acting-seat Brier, log loss and 10-bin expected calibration error safeguards. Pool raw sufficient statistics before estimating margins. Passing a screen requires a subsequent release review including execution cost, correct scope and live/review parity. No automatic release. The secondary flag control cannot select itself for release.

**Recovery and audit.** The local experiments/confirm-v1 folder includes frozen source, Check progress.command and Resume experiments.command. From the repository use `bash scripts/confirm-start.sh` and `node scripts/confirm-run.js status`. Random index ranges start at 131, 132, 133 and 134 million for odds, heads, actions and calls. Atomic checkpoints every completed forecast game, 20 heads-up pairs or five action/counterfactual scenarios. Partial batches replay from deterministic seeds. Never restart a deliberately retired task marked with its .stopped file. Reduced-cost tests verify split-run identity, no training on held-out games, sealed-bid isolation, sample legality, calibration arithmetic and the frozen symmetry example.

### Dec 31 · Confirmation checkpoint and futility decisions

No release. See research/confirm-v1 for the three completed reviews and frozen interim counts. Differences below are candidate minus incumbent with descriptive paired 95% margins. Interim intervals do not account for repeated looks. All players were simulated.

- **Joint correction.** Retired from promotion after 4,381 games at 100,000 trials. Whole-table Brier deteriorated by 0.030740 ± 0.005304. **Six-seat specialist** retired after 2,188 games with Brier up 0.001491 ± 0.000844. Both increases exceed 2.6 standard errors. The remaining games would have to average improvements of 0.0977 and 0.00471 respectively just to break even. These are discretionary futility decisions. Preserve the original statistical screen separately. Neither candidate can requalify from this run. Both ride on the same simulations as the flag control, so stopping the shared workers would also stop that study.
- **Flag control.** Exclude the first 24 games on each worker. On 4,237 identical games the analyzed player won 22.52%. Live predicted 24.05%, marked 35.26%, hidden 24.02%. Hiding only input 5 improved Brier by 0.031076 ± 0.005431 against marked. Against live the change was −0.000189 ± 0.000214 (about 0.033% better), log loss −0.000522 ± 0.000437, acting-seat Brier −0.000081 ± 0.000080. Matched ten-bin calibration error went from 0.833% live to 0.860% hidden. Finish this exploratory comparison. It measures the consequence of the marker, without establishing how the network learned it. The earlier 384-trial test also used a different strategy mix. Next train with randomized focal policies and no role marker, then validate on fresh seeds with a separate noisy-player check. Run node scripts/confirm-audit.js against local checkpoints to verify archived forecasts and recompute matched statistics.
- **Heads-up.** 24,000 pairs, +0.17104 ± 0.04877 points per tested bid. The bidder took 6,305 more tricks but hit 220 fewer bids (−0.917 ± 0.493 percentage points), costing 2,200 bonus points. Net +4,105 points, +36 game wins (+0.150 ± 0.164 percentage points). A real scoring gain fails the exact-call guard. Test a constrained policy that preserves exact-call probability on fresh deals.
- **Next card.** 7,200 tests. Adding four history features changed log loss by +0.001020 ± 0.002510. All three Brier safeguards moved slightly against it. This tests these four summaries only.
- **Counterfactual bids.** 18,000 pairs. Seven extra wins (+0.039 ± 0.148 percentage points), −0.0205 ± 0.0282 round points. Both points safeguards failed. No evidence to change advice.

### Dec 31 · Final seat-marker comparison and next five studies

**Completed control.** See research/confirm-v1/odds-final.json. All 5,760 games completed. The marked model increased Brier by 0.029853 ± 0.004627, the six-player replacement by 0.001298 ± 0.000736 on 2,880 games. On 5,616 matched games masking changed Brier vs live by −0.000136 ± 0.000185 (95% paired margin), log loss by −0.000440 ± 0.000379 and acting-seat Brier by −0.000058 ± 0.000069. Calibration error rose from 0.929% to 0.962%. Keep live and review unchanged. The archived games now become training data and cannot validate the next model.

1. **Retrain without the role feature.** Four reproducibly shuffled passes over those 5,616 archived 100,000-trial examples, with varied strategies and randomly selected focal seats. Drop input 5 entirely before training or evaluation. Initialize a new 23 × 24 tanh model with four table-size output heads. Learn a logit adjustment to the live forecast by winner cross-entropy, SGD rate 0.003 decaying to 0.0003. Fit completed. See research/role-v1/fit-weights.json. Test one bid or card decision in each of 6,912 fresh games at 100,000 trials, with no one-card rounds or last tricks. Equal counts at 3–6 players, split evenly between bid and play. Primary metric is table Brier. Guard log loss, acting-seat Brier and 10-bin calibration. Check each phase, size, population and focal policy.
2. **Two-player points specialist.** New 47-input, 24-unit, four-output network as above. Train on 120,000 paired scenarios. Require predicted exact-rate change ≥ 0 and predicted points gain > 0.05 to replace the learned bid. Evaluate one intervention in 48,000 independent paired scenarios. Primary metric is round points. Protect actual exact calls and game wins. Check rival and late (≤3 cards) vs earlier strata. This tests a new network plus a constraint together.
3. **Varied opponents.** Share the same forecast draws. 2,304 games each with matching policies, mixed policies or behavioral stress. Standard focal types are Medium, Learned, Hard and NoisyHard. Stress types are a 30% runner-up decision (bid by CPU score or play by neural score, skipping equivalent cards), a 35% attempt to take the trick with the highest-ranked currently winning card, and a switch from Bold to Cautious as the deal shrinks. The first two otherwise bid Medium and play Learned. No type labels enter the forecast. Synthetic tests cannot establish human accuracy.
4. **Bias audit.** See research/role-v1/bias.json. Predicted minus actual live win rate +1.383 ± 0.909 percentage points. For NoisyHard, +5.118 ± 1.640 pp on 1,440 cases, versus +0.095 pp across all other 4,176 cases. About 95% of the net gap occurs in this one group. This exploratory decomposition can reflect the opponent mix and cancellation. No global adjustment. Replicate by policy and population in the fresh study.
5. **Situational opponent learning.** Compare a 44-input card network with a 52-input variant. Track chasing, protecting, must-win-all and already missed separately. In that situation count overtakes, spade use, rank ÷ 14 and overtaking a rival one short. Center totals on [0.3, 0.25, 0.57, 0.1] × observations, divide by observations + 6, append four rates and four rate × candidate event interactions. Save history before observing the target. Both models use 24 tanh units. Train on 36,000 games and evaluate next-card log loss with card Brier safeguard on 12,000 new games, averaging over 128 identical sampled holdings. Compare table sizes. Drift varies bids only in this faster study. Forced plays count as observations. Further rollout validation required even if prediction improves.

**Evidence and recovery.** Require improvement >2.6 paired standard errors, no adverse safeguard means or subgroup regression of that size. No interim promotion. Reassess for futility after half the held-out sample if primary harm exceeds 3 standard errors. Independent random index ranges start at 142, 143 and 144 million. Local experiments/role-v1 holds frozen source, training examples, weights, checkpoints and Check progress.command / Resume experiments.command. Use node scripts/role-run.js status and bash scripts/role-start.sh from the repo with that data. Checkpoints every 104 fit examples, 20 bidding scenarios, 10 context games or one forecast game. A .stopped file skips a retired task on restart. Full training replay split at 6,789 examples matched uninterrupted weights exactly. Reduced-budget split tests cover other jobs.

**Context results and targeted replication.** Completed 36,000 training games and 12,000 tests. Overall log-loss change −0.000032 ± 0.001922 and Brier −0.000255 ± 0.000262. Neither excludes zero. Exploratory split shows 467 cases needing every remaining trick improved log loss by 0.02216 ± 0.01084 and Brier by 0.001561 ± 0.001361. In 485 already missed cases log loss worsened by 0.02329 ± 0.02209. Multiple comparisons and few examples make these hypotheses. Freeze both networks. On 48,000 independent games starting at index 145 million, evaluate only the preselected must-win-all subset for a log loss reduction >2.6 SE and no Brier increase. All other strata descriptive. Even confirmation would require separate rollout validation. Save every ten games.
