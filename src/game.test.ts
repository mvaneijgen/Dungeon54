import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_HEALTH, SHIELD_DURABILITY, createDeck, damageFrom, healingFrom, isMonster, newGame as createGame, nextRound as advanceGame, playCard, redraw as redrawGame, shuffle, suitInfo } from './game.ts'
import type { Card, Game, Suit } from './game.ts'

// Preserve supplied fixture order; randomness is tested separately below.
const keepOrder = () => 0.999999
const newGame = (deck: Card[] = createDeck()) => createGame(deck, keepOrder)
const nextRound = (game: Game) => advanceGame(game, keepOrder)
const redraw = (game: Game) => redrawGame(game, keepOrder)

const card = (suit: Suit, rank: number) => createDeck().find(card => card.id === suit + '-' + rank)!

test('54 unique cards include 28 monsters and four aces worth 20', () => {
  const deck = createDeck()
  assert.equal(deck.length, 54)
  assert.equal(new Set(deck.map(card => card.id)).size, 54)
  assert.equal(deck.filter(isMonster).length, 28)
  assert.equal(newGame(deck).totalMonsters, 28)
  assert.equal(suitInfo.spades.name, 'Monster')
  assert.equal(suitInfo.clubs.name, 'Monster')
  assert.equal(deck.filter(card => card.rank === 'A').length, 4)
  assert.ok(deck.filter(card => card.rank === 'A').every(card => card.value === 20))
  assert.ok(deck.filter(card => card.rank === 'K').every(card => card.value === 13))
  const shuffled = shuffle(deck, () => 0.25)
  assert.deepEqual([...shuffled].sort((a, b) => a.id.localeCompare(b.id)), [...deck].sort((a, b) => a.id.localeCompare(b.id)))
  assert.notDeepEqual(shuffled, deck)
  assert.equal(deck[0].id, 'hearts-1')
})

test('after three plays the fourth card rejoins the pile before four cards are drawn', () => {
  const game = newGame(createDeck())
  const originalHand = [...game.hand]
  for (const card of originalHand.slice(0, 2)) playCard(game, card.id)
  nextRound(game)
  assert.equal(game.round, 1)
  playCard(game, originalHand[2].id)
  assert.equal(game.phase, 'cleared')
  assert.equal(game.playedThisRoom, 3)
  assert.deepEqual(game.hand, [originalHand[3]])
  const nextHand = game.deck.slice(0, 4)
  nextRound(game)
  assert.equal(game.round, 2)
  assert.deepEqual(game.hand, nextHand)
  assert.equal(game.deck.at(-1)?.id, originalHand[3].id)
  assert.ok(!game.hand.some(card => card.id === originalHand[3].id))
  assert.equal(game.deck.length, 47)
  assert.equal(game.playedThisRoom, 0)
})

test('the optional fourth card remains playable and the next room draws four fresh cards', () => {
  const game = newGame(createDeck())
  const originalHand = [...game.hand]
  for (const card of originalHand.slice(0, 3)) playCard(game, card.id)
  assert.equal(game.phase, 'cleared')
  playCard(game, originalHand[3].id)
  assert.equal(game.playedThisRoom, 4)
  assert.equal(game.hand.length, 0)
  assert.equal(game.phase, 'cleared')
  playCard(game, originalHand[3].id)
  assert.equal(game.playedThisRoom, 4)
  nextRound(game)
  assert.equal(game.hand.length, 4)
  assert.equal(game.deck.length, 46)
  assert.ok(game.hand.every(card => !originalHand.some(original => original.id === card.id)))
})

