import { Chess, chooseReply, gameStatus } from './rules.mjs'
import { courseById, lessonChances } from './lesson-courses.mjs'
import { explainReply } from './journey-reply.mjs'

export function startLesson(id) {
  if (!courseById(id)) return null
  return {courseId:id, phase:'examples', exampleIndex:0, examples:[], turns:[], cursor:0}
}

function playLine(board, line) {
  board.move(line.san)
  if (line.reply) board.move(line.reply)
}

function gameBoard(session, count = session.turns.length) {
  const board = new Chess(courseById(session.courseId).fen)
  for (let i=0; i<count; i++) playLine(board,session.turns[i])
  return board
}

export function lessonPosition(session) {
  if (session.phase === 'examples') {
    const board = new Chess(courseById(session.courseId).examples[session.exampleIndex].fen)
    const line = session.examples[session.exampleIndex]
    if (line) playLine(board,line)
    return board
  }
  return gameBoard(session,session.phase === 'game' ? session.turns.length : session.cursor)
}

function tryMove(board,input) {
  try { return board.move(input) } catch { return null }
}

function guideRetry(id, move, example) {
  if (move.san.endsWith('#')) return 'You found checkmate! Try this setup again to practice '+courseById(id).skill.toLowerCase()+'.'
  const start = 'You tried '+move.san+'. '
  if (id === 'castle-to-safety') return start+'The king and rook still need to move together. '+example.hint
  if (id === 'knight-forks' && !move.san.endsWith('+')) return start+'Black can choose a reply without answering a check. '+example.hint
  if (id === 'loose-pieces' && ['b','n','r','q'].includes(move.captured)) {
    const recapture = new Chess(move.after).moves({verbose:true}).find(m => m.captured && m.to === move.to)
    if (recapture) return start+'Black can take back on '+move.to+' with '+recapture.san+'. '+example.hint
  }
  return start+example.hint
}

function exampleResult(id,example,line) {
  const before = new Chess(example.fen)
  const chance = lessonChances(id,before).find(candidate => candidate.san === line.san)
  if (!chance) return {ok:false,san:line.san,reply:null,text:guideRetry(id,before.move(line.san),example)}
  return {ok:true,...line,text:chance.text+' '+explainReply(example.fen,line.san,line.reply)}
}

export function lessonExampleReview(session,index = session.exampleIndex) {
  const example = courseById(session.courseId)?.examples[index]
  if (!example) return null
  const line = session.examples[index] || (index === session.exampleIndex && session.lastTry ? {san:session.lastTry,reply:null} : null)
  return line ? exampleResult(session.courseId,example,line) : null
}

export function playLesson(session,input) {
  if (session.phase !== 'examples' && session.phase !== 'game') return null
  const guided = session.phase === 'examples'
  if (guided && session.examples[session.exampleIndex]) return null
  const board = lessonPosition(session)
  if (board.isGameOver()) return null
  const before = board.fen()
  const move = tryMove(board,input)
  if (!move) return null
  const course = courseById(session.courseId)
  const example = course.examples[session.exampleIndex]
  const chance = guided ? lessonChances(course.id,new Chess(before)).find(option => option.san === move.san) : null
  if (guided && !chance) {
    session.lastTry = move.san
    return {ok:false,san:move.san,reply:null,text:guideRetry(course.id,move,example)}
  }
  const reply = chooseReply(board)
  if (reply) board.move(reply.san)
  const line = {san:move.san,reply:reply?.san ?? null}
  if (guided) {
    delete session.lastTry
    session.examples.push(line)
  } else {
    session.turns.push(line)
    if (board.isGameOver()) beginLessonReview(session)
  }
  const reason = line.reply ? explainReply(before,line.san,line.reply) : gameStatus(board).text+'.'
  return {ok:true,...line,text:(chance ? chance.text+' ' : '')+reason}
}

export function nextLessonExample(session) {
  if (session.phase !== 'examples' || !session.examples[session.exampleIndex]) return false
  if (session.exampleIndex + 1 < courseById(session.courseId).examples.length) session.exampleIndex++
  else session.phase = 'game'
  return true
}

export function beginLessonReview(session) {
  if (session.phase !== 'game' || !session.turns.length) return false
  session.phase = 'review'
  session.cursor = 0
  return true
}

export function resumeLessonGame(session) {
  if (session.phase !== 'review' || gameBoard(session).isGameOver()) return false
  session.phase = 'game'
  session.cursor = 0
  return true
}

// Recognition depends on the recorded board and actual move, including when a later
// course is used to revisit a skill. Keep repeated board renders cheap.
const chanceCache = new Map()
function chancesAt(id,board) {
  const key = id+'|'+board.fen()
  if (!chanceCache.has(key)) {
    if (chanceCache.size >= 512) chanceCache.delete(chanceCache.keys().next().value)
    chanceCache.set(key,lessonChances(id,board))
  }
  return chanceCache.get(key)
}

export function lessonReview(session,courseId = session.courseId) {
  const course = courseById(courseId)
  if (!course) return []
  const board = new Chess(courseById(session.courseId).fen)
  return session.turns.map((line,index) => {
    const before = board.fen()
    const chances = chancesAt(courseId,board)
    const used = chances.find(candidate => candidate.san === line.san)
    playLine(board,line)
    // An immediate mate is itself a successful finish and needs no correction.
    const suggested = !used && !line.san.endsWith('#') ? chances[0] : null
    const status = used ? 'used' : suggested ? 'missed' : 'other'
    const note = used ? used.text : suggested ? 'You played '+line.san+'. Another option was '+suggested.san+'. '+suggested.text :
      line.san.endsWith('#') ? 'You ended the game with '+line.san+'.' : 'You played '+line.san+'.'
    const replyNote = line.reply ? explainReply(before,line.san,line.reply) : gameStatus(board).text+'.'
    return {index,before,...line,status,opportunity:(used || suggested)?.san ?? null,text:note+' '+replyNote}
  })
}

export function finishLesson(session) {
  if (session.phase !== 'review') return false
  session.phase = 'complete'
  return true
}
