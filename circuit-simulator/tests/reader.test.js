// The answer of an AI assistant, read (js/reader.js): the form by nodes placed and wired by the app, the file of
// the app, what is found wrong and said, and a drawing written back by nodes. Run: node tests/reader.test.js
'use strict';
globalThis.window = globalThis;
const { check, load } = require('../tools/check.js');
const D = load(), R = D.reader, C = D.comp, N = D.netlist, S = D.solver, I = D.i18n;
require('../js/examples.js');
let fails = 0, count = 0;
const ok = (name, c, info) => { count++; if (!c) { fails++; console.log('FAIL', name, info !== undefined ? JSON.stringify(info).slice(0, 600) : ''); } };
const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b));
const ckt = (parts, more) => Object.assign({ app: 'circuit-simulator', version: 1, parts }, more || {});
const codes = (r) => r.finds.map(f => f.code).join(',');
const by = (c, name) => c.comps.find(q => q.name === name);
const solve = (c) => { const net = N.build(c); return { net, res: S.solve(net.ckt, {}) }; };
// which terminals are joined, by the names of the parts (grounds: one node)
const groups = (c) => {
  const g = R.geo(c), m = new Map(), gnd = new Set();
  for (const q of c.comps) if (q.type === 'ground') gnd.add(g.netOf.get(q.id)[0]);
  for (const q of c.comps) if (q.type !== 'ground') g.netOf.get(q.id).forEach((n, j) => { const k = gnd.has(n) ? 'G' : n; if (!m.has(k)) m.set(k, []); m.get(k).push(q.name + '.' + j); });
  return Array.from(m.values()).map(x => x.sort().join(' ')).sort().join(' | ');
};
// a drawing is sound: wires straight, on the grid, none through the body of a part, no part over another
const sound = (c) => {
  for (const w of c.wires) { if (w.x1 !== w.x2 && w.y1 !== w.y2) return 'a slanted wire'; if (![w.x1, w.y1, w.x2, w.y2].every(Number.isInteger)) return 'a wire off the grid'; }
  const bs = c.comps.map(q => C.bounds(q));
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i], b = bs[j]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) return c.comps[i].name + ' over ' + c.comps[j].name; }
  for (const w of c.wires) for (let k = 0; k < bs.length; k++) { const b = bs[k], mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2; if (mx > b[0] && mx < b[2] && my > b[1] && my < b[3]) return 'a wire through ' + c.comps[k].name; }
  return '';
};

