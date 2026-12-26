// How often each quick CPU type bids, wins and hits its bid at a table of Medium. node scripts/cpu-bids.js
import { Game } from '../game.js'
import { botMove, seeded } from '../public/model.js'
// Per round: average bid, tricks won, exact rate, for hero type at seat 0 among Medium
for (const n of [4, 6, 8]) for (const t of ['Medium', 'Cautious', 'Easy', 'Bold', 'Random']) {
  let bid = 0, won = 0, exact = 0, over = 0, r = 0
  for (let s = 0; s < 1500; s++) { const g = new Game(n, seeded(s + 5e8)), R = seeded(s)
    while (g.phase !== 'over') { if (g.phase === 'trick') { g.collect(); continue }
      if (g.phase === 'round') { bid += g.calls[0]; won += g.won[0]; exact += g.calls[0] === g.won[0]; over += g.won[0] > g.calls[0]; r++; g.nextRound(); if (g.count < n) break; continue }
      const c = g.phase === 'call', seat = c ? g.calls.indexOf(null) : g.turn, v = g.view(seat), a = botMove(v, v.calls.map((_, i) => i ? 'Medium' : t), R); c ? g.call(seat, a) : g.play(seat, a) } }
  console.log(n, t, 'bid', (bid / r).toFixed(2), 'won', (won / r).toFixed(2), 'exact', (100 * exact / r).toFixed(1) + '%', 'won more than bid', (100 * over / r).toFixed(1) + '%') }
