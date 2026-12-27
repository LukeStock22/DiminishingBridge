// Each CPU type's own names, all short enough for the player bubbles on a phone.
export const cpuNames = {
  Easy: ['Teddy', 'Luna', 'Pip', 'Bruno', 'Byte', 'Echo', 'Lyngby', 'Nimbus', 'Milo'],
  Random: ['Glitch', 'Quark', 'Loki', 'Yeti', 'Shank', 'Lotto', 'Remy', 'Kublai', 'Puck'],
  Medium: ['Terra', 'Felix', 'Netto', 'Orion', 'Tamar', 'Trajan', 'Hugo', 'Ashoka', 'Sejong', 'Philip', 'Nzinga'],
  Cautious: ['Marnus', 'Atlas', 'Geneva', 'Cato', 'Ming', 'Gandhi', 'Claude', 'Sage', 'Warden'],
  Bold: ['Otto', 'Ares', 'Tiger', 'Jordan', 'Shohei', 'Jofra', 'Patton', 'Yamato', 'Ali', 'Kohli'],
  Hard: ['Olive', 'Sol', 'Opus', 'Apollo', 'Juno', 'Monte', 'Ivan', 'Turing', 'Kepler'],
  God: ['Ra', 'Zeus', 'Odin', 'Astra', 'Fable', 'Gaia', 'Nyx', 'Ukko', 'Shiva'],
  Greedy: ['Midas', 'Medici', 'Mansa', 'Jensen', 'Nero', 'Aurum', 'Monaco', 'Mammon', 'Astor'],
  Mystery: ['Veil', 'Rune', 'Sphinx', 'Delphi', 'Petra', 'Sybil', 'Oracle', 'Enigma', 'Himiko', 'Merlin'],
}

// Every name of this type that nobody at the table has is equally likely. `pick(n)` draws from 0 to n - 1.
export function cpuName(level, players, pick) {
  const without = (taken) => {
    const used = new Set(taken.map((p) => p.name.trim().toLowerCase()))
    return cpuNames[level].filter((name) => !used.has(name.toLowerCase()))
  }
  const free = without(players)
  // A person who has a CPU's name can leave a full table of one type short. CPUs still never match each other.
  const names = free.length ? free : without(players.filter((p) => p.level))
  return names[pick(names.length)]
}
