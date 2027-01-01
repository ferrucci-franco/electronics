/* The list of the parameters, where a value is typed (asked by Franco, 30/12/2026: « ahora hay que recordar el
 * nombre del parámetro »). A field that accepts a parameter has a button that opens the list: name, description,
 * value, those of the unit of the field first; a click writes the name. The list also opens by itself when a letter
 * is typed, and keeps the names, or the descriptions, that begin like it.
 *
 *   wrap(input, unit, cls)  the HTML of a field with its button (the input has a data-k or an id)
 *   button(selector)        a button with its text, for the formulas and equations written in a text box
 *   fields of Paramètres itself (an expression, a number) only get the list while a name is typed */
(function (root) {
  'use strict';
  const BQ = root.BQ, E = BQ.expr, P = BQ.params, U = BQ.units, D = BQ.draw, TE = BQ.textedit, esc = D.esc, t = (...a) => BQ.t(...a);
  const app = () => BQ.app, ID = E.IDC;
  const CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg>';
  const RE_PRE = new RegExp('[' + ID + '][' + ID + '0-9]*$'), RE_POST = new RegExp('^[' + ID + '0-9]*');
  const RE_NUM = /^\s*[-+−]?[\d.,]*(e[-+]?\d*)?\s*$/i;
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const coarse = () => !!(root.matchMedia && root.matchMedia('(pointer:coarse)').matches);
  // the list on show: key and unit of its field, what is typed, the row chosen (moved: with the arrows)
  let on = null, pop = null, items = [];

  const keyOf = (f) => (f.dataset.k ? '[data-k="' + root.CSS.escape(f.dataset.k) + '"]' : f.dataset.edta ? '[data-edta="' + f.dataset.edta + '"]' : '#' + root.CSS.escape(f.id));
  const exp = (key) => `aria-haspopup="listbox" aria-expanded="${!!on && on.key === key}"`;
  function wrap(input, unit, cls) {
    const m = /\sdata-k="([^"]+)"/.exec(input), i = m ? null : /\sid="([^"]+)"/.exec(input), key = m ? '[data-k="' + root.CSS.escape(m[1]) + '"]' : i ? '#' + root.CSS.escape(i[1]) : '';
    return `<span class="ppf${cls ? ' ' + cls : ''}">${input}<button type="button" class="ppb" data-ppb="1" data-ppu="${esc(unit || '')}" title="${esc(t('pp_show'))}" aria-label="${esc(t('pp_show'))}" ${exp(key)}>${CHEV}</button></span>`;
  }
  const button = (sel) => `<button type="button" class="btn sm ppt" data-ppt="${esc(sel)}" title="${esc(t('pp_show'))}" ${exp(sel)}>${esc(t('tab_params'))}${CHEV}</button>`;

  /** The field an element is, when names are looked for while it is typed in. */
  const fieldOf = (e) => (e && e.matches && (e.matches('.ppf > input') || e.matches('#pbody input[data-lf^="expr:"], #pbody input[data-litn]')) ? e : null);
  const unitOf = (f) => { const b = f.parentElement.querySelector(':scope > .ppb'); return b ? b.dataset.ppu : ''; };

  function params(f) {
    const pm = app().run.pm, own = f && (f.dataset.litn != null ? +f.dataset.litn : /^expr:/.test(f.dataset.lf || '') ? +f.dataset.lf.slice(5) : -1), out = [];
    for (const L of pm.defs.values()) {
      if (L.i === own) continue;
      const v = pm.vals.get(L.name);
      let val = '', d = null;
      if (v && v.m) val = t('pp_matrix', v.r, v.c);
      else if (v) { const q = P.dispVal(L, v); d = v.d; val = BQ.fmt(q.x) + (q.u ? ' ' + q.u.replace(/\*/g, '·').replace(/\^2(?!\d)/g, '²').replace(/\^3(?!\d)/g, '³') : ''); }
      else val = '✕';
      out.push({ name: L.name, desc: L.comment || '', val, d });
    }
    return out;
  }
  /** The name at the caret: { s, e, t }, where t is what is written of it before the caret. */
  function word(f) {
    const v = f.value, p = f.selectionStart == null ? v.length : f.selectionStart, a = RE_PRE.exec(v.slice(0, p)), z = RE_POST.exec(v.slice(p))[0];
    return a ? { s: a.index, e: p + z.length, t: a[0] } : { s: p, e: /^\d/.test(z) ? p : p + z.length, t: '' };
  }
  /** Names that mean something in the field without being parameters: Enter leaves them as they are typed. */
  function local(f, w) {
    if (/^(u[1-4]?|t|pi|π|e)$/.test(w) || w in E.SOFT || E.FN[w] || E.wordOf(w)) return true;
    const b = app().selBlock(), BL = BQ.blocks;
    if (!b || !f.closest('#pbody')) return false;
    if (b.type === 'integ') return w === BL.ownName(b);
    if (b.type === 'ifelse') return BL.ifOf(b).pre.some((q) => q.name === w);
    if (b.type === 'ss' && b.p.mode !== 'lin') { const R = BL.ssOf(b); return R.inputs.includes(w) || R.states.some((q) => q.name === w) || R.aux.some((q) => q.name === w); }
    return false;
  }
  /** The operators of a condition (a button with data-ppo: how its input is called), above the parameters: each with an
   *  example, and the sign that means the same. Shown with the whole list, not while a name is typed. */
  const inputOf = (f) => { const b = f.closest('.ppf') && f.parentElement.querySelector(':scope > .ppb'); return (b && b.dataset.ppo) || ''; };
  const opRows = (u) => [['AND', `${u} > 0 AND ${u} < 3`, '&&'], ['OR', `${u} < 0 OR ${u} > 3`, '||'], ['XOR', `${u} > 0 XOR t > 2`, ''], ['NOT', `NOT (${u} > 3)`, '!']];
  /** What the list holds: [{ h: title, L: parameters }]. q: what is typed; without it, everything. */
  function groups(f, q) {
    const L = params(f), un = unitOf(f), u = un ? U.parse(un) : null;
    if (q) {
      const n = norm(q.replace(/µ/g, 'μ'));
      const rank = (x) => (x.name === q ? 0 : norm(x.name).startsWith(n) || (TE.hasGreek(x.name) && norm(TE.spell(x.name)).startsWith(n)) ? 1 : n.length > 2 && norm(x.desc).split(/[^a-z0-9]+/).some((w) => w.startsWith(n)) ? 2 : 3);
      for (const x of L) x.r = rank(x);
      return [{ h: '', L: L.filter((x) => x.r < 3).sort((a, b) => a.r - b.r) }];
    }
    const same = u && !u.err ? L.filter((x) => x.d && E.dimEq(x.d, u.d)) : [], rest = L.filter((x) => !same.includes(x));
    return !same.length ? [{ h: '', L }] : [{ h: t('pp_same', un), L: same }].concat(rest.length ? [{ h: t('pp_rest'), L: rest }] : []);
  }

  function make() {
    pop = document.createElement('div');
    pop.id = 'paramPop'; pop.className = 'pppop'; pop.hidden = true;
    document.body.appendChild(pop);
    pop.addEventListener('mousedown', (e) => e.preventDefault());                       // (the field keeps its caret)
    pop.addEventListener('click', (e) => { const i = e.target.closest('[data-ppi]'), f = field(); if (i && f) pick(items[+i.dataset.ppi], f); });
    // the scrollbar is drawn by the app: wide, and there as long as something is out of sight
    pop.addEventListener('scroll', bar, true);
    const go = (e) => { const l = pop.querySelector('.ppl'), b = pop.querySelector('.ppsb'), r = b.getBoundingClientRect(), h = b.firstChild.offsetHeight; l.scrollTop = (e.clientY - r.top - h / 2) / Math.max(1, r.height - h) * (l.scrollHeight - l.clientHeight); };
    let drag = false;
    pop.addEventListener('pointerdown', (e) => { const b = e.target.closest('.ppsb'); if (!b) return; drag = true; b.setPointerCapture(e.pointerId); go(e); });
    pop.addEventListener('pointermove', (e) => { if (drag) go(e); });
    for (const k of ['pointerup', 'pointercancel']) pop.addEventListener(k, () => { drag = false; });
  }
  function bar() {
    const l = pop.querySelector('.ppl'), b = pop.querySelector('.ppsb');
    if (!l) return;
    const H = l.clientHeight, over = l.scrollHeight - H;
    b.hidden = over <= 1;
    if (over <= 1) return;
    const h = Math.max(28, H * H / l.scrollHeight);
    b.firstChild.style.height = h + 'px'; b.firstChild.style.top = (H - h) * l.scrollTop / over + 'px';
  }
  const field = () => { if (!on) return null; if (!on.f.isConnected) on.f = document.querySelector(on.key); return on.f; };
  const expanded = () => document.querySelectorAll('.ppb, .ppt').forEach((b) => b.setAttribute('aria-expanded', String(!!on && (b.dataset.ppt ? b.dataset.ppt === on.key : keyOf(b.previousElementSibling) === on.key))));
  function close() { if (!on) return; on = null; items = []; pop.hidden = true; expanded(); }
  function mark(scroll) {
    pop.querySelectorAll('.ppi').forEach((e, k) => { const yes = k === on.sel; e.classList.toggle('on', yes); e.setAttribute('aria-selected', String(yes)); if (yes && scroll) e.scrollIntoView({ block: 'nearest' }); });
  }
  /** from: the button, when the list is not for a field with its own. */
  function show(f, q, from) {
    if (!pop) make();
    const G = groups(f, q), u = q ? '' : inputOf(f), none = !G.some((g) => g.L.length);
    if (u) { if (!G[0].h) G[0].h = t('tab_params'); G.unshift({ h: t('fx_g_op'), L: opRows(u).map(([name, desc, val]) => ({ op: true, name, desc, val })) }); }
    const L = G.flatMap((g) => g.L);
    if (q && (!L.length || (L.length === 1 && L[0].name === q))) { close(); return; }
    on = { f, q, key: from ? from.dataset.ppt : keyOf(f), at: from || null, sel: q && L[0].r < 2 && !local(f, q) ? 0 : -1, moved: false };
    items = L;
    let k = 0;
    pop.innerHTML = '<div class="ppl" role="listbox" aria-label="' + esc(t('tab_params')) + '">' + G.map((g) => (g.h ? `<div class="pph">${esc(g.h)}</div>` : '')
      + g.L.map((x) => `<button type="button" tabindex="-1" class="ppi${x.op ? ' ppop' : ''}" role="option" data-ppi="${k++}" data-name="${esc(x.name)}"><b>${x.op ? x.name : D.nameHTML(x.name)}</b><span>${esc(x.desc)}</span><em>${esc(x.val)}</em></button>`).join('')).join('')
      + (!none ? '' : `<p class="ppno">${esc(t('pp_none'))}</p>`) + '</div><div class="ppsb" aria-hidden="true"><i></i></div>';
    pop.hidden = false;
    place();
    if (on) { mark(); expanded(); }
  }
  /** Under the field, or above it where there is more room (a phone with its keyboard out). */
  function place() {
    const f = field();
    if (!f) { close(); return; }
    const a = on.at ? (on.at.isConnected ? on.at : document.querySelector(`[data-ppt="${root.CSS.escape(on.key)}"]`) || f) : f.closest('.ppf') || f, vv = root.visualViewport;
    let r = a.getBoundingClientRect();
    // (scrolled out of the box that holds it: nothing to hang from any more)
    const host = a.closest('.pbody, .mbox'), hr = host && host.getBoundingClientRect();
    if (hr && (r.bottom < hr.top || r.top > hr.bottom)) { close(); return; }
    // (the button of a short formula: the list leaves the formula itself in sight)
    const ed = on.at && f.closest('.edwrap'), er = ed && ed.getBoundingClientRect();
    if (er && er.height < 140) r = { left: r.left, right: r.right, top: Math.min(r.top, er.top), bottom: Math.max(r.bottom, er.bottom) };
    const top = vv ? vv.offsetTop : 0, H = top + (vv ? vv.height : root.innerHeight), W = root.innerWidth;
    const row = a.closest('.row, .ifl, .ssst, .ssr, .row3, .ewf, .bloc, .eql'), rr = row ? row.getBoundingClientRect() : r;
    const w = Math.min(W - 16, Math.max(300, Math.min(460, rr.right - r.left)));
    const below = H - r.bottom - 12, above = r.top - top - 12, up = below < 200 && above > below, l = pop.querySelector('.ppl');
    pop.style.width = w + 'px'; pop.style.left = Math.max(8, Math.min(r.left, W - w - 8)) + 'px';
    l.style.maxHeight = Math.max(80, Math.min(340, up ? above : below)) + 'px';
    pop.style.top = (up ? r.top - 4 - pop.offsetHeight : r.bottom + 4) + 'px';
    bar();
  }
  /** Where the caret was when a field was left, if nothing has changed in it since; else its end. */
  const caret = (f) => { const c = f._ppc, v = f.value; return c && c.k === keyOf(f) && c.v === v ? c.p : v.length; };
  const leave = (f) => { if (f.selectionEnd != null) f._ppc = { k: keyOf(f), v: f.value, p: f.selectionEnd }; };
  /** The name is added to what is written, at the caret (Franco, 31/12/2026: « no debería reemplazar, sino agregar »).
   *  It takes the place only of a number alone, of the part that is selected, or of a name that is being typed. Next to a value,
   *  without an operator between them, it is a product: « a*sqrt(u) » then g gives « a*sqrt(u)*g ». */
  function choose(name, f) {
    const v = f.value, area = f.tagName === 'TEXTAREA', focused = document.activeElement === f;
    if (!focused && !area) { const p = caret(f); f.setSelectionRange(p, p); }
    // (a field all selected: the app does it when a block is opened, nobody chose to erase it)
    if (f.selectionStart === 0 && f.selectionEnd === v.length) f.setSelectionRange(v.length, v.length);
    const w = word(f), whole = v.slice(w.s, w.e);
    let s = w.s, e = w.e;
    if (f.selectionEnd > f.selectionStart) { s = f.selectionStart; e = f.selectionEnd; }
    else if (!v.includes('\n') && RE_NUM.test(v)) { s = 0; e = v.length; }
    else if (!on.q && (!w.t || app().run.pm.defs.has(whole) || local(f, whole))) s = e = w.t ? w.e : f.selectionStart;
    const near = new RegExp('[' + ID + '0-9.)\\]]$'), next = new RegExp('^[' + ID + '0-9.(]');
    name = (near.test(v.slice(0, s)) ? '*' : '') + name;
    const tail = next.test(v.slice(e)) ? '*' : '';
    close();
    f.value = v.slice(0, s) + name + tail + v.slice(e);
    f.setSelectionRange(s + name.length, s + name.length);
    f.dispatchEvent(new Event('input', { bubbles: true }));
    if (f.dataset.lf || f.dataset.litn != null) f._ppk = true;                          // (these are read when they are left)
    if (f.dataset.edta) { app().S.ed.comp = null; BQ.panel.render({ soft: true }); }     // (the completion of the text has nothing to add)
    const g = f.isConnected ? f : null;
    if (g && focused) g.setSelectionRange(s + name.length, s + name.length);
    else if (g) f._ppc = { k: keyOf(f), v: f.value, p: s + name.length };
  }

  const pick = (x, f) => (x.op ? operator(x.name, f) : choose(x.name, f));
  /** An operator at the caret, with its spaces. NOT takes what is selected in its parentheses; empty, they get the caret. */
  function operator(w, f) {
    const v = f.value, focused = document.activeElement === f, all = f.selectionStart === 0 && f.selectionEnd === v.length;
    let s = focused ? f.selectionStart : caret(f), e = focused ? f.selectionEnd : s;
    if (all && w !== 'NOT') s = e = v.length;
    const sel = w === 'NOT' ? v.slice(s, e) : '', pre = s && !/[\s(]/.test(v[s - 1]) ? ' ' : '', post = /^[\s)]/.test(v.slice(e)) || (w === 'NOT' && e === v.length) ? '' : ' ';
    const txt = pre + (w === 'NOT' ? 'NOT (' + sel + ')' : w) + post;
    let c = s + txt.length;
    if (w === 'NOT' && !sel) c -= post.length + 1; else if (!post && /\s/.test(v[e] || '')) c++;
    close();
    f.value = v.slice(0, s) + txt + v.slice(e);
    f.setSelectionRange(c, c);
    f.dispatchEvent(new Event('input', { bubbles: true }));
    if (focused && f.isConnected) f.setSelectionRange(c, c); else f._ppc = { k: keyOf(f), v: f.value, p: c };
  }

  function press(b) {
    const txt = b.dataset.ppt, f = txt ? document.querySelector(txt) : b.previousElementSibling, key = txt || keyOf(f);
    if (on && on.key === key) { close(); return; }
    if (!coarse() && document.activeElement !== f) {
      const never = !f._ppseen, p = f.tagName === 'TEXTAREA' ? f.value.length : caret(f);  // (a text never clicked in: at its end, not at its start)
      f.focus({ preventScroll: true });
      if (f.tagName !== 'TEXTAREA' || never) f.setSelectionRange(p, p);
    }
    show(f, '', txt ? b : null);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('mousedown', (e) => {
      if (e.target.closest('.ppb, .ppt')) e.preventDefault();                           // the field keeps its caret
      else if (on && !e.target.closest('#paramPop')) close();
    }, true);
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.ppb, .ppt'); if (b) { e.preventDefault(); press(b); } });
    // (only what a person types: the animated guide and the app itself write in the fields too)
    document.addEventListener('input', (e) => { const f = fieldOf(e.target); if (!f || !e.isTrusted) return; const q = word(f).t; if (q) show(f, q); else close(); });
    document.addEventListener('focusin', (e) => { if (e.target.tagName === 'TEXTAREA') e.target._ppseen = true; if (on && e.target !== field() && !e.target.closest('#paramPop')) close(); });
    document.addEventListener('focusout', (e) => {
      const f = e.target;
      if (f.matches && f.matches('.ppf > input')) leave(f);
      if (f._ppk) { f._ppk = false; f.dispatchEvent(new Event('change', { bubbles: true })); }
      if (on && f === on.f) setTimeout(() => { if (on && document.activeElement !== field()) close(); }, 0);
    }, true);
    document.addEventListener('change', (e) => { if (e.isTrusted) e.target._ppk = false; }, true);
    document.addEventListener('keydown', (e) => {
      const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if (on && e.key === 'Escape') { stop(); close(); return; }
      const f = on ? (e.target === field() ? on.f : null) : fieldOf(e.target);
      if (!f || e.ctrlKey || e.metaKey) return;
      if (!on) { if (e.key === 'ArrowDown' && f.tagName === 'INPUT') { stop(); show(f, ''); on.sel = items.length ? 0 : -1; on.moved = true; mark(true); } return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) { stop(); const n = items.length; on.sel = e.key === 'ArrowDown' ? (on.sel + 1) % n : (on.sel <= 0 ? n : on.sel) - 1; on.moved = true; mark(true); }
      else if (e.key === 'Enter' && on.sel >= 0 || e.key === 'Tab' && on.moved) { stop(); pick(items[on.sel], f); }
      else if (e.key === 'Enter' && f.tagName === 'INPUT') close();
      else if (on.at) close();                                                          // (a text box: it is typed in again)
    }, true);
    document.addEventListener('scroll', (e) => { if (on && !pop.contains(e.target)) place(); }, true);
    root.addEventListener('resize', () => { if (on) place(); });
    if (root.visualViewport) root.visualViewport.addEventListener('resize', () => { if (on) place(); });
  }
  BQ.parampick = { wrap, button, close, isOpen: () => !!on };
})(window);
