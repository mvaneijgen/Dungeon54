import assert from 'node:assert/strict'
import test from 'node:test'
import crownfall from '../public/card-tables/crownfall.js'
import tideglass from '../public/card-tables/tideglass.js'

const card = (rank, suit = 'spades') => ({ rank, suit })
const deck = ['spades', 'hearts', 'diamonds', 'clubs'].flatMap(suit =>
  Array.from({ length: 13 }, (_, i) => card(i + 1, suit)))

function shuffle(seed) {
  const cards = deck.slice()
  for (let i = cards.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = seed % (i + 1)
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

test('Tideglass deals 30 shoal cards, a current and 21 stock cards', () => {
  const original = Object.freeze(shuffle(4))
  const state = tideglass.newGame(original)
  assert.deepEqual(state.shoals.map(shoal => shoal.length), [5, 5, 5, 5, 5, 5])
  assert.equal(state.stock.length, 21)
  assert.deepEqual([...state.shoals.flat(), state.current, ...state.stock], original)
  assert.equal(tideglass.act(state, 'buried-0-0'), state)
})

test('Tideglass wraps at ace and checks the exposed card', () => {
  const state = { shoals: [[card(2), card(13)], [card(7)]], current: card(1), stock: [], wildAvailable: false, wildArmed: false }
  assert.equal(tideglass.act(state, 'shoal-1'), state)
  const next = tideglass.act(state, 'shoal-0')
  assert.equal(next.current.rank, 13)
  assert.equal(next.shoals[0].length, 1)
  assert.equal(state.shoals[0].length, 2)
  assert.equal(tideglass.view(next).status, 'lost')
  const win = tideglass.act({ ...state, shoals: [[card(13)]] }, 'shoal-0')
  assert.equal(tideglass.view(win).status, 'won')
  assert.equal(tideglass.act(win, 'draw'), win)
})

test('Wild Tide spends its charge only when playing the chosen card', () => {
  const state = { shoals: [[card(3)], [card(6)]], current: card(9), stock: [card(12)], wildAvailable: true, wildArmed: false }
  const armed = tideglass.act(state, 'wild')
  assert.deepEqual(tideglass.act(armed, 'wild'), state)
  const drawn = tideglass.act(armed, 'draw')
  assert.equal(drawn.current.rank, 12)
  assert.equal(drawn.wildArmed, false)
  assert.equal(drawn.wildAvailable, true)
  assert.equal(tideglass.view(drawn).status, 'playing')
  const used = tideglass.act(tideglass.act(drawn, 'wild'), 'shoal-0')
  assert.equal(used.wildAvailable, false)
  assert.equal(tideglass.view(used).status, 'lost')
  assert.equal(tideglass.act(used, 'wild'), used)
})

test('Crownfall enforces covered stones, shows previous waste and ends on the last stone', () => {
  const board = Array(28).fill(null)
  board[15] = card(12)
  board[21] = card(13)
  board[22] = card(8)
  const state = { board, stock: [], waste: [card(1), card(5)], selected: null }
  assert.equal(crownfall.act(state, 'stone-15'), state)
  const noKing = crownfall.act(state, 'stone-21')
  assert.equal(board[21].rank, 13)
  assert.equal(noKing.board[21], null)
  const selected = crownfall.act(noKing, 'stone-22')
  assert.deepEqual(crownfall.act(selected, 'stone-22'), noKing)
  const pair = crownfall.act(selected, 'waste')
  assert.equal(pair.waste.at(-1).rank, 1)
  const win = crownfall.act(crownfall.act(pair, 'waste'), 'stone-15')
  assert.equal(crownfall.view(win).status, 'won')
  assert.equal(crownfall.act(win, 'waste'), win)
})

test('Crownfall distinguishes an exhausted stock from a lost deal', () => {
  const board = Array(28).fill(null)
  board[0] = card(4)
  const state = { board, stock: [card(9)], waste: [], selected: null }
  const next = crownfall.act(crownfall.act(state, 'stone-0'), 'draw')
  assert.equal(next.selected, null)
  assert.equal(crownfall.view(next).status, 'playing')
  assert.equal(crownfall.act(next, 'draw'), next)
  assert.equal(crownfall.view({ ...next, waste: [card(2)] }).status, 'lost')
})

test('Crownfall preserves 52 unique cards and supplies a playable solution for shuffled deals', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const deal = Object.freeze(shuffle(seed))
    const pool = deal.slice()
    let state = crownfall.newGame(deal)
    const dealt = [...state.board, ...state.stock]
    assert.equal(dealt.length, 52)
    assert.equal(new Set(dealt).size, 52)
    assert.ok(dealt.every(card => deal.includes(card)))
    // Recover the guaranteed pairs from deck order and play them through the public API.
    while (state.board.some(Boolean)) {
      const first = pool.shift()
      const firstId = `stone-${state.board.indexOf(first)}`
      if (first.rank === 13) {
        const next = crownfall.act(state, firstId)
        assert.notEqual(next, state, 'king must be exposed')
        state = next
        continue
      }
      const [mate] = pool.splice(pool.findIndex(other => first.rank + other.rank === 13), 1)
      const index = state.board.indexOf(mate)
      if (index < 0) {
        while (state.waste.at(-1) !== mate) {
          assert.ok(state.stock.length, 'required partner must still be drawable')
          state = crownfall.act(state, 'draw')
        }
      }
      const count = state.board.filter(Boolean).length
      state = crownfall.act(crownfall.act(state, firstId), index < 0 ? 'waste' : `stone-${index}`)
      assert.ok(state.board.filter(Boolean).length < count, 'both partners must be uncovered')
    }
    assert.equal(crownfall.view(state).status, 'won')
  }
})
