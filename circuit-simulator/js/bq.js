/* What the files shared with Bloquitos need to find here.
 *
 * csv.js, unditas.js, paper.js and spell.js are the very files of ../bloquitos/js (tests/shared.test.js): they speak
 * to « BQ », the app they were written for. This one gives them the same words on this side: the texts (js/i18n.js),
 * a window of their own (#bqModal, #mbox), the message at the foot of the page, the circuits seen as « diagrams ». */
(function (root) {
  'use strict';
  const DCS = root.DCS, BQ = root.BQ = root.BQ || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // (what the two apps share and weighs much — the spelling, the equation editor, the letters — is kept once)
  BQ.vendor = '../bloquitos/js/vendor/';
  Object.defineProperty(BQ, 'lang', { get: () => DCS.i18n.getLang() });
  BQ.t = (k, ...a) => a.reduce((s, v, i) => s.split('{' + i + '}').join(v), DCS.app.t(k));
  BQ.fmt = (v, n) => String(+(+v).toPrecision(n || 4));
  BQ.draw = {
    esc,
    /** « R1 », « V_CE »: [name, subscript, primes] */
    nameParts: (n) => { const m = /^([^_]+)_(.+)$/.exec(n) || /^([A-Za-z]+)(\d+)$/.exec(n); return m ? [m[1], m[2], ''] : [n, '', '']; }
  };

  let box = null, onAct = {};
  function win() {
    if (box) return box;
    const back = document.createElement('div');
    back.id = 'bqModal'; back.hidden = true;
    back.innerHTML = '<div id="mbox" role="dialog" aria-modal="true"></div>';
    document.body.appendChild(back);
    back.addEventListener('pointerdown', (e) => { if (e.target === back && !back.classList.contains('rpe')) A.closeModal(); });
    back.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const k = b.dataset.act;
      if (k === 'closemodal') A.closeModal(); else if (onAct[k]) onAct[k]();
    });
    // (what is typed in it is not a shortcut of the circuit)
    for (const ev of ['keydown', 'keyup']) back.addEventListener(ev, (e) => e.stopPropagation());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !back.hidden && !e.defaultPrevented && !(e.target.dataset && e.target.dataset.ownesc)) { e.stopPropagation(); A.closeModal(); } }, true);
    return (box = back);
  }
  /** The circuit of a tab as the shared files see it: how many elements, its name, and what is written for its report. */
  const seen = new WeakMap();
  function model(tab) {
    if (!tab) return { blocks: [], name: '' };
    if (seen.has(tab)) return seen.get(tab);
    const m = {
      tab,
      get name() { return tab.name; },
      get blocks() { return (tab === DCS.app.tabs[DCS.app.tabIdx] ? DCS.app.circuit : JSON.parse(tab.circuit || '{}')).comps || []; },
      get paper() { return tab.paper; }, set paper(p) { tab.paper = p; },
      get eq() { return tab.eq; }, set eq(q) { tab.eq = q; }        // (the sheets of the equation tool)
    };
    seen.set(tab, m);
    return m;
  }
  const A = BQ.app = {
    S: { get model() { return model(DCS.app.tabs[DCS.app.tabIdx]); } },
    get tabs() { return DCS.app.tabs.map((tb) => ({ model: model(tb) })); },
    get tabIdx() { return DCS.app.tabIdx; },
    get demo() { return !!DCS.app.demo; },
    run: { pm: { defs: new Map(), Ls: [] } },
    toast: (s) => DCS.app.toast(s),
    store: () => DCS.app.saveTabs(),
    modal(html, cls) { const w = win(); w.firstChild.innerHTML = html.replace(/>✕<\/button>/g, '>' + DCS.X + '</button>');   // (the cross drawn, as everywhere here: DCS.X)
      w.className = cls || ''; w.style.bottom = ''; w.hidden = false; },
    closeModal() { if (!box) return; box.hidden = true; box.className = ''; box.firstChild.innerHTML = ''; },
    modalOpen: () => !!box && !box.hidden,
    /** What a button with data-act="…" does. */
    on: (k, f) => { onAct[k] = f; }
  };
  win();                                                    // (js/paper.js listens to it before the first window opens)
})(typeof window !== 'undefined' ? window : globalThis);
