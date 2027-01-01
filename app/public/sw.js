// Keeps the app, its data and seen card pictures on the device.
const APP = 'app', DATA = 'data', PICTURES = 'pictures'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

// The same file under its old fingerprint or version is thrown away.
const plain = u => new URL(u).pathname.replace(/-([\w-]{8}|[0-9a-f]{12})(?=\.\w+$)/, '')
const keep = async (name, request, response) => {
  if (!response.ok) return response
  const copy = response.clone()
  const box = await caches.open(name)
  box.put(request, copy).then(async () => {
    if (name === PICTURES) return
    for (const old of await box.keys()) if (old.url !== request.url && plain(old.url) === plain(request.url)) await box.delete(old)
  }).catch(() => {})
  return response
}
const first = async (name, request) => (await caches.match(request, { cacheName: name })) ?? keep(name, request, await fetch(request))
const fresh = async (name, request) => {
  const now = fetch(request).then(r => keep(name, request, r))
  const old = await caches.match(request, { cacheName: name, ignoreSearch: true })
  if (!old) return now
  // A weak signal must not keep anybody from their deck: after two seconds the kept copy is used.
  return Promise.race([now.catch(() => old), new Promise(r => setTimeout(r, 2000, old))])
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET') return
  if (url.hostname === 'cards.scryfall.io') return e.respondWith(first(PICTURES, e.request))
  // The Windows program has its own files; only pictures need keeping there.
  if (url.origin !== location.origin || url.protocol === 'app:') return
  const home = new URL('./', self.registration.scope).href
  // Only the builder is one page; the commander and precon pages are their own.
  const own = url.pathname === new URL(home).pathname || url.pathname.endsWith('/index.html')
  if (e.request.mode === 'navigate') return e.respondWith(url.pathname.endsWith('/play/') ? fresh(APP, e.request) : own ? fresh(APP, new Request(home)) : fetch(e.request).catch(() => caches.match(home, { cacheName: APP })))
  if (/^\/(fonts\/|pages\.)/.test(url.pathname)) return
  // Names with a fingerprint never change; everything else is asked for again when online.
  const fixed = /-[\w-]{8,}\.\w+$/.test(url.pathname) || url.search.startsWith('?v=')
  e.respondWith((fixed ? first : fresh)(/\/(data|lab|play)\//.test(url.pathname) ? DATA : APP, e.request))
})
