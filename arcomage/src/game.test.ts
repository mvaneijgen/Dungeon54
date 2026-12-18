import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { cards, getCard, resources, production } from './cards.ts'
import { applyCard, canDiscard, canPlay, chooseAction, drawCard, newGame, otherSide, takeAction } from './game.ts'
import { getTavern, taverns } from './taverns.ts'

const fixture = (name: string) => readFileSync(new URL('../tests/upstream/' + name, import.meta.url), 'utf8')
const withoutImports = (source: string) => source.replace(/^import .*$/gm, '')
const plain = (value: unknown) => JSON.parse(JSON.stringify(value))
const metadata = (file: string, variable: string) =>
  plain(runInNewContext(stripTypeScriptTypes(withoutImports(fixture(file)).replace('export const', 'const')) + '\n' + variable))

// Independent, unedited upstream source is executed only in tests, never shipped in the app.
const upstreamCards = runInNewContext(stripTypeScriptTypes(
  "const minGeneratorIsOne = true; const resProds = ['brickProd', 'gemProd', 'recruitProd'];\n" +
  withoutImports(fixture('src_data_cardMethods.ts')).replaceAll('export const', 'const') +
  withoutImports(fixture('src_data_cards.ts')).replace('export default cards', '')
) + '\ncards')
const upstreamNames = metadata('src_i18n_cards_en.ts', 'cardsI18n')
const upstreamTavernNames = metadata('src_i18n_taverns_en.ts', 'tavernsI18n')
const upstreamTaverns = plain(runInNewContext(stripTypeScriptTypes(
  withoutImports(fixture('src_data_preSettings.ts')).replaceAll('export const', 'const')
) + '\npreSettings'))

const id = (name: string) => {
  const card = cards.find(card => card.name === name)
  assert.ok(card, name)
  return card.id
}
const totalWeight = cards.reduce((total, card) => total + card.weight, 0)
const drawAs = (name: string) => {
  const index = cards.findIndex(card => card.name === name)
  assert.ok(index >= 0)
  const lower = cards.slice(0, index).reduce((total, card) => total + card.weight, 0)
  return () => (lower + 0.5) / totalWeight
}
const random = drawAs('Basic Wall')
const fresh = (name: string, tavernId = 'mm7-1') => {
  const game = newGame(random, tavernId, 'player')
  game.player.hand[0] = id(name)
  return game
}
function seededRandom(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
}

test('reference fixtures are exact blobs from the pinned upstream revision', () => {
  const expected = {
  "src_data_cards.ts": "f7246a3c17e679f9f07d022151e99b7a32da3c10",
  "src_data_cardMethods.ts": "ddb9080c11d3b98e5a1e1cbc263007e785cf8d80",
  "src_data_preSettings.ts": "83d1e59dba773ba7b5917cc2c385169716fab259",
  "src_i18n_cards_en.ts": "0c9136f33695085790caec1e065ddb28569948ea",
  "src_i18n_taverns_en.ts": "898af103c0e455d4f95ecb7f5afa2e53dfb83fa9"
}
  for (const [name, hash] of Object.entries(expected)) {
    const bytes = readFileSync(new URL('../tests/upstream/' + name, import.meta.url))
    const actual = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')
    assert.equal(actual, hash, name)
  }
})

test('all 102 cards match upstream names, descriptions, costs, weights and special flags', () => {
  assert.equal(cards.length, 102)
  assert.equal(new Set(cards.map(card => card.id)).size, 102)
  for (const resource of resources) assert.equal(cards.filter(card => card.resource === resource).length, 34)
  cards.forEach((card, i) => {
    const original = upstreamCards[i]
    assert.equal(card.name, upstreamNames[i].name)
    assert.equal(card.description, upstreamNames[i].desc)
    assert.equal(card.resource, resources[original.type])
    assert.equal(card.cost, original.cost)
    assert.equal(card.weight, original.prob)
    assert.deepEqual(plain(card.special ?? {}), plain(original.special ?? {}))
  })
})

