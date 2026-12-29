import { icon } from './icons.js'

// The post-game numbers in plain words. `topic` is the lesson that goes deeper.
const accuracy = {
  text: 'Starts at 100% and drops by the win chance given up on each choice, added up over the whole game. It can go below zero. Forced cards don’t count, and longer games leave more to lose.',
  example: 'Bids that gave up 3%, 0% and 5% make 100 − 8 = 92%.',
  topic: 'accuracy',
}
export const explanations = {
  accuracy: { name: 'Accuracy', ...accuracy },
  bidding: { name: 'Bidding accuracy', ...accuracy },
  cardPlay: { name: 'Card play accuracy', ...accuracy, example: 'Cards that gave up 3%, 0% and 5% make 100 − 8 = 92%.' },
  odds: {
    name: 'Chance to win',
    text: 'Estimated with every hand face up, so the chances add up to 100%. A player’s own page uses only what they could see at the time, so its numbers differ.',
    example: 'At 40%, that player wins about 4 in 10 simulated games from there.',
    topic: 'odds',
  },
  win: {
    name: 'Game win',
    text: 'The estimated chance of winning the whole game after that choice, using only what the player could see at the time.',
    example: '60% means winning about 6 in 10 simulated games.',
    topic: 'win',
  },
  grades: {
    name: 'Mistakes and blunders',
    text: 'Choices that clearly gave up win chance, judged only on what the player could see. A mistake can still turn out well. The limits are lower early on, when one choice matters less.',
    example: 'In the last round, giving up 4% is a mistake and 10% is a blunder.',
    topic: 'grades',
  },
  missed: {
    name: 'Missed',
    text: 'How far a choice was from the best one, in expected round points and in win chance. The best choice for each can be different.',
    example: '1.20 points means the best card averages 1.2 more points this round.',
    topic: 'missed',
  },
  top: {
    name: 'Top choices',
    text: 'How often the player picked the choice with the best estimated win chance. Forced cards don’t count.',
    example: '18/24 means 18 of 24 choices were the best available.',
    topic: 'top',
  },
  close: {
    name: 'Close',
    text: 'Choices just below the best, where the gap is too small to be sure it is real.',
    example: 'A gap of 0.4% with a 0.6% margin of error is Close.',
    topic: 'top',
  },
  drop: {
    name: 'Average win drop',
    text: 'The win chance given up per choice, on average. It is the fairest way to compare games of different lengths. “pp” means percentage points.',
    example: '8% given up over 16 choices is 0.5 pp.',
    topic: 'top',
  },
  hands: {
    name: 'Hand opportunities',
    text: 'What each player’s starting hands were worth before any card was played. It shows how good the cards were, not how well they were used. Playoffs are left out.',
    example: 'Two players with the same expected points were dealt equally good cards.',
    topic: 'hands',
  },
}

export const about = (id, className = 'learn') =>
  `<button type="button" class="${className}" data-explain="${id}" aria-haspopup="dialog" aria-label="What ${explanations[id].name} means" title="What this means">${icon('info')}</button>`

// Open beside the icon, inside its dialog if it has one, because everything outside a dialog is inert.
export function showExplanation(button) {
  document.querySelector('.explain')?.remove()
  const { name, text, example, topic } = explanations[button.dataset.explain]
  const note = document.createElement('div')
  note.className = 'term-note explain'
  note.setAttribute('role', 'dialog')
  note.setAttribute('aria-label', name)
  note.popover = 'auto'
  note.innerHTML = `<b>${name}</b><p>${text}</p><p class="explain-example">${example}</p><button type="button" class="plain" data-do="learn" data-topic="${topic}">Learn more ${icon('right')}</button>`
  ;(button.closest('dialog') ?? document.body).append(note)
  note.showPopover()
  const at = button.getBoundingClientRect(), box = note.getBoundingClientRect()
  note.style.left = Math.max(12, Math.min(innerWidth - box.width - 12, at.left + at.width / 2 - box.width / 2)) + 'px'
  note.style.top = Math.max(12, at.bottom + box.height + 12 < innerHeight ? at.bottom + 8 : at.top - box.height - 8) + 'px'
  note.querySelector('button').focus({ preventScroll: true })
  // The review can redraw while this is open, so find the icon again.
  note.addEventListener('toggle', ({ newState }) => {
    if (newState !== 'closed') return
    const lost = note.contains(document.activeElement) || document.activeElement === document.body
    note.remove()
    if (lost) (button.isConnected ? button : document.querySelector(`[data-explain="${button.dataset.explain}"]`))?.focus({ preventScroll: true })
  })
}
