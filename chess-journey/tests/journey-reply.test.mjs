import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess, START_FEN } from '../dist/rules.mjs'
import { journeyStarts } from '../dist/journey-chapters.mjs'
import { explainReply } from '../dist/journey-reply.mjs'

test('captures identify the real attacker, captured piece, and capture square', () => {
  assert.match(explainReply(journeyStarts[1].fen,'Bxf6','Nxf6'),/knight on d7 recaptured your bishop on f6/)
  const enPassant = '4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1'
  assert.match(explainReply(enPassant,'e4','dxe3'),/pawn on d4 captured your pawn on e4/)
})

test('replies distinguish blocking, escaping check, and a castle delivering check', () => {
  const bishopCheck = '4k3/2p5/8/8/2B5/8/P7/4K3 w - - 0 1'
  assert.match(explainReply(bishopCheck,'Bb5+','c6'),/pawn on c6 blocked the check/)
  assert.match(explainReply(bishopCheck,'Bb5+','Kf7'),/king from e8 to f7 to escape your check/)
  const castle = 'r3k2r/8/8/8/8/8/P7/5K2 w kq - 0 1'
  const reply = explainReply(castle,'a3','O-O+')
  assert.match(reply,/castled, moving the king to g8/)
  assert.match(reply,/checked your king/)
})

test('explains mate by either side and draw before an opponent reply', () => {
  const foolsMate = new Chess()
  foolsMate.move('f3')
  foolsMate.move('e5')
  assert.match(explainReply(foolsMate.fen(),'g4','Qh4#'),/queen delivered checkmate on h4/)
  const scholarsMate = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
  assert.match(explainReply(scholarsMate,'Qxf7#',null),/ended the game in checkmate/)
  const stalemate = 'k7/8/2K5/8/1Q6/8/8/8 w - - 0 1'
  assert.match(explainReply(stalemate,'Qb6',null),/ended in a draw/)
  assert.equal(explainReply(START_FEN,'e4',null),'')
})
