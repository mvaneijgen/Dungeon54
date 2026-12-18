const tricks = 6
const names = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' }
const cardName = card => (names[card.rank] || card.rank) + ' of ' + card.suit
const rising = turn => turn % 2 === 0

function takesTrick(card, lead, turn) {
  if (card.suit === lead.suit) return true
  return rising(turn) ? card.rank > lead.rank : card.rank < lead.rank
}

function newGame(deck) {
  const hand = deck.slice(0, tricks)
  const ghost = deck.slice(tricks, tricks * 2)
  // The dealt order supplies one solution before the player sees a sorted hand.
  const forecast = hand.filter((card, turn) => takesTrick(card, ghost[turn], turn)).length
  hand.sort((a, b) => a.rank - b.rank || a.suit.localeCompare(b.suit))
  return { hand, ghost, forecast, turn: 0, won: 0, selected: null, last: null }
}

function status(state) {
  if (state.won > state.forecast || state.won + state.hand.length < state.forecast) return 'lost'
  return state.turn === tricks ? 'won' : 'playing'
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  const index = state.hand.findIndex((_, i) => id === 'hand-' + i)
  if (index >= 0) return { ...state, selected: state.selected === index ? null : index }
  if (id !== 'play' || state.selected === null) return state

  const card = state.hand[state.selected]
  const won = takesTrick(card, state.ghost[state.turn], state.turn)
  return {
    ...state, hand: state.hand.filter((_, i) => i !== state.selected),
    won: state.won + Number(won), turn: state.turn + 1, selected: null, last: card,
  }
}

function message(state, result) {
  if (result === 'won') return `Safe ashore. You won exactly ${state.forecast} of six tricks.`
  if (result === 'lost') {
    if (state.won > state.forecast) return `You won ${state.won} tricks and overshot the forecast of ${state.forecast}.`
    return `The forecast is out of reach. You can win at most ${state.won + state.hand.length} of the ${state.forecast} tricks you need.`
  }
  const lead = state.ghost[state.turn]
  if (state.selected !== null) {
    const card = state.hand[state.selected]
    if (card.suit === lead.suit) return `Your ${cardName(card)} matches the ghost’s suit and wins this trick.`
    if (card.rank === lead.rank) return 'These ranks tie. The ghost wins this trick.'
    const winner = takesTrick(card, lead, state.turn) ? 'You win' : 'The ghost wins'
    return `${winner} this trick on the ${rising(state.turn) ? 'rising' : 'falling'} tide.`
  }
  const previous = state.turn > 0
    ? (takesTrick(state.last, state.ghost[state.turn - 1], state.turn - 1) ? 'You won the last trick. ' : 'The ghost won the last trick. ')
    : `Win exactly ${state.forecast} of six tricks. `
  return previous + `The ghost leads with the ${cardName(lead)}. Pick a card.`
}

function view(state) {
  const result = status(state)
  const finished = result !== 'playing'
  const ghost = finished ? [state.ghost[state.turn - 1]] : state.ghost.slice(state.turn)
  const hand = finished ? [state.last] : state.hand
  const tide = rising(state.turn) ? 'Rising tide · high rank wins' : 'Falling tide · low rank wins'
  return {
    status: result, message: message(state, result),
    stats: [
      { label: 'Forecast', value: state.forecast }, { label: 'Won', value: state.won },
      { label: 'Played', value: state.turn + ' / ' + tricks },
    ],
    sections: [
      { label: finished ? 'Ghost’s final lead' : 'Ghost leads from the left · ' + tide,
        layout: 'row', rows: [ghost.map((card, i) => ({
          id: 'ghost-' + i, card, disabled: true, selected: !finished && i === 0,
          label: i === 0 ? 'Ghost’s lead' : 'Upcoming lead',
        }))] },
      { label: finished ? 'Your final card' : 'Your hand · matching suit always wins',
        layout: 'row', rows: [hand.map((card, i) => ({
          id: 'hand-' + i, card, selected: i === state.selected, disabled: finished, label: 'Your hand',
        }))] },
    ],
    actions: [{ id: 'play', label: 'Play card', disabled: state.selected === null }],
  }
}

export default {
  id: 'moonwake', title: 'Moonwake',
  tagline: 'Read the tides and duel a ghost ferryman. Win exactly as many tricks as the moon foretells.',
  rules: [
    'Meet the forecast by winning exactly the number of tricks shown. There are six tricks in a deal. Sometimes you need the ghost to win.',
    'The ghost plays the top row from left to right. Pick any card in your hand to preview the outcome, then choose Play card.',
    'A card of the same suit as the ghost’s lead always wins. With different suits, the higher rank wins on a rising tide and the lower rank wins on a falling tide.',
    'The tide starts rising and changes after every trick. Aces rank below twos. The ghost wins ties.',
  ],
  newGame, act, view,
}
