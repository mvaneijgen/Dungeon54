import assert from 'node:assert/strict'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tables } from '../public/card-tables/games.js'

const output = new URL('../dist-public/', import.meta.url)
const privateRoutes = ['/chess-journey/', '/drawful/']

// Publish the directory at /more and keep bookmarks for the old pickers working.
const directory = await readFile(new URL('more.html', output), 'utf8')
assert(directory.includes('https://cluesbysam.com/') && directory.includes('https://krazydad.com/play/'))
const home = await readFile(new URL('index.html', output), 'utf8')
assert(home.includes('href="/more"'))
for (const route of ['krazydad', 'more-games']) {
  const redirect = await readFile(new URL(route + '/index.html', output), 'utf8')
  assert(redirect.includes('url=/more'))
}

for (const filename of ['index.html', 'sitemap.xml']) {
  const contents = await readFile(new URL(filename, output), 'utf8')
  for (const route of privateRoutes) {
    assert(!contents.includes(route), `${filename} links to private game ${route}`)
  }
}

await Promise.all([
  ...privateRoutes.map((route) => rm(new URL(route.slice(1, -1), output), { recursive: true, force: true })),
  rm(new URL('arcade/drawful.webp', output), { force: true }),
])

// Pages serves the same HTML for every query string. Give each game a
// directory while keeping /card-tables/?game=... playable for old links.
const site = 'https://dungeon54.mvaneijgen.nl/'
const table = await readFile(new URL('card-tables/index.html', output), 'utf8')
const sitemap = new URL('sitemap.xml', output)
let xml = await readFile(sitemap, 'utf8')

function escape(text) {
  return text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

for (const { game } of tables) {
  assert.match(game.id, /^[a-z0-9-]+$/)
  const path = `card-tables/${game.id}/`
  const html = table
    .replace('<body>', `<body data-game="${game.id}">`)
    .replace(/<title>.*?<\/title>/, `<title>${escape(game.title)} · The Game Shelf</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escape(game.tagline)}">`)
  assert(html.includes(`data-game="${game.id}"`))
  await mkdir(new URL(path, output), { recursive: true })
  await writeFile(new URL(path + 'index.html', output), html)
  xml = xml.replace('</urlset>', `  <url><loc>${site}${path}</loc></url>\n</urlset>`)
}
xml = xml.replace('</urlset>', '  <url><loc>' + site + 'more</loc></url>\n</urlset>')
await writeFile(sitemap, xml)

// Include the standalone games copied from public/ as well as Vite entries.
for (const [, url] of xml.matchAll(/<loc>(.*?)<\/loc>/g)) {
  assert(url.startsWith(site))
  const path = url.slice(site.length)
  const isDirectory = path === 'more'
  const file = new URL(isDirectory ? 'more.html' : path + 'index.html', output)
  const html = await readFile(file, 'utf8')
  const title = html.match(/<title>(.*?)<\/title>/)[1]
  const description = html.match(/<meta name="description" content="([^"]+)"/)[1]
  const id = isDirectory ? 'more' : path.split('/').at(-2) || 'shelf'
  const image = `share/${id}.jpg`
  const alt = id === 'shelf' ? 'The Game Shelf with illustrated garden, dungeon and moth covers'
    : isDirectory ? 'Game Shelf’s online logic puzzles under a starry sky with a crescent moon'
    : id === 'card-tables' ? 'Solo card tables with illustrated bells, hourglass and moonlit boat'
    : 'Illustrated game cover for ' + title.split(/ · | — /)[0]
  assert((await readFile(new URL(image, output))).length > 0, image)
  let head = `  <link rel="canonical" href="${url}">
  <meta name="author" content="Mitchel van Eijgen">
  <meta name="robots" content="max-image-preview:large">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Dungeon54 Game Shelf">
  <meta property="og:locale" content="en_GB">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${site}${image}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${alt}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:creator" content="@mvaneijgen">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="${site}${image}">
  <meta name="twitter:image:alt" content="${alt}">`
  if (path && !isDirectory && path !== 'card-tables/') {
    const decode = value => value.replaceAll('&amp;', '&').replaceAll('&quot;', '"')
    const game = {
      '@context': 'https://schema.org', '@type': ['VideoGame', 'WebApplication'],
      name: decode(title.split(/ · | — /)[0]), url, image: site + image,
      description: decode(description), inLanguage: 'en', applicationCategory: 'GameApplication',
      gamePlatform: 'Web browser', operatingSystem: 'Any',
      author: { '@type': 'Person', name: 'Mitchel van Eijgen', url: 'https://mvaneijgen.nl/' },
      isPartOf: { '@id': site + '#app' },
    }
    head += `\n  <script type="application/ld+json">${JSON.stringify(game).replaceAll('<', '\\u003c')}</script>`
  }
  const page = html.replace(/ *<link rel="canonical".*\n/, '').replace('</head>', head + '\n</head>')
  if (isDirectory) {
    const data = JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])
    assert.equal(data['@type'], 'CollectionPage')
    assert.equal(data.url, url)
    assert.equal(data.mainEntity.numberOfItems, page.match(/class="author"/g).length)
    assert.equal(page.match(/rel="canonical"/g).length, 1)
    assert(page.includes('property="og:url" content="' + url + '"'))
  }
  await writeFile(file, page)
}
