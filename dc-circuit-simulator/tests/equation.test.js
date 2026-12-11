// Equation of a quantity in terms of the inputs (superposition with the states fixed). Run: node tests/equation.test.js
'use strict';
globalThis.window = globalThis;
globalThis.DCS = {};
DCS.comp = require('../js/components.js');
DCS.netlist = require('../js/netlist.js');
DCS.solver = require('../js/solver.js');
require('../js/examples.js');
const E = require('../js/equation.js');
let fails = 0, count = 0;
const ok = (name, c, info) => { count++; if (!c) { fails++; console.log('FAIL', name, info !== undefined ? JSON.stringify(info) : ''); } };
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b));
const ex = (key, set) => { const c = DCS.examples.get(key); if (set) for (const [n, k, v] of set) c.comps.find(q => q.name === n).props[k] = v; return c; };
const byName = (circ, n) => circ.comps.find(c => c.name === n);
const q = (circ, n, key) => { const id = byName(circ, n).id; return (res) => (res.el[id] ? res.el[id][key] : NaN); };
const term = (r, n) => r.terms.find(t => t.name === n);

// inverting amplifier: Vo = −(R2/R1)·Vin = −10·Vin, linear while |Vin| < 1.5 V
{
  const c = ex('inverting');
  const r = E.compute(c, q(c, 'U1', 'vout'), { unit: 'V' });
  ok('inv: no error', !r.error, r);
  ok('inv: k = −10', term(r, 'Vin') && near(term(r, 'Vin').k, -10), r.terms);
  ok('inv: c = 0', r.c === 0, r.c);
  ok('inv: exact', !r.approx);
  const g = r.ranges && r.ranges[byName(c, 'Vin').id];
  ok('inv: range −1.5 … 1.5 V', g && near(g.lo, -1.5, 1e-5) && near(g.hi, 1.5, 1e-5), g);
  ok('inv: U1 changes at the ends', g && g.hiWho && g.hiWho.id === byName(c, 'U1').id && g.hiWho.st === 'sn' && g.loWho.st === 'sp', g);
}
// non-inverting: Vo = (1 + Rf/Rg)·Vin = 11·Vin, up to 15/11 V
{
  const c = ex('noninverting');
  const r = E.compute(c, q(c, 'U1', 'vout'), { unit: 'V' });
  ok('noninv: k = 11', term(r, 'Vin') && near(term(r, 'Vin').k, 11), r.terms);
  const g = r.ranges[byName(c, 'Vin').id];
  ok('noninv: range ±15/11', near(g.hi, 15 / 11, 1e-5) && near(g.lo, -15 / 11, 1e-5), g);
}
// two sources and resistors: V_RL = 0.6·3/7.4·V1 ± (4.4 k ∥ 3 k)·I1, no constant, no limits (linear)
{
  const c = ex('thevenin');
  const r = E.compute(c, (res) => res.el[byName(c, 'RL').id].v, { unit: 'V' });
  ok('thev: k V1', near(term(r, 'V1').k, 0.6 * 3 / 7.4), r.terms);
  ok('thev: k I1 (Ω)', near(Math.abs(term(r, 'I1').k), 4400 * 3000 / 7400), r.terms);
  ok('thev: no constant', r.c === 0);
  ok('thev: linear (no ranges)', r.ranges === null && !r.pwl);
  ok('thev: gives back y0', near(r.c + r.terms.reduce((a, t) => a + t.k * t.u, 0), r.y0, 1e-9));
}
// transistor switch, saturated: V_CE = V_CE,sat whatever Vin (above the saturation limit)
{
  const c = ex('bjtswitch');
  const r = E.compute(c, q(c, 'Q1', 'vce'), { unit: 'V' });
  ok('bjtsw: no Vin term', !term(r, 'Vin'), r.terms);
  ok('bjtsw: c = 0.2 V', near(r.c, 0.2), r.c);
  const g = r.ranges[byName(c, 'Vin').id];
  // saturation while β·I_B > I_C,sat: β(Vin − 0.7)/RB > (5 − 0.2)/RC
  const b = byName(c, 'Q1').props.beta;
  ok('bjtsw: saturated above Vin = 0.7 + 4.8/470·10k/β', g && near(g.lo, 0.7 + 4.8 / 470 * 1e4 / b, 1e-5) && g.hi == null, [g, b]);
}
// common-emitter bias, active: I_C = k·VCC + c, c < 0 (from V_BE); consistent with the operating point
{
  const c = ex('cebias');
  const r = E.compute(c, q(c, 'Q1', 'ic'), { unit: 'A' });
  const R1 = 47e3, R2 = 10e3, RE = 1e3, b = byName(c, 'Q1').props.beta, Rth = R1 * R2 / (R1 + R2);
  // I_C = β(VCC·R2/(R1+R2) − 0.7)/(Rth + (β+1)RE)
  ok('cebias: k', near(term(r, 'VCC').k, b * R2 / (R1 + R2) / (Rth + (b + 1) * RE), 1e-6), [r.terms, b]);
  ok('cebias: c', near(r.c, -b * 0.7 / (Rth + (b + 1) * RE), 1e-6), r.c);
  ok('cebias: gives back y0', near(r.c + term(r, 'VCC').k * 12, r.y0, 1e-9));
  ok('cebias: has a range', r.ranges && r.ranges[byName(c, 'VCC').id]);
}
// Schmitt trigger at +15 V: a constant while Vin < 7.5 V
{
  const c = ex('schmitt');
  const r = E.compute(c, q(c, 'U1', 'vout'), { unit: 'V' });
  ok('schmitt: constant +15', !r.terms.length && near(r.c, 15), r);
  const g = r.ranges ? r.ranges[byName(c, 'Vin').id] : null;
  ok('schmitt: valid while Vin < 7.5 V', g && g.lo == null && near(g.hi, 7.5, 1e-5), g);
}
// two stages: non-inverting ×11, then inverting ×(−10). The first output is limited by U1 only (±15/11 V): U2
// saturating later does not change it (an ideal output). The second output and the current into U2's input
// resistor (no virtual ground once U2 saturates) are limited by U2 (±15/110 V)
{
  const a = ex('noninverting'), b = ex('inverting');
  const vin2 = byName(b, 'Vin');
  const keep = b.comps.filter(c => c !== vin2 && !(c.type === 'ground' && c.x === 0));
  for (const c of keep) { c.x += 20; if (c.name) c.name += 'b'; c.id += 'b'; }
  const ws = b.wires.map(w => Object.assign({}, w, { id: w.id + 'b', x1: w.x1 + 20, x2: w.x2 + 20 }));
  const c = Object.assign({}, a, { comps: a.comps.concat(keep), wires: a.wires.concat(ws, [{ id: 'wx1', x1: 16, y1: 4, x2: 18, y2: 4 }, { id: 'wx2', x1: 18, y1: 4, x2: 18, y2: 3 }, { id: 'wx3', x1: 18, y1: 3, x2: 20, y2: 3 }]) });
  byName(c, 'Vin').props.V = 0.01;
  const vin = byName(c, 'Vin').id;
  const r1 = E.compute(c, q(c, 'U1', 'vout'), { unit: 'V' }), g1 = r1.ranges && r1.ranges[vin];
  ok('2 stages: first output ±15/11 (U2 passed by)', g1 && near(g1.hi, 15 / 11, 1e-5) && near(g1.lo, -15 / 11, 1e-5) && g1.hiWho.id === byName(c, 'U1').id, g1);
  const r2 = E.compute(c, q(c, 'U1b', 'vout'), { unit: 'V' }), g2 = r2.ranges && r2.ranges[vin];
  ok('2 stages: second output ±15/110 (U2)', near(term(r2, 'Vin').k, -110, 1e-6) && g2 && near(g2.hi, 15 / 110, 1e-5) && g2.hiWho.id === byName(c, 'U1b').id, g2);
  const r3 = E.compute(c, q(c, 'R1b', 'i'), { unit: 'A' }), g3 = r3.ranges && r3.ranges[vin];
  ok('2 stages: current into U2 limited by U2', g3 && near(g3.hi, 15 / 110, 1e-5), g3);
  const r4 = E.compute(c, q(c, 'Vin', 'v'), { unit: 'V', self: vin });
  ok('source itself: y = u, no ranges', r4.self && r4.terms.length === 1 && r4.terms[0].k === 1 && !r4.ranges, r4);
}
// power: not linear
{
  const c = ex('inverting');
  ok('power refused', E.compute(c, () => 1, { unit: 'W' }).error === 'power');
}
// exponential diode: the tangent (approximation)
{
  const c = ex('diodes');
  const d = c.comps.find(k => k.type === 'diode');
  if (d) {
    d.props.model = 'exact';
    const r = E.compute(c, (res) => res.el[d.id].i, { unit: 'A' });
    ok('exact diode: approx', !r.error && r.approx, r);
  }
}
console.log(`${count - fails}/${count} checks passed`);
if (fails) process.exit(1);
