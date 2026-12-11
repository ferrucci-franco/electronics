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
