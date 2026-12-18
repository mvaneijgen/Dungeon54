const rows = Array.from({ length: 7 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, column) => row * (row + 1) / 2 + column))

const children = rows.flatMap((row, level) =>
  row.map((_, column) => rows[level + 1]?.slice(column, column + 2) ?? []))

function exposed(board) {
  return board.flatMap((card, i) => card && children[i].every(child => !board[child]) ? [i] : [])
}

function newGame(deck) {
  const pool = deck.slice()
  const board = Array(28).fill(null)
  const remaining = Array(28).fill(true)
  const requiredDraws = []
  // Assign cards in a legal clearing order. Some partners come from the stock.
  while (remaining.some(Boolean)) {
    const open = exposed(remaining)
    const card = pool.shift()
    const pick = (card.rank + ['spades', 'hearts', 'diamonds', 'clubs'].indexOf(card.suit)) % open.length
    const [first] = open.splice(pick, 1)
    board[first] = card
    remaining[first] = false
    if (card.rank === 13) continue
    const mateIndex = pool.findIndex(other => card.rank + other.rank === 13)
    const [mate] = pool.splice(mateIndex, 1)
    if (open.length && card.suit !== 'hearts') {
      const second = open[mate.rank % open.length]
      board[second] = mate
      remaining[second] = false
    } else {
      requiredDraws.push(mate)
    }
  }
  // Keep filler cards shuffled between required draws, in their original deck slots.
  const stock = deck.filter(card => !board.includes(card)).map(card =>
    pool.includes(card) ? card : requiredDraws.shift())
  return { board, stock, waste: [], selected: null }
}

function options(state) {
  const cards = exposed(state.board).map(index => ({ id: `stone-${index}`, card: state.board[index], index }))
  if (state.waste.length) cards.push({ id: 'waste', card: state.waste.at(-1) })
  return cards
}

function status(state, cards) {
  if (!state.board.some(Boolean)) return 'won'
  if (state.stock.length || cards.some(({ card }) => card.rank === 13)) return 'playing'
  return cards.some(({ card }) => cards.some(other => card.rank + other.card.rank === 13)) ? 'playing' : 'lost'
}

function act(state, id) {
  const cards = options(state)
  if (status(state, cards) !== 'playing') return state
  if (id === 'draw' && state.stock.length) {
    return { ...state, stock: state.stock.slice(1), waste: [...state.waste, state.stock[0]], selected: null }
  }
  const choice = cards.find(slot => slot.id === id)
  if (!choice) return state
  if (id === state.selected) return { ...state, selected: null }
  const previous = cards.find(slot => slot.id === state.selected)
  let removed
  if (choice.card.rank === 13) removed = [choice]
  else if (previous && choice.card.rank + previous.card.rank === 13) removed = [choice, previous]
  else return { ...state, selected: id }
  const board = state.board.slice()
  let waste = state.waste
  for (const slot of removed) {
    if (slot.id === 'waste') waste = waste.slice(0, -1)
    else board[slot.index] = null
  }
  return { ...state, board, waste, selected: null }
}

function view(state) {
  const cards = options(state)
  const outcome = status(state, cards)
  const selected = cards.find(slot => slot.id === state.selected)
  let message = 'Choose two uncovered cards that total 13, or remove a king on its own.'
  if (outcome === 'won') message = 'The crown has fallen. Every stone is clear!'
  else if (outcome === 'lost') message = 'The stock is empty and no uncovered cards can be removed.'
  else if (selected) message = `Find an uncovered ${['', 'ace', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen'][13 - selected.card.rank]} to complete the pair.`
  const pyramid = rows.map(row => row.map(i => ({
    id: `stone-${i}`, card: state.board[i] ?? undefined, empty: !state.board[i],
    disabled: outcome !== 'playing' || !cards.some(slot => slot.index === i),
    selected: state.selected === `stone-${i}`,
  })))
  const waste = state.waste.at(-1)
  return {
    status: outcome, message,
    stats: [{ label: 'Stones left', value: state.board.filter(Boolean).length }, { label: 'Stock', value: state.stock.length }],
    sections: [
      { label: 'The pyramid', layout: 'pyramid', rows: pyramid },
      { label: 'Waste', layout: 'row', rows: [[{
        id: 'waste', card: waste, empty: !waste, selected: state.selected === 'waste',
        disabled: !waste || outcome !== 'playing', label: waste ? undefined : 'Empty',
      }]] },
    ],
    actions: [{ id: 'draw', label: 'Draw to waste', disabled: !state.stock.length || outcome !== 'playing' }],
  }
}

export default {
  id: 'crownfall', title: 'Crownfall',
  tagline: 'Bring down a royal pyramid, one pair of thirteen at a time.',
  rules: [
    'Clear the pyramid. A stone is uncovered when both cards immediately below it are gone. The bottom row starts uncovered.',
    'Choose two uncovered cards totaling 13. Ace counts as 1, jack as 11, queen as 12. Remove a king with one tap.',
    'Draw through the stock once. The top waste card can pair with a stone, and removing it reveals the waste card underneath. Only the pyramid needs to be cleared.',
  ],
  newGame, view, act,
}
