import { cellIndex, position, rows } from './square.js'

function isPair(board, a, b) {
  return a !== b && board[a] && board[a].rank === board[b]?.rank
    && Math.abs(Math.floor(a / 5) - Math.floor(b / 5)) <= 1
    && Math.abs(a % 5 - b % 5) <= 1
}

function hasPair(board) {
  return board.some((_, a) => board.some((_, b) => b > a && isPair(board, a, b)))
}

function newGame(deck) {
  const cards = deck.slice()
  // Give even a blocked shuffle one opening pair.
  if (!hasPair(cards.slice(0, 25))) {
    const mate = cards.findIndex((card, i) => i > 0 && card.rank === cards[0].rank)
    ;[cards[1], cards[mate]] = [cards[mate], cards[1]]
  }
  return { board: cards.slice(0, 25), stock: cards.slice(25), selected: null }
}

function canGather({ board, stock }) {
  const gap = board.indexOf(null)
  return gap >= 0 && (stock.length > 0 || board.slice(gap + 1).some(Boolean))
}

function status(state) {
  if (canGather(state) || hasPair(state.board)) return 'playing'
  return state.board.some(Boolean) ? 'lost' : 'won'
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  if (id === 'gather' && canGather(state)) {
    const remaining = state.board.filter(Boolean)
    const drawn = state.stock.slice(0, 25 - remaining.length)
    const board = [...remaining, ...drawn]
    return { board: board.concat(Array(25 - board.length).fill(null)), stock: state.stock.slice(drawn.length), selected: null }
  }
  const index = cellIndex(id)
  if (index === undefined || !state.board[index]) return state
  if (state.selected === index) return { ...state, selected: null }
  if (state.selected !== null && isPair(state.board, state.selected, index)) {
    const board = state.board.slice()
    board[index] = board[state.selected] = null
    return { ...state, board, selected: null }
  }
  return { ...state, selected: index }
}

function view(state) {
  const outcome = status(state)
  let message = 'Pair equal ranks touching at an edge or corner.'
  if (outcome === 'won') message = 'All 26 pairs collected. The strand is complete!'
  else if (outcome === 'lost') message = 'No neighboring pairs remain and the cards cannot shift.'
  else if (!hasPair(state.board)) message = 'Gather the cards to close the gaps and look for another pair.'
  else if (state.selected !== null) message = 'Pick a matching neighbor, or tap the selected card to put it back.'
  const left = state.board.filter(Boolean).length + state.stock.length
  return {
    status: outcome, message,
    stats: [{ label: 'Pairs', value: `${(52 - left) / 2} / 26` }, { label: 'Stock', value: state.stock.length }],
    sections: [{
      label: 'The parade', layout: 'row', rows: rows.map(row => row.map(i => ({
        id: `cell-${i}`, card: state.board[i], empty: !state.board[i],
        label: state.board[i] ? position(i) : 'Gap',
        disabled: outcome !== 'playing' || !state.board[i], selected: state.selected === i,
      }))),
    }],
    actions: [{ id: 'gather', label: 'Gather cards', disabled: !canGather(state) }],
  }
}

export default {
  id: 'pearl-parade', title: 'Pearl Parade',
  tagline: 'Collect neighboring pairs on the Riviera. Close the gaps to bring new partners together.',
  rules: [
    'Clear the whole deck by collecting 26 pairs. Pick two cards of the same rank that touch along an edge or at a corner.',
    'Removing a pair leaves two gaps. You can keep collecting or choose Gather cards whenever a gap opens.',
    'Gather slides the remaining cards into reading order, left to right and top to bottom. Cards from the stock fill the open spaces at the end.',
    'After the stock runs out, you can still gather if a card can shift. The deal ends when you have no pair and no way to gather.',
  ],
  newGame, view, act,
}
