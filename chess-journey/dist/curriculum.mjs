import { puzzles } from './puzzles.mjs';

// Responses to specific legal tries. Other moves can use the board coach.
const tempting = {
  'family-fork': ['d5f6', 'Nf6+ checks the king, but the rook on a8 is out of reach from f6. Look for a check that attacks both.'],
  'royal-treatment': ['g5e6', 'Ne6+ checks the king on d8. From e6 your knight cannot reach the queen in the corner.'],
  'small-but-mighty': ['e1d1', 'Rd1+ makes the king move. It also takes your rook off the file where it could protect the pawn’s attack.'],
  'bishop-elbows': ['d3e4', 'Be4+ checks the king from a safe distance. The rook on a6 sits off both diagonals from e4.'],
  'over-their-heads': ['e4g5', 'Ng5+ gets a reply, but your knight has jumped away from the queen on b7.'],
  'one-rank-two-threats': ['a1a8', 'Rxa8 already wins the bishop. For this exercise, see if you can also make Black spend a turn answering check.'],
  'a-knight-on-the-edge': ['g3e4', 'Ne4 attacks the rook on d6. The king on h6 is outside its reach, so Black has time to move the rook.'],
  'a-snack-on-the-way': ['c3d5', 'Nd5+ checks f6. Your knight misses both the e4 pawn and the d6 queen from there.'],
  'across-and-down': ['e2e5', 'Qe5+ catches the king on a diagonal. Trace the other three directions from e5. None reaches the rook on a4.'],
  'pawn-with-a-plan': ['e1e5', 'Rxe5 takes the pawn but leaves the black king free to choose a reply. Which capture would check d6?'],
  'back-door': ['a1a7', 'Ra7 attacks the f7 pawn. The black king is up on g8, outside that line of attack.'],
  'the-last-step': ['a7a8', 'Ra8+ gives up control of the seventh rank. The black king can run to h7.'],
  'no-breathing-room': ['h6g8', 'Nxg8 takes a rook, but the king can take your knight on g8. Look for a check it cannot reach.'],
  'queen-and-bodyguard': ['e7f7', 'Qf7 takes away every black move without giving check. That ends the game in stalemate.'],
  'across-the-room': ['h5f7', 'Qxf7+ lets the rook on f8 take your queen. Follow your bishop’s diagonal to the other pawn.'],
  'bishop-at-the-door': ['b1b7', 'Rxb7 wins a pawn without giving check. If the bishop takes instead, your rook can support it from b1.'],
  'open-the-curtain': ['e8f7', 'Bxf7+ uncovers the rook but clears f7 for the black king. Kxf7 escapes the check.'],
  'a-pawn-can-finish': ['e6e7', 'The e7 pawn attacks d8 and f8. Neither square holds the king. Look sideways for a capture.'],
  'at-the-rail': ['h2b2', 'Rb2 helps your king guard the b-file. Black still has a4 and a6 on the edge.'],
  'choose-your-crown': ['f7f8q', 'The queen on f8 cannot check a king on h7. Compare the shape of a knight’s attack.'],
  'long-diagonal': ['g2d5', 'Bd5+ stops your bishop halfway along an open diagonal. The rook at the far end is already available.'],
  'queen-in-reach': ['f3g5', 'Ng5 saves the knight from the middle, but the black queen gets a turn to leave e5.'],
  'answer-the-check': ['f1f2', 'Rf2 blocks the bishop. Black can take your rook with Bxf2+. Try removing the checking piece itself.'],
  'open-file': ['b1b6', 'Rb6 leaves the black rook one square away. Black can take yours with Rxb6.'],
  'a-defender-that-can-t-move': ['e1e7', 'Rxe7+ removes the pawn, but Black can play Qxe7. Leave your rook on e1 to hold the pawn in place.'],
  'from-the-other-wing': ['b3b7', 'Qb7+ puts the queen beside the enemy king without a defender. Kxb7 takes it.'],
  'side-swipe': ['e5e6', 'Pushing to e6 gives up the en passant capture. That chance lasts only until you make your next move.'],
  'capture-the-crown': ['g7g8q', 'g8=Q+ gives check, but the rook on h8 can take your new queen. Capture the rook as you promote.'],
  'look-behind-you': ['e5d4', 'The rook is one more square along that same diagonal. You can take it before it moves.'],
  'choose-the-loose-rook': ['g3e4', 'Nxe4 takes a rook but the king on e5 can take the knight. Look at the other rook first.'],
  'the-knight-shift': ['b5d6', 'Nd6+ checks e8. The rook on a8 is beyond a knight’s jump from d6.'],
  'rook-traffic': ['a1a7', 'Ra7 goes after the f7 pawn. The king on g8 is still free of check.'],
  'queen-buffet': ['b5d6', 'Nd6+ checks e8, but none of Black’s three queens is a knight’s jump from d6.'],
  'bishops-convention': ['c2b3', 'Bb3+ gives check but loses the chance to collect the loose rook straight away. Look at the g2 bishop’s diagonal.'],
  'knights-on-the-rim': ['h6g8', 'Nxg8 captures a knight and gives Black Kxg8. A knight check on f7 would keep the king trapped.'],
  'rook-sandwich': ['b5a7', 'Nxa7 takes a rook, but Kxa7 takes the knight. A checking jump can end the entire game.'],
  'rooks-in-a-row': ['h1e4', 'Be4+ stops one square short. From h1 you can already reach the rook on d5.'],
  'spare-queens': ['d1d6', 'Rd6 stops short of the loose queen. The queen on d7 could even take the rook from there.'],
  'pawn-versus-the-herd': ['c4c5', 'The c5 pawn attacks b6 and d6. Neither square has a black piece. Try pushing the other pawn.'],
  'crowded-corner': ['b1b7', 'Rxb7 leaves the king out of check. If the bishop captures, the rook can guard it along the same file.']
};

