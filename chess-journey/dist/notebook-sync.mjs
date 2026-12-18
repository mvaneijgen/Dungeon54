import { validJourney } from './journey-validation.mjs'
import { notebookSummary, mergeNotebook } from './notebook-record.mjs'

export function createNotebook({url,fetcher,storage,scope,current}) {
  const cache=new Map(), writer=crypto.randomUUID(), queues=new Map()
  let offline=false
  const account=()=>url ? scope() : 'local'
  const prefix=owner=>'knightwise.notebook.v1.'+encodeURIComponent(owner)+'.'
  const key=(owner,type,id)=>prefix(owner)+type+'.'+id
  function read(k) {
    if (cache.has(k)) return cache.get(k)
    try { return JSON.parse(storage?.getItem(k)) } catch { return null }
  }
  function write(k,value) {
    try {
      if (storage) {storage.setItem(k,JSON.stringify(value));cache.delete(k);return}
    } catch { /* Keep the tab copy if browser storage is full. */ }
    cache.set(k,value)
  }
  function remove(k) {
    cache.delete(k)
    try {storage?.removeItem(k)} catch {}
  }
  function all(owner,type) {
    const stem=key(owner,type,''), keys=new Set(cache.keys())
    try {for(let i=0;i<storage.length;i++) keys.add(storage.key(i))} catch {}
    return [...keys].filter(k=>k?.startsWith(stem)).map(k=>[k,read(k)]).filter(([,v])=>v)
  }
  function remember(owner,session,revision=0,date=new Date().toISOString()) {
    write(key(owner,'game',session.id),{session,revision})
    write(key(owner,'summary',session.id),notebookSummary(session,date))
  }
  function seedLocal(owner) {
    const live=current()
    if (!url && live?.phase==='complete' && !read(key(owner,'game',live.id))) remember(owner,live)
  }
  function notebookVolatile() {
    const owner=account()
    return owner && [...cache.keys()].some(k=>k.startsWith(key(owner,url?'pending':'game','')))
  }
  async function request(owner,path,body) {
    if (owner!==account()) throw Error('Account changed')
    const response=await fetcher(url.replace(/progress$/,'notebook')+path,{method:body?'PUT':'GET',
      credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(9000),
      headers:body?{'Content-Type':'application/json'}:undefined,body:body&&JSON.stringify(body)})
    if (!response.ok) throw Error('Notebook request failed')
    const packet=await response.json()
    if (owner!==account() || packet.scope!==owner) throw Error('Account changed')
    return packet
  }
  function flush(owner=account()) {
    if (!url || !owner) return Promise.resolve(!url)
    if (queues.has(owner)) return queues.get(owner)
    const job=(async()=>{
      for (const [k,draft] of all(owner,'pending')) {
        const send=(session,revision)=>request(owner,'/'+session.id,{scope:owner,session,revision})
        let revision=draft.revision
        let session=draft.session
        if (draft.seed && session.phase!=='complete') {
          const first=await send(draft.seed,revision)
          revision=first.revision
          session={...session,id:first.session.id}
        }
        const packet=await send(session,revision)
        if (read(k)?.token===draft.token) {
          remove(k)
          remember(owner,packet.session,packet.revision,draft.date)
          if (draft.session.id!==packet.session.id) remove(key(owner,'summary',draft.session.id))
        }
      }
      return true
    })().catch(()=>{if (owner===account()) offline=true;return false}).finally(()=>queues.delete(owner))
    queues.set(owner,job)
    return job
  }
  async function notebookSave(input) {
    const owner=account()
    if (!owner || !validJourney(input) || input.phase==='play') return false
    const session=structuredClone(input)
    const old=read(key(owner,'game',session.id))
    const date=read(key(owner,'summary',session.id))?.date || new Date().toISOString()
    const revision=old?.revision || 0
    remember(owner,session,revision,date)
    if (!url) return !notebookVolatile()
    const k=key(owner,'pending',writer+'.'+session.id), previous=read(k)
    write(k,{session,seed:previous?.seed || (!revision && session.phase==='complete' ? session : null),
      date,revision:previous?.revision ?? revision,token:crypto.randomUUID()})
    if (!await flush(owner)) return false
    if (read(k)) await flush(owner)
    const saved=!read(k)
    if (saved) offline=false
    return saved
  }
  async function notebookList() {
    const owner=account()
    if (!owner) return []
    seedLocal(owner)
    if (url) {
      try {
        const flushed=await flush(owner)
        let next=null
        do {
          const packet=await request(owner,next?'?before='+next:'')
          for (const entry of packet.entries) write(key(owner,'summary',entry.id),entry)
          next=packet.next
        } while(next)
        offline=!flushed
      } catch { if (owner===account()) offline=true }
    }
    if (owner!==account()) return []
    return all(owner,'summary').map(([,item])=>structuredClone(item)).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))
  }
  async function notebookOpen(id) {
    const owner=account()
    if (!owner) return null
    seedLocal(owner)
    if (url) try {
      const flushed=await flush(owner)
      const packet=await request(owner,'/'+encodeURIComponent(id))
      if (validJourney(packet.session)) {
        const local=read(key(owner,'game',id))
        const value=!flushed && local ? mergeNotebook(packet.session,local.session,true) || local.session : packet.session
        remember(owner,value,packet.revision,read(key(owner,'summary',id))?.date)
      }
      offline=!flushed
    } catch { if (owner===account()) offline=true }
    if (owner!==account()) return null
    const result=read(key(owner,'game',id))?.session
    return result ? structuredClone(result) : null
  }
  return {notebookList,notebookOpen,notebookSave,notebookOffline:()=>offline,notebookVolatile,flush,seedLocal:()=>seedLocal(account())}
}
