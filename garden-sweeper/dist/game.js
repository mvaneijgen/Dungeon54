const CAN = 24;
const STARTING_FLOWERS = [16, 17, 25, 26, 32, 33];

export const DIFFICULTIES = [
  { id: 'easy', label: 'Easy', size: 8, beds: 3, weeds: 10 },
  { id: 'medium', label: 'Medium', size: 16, beds: 5, weeds: 44 },
  { id: 'hard', label: 'Hard', size: 24, beds: 7, weeds: 110 },
  { id: 'expert', label: 'Expert', size: 32, beds: 9, weeds: 215 },
  { id: 'master', label: 'Master', size: 48, beds: 13, weeds: 508 },
  { id: 'legend', label: 'Legend', size: 64, beds: 17, weeds: 944 },
];

// Each layout can be solved from visible flower clues in all eight orientations.
const GARDENS = [
  { beds: [4, 23, 53], weeds: [14, 18, 22, 34, 49, 51, 57, 58, 59, 63] },
  { beds: [5, 37, 59], weeds: [0, 6, 8, 13, 14, 15, 18, 30, 51, 52] },
  { beds: [12, 46, 61], weeds: [5, 28, 31, 34, 41, 43, 45, 49, 55, 58] },
  { beds: [5, 39, 52], weeds: [7, 10, 11, 14, 19, 27, 31, 42, 47, 62] },
  { beds: [11, 39, 59], weeds: [0, 3, 5, 10, 12, 18, 20, 47, 54, 56] },
  { beds: [11, 37, 54], weeds: [1, 4, 8, 9, 18, 30, 39, 48, 52, 60] },
  { beds: [4, 23, 53], weeds: [2, 7, 40, 42, 44, 45, 49, 51, 59, 63] },
  { beds: [5, 37, 53], weeds: [1, 7, 10, 18, 23, 34, 40, 51, 57, 61] },
  { beds: [4, 22, 53], weeds: [8, 23, 38, 40, 41, 46, 54, 55, 57, 59] },
  { beds: [11, 46, 58], weeds: [3, 4, 7, 9, 14, 21, 37, 38, 40, 41] },
  { beds: [5, 47, 60], weeds: [7, 10, 22, 23, 39, 40, 41, 49, 53, 62] },
  { beds: [13, 46, 60], weeds: [3, 8, 9, 31, 34, 50, 52, 54, 58, 61] },
  { beds: [12, 47, 60], weeds: [0, 6, 13, 14, 19, 30, 34, 37, 50, 63] },
];

// Only seeds that the visible-clue solver can finish go into the rotation.
const LAYOUT_SEEDS = {
  medium: [2, 3, 6, 7, 10, 19, 20, 23, 24, 25, 30, 36, 38],
  hard: [20, 36, 61, 62, 63, 73, 81, 101, 104, 107, 113, 130, 135],
  expert: [387, 535, 651, 899, 929, 932, 1128, 1627, 1771, 1945, 2031, 2097, 2137],
  master: [17, 18, 40, 56, 76, 110, 117, 130, 137, 157, 161, 167, 175],
  legend: [101, 491, 603, 619, 723, 771, 1018, 1318, 1747, 1807, 2060, 2438, 2471],
};

function largeGarden({ size, beds: bedCount, weeds: weedCount }, seed) {
  const can = (size / 2 - 1) * size;
  const flowers = [can - size, can - size + 1, can + 1, can + 2, can + size, can + size + 1];
  const soil = Array.from({ length: size * size }, (_, i) => i)
    .filter(index => index !== can && !flowers.includes(index));
  for (let i = soil.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(seed / 2 ** 32 * (i + 1));
    [soil[i], soil[j]] = [soil[j], soil[i]];
  }
  const beds = [];
  const distance = (a, b) => Math.abs(a % size - b % size) + Math.abs(Math.floor(a / size) - Math.floor(b / size));
  for (const index of soil) {
    if (distance(index, can) < size / 3 || beds.some(bed => distance(index, bed) < size / 4)) continue;
    beds.push(index);
    if (beds.length === bedCount) break;
  }
  const candidates = soil.filter(index => !beds.includes(index));
  const weeds = candidates.slice(0, size >= 48 ? Math.floor(weedCount / 2) : weedCount);
  if (weeds.length < weedCount) {
    // Group the remaining weeds around these roots to leave open ground between patches.
    const roots = new Set(weeds);
    for (const index of candidates.slice(weeds.length)) {
      if (neighbors(index, false, size).some(neighbor => roots.has(neighbor))) weeds.push(index);
      if (weeds.length === weedCount) break;
    }
  }
  return { can, flowers, beds, weeds };
}

