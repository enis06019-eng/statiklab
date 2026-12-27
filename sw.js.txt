// Önbelleği yalnız bu StatikLab dağıtımı için yönet.
const root = self.registration.scope
const prefix = 'statiklab:' + root + ':'
const version = prefix + 'db59b92635178ddb'
const files = ["index.html","manifest.json","statiklab-192.png","statiklab-512.png"]
const urls = files.map(file => new URL(file, root).href)
const home = urls[0]

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version)
    await cache.addAll(urls.map(url => new Request(url, {cache:'reload'})))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== version).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})

// GitHub Pages kök adresi ile index.html aynı dersleri açar.
// Bağlantı varsa güncel HTML'yi al. Hata halinde çalışan kopyayı koru.
async function openApp(request) {
  const cache = await caches.open(version)
  try {
    const response = await fetch(request, {cache:'no-cache',signal:AbortSignal.timeout(6000)})
    if (response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html')) {
      try { await cache.put(home, response.clone()) } catch {}
      return response
    }
    return await cache.match(home) || response
  } catch {
    return await cache.match(home) || Response.error()
  }
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.hash = ''
  url.search = ''
  if (request.mode === 'navigate' && (url.href === root || url.href === home)) {
    event.respondWith(openApp(request))
  } else if (urls.includes(url.href)) {
    event.respondWith(caches.open(version).then(async cache => await cache.match(url.href) || fetch(request)))
  }
})
