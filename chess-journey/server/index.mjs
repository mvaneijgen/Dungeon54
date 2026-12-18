import { journeyStarts } from '../dist/journey-chapters.mjs'
import { validJourney } from '../dist/journey-validation.mjs'
import { courses } from '../dist/lesson-courses.mjs'
import { validLesson } from '../dist/lesson-validation.mjs'
import { validCoached } from '../dist/coached-path.mjs'
import { notebookSummary, mergeNotebook, mergeRematchSchedule } from '../dist/notebook-record.mjs'
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'

const api = '/chess-journey/api/'
const maxBodyBytes = 2 * 1024 * 1024
const grades = ['great', 'good', 'inaccuracy', 'mistake']
const chapters = journeyStarts.map(chapter => chapter.id)
const uuid = id => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
const hash = value => createHash('sha256').update(value).digest('hex')
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const whole = value => Number.isSafeInteger(value) && value >= 0
const text = (value, limit) => typeof value === 'string' && value.length > 0 && value.length <= limit

function note(value) {
  return record(value) && grades.includes(value.grade) && text(value.title, 256) && text(value.text, 4096)
    && text(value.san, 16) && (value.alternative == null || text(value.alternative, 16))
}

function profile(value) {
  if (value === null) return true
  if (!record(value)) return false
  const known = ['moves', 'mistakes', 'xp', 'games', 'wins', 'solved', 'visitedDays', 'recent', 'focus', 'sound', 'motion', 'rematches', 'rematchWins', 'daily', 'practiceDays', 'completedChapters', 'completedLessons']
  if (Object.keys(value).some(key => !known.includes(key))) return false
  return ['moves', 'mistakes', 'xp', 'games', 'wins'].every(key => !(key in value) || whole(value[key]))
    && (!('focus' in value) || ['all', 'safety', 'tactics'].includes(value.focus))
    && ['sound', 'motion'].every(key => !(key in value) || typeof value[key] === 'boolean')
    && (!('solved' in value) || Array.isArray(value.solved) && value.solved.every(id => text(id, 100) && /^[a-z0-9-]+$/.test(id)))
    && (!('visitedDays' in value) || Array.isArray(value.visitedDays) && value.visitedDays.every(d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d)))
    && (!('rematches' in value) || Array.isArray(value.rematches) && value.rematches.length <= 40 && value.rematches.every(rematch))
    && (!('rematchWins' in value) || Array.isArray(value.rematchWins) && value.rematchWins.every(rematchId))
    && (!('daily' in value) || value.daily === null || dailyPractice(value.daily))
    && (!('practiceDays' in value) || Array.isArray(value.practiceDays) && value.practiceDays.every(isDay))
    && (!('completedChapters' in value) || Array.isArray(value.completedChapters)
      && value.completedChapters.every(id => chapters.includes(id)) && new Set(value.completedChapters).size === value.completedChapters.length)
    && (!('completedLessons' in value) || Array.isArray(value.completedLessons) && value.completedLessons.length<=courses.length
      && new Set(value.completedLessons).size===value.completedLessons.length && value.completedLessons.every(id => courses.some(course=>course.id===id)))
    && (!('recent' in value) || Array.isArray(value.recent) && value.recent.length <= 30 && value.recent.every(note))
}

function startingPosition(value) {
  if (!text(value, 128)) return false
  const [board, ...fields] = value.split(' ')
  if (!/^[wb] (-|K?Q?k?q?) (-|[a-h][36]) \d+ [1-9]\d*$/.test(fields.join(' '))) return false
  const ranks = board.split('/')
  return ranks.length === 8 && board.split('k').length === 2 && board.split('K').length === 2
    && ranks.every(rank => /^[prnbqkPRNBQK1-8]+$/.test(rank)
      && [...rank].reduce((total, square) => total + (Number(square) || 1), 0) === 8)
}

