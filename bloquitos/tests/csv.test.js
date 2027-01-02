/* The curves as a CSV file (js/csv.js): one run, and a sweep whose runs unditas.com opens as objects.
 * node tests/csv.test.js */
'use strict';
for (const f of ['expr', 'units', 'params', 'blocks', 'i18n', 'eig', 'engine', 'router', 'draw', 'examples', 'csv']) require('../js/' + f + '.js');
const EN = BQ.engine, CSV = BQ.csv;
let count = 0, fails = 0;
const ok = (name, c, info) => { count++; if (c !== true) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const read = (txt) => { const L = txt.split('\r\n'), split = (l) => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map((m) => m[1].replace(/^"|"$/g, '').replace(/""/g, '"')).slice(0, l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).length); return { head: split(L[0]), rows: L.slice(1).map((l) => l.split(',')) }; };
/** How unditas cuts a column name into objects and a leaf (its src/parsers/csv-tree-grouping.js, splitDottedName),
 *  after the unit in square brackets at the end has been taken off. */
const cut = (h) => { const name = h.replace(/\s*\[[^\]]+\]\s*$/, ''), out = []; let a = 0; for (let i = 1; i < name.length - 1; i++) if (name[i] === '.' && /[\p{L}\p{N}_\])]/u.test(name[i - 1]) && /[\p{L}_]/u.test(name[i + 1])) { out.push(name.slice(a, i)); a = i + 1; } out.push(name.slice(a)); return out; };
const sweep = (id, key, vs, tEnd) => {
  const m = BQ.examples.list().find((e) => e.id === id).build(), pm = BQ.params.build(m.params), L = pm.defs.get(key); let signals = null;
  const runs = vs.map((v) => { const vals = BQ.params.revalue(pm, { [key]: v }), c = EN.compile(m, { pm, vals, tEnd }); if (!signals) signals = c.sys.signals.map((s) => ({ name: s.name || 'Gain', unit: s.unit, idx: s.idx })); return { v, res: EN.simulate(c.sys, { tEnd, method: 'auto' }) }; });
  return { signals, runs, key, unit: L.unitSrc };
};
// ---------------------------------------------------------------- one run
{
  const o = { signals: [{ name: 'x', unit: 'm', idx: 0 }, { name: 'Gain', unit: '', idx: 1 }, { name: 'Gain', unit: '', idx: 2 }], res: { t: [0, 0.1], Y: [[1, 2.5], [3, 4], [5, NaN]] } }, r = read(CSV.text(o));
  ok('one run: t, then one column per signal; two blocks without a name are told apart', JSON.stringify(r) === JSON.stringify({ head: ['t [s]', 'x [m]', 'Gain', 'Gain_2'], rows: [['0', '1', '3', '5'], ['0.1', '2.5', '4', 'NaN']] }), r);
}
// ---------------------------------------------------------------- a sweep of several parameters
{
  const R = (v) => ({ t: [0, 1], Y: [[v, 2 * v]] }), o = { signals: [{ name: 'x', unit: 'm', idx: 0 }], keys: ['k', 'Tank 1 c'], units: ['N/m', 'N.s/m'], key: 'k', unit: 'N/m', runs: [[10, 0.5], [10, 2.5], [20, 0.5], [20, 2.5]].map((vs, i) => ({ v: vs[0], vs, res: i === 2 ? null : R(i + 1) })) };
  const r = read(CSV.text(o)), H = r.head.slice(1).map(cut);
  ok('several parameters: one object for each combination, named by all its values, the signal under it', JSON.stringify(H) === JSON.stringify([['k = 10 N/m, Tank 1 c = 0.5 N·s/m', 'x'], ['k = 10 N/m, Tank 1 c = 2.5 N·s/m', 'x'], ['k = 20 N/m, Tank 1 c = 2.5 N·s/m', 'x']]) && r.rows[1].join() === '1,2,4,8', [H, r.rows]);
}
// ---------------------------------------------------------------- sweeps of the examples
for (const [id, key, vs, tEnd] of [['msd', 'k', [2.5, 10, 20.25], 10], ['rc', 'R', [0.5, 1, 2], 5], ['moteur', 'J', [0.005, 0.01, 0.02], 10], ['tempsmort', 'τ', [0.2, 1, 2], 20], ['thermostat', 'Ta', [-5.5, 0, 5], 10], ['pendule', 'θ0', [10, 90, 170], 5]]) {
  const o = sweep(id, key, vs, tEnd), txt = CSV.text(o), r = read(txt), n = o.signals.length, H = r.head.slice(1).map(cut);
  ok(id + ': one time column, then every signal of every run', r.head[0] === 't [s]' && r.head.length === 1 + n * vs.length && r.rows.length === 2001 && r.rows.every((l) => l.length === r.head.length), [r.head.length, r.rows.length]);
  ok(id + ': each value of ' + key + ' is one object, named after it; the signals keep their names', H.every((p) => p.length === 2) && new Set(H.map((p) => p[0])).size === vs.length && vs.every((v, k) => H.slice(k * n, (k + 1) * n).every((p) => p[0].startsWith(key + ' = ' + v)) && JSON.stringify(H.slice(k * n, (k + 1) * n).map((p) => p[1])) === JSON.stringify(H.slice(0, n).map((p) => p[1]))), H.slice(0, 3));
  ok(id + ': all the names differ', new Set(r.head).size === r.head.length);
  let bad = 0; o.runs.forEach((q, k) => o.signals.forEach((s, j) => { for (let i = 0; i < r.rows.length; i += 37) if (+r.rows[i][1 + k * n + j] !== +q.res.Y[s.idx][i].toPrecision(10)) bad++; }));
  { const q = CSV.size(o) / txt.length; ok(id + ': its size is told without writing it, within a tenth', q > 0.9 && q < 1.1, q); }
  ok(id + ': every value is in the column of its run', bad === 0, bad);
}
// ---------------------------------------------------------------- names of the objects
{
  const names = (key, vs, u) => CSV.objects(key, vs, u), cuts = (key, vs, u) => names(key, vs, u).map((n) => cut(n + '.x [m]'));
  ok('the unit of the parameter is in the name', names('k', [10], 'N/m')[0] === 'k = 10 N/m');
  for (const [u, v] of [['%', 50], ['N.m', 1.5], ['°C', -3], ['°', 10], ['N*m*s', 0.001], ['m/s²', 9.81], ['', 1e-7], ['Ω', 4.7], ["'", 2]]) { const c = cuts('p_1', [v, v * 2], u); ok('unit « ' + u + ' »: the name is still one object and one signal', c.every((q) => q.length === 2 && q[1] === 'x') && c[0][0] !== c[1][0], c); }
  ok('values that differ only far after the point have different names', new Set(names('k', [1.000001, 1.000002, 1.000003], '')).size === 3, names('k', [1.000001, 1.000002, 1.000003], ''));
  const r = read(CSV.text({ signals: [{ name: '2x', unit: '', idx: 0 }], runs: [{ v: 1, res: { t: [0], Y: [[1]] } }, { v: 2, res: { t: [0], Y: [[2]] } }], key: 'k', unit: '' }));
  ok('a signal whose name begins with a digit stays inside its object', r.head.slice(1).every((h) => cut(h).length === 2), r.head);
}
// ---------------------------------------------------------------- runs that do not share all their instants
{
  const S = [{ name: 'x', unit: '', idx: 0 }], R = (t) => ({ t, Y: [t.map((v) => 10 * v)] });
  let r = read(CSV.text({ signals: S, runs: [{ v: 1, res: R([0, 1]) }, { v: 2, res: R([0, 1, 2]) }, { v: 3, res: null }], key: 'k', unit: '' }));
  ok('a run that stopped early has empty cells after its end; one without a result is left out', JSON.stringify(r.rows) === JSON.stringify([['0', '0', '0'], ['1', '10', '10'], ['2', '', '20']]) && r.head.length === 3, r);
  r = read(CSV.text({ signals: S, runs: [{ v: 1, res: R([0, 1, 2]) }, { v: 2, res: R([0, 0.5, 1, 1.5, 2]) }, { v: 3, res: R([0, 0.75, 1.5]) }], key: 'Ts', unit: 's' }));
  ok('runs sampled at different periods: every instant once, in order, each run on its own', JSON.stringify(r.rows) === JSON.stringify([['0', '0', '0', '0'], ['0.5', '', '5', ''], ['0.75', '', '', '7.5'], ['1', '10', '10', ''], ['1.5', '', '15', '15'], ['2', '20', '20', '']]), r.rows);
}
// ---------------------------------------------------------------- the same file with its numbers, for unditas
(async () => {
  const S = [{ name: 'x', unit: 'm', idx: 0 }, { name: 'q', unit: '', idx: 1 }], R = (t, k) => ({ t, Y: [t.map((v) => k * v / 3), t.map((v, i) => (i % 5 ? i % 2 : NaN))] }), at = (n, d) => Array.from({ length: n }, (_, i) => i * d);
  const cases = { 'one run': { signals: S, res: R(at(3, 0.1), 1) }, 'a long sweep, in several pieces': { signals: S, runs: [1, 2, 3, 4].map((v) => ({ v, res: R(at(30000, 1e-6), v * 1e-7) })), key: 'k', unit: 'N/m' },
    'a run that stopped early': { signals: S, runs: [{ v: 1, res: R(at(50, 1), 1) }, { v: 2, res: R(at(20, 1), 2) }, { v: 3, res: null }], key: 'k', unit: '' },
    'different periods': { signals: S, runs: [{ v: 1, res: R(at(50, 1), 1) }, { v: 2, res: R(at(70, 0.7), 2) }], key: 'Ts', unit: 's' }, 'an example': sweep('msd', 'k', [2.5, 10], 10) };
  for (const [name, o] of Object.entries(cases)) {
    const txt = CSV.text(o), f = CSV.file(o), L = txt.split('\r\n').slice(1).map((l) => l.split(','));
    ok('with its numbers, ' + name + ': the very same file, byte for byte', Buffer.from(await f.blob.arrayBuffer()).equals(Buffer.from('\uFEFF' + txt)));
    let bad = f.columns.length === L[0].length ? 0 : 1e9;
    f.columns.forEach((c, j) => { if (c.length !== L.length) bad++; L.forEach((l, i) => { if (!Object.is(c[i], l[j] === '' ? NaN : Number(l[j]))) bad++; }); });
    ok('… and its columns are exactly what it says', bad === 0, bad);
  }
console.log(fails ? fails + ' FAILED of ' + count : 'curves as CSV: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
})();
