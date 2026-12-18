import test from 'node:test'
import assert from 'node:assert/strict'
import {createProgressSync, getLegacyState, mergeLegacyState} from '../dist/progress-sync.mjs'
import {startJourney, playJourney, beginJourneyReview, compareJourney, advanceJourney} from '../dist/journey-session.mjs'
import {courses,matchesLessonMove} from '../dist/lesson-courses.mjs'
import {Chess} from '../dist/rules.mjs'
import {legacySnapshot} from '../dist/transfer.mjs'
import {attemptCoached, startCoached} from '../dist/coached-path.mjs'

const empty=()=>({profile:null,training:null,chaos:null})
const profile=(moves,solved=[])=>({moves,mistakes:0,games:0,wins:0,xp:2*moves+20*solved.length,
  solved,visitedDays:[],recent:[],focus:'all',sound:true,motion:true})
const board=(...moves)=>({fen:'start',moves,seed:0,counted:false,notes:{}})
const nextFrame=()=>new Promise(resolve=>setTimeout(resolve,3))
class Memory {
  data=new Map()
  get length(){return this.data.size}
  key(i){return [...this.data.keys()][i]}
  getItem(k){return this.data.get(k)??null}
  setItem(k,v){this.data.set(k,String(v))}
  removeItem(k){this.data.delete(k)}
}
function server() {
  const rows=new Map(), receipts=new Map(), requests=[]
  return {
    account:'first-player', loss:false, online:true,
    row(){return rows.get(this.account)||{revision:0,state:null}},
    requests,
    async fetch(url,{method,body}) {
      if (!this.online) throw Error('No network')
      const current=this.row(), scope=this.account
      let status=200
      let packet={...current,scope}
      if(method==='PUT'){
        const item=JSON.parse(body)
        requests.push(item)
        const receipt=receipts.get(scope+item.requestId)
        if(item.scope!==scope) status=409
        else if(receipt) packet.appliedRevision=receipt
        else if(item.revision!==current.revision) status=409
        else {
          const revision=current.revision+1, state=item.state
          rows.set(scope,{revision,state});receipts.set(scope+item.requestId,revision)
          packet={scope,revision,state,appliedRevision:revision}
        }
        if(this.loss){this.loss=false;throw Error('Connection lost after commit')}
      }
      return {ok:status===200,status,json:async()=>structuredClone(packet)}
    }
  }
}
function client(t,server,options={}) {
  const c=createProgressSync({url:'/chess-journey/api/progress',fetcher:server.fetch.bind(server),
    storage:new Memory(),session:new Memory(),...options})
  t.after(()=>c.stop())
  return c
}
test('an offline coached lesson rejoins its account alongside independent games',async t=>{
  const s=server(), storage=new Memory(), session=new Memory()
  const first=client(t,s,{storage,session}), other=client(t,s)
  await Promise.all([first.start(),other.start()])
  s.online=false
  const coached=startCoached()
  assert.ok(attemptCoached(coached,'e4'))
  assert.equal(coached.moves.length,2)
  first.save('coached',coached)
  assert.equal(await first.retry(),false)
  first.stop()
  s.online=true
  const journey=startJourney()
  other.save('journey',journey)
  assert.ok(await other.retry())
  const resumed=client(t,s,{storage,session})
  assert.ok(await resumed.start())
  assert.deepEqual(resumed.read('coached'),coached)
  assert.deepEqual(resumed.read('journey'),journey)
  s.account='second-player'
  assert.ok(await resumed.refresh())
  assert.equal(resumed.read('coached'),undefined)
  s.account='first-player'
  assert.ok(await resumed.refresh())
  assert.deepEqual(resumed.read('coached'),coached)
  assert.equal(await resumed.importLegacy({...empty(),coached:{...coached,lessonId:'missing'}},true),false)
})

