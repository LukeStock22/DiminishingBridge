import { gameOdds, oddsMoments, oddsOrder } from './game-odds.js'
self.onmessage = ({ data: { history, results } }) => {
  const moments = oddsMoments(history, results)
  const evaluate = gameOdds(history, results)
  for (const id of oddsOrder(moments)) self.postMessage({ id, odds: evaluate(moments[id]) })
}
