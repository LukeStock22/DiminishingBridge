export const terms = [
  ['Brier score', /\bBrier(?: scores?)?\b/, 'The average squared gap between a forecast and what happened. Lower is better.'],
  ['Calibration', /\bcalibrat(?:ion|ed)(?: (?:gap|error))?\b/i, 'Whether forecasts match reality. Of all the 30% forecasts, about 30% should come true.'],
  ['pp', /\bpp\b/, 'Percentage points, the plain difference between two percentages. From 40% to 45% is 5 pp.'],
  ['Ruff', /\bruff(?:s|ed|ing)?\b/i, 'Playing a spade because you have no card in the suit that was led.'],
  ['Void', /\bvoids?\b/i, 'Holding no cards of a suit.'],
  ['Trump', /\btrumps?\b/i, 'The suit that beats all others. Here it is always spades.'],
  ['Plain suit', /\bplain suits?\b/i, 'Any suit except spades.'],
  ['Singleton', /\bsingletons?\b/i, 'The only card you hold in a suit.'],
  ['Exact call', /\bexact[- ]calls?\b/i, 'Winning exactly as many tricks as you called. It earns 10 extra points.'],
  ['Monte Carlo', /\bMonte Carlo\b/, 'Estimating something by playing out many random examples and averaging them.'],
  ['Trial', /\btrials?\b/i, 'One simulated game, from a possible deal to a final score.'],
  ['Policy', /\bpolic(?:y|ies)\b/i, 'A set way of choosing a bid or card.'],
  ['Weight', /\bweights?\b/i, 'How much something counts. In a network, it is a number learned in training.'],
  ['Neuron', /\bneurons?\b/i, 'A small step in a network that adds up weighted facts and passes on one number.'],
  ['tanh', /\btanh\b/, 'A curve that squeezes any number into the range from −1 to 1.'],
  ['Softmax', /\bsoftmax\b/i, 'A formula that turns scores into chances that add up to 100%.'],
  ['Winner forecast', /\bwinner forecast\b/i, 'A network that reads the scoreboard and estimates each player’s chance to win the game.'],
  ['V2', /\bV2\b/, 'The live version of the winner forecast.'],
  ['V3', /\bV3\b/, 'A newer winner forecast. It did not clearly beat V2, so it is not used.'],
  ['Generation 6', /\bGeneration 6\b/, 'The live card network, the sixth round of training by self-play.'],
  ['Margin', /\bmargins?\b/i, 'How far an estimate could be off just by chance.'],
  ['Log loss', /\blog loss\b/i, 'A score that punishes confident wrong forecasts the most. Lower is better.'],
  ['Adam', /\bAdam\b/, 'A standard method for adjusting network weights in small steps.'],
  ['Backpropagation', /\bbackpropagation\b/i, 'Working backward from an error to see which weights caused it.'],
]
const skip = 'button, summary, h3, h4, code, svg, select, .equation, .lab, .walk, .flow, .lesson-example, th'

// Marks the first use of each term in every section, so a page is not covered in underlines.
export function markTerms(article) {
  const sections = new Map()
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT)
  const texts = []
  while (walker.nextNode()) if (walker.currentNode.data.trim() && !walker.currentNode.parentElement.closest(skip)) texts.push(walker.currentNode)
  for (let text of texts) {
    const section = text.parentElement.closest('details, article')
    if (!sections.has(section)) sections.set(section, new Set())
    const seen = sections.get(section)
    for (;;) {
      const next = terms.flatMap(([name, pattern], i) => {
        const match = seen.has(name) ? null : pattern.exec(text.data)
        return match ? [{ name, i, at: match.index, word: match[0] }] : []
      }).sort((a, b) => a.at - b.at || b.word.length - a.word.length)[0]
      if (!next) break
      seen.add(next.name)
      const rest = text.splitText(next.at)
      text = rest.splitText(next.word.length)
      const button = document.createElement('button')
      button.className = 'term'
      button.type = 'button'
      button.dataset.term = next.i
      button.textContent = next.word
      rest.replaceWith(button)
    }
  }
}
export function showTerm(button, host) {
  host.querySelector('.term-note')?.remove()
  const [name, , meaning] = terms[Number(button.dataset.term)]
  const note = document.createElement('div')
  note.className = 'term-note'
  note.setAttribute('role', 'status')
  note.popover = 'auto'
  note.innerHTML = `<b>${name}</b><p>${meaning}</p>`
  host.append(note)
  note.showPopover()
  const word = button.getBoundingClientRect(), box = note.getBoundingClientRect()
  note.style.left = Math.max(12, Math.min(innerWidth - box.width - 12, word.left + word.width / 2 - box.width / 2)) + 'px'
  note.style.top = (word.bottom + box.height + 12 < innerHeight ? word.bottom + 8 : word.top - box.height - 8) + 'px'
  note.addEventListener('toggle', ({ newState }) => { if (newState === 'closed') note.remove() })
}
