// Adapted from ArcoMage HD by Tom Chen, MIT; see LICENSE.upstream.md.
// Card effects, costs, weights and special flags match upstream revision
// efa3ea4120ce2aef4625c50d492a733cf3afbbf7. Artwork is not imported.
export const resources = ['bricks', 'gems', 'recruits'] as const
export type Resource = typeof resources[number]
export type Production = 'brickProd' | 'gemProd' | 'recruitProd'
export type Stats = Record<Resource | Production | 'tower' | 'wall', number>
export const production: Record<Resource, Production> = {
  bricks: 'brickProd', gems: 'gemProd', recruits: 'recruitProd',
}
export interface Card {
  id: string
  name: string
  description: string
  resource: Resource
  cost: number
  weight: number
  special?: { playagain?: boolean; drawDiscardPlayagain?: boolean; undiscardable?: boolean }
  effect: (self: Stats, enemy: Stats) => void
}

function set(person: Stats, prop: keyof Stats, to: number) {
  const minimum = prop === 'brickProd' || prop === 'gemProd' || prop === 'recruitProd' ? 1 : 0
  person[prop] = Math.max(minimum, to)
}
function change(person: Stats, prop: keyof Stats, diff: number) {
  set(person, prop, person[prop] + diff)
}
function damage(person: Stats, amount: number) {
  const overflow = person.wall - amount
  change(person, 'wall', -amount)
  if (overflow < 0) change(person, 'tower', overflow)
}

