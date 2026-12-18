<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Drawing } from '../../shared/game.ts'
import { api, gamePath } from '../api.ts'
import { paintDrawing, resizePaper } from './drawing.ts'

const props = defineProps<{ gameId: string; round: number }>()
const canvas = ref<HTMLCanvasElement>()
const unavailable = ref(false)
let drawing: Drawing | undefined
let resizeObserver: ResizeObserver | undefined
let intersectionObserver: IntersectionObserver | undefined

function paint() {
  if (!drawing || !canvas.value) return
  resizePaper(canvas.value)
  paintDrawing(canvas.value, drawing)
}

async function load() {
  intersectionObserver?.disconnect()
  try {
    const preview = await api<{ drawing: Drawing }>(`${gamePath(props.gameId)}/gallery/${props.round}`)
    if (!canvas.value) return
    drawing = preview.drawing
    resizeObserver = new ResizeObserver(paint)
    resizeObserver.observe(canvas.value)
    paint()
  } catch {
    unavailable.value = true
  }
}

onMounted(() => {
  if (!canvas.value) return
  intersectionObserver = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) void load()
  }, { rootMargin: '120px' })
  intersectionObserver.observe(canvas.value)
})

onBeforeUnmount(() => {
  intersectionObserver?.disconnect()
  resizeObserver?.disconnect()
})
</script>

<template>
  <div v-if="unavailable" class="thumbnail unavailable">Preview unavailable</div>
  <canvas v-else ref="canvas" class="thumbnail" aria-hidden="true" />
</template>

<style scoped>
.thumbnail { display: block; width: 100%; aspect-ratio: 3 / 2; background: var(--drawing-paper, #fffdf7); }
.unavailable { display: grid; place-items: center; color: var(--muted); background: var(--surface); font-size: .85rem; }
</style>
