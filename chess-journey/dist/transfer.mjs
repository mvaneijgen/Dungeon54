export const dungeonOrigin = 'https://dungeon54.gorgon-luma.ts.net'
export const gamePath = '/chess-journey/'
export const dungeonGame = dungeonOrigin + gamePath

export function legacySnapshot() {
  const state = {}
  for (const key of ['profile', 'training', 'chaos', 'journey', 'lesson', 'coached']) {
    const value = localStorage.getItem('knightwise.v1.' + key)
    if (value === null && ['journey', 'lesson', 'coached'].includes(key)) continue
    state[key] = value === null ? null : JSON.parse(value)
  }
  return state
}

export function moveToDungeon(state) {
  if (!Object.values(state).some(Boolean)) {
    location.assign(dungeonGame)
    return
  }

  // A top-level POST reaches the new origin even when browsers isolate tabs.
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = dungeonGame + 'api/transfer'
  const input = document.createElement('input')
  input.type = 'hidden'
  input.name = 'state'
  input.value = JSON.stringify(state)
  form.append(input)
  document.body.append(form)
  form.submit()
}

export function downloadSave(state) {
  const blob = new Blob([JSON.stringify({format:'knightwise-1', state})], {type:'application/json'})
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'knightwise-progress.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
