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

## Strategic series snapshot

Seed 42891283. The baseline (0) is live Generation 6. 44 inputs × 16 tanh units. Each generation adds 600,000 matched training pairs. Each comparison uses 40,000 fresh paired rounds across 3–10 seats.

Includes public bid imbalance, remaining demand, rival targets, overtakes and retained trump control. Each generation initializes from the preceding generation and trains against a refreshed mix of parent and archived policies. The reward stays fixed. Each row compares against the champion entering that test. Deltas are not additive. These comparisons cannot isolate the cause of a gain.

| Gen | Parent | Tested against | Training deals | Relative points ± 95% margin | Own points | Exact call Δ (pp) | Advanced |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| 1 | 0 | 0 | 110504 | 0.0674 ± 0.0262 | 0.0544 | 0.61 | Yes |
| 2 | 1 | 1 | 111489 | 0.0160 ± 0.0239 | 0.0038 | 0.12 | No |
| 3 | 2 | 1 | 111502 | 0.0139 ± 0.0259 | 0.0097 | 0.27 | No |
| 4 | 3 | 1 | 110369 | -0.0033 ± 0.0273 | -0.0119 | -0.05 | No |

The complete local log updates after every generation in `experiments/selfplay-g6-44x16-42891283-600000-40000/history.md`. Each numbered JSON checkpoint also includes a breakdown by player count. The planned 12 generations total 7.2 million pairs and 480,000 evaluation rounds. A separate 10,000-game holdout with seed 82563091 is queued for the selected challenger. Live weights stay fixed during training.