test('every card effect matches upstream across 120 boundary and randomized states', () => {
  const random = seededRandom(12)
  const makeStats = (sample: number) => ({
    tower: sample < 8 ? sample : Math.floor(random() * 300),
    wall: sample < 8 ? sample : Math.floor(random() * 65),
    bricks: Math.floor(random() * 150), gems: Math.floor(random() * 150), recruits: Math.floor(random() * 150),
    brickProd: 1 + Math.floor(random() * 7), gemProd: 1 + Math.floor(random() * 7), recruitProd: 1 + Math.floor(random() * 7),
  })
  cards.forEach((card, i) => {
    for (let sample = 0; sample < 120; sample++) {
      const self = makeStats(sample), enemy = sample % 3 === 0 ? { ...self } : makeStats(sample)
      self[card.resource] = Math.max(self[card.resource], card.cost)
      const expectedSelf = { ...self }, expectedEnemy = { ...enemy }
      expectedSelf[card.resource] -= upstreamCards[i].cost
      upstreamCards[i].effect(expectedSelf, expectedEnemy)
      applyCard(self, enemy, card)
      assert.deepEqual(self, expectedSelf, card.name + ' self sample ' + sample)
      assert.deepEqual(enemy, expectedEnemy, card.name + ' enemy sample ' + sample)
      for (const stats of [self, enemy]) {
        for (const value of Object.values(stats)) assert.ok(Number.isFinite(value) && value >= 0)
        for (const resource of resources) assert.ok(stats[production[resource]] >= 1)
      }
    }
  })
})

test('all 30 tavern presets match upstream values and translated labels', () => {
  assert.equal(taverns.length, 30)
  assert.deepEqual([7, 8, 6].map(game => taverns.filter(t => t.game === game).length), [13, 11, 6])
  assert.equal(new Set(taverns.map(tavern => tavern.id)).size, 30)
  taverns.forEach((tavern, i) => {
    const { id: _id, name, location, game: _game, ...settings } = tavern
    assert.deepEqual(settings, upstreamTaverns[i])
    assert.equal(name, upstreamTavernNames[i].name)
    assert.equal(location, upstreamTavernNames[i].location)
  })
  assert.throws(() => getTavern('missing'))
})

test('weighted draw intervals exactly match upstream probability slots, including endpoints', () => {
  let slot = 0
  for (const card of cards) {
    for (let i = 0; i < card.weight; i++, slot++) {
      assert.equal(drawCard(() => (slot + 0.5) / totalWeight), card.id)
    }
  }
  assert.equal(drawCard(() => 0), cards[0]!.id)
  assert.equal(drawCard(() => 1 - Number.EPSILON), cards.at(-1)!.id)
  for (const invalid of [-0.1, 1, NaN, Infinity]) assert.throws(() => drawCard(() => invalid))
})

test('all taverns initialize exact stats, base hands, and one active production/draw payout', () => {
  for (const tavern of taverns) for (const turn of ['player', 'opponent'] as const) {
    const game = newGame(random, tavern.id, turn)
    assert.equal(game.turn, turn)
    assert.equal(game.phase, 'play')
    for (const side of ['player', 'opponent'] as const) {
      assert.equal(game[side].hand.length, tavern.cardsInHand + Number(side === turn))
      assert.equal(game[side].tower, tavern.tower)
      assert.equal(game[side].wall, tavern.wall)
      for (const resource of resources) {
        assert.equal(game[side][production[resource]], tavern[production[resource]])
        assert.equal(game[side][resource], tavern[resource] + (side === turn ? tavern[production[resource]] : 0))
      }
    }
  }
  assert.equal(newGame(() => 0.1).turn, 'player')
  assert.equal(newGame(() => 0.9).turn, 'opponent')
})

test('ordinary damage, payment and turn handoff match wall overflow rules without mutating input', () => {
  const game = fresh('Orc')
  game.opponent.wall = 3
  const original = structuredClone(game)
  const next = takeAction(game, 'player', 0, false, random)
  assert.equal(next.opponent.wall, 0)
  assert.equal(next.opponent.tower, 18)
  assert.equal(next.player.recruits, 4)
  assert.equal(next.opponent.recruits, 7)
  assert.equal(next.player.hand.length, 5)
  assert.equal(next.opponent.hand.length, 6)
  assert.equal(next.turn, 'opponent')
  assert.deepEqual(game, original)
})

test('normal discard draws for the incoming side and replaces the outgoing slot on its next turn', () => {
  const game = fresh('Dragon')
  const next = takeAction(game, 'player', 0, true, drawAs('Ruby'))
  assert.equal(next.player.recruits, game.player.recruits)
  assert.equal(next.player.hand.length, 5)
  assert.equal(next.opponent.hand.at(-1), id('Ruby'))
  const returned = takeAction(next, 'opponent', 2, true, drawAs('Emerald'))
  assert.equal(returned.player.hand[0], id('Emerald'))
  assert.equal(returned.player.hand.length, 6)
  assert.equal(returned.opponent.hand.length, 5)
})

