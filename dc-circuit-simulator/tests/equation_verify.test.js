// Deep check of the equations (js/equation.js) against the full solver, on every example and on circuits built
// here, each also with random values. For every quantity of every circuit (node voltages, the values of each
// component) and every input u (independent source):
//   A. inside the range claimed, at many points, the full solver gives the value the equation predicts;
//   B. a small step in all the inputs together (inside the region) too: the superposition of the k;
//   C. just beyond each limit claimed, the equation no longer holds (the limit is real, not early), and the
//      device named there has the state named;
//   D. an input without a limit on a side: far on that side the equation still holds.
// Run: node tests/equation_verify.test.js   (VERBOSE=1 for every failure in full)
'use strict';
globalThis.window = globalThis;
globalThis.DCS = {};
DCS.comp = require('../js/components.js');
DCS.netlist = require('../js/netlist.js');
DCS.solver = require('../js/solver.js');
require('../js/examples.js');
const C = DCS.comp, N = DCS.netlist, S = DCS.solver;
const E = require('../js/equation.js');

let fails = 0, count = 0, eqs = 0;
const ambiguous = new Set();
// the states of a solution with one device moved to each of its other states
const STATE_SETS = [['off', 'act', 'sat'], ['off', 'on', 'bd'], ['lin', 'sp', 'sn']];
const altStates = (st) => {
  const out = [];
  for (const id in st) {
    const set = STATE_SETS.find(z => z.includes(st[id])) || [];
    for (const o of set) if (o !== st[id]) out.push(Object.assign({}, st, { [id]: o }));
  }
  return out;
};
const failed = [];
const ok = (name, c, info) => { count++; if (!c) { fails++; failed.push(name + (info !== undefined ? ' ' + JSON.stringify(info) : '')); } };

// a reproducible random sequence
let seed = +(process.env.SEED || 12345);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
// (another one for the steps of check B: the variants are the same whatever is checked)
let seed2 = 777;
const rnd2 = () => { seed2 = (seed2 * 1103515245 + 12345) % 2147483648; return seed2 / 2147483648; };

