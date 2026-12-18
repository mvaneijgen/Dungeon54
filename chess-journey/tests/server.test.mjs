import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs'
import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { progressService } from '../server/index.mjs'
import { Chess, START_FEN } from '../dist/rules.mjs'
import { courses,matchesLessonMove } from '../dist/lesson-courses.mjs'
import { startJourney, playJourney, beginJourneyReview, compareJourney, advanceJourney, reviewJourney } from '../dist/journey-session.mjs'
import {createProgressSync} from '../dist/progress-sync.mjs'
import {attemptCoached, startCoached} from '../dist/coached-path.mjs'

const origin = 'https://dungeon54.gorgon-luma.ts.net'
const login = 'Player@example.org'
const scope = createHash('sha256').update(login.toLowerCase()).digest('hex')
const snapshot = {
  profile: { xp: 20, solved: ['family-fork'], focus: 'tactics' },
  training: { fen: START_FEN, moves: ['e4', 'e5', 'Nf3', 'Nc6'], seed: 4 },
  chaos: null,
}
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'knightwise-store-'))
  const options = { database: join(dir, 'game.sqlite'), origin }
  let service = progressService(options)
  t.after(() => { service.close(); rmSync(dir, { recursive: true, force: true }) })
  return {
    seedPreviousRelease(state) {
      const db=new DatabaseSync(options.database)
      db.prepare('INSERT INTO progress(scope,revision,state) VALUES(?,1,?)').run(scope,JSON.stringify(state))
      db.close()
    },
    restart() { service.close(); service = progressService(options) },
    async request(method = 'GET', body, headers = {}, path = 'progress') {
      const content = typeof body === 'string' ? body : JSON.stringify(body)
      const req = Readable.from(content === undefined ? [] : [Buffer.from(content)])
      req.url = '/chess-journey/api/' + path
      req.method = method
      req.headers = { 'tailscale-user-login': login, origin, 'content-type': 'application/json', ...headers }
      const result = { headers: {} }
      await service.handle(req, {
        setHeader(key, value) { result.headers[key] = value },
        writeHead(status, moreHeaders) { result.status = status; Object.assign(result.headers, moreHeaders) },
        end(data) { result.body = result.headers['Content-Type'].startsWith('application/json') ? JSON.parse(data) : data },
      })
      return result
    },
  }
}

test('coached path resumes after restart and survives saves and retries from older clients',async t=>{
  const app=fixture(t), coached=startCoached('answer-the-threat'), journey=startJourney()
  assert.ok(attemptCoached(coached,'h3'))
  assert.equal(coached.phase,'question')
  const state={...snapshot,journey,coached}
  assert.equal((await app.request('PUT',{scope,revision:0,state})).status,200)
  app.restart()
  assert.deepEqual((await app.request()).body.state,state)
  const older={scope,revision:1,requestId:'old-coached-client',journeyVersion:2,state:{...snapshot,profile:{xp:81}}}
  const saved=await app.request('PUT',older)
  assert.equal(saved.status,200)
  assert.deepEqual(saved.body.state,{...state,profile:{xp:81}})
  assert.deepEqual((await app.request('PUT',older)).body,saved.body)
  assert.equal((await app.request('GET',undefined,{'tailscale-user-login':'other@example.org'})).body.state,null)
  const invalid={...state,coached:{...coached,moves:['--']}}
  assert.equal((await app.request('PUT',{scope,revision:2,state:invalid})).status,400)
  assert.deepEqual((await app.request()).body.state,saved.body.state)
})

