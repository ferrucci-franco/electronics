// Every signal is in SI (js/dims.js, model.ui.si): a number written in a block is in the unit of the block, and is
// converted as it is read; what is shown is converted back. And a diagram from before keeps its results.
// Run: node tests/si.test.js
'use strict';
globalThis.katex = require('../js/vendor/katex/katex.min.js');
globalThis.TextNote = require('../js/textnote.js');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'examples', 'reader', 'dims']) require('../js/' + f + '.js');
const BQ = globalThis.BQ, { check } = require('../tools/check.js');
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-9) * Math.max(Math.abs(a), Math.abs(b), 1e-30);
/** a chain of blocks: [id, type, p, unit, inputs…] */
function model(params, rows, ui, tEnd) {
  const blocks = [], wires = [];
  rows.forEach(([id, type, p, unit, ...ins], i) => {
    const b = BQ.blocks.create(type, type === 'src' ? { kind: (p && p.kind) || 'constante' } : {}); Object.assign(b.p, p || {});
    BQ.reader.fix(Object.assign(b, { id, x: 40 + 120 * i, y: 80, name: id, unit: unit || '' })); blocks.push(b);
    ins.forEach((s, k) => { if (s) wires.push({ id: 'w' + id + k, from: [s, 0], to: [id, k] }); });
  });
  return { app: 'bloquitos', v: 1, name: 't', params, blocks, wires, notes: [], plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: String(tEnd || 1), method: 'auto', h: '0.01', Ts: '0.1' }, ui: ui || { si: true } };
}
function run(params, rows, ui, tEnd) {
  const m = model(params, rows, ui, tEnd), U = BQ.dims.infer(m), c = BQ.engine.compile(m, { tEnd: tEnd || 1 });
  if (!c.sys) return { err: c.errors, U, m, codes: U.warns.map((w) => w.block + ':' + w.code) };
  const r = BQ.engine.simulate(c.sys, { tEnd: tEnd || 1, method: 'auto' }), Y = (id, k) => r.Y[c.sys.signals.find((s) => s.block === id && s.k === (k || 0)).idx];
  return { m, U, r, si: (id, k) => { const y = Y(id, k); return y[y.length - 1]; }, at0: (id) => Y(id)[0], shown: (id, k) => { const y = Y(id, k); return y[y.length - 1] * U.of(id, k).conv; }, codes: U.warns.map((w) => w.block + ':' + w.code) };
}

// --- the question asked: T in minutes, and something divided by it
{ const r = run('V = 20 [l]', [['T', 'src', { C: '5' }, 'min'], ['V1', 'src', { C: 'V' }], ['q', 'div', {}, 'l/min', 'V1', 'T'], ['i', 'fn', { f: '1/u' }, '', 'T']]);
  ok('5 in a block in min is 300 s on the wire, and is shown 5 min', r.si('T') === 300 && near(r.shown('T'), 5), [r.si('T'), r.shown('T')]);
  ok('dividing by it divides by 300; 20 l / 5 min is shown 4 l/min', near(r.si('i'), 1 / 300) && near(r.shown('q'), 4) && !r.codes.length, [r.si('i'), r.shown('q'), r.codes]); }
{ const r = run('T = 5 [min]\nk = 5\nN = 2*k', [['a', 'src', { C: 'T' }, 'min'], ['b', 'src', { C: 'k' }, 'min'], ['c', 'src', { C: 'N/2' }, 'min'], ['d', 'src', { C: 'T/2 + T/2' }, 'h']]);
  ok('a parameter with a unit is not converted twice; one without unit is a number like another', ['a', 'b', 'c', 'd'].every((x) => near(r.si(x), 300)) && near(r.shown('d'), 5 / 60), ['a', 'b', 'c', 'd'].map((x) => r.si(x))); }

