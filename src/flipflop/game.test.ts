import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SUITS, canMove, canSelect, dealRow, hasMoves, isWon, move, newGame } from './game.ts'
import type { Card, Game, Source, Suit } from './game.ts'

function card(value: number, suit: Suit = 'hearts', faceUp = true): Card {
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
  return { id: `${suit}-${value}`, suit, rank: ranks[value - 1], value, faceUp }
}

function board(columns: Card[][]): Game {
  return {
    columns: Array.from({ length: 5 }, (_, i) => columns[i] ?? []),
    reserves: [null, null], foundations: SUITS.map(() => []), stock: [], moves: 0,
  }
}

const from = (column: number, index: number): Source => ({ kind: 'column', column, index })
const to = (index: number) => ({ kind: 'column' as const, index })
const foundation = (suit: Suit) => ({ kind: 'foundation' as const, index: SUITS.indexOf(suit) })

test('deals a complete 52-card deck across columns, stock and reserves', () => {
  const game = newGame(() => 0.5)
  const cards = [...game.columns.flat(), ...game.stock, ...game.reserves.filter(card => card !== null)]
  assert.equal(cards.length, 52)
  assert.equal(new Set(cards.map(card => card.id)).size, 52)
  assert.deepEqual(game.columns.map(pile => pile.map(card => card.faceUp)),
    Array.from({ length: 5 }, () => [false, false, false, false, true]))
  assert.equal(game.stock.length, 25)
  assert.equal(game.stock.every(card => !card.faceUp), true)
  assert.equal(game.reserves.filter(card => card?.faceUp).length, 2)
  assert.equal(cards.filter(card => card.rank === 'A' && card.value === 1).length, 4)
})

test('stacks in either direction, ignores destination suit and keeps A and K apart', () => {
  const game = board([[card(6)], [card(5, 'clubs')], [card(7, 'spades')], [card(1)], [card(13)]])
  assert.ok(canMove(game, from(0, 0), to(1)))
  assert.ok(canMove(game, from(0, 0), to(2)))
  assert.equal(canMove(game, from(3, 0), to(4)), false)
  assert.equal(move(game, from(0, 0), to(0)), null)
})

test('moves only connected same-suit groups, exposing the next card without changing history', () => {
  const game = board([[card(10, 'hearts', false), card(5), card(6), card(7)], [card(4, 'clubs')],
    [card(5), card(6, 'spades')], [card(4), card(8)]])
  assert.equal(canSelect(game, from(0, 0)), false)
  assert.equal(canSelect(game, from(2, 0)), false)
  assert.equal(canSelect(game, from(3, 0)), false)
  assert.equal(canMove(game, from(0, 1), foundation('hearts')), false)
  const next = move(game, from(0, 1), to(1))!
  assert.deepEqual(next.columns[1].map(card => card.value), [4, 5, 6, 7])
  assert.ok(next.columns[0][0].faceUp)
  assert.equal(next.moves, 1)
  assert.equal(game.columns[0][0].faceUp, false)
  assert.equal(game.columns[0].length, 4)
  assert.ok(canMove(game, from(0, 1), to(4)))
})

test('a reserve leaves its slot once and only an exposed single card can advance its suit', () => {
  const game = board([[card(2)]])
  game.reserves = [card(1), card(6)]
  const reserve = { kind: 'reserve' as const, index: 0 }
  assert.equal(canMove(game, from(0, 0), foundation('hearts')), false)
  assert.equal(canMove(game, reserve, foundation('clubs')), false)
  const next = move(game, reserve, foundation('hearts'))!
  assert.equal(next.reserves[0], null)
  assert.ok(game.reserves[0])
  assert.equal(canSelect(next, reserve), false)
  assert.ok(canMove(next, from(0, 0), foundation('hearts')))
  assert.ok(canMove(next, { ...reserve, index: 1 }, to(1)))
})

test('stock deals five face-up cards, including onto empty columns, and exhausts exactly once', () => {
  const original = newGame(() => 0.7)
  let game = { ...original, columns: [[], ...original.columns.slice(1)] }
  const start = game
  for (let row = 1; row <= 5; row++) {
    const previous = game
    game = dealRow(game)!
    assert.deepEqual(game.columns.map(pile => pile.at(-1)?.id), previous.stock.slice(0, 5).map(card => card.id))
    assert.ok(game.columns.every(pile => pile.at(-1)?.faceUp))
    assert.equal(game.moves, row)
  }
  assert.equal(game.columns[0].length, 5)
  assert.equal(dealRow(game), null)
  assert.equal(start.columns[0].length, 0)
  assert.equal(start.stock.length, 25)
})

test('detects a blocked tableau and wins when all four foundations are full', () => {
  const stuck = board([[card(4)], [card(8)]])
  assert.equal(hasMoves(stuck), false)
  stuck.reserves[1] = card(11)
  assert.ok(hasMoves(stuck))
  let game = board(SUITS.map(suit =>
    Array.from({ length: 13 }, (_, i) => card(13 - i, suit, i === 12))))
  for (const [column, suit] of SUITS.entries()) {
    for (let index = 12; index >= 0; index--) {
      assert.equal(isWon(game), false)
      assert.ok(hasMoves(game))
      game = move(game, from(column, index), foundation(suit))!
    }
  }
  assert.ok(isWon(game))
  assert.equal(hasMoves(game), false)
  assert.equal(game.moves, 52)
})
