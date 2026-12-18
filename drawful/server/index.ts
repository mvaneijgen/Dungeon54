import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { isRecord } from './drawing.ts'
import { GameError, openStore } from './store.ts'

const base = '/drawful/'
const api = `${base}api/`
const bodyLimit = 3 * 1024 * 1024
const sessionName = 'drawful_guest'
const gameIdPattern = /^[A-Za-z0-9_-]{22}$/
const mediaTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

function reply(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

function shareTags(url: URL, host: string | undefined, secure: boolean) {
  const game = url.searchParams.get('game')
  const round = url.searchParams.get('round')
  const invite = game !== null && gameIdPattern.test(game)
  const replay = invite && round !== null && /^[1-9][0-9]*$/.test(round) && Number.isSafeInteger(Number(round))
  const title = replay ? 'Replay a Drawful drawing' : invite ? 'It’s your turn to guess!' : 'Drawful'
  const description = invite && !replay
    ? 'A friend drew a word for you. Watch the drawing and guess it from 12 letters.'
    : 'Draw a word, send it to a friend, and watch them guess it.'
  const tags = [
    ['og:type', 'website'],
    ['og:site_name', 'Drawful'],
    ['og:title', title],
    ['og:description', description],
  ]

  if (host && /^(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::[0-9]+)?$/i.test(host)) {
    const shareUrl = URL.parse(base, `${secure ? 'https' : 'http'}://${host}`)
    if (shareUrl) {
      if (invite) shareUrl.searchParams.set('game', game)
      if (replay) shareUrl.searchParams.set('round', round)
      tags.push(
        ['og:url', shareUrl.href],
        ['og:image', new URL('assets/share-preview-v1.png', shareUrl).href],
        ['og:image:width', '1200'],
        ['og:image:height', '630'],
        ['og:image:alt', 'Drawful logo with a colorful kite and letter tiles'],
      )
    }
  }

  return tags.map(([name, content]) => `<meta property="${name}" content="${content!.replaceAll('&', '&amp;')}" />`).join('\n    ')
}

function getSession(request: IncomingMessage, response: ServerResponse, secure: boolean): string {
  const cookie = (request.headers.cookie ?? '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${sessionName}=`))
  const token = cookie?.slice(sessionName.length + 1)
  const session = token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : randomBytes(32).toString('base64url')

  response.setHeader('Set-Cookie', `${sessionName}=${session}; Path=${base}; Max-Age=34560000; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`)
  return session
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const origin = request.headers.origin
  if (origin) {
    const parsed = URL.parse(origin)
    if (!parsed || !['https:', 'http:'].includes(parsed.protocol) || parsed.host !== request.headers.host) {
      throw new GameError(403, 'Send requests from the Drawful page.')
    }
  }
  const contentType = request.headers['content-type']?.split(';')[0]?.trim().toLowerCase()
  if (contentType !== 'application/json') throw new GameError(415, 'Send JSON to the game server.')
  if (Number(request.headers['content-length']) > bodyLimit) {
    request.resume()
    throw new GameError(413, 'This drawing is too large to send.')
  }

  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > bodyLimit) {
      request.resume()
      throw new GameError(413, 'This drawing is too large to send.')
    }
    chunks.push(chunk)
  }

  let body: unknown
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new GameError(400, 'Send a valid JSON object.')
  }
  if (!isRecord(body)) throw new GameError(400, 'Send a valid JSON object.')
  return body
}

type ServerOptions = { database: string; secureCookies?: boolean; webRoot?: string }

