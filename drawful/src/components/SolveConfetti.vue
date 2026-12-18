<script setup lang="ts">
const colors = ['#ffca54', '#ff7e9b', '#8ea4ff', '#7decc0', '#ffdce8']
</script>

<template>
  <div class="confetti" aria-hidden="true">
    <span
      v-for="number in 32" :key="number"
      :style="{
        '--left': `${(number * 37) % 100}%`,
        '--color': colors[number % colors.length],
        '--drift': `${(number % 2 ? 1 : -1) * (20 + (number * 13) % 95)}px`,
        '--delay': `${(number * 37) % 380}ms`,
        '--angle': `${number % 2 ? 540 : -460}deg`,
      }"
    ></span>
  </div>
</template>

<style scoped>
.confetti { position: fixed; inset: 0; z-index: 10; overflow: hidden; pointer-events: none; }
.confetti span {
  position: absolute;
  top: -14px;
  left: var(--left);
  width: 8px;
  height: 13px;
  border-radius: 2px;
  background: var(--color);
  animation: flutter 1750ms cubic-bezier(.23, .63, .72, 1) var(--delay) both;
}
.confetti span:nth-child(3n) { width: 7px; height: 7px; border-radius: 50%; }
@keyframes flutter {
  0% { opacity: 0; transform: translate3d(0, 0, 0) rotate(0); }
  10%, 78% { opacity: 1; }
  100% { opacity: 0; transform: translate3d(var(--drift), 82vh, 0) rotate(var(--angle)); }
}
@media (prefers-reduced-motion: reduce) { .confetti { display: none; } }
</style>
