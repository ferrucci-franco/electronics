/* Digital sheet: catalogue of the logic blocks (pins, properties, behaviour and symbols).
 * A signal is 0 or 1; a bus is a number of `bits` bits (1 to 16). Nothing else: no "unknown", no high
 * impedance, no delays. The engine that runs these blocks is logic.js. */
(function (root) {
  'use strict';
  const C = root.DCS ? root.DCS.comp : require('./components.js');
  const MAXW = 16;
  const mask = (w) => (w >= 31 ? 0x7fffffff : (1 << w) - 1);
  const clampBits = (b) => Math.max(1, Math.min(MAXW, Math.round(+b) || 1));
  const bitsOf = (c) => clampBits(c.props.bits);
  const tr = (k) => (root.DCS && root.DCS.i18n ? root.DCS.i18n.t(k) : k);

  // a pin: name, position (grid units, local frame), width in bits, direction (i, o; x = splitter, decided by
  // what is wired to it), opt = value taken when nothing drives it (a pin without opt must be driven)
  const I = (n, x, y, w, opt) => ({ n, x, y, w, d: 'i', opt });
  const O = (n, x, y, w) => ({ n, x, y, w, d: 'o' });

  /* ---------- values as text ---------- */
  // radix: 'hex' (0x3F), 'dec' (63), 'sdec' (two's complement, −1), 'bin' (0011 1111)
  function bin(v, w) {
    let s = (v >>> 0).toString(2);
    while (s.length < w) s = '0' + s;
    return s.slice(-w);
  }
  function fmt(v, w, radix) {
    v = (v >>> 0) & mask(w);
    if (w <= 1) return v ? '1' : '0';
    if (radix === 'bin') return bin(v, w).replace(/\B(?=(\d{4})+(?!\d))/g, ' ');
    if (radix === 'dec') return String(v);
    if (radix === 'sdec') return String(v & (1 << (w - 1)) ? v - (1 << w) : v).replace('-', '−');
    let s = v.toString(16).toUpperCase();
    while (s.length < Math.ceil(w / 4)) s = '0' + s;
    return '0x' + s;
  }
  // text typed by the user → a number (0x1F, 0b101, 12, −3), or null
  function parse(str, w) {
    const s = String(str == null ? '' : str).trim().replace(/[\s_]/g, '').replace('−', '-').toLowerCase();
    if (!s) return null;
    let v;
    if (/^0x[0-9a-f]+$/.test(s)) v = parseInt(s.slice(2), 16);
    else if (/^0b[01]+$/.test(s)) v = parseInt(s.slice(2), 2);
    else if (/^-?\d+$/.test(s)) v = parseInt(s, 10);
    else return null;
    return w ? (v & mask(w)) >>> 0 : v;
  }

  /* ---------- splitter ranges: "0:3, 4:7" → [[0, 3], [4, 7]] ---------- */
  function ranges(c) {
    const out = [];
    for (const part of String(c.props.ranges == null ? '' : c.props.ranges).split(/[,;]/)) {
      const m = /^\s*(\d+)\s*(?:[:\-.]+\s*(\d+))?\s*$/.exec(part);
      if (!m) continue;
      let a = +m[1], b = m[2] == null ? a : +m[2];
      if (a > b) { const x = a; a = b; b = x; }
      if (b < MAXW && out.length < 16) out.push([a, b]);
    }
    return out.length ? out : [[0, 0]];
  }
  const rangeText = (r) => (r[0] === r[1] ? String(r[0]) : r[0] + ':' + r[1]);

  /* ---------- ROM contents ---------- */
  const romA = (c) => Math.max(1, Math.min(8, Math.round(+c.props.abits) || 4));
  const romD = (c) => Math.max(1, Math.min(MAXW, Math.round(+c.props.dbits) || 8));
  function romData(c) {
    const n = 1 << romA(c), m = mask(romD(c)), d = Array.isArray(c.props.data) ? c.props.data : [];
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = ((+d[i] || 0) & m) >>> 0;
    return out;
  }

  /* ---------- gates ---------- */
  const GATES = {
    dnot: { fn: (v) => ~v[0], one: true, inv: true, iec: '1' },
    dand: { fn: (v) => v.reduce((a, b) => a & b), iec: '&' },
    dor: { fn: (v) => v.reduce((a, b) => a | b), iec: '≥1', or: true },
    dnand: { fn: (v) => ~v.reduce((a, b) => a & b), inv: true, iec: '&' },
    dnor: { fn: (v) => ~v.reduce((a, b) => a | b), inv: true, iec: '≥1', or: true },
    dxor: { fn: (v) => v.reduce((a, b) => a ^ b), iec: '=1', or: true, x: true }
  };
  const nIn = (c) => (GATES[c.type].one ? 1 : Math.max(2, Math.min(4, Math.round(+c.props.n) || 2)));
  const gateYs = (n) => (n === 1 ? [0] : n === 2 ? [-1, 1] : n === 3 ? [-1, 0, 1] : [-2, -1, 1, 2]);
  const gateH = (n) => (n === 4 ? 2.5 : 1.5);
  const muxN = (c) => (+c.props.sel === 2 ? 4 : 2);
  const muxYs = (n) => (n === 2 ? [-1, 1] : [-3, -1, 1, 3]);

  /* ---------- pins ---------- */
  const PINS = {
    din: (c) => [O('', 2, 0, bitsOf(c))],
    dbtn: () => [O('', 2, 0, 1)],
    dclk: () => [O('', 2, 0, 1)],
    dconst: (c) => [O('', 1, 0, bitsOf(c))],
    dout: (c) => [I('', -2, 0, bitsOf(c))],
    dmux: (c) => {
      const n = muxN(c), b = bitsOf(c), k = n === 4 ? 2 : 1;
      const p = muxYs(n).map((y, i) => I(bin(i, k), -2, y, b));
      p.push(I('', 0, n === 4 ? 5 : 3, k), O('', 2, 0, b));
      return p;
    },
    dadd: (c) => { const b = bitsOf(c); return [I('A', -3, -1, b), I('B', -3, 1, b), I('C0', 0, 3, 1, 0), O('S', 3, -1, b), O('C', 3, 1, 1)]; },
    dneg: (c) => { const b = bitsOf(c); return [I('', -3, 0, b), O('', 3, 0, b)]; },
    dsplit: (c) => {
      const r = ranges(c), y0 = -Math.floor((r.length - 1) / 2);
      return [{ n: '', x: -1, y: 0, w: 0, d: 'x', bus: true }].concat(r.map((q, i) => ({ n: rangeText(q), x: 2, y: y0 + i, w: q[1] - q[0] + 1, d: 'x', lo: q[0] })));
    },
    dlatch: () => [I('D', -3, -1, 1), I('EN', -3, 1, 1), O('Q', 3, -1, 1)],
    dff: () => [I('D', -3, -1, 1), I('CLK', -3, 1, 1), O('Q', 3, -1, 1)],
    dreg: (c) => { const b = bitsOf(c); return [I('D', -4, -1, b), I('EN', -4, 1, 1, 1), I('CLK', 0, 4, 1), I('RST', 2, 4, 1, 0), O('Q', 4, -1, b)]; },
    dcnt: (c) => { const b = bitsOf(c); return [I('LOAD', -4, -1, 1, 0), I('VALUE', -4, 1, b, 0), I('CLK', 0, 4, 1), I('RST', 2, 4, 1, 0), O('Q', 4, -1, b)]; },
    drom: (c) => [I('ADDR', -4, 0, romA(c)), O('DATA', 4, 0, romD(c))]
  };
  for (const g in GATES) PINS[g] = (c) => { const n = nIn(c), b = bitsOf(c); return gateYs(n).map(y => I('', -2, y, b)).concat([O('', 2, 0, b)]); };

  // the body of the block (without its leads), local frame
  function body(c) {
    switch (c.type) {
      case 'din': return [-(bitsOf(c) > 8 ? 4 : bitsOf(c) > 4 ? 3 : 2), -1, 1, 1];
      case 'dbtn': case 'dclk': return [-2, -1, 1, 1];
      case 'dconst': return [-(0.55 * bitsOf(c) + 0.3), -0.7, 0.3, 0.7];
      case 'dout': return bitsOf(c) === 1 ? [-0.8, -0.8, 0.8, 0.8] : [-1, -1, bitsOf(c) > 8 ? 4 : bitsOf(c) > 4 ? 3 : 2, 1];
      case 'dmux': { const h = muxN(c) === 4 ? 4 : 2; return [-1, -h, 1, h]; }
      case 'dadd': case 'dlatch': case 'dff': return [-2, -2, 2, 2];
      case 'dneg': return [-2, -1, 2, 1];
      case 'dsplit': { const p = PINS.dsplit(c); return [-0.15, p[1].y - 0.4, 0.15, p[p.length - 1].y + 0.4]; }
      case 'dreg': case 'dcnt': return [-3, -2, 3, 3];
      case 'drom': return [-3, -2, 3, 2];
      default: { const h = gateH(nIn(c)); return [-1.3, -h, 1.3, h]; }
    }
  }
  function boxOf(c) {
    const b = body(c).slice();
    for (const p of PINS[c.type](c)) { b[0] = Math.min(b[0], p.x); b[1] = Math.min(b[1], p.y - 0.4); b[2] = Math.max(b[2], p.x); b[3] = Math.max(b[3], p.y + 0.4); }
    return b;
  }

  // the pins whose width is the `bits` of the block (by pin index)
  function scaling(c) {
    if (!('bits' in c.props)) return [];
    const at = (b) => PINS[c.type]({ type: c.type, props: Object.assign({}, c.props, { bits: b }) }).map(p => p.w);
    const a = at(5), b = at(6);
    return a.map((w, j) => w !== b[j]);
  }

  /* ---------- behaviour ----------
   * ev(m, v, st, env): v = value on every input pin (by pin index), st = memory of the sheet, env = { t, pressed, val }
   * returns the value of every output pin (by pin index). Level-sensitive memory (latch, reset) is updated here;
   * edge(m, v, q) gives the new content of a block on a rising edge of its CLK. */
  const EV = {
    din: (m, v, st, env) => [env.val && m.c.id in env.val ? env.val[m.c.id] : +m.c.props.val || 0],
    dbtn: (m, v, st, env) => [env.pressed && env.pressed.has(m.c.id) ? 1 : 0],
    dclk: (m, v, st, env) => [clockAt(m.c, env.t)],
    dconst: (m) => [+m.c.props.val || 0],
    dout: () => [],
    dmux: (m, v) => { const n = m.pins.length - 2, o = []; o[n + 1] = v[v[n] % n]; return o; },
    dadd: (m, v) => { const w = m.pins[0].w, s = v[0] + v[1] + (v[2] & 1); return [0, 0, 0, s & mask(w), (s >> w) & 1]; },
    dneg: (m, v) => [0, (-v[0]) & mask(m.pins[0].w)],
    dsplit: (m, v) => {
      const o = [];
      if (m.mode === 'join') { let s = 0; for (let i = 1; i < m.pins.length; i++) s |= (v[i] & mask(m.pins[i].w)) << m.pins[i].lo; o[0] = s; }
      else for (let i = 1; i < m.pins.length; i++) o[i] = (v[0] >> m.pins[i].lo) & mask(m.pins[i].w);
      return o;
    },
    dlatch: (m, v, st) => { if (v[1] & 1) st.q[m.c.id] = v[0] & 1; return [0, 0, st.q[m.c.id] | 0]; },
    dff: (m, v, st) => [0, 0, st.q[m.c.id] | 0],
    dreg: (m, v, st) => { if (v[3] & 1) st.q[m.c.id] = 0; return [0, 0, 0, 0, st.q[m.c.id] | 0]; },
    dcnt: (m, v, st) => { if (v[3] & 1) st.q[m.c.id] = 0; return [0, 0, 0, 0, st.q[m.c.id] | 0]; },
    drom: (m, v) => [0, m.rom[v[0]] | 0]
  };
  for (const g in GATES) EV[g] = (m, v) => { const n = m.pins.length - 1, o = []; o[n] = GATES[g].fn(v.slice(0, n)) & mask(m.pins[n].w); return o; };
  const EDGE = {
    dff: { clk: 1, next: (m, v) => v[0] & 1 },
    dreg: { clk: 2, next: (m, v, q) => (v[1] & 1 ? v[0] : q) },
    dcnt: { clk: 2, next: (m, v, q) => (v[0] & 1 ? v[1] : (q + 1) & mask(m.pins[4].w)) }
  };
  const MEMORY = { dlatch: 1, dff: 1, dreg: 1, dcnt: 1 };

  // a clock starts at 0 and rises after half a period
  const clockF = (c) => Math.max(1e-3, +c.props.f || 1);
  function clockAt(c, t) { return Math.floor(2 * clockF(c) * (t || 0) + 1e-9) % 2; }

  /* ---------- properties ---------- */
  const BITS = { key: 'bits', unit: '', def: 1, min: 1, max: MAXW, int: true };
  const BITS4 = Object.assign({}, BITS, { def: 4 });
  const valueText = () => '';
  const T = (prefix, props, extra) => Object.assign({ digital: true, prefix, terms: [], box: [-1, -1, 1, 1], props, valueText }, extra || {});
  const TYPES = {
    din: T('I', [BITS, { key: 'val', unit: '', def: 0, min: 0, max: 65535, int: true, dval: true }]),
    dbtn: T('BTN', []),
    dclk: T('CLK', [{ key: 'f', unit: 'Hz', def: 1, min: 0.01, max: 1000 }]),
    dconst: T('K', [BITS, { key: 'val', unit: '', def: 0, min: 0, max: 65535, int: true, dval: true }]),
    dout: T('S', [BITS]),
    dnot: T('G', [BITS]),
    dmux: T('MUX', [{ key: 'sel', type: 'select', def: 1, options: ['2 : 1', '4 : 1'], vals: [1, 2] }, BITS]),
    dadd: T('ADD', [BITS4]),
    dneg: T('NEG', [BITS4]),
    dsplit: T('SP', [{ key: 'ranges', type: 'text', def: '0:3, 4:7' }]),
    dlatch: T('L', []),
    dff: T('FF', []),
    dreg: T('REG', [BITS4]),
    dcnt: T('CNT', [BITS4]),
    drom: T('ROM', [{ key: 'abits', unit: '', def: 4, min: 1, max: 8, int: true }, { key: 'dbits', unit: '', def: 8, min: 1, max: MAXW, int: true }, { key: 'data', type: 'rom', def: [] }])
  };
  for (const g of ['dand', 'dor', 'dnand', 'dnor', 'dxor']) TYPES[g] = T('G', [{ key: 'n', type: 'select', def: 2, options: ['2', '3', '4'], vals: [2, 3, 4] }, BITS]);
  for (const k in TYPES) { TYPES[k].pins = PINS[k]; TYPES[k].boxOf = boxOf; }

  /* ---------- symbols ---------- */
  // live values, set by the app after every evaluation: cv[id] = value shown by the block, radix of the sheet
  const live = { cv: {}, radix: 'hex' };
  const shown = (c) => (live.cv[c.id] >>> 0) || 0;
  /* The colour of a bit, as on the wires: dark green a 0, bright green a 1. An input, a push button, a clock and
   * a lamp are filled with it, so that a 0 is not an empty white box. (In the palette, where a block has no
   * value yet, they stay empty.) */
  const bitFill = (P, c, v) => (c.id == null ? null : v ? P.hi : P.lo);
  const bitBox = (P, c, b, v) => { const f = bitFill(P, c, v); if (f) rect(P, b, f, v ? 0.9 : 0.75); else rect(P, b); };
  // (what is written over the bright green of a 1 is dark, in both themes)
  const bitInk = (P, c, v) => { if (c.id != null && v) P.tint('#08240f', true); };
  const bitDot = (P, c, x, y, r, v) => { const f = bitFill(P, c, v); P.circle(x, y, r, f || false, 1); };
  const rect = (P, b, fill, alpha) => P.poly([[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]], fill, alpha);
  /* The lead of a pin, from the end of the wire to the body of the block: thick when the pin is a bus (more than
   * one bit), as the wire that comes to it, so that a bus is seen as a bus all the way into the symbol. */
  const BUS = 2.3;
  const lead = (P, pts, w) => P.line(pts, w > 1 ? BUS : 1);
  function leads(P, c, b) {
    for (const p of PINS[c.type](c)) {
      if (p.y > b[3]) lead(P, [[p.x, p.y], [p.x, b[3]]], p.w);
      else if (p.y < b[1]) lead(P, [[p.x, p.y], [p.x, b[1]]], p.w);
      else lead(P, [[p.x, p.y], [p.x < b[0] ? b[0] : b[2], p.y]], p.w);
    }
  }
  // (zoomed out: the small texts would run into each other, they are left out; first the names of the pins)
  const fine = (P) => !(P.s < 14), coarse = (P) => !(P.s < 8);
  const nameOver = (P, c, b) => { if (c.name && coarse(P)) P.textOut((b[0] + b[2]) / 2, b[1] - 0.15, 0, -1, c.name, 0.62); };
  // a value that fits in a width (grid units)
  function fit(P, x, y, str, room, size) { P.text(x, y, str, Math.min(size, room / Math.max(1, str.length * 0.62))); }
  function block(P, c, title) {
    const b = body(c);
    rect(P, b);
    leads(P, c, b);
    for (const p of PINS[c.type](c)) {
      if (!p.n) continue;
      if (p.n === 'CLK') {
        // (the triangle of a clock input stays at any zoom)
        if (p.y > b[3]) P.line([[p.x - 0.3, b[3]], [p.x, b[3] - 0.4], [p.x + 0.3, b[3]]], 0.7);
        else P.line([[b[0], p.y - 0.3], [b[0] + 0.4, p.y], [b[0], p.y + 0.3]], 0.7);
      }
      if (!fine(P)) continue;
      if (p.y > b[3]) P.text(p.x, b[3] - 0.75, p.n, 0.42);
      else if (p.x < b[0]) P.textOut(b[0] + (p.n === 'CLK' ? 0.5 : 0.2), p.y, 1, 0, p.n, 0.45);
      else P.textOut(b[2] - 0.2, p.y, -1, 0, p.n, 0.45);
    }
    if (title && coarse(P)) P.text((b[0] + b[2]) / 2, title.y == null ? 0 : title.y, title.s, title.size || 0.7);
    nameOver(P, c, b);
  }
  const arc = (rx, ry, a0, a1, cx) => { const o = []; for (let i = 0; i <= 14; i++) { const a = a0 + (a1 - a0) * i / 14; o.push([(cx || 0) + rx * Math.cos(a), ry * Math.sin(a)]); } return o; };
  const quad = (p0, p1, p2) => { const o = []; for (let i = 0; i <= 12; i++) { const u = i / 12, k = 1 - u; o.push([k * k * p0[0] + 2 * k * u * p1[0] + u * u * p2[0], k * k * p0[1] + 2 * k * u * p1[1] + u * u * p2[1]]); } return o; };
  const GNAME = { dand: 'AND', dor: 'OR', dnand: 'NAND', dnor: 'NOR', dxor: 'XOR' };
  function gate(P, c, us) {
    const G = GATES[c.type], n = nIn(c), h = gateH(n), ys = gateYs(n);
    let xin = (y) => -1.3, xout = 1.3;
    if (!us) {
      rect(P, [-1.3, -h, 1.3, h]);
      P.text(0, 0, G.iec, 0.85);
    } else if (G.one) {
      P.poly([[-1, -0.95], [0.9, 0], [-1, 0.95]]);
      xin = () => -1; xout = 0.9;
    } else if (G.or) {
      const back = quad([-1.3, -h], [-0.6, 0], [-1.3, h]);
      P.line(quad([-1.3, -h], [0.5, -h], [1.3, 0]).concat(quad([1.3, 0], [0.5, h], [-1.3, h])));
      P.line(back);
      if (G.x) P.line(back.map(q => [q[0] - 0.35, q[1]]));
      xin = (y) => { const u = (y / h + 1) / 2; return -1.3 + 1.4 * u * (1 - u) - (G.x ? 0.35 : 0); };
    } else {
      P.line([[0, -h], [-1.3, -h], [-1.3, h], [0, h]].concat(arc(1.3, h, Math.PI / 2, -Math.PI / 2)));
    }
    for (const y of ys) lead(P, [[-2, y], [xin(y), y]], bitsOf(c));
    if (G.inv) { P.circle(xout + 0.22, 0, 0.22); xout += 0.44; }
    lead(P, [[xout, 0], [2, 0]], bitsOf(c));
    // the name of the gate, small, inside its American shape (the IEC box already says what it is: &, ≥1, =1),
    // not in the palette, where the name is under the icon; a gate on a bus says its number of bits under it
    const wide = bitsOf(c) > 1 && fine(P), named = us && c.id != null && fine(P), gx = G.or ? 0.2 : -0.1;
    if (named) {
      P.tint(P.muted);
      if (G.one) P.text(-0.4, 0, 'NOT', 0.36);
      else if (wide) P.stack(gx, 0, GNAME[c.type], '/' + bitsOf(c), 0.46, 0.42);
      else P.text(gx, 0, GNAME[c.type], 0.46);
      P.tint(null);
    }
    if (wide && us && G.one) P.text(-0.3, 1.05, '/' + bitsOf(c), 0.42);
    else if (wide && !named) P.text(0, h - 0.45, '/' + bitsOf(c), 0.42);
  }
  const SYM = {
    din(P, c) {
      const b = body(c), w = bitsOf(c), v = (+c.props.val || 0) & mask(w);
      if (w === 1) bitBox(P, c, b, v); else rect(P, b);
      lead(P, [[b[2], 0], [2, 0]], w);
      if (w === 1) bitInk(P, c, v);
      fit(P, (b[0] + b[2]) / 2, 0, fmt(v, w, live.radix), b[2] - b[0] - 0.3, 1.05);
      P.tint(null);
      nameOver(P, c, b);
    },
    dbtn(P, c) {
      const b = body(c), on = C.pressed && C.pressed.has(c.id);
      rect(P, b);
      bitDot(P, c, -0.5, 0, 0.62, on);
      P.line([[b[2], 0], [2, 0]]);
      nameOver(P, c, b);
    },
    dclk(P, c) {
      const b = body(c);
      bitBox(P, c, b, shown(c));
      bitInk(P, c, shown(c));
      P.line([[-1.5, 0.4], [-1.0, 0.4], [-1.0, -0.4], [-0.5, -0.4], [-0.5, 0.4], [0, 0.4], [0, -0.4], [0.5, -0.4]], 0.8);
      P.tint(null);
      P.line([[b[2], 0], [2, 0]]);
      nameOver(P, c, b);
    },
    dconst(P, c) {
      const b = body(c), w = bitsOf(c);
      P.text((b[0] + b[2]) / 2, 0, bin(+c.props.val || 0, w), 0.9);
      lead(P, [[b[2], 0], [1, 0]], w);
    },
    dout(P, c) {
      const b = body(c), w = bitsOf(c), v = shown(c) & mask(w);
      lead(P, [[-2, 0], [b[0], 0]], w);
      if (w === 1) bitDot(P, c, 0, 0, 0.8, v);
      else { rect(P, b); fit(P, (b[0] + b[2]) / 2, 0, fmt(v, w, live.radix), b[2] - b[0] - 0.3, 1.05); }
      nameOver(P, c, b);
    },
    dmux(P, c) {
      const n = muxN(c), h = n === 4 ? 4 : 2, pins = PINS.dmux(c);
      P.poly([[-1, -h], [1, -h + 1], [1, h - 1], [-1, h]]);
      for (let i = 0; i < n; i++) { lead(P, [[-2, pins[i].y], [-1, pins[i].y]], pins[i].w); if (fine(P)) P.textOut(-0.85, pins[i].y, 1, 0, pins[i].n, 0.42); }
      lead(P, [[0, pins[n].y], [0, h - 0.5]], pins[n].w);
      lead(P, [[1, 0], [2, 0]], bitsOf(c));
      if (bitsOf(c) > 1 && fine(P)) P.text(0.35, -h + 1.1, '/' + bitsOf(c), 0.4);
    },
    dadd(P, c) { block(P, c, { s: '+', size: 1.1 }); },
    dneg(P, c) { block(P, c, { s: tr('d_neg_sym'), size: 0.6 }); },
    dsplit(P, c) {
      const pins = PINS.dsplit(c), b = body(c);
      P.line([[-1, 0], [0, 0]], BUS);
      P.line([[0, b[1]], [0, b[3]]], BUS);
      for (let i = 1; i < pins.length; i++) {
        lead(P, [[0, pins[i].y], [2, pins[i].y]], pins[i].w);
        if (fine(P)) P.text(1, pins[i].y - 0.34, pins[i].n, 0.4);
      }
    },
    dlatch(P, c) { block(P, c); },
    dff(P, c) { block(P, c); },
    dreg(P, c) { block(P, c, { s: fmt(shown(c), bitsOf(c), live.radix), y: -0.2, size: bitsOf(c) > 8 || live.radix === 'bin' ? 0.55 : 0.8 }); },
    dcnt(P, c) { block(P, c, { s: fmt(shown(c), bitsOf(c), live.radix), y: -0.2, size: bitsOf(c) > 8 || live.radix === 'bin' ? 0.55 : 0.8 }); },
    drom(P, c) { block(P, c, { s: 'ROM', y: -1.2, size: 0.6 }); if (fine(P)) P.text(0, 1.2, (1 << romA(c)) + ' × ' + romD(c), 0.5); }
  };
  for (const g in GATES) SYM[g] = gate;

  // register the blocks in the catalogue of components
  for (const k in TYPES) { C.TYPES[k] = TYPES[k]; C.SYM[k] = SYM[k]; }
  // deep copy of the defaults that are arrays (the ROM table)
  const defaults = (type) => { const p = C.defaults(type); for (const k in p) if (Array.isArray(p[k])) p[k] = p[k].slice(); return p; };

  const api = { MAXW, mask, bitsOf, clampBits, fmt, bin, parse, ranges, rangeText, romA, romD, romData, GATES, PINS, EV, EDGE, MEMORY, TYPES, clockAt, clockF, live, body, boxOf, scaling, defaults, is: (type) => !!TYPES[type] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.DCS = root.DCS || {}).digital = api;
})(typeof window !== 'undefined' ? window : globalThis);
