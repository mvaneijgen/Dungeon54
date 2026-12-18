<script setup lang="ts">
import { computed, nextTick, ref, shallowReactive, shallowRef } from 'vue'
import CardArt from './CardArt.vue'
import GameCredit from '../components/GameCredit.vue'
import { suitInfo } from '../game'
import { SUITS, canMove, canSelect, dealRow, hasMoves, isWon, move, newGame } from './game'
import type { Card, Destination, Game, Source } from './game'
import { useCardDrag } from './useCardDrag'

const credit = {
  project: 'Flipflop Solitaire',
  reason: 'I like being able to build a stack in either direction. I wanted to make a browser table where I could try a ridiculous run, see where it led and undo it if I got stuck.',
}

const state = shallowRef(newGame())
const history = shallowReactive<Game[]>([])
const future = shallowReactive<Game[]>([])
const selected = ref<Source | null>(null)
const notice = ref('')
const rules = ref<HTMLDialogElement>()
const newDealDialog = ref<HTMLDialogElement>()
const table = ref<HTMLElement>()
const stock = ref<HTMLButtonElement>()
const ranks = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King']
const won = computed(() => isWon(state.value))
const stuck = computed(() => !won.value && !hasMoves(state.value))
const homeCount = computed(() => state.value.foundations.reduce((count, pile) => count + pile.length, 0))

function name(card: Card) {
  return ranks[card.value - 1] + ' of ' + card.suit
}

function cardsAt(source: Source): Card[] {
  if (source.kind === 'column') return state.value.columns[source.column].slice(source.index)
  const card = state.value.reserves[source.index]
  return card ? [card] : []
}

function sameSource(a: Source | null, b: Source) {
  return a?.kind === b.kind && a.index === b.index &&
    (a.kind !== 'column' || (b.kind === 'column' && a.column === b.column))
}

function validTarget(kind: Destination['kind'], index: number) {
  return selected.value !== null && canMove(state.value, selected.value, { kind, index })
}

function pickedInColumn(column: number, index: number) {
  const source = selected.value
  return source?.kind === 'column' && source.column === column && index >= source.index
}

function clearSelection() {
  selected.value = null
  notice.value = ''
}

const status = computed(() => {
  if (won.value) return 'All four suits are home. You win!'
  if (stuck.value) return 'No moves left. Undo a move or start a new deal.'
  if (notice.value) return notice.value
  if (!selected.value) return 'Pick a card, then choose where to place it.'
  const cards = cardsAt(selected.value)
  const targets = state.value.columns.some((_, i) => validTarget('column', i)) ||
    state.value.foundations.some((_, i) => validTarget('foundation', i))
  if (!targets) return name(cards[0]) + ' has no open move. Pick another card.'
  return (cards.length === 1 ? name(cards[0]) : cards.length + '-card run') + ' selected. Choose a lit pile.'
})

function pick(source: Source) {
  if (sameSource(selected.value, source)) return clearSelection()
  if (canSelect(state.value, source)) {
    selected.value = source
    notice.value = ''
  } else {
    selected.value = null
    notice.value = 'Only connected cards of one suit can move together.'
  }
}

function cardElement(id: string) {
  return table.value?.querySelector<HTMLElement>('[data-card-id="' + CSS.escape(id) + '"]')
}

function commit(next: Game) {
  future.length = 0
  history.push(state.value)
  state.value = next
  clearSelection()
}

function animateFrom(id: string, from?: DOMRect, delay = 0) {
  if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const element = cardElement(id)
  if (!element) return
  const to = element.getBoundingClientRect()
  element.animate([
    { transform: 'translate(' + (from.left - to.left) + 'px, ' + (from.top - to.top) + 'px) scale(' + from.width / to.width + ')' },
    { transform: 'none' },
  ], { duration: 210, delay, easing: 'ease-out', fill: 'backwards' })
}

function place(source: Source, destination: Destination, dragged = false) {
  const next = move(state.value, source, destination)
  if (!next) return false
  const cards = cardsAt(source)
  const origins = dragged ? [] : cards.map(card => cardElement(card.id)?.getBoundingClientRect())
  const keyboard = document.activeElement?.matches(':focus-visible')
  commit(next)
  notice.value = destination.kind === 'foundation' ? name(cards[0]) + ' placed on its foundation.' :
    (cards.length > 1 ? cards.length + ' cards moved' : name(cards[0]) + ' moved') + ' to column ' + (destination.index + 1) + '.'
  nextTick(() => {
    cards.forEach((card, i) => animateFrom(card.id, origins[i]))
    if (keyboard) cardElement(cards[0].id)?.focus({ preventScroll: true })
  })
  return true
}

function tapColumn(column: number, index?: number) {
  if (selected.value && place(selected.value, { kind: 'column', index: column })) return
  if (index !== undefined) return pick({ kind: 'column', column, index })
  notice.value = selected.value ? 'This column cannot take that card.' : 'Select a face-up card first.'
}

