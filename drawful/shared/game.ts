export type DrawingPoint = { x: number; y: number; time: number }

export type DrawingAction =
  | { type: 'stroke'; color: string; width: number; points: DrawingPoint[] }
  | { type: 'undo'; time: number }

export type Drawing = { actions: DrawingAction[]; aspectRatio?: number }

export function drawingDuration(actions: DrawingAction[]): number {
  const last = actions.at(-1)
  return last?.type === 'undo' ? last.time : (last?.points.at(-1)?.time ?? 0)
}

export type GameMode = 'draw' | 'invite' | 'guess' | 'waiting' | 'result'

export type GameSummary = { id: string; round: number; mode: GameMode }

export type RoundSummary = {
  round: number
  answer: string
  outcome: 'solved' | 'gave-up'
  guessCount: number
  solvedAt: number | null
}

export type RoundDetail = RoundSummary & { drawing: Drawing; guesses: string[] }

export type GalleryEntry = {
  gameId: string
  round: number
  answer: string | null
  outcome: RoundSummary['outcome'] | null
  canPreview: boolean
}

export type GalleryPage = { drawings: GalleryEntry[]; nextCursor: number | null }

export type GameView = GameSummary & {
  prompts?: string[]
  challenge?: { drawing: Drawing; letters: string[]; wordLength: number }
  history: RoundSummary[]
}
