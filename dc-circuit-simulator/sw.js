/* Retired service worker of the old address (dc-circuit-simulator/). Browsers that visited the app before it
 * moved to circuit-simulator/ still have the old worker and its offline copy; when they check this file for an
 * update they get this one, which deletes the old copy, unregisters itself and reloads the open tabs (which
 * then get the redirect page, and from there the app at its new address). */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try { await caches.delete('dcs-offline-v1'); } catch (err) { /* ignore */ }
    await self.registration.unregister();
    const tabs = await self.clients.matchAll({ type: 'window' });
    for (const c of tabs) { try { c.navigate(c.url); } catch (err) { /* ignore */ } }
  })());
});
