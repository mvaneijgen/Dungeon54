<script setup lang="ts">
import type { Card } from './game'

defineProps<{ card: Card }>()
const marks = ['✳︎', '◆', '●']
</script>

<template>
  <span class="card-print" :class="'ink-' + card.color" aria-hidden="true">
    <span class="corner"><b>{{ card.value }}</b><span>{{ marks[card.color] }}</span></span>
    <span class="face-center" :class="{ 'long-number': card.value >= 1000 }">{{ card.value }}</span>
    <span class="card-footer"><i></i>{{ marks[card.color] }}<i></i></span>
  </span>
</template>
