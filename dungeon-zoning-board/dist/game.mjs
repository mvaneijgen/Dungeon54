const SIZE = 5;
const CELLS = Array.from({ length: SIZE * SIZE }, (_, index) => index);
const ROOM_CODES = { slime: 's', treasury: 't', guard: 'g' };
const ROOMS = { s: 'slime', t: 'treasury', g: 'guard', '.': null };
const DAY = 86_400_000;
const FIRST_DAY = Date.UTC(2026, 0, 1);

function distance(a, b) {
  return Math.abs(a % SIZE - b % SIZE) + Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE));
}

const neighbors = CELLS.map(a => CELLS.filter(b => distance(a, b) === 1));

export function todayUTC(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function dateStamp(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const stamp = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(stamp) && todayUTC(new Date(stamp)) === date ? stamp : NaN;
}

export function emptyLayout() {
  return Array(SIZE * SIZE).fill(null);
}

function shuffleCells(seed) {
  const order = [...CELLS];
  for (let end = order.length - 1; end > 0; end--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const chosen = Math.floor((seed / 2 ** 32) * (end + 1));
    [order[end], order[chosen]] = [order[chosen], order[end]];
  }
  return order;
}

export function getPuzzle(date = todayUTC()) {
  const stamp = dateStamp(date);
  if (!Number.isFinite(stamp)) throw new RangeError('Invalid puzzle date');
  const id = (stamp - FIRST_DAY) / DAY + 1;
  const order = shuffleCells(stamp / DAY);
  const fixtures = emptyLayout();
  const exit = order.find(cell => neighbors[cell].length < 4);
  fixtures[exit] = 'exit';

  // Keep a 2×2 square open for two treasuries and their guards.
  const square = order.find(cell => cell % SIZE < SIZE - 1 && cell < SIZE * (SIZE - 1)
    && [cell, cell + 1, cell + SIZE, cell + SIZE + 1].every(i => distance(i, exit) >= 3));
  const reserved = new Set([exit, square, square + 1, square + SIZE, square + SIZE + 1]);
  for (let i = 0; i < 2; i++) {
    const drain = order.find(cell => !reserved.has(cell)
      && neighbors[cell].filter(other => !reserved.has(other)).length >= 2);
    fixtures[drain] = 'drain';
    reserved.add(drain);
    for (const other of neighbors[drain].filter(cell => !reserved.has(cell)).slice(0, 2)) {
      reserved.add(other);
    }
  }
  for (const pillar of order.filter(cell => !reserved.has(cell)).slice(0, 3)) {
    fixtures[pillar] = 'pillar';
  }
  return { date, id, fixtures };
}

function challengeFixtures(seed) {
  const order = shuffleCells(seed);
  const exit = order.find(i => neighbors[i].length < 4);
  const plots = order.filter(i => i !== exit);
  const fixtures = emptyLayout();
  fixtures[exit] = 'exit';
  fixtures[plots[0]] = fixtures[plots[1]] = 'drain';
  const pillarCount = 8 + seed % 3;
  for (const i of plots.slice(2, 2 + pillarCount)) fixtures[i] = 'pillar';
  return fixtures;
}

function isUniqueChallenge(fixtures) {
  const free = CELLS.filter(i => !fixtures[i]);
  const exit = fixtures.indexOf('exit');
  const slimeSites = free.filter(i => neighbors[i].some(n => fixtures[n] === 'drain'));
  const treasurySites = free.filter(i => distance(i, exit) === 4);
  // Both room types need decoys so their locations cannot be read from one rule alone.
  if (slimeSites.length < 3 || treasurySites.length < 3) return false;
  let found = false;
  for (const [a, first] of treasurySites.entries()) {
    for (const second of treasurySites.slice(a + 1)) {
      // Treasuries on the same distance ring cannot be orthogonal neighbors.
      const firstGuards = neighbors[first].filter(i => !fixtures[i] && !neighbors[second].includes(i));
      const secondGuards = neighbors[second].filter(i => !fixtures[i] && !neighbors[first].includes(i));
      for (const guardA of firstGuards) {
        for (const guardB of secondGuards) {
          const choices = slimeSites.filter(i => i !== first && i !== second && i !== guardA && i !== guardB).length;
          if (choices > 2 || (choices === 2 && found)) return false;
          if (choices === 2) found = true;
        }
      }
    }
  }
  return found;
}

export function getChallenge(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid challenge seed');
  for (let attempt = 0; attempt < 1024; attempt++) {
    const candidate = (seed + Math.imul(attempt, 0x9e3779b9)) >>> 0;
    const fixtures = challengeFixtures(candidate);
    if (isUniqueChallenge(fixtures)) return { seed, id: seed, fixtures };
  }
  // A verified single-solution board bounds generation time even for unlucky seeds.
  return { seed, id: seed, fixtures: challengeFixtures(2036052037) };
}

export function evaluateLayout(puzzle, layout) {
  const counts = { slime: 0, treasury: 0, guard: 0 };
  const validCounts = { ...counts };
  const violations = [];
  const exit = puzzle.fixtures.indexOf('exit');
  const challenge = puzzle.seed !== undefined;
  let placed = 0;
  for (const [index, room] of layout.entries()) {
    if (room === null) continue;
    counts[room]++;
    placed++;
    let valid = false;
    if (room === 'slime') valid = neighbors[index].some(i => puzzle.fixtures[i] === 'drain');
    if (room === 'treasury') valid = challenge ? distance(index, exit) === 4 : distance(index, exit) >= 3;
    if (room === 'guard') {
      const treasuries = neighbors[index].filter(i => layout[i] === 'treasury');
      valid = challenge
        ? treasuries.length === 1 && neighbors[treasuries[0]].filter(i => layout[i] === 'guard').length === 1
        : treasuries.length > 0;
    }
    if (valid && !puzzle.fixtures[index]) validCounts[room]++;
    else violations.push(index);
  }
  const fulfilled = Object.fromEntries(Object.keys(counts).map(room =>
    [room, counts[room] === 2 && validCounts[room] === 2]));
  return { placed, counts, validCounts, fulfilled, violations, complete: Object.values(fulfilled).every(Boolean) };
}

function validLayout(puzzle, layout) {
  if (!Array.isArray(layout) || layout.length !== CELLS.length) return false;
  const counts = { slime: 0, treasury: 0, guard: 0 };
  return CELLS.every(i => {
    const room = layout[i];
    if (room === null) return true;
    return typeof room === 'string' && Object.hasOwn(ROOM_CODES, room)
      && !puzzle.fixtures[i] && ++counts[room] <= 2;
  });
}

export function encodeLayout(puzzle, layout) {
  if (!validLayout(puzzle, layout)) throw new RangeError('Invalid room placement');
  const prefix = puzzle.seed === undefined ? '1.' + puzzle.date : '2.' + puzzle.seed.toString(16).padStart(8, '0');
  return prefix + '.' + layout.map(room => ROOM_CODES[room] ?? '.').join('');
}

export function decodeLayout(token) {
  if (typeof token !== 'string') return null;
  const match = /^(?:1\.(\d{4}-\d{2}-\d{2})|2\.([0-9a-f]{8}))\.([stg.]{25})$/.exec(token);
  if (!match || (match[1] && !Number.isFinite(dateStamp(match[1])))) return null;
  const puzzle = match[1] ? getPuzzle(match[1]) : getChallenge(parseInt(match[2], 16));
  const layout = Array.from(match[3], code => ROOMS[code]);
  return validLayout(puzzle, layout) ? { puzzle, layout } : null;
}
