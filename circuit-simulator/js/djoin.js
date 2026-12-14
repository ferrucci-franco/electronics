/* Digital sheet: the splitter that is missing.
 * An output drawn to an input wider than it (a 1-bit signal to a 2-bit gate), or several outputs drawn onto
 * one wire that goes to a wider input, is a drawing with a splitter missing: one that joins them into a bus.
 * plan(circuit, key) works out that repair and touches nothing: the wires of that net go, a splitter is put
 * in front of the input, turned towards it, and new wires are drawn from every output to its own piece and
 * from the bus to the input(s). The outputs are taken from top to bottom (left to right): the first one is
 * bit 0. The bits of the bus that no output gives yet get pieces of their own, left free (they read 0), for
 * the wires still to come.
 * The wires are found on the grid by a shortest-path search that goes round the blocks, never runs along
 * another wire and crosses one only straight. The result is then handed to the logic engine: it is kept
 * only if every other pin of the sheet is joined exactly as before and the fault is gone. No room, or any
 * doubt: plan() returns null and the drawing is left to its author. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = root.DCS && root.DCS.comp ? root.DCS.comp : require('./components.js');
  const D = root.DCS && root.DCS.digital ? root.DCS.digital : require('./digital.js');
  const N = root.DCS && root.DCS.netlist ? root.DCS.netlist : require('./netlist.js');
  const L = root.DCS && root.DCS.logic ? root.DCS.logic : require('./logic.js');

  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const K = (x, y) => x + ',' + y;
  const TURN = 2, CROSS = 4, MARGIN = 6, DETOUR = 14, CLEAR = 6;
  const pinKey = ([m, p]) => m.c.id + ':' + p.j;
  // (what names a join from one compilation of the drawing to the next: its pins)
  const keyOf = (j) => j.outs.concat(j.sinks).map(pinKey).sort().join(' ');

  /* The side of its block a pin sticks out of, as a direction on the sheet (index into DIRS), or -1. */
  function outward(c, j) {
    const p = D.PINS[c.type](c)[j], b = D.body(c);
    const ex = p.x <= b[0] ? b[0] - p.x : p.x >= b[2] ? p.x - b[2] : -1;
    const ey = p.y <= b[1] ? b[1] - p.y : p.y >= b[3] ? p.y - b[3] : -1;
    if (ex < 0 && ey < 0) return -1;
    const l = ex >= ey ? [p.x <= b[0] ? -1 : 1, 0] : [0, p.y <= b[1] ? -1 : 1];
    const a = C.toWorld(c, p.x, p.y), q = C.toWorld(c, p.x + l[0], p.y + l[1]);
    return DIRS.findIndex(d => d[0] === q[0] - a[0] && d[1] === q[1] - a[1]);
  }

  /* The grid points a block takes: its body, and the stubs from its pins to the body. */
  function footprint(c) {
    const out = [];
    if (!D.is(c.type)) {
      const b = C.bounds(c);
      for (let x = Math.ceil(b[0]); x <= Math.floor(b[2]); x++) for (let y = Math.ceil(b[1]); y <= Math.floor(b[3]); y++) out.push([x, y]);
      return out;
    }
    const b = D.body(c), e = 0.2;
    const p0 = C.toWorld(c, b[0], b[1]), p1 = C.toWorld(c, b[2], b[3]);
    const x0 = Math.min(p0[0], p1[0]) - e, x1 = Math.max(p0[0], p1[0]) + e, y0 = Math.min(p0[1], p1[1]) - e, y1 = Math.max(p0[1], p1[1]) + e;
    for (let x = Math.ceil(x0); x <= Math.floor(x1); x++) for (let y = Math.ceil(y0); y <= Math.floor(y1); y++) out.push([x, y]);
    const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    C.terminals(c).forEach(([x, y], j) => {
      const d = outward(c, j);
      if (d < 0) return;
      for (let k = 1; k <= 4; k++) {
        const qx = x - DIRS[d][0] * k, qy = y - DIRS[d][1] * k;
        if (inside(qx, qy)) break;
        out.push([qx, qy]);
      }
    });
    return out;
  }

  /* A small binary heap on [cost, state]. */
  function Heap() {
    const a = [];
    return {
      get size() { return a.length; },
      push(v) {
        a.push(v);
        for (let i = a.length - 1; i > 0;) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
      },
      pop() {
        const top = a[0], last = a.pop();
        if (a.length) {
          a[0] = last;
          for (let i = 0; ;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i;
            if (l < a.length && a[l][0] < a[m][0]) m = l;
            if (r < a.length && a[r][0] < a[m][0]) m = r;
            if (m === i) break;
            [a[m], a[i]] = [a[i], a[m]]; i = m;
          }
        }
        return top;
      }
    };
  }

  /* The sheet as the search sees it. */
  function Board(circuit, keep) {
    const blocked = new Set();          // points no wire may touch: blocks, pins, ends of wires
    const lines = new Map();            // point inside a wire → { h, v }: the group of the wire lying there
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    const board = {
      ok: true, blocked, lines,
      block(x, y) { blocked.add(K(x, y)); grow(x, y); },
      // a wire of the drawing (group 0), or one just found (group: the signal it carries)
      wire(xa, ya, xb, yb, group) {
        if (xa !== xb && ya !== yb) { board.ok = false; return; }
        const n = Math.abs(xb - xa) + Math.abs(yb - ya), dx = Math.sign(xb - xa), dy = Math.sign(yb - ya), o = dx ? 'h' : 'v';
        for (let k = 0; k <= n; k++) {
          const x = xa + dx * k, y = ya + dy * k, key = K(x, y);
          grow(x, y);
          if (!group && (k === 0 || k === n)) { blocked.add(key); continue; }
          const at = lines.get(key) || {};
          if (at[o] != null && at[o] !== group) blocked.add(key);
          at[o] = group; lines.set(key, at);
        }
      },
      free(x, y) { const k = K(x, y); return !blocked.has(k) && !lines.has(k); },
      box() { return [x0 - MARGIN, y0 - MARGIN, x1 + MARGIN, y1 + MARGIN]; }
    };
    for (const c of circuit.comps) {
      for (const [x, y] of footprint(c)) board.block(x, y);
      for (const [x, y] of C.terminals(c)) board.block(x, y);
    }
    for (const w of circuit.wires) if (keep(w)) board.wire(w.x1, w.y1, w.x2, w.y2, 0);
    return board;
  }

  /* The cheapest path from a pin to one of the targets.
   * from: { x, y, dir } (dir: the only way out, or -1); pins: point → the direction to arrive with (or -1);
   * group: the signal being drawn (its own wires may be joined, at any point that is not also on another wire). */
  function route(board, from, pins, group, limit) {
    const [bx0, by0, bx1, by1] = board.box();
    const W = bx1 - bx0 + 1, H = by1 - by0 + 1;
    const sid = (x, y, d) => ((y - by0) * W + (x - bx0)) * 4 + d;
    const dist = new Map(), prev = new Map();
    const heap = Heap();
    const START = -1;
    dist.set(START, 0); heap.push([0, START, from.x, from.y, -1]);
    while (heap.size) {
      const [cost, s, x, y, d] = heap.pop();
      if (cost > dist.get(s)) continue;
      if (cost >= limit) return null;
      const here = board.lines.get(K(x, y));
      for (let nd = 0; nd < 4; nd++) {
        if (d >= 0 && nd === (d + 2) % 4) continue;
        if (d < 0 && from.dir >= 0 && nd !== from.dir) continue;
        // on another wire: straight on only (a corner there would join the two)
        if (d >= 0 && here && nd !== d) continue;
        const qx = x + DIRS[nd][0], qy = y + DIRS[nd][1];
        if (qx < bx0 || qx > bx1 || qy < by0 || qy > by1) continue;
        const qk = K(qx, qy), o = DIRS[nd][0] ? 'h' : 'v', at = board.lines.get(qk);
        const done = () => {
          const pts = [[qx, qy], [x, y]];
          for (let t = s; t !== START;) { const p = prev.get(t); pts.push([p[1], p[2]]); t = p[0]; }
          return { cost: cost + 1 + (d >= 0 && nd !== d ? TURN : 0), pts: pts.reverse() };
        };
        if (pins.has(qk)) {
          const want = pins.get(qk);
          if (want < 0 || want === nd) return done();
          continue;
        }
        if (at && at[o] != null) continue;                           // never along a wire
        if (board.blocked.has(qk)) continue;
        if (at) {
          const other = o === 'h' ? at.v : at.h;
          if (group && other === group) return done();               // its own signal: a junction
        }
        const nc = cost + 1 + (d >= 0 && nd !== d ? TURN : 0) + (at ? CROSS : 0);
        const ns = sid(qx, qy, nd);
        if (dist.has(ns) && dist.get(ns) <= nc) continue;
        dist.set(ns, nc); prev.set(ns, [s, x, y]);
        heap.push([nc, ns, qx, qy, nd]);
      }
    }
    return null;
  }

  // (a path as the straight wires it is made of)
  function segments(pts) {
    const out = [];
    let a = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const b = pts[i], c = pts[i + 1];
      if (c && ((c[0] - b[0]) * (b[1] - a[1]) === (c[1] - b[1]) * (b[0] - a[0]))) continue;
      out.push([a[0], a[1], b[0], b[1]]); a = b;
    }
    return out;
  }

  // (which pins are joined together, the nets given by name of pins: what must not change)
  function groups(model, skip) {
    const out = new Set();
    for (const n of model.nets) {
      const ks = n.pins.map(pinKey).sort();
      if (ks.length && !ks.some(k => skip.has(k))) out.add(ks.join(' '));
    }
    return out;
  }

  const SPLIT = 'join~';

  function plan(circuit, key) {
    const net = N.build(circuit), model = L.compile(circuit, net);
    const join = (model.joins || []).find(j => key == null || keyOf(j) === key);
    if (!join) return null;
    const mine = new Set(join.outs.concat(join.sinks).map(pinKey));
    const whole = model.nets.find(n => n.id === join.net);
    if (!whole || whole.pins.some(q => !mine.has(pinKey(q)))) return null;      // a pin that is neither: left alone
    if (circuit.comps.some(c => c.id === SPLIT)) return null;
    const gone = new Set(circuit.wires.filter(w => { const n = model.netOf(net.wireNode.get(w.id)); return n && n.id === join.net; }).map(w => w.id));
    const before = groups(model, mine);

    const pinOf = ([m, p]) => ({ x: p.at[0], y: p.at[1], dir: outward(m.c, p.j), w: p.w, id: m.c.id });
    const sinks = join.sinks.map(pinOf), outs = join.outs.map(pinOf);
    // the input the splitter is put in front of: the nearest to the outputs
    const cx = outs.reduce((a, p) => a + p.x, 0) / outs.length, cy = outs.reduce((a, p) => a + p.y, 0) / outs.length;
    sinks.sort((a, b) => (Math.abs(a.x - cx) + Math.abs(a.y - cy)) - (Math.abs(b.x - cx) + Math.abs(b.y - cy)));
    const first = sinks[0];

    let best = null;
    const tryAt = (o, gap, side) => {
      const od = DIRS[o], horizontal = od[0] !== 0;
      // the outputs in reading order across the bus: the first one is bit 0
      const order = outs.slice().sort((a, b) => (horizontal ? (a.y - b.y) || (a.x - b.x) : (a.x - b.x) || (a.y - b.y)));
      let lo = 0;
      const parts = order.map(p => { const r = [lo, lo + p.w - 1]; lo += p.w; return D.rangeText(r); });
      // (the bits still to come: pieces as wide as the narrowest output, left free)
      const unit = Math.min.apply(null, outs.map(p => p.w));
      while (lo < join.w) { const hi = Math.min(join.w, lo + unit) - 1; parts.push(D.rangeText([lo, hi])); lo = hi + 1; }
      const ranges = parts.join(', ');
      // the splitter: its bus pin towards the input, its first piece on the side of the first output
      const rot = o;
      const bus = [first.x + od[0] * gap + (horizontal ? 0 : side), first.y + od[1] * gap + (horizontal ? side : 0)];
      const sp = { id: SPLIT, type: 'dsplit', name: '', x: bus[0] + od[0], y: bus[1] + od[1], rot, flip: false, props: Object.assign(C.defaults('dsplit'), { ranges }) };
      const across = (c) => { const t = C.terminals(c); return horizontal ? t[2][1] - t[1][1] : t[2][0] - t[1][0]; };
      if (across(sp) < 0) sp.flip = true;
      const terms = C.terminals(sp);
      if (terms[0][0] !== bus[0] || terms[0][1] !== bus[1]) return;

      const board = Board(circuit, w => !gone.has(w.id));
      if (!board.ok) return;
      const cells = footprint(sp).concat(terms);
      if (cells.some(([x, y]) => !board.free(x, y))) return;
      for (const [x, y] of cells) board.block(x, y);

      const wires = [];
      let cost = Math.abs(gap - 2) + Math.abs(side), direct = 0;
      const far = (p, q) => Math.abs(p.x - q[0]) + Math.abs(p.y - q[1]);
      const draw = (from, pins, group, to) => {
        // (a wire that would go a long way round is no help: better no splitter than a maze)
        const span = to ? far(from, to) : 0;
        const r = route(board, from, pins, group, Math.min(best ? best.cost - cost : Infinity, to ? 2 * span + DETOUR : Infinity));
        if (!r) return false;
        cost += r.cost; direct += span;
        for (const s of segments(r.pts)) { wires.push(s); board.wire(s[0], s[1], s[2], s[3], group); }
        return true;
      };
      // every output to its piece (the nearest pairs first: they leave the most room)
      const jobs = order.map((p, i) => ({ p, to: terms[i + 1], d: Math.abs(p.x - terms[i + 1][0]) + Math.abs(p.y - terms[i + 1][1]), g: i + 2 }));
      jobs.sort((a, b) => a.d - b.d);
      for (const j of jobs) if (!draw(j.p, new Map([[K(j.to[0], j.to[1]), (outward(sp, 1) + 2) % 4]]), j.g, j.to)) return;
      // the bus to the input in front of it, then every other input onto that wire
      const into = (p) => (p.dir < 0 ? -1 : (p.dir + 2) % 4);
      if (!draw({ x: bus[0], y: bus[1], dir: (o + 2) % 4 }, new Map([[K(first.x, first.y), into(first)]]), 1, [first.x, first.y])) return;
      for (const s of sinks.slice(1)) if (!draw(s, new Map(), 1)) return;
      // (the free pieces are for wires still to come: the way to them is better left clear)
      const away = DIRS[outward(sp, 1)];
      for (let i = order.length + 1; i < terms.length; i++) for (let k = 1; k <= 2; k++) if (!board.free(terms[i][0] + away[0] * k, terms[i][1] + away[1] * k)) cost += CLEAR;
      if (best && best.cost <= cost) return;

      // the engine has the last word
      const after = Object.assign({}, circuit, { comps: circuit.comps.concat([sp]), wires: circuit.wires.filter(w => !gone.has(w.id)).concat(wires.map((s, i) => ({ id: SPLIT + i, x1: s[0], y1: s[1], x2: s[2], y2: s[3] }))) });
      const m2 = L.compile(after, N.build(after));
      const skip = new Set(mine);
      for (let i = 0; i < terms.length; i++) skip.add(SPLIT + ':' + i);
      const now = groups(m2, skip);
      if (now.size !== before.size || Array.from(before).some(g => !now.has(g))) return;
      const want = new Set([[SPLIT + ':0'].concat(join.sinks.map(pinKey)).sort().join(' ')]);
      order.forEach((p, i) => want.add([SPLIT + ':' + (i + 1), pinKey(join.outs[outs.indexOf(p)])].sort().join(' ')));
      for (let i = order.length + 1; i < terms.length; i++) want.add(SPLIT + ':' + i);
      const got = new Set();
      for (const n of m2.nets) { const ks = n.pins.map(pinKey).sort(); if (ks.some(k => skip.has(k))) got.add(ks.join(' ')); }
      if (got.size !== want.size || Array.from(want).some(g => !got.has(g))) return;
      const ids = new Set(join.outs.concat(join.sinks).map(([m]) => m.c.id).concat([SPLIT]));
      const pts = new Set(terms.concat(sinks.concat(outs).map(p => [p.x, p.y])).map(([x, y]) => K(x, y)));
      if (m2.issues.some(i => ids.has(i.id) && i.at && pts.has(K(i.at[0], i.at[1])))) return;
      if (m2.issues.length >= model.issues.length) return;
      best = { cost, direct, remove: Array.from(gone), comp: { type: 'dsplit', x: sp.x, y: sp.y, rot: sp.rot, flip: sp.flip, props: sp.props }, wires, w: join.w, free: parts.length - order.length, order: order.map(p => p.id), key: keyOf(join) };
    };
    const ways = first.dir >= 0 ? [first.dir] : [2, 3, 0, 1];
    for (const o of ways) for (const gap of [2, 3, 1, 4, 5, 6]) for (const side of [0, -1, 1, -2, 2, -3, 3]) tryAt(o, gap, side);
    return best;
  }

  const api = { plan, keyOf };
  if (node) module.exports = api;
  else (root.DCS = root.DCS || {}).djoin = api;
})(typeof window !== 'undefined' ? window : globalThis);
