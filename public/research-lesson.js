// Same three-card lead as the live card inspector. The training encoder
// is verified against this worked example by the research test.
export const extraInputs = [
  ['Excess calls per player', 'Four tricks called for three available → 1 ÷ 4', 1 / 4],
  ['Unclaimed tricks per player', 'Everyone together called more than three → 0 ÷ 4', 0],
  ['Extra demand per trick', 'Count only attainable needs, then (4 − 3) ÷ 3', 1 / 3],
  ['Rivals already at their target', 'Only North called zero → 1 ÷ 3', 1 / 3],
  ['Rivals already above target', 'Nobody has won yet → 0 ÷ 3', 0],
  ['Rivals who cannot catch up', 'Nobody needs more than three → 0 ÷ 3', 0],
  ['Rivals who must win every trick', 'Nobody needs all three → 0 ÷ 3', 0],
  ['Rivals still to play who want wins', 'West and East need one each → 2 ÷ 3', 2 / 3],
  ['Overtake someone needing one', 'You lead, so there is nobody to overtake', 0],
  ['Leave someone on target winning', 'There was no earlier play', 0],
  ['Top spades kept per trick left', 'No consecutive winning spades remain in your hand → 0 ÷ 3', 0],
  ['Top spades kept while leading', '8♠ leads, but you keep no top spades', 0],
  [
    'Later rounds as a share of the starting maximum',
    'Two rounds after this one out of twelve possible → 2 ÷ 12',
    2 / 12,
  ],
  ['Your lead over the strongest rival', '(80 − 90) ÷ 20', -0.5],
  ['Rivals tied or ahead', 'West and East → 2 ÷ 3', 2 / 3],
  ['Current trick leader’s score advantage', 'No earlier play, so use zero', 0],
  ['Current trick leader is a top rival', 'No earlier play', 0],
  ['Your score lead when taking the trick so far', '8♠ leads provisionally → −0.5 × 1', -0.5],
  ['Threat from denying a rival their last needed win', 'No rival is winning yet', 0],
  ['Threat from leaving an on-target rival winning', 'No rival is winning yet', 0],
]

export function researchLesson() {
  return `<details><summary>What are we testing? · Offline experiments</summary>
  <p><b>New bidder.</b> We gave the existing bidder another 250,000 deals. For each deal we changed only its bid, picked the opening leader again and replayed the round with newer card strategies. It sees the same 35 inputs above. Other players’ sealed bids stay hidden. In two four-player tests it hit about six more calls per thousand rounds. We still can’t tell whether it wins more games.</p>
  <p><b>Reading opponents.</b> Suppose West threw away a diamond. For each possible hand, we ask whether West had another legal choice and whether our usual strategies would also pick that diamond. Hands that explain the play get more influence. A forced play adds no evidence about preferences.</p>
  <p><b>Checking the odds.</b> If players given a 30% chance win about 30 times in 100 similar games, that forecast is well calibrated. We’re testing small adjustments based on past public calls and results. All players’ chances are then divided by their sum so they still add up to 100%. This helped in 3,072 simulated games. We have yet to verify it against human play.</p>
  <p><b>Playing for the whole game.</b> A player just ahead of you missing a ten-point bonus can matter more than earning one extra trick. We compare two plays against the same future deals and record how often each wins the game. Tests so far have not shown a clear advantage over the live card network.</p>
  <details><summary>See all extra inputs for the 44- and 52-input models</summary>
  <p>Choose Card network and 8♠ above for inputs 1–32. For this example you lead from 8♠ A♣ 2♣. In order, You, West, North and East called 2, 1, 0 and 1. Nobody has won a trick. Scores are 80, 90, 70 and 85.</p>
  <p>Both experiments add 33–44. Only the whole-game experiment adds 45–52. Score differences are divided by 20 and limited to −1 through 1. A yes is 1, a no is 0.</p>
  <ol start="33">${extraInputs.map(([name, example, value], i) => `<li><b>${name}</b><br>${example}<br><code>x[${i + 32}] = ${value}</code></li>`).join('')}</ol>
  </details></details>`
}
