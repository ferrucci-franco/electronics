// What makes a simulation be run again, or not (js/simrun.js), and how one is given up. Run: node tests/simrun.test.js
'use strict';
for (const f of ['ranges', 'expr', 'units', 'params', 'weather', 'filesrc', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'dims', '../library/ds46', '../library/std', 'reader', 'simrun', 'examples']) require('../js/' + f + '.js');
const BQ = globalThis.BQ, R = BQ.simrun;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const load = (raw) => { const m = BQ.reader.read(raw).model; for (const c of [m, ...Object.values(m.defs || {})]) for (const b of c.blocks) b.p = Object.assign({}, BQ.blocks.DEFS[b.type].p, b.p); m.sweep = m.sweep || { on: false }; m.sim = Object.assign({ tEnd: '10', method: 'auto', h: '0.01', Ts: '0.1' }, m.sim); return m; };
const tank = () => load({ app: 'bloquitos', v: 1, name: 'm', nid: 99, params: 'E = 5 [V]  % input\nτ = 2 [s]', ui: { si: true },
  blocks: [{ id: 'u', type: 'src', x: 40, y: 80, name: 'u', unit: 'V', p: { kind: 'echelon', t0: '1', before: '0', after: 'E' } }, { id: 's', type: 'sum', x: 160, y: 80, pos: [180, 270], p: { signs: '+-' } }, { id: 'g', type: 'gain', x: 240, y: 80, p: { k: '1/τ' } }, { id: 'y', type: 'integ', x: 350, y: 80, name: 'y', unit: 'V', p: { x0: '0' } }, { id: 'f', type: 'sub', lib: 'std/pid', x: 480, y: 80, name: 'PID', p: { Kp: '2' } }],
  wires: [['u', 's', 0], ['s', 'g', 0], ['g', 'y', 0], ['y', 's', 1], ['y', 'f', 0]].map(([a, b, i], k) => ({ id: 'w' + k, from: [a, 0], to: [b, i] })), plots: [{ id: 'p1', type: 'time', sigs: ['y:0'] }], sim: { tEnd: '10' } });
const key = (f) => { const m = tank(); if (f) f(m, (id) => m.blocks.find((b) => b.id === id)); return R.keyOf(R.prepare(m)); }, k0 = key();
ok('the diagram of the test runs', R.prepare(tank()).sims.length === 1 && !R.prepare(tank()).errors.length, R.prepare(tank()).errors);
for (const [what, f] of Object.entries({
  'a block moved': (m, b) => { b('g').x += 50; b('g').y -= 20; }, 'a block turned over': (m, b) => { b('g').flip = true; }, 'a signal renamed': (m, b) => { b('y').name = 'z'; },
  'a comment': (m) => { m.params = m.params.replace('input', 'the input') + '\n% end'; }, 'the same value written otherwise': (m) => { m.params = m.params.replace('5 [V]', '5000 [mV]'); },
  'a signal plotted': (m) => { m.plots[0].sigs.push('u:0'); }, 'a wire that goes another way': (m) => { m.wires[0].via = [100, 50]; }, 'the style, a note, the name of the diagram': (m) => { m.ui.style = 'din'; m.notes = [{ id: 'n', x: 0, y: 0, w: 200, title: '', text: 'a' }]; m.name = 'other'; },
})) ok('not computed again: ' + what, key(f) === k0);
for (const [what, f] of Object.entries({
  'a parameter': (m) => { m.params = m.params.replace('2 [s]', '3 [s]'); }, 'a value of a block': (m, b) => { b('y').p.x0 = '1'; }, 'a value of a box': (m, b) => { b('f').p.Kp = '3'; }, 'a sign': (m, b) => { b('s').p.signs = '++'; },
  'the unit of a block with a number': (m, b) => { b('y').unit = 'mV'; b('y').p.x0 = '1'; }, 'a block switched off': (m, b) => { b('g').off = true; }, 'a wire': (m) => { m.wires[4].from = ['u', 0]; }, 'the duration': (m) => { m.sim.tEnd = '20'; }, 'the method': (m) => { m.sim.method = 'rk4'; }, 'Δt': (m) => { m.sim.dt = '0.1'; }, 'Ts': (m) => { m.sim.Ts = '0.2'; },
  'a sweep': (m) => { m.sweep = { on: true, key: 'E', mode: 'plage', from: 1, to: 5, n: 3 }; }, 'inside a box': (m) => { Object.values(m.defs)[0].params += '\nzz = 1'; },
})) ok('computed again: ' + what, key(f) !== k0);
{ const sw = (o) => key((m) => { m.sweep = Object.assign({ on: true, key: 'E', mode: 'plage', from: 1, to: 5, n: 3 }, o); }); ok('a sweep: its values, and no more', sw() === sw({ txt: '9' }) && sw() !== sw({ to: 6 }) && sw() !== sw({ key: 'τ' })); }

