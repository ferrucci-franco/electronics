/* Engine: compilation of a diagram into a system of equations, integration with events, linearization.
 *
 * compile(model, o) -> { sys, errors, pm }
 *   Every integrator output (and every state of an « Équations d'état » block) is a state; the other blocks
 *   are algebraic and are evaluated in topological order. A cycle without an integrator is an algebraic
 *   loop: an error that names its blocks. An input left unconnected is an error too.
 * simulate(sys, o) -> { t, Y, events, stats, error, warnings }
 *   Event loop (cahier §11.2), ready for sampled blocks (§11.3):
 *   - time events, known in advance (edges of the sources; later, sampling instants k·Ts): the step is cut to
 *     end exactly on them. Between two time events every source is smooth; c.t is kept strictly inside the
 *     current interval so that a source never reads the wrong side of a jump;
 *   - state events: sign changes of the switching functions (saturation, relay, friction, abs, min, max,
 *     comparisons…), located by bisection on the continuous extension of the step; the step ends there, the
 *     event is processed (mode change, reset) and the integrator starts again. They are watched inside the step too,
 *     not only at its two ends: a signal may cross zero and come back (see stepEvents);
 *   - two points are recorded at each event (before and after) to draw a vertical jump.
 *   What happens between two points is not sampled but bounded (js/ranges.js): crossings and short pulses are found wherever
 *   they are. What could not be proved, or cannot be followed with a fixed step, is said in res.warnings: the run goes to its end.
 *   Methods: 'auto' (Dormand–Prince 5(4), adaptive), 'rk4' and 'euler' (fixed step h). */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !BQ.blocks) { require('./blocks.js'); require('./eig.js'); }
  if (typeof require !== 'undefined' && !BQ.dims) require('./dims.js');
  const E = BQ.expr;

  // ---------------------------------------------------------------------------------------------------
  // Compilation
  // ---------------------------------------------------------------------------------------------------
  function compile(model, o) {
    o = o || {};
    const errors = [];
    const pm = o.pm || BQ.params.build(model.params || '');
    const VALS = o.vals || pm.vals;
    // every signal is in SI: what a number written in a block is multiplied by (js/dims.js; 1 in a diagram from before)
    const units = BQ.dims.isSI(model) ? (o.units && o.units.si ? o.units : BQ.dims.infer(model, pm)) : null;
    const blocks = model.blocks, byId = new Map(blocks.map((b) => [b.id, b]));
    const DEFS = BQ.blocks.DEFS;
    // signals: one per block output
    const sig = [], outIdx = new Map();
    for (const b of blocks) {
      const no = DEFS[b.type].nout(b), a = [];
      for (let k = 0; k < no; k++) { a.push(sig.length); sig.push({ block: b.id, k }); }
      outIdx.set(b.id, a);
    }
    const inSrc = new Map();                       // 'block:i' -> [source block id, output k]
    for (const w of model.wires) inSrc.set(w.to[0] + ':' + w.to[1], w.from);
    const hiddenSig = [];
    const x0 = [], d0 = [], zcs = [], asked = [], known = [], drives = [], unsure = [], tevs = [], states = [], integState = new Map();
    // sampled blocks: one period Ts for the whole diagram (asked by the blocks that need it)
    const smps = [], hists = [], keeps = [], flags = { tevNew: false };      // tevNew: a block has just planned a new instant where to stop
    let Ts = 0, tsAsked = false, hcap = Infinity, hstep = Infinity;
    const tEndC = o.tEnd || (model.sim && +model.sim.tEnd) || 10;
    const askTs = (blockId) => {
      if (tsAsked) return Ts;
      tsAsked = true;
      const r = BQ.params.evalExpr(String(model.sim && model.sim.Ts != null && String(model.sim.Ts).trim() !== '' ? model.sim.Ts : '0.1'), VALS);
      const v = r.err || r.v.m ? NaN : r.v.s;
      if (!(v > 0) || !isFinite(v)) { errors.push({ block: blockId, code: 'tsbad', args: [], sim: 'Ts' }); return 0; }
      if (tEndC / v > 200000) { errors.push({ block: blockId, code: 'tsmany', args: [], sim: 'Ts' }); return 0; }
      Ts = v;
      tevs.push((t) => (Math.floor(t / Ts + 1e-9) + 1) * Ts);
      return Ts;
    };
    // the builders keep the signal array in a constant: it exists before they run, with room for the hidden
    // signals they ask for (the states of the « Équations d'état » blocks)
    const y = new Float64Array(sig.length + 32 * blocks.length + 64);
    let nh = 0;
    const c = { t: 0, x: null, d: null, tlo: 0, thi: Infinity };
    // What is known of a signal over a whole stretch of time, and not only where it is read (js/ranges.js). Each block gives
    // for its outputs a closure that reads its inputs by cx.u, with its range (node.rng). A state has the range of the polynomial
    // of the step just made (poly: its start, its length, 5 coefficients for each state); a block without a range (the
    // weather) leaves without one all that reads it, which is then looked at in a few points, as well as can be.
    const poly = { t: 0, h: 1, a: null }, ANY = BQ.ranges.INF4, rngMemo = new Map(), valMemo = new Map(), STATE = new Set([-1]);
    c.stamp = 0;
    const provider = (idx) => { const n = nodeOf.get(sig[idx].block); return (n.rng && n.rng[sig[idx].k]) || null; };
    const rangeOf = (idx) => {
      let m = rngMemo.get(idx);
      if (!m) {
        const g = provider(idx), L = nodeOf.get(sig[idx].block).loop, R = new Float64Array(4), f = L ? L.rg && ((a, b) => L.rg.of(idx, a, b)) : g && g.iv;
        let la = NaN, lb = NaN, ls = -1;                             // (read by several blocks: computed once)
        m = f ? (a, b) => { if (a !== la || b !== lb || ls !== c.stamp) { R.set(f(a, b)); la = a; lb = b; ls = c.stamp; } return R; } : () => ANY;
        rngMemo.set(idx, m);
      }
      return m;
    };
    // While the range of a loop is being computed (loopRange, below), its blocks read each other there, and not by rangeOf. still: with
    // respect to one of its unknowns, so that nothing else moves; still 2: at the point c and not over a stretch of time.
    const now = { loop: null, still: 0 }, atRest = (R, lo, hi) => { R[0] = lo; R[1] = hi; R[2] = R[3] = 0; return R; };
    const readBy = () => {
      const S = new Float64Array(4);
      return (q, a, b) => {
        const L = nodeOf.get(sig[q].block).loop, was = now.still, by = now.loop;
        if (L && by === L) return L.rg.part(q, a, b);
        if (!was) return rangeOf(q)(a, b);
        if (was === 2) return atRest(S, y[q], y[q]);
        now.still = 0; now.loop = null;
        const R = rangeOf(q)(a, b);
        now.still = was; now.loop = by;
        return atRest(S, R[0], R[1]);
      };
    };
    // the signal idx as it stands from a to b: that of a block upstream, where a switch or a limit only lets it through
    const whoIs = (idx, a, b) => { const g = nodeOf.get(sig[idx].block).loop ? null : provider(idx), w = g && g.who ? g.who(a, b) : null; return w == null ? idx : w; };
    const valueOf = (idx, cc) => {
      let m = valMemo.get(idx);
      if (!m) { const g = provider(idx); let lt = NaN, lv = 0; m = (q) => { if (q.t !== lt) { lv = g(q); lt = q.t; } return lv; }; valMemo.set(idx, m); }
      return m(cc);
    };
    /** Does `test` hold for a closure and for all those upstream that it reads (all), or for one of them? start: what is supposed of the
     *  signals until the contrary is found, round after round. It is what is left of those that turn round through a delay or a loop. */
    const upstream = (test, all, start) => {
      let val = null;
      const of = (f) => { if (test(f) !== all) return !all; if (f.deps) for (const q of f.deps) if (q >= 0 && val[q] !== all) return !all; return all; };
      return (f) => {
        if (!val) {
          val = sig.map(() => start);
          for (let more = true; more;) { more = false; for (let q = 0; q < sig.length; q++) if (val[q] === start) { const g = provider(q), L = nodeOf.get(sig[q].block).loop, v = g && !(L && !L.rg) ? of(g) : false; if (v !== val[q]) { val[q] = v; more = true; } } }
        }
        return of(f);
      };
    };
    const ranged = upstream((f) => !!f.iv, true, true), timed = upstream((f) => !!f.iv && !(f.deps && f.deps.has(-1)), true, false), bends = upstream((f) => !!f.bend, false, false);
    const rates = new Map();                                            // state → what its derivative is, as a closure
    const stateOf = (i) => {
      const R = new Float64Array(4);
      return Object.assign((q) => q.x[i], { deps: STATE, dd: () => { if (!rates.has(i)) throw { code: 'dernot' }; return rates.get(i); }, iv: (ta, tb) => {
        if (now.still === 2) return atRest(R, c.x[i], c.x[i]);
        if (!poly.a) return ANY;                                   // (no step has been made yet)
        BQ.ranges.poly4(R, poly.a, 5 * i, ((ta + tb) / 2 - poly.t) / poly.h, (tb - ta) / 2 / poly.h, poly.h);
        return now.still ? atRest(R, R[0], R[1]) : R;
      } });
    };
    const diffOf = (q) => { const g = provider(q); if (!g || !g.dd || nodeOf.get(sig[q].block).loop) throw { code: 'dernot' }; return g.dd(); };
    const clock = BQ.ranges.TIME(), rest4 = new Float64Array(4);
    const nodes = [], nodeOf = new Map(), rests = new Map();             // rests: what an integrator does once its resets have become very small
    for (const b of blocks) {
      const vals = b._v || VALS;                       // (a block taken out of a box has the parameters of its box: js/sub.js)
      const def = DEFS[b.type];
      const node = { b, ins: [], out: null, der: null, init: null, direct: false, mode: null, dif: null, nodif: null, exact: null, pc: false, alg: false, smp: null, deps: null, rng: null };
      const ni = def.nin(b);
      for (let i = 0; i < ni; i++) {
        const s = inSrc.get(b.id + ':' + i);
        if (!s || !byId.has(s[0]) || outIdx.get(s[0])[s[1]] == null) { errors.push({ block: b.id, code: 'unconnected', args: [i], port: i }); node.ins.push(-1); }
        else node.ins.push(outIdx.get(s[0])[s[1]]);
      }
      nodes.push(node); nodeOf.set(b.id, node);
      if (node.ins.includes(-1)) continue;
      const cx = {
        y, c, vals, tEnd: tEndC,
        // an input, a state, an output that only changes at an event, as closures that have their range
        u: (i) => { const q = node.ins[i], read = readBy(); return Object.assign((z) => (z.scan ? valueOf(q, z) : y[q]), { deps: new Set([q]), iv: (ta, tb) => read(q, ta, tb), who: (ta, tb) => whoIs(q, ta, tb), dd: () => diffOf(q) }); },
        st: (i) => stateOf(i), held: (k) => { const q = outIdx.get(b.id)[k], R = new Float64Array(4); return Object.assign(() => y[q], { deps: STATE, dd: () => null, iv: () => { R[0] = R[1] = y[q]; return R; } }); },
        // what the derivative of the state i follows: a short pulse in it must not be stepped over
        rate: (f, i) => { rates.set(i, f); },
        drive: (f, i) => { rates.set(i, f); const q = f.deps && f.deps.size === 1 ? [...f.deps][0] : -1; drives.push({ f, i, block: q >= 0 ? sig[q].block : b.id }); },          // (block: the one to name, whose signal it is)
        unsure: () => { unsure.push(b.id); },
        Ts: () => askTs(b.id), smp: (q) => { node.smp = q; },
        // a block that reads the past of a signal: hist(c, t) is called at every point the solver keeps, in the
        // order of time; hcap(v): no step longer than v (what is read must already be known)
        hist: (f) => { hists.push(f); },
        // a block whose output depends on its own past: at the same points, what it remembers — once those of hist have read
        // the step that ends there, with the memory it was made with
        keep: (f) => { keeps.push(f); },
        // an input at another instant than now. timed: it depends on the time alone, and is known at any of them; ranged: see rangeOf
        past: (i) => { const q = node.ins[i], f = { iv: () => ANY, deps: new Set([q]) }, z = { t: 0, scan: true }; return { q, deps: f.deps, timed: () => timed(f), ranged: () => ranged(f), at: (t) => { z.t = t; return valueOf(q, z); }, range: (ta, tb) => rangeOf(q)(ta, tb) }; }, hcap: (v) => { if (v > 0 && v < hcap) hcap = v; },
        // hstep(v): no step longer than v either, for a source that changes by itself faster than the solver would
        // look (the weather) — nothing is delayed: the eigenvalues still describe the system
        hstep: (v) => { if (v > 0 && v < hstep) hstep = v; }, tevNew: () => { flags.tevNew = true; },
        inp: (i) => node.ins[i], outp: (k) => outIdx.get(b.id)[k],
        srcBlock: (i) => { const s = inSrc.get(b.id + ':' + i); return s ? byId.get(s[0]) : null; },
        err: (code, args, param, pos) => errors.push({ block: b.id, code, args: args || [], param, pos }),
        P: (key) => {
          const r = BQ.params.evalExpr(b.p[key], vals);
          if (r.err) { errors.push({ block: b.id, param: key, code: r.err.code, args: r.err.args }); return NaN; }
          if (r.v.m) { errors.push({ block: b.id, param: key, code: 'needscalar', args: [] }); return NaN; }
          return r.v.s * cx.sc(key, r.ast);
        },
        si: !!units, sc: (key, ast) => (units ? units.scale(b.id, key, ast) : 1),
        state: (v, name) => { x0.push(v); states.push({ block: b.id, name, idx: x0.length - 1 }); return x0.length - 1; },
        disc: (v) => { d0.push(v); return d0.length - 1; },
        hidden: (name, unit) => { const idx = sig.length + nh++; hiddenSig.push({ block: b.id, name, unit, idx }); return idx; },
        integ: (xi) => integState.set(b.id, xi),
        integOf: (id) => (integState.has(id) ? integState.get(id) : -1),
        time: Object.assign((z) => z.t, { iv: (ta, tb) => (now.still ? atRest(rest4, ta, tb) : clock(ta, tb)), dd: () => BQ.ranges.K(1) }),
        // a switching function; port: the only input it reads (by default, all those of the block)
        zc: (g, dir, h, port) => { asked.push({ g, dir: dir || 0, h: h || null, block: b.id, port: port == null ? -1 : port }); },
        rest: (f) => rests.set(b.id, f),
        timed: (f) => timed(f),                                           // (once every block is built: in `dif`)
        tev: (next) => tevs.push(next),
        fn: (src, vars, key, collect) => {
          try {
            let ast = E.parse(String(src));
            { const f = cx.sc(key, ast); if (f !== 1) ast = { k: 'bin', op: '*', a: ast, b: { k: 'num', v: f, s: ast.s, e: ast.e }, s: ast.s, e: ast.e }; }
            return E.compile(ast, (name, n) => {
              if (name in vars) return vars[name];
              const v = vals.get(name);
              if (!v) throw { code: E.nameErr(name, 'undef'), args: [name], s: n.s, e: n.e };
              if (v.m) throw { code: 'needscalar', args: [name], s: n.s, e: n.e };
              return v.s;
            }, { zc: collect || ((g) => cx.zc(g)) });
          } catch (ex) { errors.push({ block: b.id, param: key, code: ex.code || 'syntax', args: ex.args || [], pos: { s: ex.s, e: ex.e } }); return Object.assign(() => NaN, { bad: true }); }
        },
      };
      let r = null;
      try { r = def.sim(b, cx); } catch (ex) { errors.push({ block: b.id, code: ex.code || 'internal', args: ex.args || [String(ex && ex.message || ex)] }); }
      if (r) { node.out = r.out; node.der = r.der || null; node.init = r.init || null; node.direct = !!r.direct; node.mode = r.mode || null; node.dif = r.dif || null; node.nodif = r.nodif || null; node.exact = r.exact || null; node.pc = !!r.pc; node.alg = !!r.alg; node.mem = !!r.mem; node.rng = r.rng || null; }
    }
    // exact derivatives: each « d/dt » block asks the block upstream for the derivative of its signal, which asks
    // its own inputs in turn (chain rule) until a block that knows it outright (an integrator, a source)
    {
      const memo = new Map(), busy = new Set();
      const diff = (idx) => {
        if (memo.has(idx)) return memo.get(idx);
        const n = nodeOf.get(sig[idx].block);
        if (busy.has(idx)) throw { code: 'derloop', blocks: [n.b.id] };
        busy.add(idx);
        let r;
        try {
          if (!n.dif) throw { code: n.nodif || 'dernot' };
          r = n.dif(sig[idx].k, (i) => diff(n.ins[i]));
        } catch (ex) { busy.delete(idx); if (ex && ex.code && !ex.blocks) ex.blocks = [n.b.id]; throw ex; }
        busy.delete(idx); memo.set(idx, r);
        return r;
      };
      for (const n of nodes) {
        if (!n.exact || n.ins.includes(-1)) continue;
        try {
          const d = diff(n.exact.i), q = n.exact.i, oi = n.exact.o, R = new Float64Array(4); n.out = (c) => { y[oi] = d.f(c); };
          // its range: that of the same derivative (which has its own derivative); failing that, what the range of the signal says of its slope
          let g; try { g = diffOf(q) || BQ.ranges.K(0); } catch (ex) { g = null; }
          n.rng = [g && g.iv ? g : Object.assign(() => y[oi], { deps: new Set([-1, q]), bend: true, iv: (a, b) => { const V = rangeOf(q)(a, b); R[0] = V[2]; R[1] = V[3]; R[2] = a < b || !(V[2] === V[3]) ? -Infinity : 0; R[3] = -R[2]; return R; } })]; n.deps = [...new Set(d.deps)].map((q) => sig[q].block); }
        catch (ex) { if (!ex || !ex.code) throw ex; errors.push({ block: n.b.id, code: ex.code, args: [], via: (ex.blocks || [])[0] || null }); }      // (via: the block that cannot be derived — named in the message, not marked as wrong)
      }
    }
    // Order of evaluation, on the direct-feedthrough edges (a block that reads its input to give its output).
    // Blocks that read one another at the same instant form an algebraic loop: they are grouped (strongly
    // connected components). A loop of continuous blocks is solved at each evaluation (see loopSolver); a loop
    // with a block whose output jumps, a sampled block or an exact derivative is refused. Either way the loop is
    // described whole — its blocks in the order of the signal and the wires that close it — so that the
    // diagram can show it.
    const order = [], loops = [];
    const wireTo = new Map(model.wires.map((w) => [w.to[0] + ':' + w.to[1], w]));
    /** What a block reads at the same instant: { n: the block read, q: the signal (or -1), w: the wire | dep: block id } */
    const readsOf = new Map();
    for (const n of nodes) {
      const r = [];
      if (n.direct) {
        const ni = DEFS[n.b.type].nin(n.b);
        for (let i = 0; i < ni; i++) { const w = wireTo.get(n.b.id + ':' + i); if (w && nodeOf.has(w.from[0])) r.push({ n: nodeOf.get(w.from[0]), q: n.ins[i], w }); }
      }
      if (n.deps) for (const id of n.deps) if (nodeOf.has(id)) r.push({ n: nodeOf.get(id), q: -1, dep: id });      // what an exact derivative reads
      readsOf.set(n, r);
    }
    /** The wires by which the output of block `from` reaches block `to` (shortest way, backwards from `to`): what an
     *  exact derivative reads is not always its own input, but a signal further up the chain it derives. */
    const wayBack = (from, to) => {
      const prev = new Map([[to, null]]), q = [to];
      for (let h = 0; h < q.length; h++) {
        const id = q[h], b = byId.get(id); if (!b) continue;
        const ni = DEFS[b.type].nin(b);
        for (let i = 0; i < ni; i++) {
          const w = wireTo.get(id + ':' + i);
          if (!w || prev.has(w.from[0])) continue;
          prev.set(w.from[0], w);
          if (w.from[0] === from) { const ws = []; for (let x = w; x; x = prev.get(x.to[0])) ws.push(x); return ws; }       // (in the order of the signal: from → … → to)
          q.push(w.from[0]);
        }
      }
      return [];
    };
    /** Strongly connected components of the blocks of `set` (Tarjan), each given after those it reads. */
    const components = (list, set) => {
      const idx = new Map(), low = new Map(), on = new Set(), st = [], out = [];
      let k = 0;
      const go = (n) => {
        idx.set(n, k); low.set(n, k); k++; st.push(n); on.add(n);
        for (const r of readsOf.get(n)) {
          if (!set.has(r.n)) continue;
          if (!idx.has(r.n)) { go(r.n); if (low.get(r.n) < low.get(n)) low.set(n, low.get(r.n)); }
          else if (on.has(r.n) && idx.get(r.n) < low.get(n)) low.set(n, idx.get(r.n));
        }
        if (low.get(n) === idx.get(n)) { const comp = []; let m; do { m = st.pop(); on.delete(m); comp.push(m); } while (m !== n); out.push(comp); }
      };
      for (const n of list) if (!idx.has(n)) go(n);
      return out;
    };
    const cyclic = (comp) => comp.length > 1 || readsOf.get(comp[0]).some((r) => r.n === comp[0]);
    /** A loop as shown on the diagram: every block of the component, walked the way the signal goes, and every
     *  wire by which one of them reads another (in a component, each such wire is on a loop). */
    const describe = (comp) => {
      const set = new Set(comp), inOrder = nodes.filter((n) => set.has(n));
      const next = new Map(inOrder.map((n) => [n, []]));                        // block → those that read it, with the wires in between
      for (const n of inOrder) for (const r of readsOf.get(n)) if (set.has(r.n)) next.get(r.n).push({ to: n, ws: r.w ? [r.w] : wayBack(r.dep, n.b.id) });
      const bl = [], ws = [], seen = new Set();
      const walk = (n) => {
        seen.add(n); bl.push(n.b.id);
        for (const e of next.get(n)) for (const w of e.ws) { if (!ws.includes(w)) ws.push(w); if (w.to[0] !== e.to.b.id && !bl.includes(w.to[0])) bl.push(w.to[0]); }
        for (const e of next.get(n)) if (!seen.has(e.to)) walk(e.to);
      };
      walk(inOrder[0]);
      // the wires in the order of the blocks they leave
      const rank = new Map(bl.map((id, k) => [id, k]));
      ws.sort((p, q) => rank.get(p.from[0]) - rank.get(q.from[0]));
      return { blocks: bl, wires: ws.map((w) => ({ from: w.from.slice(), to: w.to.slice() })) };
    };
    /** The signals to guess in a loop that is solved: blocks are taken out, the one read and reading most first,
     *  until nothing turns round any more; the outputs of those blocks that the loop reads are the unknowns. */
    const tearOf = (comp) => {
      const set = new Set(comp), torn = new Set();
      for (;;) {
        const cs = components(nodes.filter((n) => set.has(n)), set).filter(cyclic);
        if (!cs.length) break;
        for (const cc of cs) {
          const s2 = new Set(cc);
          let best = null, bv = -1;
          for (const n of nodes) {
            if (!s2.has(n)) continue;
            const nin = readsOf.get(n).filter((r) => s2.has(r.n)).length, nout = cc.reduce((a, m) => a + readsOf.get(m).filter((r) => r.n === n).length, 0);
            if (nin * nout > bv) { bv = nin * nout; best = n; }
          }
          torn.add(best); set.delete(best);
        }
      }
      // evaluation order inside the loop: each block after those it reads, the torn ones being taken as known
      const ord = [], done = new Set(), cset = new Set(comp);
      const put = (n) => { if (done.has(n)) return; done.add(n); for (const r of readsOf.get(n)) if (cset.has(r.n) && !torn.has(r.n)) put(r.n); ord.push(n); };
      for (const n of nodes) if (cset.has(n)) put(n);
      const zs = [];
      for (const n of ord) for (const r of readsOf.get(n)) if (torn.has(r.n) && r.q >= 0 && !zs.includes(r.q)) zs.push(r.q);
      return { ord, zs };
    };
    for (const comp of components(nodes, new Set(nodes))) {
      if (!cyclic(comp)) { order.push(comp[0]); continue; }
      const d = describe(comp);
      // what cannot be in a loop that is solved: an output that jumps, a block that changes only at k·Ts, an exact derivative
      const inComp = nodes.filter((n) => comp.includes(n));
      const bad = inComp.find((n) => n.exact) || inComp.find((n) => n.smp || n.nodif === 'derdisc') || inComp.find((n) => n.mode || n.mem || n.nodif === 'derjump');
      if (bad) { errors.push({ block: d.blocks[0], code: 'algloop', why: bad.exact ? 'der' : bad.smp || bad.nodif === 'derdisc' ? 'smp' : bad.mem ? 'mem' : 'jump', via: bad.b.id, args: [], blocks: d.blocks, wires: d.wires }); for (const n of inComp) order.push(n); continue; }
      const tr = tearOf(comp);
      const L = { k: loops.length, blocks: d.blocks, wires: d.wires, nodes: tr.ord, zs: tr.zs, fail: null, failed: false, solve: null };
      loops.push(L);
      for (const n of tr.ord) { n.loop = L; order.push(n); }
      if (L.zs.length <= 6 && L.zs.every((q) => q >= 0) && tr.ord.every((n) => outIdx.get(n.b.id).every((q) => provider(q) && provider(q).iv))) L.rg = loopRange(L, { c, y, now, closure: provider });
      L.affine = !!L.rg && !tr.ord.some((n) => n.rng.some((f) => f.bend));           // (sums and gains: one solution or none is the same for all its values)
    }
    // A switching function that depends on nothing but the time, whatever the blocks between the source and it, is known in
    // advance: the instants where it switches are time events. (One that acts when it switches, a reset, stays with the others.)
    if (!errors.length) for (const q of asked) {
      const f = q.g.raw || q.g;
      if (!q.h && timed(f)) {
        const ts = BQ.blocks.scanEvents([f], tEndC);
        if (ts.many && !f.deps) errors.push({ block: q.block, code: 'fxfast', args: [] });
        if (!ts.sure && !ts.many && !f.slope) unsure.push(q.block);
        if (!ts.many) {
          // (behind a condition that does not hold there, nothing switches)
          const z = { t: 0, scan: true }, at = (t) => { z.t = t; return q.g(z); }, L = f === q.g || !f.deps ? ts : ts.filter((t) => at(t - 1e-12 * tEndC) !== 0 || at(t + 1e-12 * tEndC) !== 0);
          if (L.length) { tevs.push((t) => BQ.ranges.after(L, t)); if (f.deps) known.push({ block: q.block, ts: L }); }
          continue;
        }
      }
      const from = q.port >= 0 ? nodeOf.get(q.block).ins[q.port] : -1;
      zcs.push(Object.assign(q, { iv: ranged(f) && !f.slope ? f.iv : null, says: from >= 0 ? sig[from].block : q.block }));
    }
    if (!blocks.length) errors.push({ block: null, code: 'empty', args: [] });
    // (the loops that would be solved are given even when something else prevents the simulation: the diagram can show them)
    if (errors.length) return { sys: null, errors, pm, loops: loops.map((L) => ({ k: L.k, blocks: L.blocks, wires: L.wires, unknowns: L.zs.length })) };

    // names and units of the signals
    const signals = sig.map((s, idx) => {
      const b = byId.get(s.block), def = DEFS[b.type];
      const outs = def.outs ? def.outs(b) : null;
      const name = outs && def.nout(b) > 0 && (b.type === 'ss') ? outs[s.k] : (b.name || '');
      return { idx, block: s.block, k: s.k, name, unit: b.unit || '', hidden: false, disc: false };
    });
    // signals that change only at the sampling instants (drawn as stairs): the outputs of the sampled blocks, and
    // of the memoryless blocks fed only by such signals
    for (const n of order) {
      const pc = n.pc || (n.alg && n.ins.length > 0 && n.ins.every((q) => q >= 0 && signals[q].disc));
      if (pc) for (const q of outIdx.get(n.b.id)) signals[q].disc = true;
    }
    for (const h of hiddenSig) signals.push({ idx: h.idx, block: h.block, k: -1, name: h.name, unit: h.unit, hidden: true });
    const algStats = { solves: 0, iters: 0 };
    for (const L of loops) {
      const fs = L.nodes.filter((n) => n.out).map((n) => n.out), solve = loopSolver(fs, L.zs, y, L, algStats), all = [...new Set(L.nodes.flatMap((n) => n.ins.concat(outIdx.get(n.b.id))))].filter((q) => q >= 0);
      const kept = new Float64Array(L.zs.length);
      // An unknown that is nothing next to what turns round with it is what the rounding has left of a zero: it is given as zero if that is a
      // solution too. Its sign, now one and now the other, would be taken for a signal that crosses a threshold again and again.
      L.solve = (c) => {
        solve(c);
        if (L.fail) return;
        let top = 0, dust = false;
        for (const q of all) { const v = Math.abs(y[q]); if (v > top) top = v; }
        for (const q of L.zs) { const v = Math.abs(y[q]); if (v > 0 && v < 1e-9 * top) dust = true; }
        if (!dust) return;
        L.zs.forEach((q, i) => { kept[i] = y[q]; if (Math.abs(y[q]) < 1e-9 * top) y[q] = 0; });
        const want = L.zs.map((q) => y[q]);
        for (const f of fs) f(c);
        if (L.zs.every((q, i) => Math.abs(y[q] - want[i]) <= 4e-16 * top)) { L.zs.forEach((q, i) => { y[q] = want[i]; }); return; }
        L.zs.forEach((q, i) => { y[q] = kept[i]; });
        for (const f of fs) f(c);
      };
    }
    const outs = [];
    for (const n of order) { if (!n.loop) { if (n.out) outs.push(n.out); } else if (n.loop.nodes[0] === n) outs.push(n.loop.solve); }
    const ders = nodes.filter((n) => n.der).map((n) => n.der), inits = nodes.filter((n) => n.init).map((n) => n.init);
    const shifts = nodes.filter((n) => n.smp && n.smp.shift).map((n) => n.smp.shift), holds = order.filter((n) => n.smp && n.smp.hold).map((n) => n.smp.hold), grabs = nodes.filter((n) => n.smp && n.smp.grab).map((n) => n.smp.grab);
    /** The blocks upstream of a block: of its input `port`, or of all of them and itself (-1). */
    const upOf = (() => {
      const memo = new Map();
      return (id, port) => {
        const key = id + ':' + port;
        if (memo.has(key)) return memo.get(key);
        const nin = (q) => (byId.has(q) ? DEFS[byId.get(q).type].nin(byId.get(q)) : 0);
        const up = new Set(), todo = port >= 0 ? [wireTo.get(key)] : Array.from({ length: nin(id) }, (_, i) => wireTo.get(id + ':' + i));
        while (todo.length) { const w = todo.pop(), a = w && w.from[0]; if (!w || up.has(a)) continue; up.add(a); for (let i = 0, ni = nin(a); i < ni; i++) todo.push(wireTo.get(a + ':' + i)); }
        if (port < 0) up.add(id);
        memo.set(key, up);
        return up;
      };
    })();
    // the integrators that an event resets → the blocks upstream of the signal that triggers it
    const trig = new Map();
    for (const { b } of nodes) if (b.type === 'integ' && b.p.reset) trig.set(b.id, upOf(b.id, 1));
    // the switching functions: does one depend on a state (it is then known to the precision of the integration) or
    // on the sources alone (exo: known exactly)? sc: the signals it reads, that give the scale of a rounding error
    const moves = (id) => { const n = nodeOf.get(id); return !!n.der || n.b.type === 'tdelay'; };
    for (const z of zcs) {
      const n = nodeOf.get(z.block), up = upOf(z.block, z.port);
      z.exo = ![...up].some(moves);
      z.sc = z.port >= 0 ? [n.ins[z.port]] : [...new Set(n.ins.concat(outIdx.get(z.block)))];
    }
    const sys = {
      nx: x0.length, x0: Float64Array.from(x0), d0: d0.slice(), ny: sig.length + nh, y, c, signals, states, zcs, order: order.map((n) => n.b.id),
      modes: nodes.filter((n) => n.mode).map((n) => ({ block: n.b.id, f: n.mode })),
      // (two blocks may give the same instant with another last digit: one event)
      nextTev: (t) => { let m = Infinity, e = Infinity; for (const f of tevs) { const v = f(t); if (v < m) m = v; } for (const f of tevs) { const v = f(t); if (v > m && v - m <= 1e-15 * v) e = e < Infinity ? Math.max(e, v) : v; } return e < Infinity ? e : m; },
      /** outputs of every block at time t for the states x (discrete states as they are in c.d) */
      evalOut: (t, x) => {
        // (never less than a few times the last digit of t: a short pulse late in the run has its two sides too)
        const span = c.thi - c.tlo, dl = Math.min(span / 4, Math.max(1e-10 * (span < 1 ? span : 1), 1e-15 * (c.thi < Infinity ? c.thi : c.tlo)));
        c.t = t <= c.tlo + dl ? c.tlo + dl : t >= c.thi - dl ? c.thi - dl : t;
        c.x = x;
        for (let i = 0; i < outs.length; i++) outs[i](c);
      },
      rhs: (t, x, dx) => { sys.evalOut(t, x); for (let i = 0; i < ders.length; i++) ders[i](c, dx); },
      init: () => { for (const f of inits) f(c); },
      hcap, hstep, hists: hists.concat(keeps), flags, trig, rests, poly, unsure, rangeOf,
      // the blocks that switch at an instant known in advance
      switched: (t) => known.filter((k) => BQ.ranges.after(k.ts, t * (1 - 1e-14)) <= t * (1 + 1e-14)).map((k) => k.block),
      drives: drives.filter((d) => bends(d.f) && ranged(d.f)),
      loops: loops.map((L) => ({ k: L.k, blocks: L.blocks, wires: L.wires, unknowns: L.zs.length, state: L })), algStats,
      Ts, sampled: Ts > 0 && shifts.length + holds.length + grabs.length > 0,
      allDisc: x0.length === 0 && signals.every((q) => q.disc),      // nothing changes between two sampling instants
      /** A sampling instant k·Ts. 1) the delays and the noises take their new value (nothing is read); 2) the
       *  holds read their input, in the order of the diagram; 3) the delays read theirs, for the next instant.
       *  At t = 0 there is nothing to shift: the initial values are the outputs. */
      sample: (t, x, first) => {
        // read at the instant itself (it opens the current interval, so the sources are already on their new side)
        const ev = () => { c.t = t; c.x = x; for (let i = 0; i < outs.length; i++) outs[i](c); };
        if (!first) { ev(); for (const f of shifts) f(c); }
        for (const f of holds) { ev(); f(c); }
        ev();
        for (const f of grabs) f(c);
      },
    };
    return { sys, errors, pm, loops: sys.loops };
  }

  // ---------------------------------------------------------------------------------------------------
  // Algebraic loops
  // ---------------------------------------------------------------------------------------------------
  /** One function that gives the outputs of the blocks of a loop. fs: their output functions, in an order
   *  where each block comes after those it reads, the unknowns zi (signals of y) being taken as known. The
   *  unknowns z are such that F(z) = z, F being « put z in y, run the blocks, read the same signals back »:
   *  the residual is g(z) = F(z) − z. Started from the values of the last evaluation.
   *  - One unknown (the usual case): Newton with the slope taken by difference, until the residual is small or
   *    changes sign; from then on the solution is caught between two values and false position, with a
   *    bisection every third time, closes in on it. A corner (a saturation) is no obstacle, and a loop of sums
   *    and gains comes out at the first iteration.
   *  - Several unknowns: Newton with the Jacobian by differences, the step halved as long as the residual does
   *    not go down; if that fails, once more with the differences taken on the other side.
   *  A residual of zero does not say that the solution is the only one (y = y holds for any y). When no slope was needed
   *  to find it, L.only is false and the solver of the simulation asks L.free (see freeLoop), at the points it keeps.
   *  No solution found: the signals are left without value and L.fail says why ('sing': the slope of g is
   *  zero, as in y = u + y; 'conv': the residual does not go to zero — no solution, or the blocks jump). */
  function loopSolver(fs, zi, y, L, stats) {
    const m = zi.length, nf = fs.length;
    const z = new Float64Array(m), zt = new Float64Array(m), F0 = new Float64Array(m), Ft = new Float64Array(m), dz = new Float64Array(m);
    const J = Array.from({ length: m }, () => new Float64Array(m + 1));
    const evalAt = (c, zz, out) => { for (let i = 0; i < m; i++) y[zi[i]] = zz[i]; for (let i = 0; i < nf; i++) fs[i](c); for (let i = 0; i < m; i++) out[i] = y[zi[i]]; };
    const give = (c, why) => { L.fail = why; L.failed = true; L.why = why; for (let i = 0; i < m; i++) zt[i] = NaN; evalAt(c, zt, Ft); for (let i = 0; i < m; i++) y[zi[i]] = NaN; };
    const relOf = (it) => (it < 2 ? 1e-3 : it < 4 ? 1e-5 : 1e-7);      // a wide difference first: exact for sums and gains whatever the rounding; narrower if the iterations go on (a curve, a corner)
    if (m === 1) {
      const q = zi[0];
      const G = (c, v) => { y[q] = v; for (let i = 0; i < nf; i++) fs[i](c); return y[q] - v; };      // (leaves in y the outputs of the blocks for this value)
      const T = (v) => 1e-12 * (1 + Math.abs(v));
      // A small residual does not say that the value is right: where the slope sl of the residual is small too (a gain next to 1),
      // the solution is still ga/sl away. Then Newton goes on, as long as the residual goes down.
      let slope = 0;
      const polish = (c, a, ga) => {
        for (let k = 0, d = 0; k < 6 && ga !== 0; k++) {
          if (!slope || k) { slope = slopeAt(c, a, ga); if (!slope) { if (far(d, a)) { give(c, 'conv'); return; } G(c, a); return; } if (Math.abs(slope) < 1e-9 * Math.max(1, Math.abs(slope + 1))) L.near = true; }
          d = -ga / slope;
          if (!(Math.abs(d) > 2e-16 * Math.abs(a))) { G(c, a); return; }
          const g1 = G(c, a + d);
          if (!(Math.abs(g1) < Math.abs(ga))) {
            if (far(d, a) || Math.abs(ga) > 1e-14 * (1 + Math.abs(a))) { slope = slopeAt(c, a, ga); if (slope && far(ga / slope, a)) { slope = 0; give(c, 'conv'); return; } }
            G(c, a); return;
          }
          a += d; ga = g1;
          if (k === 5 && far(d, a)) { slope = 0; give(c, 'conv'); }
        }
      };
      // A residual that fades away without ever being zero (y = √(1 + y²)): the last correction d is as large as the value itself, and a is no solution.
      const far = (d, a) => Math.abs(d) > 0.01 * (1 + Math.abs(a));
      /** The slope of the residual around a, measured over a longer distance when the rounding hides it; 0 when nothing shows. */
      const slopeAt = (c, a, ga) => {
        for (const w of [1e-3, 1]) { const h = w * Math.max(1, Math.abs(a)), g1 = G(c, a + h), sl = (g1 - ga) / h; if (Math.abs(sl) > flatness(a, h, g1, ga)) return sl; }
        return 0;
      };
      // Where the residual does not change around a (y = min(y + 1, 5) from 0), is there a change of sign farther away, on one side or the other?
      // A change that the rounding of such large values could make by itself does not count (y = y + 1).
      const beyond = (c, a, ga) => {
        for (let d = Math.max(1, Math.abs(a)), k = 0; k < 15; k++, d *= 10) for (const v of [a + d, a - d]) { const g = G(c, v); if (isFinite(g) && (g > 0) !== (ga > 0) && Math.abs(g) > 8e-15 * (Math.abs(v) + Math.abs(ga))) return [v, g]; }
        return null;
      };
      // (the slope that the rounding of the two values can make by itself)
      const flatness = (a, h, g1, g0) => 4e-15 * (Math.abs(a) + h + Math.abs(g1) + Math.abs(g0)) / h;
      L.free = freeLoop(evalAt, zi, y, L);
      return (c) => {
        stats.solves++;
        L.fail = null; L.only = L.soft = false;
        let a = isFinite(y[q]) ? y[q] : 0, ga = G(c, a), last = a;
        if (!isFinite(ga)) { a = 0; ga = G(c, 0); last = 0; if (!isFinite(ga)) return give(c, 'conv'); }
        const done = () => { if (last !== a) G(c, a); polish(c, a, ga); };
        let b = 0, gb = 0, br = false;
        for (let it = 0; it < 40 && !br; it++) {
          if (Math.abs(ga) <= T(a)) return done();
          stats.iters++;
          const h = relOf(it) * Math.max(1, Math.abs(a)), g1 = G(c, a + h);
          last = a + h;
          if (!isFinite(g1)) return give(c, 'conv');
          if (Math.abs(g1) <= T(a + h)) { a += h; ga = g1; continue; }
          if ((g1 > 0) !== (ga > 0)) { b = a + h; gb = g1; br = true; break; }
          const sl = (g1 - ga) / h;
          if (!(Math.abs(sl) > flatness(a, h, g1, ga))) { const B = beyond(c, a, ga); if (!B) return give(c, 'sing'); b = last = B[0]; gb = B[1]; br = true; if (Math.abs(gb - ga) < 1e-9 * Math.abs(b - a)) L.near = true; break; }
          if (Math.abs(sl) < 1e-9 * Math.max(1, Math.abs(sl + 1))) L.soft = L.near = true;
          L.only = true; slope = sl;
          const step = -ga / sl, g00 = Math.abs(ga);
          let lam = 1, ok = false;
          for (let k = 0; k < 40; k++) {
            const v = a + lam * step, gv = G(c, v);
            last = v;
            if (isFinite(gv)) {
              if (Math.abs(gv) <= T(v) || Math.abs(gv) < Math.abs(ga) && (gv > 0) === (ga > 0)) { a = v; ga = gv; ok = true; break; }
              if ((gv > 0) !== (ga > 0)) { b = v; gb = gv; br = true; ok = true; break; }
            }
            lam /= 2;
          }
          if (br || Math.abs(ga) <= T(a)) continue;
          if (ok && Math.abs(ga) <= 0.5 * g00) continue;
          // little or no progress (the slope just measured is not the slope on this side of a corner): walk away
          // from here with doubling strides, one way then the other, until the residual changes sign
          for (const dir of step > 0 ? [1, -1] : [-1, 1]) {
            let d = Math.max(Math.abs(lam * step), 1e-13 * (1 + Math.abs(a)));
            for (let k = 0; k < 70 && !br; k++, d *= 2) {
              const v = a + dir * d, gv = G(c, v);
              last = v;
              if (!isFinite(gv)) break;
              if (Math.abs(gv) <= T(v)) { a = v; ga = gv; br = false; ok = true; d = -1; break; }
              if ((gv > 0) !== (ga > 0)) { b = v; gb = gv; br = true; }
            }
            if (br || d < 0) break;
          }
          if (!br && !ok) return give(c, L.soft ? 'sing' : 'conv');
        }
        if (!br) { if (Math.abs(ga) <= T(a)) return done(); return give(c, L.soft ? 'sing' : 'conv'); }
        // the solution is between a and b
        let wa = ga, wb = gb, side = 0;
        for (let it = 0; it < 240; it++) {
          let v = it % 3 === 2 ? (a + b) / 2 : (a * wb - b * wa) / (wb - wa);
          if (!(v > Math.min(a, b) && v < Math.max(a, b))) v = (a + b) / 2;
          if (v === a || v === b) break;                              // nothing left between them
          if (it > 0) stats.iters++;                                  // (the first one closes the iteration that found the two sides)
          const gv = G(c, v);
          last = v;
          if (!isFinite(gv)) return give(c, 'conv');
          if (Math.abs(gv) <= T(v)) return polish(c, v, gv);
          if ((gv > 0) === (ga > 0)) { a = v; ga = gv; wa = gv; if (side === 1) wb /= 2; side = 1; }
          else { b = v; gb = gv; wb = gv; if (side === 2) wa /= 2; side = 2; }
        }
        // the two values touch and the residual is not zero: the blocks jump there
        if (Math.abs(gb) < Math.abs(ga)) { a = b; ga = gb; }
        if (Math.abs(ga) <= 1e-9 * (1 + Math.abs(a))) return done();
        return give(c, 'conv');
      };
    }
    const norm = (F, zz) => { let v = 0; for (let i = 0; i < m; i++) { const d = Math.abs(F[i] - zz[i]); if (!(d <= v)) v = d; } return v; };      // (NaN stays NaN)
    const tol = (zz) => { let v = 0; for (let i = 0; i < m; i++) v = Math.max(v, Math.abs(zz[i])); return 1e-12 * (1 + v); };
    /** dz such that J·dz = −g, J being the Jacobian of g at z by differences of relative size rel (its sign: the side). false: no inverse. */
    const newton = (c, rel) => {
      let hmin = Infinity, top = 0;
      for (let j = 0; j < m; j++) {
        const hj = rel * Math.max(1, Math.abs(z[j]));
        hmin = Math.min(hmin, hj);
        for (let i = 0; i < m; i++) zt[i] = z[i];
        zt[j] += hj;
        evalAt(c, zt, Ft);
        for (let i = 0; i < m; i++) top = Math.max(top, Math.abs(Ft[i]), Math.abs(zt[i]));
        for (let i = 0; i < m; i++) J[i][j] = (Ft[i] - F0[i]) / hj - (i === j ? 1 : 0);
      }
      for (let i = 0; i < m; i++) J[i][m] = -(F0[i] - z[i]);
      for (let k = 0; k < m; k++) {
        let p = k, big = 0;
        for (let i = k; i < m; i++) if (Math.abs(J[i][k]) > big) { big = Math.abs(J[i][k]); p = i; }
        let scale = 1; for (let j = k; j < m; j++) scale = Math.max(scale, Math.abs(J[p][j]));
        if (!(big > 4e-15 * m * (scale + top / hmin))) return false;         // (what the rounding can make by itself)
        if (big < 1e-9 * scale) L.soft = L.near = true;
        if (p !== k) { const tmp = J[p]; J[p] = J[k]; J[k] = tmp; }
        for (let i = k + 1; i < m; i++) { const f = J[i][k] / J[k][k]; if (f) for (let j = k; j <= m; j++) J[i][j] -= f * J[k][j]; }
      }
      for (let i = m - 1; i >= 0; i--) { let v = J[i][m]; for (let j = i + 1; j < m; j++) v -= J[i][j] * dz[j]; dz[i] = v / J[i][i]; }
      return true;
    };
    let amp = Infinity;                                               // (by how much a residual is multiplied to give the error, the last time)
    L.free = freeLoop(evalAt, zi, y, L);
    return (c) => {
      stats.solves++;
      L.fail = null; L.only = L.soft = false;
      for (let i = 0; i < m; i++) z[i] = isFinite(y[zi[i]]) ? y[zi[i]] : 0;
      evalAt(c, z, F0);
      let gn = norm(F0, z);
      if (!isFinite(gn)) { z.fill(0); evalAt(c, z, F0); gn = norm(F0, z); if (!isFinite(gn)) return give(c, 'conv'); }
      let last = true;                                                // does y hold the outputs for z?
      for (let it = 0; it < 80; it++) {
        if (gn <= tol(z)) {
          // (a small residual is not enough next to a loop that has no single solution: see « polish » above)
          if (gn > 0 && !(gn * amp <= 1e-10 * Math.max(...z.map(Math.abs)) + 1e-14)) for (let k = 0; k < 4 && newton(c, relOf(0)); k++) {
            last = false; L.only = true;
            let d = 0; for (let i = 0; i < m; i++) { d = Math.max(d, Math.abs(dz[i])); zt[i] = z[i] + dz[i]; }
            amp = d / gn;
            if (k === 3 && d > 0.01 * (1 + Math.max(...z.map(Math.abs)))) return give(c, 'conv');       // (see « far » above)
            if (!(d > 1e-10 * Math.max(...z.map(Math.abs)) + 1e-14)) break;
            evalAt(c, zt, Ft);
            const gt = norm(Ft, zt);
            if (!(gt < gn)) break;
            for (let i = 0; i < m; i++) { z[i] = zt[i]; F0[i] = Ft[i]; } gn = gt; last = true;
            if (gn === 0) break;
          }
          if (!last) evalAt(c, z, F0);
          return;
        }
        stats.iters++;
        let ok = false;
        for (const side of [1, -1]) {
          // (no slope in some direction: is there one farther away?)
          let wide = false;
          if (!newton(c, side * relOf(it))) { if (side !== 1) break; L.soft = wide = true; if (![10, -10, 1e3, -1e3, 1e5, -1e5].some((r) => newton(c, r))) return give(c, 'sing'); }
          last = false; L.only = true;
          let lam = 1;
          for (let k = 0; k < 30; k++) {
            for (let i = 0; i < m; i++) zt[i] = z[i] + lam * dz[i];
            evalAt(c, zt, Ft);
            const gt = norm(Ft, zt);
            if (gt < gn || gt <= tol(zt) || (wide && !k && gt <= gn * (1 + 1e-12))) { for (let i = 0; i < m; i++) { z[i] = zt[i]; F0[i] = Ft[i]; } gn = gt; ok = true; last = true; break; }
            lam /= 2;
          }
          if (ok) break;
        }
        if (!ok) return give(c, L.soft ? 'sing' : 'conv');
      }
      return give(c, L.soft ? 'sing' : 'conv');
    };
  }

  /** The inverse of a small matrix (rows), or null. */
  function inverse(M) {
    const n = M.length, A = M.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
    for (let k = 0; k < n; k++) {
      let p = k; for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
      const d = A[p][k]; if (!(Math.abs(d) > 1e-300) || !isFinite(d)) return null;
      const r = A[p]; A[p] = A[k]; A[k] = r;
      for (let j = 0; j < 2 * n; j++) r[j] /= d;
      for (let i = 0; i < n; i++) if (i !== k && A[i][k]) { const f = A[i][k]; for (let j = 0; j < 2 * n; j++) A[i][j] -= f * r[j]; }
    }
    return A.map((r) => r.slice(n));
  }
  /** What the signals of a loop do over a stretch of time (js/ranges.js). Its unknowns z are the solution of F(z, t) = z, known at a
   *  point by Newton; over a stretch, a box around it is tried, and the operator of Krawczyk proves that the solution is
   *  in it for all the instants of the stretch: with J the range of ∂F/∂z over the box and C ≈ (I − J)⁻¹, the box
   *  z₀ − C·(z₀ − F(z₀, t)) + (I − C·(I − J))·(box − z₀) has to fall inside the first one. The derivative follows from (I − J)·z' = ∂F/∂t.
   *  → { of(q, a, b): the range of the signal q; part: the same while it is being computed; jac: see freeLoop } */
  function loopRange(L, { c, y, now, closure }) {
    const m = L.zs.length, I = Array.from({ length: m }, (_, i) => i), box = I.map(() => new Float64Array(4)), memo = new Map(), put = new Float64Array(4);
    const Z0 = new Float64Array(m), Fm = new Float64Array(m), D = I.map(() => [0, 0]), J = I.map(() => I.map(() => [0, 0]));
    let tag = 0, la = NaN, lb = NaN, ls = -1;
    const part = (q, a, b) => {
      const k = L.zs.indexOf(q); if (k >= 0) return box[k];
      let e = memo.get(q); if (!e) memo.set(q, e = { R: new Float64Array(4), tag: -1 });
      if (e.tag !== tag) { e.R.set(closure(q).iv(a, b)); e.tag = tag; }
      return e.R;
    };
    /** f(k, the range of F_k) for each k, the unknowns being in `box`. */
    const run = (a, b, still, f) => { const l = now.loop, s = now.still; now.loop = L; now.still = still; tag++; for (const k of I) f(k, closure(L.zs[k]).iv(a, b)); now.loop = l; now.still = s; };
    const slopes = (v) => { for (const i of I) { box[i][2] = box[i][3] = v ? v[i] : 0; } };
    const jacOn = (a, b, still) => { for (const j of I) { slopes(I.map((i) => (i === j ? 1 : 0))); run(a, b, still, (k, R) => { J[k][j][0] = R[2]; J[k][j][1] = R[3]; }); } };
    const around = (r) => { for (const i of I) { box[i][0] = Z0[i] - (r ? r[i] : 0); box[i][1] = Z0[i] + (r ? r[i] : 0); } };
    /** I − C·(I − J): the largest sum of a row (below 1: no two solutions in the box), and each of them. */
    const rest = (C) => C.map((Ci, i) => { let s = 0; for (const j of I) { let lo = i === j ? 1 : 0, hi = lo; for (const k of I) { const e = k === j ? 1 : 0, p = Ci[k] * (e - J[k][j][0]), q = Ci[k] * (e - J[k][j][1]); lo -= Math.max(p, q); hi -= Math.min(p, q); } s += Math.max(Math.abs(lo), Math.abs(hi)); } return s; });
    const mid = () => inverse(I.map((i) => I.map((j) => (i === j ? 1 : 0) - (J[i][j][0] + J[i][j][1]) / 2)));
    function solve(a, b) {
      const t = (a + b) / 2, w = (b - a) / 2;
      for (const i of I) { Z0[i] = y[L.zs[i]]; if (!isFinite(Z0[i])) return false; }
      let C = null;
      for (let it = 0, old = Infinity; ; it++) {
        around(); jacOn(t, t, 1); C = mid(); if (!C) return false;
        slopes(); run(t, t, 0, (k, R) => { Fm[k] = (R[0] + R[1]) / 2; });
        let d = 0, big = 0; const dz = C.map((Ci) => Ci.reduce((s, v, k) => s + v * (Fm[k] - Z0[k]), 0));
        for (const i of I) { d = Math.max(d, Math.abs(dz[i])); big = Math.max(big, Math.abs(Z0[i])); }
        if (!isFinite(d) || it > 25) return false;
        for (const i of I) Z0[i] += dz[i];
        if (d <= 4e-16 * big || (d < 1e-9 * (1 + big) && d >= 0.5 * old)) break;
        old = d;
      }
      // F at z₀ over the stretch: its range, or its value at the middle and its slope, whichever says more
      around(); slopes(); const F = I.map(() => [0, 0]), tiny = Z0.map((v) => 1e-15 * (1 + Math.abs(v)));
      run(t, t, 0, (k, R) => { Fm[k] = (R[0] + R[1]) / 2; });
      run(a, b, 0, (k, R) => { const g = Math.max(-R[2], R[3]) * w; F[k][0] = g < Infinity ? Math.max(R[0], Fm[k] - g) : R[0]; F[k][1] = g < Infinity ? Math.min(R[1], Fm[k] + g) : R[1]; });
      const G = C.map((Ci, i) => { let lo = 0, hi = 0; for (const k of I) { const p = Ci[k] * (F[k][0] - Z0[k]), q = Ci[k] * (F[k][1] - Z0[k]); lo += Math.min(p, q); hi += Math.max(p, q); } return Math.max(Math.abs(lo), Math.abs(hi)) + tiny[i]; });
      if (!G.every((v) => v < Infinity)) return false;
      let r = G.map((v) => 1.1 * v), E = null;
      for (let it = 0; ; it++) {
        around(r); jacOn(a, b, 1); E = rest(C);
        const top = Math.max(...r), K = G.map((g, i) => g + E[i] * top);
        if (!K.every((v) => v < Infinity) || it > 8) return false;
        if (K.every((v, i) => v <= r[i])) { r = K; break; }
        r = K.map((v) => 1.3 * v);
      }
      around(r); slopes(); run(a, b, 0, (k, R) => { F[k][0] = R[2]; F[k][1] = R[3]; });
      let top = 0; const e = Math.max(...E);
      for (const i of I) { let lo = 0, hi = 0; for (const k of I) { const p = C[i][k] ? C[i][k] * F[k][0] : 0, q = C[i][k] ? C[i][k] * F[k][1] : 0; lo += Math.min(p, q); hi += Math.max(p, q); } D[i][0] = lo; D[i][1] = hi; top = Math.max(top, -lo, hi); }
      top = e < 1 ? top / (1 - e) : Infinity;
      for (const i of I) { const q = E[i] ? E[i] * top : 0; box[i][2] = D[i][0] - q; box[i][3] = D[i][1] + q; if (!(box[i][2] <= box[i][3])) { box[i][2] = -Infinity; box[i][3] = Infinity; } }
      return true;
    }
    return {
      part,
      of: (q, a, b) => {
        if (a !== la || b !== lb || ls !== c.stamp) { const s = now.still, l = now.loop; now.still = 0; now.loop = null; if (!solve(a, b)) for (const R of box) R.set(BQ.ranges.INF4); now.still = s; now.loop = l; tag++; la = a; lb = b; ls = c.stamp; }
        const s = now.still, l = now.loop; now.still = 0; now.loop = L;
        put.set(part(q, a, b));
        now.still = s; now.loop = l;
        return put;
      },
      /** J·v, J being the range of ∂F/∂z at the instant c.t for z between lo and hi: f(k, the range of (J·v)_k). */
      jac: (lo, hi, v, f) => { la = NaN; for (const i of I) { box[i][0] = Math.min(lo[i], hi[i]); box[i][1] = Math.max(lo[i], hi[i]); } slopes(v); run(c.t, c.t, 2, f); },
    };
  }

  /** Is the solution just found one among infinitely many? free(c) → true when the unknowns can be moved away from it
   *  with the residual staying at zero. A slope that is zero at the solution is not enough to say so (y = y + y³ has
   *  the single solution 0): the directions where nothing changes, if there are any, are walked along. */
  function freeLoop(evalAt, zi, y, L) {
    const m = zi.length, z = new Float64Array(m), zt = new Float64Array(m), F = new Float64Array(m);
    return (c) => {
      const kept = Float64Array.from(y);
      let sc = 1;
      for (let i = 0; i < m; i++) { z[i] = y[zi[i]]; sc = Math.max(sc, Math.abs(z[i])); }
      const off = (v, d) => { let r = 0; for (let i = 0; i < m; i++) zt[i] = z[i] + d * v[i]; evalAt(c, zt, F); for (let i = 0; i < m; i++) { const q = Math.abs(F[i] - zt[i]); if (!(q <= r)) r = q; } return r; };
      // Along v, from far to near. Where the residual is lost in the rounding, was it bound to be? It grows as a power of the
      // distance, known from the last two distances where it was seen: y = y + y⁷ has the single solution 0, though nothing
      // can be told from 0.001 (10⁻²¹). If it should still be seen and is not, the residual is zero on a whole stretch: a
      // saturation, however narrow.
      const flat = (v, s) => {
        let d0 = 0, r0 = 0;
        for (let d = 10 * sc; d > 1e-9 * sc; d /= 10) {
          const r = off(v, s * d), low = 1e-15 * (1 + sc + d);
          if (r <= low && !(off(v, 0.37 * s * d) <= low && off(v, 0.1 * s * d) <= low)) continue;      // (another solution, just there)
          if (r <= low) { if (!d0) return true; const p = Math.log2(off(v, 2 * s * d0) / r0); return !(p > 0 && p < 60) || r0 * Math.pow(d / d0, p) > 20 * low; }
          if (r < Infinity) { d0 = d; r0 = r; } else d0 = 0;
        }
        return false;
      };
      // The same with the range of the slope, when the blocks of the loop have one: it says that nothing changes over a whole box, and not at a
      // few points. The slope of « y − y » is zero to the last digit there, and was not in a box twice as large: an edge, where a
      // power (y⁷) would fade away little by little.
      const u = new Float64Array(m), v0 = new Float64Array(m), v1 = new Float64Array(m);
      const level = (v, s) => {
        let was = Infinity;
        for (let d = 10 * sc; d > 1e-11 * sc; d /= 2) {
          let e = 0;
          for (let i = 0; i < m; i++) { v0[i] = z[i] + 0.1 * s * d * v[i]; v1[i] = z[i] + s * d * v[i]; }
          L.rg.jac(v0, v1, v, (k, R) => { const q = Math.max(Math.abs(R[2] - v[k]), Math.abs(R[3] - v[k])); if (!(q <= e)) e = q; });
          if (e <= (m > 1 ? 1e-13 : 5e-16)) return was > 1e-6 && off(v, s * d) <= 4e-15 * (sc + d) * (m > 1 ? 100 : 1) && off(v, 0.3 * s * d) <= 4e-15 * (sc + d) * (m > 1 ? 100 : 1);
          was = e;
          if (firm(d)) return false;                                 // (nothing nearer)
        }
        return false;
      };
      /** No direction in which the residual stays as it is, over a box of this size around the solution. */
      const firm = (d) => {
        for (let i = 0; i < m; i++) { v0[i] = z[i] - d; v1[i] = z[i] + d; }
        if (m === 1) { let ok = false; u[0] = 1; L.rg.jac(v0, v1, u, (k, R) => { ok = R[2] > 1 || R[3] < 1; }); return ok; }
        // (each line of I − J: its diagonal larger than the rest)
        const J = Array.from({ length: m }, () => new Float64Array(2 * m)); let ok = true;
        for (let j = 0; j < m; j++) { u.fill(0); u[j] = 1; L.rg.jac(v0, v1, u, (k, R) => { J[k][2 * j] = R[2]; J[k][2 * j + 1] = R[3]; }); }
        for (let i = 0; i < m && ok; i++) { const g = J[i][2 * i + 1] < 1 ? 1 - J[i][2 * i + 1] : J[i][2 * i] > 1 ? J[i][2 * i] - 1 : 0; let s = 0; for (let j = 0; j < m; j++) if (j !== i) s += Math.max(Math.abs(J[i][2 * j]), Math.abs(J[i][2 * j + 1])); if (!(g > s)) ok = false; }
        return ok;
      };
      if (L.rg && firm(10 * sc)) return false;
      const col = (d) => (j, out) => { const e = new Float64Array(m); e[j] = 1; off(e, 0); const a = Float64Array.from(F); off(e, d); for (let i = 0; i < m; i++) out[i] = (F[i] - a[i]) / d - (i === j ? 1 : 0); };
      let free = false;
      if (m === 1) { const v = Float64Array.of(1), on = L.rg ? level : flat; free = on(v, 1) || on(v, -1); } else if (L.rg) for (const d of [1e-3, -1e-3, 1e-5, -1e-5, 1e-7, -1e-7]) {
        for (let i = 0; i < m; i++) zt[i] = z[i] + d * sc;
        const at = Float64Array.from(zt), J = (j, out) => { u.fill(0); u[j] = 1; L.rg.jac(at, at, u, (k, R) => { out[k] = (R[2] + R[3]) / 2 - (k === j ? 1 : 0); }); };
        for (const v of nullSpace(m, J)) if (level(v, 1) || level(v, -1)) { free = true; break; }
        if (free) break;
      }
      if (!free && m > 1) for (const d of [1e-3, -1e-3, 1e-5, -1e-5, 1e-7, -1e-7]) {
        for (const v of nullSpace(m, col(d * sc))) if (flat(v, 1) || flat(v, -1)) { free = true; break; }
        if (free) break;
      }
      y.set(kept);
      return free;
    };
  }
  /** The directions v with J·v = 0 (largest component 1), J given by its columns: col(j, out). Gauss–Jordan, full pivoting. */
  function nullSpace(m, col) {
    const J = Array.from({ length: m }, () => new Float64Array(m)), q = new Float64Array(m), perm = Array.from({ length: m }, (_, i) => i);
    let top = 1;
    for (let j = 0; j < m; j++) { col(j, q); for (let i = 0; i < m; i++) { if (!isFinite(q[i])) return []; J[i][j] = q[i]; top = Math.max(top, Math.abs(q[i])); } }
    let r = 0;
    for (; r < m; r++) {
      let big = 0, pi = r, pj = r;
      for (let i = r; i < m; i++) for (let j = r; j < m; j++) if (Math.abs(J[i][j]) > big) { big = Math.abs(J[i][j]); pi = i; pj = j; }
      if (!(big > 1e-9 * top)) break;
      const t = J[pi]; J[pi] = J[r]; J[r] = t;
      if (pj !== r) { for (let i = 0; i < m; i++) { const w = J[i][r]; J[i][r] = J[i][pj]; J[i][pj] = w; } const w = perm[r]; perm[r] = perm[pj]; perm[pj] = w; }
      const d = J[r][r]; for (let j = r; j < m; j++) J[r][j] /= d;
      for (let i = 0; i < m; i++) if (i !== r && J[i][r]) { const f = J[i][r]; for (let j = r; j < m; j++) J[i][j] -= f * J[r][j]; }
    }
    const out = [];
    for (let k = r; k < m; k++) {
      const v = new Float64Array(m); v[perm[k]] = 1;
      for (let i = 0; i < r; i++) v[perm[i]] = -J[i][k];
      const n = Math.max(...v.map(Math.abs)); out.push(v.map((a) => a / n));
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------------
  // Integration
  // ---------------------------------------------------------------------------------------------------
  const A21 = 1 / 5, A31 = 3 / 40, A32 = 9 / 40, A41 = 44 / 45, A42 = -56 / 15, A43 = 32 / 9,
    A51 = 19372 / 6561, A52 = -25360 / 2187, A53 = 64448 / 6561, A54 = -212 / 729,
    A61 = 9017 / 3168, A62 = -355 / 33, A63 = 46732 / 5247, A64 = 49 / 176, A65 = -5103 / 18656,
    A71 = 35 / 384, A73 = 500 / 1113, A74 = 125 / 192, A75 = -2187 / 6784, A76 = 11 / 84,
    E1 = 71 / 57600, E3 = -71 / 16695, E4 = 71 / 1920, E5 = -17253 / 339200, E6 = 22 / 525, E7 = -1 / 40,
    D1 = -12715105075 / 11282082432, D3 = 87487479700 / 32700410799, D4 = -10690763975 / 1880347072,
    D5 = 701980252875 / 199316789632, D6 = -1453857185 / 822651844, D7 = 69997945 / 29380423;

  /* Stiff systems: Radau IIA, 3 stages, order 5 (Hairer & Wanner, Solving Ordinary Differential Equations II,
   * §IV.8; the family of methods to which RADAU5 belongs). It is implicit and L-stable: its step follows the
   * curve, not the shortest time constant, where an explicit method must keep h below about 3 times that constant
   * for the whole run even when nothing moves at that scale any more.
   * The three stages solve Z = h·(A ⊗ I)·F(x + Z) by simplified Newton: one matrix I − h·A ⊗ J, factorised once
   * and kept as long as the step and the convergence allow it. The diagrams have few states: the 3n × 3n matrix
   * is factorised as it is. */
  const S6 = Math.sqrt(6), RC1 = (4 - S6) / 10, RC2 = (4 + S6) / 10,
    RA = [[(88 - 7 * S6) / 360, (296 - 169 * S6) / 1800, (-2 + 3 * S6) / 225], [(296 + 169 * S6) / 1800, (88 + 7 * S6) / 360, (-2 - 3 * S6) / 225], [(16 - S6) / 36, (16 + S6) / 36, 1 / 9]],
    RG = (6 + Math.cbrt(81) - Math.cbrt(9)) / 30,                      // the real eigenvalue of A
    RD1 = -(13 + 7 * S6) / 3, RD2 = (-13 + 7 * S6) / 3, RD3 = -1 / 3;     // weights of the error estimate
  /** LU with row exchanges, in place (rows of M); returns the exchanges, or null when M has no inverse. */
  function luFactor(M) {
    const n = M.length, piv = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let p = k, big = 0;
      for (let i = k; i < n; i++) { const v = Math.abs(M[i][k]); if (v > big) { big = v; p = i; } }
      if (!(big > 0) || !isFinite(big)) return null;
      piv[k] = p;
      if (p !== k) { const q = M[p]; M[p] = M[k]; M[k] = q; }
      const rk = M[k], d = rk[k];
      for (let i = k + 1; i < n; i++) { const r = M[i], f = r[k] / d; r[k] = f; if (f !== 0) for (let j = k + 1; j < n; j++) r[j] -= f * rk[j]; }
    }
    return piv;
  }
  function luSolve(M, piv, b) {
    const n = M.length;
    for (let k = 0; k < n; k++) { const p = piv[k]; if (p !== k) { const q = b[p]; b[p] = b[k]; b[k] = q; } }
    for (let i = 1; i < n; i++) { const r = M[i]; let v = b[i]; for (let j = 0; j < i; j++) v -= r[j] * b[j]; b[i] = v; }
    for (let i = n - 1; i >= 0; i--) { const r = M[i]; let v = b[i]; for (let j = i + 1; j < n; j++) v -= r[j] * b[j]; b[i] = v / r[i]; }
  }
  /** One step of Radau IIA for x' = f(t, x). step(t, x, k1, h, xn, sc) → the size of the error (≤ 1: accepted), or
   *  NaN when Newton does not converge (the caller makes h smaller). interp gives x inside the last step. */
  function radau(n, rhs, stats, lin) {
    const J = Array.from({ length: n }, () => new Float64Array(n)), z = [0, 1, 2].map(() => new Float64Array(n)), f = [0, 1, 2].map(() => new Float64Array(n));
    const xt = new Float64Array(n), fp = new Float64Array(n), b = new Float64Array(3 * n), er = new Float64Array(n), x0 = new Float64Array(n);
    let M = null, piv = null, E = null, pivE = null, hLU = 0, okJ = false, fresh = false, h0 = 0, had = false, rate = 0;
    const jac = (t, x, k1) => {
      if (lin) lin(true);
      for (let j = 0; j < n; j++) xt[j] = x[j];
      for (let j = 0; j < n; j++) {
        const d = Math.sqrt(2.2e-16 * Math.max(1e-5, Math.abs(x[j])));
        xt[j] = x[j] + d; const dd = xt[j] - x[j];
        rhs(t, xt, fp);
        for (let i = 0; i < n; i++) J[i][j] = (fp[i] - k1[i]) / dd;
        xt[j] = x[j];
      }
      if (lin) lin(false);
      stats.jacs = (stats.jacs || 0) + 1; okJ = true; fresh = true;
    };
    const factor = (h) => {
      M = Array.from({ length: 3 * n }, () => new Float64Array(3 * n)); E = Array.from({ length: n }, () => new Float64Array(n));
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) M[p * n + i][q * n + j] = (p === q && i === j ? 1 : 0) - h * RA[p][q] * J[i][j];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) E[i][j] = (i === j ? 1 : 0) - h * RG * J[i][j];
      piv = luFactor(M); pivE = luFactor(E); hLU = h;
      return !!(piv && pivE);
    };
    /** x inside the step just made: the polynomial through its start and its three stages. */
    const poly = (th, zz, i) => {
      const a = th * (th - RC2) * (th - 1) / (RC1 * (RC1 - RC2) * (RC1 - 1)), c = th * (th - RC1) * (th - 1) / (RC2 * (RC2 - RC1) * (RC2 - 1)), d = th * (th - RC1) * (th - RC2) / ((1 - RC1) * (1 - RC2));
      return a * zz[0][i] + c * zz[1][i] + d * zz[2][i];
    };
    return {
      reset: () => { okJ = false; had = false; },                     // the system has changed (an event): nothing of the last step holds
      interp: (th, out) => { for (let i = 0; i < n; i++) out[i] = x0[i] + poly(th, z, i); },
      /** Largest rate of J (a bound of the eigenvalues), to see when the system is no longer stiff. */
      rho: () => { let m = 0; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += Math.abs(J[i][j]); m = Math.max(m, s); } return m; },
      step(t, x, k1, h, xn, atol, rtol) {
        if (!okJ) jac(t, x, k1);
        const sc = (i) => atol + rtol * Math.abs(x[i]);
        for (let tries = 0; tries < 2; tries++) {
          if (!M || hLU !== h || fresh) { if (!factor(h)) return NaN; fresh = false; }
          // starting values: the polynomial of the last step carried on (or zero)
          const zs = z.map((q) => Float64Array.from(q));
          const start = had && h0 > 0;
          for (const [p, cc] of [[0, RC1], [1, RC2], [2, 1]]) for (let i = 0; i < n; i++) z[p][i] = start ? x0[i] + poly(1 + cc * h / h0, zs, i) - x[i] : 0;
          let dn0 = 0, ok = false, th = 0;
          const fnt = Math.max(1e-10 / rtol, Math.min(0.03, Math.sqrt(rtol)));
          for (let it = 0; it < 10; it++) {
            for (const [p, cc] of [[0, RC1], [1, RC2], [2, 1]]) { for (let i = 0; i < n; i++) xt[i] = x[i] + z[p][i]; rhs(t + cc * h, xt, f[p]); }
            for (let p = 0; p < 3; p++) for (let i = 0; i < n; i++) b[p * n + i] = h * (RA[p][0] * f[0][i] + RA[p][1] * f[1][i] + RA[p][2] * f[2][i]) - z[p][i];
            luSolve(M, piv, b);
            let dn = 0; for (let p = 0; p < 3; p++) for (let i = 0; i < n; i++) { const q = b[p * n + i] / sc(i); dn += q * q; z[p][i] += b[p * n + i]; }
            dn = Math.sqrt(dn / (3 * n));
            stats.newton = (stats.newton || 0) + 1;
            if (!isFinite(dn)) break;
            if (dn === 0) { ok = true; break; }
            if (it > 0) { th = dn / dn0; if (th >= 0.99) break; if (th / (1 - th) * dn <= fnt) { ok = true; break; } } else if (dn <= 1e-3 * fnt) { ok = true; break; }
            dn0 = dn;
          }
          if (!ok) {
            for (let p = 0; p < 3; p++) z[p].set(zs[p]);
            // once more with the matrix J of this very point, and from zero
            if (tries === 0) { jac(t, x, k1); had = false; continue; }
            return NaN;
          }
          rate = th;
          // error: E⁻¹·γ0·h·(k1 + combination of the stages)
          const w = (i) => RG * (RD1 * z[0][i] + RD2 * z[1][i] + RD3 * z[2][i]);
          for (let i = 0; i < n; i++) er[i] = h * RG * k1[i] + w(i);
          luSolve(E, pivE, er);
          const size = () => { let q = 0; for (let i = 0; i < n; i++) { const v = er[i] / (atol + rtol * Math.max(Math.abs(x[i]), Math.abs(x[i] + z[2][i]))); q += v * v; } return Math.sqrt(q / n); };
          // (RADAU5 filters this estimate a second time after a jump, because the end of the step is right even
          //  when a fast transient has died inside it. Here the inside counts: the curve is read there.)
          const e = size();
          for (let i = 0; i < n; i++) xn[i] = x[i] + z[2][i];
          this.back = () => { for (let p = 0; p < 3; p++) z[p].set(zs[p]); };
          this.keep = () => { x0.set(x); h0 = h; had = true; if (rate > 1e-3) okJ = false; };
          return e;
        }
        return NaN;
      },
    };
  }

  function simulate(sys, o) {
    o = o || {};
    const tEnd = o.tEnd || 10, method = o.method || 'auto', vari = method === 'auto' || method === 'radau', n = sys.nx, c = sys.c, y = sys.y, ny = sys.ny;
    const rtol = o.rtol || 1e-6, atol = o.atol || 1e-9;
    // The result is sampled with a constant period Δt (as OpenModelica does), so that a Fourier transform or any
    // processing by samples can be run on it: Δt given, or the simulated time / 2000.
    // With sampled blocks and no Δt asked, Δt divides Ts: every sampling instant is a sample of the result. A
    // diagram where everything is sampled gives one point per instant k·Ts, no more: Δt = Ts.
    const dtAuto = tEnd / (o.nOut || 2000);
    const dtOut = o.dt > 0 ? Math.min(Math.max(o.dt, tEnd / 200000), tEnd / 10) : sys.sampled ? (sys.allDisc ? sys.Ts : sys.Ts / Math.max(1, Math.round(sys.Ts / dtAuto))) : dtAuto, nOut = Math.floor(tEnd / dtOut * (1 + 1e-9));
    const isHit = (tt) => sys.sampled && Math.abs(tt / sys.Ts - Math.round(tt / sys.Ts)) < 1e-7;
    const hFix = vari ? 0 : Math.min(Math.max(+o.h || tEnd / 1000, tEnd / 2e6), sys.hcap, sys.hstep);     // (never a step longer than a pure delay)
    const res = { t: [], Y: Array.from({ length: ny }, () => []), events: [], stats: { steps: 0, rejected: 0, evals: 0 }, error: null, warnings: [], modes: sys.modes.map(() => []) };
    let x = Float64Array.from(sys.x0);
    c.d = sys.d0.slice(); c.x = x; c.tlo = 0; c.thi = sys.nextTev(0);
    const k1 = new Float64Array(n), k2 = new Float64Array(n), k3 = new Float64Array(n), k4 = new Float64Array(n), k5 = new Float64Array(n), k6 = new Float64Array(n), k7 = new Float64Array(n);
    const xt = new Float64Array(n), xn = new Float64Array(n), xi = new Float64Array(n), rc = [0, 1, 2, 3, 4].map(() => new Float64Array(n));
    // what drives the states (sys.drives): its smallest and largest value where the method reads it, step after step, and over the run
    const dv = sys.drives, nd = n ? dv.length : 0, dlo = new Float64Array(nd), dhi = new Float64Array(nd), rlo = new Float64Array(nd).fill(Infinity), rhi = new Float64Array(nd).fill(-Infinity), xtop = new Float64Array(n);
    const note = () => { for (let q = 0; q < nd; q++) { const v = dv[q].f(c); if (v < dlo[q]) dlo[q] = v; if (v > dhi[q]) dhi[q] = v; } };
    const rhs = (t, xx, dx, lost) => { res.stats.evals++; sys.rhs(t, xx, dx); if (nd && !lost) note(); };      // (lost: a value that weighs nothing in the result)
    const nh = sys.hists.length;
    // what a block that reads the past sees of the step just made, between the points that are kept: the signal q at an instant s, its range
    const look = {
      used: false, y: new Float64Array(y.length), t: 0, x: null, xi: new Float64Array(n), atol, rtol, tiny: 4e-13 * tEnd, warn: (b) => warn('unsure', c.t, b),
      at: (q, s) => {
        if (!look.used) { look.used = true; look.y.set(y); look.t = c.t; look.x = c.x; }
        const A = sys.poly.a, h = (s - sys.poly.t) / sys.poly.h;
        for (let i = 0; i < n; i++) { const k = 5 * i; look.xi[i] = A[k] + h * (A[k + 1] + h * (A[k + 2] + h * (A[k + 3] + h * A[k + 4]))); }
        sys.evalOut(s, look.xi); return y[q];
      },
      range: (q, a, b) => sys.rangeOf(q)(a, b),
    };
    const record = (t) => {
      res.t.push(t); for (let i = 0; i < ny; i++) res.Y[i].push(y[i]); for (let i = 0; i < sys.modes.length; i++) res.modes[i].push(sys.modes[i].f(c));
      // the blocks that read the past note this point; one of them may plan an instant where to stop (the jump it
      // has just seen will come out of it later): the current interval ends there
      if (nh) { for (let i = 0; i < nh; i++) { look.used = false; sys.hists[i](c, t, look); if (look.used) { y.set(look.y); c.t = look.t; c.x = look.x; } } if (sys.flags.tevNew) { sys.flags.tevNew = false; const nx = sys.nextTev(t); if (nx < c.thi) c.thi = nx; } }
    };
    const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
    const nz = sys.zcs.length, sg = new Int8Array(nz), g1 = new Float64Array(nz);
    const g0 = new Float64Array(nz);                                     // the switching functions at the start of the step
    const readZc = (out) => { for (let k = 0; k < nz; k++) out[k] = sys.zcs[k].g(c); };
    const resetSigns = () => { readZc(g0); for (let k = 0; k < nz; k++) sg[k] = sgn(g0[k]); };
    const tRes = (t) => 1e-13 * Math.max(t, Math.min(1, tEnd));          // how finely an event is located
    const fail = (code, t, args) => { res.error = { code, t, args: args || [] }; };
    /** The step has become tiny at t: why? What has no value just after it is named. */
    const stuck = (bad) => {
      if (badValue(t) || loopFailed(t, true)) return;
      if (bad) { const d = 1e-9 * tEnd; for (let i = 0; i < n; i++) xi[i] = x[i] + d * k1[i]; sys.evalOut(t + d, xi); if (badValue(t)) return; }
      fail(bad ? 'diverge' : 'stepsmall', t);
    };
    /** Something the user must know of a run that goes on: said once for each block. */
    const warn = (code, t, block) => { if (!res.warnings.some((w) => w.code === code && w.block === block)) res.warnings.push({ code, t, block }); };
    // a loop that could not be solved at the point just evaluated: the run stops there, and the loop is named
    const loopFailed = (t, sticky) => {
      const L = sys.loops.find((q) => q.state.fail) || (sticky ? sys.loops.find((q) => q.state.failed) : null);
      if (!L) return false;
      fail(L.state.fail === 'sing' || (!L.state.fail && L.state.why === 'sing') ? 'algsing' : 'algconv', t, []); res.error.block = L.blocks[0]; res.error.loop = L.k;
      return true;
    };
    const badValue = (t) => {
      if (loopFailed(t)) return true;
      // a loop solved without having to look for its solution: is there only one?
      for (const L of sys.loops) if (L.state.near) warn('algsens', t, L.blocks[0]);
      for (const L of sys.loops) if (!(L.state.only && (L.state.affine || !L.state.rg)) && L.state.free(c)) { fail('algsing', t, []); res.error.block = L.blocks[0]; res.error.loop = L.k; return true; }
      for (let i = 0; i < ny; i++) if (!isFinite(y[i])) { const s = sys.signals.find((q) => q.idx === i); fail(Math.abs(y[i]) === Infinity ? 'diverge' : 'nan', t, [s ? s.block : null]); res.error.block = s ? s.block : null; return true; }
      for (let i = 0; i < n; i++) if (!isFinite(x[i]) || Math.abs(x[i]) > 1e150) { fail('diverge', t, []); res.error.block = sys.states[i] ? sys.states[i].block : null; return true; }
      return false;
    };

    // start
    sys.algStats.solves = 0; sys.algStats.iters = 0;
    for (const L of sys.loops) { L.state.fail = null; L.state.failed = L.state.near = false; }
    c.halt = null;
    sys.evalOut(0, x); sys.init(); sys.evalOut(0, x);
    if (sys.sampled) { sys.sample(0, x, true); sys.evalOut(0, x); }
    if (badValue(0)) return finish();
    record(0);
    for (const b of sys.unsure) warn('unsure', 0, b);
    for (const z of sys.zcs.concat(dv)) z.tired = 0;             // (how many times nothing could be proved of it: after a few it is looked at in points only)
    let waste = 0;                                            // (the work spent in all without a proof: when it is much, a second failure is enough)
    const given = (z) => z.tired > (waste > 2e4 ? 1 : 20);
    resetSigns();
    let t = 0, kOut = 1, h = vari ? Math.min(tEnd / 200, 1e-3 * tEnd + 1e-6) : hFix, fsal = false;
    // « Automatique » starts with the explicit method and goes over to the implicit one when the system is stiff
    let impl = method === 'radau', stiffN = 0, easyN = 0, after = 0;
    const rad = vari && n ? radau(n, rhs, res.stats, (on) => { c.lin = on; }) : null;
    if (!n) impl = false;
    let lastEvT = -1, evBurst = 0, nEv = 0;
    // a corner or a jump inside the step: the step is made again and ends just before it (cut: the instant, NaN: none; cuts: how many times in a row)
    let cut = NaN, cuts = 0, again = 0, mark = 5e5, tMark = 0;
    const evT = new Float64Array(61);                                    // the instants of the last events, nEv of them in all
    const hmax = Math.min(tEnd / 100, sys.hcap, sys.hstep), hmin = 1e-13 * tEnd;
    // continuous extension of the last step: value of the states at t + th·h
    let dense = null;
    const interp5 = (th, out) => { const th1 = 1 - th; for (let i = 0; i < n; i++) out[i] = rc[0][i] + th * (rc[1][i] + th1 * (rc[2][i] + th * (rc[3][i] + th1 * rc[4][i]))); };
    const interpH = (hh) => (th, out) => {                               // cubic Hermite (fixed-step methods)
      const b = th * (1 - th) * (1 - th) * hh, cc = th * th * (3 - 2 * th), d = th * th * (th - 1) * hh;
      for (let i = 0; i < n; i++) out[i] = x[i] + b * k1[i] + cc * (xn[i] - x[i]) + d * k7[i];      // (written so that what does not move keeps its last digit)
    };

    // what has been computed since the last time it was asked, as the result will show it (the points of the curves, every dtOut)
    let kPart = 0, iPart = 0, evPart = 0;
    const part = () => {
      const T = res.t, tol = 4e-12 * tEnd, at = [], top = T[T.length - 1] - 2 * tol;      // (not the last instant: something may still happen in it)
      for (; kPart <= nOut && kPart * dtOut < top; kPart++) {
        const tk = kPart * dtOut; while (T[iPart] < tk - tol) iPart++;
        if (T[iPart] <= tk + tol) { while (T[iPart + 1] <= tk + tol) iPart++; at.push([iPart, 0, tk]); } else at.push([iPart - 1, (tk - T[iPart - 1]) / (T[iPart] - T[iPart - 1]), tk]);
      }
      const ev = res.events.slice(evPart); evPart = res.events.length;
      return { t: Float64Array.from(at, (q) => q[2]), Y: res.Y.map((a) => Float64Array.from(at, ([j, w]) => (w ? a[j] + w * (a[j + 1] - a[j]) : a[j]))), events: ev, warnings: res.warnings.slice(), stats: Object.assign({}, res.stats), dt: dtOut, xEnd: Float64Array.from(x), dEnd: c.d.slice(), tEndReached: t };
    };
    let nTick = 0;
    while (t < tEnd * (1 - 1e-14)) {
      if (o.tick && (++nTick & 7) === 0 && o.tick(t, part)) { res.cut = true; return res; }      // (whoever asked for the run gives it up: js/simrun.js)
      if (c.halt != null) { res.stopped = { t, block: c.halt }; break; }       // a « Stop » block has seen its condition: the run ends here
      if (res.stats.steps > 4e6 || res.stats.rejected > 4e6) { fail('toomany', t); break; }
      // (half a million attempts for less than a thousandth of what is left: a signal held on a threshold by what it switches, in steps of 10⁻⁸ s.
      // At that pace it would never end: said now, and not a minute later)
      if (res.stats.steps + res.stats.rejected >= mark) { if (t - tMark < 1e-3 * (tEnd - t)) { fail('toomany', t); break; } mark += 5e5; tMark = t; }
      let hs = vari ? Math.min(h, hmax) : hFix;
      // (the end is reached a little early rather than by a last step next to nothing; never by more than a tenth of the step: one that
      // was refused and made shorter would be made as long as before, for ever)
      let toStop = false, tstop = Math.min(tEnd, c.thi), halfway = false;
      if (cut < tstop) { tstop = cut; halfway = true; }
      const toCut = tstop === cut;
      if (t + hs >= tstop - Math.min(0.1 * hs, 1e-12 * Math.max(1, Math.abs(tstop))) || tstop - (t + hs) < 0.01 * hs) { hs = tstop - t; toStop = true; }
      if (hs <= 0) { if (advanceTimeEvent()) break; continue; }
      if (nd) { dlo.fill(Infinity); dhi.fill(-Infinity); if (fsal) { sys.evalOut(t, x); note(); } }
      if (!fsal) rhs(t, x, k1);
      if (impl) {
        const e = rad.step(t, x, k1, hs, xn, atol, rtol);
        if (!(e <= 1)) {
          res.stats.rejected++; after = 1;
          if (e > 1) rad.back();
          h = hs * (e > 1 ? Math.max(0.1, 0.9 * Math.pow(e, -0.25)) : 0.25);
          fsal = true;
          if (h < hmin) { sys.evalOut(t, x); stuck(false); break; }
          continue;
        }
        rad.keep(); dense = rad.interp;
        const q = Math.min(8, Math.max(0.2, 0.9 * Math.pow(Math.max(e, 1e-10), -0.25)));
        if (!(toStop && hs < h)) h = q > 1 && (q < 1.2 || after) ? hs : hs * q;       // (a step kept as it is spares a factorisation)
        after = 0;
        res.stats.implicit = (res.stats.implicit || 0) + 1;
        rhs(t + hs, xn, k7);
        // back to the explicit method where the system is no longer stiff
        if (method === 'auto') { if (hs * rad.rho() < 1.5) { if (++easyN >= 12) { impl = false; easyN = 0; stiffN = 0; } } else easyN = 0; }
      } else if (vari) {
        for (let i = 0; i < n; i++) xt[i] = x[i] + hs * A21 * k1[i];
        rhs(t + hs / 5, xt, k2, true);
        for (let i = 0; i < n; i++) xt[i] = x[i] + hs * (A31 * k1[i] + A32 * k2[i]);
        rhs(t + 0.3 * hs, xt, k3);
        for (let i = 0; i < n; i++) xt[i] = x[i] + hs * (A41 * k1[i] + A42 * k2[i] + A43 * k3[i]);
        rhs(t + 0.8 * hs, xt, k4);
        for (let i = 0; i < n; i++) xt[i] = x[i] + hs * (A51 * k1[i] + A52 * k2[i] + A53 * k3[i] + A54 * k4[i]);
        rhs(t + 8 / 9 * hs, xt, k5);
        for (let i = 0; i < n; i++) xt[i] = x[i] + hs * (A61 * k1[i] + A62 * k2[i] + A63 * k3[i] + A64 * k4[i] + A65 * k5[i]);
        rhs(t + hs, xt, k6);
        for (let i = 0; i < n; i++) xn[i] = x[i] + hs * (A71 * k1[i] + A73 * k3[i] + A74 * k4[i] + A75 * k5[i] + A76 * k6[i]);
        rhs(t + hs, xn, k7);
        let errn = 0, bad = false;
        for (let i = 0; i < n; i++) {
          const e = hs * (E1 * k1[i] + E3 * k3[i] + E4 * k4[i] + E5 * k5[i] + E6 * k6[i] + E7 * k7[i]);
          const sc = atol + rtol * Math.max(Math.abs(x[i]), Math.abs(xn[i]));
          errn += (e / sc) * (e / sc);
          if (!isFinite(xn[i])) bad = true;
        }
        errn = n ? Math.sqrt(errn / n) : 0;
        if (bad || !(errn <= 1)) {
          res.stats.rejected++;
          h = hs * (bad || !isFinite(errn) ? 0.2 : Math.max(0.2, 0.9 * Math.pow(errn, -0.2)));
          fsal = true;                                       // k1 is still valid
          if (h < hmin) { sys.evalOut(t, x); stuck(bad); break; }
          continue;
        }
        h = Math.max(halfway && toStop ? Math.min(h, hmax) : 0, hs * Math.min(5, Math.max(0.2, 0.9 * Math.pow(Math.max(errn, 1e-10), -0.2))));
        // stiff? (Hairer & Wanner, §IV.2: the last two stages stand at the same instant; how much f differs between
        // them, next to how much x does, is the fastest rate of the system. The step stays at the limit of
        // stability of the method, h·λ ≈ 3.3 (a little under it on average), step after step: accuracy would allow a
        // longer one; a step chosen for its accuracy has h·λ below 1.5.) Changing method
        // is worth it only if many such steps are left.
        if (n) {
          let a = 0, b2 = 0;
          for (let i = 0; i < n; i++) { const p = k7[i] - k6[i], q = xn[i] - xt[i]; a += p * p; b2 += q * q; }
          if (b2 > 0 && hs * Math.sqrt(a / b2) > 2.5) { easyN = 0; if (++stiffN >= 15 && (tEnd - t) / hs > 500) { impl = true; stiffN = 0; rad.reset(); after = 0; } }
          else if (stiffN && ++easyN >= 6) { stiffN = 0; easyN = 0; }
        }
        for (let i = 0; i < n; i++) {
          const yd = xn[i] - x[i], bs = hs * k1[i] - yd;
          rc[0][i] = x[i]; rc[1][i] = yd; rc[2][i] = bs; rc[3][i] = yd - hs * k7[i] - bs;
          rc[4][i] = hs * (D1 * k1[i] + D3 * k3[i] + D4 * k4[i] + D5 * k5[i] + D6 * k6[i] + D7 * k7[i]);
        }
        dense = interp5;
      } else {
        if (method === 'euler') for (let i = 0; i < n; i++) xn[i] = x[i] + hs * k1[i];
        else {
          for (let i = 0; i < n; i++) xt[i] = x[i] + hs / 2 * k1[i];
          rhs(t + hs / 2, xt, k2);
          for (let i = 0; i < n; i++) xt[i] = x[i] + hs / 2 * k2[i];
          rhs(t + hs / 2, xt, k3);
          for (let i = 0; i < n; i++) xt[i] = x[i] + hs * k3[i];
          rhs(t + hs, xt, k4);
          for (let i = 0; i < n; i++) xn[i] = x[i] + hs / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
        }
        rhs(t + hs, xn, k7);
        dense = interpH(hs);
      }
      // state events inside the step?
      if (nd || nh || sys.zcs.some((z) => z.iv || z.g.slope)) setPoly(t, hs);
      sys.evalOut(t + hs, xn);
      readZc(g1);
      let fired = stepEvents(t, hs);
      // A block that jumps or turns a corner by itself (a threshold, an absolute value: no action of an event changes it) is
      // already on its other side for the part of the step that lies beyond: what the method has averaged is a mixture of
      // both sides, and the estimate of the error does not see all of it. The step is made again, up to there.
      if (n && cuts < 5 && fired.length) {
        const th = Math.min(...fired.map((f) => f.hi)), first = fired.filter((f) => f.hi <= th + 1e-9), lo = Math.min(...first.map((f) => f.lo));
        const to = Math.min(t + lo * hs, tstop - 2 * tRes(t));           // (never on the end of the run itself, where the block has jumped already)
        if (first.some((f) => !sys.zcs[f.k].h) && to - t > 4 * tRes(t)) {
          cut = to; cuts++; res.stats.rejected++;
          fsal = vari;
          if (rad) rad.reset();
          continue;
        }
      }
      if (nd) {
        const tp = overlooked(t, hs, hs * fired.reduce((m, f) => Math.min(m, f.lo), 1));
        if (tp < Infinity) {                                           // the step is made again, and ends there
          h = tp - t; res.stats.rejected++; fsal = true; again++;
          if (rad) rad.reset();
          continue;
        }
        again = 0;
      }
      // it has been: the crossing is where it was seen, or a hair further
      if (toCut && toStop) {
        cut = NaN;
        if (!fired.length) { const w = Math.min(Math.max(2 * tRes(t), Math.min(0.05 * hs, 1e-6 * tEnd)), Math.min(tEnd, c.thi) - t - hs); if (w > 0) fired = beyond(t, hs, 1 + w / hs); }
        if (fired.length) toStop = false;
      } else if (!(cut > t + hs)) { cut = NaN; cuts = 0; }
      res.stats.steps++;
      const thEv = fired.reduce((m, f) => Math.min(m, f.hi), 2);
      const tOld = t;
      let event = null;
      if (fired.length) {
        const first = fired.filter((f) => f.hi <= thEv + 1e-9);
        event = { th: thEv, lo: Math.min(...first.map((f) => f.lo)), list: first };
      }
      const thEnd = event ? event.th : 1, tNew = tOld + thEnd * hs;
      // output points of the uniform grid inside the step
      while (kOut <= nOut && kOut * dtOut < tNew - 1e-12 * tEnd) {
        const tk = kOut * dtOut;
        dense((tk - tOld) / hs, xi); sys.evalOut(tk, xi);
        if (noValue(tk)) break;
        record(tk);
        kOut++;
      }
      if (res.error) break;
      if (kOut <= nOut && Math.abs(kOut * dtOut - tNew) <= 1e-12 * tEnd) kOut++;
      if (event) {
        // a point just before; then the event itself. An event that changes something (mode, reset) is
        // processed just before the crossing, so that its switching function is still on the old side and the
        // next crossing is seen even if it comes within one step (bouncing ball); a plain corner is passed.
        const acts = event.list.some((f) => sys.zcs[f.k].h);
        dense(event.lo, xi); sys.evalOut(tOld + event.lo * hs, xi);
        if (noValue(tOld + event.lo * hs)) break;
        record(tOld + event.lo * hs);
        if (acts) { x.set(xi); t = tOld + event.lo * hs; } else { dense(event.th, xi); x.set(xi); t = tNew; }
        sys.evalOut(t, x);
        let changed = false;
        cut = NaN; cuts = 0;
        if (acts) {
          readZc(g1);
          const before = Int8Array.from(g1, sgn), ev0 = res.events.length;
          for (const f of event.list) { const z = sys.zcs[f.k]; if (z.h) { z.h(c); changed = true; } res.events.push({ t, block: z.block }); }
          if (cascade(before)) break;
          // an integrator reset alone, by a signal that depends on it, may come to rest (two that are reset together
          // — bodies that hit each other — go on moving together: holding each one would be wrong)
          if (sys.rests.size) {
            const ids = new Set(res.events.slice(ev0).map((e) => e.block).filter((b) => sys.trig.has(b))), b = ids.values().next().value, f = ids.size === 1 && sys.rests.get(b);
            if (f && sys.trig.get(b).has(b)) { sys.evalOut(t, x); f(c); }
          }
          passCrossing(event, hs);
        } else for (const f of event.list) res.events.push({ t, block: sys.zcs[f.k].block });
        sys.evalOut(t, x);
        if (badValue(t)) break;
        record(t);
        const newSide = event.list.map((f) => sgn(g1[f.k]));
        resetSigns();
        if (!changed) event.list.forEach((f, q) => { if (sg[f.k] === 0) sg[f.k] = newSide[q]; });
        fsal = false;
        if (vari) h = Math.min(h, Math.max(hs * thEnd, 1e-6 * tEnd));
        if (rad) rad.reset();
        if (crowded(event.list[0].k)) break;
        continue;
      }
      x.set(xn); t = toStop ? tstop : tNew;
      for (let k = 0; k < nz; k++) { const s1 = sgn(g1[k]); if (s1 !== 0) sg[k] = s1; }
      g0.set(g1);
      if (vari) { k1.set(k7); fsal = true; } else fsal = false;
      sys.evalOut(t, x);
      if (badValue(t)) break;
      record(t);
      if (toStop && !halfway && (t < tEnd || c.thi <= tEnd * (1 + 1e-12)) && advanceTimeEvent()) break;     // (an instant where something jumps is processed even when it ends the simulation)
    }
    // An event is processed just before its crossing. When nothing that was reset acts on the signal that triggers
    // (a clock, a counter: sys.trig, the blocks upstream of the trigger), the same crossing is still ahead, less than
    // the width of the bisection away: it is passed here, or it would be processed again and again. Everywhere else
    // (a ball that bounces) the crossing is watched as before: two bodies must never go through each other.
    function passCrossing(ev, hs) {
      const acts = ev.list.filter((f) => sys.zcs[f.k].h), done = acts.map((f) => sys.zcs[f.k].block);
      const free = acts.filter((f) => { const up = sys.trig.get(sys.zcs[f.k].block); return up && !done.some((b) => up.has(b)); });
      const dt = Math.min(2 * (Math.max(...acts.map((f) => f.hi)) - ev.lo) * hs, Math.min(tEnd, c.thi) - t);
      if (!free.length || !(dt > 0)) return;
      rhs(t, x, k1);
      for (let i = 0; i < n; i++) xi[i] = x[i] + dt * k1[i];
      sys.evalOut(t + dt, xi);
      // (also when it reads as passed already: a loop is solved to its last digit, and that one may say so and then not)
      if (free.some((f) => sys.zcs[f.k].g(c) > 0)) { x.set(xi); t += dt; }
    }
    /** The switching functions that change sign inside the step just made (from t, of length hs; g1: their values at its
     *  end) → [{ k, lo, hi }], lo and hi being fractions of the step: for each, its first change of sign, if it falls
     *  in the same piece as the first of all.
     *  The two ends are not enough: a signal that crosses and comes back has the same sign at both, and the step is
     *  chosen for the precision of the states, that may not move at all while the signal turns. So the functions are
     *  looked at over the whole step, by their ranges (js/ranges.js): what remains when each piece of it is proved to hold
     *  no crossing, or one only, is the first crossing. One that has no range (the weather upstream) is
     *  read at a quarter, a half and three quarters, and where it comes nearer to zero and goes away again its nearest
     *  point is looked for.
     *  A value smaller than the error it is known with has no sign there: a state is only known to the tolerance
     *  of the integration. At the end of the step, where the run goes on from, any sign counts.
     *  With a fixed step (Euler, RK4) the curve between two points is not known well enough, and the step is the
     *  choice of the user: only what depends on the sources alone is read inside. */
    function stepEvents(t, hs) {
      if (!nz) return [];
      const TH = [0], G = [g0], SG = [sg];
      const watch = vari ? null : sys.zcs.map((z) => z.exo), plain = [];
      const noise = (z) => { let sc = 0; for (const i of z.sc) { const q = Math.abs(y[i]); if (q > sc && q < Infinity) sc = q; } return z.exo ? 1e-12 * sc : 0.1 * rtol * sc + atol; };
      const point = (th) => {
        dense(th, xi); sys.evalOut(t + th * hs, xi);
        const g = new Float64Array(nz), s = new Int8Array(nz);
        for (let k = 0; k < nz; k++) {
          const z = sys.zcs[k], v = g[k] = z.g(c);
          s[k] = (watch && !watch[k]) || !(Math.abs(v) > noise(z)) ? 0 : sgn(v);
        }
        return [g, s];
      };
      const put = (th, q) => { if (TH.includes(th)) return; let j = TH.length; while (TH[j - 1] > th) j--; TH.splice(j, 0, th); G.splice(j, 0, q[0]); SG.splice(j, 0, q[1]); };
      let te = old(t + hs);
      for (let k = 0; k < nz; k++) if (!watch || watch[k]) { if (!sys.zcs[k].iv || given(sys.zcs[k]) || !proved(k)) plain.push(k); }
      if (plain.length) for (const th of [0.25, 0.5, 0.75]) put(th, point(th));
      // with a fixed step, what depends on a state is not looked for inside, but a crossing and its return are said
      if (watch) for (let k = 0; k < nz; k++) { const z = sys.zcs[k], s = sgn(g1[k]), low = noise(z); if (!watch[k] && z.iv && s && s === sg[k] && !given(z)) { const v = outside({ f: z, block: z.says, tired: 0 }, t, te, s > 0 ? -low : -Infinity, s > 0 ? Infinity : low, hs); if (v < Infinity) warn('coarse', v, z.says); } }
      TH.push(1); G.push(g1); SG.push(Int8Array.from(g1, sgn));
      if (plain.length) {
        const T0 = TH.slice(), V = G.slice(), m = T0.length - 1;
        for (const k of plain) {
          for (let j = 1; j < m; j++) {
            const s = sgn(V[j][k]), a = s * V[j - 1][k], b = s * V[j][k], d = s * V[j + 1][k];
            if (!s || !(a > 0) || !(d > 0)) continue;
            // the parabola through three points: where it is lowest. Inside an end piece, it is that one that is looked into
            const ta = T0[j - 1], tb = T0[j], td = T0[j + 1], p = (tb - ta) * (b - d), q = (tb - td) * (b - a), den = p - q;
            const tv = den !== 0 ? tb - ((tb - ta) * p - (tb - td) * q) / (2 * den) : NaN;
            if (b < a && b <= d || b <= a && b < d) dip(k, s, ta, tb, td, b, tv);
            else if (j === 1 && a < b && tv > ta && tv < tb) dip(k, s, ta, tv, tb, null, tv, a);
            else if (j === m - 1 && d < b && tv > tb && tv < td) dip(k, s, tb, tv, td, null, tv, d);
          }
        }
      }
      // from the left, the first crossing of the function k up to te, where one is already known of: the step is cut in pieces until each
      // is on one side of zero or goes one way only. Kept as points: the ends of the pieces where the sign has changed. false: too much work
      function proved(k) {
        const z = sys.zcs[k], todo = [te], low = noise(z), tiny = Math.max(4 * tRes(t), 1e-12 * hs);
        let a = t, last = sg[k], work = 2000;
        while (todo.length) {
          const b = todo[todo.length - 1], w = b - a, R = z.iv(a, b), r0 = R[0], r1 = R[1];
          let one = r0 > 0 || r1 < 0 || R[2] >= 0 || R[3] <= 0 || w <= tiny || (r0 >= -low && r1 <= low);
          if (!one) { const q = Math.max(-R[2], R[3]), V = q < Infinity ? z.iv(a + w / 2, a + w / 2) : null; one = !!V && (V[0] > q * w / 2 || V[1] < -q * w / 2); }
          if (!one) { if (--work < 0) { z.tired++; waste += 2000; warn('unsure', t, z.says); return false; } todo.push(a + w / 2); continue; }
          todo.pop(); a = b;
          if (!todo.length && te === old(t + hs)) return true;                  // (the end of the step is read anyway)
          if ((r0 > 0 && last > 0) || (r1 < 0 && last < 0)) continue;
          const th = (b - t) / hs, q = point(th), s = q[1][k];
          if (!s || s === last) continue;
          put(th, q);
          if (z.dir > 0 ? s > 0 : z.dir < 0 ? s < 0 : last) { te = b; return true; }
          last = s;
        }
        return true;
      }
      // the lowest point of s·g between ta and td, tb being lower than both: kept as one more point if the sign changes there
      function dip(k, s, ta, tb, td, b, tv, edge) {
        let th = tv > ta && tv < td ? tv : (ta + td) / 2;
        for (let it = 0; it < 40; it++) {
          if (b != null && Math.abs(th - tb) < 1e-3 * (td - ta)) th = td - tb > tb - ta ? tb + 0.1 * (td - tb) : tb - 0.1 * (tb - ta);
          const q = point(th), v = s * q[0][k];
          if (q[1][k] === -s) { put(th, q); return; }
          if (!(Math.abs(v) < Infinity)) return;
          if (b == null) { if (!(v < edge)) return; b = v; tb = th; } else if (v < b) { const gain = b - v; if (th > tb) ta = tb; else td = tb; tb = th; b = v; if (it > 1 && gain < 1e-3 * b) return; } else if (th > tb) td = th; else ta = th;
          if ((td - ta) * hs < 4 * tRes(t)) return;
          th = td - tb > tb - ta ? tb + 0.381966 * (td - tb) : tb - 0.381966 * (tb - ta);
        }
      }
      return crossings(t, hs, TH, G, SG, sg, watch);
    }
    /** The last instant before b: a source that jumps at b is still on its old side. */
    function old(b) { return b * (1 - 2.3e-16); }
    /** The states over the step just made, as polynomials of degree 4 of the fraction of the step (all the methods give one). */
    function setPoly(t, hs) {
      const A = sys.poly.a || (sys.poly.a = new Float64Array(5 * n));
      sys.poly.t = t; sys.poly.h = hs; c.stamp++;
      if (!vari) { for (let i = 0; i < n; i++) { const k = 5 * i, d = xn[i] - x[i], p = hs * k1[i], q = hs * k7[i]; A[k] = x[i]; A[k + 1] = p; A[k + 2] = 3 * d - 2 * p - q; A[k + 3] = p + q - 2 * d; A[k + 4] = 0; } return; }
      if (dense === interp5) { for (let i = 0; i < n; i++) { const k = 5 * i, a = rc[2][i], b = rc[3][i], d = rc[4][i]; A[k] = rc[0][i]; A[k + 1] = rc[1][i] + a; A[k + 2] = b + d - a; A[k + 3] = -b - 2 * d; A[k + 4] = d; } return; }
      for (let q = 0; q < 5; q++) { dense(q / 4, xi); for (let i = 0; i < n; i++) A[5 * i + q] = xi[i]; }
      for (let i = 0; i < n; i++) {
        const k = 5 * i, p0 = A[k], d1 = A[k + 1] - p0, d2 = A[k + 2] - p0, d3 = A[k + 3] - p0, d4 = A[k + 4] - p0;
        A[k + 1] = 16 * d1 - 12 * d2 + 16 / 3 * d3 - d4;
        A[k + 2] = -208 / 3 * d1 + 76 * d2 - 112 / 3 * d3 + 22 / 3 * d4;
        A[k + 3] = 96 * d1 - 128 * d2 + 224 / 3 * d3 - 16 * d4;
        A[k + 4] = -128 / 3 * d1 + 64 * d2 - 128 / 3 * d3 + 32 / 3 * d4;
      }
    }
    /** Did the step (from t, over w) go over something it has not seen? The method reads what drives a state at a few points, and
     *  its estimate of the error knows nothing else: a pulse between two of them is left out, however high. So the range of
     *  what drives it is compared with the values that were read. → an instant where it is clearly outside them (Infinity: none).
     *  « Clearly »: by more than a third of what they span, and enough to count in the state. With a fixed step nothing is made again:
     *  the largest excursion is kept, and the end of the run says if the step was too long for the signal. */
    function overlooked(t, hs, w) {
      const b = old(t + w);
      let tp = Infinity;
      // The estimate of the error is a sum of positive and negative terms: a narrow pulse in the right place cancels it. So the slope
      // of the curve found is compared, at three more points, with what it should follow (where that is known: next to a jump its range is not a point).
      if (vari && w === hs) for (let q = 0; q < nd; q++) {
        const d = dv[q], A = sys.poly.a, k = 5 * d.i, sc = atol + rtol * Math.max(Math.abs(x[d.i]), Math.abs(xn[d.i]));
        for (const th of [0.13, 0.52, 0.67]) { const R = d.f.iv(t + th * hs, t + th * hs), p = A[k + 1] + th * (2 * A[k + 2] + th * (3 * A[k + 3] + th * 4 * A[k + 4])); if (Math.abs(p - hs * (R[0] + R[1]) / 2) > 100 * sc && hs * (R[1] - R[0]) < sc && hs > 1e-9 * tEnd && again < 300) return t + hs / 2; }
      }
      for (let q = 0; q < nd; q++) {
        const d = dv[q];
        if (given(d)) continue;
        if (Math.abs(x[d.i]) > xtop[d.i]) xtop[d.i] = Math.abs(x[d.i]);
        if (dlo[q] < rlo[q]) rlo[q] = dlo[q];
        if (dhi[q] > rhi[q]) rhi[q] = dhi[q];
        const m = vari ? 0.35 * (dhi[q] - dlo[q]) + (atol + rtol * xtop[d.i]) / w : Math.max(0.25 * (rhi[q] - rlo[q]), d.out || 0, 100 * (atol + rtol * xtop[d.i]) / w);
        const v = outside(d, t, Math.min(b, tp), dlo[q] - m, dhi[q] + m, w);
        if (!(v < Infinity)) continue;
        if (vari) { if (v - t > 1e-9 * w && v - t > 4 * tRes(t) && v < b - 1e-6 * w) { if (again < 300) tp = v; else warn('unsure', t, d.block); } } else { const R = d.f.iv(v, v), e = Math.max(R[0] - dhi[q], dlo[q] - R[1]); if (e > (d.out || 0)) { d.out = e; d.at = v; } }
      }
      return tp;
    }
    function outside(d, a, end, lo, hi, w) {
      const t0 = a, todo = [end], f = d.f, tiny = 1e-9 * w, at = (q) => { const R = f.iv(q, q); return R[0] > hi || R[1] < lo; };
      let work = 400;
      while (todo.length) {
        const b = todo[todo.length - 1], R = f.iv(a, b), l = b - a;
        if (R[0] >= lo && R[1] <= hi) { todo.pop(); a = b; continue; }
        if (R[2] >= 0 || R[3] <= 0) { if (at(b)) return b; if (a > t0 && at(a)) return a; todo.pop(); a = b; continue; }      // (one way only: between its two ends)
        const q = Math.max(-R[2], R[3]), m = a + l / 2, V = f.iv(m, m), v0 = V[0], v1 = V[1];
        if (v0 > hi || v1 < lo) return m;
        if ((v0 - q * l / 2 >= lo && v1 + q * l / 2 <= hi) || l <= tiny) { todo.pop(); a = b; continue; }
        if (--work < 0) { waste += 400; d.tired++; if (given(d)) warn('unsure', a, d.block); else if (vari) return t0 + w / 4; return Infinity; }        // (nothing proved: a shorter step, a few times)
        todo.push(m);
      }
      return Infinity;
    }
    /** The same just after the end of the step, up to the fraction `to` of it (1 + a little). */
    function beyond(t, hs, to) {
      dense(to, xi); sys.evalOut(t + to * hs, xi);
      const g = new Float64Array(nz); readZc(g);
      const at1 = Int8Array.from(g1, (v, k) => sgn(v) || sg[k]);
      return crossings(t, hs, [1, to], [g1, g], [at1, Int8Array.from(g, sgn)], at1, null);
    }
    function crossings(t, hs, TH, G, SG, from, watch) {
      const fired = [], cur = Int8Array.from(from);
      for (let j = 1; j < TH.length && !fired.length; j++) for (let k = 0; k < nz; k++) {
        const s1 = SG[j][k], z = sys.zcs[k];
        if (!s1) continue;
        const cross = z.dir > 0 ? cur[k] <= 0 && s1 > 0 : z.dir < 0 ? cur[k] >= 0 && s1 < 0 : cur[k] * s1 < 0;
        cur[k] = s1;
        if (!cross) continue;
        // bisection: lo keeps the old side, hi the new side
        let a = j - 1;
        while (a > 0 && (sgn(G[a][k]) === s1 || (watch && !watch[k]))) a--;
        let lo = TH[a], hi = TH[j];
        for (let it = 0; it < 60 && (hi - lo) * hs > tRes(t); it++) {
          const mid = (lo + hi) / 2;
          dense(mid, xi); sys.evalOut(t + mid * hs, xi);
          if (sgn(z.g(c)) === s1) hi = mid; else lo = mid;
        }
        fired.push({ k, lo, hi });
      }
      return fired;
    }
    /** A signal without a value at a point that is kept: the run ends there, with an error and not with a curve that has a hole. */
    function noValue(t) {
      if (!sys.loops.some((L) => L.state.fail)) { let ok = true; for (let i = 0; i < ny; i++) if (!isFinite(y[i])) { ok = false; break; } if (ok) return false; }
      return badValue(t);
    }
    /** After a jump (a source edge, a reset, a mode change): the switching functions that jumped across zero fire at
     *  once, and so on until nothing fires any more. Each round compares with the signs from before the actions of the
     *  round before it: what they have just made jump must fire in its turn. The actions of one round all read the
     *  signals as they were before it. → true when it never ends (the error is set) */
    function cascade(before) {
      const crossed = (z, a, b) => (z.dir > 0 ? a <= 0 && b > 0 : z.dir < 0 ? a >= 0 && b < 0 : a * b < 0);
      const ev0 = res.events.length;
      let last = -1;
      for (let it = 0; it < 1000; it++) {
        sys.evalOut(t, x);
        const list = [];
        for (let k = 0; k < nz; k++) {
          const z = sys.zcs[k], now = sgn(z.g(c));
          if (z.h && crossed(z, before[k], now)) list.push(k);
          if (now) before[k] = now;
        }
        if (!list.length) return false;
        for (const k of list) { sys.zcs[k].h(c); res.events.push({ t, block: sys.zcs[k].block }); last = k; }
      }
      res.events.length = Math.min(res.events.length, ev0 + 50);      // (it turns round: its beginning says it all)
      fail('evloop', t, []); res.error.block = sys.zcs[last].block;
      return true;
    }
    /** Is the run getting nowhere because of its events? Called at each of them; → true when it ends there.
     *  Many events close together are no reason to stop: a light mass caught between a wall and a heavy one hits them
     *  thousands of times in a few thousandths of a second, and then leaves. What is, over the last 60 of them:
     *  - the time has not moved, next to what an event is located with;
     *  - they come closer and closer, and the sum of all the intervals still to come, if they go on shrinking as they do
     *    (a geometric series), is nothing next to the run: the instant where they pile up is there (Zeno);
     *  Otherwise only the amount of work ends the run, and the message says that and nothing else. */
    function crowded(k) {
      const gap = t - lastEvT;
      lastEvT = t; evT[nEv++ % 61] = t;
      evBurst = gap < 1e-7 * tEnd ? evBurst + 1 : 0;
      if (evBurst > 60) {
        const at = (q) => evT[(nEv - 1 - q + 61 * 2) % 61], all = at(0) - at(60), late = at(0) - at(30), r = late / (all - late);
        if (all <= 1000 * tRes(t) || (r < 1 && late * r / (1 - r) < 1e-9 * tEnd)) { piledUp(); return true; }
      }
      if (evBurst > 50000 || nEv > 100000) { fail('toomanyev', t, [nEv]); res.error.block = sys.zcs[k].block; return true; }
      return false;
    }
    function piledUp() {
      const ids = [...new Set(res.events.slice(-60).map((e) => e.block))], b = ids.find((id) => sys.trig.has(id));
      if (b == null) { fail('chatter', t, []); res.error.block = ids[ids.length - 1]; return; }
      const s = sys.states.find((q) => q.block === b);
      // (a reset to the value it already has: the event is there again at once, and for ever)
      if (c.jump === 0) { fail('sameval', t, []); res.error.block = b; return; }
      res.stopped = { t, block: b, why: 'resets', name: s ? s.name : '' };
    }
    /** An instant known in advance where something jumps. → true when the run ends there (an error, that is set) */
    function advanceTimeEvent() {
      // the sources jump: same instant, new interval, a second point
      { const who = sys.switched(t); for (const block of who.length ? who : [null]) res.events.push({ t, block, time: true }); }
      const before = Int8Array.from(sg);
      for (let k = 0; k < nz; k++) { const s1 = sgn(sys.zcs[k].g(c)); if (s1 !== 0) before[k] = s1; }
      c.tlo = c.thi; c.thi = sys.nextTev(c.tlo);
      if (!(c.thi > c.tlo)) c.thi = Infinity;
      if (isHit(t)) sys.sample(t, x, false);
      if (cascade(before)) return true;
      sys.evalOut(t, x);
      if (badValue(t)) return true;
      record(t);
      resetSigns();
      fsal = false;
      if (vari) h = Math.min(h, Math.max(1e-4 * tEnd, (c.thi - c.tlo) / 20));
      if (rad) rad.reset();
      return false;
    }
    /** Only the instants k·Δt are kept. The solver has recorded more (the end of each of its steps, both sides
     *  of each event); at an instant where something jumps, the value after the jump is the sample. */
    function uniform() {
      const T = res.t, m = T.length, tol = 4e-12 * tEnd, pick = [];        // pick: [index, weight of the next point]
      let i = 0;
      for (let k = 0; k <= nOut; k++) {
        const tk = k * dtOut;
        while (i < m && T[i] < tk - tol) i++;
        if (i >= m) break;
        if (T[i] <= tk + tol) { while (i + 1 < m && T[i + 1] <= tk + tol) i++; pick.push([i, 0, tk]); }
        else if (i > 0) pick.push([i - 1, (tk - T[i - 1]) / (T[i] - T[i - 1]), tk]);      // (not expected: between two recorded points)
      }
      // what the samples do not show: res.miss[signal] = the Δt it would take
      res.miss = {};
      for (let q = 0; q < ny; q++) { const need = missed(T, res.Y[q], pick); if (need) res.miss[q] = need; }
      const take = (a) => { const out = new Float64Array(pick.length); for (let q = 0; q < pick.length; q++) { const [j, w] = pick[q]; out[q] = w ? a[j] + w * (a[j + 1] - a[j]) : a[j]; } return out; };
      res.Y = res.Y.map(take);
      res.modes = res.modes.map((a) => pick.map(([j]) => a[j]));
      res.t = Float64Array.from(pick, (q) => q[2]);
      res.dt = dtOut;
    }
    /** Is there something of the signal a between the samples (pick) that they do not show? Between two of them the run went
     *  through other instants: if the signal left the two sampled values there by more than 5 % of its whole amplitude, yes.
     *  → 0, or the Δt that would show it: twenty points in a cycle (the short ones of the signal, were there one in ten of
     *  them); ten in the pulse when it does not repeat. A signal that repeats and has its twenty points is left in peace:
     *  a square wave always has some pulse narrower than the others. */
    function missed(T, a, pick) {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < a.length; i++) { const v = a[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      const amp = hi - lo, tol = 0.05 * amp;
      if (!(amp > 1e-6 * Math.max(Math.abs(lo), Math.abs(hi)))) return 0;
      let hid = false;
      for (let k = 1; k < pick.length && !hid; k++) {
        const i0 = pick[k - 1][0], i1 = pick[k][0]; if (i1 - i0 < 2) continue;
        const u = Math.max(a[i0], a[i1]) + tol, d = Math.min(a[i0], a[i1]) - tol;
        for (let i = i0 + 1; i < i1; i++) if ((a[i] > u || a[i] < d) && T[i + 1] - T[i - 1] > 1e-9 * dtOut) { hid = true; break; }   // (a value of a single instant is not something to see)
      }
      if (!hid) return 0;
      // its turns: the instants where it has gone back by more than that
      const turns = [], cycles = []; let dir = 0, top = a[0], bot = a[0], short = Infinity;
      for (let i = 1; i < a.length; i++) {
        const v = a[i];
        if (v > top) top = v; if (v < bot) bot = v;
        if (dir <= 0 && v > bot + tol) { dir = 1; top = v; turns.push(T[i]); } else if (dir >= 0 && v < top - tol) { dir = -1; bot = v; turns.push(T[i]); }
      }
      for (let i = 1; i < turns.length; i++) { const w = turns[i] - turns[i - 1]; if (w > 0 && w < short) short = w; if (i > 1) cycles.push(turns[i] - turns[i - 2]); }
      if (cycles.length >= 20) {
        cycles.sort((p, q) => p - q);
        const need = cycles[Math.floor(cycles.length / 10)] / 20;
        if (need > 0) return dtOut <= 1.05 * need ? 0 : need;
      }
      return Math.min(short / 10, dtOut / 2);
    }
    function finish() {
      for (let q = 0; q < nd; q++) { const d = dv[q]; if (!vari && !res.error && d.out > 0.25 * (Math.max(0, rhi[q] - rlo[q]) + d.out)) warn('coarse', d.at, d.block); d.out = 0; }
      const tLast = res.t.length ? res.t[res.t.length - 1] : 0;
      uniform();
      res.xEnd = Float64Array.from(x); res.dEnd = c.d.slice(); res.tEndReached = tLast;
      if (sys.loops.length) { res.stats.loopSolves = sys.algStats.solves; res.stats.loopIters = sys.algStats.iters; }
      return res;
    }
    if (c.halt != null && !res.stopped && !res.error) res.stopped = { t, block: c.halt };
    return finish();
  }

  // ---------------------------------------------------------------------------------------------------
  // Linearization around a point: A = ∂f/∂x by perturbation, eigenvalues, equilibrium by Newton
  // ---------------------------------------------------------------------------------------------------
  function jacobian(sys, t, x) {
    const n = sys.nx, f0 = new Float64Array(n), f1 = new Float64Array(n), xp = Float64Array.from(x), A = Array.from({ length: n }, () => new Array(n).fill(0));
    sys.c.lin = true;                                                  // (a block that remembers its output: js/blocks.js, rateSim)
    sys.rhs(t, x, f0);
    for (let j = 0; j < n; j++) {
      const dxj = 1e-6 * Math.max(1e-3, Math.abs(x[j]));
      xp[j] = x[j] + dxj; sys.rhs(t, xp, f1);
      const fp = Float64Array.from(f1);
      xp[j] = x[j] - dxj; sys.rhs(t, xp, f1);
      for (let i = 0; i < n; i++) A[i][j] = (fp[i] - f1[i]) / (2 * dxj);
      xp[j] = x[j];
    }
    sys.c.lin = false;
    return { A, f0 };
  }
  function solveLin(A, b) {
    const n = b.length, M = A.map((r, i) => r.concat([b[i]]));
    for (let k = 0; k < n; k++) {
      let p = k;
      for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
      if (Math.abs(M[p][k]) < 1e-300) return null;
      [M[k], M[p]] = [M[p], M[k]];
      for (let i = k + 1; i < n; i++) { const f = M[i][k] / M[k][k]; for (let j = k; j <= n; j++) M[i][j] -= f * M[k][j]; }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  }
  /** Dynamics at the end of a run: equilibrium (Newton from the last state), A there, eigenvalues. */
  function dynamics(sys, res) {
    const n = sys.nx;
    if (!n || !res || res.error) return null;
    if (sys.sampled || sys.hcap < Infinity) return null;      // eigenvalues of A alone would not describe a sampled or delayed system
    const t = res.tEndReached;
    sys.c.d = res.dEnd.slice(); sys.c.tlo = t - 1e-9; sys.c.thi = Infinity;
    let x = Float64Array.from(res.xEnd), eq = false;
    for (let it = 0; it < 20; it++) {
      const { A, f0 } = jacobian(sys, t, x);
      let nf = 0;
      for (let i = 0; i < n; i++) nf = Math.max(nf, Math.abs(f0[i]));
      if (nf < 1e-9 * (1 + Math.max(...Array.from(x, Math.abs)))) { eq = true; break; }
      const dx = solveLin(A, Array.from(f0, (v) => -v));
      if (!dx || dx.some((v) => !isFinite(v))) break;
      let big = false;
      for (let i = 0; i < n; i++) { if (Math.abs(dx[i]) > 10 * (1 + Math.abs(res.xEnd[i]))) big = true; }
      if (big) break;
      for (let i = 0; i < n; i++) x[i] += dx[i];
    }
    if (!eq) x = Float64Array.from(res.xEnd);
    const { A } = jacobian(sys, t, x);
    const eig = BQ.eigenvalues(A);
    // linear? the same matrix A away from this point (towards the initial state, and beyond)
    let linear = sys.d0.length === 0, sc = 0;
    for (const r of A) for (const v of r) sc = Math.max(sc, Math.abs(v));
    if (linear) for (const k of [1, -1.5]) {
      const xq = Float64Array.from(x, (v, i) => v + k * ((sys.x0[i] - v) || 0.5 * (1 + Math.abs(v))));
      const B = jacobian(sys, t, xq).A;
      for (let i = 0; i < n && linear; i++) for (let j = 0; j < n; j++) if (!(Math.abs(B[i][j] - A[i][j]) <= 1e-5 * (1 + sc))) { linear = false; break; }
    }
    return { A, eig, x: Array.from(x), eq, linear, states: sys.states.map((s) => s.name) };
  }
  /** ξ and ω0 of a complex pair; τ of a real eigenvalue. */
  function modes(eig) {
    const out = [];
    if (!eig) return out;
    const seen = new Set();
    eig.forEach((l, i) => {
      if (seen.has(i)) return;
      if (Math.abs(l.im) > 1e-9 * (1 + Math.abs(l.re))) {
        const j = eig.findIndex((q, k) => k !== i && !seen.has(k) && Math.abs(q.re - l.re) < 1e-6 * (1 + Math.abs(l.re)) && Math.abs(q.im + l.im) < 1e-6 * (1 + Math.abs(l.im)));
        if (j >= 0) seen.add(j);
        const w0 = Math.hypot(l.re, l.im);
        out.push({ kind: 'pair', re: l.re, im: Math.abs(l.im), w0, xi: -l.re / w0, f: Math.abs(l.im) / (2 * Math.PI), tau: l.re !== 0 ? -1 / l.re : Infinity });
      } else out.push({ kind: 'real', re: l.re, tau: l.re !== 0 ? -1 / l.re : Infinity });
      seen.add(i);
    });
    return out;
  }
  /** Step-response figures of a signal: overshoot [%], 5 % settling time, pseudo-period, final value. */
  function metrics(t, y) {
    const n = t.length;
    if (n < 3) return null;
    const y0 = y[0], yf = y[n - 1], span = yf - y0, tEnd = t[n - 1];
    const R = { final: yf, y0, overshoot: NaN, tr5: NaN, Tp: NaN, settled: false, tPeak: NaN, yPeak: NaN, peaks: [] };
    // settled: the last 10 % of the run stays within 2 % of the total excursion
    let mn = Infinity, mx = -Infinity, lo = Infinity, hi = -Infinity;
    let imn = 0, imx = 0;
    for (let i = 0; i < n; i++) { if (y[i] < mn) { mn = y[i]; imn = i; } if (y[i] > mx) { mx = y[i]; imx = i; } if (t[i] >= 0.9 * tEnd) { if (y[i] < lo) lo = y[i]; if (y[i] > hi) hi = y[i]; } }
    const exc = mx - mn;
    // steady state: the last tenth of the run stays within 2 % of the excursion, and the last quarter within 5 %
    // (a response that still creeps, or still rings, at the end has no final value to measure from)
    let lo4 = Infinity, hi4 = -Infinity;
    for (let i = 0; i < n; i++) if (t[i] >= 0.75 * tEnd) { if (y[i] < lo4) lo4 = y[i]; if (y[i] > hi4) hi4 = y[i]; }
    R.settled = exc === 0 || ((hi - lo) <= 0.02 * exc && (hi4 - lo4) <= 0.05 * exc);
    if (!(Math.abs(span) > 1e-12 * (1 + Math.abs(yf))) || !R.settled) return R;
    const peak = span > 0 ? mx : mn;
    R.overshoot = Math.max(0, (peak - yf) / span * 100);
    R.tPeak = t[span > 0 ? imx : imn]; R.yPeak = peak;
    const band = 0.05 * Math.abs(span);
    let k = n - 1;
    while (k > 0 && Math.abs(y[k] - yf) <= band) k--;
    if (k === 0) R.tr5 = t[0];
    else { const a = Math.abs(y[k] - yf), b = Math.abs(y[k + 1] - yf); R.tr5 = a === b ? t[k + 1] : t[k] + (t[k + 1] - t[k]) * (a - band) / (a - b); }
    // pseudo-period: mean distance between successive maxima of |y − yf| on the same side
    const peaks = [];
    for (let i = 1; i < n - 1; i++) {
      const d = (y[i] - yf) * Math.sign(span);
      if (d > 0 && y[i] !== y[i - 1] && (y[i] - y[i - 1]) * Math.sign(span) > 0 && (y[i + 1] - y[i]) * Math.sign(span) <= 0 && d > 1e-4 * Math.abs(span)) {
        // vertex of the parabola through the three points
        const h1 = t[i] - t[i - 1], h2 = t[i + 1] - t[i], da = y[i] - y[i - 1], dc = y[i] - y[i + 1];
        const den = 2 * (h1 * dc + h2 * da);
        peaks.push(h1 > 0 && h2 > 0 && den !== 0 ? t[i] - (h1 * h1 * dc - h2 * h2 * da) / den : t[i]);
        i++;
      }
    }
    R.peaks = peaks;
    if (peaks.length >= 2) R.Tp = (peaks[peaks.length - 1] - peaks[0]) / (peaks.length - 1);
    return R;
  }
  /** Theory of a second-order response from ξ and ω0 (cahier §5.7). */
  function theory2(xi, w0) {
    if (!(xi > 0 && xi < 1)) return { overshoot: xi >= 1 ? 0 : NaN, Tp: NaN, tr5: xi > 0 ? 3 / (xi * w0) : NaN, approx: true };
    const r = Math.sqrt(1 - xi * xi);
    return { overshoot: 100 * Math.exp(-Math.PI * xi / r), Tp: 2 * Math.PI / (w0 * r), tr5: xi < 0.7 ? 3 / (xi * w0) : NaN, approx: true };
  }

  BQ.engine = { compile, simulate, jacobian, dynamics, modes, metrics, theory2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
