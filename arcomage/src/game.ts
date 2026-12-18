import { cards, getCard, production, resources } from './cards.ts'
import type { Card, Stats } from './cards.ts'
import { DEFAULT_TAVERN, getTavern } from './taverns.ts'

export type Side = 'player' | 'opponent'
export type Random = () => number
export interface Kingdom extends Stats { hand: string[]; nextDrawPosition: number }
export interface Game {
  player: Kingdom
  opponent: Kingdom
  tavernId: string
  turn: Side
  phase: 'play' | 'discard'
  turnNumber: number
  winner: Side | 'draw' | null
  reason: string
  log: string[]
}

export const otherSide = (side: Side): Side => side === 'player' ? 'opponent' : 'player'
const name = (side: Side) => side === 'player' ? 'You' : 'The rival'
const weightedCards = cards.flatMap(card => Array<string>(card.weight).fill(card.id))

// Sampling with replacement matches upstream randomWithProbs; there is no finite draw pile.
export function drawCard(random: Random = Math.random): string {
  const roll = random()
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new Error('Random value must be in [0, 1).')
  return weightedCards[Math.floor(roll * weightedCards.length)]!
}

function kingdom(tavernId: string, random: Random): Kingdom {
  const { tower, wall, bricks, gems, recruits, brickProd, gemProd, recruitProd, cardsInHand } = getTavern(tavernId)
  return { tower, wall, bricks, gems, recruits, brickProd, gemProd, recruitProd,
    hand: Array.from({ length: cardsInHand }, () => drawCard(random)), nextDrawPosition: cardsInHand }
}

function drawIntoHand(kingdom: Kingdom, random: Random) {
  kingdom.hand.splice(kingdom.nextDrawPosition, 0, drawCard(random))
}

function beginTurn(game: Game, random: Random) {
  const kingdom = game[game.turn]
  for (const resource of resources) kingdom[resource] += kingdom[production[resource]]
  checkWinner(game)
  if (!game.winner) drawIntoHand(kingdom, random)
  checkBlocked(game)
}

export function newGame(random: Random = Math.random, tavernId = DEFAULT_TAVERN.id, startingSide?: Side): Game {
  getTavern(tavernId)
  const turn = startingSide ?? (random() < 0.5 ? 'player' : 'opponent')
  const game: Game = {
    player: kingdom(tavernId, random), opponent: kingdom(tavernId, random), tavernId, turn, phase: 'play',
    turnNumber: 1, winner: null, reason: '',
    log: [turn === 'player' ? 'You start. Choose a card.' : 'The rival starts.'],
  }
  beginTurn(game, random)
  return game
}

export function canAfford(kingdom: Stats, card: Card): boolean {
  return kingdom[card.resource] >= card.cost
}

export function canPlay(game: Game, side: Side, card: Card): boolean {
  return !game.winner && game.turn === side && game.phase === 'play' && canAfford(game[side], card)
}

export function canDiscard(game: Game, side: Side, card: Card): boolean {
  return !game.winner && game.turn === side && !card.special?.undiscardable
}

export function applyCard(self: Stats, enemy: Stats, card: Card) {
  self[card.resource] -= card.cost
  card.effect(self, enemy)
}

function checkWinner(game: Game) {
  const { winTower, winResource } = getTavern(game.tavernId)
  const victories = (['player', 'opponent'] as const).filter(side =>
    game[otherSide(side)].tower <= 0 || game[side].tower >= winTower ||
    resources.some(resource => game[side][resource] >= winResource))
  if (!victories.length) return
  game.winner = victories.length === 2 ? 'draw' : victories[0]!
  if (game.winner === 'draw') game.reason = 'Both kingdoms reached a victory condition.'
  else if (game[otherSide(game.winner)].tower <= 0) game.reason = 'The opposing tower has fallen.'
  else if (game[game.winner].tower >= winTower) game.reason = 'A tower reached ' + winTower + '.'
  else game.reason = 'A resource stockpile reached ' + winResource + '.'
}

