const search = document.querySelector('search')
const input = search.querySelector('input')
const type = search.querySelector('#type')
const creator = search.querySelector('#creator')
const favorites = search.querySelector('#favorites')
const reset = search.querySelector('#reset')
const status = search.querySelector('[role=status]')
const empty = document.querySelector('#empty')
const storage = document.querySelector('#storage')
const sections = [...document.querySelectorAll('section')]
const credits = new Map([...document.querySelectorAll('#creators a')].map(a => [a.hostname, a]))
const key = 'shelf.more.favorites'
const saved = new Set()

function temporaryFavorites() {
  storage.textContent = 'Browser storage unavailable. Favorites last until you leave this page.'
}

try {
  const values = JSON.parse(localStorage.getItem(key))
  if (Array.isArray(values)) {
    for (const url of values) saved.add(url)
  } else {
    // The old single-creator picker stored only the path.
    const old = JSON.parse(localStorage.getItem('shelf.krazydad.favorites'))
    if (Array.isArray(old)) {
      for (const path of old) saved.add('https://krazydad.com' + path)
    }
  }
} catch {
  temporaryFavorites()
}

function normalize(text) {
  return text.toLowerCase().replaceAll('×', 'x').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

const games = sections.flatMap(section => {
  const category = section.querySelector('h2').textContent
  type.add(new Option(category, category))
  return [...section.querySelectorAll('li')].map(item => {
    const link = item.querySelector('a')
    const credit = credits.get(link.hostname)
    const source = credit?.textContent ?? link.hostname
    const author = document.createElement('span')
    author.className = 'author'
    author.append('by ', credit?.hasAttribute('data-catalog') ? credit.cloneNode(true) : credit?.dataset.author ?? source)
    link.after(author)
    const styles = item.dataset.styles?.split(', ') ?? []
    const text = normalize([link.textContent, author.textContent, source, item.querySelector('p')?.textContent, category,
      section.dataset.keywords, item.dataset.keywords, ...styles].join(' '))
    return { item, link, source, category, styles, text }
  })
})

for (const name of new Set(games.map(game => game.source))) creator.add(new Option(name, name))
for (const section of sections) {
  const category = section.querySelector('h2').textContent
  const styles = new Set(games.filter(game => game.category === category).flatMap(game => game.styles))
  if (!styles.size) continue
  const group = document.createElement('optgroup')
  group.label = category + ' styles'
  for (const style of [...styles].sort()) group.append(new Option(style, category + '/' + style))
  type.append(group)
}

function updateOptions(select, counts) {
  for (const option of select.options) {
    if (!option.value) continue
    const count = counts.get(option.value) ?? 0
    option.textContent = option.value.split('/').at(-1) + (option.selected ? '' : ' (' + count + ')')
    option.disabled = !count && !option.selected
  }
}

function filter() {
  const terms = normalize(input.value).split(' ')
  const starred = favorites.getAttribute('aria-pressed') === 'true'
  const types = new Map()
  const creators = new Map()
  let visible = 0
  for (const { item, link, source, category, styles, text } of games) {
    const matches = (!starred || saved.has(link.href)) && terms.every(term => text.includes(term))
    const categories = [category, ...styles.map(style => category + '/' + style)]
    const inType = !type.value || categories.includes(type.value)
    const byCreator = !creator.value || source === creator.value
    // Each menu shows what's available under the other filters.
    if (matches && inType) creators.set(source, (creators.get(source) ?? 0) + 1)
    if (matches && byCreator) {
      for (const name of categories) types.set(name, (types.get(name) ?? 0) + 1)
    }
    item.hidden = !(matches && inType && byCreator)
    if (!item.hidden) visible++
  }
  updateOptions(type, types)
  updateOptions(creator, creators)
  for (const section of sections) section.hidden = !section.querySelector('li:not([hidden])')
  status.textContent = visible + (visible === 1 ? ' result' : ' results')
  reset.hidden = !(input.value || type.value || creator.value || starred)
  empty.hidden = visible > 0
  empty.textContent = starred && !saved.size
    ? 'No favorites yet. Tap the star beside a game to save it.'
    : 'No games match these filters.'
}

for (const { item, link } of games) {
  const button = document.createElement('button')
  button.type = 'button'
  button.append(favorites.querySelector('svg').cloneNode(true))
  button.setAttribute('aria-label', 'Favorite ' + link.textContent)
  button.setAttribute('aria-pressed', String(saved.has(link.href)))
  button.addEventListener('click', () => {
    if (saved.has(link.href)) saved.delete(link.href)
    else saved.add(link.href)
    button.setAttribute('aria-pressed', String(saved.has(link.href)))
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
reset.addEventListener('click', () => {
  input.value = type.value = creator.value = ''
  favorites.setAttribute('aria-pressed', 'false')
  showResults()
  input.focus()
})
input.addEventListener('input', showResults)
type.addEventListener('change', showResults)
creator.addEventListener('change', showResults)
filter()
search.hidden = storage.hidden = false
