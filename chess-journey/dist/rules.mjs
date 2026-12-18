import { Chess, DEFAULT_POSITION, Move } from './vendor/chess-1.4.0.mjs';

export { Chess, DEFAULT_POSITION as START_FEN };

const value = { p: 100, n: 320, b: 330, r: 500, q: 930, k: 0 };
const name = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const MATE = 30000;

export function gameStatus(game) {
  if (game.isCheckmate()) return { over: true, text: `Checkmate · ${game.turn() === 'w' ? 'Black' : 'White'} wins` };
  if (game.isStalemate()) return { over: true, text: 'Draw by stalemate' };
  if (game.isInsufficientMaterial()) return { over: true, text: 'Draw · Insufficient material' };
  if (game.isThreefoldRepetition()) return { over: true, text: 'Draw by repetition' };
  if (game.isDrawByFiftyMoves()) return { over: true, text: 'Draw by the fifty-move rule' };
  const side = game.turn() === 'w' ? 'White' : 'Black';
  return { over: false, text: game.isCheck() ? `${side} is in check` : `${side} to move` };
}

// The pinned rules library exposes its lean 0x88 move representation internally.
// Search a separate board this way so each leaf avoids constructing SAN and two FEN strings.
function square(index) {
  return 'abcdefgh'[index % 16] + (8 - Math.floor(index / 16));
}

function positionBonus(type, file, rank) {
  const center = 7 - Math.abs(file - 3.5) - Math.abs(rank - 3.5);
  switch (type) {
    case 'p': return rank * 4 + center * 2 + (file >= 3 && file <= 4 && rank >= 3 ? 15 : 0);
    case 'n': return center * 8 - (rank === 0 ? 15 : 0);
    case 'b': return center * 4 - (rank === 0 ? 12 : 0);
    case 'r': return rank === 6 ? 20 : center;
    case 'q': return center * 2;
    case 'k': return Math.max(0, 2 - rank) * (file <= 2 || file >= 6 ? 10 : 2);
  }
}

const tables = Object.fromEntries(['w', 'b'].map(color => [color,
  Object.fromEntries(Object.keys(value).map(type => [type, Array.from({ length: 120 }, (_, index) => {
    const rank = color === 'w' ? 7 - (index >> 4) : index >> 4;
    return value[type] + positionBonus(type, index % 16, rank);
  })]))
]));

function evaluate(game) {
  let score = 0;
  for (let index = 0; index < 120; index++) {
    if (index & 8) {
      index += 7;
      continue;
    }
    const piece = game._board[index];
    if (piece) score += tables[piece.color][piece.type][index] * (piece.color === 'w' ? 1 : -1);
  }
  return game.turn() === 'w' ? score : -score;
}

function capturePriority(move) {
  return (value[move.captured] || 0) * 10 + (value[move.promotion] || 0) - value[move.piece];
}

function compareCaptures(a, b) {
  return capturePriority(b) - capturePriority(a);
}

// Extend captures so a free pawn and a poisoned pawn get different advice.
function quietScore(game, alpha, beta, remaining) {
  const checked = game.isCheck();
  const moves = game._moves();
  if (!moves.length) return checked ? -MATE - remaining : 0;
  if (game.isInsufficientMaterial() || game.isDrawByFiftyMoves()) return 0;
  const staticScore = evaluate(game);
  if (!remaining) return staticScore;
  if (!checked) {
    if (staticScore >= beta) return staticScore;
    alpha = Math.max(alpha, staticScore);
  }
  const continuations = checked ? moves : moves.filter(m => m.captured || m.promotion);
  continuations.sort(compareCaptures);
  for (const move of continuations) {
    game._makeMove(move);
    const score = -quietScore(game, -beta, -alpha, remaining - 1);
    game._undoMove();
    if (score >= beta) return score;
    alpha = Math.max(alpha, score);
  }
  return alpha;
}

