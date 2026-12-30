# CPU type strength

These are historical measurements from before the CPU bidding calibration. The current results are in Learning, under CPU styles (`public/cpu-stats.js`). The historical Coach below is a reduced-budget, focused Hard search, not the full live panel at 25,000 trials. Original measurement code was saved in commit `4047db5`; current scripts default to five-second Hard bids.

Measured 25–26 December 2026, for whoever next revisits the CPU types and their strategies. Luke approves every change to Hard before it is published, with the tradeoff explained.

## One CPU against a table of Medium

How often seat 0 wins the game. An equal player wins the fair share.

| CPU | 4 players | 6 players | 8 players |
| --- | --- | --- | --- |
| Fair share | 25% | 16.7% | 12.5% |
| Hard (3-second limit, focused search) | 80.0% | 61.5% | 46.9% |
| Medium | 23.9% | 16.8% | 12.4% |
| Cautious | 17.7% | 30.6% | 28.2% |
| Easy | 7.2% | 5.1% | 3.7% |
| Bold | 1.2% | 0.1% | 0.0% |
| Random | 0.1% | 0.2% | 0.3% |

Hard played 177–180 games per table size (within about 7 points). Medium played 4,218 and the others about 8,785 (within about 1.3 points). Mystery was not played here. Averaging the six types it draws from gives 22%, 19% and 15%.

## A player who follows the live analysis, against one type

The player takes the top choice for game win, using their own cards and public information.

| Opponents | 4 players | 6 players | 8 players |
| --- | --- | --- | --- |
| Hard | 25.0% | 20.5% | 11.4% |
| Mystery | 69.9% | 48.6% | 41.7% |
| Medium | 79.9% | 58.2% | 50.3% |
| Cautious | 90.4% | 57.5% | 45.8% |
| Easy | 89.0% | 84.9% | 75.0% |
| Bold | 98.6% | 100% | 100% |
| Random | 98.6% | 100% | 97.2% |

72–179 games each, so most are within 7 to 12 points. Ranges are in `games.txt`.

## Why Cautious beats Medium at larger tables

Medium bids too high as the table grows. Cautious plays cards exactly like Medium and bids one lower. From `scripts/cpu-bids.js`, rounds before any playoff:

| Players | Type | Average bid | Average tricks | Hits its bid | Wins more than it bid |
| --- | --- | --- | --- | --- | --- |
| 4 | Medium | 1.89 | 1.86 | 48.3% | 22.5% |
| 4 | Cautious | 0.94 | 1.60 | 50.7% | 46.7% |
| 4 | Bold | 2.88 | 1.91 | 21.5% | 6.2% |
| 6 | Medium | 1.21 | 0.82 | 51.1% | 6.9% |
| 6 | Cautious | 0.39 | 0.66 | 68.9% | 27.2% |
| 6 | Bold | 2.20 | 0.83 | 8.0% | 0.6% |
| 8 | Medium | 0.95 | 0.48 | 53.0% | 2.8% |
| 8 | Cautious | 0.23 | 0.39 | 76.3% | 18.9% |
| 8 | Bold | 1.93 | 0.49 | 4.2% | 0.1% |

Untested ideas that follow from this:
- Correct `estimateCall` in `public/strategy.js` for the number of players. It also feeds Easy, Cautious and Bold, the simulated rivals inside Hard and the live analysis, and the trained bidder in `public/bidding.js`. Changing it for Medium alone is much safer than changing the shared function.
- Bold almost never wins and is as weak as Random at larger tables. Raising the bid only on promising hands may give it a style without making it hopeless.

## Focused search in Hard

`hardSearch` in `public/model.js` drops the weaker half of the choices at even steps and gives their time to the rest. `focused-choices.jsonl` compares it with trying every choice equally, both at a 3-second limit. The gain is in points of game-win chance, added up over a game.

| Players | Gain | Positions |
| --- | --- | --- |
| 4 | 1.16 ± 1.42 | 978 |
| 4, three Hard CPUs bidding together | 0.23 ± 1.67 | 976 |
| 6 | 0.39 ± 0.31 | 976 |
| 8 | 0.06 ± 0.16 | 976 |

Most of the gain is in bidding. It is an estimate from the search's own win chances, not a head-to-head result.

## Limits of these numbers

- Timed searches ran on a clock that assumes the live server is 12 times slower than the test computer. That was estimated from a few live games. `/api/hard-searches` on the live site shows how often the real limit is hit.
- The live-analysis player used 192 to 1,024 simulations per choice and dropped weak choices early. The live panel can reach 100,000 if a player waits.
- Every opponent in a game has the same type, and seat 0 is always the measured player.

## Files and commands

- `games.jsonl`: every Hard and live-analysis game, one line each. `table` is measured player, opponents, player count. `Coach` is the live-analysis player.
- `games.txt`, `quick-types.txt`, `focused-choices.txt`: summaries with 95% ranges. The 118,060 quick games are not stored, because they replay in minutes.
- `node scripts/cpu-strength.js run SEED SECONDS Cautious:Medium:6 >> FILE`, then `report FILE`. The quick types finish hundreds of games a second. Hard needs about 2 to 40 seconds a game.
- `node scripts/cpu-strength.js choices SEED SECONDS 4:1 >> FILE`, then `compare FILE`.
- `node scripts/cpu-bids.js` prints the bidding table.
