import { cellIndex, position, rows } from './square.js'

const columns = rows[0].map(column => rows.map(row => row[column]))
const target = 75
const handNames = {
  0: 'High card', 2: 'One pair', 5: 'Two pairs', 10: 'Three of a kind', 15: 'Straight',
  20: 'Flush', 25: 'Full house', 50: 'Four of a kind', 75: 'Straight flush', 100: 'Royal flush',
}

function handScore(cards) {
  if (!cards.every(Boolean)) return null
  const counts = Array(14).fill(0)
  for (const card of cards) counts[card.rank]++
  const ranks = counts.flatMap((count, rank) => count ? [rank] : [])
  const flush = cards.every(card => card.suit === cards[0].suit)
  const aceHigh = ranks.length === 5 && ranks[0] === 1 && ranks[1] === 10
  const straight = ranks.length === 5 && (ranks[4] - ranks[0] === 4 || aceHigh)
  if (straight && flush) return aceHigh ? 100 : 75
  if (counts.includes(4)) return 50
  if (counts.includes(3) && counts.includes(2)) return 25
  if (flush) return 20
  if (straight) return 15
  if (counts.includes(3)) return 10
  if (counts.filter(count => count === 2).length === 2) return 5
  return counts.includes(2) ? 2 : 0
}

function newGame(deck) {
  return { board: Array(25).fill(null), stock: deck.slice(0, 25) }
}

function act(state, id) {
  const index = cellIndex(id)
  if (index === undefined || state.board[index] || !state.stock.length) return state
  const board = state.board.slice()
  board[index] = state.stock[0]
  return { board, stock: state.stock.slice(1) }
}

function scoreSlot(line, index, score) {
  return {
    id: `${line}-${index}`, label: score === null ? '–' : String(score), disabled: true,
    ariaLabel: `${line} ${index + 1}, ${score === null ? 'unfinished' : handNames[score] + ', ' + score + ' points'}`,
  }
}

function view(state) {
  const scoreLine = indices => handScore(indices.map(i => state.board[i]))
  const rowScores = rows.map(scoreLine)
  const columnScores = columns.map(scoreLine)
  const score = [...rowScores, ...columnScores].reduce((sum, value) => sum + (value ?? 0), 0)
  const outcome = state.stock.length ? 'playing' : score >= target ? 'won' : 'lost'
  let message = 'Place the next card in an open space.'
  if (outcome === 'won') message = `Ledger complete with ${score} points. You reached the ${target}-point target!`
  if (outcome === 'lost') message = `Ledger complete with ${score} points. The target was ${target}.`
  const ledger = rows.map((row, r) => [
    ...row.map(i => ({
      id: `cell-${i}`, card: state.board[i], empty: !state.board[i], disabled: Boolean(state.board[i]),
      label: state.board[i] ? position(i) : '+', ariaLabel: state.board[i] ? undefined : `Place card in ${position(i)}`,
    })),
    scoreSlot('Row', r, rowScores[r]),
  ])
  ledger.push(columnScores.map((points, c) => scoreSlot('Column', c, points)))
  return {
    status: outcome, message,
    stats: [{ label: 'Score', value: `${score} / ${target}` }, { label: 'Placed', value: `${25 - state.stock.length} / 25` }],
    sections: [
      { label: 'Next card', layout: 'row', rows: [[{
        id: 'next', card: state.stock[0], empty: !state.stock.length, label: state.stock.length ? undefined : 'Empty', disabled: true,
      }]] },
      { label: 'The ledger · points at the edges', layout: 'poker-square', rows: ledger },
    ],
    actions: [],
  }
}

export default {
  id: 'velvet-ledger', title: 'Velvet Ledger',
  tagline: 'Place 25 cards in a poker square. Make each card count in two hands.',
  rules: [
    `Fill the five-by-five ledger and score at least ${target} points. Tap any empty space to place the next card.`,
    'Each completed row and column scores once for its best five-card poker hand. Suits are equal. Aces can start a straight at one or finish it above a king.',
    Object.entries(handNames).map(([score, name]) => `${name} (${score})`).join(' · ') + '.',
    'The numbers beside the rows and below the columns show their points. A dash marks an unfinished hand.',
  ],
  newGame, view, act,
}
