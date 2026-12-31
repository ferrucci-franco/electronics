// Subsystems (js/sub.js): a diagram in boxes gives the curves of the same diagram without them; links between
// boxes, values, libraries, updates and the way back, the file and the short form of a link.
// Run: node tests/sub.test.js
'use strict';
globalThis.TextNote = require('../js/textnote.js');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'examples', 'reader', 'dims']) require('../js/' + f + '.js');
require('../library/ds46.js');
const BQ = globalThis.BQ, X = BQ.sub, LIB = require('../tools/lib.js'), { check } = require('../tools/check.js');
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const near = (a, b, r) => Math.abs(a - b) <= (r || 1e-9) * Math.max(1e-12, Math.abs(a), Math.abs(b));
const clone = (o) => JSON.parse(JSON.stringify(o));
const wire = (id, a, i, b, j) => ({ id, from: [a, i], to: [b, j] });

/** A diagram simulated as the app does (js/app.js, recompute): { F, c, res, end(name): the last value of a signal } */
function run(m, sweep) {
  const pm = BQ.params.build(m.params || ''), F = X.flat(m, pm.vals, pm.defs, sweep), u = BQ.dims.infer(F, pm), tEnd = +(m.sim || {}).tEnd || 10;
  const c = BQ.engine.compile(F, { pm, tEnd, units: u }), errs = X.errors(F, c.errors), res = c.sys && !errs.length ? BQ.engine.simulate(c.sys, { method: 'auto', tEnd, h: 0.01 }) : null;
  const of = (name) => { const s = res && c.sys.signals.find((q) => !q.hidden && X.full(F, q.block, q.name) === name); return s && res.Y[s.idx]; };
  return { F, c, u, errs, res, of, end: (name) => { const Y = of(name); return Y ? Y[Y.length - 1] : NaN; } };
}
/** An empty diagram with a source and boxes taken in the course library */
function diagram(o) { return BQ.reader.read(Object.assign({ app: 'bloquitos', v: 1, name: 'x', nid: 100, params: '', blocks: [], wires: [], notes: [], plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '3600', method: 'auto', h: '0.01', Ts: '0.1' }, ui: { si: true, style: 'temporel' }, defs: {} }, o)).model; }
const box = (m, lib, id, p, name, def) => { const b = { id, type: 'sub', def: def || X.take(m, lib, null), x: 200, y: 80, p: p || {}, name: name || id, unit: '' }; m.blocks.push(b); return b; };
const src = (m, id, v, unit) => m.blocks.push({ id, type: 'src', x: 0, y: 80, name: id, unit: unit || '', p: { kind: 'constante', [Object.keys(BQ.blocks.SRC_DEF.constante)[0]]: v } });