export function createDrawfulServer({ database, secureCookies = false, webRoot = fileURLToPath(new URL('../dist/', import.meta.url)) }: ServerOptions) {
  const store = openStore(database)

  async function handleApi(request: IncomingMessage, response: ServerResponse, url: URL) {
    const path = url.pathname
    const method = request.method
    if (method === 'GET' && path === `${api}health`) return reply(response, 200, { ok: true })
    if (method === 'GET' && path === `${api}gallery`) {
      const before = url.searchParams.get('before')
      if (before !== null && (!/^[1-9][0-9]*$/.test(before) || !Number.isSafeInteger(Number(before)))) {
        throw new GameError(400, 'This gallery page was not found.')
      }
      const session = getSession(request, response, secureCookies)
      return reply(response, 200, store.gallery(session, before === null ? undefined : Number(before)))
    }

    if (path === `${api}games`) {
      const session = getSession(request, response, secureCookies)
      if (method === 'GET') return reply(response, 200, { games: store.list(session) })
      if (method === 'POST') {
        await readBody(request)
        return reply(response, 201, store.create(session))
      }
    }

    const match = /^\/drawful\/api\/games\/([A-Za-z0-9_-]{22})(?:\/(?:(play|send|guess|give-up)|(history|gallery)\/([1-9][0-9]*)))?$/.exec(path)
    if (!match) throw new GameError(404, 'Page not found.')
    const [, id, action, detail, detailRound] = match
    const session = getSession(request, response, secureCookies)

    if (method === 'GET' && !action && !detail) return reply(response, 200, store.get(id!, session))
    if (method === 'GET' && detailRound && Number.isSafeInteger(Number(detailRound))) {
      const round = Number(detailRound)
      if (detail === 'history') return reply(response, 200, store.history(id!, session, round))
      return reply(response, 200, { drawing: store.galleryDrawing(id!, session, round) })
    }

    if (method === 'POST' && action) {
      const body = await readBody(request)
      switch (action) {
        case 'play': return reply(response, 200, store.play(id!, session))
        case 'send': return reply(response, 200, store.send(id!, session, body.round, body.prompt, body.drawing))
        case 'guess': return reply(response, 200, store.guess(id!, session, body.round, body.tiles, body.replayTime))
        case 'give-up': return reply(response, 200, store.giveUp(id!, session, body.round))
      }
    }

    throw new GameError(404, 'Page not found.')
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? base, 'http://localhost')
    const path = url.pathname
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'same-origin')
    if (path.startsWith(api)) return handleApi(request, response, url)
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new GameError(404, 'Page not found.')

    if (path === '/drawful') {
      response.writeHead(308, { Location: `${base}${url.search}` }).end()
      return
    }

    const isAsset = /^\/drawful\/assets\/[A-Za-z0-9_.-]+$/.test(path)
    if (path !== base && !isAsset) throw new GameError(404, 'Page not found.')

    const file = join(webRoot, path === base ? 'index.html' : path.slice(base.length))
    const info = await stat(file).catch(() => undefined)
    if (!info?.isFile()) throw new GameError(404, 'Page not found.')
    if (path === base) {
      const template = await readFile(file, 'utf8')
      const html = template.replace('<!-- drawful-share-preview -->', shareTags(url, request.headers.host, secureCookies))
      response.writeHead(200, {
        'Content-Type': mediaTypes['.html'],
        'Content-Length': Buffer.byteLength(html),
        'Cache-Control': 'no-cache',
      }).end(request.method === 'HEAD' ? undefined : html)
      return
    }
    response.writeHead(200, {
      'Content-Type': mediaTypes[extname(file)] ?? 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'public, max-age=31536000, immutable',
    })
    if (request.method === 'HEAD') response.end()
    else await pipeline(createReadStream(file), response)
  }

  const server = createServer({ requestTimeout: 30_000, headersTimeout: 10_000 }, (request, response) => {
    void handle(request, response).catch((error: unknown) => {
      if (response.headersSent || response.destroyed) return response.destroy()
      if (error instanceof GameError) return reply(response, error.status, { error: error.message })
      console.error('Drawful request failed', error)
      return reply(response, 500, { error: 'Drawful could not finish this request.' })
    })
  })
  server.once('close', () => store.close())
  return server
}

if (import.meta.main) {
  const host = process.env.DRAWFUL_HOST ?? '127.0.0.1'
  const port = Number(process.env.DRAWFUL_PORT ?? 3336)
  const database = process.env.DRAWFUL_DB ?? fileURLToPath(new URL('../data/drawful.sqlite', import.meta.url))

  createDrawfulServer({ database, secureCookies: process.env.DRAWFUL_SECURE_COOKIES === '1' })
    .listen(port, host, () => console.log(`Drawful API listening on ${host}:${port}`))
}