test('lesson saves retain wrong tries, actual replies, review cursor and legacy progress across restarts',async t=>{
  const app=fixture(t), course=courses[0]
  const initial={courseId:course.id,phase:'examples',exampleIndex:0,examples:[],turns:[],cursor:0}
  const first=new Chess(course.examples[0].fen)
  const wrong=first.moves().find(san=>!matchesLessonMove(course.id,first,san))
  assert.ok(wrong)
  const lesson={...initial,lastTry:wrong}, journey=startJourney()
  const state={...snapshot,journey,lesson,profile:{...snapshot.profile,completedLessons:[courses[1].id]}}
  assert.equal((await app.request('PUT',{scope,revision:0,state})).status,200)
  app.restart()
  assert.deepEqual((await app.request()).body.state,state)
  const old={scope,revision:1,requestId:'old-lesson-client',journeyVersion:2,state:snapshot}
  const legacy=await app.request('PUT',old)
  assert.deepEqual(legacy.body.state,state)
  assert.deepEqual((await app.request('PUT',old)).body,legacy.body)
  const exchange=(board,san)=>{
    board.move(san)
    const reply=board.isGameOver()?null:board.moves()[0]
    if(reply) board.move(reply)
    return {san,reply}
  }
  const examples=course.examples.map(ex=>exchange(new Chess(ex.fen),ex.best))
  const board=new Chess(course.fen)
  const turns=Array.from({length:2},()=>exchange(board,board.moves().find(move=>!move.includes('#'))))
  const review={...initial,phase:'review',cursor:1,exampleIndex:examples.length-1,examples,turns,reviewCourseId:courses[1].id}
  const updated={...state,lesson:review,profile:{...snapshot.profile,completedLessons:[course.id]}}
  assert.equal((await app.request('PUT',{revision:2,state:updated})).status,200)
  app.restart()
  const saved=(await app.request()).body.state
  assert.deepEqual(saved.lesson,review)
  assert.deepEqual(saved.profile.completedLessons,[courses[1].id,course.id])
  assert.deepEqual((await app.request('GET',undefined,{'tailscale-user-login':'someone-else'})).body.state,null)
  for(const invalid of [
    {...lesson,lastTry:course.examples[0].best}, {...lesson,lastTry:'--'}, {...initial,courseId:'missing'},
    {...review,cursor:2}, {...review,turns:[{san:'--',reply:null},turns[1]]}, {...review,lastTry:wrong},
    {...review,reviewCourseId:'unknown'}, {...review,phase:'game',cursor:0}, {...initial,reviewCourseId:course.id},
    {...review,turns:[{...turns[0],reply:'--'},turns[1]]}, {...review,examples:[]},
    {...initial,examples:[{san:wrong,reply:null}]},
  ]) assert.equal((await app.request('PUT',{revision:3,state:{...saved,lesson:invalid}})).status,400)
  for(const completedLessons of [[course.id,course.id],['missing']]) {
    assert.equal((await app.request('PUT',{revision:3,state:{...saved,profile:{completedLessons}}})).status,400)
  }
  const body=new URLSearchParams({state:JSON.stringify(saved)}).toString()
  const transfer=await app.request('POST',body,{'content-type':'application/x-www-form-urlencoded'},'transfer')
  assert.equal(transfer.status,200)
  const payload=transfer.body.match(/atob\('([^']+)'\)/)[1]
  assert.deepEqual(JSON.parse(Buffer.from(payload,'base64')).state,saved)
  assert.deepEqual((await app.request()).body.state,saved)
  const completed={...saved,lesson:{...review,phase:'complete'}}
  assert.deepEqual((await app.request('PUT',{revision:3,state:completed})).body.state,completed)
  const originalReview={...review}
  delete originalReview.reviewCourseId
  assert.deepEqual((await app.request('PUT',{revision:4,state:{...saved,lesson:originalReview}})).body.state.lesson,originalReview)
})

