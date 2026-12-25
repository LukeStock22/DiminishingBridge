# Hidden-card inference experiment

**Status** • Experimental. Live analysis still uses the original evidence model. Import `replayEvidence` from `public/replay-evidence.js` and pass it as the fifth argument to `createSearch(view, seats, rng, undefined, replayEvidence)` for an offline comparison. Both methods share the same dealer, bid weights and hard constraints.

## Which deals look plausible?

If a player plays a diamond on a heart lead, they have no hearts. This **observed void** rules out any remaining deal that gives them a heart. By contrast, if a player who called zero leads 10♦, they may well have an even higher diamond. That is a clue, never a certainty.

The live model scores the last six opponent replies with a win-or-duck choice. The candidate also examines leads and which specific rank the player selected.

1. Draw a complete hypothetical layout consistent with the hand, card counts, played cards and observed voids.
2. Reconstruct each of the last twelve opposing actions. Put that card and each card the actor played later back into their proposed hand. Only public cards *before* this action enter its trick, winner counts, seen cards and voids.
3. At each decision, run the formula with constant tie noise and the deployed card network. The two-seat case uses the formula alone. Combine their votes using the public style estimate. No CPU labels or unrevealed cards from the actual game enter the inference.
4. For each observed choice with n legal options, assign probability 0.35/n + 0.65 × weighted vote. Forced actions have probability one. Multiply these probabilities together and raise the product to 0.4 to soften the impact of correlated decisions. Multiply by the existing bid weight. The mixture and exponent are experimental heuristics.
5. Normalize across layouts. A card's estimated chance of belonging to one seat is the fraction of total weight assigned to layouts placing it there.

For example, with two legal options an observed card supported by both policies receives probability 0.825 and a card supported by neither gets 0.175. After tempering, the likelihood ratio is about 1.86 to 1. Both layouts remain possible.

## Measurement

```sh
node --test test/replay-evidence.test.js
node scripts/check-inference.js 400 256 47492013
node scripts/check-inference.js 1200 512 94085931
```

Each independently dealt round yields one public snapshot after at least one complete trick and before the last trick. Tables have 3–6 players, hand sizes from 3 to the legal maximum, and four equally weighted policy groups. The mixed tables sample Medium, Easy, Bold, Cautious, Random and neural players independently. Ground truth is held aside until scoring. Each estimator uses the same candidate layouts. Neither uses the policy labels.

Each unseen card has one correct location among the opponents and the dead pile. Its multiclass Brier score sums squared errors across those locations. Average over unseen cards within each deal, then over deals. Lower scores are better. Spade measurements omit deals with no unseen spades. Approximate 95% intervals use paired differences across independent deals. Effective sample size (ESS) is squared total weight divided by sum of squared weights.

| Run | Locations, live → replay | Replay minus live, 95% margin | Spades, live → replay | Mean ESS, live → replay |
| --- | --- | --- | --- | --- |
| Pilot, 400 deals × 256 draws | 0.495208 → 0.488158 | −0.007050 ± 0.001922 | 0.464528 → 0.456105 | 201 → 133 |
| Independent confirmation, 1,200 deals × 512 draws | 0.500822 → 0.491134 | −0.009687 ± 0.001307 | 0.471591 → 0.459354 | 400 → 259 |

### Confirmation by behavior

| Policy group | Paired change in location Brier, 300 deals each |
| --- | --- |
| Medium | −0.014911 ± 0.003469 |
| Neural | −0.013193 ± 0.002160 |
| Mixed | −0.011709 ± 0.002506 |
| Random | +0.001063 ± 0.001544 |

The confirmation used fresh seeds with unchanged settings. The aggregate reduction was about 1.9% relative. The random-only estimate was slightly worse and inconclusive. The policies used for replay resemble the synthetic players, and these single rounds have no prior-round profile history. No conclusion about real human behavior, downstream game-win calibration or improved playing strength follows yet.

The extra policy evaluations cost compute and the more concentrated weights reduced mean ESS by 35%. Before enabling this in a browser, compare at equal wall time, test unseen strategies and longer histories, and evaluate a fallback for low ESS or weak signs of consistent play.

### Softer replay weights

Compare the same fresh positions and draws using the original replay exponent 0.4 and a softer exponent 0.25. Only the replay factor changes. Keep bid evidence identical.

```sh
node scripts/check-inference.js 1200 512 13475927
node scripts/check-inference.js 1200 512 13475927 --soften
```

| Estimator | Location Brier | Paired change vs live ± 95% margin | Spade Brier | Effective samples of 512 |
| --- | ---: | ---: | ---: | ---: |
| Live | 0.493950 | — | 0.466451 | 402 |
| Original replay | 0.484182 | −0.009769 ± 0.001573 | 0.453403 | 263 |
| Softer replay | 0.487083 | −0.006867 ± 0.001069 | 0.457566 | 341 |

Softer weights retained about 70% of the location accuracy gain and recovered 78 effective draws. On 300 random-only deals, the change vs live was +0.000327 ± 0.001205 instead of +0.001641 ± 0.001852. Neither establishes a random-table improvement. Keep both offline. Evaluate at equal wall time before choosing an exponent for live play.

### Adaptive replay check · seed 75298623

Run `node scripts/check-inference.js 1200 384 75298623` and repeat with `--adaptive`. Each position has 384 sampled deals. Lower card-location Brier is better. Margins are approximate paired 95% intervals on the difference from live.

| Evidence | Brier | Change | Mean effective draws |
| --- | ---: | ---: | ---: |
| Live | .497951 | — | 301 |
| Fixed replay | .488465 | −.009486 ± .001264 | 196 |
| Adaptive replay | .489578 | −.008373 ± .001016 | 233 |

For each possible deal, take replay weight to power t times live weight to power (1−t). Set t = 1/(1 + imbalance² + 5 × unreliability). Imbalance is the absolute distance of total bids from available tricks beyond one, divided by the square root of hand size. Unreliability averages rivals’ smoothed excess misses and frequency of overtaking while on target. Neither uses the true hands. These single-round cases have no previous rounds, so they cannot test the prior-round miss term. The separate whole-game tests exercise that term alongside other changes.

Fixed replay scored best overall. Adaptive retained more effective draws and reduced the point estimate of harm at random tables (fixed +.000794 ± .002095, adaptive −.000261 ± .000576). Both random-table intervals include zero. Do not promote on that subgroup alone. Next isolate each term on multi-round histories.
