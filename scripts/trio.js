import { specialist } from './rollout-study.js'
import { createSearch, seeded } from '../public/model.js'
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

export const root = resolve(process.env.TRIO_DATA || 'experiments/trio-v1')
export const config = {
  calibration: 50000,
  screen: 10000,
  confirmation: 100000,
  block: 2000,
  version: 1,
}
const policies = new Map()
export function methods(view) {
  const seats = view.calls.length
  if (!policies.has(seats)) policies.set(seats, specialist(seats))
  const pick = policies.get(seats)
  function all(hand, pile, ctx, scores, size) {
    if (hand.length >= 3 && hand.length <= 8) return pick(hand, pile, ctx, scores, size)
  }
  function personal(hand, pile, ctx, scores, size) {
    if (ctx.seat === view.me) return all(hand, pile, ctx, scores, size)
  }
  return [undefined, all, personal]
}
export function search(view, random, fn, action) {
  return createSearch(
    view,
    view.calls.map(() => null),
    random,
    action,
    undefined,
    undefined,
    undefined,
    fn,
  )
}
export function pathFor(kind, i) {
  return resolve(root, kind, String(Math.floor(i / 1000)), i + '.json')
}
export function save(kind, i, record) {
  const file = pathFor(kind, i)
  mkdirSync(resolve(file, '..'), { recursive: true })
  const tmp = file + '.' + process.pid + '.tmp'
  writeFileSync(tmp, JSON.stringify({ ...record, kind, i, version: config.version }), { flush: true })
  renameSync(tmp, file)
}
export function load(kind, i) {
  const path = pathFor(kind, i)
  if (!existsSync(path)) return null
  const r = JSON.parse(readFileSync(path))
  assert(r.kind === kind && r.i === i && r.version === config.version, 'Mismatched checkpoint')
  return r
}
