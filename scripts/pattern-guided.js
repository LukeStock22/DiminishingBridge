import { seeded, createSearch, futureScores, hardSearch } from '../public/model.js'
import { legal } from '../public/rules.js'
import { sample, ctx } from './observed-tasks.js'
import { reference, specialist } from './rollout-study.js'
import { actionGroup } from './connected-actions.js'
const loaded = new Map()

// Match the focused Hard budget. Reserve a slot only on the first cut.
// The specialist can be eliminated later and never sets the final score.
export function focused(v, key, reserve, budget = v.size > 8 ? 1024 : 2048) {
  const levels = v.calls.map(() => null),
    rng = seeded(key),
    s = createSearch(v, levels, rng)
  if (s.warmup) for (let t = 0; t < Math.min(budget, 512); t++) s.warmup()
  const stages = Math.ceil(Math.log2(s.choices)),
    total = s.choices * budget
  let work = 0,
    left = s.choices,
    step = 1,
    deals = 0,
    protectedPick = false
  while (work < total) {
    s.add(futureScores(v.size, levels, rng))
    work += left
    if (++deals >= 16 && step < stages && work / total >= step / stages) {
      left = Math.ceil(s.choices / 2 ** step)
      const protect = step === 1 && reserve !== undefined
      if (protect)
        protectedPick = !s
          .results()
          .rows.slice(0, left)
          .some((x) => x.action === reserve)
      s.keep(left, protect ? [reserve] : [])
      step++
    }
  }
  return { action: s.results().rows[0].action, work, protectedPick }
}
export function eligible(n, seed, guided) {
  for (let i = 0; i < 500; i++) {
    const game = sample(n, seed + Math.imul(i, 815173), true)
    const { v } = game
    if (legal(v.hand, v.trick).length >= (guided ? 3 : 2) && (!guided || v.hand.length <= 8)) return game
  }
  throw Error('No eligible decision')
}
export function guided(state, n, seed, rate, i, start, budget) {
  const { v, g } = eligible(n, seed, true)
  if (!loaded.has(n)) loaded.set(n, specialist(n))
  const proposal = loaded.get(n)(v.hand, v.trick, ctx(v), v.scores, v.size)
  const key = seed ^ 331654
  const base = hardSearch(
    v,
    v.calls.map(() => null),
    { focus: true, random: seeded(key), budget },
  )
  const test = focused(v, key, proposal, budget)
  const changed = base.action !== test.action
  if (changed && !test.protectedPick) throw Error('Unmatched search')
  const cardSet = new Set(v.hand),
    removed = new Set(v.played.map((p) => p.card))
  const same = actionGroup(base.action, cardSet, removed) === actionGroup(test.action, cardSet, removed)
  const outcomes = changed ? reference(g, v, [base.action, test.action], seed, 1024) : null
  const delta = changed ? (outcomes[1].wins - outcomes[0].wins) / 1024 : 0
  return {
    strata: ['left' + v.hand.length],
    rescued: +test.protectedPick,
    changed: +changed,
    distinct: +!same,
    delta,
    groupDelta: same ? 0 : delta,
  }
}