/* ---------- circuits built from a netlist: [type, name, props, [net of each terminal]], net 0 = ground ---------- */
function build(parts) {
  const comps = [], wires = [];
  let id = 0, wid = 0;
  const netPt = (n) => [1000 + n * 37, 700 + n * 53];
  const nets = new Set();
  parts.forEach(([type, name, props, ns], i) => {
    const c = { id: 'c' + (++id), type, name, x: i * 20, y: (i % 3) * 11, rot: 0, flip: false, props: Object.assign(C.defaults(type), props || {}) };
    comps.push(c);
    C.terminals(c).forEach(([x, y], j) => {
      const [px, py] = netPt(ns[j]);
      wires.push({ id: 'w' + (++wid), x1: x, y1: y, x2: px, y2: py });
      nets.add(ns[j]);
    });
  });
  const g = { id: 'c' + (++id), type: 'ground', name: '', x: -40, y: -40, rot: 0, flip: false, props: {} };
  comps.push(g);
  const [gx, gy] = C.terminals(g)[0], [px, py] = netPt(0);
  wires.push({ id: 'w' + (++wid), x1: gx, y1: gy, x2: px, y2: py });
  const circ = { comps, wires, nodeNames: [] };
  // (the diagonal wires must not touch one another: as many nodes as nets)
  const net = N.build(circ);
  const want = new Set(nets); want.add(0);
  if (net.nodes.length !== want.size) throw new Error('builder: ' + net.nodes.length + ' nodes for ' + want.size + ' nets');
  return circ;
}
// the dependent sources: control from a sensor (its id)
const BUILT = {
  // the circuit of the question: V1 (12 V or 0) → R1/R2 → ideal D1 → V2 = 4 V; D2 (V_γ) from R3, V3 = 5 V
  userDiodes: () => build([['vsource', 'V1', { V: 12 }, [1, 0]], ['resistor', 'R1', { R: 598 }, [1, 2]], ['resistor', 'R2', { R: 1140 }, [2, 0]],
    ['diode', 'D1', { model: 'ideal' }, [2, 3]], ['vsource', 'V2', { V: 4 }, [3, 0]], ['diode', 'D2', { model: 'cvd', Vf: 0.7 }, [5, 3]],
    ['resistor', 'R3', { R: 1000 }, [5, 4]], ['vsource', 'V3', { V: 5 }, [4, 0]]]),
  // the op-amp circuit of the question: non-inverting ×5, then inverting summer (V2 through R4)
  userOpamps: () => build([['vsource', 'V1', { V: 1.61 }, [1, 0]], ['opamp', 'U1', {}, [1, 2, 3]], ['resistor', 'R1', { R: 100e3 }, [3, 2]],
    ['resistor', 'R2', { R: 25e3 }, [2, 0]], ['resistor', 'R5', { R: 100e3 }, [3, 4]], ['opamp', 'U2', {}, [0, 4, 5]],
    ['resistor', 'R3', { R: 100e3 }, [5, 4]], ['resistor', 'R4', { R: 20e3 }, [6, 4]], ['vsource', 'V2', { V: 0 }, [6, 0]], ['resistor', 'RL', { R: 10e3 }, [5, 0]]]),
  // half-wave precision rectifier (diode in the feedback)
  precRect: () => build([['vsource', 'Vin', { V: 1 }, [1, 0]], ['resistor', 'R1', { R: 10e3 }, [1, 2]], ['opamp', 'U1', {}, [0, 2, 3]],
    ['diode', 'D1', { model: 'cvd', Vf: 0.7 }, [4, 3]], ['diode', 'D2', { model: 'cvd', Vf: 0.7 }, [3, 2]], ['resistor', 'R2', { R: 10e3 }, [4, 2]], ['resistor', 'RL', { R: 10e3 }, [4, 0]]]),
  // diode clipper with two bias sources and a series resistor of the diodes (rd)
  clipper: () => build([['vsource', 'Vin', { V: 2 }, [1, 0]], ['resistor', 'R', { R: 1000 }, [1, 2]], ['diode', 'D1', { model: 'cvd', Vf: 0.7, rd: 20 }, [2, 3]],
    ['vsource', 'VA', { V: 3 }, [3, 0]], ['diode', 'D2', { model: 'cvd', Vf: 0.7, rd: 20 }, [4, 2]], ['vsource', 'VB', { V: -2 }, [4, 0]], ['resistor', 'RL', { R: 5000 }, [2, 0]]]),
  // zener regulator with a current-source load
  zenerReg: () => build([['vsource', 'Vs', { V: 12 }, [1, 0]], ['resistor', 'Rs', { R: 220 }, [1, 2]], ['zener', 'DZ', { model: 'cvd', Vz: 5.1, rz: 5 }, [0, 2]], ['isource', 'IL', { I: 0.01 }, [2, 0]]]),
  // BJT with emitter resistor and a base divider; two supplies
  bjtEmitter: () => build([['vsource', 'VCC', { V: 12 }, [1, 0]], ['resistor', 'R1', { R: 47e3 }, [1, 2]], ['resistor', 'R2', { R: 10e3 }, [2, 0]],
    ['resistor', 'RC', { R: 2200 }, [1, 3]], ['bjt', 'Q1', { beta: 120 }, [2, 3, 4]], ['resistor', 'RE', { R: 1000 }, [4, 5]], ['vsource', 'VEE', { V: 0 }, [5, 0]]]),
  // PNP and NPN, two stages
  bjtTwo: () => build([['vsource', 'VCC', { V: 10 }, [1, 0]], ['vsource', 'Vin', { V: 1.2 }, [2, 0]], ['resistor', 'RB', { R: 22e3 }, [2, 3]],
    ['bjt', 'Q1', { beta: 100 }, [3, 4, 0]], ['resistor', 'RC1', { R: 4700 }, [1, 4]], ['resistor', 'RB2', { R: 10e3 }, [4, 5]],
    ['bjt', 'Q2', { pol: 'pnp', beta: 80 }, [5, 6, 1]], ['resistor', 'RC2', { R: 1000 }, [6, 0]]]),
  // MOSFET switch (R_on) driven by a source, with a resistive load
  mosSw: () => build([['vsource', 'VDD', { V: 12 }, [1, 0]], ['resistor', 'RD', { R: 100 }, [1, 2]], ['vsource', 'VG', { V: 5 }, [3, 0]],
    ['resistor', 'RG', { R: 1000 }, [3, 4]], ['mosfet', 'M1', { Vth: 2, Ron: 1 }, [4, 2, 0]]]),
  // voltage-controlled voltage source with saturation, controlled by a voltage sensor
  depSat: () => {
    const c = build([['vsource', 'Vin', { V: 0.5 }, [1, 0]], ['resistor', 'R1', { R: 1000 }, [1, 2]], ['resistor', 'R2', { R: 1000 }, [2, 0]],
      ['vsense', 'X1', {}, [2, 0]], ['depv', 'E1', { k: 10, sat: true, smax: 5, smin: -3 }, [3, 0]], ['resistor', 'RL', { R: 1000 }, [3, 4]], ['vsource', 'V2', { V: 1 }, [4, 0]]]);
    c.comps.find(q => q.name === 'E1').props.ctrl = c.comps.find(q => q.name === 'X1').id;
    return c;
  },
  // current-controlled current source (a current sensor in series), two sources
  cccs: () => {
    const c = build([['vsource', 'V1', { V: 5 }, [1, 0]], ['resistor', 'R1', { R: 1000 }, [1, 2]], ['isense', 'X1', {}, [2, 0]],
      ['depi', 'F1', { k: 20 }, [3, 0]], ['resistor', 'R2', { R: 100 }, [3, 4]], ['vsource', 'V2', { V: 2 }, [4, 0]]]);
    c.comps.find(q => q.name === 'F1').props.ctrl = c.comps.find(q => q.name === 'X1').id;
    return c;
  },
  // comparator (open loop op-amp) with a diode at its output
  comparator: () => build([['vsource', 'Vin', { V: 0.3 }, [1, 0]], ['vsource', 'Vref', { V: 1 }, [2, 0]], ['opamp', 'U1', { Vpos: 12, Vneg: -12 }, [1, 2, 3]],
    ['resistor', 'R', { R: 1000 }, [3, 4]], ['diode', 'D', { model: 'cvd', Vf: 1.8 }, [4, 0]]]),
};

