import { Chess, analyzeMove, chooseReply } from './rules.mjs'

import { journeyStarts, reviewMoments } from './journey-chapters.mjs'
export { journeyStarts, reviewMoments, chapterOutcome } from './journey-chapters.mjs'

export function nextJourneyId(session) {
  const index = journeyStarts.findIndex(start => start.id === session?.startId)
  return journeyStarts[(index+1) % journeyStarts.length].id
}

export function startJourney(startId = journeyStarts[0].id, mode = 'quick') {
  const start = journeyStarts.find(item => item.id === startId)
  if (!start) throw new Error('Unknown journey position.')
  if (!['quick','long'].includes(mode)) throw new Error('Unknown journey length.')
  return { id:crypto.randomUUID(), startId, mode, fen:start.fen, moves:[], turns:[], phase:'play', cursor:0 }
}

function playPosition(session) {
  const game = new Chess(session.fen)
  for (const san of session.moves) game.move(san)
  return game
}

export function journeyPosition(session) {
  if (session.phase === 'review') return new Chess(session.turns[session.cursor].before)
  return playPosition(session)
}

function exchange(game,input) {
  let move
  try { move = game.move(input) } catch { return null }
  game.undo()
  if (!move || move.san === '--' || game.turn() !== 'w' || game.isGameOver()) return null
  const assessment = analyzeMove(game,move)
  game.move(move)
  const choice = chooseReply(game)
  const reply = choice && game.move(choice)
  return { san:move.san, reply:reply?.san || null, assessment }
}

export function playJourney(session,input) {
  if (session.phase !== 'play') return null
  const game = playPosition(session)
  const before = game.fen()
  const result = exchange(game,input)
  if (!result) return null
  const turn = { before, ...result, intent:null, attempts:[] }
  session.turns.push(turn)
  session.moves.push(turn.san)
  if (turn.reply) session.moves.push(turn.reply)
  if (session.mode !== 'long' && session.turns.length === 3 || game.isGameOver()) beginJourneyReview(session)
  return turn
}

export function beginJourneyReview(session) {
  if (session.phase !== 'play' || !session.turns.length) return false
  session.phase = 'review'
  session.cursor = reviewMoments(session)[0]
  return true
}

export function reviewJourney(session,index) {
  if (session.phase === 'play' || !Number.isInteger(index) || !session.turns[index]) return false
  session.phase = 'review'
  session.cursor = index
  return true
}

export function compareJourney(session,input) {
  if (session.phase !== 'review') return null
  const turn = session.turns[session.cursor]
  const game = new Chess(turn.before)
  let san
  try { san = game.move(input).san } catch { return null }
  game.undo()
  const index = turn.attempts.findIndex(attempt => attempt.san === san)
  if (index >= 0) {
    const [existing] = turn.attempts.splice(index,1)
    turn.attempts.push(existing)
    return existing
  }
  // Repeating the actual move replays the recorded reply; a new idea gets its own reply.
  const result = san === turn.san
    ? {san, reply:turn.reply, assessment:{...turn.assessment}}
    : exchange(game,input)
  if (result) turn.attempts.push(result)
  return result
}

export function advanceJourney(session) {
  if (session.phase !== 'review') return false
  const next = reviewMoments(session).find(i => i > session.cursor)
  if (next !== undefined) session.cursor = next
  else session.phase = 'complete'
  return true
}
