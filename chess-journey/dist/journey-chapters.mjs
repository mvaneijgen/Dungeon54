import { Chess } from './vendor/chess-1.4.0.mjs'

export const journeyStarts = [
  {
    id:'open-diagonal', title:'The bishop’s view',
    goal:'Your bishop on b3 looks toward the black king. Can you support it or give another piece room?',
    fen:'r1bqr1k1/bpp2ppp/p1np1n2/4p3/4P3/1BPP1N2/PP1N1PPP/R1BQR1K1 w - - 4 10',
  },
  {
    id:'central-tension', title:'A crowded center',
    goal:'Your knights and bishops are out. Look for a loose piece before you decide where to push.',
    fen:'r1bq1rk1/3nbppp/p1p1pn2/1p4B1/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 11',
  },
  {
    id:'queenside-space', title:'Room on the queenside',
    goal:'Your b-pawn has claimed some space. Which of your pieces could use the squares behind it?',
    fen:'r2q1rk1/1pp1bppp/pnn1b3/4p3/1P6/P1NP1NP1/4PPBP/R1BQ1RK1 w - - 0 11',
  },
  {
    id:'castle-before-the-storm', title:'A roof for your king', objective:'Castle your king',
    goal:'The center is open and your king is still on e1. Get it to shelter by castling.',
    fen:'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
  },
  {
    id:'race-to-eight', title:'The last two steps', objective:'Promote a pawn',
    goal:'Your b-pawn has slipped past the black king. Reach the back rank and choose its new piece.',
    fen:'8/1P5k/8/5K2/8/8/8/8 w - - 0 1',
  },
  {
    id:'corner-rook', title:'The corner shop', objective:'Capture the black rook',
    goal:'A knight can make the king move and leave the rook behind. Find a way to take the rook on a8.',
    fen:'r3k3/pp3pp1/8/3N4/8/8/PP3PPP/5RK1 w q - 0 1',
  },
  {
    id:'three-knight-night', title:'Three knights, one fork', objective:'Fork the king and rook with a knight',
    goal:'Three knights and no queen. Can one knight check the black king and attack the rook at the same time?',
    fen:'3r3k/pp4pp/8/4N3/8/2N5/PP4PP/1N4K1 w - - 0 1',
  },
  {
    id:'rook-rescue', title:'Two rooks in trouble', objective:'Keep both rooks out of reach',
    goal:'The bishop on c5 threatens your f2 rook. Save both rooks and keep them clear of attack after Rowan replies.',
    fen:'4k3/p1p4p/8/2b5/8/8/P4RPP/R6K w - - 0 1',
  },
  {
    id:'pawn-bait', title:'The price of a pawn', objective:'Trade a pawn for a piece',
    goal:'Offer your b-pawn with check. If Rowan takes the bait, capture the piece that took your pawn on your very next move.',
    fen:'k2n4/2K4p/1PN5/8/8/8/8/1R6 w - - 0 1',
  },
]

export function chapterOutcome(session) {
  const chapter = journeyStarts.find(item => item.id === session?.startId)
  if (!chapter?.objective) return null
  const board=new Chess(session.fen)
  let pawnTaker=null
  for(const turn of session.turns) {
    const move=board.move(turn.san)
    if (chapter.id==='castle-before-the-storm' && move.san.startsWith('O-O')) return {met:true,text:'You castled your king to shelter.'}
    if (chapter.id==='race-to-eight' && move.promotion) return {met:true,text:'Your pawn reached the back rank and promoted.'}
    if (chapter.id==='corner-rook' && move.captured==='r') return {met:true,text:'You captured the black rook.'}
    if (chapter.id==='three-knight-night' && move.piece==='n' && board.isCheck()) {
      const fork=board.board().flat().filter(p=>p?.color==='b' && ['k','r'].includes(p.type) && board.attackers(p.square,'w').includes(move.to))
      if (['k','r'].every(type=>fork.some(p=>p.type===type))) return {met:true,text:'Your knight checked the king and attacked the rook.'}
    }
    if (chapter.id==='pawn-bait' && move.to===pawnTaker && move.captured) return {met:true,text:'You gave up a pawn and took the piece that captured it.'}
    const reply=turn.reply && board.move(turn.reply)
    pawnTaker=move.piece==='p' && move.to[0]==='b' && move.san.includes('+') && reply?.captured==='p' && reply.to===move.to
      && ['n','b','r','q'].includes(reply.piece) ? reply.to : null
    if (chapter.id==='rook-rescue' && reply) {
      const rooks=board.board().flat().filter(p=>p?.type==='r' && p.color==='w')
      if (rooks.length===2 && rooks.every(r=>!board.isAttacked(r.square,'b'))) return {met:true,text:'Both rooks survived Rowan’s reply on safe squares.'}
    }
  }
  return {met:false,text:chapter.objective}
}

export function reviewMoments(session) {
  const indices = session.turns.map((_,i)=>i)
  if (session.mode !== 'long' || indices.length <= 3) return indices
  const grade = i => session.turns[i].assessment.grade
  const pick = grades => grades.map(g=>indices.find(i=>grade(i)===g)).find(i=>i!==undefined)
  const strong = pick(['great','good']), missed = pick(['mistake','inaccuracy'])
  const chosen = new Set([strong,missed].filter(i=>i!==undefined))
  for (const i of [indices.at(-1),0,...indices]) {
    chosen.add(i)
    if (chosen.size === 3) break
  }
  return [...chosen].sort((a,b)=>a-b)
}