test('notebook separates games by account, merges stale experiments, and keeps both completed branches',async t=>{
  const app=fixture(t), s=startJourney(), other={'tailscale-user-login':'someone@example.org'}
  playJourney(s,'Ba4'); beginJourneyReview(s); advanceJourney(s)
  const path='notebook/'+s.id
  const first=await app.request('PUT',{scope,revision:0,session:s},{},path)
  assert.equal(first.status,200)
  assert.equal(first.body.revision,1)
  assert.equal((await app.request('PUT',{scope,revision:0,session:s},{},path)).body.revision,1)
  assert.equal((await app.request('GET',undefined,{},'notebook')).body.entries[0].turns,1)
  assert.equal((await app.request('GET',undefined,other,path)).status,404)
  assert.equal((await app.request('PUT',{scope,revision:1,session:s},other,path)).status,409)
  const a=structuredClone(s), b=structuredClone(s)
  reviewJourney(a,0);reviewJourney(b,0)
  compareJourney(a,'Bc4');compareJourney(b,'Bc2')
  a.turns[0].intent='protect'; b.turns[0].intent='attack'
  a.turns[0].expectedReply=s.turns[0].reply
  a.turns[0].selectedSan='Bc4'; b.turns[0].selectedSan='Bc2'
  assert.equal((await app.request('PUT',{scope,revision:1,session:a},{},path)).status,200)
  const both=await app.request('PUT',{scope,revision:1,session:b},{},path)
  assert.equal(both.body.session.turns[0].intent,'protect')
  assert.equal(both.body.session.turns[0].selectedSan,'Bc4')
  assert.equal(both.body.session.turns[0].expectedReply,s.turns[0].reply)
  assert.deepEqual(both.body.session.turns[0].attempts.map(t=>t.san),['Bc4','Bc2'])
  const branch=startJourney();branch.id=s.id
  playJourney(branch,'Bc2');beginJourneyReview(branch);advanceJourney(branch)
  const fork=await app.request('PUT',{scope,revision:0,session:branch},{},path)
  assert.notEqual(fork.body.session.id,s.id)
  assert.deepEqual((await app.request('PUT',{scope,revision:0,session:branch},{},path)).body,fork.body)
  for (const game of [s,branch]) await app.request('PUT',{revision:game===s?0:1,state:{...snapshot,journey:game}})
  app.restart()
  assert.equal((await app.request('GET',undefined,{},'notebook')).body.entries.length,2)
  assert.deepEqual((await app.request('GET',undefined,{},path)).body,both.body)
  assert.deepEqual((await app.request('GET',undefined,other,'notebook')).body.entries,[])
})

test('local-only and reconnected devices preserve old games while new live sessions run',async t=>{
  class Memory {
    values=new Map()
    get length(){return this.values.size}
    key(i){return [...this.values.keys()][i]}
    getItem(k){return this.values.get(k) ?? null}
    setItem(k,v){this.values.set(k,v)}
    removeItem(k){this.values.delete(k)}
  }
  const app=fixture(t), storage=new Memory()
  let online=true
  const connect=(local=storage,url='/chess-journey/api/progress')=>{
    const c=createProgressSync({storage:local,session:new Memory(),url,fetcher:async(u,options)=>{
      if (!online) throw Error('Offline')
      const res=await app.request(options.method,options.body,{},u.split('/api/')[1])
      return {ok:res.status===200,status:res.status,json:async()=>res.body}
    }})
    t.after(()=>c.stop())
    return c
  }
  const first=connect(), s=startJourney()
  playJourney(s,'Ba4');beginJourneyReview(s);advanceJourney(s)
  const local=connect(new Memory(),null);await local.start()
  local.save('journey',s)
  local.save('journey',startJourney())
  assert.equal((await local.notebookList())[0].id,s.id)
  await first.start()
  online=false
  assert.equal(await first.notebookSave(s),false)
  assert.equal((await first.notebookList())[0].id,s.id)
  assert.ok(first.notebookOffline())
  assert.equal(first.notebookVolatile(),false)
  first.stop()
  online=true
  const second=connect()
  await second.start()
  const active=startJourney('central-tension','long')
  second.save('journey',active);await second.retry()
  assert.equal((await second.notebookList())[0].id,s.id)
  const visitor=connect(new Memory())
  await visitor.start()
  const archive=await visitor.notebookOpen(s.id)
  reviewJourney(archive,0);compareJourney(archive,'Bc2')
  assert.equal(await visitor.notebookSave(archive),true)
  assert.deepEqual(visitor.read('journey'),active)
  assert.equal((await second.notebookOpen(s.id)).turns[0].attempts[0].san,'Bc2')
})

