const search = document.querySelector('search')
const input = search.querySelector('input')
const favorites = document.querySelector('#favorites')
const status = search.querySelector('[role=status]')
const empty = document.querySelector('#empty')
const storage = document.querySelector('#storage')
const groups = [...document.querySelectorAll('section')]
const items = [...document.querySelectorAll('li')]
const key = 'shelf.krazydad.favorites'
const saved = new Set()

function temporaryFavorites() {
  storage.textContent = 'Browser storage unavailable. Favorites last until you leave this page.'
}

try {
  const values = JSON.parse(localStorage.getItem(key))
  if (Array.isArray(values)) values.forEach(path => saved.add(path))
} catch {
  temporaryFavorites()
}

function filter() {
  const terms = input.value.toLowerCase().trim().split(/\s+/)
  const onlySaved = favorites.getAttribute('aria-pressed') === 'true'
  let count = 0

  for (const group of groups) {
    const category = group.querySelector('h2').textContent.toLowerCase()
    for (const item of group.querySelectorAll('li')) {
      const link = item.querySelector('a')
      const text = category + ' ' + link.textContent.toLowerCase()
      item.hidden = (onlySaved && !saved.has(link.pathname)) || !terms.every(term => text.includes(term))
      if (!item.hidden) count++
    }
    group.hidden = !group.querySelector('li:not([hidden])')
  }

  status.textContent = count + (count === 1 ? ' puzzle' : ' puzzles')
  empty.hidden = count > 0
  empty.textContent = onlySaved && saved.size === 0
    ? 'No favorites yet. Turn off Favorites and tap the star beside a puzzle.'
    : 'No matches. Try another name or clear the search.'
}

for (const item of items) {
  const link = item.querySelector('a')
  const button = document.createElement('button')
  button.type = 'button'
  button.append(favorites.querySelector('svg').cloneNode(true))
  button.setAttribute('aria-label', 'Favorite ' + link.textContent)
  button.setAttribute('aria-pressed', String(saved.has(link.pathname)))
  button.addEventListener('click', () => {
    const path = link.pathname
    if (saved.has(path)) saved.delete(path)
    else saved.add(path)
    button.setAttribute('aria-pressed', String(saved.has(path)))
    try {
      localStorage.setItem(key, JSON.stringify([...saved]))
    } catch {
      temporaryFavorites()
    }
    filter()
    if (item.hidden) favorites.focus()
  })
  item.append(button)
}

function showResults() {
  filter()
  const header = document.querySelector('header')
  if (header.getBoundingClientRect().bottom < 0) window.scrollTo(0, header.offsetTop + header.offsetHeight)
}

favorites.addEventListener('click', () => {
  favorites.setAttribute('aria-pressed', String(favorites.getAttribute('aria-pressed') !== 'true'))
  showResults()
})
input.addEventListener('input', showResults)
filter()
search.hidden = storage.hidden = false
