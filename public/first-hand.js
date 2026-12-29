import { emptyProfile } from './opponents.js'
import { label, legal, points, rank, suit, winner } from './rules.js'

// One fixed hand played in the browser. Nothing is sent to the server or saved.
// The cards are chosen so a call of 1 meets following suit, trumping and an exact score.
const names = ['You', 'Olive', 'Felix']
const deal = [
  [46, 15, 3], // 9♠ 4♣ 5♦
  [12, 37, 19], // A♦ K♥ 8♣
  [6, 27, 22], // 8♦ 3♥ J♣
]
const cpuCalls = [null, 2, 0]
const suits = ['diamond', 'club', 'heart', 'spade']
const plural = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's')

export function createLesson() {
  const hands = deal.map((cards) => [...cards])
  const state = {
    hands, calls: [null, null, null], won: [0, 0, 0], trick: [], played: [], phase: 'call', turn: null, waiting: false,
  }
  return {
    state,
    call(value) {
      if (state.phase !== 'call') return
      state.calls = [value, cpuCalls[1], cpuCalls[2]]
      // The real game picks a tied leader at random. Here Olive leads so the lesson stays the same.
      state.turn = value > cpuCalls[1] ? 0 : 1
      state.phase = 'play'
      state.waiting = true
    },
    play(card, seat = 0) {
      if (state.phase !== 'play' || state.waiting || state.turn !== seat || !legal(hands[seat], state.trick).includes(card)) return
      hands[seat].splice(hands[seat].indexOf(card), 1)
      state.trick.push({ seat, card })
      if (state.trick.length < 3) state.turn = (seat + 1) % 3
      else {
        state.turn = winner(state.trick).seat
        state.won[state.turn]++
        state.phase = 'trick'
        state.waiting = true
      }
    },
    // Whether a CPU should play now.
    cpuTurn: () => state.phase === 'play' && !state.waiting && state.turn > 0,
    cpu() {
      const options = legal(hands[state.turn], state.trick)
      // Olive wants tricks and leads high. Felix called zero and plays low.
      const best = [...options].sort((a, b) => rank(b) - rank(a))
      this.play(state.turn === 1 ? best[0] : best.at(-1), state.turn)
    },
    next() {
      if (!state.waiting) return
      state.waiting = false
      if (state.phase !== 'trick') return
      state.played.push(...state.trick)
      state.trick = []
      state.phase = hands[0].length ? 'play' : 'round'
      if (state.phase === 'round') state.turn = null
    },
    view: () => ({
      me: 0, active: [0, 1, 2], round: 1, rounds: 1, size: 3, phase: state.phase,
      turn: state.turn,
      profiles: names.map(emptyProfile), scores: [0, 0, 0], won: [...state.won], hand: [...hands[0]],
      called: state.calls.map((c, i) => c !== null || i > 0), calls: [...state.calls], trick: [...state.trick], played: [...state.played],
    }),
  }
}

export function lessonNote({ phase, turn, calls, won, trick, waiting, hands }) {
  const mine = hands[0]
  const need = calls[0] - won[0]
  if (phase === 'call')
    return ['Call your tricks', 'In each trick everyone plays one card and the best card wins. Your 9♠ is a <b>spade</b>, and spades beat every other suit. Your 5♦ and 4♣ are low. Try calling <b>1</b>.']
  if (phase === 'play' && waiting)
    return ['Everyone’s call is revealed', `You called ${calls[0]}, Olive ${calls[1]} and Felix ${calls[2]}. ${turn === 0 ? 'You called the most, so you play' : 'Olive leads, because the highest call plays'} the first card.`]
  if (phase === 'trick') {
    const { seat, card } = winner(trick)
    const led = suit(trick[0].card)
    const why = suit(card) === 3 && led !== 3 ? 'A spade beats every other suit.' : led === 3 ? 'It is the highest spade.' : `It is the highest ${suits[led]}, and nobody played a spade.`
    const tally = seat === 0 ? ` You have ${plural(won[0], 'trick')} and called ${calls[0]}.` : ''
    return [`${seat ? names[seat] + ' wins' : 'You win'} with ${label(card)}`, why + tally]
  }
  if (phase === 'play' && turn === 0) {
    if (!trick.length)
      return ['You lead', won[0] ? 'Whoever wins a trick starts the next one. ' + (need > 0 ? 'You still need ' + plural(need, 'trick') + '.' : 'You have the tricks you called, so now you want to lose.') : 'Play any card. The others must follow its suit if they can.']
    const led = suit(trick[0].card)
    if (mine.some((c) => suit(c) === led))
      return ['Follow suit', `${names[trick[0].seat]} led a ${suits[led]}. You have one, so you must play it. The dimmed cards are not allowed.`]
    const spade = mine.some((c) => suit(c) === 3)
    return ['You may play anything', `${names[trick[0].seat]} led a ${suits[led]} and you have none. ${spade ? (need > 0 ? 'Play <b>9♠</b> to win the trick with a spade.' : 'A spade would win. A low card would lose.') : 'Without a spade, your card cannot win.'}`]
  }
  return ['', `${names[turn]} is playing…`]
}

export function lessonResult({ calls, won }) {
  const earned = won.map((w, i) => points(calls[i], w))
  const hit = calls[0] === won[0]
  return `<div class="results first-result">
    <h2>${hit ? 'Exact call' : 'Not quite'}</h2>
    <p>${hit ? `You called ${calls[0]} and won ${won[0]}. That is ${plural(won[0], 'point')} for tricks and <b>10 more</b> for the exact call.` : `You called ${calls[0]} and won ${won[0]}, so you get ${plural(won[0], 'point')}. An exact call would have added <b>10 more</b>.`}</p>
    <table><thead><tr><th>Player</th><th>Call</th><th>Won</th><th>Points</th></tr></thead><tbody>
    ${names.map((name, i) => `<tr class="${i ? '' : 'you'}"><td>${name}</td><td>${calls[i]}</td><td>${won[i]}</td><td>${earned[i]}</td></tr>`).join('')}</tbody></table>
    <p>A full game plays many rounds, usually with one card fewer each time. The highest total wins.</p>
    <div class="actions"><button class="gold" data-do="practice">Play a full game</button><button class="outline" data-do="first-hand">Try again</button><button class="plain" data-do="leave-lesson">Home</button></div>
  </div>`
}
