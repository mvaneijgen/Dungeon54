<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import KingdomView from './KingdomView.vue'
import GameCredit from './GameCredit.vue'
import { production, resources } from '../cards.ts'
import { createTutorial, tutorialCard } from '../tutorial.ts'
import { DEFAULT_TAVERN } from '../taverns.ts'

const emit = defineEmits<{ close: []; rules: [] }>()
const dialog = ref<HTMLDialogElement>()
const heading = ref<HTMLHeadingElement>()
const lessons = createTutorial()
const step = ref(0)
const frameIndex = ref(0)
const previousFrame = ref(0)
const progress = ref(1)
const replay = ref(0)
const reducedMotion = ref(false)
const lesson = computed(() => lessons[step.value]!)
const frame = computed(() => lesson.value.frames[frameIndex.value]!)
const card = computed(() => tutorialCard(frame.value))
const running = computed(() => frameIndex.value < lesson.value.frames.length - 1 || progress.value < 1)
const names = { bricks: 'Bricks', gems: 'Gems', recruits: 'Recruits' }
let timers: ReturnType<typeof setTimeout>[] = []
let animation = 0
let motionPreference: MediaQueryList | undefined

const board = computed(() => {
  const previous = lesson.value.frames[previousFrame.value]!.game
  const current = frame.value.game
  const player = { ...current.player }, opponent = { ...current.opponent }
  for (const side of ['player', 'opponent'] as const) {
    const kingdom = side === 'player' ? player : opponent
    for (const stat of ['tower', 'wall', ...resources] as const) {
      kingdom[stat] = Math.round(previous[side][stat] + (current[side][stat] - previous[side][stat]) * progress.value)
    }
  }
  return { player, opponent }
})

function stopAnimation() {
  timers.forEach(clearTimeout)
  timers = []
  cancelAnimationFrame(animation)
}

function advanceFrame(index: number) {
  previousFrame.value = frameIndex.value
  frameIndex.value = index
  progress.value = 0
  const start = performance.now()
  const tick = (now: number) => {
    const elapsed = Math.min(1, (now - start) / 650)
    progress.value = 1 - Math.pow(1 - elapsed, 3)
    if (elapsed < 1) animation = requestAnimationFrame(tick)
  }
  animation = requestAnimationFrame(tick)
}

function playSequence() {
  stopAnimation()
  replay.value++
  frameIndex.value = previousFrame.value = 0
  progress.value = 1
  if (reducedMotion.value) {
    frameIndex.value = previousFrame.value = lesson.value.frames.length - 1
    return
  }
  lesson.value.frames.slice(1).forEach((_, index) => {
    timers.push(setTimeout(() => advanceFrame(index + 1), 1400 + index * 2100))
  })
}

function changeStep(index: number) {
  if (index < 0 || index >= lessons.length) return
  stopAnimation()
  step.value = index
  frameIndex.value = previousFrame.value = 0
  playSequence()
  nextTick(() => {
    heading.value?.focus({ preventScroll: true })
    dialog.value?.scrollTo({ top: 0 })
  })
}

function updateMotion() {
  reducedMotion.value = motionPreference?.matches ?? false
  playSequence()
}

onMounted(() => {
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  motionPreference.addEventListener('change', updateMotion)
  dialog.value?.showModal()
  heading.value?.focus({ preventScroll: true })
  updateMotion()
})

onBeforeUnmount(() => {
  stopAnimation()
  motionPreference?.removeEventListener('change', updateMotion)
})
</script>

