/* Bloquitos — « Ouvrir dans unditas »: the curves open in unditas.com with one click.
 *
 * No file is downloaded and none is picked: the CSV that « Exporter les courbes » would write (js/csv.js) goes
 * from this tab to a tab of unditas with postMessage. Nothing passes through a server, nothing is written in an
 * address. unditas opens it as the same file picked by hand: same names, same units, one object per value of a
 * sweep. Its side, and the messages: timeseries-explorer, docs/open-from-another-app.md.
 *
 *   click   the tab called « unditas » is opened — or found again, without touching the page in it, so that what
 *           is open there stays; a tab that is new is sent to unditas.com/#receive, one that is there is pinged
 *   ready   unditas listens (said when its page starts, and in answer to a ping): the file is sent
 *   received / loaded / error   what became of it
 *
 * The file is kept until unditas says « loaded »: its page may reload itself between two « ready », and a phone
 * may put this tab to sleep, so the file is sent on every « ready » while it is pending (unditas opens a file
 * sent twice once). No answer after twenty seconds, a tab the browser refuses, a file unditas cannot open: a
 * window says so and offers the CSV, as before.
 *
 * Works in node too (the decisions only): node tests/unditas.test.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const ORIGIN = 'https://www.unditas.com', TAB = 'unditas', V = 1;
  const SILENT_MS = 20 * 1000;       // no « received » by then: said, and the CSV offered (the file stays pending)

  /* ---- the decisions (no DOM: tests/unditas.test.js) ---- */
  const message = (id, name, text) => ({ type: 'unditas:open', v: V, id, name, text });
  /** What a message of unditas, or the time that passed, asks for.
   *  p: the file being sent { id, phase: 'wait' | 'silent' | 'received' } or null; ev: { type, id } (type « timeout »
   *  when nothing was received in time). → { p, do } with do among: 'post' (send the file), 'sent' (it arrived:
   *  an « unditas does not answer » still on screen is no longer true), 'loaded', 'fail:silent', 'fail:error'. */
  function next(p, ev) {
    const none = { p, do: [] };
    if (!p || !ev) return none;
    if (ev.type === 'unditas:ready') return { p, do: ['post'] };
    if (ev.type === 'timeout') return p.phase === 'wait' ? { p: Object.assign({}, p, { phase: 'silent' }), do: ['fail:silent'] } : none;
    if (ev.id !== p.id) return none;                                   // about a file sent before
    if (ev.type === 'unditas:received') return p.phase === 'received' ? none : { p: Object.assign({}, p, { phase: 'received' }), do: ['sent'] };
    if (ev.type === 'unditas:loaded') return { p: null, do: p.phase === 'received' ? ['loaded'] : ['sent', 'loaded'] };
    if (ev.type === 'unditas:error') return { p: null, do: ['fail:error'] };
    return none;
  }

  const U = BQ.unditas = { ORIGIN, SILENT_MS, message, next };
  if (typeof module !== 'undefined' && module.exports) { module.exports = U; return; }
  if (typeof document === 'undefined') return;

  /* ---- the page's side ---- */
  const t = (k, ...a) => BQ.t(k, ...a), esc = (s) => BQ.draw.esc(s);
  let tab = null, pending = null, timer = null, seq = 0;
  U.pending = () => pending;

  const mine = () => !!document.querySelector('#mbox [data-und]');
  function fail(why) {
    BQ.app.modal(`<div class="mhead" data-und="${esc(why)}"><h2>${esc(t('m_unditas'))}</h2><button class="hbtn ico" data-act="closemodal">✕</button></div>
      <p>${esc(t('und_' + why))}</p><p class="muted">${esc(t('und_csvnote'))}</p>
      <div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(t('und_close'))}</button><button class="btn pri" data-act="undcsv">${esc(t('und_csv'))}</button></div>`);
  }
  function apply(ev) {
    const r = next(pending, ev), file = pending;
    pending = r.p;
    for (const what of r.do) {
      if (what === 'post') { try { tab.postMessage(file.msg, ORIGIN); } catch (e) { /* the tab is gone: the time limit says so */ } }
      else if (what === 'sent') { clearTimeout(timer); if (mine()) BQ.app.closeModal(); }
      else if (what === 'loaded') BQ.app.toast(t('und_ok', ev.name || file.name));
      else if (what === 'fail:silent') fail('silent');
      else if (what === 'fail:error') { clearTimeout(timer); fail('error'); }
    }
  }
  root.addEventListener('message', (e) => {
    if (e.origin !== ORIGIN || !tab || e.source !== tab) return;       // only unditas, and only the tab opened here
    const d = e.data;
    if (d && typeof d.type === 'string') apply(d);
  });

  /** Send a file { name, text } to unditas. To be called from a click: a browser opens a tab only then. */
  U.send = (file) => {
    clearTimeout(timer);
    // The tab of an earlier click if it is still open (its page is not touched), a new one otherwise. Never
    // open(address, 'unditas'): an address that differs from the page's loads it again, and what is open is lost.
    try { tab = root.open('', TAB); } catch (e) { tab = null; }
    if (!tab) { pending = null; fail('blocked'); return; }
    const id = Date.now().toString(36) + '-' + (++seq);
    pending = { id, name: file.name, phase: 'wait', msg: message(id, file.name, file.text) };
    let fresh = false;
    try { void tab.location.href; fresh = true; } catch (e) { /* a page of another site: unditas is there */ }
    try {
      if (fresh) tab.location.replace(ORIGIN + '/#receive');
      else tab.postMessage({ type: 'unditas:ping', v: V }, ORIGIN);
      tab.focus();
    } catch (e) { /* the time limit says so */ }
    timer = setTimeout(() => apply({ type: 'timeout' }), U.SILENT_MS);
    if (mine()) BQ.app.closeModal();
    BQ.app.toast(t('und_wait'));
  };
})(typeof window !== 'undefined' ? window : globalThis);