// --- the same tank, loose and in a box
const loose = BQ.examples.list().find((e) => e.id === 'reservoir').build(), L0 = run(loose);
{
  const m = diagram({ params: loose.params });
  m.blocks.push(clone(loose.blocks.find((b) => b.type === 'src')));
  const s = m.blocks[0].id;
  box(m, 'ds46/tank', 'b2', { S: 'S', a: 'a', h0: 'h0', g: 'g' }, 'Tank 1'); m.wires.push(wire('w1', s, 0, 'b2', 0));
  m.sim.tEnd = loose.sim.tEnd;
  const R = run(m), h0 = L0.of('h'), h1 = R.of('Tank 1 · h');
  ok('a box is simulated', R.errs.length === 0 && !!R.res, R.errs);
  ok('the level at the end', near(R.end('Tank 1 · h'), L0.end('h')) && near(L0.end('h'), 0.458697067, 1e-8), [R.end('Tank 1 · h'), L0.end('h')]);
  ok('every point of the curve is the same, in a box or not', h0 && h1 && h0.length === h1.length && h0.every((v, i) => v === h1[i]));
  ok('its outflow too', near(R.end('Tank 1 · qs'), L0.end('qs')));
  ok('a value of the box that is a number is in the unit of its line', (() => { const q = clone(m); q.blocks[1].p.a = '10'; const z = clone(m); z.params = z.params.replace(/a  = 5/, 'a  = 10'); return near(run(q).end('Tank 1 · h'), run(z).end('Tank 1 · h')) && !near(run(q).end('Tank 1 · h'), R.end('Tank 1 · h'), 1e-3); })());
  ok('a value may be an expression of the parameters outside', (() => { const q = clone(m); q.blocks[1].p.a = '2*a'; const z = clone(m); z.blocks[1].p.a = '10'; return near(run(q).end('Tank 1 · h'), run(z).end('Tank 1 · h')); })());
  ok('left out, it is the number written inside', (() => { const q = clone(m); q.blocks[1].p = {}; return near(run(q).end('Tank 1 · h'), R.end('Tank 1 · h')); })());
  ok('a sweep of a value of the box', (() => { const q = clone(m); q.blocks[1].p.a = '10'; return near(run(m, { box: 'b2', name: 'a', v: 10 }).end('Tank 1 · h'), run(q).end('Tank 1 · h')); })());
  ok('an error in a value is on the box', run((() => { const q = clone(m); q.blocks[1].p.a = 'zz'; return q; })()).errs.some((e) => e.block === 'b2'));
  ok('an input left alone is said once, on the box', (() => { const q = clone(m); q.wires = []; const e = run(q).errs; return e.length === 1 && e[0].code === 'unconnected' && e[0].block === 'b2'; })(), run((() => { const q = clone(m); q.wires = []; return q; })()).errs);
  // a box in a box: the same curve again
  const n = clone(m), inner = n.blocks.pop();
  n.defs.dd = { name: 'Basin', params: 'S = 1 [m²]\na = 1 [cm²]\nh0 = 0 [m]\ng = 9.81 [m/s²]', nid: 20, notes: [], blocks: [{ id: 'i1', type: 'inp', x: 0, y: 0, name: 'q', p: {}, unit: '' }, Object.assign(inner, { id: 'i2' }), { id: 'i3', type: 'outp', x: 400, y: 0, name: 'h', p: {}, unit: '' }], wires: [wire('w1', 'i1', 0, 'i2', 0), wire('w2', 'i2', 0, 'i3', 0)] };
  n.blocks.push({ id: 'b9', type: 'sub', def: 'dd', x: 200, y: 80, p: { S: 'S', a: 'a', h0: 'h0', g: 'g' }, name: 'Basin 1', unit: '' }); n.wires = [wire('w1', s, 0, 'b9', 0)];
  const N = run(n);
  ok('a box in a box', N.errs.length === 0 && near(N.end('Basin 1 · Tank 1 · h'), L0.end('h')), [N.errs, N.c.sys && N.c.sys.signals.map((q) => X.full(N.F, q.block, q.name))]);
  ok('what comes out of it is the signal inside', JSON.stringify(N.F.alias.get('b9:0')) === JSON.stringify(['b9/i2/' + X.item('ds46/tank').blocks.find((b) => b.type === 'integ').id, 0]), N.F.alias.get('b9:0'));
}

