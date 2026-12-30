// Icons for the table. Saved games store a person's icon as a position in this list, so only add to the end.
export const playerIcons = [
  ['lion', 'Lion', '#6b5042', 'lion.png'],
  ['fox', 'Fox', '#966153', 'fox.png'],
  ['owl', 'Owl', '#59618a', 'owl.png'],
  ['bear', 'Bear', '#548780', 'bear.png'],
  ['panda', 'Panda', '#75784d', 'panda.png'],
  ['tiger', 'Tiger', '#736996', 'tiger.png'],
  ['frog', 'Frog', '#4b7a78', 'frog.png'],
  ['koala', 'Koala', '#756477', 'koala.png'],
  ['rabbit', 'Rabbit', '#915d76', 'rabbit.png'],
  ['wolf', 'Wolf', '#52749a', 'wolf.png'],
  ['cat', 'Cat', '#33467f', 'cat.webp'],
  ['dog', 'Dog', '#2f7f7a', 'dog.webp'],
  ['raccoon', 'Raccoon', '#a5563d', 'raccoon.webp'],
  ['monkey', 'Monkey', '#5d7a3e', 'monkey.webp'],
  ['polar-bear', 'Polar bear', '#3f86b5', 'polar-bear.webp'],
  ['hamster', 'Hamster', '#6d4580', 'hamster.webp'],
  ['mouse', 'Mouse', '#56637a', 'mouse.webp'],
  ['cow', 'Cow', '#5d7a3e', 'cow.webp'],
  ['pig', 'Pig', '#2f7f7a', 'pig.webp'],
  ['horse', 'Horse', '#a98a62', 'horse.webp'],
  ['unicorn', 'Unicorn', '#33467f', 'unicorn.webp'],
  ['dragon', 'Dragon', '#7a2f4d', 'dragon.webp'],
  ['moose', 'Moose', '#2f7f7a', 'moose.webp'],
  ['gorilla', 'Gorilla', '#a87a2c', 'gorilla.webp'],
  ['orangutan', 'Orangutan', '#33467f', 'orangutan.webp'],
  ['sloth', 'Sloth', '#3f86b5', 'sloth.webp'],
  ['otter', 'Otter', '#2f7f7a', 'otter.webp'],
  ['beaver', 'Beaver', '#5d7a3e', 'beaver.webp'],
  ['hedgehog', 'Hedgehog', '#4c9a7c', 'hedgehog.webp'],
  ['squirrel', 'Squirrel', '#56637a', 'squirrel.webp'],
  ['kangaroo', 'Kangaroo', '#2f7f7a', 'kangaroo.webp'],
  ['llama', 'Llama', '#a5563d', 'llama.webp'],
  ['giraffe', 'Giraffe', '#3f86b5', 'giraffe.webp'],
  ['elephant', 'Elephant', '#a34a68', 'elephant.webp'],
  ['rhino', 'Rhino', '#5d7a3e', 'rhino.webp'],
  ['hippo', 'Hippo', '#3f86b5', 'hippo.webp'],
  ['zebra', 'Zebra', '#a5563d', 'zebra.webp'],
  ['leopard', 'Leopard', '#6d4580', 'leopard.webp'],
  ['bison', 'Bison', '#a98a62', 'bison.webp'],
  ['camel', 'Camel', '#7a2f4d', 'camel.webp'],
  ['deer', 'Deer', '#5d7a3e', 'deer.webp'],
  ['skunk', 'Skunk', '#a34a68', 'skunk.webp'],
  ['bat', 'Bat', '#2b2a52', 'bat.webp'],
  ['penguin', 'Penguin', '#3f86b5', 'penguin.webp'],
  ['chick', 'Chick', '#2f7f7a', 'chick.webp'],
  ['chicken', 'Chicken', '#33467f', 'chicken.webp'],
  ['duck', 'Duck', '#a5563d', 'duck.webp'],
  ['swan', 'Swan', '#33467f', 'swan.webp'],
  ['flamingo', 'Flamingo', '#2f7f7a', 'flamingo.webp'],
  ['parrot', 'Parrot', '#3f86b5', 'parrot.webp'],
  ['peacock', 'Peacock', '#6d4580', 'peacock.webp'],
  ['eagle', 'Eagle', '#56637a', 'eagle.webp'],
  ['dodo', 'Dodo', '#5d7a3e', 'dodo.webp'],
  ['turtle', 'Turtle', '#a98a62', 'turtle.webp'],
  ['t-rex', 'T-rex', '#7a2f4d', 't-rex.webp'],
  ['long-neck', 'Long-neck', '#a87a2c', 'long-neck.webp'],
  ['lizard', 'Lizard', '#6d4580', 'lizard.webp'],
  ['snail', 'Snail', '#4c9a7c', 'snail.webp'],
  ['octopus', 'Octopus', '#33467f', 'octopus.webp'],
  ['jellyfish', 'Jellyfish', '#6d4580', 'jellyfish.webp'],
  ['crab', 'Crab', '#3f86b5', 'crab.webp'],
  ['lobster', 'Lobster', '#2f7f7a', 'lobster.webp'],
  ['whale', 'Whale', '#a5563d', 'whale.webp'],
  ['dolphin', 'Dolphin', '#33467f', 'dolphin.webp'],
  ['shark', 'Shark', '#2f7f7a', 'shark.webp'],
  ['seal', 'Seal', '#3f86b5', 'seal.webp'],
  ['blowfish', 'Blowfish', '#33467f', 'blowfish.webp'],
  ['bee', 'Bee', '#2f7f7a', 'bee.webp'],
  ['butterfly', 'Butterfly', '#3f86b5', 'butterfly.webp'],
  ['ladybug', 'Ladybug', '#5d7a3e', 'ladybug.webp'],
  ['alien', 'Alien', '#6d4580', 'alien.webp'],
  ['ghost', 'Ghost', '#2b2a52', 'ghost.webp'],
  ['snowman', 'Snowman', '#7a2f4d', 'snowman.webp'],
  ['pumpkin', 'Pumpkin', '#2b2a52', 'pumpkin.webp'],
].map(([id, label, color, file]) => ({ id, label, color, src: '/avatars/' + file }))

