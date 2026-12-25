# Full-game strategy experiments

These offline pilots train on the actual game winner, including one-card playoffs. The deployed Generation 6 card model and the bidder remain unchanged. The experiments use four seats and the deployed learned bidder for every seat. They measure direct card policy strength. The live Hard CPU also uses search, so it needs a separate benchmark.

## Reproduce

Run with Node 22 or later from the repository root. Arguments are training games, paired evaluation games and seed.

```sh
node --test test/game-strategy.test.js
node scripts/train-game-strategy.js 1000 2000 454573
node scripts/train-game-strategy.js 1000 2000 454573 --freeze
node scripts/train-game-strategy.js 5000 10000 728856 --freeze
```

The script saves the model and a report every 500 evaluation games under `experiments/game-strategy-*`. A rerun overwrites that configuration. Match `completed` to `holdout` before interpreting a final result.

## One training example

1. Play from 13 cards down to one with the frozen Gen 6 model. Sample 10% of card decisions and skip forced plays.
2. At each sample compare the incumbent's action to one uniformly drawn legal alternative. Simulate both from the same hand, prior plays and observed voids. All players return to the incumbent after that decision.
3. Add the same later-round points to both branches. This is exact here because the frozen bidder and continuation policy ignore cumulative scores and each deal is independent. Recompute any one-card playoffs among each branch's tied leaders. Score-aware continuations would require replaying the later rounds.
4. Train against the actor's final win indicator after the incumbent play minus the indicator after the alternative. The target is +1, 0 or −1. The target uses the full rollout. Only the actor's information enters the network.
5. Take one stochastic gradient step per example with learning rate 0.0005 on half the squared error between the predicted and actual differences. Outputs rank cards. They are not calibrated win probabilities.

## Inputs

A 52 → 16 tanh → 1 linear network starts with the Gen 6 weights. The first 32 inputs match Gen 6. Inputs 33–44 use the existing pressure features in `public/card-policy.js`, including group overcalling, undercalling, outstanding demand, rival targets and spade controls. New weights begin at zero. With `--freeze`, only the weights on inputs 33–52 can change.

The following use cumulative scores before awarding the round. Divide score differences by 20 and clip to [−1, 1]. The current winner is the player winning the trick before this play. A lead has no current winner and sets the associated indicators to zero.

| Input | Meaning |
|---|---|
| 45 | Later regular rounds divided by total regular rounds minus one |
| 46 | Actor score minus highest rival score, scaled |
| 47 | Fraction of rivals tied with or above the actor |
| 48 | Current winner's score minus actor score, scaled |
| 49 | Current winner is a highest-scoring rival |
| 50 | Input 46 if the action takes the provisional lead, otherwise zero |
| 51 | Input 48 if taking the lead denies a rival who needs one more trick, otherwise zero |
| 52 | Input 48 if leaving a rival on target in the lead, otherwise zero |

## Results

Each evaluation pair replays one unseen seed twice. Only seat zero switches policy. Both games recompute every play, including later rounds. Gain measures change in seat zero's win rate in percentage points. The approximate 95% margin uses the sample standard error of paired differences. Seeds for training and evaluation use disjoint index ranges mixed before initializing the generator. Early development runs with related streams were superseded by these runs.

| Update | Seed | Training games | Decisive / sampled pairs | Evaluation pairs | Gen 6 wins | Candidate wins | Gain ± margin |
|---|---|---:|---:|---:|---:|---:|---:|
| Fine-tune all weights | 454573 | 1,000 | 1,095 / 25,743 | 2,000 | 513 | 476 | −1.85 ± 1.73 pp |
| Freeze Gen 6 weights | 454573 | 1,000 | 1,095 / 25,743 | 2,000 | 513 | 501 | −0.60 ± 0.71 pp |
| Freeze Gen 6, larger fresh sample | 728856 | 5,000 | 5,617 / 127,614 | 10,000 | 2,498 | 2,501 | +0.03 ± 0.60 pp |

Freezing reduced the observed decline in the pilot. The larger run changed seat zero's win status in 925 games, with 464 gains and 461 losses. Three additional wins provide no convincing evidence of improvement. Keep Gen 6 live. The larger run changed both sample size and seed, so the gain cannot be attributed to more data alone.

Only 4.4% of the larger training set changed the actor's win status. A useful next experiment would average several matched future deal streams per decision to reduce sparse-label noise, then test against mixed opponents and additional seat counts on fresh holdouts. Sampled pairs from one game share outcomes, so use games as the statistical unit.

### Averaging future deals

Run `node scripts/train-game-strategy.js 5000 10000 728856 --freeze --average` to match the larger run's training and evaluation games. Each paired decision uses the original game's future and up to 15 previous training games' later-round points, matched by round size. Both alternatives use identical future scores and playoff seeds. The first 15 games have fewer available futures. No evaluation games enter this rolling pool.

The number of nonzero training targets rose from 5,617 to 32,604 out of 127,614 comparisons. The averaged candidate won 2,481 vs 2,498 baseline wins on 10,000 evaluation pairs, a change of −0.17 ± 0.60 percentage points. More informative labels did not establish stronger play. These evaluation seeds were reused to isolate the change, so any promotion would also need a fresh holdout. Next, test a separate score-aware output trained to adjust close decisions while preserving strong tactical preferences.
