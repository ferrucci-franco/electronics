// Checks of the electrotechnics quantities (js/power.js) against the phasor calculation.  Run: node tests/power.test.js
'use strict';
const T = require('../js/transient.js');
const P = require('../js/power.js');

let fails = 0, count = 0;
function near(name, got, want, tol) {
  count++;
  tol = tol == null ? 2e-3 : tol;
  const ok = Math.abs(got - want) <= tol * Math.max(1e-9, Math.abs(want));
  if (!ok) { fails++; console.log('FAIL', name, 'got', got, 'want', want); }
}
function nearAbs(name, got, want, tol) { count++; if (!(Math.abs(got - want) <= tol)) { fails++; console.log('FAIL', name, 'got', got, 'want', want); } }
function truthy(name, v) { count++; if (!v) { fails++; console.log('FAIL', name, v); } }

// ---- complex numbers, for the phasor reference ----
const C = (re, im) => ({ re, im: im || 0 });
const add = (a, b) => C(a.re + b.re, a.im + b.im), sub = (a, b) => C(a.re - b.re, a.im - b.im);
const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const abs = (a) => Math.hypot(a.re, a.im), conj = (a) => C(a.re, -a.im);
const pol = (m, deg) => C(m * Math.cos(deg * Math.PI / 180), m * Math.sin(deg * Math.PI / 180));
const par = (a, b) => div(mul(a, b), add(a, b));

// ---- netlists ----
const f = 50, w = 2 * Math.PI * f, Tp = 1 / f;
const R = (id, a, b, R) => ({ type: 'R', id, n: [a, b], R });
const Cap = (id, a, b, C) => ({ type: 'C', id, n: [a, b], C, v0: 0 });
const Ind = (id, a, b, L) => ({ type: 'L', id, n: [a, b], L, i0: 0 });
const D = (id, a, k) => ({ type: 'D', id, n: [a, k], model: 'cvd', Vf: 0.8, rd: 0.05, Is: 1e-14, N: 1 });
// a sine source of RMS value Vr and phase (deg): v = √2·Vr·sin(ωt + φ)
const Vs = (id, p, m, Vr, deg) => ({ type: 'V', id, n: [p, m], V: 0, T: Tp, at: (t) => Math.SQRT2 * Vr * Math.sin(w * t + (deg || 0) * Math.PI / 180) });

// the steady state of a circuit and the uniform samples of an element (v, i) or of a node voltage
function solve(ckt) {
  const ss = T.steady(P.damp(ckt, f), Tp, { table: true, hmax: Tp / 256 });
  if (!ss.ok) throw new Error('no steady state: ' + ss.reason);
  return ss.table;
}
const elV = (tab, id) => P.uniform(tab, Tp, 0, (s) => s.res.el[id].v);
const elI = (tab, id) => P.uniform(tab, Tp, 0, (s) => s.res.el[id].i);
const nodeV = (tab, a, b) => P.uniform(tab, Tp, 0, (s) => s.res.v[a] - (b ? s.res.v[b] : 0));
// the analysis of an element (receiver convention: its i enters its first terminal)
const elA = (tab, id, opts) => P.analyze(elV(tab, id), elI(tab, id), opts);
// a source: generator convention (the power it delivers)
const srcA = (tab, id) => { const i = elI(tab, id).map((x) => -x); return P.analyze(elV(tab, id), i); };

// the reference values of an element from its phasors (U across it, I through it)
function refOf(U, I) {
  const S = mul(U, conj(I));
  return { V: abs(U), I: abs(I), P: S.re, Q: S.im, S: abs(U) * abs(I) };
}
function check(name, a, ref, tol) {
  near(name + ' V', a.V, ref.V, tol);
  near(name + ' I', a.I, ref.I, tol);
  nearAbs(name + ' P', a.P, ref.P, (tol || 2e-3) * ref.S);
  nearAbs(name + ' Q', a.Q, ref.Q, (tol || 2e-3) * ref.S);
  near(name + ' S', a.S, ref.S, tol);
  truthy(name + ' D = 0 (' + a.Draw + ')', a.D === 0);
}