// --- every kind of source
for (const [p, want] of [[{ kind: 'echelon', t0: '0.5', before: '1', after: '3' }, 3], [{ kind: 'rampe', t0: '0', v0: '1', slope: '2' }, 3], [{ kind: 'sinus', A: '2', f: '0.25', off: '1', t0: '0' }, 3], [{ kind: 'creneau', low: '0', high: '3', T: '4', t0: '0' }, 3], [{ kind: 'trapeze', low: '1', high: '3', t0: '0', tr: '0.5', pw: '2', tf: '1', T: '9' }, 3], [{ kind: 'impulsion', H: '3', t0: '0.5', d: '2' }, 3], [{ kind: 'bruit', law: 'unif', lo: '2.999999', hi: '3.000001' }, 3], [{ kind: 'formule', fx: '1 + 2*t' }, 3]]) {
  const r = run('', [['a', 'src', p, 'bar']]); ok(`source ${p.kind}: its numbers are bars, the wire is in Pa`, near(r.si('a'), want * 1e5, 1e-6) && near(r.shown('a'), want, 1e-6), r.err || r.si('a')); }
{ const r = run('', [['a', 'env', { q: 'pv', peak: '3', hour: '12' }, 'kW'], ['b', 'env', { q: 'pv', peak: '3', hour: '12', unit: 'W' }, 'W'], ['t', 'env', { q: 'temp' }, '°C']]);
  ok('a weather source: kW or W written on it, the same watts on the wire', r.si('a') > 100 && near(r.si('a'), r.si('b')) && near(r.shown('a') * 1000, r.shown('b')), [r.si('a'), r.si('b')]);
  ok('°C has no offset: shown as it is computed', r.U.of('t').conv === 1); }

// --- the other fields: in the unit of the output, or of the input they are compared with
{ const r = run('', [['a', 'src', { C: '0.5' }, 'bar'], ['i', 'integ', { x0: '36' }, 'km/h', 'z'], ['z', 'src', { C: '0' }], ['l', 'integ', { x0: '9', lim: true, lo: '0', hi: '2' }, 'kW·h', 'z'], ['s', 'sat', { hi: '0.3' }, '', 'a'], ['s2', 'sat', { hi: '20' }, 'kPa', 'a'], ['d', 'dz', { hi: '0.2' }, '', 'a'],
    ['c1', 'seuil', { s: '0.4' }, '', 'a'], ['c2', 'seuil', { s: '0.6' }, '', 'a'], ['r', 'relay', { uh: '0.4', ul: '0.1', yh: '3', yl: '0' }, 'l/min', 'a'], ['tb', 'table', { pts: '0 0; 1 10' }, 'cm', 'a'], ['w', 'commut', { s: '0.4' }, '', 'a', 'a', 'z'], ['td', 'tdelay', { tau: '5', y0: '2' }, '', 'a'], ['t1', 'delay', { y0: '2' }, 'mbar', 'a'], ['g', 'gain', { k: '2' }, '', 'a']]);
  ok('nothing in error', !r.err, r.err);
  ok('integrator: 36 km/h is 10 m/s; its limits in its unit', near(r.si('i'), 10) && near(r.si('l'), 2 * 3.6e6), [r.si('i'), r.si('l')]);
  ok('saturation, dead zone: in the unit of the block, or of what comes in', near(r.si('s'), 3e4) && near(r.si('s2'), 2e4) && near(r.si('d'), 3e4), ['s', 's2', 'd'].map((x) => r.si(x)));
  ok('threshold, relay, switch: compared in the unit of what comes in', r.si('c1') === 1 && r.si('c2') === 0 && near(r.shown('r'), 3) && near(r.si('r'), 5e-5) && near(r.si('w'), 5e4), ['c1', 'c2', 'r', 'w'].map((x) => r.si(x)));
  ok('table: x in the unit of the input, y in that of the output', near(r.si('tb'), 0.05) && near(r.shown('tb'), 5), r.si('tb'));
  ok('delays: the value before', near(r.si('td'), 2e5) && near(r.at0('t1'), 200), [r.si('td'), r.at0('t1')]);
  ok('twice a pressure in bar is shown in bar', r.U.of('g').auto === 'bar' && near(r.shown('g'), 1)); }
{ const r = run('', [['a', 'src', { C: '1' }, 'min'], ['f', 'fn', { f: '3' }, 'min', 'a'], ['g', 'fn', { f: '2*u' }, 'min', 'a'], ['h', 'ifelse', { c1: 'u > 0', y1: '20', els: '0' }, 'l/min', 'a'], ['v', 'src', { C: '2' }, 'm/s'], ['tf', 'tf', { num: '1', den: '1 0', ic: '3' }, 'km', 'v']]);
  ok('a formula: a value alone is in the unit of the block, what reads a signal is in SI', near(r.si('f'), 180) && near(r.si('g'), 120) && near(r.shown('h'), 20), ['f', 'g', 'h'].map((x) => r.si(x)));
  ok('initial value of a transfer function', near(r.at0('tf'), 3000), r.at0('tf')); }
{ const r = run('u = 7\nx = 4', [['a', 'src', { C: '1' }, 'min'], ['f', 'fn', { f: 'u' }, 'min', 'a']]);
  ok('a parameter called u does not make the input of a formula a number', near(r.si('f'), 60), r.si('f')); }
{ const m = model('', [['a', 'src', { C: '36' }, 'km/h']]); m.blocks.push({ id: 'e', type: 'ss', x: 300, y: 80, name: '', unit: '', p: BQ.blocks.create('ss', { mode: 'nl', in: 'u', out: 'x [km], v [km/h]', nl: "x' = u\nv = u\nx(0) = 0" }).p }); m.wires.push({ id: 'w', from: ['a', 0], to: ['e', 0] });
  const c = BQ.engine.compile(m, { tEnd: 100 }), U = BQ.dims.infer(m), r = BQ.engine.simulate(c.sys, { tEnd: 100, method: 'auto' }), y = (k) => { const Y = r.Y[c.sys.signals.find((s) => s.block === 'e' && s.k === k).idx]; return Y[Y.length - 1] * U.of('e', k).conv; };
  ok('state equations: written in SI, each output shown in its unit', near(y(0), 1, 1e-6) && near(y(1), 36), [y(0), y(1)]); }

