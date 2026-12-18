const goal = 4

function destinations(piles, source) {
  const top = piles[source].top
  return [source - 1, source - 3].filter(index => {
    const other = piles[index]?.top
    return other && (top.suit === other.suit || top.rank === other.rank)
  })
}

function status(state) {
  if (state.stock.length) return 'playing'
  if (state.piles.length <= goal) return 'won'
  return state.piles.some((_, i) => destinations(state.piles, i).length) ? 'playing' : 'lost'
}

function pile(card) {
  return { top: card, size: 1 }
}

function newGame(deck) {
  const cards = deck.filter(card => card.rank <= 6)
  return { piles: cards.slice(0, 7).map(pile), stock: cards.slice(7), selected: null }
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  if (id === 'deal' && state.stock.length) {
    return {
      piles: [...state.piles, ...state.stock.slice(0, 3).map(pile)],
      stock: state.stock.slice(3),
      selected: null,
    }
  }
  const index = state.piles.findIndex((_, i) => id === `pile-${i}`)
  if (index < 0) return state
  if (state.selected === index) return { ...state, selected: null }
  if (state.selected === null) {
    return destinations(state.piles, index).length ? { ...state, selected: index } : state
  }
  if (!destinations(state.piles, state.selected).includes(index)) return state
  const piles = state.piles.slice()
  const moving = piles[state.selected]
  piles[index] = { top: moving.top, size: piles[index].size + moving.size }
  piles.splice(state.selected, 1)
  return { ...state, piles, selected: null }
}

function view(state) {
  const outcome = status(state)
  const targets = state.selected === null ? [] : destinations(state.piles, state.selected)
  let message = 'Pick a pile that matches one or three places to its left.'
  if (outcome === 'won') message = 'The weave is complete. Every card fits on four spindles or fewer.'
  else if (outcome === 'lost') message = 'The loom is full. No piles match one or three places apart.'
  else if (targets.length) message = 'Choose a matching pile to the left, or tap the selected pile to cancel.'
  else if (!state.piles.some((_, i) => destinations(state.piles, i).length)) message = 'No folds available. Deal more thread.'
  return {
    status: outcome,
    message,
    stats: [{ label: 'Piles', value: state.piles.length }, { label: 'Stock', value: state.stock.length }, { label: 'Goal', value: '≤ 4' }],
    sections: [{
      label: 'The loom',
      layout: 'grid',
      rows: [state.piles.map((stack, i) => ({
        id: `pile-${i}`,
        card: stack.top,
        selected: state.selected === i,
        label: `Pile ${i + 1} · ${stack.size} ${stack.size === 1 ? 'card' : 'cards'}`,
        disabled: outcome !== 'playing' || (targets.length ? !targets.includes(i) && state.selected !== i : !destinations(state.piles, i).length),
      }))],
    }],
    actions: [{ id: 'deal', label: state.stock.length ? `Deal ${Math.min(3, state.stock.length)}` : 'Stock empty', disabled: !state.stock.length || outcome !== 'playing' }],
  }
}

export default {
  id: 'silk-and-spindle',
  title: 'Silk & Spindle',
  tagline: 'Fold a ribbon of cards onto four spindles.',
  rules: [
    'Gather all 24 cards (aces through sixes) into four piles or fewer.',
    'Pick a pile, then pick a pile exactly one or three places earlier with the same suit or rank. Count across row breaks.',
    'The moving pile covers its match. The gap closes and the moving card stays on top.',
    'Deal up to three more cards whenever you like. The stock must be empty to win.',
  ],
  newGame, view, act,
}