// 0. the functions themselves, on synthetic waveforms
{
  const N = 512, v = new Float64Array(N), i = new Float64Array(N);
  for (let k = 0; k < N; k++) { const th = 2 * Math.PI * k / N; v[k] = Math.SQRT2 * 230 * Math.sin(th); i[k] = Math.SQRT2 * 10 * Math.sin(th - Math.PI / 3); }
  const a = P.analyze(v, i, { harm: true });
  near('syn V', a.V, 230, 1e-9); near('syn I', a.I, 10, 1e-9);
  near('syn P', a.P, 2300 * 0.5, 1e-9); near('syn Q', a.Q, 2300 * Math.sin(Math.PI / 3), 1e-9);
  near('syn phi', a.phi, 60, 1e-9); truthy('syn ind', a.kind === 'ind');
  near('syn phV', a.phV + 1, 1, 1e-9); near('syn Z', a.Z.mag, 23, 1e-9);
  near('syn PF', a.PF, 0.5, 1e-9); truthy('syn D 0', a.D === 0 && a.thdI === 0);
  // a current with a third harmonic of 50 %: THD = 0.5, D = V·I₃
  for (let k = 0; k < N; k++) { const th = 2 * Math.PI * k / N; i[k] = Math.SQRT2 * 10 * (Math.sin(th) + 0.5 * Math.sin(3 * th)); }
  const b = P.analyze(v, i, { harm: true });
  near('h3 THD', b.thdI, 0.5, 1e-9); near('h3 P', b.P, 2300, 1e-9); nearAbs('h3 Q', b.Q, 0, 1e-6);
  near('h3 D', b.D, 230 * 5, 1e-9); near('h3 harm 3', b.harmI[2].X, 5, 1e-9); near('h3 PF', b.PF, 1 / Math.sqrt(1.25), 1e-9);
  // the uniform resampling of a jump
  const u = P.uniform([{ t: 0, x: 0 }, { t: 0.5, x: 0 }, { t: 0.5, x: 1 }, { t: 1, x: 1 }], 1, 4);
  truthy('uniform jump ' + Array.from(u), u[0] === 0 && u[1] === 0 && u[2] === 1 && u[3] === 1);
  // plate of a load and capacitor bank
  const z = P.plateZ(230, 1000, 0.8, false, '1', 50);
  near('plate |Z|', z.mag, 230 * 230 / 1250, 1e-12); near('plate R', z.R, 230 * 230 / 1250 * 0.8, 1e-12); near('plate L', z.L, 230 * 230 / 1250 * 0.6 / w, 1e-12);
  near('bank C', P.bankC(3000, 400, 'D', 50), 1000 / (w * 400 * 400), 1e-12);
  // the motor at full load gives its plate, without load a low cos φ
  const m1 = P.motorPQ(4000, 0.85, 0.82, 1), m0 = P.motorPQ(4000, 0.85, 0.82, 0);
  near('motor P(1)', m1.P, 4000 / 0.85, 1e-12); near('motor cos(1)', m1.cosphi, 0.82, 1e-9); near('motor eta(1)', m1.eta, 0.85, 1e-12);
  truthy('motor cos(0) ' + m0.cosphi, m0.cosphi < 0.25);
}

