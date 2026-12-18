import test from 'node:test'
import assert from 'node:assert/strict'
import brass from '../public/card-tables/belfry-brass.js'
import moths from '../public/card-tables/mothkeeper.js'
import salvage from '../public/card-tables/wrecklight-salvage.js'

const deck = ['hearts', 'spades', 'diamonds', 'clubs'].flatMap(suit =>
  Array.from({ length: 13 }, (_, i) => ({ rank: i + 1, suit })))
const deals = Array.from({ length: 21 }, (_, offset) => deck.map((_, i) => deck[(3 * i + offset) % 52]))

test('each belfry can be tuned within budget using the four displayed ropes', () => {
  for (const deck of deals) {
    const start = brass.newGame(deck)
    assert.deepEqual(brass.newGame(deck), start)
    assert.equal(brass.act(start, 'ring'), start)
    let frontier = [start]
    const seen = new Set()
    let winner
    for (let depth = 1; depth <= start.pulls && !winner; depth++) {
      const next = []
      for (const state of frontier) {
        for (let i = 0; i < 4; i++) {
          const chosen = brass.act(state, 'rope-' + i)
          const pulled = brass.act(chosen, 'ring')
          assert.deepEqual(pulled.bells.slice(i, i + 4), state.bells.slice(i, i + 4).reverse())
          assert.equal(pulled.pulls, state.pulls - 1)
          const key = pulled.bells.map(card => card.rank).join('')
          if (key === '1234567') winner = pulled
          if (!seen.has(key)) next.push(pulled)
          seen.add(key)
        }
      }
      frontier = next
    }
    assert.equal(winner?.pulls, 1)
    assert.equal(brass.view(winner).status, 'won')
    assert.equal(brass.act(winner, 'rope-1'), winner)
    const expired = { ...start, pulls: 0 }
    assert.equal(brass.view(expired).status, 'lost')
    assert.equal(brass.act(expired, 'rope-0'), expired)
  }
})

test('hidden moths swap only after a miss is acknowledged and filed pairs stay visible', () => {
  const start = moths.newGame(deck)
  assert.ok(moths.view(start).sections[0].rows.flat().every(slot => slot.faceDown && !slot.card))
  const first = moths.act(start, 'perch-0')
  assert.equal(moths.act(first, 'perch-0'), first)
  const miss = moths.act(first, 'perch-1')
  assert.equal(moths.act(miss, 'perch-2'), miss)
  assert.equal(miss.misses, 1)
  let state = moths.act(miss, 'release')
  assert.equal(state.perches[0], start.perches[1])
  assert.equal(state.perches[1], start.perches[0])
  for (let rank = 1; rank <= 6; rank++) {
    const pair = state.perches.flatMap((card, i) => card.rank === rank ? ['perch-' + i] : [])
    assert.equal(pair.length, 2)
    state = pair.reduce(moths.act, state)
    assert.equal(moths.act(state, pair[0]), state)
    assert.equal(state.filed.length, rank)
  }
  assert.equal(moths.view(state).status, 'won')
  assert.ok(moths.view(state).sections[0].rows.flat().every(slot => slot.card && slot.disabled))
  const dawn = moths.act({ ...first, misses: 6 }, 'perch-1')
  assert.equal(moths.view(dawn).status, 'lost')
  assert.equal(moths.act(dawn, 'release'), dawn)
})

test('every salvage contract can be filled from four wrecks without taking a second leak', () => {
  for (const deck of deals) {
    const start = salvage.newGame(deck)
    assert.deepEqual(salvage.newGame(deck), start)
    let state = start
    for (let turn = 0; turn < 32 && salvage.view(state).status === 'playing'; turn++) {
      const holds = state.wrecks[state.wreck]
      const black = card => ['clubs', 'spades'].includes(card.suit)
      assert.equal(holds.length, 6)
      assert.equal(holds.filter(black).length, 2)
      assert.equal(black(holds[0]), false)
      if (state.phase !== 'diving') state = salvage.act(state, 'next')
      else if (state.opened === holds.findLastIndex(black)) state = salvage.act(state, 'surface')
      else state = salvage.act(state, 'hold-' + state.opened)
    }
    assert.equal(salvage.view(state).status, 'won')
    assert.equal(salvage.act(state, 'next'), state)
  }
})

test('sonar reveals only the next hold, flooding loses only unbanked cargo, and dives reset sonar', () => {
  const start = salvage.newGame(deck)
  const holds = ['diamonds', 'clubs', 'hearts', 'spades', 'hearts', 'diamonds'].map((suit, i) => ({ rank: i + 6, suit }))
  const state = { ...start, wrecks: Array(4).fill(holds), target: 20, banked: 4 }
  assert.equal(salvage.act(state, 'surface'), state)
  assert.equal(salvage.act(state, 'hold-1'), state)
  assert.equal(salvage.act(state, 'scan'), state)
  const scan = salvage.act(salvage.act(state, 'hold-0'), 'scan')
  assert.equal(salvage.view(scan).sections[0].rows.flat().filter(slot => slot.card).length, 2)
  assert.equal(salvage.act(scan, 'scan'), scan)
  const flooded = ['hold-1', 'hold-2', 'hold-3'].reduce(salvage.act, scan)
  assert.equal(flooded.phase, 'flooded')
  assert.equal(flooded.banked, 4)
  assert.equal(salvage.act(flooded, 'surface'), flooded)
  const next = salvage.act(flooded, 'next')
  assert.deepEqual([next.wreck, next.scannedAt, next.opened], [1, null, 0])
  assert.equal(salvage.act(salvage.act(next, 'hold-0'), 'surface').banked, 6)
  assert.equal(salvage.view({ ...flooded, wreck: 3 }).status, 'lost')
})
