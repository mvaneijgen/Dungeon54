import { Chess, analyzeMove, chooseReply } from './rules.mjs'

const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const uci = move => move.from + move.to + (move.promotion || '')
const sameMove = input => typeof input === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(input)
  ? { from: input.slice(0,2), to: input.slice(2,4), promotion: input[4] } : input

function hash(text) {
  let result = 2166136261
  for (const letter of text) result = Math.imul(result ^ letter.charCodeAt(0), 16777619)
  return result >>> 0
}

function motif(position, betterMove) {
  if (betterMove.san.endsWith('#')) return 'Checkmates'
  const after = new Chess(position.fen())
  after.move(betterMove)
  const targets = after.board().flat().filter(piece => piece && piece.color === after.turn() && piece.type !== 'p' &&
    after.attackers(piece.square, betterMove.color).includes(betterMove.to))
  return targets.length >= 2 ? 'Forks' : 'Captures'
}

export function rememberMistake(profile, { fen, san, assessment, day, sourceSession }) {
  if (!['mistake','inaccuracy'].includes(assessment?.grade) || !assessment.alternative) return false
  try {
    const position = new Chess(fen)
    const best = position.moves({ verbose:true }).find(move => move.san === assessment.alternative)
    if (!best || best.san === san) return false
    const original = position.move(san)
    position.undo()
    const key = position.fen().split(' ').slice(0,4).join(' ') + ' ' + uci(original)
    const id = 'rematch-' + hash(key).toString(36)
    const previous = profile.rematches?.find(record => record.id === id)
    if (profile.rematches?.[0]?.id === id && (!sourceSession || previous.sourceSession)) return false
    const entry = { ...previous, id, day, fen, san:original.san, alternative:best.san, category:motif(position,best), text:assessment.text }
    if (sourceSession && !entry.sourceSession) entry.sourceSession = sourceSession
    profile.rematches = [entry, ...(profile.rematches || []).filter(record => record.id !== id)].slice(0,40)
    return true
  } catch { return false }
}

export function rememberReply(profile,fen,san,replySan) {
  const entry = profile.rematches?.find(item => item.fen === fen && item.san === san)
  if (!entry || entry.replySan === replySan) return false
  try {
    const game = new Chess(fen)
    game.move(san)
    const reply = game.move(replySan)
    entry.replySan = reply.san
    const dailyStep = profile.daily?.steps.find(step => step.rematch?.id === entry.id)
    if (dailyStep) dailyStep.rematch.replySan = reply.san
    return true
  } catch { return false }
}

// Older games kept the starting board and every move, so their review positions can be rebuilt.
export function recoverRoundMistakes(profile, round, day) {
  if (!round?.moves?.length || !round.notes) return false
  let changed = false
  try {
    const game = new Chess(round.fen)
    for (const [i,san] of round.moves.entries()) {
      const move = game.move(san)
      if (move.color === 'w' && round.notes[i]) {
        changed = rememberMistake(profile,{ fen:move.before, san:move.san, assessment:round.notes[i], day }) || changed
        if (round.moves[i+1]) changed = rememberReply(profile,move.before,move.san,round.moves[i+1]) || changed
      }
    }
  } catch { /* Earlier legal positions can still be practiced. */ }
  return changed
}

export function recordRematch(profile,id) {
  if (!profile.rematches?.some(item => item.id === id)) return false
  if (profile.rematchWins?.includes(id)) return false
  profile.rematchWins = [...(profile.rematchWins || []),id]
  return true
}

// Each distinct later game counts once, regardless of reloads and notebook replays.
export function spaceRematches(profile, finishedSession) {
  let changed = false
  for (const entry of profile.rematches || []) {
    const later = entry.laterSessions || []
    if (entry.followupDone || finishedSession === entry.sourceSession || later.length >= 2 || later.includes(finishedSession)) continue
    entry.laterSessions = [...later, finishedSession]
    changed = true
  }
  return changed
}

function practiceTheme(entry) {
  const board = new Chess(entry.fen)
  const checked = board.isCheck()
  const better = board.move(entry.alternative)
  if (better.san.endsWith('#')) return ['Find a finishing check', 'Checkmates']
  if (entry.category === 'Forks') return ['Attack two targets at once', 'Forks']
  board.undo()
  const original = board.move(entry.san)
  const reply = entry.replySan && board.move(entry.replySan)
  if (reply?.san.endsWith('#')) return ['Check what the opponent can do first', 'danger']
  if (checked) return ['Find a useful answer to check', 'check']
  if (original.captured && reply?.captured) return ['Count who can take back', 'trade']
  if (reply?.captured && !better.captured) return ['Spot the threat before you move', 'defend']
  return ['Find the loose piece', 'Captures']
}

const related = {
  danger:['change-the-order','the-unguarded-queen'],
  check:['answer-the-check'],
  trade:['behind-the-first-rook','count-the-takers'],
}

export function followupLesson(entry,catalog) {
  if (!entry) return null
  let theme, group
  try { [theme,group] = practiceTheme(entry) } catch { return null }
  const different = catalog.filter(p => p.fen.split(' ')[0] !== entry.fen.split(' ')[0])
  const saved = entry.followupLessonId && different.find(p => p.id === entry.followupLessonId)
  if (saved) return {theme, lesson:saved}
  let pool = different.filter(p => related[group]?.includes(p.id) ||
    (group === 'defend' ? p.themes?.includes('defensiveMove') : p.category === group))
  if (!pool.length) pool = different.filter(p => p.category === entry.category)
  if (!pool.length) return null
  return {theme, lesson:pool[hash(entry.id) % pool.length]}
}

