<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Drawing, DrawingPoint } from '../../shared/game.ts'
import { base } from '../api.ts'
import { drawingDuration, fitDrawing, paintDrawing, resizePaper } from './drawing.ts'
import { favoriteSlotCount, loadFavoriteColors, saveFavoriteColors } from './favorite-colors.ts'
import './drawing.css'

const props = defineProps<{ prompt: string; busy?: boolean; settingsColors?: string[] }>()
const emit = defineEmits<{ send: [drawing: Drawing]; settings: [] }>()

const colors = [
  { name: 'Ink', hex: '#22243b' },
  { name: 'Blue', hex: '#334bd8' },
  { name: 'Red', hex: '#df415c' },
  { name: 'Orange', hex: '#ee7d27' },
  { name: 'Yellow', hex: '#f5bd34' },
  { name: 'Green', hex: '#2b9f79' },
]
const brushes = [
  { name: 'Small', width: 0.011, dot: '5px' },
  { name: 'Medium', width: 0.024, dot: '9px' },
  { name: 'Large', width: 0.052, dot: '15px' },
  { name: 'Extra-large', width: 0.104, dot: '22px' },
]

const canvas = ref<HTMLCanvasElement>()
const color = ref(colors[0].hex)
const brushWidth = ref(brushes[1].width)
const erasing = ref(false)
const customColor = ref('#a879eb')
const favorites = ref(loadFavoriteColors())
const favoriteSaved = computed(() => favorites.value.includes(customColor.value))
const emptyFavorites = computed(() => favoriteSlotCount(favorites.value.length) - favorites.value.length)
const customSelected = computed(() => !erasing.value && color.value === customColor.value)
const started = ref(false)
const strokeCount = ref(0)
const drawing: Drawing = { actions: [] }
const { actions } = drawing

let active: { pointerId: number; points: DrawingPoint[] } | undefined
let start = 0
let frame = 0
let observer: ResizeObserver | undefined

watch(() => props.settingsColors, colors => {
  if (colors) favorites.value = [...colors]
})

function paint() {
  frame = 0
  if (canvas.value) paintDrawing(canvas.value, drawing)
}

function queuePaint() {
  if (!frame) frame = requestAnimationFrame(paint)
}

function resize() {
  if (!canvas.value) return
  resizePaper(canvas.value)
  queuePaint()
}

function eventTime(event: PointerEvent) {
  return event.timeStamp >= performance.timeOrigin
    ? event.timeStamp - performance.timeOrigin
    : event.timeStamp
}

function fitCanvas(rect: DOMRect, aspectRatio: number) {
  const bounds = fitDrawing(rect.width, rect.height, aspectRatio)
  return { ...bounds, left: rect.left + bounds.left, top: rect.top + bounds.top }
}

function pointAt(event: PointerEvent, bounds: ReturnType<typeof fitCanvas>, time: number): DrawingPoint {
  return {
    x: Math.round(Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) * 10_000) / 10_000,
    y: Math.round(Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) * 10_000) / 10_000,
    time,
  }
}

function selectPen(hex: string) {
  color.value = hex
  erasing.value = false
}

function selectCustomColor(hex: string) {
  customColor.value = hex.toLowerCase()
  selectPen(customColor.value)
}

function pickColor(event: Event) {
  selectCustomColor((event.target as HTMLInputElement).value)
}

function toggleFavorite() {
  const hex = customColor.value
  favorites.value = favoriteSaved.value
    ? favorites.value.filter(favorite => favorite !== hex)
    : [...favorites.value, hex]
  saveFavoriteColors(favorites.value)
}

function startStroke(event: PointerEvent) {
  const paper = canvas.value
  if (!paper || props.busy || active || event.button !== 0) return
  if (erasing.value && strokeCount.value === 0) return

  const rect = paper.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const aspectRatio = drawing.aspectRatio ?? Math.max(0.1, Math.min(10, rect.width / rect.height))
  const bounds = fitCanvas(rect, aspectRatio)
  if (event.clientX < bounds.left || event.clientX > bounds.left + bounds.width ||
      event.clientY < bounds.top || event.clientY > bounds.top + bounds.height) return

  event.preventDefault()
  const firstStroke = !started.value
  if (firstStroke) {
    drawing.aspectRatio = aspectRatio
    started.value = true
    start = Math.min(eventTime(event), performance.now())
  }
  const time = firstStroke ? 0 : Math.max(drawingDuration(actions), Math.round(eventTime(event) - start))
  const points = [pointAt(event, bounds, time)]
  actions.push({
    type: 'stroke',
    color: erasing.value ? 'erase' : color.value,
    width: erasing.value ? 0.08 : brushWidth.value,
    points,
  })
  strokeCount.value++
  active = { pointerId: event.pointerId, points }
  paper.setPointerCapture(event.pointerId)
  queuePaint()
}

