function newGame(deck) {
  return {
    piles: deck.slice(0, 4).map(card => [card]),
    stock: deck.slice(4), sparks: 3, sparking: false, selected: null,
  }
}

function strength(card) {
  return card.rank === 1 ? 14 : card.rank
}

function canDiscard(piles, index) {
  const card = piles[index].at(-1)
  return card && piles.some(pile => {
    const other = pile.at(-1)
    return other?.suit === card.suit && strength(other) > strength(card)
  })
}

function canShift(piles, index) {
  return piles[index].length > 1 && piles.some(pile => !pile.length)
}

function canSpark(state) {
  return state.sparks > 0 && state.piles.some(pile => pile.length && pile.at(-1).rank !== 1)
}

function litCount(piles) {
  return piles.filter(pile => pile.at(-1)?.rank === 1).length
}

function status(state) {
  if (litCount(state.piles) === 4) return 'won'
  if (state.stock.length || canSpark(state)) return 'playing'
  return state.piles.some((_, i) => canDiscard(state.piles, i) || canShift(state.piles, i)) ? 'playing' : 'lost'
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  if (id === 'deal' && state.stock.length) {
    const piles = state.piles.map((pile, i) => [...pile, state.stock[i]])
    return { ...state, piles, stock: state.stock.slice(4), selected: null, sparking: false }
  }
  if (id === 'spark' && canSpark(state)) return { ...state, sparking: !state.sparking, selected: null }
  const index = state.piles.findIndex((_, i) => id === `pile-${i}`)
  if (index < 0) return state
  if (state.selected === index) return { ...state, selected: null }
  const piles = state.piles.slice()
  const pile = piles[index]
  if (state.selected !== null) {
    if (pile.length) return state
    const source = piles[state.selected]
    piles[index] = [source.at(-1)]
    piles[state.selected] = source.slice(0, -1)
    return { ...state, piles, selected: null }
  }
  if (!pile.length) return state
  if (state.sparking) {
    if (pile.at(-1).rank === 1) return state
    piles[index] = pile.slice(0, -1)
    return { ...state, piles, sparks: state.sparks - 1, sparking: false }
  }
  if (canDiscard(piles, index)) {
    piles[index] = pile.slice(0, -1)
    return { ...state, piles }
  }
  return canShift(piles, index) ? { ...state, selected: index } : state
}

function topEnabled(state, index) {
  const pile = state.piles[index]
  if (state.selected !== null) return !pile.length || state.selected === index
  if (state.sparking) return pile.length && pile.at(-1).rank !== 1
  return canDiscard(state.piles, index) || canShift(state.piles, index)
}

function view(state) {
  const outcome = status(state)
  let message = 'Discard a lower card when a higher card of its suit is showing.'
  if (outcome === 'won') message = 'All four aces shine together. The lanterns are lit.'
  else if (outcome === 'lost') message = 'The last light fades. No deals, sparks or moves remain.'
  else if (state.sparking) message = 'Choose an exposed card to burn with one spark. Aces must stay.'
  else if (state.selected !== null) message = 'Choose an empty lantern, or tap the selected card to cancel.'
  else if (!state.piles.some((_, i) => canDiscard(state.piles, i))) {
    if (state.piles.some((_, i) => canShift(state.piles, i))) message = 'Move a top card to an empty lantern to uncover another card.'
    else message = state.stock.length ? 'Deal the next row of four cards.' : 'Use a spark to uncover another card.'
  }
  const columns = state.piles.map((pile, i) => {
    const id = `pile-${i}`
    const disabled = outcome !== 'playing' || !topEnabled(state, i)
    if (!pile.length) return [{ id, empty: true, label: `Empty lantern ${i + 1}`, disabled }]
    return pile.map((card, depth) => {
      const top = depth === pile.length - 1
      return {
        id: top ? id : `buried-${i}-${depth}`,
        label: `Lantern ${i + 1} · card ${depth + 1} of ${pile.length}`,
        card, disabled: !top || disabled, selected: top && state.selected === i,
      }
    })
  })
  return {
    status: outcome,
    message,
    stats: [
      { label: 'Aces lit', value: `${litCount(state.piles)} / 4` },
      { label: 'Deals left', value: state.stock.length / 4 },
      { label: 'Sparks', value: state.sparks },
    ],
    sections: [{ label: 'The four lanterns', layout: 'columns', rows: columns }],
    actions: [
      { id: 'deal', label: 'Deal four', disabled: !state.stock.length || outcome !== 'playing' },
      { id: 'spark', label: state.sparking ? 'Cancel spark' : 'Use a spark', disabled: !canSpark(state) || outcome !== 'playing' },
    ],
  }
}

export default {
  id: 'lantern-patience',
  title: 'Lantern Patience',
  tagline: 'Bring four aces into the light at the same time.',
  rules: [
    'Expose an ace on top of each of the four lanterns at the same time to win.',
    'Tap a top card to discard it if a higher card of its suit tops another pile. Aces outrank kings.',
    'If a top card cannot be discarded, tap it and an empty lantern to uncover the card underneath.',
    'Deal four adds one card to each pile. Spend a spark to discard any exposed non-ace. You have three sparks.',
  ],
  newGame, view, act,
}
