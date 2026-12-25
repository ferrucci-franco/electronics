/* Bloquitos — wires that go around the blocks: no wire runs under a block (asked by Franco, 23/12/2026).
 *
 * The route of a wire is first the one it always had (js/draw.js: the turns chosen by the app, or those put by
 * the user). Only when that route runs under a block is another one looked for here: the cheapest path made of
 * horizontal and vertical segments, on a grid built from the edges of the blocks, that touches none of them.
 * « Cheapest » counts the length, the turns, the names written above and below the blocks (better not crossed),
 * the wires of other signals (not run along, crossed as little as possible); and, for a wire shaped by hand, it
 * is cheaper to stay on the user's own line, so that the wire leaves it just to pass the block.
 *
 * Nothing is stored: when the block goes away, the wire is again as it was.
 *
 * Everything here is in the frame where the wire leaves its output horizontally (draw.js turns the others). */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const GAP = 9, TURN = 24, CROSS = 14, EPS = 1e-6;

  /** Does the segment a–b enter the box (its inside, grown by g on each side)? */
  function segHits(a, b, box, g) {
    return Math.max(a[0], b[0]) > box[0] - g + EPS && Math.min(a[0], b[0]) < box[2] + g - EPS && Math.max(a[1], b[1]) > box[1] - g + EPS && Math.min(a[1], b[1]) < box[3] + g - EPS;
  }
  /** Does a route (list of points) run under one of the boxes? own: the two blocks of the wire, whose edge the
   *  route touches at its ports: only what is well inside them counts. */
  function crosses(pts, others, own) {
    for (let j = 0; j < pts.length - 1; j++) {
      for (const b of others) if (segHits(pts[j], pts[j + 1], b, -1)) return true;
      for (const b of own) if (segHits(pts[j], pts[j + 1], b, -3)) return true;
    }
    return false;
  }

  /** s, e: { x, y, dx, dy } the output and where the wire arrives (dx, dy: outwards).
   *  o: { others: boxes, own: boxes, soft: boxes better not crossed, keep: points of the user's route or null,
   *       mine: segments of the same signal, busy: segments of other signals, end: stub before the input }.
   *  Returns the list of the turns, as draw.js keeps them, or null when there is no way through. */
  function route(s, e, o) {
    for (const gap of [GAP, 4, 1]) {
      const r = search(s, e, o, gap);
      if (r) return r;
    }
    return null;
  }

  function search(s, e, o, gap) {
    const blocks = o.others.concat(o.own);
    // a stub leaves the output and another one reaches the input; shorter where a block stands close
    const free = (p, dx, dy, want) => {
      for (const L of [want, 14, 10, 6, 3]) {
        if (L > want) continue;
        const q = [p.x + dx * L, p.y + dy * L];
        if (!o.others.some((b) => segHits([p.x, p.y], q, b, gap)) && !o.own.some((b) => segHits(q, q, b, Math.min(gap, L - 1)))) return q;
      }
      return null;
    };
    const A = free(s, s.dx, 0, 20), B = free(e, e.dx, e.dy, o.end);
    if (!A || !B) return null;
    const ownGap = Math.min(gap, 2.5);
    const hit = (a, b) => o.others.some((q) => segHits(a, b, q, gap)) || o.own.some((q) => segHits(a, b, q, ownGap));
    // the grid: the two ends, lines on each side of every block, and the lines of the user's route
    const xs = [A[0], B[0], (A[0] + B[0]) / 2], ys = [A[1], B[1], (A[1] + B[1]) / 2];
    for (const b of blocks) { for (const d of blocks.length > 10 ? [gap + 1, gap + 11] : [gap + 1, gap + 11, gap + 23]) { xs.push(b[0] - d, b[2] + d); ys.push(b[1] - d, b[3] + d); } }
    for (const l of [o.keep || []]) for (const p of l) { xs.push(p[0]); ys.push(p[1]); }
    for (const g of o.mine) { xs.push(g[0][0], g[1][0]); ys.push(g[0][1], g[1][1]); }
    const uniq = (a) => { a.sort((p, q) => p - q); return a.filter((v, i) => i === 0 || v - a[i - 1] > 0.5 || v === A[0] || v === B[0]).filter((v, i, z) => i === 0 || v !== z[i - 1]); };
    const X = uniq(xs), Y = uniq(ys.concat([])).slice();
    for (const v of [A[1], B[1]]) if (!Y.includes(v)) { Y.push(v); }
    Y.sort((p, q) => p - q);
    for (const v of [A[0], B[0]]) if (!X.includes(v)) { X.push(v); }
    X.sort((p, q) => p - q);
    const nx = X.length, ny = Y.length, ix = X.indexOf(A[0]), iy = Y.indexOf(A[1]), jx = X.indexOf(B[0]), jy = Y.indexOf(B[1]);
    const onLine = (a, b, seg) => (Math.abs(a[1] - b[1]) < EPS ? Math.abs(seg[0][1] - seg[1][1]) < 0.6 && Math.abs(seg[0][1] - a[1]) < 0.6 && Math.min(a[0], b[0]) >= Math.min(seg[0][0], seg[1][0]) - 0.6 && Math.max(a[0], b[0]) <= Math.max(seg[0][0], seg[1][0]) + 0.6
      : Math.abs(seg[0][0] - seg[1][0]) < 0.6 && Math.abs(seg[0][0] - a[0]) < 0.6 && Math.min(a[1], b[1]) >= Math.min(seg[0][1], seg[1][1]) - 0.6 && Math.max(a[1], b[1]) <= Math.max(seg[0][1], seg[1][1]) + 0.6);
    const segs = (l) => { const out = []; for (let i = 0; i < l.length - 1; i++) out.push([l[i], l[i + 1]]); return out; };
    const keep = o.keep ? segs(o.keep) : null;
    const memo = new Map();
    /** What it costs to go from one node of the grid to the next (Infinity: a block is there). */
    const cost = (a, b, key) => {
      let c = memo.get(key);
      if (c !== undefined) return c;
      const L = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
      if (hit(a, b)) c = Infinity;
      else {
        c = L;
        if (keep) c = keep.some((g) => onLine(a, b, g)) ? L : 2.5 * L;
        else if (o.mine.some((g) => onLine(a, b, g))) c = 0.7 * L;
        for (const q of o.soft) if (segHits(a, b, q, 0)) { c += 1.5 * L + 6; }
        const h = Math.abs(a[1] - b[1]) < EPS;
        for (const g of o.busy) {
          const gh = Math.abs(g[0][1] - g[1][1]) < 0.6;
          if (gh === h) {                                            // side by side: two signals would look like one
            const near = h ? Math.abs(g[0][1] - a[1]) : Math.abs(g[0][0] - a[0]);
            if (near < 5 && (h ? Math.max(a[0], b[0]) > Math.min(g[0][0], g[1][0]) && Math.min(a[0], b[0]) < Math.max(g[0][0], g[1][0]) : Math.max(a[1], b[1]) > Math.min(g[0][1], g[1][1]) && Math.min(a[1], b[1]) < Math.max(g[0][1], g[1][1]))) c += 3 * L + 10;
          } else {
            const p = h ? g[0][0] : a[0], q = h ? a[1] : g[0][1];     // where they would cross (counted once: half-open interval)
            const inA = h ? p >= Math.min(a[0], b[0]) && p < Math.max(a[0], b[0]) : q >= Math.min(a[1], b[1]) && q < Math.max(a[1], b[1]);
            const inG = h ? q > Math.min(g[0][1], g[1][1]) && q < Math.max(g[0][1], g[1][1]) : p > Math.min(g[0][0], g[1][0]) && p < Math.max(g[0][0], g[1][0]);
            if (inA && inG) c += CROSS;
          }
        }
      }
      memo.set(key, c);
      return c;
    };
    // shortest path (Dijkstra with the straight distance as a guide); a state is a node and the direction one arrives with
    const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];                       // 0: right, 1: down, 2: left, 3: up
    const dirOf = (dx, dy) => (dx > 0.5 ? 0 : dy > 0.5 ? 1 : dx < -0.5 ? 2 : 3);
    const N = nx * ny * 4, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), heap = [];
    const id = (i, j, d) => (j * nx + i) * 4 + d;
    const push = (k, f) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; const q = heap[p]; heap[p] = heap[c]; heap[c] = q; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { let m = c; const l = 2 * c + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; const q = heap[m]; heap[m] = heap[c]; heap[c] = q; c = m; } } return top; };
    const guide = (i, j) => 0.7 * (Math.abs(X[i] - X[jx]) + Math.abs(Y[j] - Y[jy]));
    const d0 = dirOf(s.dx, 0), dEnd = dirOf(-e.dx, -e.dy), k0 = id(ix, iy, d0);
    dist[k0] = 0; push(k0, guide(ix, iy));
    let goal = -1, best = Infinity;
    while (heap.length) {
      const [f, k] = pop();
      if (f >= best) break;
      const d = k & 3, n = k >> 2, i = n % nx, j = (n - i) / nx, g = dist[k];
      if (f > g + guide(i, j) + EPS) continue;
      if (i === jx && j === jy && (d + 2) % 4 !== dEnd) { const tot = g + (d === dEnd ? 0 : TURN); if (tot < best) { best = tot; goal = k; } }
      for (let q = 0; q < 4; q++) {
        if (q === (d + 2) % 4) continue;
        const i2 = i + DX[q], j2 = j + DY[q];
        if (i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny) continue;
        const a = [X[i], Y[j]], b = [X[i2], Y[j2]];
        const w = cost(a, b, q === 0 ? n * 2 : q === 1 ? n * 2 + 1 : q === 2 ? (j * nx + i2) * 2 : (j2 * nx + i) * 2 + 1);
        if (w === Infinity) continue;
        const nd = g + w + (q === d ? 0 : TURN), k2 = id(i2, j2, q);
        if (nd < dist[k2] - 1e-9) { dist[k2] = nd; prev[k2] = k; push(k2, nd + guide(i2, j2)); }
      }
    }
    if (goal < 0) return null;
    const pts = [[e.x, e.y]];
    for (let k = goal; k >= 0; k = prev[k]) { const n = k >> 2, i = n % nx, j = (n - i) / nx; pts.push([X[i], Y[j]]); }
    pts.push([s.x, s.y]);
    pts.reverse();
    // the corners only, then the list of values (x, y, x, …) that draw.js keeps
    const c = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = c[c.length - 1], q = pts[i], r = pts[i + 1];
      if (Math.abs(q[0] - p[0]) < EPS && Math.abs(q[1] - p[1]) < EPS) continue;
      if ((Math.abs(p[0] - q[0]) < EPS && Math.abs(q[0] - r[0]) < EPS) || (Math.abs(p[1] - q[1]) < EPS && Math.abs(q[1] - r[1]) < EPS)) continue;
      c.push(q);
    }
    c.push(pts[pts.length - 1]);
    const via = [];
    for (let i = 1; i < c.length - 1; i++) via.push(i % 2 === 1 ? c[i][0] : c[i][1]);
    // (the last corner is where the wire turns towards the input: its value is that of the input, it is not kept)
    via.pop();
    return via;
  }

  BQ.router = { route, crosses, segHits };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
