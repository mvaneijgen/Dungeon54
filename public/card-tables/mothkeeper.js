const species = ['Luna', 'Atlas', 'Tiger', 'Comet', 'Hawk', 'Silk']
const nightfall = 7
const name = card => species[card.rank - 1]

function newGame(deck) {
  const counts = Array(species.length).fill(0)
  const perches = deck.filter(card => {
    if (card.rank > species.length || counts[card.rank - 1] === 2) return false
    counts[card.rank - 1]++
    return true
  })
  return { perches, filed: [], open: [], misses: 0 }
}

function status(state) {
  if (state.filed.length === species.length) return 'won'
  return state.misses === nightfall ? 'lost' : 'playing'
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  if (state.open.length === 2) {
    if (id !== 'release') return state
    const [a, b] = state.open
    const perches = state.perches.slice()
    ;[perches[a], perches[b]] = [perches[b], perches[a]]
    return { ...state, perches, open: [] }
  }
  const i = state.perches.findIndex((_, i) => 'perch-' + i === id)
  if (i < 0 || state.filed.includes(state.perches[i].rank) || state.open.includes(i)) return state
  if (!state.open.length) return { ...state, open: [i] }
  const rank = state.perches[i].rank
  if (state.perches[state.open[0]].rank === rank) return { ...state, filed: [...state.filed, rank], open: [] }
  return { ...state, open: [...state.open, i], misses: state.misses + 1 }
}

function view(state) {
  const { open, perches, filed } = state
  const result = status(state)
  let message = 'Turn over two perches to find a pair of the same moth.'
  if (open.length === 1) message = `A ${name(perches[open[0]])} moth. Choose a second perch to find its match.`
  if (open.length === 2) message = `The ${name(perches[open[0]])} and ${name(perches[open[1]])} will swap perches ${open[0] + 1} and ${open[1] + 1}. Remember where they land.`
  if (result === 'won') message = 'All six pairs are in the field journal. The lantern can rest.'
  if (result === 'lost') message = `Dawn has arrived. You recorded ${filed.length} of six species.`
  const slots = perches.map((card, i) => {
    const matched = filed.includes(card.rank)
    const visible = matched || open.includes(i)
    const perch = 'Perch ' + (i + 1)
    return {
      id: 'perch-' + i, card: visible ? card : undefined, faceDown: !visible,
      label: visible ? `${name(card)} moth, ${perch}${matched ? ', recorded' : ''}` : String(i + 1),
      ariaLabel: perch + ', face down', selected: open.includes(i),
      disabled: visible || open.length === 2 || result !== 'playing',
    }
  })
  return {
    status: result, message,
    stats: [{ label: 'Species', value: filed.length + ' / 6' }, { label: 'Misses', value: state.misses + ' / ' + nightfall }],
    sections: [{ layout: 'row', label: 'Field journal · six pairs', rows: [slots.slice(0, 4), slots.slice(4, 8), slots.slice(8)] }],
    actions: open.length === 2 ? [{ id: 'release', label: 'Swap and hide' }] : [],
  }
}

export default {
  id: 'mothkeeper', title: 'Mothkeeper',
  tagline: 'Find six pairs by lantern light. Moths that don’t match trade perches before hiding again.',
  rules: [
    'Each species appears twice among twelve numbered perches. Find all six pairs before your seventh miss.',
    'Turn over any two hidden cards. Equal ranks show the same species and stay face up in your journal. Suits do not affect a match.',
    'Two different moths count as a miss. Look at both, then choose Swap and hide. Only those two moths trade places.',
  ],
  newGame, act, view,
}
