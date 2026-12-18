import test from 'node:test'
import assert from 'node:assert/strict'
import { pathLessons, startCoached } from '../dist/coached-path.mjs'
import { coachedBoardCue, renderCoachedHome, renderCoachedBoard } from '../dist/coached-view.mjs'

const lesson = pathLessons[0]

test('the path opens the group containing the next lesson, including after the original finale', () => {
  for (const index of [8, 12, 107]) {
    const home = renderCoachedHome({ lesson:pathLessons[index], completed:index, session:{ lessonId:pathLessons[index-1].id, phase:'complete' } })
    const groups = [...home.matchAll(/<details class="coached-group"([^>]*)>([\s\S]*?)<\/details>/g)]
    assert.equal(groups.length, 9)
    const open = groups.filter(group => group[1].includes('open'))
    assert.equal(open.length, 1)
    assert.match(open[0][2], /aria-current="step"/)
    assert.ok(open[0][2].includes(pathLessons[index].title))
    assert.ok(home.includes(`Lesson ${index + 1} of 108`))
  }
})

test('lesson path opens at one numbered lesson and offers one start or resume action', () => {
  const home = renderCoachedHome({ lesson })
  assert.match(home, new RegExp(`Lesson 1 of ${pathLessons.length}`))
  assert.equal((home.match(/<button\b/g) || []).length, 1)
  assert.match(home, /Start lesson/)
  assert.match(renderCoachedHome({ lesson, session: startCoached(lesson.id) }), /Continue lesson/)
  const complete = renderCoachedHome({ completed: pathLessons.length })
  assert.match(complete, /You finished the lesson path/)
  assert.doesNotMatch(complete, /data-action="coached-start"/)
})

test('coach offers three choices while a move is under consideration', () => {
  const session = { ...startCoached(lesson.id), phase: 'question',
    pending: { san: 'Qd5', question: 'Can Black take your queen?', hint: 'Check the knight.' } }
  const { panel } = renderCoachedBoard({ lesson, session, hint: true })
  for (const name of ['reconsider', 'hint', 'confirm']) assert.match(panel, new RegExp(`data-action="coached-${name}"`))
  assert.match(panel, /Check the knight\./)
})

test('a position partway through a game explains and marks the actual preceding move', () => {
  const lesson = pathLessons.find(item => item.id === 'develop-with-purpose')
  const session = startCoached(lesson.id)
  const latest = coachedBoardCue(session)
  assert.equal(latest.from, 'e7')
  assert.equal(latest.to, 'e5')
  const { panel, details } = renderCoachedBoard({ lesson, session })
  assert.ok(panel.includes(lesson.intro))
  assert.match(panel, /Black’s last move · Pawn from e7 to e5/)
  assert.match(details, /Capablanca/)
})

test('review opens on request, supports alternatives and keeps the original game available', () => {
  const session = { ...startCoached(lesson.id), phase: 'highlight',
    highlight: { san: 'Nc3', from: 'b1', to: 'c3', text: 'Your knight joined the fight for the center.' } }
  const render = extra => renderCoachedBoard({ lesson, session, ...extra }).panel
  assert.match(render(), /Review one moment/)
  assert.doesNotMatch(render(), /Finish lesson/)
  const reviewed = render({ reviewOpen: true })
  assert.match(reviewed, /Before Nc3/)
  assert.match(reviewed, /Try another move/)
  assert.match(reviewed, /Keep playing/)
  assert.match(render({ reviewOpen: true, showPosition: true }), /After Nc3/)
  assert.match(render({ reviewOpen: true, comparison: { san: 'd4', reply: 'exd4', text: 'Black takes the pawn.' } }), /Rowan played exd4/)
  assert.doesNotMatch(render({ canContinue: false }), /Keep playing/)
})
