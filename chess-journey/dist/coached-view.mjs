import { icon } from './icons.mjs'
import { coachedLeadIn, coachedPosition, pathLessons } from './coached-path.mjs'

const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])

function button(name, label, { primary, disabled, glyph } = {}) {
  return `<button type="button" class="btn${primary ? ' primary' : ''}" data-action="coached-${name}"${disabled ? ' disabled' : ''}>${glyph ? icon(glyph, 16) : ''}${escape(label)}</button>`
}

function lessonNumber(lesson) {
  return pathLessons.findIndex(item => item.id === lesson.id) + 1
}

function routeList(completed, active) {
  const groups = []
  for (let start = 0; start < pathLessons.length; start += 12) {
    const lessons = pathLessons.slice(start, start + 12)
    const end = start + lessons.length
    const open = lessons.some(lesson => lesson.id === active)
    const rows = lessons.map((lesson, offset) => {
      const number = start + offset + 1
      const done = number <= completed
      return `<li${lesson.id === active && !done ? ' aria-current="step"' : ''}>
        <span class="coached-step" aria-hidden="true">${done ? icon('check', 15) : number}</span>
        <span class="coached-step-copy"><small>${escape(lesson.theme)}</small><span>${escape(lesson.title)}${done ? '<span class="sr-only">, completed</span>' : ''}</span></span></li>`
    }).join('')
    groups.push(`<details class="coached-group"${open ? ' open' : ''}>
      <summary>Lessons ${start + 1}–${end}</summary><ol start="${start + 1}">${rows}</ol></details>`)
  }
  return `<section class="coached-route" aria-label="Lesson path">
    <div class="coached-route-head"><h2>Your lesson path</h2><span>${completed} of ${pathLessons.length} complete</span></div>
    ${groups.join('')}</section>`
}

export function renderCoachedHome({ lesson, session, completed = 0 }) {
  const finished = completed >= pathLessons.length
  const resuming = session && lesson && session.lessonId === lesson.id && session.phase !== 'complete'
  const title = finished ? 'You finished the lesson path' : lesson.title
  const label = finished ? 'All lessons complete' : `Lesson ${lessonNumber(lesson)} of ${pathLessons.length} · ${lesson.theme}`
  return `<div class="coached-home">
    <section class="coached-cover">
      <img class="coached-cover-art" src="./art/journey.webp" alt="">
      <div class="coached-cover-text"><p class="coached-kicker">${icon(finished ? 'check' : 'book', 17)}${escape(label)}</p>
        <h1>${escape(title)}</h1>
        <p class="coached-intro">${escape(finished ? 'Take what you learned into a fresh game with Rowan.' : lesson.intro)}</p>
        ${finished ? '<button type="button" class="btn primary" data-action="nav" data-value="training">Play a practice game</button>' :
          button('start', resuming ? 'Continue lesson' : 'Start lesson', { primary: true, glyph: 'board' })}
      </div>
    </section>
    ${routeList(completed, finished ? null : lesson.id)}
  </div>`
}

const pieces = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' }

function moveDescription(move) {
  if (!move) return ''
  if (move.san.startsWith('O-O')) return `Castled ${move.san.startsWith('O-O-O') ? 'queenside' : 'kingside'}`
  return `${pieces[move.san[0]] || 'Pawn'} from ${move.from} to ${move.to}`
}

export function coachedBoardCue(session, review = false) {
  if (review && session.highlight) return session.highlight
  const position = coachedPosition(session)
  if (session.phase === 'question' && session.pending) return position.move(session.pending.san)
  return position.history({ verbose: true }).at(-1) || coachedLeadIn(session.lessonId).at(-1)
}

function lessonHistory(lesson, session) {
  const pairs = []
  for (let index = 0; index < session.moves.length; index += 2) {
    pairs.push(`<li><span>${index / 2 + 1}.</span><strong aria-label="You played ${escape(session.moves[index])}">${escape(session.moves[index])}</strong>
      <span${session.moves[index + 1] ? ` aria-label="Rowan played ${escape(session.moves[index + 1])}"` : ''}>${escape(session.moves[index + 1])}</span></li>`)
  }
  const opening = coachedLeadIn(lesson.id)
  return `<div class="coached-notes"><h3>Starting position</h3><p>${escape(lesson.intro)}</p>
    ${opening.length ? `<p>Moves into this position · ${opening.map(move => escape(move.san)).join(' · ')}</p>` : ''}
    ${pairs.length ? `<h3>Your game</h3><div class="coached-move-head" aria-hidden="true"><span></span><span>You</span><span>Rowan</span></div><ol class="coached-moves">${pairs.join('')}</ol>` : ''}
    ${lesson.source ? `<p class="coached-source">${icon('book', 15)}<a href="${escape(lesson.source.url)}" target="_blank" rel="noopener noreferrer">${escape(lesson.source.title)}</a></p>` : ''}
  </div>`
}