function transform(index, symmetry, size) {
  let row = Math.floor(index / size);
  let col = index % size;
  if (symmetry >= 4) col = size - 1 - col;
  for (let turn = 0; turn < symmetry % 4; turn++) {
    [row, col] = [col, size - 1 - row];
  }
  return row * size + col;
}

function neighbors(index, includeDiagonals, size) {
  const result = [];
  const row = Math.floor(index / size);
  const col = index % size;
  for (let r = Math.max(0, row - 1); r <= Math.min(size - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(size - 1, col + 1); c++) {
      if (r === row && c === col) continue;
      if (includeDiagonals || r === row || c === col) result.push(r * size + c);
    }
  }
  return result;
}

function spreadWater(game, start) {
  const { cells } = game;
  cells[start].watered = true;
  const pending = [start];
  while (pending.length) {
    for (const index of neighbors(pending.pop(), false, game.size)) {
      const cell = cells[index];
      if (cell.watered || (cell.kind === 'soil' && !cell.planted)) continue;
      cell.watered = true;
      if (cell.kind === 'bed') game.wateredBeds++;
      pending.push(index);
    }
  }
  if (game.wateredBeds === game.totalBeds) game.status = 'won';
}

export function createGame(seed = Math.floor(Math.random() * 2 ** 32), difficulty = 'easy') {
  seed = seed >>> 0;
  const level = DIFFICULTIES.find(entry => entry.id === difficulty) ?? DIFFICULTIES[0];
  const { size } = level;
  const seeds = LAYOUT_SEEDS[level.id];
  const layout = seeds
    ? largeGarden(level, seeds[seed % seeds.length])
    : { ...GARDENS[seed % GARDENS.length], can: CAN, flowers: STARTING_FLOWERS };
  const orient = index => transform(index, seed % 8, size);
  const can = orient(layout.can);
  const beds = new Set(layout.beds.map(orient));
  const weeds = new Set(layout.weeds.map(orient));
  const flowers = new Set(layout.flowers.map(orient));
  const cells = Array.from({ length: size * size }, (_, index) => ({
    kind: index === can ? 'can' : beds.has(index) ? 'bed' : 'soil',
    planted: flowers.has(index),
    flagged: false,
    watered: false,
    weed: weeds.has(index),
    clue: neighbors(index, true, size).filter(neighbor => weeds.has(neighbor)).length,
  }));
  const game = {
    size, seed, difficulty: level.id, cells, status: 'playing', hitIndex: null,
    weedCount: weeds.size, totalBeds: beds.size, wateredBeds: 0,
  };
  spreadWater(game, can);
  return game;
}

function isUnplantedSoil(game, index) {
  const cell = game.cells[index];
  return game.status === 'playing' && Number.isInteger(index) &&
    cell?.kind === 'soil' && !cell.planted;
}

export function plant(game, index) {
  if (!isUnplantedSoil(game, index) || game.cells[index].flagged) return false;
  const cell = game.cells[index];
  if (cell.weed) {
    game.hitIndex = index;
    game.status = 'lost';
  } else {
    cell.planted = true;
    if (neighbors(index, false, game.size).some(neighbor => game.cells[neighbor].watered)) {
      spreadWater(game, index);
    }
  }
  return true;
}

export function toggleFlag(game, index) {
  if (!isUnplantedSoil(game, index)) return false;
  const cell = game.cells[index];
  if (!cell.flagged && game.cells.filter(tile => tile.flagged).length >= game.weedCount) return false;
  cell.flagged = !cell.flagged;
  return true;
}

export function plantAroundZero(game, index) {
  const cell = game.cells[index];
  if (!cell || (!cell.planted && cell.kind === 'soil') || cell.clue !== 0) return [];
  return neighbors(index, true, game.size).filter(neighbor => plant(game, neighbor));
}
