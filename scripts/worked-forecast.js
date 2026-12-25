import { playGame } from './value-games.js'
import { forecast, rank } from './value-search.js'
import second from '../public/value-v2.js'
import { displayShares, validationShare } from './table-evidence.js'
import { label } from '../public/rules.js'

let position
playGame(951001, null, (v) => {
  if (v.size === 4 && v.phase === 'call') position = v
})
console.log({ hand: position.hand.map(label), scores: position.scores })
for (const budget of [384, 10000, 100000]) {
  const rows = forecast(position, budget, 728341, false, undefined, [], second, true)
  const choices = rows.map((r) => ({
    bid: r.action,
    mc: r.equity[0],
    v2: r.value[0],
    blend: displayShares(r.equity, r.value, validationShare)[0],
    exact: r.exact,
  }))
  console.log(
    JSON.stringify({ budget, simulation: rows[0].action, value: rank(rows, 0, 'value'), choices }),
  )
}
