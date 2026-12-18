<script setup lang="ts">
defineProps<{ monsters: number; rooms: number }>()
</script>

<template>
  <div class="victory">
    <div class="victory-sparks" aria-hidden="true">
      <span v-for="spark in 20" :key="spark" :style="{ '--i': spark }">{{ ['♦', '✦', '♠', '♥'][spark % 4] }}</span>
    </div>
    <svg class="victory-trophy" viewBox="0 0 180 160" aria-hidden="true">
      <circle cx="90" cy="72" r="61" fill="#d3b367" opacity=".08" />
      <path d="M56 40H30V55Q30 86 65 88M124 40H150V55Q150 86 115 88" fill="none" stroke="#b89550" stroke-width="8" />
      <path d="M53 28H127L121 76Q116 99 96 104V125H117V139H63V125H84V104Q64 99 59 76Z" fill="#d7b86e" />
      <path d="M90 44 106 66 90 88 74 66Z" fill="#20372c" />
      <path d="m39 12 3 8 8 3-8 3-3 8-3-8-8-3 8-3ZM143 97l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#e8d49b" />
      <path d="M51 148H129" stroke="#b89550" stroke-width="3" stroke-linecap="round" />
    </svg>
    <div class="victory-copy">
      <p class="victory-eyebrow">Every monster. Every joker.</p>
      <h3>Dungeon cleared!</h3>
      <p>The jokers have left the building.</p>
    </div>
    <div class="victory-score"><span><strong>{{ monsters }}</strong> monsters defeated</span><span><strong>{{ rooms }}</strong> rooms explored</span></div>
  </div>
</template>

<style scoped>
.victory { position: relative; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: clamp(8px, 2vh, 20px); text-align: center; overflow: hidden; isolation: isolate; }
.victory-trophy { flex-shrink: 1; min-height: 40px; width: clamp(90px, 24vh, 210px); max-height: 42%; filter: drop-shadow(0 0 28px #d7b86e25); animation: trophy-arrive .6s cubic-bezier(.2, 1.5, .4, 1) both; }
.victory-copy, .victory-score { z-index: 1; }
.victory-eyebrow { color: #c4b17c; font-size: 9px; text-transform: uppercase; letter-spacing: 2px; }
h3 { margin: 7px 0; font-family: 'Libre Caslon Display', Georgia, serif; font-size: clamp(28px, 5vw, 52px); font-weight: 400; color: #f2dfac; }
.victory-copy > p:last-child { font-size: 12px; color: #abbca6; }
.victory-score { display: flex; gap: 26px; font-size: 10px; color: #aabb9c; }
.victory-score strong { display: block; font-size: 25px; font-weight: 400; color: #e3cd92; }
.victory-sparks { position: absolute; inset: 0; pointer-events: none; z-index: -1; }
.victory-sparks span { position: absolute; left: calc(var(--i) * 4.7%); top: -24px; color: #d8bc77; font-size: 15px; animation: victory-confetti 2.8s ease-out both; animation-delay: calc(var(--i) * 35ms); }
.victory-sparks span:nth-child(3n) { color: #b37c88; }
.victory-sparks span:nth-child(3n + 1) { color: #9eaf81; }
@keyframes trophy-arrive { from { opacity: 0; transform: scale(.6) rotate(-12deg); } to { opacity: 1; transform: scale(1) rotate(0); } }
@keyframes victory-confetti { 0% { opacity: 0; transform: translateY(0) rotate(0); } 15% { opacity: 1; } 100% { opacity: 0; transform: translateY(50vh) rotate(220deg); } }
@media (max-height: 520px) { .victory { gap: 5px; } .victory-trophy { max-height: 30%; } h3 { font-size: 28px; margin: 2px 0; } .victory-score strong { display: inline; font-size: 16px; margin-right: 3px; } .victory-eyebrow { display: none; } }
@media (prefers-reduced-motion: reduce) { .victory-trophy, .victory-sparks span { animation: none; } .victory-sparks { display: none; } }
</style>
