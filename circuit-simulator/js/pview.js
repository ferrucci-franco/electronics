/* Electrotechnics sheet: the two views of the plot window that are not against time. js/sweep.js puts them in the
 * window of the plots, beside the curves or in their place (the student chooses: Time, Phasors, Triangles).
 *
 *  - The phasor diagram (Fresnel). There is one list of quantities, that of the plot: each voltage and each current
 *    plotted against time is drawn here as the phasor of its fundamental, in the colour of its curve (RMS values,
 *    referred to a sine, as everywhere in power.js). Voltages solid, currents dashed, each to their own scale.
 *    Two ways to draw: every phasor from the origin, or the voltages chained (each one between the potentials of
 *    its two nodes: the voltages of a loop close up, the star point of an unbalanced load leaves the neutral).
 *    The arc φ between the voltage and the current of one element. The angles from the sources as they are, or
 *    from a phasor taken as reference. « Turn »: the phasors turn at ω, and their height is the value of the curve.
 *  - The triangles of the powers and of the impedances, drawn to scale: js/pui.js says of what (triBoxes).
 *
 * Both are drawn on a canvas with the few words that js/export.js can write down as SVG (no rotation, no partial
 * arc): the pictures of the export and the report get them as they are on the screen.
 *
 *   DCS.pview.model(app, entries, st)   the phasors: entries [{ cv (a curve of sweep.js), color, thin, id }],
 *                                        st { topo, ref (index of an entry, or null) } → { items, rot }
 *   DCS.pview.drawPhasors(cv, M, o)     o { phi, spin (rad, or null), tr (texts) }
 *   DCS.pview.drawTriangles(cv, boxes)  boxes [{ title, sum, vecs: [{ x, y, col, lab }], res: { col, lab }, angle, legs, note }]
 *   DCS.pview.message(cv, text, strong) */
