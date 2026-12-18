import assert from 'node:assert/strict'
import test from 'node:test'
import relay from '../public/card-tables/rookery-relay.js'

const suits = ['spades', 'hearts', 'diamonds', 'clubs']
const fullDeck = suits.flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ rank: i + 1, suit })))

function shuffle(seed) {
  const deck = fullDeck.slice()
  for (let i = deck.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor(seed / 2 ** 32 * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function finishRoute(state, flightsLeft) {
  if (state.delivered === 4) return state
  if (!flightsLeft) return
  const { rows } = relay.view(state).sections[0]
  for (const slot of rows.flat().filter(slot => !slot.disabled)) {
    const finish = finishRoute(relay.act(state, slot.id), flightsLeft - 1)
    if (finish) return finish
  }
}

test('shuffled deals replay exactly and each has a seven-flight route delivering all four parcels', () => {
  const layouts = new Set()
  for (let seed = 0; seed < 80; seed++) {
    const deck = Object.freeze(shuffle(seed))
    const start = relay.newGame(deck)
    assert.deepEqual(relay.newGame(deck), start)
    assert.equal(new Set(start.board).size, 16)
    assert.deepEqual(start.board.map(card => card.rank).sort((a, b) => a - b),
      [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 11, 11, 11, 11])
    layouts.add(start.board.map(card => card.rank).join(','))
    const finish = finishRoute(start, 7)
    assert.ok(finish, `missing route in deal ${seed}`)
    assert.equal(relay.view(finish).status, 'won')
    assert.equal(relay.act(finish, 'roof-0'), finish)
  }
  assert.equal(layouts.size, 80)
})

test('numbered roofs require an exact straight flight, including across a closed roof', () => {
  const board = Array(16).fill(null)
  for (const [square, rank] of [[0, 2], [2, 11], [3, 1], [6, 3], [8, 1], [10, 2], [14, 11]]) {
    board[square] = { rank, suit: 'clubs' }
  }
  const start = { board, rook: 0, delivered: 0 }
  const enabled = state => relay.view(state).sections[0].rows.flat().filter(slot => !slot.disabled).map(slot => slot.id)
  assert.deepEqual(enabled(start), ['roof-2', 'roof-8'])
  for (const bad of ['roof-0', 'roof-1', 'roof-3', 'roof-6', 'roof-02', 'reset']) {
    assert.equal(relay.act(start, bad), start)
  }
  const atJack = relay.act(start, 'roof-2')
  assert.equal(atJack.delivered, 1)
  assert.equal(atJack.board[0], null)
  assert.equal(start.board[0].rank, 2)
  assert.deepEqual(enabled(atJack), ['roof-3', 'roof-6', 'roof-10', 'roof-14'])
  const atAce = relay.act(atJack, 'roof-3')
  assert.equal(atAce.delivered, 1)
  assert.equal(relay.view(atAce).status, 'lost')
  assert.equal(relay.act(atAce, 'roof-2'), atAce)
})
