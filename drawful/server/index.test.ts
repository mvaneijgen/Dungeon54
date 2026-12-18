import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { Drawing, GalleryPage, GameSummary, GameView, RoundDetail } from '../shared/game.ts'
import { createDrawfulServer } from './index.ts'
import { choosePrompts, letterBank } from './words.ts'

test('word choices are distinct and all copies of repeated answer letters fit', () => {
  const prompts = choosePrompts()
  assert.equal(new Set(prompts).size, 5)
  assert.ok(prompts.every((prompt) => /^[a-z]{3,8}$/.test(prompt)))
  assert.ok(choosePrompts(prompts).every((word) => !prompts.includes(word)))
  const letters = letterBank('apple')
  assert.equal(letters.length, 12)
  assert.ok(letters.filter((letter) => letter === 'P').length >= 2)
})

test('two browsers share a game, persist both rounds, and keep every submitted guess', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'drawful-test-'))
  const database = join(directory, 'game.sqlite')
  let server = createDrawfulServer({ database, webRoot: fileURLToPath(new URL('../', import.meta.url)) })
  t.after(async () => {
    if (server.listening) await close()
    await rm(directory, { recursive: true, force: true })
  })

  let origin: string
  async function start() {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  }

  async function close() {
    const stopped = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await stopped
  }

  function browser() {
    let cookie = ''
    return async function request<Result>(path: string, body?: object, status = 200): Promise<Result> {
      const headers: Record<string, string> = cookie ? { Cookie: cookie } : {}
      if (body) Object.assign(headers, { 'Content-Type': 'application/json', Origin: origin })
      const response = await fetch(`${origin}/drawful/api${path}`, {
        method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined,
      })
      const session = response.headers.get('Set-Cookie')?.split(';')[0]
      if (session) cookie = session
      const json = await response.json()
      assert.equal(response.status, status, JSON.stringify(json))
      return json as Result
    }
  }

  await start()
  const alice = browser()
  let bob = browser()
  let outsider = browser()
  const created = await alice<GameView>('/games', {}, 201)
  const gamePath = `/games/${created.id}`
  assert.equal(created.mode, 'draw')
  assert.equal(created.round, 1)
  assert.equal(created.prompts?.length, 5)
  const answer = created.prompts![0]!
  await bob(gamePath, undefined, 404)
  assert.deepEqual(await alice('/gallery'), { drawings: [], nextCursor: null })

  const point = { x: 0.2, y: 0.8, time: 0 }
  const drawing: Drawing = {
    aspectRatio: 0.73,
    actions: [
      { type: 'stroke', color: '#aa4411', width: 0.02, points: [point] },
      { type: 'stroke', color: 'erase', width: 0.05, points: [{ ...point, time: 90_000 }] },
      { type: 'undo', time: 90_250 },
    ],
  }
  await alice(`${gamePath}/send`, { round: 1, prompt: 'invalid', drawing }, 400)
  await alice(`${gamePath}/send`, { round: 1, prompt: answer, drawing: { actions: [{ type: 'undo', time: 1 }] } }, 400)
  await alice(`${gamePath}/send`, { round: 1, prompt: answer, drawing: { ...drawing, aspectRatio: 0.09 } }, 400)
  const waiting = await alice<GameView>(`${gamePath}/send`, { round: 1, prompt: answer, drawing })
  assert.equal(waiting.mode, 'waiting')
  await alice(`${gamePath}/send`, { round: 1, prompt: answer, drawing }, 409)
  const ownActive = { gameId: created.id, round: 1, answer, outcome: null, canPreview: true }
  assert.deepEqual(await alice('/gallery'), { drawings: [ownActive], nextCursor: null })
  assert.deepEqual(await alice(`${gamePath}/gallery/1`), { drawing })
  assert.deepEqual(await bob('/gallery'), { drawings: [], nextCursor: null })

  const shareUrl = `${origin}/drawful/?game=${created.id}`
  const linkPreview = await fetch(shareUrl)
  assert.equal(linkPreview.status, 200)
  assert.equal(linkPreview.headers.get('set-cookie'), null)
  const previewHtml = await linkPreview.text()
  assert.ok(previewHtml.includes('property="og:title" content="It’s your turn to guess!"'))
  assert.ok(previewHtml.includes(`property="og:image" content="${origin}/drawful/assets/share-preview-v1.png"`))
  const replayPreview = await fetch(`${shareUrl}&round=1`).then((response) => response.text())
  assert.ok(replayPreview.includes('property="og:title" content="Replay a Drawful drawing"'))
  assert.ok(replayPreview.includes(`property="og:url" content="${shareUrl}&amp;round=1"`))

  const guessing = await bob<GameView>(gamePath)
  assert.equal(guessing.mode, 'invite')
  assert.deepEqual(await outsider(gamePath), guessing)
  const claimPath = `${gamePath}/play`
  const rejected = await fetch(`${origin}/drawful/api${claimPath}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://elsewhere.example' }, body: '{}',
  })
  assert.equal(rejected.status, 403)
  await rejected.text()
  assert.equal(guessing.challenge?.wordLength, answer.length)
  assert.equal(guessing.challenge?.letters.length, 12)
  assert.deepEqual(guessing.challenge?.drawing, drawing)
  assert.equal('answer' in guessing.challenge!, false)
  await outsider(`${gamePath}/history/1`, undefined, 404)
  await bob(`${gamePath}/history/1`, undefined, 404)
  await bob(`${gamePath}/gallery/1`, undefined, 404)
  await outsider(`${gamePath}/gallery/1`, undefined, 404)

  const letters = guessing.challenge!.letters
  const tiles: number[] = []
  for (const letter of answer.toUpperCase()) {
    const index = letters.findIndex((item, index) => item === letter && !tiles.includes(index))
    assert.ok(index >= 0)
    tiles.push(index)
  }
  const wrong = tiles.toReversed()
  if (wrong.map((index) => letters[index]).join('') === answer.toUpperCase()) {
    const other = wrong.findIndex((index) => letters[index] !== letters[wrong[0]!])
    assert.ok(other > 0)
    wrong[0] = tiles[other]!
    wrong[other] = tiles[0]!
  }
  const wrongWord = wrong.map((index) => letters[index]).join('').toLowerCase()
  assert.notEqual(wrongWord, answer)
  const guessPath = `${gamePath}/guess`
  await bob(guessPath, { round: 1, tiles: tiles.map(() => tiles[0]) }, 400)
  assert.deepEqual(await outsider(gamePath), guessing)
  for (let index = 0; index < 2; index++) {
    const attempt = await bob<{ correct: boolean; game: GameView }>(guessPath, { round: 1, tiles: wrong })
    assert.equal(attempt.correct, false)
    assert.equal(attempt.game.mode, 'guess')
  }
  assert.deepEqual(await bob(claimPath, {}), { ...guessing, mode: 'guess' })
  await outsider(claimPath, {}, 404)
  assert.deepEqual(await bob('/gallery'), { drawings: [{ ...ownActive, answer: null, canPreview: false }], nextCursor: null })

  const solved = await bob<{ correct: boolean; game: GameView }>(guessPath, { round: 1, tiles, replayTime: 2_750 })
  assert.equal(solved.correct, true)
  assert.equal(solved.game.mode, 'draw')
  assert.equal(solved.game.round, 2)
  assert.equal(solved.game.history[0]?.solvedAt, 2_750)
  await bob(guessPath, { round: 1, tiles }, 409)
  assert.equal((await alice<GameView>(gamePath)).mode, 'result')

  await close()
  const oldChoices = solved.game.prompts!.slice(0, 3)
  const oldDatabase = new DatabaseSync(database)
  oldDatabase.prepare('UPDATE rounds SET prompts = ? WHERE game_id = ? AND number = 2').run(JSON.stringify(oldChoices), created.id)
  oldDatabase.close()
  server = createDrawfulServer({ database })
  await start()
  const history = await alice<RoundDetail>(`${gamePath}/history/1`)
  assert.deepEqual(history, {
    round: 1, drawing, answer, outcome: 'solved', guessCount: 3, solvedAt: 2_750, guesses: [wrongWord, wrongWord, answer],
  })
  assert.deepEqual(await bob(`${gamePath}/history/1`), history)
  assert.deepEqual(await bob('/gallery'), { drawings: [{ ...ownActive, outcome: 'solved' }], nextCursor: null })
  assert.deepEqual(await bob(`${gamePath}/gallery/1`), { drawing })
  assert.deepEqual(await bob<{ games: GameSummary[] }>('/games'), { games: [{ id: created.id, mode: 'draw', round: 2 }] })
  const updatedChoices = (await bob<GameView>(gamePath)).prompts!
  assert.equal(new Set(updatedChoices).size, 5)
  assert.deepEqual(updatedChoices.slice(0, 3), oldChoices)
  assert.ok(updatedChoices.every(word => !created.prompts!.includes(word)))
  const answer2 = updatedChoices[4]!
  const legacyDrawing = { actions: drawing.actions }
  await bob(`${gamePath}/send`, { round: 2, prompt: answer2, drawing: legacyDrawing })
  const returnChallenge = await alice<GameView>(gamePath)
  assert.equal(returnChallenge.mode, 'guess')
  assert.deepEqual(returnChallenge.challenge?.drawing, legacyDrawing)
  const result = await alice<GameView>(`${gamePath}/give-up`, { round: 2 })
  assert.equal(result.mode, 'draw')
  assert.deepEqual(result.history[0], { round: 2, answer: answer2, outcome: 'gave-up', guessCount: 0, solvedAt: null })
  assert.equal(result.history[1]?.round, 1)
  assert.deepEqual(await alice(`${gamePath}/gallery/2`), { drawing: legacyDrawing })

  const newerDrawings: string[] = []
  for (let index = 0; index < 12; index++) {
    const next = await alice<GameView>('/games', {}, 201)
    await alice(`/games/${next.id}/send`, { round: 1, prompt: next.prompts![0], drawing })
    newerDrawings.unshift(next.id)
  }
  const firstPage = await alice<GalleryPage>('/gallery')
  assert.deepEqual(firstPage.drawings.map(({ gameId }) => gameId), newerDrawings)
  assert.ok(firstPage.nextCursor)
  assert.deepEqual(await alice(`/gallery?before=${firstPage.nextCursor}`), {
    drawings: [
      { gameId: created.id, round: 2, answer: answer2, outcome: 'gave-up', canPreview: true },
      { ...ownActive, outcome: 'solved' },
    ],
    nextCursor: null,
  })
  assert.equal((await bob<GalleryPage>('/gallery')).drawings.length, 2)
  await alice('/gallery?before=-1', undefined, 400)
  bob = browser()
  outsider = browser()
  assert.deepEqual(await bob('/games'), { games: [] })
  assert.deepEqual(await bob('/gallery'), { drawings: [], nextCursor: null })
  await outsider(gamePath, undefined, 404)
})
