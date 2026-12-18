import assert from 'node:assert/strict'
import test from 'node:test'
import press from '../public/card-tables/orchard-press.js'

const deck = ['clubs', 'hearts', 'spades', 'diamonds'].flatMap(suit =>
  Array.from({ length: 13 }, (_, i) => ({ rank: i + 1, suit })))

function playable(view) {
  return view.sections[1].rows.flat().filter(slot => !slot.disabled)
}

test('only exposed cards fit for the current order can enter the press', () => {
  const start = press.newGame(deck)
  const snapshot = structuredClone(start)
  assert.deepEqual(playable(press.view(start)).map(slot => slot.id),
    ['apple-0-0', 'apple-0-4', 'apple-1-0', 'apple-1-4'])
  assert.equal(press.act(start, 'apple-0-1'), start)
  assert.equal(press.act(start, 'cask-1'), start)
  const next = press.act(start, 'apple-0-0')
  assert.deepEqual(start, snapshot)
  assert.equal(next.poured, 1)
  assert.equal(press.act(next, 'apple-0-0'), next)
  assert.ok(playable(press.view(next)).some(slot => slot.id === 'apple-0-1'))
  const blocked = [0, 1, 2, 3, 4].reduce((s, i) => press.act(s, `apple-0-${i}`), start)
  assert.equal(blocked.poured, 15)
  assert.equal(press.view(blocked).status, 'lost')
  assert.deepEqual(playable(press.view(blocked)), [])
  assert.equal(press.act(blocked, 'apple-1-0'), blocked)
})

test('face cards pour ten and closing an exact cask starts the next at zero', () => {
  const faceDeal = press.newGame([...deck.slice(10), ...deck.slice(0, 10)])
  assert.equal(press.act(faceDeal, 'apple-0-0').poured, 10)
  const picked = ['apple-0-0', 'apple-0-1', 'apple-0-2', 'apple-0-4', 'apple-1-0']
  const first = picked.reduce(press.act, press.newGame(deck))
  assert.equal(first.filled, 1)
  assert.equal(first.poured, 0)
  assert.match(press.view(first).sections[0].rows[0][0].label, /Full/)
  const finish = ['apple-0-3', 'apple-1-4', 'apple-1-3', 'apple-1-1', 'apple-1-2'].reduce(press.act, first)
  assert.equal(press.view(finish).status, 'won')
  assert.deepEqual(finish.rows.flat().filter(Boolean), [])
  assert.equal(press.act(finish, 'apple-1-1'), finish)
})

test('replays reproduce the same orders and varied deals have a winning harvest', () => {
  function canWin(state) {
    const view = press.view(state)
    if (view.status === 'won') return true
    return playable(view).some(slot => canWin(press.act(state, slot.id)))
  }
  for (const step of [1, 3, 5, 9, 17, 25]) {
    for (const offset of [2, 19, 38]) {
      const shuffled = deck.map((_, i) => deck[(step * i + offset) % deck.length])
      const snapshot = structuredClone(shuffled)
      const start = press.newGame(shuffled)
      assert.deepEqual(shuffled, snapshot)
      assert.deepEqual(press.newGame(shuffled), start)
      assert.ok(canWin(start), `No solution for step ${step}, offset ${offset}`)
    }
  }
})
