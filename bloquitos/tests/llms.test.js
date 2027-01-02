// llms.txt, the guide for AI assistants published beside the app: it is what tools/llms.js writes from the code,
// it covers every block, and what it shows as an example is accepted by the app.
// Run: node tests/llms.test.js          (after a change to the blocks: node tools/llms.js)
'use strict';
const fs = require('fs'), path = require('path');
globalThis.katex = require('../js/vendor/katex/katex.min.js');
globalThis.TextNote = require('../js/textnote.js');
const L = require('../tools/llms.js');
for (const f of ['i18n', 'reader', 'dims']) require('../js/' + f + '.js');
require('../library/std.js'); require('../library/ds46.js'); require('../js/simrun.js');
const BQ = globalThis.BQ, { check } = require('../tools/check.js');
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const file = path.join(__dirname, '../llms.txt'), txt = fs.readFileSync(file, 'utf8'), tpl = fs.readFileSync(path.join(__dirname, '../tools/llms.template.md'), 'utf8');

ok('llms.txt is what tools/llms.js writes today (run: node tools/llms.js)', L.current().text === txt);
ok('nothing left to fill in', !/\{\{[A-Z]+\}\}|\| \? \|/.test(txt));
// --- every block, every kind of source; nothing for a block that is gone
const types = Object.keys(BQ.blocks.DEFS);
ok('every type of block has its line', types.every((t) => L.NOTES[t] && L.NOTES[t][1] && txt.includes('| `' + t + '` |')), types.filter((t) => !L.NOTES[t]));
ok('no line for a block that does not exist', Object.keys(L.NOTES).every((t) => types.includes(t)), Object.keys(L.NOTES).filter((t) => !types.includes(t)));
ok('every kind of source has its line, and no other', BQ.blocks.SRC_KINDS.every((k) => L.SRC_NOTES[k] && txt.includes('| `' + k + '` |')) && Object.keys(L.SRC_NOTES).every((k) => BQ.blocks.SRC_KINDS.includes(k)));
for (const t of types) if (t !== 'src' && t !== 'ss') for (const k of Object.keys(BQ.blocks.DEFS[t].p)) ok(`${t}: its parameter ${k} is in the table, with its default`, new RegExp('\\| `' + t + '` \\|[^\\n]*`' + k + ': ').test(txt));
for (const k of BQ.blocks.SRC_KINDS) for (const f of Object.keys(BQ.blocks.SRC_DEF[k])) ok(`source ${k}: its field ${f} is in the table`, new RegExp('\\| `' + k + '` \\|[^\\n]*`' + f + ': ').test(txt));
// (a parameter named between back quotes in what a block does must be one of its parameters, or a word of the list)
const WORDS = new Set(['name', 'x', 'u', 'u1', 'u2', 't', 'Ts', 'integ', 'low', 'high', 'const', 'slope', 'gauss', 'unif']);
for (const [t, n] of Object.entries(L.NOTES)) for (const m of [...n[1].matchAll(/`([^`]+)`/g)].filter((x) => /^\w+$/.test(x[1]))) ok(`${t}: « ${m[1]} », named in its line, is one of its parameters`, m[1] in (BQ.blocks.DEFS[t].p || {}) || WORDS.has(m[1]), m[1]);
for (const [k, n] of Object.entries(L.SRC_NOTES)) for (const m of [...n.matchAll(/`([^`]+)`/g)].filter((x) => /^\w+$/.test(x[1]))) ok(`source ${k}: « ${m[1]} », named in its line, is one of its fields`, m[1] in BQ.blocks.SRC_DEF[k] || WORDS.has(m[1]), m[1]);
ok('the functions of an expression are those of the app', Object.keys(BQ.expr.FN).every((f) => new RegExp('[` ]' + f + '[` ]').test(txt.split('- Functions:')[1].split('\n')[0])));
for (const u of ['bar', 'atm', 'L', 'min', 'h', '°C', 'tr/min', 'rpm', '%', 'N·s/m', 'J/(kg·K)', 'L/min', 'kΩ', 'µF', 'cm²', 'km/h', '°', 'rad/s']) ok(`the unit ${u}, named in the guide, is known to the app`, !BQ.units.parse(u).err && txt.includes(u), u);
ok('the methods and the styles named are those of the app', ['auto', 'radau', 'rk4', 'euler', 'temporel', 'laplace', 'din'].every((w) => txt.includes('`' + w + '`')));

