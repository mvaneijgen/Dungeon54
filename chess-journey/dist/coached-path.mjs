import { Chess, analyzeMove, chooseReply, gameStatus } from './rules.mjs'
import { explainReply } from './journey-reply.mjs'
import { pathLessons } from './coached-content.mjs'

export { pathLessons }

const checkpoint = 5
const names = {p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king'}
const values = {p:1, n:3, b:3, r:5, q:9, k:0}
const lessons = new Map(pathLessons.map(lesson => [lesson.id, lesson]))

export function coachedLeadIn(lessonId) {
  const lesson = lessons.get(lessonId)
  const board = new Chess(lesson.initialFen)
  return lesson.leadIn.map(san => board.move(san))
}

function setupBoard(lesson) {
  const board = new Chess(lesson.initialFen)
  for (const san of lesson.leadIn) board.move(san)
  return board
}

export function startCoached(lessonId = pathLessons[0].id) {
  if (!lessons.has(lessonId)) throw new Error('Unknown coached lesson.')
  return {
    id:crypto.randomUUID(), lessonId, moves:[], phase:'play', continued:false,
    pending:null, highlight:null, lastComment:'',
  }
}

export function coachedPosition(session) {
  const board = setupBoard(lessons.get(session.lessonId))
  for (const san of session.moves) board.move(san)
  return board
}

function tryMove(board, input) {
  try {
    if (!input || input === '--') return null
    const move = board.move(input)
    if (move.san === '--') {
      board.undo()
      return null
    }
    return move
  } catch {
    return null
  }
}

function targetSquare(move) {
  return move.isEnPassant() ? move.to[0] + move.from[1] : move.to
}

// Warn only about a concrete consequence Rowan will actually play. Discount the
// player's initial capture and any immediate legal recapture before raising a question.
function costlyReply(board, move, reply) {
  if (!reply) return false
  if (reply.san.endsWith('#')) return true
  if (!reply.captured || values[reply.captured] < 3) return false
  const after = new Chess(board.fen())
  after.move(reply.san)
  const canRecapture = after.moves({verbose:true}).some(next => next.captured && targetSquare(next) === reply.to)
  const cost = values[reply.captured] - (values[move.captured] || 0) - (canRecapture ? values[reply.promotion || reply.piece] : 0)
  return cost >= 2
}

function coachQuestion(before, board, move, reply) {
  if (!costlyReply(board, move, reply)) return null
  const assessment = analyzeMove(before, move.san)
  if (assessment.grade !== 'mistake' || !assessment.alternative) return null
  const mate = reply.san.endsWith('#')
  const target = targetSquare(reply)
  return {
    san:move.san, reply:reply.san,
    question:mate
      ? 'After that move, can Black give a check your king cannot escape?'
      : 'After that move, who can take your ' + names[reply.captured] + ' on ' + target + '?',
    hint:(mate ? 'Black has checkmate with ' + reply.san : 'The black ' + names[reply.piece] + ' on ' + reply.from + ' can take on ' + target)
      + '. Try looking at ' + assessment.alternative + ' instead.',
  }
}

function saveTurn(session, board, move, reply) {
  session.moves.push(move.san)
  if (reply) {
    board.move(reply.san)
    session.moves.push(reply.san)
  }
  session.lastComment = reply ? explainReply(move.before, move.san, reply.san) : gameStatus(board).text
  session.pending = null
  session.phase = 'play'
  if (board.isGameOver() || (!session.continued && session.moves.length >= 2 * checkpoint)) {
    showHighlight(session)
  }
  return true
}

export function attemptCoached(session, input) {
  if (session.phase !== 'play') return false
  const before = coachedPosition(session)
  if (before.isGameOver()) return false
  const board = new Chess(before.fen())
  const move = tryMove(board, input)
  if (!move) return false
  // Keep the full move history for draws by repetition and reply selection.
  before.move(move.san)
  const reply = chooseReply(before)
  before.undo()
  const pending = coachQuestion(before, board, move, reply)
  if (pending) {
    session.pending = pending
    session.phase = 'question'
    return true
  }
  before.move(move.san)
  return saveTurn(session, before, move, reply)
}

export function reconsiderCoached(session) {
  if (session.phase !== 'question') return false
  session.pending = null
  session.phase = 'play'
  return true
}

export function confirmCoached(session) {
  if (session.phase !== 'question') return false
  const board = coachedPosition(session)
  const move = board.move(session.pending.san)
  const reply = {san:session.pending.reply}
  return saveTurn(session, board, move, reply)
}

function teachingPoint(before, move, reply) {
  if (move.san.endsWith('#')) return {weight:10, text:'Your ' + names[move.piece] + ' delivered checkmate on ' + move.to + '.'}
  if (reply && (reply.san.endsWith('#') || (reply.captured && (!move.captured || values[reply.captured] > values[move.captured])))) {
    return {weight:reply.san.endsWith('#') ? 10 : 7, text:explainReply(move.before, move.san, reply.san)}
  }
  if (move.promotion) return {weight:9, text:'Your pawn reached ' + move.to + ' and became a ' + names[move.promotion] + '.'}
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    return {weight:6, text:'Castling brought your king to ' + move.to + ' and moved your rook off its starting square.'}
  }
  const after = new Chess(move.after)
  if (move.piece !== 'k' && before.isAttacked(move.from, 'b') && !after.isAttacked(move.to, 'b')) {
    return {weight:6, text:'Your ' + names[move.piece] + ' was under attack on ' + move.from + '. Moving to ' + move.to + ' took it out of reach.'}
  }
  if (move.captured) return {weight:5, text:'Your ' + names[move.piece] + ' took the black ' + names[move.captured] + ' on ' + targetSquare(move) + '.'}
  if (move.piece === 'k' && before.board().flat().filter(Boolean).length <= 5) {
    return {weight:5, text:'Your king stepped from ' + move.from + ' to ' + move.to + '. From there it controls the squares next to it.'}
  }
  const target = after.board().flat().find(p => p?.color === 'b' && after.attackers(p.square, 'w').includes(move.to))
  if (target) return {weight:4, text:'From ' + move.to + ', your ' + names[move.piece] + ' attacks the black ' + names[target.type] + ' on ' + target.square + '.'}
  if ('nb'.includes(move.piece) && move.from[1] === '1') {
    return {weight:3, text:'You brought your ' + names[move.piece] + ' off the back rank to ' + move.to + '. Which squares can it reach from there?'}
  }
  return {weight:1, text:'You moved your ' + names[move.piece] + ' from ' + move.from + ' to ' + move.to + '. What other square would give it a useful job?'}
}

