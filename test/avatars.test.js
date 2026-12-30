import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { cpuNames } from '../cpu-names.js'
import { cpuIcon, iconFor, playerIcons } from '../public/avatars.js'

const exists = (src) => readFile(new URL('../public' + src, import.meta.url))

test('every CPU name has its own icon', async () => {
  const sources = new Set()
  for (const name of Object.values(cpuNames).flat()) {
    const { src, color } = cpuIcon(name)
    assert.match(color, /^#[0-9a-f]{6}$/)
    await exists(src)
    sources.add(src)
  }
  assert.equal(sources.size, Object.values(cpuNames).flat().length)
})

test('player icons exist, are unique, and saved positions keep their animal', async () => {
  const first = ['lion', 'fox', 'owl', 'bear', 'panda', 'tiger', 'frog', 'koala', 'rabbit', 'wolf']
  assert.deepEqual(playerIcons.slice(0, 10).map((p) => p.id), first)
  assert.equal(new Set(playerIcons.map((p) => p.id)).size, playerIcons.length)
  for (const { src } of playerIcons) await exists(src)
  // The full-screen reactions need to know where every animal's face is.
  const reactions = await exists('/reactions.js')
  for (const { id } of playerIcons) assert.match(String(reactions), new RegExp(`^  '?${id}'?: \\{ eyes`, 'm'))
})

test('a person with a CPU name keeps their own icon, and an unnamed CPU keeps the one it was given', () => {
  assert.equal(iconFor({ name: 'Otto', avatar: 3 }).id, 'bear')
  assert.match(iconFor({ name: 'Otto', avatar: 3, level: 'Bold' }).src, /cpu-otto/)
  assert.equal(iconFor({ name: 'CPU 1', avatar: 1, level: 'Hard' }).id, 'fox')
  assert.equal(iconFor({ name: 'constructor', avatar: 1, level: 'Hard' }).id, 'fox')
})