export const cards: Card[] = [
  {
    id: "0",
    name: "Brick Shortage",
    description: "All players lose 8 bricks",
    resource: 'bricks',
    cost: 0,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'bricks', -8)
      change(_o, 'bricks', -8)
    },
  },
  {
    id: "1",
    name: "Lucky Cache",
    description: "+2 Bricks. +2 Gems. Play again",
    resource: 'bricks',
    cost: 0,
    weight: 1,
    special: { playagain: true },
    effect: (_p, _o) => {
      change(_p, 'bricks', 2)
      change(_p, 'gems', 2)
    },
  },
  {
    id: "2",
    name: "Friendly Terrain",
    description: "+1 Wall. Play again",
    resource: 'bricks',
    cost: 1,
    weight: 2,
    special: { playagain: true },
    effect: (_p, _o) => {
      change(_p, 'wall', 1)
    },
  },
  {
    id: "3",
    name: "Miners",
    description: "+1 Quarry",
    resource: 'bricks',
    cost: 3,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'brickProd', 1)
    },
  },
  {
    id: "4",
    name: "Mother Lode",
    description: "If quarry < enemy quarry, +2 quarry. Else, +1 quarry",
    resource: 'bricks',
    cost: 4,
    weight: 3,
    effect: (_p, _o) => {
      if (_p.brickProd < _o.brickProd) {
        change(_p, 'brickProd', 2)
      } else {
        change(_p, 'brickProd', 1)
      }
    },
  },
  {
    id: "5",
    name: "Dwarven Miners",
    description: "+4 Wall. +1 Quarry",
    resource: 'bricks',
    cost: 7,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 4)
      change(_p, 'brickProd', 1)
    },
  },
  {
    id: "6",
    name: "Work Overtime",
    description: "+5 Wall. You lose 6 gems",
    resource: 'bricks',
    cost: 2,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'wall', 5)
      change(_p, 'gems', -6)
    },
  },
  {
    id: "7",
    name: "Copping the Tech",
    description: "If quarry < enemy quarry, quarry = enemy quarry",
    resource: 'bricks',
    cost: 5,
    weight: 2,
    effect: (_p, _o) => {
      if (_p.brickProd < _o.brickProd) {
        set(_p, 'brickProd', _o.brickProd)
      }
    },
  },
  {
    id: "8",
    name: "Basic Wall",
    description: "+3 Wall",
    resource: 'bricks',
    cost: 2,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'wall', 3)
    },
  },
  {
    id: "9",
    name: "Sturdy Wall",
    description: "+4 Wall",
    resource: 'bricks',
    cost: 3,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 4)
    },
  },
  {
    id: "10",
    name: "Innovations",
    description: "+1 To all player's quarrys, you gain 4 gems",
    resource: 'bricks',
    cost: 2,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'brickProd', 1)
      change(_o, 'brickProd', 1)
      change(_p, 'gems', 4)
    },
  },
  {
    id: "11",
    name: "Foundations",
    description: "If wall = 0, +6 wall, else +3 wall",
    resource: 'bricks',
    cost: 3,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'wall', _p.wall === 0 ? 6 : 3)
    },
  },
  {
    id: "12",
    name: "Tremors",
    description: "All walls take 5 damage. Play again",
    resource: 'bricks',
    cost: 7,
    weight: 2,
    special: { playagain: true },
    effect: (_p, _o) => {
      change(_p, 'wall', -5)
      change(_o, 'wall', -5)
    },
  },
  {
    id: "13",
    name: "Secret Room",
    description: "+1 Magic. Play again",
    resource: 'bricks',
    cost: 8,
    weight: 1,
    special: { playagain: true },
    effect: (_p, _o) => {
      change(_p, 'gemProd', 1)
    },
  },
  {
    id: "14",
    name: "Earthquake",
    description: "-1 To all player's quarrys",
    resource: 'bricks',
    cost: 0,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'brickProd', -1)
      change(_o, 'brickProd', -1)
    },
  },
  {
    id: "15",
    name: "Big Wall",
    description: "+6 Wall",
    resource: 'bricks',
    cost: 5,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'wall', 6)
    },
  },
  {
    id: "16",
    name: "Collapse!",
    description: "-1 Enemy quarry",
    resource: 'bricks',
    cost: 4,
    weight: 2,
    effect: (_p, _o) => {
      change(_o, 'brickProd', -1)
    },
  },
  {
    id: "17",
    name: "New Equipment",
    description: "+2 Quarry",
    resource: 'bricks',
    cost: 6,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'brickProd', 2)
    },
  },
  {
    id: "18",
    name: "Strip Mine",
    description: "-1 Quarry. +10 Wall. You gain 5 gems",
    resource: 'bricks',
    cost: 0,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'brickProd', -1)
      change(_p, 'wall', 10)
      change(_p, 'gems', 5)
    },
  },
  {
    id: "19",
    name: "Reinforced Wall",
    description: "+8 Wall",
    resource: 'bricks',
    cost: 8,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'wall', 8)
    },
  },
  {
    id: "20",
    name: "Porticulus",
    description: "+5 Wall, +1 dungeon",
    resource: 'bricks',
    cost: 9,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 5)
      change(_p, 'recruitProd', 1)
    },
  },
  {
    id: "21",
    name: "Crystal Rocks",
    description: "+7 Wall, gain 7 gems",
    resource: 'bricks',
    cost: 9,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 7)
      change(_p, 'gems', 7)
    },
  },
  {
    id: "22",
    name: "Harmonic Ore",
    description: "+6 Wall, +3 tower",
    resource: 'bricks',
    cost: 11,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 6)
      change(_p, 'tower', 3)
    },
  },
  {
    id: "23",
    name: "Mondo Wall",
    description: "+12 Wall",
    resource: 'bricks',
    cost: 13,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 12)
    },
  },
  {
    id: "24",
    name: "Focused Designs",
    description: "+8 Wall, +5 tower",
    resource: 'bricks',
    cost: 15,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 8)
      change(_p, 'tower', 5)
    },
  },
  {
    id: "25",
    name: "Great Wall",
    description: "+15 Wall",
    resource: 'bricks',
    cost: 16,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 15)
    },
  },
  {
    id: "26",
    name: "Rock Launcher",
    description: "+6 Wall. 10 Damage to enemy",
    resource: 'bricks',
    cost: 18,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 6)
      damage(_o, 10)
    },
  },
  {
    id: "27",
    name: "Dragon's Heart",
    description: "+20 Wall. +8 Tower",
    resource: 'bricks',
    cost: 24,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 20)
      change(_p, 'tower', 8)
    },
  },
  {
    id: "28",
    name: "Forced Labor",
    description: "+9 Wall, lose 5 recruits",
    resource: 'bricks',
    cost: 7,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 9)
      change(_p, 'recruits', -5)
    },
  },
  {
    id: "29",
    name: "Rock Garden",
    description: "+1 Wall. +1 Tower. +2 Recruits",
    resource: 'bricks',
    cost: 1,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 1)
      change(_p, 'tower', 1)
      change(_p, 'recruits', 2)
    },
  },
  {
    id: "30",
    name: "Flood Water",
    description: "Player(s) with lowest wall are -1 Dungeon and 2 damage to tower",
    resource: 'bricks',
    cost: 6,
    weight: 3,
    effect: (_p, _o) => {
      if (_o.wall < _p.wall) {
        change(_o, 'recruitProd', -1)
        change(_o, 'tower', -2)
      } else if (_p.wall === _o.wall) {
        change(_o, 'recruitProd', -1)
        change(_o, 'tower', -2)
        change(_p, 'recruitProd', -1)
        change(_p, 'tower', -2)
      } else {
        change(_p, 'recruitProd', -1)
        change(_p, 'tower', -2)
      }
    },
  },
  {
    id: "31",
    name: "Barracks",
    description: "+6 Recruits, +6 wall. If dungeon < enemy dungeon, +1 dungeon",
    resource: 'bricks',
    cost: 10,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'recruits', 6)
      change(_p, 'wall', 6)
      if (_p.recruitProd < _o.recruitProd) {
        change(_p, 'recruitProd', 1)
      }
    },
  },
  {
    id: "32",
    name: "Battlements",
    description: "+7 Wall, 6 damage to enemy",
    resource: 'bricks',
    cost: 14,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'wall', 7)
      damage(_o, 6)
    },
  },
  {
    id: "33",
    name: "Shift",
    description: "Switch your wall with enemy wall",
    resource: 'bricks',
    cost: 17,
    weight: 2,
    effect: (_p, _o) => {
      const pWallOriginal = _p.wall
      set(_p, 'wall', _o.wall)
      set(_o, 'wall', pWallOriginal)
    },
  },
  {
    id: "34",
    name: "Quartz",
    description: "+1 Tower. Play again",
    resource: 'gems',
    cost: 1,
    weight: 2,
    special: { playagain: true },
    effect: (_p, _o) => {
      change(_p, 'tower', 1)
    },
  },
  {
    id: "35",
    name: "Smoky Quartz",
    description: "1 Damage to enemy tower. Play again",
    resource: 'gems',
    cost: 2,
    weight: 2,
    special: { playagain: true },
    effect: (_p, _o) => {
      change(_o, 'tower', -1)
    },
  },
  {
    id: "36",
    name: "Amethyst",
    description: "+3 Tower",
    resource: 'gems',
    cost: 2,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'tower', 3)
    },
  },
  {
    id: "37",
    name: "Spell Weavers",
    description: "+1 Magic",
    resource: 'gems',
    cost: 3,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'gemProd', 1)
    },
  },
  {
    id: "38",
    name: "Prism",
    description: "Draw 1 card. Discard 1 card. Play again",
    resource: 'gems',
    cost: 2,
    weight: 1,
    special: { drawDiscardPlayagain: true },
    effect: (_p, _o) => {},
  },
  {
    id: "39",
    name: "Lodestone",
    description: "+3 Tower. This card can't be discarded without playing it",
    resource: 'gems',
    cost: 5,
    weight: 2,
    special: { undiscardable: true },
    effect: (_p, _o) => {
      change(_p, 'tower', 3)
    },
  },
  {
    id: "40",
    name: "Solar Flare",
    description: "+2 Tower. 2 Damage to enemy tower",
    resource: 'gems',
    cost: 4,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'tower', 2)
      change(_o, 'tower', -2)
    },
  },
  {
    id: "41",
    name: "Crystal Matrix",
    description: "+1 Magic. +3 Tower. +1 Enemy tower",
    resource: 'gems',
    cost: 6,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'gemProd', 1)
      change(_p, 'tower', 3)
      change(_o, 'tower', 1)
    },
  },
  {
    id: "42",
    name: "Gemstone Flaw",
    description: "3 Damage to enemy tower",
    resource: 'gems',
    cost: 2,
    weight: 3,
    effect: (_p, _o) => {
      change(_o, 'tower', -3)
    },
  },
  {
    id: "43",
    name: "Ruby",
    description: "+5 Tower",
    resource: 'gems',
    cost: 3,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'tower', 5)
    },
  },
  {
    id: "44",
    name: "Gem Spear",
    description: "5 Damage to enemy tower",
    resource: 'gems',
    cost: 4,
    weight: 3,
    effect: (_p, _o) => {
      change(_o, 'tower', -5)
    },
  },
  {
    id: "45",
    name: "Power Burn",
    description: "5 Damage to your tower. +2 Magic",
    resource: 'gems',
    cost: 3,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', -5)
      change(_p, 'gemProd', 2)
    },
  },
  {
    id: "46",
    name: "Harmonic Vibe",
    description: "+1 Magic. +3 Tower. +3 Wall",
    resource: 'gems',
    cost: 7,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'gemProd', 1)
      change(_p, 'tower', 3)
      change(_p, 'wall', 3)
    },
  },
  {
    id: "47",
    name: "Parity",
    description: "All player's magic equals the highest player's magic",
    resource: 'gems',
    cost: 7,
    weight: 2,
    effect: (_p, _o) => {
      const max = Math.max(_o.gemProd, _p.gemProd)
      set(_p, 'gemProd', max)
      set(_o, 'gemProd', max)
    },
  },
  {
    id: "48",
    name: "Emerald",
    description: "+8 Tower",
    resource: 'gems',
    cost: 6,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 8)
    },
  },
  {
    id: "49",
    name: "Pearl of Wisdom",
    description: "+5 Tower. +1 Magic",
    resource: 'gems',
    cost: 9,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 5)
      change(_p, 'gemProd', 1)
    },
  },
  {
    id: "50",
    name: "Shatterer",
    description: "-1 Magic. 9 Damage to enemy tower",
    resource: 'gems',
    cost: 8,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'gemProd', -1)
      change(_o, 'tower', -9)
    },
  },
  {
    id: "51",
    name: "Crumblestone",
    description: "+5 Tower. Enemy loses 6 bricks",
    resource: 'gems',
    cost: 7,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 5)
      change(_o, 'bricks', -6)
    },
  },
  {
    id: "52",
    name: "Sapphire",
    description: "+11 Tower",
    resource: 'gems',
    cost: 10,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 11)
    },
  },
  {
    id: "53",
    name: "Discord",
    description: "7 Damage to all towers, all players magic -1",
    resource: 'gems',
    cost: 5,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'tower', -7)
      change(_o, 'tower', -7)
      change(_p, 'gemProd', -1)
      change(_o, 'gemProd', -1)
    },
  },
  {
    id: "54",
    name: "Fire Ruby",
    description: "+6 Tower. 4 Damage to enemy tower",
    resource: 'gems',
    cost: 13,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 6)
      change(_o, 'tower', -4)
    },
  },
  {
    id: "55",
    name: "Quarry's Help",
    description: "+7 Tower. Lose 10 bricks",
    resource: 'gems',
    cost: 4,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 7)
      change(_p, 'bricks', -10)
    },
  },
  {
    id: "56",
    name: "Crystal Shield",
    description: "+8 Tower. +3 Wall",
    resource: 'gems',
    cost: 12,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 8)
      change(_p, 'wall', 3)
    },
  },
  {
    id: "57",
    name: "Empathy Gem",
    description: "+8 Tower. +1 Dungeon",
    resource: 'gems',
    cost: 14,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 8)
      change(_p, 'recruitProd', 1)
    },
  },
  {
    id: "58",
    name: "Diamond",
    description: "+15 Tower",
    resource: 'gems',
    cost: 16,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 15)
    },
  },
  {
    id: "59",
    name: "Sanctuary",
    description: "+10 Tower. +5 Wall, gain 5 recruits",
    resource: 'gems',
    cost: 15,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 10)
      change(_p, 'wall', 5)
      change(_p, 'recruits', 5)
    },
  },
  {
    id: "60",
    name: "Lava Jewel",
    description: "+12 Tower. 6 Damage to enemy",
    resource: 'gems',
    cost: 17,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 12)
      damage(_o, 6)
    },
  },
  {
    id: "61",
    name: "Dragon's Eye",
    description: "+20 Tower",
    resource: 'gems',
    cost: 21,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 20)
    },
  },
  {
    id: "62",
    name: "Crystallize",
    description: "+11 Tower. -6 Wall",
    resource: 'gems',
    cost: 8,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 11)
      change(_p, 'wall', -6)
    },
  },
  {
    id: "63",
    name: "Bag of Baubles",
    description: "If tower < enemy tower, +2 tower. Else +1 tower",
    resource: 'gems',
    cost: 0,
    weight: 2,
    effect: (_p, _o) => {
      if (_p.tower < _o.tower) {
        change(_p, 'tower', 2)
      } else {
        change(_p, 'tower', 1)
      }
    },
  },
  {
    id: "64",
    name: "Rainbow",
    description: "+1 Tower to all players. You gain 3 gems",
    resource: 'gems',
    cost: 0,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 1)
      change(_o, 'tower', 1)
      change(_p, 'gems', 3)
    },
  },
  {
    id: "65",
    name: "Apprentice",
    description: "+4 Tower, you lose 3 recruits, 2 damage to enemy tower",
    resource: 'gems',
    cost: 5,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'tower', 4)
      change(_p, 'recruits', -3)
      change(_o, 'tower', -2)
    },
  },
  {
    id: "66",
    name: "Lightning Shard",
    description: "If Tower > enemy wall, 8 damage to enemy tower. Else 8 damage",
    resource: 'gems',
    cost: 11,
    weight: 2,
    effect: (_p, _o) => {
      if (_p.tower > _o.wall) {
        change(_o, 'tower', -8)
      } else {
        damage(_o, 8)
      }
    },
  },
  {
    id: "67",
    name: "Phase Jewel",
    description: "+13 Tower. +6 Recruits. +6 Bricks",
    resource: 'gems',
    cost: 18,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'tower', 13)
      change(_p, 'recruits', 6)
      change(_p, 'bricks', 6)
    },
  },
  {
    id: "68",
    name: "Mad Cow Disease",
    description: "All players lose 6 recruits",
    resource: 'recruits',
    cost: 0,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'recruits', -6)
      change(_o, 'recruits', -6)
    },
  },
  {
    id: "69",
    name: "Faerie",
    description: "2 Damage. Play again",
    resource: 'recruits',
    cost: 1,
    weight: 1,
    special: { playagain: true },
    effect: (_p, _o) => {
      damage(_o, 2)
    },
  },
  {
    id: "70",
    name: "Moody Goblins",
    description: "4 Damage. You lose 3 gems",
    resource: 'recruits',
    cost: 1,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 4)
      change(_p, 'gems', -3)
    },
  },
  {
    id: "71",
    name: "Minotaur",
    description: "+1 Dungeon",
    resource: 'recruits',
    cost: 3,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'recruitProd', 1)
    },
  },
  {
    id: "72",
    name: "Elven Scout",
    description: "Draw 1 card. Discard 1 card. Play again",
    resource: 'recruits',
    cost: 2,
    weight: 1,
    special: { drawDiscardPlayagain: true },
    effect: (_p, _o) => {},
  },
  {
    id: "73",
    name: "Goblin Mob",
    description: "6 Damage. You take 3 damage",
    resource: 'recruits',
    cost: 3,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 6)
      damage(_p, 3)
    },
  },
  {
    id: "74",
    name: "Goblin Archers",
    description: "3 Damage to enemy tower. You take 1 damage",
    resource: 'recruits',
    cost: 4,
    weight: 2,
    effect: (_p, _o) => {
      change(_o, 'tower', -3)
      damage(_p, 1)
    },
  },
  {
    id: "75",
    name: "Shadow Faerie",
    description: "2 Damage to enemy tower. Play again",
    resource: 'recruits',
    cost: 6,
    weight: 2,
    special: { playagain: true },
    effect: (_p, _o) => {
      change(_o, 'tower', -2)
    },
  },
  {
    id: "76",
    name: "Orc",
    description: "5 Damage",
    resource: 'recruits',
    cost: 3,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 5)
    },
  },
  {
    id: "77",
    name: "Dwarves",
    description: "4 Damage. +3 Wall",
    resource: 'recruits',
    cost: 5,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 4)
      change(_p, 'wall', 3)
    },
  },
  {
    id: "78",
    name: "Little Snakes",
    description: "4 Damage to enemy tower",
    resource: 'recruits',
    cost: 6,
    weight: 3,
    effect: (_p, _o) => {
      change(_o, 'tower', -4)
    },
  },
  {
    id: "79",
    name: "Troll Trainer",
    description: "+2 Dungeon",
    resource: 'recruits',
    cost: 7,
    weight: 3,
    effect: (_p, _o) => {
      change(_p, 'recruitProd', 2)
    },
  },
  {
    id: "80",
    name: "Tower Gremlin",
    description: "2 Damage. +4 Tower. +2 Wall",
    resource: 'recruits',
    cost: 8,
    weight: 2,
    effect: (_p, _o) => {
      damage(_o, 2)
      change(_p, 'tower', 4)
      change(_p, 'wall', 2)
    },
  },
  {
    id: "81",
    name: "Full Moon",
    description: "+1 to all player's dungeon. You gain 3 recruits",
    resource: 'recruits',
    cost: 0,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'recruitProd', 1)
      change(_o, 'recruitProd', 1)
      change(_p, 'recruits', 3)
    },
  },
  {
    id: "82",
    name: "Slasher",
    description: "6 Damage",
    resource: 'recruits',
    cost: 5,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 6)
    },
  },
  {
    id: "83",
    name: "Ogre",
    description: "7 Damage",
    resource: 'recruits',
    cost: 6,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 7)
    },
  },
  {
    id: "84",
    name: "Rabid Sheep",
    description: "6 Damage. Enemy loses 3 recruits",
    resource: 'recruits',
    cost: 6,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 6)
      change(_o, 'recruits', -3)
    },
  },
  {
    id: "85",
    name: "Imp",
    description: "6 Damage. All players lose 5 bricks, gems and recruits",
    resource: 'recruits',
    cost: 5,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 6)
      change(_p, 'bricks', -5)
      change(_p, 'gems', -5)
      change(_p, 'recruits', -5)
      change(_o, 'bricks', -5)
      change(_o, 'gems', -5)
      change(_o, 'recruits', -5)
    },
  },
  {
    id: "86",
    name: "Spizzer",
    description: "If enemy wall = 0, 10 damage, else 6 damage",
    resource: 'recruits',
    cost: 8,
    weight: 2,
    effect: (_p, _o) => {
      if (_o.wall === 0) {
        damage(_o, 10)
      } else {
        damage(_o, 6)
      }
    },
  },
  {
    id: "87",
    name: "Werewolf",
    description: "9 Damage",
    resource: 'recruits',
    cost: 9,
    weight: 2,
    effect: (_p, _o) => {
      damage(_o, 9)
    },
  },
  {
    id: "88",
    name: "Corrosion Cloud",
    description: "If enemy wall > 0, 10 damage, else 7 damage",
    resource: 'recruits',
    cost: 11,
    weight: 2,
    effect: (_p, _o) => {
      if (_o.wall > 0) {
        damage(_o, 10)
      } else {
        damage(_o, 7)
      }
    },
  },
  {
    id: "89",
    name: "Unicorn",
    description: "If magic > enemy magic, 12 damage, else 8 damage",
    resource: 'recruits',
    cost: 9,
    weight: 2,
    effect: (_p, _o) => {
      if (_p.gemProd > _o.gemProd) {
        damage(_o, 12)
      } else {
        damage(_o, 8)
      }
    },
  },
  {
    id: "90",
    name: "Elven Archers",
    description: "If wall > enemy wall, 6 damage to enemy tower, else 6 damage",
    resource: 'recruits',
    cost: 10,
    weight: 2,
    effect: (_p, _o) => {
      if (_p.wall > _o.wall) {
        change(_o, 'tower', -6)
      } else {
        damage(_o, 6)
      }
    },
  },
  {
    id: "91",
    name: "Succubus",
    description: "5 Damage to enemy tower, enemy loses 8 recruits",
    resource: 'recruits',
    cost: 14,
    weight: 2,
    effect: (_p, _o) => {
      change(_o, 'tower', -5)
      change(_o, 'recruits', -8)
    },
  },
  {
    id: "92",
    name: "Rock Stompers",
    description: "8 Damage, -1 enemy quarry",
    resource: 'recruits',
    cost: 11,
    weight: 2,
    effect: (_p, _o) => {
      damage(_o, 8)
      change(_o, 'brickProd', -1)
    },
  },
  {
    id: "93",
    name: "Thief",
    description: "Enemy loses 10 gems, 5 bricks, you gain 1/2 amt. round up",
    resource: 'recruits',
    cost: 12,
    weight: 2,
    effect: (_p, _o) => {
      change(_p, 'gems', Math.ceil((_o.gems >= 10 ? 10 : _o.gems) / 2))
      change(_p, 'bricks', Math.ceil((_o.bricks >= 5 ? 5 : _o.bricks) / 2))
      change(_o, 'gems', -10)
      change(_o, 'bricks', -5)
    },
  },
  {
    id: "94",
    name: "Stone Giant",
    description: "10 Damage. +4 Wall",
    resource: 'recruits',
    cost: 15,
    weight: 2,
    effect: (_p, _o) => {
      damage(_o, 10)
      change(_p, 'wall', 4)
    },
  },
  {
    id: "95",
    name: "Vampire",
    description: "10 Damage. Enemy loses 5 recruits, -1 enemy dungeon",
    resource: 'recruits',
    cost: 17,
    weight: 2,
    effect: (_p, _o) => {
      damage(_o, 10)
      change(_o, 'recruits', -5)
      change(_o, 'recruitProd', -1)
    },
  },
  {
    id: "96",
    name: "Dragon",
    description: "20 Damage. Enemy loses 10 gems, -1 enemy dungeon",
    resource: 'recruits',
    cost: 25,
    weight: 2,
    effect: (_p, _o) => {
      damage(_o, 20)
      change(_o, 'gems', -10)
      change(_o, 'recruitProd', -1)
    },
  },
  {
    id: "97",
    name: "Spearman",
    description: "If wall > enemy wall do 3 damage else do 2 damage",
    resource: 'recruits',
    cost: 2,
    weight: 3,
    effect: (_p, _o) => {
      if (_p.wall > _o.wall) {
        damage(_o, 3)
      } else {
        damage(_o, 2)
      }
    },
  },
  {
    id: "98",
    name: "Gnome",
    description: "3 Damage. +1 Gem",
    resource: 'recruits',
    cost: 2,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 3)
      change(_p, 'gems', 1)
    },
  },
  {
    id: "99",
    name: "Berserker",
    description: "8 Damage. 3 Damage to your tower",
    resource: 'recruits',
    cost: 4,
    weight: 3,
    effect: (_p, _o) => {
      damage(_o, 8)
      change(_p, 'tower', -3)
    },
  },
  {
    id: "100",
    name: "Warlord",
    description: "13 Damage. You lose 3 gems",
    resource: 'recruits',
    cost: 13,
    weight: 2,
    effect: (_p, _o) => {
      damage(_o, 13)
      change(_p, 'gems', -3)
    },
  },
  {
    id: "101",
    name: "Pegasus Lancer",
    description: "12 Damage to enemy tower",
    resource: 'recruits',
    cost: 18,
    weight: 2,
    effect: (_p, _o) => {
      change(_o, 'tower', -12)
    },
  },
]



const cardById = new Map(cards.map(card => [card.id, card]))
export function getCard(id: string): Card {
  const card = cardById.get(id)
  if (!card) throw new Error('Unknown card: ' + id)
  return card
}
