const search = document.querySelector('search')
const input = search.querySelector('input')
const type = search.querySelector('#type')
const creator = search.querySelector('#creator')
const paper = search.querySelector('#paper')
const contrast = document.querySelector('#contrast')
const favorites = search.querySelector('#favorites')
const reset = search.querySelector('#reset')
const status = search.querySelector('[role=status]')
const empty = document.querySelector('#empty')
const storage = document.querySelector('#storage')
const sections = [...document.querySelectorAll('section')]
const credits = new Map([...document.querySelectorAll('#creators dt a')].map(a => [a.hostname, a]))
const key = 'shelf.more.favorites'
const saved = new Set()
const contrastKey = 'shelf.more.contrast'
const eink = matchMedia('(monochrome), (update: slow)').matches
contrast.checked = eink

function temporaryFavorites() {
  storage.textContent = 'Browser storage unavailable. Favorites last until you leave this page.'
}

try {
  const preference = localStorage.getItem(contrastKey)
  if (preference !== null) contrast.checked = preference === 'true'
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
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('×', 'x').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function categoryName(section) {
  return section.dataset.type || section.querySelector('h2').textContent
}

const games = sections.flatMap(section => {
  const category = categoryName(section)
  type.add(new Option(category, category))
  return [...section.querySelectorAll('li')].map(item => {
    const link = item.querySelector('a')
    const credit = credits.get(link.hostname)
    const source = credit?.textContent ?? link.hostname
    const author = item.querySelector('.author')
    const pdf = item.querySelector('.pdf')
    const formats = pdf ? 'pdf printable pen and paper ereader e-reader e-ink eink boox' : ''
    const styles = item.dataset.styles?.split(', ') ?? []
    const text = normalize([link.textContent, author.textContent, source, item.querySelector('p')?.textContent, category,
      formats, item.querySelector('.formats')?.textContent,
      section.dataset.keywords, item.dataset.keywords, ...styles].join(' '))
    // Books are PDF-only. Other titles can have both print and web editions.
    const badge = pdf?.href ? document.createElement('span') : null
    if (badge) {
      badge.className = 'pdf'
      badge.textContent = pdf.textContent
      badge.hidden = true
      pdf.before(badge)
    }
    return { item, link, url: link.href, pdf, badge, pdfUrl: pdf?.href, source, category, styles, text }
  })
})

for (const name of new Set(games.map(game => game.source))) creator.add(new Option(name, name))
for (const section of sections) {
  const category = categoryName(section)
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
  const paperOnly = paper.getAttribute('aria-pressed') === 'true'
  const types = new Map()
  const creators = new Map()
  let visible = 0
  for (const { item, url, pdf, source, category, styles, text } of games) {
    const matches = (!paperOnly || pdf) && (!starred || saved.has(url)) && terms.every(term => text.includes(term))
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
  reset.hidden = !(input.value || type.value || creator.value || starred || paperOnly)
  empty.hidden = visible > 0
  empty.textContent = starred && !saved.size
    ? 'No favorites yet. Tap the star beside a game to save it.'
    : 'No games match these filters.'
}

for (const { item, link, url } of games) {
  const button = document.createElement('button')
  button.type = 'button'
  button.append(favorites.querySelector('svg').cloneNode(true))
  button.setAttribute('aria-label', 'Favorite ' + link.textContent)
  button.setAttribute('aria-pressed', String(saved.has(url)))
  button.addEventListener('click', () => {
    if (saved.has(url)) saved.delete(url)
    else saved.add(url)
    button.setAttribute('aria-pressed', String(saved.has(url)))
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

function updateContrast() {
  const paperOnly = paper.getAttribute('aria-pressed') === 'true'
  document.documentElement.classList.toggle('ink', paperOnly ? contrast.checked : eink)
}

contrast.addEventListener('change', () => {
  updateContrast()
  try {
    localStorage.setItem(contrastKey, String(contrast.checked))
  } catch {
    // The checkbox still works for this visit when storage is disabled.
  }
})

// On an e-reader the large tap target should open the print collection.
// Keep the original URL as the favorite key in either view.
function setPaperView(enabled) {
  paper.setAttribute('aria-pressed', String(enabled))
  document.querySelector('h1 span:first-child').hidden = enabled
  document.querySelector('h1 span:last-child').hidden = !enabled
  document.querySelector('#online-intro').hidden = enabled
  document.querySelector('#paper-intro').hidden = !enabled
  document.querySelector('#pen-and-paper h2 span').textContent = enabled ? 'Puzzle books' : 'Pen & paper'
  updateContrast()
  for (const { link, url, pdf, badge, pdfUrl } of games) {
    if (!badge) continue
    link.href = enabled ? pdfUrl : url
    if (enabled) link.setAttribute('aria-label', link.textContent + ' · ' + badge.textContent)
    else link.removeAttribute('aria-label')
    pdf.href = enabled ? url : pdfUrl
    badge.hidden = !enabled
    pdf.classList.toggle('pdf', !enabled)
    pdf.textContent = enabled ? 'Play online' : badge.textContent
    pdf.setAttribute('aria-label', enabled ? 'Play ' + link.textContent + ' online' : badge.textContent + ' for ' + link.textContent)
  }
  const address = new URL(location.href)
  if (enabled) address.searchParams.set('format', 'pdf')
  else address.searchParams.delete('format')
  if (address.href !== location.href) history.replaceState(history.state, '', address)
}

paper.addEventListener('click', () => {
  setPaperView(paper.getAttribute('aria-pressed') !== 'true')
  showResults()
})
favorites.addEventListener('click', () => {
  favorites.setAttribute('aria-pressed', String(favorites.getAttribute('aria-pressed') !== 'true'))
  showResults()
})
reset.addEventListener('click', () => {
  input.value = type.value = creator.value = ''
  favorites.setAttribute('aria-pressed', 'false')
  setPaperView(false)
  showResults()
  input.focus()
})
input.addEventListener('input', showResults)
type.addEventListener('change', showResults)
creator.addEventListener('change', showResults)
setPaperView(new URLSearchParams(location.search).get('format') === 'pdf')
filter()
search.hidden = storage.hidden = false
