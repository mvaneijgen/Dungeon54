import assert from 'node:assert/strict'
import test from 'node:test'
import {Chess} from '../dist/rules.mjs'
import {
  journeyStarts, nextJourneyId, startJourney, journeyPosition, playJourney,
  beginJourneyReview, reviewJourney, compareJourney, advanceJourney, reviewMoments, chapterOutcome,
} from '../dist/journey-session.mjs'
import { validJourney } from '../dist/journey-validation.mjs'

test('each chapter starts a playable White middlegame and leads to the next chapter', () => {
  assert.equal(new Set(journeyStarts.map(chapter => chapter.fen)).size,journeyStarts.length)
  for (const [index,chapter] of journeyStarts.entries()) {
    const session = startJourney(chapter.id)
    assert.equal(journeyPosition(session).turn(),'w')
    assert.ok(journeyPosition(session).moves().length > 1)
    assert.equal(nextJourneyId(session),journeyStarts[(index+1) % journeyStarts.length].id)
    assert.equal(beginJourneyReview(session),false)
  }
})

test('three challenges score the original game only with an achievable board objective', () => {
  const cases=[['race-to-eight',['b8=Q']],['castle-before-the-storm',['O-O']],['corner-rook',['Nc7+','Nxa8']],
    ['three-knight-night',['Nf7+']],['rook-rescue',['Re2+']],['pawn-bait',['b7+','Rxb7']]]
  for (const [id,moves] of cases) {
    const s=startJourney(id,'long')
    assert.equal(chapterOutcome(s).met,false)
    for (const [i,move] of moves.entries()) {
      assert.ok(playJourney(s,move))
      if(i<moves.length-1) assert.equal(chapterOutcome(s).met,false)
    }
    assert.equal(chapterOutcome(s).met,true)
    assert.ok(validJourney(s))
  }
  const lost=startJourney('rook-rescue','long')
  playJourney(lost,'Raf1')
  assert.equal(lost.turns[0].reply,'Bxf2')
  assert.equal(chapterOutcome(lost).met,false)
})

test('long games play past three choices then highlight strong and missed opportunities', () => {
  const s=startJourney('open-diagonal','long')
  for(let i=0;i<5;i++) assert.ok(playJourney(s,journeyPosition(s).moves()[0]))
  assert.equal(s.phase,'play')
  assert.ok(validJourney(s))
  s.turns[1].assessment.grade='great'
  s.turns[3].assessment.grade='mistake'
  s.turns[0].assessment.grade=s.turns[2].assessment.grade='good'
  assert.ok(beginJourneyReview(s))
  const moments=reviewMoments(s)
  assert.deepEqual(moments,[1,3,4])
  assert.equal(s.cursor,1)
  for (const i of moments) {assert.equal(s.cursor,i);assert.ok(advanceJourney(s))}
  assert.equal(s.phase,'complete')
  assert.ok(validJourney(s))
  const old=startJourney()
  delete old.mode
  assert.ok(validJourney(old))
})

test('three player decisions, replies and retry comparisons survive restoring the review', () => {
  const session = startJourney()
  const board = new Chess(session.fen)
  assert.equal(playJourney(session,'a5'),null)
  assert.equal(playJourney(session,null),null)
  assert.equal(session.turns.length,0)
  for (let i=0;i<3;i++) {
    const before = board.fen(), choice = board.moves()[0]
    const turn = playJourney(session,choice)
    assert.equal(turn.san,choice)
    assert.equal(turn.before,before)
    assert.ok(turn.assessment.text)
    turn.intent = 'protect'
    board.move(choice)
    board.move(turn.reply)
  }
  assert.equal(session.phase,'review')
  assert.equal(playJourney(session,'a3'),null)
  const saved = structuredClone(session)
  const restored = structuredClone(session)
  assert.equal(journeyPosition(restored).fen(),saved.turns[0].before)
  assert.equal(restored.turns[0].intent,'protect')
  assert.equal(compareJourney(restored,'a5'),null)
  assert.equal(compareJourney(restored,'--'),null)
  const actual = compareJourney(restored,saved.turns[0].san)
  assert.equal(actual.reply,saved.turns[0].reply)
  assert.deepEqual(actual.assessment,saved.turns[0].assessment)
  const alternative = journeyPosition(restored).moves().find(san => san !== actual.san)
  const trial = compareJourney(restored,alternative)
  const replay = new Chess(saved.turns[0].before)
  replay.move(trial.san)
  replay.move(trial.reply)
  assert.equal(trial.san,alternative)
  assert.equal(compareJourney(restored,actual.san),actual)
  assert.equal(restored.turns[0].attempts.length,2)
  assert.equal(restored.turns[0].attempts.at(-1),actual)
  assert.deepEqual(restored.moves,saved.moves)
  assert.deepEqual(restored.turns[0],{...saved.turns[0],attempts:[trial,actual]})
  assert.ok(advanceJourney(restored))
  assert.equal(journeyPosition(restored).fen(),restored.turns[1].before)
  assert.ok(advanceJourney(restored))
  assert.ok(advanceJourney(restored))
  assert.equal(restored.phase,'complete')
  assert.equal(journeyPosition(restored).fen(),board.fen())
  assert.ok(reviewJourney(restored,1))
  assert.deepEqual(journeyPosition(restored).fen(),restored.turns[1].before)
})

test('a checkmate goes straight to review without fabricating a reply', () => {
  const session = startJourney()
  session.fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
  const mate = playJourney(session,{from:'f3',to:'f7'})
  assert.equal(mate.reply,null)
  assert.equal(mate.san,'Qxf7#')
  assert.equal(session.phase,'review')
  assert.deepEqual(session.moves,['Qxf7#'])
  assert.equal(compareJourney(session,'Qxf7#').reply,null)
})
