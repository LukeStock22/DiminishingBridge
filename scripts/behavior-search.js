import { readFileSync } from 'node:fs'
import { style } from '../public/opponents.js'
import { indicators, estimate } from './history-prediction.js'

const counts = JSON.parse(readFileSync(new URL('../research/history-fit-confirm.json', import.meta.url)))
// Standardize each behavior group against the situation-only rate for the
// same public contexts. A ruff rate on all leads is not a rate when void.
const lift = new Map()
for (const [personal, [, n]] of Object.entries(counts)) {
  if (!personal.includes('|')) continue
  const [context, bin] = personal.split('|')
  const [event, ...fields] = context.split('/')
  if (event === 'hit') continue
  const base = event + '/' + fields.join(',')
  const [p, q] = estimate(counts, { base, personal }, event === 'push' ? 100 : 25)
  const key = event + '/' + bin
  const entry = lift.get(key) ?? [0, 0]
  entry[0] += n * p
  entry[1] += n * q
  lift.set(key, entry)
}
function scale(p, key) {
  const [expected, actual] = lift.get(key) ?? [1, 1]
  return Math.max(0.03, Math.min(0.97, p * Math.sqrt(actual / expected)))
}
export function calibratedProfile(view, seat) {
  const profile = view.profiles[seat]
  const raw = style(profile)
  if (seat === view.me || view.phase !== 'play') return raw
  const [context, history] = indicators({ ...view, me: seat, trick: [] }).hit
  const [p, q] = estimate(counts, {
    base: 'hit/' + context.join(','),
    personal: 'hit/' + context.join('/') + '|' + history.join(','),
  })
  const accuracy = history[0]
  return {
    ...raw,
    strong: Math.max(0.05, Math.min(0.95, raw.strong + 0.5 * (q - p))),
    push: scale(raw.push, 'push/' + Math.min(3, Math.floor(raw.push * 8))),
    ruff: scale(raw.ruff, 'ruff/' + Math.min(3, Math.floor(raw.ruff * 4)) + ',' + accuracy),
  }
}
