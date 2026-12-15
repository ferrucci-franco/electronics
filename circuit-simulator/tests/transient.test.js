// Checks of the time-domain engine against analytic solutions.  Run: node tests/transient.test.js
'use strict';
const S = require('../js/solver.js');
const T = require('../js/transient.js');

let fails = 0, count = 0;
function near(name, got, want, tol) {
  count++;
  tol = tol == null ? 1e-3 : tol;
  const ok = Math.abs(got - want) <= tol * Math.max(1, Math.abs(want));
  if (!ok) { fails++; console.log('FAIL', name, 'got', got, 'want', want); }
}
function nearAbs(name, got, want, tol) { count++; if (!(Math.abs(got - want) <= tol)) { fails++; console.log('FAIL', name, 'got', got, 'want', want); } }
function truthy(name, v) { count++; if (!v) { fails++; console.log('FAIL', name, v); } }
const R = (id, a, b, R) => ({ type: 'R', id, n: [a, b], R });
const V = (id, p, m, V) => ({ type: 'V', id, n: [p, m], V });
const I = (id, a, b, I) => ({ type: 'I', id, n: [a, b], I });
const Cap = (id, a, b, C, v0) => ({ type: 'C', id, n: [a, b], C, v0: v0 || 0 });
const Ind = (id, a, b, L, i0) => ({ type: 'L', id, n: [a, b], L, i0: i0 || 0 });
const D = (id, a, k, model, extra) => Object.assign({ type: 'D', id, n: [a, k], model: model || 'ideal', Vf: 0.7, rd: 0, Is: 1e-14, N: 1 }, extra || {});
const OA = (id, ip, im, o) => ({ type: 'OA', id, n: [ip, im, o], sat: true, Vpos: 15, Vneg: -15 });
const sine = (el, off, amp, f) => Object.assign(el, { at: (t) => off + amp * Math.sin(2 * Math.PI * f * t), T: 1 / f });
const square = (el, hi, lo, f, duty) => Object.assign(el, { at: (t) => { const p = t * f; return p - Math.floor(p) < duty ? hi : lo; }, T: 1 / f, edges: [0, duty] });

// run from the initial state, sampling a quantity at given instants
function run(ckt, t1, hmax, onStep) {
  let st = T.initial(ckt);
  const s0 = T.settle(ckt, st, 0, hmax * 1e-6, {});
  if (!s0.ok) throw new Error('no start');
  st = s0.st;
  let steps = 0;
  const r = T.advance(ckt, st, s0.dt, t1, { hmax, onStep: (t, res, s, ev, pre) => { steps++; if (onStep) onStep(t, res, s, ev, pre); } });
  r.steps = steps; r.res0 = s0.res;
  return r;
}

