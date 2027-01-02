// The blocks asked from Xcos (1/1/2027): rate limiter, backlash, quantizer, and the source that reads a file.
// Each against the same thing calculated here another way. Run: node tests/xcos.test.js
'use strict';
for (const f of ['expr', 'units', 'params', 'weather', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'dims']) require('../js/' + f + '.js');
const BQ = globalThis.BQ, BL = BQ.blocks, EN = BQ.engine, FS = BQ.filesrc;
let fails = 0, count = 0, id = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const near = (a, b, r) => Math.abs(a - b) <= (r || 1e-9) * Math.max(1e-12, Math.abs(a), Math.abs(b));
const B = (t, p, o) => Object.assign(BL.create(t, p), { id: 'b' + (++id), name: '', unit: '' }, o), W = (a, b, i) => ({ id: 'w' + (++id), from: [a.id, 0], to: [b.id, i || 0] });
function run(bl, w, tEnd, o) {
  o = o || {};
  const m = { blocks: bl, wires: w, params: o.params || '', sim: { tEnd }, ui: { si: true } }, pm = BQ.params.build(m.params), units = BQ.dims.infer(m, pm), r = EN.compile(m, { pm, tEnd, units });
  if (!r.sys) return { errors: r.errors, units };
  const res = EN.simulate(r.sys, { tEnd, method: o.method || 'auto', h: 0.01 });
  return { errors: r.errors, res, units, Y: (b) => res.Y[r.sys.signals.find((s) => s.block === b.id).idx], warn: res.warnings };
}
const worst = (r, b, f) => { const Y = r.Y(b); let m = 0; r.res.t.forEach((t, i) => { m = Math.max(m, Math.abs(Y[i] - f(t))); }); return m; };
/** The definition of the block followed by very small steps, as a function of t */
const dense = (step, y0, T, N) => { let y = y0; const Q = new Float64Array(N + 1), h = T / N; Q[0] = y; for (let k = 1; k <= N; k++) Q[k] = y = step(y, k * h, h); return (t) => { const x = Math.min(N - 1e-9, t / h), k = Math.floor(x); return Q[k] + (Q[k + 1] - Q[k]) * (x - k); }; };
const sine = (t) => Math.sin(Math.PI * t), SIN = { kind: 'sinus', A: '1', f: '0.5', t0: '0' };