// --- what is said
{ const r = run('p1 = 3 [bar]', [['a', 'src', { C: '2' }, 'bar'], ['f', 'fn', { f: '(u > 3)*u' }, '', 'a'], ['g', 'fn', { f: '(u > p1)*u' }, '', 'a'], ['h', 'fn', { f: 'max(u, 0)' }, '', 'a'], ['u', 'src', { C: '5' }], ['k', 'gain', { k: '2' }, 'bar', 'u'], ['b', 'src', { C: 'p1' }], ['s', 'sum', { signs: '++' }, '', 'a', 'b']]);
  ok('a number compared with a signal shown in bar; numbers without unit shown in bar — and nothing else', r.codes.join() === 'f:lit,k:si', r.codes);
  ok('bars and pascals add up', near(r.shown('s'), 5) && near(r.si('s'), 5e5), r.si('s'));
  for (const l of ['fr', 'en', 'es']) for (const w of r.U.warns) { BQ.missing.clear(); const x = BQ.dims.text(w, l); ok(`« ${w.code} » is said in ${l}`, BQ.missing.size === 0 && !/\{\d\}|undefined/.test(x), x); } }
{ const rows = [['a', 'src', { C: '5' }, 'min'], ['g', 'gain', { k: '2' }, '', 'a'], ['x', 'sum', { signs: '++' }, 'bar', 'a', 'g']], on = run('', rows), off = run('', rows, { si: true, units: false });
  ok('the switch « Check the units » turns off what is said, not a conversion', on.codes.length > 0 && !off.codes.length && off.si('a') === 300 && near(off.shown('a'), 5) && off.U.of('g').auto === '', [on.codes, off.codes]); }

