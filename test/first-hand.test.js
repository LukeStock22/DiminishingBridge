import test from 'node:test'
import assert from 'node:assert/strict'
import { createLesson, lessonNote, lessonResult } from '../public/first-hand.js'
import { legal } from '../public/rules.js'

// Plays every choice a visitor could make.
function explore(call, choices) {
  const lesson = createLesson()
  const notes = [lessonNote(lesson.state)]
  let step = 0
  let widths = []
  lesson.call(call)
  while (lesson.state.phase !== 'round') {
    notes.push(lessonNote(lesson.state))
    if (lesson.state.waiting) lesson.next()
    else if (lesson.cpuTurn()) lesson.cpu()
    else {
      const options = legal(lesson.state.hands[0], lesson.state.trick)
      widths.push(options.length)
      lesson.play(options[(choices[step++] ?? 0) % options.length])
    }
  }
  return { lesson, notes, widths }
}

test('the practice hand always finishes with one trick, whatever is played', () => {
  for (const call of [0, 1, 2, 3])
    for (let i = 0; i < 27; i++) {
      const { lesson, notes } = explore(call, [i % 3, Math.floor(i / 3) % 3, Math.floor(i / 9)])
      assert.equal(lesson.state.won[0], 1)
      assert.equal(lesson.state.won.reduce((a, b) => a + b), 3)
      for (const [, text] of notes) assert.doesNotMatch(text, /undefined|NaN|null/)
      assert.match(lessonResult(lesson.state), call === 1 ? /Exact call/ : /Not quite/)
    }
})

test('the suggested path teaches following suit, trumping and leading', () => {
  const { notes, widths } = explore(1, [0, 0, 0])
  const headings = notes.map(([heading]) => heading)
  for (const heading of ['Call your tricks', 'Follow suit', 'You may play anything', 'You win with 9♠', 'You lead']) assert.ok(headings.includes(heading), heading)
  assert.deepEqual(widths, [1, 2, 1])
})

test('a won trick is explained correctly when spades were led', () => {
  const lesson = createLesson()
  lesson.call(3)
  lesson.next()
  lesson.play(46)
  while (lesson.cpuTurn()) lesson.cpu()
  const [, text] = lessonNote(lesson.state)
  assert.match(text, /highest spade/)
  assert.doesNotMatch(text, /nobody played a spade/)
})
