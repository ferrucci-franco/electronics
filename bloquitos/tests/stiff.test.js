/* Stiff systems: the implicit method (Radau IIA, order 5) and the way « Automatique » goes over to it, against
 * exact solutions and published reference values. node tests/stiff.test.js */
'use strict';
for (const f of ['expr', 'units', 'params', 'blocks', 'eig', 'engine']) require('../js/' + f + '.js');
const BL = BQ.blocks, EN = BQ.engine;
let count = 0, fails = 0, n = 0;
const ok = (name, c, info) => { count++; if (!c) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const B = (t, p) => { const b = BL.create(t, p); b.id = 'b' + (++n); return b; }, W = (a, b, i) => ({ from: [a.id, 0], to: [b.id, i || 0] });
const run = (blocks, wires, sim, o, params) => { const m = { blocks, wires, params: params || '', sim }, c = EN.compile(m, { tEnd: sim.tEnd }); if (!c.sys) throw new Error(JSON.stringify(c.errors)); const t0 = process.hrtime.bigint(), r = EN.simulate(c.sys, Object.assign({ tEnd: sim.tEnd }, o)); r.ms = Number(process.hrtime.bigint() - t0) / 1e6; r.sys = c.sys; r.y = (b, k) => r.Y[c.sys.signals.find((q) => q.block === b.id && q.k === (k || 0)).idx]; return r; };
const worst = (r, y, f) => { let e = 0; for (let i = 0; i < r.t.length; i++) { const d = Math.abs(y[i] - f(r.t[i])); if (!(d <= e)) e = d; } return e; };
const step = (t0, a) => B('src', { kind: 'echelon', t0: String(t0), before: '0', after: String(a) });
const M = ['radau', 'auto'];

// 1. two time constants, 1 µs and 1 s, in cascade: an explicit method needs millions of steps
for (const method of M) {
  const u = step(1, 1), h = B('tf', { num: '1', den: '1e-6 1' }), g = B('tf', { num: '1', den: '1 1' }), r = run([u, h, g], [W(u, h), W(h, g)], { tEnd: 10 }, { method });
  const ex = (t) => { const a = t - 1; return a <= 0 ? 0 : 1 - (Math.exp(-a) - 1e-6 * Math.exp(-a / 1e-6)) / (1 - 1e-6); };
  ok('1 µs and 1 s in cascade (' + method + '): the exact response within 10⁻⁵ at every sample', !r.error && worst(r, r.y(g), ex) < 1e-5, [r.error, worst(r, r.y(g), ex)]);
  ok('… in fewer than 400 steps', r.stats.steps < 400, r.stats);
  ok('… and the stats say that the implicit method was used', r.stats.implicit > 50, r.stats);
}
// 2. x' = −λ(x − sin t) + cos t: the solution is sin t whatever λ
for (const lam of ['1e3', '1e6', '1e9']) for (const method of M) {
  const s = B('ss', { mode: 'nl', in: '', out: 'x', nl: "x' = -" + lam + '*(x - sin(t)) + cos(t)' }), r = run([s], [], { tEnd: 10 }, { method });
  ok("x' = −λ(x − sin t) + cos t, λ = " + lam + ' (' + method + '): sin t within 10⁻⁵, fewer than 2000 steps', !r.error && worst(r, r.y(s), Math.sin) < 1e-5 && r.stats.steps < 2000, [r.error, worst(r, r.y(s), Math.sin), r.stats]);
}
// 3. Robertson's reaction, a classic of the kind (rates from 0.04 to 3·10⁷)
for (const method of M) {
  const s = B('ss', { mode: 'nl', in: '', out: 'a, b, c', nl: "a' = -0.04*a + 1e4*b*c\nb' = 0.04*a - 1e4*b*c - 3e7*b^2\nc' = 3e7*b^2\na(0) = 1\nb(0) = 0\nc(0) = 0" }), r = run([s], [], { tEnd: 40 }, { method, rtol: 1e-7, atol: 1e-12 }), end = [0, 1, 2].map((k) => r.y(s, k)[r.t.length - 1]);
  ok('Robertson (' + method + '): 0.7158, 9.185·10⁻⁶, 0.2842 at t = 40, sum 1', !r.error && Math.abs(end[0] - 0.71583) < 1e-5 && Math.abs(end[1] - 9.1855e-6) < 2e-9 && Math.abs(end[2] - 0.28416) < 1e-5 && Math.abs(end[0] + end[1] + end[2] - 1) < 1e-9, [r.error, end, r.stats]);
}
// 4. Van der Pol with ε = 10⁻⁶ (test set for initial value problems, Hairer & Wanner: y₁(2) = 1.706167732)
for (const method of M) {
  const s = B('ss', { mode: 'nl', in: '', out: 'y, z', nl: "y' = z\nz' = ((1 - y^2)*z - y)/1e-6\ny(0) = 2\nz(0) = 0" }), r = run([s], [], { tEnd: 2 }, { method }), e = r.y(s)[r.t.length - 1];
  ok('Van der Pol, ε = 10⁻⁶ (' + method + '): y(2) = 1.70617 after two sudden changes', !r.error && Math.abs(e - 1.706167732) < 1e-3 && r.stats.steps < 5000, [r.error, e, r.stats]);
}
// 5. not stiff: the implicit method gives the right curve too, and « Automatique » does not use it
{
  const s = B('ss', { mode: 'nl', in: '', out: 'x', nl: "x' = v\nv' = -4*x - 0.4*v\nx(0) = 1\nv(0) = 0" }), wd = Math.sqrt(4 - 0.04), ex = (t) => Math.exp(-0.2 * t) * (Math.cos(wd * t) + 0.2 / wd * Math.sin(wd * t));
  const r = run([s], [], { tEnd: 10 }, { method: 'radau' }), a = run([s], [], { tEnd: 10 }, { method: 'auto' });
  ok('a damped oscillator with the implicit method: within 2·10⁻⁵', worst(r, r.y(s), ex) < 2e-5, worst(r, r.y(s), ex));
  ok('… with « Automatique »: the explicit method all along', !a.stats.implicit && worst(a, a.y(s), ex) < 1e-5, [a.stats, worst(a, a.y(s), ex)]);
}
// 6. stiff at first, then not: back to the explicit method
{
  const s = B('ss', { mode: 'nl', in: '', out: 'x', nl: "k = 0.5 + 1e5*exp(-t^2/4)\nx' = -k*(x - cos(t))\nx(0) = 1" });
  const r = run([s], [], { tEnd: 60 }, { method: 'auto' });
  ok('stiff for 5 s, then no longer: both methods are used', !r.error && r.stats.implicit > 0 && r.stats.implicit < r.stats.steps - 20, [r.error, r.stats]);
}
// 7. events: a bouncing ball, a relay, with the implicit method
{
  const g = B('src', { kind: 'constante', C: '-9.81' }), v = B('integ', { x0: '0' }), x = B('integ', { x0: '1' });
  const r = run([g, v, x], [W(g, v), W(v, x)], { tEnd: 0.4 }, { method: 'radau' });
  ok('free fall with the implicit method: 1 − 4.905·t²', worst(r, r.y(x), (t) => 1 - 4.905 * t * t) < 1e-10, worst(r, r.y(x), (t) => 1 - 4.905 * t * t));
  for (const method of ['auto', 'radau']) {
    // thermostat: x' = −x + 2·relay(1 − x) between 0.9 and 1.1: the period is known
    const c = B('src', { kind: 'constante', C: '1' }), e = B('sum', { signs: '+-' }), rl = B('relay', {}), h = B('tf', { num: '2', den: '1 1' });
    Object.assign(rl.p, { ul: '-0.1', uh: '0.1', yl: '0', yh: '1' });
    const q = run([c, e, rl, h], [W(c, e, 0), W(h, e, 1), W(e, rl), W(rl, h)], { tEnd: 10 }, { method });
    run[method] = [q.y(h)[q.t.length - 1], q.res, q.res && q.events.length, q.events.length, q.error];
  }
  ok('a relay in a loop: the implicit method finds the same switchings as the explicit one', !run.radau[4] && run.radau[3] > 2 && run.radau[3] === run.auto[3] && Math.abs(run.radau[0] - run.auto[0]) < 1e-5, [run.auto, run.radau]);
}
// 8. a square wave into a stiff cascade: every edge restarts the method
for (const method of M) {
  const u = B('src', { kind: 'creneau', low: '0', high: '1', t0: '0', T: '2', r: '50' }), h = B('tf', { num: '1', den: '1e-5 1' }), r = run([u, h], [W(u, h)], { tEnd: 10 }, { method });
  const e = worst(r, r.y(h), (t) => { const p = t % 2; const q = Math.min(p, 2 - p); return Math.abs(q) < 2e-3 || Math.abs(p - 1) < 2e-3 ? r.y(h)[Math.round(t / r.dt)] : p < 1 ? 1 : 0; });
  ok('a square wave through 10 µs (' + method + '): flat between the edges', !r.error && e < 1e-5 && r.stats.steps < 3000, [r.error, e, r.stats]);
}
// 9. with an algebraic loop, a delay and sampled blocks
{
  // rectifier: a diode (exponential) charges a capacitor, 1 ms load: stiff when the diode conducts
  const P = 'Is = 1e-12\nVt = 0.02585\nRs = 1\nC = 1e-5\nRl = 1e4';
  const u = B('src', { kind: 'sinus', A: '5', f: '50', mode: 'f', phi: '0', off: '0', t0: '0' }), s = B('sum', { signs: '+--' }), d = B('fn', { f: 'Is*(exp(u/Vt) - 1)', n: '1' }), r1 = B('gain', { k: 'Rs' }), i2 = B('sum', { signs: '+-' }), il = B('gain', { k: '1/Rl' }), g = B('gain', { k: '1/C' }), vc = B('integ', { x0: '0' });
  const w = [W(u, s, 0), W(r1, s, 1), W(vc, s, 2), W(s, d), W(d, r1), W(d, i2, 0), W(vc, il), W(il, i2, 1), W(i2, g), W(g, vc)], bl = [u, s, d, r1, i2, il, g, vc];
  const a = run(bl, w, { tEnd: 0.1 }, { method: 'auto' }, P), b = run(bl, w, { tEnd: 0.1 }, { method: 'radau' }, P);
  let e = 0; for (let k = 0; k < a.t.length; k++) e = Math.max(e, Math.abs(a.y(vc)[k] - b.y(vc)[k]));
  ok('a rectifier with its capacitor (loop solved inside the implicit step): both methods give the same voltage', !a.error && !b.error && e < 1e-4 && Math.max(...a.y(vc)) > 4.1, [a.error, b.error, e, a.stats, b.stats]);
  // x' = −x(t − 1) by the method of steps, with a fast block beside it
  const x = B('integ', { x0: '1' }), td = B('tdelay', { tau: '1', y0: '1' }), k = B('gain', { k: '-1' }), f = B('tf', { num: '1', den: '1e-6 1' });
  const q = run([x, td, k, f], [W(x, td), W(td, k), W(k, x), W(x, f)], { tEnd: 3 }, { method: 'auto' });
  const ex = (t) => (t <= 1 ? 1 - t : t <= 2 ? 1 - t + (t - 1) * (t - 1) / 2 : 1 - t + (t - 1) * (t - 1) / 2 - Math.pow(t - 2, 3) / 6);
  ok('a pure delay and a 1 µs block in the same diagram', !q.error && q.stats.implicit > 0 && worst(q, q.y(x), ex) < 1e-5, [q.error, q.stats, worst(q, q.y(x), ex)]);
  const s2 = B('src', { kind: 'sinus', A: '1', f: '0.2', mode: 'f', phi: '0', off: '0', t0: '0' }), z = B('zoh', {}), f2 = B('tf', { num: '1', den: '1e-6 1' }), zz = run([s2, z, f2], [W(s2, z), W(z, f2)], { tEnd: 5, Ts: '0.5' }, { method: 'auto' });
  ok('a hold followed by a 1 µs block: the staircase', !zz.error && (run.e = worst(zz, zz.y(f2), (t) => { const p = t / 0.5 - Math.floor(t / 0.5 + 1e-9); return p * 0.5 < 3e-3 ? zz.y(f2)[Math.round(t / zz.dt)] : Math.sin(0.4 * Math.PI * 0.5 * Math.floor(t / 0.5 + 1e-9)); })) < 1e-5, [zz.error, run.e, zz.stats]);
}
// 10. a system that blows up is still said to
{ const s = B('ss', { mode: 'nl', in: '', out: 'x', nl: "x' = x^2\nx(0) = 1" }), r = run([s], [], { tEnd: 3 }, { method: 'radau' }); ok('x′ = x²: the end of the solution at t = 1 is reported, not hidden', !!r.error && Math.abs(r.error.t - 1) < 1e-2, r.error); }
// 11. no state at all, and no dynamics
{ const u = step(1, 2), k = B('gain', { k: '3' }), r = run([u, k], [W(u, k)], { tEnd: 2 }, { method: 'radau' }); ok('a diagram without states runs with the implicit method too', !r.error && r.y(k)[r.t.length - 1] === 6, r.error); }
console.log(fails ? fails + ' FAILED of ' + count : 'stiff systems: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
