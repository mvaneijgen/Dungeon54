import { icon } from './icons.mjs'
import { journeyStarts, nextJourneyId, reviewMoments, chapterOutcome } from './journey-session.mjs'

const e = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[character])

function action(name, label, { value = '', glyph, primary = false, disabled = false, mode } = {}) {
  return `<button type="button" class="btn${primary ? ' primary' : ''}" data-action="${name}" data-value="${e(value)}"${mode ? ' data-mode="' + mode + '"' : ''}${disabled ? ' disabled' : ''}>${glyph ? icon(glyph, 16) : ''}${e(label)}</button>`
}

const focusLabels = {
  all: 'A little of everything',
  safety: 'Keep my pieces safe',
  tactics: 'Find surprise attacks'
}

function chapterCard(chapter, status, description, button) {
  return `<section class="jv-chapter" aria-label="${e(status)}">
    <img class="jv-chapter-art" src="./art/journey.webp" alt="">
    <div class="jv-chapter-copy">
      <p class="jv-label">${icon('journey', 15)}${e(status)}</p>
      <h2>${e(chapter.title)}</h2><p class="jv-chapter-description">${e(description)}</p>
      <div class="jv-actions">${button}</div>
    </div></section>`
}

function progressStrip(profile) {
  return `<section class="jv-profile" aria-label="Your progress">
    <div class="jv-profile-icon">${icon('book', 21)}</div>
    <div><h3>Your progress</h3><p>Coaching focus · ${e(focusLabels[profile?.focus] ?? focusLabels.all)}</p></div>
    ${action('nav', 'View progress', {value:'progress'})}
  </section>`
}

function chapterProgress(profile, canStart, notebook, session) {
  const completed = new Set(profile?.completedChapters)
  const achieved = new Set(notebook.filter(entry => entry.goalMet === true).map(entry => entry.startId))
  if (session && chapterOutcome(session)?.met) achieved.add(session.startId)
  const count = journeyStarts.filter(chapter => completed.has(chapter.id)).length
  return `<section class="jv-route" aria-label="Chapter progress"><div class="jv-route-head"><h3>Your chapters</h3><span>${count} of ${journeyStarts.length} reviewed</span></div>
    <div class="jv-chapters-list">${journeyStarts.map(chapter => `<details><summary><span>${e(chapter.title)}</span><small>${achieved.has(chapter.id) ? 'Goal met' : completed.has(chapter.id) ? 'Reviewed' : chapter.objective ? 'Challenge' : 'Chapter'}</small></summary><p>${e(chapter.objective || chapter.goal)}</p>${canStart ? '<div class="jv-actions">'+startButtons(chapter)+'</div>' : ''}</details>`).join('')}</div></section>`
}

function startButtons(chapter) {
  return action('journey-start', 'Quick session', {value:chapter.id, mode:'quick', glyph:'board', primary:true}) +
    action('journey-start', 'Long game', {value:chapter.id, mode:'long', glyph:'journey'})
}

function practiceCard(practice) {
  if (!practice) return ''
  const {stage, originalSan, remaining, id, title, theme} = practice
  const description = stage === 'waiting' ? `A new board with the same idea unlocks after ${remaining} more ${remaining === 1 ? 'journey' : 'journeys'}.` :
    stage === 'followup' ? `Try the same skill on a different board${theme ? ' · ' + theme : ''}.` :
    stage === 'complete' ? 'You revisited the original move and practiced it on another board.' :
    `Return to the position where you played ${originalSan}. What would you change?`
  return `<section class="jv-practice"><div class="jv-route-head"><h3>Your rematch</h3>${icon('history',17)}</div><strong>${e(title)}</strong><p>${e(description)}</p>
    <div class="jv-actions">${stage === 'followup' ? action('journey-followup','Try the new position',{value:id,primary:true}) : ''}${action('rematch','Replay my position',{value:id,primary:stage === 'replay'})}</div></section>`
}

function thumbnail(fen) {
  const board = String(fen || '').split(' ')[0]
  const rows = board.split('/')
  if (rows.length !== 8) return ''
  return `<span class="jv-thumbnail" aria-hidden="true">${rows.map((rank,row) => {
    const cells = rank.replace(/[1-8]/g, count => '.'.repeat(Number(count)))
    return Array.from(cells, (piece,col) => `<i class="${(row + col) % 2 ? 'dark' : ''}">${/[prnbqk]/i.test(piece) ? '<img alt="" loading="lazy" src="./pieces/' + (piece === piece.toUpperCase() ? 'w' : 'b') + piece.toUpperCase() + '.svg">' : ''}</i>`).join('')
  }).join('')}</span>`
}

