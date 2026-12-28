import { readFileSync } from 'node:fs'
import { withForecast } from '../public/forecast.js'
import { equity } from '../public/game-value.js'
import v2 from '../public/value-v2.js'
import { share } from '../public/dynamic-share.js'
import weights from '../public/dynamic-weights.js'
import counts from '../public/table-counts.js'
import { mixedChance, displayShares } from '../public/table-evidence.js'
import { createSearch, seeded, futureScores } from '../public/model.js'
import { network, brier, loss } from './observed-net.js'
import { boardInputs } from './observed-extra.js'
import { playGame } from './value-games.js'

const frozen = JSON.parse(
  readFileSync(new URL('../research/observed-v1/value-shared.json', import.meta.url)),
)
export function blend(state, n, seed, rate, i, start, budget = 384, identity = false) {
  const size = 4 + (Math.floor(i / 4) % 5),
    bid = !!(Math.floor(i / 20) % 2),
    balanced = !!(Math.floor(i / 40) % 2)
  let view, action
  const y = playGame(
    start + i,
    null,
    (v, a) => {
      if (v.size === size && v.played.length === 0 && (v.phase === 'call') === bid) {
        view = v
        action = a
      }
    },
    balanced,
    undefined,
    n,
  )
  const seats = view.calls.map(() => null),
    scores = seats.map(() => 0),
    cache = new Map()
  const net = network({ 'value-shared': frozen }, 'value', n, 'shared', 21)
  let mass = 0
  const search = createSearch(view, seats, seeded(seed ^ 3175), action)
  // Tap the identical weighted round endings used by the live display.
  const both = withForecast(view, seats, {
    ...search,
    add(f, train, trial, observe) {
      search.add(f, train, trial, (a, standing, w) => {
        observe(a, standing, w)
        const key = standing.join(',')
        let p = cache.get(key)
        if (!p) {
          const baseline = equity(standing, view.profiles, size - 1, v2.weights)
          p = identity
            ? baseline
            : net(
                boardInputs(standing, view.profiles, size - 1),
                baseline.map((x) => Math.log(Math.max(1e-12, x))),
              )
          cache.set(key, p)
        }
        mass += w
        for (let j = 0; j < n; j++) scores[j] += p[j] * w
      })
    },
  })
  const random = seeded(seed ^ 81245)
  if (both.warmup) for (let t = 0; t < Math.min(1024, budget); t++) both.warmup()
  for (let t = 0; t < budget; t++) both.add(futureScores(size, seats, random))
  const row = both.results().rows[0]
  const second = scores.map((x) => x / mass)
  const alpha = share(
    { equity: row.equity, second, bid, p: mixedChance(view.profiles, counts), size, trials: budget },
    weights,
  )
  const base = row.forecast.equity,
    alt = displayShares(row.equity, second, alpha)
  const live = brier(base, y),
    model = brier(alt, y)
  return {
    live,
    model,
    brierDelta: model - live,
    lossDelta: loss(alt, y) - loss(base, y),
    actorDelta: (alt[0] - Number(y === 0)) ** 2 - (base[0] - Number(y === 0)) ** 2,
  }
}

export function deep(state, n, seed, rate, i, start) {
  return blend(state, n, seed, rate, i, start, 100000)
}