/* ---------- the quantities of a circuit: every node voltage and every value of every component ---------- */
function quantities(circ) {
  const net = N.build(circ);
  const res = S.solve(net.ckt, {});
  if (!res.ok) return { res, qs: [] };
  const qs = [];
  for (let n = 1; n < net.ckt.nodeCount; n++) qs.push({ name: 'V(n' + n + ')', unit: 'V', m: (r) => r.v[n] });
  for (const c of circ.comps) {
    const e = res.el[c.id];
    if (!e) continue;
    for (const k of Object.keys(e)) {
      if (typeof e[k] !== 'number' || /^p/.test(k)) continue;
      // (the unit: currents start with i (i, ic, ib, id…), the rest are voltages)
      const unit = /^i/.test(k) ? 'A' : 'V';
      qs.push({ name: c.name + '.' + k, unit, m: (r) => (r.el[c.id] ? r.el[c.id][k] : NaN) });
    }
  }
  return { res, qs };
}

// the far walk on a side without a limit: steps of 0.05·T up to 2·T, then growing to 10·T; checked at some of them
const FAR = [];
for (let f = 0.05; f < 2.001; f += 0.05) FAR.push(+f.toFixed(2));
FAR.push(2.5, 3.2, 4, 5, 6.4, 8, 10);
const CHECK_AT = new Set([0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.4, 10]);
const typ = (u, unit) => Math.max(Math.abs(u), unit === 'A' ? 1e-3 : 1);

