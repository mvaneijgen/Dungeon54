import { todayUTC, getPuzzle, getChallenge, emptyLayout, evaluateLayout, encodeLayout, decodeLayout } from './game.mjs?v=2';

const rooms = {
  slime: { name: 'Slime den', title: 'Slime sanitation', rule: 'Each slime den must share an edge with a drain.' },
  treasury: { name: 'Treasury', title: 'Treasure security', rule: 'Keep every treasury at least 3 steps from the exit.' },
  guard: { name: 'Guard post', title: 'Guard duty', rule: 'Each guard post must share an edge with a treasury.' }
};
const fixtures = {
  pillar: ['Pillar', 'A fixed stone pillar. This tile cannot hold a room.'],
  exit: ['Exit', 'The dungeon exit. Treasuries need at least 3 steps of distance.'],
  drain: ['Drain', 'A floor drain. Place slime dens on the tiles beside it.']
};
const challengeRules = {
  treasury: 'Place each treasury exactly 4 steps from the exit.',
  guard: 'Each guard must share an edge with exactly one treasury, and each treasury with exactly one guard.',
  exit: 'Count 4 horizontal or vertical steps from this exit to each treasury.'
};
const $ = id => document.getElementById(id);
const sprite = name => `<svg class="sprite" viewBox="0 0 32 32" aria-hidden="true"><use href="./art/sprites.svg#${name}"></use></svg>`;
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const position = index => `${'ABCDE'[index % 5]}${Math.floor(index / 5) + 1}`;
const key = date => 'dungeon-zoning-board.v1.' + date;

function readSaved(date) {
  try {
    const saved = decodeLayout(localStorage.getItem(key(date)));
    return saved?.puzzle.date === date ? saved.layout : null;
  } catch { return null; }
}

let shared = decodeLayout(location.hash.slice(1));
let puzzle = shared?.puzzle ?? getPuzzle();
let layout = shared?.layout ?? readSaved(puzzle.date) ?? emptyLayout();
let selected = 'slime';
let history = [];
let toastTimer;
let activeIndex = 0;
let previousDate = todayUTC();
const board = $('board');
const modal = $('modal');
document.body.insertAdjacentHTML('beforeend', '<div id="item-hint" aria-hidden="true" hidden><div><strong></strong><p></p></div></div>');
const hint = $('item-hint');
let hoveredItem = null;
let focusedItem = null;

function ruleFor(kind) {
  if (puzzle.seed !== undefined && challengeRules[kind]) return challengeRules[kind];
  return rooms[kind]?.rule ?? fixtures[kind][1];
}

function challengeCode() {
  return puzzle.seed.toString(16).padStart(8, '0').toUpperCase();
}

function newPuzzle() {
  let seed = crypto.getRandomValues(new Uint32Array(1))[0];
  let next = getChallenge(seed);
  while (next.fixtures.every((kind, i) => kind === puzzle.fixtures[i])) {
    seed = (seed + 1) >>> 0;
    next = getChallenge(seed);
  }
  // A fresh history entry keeps the previous board and its draft reachable with Back.
  location.hash = encodeLayout(next, emptyLayout());
}

function updateHint() {
  const target = hoveredItem ?? focusedItem;
  const kind = target?.dataset.room || target?.dataset.kind;
  hint.hidden = !kind || modal.open;
  if (hint.hidden) return;
  const placed = target.classList.contains('occupied');
  const status = placed ? (target.classList.contains('bad') ? ' · Rule unmet' : ' · Rule met') : '';
  hint.querySelector('strong').textContent = (rooms[kind]?.name ?? fixtures[kind][0]) + status;
  hint.querySelector('p').textContent = ruleFor(kind);
  const rect = target.getBoundingClientRect();
  if (rect.bottom <= 0 || rect.top >= window.innerHeight) { hint.hidden = true; return; }
  if (target.matches('.room') && rect.left > hint.offsetWidth + 8) {
    hint.style.left = rect.left - hint.offsetWidth + 'px';
    hint.style.top = Math.max(0, Math.min(rect.top, window.innerHeight - hint.offsetHeight)) + 'px';
    return;
  }
  const left = Math.max(8, Math.min(rect.left + (rect.width - hint.offsetWidth) / 2, document.documentElement.clientWidth - hint.offsetWidth - 8));
  hint.style.left = left + 'px';
  hint.style.top = (rect.top >= hint.offsetHeight ? rect.top - hint.offsetHeight : rect.bottom) + 'px';
}