function notebookList(entries, status) {
  const rows = page => '<ul>' + page.map(entry => {
      const chapter = journeyStarts.find(chapter => chapter.id === entry.startId)
      const date = entry.date ? new Date(entry.date).toLocaleDateString(undefined, {month:'short',day:'numeric',year:'numeric'}) : ''
      return `<li><button type="button" data-action="journey-notebook" data-value="${e(entry.id)}">${thumbnail(entry.fen)}<span><strong>${e(chapter?.title || 'Saved chess game')}</strong><small>${date ? e(date) + ' · ' : ''}${entry.mode === 'long' ? 'Long game' : 'Quick session'} · ${e(entry.turns)} ${entry.turns === 1 ? 'move' : 'moves'}</small>${entry.highlightSan ? '<small>'+e(entry.highlightSan)+(entry.highlightReason ? ' · '+e(entry.highlightReason) : '')+'</small>' : ''}${entry.goalMet === true ? '<small>Challenge met</small>' : ''}</span>${icon('chevron',15)}</button></li>`
    }).join('') + '</ul>'
  return `<section class="jv-notebook" aria-label="Journey notebook"><div class="jv-route-head"><h3>Journey notebook</h3>${status === 'offline' ? action('journey-refresh','Refresh',{glyph:'history'}) : icon('book',18)}</div>
    ${entries.length ? rows(entries.slice(0,5)) : ''}${entries.length > 5 ? '<details class="jv-older"><summary>Older games ('+(entries.length-5)+')</summary>'+rows(entries.slice(5))+'</details>' : ''}${status === 'loading' ? '<p>Loading your past games…</p>' : status === 'offline' ? '<p>Reconnect to Dungeon54 to load your saved games.</p>' : !entries.length ? '<p>Finish a Journey review to save its board and moves here.</p>' : ''}</section>`
}

function summary(chapter, session, profile) {
  const turns = session.turns
  const next = journeyStarts.find(item => item.id === nextJourneyId(session)) || journeyStarts[0]
  const replaying = journeyStarts.every(item => profile?.completedChapters?.includes(item.id))
  const outcome = chapterOutcome(session)
  const attempts = turns.reduce((sum, turn) => sum + turn.attempts.filter(attempt => attempt.san !== turn.san).length, 0)
  const count = (number, word) => number + ' ' + word + (number === 1 ? '' : 's')
  return `
    <section class="jv-summary">
      <div class="jv-summary-head"><div><p class="jv-label">${icon('check', 15)}Session complete</p>
        <h2>${e(chapter.title)}</h2><p>${count(turns.length, 'move')} played · ${count(attempts, 'alternative')} tried</p></div>
        ${action('journey-review', 'Review again', {glyph:'history'})}</div>
      ${outcome ? '<p class="jv-outcome">' + (outcome.met ? 'Goal met. ' : 'Goal still open. ') + e(outcome.text) + '</p>' + (!outcome.met ? action('journey-start','Retry this challenge',{value:chapter.id,mode:session.mode || 'quick',glyph:'board'}) : '') : ''}
      <ol class="jv-takeaways">${reviewMoments(session).map(index => {
        const turn = turns[index]
        const tried = turn.attempts.findLast(attempt => attempt.san !== turn.san)
        return `<li><div class="jv-takeaway-head"><strong>${e(turn.san)}</strong><span>Move ${index + 1} · ${e(turn.assessment.title)}</span></div>
          <p>${e(turn.assessment.text)}</p>${tried ? `<p class="jv-tried">You also tried <b>${e(tried.san)}</b>${tried.reply ? ' and Rowan replied <b>' + e(tried.reply) + '</b>' : ''}.</p>` : ''}</li>`
      }).join('')}</ol>
    </section>
    ${chapterCard(next, replaying ? 'Play again' : 'Next chapter', next.objective || next.goal, startButtons(next))}`
}

