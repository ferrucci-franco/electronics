// Text blocks (js/textnote.js, js/notes.js): the notes of the examples — in the three languages, with equations
// that KaTeX reads — a circuit that solves the same with and without them, what a note from a file may hold, and
// the module itself, which is the one of Bloquitos. Its Markdown is checked there (bloquitos/tests/textnote.test.js).
// Run: node tests/notes.test.js
'use strict';
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
globalThis.DCS = {};
DCS.comp = require('../js/components.js');
DCS.digital = require('../js/digital.js');   // (the parts of the digital sheets: their examples are read too)
DCS.netlist = require('../js/netlist.js');
DCS.solver = require('../js/solver.js');
require('../js/examples.js');
globalThis.katex = require('../js/vendor/katex/katex.min.js');
const TN = require('../js/textnote.js');
let fails = 0, count = 0;
const ok = (name, c, info) => { count++; if (!c) { fails++; console.log('FAIL', name, info !== undefined ? JSON.stringify(info) : ''); } };
const half = (v) => Math.round(v * 2) / 2;

let withNotes = 0;
for (const key of DCS.examples.keys) {
  const other = DCS.examples.digital(key) || DCS.examples.power(key);   // (sheets of another kind: their netlist is not built here)
  const c = DCS.examples.get(key), ns = c.notes || [];
  // every example is explained: a note shown unfolded, and « to try », folded when the example opens
  ok(key + ': explained by a note, and things to try', ns.length >= 2, ns.length);
  if (!ns.length) continue;
  withNotes++;
  // what the app keeps of them when the circuit is loaded (app.loadCircuit): everything
  ok(key + ': the notes are kept as they are when read', JSON.stringify(TN.cleanList(ns, half)) === JSON.stringify(ns), ns.map(n => [n.x, n.y, n.w]));
  ok(key + ': ids of their own', new Set(ns.map(n => n.id).concat(c.comps.map(q => q.id), c.wires.map(q => q.id))).size === ns.length + c.comps.length + c.wires.length);
  ok(key + ': the first is shown unfolded, « to try » opens folded', ns[0].open !== false && ns[ns.length - 1].open === false);
  for (const n of ns) for (const l of TN.LANGS) {
    ok(key + ' ' + n.id + ' ' + l + ': a title and a text', !!(n.title[l] && n.text[l] && n.text[l].length > 30), n.title);
    const h = TN.md(n.text[l]);
    ok(key + ' ' + n.id + ' ' + l + ': equations that KaTeX reads', !/katex-error/.test(h) && !/\$/.test(h.replace(/<annotation[\s\S]*?<\/annotation>/g, '')), n.text[l]);
    ok(key + ' ' + n.id + ' ' + l + ': no HTML in the text (it would be shown as text)', !/&lt;\/?[a-z]/.test(h));
    // (French and Spanish write the decimals with a comma, English with a point)
    ok(key + ' ' + n.id + ' ' + l + ': decimals as the language writes them', l === 'en' ? !/\d\{,\}\d/.test(n.text[l]) : !/\$[^$]*\d\.\d[^$]*\$/.test(n.text[l]), n.text[l]);
  }
  // below the circuit, not over it
  const b = c.comps.concat(c.wires.map(w => ({ x: Math.max(w.x1, w.x2), y: Math.max(w.y1, w.y2) }))).reduce((m, q) => Math.max(m, q.y), -Infinity);
  for (const n of ns) ok(key + ' ' + n.id + ': under the circuit', n.y >= b + 2, [n.y, b]);
  // side by side, not one over the other (22 px to a step of the grid at zoom 1), and near the circuit: not far under
  // it, which would make it small once everything is fitted in the view
  const row = ns.slice().sort((p, q) => p.x - q.x);
  for (let i = 0; i + 1 < row.length; i++) ok(key + ': ' + row[i].id + ' and ' + row[i + 1].id + ' side by side', row[i + 1].x >= row[i].x + row[i].w / 22 + 0.5 || Math.abs(row[i + 1].y - row[i].y) >= 6, [row[i].x, row[i].w, row[i + 1].x]);
  for (const n of ns) ok(key + ' ' + n.id + ': just under the circuit', n.y <= b + 6, [n.y, b]);
  if (other) continue;
  // the solver does not see them
  const bare = Object.assign({}, c); delete bare.notes;
  const flat = (x) => JSON.stringify(x, (k, v) => (v instanceof Map ? Array.from(v) : v instanceof Set ? Array.from(v) : typeof v === 'function' ? undefined : v));
  ok(key + ': the same netlist with and without its notes', flat(DCS.netlist.build(c)) === flat(DCS.netlist.build(bare)) && flat(DCS.netlist.build(c)).length > 50);
}
ok('every example is explained by a note', withNotes === DCS.examples.keys.length, [withNotes, DCS.examples.keys.length]);
// the figures written in the notes are those of the circuits
{
  const c = DCS.examples.get('divider'), R = (n) => c.comps.find(q => q.name === n).props.R, V = c.comps.find(q => q.name === 'V1').props.V;
  ok('divider: 4 mA and 8 V', Math.abs(V / (R('R1') + R('R2')) - 4e-3) < 1e-12 && Math.abs(V * R('R2') / (R('R1') + R('R2')) - 8) < 1e-9);
  const t = DCS.examples.get('thevenin'), r = (n) => t.comps.find(q => q.name === n).props.R, par = r('R1') * r('R2') / (r('R1') + r('R2')), rth = r('R3') + par;
  const eth = t.comps.find(q => q.name === 'V1').props.V * r('R2') / (r('R1') + r('R2')) + t.comps.find(q => q.name === 'I1').props.I * rth;
  ok('thevenin: 4.4 kΩ, 11.6 V, 1.57 mA', Math.abs(rth - 4400) < 1e-6 && Math.abs(eth - 11.6) < 1e-9 && Math.abs(eth / (rth + r('RL')) * 1e3 - 1.57) < 0.005, [rth, eth]);
  const z = DCS.examples.get('zener'), zp = (n) => z.comps.find(q => q.name === n).props;
  ok('zener: 14.7 mA, 5.1 mA, out of breakdown near 350 Ω', Math.abs((zp('V1').V - zp('DZ1').Vz) / zp('RS').R * 1e3 - 14.7) < 0.05 && Math.abs(zp('DZ1').Vz / zp('RL').R * 1e3 - 5.1) < 1e-9 && Math.abs(zp('RS').R * zp('DZ1').Vz / (zp('V1').V - zp('DZ1').Vz) - 350) < 5);
  const i = DCS.examples.get('inverting'), ip = (n) => i.comps.find(q => q.name === n).props;
  ok('inverting: gain −10', ip('R2').R / ip('R1').R === 10);
  const rc = DCS.examples.get('rc'), rp = (n) => rc.comps.find(q => q.name === n).props;
  ok('rc: τ = 1 ms', Math.abs(rp('R1').R * rp('C1').C - 1e-3) < 1e-12);
  const q = DCS.examples.get('rlc'), qp = (n) => q.comps.find(x => x.name === n).props, w0 = 1 / Math.sqrt(qp('L1').L * qp('C1').C), zeta = qp('R1').R / 2 * Math.sqrt(qp('C1').C / qp('L1').L);
  ok('rlc: ω0 ≈ 3160 rad/s (≈ 500 Hz), ζ ≈ 0.16, critical at 632 Ω', Math.abs(w0 - 3160) < 5 && Math.abs(w0 / 2 / Math.PI - 500) < 5 && Math.abs(zeta - 0.16) < 0.005 && Math.abs(2 * Math.sqrt(qp('L1').L / qp('C1').C) - 632) < 1, [w0, zeta]);
}
// a note from a file, on the grid of the circuit
ok('a note read from a file: on half a grid step, bounded, known fields only',
  JSON.stringify(TN.cleanList([{ id: 'n1', x: 3.26, y: '-2.74', w: 5, title: { fr: 'a', xx: 'b' }, text: 'c', open: false, onclick: 'x' }], half)) === JSON.stringify([{ id: 'n1', x: 3.5, y: -2.5, w: TN.WMIN, title: { fr: 'a' }, text: 'c', open: false }]));
