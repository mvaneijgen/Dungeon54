import { createGame, DIFFICULTIES, plant, plantAroundZero, toggleFlag } from './game.js';
import { icon } from './icons.js';

const byId = id => document.getElementById(id);
const board = byId('board');
const viewport = document.querySelector('.plot-viewport');
const overviewButton = byId('plot-overview');
const difficulty = byId('difficulty');
const dialog = byId('dialog');
const storageKey = 'garden-sweeper.v1';
let game = createGame(0);
let plantedInOrder = [];
let tool = 'plant';
let activeIndex = 0;
let returnFocus;
let tiles = [];
let overview = false;
let previousScroll;
let press;
let ignorePointerClick = false;

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !Number.isInteger(saved.seed) || !Array.isArray(saved.plants) || !Array.isArray(saved.flags)) return;
    const restored = createGame(saved.seed, saved.difficulty);
    const moves = [];
    for (const index of new Set(saved.flags)) toggleFlag(restored, index);
    for (const index of saved.plants) {
      if (plant(restored, index)) moves.push(index);
    }
    plantedInOrder = moves;
    game = restored;
  } catch { /* Storage can be unavailable in private browsing. */ }
}

function save() {
  const flags = game.cells.flatMap((cell, index) => cell.flagged ? [index] : []);
  try {
    localStorage.setItem(storageKey, JSON.stringify({ seed: game.seed, difficulty: game.difficulty, plants: plantedInOrder, flags }));
  } catch { /* Play continues when browser storage is full or unavailable. */ }
}

function columnLabel(col) {
  let label = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label;
  }
  return label;
}

function position(index) {
  return columnLabel(index % game.size) + (Math.floor(index / game.size) + 1);
}

function tileView(cell, index) {
  const known = cell.planted || cell.kind !== 'soil';
  const revealWeed = game.status === 'lost' && cell.weed;
  let piece = 'soil';
  let label = 'Unplanted soil';
  if (known) {
    piece = cell.planted ? 'flower' : cell.kind;
    if (cell.kind === 'can') label = 'Watering can';
    else if (cell.kind === 'bed') label = cell.watered ? 'Watered bed' : 'Dry bed';
    else label = cell.watered ? 'Watered flower' : 'Flower';
    label += ', ' + cell.clue + (cell.clue === 1 ? ' neighboring weed' : ' neighboring weeds');
  } else if (revealWeed) {
    piece = 'weed';
    label = cell.flagged ? 'Correctly flagged weed' : 'Weed';
  } else if (cell.flagged) {
    piece = 'flag';
    label = 'Flagged soil';
  }
  const classes = ['tile', known ? 'known' : 'unknown', cell.kind];
  if (cell.watered) classes.push('watered');
  if (index === game.hitIndex) classes.push('hit');
  return { piece, label, classes: classes.join(' '), known };
}

function renderTile(index) {
  const cell = game.cells[index];
  const tile = tiles[index];
  const { piece, label, classes, known } = tileView(cell, index);
  const pos = position(index);
  const title = pos + ' · ' + label;
  tile.className = classes;
  tile.setAttribute('aria-label', pos + ', ' + label);
  tile.title = title;
  const pieceClass = piece === 'soil' ? 'piece soil-mark' : 'piece ' + piece + '-piece';
  tile.innerHTML = icon(piece, pieceClass);
  if (known) {
    const clue = document.createElement('span');
    clue.className = 'clue';
    clue.dataset.clue = cell.clue;
    clue.textContent = cell.clue;
    tile.append(clue);
  }
}

function setTool(next) {
  tool = next;
  board.classList.toggle('flag-mode', tool === 'flag');
  byId('plant-tool').setAttribute('aria-pressed', String(tool === 'plant'));
  byId('flag-tool').setAttribute('aria-pressed', String(tool === 'flag'));
  byId('tool-hint').textContent = tool === 'plant' ? 'Plant safe soil, or tap a 0 to plant around it.' : 'Mark a suspected weed. Tap again to unflag.';
  updateGestureHint();
}

