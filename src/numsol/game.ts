export const COLOR_COUNT = { easy: 1, medium: 2, hard: 3 } as const
export const COLUMN_COUNT = 5
export const STACK_LIMIT = 9
export const GOAL = 2048
const STOCK_ROWS = { easy: 3, medium: 4, hard: 5 } as const

export type Difficulty = keyof typeof COLOR_COUNT
export interface Card {
  id: number
  pairId?: number
  color: number
  value: number
  faceUp: boolean
}
export interface Game {
  difficulty: Difficulty
  columns: Card[][]
  reserves: (Card | null)[]
  // The next row is stored in left-to-right column order.
  stock: Card[]
  moves: number
}

// Columns 0–4 are the tableau. The next two indices are the single-card reserves.
export interface Source { column: number; index: number }
export interface Move { source: Source; destination: number }

export function newGame(difficulty: Difficulty = 'easy', random = Math.random): Game {
  const colors = COLOR_COUNT[difficulty]
  const columns: Card[][] = Array.from({ length: COLUMN_COUNT }, () => [])
  const stock: Card[] = []
  let nextId = 0
  const choose = <T>(items: T[]) => items[Math.floor(random() * items.length)]!
  const createCard = (color: number, value: number, pairId?: number): Card =>
    ({ id: ++nextId, color, value, pairId, faceUp: false })
  function split(card: Card): Card {
    card.value /= 2
    return createCard(card.color, card.value, card.id)
  }
  function shortest(available: Card[][]): Card[] {
    const minHeight = Math.min(...available.map(pile => pile.length))
    const tied = available.filter(pile => pile.length === minHeight)
    const smallest = Math.min(...tied.map(pile => pile.at(-1)?.value ?? 0))
    return choose(tied.filter(pile => (pile.at(-1)?.value ?? 0) === smallest))
  }

  // Build the deal backwards so each split can be reversed by a legal merge.
  for (let color = 0; color < colors; color++) {
    const first = shortest(columns)
    const card = createCard(color, GOAL / 2)
    first.push(card)
    shortest(columns.filter(pile => pile !== first)).push(createCard(color, GOAL / 2, card.id))
  }

  // Use a different parent for each suit and keep its stock chain in separate columns.
  const stockParents = Array.from({ length: colors }, (_, color) =>
    columns.indexOf(choose(columns.filter(pile => pile.at(-1)?.color === color))))
  const otherColumns = columns.map((_, column) => column).filter(column => !stockParents.includes(column))
  for (let rowIndex = 0; rowIndex < STOCK_ROWS[difficulty]; rowIndex++) {
    const groups = stockParents.map(() => [] as number[])
    const openColumns = otherColumns.slice()
    const offset = Math.floor(random() * colors)
    for (let i = 0; openColumns.length; i++) {
      const column = openColumns.splice(Math.floor(random() * openColumns.length), 1)[0]!
      groups[(offset + i) % colors]!.push(column)
    }
    const row: Card[] = []
    for (const [color, origin] of stockParents.entries()) {
      let parent = columns[origin]!.at(-1)!
      // Return the last twin to the origin so it can merge its way back to the parent.
      for (const column of [...groups[color]!, origin]) {
        parent = split(parent)
        row[column] = parent
      }
    }
    stock.unshift(...row)
  }

  const targetHeight = colors === 1 ? 4 : 5
  for (let boardSize = colors * 2; boardSize < COLUMN_COUNT * targetHeight; boardSize++) {
    const choices = []
    for (const pile of columns) {
      const card = pile.at(-1)
      // The split and its reversal must leave the cards underneath in place.
      const underneath = pile.at(-2)
      if (!card || card.value <= 2) continue
      if (underneath?.color === card.color && (underneath.value === card.value || underneath.value === card.value / 2)) continue
      // Keep each color visible. Cover a different color only if another column still shows it.
      const destinations = columns.filter(other => {
        if (other === pile || other.length > targetHeight) return false
        const top = other.at(-1)
        if (!top) return true
        if (top.color === card.color) return top.value !== card.value / 2
        return columns.some(p => p !== other && p.at(-1)?.color === top.color)
      })
      if (destinations.length) choices.push({ card, destinations })
    }
    if (!choices.length) break
    const largest = Math.max(...choices.map(({ card }) => card.value))
    const { card, destinations } = choose(choices.filter(({ card }) => card.value >= largest / 4))
    shortest(destinations).push(split(card))
  }
  return { difficulty, columns: columns.map(revealPile), reserves: [null, null], stock, moves: 0 }
}

function pileAt(game: Game, column: number): Card[] {
  if (column < COLUMN_COUNT) return game.columns[column] ?? []
  const card = game.reserves[column - COLUMN_COUNT]
  return card ? [card] : []
}

export function canSelect(game: Game, source: Source): boolean {
  const pile = pileAt(game, source.column)
  if (!pile[source.index]?.faceUp) return false
  return pile.slice(source.index + 1).every((card, offset) =>
    card.faceUp && card.value * 2 === pile[source.index + offset]!.value)
}

function matches(a: Card, b: Card): boolean {
  return a.value === b.value && a.color === b.color
}

