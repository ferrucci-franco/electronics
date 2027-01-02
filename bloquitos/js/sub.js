/* Subsystems: boxes that hold a diagram (docs/CAHIER_BLOQUITOS.md, « Sous-systèmes »).
 *
 *   model.defs = { d1: { name, desc, icon, author, blocks, wires, notes, params, nid, lib, libv, base, … } }
 *   a box      = { type: 'sub', def: 'd1', name, p: { S: 'S1', a: '5' } }      (p: the values of THIS box)
 *
 * The interior of a box is an « original » of the diagram (defs). Two boxes that point to the same original are
 * linked: what is changed inside one changes inside the other; each keeps its own values. Inside, the blocks `inp`
 * and `outp` are the ports, in the order of the list of blocks. Inside too, every line of Paramètres that is a number
 * is a value asked for outside, on the box; the number written there is what a new box starts with.
 *
 * Nothing of this reaches the engine: flat() opens every box and gives a diagram of one level, where each block
 * carries the parameters of its own box (_v values, _d definitions) and a name that is unique (« b2/i4 »).
 *
 * A block of a library is such an original, alone, with those it is made of ({ …, defs, v, grp }). Three places:
 *   « ds46/tank »   a library published with the app (library/*.js, BQ.library)
 *   « my/x3f9… »    « Mes blocs », kept by the browser (js/subui.js), exchanged by file or by link
 *   « new »         the empty subsystem
 * An original that came from one remembers it: lib, libv (the version taken), base (what it was then). So that the
 * app can say that there is a newer one, and never changes anything by itself.
 *
 * Pure (Node: tests/sub.test.js, tools/check.js); the page is in js/subui.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !BQ.blocks) require('./blocks.js');
  const P = BQ.params, E = BQ.expr, BL = BQ.blocks, DEFS = BL.DEFS;
  const X = BQ.sub = {}, copy = (o) => JSON.parse(JSON.stringify(o));
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  X.copy = copy;
  const MAX = 12;                                                   // boxes in boxes: no deeper than this
  /** A name that is not taken yet: « Tank », « Tank 2 »; « u », « u2 ». */
  /** The name of a box over several lines: b.nl holds it as it was cut by hand, b.name is always the same words on one line
   *  (what everything else reads). A name changed since (a copy: « Tank 2 ») keeps its lines when only its end changed. */
  X.oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();
  X.lines = (b) => {
    const nm = String(b.name || ''), cut = typeof b.nl === 'string' && b.nl.includes('\n') ? b.nl.split('\n').map((l) => l.trim()).filter(Boolean) : [], one = cut.join(' ');
    if (cut.length < 2) return [nm];
    if (nm === one) return cut;
    const stem = (s) => s.replace(/\s*\d+$/, ''), last = cut.length - 1;
    if (stem(nm) !== stem(one) || !stem(cut[last])) return [nm];
    cut[last] = stem(cut[last]) + nm.slice(stem(nm).length);
    return cut;
  };
  X.uniq = (base, used) => {
    if (!used.has(base)) return base;
    const m = /^(.*?)\s*\d+$/.exec(base), b = (m && m[1]) || base, sp = /\s/.test(base) || /^\p{Lu}[\p{L}\p{M}]{2,}/u.test(b) ? ' ' : '';
    for (let i = 2; ; i++) if (!used.has(b + sp + i)) return b + sp + i;
  };

  // ---------------------------------------------------------------------------------------------------
  // The three blocks
  // ---------------------------------------------------------------------------------------------------
  // A box knows its ports from its original, which belongs to the diagram: the one on the page, or the one named by
  // within() for the time of a computation on another one (a file that is read, the diagram of another tab).
  let CTX = null;
  X.within = (rt, fn) => { const k = CTX; CTX = rt; try { return fn(); } finally { CTX = k; } };
  const rootOf = () => CTX || (BQ.app && BQ.app.S && BQ.app.S.root) || null;
  /** The original of a box — or, for a cell of the palette, the block of the library or of the diagram it stands for. */
  const defOf = X.defOf = (b) => { const r = rootOf(), D = (r && r.defs) || {}; return D[b.def] || (b.p && (b.p.lib ? X.item(b.p.lib) : D[b.p.def])) || null; };
  const ports = X.ports = (d, type) => (d ? d.blocks.filter((q) => q.type === type) : []);
  const names = (type) => (b) => ports(defOf(b), type).map((q) => q.name || '?');
  DEFS.sub = { fam: 'sub', p: {}, nin: (b) => ports(defOf(b), 'inp').length, nout: (b) => ports(defOf(b), 'outp').length, ins: names('inp'), outs: names('outp'), sim: () => null };
  DEFS.inp = { fam: 'sub', p: {}, nin: () => 0, nout: () => 1, sim: () => null };
  DEFS.outp = { fam: 'sub', p: {}, nin: () => 1, nout: () => 0, sim: () => null };
  X.TYPES = ['sub', 'inp', 'outp'];
  const isPort = X.isPort = (b) => b.type === 'inp' || b.type === 'outp';
  /** The number of a port, as the box counts them from top to bottom (0: a cell of the palette, a block being placed) */
  X.portNo = (b) => { const m = BQ.app && BQ.app.S && BQ.app.S.model; return m ? ports(m, b.type).findIndex((q) => q.id === b.id) + 1 : 0; };
  X.portNames = (d, type) => ports(d, type).map((q) => q.name || '?');
  /** Its width: room for the name of a port on each side of its picture */
  X.width = (b) => { const m = (l) => Math.max(0, ...l.map((s) => s.length)), n = m(DEFS.sub.ins(b)) + m(DEFS.sub.outs(b)); return Math.max(100, 20 * Math.ceil((n * 7 + 66) / 20)); };

  // ---------------------------------------------------------------------------------------------------
  // Going about the diagram
  // ---------------------------------------------------------------------------------------------------
  /** What is seen at the end of a path (ids of boxes): the diagram itself, or the interior of a box; null when it does not exist. */
  const at = X.at = (rt, path) => { let c = rt; for (const id of path) { const b = c.blocks.find((q) => q.id === id && q.type === 'sub'); c = b && rt.defs[b.def]; if (!c) return null; } return c; };
  /** The box at the end of a path */
  X.boxAt = (rt, path) => { const up = path.length ? at(rt, path.slice(0, -1)) : null; return (up && up.blocks.find((q) => q.id === path[path.length - 1])) || null; };
  X.pfx = (path) => path.map((id) => id + '/').join('');
  /** The boxes that show the original k: [{ b, c: the diagram they are in, k: the key of that one, '' for the main one }] (only what is used) */
  X.users = (k, rt) => {
    rt = rt || rootOf();
    const out = [], seen = new Set();
    const go = (c, ck) => { for (const b of c.blocks) if (b.type === 'sub') { if (b.def === k) out.push({ b, c, k: ck }); if (rt.defs[b.def] && !seen.has(b.def)) { seen.add(b.def); go(rt.defs[b.def], b.def); } } };
    go(rt, '');
    return out;
  };
  X.linked = (b) => { const r = rootOf(); return !!(r && r.defs && r.defs[b.def] && X.users(b.def, r).length > 1); };
  /** Is the original `inner` somewhere inside the original k (or k itself)? */
  X.contains = (rt, k, inner) => k === inner || (!!rt.defs[k] && rt.defs[k].blocks.some((b) => b.type === 'sub' && X.contains(rt, b.def, inner)));
  X.newDef = (rt, d) => { let i = 1; while (rt.defs['d' + i]) i++; rt.defs['d' + i] = d; return 'd' + i; };
  /** What a file must not carry: the originals nothing shows, and the values of lines that are gone. */
  X.tidy = (rt) => X.within(rt, () => {
    X.prune(rt);
    for (const c of [rt, ...Object.values(rt.defs)]) for (const b of c.blocks) if (b.type === 'sub' && rt.defs[b.def]) { const ok = new Set(X.fields(rt.defs[b.def]).map((L) => L.name)); for (const n of Object.keys(b.p)) if (!ok.has(n)) delete b.p[n]; }
    return rt;
  });
  X.has = (m) => !!(m && m.blocks.some((b) => b.type === 'sub'));
  /** The originals that nothing shows any more are dropped (those kept to go back to a version are used). */
  X.prune = (rt) => {
    const keep = new Set(), go = (c) => { for (const b of c.blocks) if (b.type === 'sub' && rt.defs[b.def] && !keep.has(b.def)) { keep.add(b.def); go(rt.defs[b.def]); if (rt.defs[b.def].prev && rt.defs[b.def].prev.d) go(rt.defs[b.def].prev.d); } };
    go(rt);
    for (const k of Object.keys(rt.defs)) if (!keep.has(k)) delete rt.defs[k];
  };

  // ---------------------------------------------------------------------------------------------------
  // The values of a box
  // ---------------------------------------------------------------------------------------------------
  const numLines = (d) => [...P.build(d.params).defs.values()].filter((L) => L.isNum && !L.errs.length);
  /** The lines of an original that are asked for outside: those that are a number. For a PID (below) also Ti and Td;
   *  given the box b too, only those in use on that box. */
  X.fields = (d, b) => {
    const L = numLines(d);
    if (!X.isPid(d, L)) return L;
    const out = [];
    for (const q of L) { if (q.name === 'Ts') continue; out.push(q); if (q.name === 'Ki') out.push(TIMES().get('Ti')); if (q.name === 'Kd') out.push(TIMES().get('Td')); }
    return b ? out.filter((q) => X.pidShows(X.pidOf(b), q.name)) : out;
  };
  const lit = X.lit = (L) => L.raw.slice(L.numS, L.numE).replace(/\s+/g, '');
  // ---- The box of a PID (library/std.js). Inside, blocks that anybody may change, and always Kp, Ki, Kd; outside, the
  // choices of this box, b.pid = { T: with Ti and Td instead of Ki and Kd; P, I, D: false when switched off; lim: limits
  // on the output; aw: false without anti-windup }. flat() turns them into the numbers of the interior.
  const PIDL = ['Kp', 'Ki', 'Kd'];
  X.isPid = (d, L) => !!d && (d.kind === 'pid' || d.kind === 'pidz') && PIDL.every((n) => (L || numLines(d)).some((q) => q.name === n));
  X.pidOf = (b) => { const q = isObj(b.pid) ? b.pid : {}; return { T: q.T === true, P: q.P !== false, I: q.I !== false, D: q.D !== false, lim: q.lim === true, aw: q.aw !== false }; };
  X.pidShows = (o, n) => {
    switch (n) {
      case 'Kp': return o.P || (o.T && (o.I || o.D));
      case 'Ki': return o.I && !o.T;
      case 'Ti': return o.I && o.T;
      case 'Kd': return o.D && !o.T;
      case 'Td': return o.D && o.T;
      case 'Tf': return o.D;
      case 'umin': case 'umax': return o.lim;
      case 'Tt': return o.lim && o.aw && o.I;
      default: return true;
    }
  };
  /** Ti and Td as lines of parameters: they exist on the box only. */
  const timesMemo = {};
  const TIMES = () => timesMemo[BQ.lang] || (timesMemo[BQ.lang] = P.build('Ti = 1 [s]  % ' + tr('pid_Ti') + '\nTd = 0.1 [s]  % ' + tr('pid_Td')).defs);
  const NOLIMIT = 1e30;
  /** The values of a PID: from what is written on its box, in `got` (name → the answer of X.value, or a number for a value
   *  that is swept), those of its interior: { ov, dims, bad: [name, code] or null }. Ts: the sampling period, in s. */
  const pidValues = (b, d, got, Ts) => {
    const o = X.pidOf(b), ov = {}, dims = new Map(), num = (n) => (got[n] && !got[n].err ? got[n].ov : NaN), Kp = num('Kp');
    for (const n in got) { ov[n] = num(n); if (got[n].dim) dims.set(n, got[n].dim); }
    let bad = null;
    const need = (n, ok, code) => { if (!bad && X.pidShows(o, n) && got[n] && !got[n].err && !ok(num(n))) bad = [n, code]; };
    need('Ti', (v) => v > 0, 'positive'); need('Td', (v) => v >= 0, 'positive0'); need('Tt', (v) => v > 0, 'positive');
    if (d.kind === 'pid') need('Tf', (v) => v > 0, 'positive'); else need('Tf', (v) => v >= 0, 'positive0');
    if (o.T) {
      const kd = dims.get('Kp');
      for (const [n, q, e] of [['Ki', 'Ti', 'Kp/T'], ['Kd', 'Td', 'Kp*T']]) {
        ov[n] = n === 'Ki' ? Kp / num(q) : Kp * num(q); dims.delete(n);
        // (with a unit on Kp, the two others have theirs)
        if (kd) { const r = P.evalExpr(e, new Map([['Kp', kd], ['T', { s: num(q), d: TIMES().get(q).unit.d }]])); if (!r.err) dims.set(n, r.v); }
      }
    }
    // Ki and Kd written as numbers alone: they are per second and seconds beside Kp, as far as the units of the signals go
    // (js/dims.js) — a guess, that any unit written in the diagram replaces
    const k0 = dims.get('Kp');
    for (const [n, s] of [['Ki', -1], ['Kd', 1]]) if (!dims.has(n)) dims.set(n, { s: ov[n], d: (k0 ? k0.d : BQ.expr.D0).map((v, i) => (i === 2 ? v + s : v)), guess: true });
    const off = (n) => { ov[n] = 0; if (!(dims.get(n) || {}).guess) dims.delete(n); else dims.get(n).s = 0; };
    if (!o.P) off('Kp');
    if (!o.I) off('Ki');
    if (!o.D) off('Kd');
    if (d.kind === 'pid' && !o.D) ov.Tf = 1;
    if (!o.lim) { ov.umin = -NOLIMIT; ov.umax = NOLIMIT; dims.delete('umin'); dims.delete('umax'); }
    if (!X.pidShows(o, 'Tt')) ov.Tt = NOLIMIT;
    if (Ts > 0) ov.Ts = Ts;
    delete ov.Ti; delete ov.Td;
    return { ov, dims, bad };
  };
  const tsOf = (rt, vals) => { const s = rt.sim && rt.sim.Ts, r = P.evalExpr(s != null && String(s).trim() !== '' ? String(s) : '0.1', vals); return r.err || r.v.m ? NaN : r.v.s; };
  /** The number that a line of the interior really has on this box, as a text: of a PID, whatever its form and its choices. */
  X.inSrc = (b, d, L, vs) => {
    if (!X.isPid(d) || (X.pidShows(X.pidOf(b), L.name) && L.name !== 'Ts')) return X.valSrc(b, L);
    const got = {}; for (const q of X.fields(d, b)) got[q.name] = X.value(q, X.valSrc(b, q), vs);
    const v = pidValues(b, d, got, tsOf(rootOf(), vs)).ov[L.name];
    return isFinite(v) ? String(+v.toPrecision(12)) : X.valSrc(b, L);
  };
  /** What to write on the box of a PID to pass from Ki, Kd to Ti, Td (T) or back, the controller staying the same:
   *  { p, pid }, or null when the other form cannot say it (without a proportional gain there is no Ti). */
  X.pidForm = (b, d, vs, T) => {
    const F = new Map(X.fields(d).map((L) => [L.name, L])), src = (n) => X.valSrc(b, F.get(n)), o = X.pidOf(b), p = {}, pid = Object.assign({}, b.pid, { T });
    const at = (s, n) => { const r = X.value(F.get(n), s, vs); return r.err ? NaN : r.ov; }, Kp = at(src('Kp'), 'Kp');
    if (!T) delete pid.T;
    if (!(Kp !== 0) && (o.I || o.D)) return null;
    const br = (s) => (/^[\w.μµ]+$/.test(s) ? s : '(' + s + ')');
    const put = (n, v, e) => {
      if (isFinite(v) && Math.abs(at(src(n), n) - v) <= 1e-9 * Math.abs(v)) return;              // (what was written there before still says it)
      const r = +v.toPrecision(6), all = e.every((s) => /^[-+*/()\d.\s]+$/.test(s));
      p[n] = isFinite(v) && Math.abs(r - v) <= 1e-12 * Math.abs(v) && all ? String(r) : br(e[0]) + e[2] + br(e[1]);
    };
    e1: {
      const a = T ? 'Ki' : 'Ti', z = T ? 'Ti' : 'Ki', v = at(src(a), a);
      if (!o.I) break e1;
      if (v === 0 && T) { pid.I = false; break e1; }
      if (!(v !== 0) || isNaN(v)) return null;
      put(z, Kp / v, [src('Kp'), src(a), '/']);
    }
    if (o.D) { const a = T ? 'Kd' : 'Td', z = T ? 'Td' : 'Kd', v = at(src(a), a); if (isNaN(v)) return null; if (T) put(z, v / Kp, [src(a), src('Kp'), '/']); else put(z, Kp * v, [src('Kp'), src(a), '*']); }
    return { p, pid };
  };
  X.valSrc = (b, L) => (b.p[L.name] == null || String(b.p[L.name]).trim() === '' ? lit(L) : String(b.p[L.name]).trim());
  /** The value written on a box for a line L of its interior, read with the parameters `vs` of the diagram the box is
   *  in: { ov: the number in the unit of the line, dim: the whole value when the line has no unit, bad: [unit wanted,
   *  got], err }. Written with numbers alone, it is in the unit of the line; so is what has no unit beside a line that
   *  has one, as everywhere in the app (js/dims.js); what has a unit is converted. */
  X.value = (L, src, vs) => {
    const r = P.evalExpr(src, vs);
    if (r.err) return { err: r.err };
    if (r.v.m) return { err: { code: 'needscalar', args: [] } };
    const only = [...E.idsOf(r.ast)].every((n) => n in E.CONST), none = E.isDimless(r.v.d);
    if (!L.unit) return { ov: r.v.s, dim: none ? null : r.v };
    if (only || (none && !E.isDimless(L.unit.d))) return { ov: r.v.s };
    return { ov: r.v.s / L.unit.f, bad: E.dimEq(r.v.d, L.unit.d) ? null : [L.unitSrc, BQ.units.dimStr(r.v.d)] };
  };

  // ---------------------------------------------------------------------------------------------------
  // One level
  // ---------------------------------------------------------------------------------------------------
  /** The diagram with every box opened: { blocks, wires, params, sim, ui, notes } for the engine, and
   *    errs    what is wrong in the boxes themselves (a value, an input that nothing feeds), as the engine says it
   *    warns   a value whose unit is not the one of its line, as js/dims.js says it
   *    lost    the inputs left without a wire because a box around them has none: already said by errs
   *    alias   « box:port » → the signal behind it [block, k], or null
   *    scopes  « b2/ » → { pm, vals, defs }: the parameters inside that box
   *    names   « b2/ » → « Tank 1 · »
   *  sweep: { box: path of ids joined by « / », name, v }, or several of them — a value of a box replaced by a number (js/simrun.js). */
  X.flat = (rt, vals, defs, sweep) => X.within(rt, () => {
    const F = { params: rt.params, ui: rt.ui, sim: rt.sim, notes: [], blocks: [], wires: [], errs: [], warns: [], lost: new Set(), alias: new Map(), scopes: new Map(), names: new Map([['', '']]), byId: new Map(), boxes: false };
    // A block that is switched off (b.off) is not computed, nor anything inside a box that is. Whoever reads its signal reads
    // zero: a source of its own, « #0 », there only when it is read.
    const ZERO = ['#0', 0], zero = () => { if (!F.byId.has('#0')) { const z = mk('src', '#0', 0, 0, { kind: 'constante', C: '0' }); F.blocks.push(z); F.byId.set('#0', z); } return ZERO; };
    if (!rt.blocks.some((b) => X.TYPES.includes(b.type)) && rt.blocks.some((b) => b.off)) {
      for (const b of rt.blocks) { F.byId.set(b.id, b); if (!b.off) F.blocks.push(b); }
      for (const w of rt.wires) if (!(F.byId.get(w.to[0]) || {}).off) F.wires.push((F.byId.get(w.from[0]) || {}).off ? Object.assign({}, w, { from: zero() }) : w);
      return F;
    }
    if (!rt.blocks.some((b) => X.TYPES.includes(b.type))) {                                  // (no box: the diagram itself, not even copied)
      F.blocks = rt.blocks; F.wires = rt.wires; for (const b of rt.blocks) F.byId.set(b.id, b);
      return F;
    }
    F.boxes = true;
    const build = (c, pre, par, parId, vs, ds, depth, off) => {
      const x = { c, off, pre, par, parId, vs, ds, sub: new Map(), byId: new Map(c.blocks.map((b) => [b.id, b])), into: new Map(c.wires.map((q) => [q.to[0] + ':' + q.to[1], q.from])) };
      for (const b of c.blocks) {
        const d = b.type === 'sub' ? rt.defs[b.def] : null;
        const no = off || !!b.off;
        if (!d || depth >= MAX) { if (b.type === 'sub' && !no) F.errs.push({ block: pre + b.id, code: 'subdeep', args: [] }); continue; }
        const pm = P.build(d.params), p2 = pre + b.id + '/', pid = X.isPid(d), got = {}, ask = pid ? X.fields(d, b) : null;
        let ov = {}, dims = new Map();
        for (const L of ask || pm.defs.values()) {
          if (!L.isNum || L.errs.length) continue;
          { const w = sweep && [].concat(sweep).find((q) => q.name === L.name && q.box + '/' === p2); if (w) { ov[L.name] = w.v; got[L.name] = { ov: w.v }; continue; } }
          const r = X.value(L, X.valSrc(b, L), vs);
          if (r.err) { if (!no) F.errs.push({ block: pre + b.id, param: L.name, code: r.err.code, args: r.err.args || [] }); continue; }
          ov[L.name] = r.ov; got[L.name] = r;
          if (r.dim) dims.set(L.name, r.dim);
          if (r.bad && !no) F.warns.push({ block: pre + b.id, code: 'box', args: r.bad, param: L.name });
        }
        let at = null;
        if (pid) {
          at = new Map(Object.entries(ov));
          const q = pidValues(b, d, got, tsOf(rt, vals)); ov = q.ov; dims = q.dims;
          if (q.bad && !no) F.errs.push({ block: pre + b.id, param: q.bad[0], code: q.bad[1], args: [] });
        }
        const v2 = P.revalue(pm, ov), d2 = new Map(pm.defs);
        for (const [n, q] of dims) { v2.set(n, q); d2.set(n, Object.assign({}, pm.defs.get(n), { unit: {} }, q.guess ? { guess: true } : {})); }        // (known, for js/dims.js)
        F.names.set(p2, F.names.get(pre) + (b.name || d.name || '') + ' · ');
        F.scopes.set(p2, { vals: v2, defs: d2, pm: Object.assign({}, pm, { vals: v2 }), ask: ask && new Map(ask.map((L) => [L.name, L])), at });
        x.sub.set(b.id, build(d, p2, x, b.id, v2, d2, depth + 1, no));
      }
      return x;
    };
    /** The block a signal really comes from, through as many boxes as it takes */
    const from = (x, src, n) => {
      if (!src || n > 200) return null;
      const b = x.byId.get(src[0]);
      if (!b) return null;
      if (b.off) return ZERO;
      if (b.type === 'inp') return x.par ? from(x.par, x.par.into.get(x.parId + ':' + ports(x.c, 'inp').indexOf(b)), n + 1) : null;
      if (b.type === 'sub') { const y = x.sub.get(b.id), o = y && ports(y.c, 'outp')[src[1]]; return o ? from(y, y.into.get(o.id + ':0'), n + 1) : null; }
      return [x.pre + b.id, src[1]];
    };
    const emit = (x) => {
      for (const b of x.c.blocks) {
        const id = x.pre + b.id;
        if (x.off || b.off) { if (X.TYPES.includes(b.type)) F.alias.set(id + ':0', null); else F.byId.set(id, Object.assign({}, b, { id, _pre: x.pre })); continue; }
        if (b.type === 'sub') {
          for (let i = 0; i < DEFS.sub.nin(b); i++) if (!x.into.has(b.id + ':' + i)) F.errs.push({ block: id, code: 'unconnected', args: [i], port: i });
          for (let k = 0; k < DEFS.sub.nout(b); k++) F.alias.set(id + ':' + k, from(x, [b.id, k], 0));
        } else if (b.type === 'inp') F.alias.set(id + ':0', from(x, [b.id, 0], 0));
        else if (b.type === 'outp') { const s = x.into.get(b.id + ':0'); if (!s) F.errs.push({ block: id, code: 'unconnected', args: [0], port: 0 }); F.alias.set(id + ':0', from(x, s, 0)); }
        else { const q = Object.assign({}, b, { id, _v: x.vs, _d: x.ds, _pre: x.pre }); F.blocks.push(q); F.byId.set(id, q); }
      }
      for (const q of x.off ? [] : x.c.wires) {
        const z = x.byId.get(q.to[0]);
        if (!z || z.off || z.type === 'sub' || z.type === 'outp') continue;
        const s = from(x, q.from, 0);
        if (s === ZERO) zero();
        if (s) F.wires.push({ id: x.pre + q.id, from: s, to: [x.pre + q.to[0], q.to[1]] }); else F.lost.add(x.pre + q.to[0] + ':' + q.to[1]);
      }
      for (const y of x.sub.values()) emit(y);
    };
    emit(build(rt, '', null, null, vals, defs, 0));
    return F;
  });
  /** The errors of a diagram that was opened: those of its boxes, then the engine's (those that repeat them left out). */
  X.errors = (F, errors) => (errors.some((e) => e.code === 'empty') && [...F.byId.values()].some((b) => b.off) ? [{ block: null, code: 'alloff', args: [] }] : F.boxes ? F.errs.concat(errors.filter((e) => !(e.code === 'unconnected' && F.lost.has(e.block + ':' + e.port)) && !(e.code === 'empty' && F.errs.length))) : errors);
  /** The state of a block of the diagram that was opened, named with its boxes: « Tank 1 · h » */
  X.full = (F, block, name) => { const b = F.byId.get(block), box = b && b._pre ? F.names.get(b._pre) : ''; return (box || '') + name; };

  // ---------------------------------------------------------------------------------------------------
  // Libraries
  // ---------------------------------------------------------------------------------------------------
  BQ.library = BQ.library || {};                                    // the published ones: library/*.js write here
  X.mine = Object.create(null);                                                      // « Mes blocs »: id -> item (js/subui.js fills it)
  const mk = X.mk = (type, id, x, y, p, more) => Object.assign({ type, id, x, y, flip: false, name: '', unit: '', p: Object.assign(BL.create(type, type === 'src' ? p : {}).p, p || {}) }, more || {});
  const wire = X.wire = (id, a, b, i, o) => ({ id, from: [a, o || 0], to: [b, i || 0] });
  const tr = (k) => (BQ.tIn ? BQ.tIn(k, BQ.lang) : k);
  const EMPTY = () => ({ name: tr('bt_sub'), icon: '', desc: '', nid: 60, notes: [], params: '', blocks: [mk('inp', 'i1', 40, 80, {}, { name: 'u' }), mk('outp', 'i2', 260, 80, {}, { name: 'y' })], wires: [wire('i11', 'i1', 'i2')] });
  /** A block of a library by its address, or null */
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  X.item = (lib) => { if (lib === 'new') return EMPTY(); const i = String(lib || '').indexOf('/'), a = String(lib).slice(0, i), k = String(lib).slice(i + 1); return a === 'my' ? X.mine[k] || null : has(BQ.library, a) && has(BQ.library[a].blocks, k) ? BQ.library[a].blocks[k] : null; };
  /** A text of a library: one for all languages, or { fr, en, es } */
  X.pick = (s, lang) => (isObj(s) ? s[lang || BQ.lang] || s.fr || s.en || s.es || '' : s == null ? '' : String(s));
  /** The groups that have no button of their own in the palette: [[heading, [[family, name]]]] */
  /** The libraries that are offered. Not those marked « hidden » (what the palette shows among the blocks of the app, the
   *  PID) nor « away » (not ready: nowhere to be seen, but the diagrams that hold its blocks go on as before) */
  const shown = X.shown = () => Object.entries(BQ.library).filter(([, L]) => !L.hidden && !L.away);
  X.groups = (lang) => [['', [['txt', tr('fam_txt')], ['sub', tr('fam_sub')]]]].concat(shown().map(([k, L]) => [X.pick(L.name, lang), L.groups.filter(([g]) => X.of('lib:' + k + ':' + g).length).map(([g, n]) => ['lib:' + k + ':' + g, X.pick(n, lang)])]));
  X.groupName = (f, lang) => { for (const [, l] of X.groups(lang)) for (const g of l) if (g[0] === f) return g[1]; return ''; };
  /** The blocks of a group: addresses */
  X.of = (f) => { if (f === 'sub') return Object.keys(X.mine).sort((a, b) => X.pick(X.mine[a].name).localeCompare(X.pick(X.mine[b].name))).map((k) => 'my/' + k); const [, l, g] = f.split(':'); return Object.keys((BQ.library[l] || { blocks: {} }).blocks).filter((k) => BQ.library[l].blocks[k].grp === g).map((k) => l + '/' + k); };
  X.all = () => X.of('sub').concat(...shown().map(([k, L]) => Object.keys(L.blocks).map((i) => k + '/' + i)));
  X.family = (lib) => { const it = X.item(lib), a = String(lib).split('/')[0]; return it && it.grp && a !== 'my' ? (BQ.library[a].hidden ? it.grp : 'lib:' + a + ':' + it.grp) : 'sub'; };
  /** Where a block of a library is found, in words: « Mes blocs », « Bibliothèque DS 4.6 » */
  X.home = (lib) => { const a = String(lib).split('/')[0]; return a === 'my' || !has(BQ.library, a) ? tr('fam_sub') : X.pick(BQ.library[a].name); };

  /** What makes two interiors the same, whatever the keys of their originals and what is left at its default. */
  const sign = (d, defs, n) => [d.params || '', d.blocks.map((b) => {
    const D = BL.DEFS[b.type] ? (b.type === 'src' ? BL.SRC_DEF[b.p.kind] || {} : BL.DEFS[b.type].p) : {}, p = Object.keys(b.p || {}).filter((k) => JSON.stringify(b.p[k]) !== JSON.stringify(D[k])).sort().map((k) => [k, b.p[k]]);
    return [b.type, b.id, b.x, b.y, !!b.flip, b.rot || 0, b.nl && X.lines(b).length > 1 ? X.lines(b).join('\n') : b.name || '', b.unit || '', p, b.pos || 0, b.type === 'sub' && defs[b.def] && n < MAX ? [defs[b.def].name, sign(defs[b.def], defs, n + 1)] : 0].concat(b.off ? 'off' : [], b.pid && Object.keys(b.pid).length ? { pid: b.pid } : []);
  }), d.wires.map((w) => [w.from, w.to, w.via || 0])];
  /** The version of an interior: a short text, the same for two interiors that are the same */
  X.ver = (d, defs) => { const s = JSON.stringify(sign(d, defs || {}, 0)); let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33 ^ c) >>> 0; g = (g * 31 + c) >>> 0; } return h.toString(36) + g.toString(36); };

  const OWN = ['name', 'desc', 'icon', 'author', 'params', 'notes', 'blocks', 'wires', 'nid', 'kind'];
  /** An original taken out of the diagram, alone with those it is made of: a block for a library, a file, a link */
  X.pack = (rt, k) => {
    const out = {}, d = rt.defs[k], defs = {}, map = new Map();
    const take = (c) => { for (const b of c.blocks) if (b.type === 'sub' && rt.defs[b.def]) { if (!map.has(b.def)) { const n = 'd' + (map.size + 1); map.set(b.def, n); const e = {}; for (const q of OWN.concat('lib', 'libv', 'base')) if (rt.defs[b.def][q] !== undefined) e[q] = copy(rt.defs[b.def][q]); defs[n] = e; take(e); } b.def = map.get(b.def); } };
    for (const q of OWN) if (d[q] !== undefined) out[q] = copy(d[q]);
    take(out);
    if (map.size) out.defs = defs;
    return out;
  };
  /** A block of a library brought into the diagram: the key of its original there (a new one). */
  X.unpack = (rt, it, lib) => {
    const d = {}, map = new Map(), tx = (o) => { for (const q of ['name', 'desc', 'params']) if (isObj(o[q])) o[q] = X.pick(o[q]); return o; };
    const bring = (c) => { for (const b of c.blocks) if (b.type === 'sub') { if (!map.has(b.def)) { const e = tx(copy(((it.defs || {})[b.def]) || EMPTY())); map.set(b.def, X.newDef(rt, e)); bring(e); } b.def = map.get(b.def); } };
    for (const q of OWN) if (it[q] !== undefined) d[q] = copy(it[q]);
    tx(d);
    const k = X.newDef(rt, d);
    bring(d);
    if (lib && lib !== 'new') { d.lib = lib; d.libv = it.v; d.base = X.ver(d, rt.defs); }
    return k;
  };
  /** The original a new box of this block points to: the one that is there already, when it is the same and is used —
   *  unless one is inside it (cur: the key of the original on the page), since a box cannot hold itself. */
  X.take = (rt, lib, cur) => {
    const it = X.item(lib);
    if (!it) return null;
    if (lib !== 'new') for (const k in rt.defs) if (X.current(rt, k) && rt.defs[k].lib === lib && X.users(k, rt).length && !(cur && X.contains(rt, k, cur))) return k;
    return X.unpack(rt, it, lib);
  };
  X.touched = (rt, k) => { const d = rt.defs[k]; return !!d.base && X.ver(d, rt.defs) !== d.base; };                 // changed in this diagram since it was taken
  X.news = (rt, k) => { const d = rt.defs[k], it = d.lib && X.item(d.lib); return !!it && +it.v > (+d.libv || 0); };   // there is a later one in its library
  X.current = (rt, k) => { const d = rt.defs[k]; return !!(d.lib && X.item(d.lib)) && !X.news(rt, k) && !X.touched(rt, k); };

  // ---------------------------------------------------------------------------------------------------
  // Another interior for the same boxes
  // ---------------------------------------------------------------------------------------------------
  const portsOf = (b, end) => (b.type === 'sub' ? DEFS.sub[end === 'to' ? 'ins' : 'outs'](b) : null);
  /** The ports that appear and those that go from one interior to another: [{ add, io: 'inp' | 'outp', name }] */
  X.portDiff = (a, b) => { const o = []; for (const io of ['inp', 'outp']) { const A = X.portNames(a, io), B = X.portNames(b, io); for (const name of B) if (!A.includes(name)) o.push({ add: true, io, name }); for (const name of A) if (!B.includes(name)) o.push({ add: false, io, name }); } return o; };
  /** The original k replaced by another interior. The wires follow the name of their port; those whose port is gone are taken off and given back. */
  X.swap = (rt, k, to) => X.within(rt, () => {
    const from = rt.defs[k], lost = [];
    for (const { b, c, k: ck } of X.users(k, rt)) c.wires = c.wires.filter((w) => {
      let ok = true; const w0 = copy(w);
      for (const [end, io] of [['to', 'inp'], ['from', 'outp']]) if (w[end][0] === b.id) { const i = X.portNames(to, io).indexOf(X.portNames(from, io)[w[end][1]]); if (i < 0) ok = false; else w[end][1] = i; }
      if (!ok && !lost.some((q) => q.ck === ck && q.w.id === w0.id)) lost.push({ ck, w: w0, ends: ['to', 'from'].map((end) => { const e = c.blocks.find((q) => q.id === w0[end][0]), L = e && portsOf(e, end); return L ? L[w0[end][1]] : null; }) });
      return ok;
    });
    rt.defs[k] = to;
    return lost;
  });
  /** The original k brought to the version of its library. What was there is kept in it (prev), to go back. */
  X.update = (rt, k, ran) => {
    const old = rt.defs[k], it = X.item(old.lib), n = X.unpack(rt, it, old.lib), to = rt.defs[n];
    delete rt.defs[n]; to.base = X.ver(to, rt.defs);
    const lost = X.swap(rt, k, to), d = copy(old); delete d.prev;
    to.prev = { d, lost, ran: !!ran, open: true };
  };
  /** Back to the version before the update. The wires that it had taken off come back when both their ends are still
   *  there and nothing else feeds the input; everything else changed since then stays. newId: ids for those wires */
  X.revert = (rt, k, newId) => X.within(rt, () => {
    const pv = rt.defs[k].prev, old = copy(pv.d), it = X.item(old.lib);
    if (it) old.skip = it.v;
    X.swap(rt, k, old);
    for (const { ck, w, ends } of pv.lost) {
      const c = ck ? rt.defs[ck] : rt, q = copy(w); let ok = !!c;
      if (ok) ['to', 'from'].forEach((end, i) => { const e = c.blocks.find((z) => z.id === q[end][0]); if (!e) { ok = false; return; } if (ends[i] != null) { const j = (portsOf(e, end) || []).indexOf(ends[i]); if (j < 0) ok = false; else q[end][1] = j; } });
      if (ok && !c.wires.some((z) => z.to[0] === q.to[0] && z.to[1] === q.to[1])) c.wires.push(Object.assign(q, { id: newId() }));
    }
  });
  /** A port of the original k is about to go: its connector goes in every box, and the wires after it move up. */
  X.dropPorts = (rt, k, ids) => {
    for (const [io, end] of [['inp', 'to'], ['outp', 'from']]) {
      const gone = ports(rt.defs[k], io).map((q, i) => (ids.has(q.id) ? i : -1)).filter((i) => i >= 0).reverse();
      for (const i of gone) for (const { b, c } of X.users(k, rt)) { c.wires = c.wires.filter((q) => !(q[end][0] === b.id && q[end][1] === i)); for (const q of c.wires) if (q[end][0] === b.id && q[end][1] > i) q[end][1]--; }
    }
  };
  /** A port of the original k moved one place up (dir −1) or down (1) among those of its kind: the wires of the boxes follow. */
  X.movePort = (rt, k, id, dir) => {
    const d = rt.defs[k], b = d.blocks.find((q) => q.id === id), L = ports(d, b.type), i = L.indexOf(b), z = L[i + dir], end = b.type === 'inp' ? 'to' : 'from';
    if (!z) return;
    const p = d.blocks.indexOf(b), q = d.blocks.indexOf(z);
    d.blocks[p] = z; d.blocks[q] = b;
    for (const { b: box, c } of X.users(k, rt)) for (const w of c.wires) if (w[end][0] === box.id) { if (w[end][1] === i) w[end][1] = i + dir; else if (w[end][1] === i + dir) w[end][1] = i; }
  };
  /** A parameter of the original k has another name: its boxes keep the value they had for it. */
  X.renameValue = (rt, k, old, name) => { for (const { b } of X.users(k, rt)) if (b.p[old] != null) { b.p[name] = b.p[old]; delete b.p[old]; } };

  // ---------------------------------------------------------------------------------------------------
  // The diagram the page works on
  // ---------------------------------------------------------------------------------------------------
  /** Inside a box, the « model » of the editor and of the panel: the blocks, wires, notes and parameters of the
   *  original; all the rest (name, plots, simulation, sweep…) is the diagram's. */
  X.view = (rt, d) => {
    const v = {}, own = new Set(['blocks', 'wires', 'notes', 'params', 'nid']);
    for (const k of new Set([...Object.keys(rt), 'defs', 'eq', 'paper', ...own])) { const o = own.has(k) ? d : rt; Object.defineProperty(v, k, { enumerable: true, configurable: true, get: () => o[k], set: (q) => { o[k] = q; } }); }
    return v;
  };

  // ---------------------------------------------------------------------------------------------------
  // Blocks that travel alone: a file, a link
  // ---------------------------------------------------------------------------------------------------
  /** { app, v, name, blocks: [], share: { items: { id: item } } } — an app that does not know this sees an empty diagram */
  X.parcel = (items) => ({ app: 'bloquitos', v: 1, name: Object.values(items).map((d) => X.pick(d.name)).join(', '), blocks: [], share: { items } });
  X.isParcel = (m) => !!(m && isObj(m.share) && isObj(m.share.items));
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