const isDay = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)
const rematchId = value => text(value,48) && /^rematch-[a-z0-9]+$/.test(value)
const san = value => text(value,12) && /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/.test(value)
function rematch(value) {
  return record(value) && rematchId(value.id) && isDay(value.day) && startingPosition(value.fen)
    && san(value.san) && san(value.alternative) && ['Forks','Captures','Checkmates'].includes(value.category)
    && text(value.text,4096) && (value.replySan === undefined || san(value.replySan))
    && (value.sourceSession === undefined || uuid(value.sourceSession))
    && (value.followupDone === undefined || typeof value.followupDone === 'boolean')
    && (value.followupLessonId === undefined || text(value.followupLessonId,100) && /^[a-zA-Z0-9-]+$/.test(value.followupLessonId))
    && (value.followupMoves === undefined || value.followupLessonId && Array.isArray(value.followupMoves)
      && value.followupMoves.length<=64 && value.followupMoves.every(move=>typeof move==='string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)))
    && (value.laterSessions === undefined || Array.isArray(value.laterSessions) && value.laterSessions.length <= 2
      && value.laterSessions.every(id => uuid(id) && id !== value.sourceSession) && new Set(value.laterSessions).size===value.laterSessions.length)
}
function dailyPractice(value) {
  return record(value) && isDay(value.day) && Array.isArray(value.steps) && value.steps.length === 3
    && value.steps.every((step,i) => record(step) && text(step.lessonId,100) && /^[a-zA-Z0-9-]+$/.test(step.lessonId)
      && typeof step.done === 'boolean' && Array.isArray(step.moves) && step.moves.length <= 64
      && step.moves.every(move => typeof move === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))
      && (i === 0 && step.kind === 'rematch' ? rematch(step.rematch) && step.rematch.id === step.lessonId
        : step.kind === (i === 2 ? 'wild' : 'lesson') && !step.rematch))
}

function round(value) {
  if (value === null) return true
  if (!record(value) || !startingPosition(value.fen) || !Array.isArray(value.moves)) return false
  return value.moves.every(san)
    && whole(value.seed) && value.seed <= value.moves.length
    && (!('counted' in value) || typeof value.counted === 'boolean')
    && (!('chaosId' in value) || text(value.chaosId, 100))
    && (!('notes' in value) || record(value.notes) && Object.entries(value.notes)
      .every(([ply, review]) => /^\d+$/.test(ply) && Number(ply) < value.moves.length && note(review)))
}

function validState(state) {
  return record(state) && Object.keys(state).every(key => ['profile','training','chaos','journey','lesson','coached'].includes(key))
    && profile(state.profile) && round(state.training) && round(state.chaos)
    && (!('journey' in state) || state.journey === null || validJourney(state.journey))
    && (!('lesson' in state) || state.lesson === null || validLesson(state.lesson))
    && (!('coached' in state) || state.coached === null || validCoached(state.coached))
}

function validSave(body) {
  if (!record(body) || !whole(body.revision) || !record(body.state)) return false
  if ('scope' in body && (typeof body.scope !== 'string' || !/^[a-f0-9]{64}$/.test(body.scope))) return false
  if ('requestId' in body && (!text(body.requestId, 80) || !/^[\w.-]+$/.test(body.requestId))) return false
  return validState(body.state)
}

function openStore(filename) {
  const db = new DatabaseSync(filename)
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS progress (scope TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts (scope TEXT NOT NULL, request_id TEXT NOT NULL, revision INTEGER NOT NULL,
      digest TEXT NOT NULL, PRIMARY KEY(scope, request_id)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS notebook (seq INTEGER PRIMARY KEY, scope TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL,
      date TEXT NOT NULL, summary TEXT NOT NULL, session TEXT NOT NULL, UNIQUE(scope,id));
    CREATE INDEX IF NOT EXISTS notebook_by_scope ON notebook(scope, seq DESC);`)
  const find = db.prepare('SELECT revision, state FROM progress WHERE scope = ?')
  const put = db.prepare(`INSERT INTO progress(scope,revision,state) VALUES(?,?,?)
    ON CONFLICT(scope) DO UPDATE SET revision=excluded.revision, state=excluded.state`)
  const receipt = db.prepare('SELECT revision, digest FROM receipts WHERE scope=? AND request_id=?')
  const remember = db.prepare('INSERT INTO receipts(scope,request_id,revision,digest) VALUES(?,?,?,?)')
  const oneBook=db.prepare('SELECT date,revision,session FROM notebook WHERE scope=? AND id=?')
  const allBooks=db.prepare('SELECT seq,summary FROM notebook WHERE scope=? AND seq<? ORDER BY seq DESC LIMIT 51')
  const writeBook=db.prepare(`INSERT INTO notebook(scope,id,revision,date,summary,session) VALUES(?,?,?,?,?,?)
    ON CONFLICT(scope,id) DO UPDATE SET revision=excluded.revision,session=excluded.session`)
  function notebookGet(scope,id) {
    const row=oneBook.get(scope,id)
    return row ? {scope,revision:row.revision,session:JSON.parse(row.session)} : null
  }
  function storeBook(scope,incoming,revision) {
    const row=oneBook.get(scope,incoming.id)
    if (!row && incoming.phase!=='complete') return [409,{scope,error:'Finish this game before adding it to the notebook.'}]
    const current=row && JSON.parse(row.session)
    const session=row ? mergeNotebook(current,incoming,revision===row.revision) : incoming
    if (!session) {
      if (incoming.phase!=='complete' || revision>0) return [409,{scope,error:'This notebook entry already contains a different game.'}]
      // Two offline players may finish different branches of the same live
      // session. Give the second game a stable ID so retries cannot duplicate it.
      const digest=hash(incoming.id+'/'+incoming.moves.join(' ')).slice(0,32)
      const forkId=[digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20)].join('-')
      return storeBook(scope,{...incoming,id:forkId},revision)
    }
    const serialized=JSON.stringify(session)
    let nextRevision=row?.revision || 0
    if (row?.session !== serialized) {
      const date=row?.date || new Date().toISOString()
      writeBook.run(scope,incoming.id,++nextRevision,date,JSON.stringify(notebookSummary(session,date)),serialized)
    }
    return [200,{scope,revision:nextRevision,session}]
  }
  function notebookList(scope,before) {
    const rows=allBooks.all(scope,before)
    const entries=rows.slice(0,50)
    return {scope,entries:entries.map(row=>JSON.parse(row.summary)),next:rows.length>50?entries.at(-1).seq:null}
  }
  function get(scope) {
    const row = find.get(scope)
    return { scope, revision: row?.revision ?? 0, state: row ? JSON.parse(row.state) : null }
  }
  function save(scope, body) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const current = get(scope)
      let status = 409, data = current
      if (!body.scope || body.scope === scope) {
        const serialized = JSON.stringify(body.state)
        const digest = body.requestId && hash(body.revision + '/' + serialized)
        const prior = body.requestId && receipt.get(scope, body.requestId)
        if (prior && prior.digest === digest) {
          status = 200
          data = { ...current, appliedRevision: prior.revision }
        } else if (!prior && body.revision === current.revision) {
          const revision = current.revision + 1
          const state = {...body.state}
          if (current.state?.journey?.phase==='complete') storeBook(scope,current.state.journey)
          if (state.journey?.phase==='complete') storeBook(scope,state.journey)
          // Older clients cannot send the guided session or its completion record.
          if (!('journey' in state) && current.state?.journey) state.journey = current.state.journey
          if (!('lesson' in state) && current.state?.lesson) state.lesson = current.state.lesson
          if (!('coached' in state) && current.state?.coached) state.coached = current.state.coached
          const previous=current.state?.journey
          if (body.journeyVersion!==2 && previous && (previous.mode==='long' || journeyStarts.find(c=>c.id===previous.startId)?.objective)) state.journey=previous
          if (body.journeyVersion!==2 && !state.profile && current.state?.profile) state.profile=current.state.profile
          if (state.profile && current.state?.profile?.completedChapters?.length) {
            const completed = new Set([...current.state.profile.completedChapters,...(state.profile.completedChapters || [])])
            state.profile = {...state.profile, completedChapters:[...completed]}
          }
          if (current.state?.profile?.completedLessons?.length) {
            const completed=new Set([...current.state.profile.completedLessons,...(state.profile?.completedLessons || [])])
            state.profile={...(state.profile || current.state.profile),completedLessons:[...completed]}
          }
          if (state.profile && current.state?.profile?.rematches) {
            const earlier=new Map(current.state.profile.rematches.map(entry=>[entry.id,entry]))
            if (!state.profile.rematches) state.profile.rematches=current.state.profile.rematches
            else state.profile.rematches=state.profile.rematches.map(entry=>mergeRematchSchedule(earlier.get(entry.id),entry))
          }
          put.run(scope, revision, JSON.stringify(state))
          if (body.requestId) remember.run(scope, body.requestId, revision, digest)
          status = 200
          data = { scope, revision, state, appliedRevision: revision }
        }
      }
      db.exec('COMMIT')
      return [status, data]
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function backfillCurrent(scope) {
    const existing=get(scope).state?.journey
    if (existing?.phase==='complete' && !oneBook.get(scope,existing.id)) saveBook(scope,existing)
  }
  function saveBook(scope,session,revision) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result=storeBook(scope,session,revision)
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return {get,save,notebookGet,notebookList,saveBook,backfillCurrent,close:()=>db.close()}
}

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

async function readBody(request, limit) {
  const oversized = () => new RequestError(413, 'Save exceeds the 2 MiB limit.')
  if (Number(request.headers['content-length']) > limit) throw oversized()
  const parts = []
  let size = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) throw oversized()
    parts.push(chunk)
  }
  return Buffer.concat(parts).toString('utf8')
}

function parseJSON(raw) {
  try { return JSON.parse(raw) } catch { throw new RequestError(400, 'Send valid JSON.') }
}

async function stageTransfer(request, response, scope) {
  const form = new URLSearchParams(await readBody(request, maxBodyBytes * 3 + 256))
  const raw = form.get('state')
  if (!raw || form.size !== 1) throw new RequestError(400, 'Include one chess progress snapshot.')
  if (Buffer.byteLength(raw) > maxBodyBytes) throw new RequestError(413, 'Save exceeds the 2 MiB limit.')
  const state = parseJSON(raw)
  if (!validState(state)) throw new RequestError(400, 'Invalid chess progress.')
  const payload = Buffer.from(JSON.stringify({ scope, state })).toString('base64')
  const nonce = randomBytes(18).toString('base64')
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
    'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  })
  response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Transfer chess progress</title>
    <p id="message">Opening your Dungeon54 journey…</p><noscript>Enable JavaScript to transfer your chess progress.</noscript>
    <script nonce="${nonce}">
      try {
        const bytes = Uint8Array.from(atob('${payload}'), c => c.charCodeAt(0))
        sessionStorage.setItem('knightwise.transfer.v1', new TextDecoder().decode(bytes))
        location.replace('/chess-journey/#journey')
      } catch { document.getElementById('message').textContent = 'Enable browser storage on Dungeon54, then open your original chess game to retry the transfer.' }
    </script></html>`)
}

export function progressService({ database, origin }) {
  const store = openStore(database)
  const transferOrigins = new Set([origin, 'http://127.0.0.1:3333', 'http://localhost:3333', 'https://knightwise-chess-club.studioalloy.chatgpt.site'])
  async function handle(request, response) {
    function send(status, data) {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
      response.end(JSON.stringify(data))
    }
    try {
      if (request.url === api+'health' && request.method === 'GET') return send(200, { ok: true })
      const transfer = request.url === api+'transfer'
      const route = new URL(request.url,'http://chess')
      const book = route.pathname===api+'notebook'
      const bookId = route.pathname.startsWith(api+'notebook/') && route.pathname.slice((api+'notebook/').length)
      if (!transfer && request.url !== api+'progress' && !book && !uuid(bookId)) throw new RequestError(404, 'Unknown chess endpoint.')
      const login = request.headers['tailscale-user-login']
      if (!text(login, 320) || /[,\s]/.test(login)) throw new RequestError(401, 'Open Dungeon54 using your personal Tailscale account.')
      const scope = hash(login.toLowerCase())
      const type = request.headers['content-type']?.split(';')[0].trim().toLowerCase()
      if (book || bookId) {
        if (request.method==='GET') {
          store.backfillCurrent(scope)
          if (book) {
            const before=Number(route.searchParams.get('before') || Number.MAX_SAFE_INTEGER)
            if (!whole(before) || before===0) throw new RequestError(400,'Invalid notebook page.')
            return send(200,store.notebookList(scope,before))
          }
          const entry=store.notebookGet(scope,bookId)
          if (!entry) throw new RequestError(404,'This notebook entry was not found.')
          return send(200,entry)
        }
        if (book || request.method!=='PUT') throw new RequestError(405,'Use GET for the notebook or PUT for a game.')
        if (request.headers.origin !== origin) throw new RequestError(403,'Save from Dungeon54.')
        if (type!=='application/json') throw new RequestError(415,'Use application/json.')
        const body=parseJSON(await readBody(request,maxBodyBytes))
        if (body?.scope!==scope) throw new RequestError(409,'Reconnect with the same account to save this game.')
        if (body.session?.id!==bookId || !validJourney(body.session) || body.session.phase==='play'
          || body.revision!==undefined && !whole(body.revision)) throw new RequestError(400,'Invalid notebook game.')
        return send(...store.saveBook(scope,body.session,body.revision))
      }
      if (transfer) {
        if (request.method !== 'POST') {
          response.setHeader('Allow', 'POST')
          throw new RequestError(405, 'Use POST.')
        }
        if (!transferOrigins.has(request.headers.origin)) throw new RequestError(403, 'Transfer from your original Knightwise game.')
        if (type !== 'application/x-www-form-urlencoded') throw new RequestError(415, 'Send a progress transfer form.')
        return await stageTransfer(request, response, scope)
      }
      if (request.method === 'GET') return send(200, store.get(scope))
      if (request.method !== 'PUT') {
        response.setHeader('Allow', 'GET, PUT')
        throw new RequestError(405, 'Use GET or PUT.')
      }
      if (request.headers.origin !== origin) throw new RequestError(403, 'Save from Dungeon54.')
      if (type !== 'application/json') throw new RequestError(415, 'Use application/json.')
      const body = parseJSON(await readBody(request, maxBodyBytes))
      if (!validSave(body)) throw new RequestError(400, 'Invalid chess progress or revision.')
      send(...store.save(scope, body))
    } catch (error) {
      request.resume()
      if (!(error instanceof RequestError)) console.error('Chess save failed:', error.code || error.name)
      send(error.status || 500, { error: error.status ? error.message : 'Progress storage unavailable.' })
    }
  }
  return { handle, close: store.close }
}

if (import.meta.main) {
  const service = progressService({
    database: process.env.KNIGHTWISE_DB || '/data/knightwise.sqlite',
    origin: new URL(process.env.KNIGHTWISE_ORIGIN || 'https://dungeon54.gorgon-luma.ts.net').origin,
  })
  const server = createServer(service.handle)
  server.on('close', service.close)
  server.listen(3340, '0.0.0.0')
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())
}
