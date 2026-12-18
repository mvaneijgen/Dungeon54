import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Drawing, GalleryEntry, GalleryPage, GameMode, GameSummary, GameView, RoundDetail, RoundSummary } from '../shared/game.ts'
import { drawingDuration } from '../shared/game.ts'
import { readDrawing } from './drawing.ts'
import { choosePrompts, letterBank, promptCount } from './words.ts'

type GameRow = { id: string; host: string; guest: string | null }
type RoundRow = {
  number: number
  prompts: string
  sent: number
  letters: string | null
  answer: string | null
}
type GalleryRow = Omit<GalleryEntry, 'canPreview'> & { cursor: number; canPreview: number }
const galleryPageSize = 12

export class GameError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function openStore(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const database = new DatabaseSync(path)
  database.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      host TEXT NOT NULL,
      guest TEXT CHECK (host <> guest)
    ) STRICT;

    CREATE INDEX IF NOT EXISTS games_host ON games(host);
    CREATE INDEX IF NOT EXISTS games_guest ON games(guest);

    CREATE TABLE IF NOT EXISTS rounds (
      game_id TEXT NOT NULL REFERENCES games(id),
      number INTEGER NOT NULL,
      prompts TEXT NOT NULL,
      drawing TEXT,
      letters TEXT,
      answer TEXT,
      outcome TEXT CHECK (outcome IN ('solved', 'gave-up')),
      solved_at INTEGER CHECK (solved_at >= 0),
      CHECK ((drawing IS NULL AND letters IS NULL AND answer IS NULL AND outcome IS NULL) OR
             (drawing IS NOT NULL AND letters IS NOT NULL AND answer IS NOT NULL)),
      PRIMARY KEY (game_id, number)
    ) STRICT;

    CREATE TABLE IF NOT EXISTS guesses (
      id INTEGER PRIMARY KEY,
      game_id TEXT NOT NULL,
      round INTEGER NOT NULL,
      word TEXT NOT NULL,
      FOREIGN KEY (game_id, round) REFERENCES rounds(game_id, number)
    ) STRICT;

    CREATE INDEX IF NOT EXISTS guesses_round ON guesses(game_id, round, id);
  `)

  if (!database.prepare('PRAGMA table_info(rounds)').all().some(column => column.name === 'solved_at')) {
    database.exec('ALTER TABLE rounds ADD COLUMN solved_at INTEGER CHECK (solved_at >= 0)')
  }

  const seatGames = database.prepare('SELECT * FROM games WHERE host = ? OR guest = ? ORDER BY rowid DESC')
  const gameById = database.prepare('SELECT * FROM games WHERE id = ?')
  const addGame = database.prepare('INSERT INTO games (id, host) VALUES (?, ?)')
  const addGuest = database.prepare('UPDATE games SET guest = ? WHERE id = ?')
  const addRound = database.prepare('INSERT INTO rounds (game_id, number, prompts) VALUES (?, ?, ?)')
  const currentRound = database.prepare(`
    SELECT number, prompts, letters, answer, drawing IS NOT NULL AS sent
    FROM rounds WHERE game_id = ? ORDER BY number DESC LIMIT 1
  `)
  const roundDrawing = database.prepare('SELECT drawing FROM rounds WHERE game_id = ? AND number = ?')
  const saveDrawing = database.prepare(`
    UPDATE rounds SET drawing = ?, letters = ?, answer = ? WHERE game_id = ? AND number = ?
  `)
  const addGuess = database.prepare('INSERT INTO guesses (game_id, round, word) VALUES (?, ?, ?)')
  const finishRound = database.prepare('UPDATE rounds SET outcome = ?, solved_at = ? WHERE game_id = ? AND number = ?')
  const guessesForRound = database.prepare('SELECT word FROM guesses WHERE game_id = ? AND round = ? ORDER BY id')
  const historyQuery = `
    SELECT number AS round, answer, outcome, solved_at AS solvedAt, (
      SELECT count(*) FROM guesses WHERE guesses.game_id = rounds.game_id AND guesses.round = rounds.number
    ) AS guessCount
    FROM rounds WHERE game_id = ? AND outcome IS NOT NULL
  `
  const history = database.prepare(`${historyQuery} ORDER BY number DESC`)
  const roundSummary = database.prepare(`${historyQuery} AND number = ?`)
  const galleryQuery = `
    SELECT rounds.rowid AS cursor, game_id AS gameId, number AS round, answer, outcome,
           (outcome IS NOT NULL OR ? = CASE number % 2 WHEN 1 THEN host ELSE guest END) AS canPreview
    FROM rounds JOIN games ON games.id = rounds.game_id
    WHERE drawing IS NOT NULL AND (host = ? OR guest = ?)
  `
  const galleryPage = database.prepare(`${galleryQuery} AND rounds.rowid < ? ORDER BY rounds.rowid DESC LIMIT ?`)
  const galleryRound = database.prepare(`${galleryQuery} AND game_id = ? AND number = ?`)

  function update<Result>(operation: () => Result): Result {
    database.exec('BEGIN IMMEDIATE')
    try {
      const result = operation()
      database.exec('COMMIT')
      return result
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  }

  function loadGame(id: string): GameRow {
    const game = gameById.get(id) as GameRow | undefined
    if (!game) throw new GameError(404, 'Game not found.')
    return game
  }

  function loadRound(game: GameRow): RoundRow {
    return currentRound.get(game.id) as RoundRow
  }

  function mode(game: GameRow, round: RoundRow, session: string): GameMode {
    const drawer = round.number % 2 === 1 ? game.host : game.guest
    if (session === drawer) return round.sent ? 'waiting' : 'draw'
    if (game.host === session || game.guest === session) return round.sent ? 'guess' : 'result'
    if (round.sent && !game.guest) return 'invite'
    throw new GameError(404, 'Game not found.')
  }

  function loadDrawing(id: string, round: number): Drawing {
    const row = roundDrawing.get(id, round) as { drawing: string }
    return JSON.parse(row.drawing) as Drawing
  }

  function view(game: GameRow, round: RoundRow, session: string): GameView {
    const summary = { id: game.id, round: round.number, mode: mode(game, round, session) }
    const gameView: GameView = { ...summary, history: summary.mode === 'invite' ? [] : history.all(game.id) as RoundSummary[] }
    if (summary.mode === 'draw') gameView.prompts = JSON.parse(round.prompts) as string[]
    if (summary.mode === 'guess' || summary.mode === 'invite') {
      gameView.challenge = {
        drawing: loadDrawing(game.id, round.number),
        letters: JSON.parse(round.letters!) as string[],
        wordLength: round.answer!.length,
      }
    }
    return gameView
  }

  function requireRound(game: GameRow, session: string, number: unknown, ...allowedModes: GameMode[]): RoundRow {
    const round = loadRound(game)
    if (!allowedModes.includes(mode(game, round, session)) || round.number !== number) {
      throw new GameError(409, 'This round has changed. Open the current round to continue.')
    }
    return round
  }

  function claimGuest(game: GameRow, session: string) {
    if (game.guest) return
    addGuest.run(session, game.id)
    game.guest = session
  }

  function complete(game: GameRow, round: RoundRow, outcome: RoundSummary['outcome'], solvedAt: number | null = null) {
    finishRound.run(outcome, solvedAt, game.id, round.number)
    const prompts = choosePrompts(JSON.parse(round.prompts) as string[])
    addRound.run(game.id, round.number + 1, JSON.stringify(prompts))
  }

  update(() => {
    const pending = database.prepare(`
      SELECT current.game_id, current.number, current.prompts, previous.prompts AS previous_prompts
      FROM rounds AS current
      LEFT JOIN rounds AS previous ON previous.game_id = current.game_id AND previous.number = current.number - 1
      WHERE current.drawing IS NULL AND json_array_length(current.prompts) < ?
    `).all(promptCount) as { game_id: string; number: number; prompts: string; previous_prompts: string | null }[]
    const savePrompts = database.prepare('UPDATE rounds SET prompts = ? WHERE game_id = ? AND number = ?')
    for (const round of pending) {
      const existing = JSON.parse(round.prompts) as string[]
      const previous = round.previous_prompts ? JSON.parse(round.previous_prompts) as string[] : []
      const added = choosePrompts([...existing, ...previous], promptCount - existing.length)
      savePrompts.run(JSON.stringify([...existing, ...added]), round.game_id, round.number)
    }
  })

  return {
    close() { database.close() },

    list(session: string): GameSummary[] {
      return (seatGames.all(session, session) as GameRow[]).map((game) => {
        const round = loadRound(game)
        return { id: game.id, round: round.number, mode: mode(game, round, session) }
      })
    },

    gallery(session: string, before = Number.MAX_SAFE_INTEGER): GalleryPage {
      const rows = galleryPage.all(session, session, session, before, galleryPageSize + 1) as GalleryRow[]
      const page = rows.slice(0, galleryPageSize)
      return {
        drawings: page.map(({ gameId, round, answer, outcome, canPreview }) => ({
          gameId, round, answer: canPreview ? answer : null, outcome, canPreview: Boolean(canPreview),
        })),
        nextCursor: rows.length > galleryPageSize ? page.at(-1)!.cursor : null,
      }
    },

    galleryDrawing(id: string, session: string, number: number): Drawing {
      const item = galleryRound.get(session, session, session, id, number) as GalleryRow | undefined
      if (!item?.canPreview) throw new GameError(404, 'Drawing not found.')
      return loadDrawing(id, number)
    },

    create(session: string): GameView {
      return update(() => {
        const id = randomBytes(16).toString('base64url')
        addGame.run(id, session)
        addRound.run(id, 1, JSON.stringify(choosePrompts()))
        const game = loadGame(id)
        return view(game, loadRound(game), session)
      })
    },

    get(id: string, session: string): GameView {
      const game = loadGame(id)
      return view(game, loadRound(game), session)
    },

    play(id: string, session: string): GameView {
      return update(() => {
        const game = loadGame(id)
        const round = loadRound(game)
        const role = mode(game, round, session)
        if (role !== 'invite' && role !== 'guess') {
          throw new GameError(409, 'There is no challenge for you to guess yet.')
        }
        claimGuest(game, session)
        return view(game, round, session)
      })
    },

    send(id: string, session: string, number: unknown, prompt: unknown, submittedDrawing: unknown): GameView {
      const drawing = readDrawing(submittedDrawing)
      if (!drawing) throw new GameError(400, 'This drawing is invalid or too detailed to send.')

      return update(() => {
        const game = loadGame(id)
        const round = requireRound(game, session, number, 'draw')
        if (typeof prompt !== 'string' || !(JSON.parse(round.prompts) as string[]).includes(prompt)) {
          throw new GameError(400, 'Choose one of the prompts for this round.')
        }
        saveDrawing.run(JSON.stringify(drawing), JSON.stringify(letterBank(prompt)), prompt, id, round.number)
        return view(game, loadRound(game), session)
      })
    },

    guess(id: string, session: string, number: unknown, tiles: unknown, replayTime: unknown): { correct: boolean; game: GameView } {
      return update(() => {
        const game = loadGame(id)
        const round = requireRound(game, session, number, 'guess', 'invite')
        const letters = JSON.parse(round.letters!) as string[]
        if (!Array.isArray(tiles) || tiles.length !== round.answer!.length || new Set(tiles).size !== tiles.length ||
            !tiles.every((tile) => Number.isInteger(tile) && tile >= 0 && tile < letters.length)) {
          throw new GameError(400, 'Fill each blank with a different tile.')
        }
        const word = tiles.map((tile) => letters[tile]!).join('').toLowerCase()
        claimGuest(game, session)
        addGuess.run(id, round.number, word)
        const correct = word === round.answer
        if (correct) {
          const solvedAt = typeof replayTime === 'number' && Number.isSafeInteger(replayTime) && replayTime >= 0
            ? Math.min(replayTime, drawingDuration(loadDrawing(id, round.number).actions))
            : null
          complete(game, round, 'solved', solvedAt)
        }
        return { correct, game: view(game, correct ? loadRound(game) : round, session) }
      })
    },

    giveUp(id: string, session: string, number: unknown): GameView {
      return update(() => {
        const game = loadGame(id)
        const round = requireRound(game, session, number, 'guess', 'invite')
        claimGuest(game, session)
        complete(game, round, 'gave-up')
        return view(game, loadRound(game), session)
      })
    },

    history(id: string, session: string, number: number): RoundDetail {
      const game = loadGame(id)
      if (game.host !== session && game.guest !== session) throw new GameError(404, 'Game not found.')

      const summary = roundSummary.get(id, number) as RoundSummary | undefined
      if (!summary) throw new GameError(404, 'Completed round not found.')

      const guesses = guessesForRound.all(id, number).map(({ word }) => word as string)
      return { ...summary, drawing: loadDrawing(id, number), guesses }
    },
  }
}
