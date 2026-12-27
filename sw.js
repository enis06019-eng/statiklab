// Önbelleği yalnız bu StatikLab dağıtımı için yönet.
const root = self.registration.scope
const prefix = 'statiklab:' + root + ':'
const version = prefix + '5e63389752c7629f'
const files = ["index.html","manifest.json","manifest-koyu.json","statiklab-192.png","statiklab-512.png"]
const urls = files.map(file => new URL(file, root).href)
const home = urls[0]
const darkManifest = new URL('manifest-koyu.json',root).href
const lightManifest = new URL('manifest.json',root).href

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version)
    // Koyu tema dosyasının tek başına eksik olması çevrimdışı kurulumu engellemesin.
    await cache.addAll(urls.filter(url=>url!==darkManifest).map(url => new Request(url, {cache:'reload'})))
    try { await cache.add(new Request(darkManifest,{cache:'reload'})) } catch {}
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

// Başlıklar geldikten sonra da bağlantı kopabilir. Tamamlanmayan
// HTML'yi tarayıcıya vermek yerine çalışan kopyayı koru.
async function refreshPage(request, storage) {
  const response = await fetch(request, {cache:'no-cache'})
  if (!response.ok || response.redirected || !response.headers.get('content-type')?.includes('text/html')) return null
  const cache = await storage
  // İndirme sürerken aynı önbellek girdisinde yazma kilidi tutma.
  await response.clone().blob()
  if (cache) await cache.put(home, response.clone()).catch(()=>{})
  return response
}

function openApp(event) {
  const storage = caches.open(version).catch(()=>null)
  const saved = storage.then(cache=>cache?.match(home)).catch(()=>null)
  // Okumayı önce bitir. Yavaş bir cache.put, kayıtlı sayfaya erişimi geciktirmesin.
  const fresh = saved.then(()=>refreshPage(event.request,storage)).catch(()=>null)
  // Yavaş ağda sayfayı bekletme. Yeni sürüm tamamlandığında bir sonraki açılışa hazır olur.
  event.waitUntil(fresh.then(()=>{}))
  return saved.then(async previous=>{
    if (previous) {
      const timeout = new Promise(resolve=>setTimeout(()=>resolve(null),1100))
      return await Promise.race([fresh, timeout]) || previous
    }
    const page = await fresh
    if (page) return page
    // Tarayıcı depolamayı boşalttıysa doğrudan dosya adresini bir kez dene.
    return fetch(home, {cache:'no-cache'})
  })
}

async function localAsset(request, url) {
  const cache = await caches.open(version).catch(()=>null)
  const stored = await cache?.match(url)
  if (stored) return stored
  if (url !== darkManifest) return fetch(request)
  try {
    const response = await fetch(request,{cache:'no-cache'})
    if (response.ok) {
      if (cache) await cache.put(url,response.clone()).catch(()=>{})
      return response
    }
  } catch {}
  return await cache?.match(lightManifest) || fetch(lightManifest)
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.hash = ''
  url.search = ''
  if (request.mode === 'navigate' && (url.href === root || url.href === home)) {
    event.respondWith(openApp(event))
  } else if (urls.includes(url.href)) {
    event.respondWith(localAsset(request,url.href))
  }
})