function appendPoints(event: PointerEvent, final = false) {
  if (!active || !canvas.value || active.pointerId !== event.pointerId || drawing.aspectRatio === undefined) return
  const bounds = fitCanvas(canvas.value.getBoundingClientRect(), drawing.aspectRatio)
  if (!bounds.width || !bounds.height) return
  const coalesced = event.getCoalescedEvents?.() ?? []
  const events = coalesced.length ? coalesced : [event]

  for (const sample of events) {
    const prior = active.points.at(-1)!
    const time = Math.max(prior.time, Math.round(eventTime(sample) - start))
    if (!final && time < prior.time + 5) continue
    const point = pointAt(sample, bounds, time)
    if (point.x === prior.x && point.y === prior.y) continue
    active.points.push(point)
    queuePaint()
  }
}

function endStroke() {
  if (!active) return
  const pointerId = active.pointerId
  active = undefined
  if (canvas.value?.hasPointerCapture(pointerId)) canvas.value.releasePointerCapture(pointerId)
}

function finishStroke(event: PointerEvent) {
  if (active?.pointerId !== event.pointerId) return
  if (event.type === 'pointerup') appendPoints(event, true)
  endStroke()
}

function undo() {
  if (props.busy || !strokeCount.value) return

  endStroke()
  actions.push({ type: 'undo', time: Math.max(drawingDuration(actions), Math.round(performance.now() - start)) })
  strokeCount.value--
  queuePaint()
}

function redraw() {
  if (props.busy || (strokeCount.value && !window.confirm('Clear this drawing?'))) return
  endStroke()
  actions.length = 0
  drawing.aspectRatio = undefined
  strokeCount.value = 0
  started.value = false
  erasing.value = false
  queuePaint()
}

function send() {
  if (props.busy || !strokeCount.value) return
  endStroke()
  emit('send', drawing)
}

onMounted(() => {
  if (!canvas.value) return
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value)
  resize()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
})
</script>

<template>
  <section class="drawing-editor" aria-label="Drawing editor">
    <h1 class="drawing-prompt">{{ prompt }}</h1>

    <div class="drawing-paper">
      <canvas
        ref="canvas"
        class="drawing-canvas"
        :class="{ 'can-draw': !busy, 'is-erasing': !busy && erasing }"
        aria-label="Drawing area"
        @pointerdown="startStroke"
        @pointermove="appendPoints($event)"
        @pointerup="finishStroke"
        @pointercancel="finishStroke"
        @lostpointercapture="finishStroke"
      />
      <p v-if="!started" class="drawing-paper-hint">Draw here</p>
    </div>

    <div class="editor-tools">
      <div class="drawing-colors presets" role="group" aria-label="Pen colors">
        <button
          v-for="entry in colors"
          :key="entry.hex"
          type="button"
          :aria-label="`${entry.name} pen`"
          :aria-pressed="!erasing && color === entry.hex"
          :style="{ '--swatch': entry.hex }"
          @click="selectPen(entry.hex)"
        ></button>
        <label class="custom-picker" :class="{ 'is-selected': customSelected }" :style="{ '--picked': customColor }" title="Custom color">
          <input type="color" :value="customColor" aria-label="Custom color" @click="selectPen(customColor)" @input="pickColor" @change="pickColor" />
          <span aria-hidden="true">+</span>
        </label>
      </div>
      <div class="drawing-colors favorites" role="group" aria-label="Favorite colors">
        <button
          v-for="hex in favorites"
          :key="hex"
          type="button"
          :aria-label="`Favorite color ${hex}`"
          :aria-pressed="!erasing && color === hex"
          :style="{ '--swatch': hex }"
          @click="selectCustomColor(hex)"
        ></button>
        <span v-for="slot in emptyFavorites" :key="slot" class="empty-swatch" aria-hidden="true"></span>
      </div>
      <div class="brush-tools">
        <div class="brush-sizes" role="group" aria-label="Brush size">
          <button
            v-for="brush in brushes"
            :key="brush.name"
            type="button"
            class="canvas-button"
            :aria-pressed="!erasing && brushWidth === brush.width"
            :aria-label="`${brush.name} brush`"
            :title="`${brush.name} brush`"
            @click="brushWidth = brush.width; erasing = false"
          ><span :style="{ width: brush.dot }" aria-hidden="true"></span></button>
        </div>
        <button type="button" class="canvas-button" :aria-pressed="erasing" @click="erasing = !erasing">Eraser</button>
        <button type="button" class="canvas-button" :disabled="busy || !strokeCount" @click="undo">Undo</button>
      </div>
      <div class="editor-actions">
        <button type="button" class="canvas-button" :disabled="busy || !customSelected" @click="toggleFavorite">{{ favoriteSaved ? 'Remove favorite' : 'Save favorite' }}</button>
        <button type="button" class="canvas-button" :disabled="busy || !started" @click="redraw">Redraw</button>
        <button type="button" class="canvas-button is-primary" :disabled="busy || !strokeCount" @click="send">{{ busy ? 'Sending…' : 'Send' }}</button>
        <button type="button" class="canvas-button play-nav" aria-label="Settings" title="Settings" @click="emit('settings')"><span aria-hidden="true">⚙︎</span></button>
        <a :href="base" class="canvas-button play-nav" aria-label="Home" title="Home"><span aria-hidden="true">⌂</span></a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.drawing-prompt {
  margin: 0;
  font-size: clamp(1.65rem, 4.1vh, 2.5rem);
  line-height: 1;
}

