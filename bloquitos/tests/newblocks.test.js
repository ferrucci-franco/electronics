// Transfer function, sampled blocks (delays, hold), noise source, derivative — against exact results.
// Run: node tests/newblocks.test.js
'use strict';
require('../js/expr.js'); require('../js/units.js'); require('../js/params.js'); require('../js/blocks.js'); require('../js/eig.js'); require('../js/engine.js');
const BQ = globalThis.BQ, EN = BQ.engine, BL = BQ.blocks;
let fails = 0, count = 0;
function near(name, got, want, tol) { count++; tol = tol == null ? 1e-6 : tol; const ok = got === want || Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)); if (!ok) { fails++; console.log('FAIL', name, 'got', got, 'want', want); } }
function truthy(name, v, info) { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? v : JSON.stringify(info)); } }
let nid = 0;
const B = (type, p, extra) => { const b = BL.create(type, p); b.id = 'b' + (++nid); return Object.assign(b, extra || {}); };
const W = (a, b, bi, ao) => ({ from: [a.id, ao || 0], to: [b.id, bi || 0] });
const PARAMS = 'F = 10\nm = 2\nc = 4\nk = 40\nTs = 0.5\nK = 0.8';
const run = (blocks, wires, sim, o) => {
  const model = { blocks, wires, params: PARAMS, sim: Object.assign({ tEnd: 6 }, sim || {}) };
  const r = EN.compile(model, o);
  if (!r.sys) return { errors: r.errors, code: r.errors[0] && r.errors[0].code };
  const res = EN.simulate(r.sys, Object.assign({ tEnd: model.sim.tEnd }, o || {}));
  const sig = (b, k) => r.sys.signals.find((s) => s.block === b.id && s.k === (k || 0));
  // the value at an instant of the result: the sample at or just before it (the result is sampled at constant Δt)
  const at = (b, t) => { const Y = res.Y[sig(b).idx], T = res.t; let i = Math.round(t / res.dt); if (Math.abs(T[i] - t) > 1e-9) { i = 0; while (i < T.length - 1 && T[i + 1] <= t + 1e-12) i++; return Y[i] + (Y[i + 1] - Y[i]) * (t - T[i]) / (T[i + 1] - T[i]); } return Y[i]; };
  return { sys: r.sys, res, sig, at, Y: (b) => res.Y[sig(b).idx] };
};
/** Every sample of a signal against a function of t (from index i0), with the worst error. */
const every = (name, r, b, f, tol, i0) => { const Y = r.Y(b), T = r.res.t; let worst = 0, wt = 0; for (let i = i0 || 0; i < T.length; i++) { const e = Math.abs(Y[i] - f(T[i])) / Math.max(1, Math.abs(f(T[i]))); if (!(e <= worst)) { worst = e; wt = T[i]; } } truthy(name, worst <= tol, { worst, at: wt }); };
const step = (after, t0) => B('src', { kind: 'echelon', t0: String(t0 || 0), before: '0', after: String(after) });
const exact2 = (t, F, m, c, k) => { const w0 = Math.sqrt(k / m), xi = c / (2 * Math.sqrt(k * m)), wd = w0 * Math.sqrt(1 - xi * xi); return F / k * (1 - Math.exp(-xi * w0 * t) * (Math.cos(wd * t) + xi * w0 / wd * Math.sin(wd * t))); };

