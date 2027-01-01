// Prima la rete (così gli aggiornamenti arrivano), la copia salvata quando non c'è campo.
const CACHE = 'kubly-2'
const FILE = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'cloud.js', 'vendor/qrcode.js', 'vendor/jsQR.js', 'manifest.webmanifest', 'icona-192.png', 'icona-512.png']
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)) }
    return r
  }).catch(() => caches.match(e.request, { ignoreSearch: true })))
})