// 1. RC charge: v = V (1 − e^{−t/τ}), i(0+) = V/R
{
  const ckt = { nodeCount: 3, elements: [V('V1', 1, 0, 5), R('R1', 1, 2, 1000), Cap('C1', 2, 0, 1e-6)] };
  const tau = 1e-3;
  let worst = 0;
  const r = run(ckt, 5 * tau, tau / 4, (t, res) => { worst = Math.max(worst, Math.abs(res.v[2] - 5 * (1 - Math.exp(-t / tau)))); });
  truthy('rc ok', r.ok);
  near('rc i(0+)', r.res0.el.R1.i, 5e-3, 1e-4);
  nearAbs('rc v(0+)', r.res0.v[2], 0, 1e-5);
  truthy('rc worst error ' + worst, worst < 5e-3);
  near('rc v(5τ)', r.st.x.C1.v, 5 * (1 - Math.exp(-5)), 1e-3);
  truthy('rc steps ' + r.steps, r.steps < 400);
}
// 2. RC discharge from an initial voltage
{
  const ckt = { nodeCount: 2, elements: [R('R1', 1, 0, 2000), Cap('C1', 1, 0, 1e-6, 8)] };
  const r = run(ckt, 4e-3, 1e-3);
  nearAbs('rc discharge', r.st.x.C1.v, 8 * Math.exp(-2), 8 * 5e-4);
}
// 3. RL: i = (V/R)(1 − e^{−tR/L}), v_L(0+) = V
{
  const ckt = { nodeCount: 3, elements: [V('V1', 1, 0, 10), R('R1', 1, 2, 100), Ind('L1', 2, 0, 0.1)] };
  const tau = 1e-3;
  const r = run(ckt, 3 * tau, tau);
  near('rl v_L(0+)', r.res0.el.L1.v, 10, 1e-4);
  near('rl i(3τ)', r.st.x.L1.i, 0.1 * (1 - Math.exp(-3)), 1e-3);
}
// 4. series RLC, underdamped step response
{
  const Rv = 20, Lv = 10e-3, Cv = 1e-6, Vs = 5;
  const ckt = { nodeCount: 4, elements: [V('V1', 1, 0, Vs), R('R1', 1, 2, Rv), Ind('L1', 2, 3, Lv), Cap('C1', 3, 0, Cv)] };
  const al = Rv / (2 * Lv), w0 = 1 / Math.sqrt(Lv * Cv), wd = Math.sqrt(w0 * w0 - al * al);
  const vc = (t) => Vs * (1 - Math.exp(-al * t) * (Math.cos(wd * t) + al / wd * Math.sin(wd * t)));
  let worst = 0;
  const r = run(ckt, 5e-3, 2e-4, (t, res) => { worst = Math.max(worst, Math.abs(res.v[3] - vc(t))); });
  truthy('rlc worst error ' + worst, worst < 0.03);
  // its modes: −α ± jω_d
  const m = T.modes(ckt, r.st, 0, { hmax: 1e-4 });
  truthy('rlc modes', m && m.eig.length === 2);
  near('rlc Re', m.eig[0].re, -al, 1e-3);
  near('rlc Im', Math.abs(m.eig[0].im), wd, 1e-3);
}
// 5. lossless LC tank: the amplitude stays (no numerical damping) over 20 periods
{
  const Lv = 1e-3, Cv = 1e-6;
  const ckt = { nodeCount: 2, elements: [Ind('L1', 1, 0, Lv), Cap('C1', 1, 0, Cv, 1)] };
  const Tn = 2 * Math.PI * Math.sqrt(Lv * Cv);
  let peak = 0;
  const r = run(ckt, 20 * Tn, Tn / 20, (t, res) => { if (t > 19 * Tn) peak = Math.max(peak, Math.abs(res.v[1])); });
  truthy('lc ok', r.ok);
  near('lc amplitude kept', peak, 1, 5e-3);
  const E = 0.5 * Cv * r.st.x.C1.v ** 2 + 0.5 * Lv * r.st.x.L1.i ** 2;
  near('lc energy', E, 0.5 * Cv, 2e-3);
}
// 6. RC low-pass, sine: periodic steady state, amplitude and phase
{
  const f = 1000, Rv = 1000, Cv = 0.2e-6;
  const ckt = { nodeCount: 3, elements: [sine(V('V1', 1, 0, 0), 0, 1, f), R('R1', 1, 2, Rv), Cap('C1', 2, 0, Cv)] };
  const ss = T.steady(ckt, 1 / f, { table: true });
  truthy('lp steady ok', ss.ok);
  truthy('lp one Newton step (linear) ' + ss.iters, ss.iters <= 2);
  const w = 2 * Math.PI * f, H = 1 / Math.sqrt(1 + (w * Rv * Cv) ** 2), ph = -Math.atan(w * Rv * Cv);
  let worst = 0, n = 0;
  for (const s of ss.table) { worst = Math.max(worst, Math.abs(s.res.v[2] - H * Math.sin(w * s.t + ph))); n++; }
  truthy('lp worst error ' + worst + ' in ' + n + ' samples', worst < 3e-3 && n > 60);
}
// 7. RC and a square wave (0 / 5 V, 50 %): steady state swings between V/(1+e^{a}) and V·e^{a}/(1+e^{a}), a = T/2τ
{
  const f = 500, tau = 1e-3;
  const ckt = { nodeCount: 3, elements: [square(V('V1', 1, 0, 0), 5, 0, f, 0.5), R('R1', 1, 2, 1000), Cap('C1', 2, 0, 1e-6)] };
  const ss = T.steady(ckt, 1 / f, { table: true });
  truthy('sq steady ok', ss.ok);
  const a = 1 / (2 * f * tau);
  let lo = Infinity, hi = -Infinity;
  for (const s of ss.table) { lo = Math.min(lo, s.res.v[2]); hi = Math.max(hi, s.res.v[2]); }
  near('sq min', lo, 5 / (1 + Math.exp(a)), 2e-3);
  near('sq max', hi, 5 * Math.exp(a) / (1 + Math.exp(a)), 2e-3);
  // and the transient from zero gets there
  const r = run(ckt, 12 / f, 1 / f / 50);
  near('sq transient end', r.st.x.C1.v, ss.st.x.C1.v, 3e-3);
}
// 8. half-wave rectifier with a capacitor (ideal diode): peak, and ripple ≈ V_p (1 − e^{−t_d/RC})
{
  const f = 50, Vp = 10, Rl = 1000, Cv = 100e-6;
  const ckt = { nodeCount: 3, elements: [sine(V('V1', 1, 0, 0), 0, Vp, f), D('D1', 1, 2, 'ideal'), R('RL', 2, 0, Rl), Cap('C1', 2, 0, Cv)] };
  const ss = T.steady(ckt, 1 / f, { table: true });
  truthy('rect steady ok ' + ss.reason, ss.ok);
  let lo = Infinity, hi = -Infinity;
  for (const s of ss.table) { lo = Math.min(lo, s.res.v[2]); hi = Math.max(hi, s.res.v[2]); }
  near('rect peak', hi, Vp, 2e-3);
  // exact: discharge from just after the peak until the sine meets the exponential again
  const w = 2 * Math.PI * f, tau = Rl * Cv;
  const t1 = (Math.PI - Math.atan(w * tau)) / w;            // the diode stops: the slopes are equal
  const v1 = Vp * Math.sin(w * t1);
  let ta = 1 / f, tb = 1 / f + 1 / (4 * f), t2 = 0;          // solve Vp sin(w t2) = v1 e^{−(t2−t1)/τ} on the next rise
  for (let k = 0; k < 80; k++) { t2 = 0.5 * (ta + tb); if (Vp * Math.sin(w * t2) - v1 * Math.exp(-(t2 - t1) / tau) < 0) ta = t2; else tb = t2; }
  near('rect valley', lo, Vp * Math.sin(w * t2), 3e-3);
  // the transient from zero settles to the same thing
  const r = run(ckt, 15 / f, 1 / f / 100);
  near('rect transient end', r.st.x.C1.v, ss.st.x.C1.v, 5e-3);
}
// 9. bridge rectifier (4 diodes, constant drop) with a capacitor: peak V_p − 2 V_γ
{
  const f = 50, Vp = 12;
  const d = (id, a, k) => D(id, a, k, 'cvd');
  const ckt = { nodeCount: 5, elements: [sine(V('V1', 1, 2, 0), 0, Vp, f), d('D1', 1, 3), d('D2', 2, 3), d('D3', 0, 1), d('D4', 0, 2), R('RL', 3, 0, 500), Cap('C1', 3, 0, 220e-6), R('Rref', 2, 4, 1e9), R('Rr2', 4, 0, 1e9)] };
  const ss = T.steady(ckt, 1 / f, { table: true });
  truthy('bridge steady ok ' + ss.reason, ss.ok);
  let hi = -Infinity, lo = Infinity;
  for (const s of ss.table) { hi = Math.max(hi, s.res.v[3]); lo = Math.min(lo, s.res.v[3]); }
  near('bridge peak', hi, Vp - 1.4, 3e-3);
  truthy('bridge ripple ' + (hi - lo), hi - lo > 0.5 && hi - lo < 2);
}
// 10. buck converter (ideal switch as a MOSFET model, diode, L, C): V_out ≈ D·V_in in continuous conduction
{
  const f = 20e3, Vin = 12, duty = 0.4, Lv = 1e-3, Cv = 47e-6, Rl = 10;
  const ckt = { nodeCount: 5, elements: [
    V('Vin', 1, 0, Vin),
    square(V('Vg', 4, 2, 0), 10, 0, f, duty),                        // gate drive, referred to the source (floating)
    { type: 'M', id: 'M1', n: [4, 1, 2], pmos: false, model: 'sw', Vth: 2, Ron: 1e-3 },
    D('D1', 0, 2, 'ideal'), Ind('L1', 2, 3, Lv), Cap('C1', 3, 0, Cv), R('RL', 3, 0, Rl)] };
  const ss = T.steady(ckt, 1 / f, { table: true });
  truthy('buck steady ok ' + ss.reason + ' iters ' + ss.iters, ss.ok);
  let sum = 0, tprev = 0, vprev = null, ilo = Infinity, ihi = -Infinity;
  for (const s of ss.table) { if (vprev !== null) sum += 0.5 * (s.res.v[3] + vprev) * (s.t - tprev); tprev = s.t; vprev = s.res.v[3]; ilo = Math.min(ilo, s.res.el.L1.i); ihi = Math.max(ihi, s.res.el.L1.i); }
  const vavg = sum * f;
  near('buck Vout', vavg, duty * Vin, 5e-3);
  near('buck ripple of i_L', ihi - ilo, (Vin - vavg) * duty / (f * Lv), 2e-2);
  // from zero: after the start-up it is there too
  const r = run(ckt, 400 / f, 1 / f / 40);
  truthy('buck transient ok', r.ok);
  near('buck transient end v', r.st.x.C1.v, ss.st.x.C1.v, 2e-2);
}
// 11. buck in discontinuous conduction (light load): the inductor current stays at zero for part of the period
{
  const f = 20e3, Vin = 12, duty = 0.3, Lv = 100e-6, Cv = 100e-6, Rl = 100;
  const ckt = { nodeCount: 5, elements: [
    V('Vin', 1, 0, Vin), square(V('Vg', 4, 2, 0), 10, 0, f, duty),
    { type: 'M', id: 'M1', n: [4, 1, 2], pmos: false, model: 'sw', Vth: 2, Ron: 1e-3 },
    D('D1', 0, 2, 'ideal'), Ind('L1', 2, 3, Lv), Cap('C1', 3, 0, Cv), R('RL', 3, 0, Rl)] };
  const ss = T.steady(ckt, 1 / f, { table: true });
  truthy('dcm steady ok ' + ss.reason, ss.ok);
  let zero = 0, tprev = 0, neg = 0, vsum = 0;
  for (const s of ss.table) { const i = s.res.el.L1.i; if (Math.abs(i) < 1e-6) zero += s.t - tprev; if (i < -1e-4) neg++; vsum += s.res.v[3] * (s.t - tprev); tprev = s.t; }
  truthy('dcm: current at zero for a part of the period ' + zero * f, zero * f > 0.2);
  truthy('dcm: never negative', neg === 0);
  // DCM gain: M = 2 / (1 + sqrt(1 + 4K/D²)), K = 2L/(R T)
  const K = 2 * Lv * f / Rl, M = 2 / (1 + Math.sqrt(1 + 4 * K / (duty * duty)));
  near('dcm Vout', vsum * f, M * Vin, 1e-2);
}
// 12. op-amp integrator: v_o = −(1/RC)∫v_in; a symmetric square wave gives a triangle
{
  const f = 1000, Rv = 10e3, Cv = 10e-9;
  const ckt = { nodeCount: 4, elements: [square(V('V1', 1, 0, 0), 1, -1, f, 0.5), R('R1', 1, 2, Rv), Cap('C1', 2, 3, Cv), OA('U1', 0, 2, 3)] };
  let vmin = Infinity, vmax = -Infinity;
  const r = run(ckt, 2 / f, 1 / f / 50, (t, res) => { vmin = Math.min(vmin, res.v[3]); vmax = Math.max(vmax, res.v[3]); });
  truthy('integrator ok', r.ok);
  near('integrator peak', vmin, -1 * (0.5 / f) / (Rv * Cv), 2e-3);
  nearAbs('integrator back to zero', vmax, 0, 1e-2);
  nearAbs('integrator virtual ground', r.res.v[2], 0, 1e-6);
  // steady state: the map has an eigenvalue 1 (any offset is periodic): the present one is kept
  const ss = T.steady(ckt, 1 / f, {});
  truthy('integrator steady ' + ss.reason, ss.ok);
}
// 13. op-amp differentiator: v_o = −RC dv_in/dt (a sine gives a cosine)
{
  const f = 100, Rv = 10e3, Cv = 100e-9;
  const ckt = { nodeCount: 4, elements: [sine(V('V1', 1, 0, 0), 0, 1, f), Cap('C1', 1, 2, Cv), R('R1', 2, 3, Rv), OA('U1', 0, 2, 3)] };
  const ss = T.steady(ckt, 1 / f, { table: true });
  truthy('differentiator steady', ss.ok);
  const w = 2 * Math.PI * f;
  let worst = 0;
  for (const s of ss.table) worst = Math.max(worst, Math.abs(s.res.v[3] + Rv * Cv * w * Math.cos(w * s.t)));
  truthy('differentiator worst ' + worst, worst < 0.02 * Rv * Cv * w);
}
// 14. a capacitor switched straight onto a source, two capacitors in parallel: no blow-up, charge shared
{
  const ckt = { nodeCount: 2, elements: [V('V1', 1, 0, 5), Cap('C1', 1, 0, 1e-6)] };
  const r = run(ckt, 1e-3, 1e-4);
  truthy('c on source ok', r.ok);
  near('c on source', r.st.x.C1.v, 5, 1e-6);
  nearAbs('c on source: no current left', r.st.x.C1.i, 0, 1e-6);
  const ck2 = { nodeCount: 2, elements: [Cap('C1', 1, 0, 1e-6, 6), Cap('C2', 1, 0, 2e-6, 0), R('R1', 1, 0, 1e9)] };
  const r2 = run(ck2, 1e-3, 1e-4);
  near('charge sharing', r2.st.x.C1.v, 2, 1e-3);
}
// 15. a current source into a capacitor: a ramp (no DC solution, the transient is fine)
{
  const ckt = { nodeCount: 2, elements: [I('I1', 0, 1, 1e-3), Cap('C1', 1, 0, 1e-6)] };
  const r = run(ckt, 2e-3, 1e-3);
  truthy('ramp ok', r.ok);
  near('ramp', r.st.x.C1.v, 2, 1e-6);
  truthy('ramp: few steps ' + r.steps, r.steps < 40);
}
// 16. modes of an RC: τ = RC; DC state
{
  const ckt = { nodeCount: 3, elements: [V('V1', 1, 0, 5), R('R1', 1, 2, 4700), Cap('C1', 2, 0, 2.2e-6)] };
  const m = T.modes(ckt, T.initial(ckt), 0, { hmax: 1e-3 });
  near('tau', -1 / m.eig[0].re, 4700 * 2.2e-6, 1e-4);
  const dc = T.dcState(ckt, 0, {});
  near('dc state', dc.st.x.C1.v, 5, 1e-6);
}
// 17. eigenvalues of small matrices
{
  const e = T.eigenvalues([[0, 1, 0], [0, 0, 1], [-6, -11, -6]]).map(z => z.re).sort((a, b) => a - b);
  near('eig -3', e[0], -3, 1e-6); near('eig -2', e[1], -2, 1e-6); near('eig -1', e[2], -1, 1e-6);
  const c = T.eigenvalues([[-1, 5], [-5, -1]]);
  near('eig re', c[0].re, -1, 1e-9); near('eig im', Math.abs(c[0].im), 5, 1e-9);
}
// 18. common period
{
  near('lcm', T.commonPeriod([1 / 50, 1 / 100]), 1 / 50, 1e-9);
  near('lcm 2', T.commonPeriod([1 / 2, 1 / 3]), 1, 1e-9);
  truthy('lcm none', T.commonPeriod([]) === null);
}
// 19. relaxation oscillator (Schmitt trigger and RC): it oscillates, T = 2RC ln((1+β)/(1−β))
{
  const Rv = 10e3, Cv = 100e-9, beta = 0.5;
  const ckt = { nodeCount: 4, elements: [OA('U1', 2, 1, 3), R('Rf', 3, 1, Rv), Cap('C1', 1, 0, Cv, 0.1), R('Ra', 3, 2, 10e3), R('Rb', 2, 0, 10e3)] };
  const Tosc = 2 * Rv * Cv * Math.log((1 + beta) / (1 - beta));
  const flips = [];
  let prev = null;
  const r = run(ckt, 6 * Tosc, Tosc / 20, (t, res) => { const s = res.v[3] > 0; if (prev !== null && s !== prev) flips.push(t); prev = s; });
  truthy('oscillator ok', r.ok);
  truthy('oscillator flips ' + flips.length, flips.length >= 8);
  if (flips.length >= 5) near('oscillator period', flips[4] - flips[2], Tosc, 5e-3);
}
// 20. a DC circuit with a capacitor and an inductor solved in DC: open and short
{
  const r = S.solve({ nodeCount: 4, elements: [V('V1', 1, 0, 10), R('R1', 1, 2, 1000), Ind('L1', 2, 3, 1e-3), R('R2', 3, 0, 1000), Cap('C1', 3, 0, 1e-6)] });
  truthy('dc ok', r.ok);
  near('dc v_C', r.el.C1.v, 5); near('dc i_L', r.el.L1.i, 5e-3); near('dc i_C', r.el.C1.i, 0); near('dc v_L', r.el.L1.v, 0);
}
// 21. astable multivibrator with Ebers-Moll transistors: each switching is a tip-over with no solution that
// goes on continuously (the engine finds the circuit again from the voltages of the capacitors), and the
// period is that of the two discharges, R C ln((2 Vcc − Vbe) / (Vcc − Vbe)) each
{
  const EM = (id, b, c, e) => ({ type: 'Q', id, n: [b, c, e], pnp: false, model: 'em', beta: 100, betaR: 1, Is: 1e-14, VA: 0, Vbe: 0.7, Vcesat: 0.2 });
  const ckt = { nodeCount: 6, elements: [V('V1', 1, 0, 9), R('RC1', 1, 2, 1000), R('RC2', 1, 3, 1000), R('RB1', 1, 5, 47000), R('RB2', 1, 4, 47000), Cap('C1', 2, 4, 1e-6), Cap('C2', 3, 5, 1.2e-6), EM('Q1', 5, 2, 0), EM('Q2', 4, 3, 0)] };
  const Tosc = 47000 * 2.2e-6 * Math.log((18 - 0.72) / (9 - 0.72));
  const rises = [];
  let prev = null;
  const r = run(ckt, 0.4, 0.4 / 400, (t, res) => { const s = res.v[2] > 4.5; if (prev === false && s) rises.push(t); prev = s; });
  truthy('astable ok', r.ok);
  truthy('astable rises ' + rises.length, rises.length >= 4);
  truthy('astable steps ' + r.steps, r.steps < 4000);
  if (rises.length >= 4) near('astable period', rises[3] - rises[2], Tosc, 0.03);
}
// 22. steady state of a series RLC on a square source (the inductor's current moves fast at each edge: the
// start and the end of the period must be compared at the same side of the jump), against the transient
// after many periods
{
  const mk = () => ({ nodeCount: 4, elements: [square(V('V1', 1, 0, 5.06), 5.06, 0, 50, 0.5), R('R1', 1, 2, 100), Ind('L1', 2, 3, 0.1), Cap('C1', 3, 0, 1e-5)] });
  const r = T.steady(mk(), 0.02, { table: true, hmax: 0.02 / 200 });
  truthy('rlc square steady ok ' + r.reason, r.ok);
  truthy('rlc square steady iters ' + r.iters + '/' + r.periods, r.ok && r.iters <= 3 && r.periods <= 2);
  let vEnd = NaN, iEnd = NaN;
  // (both just before the rising edge that ends a period)
  const tr = run(mk(), 0.2, 0.02 / 200, (t, res, st, ev, pre) => { if (pre && t > 0.2 - 1e-9) { vEnd = res.el.C1.v; iEnd = res.el.L1.i; } });
  truthy('rlc square transient ok', tr.ok);
  if (r.ok) {
    const last = r.table.find(s => s.t >= 0.02 * (1 - 1e-9));
    nearAbs('rlc square steady v_C', last.res.el.C1.v, vEnd, 2e-3);
    nearAbs('rlc square steady i_L', last.res.el.L1.i, iEnd, 2e-5);
  }
  // a circuit that rings thousands of times between two edges of its source: still found (given the time)
  const ring = { nodeCount: 4, elements: [square(V('V1', 1, 0, 5), 5, 0, 2.4, 0.5), R('R1', 1, 2, 1.02), Ind('L1', 2, 3, 0.0121), Cap('C1', 3, 0, 2.44e-8)] };
  const r2 = T.steady(ring, 1 / 2.4, { hmax: 1 / 2.4 / 200, until: Date.now() + 20000 });
  truthy('ringing rlc steady ok ' + r2.reason, r2.ok);
}
// 23. natural modes with many capacitors and inductors
{
  // a uniform RC ladder of 12 sections: λ_k = −(2/RC)·(1 − cos((2k − 1)·π/(2n + 1)))
  const n = 12, Rv = 1000, Cv = 1e-6, els = [V('V1', 1, 0, 5)];
  for (let j = 0; j < n; j++) { els.push(R('R' + j, j + 1, j + 2, Rv)); els.push(Cap('C' + j, j + 2, 0, Cv)); }
  const ladder = { nodeCount: n + 2, elements: els };
  const m = T.modes(ladder, T.initial(ladder), 0, {});
  truthy('ladder modes', m && m.eig.length === n);
  if (m) {
    const got = m.eig.map(z => z.re).sort((p, q) => q - p);
    for (let k = 1; k <= n; k++) near('ladder λ' + k, got[k - 1], -(2 / (Rv * Cv)) * (1 - Math.cos((2 * k - 1) * Math.PI / (2 * n + 1))), 1e-6);
    truthy('ladder: all real', m.eig.every(z => z.im === 0));
  }
  // eight RC branches with time constants from 10 ns to 0.1 s (seven decades), each loaded by the next
  const e2 = [V('V1', 1, 0, 5)], taus = [];
  for (let j = 0; j < 8; j++) { const Rj = 100, Cj = Math.pow(10, -10 + j); e2.push(R('R' + j, 1, j + 2, Rj)); e2.push(Cap('C' + j, j + 2, 0, Cj)); taus.push(Rj * Cj); }
  const wide = { nodeCount: 10, elements: e2 };
  const m2 = T.modes(wide, T.initial(wide), 0, {});
  truthy('wide modes', m2 && m2.eig.length === 8);
  if (m2) { const got = m2.eig.map(z => -1 / z.re).sort((p, q) => p - q); taus.forEach((tau, j) => near('wide τ' + j, got[j] / tau, 1, 1e-6)); }
  // three LC tanks of very different frequencies, lightly coupled to one source: f_k = 1/(2π·√(L·C)), σ = R/(2L)
  const e3 = [V('V1', 1, 0, 1)], want = [];
  [[1e-3, 1e-6, 0.5], [1e-1, 1e-4, 1], [1e-5, 1e-9, 2]].forEach(([L, C, Rs], j) => {
    e3.push(R('R' + j, 1, 10 + j, Rs)); e3.push(Ind('L' + j, 10 + j, 20 + j, L)); e3.push(Cap('C' + j, 20 + j, 0, C));
    want.push({ s: Rs / (2 * L), w: Math.sqrt(1 / (L * C) - Math.pow(Rs / (2 * L), 2)) });
  });
  const tanks = { nodeCount: 30, elements: e3 };
  const m3 = T.modes(tanks, T.initial(tanks), 0, {});
  truthy('tanks modes', m3 && m3.eig.length === 6);
  if (m3) {
    const up = m3.eig.filter(z => z.im > 0).sort((p, q) => p.im - q.im), ws = want.slice().sort((p, q) => p.w - q.w);
    truthy('tanks: three pairs', up.length === 3);
    ws.forEach((x, j) => { if (up[j]) { near('tank ω' + j, up[j].im / x.w, 1, 1e-6); near('tank σ' + j, -up[j].re / x.s, 1, 1e-5); } });
  }
  // a matrix whose characteristic polynomial loses its small roots (spread 1e12)
  const e = T.eigenvalues([[-1e12, 3e5, 0], [2, -1e6, 1e-3], [0, 5, -1]]);
  truthy('stiff eig', e && e.length === 3);
  if (e) { const g = e.map(z => z.re).sort((p, q) => p - q); near('stiff λ1', g[0] / -1e12, 1, 1e-9); near('stiff λ2', g[1] / -1e6, 1, 1e-5); near('stiff λ3', g[2] / -(1 - 5e-9), 1, 1e-6); }
}

