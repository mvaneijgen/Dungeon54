<template>
  <component
    :is="'maker-credit'"
    project="Drawful"
    reason="I wanted to send a friend a sketch and let them see it take shape one stroke at a time. Half the fun is finding out which line gives the word away."
  >
    <a href="https://mvaneijgen.nl/">About the maker</a>
  </component>
</template>

<style scoped>
maker-credit {
  display: flex;
  margin-top: 24px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  --credit-panel: var(--paper);
  --credit-text: var(--ink);
  --credit-accent: var(--blue-text);
}
footer > maker-credit { justify-content: center; }
a { color: var(--blue-text); }
</style>