<template>
  <dialog ref="dialog" class="tutorial-dialog" aria-labelledby="tutorial-heading" @close="emit('close')">
    <div class="dialog-header">
      <span class="eyebrow">HOW TO PLAY · {{ step + 1 }} / {{ lessons.length }}</span>
      <button class="close-button" aria-label="Close tutorial" @click="dialog?.close()">×</button>
    </div>
    <div class="tutorial-progress" aria-hidden="true"><span v-for="(_, index) in lessons" :key="index" :class="{ complete: index <= step }"></span></div>
    <h2 id="tutorial-heading" ref="heading" tabindex="-1">{{ lesson.title }}</h2>
    <p class="tutorial-explanation">{{ lesson.explanation }}</p>

    <section class="tutorial-scene" aria-label="Practice demonstration">
      <div class="tutorial-scene-heading"><span>Practice · On The House</span><span>{{ frame.game.winner ? 'Victory' : frame.game.phase === 'discard' ? 'Discard required' : frame.game.turn === 'player' ? 'Your turn' : 'Rival’s turn' }}</span></div>
      <div class="battlefield tutorial-battlefield" aria-hidden="true">
        <KingdomView :kingdom="board.player" :target="DEFAULT_TAVERN.winTower" />
        <span class="battle-separator">vs</span>
        <KingdomView :kingdom="board.opponent" :target="DEFAULT_TAVERN.winTower" rival />
      </div>
      <div class="tutorial-resources" aria-label="Practice resources">
        <div v-for="resource in resources" :key="resource" :class="resource">
          <span>{{ names[resource] }}</span><strong>{{ board.player[resource] }}</strong><small>+{{ frame.game.player[production[resource]] }} / turn</small>
        </div>
      </div>
      <div class="tutorial-card-area">
        <div v-if="card" :key="step + '-' + frameIndex + '-' + replay" class="tutorial-card" :class="[card.resource, { 'tutorial-card-moving': frameIndex > 0 }]" :data-motion="frame.motion">
          <div class="card-top"><span>{{ names[card.resource] }}</span><b>{{ card.cost }}</b></div>
          <strong class="card-title">{{ card.name }}</strong>
          <span class="card-description">{{ card.description }}</span>
        </div>
        <div v-else :key="'draw-' + replay + '-' + frameIndex" class="tutorial-draw" :class="{ 'tutorial-card-moving': frameIndex > 0 }">
          <span aria-hidden="true">◇</span><strong>Start your turn</strong><span>Collect resources. Draw one card.</span>
        </div>
        <span class="tutorial-hand-count">{{ frame.game.player.hand.length }} cards in your hand</span>
      </div>
      <p class="tutorial-caption" role="status" aria-live="polite" aria-atomic="true">{{ frame.caption }}</p>
    </section>

    <GameCredit />
    <div class="tutorial-navigation">
    <div class="tutorial-playback">
      <button class="quiet-button" @click="playSequence">↻ Replay animation</button>
      <span>{{ reducedMotion ? 'Reduced motion' : running ? 'Demonstrating…' : 'Your pace. Continue when ready.' }}</span>
    </div>
    <div class="tutorial-controls">
      <button class="secondary-button" :disabled="step === 0" @click="changeStep(step - 1)">Back</button>
      <button v-if="step < lessons.length - 1" class="primary-button" @click="changeStep(step + 1)">Next lesson <span aria-hidden="true">→</span></button>
      <button v-else class="primary-button" @click="dialog?.close()">Return to game</button>
    </div>
    <div class="tutorial-footer"><button class="quiet-button" @click="emit('rules')">Read full rules</button><span>Your match is paused.</span></div>
    </div>
  </dialog>
</template>

