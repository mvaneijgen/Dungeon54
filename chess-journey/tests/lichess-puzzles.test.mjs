import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from '../dist/rules.mjs'
import { lichessPuzzles } from '../dist/lichess-puzzles.mjs'

function play(board, uci) {
  return board.move({ from:uci.slice(0,2), to:uci.slice(2,4), promotion:uci[4] })
}

test('each Lichess drill starts after the setup move and retains its complete legal solution', () => {
  const groups = new Map()
  for (const puzzle of lichessPuzzles) {
    assert.match(puzzle.id, /^lichess-[a-z0-9]+$/)
    assert.equal(puzzle.sourceUrl, 'https://lichess.org/training/' + puzzle.lichessId)
    assert.match(puzzle.gameUrl, /^https:\/\/lichess\.org\/(?:game\/)?[a-zA-Z0-9]{8}/)
    const board = new Chess(puzzle.sourceFen)
    play(board,puzzle.setup)
    assert.equal(board.fen(),puzzle.fen,puzzle.id)
    assert.equal(board.turn(),puzzle.side)
    assert.deepEqual(puzzle.solutions,puzzle.steps[0].solutions)
    assert.deepEqual(puzzle.steps.flatMap(s => [s.solutions[0], ...(s.reply ? [s.reply] : [])]),puzzle.line)
    assert.ok(puzzle.steps.length>=2 && puzzle.steps.length<=3)
    for (const step of puzzle.steps) {
      assert.ok(step.hint && step.goal && step.feedback)
      for (const [alternative, why] of Object.entries(step.mistakes)) {
        assert.ok(why && !step.solutions.includes(alternative))
        play(new Chess(board.fen()),alternative)
      }
      for (const alternate of step.solutions.slice(1)) {
        const extra = new Chess(board.fen())
        play(extra,alternate)
        assert.ok(!step.reply && extra.isCheckmate())
      }
      play(board,step.solutions[0])
      if (step.reply) play(board,step.reply)
    }
    if (puzzle.category==='Checkmates') assert.ok(board.isCheckmate(),puzzle.id)
    groups.set([puzzle.side,puzzle.category,puzzle.difficulty].join('/'),
      1 + (groups.get([puzzle.side,puzzle.category,puzzle.difficulty].join('/')) || 0))
  }
  assert.equal(lichessPuzzles.length,96)
  assert.equal(new Set(lichessPuzzles.map(p=>p.id)).size,96)
  assert.equal(new Set(lichessPuzzles.map(p=>p.fen)).size,96)
  assert.equal(groups.size,12)
  assert.ok([...groups.values()].every(n=>n===8))
})
