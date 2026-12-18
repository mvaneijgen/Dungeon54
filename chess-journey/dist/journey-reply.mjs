import { Chess } from './rules.mjs'

const names = { p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king' }
const values = { p:1, n:3, b:3, r:5, q:9, k:10 }

// Describe the recorded reply. A coach's suggested line can differ from the move played.
export function explainReply(before, moveSan, replySan) {
  const board = new Chess(before)
  const original = board.move(moveSan)
  if (!replySan) {
    if (board.isCheckmate()) return 'Your move ended the game in checkmate.'
    if (board.isGameOver()) return 'The game ended in a draw before Rowan could reply.'
    return ''
  }
  const inCheck = board.isCheck()
  const previousTargets = board.board().flat().filter(p => p?.color === 'w' && board.isAttacked(p.square,'b')).map(p => p.square)
  const reply = board.move(replySan)
  if (reply.san.endsWith('#')) return 'Rowan’s '+names[reply.piece]+' delivered checkmate on '+reply.to+'.'
  const check = board.isCheck() ? ' The move also checked your king.' : ''
  if (reply.isKingsideCastle() || reply.isQueensideCastle()) return 'Rowan castled, moving the king to '+reply.to+' and bringing the rook closer to the center.'+check
  if (reply.captured) {
    const target = reply.isEnPassant() ? reply.to[0]+reply.from[1] : reply.to
    const verb = original.captured && reply.to === original.to ? 'recaptured' : 'captured'
    return 'Rowan’s '+names[reply.piece]+' on '+reply.from+' '+verb+' your '+names[reply.captured]+' on '+target+
      (reply.promotion?' and promoted to a '+names[reply.promotion]:'')+'.'+check
  }
  if (reply.promotion) return 'Rowan’s pawn reached '+reply.to+' and became a '+names[reply.promotion]+'.'+check
  if (board.isCheck()) return 'Rowan played '+reply.san+' and checked your king. Your next move must answer that check.'
  if (inCheck) return reply.piece==='k' ? 'Rowan moved the king from '+reply.from+' to '+reply.to+' to escape your check.' :
    'Rowan’s '+names[reply.piece]+' on '+reply.to+' blocked the check.'
  const targets = board.board().flat().filter(p => p?.color==='w' && board.attackers(p.square,'b').includes(reply.to))
    .sort((a,b) => Number(previousTargets.includes(a.square))-Number(previousTargets.includes(b.square)) || values[b.type]-values[a.type])
  if (targets.length) return 'From '+reply.to+', Rowan’s '+names[reply.piece]+' attacks your '+names[targets[0].type]+' on '+targets[0].square+'.'
  const guarded = board.board().flat().filter(p => p?.color==='b' && p.type!=='k' && board.attackers(p.square,'b').includes(reply.to))
    .sort((a,b) => values[b.type]-values[a.type])
  if (guarded.length) return 'From '+reply.to+', Rowan’s '+names[reply.piece]+' protects the '+names[guarded[0].type]+' on '+guarded[0].square+'.'
  return 'Rowan moved the '+names[reply.piece]+' from '+reply.from+' to '+reply.to+'.'
}
