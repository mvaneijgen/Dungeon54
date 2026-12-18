<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import CardMark from './components/CardMark.vue'
import KingdomView from './components/KingdomView.vue'
import HowToPlay from './components/HowToPlay.vue'
import GameCredit from './components/GameCredit.vue'
import { getCard, production, resources } from './cards.ts'
import { applyCard, canAfford, canPlay, canDiscard, chooseAction, newGame, takeAction } from './game.ts'
import { getTavern, taverns } from './taverns.ts'

const game = shallowRef(newGame())
const darkMode = ref(true)
try {
  darkMode.value = localStorage.getItem('spire-theme') !== 'light'
} catch { /* The theme toggle still works when browser storage is unavailable. */ }
watch(darkMode, dark => {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#111715' : '#f4f0e6')
  try { localStorage.setItem('spire-theme', dark ? 'dark' : 'light') } catch { /* Keep the preference for this session. */ }
}, { immediate: true })
const selected = ref<number | null>(null)
const tavern = computed(() => getTavern(game.value.tavernId))
const pendingTavernId = ref(game.value.tavernId)
const pendingTavern = computed(() => getTavern(pendingTavernId.value))
const tavernGroups = [{ game: 7, name: 'Might and Magic VII' }, { game: 8, name: 'Might and Magic VIII' }, { game: 6, name: 'ArcoMage HD extras (not original MMVI taverns)' }]
const rules = ref<HTMLDialogElement>()
const tutorialOpen = ref(false)
const writtenRulesOpen = ref(false)
const helpOpen = computed(() => tutorialOpen.value || writtenRulesOpen.value)
const guideButton = ref<HTMLButtonElement>()
const restartDialog = ref<HTMLDialogElement>()
const resultHeading = ref<HTMLHeadingElement>()
const resourceLabels = { bricks: 'Bricks', gems: 'Gems', recruits: 'Recruits' }
const resourceSymbols = { bricks: '▰', gems: '◇', recruits: '⚔' }
const selectedCard = computed(() => selected.value === null ? null : getCard(game.value.player.hand[selected.value]!))
const yourTurn = computed(() => game.value.turn === 'player' && !game.value.winner)
const playable = computed(() => selectedCard.value && canPlay(game.value, 'player', selectedCard.value))
const discardable = computed(() => selectedCard.value && canDiscard(game.value, 'player', selectedCard.value))
const selectionHint = computed(() => {
  const card = selectedCard.value
  if (!card) return game.value.phase === 'discard' ? 'Discard one card, then play again. No extra production.' : 'Then play or discard it.'
  if (game.value.phase === 'discard') return discardable.value ? 'Discard this card to continue your turn.' : 'Lodestone cannot be discarded. Choose another card.'
  if (!playable.value) return 'Need ' + (card.cost - game.value.player[card.resource]) + ' more ' + card.resource + (discardable.value ? '. You can discard it.' : '. This card cannot be discarded.')
  const player = { ...game.value.player }
  const rival = { ...game.value.opponent }
  applyCard(player, rival, card)
  const changes = []
  for (const stat of ['tower', 'wall'] as const) {
    if (player[stat] !== game.value.player[stat]) changes.push(`Your ${stat} ${game.value.player[stat]} → ${player[stat]}`)
    if (rival[stat] !== game.value.opponent[stat]) changes.push(`Rival ${stat} ${game.value.opponent[stat]} → ${rival[stat]}`)
  }
  return ['Costs ' + card.cost + ' ' + card.resource, ...(changes.length ? changes : [card.description])].join(' · ')
})
const status = computed(() => {
  if (game.value.winner) return game.value.winner === 'draw' ? 'An even match' : game.value.winner === 'player' ? 'Your kingdom prevails' : 'Your kingdom has fallen'
  return yourTurn.value ? game.value.phase === 'discard' ? 'Discard a card' : 'Your move' : 'The rival is thinking…'
})
let opponentTimer: ReturnType<typeof setTimeout> | undefined

