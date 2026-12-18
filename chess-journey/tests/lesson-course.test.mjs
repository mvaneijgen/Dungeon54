import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from '../dist/vendor/chess-1.4.0.mjs'
import { courses, courseById, lessonChances, matchesLessonMove } from '../dist/lesson-courses.mjs'
import { startLesson, playLesson, lessonPosition, lessonReview, lessonExampleReview, nextLessonExample,
  beginLessonReview, resumeLessonGame, finishLesson } from '../dist/lesson-session.mjs'

test('each course teaches its skill on distinct examples and a fresh game with a concrete chance', () => {
  const starts = new Set()
  for (const course of courses) {
    for (const example of course.examples) {
      const board = new Chess(example.fen)
      assert.ok(matchesLessonMove(course.id,board,example.best),example.title)
      assert.equal(board.fen(),example.fen,'recognition does not move the learner’s pieces')
      starts.add(example.fen)
    }
    starts.add(course.fen)
    assert.ok(lessonChances(course.id,new Chess(course.fen)).length,course.id)
  }
  assert.equal(starts.size,courses.reduce((count,c) => count + c.examples.length + 1,0))
})

test('a saved wrong try gives specific feedback; either legal castle can solve the second board', () => {
  const s=startLesson('castle-to-safety'), course=courseById(s.courseId)
  assert.equal(nextLessonExample(s),false)
  assert.equal(playLesson(s,'Qg8'),null)
  const retry=playLesson(s,'a3')
  assert.equal(retry.ok,false)
  assert.equal(lessonPosition(s).fen(),course.examples[0].fen)
  assert.equal(s.lastTry,'a3')
  assert.deepEqual(lessonExampleReview(JSON.parse(JSON.stringify(s)),0),retry)
  const solved=playLesson(s,'O-O')
  assert.equal(solved.ok,true)
  const board=new Chess(course.examples[0].fen)
  board.move(solved.san); board.move(solved.reply)
  assert.equal(lessonPosition(s).fen(),board.fen())
  assert.equal(lessonExampleReview(s).text,solved.text)
  assert.equal(s.lastTry,undefined)
  assert.equal(playLesson(s,'O-O'),null)
  assert.equal(nextLessonExample(s),true)
  const alternate=structuredClone(s)
  assert.equal(playLesson(s,'O-O-O').ok,true)
  assert.equal(playLesson(alternate,'O-O').ok,true)
  assert.equal(alternate.phase,'examples')
  assert.equal(nextLessonExample(alternate),true)
  assert.equal(alternate.phase,'game')
  assert.equal(lessonPosition(alternate).fen(),course.fen)
})

test('a knight that can be captured is no collectible fork; castling through attack is illegal', () => {
  const fork = courseById('knight-forks').examples[0]
  assert.ok(matchesLessonMove('knight-forks',new Chess(fork.fen),'Nf6+'))
  const poisoned = fork.fen.replace('1B3p1p','1B3ppp')
  assert.equal(matchesLessonMove('knight-forks',new Chess(poisoned),'Nf6+'),false)
  const castle=new Chess('4kr2/8/8/8/8/8/8/4K2R w K - 0 1')
  assert.deepEqual(lessonChances('castle-to-safety',castle),[])
  const guarded=new Chess('4k3/3r4/8/3n4/8/8/8/3RK3 w - - 0 1')
  assert.equal(matchesLessonMove('loose-pieces',guarded,'Rxd5'),false)
})

test('compare one real game with its own course or another; recognize an opportunity first appearing later', () => {
  const s=startLesson('castle-to-safety')
  // Only after Black plays Nxe4 is a knight loose on e4.
  s.turns=[{san:'d3',reply:'Nxe4'},{san:'dxe4',reply:'b5'}]
  s.phase='review'
  const own=lessonReview(s)
  assert.equal(own[0].status,'missed')
  assert.equal(own[0].opportunity,'O-O')
  const earlier=lessonReview(s,'loose-pieces')
  assert.deepEqual(earlier.map(m=>m.status),['other','used'])
  assert.equal(earlier[1].opportunity,'dxe4')
  assert.match(earlier[1].text,/knight on e4/)
  assert.match(earlier[1].text,/b5/)
  const before = new Chess(courseById(s.courseId).fen)
  before.move('d3'); before.move('Nxe4')
  assert.equal(earlier[1].before,before.fen())
  s.turns[1]={san:'O-O',reply:'Nf6'}
  const missed=lessonReview(s,'loose-pieces')[1]
  assert.equal(missed.status,'missed')
  assert.equal(missed.opportunity,'dxe4')
  assert.equal(lessonReview(s)[1].status,'used')
})

test('ordinary replies are legal, manual review can resume, terminal repetition cannot resume', () => {
  const s=startLesson('castle-to-safety')
  s.phase='game'
  assert.equal(beginLessonReview(s),false)
  const result=playLesson(s,'O-O')
  assert.equal(result.ok,true)
  const actual=new Chess(courseById(s.courseId).fen)
  actual.move('O-O');actual.move(result.reply)
  assert.equal(lessonPosition(s).fen(),actual.fen())
  assert.equal(beginLessonReview(s),true)
  assert.equal(lessonPosition(s).fen(),courseById(s.courseId).fen)
  assert.equal(resumeLessonGame(s),true)
  assert.equal(lessonPosition(s).fen(),actual.fen())
  s.turns=[{san:'d3',reply:'Ng8'},{san:'Ng1',reply:'Nf6'},{san:'Nf3',reply:'Nh5'},{san:'Ng1',reply:'Nf6'}]
  const draw=playLesson(s,'Nf3')
  assert.equal(s.phase,'review')
  assert.equal(draw.reply,null)
  assert.match(draw.text,/repetition/)
  assert.match(lessonReview(s).at(-1).text,/repetition/)
  assert.equal(resumeLessonGame(s),false)
  assert.equal(finishLesson(s),true)
  assert.equal(s.phase,'complete')
})
