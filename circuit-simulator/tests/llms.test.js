// The guide for AI assistants (llms.txt) says what the code does: it is what tools/llms.js writes, every type of
// part has its line, and every circuit it shows is read and solved without a word. Run: node tests/llms.test.js
'use strict';
globalThis.window = globalThis;
const fs = require('fs'), path = require('path');
const { check, load } = require('../tools/check.js');
const L = require('../tools/llms.js');
const D = load(), R = D.reader, C = D.comp, I = D.i18n;
let fails = 0, count = 0;
const ok = (name, c, info) => { count++; if (!c) { fails++; console.log('FAIL', name, info !== undefined ? JSON.stringify(info).slice(0, 600) : ''); } };
const ROOT = path.join(__dirname, '..');
const guide = fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8');

// the file beside the app is the one the tool writes now
ok('llms.txt is up to date (node tools/llms.js)', L.current().text === guide);
ok('it opens with the line the app knows it by', guide.startsWith(R.HEAD + '\n'), guide.slice(0, 60));
ok('nothing left to fill in', !/\{\{[A-Z]|undefined|\| \? \|/.test(guide));
ok('its date', /\(\d{4}-\d{2}-\d{2}\)/.test(guide));

// the convention of the phases it gives is the one of the sheet (js/components.js, cos by default: js/app.js)
ok('the phases of an electrotechnics sheet are those of a cosine, and the guide says so', /app\.power\(\) && !app\.circuit\.sinref/.test(fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8')) && guide.includes('cos(ωt + `ph`)'));

// every type has its line, in the table of its kind of sheet; no line for a type that is gone
const types = Object.keys(C.TYPES);
for (const t of types) {
  ok('« ' + t + ' » has its note', typeof L.NOTES[t] === 'string' && L.NOTES[t].length > 5);
  if (t === 'ground') continue;
  const row = guide.split('\n').find(l => l.startsWith('| `' + t + '` | '));
  ok('« ' + t + ' » has its line in a table', !!row, t);
  if (!row) continue;
  const c = { id: 'x', type: t, name: '', x: 0, y: 0, rot: 0, flip: false, props: C.defaults(t) };
  for (const n of R.pinNames(c)) ok('« ' + t + ' »: its terminal ' + n, row.split(' | ')[1].includes('`' + n + '`'), row.slice(0, 120));
  // what its note names between back quotes is one of its values, of its terminals, a choice of one of its values, or a type
  const T = C.TYPES[t], keys = new Set(T.props.map(d => d.key)), choices = new Set([].concat(...T.props.map(d => (d.vals || d.options || []).map(String))));
  for (const m of L.NOTES[t].matchAll(/`([^`]+)`/g)) {
    const w = m[1], key = w.split(':')[0];
    ok('« ' + t + ' »: the note names « ' + w + ' », which it has', keys.has(key) || R.pinNames(c).includes(w) || choices.has(w) || types.includes(w) || R.pinIndex(c, w) >= 0 || /^(in\d|d\d|\d:\d)$/.test(w), w);
    if (w.includes(':') && keys.has(key)) { const d = T.props.find(q => q.key === key), v = w.split(':')[1].trim().replace(/"/g, ''); ok('« ' + t + ' »: « ' + w + ' » is a value it takes', d.type === 'bool' ? v === 'true' || v === 'false' : d.type === 'select' ? (d.vals || d.options || []).map(String).includes(v) || !(d.vals || d.options || []).length : true, w); }
  }
}
for (const t of Object.keys(L.NOTES)) ok('the note « ' + t + ' » is that of a type', !!C.TYPES[t]);
ok('each kind of sheet has its table', L.ANALOG.length > 20 && L.DIGITAL.length > 15 && L.POWER.length > 5 && L.ANALOG.concat(L.DIGITAL, L.POWER).length === types.length - 1);

// every circuit the guide shows: read and solved, nothing to put right
const blocks = Array.from(guide.matchAll(/```json\n([\s\S]*?)\n```/g), m => m[1]);
ok('the guide shows circuits', blocks.length >= 6, blocks.length);
const seen = { analog: 0, digital: 0, power: 0, position: 0 };
for (const b of blocks) {
  const r = check(b), name = (/"title": "([^"]+)"/.exec(b) || [0, b.slice(0, 40)])[1];
  ok('the example « ' + name + ' » is read', r.found, r.problems);
  ok('the example « ' + name + ' »: nothing to put right', r.ok && !r.problems.length, r.problems);
  ok('the example « ' + name + ' »: results', r.results.length > 0, r.results);
  if (r.found) { seen[r.kind]++; if (r.form === 'by position') seen.position++; }
}
ok('an example for each kind of sheet, and one by position', seen.analog >= 3 && seen.digital >= 1 && seen.power >= 1 && seen.position === 1, seen);
// the numbers of the examples are those their text announces
{
  const div = check(blocks.find(b => b.includes('"Voltage divider"')));
  ok('the divider: 8 V at « out »', div.results.some(l => /V\(out\) = 8\.00 V/.test(l)), div.results);
  const inv = check(blocks.find(b => b.includes('"Inverting amplifier"')));
  ok('the inverting amplifier: gain −10 (±0.5 V in, ±5 V out)', inv.results.some(l => /V\(out\): from −5\.00 V to 5\.00 V/.test(l)), inv.results);
  const half = check(blocks.find(b => b.includes('"Half adder"')));
  ok('the half adder: its table', half.results.join('/').replace(/\s+/g, ' ').includes('1 1 | 0 1'), half.results);
  const pos = check(blocks.find(b => b.includes('"comps"')));
  ok('by position: the same divider', pos.form === 'by position' && pos.results.some(l => /= 8\.00 V/.test(l)), pos.results);
}
// the places of the terminals it gives are those of the code
{
  const row = guide.split('\n').find(l => l.startsWith('| `opamp` | + (-3, 1)'));
  ok('the terminals of the op-amp, turn by turn', !!row && row.includes('+ (-1, -3) - (1, -3) out (0, 3)'), row);
  const c = { id: 'x', type: 'opamp', name: '', x: 0, y: 0, rot: 1, flip: false, props: C.defaults('opamp') };
  ok('…as the app places them', JSON.stringify(C.terminals(c)) === '[[-1,-3],[1,-3],[0,3]]', C.terminals(c));
}
// the commands it names are those of the app (in English, as the guide is)
const en = I.T.en;
for (const [key, said] of [['ai_paste', 'Paste the answer'], ['ai_file', 'Open a file…'], ['file_open', 'Open file…'], ['file', 'File'], ['tidy', 'Prettify']]) {
  ok('« ' + said + ' » is a command of the app', en[key] === said, en[key]);
  ok('the guide names « ' + said + ' »', guide.includes(said));
}
ok('the guide says what cannot be written by nodes', /cannot be written by nodes: the clamps/.test(guide));
// the page and its offline copy: the app reads the guide beside it, and the reader is loaded before the AI window
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ok('index.html loads the reader, then the AI window', html.indexOf('js/reader.js') > 0 && html.indexOf('js/ai.js') > html.indexOf('js/reader.js') && html.indexOf('js/ai.js') > html.indexOf('js/app.js'));
  ok('the AI button is in the header', /id="aiBtn"/.test(html));
  ok('ai.js reads llms.txt beside the page', /fetch\('llms\.txt'\)/.test(fs.readFileSync(path.join(ROOT, 'js', 'ai.js'), 'utf8')));
}
console.log(`${count - fails}/${count} checks passed`);
if (fails) process.exit(1);