// --- the blocks of the course library, against a calculation by hand
{
  const one = (lib, ins, tEnd) => { const m = diagram({}); m.sim.tEnd = String(tEnd); box(m, lib, 'b', {}, 'B'); ins.forEach(([v, u], i) => { src(m, 'u' + i, String(v), u); m.wires.push(wire('w' + i, 'u' + i, 0, 'b', i)); }); return run(m); };
  // 1 L/s in a pipe of 25 mm, 20 m long: v = 2.037 m/s, Re = 50 828, Swamee and Jain
  const v = 0.001 / (Math.PI * 0.025 ** 2 / 4), Re = 998 * v * 0.025 / 0.001, f = 0.25 / Math.log10(0.05 / (3.7 * 25) + 5.74 / Re ** 0.9) ** 2, dp = f * 20 / 0.025 * 998 * v * v / 2;
  const H = one('ds46/headloss', [[0.001, 'm³/s']], 1);
  ok('head loss: 1 L/s in a pipe of 25 mm', near(H.end('B · Δp'), dp, 1e-6), [H.errs, H.end('B · Δp'), dp]);
  // 0.01 L/s: laminar, Δp = 128 μ L q / (π D⁴)
  ok('head loss: laminar (Poiseuille)', near(one('ds46/headloss', [[1e-5, 'm³/s']], 1).end('B · Δp'), 128 * 0.001 * 20 * 1e-5 / (Math.PI * 0.025 ** 4), 1e-6));
  ok('heated room: P·R above the outside at the end', near(one('ds46/room', [[1000, 'W'], [280, 'K']], 1e6).end('B · T'), 290, 1e-4), one('ds46/room', [[1000, 'W'], [280, 'K']], 1e6).end('B · T'));
  ok('mass and spring: F/k at the end', near(one('ds46/mass', [[10, 'N']], 60).end('B · x'), 0.25, 1e-5));
  ok('RC circuit: the voltage of the source at the end', near(one('ds46/rc', [[10, 'V']], 5).end('B · Vc'), 10, 1e-6));
  for (const k of Object.keys(BQ.library.ds46.blocks)) { const w = one('ds46/' + k, X.item('ds46/' + k).blocks.filter((b) => b.type === 'inp').map((_, i) => [[{ tank: [0.001, 'm³/s'], headloss: [0.001, 'm³/s'], room: [[1000, 'W'], [280, 'K']][i], mass: [1, 'N'], rc: [1, 'V'] }][0][k]][0]), 1).u.warns; ok(`${k}: its units agree`, w.length === 0, w); }
  LIB.load(); for (const k of Object.keys(BQ.library.ds46.blocks)) { const bad = LIB.check('ds46', k); ok(`tools/lib.js finds nothing wrong in ${k}`, !bad.length, bad); }
}

// --- links: the same interior, their own values; what a library changes, and the way back
{
  const m = diagram({}); src(m, 'q', '0.001', 'm³/s');
  const a = box(m, 'ds46/headloss', 'a', {}, 'A'), b = box(m, 'ds46/headloss', 'b', { D: '50' }, 'B');
  m.wires.push(wire('w1', 'q', 0, 'a', 0), wire('w2', 'q', 0, 'b', 0));
  ok('two blocks of the library are linked', a.def === b.def && X.within(m, () => X.linked(a)) && X.users(a.def, m).length === 2);
  const A0 = run(m);
  ok('… each with its values', A0.end('A · Δp') > 20 * A0.end('B · Δp'));
  const alone = X.newDef(m, clone(m.defs[a.def])); b.def = alone;
  ok('the link broken: the inside of one no longer changes the other', (() => { const k = m.defs[a.def].blocks.find((q) => q.name === 'Δp' && q.type === 'fn'), f0 = k.p.f; k.p.f = '2*' + f0; const R = run(m); k.p.f = f0; return near(R.end('A · Δp'), 2 * A0.end('A · Δp')) && near(R.end('B · Δp'), A0.end('B · Δp')); })());
  b.def = a.def; X.tidy(m);
  ok('an original that no box uses any more goes away', Object.keys(m.defs).length === 1);
  ok('just taken: up to date, not touched', X.current(m, a.def) && !X.touched(m, a.def) && !X.news(m, a.def));
  // a later version in the library: a new input, first in the list
  const old = BQ.library.ds46.blocks.headloss, nw = clone(old);
  nw.v = String(+old.v + 1); nw.blocks.unshift({ id: 'n1', type: 'inp', x: 20, y: 300, flip: false, name: 'T', unit: '', p: {} });
  BQ.library.ds46.blocks.headloss = nw;
  ok('the library has something new, and says what', X.news(m, a.def) && JSON.stringify(X.portDiff(m.defs[a.def], X.unpack(clone(m), nw, 'ds46/headloss') && nw)) === JSON.stringify([{ add: true, io: 'inp', name: 'T' }]), X.portDiff(m.defs[a.def], nw));
  ok('nothing changes until it is asked for', near(run(m).end('A · Δp'), A0.end('A · Δp')));
  const before = clone(m); X.update(m, a.def, true);
  ok('updated: the wires follow the inputs by their name', m.wires.every((w) => w.to[1] === 1) && run(m).errs.filter((e) => e.code === 'unconnected').length === 2, [m.wires, run(m).errs]);
  ok('… the values stay', m.blocks.find((q) => q.id === 'b').p.D === '50');
  m.name = 'changed since'; let k = 0;
  X.revert(m, a.def, () => 'r' + k++);
  ok('back to the version before: the curves come back, what was done since stays', near(run(m).end('A · Δp'), A0.end('A · Δp')) && m.wires.every((w) => w.to[1] === 0) && m.name === 'changed since' && run(m).errs.length === 0, run(m).errs);
  ok('… and the interior is the one before', JSON.stringify(m.defs[a.def].blocks) === JSON.stringify(before.defs[a.def].blocks));
  BQ.library.ds46.blocks.headloss = old;
}

