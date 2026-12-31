import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { cpuName, cpuNames } from '../cpu-names.js'
import { cpuIcon, findIcons, iconFor, iconTaken, playerIcons } from '../public/avatars.js'
import { faceOf } from '../public/faces.js'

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
  for (const { id, group } of playerIcons)
    if (group === 'Animals' && first.concat(playerIcons.slice(10, 74).map((p) => p.id)).includes(id)) assert.match(String(reactions), new RegExp(`^  '?${id}'?: \\{ eyes`, 'm'))
    else for (const n of [...faceOf(id).eyes, ...faceOf(id).nose]) assert(n > -0.05 && n < 1.05, id)
})

test('a person with a CPU name keeps their own icon, and an unnamed CPU keeps the one it was given', () => {
  assert.equal(iconFor({ name: 'Otto', avatar: 3 }).id, 'bear')
  assert.match(iconFor({ name: 'Otto', avatar: 3, level: 'Bold' }).src, /cpu-otto/)
  assert.equal(iconFor({ name: 'CPU 1', avatar: 1, level: 'Hard' }).id, 'fox')
  assert.equal(iconFor({ name: 'constructor', avatar: 1, level: 'Hard' }).id, 'fox')
})

const at = (id) => playerIcons.findIndex((p) => p.id === id)

test('a CPU icon is free for people only while that CPU is not at the table', () => {
  const sage = at('cpu-sage')
  assert.equal(iconTaken(sage, [{ name: 'Ann', avatar: 0 }, { name: 'Otto', level: 'Bold', avatar: 1 }], 0), false)
  assert.equal(iconTaken(sage, [{ name: 'Ann', avatar: 0 }, { name: 'Sage', level: 'Cautious', avatar: 1 }], 0), true)
  // Its owner sees it as chosen, others as taken. A person named Sage does not block it.
  assert.equal(iconTaken(sage, [{ name: 'Ann', avatar: sage }, { name: 'Sage', avatar: 1 }], 0), false)
  assert.equal(iconTaken(sage, [{ name: 'Ann', avatar: sage }, { name: 'Sage', avatar: 1 }], 1), true)
})

test('a new CPU never gets the name of an icon that a person has', () => {
  const people = [{ name: 'Ann', avatar: at('cpu-sage') }]
  for (let i = 0; i < 20; i++) assert.notEqual(cpuName('Cautious', people, (n) => i % n), 'Sage')
})

test('icons are found by keyword, and every icon has several', () => {
  const ids = (text, group) => findIcons(text, group).map((i) => playerIcons[i].id)
  assert(ids('seattle').includes('orca'))
  assert(ids('Poland').includes('polish-eagle'))
  assert(ids('stocks').includes('bull-market') && ids('stock down').includes('bear-market'))
  assert.deepEqual(ids('chicago pizza'), ['deep-dish'])
  assert.deepEqual(ids('no such icon'), [])
  assert.equal(ids().length, playerIcons.length)
  assert.equal(ids('', 'CPUs').length, Object.values(cpuNames).flat().length)
  for (const { id, words } of playerIcons) assert(words.split(' ').length >= 2, id)
})