export function renderCoachedBoard({
  lesson, session, busy = false, hint = '', reviewOpen = false, showPosition = false,
  trying = false, comparison = null, canContinue = true,
}) {
  const turns = Math.ceil(session.moves.length / 2)
  const label = `Lesson ${lessonNumber(lesson)} of ${pathLessons.length} · ${lesson.theme}`
  const action = (name, text, primary = false, glyph) => button(name, text, { primary, disabled: busy, glyph })
  const pending = session.pending
  let title = '', text = '', stage = '', controls = '', cue = ''
  if (session.phase === 'complete') {
    const next = pathLessons[lessonNumber(lesson)]
    stage = 'Lesson complete'
    title = next ? `Up next · ${next.title}` : 'You finished the lesson path'
    text = next?.intro || 'All lessons complete. Your next practice game is ready when you are.'
    controls = next ? action('next', 'Start next lesson', true, 'chevron') : action('home', 'View your progress', true, 'check')
  } else if (session.phase === 'question' && pending) {
    stage = 'Before your move'
    title = `Play ${pending.san}?`
    text = pending.question
    controls = action('reconsider', 'Reconsider', true) + action('hint', 'Hint', false, 'bulb') + action('confirm', 'Play anyway')
  } else if (session.phase === 'highlight' || reviewOpen) {
    if (!reviewOpen) {
      stage = canContinue ? `${turns} moves played` : 'Game over'
      title = canContinue ? 'Pause for one move?' : 'Look back at your game'
      text = canContinue ? 'We can revisit one of your decisions now, or carry on from this position.' : 'Revisit a move you played and try another idea on the same board.'
      controls = action('review', 'Review one moment', true, 'history') + (canContinue ? action('keep', 'Keep playing') : '')
    } else {
      const highlight = session.highlight
      stage = 'One move from your game'
      title = comparison ? `You tried ${comparison.san}${comparison.reply ? ` · Rowan played ${comparison.reply}` : ''}` :
        trying ? `What else could you play here?` : `You played ${highlight.san}`
      text = comparison ? comparison.text : trying ? 'Choose a different legal move on the board. Rowan will answer it.' : highlight.text
      cue = comparison ? 'Board after your alternative' : trying ? 'Board before your move' :
        `${showPosition ? 'After' : 'Before'} ${highlight.san} · ${moveDescription(highlight)}${highlight.reply ? `. Rowan replied ${highlight.reply}.` : ''}`
      controls = action('finish', 'Finish lesson', true)
      controls += action('replay', comparison || trying ? 'Back to my move' : showPosition ? 'Before my move' : 'Show my move', false, 'history')
      if (!trying || comparison) controls += action('try', comparison ? 'Try another idea' : 'Try another move')
      if (canContinue) controls += action('keep', 'Keep playing')
    }
  } else {
    stage = busy ? 'Playing the moves' : 'Your move'
    const latest = busy ? null : coachedBoardCue(session)
    if (latest) cue = `${latest.color === 'w' ? 'White' : 'Black'}’s last move · ${moveDescription(latest)}`
    text = turns && session.lastComment ? session.lastComment : `${lesson.intro} ${lesson.prompt}`
    controls = action('hint', 'Hint', false, 'bulb')
    if (session.continued) controls += action('review', 'Review one moment', false, 'history')
  }
  const hintText = typeof hint === 'string' ? hint : hint ? pending?.hint : ''
  const panel = `<section class="table-coach coached-panel" tabindex="-1" aria-label="Coaching">
    <header class="table-coach-head"><img src="./art/owl.webp" alt=""><div><strong>Coach Rowan</strong><span>${escape(label)}</span></div><small>${escape(stage)}</small></header>
    <div class="table-coach-note">${title ? `<h2>${escape(title)}</h2>` : ''}<p>${escape(text)}</p>
      ${cue ? `<p class="coached-cue">${escape(cue)}</p>` : ''}
      ${hintText ? `<p class="coached-hint" role="status"><strong>Hint</strong> ${escape(hintText)}</p>` : ''}</div>
    <div class="table-coach-actions">${controls}</div></section>`
  return { panel, details: lessonHistory(lesson, session), label: 'Lesson notes & moves' }
}
