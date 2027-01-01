// A diagram that was not written by the app (js/reader.js): what is completed, what is left out and said, the
// diagram found in a message — and tools/check.js, which says the same to whoever writes one.
// Run: node tests/reader.test.js
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
globalThis.katex = require('../js/vendor/katex/katex.min.js');
globalThis.TextNote = require('../js/textnote.js');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'examples', 'reader', 'dims']) require('../js/' + f + '.js');
require('../library/std.js');
const BQ = globalThis.BQ, RD = BQ.reader, { check } = require('../tools/check.js');
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const clone = (x) => JSON.parse(JSON.stringify(x));
const base = (blocks, wires, more) => Object.assign({ app: 'bloquitos', v: 1, name: 't', nid: 1, params: '', blocks, wires: wires || [], notes: [], plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '5', method: 'auto', h: '0.01', Ts: '0.1' } }, more || {});
const codes = (m) => RD.read(clone(m)).finds.map((f) => f.code);

// --- what the app writes is read without a word, and left as it is
for (const ex of BQ.examples.list()) {
  const m = ex.build(), before = JSON.stringify(m.blocks.map((b) => [b.id, b.type, b.p, b.x, b.y])) + JSON.stringify(m.wires.map((w) => [w.from, w.to])), r = RD.read(clone(m));
  ok(`example ${ex.id}: nothing to say`, r.finds.length === 0, r.finds);
  ok(`example ${ex.id}: its blocks and wires are left as they are`, JSON.stringify(r.model.blocks.map((b) => [b.id, b.type, b.p, b.x, b.y])) + JSON.stringify(r.model.wires.map((w) => [w.from, w.to])) === before);
  ok(`example ${ex.id}: the next id is not one of its ids`, !r.model.blocks.concat(r.model.wires).some((x) => x.id === 'b' + r.model.nid || x.id === 'w' + r.model.nid));
}
{ const all = []; let k = 0;
  for (const fam of BQ.blocks.FAMILIES) for (const [type, preset] of BQ.blocks.PALETTE[fam]) all.push(Object.assign(BQ.blocks.create(type, preset), { id: 'b' + (++k), x: 10 * k, y: 0, name: '', unit: '', flip: false }, type === 'sub' ? { lib: preset.lib, p: {} } : {}));
  const r = RD.read(base(clone(all)));
  ok('every block of the palette, as the app makes it: nothing to say', r.finds.length === 0 && r.model.blocks.length === all.length, r.finds);
  for (const kind of BQ.blocks.SRC_KINDS) { const b = Object.assign(BQ.blocks.create('src', { kind: 'echelon' }), { id: 's' }); for (const k2 of BQ.blocks.SRC_KINDS) BQ.blocks.setSrcKind(b, k2); BQ.blocks.setSrcKind(b, kind); ok(`a source turned into every kind, then ${kind}: nothing to say`, codes(base([Object.assign({ x: 0, y: 0 }, clone(b))])).length === 0, codes(base([Object.assign({ x: 0, y: 0 }, clone(b))]))); }
}