test('lesson drafts resume offline, stay in the right account and travel with a backup',async t=>{
  const s=server(), storage=new Memory(), tab=new Memory()
  const a=client(t,s,{storage,session:tab})
  const course=courses[0], board=new Chess(course.examples[0].fen)
  const lastTry=board.moves().find(san=>!matchesLessonMove(course.id,board,san))
  const lesson={courseId:course.id,phase:'examples',exampleIndex:0,examples:[],turns:[],cursor:0,lastTry}
  await a.start();s.online=false
  a.save('lesson',lesson);assert.equal(await a.retry(),false)
  a.stop();s.online=true
  const reopened=client(t,s,{storage,session:tab})
  assert.ok(await reopened.start())
  assert.deepEqual(reopened.read('lesson'),lesson)
  s.account='second-player';await reopened.refresh()
  assert.equal(reopened.read('lesson'),undefined)
  s.account='first-player';await reopened.refresh()
  assert.deepEqual(reopened.read('lesson'),lesson)
  const imported={...empty(),lesson:{...lesson,courseId:courses[1].id}}
  delete imported.lesson.lastTry
  await reopened.importLegacy(imported)
  assert.deepEqual(reopened.read('lesson'),lesson)
  await reopened.importLegacy(imported,true)
  assert.deepEqual(reopened.read('lesson'),imported.lesson)
  assert.equal(await reopened.importLegacy({...imported,lesson:{...lesson,lastTry:'--'}},true),false)
  storage.setItem('knightwise.v1.lesson',JSON.stringify(lesson))
  assert.deepEqual(getLegacyState(storage).lesson,lesson)
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
  try {assert.deepEqual(legacySnapshot().lesson,lesson)} finally {
    if (descriptor) Object.defineProperty(globalThis,'localStorage',descriptor)
    else delete globalThis.localStorage
  }
})

for (const choice of ['local','remote']) test('choose the conflicting lesson while retaining both devices’ other progress, '+choice,async t=>{
  const s=server(), a=client(t,s), b=client(t,s), active=startJourney()
  const lesson=course=>({courseId:course.id,phase:'examples',exampleIndex:0,examples:[],turns:[],cursor:0})
  await Promise.all([a.start(),b.start()])
  a.save('lesson',lesson(courses[0]));a.save('profile',{...profile(1),completedLessons:[courses[0].id]})
  a.save('journey',active)
  await a.retry()
  b.save('lesson',lesson(courses[1]));b.save('profile',{...profile(1),completedLessons:[courses[1].id]})
  b.save('training',board('e4'));b.save('chaos',board('d4'))
  assert.equal(await b.retry(),false)
  assert.deepEqual(b.status().conflicts,['lesson'])
  assert.ok(await b.resolve(choice))
  assert.deepEqual(s.row().state.lesson,lesson(courses[choice==='local'?1:0]))
  assert.deepEqual(s.row().state.journey,active)
  assert.deepEqual(s.row().state.training,board('e4'))
  assert.deepEqual(s.row().state.chaos,board('d4'))
  assert.deepEqual(s.row().state.profile.completedLessons,[courses[0].id,courses[1].id])
})

test('guided play and comparisons resume across devices and completed chapters merge on import',async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await a.start()
  const journey=startJourney()
  playJourney(journey,'Bc4').intent='develop'
  a.save('journey',journey)
  a.save('profile',{...profile(1),completedChapters:['central-tension']})
  await a.retry()
  await b.start()
  const continued=b.read('journey')
  assert.deepEqual(continued,journey)
  beginJourneyReview(continued)
  compareJourney(continued,'Bc2')
  continued.turns[0].selectedSan=continued.turns[0].san
  b.save('journey',continued)
  await b.retry()
  await a.refresh()
  assert.deepEqual(a.read('journey'),continued)
  advanceJourney(continued)
  b.save('journey',continued)
  b.save('profile',{...profile(1),completedChapters:['central-tension','open-diagonal']})
  await b.retry()
  await a.refresh()
  assert.equal(a.read('journey').phase,'complete')
  const backup={...empty(),journey:startJourney('queenside-space'),
    profile:{...profile(1),completedChapters:['queenside-space']}}
  await a.importLegacy(backup)
  assert.deepEqual(s.row().state.journey,continued)
  assert.deepEqual(s.row().state.profile.completedChapters,['central-tension','open-diagonal','queenside-space'])
  await a.importLegacy(backup,true)
  assert.deepEqual(s.row().state.journey,backup.journey)
})

