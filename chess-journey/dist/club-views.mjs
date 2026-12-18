const categories = ['Forks', 'Checkmates', 'Captures', 'Chaos'];
const difficulties = ['Easy', 'Tricky'];
const focusOptions = [
  ['all', 'A little of everything'],
  ['safety', 'Keep my pieces safe'],
  ['tactics', 'Find surprise attacks']
];

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function number(value) {
  return Math.max(0, Math.floor(Number(value) || 0)).toLocaleString();
}

function filterGroup(action, label, options, choice, allLabel) {
  return `<div class="cv-filter-group" role="group" aria-label="${label}">${['all', ...options].map(option =>
    `<button type="button" data-action="${action}" data-value="${option}" aria-pressed="${option === choice}">${option === 'all' ? allLabel : option}</button>`
  ).join('')}</div>`;
}

export function miniature(fen) {
  const pieces = [];
  for (const [rank, row] of fen.split(' ')[0].split('/').entries()) {
    let file = 0;
    for (const piece of row) {
      if (/[1-8]/.test(piece)) {
        file += Number(piece);
      } else {
        const side = piece === piece.toUpperCase() ? 'w' : 'b';
        pieces.push(`<img src="./pieces/${side}${piece.toUpperCase()}.svg" loading="lazy" decoding="async" alt="" style="left:${file * 12.5}%;top:${rank * 12.5}%">`);
        file++;
      }
    }
  }
  return `<span class="cv-board" aria-hidden="true">${pieces.join('')}</span>`;
}

function puzzleCard(puzzle, completed, action = 'puzzle') {
  return `<button class="cv-puzzle" type="button" data-action="${action}" data-value="${escape(puzzle.id)}">
    ${miniature(puzzle.fen)}
    <span class="cv-puzzle-copy">
      <span class="cv-puzzle-category">${escape(puzzle.category)}</span>
      <strong>${escape(puzzle.title)}</strong>
      <span class="cv-puzzle-goal">${escape(puzzle.goal)}</span>
      <span class="cv-puzzle-meta">${escape(puzzle.difficulty)} · ${puzzle.steps.length} ${puzzle.steps.length === 1 ? 'move' : 'moves'}${puzzle.rating ? ' · ' + escape(puzzle.rating) : ''}${completed ? ' <span class="cv-solved">✓ Solved</span>' : ''}</span>
    </span>
  </button>`;
}

const packArt = { 'free-piece-or-bait': 'chaos', 'fork-factory': 'tactics', 'too-many-knights': 'journey' };

export function matchesLibrary(puzzle, category, difficulty, source) {
  return (category === 'all' || puzzle.category === category)
    && (difficulty === 'all' || puzzle.difficulty === difficulty)
    && (source === 'all' || (source === 'Lichess' ? puzzle.source === 'Lichess' : puzzle.source !== 'Lichess'));
}

export function renderLibrary({ puzzles, profile, category, difficulty, source, packs, libraryPage }) {
  const visible = puzzles.filter(p => matchesLibrary(p, category, difficulty, source));
  const solved = new Set(profile.solved);
  const pages = Math.ceil(visible.length / 12);
  const current = Math.max(0, Math.min(libraryPage, pages - 1));
  const slice = visible.slice(current * 12, (current + 1) * 12);
  return `<div class="cv-library">
    <section aria-label="Lesson packs"><div class="section-head"><h2>Lesson packs</h2></div>
    <div class="explore-grid pack-grid">${packs.map(pack => {
      const art = packArt[pack.id];
      const done = pack.lessonIds.filter(id => solved.has(id)).length;
      return `<button class="explore-card ${art}" data-action="pack" data-value="${escape(pack.id)}">
        <img src="./art/${art}.webp" alt=""><span class="eyebrow">${pack.lessonIds.length} lessons</span>
        <strong>${escape(pack.title)}</strong><small>${done} completed</small></button>`;
    }).join('')}</div></section>
    <div class="section-head browse-title"><h2>Browse all positions</h2></div>
    <div class="cv-filters">
      ${filterGroup('category', 'Puzzle theme', categories, category, 'All themes')}
      ${filterGroup('difficulty', 'Puzzle difficulty', difficulties, difficulty, 'All levels')}
      ${filterGroup('source', 'Puzzle source', ['Rowan', 'Lichess'], source, 'All sources')}
    </div>
    <p class="cv-results" role="status"><span>${visible.length} positions</span><span>${visible.filter(p => solved.has(p.id)).length} solved</span></p>
    <div class="cv-puzzles">${slice.map(p => puzzleCard(p, solved.has(p.id))).join('')}</div>
    ${pages > 1 ? `<div class="lesson-pager"><button class="btn" data-action="library-page" data-value="${current-1}" ${!current?'disabled':''}>Previous</button><span>Page ${current+1} of ${pages}</span><button class="btn" data-action="library-page" data-value="${current+1}" ${current+1>=pages?'disabled':''}>Next</button></div>` : ''}
    ${!visible.length ? '<p class="cv-empty">Try another theme, difficulty, or source.</p>' : ''}
    <p class="source-credit">Real-game positions come from the <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noopener">Lichess open puzzle database (CC0)</a>.</p>
  </div>`;
}