function assessPosition(position) {
  const game = new Chess(position.fen());
  const candidates = game._moves().map(move => {
    game._makeMove(move);
    const replies = game._moves().sort(compareCaptures);
    let reply = null;
    let score = Infinity;
    if (!replies.length) {
      score = game.isCheck() ? MATE + 5 : 0;
    } else if (position._getPositionCount(game._hash) >= 2 || game.isInsufficientMaterial() || game.isDrawByFiftyMoves()) {
      score = 0;
    } else {
      for (const response of replies) {
        game._makeMove(response);
        const result = quietScore(game, -Infinity, score, 2);
        game._undoMove();
        if (result < score) {
          score = result;
          reply = response;
        }
      }
    }
    game._undoMove();
    return { move, reply, score };
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

export function chooseReply(game) {
  if (game.isGameOver()) return null;
  const candidates = assessPosition(game);
  const playable = candidates.filter(candidate => candidate.score >= candidates[0].score - 12);
  const chosen = playable[Math.floor(Math.random() * playable.length)];
  return new Move(game, chosen.move);
}

function escapedAttack(before, after, move) {
  const enemy = after.turn();
  if (move.piece === 'k' || !before.isAttacked(move.from, enemy) || after.isAttacked(move.to, enemy)) return '';
  const attacker = before.attackers(move.from, enemy)[0];
  return `Your ${name[move.piece]} on ${move.from} was under attack from their ${name[before.get(attacker).type]} on ${attacker}. On ${move.to}, it is out of reach.`;
}

function describeOpportunity(before, move) {
  if (move.san.endsWith('#')) return `${move.san} ends the game on the spot.`;
  if (move.promotion) return `${move.san} gives you a new ${name[move.promotion]}.`;
  if (move.captured) return `${move.san} lets your ${name[move.piece]} take their ${name[move.captured]}.`;
  if (move.san.endsWith('+')) return `${move.san} puts their king in check and forces a reply.`;
  if (move.isKingsideCastle() || move.isQueensideCastle()) return `Try ${move.san} to tuck your king away and bring the rook into play.`;
  const escape = escapedAttack(before, new Chess(move.after), move);
  if (escape) return `Try ${move.san}. ${escape}`;
  return `Try ${move.san} and compare what your opponent can take afterward.`;
}

function describeReply(after, reply) {
  const response = new Move(after, reply);
  if (response.san.endsWith('#')) return `They can play ${response.san}. Your king has no safe answer to that check.`;
  if (response.captured) {
    const target = response.isEnPassant() ? response.to[0] + response.from[1] : response.to;
    return `Their ${name[response.piece]} on ${response.from} can take your ${name[response.captured]} on ${target} (${response.san}).`;
  }
  if (response.promotion) return `Their pawn reaches ${response.to} and becomes a ${name[response.promotion]}.`;
  if (response.san.endsWith('+')) return `After ${response.san}, you have to spend a turn answering check.`;
  return `Your opponent has ${response.san} in reply.`;
}

function describeMove(before, after, move) {
  if (move.san.endsWith('#')) return 'Their king is in check. No escape square, capture, or block can save it.';
  if (move.isKingsideCastle() || move.isQueensideCastle()) return 'You moved your king closer to the corner and brought your rook toward the middle in one turn.';
  if (move.promotion) return `Your pawn reached ${move.to} and turned into a ${name[move.promotion]}.`;
  const threats = after.board().flat().filter(piece => piece && piece.color !== move.color
    && piece.type !== 'p' && after.attackers(piece.square, move.color).includes(move.to));
  if (threats.length >= 2) {
    const targets = threats.sort((a, b) => (b.type === 'k' ? MATE : value[b.type]) - (a.type === 'k' ? MATE : value[a.type]));
    return `Your ${name[move.piece]} on ${move.to} attacks their ${name[targets[0].type]} on ${targets[0].square} and ${name[targets[1].type]} on ${targets[1].square} at once.`;
  }
  if (move.captured) return `Your ${name[move.piece]} took their ${name[move.captured]} on ${move.isEnPassant() ? move.to[0] + move.from[1] : move.to}.${move.san.endsWith('+') ? ' They must answer check as well.' : ' Look at which piece could recapture next.'}`;
  if (move.san.endsWith('+')) return `Your ${name[move.piece]} moved to ${move.to} and put their king in check. They have to answer it first.`;
  if (threats.length) return `From ${move.to}, your ${name[move.piece]} attacks their ${name[threats[0].type]} on ${threats[0].square}.`;
  const escape = escapedAttack(before, after, move);
  if (escape) return escape;
  if ('nb'.includes(move.piece) && move.from[1] === (move.color === 'w' ? '1' : '8')) {
    return `Your ${name[move.piece]} left the back rank. Check which squares it now reaches from ${move.to}.`;
  }
  const center = ['d4', 'e4', 'd5', 'e5'].filter(sq => after.attackers(sq, move.color).includes(move.to));
  if (center.length) return `From ${move.to}, your ${name[move.piece]} now covers ${center.join(' and ')} in the center.`;
  if (move.piece === 'p') return `Your pawn gained space on ${move.to}. Pawns can't step back, so keep an eye on the squares it left behind.`;
  const guarded = after.board().flat().filter(piece => piece && piece.color === move.color && piece.type !== 'k'
    && after.attackers(piece.square, move.color).includes(move.to));
  if (guarded.length) return `Your ${name[move.piece]} on ${move.to} helps defend your ${name[guarded[0].type]} on ${guarded[0].square}.`;
  return `You moved your ${name[move.piece]} from ${move.from} to ${move.to}. Look for its next target before you move it again.`;
}

export function analyzeMove(game, input) {
  const after = new Chess(game.fen());
  const played = after.move(input);
  const ranked = assessPosition(game);
  const candidate = ranked.find(({ move }) => square(move.from) === played.from && square(move.to) === played.to
    && move.promotion === played.promotion);
  if (!candidate) throw new Error('Choose a legal piece move.');
  const loss = ranked[0].score - candidate.score;
  const draw = !after.isCheckmate() && (game._getPositionCount(after._hash) >= 2 ? 'Draw by repetition' : after.isDraw() && gameStatus(after).text);
  if (loss >= 75) {
    const best = new Move(game, ranked[0].move);
    const reason = candidate.reply ? describeReply(after, candidate.reply) : (draw || gameStatus(after).text) + '.';
    return {
      grade: loss >= 175 ? 'mistake' : 'inaccuracy',
      title: loss >= 175 ? 'A chance to rethink' : 'One move to consider',
      text: `${reason} ${describeOpportunity(game, best)}`,
      alternative: best.san
    };
  }
  if (draw) return { grade: 'good', title: draw, text: `${played.san} secures a draw.`, alternative: null };
  const great = played.san.endsWith('#') || (loss < 25 && (played.captured || played.promotion || played.san.endsWith('+')));
  return {
    grade: great ? 'great' : 'good',
    title: played.san.endsWith('#') ? 'Checkmate!' : great ? 'Nicely spotted' : 'Solid move',
    text: describeMove(game, after, played),
    alternative: null
  };
}
