/* Digital sheet: the logic engine.
 * compile(circuit, net) turns the drawing into blocks joined by nets (a net = wires that touch, plus every wire
 * that carries the same name); settle() works out the value of every net. The rules are the simplest that
 * serve a first course: values are 0 or 1 (buses: a number), everything starts at 0, the blocks are
 * evaluated in a fixed order until nothing changes (so a latch made of gates always falls into the same
 * state), memory blocks change on the rising edge of their clock, all those of one edge at the same time. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = root.DCS && root.DCS.comp ? root.DCS.comp : require('./components.js');
  const D = root.DCS && root.DCS.digital ? root.DCS.digital : require('./digital.js');
  const mask = D.mask;
  const MAX_ROUNDS = 200, MAX_EDGES = 64;

  function compile(circuit, net) {
    const issues = [];
    // nets: the nodes of the drawing, those with the same name joined
    const parent = new Map();
    const find = (a) => { while (parent.has(a) && parent.get(a) !== a) a = parent.get(a); return a; };
    const names = new Map(), byName = new Map();
    for (const nn of circuit.nodeNames || []) {
      const nd = net.nodeOf(nn.x, nn.y);
      if (nd == null || !nn.name) continue;
      const r = find(nd);
      if (byName.has(nn.name)) parent.set(r, find(byName.get(nn.name)));
      else byName.set(nn.name, r);
    }
    for (const [name, nd] of byName) names.set(find(nd), name);
    const nets = new Map();
    const netOf = (nd) => {
      const r = find(nd);
      if (!nets.has(r)) nets.set(r, { id: r, w: 0, drv: null, outs: [], pins: [], val: 0, name: names.get(r) || '', bad: false });
      return nets.get(r);
    };
    const comps = [];
    for (const c of circuit.comps) {
      if (!D.is(c.type)) continue;
      const nodes = net.compNodes.get(c.id) || [];
      const world = C.terminals(c);
      const m = { c, type: c.type, pins: D.PINS[c.type](c).map((p, j) => Object.assign({}, p, { j, net: netOf(nodes[j]), at: world[j] })), mode: '' };
      if (c.type === 'drom') m.rom = D.romData(c);
      for (const p of m.pins) p.net.pins.push([m, p]);
      comps.push(m);
    }
    const drive = (m, p) => {
      p.net.outs.push([m, p]);
      if (p.net.drv) { issues.push({ kind: 'multi', id: m.c.id, at: p.at, other: p.net.drv[0].c.id, net: p.net.id }); p.net.bad = true; return; }
      p.net.drv = [m, p]; p.net.w = p.w;
    };
    for (const m of comps) for (const p of m.pins) if (p.d === 'o') drive(m, p);
    // splitters: a bus that is driven is split; pieces that are driven are joined into a bus
    const split = comps.filter(m => m.type === 'dsplit');
    const setMode = (m, mode) => {
      m.mode = mode;
      const bus = m.pins[0];
      if (mode === 'split') {
        bus.d = 'i'; bus.w = bus.net.w || Math.max.apply(null, m.pins.slice(1).map(p => p.lo + p.w));
        for (const p of m.pins.slice(1)) {
          p.d = 'o';
          if (p.lo + p.w > bus.w) { issues.push({ kind: 'range', id: m.c.id, at: p.at, name: p.n, w: bus.w }); p.d = 'n'; continue; }
          drive(m, p);
        }
      } else {
        bus.d = 'o'; bus.w = Math.max.apply(null, m.pins.slice(1).map(p => p.lo + p.w));
        for (const p of m.pins.slice(1)) { p.d = 'i'; p.opt = 0; }
        drive(m, bus);
      }
    };
    for (let again = true; again;) {
      again = false;
      for (const m of split) {
        if (m.mode) continue;
        if (m.pins[0].net.drv) { setMode(m, 'split'); again = true; }
        else if (m.pins.slice(1).some(p => p.net.drv)) { setMode(m, 'join'); again = true; }
      }
    }
    for (const m of split) if (!m.mode) setMode(m, 'split');
    // inputs: driven, and by the right number of bits
    for (const m of comps) for (const p of m.pins) {
      if (p.d !== 'i') continue;
      if (!p.net.drv) { p.open = true; if (p.opt == null) issues.push({ kind: 'open', id: m.c.id, at: p.at, name: p.n }); continue; }
      if (p.net.w !== p.w) { issues.push({ kind: 'width', id: m.c.id, at: p.at, name: p.n, want: p.w, got: p.net.w, net: p.net.id }); p.net.bad = true; }
    }
    /* A wire that goes to inputs wider than what it carries, the bits of its output(s) fitting in that width: one
     * output of 1 bit drawn to a 2-bit input (the first wire of a bus being put together), or several outputs
     * joined on that wire. What is missing is a splitter that joins them into a bus (DCS.djoin puts it in);
     * rest: the bits of the bus still to be connected. Not on a named wire. */
    const joins = [];
    for (const n of nets.values()) {
      if (!n.outs.length || n.name) continue;
      const sinks = n.pins.filter(([, p]) => p.d === 'i');
      if (!sinks.length || sinks.some(([, p]) => p.w !== sinks[0][1].w)) continue;
      const w = sinks[0][1].w, sum = n.outs.reduce((a, [, p]) => a + p.w, 0);
      if (w <= D.MAXW && (n.outs.length > 1 ? sum <= w : sum < w)) joins.push({ net: n.id, w, rest: w - sum, outs: n.outs.slice(), sinks });
    }
    return { comps, nets: Array.from(nets.values()), netOf: (nd) => (nd == null ? null : nets.get(find(nd)) || null), issues, joins, osc: false };
  }

  const newState = () => ({ q: {}, clk: {}, pin: {} });
  const inputs = (m) => m.pins.map(p => (p.d !== 'i' ? 0 : p.net.drv ? p.net.val & mask(p.w) : p.opt || 0));

  // values of every net, for the inputs, clocks and memory as they are now (env = { t, pressed, val })
  function settle(model, st, env) {
    env = env || {};
    for (const n of model.nets) n.val = n.drv ? st.pin[n.drv[0].c.id + ':' + n.drv[1].j] | 0 : 0;
    model.osc = false;
    for (let edges = 0; ; edges++) {
      let changed = true;
      for (let it = 0; changed && it < MAX_ROUNDS; it++) {
        changed = false;
        for (const m of model.comps) {
          const out = D.EV[m.type](m, inputs(m), st, env);
          for (const p of m.pins) {
            if (p.d !== 'o' || p.net.drv[1] !== p) continue;
            const v = (out[p.j] & mask(p.w)) >>> 0;
            if (p.net.val !== v) { p.net.val = v; changed = true; }
          }
        }
      }
      if (changed) { model.osc = true; break; }
      // rising edges: every block that sees one takes its new content from the values of before the edge
      const pend = [];
      for (const m of model.comps) {
        const E = D.EDGE[m.type];
        if (!E) continue;
        const v = inputs(m), clk = v[E.clk] & 1, id = m.c.id;
        if (st.clk[id] === 0 && clk) pend.push([id, E.next(m, v, st.q[id] | 0)]);
        st.clk[id] = clk;
      }
      if (!pend.length) break;
      if (edges >= MAX_EDGES) { model.osc = true; break; }
      for (const [id, q] of pend) st.q[id] = q;
    }
    st.pin = {};
    for (const n of model.nets) if (n.drv) st.pin[n.drv[0].c.id + ':' + n.drv[1].j] = n.val;
    // what each block shows
    const cv = {};
    for (const m of model.comps) {
      if (m.type === 'dout') cv[m.c.id] = inputs(m)[0];
      else if (D.MEMORY[m.type]) cv[m.c.id] = st.q[m.c.id] | 0;
      else if (m.type === 'dclk') cv[m.c.id] = m.pins[0].net.drv && m.pins[0].net.drv[0] === m ? D.clockAt(m.c, env.t) : 0;
      else if (m.type === 'drom') cv[m.c.id] = inputs(m)[0];
    }
    return cv;
  }

  /* ---------- time ---------- */
  const clocks = (model) => model.comps.filter(m => m.type === 'dclk');
  // the next change of any clock after t: { t, rising }
  function nextEdge(model, t) {
    let best = null;
    for (const m of clocks(model)) {
      const h = 0.5 / D.clockF(m.c), k = Math.floor(t / h + 1e-9) + 1;
      if (!best || k * h < best.t - 1e-12) best = { t: k * h, rising: k % 2 === 1 };
      else if (Math.abs(k * h - best.t) < 1e-12 && k % 2 === 1) best.rising = true;
    }
    return best;
  }
  // from st at env.t to t1, one evaluation per change of a clock; each(t, cv) after every evaluation
  function advance(model, st, env, t1, each) {
    let cv = null;
    for (let guard = 0; guard < 4000; guard++) {
      const e = nextEdge(model, env.t);
      if (!e || e.t > t1 + 1e-12) break;
      env.t = e.t;
      cv = settle(model, st, env);
      if (each) each(env.t, cv);
    }
    if (t1 > env.t) env.t = t1;
    return cv;
  }
  // one click of "step": up to and including the next rising edge (without a clock: one unit of time)
  function stepTarget(model, t) {
    let u = t;
    for (let i = 0; i < 4; i++) {
      const e = nextEdge(model, u);
      if (!e) return t + 1;
      if (e.rising) return e.t;
      u = e.t;
    }
    return u;
  }

  /* ---------- truth table ---------- */
  const byPlace = (a, b) => a.y - b.y || a.x - b.x;
  function truthTable(circuit, net, maxBits) {
    const comps = circuit.comps.filter(c => D.is(c.type));
    const ins = comps.filter(c => c.type === 'din').sort(byPlace), outs = comps.filter(c => c.type === 'dout').sort(byPlace);
    if (!ins.length || !outs.length) return { empty: true };
    if (comps.some(c => D.MEMORY[c.type] || c.type === 'dclk' || c.type === 'dbtn')) return { seq: true };
    const bits = ins.reduce((s, c) => s + D.bitsOf(c), 0);
    if (bits > (maxBits || 8)) return { big: true, bits };
    const model = compile(circuit, net);
    const rows = [], val = {};
    let now = -1;
    for (let k = 0; k < (1 << bits); k++) {
      let sh = bits, same = true;
      const iv = ins.map(c => { const w = D.bitsOf(c); sh -= w; const v = (k >> sh) & mask(w); val[c.id] = v; if (v !== ((+c.props.val || 0) & mask(w))) same = false; return v; });
      const cv = settle(model, newState(), { t: 0, val });
      if (same) now = k;
      rows.push({ ins: iv, outs: outs.map(c => cv[c.id] | 0), osc: model.osc });
    }
    return { ins, outs, rows, now };
  }

  const api = { compile, settle, newState, advance, nextEdge, stepTarget, clocks, truthTable };
  if (node) module.exports = api;
  else (root.DCS = root.DCS || {}).logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
