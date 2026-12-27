/* Text blocks of a circuit (asked by Franco, 26/12/2026: « un bloque Texto … para explicar los ejemplos »).
 * A note explains the circuit: text with formatting and LaTeX equations, shown as a card that folds into an icon.
 * It is kept in circuit.notes, beside the components and the wires and never among them: the netlist and the
 * solver do not know it exists. It is drawn over the canvas (HTML, not canvas: the equations are KaTeX), moves and
 * zooms with the circuit, is saved with the file, the tab and the share link, and is undone like the rest.
 * The card, its Markdown and the form are in js/textnote.js, shared with Bloquitos; this file ties them to the
 * simulator. x, y of a note are in grid steps, as everything on the circuit. */
(function (root) {
  'use strict';
  const DCS = root.DCS, TN = root.TextNote, app = DCS.app, I = DCS.i18n;
  const U = 22;                                             // pixels of a grid step at the zoom where a card has its natural size
  const PHONE = root.matchMedia('(max-width: 899px), (max-height: 520px)');
  const N = DCS.notes = {};
  // (KaTeX is loaded with the page — the size of a card, which the fitting of the circuit counts, depends on its
  // equations; should it be missing, js/textnote.js fetches it and shows the source of the equations meanwhile)
  TN.katex = { js: 'js/vendor/katex/katex.min.js', css: 'js/vendor/katex/katex.min.css' };
  let L = null, sig = null, typed = null, lastSel = null;
  const lang = () => I.getLang();
  const tr = (k) => TN.tr(k, lang());
  const list = () => app.circuit.notes || [];
  const byId = (id) => list().find((n) => n.id === id);
  const fold = () => app.noteFold || (app.noteFold = new Map());
  const locked = () => !!(app.quizHidden && app.quizHidden());
  const half = (v) => Math.round(v * 2) / 2;
  const pane = () => document.getElementById('pane-props');

  N.select = (id) => {
    if (app.sel.size) app.select([]);
    app.noteSel = id || null;
    app.ui.update(); app.requestRender();
  };
  /** The form of a note, in the panel (focus: the caret in its text). */
  N.edit = (id, focus) => {
    if (app.noteSel !== id) N.select(id);
    app.ui.showTab('props', true);
    if (focus) { const f = pane().querySelector('textarea.tn-src'); if (f) { f.focus({ preventScroll: true }); f.select(); } }
  };
  function init() {
    const stage = document.getElementById('stage'), cv = document.getElementById('cv');
    L = TN.layer({
      host: stage, unit: U,
      notes: list, fold, lang, phone: () => PHONE.matches,
      view: () => ({ x: app.view.ox, y: app.view.oy, k: app.view.scale / U }),
      selected: () => app.noteSel,
      locked, snap: half,
      select: (id) => N.select(id),
      edit: (id) => N.edit(id, !PHONE.matches),
      begin: () => app.checkpoint(),
      change: () => {},
      end: () => app.notesChanged(),
      wheel: (e) => app.editor.wheel(e),
      passDown: (e) => app.editor.down(e),
      pass: () => app.tool !== 'select',
      // (a phone: the circuit is brought into view under the note that is read, and back when it is put away)
      toggled: () => { if (PHONE.matches && app.ready) { sig = null; N.frame(); app.fit(); } },
    });
    // (over the canvas, under the bars and the windows of the stage: css/style.css)
    stage.insertBefore(L.el, cv.nextSibling); stage.insertBefore(L.sheet, L.el.nextSibling);
    const cx = {
      note: () => byId(app.noteSel), lang,
      // (what is typed in a row is one step of the history)
      edit: (label, fn, key) => {
        const n = byId(app.noteSel), now = Date.now();
        if (!n) return;
        if (!(key && typed && typed.key === key && now - typed.t < 1500)) app.checkpoint();
        typed = key ? { key, t: now } : null;
        fn(n); app.notesChanged();
      },
      rerender: () => { pane().dataset.tn = ''; app.ui.update(); app.requestRender(); },
    };
    for (const type of ['click', 'input', 'change']) {
      pane().addEventListener(type, (e) => {
        if (TN.editorEvent(e, cx) || type !== 'click') return;
        const b = e.target.closest('[data-tn-do]');
        if (b && app.noteSel) { if (b.dataset.tnDo === 'del') N.remove(app.noteSel); else N.dup(app.noteSel); }
      });
    }
    PHONE.addEventListener('change', () => app.requestRender());
  }
  /** Called at each drawing of the circuit: the notes follow the view; they are drawn again when something of
   *  theirs changed (their text, the selection, the language, what is folded). */
  // (a phone: the least room in which the circuit is still fitted under the notes — the buttons at the bottom and a
  // little circuit —, over what the plot windows take (cover). With less under the note that is read, the note lies
  // over the circuit, and the plots, while it is read)
  const ROOM_MIN = 64 + 90, CHIPS = 40;
  let cover = 0;
  N.frame = () => {
    if (!L) init();
    if (app.noteSel !== lastSel) { lastSel = app.noteSel; TN.edLang = null; }
    const ns = list(), f = fold();
    const s = (ns.length ? JSON.stringify(ns) : '') + '|' + (app.noteSel || '') + '|' + lang() + '|' + (TN.edLang || '') + '|' + PHONE.matches + '|' + locked() + '|' + (f.size ? Array.from(f).join() : '');
    if (s !== sig) { sig = s; L.render(); } else L.place();
    // (a phone: the row of notes lies under the bar of chips, which takes two rows on a narrow screen)
    if (!L.sheet.hidden) {
      // (the note that is read stops over the buttons at the bottom of the stage: a longer one scrolls)
      const vb = document.getElementById('viewbar'), top = vb ? Math.round(vb.offsetTop + vb.offsetHeight + 6) : 52;
      // (with too little height left for the circuit under the row of chips — a plot window over a small screen —,
      // the row is put away until there is room again, as it would lie over the circuit)
      const H = document.getElementById('stage').clientHeight - cover, max = Math.max(120, H + cover - top - 70), away = H - top - CHIPS < ROOM_MIN;
      if (L.sheet._top !== top || L.sheet._max !== max || L.sheet._away !== away) { L.sheet._top = top; L.sheet._max = max; L.sheet._away = away; L.sheet.style.top = top + 'px'; L.sheet.style.maxHeight = max + 'px'; L.sheet.style.display = away ? 'none' : ''; }
    }
  };
  /** A phone: how far down from the top of the stage the notes reach — the row of chips, and the note that is read
   *  where the circuit can still be shown under it (0: there is no row). The fitting of the circuit starts there. */
  N.reading = () => !!(L && !L.sheet.hidden && L.sheet.offsetWidth && L.sheet.querySelector('.tn.open'));
  // (inset: the pixels the plot windows take at the bottom of the stage, as the fitting of the circuit knows them)
  N.topClear = (inset) => { if (!list().length) return 0; if (!L) init(); cover = inset || 0; N.frame(); return L.topClear(document.getElementById('stage').clientHeight - cover, ROOM_MIN); };
  /** The panel « Element » when a note is selected: its form. False: no note is selected (the panel is the app's). */
  N.props = (el) => {
    const n = byId(app.noteSel);
    if (!n) { if (el.dataset.tn) el.dataset.tn = ''; return false; }
    const key = n.id + '|' + (TN.edLang || '') + '|' + lang(), ae = document.activeElement;
    // (while its text is being typed the form is left as it is: the caret stays where it is)
    if (el.dataset.tn === key && el.querySelector('.tn-ed') && el.contains(ae) && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) return true;
    const extra = '<div class="btnrow tn-edrow"><button type="button" class="btn" data-tn-do="dup">' + TN.esc(tr('dup')) + '</button><button type="button" class="btn warn" data-tn-do="del">' + TN.esc(tr('del')) + '</button></div>';
    el.innerHTML = '<div class="card tn-card">' + TN.editorHTML(n, { lang: lang(), extra }) + '</div>';
    el.dataset.tn = key;
    return true;
  };
  /** The boxes of the notes as drawn, in grid steps (the whole circuit in view counts them). */
  // (drawn first: a circuit just loaded is fitted before its first drawing)
  N.boxes = () => { if (!list().length) return []; if (!L) init(); sig = null; N.frame(); return list().map((n) => L.box(n.id)).filter(Boolean); };
  N.isOpen = (id) => { const n = byId(id); return !!(n && L && L.isOpen(n)); };
  N.setOpen = (id, open) => { if (L && byId(id)) { L.setOpen(id, open); sig = null; app.requestRender(); } };
  /** A new note at the top of what is in view, unfolded, its form open. */
  N.add = () => {
    if (!L) init();
    if (locked()) return null;
    const r = document.getElementById('cv').getBoundingClientRect(), v = app.view, k = v.scale / U;
    const w = Math.min(TN.W0, Math.max(TN.WMIN, Math.round((r.width / k - 40) / 10) * 10));
    // (in the free place of what is in view nearest to its top middle: clear of the circuit and of the other notes)
    const wx = (px) => (px - v.ox) / v.scale, wy = (py) => (py - v.oy) / v.scale;
    const busy = N.boxes().concat(app.circuit.comps.map((c) => { const b = DCS.comp.bounds(c); return [b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]; }),
      app.circuit.wires.map((q) => [Math.min(q.x1, q.x2) - 0.5, Math.min(q.y1, q.y2) - 0.5, Math.max(q.x1, q.x2) + 0.5, Math.max(q.y1, q.y2) + 0.5]));
    const c = TN.spot([wx(12), wy(56), wx(r.width - 12), wy(r.height - 70)], (w + 16) / U, 130 / U, busy);
    let x = half(c.x + 8 / U), y = half(c.y);
    for (let i = 0; i < 20 && list().some((n) => Math.abs(n.x - x) < 1.5 && Math.abs(n.y - y) < 1.5); i++) { x += 1; y += 1; }
    app.checkpoint();
    const n = TN.make(app.newNoteId(), x, y, lang());
    n.w = w;
    (app.circuit.notes = app.circuit.notes || []).push(n);
    fold().set(n.id, true);
    app.notesChanged();
    if (PHONE.matches) { N.select(n.id); sig = null; N.frame(); app.fit(); } else N.edit(n.id, true);
    return n;
  };
  N.remove = (id) => {
    if (!byId(id)) return;
    app.checkpoint();
    app.circuit.notes = list().filter((n) => n.id !== id);
    if (!app.circuit.notes.length) delete app.circuit.notes;
    app.noteSel = null;
    app.notesChanged(); app.ui.update();
  };
  N.dup = (id) => {
    const n = byId(id);
    if (!n) return null;
    app.checkpoint();
    const c = JSON.parse(JSON.stringify(n));
    c.id = app.newNoteId(); c.x += 1.5; c.y += 1.5;
    app.circuit.notes.push(c);
    fold().set(c.id, N.isOpen(id));
    app.notesChanged();
    N.select(c.id);
    return c;
  };
})(window);
