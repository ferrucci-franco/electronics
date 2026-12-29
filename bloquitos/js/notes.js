/* Text blocks of a diagram (asked by Franco, 26/12/2026: « un bloque Texto … para explicar los ejemplos »).
 * A note explains the diagram: text with formatting and LaTeX equations, shown as a card that folds into an icon.
 * It is kept in model.notes, beside the blocks and never among them: the simulation, the wires and their routes
 * do not know it exists. It is drawn over the diagram, moves and zooms with it, is saved with the file and the
 * share link, and is undone like the rest. The card, its Markdown and the form are in js/textnote.js, shared
 * with the circuit simulator; this file ties them to Bloquitos (selection, panel, palette, history). */
(function (root) {
  'use strict';
  const BQ = root.BQ, TN = root.TextNote;
  const app = () => BQ.app, S = () => BQ.app.S;
  const notes = BQ.notes = {};
  let L = null, saveT = 0, lastSel = null;
  const tr = (k) => TN.tr(k, BQ.lang);
  const list = () => (S().model && S().model.notes) || [];
  const byId = (id) => list().find((n) => n.id === id);
  /** Which notes the user folded or unfolded since the diagram was opened: kept with its tab, not in the file. */
  const fold = () => { const A = app(), tb = A.tabs[A.tabIdx] || A; return tb.fold || (tb.fold = new Map()); };
  /** A note changed: nothing to simulate again. The diagram, the panel and the buttons of the history follow. */
  function changed() {
    const A = app();
    L.render(); BQ.panel.render({ soft: true }); A.renderHeader();
    clearTimeout(saveT); saveT = setTimeout(A.store, 300);
  }
  notes.changed = changed;
  notes.init = () => {
    const A = app(), cv = document.getElementById('cv'), diag = document.getElementById('diag');
    L = TN.layer({
      host: cv, unit: 1,
      notes: list, fold, lang: () => BQ.lang, phone: () => A.phone(),
      view: () => BQ.editor.view(),
      selected: () => { const n = A.selNote(); return n ? n.id : null; },
      locked: () => false,
      snap: (v) => Math.round(v / 10) * 10,
      select: (id) => A.select(id ? { n: id } : null, { keepTab: A.phone() }),
      edit: (id) => A.openNote(id, !A.phone()),
      begin: (what) => A.checkpoint(tr(what === 'resize' ? 'act_resize' : 'act_move')),
      change: () => {},
      end: () => { A.endGesture(); changed(); },
      wheel: (e) => BQ.editor.wheel(e),
      passDown: (e) => BQ.editor.down(e),
      pass: () => { const s = S(); return !!(s.place || s.connect); },
      // (a large screen: a note that is unfolded takes room that its icon did not — a diagram that was fitted to the
      // view is fitted again, so that the note is read whole; a view chosen by hand is left alone.
      // A phone: a note that is read needs the height of the diagram — the panel goes down, as when a block is put
      // down, unless its text is being written there — and the diagram is brought into view under it)
      toggled: (id, open) => {
        const A = app(), s = S(), ae = document.activeElement;
        if (!A.phone()) { if (BQ.editor.fitted()) BQ.editor.fit(); return; }
        if (open && s.sheet !== 'min' && !(s.tab === 'bloc' && A.selNote() && ae && ae.closest && ae.closest('.tnbloc'))) { s.sheet = 'min'; A.refresh(); BQ.editor.resize(); }
        notes.render(); BQ.editor.fit();
      },
    });
    // (over the diagram, under its buttons: css/style.css)
    cv.insertBefore(L.el, diag.nextSibling); cv.insertBefore(L.sheet, L.el.nextSibling);
    const P = BQ.panel, prev = P.tabs.bloc;
    P.tabs.bloc = () => {
      const n = A.selNote();
      if (!n) return prev();
      return '<div class="bloc tnbloc">' + TN.editorHTML(n, { lang: BQ.lang }) + '</div>';
    };
    const cx = {
      note: () => A.selNote(), lang: () => BQ.lang,
      edit: (label, fn, key) => { const n = A.selNote(); if (!n) return; A.checkpoint(label, key); fn(n); changed(); },
      rerender: () => { L.render(); P.render({}); },
    };
    for (const type of ['click', 'input', 'change']) P.on(type, (e) => TN.editorEvent(e, cx));
    // (the height of the diagram changes with the panel, which goes up and down over it on a phone)
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => room()).observe(cv);
  };
  // (a phone: the least room in which the diagram is still fitted under the notes — the buttons at the bottom and a
  // little diagram. With less under the note that is read, the note lies over the diagram while it is read; with less
  // under the row of chips — the panel half-way up over a small screen, with the plots —, the row is put away until
  // there is room again, as it would lie over the blocks)
  const ROOM_MIN = 58 + 90, CHIPS = 40;
  // (the row of notes lies under the state of the simulation, which is two lines high with a loop button; the note
  // that is read stops over the buttons at the bottom of the diagram: a longer one scrolls)
  const room = () => {
    if (!L || L.sheet.hidden) return;
    const row = document.querySelector('#cv .statrow'), top = row ? Math.round(row.offsetTop + row.offsetHeight + 6) : 52, H = document.getElementById('cv').clientHeight;
    const max = Math.max(120, H - top - 64), away = H - top - CHIPS < ROOM_MIN;
    if (L.sheet._top === top && L.sheet._max === max && L.sheet._away === away) return;
    const flip = L.sheet._away !== undefined && L.sheet._away !== away;
    L.sheet._top = top; L.sheet._max = max; L.sheet._away = away;
    L.sheet.style.top = top + 'px'; L.sheet.style.maxHeight = max + 'px'; L.sheet.style.display = away ? 'none' : '';
    // (the row comes back, or goes: a diagram that was fitted is fitted again, under the row or in its place —
    // a view chosen by hand is left alone)
    if (flip && BQ.editor.fitted()) BQ.editor.fit();
  };
  notes.place = () => { if (L) { L.place(); room(); } };
  notes.render = () => {
    if (!L) return;
    // (the language of the form is that of the interface again once another note, or none, is selected)
    const n = app().selNote(), id = n ? n.id : null;
    if (id !== lastSel) { lastSel = id; TN.edLang = null; }
    L.render();
    room();
  };
  /** A phone: how far down from the top of the diagram the notes reach — the row of chips, and the note that is read
   *  where the diagram can still be shown under it (0: there is no row). The fitting of the diagram starts there. */
  notes.topClear = () => (L ? L.topClear(document.getElementById('cv').clientHeight, ROOM_MIN) : 0);
  /** The boxes of the notes as drawn (the whole diagram in view counts them). */
  // (drawn first: a diagram just loaded is fitted before its first drawing)
  notes.boxes = () => { if (!L) return []; notes.render(); return list().map((n) => L.box(n.id)).filter(Boolean); };
  notes.isOpen = (id) => { const n = byId(id); return !!(n && L && L.isOpen(n)); };
  notes.setOpen = (id, open) => { if (L && byId(id)) L.setOpen(id, open); };
  notes.paletteHTML = () => `<button class="pitem ptxt" data-palnote="1" title="${TN.esc(tr('pal_tip') + BQ.keys.tip({ note: true }))}"><i class="pnico">${TN.ICON.doc}</i><span>${TN.esc(tr('block'))}</span></button>`;
  /** A new note in the middle of what is in view, unfolded, its form open (on a phone: its text over the diagram). */
  notes.add = (at) => {
    const A = app(), s = S(), r = document.getElementById('diag').getBoundingClientRect(), v = BQ.editor.view();
    const w = Math.min(TN.W0, Math.max(TN.WMIN, Math.round((r.width / v.k - 40) / 10) * 10));
    // (in the free place of what is in view nearest to its top middle: clear of the blocks and of the other notes)
    const a = BQ.editor.toWorld(r.left + 16, r.top + 56), z = BQ.editor.toWorld(r.right - 16, r.bottom - 64);
    const busy = notes.boxes().concat(s.model.blocks.map((b) => { const g = BQ.draw.geom(b); return [g.x - 14, g.y - 22, g.x + g.w + 14, g.y + g.h + 20]; }));
    const c = TN.spot([a.x, a.y, z.x, z.y], w + 20, 130, busy);
    let x = Math.round((at ? at.x : c.x + 10) / 10) * 10, y = Math.round((at ? at.y : c.y) / 10) * 10;    // (`at`: where the quick search was opened)
    for (let i = 0; i < 20 && list().some((n) => Math.abs(n.x - x) < 30 && Math.abs(n.y - y) < 30); i++) { x += 20; y += 20; }
    A.checkpoint(tr('act_add'));
    const n = TN.make(A.newId('n'), x, y, BQ.lang);
    n.w = w;
    s.model.notes.push(n);
    s.place = null; s.connect = null;
    fold().set(n.id, true);
    if (A.phone()) { s.sel = [{ n: n.id }]; s.tab = 'bloc'; A.renderPalette(); changed(); A.refresh(); notes.render(); BQ.editor.fit(); }
    else { A.renderPalette(); A.openNote(n.id, true); changed(); }
    return n;
  };
  notes.dup = (id) => {
    const A = app(), s = S(), n = byId(id);
    if (!n) return null;
    A.checkpoint(tr('act_dup'));
    const c = JSON.parse(JSON.stringify(n));
    c.id = A.newId('n'); c.x += 30; c.y += 30;
    s.model.notes.push(c);
    fold().set(c.id, notes.isOpen(id));
    s.sel = [{ n: c.id }];
    changed(); A.refresh();
    return c;
  };
})(window);