test('redraw returns every card to the deck and cannot skip either monster suit', () => {
  const game = newGame([card('clubs', 13), card('clubs', 12), card('hearts', 1), card('spades', 9), card('diamonds', 10), card('hearts', 2), card('spades', 8), card('diamonds', 9)])
  const firstHand = [...game.hand]
  const waitingCards = [...game.deck]
  redraw(game)
  assert.deepEqual(game.hand, waitingCards)
  assert.deepEqual(game.deck, firstHand)
  assert.equal(game.discard.length, 0)
  assert.equal(game.phase, 'playing')
  redraw(game)
  assert.deepEqual(game.hand, waitingCards)
  for (const card of [...game.hand].slice(0, 3)) playCard(game, card.id)
  nextRound(game)
  assert.equal(game.redrawn, false)
  assert.ok(game.hand.some(card => card.id === 'clubs-13'))
  assert.equal(game.totalMonsters, 4)
})

test('first valid play locks redraw; invalid or repeated plays do nothing', () => {
  const game = newGame(createDeck())
  playCard(game, 'not-a-card')
  assert.equal(game.phase, 'choosing')
  assert.equal(game.lastPlayedSuit, null)
  const id = game.hand[0].id
  playCard(game, id)
  redraw(game)
  assert.equal(game.deck.length, 50)
  assert.equal(game.redrawn, false)
  playCard(game, id)
  assert.equal(game.discard.length, 1)
  assert.equal(game.playedThisRoom, 1)
})

test('every shield starts at 22 durability and blocks at most its value per monster', () => {
  const game = newGame([card('diamonds', 4), card('clubs', 10), card('spades', 6), card('hearts', 2), card('clubs', 2)])
  playCard(game, 'diamonds-4')
  assert.equal(game.shield, SHIELD_DURABILITY)
  assert.equal(game.shieldValue, 4)
  assert.equal(damageFrom(game, card('clubs', 10)), 6)
  playCard(game, 'clubs-10')
  assert.equal(game.health, 15)
  assert.equal(game.shield, 12)
  playCard(game, 'spades-6')
  assert.equal(game.health, 13)
  assert.equal(game.shield, 6)
  assert.equal(game.defeated, 2)
  assert.equal(game.phase, 'cleared')
  playCard(game, 'hearts-2')
  assert.equal(game.health, 15)
})

test('shield spends the full monster value; insufficient durability breaks it without blocking', () => {
  const game = newGame([card('diamonds', 13), card('clubs', 13), card('spades', 13), card('clubs', 2)])
  playCard(game, 'diamonds-13')
  playCard(game, 'clubs-13')
  assert.equal(game.shield, 9)
  assert.equal(game.health, 21)
  assert.equal(damageFrom(game, card('spades', 13)), 13)
  playCard(game, 'spades-13')
  assert.equal(game.shield, 0)
  assert.equal(game.health, 8)
  assert.equal(damageFrom(game, card('clubs', 2)), 2)
  playCard(game, 'clubs-2')
  assert.equal(game.health, 6)
  assert.equal(game.shield, 0)
  assert.equal(game.phase, 'won')
})

test('weak monsters consume only their own damage and new shields replace and refill', () => {
  const game = newGame([card('diamonds', 10), card('clubs', 2), card('diamonds', 3), card('spades', 13)])
  playCard(game, 'diamonds-10')
  playCard(game, 'clubs-2')
  assert.equal(game.shield, 20)
  assert.equal(game.health, 21)
  playCard(game, 'diamonds-3')
  assert.equal(game.shield, 22)
  assert.equal(game.shieldValue, 3)
  assert.equal(damageFrom(game, card('spades', 13)), 10)
})

test('ace shield blocks 20 but a second ace breaks the shield and deals 20 damage', () => {
  const game = newGame([card('diamonds', 1), card('clubs', 1), card('spades', 1), card('hearts', 1), card('clubs', 2)])
  playCard(game, 'diamonds-1')
  assert.equal(game.shieldValue, 20)
  playCard(game, 'clubs-1')
  assert.equal(game.health, 21)
  assert.equal(game.shield, 2)
  playCard(game, 'spades-1')
  assert.equal(game.health, 1)
  assert.equal(game.shield, 0)
  assert.equal(game.phase, 'cleared')
  assert.equal(game.defeated, 2)
})