test('prior-release completion survives immediate replacement; archive index paginates independently of progress',async t=>{
  const app=fixture(t), completed=startJourney()
  delete completed.mode
  playJourney(completed,'Ba4'); beginJourneyReview(completed); advanceJourney(completed)
  app.seedPreviousRelease({...snapshot,journey:completed})
  const active=startJourney('castle-before-the-storm','long')
  const original={...snapshot,journey:active}
  assert.equal((await app.request('PUT',{revision:1,state:original,journeyVersion:2})).status,200)
  assert.deepEqual((await app.request('PUT',{revision:2,state:{...snapshot,journey:startJourney()}})).body.state.journey,active)
  assert.equal((await app.request('GET',undefined,{},'notebook')).body.entries[0].id,completed.id)
  for(let i=0;i<52;i++) {
    const session={...completed,id:crypto.randomUUID()}
    assert.equal((await app.request('PUT',{scope,revision:0,session},{},'notebook/'+session.id)).status,200)
  }
  const first=(await app.request('GET',undefined,{},'notebook')).body
  assert.equal(first.entries.length,50)
  const last=(await app.request('GET',undefined,{},'notebook?before='+first.next)).body
  assert.equal(last.entries.length,3)
  assert.equal(last.next,null)
  assert.equal(new Set([...first.entries,...last.entries].map(e=>e.id)).size,53)
  assert.deepEqual((await app.request()).body.state,original)
})

test('server package boots with only the files from its Docker COPY list',t=>{
  const root=new URL('../',import.meta.url), dir=mkdtempSync(join(tmpdir(),'knightwise-image-'))
  t.after(()=>rmSync(dir,{force:true,recursive:true}))
  const dockerfile=readFileSync(new URL('server/Dockerfile',root),'utf8')
  const ignores=readFileSync(new URL('.dockerignore',root),'utf8').split('\n')
  const working=join(dir,'server')
  for(const line of dockerfile.split('\n').filter(line=>line.startsWith('COPY '))) {
    const parts=line.slice(5).split(' '), target=parts.pop()
    const destination=target==='./'?working:join(dir,target.slice('/app/'.length))
    mkdirSync(destination,{recursive:true})
    for(const path of parts) {
      assert.ok(ignores.includes('!'+path),path+' must be included in build context')
      copyFileSync(new URL(path,root),join(destination,path.split('/').at(-1)))
    }
  }
  execFileSync(process.execPath,['--input-type=module','-e',
    "import {progressService} from './index.mjs'; const s=progressService({database:':memory:',origin:'http://localhost'});s.close()"],
    {cwd:working})
})

test('guided reviews persist by account and survive saves and retries from an older browser', async t => {
  const app = fixture(t)
  const journey = startJourney()
  playJourney(journey,'Ba4').intent = 'attack'
  beginJourneyReview(journey)
  compareJourney(journey,'Bc2')
  journey.turns[0].selectedSan = 'Bc2'
  const savedProfile = {...snapshot.profile, completedChapters:['central-tension']}
  const state = {...snapshot, profile:savedProfile, journey}
  assert.equal((await app.request('PUT',{revision:0,state})).status,200)
  app.restart()
  assert.deepEqual((await app.request()).body.state,state)
  const legacy = {scope,revision:1,requestId:'older-tab',state:{...snapshot,profile:{...snapshot.profile,xp:24}}}
  const applied = await app.request('PUT',legacy)
  assert.deepEqual(applied.body.state.journey,journey)
  assert.deepEqual(applied.body.state.profile,{...savedProfile,xp:24})
  assert.deepEqual((await app.request('PUT',legacy)).body,applied.body)
  assert.equal((await app.request('GET',undefined,{'tailscale-user-login':'another-player'})).body.state,null)
  const turn = journey.turns[0]
  const illegalMove = {...journey,turns:[{...turn,san:'a5'}],moves:['a5',turn.reply]}
  for (const invalid of [
    {...journey,phase:'done'}, {...journey,cursor:1}, {...journey,moves:[]}, {...journey,startId:'missing'},
    illegalMove, {...journey,turns:[{...turn,reply:null}],moves:[turn.san]},
    {...journey,turns:[{...turn,reply:'--'}],moves:[turn.san,'--']},
    {...journey,turns:[{...turn,before:START_FEN}]}, {...journey,turns:[{...turn,attempts:[{san:'invalid'}]}]},
    {...journey,turns:[{...turn,assessment:{...turn.assessment,alternative:'a5'}}]},
    {...journey,turns:[{...turn,selectedSan:'Bc4'}]},
    {...journey,turns:[{...turn,attempts:[{...turn.attempts[0],reply:'b2'}]}]},
    {...journey,turns:[{...turn,attempts:Array(240).fill(turn.attempts[0])}]},
  ]) {
    assert.equal((await app.request('PUT',{revision:2,state:{...state,journey:invalid}})).status,400)
  }
  const malformedBackup = new URLSearchParams({state:JSON.stringify({...state,journey:illegalMove})}).toString()
  assert.equal((await app.request('POST',malformedBackup,{'content-type':'application/x-www-form-urlencoded'},'transfer')).status,400)
  for (const ids of [['none'],['central-tension','central-tension']]) {
    assert.equal((await app.request('PUT',{revision:2,state:{...state,profile:{completedChapters:ids}}})).status,400)
  }
  assert.deepEqual((await app.request()).body.state,applied.body.state)
  const olderChapters = {...snapshot,profile:{...snapshot.profile,completedChapters:['queenside-space']}}
  const originalSelected = {...journey,turns:[{...turn,selectedSan:turn.san}]}
  const united = await app.request('PUT',{revision:2,state:{...olderChapters,journey:originalSelected}})
  assert.deepEqual(united.body.state.profile.completedChapters,['central-tension','queenside-space'])
  assert.equal(united.body.state.journey.turns[0].selectedSan,turn.san)
})