export function renderPack(pack, puzzles, profile) {
  const lessons = pack.lessonIds.map(id => puzzles.find(p => p.id === id)).filter(Boolean);
  const solved = new Set(profile.solved);
  const next = lessons.find(p => !solved.has(p.id)) || lessons[0];
  return `<div class="cv-library"><div class="pack-start">
    <p>${lessons.filter(p => solved.has(p.id)).length} of ${lessons.length} lessons completed</p>
    <button class="btn primary" data-action="pack-lesson" data-value="${escape(next.id)}">${solved.has(next.id)?'Replay pack':'Continue pack'}</button>
    </div><div class="cv-puzzles">${lessons.map(p => puzzleCard(p, solved.has(p.id), 'pack-lesson')).join('')}</div></div>`;
}

function dailyLabel(step, index) {
  return [step.rematch ? 'Your rematch' : 'Warm-up', 'Related drill', 'Wild board'][index];
}

export function renderDaily(session, lessons) {
  const completed = session.steps.filter(s => s.done).length;
  const next = session.steps.findIndex(s => !s.done);
  const art = ['journey','tactics','chaos'];
  const date = new Date(session.day+'T12:00:00').toLocaleDateString('en', {weekday:'short',month:'short',day:'numeric'});
  const call = completed === 3 ? 'Session complete' : completed || session.steps.some(s => s.moves.length) ? 'Continue your session' : 'Start your session';
  return `<section class="practice-summary"><div><p class="cv-kicker">${escape(date)} · About 5 minutes</p>
    <h2>${completed===3?'Practice complete':session.steps[0].rematch?'Which move would you play differently?':'Warm up with Rowan'}</h2>
    <p>${completed===3?'Your progress is saved. Revisit a position below or take what you learned into a game.':
      session.steps[0].rematch?'Start with a moment from your own game, practice the same skill, then try it on a wild board.':'Start with a coached warm-up. When Rowan spots a mistake in your games, a personal rematch can take this spot.'}</p>
    ${next>=0?`<button class="btn primary" data-action="daily-step" data-value="${next}">${call}</button>`:'<button class="btn primary" data-action="nav" data-value="training">Play a coached game</button>'}</div>
    <div class="practice-count"><strong>${completed} / 3</strong><span>positions complete</span></div></section>
    <div class="daily-cards">${session.steps.map((step,i) => {
      const lesson = lessons[i];
      return `<article class="daily-card"><div class="daily-art" style="background-image:url('./art/${art[i]}.webp')"></div>
        <div class="daily-copy"><p class="cv-kicker">${i+1} · ${dailyLabel(step,i)}</p><h2>${escape(lesson.title)}</h2>
        <p>${escape(step.done && !step.rematch ? lesson.steps.at(-1).feedback : lesson.goal)}</p><button class="btn" data-action="daily-step" data-value="${i}" ${next>=0 && i>next?'disabled':''}>${step.done?'Review position':i===next?(step.moves.length?'Resume position':'Play position'):'Up next'}</button></div></article>`;
    }).join('')}</div>`;
}

export function rematchCards(profile) {
  const records = profile.rematches || [];
  if (!records.length) return '<section class="cv-panel rematch-section"><h2>Your rematches</h2><p class="cv-empty">When Rowan spots a missed chance in a coached game, you can replay that exact position here.</p></section>';
  function card(record) {
    const mastered = profile.rematchWins?.includes(record.id);
    return `<button class="cv-puzzle" data-action="rematch" data-value="${escape(record.id)}">${miniature(record.fen)}
      <span class="cv-puzzle-copy"><span class="cv-puzzle-category">${escape(record.category)} · ${escape(record.day)}</span>
      <strong>Rethink ${escape(record.san)}</strong><span class="cv-puzzle-goal">${mastered ? 'Rematch completed. Play it again.' : 'Try another idea from your game.'}</span></span></button>`;
  }
  return `<section class="cv-panel rematch-section"><h2>Your rematches</h2>
    <div class="cv-puzzles">${records.slice(0,3).map(card).join('')}</div>
    ${records.length>3 ? `<details class="older-rematches"><summary>Earlier rematches (${records.length-3})</summary><div class="cv-puzzles">${records.slice(3).map(card).join('')}</div></details>` : ''}</section>`;
}

