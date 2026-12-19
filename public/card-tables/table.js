import { tables } from './games.js'

const byId = id => document.getElementById(id)
const suits = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' }
const ranks = ['','A','2','3','4','5','6','7','8','9','10','J','Q','K']
const rankNames = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' }
const id = document.body.dataset.game || new URLSearchParams(location.search).get('game')
const current = tables.find(({ game }) => game.id === id)

function element(tag, className, content) {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (content !== undefined) el.textContent = content
  return el
}

function shuffle() {
  const deck = Object.keys(suits).flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ rank: i + 1, suit })))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function drawSlot(slot) {
  const button = element('button', 'slot')
  button.type = 'button'
  button.dataset.move = slot.id
  button.disabled = Boolean(slot.disabled)
  button.classList.toggle('selected', Boolean(slot.selected))
  if (slot.selected !== undefined) button.setAttribute('aria-pressed', String(slot.selected))
  if (!slot.card || slot.faceDown) {
    button.classList.add(slot.faceDown ? 'card-back' : slot.empty ? 'empty' : 'marker')
    button.textContent = slot.label || (slot.faceDown ? 'Face down' : 'Empty')
    if (slot.ariaLabel) {
      button.setAttribute('aria-label', slot.ariaLabel)
      button.title = slot.ariaLabel
    }
    return button
  }
  const { rank, suit } = slot.card
  const symbol = suits[suit]
  const name = (rankNames[rank] || rank) + ' of ' + suit
  button.setAttribute('aria-label', slot.label ? name + ', ' + slot.label : name)
  button.title = button.getAttribute('aria-label')
  button.classList.add('playing-card', suit)
  button.dataset.rank = rank
  const corner = element('span', 'corner')
  corner.append(element('b', '', ranks[rank]), element('i', '', symbol))
  const otherCorner = corner.cloneNode(true)
  otherCorner.classList.add('opposite')
  const face = element('span', 'card-face')
  face.setAttribute('aria-hidden', 'true')
  const crest = element('span', 'crest', slot.emblem || symbol)
  face.append(corner, crest, otherCorner)
  button.append(face)
  return button
}

function drawSection(section) {
  const area = element('section', 'zone ' + section.layout)
  area.append(element('h2', 'zone-label', section.label))
  const layout = element('div', 'layout')
  if (section.layout === 'grid') {
    layout.append(...section.rows.flat().map(drawSlot))
  } else {
    for (const row of section.rows) {
      const line = element('div', 'line')
      line.append(...row.map(drawSlot))
      layout.append(line)
    }
  }
  area.append(layout)
  return area
}

function play({ game, genre, reason }) {
  document.body.dataset.game = game.id
  document.title = game.title + ' · The Game Shelf'
  byId('cover').src = '/card-tables/art/' + game.id + '.webp'
  byId('genre').textContent = 'Solo · ' + genre
  byId('title').textContent = game.title
  byId('tagline').textContent = game.tagline
  const credit = document.querySelector('.game-footer maker-credit')
  credit.setAttribute('project', game.title)
  credit.setAttribute('reason', reason)
  byId('rules-dialog').append(credit.cloneNode(true))
  byId('rules').append(...game.rules.map(rule => element('li', '', rule)))
  byId('show-rules').onclick = () => byId('rules-dialog').showModal()
  byId('show-deal').onclick = () => byId('deal-dialog').showModal()

  let deck = shuffle()
  let state = game.newGame(deck)
  const history = []
  const future = []

  function render() {
    const focusMove = document.activeElement?.dataset.move
    const view = game.view(state)
    byId('stats').replaceChildren(...view.stats.map(({ label, value }) => {
      const stat = element('div')
      stat.append(element('dt', '', label), element('dd', '', value))
      return stat
    }))
    byId('table').dataset.status = view.status
    byId('message').textContent = view.message
    byId('undo').disabled = !history.length
    byId('redo').disabled = !future.length
    byId('board').replaceChildren(...view.sections.map(drawSection))
    const controls = view.actions.map(({ id, label, disabled }) => {
      const button = element('button', '', label)
      button.type = 'button'
      button.dataset.move = id
      button.disabled = Boolean(disabled)
      return button
    })
    if (view.status !== 'playing') {
      const button = element('button', 'primary', 'Play another deal')
      button.type = 'button'
      button.onclick = () => reset(true)
      controls.splice(0, controls.length, button)
    }
    byId('actions').replaceChildren(...controls)
    if (focusMove) {
      const buttons = byId('table').querySelectorAll('button[data-move]:enabled')
      const next = [...buttons].find(button => button.dataset.move === focusMove) || buttons[0] || byId('message')
      next.focus({ preventScroll: true })
    }
  }

  function reset(fresh) {
    if (fresh) deck = shuffle()
    history.length = 0
    future.length = 0
    state = game.newGame(deck)
    if (byId('deal-dialog').open) byId('deal-dialog').close()
    render()
  }

  byId('table').addEventListener('click', event => {
    const button = event.target.closest('button[data-move]')
    if (!button || button.disabled) return
    const next = game.act(state, button.dataset.move)
    if (next === state) return
    future.length = 0
    history.push(state)
    state = next
    render()
  })
  function restore(from, to) {
    if (!from.length) return
    to.push(state)
    state = from.pop()
    render()
  }
  byId('undo').onclick = () => restore(history, future)
  byId('redo').onclick = () => restore(future, history)
  byId('shuffle').onclick = () => reset(true)
  byId('replay').onclick = () => reset(false)
  render()
  byId('table').hidden = false
}

if (current) play(current)
else location.replace('/#card-tables')