// 24. switches worked by a clock: a contact is a short circuit (ammeter) while closed and an open circuit
// (voltmeter) while open
{
  const contact = (id, a, b, f, duty, inv) => { const at = (t) => { const p = t * f; return (p - Math.floor(p) < duty) !== !!inv ? 1 : 0; }; return { type: at(0) ? 'AM' : 'VM', id, n: [a, b], sw: true, at, T: 1 / f, edges: [0, duty] }; };
  // RC on a changeover switch: on A (the source) a part D of the period, on B (ground) for the rest
  {
    const Vs = 10, f = 250, D = 0.3, tau = 1e-3, Tp = 1 / f;
    const mk = () => ({ nodeCount: 4, elements: [V('V1', 1, 0, Vs), contact('S#a', 2, 1, f, D, false), contact('S#b', 2, 0, f, D, true), R('R1', 2, 3, 1000), Cap('C1', 3, 0, 1e-6)] });
    const a = Math.exp(-D * Tp / tau), b = Math.exp(-(1 - D) * Tp / tau);
    const v1 = Vs * (1 - a) / (1 - a * b), v0 = v1 * b;
    const r = T.steady(mk(), Tp, { table: true, hmax: Tp / 200 });
    truthy('clocked spdt steady ok ' + r.reason, r.ok);
    if (r.ok) {
      nearAbs('clocked spdt v_C at the start', r.table[0].res.el.C1.v, v0, 2e-3);
      nearAbs('clocked spdt v_C at the changeover', r.table.find(s => s.t >= D * Tp * (1 - 1e-9)).res.el.C1.v, v1, 2e-3);
      // the closed contact carries the current, the open one none
      const on = r.table.find(s => s.t > 0.1 * Tp && s.t < 0.2 * Tp), off = r.table.find(s => s.t > 0.5 * Tp && s.t < 0.6 * Tp);
      truthy('clocked spdt on A', Math.abs(on.res.el['S#a'].v) < 1e-9 && Math.abs(on.res.el['S#b'].i) < 1e-12 && Math.abs(Math.abs(on.res.el['S#a'].i) - Math.abs(on.res.el.R1.i)) < 1e-9);
      truthy('clocked spdt on B', Math.abs(off.res.el['S#b'].v) < 1e-9 && Math.abs(off.res.el['S#a'].i) < 1e-12 && Math.abs(off.res.el['S#a'].v + Vs) < 1e-9);
    }
    // the transient from rest goes to the same cycle
    let vEnd = NaN;
    const tr = run(mk(), 10 * Tp, Tp / 200, (t, res, st, ev, pre) => { if (pre && t > 10 * Tp - 1e-9) vEnd = res.el.C1.v; });
    truthy('clocked spdt transient ok', tr.ok);
    nearAbs('clocked spdt transient v_C', vEnd, v0, 5e-3);
  }
  // buck converter with an ideal switch and an ideal diode: V_out = D·V_in, ΔI_L = (V_in − V_out)·D·T / L
  {
    const Vin = 12, f = 20000, duty = 0.4, L = 1e-3, Tp = 1 / f;
    const ckt = { nodeCount: 4, elements: [V('Vin', 1, 0, Vin), contact('S1', 1, 2, f, duty, false), D('D1', 0, 2, 'ideal', { Vf: 0 }), Ind('L1', 2, 3, L), Cap('C1', 3, 0, 4.7e-5), R('RL', 3, 0, 10)] };
    const r = T.steady(ckt, Tp, { table: true, hmax: Tp / 100 });
    truthy('buck steady ok ' + r.reason, r.ok);
    if (r.ok) {
      let area = 0, lo = Infinity, hi = -Infinity;
      for (let k = 1; k < r.table.length; k++) area += (r.table[k].t - r.table[k - 1].t) * (r.table[k].res.el.RL.v + r.table[k - 1].res.el.RL.v) / 2;
      for (const s of r.table) { lo = Math.min(lo, s.res.el.L1.i); hi = Math.max(hi, s.res.el.L1.i); }
      const span = r.table[r.table.length - 1].t - r.table[0].t;
      near('buck mean V_out', area / span, duty * Vin, 5e-3);
      near('buck ripple of i_L', hi - lo, (Vin - duty * Vin) * duty * Tp / L, 2e-2);
      truthy('buck continuous conduction', lo > 0);
    }
  }
  // synchronous buck: a second switch, the complement of the first (it starts the period open), in the place
  // of the diode. V_out = D·V_in also with a light load, where the current of the inductor goes negative
  {
    const Vin = 12, f = 20000, duty = 0.3, Tp = 1 / f;
    const ckt = { nodeCount: 4, elements: [V('Vin', 1, 0, Vin), contact('S1', 1, 2, f, duty, false), contact('S2', 2, 0, f, duty, true), Ind('L1', 2, 3, 1e-3), Cap('C1', 3, 0, 4.7e-5), R('RL', 3, 0, 200)] };
    const r = T.steady(ckt, Tp, { table: true, hmax: Tp / 100 });
    truthy('sync buck steady ok ' + r.reason, r.ok);
    if (r.ok) {
      let area = 0, lo = Infinity, both = false;
      for (let k = 1; k < r.table.length; k++) area += (r.table[k].t - r.table[k - 1].t) * (r.table[k].res.el.RL.v + r.table[k - 1].res.el.RL.v) / 2;
      for (const s of r.table) { lo = Math.min(lo, s.res.el.L1.i); if (Math.abs(s.res.el.S1.i) > 1e-9 && Math.abs(s.res.el.S2.i) > 1e-9) both = true; }
      near('sync buck mean V_out', area / (r.table[r.table.length - 1].t - r.table[0].t), duty * Vin, 5e-3);
      truthy('sync buck: negative inductor current', lo < 0);
      truthy('sync buck: never both closed', !both);
    }
  }
}

