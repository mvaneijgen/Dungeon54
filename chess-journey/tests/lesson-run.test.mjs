import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from '../dist/rules.mjs'
import { lessons } from '../dist/curriculum.mjs'
import { lichessPuzzles } from '../dist/lichess-puzzles.mjs'
import { decisionIndex, judgeLesson, learnerColor } from '../dist/lesson-run.mjs'

test('Family Fork needs the payoff after the king moves and preserves the position on a wrong guess', () => {
  const lesson = lessons.find(p => p.id === 'family-fork')
  const game = new Chess(lesson.fen)
  const wrong = Object.keys(lesson.steps[0].mistakes)[0]
  assert.equal(judgeLesson(lesson,game,wrong).correct,false)
  assert.equal(game.fen(),lesson.fen)
  const fork = judgeLesson(lesson,game,'d5c7')
  assert.equal(fork.last,false)
  game.move('d5c7')
  assert.equal(judgeLesson(lesson,game,'e8d8'),null)
  game.move(fork.reply)
  assert.equal(decisionIndex(lesson,game.history({verbose:true})),1)
  assert.equal(judgeLesson(lesson,game,'c7a8').last,true)
})

test('Black learns from the original side of each real-game position', () => {
  for (const lesson of lichessPuzzles.filter(p => learnerColor(p) === 'b')) {
    const game = new Chess(lesson.fen)
    for (const [i,step] of lesson.steps.entries()) {
      assert.equal(game.turn(),'b')
      const result = judgeLesson(lesson,game,step.solutions[0])
      assert.equal(result.correct,true)
      assert.equal(result.last,i === lesson.steps.length-1)
      game.move(step.solutions[0])
      if (result.reply) game.move(result.reply)
    }
  }
})