test('ace hearts restore 20 health, capped at 21', () => {
  const game = newGame([card('hearts', 1), card('clubs', 2)])
  game.health = 0
  assert.equal(healingFrom(game, card('hearts', 1)), 20)
  game.health = 2
  playCard(game, 'hearts-1')
  assert.equal(game.health, 21)
})

test('two durability cannot block a three monster, but exact durability can block', () => {
  const game = newGame([card('clubs', 3), card('spades', 3)])
  game.shieldValue = 4
  game.shield = 2
  assert.equal(damageFrom(game, card('clubs', 3)), 3)
  playCard(game, 'clubs-3')
  assert.equal(game.health, 18)
  assert.equal(game.shield, 0)
  game.shield = 3
  assert.equal(damageFrom(game, card('spades', 3)), 0)
  playCard(game, 'spades-3')
  assert.equal(game.health, 18)
  assert.equal(game.shield, 0)
})

test('consecutive hearts restore zero until any different card is played', () => {
  const game = newGame([card('hearts', 2), card('hearts', 3), card('diamonds', 4), card('hearts', 5), card('clubs', 2)])
  game.health = 10
  playCard(game, 'hearts-2')
  assert.equal(game.health, 12)
  assert.equal(healingFrom(game, card('hearts', 3)), 0)
  playCard(game, 'hearts-3')
  assert.equal(game.health, 12)
  assert.equal(game.playedThisRoom, 2)
  assert.equal(game.lastPlayedSuit, 'hearts')
  playCard(game, 'diamonds-4')
  assert.equal(healingFrom(game, card('hearts', 5)), 5)
  playCard(game, 'hearts-5')
  assert.equal(game.health, 17)
})

test('monster cards also restore the ability to heal', () => {
  const game = newGame([card('hearts', 2), card('spades', 2), card('hearts', 3), card('clubs', 2)])
  game.health = 10
  playCard(game, 'hearts-2')
  playCard(game, 'spades-2')
  assert.equal(game.health, 10)
  assert.equal(healingFrom(game, card('hearts', 3)), 3)
  playCard(game, 'hearts-3')
  assert.equal(game.health, 13)
})

test('healing restriction survives room changes and redraws; full-health hearts still count', () => {
  const game = newGame([card('diamonds', 2), card('hearts', 2), card('hearts', 3), card('hearts', 4), card('hearts', 5), card('hearts', 6), card('hearts', 7), card('hearts', 8), card('clubs', 2)])
  playCard(game, 'diamonds-2')
  playCard(game, 'hearts-2')
  playCard(game, 'hearts-3')
  nextRound(game)
  game.health = 10
  assert.equal(healingFrom(game, card('hearts', 4)), 0)
  redraw(game)
  assert.equal(game.lastPlayedSuit, 'hearts')
  assert.equal(healingFrom(game, card('hearts', 8)), 0)
  playCard(game, 'hearts-8')
  assert.equal(game.health, 10)
})

test('victory requires both suits and happens immediately even with other cards remaining', () => {
  const game = newGame([card('clubs', 2), card('hearts', 2), card('spades', 3), card('diamonds', 2), card('hearts', 3)])
  playCard(game, 'clubs-2')
  assert.equal(game.phase, 'playing')
  assert.equal(game.defeated, 1)
  playCard(game, 'spades-3')
  assert.equal(game.phase, 'won')
  assert.equal(game.defeated, 2)
  assert.equal(game.hand.length, 2)
  assert.equal(game.deck.length, 1)
  playCard(game, 'hearts-2')
  nextRound(game)
  redraw(game)
  assert.equal(game.health, 16)
  assert.equal(game.round, 1)
})

test('a returned final monster is redrawn when the pile is empty and must be fought', () => {
  const game = newGame([card('hearts', 2), card('hearts', 3), card('hearts', 4), card('spades', 2)])
  for (const card of [...game.hand].slice(0, 3)) playCard(game, card.id)
  nextRound(game)
  assert.equal(game.hand.length, 1)
  assert.equal(game.playsRequired, 1)
  redraw(game)
  assert.equal(game.phase, 'choosing')
  playCard(game, 'spades-2')
  assert.equal(game.phase, 'won')
})

