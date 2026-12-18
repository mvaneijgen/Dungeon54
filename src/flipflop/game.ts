import { createDeck, shuffle } from '../game.ts'

export const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'] as const
export type Suit = typeof SUITS[number]
export interface Card {
  id: string
  suit: Suit
  rank: string
  value: number
  faceUp: boolean
}

export interface Game {
  columns: Card[][]
  stock: Card[]
  reserves: (Card | null)[]
  foundations: Card[][]
  moves: number
}

export type Source =
  | { kind: 'column', column: number, index: number }
  | { kind: 'reserve', index: number }

export type Destination = { kind: 'column' | 'foundation', index: number }

export function newGame(random = Math.random): Game {
  const deck = shuffle(createDeck(), random).flatMap<Card>(card => {
    if (card.suit === 'jokers') return []
    return [{ ...card, suit: card.suit, value: card.rank === 'A' ? 1 : card.value, faceUp: false }]
  })
  const columns = Array.from({ length: 5 }, () => {
    const pile = deck.splice(0, 5)
    pile[4].faceUp = true
    return pile
  })
  const reserves = deck.splice(0, 2).map(card => ({ ...card, faceUp: true }))
  return { columns, stock: deck, reserves, foundations: SUITS.map(() => []), moves: 0 }
}

function adjacent(a: Card, b: Card): boolean {
  return Math.abs(a.value - b.value) === 1
}

function selectedCards(game: Game, source: Source): Card[] {
  if (source.kind === 'reserve') {
    const card = game.reserves[source.index]
    return card ? [card] : []
  }
  const pile = game.columns[source.column]
  if (!pile?.[source.index]?.faceUp) return []
  const run = pile.slice(source.index)
  const connected = run.every((card, i) => i === 0 ||
    (card.faceUp && card.suit === run[0].suit && adjacent(run[i - 1], card)))
  return connected ? run : []
}

export function canSelect(game: Game, source: Source): boolean {
  return selectedCards(game, source).length > 0
}

export function canMove(game: Game, source: Source, destination: Destination): boolean {
  const cards = selectedCards(game, source)
  if (!cards.length) return false
  const first = cards[0]
  if (destination.kind === 'foundation') {
    const pile = game.foundations[destination.index]
    return !!pile && cards.length === 1 && first.suit === SUITS[destination.index] && first.value === pile.length + 1
  }
  if (source.kind === 'column' && source.column === destination.index) return false
  const pile = game.columns[destination.index]
  if (!pile) return false
  const top = pile.at(-1)
  return !top || adjacent(top, first)
}

export function move(game: Game, source: Source, destination: Destination): Game | null {
  if (!canMove(game, source, destination)) return null
  const next = { ...game, columns: [...game.columns], moves: game.moves + 1 }
  const cards = selectedCards(game, source)
  if (source.kind === 'reserve') {
    next.reserves = [...game.reserves]
    next.reserves[source.index] = null
  } else {
    const pile = game.columns[source.column].slice(0, source.index)
    const top = pile.at(-1)
    if (top && !top.faceUp) pile[pile.length - 1] = { ...top, faceUp: true }
    next.columns[source.column] = pile
  }
  if (destination.kind === 'foundation') {
    next.foundations = [...game.foundations]
    next.foundations[destination.index] = [...game.foundations[destination.index], ...cards]
  } else {
    next.columns[destination.index] = [...game.columns[destination.index], ...cards]
  }
  return next
}

export function dealRow(game: Game): Game | null {
  if (!game.stock.length) return null
  return {
    ...game,
    columns: game.columns.map((pile, i) => {
      const card = game.stock[i]
      return card ? [...pile, { ...card, faceUp: true }] : pile
    }),
    stock: game.stock.slice(game.columns.length),
    moves: game.moves + 1,
  }
}

export function isWon(game: Game): boolean {
  return game.foundations.every(pile => pile.length === 13)
}

export function hasMoves(game: Game): boolean {
  if (game.stock.length) return true
  const sources: Source[] = game.columns.flatMap((pile, column) =>
    pile.map((_, index) => ({ kind: 'column' as const, column, index })))
  game.reserves.forEach((card, index) => {
    if (card) sources.push({ kind: 'reserve', index })
  })
  return sources.some(source =>
    game.foundations.some((_, index) => canMove(game, source, { kind: 'foundation', index })) ||
    game.columns.some((pile, index) => {
      // Sliding an entire column into an empty one only renames the piles.
      if (!pile.length && source.kind === 'column' && source.index === 0) return false
      return canMove(game, source, { kind: 'column', index })
    }))
}
