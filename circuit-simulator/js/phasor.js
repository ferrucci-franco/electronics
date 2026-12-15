/* Electrotechnics sheet: the phasor (Fresnel) diagram, a tab of its own.
 *
 * What is drawn: the fundamentals (RMS phasors, referred to a sine as everywhere in power.js) of what the user
 * chose, element by element:
 *  - a two-terminal element (R, L, C, AC source, plate load, motor in single phase…): its V and its I, in the
 *    reference directions of the element (C.refs: + − and the arrow, drawn on the circuit while the tab is open,
 *    and reversed by a tap on them);
 *  - a three-phase source or load (and the capacitor bank, the motor): its simple voltages V1 V2 V3 (from the
 *    lines to its star point), its compound ones U12 U23 U31, its line currents I1 I2 I3, the currents J12 J23
 *    J31 of the branches of a Δ and the neutral current; each a chip that is shown or not;
 *  - a wire: the voltage of its node to the reference.
 * Nothing chosen: the selection (＋ keeps it); nothing selected: the sources.
 *
 * Two ways to draw: every phasor from the origin (V and I each to their own scale), or topographic: each voltage
 * between the potentials of its two nodes, the reference node at the origin (the voltages of a loop close up,
 * the star point of an unbalanced load leaves the neutral). The angles from the sources as they are, or from a
 * phasor chosen as reference. The arcs φ between the V and the I of one element.
 *
 * Kept with the circuit: circuit.phasor = { it: [{ id, q: [...] } | { n: [x, y], q: ['V'] }], m: 't' | undefined,
 * ref: [entity key, q] | undefined, nophi: 1 | undefined }.
 * Built by ui.js: ui.ph = DCS.phasorUI(app, ui, helpers). DCS.phasor.list(app) gives what is drawn (tests). */