for (let i = 0; i < 25; i++) {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.dataset.index = i;
  board.append(tile);
}
$('inventory').innerHTML = Object.entries(rooms).map(([type, room]) =>
  `<button type="button" class="room" data-room="${type}">${sprite(type)}<span>${room.name}</span><span class="amount"></span></button>`
).join('');
$('rules').innerHTML = Object.entries(rooms).map(([type, room]) =>
  `<li data-rule="${type}"><span class="rule-state" aria-hidden="true"></span><div><strong>${room.title}</strong><p>${room.rule}</p></div></li>`
).join('');
$('segments').innerHTML = '<i></i>'.repeat(6);

function render() {
  const state = evaluateLayout(puzzle, layout);
  if (state.counts[selected] === 2) selected = Object.keys(rooms).find(type => state.counts[type] < 2) ?? selected;
  for (let i = 0; i < 25; i++) {
    const fixed = puzzle.fixtures[i];
    const kind = fixed ?? layout[i];
    const bad = state.violations.includes(i);
    const tile = board.children[i];
    tile.className = `tile v${(i * 13 + Math.floor(i / 5)) % 4} ${fixed ? 'fixture' : kind ? 'occupied' : 'empty'}${bad ? ' bad' : ''}`;
    tile.dataset.kind = kind ?? '';
    tile.tabIndex = i === activeIndex ? 0 : -1;
    const label = fixed ? fixtures[fixed][0] + ' (fixed)' : kind ? rooms[kind].name : 'Empty tile';
    tile.setAttribute('aria-label', `${position(i)}, ${label}${bad ? ', rule unmet' : ''}`);
    if (kind) {
      tile.removeAttribute('title');
      tile.setAttribute('aria-description', ruleFor(kind) + (fixed ? '' : ' Activate to remove.'));
    } else {
      tile.removeAttribute('aria-description');
      tile.title = state.placed < 6 ? `Place ${rooms[selected].name.toLowerCase()} at ${position(i)}` : 'All six rooms placed';
    }
    tile.innerHTML = kind ? sprite(kind) : state.placed < 6 ? sprite(selected) : '';
  }
  for (const button of $('inventory').children) {
    const type = button.dataset.room;
    const left = 2 - state.counts[type];
    button.setAttribute('aria-disabled', String(left === 0));
    button.setAttribute('aria-description', ruleFor(type));
    button.setAttribute('aria-pressed', String(type === selected && left > 0));
    button.setAttribute('aria-label', `${rooms[type].name}, ${left} remaining`);
    button.querySelector('.amount').textContent = '×' + left;
  }
  for (const rule of $('rules').children) {
    const type = rule.dataset.rule;
    const done = state.fulfilled[type];
    rule.classList.toggle('done', done);
    rule.querySelector('strong').textContent = rooms[type].title + ' · ' + state.validCounts[type] + '/2';
    rule.querySelector('p').textContent = ruleFor(type);
    rule.querySelector('.rule-state').innerHTML = done ? icon('check') : '';
    rule.setAttribute('aria-label', `${rooms[type].title}. ${ruleFor(type)} ${state.validCounts[type]} of 2 comply.`);
  }
  $('permit').innerHTML = '<i></i>' + (state.complete ? 'Approved' : 'Draft');
  $('permit').classList.toggle('approved', state.complete);
  $('rule-count').textContent = Object.values(state.fulfilled).filter(Boolean).length + ' / 3';
  $('rule-count').setAttribute('aria-label', $('rule-count').textContent + ' zoning rules met');
  $('placed').textContent = state.placed + ' / 6 rooms placed';
  Array.from($('segments').children).forEach((bar, i) => bar.classList.toggle('full', i < state.placed));
  $('undo').disabled = history.length === 0;
  $('reset').disabled = state.placed === 0;
  const challenge = puzzle.seed !== undefined;
  $('daily-label').textContent = challenge ? 'Hard challenge' : shared ? 'Shared puzzle' : 'Daily puzzle';
  $('puzzle-number').textContent = challenge ? challengeCode() : 'No. ' + String(puzzle.id).padStart(3, '0');
  $('puzzle-date').textContent = challenge ? 'Exactly one solution' : new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(puzzle.date + 'T12:00:00Z'));
  $('footer-icon').setAttribute('href', challenge ? '#i-die' : '#i-calendar');
  $('next-puzzle').hidden = challenge;
  $('return-daily').hidden = !challenge;
  const dailyLink = document.querySelector('.nav-current');
  if (shared) dailyLink.removeAttribute('aria-current');
  else dailyLink.setAttribute('aria-current', 'page');
  for (const button of document.querySelectorAll('.legend button')) {
    button.setAttribute('aria-description', ruleFor(button.dataset.kind));
  }
  updateHint();
}

