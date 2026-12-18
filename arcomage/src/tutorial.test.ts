import test from 'node:test'
import assert from 'node:assert/strict'
import { createTutorial, tutorialCard } from './tutorial.ts'
import { getCard, production, resources } from './cards.ts'
import { canPlay, newGame } from './game.ts'
import { DEFAULT_TAVERN } from './taverns.ts'

test('tutorial examples are isolated and repeatable, with legal stats and real cards', () => {
  const live = newGame(() => 0.3, DEFAULT_TAVERN.id, 'player')
  const before = structuredClone(live)
  const lessons = createTutorial()
  assert.equal(lessons.length, 8)
  assert.deepEqual(lessons, createTutorial())
  assert.deepEqual(live, before)
  for (const lesson of lessons) for (const frame of lesson.frames) {
    assert.ok(lesson.title && lesson.explanation && frame.caption)
    assert.equal(frame.game.tavernId, DEFAULT_TAVERN.id)
    if (frame.cardId) assert.equal(tutorialCard(frame)?.id, frame.cardId)
    for (const side of ['player', 'opponent'] as const) {
      for (const stat of ['tower', 'wall', ...resources] as const) assert.ok(frame.game[side][stat] >= 0)
      for (const resource of resources) assert.ok(frame.game[side][production[resource]] >= 1)
      for (const id of frame.game[side].hand) assert.ok(getCard(id))
    }
  }
  lessons[0]!.frames[0]!.game.player.tower = 999
  assert.notEqual(createTutorial()[0]!.frames[0]!.game.player.tower, 999)
})

test('animated captions describe the actual production, payment and damage outcomes', () => {
  const lessons = createTutorial()
  const end = (index: number) => lessons[index]!.frames.at(-1)!.game
  for (const resource of resources) {
    assert.equal(lessons[0]!.frames[0]!.game.player[resource], 10)
    assert.equal(end(0).player[resource], 12)
  }
  assert.equal(end(0).player.hand.length, 6)
  assert.equal(end(1).player.bricks, 10)
  assert.equal(end(1).player.wall, 8)
  assert.equal(end(2).opponent.wall, 0)
  assert.equal(end(2).opponent.tower, 13)
  assert.equal(end(3).opponent.wall, 5)
  assert.equal(end(3).opponent.tower, 10)
})

test('discard lesson shows an unaffordable card, a free discard and next-turn replacement', () => {
  const frames = createTutorial()[4]!.frames
  assert.equal(canPlay(frames[0]!.game, 'player', tutorialCard(frames[0]!)!), false)
  assert.equal(frames[1]!.game.player.recruits, 12)
  assert.equal(frames[1]!.game.player.hand.length, 5)
  assert.equal(frames[1]!.game.turn, 'opponent')
  assert.equal(frames[2]!.game.player.recruits, 14)
  assert.equal(frames[2]!.game.player.hand.length, 6)
  assert.equal(frames[2]!.game.turn, 'player')
})

test('bonus and forced-discard lessons retain the turn without extra production', () => {
  const lessons = createTutorial()
  const quartz = lessons[5]!.frames.at(-1)!.game
  assert.equal(quartz.player.tower, 16)
  assert.equal(quartz.player.gems, 11)
  assert.equal(quartz.turn, 'player')
  const prism = lessons[6]!.frames
  assert.equal(prism[1]!.game.phase, 'discard')
  assert.equal(prism[2]!.game.phase, 'play')
  for (const frame of prism.slice(1)) {
    assert.equal(frame.game.player.gems, 10)
    assert.equal(frame.game.turn, 'player')
    assert.equal(frame.game.player.hand.length, 6)
  }
})

test('final demonstration reaches the real tavern tower victory', () => {
  const game = createTutorial()[7]!.frames.at(-1)!.game
  assert.equal(game.player.tower, DEFAULT_TAVERN.winTower)
  assert.equal(game.winner, 'player')
})