function draw(changed) {
  if (changed === undefined) {
    game.cells.forEach((_, index) => renderTile(index));
  } else {
    changed.forEach(renderTile);
    if (game.status === 'lost') {
      game.cells.forEach((cell, index) => {
        if (cell.weed) renderTile(index);
      });
    } else if (changed.some(index => game.cells[index].watered)) {
      game.cells.forEach((cell, index) => {
        if (cell.watered && !tiles[index].classList.contains('watered')) renderTile(index);
      });
    }
  }
  byId('count').textContent = game.wateredBeds;
  byId('flags').textContent = game.cells.filter(cell => cell.flagged).length;
  byId('weeds').textContent = game.weedCount;
  [...byId('bed-meter').children].forEach((bar, index) => bar.classList.toggle('filled', index < game.wateredBeds));
  board.classList.toggle('playing', game.status === 'playing');
  byId('plot-state').classList.toggle('lost', game.status === 'lost');
  byId('plot-state').textContent = {
    playing: 'Growing', won: 'All beds watered', lost: 'Weed uncovered at ' + position(game.hitIndex ?? 0),
  }[game.status];
  byId('plant-tool').disabled = byId('flag-tool').disabled = game.status !== 'playing';
}

function setFocus(index, focus = true) {
  tiles[activeIndex].tabIndex = -1;
  activeIndex = index;
  tiles[index].tabIndex = 0;
  if (focus) tiles[index].focus();
}

function startGame(seed, level = game.difficulty) {
  game = createGame(seed, level);
  plantedInOrder = [];
  setTool('plant');
  buildPlot(true);
  save();
  byId('announce').textContent = 'Fresh garden. ' + game.totalBeds + ' beds to water.';
}

function newGarden(level = game.difficulty) {
  // Adjacent seeds use different layouts and orientations.
  const nextSeed = (game.seed + 1 + Math.floor(Math.random() * 7)) >>> 0;
  startGame(nextSeed, level);
}

function showDialog(title, content, actions) {
  returnFocus = document.activeElement;
  byId('dialog-title').textContent = title;
  byId('dialog-copy').innerHTML = content;
  const buttons = actions.map(([label, callback], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = index === 0 ? 'text-button dialog-primary' : 'text-button';
    button.textContent = label;
    button.addEventListener('click', () => {
      dialog.close();
      if (callback) callback();
    });
    return button;
  });
  byId('dialog-actions').replaceChildren(...buttons);
  dialog.showModal();
  buttons[0].focus();
}

function showResult() {
  if (game.status === 'won') {
    showDialog('Your garden is in bloom!', '<p>All ' + game.totalBeds + ' beds share a flower path to the watering can.</p>',
      [['New garden', newGarden], ['View garden']]);
  } else {
    const location = position(game.hitIndex);
    showDialog('A weed took root', '<p>You uncovered a weed at <strong>' + location + '</strong>. All weeds are now visible on the plot.</p>',
      [['Try this garden again', () => startGame(game.seed)], ['View garden'], ['New garden', newGarden]]);
  }
}

function play(index, action) {
  if (game.status !== 'playing') return;
  const before = game.wateredBeds;
  const changed = action === 'flag' ? (toggleFlag(game, index) ? [index] : [])
    : plant(game, index) ? [index] : plantAroundZero(game, index);
  if (!changed.length) {
    const cell = game.cells[index];
    if (action === 'plant' && cell.flagged) byId('announce').textContent = 'Remove the flag before planting.';
    else if (action === 'flag' && cell.kind === 'soil' && !cell.planted) byId('announce').textContent = 'All ' + game.weedCount + ' flags are in use.';
    return;
  }
  if (action === 'plant') plantedInOrder.push(...changed);
  draw(changed);
  if (action === 'plant') {
    for (const tile of changed) if (game.cells[tile].planted) tiles[tile].classList.add('planted-now');
  }
  save();
  let message = changed[0] === index ? tiles[index].getAttribute('aria-label') : 'Planted ' + changed.length + ' around ' + position(index) + '.';
  if (before !== game.wateredBeds) message += '. ' + game.wateredBeds + ' of ' + game.totalBeds + ' beds watered.';
  byId('announce').textContent = message;
  if (game.status !== 'playing') {
    updateGestureHint();
    showResult();
  }
}