test('an ace is lethal at 20 health and cannot count as a defeated monster', () => {
  const game = newGame([card('clubs', 1), card('hearts', 1)])
  game.health = 20
  playCard(game, 'clubs-1')
  assert.equal(game.phase, 'lost')
  assert.equal(game.health, 0)
  assert.equal(game.defeated, 0)
  playCard(game, 'hearts-1')
  nextRound(game)
  redraw(game)
  assert.equal(game.health, 0)
  assert.equal(game.hand.length, 1)
  assert.equal(newGame([]).phase, 'won')
})

test('100 runs conserve cards and keep shield durability and room play counts valid', () => {
  for (let run = 0; run < 100; run++) {
    const game = createGame()
    let steps = 0
    while (game.phase !== 'won' && game.phase !== 'lost') {
      assert.ok(++steps < 150)
      if (game.phase === 'choosing' && run % 2) redraw(game)
      if (game.phase === 'choosing' || game.phase === 'playing') playCard(game, game.hand[0].id)
      if (game.phase === 'cleared' && game.hand.length && run % 3 === 0) playCard(game, game.hand[0].id)
      if (game.phase === 'cleared') nextRound(game)
      const all = [...game.deck, ...game.hand, ...game.discard]
      assert.equal(all.length, 54)
      assert.equal(new Set(all.map(card => card.id)).size, 54)
      assert.equal(all.filter(isMonster).length, 28)
      assert.ok(game.health >= 0 && game.health <= MAX_HEALTH)
      assert.ok(game.shield >= 0 && game.shield <= 22)
      assert.ok(game.playedThisRoom <= 4)
    }
    if (game.phase === 'won') assert.equal(game.defeated, 28)
  }
})

test('both jokers are unique 21-point monsters and must be defeated to win', () => {
  const jokers = createDeck().filter(card => card.suit === 'jokers')
  assert.equal(jokers.length, 2)
  assert.ok(jokers.every(card => card.value === 21 && isMonster(card)))
  assert.notEqual(jokers[0].id, jokers[1].id)
  const game = newGame([card('diamonds', 1), jokers[0], card('diamonds', 13), jokers[1]])
  playCard(game, 'diamonds-1')
  playCard(game, jokers[0].id)
  assert.equal(game.health, 20)
  assert.equal(game.shield, 1)
  assert.equal(game.defeated, 1)
  assert.notEqual(game.phase, 'won')
  playCard(game, 'diamonds-13')
  playCard(game, jokers[1].id)
  assert.equal(game.health, 12)
  assert.equal(game.phase, 'won')
  const unshielded = newGame(jokers)
  playCard(unshielded, jokers[0].id)
  assert.equal(unshielded.health, 0)
  assert.equal(unshielded.phase, 'lost')
})

test('every initial deal, room and redraw reshuffles all remaining cards including returns', () => {
  const deck = createDeck()
  const game = createGame(deck, () => 0)
  const initialOrder = shuffle(deck, () => 0)
  assert.deepEqual(game.hand, initialOrder.slice(0, 4))
  for (const card of [...game.hand].slice(0, 3)) playCard(game, card.id)
  const leftover = game.hand[0]
  const roomOrder = shuffle([...game.deck, ...game.hand], () => 0)
  advanceGame(game, () => 0)
  assert.deepEqual(game.hand, roomOrder.slice(0, 4))
  assert.deepEqual(game.deck, roomOrder.slice(4))
  assert.ok([...game.hand, ...game.deck].some(card => card.id === leftover.id))
  const redrawOrder = shuffle([...game.deck, ...game.hand], () => 0)
  redrawGame(game, () => 0)
  assert.deepEqual(game.hand, redrawOrder.slice(0, 4))
  assert.deepEqual(game.deck, redrawOrder.slice(4))
  assert.equal(new Set([...game.hand, ...game.deck, ...game.discard].map(card => card.id)).size, 54)
})