.can-draw {
  touch-action: none;
  cursor: crosshair;
}

.is-erasing {
  cursor: cell;
}

.editor-tools {
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 6fr);
  gap: var(--play-gap, 10px) clamp(12px, 2vw, 28px);
}

.drawing-colors {
  display: grid;
  gap: 0;
  justify-items: center;
  align-items: center;
}

.presets { grid-template-columns: repeat(7, minmax(0, 1fr)); }
.favorites {
  grid-template-columns: repeat(12, minmax(0, 1fr));
  grid-auto-rows: var(--play-button-height, 44px);
  max-block-size: var(--play-button-height, 44px);
  overflow: auto;
}

.drawing-colors button, .empty-swatch, .custom-picker {
  width: min(100%, 44px);
  height: var(--play-button-height, 44px);
}

.drawing-colors button {
  border: 0;
  border-radius: 50%;
  background: transparent;
  padding: 5px;
  cursor: pointer;
}

.drawing-colors button::before {
  display: block;
  width: min(100%, calc(var(--play-button-height, 44px) - 10px));
  aspect-ratio: 1;
  margin-inline: auto;
  border-radius: 50%;
  background: var(--swatch);
  content: '';
}

.brush-tools, .brush-sizes, .editor-actions {
  display: grid;
  align-items: center;
  gap: 6px;
}

.brush-tools { grid-template-columns: minmax(0, 4fr) minmax(0, 1.25fr) minmax(0, 1.15fr); }
.brush-sizes { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
.editor-actions {
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr) minmax(0, 1.25fr) repeat(2, var(--play-button-height, 44px));
}
.editor-tools .canvas-button { padding-inline: 4px; }

.brush-sizes .canvas-button {
  display: grid;
  place-items: center;
}

.brush-sizes span {
  aspect-ratio: 1;
  border-radius: 50%;
  background: currentColor;
}

.empty-swatch { display: grid; place-items: center; }
.empty-swatch::before {
  content: '';
  width: min(74%, calc(var(--play-button-height, 44px) - 10px));
  aspect-ratio: 1;
  border: 1px dashed var(--control-line);
  border-radius: 50%;
  background: var(--background);
}

.custom-picker {
  display: grid;
  position: relative;
  place-items: center;
  border-radius: 50%;
}

.custom-picker span {
  display: grid;
  place-items: center;
  width: min(82%, calc(var(--play-button-height, 44px) - 10px));
  aspect-ratio: 1;
  border: 1px solid var(--control-line);
  border-radius: 50%;
  background: var(--surface);
  color: var(--ink);
  font-size: 1.25rem;
  font-weight: 800;
  line-height: 1;
}

.custom-picker.is-selected span { border: 2px solid var(--picked); }
.custom-picker:focus-within { outline: 3px solid var(--blue); outline-offset: 2px; }
.custom-picker input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

@media (max-width: 900px) {
  .editor-tools { grid-template-columns: minmax(0, 1fr); }
}

@media (max-width: 530px) {
  .favorites {
    grid-template-columns: repeat(6, minmax(0, 1fr));
    max-block-size: calc(2 * var(--play-button-height, 44px));
  }
  .editor-tools .canvas-button { font-size: .88rem; }
}

@media (min-width: 640px) and (max-height: 500px) {
  .editor-tools { grid-template-columns: minmax(0, 4fr) minmax(0, 6fr); }
}
</style>
