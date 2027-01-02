/* Bloquitos — one simulation of a diagram, without screen: what the app and its worker (js/simworker.js) both do.
 *
 * prepare(m)          the diagram m read, its boxes opened, its units found, its equations compiled: everything but the
 *                     runs. → { pm, opt, flat, gunits, errors, loops, sys, sw, sims }; sims: what there is to run, one
 *                     { v, vs, ix, vals, flat, sys } for each combination of the values of a sweep (p.sws: its parameters,
 *                     p.dims: how many values each has), or the diagram alone. Empty when it cannot run.
 * keyOf(p)            a text that is the same as long as the computation is: where a block stands, its name, a comment in
 *                     the parameters, the signals plotted… are not in it. What is not known to be out of it is in it.
 * compute(p, tick)    the runs, one after the other → [{ res, sys }], or null when tick(part done, 0 … 1) asked to stop.
 */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {}, R = BQ.simrun = {};

  // A sweep changes up to MAXP parameters, each with its own values: one simulation for each combination. m.sweep is the
  // first of them (with `on`), m.sweep.more the others. Past ASK simulations nothing starts by itself (the user is told
  // how many there are, and asks); past MAXRUNS there is nothing to ask: their curves would not fit in the memory of a
  // phone, nor on a plot.
  R.MAXP = 4; R.ASK = 100; R.MAXRUNS = 512;                              // (js/app.js: 256 on a phone or a tablet)
  const KEYS = ['key', 'box', 'mode', 'from', 'to', 'n', 'nu', 'log', 'txt'];
  R.sweepList = (m) => { const w = m && m.sweep; return w && w.on ? [w].concat(Array.isArray(w.more) ? w.more.filter((q) => q && typeof q === 'object') : []).slice(0, R.MAXP) : []; };
  /** The i-th parameter of the sweep of m is taken out of it: the next one takes the place of the first. */
  R.sweepDrop = (m, i) => {
    const w = m.sweep, L = R.sweepList(m); if (!L[i]) return;
    const rest = L.filter((_, k) => k !== i).map((q) => { const o = {}; for (const k of KEYS) if (q[k] !== undefined) o[k] = q[k]; return o; });
    for (const k of KEYS) if (k !== 'key') delete w[k];
    delete w.more;
    if (!rest.length) { w.on = false; Object.assign(w, { mode: 'plage', from: 1, to: 10, n: 8, log: false, txt: '' }); return; }
    Object.assign(w, rest[0]); if (rest.length > 1) w.more = rest.slice(1);
  };
  /** How many values a parameter takes as long as its number was not written: the more parameters, the fewer (8, 5 × 5,
   *  3 × 3 × 3, 3 × 3 × 3 × 3), or the simulations would be thousands. A file of before says 8 for « not written ». */
  R.autoN = (count) => [8, 8, 5, 3, 3][Math.max(1, Math.min(4, count))];
  R.nOf = (sw, count) => (sw.nu || (sw.n !== undefined && +sw.n !== 8) ? Math.max(2, Math.min(20, Math.round(+sw.n) || 2)) : R.autoN(count || 1));
  R.sweepValues = (sw, count) => {
    if (sw.mode === 'liste') return [...new Set(String(sw.txt).split(';').map((x) => parseFloat(x.replace(',', '.'))).filter(isFinite))].sort((a, b) => a - b).slice(0, 20);
    const n = R.nOf(sw, count), lg = sw.log && sw.from > 0 && sw.to > 0;
    return Array.from({ length: n }, (_, i) => +(lg ? sw.from * Math.pow(sw.to / sw.from, i / (n - 1)) : sw.from + (sw.to - sw.from) * i / (n - 1)).toPrecision(4));
  };
  /** The place of a combination among all of them, and back: the first parameter changes slowest. */
  R.flatIx = (ix, dims) => ix.reduce((a, i, k) => a * dims[k] + i, 0);
  R.ixOf = (k, dims) => { const ix = new Array(dims.length); for (let d = dims.length - 1; d >= 0; d--) { ix[d] = k % dims[d]; k = Math.floor(k / dims[d]); } return ix; };
  R.options = (m, pm) => {
    const num = (s, d) => { const r = BQ.params.evalExpr(s, pm.vals); return r.err || r.v.m || !(r.v.s > 0) ? d : r.v.s; };
    return { tEnd: num(m.sim.tEnd, 10), method: m.sim.method, h: num(m.sim.h, 0.01), dt: num(m.sim.dt || '', 0) };
  };
  /** The parameter that a sweep changes: { L: its line, key: how it is called, at: its value now, in the unit of its
   *  line }. It is one of the diagram or, sw.box being the ids of the boxes that lead to it, the value of a box. */
  R.sweepOf = (run, sw) => {
    const sc = sw.box ? run.flat.scopes.get(sw.box + '/') : { pm: run.gpm }, L = sc && (sc.ask || sc.pm.defs).get(sw.key), v = L && (sc.at && sc.at.has(sw.key) ? { s: sc.at.get(sw.key) * (L.unit ? L.unit.f : 1) } : sc.pm.vals.get(sw.key));          // (on the box of a PID: what is written on it, Ti for instance)
    if (!L || !L.isNum || L.errs.length) return null;
    return { L, key: sw.box ? run.flat.names.get(sw.box + '/') + sw.key : sw.key, at: sw.box && v && !v.m ? v.s / (L.unit ? L.unit.f : 1) : L.numVal };
  };

  R.prepare = (m) => {
    const sub = BQ.sub, pm = BQ.params.build(m.params), opt = R.options(m, pm);
    const p = { m, pm, gpm: pm, opt, errors: [], sys: null, sw: null, sws: null, sims: [], units: null, gunits: null };
    // the boxes opened (js/sub.js): what is computed is a diagram of one level (without boxes: the diagram itself)
    const F = p.flat = sub.flat(m, pm.vals, pm.defs);
    // the units of the signals (js/dims.js): what is found is shown and said, never in the way of the simulation
    if (m.ui.units !== false || m.ui.si) { try { p.units = p.gunits = BQ.dims.infer(F, pm); if (m.ui.units !== false) p.gunits.warns = F.warns.concat(p.gunits.warns); } catch (ex) { p.units = p.gunits = null; } }
    const c = BQ.engine.compile(F, { pm, tEnd: opt.tEnd, units: p.gunits });
    p.errors = sub.errors(F, c.errors); p.loops = c.loops || [];
    if (!c.sys || F.errs.length) return p;
    p.sys = c.sys;
    // the sweep: its parameters that can be read (one that went away, or is written twice, is left out)
    const cfgs = R.sweepList(m), seen = new Set(), sws = [];
    for (const sw of cfgs) {
      const q = R.sweepOf(p, sw), id = (sw.box || '') + '\n' + sw.key;
      if (!q || seen.has(id)) continue;
      seen.add(id); sws.push({ key: q.key, name: sw.key, box: sw.box || '', L: q.L, at: q.at, cfg: sw });
    }
    for (const w of sws) w.vs = R.sweepValues(w.cfg, sws.length);
    const use = sws.filter((w) => w.vs.length >= 2), dims = use.map((w) => w.vs.length), N = dims.reduce((a, n) => a * n, 1);
    p.sims = [{ sys: c.sys }];
    if (use.length) {
      p.sws = use; p.dims = dims; p.count = N;
      if (N > R.MAXRUNS) { p.over = true; return p; }                     // (too many: the diagram alone is computed, and it is said)
      p.sw = use[0];
      const page = use.filter((w) => !w.box), inBox = use.filter((w) => w.box);
      p.sims = Array.from({ length: N }, (_, k) => {
        const ix = R.ixOf(k, dims), vs = ix.map((i, d) => use[d].vs[i]);
        const vals = page.length ? BQ.params.revalue(pm, Object.fromEntries(use.map((w, d) => [w, vs[d]]).filter(([w]) => !w.box).map(([w, v]) => [w.name, v]))) : pm.vals;
        const f = F.boxes ? sub.flat(m, vals, pm.defs, inBox.length ? use.map((w, d) => ({ box: w.box, name: w.name, v: vs[d] })).filter((q) => q.box) : null) : F;
        const cc = f.errs.length ? {} : BQ.engine.compile(f, { pm, vals, tEnd: opt.tEnd, units: p.gunits });
        return { v: vs[0], vs, ix, vals, flat: f, sys: cc.sys || null };
      });
      if (p.sims.some((q) => !q.sys)) p.sims.push({ base: true, sys: c.sys });     // (shown where a value of the sweep cannot be computed)
    }
    return p;
  };

  // what of a block is only how it looks, or how it is looked at
  const LOOKS = ['x', 'y', 'w', 'h', 'flip', 'rot', 'pos', 'name', 'nl', 'view'];
  R.keyOf = (p) => {
    const F = p.flat, m = p.m, sim = Object.assign({}, m.sim), sw = p.sw;
    delete sim.xk;                                                       // (the axis of a sampled signal: k or t)
    const block = (b) => { const o = Object.assign({}, b); for (const k of LOOKS) delete o[k]; delete o._d; delete o._v; if (b.type === 'integ' && b.p.reset) o.name = b.name; return o; };    // (the run says by its name which integrator stopped it)
    // the parameters: their values, and what the units are deduced from (js/dims.js): one without a unit, or that depends on such a one
    const lines = (vals, defs) => [[...vals], [...(defs || [])].map(([n, L]) => [n, L.unit ? 1 : 0, L.guess ? 1 : 0, [...(L.deps || [])], L.isNum ? 1 : L.exprSrc || '', /°C/.test(L.unitSrc || '') ? 1 : 0])];
    const num = (k, v) => (typeof v === 'number' && !isFinite(v) ? String(v) : v instanceof Map ? [...v] : ArrayBuffer.isView(v) ? [...v] : v);
    return JSON.stringify([F.blocks.map(block), F.wires.map((w) => [w.from, w.to]), lines(p.pm.vals, p.pm.defs), [...F.scopes].map(([k, q]) => [k, lines(q.vals, q.defs)]), p.opt, sim, [p.gunits ? 1 : 0, m.ui.si ? 1 : 0], p.sws ? p.sws.map((w) => [w.name, w.box, w.vs]) : 0], num);
  };

  R.compute = (p, tick, each) => {
    const n = p.sims.length, out = [];
    for (let i = 0; i < n; i++) {
      const sys = p.sims[i].sys;
      if (!sys) { out.push({ res: null, sys: null }); continue; }
      const res = BQ.engine.simulate(sys, tick ? Object.assign({ tick: (t, part) => tick((i + t / p.opt.tEnd) / n, i, part) }, p.opt) : p.opt);
      if (res.cut) return null;
      out.push({ res, sys });
      if (each) each(i, out[i]);
    }
    return out;
  };
  if (typeof module !== 'undefined') module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