// the module is the one of Bloquitos, file for file
for (const f of ['js/textnote.js', 'css/textnote.css']) {
  const other = path.join(__dirname, '..', '..', 'bloquitos', f);
  ok(f + ' is the same as in Bloquitos', fs.existsSync(other) && fs.readFileSync(other, 'utf8') === fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
}
// the page loads what the notes need, in the order they need it
{
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), at = (s) => html.indexOf(s);
  ok('index.html: KaTeX, the module, then the app and its notes', at('js/vendor/katex/katex.min.js') > 0 && at('js/vendor/katex/katex.min.js') < at('js/textnote.js') && at('js/textnote.js') < at('js/app.js') && at('js/app.js') < at('js/notes.js') && at('css/textnote.css') > 0 && at('js/vendor/katex/katex.min.css') > 0);
  ok('KaTeX is in the app, with its fonts and its licence', ['katex.min.js', 'katex.min.css', 'LICENSE'].every(f => fs.existsSync(path.join(__dirname, '..', 'js/vendor/katex', f))) && fs.readdirSync(path.join(__dirname, '..', 'js/vendor/katex/fonts')).some(f => /\.woff2$/.test(f)));
}
console.log(fails ? `${fails} FAILED of ${count}` : `text blocks: ${count} checks passed`);
process.exit(fails ? 1 : 0);
