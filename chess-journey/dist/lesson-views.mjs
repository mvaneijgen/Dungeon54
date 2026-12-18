import { icon } from './icons.mjs'
import { miniature } from './club-views.mjs'

const escape = text => String(text ?? '').replace(/[&<>"']/g, ch =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch])

function button(name,label,{value='',primary=false,disabled=false}={}) {
  return '<button type="button" class="btn'+(primary?' primary':'')+'" data-action="lesson-'+name+'" data-value="'+escape(value)+'"'+(disabled?' disabled':'')+'>'+escape(label)+'</button>'
}

export function renderLessonCatalog(courses,session,completed) {
  return '<div class="lesson-catalog">'+courses.map(course => {
    const active = session?.courseId === course.id
    const done = completed.includes(course.id)
    const inProgress = active && session.phase !== 'complete'
    const status = inProgress ? (session.phase === 'examples' ? 'Setup '+(session.exampleIndex+1)+' of '+course.examples.length :
      session.phase === 'game' ? 'Game in progress' : 'Review in progress') : done ? 'Completed' : ''
    const action = inProgress ? button('resume','Continue lesson',{primary:true}) :
      button('start',done ? 'Play again' : 'Start lesson',{value:course.id,primary:!done})
    return '<article class="lesson-card"><div class="lesson-cover">'+miniature(course.examples[0].fen)+'</div><div class="lesson-card-copy">'+
      '<h2>'+escape(course.title)+'</h2><p>'+escape(course.intro)+'</p><small>'+escape(status || course.examples.length+' setups · Practice game')+'</small>'+
      '<div class="lesson-card-actions">'+action+(active && done && !inProgress ? button('resume','Review game') : '')+'</div></div></article>'
  }).join('')+'</div>'
}

function coach(stage,title,note,actions) {
  return '<section class="table-coach lesson-coach" tabindex="-1" aria-label="Lesson coaching"><header class="table-coach-head">'+
    '<img src="./art/owl.webp" alt=""><div><strong>Coach Rowan</strong><span>'+escape(stage)+'</span></div></header>'+
    '<div class="table-coach-note">'+(title?'<h2>'+escape(title)+'</h2>':'')+'<p>'+escape(note)+'</p></div>'+
    (actions ? '<div class="table-coach-actions">'+actions+'</div>' : '')+'</section>'
}

function setupList(course,session) {
  return '<h3>In this lesson</h3><ol class="lesson-list">'+course.examples.map((item,i) =>
    '<li><strong>'+escape(item.title)+'</strong><span>'+(session.examples[i] ? escape(session.examples[i].san) : 'Setup '+(i+1))+
      (item.source ? ' · <a class="source-link" href="'+escape(item.source)+'" target="_blank" rel="noopener">Lichess</a>' : '')+'</span></li>'
  ).join('')+'<li><strong>Practice game</strong><span>You play White</span></li></ol>'
}

function gameList(session,selectable,seen,courseId) {
  if (!session.turns.length) return '<p>Your first move and Rowan’s reply will appear here.</p>'
  return '<ol class="lesson-list">'+session.turns.map((turn,index) => {
    const mark = seen?.[index]?.status
    const text = (index+1)+'. '+turn.san+(turn.reply?' · '+turn.reply:'')
    return '<li>'+(selectable ? button('moment',text,{value:courseId+'/'+index}) : '<strong>'+escape(text)+'</strong>')+
      '<span>'+escape(mark === 'used' ? 'Idea played' : mark === 'missed' ? 'Idea available' : '')+'</span></li>'
  }).join('')+'</ol>'
}

export function renderLessonBoard({course,session,coachMessage,setupFeedback,review,selectedCourse,carryovers,frame,busy,canContinue}) {
  const phase = session.phase
  const btn = (name,label,primary=false) => button(name,label,{disabled:busy,primary})
  if (phase === 'examples') {
    const index = session.exampleIndex, example = course.examples[index], solved = !!session.examples[index]
    const primary = index+1 === course.examples.length ? 'Play practice game' : 'Next setup'
    return {
      panel:coach('Setup '+(index+1)+' of '+course.examples.length,frame === 'demo' ? 'Rowan’s example' : example.title,coachMessage || setupFeedback?.text || example.prompt,
        solved ? btn('next',primary,true) : frame === 'demo' ? btn('try','Try it myself',true) : btn('hint','Hint')+btn('demo','Show me')),
      details:setupList(course,session),label:'Lesson steps',
    }
  }
  if (phase === 'game') {
    const last = session.turns.at(-1)
    const note = coachMessage || (last?.reply ? 'You played '+last.san+'. Rowan answered '+last.reply+'. What changed on the board?' : course.gamePrompt)
    return {
      panel:coach('Practice game',null,note,btn('nudge','Lesson hint')+(last ? btn('review','Review game') : '')),
      details:'<h3>Your game</h3>'+gameList(session,false)+(course.source ? '<a class="source-link" href="'+escape(course.source)+'" target="_blank" rel="noopener">Starting position on Lichess</a>' : '')+setupList(course,session),label:'Moves & lesson steps',
    }
  }
  const row = review[session.cursor]
  const title = row.status === 'used' ? 'You used the idea' : row.status === 'missed' ? 'Another idea was available' : 'Your move · '+row.san
  const after = frame === 'after', opportunity = frame === 'idea'
  const caption = opportunity ? 'Lesson idea · '+row.opportunity : after ? 'After '+row.san+(row.reply?' '+row.reply:'') : 'Before '+row.san
  const note = coachMessage || row.text
  let controls = after || opportunity ? btn('before','Rewind') : btn('replay','Replay moves')
  if (row.opportunity && row.opportunity !== row.san && !opportunity) controls += btn('idea','Show idea')
  const lessonMoments = review.filter(item => item.status !== 'other')
  const label = lessonMoments.length === 1 ? 'moment' : 'moments'
  let details = '<h3>'+escape(selectedCourse.title)+'</h3><p>'+lessonMoments.length+' lesson '+label+' in this game.</p>'
  const next = lessonMoments.find(item=>item.index>row.index)
  if (next) details += button('moment','Next lesson moment',{value:selectedCourse.id+'/'+next.index,disabled:busy})
  if (carryovers.length) details += '<div class="lesson-recall"><h4>Ideas from your lessons</h4>'+carryovers.map(other =>
    button('moment',other.title,{value:other.id+'/'+other.index,disabled:busy})).join('')+'</div>'
  details += gameList(session,true,review,selectedCourse.id)
  if (phase === 'review') {
    if (canContinue) controls += btn('continue','Keep playing')
    controls += btn('finish','Finish lesson',true)
  } else controls += btn('home','Back to lessons')
  return {panel:coach('Game review · '+caption,title,note,controls),details,label:'Review moves & lessons'}
}
