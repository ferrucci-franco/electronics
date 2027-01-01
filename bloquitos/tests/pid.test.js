// The PID of the palette (library/std.js, js/sub.js): two boxes made of blocks. In a loop they give what a PID gives,
// calculated here another way; the two ways of writing it are the same controller; its choices do what they say.
// Run: node tests/pid.test.js
'use strict';
globalThis.TextNote = require('../js/textnote.js');
for (const f of ['expr', 'units', 'params', 'weather', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'reader', 'dims', 'search']) require('../js/' + f + '.js');
require('../library/ds46.js'); require('../library/std.js');
const BQ = globalThis.BQ, X = BQ.sub, LIB = require('../tools/lib.js');
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const clone = (o) => JSON.parse(JSON.stringify(o));
const near = (a, b, r) => Math.abs(a - b) <= (r || 1e-9) * Math.max(1e-12, Math.abs(a), Math.abs(b));

function run(m, sweep) {
  const pm = BQ.params.build(m.params || ''), F = X.flat(m, pm.vals, pm.defs, sweep), u = BQ.dims.infer(F, pm), tEnd = +m.sim.tEnd;
  const c = BQ.engine.compile(F, { pm, tEnd, units: u }), errs = X.errors(F, c.errors), res = c.sys && !errs.length ? BQ.engine.simulate(c.sys, { method: 'auto', tEnd, h: 0.01 }) : null;
  const of = (name) => { const s = res && c.sys.signals.find((q) => !q.hidden && X.full(F, q.block, q.name) === name); return s && res.Y[s.idx]; };
  return { F, c, pm, errs, res, of, warns: F.warns.concat(u.warns), end: (n) => { const Y = of(n); return Y ? Y[Y.length - 1] : NaN; } };
}
/** A step of 1 at t = 0.5, e = r − y, the PID, the plant 1/(τ s + 1)·K, back */
function loop(lib, p, pid, o) {
  o = Object.assign({ tEnd: '12', Ts: '0.1', K: '2', tau: '1', params: '' }, o);
  const m = BQ.reader.read({ app: 'bloquitos', v: 1, name: 'x', params: o.params, sim: { tEnd: o.tEnd, method: 'auto', h: '0.01', Ts: o.Ts }, ui: { si: true, units: true }, blocks: [
    { id: 'b1', type: 'src', x: 0, y: 0, name: 'r', p: { kind: 'echelon', t0: '0.5', before: '0', after: o.r || '1' } }, { id: 'b2', type: 'sum', x: 100, y: 0, name: 'e', p: { signs: '+-' } },
    Object.assign({ id: 'b3', type: 'sub', lib, x: 200, y: 0, name: 'C', p: clone(p) }, pid ? { pid } : {}), { id: 'b4', type: 'tf', x: 400, y: 0, name: 'y', p: { num: o.K, den: o.tau + ', 1' } }],
  wires: [{ from: ['b1', 0], to: ['b2', 0] }, { from: ['b2', 0], to: ['b3', 0] }, { from: ['b3', 0], to: ['b4', 0] }, { from: ['b4', 0], to: ['b2', 1] }] });
  ok('the diagram is read', !m.finds.length, m.finds.map((f) => BQ.reader.text(f, 'en')));
  return m.model;
}

