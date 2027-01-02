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
 * One tab of unditas for all the apps of this site (Bloquitos, the circuit simulator — this file is the same in
 * both): a browser only finds a tab again from the page that opened it, so that page is remembered (localStorage,
 * « OWNER ») and the others go through it: it passes the messages on, both ways, on a BroadcastChannel. It is
 * asked first (« ask » → « have »); no answer in ASK_MS — it was closed, or the browser put it to sleep, or its
 * unditas is gone — and a tab is opened as usual. No browser lets a page bring to the front a tab it did not
 * open, nor the page that did when the click was elsewhere: a window says where the curves are.
 *
 * Works in node too (the decisions only): node tests/unditas.test.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const ORIGIN = 'https://www.unditas.com', TAB = 'unditas', V = 1;
  const BIG = 20e6;
  const SILENT_MS = 20 * 1000;       // no « received » by then: said, and the CSV offered (the file stays pending)

  const ASK_MS = 400;                // (a browser still lets a click open a tab after this long; Safari: one second)
  const OWNER = 'ferrucci-lab.unditas.owner', ME = 'ferrucci-lab.unditas.me';

  /* ---- the decisions (no DOM: tests/unditas.test.js) ---- */
  const message = (id, name, text) => ({ type: 'unditas:open', v: V, id, name, text });
  /** What a message of unditas, or the time that passed, asks for.
   *  p: the file being sent { id, phase: 'wait' | 'silent' | 'received', big: a file of BIG characters or more } or null; ev: { type, id } (type « timeout »
   *  when nothing was received in time). → { p, do } with do among: 'post' (send the file), 'sent' (it arrived:
   *  an « unditas does not answer » still on screen is no longer true), 'loaded', 'fail:silent', 'fail:error', 'fail:heavy'. */
  function next(p, ev) {
    const none = { p, do: [] };
    if (!p || !ev) return none;
    // (it had the file and starts again before it opened it: with a big one, its tab ran out of memory and would again)
    if (ev.type === 'unditas:ready') return p.phase === 'received' && p.big ? { p: null, do: ['fail:heavy'] } : { p, do: ['post'] };
    if (ev.type === 'timeout') return p.phase === 'wait' ? { p: Object.assign({}, p, { phase: 'silent' }), do: ['fail:silent'] } : none;
    if (ev.id !== p.id) return none;                                   // about a file sent before
    if (ev.type === 'unditas:received') return p.phase === 'received' ? none : { p: Object.assign({}, p, { phase: 'received' }), do: ['sent'] };
    if (ev.type === 'unditas:loaded') return { p: null, do: p.phase === 'received' ? ['loaded'] : ['sent', 'loaded'] };
    if (ev.type === 'unditas:error') return { p: null, do: ['fail:error'] };
    return none;
  }
  /** Where a file goes. mine: the tab opened from this page is still there; owner: the page that opened unditas last,
   *  me: this one. 'open' = the tab of this page (or a new one), 'ask' = the page that has it is asked first. */
  const route = (mine, owner, me) => (!mine && owner && owner !== me ? 'ask' : 'open');

  const U = BQ.unditas = { ORIGIN, BIG, SILENT_MS, ASK_MS, message, next, route };
  if (typeof module !== 'undefined' && module.exports) { module.exports = U; return; }
  if (typeof document === 'undefined') return;

  /* ---- the page's side ---- */
  const t = (k, ...a) => BQ.t(k, ...a), esc = (s) => BQ.draw.esc(s);
  let tab = null, pending = null, timer = null, asking = null, seq = 0;
  U.pending = () => pending;

  const get = (st, k) => { try { return root[st].getItem(k); } catch (e) { return null; } };
  const set = (st, k, v) => { try { if (v === null) root[st].removeItem(k); else root[st].setItem(k, v); } catch (e) { /* no storage: each page has its own tab, as before */ } };
  // (kept when the page is loaded again: the browser still finds its tab of unditas by its name)
  const me = get('sessionStorage', ME) || Date.now().toString(36) + Math.random().toString(36).slice(2);
  set('sessionStorage', ME, me);
  let chan = null;
  try { chan = new root.BroadcastChannel('ferrucci-lab.unditas'); } catch (e) { /* an old browser: as before */ }
  const tell = (m) => { try { chan.postMessage(Object.assign({ from: me }, m)); } catch (e) { /* the time limit says so */ } };
  const open = () => { try { return root.open('', TAB); } catch (e) { return null; } };
  const blank = (w) => { try { void w.location.href; return true; } catch (e) { return false; /* a page of another site: unditas is there */ } };
  const there = () => !!tab && !tab.closed;

  const mine = () => !!document.querySelector('#mbox [data-und]');
  function fail(why) {
    BQ.app.modal(`<div class="mhead" data-und="${esc(why)}"><h2>${esc(t('m_unditas'))}</h2><button class="hbtn ico" data-act="closemodal">✕</button></div>
      <p>${esc(t('und_' + why))}</p><p class="muted">${esc(t('und_csvnote'))}</p>
      <div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(t('und_close'))}</button><button class="btn pri" data-act="undcsv">${esc(t('und_csv'))}</button></div>`);
  }
  /** Opened in a tab that cannot be shown from here: a line that goes away in two seconds would be missed. */
  function elsewhere(name) {
    BQ.app.modal(`<div class="mhead" data-und="there"><h2>${esc(t('und_sent'))}</h2><button class="hbtn ico" data-act="closemodal">✕</button></div>
      <p>${esc(t('und_there'))}</p><p class="muted">${esc(name)}</p>
      <div class="mrow2 end"><button class="btn pri" data-act="closemodal">${esc(t('und_close'))}</button></div>`);
  }
  U.elsewhere = elsewhere;                                          // (tests/layout.check.js looks at it)
  function apply(ev) {
    const r = next(pending, ev), file = pending;
    pending = r.p;
    for (const what of r.do) {
      if (what === 'post' && file.via) tell({ k: 'pass', to: file.via, msg: file.msg });
      else if (what === 'post') { try { tab.postMessage(file.msg, ORIGIN); } catch (e) { /* the tab is gone: the time limit says so */ } }
      else if (what === 'sent') { clearTimeout(timer); if (mine()) BQ.app.closeModal(); }
      else if (what === 'loaded' && file.via) elsewhere(ev.name || file.name);
      else if (what === 'loaded') BQ.app.toast(t('und_ok', ev.name || file.name));
      else if (what === 'fail:silent') { if (file.via && get('localStorage', OWNER) === file.via) set('localStorage', OWNER, null); fail('silent'); }   // (the next click opens a tab)
      else if (what === 'fail:heavy') { clearTimeout(timer); if (BQ.app.lessWindow) BQ.app.lessWindow(true); else fail('heavy'); }   // (Bloquitos offers to send less)
      else if (what === 'fail:error') { clearTimeout(timer); fail('error'); }
    }
  }
  root.addEventListener('message', (e) => {
    if (e.origin !== ORIGIN || !tab || e.source !== tab) return;       // only unditas, and only the tab opened here
    const d = e.data;
    if (!d || typeof d.type !== 'string') return;
    apply(d);
    if (chan) tell({ k: 'answer', ev: { type: d.type, id: d.id, name: d.name } });      // (it may be about the file of another page)
  });
  if (chan) chan.onmessage = (e) => {
    const m = e.data; if (!m || m.from === me) return;
    if (m.k === 'answer') { if (pending && pending.via === m.from) apply(m.ev); return; }
    if (m.to !== me) return;
    if (m.k === 'ask') {
      // this page was loaded again since: its tab is found by its name, or the browser refuses to open one (no click)
      if (!tab && get('localStorage', OWNER) === me) { tab = open(); if (tab && blank(tab)) { tab.close(); tab = null; } }
      if (there()) tell({ k: 'have', to: m.from, id: m.id });
    } else if (m.k === 'have') {
      if (!asking || asking.id !== m.id) return;
      const file = asking.file; clearTimeout(asking.timer); asking = null;
      start(file, m.from);
      tell({ k: 'pass', to: m.from, msg: { type: 'unditas:ping', v: V } });
    } else if (m.k === 'pass' && there()) { try { tab.postMessage(m.msg, ORIGIN); } catch (x) { /* the page that sends says so */ } }
  };
  function start(file, via) {
    const id = me + '-' + Date.now().toString(36) + '-' + (++seq);
    pending = { id, via, name: file.name, big: file.text.length >= U.BIG, phase: 'wait', msg: message(id, file.name, file.text) };
    clearTimeout(timer); timer = setTimeout(() => apply({ type: 'timeout' }), U.SILENT_MS);
    if (mine()) BQ.app.closeModal();
    BQ.app.toast(t('und_wait'));
  }

  /** Send a file { name, text } to unditas. To be called from a click: a browser opens a tab only then. */
  U.send = (file) => {
    clearTimeout(timer); pending = null;
    if (asking) { clearTimeout(asking.timer); asking = null; }
    const owner = get('localStorage', OWNER);
    if (!chan || route(there(), owner, me) === 'open') { direct(file); return; }
    const id = me + '-' + (++seq);
    asking = { id, file, timer: setTimeout(() => { asking = null; direct(file); }, U.ASK_MS) };
    tell({ k: 'ask', to: owner, id });
  };
  function direct(file) {
    // The tab of an earlier click if it is still open (its page is not touched), a new one otherwise. Never
    // open(address, 'unditas'): an address that differs from the page's loads it again, and what is open is lost.
    tab = open();
    if (!tab) { set('localStorage', OWNER, null); fail('blocked'); return; }      // (the next click asks nobody)
    set('localStorage', OWNER, me);
    start(file, null);
    try {
      if (blank(tab)) tab.location.replace(ORIGIN + '/#receive');
      else tab.postMessage({ type: 'unditas:ping', v: V }, ORIGIN);
      tab.focus();
    } catch (e) { /* the time limit says so */ }
  }
})(typeof window !== 'undefined' ? window : globalThis);
