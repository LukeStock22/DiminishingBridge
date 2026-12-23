import { legal } from './rules.js'

// Each root move has its own public action history. A node never keys on a
// sampled opponent hand, a dead card or a simulated future score.
export function informationTree(me, limit = 4096) {
  const nodes = new Map()
  let revisits = 0
  function path(root, weight, train) {
    let key = String(root),
      depth = 0
    const visits = []
    return {
      observe(card) {
        key += ',' + card
      },
      choose(hand, trick, ctx, fallback) {
        if (ctx.seat !== me || ++depth > 2) return fallback()
        const options = legal(hand, trick)
        if (options.length < 2) return options[0]
        let node = nodes.get(key)
        if (!node) {
          if (!train || nodes.size >= limit) return fallback()
          node = { n: 0, arms: options.map((card) => ({ card, n: 0, value: 0, weight: 0 })) }
          nodes.set(key, node)
        }
        if (!train && node.n < options.length * 8) return fallback()
        if (!train) revisits++
        const bonus = Math.log(node.n + 1)
        let best,
          high = -Infinity
        for (const arm of node.arms) {
          const score = arm.n
            ? arm.value / arm.weight + (train ? Math.sqrt((1.4 * bonus) / arm.n) : 0)
            : Infinity
          if (score > high) {
            best = arm
            high = score
          }
        }
        if (train) visits.push([node, best])
        return best.card
      },
      update(value) {
        for (const [node, arm] of visits) {
          node.n++
          arm.n++
          arm.value += weight * value
          arm.weight += weight
        }
      },
    }
  }
  return { path, stats: () => ({ nodes: nodes.size, revisits }) }
}