watch([game, helpOpen], async ([state, teaching], previousValues) => {
  const previous = previousValues?.[0]
  clearTimeout(opponentTimer)
  if (teaching) return
  if (state.winner) {
    await nextTick()
    resultHeading.value?.focus()
  } else if (state.turn === 'opponent') {
    opponentTimer = setTimeout(() => {
      const action = chooseAction(game.value)
      if (action) game.value = takeAction(game.value, 'opponent', action.index, action.discard)
    }, 850)
  } else if (previous?.turn === 'opponent') {
    await nextTick()
    if (!document.querySelector('dialog[open]')) {
      document.querySelector<HTMLButtonElement>('.hand-card')?.focus({ preventScroll: true })
    }
  }
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(opponentTimer))

function openTutorial() {
  rules.value?.close()
  tutorialOpen.value = true
}

function closeTutorial() {
  tutorialOpen.value = false
  nextTick(() => guideButton.value?.focus({ preventScroll: true }))
}

async function showWrittenRules() {
  writtenRulesOpen.value = true
  tutorialOpen.value = false
  await nextTick()
  rules.value?.showModal()
}

function play(discard = false) {
  if (selected.value === null || !yourTurn.value) return
  const next = takeAction(game.value, 'player', selected.value, discard)
  if (next === game.value) return
  game.value = next
  selected.value = null
  nextTick(() => document.querySelector<HTMLButtonElement>('.hand-card:not(:disabled)')?.focus({ preventScroll: true }))
}

function restart() {
  restartDialog.value?.close()
  selected.value = null
  game.value = newGame(Math.random, game.value.tavernId)
}

function requestRestart() {
  pendingTavernId.value = game.value.tavernId
  restartDialog.value?.showModal()
}

function startTavern() {
  restartDialog.value?.close()
  selected.value = null
  game.value = newGame(Math.random, pendingTavernId.value)
}

function cardLabel(id: string) {
  const card = getCard(id)
  const restriction = card.special?.undiscardable ? ' Cannot discard.' : ''
  return card.name + '. Costs ' + card.cost + ' ' + card.resource + '. ' + card.description + restriction
}
</script>

<template>
  <div class="game-shell">
    <header class="masthead">
      <a class="wordmark" href="./" aria-label="Spire and Stone home">
        <CardMark motif="tower" />
        <span>SPIRE <i>&</i> STONE</span>
      </a>
      <nav aria-label="Game controls">
        <button ref="guideButton" class="quiet-button" aria-label="How to play" @click="openTutorial">Learn</button>
        <button class="theme-button" :aria-label="darkMode ? 'Switch to light mode' : 'Switch to dark mode'" :title="darkMode ? 'Light mode' : 'Dark mode'" @click="darkMode = !darkMode">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <g v-if="darkMode"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></g>
            <path v-else d="M20 15.4A8.5 8.5 0 0 1 8.6 4a8.5 8.5 0 1 0 11.4 11.4Z" />
          </svg>
        </button>
        <button class="restart-button" aria-label="Start a new match" title="New match" @click="requestRestart">↻</button>
      </nav>
    </header>

    <main>
      <div class="tavern-bar">
        <button class="tavern-button" aria-label="Choose tavern" @click="requestRestart">{{ tavern.name }} <span aria-hidden="true">⌄</span></button>
        <span>{{ tavern.location }}</span>
      </div>
      <section class="battlefield" aria-label="Battlefield">
        <KingdomView :kingdom="game.player" :target="tavern.winTower" />
        <span class="battle-separator" aria-hidden="true">vs</span>
        <KingdomView :kingdom="game.opponent" :target="tavern.winTower" rival />
      </section>
      <section class="resources" aria-label="Your resources">
        <div v-for="resource in resources" :key="resource" class="resource" :class="resource">
          <div><span class="resource-name">{{ resourceLabels[resource] }}</span><strong>{{ game.player[resource] }}</strong></div>
          <span class="production">+{{ game.player[production[resource]] }}<small> / turn</small></span>
        </div>
      </section>

      <section v-if="game.winner" class="result" aria-labelledby="result-heading">
        <span class="eyebrow">THE CHRONICLE CLOSES</span>
        <h1 id="result-heading" ref="resultHeading" tabindex="-1">{{ status }}</h1>
        <p>{{ game.reason }}</p>
        <button class="primary-button" @click="restart">Play another match <span aria-hidden="true">↗</span></button>
      </section>

      <section v-else class="play-area" aria-labelledby="hand-heading" :aria-busy="!yourTurn">
        <div class="hand-header">
          <h1 id="hand-heading"><span class="turn-light" :class="{ waiting: !yourTurn }"></span>{{ status }}</h1>
          <span>Turn {{ game.turnNumber }}</span>
        </div>
        <div class="hand">
          <button v-for="(id, index) in game.player.hand" :key="index" class="hand-card"
            :class="[getCard(id).resource, { selected: selected === index, costly: !canAfford(game.player, getCard(id)) }]"
            :disabled="!yourTurn" :aria-pressed="selected === index"
            :aria-label="cardLabel(id)"
            @click="selected = index">
            <div class="card-top"><span>{{ resourceLabels[getCard(id).resource] }}</span><b>{{ getCard(id).cost }} <span aria-hidden="true">{{ resourceSymbols[getCard(id).resource] }}</span></b></div>
            <span class="card-title">{{ getCard(id).name }}</span>
            <span class="card-description">{{ getCard(id).description }}</span>
            <span v-if="game.phase !== 'discard' && !canAfford(game.player, getCard(id))" class="cost-warning">Need {{ getCard(id).cost - game.player[getCard(id).resource] }} more {{ getCard(id).resource }}</span>
          </button>
        </div>
        <div class="action-tray">
          <div class="selection-description" aria-live="polite">
            <template v-if="selectedCard"><strong>{{ selectedCard.name }}</strong><span>{{ selectionHint }}</span></template>
            <template v-else><strong>{{ yourTurn ? game.phase === 'discard' ? 'Discard to continue' : 'Choose a card' : 'Rival’s turn' }}</strong><span>{{ yourTurn ? selectionHint : 'Your move is next.' }}</span></template>
          </div>
          <div class="action-buttons">
            <button class="secondary-button" :disabled="!discardable" @click="play(true)">Discard</button>
            <button class="primary-button" :disabled="!playable" @click="play()">Play card <span aria-hidden="true">↗</span></button>
          </div>
        </div>
      </section>

      <div class="chronicle">
        <p role="status" aria-live="polite" aria-atomic="true">{{ game.log[0] }}</p>
        <details><summary>Match details</summary>
          <p>{{ tavern.name }} · {{ tavern.location }}. Win with {{ tavern.winTower }} tower, {{ tavern.winResource }} of any resource, or destroy the rival tower.</p>
          <div class="enemy-resources" aria-label="Rival resources">
        <span>RIVAL STORES</span>
        <span v-for="resource in resources" :key="resource" :class="resource">
          <span aria-hidden="true">{{ resourceSymbols[resource] }}</span>
          <span class="sr-only">{{ resourceLabels[resource] }}: </span><b>{{ game.opponent[resource] }}</b>
          <small>+{{ game.opponent[production[resource]] }}<span class="sr-only"> per turn</span></small>
        </span>
      </div>
          <h2>Recent moves</h2><ol><li v-for="(entry, index) in game.log" :key="index">{{ entry }}</li></ol></details>
      </div>
    </main>
    <footer><GameCredit /></footer>

    <HowToPlay v-if="tutorialOpen" @close="closeTutorial" @rules="showWrittenRules" />

    <dialog ref="rules" aria-labelledby="rules-heading" @close="writtenRulesOpen = false">
      <div class="dialog-header"><span class="eyebrow">THE FIELD GUIDE</span><button class="close-button" aria-label="Close rules" @click="rules?.close()">×</button></div>
      <h2 id="rules-heading">A kingdom in your hand.</h2>
      <button class="secondary-button" @click="openTutorial">Watch animated tutorial</button>
      <p>Two kingdoms. 102 cards in the shared pool. Three ways to win.</p>
      <ol class="win-rules"><li>Build your tower to <b>{{ tavern.winTower }}</b>.</li><li>Reduce the rival tower to <b>0</b>.</li><li>Stockpile <b>{{ tavern.winResource }}</b> bricks, gems, or recruits.</li></ol>
      <h3>Make your move</h3>
      <p>Matches are not saved. Refreshing starts a new match.</p>
      <p>Select a card, then choose <b>Play card</b> to pay its cost and apply its effect. Or <b>Discard</b> it for free. Ordinary plays and discards end your turn. Your replacement arrives at the start of your next turn.</p>
      <p>Bricks fund fortifications, gems fund magic, and recruits fund attacks. Quarries produce bricks, Magic produces gems, and Dungeons produce recruits. Production pays at the start of your turn; generators cannot drop below 1.</p>
      <p>Damage hits walls first; any overflow hits the tower. Cards that specify tower damage bypass the wall.</p>
      <p><b>Play again</b> cards keep your turn without another production payout. Discarding one ends your turn normally.</p>
      <p><b>Prism and Elven Scout</b> replace themselves, then require a discard. That discard is replaced, and you play again without more production. <b>Lodestone</b> cannot be discarded, even during a forced discard. A kingdom with no legal move loses.</p>
      <p>The starting kingdom is chosen randomly. This tavern deals {{ tavern.cardsInHand }} cards to each side, then the active side draws one more. Starting tower, wall, production, and victory targets depend on the tavern.</p>
      <p>Cards are drawn from a shared pool with replacement using their original frequency weights. Duplicate cards are possible; there is no deck-building or finite draw pile.</p>
      <div class="rules-credit">Inspired by Arcomage from Might and Magic VII. Mechanics adapted from <a href="https://github.com/arcomage/arcomage-hd" target="_blank" rel="noreferrer">ArcoMage HD</a> by Tom Chen (MIT). Original interface and illustrations. All 102 card mechanics, draw weights, and tavern values follow ArcoMage HD. The rival uses a simpler AI. MMVI castle presets are HD extras, not original-game taverns.</div>
      <GameCredit />
    </dialog>

    <dialog ref="restartDialog" aria-labelledby="restart-heading">
      <span class="eyebrow">A FRESH CHAPTER</span>
      <h2 id="restart-heading">Choose a tavern</h2>
      <label class="tavern-select-label" for="tavern-select">Tavern</label>
      <select id="tavern-select" v-model="pendingTavernId">
        <optgroup v-for="group in tavernGroups" :key="group.game" :label="group.name">
          <option v-for="option in taverns.filter(t => t.game === group.game)" :key="option.id" :value="option.id">{{ option.name }} — {{ option.location }}</option>
        </optgroup>
      </select>
      <div class="tavern-preview" aria-live="polite">
        <p><strong>{{ pendingTavern.name }}</strong> · {{ pendingTavern.location }}</p>
        <p>Win: {{ pendingTavern.winTower }} tower or {{ pendingTavern.winResource }} of any resource, or destroy the rival tower.</p>
        <p>Start: {{ pendingTavern.tower }} tower · {{ pendingTavern.wall }} wall · {{ pendingTavern.cardsInHand }} cards + 1 on your turn.</p>
        <p>Stores: {{ pendingTavern.bricks }} bricks · {{ pendingTavern.gems }} gems · {{ pendingTavern.recruits }} recruits.<br>Production: {{ pendingTavern.brickProd }} / {{ pendingTavern.gemProd }} / {{ pendingTavern.recruitProd }} per turn.</p>
        <p v-if="pendingTavern.game === 6">Extra scenario from ArcoMage HD; not an original Might and Magic VI tavern.</p>
      </div>
      <p v-if="!game.winner">Starting a match replaces your current match.</p>
      <div class="dialog-actions"><button class="secondary-button" autofocus @click="restartDialog?.close()">Keep playing</button><button class="primary-button" @click="startTavern">Start match</button></div>
    </dialog>
  </div>
</template>