// --- ports: moved, removed; a value renamed inside
{
  const m = diagram({}); src(m, 'u', '1'); box(m, 'ds46/room', 'r', { R: '0.02' }, 'R'); const d = m.blocks[1].def;
  m.wires.push(wire('w1', 'u', 0, 'r', 1));
  X.movePort(m, d, X.within(m, () => m.defs[d].blocks.filter((b) => b.type === 'inp')[1].id), -1);
  ok('an input moved up: its wire goes with it', X.portNames(m.defs[d], 'inp').join() === 'Text,P' && m.wires[0].to[1] === 0, [X.portNames(m.defs[d], 'inp'), m.wires]);
  X.renameValue(m, d, 'R', 'Rth'); ok('a value renamed inside is renamed on its boxes', m.blocks[1].p.Rth === '0.02' && !('R' in m.blocks[1].p));
  const id = m.defs[d].blocks.find((b) => b.type === 'inp').id; X.dropPorts(m, d, new Set([id]));
  ok('an input removed: its wire goes away', m.wires.length === 0, m.wires);
}

// --- blocks that are switched off: not computed, their signal read as zero; a half-done part does not stop the rest
{
  const flat0 = (off) => { const m = diagram({}); src(m, 'u', '3', 'm'); m.blocks.push(X.mk('gain', 'g', 100, 0, { k: '2' }, { name: 'y' }), X.mk('integ', 'i', 200, 0, { x0: '1' }, { name: 'x', unit: 'm' }), X.mk('gain', 'z', 300, 0, { k: 'nope' }, { name: 'z' }), X.mk('sum', 's', 300, 90, { signs: '++' }, { name: 'e' })); m.wires.push(wire('w1', 'u', 0, 'g', 0), wire('w2', 'g', 0, 'i', 0), wire('w3', 'i', 0, 's', 0)); for (const b of m.blocks) if (off.includes(b.id)) b.off = true; m.sim.tEnd = '2'; return m; };
  ok('half done: it does not run', run(flat0([])).errs.length > 1);
  const a = run(flat0(['z', 's'])); ok('the half-done part switched off: the rest runs', !a.errs.length && near(a.end('x'), 13), [a.errs]);
  const b = run(flat0(['z', 's', 'g'])); ok('what reads a block that is off reads zero', !b.errs.length && near(b.end('x'), 1), [b.errs]);
  const all = run(flat0(['u', 'g', 'i', 'z', 's'])); ok('everything off: said', all.errs.length === 1 && all.errs[0].code === 'alloff', all.errs);
  const r = BQ.reader.read(clone(flat0(['z']))).model; ok('off is kept by the file', r.blocks.find((q) => q.id === 'z').off === true && !('off' in r.blocks[0]));
  // a box that is off, with an error inside it and an input left alone
  const m = diagram({}); src(m, 'q', '0.001', 'm³/s'); box(m, 'ds46/headloss', 'a', { D: '30' }, 'A'); box(m, 'ds46/headloss', 'c', { D: 'nope' }, 'C'); m.wires.push(wire('w1', 'q', 0, 'a', 0)); m.sim.tEnd = '1';
  const one = clone(m); one.blocks.pop(); const dp = run(one).end('A · Δp');
  const e0 = run(m); m.blocks[2].off = true; const e1 = run(m); ok('a box switched off: none of its errors, the other box as before', e0.errs.length > 1 && !e1.errs.length && dp > 0 && e1.end('A · Δp') === dp, [e0.errs, e1.errs, e1.end('A · Δp'), e1.res && e1.res.error, e1.c.sys && e1.c.sys.signals.map((q) => X.full(e1.F, q.block, q.name))]);
  delete m.blocks[2].off; m.blocks[2].p.D = '30'; m.blocks[1].off = true; m.blocks.push(X.mk('gain', 'g', 500, 0, { k: '2' }, { name: 'y' })); m.wires.push(wire('w2', 'a', 0, 'g', 0), wire('w3', 'q', 0, 'c', 0));
  const e2 = run(m); ok('its output is read as zero', !e2.errs.length && e2.end('y') === 0 && e2.end('C · Δp') === dp, [e2.errs, e2.end('y')]);
}

