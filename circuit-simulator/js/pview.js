/* Electrotechnics sheet: the two views of the plot window that are not against time. js/sweep.js puts them in the
 * window of the plots, beside the curves or in their place (the student chooses: Time, Phasors, Triangles).
 *
 *  - The phasor diagram (Fresnel). There is one list of quantities, that of the plot: each voltage and each current
 *    plotted against time is drawn here as the phasor of its fundamental, in the colour of its curve (RMS values,
 *    referred to the wave of the sources, as everywhere in power.js). All in solid lines: a voltage has a full head,
 *    a current a hollow one; each to their own scale.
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
 *   DCS.pview.drawTriangles(cv, boxes)  boxes [{ title, sum, note, strong, tri: { x, y, xl, yl, hl, xc, yc, hc, angle, cx, cy } }]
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

  // (the circle of the diagram: finer steps, so that the longest phasor always reaches well out)
  function niceC(x) {
    if (!(x > 0) || !isFinite(x)) return 1;
    const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e;
    for (const q of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) if (m <= q * 1.0001) return q * e;
    return 10 * e;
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
  // an arrow from (x0, y0) to (x1, y1): its line, always solid (Franco, 30/12/2026: « no usar líneas de trazo,
  // nunca »), and its head; open: a hollow head (a current, beside the full head of a voltage), bg its inside
  function arrow(ctx, x0, y0, x1, y1, color, width, open, bg) {
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1.5) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hl = Math.min(L, (open ? 7.5 : 5.5) + 2 * width), hw = hl * (open ? 0.48 : 0.42);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'butt';
    ctx.setLineDash([]);
    line(ctx, x0, y0, x1 - ux * hl * (open ? 1 : 0.8), y1 - uy * hl * (open ? 1 : 0.8));
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hl - uy * hw, y1 - uy * hl + ux * hw); ctx.lineTo(x1 - ux * hl + uy * hw, y1 - uy * hl - ux * hw); ctx.closePath();
    if (open) { ctx.fillStyle = bg || '#fff'; ctx.fill(); ctx.lineWidth = Math.min(width, 1.6); ctx.lineJoin = 'miter'; ctx.stroke(); } else ctx.fill();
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
    const key = entries.map((e) => (e.cv ? e.id + ':' + e.cv.u + ':' + e.color + ':' + (e.cv.c ? [e.cv.c.refV, e.cv.c.refI] : '') : '-')).join('|') + '#' + (st.ref == null ? '' : st.ref) + '#' + (st.src ? st.src.id : '');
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
    // (no phasor of the plot chosen: the voltage of a source of the circuit, named — st.src: { id, name, cv } — is
    // the one at 0°, whether it is plotted or not. It was « the sources », which says nothing with several of
    // them: Franco, 30/12/2026, « "las fuentes" es incorrecto, pues no funciona cuando hay varias fuentes, es
    // decir, que tenemos que explicitarlas »)
    let src = null;
    if (!ref && st.src && st.src.cv) {
      try { const h = P.harmonic(pw.series((r) => { const v = DCS.sweep.cval(st.src.cv, r); return isFinite(v) ? v : 0; }), 1); if (mag(h) > 1e-12) { rot = ang(h); src = { id: st.src.id, name: st.src.name }; } } catch (err) { /* not read: no rotation */ }
    }
    for (const it of items) { it.rms = mag(it.z); it.deg = it.rms > 1e-12 ? wrap(ang(it.z) - rot) : null; }
    const M = { items, rot, ref: ref ? ref.idx : null, src };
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
    // (at rest the phasor of the reference lies at 0°; turning, or paused at an instant, each phasor is where it
    // is at that instant, so that its projection is the value of its curve there whatever the reference)
    const a0 = o.spin == null ? -M.rot / DEG : spin;
    const turn = (z) => ({ re: z.re * Math.cos(a0) - z.im * Math.sin(a0), im: z.re * Math.sin(a0) + z.im * Math.cos(a0) });
    const vs = shown.filter((it) => it.kind === 'V'), is = shown.filter((it) => it.kind === 'I');
    // the scales: the circle is a round value, for the voltages and for the currents (a little shorter, under them)
    const vmax = Math.max(0, ...vs.map((it) => (topo && it.a ? Math.max(mag(it.a), mag(it.b), it.rms) : it.rms)));
    const imax = Math.max(0, ...is.map((it) => it.rms));
    const Rv = (topo ? nice : niceC)(vmax);
    let Ri = (topo ? nice : niceC)(imax / (vs.length ? 0.8 : 1));
    // (a current whose tip would fall on the tip of a voltage, a resistor has both along one line: the currents
    // are drawn one step shorter, so that the two heads are seen)
    if (!topo) for (let n = 0; n < 3; n++) {
      if (!is.some((i) => vs.some((v) => Math.hypot(i.z.re / Ri - v.z.re / Rv, i.z.im / Ri - v.z.im / Rv) < 0.1))) break;
      Ri = niceC(Ri * 1.05);
    }
    const segs = shown.map((it) => {
      const k = it.kind === 'V' ? 1 / Rv : 1 / Ri, ch = topo && it.kind === 'V' && it.a;
      const from = ch ? turn(it.b) : { re: 0, im: 0 }, to = ch ? turn(it.a) : turn(it.z);
      return { it, x0: from.re * k, y0: from.im * k, x1: to.re * k, y1: to.im * k };
    });
    // (chained: voltages that do not touch one another — the one between them is not plotted — are not left apart
    // with a gap: each group is brought to the tip of the one before, in the order of the list, so that what is
    // plotted is always one chain. Franco, 30/12/2026: « deberían estar encadenadas… no queda bien así, además el
    // orden no importa ». A group that holds the reference 0 stays where it is and comes first; voltages that all
    // touch keep their true potentials, a mesh that closes or the star of a three-phase load.)
    if (topo) {
      const ch = segs.filter((q) => q.it.kind === 'V' && q.it.a), eps = 1e-6;
      const near = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by) < eps;
      const touch = (p, q) => near(p.x0, p.y0, q.x0, q.y0) || near(p.x0, p.y0, q.x1, q.y1) || near(p.x1, p.y1, q.x0, q.y0) || near(p.x1, p.y1, q.x1, q.y1);
      const groups = [];
      for (const q of ch) {
        const hit = groups.filter((g) => g.some((p) => touch(p, q)));
        if (!hit.length) { groups.push([q]); continue; }
        hit[0].push(q);
        for (const g of hit.slice(1)) { hit[0].push(...g); groups.splice(groups.indexOf(g), 1); }
      }
      if (groups.length > 1) {
        for (const g of groups) g.sort((p, q) => p.it.idx - q.it.idx);
        const zero = (g) => g.some((p) => near(p.x0, p.y0, 0, 0) || near(p.x1, p.y1, 0, 0));
        groups.sort((g, h) => (zero(h) ? 1 : 0) - (zero(g) ? 1 : 0) || g[0].it.idx - h[0].it.idx);
        let tip = groups[0][groups[0].length - 1];
        for (const g of groups.slice(1)) {
          const dx = tip.x1 - g[0].x0, dy = tip.y1 - g[0].y0;
          for (const p of g) { p.x0 += dx; p.y0 += dy; p.x1 += dx; p.y1 += dy; }
          tip = g[g.length - 1];
        }
      }
    }
    // (the currents under the voltages)
    segs.sort((p, q) => (p.it.kind === 'I' ? 0 : 1) - (q.it.kind === 'I' ? 0 : 1));
    const PADX = 34, PADT = 20, PADB = 26;
    let x0 = -1, x1 = 1, y0 = -1, y1 = 1;
    if (topo) {
      x0 = x1 = y0 = y1 = 0;
      for (const s of segs) { x0 = Math.min(x0, s.x0, s.x1); x1 = Math.max(x1, s.x0, s.x1); y0 = Math.min(y0, s.y0, s.y1); y1 = Math.max(y1, s.y0, s.y1); }
      const sp = Math.max(x1 - x0, y1 - y0, 1e-9) * 0.06;
      x0 -= sp; x1 += sp; y0 -= sp; y1 += sp;
    }
    // (chained: the axes are graduated, one division is a round voltage and, the currents drawn a little shorter
    // for that, a round current)
    let div = 0, divV = 0, divI = 0;
    if (topo && vs.length) {
      divV = nice(0.2 * Math.max(x1 - x0, y1 - y0) * Rv * 0.999); div = divV / Rv;
      if (is.length) { divI = nice(div * Ri * 0.999); const f = div * Ri / divI; for (const s of segs) if (s.it.kind === 'I') { s.x0 *= f; s.y0 *= f; s.x1 *= f; s.y1 *= f; } }
    } else if (topo && is.length) { divI = nice(0.2 * Math.max(x1 - x0, y1 - y0) * Ri * 0.999); div = divI / Ri; }
    const k = Math.max(1, Math.min((W - 2 * PADX) / (x1 - x0), (H - PADT - PADB) / (y1 - y0)));
    const ox = W / 2 - (x0 + x1) / 2 * k, oy = (PADT + H - PADB) / 2 + (y0 + y1) / 2 * k;
    const X = (x) => ox + x * k, Y = (y) => oy - y * k;
    // the grid: the circle of the scale and a smaller one, a mark every 30°, the two axes
    ctx.lineWidth = 1; ctx.strokeStyle = col.grid || col.muted;
    ctx.globalAlpha = col.grid ? 1 : 0.3;
    if (!topo) {
      ctx.strokeStyle = col.plotGrid || ctx.strokeStyle;       // (the circles are faint like the grid of the curves; the axes and their marks less so)
      for (const r of [1, 0.5]) { ctx.beginPath(); ctx.arc(X(0), Y(0), r * k, 0, 2 * Math.PI); ctx.stroke(); }
      ctx.strokeStyle = col.grid || col.muted;
      for (let d = 0; d < 360; d += 30) { const a = d / DEG; line(ctx, X(0) + (k - 4) * Math.cos(a), Y(0) - (k - 4) * Math.sin(a), X(0) + (k + 4) * Math.cos(a), Y(0) - (k + 4) * Math.sin(a)); }
      line(ctx, X(0) - k - 8, Y(0), X(0) + k + 8, Y(0)); line(ctx, X(0), Y(0) - k - 8, X(0), Y(0) + k + 8);
    } else {
      line(ctx, 6, Y(0), W - 6, Y(0)); line(ctx, X(0), PADT - 12, X(0), H - PADB + 10);
      // (a mark at each division, on both axes)
      const d = div * k;
      if (d >= 12) {
        for (let n = 1; X(0) + n * d < W - 8 || X(0) - n * d > 8; n++) for (const x of [X(0) + n * d, X(0) - n * d]) if (x > 8 && x < W - 8) line(ctx, x, Y(0) - 3.5, x, Y(0) + 3.5);
        for (let n = 1; Y(0) + n * d < H - PADB + 8 || Y(0) - n * d > PADT - 10; n++) for (const y of [Y(0) + n * d, Y(0) - n * d]) if (y > PADT - 10 && y < H - PADB + 8) line(ctx, X(0) - 3.5, y, X(0) + 3.5, y);
      }
    }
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
    // « Turn »: the value of each curve at that instant is the projection of its phasor (a dot on the horizontal
    // axis, the real part, when the sheet counts from a cosine; on the vertical axis when it counts from a sine)
    if (o.spin != null && !topo) {
      for (const s of segs) {
        const px = o.cos ? X(s.x1) : X(0), py = o.cos ? Y(0) : Y(s.y1);
        ctx.strokeStyle = s.it.color; ctx.globalAlpha = 0.4; ctx.lineWidth = 1;
        line(ctx, X(s.x1), Y(s.y1), px, py);
        ctx.globalAlpha = 1;
        ctx.fillStyle = s.it.color; ctx.beginPath(); ctx.arc(px, py, 4, 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = col.bg; ctx.lineWidth = 1; ctx.stroke();
      }
    }
    // the vectors, then their names at their tips (pushed along when two would meet)
    const placed = [], hits = [];
    // (the middle of the chained voltages: their names are written on the outside)
    let cx = X(0), cy = Y(0);
    { const ch = segs.filter((s) => topo && s.it.kind === 'V' && s.it.a); if (ch.length) { cx = 0; cy = 0; for (const s of ch) { cx += (X(s.x0) + X(s.x1)) / 2 / ch.length; cy += (Y(s.y0) + Y(s.y1)) / 2 / ch.length; } } }
    for (const s of segs) {
      const it = s.it, wd = it.thin ? 1.5 : 2.4;
      arrow(ctx, X(s.x0), Y(s.y0), X(s.x1), Y(s.y1), it.color, wd, it.kind === 'I', col.bg);
      hits.push({ idx: it.idx, x: X(s.x1), y: Y(s.y1), x0: X(s.x0), y0: Y(s.y0) });
    }
    // (points along every vector: a name is not written over one, Franco's captures of 30/12/2026 had the name of
    // one phasor on the arrow of another that lies along it)
    const along = [];
    segs.forEach((s, n) => { const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) * k, m = Math.max(2, Math.ceil(L / 6)); for (let j = 0; j <= m; j++) along.push([X(s.x0 + (s.x1 - s.x0) * j / m), Y(s.y0 + (s.y1 - s.y0) * j / m), n]); });
    // (the voltages first, the longest first: they keep the place at their tip)
    const order = segs.map((s, n) => n).sort((a, b) => (segs[a].it.kind === 'I' ? 1 : 0) - (segs[b].it.kind === 'I' ? 1 : 0) || Math.hypot(segs[b].x1 - segs[b].x0, segs[b].y1 - segs[b].y0) - Math.hypot(segs[a].x1 - segs[a].x0, segs[a].y1 - segs[a].y0));
    // (phasors of one kind that lie exactly on one another, the currents of a series circuit: one name for them
    // all, « a = b = c », each part in its colour, in place of names scattered round one tip)
    const same = (p, q) => p.it.kind === q.it.kind && Math.hypot(p.x1 - q.x1, p.y1 - q.y1) * k < 2 && Math.hypot(p.x0 - q.x0, p.y0 - q.y0) * k < 2;
    const lead = [], group = {};
    for (const n of order) { const g = lead.find((m) => same(segs[m], segs[n])); if (g == null) { lead.push(n); group[n] = [n]; } else group[g].push(n); }
    const EQ = ' = ';
    for (const n of lead) {
      const s = segs[n];
      const it = s.it, L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) * k;
      if (L < 1.5) continue;
      const ux = (s.x1 - s.x0) * k / L, uy = -(s.y1 - s.y0) * k / L;
      const mem = group[n].map((m) => segs[m].it).sort((a, b) => a.idx - b.idx);
      ctx.font = '600 12px ' + FONT;
      const eqW = mem.length > 1 ? ctx.measureText(EQ).width : 0;
      const wds = mem.map((m) => DCS.iv.subText(ctx, m.label, 0, 0, 'left', 12, 600, false));
      const wdt = wds.reduce((a, b) => a + b, 0) + eqW * (mem.length - 1);
      const bad = () => (placed.some((p) => Math.abs(p[0] - px) < (p[2] + wdt) / 2 + 4 && Math.abs(p[1] - py) < 15) ? 4 : 0)
        + (along.some((q) => Math.abs(q[0] - px) < wdt / 2 + 3 && Math.abs(q[1] - py) < 9) ? 2 : 0)
        + (px < wdt / 2 + 3 || px > W - wdt / 2 - 3 || py < 9 || py > H - PADB + 6 ? 1 : 0);
      const free = () => !bad();
      let off = 9 + wdt * Math.abs(ux) / 2 + 3, px, py;
      if (topo && it.kind === 'V' && it.a) {
        // (chained: the name beside the middle of the vector, on the side away from the middle of the figure)
        const mx = (X(s.x0) + X(s.x1)) / 2, my = (Y(s.y0) + Y(s.y1)) / 2;
        let nx = -uy, ny = ux;
        if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
        for (let d = 0; d < 5; d++) { px = mx + nx * (9 + wdt * Math.abs(nx) / 2 + d * 9); py = my + ny * (11 + d * 9) - 4; if (free()) break; }
      } else {
        // (past the tip; if that place is taken, on one side of the tip or the other, then further out)
        let best = null;
        const nx = -uy, ny = ux, tx = X(s.x1), ty = Y(s.y1);
        search:
        for (let d = 0; d < 5; d++) for (const side of [0, 1, -1, 2, -2]) {
          const o2 = off + d * 10, sh = side * 15;
          px = tx + ux * o2 + nx * sh * (1 + wdt * Math.abs(nx) / 40); py = ty + uy * (o2 - wdt * Math.abs(ux) / 2 + 4) + ny * sh;
          const b = bad() * 100 + d * 3 + Math.abs(side);
          if (!best || b < best[0]) best = [b, px, py];
          if (b < 100) break search;
        }
        px = best[1]; py = best[2];
      }
      px = Math.max(wdt / 2 + 3, Math.min(W - wdt / 2 - 3, px)); py = Math.max(9, Math.min(H - 8, py));
      placed.push([px, py, wdt]);
      let lx = px - wdt / 2;
      mem.forEach((m, j) => {
        if (j) { text(ctx, EQ, lx, py, col.muted, 12, 'left', 600); lx += eqW; }
        ctx.fillStyle = m.color;
        DCS.iv.subText(ctx, m.label, lx, py + 4, 'left', 12, 600);
        lx += wds[j];
      });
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
      // (what a division of the axes stands for, said in words as the circle is: no bar lying in a corner)
      const parts = [];
      if (divV) parts.push(fmt(divV, 'V'));
      if (divI) parts.push(fmt(divI, 'A'));
      if (parts.length && div * k >= 12) {
        ctx.strokeStyle = col.muted; ctx.lineWidth = 1;
        line(ctx, 8, H - 12, 18, H - 12); line(ctx, 8, H - 15.5, 8, H - 8.5); line(ctx, 18, H - 15.5, 18, H - 8.5);
        text(ctx, (o.tr && o.tr.div ? o.tr.div + ' ' : '') + parts.join(' · '), 24, H - 12, col.muted, 11, 'left');
      }
    }
    return { hits, arcs, Rv, Ri, k, ox, oy, divV, divI };
  }

  /* ---------- the triangles: right triangles drawn to scale ---------- */
  /* One box: its title, a line of values under it, then its triangle (b.tri): the leg x from the origin (P, R), the
   * leg y at its end, up or down (Q, X), the hypotenuse from the origin (S, Z), the right angle marked and φ at the
   * origin. Beside each leg, thin, what every element brings to it when several do (cx, cy: the chain of their
   * parts, a turn back on the next line). A leg that is zero: the other one alone (the words are in b.note).
   * Every name is placed first, then the scale is the largest that keeps them all inside the box. y up. */
  function triangle(ctx, col, b, bx, by, bw, bh) {
    const T = b.tri, x = T.x, y = T.y, sx = x < 0 ? -1 : 1, sy = y < 0 ? -1 : 1, PX = 11.5, HH = 7, STEP = 11;
    const tw = (s, w) => { ctx.font = (w || 600) + ' ' + PX + 'px ' + FONT; return ctx.measureText(s).width; };
    // the parts of a leg one after the other, those of the sign of the total first; a turn back: the next line
    const chainOf = (cs, tot) => {
      const sg = tot < 0 ? -1 : 1, list = cs.filter((q) => q.v * sg > 0).concat(cs.filter((q) => q.v * sg <= 0)), out = [];
      let at = 0, row = 0, prev = 0;
      for (const q of list) { const d = q.v < 0 ? -1 : 1; if (prev && d !== prev) row++; prev = d; out.push({ a: at, b: at + q.v, row, q }); at += q.v; }
      return out;
    };
    const hx = chainOf(T.cx || [], x), vy = chainOf(T.cy || [], y);
    const nrow = hx.length ? hx[hx.length - 1].row + 1 : 0, ncol = vy.length ? vy[vy.length - 1].row + 1 : 0;
    let x0 = Math.min(0, x), x1 = Math.max(0, x), y0 = Math.min(0, y), y1 = Math.max(0, y);
    for (const q of hx) { x0 = Math.min(x0, q.a, q.b); x1 = Math.max(x1, q.a, q.b); }
    for (const q of vy) { y0 = Math.min(y0, q.a, q.b); y1 = Math.max(y1, q.a, q.b); }
    const span = Math.max(x1 - x0, y1 - y0, 1e-30), hyp = Math.hypot(x, y), full = x !== 0 && y !== 0;
    let m = { l: 10, r: 10, t: 10, b: 10 }, noOut = false;
    let G = null;
    // the figure for these margins: the scale, and every name with its place
    const lay = () => {
      // (one leg alone, with nothing beside it: an arrow, no larger than it needs to be read)
      const k = Math.min((bw - m.l - m.r) / Math.max(x1 - x0, span * 0.25), (bh - m.t - m.b) / Math.max(y1 - y0, span * 0.25), full || hx.length || vy.length ? Infinity : 110 / span);
      const fw = (x1 - x0) * k, fh = (y1 - y0) * k;
      const X = (v) => bx + m.l + (bw - m.l - m.r - fw) / 2 + (v - x0) * k, Y = (v) => by + bh - m.b - (bh - m.t - m.b - fh) / 2 - (v - y0) * k;
      const L = [], put = (s, cx, cy, color, weight) => { if (s) L.push({ s, x: cx, y: cy, w: tw(s, weight), color, weight: weight || 600 }); };
      const ox = X(0), oy = Y(0), ax = X(x), ty = Y(y);
      // the leg x: its name on the side away from the triangle, the parts of the elements further on that side
      if (x !== 0) put(T.xl, (ox + ax) / 2, oy + sy * (HH + 5), T.xc);
      const rowY = (r) => oy + sy * ((x !== 0 ? 2 * HH + 8 : 6) + 5 + r * STEP);
      let prevEnd = -1e9, low = 0;
      hx.slice().sort((p, q) => Math.min(p.a, p.b) - Math.min(q.a, q.b)).forEach((q) => {
        const c = (X(q.a) + X(q.b)) / 2, len = Math.abs(q.b - q.a) * k, long = q.q.lab + ' ' + q.q.val, s = tw(long, 500) <= len - 4 ? long : q.q.lab, w = tw(s, 500);
        // (a name over the one before it: a line further)
        low = c - w / 2 < prevEnd + 4 ? (low ? 0 : 1) : 0;
        put(s, c, rowY(nrow - 1) + sy * (HH + 5 + low * 13), T.xc, 500);
        prevEnd = c + w / 2;
      });
      // the leg y: its name beside it; with the parts of the elements beside it, the first of their names
      const colX = (c) => ax + sx * (STEP + c * STEP);
      const side = vy.map((q) => ({ s: q.q.lab + ' ' + q.q.val, y: (Y(q.a) + Y(q.b)) / 2, w: 500 }));
      if (!vy.length) { if (y !== 0) put(T.yl, ax + sx * (7 + tw(T.yl) / 2), (oy + ty) / 2, T.yc); }
      else side.push({ s: T.yl, y: ty - 0.01 * sy, w: 700 });
      side.sort((p, q) => p.y - q.y);
      for (let j = 1; j < side.length; j++) if (side[j].y < side[j - 1].y + 14) side[j].y = side[j - 1].y + 14;
      for (const e of side) { const w = tw(e.s, e.w); put(e.s, colX(ncol - 1) + sx * (8 + w / 2), e.y, T.yc, e.w); }
      // the hypotenuse: its name on its outer side
      if (full) {
        const mx = (ox + ax) / 2, my = (oy + ty) / 2, dx = ax - ox, dy = ty - oy, len = Math.hypot(dx, dy) || 1;
        let nx = -dy / len, ny = dx / len;
        if (nx * (ax - mx) + ny * (oy - my) > 0) { nx = -nx; ny = -ny; }
        const w = tw(T.hl, 700), off = 6 + Math.abs(nx) * w / 2 + Math.abs(ny) * HH;
        put(T.hl, mx + nx * off, my + ny * off, T.hc, 700);
      }
      // the angle: between the leg and the hypotenuse where the name fits there, else before the origin
      let arc = 0;
      if (full && T.angle && x > 0) {
        const a = Math.abs(Math.atan2(y, x)), w = tw(T.angle, 500);
        arc = Math.min(28, hyp * k * 0.3);
        const d = Math.max(arc + 5, (2 * HH + 4) / Math.tan(a));
        if (d + w <= x * k - 8) put(T.angle, ox + d + w / 2, oy - sy * (HH + 3), col.fg, 500);
        else if (!noOut) put(T.angle, ox - 7 - w / 2, oy - sy * 3, col.fg, 500);
      }
      return { k, X, Y, L, ox, oy, ax, ty, rowY, colX, arc };
    };
    // (the margins grow by what sticks out of the box, the figure gets smaller, or moves over: a few turns settle it)
    const settle = () => {
      m = { l: 10, r: 10, t: 10, b: 10 };
      for (let pass = 0; pass < 14; pass++) {
        G = lay();
        // (on each side, by what the name that sticks out the most needs)
        const o = { l: 0, r: 0, t: 0, b: 0 };
        for (const l of G.L) {
          o.l = Math.max(o.l, bx + 4 - (l.x - l.w / 2)); o.r = Math.max(o.r, l.x + l.w / 2 - (bx + bw - 4));
          o.t = Math.max(o.t, by + 3 - (l.y - HH)); o.b = Math.max(o.b, l.y + HH - (by + bh - 3));
        }
        let grew = false;
        for (const q of ['l', 'r', 't', 'b']) if (o[q] > 0.5) { m[q] += o[q]; grew = true; }
        if (!grew) break;
        // (no room left for the figure: the names will be pushed back into the box, over it)
        if (bw - m.l - m.r < 30 || bh - m.t - m.b < 24 || pass === 13) { G.bad = true; break; }
      }
      return G;
    };
    // (the angle written before the origin takes its width off a narrow figure: left out when that costs a quarter of
    // its size; the line of values over the triangle has it)
    { const A = settle(); noOut = true; const B = settle(); if (!A.bad && A.k >= 0.75 * B.k) { noOut = false; settle(); } }
    const { k, X, Y, L, ox, oy, ax, ty, rowY, colX, arc } = G;
    // the triangle: a light tint inside, the right angle marked
    if (full) {
      ctx.fillStyle = T.hc; ctx.globalAlpha = 0.09;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ax, oy); ctx.lineTo(ax, ty); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      const q = Math.min(8, Math.abs(x) * k * 0.3, Math.abs(y) * k * 0.3);
      if (q >= 4) { ctx.strokeStyle = col.muted; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax - sx * q, oy); ctx.lineTo(ax - sx * q, oy - sy * q); ctx.lineTo(ax, oy - sy * q); ctx.stroke(); }
    }
    // what each element brings: thin arrows beside the legs, a hair line from the leg to the end of each chain
    ctx.globalAlpha = 0.85;
    for (const q of hx) arrow(ctx, X(q.a), rowY(q.row), X(q.b), rowY(q.row), T.xc, 1.4);
    for (const q of vy) arrow(ctx, colX(q.row), Y(q.a), colX(q.row), Y(q.b), T.yc, 1.4);
    ctx.globalAlpha = 0.3; ctx.strokeStyle = col.muted; ctx.lineWidth = 1;
    if (vy.length) { const e = vy[vy.length - 1]; line(ctx, ax, Y(e.b), colX(e.row), Y(e.b)); line(ctx, ax, oy, colX(0), oy); for (let j = 1; j < vy.length; j++) if (vy[j].row !== vy[j - 1].row) line(ctx, colX(vy[j - 1].row), Y(vy[j].a), colX(vy[j].row), Y(vy[j].a)); }
    if (hx.length) { const e = hx[hx.length - 1]; line(ctx, X(e.b), oy, X(e.b), rowY(e.row)); line(ctx, ox, oy, ox, rowY(0)); for (let j = 1; j < hx.length; j++) if (hx[j].row !== hx[j - 1].row) line(ctx, X(hx[j].a), rowY(hx[j - 1].row), X(hx[j].a), rowY(hx[j].row)); }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (x !== 0) arrow(ctx, ox, oy, ax, oy, T.xc, 2.4);
    if (y !== 0) arrow(ctx, ax, oy, ax, ty, T.yc, 2.4);
    if (full) {
      arrow(ctx, ox, oy, ax, ty, T.hc, 2.8);
      if (arc > 5) { ctx.strokeStyle = col.fg; ctx.lineWidth = 1; arcLine(ctx, ox, oy, arc, 0, Math.atan2(y, x)); }
    }
    for (const l of L) text(ctx, l.s, Math.max(bx + l.w / 2 + 2, Math.min(bx + bw - l.w / 2 - 2, l.x)), Math.max(by + HH, Math.min(by + bh - HH, l.y)), l.color, PX, 'center', l.weight);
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
    const boxes = all.filter((b) => b.tri), notes = all.filter((b) => !b.tri && b.note);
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
    // (little room: the short line of values, b.short; the legs of the triangle carry the others)
    let brief = false;
    const sumOf = (b) => (brief && b.short ? b.short : b.sum || '');
    const words = (b, w) => 31 + 15 * (fitLines(ctx, sumOf(b), w - 20).length + (b.note ? wrapLines(ctx, b.note, w - 20).length : 0));
    // (the length of the hypotenuse a box of that size leaves, once the names of the legs have their room)
    const tw = (s) => { ctx.font = '600 11.5px ' + FONT; return ctx.measureText(s || '').width; };
    const fit = (b, w, h) => {
      const T = b.tri, aw = w - 24 - (T.y !== 0 && !(T.cy || []).length ? tw(T.yl) + 8 : (T.cy || []).length ? 110 : 0), ah = h - 34 - ((T.cx || []).length ? 30 : 0);
      // (with the parts of the elements beside a leg: as far as their chain goes)
      const ext = (cs, v) => Math.max(Math.abs(v), cs.reduce((q, c) => q + Math.max(0, c.v), 0), cs.reduce((q, c) => q - Math.min(0, c.v), 0));
      const ex = ext(T.cx || [], T.x), ey = ext(T.cy || [], T.y);
      const k = Math.min(ex > 0 ? aw / ex : Infinity, ey > 0 ? ah / ey : Infinity);
      return Math.max(0, Math.min(k * Math.hypot(T.x, T.y), 400));
    };
    const room = (w, h) => Math.min(...boxes.map((b) => fit(b, w, h - words(b, w))));
    if (Math.max(room(W / n, H), room(W, H / n)) < 96) brief = true;
    // (a low and wide box: its words on the left, its drawing on the right)
    const beside = (w, h) => Math.min(...boxes.map((b) => (words(b, w * 0.5) > h ? 0 : fit(b, w * 0.5, h - 4))));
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
      for (const ln of fitLines(ctx, sumOf(b), tw - 20)) { if (ln) { text(ctx, ln, bx + 10, y, col.fg, 11.5, 'left', 500); y += 15; } }
      if (b.note) { ctx.font = '500 11.5px ' + FONT; for (const ln of wrapLines(ctx, b.note, tw - 20)) { text(ctx, ln, bx + 10, y, b.strong ? col.fg : col.muted, 11.5, 'left', b.strong ? 600 : 500); y += 15; } }
      if (side) triangle(ctx, col, b, bx + tw, by + 2, bw - tw, bh - 4);
      else if (by + bh - y > 50) triangle(ctx, col, b, bx, y - 4, bw, by + bh - y + 4);
    });
    return { row };
  }

  DCS.pview = { model, drawPhasors, drawTriangles, message, nice };
})(window);
