import { chapterOutcome, reviewMoments } from './journey-chapters.mjs'
import { Chess } from './vendor/chess-1.4.0.mjs'

export function notebookSummary(session,date) {
  const moments = reviewMoments(session)
  const turn = moments.map(i=>session.turns[i]).find(t=>['mistake','great'].includes(t.assessment.grade)) || session.turns[moments[0]]
  const board=new Chess(turn.before), move=board.move(turn.san), reply=turn.reply && board.move(turn.reply)
  const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'}
  const highlightReason = reply?.captured ? 'Rowan took your '+names[reply.captured]+' after '+turn.san :
    move.san.endsWith('#') ? 'Mate with your '+names[move.piece]+' on '+move.to :
    move.captured ? 'Your '+names[move.piece]+' took the '+names[move.captured]+' on '+move.to :
    'Your '+names[move.piece]+' from '+move.from+' to '+move.to
  return {id:session.id,startId:session.startId,mode:session.mode || 'quick',date,turns:session.turns.length,
    fen:turn.before,highlightSan:turn.san,highlightReason,goalMet:chapterOutcome(session)?.met ?? null}
}

// The original game is immutable. A stale review can add a previously unseen
// experiment, while the latest review keeps its place and its selected line.
export function mergeNotebook(stored,incoming,useIncomingView) {
  if (stored.startId !== incoming.startId || (stored.mode || 'quick') !== (incoming.mode || 'quick')
    || stored.moves.length !== incoming.moves.length || stored.moves.some((move,i)=>move!==incoming.moves[i])) return null
  const merged = structuredClone(stored)
  for (const [i,turn] of merged.turns.entries()) {
    const update = incoming.turns[i]
    const known = new Set(turn.attempts.map(a=>a.san))
    for (const attempt of update.attempts) if (!known.has(attempt.san)) turn.attempts.push(attempt)
    if (useIncomingView) {
      turn.intent = update.intent
      if (update.expectedReply) turn.expectedReply = update.expectedReply
      else delete turn.expectedReply
      if (update.selectedSan) turn.selectedSan = update.selectedSan
    }
  }
  if (useIncomingView) {
    merged.cursor = incoming.cursor
    merged.phase = incoming.phase
  }
  return merged
}

export function mergeRematchSchedule(previous,current) {
  if (!previous) return current
  if (previous.sourceSession) current.sourceSession=previous.sourceSession
  if (previous.laterSessions || current.laterSessions) current.laterSessions=[...new Set([
    ...(previous.laterSessions || []),...(current.laterSessions || []),
  ])].filter(id=>id!==current.sourceSession).slice(0,2)
  if (previous.followupLessonId && (!current.followupLessonId || previous.followupDone ||
    previous.followupLessonId===current.followupLessonId && !current.followupDone && (previous.followupMoves?.length || 0)>(current.followupMoves?.length || 0))) {
    current.followupLessonId=previous.followupLessonId
    current.followupMoves=previous.followupMoves || []
  }
  if (previous.followupDone) current.followupDone=true
  return current
}
