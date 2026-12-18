<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Drawing } from '../../shared/game.ts'
import { drawingDuration, paintDrawing, resizePaper } from './drawing.ts'
import './drawing.css'

const props = defineProps<{ drawing: Drawing; autoplay?: boolean; solvedAt?: number | null }>()
const emit = defineEmits<{ play: [] }>()
const canvas = ref<HTMLCanvasElement>()
const status = ref<'ready' | 'playing' | 'finished'>('ready')
const position = ref(0)
const duration = computed(() => drawingDuration(props.drawing.actions))
const marker = computed(() => props.solvedAt == null ? null : Math.min(100, 100 * props.solvedAt / Math.max(1, duration.value)))

defineExpose({ positionAtGuess: () => Math.round(position.value) })

let frame = 0
let start = 0
let nextChange = 0
let observer: ResizeObserver | undefined

function paint() {
  if (canvas.value) {
    const elapsed = status.value === 'ready' ? -1 : position.value
    nextChange = paintDrawing(canvas.value, props.drawing, elapsed)
  }
}

function resize() {
  if (!canvas.value) return
  resizePaper(canvas.value)
  paint()
}

function tick(now: number) {
  position.value = Math.min(duration.value, Math.max(0, now - start))
  if (position.value >= nextChange) paint()
  if (position.value >= duration.value) {
    status.value = 'finished'
    return
  }
  frame = requestAnimationFrame(tick)
}

function play() {
  document.removeEventListener('visibilitychange', playWhenVisible)
  cancelAnimationFrame(frame)
  position.value = 0
  status.value = 'playing'
  start = performance.now()
  paint()
  emit('play')
  tick(start)
}

function playWhenVisible() {
  if (!document.hidden) play()
}

onMounted(() => {
  if (!canvas.value) return
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value)
  resize()
  if (props.autoplay) {
    if (document.hidden) document.addEventListener('visibilitychange', playWhenVisible)
    else play()
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  document.removeEventListener('visibilitychange', playWhenVisible)
  observer?.disconnect()
})
</script>

<template>
  <section class="drawing-replay" aria-label="Drawing replay">
    <div class="drawing-paper">
      <canvas ref="canvas" class="drawing-canvas" role="img" aria-label="The recorded drawing" />
    </div>

    <div class="replay-controls">
      <button type="button" class="canvas-button" :class="{ 'is-primary': status === 'ready' }" @click="play">
        {{ status === 'ready' ? 'Play' : status === 'playing' ? 'Restart replay' : 'Replay drawing' }}
      </button>
      <div class="replay-track">
        <progress
          class="replay-progress"
          aria-label="Replay progress"
          :max="Math.max(1, duration)"
          :value="status === 'finished' ? Math.max(1, duration) : position"
        ></progress>
        <span v-if="marker !== null" class="solve-marker" :style="{ left: `${marker}%` }" role="img" aria-label="Correct guess" title="Correct guess"></span>
      </div>
      <slot name="controls" />
    </div>
    <slot />
  </section>
</template>

<style scoped>
.replay-track {
  position: relative;
  flex: 1;
  min-width: 0;
  margin-inline: 5px;
}

.replay-progress {
  display: block;
  width: 100%;
  height: 8px;
  accent-color: var(--blue, #2d46da);
}

.solve-marker {
  position: absolute;
  top: 50%;
  width: 12px;
  height: 12px;
  transform: translate(-50%, -50%);
  border: 2px solid var(--paper);
  border-radius: 50%;
  background: var(--green);
}
</style>
