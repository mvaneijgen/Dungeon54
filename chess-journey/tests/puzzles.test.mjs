import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from '../dist/rules.mjs';
import { chaosStarts, puzzles } from '../dist/puzzles.mjs';

const forks = {
  'family-fork': 'a8', 'royal-treatment': 'h8', 'small-but-mighty': 'f6',
  'bishop-elbows': 'a6', 'over-their-heads': 'b7', 'one-rank-two-threats': 'a8',
  'a-knight-on-the-edge': 'd6', 'a-snack-on-the-way': 'd6', 'across-and-down': 'a4',
  'pawn-with-a-plan': 'f6', 'the-knight-shift': 'a8', 'queen-buffet': 'a8',
  'pawn-versus-the-herd': 'c6'
};

test('catalog IDs, positions, and playable armies are distinct', () => {
  const items = [...puzzles, ...chaosStarts];
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
  assert.equal(new Set(items.map(item => item.fen)).size, items.length);
  for (const item of items) {
    const board = new Chess(item.fen);
    const pieces = board.board().flat().filter(Boolean);
    const blackKing = pieces.find(p => p.type === 'k' && p.color === 'b');
    assert.equal(board.isAttacked(blackKing.square, 'w'), false, item.title);
    assert.equal(board.isGameOver(), false, item.title);
    assert.equal(board.turn(), 'w', item.title);
    if (chaosStarts.includes(item)) {
      assert.equal(pieces.length, 32, item.title);
      assert.equal(board.isCheck(), false, item.title);
    }
  }
});

for (const puzzle of puzzles) {
  test(puzzle.title, () => {
    const board = new Chess(puzzle.fen);
    const legal = board.moves({ verbose: true });
    const answers = legal.filter(m => puzzle.solutions.includes(m.lan));
    assert.ok(answers.length > 0);
    assert.equal(answers.length, puzzle.solutions.length);

    if (puzzle.category === 'Checkmates' || /\b(?:mate|checkmate)\b/i.test(puzzle.goal)) {
      // Every mate wins, including equivalent moves by a different rook or queen.
      assert.deepEqual(legal.filter(m => m.san.endsWith('#')).map(m => m.lan).sort(),
        puzzle.solutions.slice().sort());
      return;
    }

    for (const answer of answers) {
      board.move(answer);
      const target = forks[puzzle.id];
      if (target) {
        assert.ok(board.isCheck());
        assert.ok(board.attackers(target, 'w').includes(answer.to));
        // No legal reply can save the forked piece, even by interposing it.
        for (const reply of board.moves({ verbose: true })) {
          board.move(reply);
          const square = reply.from === target ? reply.to : target;
          assert.ok(board.moves({ verbose: true }).some(m =>
            m.from === answer.to && m.to === square && m.captured), reply.san);
          board.undo();
        }
      } else {
        assert.ok(answer.captured);
        const canRecapture = board.moves({ verbose: true }).some(m =>
          m.to === answer.to && m.captured);
        assert.equal(canRecapture, false);
      }
      board.undo();
    }
  });
}
