// Every example compiles and runs without error or warning, in the three languages; and the interface
// texts exist in the three languages.  Run: node tests/examples.test.js
'use strict';
const fs = require('fs'), path = require('path');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'examples']) require('../js/' + f + '.js');
const BQ = globalThis.BQ;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };

for (const lang of ['fr', 'en', 'es']) {
  BQ.lang = lang;
  for (const ex of BQ.examples.list()) {
    const m = ex.build(), id = lang + ':' + ex.id;
    ok(id + ' title', ex.title().length > 3 && ex.desc().length > 10);
    const pm = BQ.params.build(m.params);
    ok(id + ' params without error', pm.nErr === 0, pm.Ls.filter((L) => L.errs.length).map((L) => [L.raw, L.errs[0].code]));
    ok(id + ' params without warning', pm.nWarn === 0, pm.Ls.filter((L) => L.warns.length).map((L) => [L.raw, L.warns[0].code, L.warns[0].args]));
    const tEnd = +m.sim.tEnd, F = BQ.sub.flat(m, pm.vals, pm.defs), c = BQ.engine.compile(F, { pm, tEnd });      // (its boxes opened, as the app does)
    ok(id + ' boxes without error', F.errs.length === 0, F.errs);
    ok(id + ' compiles', !!c.sys, c.errors);
    if (!c.sys) continue;
    const res = BQ.engine.simulate(c.sys, { tEnd, method: 'auto', h: 0.01 });
    ok(id + ' runs', !res.error && Math.abs(res.t[res.t.length - 1] - tEnd) < 1e-9, res.error);
    ok(id + ' finite', res.Y.every((Y) => Y.every(isFinite)));
    for (const k of m.plots[0].sigs.concat([m.plots[0].px, m.plots[0].py].filter(Boolean))) {
      const [b, a, n] = k.split(':');
      ok(id + ' plotted signal ' + k, c.sys.signals.some((s) => s.block === b && (a === 'h' ? s.hidden && s.name === n : !s.hidden && s.k === +a)));
    }
    if (m.sweep && m.sweep.on) {
      const L = pm.defs.get(m.sweep.key);
      ok(id + ' sweep key is a number', !!(L && L.isNum));
      for (const v of String(m.sweep.txt).split(';').map(Number)) {
        const vals = BQ.params.revalue(pm, { [m.sweep.key]: v }), cc = BQ.engine.compile(m, { pm, vals, tEnd });
        ok(id + ' sweep ' + v, !!cc.sys && !BQ.engine.simulate(cc.sys, { tEnd, method: 'auto' }).error);
      }
    }
  }
}
// the two writings of the state equations give the same curve
{
  BQ.lang = 'fr';
  const m = BQ.examples.list().find((e) => e.id === 'ss').build(), c = BQ.engine.compile(m, { tEnd: 6 }), r = BQ.engine.simulate(c.sys, { tEnd: 6, method: 'auto' });
  const a = r.Y[c.sys.signals.find((s) => s.block === 'b2' && s.k === 0).idx], b = r.Y[c.sys.signals.find((s) => s.block === 'b3' && s.k === 0).idx];
  let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  ok('equations ≡ matrices', d < 1e-5, d);
}
// the diode and its series resistor: a non-linear algebraic loop, against the closed form of the circuit
// (Lambert's function W: i = (Vt/R)·W(x) − Is, with x = (Is·R/Vt)·exp((ve + Is·R)/Vt))
{
  BQ.lang = 'fr';
  // W from ln(x), so that a large argument (a source of 50 V gives x = e^1934) does not overflow
  const lambertWln = (Lx) => { if (Lx < 0) { const x = Math.exp(Lx); let w = x; for (let k = 0; k < 60; k++) { const e = Math.exp(w), f = w * e - x; w -= f / (e * (w + 1) - (w + 2) * f / (2 * w + 2)); } return w; } let w = Lx > 1 ? Lx - Math.log(Lx) : 0.6; for (let k = 0; k < 80; k++) w -= (w + Math.log(w) - Lx) / (1 + 1 / w); return w; };
  ok('W(1) = 0.567143…, W(e) = 1, W(10⁻⁹) = 10⁻⁹ − 10⁻¹⁸, W(e^1000) + ln W = 1000', Math.abs(lambertWln(0) - 0.5671432904097838) < 1e-14 && Math.abs(lambertWln(1) - 1) < 1e-14 && Math.abs(lambertWln(Math.log(1e-9)) - (1e-9 - 1e-18)) < 1e-23 && Math.abs(lambertWln(1000) + Math.log(lambertWln(1000)) - 1000) < 1e-11, [lambertWln(0), lambertWln(1), lambertWln(Math.log(1e-9)), lambertWln(1000)]);
  const Is = 1e-12, Vt = 0.02585, R = 1000, exact = (ve) => (Vt / R) * lambertWln(Math.log(Is * R / Vt) + (ve + Is * R) / Vt) - Is;
  for (const method of ['auto', 'rk4']) {
    const m = BQ.examples.list().find((e) => e.id === 'diode').build(), c = BQ.engine.compile(m, { tEnd: 0.04 });
    ok('diode (' + method + '): one loop of one unknown, solved, nothing refused', c.errors.length === 0 && c.loops.length === 1 && c.loops[0].unknowns === 1 && c.loops[0].blocks.length === 3, [c.errors, c.loops.length]);
    const r = BQ.engine.simulate(c.sys, { tEnd: 0.04, method, h: 2e-5 }), Y = (nm) => r.Y[c.sys.signals.find((q) => q.name === nm).idx], ve = Y('ve'), vd = Y('vd'), i = Y('i'), vR = Y('vR');
    let wi = 0, wk = 0, wr = 0, imax = 0, vdmax = 0, imin = 0;
    for (let k = 0; k < r.t.length; k++) { const ie = exact(ve[k]); wi = Math.max(wi, Math.abs(i[k] - ie) / (Math.abs(ie) + 1e-9)); wk = Math.max(wk, Math.abs(ve[k] - vd[k] - vR[k])); wr = Math.max(wr, Math.abs(vR[k] - R * i[k])); imax = Math.max(imax, i[k]); imin = Math.min(imin, i[k]); vdmax = Math.max(vdmax, vd[k]); }
    ok('diode (' + method + '): the current is the exact one at every sample (relative error < 10⁻⁸)', !r.error && wi < 1e-8, [r.error, wi]);
    ok('diode (' + method + '): ve = vd + vR and vR = R·i hold at every sample', wk < 1e-12 && wr < 1e-12, [wk, wr]);
    ok('diode (' + method + '): 4.43 mA and 0.574 V at the peak, −1 pA when blocked', Math.abs(imax - 4.4259e-3) < 2e-7 && Math.abs(vdmax - 0.57415) < 2e-5 && Math.abs(imin + 1e-12) < 1e-15, [imax, vdmax, imin]);
    ok('diode (' + method + '): a few iterations per solution', r.stats.loopIters / r.stats.loopSolves < 6, r.stats.loopIters / r.stats.loopSolves);
  }
  // a source of 50 V and of 0.2 V: same loop, same accuracy
  for (const Vm of ['50', '0.2']) {
    const m = BQ.examples.list().find((e) => e.id === 'diode').build(); m.params = m.params.replace('Vm = 5 [V]', 'Vm = ' + Vm + ' [V]');
    const c = BQ.engine.compile(m, { tEnd: 0.04 }), r = BQ.engine.simulate(c.sys, { tEnd: 0.04, method: 'auto' }), ve = r.Y[c.sys.signals.find((q) => q.name === 've').idx], i = r.Y[c.sys.signals.find((q) => q.name === 'i').idx];
    let wi = 0, vmax = 0; for (let k = 0; k < r.t.length; k++) { const ie = exact(ve[k]); wi = Math.max(wi, Math.abs(i[k] - ie) / (Math.abs(ie) + 1e-9)); vmax = Math.max(vmax, ve[k]); }
    ok('diode with a source of ' + Vm + ' V: exact too', !r.error && Math.abs(vmax - +Vm) < 1e-9 && wi < 1e-8, [r.error, vmax, wi]);
  }
}
// « Si / Sinon »: the tank against its exact solution; the mass between its stops against a small-step Runge-Kutta
{
  BQ.lang = 'fr';
  const go = (id, par) => { const m = BQ.examples.list().find((e) => e.id === id).build(); for (const [x, y] of par || []) { ok(id + ': « ' + x + ' » is in its parameters', m.params.includes(x)); m.params = m.params.replace(x, y); } const T = +m.sim.tEnd, c = BQ.engine.compile(m, { tEnd: T }), r = BQ.engine.simulate(c.sys, { tEnd: T, method: 'auto' }), Y = (nm) => r.Y[c.sys.signals.find((q) => q.name === nm).idx]; return { r, Y, at: (nm, t) => Y(nm)[r.t.findIndex((q) => q >= t - 1e-9)] }; };
  const a = go('tropplein'), h5 = 0.8 + 0.1 * (1 - Math.exp(-12));
  const want = (t) => (t < 200 ? 0.004 * t : t < 500 ? 0.8 + 0.1 * (1 - Math.exp(-(t - 200) / 25)) : 0.8 + (h5 - 0.8) * Math.exp(-(t - 500) / 25));
  { let e = 0; a.r.t.forEach((t, i) => { e = Math.max(e, Math.abs(a.Y('h')[i] - want(t))); }); ok('tank with an overflow: the exact level, to a tenth of a millimetre', e < 1e-4, e); }
  ok('… 1.2 m aimed at with a narrow drain; never full with a high overflow', Math.abs(go('tropplein', [['K   = 0.02', 'K   = 0.005']]).at('h', 500) - (0.8 + 0.4 * (1 - Math.exp(-3)))) < 1e-4 && go('tropplein', [['h_m = 0.8', 'h_m = 2.5']]).Y('q_s').every((v) => v === 0));
  const b = go('butees'), F = (x) => 20 * x + (x > 0.1 ? 5000 * (x - 0.1) : x < -0.1 ? 5000 * (x + 0.1) : 0), f = (x, v) => -0.6 * v - F(x), dt = 1e-4;
  let x = 0, v = 1, w = 0, j = 0;
  for (let k = 0; k <= 5e4; k++) { const t = k * dt; while (j < b.r.t.length && b.r.t[j] <= t + 1e-9) { if (Math.abs(b.r.t[j] - t) < 1e-9) w = Math.max(w, Math.abs(b.Y('x')[j] - x)); j++; }
    const k1 = f(x, v), k2 = f(x + dt / 2 * v, v + dt / 2 * k1), k3 = f(x + dt / 2 * (v + dt / 2 * k1), v + dt / 2 * k2), k4 = f(x + dt * (v + dt / 2 * k2), v + dt * k3); x += dt * v + dt * dt / 6 * (k1 + k2 + k3); v += dt / 6 * (k1 + 2 * k2 + 2 * k3 + k4); }
  const X = b.Y('x'), last = [...b.r.t].filter((t, i) => Math.abs(X[i]) > 0.1).pop();
  ok('mass between two stops: the position of the reference', w < 1e-4, w);
  ok('… it hits both stops, going past them by about 1 cm, then no more', Math.max(...X) > 0.105 && Math.max(...X) < 0.112 && Math.min(...X) < -0.105 && last > 1 && last < 3, [Math.max(...X), Math.min(...X), last]);
  { const s = Math.max(...go('butees', [['k_b = 5000', 'k_b = 400']]).Y('x')); ok('… soft stops are squeezed by several centimetres', s > 0.13 && s < 0.14, s); }
  ok('… launched slowly it touches neither', go('butees', [['v0  = 1 ', 'v0  = 0.4 ']]).Y('x').every((q) => Math.abs(q) < 0.1));
}
// instantaneous collisions: the speeds, the momentum and the energy are those of the textbook; the count of the
// collisions against a wall is known (1, 100, 10000 times heavier: 3, 31, 314)
{
  BQ.lang = 'fr';
  const go = (id, par, T) => { const m = BQ.examples.list().find((e) => e.id === id).build(); for (const [x, y] of par || []) { ok(id + ': « ' + x + ' » is in its parameters', m.params.includes(x)); m.params = m.params.replace(x, y); } T = T || +m.sim.tEnd; const c = BQ.engine.compile(m, { tEnd: T }), r = BQ.engine.simulate(c.sys, { tEnd: T, method: 'auto' }), Y = (nm) => r.Y[c.sys.signals.find((q) => q.name === nm).idx]; return { r, Y, end: (nm) => Y(nm)[r.t.length - 1] }; };
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  for (const [par, a, b, t] of [[[], -1, 1, 0.5], [[['m2  = 3', 'm2  = 1']], 0, 2, 0.5], [[['C_r = 1', 'C_r = 0']], 0.5, 0.5, 0.5], [[['V2  = 0', 'V2  = -1']], -2.5, 0.5, 1 / 3]]) {
    const q = go('choc', par); ok('two masses ' + JSON.stringify(par) + ': v1 = ' + a + ', v2 = ' + b, near(q.end('v1'), a) && near(q.end('v2'), b) && near(q.r.events[0].t, t), [q.end('v1'), q.end('v2'), q.r.events]);
  }
  for (const [M, N, T] of [[1, 3, 4], [16, 12, 4], [100, 31, 4], [10000, 314, 10]]) {
    const q = go('chocmur', M === 16 ? [] : [['m1  = 16', 'm1  = ' + M]], T), E = (M * q.end('v1') ** 2 + q.end('v2') ** 2) / M;
    ok(M + ' times heavier: ' + N + ' collisions, the energy kept, no mass through the other or the wall', !q.r.error && q.end('N') === N && near(E, 1) && q.Y('x1').every((x, i) => x <= q.Y('x2')[i] + 1e-9) && q.Y('x2').every((x) => x <= 2 + 1e-9), [q.end('N'), E, q.r.error]);
  }
}
// the example of the subsystems: two boxes share their interior, the third has its own; each has its values
{
  BQ.lang = 'es';
  const go = (edit) => {
    const m = BQ.examples.list().find((e) => e.id === 'cascade').build(); if (edit) edit(m);
    const pm = BQ.params.build(m.params), F = BQ.sub.flat(m, pm.vals, pm.defs), c = BQ.engine.compile(F, { pm, tEnd: 20000 }), r = BQ.engine.simulate(c.sys, { tEnd: 20000, method: 'auto' });
    return { m, h: m.plots[0].sigs.map((k) => { const Y = r.Y[c.sys.signals.find((s) => s.block + ':' + s.k === k).idx]; return Y[Y.length - 1]; }) };
  };
  const near = (a, b) => Math.abs(a - b) < 1e-3, level = (a) => (0.002 / a) ** 2 / 19.62, a = go(), two = (h) => 4e-4 * (Math.sqrt(19.62 * h) + Math.sqrt(19.62 * (h - 0.5)));
  ok('cascade: the links', JSON.stringify(BQ.sub.within(a.m, () => a.m.blocks.filter((b) => b.type === 'sub').map((b) => BQ.sub.linked(b)))) === '[true,true,false]');
  ok('cascade: the levels settle where what enters leaves', near(a.h[0], level(5e-4)) && near(a.h[1], level(6e-4)) && near(two(a.h[2]) * 1000, 2), a.h);
  const b = go((m) => { m.defs.d1.blocks.find((q) => q.name === 'qs' && q.type === 'fn').p.f = '0.6*a*sqrt(2*g*max(u, 0))'; });
  ok('cascade: one change inside, both linked tanks follow, the third does not (what its first note says)', near(b.h[0], level(3e-4)) && near(b.h[1], level(3.6e-4)) && near(b.h[2], a.h[2]), b.h);
}
// the buck converter: every signal has a name, 5 V whatever the input, and the load that halves at 18 ms
{
  BQ.lang = 'fr';
  const m = BQ.examples.list().find((e) => e.id === 'buck').build(), pm = BQ.params.build(m.params), c = BQ.engine.compile(BQ.sub.flat(m, pm.vals, pm.defs), { pm, tEnd: 0.02 }), r = BQ.engine.simulate(c.sys, { tEnd: 0.02, method: 'auto', dt: 5e-7 });
  const Y = (n) => r.Y[c.sys.signals.find((s) => s.name === n).idx], over = (n, a, b) => { const y = Y(n).filter((v, i) => r.t[i] >= a && r.t[i] < b); return { min: Math.min(...y), max: Math.max(...y), mean: y.reduce((p, q) => p + q, 0) / y.length }; };
  ok('buck: every block of the diagram has a name, and the box gives d', m.blocks.every((b) => b.name) && Object.values(m.defs)[0].blocks.find((b) => b.type === 'outp').name === 'd');
  for (const t of [4, 8, 12, 16, 18, 20]) { const q = over('v_o', (t - 0.3) * 1e-3, t * 1e-3); ok('buck: 5 V in steady state just before ' + t + ' ms', Math.abs(q.mean - 5) < 5e-3 && q.max - q.min < 0.02, q); }
  const a = over('i_o', 17.5e-3, 17.99e-3), b = over('i_o', 19.5e-3, 20e-3), dip = over('v_o', 18e-3, 18.5e-3);
  ok('buck: the load goes from 2 to 4 A, and the output drops by about 0.12 V', Math.abs(a.mean - 2) < 2e-3 && Math.abs(b.mean - 4) < 2e-3 && Math.abs(dip.min - 4.875) < 0.01, [a, b, dip]);
}
// the topics of the window of examples: every example in one topic, and only one
{
  const keys = BQ.examples.topics.flatMap((q) => q.keys), ids = BQ.examples.list().map((e) => e.id);
  ok('every example is in one topic, and only one; no topic names an example that does not exist', keys.length === ids.length && new Set(keys).size === keys.length && ids.every((i) => keys.includes(i)), [ids.filter((i) => !keys.includes(i)), keys.filter((k) => !ids.includes(k))]);
  ok('no topic is almost empty', BQ.examples.topics.every((q) => q.keys.length >= 3), BQ.examples.topics.map((q) => q.keys.length));
}
// the examples by topic, against what is known of each system
{
  BQ.lang = 'fr';
  const sim = (id, edit, tEnd) => { const m = BQ.examples.list().find((e) => e.id === id).build(); if (edit) m.params = edit(m.params); const tE = tEnd || +m.sim.tEnd, c = BQ.engine.compile(m, { tEnd: tE }), r = BQ.engine.simulate(c.sys, { tEnd: tE, method: 'auto' }), y = (nm) => r.Y[c.sys.signals.find((s) => s.name === nm).idx]; return { r, y, end: (nm) => y(nm)[r.t.length - 1], at: (nm, t) => y(nm)[Math.round(t / r.dt)] }; };
  const worst = (q, nm, f) => q.r.t.reduce((e, t, i) => Math.max(e, Math.abs(q.y(nm)[i] - f(t))), 0);
  let q = sim('cafe');
  ok('coffee: T = 25 + 60·exp(−t/τ), τ = 0.15·4180/0.5 = 1254 s', worst(q, 'T', (t) => 25 + 60 * Math.exp(-t / 1254)) < 1e-4, worst(q, 'T', (t) => 25 + 60 * Math.exp(-t / 1254)));
  q = sim('maison', (p) => p.replace('ΔT = 5 [K]', 'ΔT = 0 [K]'), 48 * 3600 * 0.999);
  { // steady state with the heating on and no day: two linear balances
    const G = 400 * 150 / 550, Ta = 10 + 3000 / (60 + G), Tw = (400 * Ta + 150 * 10) / 550, tau = 2e7 / 150; ok('house, heating on, no day and night: the air is on its way to ' + Ta.toFixed(1) + ' °C, the walls to ' + Tw.toFixed(1), q.end('Ta') < Ta && q.end('Tw') < Tw && q.end('Ta') > Ta - 4 && q.end('Ta') > q.end('Tw') && tau > 1e5, [q.end('Ta'), q.end('Tw')]);
    const L = sim('maison', (p) => p.replace('ΔT = 5 [K]', 'ΔT = 0 [K]').replace('j  = 24 [h]', 'j  = 2400 [h]'), 3e6); ok('… and it gets there if it stays on', Math.abs(L.end('Ta') - Ta) < 1e-3 && Math.abs(L.end('Tw') - Tw) < 1e-3, [L.end('Ta'), Ta, L.end('Tw'), Tw]); }
  q = sim('reservoir');
  { const k = 5e-4 / 0.5 * Math.sqrt(2 * 9.81), t0 = 2 / k; ok('tank: √h falls in a straight line, empty at t = ' + t0.toFixed(0) + ' s', q.r.t.every((t, i) => t > 599 || Math.abs(q.y('h')[i] - Math.pow(Math.max(0, 1 - k * t / 2), 2)) < 1e-5), [t0]); const h = Math.pow(1.5e-3 / 5e-4, 2) / (2 * 9.81); ok('… then the balance qs = qe, h = ' + h.toFixed(4) + ' m', Math.abs(q.end('h') - h) < 1e-4, [q.end('h'), h]); }
  q = sim('communicants');
  ok('communicating vessels: the volume stays the same, Δh = 0.8·exp(−t/τ) with τ = 133.3 s', q.r.t.every((t, i) => Math.abs(0.2 * q.y('h1')[i] + 0.4 * q.y('h2')[i] - 0.28) < 1e-9) && worst(q, 'Δh', (t) => 0.8 * Math.exp(-t * 1e-3 * 7.5)) < 1e-5, worst(q, 'Δh', (t) => 0.8 * Math.exp(-t * 1e-3 * 7.5)));
  q = sim('niveau');
  { const h = q.end('h'); ok('level: the pump runs flat out first, then the level stops below the set point, where Kp·(1 − h) = a·√(2·g·h)', Math.max(...q.y('qe')) === 0.004 && Math.abs(0.02 * (1 - h) - 5e-4 * Math.sqrt(2 * 9.81 * h)) < 1e-6 && h > 0.85 && h < 0.95, h); }
  q = sim('passebas');
  { const g = (f) => 1 / Math.hypot(1, f / 5), ph = (f) => Math.atan(f / 5), e = q.r.t.reduce((m, t, i) => (t < 0.5 ? m : Math.max(m, Math.abs(q.y('sortie')[i] - g(1) * Math.sin(2 * Math.PI * t - ph(1)) - 0.3 * g(50) * Math.sin(100 * Math.PI * t - ph(50))))), 0); ok('low-pass filter: the slow sine kept at 98 %, the 50 Hz one divided by ten, at every sample', e < 1e-4 && Math.abs(1 / g(50) - 10) < 0.1, e); }
  q = sim('passebas2');
  { const w = 20 * Math.PI, z = 1 / 1.4, wd = w * Math.sqrt(1 - z * z), e = worst(q, 'sortie', (t) => { const a = t - 0.05; return a <= 0 ? 0 : 1 - Math.exp(-z * w * a) * (Math.cos(wd * a) + z * w / wd * Math.sin(wd * a)); }); ok('second-order filter: the known step response for Q = 0.7', e < 1e-4, e); }
  q = sim('passebande'); let q3 = sim('passebande', (p) => p.replace('f0 = 10 [Hz]', 'f0 = 30 [Hz]'));
  { const amp = (z) => { let m = 0; for (let i = Math.round(1.3 / z.r.dt); i < z.r.t.length; i++) m = Math.max(m, Math.abs(z.y('sortie')[i])); return m; }; ok('band-pass filter: the fundamental 4/π, and at 30 Hz the third harmonic, about 4/(3π)', Math.abs(amp(q) - 4 / Math.PI) < 0.03 && Math.abs(amp(q3) - 4 / (3 * Math.PI)) < 0.07, [amp(q), amp(q3)]); }
  q = sim('pi'); const p0 = sim('pi', (p) => p.replace('Ki = 1 [1/s]', 'Ki = 0 [1/s]'));
  ok('PI: no error left before and after the disturbance; P alone leaves 1/3, then 1/2', Math.abs(q.at('e', 14.9)) < 2e-3 && Math.abs(q.end('e')) < 2e-3 && Math.abs(p0.at('e', 14.9) - 1 / 3) < 1e-4 && Math.abs(p0.end('e') - 0.5) < 1e-4, [q.at('e', 14.9), q.end('e'), p0.at('e', 14.9), p0.end('e')]);
  q = sim('proies');
  { const V = (x, y) => 0.02 * x - 0.5 * Math.log(x) + 0.1 * y - Math.log(y), v0 = V(40, 9); ok('prey and predators: d·x − c·ln x + b·y − a·ln y stays constant', q.r.t.every((t, i) => Math.abs(V(q.y('x')[i], q.y('y')[i]) - v0) < 1e-5)); }
}
// texts: three languages for every key, same placeholders; every key used by the code exists
const K = BQ.i18n.K;
for (const k in K) {
  ok('i18n ' + k + ' has 3 languages', Array.isArray(K[k]) && K[k].length === 3 && K[k].every((s) => typeof s === 'string' && s.length > 0));
  const ph = (s) => (s.match(/\{\d\}/g) || []).sort().join('');
  ok('i18n ' + k + ' placeholders', ph(K[k][0]) === ph(K[k][1]) && ph(K[k][0]) === ph(K[k][2]), K[k]);
}
const used = new Set();
for (const f of ['app', 'editor', 'panel', 'bloc', 'plots', 'textedit']) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
  // every string literal inside a call t( … ), including both branches of a condition
  const re = /\bt\(/g; let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1, s = '';
    while (i < src.length && depth > 0) { const ch = src[i]; if (ch === '(') depth++; else if (ch === ')') depth--; if (depth > 0) s += ch; i++; }
    for (const q of s.matchAll(/'([a-zA-Z0-9]+(?:_[A-Za-z0-9]+)*_?)'\s*(\+)?/g)) { if (q[2] || q[1].endsWith('_')) used.add(q[1] + '*'); else if (q[1].includes('_') || K[q[1]]) used.add(q[1]); }
  }
}
const D = BQ.blocks.DEFS, fam = {
  'rv_ex*': ['0', '1', '2', 's'], 'bt_*': Object.keys(D), 'bd_*': Object.keys(D).filter((x) => x !== 'src'), 'src_*': BQ.blocks.SRC_KINDS, 'env_*': BQ.blocks.ENV_Q, 'srcd_*': BQ.blocks.SRC_KINDS, 'fam_*': BQ.blocks.FAMILIES,
  'tab_*': ['bloc', 'params', 'plots', 'sim'], 'style_*': ['temporel', 'laplace', 'din'], 'theme_*': ['light', 'sepia', 'blue', 'gray'], 'meth_*': ['auto', 'rk4', 'euler'], 'dom_*': ['all'].concat(BQ.units.DOMAINS),
  'sf_*': [...new Set(Object.values(BQ.blocks.SRC_FIELDS).flat().map((x) => x[0]).filter((x) => x !== 'fT'))].concat(['f', 'T', 'file', 'tcol', 'vcol', 'how']),
  'fs_*': ['empty', 'notable', 'toobig'], 'fs_u_*': Object.keys(BQ.filesrc.UNITS),
  'dock_*': ['bottom', 'side'],
  'wu_*': ['off', 'block', 'si'],
  'ai_for_*': ['new', 'mine'],
  'ext_*': BQ.examples.topics.map((q) => q.id),
  'fx_*': ['sqrt', 'abs', 'sign', 'exp', 'ln', 'log10', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'min', 'max', 'mod', 'floor', 'ceil', 'round', 'step', 'ramp', 'u', 'un', 't', 'arith', 'pow', 'par', 'cmp', 'logic', 'pi', 'e', 'eps', 'ex1', 'ex2', 'ex3', 'ex4', 'ex5', 'g_var', 'g_op', 'g_const', 'g_fn', 'g_ex'],
  'sh_*': ['steps', 'events', 'loops', 'methods', 'dt', 'auto', 'rk4', 'euler', 'auto_pro', 'rk4_pro', 'euler_pro', 'auto_con', 'rk4_con', 'euler_con'],
  'errs_*': ['undef', 'cycle', 'dup', 'unit', 'novalue', 'comma', 'syntax'],
  'err_run_*': ['nan', 'diverge', 'toomany', 'stepsmall', 'sameval', 'chatter', 'toomanyev', 'evloop', 'algsing', 'algconv'],
  'warn_run_*': ['coarse', 'unsure', 'algsens'],
  'st_w_*': ['coarse', 'unsure', 'algsens'],
  'ssq_w_*': ['product', 'division', 'power', 'function', 'logic', 'time', 'affine', 'matrix', 'noinput', 'errors'],
  'err_*': ['char', 'incomplete', 'paren', 'bracket', 'unexpected', 'div0', 'matmul', 'matsize', 'matop', 'fn', 'arity', 'fnmat', 'domain', 'matnest', 'matempty', 'matrow', 'syntax', 'matrun', 'dimsum', 'dimexp', 'dimargs', 'dimfn',
    'namedigit', 'name', 'line', 'reserved', 'novalue', 'bracketextra', 'unitbracket', 'afterunit', 'comma', 'unitnobracket', 'cycle', 'undef', 'undefsug', 'duplicate', 'tparam', 'unitempty', 'unitunknown', 'unitmismatch', 'lookalike',
    'period', 'duty', 'trise', 'tfall', 'tflat', 'tperiod', 'order', 'fsfc', 'fricint', 'tablefmt', 'tabledup', 'needscalar', 'ssname', 'ssdup', 'ssline', 'ssnostate', 'ssempty', 'ssloop', 'ssabc', 'sssize', 'unconnected', 'algloop', 'algloop_jump', 'algloop_smp', 'algloop_der', 'empty', 'internal'],
};
for (const u of used) {
  if (u.endsWith('*')) { ok('i18n family ' + u + ' is known to the test', !!fam[u], u); for (const x of fam[u] || []) ok('i18n ' + u.slice(0, -1) + x, !!K[u.slice(0, -1) + x]); }
  else ok('i18n key ' + u, !!K[u]);
}
// every error code that the engine can produce has its message
for (const f of ['expr', 'params', 'filesrc', 'blocks', 'engine']) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
  for (const q of src.matchAll(/(?:\berr|fail|warn|bad)\((?:'[A-Za-z0-9]+', )?'([a-z0-9]+)'|code: '([a-zA-Z0-9]+)'/g)) { const code = q[1] || q[2]; ok('message for error ' + code + ' (' + f + ')', !!K['err_' + code] || !!K['err_run_' + code] || !!K['warn_run_' + code], code); }
}
console.log(fails ? fails + ' FAILED of ' + count : 'examples and texts: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
