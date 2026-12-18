import { START_FEN } from './rules.mjs'
import { openings } from './coached-openings.mjs'
import { plans } from './coached-plans.mjs'
import { tactics } from './coached-tactics.mjs'
import { endgames } from './coached-endgames.mjs'

// Original teaching positions and wording. The cited edition supplies the chess ideas.
const fundamentals = {
  title: 'J. R. Capablanca, Chess Fundamentals (1921)',
  url: 'https://archive.org/details/chessfundamental00capa',
}

const firstLessons = [
  {
    id: 'your-first-plan', theme: 'Full game', title: 'Give a piece a job',
    initialFen: START_FEN, leadIn: [],
    intro: 'You have White in a new game. Pick one piece you want to bring into play.',
    prompt: 'Where could that piece go, and what would it do there?',
    hint: 'Try moving the pawn on e2 to e4. It claims space and gives your bishop on f1 a way out.',
  },
  {
    id: 'develop-with-purpose', theme: 'Opening', title: 'Develop with a threat',
    initialFen: START_FEN, leadIn: ['e4', 'e5'],
    intro: 'Black just met your center pawn with a pawn on e5. Your knights are still at home.',
    prompt: 'Can you bring out a knight and attack that pawn in one move?',
    hint: 'Try the knight from g1 to f3. From f3 it attacks e5 and helps control d4.',
    source: fundamentals,
  },
  {
    id: 'answer-the-threat', theme: 'Middlegame', title: 'Defend against a pawn attack',
    initialFen: 'r2qrbk1/1ppb1pp1/p1np1n1p/4p3/B2PP3/2P1BNN1/PP3PPP/R2QR1K1 b - - 1 12', leadIn: ['b5'],
    intro: 'Black just pushed a pawn to b5. Your bishop on a4 is now in its path.',
    prompt: 'Where can your bishop keep working without letting that pawn take it?',
    hint: 'Try retreating the bishop from a4 to b3. It escapes the pawn and keeps an eye on f7.',
  },
  {
    id: 'king-goes-first', theme: 'Endgame', title: 'Let your king lead',
    initialFen: '5k2/8/8/8/4K3/4P3/8/8 b - - 0 1', leadIn: ['Ke7'],
    intro: 'Black just stepped to e7 to block your pawn. Your king can clear a path before the pawn advances.',
    prompt: 'Can you face the other king with just one empty square between the two kings?',
    hint: 'Try moving your king from e4 to e5. Black must step aside or retreat. This is called taking the opposition.',
    source: fundamentals,
  },
  {
    id: 'make-the-king-safe', theme: 'Opening', title: 'Make time for king safety',
    initialFen: START_FEN, leadIn: ['e4','e5','Nf3','Nc6','Bc4','Bc5'],
    intro: 'Black just developed a bishop to c5. The squares between your king and the rook on h1 are clear.',
    prompt: 'Which move shelters your king and puts a rook closer to the center?',
    hint: 'Try moving the king from e1 to g1 to castle. The rook moves to f1 on the same turn.',
    source: fundamentals,
  },
  {
    id: 'improve-a-quiet-piece', theme: 'Middlegame', title: 'Find work for a quiet piece',
    initialFen: 'r4rk1/ppq1bppp/2n5/2p1p3/4P3/2N3P1/PPP1QPBP/R4RK1 b - - 0 15', leadIn: ['h6'],
    intro: 'Black just pushed a pawn to h6. The d-file has no pawns on it, and your rook on a1 has room to move.',
    prompt: 'Where could that rook go to look straight down the open file?',
    hint: 'Try the rook from a1 to d1. An open file gives it a clear line into Black’s half of the board.',
    source: fundamentals,
  },
  {
    id: 'count-the-race', theme: 'Endgame', title: 'Can the king catch your pawn?',
    initialFen: '6k1/8/8/8/2P2K2/8/8/8 b - - 0 1', leadIn: ['Kh7'],
    intro: 'Black just moved to h7. Your c-pawn has a clear run, and the black king is five files from promotion on c8.',
    prompt: 'Count your pawn moves to c8. How many turns will Black get before you promote?',
    hint: 'Try c4 to c5. Your pawn needs four moves from c4 to promote. Black only gets three replies before the fourth move.',
    source: fundamentals,
  },
  {
    id: 'your-own-plan', theme: 'Full game', title: 'Choose your own plan',
    initialFen: START_FEN, leadIn: [],
    intro: 'Start a fresh game as White. Use one idea you remember from the path.',
    prompt: 'Before each turn, look at Black’s last move. What needs your attention now?',
    hint: 'Try moving the d2 pawn to d4. It claims e5 and opens the diagonal for your bishop on c1.',
  },
]

// Keep the first eight in their original order so existing games resume in place.
// Each subsequent set visits all four subjects, with a different order in the next set.
const rotation = [
  [openings, plans, endgames, tactics],
  [endgames, openings, tactics, plans],
  [tactics, endgames, plans, openings],
  [plans, tactics, openings, endgames],
]

export const pathLessons = firstLessons.concat(
  openings.flatMap((_, index) => rotation[index % rotation.length].map(subject => subject[index])),
)