// --- what may be left out is completed
{ const b = { id: 'u', type: 'src', x: 0, y: 0, p: { kind: 'sinus', A: 2 } }; RD.fix(b);
  ok('a source: the fields left out take their defaults, a number becomes a text', b.p.A === '2' && b.p.f === '1' && b.p.phi === '0' && b.p.one === false && b.name === '' && b.unit === '' && b.flip === false, b);
  const c = { id: 'i', type: 'integ', x: 0, y: 0 }; RD.fix(c); ok('a block without « p »', JSON.stringify(c.p) === '{}');
  const s1 = { id: 's', type: 'sat', p: { hi: '5', lo: '0' } }, s2 = { id: 's', type: 'sat', p: { hi: '5' } }, s3 = { id: 's', type: 'dz', p: { hi: '5', lo: '0', sym: true } }, s4 = { id: 's', type: 'dz', p: { lo: '-2', hi: '1' } };
  for (const s of [s1, s2, s3, s4]) RD.fix(s);
  ok('a saturation given its lower limit and not told « sym » is not symmetric; told, or given no lower limit, it is left alone', s1.p.sym === false && !('sym' in s2.p) && s3.p.sym === true && s4.p.sym === false, [s1, s2, s3, s4]);
  ok('a true/false option is not turned into a text', (() => { const x = { id: 'i', type: 'integ', p: { lim: true, lo: 0, hi: 2 } }; RD.fix(x); return x.p.lim === true && x.p.lo === '0' && x.p.hi === '2'; })());
  const m = base([{ id: 'u', type: 'src', x: 40, y: 80, p: { kind: 'sinus', A: 2 } }, { id: 'sa', type: 'sat', x: 160, y: 80, p: { hi: 1.5, lo: 0 } }, { id: 'i', type: 'integ', x: 280, y: 80 }], [{ from: ['u', 0], to: ['sa', 0] }, { id: 'w', from: ['sa', 0], to: ['i', 0] }]);
  const R = check(BQ, JSON.stringify(m));
  ok('a diagram with much left out is complete once read: it simulates', R.ok && R.errors.length === 0 && R.signals.length === 3, R.errors);
  const sa = R.signals.find((s) => s.key === 'sa:0');
  ok('… and its saturation keeps the two limits it was given (0 and 1.5, not ±1.5)', Math.abs(sa.min) < 1e-9 && Math.abs(sa.max - 1.5) < 1e-9, sa);
  ok('a wire without id gets one; two wires of the same id are told apart', (() => { const r = RD.read(base([{ id: 'a', type: 'gain', x: 0, y: 0 }, { id: 'b', type: 'gain', x: 0, y: 0 }, { id: 'c', type: 'gain', x: 0, y: 0 }], [{ from: ['a', 0], to: ['b', 0] }, { id: 'k', from: ['b', 0], to: ['c', 0] }, { id: 'k', from: ['c', 0], to: ['a', 0] }])); return r.finds.length === 0 && new Set(r.model.wires.map((w) => w.id)).size === 3 && r.model.wires.every((w) => w.id); })());
}