// the same numbers as a run without all this, and a run given up half way
{
  const p = R.prepare(tank()), a = R.compute(p)[0].res, seen = [], p2 = R.prepare(tank()), b = R.compute(p2, (d) => { seen.push(d); return false; })[0].res;
  ok('looked at while it runs: the same result', JSON.stringify(a.Y) === JSON.stringify(b.Y) && seen.length > 3 && seen.every((d, i) => d >= 0 && d <= 1 && (!i || d >= seen[i - 1])), seen.length);
  ok('given up: no result', R.compute(R.prepare(tank()), (d) => d > 0.3) === null);
  const m = tank(); m.sweep = { on: true, key: 'E', mode: 'plage', from: 1, to: 5, n: 3 };
  const s = R.prepare(m), dn = [], o = R.compute(s, (d) => { dn.push(d); return false; });
  ok('a sweep: one result for each value, and how far it is over all of them', o.length === 3 && s.sw.vs.join() === '1,3,5' && dn.every((d, i) => !i || d >= dn[i - 1] - 1e-12) && dn[dn.length - 1] > 0.9 && dn[0] < 0.1, [dn[0], dn[dn.length - 1]]);
}
// a sweep of several parameters: one simulation for each combination; a number of values that was not written gets smaller
{
  const mk = (key, o) => Object.assign({ key, mode: 'plage', from: 1, to: 5, n: 8, log: false, txt: '' }, o);
  const sw = (...L) => { const m = tank(); m.params += '\na = 1\nb = 2'; m.sweep = Object.assign({ on: true }, L[0], L.length > 1 ? { more: L.slice(1) } : {}); return m; };
  const dims = (...L) => { const p = R.prepare(sw(...L)); return (p.dims || []).join('x') + '=' + p.sims.length; };
  ok('one parameter: 8 values', dims(mk('E')) === '8=8');
  ok('two: 5 x 5', dims(mk('E'), mk('τ')) === '5x5=25');
  ok('three: 3 x 3 x 3', dims(mk('E'), mk('τ'), mk('a')) === '3x3x3=27');
  ok('four: 3 x 3 x 3 x 3', dims(mk('E'), mk('τ'), mk('a'), mk('b')) === '3x3x3x3=81');
  ok('a fifth is not taken', dims(mk('E'), mk('τ'), mk('a'), mk('b'), mk('E')) === '3x3x3x3=81');
  ok('a number that was written stays: 8 said by the user, 4 in a file, a list', dims(mk('E', { nu: true }), mk('τ', { n: 4 }), mk('a', { mode: 'liste', txt: '1; 2' })) === '8x4x2=64');
  ok('the same parameter twice, or one that is not there: left out', dims(mk('E'), mk('E'), mk('zz')) === '8=8');
  const p = R.prepare(sw(mk('E', { n: 2 }), mk('τ', { n: 3 })));
  ok('each combination has its values, the first parameter changing slowest', p.sims.map((q) => q.vs.join('/')).join(' ') === '1/1 1/3 1/5 5/1 5/3 5/5' && p.sims.every((q) => q.vals.get('E').s === q.vs[0] && q.vals.get('τ').s === q.vs[1] && q.ix.join() === R.ixOf(R.flatIx(q.ix, p.dims), p.dims).join()), p.sims.map((q) => q.vs));
  const o = R.compute(p), end = (q) => q.res.Y[p.sys.signals.find((z) => z.name === 'y').idx].slice(-1)[0];
  ok('and its own result', o.length === 6 && Math.abs(end(o[0]) - 1) < 2e-3 && Math.abs(end(o[3]) - 5) < 1e-2 && end(o[5]) < end(o[3]), o.map(end));
  ok('computed again when a second parameter is added, or one of its values changes', R.keyOf(R.prepare(sw(mk('E')))) !== R.keyOf(R.prepare(sw(mk('E'), mk('τ')))) && R.keyOf(R.prepare(sw(mk('E'), mk('τ')))) !== R.keyOf(R.prepare(sw(mk('E'), mk('τ', { to: 6 })))));
  { const m = sw(mk('E', { nu: true, n: 20 }), mk('τ', { nu: true, n: 20 }), mk('a', { nu: true, n: 20 })), q = R.prepare(m); ok('too many simulations: none of the sweep, and it is said', q.over === true && q.count === 8000 && q.sims.length === 1 && !q.sw && q.sws.length === 3, [q.over, q.count, q.sims.length]); }
  { const m = sw(mk('E'), mk('τ', { from: 2 }), mk('a')); R.sweepDrop(m, 0); ok('the first parameter taken out: the next one takes its place', m.sweep.on && m.sweep.key === 'τ' && m.sweep.from === 2 && m.sweep.more.length === 1 && m.sweep.more[0].key === 'a' && dims(m.sweep, ...m.sweep.more) === '5x5=25', m.sweep);
    R.sweepDrop(m, 1); R.sweepDrop(m, 0); ok('the last one taken out: no sweep', m.sweep.on === false && !m.sweep.more && R.prepare(m).sims.length === 1, m.sweep); }
  { const m = load(Object.assign(JSON.parse(JSON.stringify(tank())), { sweep: { on: true, key: 'E', from: '1', to: '5', n: '3', more: [{ key: 'τ', from: '1', to: '4', n: '2' }, 'x', { key: 'E' }, { key: 'a' }, { key: 'b' }] } })); ok('read from a file: numbers written as texts, what is not a parameter left out, three more at most', m.sweep.more.length === 3 && m.sweep.more[0].from === 1 && m.sweep.more[0].mode === 'plage' && R.prepare(m).dims.join() === '3,2', m.sweep); }
}
// each example: reading it twice gives the same key, and it goes to the worker and comes back as it is
for (const e of BQ.examples.list()) { const m = load(e.build()), k = R.keyOf(R.prepare(m)); ok('example ' + e.id + ': the key does not depend on when it is read', k === R.keyOf(R.prepare(JSON.parse(JSON.stringify(m))))); }
// the points handed over while it runs are those of the result
{
  for (const id of ['thermostat', 'echantillonne', 'moteur', 'choc']) {
    const m = load(BQ.examples.list().find((e) => e.id === id).build()); m.sweep = { on: false };
    let n = 0, got = null; const r = R.compute(R.prepare(m), (d, i, part) => { if (++n % 3 === 0) { const q = part(); if (!got) got = { t: [], Y: q.Y.map(() => []), ev: 0 }; got.t.push(...q.t); q.Y.forEach((a, k) => got.Y[k].push(...a)); got.ev += q.events.length; } return false; })[0].res;
    ok('handed over while it runs, ' + id, got.t.length > 0.3 * r.t.length && got.t.every((v, i) => v === r.t[i]) && got.Y.every((a, k) => a.every((v, i) => Object.is(v, r.Y[k][i]))) && got.ev <= r.events.length, [got.t.length, r.t.length]);
  }
}
// what the points drawn do not show (res.miss), and the Δt it takes
{
  const one = (p, sim) => { const m = load({ app: 'bloquitos', v: 1, name: 's', nid: 9, params: '', ui: { si: true }, blocks: [{ id: 's', type: 'src', x: 40, y: 80, name: 's', p }], wires: [], plots: [{ id: 'p1', type: 'time', sigs: ['s:0'] }], sim }); const r = R.compute(R.prepare(m))[0].res; return [r.miss[0] || 0, r]; };
  const sq = { kind: 'creneau', low: '0', high: '1', T: '1e-3', r: '50', t0: '0' };
  let [v, r] = one(sq, { tEnd: '0.1', dt: '1e-3' }); ok('a square wave seen once a period: its points hide it, 20 a period would not', v > 4e-5 && v < 6e-5, v);
  [v] = one(sq, { tEnd: '0.1', dt: '5e-5' }); ok('… with them, nothing to say', v === 0, v);
  [v] = one(Object.assign({}, sq, { r: '0.5' }), { tEnd: '0.1', dt: '5e-5' }); ok('… nor when its pulses are narrower than Δt: a period has its 20 points', v === 0, v);
  [v] = one({ kind: 'echelon', t0: '0.0333', before: '0', after: '1' }, { tEnd: '0.1', dt: '1e-2' }); ok('a step between two points is no surprise', v === 0, v);
  [v, r] = one({ kind: 'creneau', low: '0', high: '1', T: '10', r: '0.02', t0: '3.33' }, { tEnd: '10', dt: '0.1' }); ok('one short pulse between two points', v > 1e-4 && v < 3e-4 && Math.max(...r.Y[0]) < 0.5, [v, Math.max(...r.Y[0])]);
}
for (const e of BQ.examples.list()) { const o = R.compute(R.prepare(load(e.build()))); ok('example ' + e.id + ': its curves hide nothing', o.every((q) => !q.res || !Object.keys(q.res.miss).length), o.map((q) => q.res && q.res.miss)); }
{ const r = R.compute(R.prepare(tank()))[0].res; let c = null; try { c = structuredClone(r); } catch (ex) { /* */ } ok('a result can be sent from a worker', c && c.Y.length === r.Y.length && c.Y[0][5] === r.Y[0][5]); }
console.log(fails ? fails + ' FAILED of ' + count : 'simrun: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