/* ---------- circuits written with nothing but the guide (llms.txt) ---------- */
{
  // a voltage divider: 12 V over 1 kΩ + 2 kΩ
  const r = R.read(ckt([
    { type: 'vsource', name: 'V1', V: 12, pins: { '+': 'in', '-': 'GND' } },
    { type: 'resistor', name: 'R1', R: 1000, pins: { 1: 'in', 2: 'out' } },
    { type: 'resistor', name: 'R2', R: 2000, pins: { 1: 'out', 2: 'GND' } }], { kind: 'analog', title: 'Voltage divider', tags: ['out'] }));
  ok('divider: read, by nodes', r.ok && r.form === 'simple' && r.title === 'Voltage divider', r);
  ok('divider: nothing found', !r.finds.length, r.finds);
  ok('divider: a sound drawing', !sound(r.circuit), sound(r.circuit));
  ok('divider: one ground symbol', r.circuit.comps.filter(q => q.type === 'ground').length === 1);
  const { res } = solve(r.circuit);
  ok('divider: solved', res.ok && !res.issues.length, res.issues);
  ok('divider: 8 V across R2, 4 mA', near(res.el[by(r.circuit, 'R2').id].v, 8) && near(res.el[by(r.circuit, 'R1').id].i, 0.004), res.el);
  ok('divider: the node « out » is named and shown', (r.circuit.nodeNames || []).some(n => n.name === 'out' && n.tag) && (r.circuit.nodeNames || []).some(n => n.name === 'in' && !n.tag), r.circuit.nodeNames);
}
{
  // an RC low-pass fed by a square wave (values as an assistant may write them: "1k", "1u")
  const text = 'Here is your filter.\n\n```json\n' + JSON.stringify(ckt([
    { type: 'vsource', name: 'V1', V: 5, lo: 0, wave: 'square', f: 100, pins: { '+': 'in', '-': 'GND' } },
    { type: 'resistor', name: 'R1', R: '1k', pins: { 1: 'in', 2: 'out' } },
    { type: 'capacitor', name: 'C1', C: '1u', pins: { 1: 'out', 2: 'GND' } }]), null, 2) + '\n```\n\nLook at V(out) in the oscilloscope.';
  const k = check(text);
  ok('rc: nothing to put right', k.ok && k.form === 'by nodes' && k.kind === 'analog' && k.parts === 3, k.problems);
  ok('rc: the values are read with their prefix', by(k.circuit, 'R1').props.R === 1000 && near(by(k.circuit, 'C1').props.C, 1e-6), by(k.circuit, 'C1').props);
  ok('rc: the square wave', by(k.circuit, 'V1').props.wave === 'square' && by(k.circuit, 'V1').props.f === 100);
  ok('rc: a period of the steady state', k.results.some(l => /V\(out\): from 3\d\.\d mV to 4\.9\d V, mean 2\.50 V/.test(l)), k.results);
}
{
  // an inverting amplifier of gain −10
  const r = R.read(ckt([
    { type: 'vsource', name: 'Vin', V: 1, pins: { '+': 'in', '-': 'GND' } },
    { type: 'resistor', name: 'R1', R: 1000, pins: { 1: 'in', 2: 'inv' } },
    { type: 'resistor', name: 'Rf', R: 10000, pins: { 1: 'inv', 2: 'out' } },
    { type: 'opamp', name: 'U1', pins: { '+': 'GND', '-': 'inv', out: 'out' } },
    { type: 'resistor', name: 'RL', R: 2000, pins: { 1: 'out', 2: 'GND' } }]));
  ok('inverting: nothing found', r.ok && !r.finds.length, r.finds);
  ok('inverting: a sound drawing', !sound(r.circuit), sound(r.circuit));
  const { res } = solve(r.circuit);
  ok('inverting: −10 V at the output', res.ok && near(res.el[by(r.circuit, 'RL').id].v, -10, 1e-4), res.el && res.el[by(r.circuit, 'RL').id]);
}
{
  // a transistor that switches an LED (three-terminal part, values with a choice)
  const r = R.read(ckt([
    { type: 'vsource', name: 'VCC', V: 5, pins: { '+': 'vcc', '-': 'GND' } },
    { type: 'vsource', name: 'Vin', V: 5, pins: { '+': 'in', '-': 'GND' } },
    { type: 'resistor', name: 'RB', R: 10000, pins: { 1: 'in', 2: 'b' } },
    { type: 'resistor', name: 'RC', R: 220, pins: { 1: 'vcc', 2: 'a' } },
    { type: 'led', name: 'D1', color: 'green', pins: { A: 'a', K: 'c' } },
    { type: 'bjt', name: 'Q1', pol: 'npn', pins: { B: 'b', C: 'c', E: 'GND' } }]));
  ok('bjt switch: nothing found', r.ok && !r.finds.length, r.finds);
  ok('bjt switch: a sound drawing', !sound(r.circuit), sound(r.circuit));
  const led = by(r.circuit, 'D1'), { res } = solve(r.circuit);
  ok('bjt switch: the colour sets the drop of the LED', led.props.color === 'green' && led.props.Vf === C.LED_COLORS.green.vf, led.props);
  ok('bjt switch: the LED is lit', res.ok && res.el[led.id].i > 0.005 && res.el[led.id].i < 0.02, res.el && res.el[led.id]);
}
{
  // digital: a half adder
  const o = { app: 'circuit-simulator', version: 1, kind: 'digital', title: 'Half adder', parts: [
    { type: 'din', name: 'A', pins: { out: 'a' } }, { type: 'din', name: 'B', pins: { out: 'b' } },
    { type: 'dxor', name: 'X1', pins: { in1: 'a', in2: 'b', out: 's' } }, { type: 'dand', name: 'A1', pins: { in1: 'a', in2: 'b', out: 'c' } },
    { type: 'dout', name: 'S', pins: { in: 's' } }, { type: 'dout', name: 'C', pins: { in: 'c' } }] };
  const k = check(JSON.stringify(o));
  ok('half adder: nothing to put right', k.ok && k.kind === 'digital', k.problems);
  ok('half adder: its truth table', k.results.join('/').replace(/\s+/g, ' ').includes('0 0 | 0 0/ 0 1 | 1 0/ 1 0 | 1 0/ 1 1 | 0 1'), k.results);
  ok('half adder: a sound drawing', !sound(k.circuit), sound(k.circuit));
  // a counter: a bus, optional inputs left out
  const r = R.read({ app: 'circuit-simulator', version: 1, kind: 'digital', parts: [
    { type: 'dclk', name: 'CLK', f: 2, pins: { out: 'clk' } }, { type: 'dcnt', name: 'CNT', bits: 4, pins: { CLK: 'clk', Q: 'q' } }, { type: 'dout', name: 'OUT', bits: 4, pins: { in: 'q' } }] });
  ok('counter: nothing found (LOAD, VALUE, RST are optional)', r.ok && !r.finds.length, r.finds);
  // widths that do not agree are said
  const w = R.read({ app: 'circuit-simulator', version: 1, kind: 'digital', parts: [
    { type: 'din', name: 'A', bits: 4, pins: { out: 'a' } }, { type: 'dnot', name: 'N1', pins: { in: 'a', out: 'y' } }, { type: 'dout', name: 'Y', pins: { in: 'y' } }] });
  ok('digital: widths that do not agree', codes(w).includes('d_width'), w.finds);
}
{
  // electrotechnics: a load given by its plate and its capacitor; a three-phase source and a star load
  const k = check(JSON.stringify({ app: 'circuit-simulator', version: 1, kind: 'power', ac: { f: 60, V: 120, U: 208 }, parts: [
    { type: 'acv', name: 'V1', Vrms: 120, pins: { '+': 'L', '-': 'N' } },
    { type: 'resistor', name: 'R1', R: 30, pins: { 1: 'L', 2: 'm' } },
    { type: 'inductor', name: 'L1', L: 0.1, pins: { 1: 'm', 2: 'N' } }] }));
  ok('power: nothing to put right', k.ok && k.kind === 'power', k.problems);
  ok('power: the network of the sheet, and its frequency in the source', k.circuit.ac && k.circuit.ac.f === 60 && by(k.circuit, 'V1').props.f === 60, k.circuit.ac);
  // |Z| = √(30² + (2π·60·0.1)²) = 48.18 Ω → 2.49 A
  ok('power: 2.49 A RMS', k.results.some(l => /^\s*R1: .*i 2\.49 A RMS/.test(l)), k.results);
  const r = R.read({ app: 'circuit-simulator', version: 1, kind: 'power', parts: [
    { type: 'src3', name: 'G1', pins: { L1: 'a', L2: 'b', L3: 'c', N: 'n' } },
    { type: 'load3', name: 'Z1', conn: 'Y', zt: 'R', R: 50, pins: { L1: 'a', L2: 'b', L3: 'c', N: 'n' } },
    { type: 'motor', name: 'M1', pins: { L1: 'a', L2: 'b', L3: 'c' } }] });
  ok('three-phase: nothing found', r.ok && !r.finds.length, r.finds);
  ok('three-phase: a sound drawing', !sound(r.circuit), sound(r.circuit));
  ok('three-phase: joined as written', groups(r.circuit) === 'G1.0 M1.0 Z1.0 | G1.1 M1.1 Z1.1 | G1.2 M1.2 Z1.2 | G1.3 Z1.3', groups(r.circuit));
}