// Each CPU name has its own icon, /avatars/cpu-<name>.webp, on this color.
const cpuColors = {
  Teddy: '#a5563d', // Teddy bear with a bow
  Luna: '#3a2163', // Purple crescent moon
  Pip: '#3f86b5', // Chick hatching from an egg
  Bruno: '#3f86b5', // Bruno with the bold outline
  Byte: '#33467f', // Friendly robot
  Echo: '#33467f', // Bat sending out sound waves
  Lyngby: '#2f7f7a', // Danish duck in a Viking helmet
  Nimbus: '#3f86b5', // Smiling cloud
  Milo: '#6d4580', // Puppy with a tennis ball
  Glitch: '#2b2a52', // Glitching space invader
  Quark: '#2f3a44', // Three quarks held together
  Loki: '#2b2a52', // Horned helmet in green fire
  Yeti: '#3f86b5', // Snowman roaring with arms up
  Shank: '#5d7a3e', // Ball struck off the hosel, new iron
  Lotto: '#2f7f7a', // Slot machine on sevens
  Remy: '#3f86b5', // Mouse in a chef hat
  Kublai: '#2f7f7a', // The Silk Road in red, with a compass
  Puck: '#2f7f7a', // Monkey in a jester hat
  Terra: '#a98a62', // Turtle carrying the Earth
  Felix: '#33467f', // Fox in a bow tie
  Netto: '#fad85b', // The Netto dog and basket
  Orion: '#130f2a', // Orion constellation
  Tamar: '#6d4580', // Crowned leopard with a Georgia cross shield
  Trajan: '#5c14c0', // Golden eagle in a laurel wreath
  Hugo: '#5d7a3e', // Hedgehog in a blue beret
  Ashoka: '#2f7f7a', // Elephant with a lotus
  Sejong: '#3f86b5', // Tiger in a Korean gat with its bead string
  Philip: '#b92d25', // Civ 6 Spain bull
  Nzinga: '#97e285', // Civ 6 Kongo mask
  Marnus: '#2a3a80', // Kangaroo batting in a baggy green
  Atlas: '#a98a62', // Gorilla holding up the world
  Geneva: '#33467f', // Jet d'Eau, Lake Geneva and the Alps
  Cato: '#7a2f4d', // Cat in a laurel wreath
  Ming: '#a34a68', // Panda in a Ming official's hat
  Gandhi: '#3f86b5', // White dove
  Claude: '#d9774f', // Claude logo, white on clay
  Sage: '#6d4580', // Wise orangutan holding a sprig of sage
  Warden: '#56637a', // Guard dog in a police cap with a ring of keys
  Otto: '#2f7f7a', // Otter in a spiked helmet
  Ares: '#7a2f4d', // Wolf in a plumed war helmet
  Tiger: '#5d7a3e', // Tiger in a red cap
  Jordan: '#7a2f4d', // Bull balancing a basketball
  Shohei: '#2f7f7a', // Baseball in a samurai helmet
  Jofra: '#5d7a3e', // Archer bow and red ball
  Patton: '#a5563d', // Helmet with four stars
  Yamato: '#33467f', // Battleship at sea
  Ali: '#33467f', // Boxing glove with butterfly wings
  Kohli: '#33467f', // Lion wearing a crown, full mane
  Olive: '#33467f', // Owl with an olive branch
  Sol: '#33467f', // Blazing sun
  Opus: '#2f7f7a', // Penguin conductor
  Apollo: '#a5563d', // Astronaut helmet with the Moon in the visor
  Juno: '#6d4580', // Peacock with a crown
  Monte: '#5d7a3e', // Random dots estimating pi
  Ivan: '#3f86b5', // Bear in a fur hat
  Turing: '#a5563d', // Turing machine tape
  Kepler: '#2b2a52', // Planets on their oval orbits
  Ra: '#33467f', // Scarab raising the sun
  Zeus: '#33467f', // Eagle with a lightning bolt
  Odin: '#2b2a52', // Raven with his spear
  Astra: '#130f2a', // Glowing world of light, like the Astra model art
  Fable: '#2b2a52', // Glowing spark over an open book
  Gaia: '#2b2a52', // Radiant Earth held in vines
  Nyx: '#2b2a52', // Night owl with a crescent moon
  Ukko: '#56637a', // Moose with lightning
  Shiva: '#2b2a52', // Trident, crescent moon and sacred drum
  Midas: '#6d4580', // Rabbit turning to gold
  Medici: '#2f7f7a', // Renaissance banker in a red cap
  Mansa: '#6f130d', // Civ 6 Mali mosque
  Jensen: '#5d7a3e', // Raccoon in a leather jacket
  Nero: '#2b2a52', // Emperor in a gold wreath, Rome burning
  Aurum: '#33467f', // Stack of gold bars
  Monaco: '#2f7f7a', // Diamond on a casino chip
  Mammon: '#7a2f4d', // Gold outweighing the cross
  Astor: '#7a2f4d', // Gilded Age tycoon with a monocle
  Veil: '#2b2a52', // Veiled stranger with glowing eyes
  Rune: '#7a2f4d', // Fiery rune circle
  Sphinx: '#33467f', // The Great Sphinx and a pyramid
  Delphi: '#33467f', // Dolphin leaping from the sea before the temple
  Petra: '#33467f', // The Treasury at Petra
  Sybil: '#7f6fb5', // White cat with a crystal ball
  Oracle: '#7a2f4d', // All-seeing blue eye
  Enigma: '#2f7f7a', // Raccoon at an Enigma machine
  Himiko: '#2f7f7a', // Queen Himiko in her sun crown
  Merlin: '#2b2a52', // Bear wizard with a long beard
}
export const cpuIcon = (name) =>
  Object.hasOwn(cpuColors, name) ? { color: cpuColors[name], src: `/avatars/cpu-${name.toLowerCase()}.webp` } : null

// A CPU without a known name, such as one in an old saved game, keeps the icon it was given.
export const iconFor = (p) => (p.level && cpuIcon(p.name)) || playerIcons[p.avatar] || playerIcons[0]