// 1. series R, RL, RC, RLC at 230 V
for (const [name, Rv, Lv, Cv] of [['R', 50, 0, 0], ['RL', 30, 0.1, 0], ['RC', 40, 0, 100e-6], ['RLC', 20, 0.2, 60e-6]]) {
  const el = [Vs('V1', 1, 0, 230, 0)];
  let nd = 1, nodes = 2;
  el.push(R('R1', nd, nodes, Rv)); nd = nodes++;
  if (Lv) { el.push(Ind('L1', nd, nodes, Lv)); nd = nodes++; }
  if (Cv) { el.push(Cap('C1', nd, nodes, Cv)); nd = nodes++; }
  // close the loop: the last node back to the reference
  const last = el[el.length - 1]; last.n[1] = 0; nodes--;
  const ckt = { nodeCount: nodes, elements: el };
  const tab = solve(ckt);
  const Z = add(C(Rv), add(C(0, Lv ? w * Lv : 0), C(0, Cv ? -1 / (w * Cv) : 0)));
  const U = pol(230, 0), I = div(U, Z);
  check('series ' + name + ' source', srcA(tab, 'V1'), refOf(U, I));
  check('series ' + name + ' R', elA(tab, 'R1'), refOf(mul(I, C(Rv)), I));
  if (Lv) check('series ' + name + ' L', elA(tab, 'L1'), refOf(mul(I, C(0, w * Lv)), I));
  if (Cv) check('series ' + name + ' C', elA(tab, 'C1'), refOf(mul(I, C(0, -1 / (w * Cv))), I));
  const a = srcA(tab, 'V1');
  near('series ' + name + ' |Z|', a.Z.mag, abs(Z));
  nearAbs('series ' + name + ' φ', a.phi, Math.atan2(Z.im, Z.re) * 180 / Math.PI, 0.1);
  near('series ' + name + ' cos φ', a.cosphi, Z.re / abs(Z));
  if (name === 'RL') truthy('RL ind', a.kind === 'ind');
  if (name === 'RC') truthy('RC cap', a.kind === 'cap');
  // the balance: what the source delivers is what the elements take
  let Pl = 0, Ql = 0;
  for (const e of el) if (e.type !== 'V') { const b = elA(tab, e.id); Pl += b.P; Ql += b.Q; }
  nearAbs('series ' + name + ' ΣP', Pl, a.P, 5e-3 * a.S); nearAbs('series ' + name + ' ΣQ', Ql, a.Q, 5e-3 * a.S);
}

// 2. parallel R ∥ L ∥ C on a source with a phase of 30°
{
  const Rv = 50, Lv = 0.15, Cv = 40e-6;
  const ckt = { nodeCount: 2, elements: [Vs('V1', 1, 0, 230, 30), R('R1', 1, 0, Rv), Ind('L1', 1, 0, Lv), Cap('C1', 1, 0, Cv)] };
  const tab = solve(ckt);
  const U = pol(230, 30);
  const Zp = par(par(C(Rv), C(0, w * Lv)), C(0, -1 / (w * Cv)));
  const I = div(U, Zp);
  check('parallel source', srcA(tab, 'V1'), refOf(U, I));
  check('parallel R', elA(tab, 'R1'), refOf(U, div(U, C(Rv))));
  check('parallel L', elA(tab, 'L1'), refOf(U, div(U, C(0, w * Lv))));
  check('parallel C', elA(tab, 'C1'), refOf(U, div(U, C(0, -1 / (w * Cv)))));
  const a = srcA(tab, 'V1');
  nearAbs('parallel phase of V', a.phV, 30, 0.05);
  near('parallel Z', a.Z.mag, abs(Zp));
}