// The impulses of an instant (Dirac): the current forced through an inductor jumps → a voltage of area L·Δi; the
// voltage forced across a capacitor jumps → a current of area C·Δv. Each solution of such an instant carries
// them (res.imp, shaped like a solution, its values being areas); none when nothing jumps.
{
  const imps = (table) => table.filter(s => s.res.imp).map(s => ({ t: s.t, imp: s.res.imp }));
  // a square current, −1 mA / 1 mA at 50 Hz, through 820 mH: ±1.64 mV·s at every edge
  {
    const Tp = 0.02, ckt = { nodeCount: 2, elements: [square(I('I1', 0, 1, 0), 1e-3, -1e-3, 50, 0.5), Ind('L1', 1, 0, 0.82)] };
    const r = T.steady(ckt, Tp, { table: true, hmax: Tp / 100 });
    truthy('impulse: I square into L, steady ' + r.reason, r.ok);
    if (r.ok) {
      const im = imps(r.table);
      truthy('impulse: at 0, T/2 and T', im.length === 3 && Math.abs(im[0].t) < 1e-9 && Math.abs(im[1].t - Tp / 2) < 1e-6 && Math.abs(im[2].t - Tp) < 1e-6);
      if (im.length === 3) {
        near('impulse: V_L area at the rising edge', im[0].imp.el.L1.v, 0.82 * 2e-3, 1e-6);
        near('impulse: V_L area at the falling edge', im[1].imp.el.L1.v, -0.82 * 2e-3, 1e-6);
        near('impulse: the source takes the opposite', im[0].imp.el.I1.v, -0.82 * 2e-3, 1e-6);
        near('impulse: the node too', im[0].imp.v[1], 0.82 * 2e-3, 1e-6);
        truthy('impulse: no current impulse', im.every(q => q.imp.el.L1.i === 0 && q.imp.el.I1.i === 0));
      }
      // (the value before the jump is the solution just before it in the table)
      const k = r.table.findIndex(s => s.res.imp && s.t > 1e-6);
      truthy('impulse: the solution before it is at the same instant, without one', k > 0 && !r.table[k - 1].res.imp && Math.abs(r.table[k - 1].t - r.table[k].t) < 1e-6);
    }
    // whatever the negligible time of the instant
    const st = T.initial(ckt), a = T.settle(ckt, st, 0, 1e-7, {}), b = T.settle(ckt, st, 0, 1e-10, {});
    truthy('impulse: from the initial current', a.ok && b.ok && !!a.res.imp && !!b.res.imp);
    if (a.res.imp && b.res.imp) { near('impulse: L·(1 mA − 0)', a.res.imp.el.L1.v, 0.82e-3, 1e-6); near('impulse: same area with a shorter time', b.res.imp.el.L1.v, a.res.imp.el.L1.v, 1e-6); }
  }
  // a resistor in series does not change it, and has none itself
  {
    const ckt = { nodeCount: 3, elements: [square(I('I1', 0, 1, 0), 1e-3, -1e-3, 50, 0.5), R('R1', 1, 2, 1000), Ind('L1', 2, 0, 0.82)] };
    const seen = [];
    const r = run(ckt, 0.025, 0.02 / 50, (t, res) => { if (res.imp) seen.push({ t, imp: res.imp }); });
    truthy('impulse: series R, run', r.ok && seen.length === 2);
    if (seen.length === 2) {
      near('impulse: series R, V_L', seen[0].imp.el.L1.v, -0.82 * 2e-3, 1e-6);
      truthy('impulse: series R, none across R', seen[0].imp.el.R1.v === 0 && seen[0].imp.el.R1.i === 0);
      near('impulse: series R, the source', seen[0].imp.el.I1.v, 0.82 * 2e-3, 1e-6);
    }
  }
  // two inductors in series: each its own L·Δi
  {
    const ckt = { nodeCount: 3, elements: [I('I1', 0, 1, 2e-3), Ind('L1', 1, 2, 0.1), Ind('L2', 2, 0, 0.3)] };
    const a = T.settle(ckt, T.initial(ckt), 0, 1e-7, {});
    truthy('impulse: two inductors', a.ok && !!a.res.imp);
    if (a.res.imp) { near('impulse: L1·Δi', a.res.imp.el.L1.v, 0.1 * 2e-3, 1e-6); near('impulse: L2·Δi', a.res.imp.el.L2.v, 0.3 * 2e-3, 1e-6); near('impulse: their sum at the node', a.res.imp.v[1], 0.4 * 2e-3, 1e-6); }
  }
  // an inductor with its current, left with no way (a switch opened: a source of no current): −L·i
  {
    const ckt = { nodeCount: 3, elements: [I('I1', 0, 1, 0), R('R1', 1, 2, 100), Ind('L1', 2, 0, 0.1, 0.065)] };
    const a = T.settle(ckt, T.initial(ckt), 0, 1e-7, {});
    truthy('impulse: current cut', a.ok && !!a.res.imp);
    if (a.res.imp) near('impulse: −L·i', a.res.imp.el.L1.v, -0.1 * 0.065, 1e-6);
  }
  // a square voltage, 0 / 5 V, across 1 µF: ±5 µA·s (the charge C·Δv), no voltage impulse
  {
    const ckt = { nodeCount: 2, elements: [square(V('V1', 1, 0, 0), 5, 0, 100, 0.5), Cap('C1', 1, 0, 1e-6)] };
    const seen = [];
    const r = run(ckt, 0.012, 0.01 / 50, (t, res) => { if (res.imp) seen.push({ t, imp: res.imp }); });
    truthy('impulse: V square across C, run', r.ok && !!r.res0.imp && seen.length === 2);
    if (r.res0.imp && seen.length === 2) {
      near('impulse: C·Δv at the start', r.res0.imp.el.C1.i * 1e6, 5, 1e-6);
      near('impulse: −C·Δv at the falling edge', seen[0].imp.el.C1.i * 1e6, -5, 1e-6);
      near('impulse: C·Δv at the rising edge', seen[1].imp.el.C1.i * 1e6, 5, 1e-6);
      truthy('impulse: no voltage impulse', seen[0].imp.el.C1.v === 0 && seen[0].imp.v[1] === 0);
    }
  }
  // two capacitors in series across the step: the same charge through both, C1·C2/(C1 + C2)·Δv
  {
    const ckt = { nodeCount: 3, elements: [V('V1', 1, 0, 6), Cap('C1', 1, 2, 1e-6), Cap('C2', 2, 0, 2e-6)] };
    const a = T.settle(ckt, T.initial(ckt), 0, 1e-7, {});
    truthy('impulse: two capacitors', a.ok && !!a.res.imp);
    if (a.res.imp) { near('impulse: charge of C1', a.res.imp.el.C1.i * 1e6, 4, 1e-5); near('impulse: charge of C2', a.res.imp.el.C2.i * 1e6, 4, 1e-5); }
  }
  // a sawtooth current, ±1 mA at 50 Hz, through 820 mH: a constant L·di/dt = L·2·I_p·f while it rises, and an
  // impulse of area −L·2·I_p each time it falls
  {
    const Tp = 0.02, Ip = 1e-3, L = 0.82;
    const sawt = (el, off, amp, f) => Object.assign(el, { at: (t) => { const p = t * f; return off + amp * (2 * (p - Math.floor(p)) - 1); }, T: 1 / f, edges: [0] });
    const ckt = { nodeCount: 2, elements: [sawt(I('I1', 0, 1, 0), 0, Ip, 50), Ind('L1', 1, 0, L)] };
    const r = T.steady(ckt, Tp, { table: true, hmax: Tp / 100 });
    truthy('sawtooth into L, steady ' + r.reason, r.ok);
    if (r.ok) {
      const im = imps(r.table);
      truthy('sawtooth: an impulse at each end of the period only', im.length === 2 && Math.abs(im[0].t) < 1e-9 && Math.abs(im[1].t - Tp) < 1e-6);
      if (im.length === 2) near('sawtooth: area −L·2·I_p', im[0].imp.el.L1.v, -L * 2 * Ip, 1e-5);
      const mid = r.table.filter(s => s.t > 0.1 * Tp && s.t < 0.9 * Tp);
      truthy('sawtooth: V_L = L·2·I_p·f in between', mid.length > 10 && mid.every(s => Math.abs(s.res.el.L1.v - L * 2 * Ip * 50) < 1e-4 * L * 2 * Ip * 50));
    }
  }
  // nothing jumps where a resistor is in the way: no impulse, in the run or in steady state
  for (const [name, ckt] of [
    ['RC', { nodeCount: 3, elements: [square(V('V1', 1, 0, 0), 5, 0, 100, 0.5), R('R1', 1, 2, 1000), Cap('C1', 2, 0, 1e-6)] }],
    ['RL', { nodeCount: 3, elements: [square(V('V1', 1, 0, 0), 5, 0, 100, 0.5), R('R1', 1, 2, 1000), Ind('L1', 2, 0, 0.82)] }],
    ['R ∥ L', { nodeCount: 2, elements: [square(I('I1', 0, 1, 0), 1e-3, -1e-3, 100, 0.5), R('R1', 1, 0, 1000), Ind('L1', 1, 0, 0.82)] }],
    ['RLC', { nodeCount: 4, elements: [square(V('V1', 1, 0, 0), 5, 0, 100, 0.5), R('R1', 1, 2, 100), Ind('L1', 2, 3, 0.01), Cap('C1', 3, 0, 1e-6)] }]]) {
    let n = 0;
    const r = run(ckt, 0.025, 0.01 / 50, (t, res) => { if (res.imp) n++; });
    truthy('no impulse: ' + name + ', run', r.ok && !r.res0.imp && n === 0);
    const ss = T.steady(ckt, 0.01, { table: true, hmax: 0.01 / 100 });
    truthy('no impulse: ' + name + ', steady state', ss.ok && ss.table.every(s => !s.res.imp));
  }
}