// --- a name on several lines
ok('the lines of a name', X.lines({ name: 'Tank' }).join('|') === 'Tank' && X.lines({ name: 'Water tank', nl: 'Water\ntank' }).join('|') === 'Water|tank' && X.lines({ name: 'Water tank 2', nl: 'Water\ntank' }).join('|') === 'Water|tank 2' && X.lines({ name: 'Water tank 3', nl: 'Water\ntank 2' }).join('|') === 'Water|tank 3' && X.lines({ name: 'Other', nl: 'Water\ntank' }).join('|') === 'Other');

// --- files: the reader keeps the boxes, a packed block comes out as it went in, a loop is refused
{
  const m = diagram({}); src(m, 'q', '0.001', 'm³/s'); box(m, 'ds46/headloss', 'a', { D: '30' }, 'A'); m.wires.push(wire('w1', 'q', 0, 'a', 0)); m.sim.tEnd = '1';
  const r = BQ.reader.read(clone(m)); ok('the reader has nothing to say of a diagram with boxes', r.finds.length === 0 && near(run(r.model).end('A · Δp'), run(m).end('A · Δp')), r.finds);
  const C = check(BQ, JSON.stringify(m)); ok('tools/check.js opens the boxes', C.ok && C.signals.some((s) => s.name === 'A · Δp') && !C.warnings.length, [C.errors, C.warnings, (C.signals || []).map((s) => s.name)]);
  const p = X.pack(m, m.blocks[1].def), t = diagram({}), k = X.unpack(t, clone(p), 'my/abc');
  ok('a block packed alone and opened elsewhere', JSON.stringify(t.defs[k].blocks) === JSON.stringify(m.defs[m.blocks[1].def].blocks) && t.defs[k].params === m.defs[m.blocks[1].def].params);
  ok('a parcel is known as one', X.isParcel(X.parcel({ abc: p })) && !X.isParcel(m) && !X.isParcel({ share: 'x' }));
  const w = clone(m); w.defs[m.blocks[1].def].blocks.push({ id: 'zz', type: 'sub', def: m.blocks[1].def, x: 0, y: 0, p: {}, name: 'me' });
  ok('a box that holds itself is refused, and simulating it ends', BQ.reader.read(clone(w)).finds.some((f) => f.code === 'rd_loop') && run(w).errs.length > 0);
  ok('names of the file cannot reach the prototype', X.item('ds46/constructor') == null && X.item('__proto__/x') == null);
}
ok('every text exists', !BQ.missing.size, [...BQ.missing]);
console.log(fails ? `${fails} FAILED of ${count}` : `subsystems: ${count} checks passed`);
process.exit(fails ? 1 : 0);