function checkBlocked(game: Game) {
  if (game.winner) return
  const legal = game[game.turn].hand.some(id => {
    const card = getCard(id)
    return canPlay(game, game.turn, card) || canDiscard(game, game.turn, card)
  })
  if (!legal) {
    game.winner = otherSide(game.turn)
    game.reason = (game.turn === 'player' ? 'You have' : 'The rival has') + ' no legal play or discard.'
  }
}

export function takeAction(game: Game, side: Side, index: number, discard = false, random: Random = Math.random): Game {
  if (game.winner || game.turn !== side || !Number.isInteger(index) || index < 0 || index >= game[side].hand.length) return game
  const card = getCard(game[side].hand[index]!)
  if (discard ? !canDiscard(game, side, card) : !canPlay(game, side, card)) return game
  const next: Game = { ...game, player: { ...game.player, hand: [...game.player.hand] },
    opponent: { ...game.opponent, hand: [...game.opponent.hand] }, log: [...game.log] }
  if (!discard) applyCard(next[side], next[otherSide(side)], card)
  next[side].hand.splice(index, 1)
  next[side].nextDrawPosition = index
  next.log.unshift(name(side) + (discard ? ' discarded ' : ' played ') + card.name + '.')
  next.log = next.log.slice(0, 8)
  checkWinner(next)
  if (next.winner) return next

  if (game.phase === 'discard') {
    // Finish Prism/Elven Scout: replace the discarded card, then play again without production.
    next.phase = 'play'
    drawIntoHand(next[side], random)
  } else if (!discard && (card.special?.playagain || card.special?.drawDiscardPlayagain)) {
    next.phase = card.special.drawDiscardPlayagain ? 'discard' : 'play'
    drawIntoHand(next[side], random)
    if (next.phase === 'discard') next.log[0] += ' Discard one card, then play again.'
  } else {
    next.turn = otherSide(side)
    next.turnNumber++
    beginTurn(next, random)
  }
  checkBlocked(next)
  return next
}

function value(stats: Stats): number {
  return stats.tower * 3 + stats.wall * 0.7 +
    resources.reduce((total, resource) => total + stats[resource] * 0.2 + stats[production[resource]] * 4, 0)
}

// shortcut: one-move AI; the complete card rules are shared with the player, but upstream AI difficulty levels are not ported.
export function chooseAction(game: Game): { index: number; discard: boolean } | null {
  if (game.winner) return null
  const self = game[game.turn]
  const enemy = game[otherSide(game.turn)]
  const { winTower, winResource } = getTavern(game.tavernId)
  let best: { index: number; discard: boolean } | null = null
  let score = -Infinity
  self.hand.forEach((id, index) => {
    const card = getCard(id)
    if (!canPlay(game, game.turn, card)) return
    const after = { ...self }, rival = { ...enemy }
    applyCard(after, rival, card)
    const winning = rival.tower === 0 || after.tower >= winTower || resources.some(resource => after[resource] >= winResource)
    const losing = after.tower === 0 || rival.tower >= winTower || resources.some(resource => rival[resource] >= winResource)
    const candidate = (winning ? 10000 : 0) - (losing ? 10000 : 0) + value(after) - value(rival) +
      (card.special?.playagain || card.special?.drawDiscardPlayagain ? 3 : 0)
    if (candidate > score) { score = candidate; best = { index, discard: false } }
  })
  // Consider throwing away a harmful card as well as discarding when no play is affordable.
  const discardScore = value(self) - value(enemy)
  if (!best || score < discardScore) {
    let largestShortfall = -Infinity
    self.hand.forEach((id, index) => {
      const card = getCard(id)
      if (!canDiscard(game, game.turn, card)) return
      const shortfall = card.cost - self[card.resource]
      if (shortfall > largestShortfall) {
        largestShortfall = shortfall
        best = { index, discard: true }
      }
    })
  }
  return best
}

