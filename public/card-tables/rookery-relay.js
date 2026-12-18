const suits = ['spades', 'hearts', 'diamonds', 'clubs']
const side = 4
const rooftops = Array.from({ length: side * side }, (_, i) => i)
const jack = 11
const row = i => Math.floor(i / side)
const column = i => i % side

function flightDistance(from, to) {
  if (row(from) === row(to)) return Math.abs(column(from) - column(to))
  if (column(from) === column(to)) return Math.abs(row(from) - row(to))
  return 0
}

function newGame(deck) {
  const suitOrder = rank => deck.filter(card => card.rank === rank).map(card => suits.indexOf(card.suit))
  const rows = suitOrder(12)
  const columns = suitOrder(13)
  const jacks = deck.filter(card => card.rank === jack)
  const stops = rows.map((r, i) => r * side + columns[i])
  const board = Array(16).fill(null)
  stops.forEach((square, i) => { board[square] = jacks[i] })

  const numberCards = deck.filter(card => card.rank <= 3)
  const squareOrder = deck.filter(card => card.rank <= 3 || card.rank === jack)
    .map(card => suits.indexOf(card.suit) * side + (card.rank === jack ? 3 : card.rank - 1))

  // Two roofs connect each pair of Jacks at right angles. Plant a numbered
  // card on one of them so a complete delivery route always exists.
  function placeFlight(from, to) {
    const distance = flightDistance(from, to)
    const cardIndex = numberCards.findIndex(card => card.rank === distance)
    board[from] = numberCards.splice(cardIndex, 1)[0]
  }
  for (let i = 1; i < stops.length; i++) {
    const relay = squareOrder.find(square =>
      flightDistance(stops[i - 1], square) && flightDistance(square, stops[i]))
    placeFlight(relay, stops[i])
  }
  const rook = squareOrder.find(square => !board[square] && flightDistance(square, stops[0]))
  placeFlight(rook, stops[0])
  for (const square of rooftops) {
    if (!board[square]) board[square] = numberCards.shift()
  }
  return { board, rook, delivered: 0 }
}

function destinations({ board, rook }) {
  const { rank } = board[rook]
  return rooftops.filter(square => {
    const distance = flightDistance(rook, square)
    return board[square] && distance > 0 && (rank === jack || rank === distance)
  })
}

function act(state, id) {
  if (state.delivered === 4) return state
  const to = destinations(state).find(square => id === `roof-${square}`)
  if (to === undefined) return state
  const board = state.board.slice()
  board[state.rook] = null
  return { board, rook: to, delivered: state.delivered + (board[to].rank === jack ? 1 : 0) }
}

function view(state) {
  const { board, rook, delivered } = state
  const flights = destinations(state)
  const status = delivered === 4 ? 'won' : flights.length ? 'playing' : 'lost'
  const rank = board[rook].rank
  let message = rank === jack
    ? 'Parcel delivered! Fly any distance along this row or column.'
    : `Fly exactly ${rank} ${rank === 1 ? 'roof' : 'roofs'} along this row or column. Deliver to the Jacks.`
  const flightsTaken = board.filter(card => !card).length
  if (status === 'won') message = flightsTaken === 7
    ? 'Four parcels in seven flights. A perfect mail run!'
    : `Four parcels delivered in ${flightsTaken} flights. Every rookery has its post!`
  if (status === 'lost') message = 'No landing in range. Undo a flight to try another route.'

  const slots = rooftops.map(square => {
    const position = `row ${row(square) + 1}, column ${column(square) + 1}`
    const id = `roof-${square}`
    if (square === rook) {
      return { id, label: `♜ ${rank === jack ? '∞' : rank}`, ariaLabel: `Rook at ${position}, ${rank === jack ? 'any distance' : 'flight distance ' + rank}`, selected: true, disabled: true }
    }
    if (!board[square]) return { id, label: '·', ariaLabel: `Closed roof, ${position}`, empty: true, disabled: true }
    const delivery = board[square].rank === jack
    return {
      id, card: board[square], emblem: delivery ? '✉' : undefined,
      label: delivery ? `delivery roof, ${position}` : position,
      disabled: status !== 'playing' || !flights.includes(square),
    }
  })

  return {
    status, message,
    stats: [{ label: 'Parcels', value: `${delivered} / 4` }, { label: 'Flights', value: flightsTaken }],
    sections: [{ layout: 'rookery-board', label: 'Rooftops', rows: [0, 1, 2, 3].map(r => slots.slice(r * side, (r + 1) * side)) }],
    actions: [],
  }
}

export default {
  id: 'rookery-relay',
  title: 'Rookery Relay',
  tagline: 'Carry parcels across the rooftops. Land on all four Jacks before your rook runs out of places to fly.',
  rules: [
    'Deliver one parcel to each of the four Jacks, in any order. The ♜ marks your rook. For a perfect run, finish in seven flights.',
    'Fly in a straight line along a row or column. Your current roof sets the exact flight distance. An Ace flies one space, a 2 flies two, and a 3 flies three.',
    'Land on a Jack to deliver a parcel. From a Jack you can fly any distance in a straight line.',
    'The roof you leave closes. You may fly over any roof, including a closed one. Choose a lit card to land. Undo lets you retrace a flight.',
  ],
  newGame, view, act,
}