function recommendedCategory(focus, solved, puzzles) {
  const pool = focus === 'safety' ? ['Captures', 'Checkmates']
    : focus === 'tactics' ? ['Forks', 'Chaos'] : categories;
  const completion = category => {
    const entries = puzzles.filter(puzzle => puzzle.category === category);
    return entries.length ? entries.filter(puzzle => solved.has(puzzle.id)).length / entries.length : Infinity;
  };
  return [...pool].sort((left, right) => completion(left) - completion(right))[0];
}

const practices = {
  Forks: ['Find a double attack', 'Look for one square where a piece attacks two targets. Start with checks, then look for the second target.'],
  Captures: ['Read the next capture', 'Before taking a piece, trace the reply. Who can take back, and what would still be guarding the square?'],
  Checkmates: ['Close the last exit', 'Pick a check, then count the king’s escapes. Look for the piece that quietly covers the last square.'],
  Chaos: ['Find order in the chaos', 'An extra knight or rook changes which squares are safe. Trace each attacker before choosing your move.']
};

function moveNotes(recent) {
  if (!recent.length) {
    return `<div class="cv-empty"><p>Play a coaching game to save your first move review here.</p><button type="button" class="cv-text-action" data-action="nav" data-value="training">Play with coach</button></div>`;
  }
  return `<ol class="cv-notes">${recent.slice(0, 6).map(note => {
    const review = ['mistake', 'inaccuracy'].includes(note.grade);
    return `<li><span class="cv-notation">${escape(note.san)}</span>
      <div><strong class="${review ? 'cv-review' : ''}">${escape(note.title)}</strong>
      <p>${escape(note.text)}</p>${note.alternative ? `<small>Try <b>${escape(note.alternative)}</b></small>` : ''}</div></li>`;
  }).join('')}</ol>`;
}

export function renderJourney({ puzzles, profile }) {
  const solved = new Set(profile.solved);
  const focus = focusOptions.some(([key]) => key === profile.focus) ? profile.focus : 'all';
  const motif = recommendedCategory(focus, solved, puzzles);
  const [title, advice] = practices[motif];
  const solvedCount = puzzles.filter(puzzle => solved.has(puzzle.id)).length;
  const stats = [[profile.moves, 'Moves reviewed'], [solvedCount, 'Puzzles solved'], [profile.games, 'Games finished'], [profile.wins, 'Wins']];

  return `<div class="cv-journey">
    <div class="cv-journey-top">
      <section class="cv-recommendation">
        <div><p class="cv-kicker">Suggested practice</p><h2>${title}</h2><p>${advice}</p>
        <button type="button" class="cv-primary" data-action="practice-motif" data-value="${motif}">Practice ${motif.toLowerCase()}</button></div>
      </section>
      <section class="cv-focus cv-panel"><h2>My coaching focus</h2>
        <div role="group" aria-label="Coaching focus">${focusOptions.map(([key, label]) =>
          `<button type="button" data-action="focus" data-value="${key}" aria-pressed="${focus === key}"><i aria-hidden="true"></i>${label}</button>`
        ).join('')}</div>
      </section>
    </div>
    <dl class="cv-stats">${stats.map(([value, label]) => `<div><dt>${label}</dt><dd>${number(value)}</dd></div>`).join('')}</dl>
    ${rematchCards(profile)}
    <div class="cv-journey-bottom">
      <section class="cv-panel cv-recent"><h2>Recent move reviews</h2>${moveNotes(profile.recent || [])}</section>
      <section class="cv-panel"><h2>Puzzle progress</h2><div class="cv-motifs">${categories.map(category => {
        const entries = puzzles.filter(puzzle => puzzle.category === category);
        const done = entries.filter(puzzle => solved.has(puzzle.id)).length;
        return `<button type="button" data-action="practice-motif" data-value="${category}" aria-label="Practice ${category.toLowerCase()}, ${done} of ${entries.length} solved">
          <span>${category}<small>${number(done)} / ${number(entries.length)}</small></span>
          <span class="cv-meter" aria-hidden="true"><i style="width:${entries.length ? done / entries.length * 100 : 0}%"></i></span>
        </button>`;
      }).join('')}</div></section>
    </div>
  </div>`;
}
