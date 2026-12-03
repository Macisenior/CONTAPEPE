import { createHash } from 'node:crypto'

export function offlineShell() {
  return {
    name: 'contapepe-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const urls = ['./', './icons/contapepe-192.png', './icons/contapepe-512.png',
        ...Object.keys(bundle).filter((path) => /\.(m?js|css)$/.test(path)).map((path) => './' + path)]
      const version = createHash('sha256').update(JSON.stringify(urls)).digest('hex').slice(0, 16)
      this.emitFile({
        type: 'asset',
        fileName: 'offline-worker.js',
        source: `
const cacheName = 'contapepe-shell-${version}'
const assets = ${JSON.stringify(urls)}.map(path => new URL(path, self.registration.scope).href)
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('contapepe-shell-') && key !== cacheName)
    .map(key => caches.delete(key)))))
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  if (event.request.mode === 'navigate' && event.request.url.startsWith(self.registration.scope)) {
    event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match(assets[0]))))
  } else if (assets.includes(event.request.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(event.request)).then(result => result || fetch(event.request)))
  }
})
`,
      })
    },
  }
}
