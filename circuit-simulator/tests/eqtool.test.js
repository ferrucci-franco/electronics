/* The equation tool on a circuit (js/eqhost.js, and the files of Bloquitos it stands on): its examples in the three
 * languages, the values of the components written in a sheet, a result put in a component.
 *   node tests/eqtool.test.js */
'use strict';
globalThis.DCS = globalThis.DCS || {};
const DCS = globalThis.DCS, C = DCS.comp = require('../js/components.js');
for (const f of ['ranges', 'expr', 'units', 'params', 'eqsolve', 'eqtool']) require('../../bloquitos/js/' + f + '.js');
require('../js/eqhost.js');
const BQ = globalThis.BQ, S = BQ.eqsolve, H = BQ.eqhost;
let n = 0, bad = 0;
const ok = (name, v, info) => { n++; if (!v) { bad++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };

// ---- every example is solved, without a word of complaint, and gives what one finds by hand
const W = { inv: 'R2 = 100 kΩ', noninv: 'R2 = 100 kΩ, R1 = 10 kΩ', range: 'Vo 4.9..5.1, R1 13.529..14.49', power: 'RL = 19.098 Ω', diode: 'I = 4.3075 mA, Vd = 0.69249 V',
  bjt: 'IB = 20 µA, RC = 3 kΩ, RB = 565 kΩ', rlc: 'C = 2.533 µF, R = 12.566 Ω', cosphi: 'C = 83.22 µF' };
for (const l of ['fr', 'en', 'es']) for (const x of H.EX) {
  BQ.lang = l;
  const o = { text: BQ.eqtool.exText(x), params: '', start: x.start, unit: x.unit, limit: 20000 }, R = S.run(o);
  const got = R.unknowns.map((v) => (v.ranges ? v.n + ' ' + v.ranges.map((r) => S.fmt(r.lo) + '..' + S.fmt(r.hi)).join(' ') : `${v.n} = ${S.fmt(v.shown)} ${v.u}`)).join(', ');
  ok(`example ${x.id} (${l})`, got === W[x.id] && !R.problems.length, [got, R.problems]);
  ok(`example ${x.id} (${l}): a name in this language`, x.n.length === 3 && x.n.every(Boolean));
  if (x.id === 'power') ok('power: the two resistors', S.run(Object.assign({ all: true }, o)).blocks[0].sols.map((y) => S.fmt(y[0])).sort().join() === '130.9,19.098');
}
ok('none of them is an example of Bloquitos', !H.EX.some((x) => BQ.eqtool.EX.some((y) => y.id === x.id)));

// ---- a circuit
BQ.lang = 'en';
const plain = (s) => String(s).replace(/<[^>]+>/g, '');
globalThis.document = globalThis.document || { createElement: () => { let h = ''; return { set innerHTML(v) { h = v; }, get textContent() { return plain(h); } }; } };
const comp = (name, type, props) => ({ id: name || type, type, name, props: Object.assign(C.defaults(type), props || {}) });
const log = [];
const ckt = { comps: [comp('R1', 'resistor', { R: 4700 }), comp('D1', 'diode', {}), comp('C1', 'capacitor', { C: 2.2e-8 }), comp('V1', 'vsource', { V: 12 }), comp('Q1', 'bjt', { beta: 150 }), comp('e', 'resistor', { R: 10 }), comp('', 'ground')], wires: [] };
DCS.app = { circuit: ckt, checkpoint: () => log.push('checkpoint'), commit: () => log.push('commit'), ui: { propLabel: (c, p) => p.key + '<sub>x</sub>', update() {} } };
let units = true;
BQ.eqtool.state = () => ({ units });
const code = (u) => H.lines(u).map((q) => q.l.code);
ok('the values, with their prefix', ['R1 = 4.7 [kΩ]', 'C1 = 22 [nF]', 'V1 = 12 [V]', 'beta_Q1 = 150'].every((x) => code().includes(x)), code());
ok('without units: in SI', ['R1 = 4700', 'C1 = 2.2e-8', 'V1 = 12'].every((x) => code(false).includes(x)), code(false));
ok('a name that is a constant here (e) is left out', !code().some((x) => /^e /.test(x)));
for (const u of [true, false]) { const R = S.run({ text: code(u).join('\n'), params: '', units: u }); ok('the lines are read by the tool, and give the values back (units ' + u + ')', !R.problems.length && !R.unknowns.length && Math.abs(R.Ls[0].def.s - 4700) < 1e-9, R.problems); }
// every component of the app, with its default values, can be written in a sheet
for (const k of Object.keys(C.TYPES)) { ckt.comps = [comp('X1', k)]; const R = S.run({ text: code().join('\n'), params: '' }); ok('values of ' + k, !R.problems.length && !R.unknowns.length, [code(), R.problems]); }

ckt.comps = [comp('R1', 'resistor', { R: 1000 }), comp('R2', 'resistor', { R: 2000 }), comp('C1', 'capacitor'), comp('Q1', 'bjt')];
const ohm = BQ.units.parse('Ω').d, none = BQ.expr.D0;
ok('a name of the circuit: its button', /^<button.*Put in R2<\/button>$/.test(H.put.html({ n: 'R2', d: ohm, x: 1 }, 'data-ep="0"')));
{ const h = H.put.html({ n: 'Rf', d: ohm, x: 1 }, ''); ok('another name: the list of the resistors, and of nothing else', /R1 \(1 kΩ\).*R2 \(2 kΩ\)/.test(h) && !/C1|Q1/.test(h), h); }
ok('another name, no unit: nothing', H.put.html({ n: 'Av', d: none, x: -10 }, '') === '');
ok('the name of a resistor with the unit of a voltage: not put in it', !/button/.test(H.put.html({ n: 'R1', d: BQ.units.parse('V').d, x: 1 }, '')));
ok('a result put in', H.put.go({ n: 'R2', x: 1e5, d: ohm }) === 'R2 = 100 kΩ in the circuit (before: 2 kΩ)' && ckt.comps[1].props.R === 1e5 && log.join() === 'checkpoint,commit', log);
ok('a result put in one that was chosen', /^R1 = 3\.3 kΩ/.test(H.put.go({ n: 'Rf', x: 3300, d: ohm }, 'R1')) && ckt.comps[0].props.R === 3300);
ok('a negative resistance is refused, and said', /only takes values/.test(H.put.go({ n: 'R2', x: -5, d: ohm })) && ckt.comps[1].props.R === 1e5);
ok('without units, by the name alone', (units = false, /Put in beta_Q1/.test(H.put.html({ n: 'beta_Q1', x: 80 }, '')) && /80/.test(H.put.go({ n: 'beta_Q1', x: 80 })) && ckt.comps[3].props.beta === 80));
ok('a prefix when it helps', H.pretty(1.5915e-7, 'F') === '= 159.15 nF' && H.pretty(12, 'V') === '' && H.pretty(3, '') === '');
console.log(bad ? bad + ' FAILED of ' + n : 'eqtool: ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
