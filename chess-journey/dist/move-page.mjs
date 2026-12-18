import { legacySnapshot, moveToDungeon, downloadSave } from './transfer.mjs?v=path-1'

const summary = document.querySelector('#save-summary')
const visit = document.querySelector('#continue')
const backup = document.querySelector('#backup')

try {
  const state = legacySnapshot()
  if (Object.values(state).some(Boolean)) {
    const puzzles = state.profile?.solved?.length || 0
    const moves = state.profile?.moves || 0
    const boards = [state.training,state.chaos,state.journey,state.lesson,state.coached].filter(Boolean).length
    summary.textContent = 'On this browser · ' + moves + ' reviewed moves · ' + puzzles + ' solved puzzles · ' + boards + ' saved boards'
    visit.textContent = 'Move my progress to Dungeon54'
    visit.addEventListener('click', event => {
      event.preventDefault()
      moveToDungeon(legacySnapshot())
    })
    backup.hidden = false
    backup.addEventListener('click', () => downloadSave(legacySnapshot()))
  } else {
    summary.textContent = 'This browser has no earlier Knightwise save. Dungeon54 will open your server progress.'
  }
} catch {
  summary.textContent = 'Earlier browser storage could not be read. You can still open your Dungeon54 save.'
}
