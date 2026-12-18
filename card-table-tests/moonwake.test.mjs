import assert from 'node:assert/strict'
import test from 'node:test'
import moonwake from '../public/card-tables/moonwake.js'

const card = (rank, suit) => ({ rank, suit })

function choose(state, card) {
  const index = state.hand.indexOf(card)
  assert.notEqual(index, -1)
  return moonwake.act(state, 'hand-' + index)
}

test('ordered plays demonstrate both tides, matching suit, ties, forecast and immutable history', () => {
  const hand = [
    card(2, 'hearts'), card(9, 'clubs'), card(5, 'spades'),
    card(10, 'hearts'), card(1, 'diamonds'), card(11, 'clubs'),
  ]
  const ghost = [
    card(13, 'hearts'), card(3, 'diamonds'), card(5, 'diamonds'),
    card(13, 'spades'), card(2, 'diamonds'), card(8, 'clubs'),
  ]
  const deck = Object.freeze([...hand, ...ghost])
  let state = moonwake.newGame(deck)
  assert.equal(state.forecast, 4)
  assert.deepEqual(state.hand.map(c => c.rank), [1, 2, 5, 9, 10, 11])
  assert.deepEqual(moonwake.newGame(deck), state)
  const expectedWins = [1, 1, 1, 2, 3, 4]
  for (const [turn, card] of hand.entries()) {
    const snapshot = structuredClone(state)
    const view = moonwake.view(state)
    assert.equal(view.sections[0].rows[0][0].card, ghost[turn])
    assert.ok(view.sections[0].rows[0][0].selected)
    assert.ok(view.actions[0].disabled)
    assert.equal(moonwake.act(state, 'play'), state)
    assert.equal(moonwake.act(state, 'hand-200'), state)
    assert.equal(moonwake.act(state, 'ghost-0'), state)
    const selected = choose(state, card)
    assert.equal(choose(selected, card).selected, null)
    const preview = moonwake.view(selected)
    assert.equal(preview.actions[0].disabled, false)
    assert.equal(preview.sections[1].rows[0].find(c => c.selected).card, card)
    if (turn === 0) assert.match(preview.message, /matches the ghost’s suit/)
    if (turn === 2) assert.match(preview.message, /ranks tie/)
    const next = moonwake.act(selected, 'play')
    assert.deepEqual(state, snapshot)
    assert.equal(selected.hand.length, 6 - turn)
    assert.equal(next.won, expectedWins[turn])
    state = next
  }
  const finalView = moonwake.view(state)
  assert.equal(finalView.status, 'won')
  assert.ok(finalView.sections[1].rows[0][0].disabled)
  assert.equal(moonwake.act(state, 'hand-0'), state)
  assert.equal(moonwake.act(state, 'play'), state)
})

test('a deal ends as soon as the player overshoots or cannot reach the forecast', () => {
  const ghost = [6, 7, 8, 9, 10, 5].map(rank => card(rank, 'clubs'))
  for (const [ranks, target, firstPlay] of [
    [[2, 11, 3, 12, 4, 13], 0, 11],
    [[11, 2, 12, 3, 13, 4], 6, 2],
  ]) {
    const deck = [...ranks.map(rank => card(rank, 'hearts')), ...ghost]
    let state = moonwake.newGame(deck)
    assert.equal(state.forecast, target)
    state = moonwake.act(choose(state, state.hand.find(c => c.rank === firstPlay)), 'play')
    assert.equal(state.turn, 1)
    assert.equal(moonwake.view(state).status, 'lost')
    assert.equal(moonwake.act(state, 'hand-0'), state)
  }
})
