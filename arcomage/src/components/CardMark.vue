<script setup lang="ts">
defineProps<{ motif: 'wall' | 'tower' | 'spark' | 'sword' }>()
</script>

<template>
  <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <template v-if="motif === 'tower'">
      <path d="M16 40V20h16v20M13 20 24 6l11 14H13ZM12 40h24M21 40v-9h6v9M24 24v3M24 6V2h9l-3 3h-6" />
      <path d="M10 30H6m36 0h-4M8 20H4m40 0h-4" opacity=".4" />
    </template>
    <template v-else-if="motif === 'wall'">
      <path d="M6 39V14h7v7h7v-7h8v7h7v-7h7v25H6ZM6 29h36M15 21v8m18-8v8M24 29v10M6 35h9m18 0h9" />
      <path d="M4 43h40M16 7h16" opacity=".4" />
    </template>
    <template v-else-if="motif === 'sword'">
      <path d="m13 35 22-22 4-4-1 9-22 22M10 29l10 10M7 41l6-6M6 38l4 4M31 9l8 8" />
      <path d="m10 10 8 8m-5-8 5 5M29 30l9 9m-7-9 7 6" opacity=".4" />
    </template>
    <template v-else>
      <path d="m24 4 5 15 15 5-15 5-5 15-5-15L4 24l15-5 5-15Z" />
      <path d="m24 14 3 10-3 10-3-10 3-10ZM9 8l4 4m22 23 4 4M39 8l-4 4M13 35l-4 4" opacity=".5" />
    </template>
  </svg>
</template>