// --- the continuous one, against the same equations integrated here by small steps
function refC(q, T, N) {
  const h = T / N, lo = q.lo == null ? -Infinity : q.lo, hi = q.hi == null ? Infinity : q.hi, out = [];
  let I = 0, f = 0, y = 0;
  const F = (r, I, f, y) => { const e = r - y, D = (q.Kd * e - f) / q.Tf, v = q.Kp * e + I + D, u = Math.min(hi, Math.max(lo, v)); return [q.Ki * e + (q.Tt ? (u - v) / q.Tt : 0), D, (2 * u - y), u]; };
  for (let k = 0; k <= N; k++) {
    const t = k * h, r = t >= 0.5 - h / 4 ? 1 : 0, a = F(r, I, f, y);
    out.push([t, y, a[3]]);
    const b = F(r, I + h / 2 * a[0], f + h / 2 * a[1], y + h / 2 * a[2]), c = F(r, I + h / 2 * b[0], f + h / 2 * b[1], y + h / 2 * b[2]), d = F(r, I + h * c[0], f + h * c[1], y + h * c[2]);
    I += h / 6 * (a[0] + 2 * b[0] + 2 * c[0] + d[0]); f += h / 6 * (a[1] + 2 * b[1] + 2 * c[1] + d[1]); y += h / 6 * (a[2] + 2 * b[2] + 2 * c[2] + d[2]);
  }
  return out;
}
function worstC(R, ref, N, T) {
  let w = 0; const Y = R.of('y');
  R.res.t.forEach((t, i) => { const x = t / T * N, k = Math.min(N - 1, Math.floor(x)), v = ref[k][1] + (ref[k + 1][1] - ref[k][1]) * (x - k); w = Math.max(w, Math.abs(Y[i] - v)); });
  return w;
}
const P0 = { Kp: '3', Ki: '4', Kd: '0.5', Tf: '0.05' };
{
  const N = 240000, T = 12;
  const R = run(loop('std/pid', P0)), w = worstC(R, refC({ Kp: 3, Ki: 4, Kd: 0.5, Tf: 0.05 }, T, N), N, T);
  ok('continuous PID in a loop', R.errs.length === 0 && w < 2e-5, [R.errs, w]);
  const L = run(loop('std/pid', Object.assign({ umin: '0', umax: '0.8', Tt: '0.5' }, P0), { lim: true })), wl = worstC(L, refC({ Kp: 3, Ki: 4, Kd: 0.5, Tf: 0.05, lo: 0, hi: 0.8, Tt: 0.5 }, T, N), N, T);
  ok('with limits and anti-windup', L.errs.length === 0 && wl < 2e-5, [L.errs, wl]);
  ok('the output stays within its limits', Math.max(...L.of('C · u')) <= 0.8 + 1e-12 && Math.min(...L.of('C · u')) >= -1e-12);
  const Q = run(loop('std/pid', Object.assign({ umin: '0', umax: '0.8', Tt: '0.5' }, P0), { lim: true, aw: false })), wq = worstC(Q, refC({ Kp: 3, Ki: 4, Kd: 0.5, Tf: 0.05, lo: 0, hi: 0.8 }, T, N), N, T);
  ok('without anti-windup', Q.errs.length === 0 && wq < 2e-5, [Q.errs, wq]);
  const over = (R) => Math.max(...R.of('y')) - 1;
  const S = { umin: '-0.6', umax: '0.6', Tt: '0.3' }; const a = run(loop('std/pid', Object.assign({}, P0, S), { lim: true })), b = run(loop('std/pid', Object.assign({}, P0, S), { lim: true, aw: false }));
  ok('the anti-windup makes the overshoot smaller', over(b) > 2 * over(a) && over(b) > 0.03, [over(a), over(b)]);
  ok('no warning', !R.res.warnings.length && !L.res.warnings.length && !R.warns.length, [R.res.warnings, L.res.warnings, R.warns]);
  ok('switched off, a part gives nothing', run(loop('std/pid', P0, { I: false, D: false })).of('C · I').every((v) => v === 0));
  ok('P alone: the error that stays, 1/(1 + Kp K)', near(run(loop('std/pid', P0, { I: false, D: false })).end('y'), 6 / 7, 1e-6));
  ok('all off: nothing', run(loop('std/pid', P0, { P: false, I: false, D: false })).of('C · u').every((v) => v === 0));
}
// --- the digital one, against the recurrence a microcontroller runs; the plant between two instants is exact
function refZ(q, T, Ts) {
  const lo = q.lo == null ? -Infinity : q.lo, hi = q.hi == null ? Infinity : q.hi, a = Math.exp(-Ts), out = [];
  let Ip = 0, y = 0, e1 = 0, D = 0;
  for (let k = 0; k * Ts <= T + 1e-9; k++) {
    const t = k * Ts, e = (t >= 0.5 - 1e-9 ? 1 : 0) - y, I = Ip + q.Ki * Ts * e;
    D = (q.Tf * D + q.Kd * (e - e1)) / (q.Tf + Ts);
    const v = q.Kp * e + I + D, u = Math.min(hi, Math.max(lo, v));
    out.push([t, y, u]);
    Ip = I + (q.Tt ? Ts * (u - v) / q.Tt : 0); e1 = e; y = a * y + 2 * (1 - a) * u;
  }
  return out;
}
const worstZ = (R, ref) => { let w = 0; const Y = R.of('y'), U = R.of('C · u'); for (const [t, y, u] of ref) { let i = -1; R.res.t.forEach((x, k) => { if (Math.abs(x - t) < 1e-9) i = k; }); if (i < 0) return NaN; w = Math.max(w, Math.abs(Y[i] - y), Math.abs(U[i] - u)); } return w; };
{
  const p = { Kp: '1.5', Ki: '1.2', Kd: '0.1', Tf: '0' }, q = { Kp: 1.5, Ki: 1.2, Kd: 0.1, Tf: 0 };
  const R = run(loop('std/pidz', p)), w = worstZ(R, refZ(q, 12, 0.1));
  ok('digital PID in a loop', R.errs.length === 0 && w < 1e-6, [R.errs, w]);
  const R2 = run(loop('std/pidz', Object.assign({}, p, { Tf: '0.2' }), null, { Ts: '0.05' })), w2 = worstZ(R2, refZ(Object.assign({}, q, { Tf: 0.2 }), 12, 0.05));
  ok('with a filter, and another period of the simulation', R2.errs.length === 0 && w2 < 1e-6, [R2.errs, w2]);
  const R3 = run(loop('std/pidz', Object.assign({}, p, { umin: '0', umax: '0.6', Tt: '0.4' }), { lim: true })), w3 = worstZ(R3, refZ(Object.assign({}, q, { lo: 0, hi: 0.6, Tt: 0.4 }), 12, 0.1));
  ok('with limits and anti-windup (digital)', R3.errs.length === 0 && w3 < 1e-6, [R3.errs, w3]);
  ok('the period may be an expression', near(run(loop('std/pidz', p, null, { Ts: 'T/2', params: 'T = 0.2 [s]' })).end('y'), R.end('y'), 1e-9));
  ok('no warning (digital)', !R.res.warnings.length && !R3.res.warnings.length && !R.warns.length, [R.res.warnings, R.warns]);
}
// --- Ki, Kd or Ti, Td
const loop0 = loop;
for (const lib of ['std/pid', 'std/pidz']) {
  const loop = (l, p, pid, o) => loop0(l, p, pid, Object.assign({ K: '0.3' }, o));
  const A = run(loop(lib, P0)).of('y'), same = (B) => B && B.length === A.length && A.every((v, i) => near(v, B[i], 1e-9));
  ok('Ti = Kp/Ki and Td = Kd/Kp: the same curves, ' + lib, same(run(loop(lib, { Kp: '3', Ti: '0.75', Td: '1/6', Tf: '0.05' }, { T: true })).of('y')));
  const m = loop(lib, P0), b = m.blocks[2], d = m.defs[b.def], f = X.within(m, () => X.pidForm(b, d, new Map(), true));
  ok('passing to Ti, Td writes them', f && f.p.Ti === '0.75' && f.p.Td === '0.5/3' && f.pid.T === true, f);
  Object.assign(b.p, f.p); b.pid = f.pid; ok('and changes nothing', same(run(m).of('y')));
  const g = X.within(m, () => X.pidForm(b, d, new Map(), false)); ok('back: what was written before is still there', g && !Object.keys(g.p).length && !('T' in g.pid), g);
  b.p.Kp = '6'; const h = X.within(m, () => X.pidForm(b, d, new Map(), false)); ok('back, Kp changed: Ki = Kp/Ti, Kd = Kp·Td', h && h.p.Ki === '8' && near(eval(h.p.Kd), 1), h);
  const C1 = run(m).of('y'); Object.assign(b.p, h.p); b.pid = h.pid; const C2 = run(m).of('y'); ok('the same curves after that too', C1.every((v, i) => near(v, C2[i], 1e-9)));
  ok('without Kp there is no Ti', X.within(m, () => X.pidForm(Object.assign(clone(b), { p: { Kp: '0', Ki: '1' }, pid: {} }), d, new Map(), true)) === null);
  const k0 = X.within(m, () => X.pidForm(Object.assign(clone(b), { p: { Kp: '2', Ki: '0', Kd: '0' }, pid: {} }), d, new Map(), true)); ok('Ki = 0: the integral is switched off', k0 && k0.pid.I === false && k0.p.Td === '0', k0);
  ok('a sweep of Ti', near(run(loop(lib, { Kp: '3', Ti: '5', Td: '0.1', Tf: '0.05' }, { T: true }), { box: 'b3', name: 'Ti', v: 0.75 }).end('y'), run(loop(lib, { Kp: '3', Ti: '0.75', Td: '0.1', Tf: '0.05' }, { T: true })).end('y')));
  ok('a sweep of Kp moves Ki with it', near(run(loop(lib, { Kp: '1', Ti: '2', Td: '0', Tf: '0.05' }, { T: true, D: false }), { box: 'b3', name: 'Kp', v: 2 }).end('y'), run(loop(lib, { Kp: '2', Ki: '1', Tf: '0.05' }, { D: false })).end('y'), 1e-7));
}
// --- expressions, units, mistakes
{
  const m = loop('std/pid', { Kp: 'K', Ki: 'K/T1', Kd: '0' }, { D: false }, { params: 'K = 3\nT1 = 0.75 [s]' }), b = m.blocks[2], pm = BQ.params.build(m.params);
  const f = X.within(m, () => X.pidForm(b, m.defs[b.def], pm.vals, true)); ok('with names: Ti is written with them', f && f.p.Ti === 'K/(K/T1)', f);
  const Y = run(m).of('y'); Object.assign(b.p, f.p); b.pid = f.pid; const R = run(m), Z = R.of('y'); ok('and it is the same controller', Z && Y.every((v, i) => near(v, Z[i], 1e-9)), R.errs);
  ok('no unit to complain about', !R.warns.length, R.warns);
  const codes = (lib, p, pid) => run(loop(lib, p, pid)).errs.map((e) => [e.block, e.param, e.code].join());
  ok('Ti = 0 is said on the box', JSON.stringify(codes('std/pid', { Ti: '0' }, { T: true })) === '["b3,Ti,positive"]', codes('std/pid', { Ti: '0' }, { T: true }));
  ok('Tf = 0 too, in the continuous one', codes('std/pid', { Tf: '0' }).includes('b3,Tf,positive'));
  ok('and not in the digital one', !codes('std/pidz', { Tf: '0' }).length);
  ok('what is switched off is not looked at', !codes('std/pid', { Tf: '0', Kd: 'zz', Tt: '0', umin: 'zz' }, { D: false }).length, codes('std/pid', { Tf: '0', Kd: 'zz', Tt: '0', umin: 'zz' }, { D: false }));
}
// --- units: nothing invented where none is written, no complaint where there are some
for (const lib of ['std/pid', 'std/pidz']) for (const unit of ['', 'm', '°C']) {
  const m = loop(lib, P0, { lim: true }); m.blocks[0].unit = unit; const pm = BQ.params.build(''), F = X.flat(m, pm.vals, pm.defs), u = BQ.dims.infer(F, pm), o = u.of('b4', 0);
  ok(`units, ${lib}, setpoint in « ${unit} »`, !u.warns.length && (o.unit || o.auto || '') === unit, [u.warns, o]);
  m.blocks[3].unit = 'V'; const G = X.flat(m, pm.vals, pm.defs); ok('a unit written after it is taken', lib && BQ.dims.infer(G, pm).warns.every((w) => unit && w.block === 'b2'), BQ.dims.infer(G, pm).warns);
}
// --- what is asked on the box; the file, the copy, the library
{
  const m = loop('std/pidz', P0), b = m.blocks[2], d = m.defs[b.def], n = (pid) => X.fields(d, Object.assign({}, b, { pid })).map((L) => L.name).join(' ');
  ok('asked: Kp, Ki, Kd and the filter', n() === 'Kp Ki Kd Tf', n());
  ok('asked: Ti, Td, the limits, the anti-windup', n({ T: true, lim: true }) === 'Kp Ti Td Tf umin umax Tt', n({ T: true, lim: true }));
  ok('asked: no anti-windup', n({ D: false, lim: true, aw: false }) === 'Kp Ki umin umax', n({ D: false, lim: true, aw: false }));
  ok('the period is not asked', !X.fields(d).some((L) => L.name === 'Ts'));
  b.pid = { T: true, lim: true, P: 3, zz: 1 }; b.p.Ti = '2'; const r = BQ.reader.read(clone(m)); X.tidy(r.model);
  ok('a file keeps the choices, and nothing else', JSON.stringify(r.model.blocks[2].pid) === '{"T":true,"lim":true}' && r.model.blocks[2].p.Ti === '2' && !r.finds.length, [r.model.blocks[2], r.finds]);
  const k = X.pack(m, b.def); ok('kept as one of « Mes blocs », it is still a PID', k.kind === 'pidz');
  d.params = d.params.replace('Kd = 0.1', 'Kx = 0.1'); ok('changed inside so that Kd is gone: an ordinary box', !X.isPid(d) && X.fields(d, b).some((L) => L.name === 'Ts'));
  for (const key of ['pid', 'pidz']) { const bad = LIB.check('std', key); ok('tools/lib.js finds nothing wrong in ' + key, !bad.length, bad); }
  ok('the palette has them, the menu « Plus » has not', BQ.blocks.PALETTE.cont.some((q) => q[1].lib === 'std/pid') && BQ.blocks.PALETTE.disc.some((q) => q[1].lib === 'std/pidz') && !X.all().some((l) => /^std/.test(l)) && !JSON.stringify(X.groups('fr')).includes('lib:std'));
  for (const [w, l] of [['pid', 'es'], ['regulateur', 'fr'], ['controller', 'en']]) { const f = BQ.search.find(w, l); ok('« ' + w + ' » finds them first', f[0].preset.lib === 'std/pid' && f[1].preset.lib === 'std/pidz', f.slice(0, 3).map((e) => e.key)); }
}
// --- the numbers of the interior, as they are taken out of the box
{
  const m = loop('std/pidz', { Kp: '3', Ti: '0.75', Td: '0' }, { T: true, D: false }, { Ts: '0.2' }), b = m.blocks[2], d = m.defs[b.def];
  const v = X.within(m, () => Object.fromEntries([...BQ.params.build(d.params).defs.values()].map((L) => [L.name, X.inSrc(b, d, L, new Map())])));
  ok('inside: Ki from Ti, no derivative, no limit, the period of the simulation', v.Ki === '4' && v.Kd === '0' && v.umax === '1e+30' && v.Ts === '0.2' && v.Kp === '3', v);
}
console.log(fails ? `${fails} of ${count} PID checks FAILED` : `${count} PID checks passed`);
process.exit(fails ? 1 : 0);