// --- what the guide shows is accepted
const blocks = [...txt.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]);
const models = blocks.filter((b) => /"app"\s*:/.test(b)), parts = blocks.filter((b) => !/"app"\s*:/.test(b));
ok('the guide shows a whole diagram', models.length >= 1 && blocks.length >= 2);
for (const m of models) { const R = check(BQ, m); ok('a diagram of the guide: read without a word, simulated, no warning', R.ok && R.errors.length === 0 && R.warnings.length === 0 && R.signals.length > 0, [R.errors, R.warnings]); }
for (const p of parts) { let b = null; try { b = JSON.parse(p); } catch (e) { /* not JSON */ }
  ok('a block shown alone is JSON', !!b && !!b.type, p.slice(0, 60));
  if (b) { const r = BQ.reader.read({ app: 'bloquitos', blocks: [b], wires: [] }); ok(`the block ${b.type} shown alone is read without a word`, r.finds.length === 0 && r.model.blocks.length === 1, r.finds); } }
{ const m = /`(\{"id": "n1"[^`]+\})`/.exec(txt); let n = null; try { n = JSON.parse(m[1]); } catch (e) { /* */ }
  ok('the note shown is JSON, and the app keeps it', !!n && globalThis.TextNote.cleanList([n]).length === 1 && globalThis.TextNote.cleanList([n])[0].id === 'n1'); }
// --- a library that is put away is not named; the sweep and the units of the plots, as the guide writes them
for (const [k, l] of Object.entries(BQ.library)) if (l.away) ok(`the library ${k}, put away, is not in the guide`, !txt.includes(k) && !txt.includes(l.name.en));
{ const base = JSON.parse(models[0]), run = (x) => check(BQ, JSON.stringify(Object.assign(JSON.parse(JSON.stringify(base)), x)));
  const sw = [...txt.matchAll(/`"sweep": (\{[^`]+\})`/g)].map((m) => JSON.parse(m[1])), at = (q) => BQ.simrun.prepare(Object.assign(BQ.reader.read(JSON.parse(JSON.stringify(Object.assign({}, base, { sweep: q })))).model)).sw;
  ok('the sweeps of the guide are accepted, and give their values', sw.length === 3 && sw.every((q) => run({ sweep: q }).ok) && at(sw[0]).vs.length === 5 && at(sw[1]).vs.join() === '1,2,5', sw.map((q) => run({ sweep: q }).errors));
  { const p = BQ.simrun.prepare(BQ.reader.read(JSON.parse(JSON.stringify(Object.assign({}, base, { sweep: sw[2] })))).model); ok('the one of two parameters: 4 × 3 simulations', p.dims.join() === '4,3' && p.sims.length === 12 && p.sws[1].name === 'C', p.dims); }
  ok('limits written as texts are numbers', at(Object.assign({}, sw[0], { from: '1', to: '10', n: '4' })).vs.join() === '1,4,7,10');
  ok('a sweep of a computed or unknown parameter is an error', !run({ sweep: Object.assign({}, sw[0], { key: 'τ' }) }).ok && !run({ sweep: Object.assign({}, sw[0], { key: 'zz' }) }).ok);
  const du = (d) => { const p = JSON.parse(JSON.stringify(base.plots)); p[0].du = d; return run({ plots: p }).warnings; };
  ok('the unit of a plot: accepted, or said', !du({ 'uC:0': 'mV' }).length && du({ 'uC:0': 'kg' }).length === 1 && du({ 'uC:0': 'zorg' }).length === 1 && du({ 'no:0': 'V' }).length === 1, [du({ 'uC:0': 'mV' }), du({ 'uC:0': 'kg' })]); }
// --- where it is found
ok('the guide gives the address of the app, of the checker, and how a diagram reaches the app', txt.includes(L.SITE + 'tools/check.js') && /AI button \(two sparkles, in the top bar\) > Paste the answer/.test(txt) && /Menu > Open a file/.test(txt) && /AI button > Copy the instructions/.test(txt) && /"With my diagram"/.test(txt));
ok('the commands it names exist under these names', /^Open a file/.test(BQ.tIn('m_open', 'en')) && BQ.tIn('ai_paste', 'en') === 'Paste the answer' && BQ.tIn('ai_s1', 'en') === 'Copy the instructions' && BQ.tIn('ai_for_mine', 'en') === 'With my diagram' && /^Open a file/.test(BQ.tIn('ai_file', 'en')));
ok('the template is where the prose lives: the tables are not written in it by hand', /\{\{BLOCKS\}\}/.test(tpl) && /\{\{SOURCES\}\}/.test(tpl) && /\{\{FUNCTIONS\}\}/.test(tpl) && !/\| `gain` \|/.test(tpl));
ok('the offline copy of the app keeps the guide', /'llms\.txt'/.test(fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8')));

console.log(fails ? `${fails} FAILED of ${count}` : `llms: ${count} checks passed`);
process.exit(fails ? 1 : 0);