function tapFoundation(index: number) {
  if (selected.value && place(selected.value, { kind: 'foundation', index })) return
  const pile = state.value.foundations[index]
  notice.value = pile.length === 13 ? 'This foundation is complete.' :
    'This foundation needs the ' + ranks[pile.length] + ' of ' + SUITS[index] + '.'
}

function draw() {
  const next = dealRow(state.value)
  if (!next) return
  const from = stock.value?.getBoundingClientRect()
  commit(next)
  notice.value = 'Dealt one card to each column.'
  nextTick(() => next.columns.forEach((pile, i) => animateFrom(pile[pile.length - 1].id, from, i * 25)))
}

function restore(from: Game[], to: Game[], message: string) {
  const last = from.pop()
  if (!last) return
  to.push(state.value)
  state.value = last
  clearSelection()
  notice.value = message
}

function startDeal(replay = false) {
  state.value = replay ? (history[0] ?? state.value) : newGame()
  history.length = 0
  future.length = 0
  clearSelection()
  newDealDialog.value?.close()
  notice.value = replay ? 'Same cards, fresh start.' : 'New cards dealt.'
}

const { drag, pointerDown, guardClick } = useCardDrag({
  canPick: source => canSelect(state.value, source),
  start: source => { selected.value = source; notice.value = '' },
  drop: (source, destination) => {
    if (!place(source, destination, true)) notice.value = 'Choose a lit pile for this card.'
  },
  cancel: clearSelection,
})
const draggedCards = computed(() => drag.value ? cardsAt(drag.value.source) : [])
</script>

