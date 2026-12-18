const red = card => card.suit === 'hearts' || card.suit === 'diamonds'
const crates = card => red(card) ? 1 + Number(card.rank >= 6) + Number(card.rank >= 11) : 0
const cargo = cards => cards.reduce((sum, card) => sum + crates(card), 0)
const leaks = cards => cards.filter(card => !red(card)).length

function newGame(deck) {
  const goods = deck.filter(red)
  const hazards = deck.filter(card => !red(card))
  const wrecks = Array.from({ length: 4 }, (_, i) => {
    const holds = goods.slice(i * 4, i * 4 + 4)
    // Keep the first hold safe. The remaining five contain two distinct leak positions.
    const first = 1 + hazards[8 + 2 * i].rank % 5
    const others = [1, 2, 3, 4, 5].filter(n => n !== first)
    const second = others[hazards[9 + 2 * i].rank % others.length]
    const positions = [first, second].sort((a, b) => a - b)
    positions.forEach((at, j) => holds.splice(at, 0, hazards[2 * i + j]))
    return holds
  })
  const recoverable = wrecks.reduce((sum, wreck) => sum + cargo(wreck.slice(0, wreck.findLastIndex(card => !red(card)))), 0)
  return { wrecks, target: Math.ceil(recoverable * .7), banked: 0, wreck: 0, opened: 0, scannedAt: null, phase: 'diving' }
}

function status(state) {
  if (state.banked >= state.target) return 'won'
  if (state.phase !== 'diving' && state.wreck === state.wrecks.length - 1) return 'lost'
  return 'playing'
}

function act(state, id) {
  if (status(state) !== 'playing') return state
  if (state.phase !== 'diving') {
    if (id !== 'next') return state
    return { ...state, wreck: state.wreck + 1, opened: 0, scannedAt: null, phase: 'diving' }
  }
  const holds = state.wrecks[state.wreck]
  if (id === 'scan' && state.opened > 0 && state.scannedAt === null) return { ...state, scannedAt: state.opened }
  if (id === 'surface' && state.opened > 0) {
    return { ...state, phase: 'surfaced', banked: state.banked + cargo(holds.slice(0, state.opened)) }
  }
  if (id !== 'hold-' + state.opened) return state
  const opened = state.opened + 1
  const lifted = holds.slice(0, opened)
  if (leaks(lifted) === 2) return { ...state, opened, phase: 'flooded' }
  if (lifted.filter(red).length === 4) return { ...state, opened, phase: 'surfaced', banked: state.banked + cargo(lifted) }
  return { ...state, opened }
}

function view(state) {
  const holds = state.wrecks[state.wreck]
  const lifted = holds.slice(0, state.opened)
  const haul = cargo(lifted)
  const leaking = leaks(lifted)
  const diving = state.phase === 'diving'
  const next = holds[state.opened]
  const result = status(state)
  let message = 'Open hold 1. The first hold of each wreck always contains cargo.'
  if (state.opened && diving) message = leaking
    ? 'One leak open. Surface with your crates, or risk the next hold.'
    : 'Your net is holding. Open the next hold or surface to bank your cargo.'
  if (diving && state.scannedAt === state.opened) message = red(next)
    ? `Sonar found cargo worth ${crates(next)}. Open the scanned hold to lift it.`
    : `Sonar found a leak. ${leaking ? 'Surface now to save this haul.' : 'Your net can take one leak.'}`
  if (state.phase === 'flooded') message = `The second leak flooded the wreck. You lost this haul of ${haul}.`
  if (state.phase === 'surfaced') message = `Safely aboard with ${haul} ${haul === 1 ? 'crate' : 'crates'} from this wreck.`
  if (result === 'won') message = `Contract filled! The ship returns to port with ${state.banked} crates.`
  if (result === 'lost') message += ` Expedition over with ${state.banked} of ${state.target} crates aboard.`
  const slots = holds.map((card, i) => {
    const visible = i < state.opened || state.scannedAt === i || !diving
    const current = i === state.opened && diving
    const hold = 'Hold ' + (i + 1)
    return {
      id: 'hold-' + i, card: visible ? card : undefined, faceDown: !visible,
      emblem: red(card) ? String(crates(card)) : '≈',
      label: visible ? hold + (red(card) ? `, cargo worth ${crates(card)}` : ', leak') : String(i + 1),
      ariaLabel: current ? 'Open ' + hold.toLowerCase() : hold + ', sealed',
      selected: current, disabled: !current,
    }
  })
  return {
    status: result, message,
    stats: [{ label: 'Wreck', value: state.wreck + 1 + ' / 4' }, { label: 'Aboard', value: state.banked + ' / ' + state.target }, { label: 'In net', value: diving ? haul : 0 }],
    sections: [{ layout: 'row', label: `Holds · four cargo · two leaks · ${leaking} leaks opened`, rows: [slots] }],
    actions: diving ? [
      { id: 'surface', label: `Surface with ${haul}`, disabled: !state.opened },
      { id: 'scan', label: state.scannedAt === null ? 'Scan next hold' : 'Sonar spent', disabled: !state.opened || state.scannedAt !== null },
    ] : [{ id: 'next', label: 'Dive next wreck' }],
  }
}

export default {
  id: 'wrecklight-salvage', title: 'Wrecklight Salvage',
  tagline: 'Haul cargo from four sunken wrecks. Scan the next hold or surface before a second leak claims your catch.',
  rules: [
    'Bring the requested number of crates aboard in up to four dives. Each wreck has six holds, opened from left to right. The first hold is always cargo.',
    'Four red cards carry cargo. Ace through 5 are worth one crate, 6 through 10 are worth two, and face cards are worth three. The large center number shows the value.',
    'Two black cards are leaks. The first is a warning. A second leak ends the dive and loses everything still in your net. Cargo already aboard your ship stays safe.',
    'After the safe first hold, you may scan one upcoming hold per wreck. Surface to bank your net or keep diving. Recovering all four cargo cards banks the haul automatically.',
  ],
  newGame, act, view,
}
