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
  /* How a name is shown. What follows the first underscore is an index, written below the line: P_thermal is P
     with « thermal » as its index (as in LaTeX). Digits at the end need no underscore: x1 is x with index 1.
     Further underscores separate indices (x_i_j: « i,j »). A final prime (v') stays on the line. The name
     itself does not change: expressions, files and the CSV keep P_thermal.
     Three writings: nameHTML for the page and for Plotly (<sub>), nameSVG for the diagram (a shifted tspan),
     dispName where only plain text can go (tooltips, messages): there digits become ₁₂₃ and the rest stays. */
  const nameParts = (n) => {
    n = String(n == null ? '' : n);
    const pr = /'+$/.exec(n), prime = pr ? pr[0] : '', core = prime ? n.slice(0, -prime.length) : n;
    const m = /^([^_]+)_+(.*[^_])$/.exec(core);
    if (m) return [m[1], m[2].replace(/_+/g, ','), prime];
    const d = /^(.*?\D)(\d+)$/.exec(core);
    return d ? [d[1], d[2], prime] : [core, '', prime];
  };
  const dispName = (n) => { const [b, i, pr] = nameParts(n); return i && /^\d+$/.test(i) ? b + i.replace(/\d/g, (c) => SUBD[c]) + pr : String(n == null ? '' : n); };
  const nameHTML = (n) => { const [b, i, pr] = nameParts(n); return esc(b) + (i ? '<sub>' + esc(i) + '</sub>' : '') + esc(pr); };
  // (dy, not baseline-shift, which Firefox does not draw; the empty-looking tspan brings the line back for what follows)
  const nameSVG = (n) => { const [b, i, pr] = nameParts(n); return esc(b) + (i ? '<tspan class="nsub" dy="0.34em" font-size="72%">' + esc(i) + '</tspan><tspan dy="-0.245em">&#8203;</tspan>' : '') + esc(pr); };
  // the special sources (js/weather.js): thermometer, sun, panel, wind, turbine, town
  const ENV_ICON = {
    temp: 'M11.2 3.2a1.8 1.8 0 0 1 3.6 0v6.6a3.4 3.4 0 1 1-3.6 0ZM13 5.5v6.8',
    ghi: 'M13 5.5a3 3 0 1 0 0 6a3 3 0 0 0 0-6ZM13 1v2M13 14v2M5.5 8.5h2M18.5 8.5h2M7.7 3.2l1.4 1.4M16.9 12.4l1.4 1.4M7.7 13.8l1.4-1.4M16.9 4.6l1.4-1.4',
    pv: 'M7 4H23L20 14H3ZM12.3 4L8.7 14M17.7 4L14.3 14M5 9H21.5',
    wind: 'M2 5.5H14a2.3 2.3 0 1 0-2.3-2.3M2 9.5H20a2.3 2.3 0 1 1-2.3 2.3M2 13.5H10',
    pwind: 'M13 7.8999999999999995V16M6 16H20M13.5 5.4L15.5 1.2M13.7 7.7L16.4 11.5M11.7 6.7L7.0 7.1M14.3 6.6a1.3 1.3 0 1 0-2.6 0a1.3 1.3 0 1 0 2.6 0',   // (a hub, blades turned off the vertical, the ground: three spokes on a stem with a foot read as a plane seen from above)
    demand: 'M3 15V8H8V15M8 15V3H14V15M14 15V6H19V15M19 15V10H23V15M1 15H25',
  };
  const ICON = {
    echelon: 'M2 14H10V3H24', rampe: 'M2 14H8L24 3', sinus: 'M2 8.5C5 0 8 0 11 8.5S17 17 20 8.5 23 2 24 4', creneau: 'M2 14H5V3H11V14H17V3H23',
    trapeze: 'M2 14H5L9 3H15L19 14H24', impulsion: 'M2 14H9V3H14V14H24', constante: 'M2 8H24',
    bruit: 'M2 9H4V4H6V12H8V6H10V15H12V8H14V2H16V11H18V5H20V13H22V8H24', zoh: 'M2 15H6V11H10V8H14V5H18V3H24',
    sat: 'M2 14H7L19 3H24', dz: 'M2 15L8 8.5H18L24 2', relay: 'M2 14H16V3H24M24 3H10V14', sign: 'M2 14H13V3H24', abs: 'M3 3L13 14L23 3',
    rate: 'M2 14H6L18 3H24M6 14V3H13', play: 'M5 14H17L24 3H12Z', quant: 'M2 15H6V12H10V9H14V6H18V3H24',
    tableau: 'M3 2.5H23V15H3ZM3 6.700H23M3 10.900H23M10 2.5V15',
    fichier: 'M2 15L6 9L10 12L14 4L18 7L24 2M4.700 9A1.300 1.300 0 1 0 7.300 9A1.300 1.300 0 1 0 4.700 9M12.700 4A1.300 1.300 0 1 0 15.300 4A1.300 1.300 0 1 0 12.700 4',
    table: 'M2 14L8 11L13 5L19 3L24 3', fric: 'M2 15L13 11V6L24 2', integDin: 'M3 14H9L22 3', gainDin: 'M3 14H9V5H23',
  };
  const exprLabel = (s) => { s = String(s).trim(); return s.length <= 11 ? s : '…'; };
  // what a transfer-function block writes on itself: H(s) as a fraction, or its differential equation (plain text)
  const tfMemo = new Map();
  const TF_ICON = { num: 'N(s)', den: 'D(s)', lhs: 'aₙ·y⁽ⁿ⁾ + … + a₀·y', rhs: 'b₀·u + …' };       // (a small icon cannot hold the real coefficients)
  const tfLabel = (b) => {
    if (b.icon) return TF_ICON;
    const key = b.p.num + '\u0001' + b.p.den;
    if (!tfMemo.has(key)) {
      let T = null; try { T = BQ.blocks.tfText(b.p, 'y', 'u'); } catch (e) { T = null; }
      const ok = T && T.num != null, long = (x) => x.length > 36;
      tfMemo.set(key, !ok || long(T.num) || long(T.den) || long(T.lhs) || long(T.rhs) ? TF_ICON : T);
      if (tfMemo.size > 200) tfMemo.delete(tfMemo.keys().next().value);
    }
    return tfMemo.get(key);
  };
  const SUPM = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const labelOf = (b) => (b.type === 'gain' ? exprLabel(b.p.k) : b.type === 'fn' ? exprLabel(b.p.f) : '');
  /** The words of the cases (keys of i18n.js) and the class of their colour. k = m: « Sinon ». */
  const ifWord = (k, m) => (k >= m ? 'if_else' : k ? 'if_elif' : 'if_if'), ifCls = (k, m) => (k >= m ? 'ife' : 'if' + k);
  const SUM_AUTO = [180, 270, 90, 225, 135, 315, 45];

  function sumPos(b) {
    const n = b.p.signs.length, pos = (b.pos || []).slice(0, n);
    for (let i = pos.length; i < n; i++) pos.push(SUM_AUTO.find((a) => !pos.includes(a)) || 180);
    return pos;
  }
  /** An angle seen on the diagram (degrees, counter-clockwise, multiple of 45) → the same in the unturned sum. */
  const baseAngle = (b, a) => { a += 90 * (b.rot || 0); if (b.flip) a = 180 - a; return ((a % 360) + 360) % 360; };
  /** Size and ports of a block, in diagram coordinates. b.flip mirrors it along its signal axis, then b.rot
   *  turns it by quarter turns (clockwise). Each port: { x, y, dx, dy (outward, ±1 or 0), ux, uy (outward,
   *  unit), diag }. w, h: the box on the diagram; w0, h0: the block before it is turned; m: the SVG matrix
   *  that takes a drawing made for the unturned block to its place in the box. */
  function geom(b) {
    const D = BQ.blocks.DEFS[b.type], ni = D.nin(b), no = D.nout(b);
    let w = 60, h = 40, shape = 'rect';
    const ins = [], outs = [];
    if (b.type === 'sum' && b.p.shape !== 'rect') {
      shape = 'circle'; w = h = 40;
      const pos = sumPos(b);
      for (let i = 0; i < ni; i++) { const a = pos[i] * Math.PI / 180, cx = Math.cos(a), sy = -Math.sin(a); ins.push({ x: 20 + R * cx, y: 20 + R * sy, dx: Math.round(cx), dy: Math.round(sy), ux: cx, uy: sy, diag: pos[i] % 90 !== 0 }); }
      outs.push({ x: 20 + R, y: 20, dx: 1, dy: 0, ux: 1, uy: 0 });
    } else {
      const L = labelOf(b).length;
      if (b.type === 'sum') w = 40;
      else if (b.type === 'ss') w = 140;
      else if (b.type === 'sub') w = BQ.sub.width(b);
      else if (b.type === 'inp' || b.type === 'outp') w = 80;
      else if (b.type === 'tf') { const T = tfLabel(b), n = Math.max(T.num.length, T.den.length, T.lhs.length, T.rhs.length + 2); w = Math.max(80, Math.min(260, 20 * Math.ceil((n * 6.4 + 18) / 20))); }
      else if (b.type === 'ifelse') w = (b.p.m > 1 ? 80 : 60) + (ni > 1 ? 20 : 0);
      else if (L > 8) w = 100; else if (L > 5) w = 80;
      const np = Math.max(ni, no);
      h = np <= 1 ? 40 : G * (np + 1);
      if (b.type === 'ss' || b.type === 'tf' || b.type === 'sub') h = Math.max(60, h);
      if (b.type === 'ifelse') h = Math.max(h, G * (BQ.blocks.ifOf(b).m + 1));           // (a row for each case)
      for (let i = 0; i < ni; i++) ins.push({ x: 0, y: ni === 1 ? h / 2 : G * (i + 1) + (h - G * (ni + 1)) / 2, dx: -1, dy: 0, ux: -1, uy: 0 });
      for (let k = 0; k < no; k++) outs.push({ x: w, y: no === 1 ? h / 2 : G * (k + 1) + (h - G * (no + 1)) / 2, dx: 1, dy: 0, ux: 1, uy: 0 });
    }
    const rot = (((b.rot || 0) % 4) + 4) % 4, fl = !!b.flip;
    const turn = (x, y) => (rot === 1 ? [-y, x] : rot === 2 ? [-x, -y] : rot === 3 ? [y, -x] : [x, y]);
    const fx = (p) => {
      const x0 = fl ? w - p.x : p.x, s = fl ? -1 : 1;
      const [x, y] = rot === 1 ? [h - p.y, x0] : rot === 2 ? [w - x0, h - p.y] : rot === 3 ? [p.y, w - x0] : [x0, p.y];
      const [dx, dy] = turn(s * p.dx, p.dy), [ux, uy] = turn(s * p.ux, p.uy);
      return { x: b.x + x, y: b.y + y, dx, dy, ux, uy, diag: p.diag };
    };
    const [ra, rb, rc, rd, re, rf] = rot === 1 ? [0, 1, -1, 0, h, 0] : rot === 2 ? [-1, 0, 0, -1, w, h] : rot === 3 ? [0, -1, 1, 0, 0, w] : [1, 0, 0, 1, 0, 0];
    const m = fl ? [-ra, -rb, rc, rd, ra * w + re, rb * w + rf] : [ra, rb, rc, rd, re, rf];
    return { w: rot % 2 ? h : w, h: rot % 2 ? w : h, w0: w, h0: h, rot, m: 'matrix(' + m.join(' ') + ')', mr: 'matrix(' + [ra, rb, rc, rd, re, rf].join(' ') + ')', shape, ins: ins.map(fx), outs: outs.map(fx), x: b.x, y: b.y };
  }

  // ---------------------------------------------------------------------------------------------------
  // Symbols
  // ---------------------------------------------------------------------------------------------------
  const icon = (d, w, h, sc) => `<g transform="translate(${w / 2 - 13 * sc} ${h / 2 - 8.5 * sc}) scale(${sc})"><path class="ico" d="${d}"/></g>`;
  /** A box (js/sub.js): the picture of its subject and, when another box shows the same interior, a link at its corner; its ports. */
  const SUBICO = {
    '': 'M2 3H10V8H2ZM16 9H24V14H16ZM10 5.500H20V9', tank: 'M4 2V15.500H22V2M4 7C7 5.500 10 8.500 13 7S19 5.500 22 7', pipe: 'M1 4.500H25M1 12.500H25M6 8.500H18M15 6L18 8.500L15 11',
    pid: 'M1.500 14.500V2.500H5A3.200 3.200 0 0 1 5 9H1.500M12 2.500V14.500M17 2.500V14.500H19.500A6 6 0 0 0 19.500 2.500Z', pidz: 'M1.500 13.500V3.500H4A2.600 2.600 0 0 1 4 8.800H1.500M9 3.500V13.500M12 3.500V13.500H13.500A5 5 0 0 0 13.500 3.500ZM21 9H25.500L21 14.500H25.500',
    house: 'M4 8.500V16H22V8.500M1.500 9.500L13 1L24.500 9.500M10.500 16V11H15.500V16', spring: 'M1 2V15M1 8.500H3L4.500 5L7.500 12L10.500 5L13.500 12L15 8.500H17M17 4H25V13H17Z', rc: 'M1 8.500H4L5 6L7 11L9 6L11 11L12 8.500H16M16 4V13M19 4V13M19 8.500H25',
  };
  function subSymbol(b, g) {
    const cx = g.w / 2, cy = g.h / 2;
    if (b.type !== 'sub') {                                   // a port: its number (1 is the highest on the box)
      const n = BQ.sub.portNo(b), p = g.outs[0] || g.ins[0];
      return `<text class="btxt" x="${cx}" y="${cy}"${p.dy ? ` transform="rotate(-90 ${cx} ${cy})"` : ''}>${esc(BQ.t('bt_' + b.type))}${n ? ' ' + n : ''}</text>`;
    }
    const d = BQ.sub.defOf(b);
    return `<rect class="subin" x="3.5" y="3.5" width="${g.w - 7}" height="${g.h - 7}"/><g transform="translate(${cx - 13} ${cy - 8.5})"><path class="ico" d="${SUBICO[(d && d.icon) || ''] || SUBICO['']}"/></g>`
      + (b.def && BQ.sub.linked(b) ? `<g class="lkb" transform="translate(-9 ${g.h - 9})"><title>${esc(BQ.t('sb_linked'))}</title><rect width="18" height="18"/><path d="M7.500 10.500l3-3M8.500 5.500l1-1a2.500 2.500 0 0 1 4 4l-1 1M9.500 12.500l-1 1a2.500 2.500 0 0 1-4-4l1-1"/></g>` : '');
  }
  /** act: the case of a « Si / Sinon » that holds at the instant shown (its row takes its colour), if there is one */
  function symbol(b, g, style, act) {
    const { w, h } = g, cx = w / 2, cy = h / 2;
    const txt = (s, cls, dy) => `<text class="${cls || 'btxt'}" x="${cx}" y="${cy + (dy || 0)}">${esc(s)}</text>`;
    const mir = (s) => `<g transform="${g.m}">${s}</g>`;
    switch (b.type) {
      case 'sub': case 'inp': case 'outp': return subSymbol(b, g);
      case 'src': return b.p.kind === 'formule' ? txt('f(t)') : icon(ICON[b.p.kind], w, h, 1.5);
      case 'env': return icon(ENV_ICON[BQ.blocks.envQ(b.p)], w, h, 1.5);
      case 'sum': {
        if (g.shape === 'circle') {
          if (style === 'din') {
            const q = R * Math.SQRT1_2;
            let s = '';
            sumPos(b).forEach((a, i) => {
              if (b.p.signs[i] !== '-') return;
              const am = (b.flip ? 180 - a : a) - 90 * g.rot, p = (d) => [20 + R * Math.cos((am + d) * Math.PI / 180), 20 - R * Math.sin((am + d) * Math.PI / 180)];
              const [x1, y1] = p(-45), [x2, y2] = p(45);
              s += `<path class="dinsec" d="M20 20L${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 0 0 ${x2.toFixed(1)} ${y2.toFixed(1)}Z"/>`;
            });
            return s + `<path class="thin" d="M${20 - q} ${20 - q}L${20 + q} ${20 + q}M${20 + q} ${20 - q}L${20 - q} ${20 + q}"/>`;
          }
          return style === 'laplace' ? '' : txt('Σ', 'btxt sig');
        }
        return `<text class="btxt sig" x="${cx}" y="${cy}">Σ</text>`;
      }
      case 'gain':
        // in a triangle the text stands at its centre of gravity, a third of the way from the base — not at the
        // middle of the box, which is too near the tip (wherever the tip points: block turned or flipped)
        if (style === 'laplace') { const tip = g.outs[0], tx = cx + (cx - (tip.x - b.x)) / 3, ty = cy + (cy - (tip.y - b.y)) / 3; return `<text class="btxt mono" x="${tx}" y="${ty}">${esc(labelOf(b))}</text>`; }
        return style === 'din' && labelOf(b).length <= 3 ? icon(ICON.gainDin, w, h, 1.1) + `<text class="stxt" x="${cx}" y="12">${esc(labelOf(b))}</text>` : txt(labelOf(b), 'btxt mono');
      case 'prod': return txt('×', 'btxt big');
      case 'div': return txt('÷', 'btxt big');
      case 'fn': return txt(labelOf(b) === '…' ? 'f(u)' : labelOf(b), 'btxt mono');
      case 'ifelse': {
        // a brace and the words of its cases, as a function defined by cases is written; the names of the inputs,
        // when there are several, keep their side
        const m = BQ.blocks.ifOf(b).m, W0 = g.w0, H0 = g.h0, ox = g.ins.length > 1 ? (b.flip ? 0 : 20) : 0;
        const x = ox + 7, y0 = H0 / 2 - 10 * (m + 1) + 5, y1 = H0 - y0, my = H0 / 2;
        const s = `<path class="ifbr" d="M${x + 8} ${y0}Q${x + 4} ${y0} ${x + 4} ${y0 + 5}V${my - 4}Q${x + 4} ${my} ${x} ${my}Q${x + 4} ${my} ${x + 4} ${my + 4}V${y1 - 5}Q${x + 4} ${y1} ${x + 8} ${y1}"/>`
          + Array.from({ length: m + 1 }, (_, k) => `<text class="btxt ifw${act === k ? ' on ' + ifCls(k, m) : ''}" x="${x + 12}" y="${my - 10 * m + 20 * k}">${esc(BQ.t(ifWord(k, m)))}</text>`).join('');
        return g.rot % 2 ? `<g transform="${g.rot === 1 ? 'matrix(0 1 -1 0 ' + H0 + ' 0)' : 'matrix(0 -1 1 0 0 ' + W0 + ')'}">${s}</g>` : g.rot === 2 && g.ins.length > 1 ? `<g transform="translate(${b.flip ? 20 : -20} 0)">${s}</g>` : s;
      }
      case 'stop': return txt('STOP', 'btxt', -7) + txt((b.p.op === '<' ? '< ' : '> ') + exprLabel(b.p.s), 'btxt mono', 9);
      case 'seuil': return txt((b.p.op === '<' ? '< ' : '> ') + exprLabel(b.p.s), 'btxt mono');
      // (the contacts stand to the right of the names of the inputs — « 1 », « c », « 0 », written at the ports — and
      // the dashed link from the command stops under the blade: nothing is drawn over a name)
      case 'commut': return mir(`<path class="ico" d="M19 20H27M19 60H27M46 40H56M46 40L28 22"/><circle class="dotf" cx="27" cy="20" r="2.5"/><circle class="dotf" cx="27" cy="60" r="2.5"/><circle class="dotf" cx="46" cy="40" r="2.5"/><path class="thin dash" d="M19 40H35V30"/>`);
      case 'integ': return style === 'laplace' ? `<text class="btxt frac" x="${cx}" y="${cy - 3.6}">1</text><path class="thin" d="M${cx - 8} ${cy}H${cx + 8}"/><text class="btxt frac" x="${cx}" y="${cy + 10.2}">s</text>` : style === 'din' ? icon(ICON.integDin, w, h, 1.5) : `<path class="intg" d="M${cx + 6.2} ${cy - 9.6}C${cx + 5.6} ${cy - 13.2} ${cx + 1.9} ${cy - 13} ${cx + 1.4} ${cy - 8.4}L${cx - 1.4} ${cy + 8.4}C${cx - 1.9} ${cy + 13} ${cx - 5.6} ${cy + 13.2} ${cx - 6.2} ${cy + 9.6}"/>`;   // drawn, not typed: a font puts the sign where it likes
      case 'ss': { const s = `<text class="btxt mono" x="${g.w0 / 2}" y="${g.h0 / 2 - 9}">${b.p.mode === 'lin' ? 'ẋ = Ax + Bu' : 'ẋ = f(x, u)'}</text><text class="btxt mono" x="${g.w0 / 2}" y="${g.h0 / 2 + 10}">${b.p.mode === 'lin' ? 'y = Cx + Du' : 'y = g(x, u)'}</text>`; return g.rot % 2 ? `<g transform="${g.rot === 1 ? 'matrix(0 1 -1 0 ' + g.h0 + ' 0)' : 'matrix(0 -1 1 0 0 ' + g.w0 + ')'}">${s}</g>` : s; }
      case 'minmax': return txt(b.p.op === 'max' ? 'max' : 'min', 'btxt mono');
      case 'tf': {
        // Laplace: the fraction N(s)/D(s). The other styles: the differential equation, the output on top
        const T = tfLabel(b), X = g.w0 / 2, Y = g.h0 / 2, bar = Math.max(T.num.length, T.den.length) * 3.3 + 4;
        const q = style === 'laplace'
          ? `<text class="btxt mono" x="${X}" y="${Y - 10}">${esc(T.num)}</text><path class="thin" d="M${X - bar} ${Y}H${X + bar}"/><text class="btxt mono" x="${X}" y="${Y + 11}">${esc(T.den)}</text>`
          : `<text class="btxt mono" x="${X}" y="${Y - 9}">${esc(T.lhs)}</text><text class="btxt mono" x="${X}" y="${Y + 10}">= ${esc(T.rhs)}</text>`;
        return g.rot % 2 ? `<g transform="${g.rot === 1 ? 'matrix(0 1 -1 0 ' + g.h0 + ' 0)' : 'matrix(0 -1 1 0 0 ' + g.w0 + ')'}">${q}</g>` : q;
      }
      case 'deriv': {
        const fr = (a, c2, wd) => `<text class="btxt frac" x="${cx}" y="${cy - 3.6}">${a}</text><path class="thin" d="M${cx - wd} ${cy}H${cx + wd}"/><text class="btxt frac" x="${cx}" y="${cy + 10.2}">${c2}</text>`;
        if (style === 'laplace') return b.p.mode === 'filt' ? fr('s', 'τs + 1', 18) : txt('s', 'btxt');
        return fr('d', 'dt', 9) + (b.p.mode === 'filt' ? `<text class="stxt" x="${w - 9}" y="12">τ</text>` : '');
      }
      case 'tdelay':
        // Laplace: e^(−τs). The other styles: a step and the same step, later
        if (style === 'laplace') return `<text class="btxt big" x="${cx - 8}" y="${cy + 2}">e</text><text class="stxt" x="${cx + 7}" y="${cy - 5}">−τs</text>`;
        return `<g transform="translate(${w / 2 - 13 * 1.5} ${h / 2 - 8.5 * 1.5}) scale(1.5)"><path class="ico" style="opacity:.45" stroke-dasharray="2 2" d="M2 14H7V4H24"/><path class="ico" d="M2 14H15V4H24"/><path class="thin" d="M8 9.5H13.5M11.5 7.5L13.5 9.5L11.5 11.5"/></g>`;
      case 'delay': return txt('z⁻¹', 'btxt');
      case 'delayn': { const n = String(b.p.n).trim(); return txt('z⁻' + (/^\d{1,3}$/.test(n) ? n.replace(/\d/g, (c) => SUPM[c]) : 'ᴺ'), 'btxt'); }
      case 'zoh': case 'rate': return icon(ICON[b.type], w, h, 1.5);
      // (the friction has two inputs with their names, « v » and « Fm », written inside at the ports: its characteristic
      // is drawn a little smaller and away from them, on whichever side they are)
      case 'fric': { const p = g.ins[0], ox = -p.dx * 7, oy = -p.dy * 7; return `<path class="axis" d="M${cx + ox} ${cy + oy - 11}V${cy + oy + 11}M${cx + ox - 15} ${cy + oy}H${cx + ox + 15}"/><g transform="translate(${ox} ${oy})">${icon(ICON.fric, w, h, 1.2)}</g>`; }
      case 'sat': case 'dz': case 'play': case 'quant': case 'relay': case 'sign': case 'abs': case 'table':
        return `<path class="axis" d="M${cx} ${cy - 13}V${cy + 13}M${cx - 20} ${cy}H${cx + 20}"/>` + icon(ICON[b.type], w, h, 1.5);
    }
    return '';
  }
  function shapeSVG(b, g, style) {
    const { w, h } = g;
    if (g.shape === 'circle') return `<circle class="shape" cx="20" cy="20" r="${R}"/>`;
    if (b.type === 'gain' && style === 'laplace') return `<path class="shape" transform="${g.m}" d="M0 0V${g.h0}L${g.w0} ${g.h0 / 2}Z"/>`;
    return `<rect class="shape" x="0" y="0" width="${w}" height="${h}"/>`;
  }
  /** Small labels next to the ports (signs of a sum, names of the inputs of a multi-input block). */
  function portLabels(b, g) {
    const D = BQ.blocks.DEFS[b.type];
    let s = '';
    const inside = (p, txt) => `<text class="plab" x="${(p.x - p.dx * 5).toFixed(1)}" y="${(p.y - p.dy * 8).toFixed(1)}" text-anchor="${p.dx < 0 ? 'start' : p.dx > 0 ? 'end' : 'middle'}">${nameSVG(txt)}</text>`;
    if (b.type === 'sum') {
      g.ins.forEach((p, i) => {
        const minus = b.p.signs[i] === '-', ch = minus ? '−' : '+';
        // outside the circle, to the left of the arriving wire seen in its direction; inside a rectangle
        const x = g.shape === 'circle' ? p.x + 10 * p.ux - 10 * p.uy : p.x - 9 * p.ux, y = g.shape === 'circle' ? p.y + 10 * p.uy + 10 * p.ux : p.y - 9 * p.uy;
        s += `<g class="sgn ${minus ? 'm' : 'p'}" data-sign="${b.id}:${i}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${ch}</text></g>`;
      });
    } else if (D.ins) {
      const names = D.ins(b);
      g.ins.forEach((p, i) => { if (names[i]) s += inside(p, names[i]); });
    }
    if (D.outs && (D.nout(b) > 1 || b.type === 'sub')) { const names = D.outs(b); g.outs.forEach((p, k) => { s += inside(p, names[k] || ''); }); }
    return s;
  }

  // ---------------------------------------------------------------------------------------------------
  // Wires. A wire leaves its output along the port, turns at right angles and arrives along the input port.
  // Its shape is the list of its turns, w.via = [x, y, x, …] when it leaves horizontally ([y, x, y, …] when it
  // leaves vertically): each value is where the next segment stands. Without w.via the app chooses them. The
  // two ends follow the blocks, the values in between stay where the user put them.
  // ---------------------------------------------------------------------------------------------------
  const ST = 20;
  function simplify(pts) {
    const out = [];
    for (const p of pts) { const q = out[out.length - 1]; if (q && Math.abs(q[0] - p[0]) < 0.5 && Math.abs(q[1] - p[1]) < 0.5) continue; out.push(p); }
    for (let i = 1; i < out.length - 1; i++) {
      const [a, b2, c] = [out[i - 1], out[i], out[i + 1]];
      if ((Math.abs(a[0] - b2[0]) < 0.5 && Math.abs(b2[0] - c[0]) < 0.5) || (Math.abs(a[1] - b2[1]) < 0.5 && Math.abs(b2[1] - c[1]) < 0.5)) { out.splice(i, 1); i--; }
    }
    return out;
  }
  const tr = (p) => ({ x: p.y, y: p.x, dx: p.dy, dy: p.dx });
  const trBox = (b) => [b[1], b[0], b[3], b[2]];
  /** The turns the app chooses, in the frame where the wire leaves S horizontally. E: where it arrives. */
  function autoVia(S, E, horiz, sBox, tBox) {
    const ax = E.x + E.dx * ST, ay = E.y + E.dy * ST, sx = S.x + S.dx * ST;
    if (horiz) {
      const gap = (E.x - S.x) * S.dx;
      if (E.dx === -S.dx && gap >= 12) return Math.abs(S.y - E.y) < 0.5 ? [] : [gap >= 2 * ST ? Math.round((S.x + E.x) / 20) * 10 : (S.x + E.x) / 2];
      if (E.dx === S.dx) return [S.dx > 0 ? Math.max(sx, ax) : Math.min(sx, ax)];           // the input looks the same way: go past it and come back
      const below = Math.max(sBox[3], tBox[3]) + 30, above = Math.min(sBox[1], tBox[1]) - 30;   // the input is behind: around the blocks
      return [sx, Math.abs(S.y - below) + Math.abs(E.y - below) <= Math.abs(S.y - above) + Math.abs(E.y - above) ? below : above, ax];
    }
    if ((E.x - S.x) * S.dx >= ST - 1 && (S.y - E.y) * E.dy >= 0) return [];                   // one turn, above (or below) the input
    const back = (E.x - S.x) * S.dx < ST - 1;
    return [sx, E.dy > 0 ? Math.max(ay, back ? sBox[3] + 30 : ay) : Math.min(ay, back ? sBox[1] - 30 : ay)];
  }
  /** The same list with the number of turns the two ends ask for. */
  function fitVia(S, E, horiz, via) {
    via = via.slice();
    if (horiz && via.length % 2 === 0) { if (!(via.length === 0 && Math.abs(S.y - E.y) < 0.5)) via.push(E.x + E.dx * ST); }
    else if (!horiz && via.length % 2 === 1) via.push(E.y + E.dy * ST);
    return via;
  }
  /** Path of a wire from the output port S to the input port P (sBox, tBox: the two blocks; free: P is a free
   *  end, the pointer while a wire is drawn). Returns { pts (drawn), raw (every turn, raw[j] → raw[j + 1] is
   *  segment j; segments 1 … via.length can be moved, segment j stands at via[j − 1]), via (the turns used),
   *  T (true: the wire leaves vertically, the list starts with a y) }. */
  /* A wire shaped by hand keeps its turns where they were put, and its two blocks move: a turn could be left
     behind its own output, or past its own input, and the wire would then run under the block. So the first
     turn always stays a stub ahead of the output, and the last one a stub before the input: a block that is
     moved pushes the line that stands in front of it (asked by Franco, 23/12/2026). Nothing is stored: if the
     block goes back, the line is where it was. Returns null when the two ends leave no room (one turn, the
     blocks too close): the automatic route is then used. */
  function keepClear(via, s, e, horiz, endGap) {
    const n = via.length; if (!n) return via;
    const v = via.slice(), ahead = (x) => (x - s.x) * s.dx >= ST - 1e-6;
    if (!ahead(v[0])) v[0] = s.x + s.dx * ST;
    const L = n - 1, ec = horiz ? e.x : e.y, ed = horiz ? e.dx : e.dy;
    if (ed && (v[L] - ec) * ed < endGap - 1e-6) v[L] = ec + ed * endGap;
    return ahead(v[0]) ? v : null;
  }
  /* obs (what else stands in the diagram): { others: boxes of the other blocks, own: those of its two blocks, soft: boxes better not crossed,
     mine: segments of the wires of the same signal, busy: those of the other signals }. A route that runs under
     a block is then replaced by one that goes around it (js/router.js); r.around says so. Without obs: the plain
     route, as the user or the app shaped it. */
  /** What a block covers: its box, or the square around the circle of a sum (whose box is a little larger). */
  const hitBox = (g) => (g.shape === 'circle' ? [g.x + 20 - R, g.y + 20 - R, g.x + 20 + R, g.y + 20 + R] : [g.x, g.y, g.x + g.w, g.y + g.h]);
  function wirePath(S, P, sBox, tBox, w, free, obs) {
    const T = S.dy !== 0;
    // (a port at 45°: the wire arrives vertically 15 px away, then goes in at an angle)
    const A = P.diag ? { x: P.x + P.dx * 15, y: P.y + P.dy * 15, dx: 0, dy: P.dy } : P;
    const s = T ? tr(S) : S, e = T ? tr(A) : A;
    const horiz = free ? null : e.dy === 0;
    let via = w && Array.isArray(w.via) && w.via.every(isFinite) ? w.via : null;
    if (free) via = via || [];
    else {
      const auto = () => autoVia(s, e, horiz, T ? trBox(sBox) : sBox, T ? trBox(tBox || sBox) : tBox || sBox);
      via = fitVia(s, e, horiz, via || auto());
      if (w && Array.isArray(w.via)) via = keepClear(via, s, e, horiz, P.diag ? 4 : ST) || fitVia(s, e, horiz, auto());
    }
    const turns = (via) => {
      const raw = [[s.x, s.y]];
      let cx = s.x, cy = s.y;
      via.forEach((v, i) => { if (i % 2 === 0) cx = v; else cy = v; raw.push([cx, cy]); });
      if (free) { if (via.length % 2 === 0) raw.push([e.x, cy]); else raw.push([cx, e.y]); raw.push([e.x, e.y]); }
      else if (horiz) { if (via.length) raw.push([cx, e.y]); raw.push([e.x, e.y]); }
      else { raw.push([e.x, cy]); raw.push([e.x, e.y]); }
      return raw;
    };
    let raw = turns(via), around = false;
    if (obs && !free) {
      const f = T ? trBox : (b) => b, fs = T ? (l) => l.map((g) => g.map((q) => [q[1], q[0]])) : (l) => l;
      const others = obs.others.map(f), own = obs.own.map(f), tail = P.diag ? raw.concat([T ? [P.y, P.x] : [P.x, P.y]]) : raw;
      if (BQ.router.crosses(raw, others, own) || BQ.router.crosses(tail, others, [])) {
        const v = BQ.router.route(s, e, { others, own, soft: obs.soft.map(f), keep: w && Array.isArray(w.via) ? raw : null, mine: fs(obs.mine), busy: fs(obs.busy), end: P.diag ? 6 : ST });
        if (v) { via = v; raw = turns(v); around = true; }
      }
    }
    const real = T ? raw.map((p) => [p[1], p[0]]) : raw;
    return { pts: simplify(P.diag ? real.concat([[P.x, P.y]]) : real), raw: real, via, T, around };
  }
  /** Which segment of a path is nearest to a point: { j, d, vertical } */
  function segAt(raw, x, y) {
    let best = null;
    for (let j = 0; j < raw.length - 1; j++) {
      const a = raw[j], b2 = raw[j + 1], dx = b2[0] - a[0], dy = b2[1] - a[1], L2 = dx * dx + dy * dy;
      const u = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0, d = Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy);
      if (L2 > 0.25 && (!best || d < best.d)) best = { j, d, vertical: Math.abs(dx) < 0.5 };
    }
    return best;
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

  BQ.draw = { ifWord, ifCls, G, R, ST, baseAngle, geom, symbol, shapeSVG, portLabels, hitBox, wirePath, segAt, divergence, pathD, simplify, dispName, nameHTML, nameSVG, nameParts, esc, ICON, ENV_ICON, sumPos, labelOf, SUM_AUTO, SUBICO_KEYS: Object.keys(SUBICO), subIcon: (k) => `<svg viewBox="0 0 26 17" width="34" height="22" aria-hidden="true"><path class="ico" d="${SUBICO[k]}"/></svg>` };
})(typeof window !== 'undefined' ? window : globalThis);
