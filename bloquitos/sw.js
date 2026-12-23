/* Bloquitos — service worker.
 * Network first: each load gets the current files (a new version shows without clearing anything); the
 * cache is only the fallback when there is no network, so the app still opens offline once visited.
 * Only requests of this folder are handled. */
const CACHE = 'bloquitos-v2';
const FILES = ['./', 'index.html', 'css/style.css', 'icon.svg',
  'js/vendor/plotly-basic.min.js', 'js/vendor/qrcode.js', 'js/plot-interactions.js', 'js/fullscreen.js',
  'js/expr.js', 'js/units.js', 'js/params.js', 'js/blocks.js', 'js/eig.js', 'js/engine.js', 'js/i18n.js', 'js/draw.js',
  'js/examples.js', 'js/textedit.js', 'js/editor.js', 'js/plots.js', 'js/panel.js', 'js/bloc.js', 'js/app.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('bloquitos-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location.href).pathname)) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