test('direct tower damage bypasses walls and production upgrades pay on the next regular turn', () => {
  const next = takeAction(fresh('Gem Spear'), 'player', 0, false, random)
  assert.equal(next.opponent.tower, 15)
  assert.equal(next.opponent.wall, 5)
  let game = takeAction(fresh('Miners'), 'player', 0, false, random)
  assert.equal(game.player.brickProd, 3)
  assert.equal(game.player.bricks, 4)
  game = takeAction(game, 'opponent', 0, true, random)
  assert.equal(game.player.bricks, 7)
  assert.equal(game.player.gems, 9)
})

test('invalid or unaffordable actions never mutate state or draw cards', () => {
  const game = fresh('Dragon')
  const noDraw = () => { throw new Error('Invalid action must not draw') }
  for (const index of [-1, 6, 1.5, NaN, Infinity]) assert.equal(takeAction(game, 'player', index, false, noDraw), game)
  assert.equal(takeAction(game, 'opponent', 0, false, noDraw), game)
  assert.equal(takeAction(game, 'player', 0, false, noDraw), game)
})

test('bonus plays replace their slot but never pay production or change the turn', () => {
  const next = takeAction(fresh('Lucky Cache'), 'player', 0, false, drawAs('Quartz'))
  assert.equal(next.turn, 'player')
  assert.equal(next.turnNumber, 1)
  assert.equal(next.player.bricks, 9)
  assert.equal(next.player.gems, 9)
  assert.equal(next.player.recruits, 7)
  assert.equal(next.player.hand[0], id('Quartz'))
  assert.equal(next.player.hand.length, 6)
  assert.equal(next.opponent.bricks, 5)
  const discarded = takeAction(next, 'player', 0, true, random)
  assert.equal(discarded.turn, 'opponent')
  assert.equal(discarded.player.gems, 9)
})

test('Prism and Elven Scout require exactly one legal discard before another play, with no extra income', () => {
  for (const name of ['Prism', 'Elven Scout']) {
    const original = fresh(name)
    let game = takeAction(original, 'player', 0, false, drawAs('Lodestone'))
    assert.equal(game.phase, 'discard')
    assert.equal(game.turn, 'player')
    assert.equal(game.player.hand.length, 6)
    assert.equal(game.turnNumber, 1)
    assert.equal(game.player.hand[0], id('Lodestone'))
    assert.equal(takeAction(game, 'player', 1, false, random), game)
    assert.equal(takeAction(game, 'player', 0, true, random), game)
    const before = structuredClone(game)
    game = takeAction(game, 'player', 1, true, drawAs('Quartz'))
    assert.equal(game.phase, 'play')
    assert.equal(game.player.hand[1], id('Quartz'))
    assert.equal(game.player.hand.length, 6)
    assert.equal(game.turn, 'player')
    for (const resource of resources) assert.equal(game.player[resource], before.player[resource])
    game = takeAction(game, 'player', 1, false, random)
    assert.equal(game.player.tower, original.player.tower + 1)
    assert.equal(game.turn, 'player')
  }
})

test('discarding a draw/discard card normally ends the turn without activating its special effect', () => {
  const game = takeAction(fresh('Prism'), 'player', 0, true, random)
  assert.equal(game.turn, 'opponent')
  assert.equal(game.phase, 'play')
  assert.equal(game.player.gems, 7)
})

test('Lodestone can be played but cannot be discarded in either phase', () => {
  const game = fresh('Lodestone')
  assert.equal(canDiscard(game, 'player', getCard(id('Lodestone'))), false)
  assert.equal(takeAction(game, 'player', 0, true), game)
  const played = takeAction(game, 'player', 0, false, random)
  assert.equal(played.player.tower, 23)
  assert.equal(played.player.gems, 2)
})

test('blocked hands lose instead of stalling, including forced discard', () => {
  const blocked = newGame(drawAs('Lodestone'), 'mm6-27', 'player')
  assert.equal(blocked.winner, 'opponent')
  assert.match(blocked.reason, /no legal/)
  const game = fresh('Prism')
  game.player.hand.fill(id('Lodestone'))
  game.player.hand[0] = id('Prism')
  const next = takeAction(game, 'player', 0, false, drawAs('Lodestone'))
  assert.equal(next.winner, 'opponent')
})

test('conditional effects handle lower, equal, and higher values and clamp generators at one', () => {
  for (const [own, enemy, expected] of [[1, 2, 3], [2, 2, 3], [3, 2, 4]]) {
    const game = fresh('Mother Lode')
    game.player.brickProd = own!
    game.opponent.brickProd = enemy!
    assert.equal(takeAction(game, 'player', 0, false, random).player.brickProd, expected)
  }
  const game = fresh('Earthquake')
  game.player.brickProd = game.opponent.brickProd = 1
  const next = takeAction(game, 'player', 0, false, random)
  assert.equal(next.player.brickProd, 1)
  assert.equal(next.opponent.brickProd, 1)
})