// ---------------------------------------------------------------- 1. transfer function
{
  let u = step('F'), h = B('tf', { num: '1', den: 'm c k' }), r = run([u, h], [W(u, h)]);
  for (const t of [0.3, 1, 2.5, 6]) near('1/(m·s² + c·s + k), step: t = ' + t, r.at(h, t), exact2(t, 10, 2, 4, 40), 1e-5);
  truthy('second order: two states', r.sys.nx === 2);
  u = step(1); h = B('tf', { num: '[1 2]', den: '[1, 3, 2]' }); r = run([u, h], [W(u, h)]);
  for (const t of [0.5, 2, 5]) near('(s + 2)/(s² + 3s + 2) = 1/(s + 1): t = ' + t, r.at(h, t), 1 - Math.exp(-t), 1e-6);
  u = step(1); h = B('tf', { num: '1 0', den: '1 1' }); r = run([u, h], [W(u, h)]);
  for (const t of [0, 0.5, 2]) near('s/(s + 1), step (same order above and below): t = ' + t, r.at(h, t), Math.exp(-t), 1e-6);
  u = step(3); h = B('tf', { num: '4', den: '2' }); r = run([u, h], [W(u, h)]);
  near('order 0: a gain', r.at(h, 1), 6, 1e-12); truthy('… without state', r.sys.nx === 0);
  u = B('src', { kind: 'constante', C: '0' }); h = B('tf', { num: '1', den: '1 0 1', ic: '1 0' }); r = run([u, h], [W(u, h)]);
  for (const t of [1, 3, 6]) near("y'' + y = 0, y(0) = 1, y'(0) = 0: cos t at " + t, r.at(h, t), Math.cos(t), 1e-5);
  h = B('tf', { num: '2', den: '1 0 4', ic: '0 3' }); r = run([u, h], [W(u, h)]);
  near("y'' + 4y = 2u, y'(0) = 3: (3/2)·sin 2t", r.at(h, 2), 1.5 * Math.sin(4), 1e-5);
  const code = (p) => { const uu = step(1), hh = B('tf', p); return run([uu, hh], [W(uu, hh)]).code; };
  truthy('numerator of higher order than the denominator: refused', code({ num: '1 0 0', den: '1 1' }) === 'tfimproper');
  truthy('first coefficient of the denominator zero: refused', code({ num: '1', den: '0 1 1' }) === 'tfden0');
  truthy('empty list: said', code({ num: '1', den: '' }) === 'tfempty' && code({ num: '  ', den: '1 1' }) === 'tfempty');
  truthy('unknown parameter: said', code({ num: 'zz', den: '1 1' }) === 'undef');
  truthy('initial conditions with a derivative of the input on the right: refused', code({ num: '1 1', den: '1 2 1', ic: '1 0' }) === 'tficnum');
  truthy('too many initial conditions: refused', code({ num: '1', den: '1 1', ic: '1 2' }) === 'tficlen');
  let T = BL.tfText({ num: '1', den: 'm c k' }, 'x', 'F');
  truthy('texts: H(s) and the differential equation, with the names of the signals', T.num === '1' && T.den === 'm·s² + c·s + k' && T.lhs === "m·x'' + c·x' + k·x" && T.rhs === 'F' && T.n === 2 && T.m === 0, T);
  T = BL.tfText({ num: '[K -1/tau 0]', den: '1 0 -(a+b) 0 4' }, 'y', 'u');
  truthy('texts: coefficient 1 not written, zero terms left out, signs taken out, sums between parentheses, order 4', T.num === 'K·s² − (1/tau)·s' && T.den === 's⁴ − (a + b)·s² + 4' && T.lhs === "y⁽⁴⁾ − (a + b)·y'' + 4·y" && T.rhs === "K·u'' − (1/tau)·u'", T);
  truthy('texts of an improper function are still given, with the error', BL.tfText({ num: '1 0 0', den: '1 1' }).err.code === 'tfimproper' && BL.tfText({ num: '1 0 0', den: '1 1' }).num === 's²');
}
// ---------------------------------------------------------------- 2. sampled blocks
{
  // a ramp u = t through the blocks, Ts = 0.5
  const ramp = () => B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' });
  let u = ramp(), d = B('delay', {}), z = B('zoh', {}), dn = B('delayn', { n: '3', y0: '-1' }), r = run([u, d, z, dn], [W(u, d), W(u, z), W(u, dn)], { tEnd: 4, Ts: 'Ts' });
  truthy('with sampled blocks the Δt of the result divides Ts', Math.abs(0.5 / r.res.dt - Math.round(0.5 / r.res.dt)) < 1e-9 && r.res.dt <= 4 / 2000 + 1e-12, r.res.dt);
  for (const [t, want] of [[0, 0], [0.3, 0], [0.5, 0.5], [0.99, 0.5], [1, 1], [3.7, 3.5]]) near('hold of a ramp at t = ' + t + ': the value at the last instant k·Ts', r.at(z, t), want, 1e-12);
  for (const [t, want] of [[0, 0], [0.4, 0], [0.5, 0], [0.9, 0], [1, 0.5], [1.49, 0.5], [3.5, 3]]) near('unit delay of a ramp at t = ' + t + ': the value one period earlier', r.at(d, t), want, 1e-12);
  for (const [t, want] of [[0, -1], [1.4, -1], [1.5, 0], [2, 0.5], [3.9, 2]]) near('delay of 3 periods at t = ' + t, r.at(dn, t), want, 1e-12);
  truthy('their signals are marked as sampled (drawn as stairs); the ramp is not', r.sig(d).disc && r.sig(z).disc && r.sig(dn).disc && !r.sig(u).disc);
  // accumulator x[k+1] = x[k] + u[k], u = 1: a diagram without any continuous state
  let one = B('src', { kind: 'constante', C: '1' }), S = B('sum', { signs: '++' }), D = B('delay', {}); r = run([one, S, D], [W(one, S, 0), W(D, S, 1), W(S, D)], { tEnd: 10, Ts: '1' });
  truthy('purely discrete diagram: no continuous state', r.sys.nx === 0);
  truthy('… one point per sampling instant in the result: Δt = Ts', r.res.dt === 1 && r.res.t.length === 11 && r.sys.allDisc);
  for (const k of [0, 1, 4, 9, 10]) near('accumulator: x[' + k + '] = ' + k, r.at(D, k), k, 1e-12);
  truthy('the sum fed by a constant and a sampled signal is sampled too', r.sig(S).disc);
  // first order y[k+1] = a·y[k] + (1 − a)·u, a = 0.8
  const g1 = B('gain', { k: 'K' }), g2 = B('gain', { k: '1 - K' }); S = B('sum', { signs: '++' }); D = B('delay', {}); one = B('src', { kind: 'constante', C: '1' });
  r = run([one, g2, S, D, g1], [W(one, g2), W(g2, S, 0), W(D, g1), W(g1, S, 1), W(S, D)], { tEnd: 10, Ts: 'Ts' });
  for (const k of [1, 3, 8, 20]) near('discrete first order: y[' + k + '] = 1 − 0.8^' + k, r.at(D, k * 0.5), 1 - Math.pow(0.8, k), 1e-12);
  // an integrator driven through a hold by a proportional correction: x[k+1] = x[k] + Ts·K·(r − x[k])
  const ref = B('src', { kind: 'constante', C: '2' }), e = B('sum', { signs: '+-' }), kk = B('gain', { k: 'K' }), zh = B('zoh', {}), ig = B('integ', { x0: '0' });
  r = run([ref, e, kk, zh, ig], [W(ref, e, 0), W(ig, e, 1), W(e, kk), W(kk, zh), W(zh, ig)], { tEnd: 6, Ts: 'Ts' });
  let x = 0;
  for (let k = 1; k <= 12; k++) { x = x + 0.5 * 0.8 * (2 - x); if ([1, 2, 5, 12].includes(k)) near('sampled correction of an integrator: x(' + k + '·Ts)', r.at(ig, k * 0.5), x, 1e-9); }
  near('… between two instants the integrator ramps at the held value', r.at(ig, 0.25), 0.25 * 0.8 * 2, 1e-9);
  const rk = run([ref, e, kk, zh, ig], [W(ref, e, 0), W(ig, e, 1), W(e, kk), W(kk, zh), W(zh, ig)], { tEnd: 6, Ts: 'Ts' }, { method: 'rk4', h: 0.13 });
  near('the same with a fixed step that does not divide Ts: steps are cut at k·Ts', rk.at(ig, 6), x, 1e-9);
  // a hold in a loop without delay is an algebraic loop at the sampling instants
  const z1 = B('zoh', {}), s1 = B('sum', { signs: '+-' }), c1 = B('src', { kind: 'constante', C: '1' });
  truthy('a hold fed by itself without a delay: algebraic loop', run([c1, s1, z1], [W(c1, s1, 0), W(z1, s1, 1), W(s1, z1)]).code === 'algloop');
  const dl = B('delay', {});
  truthy('… a delay in the loop breaks it', !run([c1, s1, z1, dl], [W(c1, s1, 0), W(dl, s1, 1), W(s1, z1), W(z1, dl)]).errors);
  u = ramp(); d = B('delay', {});
  truthy('Ts zero, negative or not a number: said', ['0', '-1', 'nope'].every((v) => run([u, d], [W(u, d)], { Ts: v }).code === 'tsbad'));
  truthy('Ts not given: 0.1 s', run([u, d], [W(u, d)], { Ts: '' }).sys.Ts === 0.1 && run([u, d], [W(u, d)], {}).sys.Ts === 0.1);
  truthy('too many sampling instants: said', run([u, d], [W(u, d)], { tEnd: 10, Ts: '1e-6' }).code === 'tsmany');
  truthy('delay of N periods: N must be a whole number ≥ 1', [B('delayn', { n: '0' }), B('delayn', { n: '2.5' })].every((q) => run([u, q], [W(u, q)]).code === 'delayn'));
  truthy('no sampled block: no sampling instant, Δt as before', (() => { const i2 = B('integ', {}), q = run([u, i2], [W(u, i2)], { tEnd: 4 }); return !q.sys.sampled && Math.abs(q.res.dt - 4 / 2000) < 1e-15; })());
}
// ---------------------------------------------------------------- 3. noise
{
  const noise = (p) => B('src', Object.assign({ kind: 'bruit' }, p));
  let n1 = noise({}), n2 = noise({}), n3 = noise({ seed: '7' }), r = run([n1, n2, n3], [], { tEnd: 100, Ts: '0.01' });
  const Y1 = r.Y(n1), Y2 = r.Y(n2), Y3 = r.Y(n3);
  truthy('one value per sampling instant: Δt = Ts when there are more than 2000 instants', Math.abs(r.res.dt - 0.01) < 1e-12 && Y1.length === 10001);
  truthy('same seed, same sequence; another seed, another sequence', Y1.every((v, i) => v === Y2[i]) && Y1.some((v, i) => v !== Y3[i]));
  const r2 = run([n1, n2, n3], [], { tEnd: 100, Ts: '0.01' });
  truthy('run again: the same values', r2.Y(n1).every((v, i) => v === Y1[i]));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, sd = (a) => { const m0 = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m0) * (v - m0), 0) / a.length); };
  truthy('gaussian, mean 0 and σ = 1: the statistics of 10 000 values', Math.abs(mean(Array.from(Y1))) < 0.04 && Math.abs(sd(Array.from(Y1)) - 1) < 0.04, [mean(Array.from(Y1)), sd(Array.from(Y1))]);
  truthy('… and about 68 % within one σ', Math.abs(Array.from(Y1).filter((v) => Math.abs(v) < 1).length / Y1.length - 0.6827) < 0.02);
  const g = noise({ mean: '5', sigma: '0.2' }), un = noise({ law: 'unif', lo: '2', hi: '6' }); r = run([g, un], [], { tEnd: 100, Ts: '0.01' });
  truthy('gaussian with mean 5 and σ = 0.2', Math.abs(mean(Array.from(r.Y(g))) - 5) < 0.01 && Math.abs(sd(Array.from(r.Y(g))) - 0.2) < 0.01);
  const U = Array.from(r.Y(un));
  truthy('uniform between 2 and 6: bounds, mean 4, standard deviation 4/√12', U.every((v) => v >= 2 && v < 6) && Math.abs(mean(U) - 4) < 0.05 && Math.abs(sd(U) - 4 / Math.sqrt(12)) < 0.03, [mean(U), sd(U)]);
  const seq = BL.noiseSeq('gauss', { mean: 0, sigma: 1 }, 1, 5);
  truthy('the preview of the source draws the same sequence as the simulation', seq.every((v, i) => v === Y1[i]));
  // held between two instants, and integrated exactly whatever the method
  n1 = noise({}); const ig = B('integ', {}); r = run([n1, ig], [W(n1, ig)], { tEnd: 10, Ts: 'Ts' });
  near('the value is held between two instants', r.at(n1, 1.3), r.at(n1, 1), 0);
  const sq = BL.noiseSeq('gauss', { mean: 0, sigma: 1 }, 1, 20), area = sq.reduce((s, v) => s + 0.5 * v, 0);
  near('integral of the noise = Ts·Σ values (automatic step)', r.at(ig, 10), area, 1e-9);
  near('… the same with Euler and a step that does not divide Ts', run([n1, ig], [W(n1, ig)], { tEnd: 10, Ts: 'Ts' }, { method: 'euler', h: 0.07 }).at(ig, 10), area, 1e-9);
  truthy('σ negative, bounds in the wrong order: said', run([noise({ sigma: '-1' })], [], {}).code === 'positive0' && run([noise({ law: 'unif', lo: '3', hi: '1' })], [], {}).code === 'order');
  truthy('a noise is a sampled signal', r.sig(n1).disc && !r.sig(ig).disc);
}
// ---------------------------------------------------------------- 4. derivative
{
  const der = (p) => B('deriv', p || {});
  // mass-spring-damper in blocks; d/dt of the position must be the speed, d/dt of the speed the acceleration
  const u = step('F'), S = B('sum', { signs: '+--' }), g = B('gain', { k: '1/m' }), iv = B('integ', {}), ix = B('integ', {}), gc = B('gain', { k: 'c' }), gk = B('gain', { k: 'k' }), dx = der(), dv = der();
  const blocks = [u, S, g, iv, ix, gc, gk, dx, dv], wires = [W(u, S, 0), W(gc, S, 1), W(gk, S, 2), W(S, g), W(g, iv), W(iv, ix), W(iv, gc), W(ix, gk), W(ix, dx), W(iv, dv)];
  let r = run(blocks, wires);
  truthy('exact derivative of a position that comes from an integrator: the speed itself, at every sample', r.Y(dx).every((v, i) => v === r.Y(iv)[i]));
  truthy('exact derivative of the speed: the acceleration (the input of its integrator)', r.Y(dv).every((v, i) => v === r.Y(g)[i]));
  truthy('no state is added by an exact derivative', r.sys.nx === 2);
  const rE = run(blocks, wires, {}, { method: 'euler', h: 0.01 });
  truthy('… it does not depend on the step: same relation with Euler', rE.Y(dx).every((v, i) => v === rE.Y(iv)[i]));
  // sources
  let s = B('src', { kind: 'sinus', A: '2', f: '0.5', mode: 'f', phi: '0', off: '1', t0: '0' }), d = der(); r = run([s, d], [W(s, d)]);
  every('derivative of 1 + 2·sin(πt): 2π·cos(πt) at every sample', r, d, (t) => 2 * Math.PI * Math.cos(Math.PI * t), 1e-12);
  s = B('src', { kind: 'trapeze', low: '0', high: '3', t0: '1', tr: '0.5', pw: '1', tf: '1.5', T: '4' }); d = der(); r = run([s, d], [W(s, d)]);
  for (const [t, w] of [[0.5, 0], [1.2, 6], [2, 0], [3, -2], [4.5, 0], [5.25, 6]]) near('derivative of a trapezoid at ' + t, r.at(d, t), w, 1e-12);
  s = B('src', { kind: 'formule', fx: 'exp(-t/2)*sin(3*t)' }); d = der(); r = run([s, d], [W(s, d)]);
  every('derivative of the formula exp(−t/2)·sin(3t) at every sample', r, d, (t) => Math.exp(-t / 2) * (3 * Math.cos(3 * t) - 0.5 * Math.sin(3 * t)), 1e-8);
  // chain rule: x = t (integral of 1); y = sin(x)·x; then through a function of two inputs and of t
  const c1 = B('src', { kind: 'constante', C: '1' }), it = B('integ', {}), fs = B('fn', { f: 'sin(u)' }), pr = B('prod', {}), dp = der();
  r = run([c1, it, fs, pr, dp], [W(c1, it), W(it, fs), W(fs, pr, 0), W(it, pr, 1), W(pr, dp)]);
  every('d/dt [sin(t)·t] = cos(t)·t + sin(t) at every sample (product and function)', r, dp, (t) => Math.cos(t) * t + Math.sin(t), 1e-7);
  const f2 = B('fn', { f: 'u1^2/(1 + u2) + t*u1', n: '2' }), sq = B('fn', { f: 'u^2' }), d2 = der();
  r = run([c1, it, sq, f2, d2], [W(c1, it), W(it, f2, 0), W(it, sq), W(sq, f2, 1), W(f2, d2)]);
  every('d/dt [t²/(1 + t²) + t·t] at every sample (function of two inputs and of t)', r, d2, (t) => 2 * t / ((1 + t * t) * (1 + t * t)) + 2 * t, 1e-7);
  const dv2 = B('div', {}), gg = B('gain', { k: '3' }), ss = B('sum', { signs: '+-' }), d3 = der(), one = B('src', { kind: 'constante', C: '1' }), sm = B('sum', { signs: '++' });
  r = run([c1, it, one, sm, dv2, gg, ss, d3], [W(c1, it), W(it, sm, 0), W(one, sm, 1), W(it, dv2, 0), W(sm, dv2, 1), W(it, gg), W(gg, ss, 0), W(dv2, ss, 1), W(ss, d3)]);
  every('d/dt [3t − t/(t + 1)] at every sample (gain, sum, division)', r, d3, (t) => 3 - 1 / ((t + 1) * (t + 1)), 1e-8);
  const sat = B('sat', { hi: '2', sym: true }), ab = B('abs', {}), dsat = der(), dab = der(), sn = B('src', { kind: 'sinus', A: '3', f: '0.25', mode: 'f', phi: '0', off: '0', t0: '0' });
  r = run([sn, sat, ab, dsat, dab], [W(sn, sat), W(sn, ab), W(sat, dsat), W(ab, dab)]);
  const w = Math.PI / 2;
  near('derivative through a saturation: that of the input inside', r.at(dsat, 0.3), 3 * w * Math.cos(w * 0.3), 1e-12); near('… zero while it saturates', r.at(dsat, 0.9), 0, 0);
  near('derivative through an absolute value: the sign follows', r.at(dab, 3), -3 * w * Math.cos(w * 3), 1e-12);
  // transfer function and state-space blocks
  const us = step(1), h1 = B('tf', { num: '1', den: '1 1' }), dh = der(), h2 = B('tf', { num: '1 0', den: '1 1' }), sr = B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' }), dh2 = der();
  r = run([us, h1, dh, sr, h2, dh2], [W(us, h1), W(h1, dh), W(sr, h2), W(h2, dh2)]);
  near('derivative of the output of 1/(s + 1) (step): e^−t', r.at(dh, 1.3), Math.exp(-1.3), 1e-6);
  near('derivative of the output of s/(s + 1) (ramp): the direct link asks the derivative of the input', r.at(dh2, 1.3), Math.exp(-1.3), 1e-6);
  const sn2 = B('ss', { mode: 'nl', in: 'u', out: 'x, v', nl: "x' = v\nv' = (u - c*v - k*x)/m" }), dss = der(), uf = step('F'); r = run([uf, sn2, dss], [W(uf, sn2), W(sn2, dss)]);
  truthy('derivative of a state that is an output of « Équations d\'état »: its equation', r.Y(dss).every((v, i) => Math.abs(v - r.res.Y[r.sig(sn2, 1).idx][i]) < 1e-12));
  // what has no derivative is refused, and the block at fault is named
  const refuse = (blk, extra, wires2) => { const dd = der(); const q = run([...extra, blk, dd], [...wires2, W(blk, dd)]); return q.errors ? q.errors[0].code + ':' + (q.errors[0].via === blk.id) + ':' + (q.errors[0].block === dd.id) : 'ok'; };
  truthy('a step jumps: refused, the source named', refuse(step(1, 1), [], []) === 'derjump:true:true');
  truthy('a square wave, a pulse: refused', refuse(B('src', { kind: 'creneau' }), [], []).startsWith('derjump') && refuse(B('src', { kind: 'impulsion' }), [], []).startsWith('derjump'));
  truthy('a sine that starts off its mean value jumps: refused; starting on it: accepted', refuse(B('src', { kind: 'sinus', phi: '90' }), [], []).startsWith('derjump') && refuse(B('src', { kind: 'sinus', phi: '0' }), [], []) === 'ok');
  truthy('a formula that jumps: refused; a continuous one with a corner: accepted', refuse(B('src', { kind: 'formule', fx: 'step(t - 1)' }), [], []).startsWith('derjump') && refuse(B('src', { kind: 'formule', fx: 'abs(t - 1)' }), [], []) === 'ok');
  truthy('a noise: refused as a sampled signal', refuse(B('src', { kind: 'bruit' }), [], []) === 'derdisc:true:true');
  { const sr2 = B('src', { kind: 'rampe' }), z = B('zoh', {}), rl = B('relay', {}), fr2 = B('sign', {});
    truthy('a held signal, a relay, a sign: refused', refuse(z, [sr2], [W(sr2, z)]).startsWith('derdisc') && refuse(rl, [sr2], [W(sr2, rl)]).startsWith('derjump') && refuse(fr2, [sr2], [W(sr2, fr2)]).startsWith('derjump')); }
  { const sr2 = B('src', { kind: 'rampe' }), g3 = B('gain', { k: '2' }), z = B('zoh', {}), dd = der(), q = run([sr2, z, g3, dd], [W(sr2, z), W(z, g3), W(g3, dd)]);
    truthy('the refusal goes up the diagram: the block named is the one that cannot be derived, not the gain after it', q.code === 'derdisc' && q.errors[0].via === z.id && q.errors[0].block === dd.id); }
  { const sr2 = B('src', { kind: 'sinus' }), da = der(), db = der(), q = run([sr2, da, db], [W(sr2, da), W(da, db)]);
    truthy('an exact derivative of an exact derivative: refused', q.code === 'dertwice' && q.errors[0].block === db.id && q.errors[0].via === da.id); }
  // a derivative that depends on itself: v' = (F − c·d/dt(v))/m is an algebraic loop
  { const uu = step('F'), s2 = B('sum', { signs: '+-' }), g2 = B('gain', { k: '1/m' }), i2 = B('integ', {}), dd = der(), gc2 = B('gain', { k: 'c' });
    const q = run([uu, s2, g2, i2, dd, gc2], [W(uu, s2, 0), W(gc2, s2, 1), W(s2, g2), W(g2, i2), W(i2, dd), W(dd, gc2)]);
    truthy('a derivative that feeds what it derives: an algebraic loop, with the derivative block in it', q.code === 'algloop' && q.errors[0].blocks.includes(dd.id), q.errors);
    // the loop is given whole: the derivative reads what enters the integrator, so the way goes through the integrator
    const e = q.errors[0], turn = (a, f) => { const k = a.indexOf(f); return k < 0 ? [] : a.slice(k).concat(a.slice(0, k)); }, eq = (a, b) => a.length === b.length && a.every((v, k) => v === b[k]);
    truthy('… its blocks in the order of the signal (derivative, gain c, summer, gain 1/m, integrator), without the source', q.errors.length === 1 && eq(turn(e.blocks, dd.id), [dd.id, gc2.id, s2.id, g2.id, i2.id]) === true, e.blocks);
    truthy('… and its five wires, in the same order; the wire of the source is not one of them', eq(turn(e.wires.map((w) => w.from[0] + '>' + w.to[0] + ':' + w.to[1]), dd.id + '>' + gc2.id + ':0'), [dd.id + '>' + gc2.id + ':0', gc2.id + '>' + s2.id + ':1', s2.id + '>' + g2.id + ':0', g2.id + '>' + i2.id + ':0', i2.id + '>' + dd.id + ':0']) === true, e.wires); }
  // PD correction of a double integrator with the exact derivative of the error: x'' = Kp·(r − x) − Kd·x'
  { const rr = B('src', { kind: 'constante', C: '1' }), e = B('sum', { signs: '+-' }), kp = B('gain', { k: '4' }), dd = der(), kd = B('gain', { k: '1' }), su = B('sum', { signs: '++' }), i1 = B('integ', {}), i2 = B('integ', {});
    const q = run([rr, e, kp, dd, kd, su, i1, i2], [W(rr, e, 0), W(i2, e, 1), W(e, kp), W(e, dd), W(dd, kd), W(kp, su, 0), W(kd, su, 1), W(su, i1), W(i1, i2)], { tEnd: 8 });
    for (const t of [0.5, 2, 6]) near('PD with the exact derivative of the error: x(' + t + ')', q.at(i2, t), exact2(t, 4, 1, 1, 4), 1e-5); }
  // filtered derivative s/(τ·s + 1)
  { const sn3 = B('src', { kind: 'sinus', A: '1', f: '0.5', mode: 'f', phi: '0', off: '0', t0: '0' }), df = der({ mode: 'filt', tau: '0.05' }), q = run([sn3, df], [W(sn3, df)], { tEnd: 8 });
    const w3 = Math.PI, tau = 0.05;
    for (const t of [3, 5.2, 7.9]) near('filtered derivative of sin(πt), steady state at ' + t, q.at(df, t), w3 / Math.sqrt(1 + w3 * w3 * tau * tau) * Math.cos(w3 * t - Math.atan(w3 * tau)), 1e-5);
    truthy('one state', q.sys.nx === 1);
    const st = step(5), d5 = der({ mode: 'filt', tau: '0.1' }), q5 = run([st, d5], [W(st, d5)], { tEnd: 2 });
    near('of a step that is already there at t = 0: no kick (the filter starts on its input)', q5.at(d5, 0), 0, 0);
    const st1 = step(5, 1), d6 = der({ mode: 'filt', tau: '0.1' }), q6 = run([st1, d6], [W(st1, d6)], { tEnd: 2 });
    near('of a step at t = 1: a pulse 5/τ that dies with τ', q6.at(d6, 1.1), 50 * Math.exp(-1), 1e-5);
    const d7 = der(), q7 = run([sn3, df, d7], [W(sn3, df), W(df, d7)], { tEnd: 8 });
    near('the exact derivative of a filtered derivative is allowed', q7.at(d7, 5.2), -w3 * w3 / Math.sqrt(1 + w3 * w3 * tau * tau) * Math.sin(w3 * 5.2 - Math.atan(w3 * tau)), 1e-4);
    truthy('τ zero or negative: said', run([sn3, der({ mode: 'filt', tau: '0' })], [], {}).errors.some((e) => e.code === 'positive' || e.code === 'unconnected')); }
}
// ---------------------------------------------------------------- 5. pure delay in continuous time
{
  const dl = (p) => B('tdelay', p || {});
  // a sine through a delay of 0.7 s
  let s = B('src', { kind: 'sinus', A: '2', f: '0.5', mode: 'f', phi: '0', off: '1', t0: '0' }), d = dl({ tau: '0.7', y0: '-3' }), r = run([s, d], [W(s, d)]);
  every('y(t) = u(t − τ): a sine delayed by 0.7 s, at every sample', r, d, (t) => (t < 0.7 - 1e-9 ? -3 : 1 + 2 * Math.sin(Math.PI * (t - 0.7))), 1e-6);
  near('before t = τ the output is its starting value', r.at(d, 0.3), -3, 0);
  truthy('no step of the solver is longer than the delay', r.sys.hcap === 0.7);
  // a faster sine and a short delay: the interpolation of the past stays accurate
  s = B('src', { kind: 'sinus', A: '1', f: '4', mode: 'f', phi: '0', off: '0', t0: '0' }); d = dl({ tau: '0.0137' }); r = run([s, d], [W(s, d)]);
  every('a 4 Hz sine delayed by 13.7 ms (83 points of the result per period): within 10⁻⁴', r, d, (t) => (t < 0.0137 - 1e-9 ? 0 : Math.sin(8 * Math.PI * (t - 0.0137))), 1e-4);
  every('… and within 10⁻⁶ once the past holds a few points', r, d, (t) => Math.sin(8 * Math.PI * (t - 0.0137)), 2e-6, 20);
  // a step at t = 1 comes out at t = 1 + τ exactly, as a jump
  let u = step(5, 1); d = dl({ tau: '0.8' }); r = run([u, d], [W(u, d)]);
  { const Y = r.Y(d), T = r.res.t; let worst = 0; for (let i = 0; i < T.length; i++) worst = Math.max(worst, Math.abs(Y[i] - (T[i] >= 1.8 - 1e-9 ? 5 : 0)));
    truthy('a step delayed by 0.8 s: a clean jump at t = 1.8, nothing before, nothing smeared', worst === 0, worst);
    truthy('the solver stopped at t = τ and at the instant the jump comes out', r.res.events.some((e) => Math.abs(e.t - 1.8) < 1e-9) && r.res.events.some((e) => Math.abs(e.t - 0.8) < 1e-9)); }
  // a square wave: every edge comes out τ later
  u = B('src', { kind: 'creneau', low: '0', high: '1', t0: '0', T: '2', r: '50' }); d = dl({ tau: '0.3' }); r = run([u, d], [W(u, d)]);
  every('a square wave delayed by 0.3 s: every edge', r, d, (t) => (t < 0.3 - 1e-9 ? 0 : ((t - 0.3) % 2) < 1 - 1e-9 ? 1 : (t - 0.3) % 2 > 1 + 1e-9 ? 0 : NaN), 0, 0);
  // a ramp, and the output of an integrator
  const rp = B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '2' }), ig = B('integ', {}), d1 = dl({ tau: '1.5' }), d2 = dl({ tau: '0.5' });
  r = run([rp, ig, d1, d2], [W(rp, d1), W(rp, ig), W(ig, d2)]);
  every('a ramp delayed by 1.5 s', r, d1, (t) => (t < 1.5 ? 0 : 2 * (t - 1.5)), 1e-9);
  every('the integral of a ramp (t²), delayed by 0.5 s', r, d2, (t) => (t < 0.5 ? 0 : (t - 0.5) * (t - 0.5)), 1e-8);
  // a delay differential equation with a known solution: x'(t) = −x(t − 1), x = 1 for t ≤ 0 (method of steps)
  { const x = B('integ', { x0: '1' }), dd = dl({ tau: '1', y0: '1' }), g = B('gain', { k: '-1' });
    const sol = (t) => (t <= 1 ? 1 - t : t <= 2 ? 1 - t + (t - 1) * (t - 1) / 2 : t <= 3 ? 1 - t + (t - 1) * (t - 1) / 2 - Math.pow(t - 2, 3) / 6 : 1 - t + (t - 1) * (t - 1) / 2 - Math.pow(t - 2, 3) / 6 + Math.pow(t - 3, 4) / 24);
    const q = run([x, dd, g], [W(x, dd), W(dd, g), W(g, x)], { tEnd: 4 });
    every("x'(t) = −x(t − 1): the exact solution by pieces, at every sample (automatic step)", q, x, sol, 2e-7);
    const q4 = run([x, dd, g], [W(x, dd), W(dd, g), W(g, x)], { tEnd: 4 }, { method: 'rk4', h: 0.01 });
    every('… with RK4, h = 0.01', q4, x, sol, 2e-7);
    const q5 = run([x, dd, g], [W(x, dd), W(dd, g), W(g, x)], { tEnd: 4 }, { method: 'rk4', h: 2.5 });
    truthy('a fixed step longer than the delay is cut to the delay', q5.res.stats.steps >= 4 && Math.abs(q5.at(x, 4) - sol(4)) < 0.02, [q5.res.stats.steps, q5.at(x, 4), sol(4)]); }
  // a loop made of a delay alone (no integrator): y(t) = u(t − τ) + 0.5·y(t − τ), a staircase of period τ
  { const uu = B('src', { kind: 'constante', C: '1' }), sm = B('sum', { signs: '++' }), dd = dl({ tau: '0.5' }), g = B('gain', { k: '0.5' });
    const q = run([uu, sm, dd, g], [W(uu, sm, 0), W(g, sm, 1), W(sm, dd), W(dd, g)], { tEnd: 4 });
    truthy('a delay breaks an algebraic loop', !q.errors);
    every('a loop through a delay alone: the staircase 1, 1.5, 1.75… with a step every τ', q, dd, (t) => { const k = Math.floor(t / 0.5 + 1e-9); return k < 1 ? 0 : 2 * (1 - Math.pow(0.5, k)); }, 1e-12); }
  // a first-order process with dead time under proportional control: stable for a small gain, unstable for a large one
  { const loop = (Kp) => { const rr = step(1), e = B('sum', { signs: '+-' }), kp = B('gain', { k: String(Kp) }), h = B('tf', { num: '1', den: '2 1' }), dd = dl({ tau: '1' }); const q = run([rr, e, kp, h, dd], [W(rr, e, 0), W(dd, e, 1), W(e, kp), W(kp, h), W(h, dd)], { tEnd: 60 }); const Y = q.Y(dd), mx = (a, z) => { let m = 0; for (let i = Math.floor(Y.length * a); i < Math.floor(Y.length * z); i++) m = Math.max(m, Math.abs(Y[i] - Kp / (1 + Kp))); return m; }; return { end: mx(0.8, 1), growth: mx(0.8, 1) / mx(0.6, 0.8) }; };
    const k2 = loop(2), k5 = loop(5), k37 = loop(3.7), k39 = loop(3.9);
    truthy('dead time in a loop: Kp = 2 settles on Kp/(1 + Kp), Kp = 5 oscillates and grows', k2.end < 1e-4 && k5.end > 5 && k5.growth > 2, [k2, k5]);
    // 1/(2s + 1)·e^(−s): the loop is at its limit for ω + atan(2ω) = π → ω ≈ 1.8366, Kp = √(1 + 4ω²) ≈ 3.807
    truthy('… and the limit of stability is where the theory puts it (Kp ≈ 3.807): 3.7 dies out, 3.9 grows', k37.growth < 0.95 && k39.growth > 1.05, [k37, k39]); }
  truthy('τ = 0: the block lets its input through', (() => { const s2 = B('src', { kind: 'sinus' }), d0 = dl({ tau: '0' }), q = run([s2, d0], [W(s2, d0)]); return q.Y(d0).every((v, k) => v === q.Y(s2)[k]); })());
  truthy('τ negative, or so small that the simulation would take more than 200 000 steps: said', (() => { const s2 = B('src', { kind: 'sinus' }); const bad = (p, sim) => { const d0 = dl(p); return run([s2, d0], [W(s2, d0)], sim).code; }; return bad({ tau: '-1' }, {}) === 'positive0' && bad({ tau: '1e-6' }, { tEnd: 10 }) === 'tdsmall'; })());
  truthy('the exact derivative does not go through a delay: refused, the delay named', (() => { const s2 = B('src', { kind: 'sinus' }), d0 = dl({ tau: '0.5' }), dv = B('deriv', {}), q = run([s2, d0, dv], [W(s2, d0), W(d0, dv)]); return q.code === 'dernot' && q.errors[0].via === d0.id; })());
  truthy('run twice: the same result (the memory of the delay starts empty each time)', (() => { const s2 = B('src', { kind: 'sinus' }), d0 = dl({ tau: '0.5' }), model = { blocks: [s2, d0], wires: [W(s2, d0)], params: PARAMS, sim: { tEnd: 3 } }, c = EN.compile(model), i0 = c.sys.signals.find((q) => q.block === d0.id).idx, a = EN.simulate(c.sys, { tEnd: 3 }), b2 = EN.simulate(c.sys, { tEnd: 3 }); return a.Y[i0].length === b2.Y[i0].length && a.Y[i0].every((v, k) => v === b2.Y[i0][k]); })());
}
// ---- « Si / Sinon »: the first case that holds gives the output
{
  const I = (p) => B('ifelse', p, { name: 'q' }), sn = (p) => B('src', Object.assign({ kind: 'formule' }, p));
  const one = (src, p, sim) => { const s = sn({ fx: src }), b = I(p); return Object.assign(run([s, b], [W(s, b)], sim), { b, s }); };
  let r = one('t - 1', { c1: 'u > 0', y1: 'K*u', els: '0' });
  near('Si: before', r.at(r.b, 0.5), 0); near('Si: after', r.at(r.b, 3), 1.6);
  truthy('the corner is one instant of the result, found exactly', r.res.events.length === 1 && Math.abs(r.res.events[0].t - 1) < 1e-9, r.res.events);
  r = one('t', { m: '3', c1: 'u > 4', y1: '40', c2: 'u > 2', y2: '20', c3: 'u > 1', y3: '10', els: '-1' });
  for (const [t, v] of [[0.5, -1], [1.5, 10], [3, 20], [5, 40]]) near('three cases, read from top to bottom, t = ' + t, r.at(r.b, t), v);
  truthy('… three instants, at 1, 2 and 4', r.res.events.map((e) => +e.t.toFixed(8)).join() === '1,2,4', r.res.events);
  r = one('t', { m: '2', c1: 'u > 1', y1: '1', c2: 'u > 2', y2: '2', els: '0' });
  near('a case hidden by the one above it never holds', r.at(r.b, 5), 1); truthy('… and stops nothing', r.res.events.length === 1, r.res.events);
  r = one('t', { c1: 'u > 2 && u < 2.001', y1: '5', els: '0' });
  truthy('a very narrow case is not jumped over', r.res.events.length === 2, r.res.events);
  // the intermediate calculations: in order, and only when the active case needs them
  r = one('t - 1', { pre: 'r = sqrt(u)\ns = 2*r + 1', c1: 'u > 0', y1: 's', els: '-1' });
  truthy('a root kept behind its condition never stops the simulation', !r.res.error && r.res.Y[r.sig(r.b).idx].every(isFinite), r.res.error);
  near('… before', r.at(r.b, 0.2), -1); near('… after', r.at(r.b, 5), 5);
  r = one('0.1 + t', { pre: 'Re = 1000*u', c1: 'Re < 2300', y1: '64/Re', els: '0.316/Re^0.25' });
  near('friction factor, laminar', r.at(r.b, 1), 64 / 1100, 1e-4); near('… turbulent', r.at(r.b, 5), 0.316 / Math.pow(5100, 0.25), 1e-4);
  truthy('… the change of regime at u = 2.3', r.res.events.length === 1 && Math.abs(r.res.events[0].t - 2.2) < 1e-9, r.res.events);
  r = one('t', { pre: 'a = abs(u - 3)', c1: 'u > 1', y1: 'a', els: '9' });
  truthy('the corner of an intermediate value is seen too', r.res.events.some((e) => Math.abs(e.t - 3) < 1e-9), r.res.events);
  r = one('t', { c1: 't > 2', y1: 't^2', els: '0' }); near('the time in a case', r.at(r.b, 3), 9, 1e-4); truthy('… exactly at 2', Math.abs(r.res.events[0].t - 2) < 1e-9);
  r = one('floor(t)', { c1: 'u == 3', y1: '1', els: '0' }); near('an equality', r.at(r.b, 3.5), 1); near('… and not', r.at(r.b, 4.5), 0);
  { const s1 = sn({ fx: 't' }), s2 = sn({ fx: '3' }), b = I({ n: '2', c1: 'u1 > u2', y1: 'u1 - u2', els: 'u2' }), q = run([s1, s2, b], [W(s1, b, 0), W(s2, b, 1)]); near('two inputs', q.at(b, 5), 2); near('… Sinon', q.at(b, 1), 3); }
  // in a loop: a tank that overflows, h' = 1 − q, q = 2(h − 1) above 1
  { const c = B('src', { kind: 'constante', C: '1' }), e = B('sum', { signs: '+-' }), h = B('integ', {}), b = I({ c1: 'u > 1', y1: '2*(u - 1)', els: '0' }), q = run([c, e, h, b], [W(c, e, 0), W(b, e, 1), W(e, h), W(h, b)]);
    near('a tank fills', q.at(h, 0.5), 0.5); near('… then overflows', q.at(h, 2), 1 + 0.5 * (1 - Math.exp(-2)), 1e-5); }
  // an algebraic loop through it: x = 4 − q(x), q = 3x above 0
  { const c = B('src', { kind: 'constante', C: '4' }), e = B('sum', { signs: '+-' }), b = I({ c1: 'u > 0', y1: '3*u', els: '0' }), q = run([c, e, b], [W(c, e, 0), W(b, e, 1), W(e, b)]); truthy('an algebraic loop through it is solved', !q.errors && !q.res.error, q.errors || q.res.error); if (q.res) near('… x = 1', q.at(e, 1), 1, 1e-6); }
  // the exact derivative: that of the active case
  { const s = B('src', { kind: 'sinus', A: '1', f: '0.1', t0: '0' }), x = B('integ', {}), b = I({ pre: 'w = u^2', c1: 'u > 0.5', y1: 'w', els: 'u/2' }), d = B('deriv', { mode: 'exact' }), q = run([s, x, b, d], [W(s, x), W(x, b), W(b, d)], { tEnd: 4 });
    truthy('its derivative', !q.errors, q.errors); if (q.res) for (const t of [0.6, 3]) { const X = q.at(x, t), S1 = q.at(s, t); near('… at ' + t, q.at(d, t), X > 0.5 ? 2 * X * S1 : S1 / 2, 1e-4); } }
  // what is said when it is badly written
  const bad = (p, code, param, arg) => { const e = one('t', p).errors || []; truthy('error: ' + code + ' at ' + param, e.length === 1 && e[0].code === code && e[0].param === param && (arg === undefined || e[0].args[0] === arg), e); };
  bad({ c1: '' }, 'ifempty', 'c1'); bad({ els: ' ' }, 'ifempty', 'els'); bad({ m: '2', c2: 'u > 1' }, 'ifempty', 'y2');
  bad({ pre: 'a = b\nb = u' }, 'iflater', 'pre:0', 'b'); bad({ pre: 'u = 3' }, 'iftaken', 'pre:0:n', 'u'); bad({ pre: 'K = 3' }, 'iftaken', 'pre:0:n', 'K'); bad({ pre: 'q = 3' }, 'iftaken', 'pre:0:n', 'q');
  bad({ pre: 'sin = 3' }, 'iftaken', 'pre:0:n', 'sin'); bad({ pre: 'a = 1\na = 2' }, 'iftaken', 'pre:1:n', 'a'); bad({ pre: '2a = 3' }, 'ifname', 'pre:0:n', '2a'); bad({ pre: ' = 3' }, 'ifnoname', 'pre:0:n');
  bad({ c1: 'zz > 0' }, 'undef', 'c1', 'zz'); bad({ c1: 'u = 3' }, 'char', 'c1', '=');
  { const e = one('t', { pre: 'a = u +', y1: 'a' }).errors; truthy('a value whose calculation is wrong: said there and where it is used', e.length === 2 && e[0].param === 'pre:0' && e[1].code === 'ifbad' && e[1].param === 'y1', e); }
  truthy('text of the calculations: read and written back', BL.ifPreText(BL.ifOf({ p: { pre: 'a = u == 2\n = \nb = 3' } }).pre) === 'a = u == 2\n = \nb = 3');
}
console.log(fails ? fails + ' FAILED of ' + count : 'new blocks: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