const items = '.room, .tile, .legend button';
for (const button of document.querySelectorAll('.legend button')) {
  button.addEventListener('click', () => notify(ruleFor(button.dataset.kind)));
}
document.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || hint.contains(event.target)) return;
  const next = event.target.closest(items);
  if (next === hoveredItem) return;
  hoveredItem = next;
  updateHint();
});
document.addEventListener('pointerout', event => {
  if (!event.relatedTarget) { hoveredItem = null; updateHint(); }
});
document.addEventListener('focusin', event => {
  const keyboardFocus = event.target.matches(':focus-visible');
  focusedItem = keyboardFocus ? event.target.closest(items) : null;
  if (keyboardFocus) hoveredItem = null;
  updateHint();
});
document.addEventListener('focusout', () => { focusedItem = null; updateHint(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { hoveredItem = null; focusedItem = null; updateHint(); }
});
window.addEventListener('resize', updateHint);
window.addEventListener('scroll', updateHint, { passive: true });

function notify(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.add('show');
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3100);
}
function save() {
  const token = encodeLayout(puzzle, layout);
  if (shared) {
    window.history.replaceState(null, '', '#' + token);
  } else {
    try { localStorage.setItem(key(puzzle.date), token); } catch { /* Session can still be played. */ }
  }
}
function change(next, message) {
  history.push(layout);
  layout = next;
  save();
  render();
  if (evaluateLayout(puzzle, layout).complete) {
    showDialog('Permit approved!', '<p>All six rooms pass inspection. Your dungeon is cleared for occupancy.</p><button id="share-win" class="primary">' + icon('share') + 'Share your layout</button><button id="new-win" class="new-puzzle">' + icon('die') + 'New puzzle</button>');
    $('share-win').addEventListener('click', shareDialog);
    $('new-win').addEventListener('click', newPuzzle);
  } else if (message) notify(message);
}
function activate(i) {
  const fixed = puzzle.fixtures[i];
  if (fixed) return notify(ruleFor(fixed));
  const next = [...layout];
  if (next[i]) {
    selected = next[i];
    next[i] = null;
    change(next, 'Room returned to inventory.');
  } else if (evaluateLayout(puzzle, layout).counts[selected] < 2) {
    next[i] = selected;
    change(next);
    if (evaluateLayout(puzzle, layout).violations.includes(i)) notify(ruleFor(next[i]));
  } else notify('Click a placed room to return it to inventory.');
}
board.addEventListener('click', event => {
  const tile = event.target.closest('.tile');
  if (!tile) return;
  board.children[activeIndex].tabIndex = -1;
  activeIndex = Number(tile.dataset.index);
  tile.tabIndex = 0;
  activate(activeIndex);
});
board.addEventListener('keydown', event => {
  const from = Number(event.target.dataset.index);
  if (!Number.isInteger(from)) return;
  const moves = { ArrowLeft: Math.max(from - from % 5, from - 1), ArrowRight: Math.min(from + 4 - from % 5, from + 1), ArrowUp: Math.max(from % 5, from - 5), ArrowDown: Math.min(20 + from % 5, from + 5), Home: 0, End: 24 };
  if (!(event.key in moves)) return;
  event.preventDefault();
  board.children[activeIndex].tabIndex = -1;
  activeIndex = moves[event.key];
  board.children[activeIndex].tabIndex = 0;
  board.children[activeIndex].focus();
});
$('inventory').addEventListener('click', event => {
  const button = event.target.closest('button[data-room]');
  if (!button) return;
  if (event.pointerType === 'touch') notify(ruleFor(button.dataset.room));
  if (button.getAttribute('aria-disabled') === 'false') { selected = button.dataset.room; render(); }
});
$('undo').addEventListener('click', () => {
  if (!history.length) return;
  layout = history.pop();
  save(); render(); notify('Last change undone.');
});
$('reset').addEventListener('click', () => {
  selected = 'slime';
  change(emptyLayout(), 'Board cleared. Undo restores your rooms.');
});
$('new-puzzle').addEventListener('click', newPuzzle);