// --- what is wrong is left out, and said
const CASES = [
  ['rd_block', base([null, { id: 'g', type: 'gain', x: 0, y: 0 }]), (r) => r.model.blocks.length === 1],
  ['rd_noid', base([{ type: 'gain', x: 0, y: 0 }]), (r) => r.model.blocks.length === 0],
  ['rd_type', base([{ id: 'u', type: 'step', x: 0, y: 0 }]), (r) => r.model.blocks.length === 0],
  ['rd_dup', base([{ id: 'g', type: 'gain', x: 0, y: 0 }, { id: 'g', type: 'integ', x: 0, y: 0 }]), (r) => r.model.blocks.length === 1 && r.model.blocks[0].type === 'gain'],
  ['rd_kind', base([{ id: 'u', type: 'src', x: 0, y: 0, p: { kind: 'sine', A: '2' } }]), (r) => r.model.blocks[0].p.kind === 'echelon' && r.model.blocks[0].p.after === '1' && r.finds.length === 1],
  ['rd_envq', base([{ id: 'u', type: 'env', x: 0, y: 0, p: { q: 'rain', lat: '12' } }]), (r) => r.model.blocks[0].p.q === 'temp' && r.model.blocks[0].p.lat === '12' && r.model.blocks[0].unit === '°C' && r.finds.length === 1],
  ['rd_param', base([{ id: 'g', type: 'gain', x: 0, y: 0, p: { k: '2', gain: '3' } }]), (r) => r.model.blocks.length === 1 && r.finds[0].args[2] === 'gain'],
  ['rd_param', base([{ id: 'u', type: 'src', x: 0, y: 0, p: { kind: 'echelon', amplitude: '3' } }]), (r) => /t0, before, after/.test(r.finds[0].args[3])],
  ['rd_xy', base([{ id: 'g', type: 'gain' }, { id: 'h', type: 'gain', x: 'a', y: 3 }]), (r) => r.model.blocks.every((b) => isFinite(b.x) && isFinite(b.y)) && r.model.blocks[0].x !== r.model.blocks[1].x && r.finds.length === 2],
  ['rd_wire', base([{ id: 'g', type: 'gain', x: 0, y: 0 }], [{ id: 'w', from: 'g', to: 'g' }]), (r) => r.model.wires.length === 0],
  ['rd_wblock', base([{ id: 'g', type: 'gain', x: 0, y: 0 }], [{ id: 'w', from: ['zz', 0], to: ['g', 0] }]), (r) => r.model.wires.length === 0 && r.finds[0].args[1] === 'zz'],
  ['rd_wblock', base([{ id: 'g', type: 'gain', x: 0, y: 0 }], [{ id: 'w', from: ['g', 0], to: ['yy', 0] }]), (r) => r.model.wires.length === 0 && r.finds[0].args[1] === 'yy'],
  ['rd_wout', base([{ id: 'g', type: 'gain', x: 0, y: 0 }, { id: 'h', type: 'gain', x: 0, y: 0 }], [{ id: 'w', from: ['g', 1], to: ['h', 0] }]), (r) => r.model.wires.length === 0],
  ['rd_win', base([{ id: 'g', type: 'gain', x: 0, y: 0 }, { id: 'h', type: 'integ', x: 0, y: 0 }], [{ id: 'w', from: ['g', 0], to: ['h', 1] }]), (r) => r.model.wires.length === 0 && r.finds[0].args[3] === '1'],
  ['rd_wtwice', base([{ id: 'g', type: 'gain', x: 0, y: 0 }, { id: 'h', type: 'gain', x: 0, y: 0 }, { id: 'k', type: 'gain', x: 0, y: 0 }], [{ id: 'w', from: ['g', 0], to: ['k', 0] }, { id: 'v', from: ['h', 0], to: ['k', 0] }]), (r) => r.model.wires.length === 1 && r.model.wires[0].id === 'w'],
  ['rd_sig', base([{ id: 'g', type: 'gain', x: 0, y: 0 }], [], { plots: [{ id: 'p1', type: 'time', sigs: ['g:0', 'nope:0'], px: 'zz:0' }] }), (r) => JSON.stringify(r.model.plots[0].sigs) === '["g:0"]' && !('px' in r.model.plots[0]) && r.finds.length === 2],
  ['rd_def', base([{ id: 'g', type: 'gain', x: 0, y: 0 }], [], { defs: { d1: { name: 'Tank' }, d2: 'x' } }), (r) => Object.keys(r.model.defs).length === 0 && r.finds.length === 2],
  ['rd_nodef', base([{ id: 'g', type: 'gain', x: 0, y: 0 }, { id: 'b', type: 'sub', def: 'zz', x: 0, y: 0 }], [], { defs: { d1: { blocks: [] } } }), (r) => r.model.blocks.length === 1 && r.finds[0].args[2] === 'd1'],
  ['rd_port', base([{ id: 'g', type: 'gain', x: 0, y: 0 }, { id: 'p', type: 'inp', x: 0, y: 0 }]), (r) => r.model.blocks.length === 1],
  ['rd_loop', base([{ id: 'b', type: 'sub', def: 'd1', x: 0, y: 0 }], [], { defs: { d1: { blocks: [{ id: 'g', type: 'gain', x: 0, y: 0 }, { id: 'c', type: 'sub', def: 'd2', x: 0, y: 0 }] }, d2: { blocks: [{ id: 'c', type: 'sub', def: 'd1', x: 0, y: 0 }] } } }), (r) => r.model.defs.d1.blocks.length === 1],
  ['rd_params', base([{ id: 'g', type: 'gain', x: 0, y: 0 }], [], { params: { k: 2 } }), (r) => r.model.params === ''],
];
const seen = new Set();
for (const [code, m, test] of CASES) {
  const r = RD.read(clone(m)); seen.add(code);
  ok(`${code}: found`, r.finds.length >= 1 && r.finds.every((f) => f.code === code), r.finds);
  ok(`${code}: what is wrong is left out, the rest stays`, test(r), [r.finds, r.model.blocks, r.model.wires]);
  for (const l of ['fr', 'en', 'es']) { BQ.missing.clear(); const s = RD.text(r.finds[0], l); ok(`${code}: said in ${l}, with its details`, BQ.missing.size === 0 && s.length > 20 && !/\{\d\}/.test(s) && r.finds[0].args.every((a) => a === '' || s.includes(a) || a.length > 60), s); }
}
{ const src = fs.readFileSync(path.join(__dirname, '../js/reader.js'), 'utf8'), all = new Set([...src.matchAll(/add\('(rd_\w+)'/g)].map((m) => m[1]));
  ok('every finding the reader can make is tried here', [...all].every((c) => seen.has(c)) && all.size >= 13, [...all].filter((c) => !seen.has(c))); }
ok('the ports are counted with the parameters of the block: a sum of three, an integrator with a reset, a function of two', codes(base([{ id: 'a', type: 'gain', x: 0, y: 0 }, { id: 's', type: 'sum', x: 0, y: 0, p: { signs: '++-' } }, { id: 'i', type: 'integ', x: 0, y: 0, p: { reset: true } }, { id: 'f', type: 'fn', x: 0, y: 0, p: { f: 'u1*u2', n: 2 } }], [{ from: ['a', 0], to: ['s', 2] }, { from: ['a', 0], to: ['i', 1] }, { from: ['a', 0], to: ['f', 1] }])).length === 0);
ok('state equations: their ports come from their text, their wires are left to the app', codes(base([{ id: 'a', type: 'gain', x: 0, y: 0 }, { id: 'e', type: 'ss', x: 0, y: 0, p: { mode: 'nl', in: 'u, w', out: 'x, v', nl: "x' = v\nv' = u - w\nx(0) = 0\nv(0) = 0" } }], [{ from: ['a', 0], to: ['e', 1] }, { from: ['e', 1], to: ['a', 0] }])).length === 0);
ok('the next id the app gives is beyond those of the file', RD.read(base([{ id: 'b41', type: 'gain', x: 0, y: 0 }], [], { nid: 3 })).model.nid === 42 && RD.read(base([{ id: 'x', type: 'gain', x: 0, y: 0 }], [], { nid: 'a' })).model.nid === 1);

// --- the diagram of a text
const M = base([{ id: 'g', type: 'gain', x: 0, y: 0, p: { k: '2' }, name: 'a } b { "c"' }]), J = JSON.stringify(M);
ok('the JSON alone', RD.parse(J) && RD.parse(J).blocks.length === 1 && RD.parse('\uFEFF  ' + J + '\n').app === 'bloquitos');
ok('the JSON in a message, in a code block, with braces in its texts and others around it', (() => { const m = RD.parse('Here it is {not this}:\n```json\n' + JSON.stringify(M, null, 2) + '\n```\nTell me {if} it works.'); return m && m.blocks[0].name === 'a } b { "c"'; })());
ok('a JSON that is not a diagram, and no JSON at all: nothing', RD.parse('{"a": 1}') === null && RD.parse('hello') === null && RD.parse('') === null && RD.parse(null) === null && RD.parse('{"app":"bloquitos"}') === null);
ok('the code of a link', RD.linkCode('look: https://ferrucci-lab.com/bloquitos/#m=zABC_def-123 !') === 'zABC_def-123' && RD.linkCode('https://x/bloquitos/?lang=es#m=jeyJhcHAi') === 'jeyJhcHAi' && RD.linkCode('no link') === null);

// --- tools/check.js: the same, for whoever writes a diagram
{ const good = BQ.examples.list().find((e) => e.id === 'msd').build(), R = check(BQ, JSON.stringify(good));
  ok('check: an example passes, with the range of every signal and its link', R.ok && R.signals.length >= good.blocks.length && R.signals.every((s) => isFinite(s.min) && isFinite(s.max)) && /^https:\/\/ferrucci-lab\.com\/bloquitos\/#m=z[A-Za-z0-9_-]+$/.test(R.link), R.errors);
  ok('check: its link holds the diagram', (() => { const z = require('zlib'), m = JSON.parse(z.inflateRawSync(Buffer.from(R.link.split('#m=z')[1], 'base64url')).toString()); return m.blocks.length === good.blocks.length && m.wires.length === good.wires.length; })());
  for (const ex of BQ.examples.list()) { const r = check(BQ, JSON.stringify(ex.build())); ok(`check: example ${ex.id} passes`, r.ok, r.errors); }
  const bad = base([{ id: 'u', type: 'step', x: 0, y: 0 }, { id: 'g', type: 'gain', x: 0, y: 0, p: { k: 'q' } }, { id: 'i', type: 'integ', x: 0, y: 0 }], [{ id: 'w', from: ['u', 0], to: ['g', 0] }, { id: 'v', from: ['g', 0], to: ['i', 0] }], { params: 'a = 1 +' });
  const B = check(BQ, 'text around ' + JSON.stringify(bad));
  ok('check: what the app would not read, a bad parameter, a block that cannot be computed — all said, in English', !B.ok && B.errors.some((e) => /type “step” does not exist/.test(e)) && B.errors.some((e) => /parameters, line 1/.test(e)) && B.errors.some((e) => /block "g" \(gain\).*not connected/.test(e)) && B.errors.every((e) => !/err_|rd_/.test(e)), B.errors);
  ok('check: not a diagram', !check(BQ, 'hello').ok && !check(BQ, '{"app":"bloquitos","blocks":[]}').ok);
  ok('check: a time that is not a number', check(BQ, JSON.stringify(Object.assign(clone(good), { sim: { tEnd: 'long' } }))).errors.some((e) => /tEnd/.test(e)));
  // as a command
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bq-check-')), f1 = path.join(d, 'a.json'), f2 = path.join(d, 'b.json');
  fs.writeFileSync(f1, JSON.stringify(good)); fs.writeFileSync(f2, JSON.stringify(bad));
  const run = (f, ...a) => cp.spawnSync(process.execPath, [path.join(__dirname, '../tools/check.js'), f, ...a], { encoding: 'utf8' });
  const r1 = run(f1), r2 = run(f2), r3 = run(f1, '--json');
  ok('check, as a command: OK, the signals and the link, exit code 0', r1.status === 0 && /\nOK\nhttps:\/\/ferrucci-lab\.com\/bloquitos\/#m=z/.test(r1.stdout) && /Signals, in SI/.test(r1.stdout), [r1.status, r1.stdout.slice(0, 300), r1.stderr]);
  ok('check, as a command: the errors, exit code 1', r2.status === 1 && /^ERROR/m.test(r2.stdout) && !/\nOK\n/.test(r2.stdout), [r2.status, r2.stdout.slice(0, 300)]);
  ok('check, as a command: --json', r3.status === 0 && JSON.parse(r3.stdout).ok === true);
  fs.rmSync(d, { recursive: true, force: true });
}

// --- a special source (weather, energy) written by someone else
{
  const rd = (b) => RD.read(clone(base([Object.assign({ id: 'u', x: 0, y: 0 }, b)])));
  const a = rd({ type: 'env', p: { q: 'pv', peak: 3, lat: -17.5 } });
  ok('env: completed with its defaults, numbers made texts, the unit of the quantity written', a.finds.length === 0 && a.model.blocks[0].p.peak === '3' && a.model.blocks[0].p.lat === '-17.5' && a.model.blocks[0].p.cloud === '60' && a.model.blocks[0].p.hol === false && a.model.blocks[0].unit === 'kW', a);
  const b = rd({ type: 'env', unit: 'MW', p: { q: 'pv' } });
  ok('env: a unit of its list written on the block is the unit of its numbers', b.finds.length === 0 && b.model.blocks[0].p.unit === 'MW' && b.model.blocks[0].unit === 'MW');
  const c = rd({ type: 'env', p: { q: 'temp', unit: 'K' } });
  ok('env: « unit » among its parameters is written on the block', c.model.blocks[0].unit === 'K');
  const d = rd({ type: 'env', p: { q: 'wind', speed: '9' } });
  ok('env: a parameter it does not have is said, with those it has', d.finds.length === 1 && d.finds[0].code === 'rd_param' && d.finds[0].args[1] === 'env wind' && /mean/.test(d.finds[0].args[3]), d.finds);
  const e = rd({ type: 'env' });
  ok('env: with nothing, the outdoor temperature in Paris', e.finds.length === 0 && e.model.blocks[0].p.q === 'temp' && e.model.blocks[0].unit === '°C');
  const m = base([{ id: 's', type: 'env', x: 0, y: 0, name: 'P_pv', p: { q: 'pv', peak: '3' } }, { id: 'g', type: 'gain', x: 120, y: 0, p: { k: '1/3600' } }, { id: 'e', type: 'integ', x: 240, y: 0, name: 'E', unit: 'kW·h' }], [{ from: ['s', 0], to: ['g', 0] }, { from: ['g', 0], to: ['e', 0] }]);
  m.sim.tEnd = '86400';
  const k = check(BQ, JSON.stringify(m));
  ok('check: a day of PV production, its energy between 1 and 30 kW·h', k.ok && k.signals.find((s) => s.name === 'E').end > 1 && k.signals.find((s) => s.name === 'E').end < 30 && k.stats.tEnd === 86400, [k.errors, k.warnings, k.signals]);
  m.blocks[0].p.lat = '95';
  const bad = check(BQ, JSON.stringify(m));
  ok('check: a latitude that is not one is an error, in words', !bad.ok && /between -66 and 66/.test(bad.errors.join(' ')), bad.errors);
}

// --- « Si / Sinon » written elsewhere: the number of cases is that of the cases given, the calculations may be a list
{ const r = RD.read(base([{ id: 'i', type: 'ifelse', x: 0, y: 0, p: { pre: ['a = 2*u', 'b = a + 1'], c1: 'u > 2', y1: 'b', c2: 'u > 1', y2: 1, els: 0 } }])), p = r.model.blocks[0].p;
  ok('Si / Sinon: completed without a word', r.finds.length === 0 && p.m === '2' && p.pre === 'a = 2*u\nb = a + 1' && p.y2 === '1' && p.els === '0', [r.finds, p]); }

console.log(fails ? `${fails} FAILED of ${count}` : `reader: ${count} checks passed`);
process.exit(fails ? 1 : 0);