function showHighlight(session) {
  const board = setupBoard(lessons.get(session.lessonId))
  let best = null
  // After a long game, pick a moment from the last five learner turns.
  const first = Math.max(0, Math.ceil(session.moves.length / 2) - checkpoint) * 2
  for (let i = 0; i < session.moves.length; i += 2) {
    const move = board.move(session.moves[i])
    const reply = session.moves[i+1] ? board.move(session.moves[i+1]) : null
    if (i < first) continue
    const point = teachingPoint(new Chess(move.before), move, reply)
    if (!best || point.weight > best.weight) {
      best = {weight:point.weight, fen:move.before, from:move.from, to:move.to, san:move.san, reply:reply?.san ?? null, text:point.text}
    }
  }
  const {weight, ...highlight} = best
  session.highlight = highlight
  session.phase = 'highlight'
}

export function reviewCoached(session) {
  if (session.phase !== 'play' || session.moves.length < 2 * checkpoint) return false
  showHighlight(session)
  return true
}

export function continueCoached(session) {
  if (session.phase !== 'highlight' || coachedPosition(session).isGameOver()) return false
  session.phase = 'play'
  session.continued = true
  session.highlight = null
  return true
}

export function finishCoached(session) {
  if (session.phase !== 'highlight') return false
  session.phase = 'complete'
  return true
}

function highlightBoard(session) {
  const board = setupBoard(lessons.get(session.lessonId))
  for (const san of session.moves) {
    if (board.fen() === session.highlight.fen) break
    board.move(san)
  }
  return board
}

export function tryCoachedHighlight(session, input) {
  if (!session.highlight) return null
  const board = highlightBoard(session)
  const move = tryMove(board, input)
  if (!move) return null
  const reply = move.san === session.highlight.san ? session.highlight.reply : chooseReply(board)?.san ?? null
  const point = teachingPoint(new Chess(move.before), move, null).text
  if (reply) board.move(reply)
  const comment = reply ? explainReply(move.before, move.san, reply) : gameStatus(board).text
  return {san:move.san, reply, text:[point, comment].filter(Boolean).join(' '), from:move.from, to:move.to, fen:board.fen()}
}

export function hintCoached(session) {
  if (session.pending) return session.pending.hint
  const lesson = lessons.get(session.lessonId)
  const board = session.highlight ? highlightBoard(session) : coachedPosition(session)
  if (board.fen() === setupBoard(lesson).fen()) return lesson.hint
  const move = chooseReply(board)
  if (!move) return gameStatus(board).text
  const point = teachingPoint(board, move, null)
  return 'Try ' + move.san + '. ' + point.text
}

// Saves come back through the API. Validate the move log and its phase boundaries
// without running the coaching search on the server.
export function validCoached(session) {
  if (!session || !lessons.has(session.lessonId) || typeof session.id !== 'string' || !session.id
      || session.id.length > 100 || !Array.isArray(session.moves) || session.moves.length > 12000 || typeof session.continued !== 'boolean'
      || typeof session.lastComment !== 'string' || session.lastComment.length > 1000
      || !['play','question','highlight','complete'].includes(session.phase)) return false
  try {
    const board = setupBoard(lessons.get(session.lessonId))
    const learnerMoves = []
    for (const san of session.moves) {
      if (typeof san !== 'string' || board.isGameOver()) return false
      const move = tryMove(board, san)
      if (!move || move.san !== san) return false
      if (move.color === 'w') learnerMoves.push(move)
    }
    const over = board.isGameOver()
    if (!over && board.turn() !== 'w') return false
    if (session.continued && learnerMoves.length < checkpoint) return false
    if (!session.continued && learnerMoves.length > checkpoint) return false
    if (session.phase === 'highlight' || session.phase === 'complete') {
      const h = session.highlight
      return session.pending === null && (over || learnerMoves.length >= checkpoint)
        && !!h && typeof h.text === 'string' && h.text.length <= 1000
        && learnerMoves.some((m, i) => m.before === h.fen && m.san === h.san && m.from === h.from && m.to === h.to
          && (session.moves[i * 2 + 1] ?? null) === h.reply)
    }
    if (session.highlight !== null || over || (!session.continued && learnerMoves.length >= checkpoint)) return false
    if (session.phase === 'play') return session.pending === null
    const p = session.pending
    if (!p || typeof p.question !== 'string' || p.question.length > 400 || typeof p.hint !== 'string' || p.hint.length > 400) return false
    const move = tryMove(board, p.san)
    if (!move || move.san !== p.san || board.isGameOver()) return false
    const reply = tryMove(board, p.reply)
    return !!reply && reply.san === p.reply && (reply.captured !== undefined || reply.san.endsWith('#'))
  } catch {
    return false
  }
}
