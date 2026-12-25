// Render the credits and structured data from the same links as the visible directory.
export function directoryHtml(html: string) {
  const credits = new Map<string, string>()
  for (const [, link, url, attributes, name] of html.matchAll(/<dt>(<a href="([^"]+)"([^>]*)>([^<]+)<\/a>)<\/dt>/g)) {
    const author = attributes.match(/data-author="([^"]+)"/)?.[1] ?? name
    credits.set(new URL(url).hostname, attributes.includes('data-catalog') ? link : author)
  }

  const entries: { '@type': string, position: number, name: string, url: string }[] = []
  const rendered = html.replace(/<li\b[^>]*>\s*<a href="([^"]+)">([^<]+)<\/a>/g, (row, url, name) => {
    const host = new URL(url).hostname
    entries.push({ '@type': 'ListItem', position: entries.length + 1, name: name.replaceAll('&amp;', '&'), url })
    return row + '<span class="author">by ' + (credits.get(host) ?? host) + '</span>'
  })
  if (!entries.length || entries.length !== html.match(/<li\b/g)?.length) {
    throw new Error('Each puzzle needs a direct link and a title in more.html')
  }

  const url = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
  if (!url) throw new Error('Missing canonical URL for more.html')
  const home = new URL('/', url).href
  const page = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Online logic puzzles',
    url,
    inLanguage: 'en',
    isPartOf: { '@type': 'WebSite', name: 'Game Shelf', url: home },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Game Shelf', item: home },
        { '@type': 'ListItem', position: 2, name: 'Logic puzzles', item: url },
      ],
    },
    mainEntity: { '@type': 'ItemList', numberOfItems: entries.length, itemListElement: entries },
  }
  const json = JSON.stringify(page).replaceAll('<', '\\u003c')
  return rendered.replace('</head>', () => `  <script type="application/ld+json">${json}</script>\n</head>`)
}
