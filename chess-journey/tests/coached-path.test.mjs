import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess, START_FEN } from '../dist/rules.mjs'
import {
  pathLessons, startCoached, coachedPosition, coachedLeadIn, attemptCoached, reconsiderCoached,
  confirmCoached, finishCoached, continueCoached, reviewCoached, tryCoachedHighlight, hintCoached, validCoached,
} from '../dist/coached-path.mjs'

test('108 playable lessons keep the original sequence and introduce 100 distinct boards', () => {
  assert.equal(pathLessons.length, 108)
  assert.equal(new Set(pathLessons.map(l => l.id)).size, 108)
  assert.equal(new Set(pathLessons.map(l => l.title)).size, 108)
  assert.deepEqual(pathLessons.slice(0,8).map(l => l.id), [
    'your-first-plan','develop-with-purpose','answer-the-threat','king-goes-first',
    'make-the-king-safe','improve-a-quiet-piece','count-the-race','your-own-plan',
  ])
  const seen = new Set()
  assert.deepEqual(pathLessons.slice(0,4).map(l => l.theme), ['Full game','Opening','Middlegame','Endgame'])
  for (const [index, lesson] of pathLessons.entries()) {
    const session = startCoached(lesson.id)
    const board = coachedPosition(session)
    const lead = coachedLeadIn(lesson.id)
    assert.ok(validCoached(session))
    assert.equal(board.turn(), 'w')
    assert.ok(!board.isGameOver())
    assert.equal(board.fen(), lead.at(-1)?.after ?? START_FEN)
    if (lesson.theme !== 'Full game') assert.equal(lead.at(-1).color, 'b')
    assert.ok(hintCoached(session).length > 20)
    const layout = board.fen().split(' ')[0]
    if (index >= 8) {
      assert.notEqual(lesson.theme, pathLessons[index - 1].theme, lesson.id)
      assert.ok(!seen.has(layout), lesson.id + ' should introduce a fresh position')
      assert.ok(lesson.suggestedMove, lesson.id + ' needs a move to demonstrate its hint')
      assert.equal(board.move(lesson.suggestedMove).san, lesson.suggestedMove, lesson.id)
    }
    seen.add(layout)
  }
})

test('costly moves remain proposals; reconsider and confirm both preserve the real board', () => {
  const session = startCoached('answer-the-threat')
  const before = coachedPosition(session).fen()
  assert.equal(attemptCoached(session, '--'), false)
  assert.equal(attemptCoached(session, 'Qa9'), false)
  assert.ok(attemptCoached(session, 'h3'))
  assert.equal(session.phase, 'question')
  assert.deepEqual(session.moves, [])
  assert.match(session.pending.question, /bishop on a4/)
  assert.match(hintCoached(session), /pawn on b5/)
  assert.equal(coachedPosition(session).fen(), before)
  assert.ok(validCoached(structuredClone(session)))
  assert.ok(reconsiderCoached(session))
  assert.ok(validCoached(session))
  assert.ok(attemptCoached(session, 'h3'))
  const reply = session.pending.reply
  assert.ok(confirmCoached(session))
  assert.deepEqual(session.moves, ['h3', reply])
  assert.equal(reply, 'bxa4')
  assert.ok(validCoached(session))
  assert.equal(coachedPosition(session).get('a4').type, 'p')
  assert.equal(confirmCoached(session), false)
})

test('five learner turns offer a single review, free experiment, finish, or continued play', () => {
  const session = startCoached()
  session.moves = ['e4','e5','Nf3','Nc6','Bc4','Bc5','d3','Nf6']
  assert.ok(validCoached(session))
  assert.equal(reviewCoached(session), false)
  assert.ok(attemptCoached(session,'O-O'))
  assert.equal(session.phase,'highlight')
  assert.ok(validCoached(session))
  const saved = structuredClone(session)
  const original = tryCoachedHighlight(session, session.highlight.san)
  const before = new Chess(session.highlight.fen)
  const alternate = before.moves().find(san => san !== session.highlight.san)
  before.move(session.highlight.san)
  if (session.highlight.reply) before.move(session.highlight.reply)
  assert.equal(original.fen, before.fen())
  assert.equal(original.reply, session.highlight.reply)
  assert.equal(tryCoachedHighlight(session,'--'), null)
  const comparison = tryCoachedHighlight(session, alternate)
  assert.equal(comparison.san, alternate)
  const trialBoard = new Chess(session.highlight.fen)
  trialBoard.move(alternate)
  if (comparison.reply) trialBoard.move(comparison.reply)
  assert.equal(comparison.fen, trialBoard.fen())
  assert.deepEqual(session, saved)
  assert.ok(continueCoached(session))
  assert.equal(session.phase,'play')
  const next = coachedPosition(session).moves()[0]
  assert.ok(attemptCoached(session, next))
  if (session.pending) confirmCoached(session)
  assert.equal(session.phase,'play')
  assert.ok(validCoached(session))
  assert.ok(reviewCoached(session))
  assert.ok(finishCoached(session))
  assert.ok(validCoached(session))
  assert.equal(attemptCoached(session, 'a3'), false)
})

test('early mate from either side offers terminal review and no further play', () => {
  const lost = startCoached()
  lost.moves = ['f3','e5']
  assert.ok(attemptCoached(lost,'g4'))
  assert.equal(lost.pending.reply, 'Qh4#')
  assert.ok(confirmCoached(lost))
  const won = startCoached()
  won.moves = ['e4','e5','Bc4','Nc6','Qh5','Nf6']
  assert.ok(attemptCoached(won,'Qxf7#'))
  for (const session of [lost,won]) {
    assert.ok(coachedPosition(session).isCheckmate())
    assert.equal(session.phase,'highlight')
    assert.ok(validCoached(session))
    assert.equal(continueCoached(session),false)
    assert.ok(finishCoached(session))
    assert.ok(validCoached(session))
  }
  assert.equal(won.highlight.reply,null)
  assert.equal(tryCoachedHighlight(won,'Qxf7#').reply,null)
})

test('a learner move that repeats a position ends the game before Rowan replies', () => {
  const session = startCoached()
  session.moves = ['Nf3','Nf6','Nc3','Ng8','Nb1','Nf6','Nc3','Ng8']
  assert.ok(validCoached(session))
  assert.ok(attemptCoached(session,'Nb1'))
  assert.ok(coachedPosition(session).isThreefoldRepetition())
  assert.equal(session.moves.length,9)
  assert.equal(session.phase,'highlight')
  assert.ok(validCoached(session))
  assert.equal(continueCoached(session),false)
})

test('saves reject forged moves, proposals, review boards, and early completion', () => {
  const session = startCoached()
  for (const change of [{moves:['--']},{moves:['e4']},{phase:'highlight'},{phase:'complete'},{continued:true}]) {
    assert.equal(validCoached({...session,...change}),false)
  }
  session.moves = ['f3','e5']
  attemptCoached(session,'g4')
  assert.equal(validCoached({...session,pending:{...session.pending,reply:'Qz8#'}}),false)
  confirmCoached(session)
  assert.equal(validCoached({...session,highlight:{...session.highlight,fen:START_FEN}}),false)
  assert.equal(validCoached({...session,highlight:{...session.highlight,reply:null}}),false)
})