// 3. three-phase: source in star 230/400 V (V1 0°, V2 −120°, V3 +120°), load in star or delta
const Vph = 400 / Math.sqrt(3);
const V3 = (n1, n2, n3, nN) => [Vs('V1', n1, nN, Vph, 0), Vs('V2', n2, nN, Vph, -120), Vs('V3', n3, nN, Vph, 120)];
const phasorsY = [pol(Vph, 0), pol(Vph, -120), pol(Vph, 120)];
function zbranch(id, a, b, z, nodes) {
  // R + jX in series; X > 0 an inductor, X < 0 a capacitor
  const out = [R('R' + id, a, z.X ? nodes : b, z.R)];
  if (z.X > 0) out.push(Ind('L' + id, nodes, b, z.X / w));
  else if (z.X < 0) out.push(Cap('C' + id, nodes, b, -1 / (w * z.X)));
  return out;
}
// balanced and unbalanced star loads, with and without neutral
for (const [name, zs, withN] of [
  ['Y balanced with N', [{ R: 30, X: 20 }, { R: 30, X: 20 }, { R: 30, X: 20 }], true],
  ['Y balanced without N', [{ R: 30, X: 20 }, { R: 30, X: 20 }, { R: 30, X: 20 }], false],
  ['Y unbalanced with N', [{ R: 20, X: 0 }, { R: 30, X: 25 }, { R: 15, X: -20 }], true],
  ['Y unbalanced without N', [{ R: 20, X: 0 }, { R: 30, X: 25 }, { R: 15, X: -20 }], false]]) {
  // nodes: 0 neutral of the source, 1 2 3 lines, 4 star point of the load, 5… inside the branches
  let nn = 5;
  const el = V3(1, 2, 3, 0);
  zs.forEach((z, k) => { el.push(...zbranch(k + 1, k + 1, 4, z, nn)); if (z.X) nn++; });
  if (withN) el.push(R('RN', 4, 0, 1e-6));
  const ckt = { nodeCount: nn, elements: el };
  const tab = solve(ckt);
  const Z = zs.map((z) => C(z.R, z.X));
  // the star point of the load: Millman (with a neutral: at 0)
  let VN = C(0);
  if (!withN) {
    let num = C(0), den = C(0);
    for (let k = 0; k < 3; k++) { num = add(num, div(phasorsY[k], Z[k])); den = add(den, div(C(1), Z[k])); }
    VN = div(num, den);
  }
  const Il = Z.map((z, k) => div(sub(phasorsY[k], VN), z));
  // the line currents and the voltage of each branch of the load
  for (let k = 0; k < 3; k++) {
    const vb = nodeV(tab, k + 1, 4), ib = elI(tab, 'R' + (k + 1));
    check(name + ' branch ' + (k + 1), P.analyze(vb, ib), refOf(sub(phasorsY[k], VN), Il[k]));
  }
  // measured as a power analyser does
  const v = [1, 2, 3].map((k) => nodeV(tab, k, 0)), i = [1, 2, 3].map((k) => elI(tab, 'V' + k).map((x) => -x));
  let Sref = C(0);
  for (let k = 0; k < 3; k++) Sref = add(Sref, mul(phasorsY[k], conj(Il[k])));
  if (withN) {
    const m = P.threePhaseN([0, 1, 2].map((k) => ({ v: v[k], i: i[k] })));
    nearAbs(name + ' P total', m.total.P, Sref.re, 2e-3 * abs(Sref)); nearAbs(name + ' Q total', m.total.Q, Sref.im, 2e-3 * abs(Sref));
    for (let k = 0; k < 3; k++) check(name + ' analyser phase ' + (k + 1), m.per[k], refOf(phasorsY[k], Il[k]));
    // (an unbalanced load: S = ΣS is more than |ΣP + jΣQ|, and the difference shows up as D, as on the analyser)
    if (name.includes(' balanced')) truthy(name + ' D total 0', m.total.D === 0);
    else truthy(name + ' D total of the unbalance > 0', m.total.D > 0);
    if (name.includes('unbalanced')) {
      const iN = elI(tab, 'RN');
      near(name + ' neutral current', P.rms(iN), abs(add(add(Il[0], Il[1]), Il[2])));
    }
  }
  // three wires: the two-wattmeter method gives the same totals (with a neutral too, the currents adding up to
  // zero only without one)
  if (!withN) {
    const u12 = nodeV(tab, 1, 2), u23 = nodeV(tab, 2, 3), u31 = nodeV(tab, 3, 1);
    const m = P.threePhase3W(u12, u23, u31, i[0], i[1], i[2]);
    nearAbs(name + ' Aron P', m.total.P, Sref.re, 2e-3 * abs(Sref)); nearAbs(name + ' Aron Q', m.total.Q, Sref.im, 2e-3 * abs(Sref));
    near(name + ' U12', m.U[0], 400, 2e-3);
    if (name.includes(' balanced')) { near(name + ' S = √3·U·I', m.total.S, Math.sqrt(3) * 400 * abs(Il[0])); truthy(name + ' D 0', m.total.D === 0); }
    // P = √3·U·I·cos φ for the balanced load
    if (name.includes(' balanced')) near(name + ' √3 U I cos φ', m.total.P, Math.sqrt(3) * 400 * abs(Il[0]) * 30 / Math.hypot(30, 20));
  }
}
// delta loads, balanced and unbalanced: each branch between two lines
for (const [name, zs] of [['Δ balanced', [{ R: 30, X: 20 }, { R: 30, X: 20 }, { R: 30, X: 20 }]], ['Δ unbalanced', [{ R: 40, X: 10 }, { R: 25, X: -30 }, { R: 60, X: 0 }]]]) {
  let nn = 4;
  const el = V3(1, 2, 3, 0);
  const pairs = [[1, 2], [2, 3], [3, 1]];
  zs.forEach((z, k) => { el.push(...zbranch(k + 1, pairs[k][0], pairs[k][1], z, nn)); if (z.X) nn++; });
  const tab = solve({ nodeCount: nn, elements: el });
  const Z = zs.map((z) => C(z.R, z.X));
  const U = pairs.map(([a, b]) => sub(phasorsY[a - 1], phasorsY[b - 1]));
  const Ib = U.map((u, k) => div(u, Z[k]));
  for (let k = 0; k < 3; k++) check(name + ' branch ' + (k + 1), P.analyze(nodeV(tab, pairs[k][0], pairs[k][1]), elI(tab, 'R' + (k + 1))), refOf(U[k], Ib[k]));
  // line currents: I1 = I12 − I31, …
  const Il = [sub(Ib[0], Ib[2]), sub(Ib[1], Ib[0]), sub(Ib[2], Ib[1])];
  const i = [1, 2, 3].map((k) => elI(tab, 'V' + k).map((x) => -x));
  for (let k = 0; k < 3; k++) near(name + ' line current ' + (k + 1), P.rms(i[k]), abs(Il[k]));
  let Sref = C(0);
  for (let k = 0; k < 3; k++) Sref = add(Sref, mul(U[k], conj(Ib[k])));
  const m = P.threePhase3W(nodeV(tab, 1, 2), nodeV(tab, 2, 3), nodeV(tab, 3, 1), i[0], i[1], i[2]);
  nearAbs(name + ' Aron P', m.total.P, Sref.re, 2e-3 * abs(Sref)); nearAbs(name + ' Aron Q', m.total.Q, Sref.im, 2e-3 * abs(Sref));
  if (name === 'Δ balanced') {
    near('Δ balanced I line = √3 I branch', abs(Il[0]), Math.sqrt(3) * abs(Ib[0]), 1e-9);
    near('Δ balanced P = √3 U I cos φ', m.total.P, Math.sqrt(3) * 400 * P.rms(i[0]) * 30 / Math.hypot(30, 20));
  }
}

