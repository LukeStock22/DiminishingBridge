import { tradeSuit } from './alias.js'
import { face, suit } from './rules.js'
import { observations } from './strategy.js'
import { playerTags } from './opponents.js'

const symbols = '♦♣♥♠'
const pct = (x) => (100 * x).toFixed(1) + '%'

export function tableEvidence(view, names, prediction, open, timing) {
  const history = [...view.played, ...view.trick]
  const { voids, led } = observations(names.length, history)
  const { holdings, unseen } = prediction
  const blind = 52 - view.size * names.length
  const facts = names
    .map((name, i) => {
      if (i === view.me) return ''
      const tags = playerTags(view.profiles?.[i], timing?.[i])
      const missing = [3, 2, 1, 0]
        .filter((s) => voids[i] & (1 << s))
        .map((s) => symbols[s])
        .join(' ')
      const left = view.size - history.filter((play) => play.seat === i).length
      return `<tr><td>${name}</td><td>${left}</td><td>${missing || '–'}</td><td>${tags.map((t) => `<span class="tendency" title="${t.detail}">${t.label}</span>`).join('<br>') || '–'}</td></tr>`
    })
    .join('')
  const suits = [3, 2, 1, 0]
    .map((s) => {
      const group = unseen.filter((c) => suit(c.card) === s).reverse()
      const count = group.reduce((sum, c) => sum + c.inPlay, 0)
      const ranks = group
        .map(
          ({ card, inPlay }) =>
            `<span ${inPlay === null ? '' : `title="${pct(inPlay)} estimated in an opponent’s hand"`}>${face(card)}</span>`,
        )
        .join(' ')
      return `<tr><td class="suit-track">${symbols[s]} ${ranks || '–'}</td><td>${led[s]}</td><td>${group.length}</td>${holdings ? `<td>${count.toFixed(1)}</td>` : ''}</tr>`
    })
    .join('')
  const unseenCards = open
    ? ''
    : `<h3>Unseen cards</h3>
 <p>${unseen.length} unseen · ${unseen.length - blind} in other hands · ${blind} out of play. Led counts tricks opened in that suit.${holdings ? ' Live is the estimated number in other hands.' : ''}</p>
 <table><thead><tr><th>Ranks</th><th>Led</th><th>Unseen</th>${holdings ? '<th>Live</th>' : ''}</tr></thead><tbody>${suits}</tbody></table>`
  // Holdings count the trump suit, whichever it is.
  const trump = view.trump ?? 3
  const plain = [3, 2, 1, 0].filter((s) => s !== trump)
  const name = ['Diamonds', 'Clubs', 'Hearts', 'Spades'][trump]
  const risks = holdings
    ? `<h3>${open ? 'Trump holdings' : 'Estimated trump risk'}</h3>
 <p>${name} shows ${open ? 'the actual' : 'the expected'} count left. Each plain suit shows the chance of holding a ${name.toLowerCase().slice(0, -1)} and no cards in that suit right now.</p>
 <div class="scroll"><table><thead><tr><th>Player</th><th>${name}</th><th>No ${symbols[trump]}</th>${plain.map((s) => `<th>${symbols[s]}</th>`).join('')}</tr></thead><tbody>
 ${holdings.map((h, i) => (!h ? '' : `<tr><td>${names[i]}</td><td>${h.spades.toFixed(1)}</td><td>${pct(h.noTrump)}</td>${plain.map((s) => `<td>${pct(h.ruff[tradeSuit(s, trump)])}</td>`).join('')}</tr>`)).join('')}
 </tbody></table></div>`
    : ''
  return `<h3>Public clues</h3>
 <table><thead><tr><th>Player</th><th>Left</th><th>Void</th><th>Patterns</th></tr></thead><tbody>${facts}</tbody></table>
 <p>Void shows suits a player failed to follow. A dash means no evidence yet. Patterns come from observed play in this game.</p>
 ${unseenCards}${risks}`
}
