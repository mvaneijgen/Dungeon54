<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowReactive, shallowRef } from 'vue'
import CardFace from './CardFace.vue'
import GameCredit from '../components/GameCredit.vue'
import { GOAL, canDraw, canMove, canSelect, draw, findHint, hasMoves, isWon, mergeValues, move, newGame, type Card, type Difficulty, type Game, type Source } from './game'

type MergeEffect = { destination: number; depth: number; color: number; values: number[] }

const credit = {
  project: 'Numsol',
  reason: 'I wanted to play Martin Knopf’s number solitaire in a browser. My favorite moment is when one move sets off a chain of merges all the way down a column.',
}

const levels: Difficulty[] = ['easy', 'medium', 'hard']
const suits = ['Ivory', 'Coral', 'Gold']
const marks = ['✳︎', '◆', '●']
const initial = shallowRef(newGame('easy'))
const game = shallowRef(initial.value)
const history = shallowReactive<Game[]>([])
const future = shallowReactive<Game[]>([])
const selected = ref<Source | null>(null)
const suggested = ref<number | 'stock' | null>(null)
const message = ref('')
const dialog = ref<HTMLDialogElement>()
const panel = ref<'rules' | 'deal' | 'win'>('rules')
const level = ref<Difficulty>('easy')
const table = ref<HTMLElement>()
const mergeEffects = shallowRef<MergeEffect[]>([])
const started = ref<number | null>(null)
const seconds = ref(0)
let timer: number | undefined
const clock = computed(() => Math.floor(seconds.value / 60) + ':' + String(seconds.value % 60).padStart(2, '0'))
const won = computed(() => isWon(game.value))
const stuck = computed(() => !won.value && !hasMoves(game.value))
const suitCount = computed(() => levels.indexOf(game.value.difficulty) + 1)
const inPlay = computed(() => [...game.value.columns.flat(), ...game.value.stock, ...game.value.reserves])
const clearedSuits = computed(() => suits.slice(0, suitCount.value).map((_, color) => !inPlay.value.some(card => card?.color === color)))
const firstReserve = computed(() => game.value.columns.length)
const fanCount = computed(() => Math.max(4, ...game.value.columns.map(cards => cards.length - 1)))
const guide = computed(() => {
  if (message.value) return message.value
  if (!selected.value) return 'Merge matching pairs to reach 2048. Tap two cards or drag to move.'
  const piles = game.value.columns.length + game.value.reserves.length
  for (let pile = 0; pile < piles; pile++) {
    if (legal(pile)) return 'Choose a highlighted destination.'
  }
  return 'No destination for this card. Choose another card.'
})

function titleCase(text: string) { return text.charAt(0).toUpperCase() + text.slice(1) }
function cardName(card: Card) { return suits[card.color] + ' ' + card.value }
function tableauCardName(card: Card, column: number, index: number, count: number) {
  const name = cardName(card) + ', column ' + (column + 1)
  if (count === 1) return name
  return name + (canSelect(game.value, { column, index }) ? ', ' + count + ' cards in run' : ', has cards in the way')
}
function pileName(pile: number) { return pile < firstReserve.value ? 'column ' + (pile + 1) : 'reserve ' + (pile - firstReserve.value + 1) }
function pileSelector(pile: number) { return '[data-pile="' + pile + '"]' }
function legal(pile: number) { return selected.value !== null && canMove(game.value, selected.value, pile) }
function chosen(column: number, index: number) { return selected.value?.column === column && selected.value.index <= index }
function clearSelection() { selected.value = null; suggested.value = null; message.value = '' }
function updateTime() { if (started.value !== null && !won.value) seconds.value = Math.floor((Date.now() - started.value) / 1000) }

function showPanel(next: typeof panel.value) {
  if (next === 'deal') level.value = game.value.difficulty
  panel.value = next
  if (dialog.value && !dialog.value.open) dialog.value.showModal()
}

function replaceDeal(replay = false) {
  if (!replay) initial.value = newGame(level.value)
  game.value = initial.value
  history.length = future.length = 0
  started.value = null
  seconds.value = 0
  mergeEffects.value = []
  clearSelection()
  dialog.value?.close()
}

function commit(next: Game, notice: string, effects: MergeEffect[] = []) {
  if (started.value === null) started.value = Date.now()
  updateTime()
  history.push(game.value)
  future.length = 0
  game.value = next
  mergeEffects.value = effects
  clearSelection()
  message.value = notice
  if (won.value && !effects.length) showPanel('win')
}

