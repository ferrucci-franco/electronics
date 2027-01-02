/* Bloquitos — service worker.
 * Network first: each load gets the current files (a new version shows without clearing anything); the
 * cache is only the fallback when there is no network, so the app still opens offline once visited.
 * Only requests of this folder are handled. */
const CACHE = 'bloquitos-dev';   // the publication writes the commit of the app here (tools/stamp.js)
const FILES = ['./', 'index.html', 'plots.html', 'llms.txt', 'css/style.css', 'css/textnote.css', 'css/physdata.css', 'css/eqtool.css', 'css/parampick.css', 'css/sub.css', 'css/tree.css', 'icon.svg', 'unditas.svg', 'img/demo-unditas.jpg',
  'js/vendor/plotly-basic.min.js', 'js/vendor/qrcode.js', 'js/vendor/katex/katex.min.js', 'js/vendor/katex/katex.min.css',
  ...['Main-Regular', 'Main-Italic', 'Main-Bold', 'Math-Italic', 'Size1-Regular', 'Size2-Regular', 'Size3-Regular', 'Size4-Regular', 'AMS-Regular'].map((f) => 'js/vendor/katex/fonts/KaTeX_' + f + '.woff2'), ...['regular', 'bold', 'italic', 'bolditalic', 'math-regular', 'math-italic'].map((f) => 'js/vendor/pagella/pagella-' + f + '.woff2'), 'js/plot-interactions.js', 'js/fullscreen.js',
  'js/ranges.js', 'js/expr.js', 'js/units.js', 'js/params.js', 'js/weather.js', 'js/filesrc.js', 'js/blocks.js', 'js/sub.js', 'library/ds46.js', 'library/std.js', 'js/reader.js', 'js/dims.js', 'js/eig.js', 'js/engine.js', 'js/simrun.js', 'js/simjob.js', 'js/simworker.js', 'js/i18n.js', 'js/router.js', 'js/draw.js',
  'js/examples.js', 'js/textedit.js', 'js/parampick.js', 'js/wirelab.js', 'js/editor.js', 'js/plots.js', 'js/cursors.js', 'js/plotwin.js', 'js/plotpage.js', 'js/panel.js', 'js/bloc.js', 'js/envwin.js', 'js/subui.js', 'js/textnote.js', 'js/notes.js', 'js/tree.js', 'js/vbar.js', 'js/search.js', 'js/physdata.js', 'js/eqsolve.js', 'js/eqtool.js', 'js/keys.js', 'js/tabstore.js', 'js/csv.js', 'js/share-export.js', 'js/report.js', 'js/spell.js', 'js/paper.js', 'js/vendor/mathlive/mathlive.min.js', 'js/unditas.js', 'js/demo.js', 'js/app.js', 'js/nozoom.js', 'js/update.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('bloquitos-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location.href).pathname)) return;
  if (/\/version\.json$/.test(url.pathname)) return;   // what is published now: always asked to the network, never kept (js/update.js)
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