// 25. no periodic regime: a capacitor fed by a current of non-zero mean that nothing takes away, an inductor
// across a voltage of non-zero mean (found in a few periods: 'drift'). Independent parts of a circuit (meeting at
// the reference only) have each their own steady state, or none: the part that has one is shown in steady state.
{
  const saw = (el, off, amp, f) => Object.assign(el, { at: (t) => { const x = t * f - Math.floor(t * f); return off + amp * (2 * x - 1); }, T: 1 / f, edges: [0] });
  const ckt = { nodeCount: 3, elements: [saw(I('I1', 0, 1, 0), 1e-3, 5e-4, 50), saw(I('I2', 0, 2, 0), 1e-3, 5e-4, 50), Cap('C1', 2, 0, 278e-9), Ind('L1', 1, 0, 3.09)] };
  const r = T.steady(ckt, 0.02, { table: true, hmax: 1e-4, until: Date.now() + 3000 });
  truthy('drift C: no steady state', !r.ok && r.reason === 'drift');
  truthy('two parts', T.parts(ckt).length === 2);
  const rp = T.steadyParts(ckt, 0.02, { table: true, hmax: 1e-4, until: Date.now() + 3000 });
  truthy('parts: the part of L1 has one', rp.ok && rp.failed.length === 1 && rp.failed[0].dyn.join() === 'C1');
  if (rp.ok) {
    const mid = rp.table.find(e => e.t > 0.01);
    near('parts: v of L1 = L·di/dt', Math.abs(mid.res.el.L1.v), 3.09 * 1e-3 / 0.02, 1e-3);
    near('parts: i of L1 at T/2', Math.abs(mid.res.el.L1.i), 1e-3, 2e-2);
    truthy('parts: no value for C1', !mid.res.el.C1 && isNaN(mid.res.v[2]));
  }
  // constant sources: the same with the DC operating point
  const dc = { nodeCount: 4, elements: [I('I2', 0, 2, 1e-3), Cap('C1', 2, 0, 1e-6), V('V1', 1, 0, 5), R('R1', 1, 3, 100), Ind('L1', 3, 0, 0.1)] };
  const d = T.dcParts(dc, 0, {});
  truthy('dc parts', d.ok && d.failed.length === 1 && d.failed[0].dyn.join() === 'C1');
  if (d.ok) near('dc parts: i of L1', d.res.el.L1.i, 0.05, 1e-6);
  // one part only, joined by a node other than the reference: as before
  truthy('one part', T.parts({ nodeCount: 3, elements: [V('V1', 1, 0, 1), R('R1', 1, 2, 1), Cap('C1', 2, 0, 1e-6), Ind('L1', 2, 0, 1)] }).length === 1);
  const ckl = { nodeCount: 2, elements: [square(V('V1', 1, 0, 0), 2, 0, 100, 0.5), R('R1', 1, 0, 50), Ind('L1', 1, 0, 0.1)] };
  const rl = T.steady(ckl, 0.01, { table: true, hmax: 5e-5, until: Date.now() + 3000 });
  truthy('drift L: no steady state', !rl.ok && rl.reason === 'drift');
  // a mean of zero: there is one (the capacitor's voltage then goes up and down)
  const ck0 = { nodeCount: 2, elements: [sine(I('I1', 0, 1, 0), 0, 1e-3, 50), Cap('C1', 1, 0, 1e-6), R('R1', 1, 0, 1e5)] };
  const r0 = T.steady(ck0, 0.02, { table: true, hmax: 1e-4, until: Date.now() + 3000 });
  truthy('no drift with a mean of zero', r0.ok);
  // three parts that step at their own instants (three RL phases on one star point, the reference): at every
  // instant of the merged table each part is where its own solution is, not where its last step left it
  {
    const w = 2 * Math.PI * 50, els = [];
    for (let k = 0; k < 3; k++) {
      const ph = -2 * Math.PI / 3 * k;
      els.push(Object.assign(V('E' + k, 1 + 2 * k, 0, 0), { at: (t) => 325 * Math.sin(w * t + ph), T: 0.02 }));
      els.push(R('R' + k, 1 + 2 * k, 2 + 2 * k, 40 + 10 * k), Ind('L' + k, 2 + 2 * k, 0, 0.05 + 0.03 * k));
    }
    const c3 = { nodeCount: 7, elements: els };
    truthy('three parts', T.parts(c3).length === 3);
    const r3 = T.steadyParts(c3, 0.02, { table: true, hmax: 1e-4, until: Date.now() + 5000 });
    let worst = 0;
    if (r3.ok) for (const e of r3.table) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(e.res.v[1 + 2 * k] - 325 * Math.sin(w * e.t - 2 * Math.PI / 3 * k)));
    truthy('three parts: every source at the instant of the table (' + worst.toExponential(2) + ' V)', r3.ok && worst < 0.05);
  }
}

