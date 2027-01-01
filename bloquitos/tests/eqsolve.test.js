/* « Outil équations » (js/eqsolve.js): values known by hand, units, several solutions, inequalities, faults.
 *   node tests/eqsolve.test.js */
'use strict';
for (const f of ['expr', 'units', 'params', 'eqsolve', 'eqtool']) require('../js/' + f + '.js');
const BQ = globalThis.BQ, S = BQ.eqsolve;
let n = 0, bad = 0;
const ok = (name, v, info) => { n++; if (!v) { bad++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6) * Math.max(Math.abs(b), 1e-12);
BQ.lang = 'fr';
const run = (text, o) => S.run(Object.assign({ text, params: 'g = 9.81 [m/s²]', limit: 20000 }, o));
const get = (R, k) => R.unknowns.find((v) => v.n === k) || {};
const RG = (R, k) => (get(R, k).ranges || []).map((r) => (r.lo === r.hi ? 'x=' + S.fmt(r.lo) : (r.il ? '[' : ']') + (isFinite(r.lo) ? S.fmt(r.lo) : '-inf') + ' ' + (isFinite(r.hi) ? S.fmt(r.hi) : 'inf') + (r.ih ? ']' : '['))).join(' ');
/** the values, in the unit shown */
const val = (name, text, want, o) => { const R = run(text, o); for (const k in want) ok(`${name}: ${k}`, near(get(R, k).shown, want[k], 1e-5) && !R.problems.length, [get(R, k).shown, R.problems, R.blocks.map((b) => b.state)]); return R; };
const rgs = (name, text, want, o) => { const R = run(text, o); for (const k in want) ok(`${name}: ${k}`, RG(R, k) === want[k], [RG(R, k), R.problems, R.blocks.map((b) => b.state)]); return R; };

// ---- values
val('tank filled', 'V = 500 [L]\nq = 12 [L/min]\nV = q*t', { t: 2500 });
val('tank filled, in minutes', 'V = 500 [L]\nq = 12 [L/min]\nV = q*t', { t: 500 / 12 }, { unit: { t: 'min' } });
val('no units: the numbers as written', 'V = 500 [L]\nq = 12 [L/min]\nV = q*t', { t: 500 / 12 }, { units: false });
val('any order', 'x = y*2 + w\nw = 1\ny = z + 1\nz = 3 + 0*w\nu + x = 10', { u: 1 });
{ const P = 'q1 = 6 [m³/h]\nq2 = 12 [m³/h]\nH0 = 8.5 [m]\nH1 = 6 [m]\nH2 = 2 [m]\nH1 = H0 - a*q1 - b*q1^2\nH2 = H0 - a*q2 - b*q2^2';
  const R = val('pump from three points of its sheet', P, { a: 1050, b: 270000 });
  ok('pump: the units are deduced', get(R, 'a').u === 's/m²' && get(R, 'b').u === 's²/m⁵', [get(R, 'a').u, get(R, 'b').u]);
  ok('pump: linear, the starting value does not matter', R.blocks[0].linear === true);
  val('pump, no units', P, { a: 1.75 / 6, b: 1.5 / 72 }, { units: false }); }
val('orifice', 'Qe = 1.5 [L/s]\nh = 0.8 [m]\nQe = a*sqrt(2*g*h)', { a: 1.5e-3 / Math.sqrt(2 * 9.81 * 0.8) * 1e4 }, { unit: { a: 'cm²' } });
val('implicit: x = cos x', 'x = cos(x)', { x: 0.7390851332 });
{ const f = get(val('implicit: Colebrook', 'Re = 1e5\nrr = 1e-4\n1/sqrt(f) = -2*log10(rr/3.7 + 2.51/(Re*sqrt(f)))\nf > 0', {}), 'f').x; ok('Colebrook holds', near(1 / Math.sqrt(f), -2 * Math.log10(1e-4 / 3.7 + 2.51 / (1e5 * Math.sqrt(f))), 1e-8), f); }
val('very small and very large', 'C*1e-9 = 3e-12\nK/1e9 = 7', { C: 3e-3, K: 7e9 });
val('zero on one side, from a zero', '0 = x^2 - 4\nx > 0', { x: 2 }, { start: { x: 0 } });
val('double root', '0 = (x - 2)^2', { x: 2 });
// ---- the examples of the window, in the three languages: each one solved, without a word of complaint
{ const W = { cos: 'x = 0.73909', cubic: 'x = 1.8608', curves: 'x = 0.63926, y = 1.8951', three: 'x = 4.428, y = 1.0265, z = 4.5455', between: 'x = 7.0682', ineq: 'x ]-2 0[ ]2 inf[', both: 'y ]0.2 0.36788], x ]0.25917 2.5426[', can: 'r = 7.1315 cm, h = 6.2587 cm' }, N = { cos: 1, cubic: 3, curves: 2, three: 2, between: 1, can: 2 };
  for (const l of ['fr', 'en', 'es']) for (const x of BQ.eqtool.EX) { BQ.lang = l; const o = { start: x.start, unit: x.unit }, tx = BQ.eqtool.exText(x), R = run(tx, o), got = R.unknowns.map((v) => (v.ranges ? v.n + ' ' + RG(R, v.n) : `${v.n} = ${S.fmt(v.shown)}${v.u ? ' ' + v.u : ''}`)).join(', ');
    ok(`example ${x.id} (${l})`, got === W[x.id] && !R.problems.length, [got, R.problems]);
    if (N[x.id]) ok(`example ${x.id} (${l}): its solutions`, run(tx, Object.assign({ all: true }, o)).blocks[0].sols.length === N[x.id]); }
  BQ.lang = 'fr';
  const cu = BQ.eqtool.exText(BQ.eqtool.EX.find((x) => x.id === 'cubic')); ok('example cubic: what its comment says', [3, 0, -3].map((g) => S.fmt(get(run(cu, { start: { x: g } }), 'x').shown)).join() === '1.8608,0.2541,-2.1149'); }
// ---- the starting value, several solutions, inequalities as conditions
const PEND = 'm = 1 [kg]\nL = 1 [m]\nC = 5 [N·m]\nC = m*g*L*sin(θ)\n0 < θ < pi', A = Math.asin(5 / 9.81);
val('pendulum from 0.2', PEND, { θ: A }, { start: { θ: 0.2 } });
val('pendulum from 2.5', PEND, { θ: Math.PI - A }, { start: { θ: 2.5 } });
{ const R = val('pendulum from 50: another starting point', PEND, {}, { start: { θ: 50 } }), t = get(R, 'θ').shown; ok('pendulum from 50: inside the limits, and said', near(t, Math.PI - A) && !!R.blocks[0].nearer, [t, R.blocks[0]]); }
// the solution nearest to the guess, without a word when the guess falls where the slope is zero
for (const [g, w] of [[0, 2], [0.01, 2], [-0.01, -2], [-1, -2], [100, 2], [-500, -2]]) { const R = val('x² = 4 from ' + g, 'x^2 = 4', { x: w }, { start: { x: g } }); ok('x² = 4 from ' + g + ': nothing to say', !R.blocks[0].nearer); }
for (const g of [-20, -7.8, -1.5, 0, 1.6, 4.7, 12, 30]) val('sin x = 0, the nearest to ' + g, 'sin(x) = 0', Math.round(g / Math.PI) ? { x: Math.round(g / Math.PI) * Math.PI } : {}, { start: { x: g } });
{ const T = 'x^2 = 4\ny - x = 3\nz < sqrt(x+y)'; let R = val('a line below that needs a number', T, { x: 2, y: 5 }, { start: { x: 0, y: -10 } });
  ok('... z < √7, and the other solution is said', RG(R, 'z') === ']-inf 2.6458[' && R.blocks[0].nearer[0] === -2, [RG(R, 'z'), R.blocks[0]]);
  val('only the guess that is written counts', 'x^2 = 4\ny - x = 3', { x: -2, y: 1 }, { start: { x: -1 } }); val('... the other one', 'x^2 = 4\ny - x = 3', { x: -2, y: 1 }, { start: { y: 0.5 } });
  R = val('no guess written: nothing to say', 'x^2 = 4\nx < 0', { x: -2 }); ok('no guess written', !R.blocks[0].nearer);
  val('an equation below that needs a number', 'x^2 = 4\nw = sqrt(x - 1) + 0*w', { x: 2, w: 1 }, { start: { x: -3 } }); }
{ const R = run(PEND, { all: true, start: { θ: 0.2 } }); ok('pendulum: both solutions', R.blocks[0].sols.length === 2, R.blocks[0].sols); }
{ const R = run('x^2 + y^2 = 25\nx*y = 12', { all: true }); ok('circle and hyperbola: four solutions', R.blocks[0].sols.length === 4, R.blocks[0].sols); }
ok('a solution that breaks an inequality is said to', run('x = 2*y\nx + y = 6\ny < 1').blocks[0].state === 'viol');
ok('no solution', run('x^2 = -4').blocks[0].state === 'none');
// ---- pump, pipe, tank and orifice: a part stands on its own, the rest is a range
{ const T = 'H0 = 8.5 [m]\na = 0.2917 [m/(m³/h)]\nb = 0.02083 [m/(m³/h)^2]\nz = 3 [m]\nr = 0.05 [m/(m³/h)^2]\nCd = 0.6\nH = H0 - a*q - b*q^2\nH = z + r*q^2\nq = Cd*pi*D^2/4*sqrt(2*g*h)\n0.5 < h < 1 [m]\nq > 0\nD > 0', o = { unit: { q: 'm³/h', D: 'mm' } };
  const q = (-0.2917 + Math.sqrt(0.2917 ** 2 + 4 * 0.07083 * 5.5)) / 2 / 0.07083, dia = (h) => 1e3 * Math.sqrt(4 * q / 3600 / (0.6 * Math.PI * Math.sqrt(2 * 9.81 * h)));
  const R = val('pump and pipe', T, { q, H: 3 + 0.05 * q * q }, o), d = get(R, 'D').ranges;
  ok('orifice: the range of D', d.length === 1 && near(d[0].lo, dia(1), 1e-6) && near(d[0].hi, dia(0.5), 1e-6) && !d[0].il && !d[0].ih, [d, dia(1), dia(0.5)]);
  ok('the range of h only repeats what was written', get(R, 'h').echo && !get(R, 'D').echo);
  const v = (q / 3600 / (0.6 * Math.PI * 0.032 ** 2 / 4)) ** 2 / 2 / 9.81; val('orifice chosen: the level', T + '\nD = 32 [mm]', { h: v }, o); }
rgs('pipe', 'q = 12 [L/min]\nv = q/(pi*D^2/4)\n0.5 < v < 2 [m/s]\nD > 0', { D: ']11.284 22.568[', v: ']0.5 2[' }, { unit: { D: 'mm' } });
rgs('pipe, D of any sign', 'q = 12 [L/min]\nv = q/(pi*D^2/4)\n0.5 < v < 2 [m/s]', { D: ']-22.568 -11.284[ ]11.284 22.568[' }, { unit: { D: 'mm' } });
// ---- ranges
for (const [t, w] of [['x > 1\nx < 4', ']1 4['], ['x < 4', ']-inf 4['], ['x >= 1\nx <= 4', '[1 4]'], ['1 <= x < 4', '[1 4['], ['x > 4\nx < 1', ''], ['x^2 > 4', ']-inf -2[ ]2 inf['], ['x^2 <= 4', '[-2 2]'], ['x^2 < 0', ''], ['x^2 <= 0', 'x=0'],
  ['x^2 > 0', ']-inf 0[ ]0 inf['], ['x^2 - 5*x + 6 > 0\nx < 10', ']-inf 2[ ]3 10['], ['sqrt(x) < 3', '[0 9['], ['x*(x-1)*(x-2) > 0', ']0 1[ ]2 inf['], ['1/x < 2', ']-inf 0[ ]0.5 inf['], ['x > 1e5\nx < 2e6', ']100000 2e6['], ['x > 1e-7\nx < 3e-7', ']1e-7 3e-7['], ['abs(x - 3) < 1', ']2 4['], ['x > 0 && x < 2', ']0 2[']]) rgs(t.replace(/\n/g, ' ; '), t, { x: w });
rgs('on a line', 'x + y = 10\nx >= 2\ny > 3', { x: '[2 7[', y: ']3 8]' });
rgs('on a circle', 'x^2 + y^2 = 25\ny > 0', { x: ']-5 5[', y: ']0 5]' });
rgs('on the curve of a pump', 'H = 8.5 - 0.25*q^2\nH > 4.5\nq >= 0', { q: '[0 4[', H: ']4.5 8.5]' });
rgs('two that do not touch', 'x > 0\ny < 3', { x: ']0 inf[', y: ']-inf 3[' });
// products of factors with chosen roots: the intervals are known
{ let s = 5; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; let miss = [];
  for (let k = 0; k < 400; k++) { const m = 1 + Math.floor(rnd() * 4), scale = 10 ** Math.floor(rnd() * 5 - 2), rt = [...new Set(Array.from({ length: m }, () => +((rnd() * 20 - 10) * scale).toPrecision(3)))].sort((a, b) => a - b);
    if (rt.some((v, i) => i && v - rt[i - 1] < 0.05 * scale)) continue;
    const t = rt.map((v) => `(x - (${v}))`).join('*') + ' > 0', E = [-Infinity, ...rt, Infinity], w = []; for (let i = E.length - 2; i >= 0; i -= 2) w.unshift([E[i], E[i + 1]]);
    const r = get(run(t), 'x').ranges || []; if (r.length !== w.length || r.some((q, i) => ![[q.lo, w[i][0]], [q.hi, w[i][1]]].every(([a, b]) => a === b || Math.abs(a - b) < 1e-5 * scale))) miss.push([t, r]); }
  ok('polynomials with known roots', !miss.length, miss.slice(0, 3)); }
// ---- what is missing or wrong is said, on its line
ok('two free values: not worked out', run('x + y < 5\nx > 0\ny > 0').blocks[0].state === 'few');
ok('equations missing', run('x + y = 3').blocks[0].state === 'few');
ok('too many equations', run('x = y + 1\nx = 2*y\nx = 3*y').blocks[0].state === 'many');
ok('a part without an answer does not stop the other', ((R) => get(R, 'x').shown === 2 && R.blocks[1].state === 'few')(run('x + 1 = 3\na + b = 2')));
{ const R = run('x = 3,5\ny = (2\nz = = 2\nfoo\nb = sin(2'); ok('faults, each on its line', [0, 1, 2, 3, 4].every((i) => R.problems.some((p) => p.i === i && !p.warn)), R.problems); }
ok('units: the g forgotten', run('Qe = 1.5 [L/s]\na = 5 [cm²]\nh = 1 [m]\nQe = a*sqrt(2*h) + 0*k').problems.length > 0);
ok('units: the sides of an equation', run('x = 2 [m]\ny = 3 [s]\nx + 0*w = y*2').problems.some((p) => p.warn));
ok('units: nothing said when they are off', !run('x = 2 [m]\ny = 3 [s]\nz = x + y', { units: false }).problems.length);
ok('unit of an unknown that does not fit', run('V = 5 [L]\nq = 1 [L/s]\nV = q*t', { unit: { t: 'kg' } }).blocks[0].state === 'unit');
// ---- Paramètres: known here; worked out when asked; the sheet comes first
val('a name of Paramètres', 'w = 2*g + 0*x\nx = 1', {}, {}); ok('g comes from Paramètres', run('y + 0 = 2*g').fromParams.map((p) => p.n + p.s).join() === 'g9.81' && near(get(run('y + 0 = 2*g'), 'y').shown, 19.62));
val('a name of Paramètres worked out', '10 = g*2', { g: 5 }, { free: ['g'], units: false });
val('the sheet comes first', 'g = 10\ny + 0 = 2*g', { y: 20 }, { units: false });
val('computed parameters and matrices', 'y - ω = 0', { y: 2 }, { params: 'k = 8\nm = 2\nω = sqrt(k/m)\nA = [0 1; 2 3]', units: false });
ok('too long: said, not frozen', ((R) => R.blocks[0].state === 'late' || R.blocks[0].state === 'range')(run('x^2 + y^2 + z^2 = 9\nx*y = z\nsin(x*y*9) > 0.2', { limit: 60 })));
// ---- three languages
for (const lang of ['fr', 'en', 'es']) { BQ.lang = lang; const R = run('x = 3,5\ny = (2\nz = = 2\nfoo\nb = sin(2\nc = nope(2)\nd = 1 [zz]\ne1 = 1 [m]\ne2 = 1 [s]\ne3 + 0 = e1 + e2\n4 = 5'); ok(lang + ': messages', R.problems.length >= 9 && R.problems.every((p) => p.msg && !/undefined|NaN/.test(p.msg)), R.problems); }
console.log(bad ? bad + ' FAILED of ' + n : 'eqsolve: ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
