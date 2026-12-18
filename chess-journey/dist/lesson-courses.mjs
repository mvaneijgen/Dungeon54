import { Chess } from './vendor/chess-1.4.0.mjs'

// Tactical positions come from real games in the club's CC0 Lichess puzzle collection.
export const courses = [
  {
    id:'knight-forks', title:'One knight, two targets', skill:'Knight forks',
    intro:'Give check with a knight and make a second threat. While the king answers, a rook or queen waits.',
    examples:[
      {id:'rook-on-g4', title:'Catch the runaway rook', fen:'3r2k1/1B3p1p/6p1/3N4/3p2r1/8/5KP1/3R4 w - - 0 36', source:'https://lichess.org/training/00dpi',
        prompt:'Can your knight check the king and threaten a rook on the same move?', hint:'Look at f6. Which squares could your knight jump to from there?', best:'Nf6+'},
      {id:'rook-on-g5', title:'Jump behind the pawns', fen:'r6k/pp2n1pp/2nN4/4p1r1/1PB5/2P4b/P3Nb1P/R2R3K w - - 0 23', source:'https://lichess.org/training/00gbx',
        prompt:'The king hides on h8. Find a knight check that also attacks a rook.', hint:'Your knight on d6 can land on f7 with check. Look two files over or two ranks down.', best:'Nf7+'},
    ],
    fen:'r4rk1/1Q2bppp/p1N1p3/1p1q4/2pP1n2/2P5/PP3PPP/R4RK1 w - - 2 19', source:'https://lichess.org/training/00bjm',
    gamePrompt:'Your knight is deep in enemy territory. Play the game and see what it can pick up.',
  },
  {
    id:'loose-pieces', title:'Is that piece free?', skill:'Loose pieces',
    intro:'Before you take a piece, look at its square. Which black piece can legally take yours back?',
    examples:[
      {id:'quiet-bishop', title:'Who guards the bishop?', fen:'8/pk1r2R1/1p2b3/8/2P2N2/1P6/1K6/8 w - - 22 61', source:'https://lichess.org/training/00hbv',
        prompt:'Find a piece you can take without letting Black recapture on that square.', hint:'Look at the bishop on e6. After your knight takes it, can the rook or king reach e6?', best:'Nxe6'},
      {id:'bishop-at-the-edge', title:'A pawn with a big appetite', fen:'1r1q1rk1/5pp1/p3pn1p/3p4/8/b1N1BQ1P/1PP1RPP1/1R4K1 w - - 0 20', source:'https://lichess.org/training/02o0c',
        prompt:'Check the captures your pawns can make. Which one takes a loose piece?', hint:'On a3, the bishop is only one capture away from your b-pawn.', best:'bxa3'},
    ],
    fen:'2r2rk1/pp3ppp/8/q2p4/3nn3/P1P2B2/2QB1PPP/R1R3K1 w - - 0 17', source:'https://lichess.org/training/01gcg',
    gamePrompt:'Two knights have crossed into your half. Play on and watch which pieces have defenders.',
  },
  {
    id:'castle-to-safety', title:'Give your king a home', skill:'Castling',
    intro:'Move the king two squares toward its rook. The rook lands beside it, and both pieces get moving in one turn.',
    examples:[
      {id:'short-castle', title:'Slip behind your pawns', fen:'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        prompt:'Your bishop and knight have made room. Castle toward the kingside rook.', hint:'Move the king from e1 to g1. The rook comes to f1 automatically.', best:'O-O'},
      {id:'long-castle', title:'Choose a wing', fen:'rnbqk2r/4bppp/p2ppn2/1p6/2BNP3/2N1B3/PPPQ1PPP/R3K2R w KQkq - 0 9',
        prompt:'Both sides are open. Pick a wing for your king. How about trying the queenside this time?', hint:'Move the king from e1 to c1 to castle long. You can also castle short toward g1.', best:'O-O-O'},
    ],
    fen:'r1bqkb1r/1ppp1ppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 5',
    gamePrompt:'Your bishop has just retreated to a4. Play the game and choose when to tuck your king away.',
  },
]

export const courseById = id => courses.find(course => course.id === id)
const names = {p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king'}

function recognize(id, move) {
  if (id === 'castle-to-safety') {
    if (!move.isKingsideCastle() && !move.isQueensideCastle()) return null
    const rookTo = move.isKingsideCastle() ? 'f1' : 'd1'
    return 'Castling moves your king to '+move.to+' and your rook to '+rookTo+' in one turn.'
  }
  if (id === 'loose-pieces') {
    if (!['n','b','r','q'].includes(move.captured)) return null
    const after = new Chess(move.after)
    if (after.isStalemate() || after.moves({verbose:true}).some(m => m.to === move.to && m.captured)) return null
    return 'Your '+names[move.piece]+' takes the '+names[move.captured]+' on '+move.to+'. Black has no legal recapture on that square.'
  }
  if (id !== 'knight-forks' || move.piece !== 'n' || !move.san.endsWith('+')) return null
  const after = new Chess(move.after)
  const targets = after.board().flat().filter(p => p?.color === 'b' && after.attackers(p.square,'w').includes(move.to))
  const king = targets.find(p => p.type === 'k')
  const prizes = targets.filter(p => p.type === 'r' || p.type === 'q')
  if (!king || !prizes.length) return null
  // A geometric fork can disappear if the other side can take the knight or pin it.
  // Count it only when the same knight can collect a prize after every legal answer.
  for (const answer of after.moves({verbose:true})) {
    const next = new Chess(answer.after)
    if (!next.moves({square:move.to,verbose:true}).some(m => prizes.some(p => p.square === m.to && p.type === m.captured))) return null
  }
  const prize = prizes.find(p => p.type === 'q') || prizes[0]
  return 'Your knight on '+move.to+' checks the king on '+king.square+' and attacks the '+names[prize.type]+' on '+prize.square+'.'
}

export function lessonChances(courseId, board) {
  if (board.turn() !== 'w' || !courseById(courseId)) return []
  return board.moves({verbose:true}).flatMap(move => {
    const text = recognize(courseId,move)
    return text ? [{san:move.san,text}] : []
  })
}

export function matchesLessonMove(courseId, board, input) {
  if (board.turn() !== 'w') return false
  let move
  try { move = new Chess(board.fen()).move(input) } catch { return false }
  return !!recognize(courseId,move)
}
