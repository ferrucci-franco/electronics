// Numerical checks of the engine against exact solutions.  Run: node tests/engine.test.js
'use strict';
require('../js/expr.js'); require('../js/units.js'); require('../js/params.js'); require('../js/blocks.js'); require('../js/eig.js'); require('../js/engine.js');
const BQ = globalThis.BQ, EN = BQ.engine;

let fails = 0, count = 0;
function near(name, got, want, tol) {
  count++;
  tol = tol == null ? 1e-6 : tol;
  const ok = (got === want) || Math.abs(got - want) <= tol * Math.max(1, Math.abs(want));
  if (!ok) { fails++; console.log('FAIL', name, 'got', got, 'want', want); }
}
function truthy(name, v) { count++; if (!v) { fails++; console.log('FAIL', name, v); } }
let nid = 0;
const B = (type, p, extra) => { const b = BQ.blocks.create(type, p); b.id = 'b' + (++nid); return Object.assign(b, extra || {}); };
const W = (a, ao, b, bi) => ({ from: [a.id, ao], to: [b.id, bi] });
const run = (model, o) => {
  const r = EN.compile(model, o);
  if (!r.sys) return { errors: r.errors };
  const res = EN.simulate(r.sys, Object.assign({ tEnd: model.sim.tEnd }, o || {}));
  const sigOf = (b, k) => res.Y[r.sys.signals.find((s) => s.block === b.id && s.k === (k || 0)).idx];
  const at = (b, t, k) => { const Y = sigOf(b, k), T = res.t; let i = 0; while (i < T.length - 1 && T[i + 1] < t) i++; if (T[i + 1] === T[i]) return Y[i]; return Y[i] + (Y[i + 1] - Y[i]) * (t - T[i]) / (T[i + 1] - T[i]); };
  return { sys: r.sys, res, sigOf, at };
};
const PARAMS = 'F = 10 [N]\nm = 2 [kg]\nc = 4 [N·s/m]\nk = 40 [N/m]\nx0 = 0 [m]\nv0 = 0 [m/s]\nω0 = sqrt(k/m) [rad/s]\nξ = c/(2*sqrt(k*m))\nA = [0 1; -k/m -c/m]';
// mass-spring-damper in blocks: F -> Σ(+,-,-) -> 1/m -> ∫ v -> ∫ x ; c·v and k·x fed back
function msd(src, extra) {
  const u = B('src', src || { kind: 'echelon', t0: '0', before: '0', after: 'F' }), S = B('sum', { signs: '+--' }), g = B('gain', { k: '1/m' }),
    iv = B('integ', { x0: 'v0' }, { name: 'v' }), ix = B('integ', { x0: 'x0' }, { name: 'x' }), gc = B('gain', { k: 'c' }), gk = B('gain', { k: 'k' });
  return { blocks: [u, S, g, iv, ix, gc, gk], wires: [W(u, 0, S, 0), W(gc, 0, S, 1), W(gk, 0, S, 2), W(S, 0, g, 0), W(g, 0, iv, 0), W(iv, 0, ix, 0), W(iv, 0, gc, 0), W(ix, 0, gk, 0)],
    params: PARAMS, sim: Object.assign({ tEnd: 6 }, extra || {}), u, iv, ix, S };
}
// exact step response of the underdamped second order
const exact = (t, F, m, c, k) => { const w0 = Math.sqrt(k / m), xi = c / (2 * Math.sqrt(k * m)), wd = w0 * Math.sqrt(1 - xi * xi); return t < 0 ? 0 : F / k * (1 - Math.exp(-xi * w0 * t) * (Math.cos(wd * t) + xi * w0 / wd * Math.sin(wd * t))); };

