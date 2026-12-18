import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  COLOR_COUNT, COLUMN_COUNT, GOAL, canDraw, canMove, canSelect, draw, findHint, findMove, hasMoves, isWon, move, newGame, revealPile,
} from './game.ts'
import type { Card, Difficulty, Game } from './game.ts'

let id = 0
const card = (value: number, color = 0, faceUp = true): Card => ({ id: ++id, color, value, faceUp })
const from = (column: number, index = 0) => ({ column, index })
const board = (...columns: Card[][]): Game => ({
  columns: Array.from({ length: COLUMN_COUNT }, (_, i) => columns[i] ?? []),
  stock: [], reserves: [null, null], moves: 0, difficulty: 'easy',
})

test('only move a face-up halving run onto a destination one rank higher', () => {
  const game = board([card(16, 0, false), card(64), card(32, 1)], [card(128, 2)], [card(256)])
  assert.equal(canSelect(game, from(0)), false)
  assert.equal(canMove(game, from(0, 1), 2), false)
  const next = move(game, from(0, 1), 1)!
  assert.deepEqual(next.columns[1].map(card => card.value), [128, 64, 32])
  assert.ok(next.columns[0][0]!.faceUp)
  assert.equal(game.columns[0][0]!.faceUp, false)
  assert.equal(game.columns[0].length, 3)
  assert.equal(next.moves, 1)
  assert.equal(canSelect(board([card(4), card(8)]), from(0)), false)
  assert.equal(canMove(board([card(64), card(16)], [card(128)]), from(0), 1), false)
})

test('equal ranks require matching colors, and a merge leaves smaller cards in the moving run intact', () => {
  const game = board([card(16), card(8)], [card(16)], [card(16, 1)])
  assert.equal(canMove(game, from(0), 2), false)
  assert.equal(canMove(game, from(0), 0), false)
  const next = move(game, from(0), 1)!
  assert.deepEqual(next.columns[1].map(card => card.value), [32, 8])
  assert.equal(next.columns[0].length, 0)
  assert.equal(move(next, from(2), 1), null)
})

test('empty columns accept a valid run or a single card from a reserve', () => {
  const game = board([card(64, 2), card(32, 1)], [card(16), card(4)])
  game.reserves[0] = card(1024, 1)
  assert.equal(canMove(game, from(1), 2), false)
  const next = move(game, from(0), 2)!
  assert.deepEqual(next.columns[2], game.columns[0])
  assert.equal(next.columns[0].length, 0)
  const fromReserve = move(next, from(5), 0)!
  assert.deepEqual(fromReserve.columns[0], [game.reserves[0]])
  assert.equal(fromReserve.reserves[0], null)
})

test('nine-card cap uses the height after a merge', () => {
  const fullPile = Array.from({ length: 9 }, () => card(8))
  const game = board(fullPile, [card(4)], [card(8)], [card(8), card(4)])
  assert.equal(canMove(game, from(1), 0), false)
  assert.equal(move(game, from(2), 0)!.columns[0].length, 9)
  assert.equal(canMove(game, from(3), 0), false)
})

test('a merge chains through adjacent matches and checks the cap after the entire chain', () => {
  const game = board([card(8), card(4), card(2)], [
    card(256), card(128), card(64), card(32), card(16), card(64, 1), card(32), card(16), card(8),
  ])
  const next = move(game, from(0), 1)!
  assert.deepEqual(next.columns[1].map(card => card.value), [256, 128, 64, 32, 16, 64, 64, 4, 2])
  assert.equal(next.columns[1][6]!.color, 0)
  assert.equal(next.moves, 1)
  assert.equal(next.columns[0].length, 0)
  assert.equal(game.columns[1].at(-1)!.value, 8)
})

test('a chain reaching 2048 clears the whole matching run', () => {
  const game = board([card(512)], [card(1024), card(512)])
  assert.ok(isWon(move(game, from(0), 1)!))
})

test('revealing a column resolves buried matches and chains without taking a turn', () => {
  const cards = [card(32, 0, false), card(16, 0, false), card(8, 0, false), card(8, 0, false), card(64, 1, false)]
  const pile = revealPile(cards)
  assert.deepEqual(pile.map(card => [card.value, card.color, card.faceUp]), [[64, 0, true], [64, 1, true]])
  assert.equal(cards[0]!.faceUp, false)
  assert.equal(cards[0]!.value, 32)
})

test('two reserves hold one card each and accept matching merges', () => {
  const game = board([card(16), card(8)], [card(8)])
  assert.equal(canMove(game, from(0), 5), false)
  const parked = move(game, from(0, 1), 5)!
  assert.equal(canMove(parked, from(5), 6), false)
  assert.equal(move(parked, from(1), 5)!.reserves[0]!.value, 16)
})