// --- diagrams from before
const old = (params, rows, ui) => BQ.dims.matters(model(params, rows, ui || {}));
ok('an old diagram: a field that is not read does not count (limits of an integrator without limits, the levels of a source of another kind)',
  !old('v0 = 3 [m/s]\na = 1 [m/s²]', [['a', 'src', { C: 'a', after: '7' }, 'm/s²'], ['v', 'integ', { x0: 'v0', hi: '1' }, 'km/h', 'a']]));
ok('… noise and a formula of t do count', old('', [['n', 'src', { kind: 'bruit' }, 'min']]) && old('', [['n', 'src', { kind: 'formule', fx: 't + 1' }, 'min']]));
ok('… and does when it is', old('v0 = 3 [m/s]\na = 1 [m/s²]', [['a', 'src', { C: 'a' }, 'm/s²'], ['v', 'integ', { x0: 'v0', hi: '1', lim: true }, 'km/h', 'a']]));
ok('from before: 5 in min makes a difference', old('', [['a', 'src', { C: '5' }, 'min']]));
ok('from before: a chain in kW with its 1/3600 too', old('', [['a', 'env', { q: 'pv' }, 'kW'], ['g', 'gain', { k: '1/3600' }, '', 'a']]));
ok('from before: an initial value typed in m/s under km/h', old('v0 = 3 [m/s]', [['a', 'src', { C: 'v0' }], ['d', 'deriv', {}, '', 'a'], ['i', 'integ', { x0: '5' }, 'km/h', 'd']]));
ok('from before: SI units, numbers alone, parameters with units shown in others: none', !old('p0 = 2 [bar]', [['a', 'src', { C: '5' }, 'V'], ['b', 'gain', { k: '3' }, 'A', 'a'], ['p', 'src', { C: 'p0' }, 'bar'], ['g', 'gain', { k: '2' }, '', 'p'], ['z', 'src', { C: '5' }]]));
ok('from before, checks switched off: a label that was not converted', old('p0 = 2 [bar]', [['p', 'src', { C: 'p0' }, 'bar']], { units: false }));
{ const rows = [['a', 'src', { C: '5' }, 'min'], ['i', 'fn', { f: '1/u' }, '', 'a']], r = run('', rows, {}), z = run('', rows, { si: false });
  ok('… and it is computed as it was', r.si('a') === 5 && z.si('i') === 0.2 && r.shown('a') === 5); }
for (const ex of BQ.examples.list()) { const m = ex.build(), U = BQ.dims.infer(m); ok(`example ${ex.id}: in SI, nothing to say`, m.ui.si === true && !U.warns.length, U.warns); }
{ const f = (id) => { const m = BQ.examples.list().find((e) => e.id === id).build(), U = BQ.dims.infer(m), c = BQ.engine.compile(m, { tEnd: +m.sim.tEnd }), r = BQ.engine.simulate(c.sys, { tEnd: +m.sim.tEnd, method: 'auto' }), b = m.blocks[m.blocks.length - 1], Y = r.Y[c.sys.signals.find((s) => s.block === b.id).idx]; return [Y[0] * U.of(b.id).conv, Math.max(...Y) * U.of(b.id).conv, Y[Y.length - 1] * U.of(b.id).conv]; };
  const b = f('batterie'), e = f('eolien'); ok('solar battery: from 5 kW·h, never above 10; wind farm: some hundreds of MW·h', near(b[0], 5) && b[1] <= 10 + 1e-6 && b[1] > 6 && e[2] > 50 && e[2] < 1000, [b, e]); }
{ const m = model('', [['a', 'src', { C: '5' }, 'min']], {}), a = check(BQ, JSON.stringify(m)); m.ui.si = true; const z = check(BQ, JSON.stringify(m));
  ok('tools/check.js: a file that does not say « si » is told so', a.warnings.some((w) => /"si": true/.test(w)) && a.signals[0].end === 5 && !z.warnings.length && z.signals[0].end === 300, [a.warnings, z.warnings]); }

console.log(fails ? fails + ' FAILED of ' + count : 'signals in SI: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
