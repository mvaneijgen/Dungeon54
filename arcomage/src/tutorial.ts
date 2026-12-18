import { cards, getCard } from './cards.ts'
import { newGame, takeAction } from './game.ts'
import type { Game } from './game.ts'
import { DEFAULT_TAVERN } from './taverns.ts'

export interface TutorialFrame {
  game: Game
  caption: string
  cardId: string | null
  motion: 'draw' | 'play' | 'discard' | 'none'
}
export interface TutorialLesson {
  title: string
  explanation: string
  frames: TutorialFrame[]
}

function cardId(name: string): string {
  const card = cards.find(card => card.name === name)
  if (!card) throw new Error('Unknown tutorial card: ' + name)
  return card.id
}

const totalWeight = cards.reduce((total, card) => total + card.weight, 0)
function draw(name: string) {
  const index = cards.findIndex(card => card.id === cardId(name))
  const lower = cards.slice(0, index).reduce((total, card) => total + card.weight, 0)
  return () => (lower + 0.5) / totalWeight
}

function setup(name: string): Game {
  const game = newGame(draw('Basic Wall'), DEFAULT_TAVERN.id, 'player')
  game.player.hand[0] = cardId(name)
  return game
}

function frame(game: Game, caption: string, name: string | null, motion: TutorialFrame['motion'] = 'none'): TutorialFrame {
  return { game, caption, cardId: name ? cardId(name) : null, motion }
}

// Real rule transitions keep these isolated examples in sync with the playable game.
export function createTutorial(): TutorialLesson[] {
  const income = setup('Basic Wall')
  const beforeIncome = structuredClone(income)
  for (const resource of ['bricks', 'gems', 'recruits'] as const) beforeIncome.player[resource] = DEFAULT_TAVERN[resource]
  beforeIncome.player.hand.pop()

  const wall = setup('Basic Wall')
  const attack = setup('Orc')
  attack.opponent.wall = 3
  const direct = setup('Gem Spear')
  const discard = setup('Dragon')
  const discarded = takeAction(discard, 'player', 0, true, draw('Basic Wall'))
  const returned = takeAction(discarded, 'opponent', 0, true, draw('Amethyst'))
  const bonus = setup('Quartz')
  const prism = setup('Prism')
  const forced = takeAction(prism, 'player', 0, false, draw('Basic Wall'))
  const continued = takeAction(forced, 'player', 0, true, draw('Amethyst'))
  const victory = setup('Ruby')
  victory.player.tower = DEFAULT_TAVERN.winTower - 5

  return [
    {
      title: 'Your resources power your cards',
      explanation: 'Bricks pay for red cards, gems for purple cards, and recruits for green cards. At the start of your turn, your generators produce resources and you draw a card.',
      frames: [
        frame(beforeIncome, 'A new turn is about to begin. Each generator produces 2.', null),
        frame(income, 'Each store grows from 10 to 12. Your hand grows from 5 to 6 cards.', null, 'draw'),
      ],
    },
    {
      title: 'Pay the cost. Build your defences.',
      explanation: 'Select a card, then tap Play card. Its cost comes from the matching resource. Basic Wall costs 2 bricks and adds 3 wall.',
      frames: [
        frame(wall, 'You have 12 bricks and a wall of 5. Select Basic Wall.', 'Basic Wall'),
        frame(takeAction(wall, 'player', 0, false, draw('Basic Wall')), 'Pay 2 bricks: 12 becomes 10. Your wall grows from 5 to 8. The turn passes to the rival.', 'Basic Wall', 'play'),
      ],
    },
    {
      title: 'Walls take the first hit',
      explanation: 'Ordinary damage hits the wall first. Any damage left over reaches the tower. Orc deals 5 damage.',
      frames: [
        frame(attack, 'The rival has 3 wall protecting a tower of 15.', 'Orc'),
        frame(takeAction(attack, 'player', 0, false, draw('Basic Wall')), '3 damage breaks the wall. The remaining 2 lowers the rival tower from 15 to 13.', 'Orc', 'play'),
      ],
    },
    {
      title: 'Some attacks bypass the wall',
      explanation: 'Read the effect: cards that specify tower damage ignore the wall. Gem Spear deals 5 damage straight to the tower.',
      frames: [
        frame(direct, 'The rival has 5 wall and a tower of 15.', 'Gem Spear'),
        frame(takeAction(direct, 'player', 0, false, draw('Basic Wall')), 'The tower drops from 15 to 10. The wall stays at 5.', 'Gem Spear', 'play'),
      ],
    },
    {
      title: 'Stuck? Discard for free.',
      explanation: 'You can discard a card instead of paying for it. This ends your turn. A replacement arrives at the start of your next turn. Lodestone is the exception: it cannot be discarded.',
      frames: [
        frame(discard, 'Dragon costs 25 recruits. You only have 12, so you cannot play it.', 'Dragon'),
        frame(discarded, 'Discard Dragon for free. You still have 12 recruits and now hold 5 cards.', 'Dragon', 'discard'),
        frame(returned, 'After the rival’s turn, production pays and a new card brings your hand back to 6.', 'Amethyst', 'draw'),
      ],
    },
    {
      title: '“Play again” keeps your turn',
      explanation: 'Quartz adds 1 tower, replaces itself, and lets you play again. Bonus plays do not pay production. Discarding a bonus card normally ends your turn.',
      frames: [
        frame(bonus, 'You have 12 gems. Quartz costs 1.', 'Quartz'),
        frame(takeAction(bonus, 'player', 0, false, draw('Amethyst')), 'Your tower rises to 16. You have 11 gems and a replacement card. It is still your turn.', 'Amethyst', 'draw'),
      ],
    },
    {
      title: 'Draw. Discard. Play again.',
      explanation: 'Prism and Elven Scout first replace themselves, then make you discard one card. That discard is replaced too. Then you can play again, without extra production. You still cannot discard Lodestone.',
      frames: [
        frame(prism, 'Play Prism for 2 gems.', 'Prism'),
        frame(forced, 'A card arrives. Now you must discard one card; playing is temporarily blocked.', 'Basic Wall', 'draw'),
        frame(continued, 'Discard Basic Wall and draw Amethyst. Your gems stay at 10. You can play again.', 'Amethyst', 'discard'),
      ],
    },
    {
      title: 'Three ways to win',
      explanation: 'Reach the tavern’s tower target, destroy the rival tower, or stockpile enough of any one resource. In On The House, the targets are 30 tower or 100 of one resource. Other taverns differ.',
      frames: [
        frame(victory, 'Your tower is at 25. Ruby adds 5.', 'Ruby'),
        frame(takeAction(victory, 'player', 0, false, draw('Basic Wall')), '30 tower. You win immediately. Pick a tavern and try a match!', 'Ruby', 'play'),
      ],
    },
  ]
}

export function tutorialCard(frame: TutorialFrame) {
  return frame.cardId ? getCard(frame.cardId) : null
}

