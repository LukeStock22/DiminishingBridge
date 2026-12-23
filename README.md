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

1. Draw possible unseen deals. When a player fails to follow suit, exclude that suit from their remaining hand. Weight feasible suit counts by the number of ways to complete the constrained hands. Randomly fill unconstrained hands, leaving all additional cards out of play.
2. Compare each legal action on paired samples. Finish each trick and round with a policy that considers the lead, trumps, suit length, rank and outstanding calls. Easy players sometimes play randomly. Medium uses this policy directly. Hard chooses the highest simulated round score with a smaller rollout budget than the browser.
3. Simulate later deals independently and reuse their scores across the candidate actions. Report the frequency of an exact call, expected round points and the chance of finishing first. Split projected ties equally as an approximation to fresh playoffs. The game itself plays every playoff.
4. Rank decisions separately by expected round points and game win probability. Review compares the action taken with the highest estimate for each objective. A gap in pp means percentage points.

These are experimental Monte Carlo estimates, not solved probabilities. The model assumes plausible continuations for humans and approximates Hard with Medium during rollouts. Opponents' revealed calls influence future play but do not yet reweight hidden deals. Outcomes of different actions can be very close. The worker previews 48 simulations and refines to 240–1,200 depending on deal size. Sampling error and imperfect strategy can change the rankings, even with every card visible.

To increase confidence, first verify short endgames against exhaustive deal enumeration under fixed policies. Then measure calibration and decision quality against held-out games and compare policies in paired self-play tournaments. A learned policy can be evaluated against this baseline before being used for recommendations.

## Development

- `npm run dev` watches the Node server. Refresh the page for client edits.
- `npm test` runs rule, simulation and complete-game tests, including a ten-client WebSocket game on an ephemeral loopback port. Allow about 25 seconds.
- `game.js` owns authoritative game state and decision snapshots. `server.js` owns rooms, CPU timing, broadcasts and reconnects.
- `public/rules.js` and `public/model.js` are shared by browsers and Node. `public/worker.js` runs analysis off the page thread. `public/app.js`, `public/coach.js`, `public/icons.js`, `public/index.html` and `public/style.css` implement the table and review.

## Assets

- Card faces from [Austin Gabriel’s public domain deck](https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards), CC0.
- Animal avatars from [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji), [MIT](public/avatars/LICENSE).
- Manrope and Source Serif 4 are served from local Fontsource packages under the SIL Open Font License. The game uses its own mark, card backs and felt pattern.
