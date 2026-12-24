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
