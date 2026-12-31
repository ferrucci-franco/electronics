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

// 5. the blocks of the electrotechnics sheets (netlist.js): three-phase source and load, loads given by their
// plate, the capacitor bank, the motor at constant power. Each one drawn alone and wired with straight wires.
{
  globalThis.DCS = globalThis.DCS || {};
  DCS.power = P;
  DCS.comp = DCS.comp || require('../js/components.js');
  const CC = DCS.comp, N = require('../js/netlist.js'), S = require('../js/solver.js');
  let k = 0;
  const comp = (type, x, y, rot, props, name) => ({ id: 'c' + (++k), type, name: name || 'X' + k, x, y, rot: rot || 0, flip: false, props: Object.assign(CC.defaults(type), props || {}) });
  const wire = (x1, y1, x2, y2) => ({ id: 'w' + (++k), x1, y1, x2, y2 });
  // a source at (0, 0) (its terminals at x = 3, y = −3, −1, 1, 3) and a load at (20, 0) (x = 17, same y)
  const lines = (n) => [-3, -1, 1, 3].slice(0, n).map((y) => wire(3, y, 17, y));
  const sheet = (comps, wires, ac) => ({ kind: 'power', ac: ac || { f: 50, V: 230, U: 400 }, comps, wires });
  function run(circuit) {
    const net = N.build(circuit);
    const ss = T.steady(P.damp(net.ckt, f), Tp, { table: true, hmax: Tp / 256 });
    if (!ss.ok) throw new Error('no steady state: ' + ss.reason);
    return { net, tab: ss.table };
  }
  // a block: each branch (v across it, i through it), the totals, and the current at each terminal
  function block(r, c, src) {
    const b = r.net.blocks.get(c.id), sg = src ? -1 : 1;
    const br = b.br.map((x) => P.analyze(nodeV(r.tab, x.n[0], x.n[1]), P.uniform(r.tab, Tp, 0, (s) => s.res.el[x.cur].i * sg)));
    const term = (j) => P.rms(P.uniform(r.tab, Tp, 0, (s) => b.terms[j].reduce((a, [e, q]) => a + s.res.el[e].tc[q], 0)));
    const sum = (q) => br.reduce((a, x) => a + x[q], 0);
    return { br, P: sum('P'), Q: sum('Q'), S: sum('S'), term, b };
  }
  // 5a. Y source 400 V, Y load R = 40 Ω + X = 30 Ω (50 Ω, cos φ = 0.8) with its neutral
  const L30 = 30 / w;
  {
    const s = comp('src3', 0, 0, 0, { U: 400 }), l = comp('load3', 20, 0, 0, { zt: 'RL', R: 40, L: L30 });
    const r = run(sheet([s, l], lines(4)));
    const a = block(r, l), g = block(r, s, true), I = 400 / Math.sqrt(3) / 50;
    near('Y load I line', a.term(0), I);
    near('Y load P = 3 R I²', a.P, 3 * 40 * I * I);
    near('Y load P = √3 U I cos φ', a.P, Math.sqrt(3) * 400 * a.term(1) * 0.8);
    near('Y load Q = 3 X I²', a.Q, 3 * 30 * I * I);
    nearAbs('Y neutral current = 0', a.term(3), 0, 1e-3);
    near('Y source delivers P', g.P, a.P);
    near('Y phase voltage', a.br[0].V, 400 / Math.sqrt(3));
    near('Y line voltage', P.rms(nodeV(r.tab, r.net.compNodes.get(l.id)[0], r.net.compNodes.get(l.id)[1])), 400);
    // (direct sequence: V₂ lags V₁ by 120°)
    nearAbs('Y sequence L1 → L2', P.wrap(g.br[0].phV - g.br[1].phV), 120, 0.3);
  }
  // 5b. the same load in Δ: three times the power
  {
    const s = comp('src3', 0, 0, 0, { U: 400 }), l = comp('load3', 20, 0, 0, { conn: 'D', zt: 'RL', R: 40, L: L30 });
    const r = run(sheet([s, l], lines(3)));
    const a = block(r, l);
    near('Δ load P = 3 × Y', a.P, 3 * 3 * 40 * (400 / Math.sqrt(3) / 50) ** 2);
    near('Δ load I line = √3 I branch', a.term(0), Math.sqrt(3) * a.br[0].I);
    near('Δ load branch voltage = U', a.br[0].V, 400);
  }
  // 5c. a Δ source gives the same line voltages; inverse sequence turns the order over
  {
    const s = comp('src3', 0, 0, 0, { U: 400, conn: 'D', seq: 'inv' }), l = comp('load3', 20, 0, 0, { conn: 'D', zt: 'R', R: 100 });
    const r = run(sheet([s, l], lines(3)));
    const a = block(r, l);
    near('Δ source line voltage', a.br[1].V, 400);
    near('Δ source P', a.P, 3 * 400 * 400 / 100);
    nearAbs('inverse sequence: U₁₂ leads U₂₃ by −120°', P.wrap(a.br[0].phV - a.br[1].phV), -120, 0.3);
  }
  // 5d. loads given by their plate: at the rated voltage they draw the plate; elsewhere P goes as U²
  {
    const s = comp('src3', 0, 0, 0, { U: 400 }), l = comp('load3', 20, 0, 0, { def: 'plate', Un: 400, Pn: 3000, cos: 0.8 });
    const a = block(run(sheet([s, l], lines(4))), l);
    near('plate Y P', a.P, 3000); near('plate Y Q', a.Q, 2250);
    const l2 = comp('load3', 20, 0, 0, { conn: 'D', def: 'plate', Un: 400, Pn: 3000, cos: 0.9, qk: 'cap' });
    const a2 = block(run(sheet([s, l2], lines(3))), l2);
    near('plate Δ P', a2.P, 3000); near('plate Δ Q (capacitive)', a2.Q, -3000 / 0.9 * Math.sqrt(1 - 0.81));
    // a single-phase plate of 230 V across 230 V, then across 400 V: three times the power
    const v = comp('acv', 0, 0, 1, { Vrms: 230 }), z = comp('plate1', 4, -4, 0, { Un: 230, Pn: 1000, cos: 0.8 });
    const w1 = [wire(0, -2, 0, -4), wire(0, -4, 2, -4), wire(6, -4, 8, -4), wire(8, -4, 8, 4), wire(8, 4, 0, 4), wire(0, 4, 0, 2)];
    const r1 = run(sheet([v, z], w1));
    const a3 = block(r1, z);
    near('plate 1φ P', a3.P, 1000); near('plate 1φ Q', a3.Q, 750);
    v.props.Vrms = 400;
    near('plate 1φ at 400 V: P × (400/230)²', block(run(sheet([v, z], w1)), z).P, 1000 * (400 / 230) ** 2);
  }
  // 5e. the capacitor bank worked out by hand brings cos φ to the value asked: 10 kW at cos φ 0.7 → 0.95
  {
    const Qc = 10000 * (Math.tan(Math.acos(0.7)) - Math.tan(Math.acos(0.95)));
    const s = comp('src3', 0, 0, 0, { U: 400 }), l = comp('load3', 20, 0, 0, { def: 'plate', Un: 400, Pn: 10000, cos: 0.7 });
    const bk = comp('bank3', 20, 10, 0, { conn: 'D', Qc, Un: 400 });
    // (the bank at (20, 10): its terminals at x = 17, y = 8, 10, 12, joined to L1, L2, L3)
    const ws = lines(3).concat([wire(15, -3, 15, 8), wire(15, 8, 17, 8), wire(14, -1, 14, 10), wire(14, 10, 17, 10), wire(13, 1, 13, 12), wire(13, 12, 17, 12)]);
    const r = run(sheet([s, l, bk], ws));
    const g = block(r, s, true), b = block(r, bk);
    near('bank Q', b.Q, -Qc); nearAbs('bank P = 0', b.P, 0, 1e-3 * Qc);
    near('compensated cos φ', g.P / Math.hypot(g.P, g.Q), 0.95, 1e-3);
  }
  // 5f. the motor: the plate at full load, a low cos φ at no load, and behind a line R–L the same power with
  // more current (outer iteration on the voltage it has, as the app does)
  {
    const Pn = 4000, eta = 0.85, cosn = 0.82;
    const s = comp('src3', 0, 0, 0, { U: 400 }), m = comp('motor', 20, 0, 0, { Pn, eta: 85, cosn, Un: 400, load: 100 });
    const mw = [wire(3, -3, 15, -3), wire(15, -3, 15, -2), wire(15, -2, 17, -2), wire(3, -1, 14, -1), wire(14, -1, 14, 0), wire(14, 0, 17, 0), wire(3, 1, 13, 1), wire(13, 1, 13, 2), wire(13, 2, 17, 2)];
    N.motorU.clear();
    let a = block(run(sheet([s, m], mw)), m);
    near('motor x = 1: P = Pn/η', a.P, Pn / eta, 3e-3);
    near('motor x = 1: cos φ = cos φn', a.P / Math.hypot(a.P, a.Q), cosn, 3e-3);
    m.props.load = 0;
    a = block(run(sheet([s, m], mw)), m);
    truthy('motor x = 0: cos φ < 0.25 (' + (a.P / Math.hypot(a.P, a.Q)).toFixed(3) + ')', a.P / Math.hypot(a.P, a.Q) < 0.25);
    // behind a line of R = 2 Ω + X = 1 Ω per phase
    m.props.load = 100;
    const ln = [0, 1, 2].map((q) => comp('resistor', 7, [-3, -1, 1][q], 0, { R: 2 }));
    const lx = [0, 1, 2].map((q) => comp('inductor', 11, [-3, -1, 1][q], 0, { L: 1 / w }));
    // (each phase on its row: source (3) → R (5…9) → L (9…13) → down to the motor terminal)
    const lw = [];
    [-3, -1, 1].forEach((y, q) => { const x = 16 - q, ym = [-2, 0, 2][q]; lw.push(wire(3, y, 5, y), wire(13, y, x, y), wire(x, y, x, ym), wire(x, ym, 17, ym)); });
    const circ = sheet([s, m].concat(ln, lx), lw);
    N.motorU.clear();
    let r = run(circ), it = 0;
    const Um = (rr) => { const cn = rr.net.compNodes.get(m.id); return P.rms(nodeV(rr.tab, cn[0], cn[1])); };
    const I0 = block(r, m).term(0);
    for (; it < 15; it++) {
      const u = Um(r), used = r.net.blocks.get(m.id) && N.motorU.get(m.id);
      if (used && Math.abs(u - used) < 2e-4 * used) break;
      N.motorU.set(m.id, u);
      r = run(circ);
    }
    a = block(r, m);
    truthy('motor iteration converges (' + it + ' passes)', it < 15);
    truthy('motor behind a line: U < 400 (' + Um(r).toFixed(1) + ')', Um(r) < 395);
    near('motor behind a line keeps P', a.P, Pn / eta, 3e-3);
    truthy('motor behind a line draws more current (' + a.term(0).toFixed(3) + ' > ' + I0.toFixed(3) + ')', a.term(0) > I0 * 1.005);
    N.motorU.clear();
  }
  // 5g. the loads that deform the current: at 230 V each preset draws its rated power, with the PF and the THD of
  // the cahier (§6); the incandescent lamp has PF 1 and D = 0
  const dress = (r) => { for (const s of r.tab) for (const [id, b] of r.net.blocks) s.res.el[id] = { tc: b.terms.map(l => l.reduce((a, [e, q]) => a + s.res.el[e].tc[q], 0)) }; };
  const one = (props) => {
    const v = comp('acv', 0, 0, 1, { Vrms: 230 }), z = comp('nlload', 4, -4, 0, props);
    const ws = [wire(0, -2, 0, -4), wire(0, -4, 2, -4), wire(6, -4, 8, -4), wire(8, -4, 8, 4), wire(8, 4, 0, 4), wire(0, 4, 0, 2)];
    const r = run(sheet([v, z], ws));
    const b = r.net.blocks.get(z.id), cn = r.net.compNodes.get(z.id);
    const a = P.analyze(nodeV(r.tab, cn[0], cn[1]), P.uniform(r.tab, Tp, 0, (s) => b.terms[0].reduce((x, [e, q]) => x + s.res.el[e].tc[q], 0)), { harm: true });
    return a;
  };
  for (const [pre, Pn, pf, thd] of [['led', 10, [0.5, 0.6], [1, 9]], ['cfl', 15, [0.55, 0.68], [0.85, 1.2]], ['psu', 200, [0.6, 0.7], [0.5, 9]]]) {
    const a = one({ preset: pre, Pn });
    near(pre + ' draws its rated power', a.P, Pn, 0.02);
    truthy(pre + ' PF ' + a.PF.toFixed(3) + ' in ' + pf, a.PF >= pf[0] && a.PF <= pf[1]);
    truthy(pre + ' THD I ' + a.thdI.toFixed(3) + ' in ' + thd, a.thdI >= thd[0] && a.thdI <= thd[1]);
    truthy(pre + ' D > 0', a.D > 0.3 * a.S);
  }
  {
    const a = one({ preset: 'inc', Pn: 60 });
    near('incandescent P', a.P, 60, 1e-3); near('incandescent PF', a.PF, 1, 1e-4); truthy('incandescent D = 0', a.D === 0);
  }
  // 5h. three groups of LED lamps in star with the neutral: the harmonics 3, 9… add up in the neutral, whose
  // current is larger than that of a line. The analyser, wired with its clamps, reads what the balance gives;
  // a clamp turned over gives a negative P on its phase.
  {
    const s = comp('src3', 0, 0, 0, { U: 400 });
    // three lamps from the lines (x = 17) to a neutral bar at x = 25: lamp k at (21, y)
    const lamps = [-3, -1, 1].map((y) => comp('nlload', 21, y, 0, { preset: 'led', Pn: 100 }));
    const an = comp('analyzer', 8, 12, 0);
    const cl = [-3, -1, 1].map((y, k) => comp('clamp', 6, y, 0, { n: String(k + 1) }));
    const ws = [wire(3, -3, 19, -3), wire(3, -1, 19, -1), wire(3, 1, 19, 1), wire(23, -3, 25, -3), wire(23, -1, 25, -1), wire(23, 1, 25, 1),
      wire(25, -3, 25, 6), wire(25, 6, 3, 6), wire(3, 6, 3, 3),
      // the analyser: L1 L2 L3 N at (5, 15), (7, 15), (9, 15), (11, 15)
      wire(5, 15, 5, 17), wire(5, 17, 12, 17), wire(12, 17, 12, -3),
      wire(7, 15, 7, 16), wire(7, 16, 13, 16), wire(13, 16, 13, -1),
      wire(9, 15, 9, 18), wire(9, 18, 14, 18), wire(14, 18, 14, 1),
      wire(11, 15, 11, 14), wire(11, 14, 15, 14), wire(15, 14, 15, 6)];
    const circ = sheet([s, an].concat(lamps, cl), ws);
    let r = run(circ);
    dress(r);
    const a = (z) => { const b = r.net.blocks.get(z.id), cn = r.net.compNodes.get(z.id); return P.analyze(nodeV(r.tab, cn[0], cn[1]), P.uniform(r.tab, Tp, 0, (q) => q.res.el[z.id].tc[0]), { harm: true }); };
    const la = lamps.map(a);
    // the currents of the wires at each instant, the clamps on them
    const wcs = r.tab.map((q) => N.wireCurrents(r.net, q.res, S));
    const iOf = (c) => { const pc = N.clampPiece(wcs[0], c); return pc ? P.uniform(r.tab.map((q, k) => ({ t: q.t, x: wcs[k].get(pc.id)[pc.j].i * pc.s })), Tp) : null; };
    const IN = P.rms(P.uniform(r.tab, Tp, 0, (q) => q.res.el[s.id].tc[3]));
    const IL = la[0].I;
    truthy('LEDs in Y: I_N ' + IN.toFixed(3) + ' > I line ' + IL.toFixed(3), IN > IL);
    const cn = r.net.compNodes.get(an.id), vOf = (k) => P.uniform(r.tab, Tp, 0, (q) => q.res.v[cn[k]] || 0);
    let m = P.meter([vOf(0), vOf(1), vOf(2)], vOf(3), cl.map(iOf));
    truthy('analyser with N: mode 3N', m.mode === '3N');
    const Pl = la.reduce((x, q) => x + q.P, 0);
    near('analyser P = balance', m.total.P, Pl, 2e-3);
    for (let k = 0; k < 3; k++) near('analyser P' + (k + 1) + ' = lamp ' + (k + 1), m.ph[k].P, la[k].P, 2e-3);
    near('analyser S = ΣS', m.total.S, la.reduce((x, q) => x + q.S, 0), 2e-3);
    truthy('analyser THD I1 > 100 %', m.ph[0].thdI > 1);
    // clamp 2 turned over
    cl[1].rot = 2;
    m = P.meter([vOf(0), vOf(1), vOf(2)], vOf(3), cl.map(iOf));
    truthy('clamp 2 turned over: P2 < 0 (' + m.ph[1].P.toFixed(2) + ')', m.ph[1].P < 0);
    near('clamp 2 turned over: P2 = −P lamp 2', m.ph[1].P, -la[1].P, 2e-3);
    cl[1].rot = 0;
    // without N wired: three wires, the totals only
    m = P.meter([vOf(0), vOf(1), vOf(2)], null, cl.map(iOf));
    truthy('analyser without N: mode 3', m.mode === '3');
  }
  // 5i. the analyser on a balanced three-wire load (no neutral): P total = balance
  {
    const s = comp('src3', 0, 0, 0, { U: 400, conn: 'D' }), l = comp('load3', 20, 0, 0, { conn: 'D', zt: 'RL', R: 40, L: L30 });
    const an = comp('analyzer', 8, 12, 0);
    const cl = [-3, -1, 1].map((y, k) => comp('clamp', 6, y, 0, { n: String(k + 1) }));
    const ws = lines(3).concat([wire(5, 15, 5, 17), wire(5, 17, 12, 17), wire(12, 17, 12, -3), wire(7, 15, 7, 16), wire(7, 16, 13, 16), wire(13, 16, 13, -1), wire(9, 15, 9, 18), wire(9, 18, 14, 18), wire(14, 18, 14, 1)]);
    const r = run(sheet([s, l, an].concat(cl), ws));
    dress(r);
    const wcs = r.tab.map((q) => N.wireCurrents(r.net, q.res, S));
    const iOf = (c) => { const pc = N.clampPiece(wcs[0], c); return pc ? P.uniform(r.tab.map((q, k) => ({ t: q.t, x: wcs[k].get(pc.id)[pc.j].i * pc.s })), Tp) : null; };
    const cn = r.net.compNodes.get(an.id), vOf = (k) => P.uniform(r.tab, Tp, 0, (q) => q.res.v[cn[k]] || 0);
    const m = P.meter([vOf(0), vOf(1), vOf(2)], null, cl.map(iOf));
    near('analyser 3 wires P', m.total.P, 3 * 400 * 400 / (40 * 40 + 30 * 30) * 40, 3e-3);
    near('analyser 3 wires Q', m.total.Q, 3 * 400 * 400 / (40 * 40 + 30 * 30) * 30, 3e-3);
    near('analyser 3 wires U12', m.U[0], 400, 1e-3);
  }
  // 5j. the same LED lamps in star without a neutral, from a source in delta: their star point floats on the
  // leakages while no bridge conducts (the engine must not go back and forth there). Three wires: the analyser
  // reads the balance by the two-wattmeter method, and no harmonic of rank 3 flows in a line.
  {
    const s = comp('src3', 0, 0, 0, { U: 400, conn: 'D' });
    const lamps = [-3, -1, 1].map((y) => comp('nlload', 21, y, 0, { preset: 'led', Pn: 100 }));
    const an = comp('analyzer', 8, 12, 0);
    const cl = [-3, -1, 1].map((y, k) => comp('clamp', 6, y, 0, { n: String(k + 1) }));
    const ws = [wire(3, -3, 19, -3), wire(3, -1, 19, -1), wire(3, 1, 19, 1), wire(23, -3, 25, -3), wire(23, -1, 25, -1), wire(23, 1, 25, 1),
      wire(25, -3, 25, 1),
      wire(5, 15, 5, 17), wire(5, 17, 12, 17), wire(12, 17, 12, -3),
      wire(7, 15, 7, 16), wire(7, 16, 13, 16), wire(13, 16, 13, -1),
      wire(9, 15, 9, 18), wire(9, 18, 14, 18), wire(14, 18, 14, 1)];
    const t0 = Date.now();
    const r = run(sheet([s, an].concat(lamps, cl), ws));
    truthy('LEDs in Y without N, delta source: steady state in ' + (Date.now() - t0) + ' ms (< 8 s)', Date.now() - t0 < 8000);
    dress(r);
    const la = lamps.map((z) => { const cn = r.net.compNodes.get(z.id); return P.analyze(nodeV(r.tab, cn[0], cn[1]), P.uniform(r.tab, Tp, 0, (q) => q.res.el[z.id].tc[0]), { harm: true }); });
    const wcs = r.tab.map((q) => N.wireCurrents(r.net, q.res, S));
    const iOf = (c) => { const pc = N.clampPiece(wcs[0], c); return pc ? P.uniform(r.tab.map((q, k) => ({ t: q.t, x: wcs[k].get(pc.id)[pc.j].i * pc.s })), Tp) : null; };
    const cn = r.net.compNodes.get(an.id), vOf = (k) => P.uniform(r.tab, Tp, 0, (q) => q.res.v[cn[k]] || 0);
    const m = P.meter([vOf(0), vOf(1), vOf(2)], null, cl.map(iOf));
    truthy('LEDs without N: mode 3', m.mode === '3');
    const Pl = la.reduce((x, q) => x + q.P, 0);
    near('LEDs without N: analyser P = balance', m.total.P, Pl, 3e-3);
    truthy('LEDs without N: a lamp still takes power (' + la[0].P.toFixed(1) + ' W)', la[0].P > 30);
    const h3 = m.ph[0].harmI[2].X / m.ph[0].harmI[0].X;
    truthy('LEDs without N: no 3rd harmonic in a line (' + (100 * h3).toFixed(2) + ' %)', h3 < 0.01);
  }
}

