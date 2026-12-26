import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} })
globalThis.document ??= { addEventListener() {} }
const { lesson, order, topics } = await import('../public/guide.js')
const { createRun, credit, dots } = await import('../public/hand-walk.js')

test('every chapter opens, and the links from live analysis have a target', () => {
  assert.equal(new Set(order).size, order.length)
  for (const name of order) {
    assert.doesNotMatch(lesson(name, false), /all hands/i, name)
    const html = lesson(name)
    assert.doesNotMatch(html, /undefined|NaN/, name)
    assert.equal(html.match(/<details/g)?.length, html.match(/<\/details>/g)?.length, name)
  }
  for (const id of Object.values(topics)) assert.ok(lesson('The numbers').includes(`id="${id}"`), id)
})

test('the example hand counts the same games it shows', () => {
  const run = createRun()
  while (run.warmup());
  for (let i = 0; i < dots; i++) run.add()
  assert.equal(run.trials.length, dots)
  for (const row of run.results()) {
    let sum = 0, mass = 0
    for (const { paths } of run.trials) {
      const { weight, scores } = paths.find(({ action }) => action === row.action)
      sum += weight * credit(scores)
      mass += weight
    }
    assert.ok(Math.abs(sum / mass - row.win) < 1e-9)
  }
})

test('only the creator reads about All hands', () => {
  const mentions = order.filter((name) => /all hands/i.test(lesson(name, true)))
  assert.ok(mentions.includes('Deal lab') && mentions.includes('Dynamic odds'))
  // The rest of that chapter stays for everyone.
  assert.match(lesson('Deal lab', false), /Sealed bids stay hidden and CPU settings are ignored/)
})
