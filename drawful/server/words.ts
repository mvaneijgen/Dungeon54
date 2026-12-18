import { randomInt } from 'node:crypto'

const words = `
  acorn apple apron arrow balloon banana basket bat bathtub beach bear bed bee bell
  bicycle bird boat book boot bottle bowl bread brick bridge broom bucket bus button
  cactus cake camera candle candy canoe carrot castle cat cave chair cherry chest clock cloud
  clown coat comb compass cookie cow crab crown cup curtain daisy deer desk dice dog doll
  dolphin door dragon drum duck eagle egg fan feather fence fish flag flower flute fly fork
  fox frog ghost gift giraffe glasses globe glove goat guitar hammer hat heart helmet house
  igloo island jacket jar jelly jug kite key ladder lamp leaf lemon lion lizard lock map mat
  medal melon mirror mitten monkey moon mouse muffin mushroom nail needle nest net octopus onion
  orange owl paint panda paper parrot peach pear pencil penguin pie pig pillow pin pizza plane
  planet plant plate plug pond pony pot purse rabbit radio rain rainbow rake ring robot rocket
  rope rose ruler sail sandwich scarf scissors shark sheep shell ship shoe shovel skate skull
  sled snail snake snowman sock spoon squid squirrel star stool stove sun sword table
  teapot tent tiger toast tomato torch tractor train tree trophy truck trumpet turtle umbrella
  vase violin volcano wagon waffle whale wheel whisk windmill window worm zebra zipper
`.trim().split(/\s+/)

export const promptCount = 5

export function choosePrompts(previous: readonly string[] = [], count = promptCount): string[] {
  const pool = words.filter((word) => !previous.includes(word))
  return Array.from({ length: count }, () => pool.splice(randomInt(pool.length), 1)[0]!)
}

export function letterBank(word: string): string[] {
  const letters = [...word.toUpperCase()]
  while (letters.length < 12) letters.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ'[randomInt(26)]!)

  for (let index = letters.length - 1; index > 0; index--) {
    const other = randomInt(index + 1)
    const letter = letters[index]!
    letters[index] = letters[other]!
    letters[other] = letter
  }
  return letters
}
