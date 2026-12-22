// Service worker: makes the game installable and quick to open. The game itself needs the server
// (live socket), so this only caches the app shell and static files; it never touches /socket.io.
const CACHE = 'annexation-v5';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icons/icon-192.png']))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/socket.io')) return;
  if (e.request.mode === 'navigate' && url.pathname !== '/') return;   // the privacy page and the like are not the app
  if (e.request.mode === 'navigate') {
    // newest page when online, the cached shell when not
    e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return r; }).catch(() => caches.match('/')));
    return;
  }
  if (!url.pathname.startsWith('/assets/') && !url.pathname.startsWith('/icons/')) return;
  const save = (r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; };
  // hashed build files (name-<hash>.js/.css) never change: cache first
  if (/-[A-Za-z0-9_-]{8,}\.(js|css)$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(save)));
    return;
  }
  // models, textures, manifests and icons keep their names when replaced: newest when online, cached when not
  e.respondWith(fetch(e.request).then(save).catch(() => caches.match(e.request)));
});
