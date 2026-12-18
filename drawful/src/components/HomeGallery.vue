<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { GalleryEntry, GalleryPage } from '../../shared/game.ts'
import { api, gameHref } from '../api.ts'
import DrawingThumbnail from './DrawingThumbnail.vue'

const drawings = ref<GalleryEntry[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const error = ref('')

async function load() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const before = nextCursor.value === null ? '' : `?before=${nextCursor.value}`
    const page = await api<GalleryPage>(`/gallery${before}`)
    drawings.value.push(...page.drawings)
    nextCursor.value = page.nextCursor
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : 'Could not load drawings.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="home-gallery" aria-labelledby="gallery-title">
    <h2 id="gallery-title">All drawings</h2>
    <ul v-if="drawings.length" class="gallery-grid">
      <li v-for="entry in drawings" :key="`${entry.gameId}:${entry.round}`">
        <a :href="gameHref(entry.gameId, entry.canPreview ? entry.round : undefined)" class="gallery-card">
          <DrawingThumbnail v-if="entry.canPreview" :game-id="entry.gameId" :round="entry.round" />
          <div v-else class="gallery-hidden">Ready to guess</div>
          <div class="gallery-label">
            <strong>{{ entry.answer || 'Mystery drawing' }}</strong>
            <small v-if="entry.canPreview">{{ entry.outcome === 'solved' ? 'Solved' : entry.outcome === 'gave-up' ? 'Gave up' : 'Waiting for your friend' }}</small>
          </div>
        </a>
      </li>
    </ul>
    <p v-if="error" class="muted" role="alert">{{ error }}</p>
    <p v-else-if="loading && !drawings.length" class="muted" role="status">Loading drawings…</p>
    <p v-else-if="!drawings.length" class="muted">Drawings from your games will appear here.</p>
    <button v-if="error || nextCursor !== null" type="button" class="button secondary" :disabled="loading" @click="load">
      {{ loading ? 'Loading…' : error ? 'Try again' : 'Load more drawings' }}
    </button>
  </section>
</template>

<style scoped>
.home-gallery { margin-top: 32px; }
.home-gallery h2 { margin-bottom: 14px; }
.home-gallery .button, .gallery-grid + p { margin-top: 12px; }
.gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 162px), 1fr)); gap: 10px; list-style: none; margin: 0; padding: 0; }
.gallery-card { display: block; overflow: hidden; border: 1px solid var(--line); border-radius: 12px; background: var(--paper); text-decoration: none; }
.gallery-card:hover { border-color: var(--blue); }
.gallery-hidden { display: grid; place-items: center; aspect-ratio: 3 / 2; color: var(--blue-text); background: var(--surface); font-size: .85rem; }
.gallery-label { padding: .7rem .8rem; }
.gallery-label strong { display: block; }
.gallery-label strong::first-letter { text-transform: uppercase; }
.gallery-label small { color: var(--muted); font-size: .75rem; }
</style>
