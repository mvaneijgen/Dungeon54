import { validJourney } from './journey-validation.mjs'
import { validLesson } from './lesson-validation.mjs'
import { validCoached } from './coached-path.mjs'
import { mergeRematchSchedule } from './notebook-record.mjs'
import { createNotebook } from './notebook-sync.mjs'

const requiredFields = ['profile', 'training', 'chaos']
const fields = [...requiredFields, 'journey', 'lesson', 'coached']
const rounds = ['training', 'chaos', 'journey', 'lesson', 'coached']
const prefix = 'knightwise.sync.v2.'
const legacyPrefix = 'knightwise.v1.'
const empty = () => ({ profile: null, training: null, chaos: null })
const copy = value => value == null ? value : structuredClone(value)
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const count = value => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
const union = (a=[], b=[]) => [...new Set([...a,...b])]
const notes = (a=[], b=[]) => {
  const seen = new Set()
  return [...a,...b].filter(note => {
    const key = JSON.stringify([note.san, note.title, note.text, note.grade, note.alternative ?? null])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).slice(0,30)
}
function equal(a,b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]))
}
function snapshotOf(value) {
  const state=Object.fromEntries(requiredFields.map(key=>[key, object(value?.[key]) ? copy(value[key]) : null]))
  if (validJourney(value?.journey)) state.journey=copy(value.journey)
  if (validLesson(value?.lesson)) state.lesson=copy(value.lesson)
  if (value?.coached && validCoached(value.coached)) state.coached=copy(value.coached)
  return state
}
function readStored(storage,key) {
  try { return JSON.parse(storage?.getItem(key)) ?? null } catch { return null }
}
function writeStored(storage,key,value) {
  try {
    if (value == null) storage?.removeItem(key)
    else storage?.setItem(key,JSON.stringify(value))
    return !!storage
  } catch { return false }
}
function browserStorage(type) { try { return globalThis[type] } catch { return null } }
const id = () => globalThis.crypto.randomUUID()
export function getLegacyState(storage = browserStorage('localStorage')) {
  return snapshotOf(Object.fromEntries(fields.map(key=>[key,readStored(storage,legacyPrefix+key)])))
}
function hasProgress(state) { return fields.some(key=>state[key] != null) }

