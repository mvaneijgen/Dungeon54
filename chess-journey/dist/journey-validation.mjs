import { Chess } from './vendor/chess-1.4.0.mjs'
import { journeyStarts, reviewMoments } from './journey-chapters.mjs'

const grades = ['great','good','inaccuracy','mistake']
const text = (value,limit) => typeof value === 'string' && value.length > 0 && value.length <= limit

function replay(board, line, legal) {
  if (!line || !legal.has(line.san) || !grades.includes(line.assessment?.grade)
    || !text(line.assessment.title,256) || !text(line.assessment.text,4096)
    || !(line.assessment.alternative === null || legal.has(line.assessment.alternative))) return false
  board.move(line.san,{strict:true})
  if (line.reply === null) return board.isGameOver()
  // chess.js accepts an analysis-only null move even when strict SAN is requested.
  return text(line.reply,12) && line.reply !== '--' && !board.isGameOver() && board.move(line.reply,{strict:true}).san === line.reply
}

// Saved lines are input on both the server and the browser. Replay the recorded
// moves without searching for the best move or generating a new opponent reply.
export function validJourney(value) {
  const chapter = journeyStarts.find(item => item.id === value?.startId)
  if (!chapter || value.fen !== chapter.fen || typeof value.id !== 'string'
    || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value.id)
    || (value.mode !== undefined && !['long','quick'].includes(value.mode))
    || !Array.isArray(value.moves) || !Array.isArray(value.turns) || value.moves.length > 2*value.turns.length
    || (value.mode !== 'long' && value.turns.length > 3)
    || !Number.isInteger(value.cursor) || value.cursor < 0 || !['play','review','complete'].includes(value.phase)) return false
  if (value.phase === 'play' ? value.cursor !== 0 || (value.mode !== 'long' && value.turns.length === 3) : value.cursor >= value.turns.length) return false
  const game = new Chess(chapter.fen)
  let ply = 0
  try {
    for (const turn of value.turns) {
      if (game.isGameOver() || game.turn() !== 'w' || game.fen() !== turn?.before
        || ![null,'attack','protect','develop'].includes(turn.intent) || !Array.isArray(turn.attempts)
        || value.phase === 'play' && turn.attempts.length) return false
      const legal = new Set(game.moves())
      if (turn.attempts.length > legal.size || !replay(game,turn,legal) || value.moves[ply++] !== turn.san) return false
      if (turn.expectedReply!==undefined) {
        if (!turn.reply || !text(turn.expectedReply,12)) return false
        const expected=new Chess(turn.before)
        expected.move(turn.san,{strict:true})
        if (!expected.moves().includes(turn.expectedReply)) return false
      }
      if (turn.reply && value.moves[ply++] !== turn.reply) return false
      const seen = new Set()
      for (const attempt of turn.attempts) {
        if (seen.has(attempt?.san) || !replay(new Chess(turn.before),attempt,legal)) return false
        seen.add(attempt.san)
      }
      if (turn.selectedSan !== undefined && turn.selectedSan !== turn.san && !seen.has(turn.selectedSan)) return false
    }
    return ply === value.moves.length && (value.phase !== 'play' || !game.isGameOver()) &&
      (value.phase !== 'complete' || value.cursor >= reviewMoments(value).at(-1))
  } catch {
    return false
  }
}
