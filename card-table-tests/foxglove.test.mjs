import assert from 'node:assert/strict'
import test from 'node:test'
import express from '../public/card-tables/foxglove-express.js'

const suits = ['clubs', 'hearts', 'spades', 'diamonds']
const card = (suit, rank) => ({ suit, rank })

function deckForRoute(letters) {
  const rest = suits.flatMap(suit => Array.from({ length: 13 }, (_, i) => card(suit, i + 1)))
    .filter(c => !letters.some(l => c.suit === l.suit && c.rank === l.rank))
  return [letters[0], ...rest.slice(0, 4), ...letters.slice(1), ...rest.slice(4)]
}

function runRoute(skip) {
  const letters = Array.from({ length: 16 }, (_, i) => card(suits[(i + skip) % 4], 1 + Math.floor(i / 4)))
  const deck = deckForRoute(letters)
  let state = express.newGame(deck)
  for (const letter of letters) {
    if (express.view(state).status !== 'playing') break
    assert.deepEqual(state.hand[0], letter)
    const original = structuredClone(state)
    const selected = express.act(state, 'letter-0')
    assert.deepEqual(state, original)
    assert.ok(express.view(selected).sections[1].rows[0][0].selected)
    const next = express.act(selected, 'forward')
    assert.deepEqual(selected.hand, original.hand)
    state = next
  }
  return state
}

test('route delivers 13 letters, exhausts all 16 departures on a missed run, and locks both outcomes', () => {
  const win = runRoute(1)
  assert.equal(express.view(win).status, 'won')
  assert.equal(win.delivered, 13)
  assert.equal(win.departures, 3)
  const loss = runRoute(0)
  assert.equal(express.view(loss).status, 'lost')
  assert.equal(loss.delivered, 0)
  assert.equal(loss.departures, 0)
  for (const end of [win, loss]) {
    assert.equal(express.act(end, 'letter-0'), end)
    assert.equal(express.act(end, 'forward'), end)
  }
})

test('reverse ticket previews, advances the train, scores a suited letter, and expires after two uses', () => {
  let state = express.newGame(deckForRoute([card('diamonds', 4), card('hearts', 9), card('spades', 10)]))
  assert.equal(express.act(state, 'reverse'), state)
  assert.equal(express.act(state, 'station-1'), state)
  for (const destination of ['Amber', 'Rosebank']) {
    state = express.act(state, 'letter-0')
    const reverse = express.view(state).actions.find(a => a.id === 'reverse')
    assert.ok(reverse.label.includes(destination))
    assert.ok(reverse.label.includes('deliver'))
    state = express.act(state, reverse.id)
    assert.equal(state.selected, null)
  }
  assert.equal(state.delivered, 2)
  assert.equal(state.tickets, 0)
  state = express.act(state, 'letter-0')
  assert.equal(express.act(state, 'reverse'), state)
  assert.ok(express.view(state).actions.find(a => a.id === 'reverse').disabled)
  const next = express.act(state, 'forward')
  assert.equal(next.station, 0)
  assert.equal(next.delivered, 2)
  assert.equal(next.hand.length, 5)
})