// 4. bridge rectifier with a capacitor and a load (a non-linear load): D > 0, PF < cos φ₁, and the power
// balance holds
{
  const ckt = { nodeCount: 5, elements: [Vs('V1', 1, 0, 230, 0), R('Rs', 1, 2, 2),
    D('D1', 2, 3), D('D2', 0, 3), D('D3', 4, 2), D('D4', 4, 0), Cap('C1', 3, 4, 47e-6), R('RL', 3, 4, 2000)] };
  const tab = solve(ckt);
  const a = (() => { const i = elI(tab, 'V1').map((x) => -x); return P.analyze(elV(tab, 'V1'), i, { harm: true }); })();
  truthy('rectifier D > 0: ' + a.D, a.D > 0.3 * a.S);
  truthy('rectifier THD of the current > 100 %: ' + a.thdI, a.thdI > 1);
  truthy('rectifier PF ' + a.PF.toFixed(3) + ' < cos φ₁ ' + a.cosphi.toFixed(3), a.PF < a.cosphi - 0.1);
  truthy('rectifier only odd harmonics', a.harmI[1].X < 1e-3 * a.harmI[0].X && a.harmI[2].X > 0.3 * a.harmI[0].X);
  let Pl = 0;
  for (const e of ckt.elements) if (e.type !== 'V') Pl += elA(tab, e.id).P;
  near('rectifier balance ΣP = P source', Pl, a.P, 5e-3);
  // P is carried by the fundamental of the current only (the voltage is a pure sine)
  near('rectifier P = P₁', a.P, a.P1, 5e-3);
  near('rectifier S² = P² + Q² + D²', a.S * a.S, a.P * a.P + a.Q * a.Q + a.D * a.D, 1e-9);
}

console.log(fails ? fails + ' of ' + count + ' checks FAILED' : count + '/' + count + ' checks passed');
process.exit(fails ? 1 : 0);