function check(label, circ) {
  // (ONLY=label: that circuit alone, its equations printed)
  if (process.env.ONLY && label !== process.env.ONLY) return;
  const { res: res0, qs } = quantities(circ);
  if (!res0.ok) { if (process.env.SKIPS) console.log('SKIP', label, 'no solution'); return; }
  const net = N.build(circ);
  const ckt = net.ckt;
  const withInputs = (vals) => ({ nodeCount: ckt.nodeCount, elements: ckt.elements.map(el => (vals.has(el.id) ? Object.assign({}, el, { [el.type]: vals.get(el.id) }) : el)) });
  const solveAt = (vals, st, v) => S.solve(withInputs(vals), { prevStates: st || res0.states, prevV: v || res0.v, budget: 400 });
  const walks = new Map();
  for (const q of qs) {
    let r;
    try { r = E.compute(circ, (res) => q.m(res), { unit: q.unit }); } catch (e) { ok(label + ' ' + q.name + ': no exception', false, e.message); continue; }
    if (r.error || r.approx) { if (process.env.SKIPS) console.log('SKIP', label, q.name, r.error ? 'error' : 'approx'); continue; }
    eqs++;
    const tag = label + ' ' + q.name;
    if (process.env.ONLY && process.env.PROBE && q.name === process.env.PROBE) {
      const inp = r.inputs.find(i => i.name === process.env.PIN), u = +process.env.PU;
      for (const st of [res0.states, JSON.parse(process.env.PST || 'null')]) { const s = solveAt(new Map([[inp.id, u]]), st); console.log('from', JSON.stringify(st), '→', s.ok, JSON.stringify(s.states), JSON.stringify(s.el), JSON.stringify(s.v)); }
    }
    if (process.env.ONLY) console.log(q.name, '=', r.terms.map(t => t.k.toPrecision(5) + '·' + t.name).join(' + '), '+', r.c, JSON.stringify(r.ranges), 'states', JSON.stringify(res0.states));
    const scale = Math.max(Math.abs(r.y0), ...r.terms.map(t => Math.abs(t.k) * typ(t.u, t.unit)), q.unit === 'A' ? 1e-6 : 1e-3);
    // (and the leakage of a device that is off, a few picoamperes, is zero)
    const tol = Math.max(2e-5 * scale, q.unit === 'A' ? 2e-9 : 2e-6);
    const pred = (u, inp) => r.y0 + ((r.terms.find(t => t.id === inp.id) || { k: 0 }).k) * (u - inp.u);
    const inputs = r.inputs || r.terms;
    for (const inp of inputs) {
      const g = r.ranges ? r.ranges[inp.id] : { lo: null, hi: null };
      if (!g) continue;
      const T = typ(inp.u, inp.unit);
      // A, D: inside the range (and far on a side without a limit), walking out from the present value as a
      // slider does: each point solved from the states of the one before (a circuit may have two solutions for
      // the same values, e.g. a simple transistor model at a reversed supply; the app follows the continuous one)
      const edge = {};
      for (const [lim, dir] of [[g.lo, -1], [g.hi, 1]]) {
        let walk;
        if (lim == null) {
          // fine steps, so the walk does not jump over a boundary; the same for every quantity, solved once
          const key = inp.id + ':' + dir;
          if (!walks.has(key)) {
            const w = []; let st = res0.states, sv = res0.v;
            for (const f of FAR) {
              const u = inp.u + dir * f * T, s = solveAt(new Map([[inp.id, u]]), st, sv);
              if (!s.ok) continue;
              st = s.states; sv = s.v;
              if (CHECK_AT.has(f)) w.push({ u, s });
            }
            walks.set(key, w);
          }
          walk = walks.get(key);
        } else {
          walk = []; let st = res0.states, sv = res0.v;
          for (const f of [0.2, 0.5, 0.9, 0.99]) {
            const u = inp.u + f * (lim - inp.u), s = solveAt(new Map([[inp.id, u]]), st, sv);
            if (!s.ok) continue;
            st = s.states; sv = s.v; walk.push({ u, s });
          }
        }
        for (const { u, s } of walk) {
          const y = q.m(s);
          const yp = pred(u, inp);
          // (the solver writes 0 for a voltage across an element far below the voltages of the circuit)
          const vz = q.unit === 'V' ? 1e-6 * Math.max(1, ...s.v.map(Math.abs)) : 0;
          const near = (yy) => isFinite(yy) && Math.abs(yy - yp) <= tol + vz + 1e-6 * Math.abs(yp);
          let good = near(y);
          // a model may have two solutions for the same values (a simple transistor at a reversed supply: off, or
          // saturated with the collector current reversed); the walk may land on the other one. Then the
          // equation must still describe a valid solution there: one solved from nearby states, consistent.
          if (!good && lim == null) {
            for (const hint of altStates(res0.states)) {
              const s2 = solveAt(new Map([[inp.id, u]]), hint, s.v);
              if (s2.ok && near(q.m(s2))) { good = true; ambiguous.add(label + ' ' + inp.name); break; }
            }
          }
          ok(tag + ' holds at ' + inp.name + '=' + u.toPrecision(4) + ' [' + g.lo + ', ' + g.hi + ']', good, { y, yp, eq: r.terms.map(t => t.name + ':' + t.k), c: r.c });
        }
        const last = walk[walk.length - 1];
        edge[dir] = last ? { st: last.s.states, sv: last.s.v } : { st: res0.states, sv: res0.v };
      }
      // C: beyond each limit the equation fails (somewhere just past it), and the device named is in its state
      for (const [lim, dir, who] of [[g.lo, -1, g.loWho], [g.hi, 1, g.hiWho]]) {
        if (lim == null) continue;
        let broke = false, named = !who || !who.id;
        // (steps past the limit: small next to the input, the next region may be narrow)
        const span = g.lo != null && g.hi != null ? Math.min(g.hi - g.lo, T) : T;
        for (const f of [1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 5e-2]) {
          const u = lim + dir * f * Math.max(span, 1e-3 * T);
          const s = solveAt(new Map([[inp.id, u]]), edge[dir].st, edge[dir].sv);
          if (!s.ok) { broke = true; named = true; break; }
          if (who && who.id && s.states && s.states[who.id] === who.st) named = true;
          const y = q.m(s);
          if (!isFinite(y) || Math.abs(y - pred(u, inp)) > tol) { broke = true; continue; }
          // (the same value along this input, another equation in the others: compare the equations there)
          const r2 = E.compute(withSrc(circ, inp.id, u), (res) => q.m(res), { unit: q.unit, prevStates: s.states, prevV: s.v, ranges: false });
          if (!r2.error && !r2.approx && !sameEquation(r, r2, scale)) broke = true;
        }
        ok(tag + ' limit ' + inp.name + (dir < 0 ? ' > ' : ' < ') + lim.toPrecision(4) + ' is real', broke, { eq: r.terms.map(t => t.name + ':' + t.k), c: r.c, who });
        ok(tag + ' limit ' + inp.name + ' ' + lim.toPrecision(4) + ': the device named changes', named, who);
      }
    }
    // B: all the inputs together, a small step inside every range
    if (inputs.length > 1) {
      const vals = new Map();
      let yp = r.y0;
      for (const inp of inputs) {
        const g = r.ranges ? r.ranges[inp.id] : { lo: null, hi: null };
        const room = Math.min(g && g.lo != null ? inp.u - g.lo : Infinity, g && g.hi != null ? g.hi - inp.u : Infinity, typ(inp.u, inp.unit));
        const du = (rnd2() - 0.5) * 0.02 * room;
        vals.set(inp.id, inp.u + du);
        yp += ((r.terms.find(t => t.id === inp.id) || { k: 0 }).k) * du;
      }
      const s = solveAt(vals);
      if (s.ok) ok(tag + ' superposition (all inputs)', Math.abs(q.m(s) - yp) <= tol, { y: q.m(s), yp });
    }
  }
}
// the circuit with one source set to a value (its main value; a waving source becomes a fixed one)
function withSrc(circ, id, u) {
  const c2 = JSON.parse(JSON.stringify(circ));
  const s = c2.comps.find(c => c.id === id);
  s.props.wave = 'dc';
  s.props[s.type === 'vsource' ? 'V' : 'I'] = u;
  return c2;
}
function sameEquation(a, b, scale) {
  const ids = new Set(a.terms.map(t => t.id).concat(b.terms.map(t => t.id)));
  const k = (r, id) => (r.terms.find(t => t.id === id) || { k: 0 }).k;
  if (Math.abs(a.c - b.c) > 1e-5 * scale) return false;
  for (const id of ids) {
    const inp = (a.inputs || a.terms).find(t => t.id === id) || b.terms.find(t => t.id === id);
    if (Math.abs(k(a, id) - k(b, id)) * typ(inp.u, inp.unit) > 1e-5 * scale) return false;
  }
  return true;
}

