const shoalCount = 6
const shoalDepth = 5
const shoreSize = shoalCount * shoalDepth

function adjacent(a, b) {
  const gap = Math.abs(a.rank - b.rank)
  return gap === 1 || gap === 12
}

function cardsLeft(state) {
  return state.shoals.reduce((count, shoal) => count + shoal.length, 0)
}

function status(state) {
  if (!cardsLeft(state)) return 'won'
  if (state.stock.length || state.wildAvailable) return 'playing'
  return state.shoals.some(shoal => shoal.length && adjacent(shoal.at(-1), state.current)) ? 'playing' : 'lost'
}

function newGame(deck) {
  const shoals = Array.from({ length: shoalCount }, (_, i) => deck.slice(i * shoalDepth, (i + 1) * shoalDepth))
  return { shoals, current: deck[shoreSize], stock: deck.slice(shoreSize + 1), wildAvailable: true, wildArmed: false }
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  if (id === 'wild' && state.wildAvailable) {
    return { ...state, wildArmed: !state.wildArmed }
  }
  if (id === 'draw' && state.stock.length) {
    return { ...state, current: state.stock[0], stock: state.stock.slice(1), wildArmed: false }
  }
  const index = state.shoals.findIndex((_, i) => id === `shoal-${i}`)
  const card = state.shoals[index]?.at(-1)
  if (!card || (!state.wildArmed && !adjacent(card, state.current))) return state
  return {
    ...state,
    shoals: state.shoals.map((shoal, i) => i === index ? shoal.slice(0, -1) : shoal),
    current: card,
    wildAvailable: state.wildAvailable && !state.wildArmed,
    wildArmed: false,
  }
}

function view(state) {
  const outcome = status(state)
  let message = 'Play an exposed card one rank above or below the current.'
  if (outcome === 'won') message = 'All six shoals are clear. The harbor is open!'
  else if (outcome === 'lost') message = 'The tide has run out. No exposed card fits the current.'
  else if (state.wildArmed) message = 'Wild Tide is ready. Choose any exposed card, or cancel to save it.'
  else if (!state.shoals.some(shoal => shoal.length && adjacent(shoal.at(-1), state.current))) {
    message = state.stock.length
      ? (state.wildAvailable ? 'No exposed card fits. Draw a current or use Wild Tide.' : 'No exposed card fits. Draw a new current.')
      : 'No exposed card fits. Use Wild Tide to keep playing.'
  }
  const rows = state.shoals.map((shoal, column) => {
    if (!shoal.length) return [{ id: `clear-${column}`, empty: true, disabled: true, label: 'Clear' }]
    return shoal.map((card, depth) => {
      const exposed = depth === shoal.length - 1
      return {
        id: exposed ? `shoal-${column}` : `buried-${column}-${depth}`,
        card,
        disabled: !exposed || (!state.wildArmed && !adjacent(card, state.current)),
      }
    })
  })
  return {
    status: outcome, message,
    stats: [{ label: 'Shoal cards', value: cardsLeft(state) }, { label: 'Stock', value: state.stock.length }],
    sections: [
      { label: 'Current', layout: 'row', rows: [[{ id: 'current', card: state.current, disabled: true }]] },
      { label: 'Shoals', layout: 'columns', rows },
    ],
    actions: [
      { id: 'draw', label: 'Draw a current', disabled: !state.stock.length || outcome !== 'playing' },
      { id: 'wild', label: state.wildArmed ? 'Cancel Wild Tide' : 'Wild Tide', disabled: !state.wildAvailable || outcome !== 'playing' },
    ],
  }
}

export default {
  id: 'tideglass', title: 'Tideglass',
  tagline: 'Ride runs of rising and falling ranks to clear six shoals.',
  rules: [
    'Clear all 30 shoal cards. Only the last card in each column is exposed.',
    'Play an exposed card one rank above or below the current. That card becomes the new current. Suits do not matter. Ace connects to both king and two.',
    'Draw from the stock any time to replace the current. Once per deal, Wild Tide lets you play any exposed card.',
  ],
  newGame, view, act,
}