function mergePractice(merged, local, remote, base) {
  if (local.completedChapters || remote.completedChapters) merged.completedChapters = union(remote.completedChapters,local.completedChapters)
  if (local.completedLessons || remote.completedLessons) merged.completedLessons = union(remote.completedLessons,local.completedLessons)
  if (local.rematches || remote.rematches) {
    const entries = new Map()
    for (const item of [...(remote.rematches || []), ...(local.rematches || [])]) {
      entries.set(item.id,mergeRematchSchedule(entries.get(item.id),{...entries.get(item.id),...item}))
    }
    merged.rematches = [...entries.values()].sort((a,b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id)).slice(0,40)
  }
  if (local.rematchWins || remote.rematchWins) merged.rematchWins = union(remote.rematchWins,local.rematchWins)
  if (local.practiceDays || remote.practiceDays) merged.practiceDays = union(remote.practiceDays,local.practiceDays).sort()
  let current = local.daily, saved = remote.daily
  if (current && saved && current.day === saved.day && base?.daily?.day === saved.day) {
    const plan = daily => daily.steps.map(step => step.lessonId)
    if (equal(plan(saved),plan(base.daily)) && !equal(plan(current),plan(base.daily))) {
      const updated = current
      current = saved
      saved = updated
    }
  }
  if (!current || !saved || current.day !== saved.day) {
    if (current || saved) merged.daily = copy(!saved || (current && current.day > saved.day) ? current : saved)
    return
  }
  // The first saved daily owns its three lessons. Each later device can
  // contribute its furthest valid line for a shared lesson in that daily.
  merged.daily = {day:saved.day,steps:saved.steps.map((step,i) => {
    const candidate = current.steps[i]
    if (step.lessonId !== candidate.lessonId || step.kind !== candidate.kind) return copy(step)
    const best = step.done !== candidate.done ? (candidate.done ? candidate : step) :
      candidate.moves.length > step.moves.length ? candidate : step
    const result = copy(best)
    if (result.rematch) {
      const reply = candidate.rematch.replySan || step.rematch.replySan
      if (reply) result.rematch.replySan = reply
    }
    return result
  })}
}
// Old exports have no common revision. Conservatively retain overlapping totals
// and count each independently identifiable solved puzzle exactly once.
export function mergeLegacyState(current,incoming,preferLocalBoards=false) {
  const merged=snapshotOf(current), legacy=snapshotOf(incoming)
  for (const key of rounds) if (legacy[key] && (preferLocalBoards || !merged[key])) merged[key]=legacy[key]
  const a=merged.profile, b=legacy.profile
  if (!a || !b) { merged.profile=a||b; return merged }
  const solved=union(a.solved,b.solved)
  const otherXP=p=>Math.max(0,count(p.xp)-20*(p.solved?.length||0))
  merged.profile={...b,...a,solved,visitedDays:union(a.visitedDays,b.visitedDays).sort(),
    recent:notes(a.recent,b.recent),xp:20*solved.length+Math.max(otherXP(a),otherXP(b))}
  for(const key of ['moves','mistakes','games','wins']) merged.profile[key]=Math.max(count(a[key]),count(b[key]))
  mergePractice(merged.profile,b,a)
  return merged
}
function mergeProfile(base, local, remote, independentRounds) {
  if (equal(local,base) || (!independentRounds && equal(local,remote))) return copy(remote)
  if (equal(remote,base)) return copy(local)
  if (!local || !remote) return copy(local || remote)
  const merged={...remote}
  for (const key of ['focus','sound','motion']) {
    const original=base?.[key] ?? (key==='focus'?'all':true)
    if (Object.hasOwn(local,key) && local[key] !== original) merged[key]=local[key]
  }
  for (const key of ['moves','mistakes','xp','games','wins']) {
    merged[key]=count(remote[key])+Math.max(0,count(local[key])-count(base?.[key]))
  }
  const duplicates=(local.solved||[]).filter(id=>!base?.solved?.includes(id) && remote.solved?.includes(id))
  merged.xp=Math.max(count(local.xp),count(remote.xp),merged.xp-20*duplicates.length)
  merged.solved=union(remote.solved,local.solved)
  merged.visitedDays=union(remote.visitedDays,local.visitedDays).sort()
  const added=(local.recent||[]).filter(note=>!(base?.recent||[]).some(old=>equal(note,old)))
  merged.recent=notes(added,remote.recent)
  mergePractice(merged,local,remote,base)
  return merged
}
function mergeChanges(base,local,remote,unresolved) {
  const independentRounds=rounds.some(key=>!equal(local[key],base[key]) && equal(remote[key],base[key])) &&
    rounds.some(key=>!equal(remote[key],base[key]) && equal(local[key],base[key]))
  const state={profile:mergeProfile(base.profile,local.profile,remote.profile,independentRounds)}
  const conflicts=[]
  for (const key of rounds) {
    if (!requiredFields.includes(key) && !local[key] && !remote[key]) continue
    const remoteChanged=!equal(remote[key],base[key])
    const localChanged=!equal(local[key],base[key])
    if (!equal(local[key],remote[key]) && (unresolved.includes(key) || (localChanged && remoteChanged))) {
      conflicts.push(key)
      state[key]=copy(local[key])
    } else state[key]=copy(localChanged ? local[key] : remote[key])
  }
  return {state,conflicts}
}
function envelope(packet) {
  if (packet?.revision===0 && packet.state===null) packet={...packet,state:empty()}
  if (!packet || typeof packet.scope!=='string' || !packet.scope ||
    !Number.isSafeInteger(packet.revision) || packet.revision<0 ||
    !object(packet.state) || !requiredFields.every(key=>Object.hasOwn(packet.state,key) && (packet.state[key]===null || object(packet.state[key]))) ||
    (packet.state.journey != null && !object(packet.state.journey)) || (packet.state.lesson != null && !validLesson(packet.state.lesson)) ||
    (packet.state.coached != null && !validCoached(packet.state.coached))) {
    throw Error('The server returned an unreadable save.')
  }
  return {...packet,state:snapshotOf(packet.state)}
}
const messages={
  loading:'Loading server progress…', saved:'Saved on Dungeon54', saving:'Saving to Dungeon54…',
  offline:'Server unavailable. Changes are waiting on this device.',
  conflict:'This game also changed on another device. Choose which board to keep.',
  local:'Saved in this browser',
}
export function createProgressSync({url,onState=()=>{},onStatus=()=>{},storage=browserStorage('localStorage'),
  session=browserStorage('sessionStorage'),locks=globalThis.navigator?.locks,fetcher=(...args)=>fetch(...args)}={}) {
  let scope=null, revision=0, base=empty(), work=url?empty():getLegacyState(storage)
  const notebook=createNotebook({url,fetcher,storage,scope:()=>scope,current:()=>work.journey})
  let pending=null, conflicts=[], legacyClaim=false, active=false, busy=null, wantGet=false, retryTimer=null
  let status={kind:'loading',message:messages.loading,conflicts:[]}
  let stopped=false, initial=true, journalSaved=true
  const sessionKey=prefix+'tab'
  let tabId=readStored(session,sessionKey) || id(), writer=tabId, releaseTab=null, releaseOrphan=null
  writeStored(session,sessionKey,tabId)
  // Each tab owns its pending journal. A surviving tab's draft must never
  // be cleared when another tab confirms its own request.
  const scopePrefix=()=>prefix+'pending.'+encodeURIComponent(scope)+'.'
  const journalKey=()=>scopePrefix()+writer
  const ownerKey=prefix+'legacy-owner'
  const storageDraft=prefix+'unverified.'+tabId
  if (url) work=snapshotOf(readStored(session,storageDraft))
  // Web Locks are origin-wide and released when the page closes, including a
  // crashed tab. Only an abandoned journal may be replayed by another tab.
  async function claim(writerId) {
    if (!locks) return null
    let release
    const held=new Promise(resolve=>{release=resolve})
    return new Promise(resolve=>{
      locks.request(prefix+'writer.'+writerId,{ifAvailable:true},lock=>{
        resolve(lock ? release : null)
        if(lock) return held
      }).catch(()=>resolve(null))
    })
  }
  function finishOrphan() {
    releaseOrphan?.();releaseOrphan=null;writer=tabId
  }
  function updateStatus(kind,message=messages[kind]) {
    if (kind==='offline' && !journalSaved) message='Keep this tab open. Changes are waiting for a connection and browser storage is unavailable.'
    const next={kind,message,conflicts:[...conflicts]}
    if (!equal(next,status) || initial) {status=next;onStatus(copy(next))}
  }
  function remember() {
    if (!url) return
    if (!scope) {journalSaved=writeStored(session,storageDraft,hasProgress(work)?work:null);return}
    const dirty=pending || conflicts.length || legacyClaim || !equal(base,work)
    journalSaved=writeStored(storage,journalKey(),dirty?{revision,base,work,pending,conflicts,legacyClaim}:null)
  }
  function notify(previous) {
    if (!equal(previous,work) || initial) onState(copy(work))
  }
  function rebase(packet,anchor=base) {
    const previous=work
    const result=mergeChanges(anchor,work,packet.state,conflicts)
    work=result.state; conflicts=result.conflicts
    revision=packet.revision; base=packet.state
    remember();notify(previous)
  }
  function settleLegacy() {
    if (legacyClaim && equal(work,base)) {
      writeStored(storage,ownerKey,{scope,done:true})
      legacyClaim=false;remember()
    }
  }
  function restoreJournal(packet) {
    const cached=readStored(storage,journalKey())
    if (cached && Number.isSafeInteger(cached.revision) && object(cached.work) && object(cached.base)) {
      revision=cached.revision;base=snapshotOf(cached.base);work=snapshotOf(cached.work)
      pending=cached.pending;conflicts=(cached.conflicts||[]).filter(key=>rounds.includes(key));legacyClaim=!!cached.legacyClaim
      if (pending?.state?.journey && !validJourney(pending.state.journey)) pending=null
      if (pending?.state?.lesson && !validLesson(pending.state.lesson)) pending=null
      if (pending?.state?.coached && !validCoached(pending.state.coached)) pending=null
    }
    if (!pending && cached) {
      const result=mergeChanges(base,work,packet.state,conflicts)
      work=result.state;conflicts=result.conflicts;revision=packet.revision;base=packet.state
    }
  }
  async function recoverClosedTab() {
    if (!storage || !locks) return false
    const stem=scopePrefix()
    let keys=[]
    try {for(let i=0;i<storage.length;i++) keys.push(storage.key(i))} catch {return false}
    for(const key of keys) {
      if (!key?.startsWith(stem) || key===journalKey()) continue
      const abandoned=key.slice(stem.length)
      const release=await claim(abandoned)
      if (!release) continue
      if (stopped || pending || !equal(base,work) || !readStored(storage,key)) {release();continue}
      const previous=work
      writer=abandoned;releaseOrphan=release
      restoreJournal({scope,revision,state:base})
      remember();notify(previous)
      return true
    }
    return false
  }
  function adopt(packet) {
    const previous=work, first=!scope
    const anonymous=first ? work : empty()
    // Unsaved work from another account stays in that account's journal.
    finishOrphan()
    scope=packet.scope;revision=packet.revision;base=packet.state;work=copy(base)
    void notebook.flush()
    pending=null;conflicts=[];legacyClaim=false
    restoreJournal(packet)
    if (first && hasProgress(anonymous)) work=mergeLegacyState(work,anonymous)
    writeStored(session,storageDraft,null)
    const owner=readStored(storage,ownerKey)
    if (!owner || (owner.scope===scope && !owner.done)) {
      const legacy=getLegacyState(storage)
      if (hasProgress(legacy)) {
        writeStored(storage,ownerKey,{scope,done:false})
        legacyClaim=true;work=mergeLegacyState(work,legacy)
      }
    }
    remember();settleLegacy();notify(previous)
  }
  async function request(method, payload) {
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),9000)
    try {
      const response=await fetcher(url,{method,credentials:'same-origin',cache:'no-store',signal:controller.signal,
        headers:payload?{'Content-Type':'application/json'}:undefined,body:payload?JSON.stringify(payload):undefined})
      if (!response.ok && response.status!==409) {
        throw Error(response.status===401 || response.status===403?'Connect to Dungeon54 with your Tailscale account to sync.':
          response.status===413 || response.status===422 || response.status===400?'Server could not save this progress. Your copy is kept on this device.':messages.offline)
      }
      return {packet:envelope(await response.json()),conflict:response.status===409}
    } finally {clearTimeout(timeout)}
  }
  async function drain() {
    let races=0
    try {
      while (!stopped) {
        if (wantGet || !scope) {
          wantGet=false
          const {packet}=await request('GET')
          if (stopped) return false
          if (packet.scope!==scope) adopt(packet)
          else if (!pending) rebase(packet)
          // Replay an uncertain write before rebasing later edits. Its original
          // request ID distinguishes a dropped response from a stale revision.
        }
        if (conflicts.length) {updateStatus('conflict');return false}
        if (!pending && equal(work,base)) {
          settleLegacy();finishOrphan()
          if (await recoverClosedTab() || !equal(work,base) || wantGet) continue
          updateStatus('saved');return true
        }
        if (!pending) {
          pending={scope,revision,state:copy(work),requestId:id(),journeyVersion:2}
          remember()
        }
        const sent=pending
        updateStatus('saving')
        const {packet,conflict}=await request('PUT',sent)
        if (stopped) return false
        if (packet.scope!==scope) {adopt(packet);continue}
        pending=null
        rebase(packet,conflict ? base : sent.state)
        if (conflict && ++races>=5 && !conflicts.length) throw Error(messages.offline)
      }
    } catch(error) {
      if (!stopped) {
        updateStatus('offline',Object.values(messages).includes(error.message) || error.message?.startsWith('Connect to Dungeon54') || error.message?.startsWith('Server could') ? error.message : messages.offline)
        clearTimeout(retryTimer)
        retryTimer=setTimeout(()=>{if(!stopped)kick(true)},15000)
        retryTimer.unref?.()
      }
      return false
    } finally {initial=false}
    return false
  }
  function kick(refresh=false) {
    if (!url || stopped) return Promise.resolve(false)
    wantGet ||= refresh
    if (!busy) {
      clearTimeout(retryTimer)
      busy=Promise.resolve().then(drain).finally(()=>{busy=null})
    }
    return busy
  }
  function onVisible(){if(!globalThis.document?.hidden){kick(true);void notebook.flush()}}
  async function start() {
    if (active) return busy || Promise.resolve(status.kind==='saved')
    active=true
    if (!url) {onState(copy(work));updateStatus('local');initial=false;return false}
    if (locks) {
      releaseTab=await claim(tabId)
      if (!releaseTab) {tabId=id();writer=tabId;writeStored(session,sessionKey,tabId);releaseTab=await claim(tabId)}
    }
    globalThis.window?.addEventListener('focus',onVisible)
    globalThis.window?.addEventListener('online',onVisible)
    globalThis.document?.addEventListener('visibilitychange',onVisible)
    updateStatus('loading')
    return kick(true)
  }
  function stop() {
    stopped=true;releaseTab?.();finishOrphan()
    clearTimeout(retryTimer)
    globalThis.window?.removeEventListener('focus',onVisible)
    globalThis.window?.removeEventListener('online',onVisible)
    globalThis.document?.removeEventListener('visibilitychange',onVisible)
  }
  function save(key,value) {
    if (!fields.includes(key)) throw Error('Unknown progress field.')
    if (!url && key==='journey') notebook.seedLocal()
    work[key]=copy(value)
    if (!url) {writeStored(storage,legacyPrefix+key,value);return}
    remember()
    if (active) kick()
  }
  async function importLegacy(incoming,preferLocalBoards=false) {
    if (!object(incoming) || (incoming.journey != null && !validJourney(incoming.journey)) ||
      (incoming.lesson != null && !validLesson(incoming.lesson)) ||
      (incoming.coached != null && !validCoached(incoming.coached))) return false
    if (!scope && url) await (busy || start())
    const previous=copy(work), destination=scope
    work=mergeLegacyState(work,incoming,preferLocalBoards)
    if (!url) {for (const key of fields) writeStored(storage,legacyPrefix+key,work[key]);notify(previous);return false}
    remember();notify(previous)
    return (await kick()) && (!destination || destination===scope)
  }
  function resolve(choice) {
    if (!conflicts.length || !['local','remote'].includes(choice)) return Promise.resolve(false)
    const previous=copy(work)
    if (choice==='remote') for(const key of conflicts)work[key]=copy(base[key])
    conflicts=[];remember();notify(previous)
    return kick(true)
  }
  return {start,stop,save,importLegacy,resolve,scope:()=>scope,
    notebookList:notebook.notebookList,notebookOpen:notebook.notebookOpen,notebookSave:notebook.notebookSave,
    notebookOffline:notebook.notebookOffline,notebookVolatile:notebook.notebookVolatile,
    read:(key,fallback)=>copy(work[key]??fallback),snapshot:()=>copy(work),
    refresh:()=>kick(true),retry:()=>kick(true),status:()=>copy(status)}
}