export function journeyPractice(profile,catalog) {
  const cards = (profile.rematches || []).map(entry => {
    const solved = profile.rematchWins?.includes(entry.id)
    const remaining = Math.max(0,2 - (entry.laterSessions?.length || 0))
    const stage = entry.followupDone ? 'complete' : !solved ? 'replay' : remaining ? 'waiting' : 'followup'
    return {entry, remaining, stage}
  })
  for (const stage of ['followup','replay','waiting','complete']) {
    for (const card of cards.filter(item => item.stage === stage)) {
      const match = followupLesson(card.entry,catalog)
      if (match) return {id:card.entry.id, originalSan:card.entry.san, stage, remaining:card.remaining,
        theme:match.theme, title:stage === 'followup' ? match.lesson.title : 'Rethink '+card.entry.san}
    }
  }
  return null
}

export function rematchLesson(entry) {
  if (!entry) return null
  try {
    const game = new Chess(entry.fen)
    const move = game.move(entry.alternative)
    const hint = 'Look closely at the ' + names[move.piece] + ' on ' + move.from + '. What would change if it moved?'
    const goal = 'In your game you played ' + entry.san + '. Try a move that gives your opponent less.'
    const step = { solutions:[uci(move)], goal, hint, feedback:entry.text, mistakes:{} }
    return { id:entry.id, title:'Play your move again', category:entry.category, difficulty:'Personal', fen:entry.fen,
      goal, hint, explanation:entry.text, solutions:step.solutions, steps:[step], rematch:entry }
  } catch { return null }
}

export function judgeRematch(entry,input) {
  const game = new Chess(entry.fen)
  const move = game.move(sameMove(input))
  game.undo()
  const assessment = analyzeMove(game,sameMove(input))
  const correct = move.san !== entry.san && (move.san === entry.alternative || ['great','good'].includes(assessment.grade))
  game.move(move)
  const reply = chooseReply(game)?.san || null
  const original = entry.replySan ? 'In your game, ' + entry.san + ' was followed by ' + entry.replySan + '. ' : 'You originally played ' + entry.san + '. '
  const feedback = original + (move.san === entry.san
    ? entry.text
    : assessment.text + (reply && correct ? ' One reply is ' + reply + '.' : ''))
  return { correct, feedback, reply }
}

const standard = ['Forks','Checkmates','Captures']
function pickLesson(candidates,day,slot,seen) {
  const fresh = candidates.filter(p => !seen.has(p.id))
  const pool = fresh.length ? fresh : candidates
  return pool.length ? pool[hash(day + slot) % pool.length] : null
}

export function ensureDaily(profile, day, catalog) {
  const saved = profile.daily
  const rematches = profile.rematches || []
  const started = saved?.steps.some(s => s.done || s.moves.length)
  const unfinished = started && !saved.steps.every(s => s.done)
  const becamePersonal = saved && !started && rematches.length && saved.steps[0].kind !== 'rematch'
  if (saved && !becamePersonal && (saved.day === day || unfinished || saved.day > day) && saved.steps.length === 3 && saved.steps.every(step =>
    step.kind === 'rematch' ? !!rematchLesson(step.rematch) : catalog.some(item => item.id === step.lessonId))) return saved

  const seen = new Set(profile.solved || [])
  // Rotate through earlier missed positions before reusing ones already solved.
  const personal = rematches.find(item => !profile.rematchWins?.includes(item.id)) ?? rematches[hash(day) % rematches.length]
  const fallbackCategory = profile.focus === 'safety' ? 'Captures' : profile.focus === 'tactics' ? 'Forks' : standard[hash(day) % standard.length]
  const category = personal?.category || fallbackCategory
  const sameTheme = catalog.filter(p => p.category === category)
  const regular = sameTheme.length ? sameTheme : catalog.filter(p => p.category !== 'Chaos')
  const starter = personal || pickLesson(regular.filter(p => !p.source && !p.id.startsWith('lichess-')),day,'opening',seen) || regular[0]
  if (!starter) throw Error('Daily practice needs a standard lesson.')
  const options = regular.filter(p => p.id !== starter.id)
  const drill = pickLesson(options.length ? options : catalog.filter(p => p.category !== 'Chaos' && p.id !== starter.id),day,'drill',seen)
  const wild = pickLesson(catalog.filter(p => p.category === 'Chaos'),day,'wild',seen)
  if (!drill || !wild) throw Error('Daily practice needs a second lesson and a wild board.')
  const step = (kind, lessonId) => ({ kind,lessonId,moves:[],done:false })
  profile.daily = { day, steps:[
    personal ? {...step('rematch',personal.id),rematch:structuredClone(personal)} : step('lesson',starter.id),
    step('lesson',drill.id), step('wild',wild.id),
  ] }
  return profile.daily
}

export function dailyLesson(step,catalog) {
  return step?.kind === 'rematch' ? rematchLesson(step.rematch) : catalog.find(p => p.id === step?.lessonId) || null
}

export function recordDaily(profile, day, index, moves, done) {
  if (profile.daily?.day !== day || !Array.isArray(moves)) return false
  const step = profile.daily.steps[index]
  if (!step || step.done) return false
  step.moves = [...moves]
  step.done = !!done
  if (done && step.rematch) recordRematch(profile,step.rematch.id)
  if (profile.daily.steps.every(step => step.done) && !profile.practiceDays?.includes(day)) {
    profile.practiceDays = [...(profile.practiceDays || []),day]
  }
  if (!profile.visitedDays?.includes(day)) profile.visitedDays = [...(profile.visitedDays || []),day]
  return true
}
