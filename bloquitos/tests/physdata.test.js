/* The window « Physical data » (js/physdata.js): every line it can write is read by Paramètres without an error
 * or a warning, in the three languages; the numbers of its tables against known values.
 *   node tests/physdata.test.js */
'use strict';
for (const f of ['expr', 'units', 'params', 'i18n', 'physdata']) require('../js/' + f + '.js');
const BQ = globalThis.BQ, P = BQ.physdata;
let n = 0, bad = 0;
const ok = (name, v, info) => { n++; if (!v) { bad++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.abs(b);

const SOLID = ['lam', 'rho', 'cp', 'dif'], FLUID = SOLID.concat('mu');
/** Every line, a range being taken at the value a zone gives (the middle of each) */
function lines() {
  const out = [];
  for (const it of P.IT) {
    if (it.g < 2) for (const k of (it.g ? FLUID : SOLID).concat(P.limits(it))) out.push(P.lineOf(it.id + ':' + k));
    if (it.c) for (const c of it.c) if (c.length > 1) out.push(P.lineOf(it.id + ':' + c[0]));
    if (it.rows) for (const r of it.rows) r[7].forEach((z, i) => { const lo = i ? r[7][i - 1][0] : r[3]; P.setRange(it.id + ':' + r[0], (lo + z[0]) / 2); out.push(Object.assign({ zone: i }, P.lineOf(it.id + ':' + r[0]))); });
  }
  return out;
}
for (const lang of ['fr', 'en', 'es']) {
  BQ.lang = lang;
  const L = lines(), seen = new Set();
  for (const l of L) {
    const pm = BQ.params.build(`${l.name} = ${l.val}${l.unit ? ' [' + l.unit + ']' : ''}  % ${l.com}`);
    ok(lang + ': ' + l.name, pm.nErr === 0 && pm.nWarn === 0 && pm.defs.size === 1 && l.com && !/undefined|NaN/.test(l.com + l.name + l.val), l);
    ok(lang + ': ' + l.name + ' is the name of one value only', l.zone > 0 || !seen.has(l.name), l); seen.add(l.name);
  }
  ok(lang + ': no capital in the middle of a comment', L.every((l) => !/[,:] (?!Stefan|Téflon|Teflon|Teflón)(\p{Lu}\p{Ll}|À )/u.test(l.com)), L.filter((l) => /[,:] (\p{Lu}\p{Ll}|À )/u.test(l.com)).map((l) => l.com));
  ok(lang + ': as many lines as the cards have values', L.length > 150, L.length);
}
// ranges: the zones go up, end at the end of the range, and a typical value is inside its zone
for (const it of P.IT) for (const r of it.rows || []) {
  const id = it.id + ':' + r[0], Z = r[7];
  ok(id + ': zones in order, up to the end', Z.every((z, i) => z[0] > (i ? Z[i - 1][0] : r[3])) && Z[Z.length - 1][0] === r[4], Z.map((z) => z[0]));
  ok(id + ': typical values inside their zone', Z.every((z, i) => z[2] == null || (z[2] >= (i ? Z[i - 1][0] : r[3]) && z[2] < z[0])));
}
// texts: three languages everywhere
const texts = []; for (const it of P.IT) { texts.push(it.n); for (const r of it.rows || []) { texts.push(r[2]); r[7].forEach((z) => texts.push(z[1])); } for (const c of it.c || []) texts.push(c.length > 1 ? c[2] : c[0]); }
ok('every text in the three languages', texts.every((x) => Array.isArray(x) && x.length === 3 && x.every((y) => y && y.trim())), texts.filter((x) => !Array.isArray(x) || x.length !== 3));
// tables of the fluids: one value for each temperature, and known values
for (const [k, d] of Object.entries(P.D)) ok('table ' + k + ': same length for every property, all positive', FLUID.every((p) => d[p].length === d.rho.length && d[p].every((v) => v > 0)));
const val = (id, p, T) => { const f = P.state().f[id]; f.m = 'one'; f.a = T; return +P.lineOf(id + ':' + p).val; };
for (const [id, p, T, v, tol] of [['eau', 'rho', 20, 998.2, 2e-4], ['eau', 'cp', 20, 4184, 1e-3], ['eau', 'mu', 20, 1.002, 5e-3], ['eau', 'lam', 20, 0.598, 5e-3], ['air', 'rho', 20, 1.204, 2e-3], ['air', 'cp', 20, 1006, 2e-3],
  ['mer', 'rho', 20, 1024.8, 5e-4], ['mer', 'cp', 20, 3996, 2e-3], ['mer', 'mu', 20, 1.08, 1e-2], ['eau', 'dif', 20, 0.143, 5e-3]]) ok(`${id} ${p} at ${T} °C`, near(val(id, p, T), v, tol), val(id, p, T));
// the mean is the average of the curve, not the value in the middle: the viscosity of water shows it
{ const f = P.state().f.eau; Object.assign(f, { m: 'avg', a: 20, b: 80 }); const m = +P.lineOf('eau:mu').val, mid = val('eau', 'mu', 50); Object.assign(f, { m: 'avg', a: 80, b: 20 }); const m2 = +P.lineOf('eau:mu').val;
  ok('mean between two temperatures, in either order', m > mid * 1.05 && m < 0.7 && m === m2, [m, mid, m2]); }
console.log(bad ? bad + ' FAILED of ' + n : 'physdata: ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
