/* Text editor of the app: a plain <textarea> with, behind it, the same text coloured; line numbers on the
 * left, a margin of results on the right (cahier §6.3). Used by the Paramètres tab and by the block
 * « Équations d'état ». The panel re-renders it by patching the coloured layer and the margin, never the
 * textarea, so typing is not disturbed. Also: completion (units after « [ », names, Greek letters by name). */
(function (root) {
  'use strict';
  const BQ = root.BQ, E = BQ.expr, esc = BQ.draw.esc;
  const GREEK = [['α', 'alpha'], ['β', 'beta'], ['γ', 'gamma'], ['δ', 'delta'], ['ε', 'epsilon'], ['ζ', 'zeta'], ['η', 'eta'], ['θ', 'theta'], ['κ', 'kappa'], ['λ', 'lambda'],
    ['μ', 'mu'], ['ν', 'nu'], ['ξ', 'xi', 'ksi'], ['π', 'pi'], ['ρ', 'rho'], ['σ', 'sigma'], ['τ', 'tau'], ['φ', 'phi'], ['ψ', 'psi'], ['ω', 'omega'], ['Δ', 'Delta'], ['Φ', 'Phi'], ['Ω', 'Omega']];
  const GNAME = Object.fromEntries(GREEK.map((g) => [g[0], g[1]]));
  const spell = (n) => [...n].map((c) => GNAME[c] || c).join('');
  const hasGreek = (n) => [...n].some((c) => GNAME[c]);
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const RE_IDEND = new RegExp('[' + E.IDC + '][' + E.IDC + '0-9]*$'), RE_IDREST = new RegExp('^[' + E.IDC + '0-9]*'), RE_OPEND = new RegExp('[0-9.)\\]\'' + E.IDC + ']$');

  function paint(raw, c, fl, ghost) {
    const n = raw.length;
    let h = '', j = 0;
    const cls = (k) => [c[k], fl[k] & 1 ? 'u-err' : fl[k] & 2 ? 'u-warn' : ''].filter(Boolean).join(' ');
    while (j < n) {
      let k = j;
      const cl = cls(j);
      while (k < n && cls(k) === cl) k++;
      const txt = esc(raw.slice(j, k));
      h += cl ? `<span class="${cl}">${txt}</span>` : txt;
      j = k;
    }
    if (ghost) h += `<span class="ghost">${esc(ghost)}</span>`;
    return h || '&#8203;';
  }
  function colourExpr(src, off, c, names, set) {
    let toks = null;
    try { toks = E.tokenize(src, off); } catch (e) { toks = null; }
    if (!toks) { let mm; const re = /\d+(?:[.,]\d+)?/g; while ((mm = re.exec(src))) set(off + mm.index, off + mm.index + mm[0].length, 't-num'); return; }
    for (const tk of toks) set(tk.s, tk.e, tk.t === 'num' ? 't-num' : tk.t === 'id' && !tk.w ? (E.FN[tk.v] ? 't-fn' : tk.v in E.CONST || (tk.v in E.SOFT && names && !names.has(tk.v)) ? 't-cst' : !names || names.has(tk.v) ? 't-par' : 't-unk') : '[];'.includes(tk.t) ? 't-br' : 't-op');
  }
  /** One line of the parameters text, coloured. quiet: no underline (the line is being typed). */
  function paramLineHTML(L, names, quiet) {
    const raw = L.raw, n = raw.length, c = new Array(n).fill(''), fl = new Array(n).fill(0);
    const set = (s, e, k) => { for (let j = Math.max(0, s); j < Math.min(n, e); j++) c[j] = k; };
    if (L.kind === 'section') set(0, n, 't-sec');
    else {
      if (L.cs >= 0) set(L.cs, n, 't-com');
      if (L.kind === 'assign') {
        set(L.nameS, L.nameE, 't-name');
        const eq = raw.indexOf('=', L.nameE);
        if (eq >= 0) set(eq, eq + 1, 't-op');
        if (L.exprS != null) colourExpr(raw.slice(L.exprS, L.exprE), L.exprS, c, names, set);
        if (L.unitS != null) { set(L.unitS, L.unitE, 't-unit'); c[L.unitS] = 't-ub'; if (raw[L.unitE - 1] === ']') c[L.unitE - 1] = 't-ub'; }
      }
    }
    if (!quiet) {
      for (const e of L.errs) for (let j = Math.max(0, e.s); j < Math.min(n, Math.max(e.e, e.s + 1)); j++) fl[j] |= 1;
      for (const w of L.warns) for (let j = Math.max(0, w.s); j < Math.min(n, Math.max(w.e, w.s + 1)); j++) fl[j] |= 2;
    }
    const g = quiet ? null : L.errs.find((e) => e.ghost);
    return paint(raw, c, fl, g ? g.ghost : null);
  }
  /** One line of a state-equations text, coloured. err: { s, e } to underline. */
  function ssLineHTML(raw, err, names) {
    const n = raw.length, c = new Array(n).fill(''), fl = new Array(n).fill(0);
    const set = (s, e, k) => { for (let j = Math.max(0, s); j < Math.min(n, e); j++) c[j] = k; };
    const [code, , cs] = BQ.params.splitComment(raw);
    if (cs >= 0) set(cs, n, 't-com');
    const kw = /^(\s*)(entr[ée]es?|entradas?|inputs?|sorties?|salidas?|outputs?)(\s*:)/i.exec(code);
    if (kw) { set(kw[1].length, kw[1].length + kw[2].length, 't-sec'); let mm; const re = /\[[^\]]*\]/g; while ((mm = re.exec(code))) set(mm.index, mm.index + mm[0].length, 't-unit'); }
    else {
      const eq = code.indexOf('=');
      if (eq >= 0) {
        set(0, eq, 't-name'); set(eq, eq + 1, 't-op');
        let rhs = code.slice(eq + 1), end = code.length;
        const mu = /\[[^\]]*\]\s*$/.exec(rhs);
        if (mu && RE_OPEND.test(rhs.slice(0, mu.index).trimEnd()) && /\(\s*0\s*\)\s*$/.test(code.slice(0, eq).trimEnd())) { set(eq + 1 + mu.index, end, 't-unit'); end = eq + 1 + mu.index; rhs = rhs.slice(0, mu.index); }
        colourExpr(rhs, eq + 1, c, names, set);
      }
    }
    if (err) for (let j = Math.max(0, err.s || 0); j < Math.min(n, Math.max(err.e == null ? n : err.e, (err.s || 0) + 1)); j++) fl[j] |= 1;
    return paint(raw, c, fl, null);
  }
  /** One line of a bare expression (formula of a source), coloured. */
  function exprLineHTML(raw, err, names) {
    const n = raw.length, c = new Array(n).fill(''), fl = new Array(n).fill(0);
    const set = (s, e, k) => { for (let j = Math.max(0, s); j < Math.min(n, e); j++) c[j] = k; };
    colourExpr(raw, 0, c, names, set);
    if (err) for (let j = Math.max(0, err.s || 0); j < Math.min(n, Math.max(err.e == null ? n : err.e, (err.s || 0) + 1)); j++) fl[j] |= 1;
    return paint(raw, c, fl, null);
  }
  /** rows: [{ html, gut, err, cur, dep }]. The textarea keeps its value between renders (data-edta). */
  function html(o) {
    const rows = o.rows;
    return `<div class="edwrap ${o.cls || ''}" data-ed="${o.id}" style="--n:${rows.length}">
      <div class="lnums" data-live="${o.id}-ln"><div class="in">${rows.map((r, i) => `<div class="r${r.cur ? ' cur' : ''}${r.err ? ' e' : ''}">${i + 1}</div>`).join('')}</div></div>
      <div class="code"><div class="hl" aria-hidden="true" data-live="${o.id}-hl">${rows.map((r) => `<div class="ln${r.cur ? ' cur' : ''}${r.dep ? ' dep' : ''}">${r.html}</div>`).join('')}</div><textarea class="ta" data-edta="${o.id}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="${esc(o.label || '')}">${esc(o.text)}</textarea><span class="measure"></span></div>
      ${o.noGut ? '' : `<div class="gut" data-live="${o.id}-gut"><div class="in">${rows.map((r) => r.gut || '<div class="g"></div>').join('')}</div></div>`}
    </div>`;
  }
  /** After a render: scroll positions of the layers follow the textarea; its value follows the model. */
  function sync(rootEl, texts) {
    rootEl.querySelectorAll('.edwrap').forEach((w) => {
      const ta = w.querySelector('.ta'), hl = w.querySelector('.hl');
      const want = texts && texts[w.dataset.ed];
      if (want != null && ta.value !== want) { const st = ta.scrollTop, sl = ta.scrollLeft, a = ta.selectionStart; ta.value = want; ta.scrollTop = st; ta.scrollLeft = sl; if (document.activeElement === ta) { const p = Math.min(a, want.length); ta.setSelectionRange(p, p); } }
      w.style.setProperty('--n', ta.value.split('\n').length);
      hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft;
      w.querySelectorAll('.lnums .in, .gut .in').forEach((e) => { e.style.transform = `translateY(${-ta.scrollTop}px)`; });
    });
  }
  const lineCol = (text, pos) => { const pre = text.slice(0, pos); return { line: (pre.match(/\n/g) || []).length, col: pos - (pre.lastIndexOf('\n') + 1) }; };
  const posOf = (text, line, col) => { const ls = text.split('\n'); let p = 0; for (let i = 0; i < line && i < ls.length; i++) p += ls[i].length + 1; return p + Math.min(col, (ls[line] || '').length); };
  function metrics(w) {
    if (!w._cw) { const m = w.querySelector('.measure'); m.textContent = 'M'.repeat(100); w._cw = m.offsetWidth / 100; w._lh = parseFloat(getComputedStyle(w.querySelector('.ta')).lineHeight); }
    return { cw: w._cw, lh: w._lh };
  }

  /** What may be completed at the caret: a unit (inside brackets after a value) or a name.
   *  names: [{ name, desc, val }]; o.lang: 0|1|2; o.recent: unit symbols. */
  function complete(text, pos, names, o) {
    o = o || {};
    const ls = text.lastIndexOf('\n', pos - 1) + 1;
    let le = text.indexOf('\n', pos);
    if (le < 0) le = text.length;
    const line = text.slice(ls, le), col = pos - ls, pre = line.slice(0, col);
    const [code] = BQ.params.splitComment(pre);
    if (code.length < pre.length) return null;
    const eq = o.anywhere ? -1 : pre.indexOf('=');
    if (!o.anywhere && eq < 0 && /[:(']/.test(pre)) return null;
    const lb = pre.lastIndexOf('['), rb = pre.lastIndexOf(']');
    if (o.units !== false && lb > eq && lb > rb) {
      const before = pre.slice(eq + 1, lb).trimEnd();
      if (before && RE_OPEND.test(before)) {
        const partial = pre.slice(lb + 1), after = line.slice(col), close = after.search(/[\]%]/), hasClose = close >= 0 && after[close] === ']';
        const items = BQ.units.search(partial, { lang: o.lang || 0, recent: o.recent, limit: 7 }).map((u) => ({ ins: u.sym, a: u.sym, b: u.name[o.lang || 0] + ' · ' + u.mag[o.lang || 0], c: u.ds && u.ds !== u.sym ? '= ' + u.ds : '' }));
        let head = null;
        if (partial.trim()) { const u = BQ.units.parse(partial); if (!u.err && !items.some((i) => i.ins === partial.trim())) head = '✓ ' + partial.trim() + ' = ' + (BQ.units.dimStr(u.d) || '1'); }
        return items.length || head ? { kind: 'unit', from: ls + lb + 1, to: hasClose ? ls + col + close : ls + col, hasClose, items, head } : null;
      }
    }
    const m = RE_IDEND.exec(pre);
    if (m && m.index > eq) {
      const rest = RE_IDREST.exec(line.slice(col))[0], p = norm(m[0]);
      const own = new RegExp('^\\s*([' + E.IDC + '][' + E.IDC + '0-9]*)').exec(line);
      const items = [];
      // before the « = » a name is being chosen: only the Greek letters are offered
      const naming = !o.anywhere && eq < 0;
      if (!naming) for (const nm of names) if (!(own && own[1] === nm.name && eq >= 0 && m.index < eq) && nm.name !== (own && eq >= 0 ? own[1] : null) && (norm(nm.name).startsWith(p) || (hasGreek(nm.name) && norm(spell(nm.name)).startsWith(p)))) items.push({ ins: nm.name, a: nm.name, b: nm.desc || '', c: nm.val || '' });
      if (m[0].length >= 2) for (const g of GREEK) if (g.slice(1).some((x) => norm(x).startsWith(p)) && !names.some((q) => q.name === g[0])) items.push({ ins: g[0], a: g[0], b: g[0] === 'π' ? 'π = 3.1416' : g[1], c: '' });
      if (!naming) for (const f of Object.keys(E.FN)) if (f.startsWith(p) && p.length >= 2) items.push({ ins: f + '()', back: 1, a: f + '( )', b: '', c: '' });
      const list = items.slice(0, 7);
      if (!list.length || (list.length === 1 && list[0].ins === m[0])) return null;
      return { kind: 'name', from: ls + m.index, to: ls + col + rest.length, items: list, head: null };
    }
    return null;
  }
  /** Apply item k of a completion: { text, caret } */
  function accept(text, comp, k) {
    const it = comp.items[k];
    if (!it) return null;
    let ins = it.ins, caret = ins.length;
    if (comp.kind === 'unit') { if (!comp.hasClose) ins += ']'; caret = ins.length + (comp.hasClose ? 1 : 0); }
    if (it.back) caret = ins.length - it.back;
    return { text: text.slice(0, comp.from) + ins + text.slice(comp.to), caret: comp.from + caret };
  }
  function popupHTML(comp, sel, t) {
    if (!comp) return '';
    return (comp.kind === 'unit' ? `<div class="hd">${esc(comp.head || t('ac_units'))}</div>` : '')
      + comp.items.map((it, k) => `<div class="it ${k === sel ? 'on' : ''}" data-ci="${k}"><b>${esc(it.a)}</b><span>${esc(it.b)}</span><em>${esc(it.c)}</em></div>`).join('')
      + `<div class="ft"><span>↑↓</span><span>${esc(t('ac_enter'))}</span></div>`;
  }
  /** Where to put the popup: under the caret line, inside `host` (the element that scrolls with the editor). */
  function placePopup(pop, w, host, text, from) {
    const { cw, lh } = metrics(w), { line, col } = lineCol(text, from), ta = w.querySelector('.ta'), code = w.querySelector('.code');
    const wr = w.getBoundingClientRect(), hr = host.getBoundingClientRect(), cr = code.getBoundingClientRect();
    const x0 = cr.left - hr.left + 10 + col * cw - ta.scrollLeft - 10, y0 = wr.top - hr.top + host.scrollTop + 8 + (line + 1) * lh - ta.scrollTop + 3;
    pop.style.left = Math.max(4, Math.min(x0, host.clientWidth - pop.offsetWidth - 6)) + 'px';
    pop.style.top = (y0 + pop.offsetHeight < host.scrollTop + host.clientHeight ? y0 : y0 - lh - pop.offsetHeight - 6) + 'px';
  }

  BQ.textedit = { GREEK, GNAME, spell, hasGreek, paramLineHTML, ssLineHTML, exprLineHTML, html, sync, lineCol, posOf, metrics, complete, accept, popupHTML, placePopup };
})(window);
