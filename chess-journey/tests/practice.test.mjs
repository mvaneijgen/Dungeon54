import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess, analyzeMove } from '../dist/rules.mjs'
import { puzzles } from '../dist/puzzles.mjs'
import { ensureDaily, dailyLesson, rememberMistake, recoverRoundMistakes, rememberReply, judgeRematch, recordDaily, recordRematch, spaceRematches, journeyPractice, followupLesson } from '../dist/practice.mjs'
import { lessons } from '../dist/curriculum.mjs'

const day = '2026-11-29'
const fen = '7k/5ppp/8/8/3q4/8/5PPP/3Q2K1 w - - 0 1'
const san = 'h3'
const assessment = analyzeMove(new Chess(fen),san)

test('rematch rebuilds the actual board, original reply and a playable alternative', () => {
  const profile = {}
  assert.ok(rememberMistake(profile,{fen,san,assessment,day}))
  assert.equal(rememberMistake(profile,{fen,san,assessment,day}),false)
  assert.equal(rememberMistake(profile,{fen,san,assessment:{grade:'good'},day}),false)
  const session = ensureDaily(profile,day,puzzles), first = session.steps[0]
  assert.equal(first.kind,'rematch')
  assert.equal(rememberReply(profile,fen,san,'Qxh1'),false)
  assert.ok(rememberReply(profile,fen,san,'Qxd1+'))
  assert.equal(first.rematch.replySan,'Qxd1+')
  const lesson = dailyLesson(first,puzzles)
  assert.equal(lesson.fen,fen)
  assert.deepEqual(lesson.steps[0].solutions,['d1d4'])
  const repeated = judgeRematch(first.rematch,'h2h3')
  assert.equal(repeated.correct,false)
  assert.match(repeated.feedback,/h3 was followed by Qxd1\+/)
  const improved = judgeRematch(first.rematch,'d1d4')
  assert.ok(improved.correct)
  const after = new Chess(fen)
  after.move('Qxd4')
  assert.ok(after.moves().includes(improved.reply))
  assert.ok(recordDaily(profile,day,0,['d1d4'],true))
  assert.ok(profile.rematchWins.includes(first.lessonId))
  assert.equal(recordRematch(profile,first.lessonId),false)
  assert.equal(dailyLesson(session.steps[1],puzzles).category,'Captures')
  assert.equal(dailyLesson(session.steps[2],puzzles).category,'Chaos')
})

test('legacy SAN and stored coaching notes recreate rematches after starting another game', () => {
  const profile = {}
  const oldRound = {fen,moves:[san,'Qxd1+'],notes:{0:{...assessment,san}}}
  assert.ok(recoverRoundMistakes(profile,oldRound,day))
  assert.equal(recoverRoundMistakes(profile,oldRound,day),false)
  const original = profile.rematches[0]
  assert.deepEqual([original.fen,original.san,original.replySan,original.category],[fen,san,'Qxd1+','Captures'])
})

test('a personal rematch returns on a different board after two distinct later sessions', () => {
  const profile = {}
  const sourceSession = crypto.randomUUID()
  rememberMistake(profile,{fen,san,assessment,day,sourceSession})
  rememberReply(profile,fen,san,'Qxd1+')
  const entry = profile.rematches[0]
  assert.equal(journeyPractice(profile,lessons).stage,'replay')
  recordRematch(profile,entry.id)
  assert.equal(spaceRematches(profile,sourceSession),false)
  const next = crypto.randomUUID()
  assert.ok(spaceRematches(profile,next))
  assert.equal(spaceRematches(profile,next),false)
  assert.equal(journeyPractice(profile,lessons).remaining,1)
  spaceRematches(profile,crypto.randomUUID())
  assert.equal(journeyPractice(profile,lessons).stage,'followup')
  const {theme,lesson} = followupLesson(entry,lessons)
  assert.equal(theme,'Find the loose piece')
  assert.notEqual(lesson.fen.split(' ')[0],fen.split(' ')[0])
  assert.ok(new Chess(lesson.fen).move(lesson.steps[0].solutions[0]))
  entry.followupLessonId = lesson.id
  assert.equal(followupLesson(entry,[...lessons].reverse()).lesson.id,lesson.id)
  entry.followupDone = true
  assert.equal(journeyPractice(profile,lessons).stage,'complete')
})

test('daily practice uses an authored fallback, freezes the line, and rotates only after finishing', () => {
  const profile = {focus:'tactics'}
  const daily = ensureDaily(profile,day,puzzles)
  const [first,related,wild] = daily.steps.map(s => dailyLesson(s,puzzles))
  assert.equal(first.category,'Forks')
  assert.equal(related.category,'Forks')
  assert.notEqual(first.id,related.id)
  assert.equal(wild.category,'Chaos')
  assert.ok(recordDaily(profile,day,0,[first.solutions[0]],false))
  assert.ok(rememberMistake(profile,{fen,san,assessment,day}))
  assert.equal(ensureDaily(profile,day,puzzles),daily)
  assert.equal(ensureDaily(profile,'2026-11-30',puzzles),daily)
  for (let i=0;i<3;i++) assert.ok(recordDaily(profile,day,i,[dailyLesson(daily.steps[i],puzzles).solutions[0]],true))
  assert.equal(recordDaily(profile,day,2,[],false),false)
  assert.deepEqual(profile.practiceDays,[day])
  assert.deepEqual(profile.visitedDays,[day])
  assert.equal(ensureDaily(profile,'2026-11-30',puzzles).steps[0].kind,'rematch')
})

test('before the first daily move, a fresh coaching mistake replaces the example',()=>{
  const profile = {}
  assert.equal(ensureDaily(profile,day,puzzles).steps[0].kind,'lesson')
  assert.ok(rememberMistake(profile,{fen,san,assessment,day}))
  assert.equal(ensureDaily(profile,day,puzzles).steps[0].kind,'rematch')
})
