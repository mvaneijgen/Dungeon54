import { Chess, START_FEN, analyzeMove, chooseReply, gameStatus } from './rules.mjs'
import { chaosStarts } from './puzzles.mjs'
import { lessons, packs } from './curriculum.mjs'
import { lichessPuzzles } from './lichess-puzzles.mjs'
import { decisionIndex, judgeLesson, learnerColor, uci } from './lesson-run.mjs'
import { dailyLesson, ensureDaily, recordDaily, recordRematch, recoverRoundMistakes, rematchLesson, rememberMistake, rememberReply, journeyPractice, followupLesson, spaceRematches } from './practice.mjs'
import { matchesLibrary, renderDaily, renderLibrary, renderJourney as renderProgress, renderPack } from './club-views.mjs'
import { journeyStarts, journeyPosition, startJourney, playJourney, reviewJourney, compareJourney, advanceJourney, beginJourneyReview, reviewMoments } from './journey-session.mjs'
import { renderJourneyHome, renderJourneyPanel, renderJourneyDetails } from './journey-view.mjs'
import { explainReply } from './journey-reply.mjs'
import { courses, courseById, lessonChances } from './lesson-courses.mjs'
import { startLesson, lessonPosition, playLesson, nextLessonExample, beginLessonReview, resumeLessonGame, finishLesson, lessonReview, lessonExampleReview } from './lesson-session.mjs'
import { renderLessonCatalog, renderLessonBoard } from './lesson-views.mjs'
import { pathLessons, startCoached, coachedPosition, attemptCoached, reconsiderCoached, confirmCoached, hintCoached, reviewCoached, tryCoachedHighlight, continueCoached, finishCoached } from './coached-path.mjs'
import { renderCoachedHome, renderCoachedBoard, coachedBoardCue } from './coached-view.mjs'
import { icon } from './icons.mjs'
import { createProgressSync } from './progress-sync.mjs'
import { dungeonOrigin, moveToDungeon } from './transfer.mjs'

const puzzles = [...lessons, ...lichessPuzzles]
const app = document.querySelector('#app')
const dialog = document.querySelector('#club-dialog')
const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const opening = ['e4', 'e5', 'Nf3', 'Nc6']
const navItems = [
  ['coached','book','Lesson path'],
  ['journey','journey','Journey mode'], ['lessons','book','Lesson mode'], ['daily','leaf','Today’s practice'], ['training','board','Training room'],
  ['library','puzzle','Puzzle library'], ['chaos','dice','Chaos chess'], ['progress','book','My progress'],
]
const defaultProfile = { moves:0, mistakes:0, xp:0, games:0, wins:0, solved:[], visitedDays:[], recent:[], focus:'all', sound:true, motion:true }
const onDungeon = location.origin === dungeonOrigin
let booted = false
let syncStatus = { kind: 'loading', message: 'Loading your progress…', conflicts: [] }
let transferRunning = false
let transferStaged = false
let profile = structuredClone(defaultProfile)
let lesson = null, lessonBoard = false, lessonMessage = '', lessonFrame = 'before', lessonTheme = null
let lessonReviewCache = null
let coached = null, coachedBoard = false
const freshCoachedView = () => ({ hint:'', reviewOpen:false, showPosition:false, trying:false, comparison:null })
let pathView = freshCoachedView()
let journey = null, journeyMode = null, comparison = null, retryNote = ''
let liveJourney = null, archiveId = null, followupEntry = null, rematchReturn = 'progress'
let notebookEntries = [], notebookStatus = 'loading', notebookScope = null, notebookNotice = '', notebookWrites = 0
const sync = createProgressSync({
  url: onDungeon ? '/chess-journey/api/progress' : null,
  onState: applySnapshot,
  onStatus: updateSyncStatus,
})
const { read, save } = sync

function applySnapshot(state) {
  const coachedChanged = JSON.stringify(coached) !== JSON.stringify(state.coached ?? null)
  if (coachedChanged) coached = structuredClone(state.coached ?? null)
  const lessonChanged = JSON.stringify(lesson) !== JSON.stringify(state.lesson ?? null)
  if (lessonChanged) lesson = structuredClone(state.lesson ?? null)
  const previousDaily = JSON.stringify(profile.daily)
  const priorFollowup = followupEntry && JSON.stringify(profile.rematches?.find(item => item.id === followupEntry))
  const scopeChanged = notebookScope !== sync.scope()
  if (scopeChanged) {
    notebookScope = sync.scope()
    notebookEntries = []
    notebookStatus = 'loading'
    notebookNotice = ''
    notebookWrites = 0
  }
  const journeyChanged = JSON.stringify(liveJourney) !== JSON.stringify(state.journey ?? null)
  if (journeyChanged || scopeChanged) {
    liveJourney = structuredClone(state.journey ?? null)
    if (!archiveId) journey = liveJourney
  }
  profile = { ...structuredClone(defaultProfile), ...structuredClone(state.profile || {}) }
  for (const key of ['moves','mistakes','xp','games','wins']) if (!Number.isFinite(profile[key])) profile[key] = 0
  for (const key of ['solved','recent','visitedDays']) if (!Array.isArray(profile[key])) profile[key] = []
  if (!profile.rematches) {
    const training = recoverRoundMistakes(profile,state.training,dateKey())
    const chaos = recoverRoundMistakes(profile,state.chaos,dateKey())
    if (training || chaos) save('profile',profile)
  }
  if (!booted) return
  const dailyChanged = page === 'daily' && previousDaily !== JSON.stringify(profile.daily)
  const followupChanged = followupEntry && priorFollowup !== JSON.stringify(profile.rematches?.find(item => item.id === followupEntry))
  const rematchGone = page === 'rematch' && !profile.rematches?.some(item => item.id === puzzle?.id)
  if (!page || scopeChanged || (page === 'coached' && coachedChanged) || (page === 'lessons' && lessonChanged) || (page === 'journey' && journeyChanged && !archiveId) || dailyChanged || followupChanged || rematchGone || (round && JSON.stringify(round) !== JSON.stringify(state[page] || (page === 'training' ? initialGame() : chaosGame(chaosStarts[0]))))) {
    route()
  } else {
    render()
  }
}

function updateSyncStatus(status) {
  syncStatus = status
  if (!booted) return
  const badge = document.querySelector('.sync-pill')
  if (badge) badge.outerHTML = syncBadge()
  if (status.kind === 'saved' && sync.scope()) {
    if (!page) route()
    queueMicrotask(checkTransfer)
    if (page === 'journey' && notebookStatus === 'offline') void refreshNotebook(interaction)
  }
}

function syncBadge() {
  const labels = { saved:'Server saved', saving:'Saving…', offline:'Sync paused', conflict:'Choose board', loading:'Loading…', local:'Move to Dungeon54' }
  let kind = syncStatus.kind
  if (onDungeon && kind === 'saved' && page === 'journey') {
    if (notebookStatus === 'offline') kind = 'offline'
    else if (notebookWrites) kind = 'saving'
  }
  const warning = ['offline','conflict'].includes(kind)
  return '<button class="sync-pill'+(warning?' attention':'')+'" data-action="sync" title="'+esc(notebookNotice || syncStatus.message)+'">'+icon(onDungeon?'cloud':'journey',15)+esc(labels[kind] || 'Progress')+'</button>'
}

