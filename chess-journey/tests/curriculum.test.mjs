import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from '../dist/rules.mjs';
import { puzzles } from '../dist/puzzles.mjs';
import { lessons, packs } from '../dist/curriculum.mjs';

test('packs point to distinct playable lessons and original puzzle IDs survive', () => {
  const ids = new Set(lessons.map(p => p.id));
  assert.equal(ids.size, lessons.length);
  for (const p of puzzles) assert.ok(ids.has(p.id));
  assert.equal(packs.length, 3);
  for (const pack of packs) {
    assert.ok(pack.lessonIds.length >= 5);
    assert.equal(new Set(pack.lessonIds).size, pack.lessonIds.length);
    for (const id of pack.lessonIds) assert.ok(ids.has(id), id);
  }
});

test('every lesson branch, written refutation and automatic reply is legal', () => {
  for (const lesson of lessons) {
    let positions = [lesson.fen];
    for (const [index, step] of lesson.steps.entries()) {
      const final = index === lesson.steps.length - 1;
      assert.ok(step.goal && step.hint && step.feedback, lesson.id);
      assert.equal(Boolean(step.reply), !final, lesson.id);
      const next = [];
      for (const fen of positions) {
        const game = new Chess(fen);
        assert.equal(game.turn(), 'w');
        const blackKing = game.board().flat().find(p => p?.color === 'b' && p.type === 'k');
        assert.equal(game.isAttacked(blackKing.square, 'w'), false, lesson.id);
        for (const move of Object.keys(step.mistakes)) {
          assert.ok(!step.solutions.includes(move), lesson.id);
          assert.doesNotThrow(() => new Chess(fen).move(move), lesson.id + ' ' + move);
        }
        assert.ok(step.solutions.length);
        for (const move of step.solutions) {
          const board = new Chess(fen);
          board.move(move);
          if (step.reply) {
            assert.equal(board.isGameOver(), false, lesson.id);
            board.move(step.reply);
            next.push(board.fen());
          }
        }
      }
      positions = next;
    }
    assert.ok(Object.keys(lesson.steps[0].mistakes).length > 0, lesson.id);
    assert.deepEqual(lesson.solutions, lesson.steps[0].solutions);
    assert.equal(lesson.explanation, lesson.steps.at(-1).feedback);
  }
});

test('every fork plays through the defense to a material payoff', () => {
  for (const lesson of lessons.filter(p => p.category === 'Forks' ||
    ['the-knight-shift','queen-buffet','pawn-versus-the-herd'].includes(p.id))) {
    const board = new Chess(lesson.fen);
    const [start, finish] = lesson.steps;
    board.move(start.solutions[0]);
    assert.equal(board.isCheck(), true, lesson.id);
    board.move(start.reply);
    assert.ok(board.move(finish.solutions[0]).captured, lesson.id);
  }
  const family = lessons.find(p => p.id === 'family-fork');
  const board = new Chess(family.fen);
  const [first, last] = family.steps;
  assert.deepEqual([first.solutions[0],first.reply,last.solutions[0]].map(m => board.move(m).san), ['Nc7+', 'Kd8', 'Nxa8']);
});

test('the tempting queen walks into mate in each back-rank trap', () => {
  for (const [id, bad] of [['the-unguarded-queen','a2a5'], ['change-the-order','b2b4']]) {
    const p = lessons.find(p => p.id === id);
    const board = new Chess(p.fen);
    assert.ok(Object.hasOwn(p.steps[0].mistakes, bad));
    assert.equal(board.move(bad).captured, 'q');
    board.move('e8e1');
    assert.ok(board.isCheckmate());
  }
});

test('the exchange puzzle offers two real captures with different trade values', () => {
  const p = lessons.find(p => p.id === 'count-the-takers');
  for (const [move, reply, victim] of [['c3d5','c6d5','p'], ['c3b5','c6b5','r']]) {
    const board = new Chess(p.fen);
    assert.equal(board.move(move).captured,victim);
    assert.equal(board.move(reply).captured,'n');
  }
});