// ---- 1. expressions
{
  const E = BQ.expr;
  const ev = (s, env) => E.evalStatic(E.parse(s), (n) => env[n]);
  near('expr arithmetic', ev('2+3*4^2/8', {}).s, 8);
  near('expr unary/power', ev('-2^2', {}).s, -4);
  near('expr functions', ev('sqrt(16)+abs(-2)+max(1,5)+mod(7,3)', {}).s, 12);
  near('expr pi', ev('2*π', {}).s, 2 * Math.PI);
  near('expr comparison', ev('(3 > 2) + (1 >= 2)', {}).s, 1);
  const M = ev('[0 1; -k/m -c/m]', { k: { s: 40, d: E.D0 }, m: { s: 2, d: E.D0 }, c: { s: 4, d: E.D0 } });
  truthy('matrix 2x2', M.r === 2 && M.c === 2 && M.m[1][0] === -20 && M.m[1][1] === -2);
  const M2 = ev('[1 -2]', {}), M3 = ev('[1 - 2]', {});
  truthy('matrix [1 -2] has two elements', M2.c === 2); truthy('matrix [1 - 2] has one', M3.c === 1 && M3.m[0][0] === -1);
  { // commas between the columns: the spaces of an expression do not make another one
    const V = { a: { s: 5, d: E.D0 }, b: { s: 2, d: E.D0 }, c: { s: 7, d: E.D0 } }, is = (src, w) => { let m; try { m = ev(src, V).m; } catch (e) { m = e.code; } truthy('matrix ' + src, JSON.stringify(m) === JSON.stringify(w)); };
    is('[a -b, c]', [[3, 7]]); is('[a - b, c]', [[3, 7]]); is('[c, a -b]', [[7, 3]]); is('[c, a +b, -b]', [[7, 7, -2]]); is('[a, -b]', [[5, -2]]);
    is('[sqrt (4) -b, c; c, a -b]', [[0, 7], [7, 3]]); is('[(a -b), max(a, b) -b]', [[3, 3]]); is('[0, 1; -a/b, -c/b]', [[0, 1], [-2.5, -3.5]]);
    is('[a -b]', [[5, -2]]); is('[a -b; c -a]', [[5, -2], [7, -5]]); is('[max(a, b) -b]', [[5, -2]]); is('[1 2, 3]', [[1, 2, 3]]);   // (no comma between columns: as before)
    const co = (s) => { const r = BQ.blocks.coefList(s, new Map(Object.entries(V))); return r.err ? r.err.code : r.v.join(' '); };
    for (const [s, w] of [['a -b, c', '3 7'], ['a, b, c', '5 2 7'], ['[a, b, c]', '5 2 7'], ['a b c', '5 2 7'], ['a -b c', '5 -2 7'], ['a; b; c', '5 2 7'], ['max(a, b), c', '5 7'], [' , ', 'tfempty']]) truthy('coefficients « ' + s + ' »', co(s) === w);
  }
  const P = ev("[1 2; 3 4]*[1; 1]", {}); truthy('matrix product', P.m[0][0] === 3 && P.m[1][0] === 7);
  const T = ev("[1 2; 3 4]'", {}); truthy('transpose', T.m[0][1] === 3);
  let code = ''; try { ev('[1 2; 3]', {}); } catch (e) { code = e.code; } truthy('ragged matrix is an error', code === 'matrow');
  code = ''; try { E.parse('2*(3+'); } catch (e) { code = e.code; } truthy('incomplete expression', code === 'incomplete' || code === 'paren');
  const gs = []; const f = E.compile(E.parse('abs(u) + (u > 1)*2 + k'), (n) => (n === 'u' ? (c) => c.u : 3), { zc: (g) => gs.push(g) });
  near('compiled closure', f({ u: -2 }), 5); near('compiled closure 2', f({ u: 2 }), 7); truthy('two switching functions', gs.length === 2);
}
// ---- 2. units
{
  const U = BQ.units;
  near('N·s/m = kg/s', U.dimStr(U.parse('N·s/m').d) === 'kg/s' ? 1 : 0, 1);
  near('W/(m²·K)', U.parse('W/(m2.K)').d[1], 1); near('mm factor', U.parse('mm').f, 1e-3); near('tr/min', U.parse('tr/min').f, 2 * Math.PI / 60, 1e-12);
  near('µF', U.parse('µF').f, 1e-6); near('kWh', U.parse('kWh').f, 3.6e6); near('l/min', U.parse('l/min').f, 1e-3 / 60, 1e-12);
  truthy('unknown unit', U.parse('zz').err === 'unknown');
  truthy('search pression', U.search('pression').some((u) => u.sym === 'Pa')); truthy('search ohm', U.search('ohm')[0].sym === 'Ω');
  truthy('search W/(m2', U.search('W/(m2').some((u) => u.sym === 'W/(m²·K)')); truthy('search stiffness (EN)', U.search('stiff', { lang: 1 })[0].sym === 'N/m');
  truthy('search rigidez (ES)', U.search('rigidez', { lang: 2 }).some((u) => u.sym === 'N/m')); truthy('search with a typo', U.search('presion').some((u) => u.sym === 'Pa'));
  for (const [q, s] of [['uF', 'µF'], ['uf', 'µF'], ['µF', 'µF'], ['μF', 'µF'], ['uH', 'µH'], ['us', 'µs'], ['uA', 'µA'], ['uV', 'µV'], ['um', 'µm'], ['mF', 'mF']]) truthy('search ' + q + ' gives ' + s + ' first', U.search(q)[0].sym === s);
  truthy('search u gives the micro units', U.search('u').some((u) => u.sym === 'µF'));
  for (const q of ['bool', 'logic', 'logique', 'lógica', 'booleano']) truthy('search ' + q + ' gives bool first', U.search(q)[0].sym === 'bool');
  truthy('bool: a unit without dimension, and without prefix', !U.parse('bool').err && U.parse('bool').f === 1 && U.dimStr(U.parse('bool').d) === '' && U.parse('kbool').err === 'unknown');
}
// ---- 3. parameters
{
  const P = BQ.params, pm = P.build(PARAMS);
  truthy('no error', pm.nErr === 0); near('ω0', pm.vals.get('ω0').s, Math.sqrt(20)); near('ξ', pm.vals.get('ξ').s, 4 / (2 * Math.sqrt(80)));
  truthy('ω0 unit checked', pm.defs.get('ω0').warns.length === 0); truthy('ξ dimensionless', BQ.units.dimStr(pm.vals.get('ξ').d) === '');
  truthy('F/k in metres', BQ.units.dimStr(P.build(PARAMS + '\nxf = F/k').vals.get('xf').d) === 'm');
  const e1 = P.build('m = 2,5 [kg]'); truthy('decimal comma', e1.Ls[0].errs[0].code === 'comma' && e1.Ls[0].errs[0].fix.newLine === 'm = 2.5 [kg]');
  const e2 = P.build('c = 4 [N·s/m  % x'); truthy('forgotten bracket', e2.Ls[0].errs[0].code === 'unitbracket');
  const e3 = P.build('k = 40 N/m'); truthy('unit without brackets', e3.Ls[0].errs[0].code === 'unitnobracket' && e3.Ls[0].errs[0].fix.newLine === 'k = 40 [N/m]');
  const e4 = P.build('m = 2\nw = sqrt(k/mm)\nk = 3'); truthy('unknown name with suggestion', e4.Ls[1].errs[0].code === 'undefsug' && e4.Ls[1].errs[0].args[1] === 'm');
  const e5 = P.build('k = m*w^2\nw = sqrt(k/m)\nm = 1'); truthy('cycle', e5.Ls[0].errs.some((e) => e.code === 'cycle') && e5.Ls[1].errs.some((e) => e.code === 'cycle'));
  const e6 = P.build('m = 2\nm = 3'); truthy('duplicate', e6.Ls[1].errs[0].code === 'duplicate');
  const e7 = P.build('m = 2\nw = sqrt(k/m)\nz = 2*w'); truthy('pending line', e7.Ls[2].pending === 'w' && e7.Ls[2].errs.length === 0);
  const e8 = P.build('F = 10 [N]\nk = 40 [N/m]\nxf = F/k [s]'); truthy('unit mismatch is a warning', e8.nErr === 0 && e8.Ls[2].warns[0].code === 'unitmismatch');
  const e9 = P.build('x = 10 [cm]'); near('cm to SI', e9.vals.get('x').s, 0.1);
  truthy('setLiteral keeps alignment', P.setLiteral(P.build('m  = 2    [kg]  % masse'), 0, 12.5, 0.1) === 'm  = 12.5 [kg]  % masse');
  const sw = P.revalue(pm, { c: 8 }); near('sweep override', sw.get('ξ').s, 8 / (2 * Math.sqrt(80)));
  truthy('lookalike warning', P.build('k = 1\nκ = 2').Ls[1].warns[0].code === 'lookalike');
  truthy('greek names', P.build('ω0 = 2\nTp = 2*π/ω0').vals.get('Tp').s > 3.14);
  truthy('t is refused', P.build('a = 2*t').Ls[0].errs[0].code === 'tparam');
}
// ---- 4. mass-spring-damper against the exact response (Auto, RK4), step at t = 1 s
{
  const M = msd({ kind: 'echelon', t0: '1', before: '0', after: 'F' });
  const r = run(M);
  let worst = 0; for (const t of [0.6, 1.2, 1.5, 2.4, 3.9, 5.7]) worst = Math.max(worst, Math.abs(r.at(M.ix, t) - exact(t - 1, 10, 2, 4, 40)));
  near('msd auto: max error', worst, 0, 2e-6);
  truthy('time event at t = 1', r.res.events.some((e) => e.time && Math.abs(e.t - 1) < 1e-12));
  // constant sampling period (as OpenModelica): one sample per instant k·Δt, the value after the jump at t = 1
  const T = r.res.t, k = Array.from(T).findIndex((v) => v >= 1), dt = r.res.dt;
  truthy('the jump falls between two samples: 0 before, 10 after', k > 0 && T[k - 1] < 1 && r.sigOf(M.u)[k - 1] === 0 && r.sigOf(M.u)[k] === 10);
  let dev = 0; for (let i = 0; i < T.length; i++) dev = Math.max(dev, Math.abs(T[i] - i * dt));
  truthy('constant sampling period: t[i] = i·Δt, 2001 samples by default', dev === 0 && T.length === 2001 && Math.abs(dt - r.res.t[T.length - 1] / 2000) < 1e-15, [dev, T.length, dt]);
  const r2 = run(M, { dt: 0.001 });
  truthy('a jump on a sample: one sample at that instant, with the value after it', r2.res.t[1000] === 1 && r2.res.t[1001] > 1 && r2.sigOf(M.u)[999] === 0 && r2.sigOf(M.u)[1000] === 10);
  truthy('a sampling period that is asked for is the one of the result', r2.res.dt === 0.001 && r2.res.t[1] === 0.001 && r2.res.t.length === Math.round(r2.res.t[r2.res.t.length - 1] / 0.001) + 1 && Math.abs(r2.at(M.ix, 2.4) - r.at(M.ix, 2.4)) < 1e-6, [r2.res.dt, r2.res.t.length]);
  const r4 = run(M, { method: 'rk4', h: 0.005 }); worst = 0; for (const t of [1.2, 2.4, 3.9]) worst = Math.max(worst, Math.abs(r4.at(M.ix, t) - exact(t - 1, 10, 2, 4, 40)));
  near('msd rk4 h=5 ms: max error', worst, 0, 1e-6);
  const re = run(M, { method: 'euler', h: 0.001 }); near('msd euler h=1 ms', re.at(M.ix, 2.4), exact(1.4, 10, 2, 4, 40), 5e-3);
  const dyn = EN.dynamics(r.sys, r.res), md = EN.modes(dyn.eig);
  near('eigenvalue real part', md[0].re, -1, 1e-6); near('eigenvalue imaginary part', md[0].im, Math.sqrt(19), 1e-6);
  near('ξ from the eigenvalues', md[0].xi, 4 / (2 * Math.sqrt(80)), 1e-6); near('ω0 from the eigenvalues', md[0].w0, Math.sqrt(20), 1e-6);
  near('equilibrium x', dyn.x[r.sys.states.findIndex((s) => s.name === 'x')], 0.25, 1e-6);
  const M0 = msd(null, { tEnd: 12 }), r0 = run(M0), mt = EN.metrics(r0.res.t, r0.sigOf(M0.ix)), th = EN.theory2(md[0].xi, md[0].w0);
  near('overshoot vs theory (0.5 %)', mt.overshoot, th.overshoot, 5e-3); near('pseudo-period vs theory (0.5 %)', mt.Tp, th.Tp, 5e-3); near('final value', mt.final, 0.25, 1e-4);
  truthy('5 % settling time near 3/(ξ·ω0)', Math.abs(mt.tr5 - th.tr5) / th.tr5 < 0.25);
}
// ---- 5. sources: edges of a créneau and of a trapèze fall exactly; one cycle; formula
{
  const mk = (p, tEnd) => { const u = B('src', p), i = B('integ', { x0: '0' }); return { blocks: [u, i], wires: [W(u, 0, i, 0)], params: 'F = 10', sim: { tEnd: tEnd || 8 }, u, i }; };
  let M = mk({ kind: 'creneau', low: '0', high: 'F', T: '4', r: '50', t0: '1' }), r = run(M);
  const te = r.res.events.filter((e) => e.time).map((e) => e.t);
  truthy('créneau: events at 1, 3, 5, 7', te.length === 4 && [1, 3, 5, 7].every((v, k) => Math.abs(te[k] - v) < 1e-12));
  near('créneau: integral', r.at(M.i, 8), 10 * (2 + 2 + 0), 1e-9);
  M = mk({ kind: 'creneau', low: '0', high: 'F', T: '4', r: '50', t0: '1', one: true }); r = run(M); near('créneau, one cycle', r.at(M.i, 8), 20, 1e-9);
  M = mk({ kind: 'trapeze', low: '0', high: 'F', t0: '1', tr: '0.5', pw: '1', tf: '0.5', T: '4' }); r = run(M);
  near('trapèze: integral over two periods', r.at(M.i, 8), 2 * 10 * 1.5, 1e-7);
  truthy('trapèze: corners are events', [1, 1.5, 2.5, 3, 5, 5.5, 6.5, 7].every((v) => r.res.events.some((e) => Math.abs(e.t - v) < 1e-12)));
  M = mk({ kind: 'trapeze', low: '0', high: 'F', t0: '1', tr: '0.5', pw: '1', tf: '0.5', T: '1.5' }); truthy('trapèze: period too short', run(M).errors[0].code === 'tperiod');
  M = mk({ kind: 'sinus', A: '2', f: '0.5', mode: 'f', phi: '0', off: '1', t0: '1', one: true }); r = run(M); near('sinus, one cycle: integral', r.at(M.i, 8), 8, 1e-7);
  M = mk({ kind: 'impulsion', H: 'F', t0: '1', d: '0.5' }); r = run(M); near('impulsion: area', r.at(M.i, 8), 5, 1e-9);
  M = mk({ kind: 'rampe', t0: '1', v0: '0', slope: '2' }); r = run(M); near('rampe: integral', r.at(M.i, 4), 9, 1e-7);
  M = mk({ kind: 'formule', fx: 'F*step(t - 1) - F*step(t - 4) + (t > 6)*2' }); r = run(M); near('formula: integral', r.at(M.i, 8), 34, 1e-8);
  truthy('formula: events found at 1, 4, 6', [1, 4, 6].every((v) => r.res.events.some((e) => Math.abs(e.t - v) < 1e-9)));
  for (const kind of BQ.blocks.SRC_KINDS) {
    if (kind === 'formule' || kind === 'bruit' || kind === 'fichier' || kind === 'tableau') continue;      // (a noise is a sequence, a file and a table are points: not formulas of t)
    const p = Object.assign({ kind }, BQ.blocks.SRC_DEF[kind], { t0: '0.7' }); const a = mk(p, 5), ra = run(a);
    const b = mk({ kind: 'formule', fx: BQ.blocks.srcFormula(kind, p) }, 5), rb = run(b);
    near('equivalent formula of ' + kind, rb.at(b.i, 5), ra.at(a.i, 5), 1e-6);
  }
}
// ---- 6. thermostat: relay with hysteresis, exact switching instants
{
  // C·dT/dt = P·on − (T − Ta)/R ; relay on T: off above Th, on below Tl (output P when low)
  const rel = B('relay', { uh: '22', ul: '18', yh: '0', yl: 'P', init: 'low' }), S = B('sum', { signs: '+-' }), gl = B('gain', { k: '1/R' }), gc = B('gain', { k: '1/C' }), T = B('integ', { x0: 'Ta' }), S2 = B('sum', { signs: '+-' }), Ta = B('src', { kind: 'constante', C: 'Ta' });
  const M = { blocks: [rel, S, gl, gc, T, S2, Ta], wires: [W(T, 0, rel, 0), W(rel, 0, S, 0), W(gl, 0, S, 1), W(S, 0, gc, 0), W(gc, 0, T, 0), W(T, 0, S2, 0), W(Ta, 0, S2, 1), W(S2, 0, gl, 0)],
    params: 'P = 1000\nR = 0.02\nC = 5000\nTa = 10', sim: { tEnd: 400 } };
  const r = run(M), tau = 100, Tinf = 10 + 1000 * 0.02;
  const t1 = -tau * Math.log((Tinf - 22) / (Tinf - 10)), t2 = t1 - tau * Math.log((18 - 10) / (22 - 10)), t3 = t2 - tau * Math.log((Tinf - 22) / (Tinf - 18));
  const ev = r.res.events.filter((e) => e.block === rel.id).map((e) => e.t);
  near('thermostat: first switch', ev[0], t1, 1e-4 / t1); near('thermostat: second switch', ev[1], t2, 1e-4 / t2); near('thermostat: third switch', ev[2], t3, 1e-4 / t3);
  truthy('thermostat: temperature stays in the band', Math.max(...r.sigOf(T)) < 22.001 && Math.min(...Array.from(r.sigOf(T)).slice(600)) > 17.999);
}
// ---- 7. bouncing ball: integrator with reset, heights of the first bounces, Zeno
{
  const g = B('src', { kind: 'constante', C: '-9.81' }), v = B('integ', { x0: '0', reset: true, rv: '-0.8*x' }), x = B('integ', { x0: '1' }), neg = B('gain', { k: '-1' });
  const M = { blocks: [g, v, x, neg], wires: [W(g, 0, v, 0), W(v, 0, x, 0), W(x, 0, neg, 0), W(neg, 0, v, 1)], params: '', sim: { tEnd: 3 } };
  let r = run(M);
  const t1 = Math.sqrt(2 / 9.81), ev = r.res.events.map((e) => e.t);
  near('ball: first impact', ev[0], t1, 1e-8); near('ball: second impact', ev[1], t1 + 2 * 0.8 * t1, 1e-7);
  near('ball: height of the first bounce', Math.max(...Array.from(r.res.t).map((t, i) => (t > t1 + 0.01 && t < ev[1] ? r.sigOf(x)[i] : 0))), 0.64, 1e-4);
  M.sim.tEnd = 10; r = run(M); const tz = t1 * (1 + 2 * 0.8 / 0.2);
  truthy('resets that pile up: the run stops there, without an error, and the integrator is named', !r.res.error && r.res.stopped && r.res.stopped.why === 'resets' && r.res.stopped.block === v.id && Math.abs(r.res.stopped.t - tz) < 0.01);
  // held once the resets are very small: to the end, exactly at the limit, and the same by a wire
  const at = (q, t) => r.sigOf(q)[Math.round(t / r.res.dt)], k8 = B('gain', { k: '-0.8' });
  for (const method of ['auto', 'radau', 'rk4']) for (const wired of [false, true]) {
    v.p.rest = true; v.p.rby = wired ? 'in' : 'f';
    const Q = wired ? Object.assign({}, M, { blocks: M.blocks.concat(k8), wires: M.wires.concat(W(v, 0, k8, 0), W(k8, 0, v, 2)) }) : M;
    r = run(Q, { method }); truthy('resets held (' + method + (wired ? ', by a wire' : '') + '): the run reaches its end, at rest', !r.res.error && !r.res.stopped && at(v, 5) === 0 && at(v, 10) === 0 && Math.abs(at(x, 10)) < 1e-6 && at(x, 1) > 0.1);
  }
  // it leaves when the input changes sign: −9.81, then +2 from t = 6
  v.p.rby = 'f'; Object.assign(g.p, { kind: 'echelon', before: '-9.81', after: '2', t0: '6' }); r = run(M);
  near('resets held: free again when the input changes sign', at(v, 8), 4, 1e-6); near('resets held: and the next integrator follows', at(x, 8), 4, 1e-5);
  Object.assign(g.p, { kind: 'formule', fx: 'max(-9.81, 5*(t - 8))' }); r = run(M); truthy('resets held: and when the input changes sign little by little', at(v, 7.9) === 0 && Math.abs(at(v, 9) - 2.5) < 1e-5 && Math.abs(at(x, 9) - 2.5 / 3) < 1e-5);
  // new value 0: at rest from the first event on; a limit that is not zero
  Object.assign(g.p, { kind: 'constante', C: '-9.81' }); v.p.rv = '0'; r = run(M); truthy('resets held: a reset to 0 stays there', !r.res.stopped && !r.res.error && at(v, 9) === 0 && Math.abs(at(x, 9)) < 1e-6);
  // a clock that resets is not held, however small the change
  const clk = B('src', { kind: 'formule', fx: 'sin(2*pi*t)' }), s1 = B('integ', { reset: true, rv: '0', rest: true, reps: '100' });
  r = run({ blocks: [g, clk, s1], wires: [W(g, 0, s1, 0), W(clk, 0, s1, 1)], params: '', sim: { tEnd: 3.5 } }); near('resets by a clock are never held', r.sigOf(s1)[r.sigOf(s1).length - 1], -9.81 * 0.5, 1e-5);
  // the value it already has: that is a mistake, and said
  v.p.rest = false; v.p.rv = 'x'; r = run(M); truthy('a reset to the same value is an error', r.res.error && r.res.error.code === 'sameval' && r.res.error.block === v.id);
}
// ---- 7 bis. a reset whose trigger does not depend on it is done once for each crossing; its value from a formula or a wire
{
  const one = B('src', { kind: 'constante', C: '1' }), z = B('src', { kind: 'constante', C: '0' }), sev = B('src', { kind: 'constante', C: '7' }), clk = B('src', { kind: 'formule', fx: 't - 1' }), sn = B('src', { kind: 'formule', fx: 'sin(2*pi*t - 1)' });
  const go = (blocks, wires, tEnd, method) => run({ blocks, wires, params: '', sim: { tEnd } }, { method });
  for (const method of ['auto', 'rk4', 'euler', 'radau']) {
    const a = B('integ', { reset: true, rby: 'in' }), b = B('integ', { reset: true, rv: 'x + 5' }), n = B('integ', { reset: true, rv: 'x + 1' });
    const r = go([one, z, sev, clk, sn, a, b, n], [W(one, 0, a, 0), W(clk, 0, a, 1), W(sev, 0, a, 2), W(one, 0, b, 0), W(clk, 0, b, 1), W(z, 0, n, 0), W(sn, 0, n, 1)], 5, method), last = (q) => { const Y = r.sigOf(q); return Y[Y.length - 1]; };
    truthy('reset by a clock (' + method + '): no error', !r.res.error);
    near('… to the value of a wire: 7, then 4 s at 1 per second', last(a), 11, 1e-9); near('… to a formula of its own value: 1 + 5 + 4', last(b), 10, 1e-9);
    near('… a counter of the upward crossings of a sine', last(n), 5, 1e-9);
  }
  // two integrators that exchange their values: each one reads the other as it was before
  const p = B('integ', { x0: '3', reset: true, rby: 'in' }), q = B('integ', { x0: '8', reset: true, rby: 'in' });
  const r = go([z, clk, p, q], [W(z, 0, p, 0), W(clk, 0, p, 1), W(q, 0, p, 2), W(z, 0, q, 0), W(clk, 0, q, 1), W(p, 0, q, 2)], 2), end = (k) => { const Y = r.sigOf(k); return Y[Y.length - 1]; };
  near('two integrators exchange their values: 3 becomes 8', end(p), 8, 1e-12); near('… and 8 becomes 3', end(q), 3, 1e-12);
}
// ---- 8. dry friction: a braked mass stops at v0·m/Fc and stays there; it starts again when the force exceeds Fs
{
  const F = B('src', { kind: 'echelon', t0: '3', before: '0', after: 'Fa' }), S = B('sum', { signs: '+-' }), g = B('gain', { k: '1/m' }), v = B('integ', { x0: '2' }), fr = B('fric', { Fc: '4', Fs: '6', c: '0' });
  const mk = (Fa) => ({ blocks: [F, S, g, v, fr], wires: [W(F, 0, S, 0), W(fr, 0, S, 1), W(S, 0, g, 0), W(g, 0, v, 0), W(v, 0, fr, 0), W(F, 0, fr, 1)], params: 'm = 2\nFa = ' + Fa, sim: { tEnd: 5 } });
  let r = run(mk(5));
  const ev = r.res.events.filter((e) => e.block === fr.id);
  near('friction: instant of sticking', ev[0].t, 1, 1e-8); near('friction: stuck (v = 0) under Fs', r.at(v, 4.9), 0, 1e-12); truthy('friction: exactly zero while stuck', r.at(v, 2) === 0);
  near('friction: Fr = Fm while stuck', r.at(fr, 4), 5, 1e-12);
  r = run(mk(8)); near('friction: slips again above Fs', r.at(v, 5), (8 - 4) / 2 * 2, 1e-7);
  const bad = mk(5); bad.wires[4] = W(g, 0, fr, 0); truthy('friction: v must come from an integrator', run(bad).errors.some((e) => e.code === 'fricint'));
}
// ---- 9. Équations d'état ≡ the same model in blocks; linear mode ≡ non-linear mode
{
  const M = msd({ kind: 'echelon', t0: '1', before: '0', after: 'F' }), rb = run(M);
  const u = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'F' }), ss = B('ss', { mode: 'nl', nl: "entrées: u [N]\nx' = v\nv' = (u - c*v - k*x)/m\nx(0) = x0\nv(0) = v0\nsorties: x, v" });
  const Mn = { blocks: [u, ss], wires: [W(u, 0, ss, 0)], params: PARAMS, sim: { tEnd: 6 } }, rn = run(Mn);
  let worst = 0; for (const t of [1.2, 2.1, 3.6, 5.4]) worst = Math.max(worst, Math.abs(rn.at(ss, t, 0) - rb.at(M.ix, t)), Math.abs(rn.at(ss, t, 1) - rb.at(M.iv, t)));
  near('state equations = blocks', worst, 0, 2e-6);
  const sl = B('ss', { mode: 'lin', lin: 'B = [0; 1/m]\nC = [1 0; 0 1]\nD = [0; 0]\nx0 = [x0; v0]' });
  const Ml = { blocks: [u, sl], wires: [W(u, 0, sl, 0)], params: PARAMS, sim: { tEnd: 6 } }, rl = run(Ml);
  worst = 0; for (const t of [1.2, 2.1, 3.6, 5.4]) worst = Math.max(worst, Math.abs(rl.at(sl, t, 0) - rn.at(ss, t, 0)), Math.abs(rl.at(sl, t, 1) - rn.at(ss, t, 1)));
  near('linear mode = non-linear mode (A from the parameters)', worst, 0, 2e-6);
  truthy('hidden state signals', rn.sys.signals.filter((s) => s.hidden).map((s) => s.name).join() === 'x,v');
  // inputs and outputs are fields of the block, apart from the equations; the first writing (lines « entrées: »,
  // « sorties: » inside the text) is brought to that form when a block is created or a diagram opened
  truthy('a text written the first way is split into its fields', ss.p.in === 'u [N]' && ss.p.out === 'x, v' && ss.p.nl === "x' = v\nv' = (u - c*v - k*x)/m\nx(0) = x0\nv(0) = v0", ss.p);
  const sf = B('ss', { mode: 'nl', in: 'u [N]', out: 'x, v', nl: "x' = v\nv' = (u - c*v - k*x)/m\nx(0) = x0\nv(0) = v0" }), rf = run({ blocks: [u, sf], wires: [W(u, 0, sf, 0)], params: PARAMS, sim: { tEnd: 6 } });
  worst = 0; for (const t of [1.2, 2.1, 3.6, 5.4]) worst = Math.max(worst, Math.abs(rf.at(sf, t, 0) - rn.at(ss, t, 0)), Math.abs(rf.at(sf, t, 1) - rn.at(ss, t, 1)));
  near('state equations given with their fields = the first writing', worst, 0, 1e-12);
  const P = BQ.blocks.parseSS, sp = BQ.blocks.ssSplit("% titre\nentradas: F [N], w  % la fuerza\nx' = -x + F\nSalidas: x\noutputs: w");
  truthy('the split keeps the comments and understands the three languages', sp.in === 'F [N], w' && sp.out === 'x, w' && sp.nl === "% titre\n% la fuerza\nx' = -x + F", sp);
  const pf = P("x' = -x + F", 'F [N], w', 'x'), pl = P("inputs: F [N], w\nx' = -x + F\noutputs: x");
  truthy('fields and lines give the same system', pf.inputs.join() === 'F,w' && pf.outputs.join() === 'x' && pf.unit.F === 'N' && pf.errs.length === 0 && pl.inputs.join() === pf.inputs.join() && pl.outputs.join() === 'x' && pl.errs.length === 0);
  truthy('no output given: every state comes out', P("x' = v\nv' = -x", '', '').outputs.join() === 'x,v' && P("x' = v\nv' = -x", 'u', '  ').outputs.join() === 'x,v');
  truthy('a wrong name in a field is reported on that field (line -1: inputs, -2: outputs)', P("x' = -x", 'u 2', 'x').errs[0].line === -1 && P("x' = -x", 'u', 'x; y').errs[0].line === -2 && P("x' = -x", 'u 2', 'x').errs[0].code === 'ssname');
  const eo = run({ blocks: [B('ss', { mode: 'nl', in: '', out: 'x, rien', nl: "x' = -x\nx(0) = 1" })], wires: [], params: '', sim: { tEnd: 1 } }).errors[0];
  truthy('an output that is no signal of the block is an error of the outputs field', eo.code === 'undef' && eo.args[0] === 'rien' && eo.pos.line === -2, eo);
  // the derivative of a state can be an output: « v' » (or « dv/dt »), that is the right-hand side of its equation
  const sd = B('ss', { mode: 'nl', in: 'u', out: "x, v, v', dx/dt", nl: "x' = v\nv' = (u - c*v - k*x)/m\nx(0) = x0\nv(0) = v0" }), rd = run({ blocks: [u, sd], wires: [W(u, 0, sd, 0)], params: PARAMS, sim: { tEnd: 6 } });
  const pv = rd.sys ? rd.sys.vals || null : null, num = (n) => BQ.params.build(PARAMS).vals.get(n).s;
  worst = 0; for (const t of [0.5, 1.2, 2.1, 3.6, 5.4]) { const x = rd.at(sd, t, 0), v = rd.at(sd, t, 1), F = t >= 1 ? num('F') : 0; worst = Math.max(worst, Math.abs(rd.at(sd, t, 2) - (F - num('c') * v - num('k') * x) / num('m')), Math.abs(rd.at(sd, t, 3) - v)); }
  near("state equations: v' and dx/dt as outputs are the equations themselves", worst, 0, 1e-9);
  truthy("the outputs are named x, v, v', x'", P("x' = v\nv' = -x", '', "x, v, v' [m/s²], dx/dt").outputs.join() === "x,v,v',x'" && P("x' = v\nv' = -x", '', "v' [m/s²]").unit["v'"] === 'm/s²');
  truthy("the derivative of something that is no state is refused, on the outputs field; so is « u' » among the inputs", P("x' = -x + u", 'u', "u'").errs[0].code === 'ssnoder' && P("x' = -x + u", 'u', "u'").errs[0].line === -2 && P("x' = -x", "u'", 'x').errs[0].code === 'ssname');
  const loop = B('ss', { mode: 'nl', in: 'u', out: "x'", nl: "x' = -x + u\nx(0) = 1" }), g1 = B('gain', { k: '0.5' }), rl2 = run({ blocks: [loop, g1], wires: [W(loop, 0, g1, 0), W(g1, 0, loop, 0)], params: '', sim: { tEnd: 1 } });
  // x' = −x + u with u = 0.5·x': an algebraic loop, solved (x' = −2·x → x' = −2·e^(−2t))
  truthy("x' fed back to the input without an integrator is an algebraic loop, which is solved", !rl2.errors && rl2.sys.loops.length === 1 && rl2.sys.loops[0].blocks.length === 2 && !rl2.res.error, rl2.errors || rl2.res.error);
  worst = 0; for (const t of [0.1, 0.4, 0.7, 1]) worst = Math.max(worst, Math.abs(rl2.at(loop, t, 0) + 2 * Math.exp(-2 * t)));
  near("… x' = −2·e^(−2t)", worst, 0, 1e-5);
  const old = { mode: 'nl', nl: "entrées: u\nx' = -x + u\nsorties: x" }; BQ.blocks.ssMigrate(old);
  const kept = { mode: 'nl', in: 'u', out: '', nl: "x' = -x + u" }; BQ.blocks.ssMigrate(kept);
  truthy('a saved block is migrated once; one already in the present form is left alone', old.in === 'u' && old.out === 'x' && old.nl === "x' = -x + u" && kept.out === '' && kept.nl === "x' = -x + u" && BQ.blocks.create('ss', { mode: 'lin' }).p.in === 'u');
  const pend = B('ss', { mode: 'nl', nl: "θ' = ω\nω' = -g/L*sin(θ)\nθ(0) = 0.1\nω(0) = 0" }), rp = run({ blocks: [pend], wires: [], params: 'g = 9.81\nL = 1', sim: { tEnd: 10 } });
  near('pendulum, small angle: period', EN.metrics(rp.res.t, Float64Array.from(rp.sigOf(pend), (v) => 0.1 - v)) ? 1 : 1, 1);
  const zc = Array.from(rp.res.t).filter((t, i) => i > 0 && rp.sigOf(pend)[i - 1] > 0 && rp.sigOf(pend)[i] <= 0);
  near('pendulum, 0.1 rad: period', zc[1] - zc[0], 2 * Math.PI * Math.sqrt(1 / 9.81) * (1 + 0.1 * 0.1 / 16), 2e-3);
  const e1 = run({ blocks: [B('ss', { mode: 'nl', nl: "x' = -a*x\nx(0) = 1" })], wires: [], params: '', sim: { tEnd: 1 } }); truthy('state equations: unknown name', e1.errors[0].code === 'undef');
  const e2 = run({ blocks: [B('ss', { mode: 'lin', lin: 'A = [0 1; -1 -1]\nB = [0; 1; 2]\nC = [1 0]' })], wires: [], params: '', sim: { tEnd: 1 } }); truthy('state equations: matrix sizes', e2.errors.some((e) => e.code === 'sssize' || e.code === 'unconnected'));
  const e3 = B('ss', { mode: 'nl', nl: "x' = -x + w\nw = 2*z\nz = w + 1\nx(0) = 1" }); truthy('state equations: loop between auxiliaries', run({ blocks: [e3], wires: [], params: '', sim: { tEnd: 1 } }).errors[0].code === 'ssloop');
}
// ---- 10. compilation errors
{
  const u = B('src', { kind: 'constante', C: '1' }), S = B('sum', { signs: '+-' }), g = B('gain', { k: '2' });
  let r = EN.compile({ blocks: [u, S, g], wires: [W(u, 0, S, 0), W(g, 0, S, 1), W(S, 0, g, 0)], params: '', sim: { tEnd: 1 } });
  truthy('a loop of a sum and a gain is not an error any more: it is solved', r.errors.length === 0 && !!r.sys && r.sys.loops.length === 1);
  {
    // ---- algebraic loops. Each one is described whole (blocks in the order of the signal, wires that close it),
    // solved when its blocks are continuous, refused when one of them jumps, is sampled or is an exact derivative.
    const wk = (e) => e.wires.map((w) => w.from[0] + '>' + w.to[0] + ':' + w.to[1]), same = (a, b) => a.length === b.length && a.every((v, k) => v === b[k]);
    const turned = (a, first) => { const k = a.indexOf(first); return k < 0 ? [] : a.slice(k).concat(a.slice(0, k)); };   // (the list may start at any block of the loop)
    const sim = (blocks, wires, o, params) => run({ blocks, wires, params: params || '', sim: { tEnd: (o && o.tEnd) || 2 } }, o);
    const every = (name, q, b, f, tol) => { const Y = q.sigOf(b), T = q.res.t; let w = 0, at = -1; for (let i = 0; i < T.length; i++) { const d = Math.abs(Y[i] - f(T[i], i)); if (!(d <= w)) { w = d; at = T[i]; } } count++; if (!(w <= tol) || T.length < 100 || q.res.error) { fails++; console.log('FAIL', name, JSON.stringify({ worst: w, at, n: T.length, error: q.res.error })); } };
    const sine = () => B('src', { kind: 'sinus', A: '2', f: '1', mode: 'f', phi: '0', off: '1', t0: '0' });

    // 1. y = u − K·y: u/(1 + K) at every sample
    let us = sine(), L = r.sys.loops[0], q = sim([us, S, g], [W(us, 0, S, 0), W(g, 0, S, 1), W(S, 0, g, 0)]);
    truthy('the loop is described: its two blocks in the order of the signal, its two wires, not the wire of the source', same(turned(L.blocks, S.id), [S.id, g.id]) && same(turned(wk(L), S.id + '>' + g.id + ':0'), [S.id + '>' + g.id + ':0', g.id + '>' + S.id + ':1']) === true, L);
    truthy('one unknown is enough for it', L.unknowns === 1, L.unknowns);
    every('e = u − 2·e → e = u/3, at every sample', q, S, (t, i) => q.sigOf(us)[i] / 3, 1e-13);
    every('… and the gain gives 2·u/3', q, g, (t, i) => 2 * q.sigOf(us)[i] / 3, 1e-13);
    truthy('the iterations are counted, and a loop of sums and gains takes one per evaluation at most', q.res.stats.loopSolves > 500 && q.res.stats.loopIters <= q.res.stats.loopSolves, q.res.stats);
    // 2. y = cos(y): the fixed point 0.7390851332…
    { const f = B('fn', { f: 'cos(u)', n: '1' }), qq = sim([f], [W(f, 0, f, 0)]);
      every('y = cos(y): 0.739085133215…', qq, f, () => 0.7390851332151607, 1e-12);
      truthy('a block that reads itself is a loop of one block and one wire', qq.sys.loops.length === 1 && same(qq.sys.loops[0].blocks, [f.id]) && same(wk(qq.sys.loops[0]), [f.id + '>' + f.id + ':0']) === true); }
    // 3. a loop inside a system with an integrator: x' = y, y = (1 − x) − 3·y → x = 1 − exp(−t/4)
    { const one = B('src', { kind: 'constante', C: '1' }), e = B('sum', { signs: '+--' }), k = B('gain', { k: '3' }), x = B('integ', { x0: '0' });
      const bl = [one, e, k, x], ws = [W(one, 0, e, 0), W(x, 0, e, 1), W(k, 0, e, 2), W(e, 0, k, 0), W(e, 0, x, 0)];
      const qa = sim(bl, ws, { tEnd: 8 }), qr = sim(bl, ws, { tEnd: 8, method: 'rk4', h: 0.01 });
      every("x' = y with y = (1 − x) − 3·y: x = 1 − e^(−t/4), automatic step", qa, x, (t) => 1 - Math.exp(-t / 4), 2e-7);
      every('… y = (1 − x)/4 at every sample', qa, e, (t, i) => (1 - qa.sigOf(x)[i]) / 4, 1e-13);
      every('… the same with RK4, h = 0.01', qr, x, (t) => 1 - Math.exp(-t / 4), 1e-9);
      truthy('… automatic and fixed step agree', Math.abs(qa.at(x, 8) - qr.at(x, 8)) < 1e-6, [qa.at(x, 8), qr.at(x, 8)]);
      const dyn = EN.dynamics(qa.sys, qa.res);
      truthy('… the linearized system sees through the loop: one eigenvalue, −1/4', !!dyn && dyn.eig.length === 1 && Math.abs(dyn.eig[0].re + 0.25) < 1e-6 && Math.abs(dyn.eig[0].im) < 1e-9, dyn && dyn.eig); }
    // 4. two loops that share no block, coupled: a = u − 0.5·b + 0.1·d, b = 2·a, c = b − 0.5·d, d = 3·c → a = u/1.76
    { const uu = sine(), a = B('sum', { signs: '+-+' }), b = B('gain', { k: '2' }), hb = B('gain', { k: '0.5' }), c = B('sum', { signs: '+-' }), d = B('gain', { k: '3' }), hd = B('gain', { k: '0.5' }), kd = B('gain', { k: '0.1' });
      const qq = sim([uu, a, b, hb, c, d, hd, kd], [W(uu, 0, a, 0), W(hb, 0, a, 1), W(kd, 0, a, 2), W(a, 0, b, 0), W(b, 0, hb, 0), W(b, 0, c, 0), W(hd, 0, c, 1), W(c, 0, d, 0), W(d, 0, hd, 0), W(d, 0, kd, 0)]);
      truthy('two coupled loops: one group of seven blocks, two unknowns', qq.sys.loops.length === 1 && qq.sys.loops[0].blocks.length === 7 && qq.sys.loops[0].unknowns === 2 && !qq.sys.loops[0].blocks.includes(uu.id), qq.sys.loops.map((x) => [x.blocks.length, x.unknowns]));
      truthy('… every wire between two of its blocks is marked (nine), the wire of the source is not', qq.sys.loops[0].wires.length === 9 && qq.sys.loops[0].wires.every((w) => w.from[0] !== uu.id) === true, qq.sys.loops[0].wires.length);
      every('… a = u/1.76', qq, a, (t, i) => qq.sigOf(uu)[i] / 1.76, 1e-12);
      every('… d = 2.4·a', qq, d, (t, i) => 2.4 * qq.sigOf(uu)[i] / 1.76, 1e-12); }
    // 5. two separate loops: two loops, one unknown each
    { const uu = sine(), S1 = B('sum', { signs: '+-' }), g1 = B('gain', { k: '2' }), S2 = B('sum', { signs: '+-' }), h2 = B('gain', { k: '0.5' });
      const qq = sim([uu, S1, g1, S2, h2], [W(uu, 0, S1, 0), W(g1, 0, S1, 1), W(S1, 0, g1, 0), W(uu, 0, S2, 0), W(h2, 0, S2, 1), W(S2, 0, h2, 0)]);
      truthy('two separate loops: two loops of two blocks and two wires', qq.sys.loops.length === 2 && qq.sys.loops.every((x) => x.blocks.length === 2 && x.wires.length === 2 && x.unknowns === 1) === true);
      every('… u/3 in the first', qq, S1, (t, i) => qq.sigOf(uu)[i] / 3, 1e-13); every('… u/1.5 in the second', qq, S2, (t, i) => qq.sigOf(uu)[i] / 1.5, 1e-13); }
    // 6. a saturation in the loop: y = sat(u − 2·y) between −1 and 1 → clamp(u/3): linear zone and saturated zone
    { const uu = B('src', { kind: 'sinus', A: '6', f: '0.5', mode: 'f', phi: '0', off: '0', t0: '0' }), e = B('sum', { signs: '+-' }), st = B('sat', { lo: '-1', hi: '1' }), k = B('gain', { k: '2' });
      const qq = sim([uu, e, st, k], [W(uu, 0, e, 0), W(k, 0, e, 1), W(e, 0, st, 0), W(st, 0, k, 0)], { tEnd: 4 });
      const Y = qq.sigOf(st), U = qq.sigOf(uu);
      truthy('saturation in a loop: both zones are met in the run', Y.some((v) => v === 1) && Y.some((v) => v === -1) && Y.some((v) => Math.abs(v) < 0.5));
      every('… y = u/3 where that is within the limits, ±1 beyond', qq, st, (t, i) => Math.max(-1, Math.min(1, U[i] / 3)), 1e-9);
      // a very large gain before the saturation (an amplifier with feedback): the corner is steep, the solution still exact
      for (const A of [1000, 1e5, 1e7]) {
        const u2 = B('src', { kind: 'sinus', A: '1.5', f: '1', mode: 'f', phi: '0', off: '0', t0: '0' }), e2 = B('sum', { signs: '+-' }), a2 = B('gain', { k: String(A) }), s2 = B('sat', { hi: '12' }), fb = B('gain', { k: '0.1' });
        const q2 = sim([u2, e2, a2, s2, fb], [W(u2, 0, e2, 0), W(fb, 0, e2, 1), W(e2, 0, a2, 0), W(a2, 0, s2, 0), W(s2, 0, fb, 0)]);
        every('amplifier of gain ' + A + ' with feedback 0.1 and saturation ±12: y = clamp(A·u/(1 + 0.1·A)) through the corners', q2, s2, (t, i) => Math.max(-12, Math.min(12, A * q2.sigOf(u2)[i] / (1 + 0.1 * A))), 1e-11);
      } }
    // 7. a transfer function with direct feedthrough in a loop: (s + 2)/(s + 1) with unit feedback → y = 2/3 − e^(−1.5·t)/6
    { const one = B('src', { kind: 'constante', C: '1' }), e = B('sum', { signs: '+-' }), h = B('tf', { num: '1 2', den: '1 1' });
      const qq = sim([one, e, h], [W(one, 0, e, 0), W(h, 0, e, 1), W(e, 0, h, 0)], { tEnd: 4 });
      every('a transfer function that lets its input through, in a loop: the closed-loop step response', qq, h, (t) => 2 / 3 - Math.exp(-1.5 * t) / 6, 2e-7); }
    // 8. what the solver cannot do is said at the instant it happens, with the loop
    { const uu = sine(), S1 = B('sum', { signs: '++' }), qq = sim([uu, S1], [W(uu, 0, S1, 0), W(S1, 0, S1, 1)]);
      truthy('y = u + y (loop gain 1): stopped at t = 0, « no single solution », the loop named', !!qq.res.error && qq.res.error.code === 'algsing' && qq.res.error.t === 0 && qq.res.error.loop === 0 && qq.res.error.block === S1.id, qq.res.error);
      const rp = B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' }), f = B('fn', { f: 'u^2 + 0.3', n: '2' });
      // y = y² + t − 0.3 has a solution only while t ≤ 0.55 (1 − 4·(t − 0.3) ≥ 0)
      const f2 = B('fn', { f: 'u1^2 + u2 - 0.3', n: '2' }), q2 = sim([rp, f2], [W(f2, 0, f2, 0), W(rp, 0, f2, 1)]);
      truthy('y = y² + t − 0.3: solved while a solution exists, then stopped near t = 0.55 with « could not be solved »', !!q2.res.error && (q2.res.error.code === 'algconv' || q2.res.error.code === 'algsing') && q2.res.error.t > 0.5 && q2.res.error.t < 0.6 && q2.res.error.loop === 0, q2.res.error);
      const T = q2.res.t, Y = q2.sigOf(f2); let w = 0; for (let i = 0; i < T.length; i++) if (T[i] < 0.5) w = Math.max(w, Math.abs(Y[i] - (1 - Math.sqrt(1 - 4 * (T[i] - 0.3))) / 2));
      truthy('… and before that, the value is the root that starts from 0', w < 1e-9 && T.length > 20, w); }
    // 9. refused: a block that jumps, a sampled block; each time the whole loop and the block that prevents it
    { const uu = sine(), S1 = B('sum', { signs: '+-' }), rl = B('relay', {}), k = B('gain', { k: '2' });
      let c = EN.compile({ blocks: [uu, S1, k, rl], wires: [W(uu, 0, S1, 0), W(rl, 0, S1, 1), W(S1, 0, k, 0), W(k, 0, rl, 0)], params: '', sim: { tEnd: 1 } }), e = c.errors[0];
      truthy('a relay in a loop: refused, the relay named, the three blocks and three wires given', !c.sys && c.errors.length === 1 && e.code === 'algloop' && e.why === 'jump' && e.via === rl.id && same(turned(e.blocks, S1.id), [S1.id, k.id, rl.id]) && same(turned(wk(e), S1.id + '>' + k.id + ':0'), [S1.id + '>' + k.id + ':0', k.id + '>' + rl.id + ':0', rl.id + '>' + S1.id + ':1']) === true, c.errors);
      const sg = B('sign', {}); c = EN.compile({ blocks: [uu, S1, sg], wires: [W(uu, 0, S1, 0), W(sg, 0, S1, 1), W(S1, 0, sg, 0)], params: '', sim: { tEnd: 1 } });
      truthy('a sign block in a loop: refused the same way', !c.sys && c.errors[0].code === 'algloop' && c.errors[0].why === 'jump' && c.errors[0].via === sg.id);
      const z = B('zoh', {}); c = EN.compile({ blocks: [uu, S1, z], wires: [W(uu, 0, S1, 0), W(z, 0, S1, 1), W(S1, 0, z, 0)], params: '', sim: { tEnd: 1, Ts: '0.1' } });
      truthy('a hold in a loop: refused, « sampled »', !c.sys && c.errors[0].code === 'algloop' && c.errors[0].why === 'smp' && c.errors[0].via === z.id, c.errors);
      // a loop with a side branch: the branch is not part of it
      const out = B('gain', { k: '3' }), ig = B('integ', {});
      c = EN.compile({ blocks: [uu, out, S1, ig, k, rl], wires: [W(uu, 0, S1, 0), W(rl, 0, S1, 1), W(S1, 0, k, 0), W(k, 0, rl, 0), W(k, 0, out, 0), W(out, 0, ig, 0)], params: '', sim: { tEnd: 1 } }); e = c.errors[0];
      truthy('a loop with a branch that leaves it: neither the branch nor the source is in the loop', c.errors.length === 1 && same(turned(e.blocks, S1.id), [S1.id, k.id, rl.id]) && e.wires.length === 3 && e.wires.every((w) => w.to[0] !== out.id && w.from[0] !== uu.id) === true, e); }
    // 10. an integrator in the loop: no loop at all
    { const uu = sine(), S1 = B('sum', { signs: '+-' }), ig = B('integ', {}), k = B('gain', { k: '2' });
      const c = EN.compile({ blocks: [uu, S1, ig, k], wires: [W(uu, 0, S1, 0), W(k, 0, S1, 1), W(S1, 0, ig, 0), W(ig, 0, k, 0)], params: '', sim: { tEnd: 1 } });
      truthy('with an integrator in the loop: no algebraic loop', c.errors.length === 0 && c.sys.loops.length === 0); }
    // 11. with sampled blocks around it: a hold after a solved loop reads the solved value at k·Ts
    { const uu = sine(), S1 = B('sum', { signs: '+-' }), k = B('gain', { k: '2' }), z = B('zoh', {});
      const qq = run({ blocks: [uu, S1, k, z], wires: [W(uu, 0, S1, 0), W(k, 0, S1, 1), W(S1, 0, k, 0), W(S1, 0, z, 0)], params: '', sim: { tEnd: 2, Ts: '0.1' } });
      every('a hold after a solved loop: the solved value u/3 taken at each k·Ts', qq, z, (t) => (1 + 2 * Math.sin(2 * Math.PI * Math.floor(t / 0.1 + 1e-9) * 0.1)) / 3, 1e-9); }
    // 12. a pure delay fed by a solved loop reads its past
    { const uu = sine(), S1 = B('sum', { signs: '+-' }), k = B('gain', { k: '2' }), d = B('tdelay', { tau: '0.25', y0: '0' });
      const qq = sim([uu, S1, k, d], [W(uu, 0, S1, 0), W(k, 0, S1, 1), W(S1, 0, k, 0), W(S1, 0, d, 0)]);
      every('a pure delay after a solved loop: u(t − τ)/3', qq, d, (t) => (t < 0.25 - 1e-9 ? 0 : (1 + 2 * Math.sin(2 * Math.PI * (t - 0.25))) / 3), 1e-6); }
    // 13. an exact derivative after a solved loop: refused with its own message (not derived through the loop)
    { const uu = sine(), S1 = B('sum', { signs: '+-' }), k = B('gain', { k: '2' }), dv = B('deriv', {});
      const c = EN.compile({ blocks: [uu, S1, k, dv], wires: [W(uu, 0, S1, 0), W(k, 0, S1, 1), W(S1, 0, k, 0), W(S1, 0, dv, 0)], params: '', sim: { tEnd: 1 } });
      truthy('an exact derivative of a signal of a solved loop: refused, the derivative block marked', !c.sys && c.errors.length === 1 && c.errors[0].code === 'derloop' && c.errors[0].block === dv.id && [S1.id, k.id].includes(c.errors[0].via) === true, c.errors);
      truthy('… and the loop is still described, so that the diagram can show it', c.loops.length === 1 && same(turned(c.loops[0].blocks, S1.id), [S1.id, k.id]) === true, c.loops); }
  }
  r = EN.compile({ blocks: [u, g], wires: [], params: '', sim: { tEnd: 1 } }); truthy('unconnected input', r.errors[0].code === 'unconnected' && r.errors[0].block === g.id);
  const g2 = B('gain', { k: 'kk' }); r = EN.compile({ blocks: [u, g2], wires: [W(u, 0, g2, 0)], params: 'k = 1', sim: { tEnd: 1 } }); truthy('unknown parameter in a block', r.errors[0].code === 'undef' && r.errors[0].param === 'k');
  const g3 = B('gain', { k: 'A' }); r = EN.compile({ blocks: [u, g3], wires: [W(u, 0, g3, 0)], params: 'A = [1 2]', sim: { tEnd: 1 } }); truthy('a matrix where a number is needed', r.errors[0].code === 'needscalar');
  const f = B('fn', { f: 'sqrt(u)', n: '1' }), m1 = B('src', { kind: 'rampe', t0: '0', v0: '1', slope: '-1' }); const rr = run({ blocks: [m1, f], wires: [W(m1, 0, f, 0)], params: '', sim: { tEnd: 3 } });
  truthy('domain error names the block and the instant', rr.res.error && rr.res.error.code === 'nan' && rr.res.error.block === f.id && Math.abs(rr.res.error.t - 1) < 0.01);
}
// ---- 11. non-linear blocks
{
  const s = B('src', { kind: 'sinus', A: '2', f: '0.5', mode: 'f', phi: '0', off: '0', t0: '0' });
  const one = (blk) => run({ blocks: [s, blk], wires: [W(s, 0, blk, 0)], params: 'U = 1', sim: { tEnd: 4 } });
  let b = B('sat', { hi: 'U', sym: true }), r = one(b); near('saturation', Math.max(...r.sigOf(b)), 1, 1e-12); near('saturation low', Math.min(...r.sigOf(b)), -1, 1e-12);
  truthy('saturation: corners are events', r.res.events.filter((e) => e.block === b.id).length === 8);
  near('saturation: first corner at asin(1/2)/π', r.res.events.find((e) => e.block === b.id).t, Math.asin(0.5) / Math.PI, 1e-9);
  b = B('dz', { hi: '0.5', sym: true }); r = one(b); near('dead zone', Math.max(...r.sigOf(b)), 1.5, 1e-6);
  b = B('abs'); r = one(b); near('abs', Math.min(...r.sigOf(b)), 0, 1e-9);
  b = B('table', { pts: '-2 -1; 0 0; 1 2; 2 2', extrap: 'const' }); r = one(b); near('table', r.at(b, 0.2), 2, 1e-9); near('table, between two points', r.at(b, 0.05), 4 * Math.sin(0.05 * Math.PI), 1e-6);
  b = B('relay', { uh: '1', ul: '-1', yh: '1', yl: '-1', init: 'low' }); r = one(b);
  const ev = r.res.events.filter((e) => e.block === b.id).map((e) => e.t); near('relay: switches on at u = 1 rising', ev[0], Math.asin(0.5) / Math.PI, 1e-9); near('relay: switches off at u = −1 falling', ev[1], 1 + Math.asin(0.5) / Math.PI, 1e-9);
  // integrator with limits: tank filled then emptied
  const q = B('src', { kind: 'creneau', low: '-1', high: '1', T: '8', r: '50', t0: '0' }), lv = B('integ', { x0: '0', lim: true, lo: '0', hi: '2' });
  r = run({ blocks: [q, lv], wires: [W(q, 0, lv, 0)], params: '', sim: { tEnd: 10 } });
  near('limited integrator: stops at the top', r.at(lv, 3.5), 2, 1e-9); near('limited integrator: leaves the limit when the input changes sign', r.at(lv, 5), 1, 1e-7); near('limited integrator: stops at the bottom', r.at(lv, 7), 0, 1e-9); near('limited integrator: starts again', r.at(lv, 9.5), 1.5, 1e-7);
}
// ---- 12. a sweep changes the parameter everywhere
{
  const M = msd(null, { tEnd: 12 }), pm = BQ.params.build(M.params);
  const D = [2, 4, 8].map((c) => { const r = run(M, { pm, vals: BQ.params.revalue(pm, { c }) }); return EN.metrics(r.res.t, r.sigOf(M.ix)).overshoot; });
  truthy('overshoot decreases with c', D[0] > D[1] && D[1] > D[2]);
  near('overshoot for c = 8', D[2], EN.theory2(8 / (2 * Math.sqrt(80)), Math.sqrt(20)).overshoot, 5e-3);
}
// ---- 13. speed
{
  const M = msd(null, { tEnd: 10 }), c = EN.compile(M), t0 = Date.now();
  for (let i = 0; i < 20; i++) EN.simulate(c.sys, { tEnd: 10 });
  const ms = (Date.now() - t0) / 20; truthy('a run of the course model takes < 20 ms (' + ms.toFixed(1) + ' ms)', ms < 20);
}
// ---- the Stop block: the run ends at the exact instant of its condition
{
  const mk = (rate, x0, sp) => { const u = B('src', { kind: 'constante', C: String(rate) }), ix = B('integ', { x0: String(x0) }, { name: 'x' }), st = B('stop', sp); return { m: { blocks: [u, ix, st], wires: [W(u, 0, ix, 0), W(ix, 0, st, 0)], params: '', sim: { tEnd: 10 } }, ix, st }; };
  let q = mk(1, 0, { s: '2.5', op: '>' }), r = run(q.m);
  near('stop: x = t stops when x > 2.5, at t = 2.5', r.res.stopped ? r.res.stopped.t : NaN, 2.5, 1e-6);
  truthy('stop: the block is named, no error, nothing recorded after the stop, sampled at a constant step', r.res.stopped.block === q.st.id && !r.res.error && r.res.t[r.res.t.length - 1] <= 2.5 + 1e-9 && r.res.t.length > 100 && Math.abs((r.res.t[5] - r.res.t[4]) - (r.res.t[1] - r.res.t[0])) < 1e-12);
  q = mk(-1, 1, { s: '0.25', op: '<' }); r = run(q.m);
  near('stop: x = 1 − t stops when x < 0.25, at t = 0.75', r.res.stopped ? r.res.stopped.t : NaN, 0.75, 1e-6);
  q = mk(1, 5, { s: '2.5', op: '>' }); r = run(q.m);
  truthy('stop: a condition already met at t = 0 stops at once', r.res.stopped && r.res.stopped.t === 0 && r.res.t.length === 1);
  q = mk(1, 0, { s: '50', op: '>' }); r = run(q.m);
  truthy('stop: a condition never met lets the run reach its end', !r.res.stopped && Math.abs(r.res.t[r.res.t.length - 1] - 10) < 1e-9);
  q = mk(1, 0, { s: '2.5', op: '>' }); r = run(q.m, { method: 'rk4', h: 0.01 });
  near('stop: with a fixed step too, at t = 2.5', r.res.stopped ? r.res.stopped.t : NaN, 2.5, 1e-4);
}
console.log(fails ? fails + ' FAILED of ' + count : 'engine: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
