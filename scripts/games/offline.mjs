// After a build, writes /games/sw.js: the list of files the games need, so the
// browser can keep them all and open any game without a connection.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const worker = (
  version,
  files
) => `// Made at build time by scripts/games/offline.mjs
const CACHE = 'games-${version}'
const FILES = ${JSON.stringify(files)}

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('games-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate') {
    // Newest page when there's a connection, the saved one when there isn't.
    const path = url.pathname.replace(/index\\.html$/, '').replace(/([^/])$/, '$1/')
    const saved = () => caches.match(path, { ignoreVary: true }).then((r) => r || caches.match('/games/', { ignoreVary: true }))
    e.respondWith(
      Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(no, 4000))]).catch(saved)
    )
    return
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => r || fetch(e.request)))
})
`

export default function gamesOffline() {
  return {
    name: 'games-offline',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const root = fileURLToPath(dir)
        const pages = [
          '',
          ...readdirSync(join(root, 'games'), { withFileTypes: true })
            .filter((d) => d.isDirectory())
            .map((d) => `${d.name}/`),
        ]
        const assets = readdirSync(join(root, '_astro'))
        const read = (f) => readFileSync(join(root, f), 'utf8')
        const need = new Set()
        const look = (text) => {
          for (const a of assets) {
            if (need.has(a) || !text.includes(a)) continue
            need.add(a)
            if (/\.(js|css)$/.test(a)) look(read(`_astro/${a}`))
          }
        }
        const html = pages.map((p) => read(`games/${p}index.html`))
        html.forEach(look)
        // Browsers pick woff2, so there's no point saving the older fonts.
        const files = [...need].filter((a) => !a.endsWith('.woff')).sort()
        const version = createHash('sha256')
          .update(html.join('') + files.join())
          .digest('hex')
          .slice(0, 12)
        writeFileSync(
          join(root, 'games/sw.js'),
          worker(version, [
            ...pages.map((p) => `/games/${p}`),
            ...files.map((a) => `/_astro/${a}`),
            '/games/manifest.webmanifest',
            '/games/icon-192.png',
            '/favicon.svg',
            '/favicon.png',
          ])
        )
      },
    },
  }
}
