<script setup lang="ts">
defineProps<{ project: string; reason: string }>()
</script>

<template>
  <component :is="'maker-credit'" :project="project" :reason="reason" @keydown.esc.stop>
    <a href="https://mvaneijgen.nl/">About the maker</a>
  </component>
</template>

<style scoped>
maker-credit {
  display: flex;
  margin-top: 16px;
  padding-top: 10px;
  border-top: 1px solid var(--rule, var(--line));
  --credit-panel: var(--panel, #0d130f);
  --credit-text: var(--cream, var(--paper));
  --credit-accent: var(--gold, var(--brass, #b6d59f));
}
footer > maker-credit {
  justify-content: center;
  margin-top: 0;
  padding-top: 0;
  border: 0;
}
a { color: inherit; }
</style>
