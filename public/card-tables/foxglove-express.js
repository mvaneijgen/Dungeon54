const stations = [
  { name: 'Clover', suit: 'clubs', symbol: '♣' },
  { name: 'Rosebank', suit: 'hearts', symbol: '♥' },
  { name: 'Pinehill', suit: 'spades', symbol: '♠' },
  { name: 'Amber', suit: 'diamonds', symbol: '♦' },
]
const target = 13

function distance(card) {
  if (card.rank <= 4) return 1
  if (card.rank <= 9) return 2
  return 3
}

function arrival(state, direction) {
  const card = state.hand[state.selected]
  const steps = distance(card)
  const index = (state.station + direction * steps + stations.length) % stations.length
  return { index, steps, delivers: stations[index].suit === card.suit }
}

function status(state) {
  if (state.delivered >= target) return 'won'
  return state.departures === 0 ? 'lost' : 'playing'
}

function newGame(deck) {
  return {
    hand: deck.slice(0, 5), stock: deck.slice(5), station: 0, selected: null,
    departures: 16, tickets: 2, delivered: 0, report: '',
  }
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  const index = state.hand.findIndex((_, i) => id === `letter-${i}`)
  if (index !== -1) {
    return { ...state, selected: state.selected === index ? null : index }
  }
  if (state.selected === null || (id !== 'forward' && id !== 'reverse')) return state
  if (id === 'reverse' && state.tickets === 0) return state

  const stop = arrival(state, id === 'forward' ? 1 : -1)
  const hand = state.hand.slice()
  hand[state.selected] = state.stock[0]
  const name = stations[stop.index].name
  return {
    hand, stock: state.stock.slice(1), station: stop.index, selected: null,
    departures: state.departures - 1, tickets: state.tickets - Number(id === 'reverse'),
    delivered: state.delivered + Number(stop.delivers),
    report: stop.delivers ? `Mail delivered at ${name}.` : `Train repositioned at ${name}.`,
  }
}

function departureAction(state, id, direction) {
  const label = id === 'forward' ? 'Depart clockwise' : 'Use reverse ticket'
  const disabled = state.selected === null || (id === 'reverse' && state.tickets === 0) || status(state) !== 'playing'
  if (disabled) return { id, label, disabled }
  const stop = arrival(state, direction)
  const outcome = stop.delivers ? 'deliver' : 'reposition'
  return { id, label: `${label} · ${stations[stop.index].name} · ${outcome}` }
}

function message(state) {
  if (status(state) === 'won') return `All ${target} letters delivered. The woodland mail run is complete!`
  if (status(state) === 'lost') return `Last train in. You delivered ${state.delivered} of ${target} letters.`
  if (state.selected !== null) {
    const card = state.hand[state.selected]
    const steps = distance(card)
    const address = stations.find(station => station.suit === card.suit)
    return `Addressed to ${address.name} ${address.symbol}. Travel ${steps} ${steps === 1 ? 'stop' : 'stops'}. Choose a departure.`
  }
  return `${state.report || 'Train at Clover.'} Pick a letter to preview its route.`
}

function view(state) {
  const result = status(state)
  return {
    status: result, message: message(state),
    stats: [
      { label: 'Delivered', value: `${state.delivered}/${target}` },
      { label: 'Departures left', value: state.departures },
      { label: 'Reverse tickets', value: state.tickets },
    ],
    sections: [
      { label: 'Stations · clockwise loop', layout: 'row', rows: [stations.map((station, i) => ({
        id: `station-${i}`, label: `${station.symbol} ${station.name}${state.station === i ? ' · Train' : ''}`, selected: state.station === i, disabled: true,
      }))] },
      { label: 'Mailbag · pick a letter', layout: 'row', rows: [state.hand.map((card, i) => ({
        id: `letter-${i}`, card, selected: state.selected === i, disabled: result !== 'playing',
      }))] },
    ],
    actions: [departureAction(state, 'forward', 1), departureAction(state, 'reverse', -1)],
  }
}

export default {
  id: 'foxglove-express', title: 'Foxglove Express',
  tagline: 'Route a woodland mail train. Match letters to stations before the last departure.',
  rules: [
    `Deliver ${target} letters in 16 departures. Start at Clover with five letters in your mailbag.`,
    'Pick a letter. A–4 travel one stop, 5–9 travel two, and 10–K travel three. Preview either route before committing.',
    'Travel clockwise around Clover ♣, Rosebank ♥, Pinehill ♠ and Amber ♦. Spend a reverse ticket to travel counterclockwise. You get two tickets.',
    'If the station matches your letter’s suit, score a delivery. Every departure spends the letter and draws a replacement. Use a missed delivery to set up the next one.',
  ],
  newGame, view, act,
}
