/* The « Arbre » tab of the panel (asked by Franco, 31/12/2026): every block of the diagram, those inside the boxes under
 * their box, over the whole height of the panel.
 *
 * The tree and the diagram show the same selection. A block selected on the diagram is marked here, its branch opened; a
 * row pressed here takes the diagram to the block, into its box if need be, and the tree stays. The arrow of a box opens
 * its branch without going anywhere. The bar on top says what is selected, or that nothing is, and holds the two buttons:
 * the settings (tab Bloc) and the name, written in the row itself.
 *
 * A block with several output signals (equations of state) has them under it, one row each; with one signal the block is
 * one row, which has its name. (A box shows its outputs inside.) A signal selected here is S.outSel = { b, k }: its block is
 * what is selected, and its dot on the diagram stands out (js/editor.js).
 *
 * A place in the tree is a path of ids, as everywhere (« b2/i4 »: js/sub.js), « b2/i4:1 » for the second signal of a block. Which branches are open is kept with the
 * tab of the diagram, not in the file. Selecting while the tree is open does not leave it: app.toSel (js/app.js). */
(function (root) {
  'use strict';
  const BQ = root.BQ, X = BQ.sub, D = BQ.draw, BL = BQ.blocks, TN = root.TextNote, panel = BQ.panel, esc = D.esc;
  const app = () => BQ.app, S = () => BQ.app.S, t = (...a) => BQ.t(...a), $ = (q) => document.querySelector(q);
  const st = () => { const tb = app().tabs[app().tabIdx]; return tb.tree || (tb.tree = { open: new Set(), top: 0 }); };
  const split = (p) => p.split('/').filter(Boolean);
  /** The place of what is selected, when it is one block or one Text block */
  const selPath = () => { const s = S(), q = s.sel.length === 1 ? s.sel[0] : null, id = q && (q.b || q.n); return id ? s.path.concat(id).join('/') : null; };
  const noteName = (n) => TN.pick(n.title, BQ.lang) || TN.tr('untitled', BQ.lang);
  /** The names of the output signals of a block of equations */
  const outsOf = (b) => BL.DEFS.ss.outs(b);
  const many = (b) => b.type === 'ss' && outsOf(b).length > 1;
  /** Has it a name to show, its own or the one of its only signal? (a block with no output has none) */
  const named = (b) => b.type === 'sub' || X.isPort(b) || (b.type === 'ss' ? outsOf(b).length === 1 : BL.nout(b) === 1);
  const nameOf = (b) => (b.type === 'ss' ? outsOf(b)[0] : b.name) || '';
  /** The signal selected, of a block that has several: its number; null: the block itself */
  const outK = () => { const s = S(), b = app().selBlock(), o = s.outSel; return b && o && o.b === b.id && many(b) && o.k < outsOf(b).length ? o.k : null; };
  /** The place of what is selected, a signal included */
  const place = () => { const p = selPath(), k = p && outK(); return p && k !== null ? p + ':' + k : p; };
  /** The name that « Renombrar » changes; null: none, or one that is not written here (matrices, a derivative) */
  const canName = (b) => { if (b.type !== 'ss') return named(b) ? b.name || '' : null; const k = named(b) ? 0 : outK(), n = k === null ? null : outsOf(b)[k]; return n && panel.ssOwnName(b, n) ? n : null; };
  const kind = (b) => (b.type === 'sub' ? t('bt_sub') : t(BL.labelKey(b.type, b.p)));
  let ren = null, last = null, seen = null;                      // the name being written { p, v }; the selection last shown; the list on the page

  // ---------------------------------------------------------------------------------------------------
  // The rows
  // ---------------------------------------------------------------------------------------------------
  const icon = (b) => {
    const q = Object.assign({}, b, { x: 0, y: 0, rot: 0, flip: false, off: false, icon: b.type === 'tf' }), g = D.geom(q), k = Math.min(1, 34 / (g.w + 6), 24 / (g.h + 6)), ui = S().model.ui.style;
    return `<svg class="pblk t-${b.type}" viewBox="-3 -3 ${g.w + 6} ${g.h + 6}" width="${((g.w + 6) * k).toFixed(1)}" height="${((g.h + 6) * k).toFixed(1)}" aria-hidden="true">${D.shapeSVG(q, g, ui)}${D.symbol(q, g, ui)}</svg>`;
  };
  const CHEV = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4 2l4 4-4 4"/></svg>';
  const SIG = '<svg viewBox="0 0 34 14" width="34" height="14" aria-hidden="true"><circle class="port out" cx="5" cy="7" r="3.5"/><path class="trs" d="M9 7h20M24 3l5 4-5 4"/></svg>';
  function rows() {
    const s = S(), open = st().open, here = s.path.join('/'), one = place(), on = new Set(one ? [one] : s.sel.map((q) => s.path.concat(q.b || q.n || '?').join('/'))), out = [];
    const row = (p, d, o) => out.push(`<div class="trr${on.has(p) ? ' on' : ''}${o.off ? ' off' : ''}${o.box && p === here || !p && !here ? ' here' : ''}" role="treeitem" aria-level="${d + 1}" aria-selected="${on.has(p)}"${o.key ? ` aria-expanded="${o.op}"` : ''} data-tr="${esc(p)}" style="--d:${d}"><i class="trg"></i>`
      + (o.key ? `<button type="button" class="trc${o.op ? ' op' : ''}" data-trt="${esc(o.key)}" tabindex="-1" aria-label="${esc(t(o.op ? 'tr_close' : 'tr_open', o.plain))}" title="${esc(t(o.op ? 'tr_close' : 'tr_open', o.plain))}">${CHEV}</button>` : '<i class="trc"></i>')
      + (ren && ren.p === p ? `<span class="trb"><i class="tri">${o.icon}</i><input class="fld" data-k="tr-name" data-trname="1" value="${esc(ren.v)}" placeholder="${esc(o.ask || t('sb_name'))}" aria-label="${esc(t('sb_name'))}" maxlength="60" spellcheck="false" autocapitalize="off" autocomplete="off" enterkeyhint="done"></span>`
        : `<button type="button" class="trb" data-trp="${esc(p)}" title="${esc(o.plain + (o.kind ? ' · ' + o.kind : ''))}">${o.icon ? `<i class="tri">${o.icon}</i>` : ''}<b>${o.html}</b>${o.kind ? `<span>${esc(o.kind)}</span>` : ''}</button>`) + '</div>');
    const part = (c, pre, d, off) => {
      const L = c.blocks, order = [...L.filter((b) => b.type === 'inp'), ...L.filter((b) => !X.isPort(b)), ...L.filter((b) => b.type === 'outp')], notes = c.notes || [];
      if (!order.length && !notes.length) out.push(`<p class="trno" style="--d:${d}">${esc(t(d > 1 ? 'tr_emptybox' : 'tr_empty'))}</p>`);
      for (const b of order) {
        const p = pre + b.id, nm = named(b) && nameOf(b), box = b.type === 'sub', sigs = many(b), gone = off || !!b.off, plain = nm ? (box ? nm : D.dispName(nm)) : kind(b);
        // (the branch of a box is closed until it is opened; the signals of a block are shown until they are put away: « !b2 »)
        const key = box ? p : sigs ? '!' + p : '', op = box ? open.has(p) : sigs && !open.has(key);
        row(p, d, { box, key, op, ask: box || X.isPort(b) ? '' : t('b_name'), off: gone, icon: icon(b), plain, html: nm ? (box ? esc(nm) : D.nameHTML(nm)) : esc(plain), kind: nm ? kind(b) : '' });
        if (box && op) part(X.defOf(b), p + '/', d + 1, gone);
        if (sigs && op) outsOf(b).forEach((n, k) => row(p + ':' + k, d + 1, { icon: SIG, ask: t('b_name'), off: gone, plain: D.dispName(n), html: D.nameHTML(n), kind: t('tr_out') }));
      }
      for (const n of notes) row(pre + n.id, d, { icon: `<span class="trn">${TN.ICON.doc}</span>`, plain: noteName(n), html: esc(noteName(n)), kind: TN.tr('block', BQ.lang) });
    };
    row('', 0, { plain: s.root.name || t('untitled'), html: esc(s.root.name || t('untitled')), kind: t('tr_main') });
    part(s.root, '', 1, false);
    return out.join('');
  }
  /** What is selected, or that nothing is; its settings, its name */
  function bar() {
    const A = app(), s = S(), b = A.selBlock(), n = A.selNote(), w = A.selWire(), can = !!n || (!!b && canName(b) !== null), ok = b && outK(), src = w && A.block(w.from[0]);
    const what = b && ok !== null ? D.nameHTML(outsOf(b)[ok]) + ' · ' + esc(t('tr_out')) : b ? panel.blockLabelHTML(named(b) ? Object.assign({}, b, { name: nameOf(b) }) : Object.assign({}, b, { name: '' })) : n ? esc(noteName(n)) : w ? esc(t('wire_title')) + ' ' + D.nameHTML((src && src.name) || '') : s.sel.length ? esc(t('ctx_multi', s.sel.length)) : '';
    // (the name of a common block is the one of its output signal: the button says so — asked by Franco, 31/12/2026)
    const sig = !!b && can && b.type !== 'sub' && !X.isPort(b), rn = t(sig ? 'tr_rensig' : 'tab_rename');
    const o = ren && s.path.length ? BQ.subui.others(X.boxAt(s.root, s.path)) : [];
    return `<div class="trbar${what ? '' : ' none'}"><p class="${what ? 'sel' : ''}">${what || esc(t('none_title'))}</p>
      <button type="button" class="btn sm" data-tract="props"${b || n || w ? '' : ' disabled'} title="${esc(t('tr_props'))}" aria-label="${esc(t('tr_props'))}">⚙ <span class="lg">${esc(t('tr_props'))}</span><span class="sh">${esc(t('tr_props_s'))}</span></button>
      <button type="button" class="btn sm" data-tract="rename"${can ? '' : ' disabled'} title="${esc(rn + ' (F2)')}">✎ ${esc(rn)}</button>
      ${b && !can ? `<small>${esc(t(b.type !== 'ss' ? 'tr_noname' : many(b) && ok === null ? 'tr_pickout' : 'tr_eqname'))}</small>` : o.length ? `<small>${esc(t('tr_linked', o.join(', ')))}</small>` : ''}</div>`;
  }
  /** Opens the branches above a place (and the place itself: the box one has just entered) */
  const unfold = (p, itself) => { const ids = split(p); for (let i = 1; i < ids.length + (itself ? 1 : 0); i++) st().open.add(ids.slice(0, i).join('/')); };
  const keyNow = () => app().tabIdx + ':' + S().path.join('/') + ':' + JSON.stringify([S().sel, outK()]);
  let move = false;
  panel.tabs.tree = () => {
    const fresh = !$('#pbody .trl'), k = keyNow(), p = place();
    if (ren && ren.p !== p) ren = null;
    move = fresh || k !== last;
    if (move) { last = k; unfold(S().path.join('/'), true); }     // (a branch closed by hand stays closed until the selection changes)
    return bar() + `<div class="trw"><div class="trl" role="tree" aria-label="${esc(t('tab_tree'))}">${rows()}</div><div class="trsb" aria-hidden="true"><i></i></div></div>`;
  };
  panel.after.tree = () => {
    const l = $('#pbody .trl'), s = S();
    if (l !== seen) { seen = l; l.scrollTop = st().top; l.addEventListener('scroll', () => { st().top = l.scrollTop; thumb(); }, { passive: true }); if (root.ResizeObserver) new ResizeObserver(thumb).observe(l); }
    const p = place() || (s.path.length && !s.sel.length ? s.path.join('/') : null), r = move && p && l.querySelector(`[data-tr="${root.CSS.escape(p)}"]`);
    if (r) r.scrollIntoView({ block: 'nearest' });
    thumb();
  };
  /** The scrollbar, drawn by the app: wide, and always there */
  function thumb() {
    const l = $('#pbody .trl'), i = $('#pbody .trsb i');
    if (!l || !l.clientHeight) return;
    const H = l.clientHeight, over = l.scrollHeight - H, h = Math.max(28, H * H / l.scrollHeight);
    i.parentNode.classList.toggle('all', over <= 1);
    i.style.height = h + 'px'; i.style.top = (over > 0 ? (H - h) * l.scrollTop / over : 0) + 'px';
  }

  // ---------------------------------------------------------------------------------------------------
  // What it does
  // ---------------------------------------------------------------------------------------------------
  function goTo(p) {
    const A = app(), s = S(), ids = split(p), [id, k] = (ids.pop() || '').split(':');
    BQ.editor.cancel();
    if (s.sheet === 'full' || s.sheet === 'max') s.sheet = 'half';                     // (a phone: the diagram is there to be seen)
    A.go(ids);
    if (!id) { A.select(null); return; }
    const b = A.block(id);
    s.outSel = k ? { b: id, k: +k } : null;
    A.select(b ? { b: id } : { n: id }, { keepTab: true });
    if (b) setTimeout(() => { if (A.selBlock() === b) A.reveal(b); }, 40);     // (the bar of a box comes above the diagram, which is fitted again)
  }
  function start() {
    const A = app(), b = A.selBlock(), n = A.selNote(), p = place(), v = n ? noteName(n) : b ? canName(b) : null;
    if (v === null) return;
    unfold(p); ren = { p, v };
    panel.render();
    const f = $('#pbody [data-trname]');
    if (f) { f.focus({ preventScroll: true }); f.select(); f.scrollIntoView({ block: 'nearest' }); }
  }
  /** The name is taken (keep) or left as it was. The rules are those of the field « Nom » of the tab Bloc. */
  function finish(keep) {
    const A = app(), r = ren, m = S().model;
    if (!r) return;
    ren = null;
    const b = A.selBlock(), n = A.selNote(), v = r.v.trim();
    if (!keep || !v || r.p !== place()) { panel.render(); return; }
    if (n) { if (v !== noteName(n)) { A.checkpoint(t('act_name')); n.title = TN.put(n.title, BQ.lang, v); BQ.notes.changed(); } else panel.render(); return; }
    if (b.type === 'ss') { const old = canName(b), nm = v.replace(/\s+/g, '_'); if (nm !== old && !panel.ssRename(b, old, nm)) A.toast(t('tr_badname', nm)); panel.render(); return; }
    const old = b.name || '', box = b.type === 'sub', port = X.isPort(b);
    let nm = box ? X.oneLine(v.replace(/·/g, ' ')) : port ? BQ.subui.portName(v) : v.replace(/\s+/g, '_');
    if (!nm || nm === old) { panel.render(); return; }
    if (box || port) nm = X.uniq(nm, new Set(m.blocks.filter((q) => q !== b && (box ? !X.isPort(q) : q.type === b.type)).map((q) => q.name)));
    A.edit(t('act_name'), () => {
      const own = BL.ownName(b);
      b.name = nm;
      if (b.type === 'integ') b.p.rv = BL.ownRename(b.p.rv, own, BL.ownName(b));     // (the formula of its new value calls it by its name)
      if (b.nl && X.lines(b).length < 2) delete b.nl;
    }, null, { hard: true });
    if (box) A.renderPalette();
  }
  const props = () => { const A = app(), b = A.selBlock(), n = A.selNote(); if (b) A.openBlock(b.id); else if (n) A.openNote(n.id); else { S().tab = 'bloc'; A.refresh(); } };
  const toggle = (p, on) => { const o = st().open; if (on === undefined ? !o.has(p) : on) o.add(p); else o.delete(p); panel.render(); };

  panel.on('click', (e) => {
    const q = (a) => { const el = e.target.closest('[data-' + a + ']'); return el ? el.dataset[a] : null; };
    if (S().tab !== 'tree') return false;
    const c = q('trt'), p = q('trp'), a = q('tract');
    if (c !== null) toggle(c); else if (p !== null) goTo(p); else if (a) (a === 'props' ? props : start)(); else return false;
    return true;
  });
  // (the rows do not take the keyboard from the diagram when they are pressed; a name being written is taken first)
  panel.on('mousedown', (e) => { if (S().tab !== 'tree' || e.target.closest('input')) return false; if (e.target.closest('button')) { if (ren) finish(true); e.preventDefault(); return true; } return false; });
  panel.on('input', (e) => { if (!e.target.dataset.trname) return false; if (ren) ren.v = e.target.value; return true; });
  panel.on('focusout', (e) => { if (!e.target.dataset || !e.target.dataset.trname) return false; setTimeout(() => { const a = document.activeElement; if (ren && !(a && a.dataset.trname)) finish(true); }, 0); return true; });
  {
    let drag = null;
    const go = (e) => { const l = $('#pbody .trl'), r = $('#pbody .trsb').getBoundingClientRect(), h = $('#pbody .trsb i').offsetHeight; l.scrollTop = (e.clientY - r.top - drag) / Math.max(1, r.height - h) * (l.scrollHeight - l.clientHeight); };
    panel.on('pointerdown', (e) => { const b = e.target.closest('.trsb'); if (!b) return false; const i = b.firstChild.getBoundingClientRect(); drag = e.target === b.firstChild ? e.clientY - i.top : i.height / 2; b.setPointerCapture(e.pointerId); go(e); return true; });
    document.addEventListener('pointermove', (e) => { if (drag !== null && $('#pbody .trsb')) go(e); });
    for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { drag = null; });
  }
  document.addEventListener('keydown', (e) => {
    if (!S() || S().tab !== 'tree' || !e.target.closest) return;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); }, r = e.target.closest('.trr');
    if (e.target.dataset.trname) { if (e.key === 'Enter' && !e.isComposing) { stop(); finish(true); } else if (e.key === 'Escape') { stop(); finish(false); } return; }
    if (e.key === 'F2' && $('#modal').hidden && !e.target.closest('input, textarea, select')) { stop(); start(); return; }
    if (!r || e.ctrlKey || e.metaKey || e.altKey || !/^Arrow/.test(e.key)) return;       // (a row reached with Tab: the arrows go along the tree)
    stop();
    const L = [...document.querySelectorAll('#pbody .trr')], i = L.indexOf(r), p = r.dataset.tr, focus = (el) => { const b = el && el.querySelector('.trb'); if (b) { b.focus(); el.scrollIntoView({ block: 'nearest' }); } };
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') focus(L[i + (e.key === 'ArrowDown' ? 1 : -1)]);
    else if (e.key === 'ArrowRight' ? r.getAttribute('aria-expanded') === 'false' : r.getAttribute('aria-expanded') === 'true') { toggle(r.querySelector('.trc').dataset.trt); focus($(`#pbody [data-tr="${root.CSS.escape(p)}"]`)); }
    else if (e.key === 'ArrowRight') focus(r.hasAttribute('aria-expanded') ? L[i + 1] : null);
    else focus(L.find((q) => p && q.dataset.tr === (/:\d+$/.test(p) ? p.replace(/:\d+$/, '') : split(p).slice(0, -1).join('/'))));
  }, true);
})(window);
