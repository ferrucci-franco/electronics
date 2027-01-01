// The units on the wires: what is said of each signal (js/dims.js, wire) and where the labels stand (js/wirelab.js).
// Run: node tests/wirelab.test.js
'use strict';
globalThis.katex = require('../js/vendor/katex/katex.min.js');
globalThis.TextNote = require('../js/textnote.js');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'examples', 'reader', 'dims', 'wirelab']) require('../js/' + f + '.js');
const BQ = globalThis.BQ;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
/** a chain of blocks: [id, type, p, unit, inputs…] */
function infer(params, rows, ui) {
  const blocks = [], wires = [];
  rows.forEach(([id, type, p, unit, ...ins], i) => {
    const b = BQ.blocks.create(type, type === 'src' ? { kind: (p && p.kind) || 'constante' } : {}); Object.assign(b.p, p || {});
    blocks.push(BQ.reader.fix(Object.assign(b, { id, x: 120 * i, y: 80, name: id, unit: unit || '' })) || b);
    ins.forEach((s, k) => { if (s) wires.push({ id: 'w' + wires.length, from: [s, 0], to: [id, k] }); });
  });
  return BQ.dims.infer({ params, blocks, wires, ui: ui || { si: true } }, BQ.params.build(params));
}
const say = (R, ...ids) => ids.map((id) => { const q = R.wire(id, 0); return q.why ? '?' + q.why.block + (q.why.nowire ? '!' : '') + (q.why.bad ? '*' : '') : q.bare && !q.block ? '-' : q.block + '|' + q.si; }).join('  ');
const is = (name, got, want) => ok(name, got === want, [got, want]);

{ const R = infer('S = 0.5 [m²]', [['qe', 'src', { C: '30' }, 'l/min'], ['g', 'gain', { k: '1/S' }, '', 'qe'], ['h', 'integ', {}, 'cm', 'g'], ['s', 'sat', { hi: '40', lo: '0' }, '', 'qe']]);
  is('30 l/min: m³/s on the wire; what follows is in SI, or in the unit written on it', say(R, 'qe', 'g', 'h', 's'), 'l/min|m³/s  m/s|m/s  cm|m  l/min|m³/s'); }
is('said as the unit written is: rad/s for tr/min, rad for °, N·m for kN·m, Hz for kHz; °C stays; kWh is J',
  say(infer('', [['a', 'src', {}, 'tr/min'], ['b', 'src', {}, '°'], ['c', 'src', {}, 'kN·m'], ['d', 'src', {}, 'kHz'], ['e', 'src', {}, '°C'], ['f', 'src', {}, 'kWh'], ['g', 'src', {}, 'N·m']]), 'a', 'b', 'c', 'd', 'e', 'f', 'g'),
  'tr/min|rad/s  °|rad  kN·m|N·m  kHz|Hz  °C|°C  kWh|J  N·m|N·m');
{ const R = infer('F = 10 [N]', [['a', 'src', { C: '5' }], ['g', 'gain', { k: '3' }, '', 'a'], ['h', 'integ', {}, '', 'g'], ['s', 'seuil', { s: '2' }, '', 'a'], ['f', 'fn', { f: 'sin(u)' }, '', 'a'], ['k', 'gain', { k: '4' }, '', 's'], ['F', 'src', { C: 'F' }], ['r', 'div', {}, '', 'F', 'F'], ['z', 'gain', { k: '2' }], ['one', 'src', { C: '5' }, '1'], ['bad', 'src', { C: '5' }, 'zorglub']]);
  is('a number without unit: not known, and the block to look at is the first one', say(R, 'a', 'g', 'h'), '?a  ?a  ?a');
  is('a threshold, a sine, a ratio, « 1 » written: a signal without unit', say(R, 's', 'f', 'r', 'one'), '-  -  -  -');
  is('a gain after a threshold: its own unit is missing; an input without wire; a unit that cannot be read', say(R, 'k', 'z', 'bad'), '?k  ?z!  ?bad*'); }
{ const R = infer('', [['x', 'integ', {}, '', 's'], ['s', 'sum', { signs: '+-' }, '', 'u', 'x'], ['u', 'src', { C: '1' }]]);
  is('a loop of numbers: the search ends, at the source', say(R, 'x', 's'), '?u  ?u'); }
{ const R = infer('S = 0.5 [m²]', [['qe', 'src', { C: '30' }, 'l/min'], ['g', 'gain', { k: '1/S' }, '', 'qe']], { si: false });
  is('a diagram from before: never said to be in SI', String(R.wire('qe', 0).block + ' ' + R.wire('qe', 0).si), 'l/min null'); }

// --- where they stand
const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
{ const one = (routes, boxes, w, min) => BQ.wirelab.place([{ key: 'a', w: w || 20, min, routes }], boxes || [], routes.flatMap((r) => r.slice(1).map((p, i) => [r[i], p]))).get('a');
  let p = one([[[0, 0], [100, 0]]]);
  ok('above the wire, near the output', p.r[3] < 0 && p.r[0] >= 0 && p.r[2] < 40 && !p.bad, p);
  p = one([[[0, 0], [100, 0]]], [], 8, 25); ok('one that is pressed stands clear of the output', (p.r[0] + p.r[2]) / 2 >= 25, p);
  p = one([[[0, 0], [100, 0]]], [[-10, -30, 110, -1]]); ok('something above: below', p.r[1] > 0 && !p.bad, p);
  p = one([[[0, 0], [100, 0]], [[0, 0], [50, 0], [50, 80], [100, 80]]]); ok('two branches: one label, on what they share', p.r[2] <= 50 && !p.bad, p);
  p = one([[[0, 0], [0, 90]]]); ok('a wire that goes down: beside it', p.r[0] > 0 && !p.bad, p);
  const m = BQ.wirelab.place([{ key: 'a', w: 30, routes: [[[0, 0], [100, 0]]] }, { key: 'b', w: 30, routes: [[[0, 14], [100, 14]]] }], [], [[[0, 0], [100, 0]], [[0, 14], [100, 14]]]);
  ok('two wires close together: no label over the other, none over a wire', !hit(m.get('a').r, m.get('b').r) && !m.get('a').bad && !m.get('b').bad, [...m]); }
console.log(fails ? fails + ' of ' + count + ' failed' : 'wirelab: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