// Each line starts with the authored answer, one representative legal defense,
// then a second decision for the learner in the actual resulting position.
const continuations = {
  'family-fork': ['e8d8', 'c7a8', 'The king had to move. Collect the other target.', 'Trace the knight’s jump from c7 toward the corner.', 'Nc7+ made Black spend a turn moving the king to d8. That gave you time to take the rook on a8.'],
  'royal-treatment': ['d8c8', 'f7h8', 'The king has stepped away. Win the queen.', 'Which corner does the knight on f7 attack?', 'The check forced a king move. The knight now collects the queen on h8.'],
  'small-but-mighty': ['d6c5', 'e5f6', 'The king left d6. Finish the job with your pawn.', 'Your pawn on e5 takes diagonally toward the sixth rank.', 'The rook backed up your pawn on e5. That let a single pawn check the king and take a rook.'],
  'bishop-elbows': ['c6d6', 'b5a6', 'The king moved to d6. Which target is left?', 'Look one diagonal step up from b5.', 'Your a4 pawn guarded the bishop during its check. The bishop then captured the rook on a6.'],
  'over-their-heads': ['f7g8', 'd6b7', 'The knight has a second target. Take it.', 'Look to the left of the knight on d6.', 'Your knight jumped over the pieces and checked the king. After Kg8 it could take the queen on b7.'],
  'one-rank-two-threats': ['a8b7', 'a7b7', 'The bishop blocked the check. Can you still win it?', 'The bishop has moved onto your rook’s rank.', 'Black tried Bb7 to block the check. Your rook could take the blocker with check again.'],
  'a-knight-on-the-edge': ['h6h7', 'f5d6', 'The king escaped to h7. Claim the rook.', 'From f5, look two files left and one rank up.', 'Your knight used the h6 king to gain a turn, then jumped back toward the center to take the rook.'],
  'a-snack-on-the-way': ['f6f7', 'e4d6', 'You already won a pawn. Find the bigger prize.', 'The queen on d6 is still a jump away from e4.', 'Nxe4+ earned a pawn and a forcing check. The queen on d6 was the real payoff.'],
  'across-and-down': ['h8g7', 'e8a4', 'The king escaped the rank. Follow the other line.', 'Look diagonally down and left from e8.', 'The queen used a rank for the check and a diagonal for the capture on a4.'],
  'pawn-with-a-plan': ['d6c7', 'e5f6', 'Your pawn changed files. What can it take now?', 'Trace the pawn’s new diagonal from e5.', 'Two diagonal captures in a row won a pawn and a rook. Checking on the first capture made time for the second.'],
  'the-knight-shift': ['e8f7', 'c7a8', 'Black moved the king. Pick the knight that can collect.', 'Keep your eyes on the knight on c7.', 'Only the c7 knight checks and then reaches the corner rook. The other knights did not need to move.'],
  'queen-buffet': ['e8f7', 'c7a8', 'Black answered the check. Take one of those queens.', 'Find the queen your knight already attacks from c7.', 'Three queens could not block a knight check. Your knight had a whole turn to capture the one on a8.'],
  'pawn-versus-the-herd': ['a6a7', 'b5c6', 'A knight is still in your pawn’s sights. Take it.', 'The pawn on b5 attacks one of the herd on c6.', 'A single protected pawn made the king move and captured a knight. The other two knights could not intervene.'],
  'side-swipe': ['g8f7', 'd6d7', 'The king is chasing your passed pawn. Reach the seventh rank.', 'The path straight up the d-file is clear.', 'Taking en passant opened the d-file. After Kf7 your pawn reached d7, one step from promotion.'],
  'long-diagonal': ['g8f7', 'a8d5', 'Bring the bishop out of the corner with check.', 'Trace the line from a8 to d5 and then toward the king on f7.', 'Bxa8 won the rook. After Kf7 your bishop returned along the same diagonal with check.']
};
function originalLesson(puzzle) {
  const [temptation, reason] = tempting[puzzle.id];
  const step = {
    solutions: puzzle.solutions, goal: puzzle.goal, hint: puzzle.hint,
    mistakes: { [temptation]: reason }, feedback: puzzle.explanation
  };
  const line = continuations[puzzle.id];
  if (!line) return { ...puzzle, steps:[step] };
  const [reply, finish, goal, hint, feedback] = line;
  const defender = puzzle.id === 'one-rank-two-threats' ? 'bishop' : 'king';
  const response = 'Black moves the ' + defender + ' to ' + reply.slice(2,4) + '.';
  return { ...puzzle, explanation:feedback, steps:[
    { ...step, reply, feedback:response },
    { solutions:[finish], goal, hint, feedback, mistakes:{} }
  ] };
}

