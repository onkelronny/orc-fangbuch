// Offline: App-Dateien zwischenspeichern. Neue Version → CACHE-Namen erhöhen.
const CACHE = 'orc-fangbuch-22';
const FILES = ['./', 'index.html', 'app.js', 'style.css', 'fangstatistik.js', 'fangstatistik.css', 'icon.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'config.js', 'fonts/manrope-latin-wght-normal.woff2', 'fonts/manrope-latin-ext-wght-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return; // Wetter immer live
  // Erst Netz (für Updates), sonst Zwischenspeicher
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
