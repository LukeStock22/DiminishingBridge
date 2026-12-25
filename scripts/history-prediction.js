import { beats, rank, suit, winner } from '../public/rules.js'
import { style } from '../public/opponents.js'

// All predictors are public before the card. Never inspect the actor's hand.
export function indicators(v) {
  const { me, calls, won, trick, size, profiles } = v
  const p = profiles[me],
    s = style(p)
  const need = Math.sign(calls[me] - won[me])
  const hit = (p.exact + 2) / (p.rounds + 4)
  const out = {
    hit: [
      [calls.length, Math.ceil(size / 3), Math.min(3, calls[me])],
      [Math.floor(hit * 4), Math.floor(s.strong * 3)],
    ],
  }
  if (trick.length) {
    const best = winner(trick).card
    if (!need)
      out.push = [
        [
          Number(suit(best) === 3),
          Math.floor(rank(best) / 4),
          Number(trick.length === calls.length - 1),
        ],
        [Math.min(3, Math.floor(s.push * 8)), Math.floor(hit * 4)],
      ]
    const led = suit(trick[0].card)
    if (led !== 3) {
      let voidSeen = false
      for (let i = 0; i < v.played.length; i += calls.length) {
        if (
          suit(v.played[i].card) === led &&
          suit(v.played.slice(i, i + calls.length).find((c) => c.seat === me).card) !== led
        )
          voidSeen = true
      }
      out.ruff = [
        [need, Number(voidSeen), Number(suit(best) === 3), Math.ceil(size / 4)],
        [Math.min(3, Math.floor(s.ruff * 4)), Math.floor(hit * 4)],
      ]
    }
  }
  return out
}

export function observeAction(v, action, records) {
  const events = indicators(v)
  for (const [name, [base, history]] of Object.entries(events)) {
    if (records[name]) continue
    const outcome =
      name === 'hit'
        ? null
        : name === 'push'
          ? Number(beats(action, winner(v.trick).card))
          : Number(suit(action) === 3)
    records[name] = {
      base: name + '/' + base.join(','),
      personal: name + '/' + base.join('/') + '|' + history.join(','),
      outcome,
    }
  }
}
export function estimate(counts, { base, personal }, prior = 25) {
  const [a, n] = counts[base] ?? [0, 0]
  const pooled = (a + 1) / (n + 2)
  const [b, m] = counts[personal] ?? [0, 0]
  return [pooled, (b + prior * pooled) / (m + prior)]
}
