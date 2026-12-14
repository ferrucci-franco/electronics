/* Service worker: new versions reach every device at once, and the app still opens offline.
 *
 * GitHub Pages lets browsers keep each file for 10 minutes (Cache-Control: max-age=600), and phones often keep
 * them longer: a change could take a while to show up. Here every request of the app goes to the network first,
 * asking the server whether the file changed (cache: 'no-cache' = revalidate; an unchanged file costs a short
 * "304 Not Modified"), so each load gets the current files. The answers are also kept in a cache, used only
 * when the network fails (offline).
 * Only the files of the app (same origin) go through here: the visit counter and anything else are left alone.
 * To retire it one day: replace this file by one that calls self.registration.unregister(). */
'use strict';
const CACHE = 'cs-offline-v1';   // (a new name drops the old copies; 'dcs-offline-v1' was the copy kept under the old address)

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && /^d?cs-offline/.test(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      // (a navigation cannot be copied with other options: a plain request for the same address)
      const fresh = req.mode === 'navigate'
        ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        : new Request(req, { cache: 'no-cache' });
      const res = await fetch(fresh);
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}));
      }
      return res;
    } catch (err) {
      // (offline, a page with other parameters, e.g. a shared circuit: the same page, kept under another address)
      const hit = (await caches.match(req)) || (req.mode === 'navigate' ? await caches.match(req, { ignoreSearch: true }) : null);
      if (hit) return hit;
      throw err;
    }
  })());
});
