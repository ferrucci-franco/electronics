/* Bloquitos — the arithmetic of the measurement cursors (js/cursors.js), without a page:
 *   node tests/cursors.test.js */
'use strict';
global.BQ = { t: (k) => k, fmt: (v) => String(v) };
const C = require('../js/cursors.js');
let count = 0, fails = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-9);

// a sampled curve: sin(2πt) on [0, 3], 300 steps
const N = 300, T = [], Y = [];
for (let i = 0; i <= N; i++) { T.push(3 * i / N); Y.push(Math.sin(2 * Math.PI * T[i])); }
ok('value between two samples: on the segment that joins them', near(C.valueAt([0, 1, 2], [0, 10, 30], 1.5), 20) && near(C.valueAt([0, 1, 2], [0, 10, 30], 0.25), 2.5));
ok('value before the first sample and after the last: the end values', C.valueAt([0, 1], [3, 7], -1) === 3 && C.valueAt([0, 1], [3, 7], 9) === 7);
ok('value at a jump: the value after the jump; just before it, the value before', C.valueAt([0, 1, 1, 2], [0, 0, 5, 5], 1) === 5 && near(C.valueAt([0, 1, 1, 2], [0, 0, 5, 5], 0.999999), 0));
ok('value on an empty curve or at no instant: not a number', Number.isNaN(C.valueAt([], [], 1)) && Number.isNaN(C.valueAt([0, 1], [0, 1], NaN)));
ok('next maximum of the sine from 0: t = 0.25; the one after: 1.25', near(C.findTarget(T, Y, 0, 'max', 1), 0.25, 1e-9) && near(C.findTarget(T, Y, 0.25, 'max', 1), 1.25, 1e-9));
ok('previous maximum from 3: t = 2.25; none before 0.25', near(C.findTarget(T, Y, 3, 'max', -1), 2.25, 1e-9) && C.findTarget(T, Y, 0.25, 'max', -1) === null);
ok('next and previous minimum', near(C.findTarget(T, Y, 0, 'min', 1), 0.75, 1e-9) && near(C.findTarget(T, Y, 1, 'min', -1), 0.75, 1e-9));
ok('two maxima are one period apart', near(C.findTarget(T, Y, 0.25, 'max', 1) - C.findTarget(T, Y, 0, 'max', 1), 1, 1e-9));
ok('next zero from 0.1: t = 0.5 (between samples: where the segment crosses)', near(C.findTarget(T, Y, 0.1, 'zero', 1), 0.5, 1e-6), C.findTarget(T, Y, 0.1, 'zero', 1));
ok('previous zero from 0.9: t = 0.5; from 0.4: t = 0', near(C.findTarget(T, Y, 0.9, 'zero', -1), 0.5, 1e-6) && near(C.findTarget(T, Y, 0.4, 'zero', -1), 0, 1e-9));
ok('a crossing between two samples is interpolated', near(C.findTarget([0, 1, 2], [-1, 3, 3], 0, 'zero', 1), 0.25));
ok('next and previous point', near(C.findTarget(T, Y, 0.012, 'sample', 1), 0.02) && near(C.findTarget(T, Y, 0.012, 'sample', -1), 0.01) && C.findTarget(T, Y, 3, 'sample', 1) === null && C.findTarget(T, Y, 0, 'sample', -1) === null);
ok('a flat top counts once, at its first sample; a constant has no maximum', C.findTarget([0, 1, 2, 3, 4], [0, 2, 2, 2, 0], 0, 'max', 1) === 1 && C.findTarget([0, 1, 2, 3, 4], [0, 2, 2, 2, 0], 1, 'max', 1) === null && C.findTarget([0, 1, 2], [1, 1, 1], 0, 'max', 1) === null);
ok('a step that settles has no maximum; an overshoot has one', C.findTarget([0, 1, 2, 3], [0, 1, 1, 1], 0, 'max', 1) === null && C.findTarget([0, 1, 2, 3], [0, 1.3, 1, 1], 0, 'max', 1) === 1);

// the tabs
const F = { left: 50, right: 350, top: 10, bottom: 210, size: 28 };
let h = C.handleLayout(Object.assign({ a: 100, b: 300 }, F));
ok('tabs at the foot of their lines', h.length === 2 && h[0].x === 100 && h[1].x === 300 && h[0].y === h[1].y && h[0].y === 210 - 14 - 6 && !h[0].side && !h[1].side);
h = C.handleLayout(Object.assign({ a: 20, b: 400 }, F));
ok('a cursor out of view leaves its tab at the edge it went past', h[0].side === 'left' && h[0].x === 50 + 14 + 4 && h[1].side === 'right' && h[1].x === 350 - 14 - 4);
h = C.handleLayout(Object.assign({ a: 100, b: 110 }, F));
ok('two tabs too close: B goes one row up', h[0].y === 190 && h[1].y === 190 - 28 - 6);
h = C.handleLayout(Object.assign({ a: 100, b: 300, dotA: 195 }, F));
ok('a tab does not cover the dot of its curve', h[0].y === 195 - 8 - 6 - 14 && h[1].y === 190);
ok('no frame, no tab', C.handleLayout({ left: 10, right: 5, top: 0, bottom: 100, a: 1, b: 2, size: 28 }).length === 0);

console.log(fails ? fails + ' FAILED of ' + count : 'cursors: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
