import { roundMade } from './team.js'

// Optional sounds and vibration. Off until the player turns them on.
const key = 'bridge.sound'
let context
export const soundOn = () => localStorage.getItem(key) === 'on'

function tone(frequency, start, length, volume = 0.12, type = 'sine') {
  const at = context.currentTime + start
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = type
  oscillator.frequency.value = frequency
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(volume, at + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(at)
  oscillator.stop(at + length)
}
// A short burst of filtered noise sounds like a card landing.
function flick(start = 0, volume = 0.22) {
  const length = 0.055
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const gain = context.createGain()
  source.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.value = 1900
  gain.gain.value = volume
  source.connect(filter).connect(gain).connect(context.destination)
  source.start(context.currentTime + start)
}
const sounds = {
  deal: () => { for (let i = 0; i < 6; i++) flick(i * 0.07, 0.12) },
  card: () => flick(),
  turn: () => tone(660, 0, 0.16, 0.07),
  trick: () => { tone(523, 0, 0.14, 0.08); tone(784, 0.09, 0.2, 0.08) },
  round: () => tone(392, 0, 0.3, 0.07),
  exact: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.3, 0.09, 'triangle')),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.5, 0.11, 'triangle')),
}
const buzzes = { turn: 25, trick: 20, exact: [25, 50, 40], win: [40, 60, 40, 60, 90] }

// What changed between two table states, as the one sound that matters most.
export function soundFor(previous, next, scores, seat) {
  if (!next || !previous) return next?.phase === 'call' ? 'deal' : null
  if (previous.round !== next.round && next.phase === 'call') return 'deal'
  const mine = next.me >= 0
  if (previous.phase !== next.phase && next.phase === 'over')
    return scores?.[seat] === Math.max(...(scores ?? [])) && scores?.[seat] > 0 ? 'win' : 'round'
  if (previous.phase !== next.phase && next.phase === 'round')
    return mine && (next.team ? roundMade(next) : next.calls[next.me] === next.won[next.me]) ? 'exact' : 'round'
  if (next.trick.length > previous.trick.length) {
    if (next.phase === 'trick') return mine && next.turn === next.me ? 'trick' : 'card'
    return mine && next.turn === next.me ? 'turn' : 'card'
  }
  const waiting = (view) => (view.phase === 'play' || (view.team && view.phase === 'call')) && view.turn === view.me
  return mine && waiting(next) && !waiting(previous) ? 'turn' : null
}

export function playSound(name) {
  if (!name || !soundOn() || document.hidden) return
  if (buzzes[name]) navigator.vibrate?.(buzzes[name])
  if (context?.state !== 'running') return
  sounds[name]()
}
// Browsers only allow sound to start from a tap.
function wake() {
  if (!soundOn()) return
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') void context.resume()
  } catch {}
}
export function toggleSound() {
  localStorage.setItem(key, soundOn() ? 'off' : 'on')
  wake()
  if (soundOn()) context?.resume().then(() => playSound('trick')).catch(() => {})
  return soundOn()
}
document.addEventListener('pointerdown', wake)
document.addEventListener('keydown', wake)
