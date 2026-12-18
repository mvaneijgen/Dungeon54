<script setup lang="ts">
import { onBeforeUnmount, reactive, watch } from 'vue'
import { gsap } from 'gsap'

const props = defineProps<{ value: number }>()
const display = reactive({ value: props.value })
let tween: gsap.core.Tween | undefined

watch(() => props.value, value => {
  tween?.kill()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    display.value = value
    return
  }
  tween = gsap.to(display, { value, duration: 0.45, ease: 'power2.out' })
})
onBeforeUnmount(() => tween?.kill())
</script>

<template>
  <span class="animated-number" :aria-label="String(value)"><span aria-hidden="true">{{ Math.round(display.value) }}</span></span>
</template>

<style scoped>
.animated-number { font-variant-numeric: tabular-nums; }
</style>
