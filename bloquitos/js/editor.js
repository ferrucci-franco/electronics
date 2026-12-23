/* The diagram: drawing (SVG) and editing with a mouse or a finger (cahier §5.4, §8.2).
 *   - a block of the palette is added in the middle of the view, or dragged from the palette;
 *   - to connect: tap an output then an input (or the block itself; a sum gets a new input), or drag from a port;
 *   - a wire is routed with right angles; its free segment can be dragged; ↺ gives the automatic route back;
 *   - mouse: drag on the background = selection rectangle, wheel = move, Ctrl + wheel = zoom;
 *     finger: drag on the background = move the view, two fingers = zoom. */
(function (root) {
  'use strict';
  const BQ = root.BQ, D = BQ.draw, t = (...a) => BQ.t(...a), esc = D.esc;
  const app = () => BQ.app, S = () => BQ.app.S;
  const V = { x: 40, y: 40, k: 1 };
  let svg, world, lw, lb, lo, G = new Map(), R = new Map(), gest = null, pointers = new Map(), clip = null;
  const snap = (v) => Math.round(v / 10) * 10;
  const ed = BQ.editor = {};

  ed.toWorld = (cx, cy) => { const r = svg.getBoundingClientRect(); return { x: (cx - r.left - V.x) / V.k, y: (cy - r.top - V.y) / V.k }; };
  const applyView = () => { world.setAttribute('transform', `translate(${V.x.toFixed(1)} ${V.y.toFixed(1)}) scale(${V.k.toFixed(4)})`); };
  ed.zoom = (f, cx, cy) => {
    const r = svg.getBoundingClientRect();
    if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const k = Math.min(3, Math.max(0.25, V.k * f)), px = cx - r.left, py = cy - r.top;
    V.x = px - (px - V.x) * k / V.k; V.y = py - (py - V.y) * k / V.k; V.k = k;
    applyView();
  };
  ed.fit = () => {
    const m = S().model, r = svg.getBoundingClientRect();
    if (!r.width) return;
    if (!m.blocks.length) { V.k = 1; V.x = 40; V.y = 40; applyView(); return; }
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const b of m.blocks) { const g = D.geom(b); x1 = Math.min(x1, g.x - 14); y1 = Math.min(y1, g.y - 22); x2 = Math.max(x2, g.x + g.w + 14); y2 = Math.max(y2, g.y + g.h + 20); }
    for (const rr of R.values()) for (const p of rr.pts) { x1 = Math.min(x1, p[0]); y1 = Math.min(y1, p[1]); x2 = Math.max(x2, p[0]); y2 = Math.max(y2, p[1]); }
    const padX = 30, padT = 46, padB = 58;
    V.k = Math.min(1.6, Math.max(0.3, Math.min((r.width - 2 * padX) / Math.max(60, x2 - x1), (r.height - padT - padB) / Math.max(40, y2 - y1))));
    V.x = (r.width - (x1 + x2) * V.k) / 2; V.y = padT + ((r.height - padT - padB) - (y1 + y2) * V.k) / 2 + 0;
    V.y = (r.height + padT - padB) / 2 - (y1 + y2) / 2 * V.k;
    applyView();
  };
  ed.resize = () => {};
  ed.freeSpot = () => {
    const r = svg.getBoundingClientRect(), c = ed.toWorld(r.left + r.width / 2, r.top + r.height / 2);
    let x = snap(c.x - 30), y = snap(c.y - 20);
    const taken = () => S().model.blocks.some((b) => Math.abs(b.x - x) < 50 && Math.abs(b.y - y) < 40);
    for (let i = 0; i < 20 && taken(); i++) { x += 20; y += 20; }
    return { x, y };
  };

  // ---------------------------------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------------------------------
  function blockNote(b, run) {
    if (!run) return '';
    const vals = run.pm.vals;
    const num = (src) => { const r = BQ.params.evalExpr(src, vals); return r.err || r.v.m ? null : r.v; };
    if (b.type === 'gain' && !BQ.blocks.isNum(b.p.k)) {
      let v = num(b.p.k), rng = '';
      if (!v) return '';
      if (run.sw && run.runs) {
        const xs = run.runs.map((q) => { const r = BQ.params.evalExpr(b.p.k, q.vals); return r.err || r.v.m ? NaN : r.v.s; });
        if (Math.abs(xs[0] - xs[xs.length - 1]) > 1e-12 * Math.abs(xs[0])) { v = { s: xs[S().hi], d: v.d }; rng = ` (${BQ.fmt(xs[0])} … ${BQ.fmt(xs[xs.length - 1])})`; }
      }
      const u = BQ.units.dimStr(v.d);
      return '= ' + BQ.fmt(v.s) + (u ? ' ' + u : '') + rng;
    }
    if (b.type === 'integ' && !(BQ.blocks.isNum(b.p.x0) && +b.p.x0 === 0)) { const v = num(b.p.x0); return v ? D.dispName(b.name || 'x') + '(0) = ' + BQ.fmt(v.s) : ''; }
    if (b.type === 'src') return t('src_' + b.p.kind) + (b.p.one ? ' ×1' : '');
    return '';
  }
  ed.render = () => {
    const A = app(), s = S(), m = s.model, run = A.run, style = m.ui.style;
    const selB = new Set(s.sel.filter((x) => x.b).map((x) => x.b)), selW = new Set(s.sel.filter((x) => x.w).map((x) => x.w));
    G = new Map(m.blocks.map((b) => [b.id, D.geom(b)]));
    R = new Map();
    const box = (g) => [g.x, g.y, g.x + g.w, g.y + g.h];
    const shown = A.shown(), sigIdx = new Map();
    if (shown && shown.sys) for (const q of shown.sys.signals) if (!q.hidden) sigIdx.set(q.block + ':' + q.k, q.idx);
    const swBlocks = new Set();
    if (run && run.sw) { for (const b of m.blocks) for (const k in b.p) { if (typeof b.p[k] === 'string' && new RegExp('(^|[^' + BQ.expr.IDC + '0-9])' + run.sw.key + '($|[^' + BQ.expr.IDC + '0-9])').test(b.p[k])) swBlocks.add(b.id); } }
    // wires
    let hw = '';
    const bySrc = new Map(), inUse = new Set();
    for (const w of m.wires) {
      const gs = G.get(w.from[0]), gt = G.get(w.to[0]);
      if (!gs || !gt || !gs.outs[w.from[1]] || !gt.ins[w.to[1]]) continue;
      const r = D.route(gs.outs[w.from[1]], gt.ins[w.to[1]], box(gs), box(gt), w);
      R.set(w.id, r);
      inUse.add(w.to[0] + ':' + w.to[1]);
      const key = w.from[0] + ':' + w.from[1];
      if (!bySrc.has(key)) bySrc.set(key, []);
      bySrc.get(key).push(w);
    }
    for (const w of m.wires) {
      const r = R.get(w.id);
      if (!r) continue;
      const d = D.pathD(r.pts);
      hw += `<path class="wire${selW.has(w.id) ? ' sel' : ''}" d="${d}" marker-end="url(#arw)"/><path class="whit" data-w="${w.id}" d="${d}"/>`;
    }
    for (const [key, ws] of bySrc) {
      for (let i = 1; i < ws.length; i++) {
        let best = null;
        for (let j = 0; j < i; j++) { const p = D.divergence(R.get(ws[j].id).pts, R.get(ws[i].id).pts); if (p) best = p; }
        if (best) hw += `<circle class="jdot" cx="${best[0]}" cy="${best[1]}" r="3.4"/>`;
      }
    }
    lw.innerHTML = hw;
    // blocks
    let hb = '', ho = '';
    for (const b of m.blocks) {
      const g = G.get(b.id), err = run && run.blockErr.get(b.id);
      const cls = 'blk' + (selB.has(b.id) ? ' sel' : '') + (err ? ' err' : '') + (swBlocks.has(b.id) ? ' sw' : '') + ' t-' + b.type;
      hb += `<g class="${cls}" data-b="${b.id}" transform="translate(${b.x} ${b.y})"><rect class="bhit" x="-6" y="-6" width="${g.w + 12}" height="${g.h + 12}" rx="8"/>${D.shapeSVG(b, g, style)}${D.symbol(b, g, style)}</g>`;
      hb += D.portLabels(b, g);
      // name of the signal (and its value at the instant shown), above the block
      if (m.ui.names && b.name && BQ.blocks.nout(b) === 1 && b.type !== 'ss') {
        const key = b.id + ':0';
        let txt = esc(D.dispName(b.name));
        if (m.ui.values && shown && shown.res && sigIdx.has(key)) { const v = A.cleanAt(shown.res, sigIdx.get(key), s.t); if (isFinite(v)) txt += `<tspan class="wval"> = ${esc(BQ.fmt(v, 3))}${b.unit ? ' ' + esc(b.unit) : ''}</tspan>`; }
        hb += `<text class="wname" x="${b.x + g.w / 2}" y="${b.y - (g.shape === 'circle' ? 3 : 7)}" text-anchor="middle">${txt}</text>`;
      }
      const note = blockNote(b, run);
      if (note || err) hb += `<text class="vtxt${err ? ' err' : ''}" x="${b.x + g.w / 2}" y="${b.y + g.h + 14}">${esc(err ? t('err_short') : note)}</text>`;
      g.outs.forEach((p, k) => { ho += `<circle class="port out" data-out="${b.id}:${k}" cx="${p.x}" cy="${p.y}" r="4.2"/><circle class="phit" data-out="${b.id}:${k}" cx="${p.x + p.dx * 4}" cy="${p.y}" r="13"/>`; });
      g.ins.forEach((p, i) => {
        const used = inUse.has(b.id + ':' + i);
        if (!used) ho += `<circle class="port in" data-in="${b.id}:${i}" cx="${p.x}" cy="${p.y}" r="4.2"/>`;
        ho += `<circle class="phit${used ? ' used' : ''}" data-in="${b.id}:${i}" cx="${p.x + p.dx * 6}" cy="${p.y + p.dy * 6}" r="${used ? 9 : 13}"/>`;
        if (b.type === 'sum' && g.shape === 'circle' && selB.has(b.id) && s.sel.length === 1) ho += `<circle class="sumport" data-sumport="${b.id}:${i}" cx="${p.x + p.dx * 3}" cy="${p.y + p.dy * 3}" r="6"/>`;
      });
    }
    lb.innerHTML = hb;
    if (gest && gest.rub) ho += `<rect class="rubber" x="${Math.min(gest.rub.x0, gest.rub.x1)}" y="${Math.min(gest.rub.y0, gest.rub.y1)}" width="${Math.abs(gest.rub.x1 - gest.rub.x0)}" height="${Math.abs(gest.rub.y1 - gest.rub.y0)}"/>`;
    if (gest && gest.line) ho += `<path class="wire ghost" d="M${gest.line.join(' ')}"/>`;
    if (gest && gest.guide) ho += gest.guide.o === 'v' ? `<path class="guide" d="M${gest.guide.v} -5000V5000"/>` : `<path class="guide" d="M-5000 ${gest.guide.v}H5000"/>`;
    lo.innerHTML = ho;
    svg.classList.toggle('conn-from', !!(s.connect && s.connect.from));
    svg.classList.toggle('conn-to', !!(s.connect && s.connect.to));
    document.getElementById('empty').innerHTML = m.blocks.length ? '' : `<div>${esc(t('empty_hint'))}</div>`;
    renderStatus();
    renderCtx();
  };
  function renderStatus() {
    const A = app(), run = A.run, el = document.getElementById('stat');
    let cls = '', txt = t('st_ok');
    if (!run) return;
    const res = run.res;
    if (run.errors.length) { const e = run.errors[0]; cls = 'err'; txt = (run.errors.length > 1 ? t('st_errors', run.errors.length) + ' · ' : '') + A.errText(e); }
    else if (res && res.error) { cls = 'err'; txt = t('err_run_' + res.error.code, BQ.fmt(res.error.t, 3)); }
    else if (run.pm.nErr) { cls = 'warn'; txt = t('st_perr', run.pm.nErr); }
    else if (res && unstable(res)) { cls = 'warn'; txt = t('st_unstable'); }
    else if (run.sw) txt = t('st_sweep', run.sw.vs.length);
    el.className = 'stat ' + cls;
    el.querySelector('.tx').textContent = txt;
    el.title = txt;
  }
  /** The amplitude grows: the largest excursion of the last quarter is much larger than that of the first half. */
  function unstable(res) {
    const n = res.t.length, tE = res.t[n - 1];
    if (app().S.model.sim.method === 'auto' || n < 20) return false;
    for (const Y of res.Y) {
      let a = 0, b2 = 0;
      for (let i = 0; i < n; i++) { const v = Math.abs(Y[i] - Y[n - 1 > 0 ? 0 : 0]); if (res.t[i] < tE / 2) a = Math.max(a, v); else if (res.t[i] > 0.75 * tE) b2 = Math.max(b2, v); }
      if (a > 0 && b2 > 20 * a) return true;
    }
    return false;
  }
  function renderCtx() {
    const A = app(), s = S(), el = document.getElementById('ctx');
    let h = '';
    const btn = (act, label, title) => `<button data-ctx="${act}" title="${esc(title || label)}">${label}</button>`;
    if (s.connect) h = `<span>${esc(t(s.connect.from ? 'ctx_conn_from' : 'ctx_conn_to'))}</span>` + btn('cancel', esc(t('cancel')));
    else if (s.sel.length > 1) h = `<span>${esc(t('ctx_multi', s.sel.length))}</span>` + btn('dup', '⧉ ' + esc(t('ctx_dup'))) + btn('del', '🗑 ' + esc(t('ctx_del')));
    else if (A.selBlock()) h = btn('flip', '⇋ ' + esc(t('ctx_flip'))) + btn('dup', '⧉ ' + esc(t('ctx_dup'))) + btn('del', '🗑 ' + esc(t('ctx_del')));
    else if (A.selWire()) {
      const w = A.selWire(), man = w.mx != null || w.my != null;
      h = `<span class="tag ${man ? 'man' : ''}">${esc(t(man ? 'ctx_manual' : 'ctx_autoroute'))}</span>` + (man ? btn('auto', '↺ ' + esc(t('ctx_reroute'))) : '') + btn('plot', '📈 ' + esc(t('ctx_plot'))) + btn('branch', '⑂ ' + esc(t('ctx_branch'))) + btn('del', '🗑 ' + esc(t('ctx_del')));
    }
    el.innerHTML = h;
    el.classList.toggle('on', !!h);
  }

  // ---------------------------------------------------------------------------------------------------
  // Editing
  // ---------------------------------------------------------------------------------------------------
  const firstFree = (b) => { const n = BQ.blocks.nin(b), m = S().model; for (let i = 0; i < n; i++) if (!m.wires.some((w) => w.to[0] === b.id && w.to[1] === i)) return i; return -1; };
  function finishConnect(from, to) {
    const A = app();
    if (from[0] === to[0] && BQ.blocks.DEFS[A.block(to[0]).type].fam !== 'cont') { A.toast(t('conn_self')); return; }
    A.edit(t('act_connect'), () => { A.connect(from, to); S().connect = null; });
  }
  /** A click (or the end of a drag) on something while a connection is being made. */
  function connectTo(hit) {
    const A = app(), s = S(), c = s.connect;
    if (c.from) {
      if (hit.in) return finishConnect(c.from, hit.in), true;
      if (hit.b) {
        const b = A.block(hit.b);
        let i = firstFree(b);
        if (i < 0 && b.type === 'sum') { A.checkpoint(t('act_connect')); i = A.sumAddInput(b, A.block(c.from[0])); A.connect(c.from, [b.id, i]); s.connect = null; A.changed({ hard: true }); return true; }
        if (i < 0 && BQ.blocks.nin(b) === 1) i = 0;
        if (i >= 0) return finishConnect(c.from, [b.id, i]), true;
        A.toast(t('conn_full'));
        return true;
      }
    } else if (c.to) {
      if (hit.out) return finishConnect(hit.out, c.to), true;
      if (hit.b && BQ.blocks.nout(A.block(hit.b)) >= 1) return finishConnect([hit.b, 0], c.to), true;
      if (hit.w) { const w = s.model.wires.find((x) => x.id === hit.w); return finishConnect(w.from, c.to), true; }
    }
    return false;
  }
  const hitOf = (el) => {
    if (!el || !el.closest) return {};
    let q;
    if ((q = el.closest('[data-sign]'))) { const [b, i] = q.dataset.sign.split(':'); return { sign: [b, +i] }; }
    if ((q = el.closest('[data-sumport]'))) { const [b, i] = q.dataset.sumport.split(':'); return { sumport: [b, +i] }; }
    if ((q = el.closest('[data-out]'))) { const [b, k] = q.dataset.out.split(':'); return { out: [b, +k] }; }
    if ((q = el.closest('[data-in]'))) { const [b, i] = q.dataset.in.split(':'); return { in: [b, +i] }; }
    if ((q = el.closest('[data-b]'))) return { b: q.dataset.b };
    if ((q = el.closest('[data-w]'))) return { w: q.dataset.w };
    return {};
  };
  function deleteSel() {
    const A = app(), s = S();
    if (!s.sel.length) return;
    A.edit(t('ctx_del'), (m) => {
      const ws = new Set(s.sel.filter((x) => x.w).map((x) => x.w));
      m.wires = m.wires.filter((w) => !ws.has(w.id));
      A.removeBlocks(s.sel.filter((x) => x.b).map((x) => x.b));
      s.sel = [];
    }, null, { hard: true });
  }
  // --- clipboard: blocks, the wires between them and the parameter lines they use
  function clipOf(ids) {
    const A = app(), m = S().model, set = new Set(ids), pm = A.run ? A.run.pm : BQ.params.build(m.params);
    const blocks = m.blocks.filter((b) => set.has(b.id)), lines = [], seen = new Set();
    const need = (name) => { if (seen.has(name)) return; seen.add(name); const L = pm.defs.get(name); if (!L) return; for (const d of L.deps || []) need(d); lines.push(L.raw); };
    for (const b of blocks) for (const k in b.p) if (typeof b.p[k] === 'string') { try { for (const n of BQ.expr.idsOf(BQ.expr.parse(b.p[k]))) need(n); } catch (e) { for (const mm of b.p[k].matchAll(new RegExp('[' + BQ.expr.IDC + '][' + BQ.expr.IDC + '0-9]*', 'g'))) need(mm[0]); } }
    return { bq: 'clip', blocks: JSON.parse(JSON.stringify(blocks)), wires: JSON.parse(JSON.stringify(m.wires.filter((w) => set.has(w.from[0]) && set.has(w.to[0])))), lines };
  }
  function pasteClip(c, dx) {
    const A = app(), s = S();
    if (!c || c.bq !== 'clip' || !c.blocks.length) return;
    A.edit(t('act_paste'), (m) => {
      const map = new Map(), used = new Set(m.blocks.map((b) => b.name));
      for (const b of c.blocks) {
        const nb = JSON.parse(JSON.stringify(b));
        nb.id = A.newId(); map.set(b.id, nb.id); nb.x += dx; nb.y += dx;
        if (nb.name) { let n = nb.name, i = 2; const base = nb.name.replace(/\d+$/, ''); while (used.has(n)) n = base + (i++); nb.name = n; used.add(n); }
        m.blocks.push(nb);
      }
      for (const w of c.wires) m.wires.push({ id: A.newId('w'), from: [map.get(w.from[0]), w.from[1]], to: [map.get(w.to[0]), w.to[1]] });
      const pm = BQ.params.build(m.params);
      let kept = 0;
      for (const raw of c.lines || []) {
        const L = BQ.params.analyzeLine(raw, 0);
        if (L.kind !== 'assign') continue;
        if (!pm.defs.has(L.name)) m.params = m.params.replace(/\s*$/, '') + (m.params.trim() ? '\n' : '') + raw;
        else if (pm.defs.get(L.name).raw.replace(/\s+/g, '') !== raw.replace(/\s+/g, '')) kept++;
      }
      if (kept) A.toast(t('paste_kept', kept));
      s.sel = [...map.values()].map((id) => ({ b: id }));
    }, null, { hard: true });
  }
  async function copySel(cut) {
    const s = S(), ids = s.sel.filter((x) => x.b).map((x) => x.b);
    if (!ids.length) return;
    clip = clipOf(ids);
    try { await navigator.clipboard.writeText(JSON.stringify(clip)); } catch (e) { /* kept in memory */ }
    if (cut) deleteSel(); else app().toast(t('copied'));
  }
  async function paste() {
    let c = clip;
    try { const txt = await navigator.clipboard.readText(); const j = JSON.parse(txt); if (j && j.bq === 'clip') c = j; } catch (e) { /* not ours, or no permission */ }
    pasteClip(c, 30);
  }
  ed.key = (e, mod, k) => {
    const A = app(), s = S();
    if (e.key === 'Delete' || e.key === 'Backspace') { deleteSel(); return true; }
    if (mod && k === 'c') { copySel(false); return true; }
    if (mod && k === 'x') { copySel(true); return true; }
    if (mod && k === 'v') { paste(); return true; }
    if (mod && k === 'd') { pasteClip(clipOf(s.sel.filter((x) => x.b).map((x) => x.b)), 30); return true; }
    if (mod && k === 'a') { s.sel = s.model.blocks.map((b) => ({ b: b.id })); A.refresh(); return true; }
    if (/^Arrow/.test(e.key) && s.sel.some((x) => x.b)) {
      const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
      A.edit(t('act_move'), () => { for (const x of s.sel) if (x.b) { const b = A.block(x.b); b.x += d[0]; b.y += d[1]; } }, 'arrows');
      return true;
    }
    return false;
  };
  function ctxAction(act) {
    const A = app(), s = S();
    if (act === 'cancel') { s.connect = null; A.refresh(); }
    else if (act === 'del') deleteSel();
    else if (act === 'dup') pasteClip(clipOf(s.sel.filter((x) => x.b).map((x) => x.b)), 30);
    else if (act === 'flip') A.edit(t('ctx_flip'), () => { const b = A.selBlock(); b.flip = !b.flip; });
    else if (act === 'auto') A.edit(t('ctx_reroute'), () => { const w = A.selWire(); delete w.mx; delete w.my; });
    else if (act === 'branch') { s.connect = { from: A.selWire().from.slice() }; A.refresh(); }
    else if (act === 'plot') BQ.plots.addSignal(A.selWire().from.join(':'));
  }

  // ---------------------------------------------------------------------------------------------------
  // Pointer
  // ---------------------------------------------------------------------------------------------------
  function onDown(e) {
    if (e.target.closest('.ctx, .zoomb, .stat, .chips')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {                                    // two fingers: zoom and move
      const [a, b] = [...pointers.values()];
      gest = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), k0: V.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: V.x, vy: V.y };
      return;
    }
    const hit = hitOf(e.target), p = ed.toWorld(e.clientX, e.clientY);
    gest = { mode: null, hit, x0: e.clientX, y0: e.clientY, p0: p, touch: e.pointerType === 'touch', btn: e.button, shift: e.shiftKey, id: e.pointerId };
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
    if (e.button === 1 || e.button === 2) { gest.mode = 'pan'; gest.vx = V.x; gest.vy = V.y; e.preventDefault(); }
  }
  function startMode(e) {
    const A = app(), s = S(), g = gest, h = g.hit;
    if (h.out) { g.mode = 'wire'; s.connect = { from: h.out }; }
    else if (h.in) { g.mode = 'wire'; s.connect = { to: h.in }; }
    else if (h.sumport) { g.mode = 'sumport'; A.checkpoint(t('act_port')); }
    else if (h.b && !h.sign) {
      if (!s.sel.some((x) => x.b === h.b)) s.sel = g.shift ? s.sel.concat([{ b: h.b }]) : [{ b: h.b }];
      g.mode = 'move'; A.checkpoint(t('act_move'));
      g.start = s.sel.filter((x) => x.b).map((x) => { const b = A.block(x.b); return { b, x: b.x, y: b.y }; });
    } else if (h.w) {
      const r = R.get(h.w), w = s.model.wires.find((x) => x.id === h.w);
      if (r && r.kind && !(g.touch && !s.sel.some((x) => x.w === h.w))) { g.mode = 'seg'; g.w = w; g.kind = r.kind; A.checkpoint(t('act_wire')); s.sel = [{ w: w.id }]; }
      else { g.mode = 'pan'; g.vx = V.x; g.vy = V.y; }
    } else if (g.touch) { g.mode = 'pan'; g.vx = V.x; g.vy = V.y; }
    else { g.mode = 'rub'; g.rub = { x0: g.p0.x, y0: g.p0.y, x1: g.p0.x, y1: g.p0.y }; }
  }
  function onMove(e) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gest) return;
    const A = app(), s = S(), g = gest;
    if (g.mode === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, r = svg.getBoundingClientRect();
      const k = Math.min(3, Math.max(0.25, g.k0 * d / g.d0));
      V.x = (cx - r.left) - ((g.cx - r.left) - g.vx) * k / g.k0; V.y = (cy - r.top) - ((g.cy - r.top) - g.vy) * k / g.k0; V.k = k;
      applyView();
      return;
    }
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.mode) { if (Math.hypot(dx, dy) < (g.touch ? 9 : 4)) return; startMode(e); }
    const p = ed.toWorld(e.clientX, e.clientY);
    if (g.mode === 'pan') { V.x = g.vx + dx; V.y = g.vy + dy; applyView(); return; }
    if (g.mode === 'move') { for (const q of g.start) { q.b.x = snap(q.x + dx / V.k); q.b.y = snap(q.y + dy / V.k); } ed.render(); return; }
    if (g.mode === 'rub') { g.rub.x1 = p.x; g.rub.y1 = p.y; ed.render(); return; }
    if (g.mode === 'wire') {
      const c = s.connect, port = c.from ? G.get(c.from[0]).outs[c.from[1]] : G.get(c.to[0]).ins[c.to[1]];
      g.line = [port.x, port.y, 'L', p.x.toFixed(1), p.y.toFixed(1)];
      ed.render();
      return;
    }
    if (g.mode === 'seg') {
      // magnetic: the grid, and the heights / abscissas of the two ports
      const w = g.w, gs = G.get(w.from[0]).outs[w.from[1]], gt = G.get(w.to[0]).ins[w.to[1]];
      const raw = g.kind === 'mx' ? p.x : p.y, cands = g.kind === 'mx' ? [gs.x + gs.dx * 20, gt.x + gt.dx * 20] : [gs.y, gt.y];
      let v = snap(raw); g.guide = null;
      for (const c of cands) if (Math.abs(raw - c) < 6) { v = c; g.guide = { o: g.kind === 'mx' ? 'v' : 'h', v: c }; }
      if (g.kind === 'mx') { w.mx = v; delete w.my; } else { w.my = v; delete w.mx; }
      ed.render();
      return;
    }
    if (g.mode === 'sumport') {
      const [bid, i] = g.hit.sumport, b = A.block(bid);
      let a = Math.atan2((b.y + 20) - p.y, (p.x - (b.x + 20)) * (b.flip ? -1 : 1)) * 180 / Math.PI;
      a = (Math.round(a / 45) * 45 + 360) % 360;
      const pos = D.sumPos(b);
      if (a !== 0 && a !== pos[i] && !pos.some((x, k) => k !== i && x === a)) { pos[i] = a; b.pos = pos; if (navigator.vibrate) navigator.vibrate(8); ed.render(); }
    }
  }
  function onUp(e) {
    pointers.delete(e.pointerId);
    const A = app(), s = S(), g = gest;
    if (!g) return;
    if (g.mode === 'pinch') { if (pointers.size === 0) gest = null; return; }
    gest = null;
    if (!g.mode) return click(g, e);
    if (g.mode === 'move' || g.mode === 'seg' || g.mode === 'sumport') { A.changed(); return; }
    if (g.mode === 'rub') {
      const x1 = Math.min(g.rub.x0, g.rub.x1), x2 = Math.max(g.rub.x0, g.rub.x1), y1 = Math.min(g.rub.y0, g.rub.y1), y2 = Math.max(g.rub.y0, g.rub.y1);
      s.sel = s.model.blocks.filter((b) => { const q = G.get(b.id); return q.x < x2 && q.x + q.w > x1 && q.y < y2 && q.y + q.h > y1; }).map((b) => ({ b: b.id }));
      A.refresh();
      return;
    }
    if (g.mode === 'wire') {
      const el = document.elementFromPoint(e.clientX, e.clientY), hit = hitOf(el);
      if (!(s.connect && connectTo(hit))) { s.connect = null; A.refresh(); }
      return;
    }
    ed.render();
  }
  function click(g, e) {
    const A = app(), s = S(), h = g.hit;
    if (g.btn === 2) return;
    if (h.sign) {
      A.edit(t('act_sign'), () => { const b = A.block(h.sign[0]), a = b.p.signs.split(''); a[h.sign[1]] = a[h.sign[1]] === '-' ? '+' : '-'; b.p.signs = a.join(''); if (b.autoNeg) delete b.autoNeg[h.sign[1]]; });
      return;
    }
    if (s.connect) {
      if (connectTo(h)) return;
      if (h.out && s.connect.from) { s.connect = { from: h.out }; A.refresh(); return; }
      s.connect = null; A.refresh();
      return;
    }
    if (h.out) { s.connect = { from: h.out }; A.refresh(); return; }
    if (h.in) { s.connect = { to: h.in }; A.refresh(); return; }
    if (h.sumport) return;
    if (h.b) {
      if (g.shift) { const k = s.sel.findIndex((x) => x.b === h.b); if (k >= 0) s.sel.splice(k, 1); else s.sel.push({ b: h.b }); A.refresh(); }
      else A.select({ b: h.b }, { open: true });
      return;
    }
    if (h.w) { A.select({ w: h.w }, { open: false, keepTab: true }); return; }
    if (s.sel.length) A.select(null);
  }
  ed.init = () => {
    svg = document.getElementById('diag'); world = document.getElementById('world');
    lw = document.getElementById('lw'); lb = document.getElementById('lb'); lo = document.getElementById('lo');
    applyView();
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); if (gest && gest.mode && gest.mode !== 'pan' && gest.mode !== 'pinch') { gest = null; app().changed(); } else gest = null; });
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) ed.zoom(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
      else { V.x -= e.deltaX; V.y -= e.deltaY; applyView(); }
    }, { passive: false });
    document.getElementById('ctx').addEventListener('click', (e) => { const b = e.target.closest('[data-ctx]'); if (b) ctxAction(b.dataset.ctx); });
  };
})(window);
