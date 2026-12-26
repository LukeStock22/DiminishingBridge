import { createSearch, simulateRounds, seeded } from './model.js'
import { emptyProfile } from './opponents.js'
import { deck, label, points, winner } from './rules.js'

const seats = ['You', 'West', 'North', 'East']
const view = {
  profiles: seats.map(emptyProfile),
  phase: 'play',
  size: 3,
  me: 0,
  turn: 0,
  hand: [45, 13],
  trick: [],
  played: [38, 0, 29, 32].map((card, seat) => ({ card, seat })),
  scores: [80, 81, 75, 78],
  calls: [2, 1, 1, 0],
  won: [1, 0, 0, 0],
}

export function traceTrial(seed = 57) {
  const later = [],
    paths = []
  const future = simulateRounds(2, 1, 4, seeded(999), (r) => later.push(r))
  const search = createSearch(view, seats, seeded(seed))
  search.add(future, false, (path) => paths.push(path))
  const known = new Set([...paths[0].hands.flat(), ...view.played.map((p) => p.card)])
  return { view, later, future, paths, dead: deck.filter((c) => !known.has(c)) }
}

const list = (values) => values.join(' · ')
const cards = (hand) => hand.map(label).join(' ')
const policy = (neural) => (neural ? 'Network' : 'Formula')
const earned = (r) => r.won.map((w, i) => points(r.calls[i], w))

export function trialLesson() {
  const { paths, later, dead, future } = traceTrial()
  const { hands, neural, weight } = paths[0]
  return `<details><summary>See one real trial · 8♠ or 2♣?</summary>
    <p>This example runs live analysis on a fixed practice position. Numbers always run in order of You · West · North · East.</p>
    <h4>1 · Freeze the facts</h4>
    <p>Scores ${list(view.scores)}. Calls ${list(view.calls)}. First trick, in order, was A♥ 2♦ 5♥ 8♥. You won and need one more win from 8♠ and 2♣.</p>
    <p><b>Observed void</b> · West discarded 2♦ on a heart lead. Following suit is mandatory, so West has no hearts left this round. A low heart would give no such proof.</p>
    <h4>2 · Fill the unknown slots</h4>
    <p>Remove your two cards and four exposed plays. Of 46 unseen cards, give each rival two and set 40 aside. West can only draw from the 36 unseen non-hearts. With multiple voids, each possible suit split is weighted by how many legal assignments it permits.</p>
    <table><thead><tr><th>Seat</th><th>Sample</th><th>Policy</th></tr></thead><tbody>${hands.map((h, i) => `<tr><td>${seats[i]}</td><td>${cards(h)}</td><td>${policy(neural[i])}</td></tr>`).join('')}</tbody></table>
    <details><summary>See all 40 dead cards</summary><p>${cards(dead)}</p></details>
    <h4>3 · Weigh the evidence</h4>
    <p>Restore each rival’s first play to estimate their original bid. Discount mismatches and unlikely voluntary replies. This layout gets weight ${weight.toFixed(6)} for both choices. That is a relative vote, not the probability of this deal.</p>
    <details><summary>Calculate this vote</summary>
    <p>Start all profiles at their neutral prior for illustration. For West, North and East, the formula suggests [1, 1, 2] and the bidder suggests [0, 0, 2]. Their equal blend is [0.5, 0.5, 2]. Actual calls [1, 1, 0] give errors [0.5, 0.5, −2].</p>
    <p>Each error d contributes 1 / (1 + (d / 1.5)²). Multiply 0.9 × 0.9 × 0.36 = 0.2916.</p>
    <p>West could have trumped A♥ with 6♠ but discarded 2♦. The assumed ruff rate in this situation is 0.4 + 0.55 × 0.5 = 0.675. North and East had to follow hearts. The evidence factor is √(1 − 0.675) ≈ 0.5701. Multiply by 0.2916 to get the vote. These likelihoods are modeling assumptions.</p></details>
    <p>This example starts with neutral style estimates. The engine draws each seat’s policy once and reuses it for both leads. The two remaining cards and 40 unknown dead cards rule out a complete known layout. Two cards also fall below the three-card threshold for follow-up learning.</p>
    <h4>4 · Share the future</h4>
    <p>The next two rounds reshuffle. Draw them once for both leads. Each future round uses one policy across all seats.</p>
    ${later.map((r) => `<p><b>${r.size} per player · ${policy(r.neural)}</b><br>Calls ${list(r.calls)}<br>Won ${list(r.won)}<br>Points ${list(earned(r))}</p>`).join('')}
    <p>Total added later · ${list(future)}</p>
    <h4>5 · Replay the current round twice</h4>
    <p>Start each branch with the same hands and random seed. Each player uses only their cards and public information. The winner leads next.</p>
    ${paths
      .map(
        (
          r,
        ) => `<h4>Lead ${label(r.action)}</h4>${r.tricks.map((t, i) => `<p>Trick ${i + 2} · ${t.map((p) => seats[p.seat] + ' ' + label(p.card)).join(' → ')}<br><b>${seats[winner(t).seat]} won</b></p>`).join('')}
    <p>Tricks ${list(r.won)}<br>Round points ${list(earned(r))}<br>Starting + round + later<br><b>Final scores ${list(r.scores)}</b></p>`,
      )
      .join('')}
    <h4>6 · Add one vote</h4>
    <p>With 8♠ you hit two and win the game. Add ${weight.toFixed(6)} to each success total and 12 times that weight to the points total. With 2♣ you miss and lose. Add zero success and one times the weight for points. Both denominators grow by the same weight.</p>
    <p>Repeat with new layouts and continuations. Divide each total by accumulated weight. One example cannot establish which lead is usually better. A tie for first splits win credit equally in the forecast.</p>
    <small>Reproduce with deal seed 57 and future seed 999. A bidding trial also predicts sealed calls and reselects the leader for each bid.</small></details>`
}
