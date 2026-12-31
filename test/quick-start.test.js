import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceLevels, setupText } from '../public/quick-start.js'

const levels = ['Easy', 'Medium', 'Hard']
test('quick start uses the chosen CPUs and falls back to the standard three', () => {
  assert.deepEqual(practiceLevels(undefined, levels), ['Medium', 'Hard', 'Easy'])
  assert.deepEqual(practiceLevels({ count: 4, level: 'Mixed' }, levels), ['Medium', 'Hard', 'Easy', 'Medium'])
  assert.deepEqual(practiceLevels({ count: 2, level: 'Hard' }, levels), ['Hard', 'Hard'])
  for (const count of [0, 10, 1.5, '3', null]) assert.equal(practiceLevels({ count, level: 'Easy' }, levels).length, 3)
  assert.deepEqual(practiceLevels({ count: 1, level: '__proto__' }, levels), ['Medium'])
})
test('the home button describes the setup', () => {
  assert.equal(setupText({ count: 3, level: 'Mixed' }), 'You against 3 CPUs')
  assert.equal(setupText({ count: 1, level: 'Hard' }), 'You against 1 Hard CPU')
  assert.equal(setupText({ count: 1, level: '<b>' }), 'You against 1 CPU')
})

test('the lobby keeps the chosen CPU type when it is redrawn', async () => {
  const { readFile } = await import('node:fs/promises')
  const app = await readFile(new URL('../public/app.js', import.meta.url), 'utf8')
  assert.match(app, /level === cpuLevel \? 'selected' : ''/)
  assert.match(app, /id="profile-hint">\$\{cpuProfiles\[cpuLevel\]\}/)
  assert.match(app, /cpuLevel = event\.target\.value/)
})
