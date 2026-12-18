export type Suit = 'hearts' | 'clubs' | 'diamonds' | 'spades' | 'jokers'
export type Phase = 'choosing' | 'playing' | 'cleared' | 'won' | 'lost'
export interface Card { id: string; suit: Suit; value: number; rank: string }
export interface Game {
  deck: Card[]
  hand: Card[]
  discard: Card[]
  health: number
  shield: number
  shieldValue: number
  lastPlayedSuit: Suit | null
  round: number
  defeated: number
  totalMonsters: number
  playedThisRoom: number
  playsRequired: number
  redrawn: boolean
  phase: Phase
  log: string[]
}

export const MAX_HEALTH = 21
export const SHIELD_DURABILITY = 22
export const JOKER_VALUE = 21
export const suits: Suit[] = ['hearts', 'clubs', 'diamonds', 'spades']
export const suitInfo = {
  hearts: { symbol: '♥', name: 'Healing', verb: 'Drink', description: 'Restore your health.' },
  clubs: { symbol: '♣', name: 'Monster', verb: 'Fight', description: 'Face what lurks below.' },
  diamonds: { symbol: '♦', name: 'Shield', verb: 'Equip', description: 'Absorb incoming damage.' },
  spades: { symbol: '♠', name: 'Monster', verb: 'Fight', description: 'Face what lurks below.' },
  jokers: { symbol: '✦', name: 'Joker', verb: 'Fight', description: 'The deadliest monster.' },
} as const

export function isMonster(card: Card) {
  return card.suit === 'clubs' || card.suit === 'spades' || card.suit === 'jokers'
}

export function createDeck(): Card[] {
  const deck: Card[] = suits.flatMap(suit => Array.from({ length: 13 }, (_, index) => {
    const rankValue = index + 1
    return { id: `${suit}-${rankValue}`, suit, value: rankValue === 1 ? 20 : rankValue, rank: ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[rankValue] ?? String(rankValue) }
  }))
  return [...deck, ...[1, 2].map(index => ({ id: `jokers-${index}`, suit: 'jokers' as const, value: JOKER_VALUE, rank: '★' }))]
}

export function shuffle(cards: Card[], random = Math.random): Card[] {
  const deck = [...cards]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

export function newGame(deck = createDeck(), random = Math.random): Game {
  const game: Game = {
    deck: [...deck], hand: [], discard: [], health: MAX_HEALTH, shield: 0, shieldValue: 0, lastPlayedSuit: null,
    round: 0, defeated: 0, totalMonsters: deck.filter(isMonster).length,
    playedThisRoom: 0, playsRequired: 0, redrawn: false, phase: 'cleared', log: [],
  }
  nextRound(game, random)
  return game
}

function record(game: Game, message: string) {
  game.log.unshift(message)
  game.log = game.log.slice(0, 30)
}

export function nextRound(game: Game, random = Math.random) {
  if (game.phase !== 'cleared') return
  if (game.defeated === game.totalMonsters) { game.phase = 'won'; return }
  game.round++
  game.deck.push(...game.hand)
  game.deck = shuffle(game.deck, random)
  game.hand = game.deck.splice(0, 4)
  game.playedThisRoom = 0
  game.playsRequired = Math.min(3, game.hand.length)
  game.redrawn = false
  game.phase = 'choosing'
  record(game, `Room ${game.round}. Play ${game.playsRequired} cards.`)
}

export function redraw(game: Game, random = Math.random) {
  if (game.phase !== 'choosing' || game.redrawn || !game.deck.length) return
  game.deck.push(...game.hand)
  game.deck = shuffle(game.deck, random)
  game.hand = game.deck.splice(0, 4)
  game.playsRequired = Math.min(3, game.hand.length)
  game.redrawn = true
  game.phase = 'playing'
  record(game, 'Redrawn. Remaining cards reshuffled.')
}

export function damageFrom(game: Game, card: Card) {
  return game.shield >= card.value ? Math.max(0, card.value - game.shieldValue) : card.value
}

export function healingFrom(game: Game, card: Card) {
  return game.lastPlayedSuit === 'hearts' ? 0 : Math.min(card.value, MAX_HEALTH - game.health)
}

export function playCard(game: Game, id: string) {
  if (game.phase !== 'choosing' && game.phase !== 'playing' && game.phase !== 'cleared') return
  const index = game.hand.findIndex(card => card.id === id)
  if (index < 0) return
  game.phase = 'playing'
  const [card] = game.hand.splice(index, 1)
  game.discard.push(card)
  game.playedThisRoom++
  if (card.suit === 'hearts') {
    const restored = healingFrom(game, card)
    game.health += restored
    record(game, `${card.rank}♥ · Restored ${restored} health${game.lastPlayedSuit === 'hearts' ? ' (consecutive heart)' : restored === 0 ? ' (already full)' : ''}.`)
  } else if (card.suit === 'diamonds') {
    game.shield = SHIELD_DURABILITY
    game.shieldValue = card.value
    record(game, `${card.rank}♦ · Shield equipped: ${SHIELD_DURABILITY} durability, blocks up to ${card.value} per hit.`)
  } else {
    const damage = damageFrom(game, card)
    const blocked = card.value - damage
    game.shield = Math.max(0, game.shield - card.value)
    game.health = Math.max(0, game.health - damage)
    if (game.health > 0) game.defeated++
    record(game, `${card.rank}${suitInfo[card.suit].symbol} · ${game.health > 0 ? 'Monster defeated' : 'Overpowered'}. ${blocked} blocked, ${damage} damage taken.`)
  }
  game.lastPlayedSuit = card.suit
  if (game.health === 0) {
    game.phase = 'lost'
    record(game, 'Defeated. Your health reached zero.')
  } else if (game.defeated === game.totalMonsters) {
    game.phase = 'won'
    record(game, 'All monsters defeated. You win.')
  } else if (game.playedThisRoom >= game.playsRequired) {
    game.phase = 'cleared'
    record(game, `Room ${game.round} cleared.${game.hand.length ? ' Play the last card or return it to the pile.' : ''}`)
  }
}