export function renderJourneyHome({profile, session, notebook = [], notebookStatus = 'ready', notebookNotice = '', practice}) {
  const chapter = journeyStarts.find(item => item.id === session?.startId) || journeyStarts[0]
  let content
  if (session?.phase === 'complete') {
    content = summary(chapter, session, profile)
  } else {
    const reviewing = session?.phase === 'review'
    const status = !session ? 'First session' : reviewing ? 'Review in progress' : 'Game in progress'
    const description = !session ? chapter.goal + ' Play three moves, or settle into a long game and review its highlights.'
      : reviewing ? `Pick up at move ${session.cursor + 1}. Your ideas and Rowan’s replies are ready to replay.`
      : `${session.mode === 'long' ? 'Long game' : 'Quick session'} · ${session.turns.length} ${session.turns.length === 1 ? 'move' : 'moves'} played. Continue from your saved board.`
    const call = session
      ? action('journey-resume', reviewing ? 'Continue review' : 'Continue playing', {glyph:reviewing ? 'history' : 'board', primary:true})
      : startButtons(chapter)
    content = chapterCard(chapter, status, description, call)
  }
  return `<div class="jv-home">${content}${practiceCard(practice)}${chapterProgress(profile, !session || session.phase === 'complete', notebook,session)}${notebookNotice ? '<p class="jv-notice" role="status">' + e(notebookNotice) + '</p>' : ''}${notebookList(notebook, notebookStatus)}${progressStrip(profile)}</div>`
}

function coachHeader(stage, label) {
  return `<header class="table-coach-head"><img src="./art/owl.webp" alt=""><div><strong>Coach Rowan</strong><span>${e(stage)}</span></div>${label ? '<small>' + e(label) + '</small>' : ''}</header>`
}

function liveStatus(session, replying) {
  const move = session.turns.length + 1
  return replying ? 'Rowan’s move' : (session.mode === 'long' ? 'Your move · ' + move : 'Your move, ' + Math.min(3,move) + ' of 3')
}

function playedTurns(session) {
  return session.turns.length ? '<ol class="jv-history">' + session.turns.map((turn, i) =>
    `<li><span>${i + 1}.</span><strong>${e(turn.san)}</strong><span>${e(turn.reply || 'Game ended')}</span></li>`).join('') + '</ol>' : '<p>Your moves will appear here.</p>'
}

function replayLine(label, move, reply, replyText) {
  return `<section class="jv-line" aria-label="${e(label)}"><h4>${e(label)}</h4>
    <div class="jv-pair"><div><span>You</span><strong>${e(move)}</strong></div>
      <div><span>Rowan</span><strong>${reply ? e(reply) : 'Game ended'}</strong></div></div>
    ${replyText ? '<p>' + e(replyText) + '</p>' : ''}</section>`
}

function linePicker(turn, cursor, selected, replying) {
  if (!turn.attempts.some(attempt => attempt.san !== turn.san)) return ''
  const disabled = replying ? ' disabled' : ''
  return `<section class="jv-lines" aria-label="Saved moves"><h4>Choose moves to replay</h4>
    <div role="group" aria-label="Choose moves to replay">
      <button type="button" data-action="journey-moment" data-value="${cursor}" aria-pressed="${!selected}"${disabled}>Original · ${e(turn.san)}</button>
      ${turn.attempts.map((attempt, index) => attempt.san === turn.san ? '' :
        `<button type="button" data-action="journey-alternative" data-value="${index}" aria-pressed="${selected?.san === attempt.san}"${disabled}>Alternative · ${e(attempt.san)}</button>`
      ).join('')}
    </div></section>`
}

function reviewNavigator(session, replying) {
  return `<nav class="jv-moments" aria-label="Review your moves">${reviewMoments(session).map(index => { const turn = session.turns[index]; return `<button type="button" data-action="journey-moment" data-value="${index}" aria-label="Review move ${index + 1}, ${e(turn.san)}"${index === session.cursor ? ' aria-current="step"' : ''}${replying ? ' disabled' : ''}><small>${index + 1}.</small> ${e(turn.san)}</button>`
  }).join('')}</nav>`
}

const intentions = [['attack','Attack'], ['protect','Protect'], ['develop','Get active']]
function intentPicker(turn, reflectionText, replying) {
  return `<section class="jv-intent" aria-label="Your idea"><h4>What was your idea behind ${e(turn.san)}?</h4>
    <div role="group" aria-label="Choose your idea">${intentions.map(([key,label]) =>
      `<button type="button" data-action="journey-intent" data-value="${key}" aria-pressed="${turn.intent === key}"${replying ? ' disabled' : ''}>${label}</button>`
    ).join('')}</div>${turn.intent && reflectionText ? '<p>' + e(reflectionText) + '</p>' : ''}</section>`
}

