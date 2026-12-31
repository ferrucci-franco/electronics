// The two writings of a state-space block — equations and the four matrices — are one system.
// Run: node tests/ssforms.test.js
'use strict';
require('../js/expr.js'); require('../js/units.js'); require('../js/params.js'); require('../js/blocks.js'); require('../js/eig.js'); require('../js/engine.js');
const BQ = globalThis.BQ, EN = BQ.engine, BL = BQ.blocks;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };
let nid = 0;
const B = (type, p) => { const b = BL.create(type, p); b.id = 'b' + (++nid); return b; };
const PARAMS = 'F = 10\nm = 2\nc = 4\nk = 40\nm1 = 1\nm2 = 3\nc1 = 0.8\nf = 0.4';
/** Runs a state-space block fed by a step and gives each of its outputs at a few instants. */
function outputs(p, nin) {
  const s = B('ss', p), srcs = Array.from({ length: nin }, (_, i) => B('src', { kind: 'echelon', t0: String(0.2 * i), before: '0', after: i ? '3' : 'F' }));
  const model = { blocks: [...srcs, s], wires: srcs.map((u, i) => ({ from: [u.id, 0], to: [s.id, i] })), params: PARAMS, sim: { tEnd: 5 } };
  const r = EN.compile(model);
  if (!r.sys) return { errors: r.errors };
  const res = EN.simulate(r.sys, { tEnd: 5 }), sig = r.sys.signals.filter((q) => q.block === s.id && !q.hidden).sort((a, b2) => a.k - b2.k);
  return { n: sig.length, at: [0.5, 1, 2, 3.5, 5].map((tt) => sig.map((q) => { const T = res.t, Y = res.Y[q.idx]; let i = 0; while (i < T.length - 1 && T[i + 1] < tt) i++; return Y[i] + (Y[i + 1] - Y[i]) * (tt - T[i]) / ((T[i + 1] - T[i]) || 1); })) };
}
const same = (a, b, tol) => !!a.at && !!b.at && a.n === b.n && a.at.every((row, i) => row.every((v, j) => Math.abs(v - b.at[i][j]) <= (tol || 1e-6) * Math.max(1, Math.abs(v))));

// ---- from the equations to the matrices
const MSD = { mode: 'nl', in: 'u', out: 'x', nl: "x' = v\nv' = (u - c*v - k*x)/m\nx(0) = 0\nv(0) = 0" };
let r = BL.ssToLin(MSD);
ok('mass-spring-damper: its four matrices, with the parameters by name', r.ok && r.lin === 'A  = [0, 1; -k/m, -c/m]\nB  = [0; 1/m]\nC  = [1, 0]\nD  = 0\nx0 = [0; 0]', r);
const TWO = { mode: 'nl', in: 'u', out: "x1, v1', F", nl: "F = k*(x2 - x1)\nw = 2*pi*f\nx1' = v1\nv1' = (F - c1*v1 + u)/m1\nx2' = v2\nv2' = -F/m2 - w^2*x2\nx1(0) = 0.1" };
r = BL.ssToLin(TWO);
ok('an intermediate value that depends on the states goes into the matrices; one that does not stays a line', r.ok && r.lin.split('\n')[0] === 'w = 2*pi*f' && /^A  = \[0, 1, 0, 0; -k\/m1, -c1\/m1, k\/m1, 0; 0, 0, 0, 1; k\/m2, 0, \(-k\/m2 - w\^2\), 0\]$/m.test(r.lin), r);
ok('outputs: a state, a derivative and an intermediate value give the rows of C and D', r.ok && /^C  = \[1, 0, 0, 0; -k\/m1, -c1\/m1, k\/m1, 0; -k, 0, k, 0\]$/m.test(r.lin) && /^D  = \[0; 1\/m1; 0\]$/m.test(r.lin) && /^x0 = \[0\.1; 0; 0; 0\]$/m.test(r.lin), r);
r = BL.ssToLin({ in: 'u1, u2', out: 'y', nl: "x' = -(a + b)*x + (u1 - u2)/tau\ny = 2*x - u1" });
ok('two inputs, a direct link to the output: B has two columns, D is not zero', r.ok && r.lin === 'A  = [-(a + b)]\nB  = [1/tau, -1/tau]\nC  = [2]\nD  = [-1, 0]\nx0 = [0]', r);
const why = (nl, i, o) => { const q = BL.ssToLin({ nl, in: i == null ? 'u' : i, out: o || 'x' }); return q.ok ? 'ok' : q.why + '|' + (q.eq || '') + '|' + (q.part || ''); };
ok('a pendulum is not linear: the function is named', why("th' = w\nw' = -g/L*sin(th) + u", 'u', 'th') === "function|w'|sin(th)", why("th' = w\nw' = -g/L*sin(th) + u", 'u', 'th'));
ok('a product of states is not linear', why("x' = -x*x + u") === "product|x'|-x*x", why("x' = -x*x + u"));
ok('state times input is not linear', why("x' = -x + x*u").startsWith('product'));
ok('a division by a state is not linear', why("x' = u/x").startsWith('division'));
ok('a power of a state is not linear, the power 1 is', why("x' = -x^2 + u").startsWith('power') && why("x' = -x^1 + u") === 'ok');
ok('a comparison on a state is not linear', why("x' = -x + u*(x > 1)") !== 'ok' && why("x' = -(x > 1) + u").startsWith('logic'));
ok('a constant term is not linear (affine)', why("x' = -x + u - g") === "affine|x'|-g", why("x' = -x + u - g"));
ok('time in an equation: no constant matrices', why("x' = -x*t + u").startsWith('time'));
ok('no input: B would have no column', why("x' = -x/tau", '') === 'noinput||');
ok('not linear and without input: it is said not linear', why("th' = w\nw' = -g/L*sin(th)", '', 'th') === "function|w'|sin(th)");
ok('equations in error: said as such, not as « not linear »', why("x' = -x +") === 'errors||');
ok('a parameter inside a function or a power stays a coefficient', why("x' = -sin(a)*x + b^2*u + sqrt(k/m)*x") === 'ok');
ok('nothing written: nothing to write the other way either', BL.ssToLin({ nl: '', in: '', out: '' }).ok && BL.ssToLin({ nl: '', in: '', out: '' }).lin === '' && BL.ssFromLin({ lin: '' }).nl === '');