/* ---------- random variants: resistor and source values, diode models ---------- */
function variant(circ) {
  const c2 = JSON.parse(JSON.stringify(circ));
  for (const c of c2.comps) {
    const p = c.props;
    if (c.type === 'resistor') p.R = p.R * Math.exp((rnd() - 0.5) * 2.5);
    if (c.type === 'vsource') { p.wave = 'dc'; p.V = (p.V || 1) * (rnd() * 3 - 1); }
    if (c.type === 'isource') { p.wave = 'dc'; p.I = (p.I || 1e-3) * (rnd() * 3 - 1); }
    if (c.type === 'diode' && rnd() < 0.3) p.model = rnd() < 0.5 ? 'ideal' : 'cvd';
    if (c.type === 'diode' && p.model === 'cvd' && rnd() < 0.3) p.rd = 10 + 50 * rnd();
    if (c.type === 'bjt') p.beta = 50 + 200 * rnd();
  }
  return c2;
}
// a waving source: at several instants of its period
function atInstants(circ) {
  const out = [];
  if (!circ.comps.some(C.waving)) return out;
  for (const f of [0.1, 0.35, 0.6, 0.85]) {
    const c2 = JSON.parse(JSON.stringify(circ));
    for (const c of c2.comps) if (C.waving(c)) { const T = C.wavePeriod(c); C.wave.t = f * T; const v = C.srcValue(c); c.props.wave = 'dc'; c.props[c.type === 'vsource' ? 'V' : 'I'] = v; }
    out.push(c2);
  }
  C.wave.t = 0;
  return out;
}

