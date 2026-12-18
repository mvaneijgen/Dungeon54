<script setup lang="ts">
import { computed, ref } from 'vue'
import { favoriteSlotCount, loadFavoriteColors, saveFavoriteColors } from './favorite-colors.ts'

const emit = defineEmits<{ change: [colors: string[]] }>()

const initialColor = '#a879eb'
const colors = ref(loadFavoriteColors())
const slots = computed(() => Array.from({ length: favoriteSlotCount(colors.value.length) }, (_, index): string | undefined => colors.value[index]))
const duplicateSlot = ref<number>()

function saveColors() {
  const palette = [...colors.value]
  saveFavoriteColors(palette)
  emit('change', palette)
}

function chooseColor(index: number, event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const chosen = input.value.toLowerCase()
  const previous = colors.value[index]
  duplicateSlot.value = undefined
  if (chosen === previous) return
  if (colors.value.includes(chosen)) {
    input.value = previous ?? initialColor
    duplicateSlot.value = index
    return
  }

  if (previous) colors.value[index] = chosen
  else {
    if (index !== colors.value.length) input.value = initialColor
    colors.value.push(chosen)
  }
  saveColors()
}

function removeColor(index: number, event: MouseEvent) {
  const button = event.currentTarget as HTMLButtonElement
  colors.value.splice(index, 1)
  duplicateSlot.value = undefined
  saveColors()
  button.closest('.favorite-slot')?.querySelector('input')?.focus()
}
</script>

<template>
  <section class="colors-settings" aria-labelledby="colors-title">
    <h1 id="colors-title">Favorite colors</h1>
    <p class="muted settings-intro">Choose the colors you want in your drawing toolbar on this browser.</p>
    <ul class="color-slot-grid" aria-label="Favorite color slots">
      <li v-for="(color, index) in slots" :key="index" class="favorite-slot">
        <label class="color-swatch" :class="{ empty: !color }" :style="{ '--favorite-color': color }">
          <input
            type="color"
            :value="color ?? initialColor"
            :aria-label="color ? `Edit favorite color ${color}` : `Add favorite color in slot ${index + 1}`"
            @change="chooseColor(index, $event)"
          />
          <span v-if="!color" aria-hidden="true">+</span>
        </label>
        <div v-if="color" class="swatch-caption">
          <span>{{ color }}</span>
          <button type="button" class="text-link" :aria-label="`Remove favorite color ${color}`" @click="removeColor(index, $event)">Remove</button>
        </div>
        <span v-else class="empty-caption" aria-hidden="true">Add color</span>
        <p v-if="duplicateSlot === index" class="duplicate-color" role="alert">Already saved.</p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.settings-intro {
  margin: .75rem 0 1.25rem;
}

.color-slot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 110px), 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.favorite-slot {
  display: grid;
  align-content: start;
  gap: 5px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--paper);
}

.color-swatch {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 52px;
  border-radius: 7px;
  background: var(--favorite-color);
}

.color-swatch.empty {
  border: 1px dashed var(--control-line);
  background: var(--surface);
  color: var(--blue-text);
  font-size: 1.35rem;
}

.color-swatch:focus-within {
  outline: 3px solid var(--blue);
  outline-offset: 2px;
}

.color-swatch input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.swatch-caption {
  display: grid;
  justify-items: start;
  color: var(--muted);
}

.swatch-caption button,
.empty-caption,
.duplicate-color {
  font-size: .85rem;
}

.empty-caption {
  color: var(--muted);
}

.duplicate-color {
  color: var(--danger);
}
</style>