test('Thief steals only available resources and rounds the stolen half up', () => {
  const game = fresh('Thief')
  game.player.recruits = 12
  game.opponent.gems = 3
  game.opponent.bricks = 1
  const next = takeAction(game, 'player', 0, false, random)
  assert.equal(next.player.gems, 9)
  assert.equal(next.player.bricks, 8)
  // The opponent subsequently receives its regular production payout.
  assert.equal(next.opponent.gems, 2)
  assert.equal(next.opponent.bricks, 2)
})

test('wall swaps use the original values on both sides', () => {
  const game = fresh('Shift')
  game.player.bricks = 17
  game.player.wall = 3
  game.opponent.wall = 19
  const next = takeAction(game, 'player', 0, false, random)
  assert.equal(next.player.wall, 19)
  assert.equal(next.opponent.wall, 3)
})

test('all victory paths use the selected tavern targets and stop before drawing or production', () => {
  for (const tavern of taverns) {
    const destruction = fresh('Gem Spear', tavern.id)
    destruction.player.gems = 4
    destruction.opponent.tower = 4
    const building = fresh('Ruby', tavern.id)
    building.player.gems = 3
    building.player.tower = tavern.winTower - 5
    const stockpile = fresh('Lucky Cache', tavern.id)
    stockpile.player.bricks = tavern.winResource - 2
    for (const game of [destruction, building, stockpile]) {
      const next = takeAction(game, 'player', 0, false, () => { throw new Error('Victory must stop drawing') })
      assert.equal(next.winner, 'player', tavern.name)
      assert.equal(next.turnNumber, 1)
      assert.equal(next.opponent.bricks, game.opponent.bricks)
      assert.equal(takeAction(next, 'player', 0), next)
    }
  }
})

test('simultaneous victory is a draw; self-damage can lose the match', () => {
  const game = fresh('Discord')
  game.player.tower = game.opponent.tower = 7
  assert.equal(takeAction(game, 'player', 0, false, random).winner, 'draw')
  const selfDamage = fresh('Berserker')
  selfDamage.player.tower = 3
  assert.equal(takeAction(selfDamage, 'player', 0, false, random).winner, 'opponent')
})

test('incoming production can win before drawing a card', () => {
  const game = fresh('Basic Wall')
  game.opponent.gems = getTavern(game.tavernId).winResource - 2
  const next = takeAction(game, 'player', 0, true, () => { throw new Error('No draw after resource victory') })
  assert.equal(next.winner, 'opponent')
})

test('AI wins when possible, handles forced discard, and respects Lodestone', () => {
  const game = newGame(random, 'mm7-1', 'opponent')
  game.opponent.hand = ['Basic Wall', 'Ruby', 'Gem Spear', 'Miners', 'Minotaur', 'Gemstone Flaw'].map(id)
  game.player.tower = 5
  assert.deepEqual(chooseAction(game), { index: 2, discard: false })
  game.opponent.hand.fill(id('Dragon'))
  assert.equal(chooseAction(game)?.discard, true)
  game.phase = 'discard'
  game.opponent.hand = [id('Lodestone'), id('Basic Wall')]
  assert.deepEqual(chooseAction(game), { index: 1, discard: true })
})

test('three seeded AI matches per tavern finish with legal hands and resource invariants', () => {
  for (const tavern of taverns) for (let seed = 1; seed <= 3; seed++) {
    const random = seededRandom(seed * 12345)
    let game = newGame(random, tavern.id)
    let actions = 0
    while (!game.winner && actions++ < 4000) {
      const action = chooseAction(game)
      assert.ok(action, tavern.name + ' must have a legal action')
      const card = getCard(game[game.turn].hand[action.index]!)
      assert.ok(action.discard ? canDiscard(game, game.turn, card) : canPlay(game, game.turn, card))
      const next = takeAction(game, game.turn, action.index, action.discard, random)
      assert.notEqual(next, game)
      game = next
      if (!game.winner) {
        assert.equal(game[game.turn].hand.length, tavern.cardsInHand + 1)
        assert.equal(game[otherSide(game.turn)].hand.length, tavern.cardsInHand)
      }
      for (const side of ['player', 'opponent'] as const) {
        for (const value of Object.values(game[side])) if (typeof value === 'number') assert.ok(Number.isFinite(value) && value >= 0)
        for (const resource of resources) assert.ok(game[side][production[resource]] >= 1)
      }
    }
    assert.ok(game.winner, tavern.name + ' seed ' + seed + ' must finish')
  }
})

