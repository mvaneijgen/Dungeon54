import { START_FEN } from './rules.mjs'

// Each line starts from the usual position. The last move sets the learner a decision.
function opening(id, title, moves, intro, prompt, suggestedMove, hint) {
  return { id, theme: 'Opening', title, initialFen: START_FEN, leadIn: moves.split(' '), intro, prompt, suggestedMove, hint }
}

export const openings = [
  opening(
    'develop-against-the-queen', 'Make the queen move again', 'e4 d5 exd5 Nf6 d4 Qxd5',
    'Black’s queen has come out to d5 to recover a pawn. Both your knights are still at home.',
    'Can a knight come into play and make the queen deal with an attack?',
    'Nc3', 'Move the knight from b1 to c3. It attacks the queen on d5. You gain a developed piece while Black deals with the threat.',
  ),
  opening(
    'challenge-the-d-pawn', 'Challenge a center pawn from the side', 'b3 d5 Bb2 Nf6 e3 e6',
    'Black has placed a pawn in the center on d5. Your b3 pawn already guards c4.',
    'Which pawn could step onto c4 and challenge d5?',
    'c4', 'Push c2 to c4. It attacks d5. If Black captures on c4, your b3 pawn can take back and Black’s d-pawn is gone.',
  ),
  opening(
    'bishop-behind-the-knight', 'Give the bishop a long diagonal', 'Nf3 d5 g3 Nf6',
    'Your g-pawn has left g2. The bishop on f1 has a new way into the game.',
    'Where can your bishop help guard the squares around your future castled king?',
    'Bg2', 'Move the bishop from f1 to g2. It guards h3. When your f3 knight moves, the same bishop can look along the diagonal toward a8.',
  ),
  opening(
    'scotch-recapture', 'Recover a pawn with a piece', 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4',
    'Black’s e-pawn just captured on d4. Your queen and your f3 knight can both take it.',
    'Which recapture puts a knight in the center and leaves the queen at home?',
    'Nxd4', 'Take on d4 with your knight from f3. It now reaches c6 and e6. If Black’s c6 knight takes yours, your queen can recapture.',
  ),
  opening(
    'french-space', 'Make a space advantage', 'e4 e6 d4 d5',
    'Black’s d5 pawn attacks your e4 pawn. Your other pawn already stands on d4.',
    'Can the attacked pawn step forward onto a square its neighbor guards?',
    'e5', 'Push e4 to e5. Your d4 pawn protects it there. From e5 your pawn controls f6, a square Black’s g8 knight often wants.',
  ),
  opening(
    'bishop-before-the-door-closes', 'Let the bishop out first', 'd4 Nf6 Nf3 d5',
    'Your next pawn move might be e3 to support d4. Picture the diagonal from your bishop on c1 after that move.',
    'Where could the bishop go now, before the pawn closes its route?',
    'Bf4', 'Move your bishop from c1 to f4. It watches e5. You can play e3 later without trapping that bishop behind your pawns.',
  ),
  opening(
    'recover-the-gambit-pawn', 'Bring a pawn back into the count', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6',
    'Black took your c-pawn earlier. Its captor is still on c4, and your e-pawn has cleared e2.',
    'Which undeveloped piece can recover the pawn in one move?',
    'Bxc4', 'Take the pawn on c4 with your bishop from f1. This restores the pawn count and clears the last square between your king and h1 rook.',
  ),
  opening(
    'answer-bishop-check', 'Answer check by developing', 'd4 Nf6 c4 e6 Nf3 Bb4+',
    'Black’s bishop checks along b4, c3, d2, e1. Your king is still in the middle.',
    'Can you block the check, attack the checking bishop and keep your right to castle?',
    'Bd2', 'Slide the bishop from c1 to d2. It blocks the check and attacks b4. If Black trades bishops on d2, your queen can recapture.',
  ),
  opening(
    'defend-the-sicilian-center', 'Notice the threat to your center', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6',
    'Black’s last move brings a knight to f6. Trace its jumps and you will find your e4 pawn.',
    'Which knight can join the game and protect that pawn?',
    'Nc3', 'Move the b1 knight to c3. It guards e4 while your other knight stays on d4.',
  ),
  opening(
    'prepare-the-d-pawn', 'Prepare a pawn advance', 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6',
    'Your d-pawn would like to advance from d3 to d4. The black pawn on e5 and bishop on c5 both watch d4.',
    'Which pawn could support d4 before you push?',
    'c3', 'Move c2 to c3. It now guards d4. If you later push d4 and Black takes with the e-pawn, your c-pawn can take back.',
  ),
  opening(
    'recapture-plan-on-c3', 'Choose how to take back', 'd4 Nf6 c4 e6 Nc3 Bb4',
    'Black’s b4 bishop pins your c3 knight to your king. If it captures now, your b-pawn can take back but will join your other c-pawn.',
    'Where can your queen guard c3 so you have another recapture?',
    'Qc2', 'Move your queen from d1 to c2. If Black plays bishop takes c3 with check, your queen can capture on c3 and your b-pawn can stay on b2.',
  ),
  opening(
    'exchange-french-diagonal', 'Aim through an empty center square', 'e4 e6 d4 d5 exd5 exd5',
    'Both e-pawns have left the e-file. The empty e4 square opens a line toward Black’s kingside.',
    'Which developing move lets a bishop look through e4, f5 and g6 toward h7?',
    'Bd3', 'Move the bishop from f1 to d3. From there it already attacks h7. Black’s rook on h8 still guards that pawn.',
  ),
  opening(
    'spanish-center-rook', 'Put a rook behind your center pawn', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7',
    'Black’s knight on f6 eyes e4. Castling brought your rook to f1, and the e-file is clear between e1 and your pawn.',
    'Which rook move adds a defender to e4?',
    'Re1', 'Move the rook from f1 to e1. It protects the e4 pawn from behind and leaves your b1 knight free to find its own route.',
  ),
  opening(
    'catalan-queen-recovery', 'Line the queen up with a loose pawn', 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4',
    'Black’s d-pawn has taken on c4. Your bishop on g2 is far from it, but the c-file below the pawn is clear.',
    'Where can your queen look up that file and threaten to recover the pawn?',
    'Qc2', 'Move the queen from d1 to c2. It attacks c4 through c3. Black now has to decide whether keeping the extra pawn is worth another move.',
  ),
  opening(
    'kingside-attack-reserve-knight', 'Make room for a center push', 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O',
    'You want to play e4. Black’s d5 pawn controls it, and your pawn on d3 is already one defender.',
    'Where can the b1 knight add support for e4 and leave the c-pawn free to move?',
    'Nbd2', 'Move your b1 knight to d2. It joins the d3 pawn in guarding e4. Your c-pawn can still advance because c3 remains empty.',
  ),
  opening(
    'english-develop-with-a-target', 'Develop against a knight on the edge', 'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6 Nf3 Nc6 O-O Be7 d3 O-O',
    'Black’s b6 knight sits on a diagonal leading through c5 and d4. Your c1 bishop can join that line.',
    'Where can you develop the bishop with an immediate attack?',
    'Be3', 'Move the c1 bishop to e3. Trace e3, d4, c5, b6. The bishop attacks the knight along that diagonal.',
  ),
  opening(
    'kings-indian-close-the-center', 'Close the center with a threat', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6',
    'Black has placed a knight on c6 and a pawn on e5. Your e4 pawn supports an advance by its neighbor.',
    'Can you gain space and make the c6 knight move?',
    'd5', 'Push d4 to d5. Your pawn attacks the knight on c6. Your d5 and e4 pawns now form a chain across the center.',
  ),
  opening(
    'maroczy-grip', 'Keep a pawn break under control', 'c4 Nf6 Nc3 c5 Nf3 g6 d4 cxd4 Nxd4 d6',
    'Black’s d6 pawn is a step away from d5. Your c4 pawn already controls that square.',
    'How could a second pawn control d5 from the other side?',
    'e4', 'Push e2 to e4. Both c4 and e4 now cover d5. This makes the d-pawn break harder for Black to arrange.',
  ),
  opening(
    'queens-off-on-the-d-file', 'Trade queens with a purpose', 'd4 d6 e4 e5 dxe5 dxe5',
    'The last pawn capture cleared the d-file. Your queen and Black’s queen now face one another.',
    'Which exchange would make Black lose the right to castle?',
    'Qxd8+', 'Take Black’s queen on d8 with yours. Only the king can take it back. Both queens come off, but only Black’s king loses the right to castle.',
  ),
  opening(
    'petroff-hit-the-support', 'Attack the pawn supporting a knight', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Be7 O-O O-O',
    'Black’s e4 knight is in your half of the board. The d5 pawn protects it, so taking the knight immediately would invite a recapture.',
    'How can your c-pawn challenge that defender?',
    'c4', 'Push c2 to c4. It attacks d5. If the d-pawn captures on c4, it stops protecting e4 and your d3 bishop can take the knight.',
  ),
  opening(
    'french-isolated-pawn-blockade', 'Stand in front of an isolated pawn', 'e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6 Bb5 Bd6 dxc5 Bxc5 O-O Ne7 Nb3 Bd6',
    'Black’s d5 pawn has no neighboring c- or e-pawn. Your knights can both reach the square directly in front of it.',
    'Which move brings your b3 knight to that blocking square?',
    'Nbd4', 'Move the b3 knight to d4. It blocks the d5 pawn, and your f3 knight protects it. Black’s c6 knight is pinned to its king by your b5 bishop.',
  ),
  opening(
    'dragon-queenside-castle', 'Castle onto the file you want', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Bd7',
    'Your king and a1 rook have a clear path between them. The queen has moved to d2, and Black has castled on the other wing.',
    'Which move puts your king on c1 and a rook directly behind the queen?',
    'O-O-O', 'Castle queenside by moving your king from e1 to c1. The a1 rook lands on d1. Keep an eye on Black’s c-file near your king.',
  ),
  opening(
    'spanish-knight-transfer', 'Give a knight a two-move route', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O d3 Na5 Bc2 c5 Nbd2 Nc6',
    'Your d2 knight blocks the c1 bishop. The rook has already cleared f1, so that square can be a stepping stone.',
    'How can your knight leave d2 and set up a choice between e3 and g3?',
    'Nf1', 'Move the knight from d2 to f1. The bishop’s diagonal opens. On a later turn the knight can head to e3 to watch d5, or to g3 to watch f5.',
  ),
  opening(
    'exchange-for-doubled-pawns', 'Trade a bishop to change the pawns', 'e4 e5 Nf3 Nc6 Bb5 a6',
    'Black’s a6 pawn attacks your b5 bishop. Look beyond the c6 knight. Either the b7 or the d7 pawn could recapture on c6, and the c7 pawn is still at home.',
    'Can the attacked bishop exchange itself and leave Black with two pawns on the same file?',
    'Bxc6', 'Take the c6 knight with your bishop from b5. Either pawn recapture puts a second black pawn on the c-file. The price is giving up one of your bishops.',
  ),
  opening(
    'queenside-minority-attack', 'Use two pawns against three', 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 c6 Qc2 Nbd7 Nf3 Re8 O-O Nf8 Rab1 Bd6',
    'Your a- and b-pawns face Black’s a-, b- and c-pawns. Your rook on b1 can support a b-pawn advance toward Black’s c6 pawn.',
    'Which first push prepares to meet c6 with a pawn on b5?',
    'b4', 'Push b2 to b4. The rook on b1 protects it from the d6 bishop. A later b5 can challenge c6 and leave Black a pawn to defend.',
  ),
]