test('a damaged guided backup cannot replace a good session or prevent local profile recovery',async t=>{
  const s=server(), browser=client(t,s)
  await browser.start()
  const good=startJourney()
  browser.save('journey',good)
  await browser.retry()
  const invalid={...good,moves:['a5']}
  const incoming={...empty(),journey:invalid,profile:profile(10)}
  assert.equal(await browser.importLegacy(incoming,true),false)
  assert.deepEqual(s.row().state.journey,good)
  assert.equal(s.row().state.profile,null)
  const storage=new Memory()
  storage.setItem('knightwise.v1.journey',JSON.stringify(invalid))
  storage.setItem('knightwise.v1.profile',JSON.stringify(incoming.profile))
  assert.deepEqual(getLegacyState(storage),{...empty(),profile:incoming.profile})
})

for(const choice of ['local','remote']) test('conflicting guided sessions keep the chosen review, '+choice,async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await Promise.all([a.start(),b.start()])
  const first=startJourney(), second=startJourney('central-tension')
  a.save('journey',first)
  a.save('profile',{...profile(0),completedChapters:['open-diagonal']})
  await a.retry()
  b.save('journey',second)
  b.save('profile',{...profile(0),completedChapters:['central-tension']})
  assert.equal(await b.retry(),false)
  assert.deepEqual(b.status().conflicts,['journey'])
  assert.ok(await b.resolve(choice))
  assert.deepEqual(s.row().state.journey,choice==='local'?second:first)
  assert.deepEqual(s.row().state.profile.completedChapters,['open-diagonal','central-tension'])
})
test('fresh null server, atomic profile and board, and another device can resume',async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  assert.equal(await a.start(),true)
  assert.deepEqual(a.snapshot(),empty())
  assert.equal(s.requests.length,0)
  a.save('profile',profile(1)); a.save('training',board('e4'))
  assert.equal(await a.retry(),true)
  assert.equal(s.requests.length,1)
  await b.start()
  const game=b.read('training')
  assert.deepEqual(game.moves,['e4'])
  game.moves.push('e5')
  assert.deepEqual(b.read('training').moves,['e4'])
})
test('concurrent puzzle successes and practice on separate boards merge once',async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await Promise.all([a.start(),b.start()])
  a.save('profile',profile(2,['same','a']));a.save('training',board('e4'))
  await a.retry()
  b.save('profile',profile(3,['same','b']));b.save('chaos',board('d4'))
  await nextFrame()
  await b.retry()
  assert.equal(s.row().state.profile.moves,5)
  assert.equal(s.row().state.profile.xp,70)
  assert.deepEqual([...s.row().state.profile.solved].sort(),['a','b','same'])
  assert.deepEqual(s.row().state.training.moves,['e4'])
  assert.deepEqual(s.row().state.chaos.moves,['d4'])
})
for(const choice of ['local','remote']) test('conflicting game requires choice, '+choice,async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await Promise.all([a.start(),b.start()])
  a.save('training',board('e4'));await a.retry()
  b.save('training',board('d4'));b.save('chaos',board('b3'))
  assert.equal(await b.retry(),false)
  assert.deepEqual(b.status().conflicts,['training'])
  assert.deepEqual(s.row().state.training.moves,['e4'])
  assert.equal(await b.resolve(choice),true)
  assert.deepEqual(s.row().state.training.moves,[choice==='local'?'d4':'e4'])
  assert.deepEqual(s.row().state.chaos.moves,['b3'])
})
test('lost acknowledgment can be replayed after another device progresses',async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await a.start()
  s.loss=true
  a.save('profile',profile(1))
  assert.equal(await a.retry(),false)
  await b.start()
  b.save('profile',profile(2));b.save('chaos',board('c4'));await b.retry()
  assert.equal(await a.retry(),true)
  assert.equal(a.read('profile').moves,2)
  assert.equal(s.row().revision,2)
  assert.equal(s.requests[0].requestId,s.requests.at(-1).requestId)
})
test('old-origin import is conservative and replaying it grants no extra progress',async t=>{
  const s=server(), a=client(t,s)
  await a.start()
  a.save('profile',profile(2,['old']));a.save('training',board('e4'));await a.retry()
  const imported={profile:profile(3,['new']),training:board('d4'),chaos:board('a3')}
  assert.equal(await a.importLegacy(imported),true)
  const state=s.row().state, revision=s.row().revision
  assert.equal(state.profile.moves,3)
  assert.equal(state.profile.xp,46)
  assert.deepEqual(state.training.moves,['e4'])
  assert.deepEqual(state.chaos.moves,['a3'])
  await a.importLegacy(imported)
  assert.equal(s.row().revision,revision)
  assert.deepEqual(mergeLegacyState(state,imported,true).training,board('d4'))
})
test('account switch never sends the previous player’s board to the new account',async t=>{
  const s=server(), storage=new Memory(), a=client(t,s,{storage})
  storage.setItem('knightwise.v1.training',JSON.stringify(board('b3')))
  await a.start()
  s.online=false
  a.save('training',board('b3','e5'));await a.retry()
  s.account='other-player';s.online=true
  assert.equal(await a.refresh(),true)
  assert.equal(a.scope(),'other-player')
  assert.equal(s.row().state,null)
  assert.equal(a.read('training'),undefined)
  s.account='first-player'
  assert.equal(await a.refresh(),true)
  assert.deepEqual(s.row().state.training.moves,['b3','e5'])
})
test('closed offline tab can be recovered after browser restart while live tab retains its own draft',async t=>{
  const s=server(), storage=new Memory()
  const a=client(t,s,{storage});await a.start()
  s.online=false
  a.save('profile',profile(1));a.save('training',board('e4'));await a.retry()
  s.online=true
  const live=client(t,s,{storage});await live.start()
  assert.equal(live.read('training'),undefined)
  a.stop()
  await nextFrame()
  const reopened=client(t,s,{storage});await reopened.start()
  assert.deepEqual(s.row().state.training.moves,['e4'])
  assert.deepEqual(reopened.read('training').moves,['e4'])
  assert.equal(s.row().state.profile.moves,1)
  assert.equal([...storage.data.keys()].filter(k=>k.includes('.pending.')).length,0)
})
test('unchanged device defaults yield to a focus selected concurrently on first save',async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await Promise.all([a.start(),b.start()])
  a.save('profile',{...profile(0),focus:'tactics'});await a.retry()
  b.save('profile',profile(1));await b.retry()
  assert.equal(s.row().state.profile.focus,'tactics')
})
test('equal review totals from independent boards represent two practice moves',async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await Promise.all([a.start(),b.start()])
  a.save('profile',profile(1));a.save('training',board('e4'));await a.retry()
  b.save('profile',profile(1));b.save('chaos',board('d4'));await b.retry()
  assert.equal(s.row().state.profile.moves,2)
  assert.equal(s.row().state.profile.xp,4)
})

