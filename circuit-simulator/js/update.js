/* A new version was published while the page stayed open (a tab left in the background on a phone): a notice
 * at the top, «A new version is available · Reload · ✕».
 *
 * The check compares the CONTENT of the app's files (the page, its scripts and its style sheet), not their
 * ETag or date: GitHub Pages gives every file of the site a new date at each deploy, also when another app of
 * the repository changed. A fingerprint (FNV-1a) of their text is taken once the page has loaded, then again
 * when the page comes back to the front (at least 2 min later) and every 10 min while it is shown. The
 * requests revalidate (cache: 'no-cache'): an unchanged file costs a "304 Not Modified" and its kept copy.
 * Not from file://, nor in the guide's demo. The circuits are already kept in the browser at every change,
 * so reloading loses none (the undo history starts again). */
(function (root) {
  'use strict';
  const DCS = root.DCS;
  if (!/^https?:$/.test(location.protocol) || root.DCS_DEMO || !root.fetch) return;

  const MIN_GAP = 2 * 60e3, EVERY = 10 * 60e3;
  const files = () => {
    const u = [location.pathname];
    document.querySelectorAll('script[src], link[rel="stylesheet"][href]').forEach((e) => {
      const url = new URL(e.src || e.href, location.href);
      if (url.origin === location.origin) u.push(url.pathname);
    });
    return u;
  };
  // fingerprint of the files, in a fixed order; cache: 'force-cache' for the copy the page itself was built
  // from, 'no-cache' for what the server has now
  async function fingerprint(cache) {
    const texts = await Promise.all(files().map(async (u) => {
      const r = await fetch(u, { cache });
      if (!r.ok) throw new Error(u + ' ' + r.status);
      return r.text();
    }));
    let h = 0x811c9dc5;
    for (const t of texts) {
      for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
      h ^= 0x1f; h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  let base = null, last = 0, busy = false, shown = null, box = null;
  const t = (k) => (DCS.i18n ? DCS.i18n.t(k) : k);
  function notice(key) {
    if (shown === key) return;
    shown = key;
    if (!box) {
      box = document.createElement('div');
      box.className = 'upd'; box.setAttribute('role', 'status');
      box.innerHTML = '<span class="upd-t"></span><button type="button" class="upd-go"></button><button type="button" class="upd-x">' + DCS.X + '</button>';
      box.querySelector('.upd-go').addEventListener('click', () => location.reload());
      box.querySelector('.upd-x').addEventListener('click', () => { box.hidden = true; });
      document.body.appendChild(box);
    }
    box.querySelector('.upd-t').textContent = t('upd_new');
    box.querySelector('.upd-go').textContent = t('upd_reload');
    box.querySelector('.upd-x').title = t('upd_later');
    box.hidden = false;
  }
  async function check(force) {
    if (busy || (!force && Date.now() - last < MIN_GAP) || document.visibilityState !== 'visible') return;
    busy = true; last = Date.now();
    try {
      if (base == null) base = await fingerprint('force-cache');
      else {
        const now = await fingerprint('no-cache');
        if (now !== base) notice(now);
      }
    } catch (_) { /* offline, a file missing for a moment: next time */ }
    busy = false;
  }

  // the fingerprint of the page as loaded, once it is quiet; then the checks
  const start = () => setTimeout(() => check(true), 4000);
  if (document.readyState === 'complete') start(); else root.addEventListener('load', start);
  document.addEventListener('visibilitychange', () => check(false));
  root.addEventListener('online', () => check(false));
  setInterval(() => check(true), EVERY);
  DCS.update = { check: () => check(true), fingerprint };
})(window);