export function renderJourneyPanel({session, mode, replyText, comparisonReplyText, comparison, retryNote, replying = false, archived = false}) {
  const chapter = journeyStarts.find(item => item.id === session.startId)
  if (session.phase === 'play' || mode === 'play') {
    return `<section class="jv-panel table-coach" aria-label="Play your session">
      ${coachHeader(session.mode === 'long' ? 'Long game' : 'Quick session', liveStatus(session,replying))}
      <div class="table-coach-note"><p>${e(chapter?.objective || chapter?.goal)}</p></div>
      ${session.turns.length && !replying ? '<div class="table-coach-actions">' + action('journey-review-now','Review now',{glyph:'history'}) + '</div>' : ''}
    </section>`
  }
  const turn = session.turns[session.cursor]
  if (!turn) return ''
  const retry = mode === 'retry'
  const attempt = mode === 'comparison' ? (comparison || turn.attempts.at(-1)) : null
  const line = attempt || turn
  const moments = reviewMoments(session)
  const finish = !moments.some(index => index > session.cursor)
  const title = retry ? 'Try a different move' : attempt ? 'Your alternative · ' + attempt.san : turn.san + ' · ' + turn.assessment.title
  const reason = attempt ? comparisonReplyText : replyText
  return `<section class="jv-panel table-coach" aria-label="Move review" tabindex="-1">
    ${coachHeader(archived ? 'From your notebook' : 'Move review', (session.mode === 'long' && moments.includes(session.cursor) ? 'Highlight ' + (moments.indexOf(session.cursor)+1) + ' · ' : '') + 'Move ' + (session.cursor + 1))}
    <div class="table-coach-note"><h2>${e(title)}</h2>
      ${retry ? '<p' + (retryNote ? ' class="jv-retry-note" role="status"' : '') + '>' + e(retryNote || 'The board is back where you made this choice. Try a different move to see the reply.') + '</p>' :
        '<p>' + e(line.assessment.text) + (reason ? ' ' + e(reason) : '') + '</p>'}</div>
    <div class="table-coach-actions">
      ${action('journey-next',finish ? (archived ? 'Finish replay' : 'Finish review') : (session.mode === 'long' ? 'Next highlight' : 'Next move'),{primary:true,disabled:replying})}
      ${!retry ? action('journey-retry','Try a move',{disabled:replying}) : ''}
      ${action('journey-replay','Replay',{glyph:'history',disabled:replying})}
    </div>
  </section>`
}

export function renderJourneyDetails({session, mode, reflectionText, replyText, comparisonReplyText, comparison, expectations = [], expectationText, replying = false, archived = false}) {
  if (session.phase === 'play' || mode === 'play') return playedTurns(session)
  const turn = session.turns[session.cursor]
  if (!turn) return ''
  const attempt = mode === 'comparison' ? (comparison || turn.attempts.at(-1)) : null
  return `<div class="jv-review-details">
    ${reviewNavigator(session,replying)}
    ${archived && reviewMoments(session).length < session.turns.length ? `<label class="jv-all-moves">All moves
      <select data-journey-turn${replying ? ' disabled' : ''}>${session.turns.map((line,index) => `<option value="${index}"${session.cursor === index ? ' selected' : ''}>${index+1}. ${e(line.san)} ${e(line.reply || '')}</option>`).join('')}</select></label>` : ''}
    ${replayLine('In your game',turn.san,turn.reply,replyText)}
    ${attempt ? replayLine('Your other idea',attempt.san,attempt.reply,comparisonReplyText) : ''}
    ${turn.assessment.alternative && turn.assessment.alternative !== turn.san
      ? action('journey-suggestion','Show Rowan’s idea · ' + turn.assessment.alternative,{glyph:'board',disabled:replying}) : ''}
    ${intentPicker(turn,reflectionText,replying)}
    ${turn.reply && expectations.length ? `<section class="jv-expectation"><label>Which reply did you expect?
      <select data-journey-expectation${replying ? ' disabled' : ''}><option value="">Choose a reply</option>${expectations.map(choice =>
        '<option value="'+e(choice.san)+'"'+(choice.san === turn.expectedReply ? ' selected' : '')+'>'+e(choice.label)+'</option>'
      ).join('')}</select></label>${expectationText ? '<p>'+e(expectationText)+'</p>' : ''}</section>` : ''}
    ${linePicker(turn,session.cursor,attempt,replying)}
    ${turn.assessment.alternative && ['mistake','inaccuracy'].includes(turn.assessment.grade)
      ? action('journey-rematch','Practice this position',{glyph:'board',disabled:replying}) : ''}
    </div>`
}