const all = [];
for (const key of DCS.examples.keys) if (!DCS.examples.digital(key)) all.push([key, DCS.examples.get(key)]);   // (the digital sheets have no equation)
for (const [k, f] of Object.entries(BUILT)) all.push([k, f()]);
const VARIANTS = +(process.env.VARIANTS || 12);
for (const [k, circ] of all) {
  // (a waving source: its value now, and other instants)
  const base = JSON.parse(JSON.stringify(circ));
  for (const c of base.comps) if (C.waving(c)) { const v = C.srcValue(c); c.props.wave = 'dc'; c.props[c.type === 'vsource' ? 'V' : 'I'] = v; }
  check(k, base);
  atInstants(circ).forEach((c2, j) => check(k + '@t' + j, c2));
  for (let j = 0; j < VARIANTS; j++) check(k + '#' + j, variant(base));
}
console.log(`${eqs} equations, ${count - fails}/${count} checks passed`);
if (ambiguous.size) console.log(`two solutions of the model (the equation follows one of them): ${[...ambiguous].join(', ')}`);
if (fails) {
  const shown = process.env.VERBOSE ? failed : failed.slice(0, 40);
  for (const f of shown) console.log('FAIL', f.slice(0, process.env.VERBOSE ? 2000 : 400));
  process.exit(1);
}