// --- rate limiter
{
  let s = B('src', { kind: 'echelon', t0: '1', before: '0', after: '3' }), l = B('rate', { up: '1', dn: '2' }), r = run([s, l], [W(s, l)], 10);
  ok('rate limiter: a step becomes a ramp', worst(r, l, (t) => Math.min(3, Math.max(0, t - 1))) < 1e-9 && !r.warn.length, [worst(r, l, (t) => Math.min(3, Math.max(0, t - 1))), r.warn]);
  s = B('src', { kind: 'echelon', t0: '1', before: '3', after: '0' }); l = B('rate', { up: '1', dn: '2' }); r = run([s, l], [W(s, l)], 10);
  ok('it goes down at its other rate', worst(r, l, (t) => Math.max(0, 3 - 2 * Math.max(0, t - 1))) < 1e-9);
  s = B('src', SIN); l = B('rate', { up: '1', dn: '2' }); r = run([s, l], [W(s, l)], 10);
  const ref = dense((y, t, h) => Math.min(y + h, Math.max(y - 2 * h, sine(t))), 0, 10, 1e6), w = worst(r, l, ref);
  ok('rate limiter on a sine', w < 3e-5 && !r.warn.length, [w, r.warn]);
  l = B('rate', { up: '4', dn: '4' }); r = run([s, l], [W(s, l)], 10); ok('fast enough, it follows exactly', worst(r, l, sine) < 1e-9);
  ok('a rate cannot be negative', run([s, l = B('rate', { up: '-1' })], [W(s, l)], 1).errors.length === 1);
  s = B('src', { kind: 'echelon', t0: '0', before: '0', after: '1' }, { unit: 'kW' }); l = B('rate', { up: '100', dn: '100' }, { unit: 'kW' });
  r = run([s, l], [W(s, l)], 1); ok('its rates are in the unit of the block, per second', !r.errors.length && Math.max(...r.Y(l)) <= 1000 + 1e-6, r.errors);
  s = B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' }, { unit: 'kW' }); l = B('rate', { up: '0.5', dn: '100' }, { unit: 'kW' }); r = run([s, l], [W(s, l)], 2);
  ok('0.5 kW/s during 2 s: 1 000 W', near(r.Y(l)[r.res.t.length - 1], 1000, 1e-9), r.Y(l)[r.res.t.length - 1]);
}
// --- backlash
{
  const s = B('src', SIN); let l = B('play', { gap: '0.5' }), r = run([s, l], [W(s, l)], 10);
  const ref = dense((y, t) => Math.min(sine(t) + 0.25, Math.max(sine(t) - 0.25, y)), 0, 10, 1e6), w = worst(r, l, ref);
  ok('backlash on a sine', w < 1e-5 && !r.warn.length, [w, r.warn]);
  l = B('play', { gap: '0' }); r = run([s, l], [W(s, l)], 10); ok('no gap: the output is the input', worst(r, l, sine) < 1e-9);
  l = B('play', { gap: '4', y0: '0.5' }); r = run([s, l], [W(s, l)], 10); ok('a gap never taken up: the output does not move', worst(r, l, () => 0.5) === 0);
  l = B('play', { gap: '1', y0: '9' }); r = run([s, l], [W(s, l)], 1); ok('a start outside the gap is brought to its edge', near(r.Y(l)[0], 0.5), r.Y(l)[0]);
  // a servo whose gear has play: the limit cycle lasts, and its two sides are alike
  for (const method of ['auto', 'radau']) {
    const c = B('src', { kind: 'echelon', t0: '0.5', before: '0', after: '1' }), e = B('sum', { signs: '+-' }), k = B('gain', { k: '3' }), f = B('tf', { num: '1', den: '0.2, 1' }), I = B('integ'), p = B('play', { gap: '0.2' });
    const q = run([c, e, k, f, I, p], [W(c, e), W(p, e, 1), W(e, k), W(k, f), W(f, I), W(I, p)], 30, { method });
    let x = 0, v = 0, y = 0, mx = 0, i = 0; const N = 1e6, h = 30 / N, T = q.res.t, X = q.Y(I);
    for (let n = 0; n <= N && i < T.length; n++) { y = Math.min(x + 0.1, Math.max(x - 0.1, y)); while (i < T.length && T[i] <= n * h + h / 2) { mx = Math.max(mx, Math.abs(X[i] - x)); i++; } const dv = (3 * ((n * h >= 0.5 ? 1 : 0) - y) - v) / 0.2; x += h * v + h * h / 2 * dv; v += h * dv; }
    ok('a loop with backlash, ' + method, mx < 3e-4, mx);
  }
}
// --- what they give can be derived, and integrated back: a pulse much shorter than a step is not lost on the way
for (const [n, src, l, sum, tot] of [['rate limiter', { kind: 'echelon', t0: '1', before: '0', after: '3' }, ['rate', { up: '1', dn: '2' }], 3, 3], ['rate limiter, a pulse', { kind: 'formule', fx: 'exp(-((t - 5)/0.01)^2)' }, ['rate', { up: '1000', dn: '1000' }], 0, 2], ['backlash, a pulse', { kind: 'formule', fx: 'exp(-((t - 5)/0.01)^2)' }, ['play', { gap: '0.5' }], 0.25, 1.25], ['file, a pulse', { kind: 'fichier', data: 't,y\n0,0\n5,0\n5.001,1\n5.002,0\n9,0' }, ['gain', { k: '1' }], 0, 2]]) {
  const s = B('src', src), b = B(...l), D = B('deriv'), I = B('integ'), A = B('abs'), J = B('integ'), r = run([s, b, D, I, A, J], [W(s, b), W(b, D), W(D, I), W(D, A), W(A, J)], 10), e = (q) => r.Y(q)[r.res.t.length - 1];
  ok('derivative of ' + n, Math.abs(e(I) - sum) < 1e-5 && Math.abs(e(J) - tot) < 1e-5 && !r.warn.length, [e(I), e(J), r.warn]);
}
// --- alone with a sum, each closes an algebraic loop: said, and not calculated wrong
for (const [t, why] of [['rate', 'mem'], ['play', 'mem'], ['quant', 'jump']]) { const s = B('src', SIN), e = B('sum', { signs: '+-' }), b = B(t), r = run([s, e, b], [W(s, e), W(b, e, 1), W(e, b)], 1); ok('a loop through ' + t + ' alone is refused', r.errors.length === 1 && r.errors[0].code === 'algloop' && r.errors[0].why === why && BQ.tIn('err_algloop_' + why, 'es', 'x').includes('«x»'), r.errors); }
// --- a delay after one of them reads it inside the steps too
for (const t of ['rate', 'play']) { const s = B('src', { kind: 'formule', fx: 'exp(-((t - 5)/0.35)^2)*2' }), b = B(t, t === 'rate' ? { up: '1.5', dn: '1' } : { gap: '0.2' }), d = B('tdelay', { tau: '0.7' }), I = B('integ'), J = B('integ'), r = run([s, b, d, I, J], [W(s, b), W(b, d), W(d, I), W(b, J)], 20), e = (q) => r.Y(q)[r.res.t.length - 1]; ok('a delay after ' + t, Math.abs(e(I) - e(J) + 0.7 * r.Y(b)[r.res.t.length - 1]) < 5e-5 && !r.warn.length && r.res.stats.steps < 2000, [e(I), e(J), r.Y(b)[r.res.t.length - 1], r.warn, r.res.stats.steps]); }
// --- quantizer
{
  const s = B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' }); let l = B('quant', { q: '0.25' }), I = B('integ'), r = run([s, l, I], [W(s, l), W(l, I)], 2);
  ok('quantizer: to the nearest', r.res.t.every((t, i) => Math.abs(r.Y(l)[i] - t) <= 0.125 + 1e-9) && near(r.Y(I)[r.res.t.length - 1], 2, 1e-9), r.Y(I)[r.res.t.length - 1]);
  l = B('quant', { q: '0.25', how: 'floor' }); I = B('integ'); r = run([s, l, I], [W(s, l), W(l, I)], 2); ok('downwards: a quarter of a step lower on the average', near(r.Y(I)[r.res.t.length - 1], 2 - 0.25, 1e-9), r.Y(I)[r.res.t.length - 1]);
  ok('a step of 0 is refused', run([s, l = B('quant', { q: '0' })], [W(s, l)], 1).errors[0].code === 'positive');
}
// --- a file: what is read
{
  const P = (x) => FS.pack(x), same = (x, d) => { const r = P(x); ok('read: ' + JSON.stringify(x.slice(0, 32)), r.data === d, r); };
  same('t;T\n0;20,5\n1;21\n', 't,T\n0,20.5\n1,21'); same('0\t1\n1\t2\n', FS.pack('0,1\n1,2').data); same('# a log\ntime [min],P [kW]\n0,1\n\n2,3', 'time [min],P [kW]\n0,1\n2,3');
  same('"t (s)","v"\n0,"1"\n1,2', 't (s),v\n0,1\n1,2');
  const d = P('date;q\n31/12/2026 23:59:30;1\n01/01/2027 00:00:30;2'), T = FS.points({ data: d.data, ct: '1', cv: '2', zero: true }).T; ok('dates, in seconds', d.dates && T[0] === 0 && T[1] === 60, [d, T]);
  const h = FS.points({ data: P('h,q\n08:00,1\n08:30,2').data, ct: '1', cv: '2' }).T; ok('hours, from the first one', h[0] === 0 && h[1] === 1800, h);
  ok('errors', P('').err === 'empty' && P('hello\nworld').err === 'notable' && P('t,y\n' + Array.from({ length: 50001 }, (_, i) => i + ',1').join('\n')).err === 'big', [P(''), P('hello\nworld')]);
  ok('a column with its unit', JSON.stringify(FS.cols('t [min],P [kW]\n0,1\n1,2')) === '[{"name":"t","unit":"min"},{"name":"P","unit":"kW"}]', FS.cols('t [min],P [kW]\n0,1\n1,2'));
}
// --- a file: the signal
{
  const F = (data, p, o) => B('src', Object.assign({ kind: 'fichier', data }, p), o); let s = F('t,y\n0,0\n1,2\n3,2\n4,-1'), I = B('integ'), r = run([s, I], [W(s, I)], 6);
  ok('straight lines between the points, then the last value', !r.errors.length && near(r.Y(I)[r.res.t.length - 1], 1 + 4 + 0.5 - 2, 1e-9), [r.errors, r.Y && r.Y(I)[r.res.t.length - 1]]);
  s = F('t,y\n0,0\n1,2\n3,2\n4,-1', { how: 'hold' }); I = B('integ'); r = run([s, I], [W(s, I)], 6); ok('held: stairs', near(r.Y(I)[r.res.t.length - 1], 0 + 4 + 2 - 2, 1e-9), r.Y(I)[r.res.t.length - 1]);
  s = F('t,a,y\n2,7,0\n4,7,60', { cv: '3', tu: 'min', zero: true }, { unit: 'kW' }); I = B('integ'); r = run([s, I], [W(s, I)], 120); ok('another column, minutes, kW, from t = 0', near(r.Y(I)[r.res.t.length - 1], 60000 * 120 / 2, 1e-9), r.Y(I)[r.res.t.length - 1]);
  for (const [x, c] of [['', 'filenone'], ['t,y\n0,1\n2,1\n1,1', 'filetime'], ['t,y\n0,\n1,', 'filecol']]) { s = F(x); I = B('integ'); const e = run([s, I], [W(s, I)], 1).errors[0]; ok('error ' + c, e && e.code === c && BQ.tIn('err_' + c, 'fr', ...(e.args || [])).length > 10, e); }
  // its range over a stretch of time holds every value it takes there
  let bad = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) {
    let t = 0; const rows = Array.from({ length: 40 }, () => { t += rnd() < 0.15 ? 0 : rnd(); return [t.toFixed(3), (rnd() * 4 - 2).toFixed(2)].join(','); }), S = FS.shape({ data: 't,y\n' + rows.join('\n'), ct: '1', cv: '2', how: n % 2 ? 'hold' : 'lin' }, 1, 1);
    for (let q = 0; q < 40; q++) { const a = rnd() * 20, b = a + rnd() * (q % 2 ? 0.3 : 8), R = Array.from(S.iv(a, b)); for (let k = 0; k <= 30; k++) { const y = S.f(a + (b - a) * k / 30); if (!(y >= R[0] - 1e-9 && y <= R[1] + 1e-9)) bad++; } }
  }
  ok('its range holds its values', bad === 0, bad);
  // 20 000 points: read once, quick
  const big = 't,y\n' + Array.from({ length: 20000 }, (_, i) => i / 100 + ',' + Math.sin(i / 50).toFixed(5)).join('\n'); s = F(big); I = B('integ'); const t0 = Date.now(); r = run([s, I], [W(s, I)], 200);
  ok('20 000 points', near(r.Y(I)[r.res.t.length - 1], (1 - Math.cos(400)) / 2, 1e-4) && !r.warn.length && Date.now() - t0 < 4000, [r.Y(I)[r.res.t.length - 1], r.warn, Date.now() - t0]);
}
// --- a table of points typed one by one
{
  const end = (r, I) => r.Y(I)[r.res.t.length - 1], go = (p, o, T, params, method) => { const s = B('src', Object.assign({ kind: 'tableau' }, p), o), I = B('integ'), r = run([s, I], [W(s, I)], T, { params, method }); return Object.assign(r, { s, I, e: r.Y && end(r, I) }); };
  let r = go({ t: '0; 1; 3; 4', y: '0; 2; 2; -1' }, {}, 6); ok('table, straight lines', !r.errors.length && near(r.e, 1 + 4 + 0.5 - 2), [r.errors, r.e]);
  for (const method of ['auto', 'radau']) { r = go({ t: '0; 1; 3; 4', y: '0; 2; 2; -1', how: 'hold' }, {}, 6, '', method); ok('table, stairs, ' + method, near(r.e, 0 + 4 + 2 - 2), r.e); }
  r = go({ t: '3; 0; 1; 4', y: '2; 0; 2; -1' }, {}, 6); ok('table, points in any order', near(r.e, 3.5), r.e);
  r = go({ t: '0; 1; 1; 2', y: '0; 0; 5; 5' }, {}, 2); ok('table, a jump', near(r.e, 5), r.e);
  r = go({ t: '0; 1; t1', y: '0; 3; P', tu: 'min' }, { unit: 'kW' }, 120, 't1 = 2 [min]\nP = 3 [kW]'); ok('table: numbers in the units shown, parameters in theirs', !r.errors.length && near(r.e, 3000 * 30 + 3000 * 60) && !r.units.warns.length, [r.errors, r.e, r.units && r.units.warns]);
  ok('table: the unit comes from the parameters', r.units.of(r.s.id).value.u === 'kW');
  r = go({ t: '0; P', y: '0; 1' }, {}, 1, 'P = 3 [kW]'); ok('table: a power is not a time', r.units.warns.some((w) => w.code === 'time') && BQ.dims.text(r.units.warns[0], 'es').length > 10, r.units.warns);
  for (const [p, c] of [[{ t: '', y: '' }, 'tabnone'], [{ t: '0; 1', y: '0' }, 'tabcell'], [{ t: '0; 1', y: '0; zz' }, 'undef'], [{ t: '0; 1/0', y: '0; 1' }, 'div0']]) { const e = go(p, {}, 1).errors[0]; ok('table, error ' + c, e && e.code === c, e); }
  const q = { type: 'src', id: 'a', p: { kind: 'tableau', t: [0, 1, 2], y: '0, 1, 4' } }; require('../js/reader.js').fix(q); ok('table: lists written another way are read', q.p.t === '0; 1; 2' && q.p.y === '0; 1; 4', q.p);
}
console.log(fails ? `${fails} of ${count} checks of the new blocks FAILED` : `${count} checks of the new blocks passed`);
process.exit(fails ? 1 : 0);