// ---- the convention of the phasors: counted from a sine, or from a cosine on a sheet whose sources are cosines
// (Franco, 30/12/2026: « en mi curso, los fasores son la parte real … comenzamos con cosenos »)
{
  const N = 256, wave = (fn, deg) => Array.from({ length: N }, (_, k) => Math.SQRT2 * 230 * fn(2 * Math.PI * k / N + deg * Math.PI / 180));
  nearAbs('sine convention: a sine is at 0°', P.harmonic(wave(Math.sin, 0), 1).ph, 0, 1e-6);
  nearAbs('sine convention: a cosine is at 90°', P.harmonic(wave(Math.cos, 0), 1).ph, 90, 1e-6);
  globalThis.DCS = { comp: { wave: { cos: true } } };
  const h = P.harmonic(wave(Math.cos, 0), 1);
  nearAbs('cosine convention: a cosine is at 0°', h.ph, 0, 1e-6);
  near('cosine convention: its RMS value', h.X, 230, 1e-9);
  nearAbs('cosine convention: the phasor is real', h.im, 0, 1e-6);
  nearAbs('cosine convention: a sine is at −90°', P.harmonic(wave(Math.sin, 0), 1).ph, -90, 1e-6);
  nearAbs('cosine convention: a cosine ahead by 30° is at 30°', P.harmonic(wave(Math.cos, 30), 1).ph, 30, 1e-6);
  // (the angle between a voltage and a current, and so P and Q, do not depend on the convention)
  const v = wave(Math.cos, 0), i = wave(Math.cos, -40).map((x) => x / 23), a = P.analyze(v, i);
  delete globalThis.DCS;
  const b = P.analyze(v, i);
  near('either convention: the same P', a.P, b.P, 1e-9); near('either convention: the same Q', a.Q, b.Q, 1e-9);
  nearAbs('either convention: the same φ', a.phi, b.phi, 1e-6); nearAbs('φ of a current 40° behind', b.phi, 40, 1e-6);
}

console.log(fails ? fails + ' of ' + count + ' checks FAILED' : count + '/' + count + ' checks passed');
process.exit(fails ? 1 : 0);
