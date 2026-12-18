import assert from 'node:assert/strict';
import test from 'node:test';
import { todayUTC, getPuzzle, getChallenge, emptyLayout, evaluateLayout, encodeLayout, decodeLayout } from '../dist/game.mjs';

test('UTC midnight selects the same daily board worldwide', () => {
  assert.equal(todayUTC(new Date('2026-11-22T00:15:00+01:00')), '2026-11-21');
  assert.equal(todayUTC(new Date('2026-11-21T19:15:00-05:00')), '2026-11-22');
  assert.deepEqual(getPuzzle('2026-11-21'), getPuzzle('2026-11-21'));
  assert.notDeepEqual(getPuzzle('2026-11-21').fixtures, getPuzzle('2026-11-22').fixtures);
  assert.throws(() => getPuzzle('2026-02-30'), RangeError);
});

test('rules use shared edges and count each room in its current position', () => {
  const fixtures = emptyLayout();
  fixtures[0] = 'exit';
  fixtures[9] = 'drain';
  const puzzle = { fixtures };
  const layout = emptyLayout();
  layout[4] = layout[10] = 'slime'; // 10 wraps to the next row.
  layout[2] = layout[15] = 'treasury';
  layout[16] = layout[21] = 'guard'; // 21 touches 15 only diagonally.
  const report = evaluateLayout(puzzle, layout);
  assert.equal(report.placed, 6);
  assert.deepEqual(report.validCounts, { slime: 1, treasury: 1, guard: 1 });
  assert.deepEqual(report.violations, [2, 10, 21]);
  assert.equal(report.complete, false);
  layout[10] = layout[2] = layout[21] = null;
  layout[8] = 'slime';
  layout[3] = 'treasury';
  layout[20] = 'guard';
  assert.equal(evaluateLayout(puzzle, layout).complete, true);
  layout[15] = null;
  assert.deepEqual(evaluateLayout(puzzle, layout).validCounts, { slime: 2, treasury: 1, guard: 0 });
});

function distance(a, b) {
  return Math.abs(a % 5 - b % 5) + Math.abs(Math.floor(a / 5) - Math.floor(b / 5));
}

function* pairs(items) {
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) yield [items[i], items[j]];
  }
}

test('each daily plot for a full year admits at least 24 distinct zoning plans', () => {
  for (let day = 1; day <= 365; day++) {
    const puzzle = getPuzzle(todayUTC(new Date(Date.UTC(2026, 0, day))));
    assert.equal(puzzle.id, day);
    const { fixtures } = puzzle;
    const free = fixtures.flatMap((f, i) => f === null ? [i] : []);
    const drains = fixtures.flatMap((f, i) => f === 'drain' ? [i] : []);
    const exit = fixtures.indexOf('exit');
    assert.equal(free.length, 19);
    assert.equal(drains.length, 2);
    assert.equal(fixtures.filter(cell => cell === 'pillar').length, 3);
    assert.ok(exit % 5 === 0 || exit % 5 === 4 || exit < 5 || exit >= 20);
    let solutions = 0;
    search: for (const treasuries of pairs(free.filter(i => distance(i, exit) >= 3))) {
      const guardSites = free.filter(i => !treasuries.includes(i) && treasuries.some(t => distance(t, i) === 1));
      for (const guards of pairs(guardSites)) {
        const slimeSites = free.filter(i => !treasuries.includes(i) && !guards.includes(i)
          && drains.some(d => distance(d, i) === 1));
        for (const slimes of pairs(slimeSites)) {
          if (solutions === 0) {
            const plan = emptyLayout();
            for (const t of treasuries) plan[t] = 'treasury';
            for (const g of guards) plan[g] = 'guard';
            for (const s of slimes) plan[s] = 'slime';
            assert.equal(evaluateLayout(puzzle, plan).complete, true);
          }
          if (++solutions === 24) break search;
        }
      }
    }
    assert.equal(solutions, 24, puzzle.date);
  }
});

test('share tokens keep the date and room positions, including incomplete plans', () => {
  const puzzle = getPuzzle('2028-02-29');
  const layout = emptyLayout();
  const free = puzzle.fixtures.flatMap((f, i) => !f ? [i] : []);
  layout[free[0]] = 'guard';
  layout[free[1]] = 'treasury';
  const token = encodeLayout(puzzle, layout);
  assert.deepEqual(decodeLayout(token), { puzzle, layout });
  for (const bad of [null, token + '.', token.replace('2028', '2027'), token.replace('1.', '2.'), token.replace('t', 'x')]) {
    assert.equal(decodeLayout(bad), null);
  }
  layout[free[2]] = layout[free[3]] = layout[free[4]] = 'slime';
  assert.throws(() => encodeLayout(puzzle, layout), RangeError);
  const invalid = layout.map(room => room === null ? '.' : room[0]).join('');
  assert.equal(decodeLayout('1.' + puzzle.date + '.' + invalid), null);
  const occupied = emptyLayout();
  occupied[puzzle.fixtures.indexOf('exit')] = 'g';
  assert.equal(decodeLayout('1.' + puzzle.date + '.' + occupied.map(x => x ?? '.').join('')), null);
});

