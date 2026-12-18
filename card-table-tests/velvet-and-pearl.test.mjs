import assert from 'node:assert/strict'
import test from 'node:test'
import ledger from '../public/card-tables/velvet-ledger.js'
import parade from '../public/card-tables/pearl-parade.js'

const suits = ['hearts', 'spades', 'diamonds', 'clubs']
const deck = suits.flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 })))

function dealFirst(cards) {
  return [...cards, ...deck.filter(card => !cards.some(c => c.rank === card.rank && c.suit === card.suit))]
}

test('Velvet Ledger scores all poker hands, including both ace straights, in either direction', () => {
  const hands = [
    [[1, 3, 5, 7, 9], 0], [[2, 2, 5, 7, 9], 2], [[2, 2, 5, 5, 9], 5],
    [[4, 4, 4, 2, 9], 10], [[2, 3, 4, 5, 6], 15], [[1, 2, 3, 4, 5], 15],
    [[1, 10, 11, 12, 13], 15], [[12, 13, 1, 2, 3], 0], [[1, 3, 5, 7, 9], 20, true],
    [[4, 4, 4, 2, 2], 25], [[4, 4, 4, 4, 2], 50], [[3, 4, 5, 6, 7], 75, true],
    [[1, 10, 11, 12, 13], 100, true],
  ]
  for (const [ranks, points, flush] of hands) {
    const cards = ranks.map((rank, i) => ({ rank, suit: suits[flush ? 0 : i % 4] }))
    for (const stride of [1, 5]) {
      let state = ledger.newGame(dealFirst(cards))
      for (let i = 0; i < 5; i++) {
        assert.equal(ledger.view(state).stats[0].value, '0 / 75')
        state = ledger.act(state, `cell-${stride * i}`)
      }
      assert.equal(ledger.view(state).stats[0].value, `${points} / 75`)
    }
  }
})

test('Velvet Ledger plays all 25 placements, protects history and locks winning and losing deals', () => {
  const lowHands = Array.from({ length: 25 }, (_, i) => {
    const r = Math.floor(i / 5), c = i % 5
    return { rank: 1 + (3 * r + 2 * c) % 13, suit: suits[(r + c) % 4] }
  })
  for (const [cards, outcome] of [[dealFirst(lowHands), 'lost'], [deck, 'won']]) {
    let state = ledger.newGame(cards)
    const opening = structuredClone(state)
    assert.equal(ledger.act(state, 'cell-25'), state)
    for (let i = 0; i < 25; i++) {
      assert.equal(ledger.view(state).status, 'playing')
      const before = state
      state = ledger.act(state, `cell-${i}`)
      assert.equal(before.board[i], null)
      assert.deepEqual(state.board[i], cards[i])
      assert.equal(ledger.act(state, `cell-${i}`), state)
    }
    assert.equal(ledger.view(state).status, outcome)
    assert.equal(ledger.act(state, 'cell-0'), state)
    assert.deepEqual(ledger.newGame(cards), opening)
  }
})

test('Pearl Parade starts blocked shuffles with a playable pair and preserves every card', () => {
  const input = structuredClone(deck)
  const state = parade.newGame(input)
  assert.deepEqual(input, deck)
  assert.equal(new Set([...state.board, ...state.stock]).size, 52)
  assert.equal(state.board[0].rank, state.board[1].rank)
  assert.deepEqual(parade.newGame(input), state)
  assert.equal(parade.act(state, 'gather'), state)
})

test('Pearl Parade matches diagonals, rejects row wrapping, and gathers across rows in order', () => {
  const board = Array(25).fill(null)
  for (const [i, suit] of [[4, 'hearts'], [5, 'clubs'], [9, 'spades'], [13, 'diamonds']]) board[i] = { rank: 3, suit }
  const initial = { board, selected: null, stock: [deck[0]] }
  const selected = parade.act(initial, 'cell-4')
  assert.equal(parade.act(selected, 'cell-4').selected, null)
  assert.equal(parade.act(selected, 'cell-0'), selected)
  assert.equal(parade.act(selected, 'cell-5').board, board)
  const removed = parade.act(parade.act(initial, 'cell-9'), 'cell-13')
  assert.deepEqual(removed.board.filter(Boolean), [board[4], board[5]])
  assert.equal(initial.board.filter(Boolean).length, 4)
  const gathered = parade.act(removed, 'gather')
  assert.deepEqual(gathered.board.slice(0, 3), [board[4], board[5], deck[0]])
  assert.equal(gathered.board.length, 25)
  assert.equal(gathered.stock.length, 0)
  assert.equal(parade.act(gathered, 'gather'), gathered)
  const end = parade.act(parade.act(gathered, 'cell-0'), 'cell-1')
  assert.equal(parade.view(end).status, 'playing') // One final slide is available.
  const lost = parade.act(end, 'gather')
  assert.equal(parade.view(lost).status, 'lost')
  assert.equal(parade.act(lost, 'cell-0'), lost)
})

test('Pearl Parade can finish a full deal, including the final gather with an empty stock', () => {
  const cards = deck.slice().sort((a, b) => a.rank - b.rank)
  let state = parade.newGame(cards)
  for (let pair = 0; pair < 26; pair++) {
    assert.equal(parade.view(state).status, 'playing')
    state = parade.act(parade.act(state, 'cell-0'), 'cell-1')
    if (pair < 25) state = parade.act(state, 'gather')
  }
  assert.equal(parade.view(state).status, 'won')
  assert.equal(parade.view(state).stats[0].value, '26 / 26')
  assert.equal(parade.act(state, 'gather'), state)
})