function finishMerge(effect: MergeEffect) {
  mergeEffects.value = mergeEffects.value.filter(active => active !== effect)
  if (won.value && !mergeEffects.value.length) showPanel('win')
}

function restore(from: Game[], to: Game[], notice: string) {
  const previous = from.pop()
  if (!previous) return
  if (won.value) started.value = Date.now() - seconds.value * 1000
  else updateTime()
  to.push(game.value)
  game.value = previous
  mergeEffects.value = []
  clearSelection()
  message.value = notice
  if (won.value) showPanel('win')
}

function burstFor(card: Card, pile: Card[], destination: number, resultHeight: number): MergeEffect | null {
  const values = mergeValues(card, pile)
  if (!values.length) return null
  const depth = Math.max(0, Math.min(pile.length - values.length, resultHeight - 1))
  return { destination, depth, color: card.color, values }
}

function dealCard(event: MouseEvent) {
  const next = draw(game.value)
  if (!next) return
  const effects = game.value.columns.flatMap((pile, column) => {
    const effect = burstFor(game.value.stock[column]!, pile, column, next.columns[column]!.length)
    return effect ? [effect] : []
  })
  commit(next, 'Dealt one card to each column.', effects)
  if (event.detail === 0 && !won.value && !canDraw(next)) {
    nextTick(() => table.value?.querySelector<HTMLButtonElement>('.column .playing-card:last-of-type')?.focus())
  }
}

function selectCard(source: Source) {
  selected.value = source
  suggested.value = null
  message.value = ''
}

function moveTo(source: Source, destination: number) {
  const next = move(game.value, source, destination)
  if (!next) return false
  const cards = [...game.value.columns, ...game.value.reserves.map(card => card ? [card] : [])]
  const moving = cards[source.column]![source.index]!
  const pile = cards[destination]!
  const effect = burstFor(moving, pile, destination, next.columns[destination]?.length ?? 1)
  if (!effect) {
    commit(next, 'Moved to ' + pileName(destination) + '.')
  } else {
    const value = effect.values.at(-1)!
    const notice = value === GOAL
      ? suits[moving.color] + ' 2048 complete.'
      : (effect.values.length > 1 ? effect.values.length + ' merges made ' : 'Merged into ') + value + '.'
    commit(next, notice, [effect])
  }
  return true
}

function tap(pile: number, index: number | null, event: MouseEvent) {
  if (suppressClick) return
  const source = selected.value
  if (source && moveTo(source, pile)) {
    if (event.detail === 0) nextTick(() => table.value?.querySelector<HTMLButtonElement>(pileSelector(pile) + ' button:last-of-type')?.focus())
    return
  }
  if (source?.column === pile && source.index === index) { clearSelection(); return }
  if (index !== null && canSelect(game.value, { column: pile, index })) { selectCard({ column: pile, index }); return }
  if (source) message.value = 'Choose a highlighted destination or tap the selected card to cancel.'
  else if (index !== null) message.value = 'Each card in a movable run must be half the value of the card beneath it.'
}

function hint() {
  clearSelection()
  const action = findHint(game.value)
  if (action === 'stock') {
    suggested.value = 'stock'
    message.value = 'Deal one card to each column from the stock.'
  } else if (action) {
    selected.value = action.source
    suggested.value = action.destination
    message.value = 'Try ' + pileName(action.source.column) + ' to ' + pileName(action.destination) + '.'
  }
}

type PointerMove = { id: number; source: Source; x: number; y: number; card: Card; count: number }
let pointer: PointerMove | null = null
let suppressClick = false
const drag = shallowRef<{ card: Card; x: number; y: number; count: number; over: number | null } | null>(null)

function pointerDown(event: PointerEvent, source: Source, card: Card, count: number) {
  if (!event.isPrimary || event.button !== 0 || !canSelect(game.value, source)) return
  pointer = { id: event.pointerId, source, x: event.clientX, y: event.clientY, card, count }
}

function pileAt(event: PointerEvent) {
  const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-pile]')
  return hit && table.value?.contains(hit) ? Number(hit.dataset.pile) : null
}

function pointerMove(event: PointerEvent) {
  if (pointer?.id !== event.pointerId) return
  if (!drag.value) {
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 7) return
    selectCard(pointer.source)
    table.value?.setPointerCapture(event.pointerId)
  }
  drag.value = { card: pointer.card, count: pointer.count, x: event.clientX, y: event.clientY, over: pileAt(event) }
}

