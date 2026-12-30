/* The cursors of the oscilloscope and the curves at a constant step (js/cursors.js, js/csv.js), without a page. */
'use strict';
const C = require('../js/cursors.js'), csv = require('../js/csv.js').csv;
let n = 0, bad = 0;
const ok = (c, s) => { n++; if (!c) { bad++; console.log('FAIL ' + s); } };
const near = (a, b, e, s) => ok(Math.abs(a - b) <= e, s + ': ' + a + ' instead of ' + b);

// a sine wave of 50 Hz over two periods, at uneven instants
const f = 50, span = 0.04, T = [], Y = [];
for (let k = 0; k <= 900; k++) { const u = k / 900; T.push(span * (u + 0.08 * Math.sin(2 * Math.PI * u) / (2 * Math.PI))); Y.push(10 * Math.sin(2 * Math.PI * f * T[k])); }
near(C.valueAt(T, Y, 0.005), 10, 1e-3, 'value at the crest');
near(C.valueAt(T, Y, 0.0125), -10 * Math.SQRT1_2, 1e-3, 'value between two instants');
ok(isNaN(C.valueAt(T, Y, 0.05)), 'no value past the end');
near(C.find(T, Y, 0, 'max', 1), 0.005, 1e-4, 'next maximum');
near(C.find(T, Y, 0.0052, 'max', 1), 0.025, 1e-4, 'the maximum after it');
near(C.find(T, Y, 0.03, 'min', -1), 0.015, 1e-4, 'previous minimum');
near(C.find(T, Y, 0.001, 'zero', 1), 0.01, 1e-6, 'next zero');
ok(C.find(T, Y, 0.0351, 'max', 1) === null, 'no maximum left');
near(C.find(T, Y, 0, 'sample', 1), T[1], 1e-12, 'next instant');

// a square wave 0/5 V: two values at each jump, and the wobble of the last digits on its levels
const q = { t: [], y: [] };
for (let p = 0; p < 4; p++) for (const [a, v] of [[0, 5], [0.5, 0]]) for (let k = 0; k <= 20; k++) { q.t.push(p + a + 0.5 * k / 20); q.y.push(v + 1e-9 * Math.sin(77 * k + p)); }
ok(C.extrema(q.y, 1).length === 3, 'one maximum per pulse, not one per wobble (the first pulse has no rise): ' + C.extrema(q.y, 1).length);
near(C.valueAt(q.t, q.y, 1), 5, 1e-6, 'at a jump, the value after it');
ok(C.zeros([0, 1, 2, 3], [1, 0, 0, -1]).length === 1, 'a curve resting at zero crosses once');
ok(C.extrema([3, 3, 3, 3], 1).length === 0, 'a constant has no maximum');

// on a sweep the axis is a value, linear or logarithmic: place on the axis → value, and back
const lin = { span: 1, axis: { x0: -3, x1: 3 } }, lg = { span: 1, axis: { x0: 100, x1: 10000, log: true } };
near(C.xOf(lin, 0.25), -1.5, 1e-12, 'a quarter of a linear axis');
near(C.xOf(lg, 0.5), 1000, 1e-9, 'the middle of a logarithmic axis');
near(C.xOf({ span: 0.04 }, 0.5), 0.02, 1e-15, 'against time, a part of the page');
for (const d of [lin, lg, { span: 0.04 }]) for (const k of [0, 0.3, 1]) near(C.partOf(d, C.xOf(d, k)), k, 1e-12, 'there and back');

// constant step
const e = C.even(T, [Y], span);
ok(e.t.length === 2001 && e.t[0] === 0 && Math.abs(e.t[2000] - span) < 1e-15, 'the whole page in 2000 steps');
ok(e.t.every((t, k) => !k || Math.abs(t - e.t[k - 1] - span / 2000) < 1e-12), 'the step is constant');
ok(e.t.every((t, k) => Math.abs(e.Y[0][k] - 10 * Math.sin(2 * Math.PI * f * t)) < 2e-3), 'the values are those of the curve');
const half = C.even(T.filter((t) => t <= 0.02), [Y], span);
ok(half.t[half.t.length - 1] <= 0.02 && half.t.length > 990, 'a transient on its way: what is computed, no more');
ok(C.even(Array.from({ length: 7000 }, (_, k) => k / 6999), [new Array(7000).fill(1)], 1).t.length === 10001, 'more instants, more steps');
const L = csv.text({ signals: [{ name: 'vR1', unit: 'V', idx: 0 }], res: { t: e.t, Y: e.Y } }).split('\r\n');
ok(L.length === 2002 && L[0] === '"t [s]","vR1 [V]"', 'the file: ' + L[0]);

// the tabs stay inside the plot, off the dots and off each other
for (const [a, b, da, db] of [[0, 0, NaN, NaN], [52, 60, 180, 100], [300, 300, 90, 90], [500, 52, 20, 190]]) {
  const h = C.tabs({ left: 52, right: 500, top: 24, bottom: 200, a, b, dotA: da, dotB: db, size: 28 });
  ok(h.every((o) => o.x >= 66 && o.x <= 486 && o.y >= 38 && o.y <= 194), 'tabs inside');
  ok(Math.abs(h[0].x - h[1].x) >= 28 || Math.abs(h[0].y - h[1].y) >= 28, 'tabs apart');
}
console.log('cursors: ' + (n - bad) + ' of ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
