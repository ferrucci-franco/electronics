/* Geometry and drawing of the diagram: size and ports of each block, its symbol in the chosen style
 * (Temporel: ∫ and rectangles; Laplace: 1/s and triangles; DIN: step responses), wire routes.
 * Sizes follow the grid (cell = 20 px, positions snap to 10 px): a standard block is 60 × 40; it grows by one
 * cell at a time when its expression needs it, and by one cell per port (cahier §5.4). */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const G = 20, R = 15;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SUBD = '₀₁₂₃₄₅₆₇₈₉';
  /** x0 -> x₀, ω0 -> ω₀ (outside the text editor, the final digits of a name are a subscript) */
  const dispName = (n) => String(n).replace(/^(.*?\D)(\d+)$/, (_, a, d) => a + d.replace(/\d/g, (c) => SUBD[c]));
  const ICON = {
    echelon: 'M2 14H10V3H24', rampe: 'M2 14H8L24 3', sinus: 'M2 8.5C5 0 8 0 11 8.5S17 17 20 8.5 23 2 24 4', creneau: 'M2 14H5V3H11V14H17V3H23',
    trapeze: 'M2 14H5L9 3H15L19 14H24', impulsion: 'M2 14H9V3H14V14H24', constante: 'M2 8H24',
    sat: 'M2 14H7L19 3H24', dz: 'M2 15L8 8.5H18L24 2', relay: 'M2 14H16V3H24M24 3H10V14', sign: 'M2 14H13V3H24', abs: 'M3 3L13 14L23 3',
    table: 'M2 14L8 11L13 5L19 3L24 3', fric: 'M2 15L13 11V6L24 2', integDin: 'M3 14H9L22 3', gainDin: 'M3 14H9V5H23',
  };
  const exprLabel = (s) => { s = String(s).trim(); return s.length <= 11 ? s : '…'; };
  const labelOf = (b) => (b.type === 'gain' ? exprLabel(b.p.k) : b.type === 'fn' ? exprLabel(b.p.f) : '');
  const SUM_AUTO = [180, 270, 90, 225, 135, 315, 45];

  function sumPos(b) {
    const n = b.p.signs.length, pos = (b.pos || []).slice(0, n);
    for (let i = pos.length; i < n; i++) pos.push(SUM_AUTO.find((a) => !pos.includes(a)) || 180);
    return pos;
  }
  /** Size and ports of a block, in diagram coordinates. Each port: { x, y, dx, dy } (dx, dy: outward direction). */
  function geom(b) {
    const D = BQ.blocks.DEFS[b.type], ni = D.nin(b), no = D.nout(b);
    let w = 60, h = 40, shape = 'rect';
    const ins = [], outs = [];
    if (b.type === 'sum' && b.p.shape !== 'rect') {
      shape = 'circle'; w = h = 40;
      const pos = sumPos(b);
      for (let i = 0; i < ni; i++) { const a = pos[i] * Math.PI / 180, cx = Math.cos(a), sy = -Math.sin(a); ins.push({ x: 20 + R * cx, y: 20 + R * sy, dx: Math.round(cx), dy: Math.round(sy), diag: pos[i] % 90 !== 0, ang: pos[i] }); }
      outs.push({ x: 20 + R, y: 20, dx: 1, dy: 0 });
    } else {
      const L = labelOf(b).length;
      if (b.type === 'sum') w = 40;
      else if (b.type === 'ss') w = 140;
      else if (L > 8) w = 100; else if (L > 5) w = 80;
      const np = Math.max(ni, no);
      h = np <= 1 ? 40 : G * (np + 1);
      if (b.type === 'ss') h = Math.max(60, h);
      for (let i = 0; i < ni; i++) ins.push({ x: 0, y: ni === 1 ? h / 2 : G * (i + 1) + (h - G * (ni + 1)) / 2, dx: -1, dy: 0 });
      for (let k = 0; k < no; k++) outs.push({ x: w, y: no === 1 ? h / 2 : G * (k + 1) + (h - G * (no + 1)) / 2, dx: 1, dy: 0 });
    }
    const fx = (p) => ({ x: b.x + (b.flip ? w - p.x : p.x), y: b.y + p.y, dx: b.flip ? -p.dx : p.dx, dy: p.dy, diag: p.diag, ang: p.ang });
    return { w, h, shape, ins: ins.map(fx), outs: outs.map(fx), x: b.x, y: b.y };
  }

  // ---------------------------------------------------------------------------------------------------
  // Symbols
  // ---------------------------------------------------------------------------------------------------
  const icon = (d, w, h, sc) => `<g transform="translate(${w / 2 - 13 * sc} ${h / 2 - 8.5 * sc}) scale(${sc})"><path class="ico" d="${d}"/></g>`;
  function symbol(b, g, style) {
    const { w, h } = g, cx = w / 2, cy = h / 2;
    const txt = (s, cls, dy) => `<text class="${cls || 'btxt'}" x="${cx}" y="${cy + (dy || 0)}">${esc(s)}</text>`;
    const mir = (s) => (b.flip ? `<g transform="translate(${w} 0) scale(-1 1)">${s}</g>` : s);
    switch (b.type) {
      case 'src': return b.p.kind === 'formule' ? txt('f(t)') : icon(ICON[b.p.kind], w, h, 1.5);
      case 'sum': {
        if (g.shape === 'circle') {
          if (style === 'din') {
            const q = R * Math.SQRT1_2;
            let s = '';
            sumPos(b).forEach((a, i) => {
              if (b.p.signs[i] !== '-') return;
              const am = b.flip ? 180 - a : a, p = (d) => [20 + R * Math.cos((am + d) * Math.PI / 180), 20 - R * Math.sin((am + d) * Math.PI / 180)];
              const [x1, y1] = p(-45), [x2, y2] = p(45);
              s += `<path class="dinsec" d="M20 20L${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 0 0 ${x2.toFixed(1)} ${y2.toFixed(1)}Z"/>`;
            });
            return s + `<path class="thin" d="M${20 - q} ${20 - q}L${20 + q} ${20 + q}M${20 + q} ${20 - q}L${20 - q} ${20 + q}"/>`;
          }
          return style === 'laplace' ? '' : txt('Σ', 'btxt sig');
        }
        return `<text class="btxt sig" x="${b.flip ? cx - 6 : cx + 6}" y="${cy}">Σ</text>`;
      }
      case 'gain': return style === 'din' && labelOf(b).length <= 3 ? icon(ICON.gainDin, w, h, 1.1) + `<text class="stxt" x="${cx}" y="12">${esc(labelOf(b))}</text>` : txt(labelOf(b), 'btxt mono');
      case 'prod': return txt('×', 'btxt big');
      case 'div': return txt('÷', 'btxt big');
      case 'fn': return txt(labelOf(b) === '…' ? 'f(u)' : labelOf(b), 'btxt mono');
      case 'seuil': return txt((b.p.op === '<' ? '< ' : '> ') + exprLabel(b.p.s), 'btxt mono');
      case 'commut': return mir(`<path class="ico" d="M4 20H16M4 60H16M44 40H56M44 40L17 22"/><circle class="dotf" cx="16" cy="20" r="2.5"/><circle class="dotf" cx="16" cy="60" r="2.5"/><circle class="dotf" cx="44" cy="40" r="2.5"/><path class="thin dash" d="M4 40H26"/>`);
      case 'integ': return style === 'laplace' ? `<text class="btxt frac" x="${cx}" y="${cy - 7}">1</text><path class="thin" d="M${cx - 8} ${cy}H${cx + 8}"/><text class="btxt frac" x="${cx}" y="${cy + 9}">s</text>` : style === 'din' ? icon(ICON.integDin, w, h, 1.5) : txt('∫', 'btxt int', 1);
      case 'ss': return `<text class="btxt mono" x="${cx}" y="${cy - 9}">${b.p.mode === 'lin' ? 'ẋ = Ax + Bu' : 'ẋ = f(x, u)'}</text><text class="btxt mono" x="${cx}" y="${cy + 10}">${b.p.mode === 'lin' ? 'y = Cx + Du' : 'y = g(x, u)'}</text>`;
      case 'minmax': return txt(b.p.op === 'max' ? 'max' : 'min', 'btxt mono');
      case 'sat': case 'dz': case 'relay': case 'sign': case 'abs': case 'table': case 'fric':
        return `<path class="axis" d="M${cx} ${cy - 13}V${cy + 13}M${cx - 20} ${cy}H${cx + 20}"/>` + icon(ICON[b.type], w, h, 1.5);
    }
    return '';
  }
  function shapeSVG(b, g, style) {
    const { w, h } = g;
    if (g.shape === 'circle') return `<circle class="shape" cx="20" cy="20" r="${R}"/>`;
    if (b.type === 'gain' && style === 'laplace') return b.flip ? `<path class="shape" d="M${w} 0V${h}L0 ${h / 2}Z"/>` : `<path class="shape" d="M0 0V${h}L${w} ${h / 2}Z"/>`;
    return `<rect class="shape" x="0" y="0" width="${w}" height="${h}" rx="5"/>`;
  }
  /** Small labels next to the ports (signs of a sum, names of the inputs of a multi-input block). */
  function portLabels(b, g) {
    const D = BQ.blocks.DEFS[b.type];
    let s = '';
    if (b.type === 'sum') {
      g.ins.forEach((p, i) => {
        const minus = b.p.signs[i] === '-', ch = minus ? '−' : '+';
        let x, y;
        if (g.shape === 'circle') {
          // to the left of the arriving wire, seen in its direction
          const a = (b.flip ? 180 - p.ang : p.ang) * Math.PI / 180;
          x = b.x + 20 + (R + 10) * Math.cos(a) + 10 * Math.sin(a) * (b.flip ? -1 : 1); y = b.y + 20 - (R + 10) * Math.sin(a) + 10 * Math.cos(a);
        } else { x = p.x + (b.flip ? -9 : 9); y = p.y; }
        s += `<g class="sgn ${minus ? 'm' : 'p'}" data-sign="${b.id}:${i}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${ch}</text></g>`;
      });
    } else if (D.ins) {
      const names = D.ins(b);
      g.ins.forEach((p, i) => { if (names[i]) s += `<text class="plab" x="${p.x + (b.flip ? -5 : 5)}" y="${p.y}" text-anchor="${b.flip ? 'end' : 'start'}">${esc(dispName(names[i]))}</text>`; });
    }
    if (D.outs && D.nout(b) > 1) { const names = D.outs(b); g.outs.forEach((p, k) => { s += `<text class="plab" x="${p.x + (b.flip ? 5 : -5)}" y="${p.y}" text-anchor="${b.flip ? 'start' : 'end'}">${esc(dispName(names[k] || ''))}</text>`; }); }
    return s;
  }

  // ---------------------------------------------------------------------------------------------------
  // Wires: right angles, routed automatically; the user may move the free segment (w.mx / w.my)
  // ---------------------------------------------------------------------------------------------------
  const hitsBox = (a, b2, box, m) => {
    const x1 = Math.min(a[0], b2[0]), x2 = Math.max(a[0], b2[0]), y1 = Math.min(a[1], b2[1]), y2 = Math.max(a[1], b2[1]);
    return x2 > box[0] - m && x1 < box[2] + m && y2 > box[1] - m && y1 < box[3] + m;
  };
  function simplify(pts) {
    const out = [];
    for (const p of pts) { const q = out[out.length - 1]; if (q && Math.abs(q[0] - p[0]) < 0.5 && Math.abs(q[1] - p[1]) < 0.5) continue; out.push(p); }
    for (let i = 1; i < out.length - 1; i++) {
      const [a, b2, c] = [out[i - 1], out[i], out[i + 1]];
      if ((Math.abs(a[0] - b2[0]) < 0.5 && Math.abs(b2[0] - c[0]) < 0.5) || (Math.abs(a[1] - b2[1]) < 0.5 && Math.abs(b2[1] - c[1]) < 0.5)) { out.splice(i, 1); i--; }
    }
    return out;
  }
  /** Route from an output port S to an input port P. Returns { pts, kind: 'mx' | 'my' | null, seg } where
   *  kind tells which coordinate the user moves when dragging segment index seg. */
  function route(S, P, sBox, tBox, w) {
    const ST = 20;
    const A = P.diag ? [P.x + P.dx * 15, P.y + P.dy * 15] : [P.x + P.dx * ST, P.y + P.dy * ST];   // approach point
    const S1 = [S.x + S.dx * ST, S.y];
    const end = [[P.x, P.y]];
    const ok = (pts) => {
      for (let i = 0; i < pts.length - 1; i++) {
        if (i > 0 && hitsBox(pts[i], pts[i + 1], sBox, 4)) return false;
        if (i < pts.length - 2 && hitsBox(pts[i], pts[i + 1], tBox, 4)) return false;
      }
      return true;
    };
    const fin = (pts, kind, seg) => ({ pts: simplify(pts.concat(end)), kind, seg });
    const horizIn = P.dy === 0 || P.diag;
    if (horizIn && !P.diag) {
      const gap = (P.x - S.x) * S.dx;
      if (P.dx === -S.dx && gap >= 12) {
        // forward: one elbow between the two blocks (in the middle when they are close to each other)
        const roomy = gap >= 2 * ST, lo = Math.min(S.x, P.x) + (roomy ? ST : 6), hi = Math.max(S.x, P.x) - (roomy ? ST : 6);
        const mx = Math.min(hi, Math.max(lo, w && w.mx != null ? w.mx : roomy ? Math.round((S.x + P.x) / 20) * 10 : (S.x + P.x) / 2));
        const pts = [[S.x, S.y], [mx, S.y], [mx, P.y]];
        if (ok(pts.concat([[P.x, P.y]]))) return fin(pts, 'mx', 1);
      }
      if (P.dx === S.dx) {
        // the input looks the same way as the output (a flipped block): go past it, then come back
        const lim = S.dx > 0 ? Math.max(S1[0], A[0]) : Math.min(S1[0], A[0]);
        const mx = w && w.mx != null ? (S.dx > 0 ? Math.max(w.mx, lim) : Math.min(w.mx, lim)) : lim;
        const pts = [[S.x, S.y], [mx, S.y], [mx, A[1]], A];
        if (ok(pts)) return fin(pts, 'mx', 1);
      }
      // feedback: around the blocks, through a horizontal channel
      const below = Math.max(sBox[3], tBox[3]) + 30, above = Math.min(sBox[1], tBox[1]) - 30;
      const auto = Math.abs(S.y - below) + Math.abs(A[1] - below) <= Math.abs(S.y - above) + Math.abs(A[1] - above) ? below : above;
      const my = w && w.my != null ? w.my : auto;
      return fin([[S.x, S.y], S1, [S1[0], my], [A[0], my], A], 'my', 2);
    }
    // arrival from above or below (or at 45°): horizontal first, then vertical
    const c1 = [[S.x, S.y], [A[0], S.y], A];
    if ((A[0] - S.x) * S.dx > ST - 1 && ok(c1) && !(w && w.mx != null)) return fin(c1, null, -1);
    if (w && w.mx != null) {
      const c2 = [[S.x, S.y], [w.mx, S.y], [w.mx, A[1]], A];
      if ((w.mx - S.x) * S.dx >= ST - 1 && ok(c2)) return fin(c2, 'mx', 1);
    }
    // from further along the diagram (a feedback): through a horizontal channel clear of the source block
    const my = w && w.my != null ? w.my : P.dy > 0 ? Math.max(A[1], sBox[3] + 30) : P.dy < 0 ? Math.min(A[1], sBox[1] - 30) : A[1];
    return fin([[S.x, S.y], S1, [S1[0], my], [A[0], my], A], 'my', 2);
  }
  /** Point where the route q leaves the route p (both start at the same port), or null. */
  function divergence(p, q) {
    const n = Math.min(p.length, q.length);
    for (let i = 0; i < n - 1; i++) {
      const a = p[i + 1], b2 = q[i + 1];
      if (Math.abs(a[0] - b2[0]) < 0.5 && Math.abs(a[1] - b2[1]) < 0.5) continue;
      const o = p[i], da = [a[0] - o[0], a[1] - o[1]], db = [b2[0] - o[0], b2[1] - o[1]];
      const same = (da[0] === 0 && db[0] === 0 && da[1] * db[1] > 0) || (da[1] === 0 && db[1] === 0 && da[0] * db[0] > 0);
      if (!same) return i === 0 ? null : o;
      return Math.hypot(da[0], da[1]) < Math.hypot(db[0], db[1]) ? a : b2;
    }
    return null;
  }
  const pathD = (pts) => 'M' + pts.map((p) => (+p[0].toFixed(1)) + ' ' + (+p[1].toFixed(1))).join('L');

  BQ.draw = { G, R, geom, symbol, shapeSVG, portLabels, route, divergence, pathD, simplify, dispName, esc, ICON, sumPos, labelOf, SUM_AUTO };
})(typeof window !== 'undefined' ? window : globalThis);
