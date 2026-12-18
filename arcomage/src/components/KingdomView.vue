<script setup lang="ts">
import { computed } from 'vue'
import type { Kingdom } from '../game.ts'
const props = defineProps<{ kingdom: Kingdom; target: number; rival?: boolean }>()
const top = computed(() => 166 - Math.min(props.target, props.kingdom.tower) / props.target * 120)
const wallTop = computed(() => 170 - Math.min(60, props.kingdom.wall) / 60 * 58)
</script>

<template>
  <section class="kingdom" :class="{ rival }" :aria-label="rival ? 'Rival kingdom' : 'Your kingdom'">
    <div class="kingdom-label">{{ rival ? 'Rival' : 'You' }}</div>
    <svg class="castle" viewBox="0 0 180 190" aria-hidden="true">
      <path d="M8 176H172M20 181h140" fill="none" stroke="currentColor" opacity=".2" />
      <g class="spire-structure" fill="currentColor">
        <path :d="`M65 170V${top}h50v${170 - top}Z`" opacity=".85" />
        <path :d="`M60 ${top}l30-28 30 28Z`" />
        <path :d="`M90 ${top - 28}v-18h20l-6 6 6 6H91`" fill="none" stroke="currentColor" stroke-width="1.4" />
        <path :d="`M77 ${top + 13}h5v10h-5Zm21 0h5v10h-5Z`" fill="var(--paper)" opacity=".7" />
        <path :d="`M84 169v-19a6 6 0 0 1 12 0v19Z`" fill="var(--paper)" />
        <path :d="`M31 171V${wallTop}h12v-7h8v7h12v-7h8v7h12v${171 - wallTop}H31Zm66 0V${wallTop}h12v-7h8v7h12v-7h8v7h12v${171 - wallTop}Z`" opacity=".5" />
        <path :d="`M31 ${wallTop + 9}h52m14 0h52`" fill="none" stroke="var(--paper)" opacity=".5" />
      </g>
    </svg>
    <div class="kingdom-stats">
      <div><span>Tower</span><strong>{{ kingdom.tower }}<small>/ {{ target }}</small></strong></div>
      <div><span>Wall</span><strong>{{ kingdom.wall }}</strong></div>
    </div>
  </section>
</template>

