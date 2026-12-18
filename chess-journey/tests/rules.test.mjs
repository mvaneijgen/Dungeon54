import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess, START_FEN, analyzeMove, chooseReply, gameStatus } from '../dist/rules.mjs';

test('coach names the actual capture and offers a legal way to save the queen', () => {
  const game = new Chess('7k/5ppp/8/8/3q4/8/5PPP/3Q2K1 w - - 0 1');
  const before = game.fen();
  const advice = analyzeMove(game, { from: 'h2', to: 'h3' });
  assert.equal(advice.grade, 'mistake');
  assert.match(advice.text, /queen on d4 can take your queen on d1/);
  assert.equal(advice.alternative, 'Qxd4');
  assert.ok(game.moves().includes(advice.alternative));
  assert.equal(game.fen(), before);
  assert.deepEqual(game.history(), []);
});

test('coach and opponent both recognize an immediate mate', () => {
  const game = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
  assert.equal(analyzeMove(game, 'Qxf7#').grade, 'great');
  const reply = chooseReply(game);
  game.move(reply);
  assert.deepEqual(gameStatus(game), { over: true, text: 'Checkmate · White wins' });
  assert.equal(chooseReply(game), null);
});

test('legal board targets handle pins, en passant, castling, and every promotion', () => {
  assert.equal(new Chess().fen(), START_FEN);
  const pin = new Chess('4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1');
  assert.ok(pin.moves({ square: 'e2', verbose: true }).every(move => move.to[0] === 'e'));
  const ep = new Chess();
  for (const move of ['e4', 'a6', 'e5', 'd5', 'exd6']) ep.move(move);
  assert.equal(ep.get('d5'), undefined);
  assert.equal(ep.get('d6').color, 'w');
  const castle = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  castle.move('O-O');
  assert.equal(castle.get('f1').type, 'r');
  assert.equal(castle.get('g1').type, 'k');
  const promotion = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1');
  assert.deepEqual(promotion.moves({ square: 'a7', verbose: true }).map(move => move.promotion).sort(), ['b', 'n', 'q', 'r']);
});

test('analyzing and choosing a reply preserve the original game history and repetition state', () => {
  const game = new Chess();
  for (const move of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1']) game.move(move);
  const before = game.fen();
  const history = game.history();
  assert.equal(analyzeMove(game, 'Ng8').title, 'Draw by repetition');
  assert.ok(game.moves().includes(chooseReply(game).san));
  assert.equal(game.fen(), before);
  assert.deepEqual(game.history(), history);
  assert.equal(game.isThreefoldRepetition(), false);
  game.move('Ng8');
  assert.equal(gameStatus(game).text, 'Draw by repetition');
});

test('stalemate and insufficient material end play', () => {
  const stale = new Chess('k7/8/1QK5/8/8/8/8/8 b - - 0 1');
  assert.equal(gameStatus(stale).text, 'Draw by stalemate');
  assert.equal(chooseReply(stale), null);
  assert.ok(gameStatus(new Chess('8/8/8/1k6/8/8/4K3/8 w - - 0 1')).over);
});