const newLessons = [
  {
    id:'the-unguarded-queen', title:'The unguarded queen', category:'Captures', difficulty:'Tricky',
    fen:'4r1k1/5ppp/8/q7/3B4/8/R4PPP/4R1K1 w - - 0 1',
    steps:[{
      solutions:['e1e8'], goal:'There is a queen for the taking. Find the move that actually finishes the game.',
      hint:'Both kings are short on exits. Which rook could give a decisive check first?',
      feedback:'Rxe8# ends the game. The loose queen was bait: taking it would have let the black rook deliver the same mate against you.',
      mistakes:{a2a5:'Rxa5 wins the queen, but Rxe1# immediately mates you. Your f2, g2 and h2 pawns block every exit.'}
    }]
  },
  {
    id:'behind-the-first-rook', title:'Behind the first rook', category:'Captures', difficulty:'Tricky',
    fen:'1r2r1k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
    steps:[
      { solutions:['e2e8'], reply:'b8e8', goal:'Black can take you back. Work out what your second rook can do afterward.',
        hint:'Your two rooks share the e-file. Clear it with the front one.',
        feedback:'The b8 rook has recaptured on e8. Look down the same file again.',
        mistakes:{e2e7:'Re7 leaves the black rook sitting on e8. It can take on e7 without having to answer a check.'} },
      { solutions:['e1e8'], goal:'Finish the exchange with your remaining rook.', hint:'The e-file is open from e1 to e8.',
        feedback:'The first rook took a defender and forced the other rook onto e8. Your second rook captured it with mate.',
        mistakes:{} }
    ]
  },
  {
    id:'change-the-order', title:'Change the order', category:'Captures', difficulty:'Tricky',
    fen:'4r1k1/5ppp/8/8/1q6/8/1R3PPP/4R1K1 w - - 0 1',
    steps:[
      { solutions:['e1e8'], reply:'b4f8', goal:'Win Black’s queen without letting the rook mate you.',
        hint:'Try the capture that gives check first. Black has only one way to block.',
        feedback:'The black queen moved from b4 to f8 to block the check.',
        mistakes:{b2b4:'Rxb4 captures the queen right away. Black then plays Rxe1#, trapping your king behind its pawns.'} },
      { solutions:['e8f8'], goal:'Take the piece that blocked your check.', hint:'The queen is next to your rook on the eighth rank.',
        feedback:'Rxf8+ wins the queen. Even after the king takes your rook, you still have the rook on b2 against Black’s pawns.',
        mistakes:{} }
    ]
  },
  {
    id:'count-the-takers', title:'Count the takers', category:'Captures', difficulty:'Easy',
    fen:'k7/7r/2p5/1r1p4/8/2N5/5PPP/6K1 w - - 0 1',
    steps:[{ solutions:['c3b5'], goal:'Your knight can take a pawn or a rook. Which trade leaves you ahead?',
      hint:'Your knight can take on b5. Check the value of a rook against a knight.',
      feedback:'Nxb5 trades a knight for a rook if the c6 pawn recaptures. That exchange earns more than a pawn.',
      mistakes:{c3d5:'Nxd5 wins a pawn, but cxd5 trades your knight for that pawn. Taking the rook earns more for the same knight.'} }]
  }
];

export const lessons = [
  ...puzzles.map(originalLesson),
  ...newLessons.map(lesson => {
    const { goal, hint, solutions } = lesson.steps[0];
    return { ...lesson, goal, hint, solutions, explanation:lesson.steps.at(-1).feedback };
  })
];

export const packs = [
  {id:'free-piece-or-bait', title:'Free Piece or Bait?', description:'Count the defenders, test the tempting capture, and spot the back-rank trap.',
    lessonIds:['queen-in-reach','choose-the-loose-rook','count-the-takers','a-defender-that-can-t-move','the-unguarded-queen','behind-the-first-rook','change-the-order']},
  {id:'fork-factory', title:'Fork Factory', description:'Make one piece do two jobs. Start with a knight, then try the same trick with a pawn, bishop, or rook.',
    lessonIds:['family-fork','royal-treatment','a-knight-on-the-edge','over-their-heads','a-snack-on-the-way','small-but-mighty','bishop-elbows','one-rank-two-threats','across-and-down','pawn-with-a-plan']},
  {id:'too-many-knights', title:'Too Many Knights', description:'Find the one knight that matters in a crowd, then face the herd with a pawn.',
    lessonIds:['the-knight-shift','knights-on-the-rim','bishops-convention','rook-sandwich','queen-buffet','pawn-versus-the-herd']}
];
