const search = document.querySelector('.shelf-search')
const input = document.getElementById('game-search')
const count = document.getElementById('game-count')
const empty = document.getElementById('game-search-empty')
const more = document.querySelector('.more-card')
const directoryText = more.textContent.toLowerCase() + ' sudoku logic numbers mysteries breinbreker rekenpuzzel cryptarithm peter de vlieger pdf pen and paper ereader e-reader e-ink boox workworkwork lok abdec lineon nightwalk keyplay clues by sam thinky games'
const games = Array.from(document.querySelectorAll('#games .game:not(.more-card)'), (card) => ({
  card,
  text: card.textContent.toLowerCase(),
}))

function filterGames() {
  const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
  let visible = 0

  for (const { card, text } of games) {
    const matches = terms.every((term) => text.includes(term))
    card.hidden = !matches
    visible += Number(matches)
  }

  count.textContent = terms.length ? `${visible} of ${games.length} games` : `${games.length} browser games`
  more.hidden = !terms.every(term => directoryText.includes(term))
  if (!visible && !more.hidden) count.textContent = 'More puzzle games'
  empty.hidden = visible > 0 || !more.hidden
}

input.addEventListener('input', filterGames)
filterGames()
search.hidden = false