function pointerEnd(event: PointerEvent) {
  if (pointer?.id !== event.pointerId) return
  if (drag.value) {
    suppressClick = true
    window.setTimeout(() => { suppressClick = false }, 0)
    const pile = pileAt(event)
    if (event.type === 'pointerup' && pile !== null) moveTo(pointer.source, pile)
    if (table.value?.hasPointerCapture(event.pointerId)) table.value.releasePointerCapture(event.pointerId)
  }
  pointer = null
  drag.value = null
}

function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !dialog.value?.open) clearSelection()
}
onMounted(() => {
  timer = window.setInterval(updateTime, 250)
  window.addEventListener('keydown', keydown)
  window.addEventListener('pointermove', pointerMove)
  window.addEventListener('pointerup', pointerEnd)
  window.addEventListener('pointercancel', pointerEnd)
})
onUnmounted(() => {
  window.clearInterval(timer)
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('pointermove', pointerMove)
  window.removeEventListener('pointerup', pointerEnd)
  window.removeEventListener('pointercancel', pointerEnd)
})
</script>

<template>
  <main class="studio">
    <nav class="navline" aria-label="Game navigation">
      <a href="/"><span aria-hidden="true">←</span> The Game Shelf</a>
      <button class="plain" @click="showPanel('rules')"><span class="help-mark" aria-hidden="true">?</span> How to play</button>
    </nav>
    <header class="mast">
      <div class="mast-title"><p>Number solitaire</p><h1>Numsol</h1></div>
      <button class="deal-button" @click="showPanel('deal')"><span aria-hidden="true">＋</span> New deal</button>
    </header>

    <section ref="table" class="table" aria-label="Numsol card table" :style="{ '--fan-count': fanCount }">
      <header class="table-head">
        <div class="difficulty"><i aria-hidden="true"></i>{{ titleCase(game.difficulty) }}</div>
        <div class="counters"><span>Moves <b>{{ game.moves }}</b></span><span>Time <b>{{ clock }}</b></span></div>
      </header>
      <div class="felt">
        <div class="columns" aria-label="Tableau">
          <div v-for="(cards, column) in game.columns" :key="column" class="column" :data-pile="column"
            :class="{ target: legal(column), hinted: suggested === column, hovered: drag?.over === column && legal(column), empty: !cards.length }"
            role="group" :aria-label="'Column ' + (column + 1)" @click.self="tap(column, null, $event)">
            <template v-for="(card, index) in cards" :key="card.id">
              <button v-if="card.faceUp" type="button" class="playing-card" :class="{ selected: chosen(column, index) }"
                :aria-label="tableauCardName(card, column, index, cards.length - index)"
                :aria-pressed="chosen(column, index)"
                @pointerdown="pointerDown($event, {column, index}, card, cards.length - index)" @click="tap(column, index, $event)">
                <CardFace :card="card" />
              </button>
              <div v-else class="card-back covered" aria-label="Face-down card" @click="tap(column, null, $event)"></div>
            </template>
            <button v-if="!cards.length" type="button" class="empty-pile" :aria-label="'Empty ' + pileName(column)"
              @click="tap(column, null, $event)">Empty</button>
          </div>
        </div>

        <div class="lower-table">
          <div class="reserves" role="group" aria-label="Two reserve spaces">
            <div v-for="(card, slot) in game.reserves" :key="slot" class="reserve-wrap" :data-pile="firstReserve + slot"
              :class="{ target: legal(firstReserve + slot), hinted: suggested === firstReserve + slot, hovered: drag?.over === firstReserve + slot && legal(firstReserve + slot) }">
              <button class="reserve" :class="{ filled: card, selected: chosen(firstReserve + slot, 0) }"
                :aria-label="'Reserve ' + (slot + 1) + ', ' + (card ? cardName(card) : 'empty')"
                @pointerdown="card && pointerDown($event, { column: firstReserve + slot, index: 0 }, card, 1)" @click="tap(firstReserve + slot, card ? 0 : null, $event)">
                <CardFace v-if="card" :card="card" /><span v-else class="empty-mark" aria-hidden="true">＋</span>
              </button>
              <span class="slot-label">Reserve</span>
            </div>
          </div>
          <div class="stock-group">
            <button class="stock" :class="{ 'card-back': game.stock.length, hinted: suggested === 'stock' }"
              :aria-label="'Deal one card to each column, ' + game.stock.length + ' cards in stock'"
              :title="game.stock.length && !canDraw(game) ? 'Make room in every column to deal' : game.stock.length / game.columns.length + ' stock draws left'"
              :disabled="!canDraw(game)" @click="dealCard">
              <span class="stock-count">{{ game.stock.length }}</span>
            </button>
            <span class="slot-label">Stock</span>
          </div>
        </div>
      </div>
      <footer class="table-foot">
        <div class="goals"><span>Goal</span><span v-for="(done, color) in clearedSuits" :key="color" class="goal" :class="['ink-' + color, { cleared: done }]" :aria-label="suits[color] + ' 2048' + (done ? ' complete' : '')"><i aria-hidden="true">{{ done ? '✓' : marks[color] }}</i>2048</span></div>
        <div class="actions">
          <button data-history="undo" :disabled="!history.length" aria-keyshortcuts="Control+Z Meta+Z" title="Undo (Ctrl or ⌘ + Z)" @click="restore(history, future, 'Last move undone.')">Undo</button>
          <button data-history="redo" :disabled="!future.length" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y" title="Redo (Ctrl or ⌘ + Shift + Z)" @click="restore(future, history, 'Move restored.')">Redo</button>
          <button :disabled="stuck || won" @click="hint"><span aria-hidden="true">☼</span> Hint</button>
        </div>
      </footer>
    </section>
    <Teleport v-for="effect in mergeEffects" :key="effect.destination" :to="pileSelector(effect.destination)">
      <div :key="game.moves" class="merge-burst" :class="'ink-' + effect.color" aria-hidden="true"
        :style="{ '--merge-depth': effect.depth }">
        <span v-for="(value, index) in effect.values" :key="value" class="merge-pulse"
          :style="{ '--merge-step': index }" @animationend.self="index === effect.values.length - 1 && finishMerge(effect)">
          {{ value }}
        </span>
      </div>
    </Teleport>
    <p v-if="stuck" role="status" class="guide"><strong>No moves left.</strong> Undo a move or start a new deal.</p>
    <p v-else class="guide" role="status">{{ won ? 'Table cleared.' : guide }}</p>
    <footer><GameCredit v-bind="credit" /></footer>
    <div v-if="drag" class="drag-card playing-card" aria-hidden="true" :style="{ left: drag.x + 'px', top: drag.y + 'px' }">
      <CardFace :card="drag.card" /><span v-if="drag.count > 1" class="drag-count">×{{ drag.count }}</span>
    </div>

    <dialog ref="dialog" class="dialog" aria-labelledby="dialog-title" @click="($event.target === dialog) && dialog?.close()">
      <div class="dialog-inner">
        <button class="close" aria-label="Close dialog" @click="dialog?.close()">×</button>
        <template v-if="panel === 'rules'">
          <h2 id="dialog-title">How to play</h2>
          <p>Clear the table by making a <strong>2048</strong> in every suit.</p>
          <ol class="rule-list">
            <li><b>Match to merge.</b> Adjacent cards of the same number and suit merge, including at the start of the deal. A match with the card beneath continues the chain.</li>
            <li><b>Stack one step lower.</b> Put 64 on 128, in any suit. To move a run together, each card must be half the value of the card beneath it. An empty column accepts any card or valid run.</li>
            <li><b>Deal from stock.</b> Deal one card to each column, including empty ones. Easy has three draws, Medium has four, and Hard has five. Make room in every column before drawing.</li>
            <li><b>Use the reserves.</b> Park one card in each space. Matching cards can merge here too.</li>
          </ol>
          <p class="credit">Based on Martin Knopf’s iOS game Numsol.</p>
          <button class="solid" @click="dialog?.close()">Back to game</button>
          <GameCredit v-bind="credit" />
        </template>
        <template v-else-if="panel === 'deal'">
          <img class="deal-art" src="/arcade/numsol.webp" alt="">
          <h2 id="dialog-title">New deal</h2>
          <fieldset class="levels">
            <legend>Difficulty</legend>
            <label v-for="(difficulty, i) in levels" :key="difficulty"><input v-model="level" type="radio" name="difficulty" :value="difficulty"><span>{{ titleCase(difficulty) }}<small>{{ i + 1 }} {{ i === 0 ? 'suit' : 'suits' }}</small></span></label>
          </fieldset>
          <button class="solid" @click="replaceDeal()">Deal cards</button>
          <button v-if="game.moves" class="replay" @click="replaceDeal(true)">Replay this deal</button>
        </template>
        <template v-else>
          <div class="win-mark" aria-hidden="true">✳︎</div>
          <h2 id="dialog-title">Table cleared!</h2>
          <p>All {{ suitCount === 1 ? 'cards merged into one 2048' : suitCount + ' suits reached 2048' }}. You finished in <b>{{ game.moves }} moves</b> and <b>{{ clock }}</b>.</p>
          <button class="solid" @click="showPanel('deal')">New deal</button>
        </template>
      </div>
    </dialog>
  </main>
</template>
