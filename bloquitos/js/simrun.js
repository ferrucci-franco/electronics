/* Bloquitos — one simulation of a diagram, without screen: what the app and its worker (js/simworker.js) both do.
 *
 * prepare(m)          the diagram m read, its boxes opened, its units found, its equations compiled: everything but the
 *                     runs. → { pm, opt, flat, gunits, errors, loops, sys, sw, sims }; sims: what there is to run, one
 *                     { v, vals, flat, sys } for each value of a sweep, or the diagram alone. Empty when it cannot run.
 * keyOf(p)            a text that is the same as long as the computation is: where a block stands, its name, a comment in
 *                     the parameters, the signals plotted… are not in it. What is not known to be out of it is in it.
 * compute(p, tick)    the runs, one after the other → [{ res, sys }], or null when tick(part done, 0 … 1) asked to stop.
 */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {}, R = BQ.simrun = {};

  R.sweepValues = (sw) => {
    if (sw.mode === 'liste') return [...new Set(String(sw.txt).split(';').map((x) => parseFloat(x.replace(',', '.'))).filter(isFinite))].sort((a, b) => a - b).slice(0, 20);
    const n = Math.max(2, Math.min(20, Math.round(+sw.n) || 2)), lg = sw.log && sw.from > 0 && sw.to > 0;
    return Array.from({ length: n }, (_, i) => +(lg ? sw.from * Math.pow(sw.to / sw.from, i / (n - 1)) : sw.from + (sw.to - sw.from) * i / (n - 1)).toPrecision(4));
  };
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
    const p = { m, pm, gpm: pm, opt, errors: [], sys: null, sw: null, sims: [], units: null, gunits: null };
    // the boxes opened (js/sub.js): what is computed is a diagram of one level (without boxes: the diagram itself)
    const F = p.flat = sub.flat(m, pm.vals, pm.defs);
    // the units of the signals (js/dims.js): what is found is shown and said, never in the way of the simulation
    if (m.ui.units !== false || m.ui.si) { try { p.units = p.gunits = BQ.dims.infer(F, pm); if (m.ui.units !== false) p.gunits.warns = F.warns.concat(p.gunits.warns); } catch (ex) { p.units = p.gunits = null; } }
    const c = BQ.engine.compile(F, { pm, tEnd: opt.tEnd, units: p.gunits });
    p.errors = sub.errors(F, c.errors); p.loops = c.loops || [];
    if (!c.sys || F.errs.length) return p;
    p.sys = c.sys;
    const sw = m.sweep, q = sw && sw.on ? R.sweepOf(p, sw) : null, vs = q ? R.sweepValues(sw) : [];
    if (vs.length >= 2) {
      p.sw = { key: q.key, name: sw.key, box: sw.box || '', L: q.L, vs, at: q.at };
      p.sims = vs.map((v) => {
        const vals = sw.box ? pm.vals : BQ.params.revalue(pm, { [sw.key]: v }), f = F.boxes ? sub.flat(m, vals, pm.defs, sw.box ? { box: sw.box, name: sw.key, v } : null) : F;
        const cc = f.errs.length ? {} : BQ.engine.compile(f, { pm, vals, tEnd: opt.tEnd, units: p.gunits });
        return { v, vals, flat: f, sys: cc.sys || null };
      });
      if (p.sims.some((q) => !q.sys)) p.sims.push({ base: true, sys: c.sys });     // (shown where a value of the sweep cannot be computed)
    } else p.sims = [{ sys: c.sys }];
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
    return JSON.stringify([F.blocks.map(block), F.wires.map((w) => [w.from, w.to]), lines(p.pm.vals, p.pm.defs), [...F.scopes].map(([k, q]) => [k, lines(q.vals, q.defs)]), p.opt, sim, [p.gunits ? 1 : 0, m.ui.si ? 1 : 0], sw ? [sw.name, sw.box, sw.vs] : 0], num);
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
