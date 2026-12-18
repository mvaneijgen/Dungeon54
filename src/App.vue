<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import SuitIcon from './components/SuitIcon.vue'
import GameCredit from './components/GameCredit.vue'
import AnimatedNumber from './components/AnimatedNumber.vue'
import WinScreen from './components/WinScreen.vue'
import { MAX_HEALTH, SHIELD_DURABILITY, damageFrom, healingFrom, isMonster, newGame, nextRound, playCard, redraw, suitInfo } from './game'
import type { Card } from './game'

const credit = {
  project: 'Dungeon 54',
  reason: 'I wanted to see how much of a dungeon I could fit into a deck of cards. Four cards make a room, the red suits keep you alive and even the jokers get a job.',
}

const game = ref(newGame())
const roomCards = ref<Card[]>([])
const board = ref<HTMLElement>()
const shell = ref<HTMLElement>()
const hand = ref<HTMLElement>()
const initialDeal = ref(true)
const isDealing = ref(true)
const stackCards = computed(() => initialDeal.value ? [...game.value.hand, ...game.value.deck] : game.value.deck)
let dealAnimation: gsap.core.Timeline | undefined
let hitAnimation: gsap.core.Timeline | undefined
gsap.registerPlugin(Flip)
const rulebook = ref<HTMLDialogElement>()
const restartDialog = ref<HTMLDialogElement>()
const roomHeading = ref<HTMLHeadingElement>()
const finished = computed(() => game.value.phase === 'won' || game.value.phase === 'lost')
const activeCards = computed(() => new Set(game.value.hand.map(card => card.id)))
const remainingMonsters = computed(() => {
  const cards = [...game.value.deck, ...game.value.hand]
  // A lethal monster is discarded by combat, but has not been defeated.
  const lastCard = game.value.discard.at(-1)
  if (game.value.phase === 'lost' && lastCard) cards.push(lastCard)
  return cards.filter(isMonster).sort((a, b) => a.value - b.value || a.suit.localeCompare(b.suit))
})
const canPlay = computed(() => !finished.value && !isDealing.value)
const hoveredCardId = ref<string | null>(null)
const focusedCardId = ref<string | null>(null)
const preview = computed(() => {
  const card = game.value.hand.find(card => card.id === (hoveredCardId.value ?? focusedCardId.value))
  if (!canPlay.value || !card) return null
  const projected = { ...game.value, hand: [...game.value.hand], deck: [...game.value.deck], discard: [...game.value.discard], log: [...game.value.log] }
  playCard(projected, card.id)
  return {
    health: projected.health,
    shield: projected.shield,
    block: projected.shield > 0 ? projected.shieldValue : 0,
  }
})

function focusCard(card: Card, event: FocusEvent) {
  focusedCardId.value = (event.currentTarget as HTMLElement).matches(':focus-visible') ? card.id : null
  if (focusedCardId.value) hoveredCardId.value = null
}

function changeLabel(before: number, after: number) {
  const delta = after - before
  return delta ? `${delta > 0 ? '+' : '−'}${Math.abs(delta)}` : ''
}

async function deal(update: () => void, moveFocus = true) {
  hoveredCardId.value = focusedCardId.value = null
  resetHit()
  isDealing.value = true
  const state = board.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? Flip.getState(board.value.querySelectorAll('[data-flip-id]'))
    : null
  update()
  roomCards.value = [...game.value.hand]
  await nextTick()
  if (!board.value) return

  const complete = () => {
    isDealing.value = false
    dealAnimation = undefined
    if (moveFocus) focusHeading()
  }
  if (!state || !hand.value) { complete(); return }

  // Matching IDs carry each card's measured deck position into its new hand element.
  dealAnimation = Flip.from(state, {
    targets: board.value.querySelectorAll('[data-flip-id]'),
    duration: 0.3,
    stagger: 0,
    ease: 'power2.out',
    scale: true,
    prune: true,
    onComplete: complete,
  })
}

function finishDeal() {
  dealAnimation?.progress(1)
}

onMounted(() => {
  window.addEventListener('resize', finishDeal)
  void deal(() => { initialDeal.value = false }, false)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', finishDeal)
  dealAnimation?.kill()
  hitAnimation?.kill()
})

function resetHit() {
  hitAnimation?.kill()
  if (shell.value) gsap.set(shell.value, { clearProps: 'transform' })
}

