/* A circuit that the app did not write: one written by an AI assistant, or by hand.
 *
 * Two forms are read:
 *  - the file of the app, { app, version, circuit: { comps, wires, … } }: components at their place on the grid
 *    and wires as straight pieces. It is kept as it is; what is wrong in it is said.
 *  - the form by nodes, { app, version, kind, parts: [{ type, name, …values, pins: { terminal: node } }] }: every
 *    part says which node each of its terminals is on, as in a netlist. No position and no wire: the app places
 *    the parts and draws the wires (layout, below). It is the form the guide for assistants teaches (llms.txt):
 *    a language model is bad at the geometry of a drawing, and good at a netlist.
 *
 * read(object) gives { ok, circuit, finds, title, form }: the circuit ready for app.loadCircuit, and the finds:
 * what could not be read and was left out or replaced, and what is wrong in the circuit itself (a terminal on
 * nothing, no ground…), each one a { code, …args } that text() puts in words (i18n.js: rd_<code>).
 * simple(circuit) writes a drawing in the form by nodes, with its positions: what is handed to an assistant.
 * Nothing here touches the page: it runs under Node too (tools/check.js, tests/reader.test.js). */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const G = root.DCS || {};
  const C = G.comp || require('./components.js');
  const DG = G.digital || require('./digital.js');
  const LG = G.logic || require('./logic.js');
  const N = G.netlist || require('./netlist.js');
  const U = G.units || require('./units.js');

  const HEAD = '# Circuit simulator: guide for AI assistants';
  const KINDS = ['analog', 'digital', 'power'];
  const isGnd = (s) => /^(gnd|ground|0|masse|masa|tierra)$/i.test(String(s).trim());

  /* ---------- the names of the terminals ---------- */
  // a two-terminal part: its terminals in the order of the catalogue (components.js). The others are '1' and '2'.
  const TWO = {
    vsource: ['+', '-'], acv: ['+', '-'], depv: ['+', '-'], isource: ['in', 'out'], depi: ['in', 'out'],
    diode: ['A', 'K'], schottky: ['A', 'K'], zener: ['A', 'K'], led: ['A', 'K'],
    ammeter: ['+', '-'], voltmeter: ['+', '-'], isense: ['+', '-'], vsense: ['+', '-']
  };
  // other words taken for a name (never needed by who follows the guide)
  const ALIAS = {
    '+': ['p', 'pos', 'plus', 'in+', 'noninv', 'positive'], '-': ['n', 'neg', 'minus', 'in-', 'inv', 'negative', '−'],
    A: ['anode'], K: ['cathode', 'c'], out: ['o', 'output', 'y', 'q', 'head'], in: ['i', 'input', 'a', 'd', 'tail'],
    in1: ['a', 'in0'], in2: ['b'], in3: ['c'], in4: ['d'], 1: ['a', 'p', '+'], 2: ['b', 'n', '-'],
    B: ['base'], C: ['collector', 'common', 'com'], E: ['emitter'], G: ['gate'], D: ['drain'], S: ['source'], W: ['wiper'], sel: ['s', 'select'], bus: ['in']
  };
  function pinNames(c) {
    const T = C.TYPES[c.type];
    if (T.digital) {
      const ps = T.pins(c);
      if (c.type === 'dmux') { const nd = ps.length - 2; return ps.map((p, i) => (i < nd ? 'd' + i : i === nd ? 'sel' : 'out')); }
      if (c.type === 'dsplit') return ps.map((p, i) => (i ? p.n : 'bus'));
      const ins = ps.filter(p => !p.n && p.d === 'i').length;
      let k = 0;
      return ps.map(p => p.n || (p.d === 'o' ? 'out' : ins > 1 ? 'in' + (++k) : 'in'));
    }
    const n = C.terminals(c).length;
    if (T.termNames) return T.termNames.slice(0, n).map(s => (s === '−' ? '-' : s));
    if (n === 1) return ['gnd'];
    return TWO[c.type] || ['1', '2'];
  }
  function pinIndex(c, word) {
    const names = pinNames(c), w = String(word).trim().replace(/−/g, '-');
    let i = names.indexOf(w);
    if (i < 0) i = names.findIndex(s => s.toLowerCase() === w.toLowerCase());
    if (i < 0 && /^\d+$/.test(w) && +w >= 1 && +w <= names.length) i = +w - 1;
    if (i < 0) i = names.findIndex(s => (ALIAS[s] || []).includes(w.toLowerCase()));
    return i;
  }

  /* ---------- the types and the values ---------- */
  const TYPE_ALIAS = {
    npn: ['bjt', { pol: 'npn' }], pnp: ['bjt', { pol: 'pnp' }], nmos: ['mosfet', { pol: 'nmos' }], pmos: ['mosfet', { pol: 'pmos' }],
    gnd: ['ground'], potentiometer: ['pot'], and: ['dand'], or: ['dor'], not: ['dnot'], nand: ['dnand'], nor: ['dnor'], xor: ['dxor'],
    mux: ['dmux'], dflipflop: ['dff'], counter: ['dcnt'], register: ['dreg'], adder: ['dadd'], clock: ['dclk'], voltage_source: ['vsource'], current_source: ['isource'],
    res: ['resistor'], cap: ['capacitor'], ind: ['inductor'], op_amp: ['opamp'], pushbutton: ['button']
  };
  const kindOfType = (type) => { const T = C.TYPES[type]; return T.digital ? 'digital' : T.power ? 'power' : 'analog'; };
  const RESERVED = new Set(['type', 'name', 'pins', 'at', 'x', 'y', 'rot', 'flip', 'diag', 'props', 'id', 'nodes']);
  const num = (v) => {
    if (typeof v === 'number') return v;
    if (typeof v !== 'string') return NaN;
    const s = v.trim().replace(/%$/, '');
    return s === '' ? NaN : U.parse(s);
  };
  const short = (v) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s == null ? String(v) : s.length > 40 ? s.slice(0, 37) + '…' : s; };
  /* The values of a part: what is known is kept, the rest is said (finds) and the default stays. */
  function readProps(type, given, name, finds) {
    const T = C.TYPES[type], out = C.defaults(type);
    const desc = (key) => T.props.find(q => q.key === key) || T.props.find(q => q.key.toLowerCase() === key.toLowerCase());
    // (a choice that sets other values — the colour of an LED its drop — is read first: a value given beside it wins)
    const keys = Object.keys(given).sort((a, b) => ((desc(b) || {}).onChange ? 1 : 0) - ((desc(a) || {}).onChange ? 1 : 0));
    for (const key of keys) {
      const d = desc(key);
      const v = given[key];
      if (!d) { finds.push({ code: 'badprop', name, key, keys: T.props.map(q => q.key).join(', ') || '—' }); continue; }
      if (d.type === 'select') {
        const opts = d.vals || d.options || [];
        if (!opts.length) { out[d.key] = v == null ? '' : String(v); continue; }      // (the name of another part: checked once all are read)
        const o = opts.find(q => String(q) === String(v)) !== undefined ? opts.find(q => String(q) === String(v)) : opts.find(q => String(q).toLowerCase() === String(v).toLowerCase());
        if (o === undefined) finds.push({ code: 'badopt', name, key: d.key, val: short(v), opts: opts.join(', ') });
        else { out[d.key] = o; if (d.onChange) d.onChange({ type, props: out }); }
      } else if (d.type === 'bool') out[d.key] = v === true || v === 1 || /^(true|1|yes|on)$/i.test(String(v));
      else if (d.type === 'text') out[d.key] = String(v).slice(0, 200);
      else if (d.type === 'rom') { if (Array.isArray(v)) out[d.key] = v.slice(0, 256).map(x => (typeof x === 'string' ? DG.parse(x) : Math.round(+x)) || 0); else finds.push({ code: 'badval', name, key: d.key, val: short(v) }); }
      else {
        let x = num(v);
        if (!isFinite(x)) { finds.push({ code: 'badval', name, key: d.key, val: short(v) }); continue; }
        if (d.int) x = Math.round(x);
        const lo = d.type === 'slider' ? 0 : d.min, hi = d.type === 'slider' ? 1 : d.max;
        if ((lo != null && x < lo) || (hi != null && x > hi)) {
          const used = Math.min(hi != null ? hi : x, Math.max(lo != null ? lo : x, x));
          finds.push({ code: 'range', name, key: d.key, val: short(v), used: String(used) });
          x = used;
        }
        out[d.key] = x;
      }
    }
    return out;
  }
  /* The parts another part is named by (a dependent source and its sensor, a switch and the one it follows). */
  function checkLinks(comps, finds) {
    const ckt = { comps };
    for (const c of comps) {
      if (C.isDep(c) && c.props.ctrl && !C.ctrlOf(c, ckt)) finds.push({ code: 'noctrl', name: c.name, val: short(c.props.ctrl) });
      if (C.follows && C.follows(c) && c.props.link && !C.leaderOf(c, ckt)) finds.push({ code: 'nolink', name: c.name, val: short(c.props.link) });
      if (C.vdriven && C.vdriven(c) && c.props.ctrl && !C.vctrlOf(c, ckt)) finds.push({ code: 'noctrl', name: c.name, val: short(c.props.ctrl) });
    }
  }

  /* ---------- which terminals are joined, by the drawing alone ----------
   * The rule of netlist.js: wires join at their ends, and wherever an end or a terminal lies on another wire. (Not
   * through a closed switch: that is the circuit, not the drawing.) */
  function geo(circuit) {
    const P = new Map(), par = [], pts = [];
    const pt = (x, y) => { const k = x + ',' + y; let i = P.get(k); if (i === undefined) { i = par.length; par.push(i); pts.push([x, y]); P.set(k, i); } return i; };
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const union = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
    const wires = (circuit.wires || []).filter(w => w.x1 !== w.x2 || w.y1 !== w.y2);
    const ends = wires.map(w => [pt(w.x1, w.y1), pt(w.x2, w.y2)]);
    const pins = new Map();
    for (const c of circuit.comps) pins.set(c.id, C.terminals(c).map(([x, y]) => pt(x, y)));
    wires.forEach((w, k) => {
      union(ends[k][0], ends[k][1]);
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, l2 = dx * dx + dy * dy;
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i][0] - w.x1, py = pts[i][1] - w.y1;
        if (px * dy - py * dx !== 0) continue;
        const t = px * dx + py * dy;
        if (t > 0 && t < l2) union(i, ends[k][0]);
      }
    });
    // a point of the drawing: a terminal, the end of a wire, or anywhere along a wire
    const where = (x, y) => {
      const i = P.get(x + ',' + y);
      if (i !== undefined) return i;
      const k = wires.findIndex(w => (x - w.x1) * (w.y2 - w.y1) === (y - w.y1) * (w.x2 - w.x1) && Math.min(w.x1, w.x2) <= x && x <= Math.max(w.x1, w.x2) && Math.min(w.y1, w.y2) <= y && y <= Math.max(w.y1, w.y2));
      return k < 0 ? -1 : ends[k][0];
    };
    // on a digital sheet the nodes that bear the same name are one node (logic.js)
    if (circuit.kind === 'digital') {
      const first = new Map();
      for (const nn of circuit.nodeNames || []) {
        const i = nn && nn.name ? where(nn.x, nn.y) : -1;
        if (i < 0) continue;
        if (first.has(nn.name)) union(i, first.get(nn.name)); else first.set(nn.name, i);
      }
    }
    const netOf = new Map();
    for (const [id, ps] of pins) netOf.set(id, ps.map(find));
    return { netOf, at: (x, y) => { const i = where(x, y); return i < 0 ? -1 : find(i); } };
  }

  /* ---------- placing the parts ---------- */
  const GAP = 3;
  const frame = (c) => {
    const b = C.bounds(c), pins = C.terminals(c);
    return { b, pins, x0: Math.min(b[0], ...pins.map(p => p[0])), y0: Math.min(b[1], ...pins.map(p => p[1])), x1: Math.max(b[2], ...pins.map(p => p[0])), y1: Math.max(b[3], ...pins.map(p => p[1])) };
  };
  const SOURCES = new Set(['vsource', 'isource', 'acv', 'src3']);
  // where a part of several terminals sits, so that its terminals fall on the rows of the others (y of its centre)
  const ROW = { opamp: 1, spdt: 0, rgbled: 2, src3: 3, load3: 3, bank3: 2, motor: 2, analyzer: -6 };

  /* An analog (or electrotechnics) circuit, as a textbook draws it: the reference node is a rail at the bottom,
   * what goes to it stands upright on it, what is in series lies on a row above, from the first source to the
   * right in the order the circuit is walked through; what is in parallel with something goes over it. */
  function ladder(parts, nets, ref, spread) {
    const gap = GAP + (spread || 0) * 2;
    const two = (p) => p.nets.length === 2;
    const onRef = (p, j) => ref >= 0 && p.nets[j] === ref;
    const role0 = (p) => (!two(p) ? (p.nets.length === 1 ? 'one' : 'multi') : (onRef(p, 0) || onRef(p, 1)) ? 'shunt' : 'series');
    // the terminal of a part that points up once it is placed (the node a part can hang over)
    const upNet = (p) => { const r = role0(p), t = p.c.type; return r === 'shunt' ? (onRef(p, 0) && !onRef(p, 1) ? p.nets[1] : onRef(p, 1) && !onRef(p, 0) ? p.nets[0] : -1) : t === 'bjt' ? p.nets[p.c.props.pol === 'pnp' ? 2 : 1] : t === 'mosfet' ? p.nets[p.c.props.pol === 'pmos' ? 2 : 1] : -1; };
    const upPin = (p) => p.nets.indexOf(upNet(p));
    /* A supply rail: the node of the + of a source that stands on the reference, when two parts or more go from it
     * down to the top of something (the two arms of a bridge), or one to a transistor (its collector resistor).
     * Those hang from the rail, each over what it feeds. */
    const over = new Map();
    let supply = null;
    {
      let best = null;
      for (const s of parts) {
        if (!(s.c.type === 'vsource' || s.c.type === 'acv') || !onRef(s, 1) || s.nets[0] < 0 || onRef(s, 0)) continue;
        const sup = s.nets[0], m = new Map(), taken = new Set();
        for (const p of parts) {
          if (role0(p) !== 'series' || (p.nets[0] === sup) === (p.nets[1] === sup)) continue;
          const other = p.nets[0] === sup ? p.nets[1] : p.nets[0];
          const h = other < 0 ? null : parts.find(o => o !== p && o !== s && !taken.has(o) && upNet(o) === other);
          if (h) { m.set(p, h); taken.add(h); }
        }
        if ((m.size >= 2 || Array.from(m.values()).some(h => role0(h) === 'multi')) && (!best || m.size > best.size)) { best = m; supply = s; }
      }
      if (best) for (const [p, h] of best) over.set(p, h);
    }
    /* What stands between the lower terminal of a transistor and the reference (an emitter resistor): right
     * under it, the transistor moved up to the row of the parts in series. */
    const under = new Map(), lifted = new Set();
    for (const h of parts) {
      if (h.c.type !== 'bjt' && h.c.type !== 'mosfet') continue;
      const up = upPin(h), down = up === 1 ? 2 : 1, d = h.nets[down];
      if (d < 0 || d === ref) continue;
      const p = parts.find(o => role0(o) === 'shunt' && !over.has(o) && !under.has(o) && upNet(o) === d);
      if (p) { under.set(p, [h, down]); lifted.add(h); }
    }
    const role = (p) => (over.has(p) ? 'hang' : role0(p));
    // the order: from the first source, net after net (never through the reference)
    const order = [], seenP = new Set(), seenN = new Map();
    const walk = (p0) => {
      const q = [p0];
      seenP.add(p0);
      while (q.length) {
        const p = q.shift();
        order.push(p);
        for (const n of p.nets) {
          if (n < 0 || n === ref || seenN.has(n)) continue;
          seenN.set(n, seenN.size);
          const next = nets[n].pins.map(([k]) => parts[k]).filter(o => !seenP.has(o));
          const rank = (o) => (role(o) === 'shunt' ? 0 : role(o) === 'multi' ? 1 : 2);
          for (const o of Array.from(new Set(next)).sort((a, b) => rank(a) - rank(b) || a.k - b.k)) { seenP.add(o); q.push(o); }
        }
      }
    };
    // (from the source of the signal rather than from the supply, when there are both: the input is on the left)
    const first = parts.find(p => SOURCES.has(p.c.type) && p !== supply) || parts.find(p => SOURCES.has(p.c.type)) || parts[0];
    if (first) walk(first);
    for (const p of parts) if (!seenP.has(p)) walk(p);
    const when = (n) => (n >= 0 && seenN.has(n) ? seenN.get(n) : n === ref ? -1 : 1e9);
    // what goes over something else: a series part between two terminals of one part, or beside another series part
    const host = new Map(), level = new Map();
    for (const p of order) {
      if (role(p) !== 'series' || p.nets[0] < 0 || p.nets[1] < 0 || p.nets[0] === p.nets[1]) continue;
      let h = order.find(o => o !== p && role(o) === 'multi' && o.nets.includes(p.nets[0]) && o.nets.includes(p.nets[1]));
      if (!h) h = order.slice(0, order.indexOf(p)).find(o => role(o) === 'series' && !host.has(o) && o.nets.includes(p.nets[0]) && o.nets.includes(p.nets[1]));
      if (h) { host.set(p, h); level.set(h, (level.get(h) || 0) + 1); p.lev = level.get(h); }
    }
    // a three-phase network: the lines run from the source to the right, the loads hang under them
    const three = parts.some(p => p.c.type === 'src3');
    const hung = (p) => three && (p.c.type === 'load3' || p.c.type === 'bank3' || p.c.type === 'motor');
    let cursor = 0;
    for (const p of order) {
      if (host.has(p) || over.has(p) || under.has(p)) continue;
      const c = p.c, r = role(p);
      c.flip = false;
      if (r === 'shunt') { c.rot = onRef(p, 0) && !onRef(p, 1) ? 3 : 1; c.y = 4; }
      else if (r === 'series') { c.rot = when(p.nets[1]) < when(p.nets[0]) ? 2 : 0; c.y = 0; }
      else {
        c.rot = c.type === 'pot' || hung(p) ? 1 : 0;
        c.flip = (c.type === 'bjt' && c.props.pol === 'pnp') || (c.type === 'mosfet' && c.props.pol === 'pmos');
        c.y = hung(p) ? 12 : lifted.has(p) ? 0 : ROW[c.type] != null ? ROW[c.type] : 4;
      }
      c.x = 0;
      const f = frame(c);
      c.x = Math.ceil(cursor - f.x0);
      cursor = c.x + f.x1 + gap;
    }
    for (const p of order) {
      const h = host.get(p);
      if (!h) continue;
      const c = p.c, hf = frame(h.c);
      if (role(h) === 'series') c.rot = h.nets[0] === p.nets[0] ? h.c.rot : (h.c.rot + 2) % 4;
      else { const xOf = (n) => hf.pins[h.nets.indexOf(n)][0]; c.rot = xOf(p.nets[0]) <= xOf(p.nets[1]) ? 0 : 2; }
      c.flip = false;
      c.x = Math.round((hf.b[0] + hf.b[2]) / 2); c.y = Math.ceil(hf.y0) - 4 - (p.lev - 1) * 4;
    }
    for (const [p, [h, down]] of under) {
      const c = p.c, [dx] = frame(h.c).pins[down];
      c.flip = false; c.rot = onRef(p, 0) && !onRef(p, 1) ? 3 : 1;
      c.x = dx; c.y = 4;
    }
    for (const [p, h] of over) {
      const c = p.c, [ux, uy] = frame(h.c).pins[upPin(h)];
      c.flip = false; c.rot = p.nets[0] === upNet(h) ? 3 : 1;
      c.x = ux; c.y = uy - 4;
    }
    // (nothing over anything: what was put over a part moves up until it is clear)
    const fs = () => order.map(o => [o, frame(o.c)]);
    for (const p of order) {
      if (!host.has(p)) continue;
      for (let s = 0; s < 12; s++) {
        const f = frame(p.c);
        if (!fs().some(([o, g]) => o !== p && f.x0 - 1 < g.x1 && g.x0 - 1 < f.x1 && f.y0 - 1 < g.y1 && g.y0 - 1 < f.y1)) break;
        p.c.y -= 2;
      }
    }
    return order;
  }

  /* A digital sheet: the blocks in columns, by how far they are from the inputs; in a column, in the order of
   * what drives them. */
  function columns(parts, nets, spread) {
    const dir = (p, j) => { const q = C.TYPES[p.c.type].pins(p.c)[j]; return q.d === 'x' ? (j === 0 ? 'i' : 'o') : q.d; };
    const drivers = (p) => { const out = []; p.nets.forEach((n, j) => { if (n >= 0 && dir(p, j) === 'i') for (const [k, jj] of nets[n].pins) if (parts[k] !== p && dir(parts[k], jj) === 'o') out.push(parts[k]); }); return out; };
    const depth = new Map(), busy = new Set();
    const dep = (p) => {
      if (depth.has(p)) return depth.get(p);
      if (busy.has(p)) return -1;
      busy.add(p);
      let d = 0;
      for (const o of drivers(p)) d = Math.max(d, dep(o) + 1);
      busy.delete(p); depth.set(p, d);
      return d;
    };
    parts.forEach(dep);
    const nCol = Math.max(0, ...parts.map(p => depth.get(p))) + 1;
    const chan = 4 + Math.min(6, Math.ceil(nets.length / 2)) + (spread || 0) * 3;
    let left = 0;
    for (let d = 0; d < nCol; d++) {
      const col = parts.filter(p => depth.get(p) === d);
      for (const p of col) { p.c.rot = 0; p.c.flip = false; p.c.x = 0; p.c.y = 0; }
      const bary = (p) => { const ys = drivers(p).map(o => o.c.y); return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null; };
      const key = new Map(col.map(p => [p, bary(p)]));
      col.sort((a, b) => (key.get(a) == null || key.get(b) == null ? 0 : key.get(a) - key.get(b)) || a.k - b.k);
      let y = 0, w = 0;
      for (const p of col) {
        const f = frame(p.c);
        p.c.x = Math.ceil(left - f.x0); p.c.y = Math.ceil(y - f.y0);
        y = p.c.y + f.y1 + 2 + (spread || 0);
        w = Math.max(w, p.c.x + f.x1 - left);
      }
      const mid = Math.round((y - 2) / 2);
      for (const p of col) p.c.y -= mid;
      left += Math.ceil(w) + chan;
    }
  }

  /* A part without a place, among parts that have one: the free spot nearest to what it is joined to. */
  function squeeze(p, parts, nets) {
    const placed = parts.filter(o => o !== p && o.put);
    const near = placed.filter(o => o.nets.some(n => n >= 0 && p.nets.includes(n)));
    const from = near.length ? near : placed;
    const cx = from.length ? from.reduce((a, o) => a + o.c.x, 0) / from.length : 0, cy = from.length ? from.reduce((a, o) => a + o.c.y, 0) / from.length : 0;
    const c = p.c;
    c.rot = C.TYPES[c.type].defRot || 0; c.flip = false; c.x = 0; c.y = 0;
    const f0 = frame(c), boxes = placed.map(o => frame(o.c));
    const free = (x, y) => boxes.every(b => x + f0.x1 + 2 < b.x0 || x + f0.x0 - 2 > b.x1 || y + f0.y1 + 2 < b.y0 || y + f0.y0 - 2 > b.y1);
    let best = null;
    for (let r = 0; r <= 60 && !best; r += 2) {
      for (let dx = -r; dx <= r; dx += 2) for (let dy = -r; dy <= r; dy += 2) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = Math.round(cx) + dx, y = Math.round(cy) + dy;
        if (free(x, y) && (!best || Math.abs(dx) + Math.abs(dy) < best[2])) best = [x, y, Math.abs(dx) + Math.abs(dy)];
      }
    }
    if (best) { c.x = best[0]; c.y = best[1]; }
    p.put = true;
  }

  /* ---------- drawing the wires ----------
   * On the grid, net after net, by a shortest-path search: a wire goes round the parts, never runs along the wire
   * of another node and crosses one only straight (a crossing is not a junction: netlist.js joins wires at their
   * ends). Each terminal is led to what is already drawn of its node. */
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const TURN = 2, CROSS = 5;
  function Heap() {
    const a = [];
    return {
      push(k, v) { a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } },
      pop() { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; },
      get size() { return a.length; }
    };
  }
  function draw(parts, nets, extra, flags, tight) {
    const frames = parts.map(p => frame(p.c)).concat((extra || []).map(frame));
    const M = 6;
    const X0 = Math.floor(Math.min(...frames.map(f => f.x0))) - M, Y0 = Math.floor(Math.min(...frames.map(f => f.y0))) - M;
    const W = Math.ceil(Math.max(...frames.map(f => f.x1))) + M - X0 + 1, H = Math.ceil(Math.max(...frames.map(f => f.y1))) + M - Y0 + 1;
    const ix = (x, y) => (y - Y0) * W + (x - X0), inside = (x, y) => x >= X0 && y >= Y0 && x < X0 + W && y < Y0 + H;
    const blk = new Uint8Array(W * H), near = new Uint8Array(W * H), pinNet = new Int32Array(W * H), wnet = new Int32Array(W * H), wdir = new Uint8Array(W * H), out = new Int8Array(W * H).fill(-1);
    const NOBODY = 1 << 30;
    const body = (c, f, netsOf) => {
      // (tight, a drawing that keeps the places a person gave: parts stand edge to edge there, and a wire may
      // run along the edge of a box)
      const lo = (v) => (tight && Number.isInteger(v) ? v + 1 : Math.ceil(v)), hi = (v) => (tight && Number.isInteger(v) ? v - 1 : Math.floor(v));
      for (let x = lo(f.b[0]); x <= hi(f.b[2]); x++) for (let y = lo(f.b[1]); y <= hi(f.b[3]); y++) blk[ix(x, y)] = 1;
      f.pins.forEach(([px, py], j) => {
        // the side its terminal sticks out of, and its lead from there to the body
        const d = [f.b[2] - px, f.b[3] - py, px - f.b[0], py - f.b[1]];
        const o = d.indexOf(Math.min(...d));
        out[ix(px, py)] = o;
        let x = px, y = py;
        for (let s = 0; s < 6 && (x < f.b[0] || x > f.b[2] || y < f.b[1] || y > f.b[3]); s++) { blk[ix(x, y)] = 1; x -= DIRS[o][0]; y -= DIRS[o][1]; }
        const n = netsOf ? netsOf[j] : -1;
        // (two terminals on one point: of one node, or nobody's)
        pinNet[ix(px, py)] = pinNet[ix(px, py)] && pinNet[ix(px, py)] !== n + 1 ? NOBODY : n >= 0 ? n + 1 : NOBODY;
      });
    };
    parts.forEach((p, k) => body(p.c, frames[k], p.nets));
    (extra || []).forEach((c, k) => body(c, frames[parts.length + k], c.nets));
    for (let y = Y0; y < Y0 + H; y++) for (let x = X0; x < X0 + W; x++) if (!blk[ix(x, y)]) for (const [dx, dy] of DIRS) if (inside(x + dx, y + dy) && blk[ix(x + dx, y + dy)] && !pinNet[ix(x + dx, y + dy)]) near[ix(x, y)] = 1;
    const wires = [], failed = [];
    const dist = new Float64Array(W * H * 4), prev = new Int32Array(W * H * 4);
    /* from a terminal to what is drawn of its node (tree: the points it may end on) */
    const path = (m, sx, sy, tree) => {
      dist.fill(Infinity);
      const heap = Heap(), s0 = ix(sx, sy);
      const step = (from, d, cost, state) => {
        const x = X0 + (from % W) + DIRS[d][0], y = Y0 + Math.floor(from / W) + DIRS[d][1];
        if (!inside(x, y)) return;
        const q = ix(x, y), mine = pinNet[q] === m + 1;
        let c = cost + 1 + near[q];
        if (!mine) {
          if (blk[q] || pinNet[q]) return;
          if (wnet[q] && wnet[q] !== m + 1) { if (wnet[q] < 0 || wdir[q] !== (d % 2 ? 1 : 2)) return; c += CROSS; }
        }
        const s = q * 4 + d;
        if (c < dist[s]) { dist[s] = c; prev[s] = state; heap.push(c, s); }
      };
      for (let d = 0; d < 4; d++) step(s0, d, out[s0] === d ? 0 : 2, -1);
      while (heap.size) {
        const [c, s] = heap.pop();
        if (c > dist[s]) continue;
        const q = s >> 2, d = s & 3, crossing = wnet[q] && wnet[q] !== m + 1 && pinNet[q] !== m + 1;
        if (!crossing && tree.has(q)) {
          const pts = [];
          for (let t = s; t !== -1; t = prev[t]) pts.push(t >> 2);
          pts.push(s0);
          return pts.reverse();
        }
        for (let e = 0; e < 4; e++) {
          if (e === (d + 2) % 4 || (crossing && e !== d)) continue;
          step(q, e, c + (e === d ? 0 : TURN), s);
        }
      }
      return null;
    };
    const lay = (m, pts, tree) => {
      for (let i = 0; i < pts.length; i++) {
        const q = pts[i], a = i > 0 ? pts[i] - pts[i - 1] : 0, b = i + 1 < pts.length ? pts[i + 1] - pts[i] : 0;
        if (wnet[q] && wnet[q] !== m + 1) { wnet[q] = -1; continue; }       // a crossing: nobody ends or turns here any more
        wnet[q] = m + 1;
        wdir[q] |= a && a === b ? (Math.abs(a) === 1 ? 1 : 2) : 4;
        tree.add(q);
      }
      let a = 0;
      for (let i = 1; i <= pts.length; i++) {
        if (i < pts.length && pts[i] - pts[i - 1] === pts[a + 1] - pts[a]) continue;
        const p = pts[a], q = pts[i - 1];
        wires.push({ x1: X0 + (p % W), y1: Y0 + Math.floor(p / W), x2: X0 + (q % W), y2: Y0 + Math.floor(q / W), net: m });
        a = i - 1;
      }
    };
    const pinsOf = (m) => {
      const out = [];
      parts.forEach(p => p.nets.forEach((n, j) => { if (n === m) out.push(C.terminals(p.c)[j]); }));
      (extra || []).forEach(c => c.nets.forEach((n, j) => { if (n === m) out.unshift(C.terminals(c)[j]); }));
      return out;
    };
    const span = (m) => { const ps = pinsOf(m); return ps.length < 2 ? 0 : (Math.max(...ps.map(p => p[0])) - Math.min(...ps.map(p => p[0]))) + (Math.max(...ps.map(p => p[1])) - Math.min(...ps.map(p => p[1]))); };
    const named = [], FAR = 12;
    // the name of its node on a terminal: at the end of a short wire that leaves it, where there is room for one
    // (a terminal that wires already reach bears the name where it stands)
    const flag = (m, x, y, tree) => {
      const o = out[ix(x, y)], pts = [ix(x, y)];
      if (o >= 0 && tree.size < 2) {
        for (let k = 1; k <= 2; k++) { const px = x + DIRS[o][0] * k, py = y + DIRS[o][1] * k, q = inside(px, py) ? ix(px, py) : -1; if (q < 0 || blk[q] || pinNet[q] || wnet[q]) break; pts.push(q); }
      }
      if (pts.length > 1) lay(m, pts, tree);
      const e = pts[pts.length - 1];
      named.push([m, X0 + (e % W), Y0 + Math.floor(e / W)]);
    };
    const todo = nets.map((n, m) => m).filter(m => pinsOf(m).length > 1).sort((a, b) => (nets[a].gnd ? 1 : 0) - (nets[b].gnd ? 1 : 0) || span(a) - span(b));
    for (const m of todo) {
      // (the terminals of a node, in groups joined by wires; on a digital sheet there may be several, which
      // then bear the name of the node)
      const ps = pinsOf(m), groups = [{ tree: new Set([ix(ps[0][0], ps[0][1])]), at: ps[0] }];
      const rest = ps.slice(1).sort((a, b) => Math.abs(a[0] - ps[0][0]) + Math.abs(a[1] - ps[0][1]) - Math.abs(b[0] - ps[0][0]) - Math.abs(b[1] - ps[0][1]));
      for (const [x, y] of rest) {
        if (groups.some(g => g.tree.has(ix(x, y)))) continue;
        const all = groups.length === 1 ? groups[0].tree : new Set([].concat(...groups.map(g => Array.from(g.tree))));
        const pts = path(m, x, y, all);
        // a digital sheet joins the nodes of one name: where no wire gets through (or, in a drawing that keeps
        // its places, where a node the writer shows by its name would need a long wire), the terminal starts a
        // group of its own, as the person would do
        if (flags && (!pts || (flags === 'far' && nets[m].tag && pts.length > FAR))) groups.push({ tree: new Set([ix(x, y)]), at: [x, y] });
        else if (pts) lay(m, pts, groups.find(g => g.tree.has(pts[pts.length - 1])).tree);
        else failed.push(m);
      }
      if (groups.length > 1) for (const g of groups) flag(m, g.at[0], g.at[1], g.tree);
    }
    return { wires, failed: Array.from(new Set(failed)), named };
  }

  /* The parts placed and wired: { comps, wires, failed (nets a wire is missing of), placedByApp }. */
  function layout(parts, nets, kind, keepPlaces) {
    const ref = nets.findIndex(n => n.gnd);
    let refNet = ref;
    if (refNet < 0 && kind !== 'digital') {
      // no ground: the node of the − of the first source, else the one with most terminals
      const src = parts.find(p => SOURCES.has(p.c.type) && p.nets.length === 2 && p.nets[1] >= 0);
      refNet = src ? src.nets[1] : nets.reduce((b, n, m) => (b < 0 || n.pins.length > nets[b].pins.length ? m : b), -1);
    }
    let best = null;
    const nNets = nets.length, was = parts.map(p => p.nets.slice()), refPins = ref >= 0 ? nets[ref].pins.slice() : [];
    for (let tryN = 0; tryN < (keepPlaces ? 1 : 3); tryN++) {
      nets.length = nNets;
      parts.forEach((p, k) => { p.nets = was[k].slice(); });
      if (ref >= 0) nets[ref].pins = refPins.slice();
      if (!keepPlaces) { if (kind === 'digital') columns(parts, nets, tryN); else ladder(parts, nets, refNet, tryN); }
      const extra = [];
      if (ref >= 0 && nets[ref].pins.length && kind !== 'digital') {
        const frames = parts.map(p => frame(p.c));
        const ground = (x, y, n) => ({ id: 'gnd', type: 'ground', name: '', x, y, rot: 0, flip: false, props: {}, nets: [n] });
        // a terminal that sticks out sideways of a part of several terminals (the + of an op-amp): a ground symbol
        // of its own beside it, rather than a wire all the way to the rail
        if (!keepPlaces) for (const [k, j] of refPins) {
          const f = frames[k];
          if (f.pins.length < 3) continue;
          const [px, py] = f.pins[j], side = px <= f.b[0] ? -1 : px >= f.b[2] ? 1 : 0;
          if (!side) continue;
          const g = ground(px + side, py + 2, nets.length), gf = frame(g);
          if (frames.some((o, i) => i !== k && gf.x0 - 1 <= o.x1 && o.x0 <= gf.x1 + 1 && gf.y0 - 1 <= o.y1 && o.y0 <= gf.y1 + 1)) continue;
          nets.push({ name: 'GND', gnd: true, pins: [[k, j]] });
          nets[ref].pins = nets[ref].pins.filter(q => !(q[0] === k && q[1] === j));
          parts[k].nets[j] = nets.length - 1;
          extra.push(g);
        }
        // the ground symbol of the rail: under the first terminal of the ground node, below everything
        if (nets[ref].pins.length) {
          const ps = nets[ref].pins.map(([k, j]) => frames[k].pins[j]);
          const low = Math.ceil(Math.max(...frames.map(f => f.y1)));
          const rail = keepPlaces ? low + 2 : Math.max(8, low + 2);
          const p = keepPlaces ? ps.reduce((a, b) => (b[1] > a[1] ? b : a)) : ps[0];
          let gx = p[0];
          // (not under a part that hangs lower than the terminal)
          const clear = (x) => frames.every(f => x + 1 < f.x0 || x - 1 > f.x1 || f.y1 <= p[1] + 0.01 || f.pins.some(q => q[0] === x && q[1] === p[1]));
          for (let s = 0; s < 40 && !clear(gx); s++) gx = p[0] + (s % 2 ? -1 : 1) * (1 + (s >> 1));
          extra.push(ground(gx, rail, ref));
        }
      }
      const r = draw(parts, nets, extra, kind === 'digital' ? (keepPlaces ? 'far' : 'fail') : null, keepPlaces);
      const res = { wires: r.wires, failed: r.failed, extra, named: r.named };
      const score = (q) => q.failed.length * 100 + q.named.length;
      if (!best || score(res) < score(best.res)) best = { res, places: parts.map(p => [p.c.x, p.c.y, p.c.rot, p.c.flip]) };
      if (!r.failed.length && !r.named.length) break;
    }
    parts.forEach((p, k) => { [p.c.x, p.c.y, p.c.rot, p.c.flip] = best.places[k]; });
    return best.res;
  }

  /* ---------- reading ---------- */
  const pinWord = (p, j) => p.c.name + '.' + pinNames(p.c)[j];
  /* What is wrong in a circuit as it is drawn (either form, once it is a drawing): terminals on nothing, no
   * ground; on a digital sheet, what its engine says. */
  function inspect(circuit, finds, said) {
    const kind = circuit.kind || 'analog', g = geo(circuit);
    const label = (c) => c.name || c.type;
    if (kind === 'digital') {
      let m = null;
      try { m = LG.compile(circuit, N.build(circuit)); } catch (e) { m = null; }
      if (!m) return;
      const nm = (id) => { const c = circuit.comps.find(x => x.id === id); return c ? label(c) : id; };
      const pin = (i) => nm(i.id) + (i.name ? '.' + i.name : '');
      const of = (k) => m.issues.filter(i => i.kind === k), uniq = (a) => Array.from(new Set(a));
      if (of('open').length) finds.push({ code: 'd_open', pins: uniq(of('open').map(pin)).join(', ') });
      for (const i of of('width')) finds.push({ code: 'd_width', pin: pin(i), want: i.want, got: i.got });
      for (const i of of('multi')) finds.push({ code: 'd_multi', names: uniq([nm(i.id), nm(i.other)]).join(', ') });
      for (const i of of('range')) finds.push({ code: 'd_range', name: nm(i.id), r: i.name, w: i.w });
      if (m.osc) finds.push({ code: 'd_osc' });
      return;
    }
    const count = new Map();
    for (const ps of g.netOf.values()) for (const n of ps) count.set(n, (count.get(n) || 0) + 1);
    const loose = [];
    for (const c of circuit.comps) {
      if (c.type === 'analyzer' || c.type === 'ground') continue;
      const names = pinNames(c);
      g.netOf.get(c.id).forEach((n, j) => {
        if (count.get(n) > 1) return;
        if ((c.type === 'src3' || c.type === 'load3') && j === 3) return;          // (a network of three wires)
        loose.push(label(c) + '.' + names[j]);
      });
    }
    if (loose.length && !said) finds.push({ code: 'loose', pins: loose.join(', ') });
    const resOnly = circuit.comps.every(c => c.type === 'resistor' || c.type === 'pot');
    if (kind === 'analog' && circuit.comps.length && !resOnly && !circuit.comps.some(c => c.type === 'ground')) finds.push({ code: 'noground' });
  }

  function readNative(c, finds) {
    const kind = KINDS.includes(c.kind) ? c.kind : 'analog';
    const out = Object.assign({}, c, { comps: [], wires: [] });
    if (kind === 'analog') delete out.kind;
    let k = 0;
    const ids = new Set();
    for (const q of c.comps) {
      const name = q && q.name ? String(q.name) : (q && q.type) || '?';
      if (!q || typeof q !== 'object' || !C.TYPES[q.type]) { finds.push({ code: 'notype', name, type: short(q && q.type) }); continue; }
      if (!C.sheetOK(q.type, kind)) { finds.push({ code: 'sheet', name, type: q.type, kind }); continue; }
      if (!isFinite(+q.x) || !isFinite(+q.y)) { finds.push({ code: 'noplace', name }); continue; }
      // (its values are kept as they are, also those this version does not show; a number that is not one is said)
      const given = q.props && typeof q.props === 'object' ? q.props : {}, props = Object.assign(C.defaults(q.type), given);
      for (const d of C.TYPES[q.type].props) if (!d.type && d.key in given && !isFinite(num(given[d.key]))) { finds.push({ code: 'badval', name, key: d.key, val: short(given[d.key]) }); props[d.key] = d.def; } else if (!d.type && typeof given[d.key] === 'string') props[d.key] = num(given[d.key]);
      let id = q.id != null ? String(q.id) : 'c' + (++k);
      while (ids.has(id)) id = 'c' + (++k);
      ids.add(id);
      out.comps.push(Object.assign({}, q, { id, name: q.name == null ? '' : String(q.name), x: Math.round(+q.x), y: Math.round(+q.y), rot: ((Math.round(+q.rot || 0) % 4) + 4) % 4, flip: !!q.flip, props }));
    }
    // wires: pieces { x1, y1, x2, y2 }, [x1, y1, x2, y2], or a line through several points [[x, y], …]
    let bad = 0;
    const piece = (x1, y1, x2, y2) => { if ([x1, y1, x2, y2].every(v => isFinite(+v))) out.wires.push({ id: 'w' + (++k), x1: Math.round(+x1), y1: Math.round(+y1), x2: Math.round(+x2), y2: Math.round(+y2) }); else bad++; };
    for (const w of c.wires) {
      if (Array.isArray(w) && w.length >= 2 && w.every(Array.isArray)) for (let i = 0; i + 1 < w.length; i++) piece(w[i][0], w[i][1], w[i + 1][0], w[i + 1][1]);
      else if (Array.isArray(w) && w.length === 4) piece(w[0], w[1], w[2], w[3]);
      else if (w && typeof w === 'object') piece(w.x1, w.y1, w.x2, w.y2);
      else bad++;
    }
    if (bad) finds.push({ code: 'badwire', n: bad });
    checkLinks(out.comps, finds);
    return out;
  }

  function readSimple(o, finds) {
    const list = o.parts.filter(q => q && typeof q === 'object');
    // the kind of sheet: said, or that of its parts
    const typeOf = (q) => { const t = String(q.type || '').trim(); return C.TYPES[t] ? [t, {}] : TYPE_ALIAS[t.toLowerCase()] ? [TYPE_ALIAS[t.toLowerCase()][0], TYPE_ALIAS[t.toLowerCase()][1] || {}] : [null, {}]; };
    let kind = KINDS.includes(o.kind) ? o.kind : null;
    if (!kind) {
      // (the parts vote, those that go on one kind of sheet only)
      const n = { analog: 0, digital: 0, power: 0 };
      for (const q of list) { const t = typeOf(q)[0]; if (!t || t === 'ground') continue; const on = KINDS.filter(kd => C.sheetOK(t, kd)); if (on.length === 1) n[on[0]]++; }
      kind = n.digital > n.analog + n.power ? 'digital' : n.power > n.analog ? 'power' : 'analog';
    }
    const parts = [], names = new Map(), grounds = [];
    let k = 0;
    for (const q of list) {
      const [type, preset] = typeOf(q);
      let name = q.name != null && String(q.name).trim() ? String(q.name).trim().slice(0, 24) : '';
      if (!type) { finds.push({ code: 'notype', name: name || '?', type: short(q.type) }); continue; }
      if (!C.sheetOK(type, kind)) { finds.push({ code: 'sheet', name: name || type, type, kind }); continue; }
      if (type === 'clamp') { finds.push({ code: 'clamp', name: name || type }); continue; }
      if (type === 'ground') { grounds.push(q); continue; }
      const prefix = C.TYPES[type].prefix;
      if (!name) { let i = 1; while (names.has((prefix + i).toLowerCase())) i++; name = prefix + i; }
      if (names.has(name.toLowerCase())) { let i = 2; while (names.has((name + '_' + i).toLowerCase())) i++; finds.push({ code: 'dupname', name, used: name + '_' + i }); name = name + '_' + i; }
      const given = Object.assign({}, preset);
      for (const key of Object.keys(q)) if (!RESERVED.has(key)) given[key] = q[key];
      if (q.props && typeof q.props === 'object') Object.assign(given, q.props);
      const c = { id: 'c' + (++k), type, name, x: 0, y: 0, rot: 0, flip: false, props: readProps(type, given, name, finds) };
      // (the voltage and the current at t = 0: + on the first terminal, whichever way the part is drawn)
      if (C.isDyn(c)) c.refV = 0;
      const p = { c, k: parts.length, q, nets: C.terminals(c).map(() => -1), put: false };
      const at = Array.isArray(q.at) ? q.at : q.x != null && q.y != null ? [q.x, q.y] : null;
      if (at && isFinite(+at[0]) && isFinite(+at[1])) {
        c.x = Math.round(+at[0]); c.y = Math.round(+at[1]);
        const r = +q.rot || 0;
        c.rot = ((Math.round(Math.abs(r) >= 45 ? r / 90 : r) % 4) + 4) % 4; c.flip = !!q.flip;
        if (q.diag && kind === 'power' && C.diagOK(type)) c.diag = true;
        p.put = true;
      }
      names.set(name.toLowerCase(), p);
      parts.push(p);
    }
    checkLinks(parts.map(p => p.c), finds);
    // the nodes: each terminal names its own (pins); a list of nodes is read too (nets: [["V1.+", "R1.1"], …])
    const nets = [], byName = new Map();
    const netOf = (word) => {
      const w = String(word).trim(), key = isGnd(w) ? '\u0000gnd' : w.toLowerCase();
      if (!byName.has(key)) { byName.set(key, nets.length); nets.push({ name: isGnd(w) ? 'GND' : w, gnd: isGnd(w), pins: [] }); }
      return byName.get(key);
    };
    const merge = (a, b) => {            // (a terminal given two nodes: they are one)
      if (a === b) return a;
      for (const p of parts) p.nets = p.nets.map(n => (n === b ? a : n));
      nets[a].pins = nets[a].pins.concat(nets[b].pins); nets[b].pins = [];
      nets[a].gnd = nets[a].gnd || nets[b].gnd;
      if (nets[b].gnd) nets[a].name = 'GND';
      for (const [key, v] of byName) if (v === b) byName.set(key, a);
      return a;
    };
    const join = (p, j, n) => { if (p.nets[j] === n) return; if (p.nets[j] >= 0) return void merge(p.nets[j], n); p.nets[j] = n; nets[n].pins.push([p.k, j]); };
    for (const p of parts) {
      const pins = p.q.pins && typeof p.q.pins === 'object' ? p.q.pins : null;
      if (Array.isArray(pins) || Array.isArray(p.q.nodes)) (Array.isArray(pins) ? pins : p.q.nodes).forEach((w, j) => { if (j < p.nets.length && w != null && String(w).trim()) join(p, j, netOf(w)); });
      else if (pins) for (const word of Object.keys(pins)) {
        if (pins[word] == null || !String(pins[word]).trim()) continue;
        const j = pinIndex(p.c, word);
        if (j < 0) finds.push({ code: 'badpin', name: p.c.name, pin: short(word), pins: pinNames(p.c).join(', ') });
        else join(p, j, netOf(pins[word]));
      }
    }
    for (const q of grounds) { const pins = q.pins && typeof q.pins === 'object' ? Object.values(q.pins) : Array.isArray(q.nodes) ? q.nodes : []; for (const w of pins) if (w != null && String(w).trim()) merge(netOf('GND'), netOf(w)); }
    if (Array.isArray(o.nets)) for (const raw of o.nets) {
      const words = Array.isArray(raw) ? raw : raw && Array.isArray(raw.pins) ? raw.pins : [];
      let n = raw && !Array.isArray(raw) && raw.name ? netOf(raw.name) : -1;
      for (const word of words) {
        const w = String(word).trim();
        if (isGnd(w)) { n = n < 0 ? netOf('GND') : merge(netOf('GND'), n); continue; }
        const dot = w.lastIndexOf('.'), p = dot > 0 ? names.get(w.slice(0, dot).toLowerCase()) : null;
        if (!p) { finds.push({ code: 'badref', ref: short(w) }); continue; }
        const j = pinIndex(p.c, w.slice(dot + 1));
        if (j < 0) { finds.push({ code: 'badpin', name: p.c.name, pin: short(w.slice(dot + 1)), pins: pinNames(p.c).join(', ') }); continue; }
        if (n < 0) n = p.nets[j] >= 0 ? p.nets[j] : netOf('\u0001' + nets.length);
        join(p, j, n);
        n = p.nets[j];
      }
    }
    const circuit = { comps: parts.map(p => p.c), wires: [] };
    if (kind !== 'analog') circuit.kind = kind;
    if (!parts.length) return circuit;
    // an electrotechnics sheet: its network, and its frequency in every source and load (the app keeps them equal)
    if (kind === 'power' && o.ac && typeof o.ac === 'object' && [o.ac.f, o.ac.V, o.ac.U].every(v => isFinite(+v) && +v > 0)) {
      circuit.ac = { f: +o.ac.f, V: +o.ac.V, U: +o.ac.U };
      for (const p of parts) if (C.TYPES[p.c.type].power && 'f' in p.c.props) p.c.props.f = circuit.ac.f;
    }
    // the terminals on nothing: one that names no node, or a node that no other terminal names (a slip of the pen)
    if (kind !== 'digital') {
      const loose = [], alone = [];
      for (const p of parts) p.nets.forEach((n, j) => {
        if (p.c.type === 'analyzer' || ((p.c.type === 'src3' || p.c.type === 'load3') && j === 3)) return;
        if (n < 0 || (!nets[n].gnd && nets[n].pins.length < 2 && nets[n].name.charCodeAt(0) < 32)) loose.push(pinWord(p, j));
        else if (!nets[n].gnd && nets[n].pins.length < 2) alone.push(pinWord(p, j) + ' (' + nets[n].name + ')');
      });
      if (loose.length) finds.push({ code: 'loose', pins: loose.join(', ') });
      if (alone.length) finds.push({ code: 'alone', pins: alone.join(', ') });
    }
    // the places: those given, when every part has one and none is over another; else the app's
    let keep = parts.every(p => p.put);
    if (keep) {
      const fs = parts.map(p => frame(p.c));
      // (the middle of their bodies: in a drawing parts touch by their terminals, and the box of one often reaches into that of its neighbour)
      const S = 0.75, over = fs.some((a, i) => fs.some((b, j) => j > i && a.b[0] + S < b.b[2] - S && b.b[0] + S < a.b[2] - S && a.b[1] + S < b.b[3] - S && b.b[1] + S < a.b[3] - S));
      if (over) { keep = false; finds.push({ code: 'overlap' }); for (const p of parts) p.put = false; }
    } else if (parts.some(p => p.put) && parts.filter(p => !p.put).length <= Math.max(3, parts.length / 3)) {
      for (const p of parts) if (!p.put) squeeze(p, parts, nets);        // (a few new parts in a drawing that has its places)
      keep = true;
    }
    // the nodes to show by their name on the drawing
    const tags = new Set((Array.isArray(o.tags) ? o.tags : []).map(s => String(s).trim().toLowerCase()));
    for (const n of nets) if (tags.has(n.name.toLowerCase())) n.tag = true;
    const L = layout(parts, nets, kind, keep);
    let w = 0;
    circuit.wires = L.wires.map(q => ({ id: 'w' + (++w), x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2 }));
    for (const g of L.extra) circuit.comps.push({ id: 'c' + (++k), type: 'ground', name: '', x: g.x, y: g.y, rot: 0, flip: false, props: {} });
    if (L.failed.length) finds.push({ code: 'noroute', pins: L.failed.map(m => nets[m].pins.map(([i, j]) => pinWord(parts[i], j)).join(' – ')).join('; ') });
    // the names of the nodes (those the writer chose), and those to show on the drawing (tags)
    const nn = [];
    // (a digital node whose terminals bear its name in place of a wire: a name of its own if it had none)
    const flagged = new Set(L.named.map(q => q[0]));
    let auto = 0;
    const takenNames = new Set(nets.map(n => n.name.toLowerCase()));
    for (const m of flagged) if (nets[m].name.charCodeAt(0) < 32 || nets[m].name.length > 12) { let w; do { w = 'N' + (++auto); } while (takenNames.has(w.toLowerCase())); nets[m].name = w; }
    const written = new Set(Array.from(flagged, m => nets[m].name));
    nets.forEach((n, m) => {
      // (a digital sheet shows every name it holds, as a flag: only those the writer asked to see)
      if (n.gnd || !n.pins.length || n.name.charCodeAt(0) < 32 || flagged.has(m) || (kind === 'digital' && !n.tag)) return;
      const [x, y] = C.terminals(parts[n.pins[0][0]].c)[n.pins[0][1]];
      // (the app keeps 12 characters of a name; two names that would then be the same are not written: on a
      // digital sheet they would join their nodes)
      const short = n.name.slice(0, 12);
      if (written.has(short)) return;
      written.add(short);
      nn.push(Object.assign({ x, y, name: short }, n.tag ? { tag: true } : {}));
    });
    for (const [m, x, y] of L.named) nn.push({ x, y, name: nets[m].name, tag: true });
    if (nn.length) circuit.nodeNames = nn;
    if (kind === 'digital') { if (o.radix) circuit.radix = o.radix; if (o.chrono) circuit.chrono = 1; }
    if (o.sim && typeof o.sim === 'object') circuit.sim = o.sim;
    // the notes: where they are said to be, else in a row under the drawing
    if (Array.isArray(o.notes)) {
      const fs = circuit.comps.map(frame);
      let x = Math.floor(Math.min(...fs.map(f => f.x0))), y = Math.ceil(Math.max(...fs.map(f => f.y1))) + 4;
      circuit.notes = o.notes.filter(q => q && typeof q === 'object').slice(0, 12).map((q, i) => {
        const wd = Math.max(160, Math.min(520, Math.round(+q.w) || 300));
        const at = Array.isArray(q.at) && isFinite(+q.at[0]) && isFinite(+q.at[1]) ? [+q.at[0], +q.at[1]] : q.x != null && q.y != null && isFinite(+q.x) && isFinite(+q.y) ? [+q.x, +q.y] : null;
        const n = { id: 'n' + (i + 1), x: at ? at[0] : x, y: at ? at[1] : y, w: wd, title: q.title == null ? '' : q.title, text: q.text == null ? '' : q.text };
        if (q.open === false) n.open = false;
        if (!at) x += Math.ceil(wd / 20) + 1;
        return n;
      });
    }
    return circuit;
  }

  /** What was written → the circuit and the finds. ok: false when it is not a circuit at all. */
  function read(o) {
    const finds = [];
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, finds };
    const c = o.circuit && typeof o.circuit === 'object' ? o.circuit : o;
    let circuit = null, form = null;
    if (Array.isArray(c.comps) && Array.isArray(c.wires)) { form = 'native'; circuit = readNative(c, finds); }
    else if (Array.isArray(c.parts)) { form = 'simple'; circuit = readSimple(c, finds); }
    else return { ok: false, finds };
    if (!circuit.comps.length) finds.push({ code: 'empty' });
    else inspect(circuit, finds, form === 'simple');
    const title = typeof c.title === 'string' && c.title.trim() ? c.title.trim().slice(0, 40) : typeof o.title === 'string' && o.title.trim() ? o.title.trim().slice(0, 40) : '';
    return { ok: true, circuit, finds, title, form };
  }

  /* ---------- a text: the answer of an assistant, a file ---------- */
  /** The objects written in a text (in a ```json block or in the middle of a sentence), the largest first; a link
   *  of the app (#c=…) when there is one; whether the text is the guide itself. */
  function extract(text) {
    const s = String(text || '');
    const link = (/#c=[zj][A-Za-z0-9_-]+/.exec(s) || [null])[0];
    const objs = [];
    const tryParse = (t) => {
      // (comments, outside the strings: a « // » inside one is an address)
      const bare = (x) => {
        let out = '', str = false;
        for (let i = 0; i < x.length; i++) {
          const ch = x[i];
          if (str) { out += ch; if (ch === '\\') out += x[++i] || ''; else if (ch === '"') str = false; continue; }
          if (ch === '"') { str = true; out += ch; }
          else if (ch === '/' && x[i + 1] === '/') { while (i < x.length && x[i] !== '\n') i++; out += '\n'; }
          else if (ch === '/' && x[i + 1] === '*') { const e = x.indexOf('*/', i + 2); i = e < 0 ? x.length : e + 1; }
          else out += ch;
        }
        return out;
      };
      const quotes = (x) => x.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'");
      const fixes = [(x) => x, quotes, (x) => bare(quotes(x)).replace(/,\s*([}\]])/g, '$1')];
      for (const f of fixes) { try { const o = JSON.parse(f(t)); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch (e) { /* the next way */ } }
      return null;
    };
    // every { … } that closes, quotes minded, from the outermost in
    const scan = (t) => {
      for (let i = 0; i < t.length; i++) {
        if (t[i] !== '{') continue;
        let depth = 0, str = false, j = i;
        for (; j < t.length; j++) {
          const ch = t[j];
          if (str) { if (ch === '\\') j++; else if (ch === '"') str = false; continue; }
          if (ch === '"') str = true; else if (ch === '{') depth++; else if (ch === '}' && --depth === 0) break;
        }
        if (depth !== 0 || j >= t.length) continue;
        const o = tryParse(t.slice(i, j + 1));
        if (o) { objs.push(o); i = j; }
      }
    };
    scan(s);
    const isCkt = (o) => { const c = o.circuit && typeof o.circuit === 'object' ? o.circuit : o; return Array.isArray(c.parts) || (Array.isArray(c.comps) && Array.isArray(c.wires)); };
    const size = (o) => { const c = o.circuit && typeof o.circuit === 'object' ? o.circuit : o; return (c.parts || c.comps || []).length; };
    return { objs: objs.filter(isCkt).sort((a, b) => size(b) - size(a)), link, guide: s.trimStart().startsWith(HEAD) };
  }

  /* ---------- a drawing, written by nodes ---------- */
  /** The circuit in the form by nodes, each part with its place: what an assistant is given to read and to change.
   *  lossy: what that form cannot say of this drawing (a clamp sits on a wire: only the drawing says which). */
  function simple(circuit, title, lang) {
    const g = geo(circuit), kind = circuit.kind || 'analog';
    const used = new Set(), nameOf = new Map();
    for (const c of circuit.comps) {
      if (c.type === 'ground') continue;
      let n = (c.name || '').trim() || C.TYPES[c.type].prefix, k = 1;
      const base = n;
      while (used.has(n.toLowerCase())) n = base + '_' + (++k);
      used.add(n.toLowerCase()); nameOf.set(c.id, n);
    }
    const gnd = new Set(), count = new Map(), label = new Map();
    for (const c of circuit.comps) { const ps = g.netOf.get(c.id); if (c.type === 'ground') gnd.add(ps[0]); else for (const n of ps) count.set(n, (count.get(n) || 0) + 1); }
    for (const nn of circuit.nodeNames || []) { const n = g.at(nn.x, nn.y); if (n >= 0 && nn.name && !label.has(n) && !isGnd(nn.name)) label.set(n, String(nn.name)); }
    let auto = 0;
    const taken = new Set(Array.from(label.values()).map(s => s.toLowerCase()));
    const word = (n) => {
      if (gnd.has(n)) return 'GND';
      if (!label.has(n)) { let w; do { w = 'n' + (++auto); } while (taken.has(w)); label.set(n, w); }
      return label.get(n);
    };
    const parts = [];
    let lossy = false;
    for (const c of circuit.comps) {
      if (c.type === 'ground') continue;
      if (c.type === 'clamp') lossy = true;
      const T = C.TYPES[c.type], def = C.defaults(c.type), p = { type: c.type, name: nameOf.get(c.id) };
      for (const d of T.props) { const v = c.props[d.key]; if (v !== undefined && JSON.stringify(v) !== JSON.stringify(def[d.key]) && (!d.show || d.show(c, circuit))) p[d.key] = v; }
      const names = pinNames(c), pins = {};
      g.netOf.get(c.id).forEach((n, j) => { if (gnd.has(n) || count.get(n) > 1) pins[names[j]] = word(n); });
      p.pins = pins;
      p.at = [c.x, c.y];
      if (c.rot) p.rot = c.rot;
      if (c.flip) p.flip = true;
      if (c.diag) p.diag = true;
      parts.push(p);
    }
    const o = { app: 'circuit-simulator', version: 1, kind };
    if (title) o.title = title;
    o.parts = parts;
    const tags = Array.from(new Set((circuit.nodeNames || []).filter(nn => nn.tag && nn.name).map(nn => String(nn.name))));
    if (tags.length) o.tags = tags;
    if (kind === 'power' && circuit.ac) o.ac = circuit.ac;
    if (kind === 'digital' && circuit.radix) o.radix = circuit.radix;
    if (circuit.sim) o.sim = circuit.sim;
    // (a Text block holds its words language by language: those of the language asked, else any)
    const say = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? v[lang] || v.en || Object.values(v).find(x => typeof x === 'string' && x) || '' : '');
    if (circuit.notes && circuit.notes.length) o.notes = circuit.notes.map(n => Object.assign({ title: say(n.title), text: say(n.text), at: [n.x, n.y], w: n.w }, n.open === false ? { open: false } : {}));
    return { object: o, lossy };
  }

  /* ---------- in words ---------- */
  /** A find in words, in the language of the app or in the one asked (i18n.js: rd_<code>). */
  function text(f, lang) {
    const I = (root.DCS && root.DCS.i18n) || null;
    const args = Object.assign({}, f);
    if (f.code === 'sheet' && I) { const T = I.T[lang || I.getLang()] || I.T.en; args.kind = T['rd_kind_' + f.kind] || I.T.en['rd_kind_' + f.kind] || f.kind; }
    if (!I) return f.code + ' ' + JSON.stringify(args);
    let s = (I.T[lang || I.getLang()] || {})['rd_' + f.code];
    if (s == null) s = I.T.en['rd_' + f.code];
    if (s == null) return f.code;
    for (const k in args) s = s.split('{' + k + '}').join(args[k]);
    return s;
  }

  const api = { HEAD, KINDS, pinNames, pinIndex, read, extract, simple, geo, text, inspect, kindOfType, TYPE_ALIAS, TWO };
  if (node) module.exports = api;
  else (root.DCS = root.DCS || {}).reader = api;
})(typeof window !== 'undefined' ? window : globalThis);