export function mergeValues(card: Card, pile: readonly Card[]): number[] {
  const values: number[] = []
  let value = card.value
  for (let index = pile.length - 1; index >= 0; index--) {
    const target = pile[index]!
    if (target.value !== value || target.color !== card.color) break
    value *= 2
    values.push(value)
    if (value >= GOAL) break
  }
  return values
}

function stackCard(pile: Card[], card: Card) {
  const values = mergeValues(card, pile)
  const value = values.at(-1)
  if (value === undefined) {
    pile.push(card)
  } else {
    const target = pile[pile.length - values.length]!
    pile.length -= values.length
    if (value < GOAL) pile.push({ ...target, value, faceUp: true })
  }
}

export function revealPile(cards: readonly Card[]): Card[] {
  const pile: Card[] = []
  for (const card of cards) stackCard(pile, { ...card, faceUp: true })
  return pile
}

function moveDestination(game: Game, source: Source, destination: number): Card[] | null {
  if (!Number.isInteger(destination) || destination < 0 || destination >= COLUMN_COUNT + game.reserves.length ||
      source.column === destination || !canSelect(game, source)) return null
  const cards = pileAt(game, source.column).slice(source.index)
  const pile = pileAt(game, destination).slice()
  const head = cards[0]!
  const target = pile.at(-1)
  if (destination >= COLUMN_COUNT) {
    if (cards.length !== 1 || (target ? !matches(head, target) : source.column >= COLUMN_COUNT)) return null
  } else if (target && (!target.faceUp || (head.value * 2 !== target.value && !matches(head, target)))) {
    return null
  }
  for (const card of cards) stackCard(pile, card)
  return pile.length <= STACK_LIMIT ? pile : null
}

export function canMove(game: Game, source: Source, destination: number): boolean {
  return moveDestination(game, source, destination) !== null
}

export function move(game: Game, source: Source, destination: number): Game | null {
  const to = moveDestination(game, source, destination)
  if (!to) return null
  const from = pileAt(game, source.column).slice(0, source.index)
  const next = { ...game, columns: game.columns.slice(), reserves: game.reserves.slice(), moves: game.moves + 1 }
  function replacePile(column: number, cards: Card[]) {
    const front = cards.at(-1)
    if (front && !front.faceUp) cards[cards.length - 1] = { ...front, faceUp: true }
    if (column < COLUMN_COUNT) next.columns[column] = cards
    else next.reserves[column - COLUMN_COUNT] = cards[0] ?? null
  }
  replacePile(source.column, from)
  replacePile(destination, to)
  return next
}

export function canDraw(game: Game): boolean {
  return game.stock.length >= COLUMN_COUNT && game.columns.every(pile => pile.length < STACK_LIMIT)
}

export function draw(game: Game): Game | null {
  if (!canDraw(game)) return null
  const columns = game.columns.map((cards, column) => {
    const pile = cards.slice()
    stackCard(pile, { ...game.stock[column]!, faceUp: true })
    return pile
  })
  return { ...game, columns, stock: game.stock.slice(COLUMN_COUNT), moves: game.moves + 1 }
}

export function findMove(game: Game): Move | null {
  let best: Move | null = null
  let bestRank = -1
  const pileCount = COLUMN_COUNT + game.reserves.length
  for (let column = 0; column < pileCount; column++) {
    const pile = pileAt(game, column)
    for (let index = 0; index < pile.length; index++) {
      const source = { column, index }
      for (let destination = 0; destination < pileCount; destination++) {
        if (!canMove(game, source, destination)) continue
        const target = pileAt(game, destination).at(-1)
        const candidate = { source, destination }
        if (target && matches(pile[index]!, target)) return candidate
        const reveals = index > 0 && !pile[index - 1]!.faceUp
        const rank = Number(reveals) * 4 + Number(destination < COLUMN_COUNT) * 2 + Number(target !== undefined)
        if (rank > bestRank) {
          best = candidate
          bestRank = rank
        }
      }
    }
  }
  return best
}

export function findHint(game: Game): Move | 'stock' | null {
  const fronts = Array.from({ length: COLUMN_COUNT + game.reserves.length }, (_, i) => pileAt(game, i).at(-1))
  const newest = Math.max(0, ...fronts.map(card => card?.id ?? 0))
  const canTakeStock = canDraw(game)
  if (canTakeStock && game.stock.slice(0, COLUMN_COUNT).some(card => card.id > newest)) return 'stock'

  // On the original deal, returning the newest twin to its parent exactly reverses a split.
  const column = fronts.findIndex(card => card?.id === newest)
  const twin = fronts[column]
  if (twin?.pairId !== undefined) {
    const destination = fronts.findIndex(card => card && card.id === twin.pairId && matches(twin, card))
    const source = { column, index: pileAt(game, column).length - 1 }
    if (canMove(game, source, destination)) return { source, destination }
  }

  const suggestion = findMove(game)
  if (suggestion && canTakeStock) {
    const target = fronts[suggestion.destination]
    const head = pileAt(game, suggestion.source.column)[suggestion.source.index]!
    if (target && matches(head, target)) return suggestion
  }
  return canTakeStock ? 'stock' : suggestion
}

export function hasMoves(game: Game): boolean {
  return canDraw(game) || findMove(game) !== null
}

export function isWon(game: Game): boolean {
  return game.columns.every(pile => !pile.length) && game.reserves.every(card => !card) && !game.stock.length
}