function beginRoute() {
  if (onDungeon && !sync.scope()) {
    app.innerHTML = '<main class="move-card"><p class="eyebrow">Knightwise Chess Club</p><h1>Open your journey</h1><p>Connect to Dungeon54 with Tailscale to load your saved board.</p><div class="sync-actions">'+btn('retry-sync','Retry connection','flip')+'</div></main>'
    return
  }
  route()
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const pieceURL = p => './pieces/' + p.color + p.type.toUpperCase() + '.svg'
const initialGame = () => ({ fen:START_FEN, moves:[...opening], seed:opening.length, notes:{}, counted:false })
const chaosGame = start => ({ fen:start.fen, chaosId:start.id, moves:[], seed:0, notes:{}, counted:false })
let page, puzzle, game, round, solvedNow = false, replying = false
let activePack = null, dailyIndex = -1, libraryPage = 0, sourceFilter = 'all'
let selected = null, legal = [], flipped = false, hintSquare = null, feedback = null
let category = 'all', difficulty = 'all', timer = null, interaction = 0, menuOpen = false
let drag = null, audio, promotion = null, focusedSquare = 'e2'
function dateKey(offset = 0) {
  const day = new Date()
  day.setDate(day.getDate() + offset)
  return [day.getFullYear(), String(day.getMonth()+1).padStart(2,'0'), String(day.getDate()).padStart(2,'0')].join('-')
}
function practice(xp) {
  const today = dateKey()
  if (!profile.visitedDays.includes(today)) profile.visitedDays.push(today)
  profile.xp += xp
  save('profile', profile)
}
function streak() {
  let offset = profile.visitedDays.includes(dateKey()) ? 0 : -1, count = 0
  const days = new Set(profile.visitedDays)
  while (days.has(dateKey(offset--))) count++
  return count
}
function announce(text) { document.querySelector('#announcement').textContent = text }
function ping(capture = false) {
  if (!profile.sound) return
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)()
    audio.resume().catch(() => {})
    const oscillator = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(capture ? 370 : 575, t)
    oscillator.frequency.exponentialRampToValueAtTime(130, t + .055)
    gain.gain.setValueAtTime(.13, t)
    gain.gain.exponentialRampToValueAtTime(.001, t + .075)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start(t); oscillator.stop(t + .08)
  } catch {}
}
function loadRound(view) {
  const fresh = view === 'training' ? initialGame : () => chaosGame(chaosStarts[0])
  round = read(view, null) || fresh()
  try {
    game = new Chess(round.fen)
    for (const move of round.moves) game.move(move)
    round.notes ??= {}
    if (!Number.isInteger(round.seed) || round.seed > round.moves.length || round.seed < 0) throw Error()
  } catch {
    round = fresh(); game = new Chess(round.fen)
    round.moves.forEach(move => game.move(move))
  }
  const key = Object.keys(round.notes).at(-1)
  feedback = key ? round.notes[key] : null
}
function route() {
  const [target, id, item, originId] = location.hash.slice(1).split('/')
  clearTimeout(timer)
  interaction++
  clearDrag()
  clearSelection()
  timer = null
  menuOpen = false
  feedback = null
  promotion = null
  puzzle = null
  round = null
  game = null
  journeyMode = null
  coachedBoard = false
  pathView = freshCoachedView()
  lessonBoard = false
  lessonFrame = 'before'
  lessonMessage = ''
  lessonTheme = null
  archiveId = null
  followupEntry = null
  rematchReturn = 'progress'
  journey = liveJourney
  comparison = null
  retryNote = ''
  activePack = null
  dailyIndex = -1
  solvedNow = false
  replying = false
  flipped = false
  focusedSquare = 'e2'
  if (dialog.open) dialog.close()
  page = navItems.some(([key]) => key === target) || ['puzzle','pack','rematch'].includes(target) ? target : 'coached'
  if (page === 'coached' && id === 'session' && coached) {
    coachedBoard = true
    game = coachedPosition(coached)
  } else if (page === 'lessons' && id === 'session' && lesson) {
    lessonBoard = true
    if (profile.completedLessons?.includes(lesson.reviewCourseId)) lessonTheme = lesson.reviewCourseId
    loadLessonBoard()
  } else if (page === 'journey' && id === 'notebook' && item) {
    archiveId = item
    void openNotebookEntry(item,interaction)
  } else if (page === 'journey' && id === 'followup') {
    const entry = profile.rematches?.find(record => record.id === item)
    if (entry && profile.rematchWins?.includes(entry.id) && entry.laterSessions?.length >= 2) {
      const related = followupLesson(entry,puzzles)
      if (related) {
        followupEntry = entry.id
        puzzle = {...related.lesson, title:related.theme, followup:true}
      }
    }
  } else if (page === 'journey' && id === 'session' && journey && journey.phase !== 'complete') {
    loadJourneyBoard()
  } else if (page === 'daily') {
    const saved = profile.daily
    const session = ensureDaily(profile,dateKey(),puzzles)
    if (session !== saved) save('profile',profile)
    if (/^[1-3]$/.test(id || '')) {
      const first = session.steps.findIndex(step => !step.done)
      dailyIndex = first < 0 ? Number(id)-1 : Math.min(first,Number(id)-1)
      puzzle = dailyLesson(session.steps[dailyIndex],puzzles)
    }
  } else if (page === 'pack') {
    activePack = packs.find(pack => pack.id === id)
    if (!activePack) page = 'library'
    else if (item && activePack.lessonIds.includes(item)) puzzle = puzzles.find(p => p.id === item)
  } else if (page === 'puzzle') {
    puzzle = puzzles.find(p => p.id === id)
    if (!puzzle) page = 'library'
  } else if (page === 'rematch') {
    if (item === 'journey') rematchReturn = 'journey'
    if (item === 'session') rematchReturn = 'journey/session'
    if (item === 'notebook' && /^[a-f0-9-]{36}$/i.test(originId || '')) rematchReturn = 'journey/notebook/'+originId
    puzzle = rematchLesson(profile.rematches?.find(r => r.id === id))
    if (!puzzle) page = 'progress'
  }
  if (puzzle) {
    game = new Chess(puzzle.fen)
    flipped = learnerColor(puzzle) === 'b'
    focusedSquare = flipped ? 'e7' : 'e2'
    if (dailyIndex >= 0 || followupEntry) {
      const entry = followupEntry && profile.rematches.find(item => item.id === followupEntry)
      const step = entry ? {moves:entry.followupMoves || [], done:!!entry.followupDone} : profile.daily.steps[dailyIndex]
      try {
        for (const code of step.moves) game.move(code)
        solvedNow = step.done
      } catch {
        game = new Chess(puzzle.fen)
        feedback = {title:'Play this position again',text:puzzle.goal}
      }
    }
  } else if (page === 'training' || page === 'chaos') loadRound(page)
  render()
  if (page === 'journey' && !journeyMode && !puzzle && !archiveId) void refreshNotebook(interaction)
  if (round && game.turn() === 'b' && !game.isGameOver()) scheduleReply()
}
async function refreshNotebook(stamp) {
  try {
    const entries = await sync.notebookList()
    if (stamp !== interaction) return
    notebookEntries = entries
    notebookStatus = sync.notebookOffline() ? 'offline' : 'ready'
  } catch {
    if (stamp !== interaction) return
    notebookStatus = 'offline'
  }
  render()
}
async function openNotebookEntry(id,stamp) {
  try {
    const entry = await sync.notebookOpen(id)
    if (stamp !== interaction) return
    if (!entry) throw Error()
    journey = entry
    notebookStatus = sync.notebookOffline() ? 'offline' : 'ready'
    if (notebookStatus === 'ready') notebookNotice = ''
    // A completed entry opens at its first highlight. In-progress reviews resume at the saved move.
    if (entry.phase === 'complete') reviewJourney(entry,reviewMoments(entry)[0])
    loadJourneyBoard()
    render()
  } catch {
    if (stamp !== interaction) return
    notebookNotice = 'This notebook game could not be opened. Reconnect to Dungeon54 and try again.'
    navigate('journey')
  }
}
function saveJourney() {
  if (archiveId) {
    queueNotebookSave(journey)
  } else {
    liveJourney = journey
    save('journey',journey)
  }
}
function queueNotebookSave(session) {
  const scope = sync.scope()
  notebookWrites++
  return sync.notebookSave(structuredClone(session)).catch(() => false).then(saved => {
    if (scope !== sync.scope()) return
    notebookWrites--
    notebookStatus = saved ? 'ready' : 'offline'
    const oldNotice = notebookNotice
    if (saved) notebookNotice = ''
    else {
      notebookNotice = sync.notebookVolatile() ? 'Keep this tab open. The notebook needs a connection to save your changes.' :
        'Notebook changes are waiting on this device for a connection.'
      announce(notebookNotice)
    }
    const badge = document.querySelector('.sync-pill')
    if (badge) badge.outerHTML = syncBadge()
    if (oldNotice !== notebookNotice && !journeyMode && page === 'journey') render()
  })
}
function navigate(view) {
  if (location.hash === '#' + view) route()
  else location.hash = view
  window.scrollTo({ top:0, behavior:'instant' })
}
window.addEventListener('hashchange', () => { if (booted) beginRoute() })
const viewName = () => page === 'rematch' ? (rematchReturn === 'progress' ? 'My progress' : 'Journey mode') : ['pack','puzzle'].includes(page) ? 'Puzzle library' : navItems.find(([key])=>key === page)?.[2] || 'Training room'
const homeOfLesson = () => followupEntry ? 'journey' : page === 'daily' ? 'daily' : activePack ? 'pack/'+activePack.id : page === 'rematch' ? rematchReturn : 'library'
const currentStep = () => puzzle.steps[decisionIndex(puzzle,historyMoves())] || puzzle.steps.at(-1)
function btn(action, label, glyph, value = '', classes = 'btn') {
  return '<button type="button" class="'+classes+'" data-action="'+action+'" data-value="'+esc(value)+'">'+(glyph ? icon(glyph,16) : '')+esc(label)+'</button>'
}
function tool(action, label, glyph, disabled = false, classes = '') {
  return '<button type="button" class="icon-btn '+classes+'" data-action="'+action+'" title="'+esc(label)+'" aria-label="'+esc(label)+'"'+(disabled?' disabled':'')+'>'+icon(glyph,17)+'</button>'
}
function navItem([key, glyph, label]) {
  const active = viewName() === label
  return '<button class="nav-item'+(active ? ' active' : '')+'" data-action="nav" data-value="'+key+'" title="'+label+'"'+(active?' aria-current="page"':'')+'>'+icon(glyph,19)+'<span>'+label+'</span></button>'
}
function sidebar() {
  const level = Math.floor(profile.xp / 100) + 1, xp = profile.xp % 100
  return '<aside class="sidebar" aria-label="Club navigation"><button class="brand" data-action="nav" data-value="coached" aria-label="Knightwise Chess Club home"><span class="brand-mark"><img src="./pieces/bN.svg" alt=""></span><span class="brand-copy"><span class="wordmark">Knightwise</span><span class="brand-sub">CHESS CLUB</span></span></button>'+
    '<nav class="navigation"><p class="nav-label">Play &amp; learn</p>'+navItems.slice(0,-1).map(navItem).join('')+'<p class="nav-label personal">Personal</p>'+navItem(navItems.at(-1))+'</nav>'+
    '<div class="sidebar-bottom"><button class="level-card" data-action="nav" data-value="progress" title="View your progress"><span class="level-row">'+icon('crown',17)+'Club level '+level+'</span><span class="xp-track" style="display:block"><span style="width:'+xp+'%"></span></span><small>'+xp+' / 100 XP</small></button><button class="nav-item" data-action="settings" title="Preferences">'+icon('settings',18)+'<span>Preferences</span></button></div></aside><button class="mobile-shade" aria-label="Close navigation" data-action="menu"></button>'
}
function topbar() {
  const days = streak()
  return '<header class="topbar"><div class="crumbs">'+tool('menu','Open navigation','menu',false,'mobile-menu')+'<span class="mobile-brand">Knightwise</span><span class="crumb-icon">'+icon('board',14)+'</span><span class="crumb-home">Clubhouse</span>'+icon('chevron',11)+'<span class="here">'+viewName()+'</span></div><div class="top-tools">'+syncBadge()+(days?'<span class="streak">'+icon('flame',15)+days+' day streak</span>':'')+tool('sound',profile.sound?'Mute move sounds':'Enable move sounds',profile.sound?'volume':'mute',false,'sound')+'<button class="profile-chip" data-action="nav" data-value="progress" aria-label="Open my progress">'+icon('user',16)+'</button></div></header>'
}
function hero() {
  if (page === 'coached') return coachedBoard
    ? '<header class="play-title"><h1>'+esc(currentPathLesson().title)+'</h1>'+btn('nav','Lesson path','book','coached')+'</header>'
    : ''
  const chaos = chaosStarts.find(s=>s.id===round?.chaosId) || chaosStarts[0]
  const content = puzzle ? [
    puzzle.followup ? 'Pattern rematch' : page==='daily' ? 'Today’s practice · '+(dailyIndex+1)+' of 3' : activePack?.title || (puzzle.rematch?'Personal rematch':puzzle.category+' · '+puzzle.difficulty),
    puzzle.title, solvedNow ? 'Position complete. Explore the moves in the history below.' : replying ? 'Watch the reply, then look for your follow-up.' : currentStep().goal
  ] : {
    lessons:['Play with Rowan',lessonBoard ? courseById(lesson.courseId).title : 'Lesson mode','Work through two setups, then play a game and see where the idea comes back.'],
    daily:['Daily session','Today’s practice',(profile.daily?.steps[0].rematch ? 'A personal rematch' : 'A warm-up')+', a related drill, and a wild board.'],
    pack:['Lesson pack',activePack?.title,activePack?.description],
    training:['Coached play','Training room','A friendly game with a little guidance on every move.'],
    chaos:['Mixed-army play','Chaos chess',chaos.title+' · '+chaos.description],
    library:['Tactics practice','Puzzle library','Find a fork, steal a queen, or spot the last escape square.'],
    journey:journeyMode ? [
      journeyMode === 'play' ? 'Journey · Play' : 'Journey · Review',
      journeyStarts.find(chapter => chapter.id === journey.startId)?.title || 'Journey mode',
      journeyMode === 'play' ? 'You have White. Try an idea and see how Rowan answers.' :
        'Return to your choices and explore what a different move changes.'
    ] : ['Play & review','Journey mode','Play a short game with Rowan. Then rewind the board and talk through your moves.'],
    progress:['Personal progress','My progress','Revisit your moves and choose what to practice next.'],
  }[page]
  let action = ''
  if (round) action = btn('new', page === 'chaos' ? 'New matchup' : 'New game',page==='chaos'?'dice':'plus','','btn primary')
  if (puzzle) action = btn('nav',puzzle.followup || (page==='rematch' && rematchReturn!=='progress')?'Back to Journey':page==='daily'?'Session':activePack?'Pack':page==='rematch'?'My progress':'Library','book',homeOfLesson())
  if (activePack && !puzzle) action = btn('nav','All lessons','puzzle','library')
  if (journeyMode) action = btn('nav','Journey home','journey','journey')
  if (lessonBoard) action = btn('nav','Lessons','book','lessons')
  if (puzzle || round || journeyMode || lessonBoard) return '<header class="play-title"><h1>'+esc(content[1])+'</h1>'+action+'</header>'
  return '<div class="hero"><div><div class="eyeline eyebrow">'+esc(content[0])+'</div><h1>'+esc(content[1])+'</h1><p>'+esc(content[2])+'</p></div><div class="hero-actions">'+action+'</div></div>'
}
function render() {
  const restoreSquare = document.activeElement?.dataset?.sq
  const oldDrawer = app.querySelector('.play-drawer')
  const keepDrawer = oldDrawer?.open && oldDrawer.dataset.route === location.hash
  const drawerScroll = oldDrawer?.querySelector('.play-drawer-scroll')?.scrollTop || 0
  const drawerFocus = oldDrawer?.contains(document.activeElement) ? document.activeElement.dataset : null
  const hasBoard = !!(journeyMode || puzzle || round || lessonBoard || coachedBoard)
  document.body.classList.toggle('board-page',hasBoard)
  document.body.classList.toggle('menu-open',menuOpen)
  document.title = (puzzle ? puzzle.title : viewName())+' · Knightwise Chess Club'
  let content
  if (page === 'coached') content = coachedPage()
  else if (lessonBoard) content = lessonView()
  else if (page === 'lessons') content = renderLessonCatalog(courses,lesson,profile.completedLessons || [])
  else if (journeyMode) content = journeyView()
  else if (puzzle || round) content = playView()
  else if (page === 'daily') content = renderDaily(profile.daily,profile.daily.steps.map(step => dailyLesson(step,puzzles)))
  else if (page === 'pack') content = renderPack(activePack,puzzles,profile)
  else if (page === 'library') content = renderLibrary({puzzles,profile,category,difficulty,source:sourceFilter,libraryPage,packs})
  else if (page === 'journey' && archiveId) content = '<section class="jv-notebook"><p role="status">Opening your saved game…</p>'+btn('nav','Journey home','journey','journey')+'</section>'
  else if (page === 'journey') content = renderJourneyHome({profile,session:journey,notebook:notebookEntries,notebookStatus,notebookNotice,practice:journeyPractice(profile,puzzles)})
  else content = renderProgress({puzzles,profile})
  app.innerHTML = sidebar()+'<div class="main-wrap">'+topbar()+'<main id="main" tabindex="-1">'+hero()+content+'</main></div>'
  if (keepDrawer) {
    const drawer = app.querySelector('.play-drawer')
    if (drawer) {
      drawer.open = true
      drawer.querySelector('.play-drawer-scroll').scrollTop = drawerScroll
      if (drawerFocus?.action) {
        const control = [...drawer.querySelectorAll('[data-action]')].find(el => el.dataset.action === drawerFocus.action && el.dataset.value === drawerFocus.value)
        control?.focus({preventScroll:true})
      }
    }
  }
  const history = app.querySelector('.history-content')
  if (history) history.scrollTop = history.scrollHeight
  if (restoreSquare) app.querySelector('[data-sq="'+restoreSquare+'"]')?.focus({preventScroll:true})
}
function historyMoves() { return game.history({verbose:true}) }
function playTable(panel, details, label, status, moves) {
  return '<div class="play-table">'+panel+
    '<div class="board-space">'+boardCard(status,moves)+'</div>'+
    '<details class="play-drawer" data-route="'+esc(location.hash)+'"><summary>'+icon('book',16)+'<span>'+esc(label)+'</span>'+icon('chevron',14)+'</summary><div class="play-drawer-scroll" role="region" aria-label="'+esc(label)+'">'+details+'</div></details></div>'
}
function playView() {
  const status = gameStatus(game), moves = historyMoves()
  const source = puzzle?.source === 'Lichess' ? '<p><a class="source-link" target="_blank" rel="noopener" href="'+esc(puzzle.sourceUrl)+'">Lichess position</a> · Puzzle rating '+esc(puzzle.rating)+'</p>' : ''
  const details = historyCard(moves)+focusNote(moves)+source+explore()
  return playTable(coachCard(status), details, 'Move history & practice', status, moves)
}
function currentPathLesson() {
  return pathLessons.find(item => item.id === coached?.lessonId) || pathLessons[0]
}
function coachedPage() {
  const lesson = currentPathLesson()
  if (!coachedBoard) {
    const completed = pathLessons.indexOf(lesson) + Number(coached?.phase === 'complete')
    return renderCoachedHome({lesson:pathLessons[completed], session:coached, completed})
  }
  const canContinue = coached.phase !== 'complete' && (!coached.highlight || !(pathView.reviewOpen ? coachedPosition(coached) : game).isGameOver())
  const {panel,details,label} = renderCoachedBoard({lesson,session:coached,busy:replying,canContinue,...pathView})
  return playTable(panel,details,label,gameStatus(game),historyMoves())
}
function lastBoardMove(moves) {
  if (coachedBoard && !replying) {
    if (pathView.reviewOpen && !pathView.comparison) return coached.highlight
    if (coached.phase === 'question' || !moves.length) return coachedBoardCue(coached)
  }
  return moves.at(-1)
}
function commitPathMove(input) {
  if (pathView.trying) {
    const line = tryCoachedHighlight(coached,input)
    if (!line) return
    if (line.san === coached.highlight.san) {
      clearSelection()
      render()
      announce('That was your original move. Try another idea.')
      return
    }
    game.move(line.san)
    if (line.reply) game.move(line.reply)
    pathView.comparison = line
    pathView.trying = false
    clearSelection()
    render()
    announce(line.text)
    return
  }
  const previous = coached.moves.length
  if (!attemptCoached(coached,input)) return
  pathView.hint = ''
  save('coached',coached)
  if (coached.phase === 'question') {
    clearSelection()
    render()
    app.querySelector('.coached-panel')?.focus({preventScroll:true})
    announce(coached.pending.question)
    return
  }
  playPathExchange(previous)
}
function playPathExchange(previous) {
  const [san,reply] = coached.moves.slice(previous)
  recordPlayedMove(game.fen(),san,analyzeMove(game,san),reply)
  const position = coachedPosition(coached)
  if (position.isGameOver()) recordFinishedGame(position)
  animateExchange({san,reply},() => {
    render()
    if (coached.phase === 'highlight') announce('You can review a moment from this game.')
  })
}
function handleCoachedAction(action) {
  if (page !== 'coached' || replying) return
  if (action === 'coached-home') { navigate('coached'); return }
  if (action === 'coached-start' || action === 'coached-next') {
    if (!coached || coached.phase === 'complete') {
      const lesson = coached ? pathLessons[pathLessons.indexOf(currentPathLesson())+1] : pathLessons[0]
      if (!lesson) { navigate('coached'); return }
      coached = startCoached(lesson.id)
      save('coached',coached)
    }
    navigate('coached/session')
    return
  }
  if (!coachedBoard) return
  switch (action) {
    case 'coached-reconsider':
      if (!reconsiderCoached(coached)) return
      pathView.hint = ''
      save('coached',coached)
      break
    case 'coached-hint':
      pathView.hint = hintCoached(coached)
      announce(pathView.hint)
      break
    case 'coached-confirm': {
      const previous = coached.moves.length
      if (!confirmCoached(coached)) return
      pathView.hint = ''
      save('coached',coached)
      playPathExchange(previous)
      return
    }
    case 'coached-review':
    case 'coached-replay':
    case 'coached-try': {
      if (action === 'coached-review' && coached.phase === 'play' && reviewCoached(coached)) save('coached',coached)
      if (!coached.highlight) return
      const showPosition = action === 'coached-replay' && !pathView.showPosition && !pathView.comparison && !pathView.trying
      pathView = {...freshCoachedView(),reviewOpen:true,showPosition,trying:action === 'coached-try'}
      game = new Chess(coached.highlight.fen)
      if (showPosition) game.move(coached.highlight.san)
      break
    }
    case 'coached-keep':
      if (coached.phase === 'highlight' && !continueCoached(coached)) return
      if (coached.phase !== 'play') return
      pathView = freshCoachedView()
      game = coachedPosition(coached)
      save('coached',coached)
      break
    case 'coached-finish':
      if (!finishCoached(coached)) return
      pathView = freshCoachedView()
      game = coachedPosition(coached)
      save('coached',coached)
      break
    default: return
  }
  clearSelection()
  render()
  if (pathView.trying || action === 'coached-reconsider' || action === 'coached-keep') showBoard()
  else app.querySelector('.coached-panel')?.focus({preventScroll:true})
}
function loadLessonBoard() {
  clearSelection()
  lessonFrame = 'before'
  lessonMessage = ''
  game = lessonPosition(lesson)
}
function courseReviews() {
  const ids = [...new Set([lesson.courseId,...(profile.completedLessons || [])])].filter(courseById)
  const key = ids.join('/')
  if (lessonReviewCache?.turns !== lesson.turns || lessonReviewCache.count !== lesson.turns.length || lessonReviewCache.key !== key) {
    lessonReviewCache = {turns:lesson.turns, count:lesson.turns.length, key, ended:lessonGameEnded(),
      reviews:new Map(ids.map(id => [id,lessonReview(lesson,id)]))}
  }
  return lessonReviewCache.reviews
}
function lessonView() {
  const course = courseById(lesson.courseId)
  const displayPhase = lessonFrame === 'playing' ? 'game' : lesson.phase
  const state = {course,session:displayPhase === lesson.phase ? lesson : {...lesson,phase:displayPhase},
    busy:replying, frame:lessonFrame, coachMessage:lessonMessage}
  if (displayPhase === 'examples') {
    if (lesson.lastTry || lesson.examples[lesson.exampleIndex]) state.setupFeedback = lessonExampleReview(lesson,lesson.exampleIndex)
  } else if (['review','complete'].includes(displayPhase)) {
    const reviews = courseReviews()
    state.selectedCourse = courseById(lessonTheme || lesson.courseId)
    state.review = reviews.get(state.selectedCourse.id)
    state.carryovers = []
    for (const [id,rows] of reviews) {
      const moment = rows.find(row=>row.status === 'used') || rows.find(row=>row.status === 'missed')
      if (id !== state.selectedCourse.id && (moment || id === course.id)) {
        state.carryovers.push({id,title:courseById(id).skill,index:moment?.index ?? 0})
      }
    }
    state.canContinue = !lessonReviewCache.ended
  }
  const {panel,details,label} = renderLessonBoard(state)
  return playTable(panel,details,label,gameStatus(game),historyMoves())
}
function lessonGameEnded() {
  // A repeated position can only be recognized with the original move history.
  return lessonPosition({...lesson,phase:'game'}).isGameOver()
}
function commitCourseMove(input) {
  const setup = lesson.phase === 'examples'
  const before = game.fen()
  const result = playLesson(lesson,input)
  if (!result) return
  save('lesson',lesson)
  clearSelection()
  lessonMessage = ''
  if (!result.ok) {
    const move = new Chess(before).move(input)
    acknowledgeAttempt(move)
    announce(result.text)
    return
  }
  if (!setup) {
    lessonFrame = 'playing'
    const assessment = analyzeMove(game,input)
    recordPlayedMove(before,result.san,assessment,result.reply)
    if (lesson.phase === 'review' && lessonGameEnded()) recordFinishedGame(lessonPosition({...lesson,phase:'game'}))
  }
  animateExchange(result,() => {
    loadLessonBoard()
    render()
    if (setup) announce(result.text)
    else if (lesson.phase === 'review') announce('Game over. Review where your lesson came back.')
  })
}
function selectLessonMoment(id,index) {
  if (!['review','complete'].includes(lesson.phase) || !courseReviews().has(id) || !Number.isInteger(index) || !lesson.turns[index]) return
  lessonTheme = id
  if (id === lesson.courseId) delete lesson.reviewCourseId
  else lesson.reviewCourseId = id
  lesson.cursor = index
  save('lesson',lesson)
  loadLessonBoard()
  render()
  showBoard()
}
function handleLessonAction(action,value) {
  if (page !== 'lessons' || replying) return
  if (action === 'lesson-home') { navigate('lessons'); return }
  if (action === 'lesson-start' || action === 'lesson-replace') {
    const course = courseById(value)
    if (!course) return
    if (lesson && lesson.phase !== 'complete' && action !== 'lesson-replace') {
      if (lesson.courseId === course.id) { navigate('lessons/session'); return }
      showDialog('Switch lessons?', '<p class="dialog-copy">Starting '+esc(course.title)+' replaces your unfinished lesson, '+esc(courseById(lesson.courseId).title)+'.</p>'+
        '<div class="sync-actions">'+btn('close','Stay here',null)+btn('lesson-replace','Start this lesson','book',value,'btn primary')+'</div>')
      return
    }
    if (dialog.open) dialog.close()
    lesson = startLesson(value)
    save('lesson',lesson)
    navigate('lessons/session')
    return
  }
  if (!lesson) return
  if (action === 'lesson-resume') { navigate('lessons/session'); return }
  if (!lessonBoard) return
  const course = courseById(lesson.courseId)
  if (lesson.phase === 'examples') {
    const example = course.examples[lesson.exampleIndex]
    if (action === 'lesson-try' && lessonFrame === 'demo') {
      loadLessonBoard()
      render()
      showBoard()
      announce('Your turn. '+example.prompt)
    } else if (action === 'lesson-next' && lesson.examples[lesson.exampleIndex]) {
      nextLessonExample(lesson)
      save('lesson',lesson)
      loadLessonBoard()
      render()
      announce(lesson.phase === 'game' ? course.gamePrompt : course.examples[lesson.exampleIndex].prompt)
    } else if (!lesson.examples[lesson.exampleIndex] && (action === 'lesson-demo' || action === 'lesson-hint')) {
      clearSelection()
      if (action === 'lesson-hint') {
        lessonMessage = example.hint
        hintSquare = new Chess(example.fen).move(example.best).from
        render()
      } else {
        const demonstration = playLesson(structuredClone(lesson),example.best)
        lessonFrame = 'demo'
        lessonMessage = 'Watch '+demonstration.san+' and the reply.'
        animateExchange(demonstration,() => {
          lessonMessage = demonstration.text
          render()
          announce(lessonMessage)
        })
      }
      announce(lessonMessage)
    }
    return
  }
  if (action === 'lesson-review' && lesson.phase === 'game' && lesson.turns.length) {
    beginLessonReview(lesson)
    save('lesson',lesson)
    loadLessonBoard()
    render()
    announce('Review your move '+lesson.turns[lesson.cursor].san+'.')
    return
  }
  if (action === 'lesson-nudge' && lesson.phase === 'game') {
    clearSelection()
    const themes = [...new Set([course.id,...(profile.completedLessons || [])])]
    lessonMessage = 'I don’t see one of your lesson patterns here. What did Rowan’s last move leave undefended?'
    for (const theme of themes) {
      const chance = lessonChances(theme,game)[0]
      if (!chance) continue
      const move = new Chess(game.fen()).move(chance.san)
      hintSquare = move.from
      lessonMessage = theme === 'knight-forks' ? 'Look at your knight on '+move.from+'. Can it check the king and threaten a second piece?' :
        theme === 'castle-to-safety' ? 'Your king can still castle. Look along the back rank for a clear route to a rook.' :
        'Look at what your '+names[move.piece]+' on '+move.from+' can take. Could Black take it straight back?'
      break
    }
    render()
    announce(lessonMessage)
    return
  }
  if (!['review','complete'].includes(lesson.phase)) return
  const id = lessonTheme || lesson.courseId
  const row = courseReviews().get(id)[lesson.cursor]
  switch (action) {
    case 'lesson-moment': {
      const [theme,index] = value.split('/')
      selectLessonMoment(theme,Number(index))
      break
    }
    case 'lesson-before':
      loadLessonBoard()
      render()
      showBoard()
      break
    case 'lesson-replay':
      loadLessonBoard()
      replying = true
      render()
      showBoard()
      timer = setTimeout(() => animateExchange(row,() => {
        lessonFrame = 'after'
        render()
      }),300)
      break
    case 'lesson-idea':
      if (row.opportunity && row.opportunity !== row.san) {
        loadLessonBoard()
        const chance = lessonChances(id,game).find(item => item.san === row.opportunity)
        const move = game.move(row.opportunity)
        lessonFrame = 'idea'
        lessonMessage = chance?.text || 'This is the position after '+move.san+'.'
        render()
        animateMove(move)
        showBoard()
        announce(lessonMessage)
      }
      break
    case 'lesson-continue':
      if (lesson.phase !== 'review' || !resumeLessonGame(lesson)) return
      delete lesson.reviewCourseId
      lessonTheme = null
      save('lesson',lesson)
      loadLessonBoard()
      render()
      showBoard()
      announce('Back in your game. Your move.')
      break
    case 'lesson-finish':
      if (!finishLesson(lesson)) return
      profile.completedLessons = [...new Set([...(profile.completedLessons || []),lesson.courseId])]
      save('lesson',lesson)
      practice(0)
      navigate('lessons')
      announce(course.title+' completed.')
      break
  }
}
function boardCard(status,moves) {
  return '<section class="board-card" aria-label="Chess table">'+boardHTML(game,lastBoardMove(moves))+
    '<div class="board-toolbar">'+player(flipped?'w':'b',false,status)+player(flipped?'b':'w',true,status)+'</div></section>'
}
function loadJourneyBoard(mode,attempt) {
  clearSelection()
  retryNote = ''
  game = journeyPosition(journey)
  const turn = journey.turns[journey.cursor]
  comparison = attempt || (turn?.selectedSan ? turn.attempts.find(line => line.san === turn.selectedSan) : turn?.attempts.at(-1))
  journeyMode = journey.phase === 'play' ? 'play' : mode || (comparison ? 'comparison' : 'original')
  if (journeyMode === 'original' || journeyMode === 'comparison') {
    const line = journeyMode === 'comparison' ? comparison : turn
    game.move(line.san)
    if (line.reply) game.move(line.reply)
  }
}
function expectedReplies(turn) {
  if (!turn.reply) return []
  const board = new Chess(turn.before)
  board.move(turn.san)
  return board.moves({verbose:true}).map(move => ({
    san:move.san,
    label:move.san+' · '+names[move.piece]+' from '+move.from+' to '+move.to,
  }))
}
function expectationText(turn) {
  if (!turn.expectedReply || !turn.reply) return ''
  return turn.expectedReply === turn.reply
    ? 'You read Rowan’s reply. '+explainReply(turn.before,turn.san,turn.reply)
    : 'You expected '+turn.expectedReply+'. Rowan played '+turn.reply+'. '+explainReply(turn.before,turn.san,turn.reply)
}
function journeyView() {
  const panel = {session:journey, mode:journeyMode, replying, comparison, retryNote, archived:!!archiveId}
  if (journeyMode !== 'play') {
    const turn = journey.turns[journey.cursor]
    panel.replyText = explainReply(turn.before,turn.san,turn.reply)
    panel.expectations = expectedReplies(turn)
    panel.expectationText = expectationText(turn)
    if (turn.intent) panel.reflectionText = reflection(new Chess(turn.before).move(turn.san),turn.intent)
    if (journeyMode === 'comparison') panel.comparisonReplyText = explainReply(turn.before,comparison.san,comparison.reply)
  }
  return playTable(renderJourneyPanel(panel),renderJourneyDetails(panel),journeyMode === 'play' ? 'Move history' : 'Review details',gameStatus(game),historyMoves())
}
function showBoard() {
  app.querySelector('.play-drawer[open]')?.removeAttribute('open')
  const board = app.querySelector('.board')
  if (!board) return
  const bounds = board.getBoundingClientRect()
  if (bounds.bottom < 100 || bounds.top > innerHeight - 100) board.scrollIntoView({block:'center'})
  board.querySelector('[tabindex="0"]')?.focus({preventScroll:true})
}
function showReview(mode) {
  loadJourneyBoard(mode)
  render()
  app.querySelector('.play-drawer[open]')?.removeAttribute('open')
  app.querySelector('.jv-panel')?.focus({preventScroll:true})
}
function animateExchange(line,finish) {
  const stamp = interaction
  replying = true
  clearSelection()
  const first = game.move(line.san)
  render()
  animateMove(first)
  ping(!!first.captured)
  announce('You played '+first.san+'.')
  timer = setTimeout(() => {
    if (interaction !== stamp) return
    if (line.reply) {
      const reply = game.move(line.reply)
      render()
      animateMove(reply)
      ping(!!reply.captured)
      announce('Rowan played '+reply.san+'.')
    }
    // Let the recorded reply land before a review rewinds the board.
    timer = setTimeout(() => {
      if (interaction !== stamp) return
      replying = false
      finish()
    },line.reply ? 340 : 0)
  },460)
}
function commitJourneyMove(input) {
  if (journeyMode === 'retry') {
    const turn = journey.turns[journey.cursor]
    if (new Chess(turn.before).move(input).san === turn.san) {
      clearSelection()
      retryNote = 'That was your original move. Try a different piece or square.'
      render()
      announce(retryNote)
      return
    }
    comparison = compareJourney(journey,input)
    if (!comparison) return
    turn.selectedSan = comparison.san
    saveJourney()
    retryNote = ''
    journeyMode = 'comparison'
    animateExchange(comparison,() => showReview('comparison'))
    return
  }
  const turn = playJourney(journey,input)
  if (!turn) return
  saveJourney()
  recordPlayedMove(turn.before,turn.san,turn.assessment,turn.reply,journey.id)
  if (journey.phase === 'review') {
    const end = new Chess(turn.before)
    end.move(turn.san)
    if (turn.reply) end.move(turn.reply)
    if (end.isGameOver()) recordFinishedGame(end)
  }
  animateExchange(turn,() => {
    if (journey.phase === 'review') {
      showReview()
      announce('Time to review. Let’s look at '+journey.turns[journey.cursor].san+'.')
    } else render()
  })
}
function player(color, bottom, status) {
  const you = color === learnerColor(puzzle), label = you ? 'You' : puzzle ? 'Opponent' : 'Coach Rowan'
  const side = color === 'w' ? 'White pieces' : 'Black pieces'
  let statusText = ''
  if ((coachedBoard && pathView.reviewOpen) || (lessonBoard && ['review','complete'].includes(lesson.phase)) || (journeyMode && !['play','retry'].includes(journeyMode))) statusText = 'Review'
  else if (lessonBoard && lesson.phase === 'examples' && lesson.examples.length > lesson.exampleIndex) statusText = 'Setup solved'
  else if (status.over || solvedNow) statusText = solvedNow ? 'Solved' : 'Game over'
  else if (color === game.turn()) statusText = you ? (game.isCheck() ? 'In check' : 'Your move') : 'To move'
  const controls = bottom ? '<span class="toolbar">'+(journeyMode || lessonBoard || coachedBoard ? '' : tool('undo','Take back your last move','undo',puzzle ? !!puzzle.followup || dailyIndex >= 0 || !game.history().length || replying : round.moves.length <= round.seed))+tool('flip','Flip board','flip')+'</span>' : ''
  return '<div class="table-player"><span class="stone '+(color === 'w' ? 'white' : 'black')+'" title="'+side+'"></span><span>'+label+'<span class="sr-only">, '+side+'</span></span>'+(statusText && (game.turn()===color || you) ? '<small>'+statusText+'</small>':'')+controls+'</div>'

}
function boardCanMove() {
  return game && !replying && !solvedNow && game.turn() === learnerColor(puzzle) && !game.isGameOver() &&
    (!coachedBoard || (pathView.reviewOpen ? pathView.trying : coached.phase === 'play')) &&
    (!lessonBoard || lesson.phase === 'game' || (lesson.phase === 'examples' && lessonFrame !== 'demo' && lesson.examples.length === lesson.exampleIndex)) &&
    (!journeyMode || journeyMode === 'play' || journeyMode === 'retry')
}
function boardHTML(position,last) {
  const files = flipped ? 'hgfedcba' : 'abcdefgh', ranks = flipped ? '12345678':'87654321'
  const playable = boardCanMove()
  let html = '<div class="board" role="group" aria-label="Chessboard. Use arrow keys to navigate and Enter to select or move.">'
  for (let row=0;row<8;row++) for (let col=0;col<8;col++) {
    const sq = files[col]+ranks[row], p = position.get(sq)
    const move = legal.find(move => move.to === sq)
    const classes = ['sq',(row+col)%2?'dark':'',p?'occupied':'',p?.color===learnerColor(puzzle)&&playable?'own':'',sq===last?.from||sq===last?.to?'last':'',selected===sq?'selected':'',move?'legal':'',sq===hintSquare?'hinted':'',p?.type==='k'&&p.color===position.turn()&&position.isCheck()?'in-check':''].filter(Boolean).join(' ')
    const label = sq+', '+(p?(p.color==='w'?'white ':'black ')+names[p.type]:'empty')+(move ? (move.captured?', legal capture':', legal move') : '')
    html += '<button type="button" class="'+classes+'" data-sq="'+sq+'" tabindex="'+(sq===focusedSquare?'0':'-1')+'" aria-label="'+label+'" aria-pressed="'+(sq===selected)+'">'+(p?'<img class="piece" draggable="false" alt="" src="'+pieceURL(p)+'">':'')+(col===0?'<span class="coordinate rank">'+ranks[row]+'</span>':'')+(row===7?'<span class="coordinate file">'+files[col]+'</span>':'')+'</button>'
  }
  return html+'</div>'
}
function defaultFeedback() {
  if (puzzle && solvedNow) return {title:puzzle.rematch?'Rematch complete':'Lesson complete',text:puzzle.rematch ? 'Compare the two lines below. You can revisit this position in My progress.' : puzzle.steps.at(-1).feedback}
  if (puzzle) return {title:puzzle.rematch?'Try a different idea':'Find your move',text:currentStep().goal}
  if (page==='chaos') return {title:'Meet your new army',text:'Count your long-range pieces and knights. Which one can reach a useful square first? The pieces still move by their usual rules.'}
  if (round.seed===4) return {title:'Let’s find your move.',text:'Both knights are out and the center is busy. Your f1 bishop has an open diagonal. Where would you like to put it?'}
  return {title:'Your board, your move.',text:'Try a move you like. I’ll point out what it threatens, what it protects, and what Black might do next.'}
}
function coachCard(status) {
  const note = feedback || defaultFeedback(), isOver = status.over && !puzzle
  const next = puzzle && solvedNow
  const nextLabel = puzzle?.followup ? 'Back to Journey' : dailyIndex >= 0 ? (dailyIndex < 2 ? 'Next position' : 'Session recap') :
    page === 'rematch' ? (rematchReturn === 'progress' ? 'My progress' : 'Back to Journey') : activePack?.lessonIds.at(-1) === puzzle?.id && activePack ? 'Review pack' : 'Next lesson'
  const control = next ? btn('next',nextLabel,'puzzle','','btn primary') : isOver ? btn('new','Play again','plus','','btn') :
    '<button class="btn" data-action="hint"'+(game.turn()!==learnerColor(puzzle)||replying?' disabled':'')+'>'+icon('bulb',14)+'Hint</button>'
  const rethink = !puzzle && note.alternative && round.moves.length>round.seed ? btn('undo','Try again','undo') : ''
  const stage = puzzle?.followup ? 'Pattern rematch' : puzzle?.rematch ? 'Personal rematch' : puzzle ? puzzle.category : 'Coached play'
  const moveLabel = puzzle ? (solvedNow ? 'Complete' : 'Move '+Math.min(decisionIndex(puzzle,historyMoves())+(replying?0:1),puzzle.steps.length)+' of '+puzzle.steps.length) : ''
  const message = isOver && !feedback ? 'Review a move in the history or play another game.' : note.text
  const comparison = puzzle?.rematch && solvedNow ? ' '+rematchComparison() : ''
  return '<section class="table-coach coach-card" aria-label="Coaching"><header class="table-coach-head"><img src="./art/owl.webp" alt=""><div><strong>Coach Rowan</strong><span>'+esc(stage)+'</span></div><small>'+esc(moveLabel)+'</small></header>'+
    '<div class="table-coach-note"><h2>'+esc(isOver?status.text:note.title)+'</h2><p class="message">'+esc(message+comparison)+'</p></div><div class="table-coach-actions">'+control+rethink+'</div></section>'
}
function historyCard(moves) {
  const turns = new Map()
  moves.forEach((move,index) => {
    const n = move.before.split(' ')[5]
    if (!turns.has(n)) turns.set(n,{w:'<span></span>',b:''})
    turns.get(n)[move.color] = '<button class="history-item" data-action="review" data-value="'+index+'" aria-label="Review '+esc(move.san)+'"><img class="'+(move.color==='b'?'dark-mini':'')+'" src="'+pieceURL({type:move.piece,color:move.color})+'" alt="">'+esc(move.san)+'</button>'
  })
  const rows = [...turns].map(([n,cells]) => '<div class="history-row"><span class="move-number">'+esc(n)+'.</span>'+cells.w+cells.b+'</div>')
  return '<section class="history-card"><div class="history-head"><h2 class="history-title">'+icon('history',17)+'Move history</h2><span class="history-count">'+(moves.length?'Select a move':'')+'</span></div><div class="history-content">'+(rows.join('')||'<p class="history-empty">Your first move will appear here.</p>')+'</div></section>'
}
function focusNote(moves) {
  let title = 'Practice focus'
  let text = puzzle?.category === 'Checkmates'
    ? 'After a check, count the king’s exits. Then look for a block or a capture.'
    : 'Trace the reply to your idea before you play it.'
  let link = btn('nav','Adjust focus',null,'progress','focus-link')
  if (round) {
    const completedGame = game.isGameOver()
    const rematches = profile.rematches || []
    const lastMistake = (completedGame || feedback?.alternative)
      ? rematches.find(r => moves.some(m => m.before === r.fen && m.san === r.san)) : null
    if (lastMistake) {
      title = completedGame ? 'After your game' : 'Saved for a rematch'
      text = 'Which move would you play differently? Try the position before '+lastMistake.san+'.'
      link = btn('rematch','Replay my move',null,lastMistake.id,'focus-link')
    } else if (completedGame) {
      title = 'After your game'
      text = 'Which move would you play differently? Select a move in the history to revisit your idea.'
      link = btn('nav','Open my progress',null,'progress','focus-link')
    } else {
      title = 'Today’s practice'
      text = profile.daily?.steps.every(step=>step.done) && profile.daily.day===dateKey()
        ? 'All three positions complete. Revisit your session.'
        : 'A five-minute session with a coached position, a related drill, and a wild board.'
      link = btn('nav','Open practice',null,'daily','focus-link')
    }
  }
  return '<section class="focus-note"><img class="focus-art" src="./art/journey.webp" alt=""><div class="note-symbol">'+icon('leaf',17)+'</div><div><h3>'+title+'</h3><p>'+esc(text)+'</p>'+link+'</div></section>'
}
function explore() {
  return '<section class="explore"><div class="section-head"><h2>Explore the club</h2></div><div class="explore-grid">'+[
    ['lessons','journey','book','Guided play','Lesson mode','Learn an idea, then play'],
    ['library','tactics','puzzle','Tactics','Puzzle library',puzzles.length+' bite-sized challenges'],
    ['chaos','chaos','dice','Mixed armies','Chaos chess','A different kind of board'],
    ['journey','journey','journey','Play & review','Journey mode','Play three moves with Rowan'],
  ].map(([dest,img,glyph,kicker,title,copy])=>'<button class="explore-card '+img+'" data-action="nav" data-value="'+dest+'"><img alt="" src="./art/'+img+'.webp"><span class="eyebrow">'+icon(glyph,12)+kicker+'</span><strong>'+title+'</strong><small>'+copy+'</small></button>').join('')+'</div></section>'
}
function clearSelection() { selected=null; legal=[]; hintSquare=null }
function redrawBoard() {
  if (!game) return
  const board = app.querySelector('.board')
  if (board) board.outerHTML = boardHTML(game,lastBoardMove(historyMoves()))
}
function selectSquare(sq) {
  if (selected===sq) { clearSelection(); redrawBoard(); return }
  selected=sq; legal=game.moves({square:sq,verbose:true}); hintSquare=null
  redrawBoard()
  const p = game.get(sq)
  announce(names[p.type]+' on '+sq+'. '+(legal.length ? 'Available squares '+[...new Set(legal.map(m=>m.to))].join(', ') : 'No legal move.'))
}
function tapSquare(sq,keyboard = false) {
  if (!boardCanMove()) return
  focusedSquare=sq
  const options=legal.filter(m=>m.to===sq)
  if (selected && options.length) {
    if (options[0].promotion) {
      promotion={from:selected,to:sq}
      showDialog('Promote your pawn','<p class="dialog-copy">Choose the piece your pawn becomes.</p><div class="promotions">'+options.map(m=>'<button data-action="promote" data-value="'+m.promotion+'" aria-label="Promote to '+names[m.promotion]+'"><img src="'+pieceURL({color:learnerColor(puzzle),type:m.promotion})+'" alt=""></button>').join('')+'</div>')
    } else commitMove({from:selected,to:sq})
  } else if (game.get(sq)?.color===learnerColor(puzzle)) selectSquare(sq)
  else if (selected) announce('No move to '+sq+'. '+selected+' is still selected.')
  if (keyboard && !dialog.open) app.querySelector('[data-sq="'+sq+'"]')?.focus({preventScroll:true})
}
function animateMove(m) {
  if (!profile.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const img=app.querySelector('[data-sq="'+m.to+'"] .piece'), from=app.querySelector('[data-sq="'+m.from+'"]')
  if (!img || !from || !img.animate) return
  const a=from.getBoundingClientRect(), b=img.parentElement.getBoundingClientRect()
  img.animate([{transform:'translate('+(a.x-b.x)+'px,'+(a.y-b.y)+'px)'},{transform:'translate(0,0)'}],{duration:200,easing:'cubic-bezier(.16,.65,.22,1)'})
}
function recordFinishedGame(board) {
  profile.games++
  if (board.isCheckmate() && board.turn() === 'b') profile.wins++
  practice(10)
}
function finishRound() {
  if (!round.counted && game.isGameOver()) {
    round.counted=true
    recordFinishedGame(game)
  }
  save(page,round)
}
function rematchComparison() {
  const old = puzzle.rematch
  const original = old.san + (old.replySan ? ' '+old.replySan : '')
  return 'Your game: '+original+'. Your rematch: '+game.history().join(' ')+'.'
}

function commitLesson(input) {
  if (replying || game.turn() !== learnerColor(puzzle)) return
  const result = judgeLesson(puzzle,game,input)
  if (!result) return
  const m = game.move(input)
  clearSelection()
  ping(!!m.captured)
  if (!result.correct) {
    game.undo()
    feedback = {title:'Try another idea',text:result.text}
    acknowledgeAttempt(m)
    announce(feedback.text)
    return
  }

  // Save the complete exchange before the reply animation, so leaving the
  // board at this instant still restores a position the learner can play.
  const path = historyMoves().map(uci)
  let reply = null
  if (result.reply) {
    reply = new Chess(game.fen()).move(result.reply)
    path.push(uci(reply))
  }
  if (dailyIndex >= 0) recordDaily(profile,profile.daily.day,dailyIndex,path,result.last)
  if (followupEntry) {
    const source = profile.rematches?.find(item => item.id === followupEntry)
    if (source) {
      source.followupLessonId = puzzle.id
      source.followupMoves = path
      if (result.last) source.followupDone = true
    }
  }
  let xp = 0
  if (result.last) {
    if (puzzle.rematch) recordRematch(profile,puzzle.rematch.id)
    else if (!profile.solved.includes(puzzle.id)) {
      profile.solved.push(puzzle.id)
      xp = 20
    }
  }
  if (result.last || dailyIndex >= 0 || followupEntry) practice(xp)
  replying = !!reply
  solvedNow = result.last && !reply
  feedback = {title:solvedNow?'Nicely spotted!':'Good idea',text:result.text}
  render()
  animateMove(m)
  announce(m.san+'. '+feedback.text)
  if (!reply) return
  const stamp = interaction
  timer = setTimeout(() => {
    if (stamp !== interaction) return
    const response = game.move(reply)
    replying = false
    solvedNow = result.last
    const side = response.color === 'w' ? 'White' : 'Black'
    feedback = result.last ? {title:'Rematch complete',text:result.text} :
      {title:'Find the follow-up',text:side+' played '+response.san+'. '+currentStep().goal}
    render()
    animateMove(response)
    ping(!!response.captured)
    announce(feedback.text)
  },520)
}

function recordPlayedMove(fen,san,assessment,reply,sourceSession) {
  profile.moves++
  if (['mistake','inaccuracy'].includes(assessment.grade)) {
    profile.mistakes++
    rememberMistake(profile,{fen,san,assessment,day:dateKey(),sourceSession})
  }
  if (reply) rememberReply(profile,fen,san,reply)
  profile.recent = [{...assessment,san},...profile.recent].slice(0,30)
  practice(2)
}
function commitMove(input) {
  if (!boardCanMove()) return
  if (coachedBoard) { commitPathMove(input); return }
  if (lessonBoard) { commitCourseMove(input); return }
  if (journeyMode) { commitJourneyMove(input); return }
  if (puzzle) { commitLesson(input); return }
  const assessment = analyzeMove(game,input)
  const m = game.move(input)
  clearSelection()
  ping(!!m.captured)
  round.moves.push(m.san)
  feedback = {...assessment,san:m.san}
  round.notes[round.moves.length-1] = feedback
  recordPlayedMove(m.before,m.san,assessment)
  finishRound()
  render()
  animateMove(m)
  announce(m.san+'. '+feedback.title+'. '+feedback.text)
  if (!game.isGameOver()) scheduleReply()
}

function acknowledgeAttempt(m) {
  render()
  if (!profile.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const img=app.querySelector('[data-sq="'+m.from+'"] .piece'), target=app.querySelector('[data-sq="'+m.to+'"]')
  if (!img?.animate || !target) return
  const a=img.parentElement.getBoundingClientRect(), b=target.getBoundingClientRect()
  img.animate([{transform:'translate(0,0)'},{transform:'translate('+(b.x-a.x)+'px,'+(b.y-a.y)+'px)',offset:.48},{transform:'translate(0,0)'}],{duration:510,easing:'ease-in-out'})
}
function scheduleReply() {
  const stamp=interaction
  clearTimeout(timer)
  timer=setTimeout(()=>{
    if (interaction!==stamp || !round || game.turn()!=='b' || game.isGameOver()) return
    const choice=chooseReply(game)
    if (!choice) return
    const last = historyMoves().at(-1)
    const m=game.move(choice)
    if (last && rememberReply(profile,last.before,last.san,m.san)) save('profile',profile)
    round.moves.push(m.san); finishRound(); ping(!!m.captured)
    render(); animateMove(m)
    announce('Rowan played '+m.san+'. '+gameStatus(game).text+'.')
  },580)
}
function undo() {
  if (!game || (puzzle && (dailyIndex >= 0 || followupEntry || replying || !game.history().length)) || (round && round.moves.length<=round.seed)) return
  clearTimeout(timer); interaction++; clearSelection()
  if (puzzle) {
    let last
    do { last = game.undo() } while (last && last.color !== learnerColor(puzzle))
    solvedNow=false
    feedback=null
  }
  else {
    do {
      delete round.notes[round.moves.length-1]; round.moves.pop(); game.undo()
    } while(game.turn()!=='w' && round.moves.length>round.seed)
    feedback={title:'Try another idea',text:'You’re back at the same position. Compare what Black can take after your next move.'}
    save(page,round)
  }
  render(); announce('Move taken back. Your turn.')
}
function hint() {
  if (game.turn()!==learnerColor(puzzle) || game.isGameOver() || solvedNow || replying) return
  const repeat=feedback?.hint
  if (puzzle) {
    const step=currentStep(), code=step.solutions[0], from=code.slice(0,2)
    hintSquare=repeat?code.slice(2,4):from
    feedback={title:repeat?'One square to try':'A nudge from Rowan',text:repeat ? 'Try moving the '+names[game.get(from).type]+' from '+from+' to '+hintSquare+(code[4]?' and promoting to a '+names[code[4]]:'')+'.' : step.hint,hint:true}
  } else {
    const pick=chooseReply(game)
    if (!pick) return
    selected=pick.from; legal=game.moves({square:pick.from,verbose:true}); hintSquare=pick.to
    const note=analyzeMove(game,pick)
    feedback={title:'One idea to explore',text:'Consider '+pick.san+' ('+pick.from+' to '+pick.to+'). '+note.text,hint:true}
  }
  render(); announce(feedback.text)
}
function showDialog(title,body) {
  dialog.innerHTML='<div class="dialog-title"><h2 id="dialog-name">'+esc(title)+'</h2>'+tool('close','Close dialog','close')+'</div>'+body
  dialog.setAttribute('aria-labelledby','dialog-name')
  if (!dialog.open) dialog.showModal()
}
function options(action,list) {
  return '<div class="dialog-options">'+list.map(([value,glyph,title,copy])=>'<button class="option-btn" data-action="'+action+'" data-value="'+esc(value)+'">'+icon(glyph,23)+'<span><strong>'+esc(title)+'</strong><small>'+esc(copy)+'</small></span></button>').join('')+'</div>'
}
function newGame() {
  if (page==='chaos') {
    showDialog('Choose a matchup','<p class="dialog-copy">Start a fresh game with an unusual army. This replaces your current chaos board.</p>'+options('start',chaosStarts.map(s=>[s.id,'dice',s.title,s.description])))
  } else {
    showDialog('Start a new game','<p class="dialog-copy">Choose where to begin. Your move reviews stay in My progress.</p>'+options('start',[
      ['fresh','board','Fresh board','Make the opening move from the usual starting position.'],
      ['guided','knight','Guided opening','Join after two moves each, with both knights developed.'],
    ]))
  }
}
function start(value) {
  const next=page==='chaos'?chaosGame(chaosStarts.find(s=>s.id===value)||chaosStarts[0]):value==='fresh'?{...initialGame(),moves:[],seed:0}:initialGame()
  save(page,next); dialog.close(); route()
}
function settings() {
  const row=(key,label,glyph,on)=>'<button class="setting" data-action="'+key+'" aria-pressed="'+on+'">'+icon(glyph,18)+esc(label)+'<span>'+ (on?'On':'Off')+'</span></button>'
  showDialog('Board preferences',row('sound','Move sounds','volume',profile.sound)+row('motion','Piece animation','flip',profile.motion)+'<p class="dialog-copy">Choose what Rowan helps you practice in My progress.</p>'+btn('nav','My progress','book','progress')+`
    <maker-credit project="Knightwise Chess Club" reason="I wanted to try a move, see how a coach would reply and then rewind to try another idea. That’s why Rowan lets you explore the same position more than once.">
      <a href="https://mvaneijgen.nl/">About the maker</a>
    </maker-credit>`)
}
function reflection(m, intent) {
  const after=new Chess(m.after), color=m.color
  const touched=after.board().flat().filter(p=>p && p.square!==m.to && after.attackers(p.square,color).includes(m.to))
  const list=pieces=>pieces.slice(0,3).map(p=>names[p.type]+' on '+p.square).join(', ')
  if (intent==='attack') {
    const attacked=touched.filter(p=>p.color!==color)
    return (m.captured?'You took the '+names[m.captured]+'. ':'')+(attacked.length?'From '+m.to+', your '+names[m.piece]+' attacks the '+list(attacked)+'.':'From '+m.to+', your '+names[m.piece]+' has no direct attack on another enemy piece. Look for a target you could reach on the next turn.')
  }
  if (intent==='protect') {
    const guarded=touched.filter(p=>p.color===color)
    const danger=after.attackers(m.to,color==='w'?'b':'w')
    return (guarded.length?'From '+m.to+', your '+names[m.piece]+' guards the '+list(guarded)+'. ':'Your '+names[m.piece]+' has no friendly piece to guard directly from '+m.to+'. ')+(danger.length?'Their '+names[after.get(danger[0]).type]+' on '+danger[0]+' attacks your new square.':'No enemy piece attacks your new square.')
  }
  const newly=gameSquares(after,m.to).filter(sq=>!gameSquares(new Chess(m.before),m.from).includes(sq))
  return newly.length?'Your '+names[m.piece]+' now reaches '+newly.slice(0,5).join(', ')+'. Look for which of those squares helps your next piece join in.':'This move covers the same central squares as before. Look for a piece that could use a more active square.'
}
function gameSquares(pos,from) {
  const piece=pos.get(from)
  return ['d4','e4','d5','e5','c3','f3','c6','f6'].filter(sq=>pos.attackers(sq,piece.color).includes(from))
}
function review(index, intent) {
  const m=historyMoves()[index]
  if (!m) return
  const note=round?.notes[index]
  const puzzleReview = puzzle && (m.color===learnerColor(puzzle)
    ? puzzle.steps[decisionIndex(puzzle,historyMoves().slice(0,index))]?.feedback
    : 'The opponent played '+m.san+'. Look at what changed before choosing your next move.')
  const fallback=puzzleReview || (round?.seed===4&&m.piece==='n'&&index<4?'The knight leaves the back rank and starts fighting for the center.':round?.seed===4&&m.piece==='p'&&index<2?'The pawn claims space in the center and opens a diagonal for the bishop.':(m.color==='b'?'Rowan moved the ':'You moved the ')+names[m.piece]+' from '+m.from+' to '+m.to+(m.captured?', taking the '+names[m.captured]:'')+'.')
  const controls=m.color===learnerColor(puzzle)?'<div class="intent"><strong>What was your idea?</strong><div>'+[['attack','Attack'],['protect','Protect'],['develop','Get active']].map(([key,label])=>'<button class="btn" data-action="intent" data-value="'+index+'-'+key+'" aria-pressed="'+(intent===key)+'">'+label+'</button>').join('')+'</div></div>':''
  showDialog('Move review · '+m.san,'<p class="dialog-copy">'+esc(note?.text || fallback)+'</p>'+controls+(intent?'<p class="intent-reply">'+esc(reflection(m,intent))+'</p>':''))
}
function clearDrag() { drag?.ghost?.remove(); drag?.source?.classList.remove('drag-source'); drag=null }
function handleJourneyAction(action,value,mode) {
  if (page !== 'journey' || replying) return
  if (action === 'journey-notebook') { navigate('journey/notebook/'+value); return }
  if (action === 'journey-followup') { navigate('journey/followup/'+value); return }
  if (action === 'journey-refresh') {
    notebookStatus = 'loading'
    notebookNotice = ''
    render()
    void refreshNotebook(interaction)
    return
  }
  if (action === 'journey-start') {
    if (archiveId) return
    if (!journey || journey.phase === 'complete') {
      journey = startJourney(value,mode || 'quick')
      saveJourney()
    }
    navigate('journey/session')
    return
  }
  if (!journey) return
  if (action === 'journey-review' && journey.phase === 'complete') {
    // Open the notebook copy so replaying cannot award chapter progress twice.
    navigate('journey/notebook/'+journey.id)
    return
  }
  if (action === 'journey-resume') { navigate('journey/session'); return }
  if (action === 'journey-review-now' && journeyMode === 'play' && beginJourneyReview(journey)) {
    saveJourney()
    showReview('original')
    announce('Review your move '+journey.turns[journey.cursor].san+'.')
    return
  }
  if (!journeyMode || journey.phase !== 'review') return
  const turn = journey.turns[journey.cursor]
  switch (action) {
    case 'journey-rematch': {
      let entry = profile.rematches?.find(item => item.fen === turn.before && item.san === turn.san)
      if (!entry) {
        if (!rememberMistake(profile,{fen:turn.before,san:turn.san,assessment:turn.assessment,day:dateKey(),sourceSession:journey.id})) break
        if (turn.reply) rememberReply(profile,turn.before,turn.san,turn.reply)
        entry = profile.rematches[0]
        save('profile',profile)
      }
      navigate('rematch/'+entry.id+'/'+(archiveId ? 'notebook/'+archiveId : 'session'))
      break
    }
    case 'journey-moment':
      if (reviewJourney(journey,Number(value))) {
        const selectedTurn = journey.turns[journey.cursor]
        selectedTurn.selectedSan = selectedTurn.san
        saveJourney()
        showReview('original')
      }
      break
    case 'journey-alternative': {
      const attempt = turn.attempts[Number(value)]
      if (attempt) {
        turn.selectedSan = attempt.san
        saveJourney()
        loadJourneyBoard('comparison',attempt)
        render()
        showBoard()
      }
      break
    }
    case 'journey-intent':
      if (['attack','protect','develop'].includes(value)) {
        turn.intent = value
        saveJourney()
        render()
        const intent = app.querySelector('[data-action="journey-intent"][aria-pressed="true"]')
        intent?.focus({preventScroll:true})
        announce(app.querySelector('.jv-intent p')?.textContent || '')
      }
      break
    case 'journey-replay': {
      const mode = journeyMode === 'comparison' ? 'comparison' : 'original'
      const line = mode === 'comparison' ? comparison : turn
      if (turn.selectedSan !== line.san) {
        turn.selectedSan = line.san
        saveJourney()
      }
      loadJourneyBoard('retry')
      journeyMode = mode
      if (mode === 'comparison') comparison = line
      replying = true
      render()
      showBoard()
      announce('Replaying '+line.san+'.')
      timer = setTimeout(() => animateExchange(line,() => render()),400)
      break
    }
    case 'journey-retry':
      loadJourneyBoard('retry')
      render()
      showBoard()
      announce('Back before '+turn.san+'. Try a different move.')
      break
    case 'journey-suggestion':
      if (turn.assessment.alternative && turn.assessment.alternative !== turn.san) {
        loadJourneyBoard('retry')
        render()
        showBoard()
        commitJourneyMove(turn.assessment.alternative)
      }
      break
    case 'journey-next':
      advanceJourney(journey)
      saveJourney()
      if (journey.phase === 'complete') {
        if (!archiveId) {
          queueNotebookSave(journey)
          profile.completedChapters ??= []
          if (!profile.completedChapters.includes(journey.startId)) profile.completedChapters.push(journey.startId)
          spaceRematches(profile,journey.id)
          save('profile',profile)
        }
        navigate('journey')
        announce('Session complete.')
      } else showReview()
      break
  }
}
app.addEventListener('pointerdown',e=>{
  const sq=e.target.closest('[data-sq]')
  if (!sq || !sq.classList.contains('own') || e.button!==0 || !e.isPrimary) return
  drag={from:sq.dataset.sq,source:sq,x:e.clientX,y:e.clientY,id:e.pointerId,ghost:null}
})
document.addEventListener('pointermove',e=>{
  if (!drag || e.pointerId!==drag.id) return
  if (!drag.ghost && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6) {
    const p=game.get(drag.from)
    if (!p) { clearDrag(); return }
    selected=drag.from; legal=game.moves({square:selected,verbose:true}); hintSquare=null
    const size=drag.source.getBoundingClientRect().width
    const ghost=new Image(); ghost.src=pieceURL(p); ghost.className='drag-piece'; ghost.alt=''; ghost.style.width=size+'px'
    drag.ghost=ghost; document.body.append(ghost)
    drag.source.classList.add('drag-source')
    for (const tile of app.querySelectorAll('.sq.legal, .sq.selected')) tile.classList.remove('legal','selected')
    drag.source.classList.add('selected')
    for (const move of legal) app.querySelector('[data-sq="'+move.to+'"]')?.classList.add('legal')
  }
  if (drag.ghost) {
    e.preventDefault()
    drag.ghost.style.left=e.clientX-drag.ghost.width/2+'px'; drag.ghost.style.top=e.clientY-drag.ghost.width/2+'px'
  }
},{passive:false})
let suppressClick=false
document.addEventListener('pointerup',e=>{
  if (!drag || e.pointerId!==drag.id) return
  const moved=!!drag.ghost, to=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-sq]')?.dataset.sq
  clearDrag()
  if (moved) {
    suppressClick=true; setTimeout(()=>{suppressClick=false},0)
    if (to && legal.some(m=>m.to===to)) tapSquare(to)
    else { redrawBoard(); announce(selected+' is still selected. Choose a marked square.') }
  }
})
document.addEventListener('pointercancel',()=>{if(drag){clearDrag();clearSelection();redrawBoard()}})
document.addEventListener('keydown',e=>{
  if (e.key === 'Escape' && !dialog.open) {
    const drawer = app.querySelector('.play-drawer[open]')
    if (drawer) {
      e.preventDefault()
      drawer.open = false
      drawer.querySelector('summary')?.focus({preventScroll:true})
      return
    }
  }
  const sq=e.target.closest('[data-sq]')
  if (!sq || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape'].includes(e.key)) return
  e.preventDefault()
  if (e.key==='Escape') { clearSelection(); redrawBoard(); app.querySelector('[data-sq="'+sq.dataset.sq+'"]').focus(); return }
  const step={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key], dir=flipped?-1:1
  const file=sq.dataset.sq.charCodeAt(0)+step[0]*dir, rank=Number(sq.dataset.sq[1])+step[1]*dir
  const next=app.querySelector('[data-sq="'+String.fromCharCode(file)+rank+'"]')
  if (next) { sq.tabIndex=-1; next.tabIndex=0; focusedSquare=next.dataset.sq; next.focus({preventScroll:true}) }
})
dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}})
app.addEventListener('change',event => {
  if (event.target.matches('[data-journey-turn]') && archiveId) {
    handleJourneyAction('journey-moment',event.target.value)
    return
  }
  if (!event.target.matches('[data-journey-expectation]') || !journeyMode || journey?.phase !== 'review' || replying) return
  const turn = journey.turns[journey.cursor]
  const san = event.target.value
  if (san && !expectedReplies(turn).some(move => move.san === san)) return
  if (san) turn.expectedReply = san
  else delete turn.expectedReply
  saveJourney()
  render()
  app.querySelector('[data-journey-expectation]')?.focus({preventScroll:true})
  announce(expectationText(turn))
})
document.addEventListener('click',e=>{
  if (e.target.closest('.skip')) { e.preventDefault(); document.querySelector('#main')?.focus(); return }
  const square=e.target.closest('[data-sq]')
  if (square) { if (!suppressClick) tapSquare(square.dataset.sq,e.detail===0); return }
  const control=e.target.closest('[data-action]')
  if (!control||control.disabled) return
  const {action,value}=control.dataset
  if (action.startsWith('coached-')) { handleCoachedAction(action); return }
  if (action.startsWith('lesson-')) { handleLessonAction(action,value); return }
  if (action.startsWith('journey-')) { handleJourneyAction(action,value,control.dataset.mode); return }
  switch(action) {
    case 'sync': serverDetails(); break
    case 'retry-sync':
      if (dialog.open) dialog.close()
      void sync.retry().then(() => {
        if (!page) beginRoute()
        else if (page === 'journey') void refreshNotebook(interaction)
      })
      break
    case 'resolve-sync': dialog.close(); void sync.resolve(value); break
    case 'accept-transfer': dialog.close(); void importTransfer(value === 'incoming'); break
    case 'nav': if(dialog.open)dialog.close(); navigate(value); break
    case 'menu': menuOpen=!menuOpen; document.body.classList.toggle('menu-open',menuOpen); break
    case 'settings': settings(); break
    case 'close': dialog.close(); break
    case 'motion':
    case 'sound': {
      profile[action]=!profile[action]; save('profile',profile)
      const open=dialog.open; render(); if(open)settings()
      if(action==='sound' && profile.sound)ping(); break
    }
    case 'flip': flipped=!flipped; clearSelection(); render(); break
    case 'undo': undo(); break
    case 'hint': hint(); break
    case 'new': newGame(); break
    case 'start': start(value); break
    case 'promote': if(promotion){const move={...promotion,promotion:value};promotion=null;dialog.close();commitMove(move)} break
    case 'review': review(Number(value)); break
    case 'intent': {const [n,idea]=value.split('-');review(Number(n),idea);break}
    case 'category': category=value; libraryPage=0; render(); break
    case 'difficulty': difficulty=value; libraryPage=0; render(); break
    case 'source': sourceFilter=value; libraryPage=0; render(); break
    case 'library-page':
      libraryPage = Math.max(0,Number(value) || 0)
      render()
      app.querySelector('.browse-title')?.scrollIntoView({block:'start'})
      break
    case 'focus': profile.focus=value; save('profile',profile); render(); break
    case 'practice-motif': category=value; difficulty='all'; sourceFilter='all'; libraryPage=0; navigate('library'); break
    case 'pack': navigate('pack/'+value); break
    case 'pack-lesson': if (activePack) navigate('pack/'+activePack.id+'/'+value); break
    case 'daily-step': navigate('daily/'+(Number(value)+1)); break
    case 'rematch': navigate('rematch/'+value+(page === 'journey' ? '/journey' : '')); break
    case 'puzzle': navigate('puzzle/'+value); break
    case 'next': {
      if (followupEntry) { navigate('journey'); break }
      if (dailyIndex >= 0) { navigate(dailyIndex < 2 ? 'daily/'+(dailyIndex+2) : 'daily'); break }
      if (page === 'rematch') { navigate(rematchReturn); break }
      if (activePack) {
        const next = activePack.lessonIds[activePack.lessonIds.indexOf(puzzle.id)+1]
        navigate('pack/'+activePack.id+(next?'/'+next:''))
        break
      }
      const pool = puzzles.filter(p => matchesLibrary(p,category,difficulty,sourceFilter))
      const index = pool.indexOf(puzzle)
      const ordered = [...pool.slice(index+1),...pool.slice(0,index+1)]
      const next = ordered.find(p=>!profile.solved.includes(p.id)) || ordered.find(p=>p.id!==puzzle.id)
      navigate(next?'puzzle/'+next.id:'library')
      break
    }
  }
})
const boardNames = {training:'Training room',chaos:'Chaos chess',journey:'Journey mode',lesson:'Lesson mode',coached:'Lesson path'}
function serverDetails() {
  if (!onDungeon) {
    location.assign('./move.html')
    return
  }
  let body = '<p class="dialog-copy">'+esc(syncStatus.message)+'</p>'
  if (page === 'journey' && notebookStatus === 'offline') {
    body += '<p class="dialog-copy">'+esc(notebookNotice || 'Your notebook is offline. Reconnect to load the latest saved games.')+'</p>'
    if (syncStatus.kind !== 'offline') body += btn('retry-sync','Retry notebook sync','flip')
  }
  if (syncStatus.kind === 'conflict') {
    const boards = syncStatus.conflicts.map(key => boardNames[key]).join(' and ')
    body += '<p class="dialog-copy">Choose the '+esc(boards)+' position you want to continue. Puzzle completions and move reviews from both devices are combined.</p>'+
      options('resolve-sync', [['remote','cloud','Use the server board','Continue the position saved by your other device.'],['local','board','Use this board','Continue the position on this screen.']])
  } else {
    body += '<p class="dialog-copy">Your Tailscale login opens the same progress on each device.</p>'
    if (syncStatus.kind === 'offline') body += btn('retry-sync','Retry sync','flip')
    body += '<details class="import-save"><summary>Import a Knightwise backup</summary><label class="dialog-copy">Choose your saved progress file<input class="sync-file" type="file" accept="application/json,.json"></label><p class="app-note" role="status"></p></details>'
  }
  showDialog('Server progress',body)
}

