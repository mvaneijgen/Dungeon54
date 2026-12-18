import assert from 'node:assert/strict'
import test from 'node:test'
import lantern from '../public/card-tables/lantern-patience.js'
import silk from '../public/card-tables/silk-and-spindle.js'

const card = (rank, suit = 'clubs') => ({ rank, suit })

function shuffledDeck(seed) {
  const deck = ['spades', 'hearts', 'diamonds', 'clubs'].flatMap(suit =>
    Array.from({ length: 13 }, (_, i) => card(i + 1, suit))
  )
  for (let i = deck.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor(seed / 2 ** 32 * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

test('Silk moves the whole pile one or three places left and closes the gap', () => {
  const tops = [card(4, 'hearts'), card(2), card(6), card(4), card(2, 'hearts')]
  const state = { selected: null, stock: [card(3)], piles: tops.map(top => ({ top, size: 1 })) }
  const selected = silk.act(state, 'pile-3')
  assert.equal(silk.act(selected, 'pile-1'), selected)
  assert.equal(silk.act(selected, 'pile-4'), selected)
  const folded = silk.act(selected, 'pile-0')
  assert.deepEqual(folded.piles.map(p => p.top), [tops[3], tops[1], tops[2], tops[4]])
  assert.equal(folded.piles[0].size, 2)
  const stacked = silk.act(silk.act(folded, 'pile-1'), 'pile-0')
  assert.deepEqual(stacked.piles[0], { top: tops[1], size: 3 })
  assert.equal(silk.view(stacked).status, 'playing')
  assert.deepEqual(state.piles.map(p => p.size), [1, 1, 1, 1, 1])
  assert.equal(silk.view(silk.act(stacked, 'deal')).status, 'won')
})

test('Lantern respects suit and ace strength, and moves a card only onto an empty lantern', () => {
  const state = {
    stock: [], selected: null, sparking: false, sparks: 0,
    piles: [[card(1)], [card(10), card(13)], [card(12, 'hearts'), card(2, 'diamonds')], []],
  }
  assert.equal(lantern.act(state, 'pile-0'), state)
  const discarded = lantern.act(state, 'pile-1')
  assert.deepEqual(discarded.piles[1], [card(10)])
  const selected = lantern.act(discarded, 'pile-2')
  assert.equal(lantern.act(selected, 'pile-0'), selected)
  const shifted = lantern.act(selected, 'pile-3')
  assert.deepEqual(shifted.piles[2], [card(12, 'hearts')])
  assert.deepEqual(shifted.piles[3], [card(2, 'diamonds')])
  assert.equal(state.piles[1].length, 2)
})

test('Lantern spends a spark only on a non-ace and detects both endings', () => {
  const state = {
    stock: [], selected: null, sparking: false, sparks: 1,
    piles: [[card(1), card(2)], [card(1, 'hearts')], [card(1, 'diamonds')], [card(1, 'spades')]],
  }
  assert.equal(lantern.view({ ...state, sparks: 0 }).status, 'lost')
  const sparkling = lantern.act(state, 'spark')
  assert.equal(lantern.act(sparkling, 'pile-1'), sparkling)
  const won = lantern.act(sparkling, 'pile-0')
  assert.equal(won.sparks, 0)
  assert.equal(lantern.view(won).status, 'won')
  assert.equal(lantern.act(won, 'deal'), won)
})

for (const [game, winningSeed] of [[silk, 2], [lantern, 3]]) {
  test(`${game.title} finishes shuffled deals through its visible controls`, () => {
    const endings = new Set()
    for (const seed of [1, winningSeed]) {
      const deck = shuffledDeck(seed)
      const original = structuredClone(deck)
      let state = game.newGame(deck)
      for (let move = 0; move < 200; move++) {
        const board = game.view(state)
        if (board.status !== 'playing') {
          endings.add(board.status)
          break
        }
        const cells = board.sections.flatMap(section => section.rows.flat())
        const choice = cells.find(cell => !cell.disabled && !cell.selected)
          ?? board.actions.find(action => !action.disabled)
        assert.ok(choice, 'A playable board must offer a move')
        const before = structuredClone(state)
        const next = game.act(state, choice.id)
        assert.notEqual(next, state)
        assert.deepEqual(state, before)
        state = next
      }
      assert.notEqual(game.view(state).status, 'playing')
      assert.deepEqual(deck, original)
    }
    assert.deepEqual(endings, new Set(['won', 'lost']))
  })
}
