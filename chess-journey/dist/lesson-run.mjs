import { Chess, chooseReply } from './rules.mjs'
import { judgeRematch } from './practice.mjs'

const pieceNames = { p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king' }

export function uci(move) {
  return move.from + move.to + (move.promotion || '')
}

export function learnerColor(lesson) {
  return lesson?.fen.split(' ')[1] || 'w'
}

export function decisionIndex(lesson, history) {
  return history.filter(move => move.color === learnerColor(lesson)).length
}

// Judge on a copy so an unsuccessful guess never disturbs a learned sequence.
export function judgeLesson(lesson, game, input) {
  const index = decisionIndex(lesson, game.history({verbose:true}))
  const step = lesson.steps[index]
  if (!step || game.turn() !== learnerColor(lesson)) return null
  const trial = new Chess(game.fen())
  const move = trial.move(input)
  const code = uci(move)
  const last = index === lesson.steps.length - 1
  if (lesson.rematch) {
    const result = judgeRematch(lesson.rematch, input)
    return {correct:result.correct, text:result.feedback, reply:result.correct ? result.reply : null, last:true}
  }
  if (step.solutions.includes(code) || (lesson.source === 'Lichess' && trial.isCheckmate())) {
    const earlyMate = !step.solutions.includes(code)
    return {
      correct:true, last:last || earlyMate, reply:earlyMate ? null : step.reply,
      text:earlyMate ? move.san+' also gives checkmate. The king has no escape.' : step.feedback
    }
  }
  let text = step.mistakes?.[code]
  if (!text) {
    const response = chooseReply(trial)
    const side = trial.turn() === 'b' ? 'Black' : 'White'
    const consequence = response?.captured ? side+' can play '+response.san+' and take your '+pieceNames[response.captured]+'.' :
      response?.san.endsWith('#') ? side+' has checkmate with '+response.san+'.' : 'Try another idea for this position.'
    text = move.san+' is legal. '+consequence+' '+step.goal
  }
  return {correct:false, text}
}
