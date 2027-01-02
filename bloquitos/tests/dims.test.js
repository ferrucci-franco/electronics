// The units of the signals (js/dims.js): what is deduced, what is said, what is shown in another unit — and what
// must never be said: a number written without unit is not a mistake.
// The chains written here have no « si »: they follow the rule of the diagrams from before (js/dims.js), which must go
// on giving the results it gave. The rule of today, every signal in SI, is in tests/si.test.js.
// Run: node tests/dims.test.js
'use strict';
globalThis.katex = require('../js/vendor/katex/katex.min.js');
globalThis.TextNote = require('../js/textnote.js');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'examples', 'reader', 'dims']) require('../js/' + f + '.js');
const BQ = globalThis.BQ, U = BQ.units, { check } = require('../tools/check.js');
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1e-30);
/** a chain of blocks: [id, type, p, unit, inputs…] — the inputs are ids (output 0) */
function model(params, rows) {
  const blocks = [], wires = [];
  rows.forEach(([id, type, p, unit, ...ins], i) => { const b = BQ.blocks.create(type, type === 'src' ? { kind: (p && p.kind) || 'constante' } : {}); Object.assign(b.p, p || {}); BQ.reader.fix(Object.assign(b, { id, x: 40 + 120 * i, y: 80, name: id, unit: unit || '' })); blocks.push(b); ins.forEach((s, k) => { if (s) wires.push({ id: 'w' + id + k, from: [s, 0], to: [id, k] }); }); });
  return { app: 'bloquitos', v: 1, name: 't', params, blocks, wires, notes: [], plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '1', method: 'auto', h: '0.01', Ts: '0.1' }, ui: {} };
}
const run = (params, rows) => { const m = model(params, rows), R = BQ.dims.infer(m, BQ.params.build(m.params)); return { m, R, codes: R.warns.map((w) => w.block + ':' + w.code + (w.param ? ':' + w.param : '')), of: (id) => R.of(id), unit: (id) => { const v = R.sig.get(id + ':0'); return !v ? '?' : v.w ? 'number' : BQ.dims.name(v) + (v.s ? ' (guess)' : ''); } }; };
const P = 'F = 10 [N]\nm = 2 [kg]\nc = 4 [N·s/m]\nk = 40 [N/m]\nv0 = 3 [m/s]\np0 = 2 [bar]\nA = 10 [cm²]\nτ = 2 [s]\nθ0 = 30 [°]\nω = 5 [rad/s]\nKp = 3\nq = 2*Kp';

// --- the examples: nothing to say, nothing shown otherwise than before, and every unit proposed can be written
for (const ex of BQ.examples.list()) {
  const m = ex.build(), R = BQ.dims.infer(m, BQ.params.build(m.params));
  ok(`example ${ex.id}: no unit to complain about`, R.warns.length === 0, R.warns.map((w) => w.block + ': ' + BQ.dims.text(w, 'en')));
  ok(`example ${ex.id}: every signal is shown as it is computed, in SI, or converted to the unit shown (kW)`, m.blocks.every((b) => { const o = R.of(b.id); return near(o.conv * BQ.dims.factor(o.unit || o.auto), 1); }));
  for (const b of m.blocks) { const o = R.of(b.id); if (o.auto) { const u = U.parse(o.auto); ok(`example ${ex.id}, ${b.id}: the unit proposed (${o.auto}) can be written, and is the one found`, !u.err && BQ.expr.dimEq(u.d, o.value.d) && near(u.f * o.conv, 1) && !b.unit); } }
}
{ const ex = (id) => { const m = BQ.examples.list().find((e) => e.id === id).build(); return BQ.dims.infer(m, BQ.params.build(m.params)); };
  const a = ex('msd'), b = ex('rc'), c = ex('thermostat'), d = ex('echantillonne');
  ok('mass–spring: the sum of the forces is in N, the two feedbacks too', a.of('b2').auto === 'N' && a.of('b6').auto === 'N' && a.of('b7').auto === 'N');
  ok('RC: what enters the integrator is in V/s', b.of('b3').auto === 'V/s', b.of('b3').auto);
  ok('thermostat: K/s before the integrator; the relay gives a number', c.of('b6').auto === 'K/s' && c.sig.get('b3:0').w);
  ok('a diagram of numbers only: nothing is proposed', ['b1', 'b2', 'b3', 'b4', 'b5'].every((id) => d.of(id).auto === ''));
}

