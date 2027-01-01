/* No wire runs under a block (js/router.js, js/draw.js): random diagrams, and the cases Franco showed.
 * node tests/router.test.js */
'use strict';
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'i18n', 'router', 'draw', 'examples']) require('../js/' + f + '.js');
const D = BQ.draw, BL = BQ.blocks, RT = BQ.router;
let count = 0, fails = 0;
const ok = (name, c, info) => { count++; if (!c) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info).slice(0, 700)); } };
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const box = (g) => [g.x, g.y, g.x + g.w, g.y + g.h];
let n = 0;
const blk = (type, x, y, o) => Object.assign(BL.create(type, o && o.p), { id: 'b' + (++n), x, y, rot: 0, flip: false, name: '' }, o && o.at);
const segsOf = (pts) => pts.slice(1).map((p, i) => [pts[i], p]);
/** The routes of a diagram, as the editor computes them. */
function routes(m) {
  const G = new Map(m.blocks.map((b) => [b.id, D.geom(b)])), R = new Map();
  const ends = (w) => { const gs = G.get(w.from[0]), gt = G.get(w.to[0]); return [gs.outs[w.from[1]], gt.ins[w.to[1]], box(gs), box(gt)]; };
  for (const w of m.wires) R.set(w.id, D.wirePath(...ends(w), w));
  const plain = new Map(R);
  for (const w of m.wires) {
    const others = m.blocks.filter((b) => b.id !== w.from[0] && b.id !== w.to[0]).map((b) => D.hitBox(G.get(b.id))), own = [D.hitBox(G.get(w.from[0])), D.hitBox(G.get(w.to[0]))], mine = [], busy = [];
    for (const v of m.wires) if (v.id !== w.id) (v.from[0] === w.from[0] && v.from[1] === w.from[1] ? mine : busy).push(...segsOf(R.get(v.id).pts));
    const r = D.wirePath(...ends(w), w, false, { others, own, soft: [], mine, busy });
    if (r.around) R.set(w.id, r);
  }
  return { G, R, plain };
}
function check(m, tag, st) {
  const { G, R, plain } = routes(m);
  for (const w of m.wires) {
    const r = R.get(w.id), p0 = plain.get(w.id), P = G.get(w.to[0]).ins[w.to[1]], S = G.get(w.from[0]).outs[w.from[1]];
    const others = m.blocks.filter((b) => b.id !== w.from[0] && b.id !== w.to[0]).map((b) => D.hitBox(G.get(b.id))), own = [D.hitBox(G.get(w.from[0])), D.hitBox(G.get(w.to[0]))], bx = [box(G.get(w.from[0])), box(G.get(w.to[0]))];
    const under = RT.crosses(r.pts, others, []) || RT.crosses(r.raw, [], own);
    st.wires++; if (RT.crosses(p0.pts, others, []) || RT.crosses(p0.raw, [], own)) st.before++; if (under) { st.after++; st.last = [tag, w, r.pts]; }
    if (r.around) {
      st.around++;
      const a = r.pts[0], z = r.pts[r.pts.length - 1];
      if (Math.hypot(a[0] - S.x, a[1] - S.y) > 0.6 || Math.hypot(z[0] - P.x, z[1] - P.y) > 0.6) st.ends.push([tag, w.id]);
      r.raw.forEach((p, i) => { if (i && Math.abs(p[0] - r.raw[i - 1][0]) > 0.01 && Math.abs(p[1] - r.raw[i - 1][1]) > 0.01) st.ortho.push([tag, w.id, r.raw]); });
      // the list of turns gives the same route again when it is stored (a wire taken around is then dragged)
      const again = D.wirePath(S, P, bx[0], bx[1], Object.assign({}, w, { via: r.via }));
      if (RT.crosses(again.pts, others, [])) st.again++;
    } else if (JSON.stringify(r.pts) !== JSON.stringify(p0.pts)) st.changed++;
  }
  return R;
}
// ---------------------------------------------------------------- random diagrams
{
  const types = ['gain', 'integ', 'src', 'sum', 'sat', 'fn', 'prod', 'tdelay'], st = { wires: 0, before: 0, after: 0, around: 0, again: 0, changed: 0, ends: [], ortho: [] };
  const t0 = Date.now(); let slow = 0;
  for (let k = 0; k < 400; k++) {
    const m = { blocks: [], wires: [] }, N = ri(4, 12);
    for (let tries = 0; m.blocks.length < N && tries < 400; tries++) {
      const b = blk(types[ri(0, types.length - 1)], ri(0, 60) * 10, ri(0, 40) * 10); if (rnd() < 0.35) b.flip = true; b.rot = rnd() < 0.3 ? ri(0, 3) : 0;
      const g = box(D.geom(b)); if (m.blocks.every((q) => { const h = box(D.geom(q)); return g[0] > h[2] + 49 || g[2] < h[0] - 49 || g[1] > h[3] + 49 || g[3] < h[1] - 49; })) m.blocks.push(b);
    }
    for (const b of m.blocks) D.geom(b).ins.forEach((p, i) => { const s = m.blocks[ri(0, m.blocks.length - 1)]; const w = { id: 'w' + (++n), from: [s.id, 0], to: [b.id, i] }; if (rnd() < 0.3) w.via = Array.from({ length: ri(1, 5) }, () => ri(0, 60) * 10); m.wires.push(w); });
    const t1 = Date.now(); check(m, k, st); slow = Math.max(slow, Date.now() - t1);
  }
  console.log('  random diagrams: ' + st.wires + ' wires, ' + st.before + ' ran under a block, ' + st.after + ' still do; slowest diagram ' + slow + ' ms, all ' + (Date.now() - t0) + ' ms');
  ok('the random diagrams do contain wires that ran under a block', st.before > 300, st.before);
  ok('none does any more', st.after === 0, [st.after, st.last]);
  ok('the routes still start at the output and end at the input', st.ends.length === 0, st.ends.slice(0, 3));
  ok('they are made of horizontal and vertical segments', st.ortho.length === 0, st.ortho.slice(0, 2));
  ok('a wire that ran under no block has not changed', st.changed === 0, st.changed);
  ok('stored as a wire shaped by hand, a route still goes around the other blocks', st.again <= st.around * 0.02, [st.again, st.around]);
}
// ---------------------------------------------------------------- one block in the way of a straight wire
{
  const a = blk('src', 0, 100, { p: { kind: 'constante' } }), b = blk('gain', 400, 100), c = blk('sat', 200, 100), w = { id: 'w', from: [a.id, 0], to: [b.id, 0] }, st = { wires: 0, before: 0, after: 0, around: 0, again: 0, changed: 0, ends: [], ortho: [] };
  let r = check({ blocks: [a, b, c], wires: [w] }, 'line', st).get('w');
  ok('a block put on a straight wire: the wire goes around it, close to it, in four turns', st.after === 0 && r.around && r.via.length === 3 && Math.min(Math.abs(r.via[1] - 100), Math.abs(r.via[1] - 100 - D.geom(c).h)) <= 24, r.pts);
  c.y = 300; r = check({ blocks: [a, b, c], wires: [w] }, 'line', st).get('w');
  ok('… and is straight again when the block is taken away', !r.around && r.pts.length === 2, r.pts);
}
// ---------------------------------------------------------------- a wire shaped by hand leaves its line only to pass the block
{
  const a = blk('src', 0, 100), b = blk('gain', 700, 100), c = blk('sat', 320, 240), via = [100, 260, 640], w = { id: 'w', from: [a.id, 0], to: [b.id, 0], via }, st = { wires: 0, before: 0, after: 0, around: 0, again: 0, changed: 0, ends: [], ortho: [] };
  const r = check({ blocks: [a, b, c], wires: [w] }, 'hand', st).get('w'), on = segsOf(r.pts).filter((g) => Math.abs(g[0][1] - 260) < 0.6 && Math.abs(g[1][1] - 260) < 0.6).reduce((q, g) => q + Math.abs(g[1][0] - g[0][0]), 0);
  ok('a wire shaped by hand: it stays on the line of the user before and after the block', st.after === 0 && r.around && on > 350, [on, r.pts]);
  ok('… and what the user shaped is still what is stored', JSON.stringify(w.via) === JSON.stringify([100, 260, 640]));
}
// ---------------------------------------------------------------- two signals taken around the same block are not on the same line
{
  const a = blk('src', 0, 100), a2 = blk('src', 0, 140 + 40), b = blk('gain', 500, 100), b2 = blk('gain', 500, 180), c = blk('ss', 220, 90, { at: {} }), wa = { id: 'wa', from: [a.id, 0], to: [b.id, 0] }, wb = { id: 'wb', from: [a2.id, 0], to: [b2.id, 0] }, st = { wires: 0, before: 0, after: 0, around: 0, again: 0, changed: 0, ends: [], ortho: [] };
  c.y = 200 - D.geom(c).h; c.y = 90;
  const big = blk('table', 220, 80), R = check({ blocks: [a, a2, b, b2, big, blk('sat', 220, 165)], wires: [wa, wb] }, 'two', st);
  const sa = segsOf(R.get('wa').pts), sb = segsOf(R.get('wb').pts); let same = 0;
  for (const p of sa) for (const q of sb) { const h = (g) => Math.abs(g[0][1] - g[1][1]) < 0.6; if (h(p) && h(q) && Math.abs(p[0][1] - q[0][1]) < 3) same += Math.max(0, Math.min(Math.max(p[0][0], p[1][0]), Math.max(q[0][0], q[1][0])) - Math.max(Math.min(p[0][0], p[1][0]), Math.min(q[0][0], q[1][0]))); }
  ok('two signals taken around the same blocks do not run on the same line', st.after === 0 && same < 25, [same, R.get('wa').pts, R.get('wb').pts]);
}
// ---------------------------------------------------------------- the examples
{
  const st = { wires: 0, before: 0, after: 0, around: 0, again: 0, changed: 0, ends: [], ortho: [] };
  for (const e of BQ.examples.list()) for (const style of ['temporel', 'laplace', 'din']) { const m = e.build(); m.ui.style = style; for (const d of [m].concat(Object.values(m.defs || {}))) BQ.sub.within(m, () => check(d, e.id, st)); }
  ok('no wire of an example runs under a block', st.after === 0, st.last);
  console.log('  examples: ' + st.wires + ' wires, ' + st.before + ' ran under a block');
}
console.log(fails ? fails + ' FAILED of ' + count : 'wires around the blocks: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