/* ---------- what is tolerated ---------- */
{
  const base = [{ type: 'vsource', name: 'V1', V: 9, pins: { '+': 'a', '-': 'GND' } }, { type: 'resistor', name: 'R1', R: 100, pins: { 1: 'a', 2: 'GND' } }];
  const same = (r, name) => { ok(name + ': read without a word', r && r.ok && !r.finds.length, r && r.finds); if (r && r.ok) { const { res } = solve(r.circuit); ok(name + ': 90 mA', res.ok && near(res.el[by(r.circuit, 'R1').id].i, 0.09), res.el); } };
  const rd = (text) => { const e = R.extract(text); return e.objs.length ? R.read(e.objs[0]) : null; };
  same(rd(JSON.stringify(ckt(base))), 'bare JSON');
  same(rd('Sure!\n```json\n' + JSON.stringify(ckt(base), null, 1) + '\n```\nEnjoy.'), 'a fenced block in prose');
  same(rd('The circuit: ' + JSON.stringify(ckt(base)) + ' — tell me if it works.'), 'JSON in a sentence');
  same(rd('```\n{ "app": "circuit-simulator", "version": 1, // my circuit\n "parts": [\n {"type": "vsource", "name": "V1", "V": 9, "pins": {"+": "a", "-": "GND"}},\n {"type": "resistor", "name": "R1", "R": 100, "pins": {"1": "a", "2": "GND"}},\n ] }\n```'), 'a comment and a comma too many');
  same(rd(JSON.stringify(ckt(base)).replace(/"/g, (m, i) => (i % 2 ? '\u201c' : '\u201d'))), 'typographic quotes');
  same(R.read({ parts: [{ type: 'Voltage_Source', name: 'V1', props: { V: '9 V' }, pins: { pos: 'a', neg: '0' } }, { type: 'Res', name: 'R1', R: '0.1k', pins: ['a', 'gnd'] }] }), 'other words for the same things');
  same(R.read({ parts: [{ type: 'vsource', name: 'V1', V: 9 }, { type: 'resistor', name: 'R1', R: 100 }], nets: [['V1.+', 'R1.1'], { name: 'GND', pins: ['V1.-', 'R1.2'] }] }), 'a list of nets');
  const e = R.extract('See https://ferrucci-lab.com/circuit-simulator/#c=zABCdef_-12 for it.');
  ok('a link of the app is found', e.link && /^#?c=zABCdef_-12$/.test(e.link.replace(/^.*#/, '#').replace(/^#/, '')) && !e.objs.length, e);
  ok('the guide itself is known', R.extract(R.HEAD + '\n\nThe circuit simulator…\n```json\n' + JSON.stringify(ckt(base)) + '\n```').guide === true);
  ok('a text without a circuit', !R.extract('Hello, {"a": 1} and [1, 2].').objs.length && !R.extract('').objs.length);
  ok('the larger circuit of two', R.extract('```json\n' + JSON.stringify(ckt(base.slice(0, 1))) + '\n```\nand\n```json\n' + JSON.stringify(ckt(base)) + '\n```').objs[0].parts.length === 2);
}

/* ---------- what is found, and said in the three languages ---------- */
{
  const r = R.read(ckt([
    { type: 'vsource', name: 'V1', V: 5, pins: { '+': 'in', '-': 'GND' } },
    { type: 'resistor', name: 'R1', R: 'abc', pins: { 1: 'in', 2: 'outt' } },
    { type: 'capacitator', name: 'C1', pins: { 1: 'out', 2: 'GND' } },
    { type: 'led', name: 'D1', colour: 'red', color: 'pink', pins: { anode: 'out', K: 'GND', x: 'GND' } },
    { type: 'resistor', name: 'R1', R: 1e15, pins: { 1: 'in', 2: 'GND' } },
    { type: 'dand', name: 'G1', pins: { in1: 'in', out: 'out' } },
    { type: 'depv', name: 'E1', ctrl: 'vx', pins: { '+': 'in', '-': 'GND' } },
    { type: 'clamp', name: 'K1', pins: { I: 'in' } }]));
  const c = codes(r);
  for (const code of ['badval', 'notype', 'badprop', 'badopt', 'badpin', 'dupname', 'range', 'sheet', 'noctrl', 'alone']) ok('found: ' + code, c.split(',').includes(code), c);
  // a clamp sits on a wire: it cannot be written by nodes, and that is said
  const pw = R.read({ app: 'circuit-simulator', version: 1, kind: 'power', parts: [{ type: 'acv', name: 'V1', pins: { '+': 'L', '-': 'N' } }, { type: 'plate1', name: 'Z1', pins: { 1: 'L', 2: 'N' } }, { type: 'analyzer', name: 'W1', pins: { L1: 'L', N: 'N', I1: 'k' } }, { type: 'clamp', name: 'K1', pins: { I: 'k' } }] });
  ok('found: clamp', codes(pw).split(',').includes('clamp') && !pw.circuit.comps.some(q => q.type === 'clamp') && pw.circuit.comps.some(q => q.type === 'analyzer'), pw.finds);
  for (const f of pw.finds) r.finds.push(f);
  ok('a terminal alone on its node is said with the name of the node', r.finds.some(f => f.code === 'alone' && /R1\.2 \(outt\)/.test(f.pins) && /D1\.A \(out\)/.test(f.pins)), r.finds);
  const lo = R.read(ckt([{ type: 'vsource', name: 'V1', pins: { '+': 'a', '-': 'GND' } }, { type: 'resistor', name: 'R1', pins: { 1: 'a', 2: 'GND' } }, { type: 'resistor', name: 'R2', pins: { 1: 'a' } }]));
  ok('a terminal that names no node', codes(lo) === 'loose' && lo.finds[0].pins === 'R2.2', lo.finds);
  for (const f of lo.finds) r.finds.push(f);
  ok('what could be read is kept', r.ok && r.circuit.comps.some(q => q.name === 'D1') && !r.circuit.comps.some(q => q.type === 'clamp' || q.type === 'dand'));
  for (const lang of ['en', 'fr', 'es']) for (const f of r.finds) { const s = R.text(f, lang); ok('in words (' + lang + '): ' + f.code, typeof s === 'string' && s.length > 10 && !/\{[a-z]+\}|undefined|rd_/.test(s), s); }
  const g = R.read(ckt([{ type: 'vsource', name: 'V1', pins: { '+': 'a', '-': 'b' } }, { type: 'diode', name: 'D1', pins: { A: 'a', K: 'b' } }]));
  ok('no ground', codes(g) === 'noground', g.finds);
  ok('nothing in it', codes(R.read(ckt([]))) === 'empty' && codes(R.read(ckt([{ type: 'nothing', name: 'X' }]))).includes('empty'));
  const k = check('```json\n' + JSON.stringify(ckt([{ type: 'vsource', name: 'V1', pins: { '+': 'a', '-': 'GND' } }, { type: 'vsource', name: 'V2', V: 3, pins: { '+': 'a', '-': 'GND' } }])) + '\n```');
  ok('check: what the solver says is a problem too', k.found && !k.ok && k.problems.length > 0, k);
  ok('check: no circuit', !check('nothing here').found && !check(R.HEAD + '\n').found);
  // every find of the reader has its words, and every word its find
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'reader.js'), 'utf8');
  const used = new Set(Array.from(src.matchAll(/code: '([a-z_]+)'/g), m => m[1]).concat(['d_open', 'd_width', 'd_multi', 'd_range', 'd_osc']));
  for (const code of used) for (const lang of ['en', 'fr', 'es']) ok('words for « ' + code + ' » (' + lang + ')', typeof I.T[lang]['rd_' + code] === 'string', code);
  for (const key of Object.keys(I.T.en)) if (/^rd_(?!title|note|copy|ok|kind)/.test(key)) ok('« ' + key + ' » is a find of the reader', used.has(key.slice(3)) || key === 'rd_app', key);
  for (const key of Object.keys(I.T.en)) if (/^(ai_|rd_|tab_ai)/.test(key)) for (const lang of ['fr', 'es']) {
    const s = I.T[lang][key], vars = (x) => (String(x).match(/\{[a-z]+\}/g) || []).sort().join();
    ok('« ' + key + ' » in ' + lang, typeof s === 'string' && s.length > 0 && vars(s) === vars(I.T.en[key]), s);
  }
}

/* ---------- the places: given, partly given, none ---------- */
{
  const parts = [
    { type: 'vsource', name: 'V1', V: 12, pins: { '+': 'in', '-': 'GND' }, at: [0, 4], rot: 1 },
    { type: 'resistor', name: 'R1', pins: { 1: 'in', 2: 'out' }, at: [6, 0] },
    { type: 'resistor', name: 'R2', pins: { 1: 'out', 2: 'GND' }, at: [12, 4], rot: 1 }];
  const r = R.read(ckt(parts));
  ok('places given: kept', !r.finds.length && by(r.circuit, 'R1').x === 6 && by(r.circuit, 'R1').y === 0 && by(r.circuit, 'R2').rot === 1 && by(r.circuit, 'V1').x === 0, r.circuit.comps);
  const more = R.read(ckt(parts.concat([{ type: 'capacitor', name: 'C1', pins: { 1: 'out', 2: 'GND' } }])));
  ok('a part added without a place: the others stay', !more.finds.length && by(more.circuit, 'R1').x === 6 && by(more.circuit, 'R2').x === 12 && !sound(more.circuit), [more.finds, sound(more.circuit)]);
  ok('…and it is wired in', groups(more.circuit) === 'C1.0 R1.1 R2.0 | C1.1 R2.1 V1.1 | R1.0 V1.0', groups(more.circuit));
  const over = R.read(ckt(parts.map(p => Object.assign({}, p, { at: [0, 0] }))));
  ok('places one over another: said, and the app places', codes(over) === 'overlap' && !sound(over.circuit) && groups(over.circuit) === groups(r.circuit), [codes(over), sound(over.circuit)]);
}

/* ---------- the examples of the app: read as files, written by nodes and read again ---------- */
{
  let lossy = 0;
  for (const key of DCS.examples.keys) {
    const c = DCS.examples.get(key);
    const file = R.read(JSON.parse(JSON.stringify({ app: 'circuit-simulator', version: 1, circuit: c })));
    ok(key + ': the file of the app, read without a word', file.ok && file.form === 'native' && !file.finds.length && file.circuit.comps.length === c.comps.length && file.circuit.wires.length === c.wires.length, file.finds);
    const s = R.simple(c, key, 'en');
    if (s.lossy) { lossy++; ok(key + ': only a clamp cannot be written by nodes', c.comps.some(q => q.type === 'clamp')); continue; }
    ok(key + ': no clamp', !c.comps.some(q => q.type === 'clamp'));
    const back = R.read(JSON.parse(JSON.stringify(s.object)));
    ok(key + ': by nodes with its places, read again without a word', back.ok && back.form === 'simple' && !back.finds.length, back.finds);
    ok(key + ': the same parts at the same places', c.comps.filter(q => q.type !== 'ground').every(q => { const b = by(back.circuit, q.name); return b && b.type === q.type && b.x === q.x && b.y === q.y && (b.rot || 0) === (q.rot || 0) && !!b.flip === !!q.flip; }));
    ok(key + ': the same nodes', groups(back.circuit) === groups(c), [groups(c), groups(back.circuit)]);
    // …and as an assistant would give it back after a deep change: no place at all
    const o = JSON.parse(JSON.stringify(s.object));
    for (const p of o.parts) { delete p.at; delete p.rot; delete p.flip; delete p.diag; }
    const fresh = R.read(o);
    ok(key + ': drawn afresh without a word', fresh.ok && !fresh.finds.length, fresh.finds);
    ok(key + ': drawn afresh, the same nodes', groups(fresh.circuit) === groups(c), [groups(c), groups(fresh.circuit)]);
    ok(key + ': drawn afresh, a sound drawing', !sound(fresh.circuit), sound(fresh.circuit));
    if ((c.kind || 'analog') === 'analog') {
      // the same circuit: the same operating point
      const a = solve(c).res, b = solve(fresh.circuit).res;
      ok(key + ': drawn afresh, the same solution', a.ok === b.ok && (!a.ok || c.comps.filter(q => q.type !== 'ground' && C.terminals(q).length === 2).every(q => { const x = a.el[q.id], y = b.el[by(fresh.circuit, q.name).id]; return !x || !isFinite(x.v) || (y && near(x.v, y.v, 1e-4) && near(x.i, y.i, 1e-4)); })), key);
    }
  }
  ok('the examples with a clamp are few', lossy <= 2, lossy);
}
console.log(`${count - fails}/${count} checks passed`);
if (fails) process.exit(1);