for (const placeholder of document.querySelectorAll('[data-icon]')) {
  placeholder.innerHTML = icon(placeholder.dataset.icon);
}
const themeToggle = byId('theme-toggle');
function updateThemeControl() {
  const dark = document.documentElement.dataset.theme === 'dark';
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeToggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  themeToggle.firstElementChild.innerHTML = icon(dark ? 'sun' : 'moon');
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
}
themeToggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  updateThemeControl();
  try { localStorage.setItem('garden-sweeper.theme', theme); } catch { /* Keep this tab's choice. */ }
});

function updateGestureHint() {
  if (overview) {
    byId('gesture-hint').textContent = 'Choose a spot to zoom in.';
    return;
  }
  if (game.status !== 'playing') {
    byId('gesture-hint').textContent = game.size > 8 ? 'Swipe to explore the finished garden.' : '';
    return;
  }
  const tap = tool === 'plant' ? 'Tap to plant.' : 'Tap to flag.';
  byId('gesture-hint').textContent = tap + ' Hold to toggle a flag.' + (game.size > 8 ? ' Swipe to explore.' : '');
}

function setOverview(enabled) {
  overview = enabled;
  viewport.toggleAttribute('data-overview', enabled);
  overviewButton.setAttribute('aria-pressed', String(enabled));
  overviewButton.textContent = enabled ? 'Back to plot' : 'Overview';
  updateGestureHint();
}

function centerTile(index) {
  const tile = tiles[index].getBoundingClientRect();
  const frame = viewport.getBoundingClientRect();
  viewport.scrollBy(tile.left - frame.left + (tile.width - viewport.clientWidth) / 2,
    tile.top - frame.top + (tile.height - viewport.clientHeight) / 2);
}

overviewButton.addEventListener('click', () => {
  if (overview) {
    setOverview(false);
    viewport.scrollTo(previousScroll.left, previousScroll.top);
  } else {
    previousScroll = { left: viewport.scrollLeft, top: viewport.scrollTop };
    setOverview(true);
  }
});

function buildPlot(focusCan) {
  cancelPress();
  difficulty.value = game.difficulty;
  viewport.toggleAttribute('data-large', game.size > 8);
  overviewButton.hidden = game.size <= 8;
  setOverview(false);
  board.parentElement.style.setProperty('--board-size', game.size);
  board.setAttribute('aria-label', 'Garden plot, ' + game.size + ' rows and ' + game.size + ' columns');
  byId('plot-size').textContent = game.size + ' × ' + game.size + ' plot';
  byId('total-beds').textContent = game.totalBeds;
  byId('bed-meter').replaceChildren(...Array.from({ length: game.totalBeds }, () => document.createElement('span')));
  const columns = byId('columns');
  const rows = byId('rows');
  columns.replaceChildren();
  rows.replaceChildren();
  for (let index = 0; index < game.size; index++) {
    const col = document.createElement('span');
    col.textContent = columnLabel(index);
    columns.append(col);
    const row = document.createElement('span');
    row.textContent = index + 1;
    rows.append(row);
  }
  tiles = game.cells.map((_, index) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.dataset.index = index;
    tile.dataset.tone = (index * 7 + Math.floor(index / 6)) % 4;
    tile.tabIndex = -1;
    return tile;
  });
  draw();
  board.replaceChildren(...tiles);
  activeIndex = game.cells.findIndex(cell => cell.kind === 'can');
  const can = tiles[activeIndex];
  can.tabIndex = 0;
  if (focusCan) can.focus({ preventScroll: true });
  centerTile(activeIndex);
}

function cancelPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press.tile.classList.remove('holding');
  press = null;
}

// Leave native pan and pinch gestures to the browser. Only a stationary press flags.
document.addEventListener('pointerdown', event => {
  cancelPress();
  ignorePointerClick = !event.isPrimary;
  const tile = event.target.closest('#board .tile');
  if (!tile || !event.isPrimary || event.button !== 0 || event.ctrlKey) return;
  press = { id: event.pointerId, type: event.pointerType, x: event.clientX, y: event.clientY, tile };
  if (overview || game.status !== 'playing' || !tile.classList.contains('unknown')) return;
  tile.classList.add('holding');
  press.timer = setTimeout(() => {
    ignorePointerClick = true;
    tile.classList.remove('holding');
    setFocus(Number(tile.dataset.index), false);
    play(activeIndex, 'flag');
  }, 450);
}, { passive: true });

