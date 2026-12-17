const CACHE_NAME = 'aisan9-pwa-v4';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
const CDN_HOSTS = ['cdn.tailwindcss.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
function putCache(key, res) {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    caches.open(CACHE_NAME).then((c) => c.put(key, copy)).catch(() => {});
  }
  return res;
}
function fetchTimeout(req, ms) {
  return Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && CDN_HOSTS.indexOf(url.hostname) === -1) return;
  if (req.mode === 'navigate') {
    // Hanya halaman aplikasi (/ atau /index.html) yang disimpan sebagai index.html; halaman lain (mis. cek.html) tidak boleh menimpanya
    const isApp = /\/(index\.html)?$/.test(url.pathname);
    e.respondWith(fetchTimeout(req, 4000).then((res) => (isApp ? putCache('./index.html', res) : res)).catch(() => (isApp ? caches.match('./index.html').then((r) => r || caches.match('./')) : caches.match(req))));
    return;
  }
  if (same) {
    // Pustaka & CSS lokal: ambil dari cache dulu (cepat & tetap jalan offline)
    if (url.pathname.indexOf('/vendor/') !== -1 || /\/tailwind\.css$/.test(url.pathname)) {
      e.respondWith(caches.match(req).then((c) => c || fetch(req).then((res) => putCache(req, res))));
      return;
    }
    e.respondWith(fetch(req).then((res) => putCache(req, res)).catch(() => caches.match(req)));
    return;
  }
  // CDN: jangan pernah menjawab permintaan CORS dengan salinan opaque (itu membuat skrip gagal dimuat)
  e.respondWith(caches.match(req).then((cached) => {
    if (cached && cached.type === 'opaque' && req.mode === 'cors') cached = undefined;
    const net = fetch(req).then((res) => putCache(req, res)).catch(() => cached);
    return cached || net;
  }));
});
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'CACHE_URLS' && Array.isArray(d.urls)) {
    e.waitUntil(caches.open(CACHE_NAME).then((c) => Promise.all(d.urls.map((u) => {
      const sameOrigin = u.indexOf(self.location.origin) === 0;
      return fetch(u, { mode: sameOrigin ? 'same-origin' : 'cors' })
        .catch(() => fetch(u, { mode: 'no-cors' }))
        .then((r) => c.put(u, r)).catch(() => {});
    }))));
  }
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    if (self.clients.openWindow) return self.clients.openWindow('./');
  }));
});