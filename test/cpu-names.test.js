import test from 'node:test'
import assert from 'node:assert/strict'
import { cpuName, cpuNames } from '../cpu-names.js'
import { cpuProfiles } from '../public/opponents.js'

test('every CPU type has enough short names of its own to fill a table', () => {
  for (const level of Object.keys(cpuProfiles)) assert.ok(cpuNames[level], level)
  const all = Object.values(cpuNames).flat()
  assert.equal(new Set(all.map((name) => name.toLowerCase())).size, all.length)
  for (const names of Object.values(cpuNames)) assert.ok(names.length >= 9)
  for (const name of all) assert.ok(name.length <= 6, name)
})

test('each name of the type not yet at the table can be drawn, once per draw', () => {
  const drawn = (...taken) => {
    const players = taken.map((name) => ({ name }))
    let size
    cpuName('Easy', players, (n) => (size = n) - 1)
    return Array.from({ length: size }, (_, i) => cpuName('Easy', players, () => i))
  }
  assert.deepEqual(drawn('Sam'), cpuNames.Easy)
  assert.deepEqual(drawn('Sam', 'Teddy', ' LUNA '), cpuNames.Easy.slice(2))
})

test('CPUs at a full table of one type never share a name, even when a person has one', () => {
  for (const level of Object.keys(cpuNames)) {
    for (const person of ['Sam', ...cpuNames[level]]) {
      const table = [{ name: person }]
      while (table.length < 10) table.push({ level, name: cpuName(level, table, (n) => n - 1) })
      const names = table.slice(1).map((p) => p.name)
      assert.equal(new Set(names).size, 9, names.join())
      for (const name of names) assert.ok(cpuNames[level].includes(name))
      if (person === 'Sam' || cpuNames[level].length > 9) assert.ok(!names.includes(person))
    }
  }
})
