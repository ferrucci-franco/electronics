/* Subsystems, on the page: grouping blocks into a box, opening it, its values, its link to other boxes, copying it from
 * a diagram to another, taking its blocks back out; « Mes blocs » and the libraries; the new version of a block and the
 * way back (docs/CAHIER_BLOQUITOS.md, « Sous-systèmes »). What a box is and how it is simulated: js/sub.js.
 *
 * Every button of this file carries data-sub="action" (see ACT), wherever it stands. */
(function (root) {
  'use strict';
  const BQ = root.BQ, X = BQ.sub, P = BQ.params, E = BQ.expr, D = BQ.draw, BL = BQ.blocks, panel = BQ.panel, esc = D.esc, copy = X.copy;
  const $ = (i) => document.getElementById(i), app = () => BQ.app, S = () => BQ.app.S, t = (...a) => BQ.t(...a), tH = (...a) => panel.tH(...a);
  const U = BQ.subui = {};
  const svg = (d) => `<svg class="lico" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="${d}"/></svg>`;
  const IC = {
    group: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9h6v6H9z', enter: 'M14 4h6v16h-6M4 12h10M10 8l4 4-4 4', expand: 'M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5M4 4l6 6M20 4l-6 6M20 20l-6-6M4 20l6-6',
    link: 'M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1', cut: 'M8 12l-3 3a3 3 0 0 0 4 4l3-3M16 12l3-3a3 3 0 0 0-4-4l-3 3M4 5l3 2M20 19l-3-2',
    power: 'M12 3.500v8M7 6.500a7.500 7.500 0 1 0 10 0', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', paste: 'M8 5H5v15h14V5h-3M8 3.500h8v4H8zM12 10.500v6M9.500 14l2.500 2.500 2.500-2.500', dup: 'M9 9h11v11H9zM5 15H4V4h11v1M14.500 12v5M12 14.500h5',
    lib: 'M4 5h5v15H4zM9 5h5v15H9zM15 6l4-1 3 14-4 1z', up: 'M12 19V6M6 12l6-6 6 6', share: 'M12 15V4M8 8l4-4 4 4M5 12v8h14v-8',
  };
  const ico = (k) => svg(IC[k]);
  const btn = (act, ic, key, pri, more) => `<button type="button" class="btn sm${pri ? ' pri' : ''}" data-sub="${act}"${more || ''}>${ic ? ico(ic) + ' ' : ''}${esc(t(key))}</button>`;
  const list = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' ' + t('sb_and') + ' ' + l[l.length - 1] : l[0] || '');
  const nameOf = (b) => b.name || t('bt_sub');
  const head = (title) => `<div class="mhead"><h2>${title}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('und_close'))}">${BQ.X}</button></div>`;
  const foot = (act, key) => `<div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(t('cancel'))}</button><button class="btn pri" data-sub="${act}">${esc(t(key))}</button></div>`;
  /** The picture of a block: of an original, or of a block of a library */
  const pic = (d) => { const b = { type: 'sub', id: 'pal', x: 0, y: 0, p: {}, name: '' }; return X.within({ defs: { x: d }, blocks: [] }, () => { b.def = 'x'; const g = D.geom(b), k = Math.min(1, 64 / g.w, 44 / g.h); return `<svg class="pblk" viewBox="-3 -3 ${g.w + 6} ${g.h + 6}" width="${(g.w + 6) * k}" height="${(g.h + 6) * k}">${D.shapeSVG(b, g, S().model.ui.style)}${D.symbol(b, g, S().model.ui.style)}</svg>`; }); };

  // ---------------------------------------------------------------------------------------------------
  // Names written in the blocks
  // ---------------------------------------------------------------------------------------------------
  // (the fields of a block that hold a choice or a list of names, not an expression)
  const NOTEXPR = new Set(['kind', 'mode', 'op', 'signs', 'shape', 'law', 'rby', 'n', 'm', 'q', 'unit', 'init', 'extrap', 'in', 'out', 'tu', 'how', 'file', 'data']);
  const RE = () => new RegExp('[' + E.IDC + '][' + E.IDC + '0-9]*', 'g');
  const exprs = (b) => Object.keys(b.p).filter((k) => typeof b.p[k] === 'string' && (b.type === 'sub' || !NOTEXPR.has(k)));
  /** The names that a block of equations defines itself: those of its lines « x' = », « F = », « x(0) = », of its inputs and outputs */
  const owned = (b, k) => {
    const s = new Set(k === 'rv' ? [BL.ownName(b)] : []);
    if (b.type === 'ss') { for (const l of String(b.p[k]).split('\n')) { const m = /^\s*([^\s'=(]+)\s*(?:'|\(\s*0\s*\))?\s*=/.exec(l); if (m) s.add(m[1]); } if (k !== 'lin') for (const n of (String(b.p.in || '') + ' ' + (b.p.out || '')).split(/[\s,;]+/)) s.add(n.replace(/'$/, '')); }
    if (b.type === 'ifelse') for (const l of String(b.p.pre || '').split('\n')) { const m = /^\s*([^\s=]+)\s*=/.exec(l); if (m) s.add(m[1]); }
    return s;
  };
  const ren = (s, map, own) => String(s).replace(RE(), (n, i, all) => { const q = n.replace(/µ/g, 'μ'); return (/[\d.]/.test(all[i - 1] || '') && /^e\d*$/i.test(n)) || (own && own.has(n)) || !map.has(q) ? n : map.get(q); });
  const renBlock = (b, map) => { for (const k of exprs(b)) b.p[k] = ren(b.p[k], map, owned(b, k)); };
  const val = (v, L) => { const q = P.dispVal(L, v); return BQ.fmt(q.x) + (q.u ? ' ' + q.u : ''); };
  /** A value as a number in the unit of its line, or as it is written when it is one already or cannot be read */
  const asNum = (L, src, vs) => { if (BL.isNum(src)) return src; const r = X.value(L, src, vs); return r.err ? src : String(+r.ov.toPrecision(6)); };
  /** The signals of the plots and the sweep follow the blocks that go into a box or come out of it. f: key -> key */
  /** Is an expression worth the same on a line of the parameters as in the value of a box? (its units are those of the line) */
  const says = (L, src, vs) => { const r = P.evalExpr(src, vs); return !r.err && !r.v.m && (L.unit ? E.dimEq(r.v.d, L.unit.d) : true); };
  function rekey(f) {
    const m = S().root, p = m.plots[0], w = m.sweep;
    if (p.sigs) p.sigs = p.sigs.map(f);
    for (const k of ['px', 'py']) if (p[k]) p[k] = f(p[k]);
    if (p.du) p.du = Object.fromEntries(Object.entries(p.du).map(([k, v]) => [f(k), v]));
    for (const q of w ? [w].concat(w.more || []) : []) if (q.box) q.box = f(q.box + '/x').replace(/\/x$/, '');
  }
  const inPage = (k) => { const p = X.pfx(S().path); return k.startsWith(p) ? [p, k.slice(p.length), k.slice(p.length).split(/[:/]/)[0]] : null; };

  // ---------------------------------------------------------------------------------------------------
  // Grouping
  // ---------------------------------------------------------------------------------------------------
  let G = null;
  /** What goes into the box: the blocks selected, the wires that come in and go out, the parameters they use */
  function groupPlan() {
    const m = S().model, pm = app().run.pm, set = new Set(S().sel.filter((q) => q.b && !X.isPort(app().block(q.b))).map((q) => q.b)), bl = m.blocks.filter((b) => set.has(b.id)), ins = [], outs = [];
    const sig = (from, dflt) => { const b = app().block(from[0]); return (b.type === 'sub' || b.type === 'ss' ? BL.DEFS[b.type].outs(b)[from[1]] : b.name) || dflt; };
    const cross = (L, w, dflt, more) => { const k = w.from.join(':'); let q = L.find((x) => x.k === k); if (!q) L.push(q = Object.assign({ k, from: w.from, name: sig(w.from, dflt), to: [] }, more)); q.to.push(w.to); };
    for (const w of m.wires) { const a = set.has(w.from[0]), z = set.has(w.to[0]); if (!a && z) cross(ins, w, 'u'); if (a && !z) cross(outs, w, 'y', { on: true, must: true }); }
    const must = outs.length > 0;                                  // (nothing goes out yet: the integrators are proposed)
    for (const b of bl) if (b.name && b.type !== 'sub' && b.type !== 'ss' && BL.nout(b) === 1 && !outs.some((q) => q.k === b.id + ':0')) outs.push({ k: b.id + ':0', from: [b.id, 0], name: b.name, to: [], on: b.type === 'integ' && !must });
    for (const L of [ins, outs]) { const u = new Set(); for (const q of L) { q.name = X.uniq(q.name, u); u.add(q.name); } }
    const need = new Set(), go = (n) => { const L = pm.defs.get(n); if (!L || need.has(n)) return; need.add(n); for (const d of L.deps || []) go(d); };
    for (const b of bl) for (const k of exprs(b)) { const own = owned(b, k); for (const n of b.p[k].match(RE()) || []) if (!own.has(n)) go(n.replace(/µ/g, 'μ')); }
    return { set, bl, ins, outs, params: [...pm.defs.values()].filter((L) => need.has(L.name)) };
  }
  function groupWindow() {
    G = groupPlan();
    if (!G.bl.length) { app().toast(t('sb_pick')); return; }
    const pm = app().run.pm, port = (q, i, c) => `<div class="sgp">${c === 'o' ? `<input type="checkbox" id="sgo${i}" data-sgo="${i}"${q.on ? ' checked' : ''}${q.must ? ' disabled' : ''} aria-label="${esc(t('sb_outof', q.name))}">` : ''}<input class="fld" id="sg${c}${i}" data-sgn="${c}${i}" value="${esc(q.name)}" spellcheck="false" autocapitalize="off" autocomplete="off"><span>${esc(t(c === 'i' ? 'sb_wirein' : q.must ? 'sb_wireout' : 'sb_nowire'))}</span></div>`;
    app().modal(head(esc(t('sb_make'))) + `<div class="sgsc"><label class="sgf">${esc(t('sb_name'))}<input class="fld" id="sgName" value="${esc(t('bt_sub'))}" spellcheck="false" autocomplete="off"></label>
      <div class="sg2"><section><h4>${esc(t('sb_ins'))}</h4>${G.ins.map((q, i) => port(q, i, 'i')).join('') || `<p class="muted">${esc(t('sb_none'))}</p>`}</section><section><h4>${esc(t('sb_outs'))}</h4>${G.outs.map((q, i) => port(q, i, 'o')).join('') || `<p class="muted">${esc(t('sb_none'))}</p>`}</section></div>
      <h4>${esc(t('sb_takes'))}</h4>${G.params.length ? `<table class="sgt"><tbody>${G.params.map((L) => { const v = pm.vals.get(L.name); return `<tr><td class="mono"><b>${D.nameHTML(L.name)}</b></td><td>${esc(v && !v.m ? val(v, L) : '')}</td><td>${L.isNum ? tH('sb_follows', `<b class="mono">${D.nameHTML(L.name)}</b>`) : esc(t('sb_calcin'))}</td></tr>`; }).join('')}</tbody></table>` : `<p class="muted">${esc(t('sb_nonep'))}</p>`}</div>` + foot('dogroup', 'sb_create'), 'sgm');
    if (!app().phone()) { $('sgName').focus({ preventScroll: true }); $('sgName').select(); }
  }
  function doGroup() {
    const A = app(), g = G, name = $('sgName').value.trim() || t('bt_sub');
    document.querySelectorAll('[data-sgn]').forEach((e) => { const q = (e.dataset.sgn[0] === 'i' ? g.ins : g.outs)[+e.dataset.sgn.slice(1)]; q.name = portName(e.value) || q.name; });
    document.querySelectorAll('[data-sgo]').forEach((e) => { g.outs[+e.dataset.sgo].on = e.checked; });
    A.closeModal();
    A.edit(t('sb_make'), (m) => {
      const outs = g.outs.filter((q) => q.on), geo = new Map(m.blocks.map((b) => [b.id, D.geom(b)]));
      for (const L of [g.ins, outs]) { const u = new Set(); for (const q of L) { q.name = X.uniq(q.name, u); u.add(q.name); } }
      const blocks = copy(g.bl), wires = copy(m.wires.filter((w) => g.set.has(w.from[0]) && g.set.has(w.to[0])));
      const gs = g.bl.map((b) => geo.get(b.id)), x1 = Math.min(...gs.map((q) => q.x)), x2 = Math.max(...gs.map((q) => q.x + q.w)), y1 = Math.min(...gs.map((q) => q.y)), y2 = Math.max(...gs.map((q) => q.y + q.h)), used = { l: [], r: [] };
      // the ports: the inputs at the left, the outputs at the right, each at the height of what it is wired to
      const spot = (side, y) => { y = Math.round(y / 10) * 10; while (used[side].some((v) => Math.abs(v - y) < 60)) y += 60; used[side].push(y); return y; };
      g.ins.forEach((q) => { const p = geo.get(q.to[0][0]).ins[q.to[0][1]], id = A.newId(); blocks.push(X.mk('inp', id, x1 - 140, spot('l', p.y - 20), {}, { name: q.name })); for (const to of q.to) wires.push(X.wire(A.newId('w'), id, to[0], to[1], 0)); });
      outs.forEach((q) => { const o = geo.get(q.from[0]).outs[q.from[1]], id = A.newId(); blocks.push(X.mk('outp', id, x2 + 60, spot('r', o.dx < 0 ? y2 + 30 : o.y - 20), {}, { name: q.name })); wires.push(X.wire(A.newId('w'), q.from[0], id, 0, q.from[1])); });
      const box = X.mk('sub', A.newId(), 0, 0, {}, { name: X.uniq(name, new Set(m.blocks.filter((b) => !g.set.has(b.id)).map((b) => b.name))) });
      box.def = X.newDef(S().root, { name, icon: '', desc: '', notes: [], params: g.params.map((L) => L.raw).join('\n'), blocks, wires, nid: m.nid });
      for (const L of g.params) if (L.isNum) box.p[L.name] = L.name;
      const bg = D.geom(box);
      box.x = Math.round(((x1 + x2) / 2 - bg.w / 2) / 10) * 10; box.y = Math.round((g.ins.length ? geo.get(g.ins[0].to[0][0]).ins[g.ins[0].to[0][1]].y - (bg.ins[0].y - bg.y) : (y1 + y2) / 2 - bg.h / 2) / 10) * 10;
      m.blocks = m.blocks.filter((b) => !g.set.has(b.id)).concat(box);
      m.wires = m.wires.filter((w) => !g.set.has(w.from[0]) && !g.set.has(w.to[0]));
      g.ins.forEach((q, i) => m.wires.push(X.wire(A.newId('w'), q.from[0], box.id, i, q.from[1])));
      outs.forEach((q, k) => { for (const to of q.to) m.wires.push(X.wire(A.newId('w'), box.id, to[0], to[1], k)); });
      rekey((k) => { const q = inPage(k); return q && g.set.has(q[2]) ? q[0] + box.id + '/' + q[1] : k; });
      S().sel = [{ b: box.id }]; A.toSel();
    }, null, { hard: true });
    A.renderPalette(); A.toast(t(runs() ? 'sb_same' : 'sb_done')); BQ.editor.fit();
  }

  // ---------------------------------------------------------------------------------------------------
  // The way back: the blocks of a box put in the diagram
  // ---------------------------------------------------------------------------------------------------
  /** What becomes of each parameter of the box: the one of the diagram it follows, one with the same value, or a new line */
  function expandPlan(b) {
    const d = X.defOf(b), pm = P.build(d.params), out = app().run.pm, taken = new Set(out.defs.keys()), map = new Map(), rows = [], tag = (String(nameOf(b)).normalize('NFD').replace(/[^A-Za-z0-9]/g, '')) || 'b';
    const free = (n) => { let r = n; for (let i = 1; taken.has(r); i++) r = n + '_' + tag + (i > 1 ? i : ''); taken.add(r); return r; };
    for (const L of pm.defs.values()) {
      const src = L.isNum ? X.inSrc(b, d, L, out.vals) : '', o = out.defs.get(L.name), key = src.replace(/µ/g, 'μ');
      if (L.isNum && out.defs.has(key)) { map.set(L.name, key); rows.push({ n: L.name, to: key, how: t('sb_h_same') }); continue; }
      const ov = o && out.vals.get(L.name), nv = L.isNum && BL.isNum(src) ? +src * (L.unit ? L.unit.f : 1) : NaN;
      if (ov && o.isNum && !ov.m && Math.abs(ov.s - nv) <= 1e-9 * Math.abs(nv) && String(o.unitSrc || '') === String(L.unitSrc || '')) { map.set(L.name, L.name); rows.push({ n: L.name, to: L.name, how: t('sb_h_eq') }); continue; }
      const to = free(L.name);
      map.set(L.name, to);
      rows.push({ n: L.name, to, L, src, how: to === L.name ? t('sb_h_add') : t('sb_h_ren', L.name), warn: to !== L.name });
    }
    for (const q of rows) if (q.L) {
      const L = q.L, r = L.raw, name = r.slice(0, L.nameS) + q.to + r.slice(L.nameE, L.isNum && BL.isNum(q.src) ? L.numS : L.exprS);
      if (L.isNum && BL.isNum(q.src)) q.line = name + q.src + r.slice(L.numE);
      else if (L.isNum) q.line = `${q.to} = ${says(L, q.src, out.vals) ? q.src : asNum(L, q.src, out.vals)}${L.unitSrc ? ' [' + L.unitSrc + ']' : ''}${L.comment ? '  % ' + L.comment : ''}`;
      else q.line = name + ren(r.slice(L.exprS, L.exprE), map) + r.slice(L.exprE);
    }
    return { d, map, rows };
  }
  function expandWindow() {
    const b = app().selBlock();
    if (!b || b.type !== 'sub') return;
    const pl = expandPlan(b);
    app().modal(head(tH('sb_exp', esc(nameOf(b)))) + `<div class="sgsc"><p>${esc(t('sb_exp_note'))}${X.linked(b) ? ' ' + esc(t('sb_exp_others')) : ''}</p>
      ${pl.rows.length ? `<h4>${esc(t('sb_its'))}</h4><table class="sgt"><thead><tr><th>${esc(t('sb_th_in'))}</th><th>${esc(t('sb_th_here'))}</th><th></th></tr></thead><tbody>${pl.rows.map((q) => `<tr class="${q.warn ? 'w' : ''}"><td class="mono"><b>${D.nameHTML(q.n)}</b></td><td class="mono"><b>${D.nameHTML(q.to)}</b></td><td>${esc(q.how)}</td></tr>`).join('')}</tbody></table>` : ''}</div>` + foot('doexpand', 'sb_expand'), 'sgm');
  }
  function doExpand() {
    const A = app(), b = A.selBlock(), pl = expandPlan(b);
    A.closeModal();
    A.edit(t('sb_expand'), (m) => {
      const d = pl.d, g = D.geom(b), ids = new Map(), body = copy(d.blocks.filter((q) => !X.isPort(q))), used = new Set(m.blocks.filter((q) => q !== b).map((q) => q.name));
      const gs = body.map((q) => D.geom(q)), x1 = Math.min(...gs.map((q) => q.x)), x2 = Math.max(...gs.map((q) => q.x + q.w)), y1 = Math.min(...gs.map((q) => q.y));
      const dx = Math.round((g.x + g.w / 2 - (x1 + x2) / 2) / 10) * 10, dy = Math.round((g.y - y1) / 10) * 10, room = Math.max(0, Math.ceil(((x2 - x1 - g.w) / 2 + 50) / 10) * 10);
      // room is made: what is at the right of the box goes further right, what is at its left further left
      if (body.length) for (const q of m.blocks) if (q !== b) { if (q.x >= g.x + g.w) q.x += room; else if (q.x + D.geom(q).w <= g.x) q.x -= room; }
      for (const q of body) {
        const id = A.newId(), own = BL.ownName(q);
        ids.set(q.id, id); q.id = id; q.x += dx; q.y += dy;
        renBlock(q, pl.map);
        if (q.name) { const n = X.uniq(q.name, used), nn = q.type === 'sub' ? n : n.replace(/\s+/g, ''); if (q.type === 'integ' && nn !== q.name) q.p.rv = BL.ownRename(q.p.rv, own, BL.ownName(Object.assign({}, q, { name: nn }))); q.name = nn; used.add(nn); }
      }
      const inp = X.ports(d, 'inp'), outp = X.ports(d, 'outp'), add = [];
      const src = (f) => { const i = inp.findIndex((q) => q.id === f[0]); if (i < 0) return ids.has(f[0]) ? [ids.get(f[0]), f[1]] : null; const w = m.wires.find((q) => q.to[0] === b.id && q.to[1] === i); return w ? w.from : null; };
      for (const w of d.wires) {
        const s = src(w.from), k = outp.findIndex((q) => q.id === w.to[0]);
        if (!s) continue;
        if (k < 0) add.push([s, [ids.get(w.to[0]), w.to[1]]]); else for (const q of m.wires) if (q.from[0] === b.id && q.from[1] === k) add.push([s, q.to]);
      }
      m.wires = m.wires.filter((q) => q.from[0] !== b.id && q.to[0] !== b.id);
      for (const q of m.wires) delete q.via;
      for (const [f, z] of add) if (f[0] !== b.id && z[0] !== b.id) m.wires.push(X.wire(A.newId('w'), f[0], z[0], z[1], f[1]));
      m.blocks = m.blocks.filter((q) => q !== b).concat(body);
      const L = pl.rows.filter((q) => q.line).map((q) => q.line);
      if (L.length) m.params = m.params.replace(/\s*$/, '') + (m.params.trim() ? '\n' : '') + '% ' + nameOf(b) + '\n' + L.join('\n');
      rekey((k) => { const q = inPage(k); if (!q || !q[1].startsWith(b.id + '/')) return k; const r = q[1].slice(b.id.length + 1), id = r.split(/[:/]/)[0]; return ids.has(id) ? q[0] + ids.get(id) + r.slice(id.length) : k; });
      for (const w of S().root.sweep ? [S().root.sweep].concat(S().root.sweep.more || []) : []) {                 // (the value that was swept is now a parameter of the page)
        const q = w.box ? inPage(w.box) : null;
        if (q && q[1] === b.id) { w.key = pl.map.get(w.key) || w.key; if (S().path.length) w.box = S().path.join('/'); else delete w.box; }
      }
      S().sel = [...ids.values()].map((id) => ({ b: id }));
    }, null, { hard: true });
    A.renderPalette(); A.toast(t(runs() ? 'sb_same' : 'sb_done')); BQ.editor.fit();
  }

  // ---------------------------------------------------------------------------------------------------
  // Copy and paste (js/editor.js calls the four of them)
  // ---------------------------------------------------------------------------------------------------
  // On the same page a box is pasted as it was, linked or not, with its values as they are written. Elsewhere (inside
  // a box, in another diagram) its values become numbers; in another diagram its interior comes along, independent.
  const uid = () => { const tb = app().tabs[app().tabIdx]; return tb.uid || (tb.uid = Math.random().toString(36).slice(2)); };
  U.from = (blocks) => {
    if (!blocks.some((b) => b.type === 'sub')) return undefined;
    const rt = S().root, pm = app().run.pm, f = { uid: uid(), pfx: X.pfx(S().path), name: rt.name, defs: {}, vals: {}, linked: {} };
    const take = (k) => { if (f.defs[k] || !rt.defs[k]) return; f.defs[k] = copy(rt.defs[k]); delete f.defs[k].prev; for (const b of rt.defs[k].blocks) if (b.type === 'sub') take(b.def); };
    for (const b of blocks) if (b.type === 'sub') { take(b.def); f.linked[b.id] = X.linked(b); const v = f.vals[b.id] = {}; for (const L of X.fields(X.defOf(b))) v[L.name] = asNum(L, X.valSrc(b, L), pm.vals); }
    return f;
  };
  U.canPaste = (c) => {
    const k = app().curDef(), f = c.from, bad = k && f && f.uid === uid() && c.blocks.some((b) => b.type === 'sub' && X.contains(S().root, b.def, k));
    if (bad) app().toast(t('sb_self'));
    return !bad;
  };
  U.landing = (c) => {
    c = copy(c);
    if (!S().path.length) { const drop = new Set(c.blocks.filter(X.isPort).map((b) => b.id)); c.blocks = c.blocks.filter((b) => !drop.has(b.id)); c.wires = c.wires.filter((w) => !drop.has(w.from[0]) && !drop.has(w.to[0])); }   // (a port has no meaning on the main diagram)
    else { const u = { inp: new Set(X.portNames(S().model, 'inp')), outp: new Set(X.portNames(S().model, 'outp')) }; for (const b of c.blocks) if (X.isPort(b)) { b.name = X.uniq(b.name, u[b.type]); u[b.type].add(b.name); } }
    const f = c.from;
    if (!f) return c;
    const rt = S().root, mine = f.uid === uid(), here = mine && f.pfx === X.pfx(S().path), got = new Map();
    const bring = (k) => { if (got.has(k)) return got.get(k); const d = copy(f.defs[k]), n = X.newDef(rt, d); got.set(k, n); for (const b of d.blocks) if (b.type === 'sub') b.def = bring(b.def); return n; };
    c.conv = [];
    for (const b of c.blocks) if (b.type === 'sub') {
      const k0 = b.def, d = f.defs[k0], there = mine && !!rt.defs[k0];
      b._d0 = there ? k0 : null;
      if (!there) b.def = bring(k0); else if (!f.linked[b.id]) b.def = X.newDef(rt, copy(rt.defs[k0]));
      if (!here) for (const L of X.fields(d)) { const a = X.valSrc(b, L), v = f.vals[b.id][L.name]; if (a !== v) c.conv.push([L.name, a, (BL.isNum(v) ? BQ.fmt(+v, 6) : v) + (L.unitSrc ? ' ' + L.unitSrc : '')]); b.p[L.name] = v; }
    }
    if (!c.blocks.some((b) => b.type !== 'sub') && !here) c.lines = [];               // (its values are numbers: no line of the parameters is needed)
    c.mine = mine;
    for (const b of c.blocks) b.y += 100;
    for (const w of c.wires) delete w.via;
    setTimeout(() => BQ.editor.fit(), 30);
    return c;
  };
  U.pasted = (c, map) => {
    const sb = c.blocks.filter((b) => b.type === 'sub'), s = S();
    s.pasted = null;
    for (const b of s.model.blocks) if ('_d0' in b) { const d0 = b._d0; delete b._d0; if (sb.length === 1) s.pasted = { id: b.id, d0, mine: c.mine && !!d0, conv: c.conv, from: c.from.name }; }
    if (sb.length) setTimeout(() => app().renderPalette(), 0);
  };
  function setLink(on) {
    const q = S().pasted, b = q && app().block(q.id);
    if (!b || !q.d0) return;
    app().edit(t(on ? 'sb_relink0' : 'sb_break'), () => { const rt = S().root; if (on) { if (rt.defs[q.d0]) b.def = q.d0; } else if (b.def === q.d0) b.def = X.newDef(rt, copy(rt.defs[b.def])); }, null, { hard: true });
  }

  // ---------------------------------------------------------------------------------------------------
  // The link between boxes
  // ---------------------------------------------------------------------------------------------------
  /** The other boxes with the same interior, named: « Tank 2 », « Tank 1 (dans Bassin) » */
  const others = (b) => X.users(b.def).filter((q) => q.b !== b).map((q) => nameOf(q.b) + (q.k && q.k !== app().curDef() ? ' (' + t('sb_within', S().root.defs[q.k].name) + ')' : ''));
  U.others = others;
  /** The box this one was linked to before the link was broken */
  const kin = (b) => { const rt = S().root, d = X.defOf(b), u = d.was && d.was !== b.def && rt.defs[d.was] ? X.users(d.was) : []; return u.length ? u[0].b : null; };
  const breakIt = (b) => app().edit(t('sb_break'), () => { const rt = S().root, d = copy(rt.defs[b.def]); d.was = b.def; delete d.prev; b.def = X.newDef(rt, d); app().setRoot(rt, S().path); }, null, { hard: true });
  /** A port of the interior one is in, one place up (−1) or down (1): the wires outside follow */
  function movePort(dir) {
    const b = app().selBlock();
    app().edit(t('sb_order'), () => X.movePort(S().root, app().curDef(), b.id, dir), null, { hard: true });
  }

  // ---------------------------------------------------------------------------------------------------
  // « Mes blocs »: kept by the browser, taken elsewhere by a file or a link
  // ---------------------------------------------------------------------------------------------------
  const KEY = 'bq.myblocks', newId = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let LS = null;
  function loadMine() {
    let o = null;
    try { o = JSON.parse(LS.get(KEY)); } catch (e) { /* none, or not ours */ }
    for (const k of Object.keys(X.mine)) delete X.mine[k];
    if (o && typeof o === 'object') for (const k of Object.keys(o)) if (o[k] && Array.isArray(o[k].blocks)) X.mine[k] = o[k];
    BQ.search.reset();
  }
  /** Changes « Mes blocs » (another tab of the browser may have changed them since: read again first) */
  function putMine(fn) {
    loadMine(); fn(X.mine);
    if (!LS.set(KEY, JSON.stringify(X.mine))) app().toast(t('sb_noroom'));
    BQ.search.reset(); app().renderPalette(); app().refresh();
  }
  U.init = (ls) => {
    LS = ls; loadMine();
    root.addEventListener('storage', (e) => { if (e.key === KEY) { loadMine(); app().renderPalette(); app().refresh(); } });
  };
  /** The address in « Mes blocs » of an original that comes from there, or a new one */
  const mineId = (d) => { const m = /^my\/(.+)$/.exec(d.lib || ''); return m ? m[1] : newId(); };
  function saveWindow(k) {
    const d = S().root.defs[k], known = X.mine[mineId(d)], b = app().selBlock();
    U.k = k;
    app().modal(head(esc(t(known ? 'sb_saveagain' : 'sb_tolib'))) + `<div class="sgsc"><label class="sgf">${esc(t('sb_name'))}<input class="fld" id="svName" value="${esc(known ? X.pick(known.name) : d.lib || !b ? d.name : nameOf(b))}" spellcheck="false" autocomplete="off"></label>
      <label class="sgf">${esc(t('sb_desc'))}<textarea class="fld" id="svDesc" rows="2">${esc(d.desc || '')}</textarea></label>
      <div class="sgf">${esc(t('sb_icon'))}<div class="svico" id="svIco">${D.SUBICO_KEYS.map((q) => `<button type="button" data-sub="icon" data-ic="${q}" class="${(d.icon || '') === q ? 'on' : ''}" aria-label="${esc(t('sb_icon') + ' ' + (q || '1'))}">${D.subIcon(q)}</button>`).join('')}</div></div>
      <label class="sgf">${esc(t('sb_author'))}<input class="fld" id="svAuthor" value="${esc(d.author || LS.get('bq.author') || '')}" spellcheck="false" autocomplete="off"></label>
      <p class="muted small">${esc(t(known ? 'sb_saveagain_note' : 'sb_save_note'))}</p></div>` + foot('dosave', 'sb_save'), 'sgm');
    if (!app().phone()) { $('svName').focus({ preventScroll: true }); $('svName').select(); }
  }
  function doSave() {
    const A = app(), k = U.k, name = $('svName').value.trim() || t('bt_sub'), desc = $('svDesc').value.trim(), author = $('svAuthor').value.trim(), on = document.querySelector('#svIco .on'), icon = on ? on.dataset.ic : '';
    A.closeModal(); LS.set('bq.author', author);
    let id;
    A.edit(t('sb_tolib'), () => {
      const rt = S().root, d = rt.defs[k];
      id = mineId(d);
      Object.assign(d, { name, desc, icon, author });
      const it = X.pack(rt, k), old = X.mine[id];
      it.v = old && X.ver(old, old.defs) === X.ver(it, it.defs) ? old.v : String(Date.now());
      Object.assign(d, { lib: 'my/' + id, libv: it.v, base: X.ver(d, rt.defs) }); delete d.prev; delete d.skip;
      putMine((M) => { M[id] = it; });
    }, null, { hard: true });
    S().family = 'sub'; A.renderPalette(); A.toast(t('sb_saved', name));
  }

  // ---------------------------------------------------------------------------------------------------
  // Blocks that leave and arrive: a link, a file
  // ---------------------------------------------------------------------------------------------------
  const page = () => root.location.href.split(/[?#]/)[0];
  const fileName = (s) => (s || 'bloc').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, '_') || 'bloc';
  const names = (items) => Object.values(items).map((d) => X.pick(d.name)).join(', ');
  async function linkOf(items) { app().shareWindow({ url: page() + '#m=' + await app().pack(X.parcel(items)), title: t('sb_linkt', names(items)), note: t('sb_linknote') }); }
  const fileOf = (items, name) => app().download(fileName(name || names(items)) + '.bloc.bloquitos.json', JSON.stringify(X.parcel(items), null, 1));
  /** A block of a library as it is sent: in the language of the page */
  const plain = (lib) => { const rt = { defs: {} }, it = X.item(lib), o = X.pack(rt, X.unpack(rt, it, lib)); o.v = it.v; return o; };
  /** The original k of the diagram, as a block that is sent: { id: item } */
  const single = (k) => { const rt = S().root, d = rt.defs[k], o = X.pack(rt, k); o.v = !d.lib || !d.lib.startsWith('my/') || X.touched(rt, k) ? String(Date.now()) : d.libv; return { [mineId(d)]: o }; };
  /** A block that arrives, read as a diagram is (js/reader.js): what cannot be read in it is left out. Null: not a block. */
  function clean(it) {
    try {
      if (!it || !Array.isArray(it.blocks)) return null;
      const rt = Object.assign(app().blank(), { defs: {} }), k = X.unpack(rt, Object.assign({}, it, { blocks: it.blocks.filter((b) => b && typeof b === 'object') }), null);
      rt.blocks = [X.mk('sub', 'b1', 0, 0, {}, { def: k })];
      const m = app().normalize(BQ.reader.read(rt).model), o = X.pack(m, k);
      for (const q of ['name', 'desc', 'author', 'icon']) o[q] = String(o[q] == null ? '' : o[q]).slice(0, q === 'desc' ? 600 : 80);
      o.v = isFinite(+it.v) && +it.v > 0 ? String(it.v) : String(Date.now());
      return o;
    } catch (e) { return null; }
  }
  let come = null;
  U.arrive = (m) => {
    const items = {};
    for (const k of Object.keys(m.share.items)) { const it = clean(m.share.items[k]); if (it) items[/^x[a-z0-9]{4,30}$/.test(k) ? k : newId()] = it; }
    const ks = Object.keys(items);
    if (!ks.length) { app().toast(t('file_bad')); return; }
    come = items;
    const line = (k) => { const it = items[k], old = X.mine[k], io = [X.portNames(it, 'inp'), X.portNames(it, 'outp')];
      return `<div class="bkrow"><span class="bkpic">${pic(it)}</span><div class="bktx"><b>${esc(it.name)}</b>${it.desc ? `<p>${esc(it.desc)}</p>` : ''}<small>${esc((io[0].length ? t('sb_ins') + ': ' + io[0].join(', ') + '. ' : '') + (io[1].length ? t('sb_outs') + ': ' + io[1].join(', ') + '. ' : '') + (it.author ? t('sb_by', it.author) + '. ' : '') + (old ? t(old.v === it.v ? 'sb_have' : 'sb_havev') : ''))}</small></div>${ks.length > 1 ? btn('putcome', '', 'sb_put', false, ` data-id="${k}"`) : ''}</div>`; };
    app().modal(head(esc(t(ks.length > 1 ? 'sb_comen' : 'sb_come1', ks.length))) + `<div class="sgsc">${ks.map(line).join('')}</div><div class="mrow2 end"><button class="btn" data-sub="keepcome">${esc(t('sb_tolib'))}</button>${ks.length > 1 ? '' : `<button class="btn pri" data-sub="putcome" data-id="${ks[0]}">${esc(t('sb_put'))}</button>`}</div>`, 'sgm');
  };
  /** A block put down in the middle of what is in view. it: the block, lib: its address */
  function putItem(it, lib) {
    const A = app(), c = BQ.editor.freeSpot();
    A.edit(t('act_add'), () => { const rt = S().root, k = X.item(lib) && X.item(lib).v === it.v ? X.take(rt, lib, A.curDef()) : X.unpack(rt, it, lib), b = A.addBlock('sub', { def: k }, c.x, c.y); S().sel = [{ b: b.id }]; A.toSel(); }, null, { hard: true });
    A.renderPalette(); BQ.editor.fit();
  }
  /** ?bib=ds46: the link of a library. The palette opens on its first group. */
  U.library = (id) => {
    if (id == null) return;
    const u = new URL(root.location.href); u.searchParams.delete('bib'); root.history.replaceState(null, '', u);
    if (!X.shown().some(([k]) => k === id)) return;
    const g = BQ.library[id].groups.find(([q]) => X.of('lib:' + id + ':' + q).length);
    app().setPalette(true); S().family = 'lib:' + id + ':' + g[0]; app().renderPalette();
    app().toast(t('sb_libopen', X.pick(BQ.library[id].name)));
  };
  let ask = null;
  /** The window of « Mes blocs » and of the libraries */
  function manage() {
    const ids = X.of('sub').map((l) => l.slice(3));
    app().modal(head(esc(t('sb_manage'))) + `<div class="sgsc"><h4>${esc(t('fam_sub'))}</h4>
      ${ids.map((k) => { const it = X.mine[k], a = ` data-id="${esc(k)}"`; return `<div class="bkrow"><span class="bkpic">${pic(it)}</span><div class="bktx"><b>${esc(X.pick(it.name))}</b>${it.desc ? `<p>${esc(X.pick(it.desc))}</p>` : ''}${it.author ? `<small>${esc(t('sb_by', it.author))}</small>` : ''}</div><div class="btnrow">${btn('putmine', '', 'sb_put', false, a)}${btn('linkmine', '', 'sb_link', false, a)}${btn('filemine', '', 'sb_file', false, a)}${btn('delmine', '', ask === k ? 'sb_delsure' : 'sb_del', false, a)}</div></div>`; }).join('') || `<p class="muted">${esc(t('sb_mine0'))}</p>`}
      <div class="btnrow">${ids.length ? btn('fileall', '', 'sb_fileall') : ''}${btn('openblocks', '', 'sb_openfile')}</div>
      <p class="muted small">${esc(t('sb_mine_note'))}</p>
      ${X.shown().map(([k, L]) => `<h4>${esc(X.pick(L.name))}</h4><div class="bkrow"><div class="bktx"><p>${esc(X.all().filter((l) => l.startsWith(k + '/')).map((l) => X.pick(X.item(l).name)).join(', '))}</p><small>${esc(t('sb_lib_note'))}</small></div><div class="btnrow">${btn('linklib', '', 'sb_liblink', false, ` data-id="${esc(k)}"`)}</div></div>`).join('')}</div>`, 'sgm');
  }

  // ---------------------------------------------------------------------------------------------------
  // A block that has a newer version in its library: told, never done alone; and the way back
  // ---------------------------------------------------------------------------------------------------
  const again = () => { app().setRoot(S().root, S().path); S().sel = S().sel.filter((q) => (q.b ? app().block(q.b) : q.w ? S().model.wires.some((w) => w.id === q.w) : true)); };
  const runs = () => { const r = app().run; return !!(r.res && !r.errors.length && !r.res.error); };
  const update = (k) => { const ran = runs(); app().edit(t('sb_update'), () => { X.update(S().root, k, ran); again(); }, null, { hard: true }); };
  const revert = (k) => { app().edit(t('sb_back'), () => { X.revert(S().root, k, () => app().newId('w')); again(); }, null, { hard: true }); app().toast(t('sb_backdone')); };
  const diffText = (a, b) => { const L = X.portDiff(a, b).map((q) => t('sb_' + (q.add ? 'new' : 'gone') + q.io, q.name)); return L.length ? ' ' + t('sb_changes') + ' ' + L.join('; ') + '.' : ''; };
  const bnote = (d) => `<b>${esc(d.name)}</b>`;
  function newVer() {
    const rt = S().root, run = app().run, el = $('newVer'), used = Object.keys(rt.defs || {}).filter((k) => rt.defs[k].lib && X.users(k, rt).length);
    const a = used.find((k) => rt.defs[k].prev && rt.defs[k].prev.open), p = used.find((k) => X.news(rt, k) && rt.defs[k].skip !== X.item(rt.defs[k].lib).v);
    const b2 = (act, k, key, pri) => btn(act, '', key, pri, ` data-k0="${esc(k)}"`);
    let h = '', bad = false;
    if (a) {
      const d = rt.defs[a], er = run.errors[0] || (run.res && run.res.error); bad = !!er;
      const box = er && er.port != null && er.block ? app().block(er.block) : null, nm = box && box.type === 'sub' ? BL.DEFS.sub.ins(box)[er.port] : null;
      h = `<span class="upt">${tH('sb_updated', bnote(d))}${esc(diffText(d.prev.d, d))} ${er ? `<b class="upe">${esc(t(d.prev.ran ? 'sb_nowstops' : 'sb_stops'))}</b> ${nm ? esc(t('sb_toconnect', nm, nameOf(box))) : esc(er.code && run.errors.length ? app().errText(er) : t('err_run_' + er.code, BQ.fmt(er.t, 3)))}` : esc(t('sb_runs'))}</span>${b2('uprevert', a, 'sb_back', bad)}${b2('upok', a, 'sb_keepnew')}`;
    } else if (p) {
      const d = rt.defs[p];
      h = `<span class="upt">${tH('sb_news', bnote(d), esc(X.home(d.lib)))}${esc(diffText(d, X.item(d.lib)))}${X.touched(rt, p) ? ' ' + esc(t('sb_newslose')) : ''}</span>${b2('upgo', p, 'sb_update', true)}${b2('upskip', p, 'sb_leave')}`;
    }
    el.classList.toggle('bad', bad);
    return show(el, h);
  }

  // ---------------------------------------------------------------------------------------------------
  // The panel
  // ---------------------------------------------------------------------------------------------------
  const portName = (s) => String(s || '').trim().replace(/\s+/g, '_').replace(/[/:]/g, '');
  U.portName = portName;
  /** The name of a box: on one line, or on several once the box under it is ticked (Enter then goes to the next line).
   *  « multi »: the box whose name is allowed several lines and has only one so far. */
  let multi = null;
  const cutName = (b) => !!b.nl && X.lines(b).length > 1;
  const boxName = (b) => {
    const on = multi === b.id || cutName(b), l = cutName(b) ? X.lines(b).join('\n') : b.name || '', at = 'class="fld" data-k="sub-name" data-subname="1" spellcheck="false" autocapitalize="off" autocomplete="off"';
    return `<div class="bsig"><div class="f"><label>${esc(t('sb_name'))}</label>${on ? `<textarea ${at} rows="${l.split('\n').length}">${esc(l)}</textarea>` : `<input ${at} value="${esc(l)}">`}</div>
      <label class="chk row sbmulti"><input type="checkbox" data-k="sub-multi" data-submulti="1"${on ? ' checked' : ''}><span>${esc(t('sb_multi'))}${on ? `<small>${esc(t('sb_multi_tip'))}</small>` : ''}</span></label></div>`;
  };
  const nameField = (b, key) => `<div class="bsig"><div class="f"><label>${esc(t(key))}</label><input class="fld" data-k="sub-name" data-subname="1" value="${esc(b.name || '')}" spellcheck="false" autocapitalize="off" autocomplete="off"></div></div>`;
  const portEd = (b, key) => {
    const L = X.ports(S().model, b.type), i = L.indexOf(b);
    return nameField(b, key) + (L.length > 1 ? `<div class="sbord" data-live="sbord"><p>${esc(t(b.type === 'inp' ? 'sb_ord_in' : 'sb_ord_out', nameOf(X.boxAt(S().root, S().path) || {})))}</p><ol>${L.map((q) => `<li class="${q === b ? 'on' : ''}">${D.nameHTML(q.name || '?')}</li>`).join('')}</ol><div class="btnrow"><button type="button" class="btn sm" data-sub="portup"${i ? '' : ' disabled'}>↑ ${esc(t('sb_up'))}</button><button type="button" class="btn sm" data-sub="portdown"${i < L.length - 1 ? '' : ' disabled'}>↓ ${esc(t('sb_down'))}</button></div></div>` : '');
  };
  panel.EDIT.inp = (b) => portEd(b, 'sb_inname');
  panel.EDIT.outp = (b) => portEd(b, 'sb_outname');
  /** The values of a PID (js/sub.js, X.pidOf): its law, the two ways of writing it, its parts, its limits. */
  function pidEd(b, d, fs, row) {
    const o = X.pidOf(b), z = d.kind === 'pidz', has = (n) => fs.find((L) => L.name === n), r = (...l) => l.map((n) => (has(n) ? row(has(n)) : '')).join('');
    const ck = (k, key, on, note) => `<label class="chk row"><input type="checkbox" data-k="pid-${k}" data-pidc="${k}"${on ? ' checked' : ''}><span>${esc(t(key))}${note ? `<small>${esc(t(note))}</small>` : ''}</span></label>`;
    const e = z ? 'e_k' : 'e(t)', I = z ? 'T_s \\sum_{i \\le k} e_i' : '\\int_0^t e\\,\\mathrm{d}t', De = z ? '\\dfrac{e_k - e_{k-1}}{T_s}' : '\\dfrac{\\mathrm{d}e}{\\mathrm{d}t}';
    const It = z ? 'Ts·Σe' : '∫e dt', Dt = z ? '(e[k] − e[k−1])/Ts' : 'de/dt', et = z ? 'e[k]' : 'e';
    let tex, txt;
    const on = [o.P, o.I, o.D];
    if (o.T && (o.I || o.D)) {
      tex = 'K_p \\left( ' + [e, '\\dfrac{1}{T_i} ' + I, 'T_d ' + De].filter((_, i) => on[i]).join(' + ') + ' \\right)';
      txt = 'Kp·(' + [et, It + '/Ti', 'Td·' + Dt].filter((_, i) => on[i]).join(' + ') + ')';
    } else { tex = ['K_p\\, ' + e, 'K_i ' + I, 'K_d ' + De].filter((_, i) => on[i]).join(' + ') || '0'; txt = ['Kp·' + et, 'Ki·' + It, 'Kd·' + Dt].filter((_, i) => on[i]).join(' + ') || '0'; }
    const known = new Set(['Kp', 'Ki', 'Ti', 'Kd', 'Td', 'Tf', 'umin', 'umax', 'Tt']), more = fs.filter((L) => !known.has(L.name));
    return `<div data-live="pidlaw">${panel.math((z ? 'u_k' : 'u(t)') + ' = ' + tex, (z ? 'u[k]' : 'u') + ' = ' + txt)}</div>
      <div class="row seg-row"><label>${esc(t('pid_form'))}</label><div class="seg sm" data-live="sg-pid">${[[0, 'K<sub>i</sub>, K<sub>d</sub>'], [1, 'T<sub>i</sub>, T<sub>d</sub>']].map(([v, l]) => `<button type="button" data-pidt="${v}" class="${o.T === !!v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${ck('P', 'pid_P', o.P)}${r('Kp')}${ck('I', 'pid_I', o.I)}${r('Ki', 'Ti')}${ck('D', 'pid_D', o.D)}${r('Kd', 'Td', 'Tf')}
      ${ck('lim', 'pid_lim', o.lim)}${r('umin', 'umax')}${o.lim && o.I ? ck('aw', 'pid_aw', o.aw, 'pid_aw_note') + r('Tt') : ''}${z ? panel.tsRow() : ''}${more.map(row).join('')}`;
  }
  panel.EDIT.sub = (b) => {
    const rt = S().root, d = X.defOf(b), fs = X.fields(d, b), o = others(b), kn = kin(b), it = d.lib && X.item(d.lib), run = app().run, box = app().gid(b.id), full = BQ.simrun.sweepList(rt).length >= BQ.simrun.MAXP, swOf = (n) => (run.sws || []).find((w) => w.box === box && w.name === n) || null;
    const q = Object.assign({}, b, { p: Object.fromEntries(fs.map((L) => [L.name, X.valSrc(b, L)])) }), nm = it ? X.pick(it.name) : d.name, home = d.lib ? X.home(d.lib) : '', my = /^my\//.test(d.lib || '');
    const st = o.length ? tH('sb_st_linked', esc(list(o))) + ' ' + esc(t(o.length > 1 ? 'sb_st_all' : 'sb_st_both')) : tH('sb_st_alone');
    const touched = X.touched(rt, b.def), nw = X.news(rt, b.def);
    const lb = !d.lib ? t('sb_l_no') : !it ? t('sb_l_away', nm) : nw ? t('sb_l_new', nm, home) : touched ? t('sb_l_mod', nm, home) : t('sb_l_ok', nm, home);
    const sym = (n) => (X.isPid(d) && /^(K[pid]|T[idft]|umin|umax)$/.test(n) ? `<b class="psym">${n[0]}<sub>${n.slice(1)}</sub></b>` : `<b class="mono">${D.nameHTML(n)}</b>`);
    const row = (L) => panel.row(q, L.name, { label: `${sym(L.name)} <span class="subd">${esc(L.comment)}</span>`, unit: L.unitSrc || '', more: `<button type="button" class="swbtn${swOf(L.name) ? ' on' : full ? ' full' : ''}" data-sweep="${esc(L.name)}" data-swbox="${esc(box)}" title="${esc(swOf(L.name) ? t(run.sws.length > 1 ? 'sw_drop' : 'sw_stop') : full ? t('sw_max', BQ.simrun.MAXP) : t(run.sws ? 'sw_add' : 'sw_sweep', L.name))}">${panel.SW}</button>` }) + (swOf(L.name) ? panel.swCard(run, swOf(L.name), 'box') : '');
    return `${boxName(b)}
      ${X.isPid(d) ? pidEd(b, d, fs, row) : `<div class="fsec"><h4>${esc(t('sb_values'))}</h4></div>`}${X.isPid(d) ? '' : fs.map(row).join('') || `<p class="muted small">${esc(t('sb_novalues'))}</p>`}
      <div class="fsec"><h4>${esc(t('sb_inside'))}</h4></div><div class="subst${o.length ? ' on' : ''}" data-live="subst">${ico(o.length ? 'link' : 'cut')}<p>${st}</p></div>
      <div class="btnrow">${btn('enter', 'enter', 'sb_enter', true)}${o.length ? btn('break', 'cut', 'sb_break') : kn ? `<button type="button" class="btn sm" data-sub="relink">${ico('link')} ${esc(t('sb_relink', nameOf(kn)))}</button>` : ''}${btn('expand', 'expand', 'sb_expand')}</div>
      <div class="fsec"><h4>${esc(t('sb_lib'))}</h4></div><p class="muted small">${esc(lb)}${d.author ? ' ' + esc(t('sb_by', d.author)) + '.' : ''}</p>
      <div class="btnrow">${nw ? btn('fromlib', 'lib', 'sb_update', true) : it && touched ? btn('fromlib', 'lib', 'sb_retake') : ''}${!d.lib || !it || touched ? btn('tolib', 'lib', my && it ? 'sb_saveagain' : 'sb_tolib') : ''}${btn('sharebox', 'share', 'sb_share')}${d.prev ? btn('prevlib', 'up', 'sb_back') : ''}</div>`;
  };
  const params0 = panel.tabs.params;
  panel.tabs.params = () => {
    if (!S().path.length) return params0();
    const b = X.boxAt(S().root, S().path), pm = app().run.pm, fs = [...pm.defs.values()].filter((L) => L.isNum && !L.errs.length);
    return `<div class="subban" data-live="subban"><b>${esc(t('sb_vals', nameOf(b)))}</b> ${fs.map((L) => `<span><b class="mono">${D.nameHTML(L.name)}</b> = ${esc(pm.vals.has(L.name) ? val(pm.vals.get(L.name), L) : '?')}</span>`).join(' ') || esc(t('sb_nonep'))}<small>${esc(t('sb_vals_note'))}</small></div>` + params0();
  };

  // ---------------------------------------------------------------------------------------------------
  // Above the diagram: the way out of a box, the new version of a block; on it: what was pasted
  // ---------------------------------------------------------------------------------------------------
  /** true when the element appears or goes away */
  function show(el, h) { const was = el.hidden; el.hidden = !h; if (el._h !== h) { el._h = h; el.innerHTML = h; } return was !== el.hidden; }
  function crumb() {
    const s = S(), rt = s.root, on = s.path.length > 0;
    document.body.classList.toggle('insub', on);
    if (!on) return show($('crumb'), '');
    const bs = s.path.map((id, i) => X.boxAt(rt, s.path.slice(0, i + 1))), o = others(bs[bs.length - 1]);
    return show($('crumb'), `<button type="button" class="btn sm pri" data-subgo="${s.path.length - 1}">${ico('up')} ${esc(t('sb_leavebox'))}</button><nav><button type="button" data-subgo="0">${esc(rt.name || t('untitled'))}</button>${bs.map((q, i) => `<i>›</i>${i < bs.length - 1 ? `<button type="button" data-subgo="${i + 1}">${esc(nameOf(q))}</button>` : `<b>${esc(nameOf(q))}</b>`}`).join('')}</nav>`
      + (o.length ? `<span class="crl">${ico('link')} ${esc(t('sb_also', list(o)))}</span>${btn('breakin', '', 'sb_break')}` : `<span class="crl">${esc(t('sb_only'))}</span>`));
  }
  function chip() {
    const s = S(), q = s.pasted, b = q && app().block(q.id);
    let h = '';
    if (b && b.type === 'sub' && s.sel.length === 1 && s.sel[0].b === q.id) {
      const lk = b.def === q.d0;
      h = q.mine && s.root.defs[q.d0] ? `<span>${esc(t('sb_pasted'))}</span><div class="seg sm"><button type="button" data-sub="plink" class="${lk ? 'on' : ''}">${esc(t('sb_linked'))}</button><button type="button" data-sub="pfree" class="${lk ? '' : 'on'}">${esc(t('sb_alone'))}</button></div>`
        : `<span>${esc(t('sb_copyof', q.from || t('untitled')))}</span>`;
      // (its values followed names that do not exist here: the numbers they had, in one line)
      if (q.conv.length) h = h.replace('</span>', ' ' + esc(t('sb_conv')) + ' ' + q.conv.map(([n, , v]) => `<b class="nb">${D.nameHTML(n)} = ${esc(v)}</b>`).join(', ') + '.</span>');
      h += `<button type="button" class="px" data-sub="pclose" aria-label="${esc(t('und_close'))}">${BQ.X}</button>`;
    }
    show($('pasteChip'), h);
  }
  U.frame = () => {
    const c = crumb(), v = newVer();
    chip();
    if (c || v) { const f = BQ.editor.fitted(); setTimeout(() => { if (f || c) BQ.editor.fit(); BQ.plots.resize(); }, 0); }
  };
  U.ico = ico;
  U.ctx = (k) => `<button type="button" data-sub="${k}" title="${esc(t('sb_' + k) + (k === 'group' ? ' (Ctrl + G)' : ''))}">${ico(k)} ${esc(t('sb_' + k))}</button>`;

  // ---------------------------------------------------------------------------------------------------
  // The palette: « Plus » holds the groups that have no button of their own
  // ---------------------------------------------------------------------------------------------------
  /** The cells of a group: { type, preset }, or { html } */
  U.cells = (f) => {
    const s = S(), cur = app().curDef();
    if (f !== 'sub') return X.of(f).map((lib) => ({ type: 'sub', preset: { lib } }));
    const here = Object.keys(s.root.defs).filter((k) => X.users(k, s.root).length && !X.current(s.root, k) && !(cur && X.contains(s.root, k, cur)));
    return [{ type: 'sub', preset: { lib: 'new' } }].concat(s.path.length ? [{ type: 'inp', preset: {} }, { type: 'outp', preset: {} }] : [], X.of('sub').map((lib) => ({ type: 'sub', preset: { lib } })), here.map((def) => ({ type: 'sub', preset: { def } })),
      { html: `<button type="button" class="pitem pman" data-sub="manage" title="${esc(t('sb_manage'))}">${svg('M4 7h10M18 7h2M4 17h4M12 17h8M14 4.500h4v5h-4zM8 14.500h4v5H8z')}<span>${esc(t('sb_manages'))}</span></button>` });
  };
  U.tip = (it) => { if (it.preset.def) return ' — ' + t('sb_here'); const d = it.preset.lib !== 'new' && X.item(it.preset.lib); return d ? (d.desc ? ' — ' + X.pick(d.desc) : '') + (d.author ? ' (' + d.author + ')' : '') : ''; };
  const CAR = '<svg class="car" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 8l4-4 4 4"/></svg>';
  U.moreBtn = () => { const g = X.groupName(S().family); return `<button type="button" class="pmore${g ? ' on' : ''}" id="palMoreBtn" data-more="1" aria-haspopup="menu" aria-expanded="${!$('palMore').hidden}" title="${esc((g ? g + ' — ' : '') + t('sb_moretip'))}"><span>${esc(g || t('sb_more'))}</span>${CAR}</button>`; };
  function more(on) {
    const m = $('palMore'), b = $('palMoreBtn');
    if (on === !m.hidden) return;
    m.hidden = !on;
    if (b) b.setAttribute('aria-expanded', String(on));
    if (!on) return;
    const n = (f) => (f === 'txt' ? 1 : U.cells(f).filter((q) => q.type).length);
    m.innerHTML = X.groups().filter(([, l]) => l.length).map(([h, l]) => (h ? `<h4>${esc(h)}</h4>` : '') + l.map(([f, q]) => `<button type="button" role="menuitem" data-grp="${esc(f)}" class="${S().family === f ? 'on' : ''}"><b>${esc(q)}</b><span>${n(f)}</span></button>`).join('')).join('') + `<button type="button" role="menuitem" class="mman" data-sub="manage">${esc(t('sb_manage'))}…</button>`;
    const r = $('pal').getBoundingClientRect(), f = $('palFam').getBoundingClientRect();
    m.style.left = r.left + 'px'; m.style.bottom = (root.innerHeight - r.top) + 'px'; m.style.maxHeight = Math.max(160, r.top - 60) + 'px'; m.style.minWidth = f.width + 'px';
    (m.querySelector('.on') || m.querySelector('button')).focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------------------------------------------
  // The actions
  // ---------------------------------------------------------------------------------------------------
  const sel = () => app().selBlock(), one = (e) => ({ [e.dataset.id]: X.mine[e.dataset.id] });
  const ACT = {
    group: groupWindow, dogroup: doGroup, expand: expandWindow, doexpand: doExpand,
    enter: () => app().enter(sel().id),
    break: () => breakIt(sel()), breakin: () => breakIt(X.boxAt(S().root, S().path)),
    relink: () => { const b = sel(), k = kin(b).def; app().edit(t('sb_relink0'), () => { b.def = k; }, null, { hard: true }); },
    turnon: () => app().edit(t('ctx_on'), () => { delete sel().off; }, null, { hard: true }),
    portup: () => movePort(-1), portdown: () => movePort(1),
    tolib: () => saveWindow(sel().def), dosave: doSave,
    icon: (e) => { for (const q of e.parentNode.children) q.classList.toggle('on', q === e); },
    fromlib: () => update(sel().def), prevlib: () => revert(sel().def),
    upgo: (e) => update(e.dataset.k0), uprevert: (e) => revert(e.dataset.k0),
    upok: (e) => app().edit(t('sb_keepnew'), () => { S().root.defs[e.dataset.k0].prev.open = false; }),
    upskip: (e) => app().edit(t('sb_leave'), () => { const d = S().root.defs[e.dataset.k0]; d.skip = X.item(d.lib).v; }),
    plink: () => setLink(true), pfree: () => setLink(false), pclose: () => { S().pasted = null; chip(); },
    sharebox: () => { const b = sel(); U.k = b.def; app().modal(head(tH('sb_sharet', esc(X.defOf(b).name))) + `<p class="muted">${esc(t('sb_sharenote'))}</p><div class="btnrow">${btn('sharelink', '', 'sb_link', true)}${btn('sharefile', '', 'sb_file')}</div>`, 'narrow'); },
    sharelink: () => linkOf(single(U.k)), sharefile: () => { fileOf(single(U.k)); app().closeModal(); },
    putcome: (e) => { const it = come[e.dataset.id]; app().closeModal(); putItem(it, 'my/' + e.dataset.id); },
    keepcome: () => { const c = come; app().closeModal(); putMine((M) => Object.assign(M, c)); S().family = 'sub'; app().setPalette(true); app().renderPalette(); app().toast(t('sb_saved', names(c))); },
    manage: () => { more(false); ask = null; manage(); },
    putmine: (e) => { app().closeModal(); putItem(X.mine[e.dataset.id], 'my/' + e.dataset.id); },
    linkmine: (e) => linkOf(one(e)), filemine: (e) => fileOf(one(e)),
    delmine: (e) => { const k = e.dataset.id; if (ask !== k) { ask = k; manage(); return; } ask = null; putMine((M) => { delete M[k]; }); manage(); },
    fileall: () => fileOf(Object.fromEntries(X.of('sub').map((l) => [l.slice(3), X.item(l)])), t('fam_sub')),
    openblocks: () => { app().closeModal(); app().action('openfile'); },
    linklib: (e) => app().shareWindow({ url: page() + '?bib=' + e.dataset.id, title: X.pick(BQ.library[e.dataset.id].name), note: t('sb_liblinknote') }),
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest) return;
    const a = e.target.closest('[data-sub]'), g = e.target.closest('[data-subgo]'), b = e.target.closest('[data-more]'), f = e.target.closest('[data-grp]');
    if (!a && !g && !b && !f) return;
    e.stopPropagation();
    if (a) ACT[a.dataset.sub](a);
    else if (g) app().go(S().path.slice(0, +g.dataset.subgo));
    else if (b) more($('palMore').hidden);
    else { S().family = f.dataset.grp; S().place = null; more(false); app().refresh(); app().renderPalette(); $('palStrip').scrollLeft = 0; }
  }, true);
  document.addEventListener('pointerdown', (e) => { if (!$('palMore').hidden && !e.target.closest('#palMore, #palMoreBtn')) more(false); }, true);
  root.addEventListener('resize', () => more(false));
  panel.on('input', (e) => {
    if (!e.target.dataset.subname) return false;
    const b = sel(), v = e.target.value;
    if (b) app().edit(t('sb_name'), () => {
      if (b.type !== 'sub') { b.name = portName(v); return; }
      b.name = X.oneLine(v.replace(/[·]/g, ' '));
      if (/\S\s*\n/.test(v)) b.nl = v.replace(/[·]/g, ' '); else delete b.nl;
      if (e.target.rows) multi = b.id;
    }, 'sn:' + b.id);
    if (e.target.rows) e.target.rows = v.split('\n').length;
    return true;
  });
  panel.on('click', (e) => {
    const k = e.target.closest('[data-pidt]'), b = k && sel();
    if (!b) return false;
    const T = k.dataset.pidt === '1';
    if (T === X.pidOf(b).T) return true;
    const r = X.pidForm(b, X.defOf(b), app().run.pm.vals, T);
    if (!r) { app().toast(t('pid_noform')); return true; }
    app().edit(t('pid_form'), () => { Object.assign(b.p, r.p); b.pid = r.pid; if (!Object.keys(b.pid).length) delete b.pid; }, null, { hard: true });
    return true;
  });
  // (two ports, or two boxes, of the same name: the second one gets a number once the name is written)
  panel.on('change', (e) => {
    if (e.target.dataset.pidc) {
      const b = sel(), k = e.target.dataset.pidc, v = e.target.checked;
      if (b) app().edit(t('act_edit'), () => { b.pid = Object.assign({}, b.pid, { [k]: v }); if (v === (k !== 'lim')) delete b.pid[k]; if (!Object.keys(b.pid).length) delete b.pid; }, null, { hard: true });
      return true;
    }
    if (e.target.dataset.submulti) {
      const b = sel(), on = e.target.checked;
      if (!b) return true;
      multi = on ? b.id : null;
      if (!on && cutName(b)) app().edit(t('sb_name'), () => { delete b.nl; }, null, { hard: true }); else app().refresh();
      const f = document.querySelector('[data-subname]');
      if (on && f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      return true;
    }
    if (!e.target.dataset.subname) return false;
    const b = sel(), same = b && S().model.blocks.filter((q) => q !== b && (b.type === 'sub' ? q.type !== 'inp' && q.type !== 'outp' : q.type === b.type)).map((q) => q.name);
    if (b && (!b.name || same.includes(b.name))) app().edit(t('sb_name'), () => { b.name = X.uniq(b.name || (b.type === 'sub' ? X.defOf(b).name : b.type === 'inp' ? 'u' : 'y'), new Set(same)); }, 'sn:' + b.id, { hard: true });
    BQ.app.renderPalette();
    return true;
  });
  document.addEventListener('keydown', (e) => {
    const m = $('palMore'), mod = e.ctrlKey || e.metaKey;
    if (m && !m.hidden) {
      const l = [...m.querySelectorAll('button')], i = l.indexOf(document.activeElement);
      if (e.key === 'Escape') { more(false); $('palMoreBtn').focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); else return;
      e.preventDefault(); e.stopPropagation();
      return;
    }
    if (e.key === 'Enter' && (e.target.id === 'sgName' || e.target.id === 'svName')) { e.preventDefault(); (e.target.id === 'sgName' ? doGroup : doSave)(); }
    else if (mod && !e.altKey && e.key.toLowerCase() === 'g' && $('modal').hidden) { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) expandWindow(); else groupWindow(); }
  }, true);
})(window);
