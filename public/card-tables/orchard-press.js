const casks = ['Sweet', 'Dry', 'Reserve']

function value(card) {
  return Math.min(card.rank, 10)
}

function ends(rows) {
  return rows.flatMap((row, r) => {
    const first = row.findIndex(Boolean)
    if (first < 0) return []
    const last = row.findLastIndex(Boolean)
    return (first === last ? [first] : [first, last]).map(c => ({
      id: `apple-${r}-${c}`, r, c, value: value(row[c]),
    }))
  })
}

function newGame(deck) {
  const rows = [deck.slice(0, 5), deck.slice(5, 10)]
  const harvest = rows.map(row => row.slice())
  let recipeCard = 10
  // Build the orders from a legal harvest so every shuffled orchard has a solution.
  const orders = [3, 4, 3].map(size => {
    let total = 0
    for (let i = 0; i < size; i++) {
      const available = ends(harvest)
      const pick = available[(deck[recipeCard++].rank - 1) % available.length]
      total += pick.value
      harvest[pick.r][pick.c] = null
    }
    return total
  })
  return { rows, orders, filled: 0, poured: 0 }
}

function needed(state) {
  return (state.orders[state.filled] ?? 0) - state.poured
}

function picks(state) {
  return ends(state.rows).filter(pick => pick.value <= needed(state))
}

function act(state, id) {
  const pick = picks(state).find(pick => pick.id === id)
  if (!pick) return state
  const rows = state.rows.slice()
  rows[pick.r] = rows[pick.r].slice()
  rows[pick.r][pick.c] = null
  const full = pick.value === needed(state)
  return { ...state, rows, filled: state.filled + Number(full), poured: full ? 0 : state.poured + pick.value }
}

function view(state) {
  const available = picks(state).map(pick => pick.id)
  let status = 'playing'
  let message = `Pick an end card from either row. The ${casks[state.filled]} cask needs ${needed(state)} more.`
  if (state.filled === casks.length) {
    status = 'won'
    message = 'Sweet, Dry and Reserve are bottled. Every apple went into the press!'
  } else if (!available.length) {
    status = 'lost'
    message = `The ${casks[state.filled]} cask needs ${needed(state)} more. Every end card is too large. Undo to try a different harvest.`
  }
  const orders = state.orders.map((target, i) => ({
    id: `cask-${i}`, label: `${casks[i]} · ${i < state.filled ? 'Full' : target}`,
    ariaLabel: `${casks[i]} cask, ${i < state.filled ? 'filled' : i === state.filled ? 'current' : 'upcoming'}, order ${target}`,
    disabled: true, selected: i === state.filled,
  }))
  const orchard = state.rows.map((row, r) => row.map((card, c) => {
    const id = `apple-${r}-${c}`
    return { id, card, empty: !card, label: card ? `${value(card)} for the press` : 'Picked', disabled: !available.includes(id) }
  }))
  return {
    status, message,
    stats: [{ label: 'Casks', value: `${state.filled} / ${casks.length}` }, { label: 'Apples left', value: state.rows.flat().filter(Boolean).length }],
    sections: [
      { label: 'Cider orders · fill left to right', layout: 'row', rows: [orders] },
      { label: 'Orchard rows · ace is 1 · faces are 10', layout: 'row', rows: orchard },
    ],
    actions: [],
  }
}

export default {
  id: 'orchard-press', title: 'Orchard Press',
  tagline: 'Pick apples from the ends of two rows. Press just enough cider for each cask.',
  rules: [
    'Fill Sweet, Dry and Reserve in order. The number on each cask is its exact order total.',
    'Pick the leftmost or rightmost remaining card from either row. It goes into the current cask and exposes the next card in that row.',
    'An ace adds 1, numbers add their printed value and J, Q and K add 10. Every suit counts the same.',
    'A cask closes when its total is exact. Plan which cards to leave for later casks. If every end card would overflow the current cask, undo a pick and try another route.',
  ],
  newGame, view, act,
}