test('a previously shared daily plan still opens on its original site', () => {
  const token = '1.2026-11-21.st.tg.s.g................';
  const { puzzle, layout } = decodeLayout(token);
  const symbols = { pillar: 'P', drain: 'D', exit: 'E' };
  assert.equal(puzzle.fixtures.map(item => symbols[item] ?? '.').join(''), '..P..D........P....E...DP');
  assert.equal(evaluateLayout(puzzle, layout).complete, true);
  assert.equal(encodeLayout(puzzle, layout), token);
});

// Enumerate placements from the printed rules, independently of generation and evaluation.
function* challengeSolutions(fixtures) {
  const sites = fixtures.flatMap((item, i) => item === null ? [i] : []);
  const drains = fixtures.flatMap((item, i) => item === 'drain' ? [i] : []);
  const exit = fixtures.indexOf('exit');
  const slimeSites = sites.filter(i => drains.some(d => distance(i, d) === 1));
  for (const treasuries of pairs(sites.filter(i => distance(i, exit) === 4))) {
    const [left, right] = treasuries;
    const exclusiveGuards = (treasury, other) => sites.filter(i => !treasuries.includes(i)
      && distance(i, treasury) === 1 && distance(i, other) !== 1);
    const rightGuards = exclusiveGuards(right, left);
    for (const guard of exclusiveGuards(left, right)) {
      for (const otherGuard of rightGuards) {
        const available = slimeSites.filter(i => i !== guard && i !== otherGuard && !treasuries.includes(i));
        for (const slimes of pairs(available)) {
          const plan = emptyLayout();
          plan[left] = plan[right] = 'treasury';
          plan[guard] = plan[otherGuard] = 'guard';
          for (const site of slimes) plan[site] = 'slime';
          yield plan;
        }
      }
    }
  }
}

test('generated challenges have one solution across the seed range', () => {
  const boards = new Set();
  const sample = [0xffffffff, ...Array.from({ length: 256 }, (_, i) => Math.imul(i, 2654435761) >>> 0)];
  for (const seed of sample) {
    const puzzle = getChallenge(seed);
    assert.equal(puzzle.seed, seed);
    assert.equal(puzzle.fixtures.length, 25);
    assert.equal(puzzle.fixtures.filter(item => item === 'exit').length, 1);
    const solutions = challengeSolutions(puzzle.fixtures);
    const { value: plan } = solutions.next();
    assert.ok(plan, `Unsolvable seed ${seed}`);
    assert.equal(solutions.next().done, true, `Multiple solutions for seed ${seed}`);
    assert.equal(evaluateLayout(puzzle, plan).complete, true, `Valid plan rejected for seed ${seed}`);
    boards.add(JSON.stringify(puzzle.fixtures));
  }
  assert.ok(boards.size >= 224, `Only ${boards.size} distinct boards in sample`);
  assert.deepEqual(getChallenge(17), getChallenge(17));
});

test('challenge treasuries require exactly four steps and guards pair one-to-one', () => {
  const fixtures = emptyLayout();
  fixtures[0] = 'exit';
  const puzzle = { ...getChallenge(0), fixtures };
  const plan = emptyLayout();
  plan[3] = plan[9] = 'treasury'; // Three and five steps from the exit.
  assert.deepEqual(evaluateLayout(puzzle, plan).violations, [3, 9]);
  plan[3] = plan[9] = null;
  plan[4] = plan[8] = 'treasury';
  plan[9] = 'guard'; // Borders both treasuries.
  assert.deepEqual(evaluateLayout(puzzle, plan).violations, [9]);
  plan[4] = plan[9] = null;
  plan[12] = 'treasury';
  plan[3] = plan[9] = 'guard'; // Both border treasury 8.
  assert.deepEqual(evaluateLayout(puzzle, plan).violations, [3, 9]);
  plan[9] = null;
  plan[17] = 'guard';
  assert.deepEqual(evaluateLayout(puzzle, plan).validCounts, { slime: 0, treasury: 2, guard: 2 });
});

test('challenge shares preserve seed and rooms for blank, partial and complete boards', () => {
  const seed = 0xfedcba98;
  const puzzle = getChallenge(seed);
  const complete = challengeSolutions(puzzle.fixtures).next().value;
  const partial = [...complete];
  partial[partial.indexOf('guard')] = null;
  for (const layout of [emptyLayout(), partial, complete]) {
    const token = encodeLayout(puzzle, layout);
    assert.match(token, /^2\.fedcba98\.[stg.]{25}$/);
    assert.deepEqual(decodeLayout(token), { puzzle, layout });
  }
  for (const seed of [-1, 2 ** 32, 0.25, NaN, '1']) assert.throws(() => getChallenge(seed), RangeError);
  const blank = '.'.repeat(25);
  for (const malformed of ['-0000001', '000000000', 'zzzzzzzz', 'FEDCBA98', '1']) {
    assert.equal(decodeLayout('2.' + malformed + '.' + blank), null);
  }
  const prefix = '2.fedcba98.';
  for (const cells of [blank.slice(1), blank + '.', blank.slice(1) + 'x']) {
    assert.equal(decodeLayout(prefix + cells), null);
  }
  const invalid = Array(25).fill('.');
  invalid[puzzle.fixtures.indexOf('exit')] = 'g';
  assert.equal(decodeLayout(prefix + invalid.join('')), null);
  const overstock = puzzle.fixtures.flatMap((item, i) => item === null ? [i] : []).slice(0, 3);
  invalid.fill('.');
  for (const i of overstock) invalid[i] = 's';
  assert.equal(decodeLayout(prefix + invalid.join('')), null);
});
