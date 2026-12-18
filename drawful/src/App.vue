<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { Drawing, GameMode, GameSummary, GameView, RoundDetail } from '../shared/game.ts'
import { api, base, gameHref, gamePath } from './api.ts'
import ColorSettings from './components/ColorSettings.vue'
import GameCredit from './components/GameCredit.vue'
import DrawingEditor from './components/DrawingEditor.vue'
import DrawingReplay from './components/DrawingReplay.vue'
import HomeGallery from './components/HomeGallery.vue'
import SolveConfetti from './components/SolveConfetti.vue'

const query = new URLSearchParams(window.location.search)
const gameId = query.get('game')
const colorSettings = !gameId && query.get('settings') === 'colors'
const requestedRound = Number(query.get('round'))
const games = shallowRef<GameSummary[]>([])
const game = shallowRef<GameView>()
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const prompt = ref('')
const drawingBack = ref(false)
const openedGuessRound = ref<number>()
const showShare = ref(false)
const played = ref(false)
const replay = ref<InstanceType<typeof DrawingReplay>>()
const slots = ref<Array<number | null>>([])
const wrong = ref(false)
const selectedRound = ref(requestedRound || undefined)
const roundDetail = shallowRef<RoundDetail>()
const settingsDialog = ref<HTMLDialogElement>()
const settingsOpen = ref(false)
const settingsColors = shallowRef<string[]>()
const resultDrawing = shallowRef<{ round: number; drawing: Drawing }>()
const resultError = ref('')
const sentDrawing = shallowRef<Drawing>()
const sentDrawingError = ref('')
const celebrating = ref(false)
const linkInput = ref<HTMLInputElement>()
const copyStatus = ref('')

const status: Record<GameMode, string> = {
  draw: 'Your turn to draw',
  guess: 'Your turn to guess',
  waiting: 'Waiting for your friend to guess',
  result: 'Your friend can draw next',
  invite: 'Invitation',
}