// --- what is deduced
{ const r = run(P, [['f', 'src', { kind: 'echelon', after: 'F' }], ['s', 'sum', { signs: '+--' }, '', 'f', 'gc', 'gk'], ['a', 'gain', { k: '1/m' }, '', 's'], ['v', 'integ', { x0: 'v0' }, '', 'a'], ['x', 'integ', {}, '', 'v'], ['gc', 'gain', { k: 'c' }, '', 'v'], ['gk', 'gain', { k: 'k' }, '', 'x'], ['d', 'deriv', {}, '', 'a']]);
  ok('a loop: force, acceleration, speed, position — and back in N', ['f', 's', 'a', 'v', 'x', 'gc', 'gk', 'd'].map(r.unit).join(' ') === 'N N m/s² m/s m N N m/s³' && !r.codes.length, [['f', 's', 'a', 'v', 'x', 'gc', 'gk', 'd'].map(r.unit), r.codes]);
  ok('… each proposed where nothing is written', r.of('a').auto === 'm/s²' && r.of('x').auto === 'm'); }
{ const r = run(P, [['u', 'src', { kind: 'echelon', after: 'F' }], ['h', 'tf', { num: '1', den: 'm c k' }, '', 'u'], ['h2', 'tf', { num: 'k', den: 'τ 1' }, '', 'h'], ['z', 'zoh', {}, '', 'h2'], ['dl', 'tdelay', { tau: 'τ' }, '', 'z'], ['ab', 'abs', {}, '', 'dl'], ['sg', 'sign', {}, '', 'ab'], ['sa', 'sat', { hi: 'F' }, '', 'ab']]);
  ok('a transfer function: 1/(m s² + c s + k) turns N into m; k/(τ s + 1) into N', ['h', 'h2', 'z', 'dl', 'ab', 'sg', 'sa'].map(r.unit).join(' ') === 'm N N N N number N' && !r.codes.length, [['h', 'h2', 'z', 'dl', 'ab', 'sg', 'sa'].map(r.unit), r.codes]); }
{ const r = run(P, [['u', 'src', { kind: 'constante', C: 'v0' }], ['f', 'fn', { f: 'm*u^2/2' }, '', 'u'], ['g', 'fn', { f: 'sqrt(2*u/m)' }, '', 'f'], ['h', 'fn', { f: 'k*sin(ω*t)*u1/u2', n: '2' }, '', 'u', 'g'], ['w', 'fn', { f: '(u > v0)*F + max(u, v0)*c' }, '', 'u']]);
  ok('an expression: m u²/2 is a J, its root a speed again, comparisons and max too', ['f', 'g', 'h', 'w'].map(r.unit).join(' ') === 'J m/s N/m N' && !r.codes.length, [['f', 'g', 'h', 'w'].map(r.unit), r.codes]); }
{ const r = run(P, [['a', 'src', { kind: 'sinus', A: 'F', f: '1/τ' }], ['b', 'src', { kind: 'rampe', slope: 'v0' }], ['c', 'src', { kind: 'formule', fx: 'v0*t' }], ['d', 'src', { kind: 'creneau', high: 'p0', T: 'τ' }], ['e', 'src', { kind: 'bruit', sigma: 'F' }], ['f', 'src', { kind: 'impulsion', H: 'F', d: 'τ' }], ['g', 'src', { kind: 'trapeze', high: 'k' }]]);
  ok('the sources: the unit of their amplitude; a slope in m/s gives m', ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(r.unit).join(' ') === 'N m m Pa N N N/m' && !r.codes.length, [['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(r.unit), r.codes]); }
{ const r = run(P, [['u', 'src', { kind: 'constante', C: 'F' }], ['v', 'src', { kind: 'constante', C: 'v0' }], ['p', 'prod', {}, '', 'u', 'v'], ['d', 'div', {}, '', 'u', 'v'], ['mm', 'minmax', {}, '', 'u', 'p2'], ['p2', 'gain', { k: '2*k/k' }, '', 'u'], ['sw', 'commut', {}, '', 'u', 'se', 'p2'], ['se', 'seuil', { s: 'v0' }, '', 'v'], ['rl', 'relay', { uh: 'F', ul: '-F', yh: 'v0', yl: '0' }, '', 'u'], ['fr', 'fric', { Fc: 'F', Fs: '2*F' }, '', 'iv', 'u'], ['iv', 'integ', {}, 'm/s', 'd2'], ['d2', 'gain', { k: '1/m' }, '', 'u'], ['tb', 'table', {}, '', 'u'], ['dy', 'delay', {}, '', 'u'], ['dn', 'delayn', {}, '', 'u'], ['dz', 'dz', { hi: 'F' }, '', 'u']]);
  ok('the other blocks: a product (W), a quotient, the switch, the relay (its outputs), friction, the delays', ['p', 'd', 'mm', 'sw', 'se', 'rl', 'fr', 'tb', 'dy', 'dn', 'dz'].map(r.unit).join(' ') === 'W kg/s N N number m/s N number N N N' && !r.codes.length, [['p', 'd', 'mm', 'sw', 'se', 'rl', 'fr', 'tb', 'dy', 'dn', 'dz'].map(r.unit), r.codes]); }
{ const m = model(P, [['u', 'src', { kind: 'constante', C: 'F' }]]); m.blocks.push({ id: 'e', type: 'ss', x: 300, y: 80, p: { mode: 'nl', in: 'u', out: 'x [m], v [km/h], y', nl: "x' = v\nv' = u\ny = x\nx(0) = 0\nv(0) = 0" }, name: '', unit: '' }, Object.assign(BQ.blocks.create('gain', {}), { id: 'g', x: 500, y: 80, name: '', unit: '', p: { k: 'k' } }), Object.assign(BQ.blocks.create('gain', {}), { id: 'h', x: 500, y: 160, name: '', unit: '', p: { k: 'k' } }));
  m.wires.push({ id: 'w1', from: ['u', 0], to: ['e', 0] }, { id: 'w2', from: ['e', 0], to: ['g', 0] }, { id: 'w3', from: ['e', 2], to: ['h', 0] });
  const R = BQ.dims.infer(m, BQ.params.build(m.params));
  ok('state equations: not looked into — their outputs carry the units written beside them, the others nothing', BQ.dims.name(R.sig.get('e:0')) === 'm' && R.sig.get('e:1').u === 'km/h' && !R.sig.get('e:2') && R.of('g').auto === 'N' && R.of('h').auto === '' && !R.warns.length, [...R.sig.entries()]); }

// --- what is said
const said = (name, params, rows, want) => { const r = run(params, rows); ok(name, JSON.stringify(r.codes) === JSON.stringify(want), r.codes); return r; };
said('a sum of a force and a speed', P, [['a', 'src', { C: 'F' }], ['b', 'src', { C: 'v0' }], ['s', 'sum', { signs: '++' }, '', 'a', 'b']], ['s:dim']);
said('a unit written that is of another quantity: said once, where it is — the blocks after it are not', P, [['a', 'src', { C: 'F' }], ['g', 'gain', { k: '1/m' }, 'm/s', 'a'], ['v', 'integ', { x0: 'v0' }, 'm/s', 'g'], ['x', 'integ', {}, 'm', 'v']], ['g:decl']);
said('an initial value of another quantity', P, [['a', 'src', { C: 'F' }], ['g', 'gain', { k: '1/m' }, '', 'a'], ['v', 'integ', { x0: 'F' }, '', 'g']], ['v:dim:x0']);
said('a limit of another quantity; a threshold; the levels of a relay', P, [['a', 'src', { C: 'F' }], ['s', 'sat', { hi: 'v0' }, '', 'a'], ['t', 'seuil', { s: 'v0' }, '', 'a'], ['r', 'relay', { uh: 'v0', ul: '-v0', yh: 'F', yl: 'k' }, '', 'a']], ['s:dim:hi', 't:dim:s', 'r:dim:uh', 'r:dim:ul', 'r:dim:yl']);
said('the sine of a length; a force compared with a speed', P, [['a', 'src', { C: 'F' }], ['f', 'fn', { f: 'sin(u/k)' }, '', 'a'], ['g', 'fn', { f: '(u > v0)*2' }, '', 'a']], ['f:fn', 'g:dim']);
said('a duration that is not a time, a frequency that is not one', P, [['a', 'src', { kind: 'echelon', t0: 'F', after: 'F' }], ['b', 'src', { kind: 'sinus', f: 'τ' }], ['c', 'tdelay', { tau: 'k' }, '', 'a'], ['d', 'deriv', { mode: 'filt', tau: 'm' }, '', 'a']], ['a:time:t0', 'b:freq:f', 'c:time:tau', 'd:time:tau']);
said('the coefficients of a transfer function that do not go together', P, [['a', 'src', { C: 'F' }], ['h', 'tf', { num: '1', den: 'm k c' }, '', 'a']], ['h:dim:den']);
said('the two levels of a source', P, [['a', 'src', { kind: 'echelon', before: 'v0', after: 'F' }], ['b', 'src', { kind: 'sinus', A: 'F', off: 'v0' }]], ['a:dim:after', 'b:dim:off']);
{ const r = said('the same quantity in two units: numbers said to be bars, added to pascals', P, [['a', 'src', { C: '2' }, 'bar'], ['b', 'src', { C: 'p0' }], ['s', 'sum', { signs: '++' }, '', 'a', 'b']], ['s:scale']);
  ok('… and it is said with the two units', /bar/.test(BQ.dims.text(r.R.warns[0], 'en')) && /Pa/.test(BQ.dims.text(r.R.warns[0], 'en')), BQ.dims.text(r.R.warns[0], 'en')); }
{ const r = run(P, [['a', 'src', { C: 'F' }], ['b', 'src', { C: 'v0' }], ['s', 'sum', { signs: '++' }, '', 'a', 'b'], ['g', 'gain', { k: '1/m' }, 'm/s', 'a'], ['f', 'fn', { f: 'sin(u)' }, '', 'a'], ['e', 'src', { kind: 'echelon', t0: 'F' }]]);
  for (const l of ['fr', 'en', 'es']) for (const w of r.R.warns) { BQ.missing.clear(); const s = BQ.dims.text(w, l); ok(`« ${w.code} » is said in ${l}`, BQ.missing.size === 0 && s.length > 15 && !/\{\d\}/.test(s) && !/undefined/.test(s), s); }
  ok('a number without unit is named so', /no unit/.test(BQ.dims.text({ block: 'x', code: 'dim', args: ['', 'N'] }, 'en'))); }
{ const r = run(P, [['a', 'src', { C: 'F' }], ['b', 'src', { C: 'v0' }], ['s', 'sum', { signs: '+++' }, '', 'a', 'b', 's2'], ['s2', 'gain', { k: 'k' }, '', 's']]);
  ok('a loop that cannot agree: it ends, and it is said', r.codes.length >= 1 && r.codes.every((c) => /dim/.test(c)), r.codes); }

// --- what is never said: a number without unit adopts
const quiet = (name, params, rows, units) => { const r = run(params, rows); ok(name + ': nothing said', r.codes.length === 0, r.codes); if (units) ok(name + ': ' + units, rows.map((q) => r.unit(q[0])).join(' | ') === units, rows.map((q) => r.unit(q[0])).join(' | ')); return r; };
quiet('numbers everywhere', '', [['a', 'src', { kind: 'echelon', after: '5' }], ['s', 'sum', { signs: '+-' }, '', 'a', 'i'], ['g', 'gain', { k: '3' }, '', 's'], ['i', 'integ', {}, '', 'g'], ['h', 'tf', { num: '1', den: '1 2 1' }, '', 'i'], ['f', 'fn', { f: 'sin(2*pi*50*t) + u^2' }, '', 'h']], 'number | number | number | number | number | number');
quiet('a sine is a number: it takes the unit written, or that of what multiplies it', P, [['a', 'src', { kind: 'formule', fx: 'sin(2*pi*50*t)' }, 'V'], ['b', 'src', { kind: 'formule', fx: 'F*sin(ω*t) + F/2' }], ['c', 'fn', { f: '3*exp(-t/τ)*u' }, '', 'b'], ['d', 'fn', { f: 'k*atan2(u, F)' }, '', 'b']], 'V | N | N (guess) | N/m');
quiet('numbers with a unit written on the blocks: the unit says what they are', '', [['a', 'src', { kind: 'echelon', after: '5' }, 'V'], ['g', 'gain', { k: '3' }, 'A', 'a'], ['i', 'integ', {}, 'C', 'g'], ['h', 'tf', { num: '2', den: '0.5 1' }, 'm/s', 'i'], ['f', 'fn', { f: '3*t' }, 'm'], ['f2', 'fn', { f: 'sin(2*pi*50*t)' }, 'V'], ['s', 'sum', { signs: '++' }, '', 'a', 'f2']], 'V | A | C | m/s | m | V | V');
quiet('a gain without unit on a known signal is a guess: a unit written after it wins', P, [['a', 'src', { C: 'F' }], ['g', 'gain', { k: '3' }, '', 'a'], ['g2', 'gain', { k: 'Kp' }, 'm', 'a'], ['g3', 'gain', { k: 'q' }, '', 'a'], ['s', 'sum', { signs: '++' }, '', 'g', 'v'], ['v', 'src', { C: 'v0' }]], 'N | N (guess) | m | N (guess) | m/s | m/s');
quiet('the order of the factors changes nothing', P, [['a', 'src', { C: 'F' }], ['b', 'src', { C: 'F' }], ['f1', 'fn', { f: '2*u/m' }, '', 'a'], ['f2', 'fn', { f: 'u/m*2' }, '', 'a'], ['f3', 'fn', { f: '(u1 + u2)*3', n: '2' }, '', 'a', 'b'], ['f4', 'fn', { f: '3*(u1 + u2)/m', n: '2' }, '', 'a', 'b'], ['f5', 'fn', { f: 'u*2' }, '', 'a']], 'N | N | m/s² | m/s² | N (guess) | m/s² | N (guess)');
quiet('a number beside a parameter with a unit is only a number', P, [['a', 'src', { C: '2*F' }], ['g', 'gain', { k: '1/m' }, 'm/s²', 'a'], ['h', 'gain', { k: 'c/(2*sqrt(k*m))' }, '', 'g'], ['i', 'gain', { k: '2*pi/τ' }, '', 'g']], 'N | m/s² | m/s² | m/s³');
quiet('zero, a limit, an initial value written as numbers', P, [['a', 'src', { kind: 'echelon', before: '0', after: 'F' }], ['s', 'sat', { hi: '100', lo: '0', sym: false }, '', 'a'], ['g', 'gain', { k: '1/m' }, '', 's'], ['i', 'integ', { x0: '1.5', lim: true, lo: '0', hi: '10' }, '', 'g'], ['f', 'fn', { f: 'u + 1' }, '', 'i'], ['d', 'tdelay', { tau: '0.5', y0: '0' }, '', 'f']], 'N | N | m/s² | m/s | m/s | m/s');
quiet('°C and K are the same; an angle has no dimension', 'Ta = 20 [°C]\nΔ = 2 [K]\nθ0 = 30 [°]\nω = 5 [rad/s]', [['a', 'src', { C: 'Ta' }, '°C'], ['b', 'src', { C: 'Δ' }], ['s', 'sum', { signs: '++' }, 'K', 'a', 'b'], ['w', 'src', { C: 'ω' }, 'rad/s'], ['th', 'integ', { x0: 'θ0' }, 'rad', 'w'], ['f', 'fn', { f: 'sin(u)' }, '', 'th']]);
quiet('a unit that cannot be read is not a unit', P, [['a', 'src', { C: 'F' }, 'zorglub'], ['g', 'gain', { k: '1/m' }, '', 'a']], 'N | m/s²');
quiet('nothing connected, a parameter that does not exist: nothing is known, nothing is said', P, [['g', 'gain', { k: 'nope' }, '', null], ['s', 'sum', { signs: '++' }, '', null, 'g'], ['i', 'integ', { x0: '(' }, '', 's']], '? | ? | ?');

// --- shown in another unit
{ const r = run(P, [['p', 'src', { C: 'p0' }, 'bar'], ['f', 'gain', { k: 'A' }, 'kN', 'p'], ['a', 'gain', { k: '1/m' }, '', 'f'], ['v', 'integ', { x0: 'v0' }, 'km/h', 'a'], ['w', 'src', { C: 'ω' }, 'tr/min'], ['th', 'integ', { x0: 'θ0' }, '°', 'w'], ['x', 'integ', {}, 'mm', 'v'], ['e', 'gain', { k: 'F' }, 'kJ', 'x']]);
  const c = (id) => r.of(id).conv;
  ok('computed in SI, shown in the unit written: Pa → bar, N → kN, m/s → km/h, rad/s → tr/min, rad → °, m → mm, J → kJ', near(c('p'), 1e-5) && near(c('f'), 1e-3) && near(c('v'), 3.6) && near(c('w'), 60 / (2 * Math.PI)) && near(c('th'), 180 / Math.PI) && near(c('x'), 1000) && near(c('e'), 1e-3) && c('a') === 1 && !r.codes.length, [['p', 'f', 'v', 'w', 'th', 'x', 'e', 'a'].map(c), r.codes]);
  ok('… and the unit of the computation is still proposed after them', r.of('a').auto === 'm/s²'); }
{ const r = run(P, [['p', 'src', { C: '2' }, 'bar'], ['f', 'gain', { k: 'A' }, 'N', 'p'], ['g', 'gain', { k: 'A' }, '', 'p'], ['q', 'sat', { hi: '3' }, '', 'p'], ['n', 'src', { C: '50' }, '%'], ['h', 'gain', { k: 'F' }, 'N', 'n']]);
  ok('numbers said to be bars are shown as they are — and what is computed from them is put right: 2 bar × 10 cm² = 200 N', r.of('p').conv === 1 && near(r.of('f').conv, 1e5) && r.of('g').auto === '' && r.of('q').auto === 'bar' && near(r.of('h').conv, 0.01) && !r.codes.length, [r.of('p').conv, r.of('f').conv, r.of('g').auto, r.of('q').auto, r.of('h').conv, r.codes]); }
{ const r = run('', [['a', 'src', { C: '5' }, 'V'], ['g', 'gain', { k: '1000' }, 'mV', 'a'], ['h', 'gain', { k: '2' }, 'mV', 'g']]);
  ok('numbers only: no unit written ever changes what is shown', r.of('a').conv === 1 && r.of('g').conv === 1 && r.of('h').conv === 1 && !r.codes.length, [r.of('g').conv, r.of('h').conv, r.codes]); }
{ const r = run(P, [['a', 'src', { C: 'F' }, 'm/s']]);
  ok('a unit of another quantity converts nothing', r.of('a').conv === 1 && r.codes.join() === 'a:decl'); }

// --- units: what is proposed can be read back
for (const [u, w] of [['1/(V·s)', '1/(V·s)'], ['s/V', 's/V'], ['1/(N·s)', '1/(N·s)'], ['s/m', 's/m'], ['1/V', 'V⁻¹']]) ok(`${u} is written back with its named unit, not with m, kg, s, A`, U.dimStr(U.parse(u).d) === w, U.dimStr(U.parse(u).d));
for (const u of ['m/s²', 'V/s', 'K/s', 'N·s', 'Pa/s', 'J', 'W', 'kg·m²', 's⁻¹', 'm³/s', 'N/m', 'W/K', 'm/s³', 'kg/s']) { const p = U.parse(u); ok(`the unit ${u} is read, and written back the same`, !p.err && U.dimStr(p.d) === u, p.err ? p : U.dimStr(p.d)); }
ok('exponents written small are read', !U.parse('m²·kg/(s⁴·A)').err && BQ.expr.dimEq(U.parse('m²·kg/(s⁴·A)').d, U.parse('V/s').d) && BQ.expr.dimEq(U.parse('s⁻²').d, [0, 0, -2, 0, 0, 0, 0]));

// --- the checker says the same
{ const m = model(P, [['a', 'src', { C: 'F' }], ['b', 'src', { C: 'v0' }], ['s', 'sum', { signs: '++' }, '', 'a', 'b']]);
  const R = check(BQ, JSON.stringify(m));
  ok('tools/check.js: the units that do not agree are warnings — the diagram still passes', R.ok && R.warnings.some((w) => /^units, block "s" \(sum.*different quantities.*N and m\/s/.test(w)), R.warnings);
  m.ui.units = false;
  ok('… unless the diagram turns the checking off', check(BQ, JSON.stringify(m)).warnings.length === 0); }
{ const src = require('fs').readFileSync(require('path').join(__dirname, '../js/dims.js'), 'utf8'), rules = new Set([...src.split('const RULES = {')[1].split('/** what is written')[0].matchAll(/^      (\w+): /gm)].map((x) => x[1]));
  ok('every type of block has its rule (state equations apart, and the boxes, which are opened first)', Object.keys(BQ.blocks.DEFS).every((t) => t === 'ss' || BQ.sub.TYPES.includes(t) || rules.has(t)), Object.keys(BQ.blocks.DEFS).filter((t) => t !== 'ss' && !rules.has(t))); }

// --- a signal whose unit is not known: a diagram written with units (an integrator with an operational amplifier,
// as an assistant wrote it) keeps nothing to say when its source is replaced by one without unit
{ const PO = 'Rin = 10 [kΩ]\nRf = 100 [kΩ]\nC = 10 [µF]\nE = 0.5 [V]';
  const rows = (src) => [src, ['gin', 'gain', { k: '1/Rin' }, 'A', 'ue'], ['sum', 'sum', { signs: '++' }, 'A', 'gin', 'gf'], ['gc', 'gain', { k: '-1/C' }, 'V/s', 'sum'], ['us', 'integ', { x0: '0' }, 'V', 'gc'], ['gf', 'gain', { k: '1/Rf' }, 'A', 'us']];
  const a = run(PO, rows(['ue', 'src', { kind: 'echelon', t0: '1', before: '0', after: 'E' }, 'V']));
  ok('op-amp integrator, source in V: nothing to say', a.codes.length === 0, a.codes);
  const b = run(PO, rows(['ue', 'src', { kind: 'sinus' }, '']));
  ok('… its source replaced by a sine without unit: still nothing to say — what a signal of unknown unit is multiplied by does not make it known', b.codes.length === 0, b.R.warns.map((w) => w.block + ': ' + BQ.dims.text(w, 'en')));
  ok('… and every signal keeps the unit written on its block, shown as it is computed', ['gin', 'sum', 'gc', 'us', 'gf'].every((id) => b.of(id).conv === 1 && !b.of(id).auto));
  const c = run(PO, [['ue', 'src', { kind: 'sinus' }, ''], ['gin', 'gain', { k: '1/Rin' }, '', 'ue'], ['gc', 'gain', { k: '1/C' }, '', 'ue']]);
  ok('a signal without unit times 1/R, nothing written on the block: the unit proposed is a guess, named as one writes it (S, not F/s; F⁻¹, not Ω/s)', c.codes.length === 0 && c.of('gin').auto === 'S' && c.of('gc').auto === 'F⁻¹', [c.of('gin').auto, c.of('gc').auto]);
  const d = run(PO + '\nI0 = 2 [A]', [['i', 'src', { kind: 'constante', C: 'I0' }, ''], ['g', 'gain', { k: '1/Rin' }, 'A', 'i']]);
  ok('… while a signal that is known is still checked: A times 1/R is not A', JSON.stringify(d.codes) === '["g:decl"]', d.codes);
  const e = run(PO + '\nI0 = 2 [A]', [['ue', 'src', { kind: 'sinus' }, ''], ['g', 'gain', { k: '1/Rin' }, '', 'ue'], ['i', 'src', { kind: 'constante', C: 'I0' }, ''], ['s', 'sum', { signs: '++' }, '', 'g', 'i'], ['v', 'src', { kind: 'constante', C: 'E' }, ''], ['s2', 'sum', { signs: '++' }, '', 'i', 'v']]);
  ok('a guess gives way in a sum (S + A: nothing said), two known quantities do not (A + V: said)', JSON.stringify(e.codes) === '["s2:dim"]' && e.of('s').auto === 'A', e.codes); }
// --- the names of the units found: the inverse of a named unit, and the siemens
for (const [w, n] of [['1/Ω', 'S'], ['A/V', 'S'], ['1/F', 'F⁻¹'], ['1/H', 'H⁻¹'], ['1/N', 'N⁻¹'], ['1/s', 's⁻¹'], ['1/kg', 'kg⁻¹'], ['V/s', 'V/s'], ['A/F', 'V/s'], ['N/m', 'N/m'], ['K/W', 'K/W']]) {
  const r = U.parse(w), nm = U.dimStr(r.d), back = U.parse(nm);
  ok(`${w} is named ${n}, which can be written back`, nm === n && !back.err && BQ.expr.dimEq(back.d, r.d) && near(back.f, 1), nm);
}

// --- the special sources (weather and energy): numbers, in the unit written on the block
{
  const r = run('', [['s', 'env', { q: 'pv' }, 'kW'], ['g', 'gain', { k: '1/3600' }, '', 's'], ['e', 'integ', {}, '', 'g']]);
  ok('a PV source: nothing to complain about, shown as it is computed', r.R.warns.length === 0 && r.of('s').conv === 1, [r.codes, r.of('s')]);
  const t = run('', [['s', 'env', { q: 'temp' }, '°C'], ['c', 'src', { kind: 'constante', value: '20' }, '°C'], ['d', 'sum', { signs: '+-' }, '', 'c', 's']]);
  ok('a difference between a set point in °C and the outdoor temperature: nothing to say', t.R.warns.length === 0, t.codes);
  const c = check(BQ, JSON.stringify(model('', [['s', 'env', { q: 'wind' }, ''], ['g', 'gain', { k: '2' }, '', 's']])));
  ok('check: a diagram with such a source is right, and its signal has the unit of the quantity', c.ok && c.signals[0].unit === 'm/s' && c.signals[0].max > 0, [c.errors, c.signals]);
}

// --- « Si / Sinon »: its cases are one quantity, its conditions compare one quantity
{
  const I = (p) => run(P, [['s', 'src', { kind: 'constante', C: 'v0' }], ['i', 'ifelse', p, '', 's']]);
  let r = I({ pre: 'a = c*u', c1: 'u > v0', y1: 'a', els: '2*F' }); ok('cases of one unit, through an intermediate value', r.codes.length === 0 && r.unit('i') === 'N', [r.codes, r.unit('i')]);
  ok('a number without unit adopts', I({ c1: 'u > 1', y1: 'F', els: '0' }).codes.length === 0);
  r = I({ c1: 'u > 0', y1: 'F', els: 'm' }); ok('two cases that are not one quantity', r.codes.join() === 'i:dim:if_else', r.codes); ok('… said with the word of the case', /^« sinon »/.test(BQ.dims.text(r.R.warns[0], 'fr')), BQ.dims.text(r.R.warns[0], 'fr'));
  ok('a condition that compares a speed and a force', I({ c1: 'u > F', y1: '1', els: '0' }).codes.length === 1);
}

// --- bool: the unit of a logic signal, written on a block
for (const si of [true, false]) {
  const m = model('F = 10 [N]', [['t', 'src', { kind: 'rampe', slope: '1' }], ['s', 'seuil', { s: '0.5' }, 'bool', 't'], ['f', 'src', { C: 'F' }], ['p', 'prod', {}, '', 's', 'f'], ['n', 'fn', { f: 'NOT u AND u < 1' }, 'bool', 's'], ['bad', 'sum', { signs: '++' }, '', 's', 'f']]);
  m.ui.si = si;
  const R = BQ.dims.infer(m, BQ.params.build(m.params)), c = R.warns.map((w) => w.block + ':' + w.code);
  ok('bool, si ' + si + ': shown on its wire, no conversion, and a force times it is a force', R.wire('s').block === 'bool' && R.of('s').conv === 1 && R.wire('n').block === 'bool' && R.wire('p').block === 'N' && (!si || R.wire('s').si === 'bool'), [R.wire('s'), R.wire('n'), R.wire('p')]);
  ok('bool, si ' + si + ': only its sum with a force is said', c.join() === 'bad:dim', c);
}

console.log(fails ? `${fails} FAILED of ${count}` : `units of the signals: ${count} checks passed`);
process.exit(fails ? 1 : 0);