<style scoped>
.tutorial-dialog { width: min(600px, calc(100% - 24px)); max-height: 94dvh; padding: 22px; }
.tutorial-progress { display: flex; gap: 5px; margin: 8px 0 20px; }
.tutorial-progress span { height: 3px; background: var(--line); flex: 1; border-radius: 2px; }
.tutorial-progress .complete { background: var(--accent); }
.tutorial-dialog h2 { font-size: 23px; margin: 0 0 12px; }
.tutorial-explanation { margin: 0 0 18px; font-size: 14px; line-height: 1.6; }
.tutorial-scene { background: var(--paper); border: 1px solid var(--line); border-radius: 12px; padding: 16px; overflow: hidden; }
.tutorial-scene-heading { display: flex; gap: 10px; justify-content: space-between; color: var(--muted); font-size: 12px; line-height: 1.4; }
.tutorial-scene-heading > span:last-child { color: var(--accent); text-align: right; }
.tutorial-battlefield { margin: 12px 0 16px; }
.tutorial-battlefield :deep(.castle) { height: 65px; width: 86px; }
.tutorial-battlefield :deep(.kingdom-stats) { gap: 16px; }
.tutorial-battlefield :deep(.kingdom-stats strong) { font-size: 24px; }
.tutorial-battlefield :deep(.kingdom-label) { font-size: 13px; }
.tutorial-resources { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); padding: 10px 0; }
.tutorial-resources > div { display: flex; align-items: center; flex-direction: column; gap: 3px; }
.tutorial-resources span, .tutorial-resources small { font-size: 12px; }
.tutorial-resources strong { font-size: 23px; font-variant-numeric: tabular-nums; }
.tutorial-resources small { color: var(--muted); }
.tutorial-card-area { display: flex; gap: 16px; align-items: center; justify-content: center; padding: 18px 0 12px; min-height: 138px; }
.tutorial-card { width: 210px; padding: 12px; border: 1px solid var(--resource); border-radius: 8px; background: var(--surface); display: flex; flex-direction: column; gap: 6px; }
.tutorial-card .card-title { font-size: 15px; }
.tutorial-card .card-description { font-size: 13px; line-height: 1.5; }
.tutorial-card .card-top > span { font-size: 12px; }
.tutorial-hand-count { max-width: 75px; font-size: 12px; color: var(--muted); line-height: 1.5; }
.tutorial-draw { min-height: 100px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font-size: 13px; text-align: center; }
.tutorial-draw > span:first-child { color: var(--accent); font-size: 28px; }
.tutorial-draw > span:last-child { color: var(--muted); }
.tutorial-caption { font-size: 13px; line-height: 1.6; margin: 0; min-height: 63px; }
.tutorial-navigation { position: sticky; bottom: -22px; padding-top: 6px; padding-bottom: 4px; background: var(--surface); box-shadow: 0 -10px 14px var(--surface); z-index: 2; }
.tutorial-playback, .tutorial-footer { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.tutorial-playback > span, .tutorial-footer > span { font-size: 12px; color: var(--muted); text-align: right; }
.tutorial-playback .quiet-button, .tutorial-footer .quiet-button { padding-left: 0; font-size: 13px; }
.tutorial-controls { display: grid; grid-template-columns: 1fr 1.8fr; gap: 10px; }
.tutorial-footer { margin-top: 8px; }
.tutorial-card-moving { animation: tutorial-card-enter 650ms ease-out both; }
.tutorial-card[data-motion="discard"].tutorial-card-moving { animation-name: tutorial-card-discard; }
@keyframes tutorial-card-enter {
  from { opacity: 0; transform: translateY(22px) rotate(-4deg); }
  to { opacity: 1; transform: translateY(0) rotate(0); }
}
@keyframes tutorial-card-discard {
  from { opacity: 0; transform: translateX(-40px) rotate(-7deg); }
  to { opacity: 1; transform: translateX(0) rotate(0); }
}
@media (max-width: 600px) {
  .tutorial-dialog { width: 100%; max-width: none; height: 100dvh; max-height: 100dvh; margin: 0; border: 0; border-radius: 0; padding: 16px; }
  .tutorial-navigation { bottom: -16px; }
  .tutorial-scene { padding: 12px; }
  .tutorial-battlefield { margin: 8px 0 10px; }
  .tutorial-battlefield :deep(.castle) { height: 48px; width: 72px; }
  .tutorial-battlefield :deep(.kingdom-stats strong) { font-size: 21px; }
  .tutorial-resources { padding: 8px 0; }
  .tutorial-resources strong { font-size: 20px; }
  .tutorial-card-area { min-height: 115px; padding: 12px 0 10px; }
  .tutorial-caption { min-height: 0; }
  .tutorial-playback > span { max-width: 110px; }
}
@media (max-width: 380px) {
  .tutorial-dialog { padding: 14px; }
  .tutorial-navigation { bottom: -14px; }
  .tutorial-dialog h2 { font-size: 21px; }
  .tutorial-scene { padding: 12px; }
  .tutorial-card-area { gap: 10px; }
  .tutorial-card { width: 175px; }
  .tutorial-hand-count { max-width: 58px; }
  .tutorial-battlefield :deep(.kingdom-stats) { gap: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .tutorial-card-moving { animation: none; }
}
</style>