(function (root) {
  'use strict';
  const DCS = root.DCS, C = DCS.comp, U = DCS.units, P = DCS.power;
  const DEG = 180 / Math.PI;
  // the colours of the two-terminal elements and of the nodes (one per element: V solid, I dashed)
  const PAL = ['#e8590c', '#1c7ed6', '#2f9e44', '#ae3ec9', '#d6336c', '#0c8599', '#e6a700', '#5c7cfa'];
  const THREE = new Set(['src3', 'load3', 'bank3', 'motor']);
  const cplx = (h) => ({ re: h.re, im: h.im });
  const sub = (a, b) => ({ re: a.re - b.re, im: a.im - b.im });
  const mag = (a) => Math.hypot(a.re, a.im);
  const ang = (a) => Math.atan2(a.im, a.re) * DEG;
  const wrap = (a) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a <= -180 + 1e-9 ? 180 : a; };

  const isNodeItem = (it) => Array.isArray(it.n);
  const keyOf = (it) => (isNodeItem(it) ? 'n:' + it.n[0] + ',' + it.n[1] : it.id);

  /* The quantities an element offers: [{ q, kind: 'V' | 'I', lab, sub, ph (phase index or 'N'), nodes | wave,
   * def (shown by default), thin }]. */
  function quantities(app, c) {
    const pw = app.pw, net = app.net;
    if (!pw || !net || c.type === 'ground' || c.type === 'analyzer' || c.type === 'clamp') return [];
    const cn = net.compNodes.get(c.id) || [], a = pw.el[c.id];
    const blk = net.blocks && net.blocks.get(c.id);
    const out = [];
    if (blk && blk.br.length === 3 && cn.length >= 3) {
      const sg = blk.src ? -1 : 1, star = blk.br[0].name.length === 2;
      const tc = (k, s) => () => pw.series((r) => (r.el[c.id] && r.el[c.id].tc ? r.el[c.id].tc[k] || 0 : 0) * s);
      const srcD = c.type === 'src3' && c.props.conn === 'D';
      if (star) for (let k = 0; k < 3; k++) out.push({ q: 'V' + (k + 1), kind: 'V', lab: 'V', sub: String(k + 1), ph: k, nodes: blk.br[k].n, def: !srcD });
      for (let k = 0; k < 3; k++) out.push({ q: 'U' + (k + 1) + ((k + 1) % 3 + 1), kind: 'V', lab: 'U', sub: String(k + 1) + ((k + 1) % 3 + 1), ph: k, nodes: [cn[k], cn[(k + 1) % 3]], def: !star || srcD, thin: star && !srcD });
      for (let k = 0; k < 3; k++) out.push({ q: 'I' + (k + 1), kind: 'I', lab: 'I', sub: String(k + 1), ph: k, wave: tc(k, sg), def: true });
      if (!star) blk.br.forEach((b, k) => out.push({ q: 'J' + b.name.slice(1), kind: 'I', lab: 'J', sub: b.name.slice(1), ph: k, wave: () => pw.series((r) => (r.el[b.cur] ? r.el[b.cur].i : 0) * sg), def: false, thin: true }));
      if (cn.length > 3) out.push({ q: 'IN', kind: 'I', lab: 'I', sub: 'N', ph: 'N', wave: tc(3, -sg), def: false });
      return out;
    }
    if (cn.length !== 2 || !a || !a.i) return [];
    const f = C.refs(c), mk = C.meterKind(c);
    const nm = c.name || '';
    if (mk !== 'A') out.push({ q: 'V', kind: 'V', lab: 'V', sub: nm, nodes: f.refV ? [cn[1], cn[0]] : [cn[0], cn[1]], def: true });
    if (mk !== 'V') out.push({ q: 'I', kind: 'I', lab: 'I', sub: nm, wave: () => { const ip = a.src ? a.i.map(x => -x) : a.i; return f.refI ? ip.map(x => -x) : ip; }, def: true });
    return out;
  }

  /* What is drawn: [{ key, item, c | node, name, pinned, qs: [quantity + { on, z: phasor { re, im } }] }],
   * from the list kept with the circuit, the selection, or the sources. */
  function list(app) {
    const pw = app.pw, net = app.net;
    if (!pw || !net) return { ents: [], from: 'none' };
    const st = app.circuit.phasor || {};
    const pinned = (st.it || []).filter(it => (isNodeItem(it) ? app.nodeAt(it.n) != null : app.circuit.comps.some(c => c.id === it.id)));
    const items = pinned.map(it => ({ it, pinned: true }));
    const have = new Set(pinned.map(keyOf));
    // (the selection: shown, not kept until ＋ or a chip is touched)
    const selItems = selectionItems(app).filter(it => !have.has(keyOf(it)));
    for (const it of selItems) items.push({ it, pinned: false });
    let from = pinned.length ? 'list' : selItems.length ? 'sel' : 'none';
    if (!items.length) {
      for (const c of app.circuit.comps) if (c.type === 'src3' || c.type === 'acv') items.push({ it: { id: c.id }, pinned: false });
      if (items.length) from = 'src';
    }
    // (the phasor of a node: cached for this steady state)
    const nodeCache = new Map();
    const nodePh = (n) => {
      if (!n) return { re: 0, im: 0 };
      if (!nodeCache.has(n)) nodeCache.set(n, cplx(P.harmonic(pw.series((r) => r.v[n] || 0), 1)));
      return nodeCache.get(n);
    };
    const ents = [];
    let pal = 0;
    for (const { it, pinned: pin } of items) {
      let qs, name, c = null, node = null;
      if (isNodeItem(it)) {
        node = app.nodeAt(it.n);
        const nn = net.nodes[node] ? net.nodes[node].name : String(node);
        name = nn;
        qs = node ? [{ q: 'V', kind: 'V', lab: 'V', sub: nn, nodes: [node, 0], def: true }] : [];
      } else {
        c = app.circuit.comps.find(q => q.id === it.id);
        name = c.name || app.tp('c_' + c.type);
        qs = quantities(app, c);
      }
      if (!qs.length) continue;
      const three = c && THREE.has(c.type) && qs.some(q => q.ph === 0);
      const col = three ? null : PAL[pal++ % PAL.length];
      const on = Array.isArray(it.q) ? new Set(it.q) : null;
      for (const q of qs) {
        q.on = on ? on.has(q.q) : q.def;
        q.col = col;
        if (q.nodes) { q.a = nodePh(q.nodes[0]); q.b = nodePh(q.nodes[1]); q.z = sub(q.a, q.b); }
        else q.z = cplx(P.harmonic(q.wave(), 1));
      }
      ents.push({ key: keyOf(it), item: it, c, node, name, pinned: pin, three, qs });
    }
    // (by default, one phasor of each: elements in series share their current, in parallel their voltage; the
    // same one again is not drawn on top of the first, unless it is asked for)
    const near = (a, b2) => mag(sub(a, b2)) <= 1e-3 * Math.max(mag(a), mag(b2), 1e-12);
    const shownSoFar = [];
    for (const e of ents) for (const q of e.qs) {
      if (!q.on) continue;
      if (!Array.isArray(e.item.q) && !e.three && shownSoFar.some(x => x.kind === q.kind && near(x.z, q.z))) { q.on = false; continue; }
      shownSoFar.push(q);
    }
    // (two quantities with the same name, from two elements: the name of the element is added)
    const seen = new Map();
    for (const e of ents) for (const q of e.qs) { const k = q.lab + q.sub; seen.set(k, (seen.get(k) || 0) + 1); }
    for (const e of ents) for (const q of e.qs) q.full = q.sub + (seen.get(q.lab + q.sub) > 1 && e.three ? ' ' + e.name : '');
    return { ents, from };
  }
  // the selection as items: components with phasors, and the node of each wire
  function selectionItems(app) {
    const out = [];
    for (const c of app.selectedComps()) if (quantities(app, c).length) out.push({ id: c.id });
    const seenN = new Set();
    for (const w of app.circuit.wires) {
      if (!app.sel.has(w.id)) continue;
      const n = app.nodeAt([w.x1, w.y1]);
      if (n == null || n === 0 || seenN.has(n)) continue;
      seenN.add(n);
      out.push({ n: [w.x1, w.y1] });
    }
    return out;
  }

  /* ---------- the tab ---------- */
  function phasorUI(app, ui, H) {
    const t = app.t;
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const fmt = (v, u) => U.format(v, u, { digits: app.settings.digits || 3 });
    const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#888';
    const colOf = (q) => (q.col ? q.col : q.ph === 'N' ? css('--muted') : css(['--c-L1', '--c-L2', '--c-L3'][q.ph]));
    const st = () => app.circuit.phasor || {};
    // (a change of what is shown: kept with the circuit; one of the list can be undone)
    function setState(fn, undo) {
      if (undo) app.checkpoint();
      const s = Object.assign({ it: [] }, JSON.parse(JSON.stringify(st())));
      fn(s);
      if (!s.it.length) delete s.it;
      if (!s.m) delete s.m;
      if (!s.ref) delete s.ref;
      if (!s.nophi) delete s.nophi;
      if (Object.keys(s).length) app.circuit.phasor = s; else delete app.circuit.phasor;
      app.commit();
    }
    const qOn = (e) => e.qs.filter(q => q.on).map(q => q.q);
    // keep an element shown (with what is on), or the whole selection
    const pin = (e, qs) => setState((s) => { s.it = s.it.filter(it => keyOf(it) !== e.key); s.it.push(Object.assign(isNodeItem(e.item) ? { n: e.item.n } : { id: e.item.id }, { q: qs || qOn(e) })); }, true);
    const unpin = (e) => setState((s) => { s.it = s.it.filter(it => keyOf(it) !== e.key); if (s.ref && s.ref[0] === e.key) delete s.ref; }, true);
    function toggle(e, q) {
      const on = new Set(qOn(e));
      if (on.has(q.q)) on.delete(q.q); else on.add(q.q);
      pin(e, e.qs.map(x => x.q).filter(x => on.has(x)));
    }
    const subTxt = (q) => (q.full != null ? q.full : q.sub);
    const labHTML = (q) => esc(q.lab) + '<sub>' + esc(subTxt(q)) + '</sub>';

    // the diagram
    function diagram(ents) {
      const s = st(), topo = s.m === 't';
      const W = 320, H = 300, pad = 30;
      const shown = [];
      for (const e of ents) for (const q of e.qs) if (q.on && mag(q.z) > 1e-12) shown.push({ e, q });
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tri-svg ph-svg' });
      if (!shown.length) return null;
      // the reference of the angles
      let rot = 0;
      if (s.ref) { const r = shown.find(x => x.e.key === s.ref[0] && x.q.q === s.ref[1]); if (r) rot = ang(r.q.z); }
      const turn = (z) => { const a = -rot / DEG; return { re: z.re * Math.cos(a) - z.im * Math.sin(a), im: z.re * Math.sin(a) + z.im * Math.cos(a) }; };
      // the scales: V and I each their own (the largest voltage fills the radius, the largest current 0.75 of it)
      const vs = shown.filter(x => x.q.kind === 'V'), is = shown.filter(x => x.q.kind === 'I');
      const vmax = Math.max(1e-30, ...vs.map(x => (topo ? Math.max(mag(x.q.a), mag(x.q.b), mag(x.q.z)) : mag(x.q.z))));
      const imax = Math.max(1e-30, ...is.map(x => mag(x.q.z)));
      // (the currents under the voltages)
      shown.sort((p1, p2) => (p1.q.kind === 'I' ? 0 : 1) - (p2.q.kind === 'I' ? 0 : 1));
      const segs = shown.map(({ e, q }) => {
        const k = q.kind === 'V' ? 1 / vmax : (vs.length ? 0.75 : 1) / imax;
        const from = topo && q.kind === 'V' ? turn(q.b) : { re: 0, im: 0 }, to = topo && q.kind === 'V' ? turn(q.a) : turn(q.z);
        return { e, q, x0: from.re * k, y0: from.im * k, x1: to.re * k, y1: to.im * k };
      });
      // fitted: from the origin, the origin in the middle; topographic, the figure in the middle
      let x0 = -1, x1 = 1, y0 = -1, y1 = 1;
      if (topo) {
        x0 = x1 = y0 = y1 = 0;
        for (const g of segs) { x0 = Math.min(x0, g.x0, g.x1); x1 = Math.max(x1, g.x0, g.x1); y0 = Math.min(y0, g.y0, g.y1); y1 = Math.max(y1, g.y0, g.y1); }
        const sp = Math.max(x1 - x0, y1 - y0, 1e-9) * 0.08;
        x0 -= sp; x1 += sp; y0 -= sp; y1 += sp;
      }
      const k = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad) / (y1 - y0));
      const ox = W / 2 - (x0 + x1) / 2 * k, oy = H / 2 + (y0 + y1) / 2 * k;
      const X = (x) => ox + x * k, Y = (y) => oy - y * k;
      // the grid: a circle of the radius (from the origin), the axes through the origin
      if (!topo) svg.appendChild(svgEl('circle', { cx: X(0), cy: Y(0), r: k, fill: 'none', stroke: 'currentColor', 'stroke-opacity': '0.15' }));
      svg.appendChild(svgEl('line', { x1: 4, y1: Y(0), x2: W - 4, y2: Y(0), stroke: 'currentColor', 'stroke-opacity': '0.18' }));
      svg.appendChild(svgEl('line', { x1: X(0), y1: 4, x2: X(0), y2: H - 4, stroke: 'currentColor', 'stroke-opacity': '0.18' }));
      const defs = svgEl('defs', {}); svg.appendChild(defs);
      const uid = 'pf' + Math.random().toString(36).slice(2, 8), marks = new Map();
      const marker = (col) => {
        if (marks.has(col)) return marks.get(col);
        const id = uid + marks.size;
        const m = svgEl('marker', { id, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '6.5', markerHeight: '6.5', orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' });
        m.setAttribute('markerWidth', '9'); m.setAttribute('markerHeight', '9');
        m.appendChild(svgEl('path', { d: 'M0 0L10 5L0 10z', fill: col })); defs.appendChild(m);
        marks.set(col, id);
        return id;
      };
      // the arcs φ, between the V and the I of one element (from the origin only)
      if (!topo && !s.nophi) {
        let j = 0;
        for (const e of ents) {
          for (const v of e.qs) {
            if (!v.on || v.kind !== 'V' || (v.lab === 'U' && !e.qs.some(q => q.lab === 'J'))) continue;
            const i = e.qs.find(q => q.on && q.kind === 'I' && (e.three ? (v.lab === 'U' ? q.lab === 'J' && q.sub === v.sub : q.lab === 'I' && q.sub === v.sub) : true));
            if (!i || mag(v.z) < 1e-12 || mag(i.z) < 1e-12) continue;
            const a1 = ang(turn(i.z)) / DEG, a2 = ang(turn(v.z)) / DEG;
            let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
            if (Math.abs(d) < 0.02) continue;
            const r = 18 + 7 * (j++ % 5), col = colOf(v);
            const p1 = [X(0) + r * Math.cos(a1), Y(0) - r * Math.sin(a1)], p2 = [X(0) + r * Math.cos(a1 + d), Y(0) - r * Math.sin(a1 + d)];
            svg.appendChild(svgEl('path', { d: `M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} A${r} ${r} 0 0 ${d > 0 ? 0 : 1} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`, fill: 'none', stroke: col, 'stroke-width': '1.1' }));
            if (j <= 3) {
              const am = a1 + d / 2, tx = svgEl('text', { x: (X(0) + (r + 8) * Math.cos(am)).toFixed(1), y: (Y(0) - (r + 8) * Math.sin(am)).toFixed(1), fill: col, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': '10' });
              tx.textContent = 'φ'; svg.appendChild(tx);
            }
          }
        }
      }
      // the vectors, then their names at their tips (pushed apart when two would meet)
      const placed = [];
      for (const g of segs) {
        const col = colOf(g.q), L = Math.hypot(g.x1 - g.x0, g.y1 - g.y0) * k;
        if (L < 1.5) continue;
        const ln = svgEl('line', { x1: X(g.x0).toFixed(1), y1: Y(g.y0).toFixed(1), x2: X(g.x1).toFixed(1), y2: Y(g.y1).toFixed(1), stroke: col, 'stroke-width': g.q.thin ? '1.6' : '2.3', 'marker-end': `url(#${marker(col)})` });
        if (g.q.kind === 'I') ln.setAttribute('stroke-dasharray', g.q.thin ? '3 3' : '6 3.5');
        svg.appendChild(ln);
        const ux = (X(g.x1) - X(g.x0)) / L, uy = (Y(g.y1) - Y(g.y0)) / L;
        let off = 11, px, py;
        for (let tries = 0; tries < 6; tries++) {
          px = X(g.x1) + ux * off; py = Y(g.y1) + uy * off;
          if (!placed.some(p => Math.abs(p[0] - px) < 22 && Math.abs(p[1] - py) < 11)) break;
          off += 10;
        }
        placed.push([px, py]);
        const tx = svgEl('text', { x: Math.max(8, Math.min(W - 8, px)).toFixed(1), y: Math.max(8, Math.min(H - 6, py)).toFixed(1), fill: col, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': '11.5' });
        tx.appendChild(document.createTextNode(g.q.lab));
        const sb = svgEl('tspan', { 'font-size': '8.5', dy: '3' }); sb.textContent = subTxt(g.q); tx.appendChild(sb);
        svg.appendChild(tx);
      }
      // topographic: the points of the reference and of the star points of the loads
      if (topo) {
        const dot = (x, y, txt) => {
          svg.appendChild(svgEl('circle', { cx: X(x), cy: Y(y), r: 2.6, fill: 'currentColor' }));
          if (txt) { const tx = svgEl('text', { x: X(x) - 6, y: Y(y) + 11, fill: 'currentColor', 'text-anchor': 'end', 'font-size': '10.5' }); tx.textContent = txt; svg.appendChild(tx); }
        };
        dot(0, 0, '0');
      }
      return svg;
    }
    // the values: one row per phasor shown
    function table(ents, rot) {
      const tb = el('table', 'res ph-tab');
      let h = `<thead><tr><th></th><th></th><th>${esc(t('ph_rms'))}</th><th>∠</th></tr></thead><tbody>`;
      for (const e of ents) for (const q of e.qs) {
        if (!q.on) continue;
        const col = colOf(q), m = mag(q.z);
        const sw = `<svg width="22" height="8" viewBox="0 0 22 8"><line x1="1" y1="4" x2="21" y2="4" stroke="${col}" stroke-width="${q.thin ? 1.6 : 2.4}"${q.kind === 'I' ? ` stroke-dasharray="${q.thin ? '3 3' : '5 3'}"` : ''}/></svg>`;
        h += `<tr><td>${sw}</td><th>${labHTML(q)}</th><td class="${q.kind === 'V' ? 'v' : 'i'}">${fmt(m, q.kind === 'V' ? 'V' : 'A')}</td><td>${m > 1e-12 ? C.fmtDeg(wrap(ang(q.z) - rot)) : '—'}</td></tr>`;
      }
      tb.innerHTML = h + '</tbody>';
      return tb;
    }
    let lastKey = null;
    const showKey = () => [app.pw ? app.pw.ver : 0, [...app.sel].sort().join(','), JSON.stringify(app.circuit.phasor || null), JSON.stringify(app.circuit.comps.map(c => [c.refV, c.refI, c.name])),
      DCS.i18n ? DCS.i18n.getLang() : '', app.settings.digits, U.isComma(), document.documentElement.className].join('|');
    const api = {};
    // the elements whose reference marks (+ − and the arrow) are drawn on the circuit while the tab is open
    let refIds = new Set();
    api.refIds = () => refIds;
    api.render = function (pane, force) {
      const key = showKey();
      if (!force && key === lastKey && pane.childNodes.length) return;
      lastKey = key;
      pane.innerHTML = '';
      const s = st();
      const intro = el('div', 'card');
      intro.appendChild(el('div', 'hint', t('ph_intro')));
      if (!app.pw) { pane.appendChild(intro); pane.appendChild(el('div', 'issue info', t('pw_none'))); refIds = new Set(); return; }
      const { ents, from } = list(app);
      const row = el('div', 'btnrow');
      const loose = ents.filter(e => !e.pinned && from !== 'src');
      if (loose.length) row.appendChild(H.button(t('ph_add'), () => setState((st2) => { for (const e of loose) st2.it.push(Object.assign(isNodeItem(e.item) ? { n: e.item.n } : { id: e.item.id }, { q: qOn(e) })); }, true), 'primary'));
      if ((s.it || []).length) row.appendChild(H.button(t('ph_clear'), () => setState((st2) => { st2.it = []; delete st2.ref; }, true)));
      const ids = new Set();
      for (const e of ents) if (e.c && !e.three && C.flippable(e.c)) ids.add(e.c.id);
      const changed = [...ids].join() !== [...refIds].join();
      refIds = ids;
      if (changed) app.requestRender();
      // (the explanation last: the diagram comes first, on a phone too)
      if (!ents.length) { pane.appendChild(el('div', 'issue info', t('ph_none'))); pane.appendChild(intro); return; }
      const card = el('div', 'card phcard');
      card.appendChild(el('div', 'hint', t(from === 'src' ? 'ph_auto_src' : from === 'sel' ? 'ph_auto_sel' : 'ph_list')));
      if (row.childNodes.length) card.appendChild(row);
      // how it is drawn
      const opts = el('div', 'ph-opts');
      const seg = el('div', 'seg');
      for (const [m, lab] of [['', 'ph_origin'], ['t', 'ph_topo']]) {
        const b = el('button', (s.m || '') === m ? 'on' : '', t(lab)); b.type = 'button'; b.dataset.phm = m || 'o';
        b.addEventListener('click', () => { if ((st().m || '') !== m) setState((st2) => { st2.m = m; }); });
        seg.appendChild(b);
      }
      opts.appendChild(seg);
      const phi = el('label', 'ph-chk');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !s.nophi; cb.disabled = s.m === 't';
      cb.addEventListener('change', () => setState((st2) => { st2.nophi = cb.checked ? 0 : 1; }));
      phi.appendChild(cb); phi.appendChild(document.createTextNode(' ' + t('ph_phi')));
      opts.appendChild(phi);
      card.appendChild(opts);
      // the reference of the angles
      const rf = el('label', 'ph-ref');
      rf.appendChild(document.createTextNode(t('ph_ref') + ' '));
      const sel = el('select');
      const o0 = el('option', null, esc(t('ph_ref_src'))); o0.value = ''; sel.appendChild(o0);
      let rot = 0;
      for (const e of ents) for (const q of e.qs) {
        if (!q.on || mag(q.z) < 1e-12) continue;
        const o = el('option', null, esc(q.lab + subTxt(q))); o.value = e.key + '|' + q.q;
        if (s.ref && s.ref[0] === e.key && s.ref[1] === q.q) { o.selected = true; rot = ang(q.z); }
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => setState((st2) => { if (sel.value) { const j = sel.value.lastIndexOf('|'); st2.ref = [sel.value.slice(0, j), sel.value.slice(j + 1)]; } else delete st2.ref; }));
      rf.appendChild(sel);
      card.appendChild(rf);
      const svg = diagram(ents);
      if (svg) { const box = el('div', 'ph-box'); box.appendChild(svg); card.appendChild(box); }
      if (s.m === 't') card.appendChild(el('div', 'hint', t('ph_topo_hint')));
      card.appendChild(table(ents, rot));
      pane.appendChild(card);
      // what each element shows: its chips
      const lc = el('div', 'card');
      for (const e of ents) {
        const box = el('div', 'ph-ent');
        const head = el('div', 'ph-head');
        const nm = el('button', 'ph-name', esc(e.c ? e.name : t('ph_node', { n: e.name }))); nm.type = 'button';
        if (e.c) nm.addEventListener('click', () => { app.select([e.c.id]); app.requestRender(); });
        head.appendChild(nm);
        const act = el('button', 'btn ph-pin', e.pinned ? '✕' : '📌'); act.type = 'button';
        act.title = H.plainText(t(e.pinned ? 'ph_remove' : 'ph_keep'));
        act.dataset.phpin = e.key;
        act.addEventListener('click', () => (e.pinned ? unpin(e) : pin(e)));
        head.appendChild(act);
        box.appendChild(head);
        const chips = el('div', 'ph-chips');
        for (const q of e.qs) {
          const b = el('button', 'ph-chip' + (q.on ? ' on' : ''), labHTML(q)); b.type = 'button';
          b.dataset.phq = e.key + '|' + q.q;
          b.style.setProperty('--ph-c', colOf(q));
          if (q.kind === 'I') b.classList.add('cur');
          b.addEventListener('click', () => toggle(e, q));
          chips.appendChild(b);
        }
        box.appendChild(chips);
        lc.appendChild(box);
      }
      pane.appendChild(lc);
      if (ids.size) intro.appendChild(el('div', 'hint', t('ph_marks')));
      pane.appendChild(intro);
    };
    api.reset = () => { if (refIds.size) { refIds = new Set(); app.requestRender(); } };
    return api;
  }

  DCS.phasor = { list, quantities };
  DCS.phasorUI = phasorUI;
})(window);
