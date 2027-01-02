/* Bloquitos — a newer version has been published: say so, and offer to reload.
 *
 * A tab left open (a lab PC, a phone) goes on running the version it loaded. The publication writes the commit
 * of the app in version.json and in <html data-build> (tools/stamp.js); the page compares the two when it
 * starts, each time its window or its tab is come back to, and every three minutes while it is in view. A difference shows a notice with
 * « Recharger » and « Plus tard »: the reload is never imposed (someone may be in the middle of a diagram).
 * Same idea as unditas (timeseries-explorer, src/app/version-check.js).
 *
 * Nothing happens from file://, in a copy that was not stamped, offline, or when version.json cannot be read. */
(function () {
  'use strict';
  const BQ = (typeof window !== 'undefined' ? (window.BQ = window.BQ || {}) : {});
  // A look is one request of some sixty bytes. Coming back to the window is when a new version is expected
  // (the author publishes, then returns to the page), so that is looked at once, with only a short pause between
  // two looks; a page left in view (a lab PC during a session) looks by itself every few minutes.
  const LOOK_MS = 20 * 1000;           // at least this long between two looks
  const TIMER_MS = 3 * 60 * 1000;      // a page in view looks by itself this often
  const RETRY_MS = 10 * 60 * 1000;     // a reload that still lands on the old version: the server is catching up; no notice for that long
  const TIMEOUT_MS = 10 * 1000, PARAM = 'build', KEY = 'bq.reload';

  /* ---- the logic (no DOM: tests/stamp.test.js) ---- */
  const norm = (v) => { const s = String(v == null ? '' : v).trim().toLowerCase(); return /^[0-9a-f]{7,40}$/.test(s) ? s : ''; };
  const same = (a, b) => { const x = norm(a), y = norm(b); return !!x && !!y && (x.length <= y.length ? y.startsWith(x) : x.startsWith(y)); };
  // what to do: 'none' or 'notice'
  function decide(o) {
    const run = norm(o.running), rem = norm(o.remote);
    if (!run || !rem) return { action: 'none', reason: 'unknown' };
    if (same(run, rem)) return { action: 'none', reason: 'current' };
    if (o.attempted && same(o.attempted, rem)) return { action: 'none', reason: 'already-tried' };
    if (o.dismissed && same(o.dismissed, rem)) return { action: 'none', reason: 'dismissed' };
    return { action: 'notice', reason: 'newer' };
  }
  // the address that loads the new version for certain: a query no cache has seen
  const reloadUrl = (href, build) => { const u = new URL(href); u.searchParams.set(PARAM, norm(build)); return u.toString(); };
  const cleanUrl = (href) => { const u = new URL(href); if (!u.searchParams.has(PARAM)) return { url: u.toString(), changed: false, arrived: '' }; const arrived = norm(u.searchParams.get(PARAM)); u.searchParams.delete(PARAM); return { url: u.toString(), changed: true, arrived }; };
  const readAttempt = (store, now) => { try { const o = JSON.parse((store && store.getItem(KEY)) || 'null'), b = norm(o && o.build), at = Number(o && o.at); return b && isFinite(at) && at <= now && now - at < RETRY_MS ? b : ''; } catch (e) { return ''; } };

  const U = BQ.update = { norm, same, decide, reloadUrl, cleanUrl, readAttempt, LOOK_MS, TIMER_MS, RETRY_MS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = U; return; }
  if (typeof document === 'undefined') return;

  /* ---- the page's side ---- */
  const store = () => { try { return window.sessionStorage; } catch (e) { return null; } };
  const t = (k) => (BQ.t ? BQ.t(k) : k), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let lastAt = 0, busy = null, dismissed = '', arrived = '', shown = '';
  U.build = () => norm(document.documentElement.dataset.build);
  U.supported = () => /^https?:$/.test(location.protocol) && typeof fetch === 'function' && !!U.build();

  async function remote() {
    const url = new URL('version.json', document.baseURI); url.searchParams.set('t', String(Date.now()));
    const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : null;
    try { const r = await fetch(url.toString(), { cache: 'no-store', signal: ctl ? ctl.signal : undefined }); if (!r || !r.ok) return ''; const o = await r.json(); return norm(o && o.build); }
    catch (e) { return ''; } finally { if (timer) clearTimeout(timer); }
  }
  U.hide = () => { const el = document.getElementById('upd'); if (el) el.remove(); shown = ''; };
  U.render = () => {
    const el = document.getElementById('upd'); if (!el) return;
    el.innerHTML = `<div class="updc"><b>${esc(t('upd_title'))}</b><p>${esc(t('upd_body'))}</p><div class="upda"><button type="button" class="btn pri" data-upd="reload">${esc(t('upd_reload'))}</button><button type="button" class="btn" data-upd="later">${esc(t('upd_later'))}</button></div></div><button type="button" class="updx" data-upd="later" aria-label="${esc(t('upd_later'))}" title="${esc(t('upd_later'))}">${BQ.X}</button>`;
  };
  U.show = (build) => {
    if (shown === build && document.getElementById('upd')) return;
    U.hide(); shown = build;
    const el = document.createElement('div'); el.id = 'upd'; el.className = 'upd'; el.dataset.build = build; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-upd]'); if (!b) return; if (b.dataset.upd === 'reload') { b.disabled = true; U.reload(build); } else { dismissed = build; U.hide(); } });
    document.body.appendChild(el); U.render();
    requestAnimationFrame(() => el.classList.add('on'));
  };
  /* Load the new version. The diagrams are stored first (they come back after the reload). The page is asked
     again past the browser's cache, then opened at its own address plus ?build=…, which no cache holds; the
     published page names its scripts and styles with the same ?v=…, so they are the new ones as well. */
  U.reload = async (build) => {
    try { if (BQ.app && BQ.app.store) BQ.app.store(); } catch (e) { /* storage blocked */ }
    try {
      const page = new URL(location.href); page.search = ''; page.hash = '';
      const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), 3000) : null;
      await fetch(page.toString(), { cache: 'reload', signal: ctl ? ctl.signal : undefined }).then((r) => r.arrayBuffer()).catch(() => null);
      if (timer) clearTimeout(timer);
    } catch (e) { /* the reload below does not depend on it */ }
    try { const s = store(); if (s) s.setItem(KEY, JSON.stringify({ build: norm(build), at: Date.now() })); } catch (e) { /* the query is then the guard */ }
    U.go(reloadUrl(location.href, build));
  };
  U.go = (url) => location.replace(url);   // the one place the page is left
  // Look for a newer version. Resolves to 'notice', 'none', or null when no look was due.
  U.check = (o) => {
    if (!U.supported()) return Promise.resolve(null);
    if (busy) return busy;
    const now = Date.now();
    if (!(o && o.force) && lastAt && now - lastAt < U.LOOK_MS) return Promise.resolve(null);
    lastAt = now;
    busy = (async () => {
      const rem = await remote();
      if (!rem) return 'none';
      const d = decide({ running: U.build(), remote: rem, attempted: readAttempt(store(), now) || arrived, dismissed });
      arrived = '';
      if (d.reason === 'current') { try { const s = store(); if (s) s.removeItem(KEY); } catch (e) { /* nothing stored */ } U.hide(); }
      if (d.action === 'notice') U.show(rem);
      return d.action;
    })().finally(() => { busy = null; });
    return busy;
  };
  U.init = () => {
    if (U._on) return; U._on = true;
    // a page reached by « Recharger » carries the version it was meant to be: read it, then take it out of the address
    try { const c = cleanUrl(location.href); arrived = c.arrived; if (c.changed) history.replaceState(history.state, '', c.url); } catch (e) { arrived = ''; }
    // the notice follows the language of the app
    new MutationObserver(U.render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    // (from file:// or in a copy without a version, check() answers at once that there is nothing to look for)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') U.check(); });
    // (another window in front leaves the tab « visible »: coming back to the window is a focus, not a visibility change)
    window.addEventListener('focus', () => U.check());
    window.addEventListener('online', () => U.check());
    setInterval(() => { if (document.visibilityState === 'visible') U.check(); }, TIMER_MS);
    U.check();
  };
  if (window.BQ_DEMO) return;                                // (inside the animated guide: js/demo.js)
  if (document.readyState === 'complete') U.init(); else window.addEventListener('load', U.init);
})();
