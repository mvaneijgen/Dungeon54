import { Chess } from './vendor/chess-1.4.0.mjs'
import { courseById, matchesLessonMove } from './lesson-courses.mjs'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const notation = san => typeof san === 'string' && san.length > 0 && san.length <= 12 && san !== '--'

function play(board,san) {
  return notation(san) && board.move(san,{strict:true}).san === san
}

function replay(board,exchange) {
  if (!record(exchange) || board.turn() !== 'w' || board.isGameOver() || !play(board,exchange.san)) return false
  if (board.isGameOver()) return exchange.reply === null
  return play(board,exchange.reply)
}

// Only the saved exchanges are replayed. Opening a lesson never rolls a new opponent move.
export function validLesson(value) {
  if (!record(value) || typeof value.courseId !== 'string' || !Array.isArray(value.examples) || !Array.isArray(value.turns)
    || !Number.isInteger(value.exampleIndex) || !Number.isInteger(value.cursor)
    || value.cursor < 0 || !['examples','game','review','complete'].includes(value.phase)) return false
  const course=courseById(value.courseId)
  if (!course || course.id!==value.courseId || value.exampleIndex<0 || value.exampleIndex>=course.examples.length) return false
  if (value.reviewCourseId !== undefined && (!['review','complete'].includes(value.phase) || !courseById(value.reviewCourseId))) return false
  if (value.phase==='examples') {
    if (value.cursor!==0 || value.turns.length || ![value.exampleIndex,value.exampleIndex+1].includes(value.examples.length)) return false
  } else {
    if (value.exampleIndex!==course.examples.length-1 || value.examples.length!==course.examples.length) return false
    if (value.phase==='game' ? value.cursor!==0 : value.cursor>=value.turns.length) return false
  }
  try {
    for (const [i,exchange] of value.examples.entries()) {
      const board=new Chess(course.examples[i].fen)
      if (!notation(exchange?.san) || !matchesLessonMove(course.id,board,exchange.san) || !replay(board,exchange)) return false
    }
    if (value.lastTry !== undefined) {
      if (value.phase!=='examples' || value.examples.length!==value.exampleIndex || !notation(value.lastTry)) return false
      const board=new Chess(course.examples[value.exampleIndex].fen)
      if (matchesLessonMove(course.id,board,value.lastTry) || !play(board,value.lastTry)) return false
    }
    if (value.phase==='examples') return true
    const board=new Chess(course.fen)
    for (const exchange of value.turns) if (!replay(board,exchange)) return false
    return value.phase!=='game' || !board.isGameOver()
  } catch {
    return false
  }
}