test('stock deals one card per column, refills empty columns, and resolves any matches together', () => {
  const game = board([card(32), card(16), card(8)], [card(16)], [], [card(64), card(32)], [card(8, 1)])
  game.reserves = [card(4), card(2)]
  game.stock = [8, 4, 32, 8, 8, 2, 2, 2, 2, 2].map((value, i) => card(value, Number(i === 4), false))
  const next = draw(game)!
  assert.deepEqual(next.columns.map(pile => pile.map(card => card.value)), [[64], [16, 4], [32], [64, 32, 8], [16]])
  assert.ok(next.columns.every(pile => pile.at(-1)!.faceUp))
  assert.deepEqual(next.reserves, game.reserves)
  assert.equal(next.stock.length, 5)
  assert.equal(next.moves, 1)
  assert.equal(game.stock.length, 10)
  assert.equal(game.columns[2].length, 0)
  assert.equal(draw(next)!.stock.length, 0)
  assert.equal(draw(draw(next)!), null)
})

test('stock waits for room in every column', () => {
  const game = board(Array.from({ length: 9 }, () => card(64)))
  game.stock = Array.from({ length: 5 }, () => card(8, 0, false))
  assert.equal(canDraw(game), false)
  assert.equal(draw(game), null)
  assert.ok(canDraw(move(game, from(0, 8), 5)!))
})

test('2048 clears the merged card, reveals the destination, and win checks pockets and stock too', () => {
  const game = board([card(1024)], [card(1024, 1, false), card(1024)], [card(1024, 1)])
  const next = move(game, from(0), 1)!
  assert.ok(next.columns[1][0]!.faceUp)
  assert.equal(next.columns[1].length, 1)
  const cleared = move(next, from(1), 2)!
  assert.ok(isWon(cleared))
  assert.equal(hasMoves(cleared), false)
  cleared.stock = Array.from({ length: 5 }, () => card(8, 0, false))
  assert.equal(isWon(cleared), false)
  assert.ok(hasMoves(cleared))
  assert.equal(isWon(draw(cleared)!), false)
})

test('report a blocked game, and prefer a merge over parking a card', () => {
  const blocked = board(...[2, 8, 32, 128, 512].map(value => [card(value)]))
  blocked.reserves = [card(2, 1), card(8, 2)]
  assert.equal(hasMoves(blocked), false)
  assert.equal(isWon(blocked), false)
  const game = board([card(32)], [card(4)], [card(4)])
  const hint = findMove(game)!
  assert.equal(game.columns[hint.source.column]![hint.source.index]!.value, 4)
  assert.equal(game.columns[hint.destination]!.at(-1)!.value, 4)
})

test('prefer a legal move onto an occupied column over relocating a pile to an empty column', () => {
  const game = board([card(64)], [], [card(128)])
  assert.deepEqual(findMove(game), { source: from(0), destination: 2 })
})

test('hints draw before cycling between a reserve and a column', () => {
  const game = board([card(64)])
  game.stock = Array.from({ length: 5 }, () => card(8, 0, false))
  game.reserves = [card(2), null]
  assert.equal(findHint(game), 'stock')
})

test('hints solve fresh deals using every stock row at each difficulty', () => {
  const stockRows = { easy: 3, medium: 4, hard: 5 }
  for (const difficulty of Object.keys(COLOR_COUNT) as Difficulty[]) {
    for (let seed = 1; seed <= 20; seed++) {
      let state = seed
      let game = newGame(difficulty, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return state / 2 ** 32
      })
      const cards = [...game.columns.flat(), ...game.stock]
      assert.equal(new Set(cards.map(card => card.id)).size, cards.length)
      assert.ok(game.columns.every(pile => pile.length > 0 && pile.length <= 9 && pile.every(card => card.faceUp)))
      assert.ok(game.columns.every(pile => pile.every((card, index) => {
        const underneath = pile[index - 1]
        return underneath?.value !== card.value || underneath.color !== card.color
      })))
      assert.equal(game.stock.length, stockRows[difficulty] * COLUMN_COUNT)
      assert.ok(game.stock.every(card => !card.faceUp && card.value >= 2))
      for (let offset = 0; offset < game.stock.length; offset += COLUMN_COUNT) {
        const row = game.stock.slice(offset, offset + COLUMN_COUNT)
        assert.equal(new Set(row.map(card => card.color)).size, COLOR_COUNT[difficulty])
      }
      assert.equal(new Set(game.columns.map(pile => pile.at(-1)!.color)).size, COLOR_COUNT[difficulty])
      for (let color = 0; color < COLOR_COUNT[difficulty]; color++) {
        assert.equal(cards.filter(card => card.color === color).reduce((sum, card) => sum + card.value, 0), GOAL)
      }
      const maxMoves = cards.length - COLOR_COUNT[difficulty] + stockRows[difficulty]
      let draws = 0
      for (let turn = 0; turn < maxMoves && !isWon(game); turn++) {
        const hint = findHint(game)
        assert.ok(hint, `${difficulty}, seed ${seed}, move ${turn}`)
        if (hint === 'stock') draws++
        const next = hint === 'stock' ? draw(game) : move(game, hint.source, hint.destination)
        assert.ok(next)
        game = next
      }
      assert.ok(isWon(game))
      assert.equal(draws, stockRows[difficulty])
    }
  }
})