const latestRound = computed(() => game.value?.history[0])
const displayedRound = computed(() => game.value?.history.find(round => round.round === selectedRound.value) ?? latestRound.value)
const canGuess = computed(() => game.value?.mode === 'guess' || game.value?.mode === 'invite')
const guessing = computed(() => canGuess.value && (!latestRound.value || openedGuessRound.value === game.value?.round))
const sharing = computed(() => game.value?.mode === 'waiting' && (showShare.value || !latestRound.value || selectedRound.value === game.value.round))
const showingResult = computed(() => !!displayedRound.value && !guessing.value && !sharing.value && !drawingBack.value)
const playing = computed(() => !!prompt.value || guessing.value)
const canvasMode = computed(() => playing.value || showingResult.value)
const drawingOnScreen = computed(() => {
  if (!showingResult.value) return game.value?.challenge?.drawing
  const saved = resultDrawing.value
  return saved?.round === displayedRound.value?.round ? saved?.drawing : undefined
})
const displayedGuesses = computed(() => roundDetail.value?.round === displayedRound.value?.round ? roundDetail.value?.guesses : undefined)
const solveTime = computed(() => {
  const time = displayedRound.value?.solvedAt
  if (time == null) return ''
  const seconds = Math.floor(time / 1000)
  return seconds < 60 ? `${(time / 1000).toFixed(1)}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
})
const canSubmit = computed(() => slots.value.length > 0 && slots.value.every(tile => tile !== null))
const shareLink = computed(() => new URL(gameHref(gameId ?? ''), window.location.origin).href)

let refreshTimer: number | undefined
let confettiTimer: number | undefined
let refreshing = false
let revision = 0

function errorText(reason: unknown) {
  return reason instanceof Error ? reason.message : 'Something went wrong. Try again.'
}

function applyGame(next: GameView) {
  const claimedSeat = game.value?.mode === 'invite' && next.mode === 'guess'
  if (game.value?.round !== next.round || (game.value?.mode !== next.mode && !claimedSeat)) {
    prompt.value = ''
    drawingBack.value = false
    showShare.value = false
    played.value = false
    wrong.value = false
    copyStatus.value = ''
    slots.value = Array.from({ length: next.challenge?.wordLength ?? 0 }, () => null)
  }
  game.value = next
}

async function refresh(quiet = false) {
  if (busy.value || refreshing) return
  refreshing = true
  const startRevision = revision
  try {
    if (gameId) {
      const next = await api<GameView>(gamePath(gameId))
      if (revision === startRevision) applyGame(next)
    } else {
      const next = await api<{ games: GameSummary[] }>('/games')
      if (revision === startRevision) games.value = next.games
    }
    if (revision === startRevision && !quiet) error.value = ''
  } catch (reason) {
    if (revision === startRevision && !quiet) error.value = errorText(reason)
  } finally {
    loading.value = false
    refreshing = false
  }
}

function checkForTurn() {
  if (document.hidden) return
  const mode = game.value?.mode
  if (!gameId || mode === 'waiting' || mode === 'result') void refresh(true)
}

async function perform<T>(work: () => Promise<T>, done: (value: T) => void) {
  if (busy.value) return
  busy.value = true
  revision++
  error.value = ''
  try {
    done(await work())
  } catch (reason) {
    error.value = errorText(reason)
  } finally {
    busy.value = false
  }
}

function startGame() {
  void perform(() => api<GameView>('/games', {}), next => window.location.assign(gameHref(next.id)))
}

function sendDrawing(drawing: Drawing) {
  const current = game.value
  if (!current || !prompt.value) return
  void perform(() => api<GameView>(`${gamePath(current.id)}/send`, {
    round: current.round,
    prompt: prompt.value,
    drawing,
  }), next => {
    applyGame(next)
    showShare.value = true
  })
}

function openNewDrawing() {
  openedGuessRound.value = game.value?.round
}

function addTile(tile: number) {
  const blank = slots.value.indexOf(null)
  if (busy.value || blank === -1 || slots.value.includes(tile)) return
  slots.value[blank] = tile
  wrong.value = false
}

function removeTile(blank: number) {
  slots.value[blank] = null
  wrong.value = false
}

function typeGuess(event: KeyboardEvent) {
  const challenge = game.value?.challenge
  if (!guessing.value || !played.value || !challenge || busy.value || settingsOpen.value) return
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select, dialog'))) return
  if (event.key === 'Backspace') {
    const index = slots.value.findLastIndex(tile => tile !== null)
    if (index >= 0) { event.preventDefault(); removeTile(index) }
  } else if (/^[a-z]$/i.test(event.key) && !event.repeat) {
    const index = challenge.letters.findIndex((letter, tile) => letter.toLowerCase() === event.key.toLowerCase() && !slots.value.includes(tile))
    if (index < 0 || canSubmit.value) return
    event.preventDefault()
    addTile(index)
    if (canSubmit.value) nextTick(() => document.querySelector<HTMLButtonElement>('.guess-form [type="submit"]')?.focus({ preventScroll: true }))
  }
}

function clearTiles() {
  slots.value.fill(null)
  wrong.value = false
}

function rememberDrawing(current: GameView) {
  if (current.challenge) resultDrawing.value = { round: current.round, drawing: current.challenge.drawing }
  selectedRound.value = undefined
}

function submitGuess() {
  const current = game.value
  if (!current || !canSubmit.value) return
  const tiles = slots.value.filter(tile => tile !== null)
  void perform(() => api<{ correct: boolean; game: GameView }>(`${gamePath(current.id)}/guess`, {
    round: current.round,
    tiles,
    replayTime: replay.value?.positionAtGuess(),
  }), result => {
    if (result.correct) {
      rememberDrawing(current)
      celebrating.value = true
      window.clearTimeout(confettiTimer)
      confettiTimer = window.setTimeout(() => { celebrating.value = false }, 2200)
    }
    applyGame(result.game)
    wrong.value = !result.correct
  })
}

function giveUp() {
  const current = game.value
  if (!current) return
  void perform(() => api<GameView>(`${gamePath(current.id)}/give-up`, { round: current.round }), next => {
    rememberDrawing(current)
    applyGame(next)
  })
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareLink.value)
    copyStatus.value = 'Link copied.'
  } catch {
    linkInput.value?.focus()
    linkInput.value?.select()
    copyStatus.value = 'Link selected. Copy it to share.'
  }
}

function openHistory(round: number) {
  selectedRound.value = round
  openedGuessRound.value = undefined
  showShare.value = false
  drawingBack.value = false
  window.scrollTo(0, 0)
}

async function loadResultDrawing(round: number) {
  if (!gameId || (roundDetail.value?.round === round && resultDrawing.value?.round === round)) return
  resultError.value = ''
  try {
    const detail = await api<RoundDetail>(`${gamePath(gameId)}/history/${round}`)
    if (displayedRound.value?.round !== round) return
    roundDetail.value = detail
    if (resultDrawing.value?.round !== round) resultDrawing.value = { round, drawing: detail.drawing }
  } catch (reason) {
    if (displayedRound.value?.round === round) resultError.value = errorText(reason)
  }
}

async function loadSentDrawing() {
  if (!gameId) return
  sentDrawingError.value = ''
  try {
    const { drawing } = await api<{ drawing: Drawing }>(`${gamePath(gameId)}/gallery/${requestedRound}`)
    sentDrawing.value = drawing
  } catch (reason) {
    sentDrawingError.value = errorText(reason)
  }
}

async function openSettings() {
  settingsOpen.value = true
  await nextTick()
  settingsDialog.value?.showModal()
}

watch(playing, active => {
  if (active) window.scrollTo(0, 0)
}, { flush: 'post' })

watch([showingResult, () => displayedRound.value?.round], ([visible, round]) => {
  if (visible && round !== undefined) void loadResultDrawing(round)
})

onMounted(async () => {
  window.addEventListener('keydown', typeGuess)
  if (colorSettings) return
  refreshTimer = window.setInterval(checkForTurn, 5000)
  window.addEventListener('focus', checkForTurn)
  await refresh()
  if (game.value?.mode === 'waiting' && game.value.round === requestedRound) void loadSentDrawing()
})

onUnmounted(() => {
  window.removeEventListener('keydown', typeGuess)
  window.clearInterval(refreshTimer)
  window.clearTimeout(confettiTimer)
  window.removeEventListener('focus', checkForTurn)
})
</script>

<template>
  <header v-if="!playing" class="site-header">
    <div class="frame header-inner">
      <a :href="base" class="brand">Drawful<span>.</span></a>
      <a v-if="gameId || colorSettings" :href="base" class="text-link">Home</a>
      <a v-else :href="`${base}?settings=colors`" class="text-link">Settings</a>
    </div>
  </header>

  <main class="frame main" :class="{ 'main-canvas': canvasMode, playing }">
    <p v-if="error" class="notice" role="alert">
      {{ error }}
      <button v-if="gameId && !game" type="button" class="text-link" @click="refresh()">Try again</button>
    </p>

    <ColorSettings v-if="colorSettings" />

    <template v-else-if="!gameId">
      <section class="hero">
        <div class="hero-copy">
          <h1>Draw a word.<br />Send it to a friend.</h1>
          <p>They watch your drawing unfold and guess it from 12 letters. Then it’s their turn to draw.</p>
          <button type="button" class="button primary" :disabled="busy || loading" @click="startGame">
            {{ busy ? 'Starting…' : 'Start a game' }}
          </button>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="sample-paper">
            <div class="kite-line"></div>
            <div class="kite-face"></div>
            <span class="spark spark-one"></span>
            <span class="spark spark-two"></span>
          </div>
          <div class="sample-letters"><span>K</span><span>I</span><span>T</span><span>E</span></div>
        </div>
      </section>

      <HomeGallery v-if="!loading" />

      <section class="home-games" aria-labelledby="games-title">
        <h2 id="games-title">My games</h2>
        <p v-if="loading" class="muted" role="status">Loading games…</p>
        <p v-else-if="!games.length" class="muted">Games you start or join on this browser will appear here.</p>
        <ul v-else class="game-list">
          <li v-for="item in games" :key="item.id">
            <a :href="gameHref(item.id)" class="game-row">
              <strong :class="{ 'turn-active': ['draw', 'guess'].includes(item.mode) }">{{ status[item.mode] }}</strong>
              <span aria-hidden="true">→</span>
            </a>
          </li>
        </ul>
      </section>
    </template>

    <p v-else-if="loading" class="muted" role="status">Opening game…</p>

    <template v-else-if="game">
      <div class="game-layout" :class="{ 'with-history': game.history.length }">
        <div class="game-stage">
          <section v-if="game.mode === 'draw' && (drawingBack || !latestRound)" class="panel" :class="{ 'play-editor': prompt }">
            <template v-if="!prompt">
              <h1>Pick a word</h1>
              <div class="prompts">
                <button v-for="word in game.prompts" :key="word" type="button" class="prompt" @click="prompt = word">
                  {{ word }}
                </button>
              </div>
            </template>
            <DrawingEditor
              v-else :key="game.round" :prompt="prompt" :busy="busy" :settings-colors="settingsColors"
              @send="sendDrawing" @settings="openSettings"
            />
          </section>

          <section v-else-if="sharing" class="panel centered">
            <h1>Drawing sent.</h1>
            <p>Share this link with your friend. Come back here to see how they did.</p>
            <div class="share-link">
              <input ref="linkInput" :value="shareLink" aria-label="Game link" readonly />
              <button type="button" class="button primary" @click="copyLink">Copy link</button>
            </div>
            <p v-if="copyStatus" class="feedback" role="status">{{ copyStatus }}</p>
            <DrawingReplay v-if="sentDrawing" class="sent-drawing" :drawing="sentDrawing" autoplay />
            <p v-else-if="sentDrawingError" role="alert">
              {{ sentDrawingError }} <button type="button" class="text-link" @click="loadSentDrawing">Try again</button>
            </p>
          </section>

          <section v-else-if="guessing || showingResult" class="panel guessing" :class="{ centered: showingResult, result: showingResult, 'play-guess': guessing }">
            <template v-if="showingResult && displayedRound">
              <h1>{{ displayedRound.outcome === 'solved' ? 'Solved!' : 'Gave up' }}</h1>
              <p>The answer was <strong class="answer">{{ displayedRound.answer }}</strong>.</p>
              <div v-if="canGuess || game.mode === 'draw' || game.mode === 'waiting'" class="result-actions">
                <button v-if="canGuess" type="button" class="button primary" @click="openNewDrawing">Guess new drawing</button>
                <button v-else-if="game.mode === 'draw'" type="button" class="button primary" @click="drawingBack = true">Draw back</button>
                <button v-else type="button" class="button secondary" @click="showShare = true">Share game link</button>
              </div>
            </template>
            <h1 v-else>Guess the drawing</h1>

            <DrawingReplay
              v-if="drawingOnScreen"
              ref="replay"
              :key="showingResult ? displayedRound?.round : game.round"
              :drawing="drawingOnScreen"
              :solved-at="showingResult ? displayedRound?.solvedAt : null"
              autoplay @play="played = true"
            >
              <template v-if="guessing" #controls>
                <button type="button" class="canvas-button play-nav" aria-label="Settings" title="Settings" @click="openSettings"><span aria-hidden="true">⚙︎</span></button>
                <a :href="base" class="canvas-button play-nav" aria-label="Home" title="Home"><span aria-hidden="true">⌂</span></a>
              </template>
              <form v-if="guessing && game.challenge && played" class="guess-form" @submit.prevent="submitGuess">
                <div class="letter-slots" aria-label="Your guess">
                  <button
                    v-for="(tile, index) in slots" :key="index" type="button" class="letter-slot"
                    :aria-label="tile === null ? `Slot ${index + 1}, empty` : `Remove ${game.challenge.letters[tile]} from slot ${index + 1}`"
                    :disabled="busy || tile === null" @click="removeTile(index)"
                  >{{ tile === null ? '' : game.challenge.letters[tile] }}</button>
                </div>
                <div class="letter-bank" aria-label="Available letters">
                  <button
                    v-for="(letter, index) in game.challenge.letters" :key="index" type="button" class="letter-tile"
                    :disabled="busy || slots.includes(index) || canSubmit" :class="{ used: slots.includes(index) }"
                    @click="addTile(index)"
                  >{{ letter }}</button>
                </div>
                <div class="guess-actions">
                  <button type="button" class="text-link" :disabled="busy" @click="giveUp">Give up</button>
                  <p class="feedback" :class="{ 'guess-hint': !wrong }" role="status">{{ wrong ? 'Try again.' : 'Type or tap letters.' }}</p>
                  <div>
                    <button type="button" class="button secondary" :disabled="busy || slots.every(tile => tile === null)" @click="clearTiles">Clear</button>
                    <button type="submit" class="button primary" :disabled="busy || !canSubmit">Submit</button>
                  </div>
                </div>
              </form>
            </DrawingReplay>
            <div v-if="showingResult && displayedRound" class="guess-result">
              <h2>{{ displayedRound.guessCount }} {{ displayedRound.guessCount === 1 ? 'guess' : 'guesses' }}</h2>
              <p v-if="solveTime" class="muted">Solved {{ solveTime }} into the replay</p>
              <ol v-if="displayedGuesses?.length" class="guess-history">
                <li
                  v-for="(guess, index) in displayedGuesses" :key="index"
                  :class="{ answer: displayedRound.outcome === 'solved' && index === displayedGuesses.length - 1 }"
                >{{ guess }}</li>
              </ol>
              <p v-if="resultError" role="alert">
                {{ resultError }} <button type="button" class="text-link" @click="loadResultDrawing(displayedRound.round)">Try again</button>
              </p>
              <p v-else-if="!displayedGuesses" class="muted" role="status">Loading result…</p>
            </div>
          </section>
        </div>

        <aside v-if="game.history.length" class="round-history" aria-labelledby="history-title">
          <h2 id="history-title">Game history</h2>
          <ul class="history-list">
            <li v-for="round in game.history" :key="round.round">
              <button
                type="button" class="history-row"
                :aria-current="showingResult && displayedRound?.round === round.round ? 'true' : undefined"
                @click="openHistory(round.round)"
              >
                <strong>{{ round.answer }}</strong>
                <span>{{ round.outcome === 'solved' ? 'Solved' : 'Gave up' }}</span>
              </button>
            </li>
          </ul>
        </aside>
      </div>
    </template>
    <footer><GameCredit /></footer>
  </main>
  <dialog v-if="settingsOpen" ref="settingsDialog" class="play-settings" aria-label="Favorite color settings" @close="settingsOpen = false">
    <div class="settings-dialog-actions"><button type="button" class="button secondary" autofocus @click="settingsDialog?.close()">Back to game</button></div>
    <ColorSettings @change="settingsColors = $event" />
    <GameCredit />
  </dialog>
  <SolveConfetti v-if="celebrating && showingResult" />
</template>

<style scoped>
.result-actions { margin-block: 10px 14px; }
.guess-result { width: max-content; max-width: 100%; margin: 18px auto 0; text-align: left; }
.guess-result h2 { margin-bottom: 4px; font-size: 1.1rem; }
.sent-drawing { margin-top: 20px; }
</style>
