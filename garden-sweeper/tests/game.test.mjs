import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createGame, DIFFICULTIES, plant, plantAroundZero, toggleFlag } from '../dist/game.js';

function touching(index, size) {
  const nearby = [];
  for (const dr of [-1, 0, 1]) {
    for (const dc of [-1, 0, 1]) {
      const row = Math.floor(index / size) + dr;
      const col = index % size + dc;
      if ((dr || dc) && row >= 0 && row < size && col >= 0 && col < size) nearby.push(row * size + col);
    }
  }
  return nearby;
}

test('replaying a seed restores its original plot', () => {
  const game = createGame(71);
  const original = structuredClone(game);
  const unplanted = game.cells.findIndex(cell => cell.kind === 'soil' && !cell.planted);
  toggleFlag(game, unplanted);
  assert.deepEqual(createGame(game.seed), original);
});

test('a visible zero plants only adjacent unflagged soil and saves as ordinary moves', () => {
  const game = createGame(0);
  const unknown = i => game.cells[i].kind === 'soil' && !game.cells[i].planted;
  const hidden = game.cells.findIndex((cell, i) => unknown(i) && cell.clue === 0);
  assert.notEqual(hidden, -1);
  assert.deepEqual(plantAroundZero(game, hidden), []);
  const zero = game.cells.findIndex((cell, i) => !unknown(i) && cell.clue === 0 && touching(i, game.size).filter(unknown).length > 1);
  assert.notEqual(zero, -1);
  const [flag, ...expected] = touching(zero, game.size).filter(unknown);
  toggleFlag(game, flag);
  const replay = structuredClone(game);
  assert.deepEqual(plantAroundZero(game, zero), expected);
  assert.deepEqual(plantAroundZero(game, zero), []);
  for (const i of expected) plant(replay, i);
  assert.deepEqual(game, replay);
});

test('saved moves for seed 71 still address the same tiles in each difficulty', () => {
  // Saves contain tile indices, so changing a seeded layout would replay moves on different soil.
  const fingerprints = {
    easy: '649aa62bf20357f0', medium: '391c1f5f771768e0', hard: '011e487396b6a9bf',
    expert: '8e21e8550a4a5d08', master: '4db6e9335421bae9', legend: 'c0d236482a38f1a1',
  };
  for (const [difficulty, expected] of Object.entries(fingerprints)) {
    const { cells } = createGame(71, difficulty);
    const layout = cells.map(cell => cell.weed ? 'W' : cell.planted ? 'F' : cell.kind[0]).join('');
    assert.equal(createHash('sha256').update(layout).digest('hex').slice(0, 16), expected, difficulty);
  }
});

test('flowers receive water through shared edges, including previously dry branches', () => {
  const game = createGame(0);
  assert.equal(game.wateredBeds, 0);
  assert.ok(plant(game, 10));
  assert.equal(game.cells[10].watered, false);
  assert.ok(plant(game, 9));
  assert.equal(game.cells[9].watered, true);
  assert.equal(game.cells[10].watered, true);
});

test('markers protect tiles from planting and can be moved when the supply runs out', () => {
  const game = createGame(0);
  const hidden = game.cells.flatMap((cell, i) => cell.kind === 'soil' && !cell.planted ? [i] : []);
  const markers = hidden.slice(0, game.weedCount);
  for (const i of markers) assert.ok(toggleFlag(game, i));
  assert.equal(plant(game, markers[0]), false);
  assert.equal(toggleFlag(game, hidden[game.weedCount]), false);
  assert.ok(toggleFlag(game, markers[0]));
  assert.ok(toggleFlag(game, hidden[game.weedCount]));
});

test('only covered soil accepts actions, and a weed ends the round', () => {
  const game = createGame(0);
  const blocked = [-1, 64, null, 0.5, game.cells.findIndex(cell => cell.kind === 'can'),
    game.cells.findIndex(cell => cell.kind === 'bed'), game.cells.findIndex(cell => cell.planted)];
  for (const i of blocked) {
    assert.equal(plant(game, i), false);
    assert.equal(toggleFlag(game, i), false);
  }
  const weed = game.cells.findIndex(cell => cell.weed);
  assert.ok(plant(game, weed));
  assert.equal(game.status, 'lost');
  assert.equal(game.hitIndex, weed);
  assert.equal(plant(game, 0), false);
  assert.equal(toggleFlag(game, 0), false);
});

// Solver uses the same clues a player sees, without reading hidden weeds or clues.
function solve(game) {
  let changed;
  do {
    changed = false;
    for (const [index, tile] of game.cells.entries()) {
      if (!tile.planted) continue;
      const nearby = touching(index, game.size);
      const unmarked = nearby.filter(i => {
        const cell = game.cells[i];
        return cell.kind === 'soil' && !cell.planted && !cell.flagged;
      });
      const remaining = tile.clue - nearby.filter(i => game.cells[i].flagged).length;
      if (remaining !== 0 && remaining !== unmarked.length) continue;
      for (const i of unmarked) {
        const action = remaining === 0 ? plant : toggleFlag;
        assert.ok(action(game, i));
        assert.notEqual(game.status, 'lost');
        if (game.status === 'won') return;
        changed = true;
      }
    }
  } while (changed);
}

for (const level of DIFFICULTIES) {
  test(`${level.label}: all 104 plots have accurate clues and can be won without a guess`, () => {
    const layouts = new Set();
    for (let seed = 0; seed < 104; seed++) {
      const game = createGame(seed, level.id);
      layouts.add(game.cells.map(cell => cell.weed ? 'w' : cell.kind[0]).join(''));
      assert.equal(game.difficulty, level.id);
      assert.equal(game.size, level.size);
      assert.equal(game.cells.length, level.size ** 2);
      assert.equal(game.cells.filter(cell => cell.weed).length, level.weeds);
      assert.equal(game.cells.filter(cell => cell.planted && cell.watered).length, 6);
      assert.equal(game.wateredBeds, 0);
      for (const [index, cell] of game.cells.entries()) {
        assert.equal(cell.clue, touching(index, game.size).filter(i => game.cells[i].weed).length);
      }
      solve(game);
      assert.equal(game.status, 'won', `Puzzle ${seed} stalled`);
      assert.equal(game.wateredBeds, level.beds);
      assert.equal(plant(game, 0), false);
      assert.equal(toggleFlag(game, 0), false);
    }
    assert.equal(layouts.size, 104);
  });
}