dialog.addEventListener('change', async event => {
  if (!event.target.matches('.sync-file')) return
  const file = event.target.files?.[0]
  if (!file) return
  try {
    if (file.size > 2 * 1024 * 1024 + 128) throw Error()
    const backup = JSON.parse(await file.text())
    if (backup?.format !== 'knightwise-1' || !backup.state || !['profile','training','chaos'].every(k => Object.hasOwn(backup.state,k))) throw Error()
    moveToDungeon(backup.state)
  } catch {
    dialog.querySelector('.app-note').textContent = 'Choose a Knightwise progress backup smaller than 2 MiB.'
  }
})

const transferKey = 'knightwise.transfer.v1'
function incomingTransfer() {
  try { return JSON.parse(sessionStorage.getItem(transferKey)) } catch { return null }
}
function finishTransfer() {
  sessionStorage.removeItem(transferKey)
  transferStaged = false
  announce('Your earlier progress is saved on Dungeon54.')
  const notice = document.createElement('p')
  notice.className = 'transfer-success'
  notice.textContent = 'Your earlier progress is saved on Dungeon54.'
  document.querySelector('.hero')?.after(notice)
}
async function importTransfer(preferIncoming) {
  const packet = incomingTransfer()
  if (!packet || !sync.scope() || packet.scope !== sync.scope() || transferRunning) return
  transferRunning = true
  try {
    transferStaged = true
    if (await sync.importLegacy(packet.state,preferIncoming)) finishTransfer()
  } finally {
    transferRunning = false
  }
}
function checkTransfer() {
  if (!onDungeon || !sync.scope() || transferRunning) return
  const packet = incomingTransfer()
  if (!packet) return
  if (packet.scope !== sync.scope()) {
    sessionStorage.removeItem(transferKey)
    announce('Open the original save under its Tailscale login to import it.')
    return
  }
  if (transferStaged && sync.status().kind === 'saved') { finishTransfer(); return }
  const current = sync.snapshot()
  const overlap = Object.keys(boardNames).filter(key =>
    packet.state[key] && current[key] && JSON.stringify(packet.state[key]) !== JSON.stringify(current[key]))
  if (overlap.length) {
    const boards = overlap.map(k => boardNames[k]).join(' and ')
    showDialog('Which board should travel?', '<p class="dialog-copy">Dungeon54 and your earlier browser both have a '+esc(boards)+' position. Your puzzle completions and coaching history will be combined.</p>'+
      options('accept-transfer', [['remote','cloud','Keep the Dungeon54 position','Continue the board already on your server.'],['incoming','board','Bring the earlier position','Continue where you left off in the old game.']]))
  } else { void importTransfer(false) }
}

await sync.start()
booted = true
beginRoute()
checkTransfer()
