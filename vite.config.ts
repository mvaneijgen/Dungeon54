import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { directoryHtml } from './src/directory-html.ts'
import { tables } from './public/card-tables/games.js'

function escapeText(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}



function redirectGameDirectory(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((request, response, next) => {
    const url = request.originalUrl ?? ''
    const path = url.split('?')[0]
    if (path === '/chess-journey/') {
      Object.assign(request, { url: url.replace(path, path + 'index.html') })
      return next()
    }
    if (!['/dungeon54', '/flipflop', '/numsol', '/chess-journey', '/arcomage', '/drawful'].includes(path)) return next()
    response.writeHead(308, { Location: url.replace(path, path + '/') })
    response.end()
  })
}

export default defineConfig(({ mode }) => ({
  server: { proxy: { '/drawful/api/': { target: 'http://127.0.0.1:3336', changeOrigin: false } } },
  preview: { proxy: { '/drawful/': { target: 'http://127.0.0.1:3336', changeOrigin: false } } },
  plugins: [
    vue(),
    {
      name: 'puzzle-directory',
      transformIndexHtml(html, context) {
        if (context.filename.endsWith('/more.html')) return directoryHtml(html)
      },
    },
    mode === 'public-release' && {
      name: 'public-game-shelf',
      transformIndexHtml(html) {
        if (!html.includes('<!-- solo-card-tables -->')) return html
        return html
          .replace(/<!-- server-game:start -->[\s\S]*?<!-- server-game:end -->\s*/g, '')
          .replace(/(<meta name="description" content=")[^"]+/, '$1Play free browser games on the Dungeon54 Game Shelf, including solitaire, card crawlers, and daily puzzles.')
      },
    },
    {
      name: 'shelf-card-tables',
      transformIndexHtml(html) {
        if (!html.includes('<!-- solo-card-tables -->')) return html
        const shelf = html.replace('<!-- solo-card-tables -->', () =>
          tables.map(({ game, genre }, index) => `<a class="game"${index === 0 ? ' id="card-tables"' : ''} href="/card-tables/${mode === 'public-release' ? game.id + '/' : '?game=' + game.id}" aria-labelledby="${game.id}-title">
            <div class="cover"><img loading="lazy" src="/card-tables/art/${game.id}.webp" alt=""><span class="open-game" aria-hidden="true"><i class="triangle"></i></span></div>
            <div class="card-copy"><p class="genre">Solo · ${escapeText(genre)}</p>
              <h2 id="${game.id}-title">${escapeText(game.title)}</h2><p class="description">${escapeText(game.tagline)}</p></div>
          </a>`).join('\n'))
        const count = [...shelf.matchAll(/<a class="game"/g)].length
        return shelf.replace(/\d+ browser games/, `${count} browser games`)
      },
    },
    {
      name: 'game-directories',
      configureServer: redirectGameDirectory,
      configurePreviewServer: redirectGameDirectory,
    },
  ],
  build: {
    rolldownOptions: {
      input: ['index.html', 'more.html', 'more-games/index.html', 'krazydad/index.html', 'dungeon54/index.html', 'flipflop/index.html', 'numsol/index.html', 'arcomage/index.html', 'puzzle-club/index.html', 'card-tables/index.html'],
    },
  },
}))