window.addEventListener('pointermove', event => {
  if (press?.id !== event.pointerId) return;
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) {
    ignorePointerClick = true;
    cancelPress();
  }
}, { passive: true });
window.addEventListener('pointerup', event => {
  if (press?.id === event.pointerId) cancelPress();
}, { passive: true });
window.addEventListener('pointercancel', event => {
  if (press?.id === event.pointerId) {
    ignorePointerClick = true;
    cancelPress();
  }
}, { passive: true });
window.addEventListener('blur', cancelPress);

board.addEventListener('focusin', event => setFocus(Number(event.target.dataset.index), false));
board.addEventListener('click', event => {
  const tile = event.target.closest('button');
  if (!tile) return;
  if (event.detail && ignorePointerClick) {
    event.preventDefault();
    return;
  }
  setFocus(Number(tile.dataset.index), false);
  if (overview) {
    setOverview(false);
    centerTile(activeIndex);
    tiles[activeIndex].focus({ preventScroll: true });
  } else play(activeIndex, tool);
});
board.addEventListener('contextmenu', event => {
  const tile = event.target.closest('button');
  if (!tile) return;
  event.preventDefault();
  // Touch browsers can synthesize a context menu during the same long press.
  if (overview || event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents || press?.type === 'touch') return;
  if (press) cancelPress();
  setFocus(Number(tile.dataset.index));
  play(activeIndex, 'flag');
});
board.addEventListener('keydown', event => {
  const row = Math.floor(activeIndex / game.size);
  const col = activeIndex % game.size;
  const nextIndex = {
    ArrowUp: Math.max(0, row - 1) * game.size + col,
    ArrowDown: Math.min(game.size - 1, row + 1) * game.size + col,
    ArrowLeft: row * game.size + Math.max(0, col - 1),
    ArrowRight: row * game.size + Math.min(game.size - 1, col + 1),
    Home: row * game.size, End: row * game.size + game.size - 1,
  }[event.key];
  if (nextIndex !== undefined) {
    event.preventDefault();
    setFocus(nextIndex);
  } else if (!overview && event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) play(activeIndex, 'flag');
  }
});
byId('plant-tool').addEventListener('click', () => setTool('plant'));
byId('flag-tool').addEventListener('click', () => setTool('flag'));
byId('help').addEventListener('click', () => {
  showDialog('How to play', `<p>Start with the flowers around the watering can.</p><ul><li><strong>Read a clue.</strong> A 0 means every tile touching it is safe, including diagonals. A 2 touches exactly two weeds.</li><li><strong>Plant or flag.</strong> Tap safe soil to plant a flower and reveal its clue. Hold soil to place or remove a flag. Planting a weed ends the game.</li><li><strong>Carry water.</strong> Grow an unbroken path through flowers and beds that share an edge. Water every bed to win.</li></ul><p>Swipe to explore larger gardens, or choose Overview to jump to a spot. Use arrow keys to move, Enter to use your tool, or F to flag. Right-click also flags a tile.</p>
    <maker-credit project="Garden Sweeper" reason="I wanted to give the clues in Minesweeper a second purpose. Once I know where it’s safe to plant, can I grow a path that carries water to every flower bed?">
      <a href="https://mvaneijgen.nl/">About the maker</a>
    </maker-credit>`, [['Back to garden']]);
});
function requestGarden(level) {
  if (game.status === 'playing' && (plantedInOrder.length || game.cells.some(cell => cell.flagged))) {
    showDialog('Start a new garden?', '<p>Your current plot will be replaced with a fresh puzzle.</p>', [['Keep playing'], ['New garden', () => newGarden(level)]]);
  } else newGarden(level);
}
for (const level of DIFFICULTIES) {
  difficulty.add(new Option(level.label + ' · ' + level.size + ' × ' + level.size, level.id));
}
difficulty.addEventListener('change', () => {
  const nextLevel = difficulty.value;
  difficulty.value = game.difficulty;
  requestGarden(nextLevel);
});
byId('new-game').addEventListener('click', () => requestGarden(game.difficulty));
byId('close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => {
  if (document.activeElement === document.body) returnFocus?.focus();
});
updateThemeControl();
restore();
buildPlot(false);