function shake(damage: number) {
  resetHit()
  if (!shell.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const strength = damage ? Math.min(9, 2 + damage * 0.5) : 1
  hitAnimation = gsap.timeline({ onComplete: resetHit })
    .to(shell.value, { x: -strength, y: strength * 0.35, duration: 0.045 })
    .to(shell.value, { x: strength, y: -strength * 0.35, duration: 0.055, repeat: damage > 5 ? 3 : 1, yoyo: true })
    .to(shell.value, { x: 0, y: 0, duration: 0.12, ease: 'power2.out' })
}

function effect(card: Card) {
  const state = game.value
  if (card.suit === 'hearts') {
    if (state.lastPlayedSuit === 'hearts') return '0 · consecutive heart'
    return state.health === MAX_HEALTH ? 'Health full' : '+' + healingFrom(state, card) + ' health'
  }
  if (isMonster(card)) {
    const damage = damageFrom(state, card)
    if (damage >= state.health) return 'Lethal · ' + damage + ' damage'
    return damage ? damage + ' damage' : 'Fully blocked'
  }
  return 'Block up to ' + card.value
}

function focusHeading() {
  nextTick(() => roomHeading.value?.focus({ preventScroll: true }))
}

function advance() {
  if (isDealing.value || game.value.phase !== 'cleared') return
  void deal(() => nextRound(game.value))
}

function replaceHand() {
  if (isDealing.value || game.value.phase !== 'choosing' || !game.value.deck.length) return
  void deal(() => redraw(game.value))
}

function play(card: Card) {
  if (!canPlay.value || !activeCards.value.has(card.id)) return
  hoveredCardId.value = focusedCardId.value = null
  const healthBefore = game.value.health
  playCard(game.value, card.id)
  if (game.value.phase === 'cleared' && !game.value.hand.length) {
    advance()
    return
  }
  if (isMonster(card)) shake(healthBefore - game.value.health)
  if (finished.value || game.value.phase === 'cleared') focusHeading()
  else nextTick(() => document.querySelector<HTMLButtonElement>('.playing-card:not(:disabled)')?.focus({ preventScroll: true }))
}

async function restart() {
  if (isDealing.value) return
  isDealing.value = true
  restartDialog.value?.close()
  game.value = newGame()
  roomCards.value = []
  initialDeal.value = true
  await nextTick()
  await deal(() => { initialDeal.value = false })
}

function requestRestart() {
  if (isDealing.value) return
  if (finished.value) restart()
  else restartDialog.value?.showModal()
}
</script>

<template>
  <div ref="shell" class="game-shell">
    <header class="site-header">
      <h1 class="wordmark"><span class="brand-mark" aria-hidden="true">♦</span>DUNGEON <span>54</span></h1>
      <nav aria-label="Game controls">
        <button class="text-button" @click="rulebook?.showModal()">Rules</button>
        <button class="text-button" aria-label="New run" :disabled="isDealing" @click="requestRestart"><span aria-hidden="true">↻</span> New run</button>
      </nav>
    </header>

    <main ref="board" class="board" :class="{ dealing: isDealing, won: game.phase === 'won' }" :aria-busy="isDealing">
      <section class="dungeon" aria-label="Draw pile and monsters">
        <ul class="remaining-monsters" aria-label="Monsters still to defeat">
          <li v-for="monster in remainingMonsters" :key="monster.id" class="monster-token" :class="monster.suit"
            :aria-label="monster.value + '-point ' + monster.suit + ' monster'" :title="monster.value + '-point ' + monster.suit + ' monster'">
            <SuitIcon :suit="monster.suit" /><span aria-hidden="true">{{ monster.value }}</span>
          </li>
        </ul>
        <div class="deck-display">
          <div class="deck-stack" :style="{ '--card-count': Math.max(1, stackCards.length) }" role="img" :aria-label="stackCards.length + ' cards in the draw pile'">
            <div v-for="(card, index) in stackCards" :key="card.id" class="deck-card" :data-flip-id="card.id" :style="{ '--position': index / Math.max(1, stackCards.length - 1), zIndex: stackCards.length - index }" aria-hidden="true"><span>♦</span></div>
            <span v-if="!stackCards.length" class="empty-pile">Empty</span>
          </div>
        </div>
      </section>

      <section class="room" aria-labelledby="room-heading">
        <div class="room-topline">
          <h2 id="room-heading" ref="roomHeading" tabindex="-1">{{ finished ? (game.phase === 'won' ? 'You win' : 'Defeated') : 'Room ' + game.round.toString().padStart(2, '0') }}</h2>
          <div v-if="!finished" class="room-progress" :aria-label="game.playedThisRoom + ' cards played; ' + game.playsRequired + ' required to leave'">
            <span v-for="step in roomCards.length" :key="step" :class="{ complete: step <= game.playedThisRoom, optional: step > game.playsRequired }" aria-hidden="true" />
            <strong>{{ game.phase === 'cleared' ? game.playedThisRoom + ' played' : game.playedThisRoom + ' / ' + game.playsRequired }}</strong>
          </div>
        </div>

        <WinScreen v-if="game.phase === 'won'" :monsters="game.defeated" :rooms="game.round" />
        <div v-else-if="finished" class="end-state">
          <SuitIcon suit="clubs" />
          <p>{{ game.defeated }} / {{ game.totalMonsters }} monsters defeated.</p>
        </div>
        <div v-else ref="hand" class="hand" aria-label="Room cards">
          <template v-if="initialDeal"><div v-for="slot in 4" :key="slot" class="card-slot" aria-hidden="true"><div class="empty-card" /></div></template>
          <div v-for="card in roomCards" :key="card.id" class="card-slot">
            <button class="playing-card" :data-flip-id="card.id" :class="[card.suit, { monster: isMonster(card), elite: isMonster(card) && card.value >= 20, resolved: !activeCards.has(card.id), remaining: game.phase === 'cleared' && activeCards.has(card.id) }]"
              :disabled="!canPlay || !activeCards.has(card.id)"
              :aria-label="activeCards.has(card.id) ? suitInfo[card.suit].verb + ' ' + card.rank + ' of ' + card.suit + ', value ' + card.value + ': ' + effect(card) : 'Played ' + card.rank + ' of ' + card.suit"
              @pointerenter="hoveredCardId = $event.pointerType === 'touch' ? null : card.id"
              @pointerleave="hoveredCardId = null"
              @focus="focusCard(card, $event)" @blur="focusedCardId = null"
              @click="play(card)">
              <template v-if="activeCards.has(card.id)">
                <svg v-if="isMonster(card)" class="monster-ornament" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".6">
                  <path d="M28 6H8V30M72 6H92V30M8 110V134H28M72 134H92V110" />
                  <path v-if="card.value >= 7" d="M5 43V97M95 43V97M5 36 8 40 5 44 2 40ZM95 36 98 40 95 44 92 40ZM5 96 8 100 5 104 2 100ZM95 96 98 100 95 104 92 100Z" />
                  <path v-if="card.value >= 11" d="M12 24V12H32M68 12H88V24M12 116V128H32M68 128H88V116M37 6H44L50 2 56 6H63M37 134H44L50 138 56 134H63" />
                  <path v-if="card.value >= 20" d="M3 52 9 60 3 70 9 80 3 88M97 52 91 60 97 70 91 80 97 88M38 13 44 17 50 10 56 17 62 13M38 127 44 123 50 130 56 123 62 127" />
                  <path v-if="card.suit === 'jokers'" d="m50 22 3 5-3 5-3-5ZM50 108l3 5-3 5-3-5Z" fill="currentColor" />
                </svg>
                <SuitIcon class="card-art" :suit="card.suit" />
                <span class="card-caption"><span class="card-value">{{ card.value }}</span>
                  <span class="card-effect" :class="{ lethal: isMonster(card) && damageFrom(game, card) >= game.health }">{{ effect(card) }}</span>
                </span>
              </template>
              <span v-else class="resolved-symbol" aria-hidden="true">✓</span>
            </button>
          </div>
        </div>

        <div class="room-actions">
          <button v-if="game.phase === 'choosing'" class="button button-secondary" :disabled="isDealing || !game.deck.length" @click="replaceHand"><span aria-hidden="true">↻</span> Redraw</button>
          <span v-else-if="game.phase === 'playing'" class="play-count">{{ game.playsRequired - game.playedThisRoom }} more to clear</span>
          <button v-else-if="game.phase === 'cleared'" class="button button-primary" :disabled="isDealing" @click="advance">Next room <span aria-hidden="true">↗</span></button>
          <button v-else class="button button-primary" :disabled="isDealing" @click="restart">{{ game.phase === 'won' ? 'One more run' : 'New run' }} <span aria-hidden="true">↻</span></button>
        </div>
        <p v-if="game.phase === 'cleared' && game.hand.length" class="optional-hint">Play the last card, or return it to the pile.</p>
      </section>

      <section class="player" aria-label="Your stats">
        <div class="player-stats">
          <div class="health-stat">
            <div class="stat-heading"><span>Health</span><span><strong><span v-if="preview && preview.health !== game.health" class="stat-delta" :class="preview.health < game.health ? 'loss' : 'gain'">{{ changeLabel(game.health, preview.health) }}</span><AnimatedNumber :value="game.health" /></strong><span class="muted"> / {{ MAX_HEALTH }}</span></span></div>
            <div class="health-track" role="progressbar" aria-label="Health" :aria-valuenow="game.health" :aria-valuemax="MAX_HEALTH" :aria-valuemin="0"><div :style="{ width: game.health / MAX_HEALTH * 100 + '%' }" /></div>
          </div>
          <div class="shield-stat">
            <div class="stat-heading"><span>Shield</span><span><strong><span v-if="preview && preview.shield !== game.shield" class="stat-delta" :class="preview.shield < game.shield ? 'loss' : 'gain'">{{ changeLabel(game.shield, preview.shield) }}</span><AnimatedNumber :value="game.shield" /></strong><span class="muted"> / {{ SHIELD_DURABILITY }}</span></span></div>
            <div class="shield-track" role="progressbar" aria-label="Shield durability" :aria-valuenow="game.shield" :aria-valuemax="SHIELD_DURABILITY" :aria-valuemin="0"><div :style="{ width: game.shield / SHIELD_DURABILITY * 100 + '%' }" /></div>
          </div>
          <div class="equipment diamonds"><SuitIcon suit="diamonds" /><div><span>Block / hit</span><strong><span v-if="preview && preview.block !== (game.shield > 0 ? game.shieldValue : 0)" class="stat-delta" :class="preview.block < (game.shield > 0 ? game.shieldValue : 0) ? 'loss' : 'gain'">{{ changeLabel(game.shield > 0 ? game.shieldValue : 0, preview.block) }}</span><AnimatedNumber :value="game.shield > 0 ? game.shieldValue : 0" /></strong></div></div>
        </div>
      </section>
    </main>

    <p class="live-message" role="status" aria-live="polite" aria-atomic="true">{{ game.log[0] }}</p>
    <footer><GameCredit v-bind="credit" /></footer>

    <dialog ref="rulebook" class="rulebook" aria-labelledby="rules-heading" @click="event => { if (event.target === rulebook) rulebook?.close() }">
      <div class="dialog-top"><h2 id="rules-heading">Rules</h2><button class="close-button" aria-label="Close rules" @click="rulebook?.close()">×</button></div>
      <ol>
        <li>Defeat all 28 monsters to win. Zero health ends your run.</li>
        <li>Each room has four cards. Play at least three, in any order. You may play the fourth. Otherwise it returns to the pile when you advance. The remaining cards are shuffled before every draw.</li>
        <li>Before playing, redraw once. Your hand returns to the deck and the remaining cards are reshuffled, so no monsters are skipped. You must play the redrawn hand.</li>
        <li>If fewer than three cards remain in the final room, play those cards. Defeating the last monster wins immediately.</li>
      </ol>
      <div class="rule-suits">
        <div><SuitIcon class="hearts" suit="hearts" /><p><strong>Hearts · Healing.</strong> Restore health, up to 21. Consecutive hearts restore 0. Play any non-heart to enable healing again; the restriction carries between rooms and redraws.</p></div>
        <div><SuitIcon class="diamonds" suit="diamonds" /><p><strong>Diamonds · Shield.</strong> Every shield starts with 22 durability. If durability covers the monster’s full value, the shield blocks up to its card value and loses durability equal to the full monster value; unblocked damage costs health. Otherwise the shield breaks and the full monster value costs health. A new shield replaces the old one.</p></div>
        <div><SuitIcon class="spades" suit="spades" /><p><strong>Spades · Monsters.</strong> Attack with the card’s value.</p></div>
        <div><SuitIcon class="jokers" suit="jokers" /><p><strong>Jokers · Monsters.</strong> Two jokers attack for 21 each, stronger than any ace.</p></div>
        <div><SuitIcon class="clubs" suit="clubs" /><p><strong>Clubs · Monsters.</strong> Attack with the card’s value.</p></div>
      </div>
      <p class="rule-footnote">A = 20 · J = 11 · Q = 12 · K = 13 · Joker = 21. Shields carry between rooms. Equipping a weaker shield still replaces the current one.</p>
      <GameCredit v-bind="credit" />
    </dialog>
    <dialog ref="restartDialog" class="restart-dialog" aria-labelledby="restart-heading">
      <h2 id="restart-heading">New run?</h2><p>Your current progress will be lost.</p>
      <div class="dialog-actions"><button class="button button-secondary" autofocus @click="restartDialog?.close()">Keep playing</button><button class="button button-primary" @click="restart">Start new run</button></div>
    </dialog>
  </div>
</template>