test('people get separate durable progress; simultaneous writes and lost acknowledgements preserve revisions', async t => {
  const app = fixture(t)
  const first = { revision: 0, scope, state: snapshot, requestId: 'first' }
  assert.deepEqual((await app.request()).body, { revision: 0, state: null, scope })
  assert.equal((await app.request('PUT', first)).body.revision, 1)
  const writes = [22, 24].map(xp => ({ scope, revision: 1, requestId: 'save-' + xp, state: { ...snapshot, profile: { ...snapshot.profile, xp } } }))
  const results = await Promise.all(writes.map(body => app.request('PUT', body)))
  assert.deepEqual(results.map(x => x.status).sort(), [200, 409])
  const winner = results.find(x => x.status === 200).body
  const rejected = results.find(x => x.status === 409).body
  assert.deepEqual(rejected.state, winner.state)
  assert.equal(rejected.revision, 2)
  app.restart()
  assert.deepEqual((await app.request('GET', undefined, {'tailscale-user-login': login.toLowerCase()})).body, rejected)
  const retry = await app.request('PUT', first)
  assert.deepEqual(retry.body, { ...rejected, appliedRevision: 1 })
  assert.equal(retry.status, 200)
  assert.equal((await app.request('PUT', { ...first, state: writes[0].state })).status, 409)
  const other = { 'tailscale-user-login': 'other@example.org' }
  const isolated = await app.request('GET', undefined, other)
  assert.equal(isolated.body.state, null)
  assert.notEqual(isolated.body.scope, scope)
  assert.equal((await app.request('PUT', first, other)).status, 409)
  assert.equal((await app.request('GET', undefined, other)).body.state, null)
})

test('access, write origin, type, snapshot format and body size are checked before any save', async t => {
  const { request } = fixture(t)
  const body = { state: snapshot, revision: 0 }
  assert.equal((await request('GET', undefined, {'tailscale-user-login': ''}, 'health')).status, 200)
  assert.equal((await request('GET', undefined, {'tailscale-user-login': ''})).status, 401)
  assert.equal((await request('PUT', body, {origin: ''})).status, 403)
  assert.equal((await request('PUT', body, {origin: 'https://another.example'})).status, 403)
  assert.equal((await request('PUT', body, {'content-type': 'text/plain'})).status, 415)
  assert.equal((await request('PUT', '[')).status, 400)
  assert.equal((await request('PUT', { ...body, revision: -1 })).status, 400)
  assert.equal((await request('PUT', { ...body, state: { ...snapshot, profile: { xp: 'not a number' } } })).status, 400)
  assert.equal((await request('PUT', { ...body, state: { ...snapshot, training: { ...snapshot.training, seed: 10 } } })).status, 400)
  assert.equal((await request('PUT', { ...body, state: { ...snapshot, training: { ...snapshot.training, fen: '8/8' } } })).status, 400)
  assert.equal((await request('PUT', { ...body, state: { ...snapshot, training: { ...snapshot.training, moves: ['invalid'] } } })).status, 400)
  assert.equal((await request('PUT', 'x'.repeat(2 * 1024 * 1024 + 1))).status, 413)
  assert.equal((await request('GET', undefined, {}, 'other')).status, 404)
  const fresh = await request()
  assert.equal(fresh.body.revision, 0)
  assert.match(fresh.headers['Cache-Control'], /private, no-store/)
})