(function (root) {
  'use strict';
  const DCS = root.DCS, U = DCS.units, C = DCS.comp, P = DCS.power;
  const DEG = 180 / Math.PI;
  const FONT = 'ui-sans-serif, system-ui, sans-serif';
  const mag = (a) => Math.hypot(a.re, a.im);
  const ang = (a) => Math.atan2(a.im, a.re) * DEG;
  const wrap = (a) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a <= -180 + 1e-9 ? 180 : a; };
  const sub2 = (a, b) => ({ re: a.re - b.re, im: a.im - b.im });
  // a round value at or above x: 1, 2, 2.5, 5 × 10ⁿ
  function nice(x) {
    if (!(x > 0) || !isFinite(x)) return 1;
    const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e;
    return (m <= 1.0001 ? 1 : m <= 2.0001 ? 2 : m <= 2.5001 ? 2.5 : m <= 5.0001 ? 5 : 10) * e;
  }

  function begin(cv) {
    const dpr = cv.paper || Math.min(3, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return null;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const col = DCS.render.colors();
    ctx.globalAlpha = 1; ctx.setLineDash([]);
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, H);
    return { ctx, W, H, col };
  }
  // a few words in the middle (nothing to draw yet), on as many lines as they need
  function message(cv, text, strong) {
    const g = begin(cv);
    if (!g) return;
    const { ctx, W, H, col } = g;
    ctx.fillStyle = strong ? col.fg : col.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // (« \n »: a new paragraph, with a little room before it; smaller letters when the box is too low for all of it)
    let lines, px, lh, tot;
    for (px = 13; px >= 10.5; px -= 0.5) {
      ctx.font = px + 'px ' + FONT; lh = Math.round(px * 1.3);
      lines = [];
      String(text).split('\n').forEach((par, j) => {
        if (j) lines.push(null);
        lines.push('');
        for (const w of par.split(' ')) { const k = lines.length - 1, tr = lines[k] ? lines[k] + ' ' + w : w; if (ctx.measureText(tr).width > W - 28 && lines[k]) lines.push(w); else lines[k] = tr; }
      });
      tot = lines.reduce((x, ln) => x + (ln === null ? 7 : lh), 0);
      if (tot <= H - 8) break;
    }
    let y = Math.max(4, (H - tot) / 2) + lh / 2;
    for (const ln of lines) { if (ln !== null) ctx.fillText(ln, W / 2, y); y += ln === null ? 7 : lh; }
  }
  const line = (ctx, x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  // an arrow from (x0, y0) to (x1, y1): its line (dashed or not) and its head
  function arrow(ctx, x0, y0, x1, y1, color, width, dash) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1.5) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hl = Math.min(L, 5.5 + 2 * width), hw = hl * 0.42;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'butt';
    ctx.setLineDash(dash || []);
    line(ctx, x0, y0, x1 - ux * hl * 0.8, y1 - uy * hl * 0.8);
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hl - uy * hw, y1 - uy * hl + ux * hw); ctx.lineTo(x1 - ux * hl + uy * hw, y1 - uy * hl - ux * hw); ctx.closePath(); ctx.fill();
  }
  // an arc of circle from the angle a0 to a0 + d (radians, counter-clockwise positive, y up), as a broken line
  function arcLine(ctx, cx, cy, r, a0, d) {
    const n = Math.max(4, Math.ceil(Math.abs(d) / 0.12));
    ctx.beginPath();
    for (let k = 0; k <= n; k++) { const a = a0 + d * k / n; ctx.lineTo(cx + r * Math.cos(a), cy - r * Math.sin(a)); }
    ctx.stroke();
  }
  const text = (ctx, s, x, y, color, px, align, weight) => { ctx.fillStyle = color; ctx.font = (weight || 500) + ' ' + px + 'px ' + FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); };

  /* ---------- the phasors of the curves of the plot ---------- */
  // the two nodes a voltage is read between (+ first), for the chained drawing; null: drawn from the origin
  function nodesOf(app, cv) {
    const net = app.net;
    if (cv.node != null) return [cv.node, 0];
    if (cv.nodes) return cv.nodes;
    if (!cv.c || cv.q !== 'v') return null;
    const cn = net.compNodes.get(cv.c.id) || [];
    if (cn.length !== 2) return null;
    return C.refs(cv.c).refV ? [cn[1], cn[0]] : [cn[0], cn[1]];
  }
  // the element and the place in it that a voltage and a current share (the arc φ is drawn between the two)
  function pairKey(cv) {
    if (!cv.c) return null;
    const q = cv.q;
    if (q === 'v' || q === 'i') return cv.c.id + '|';
    const m = /^([VIUJ])([123][123]?)$/.exec(q);
    return m ? cv.c.id + '|' + (m[1] === 'V' || m[1] === 'I' ? 'a' : 'b') + m[2] : null;
  }
  let memo = { pw: null, key: '', M: null };
  function model(app, entries, st) {
    const pw = app.pw, net = app.net;
    if (!pw || !net || !DCS.sweep) return null;
    st = st || {};
    const key = entries.map((e) => (e.cv ? e.id + ':' + e.cv.u + ':' + e.color + ':' + (e.cv.c ? [e.cv.c.refV, e.cv.c.refI] : '') : '-')).join('|') + '#' + (st.ref == null ? '' : st.ref);
    if (memo.pw === pw && memo.net === net && memo.key === key) return memo.M;
    const nodePh = new Map();
    const nph = (n) => { if (!n) return { re: 0, im: 0 }; if (!nodePh.has(n)) { const h = P.harmonic(pw.series((r) => r.v[n] || 0), 1); nodePh.set(n, { re: h.re, im: h.im }); } return nodePh.get(n); };
    const items = [], names = new Map();
    entries.forEach((e, idx) => {
      const cv = e.cv;
      if (!cv || (cv.u !== 'V' && cv.u !== 'A')) return;
      let h;
      try { h = P.harmonic(pw.series((r) => { const v = DCS.sweep.cval(cv, r); return isFinite(v) ? v : 0; }), 1); } catch (err) { return; }
      const it = { idx, name: cv.name, kind: cv.u === 'V' ? 'V' : 'I', color: e.color, thin: !!e.thin, z: { re: h.re, im: h.im }, pair: pairKey(cv) };
      const nd = it.kind === 'V' ? nodesOf(app, cv) : null;
      if (nd) { it.a = nph(nd[0]); it.b = nph(nd[1]); }
      it.short = cv.name.replace(/ \([^)]*\)$/, '');
      names.set(it.short, (names.get(it.short) || 0) + 1);
      items.push(it);
    });
    // (the name on the diagram: without its element, unless two elements have a quantity of that name)
    for (const it of items) it.label = names.get(it.short) > 1 ? it.name : it.short;
    let rot = 0;
    const ref = st.ref == null ? null : items.find((it) => it.idx === st.ref);
    if (ref && mag(ref.z) > 1e-12) rot = ang(ref.z);
    for (const it of items) { it.rms = mag(it.z); it.deg = it.rms > 1e-12 ? wrap(ang(it.z) - rot) : null; }
    const M = { items, rot, ref: ref ? ref.idx : null };
    memo = { pw, net, key, M };
    return M;
  }

  function drawPhasors(cv, M, o) {
    const g = begin(cv);
    if (!g) return null;
    const { ctx, W, H, col } = g;
    o = o || {};
    const fmt = (v, u) => U.format(v, u, { digits: 3, trim: true });
    const shown = M.items.filter((it) => it.rms > 1e-12);
    const topo = !!o.topo, spin = o.spin == null ? 0 : o.spin;
    const a0 = -M.rot / DEG + spin;
    const turn = (z) => ({ re: z.re * Math.cos(a0) - z.im * Math.sin(a0), im: z.re * Math.sin(a0) + z.im * Math.cos(a0) });
    const vs = shown.filter((it) => it.kind === 'V'), is = shown.filter((it) => it.kind === 'I');
    // the scales: the circle is a round value, for the voltages and for the currents (a little shorter, under them)
    const vmax = Math.max(0, ...vs.map((it) => (topo && it.a ? Math.max(mag(it.a), mag(it.b), it.rms) : it.rms)));
    const imax = Math.max(0, ...is.map((it) => it.rms));
    const Rv = nice(vmax), Ri = nice(imax / (vs.length ? 0.8 : 1));
    const segs = shown.map((it) => {
      const k = it.kind === 'V' ? 1 / Rv : 1 / Ri, ch = topo && it.kind === 'V' && it.a;
      const from = ch ? turn(it.b) : { re: 0, im: 0 }, to = ch ? turn(it.a) : turn(it.z);
      return { it, x0: from.re * k, y0: from.im * k, x1: to.re * k, y1: to.im * k };
    });
    // (the currents under the voltages)
    segs.sort((p, q) => (p.it.kind === 'I' ? 0 : 1) - (q.it.kind === 'I' ? 0 : 1));
    const PADX = 34, PADT = 22, PADB = 30;
    let x0 = -1, x1 = 1, y0 = -1, y1 = 1;
    if (topo) {
      x0 = x1 = y0 = y1 = 0;
      for (const s of segs) { x0 = Math.min(x0, s.x0, s.x1); x1 = Math.max(x1, s.x0, s.x1); y0 = Math.min(y0, s.y0, s.y1); y1 = Math.max(y1, s.y0, s.y1); }
      const sp = Math.max(x1 - x0, y1 - y0, 1e-9) * 0.06;
      x0 -= sp; x1 += sp; y0 -= sp; y1 += sp;
    }
    const k = Math.max(1, Math.min((W - 2 * PADX) / (x1 - x0), (H - PADT - PADB) / (y1 - y0)));
    const ox = W / 2 - (x0 + x1) / 2 * k, oy = (PADT + H - PADB) / 2 + (y0 + y1) / 2 * k;
    const X = (x) => ox + x * k, Y = (y) => oy - y * k;
    // the grid: the circle of the scale and a smaller one, a mark every 30°, the two axes
    ctx.lineWidth = 1; ctx.strokeStyle = col.grid || col.muted;
    ctx.globalAlpha = col.grid ? 1 : 0.3;
    if (!topo) {
      for (const r of [1, 0.5]) { ctx.beginPath(); ctx.arc(X(0), Y(0), r * k, 0, 2 * Math.PI); ctx.stroke(); }
      for (let d = 0; d < 360; d += 30) { const a = d / DEG; line(ctx, X(0) + (k - 4) * Math.cos(a), Y(0) - (k - 4) * Math.sin(a), X(0) + (k + 4) * Math.cos(a), Y(0) - (k + 4) * Math.sin(a)); }
      line(ctx, X(0) - k - 8, Y(0), X(0) + k + 8, Y(0)); line(ctx, X(0), Y(0) - k - 8, X(0), Y(0) + k + 8);
    } else { line(ctx, 6, Y(0), W - 6, Y(0)); line(ctx, X(0), PADT - 12, X(0), H - PADB + 10); }
    ctx.globalAlpha = 1;
    // the arcs φ, between the voltage and the current of one element (from the origin only)
    const arcs = [];
    if (!topo && o.phi !== false) {
      let j = 0;
      for (const v of vs) {
        if (!v.pair) continue;
        const i = is.find((q) => q.pair === v.pair);
        if (!i) continue;
        const ai = ang(turn(i.z)) / DEG, av = ang(turn(v.z)) / DEG;
        let d = av - ai; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        if (Math.abs(d) < 0.02) continue;
        const r = Math.min(k * 0.45, 20 + 9 * (j % 4));
        ctx.strokeStyle = v.color; ctx.lineWidth = 1.2;
        arcLine(ctx, X(0), Y(0), r, ai, d);
        if (j < 3) { const am = ai + d / 2; text(ctx, 'φ', X(0) + (r + 8) * Math.cos(am), Y(0) - (r + 8) * Math.sin(am), v.color, 11, 'center', 600); }
        arcs.push({ v, i, phi: d * DEG });
        j++;
      }
    }
    // « Turn »: the height of each phasor is the value of its curve at that instant (a dot on the vertical axis)
    if (o.spin != null && !topo) {
      for (const s of segs) {
        ctx.strokeStyle = s.it.color; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
        line(ctx, X(s.x1), Y(s.y1), X(0), Y(s.y1));
        ctx.setLineDash([]); ctx.globalAlpha = 1;
        ctx.fillStyle = s.it.color; ctx.beginPath(); ctx.arc(X(0), Y(s.y1), 3.2, 0, 2 * Math.PI); ctx.fill();
      }
    }
    // the vectors, then their names at their tips (pushed along when two would meet)
    const placed = [], hits = [];
    // (the middle of the chained voltages: their names are written on the outside)
    let cx = X(0), cy = Y(0);
    { const ch = segs.filter((s) => topo && s.it.kind === 'V' && s.it.a); if (ch.length) { cx = 0; cy = 0; for (const s of ch) { cx += (X(s.x0) + X(s.x1)) / 2 / ch.length; cy += (Y(s.y0) + Y(s.y1)) / 2 / ch.length; } } }
    for (const s of segs) {
      const it = s.it, wd = it.thin ? 1.5 : 2.4;
      arrow(ctx, X(s.x0), Y(s.y0), X(s.x1), Y(s.y1), it.color, wd, it.kind === 'I' ? (it.thin ? [3, 3] : [6, 3.5]) : null);
      hits.push({ idx: it.idx, x: X(s.x1), y: Y(s.y1), x0: X(s.x0), y0: Y(s.y0) });
    }
    for (const s of segs) {
      const it = s.it, L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) * k;
      if (L < 1.5) continue;
      const ux = (s.x1 - s.x0) * k / L, uy = -(s.y1 - s.y0) * k / L;
      const wdt = DCS.iv.subText(ctx, it.label, 0, 0, 'left', 12, 600, false);
      const free = () => !placed.some((p) => Math.abs(p[0] - px) < (p[2] + wdt) / 2 + 3 && Math.abs(p[1] - py) < 13);
      let off = 9 + wdt * Math.abs(ux) / 2 + 3, px, py;
      if (topo && it.kind === 'V' && it.a) {
        // (chained: the name beside the middle of the vector, on the side away from the middle of the figure)
        const mx = (X(s.x0) + X(s.x1)) / 2, my = (Y(s.y0) + Y(s.y1)) / 2;
        let nx = -uy, ny = ux;
        if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
        for (let d = 0; d < 5; d++) { px = mx + nx * (9 + wdt * Math.abs(nx) / 2 + d * 9); py = my + ny * (11 + d * 9) - 4; if (free()) break; }
      } else for (let tries = 0; tries < 7; tries++) {
        px = X(s.x1) + ux * off; py = Y(s.y1) + uy * (off - wdt * Math.abs(ux) / 2 + 4);
        if (free()) break;
        off += 9;
      }
      px = Math.max(wdt / 2 + 3, Math.min(W - wdt / 2 - 3, px)); py = Math.max(9, Math.min(H - 8, py));
      placed.push([px, py, wdt]);
      ctx.fillStyle = it.color;
      DCS.iv.subText(ctx, it.label, px, py + 4, 'center', 12, 600);
    }
    // (the angles of the axes, where no name is written)
    if (!topo && k > 70 && !spin) {
      for (const [d, ax, ay, al] of [[0, 1, 0, 'left'], [90, 0, -1, 'center'], [180, -1, 0, 'right'], [-90, 0, 1, 'center']]) {
        const lx = X(0) + ax * (k + 10), ly = Y(0) + ay * (k + 11) + (d === 0 || d === 180 ? -8 : 0), cxl = lx + (al === 'left' ? -12 : al === 'right' ? 12 : 0);
        if (placed.some((p) => Math.abs(p[0] - cxl) < p[2] / 2 + 18 && Math.abs(p[1] - ly) < 14) || ly > H - 22) continue;
        text(ctx, C.fmtDeg(d), lx, ly, col.muted, 10, al === 'left' ? 'right' : al === 'right' ? 'left' : 'center');
      }
    }
    if (topo) { ctx.fillStyle = col.fg; ctx.beginPath(); ctx.arc(X(0), Y(0), 2.6, 0, 2 * Math.PI); ctx.fill(); text(ctx, '0', X(0) - 7, Y(0) + 10, col.muted, 10.5, 'right'); }
    // the scale: what the circle stands for; chained, a bar of a round length
    ctx.textBaseline = 'middle';
    if (!topo) {
      const parts = [];
      if (vs.length) parts.push(fmt(Rv, 'V'));
      if (is.length) parts.push(fmt(Ri, 'A'));
      if (parts.length) {
        const s = (o.tr && o.tr.circle ? o.tr.circle + ' ' : '') + parts.join(' · ');
        ctx.strokeStyle = col.muted; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(12, H - 12, 5, 0, 2 * Math.PI); ctx.stroke();
        text(ctx, s, 22, H - 12, col.muted, 11, 'left');
      }
    } else {
      let x = 10;
      const bar = (val, unit, dash) => {
        if (!(val > 0)) return;
        const b = nice(0.25 * (x1 - x0) * val * 0.999) , L = b / val * k;
        ctx.strokeStyle = col.muted; ctx.lineWidth = 2; ctx.setLineDash(dash || []);
        line(ctx, x, H - 12, x + L, H - 12); ctx.setLineDash([]);
        text(ctx, fmt(b, unit), x + L + 5, H - 12, col.muted, 11, 'left');
        x += L + 12 + ctx.measureText(fmt(b, unit)).width + 8;
      };
      if (vs.length) bar(Rv, 'V');
      if (is.length) bar(Ri, 'A', [6, 3.5]);
    }
    return { hits, arcs, Rv, Ri, k, ox, oy };
  }

  /* ---------- the triangles: chains of vectors drawn to scale ---------- */
  /* One box: its title, a line of values under it, then the chain: each vector after the one before, from the
   * origin, and the resultant from the origin to the end (legs: the two sides of the triangle of the totals,
   * dashed, under a chain of several elements). y up. */
  function chain(ctx, col, b, bx, by, bw, bh) {
    const vecs = b.vecs || [], pts = [[0, 0]];
    for (const v of vecs) { const p = pts[pts.length - 1]; pts.push([p[0] + v.x, p[1] + v.y]); }
    const e = pts[pts.length - 1];
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const span = Math.max(x1 - x0, y1 - y0, 1e-30);
    const px = Math.min(74, bw * 0.24), py = 20;
    const k = Math.min((bw - 2 * px) / Math.max(x1 - x0, span * 0.3), (bh - 2 * py) / Math.max(y1 - y0, span * 0.3));
    const X = (x) => bx + px + (x - x0) * k + ((bw - 2 * px) - (x1 - x0) * k) / 2, Y = (y) => by + bh - py - (y - y0) * k - ((bh - 2 * py) - (y1 - y0) * k) / 2;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += X(x) / pts.length; cy += Y(y) / pts.length; }
    const labels = [], segs = [];
    // every stroke of the figure, in pixels: a name is put where none of them runs through it
    const seg = (a, c) => { const g = [X(a[0]), Y(a[1]), X(c[0]), Y(c[1])]; segs.push(g); return g; };
    // the name of a segment: beside it, on its outer side (away from the middle of the figure) when that is free
    const segLab = (g, s, color, weight) => {
      if (!s) return;
      const dx = g[2] - g[0], dy = g[3] - g[1], L = Math.hypot(dx, dy) || 1;
      let nx = -dy / L, ny = dx / L;
      if (nx * ((g[0] + g[2]) / 2 - cx) + ny * ((g[1] + g[3]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      labels.push({ s, color, g, nx, ny, weight: weight || 600 });
    };
    // (the triangle of the totals under a chain: its two sides, dashed)
    if (b.legs && Math.hypot(e[0], e[1]) * k >= 1) {
      ctx.strokeStyle = col.muted; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      const g1 = seg([0, 0], [e[0], 0]), g2 = seg([e[0], 0], e);
      line(ctx, g1[0], g1[1], g1[2], g1[3]); line(ctx, g2[0], g2[1], g2[2], g2[3]);
      ctx.setLineDash([]);
    }
    vecs.forEach((v, j) => {
      const a = pts[j], c = pts[j + 1];
      if (Math.hypot(c[0] - a[0], c[1] - a[1]) * k < 1) return;
      const g = seg(a, c);
      arrow(ctx, g[0], g[1], g[2], g[3], v.col, 2.3);
      segLab(g, v.lab, v.col);
    });
    if (Math.hypot(e[0], e[1]) * k >= 1) {
      const g = seg([0, 0], e);
      arrow(ctx, g[0], g[1], g[2], g[3], b.res.col, 2.6);
      segLab(g, b.res.lab, b.res.col, 700);
      // the angle at the origin
      if (b.angle && Math.abs(e[1]) > 1e-9 * span && e[0] > 0) {
        const a1 = Math.atan2(e[1], e[0]), r = Math.min(26, Math.hypot(e[0], e[1]) * k * 0.4);
        ctx.strokeStyle = col.fg; ctx.lineWidth = 1;
        arcLine(ctx, X(0), Y(0), r, 0, a1);
        labels.push({ s: b.angle, color: col.fg, x: X(0) + r + 5, y: Y(0) - (a1 > 0 ? 1 : -1) * Math.min(9, r * 0.45), weight: 500 });
      }
    }
    // does a stroke run through a box (Liang–Barsky)?
    const crosses = (g, x0, y0, x1, y1) => {
      let t0 = 0, t1 = 1;
      const dx = g[2] - g[0], dy = g[3] - g[1];
      for (const [pp, q] of [[-dx, g[0] - x0], [dx, x1 - g[0]], [-dy, g[1] - y0], [dy, y1 - g[1]]]) {
        if (Math.abs(pp) < 1e-9) { if (q < 0) return false; continue; }
        const t = q / pp;
        if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
      }
      return t0 <= t1;
    };
    // (the angle first, held by its arc; then the resultant; the names of the steps of the chain go where room is left)
    const rank = (l) => (l.g ? (l.weight === 700 ? 1 : 2) : 0);
    labels.sort((p, q) => rank(p) - rank(q));
    const placed = [], HH = 7;
    for (const l of labels) {
      ctx.font = l.weight + ' 11.5px ' + FONT;
      const w = ctx.measureText(l.s).width;
      // what a place costs: a name over another name is worse than a stroke through a name
      const cost = (x, y) => {
        let n = 0;
        for (const p of placed) if (Math.abs(p[0] - x) < (p[2] + w) / 2 + 3 && Math.abs(p[1] - y) < 2 * HH - 1) n += 10;
        for (const g of segs) if (crosses(g, x - w / 2 - 1, y - HH + 1, x + w / 2 + 1, y + HH - 1)) n += 1;
        return n;
      };
      const inBox = (x, y) => [Math.max(bx + w / 2 + 3, Math.min(bx + bw - w / 2 - 3, x)), Math.max(by + 8, Math.min(by + bh - 7, y))];
      let best = null;
      const tryAt = (x, y) => { const [u, v] = inBox(x, y), c = cost(u, v); if (!best || c < best[2]) best = [u, v, c]; return c === 0; };
      if (!l.g) {
        // (the angle: further along its side when a name is already there)
        for (let d = 0; d < 4 && !tryAt(l.x + w / 2 + d * 22, l.y); d++);
      } else {
        // (the middle of the name stands off its segment by what the name takes across it)
        const off = 5 + Math.abs(l.nx) * w / 2 + Math.abs(l.ny) * HH, g = l.g;
        const at = (t, side, more) => tryAt(g[0] + (g[2] - g[0]) * t + l.nx * side * (off + more), g[1] + (g[3] - g[1]) * t + l.ny * side * (off + more));
        search: {
          for (const side of [1, -1]) for (const t of [0.5, 0.36, 0.64]) if (at(t, side, 0)) break search;
          for (const side of [1, -1]) for (const t of [0.24, 0.76]) if (at(t, side, 0)) break search;
          for (const t of [0.5, 0.36, 0.64]) if (at(t, 1, 11)) break search;
        }
      }
      placed.push([best[0], best[1], w]);
      text(ctx, l.s, best[0], best[1], l.color, 11.5, 'center', l.weight);
    }
  }
  // a text cut in lines at its « · » so that each fits the width
  function fitLines(ctx, s, w) {
    const parts = String(s).split(' · '), lines = [''];
    for (const p of parts) { const k = lines.length - 1, tr = lines[k] ? lines[k] + ' · ' + p : p; if (ctx.measureText(tr).width > w && lines[k]) lines.push(p); else lines[k] = tr; }
    return lines;
  }
  // a text cut in lines at its spaces so that each fits the width
  function wrapLines(ctx, s, w) {
    const lines = [''];
    for (const p of String(s).split(' ')) { const k = lines.length - 1, tr = lines[k] ? lines[k] + ' ' + p : p; if (ctx.measureText(tr).width > w && lines[k]) lines.push(p); else lines[k] = tr; }
    return lines;
  }
  function drawTriangles(cv, all) {
    const g = begin(cv);
    if (!g) return null;
    const { ctx, W, H: H0, col } = g;
    // (a box with nothing to draw, only a few words: under the others, not a column of its own)
    const boxes = all.filter((b) => b.vecs && b.res), notes = all.filter((b) => !(b.vecs && b.res) && b.note);
    let H = H0;
    ctx.font = '500 11.5px ' + FONT;
    const foot = notes.map((b) => wrapLines(ctx, b.title + ': ' + b.note, W - 20));
    if (boxes.length) H -= foot.reduce((q, f) => q + f.length * 15 + 5, 0);
    { let y = boxes.length ? H + 8 : Math.max(16, H0 / 2 - foot.reduce((q, f) => q + f.length * 15 + 5, 0) / 2);
      for (const f of foot) { for (const ln of f) { text(ctx, ln, 10, y, col.muted, 11.5, 'left', 500); y += 15; } y += 5; } }
    const n = boxes.length;
    if (!n) return { row: false };
    // side by side or one over the other: the way that leaves the larger drawings (under the words of each)
    ctx.font = '500 11.5px ' + FONT;
    const words = (b, w) => 31 + 15 * (fitLines(ctx, b.sum || '', w - 20).length + (b.note ? wrapLines(ctx, b.note, w - 20).length : 0));
    const room = (w, h) => Math.min(...boxes.map((b) => Math.min(w * 0.62, h - words(b, w))));
    // (a low and wide box: its words on the left, its drawing on the right)
    const beside = (w, h) => Math.min(...boxes.map((b) => (words(b, w * 0.5) > h ? 0 : Math.min(w * 0.5 * 0.62, h - 12))));
    const row = n > 1 && W / n >= 150 && room(W / n, H) > room(W, H / n);
    const bw = row ? W / n : W, bh = row ? H : H / n;
    const side = bw >= 220 && beside(bw, bh) > room(bw, bh) + 8;
    boxes.forEach((b, j) => {
      const bx = row ? j * bw : 0, by = row ? 0 : j * bh;
      if (j) { ctx.strokeStyle = col.muted; ctx.globalAlpha = 0.3; ctx.lineWidth = 1; if (row) line(ctx, bx, 8, bx, H - 8); else line(ctx, 8, by, W - 8, by); ctx.globalAlpha = 1; }
      text(ctx, b.title, bx + 10, by + 14, col.fg, bw < 200 ? 11.5 : 12.5, 'left', 700);
      let y = by + 31;
      ctx.font = '500 11.5px ' + FONT;
      const tw = side ? bw * 0.5 : bw;
      for (const ln of fitLines(ctx, b.sum || '', tw - 20)) { if (ln) { text(ctx, ln, bx + 10, y, col.fg, 11.5, 'left', 500); y += 15; } }
      if (b.note) { ctx.font = '500 11.5px ' + FONT; for (const ln of wrapLines(ctx, b.note, tw - 20)) { text(ctx, ln, bx + 10, y, col.muted, 11.5, 'left', 500); y += 15; } }
      if (side) chain(ctx, col, b, bx + tw, by + 2, bw - tw, bh - 4);
      else if (by + bh - y > 50) chain(ctx, col, b, bx, y - 4, bw, by + bh - y + 4);
    });
    return { row };
  }

  DCS.pview = { model, drawPhasors, drawTriangles, message, nice };
})(window);