function showDialog(title, html) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  if (!modal.open) modal.showModal();
  updateHint();
}
$('help').addEventListener('click', () => {
  showDialog('How to play', `<p>Earn a dungeon permit by placing all six rooms and meeting every zoning rule.</p>
    <ol><li>Choose a room from your inventory, then choose an empty tile. Click a placed room to take it back.</li>
    <li>Neighbors share an edge. Count distance horizontally and vertically, including through fixed features.</li>
    <li>Check the zoning rules as you build. A marked tile needs attention. Both rooms of a type must comply to earn its check.</li></ol>
    <p>Everyone gets the same daily site at midnight UTC. Choose <strong>New puzzle</strong> for a harder board with one solution. Return to the daily puzzle to resume your draft.</p>
    <button id="got-it" class="primary">Back to planning</button>
    <maker-credit project="Dungeon Zoning Board" reason="What if a dungeon needed a building permit? I wanted to turn the fine print into a daily logic puzzle, right down to how far a treasure room has to be from the exit.">
      <a href="https://mvaneijgen.nl/">About the maker</a>
    </maker-credit>`);
  $('got-it').addEventListener('click', () => modal.close());
});
function shareDialog() {
  const url = new URL(location.href);
  url.hash = encodeLayout(puzzle, layout);
  const preview = layout.map((room, i) => {
    const kind = room ?? puzzle.fixtures[i];
    return '<span>' + (kind ? sprite(kind) : '') + '</span>';
  }).join('');
  const symbols = { slime: '🟣', treasury: '💰', guard: '🛡️', exit: '🚪', drain: '💧', pillar: '🪨' };
  const cells = layout.map((room, i) => symbols[room ?? puzzle.fixtures[i]] ?? '⬛');
  const rows = Array.from({ length: 5 }, (_, i) => cells.slice(i * 5, i * 5 + 5).join(''));
  const challenge = puzzle.seed !== undefined;
  const name = challenge ? 'challenge ' + challengeCode() : 'puzzle #' + puzzle.id;
  const gridText = [challenge ? 'Dungeon Zoning Board · ' + name : `Dungeon Zoning Board #${puzzle.id} · ${puzzle.date}`, ...rows, '🟣 Slime  💰 Treasury  🛡️ Guard', '🚪 Exit  💧 Drain  🪨 Pillar'].join('\n');
  showDialog('Share layout', `<p>Copy your grid as text, or share a link that opens ${name} with your rooms in place.</p><div class="share-mini" aria-hidden="true">${preview}</div><input class="share-input" id="share-url" readonly aria-label="Shareable layout link"><div class="share-actions"><button class="primary" id="copy-grid">${icon('grid')}Copy grid</button><button class="primary" id="copy-link">${icon('copy')}Copy link</button></div><textarea id="grid-text" class="share-input" aria-label="Layout as text" rows="8" readonly hidden></textarea>`);
  $('share-url').value = url.href;
  $('share-url').addEventListener('click', event => event.target.select());
  $('grid-text').value = gridText;
  async function copyText(button, field, label) {
    let copied = false;
    try { await navigator.clipboard.writeText(field.value); copied = true; } catch {
      field.hidden = false;
      field.focus(); field.select();
      try { copied = document.execCommand('copy'); } catch { /* Keep text selected. */ }
    }
    if (copied) {
      button.innerHTML = icon('check') + label + ' copied';
      if (field.id === 'grid-text') field.hidden = true;
    } else button.textContent = 'Copy selected text';
  }
  $('copy-link').addEventListener('click', event => copyText(event.currentTarget, $('share-url'), 'Link'));
  $('copy-grid').addEventListener('click', event => copyText(event.currentTarget, $('grid-text'), 'Grid'));
}
$('share').addEventListener('click', shareDialog);
$('close').addEventListener('click', () => modal.close());
modal.addEventListener('click', event => {
  if (event.target !== modal) return;
  const bounds = modal.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) modal.close();
});
function tick() {
  const now = new Date();
  const date = todayUTC(now);
  if (date !== previousDate && !shared) {
    puzzle = getPuzzle(date); layout = readSaved(date) ?? emptyLayout(); selected = 'slime'; history = [];
    if (modal.open) modal.close();
    render();
    notify('A new daily site is ready.');
  }
  previousDate = date;
  const left = 86399 - (now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds());
  $('countdown').textContent = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map(n => String(n).padStart(2, '0')).join(':');
}
window.addEventListener('hashchange', () => {
  shared = decodeLayout(location.hash.slice(1));
  puzzle = shared?.puzzle ?? getPuzzle();
  layout = shared?.layout ?? readSaved(puzzle.date) ?? emptyLayout();
  selected = 'slime'; history = []; activeIndex = 0;
  hoveredItem = null; focusedItem = null;
  clearTimeout(toastTimer); $('toast').classList.remove('show');
  if (modal.open) modal.close();
  render();
});
render();
tick();
setInterval(tick, 1000);
