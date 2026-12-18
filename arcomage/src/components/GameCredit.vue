<template>
  <component
    :is="'maker-credit'"
    project="Spire &amp; Stone"
    reason="I wanted to play a quick Arcomage duel in a browser. The design challenge was fitting two kingdoms, six resources and a hand of cards on a phone."
  >
    <a href="https://mvaneijgen.nl/">About the maker</a>
  </component>
</template>

<style scoped>
maker-credit {
  display: flex;
  margin-top: 12px;
  --credit-panel: var(--surface);
  --credit-text: var(--ink);
  --credit-accent: var(--accent);
}
footer > maker-credit { justify-content: center; }
a { color: var(--accent); }
</style>
