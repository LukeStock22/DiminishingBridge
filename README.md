# Diminishing Bridge

Play a complete game in a browser with 2–10 human and CPU players. A single Node process serves the site, deals cards and validates every action over WebSockets. No account, database or model training is required.

## Start a table

Use Node 22 or newer.

```sh
npm ci
npm start
```

Open [the game](http://127.0.0.1:3000). The first visit deals a four-player practice game. **New game** creates a lobby where you can name yourself, invite friends, and add Easy, Medium or Hard CPUs individually. Two players can start immediately. Pick **Join table** to enter a code. To simulate two humans locally, use a separate browser or private window for the invite.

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

### How the model works

1. **Infer possible hands.** Exclude visible cards and respect failures to follow suit. Sample feasible suit allocations in proportion to their number of completions. Set leftover cards aside. Once calls are public, reconstruct each sampled starting hand and give more weight to deals consistent with those bids. The likelihood is a heuristic, with wider tolerances for uncertain bidders. A surprising bid cannot rule out a deal entirely.
2. **Model each seat's target.** A player on target tries to lose. A player over target or unable to reach it seeks extra tricks. The policy considers public voids, promoted cards, trump length, shedding a singleton and whether someone needs every remaining trick. The goals shown under **Compare** describe tendencies. A player can choose another line to win the overall game.
3. **Compare legal choices.** The coach and Hard evaluate each candidate on the same deals, including future rounds. They track each player's exact-call probability, expected points for the acting seat and each player's chance of finishing first. A play that denies someone else ten points can be preferred for the game while another earns more this round. The actual game plays out tiebreakers. The simulator divides projected ties equally.
4. **Solve short endings.** For a visible or deducible layout with at most five cards in the acting hand and a bound of 20,000 terminal lines, enumerate all legal replies. Backward induction assumes each player maximizes their own round points, then minimizes the top rival's cumulative score. Remaining ties use ascending card ID. “Forced round result” requires every reply to give identical round totals, or a provably unbeatable final trick. “Endgame search” depends on the reply assumptions. Later deals remain uncertain.
5. **Refine while you think.** The browser worker starts at 48 trials and doubles toward 100,000 per choice, reusing independent future deals across decisions in a round. Waiting for another player uses up to 2,048 trials. Changing position or switching off stops the old job. A solved final trick needs only one evaluation.

The selected call or card determines the percentages and histogram. Recommendations are ranked separately for game win and round score. **Compare** reports approximate 95% sampling margins and the gap between the top two choices using matched deals. “Close” indicates the paired margin includes zero. Weighted deals reduce effective sample size. Results are exploratory and can change with more samples. The margins do not account for model assumptions, multiple comparisons or continuously checking results. A gap in pp means percentage points.

### CPU levels

- Easy perturbs the formula call by −1, 0 or +1 within bounds. When multiple moves are legal, it chooses uniformly at random 35% of the time and follows Medium otherwise. The random branch can pick the strategic card too.
- Medium uses the hand-strength formula and the target-aware card policy.
- Hard ranks choices by game win probability with round score as a tiebreaker. It uses 384 simulations per action for deals above 16 cards, 1,024 for 9–16 and 2,048 otherwise. A separate Node worker keeps search off the WebSocket event loop. Every CPU gets a private view.

### Training and evidence

The included model was trained locally on **2,000,000 seeded games** with 2–10 players (21,534,064 regular rounds and 128,234 playoff rounds). No user data was used. One random round per game supplies a randomized bid within three of the heuristic. The small network learns the expected difference between round points and the bid, divided by ten. Its 16 hidden units use hand features such as trump strength, high cards, supported kings, suit lengths, player count, deal size and proposed call. Inference compares only bids in that training range.

The network estimates bids for simulated human and Hard players and helps weight hidden deals after calls. The coach and Hard still search all legal actions. Card play in simulated continuations uses the fast strategic policy with Easy randomization. It does not recursively invoke Hard. Unmodeled play styles and bluffing can bias the results.

Run `npm run validate:model` for reproducible tests with separate seeds. In 10,000 fresh four-player deals the learned bidder earned 7.7406 points on average versus 6.8699 with the formula. In 10,000 pairs of complete four-player games, the focal seat won 43.64% using learned bids versus 24.86% using formula bids. The same three Medium opponents, deals and card policy were used in both runs. These comparisons isolate the bidding change. They do not measure Hard against humans or establish calibration on expert games.

To reproduce training, run `npm run train`. This uses up to six CPU workers and replaces `public/weights.js`. Avoid retraining during a watched game. For future validation, compare game probabilities against completed games from experienced players, stratified by seat count, score gap and round.

## Development

- `npm run dev` watches the Node server. Refresh the page for client edits.
- `npm test` runs rule, simulation and complete-game tests, including independent two-trick enumeration and a ten-client WebSocket game on an ephemeral loopback port. Allow about 25 seconds.
- `game.js` owns authoritative game state and decision snapshots. `server.js` owns rooms, CPU timing, broadcasts and reconnects.
- `public/strategy.js` implements the play policy, `public/endgame.js` searches small endings and `public/bidding.js` loads the trained bidder. `bot-worker.js` handles live Hard decisions. Training and evaluation live in `scripts/`.
- `public/rules.js` and `public/model.js` are shared by browsers and Node. `public/worker.js` runs analysis off the page thread. `public/app.js`, `public/coach.js`, `public/icons.js`, `public/index.html` and `public/style.css` implement the table and review.

## Assets

- Card faces from [Austin Gabriel’s public domain deck](https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards), CC0.
- Animal avatars from [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji), [MIT](public/avatars/LICENSE).
- Manrope and Source Serif 4 are served from local Fontsource packages under the SIL Open Font License. The game uses its own mark, card backs and felt pattern.