// switches worked by a voltage (SW): a half bridge driven by a comparator, sine against triangle (SPWM). The
// output is ±100 V as the comparator says, and the fundamental of the load current is m·Vdc / |Z|.
{
  const tri = (t, f) => { const x = t * f - Math.floor(t * f); return x < 0.25 ? 4 * x : x < 0.75 ? 2 - 4 * x : 4 * x - 4; };
  const ckt = { nodeCount: 8, elements: [
    sine(V('Vs', 1, 0, 0), 0, 0.8, 50), Object.assign(V('Vt', 2, 0, 0), { at: (t) => tri(t, 1050), T: 1 / 1050, edges: [0.25, 0.75] }), OA('U1', 1, 2, 3),
    V('Vp', 4, 0, 100), V('Vn', 0, 5, 100),
    { type: 'SW', id: 'S1', n: [4, 6], cn: [3, 0], vth: 0, inv: false }, { type: 'SW', id: 'S2', n: [6, 5], cn: [3, 0], vth: 0, inv: true },
    R('R1', 6, 7, 10), Ind('L1', 7, 0, 0.01)] };
  let wrong = 0;
  const pts = [];
  const r = run(ckt, 0.1, 2e-5, (t, res) => {
    const d = 0.8 * Math.sin(2 * Math.PI * 50 * t) - tri(t, 1050), v = res.v[6];
    if (Math.abs(Math.abs(v) - 100) > 1e-3 || (Math.abs(d) > 0.01 && Math.sign(v) !== Math.sign(d))) wrong++;
    if (t > 0.08) pts.push([t, res.el.R1.i]);
  });
  truthy('spwm: ±100 V as the comparator says (' + wrong + ' wrong)', r.ok !== false && wrong === 0);
  let a = 0, b = 0;
  for (let k = 1; k < pts.length; k++) { const [t0, i0] = pts[k - 1], [t1, i1] = pts[k], tm = (t0 + t1) / 2, im = (i0 + i1) / 2; a += im * Math.sin(2 * Math.PI * 50 * tm) * (t1 - t0); b += im * Math.cos(2 * Math.PI * 50 * tm) * (t1 - t0); }
  near('spwm: fundamental of the load current', 2 / 0.02 * Math.hypot(a, b), 80 / Math.hypot(10, 2 * Math.PI * 50 * 0.01), 2e-3);
}

console.log(`${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
