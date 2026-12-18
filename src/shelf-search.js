const search = document.querySelector('.shelf-search')
const input = document.getElementById('game-search')
const count = document.getElementById('game-count')
const empty = document.getElementById('game-search-empty')
const games = Array.from(document.querySelectorAll('#games .game'), (card) => ({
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
  empty.hidden = visible > 0
}

input.addEventListener('input', filterGames)
filterGames()
search.hidden = false
