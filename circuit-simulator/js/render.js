/* Canvas drawing of the schematic, the results and the editor overlays. */
(function (root) {
  'use strict';
  const DCS = root.DCS;
  const C = DCS.comp, U = DCS.units;

  let col = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const g = (n) => cs.getPropertyValue(n).trim();
    col = {
      bg: g('--canvas'), grid: g('--grid-dot'), plotGrid: g('--plot-grid'), fg: g('--sym'), wire: g('--wire'), muted: g('--muted'),
      accent: g('--accent'), sel: g('--sel'), volt: g('--c-volt'), cur: g('--c-cur'), pabs: g('--c-pabs'),
      pgen: g('--c-pgen'), tagBg: g('--tag-bg'), port: g('--c-port'), dot: g('--c-dot'), vpos: g('--c-vpos'),
      vneg: g('--c-vneg'), meterBg: g('--meter-bg'), meterFg: g('--meter-fg'), err: g('--c-err'), hover: g('--hover'),
      don: g('--c-don'), dmid: g('--c-dmid'), doff: g('--c-doff'), dhi: g('--d-hi'), dlo: g('--d-lo'),
      ph: [g('--c-L1'), g('--c-L2'), g('--c-L3')]
    };
  }

  // local -> world affine matrix [a, b, c, d, e, f] (x' = a x + c y + e, y' = b x + d y + f)
  function localMatrix(c) {
    const [a, b, cc, d] = C.matrix(c);
    return [a, b, cc, d, c.x, c.y];
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.w = 0; this.h = 0;
  }

  Renderer.prototype.resize = function () {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
  };

  /* A pen drawing a symbol in the component's local frame */
  function makePen(R, comp, view, color0, lwPx) {
    let color = color0;
    const ctx = R.ctx, dpr = R.dpr, s = view.scale;
    const m = localMatrix(comp);
    const setLocal = () => ctx.setTransform(dpr * s * m[0], dpr * s * m[1], dpr * s * m[2], dpr * s * m[3], dpr * (s * m[4] + view.ox), dpr * (s * m[5] + view.oy));
    const screen = (lx, ly) => {
      const wx = m[0] * lx + m[2] * ly + m[4], wy = m[1] * lx + m[3] * ly + m[5];
      return [wx * s + view.ox, wy * s + view.oy];
    };
    const lw = lwPx / s;
    const P = {
      supplies: !!R.showSupplies, muted: col.muted, hi: col.dhi, lo: col.dlo, s, fmtV: (v) => (v > 0 ? '+' : '') + U.format(v, 'V', { digits: 3, trim: true }),
      // temporary colour (LED light, RGB channels); `force` keeps it also on a selected or ghost symbol
      tint(c, force) { color = c && (force || color0 === col.fg) ? c : color0; },
      line(pts, k) {   // (k: a fraction of the normal line width)
        setLocal(); ctx.strokeStyle = color; ctx.lineWidth = lw * (k || 1); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      },
      thick(pts) {
        setLocal(); ctx.strokeStyle = color; ctx.lineWidth = lw * 2.2; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.stroke();
      },
      // fill: true (pen colour) or a CSS colour; fillAlpha: opacity of the fill only
      poly(pts, fill, fillAlpha) {
        setLocal(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round';
        ctx.fillStyle = typeof fill === 'string' ? fill : color;
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        if (fill) { ctx.globalAlpha = fillAlpha == null ? 1 : fillAlpha; ctx.fill(); ctx.globalAlpha = 1; }
        ctx.stroke();
      },
      circle(x, y, r, fill, fillAlpha) {
        setLocal(); ctx.strokeStyle = color; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
        if (fill) { ctx.fillStyle = typeof fill === 'string' ? fill : color; ctx.globalAlpha = fillAlpha == null ? 1 : fillAlpha; ctx.fill(); ctx.globalAlpha = 1; }
        ctx.stroke();
      },
      head(x1, y1, x2, y2, size) { // filled arrow head at (x2, y2) pointing from (x1, y1)
        setLocal(); ctx.fillStyle = color;
        const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
        ctx.beginPath(); ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - ux * size - uy * size * 0.5, y2 - uy * size + ux * size * 0.5);
        ctx.lineTo(x2 - ux * size + uy * size * 0.5, y2 - uy * size - ux * size * 0.5);
        ctx.closePath(); ctx.fill();
      },
      arrow(x1, y1, x2, y2, size) {
        const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
        P.line([[x1, y1], [x2 - dx / L * size * 0.8, y2 - dy / L * size * 0.8]]);
        P.head(x1, y1, x2, y2, size);
      },
      plus(x, y, size) {
        const [sx, sy] = screen(x, y), h = size * s / 2;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, lwPx * 0.9); ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(sx - h, sy); ctx.lineTo(sx + h, sy); ctx.moveTo(sx, sy - h); ctx.lineTo(sx, sy + h); ctx.stroke();
      },
      minus(x, y, size) {
        const [sx, sy] = screen(x, y), h = size * s / 2;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, lwPx * 0.9); ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(sx - h, sy); ctx.lineTo(sx + h, sy); ctx.stroke();
      },
      // a label just past (x, y) going away along the local direction (dx, dy), upright and aligned on screen so
      // that it never overlaps what it labels, whatever the rotation
      textOut(x, y, dx, dy, str, size) {
        const [sx, sy] = screen(x, y), [ex, ey] = screen(x + dx, y + dy);
        const ux = ex - sx, uy = ey - sy;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = color;
        ctx.font = `600 ${Math.max(9, Math.min(12, size * s))}px ui-sans-serif, system-ui, sans-serif`;
        if (Math.abs(uy) >= Math.abs(ux)) { ctx.textAlign = 'center'; ctx.textBaseline = uy < 0 ? 'bottom' : 'top'; }
        else { ctx.textAlign = ux < 0 ? 'right' : 'left'; ctx.textBaseline = 'middle'; }
        ctx.fillText(str, sx, sy);
      },
      text(x, y, str, size) {
        const [sx, sy] = screen(x, y);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = color;
        ctx.font = `600 ${Math.max(7, size * s)}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(str, sx, sy + 0.5);
      },
      /* rows of readings in the local box (x0, y0)–(x1, y1), upright on screen whatever the rotation: a label on the
       * left, its value on the right (mono). false when the box is too small on screen to be read */
      readout(x0, y0, x1, y1, o) {
        const cs = [screen(x0, y0), screen(x1, y0), screen(x1, y1), screen(x0, y1)];
        const L = Math.min(...cs.map(p => p[0])), R0 = Math.max(...cs.map(p => p[0])), Tp = Math.min(...cs.map(p => p[1])), B = Math.max(...cs.map(p => p[1]));
        const pad = Math.max(2, (R0 - L) * 0.05), w = R0 - L - 2 * pad, h = B - Tp - 2 * pad;
        const n = (o.rows ? o.rows.length : 1) + (o.head ? 1 : 0);
        let fs = Math.min(h / (n * 1.2), w / 9.5, 13);
        if (o.msg) fs = Math.min(h / 2.4, w / Math.max(6, o.msg.length * 0.62), 13);
        if (fs < 6.5) return false;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textBaseline = 'middle';
        if (o.msg) {
          ctx.fillStyle = col.muted; ctx.textAlign = 'center'; ctx.font = `600 ${fs * 1.3}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.fillText('– – –', (L + R0) / 2, (Tp + B) / 2 - fs * 0.75);
          ctx.font = `600 ${fs}px ui-sans-serif, system-ui, sans-serif`; ctx.fillText(o.msg, (L + R0) / 2, (Tp + B) / 2 + fs * 0.8);
          return true;
        }
        const lh = Math.min(fs * 1.5, h / n), top = Tp + pad + (h - lh * n) / 2 + lh / 2;
        let k = 0;
        if (o.head) {
          ctx.fillStyle = col.muted; ctx.textAlign = 'left'; ctx.font = `600 ${fs * 0.9}px ui-sans-serif, system-ui, sans-serif`;
          ctx.fillText(o.head, L + pad, top);
          if (o.warn) { ctx.fillStyle = col.err; ctx.textAlign = 'right'; ctx.fillText('⚠', R0 - pad, top); }
          k = 1;
        }
        for (const [lab, val, c] of o.rows) {
          const y = top + lh * k++;
          ctx.fillStyle = col.muted; ctx.textAlign = 'left'; ctx.font = `600 ${fs}px ui-sans-serif, system-ui, sans-serif`; ctx.fillText(lab, L + pad, y);
          ctx.fillStyle = c || color; ctx.textAlign = 'right'; ctx.font = `500 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`; ctx.fillText(val, R0 - pad, y);
        }
        return true;
      },
      // two short lines, one over the other, centred on (x, y): upright on screen whatever the rotation
      stack(x, y, top, bottom, size, size2) {
        const [sx, sy] = screen(x, y), a = Math.max(7, size * s), b = Math.max(7, size2 * s);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `600 ${a}px ui-sans-serif, system-ui, sans-serif`; ctx.fillText(top, sx, sy - b * 0.55 + 0.5);
        ctx.font = `600 ${b}px ui-sans-serif, system-ui, sans-serif`; ctx.fillText(bottom, sx, sy + a * 0.55 + 0.5);
      }
    };
    return P;
  }

  function drawSymbol(R, comp, view, color, style, lwPx, lit) {
    const P = makePen(R, comp, view, color, lwPx);
    P.lit = lit;   // brightness of the RGB LED channels (0..1), when solved
    C.SYM[comp.type](P, comp, style !== 'iec');
    // (in diagonal: the leads go on to the terminals, at ±2√2 along the axis)
    if (comp.diag) { const e = 2 * Math.SQRT2; P.line([[-e, 0], [-2, 0]]); P.line([[2, 0], [e, 0]]); }
  }

  /* what the screen of an analyser shows: the totals it reads (single-phase: also V and I), or that it is not
   * wired; warn: something about its wiring is wrong (the panel says what) */
  function anScreen(m, fmt, tr) {
    const tx = (k) => (tr ? tr(k) : k);
    if (!m || !m.mode) return { msg: tx('an_mode_none') };
    const T = m.total, pf = (x) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(3).replace('.', U.isComma() ? ',' : '.');
    const rows = [];
    rows.push(['P', fmt(T.P, 'W'), col.pabs], ['Q', fmt(T.Q, 'var')], ['S', fmt(T.S, 'VA')], [tx('an_PF'), T.S > 0 ? pf(T.PF) : '—']);
    const warn = m.clamps.some(q => !q.on || q.dup) || (m.mode === '1' ? !m.has[m.k] : !m.has.every(Boolean));
    return { rows, head: m.mode === '1' ? 'L' + (m.k + 1) + '–N' : m.mode === '3N' ? '3~ + N' : '3~', warn };
  }

  const DIODES = new Set(['diode', 'zener', 'schottky']);
  /* the colour of a component's state with the flow on (null: not one of these). A traffic light by what the
   * device does, not by the name of its region ("saturation" means opposite things for a BJT and a MOSFET):
   *   green  fully on, a closed switch: diode on / in breakdown, BJT saturation, MOSFET ohmic (or on, switch model),
   *          op-amp linear (the virtual short holds)
   *   amber  in between, controlled: BJT active, MOSFET saturation (current sources: they amplify);
   *          op-amp saturated at ±Vsat (out of its linear range: no virtual short)
   *   red    off, an open switch: diode off, BJT / MOSFET cut-off */
  function stateColor(c, r, flow) {
    if (DIODES.has(c.type)) return diodeColor(r, flow);
    if (c.type === 'bjt') return r.state === 'sat' ? col.don : r.state === 'act' ? col.dmid : r.state === 'off' ? col.doff : null;
    if (c.type === 'mosfet') return r.state === 'ohm' ? col.don : r.state === 'sat' ? col.dmid : r.state === 'off' ? col.doff : null;
    if (c.type === 'opamp') return r.state === 'sp' || r.state === 'sn' ? col.dmid : col.don;
    return null;
  }
  // the colour of a diode with the flow on. Ideal and V_γ models: their state (on, breakdown: green; off: red-orange).
  // Exact (Shockley) model: no on / off, the current grows exponentially; the colour goes from red-orange to green
  // as its current goes from 1/10000 to 1/100 of the largest current of the circuit (the one the flow dots are
  // scaled to), never green below 100 nA: a diode the dots go through looks on, a leaking one off
  function diodeColor(r, flow) {
    if (r.state != null) return r.state === 'off' ? col.doff : col.don;
    const a = Math.abs(r.i || 0), imax = (flow && flow.imax) || 1e-5;
    if (a < 1e-7) return col.doff;
    const k = Math.max(0, Math.min(1, (Math.log10(a / imax) + 4) / 2));
    return mixHex(col.doff, col.don, k);
  }
  function mixHex(a, b, k) {
    const p = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [0, 2, 4].map(j => parseInt(h.slice(j, j + 2), 16)); };
    const x = p(a), y = p(b);
    if (x.some(isNaN) || y.some(isNaN)) return k < 0.5 ? a : b;
    return 'rgb(' + x.map((v, j) => Math.round(v + (y[j] - v) * k)).join(',') + ')';
  }

  /* ---------- label layout ---------- */
  const HALF = { switch: 1.0, button: 1.1, resistor: 0.4, capacitor: 0.7, inductor: 0.42, vsource: 0.9, isource: 0.9, acv: 0.9, ammeter: 0.9, voltmeter: 0.9, depv: 0.95, depi: 0.95, isense: 0.5, vsense: 0.5, diode: 0.6, lamp: 0.95, schottky: 0.6, zener: 0.6, led: 0.6 };

  // drawn extent of a few symbols beyond HALF, on the local −y (up) and +y (down) sides
  const SIDE_EXT = { lamp: (c) => (c.props.look === 'lamp_bulb' ? [2.1, 0.45] : null), button: [1.6, 0.75], switch: (c) => [1.05, C.driven(c) ? 1.0 : 0.3], isense: [0.98, 0.55], vsense: [0.68, 0.55] };
  function worldDir(comp, dx, dy) {
    const m = localMatrix(comp);
    return [m[0] * dx + m[2] * dy, m[1] * dx + m[3] * dy];
  }

  // lines: [{text, color, bold, mono, box}]
  function drawBlock(R, view, wx, wy, dir, lines, fontPx) {
    if (!lines.length) return;
    const ctx = R.ctx, dpr = R.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = wx * view.scale + view.ox, sy = wy * view.scale + view.oy;
    const lh = fontPx * 1.22;
    const H = lh * lines.length;
    let align, top;
    if (!dir[0] && !dir[1]) { align = 'center'; top = sy - H / 2; }
    else if (Math.abs(dir[0]) > Math.abs(dir[1])) { align = dir[0] > 0 ? 'left' : 'right'; top = sy - H / 2; }
    else { align = 'center'; top = dir[1] < 0 ? sy - H : sy; }
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    lines.forEach((ln, i) => {
      const y = top + lh * (i + 0.5);
      ctx.font = `${ln.bold ? 700 : 500} ${fontPx}px ${ln.mono ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : 'ui-sans-serif, system-ui, sans-serif'}`;
      if (ln.box) {
        const w = ctx.measureText(ln.text).width + 8;
        let x0 = align === 'left' ? sx - 2 : align === 'right' ? sx - w + 2 : sx - w / 2;
        ctx.fillStyle = col.meterBg; ctx.strokeStyle = ln.color || col.fg; ctx.lineWidth = 1;
        roundRect(ctx, x0, y - lh / 2 + 1, w, lh - 2, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col.meterFg;
        ctx.fillText(ln.text, align === 'left' ? sx + 2 : align === 'right' ? sx - 2 : sx, y + 0.5);
        return;
      }
      if (ln.hl) {
        // the value being changed: bold, in the accent colour, on a glowing pill (a halo that is seen at once)
        ctx.font = `700 ${fontPx}px ${ln.mono ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : 'ui-sans-serif, system-ui, sans-serif'}`;
        const w = ctx.measureText(ln.text).width, px = Math.max(4, fontPx * 0.45), ph = lh + 2;
        const x0 = (align === 'left' ? sx : align === 'right' ? sx - w : sx - w / 2) - px;
        ctx.save();
        ctx.shadowColor = col.accent; ctx.shadowBlur = Math.max(10, fontPx * 1.1);
        ctx.globalAlpha = 0.22; ctx.fillStyle = col.accent;
        roundRect(ctx, x0, y - ph / 2, w + 2 * px, ph, ph / 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.globalAlpha = 0.85; ctx.strokeStyle = col.accent; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
        ctx.fillStyle = col.accent; ctx.fillText(ln.text, sx, y + 0.5);
        return;
      }
      // halo for legibility over wires
      ctx.lineWidth = 3; ctx.strokeStyle = col.bg; ctx.lineJoin = 'round';
      ctx.strokeText(ln.text, sx, y + 0.5);
      ctx.fillStyle = ln.color || col.fg;
      ctx.fillText(ln.text, sx, y + 0.5);
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function arrowScreen(R, view, x1, y1, x2, y2, color, px) {
    const ctx = R.ctx, dpr = R.dpr, s = view.scale;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const a = [x1 * s + view.ox, y1 * s + view.oy], b = [x2 * s + view.ox, y2 * s + view.oy];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const hs = Math.max(6, Math.min(10, s * 0.38));
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = px; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0] - ux * hs * 0.7, b[1] - uy * hs * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b[0], b[1]);
    ctx.lineTo(b[0] - ux * hs - uy * hs * 0.45, b[1] - uy * hs + ux * hs * 0.45);
    ctx.lineTo(b[0] - ux * hs + uy * hs * 0.45, b[1] - uy * hs - ux * hs * 0.45);
    ctx.closePath(); ctx.fill();
  }

  function signGlyph(R, view, wx, wy, plus, color, px) {
    const ctx = R.ctx, dpr = R.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = wx * view.scale + view.ox, sy = wy * view.scale + view.oy, h = px / 2;
    ctx.lineWidth = 3.2; ctx.strokeStyle = col.bg; ctx.lineCap = 'butt';
    const path = () => { ctx.beginPath(); ctx.moveTo(sx - h, sy); ctx.lineTo(sx + h, sy); if (plus) { ctx.moveTo(sx, sy - h); ctx.lineTo(sx, sy + h); } };
    path(); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.strokeStyle = color; path(); ctx.stroke();
  }

  /* ---------- main draw ---------- */
  Renderer.prototype.draw = function (S) {
    const ctx = this.ctx, dpr = this.dpr, view = S.view, s = view.scale;
    const st = S.settings, res = S.result && S.result.ok ? S.result : null;
    const fmt = (v, u) => U.format(v, u, { digits: st.digits });
    this.showSupplies = st.opSupplies !== false;
    this.hits = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = col.bg;
    ctx.fillRect(0, 0, this.w, this.h);

    // grid
    if (st.grid && s >= 7) {
      const x0 = Math.floor(-view.ox / s), x1 = Math.ceil((this.w - view.ox) / s);
      const y0 = Math.floor(-view.oy / s), y1 = Math.ceil((this.h - view.oy) / s);
      const step = s < 14 ? 2 : 1;
      ctx.fillStyle = col.grid;
      const r = Math.max(1.5, Math.min(2.6, s * step * 0.1));      // (all alike, as the dots of Bloquitos)
      for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) {
        for (let y = Math.floor(y0 / step) * step; y <= y1; y += step) {
          ctx.fillRect(x * s + view.ox - r / 2, y * s + view.oy - r / 2, r, r);
        }
      }
    }

    const lw = Math.max(1.4, Math.min(3, s * 0.1));
    const net = S.net;
    const dig = S.dig && S.dig.model && net ? S.dig.model : null;
    // voltage colouring of the wires
    let vmax = 0;
    // (NaN: a node of a part of the circuit that has no steady state, shown without a value)
    if (res) for (const v of res.v) if (isFinite(v)) vmax = Math.max(vmax, Math.abs(v));
    const voltColor = (node) => {
      if (!res || !st.colorV || vmax < 1e-9 || !isFinite(res.v[node])) return col.wire;
      const v = res.v[node] / vmax;
      return mix(col.wire, v >= 0 ? col.vpos : col.vneg, Math.min(1, Math.abs(v)));
    };

    // wires
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * view.ox, dpr * view.oy);
    ctx.lineCap = 'round';
    // the side of the cut A–B that the Thévenin looks into: its wires and components drawn in the colour of the port
    const side = S.port && S.port.side;
    for (const w of S.circuit.wires) {
      const selected = S.sel.has(w.id);
      const node = net && net.wireNode.get(w.id);
      // hovering a wire (or the tag of a node) lights up every wire of that node
      const hov = S.hover && (S.hover.id === w.id || (S.hover.node != null && node === S.hover.node));
      const hiNode = S.hiNode != null && node === S.hiNode;
      if (selected || hov || hiNode) {
        ctx.strokeStyle = selected ? col.sel : hiNode ? col.port : col.hover; ctx.globalAlpha = selected ? 0.35 : 0.3; ctx.lineWidth = (lw + 7) / s;
        ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke(); ctx.globalAlpha = 1;
      }
      // digital sheet: one bit in the colour of its value, a bus thick, a width that does not match in red
      const dn = dig && dig.netOf(node);
      ctx.strokeStyle = selected ? col.sel : !dig ? voltColor(node) : !dn || !dn.drv ? col.muted : dn.bad ? col.err : dn.w > 1 ? col.wire : dn.val ? col.dhi : col.dlo;
      ctx.lineWidth = (dn && dn.w > 1 ? lw * 2.3 : lw) / s;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
    }
    if (side) {
      ctx.strokeStyle = col.port; ctx.lineWidth = lw / s;
      for (const w of side.wires) { ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke(); }
    }

    // light of the LEDs, under the symbols
    if (res) this.drawGlow(S, res);
    // components
    for (const c of S.circuit.comps) {
      const selected = S.sel.has(c.id);
      const hov = S.hover && S.hover.id === c.id;
      const bad = S.badIds && S.badIds.has(c.id);
      // components of the step of the R_eq reduction being looked at
      const hl = S.overlay && S.overlay.hl && S.overlay.hl.has(c.id);
      const onSide = side && side.comps.has(c.id) && c.type !== 'ground';
      if (selected || hov || bad || hl) {
        const b = C.boxOf(c);
        const m = localMatrix(c);
        ctx.setTransform(dpr * s * m[0], dpr * s * m[1], dpr * s * m[2], dpr * s * m[3], dpr * (s * m[4] + view.ox), dpr * (s * m[5] + view.oy));
        ctx.fillStyle = bad ? col.err : hl ? col.port : selected ? col.sel : col.hover;
        ctx.globalAlpha = bad ? 0.16 : hl ? 0.22 : selected ? 0.14 : 0.1;
        roundRect(ctx, b[0] - 0.15, b[1] - 0.15, b[2] - b[0] + 0.3, b[3] - b[1] + 0.3, 0.35); ctx.fill();
        ctx.globalAlpha = 1;
      }
      let lit;
      if (c.type === 'rgbled' && res && res.el[c.id] && res.el[c.id].ch) lit = res.el[c.id].ch.map(q => Math.max(0, Math.min(1, q.i / c.props.Imax)));
      if (c.type === 'led') lit = [res && res.el[c.id] ? Math.max(0, Math.min(1, res.el[c.id].i / c.props.Imax)) : 0];
      if (c.type === 'lamp') { const ls = C.lampState(c, res && res.el[c.id]); lit = ls ? [ls.b, ls.state === 'hot'] : [0, false]; }
      // (the analyser: its readings on its own screen)
      if (c.type === 'analyzer' && S.pw) lit = anScreen(S.pw.meters && S.pw.meters[c.id], fmt, S.tr);
      // with the flow on, diodes, transistors and op-amps show their state (a traffic light, stateColor)
      let fg = col.fg;
      // (an electrotechnics sheet: always, a diode conducts or not at the instant t of the period shown)
      if ((st.animate || (S.pw && C.isDiode(c))) && res && res.ok && res.el[c.id]) fg = stateColor(c, res.el[c.id], S.flow) || col.fg;
      // (a switch worked by a voltage: drawn as the solution shown has it, closed or open)
      if (C.vdriven(c)) { const r = res && res.ok && (c.type === 'spdt' ? res.el[c.id + '#a'] : res.el[c.id]); C.vsw.set(c.id, !!(r && r.state === 'on')); }
      drawSymbol(this, c, view, hl || (onSide && !selected) ? col.port : selected ? col.sel : bad ? col.err : fg, st.style, lw, lit);
    }

    // a dependent source and its sensor: a dashed link while one of them is selected or hovered
    for (const c of S.circuit.comps) {
      if (!C.isDep(c) && !C.vdriven(c)) continue;
      const m = C.isDep(c) ? C.ctrlOf(c, S.circuit) : C.vctrlOf(c, S.circuit);
      if (!m) continue;
      const on = (id) => S.sel.has(id) || (S.hover && S.hover.id === id);
      if (!on(c.id) && !on(m.id)) continue;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const ax = c.x * s + view.ox, ay = c.y * s + view.oy, bx = m.x * s + view.ox, by = m.y * s + view.oy;
      ctx.strokeStyle = col.sel; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.85; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.setLineDash([]);
      const other = on(c.id) ? m : c, b = C.bounds(other);
      ctx.globalAlpha = 0.14; ctx.fillStyle = col.sel;
      ctx.fillRect((b[0] - 0.15) * s + view.ox, (b[1] - 0.15) * s + view.oy, (b[2] - b[0] + 0.3) * s, (b[3] - b[1] + 0.3) * s);
      ctx.globalAlpha = 1;
    }

    // junction dots and open terminals
    if (net) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const jr = Math.max(2.6, s * 0.17);
      for (const [x, y] of net.junctions) {
        ctx.fillStyle = col.wire;
        ctx.beginPath(); ctx.arc(x * s + view.ox, y * s + view.oy, jr, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.strokeStyle = col.muted; ctx.lineWidth = 1.3;
      for (const [x, y] of net.openTerms) {
        ctx.beginPath(); ctx.arc(x * s + view.ox, y * s + view.oy, Math.max(2.5, s * 0.16), 0, 2 * Math.PI); ctx.stroke();
      }
    }

    // current flow dots
    if (st.animate && res && S.flow) this.drawFlow(S);


    // labels and results
    const fontPx = S.fontPx || Math.max(10, Math.min(15, s * 0.6));
    this.drawAllLabels(S, res, fmt, fontPx);
    // current in the wires: the selected / hovered wire, or every wire when asked
    if (res && S.wireCur && (st.showI || st.showWireI)) this.drawWireCurrents(S, fmt);

    // node voltage tags (their boxes are kept: the pointer over a tag shows its node, even over a component)
    this.nodeTags = []; this.probeTags = [];
    if (dig) this.drawDigital(S, dig, fontPx);
    if (res && st.showNodes && net && !dig && !S.pw) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `600 ${fontPx - 1}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      for (const nd of net.nodes) {
        if (!nd.best || nd.id === 0) continue;
        const txt = nd.name + ' = ' + fmt(res.v[nd.id], 'V');
        const sx = nd.best.x * s + view.ox + 5, sy = nd.best.y * s + view.oy - 5 - fontPx * 0.6;
        const w = ctx.measureText(txt).width + 8, h = fontPx + 4;
        ctx.fillStyle = col.tagBg; ctx.strokeStyle = voltColorTag(res.v[nd.id], vmax); ctx.lineWidth = 1.2;
        roundRect(ctx, sx, sy - h / 2, w, h, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col.fg; ctx.fillText(txt, sx + 4, sy + 0.5);
        this.nodeTags.push({ node: nd.id, r: [sx, sy - h / 2, sx + w, sy + h / 2] });
      }
    }

    // named nodes drawn as a flag (the output Vs of a quiz circuit): the name only, so that a question can
    // refer to it while the values are hidden; with the node tags on (and values shown) the tag already says it
    const named = (S.circuit.nodeNames || []).filter(nn => nn.tag);
    if (named.length && !dig && !(res && st.showNodes)) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      for (const nn of named) {
        const sx = nn.x * s + view.ox, sy = nn.y * s + view.oy;
        const w = Math.max(fontPx + 6, ctx.measureText(nn.name).width + 12), h = fontPx + 7;
        const fx = sx + 7, fy = sy - 9 - h;
        ctx.strokeStyle = col.accent; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(fx + 3, fy + h); ctx.stroke();
        ctx.fillStyle = col.bg; ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = col.accent; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 2 * Math.PI); ctx.fill();
        roundRect(ctx, fx, fy, w, h, 5); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(nn.name, fx + w / 2, fy + h / 2 + 0.5);
        const nd = net && net.nodeOf(nn.x, nn.y);
        if (nd != null) this.nodeTags.push({ node: nd, r: [fx, fy, fx + w, fy + h] });
      }
    }

    // DC sweep probes: the nodes whose voltage is plotted, a dot and a flag with the name of the node, in the
    // colour of the curve
    if (S.probes && S.probes.length) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      for (const pr of S.probes) {
        const sx = pr.pt[0] * s + view.ox, sy = pr.pt[1] * s + view.oy;
        if (pr.dir) { this.drawCurrentProbe(pr, sx, sy, fontPx, col); continue; }   // (and this.probeTags)
        const w = Math.max(fontPx + 6, ctx.measureText(pr.name).width + 10), h = fontPx + 6;
        const fx = sx + 7, fy = sy - 9 - h;
        ctx.strokeStyle = pr.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(fx + 3, fy + h); ctx.stroke();
        ctx.fillStyle = col.bg; ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = pr.color; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 2 * Math.PI); ctx.fill();
        roundRect(ctx, fx, fy, w, h, 5); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(pr.name, fx + w / 2, fy + h / 2 + 0.5);
        const pn = net && net.nodeOf(pr.pt[0], pr.pt[1]);
        if (pn != null) this.nodeTags.push({ node: pn, r: [fx, fy, fx + w, fy + h] });
      }
    }

    // Thevenin port; the wire pieces cut away from the side looked into are shown dashed
    if (S.port && S.port.cut) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'butt';
      for (const pc of S.port.cut) {
        const x1 = pc.a[0] * s + view.ox, y1 = pc.a[1] * s + view.oy, x2 = pc.b[0] * s + view.ox, y2 = pc.b[1] * s + view.oy;
        ctx.strokeStyle = col.bg; ctx.lineWidth = Math.max(4, s * 0.16); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = col.port; ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.lineCap = 'round';
    }
    if (S.port) {
      [[S.port.a, 'A'], [S.port.b, 'B']].forEach(([p, lab], k) => {
        if (!p) return;
        const sx = p[0] * s + view.ox, sy = p[1] * s + view.oy;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const r = Math.max(9, s * 0.45);
        // the side looked into: an arrow from the mark towards it, beside the wire
        const d = S.port.look && S.port.look[k];
        if (d && (d[0] || d[1])) {
          const nx = -d[1], ny = d[0], off = r * 1.25;   // a little to the side of the wire
          const x1 = sx + d[0] * r * 1.5 + nx * off, y1 = sy + d[1] * r * 1.5 + ny * off;
          const x2 = sx + d[0] * r * 3.4 + nx * off, y2 = sy + d[1] * r * 3.4 + ny * off;
          ctx.strokeStyle = col.port; ctx.fillStyle = col.port; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - d[0] * 6, y2 - d[1] * 6); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - d[0] * 9 + nx * 5.5, y2 - d[1] * 9 + ny * 5.5); ctx.lineTo(x2 - d[0] * 9 - nx * 5.5, y2 - d[1] * 9 - ny * 5.5); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = col.port; ctx.globalAlpha = 0.18;
        ctx.beginPath(); ctx.arc(sx, sy, r * 1.6, 0, 2 * Math.PI); ctx.fill(); ctx.globalAlpha = 1;
        ctx.fillStyle = col.port; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = `700 ${r * 1.1}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lab, sx, sy + 1);
      });
    }

    // overlays: wire preview, ghost, rubber band, snap marker
    const O = S.overlay || {};
    if (O.snap) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sx = O.snap[0] * s + view.ox, sy = O.snap[1] * s + view.oy;
      ctx.strokeStyle = O.snapHot ? col.port : col.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(5, s * 0.3), 0, 2 * Math.PI); ctx.stroke();
    }
    if (O.wirePath && O.wirePath.length > 1) {
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * view.ox, dpr * view.oy);
      ctx.strokeStyle = col.accent; ctx.lineWidth = lw / s; ctx.setLineDash([0.35, 0.25]);
      ctx.beginPath(); ctx.moveTo(O.wirePath[0][0], O.wirePath[0][1]);
      for (let i = 1; i < O.wirePath.length; i++) ctx.lineTo(O.wirePath[i][0], O.wirePath[i][1]);
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (O.ghost) {
      ctx.globalAlpha = 0.55;
      drawSymbol(this, O.ghost, view, col.accent, st.style, lw);
      ctx.globalAlpha = 1;
    }
    if (O.band) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const [x0, y0, x1, y1] = O.band;
      ctx.fillStyle = col.accent; ctx.globalAlpha = 0.1;
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.globalAlpha = 1; ctx.strokeStyle = col.accent; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
      ctx.strokeRect(Math.min(x0, x1) + 0.5, Math.min(y0, y1) + 0.5, Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.setLineDash([]);
    }
  };

  function voltColorTag(v, vmax) {
    if (vmax < 1e-9 || !isFinite(v)) return col.muted;
    return mix(col.muted, v >= 0 ? col.vpos : col.vneg, Math.min(1, Math.abs(v) / vmax));
  }

  function parseColor(c) {
    c = c.trim();
    if (c[0] === '#') {
      if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
      return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    }
    const m = c.match(/\d+(\.\d+)?/g);
    return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  }
  function mix(a, b, t) {
    const A = parseColor(a), B = parseColor(b);
    return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
  }

  /* Label options of a component: each option is a list of text blocks plus extra marks (arrows, signs).
   * The layout keeps, for every component, the option that overlaps the least with what is already drawn. */
  Renderer.prototype.labelOptions = function (S, c, res, fmt) {
    const st = S.settings;
    const T = C.TYPES[c.type];
    const tr = S.tr;
    const r = res ? res.el[c.id] : null;
    const nameLines = [];
    if (st.showNames && c.name) nameLines.push({ text: c.name, bold: true });
    // the value being changed (slider, wheel) is underlined by a halo
    // (a value of several lines, a source that varies: its value, then its frequency)
    if (st.showValues && T.valueText) String(T.valueText(c, (v, u) => U.format(v, u, { digits: 4, trim: true }), tr)).split('\n').filter(Boolean).forEach((text, k) => nameLines.push({ text, color: col.muted, hl: !k && !!(S.overlay && S.overlay.live === c.id) }));
    const opts = [];

    // the blocks of the electrotechnics sheets (three-phase source and loads, motor): the readings of the
    // whole block (line voltage and current, neutral current, P · Q) next to it, away from its terminals
    if (T.block && T.terms.length > 2) {
      const pr = S.pw && S.pw.el[c.id];
      const lines = [];
      if (pr) {
        if (st.showV) lines.push({ text: (pr.three ? 'U ' : 'V ') + fmt(pr.V, 'V'), color: col.volt, mono: true });
        if (st.showI) lines.push({ text: 'I ' + fmt(pr.I, 'A'), color: col.cur, mono: true });
        if (st.showI && pr.IN != null && pr.IN > 1e-3 * Math.max(pr.I, 1e-12)) lines.push({ text: 'I\u2099 ' + fmt(pr.IN, 'A'), color: col.cur, mono: true });
        if (st.showP && pr.S > 0) lines.push({ text: S.pw.pq(pr), color: pr.src ? col.pgen : col.pabs, mono: true });
      }
      const [x0, y0, x1, y1] = T.box, tx = T.terms[0][0], away = tx > (x0 + x1) / 2 ? -1 : 1;
      const at = (lx, ly, dx, dy, ls) => { const p = C.toWorld(c, lx, ly); return { wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines: ls }; };
      const xs = away < 0 ? x0 - 0.35 : x1 + 0.35, mx = (x0 + x1) / 2;
      const all = nameLines.concat(lines);
      opts.push({ blocks: [at(xs, 0, away, 0, all)], marks: [] });
      opts.push({ blocks: [at(mx, y1 + 0.35, 0, 1, all)], marks: [], penalty: 0.5 });
      opts.push({ blocks: [at(mx, y0 - 0.35, 0, -1, all)], marks: [], penalty: 0.5 });
      opts.push({ blocks: [at(mx, y0 - 0.35, 0, -1, nameLines), at(mx, y1 + 0.35, 0, 1, lines)], marks: [], penalty: 1 });
      opts.push({ blocks: [at(xs, y0 + 0.4, away, 0, nameLines), at(xs, y1 - 0.4 - 0.5 * Math.max(0, lines.length - 2), away, 0, lines)], marks: [], penalty: 1 });
      return opts;
    }

    // the analyser: on the circuit only a short reading, the total active power (the rest on its screen, in
    // the panel); a clamp: its name only (its number is on its symbol)
    if (c.type === 'analyzer' || c.type === 'clamp') {
      const m = c.type === 'analyzer' && S.pw && S.pw.meters && S.pw.meters[c.id];
      // (zoomed out too far for its screen to be read: the total active power beside it)
      const lines = m && m.mode && S.view.scale < 12 ? [{ text: (m.mode === '1' ? 'P ' : 'P\u03a3 ') + fmt(m.total.P, 'W'), color: col.pabs, mono: true, box: true }] : [];
      const [x0, y0, x1, y1] = T.box, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const at = (lx, ly, dx, dy, ls) => { const p = C.toWorld(c, lx, ly); return { wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines: ls }; };
      const all = c.type === 'clamp' ? [] : nameLines.concat(lines);
      opts.push({ blocks: [at(mx, y0 - 0.3, 0, -1, all)], marks: [] });
      opts.push({ blocks: [at(x1 + 0.3, my, 1, 0, all)], marks: [], penalty: 0.4 });
      opts.push({ blocks: [at(x0 - 0.3, my, -1, 0, all)], marks: [], penalty: 0.4 });
      if (c.type === 'clamp') opts.push({ blocks: [at(mx, y1 + 0.3, 0, 1, all)], marks: [], penalty: 0.6 });
      return opts;
    }

    if (T.terms.length === 2) {
      const hw = HALF[c.type] || 0.6;
      // the light arrows of a LED stick out on one side: the labels keep clear of them
      const lightDir = c.type === 'led' ? worldDir(c, 0, -1) : null;
      // symbols that stick out more on one side (push button plunger, sensor arrow): their own extent there
      const ext = typeof SIDE_EXT[c.type] === 'function' ? SIDE_EXT[c.type](c) : SIDE_EXT[c.type];
      const up = ext ? worldDir(c, 0, -1) : null;
      const hwSide = (d) => {
        if (lightDir && d[0] * lightDir[0] + d[1] * lightDir[1] > 0.5) return 1.45;
        if (ext) return Math.max(hw, d[0] * up[0] + d[1] * up[1] > 0.5 ? ext[0] : ext[1]);
        return hw;
      };
      const [t0, t1] = C.terminals(c);
      const cx = (t0[0] + t1[0]) / 2, cy = (t0[1] + t1[1]) / 2;
      const horiz = t0[1] === t1[1];
      const ax = (t1[0] - t0[0]) / 4, ay = (t1[1] - t0[1]) / 4;
      // (in diagonal: the two sides across the axis; the text runs level on screen from there)
      const diag = !!c.diag, L0 = Math.hypot(t1[0] - t0[0], t1[1] - t0[1]) || 1;
      const sides = diag ? [[-(t1[1] - t0[1]) / L0, (t1[0] - t0[0]) / L0], [(t1[1] - t0[1]) / L0, -(t1[0] - t0[0]) / L0]] : horiz ? [[0, -1], [0, 1]] : [[1, 0], [-1, 0]];
      const bdir = (d) => (diag ? [d[0] >= 0 ? 1 : -1, 0] : d);
      for (const [nd, gap] of [[sides[0], 0], [sides[1], 0], [sides[0], 0.9], [sides[1], 0.9]]) {
        const rd = [-nd[0], -nd[1]];
        const hwN = hwSide(nd), hwR = hwSide(rd);
        const blocks = [{ wx: cx + nd[0] * (hwN + 0.35 + gap), wy: cy + nd[1] * (hwN + 0.35 + gap), dir: bdir(nd), lines: nameLines }];
        // the strip next to the body where the reference marks and arrows go
        const ex = Math.abs(ax) * 1.9 + Math.abs(rd[0]) * (hwR + 0.95), ey = Math.abs(ay) * 1.9 + Math.abs(rd[1]) * (hwR + 0.95);
        const mx = cx + rd[0] * (hwR + 0.95) / 2, my = cy + rd[1] * (hwR + 0.95) / 2;
        const extra = [[mx - ex / 2 - (rd[0] ? 0 : 0), my - ey / 2, mx + ex / 2, my + ey / 2]];
        const marks = [];
        let rb = null;   // the block of readings (or reference marks) on the side rd
        // (an electrotechnics sheet: RMS values and mean powers, which do not change in the steady state)
        const pr = S.pw && S.pw.el[c.id];
        if (pr || r) {
          const lines = [];
          let off = hwR + 0.35;
          const meter = C.meterKind(c);
          if (pr) {
            const open = S.net && S.net.openTerms.some(t => t[2] === c.id);
            if (meter) lines.push({ text: open ? '—' : meter === 'A' ? fmt(pr.I, 'A') : fmt(pr.V, 'V'), mono: true, box: true, color: meter === 'A' ? col.cur : col.volt });
            else {
              // (an element whose voltage or current is plotted: its reference directions, + − and the arrow)
              if (S.phRefs && S.phRefs.has(c.id) && C.flippable(c)) this.refMarks(S, c, null, rd, hwR, cx, cy, ax, ay, marks, lines, fmt);
              if (st.showV) lines.push({ text: fmt(pr.V, 'V'), color: col.volt, mono: true });
              if (st.showI) lines.push({ text: fmt(pr.I, 'A'), color: col.cur, mono: true });
              if (st.showP && (Math.abs(pr.P) > 1e-9 * pr.S || Math.abs(pr.Q) > 1e-9 * pr.S)) lines.push({ text: S.pw.pq(pr), color: pr.src ? col.pgen : col.pabs, mono: true });
              // (a diode: its state at the instant t, in its colour)
              if (r && C.isDiode(c) && c.props.model !== 'exact' && st.showState) lines.push({ text: tr('state_' + r.state), color: stateColor(c, r, S.flow) || col.muted, bold: true });
            }
          } else if (meter) {
            // a meter with a loose terminal has nothing to measure
            const open = S.net && S.net.openTerms.some(t => t[2] === c.id);
            const txt = open ? '—' : meter === 'A' ? fmt(r.i, 'A') : fmt(r.v, 'V');
            lines.push({ text: txt, mono: true, box: true, color: meter === 'A' ? col.cur : col.volt });
          } else if (!st.realDir) {
            this.refMarks(S, c, r, rd, hwR, cx, cy, ax, ay, marks, lines, fmt);
          } else {
            // (a varying source: its value now, next to its offset ± amplitude)
            const showI = st.showI && (c.type !== 'isource' || C.waving(c)), showV = st.showV && (c.type !== 'vsource' || C.waving(c));
            if (showI) {
              const i = r.i, dirS = i >= 0 ? 1 : -1, o = off;
              if (Math.abs(i) > 1e-12) marks.push(() => arrowScreen(this, S.view, cx + rd[0] * o - ax * 0.65 * dirS, cy + rd[1] * o - ay * 0.65 * dirS, cx + rd[0] * o + ax * 0.65 * dirS, cy + rd[1] * o + ay * 0.65 * dirS, col.cur, 1.8));
              off += 0.5;
            }
            if (showV) {
              const v = r.v, o2 = hwR + 0.35;
              if (Math.abs(v) > 1e-9) marks.push(() => {
                const px = Math.max(7, Math.min(11, S.view.scale * 0.42));
                signGlyph(this, S.view, cx - ax * 1.55 + rd[0] * o2, cy - ay * 1.55 + rd[1] * o2, v > 0, col.volt, px);
                signGlyph(this, S.view, cx + ax * 1.55 + rd[0] * o2, cy + ay * 1.55 + rd[1] * o2, v < 0, col.volt, px);
              });
              lines.push({ text: fmt(Math.abs(v), 'V'), color: col.volt, mono: true });
            }
            if (showI) lines.push({ text: fmt(Math.abs(r.i), 'A'), color: col.cur, mono: true });
            if (st.showP) lines.push({ text: fmt(r.p, 'W'), color: r.p < -1e-15 ? col.pgen : col.pabs, mono: true });
            if (C.isDiode(c) && c.props.model !== 'exact' && st.showState) lines.push({ text: tr('state_' + r.state), color: (st.animate && stateColor(c, r, S.flow)) || col.muted, bold: st.animate });
            if (C.isDep(c) && (r.state === 'sp' || r.state === 'sn')) lines.push({ text: r.state === 'sp' ? 'SAT +' : 'SAT −', color: col.err, bold: true });
            if (c.type === 'lamp' && st.showState) { const ls = C.lampState(c, r); lines.push({ text: tr('lamp_' + ls.state), color: ls.state === 'hot' ? col.err : col.muted, bold: ls.state === 'hot' }); }
          }
          rb = { wx: cx + rd[0] * ((lines.refOff || off) + gap), wy: cy + rd[1] * ((lines.refOff || off) + gap), dir: bdir(rd), lines };
          blocks.push(rb);
        } else if (!st.realDir && C.flippable(c)) {
          const lines = [];
          this.refMarks(S, c, null, rd, hwR, cx, cy, ax, ay, marks, lines, fmt);
          rb = { wx: cx + rd[0] * (lines.refOff + gap), wy: cy + rd[1] * (lines.refOff + gap), dir: bdir(rd), lines };
          blocks.push(rb);
        }
        opts.push({ blocks, marks, extra: marks.length ? extra : [], penalty: gap ? 3 : 0 });
        // (little room: the active and the reactive power each on its line)
        if (!gap && rb && pr && rb.lines.some(l => / · /.test(l.text))) {
          const two = Object.assign({}, rb, { lines: rb.lines.flatMap(l => (/ · /.test(l.text) ? l.text.split(' · ').map(x => Object.assign({}, l, { text: x })) : [l])) });
          opts.push({ blocks: blocks.map(b => (b === rb ? two : b)), marks, extra: marks.length ? extra : [], penalty: 1 });
        }
        // everything on one side (name and value above the readings): for components side by side with
        // little room between them, each one keeps its labels on its outer side
        if (!gap && rb && nameLines.length && rb.lines.length) {
          opts.push({ blocks: [Object.assign({}, rb, { lines: nameLines.concat(rb.lines) })], marks, extra: marks.length ? extra : [], penalty: 1.5 });
        }
      }
      return opts;
    }

    if (c.type === 'opamp') {
      const lines = [];
      if (r) {
        if (st.showV) lines.push({ text: 'Vo ' + fmt(r.vout, 'V'), color: col.volt, mono: true });
        if (st.showI) lines.push({ text: 'Io ' + fmt(r.iout, 'A'), color: col.cur, mono: true });
        if (st.showP) lines.push({ text: 'P ' + fmt(-r.p, 'W'), color: col.pgen, mono: true });
        if (r.state && r.state !== 'lin') lines.push({ text: r.state === 'sp' ? 'SAT +' : 'SAT −', color: st.animate ? col.dmid : col.err, bold: true });
      }
      const marks = [];
      if (r && st.showI && (!st.realDir || Math.abs(r.iout) > 1e-12)) marks.push(() => {
        const a = C.toWorld(c, 2.05, 0.45), b = C.toWorld(c, 2.95, 0.45);
        if (!st.realDir || r.iout > 0) arrowScreen(this, S.view, a[0], a[1], b[0], b[1], col.cur, 1.8);
        else arrowScreen(this, S.view, b[0], b[1], a[0], a[1], col.cur, 1.8);
      });
      const blk = (lx, ly, dx, dy, lines) => { const p = C.toWorld(c, lx, ly); return { wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines }; };
      const names = [blk(-1.2, -2.25, 0, -1, nameLines), blk(-1.2, 2.25, 0, 1, nameLines), blk(1.2, -1.35, 0, -1, nameLines)];
      // (with the supply stubs drawn, the readings also fit between the stub and the output, left-aligned)
      const sup = this.showSupplies;
      const results = [blk(1.6, 1.1, 0, 1, lines), blk(1.6, -1.1, 0, -1, lines), blk(3.3, 0.4, 1, 0, lines), blk(-0.6, 2.3, 0, 1, lines), blk(-0.6, -2.3, 0, -1, lines)]
        .concat(sup ? [blk(0.25, -1.55, 1, 0, lines), blk(0.25, 1.55, 1, 0, lines)] : []);
      // the voltage of each input (to ground), written next to its own pin, outside the triangle: above the
      // upper lead, below the lower one (equal while the op-amp is linear: the virtual short)
      const ins = r && st.showV ? [blk(-2.15, -1.2, -1, 0, [{ text: fmt(r.vm, 'V'), color: col.volt, mono: true }]), blk(-2.15, 1.2, -1, 0, [{ text: fmt(r.vp, 'V'), color: col.volt, mono: true }])] : [];
      // (the blocks are placed above / below the lead: lifted off it by half a line)
      for (const b of ins) { const off = worldDir(c, 0, Math.sign(b === ins[0] ? -1 : 1) * 0.28); b.wx += off[0]; b.wy += off[1]; }
      names.forEach((nb, i) => results.forEach((rb, j) => {
        if ((i === 0 && j === 4) || (i === 1 && j === 3) || (i === 2 && j === 1)) return;
        opts.push({ blocks: [nb, rb].concat(ins), marks, penalty: (i + j) * 0.3 });
      }));
      return opts;
    }

    if (c.type === 'pot') {
      const lines = nameLines.slice();
      if (r) {
        for (const [lab, q] of [['AW', r.aw], ['WB', r.wb]]) {
          const parts = [];
          if (st.showV) parts.push(fmt(q.v, 'V'));
          if (st.showI) parts.push(fmt(q.i, 'A'));
          if (parts.length) lines.push({ text: lab + ' ' + parts.join(' '), color: st.showV ? col.volt : col.cur, mono: true });
        }
        if (st.showP) lines.push({ text: 'P ' + fmt(r.p, 'W'), color: col.pabs, mono: true });
      }
      for (const [lx, ly, dx, dy] of [[0, c.props.ctl === 'knob' ? 1.85 : 0.95, 0, 1], [-2.3, -0.4, -1, 0], [2.3, -0.4, 1, 0], [1.4, -1.6, 1, 0]]) {
        const p = C.toWorld(c, lx, ly);
        opts.push({ blocks: [{ wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines }], marks: [] });
      }
      return opts;
    }

    if (c.type === 'rgbled') {
      const lines = nameLines.slice();
      if (r) {
        ['R', 'G', 'B'].forEach((n, k) => {
          const q = r.ch[k];
          const parts = [];
          if (st.showI) parts.push(fmt(q.i, 'A'));
          if (st.showV) parts.push(fmt(q.v, 'V'));
          if (parts.length) lines.push({ text: n + ' ' + parts.join(' '), color: st.showI ? col.cur : col.volt, mono: true });
        });
        if (st.showP) lines.push({ text: 'P ' + fmt(r.p, 'W'), color: col.pabs, mono: true });
      }
      for (const [lx, ly, dx, dy] of [[0.2, -2.6, 0, -1], [0.2, 2.6, 0, 1], [3.3, 0.6, 1, 0]]) {
        const p = C.toWorld(c, lx, ly);
        opts.push({ blocks: [{ wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines }], marks: [] });
      }
      return opts;
    }

    if (c.type === 'mosfet') {
      const lines = nameLines.slice(), pm = c.props.pol === 'pmos';
      if (r) {
        if (st.showI) lines.push({ text: 'ID ' + fmt(r.id, 'A'), color: col.cur, mono: true });
        if (st.showV) {
          lines.push({ text: (pm ? 'VSG ' : 'VGS ') + fmt(r.vgs, 'V'), color: col.volt, mono: true });
          lines.push({ text: (pm ? 'VSD ' : 'VDS ') + fmt(r.vds, 'V'), color: col.volt, mono: true });
        }
        if (st.showP) lines.push({ text: 'P ' + fmt(r.p, 'W'), color: col.pabs, mono: true });
        lines.push({ text: tr('mos_' + r.state), color: (st.animate && stateColor(c, r, S.flow)) || (r.state === 'off' ? col.err : col.muted), bold: true });
      }
      const marks = [];
      if (r && st.showI) marks.push(() => {
        const arr = (l1, l2, positive) => {
          const a = C.toWorld(c, l1[0], l1[1]), b = C.toWorld(c, l2[0], l2[1]);
          if (positive) arrowScreen(this, S.view, a[0], a[1], b[0], b[1], col.cur, 1.6);
          else arrowScreen(this, S.view, b[0], b[1], a[0], a[1], col.cur, 1.6);
        };
        // I_D: into the drain and out of the source (N), the other way (P); the value carries the sign
        const real = !!st.realDir;
        if (!real || Math.abs(r.id) > 1e-12) {
          const fw = real ? (r.id > 0) !== pm : !pm;
          arr([1.35, -1.95], [1.35, -1.25], fw);
          arr([1.35, 1.25], [1.35, 1.95], fw);
        }
      });
      for (const [lx, ly, dx, dy] of [[2.0, 0, 1, 0], [-1.2, -1.0, -1, 0], [-1.2, 1.0, -1, 0]]) {
        const p = C.toWorld(c, lx, ly);
        opts.push({ blocks: [{ wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines }], marks });
      }
      return opts;
    }

    if (c.type === 'bjt') {
      const lines = nameLines.slice();
      if (r) {
        if (st.showI) {
          lines.push({ text: 'IC ' + fmt(r.ic, 'A'), color: col.cur, mono: true });
          lines.push({ text: 'IB ' + fmt(r.ib, 'A'), color: col.cur, mono: true });
        }
        if (st.showV) lines.push({ text: (c.props.pol === 'pnp' ? 'VEC ' : 'VCE ') + fmt(r.vce, 'V'), color: col.volt, mono: true });
        if (st.showP) lines.push({ text: 'P ' + fmt(r.p, 'W'), color: col.pabs, mono: true });
        lines.push({ text: tr('region_' + r.state), color: (st.animate && stateColor(c, r, S.flow)) || (r.state === 'act' ? col.muted : col.err), bold: r.state !== 'act' || st.animate });
      }
      const marks = [];
      if (r && st.showI) marks.push(() => {
        const pnp = c.props.pol === 'pnp';
        const arr = (l1, l2, positive) => {
          const a = C.toWorld(c, l1[0], l1[1]), b = C.toWorld(c, l2[0], l2[1]);
          if (positive) arrowScreen(this, S.view, a[0], a[1], b[0], b[1], col.cur, 1.6);
          else arrowScreen(this, S.view, b[0], b[1], a[0], a[1], col.cur, 1.6);
        };
        // reference mode: arrows in the normal directions of the device, the values carry the sign
        const real = !!st.realDir;
        if (!real || Math.abs(r.ib) > 1e-12) arr([-1.85, -0.35], [-1.05, -0.35], real ? (r.ib > 0) !== pnp : !pnp);
        if (!real || Math.abs(r.ic) > 1e-12) arr([1.35, -1.95], [1.35, -1.25], real ? (r.ic > 0) !== pnp : !pnp);
        if (!real || Math.abs(r.ie) > 1e-12) arr([1.35, 1.25], [1.35, 1.95], real ? (r.ie > 0) !== pnp : !pnp);
      });
      for (const [lx, ly, dx, dy] of [[2.0, 0, 1, 0], [-1.2, -1.0, -1, 0], [-1.2, 1.0, -1, 0]]) {
        const p = C.toWorld(c, lx, ly);
        opts.push({ blocks: [{ wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines }], marks });
      }
      return opts;
    }

    // changeover switch: the current entering its common terminal (arrow on that lead) and the voltage between
    // its two contacts, V_AB = V(A) − V(B): the one across the open contact
    if (c.type === 'spdt') {
      const lines = nameLines.slice(), real = !!st.realDir;
      if (r) {
        if (st.showI) lines.push({ text: 'I ' + fmt(real ? Math.abs(r.i) : r.i, 'A'), color: col.cur, mono: true });
        if (st.showV) lines.push({ text: 'VAB ' + fmt(r.v, 'V'), color: col.volt, mono: true });
      }
      const marks = [];
      if (r && st.showI && (!real || Math.abs(r.i) > 1e-12)) marks.push(() => {
        const a = C.toWorld(c, -1.95, -0.38), b = C.toWorld(c, -1.2, -0.38);
        if (!real || r.i > 0) arrowScreen(this, S.view, a[0], a[1], b[0], b[1], col.cur, 1.6);
        else arrowScreen(this, S.view, b[0], b[1], a[0], a[1], col.cur, 1.6);
      });
      for (const [lx, ly, dx, dy] of [[-0.4, -1.7, 0, -1], [-0.4, 1.7, 0, 1], [-2.3, -0.7, -1, 0], [-2.3, 0.7, -1, 0]]) {
        const p = C.toWorld(c, lx, ly);
        opts.push({ blocks: [{ wx: p[0], wy: p[1], dir: worldDir(c, dx, dy), lines }], marks });
      }
      return opts;
    }
    return opts;
  };

  /* reference marks of a two-terminal element: + and − of V at the chosen terminals, the arrow of I in the
   * chosen direction (both can be tapped to flip them), and the values with their sign */
  // the probe of the current of a wire: an arrow on the wire in the direction read and a flag I_W1 beside it,
  // in the colour of the curve (canvas in screen pixels)
  Renderer.prototype.drawCurrentProbe = function (pr, sx, sy, fontPx, col) {
    const ctx = this.ctx, L = Math.hypot(pr.dir[0], pr.dir[1]) || 1, ux = pr.dir[0] / L, uy = pr.dir[1] / L;
    const a = 7, b = 5.5;
    const tri = (k) => { ctx.beginPath(); ctx.moveTo(sx + ux * a * k, sy + uy * a * k); ctx.lineTo(sx - ux * a * k - uy * b * k, sy - uy * a * k + ux * b * k); ctx.lineTo(sx - ux * a * k + uy * b * k, sy - uy * a * k - ux * b * k); ctx.closePath(); ctx.fill(); };
    ctx.fillStyle = col.bg; tri(1.35);
    ctx.fillStyle = pr.color; tri(1);
    // the flag on the side of the wire away from the arrow's tip, above or to the right
    const fs = Math.round(fontPx * 0.75);
    ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
    const w1 = ctx.measureText(pr.name).width;
    ctx.font = `700 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    const w2 = ctx.measureText(pr.sub).width;
    const w = w1 + w2 + 11, h = fontPx + 6;
    const vert = Math.abs(uy) > Math.abs(ux);
    const up = (pr.k || 0) * (h + 3);
    const fx = vert ? sx + 10 : sx - w / 2, fy = (vert ? sy - h / 2 : sy - 12 - h) - up;
    ctx.fillStyle = pr.color;
    roundRect(ctx, fx, fy, w, h, 5); ctx.fill();
    // (a tap on the arrow or on the flag turns the direction read over)
    this.probeTags.push({ yi: pr.yi, r: [fx, fy, fx + w, fy + h] }, { yi: pr.yi, r: [sx - 10, sy - 10, sx + 10, sy + 10] });
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(pr.name, fx + 5, fy + h / 2 + 0.5);
    ctx.font = `700 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(pr.sub, fx + 6 + w1, fy + h / 2 + fs * 0.35);
    ctx.textAlign = 'center';
    ctx.font = `700 ${fontPx}px ui-sans-serif, system-ui, sans-serif`;
  };

  // the node whose tag (voltage tag, sweep probe) is under a screen point, or null
  // the curve (its index in the sweep) of the probe of a wire under a screen point, or null
  Renderer.prototype.probeAt = function (sx, sy, pad) {
    pad = pad || 2;
    for (const t of this.probeTags || []) if (sx >= t.r[0] - pad && sx <= t.r[2] + pad && sy >= t.r[1] - pad && sy <= t.r[3] + pad) return t.yi;
    return null;
  };
  Renderer.prototype.nodeTagAt = function (sx, sy) {
    for (const t of this.nodeTags || []) if (sx >= t.r[0] - 2 && sx <= t.r[2] + 2 && sy >= t.r[1] - 2 && sy <= t.r[3] + 2) return t.node;
    return null;
  };

  Renderer.prototype.refMarks = function (S, c, r, rd, hw, cx, cy, ax, ay, marks, lines, fmt) {
    const st = S.settings;
    const f = C.refs(c), sV = f.refV ? -1 : 1, sI = f.refI ? -1 : 1;
    let off = hw + 0.35;
    if (st.showI) {
      const o = off;
      marks.push(() => {
        const x1 = cx + rd[0] * o - ax * 0.65 * sI, y1 = cy + rd[1] * o - ay * 0.65 * sI, x2 = cx + rd[0] * o + ax * 0.65 * sI, y2 = cy + rd[1] * o + ay * 0.65 * sI;
        arrowScreen(this, S.view, x1, y1, x2, y2, col.cur, 1.8);
        this.addHit(S, c.id, 'i', (x1 + x2) / 2, (y1 + y2) / 2, 0.6);
      });
      off += 0.5;
    }
    if (st.showV) {
      const o2 = hw + 0.35;
      marks.push(() => {
        const px = Math.max(8, Math.min(12, S.view.scale * 0.45));
        const p0 = [cx - ax * 1.55 * sV + rd[0] * o2, cy - ay * 1.55 * sV + rd[1] * o2], p1 = [cx + ax * 1.55 * sV + rd[0] * o2, cy + ay * 1.55 * sV + rd[1] * o2];
        signGlyph(this, S.view, p0[0], p0[1], true, col.volt, px);
        signGlyph(this, S.view, p1[0], p1[1], false, col.volt, px);
        this.addHit(S, c.id, 'v', p0[0], p0[1], 0.5);
        this.addHit(S, c.id, 'v', p1[0], p1[1], 0.5);
      });
    }
    if (r) {
      const sg = C.signed(c, r);
      if (st.showV) lines.push({ text: fmt(sg.v, 'V'), color: col.volt, mono: true });
      if (st.showI) lines.push({ text: fmt(sg.i, 'A'), color: col.cur, mono: true });
      if (st.showP) lines.push({ text: fmt(r.p, 'W'), color: r.p < -1e-15 ? col.pgen : col.pabs, mono: true });
      if (C.isDiode(c) && c.props.model !== 'exact' && st.showState) lines.push({ text: S.tr('state_' + r.state), color: (st.animate && stateColor(c, r, S.flow)) || col.muted, bold: st.animate });
      if (C.isDep(c) && (r.state === 'sp' || r.state === 'sn')) lines.push({ text: r.state === 'sp' ? 'SAT +' : 'SAT −', color: col.err, bold: true });
      if (c.type === 'lamp' && st.showState) { const ls = C.lampState(c, r); lines.push({ text: S.tr('lamp_' + ls.state), color: ls.state === 'hot' ? col.err : col.muted, bold: ls.state === 'hot' }); }
    }
    lines.refOff = off;
  };
  // tappable areas (screen rectangles) of the reference marks
  Renderer.prototype.addHit = function (S, id, kind, wx, wy, half) {
    const s = S.view.scale, h = Math.max(9, half * s);
    const x = wx * s + S.view.ox, y = wy * s + S.view.oy;
    this.hits.push({ id, kind, r: [x - h, y - h, x + h, y + h] });
  };
  Renderer.prototype.markAt = function (sx, sy, pad) {
    let best = null, bd = Infinity;
    for (const h of this.hits || []) {
      if (sx < h.r[0] - pad || sx > h.r[2] + pad || sy < h.r[1] - pad || sy > h.r[3] + pad) continue;
      const d = Math.hypot(sx - (h.r[0] + h.r[2]) / 2, sy - (h.r[1] + h.r[3]) / 2);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  };

  // brightness grows with the forward current, full at I_max
  Renderer.prototype.drawGlow = function (S, res) {
    const ctx = this.ctx, dpr = this.dpr, view = S.view, s = view.scale;
    for (const c of S.circuit.comps) {
      if (c.type !== 'led' && c.type !== 'rgbled' && c.type !== 'lamp') continue;
      const r = res.el[c.id];
      if (!r) continue;
      let rgb, b;
      if (c.type === 'lamp') {
        const ls = C.lampState(c, r);
        b = Math.min(1.5, ls.b);
        rgb = ls.state === 'hot' ? [255, 80, 30] : [255, 205, 50];
        if (b < 0.02) continue;
        const [wx, wy] = C.toWorld(c, 0, c.props.look === 'lamp_bulb' ? -1.25 : 0);
        const x = wx * s + view.ox, y = wy * s + view.oy, R0 = s * (1.1 + 1.6 * Math.sqrt(b));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const g = ctx.createRadialGradient(x, y, 0, x, y, R0);
        const a = 0.8 * Math.sqrt(Math.min(1, b));
        g.addColorStop(0, `rgba(${rgb.join(',')},${a})`);
        g.addColorStop(0.45, `rgba(${rgb.join(',')},${a * 0.45})`);
        g.addColorStop(1, `rgba(${rgb.join(',')},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, R0, 0, 2 * Math.PI); ctx.fill();
        continue;
      }
      if (c.type === 'led') {
        b = Math.max(0, Math.min(1, r.i / c.props.Imax));
        rgb = (C.LED_COLORS[c.props.color] || C.LED_COLORS.red).rgb;
      } else {
        const ch = r.ch.map(q => Math.max(0, Math.min(1, q.i / c.props.Imax)));
        b = Math.max(...ch);
        const m = [[255, 30, 30], [30, 255, 60], [40, 110, 255]];
        rgb = [0, 1, 2].map(j => ch.reduce((sum, v, k) => sum + v * m[k][j], 0));
        const top = Math.max(1, ...rgb);
        rgb = rgb.map(v => Math.round(255 * v / top));
      }
      if (b < 0.005) continue;
      // white light does not show on a light background: warm it up and give the halo a faint edge
      const lightBg = !document.documentElement.classList.contains('dark');
      const whiteish = Math.min(...rgb) > 200;
      if (lightBg && whiteish) rgb = [255, 226, 140];
      const [wx, wy] = C.toWorld(c, c.type === 'led' ? 0 : 0.2, 0);
      // the halo grows and strengthens with the current
      const x = wx * s + view.ox, y = wy * s + view.oy, R0 = s * (c.type === 'led' ? 0.9 + 1.3 * Math.sqrt(b) : 1.5 + 1.6 * Math.sqrt(b));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createRadialGradient(x, y, 0, x, y, R0);
      const a = 0.9 * Math.sqrt(b);
      g.addColorStop(0, `rgba(${rgb.join(',')},${a})`);
      g.addColorStop(0.45, `rgba(${rgb.join(',')},${a * 0.45})`);
      g.addColorStop(1, `rgba(${rgb.join(',')},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, R0, 0, 2 * Math.PI); ctx.fill();
      if (lightBg && whiteish) {
        ctx.strokeStyle = `rgba(150,120,40,${0.25 * a})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, R0 * 0.62, 0, 2 * Math.PI); ctx.stroke();
      }
    }
  };

  function blockRect(R, view, b, fontPx) {
    if (!b.lines.length) return null;
    const ctx = R.ctx;
    const sx = b.wx * view.scale + view.ox, sy = b.wy * view.scale + view.oy;
    const lh = fontPx * 1.22, H = lh * b.lines.length;
    let W = 0;
    for (const ln of b.lines) {
      ctx.font = `${ln.bold ? 700 : 500} ${fontPx}px ${ln.mono ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : 'ui-sans-serif, system-ui, sans-serif'}`;
      W = Math.max(W, ctx.measureText(ln.text).width + (ln.box ? 8 : 0));
    }
    const d = b.dir;
    if (!d[0] && !d[1]) return [sx - W / 2, sy - H / 2, sx + W / 2, sy + H / 2];
    if (Math.abs(d[0]) > Math.abs(d[1])) return d[0] > 0 ? [sx, sy - H / 2, sx + W, sy + H / 2] : [sx - W, sy - H / 2, sx, sy + H / 2];
    return d[1] < 0 ? [sx - W / 2, sy - H, sx + W / 2, sy] : [sx - W / 2, sy, sx + W / 2, sy + H];
  }
  const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

  /* ---------- digital sheet: the value and the width of the buses, the faults at the pin where they are ---------- */
  Renderer.prototype.drawDigital = function (S, model, fontPx) {
    const ctx = this.ctx, dpr = this.dpr, view = S.view, s = view.scale, net = S.net;
    const D = DCS.digital, radix = S.circuit.radix || 'hex';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (s >= 11) {
      const byNet = new Map();
      for (const w of S.circuit.wires) {
        const n = model.netOf(net.wireNode.get(w.id));
        if (!n || n.w < 2 || !n.drv) continue;
        if (!byNet.has(n)) byNet.set(n, []);
        byNet.get(n).push({ w, len: Math.abs(w.x2 - w.x1) + Math.abs(w.y2 - w.y1) });
      }
      const f = Math.max(9, fontPx - 2);
      ctx.textBaseline = 'middle';
      for (const [n, list] of byNet) {
        list.sort((a, b) => b.len - a.len);
        const txt = D.fmt(n.val, n.w, radix);
        list.forEach((q, i) => {
          if (q.len < 2 || (i > 0 && q.len < 9)) return;
          const w = q.w, hor = w.y1 === w.y2;
          if (hor && f * 0.62 * txt.length + 8 > q.len * s) return;   // (no room over a short piece)
          const mx = (w.x1 + w.x2) / 2 * s + view.ox, my = (w.y1 + w.y2) / 2 * s + view.oy;
          // the value, on a patch of the background, beside the wire
          ctx.font = `700 ${f}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
          const tw = ctx.measureText(txt).width + 6, th = f + 3;
          const bx = hor ? mx - tw / 2 : mx + 5, by = hor ? my - 4 - th : my - th / 2;
          ctx.globalAlpha = 0.85; ctx.fillStyle = col.bg; ctx.fillRect(bx, by, tw, th); ctx.globalAlpha = 1;
          ctx.fillStyle = n.bad ? col.err : col.fg; ctx.textAlign = 'center';
          ctx.fillText(txt, bx + tw / 2, by + th / 2 + 0.5);
          // the width: a stroke across the wire and the number of bits
          if (q.len < 4) return;
          const k = Math.min(0.9, q.len * 0.2) / q.len;
          const px = (w.x1 + (w.x2 - w.x1) * k) * s + view.ox, py = (w.y1 + (w.y2 - w.y1) * k) * s + view.oy, r = Math.max(4, s * 0.24);
          ctx.strokeStyle = col.wire; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(px - r, py + r); ctx.lineTo(px + r, py - r); ctx.stroke();
          ctx.font = `600 ${Math.max(8, f - 2)}px ui-sans-serif, system-ui, sans-serif`;
          ctx.fillStyle = col.muted; ctx.textAlign = hor ? 'center' : 'right';
          ctx.fillText(String(n.w), hor ? px : px - r - 2, hor ? py + r + f * 0.55 : py);
        });
      }
    }
    // the names of the wires: a small label, past the free end of a wire or over it (wires with the same name
    // are joined: the label is what shows it)
    const names = S.circuit.nodeNames || [];
    if (names.length && s >= 7) {
      const f = Math.max(9, fontPx - 1), h = f + 6;
      ctx.font = `700 ${f}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      for (const nn of names) {
        const ends = S.circuit.wires.filter(w => (w.x1 === nn.x && w.y1 === nn.y) || (w.x2 === nn.x && w.y2 === nn.y));
        const p = net.points.get(DCS.netlist.key(nn.x, nn.y));
        let dx = 0, dy = -1;
        if (ends.length === 1 && !(p && (p.terms.length || p.through))) {
          const w = ends[0], here = w.x1 === nn.x && w.y1 === nn.y;
          dx = Math.sign(nn.x - (here ? w.x2 : w.x1)); dy = Math.sign(nn.y - (here ? w.y2 : w.y1));
        }
        const sx = nn.x * s + view.ox, sy = nn.y * s + view.oy, tw = ctx.measureText(nn.name).width + 10;
        const bx = dx > 0 ? sx + 5 : dx < 0 ? sx - 5 - tw : sx - tw / 2, by = dy > 0 ? sy + 5 : dy < 0 ? sy - 5 - h : sy - h / 2;
        const n = model.netOf(net.nodeOf(nn.x, nn.y));
        ctx.fillStyle = col.bg; ctx.strokeStyle = n && n.drv && n.w === 1 && n.val ? col.dhi : col.accent; ctx.lineWidth = 1.4;
        roundRect(ctx, bx, by, tw, h, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col.fg; ctx.fillText(nn.name, bx + tw / 2, by + h / 2 + 0.5);
        const nd = net.nodeOf(nn.x, nn.y);
        if (nd != null) this.nodeTags.push({ node: nd, r: [bx, by, bx + tw, by + h] });
      }
    }
    // faults: an input left open, a width that does not match, two outputs joined
    ctx.strokeStyle = col.err; ctx.fillStyle = col.err; ctx.lineWidth = 2;
    ctx.font = `700 ${Math.max(9, fontPx - 2)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (const i of model.issues) {
      if (!i.at) continue;
      const x = i.at[0] * s + view.ox, y = i.at[1] * s + view.oy, r = Math.max(5, s * 0.3);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.stroke();
      if (i.kind === 'width' && s >= 11) ctx.fillText(i.want + ' ≠ ' + i.got, x, y - r - 2);
    }
  };

  Renderer.prototype.drawAllLabels = function (S, res, fmt, fontPx) {
    const view = S.view, s = view.scale;
    const toS = (x, y) => [x * s + view.ox, y * s + view.oy];
    // obstacles: component bodies and wires
    const obst = [];
    for (const c of S.circuit.comps) {
      const b = C.bounds(c), p = toS(b[0], b[1]), q = toS(b[2], b[3]);
      obst.push({ r: [p[0], p[1], q[0], q[1]], id: c.id, w: 40 });
      // the op-amp's supply stubs and their labels: other labels (its own too) keep clear of them
      if (c.type === 'opamp' && this.showSupplies) for (const side of [-1, 1]) {
        const a = toS(...C.toWorld(c, C.SUP_X - 0.85, side * C.SUP_Y0)), z = toS(...C.toWorld(c, C.SUP_X + 0.85, side * (C.SUP_END + 0.75)));
        obst.push({ r: [Math.min(a[0], z[0]), Math.min(a[1], z[1]), Math.max(a[0], z[0]), Math.max(a[1], z[1])], id: c.id + ':sup', w: 40 });
      }
    }
    for (const w of S.circuit.wires) {
      const p = toS(w.x1, w.y1), q = toS(w.x2, w.y2);
      obst.push({ r: [Math.min(p[0], q[0]) - 3, Math.min(p[1], q[1]) - 3, Math.max(p[0], q[0]) + 3, Math.max(p[1], q[1]) + 3], w: 4 });
    }
    const W = this.w, H = this.h;
    const items = [];
    for (const c of S.circuit.comps) {
      if (c.type === 'ground') continue;
      const opts = this.labelOptions(S, c, res, fmt);
      if (!opts.length) continue;
      for (const o of opts) {
        o.rects = o.blocks.map(b => blockRect(this, view, b, fontPx)).filter(Boolean);
        // marks strip: kept clear of other labels, but it may touch wires and its own body
        o.marks2 = (o.extra || []).map(e => { const p = toS(e[0], e[1]), q = toS(e[2], e[3]); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; });
      }
      items.push({ c, opts, pick: 0, two: C.TYPES[c.type].terms.length === 2 });
    }
    const cost = (it, k) => {
      const o = it.opts[k];
      let score = k * 0.5 + (o.penalty || 0) * 100; // mild preference for the conventional option
      // the blocks of one option must not overlap each other either (an op-amp's name and its readings)
      for (let a = 0; a < o.rects.length; a++) for (let b = a + 1; b < o.rects.length; b++) score += overlap(o.rects[a], o.rects[b]) * 40;
      for (const r of o.rects) {
        // the own body counts too for two-terminal elements (their box is their symbol)
        for (const ob of obst) if (ob.id !== it.c.id || (ob.w > 10 && it.two)) score += overlap(r, ob.r) * ob.w;
        for (const other of items) {
          if (other === it || other.pick < 0) continue;
          const oo = other.opts[other.pick];
          for (const pr of oo.rects) score += overlap(r, pr) * 40;
          for (const pr of oo.marks2) score += overlap(r, pr) * 20;
        }
        const area = (r[2] - r[0]) * (r[3] - r[1]);
        score += (area - overlap(r, [0, 0, W, H])) * 0.3;
      }
      for (const m of o.marks2) {
        for (const other of items) {
          if (other === it || other.pick < 0) continue;
          for (const pr of other.opts[other.pick].rects) score += overlap(m, pr) * 20;
        }
        for (const ob of obst) if (ob.id !== it.c.id && ob.w > 10) score += overlap(m, ob.r) * 10;
      }
      return score;
    };
    // greedy placement, then two passes where each label moves if another option is better. A label keeps its
    // previous place unless another one is clearly better (no flickering from side to side as a value changes),
    // and none moves while a value is being changed (slider, wheel)
    // (only within the same circuit: another one loaded, or an undo, starts afresh — ids repeat across circuits)
    if (this.prevCircuit !== S.circuit) { this.prevPick = null; this.prevCircuit = S.circuit; }
    const prev = this.prevPick || new Map();
    const frozen = !!(S.overlay && S.overlay.live);
    const MARGIN = 400;   // (overlap cost units: about 10 px² of text over text)
    const prevOf = (it) => { const p = prev.get(it.c.id); return p && p.n === it.opts.length ? p.k : -1; };
    for (const it of items) it.pick = -1;
    for (const it of items) {
      const pk = prevOf(it);
      if (frozen && pk >= 0) { it.pick = pk; continue; }
      let b = 0, bs = Infinity; it.opts.forEach((_, k) => { const sc = cost(it, k); if (sc < bs) { bs = sc; b = k; } });
      if (pk >= 0 && cost(it, pk) <= bs + MARGIN) b = pk;
      it.pick = b;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const it of items) {
        if (frozen && prevOf(it) >= 0) continue;
        let b = it.pick, bs = cost(it, it.pick);
        const m = prevOf(it) === it.pick ? MARGIN : 1e-6;
        it.opts.forEach((_, k) => { const sc = cost(it, k); if (sc < bs - m) { bs = sc; b = k; } });
        it.pick = b;
      }
    }
    this.prevPick = new Map(items.map(it => [it.c.id, { k: it.pick, n: it.opts.length }]));
    this.placed = [];
    for (const it of items) for (const r of it.opts[it.pick].rects.concat(it.opts[it.pick].marks2)) this.placed.push(r);
    // the labels of each component (screen rectangles), e.g. to keep a popup from covering them
    this.labelRects = new Map(items.map(it => [it.c.id, it.opts[it.pick].rects.concat(it.opts[it.pick].marks2).filter(Boolean)]));
    this.compBoxes = obst.filter(o => o.w > 10).map(o => o.r);
    for (const it of items) {
      const best = it.opts[it.pick];
      for (const m of best.marks) m();
      for (const b of best.blocks) drawBlock(this, view, b.wx, b.wy, b.dir, b.lines, fontPx);
    }
  };

  Renderer.prototype.drawWireCurrents = function (S, fmt) {
    const st = S.settings, view = S.view, s = view.scale, ctx = this.ctx, dpr = this.dpr;
    const fontPx = Math.max(10, Math.min(13, s * 0.52));
    // a wire branch whose current is not the current of any component (e.g. a wire between two nodes that
    // carries the difference of two branch currents) is labelled even when not selected: it cannot be read
    // anywhere else
    const res = S.result;
    let imax = 0;
    if (res && res.ok) for (const c of S.circuit.comps) {
      const r = res.el[c.id];
      if (!r || !r.tc) continue;
      for (const i of r.tc) imax = Math.max(imax, Math.abs(i));
    }
    // (a branch that is the lead of one component shows that component's current: not repeated)
    const unseen = (p) => !p.loop && !p.lead && Math.abs(p.i) > Math.max(1e-9, 1e-3 * imax);
    // one label per branch (pieces in series carry the same current), on its longest piece
    const best = new Map();
    for (const [id, pieces] of S.wireCur) {
      const on = st.showWireI || S.sel.has(id) || (S.hover && S.hover.id === id);
      for (const p of pieces) {
        if (!on && !unseen(p)) continue;
        const L = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
        if (L < 0.9 || (Math.abs(p.i) < 1e-12 && !p.loop)) continue;
        const b = best.get(p.chain);
        if (!b || L > b.L) best.set(p.chain, { p, L });
      }
    }
    const taken = (this.placed || []).concat(this.compBoxes || []);
    ctx.font = `500 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    for (const { p, L } of best.values()) {
      const ux = (p.x2 - p.x1) / L, uy = (p.y2 - p.y1) / L, d = p.i >= 0 ? 1 : -1;
      const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2;
      const horiz = uy === 0, h = Math.min(0.5, L / 3), off = 0.42;
      // (an RMS value has no arrow between the wire and the text: the text goes right beside the wire)
      const gap = p.rms || p.loop ? 0.22 : off + 0.45;
      const txt = p.loop ? 'I ?' : fmt(Math.abs(p.i), 'A');
      const tw = ctx.measureText(txt).width + 4, th = fontPx + 2;
      // try both sides of the wire, keep the free one
      let pick = null;
      for (const sgn of [1, -1]) {
        const sx = horiz ? 0 : sgn, sy = horiz ? -sgn : 0;
        const tx = (mx + sx * gap) * s + view.ox, ty = (my + sy * gap) * s + view.oy;
        const r = horiz ? [tx - tw / 2, sy < 0 ? ty - th : ty, tx + tw / 2, sy < 0 ? ty : ty + th] : (sx > 0 ? [tx, ty - th / 2, tx + tw, ty + th / 2] : [tx - tw, ty - th / 2, tx, ty + th / 2]);
        const ar = [(mx + sx * off - Math.abs(ux) * h) * s + view.ox - 5, (my + sy * off - Math.abs(uy) * h) * s + view.oy - 5, (mx + sx * off + Math.abs(ux) * h) * s + view.ox + 5, (my + sy * off + Math.abs(uy) * h) * s + view.oy + 5];
        const hitT = taken.some(q => overlap(r, q) > 4), hitA = !p.rms && taken.some(q => overlap(ar, q) > 4);
        if (!hitA) { pick = { sx, sy, tx, ty, r, ar, text: !hitT }; if (!hitT) break; }
      }
      if (!pick) continue;
      const { sx, sy, tx, ty } = pick;
      if (!p.loop && !p.rms) arrowScreen(this, view, mx - ux * h * d + sx * off, my - uy * h * d + sy * off, mx + ux * h * d + sx * off, my + uy * h * d + sy * off, col.cur, 1.6);
      if (!p.rms) taken.push(pick.ar);
      if (!pick.text && !p.loop) continue;
      taken.push(pick.r);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textAlign = horiz ? 'center' : (sx > 0 ? 'left' : 'right'); ctx.textBaseline = horiz ? (sy < 0 ? 'bottom' : 'top') : 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = col.bg; ctx.lineJoin = 'round';
      ctx.strokeText(txt, tx, ty); ctx.fillStyle = col.cur; ctx.fillText(txt, tx, ty);
    }
  };

  /* current flow animation: dots travel along wires and through components */
  Renderer.prototype.drawFlow = function (S) {
    const ctx = this.ctx, dpr = this.dpr, view = S.view, s = view.scale;
    const F = S.flow;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = col.dot;
    const r = Math.max(1.8, Math.min(3.4, s * 0.12));
    const spacing = 1.0;
    for (const seg of F.segs) {
      if (!seg.speed) continue;
      const L = seg.len;
      let ph = (seg.phase - (seg.off || 0)) % spacing; if (ph < 0) ph += spacing;
      for (let d = ph; d < L; d += spacing) {
        const u = d / L;
        const x = seg.x1 + (seg.x2 - seg.x1) * u, y = seg.y1 + (seg.y2 - seg.y1) * u;
        ctx.beginPath(); ctx.arc(x * s + view.ox, y * s + view.oy, r, 0, 2 * Math.PI); ctx.fill();
      }
    }
  };

  /* palette icon: the symbol fitted in a small canvas */
  function drawIcon(canvas, type, props, style, color) {
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 44, h = canvas.clientHeight || 30;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const R = { ctx: canvas.getContext('2d'), dpr };
    R.ctx.clearRect(0, 0, canvas.width, canvas.height);
    const comp = { type, x: 0, y: 0, rot: 0, flip: false, props: props || C.defaults(type) };
    const b = C.boxOf(comp);
    const bw = b[2] - b[0], bh = b[3] - b[1];
    const scale = Math.min((w - 4) / bw, (h - 4) / bh, C.TYPES[type].digital ? 11 : Infinity);
    const view = { scale, ox: w / 2 - (b[0] + bw / 2) * scale, oy: h / 2 - (b[1] + bh / 2) * scale };
    drawSymbol(R, comp, view, color || col.fg, style, Math.max(1.2, scale * 0.11));
  }

  DCS.render = { Renderer, readColors, drawIcon, colors: () => col };
})(window);