test('migration stages only the authenticated account’s snapshot for the allowed source pages', async t => {
  const { request } = fixture(t)
  const tricky = { san: 'Nf3', grade: 'good', title: 'Reviewed', text: 'A move ♞ </script> & a reply', alternative: null }
  const state = { ...snapshot, profile: { ...snapshot.profile, recent: [tricky] } }
  const body = new URLSearchParams({ state: JSON.stringify(state) }).toString()
  const headers = { 'content-type': 'application/x-www-form-urlencoded' }
  for (const source of ['http://127.0.0.1:3333', 'http://localhost:3333', 'https://knightwise-chess-club.studioalloy.chatgpt.site', origin]) {
    const response = await request('POST', body, { ...headers, origin: source }, 'transfer')
    assert.equal(response.status, 200)
    assert.doesNotMatch(response.body, /A move/)
    const payload = response.body.match(/atob\('([^']+)'\)/)[1]
    assert.deepEqual(JSON.parse(Buffer.from(payload, 'base64').toString('utf8')), { scope, state })
    assert.match(response.headers['Content-Security-Policy'], /frame-ancestors 'none'/)
    assert.match(response.headers['Cache-Control'], /no-store/)
  }
  assert.equal((await request('POST', body, { ...headers, origin: 'https://other.example' }, 'transfer')).status, 403)
  assert.equal((await request('POST', body, { ...headers, 'tailscale-user-login': '' }, 'transfer')).status, 401)
  assert.equal((await request('POST', body, {}, 'transfer')).status, 415)
  assert.equal((await request('POST', 'state=null', headers, 'transfer')).status, 400)
  assert.equal((await request('POST', body + '&extra=x', headers, 'transfer')).status, 400)
  assert.equal((await request()).body.revision, 0)
})

test('server accepts an older profile and persists personal positions and daily step history',async t=>{
  const app=fixture(t)
  assert.equal((await app.request('PUT',{revision:0,state:snapshot})).status,200)
  const day='2026-11-29', id='rematch-7tz'
  const entry={id,day,fen:START_FEN,san:'a4',alternative:'e4',category:'Captures',text:'Compare the replies.',replySan:'e5'}
  const daily={day,steps:[
    {kind:'rematch',lessonId:id,moves:['e2e4','e7e5'],done:true,rematch:entry},
    {kind:'lesson',lessonId:'long-diagonal',moves:[],done:false},
    {kind:'wild',lessonId:'the-knight-shift',moves:[],done:false},
  ]}
  const state={...snapshot,profile:{...snapshot.profile,daily,rematches:[entry],practiceDays:[],rematchWins:[id]}}
  assert.equal((await app.request('PUT',{revision:1,state})).status,200)
  app.restart()
  assert.deepEqual((await app.request()).body.state,state)
  daily.steps[1].moves=['e9e8']
  assert.equal((await app.request('PUT',{revision:2,state})).status,400)
})

test('legacy client writes retain the newer spaced rematch schedule and furthest drill line',async t=>{
  const app=fixture(t), ids=Array.from({length:3},()=>crypto.randomUUID())
  const entry={id:'rematch-ab',day:'2026-11-29',fen:START_FEN,san:'a4',alternative:'e4',category:'Captures',text:'Watch Black’s reply.'}
  const saved={...entry,sourceSession:ids[0],laterSessions:[ids[1]],followupLessonId:'second',followupMoves:['e2e4','e7e5']}
  const state=rematch=>({...snapshot,profile:{...snapshot.profile,rematches:[rematch]}})
  assert.equal((await app.request('PUT',{revision:0,state:state(saved)})).status,200)
  const updated=await app.request('PUT',{revision:1,state:state({...entry,laterSessions:[ids[2]],followupLessonId:'second',followupMoves:[]})})
  assert.deepEqual(updated.body.state.profile.rematches[0],{...saved,laterSessions:ids.slice(1)})
  assert.deepEqual((await app.request('PUT',{revision:2,state:state(entry)})).body.state.profile.rematches,updated.body.state.profile.rematches)
  assert.equal((await app.request('PUT',{revision:3,state:state({...saved,laterSessions:[ids[0]]})})).status,400)
})
