<script setup lang="ts">
import SuitIcon from '../components/SuitIcon.vue'
import { suitInfo } from '../game'
import type { Card } from './game'

defineProps<{ card?: Card }>()
</script>

<template>
  <span class="ff-card-art" :class="card?.faceUp ? 'face-' + card.suit : 'card-back'" aria-hidden="true">
    <template v-if="card?.faceUp">
      <svg class="etching" viewBox="0 0 100 140" preserveAspectRatio="none" fill="none">
        <path class="edge" d="M46 5H94V61M95 79v28M54 135H6V79M5 61V33" />
        <path d="M74 9h9l7 7v9M78 12h4l5 5v4M26 131h-9l-7-7v-9M22 128h-4l-5-5v-4" />
        <path class="edge" d="m50 35 24 35-24 35-24-35z M50 40l20 30-20 30-20-30z" />
        <path d="m50 31 2 3-2 3-2-3z M50 103l2 3-2 3-2-3z M20 70h5m50 0h5" />
      </svg>
      <SuitIcon class="suit-emblem" :suit="card.suit" />
      <span class="corner upper"><b>{{ card.rank }}</b><i>{{ suitInfo[card.suit].symbol }}</i></span>
      <span class="corner lower"><b>{{ card.rank }}</b><i>{{ suitInfo[card.suit].symbol }}</i></span>
    </template>
    <svg v-else class="back-engraving" viewBox="0 0 100 140" preserveAspectRatio="none" fill="none">
      <path class="frame" d="M4 4h92v132H4z M7 7h86v126H7z M9 17l8-8h66l8 8v106l-8 8H17l-8-8z" />
      <path class="filigree" d="m10 10 80 120m0-120L10 130 M10 29l21-19m59 19L69 10M10 111l21 19m59-19-21 19 M10 48l37-38m43 38L53 10M10 92l37 38m43-38-37 38 M10 17l35 38m45-38L55 55M10 123l35-38m45 38L55 85" />
      <path class="crest" d="m50 13 35 57-35 57-35-57z" />
      <path class="frame" d="m50 18 31 52-31 52-31-52z M50 25l26 45-26 45-26-45z M50 34l20 36-20 36-20-36z" />
      <path class="sigil" d="m50 46 13 24-13 24-13-24z" />
      <path class="facet" d="m50 51 9 19-9 19 3-19z" />
      <path class="sigil" d="m50 9 2 3-2 3-2-3z M50 125l2 3-2 3-2-3z" />
    </svg>
  </span>
</template>

<style scoped>
.ff-card-art {
  --ink: #c7b180;
  --edge: #776746;
  --surface: #2a251b;
  --shadow: #181711;
  position: relative;
  display: block;
  container-type: inline-size;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--edge);
  border-radius: inherit;
  color: var(--ink);
  background: linear-gradient(145deg, var(--surface), var(--shadow));
  box-shadow: inset 0 0 0 1px #ffffff08, inset 0 -2px 9px #0003;
  user-select: none;
  pointer-events: none;
}
.face-spades {
  --ink: #c0c9cf;
  --edge: #5e696f;
  --surface: #252b2c;
  --shadow: #12191a;
}
.face-hearts {
  --ink: #da9987;
  --edge: #80594e;
  --surface: #392621;
  --shadow: #201713;
}
.face-diamonds {
  --ink: #b7c397;
  --edge: #647150;
  --surface: #2a3224;
  --shadow: #161d15;
}
.etching, .back-engraving { position: absolute; inset: 0; width: 100%; height: 100%; }
.etching { stroke: currentColor; stroke-width: .65; opacity: .5; }
.etching .edge { opacity: .55; stroke-width: .55; }
.suit-emblem { position: absolute; left: 35%; top: 31%; width: 30%; height: 38%; }
.corner {
  position: absolute;
  display: flex;
  align-items: center;
  gap: .12em;
  font: 600 clamp(11px, 21cqw, 26px)/1 Georgia, serif;
  letter-spacing: -.06em;
  font-variant-numeric: lining-nums;
}
.corner b, .corner i { font: inherit; }
.corner i { font-size: .58em; }
.upper { top: 3.5%; left: 6%; }
.lower { bottom: 3.5%; right: 6%; transform: rotate(180deg); }
.card-back {
  color: #af9b65;
  border-color: #6c7353;
  background-color: #1c2d23;
  background-image:
    repeating-linear-gradient(45deg, transparent 0 3px, #b3ae7420 3px 4px),
    repeating-linear-gradient(-45deg, transparent 0 4px, #b3ae7412 4px 5px);
}
.back-engraving { stroke: currentColor; stroke-width: .8; }
.back-engraving .frame { opacity: .8; }
.filigree { stroke: #8a9874; stroke-width: .6; opacity: .68; }
.crest { fill: #223126; }
.sigil { fill: #9f905c; }
.facet { fill: #414c39; stroke: none; }
@container (max-width: 55px) {
  .corner { font-size: clamp(11px, 25cqw, 14px); gap: .05em; }
  .upper { top: 2%; left: 5%; }
  .lower { bottom: 2%; right: 5%; }
}
</style>