// ---- from the matrices to the equations
r = BL.ssFromLin({ lin: 'A  = [0 1; -20 -2]\nB  = [0; 0.5]\nC  = [1 0]\nD  = 0\nx0 = [0; 0]' });
ok('matrices of numbers: equations with x1, x2, u; the output is a state', r.ok && r.nl === "x1' = x2\nx2' = -20*x1 - 2*x2 + 0.5*u\nx1(0) = 0\nx2(0) = 0" && r.in === 'u' && r.out === 'x1', r);
r = BL.ssFromLin({ lin: 'A = [-1/tau]\nB = [K/tau]\nC = [1]\nD = [0.5]' });
ok('a direct link: the output gets a line of its own', r.ok && r.nl === "x' = -x/tau + K/tau*u\ny = x + 0.5*u\nx(0) = 0" && r.out === 'y', r);
ok('a matrix missing, sizes that do not agree, a line in error: no equations', !BL.ssFromLin({ lin: 'A = [0 1; -1 0]\nB = [0; 1]' }).ok && !BL.ssFromLin({ lin: 'A = [0 1; -1]\nB = [0; 1]\nC = [1 0]' }).ok && !BL.ssFromLin({ lin: 'A = [0 1; -1 0\nB = [0; 1]\nC = [1 0]' }).ok);

// ---- the same system whichever way it is written
const o1 = outputs(MSD, 1), sw = BL.ssSwitch(MSD, 'lin'), P2 = Object.assign({}, MSD, sw.patch), o2 = outputs(P2, 1);
ok('mass-spring-damper: equations and matrices give the same response', sw.ok && P2.mode === 'lin' && same(o1, o2), [o1, o2]);
const exact = (t) => { const F = 10, m = 2, c = 4, k = 40, w0 = Math.sqrt(k / m), xi = c / (2 * Math.sqrt(k * m)), wd = w0 * Math.sqrt(1 - xi * xi); return F / k * (1 - Math.exp(-xi * w0 * t) * (Math.cos(wd * t) + xi * w0 / wd * Math.sin(wd * t))); };
ok('… which is the exact one', o2.at && [0.5, 1, 2, 3.5, 5].every((tt, i) => Math.abs(o2.at[i][0] - exact(tt)) < 1e-4), o2);
const back = BL.ssSwitch(P2, 'nl');
ok('back from matrices that were not touched: the equations exactly as they were typed', back.ok && back.patch.nl === MSD.nl && back.patch.in === 'u' && back.patch.out === 'x');
const P3 = Object.assign({}, P2, { lin: P2.lin.replace('-c/m', '-2*c/m') }), b3 = BL.ssSwitch(P3, 'nl');
ok('back from matrices that were changed: the equations of the new system, with the names it had', b3.ok && b3.patch.nl === "x' = v\nv' = -k/m*x - 2*c/m*v + u/m\nx(0) = 0\nv(0) = 0" && b3.patch.out === 'x', b3);
ok('… and they give the same response as those matrices', same(outputs(P3, 1), outputs(Object.assign({}, P3, b3.patch), 1)));
const again = BL.ssSwitch(Object.assign({}, P3, b3.patch), 'lin');
ok('and forth again, untouched: the matrices as they were typed', again.ok && again.patch.lin === P3.lin);
const t1 = outputs(TWO, 1), s2 = BL.ssSwitch(TWO, 'lin'), T2 = Object.assign({}, TWO, s2.patch), t2 = outputs(T2, 1);
ok('two masses, three outputs (state, derivative, intermediate value): same responses by matrices', s2.ok && t1.n === 3 && same(t1, t2, 1e-5), [t1, t2]);
const T3 = Object.assign({}, T2); delete T3.twin;
const s3 = BL.ssSwitch(T3, 'nl');
ok('… and by the equations written back from those matrices', s3.ok && same(t1, outputs(Object.assign({}, T3, s3.patch), 1), 1e-5), s3);
const MI = { mode: 'nl', in: 'u1, u2', out: 'y, x', nl: "x' = -3*x + u1 - 2*u2\ny = 2*x - u1" }, m1 = outputs(MI, 2), ms = BL.ssSwitch(MI, 'lin');
ok('two inputs and a direct link: same responses by matrices', ms.ok && m1.n === 2 && same(m1, outputs(Object.assign({}, MI, ms.patch), 2)), [m1]);
const NLp = { mode: 'nl', in: 'u', out: 'th', nl: "th' = w\nw' = -9.81*sin(th) + u" }, sn = BL.ssSwitch(NLp, 'lin');
ok('a system that is not linear is not switched: nothing to put in the block', !sn.ok && sn.why === 'function' && !sn.patch);

console.log(fails ? fails + ' FAILED of ' + count : 'state-space forms: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