<template>
  <div class="ff-shell" @keydown.esc="clearSelection">
    <header class="ff-nav">
      <a href="/" class="shelf-link"><img src="/favicon.svg" alt="" width="24" height="28"> The Game Shelf</a>
      <nav aria-label="Game controls">
        <button class="text-button" @click="rules?.showModal()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4.5c3-.7 6-.2 9 2 3-2.2 6-2.7 9-2v14c-3-.7-6-.2-9 2-3-2.2-6-2.7-9-2zM12 6.5v14"/></svg> Rules
        </button>
        <button class="text-button" @click="newDealDialog?.showModal()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3c5 0 7 10 12 10h3m-3-3 3 3-3 3M3 17h3c1.7 0 3-1.2 4.3-3m3.5-4.5C15 8 16.4 7 18 7h3m-3-3 3 3-3 3"/></svg> New deal
        </button>
      </nav>
    </header>

    <main class="ff-game">
      <header class="ff-mast">
        <div class="ff-scenery" aria-hidden="true"></div>
        <div class="ff-title">
          <h1>Flipflop <em>Solitaire</em></h1>
          <p>Build up or down. Bring all four suits home.</p>
        </div>
      </header>

      <div class="board ff-table" ref="table" @click.capture="guardClick">
        <section class="field" aria-labelledby="tableau-title">
          <div class="field-heading"><h2 id="tableau-title">Tableau</h2><span class="field-rule" aria-hidden="true"></span>
            <span class="move-count">{{ state.moves }} {{ state.moves === 1 ? 'move' : 'moves' }}</span>
          </div>
          <div class="columns">
            <div v-for="(pile, c) in state.columns" :key="c" class="column" :class="{ 'can-drop': validTarget('column', c) }"
              role="group" :aria-label="'Column ' + (c + 1)" data-drop-kind="column" :data-drop-index="c" @click="tapColumn(c)">
              <button v-if="!pile.length" class="blank-pile" :aria-label="'Empty column ' + (c + 1)" @click.stop="tapColumn(c)">◇</button>
              <div v-for="(card, i) in pile" :key="card.id" class="pile-layer" :class="card.faceUp ? 'up' : 'down'">
                <button v-if="card.faceUp" class="tableau-card"
                  :class="{ chosen: pickedInColumn(c, i), draggable: canSelect(state, { kind: 'column', column: c, index: i }) }"
                  :data-card-id="card.id" :aria-label="name(card) + ', column ' + (c + 1)" :aria-pressed="pickedInColumn(c, i)"
                  @pointerdown="pointerDown($event, { kind: 'column', column: c, index: i })" @click.stop="tapColumn(c, i)">
                  <CardArt :card="card" />
                </button>
                <div v-else class="tableau-card hidden-card" aria-hidden="true"><CardArt /></div>
              </div>
            </div>
          </div>
        </section>

        <div class="supply">
          <section class="stock-area" aria-labelledby="stock-title">
            <h2 class="pile-label" id="stock-title">Stock</h2>
            <button ref="stock" class="mini slot stock-slot" :class="{ stocked: state.stock.length }" :disabled="!state.stock.length"
              :aria-label="'Deal a row, ' + state.stock.length + ' cards in stock'" @click="draw">
              <CardArt v-if="state.stock.length" />
              <span v-else class="empty-symbol" aria-hidden="true">∅</span>
              <span class="stock-count" aria-hidden="true">{{ state.stock.length }}</span>
            </button>
          </section>
          <section class="reserve-area" aria-labelledby="reserve-title">
            <h2 class="pile-label" id="reserve-title">Reserve</h2>
            <div class="mini-row">
              <button v-for="(card, i) in state.reserves" :key="i" class="mini slot"
                :class="{ chosen: sameSource(selected, { kind: 'reserve', index: i }), draggable: card }"
                :disabled="!card" :data-card-id="card?.id"
                :aria-label="card ? 'Reserve, ' + name(card) : 'Empty reserve'"
                :aria-pressed="sameSource(selected, { kind: 'reserve', index: i })"
                @pointerdown="pointerDown($event, { kind: 'reserve', index: i })" @click="pick({ kind: 'reserve', index: i })">
                <CardArt v-if="card" :card="card" /><span v-else aria-hidden="true" class="empty-diamond">◇</span>
              </button>
            </div>
          </section>
          <section class="foundation-area" aria-labelledby="foundation-title">
            <h2 class="pile-label" id="foundation-title">Foundations <span>A – K</span></h2>
            <div class="mini-row">
              <button v-for="(suit, i) in SUITS" :key="suit" class="mini slot home-slot"
                :class="[suit, { available: validTarget('foundation', i) }]" data-drop-kind="foundation" :data-drop-index="i"
                :data-card-id="state.foundations[i].at(-1)?.id"
                :aria-label="suit + ' foundation, ' + (state.foundations[i].at(-1)?.rank ?? 'empty')" @click="tapFoundation(i)">
                <CardArt v-if="state.foundations[i].length" :card="state.foundations[i].at(-1)" />
                <template v-else><span class="ace-mark" aria-hidden="true">A</span><span class="home-suit" aria-hidden="true">{{ suitInfo[suit].symbol }}</span></template>
              </button>
            </div>
          </section>
        </div>

        <footer class="ff-footer">
          <div class="history-controls">
            <button class="button button-secondary undo" data-history="undo" :disabled="!history.length" aria-keyshortcuts="Control+Z Meta+Z" title="Undo (Ctrl or ⌘ + Z)" @click="restore(history, future, 'Last move undone.')">Undo</button>
            <button class="button button-secondary undo" data-history="redo" :disabled="!future.length" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y" title="Redo (Ctrl or ⌘ + Shift + Z)" @click="restore(future, history, 'Move restored.')">Redo</button>
          </div>
          <p class="table-message" role="status" :class="{ outcome: won || stuck }">{{ status }}</p>
          <div class="home-progress" :aria-label="homeCount + ' of 52 cards home'"><strong>{{ homeCount }} <span>/ 52</span></strong><span>Cards home</span></div>
        </footer>
      </div>
    </main>
    <footer><GameCredit v-bind="credit" /></footer>

    <dialog ref="rules" class="ff-dialog" aria-labelledby="rules-title" @keydown.esc.stop>
      <div class="dialog-top"><h2 id="rules-title">How to play</h2><button class="close-button" aria-label="Close rules" @click="rules?.close()">×</button></div>
      <p>Bring all 52 cards to the four foundations, from ace through king in each suit.</p>
      <ol>
        <li><strong>Build either way.</strong> Place a card on a rank one higher or lower, in any suit. A 7 fits on a 6 or an 8. Aces and kings do not connect.</li>
        <li><strong>Move a run.</strong> Connected cards of one suit can travel together, even when they change direction. An empty column accepts any card or run.</li>
        <li><strong>Open the table.</strong> Uncover a face-down card to flip it. Play either reserve card whenever it fits. Tap the stock to deal one new card to each column.</li>
      </ol>
      <p>Tap a card and then a lit pile, or drag it there. Undo takes back one move, including a stock deal.</p>
      <button class="button button-primary" @click="rules?.close()">Back to game</button>
      <GameCredit v-bind="credit" />
    </dialog>
    <dialog ref="newDealDialog" class="ff-dialog" aria-labelledby="new-deal-title">
      <div class="dialog-top"><h2 id="new-deal-title">Start a new deal?</h2><button class="close-button" aria-label="Cancel" @click="newDealDialog?.close()">×</button></div>
      <p>Shuffle a fresh deck or replay this deal from the beginning.</p>
      <div class="dialog-actions"><button class="button button-primary" @click="startDeal()">Shuffle &amp; deal</button>
        <button class="button button-secondary" @click="startDeal(true)">Replay deal</button></div>
    </dialog>
    <div v-if="drag" class="drag-ghost" aria-hidden="true" :style="{ left: drag.x + 'px', top: drag.y + 'px', width: drag.width + 'px' }">
      <div v-for="card in draggedCards" :key="card.id" class="ghost-card" :style="{ height: drag.height + 'px' }"><CardArt :card="card" /></div>
    </div>
  </div>
</template>
