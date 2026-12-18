import assert from 'node:assert/strict'
import { readFile, rm } from 'node:fs/promises'

const output = new URL('../dist-public/', import.meta.url)
const privateRoutes = ['/chess-journey/', '/drawful/']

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
