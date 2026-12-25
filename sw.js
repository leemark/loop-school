/* Offline support. Online, the newest files always win; offline, the last ones seen are used. */
const CACHE = 'loop-school-2';
const FILES = ['./', 'index.html', 'app.css?v=2', 'js/sound.js?v=2', 'js/engine.js?v=2', 'js/songs.js?v=2', 'js/teach.js?v=2', 'js/ui.js?v=2', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('loop-school-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname); if (u.origin !== location.origin && !font) return;
  const keep = r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(x => x.put(e.request, c))); } return r; };
  if (font) e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(keep)));
  else e.respondWith(fetch(e.request, e.request.mode === 'navigate' ? {} : { cache: 'no-cache' }).then(keep).catch(() => caches.match(e.request).then(hit => hit || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