test('two devices resume the same daily and merge progress and rewards without duplication',async t=>{
  const s=server(), a=client(t,s), b=client(t,s)
  await a.start()
  const day='2026-11-29'
  const daily={day,steps:[['lesson','family-fork'],['lesson','second'],['wild','third']].map(([kind,lessonId])=>({kind,lessonId,moves:[],done:false}))}
  a.save('profile',{...profile(0),daily});await a.retry()
  await b.start()
  assert.deepEqual(b.read('profile').daily,daily)
  const first=a.read('profile'), second=b.read('profile')
  for (const target of [first,second]) {
    target.daily.steps[0].moves=['d5c7','e8d8','c7a8'];target.daily.steps[0].done=true
    target.solved=['family-fork'];target.xp=20
  }
  first.daily.steps[1].moves=['a1b1']
  second.rematchWins=['rematch-test']
  a.save('profile',first);await a.retry()
  b.save('profile',second);await b.retry()
  await a.refresh()
  const saved=a.read('profile')
  assert.equal(saved.xp,20)
  assert.deepEqual(saved.rematchWins,['rematch-test'])
  assert.deepEqual(saved.daily.steps[1].moves,['a1b1'])
  assert.deepEqual(saved.solved,['family-fork'])
  assert.equal(saved.daily.steps[0].done,true)
  assert.deepEqual(saved,b.read('profile'))
})
