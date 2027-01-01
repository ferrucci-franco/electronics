/* The unit of each signal, written on its wire (asked by Franco, 31/12/2026): one label for each signal, near the
 * output it leaves, whatever the number of its branches. Three positions, model.ui.wu:
 *   (none)    nothing is written: how a diagram starts
 *   'block'   the unit the block shows its signal in (l/min)
 *   'si'      the one of the number that travels on the wire (m³/s)
 * What the units are is said by js/dims.js (wire); here, where the labels stand. No screen: tests/wirelab.test.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const H = 11, GAP = 3.5, END = 11, STEP = 5;     // height of a label, its distance to the wire, the room of an arrow head
  const area = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const cuts = (r, [p, q]) => Math.min(p[0], q[0]) < r[2] && Math.max(p[0], q[0]) > r[0] && Math.min(p[1], q[1]) < r[3] && Math.max(p[1], q[1]) > r[1];
  /** Where a label of width w may stand beside a route: [{ r: its box, far: from the output, side }]. min: how far from
   *  the output its middle stays when there is room (a label that is pressed: the output itself takes what is near it) */
  function spots(pts, w, min) {
    const out = [];
    let run = 0;
    for (let j = 0; j < pts.length - 1; j++) {
      const [a, b] = [pts[j], pts[j + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), last = j === pts.length - 2;
      const flat = Math.abs(a[1] - b[1]) < 0.5, up = Math.abs(a[0] - b[0]) < 0.5, size = flat ? w : H;
      if ((flat || up) && L > 6) {
        const hi = L - size / 2 - (last ? END : 3), lo = Math.max(size / 2 + 5, Math.min(min - run, hi)), at = [];
        if (hi <= lo) at.push((L - (last ? END - 5 : 0)) / 2);
        else for (let s = lo; s <= hi; s += STEP) at.push(s);
        for (const s of at) {
          const x = a[0] + (b[0] - a[0]) * s / L, y = a[1] + (b[1] - a[1]) * s / L, over = Math.max(0, lo - hi);
          if (flat) { out.push({ r: [x - w / 2, y - GAP - H, x + w / 2, y - GAP], far: run + s + over, side: 0 }); out.push({ r: [x - w / 2, y + GAP, x + w / 2, y + GAP + H], far: run + s + over, side: 12 }); }
          else { out.push({ r: [x + GAP + 1, y - H / 2, x + GAP + 1 + w, y + H / 2], far: run + s + over, side: 25 }); out.push({ r: [x - GAP - 1 - w, y - H / 2, x - GAP - 1, y + H / 2], far: run + s + over, side: 30 }); }
        }
      }
      run += L;
    }
    return out;
  }
  /** sigs: [{ key, w, min, routes: [points…] }]; boxes: what must stay readable (blocks, names, signs…); lines: every
   *  segment drawn. Returns Map(key -> { r: [x1, y1, x2, y2], bad: what it still covers }). */
  function place(sigs, boxes, lines) {
    const res = new Map(), taken = boxes.slice();
    for (const s of sigs) {
      let best = null;
      for (const pts of s.routes) for (const c of spots(pts, s.w, s.min || 0)) {
        let bad = 0;
        for (const b of taken) bad += area(c.r, b);
        for (const l of lines) if (cuts(c.r, l)) bad += 40;
        const cost = bad * 20 + c.far + c.side;
        if (!best || cost < best.cost - 1e-9) best = { r: c.r, bad, cost };
      }
      if (best) { res.set(s.key, best); taken.push(best.r); }
    }
    return res;
  }
  BQ.wirelab = { place, H };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
