// Cache-first offline support. Bump VERSION when files change.
const VERSION = 'pc-v2';
const CORE = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icon.svg', 'js/app.js', 'js/poses.js', 'js/store.js', 'js/planner.js', 'js/figure.js', 'js/voice.js', 'js/camera.js',
  ...['outfit', 'nunito-sans'].flatMap((f) => [400, 600, 700].map((w) => `fonts/${f}-latin-${w}-normal.woff2`))];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // network first for code so updates arrive; cache fallback offline
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request)));
});
