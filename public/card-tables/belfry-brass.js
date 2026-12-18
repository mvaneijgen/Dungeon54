const ropes = [0, 1, 2, 3]
const tuned = [1, 2, 3, 4, 5, 6, 7]
const range = start => `${start + 1}–${start + 4}`

function ring(bells, start) {
  return [...bells.slice(0, start), ...bells.slice(start, start + 4).reverse(), ...bells.slice(start + 4)]
}

function newGame(deck) {
  const distance = 4 + deck[0].rank % 3
  let layer = [tuned]
  const seen = new Set([tuned.join('')])
  // Each layer is one pull farther from a tuned rack. Reversals work in both directions.
  for (let depth = 0; depth < distance; depth++) {
    const next = []
    for (const rack of layer) {
      for (const start of ropes) {
        const order = ring(rack, start)
        const key = order.join('')
        if (seen.has(key)) continue
        seen.add(key)
        next.push(order)
      }
    }
    layer = next
  }
  const choice = deck.slice(1, 9).reduce((n, card) => (n * 13 + card.rank) % layer.length, 0)
  const bells = layer[choice].map(rank => deck.find(card => card.rank === rank))
  return { bells, pulls: distance + 1, rope: null }
}

function status(state) {
  if (state.bells.every((card, i) => card.rank === i + 1)) return 'won'
  return state.pulls ? 'playing' : 'lost'
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  const rope = ropes.find(start => id === 'rope-' + start)
  if (rope !== undefined) return { ...state, rope: rope === state.rope ? null : rope }
  if (id !== 'ring' || state.rope === null) return state
  return { bells: ring(state.bells, state.rope), pulls: state.pulls - 1, rope: null }
}

function view(state) {
  const result = status(state)
  const { rope, bells } = state
  let message = 'Tune the rack from Ace to 7. Choose a rope to preview which four bells will reverse.'
  if (rope !== null) {
    const preview = bells.slice(rope, rope + 4).reverse().map(card => card.rank === 1 ? 'A' : card.rank)
    message = `Pulling this rope will put ${preview.join(' · ')} in positions ${range(rope)}.`
  }
  if (result === 'won') message = 'The bells ring in order. The morning peal is ready!'
  if (result === 'lost') message = 'The last stroke has sounded. Undo a pull to try another tuning.'
  return {
    status: result, message,
    stats: [{ label: 'Pulls left', value: state.pulls }, { label: 'In place', value: bells.filter((card, i) => card.rank === i + 1).length + ' / 7' }],
    sections: [
      { layout: 'row', label: 'Bell rack · tune from A to 7', rows: [bells.map((card, i) => ({
        id: 'bell-' + i, card, emblem: card.rank === 1 ? 'A' : String(card.rank), label: 'Position ' + (i + 1), disabled: true,
        selected: rope !== null && i >= rope && i < rope + 4,
      }))] },
      { layout: 'row', label: 'Ropes · positions they reverse', rows: [ropes.map(start => ({
        id: 'rope-' + start, label: range(start), ariaLabel: `Reverse positions ${start + 1} through ${start + 4}`,
        selected: rope === start, disabled: result !== 'playing',
      }))] },
    ],
    actions: [{ id: 'ring', label: 'Pull rope', disabled: rope === null }],
  }
}

export default {
  id: 'belfry-brass', title: 'Belfry Brass',
  tagline: 'Pull ropes that reverse four bells at a time. Tune the whole tower before the last stroke.',
  rules: [
    'Arrange all seven bells from Ace on the left to 7 on the right. Only the ranks matter.',
    'The four ropes each control a different stretch of four neighboring bells. Select a rope to preview the new order.',
    'Choose Pull rope to reverse those four bells and spend one pull. Selecting a different rope costs nothing.',
    'Every starting rack can be tuned with a pull to spare. Undo a pull or replay the same rack for another try.',
  ],
  newGame, act, view,
}
