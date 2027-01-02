/* Block catalogue: parameters, ports and behaviour of every block (cahier §8–§10). No drawing here.
 * A block of the diagram is { id, type, x, y, flip, name, unit, p: { key: expression text | option } }.
 * DEFS[type] = { fam, p: defaults, nin(b), nout(b), ins(b): port labels, sim(b, cx) }.
 * sim() builds what the engine runs (see compile.js for cx): { out(c), der(c, dx), init(c), direct }.
 *   - c is the context of the run: c.t (time), c.x (continuous states), c.d (discrete states: modes, memories);
 *   - cx.y is the array of all signals; cx.inp(i) / cx.outp(k) give the index of an input / output in it. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !BQ.params) require('./params.js');
  if (typeof require !== 'undefined' && !BQ.weather) require('./weather.js');
  if (typeof require !== 'undefined' && !BQ.filesrc) require('./filesrc.js');
  const E = BQ.expr;
  const TWO_PI = 2 * Math.PI;
  const firstAfter = (a, T, t) => (t < a - 1e-12 * Math.max(1, Math.abs(a)) ? a : a + (Math.floor((t - a) / T + 1e-9) + 1) * T);

  // ---------------------------------------------------------------------------------------------------
  // Sources
  // ---------------------------------------------------------------------------------------------------
  const SRC_KINDS = ['echelon', 'constante', 'rampe', 'sinus', 'creneau', 'trapeze', 'impulsion', 'bruit', 'tableau', 'fichier', 'formule'];
  const SRC_DEF = {
    echelon: { t0: '1', before: '0', after: '1' },
    rampe: { t0: '1', v0: '0', slope: '1' },
    sinus: { A: '1', f: '1', T: '1', mode: 'f', phi: '0', off: '0', t0: '0', one: false },
    creneau: { low: '0', high: '1', T: '2', r: '50', t0: '1', one: false },
    trapeze: { low: '0', high: '1', t0: '1', tr: '0.5', pw: '1', tf: '0.5', T: '4', one: false },
    impulsion: { H: '1', t0: '1', d: '0.5' },
    constante: { C: '1' },
    bruit: { law: 'gauss', mean: '0', sigma: '1', lo: '-1', hi: '1', seed: '1' },
    tableau: { t: '0; 1; 2; 3', y: '0; 1; 1; 0', tu: 's', how: 'lin' },
    fichier: { file: '', data: '', ct: '1', cv: '2', tu: 's', how: 'lin', zero: false },
    formule: { fx: 'step(t - 1)' },
  };
  // fields of each kind: [key, unit kind]  ('U' = the unit of the signal, 'U/s', or a fixed unit)
  const SRC_FIELDS = {
    echelon: [['t0', 's'], ['before', 'U'], ['after', 'U']],
    rampe: [['t0', 's'], ['v0', 'U'], ['slope', 'U/s']],
    sinus: [['A', 'U'], ['fT', ''], ['one', ''], ['phi', '°'], ['off', 'U'], ['t0', 's']],
    creneau: [['low', 'U'], ['high', 'U'], ['T', 's'], ['one', ''], ['r', '%'], ['t0', 's']],
    trapeze: [['low', 'U'], ['high', 'U'], ['t0', 's'], ['tr', 's'], ['pw', 's'], ['tf', 's'], ['T', 's'], ['one', '']],
    impulsion: [['H', 'U'], ['t0', 's'], ['d', 's']],
    constante: [['C', 'U']],
    bruit: [],                 // (its fields depend on the law: see srcEditor)
    tableau: [],               // (two lists, t and y: see tabRead)
    fichier: [],               // (a table: js/filesrc.js)
    formule: [],
  };
  const isNum = (s) => /^\s*-?\d+(\.\d+)?\s*$/.test(String(s));
  const par = (s) => { s = String(s).trim(); return new RegExp('^[' + E.IDC + '0-9.]+$').test(s) ? s : '(' + s + ')'; };
  const fmtC = (v) => { if (v === 0) return '0'; const a = Math.abs(v); return a >= 1e5 || a < 1e-3 ? v.toExponential(2) : String(+v.toPrecision(4)); };
  /** The formula of t that a typed source stands for (shown in its editor; « Modifier comme formule »). */
  function srcFormula(kind, f) {
    const z = (s) => isNum(s) && +s === 0, tm = (t0) => (z(t0) ? 't' : '(t - ' + String(t0).trim() + ')'), ti = (t0) => (z(t0) ? 't' : 't - ' + String(t0).trim());
    switch (kind) {
      case 'echelon': { const st = 'step(' + ti(f.t0) + ')'; return z(f.before) ? par(f.after) + '*' + st : f.before.trim() + ' + (' + f.after.trim() + ' - ' + par(f.before) + ')*' + st; }
      case 'rampe': { const r = par(f.slope) + '*ramp(' + ti(f.t0) + ')'; return z(f.v0) ? r : f.v0.trim() + ' + ' + r; }
      case 'sinus': {
        const arg = f.mode === 'f' ? '2*π*' + par(f.f) + '*' + tm(f.t0) : '2*π*' + tm(f.t0) + '/' + par(f.T);
        let s = par(f.A) + '*sin(' + arg + (z(f.phi) ? '' : ' + ' + par(f.phi) + '*π/180') + ')';
        if (f.one) {
          const per = f.mode === 'f' ? (isNum(f.f) ? fmtC(1 / +f.f) : '1/' + par(f.f)) : f.T.trim();
          const end = isNum(f.t0) && isNum(per) ? fmtC(+f.t0 + +per) : z(f.t0) ? per : par(f.t0) + ' + ' + par(per);
          s += (z(f.t0) ? '' : '*(t >= ' + f.t0.trim() + ')') + '*(t < ' + end + ')';
        } else if (!z(f.t0)) s += '*step(' + ti(f.t0) + ')';
        return z(f.off) ? s : f.off.trim() + ' + ' + s;
      }
      case 'creneau': {
        const high = isNum(f.r) && isNum(f.T) ? fmtC(+f.r / 100 * +f.T) : par(f.r) + '/100*' + par(f.T);
        const end1 = isNum(f.t0) && isNum(high) ? fmtC(+f.t0 + +high) : par(f.t0) + ' + ' + par(high);
        const on = f.one ? '(t >= ' + f.t0.trim() + ')*(t < ' + end1 + ')' : '(mod(' + ti(f.t0) + ', ' + f.T.trim() + ') < ' + high + ')*step(' + ti(f.t0) + ')';
        return z(f.low) ? par(f.high) + '*' + on : f.low.trim() + ' + (' + f.high.trim() + ' - ' + par(f.low) + ')*' + on;
      }
      case 'trapeze': {
        const nums = ['t0', 'tr', 'pw', 'tf'].every((k) => isNum(f[k]));
        const tau = f.one ? tm(f.t0) : 'mod(' + ti(f.t0) + ', ' + f.T.trim() + ')';
        const span = nums ? fmtC(+f.tr + +f.pw + +f.tf) : par(f.tr) + ' + ' + par(f.pw) + ' + ' + par(f.tf);
        const down = f.one ? (nums ? '(' + fmtC(+f.t0 + +f.tr + +f.pw + +f.tf) + ' - t)/' + par(f.tf) : '(' + par(f.t0) + ' + ' + span + ' - t)/' + par(f.tf)) : '(' + span + ' - ' + tau + ')/' + par(f.tf);
        let shape = 'max(0, min(min(' + tau + '/' + par(f.tr) + ', 1), ' + down + '))';
        if (!f.one) shape += '*step(' + ti(f.t0) + ')';
        return z(f.low) ? par(f.high) + '*' + shape : f.low.trim() + ' + (' + f.high.trim() + ' - ' + par(f.low) + ')*' + shape;
      }
      case 'impulsion': { const end = isNum(f.t0) && isNum(f.d) ? fmtC(+f.t0 + +f.d) : par(f.t0) + ' + ' + par(f.d); return par(f.H) + '*(t >= ' + f.t0.trim() + ')*(t < ' + end + ')'; }
      case 'constante': return f.C.trim();
      default: return f.fx;
    }
  }
  /** Value function and breakpoints of a typed source with numeric parameters P. { f(t), next(t), err } */
  function srcShape(kind, P, one) {
    switch (kind) {
      case 'echelon': return { f: (t) => (t >= P.t0 ? P.after : P.before), next: (t) => (t < P.t0 ? P.t0 : Infinity) };
      case 'rampe': return { f: (t) => (t >= P.t0 ? P.v0 + P.slope * (t - P.t0) : P.v0), df: (t) => (t >= P.t0 ? P.slope : 0), next: (t) => (t < P.t0 ? P.t0 : Infinity) };
      case 'sinus': {
        const T = P.per, w = TWO_PI / T, ph = P.phi * Math.PI / 180, t1 = P.t0 + T;
        if (!(T > 0)) return { err: ['period', []] };
        return { f: (t) => (t < P.t0 || (one && t >= t1) ? P.off : P.off + P.A * Math.sin(w * (t - P.t0) + ph)), df: (t) => (t < P.t0 || (one && t >= t1) ? 0 : P.A * w * Math.cos(w * (t - P.t0) + ph)), jump: Math.abs(P.A * Math.sin(ph)) > 1e-12 * Math.abs(P.A),
          next: (t) => (t < P.t0 ? P.t0 : one && t < t1 ? t1 : Infinity) };
      }
      case 'creneau': {
        const T = P.T, th = P.r / 100 * T;
        if (!(T > 0)) return { err: ['period', []] };
        if (!(P.r > 0 && P.r < 100)) return { err: ['duty', []] };
        return {
          f: (t) => { const tau = t - P.t0; if (tau < 0 || (one && tau >= T)) return P.low; return tau - Math.floor(tau / T) * T < th ? P.high : P.low; },
          next: (t) => { if (one) return t < P.t0 ? P.t0 : t < P.t0 + th ? P.t0 + th : Infinity; return Math.min(firstAfter(P.t0, T, t), firstAfter(P.t0 + th, T, t)); },
        };
      }
      case 'trapeze': {
        const { t0, tr, pw, tf, T, low, high } = P, sp = tr + pw + tf;
        if (!(tr > 0)) return { err: ['trise', []], key: 'tr' };
        if (!(tf > 0)) return { err: ['tfall', []], key: 'tf' };
        if (pw < 0) return { err: ['tflat', []], key: 'pw' };
        if (!one && T < sp - 1e-9) return { err: ['tperiod', [T, sp]], key: 'T' };
        return {
          f: (t) => {
            let tau = t - t0;
            if (tau < 0) return low;
            if (!one) tau -= Math.floor(tau / T) * T;
            const s = tau < tr ? tau / tr : tau < tr + pw ? 1 : tau < sp ? (sp - tau) / tf : 0;
            return low + (high - low) * s;
          },
          df: (t) => {
            let tau = t - t0;
            if (tau < 0) return 0;
            if (!one) tau -= Math.floor(tau / T) * T;
            return tau < tr ? (high - low) / tr : tau < tr + pw ? 0 : tau < sp ? -(high - low) / tf : 0;
          },
          next: (t) => {
            const offs = [0, tr, tr + pw, sp];
            if (one) { for (const o of offs) if (t < t0 + o) return t0 + o; return Infinity; }
            return Math.min(...offs.map((o) => firstAfter(t0 + o, T, t)));
          },
        };
      }
      case 'impulsion': return { f: (t) => (t >= P.t0 && t < P.t0 + P.d ? P.H : 0), next: (t) => (t < P.t0 ? P.t0 : t < P.t0 + P.d ? P.t0 + P.d : Infinity) };
      case 'constante': return { f: () => P.C, df: () => 0, next: () => Infinity };
    }
    return { err: ['syntax', []] };
  }
  /** Times in ]0, tEnd[ where functions of t alone switch (their switching functions g change sign): js/ranges.js.
   *  many: there are too many to list; sure: false when it could not be proved that none is missing. */
  function scanEvents(gs, tEnd) {
    const out = [], c = { t: 0, scan: true };
    let many = false, sure = true;
    for (const g of gs) { const r = BQ.ranges.roots((t) => { c.t = t; return g(c); }, g.iv, tEnd); out.push(...r.t); if (r.many) many = true; else if (!r.sure) sure = false; if (many) break; }
    out.sort((a, b) => a - b);
    const ts = out.filter((t, i) => !i || t - out[i - 1] > 1e-12 * tEnd);
    ts.many = many; ts.sure = sure;
    return ts;
  }
  const { on, K, pick, truth } = BQ.ranges;
  /** f where cond(c) holds, the number alt elsewhere: a switching function that is watched in one mode of its block. */
  const gate = (cx, cond, f, alt) => { const g = pick((c) => (cond(c) ? 0 : 1), [f, K(alt)], () => (cond(cx.c) ? [0] : [1]), [{ deps: new Set([-1]) }]); return g; };
  /** A sum of closures, each times its number: [[number, closure], …]. */
  function lin(terms) {
    const T = terms.filter(([k]) => k !== 0).sort((a, b) => (b[0] === 1) - (a[0] === 1)), one = ([k, f]) => (k === 1 ? f : on((c) => k * f(c), '*', [K(k), f]));
    return T.length ? T.slice(1).reduce((a, [k, b]) => (k === -1 ? on((c) => a(c) - b(c), '-', [a, b]) : ((g) => on((c) => a(c) + g(c), '+', [a, g]))(one([k, b]))), one(T[0])) : K(0);
  }
  /** The inputs of a formula as it reads them: u (or u1), u2… D: how to get their derivatives, once they are asked for. */
  function formulaInputs(cx, n) {
    const vars = { t: cx.time }, d = [], up = (u, i) => { try { return u.dd(); } catch (ex) { if (!d[i]) throw ex; return d[i].f; } };      // (with its range; without one where a signal has none, as the weather)
    for (let i = 0; i < n; i++) { const u = cx.u(i), f = Object.assign((c) => u(c), { iv: u.iv, deps: u.deps, who: u.who, dd: () => up(u, i) }); vars['u' + (i + 1)] = f; if (!i) vars.u = f; }
    return { vars, derive: (Dd, make) => { for (let i = 0; i < n; i++) d[i] = Dd(i); return { f: make() || (() => 0), deps: [...Array.from({ length: n }, (_, i) => cx.inp(i)), ...[].concat(...d.map((x) => x.deps))] }; } };
  }
  /** A seeded generator (mulberry32): the same seed gives the same sequence, run after run. state → [value in [0, 1[, next state] */
  const rnd = (a) => { a = (a + 0x6D2B79F5) | 0; let q = Math.imul(a ^ (a >>> 15), 1 | a); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return [((q ^ (q >>> 14)) >>> 0) / 4294967296, a]; };
  /** The values of a noise source: draw(state) → [value, next state]. Gaussian by Box–Muller (two draws a value). */
  function noiseDraw(law, P) {
    if (law === 'unif') return (st) => { const [u, s1] = rnd(st); return [P.lo + (P.hi - P.lo) * u, s1]; };
    return (st) => { const [u1, s1] = rnd(st), [u2, s2] = rnd(s1); return [P.mean + P.sigma * Math.sqrt(-2 * Math.log(1 - u1)) * Math.cos(TWO_PI * u2), s2]; };
  }
  const seedOf = (v) => (Math.round(Math.abs(v)) * 2654435761 + 12345) | 0;
  /** The first n values of a noise (for the preview of the source). */
  function noiseSeq(law, P, seed, n) { const d = noiseDraw(law, P), out = []; let st = seedOf(seed); for (let i = 0; i < n; i++) { const [v, s1] = d(st); out.push(v); st = s1; } return out; }
  /** The signal of a source that reads a file, in SI. sc: what a number written in the block is multiplied by. */
  const fileShape = (b, sc) => BQ.filesrc.shape(b.p, BQ.filesrc.UNITS[b.p.tu] || 1, sc ? sc('data', { k: 'num', v: 1 }) : 1);
  /* The source « Tableau »: points (t, y) typed one by one. Two lists, p.t and p.y, their values separated by « ; » (a
     sign no expression holds): a value half written never spoils the others. Each is a number, a parameter or an expression. */
  const tabCells = (p) => {
    const L = (s) => String(s == null ? '' : s).split(/[;\n]/).map((c) => c.trim()), T = L(p.t), Y = L(p.y), n = Math.max(T.length, Y.length);
    const R = Array.from({ length: n }, (_, i) => [T[i] || '', Y[i] || '']);
    while (R.length && !R[R.length - 1][0] && !R[R.length - 1][1]) R.pop();
    return R;
  };
  const tabPut = (p, R) => { p.t = R.map((r) => r[0]).join('; '); p.y = R.map((r) => r[1]).join('; '); };
  /** Its points in SI, as they are written: { T, V, errs: [{ row, key, code, args }] }. A number for t is in the unit p.tu, a
   *  parameter with a unit is in SI already; for y, see js/dims.js (sc). */
  function tabRead(b, vals, sc) {
    const T = [], V = [], errs = [], ku = BQ.filesrc.UNITS[b.p.tu] || 1, ky = sc ? sc('y', { k: 'num', v: 1 }) : 1;
    tabCells(b.p).forEach((c, row) => ['t', 'y'].forEach((key, j) => {
      const src = c[j], bad = (code, args) => { errs.push({ row, key, code, args: args || [] }); return NaN; };
      let v;
      if (isNum(src)) v = +src * (j ? ky : ku);
      else if (!src) v = bad('tabcell', [row + 1, key]);
      else {
        const r = BQ.params.evalExpr(src, vals);
        if (r.err) v = bad(r.err.code, r.err.args); else if (r.v.m) v = bad('needscalar');
        else { v = r.v.s * (j ? (sc ? sc('y', r.ast) : 1) : E.isDimless(r.v.d) ? ku : 1); if (!isFinite(v)) bad('tabcell', [row + 1, key]); }
      }
      (j ? V : T).push(v);
    }));
    return { T, V, errs };
  }
  /** Its signal: the points in the order of time (two at the same instant: a jump, in the order they are written) */
  function tabShape(b, vals, sc) {
    const R = tabRead(b, vals, sc), e = R.errs[0];
    if (e) return { err: e.code, args: e.args, key: e.key };
    if (!R.T.length) return { err: 'tabnone', args: [], key: 't' };
    const o = R.T.map((_, i) => i).sort((i, j) => R.T[i] - R.T[j] || i - j);
    return BQ.filesrc.through(o.map((i) => R.T[i]), o.map((i) => R.V[i]), b.p.how === 'hold');
  }
  function srcSim(b, cx) {
    const kind = b.p.kind, o = cx.outp(0), y = cx.y;
    if (kind === 'bruit') {
      // not a function of time that a Runge–Kutta step could evaluate anywhere: a sequence, one value per
      // sampling instant k·Ts, held in between — so the solver sees a signal constant over each of its steps
      const law = b.p.law === 'unif' ? 'unif' : 'gauss', P = law === 'unif' ? { lo: cx.P('lo'), hi: cx.P('hi') } : { mean: cx.P('mean'), sigma: cx.P('sigma') }, seed = cx.P('seed');
      if (law === 'unif' && !(P.lo < P.hi)) cx.err('order', [], 'lo');
      if (law === 'gauss' && !(P.sigma >= 0)) cx.err('positive0', [], 'sigma');
      cx.Ts();
      const dv = cx.disc(0), ds = cx.disc(0), draw = noiseDraw(law, P), next = (c) => { const [v, s1] = draw(c.d[ds]); c.d[dv] = v; c.d[ds] = s1; };
      cx.smp({ shift: next });
      return { pc: true, nodif: 'derdisc', rng: [cx.held(0)], out: (c) => { y[o] = c.d[dv]; }, init: (c) => { c.d[ds] = seedOf(seed); next(c); } };
    }
    if (kind === 'fichier' || kind === 'tableau') {
      // (a number in the file is in the unit of the block, as one typed in it)
      const S = kind === 'tableau' ? tabShape(b, cx.vals, cx.sc) : fileShape(b, cx.sc), R4 = new Float64Array(4);
      if (S.err) { cx.err(S.err, S.args, S.key || 'data'); return { out: () => {} }; }
      cx.tev(S.next);
      return { nodif: 'derjump', rng: [Object.assign((c) => S.f(c.t), { iv: S.iv, dd: () => { if (S.jump) throw { code: 'derjump' }; return Object.assign((c) => S.df(c.t), { iv: (a, b) => { const q = S.iv(a, b); R4[0] = q[2]; R4[1] = q[3]; R4[2] = q[2] === q[3] ? 0 : -Infinity; R4[3] = q[2] === q[3] ? 0 : Infinity; return R4; } }); } })], out: (c) => { y[o] = S.f(c.t); }, dif: S.jump ? null : () => ({ f: (c) => S.df(c.t), deps: [] }) };
    }
    if (kind === 'formule') {
      const gs = [];
      const f = cx.fn(b.p.fx, { t: cx.time }, 'fx', (g) => gs.push(g));
      const times = scanEvents(gs, cx.tEnd);
      if (times.many) cx.err('fxfast', [], 'fx');
      if (!times.sure) cx.unsure();
      cx.tev((t) => BQ.ranges.after(times, t));
      const dif = () => {
        const cc = { t: 0 }, at = (t) => { cc.t = t; return f(cc); }, sc = 1e-9 * Math.max(1, cx.tEnd);
        for (const te of times) if (Math.abs(at(te + sc) - at(te - sc)) > 1e-6 * Math.max(1, Math.abs(at(te)))) throw { code: 'derjump' };
        return { f: f.dd() || (() => 0), deps: [] };
      };
      return { out: (c) => { y[o] = f(c); }, dif, rng: [f] };
    }
    const P = {};
    for (const [k] of SRC_FIELDS[kind]) {
      if (k === 'one') continue;
      if (k === 'fT') { P.per = b.p.mode === 'T' ? cx.P('T') : 1 / cx.P('f'); continue; }
      P[k] = cx.P(k);
    }
    const sh = srcShape(kind, P, !!b.p.one);
    if (sh.err) { cx.err(sh.err[0], sh.err[1], sh.key); return { out: () => {} }; }
    cx.tev(sh.next);
    const f = sh.f, df = sh.df;
    // its range (js/ranges.js): that of the formula it stands for, with its numbers as they are
    const nums = { mode: 'T', one: !!b.p.one }; for (const k in P) nums[k === 'per' ? 'T' : k] = '(' + P[k] + ')';
    let rng = null; if (Object.values(P).every(Number.isFinite)) rng = [E.compile(E.parse(srcFormula(kind, nums)), () => cx.time)];
    // a kind that jumps (step, square, pulse, a sine that does not start at zero) has no derivative there
    return { pc: kind === 'constante', nodif: 'derjump', rng, out: (c) => { y[o] = f(c.t); }, dif: df && !sh.jump ? () => ({ f: (c) => df(c.t), deps: [] }) : null };
  }

  // ---------------------------------------------------------------------------------------------------
  // Special sources: the weather and the energy of a site (js/weather.js), a block « env ». Its quantity is p.q;
  // the site (a city, or a latitude and a climate), the start (a date and an hour: t = 0 is that instant, t in
  // seconds) and the seed are shared by the quantities, so that two blocks with the same ones give one weather.
  // ---------------------------------------------------------------------------------------------------
  const ENV_Q = ['temp', 'ghi', 'pv', 'wind', 'pwind', 'demand'];
  const ENV_DEF = {
    q: 'temp', unit: '', city: 'paris', lat: '49', cloud: '60', date: '2026-06-01', hour: '0', seed: '1', tMean: '', tSwing: '', tRange: '',
    peak: '5', tilt: '', inv: '90', loss: '14', gam: '-0.4', noct: '45',
    mean: '7', k: '2', rated: '2000', vin: '3', vr: '12', vout: '25',
    dem: '1500', sens: 'heating', growth: '1', hol: false,
  };
  // the units a quantity can be given in: [unit, what the model's number is multiplied by, what is added]. The
  // first is the one the model works in (and the unit its own sizes are typed in: kW of panels, MW of peak…).
  const ENV_UNITS = {
    temp: [['°C', 1, 0], ['K', 1, 273.15]], ghi: [['W/m²', 1, 0], ['kW/m²', 1e-3, 0]], pv: [['kW', 1, 0], ['W', 1e3, 0], ['MW', 1e-3, 0]],
    wind: [['m/s', 1, 0], ['km/h', 3.6, 0]], pwind: [['kW', 1, 0], ['W', 1e3, 0], ['MW', 1e-3, 0]], demand: [['MW', 1, 0], ['GW', 1e-3, 0], ['kW', 1e3, 0], ['W', 1e6, 0]],
  };
  const ENV_NAME = { temp: 'T_ext', ghi: 'G', pv: 'P_pv', wind: 'v', pwind: 'P_eol', demand: 'P_dem' };
  // what each quantity reads, beside the site: [key, lowest, highest] (a number or a parameter; '' = by default)
  const ENV_SITE = [['lat', -66, 66], ['cloud', 0, 100], ['hour', 0, 24], ['seed', 0, 4294967295], ['tMean', -15, 32], ['tSwing', 0, 25], ['tRange', 2, 18]];
  const ENV_FIELDS = {
    temp: [], ghi: [],
    pv: [['peak', 0, 1e6], ['tilt', 0, 90], ['inv', 10, 200], ['loss', 0, 50], ['gam', -1, 0], ['noct', 20, 80]],
    wind: [['mean', 0.5, 30], ['k', 1, 4]],
    pwind: [['mean', 0.5, 30], ['k', 1, 4], ['rated', 0, 1e7], ['vin', 0, 20], ['vr', 1, 40], ['vout', 2, 60]],
    demand: [['dem', 0.001, 1e7], ['growth', -5, 10]],
  };
  const ENV_OPT = new Set(['tMean', 'tSwing', 'tRange', 'tilt']);          // (may be left empty)
  // the unit a field is typed in. A size is in the first unit of its quantity (kW of panels, MW of peak demand).
  const ENV_FU = { lat: '°', cloud: '%', hour: 'h', tMean: '°C', tSwing: 'K', tRange: 'K', tilt: '°', inv: '%', loss: '%', gam: '%/K', noct: '°C', mean: 'm/s', vin: 'm/s', vr: 'm/s', vout: 'm/s', growth: '%' };
  const envFieldUnit = (q, k) => (k === 'peak' || k === 'rated' || k === 'dem' ? ENV_UNITS[q][0][0] : ENV_FU[k] || '');
  /** A field holds a number in its unit (« 5 » is 5 kW). A parameter that has a unit of the same kind arrives in SI
   *  (Pc = 8 [kW] is 8000 W): what the number read must be divided by to be in the unit of the field. */
  function envScale(p, key, vals) {
    const src = String(p[key] == null ? '' : p[key]);
    if (isNum(src) || !vals) return 1;
    const r = BQ.params.evalExpr(src, vals), u = BQ.units.parse(envFieldUnit(envQ(p), key) || '1');
    if (r.err || r.v.m || !u || !r.v.d || r.v.d.every((x) => x === 0) || !r.v.d.every((x, i) => x === u.d[i])) return 1;
    return u.f;
  }
  const envQ = (p) => (ENV_Q.includes(p.q) ? p.q : 'temp');
  const envUnit = (p) => { const L = ENV_UNITS[envQ(p)]; return L.find((u) => u[0] === p.unit) || L[0]; };
  const envCity = (p) => BQ.weather.CITIES.find((c) => c.id === p.city) || null;
  /** Does this quantity read the sky (clouds and climate) of the site? The wind reads its hemisphere only. */
  const envSky = (q) => q !== 'wind' && q !== 'pwind';
  /** The options of BQ.weather.make for a block. num(key) gives the number of a field (NaN when it cannot be
   *  read); bad(key, lo, hi), when given, is told of a number outside its range. */
  function envOptions(p, num, bad) {
    const q = envQ(p), city = envCity(p), o = {}, got = {};
    for (const [k, lo, hi] of ENV_SITE.concat(ENV_FIELDS[q])) {
      if (!envSky(q) && (k === 'cloud' || k[0] === 't' && k !== 'tilt')) continue;
      if (ENV_OPT.has(k) && String(p[k] == null ? '' : p[k]).trim() === '') continue;
      const v = num(k);
      if (!(v >= lo && v <= hi)) { if (bad && isFinite(v)) bad(k, lo, hi); if (!isFinite(v)) { o.nan = true; } continue; }
      got[k] = v;
    }
    o.startMs = BQ.weather.startMs(p.date, got.hour); o.seed = got.seed; o.lat = got.lat; o.cloud = got.cloud == null ? undefined : got.cloud / 100;
    for (const k of ['tMean', 'tSwing', 'tRange']) o[k] = got[k] != null ? got[k] : city && +p.lat === city.lat ? city[k] : undefined;
    Object.assign(o, { peak: got.peak, tilt: got.tilt, inverter: got.inv == null ? undefined : got.inv / 100, losses: got.loss, gamma: got.gam, noct: got.noct });
    Object.assign(o, { mean: got.mean, k: got.k, rated: got.rated, cutIn: got.vin, vRated: got.vr, cutOut: got.vout });
    Object.assign(o, { demand: got.dem, sens: p.sens, growth: got.growth, holidays: !!p.hol });
    return o;
  }
  /** The unit written on a special source was typed: when it is one its quantity can be given in, the numbers
   *  follow (kW → MW divides them by 1000); any other text is only a label. */
  function envUnitTyped(b) {
    if (b.type !== 'env') return;
    const L = ENV_UNITS[envQ(b.p)], u = L.find((x) => x[0] === String(b.unit).trim());
    if (u) b.p.unit = u === L[0] ? '' : u[0];
  }
  /** f(t) of a block « env », in the unit it is given in; null when a field cannot be read. */
  function envFn(p, num, bad) {
    const o = envOptions(p, num, bad);
    if (o.nan) return null;
    const f = BQ.weather.make(envQ(p), o), u = envUnit(p), sc = u[1], off = u[2];
    return sc === 1 && off === 0 ? f : (t) => f(t) * sc + off;
  }
  function envSim(b, cx) {
    const o = cx.outp(0), y = cx.y, q = envQ(b.p);
    const f0 = envFn(b.p, (k) => cx.P(k) / envScale(b.p, k, cx.vals), (k, lo, hi) => cx.err('between', [fmtC(lo), fmtC(hi)], k));
    if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(String(b.p.date || '').trim())) cx.err('envdate', [], 'date');
    if (!f0) return { out: () => {} };
    // what the weather does by itself in a few minutes must not be stepped over (a cloud, a gust), however long
    // the simulation; nor asked of a solver in more detail than the curves will show
    cx.hstep(Math.max(cx.tEnd / 4000, BQ.weather.TAU[q] / 2));
    const h = BQ.weather.TAU[q] / 200, k = cx.si ? BQ.dims.factor(envUnit(b.p)[0]) : 1, f = (t) => k * f0(t);          // (in SI on the wire: kW → W)
    return { out: (c) => { y[o] = f(c.t); }, dif: () => ({ f: (c) => (f(c.t + h) - f(c.t - h)) / (2 * h), deps: [] }) };
  }

  // ---------------------------------------------------------------------------------------------------
  // Équations d'état: text of the non-linear mode
  // ---------------------------------------------------------------------------------------------------
  const ID = '[' + E.IDC + '][' + E.IDC + '0-9]*';
  const RE_IN = /^(entr[ée]es?|entradas?|inputs?)\s*:\s*(.*)$/i, RE_OUT = /^(sorties?|salidas?|outputs?)\s*:\s*(.*)$/i;
  const RE_DER = new RegExp('^(?:(' + ID + ")'|d(" + ID + ')\\s*/\\s*dt)\\s*=\\s*(.*)$');
  const RE_IC = new RegExp('^(' + ID + ')\\s*\\(\\s*0\\s*\\)\\s*=\\s*(.+)$');
  const RE_AUX = new RegExp('^(' + ID + ')\\s*=(?!=)\\s*(.*)$');
  const ssCache = new Map();
  /* The equations of a state-space block. Its inputs and its outputs are given apart (fields `in` and `out` of
     the block: names separated by commas, a unit in brackets allowed); `text` holds the equations only. Lines
     « entrées: … » / « sorties: … » inside the text, the first way of writing them, are still understood. */
  function parseSS(text, ins, outs) {
    text = String(text || ''); ins = String(ins || ''); outs = String(outs || '');
    const key = text + '\u0001' + ins + '\u0001' + outs;
    if (ssCache.has(key)) return ssCache.get(key);
    const R = { inputs: [], outputs: null, states: [], aux: [], errs: [], unit: {}, inLines: [], outLines: [], outAt: [] };
    const st = new Map(), ic = new Map();
    // names separated by commas, a unit in brackets allowed. Among the outputs (der), the derivative of a state
    // can be asked for as well: « x' » or « dx/dt ».
    const names = (s, i, off, der) => s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
      const m = new RegExp('^(?:(' + ID + ")(')?|d(" + ID + ')\\s*/\\s*dt)\\s*(?:\\[([^\\]]*)\\])?$').exec(x);
      if (!m || ((m[2] || m[3]) && !der)) { R.errs.push({ line: i, code: 'ssname', args: [x], s: off, e: off + s.length }); return null; }
      const name = (m[1] || m[3]).replace(/µ/g, 'μ') + (m[2] || m[3] ? "'" : '');
      if (m[4]) R.unit[name] = m[4].trim();
      return name;
    }).filter(Boolean);
    // errors of the two fields carry line -1 (inputs) and -2 (outputs)
    if (ins.trim()) R.inputs.push(...names(ins, -1, 0));
    if (outs.trim()) { R.outputs = names(outs, -2, 0, true); R.outAt = R.outputs.map(() => -2); }   // where each output was asked for
    text.split('\n').forEach((raw, i) => {
      const [code] = BQ.params.splitComment(raw);
      const s = code.trim(), off = code.length - code.trimStart().length;
      if (!s) return;
      let m;
      const ex = (src, at) => { if (!src.trim()) { R.errs.push({ line: i, code: 'ssnoexpr', args: [], s: off, e: off + s.length }); return null; } try { return E.parse(src, at); } catch (e) { R.errs.push({ line: i, code: e.code || 'syntax', args: e.args || [], s: e.s, e: e.e }); return null; } };
      const rhsAt = (m0) => off + s.length - m0.length;
      if ((m = RE_IN.exec(s))) { R.inLines.push(i); R.inputs.push(...names(m[2], i, rhsAt(m[2]))); }
      else if ((m = RE_OUT.exec(s))) { R.outLines.push(i); const ns = names(m[2], i, rhsAt(m[2]), true); R.outputs = (R.outputs || []).concat(ns); R.outAt.push(...ns.map(() => i)); }
      else if ((m = RE_DER.exec(s))) {
        const name = (m[1] || m[2]).replace(/µ/g, 'μ');
        if (st.has(name)) R.errs.push({ line: i, code: 'ssdup', args: [name], s: off, e: off + s.length });
        else { const ast = ex(m[3], rhsAt(m[3])); const S = { name, ast, line: i, src: m[3] }; st.set(name, S); R.states.push(S); }
      } else if ((m = RE_IC.exec(s))) {
        let src = m[2];
        const mu = /\[([^\]]*)\]\s*$/.exec(src);
        if (mu) { R.unit[m[1]] = mu[1].trim(); src = src.slice(0, mu.index); }
        ic.set(m[1].replace(/µ/g, 'μ'), { src: src.trim(), line: i, at: rhsAt(m[2]) });
      } else if ((m = RE_AUX.exec(s))) {
        const name = m[1].replace(/µ/g, 'μ');
        R.aux.push({ name, ast: ex(m[2], rhsAt(m[2])), line: i, src: m[2] });
      } else R.errs.push({ line: i, code: 'ssline', args: [], s: off, e: off + s.length });
    });
    for (const [name, v] of ic) {
      const S = st.get(name);
      if (!S) R.errs.push({ line: v.line, code: 'ssnostate', args: [name], s: 0, e: 1 });
      else { S.x0 = v.src; S.x0line = v.line; }
    }
    // a derivative asked for among the outputs must be that of a state
    (R.outputs || []).forEach((n, k) => { if (n.endsWith("'") && !st.has(n.slice(0, -1))) R.errs.push({ line: R.outAt[k] == null ? 0 : R.outAt[k], code: 'ssnoder', args: [n.slice(0, -1)], s: 0, e: 1 }); });
    if (!R.states.length && !R.errs.length) R.errs.push({ line: 0, code: 'ssempty', args: [], s: 0, e: 1 });
    if (!R.outputs) R.outputs = R.states.map((s) => s.name);
    ssCache.set(key, R);
    if (ssCache.size > 60) ssCache.delete(ssCache.keys().next().value);
    return R;
  }
  const ssOf = (b) => parseSS(b.p.nl, b.p.in, b.p.out);
  /** A text written the first way: its « entrées: » and « sorties: » lines taken out, as the two fields. */
  function ssSplit(text) {
    const ins = [], outs = [], body = [];
    for (const raw of String(text || '').split('\n')) {
      const [code, com] = BQ.params.splitComment(raw), c = code.trim();
      const m = RE_IN.exec(c), o = m ? null : RE_OUT.exec(c);
      if (!m && !o) { body.push(raw); continue; }
      (m ? ins : outs).push((m || o)[2].trim());
      if (com) body.push(com);   // what was said beside it stays, as a line of its own
    }
    return { nl: body.join('\n'), in: ins.filter(Boolean).join(', '), out: outs.filter(Boolean).join(', ') };
  }
  /** Parameters of a block saved before the fields existed (no `in`, no `out`): brought to the present form. */
  function ssMigrate(p) {
    if (p && p.nl != null && p.in == null && p.out == null) Object.assign(p, ssSplit(p.nl));
    return p;
  }
  const asMat = (v) => (v.m ? v : { m: [[v.s]], r: 1, c: 1 });
  function ssLin(text, vals) {
    const pm = BQ.params.build(text, { parent: vals });
    const R = { pm, errs: [], n: 0, nin: 1, nout: 1 };
    for (const L of pm.Ls) for (const e of L.errs) R.errs.push({ line: L.i, code: e.code, args: e.args, s: e.s, e: e.e });
    const g = (n) => (pm.vals.has(n) ? asMat(pm.vals.get(n)) : vals && vals.has(n) ? asMat(vals.get(n)) : null);
    const A = g('A'), B = g('B'), C = g('C');
    let D = g('D'), x0 = g('x0');
    const lineOf = (n) => (pm.defs.get(n) ? pm.defs.get(n).i : 0);
    const bad = (n, code, ...args) => R.errs.push({ line: lineOf(n), code, args, s: 0, e: 1 });
    if (!A || !B || !C) { if (!R.errs.length) bad('A', 'ssabc'); return R; }
    const n = A.r;
    if (A.c !== n) bad('A', 'sssize', 'A', n + '×' + n, A.r + '×' + A.c);
    if (B.r !== n) bad('B', 'sssize', 'B', n + '×m', B.r + '×' + B.c);
    if (C.c !== n) bad('C', 'sssize', 'C', 'p×' + n, C.r + '×' + C.c);
    const m = B.c, p = C.r;
    if (!D) D = { m: Array.from({ length: p }, () => new Array(m).fill(0)), r: p, c: m };
    if (D.r === 1 && D.c === 1 && (p > 1 || m > 1) && D.m[0][0] === 0) D = { m: Array.from({ length: p }, () => new Array(m).fill(0)), r: p, c: m };
    if (D.r !== p || D.c !== m) bad('D', 'sssize', 'D', p + '×' + m, D.r + '×' + D.c);
    if (!x0) x0 = { m: Array.from({ length: n }, () => [0]), r: n, c: 1 };
    if (x0.r === 1 && x0.c === n && n > 1) x0 = { m: x0.m[0].map((v) => [v]), r: n, c: 1 };
    if (x0.r !== n || x0.c !== 1) bad('x0', 'sssize', 'x0', n + '×1', x0.r + '×' + x0.c);
    Object.assign(R, { A: A.m, B: B.m, C: C.m, D: D.m, x0: x0.m.map((r) => r[0]), n, nin: m, nout: p });
    return R;
  }
  // ---------------------------------------------------------------------------------------------------
  // One system, two writings. A block holds ONE system: its equations and its four matrices are the same
  // thing written two ways, so going from one to the other rewrites it. Equations that are not linear have
  // no matrices: ssToLin says why instead of showing matrices that would be another system.
  // ---------------------------------------------------------------------------------------------------
  const nNum = (v) => ({ k: 'num', v }), isN = (n, v) => !!n && n.k === 'num' && (v === undefined || n.v === v);
  const nNeg = (a) => (isN(a) ? nNum(-a.v) : a.k === 'neg' ? a.a : { k: 'neg', a });
  /** The sign of a term taken out of it: -k/m → (−, k/m), so that a sum reads « a − k/m·x » and not « a + -k/m·x ». */
  const pull = (n) => { if (n.k === 'neg') { const q = pull(n.a); return { neg: !q.neg, n: q.n }; } if (isN(n) && n.v < 0) return { neg: true, n: nNum(-n.v) }; if (n.k === 'bin' && (n.op === '*' || n.op === '/')) { const q = pull(n.a); if (q.neg) return { neg: true, n: { k: 'bin', op: n.op, a: q.n, b: n.b } }; } return { neg: false, n }; };
  const nMul = (a, b) => {
    if (isN(a, 0) || isN(b, 0)) return nNum(0);
    if (isN(a, 1)) return b; if (isN(b, 1)) return a;
    if (isN(a) && isN(b)) return nNum(a.v * b.v);
    const qa = pull(a), qb = pull(b);
    if (qa.neg || qb.neg) { const m = nMul(qa.n, qb.n); return qa.neg !== qb.neg ? nNeg(m) : m; }
    if (a.k === 'bin' && a.op === '/' && isN(a.a, 1)) return { k: 'bin', op: '/', a: b, b: a.b };   // 1/m · u → u/m
    return { k: 'bin', op: '*', a, b };
  };
  const nDiv = (a, b) => { if (isN(a, 0)) return nNum(0); if (isN(b, 1)) return a; const q = pull(a); return q.neg ? nNeg(nDiv(q.n, b)) : { k: 'bin', op: '/', a, b }; };
  const nAdd = (a, b) => { if (!a || isN(a, 0)) return b || nNum(0); if (!b || isN(b, 0)) return a; if (isN(a) && isN(b)) return nNum(a.v + b.v); const q = pull(b); return q.neg ? { k: 'bin', op: '-', a, b: q.n } : { k: 'bin', op: '+', a, b }; };
  const PREC = { '||': 1, xor: 1.5, '&&': 2, '+': 4, '-': 4, '*': 5, '/': 5, '^': 7 };
  const precOf = (n) => (n.k === 'bin' ? PREC[n.op] || 3 : n.k === 'neg' || n.k === 'not' ? 6 : isN(n) && n.v < 0 ? 6 : 9);
  /** An expression tree written back as text. sp: spaces around + and − (an equation); without, it can stand
   *  as one element of a matrix, where a space starts the next element. */
  function exprText(n, sp) {
    const OPW = { '&&': 'AND', '||': 'OR', xor: 'XOR' };
    const w = (x, min, strict) => { const q = exprText(x, sp), pr = precOf(x); return pr < min || (strict && pr === min) ? '(' + exprText(x, true) + ')' : q; };
    switch (n.k) {
      case 'num': return String(+(+n.v).toPrecision(12));
      case 'id': return n.n;
      case 'neg': return '-' + w(n.a, 5);
      case 'not': return '!' + w(n.a, 6);
      case 'tr': return w(n.a, 9) + "'";
      case 'call': return n.f + '(' + n.args.map((x) => exprText(x, true)).join(', ') + ')';
      case 'bin': { const pr = precOf(n), o = n.op, tight = o === '*' || o === '/' || o === '^' || (!sp && (o === '+' || o === '-')); return w(n.a, pr, o === '^') + (tight ? o : ' ' + (OPW[o] || o) + ' ') + w(n.b, o === '^' ? 6 : pr, o === '-' || o === '/'); }
      default: return '?';
    }
  }
  /** As one element of a matrix: anything that would hold a space goes between parentheses. */
  const elemText = (n) => (precOf(n) <= 4 ? '(' + exprText(n, true) + ')' : exprText(n, false));
  const ssNL = (why, node, arg) => Object.assign(new Error(why), { nl: why, node, arg });
  /** An expression as a sum « coefficient × variable » plus a term free of variables — or the reason why it is
   *  not one (ssNL). vars: the states and the inputs; sub: the intermediate values that depend on them. */
  function linForm(n, vars, sub) {
    const lf = (x) => linForm(x, vars, sub), pure = (f) => f.c.size === 0, K = (f) => f.k || nNum(0);
    const scale = (f, g) => ({ c: new Map([...f.c].map(([v, x]) => [v, g(x)])), k: f.k ? g(f.k) : null });
    switch (n.k) {
      case 'num': return { c: new Map(), k: n };
      case 'id':
        if (vars.has(n.n)) return { c: new Map([[n.n, nNum(1)]]), k: null };
        if (sub.has(n.n)) { const f = sub.get(n.n); return { c: new Map(f.c), k: f.k }; }
        if (n.n === 't') throw ssNL('time', n);
        return { c: new Map(), k: n };
      case 'neg': return scale(lf(n.a), nNeg);
      case 'bin': {
        const a = lf(n.a), b = lf(n.b), o = n.op;
        if (o === '+' || o === '-') {
          const c = new Map(a.c);
          for (const [v, x] of b.c) c.set(v, nAdd(c.get(v), o === '-' ? nNeg(x) : x));
          return { c, k: a.k || b.k ? nAdd(a.k, b.k ? (o === '-' ? nNeg(b.k) : b.k) : null) : null };
        }
        if (o === '*') { if (pure(a)) return scale(b, (x) => nMul(K(a), x)); if (pure(b)) return scale(a, (x) => nMul(x, K(b))); throw ssNL('product', n); }
        if (o === '/') { if (!pure(b)) throw ssNL('division', n); return scale(a, (x) => nDiv(x, K(b))); }
        if (pure(a) && pure(b)) return { c: new Map(), k: { k: 'bin', op: o, a: K(a), b: K(b) } };
        if (o === '^' && pure(b) && isN(K(b), 1)) return a;
        throw ssNL(o === '^' ? 'power' : 'logic', n);
      }
      case 'call': { const fs = n.args.map(lf); if (fs.every(pure)) return { c: new Map(), k: { k: 'call', f: n.f, args: fs.map(K) } }; throw ssNL('function', n, n.f); }
      case 'not': { const f = lf(n.a); if (pure(f)) return { c: new Map(), k: { k: 'not', a: K(f) } }; throw ssNL('logic', n); }
      default: throw ssNL('matrix', n);
    }
  }
  const matText = (M) => '[' + M.map((r) => r.map(elemText).join(', ')).join('; ') + ']';
  /** The four matrices of the system written by equations.
   *  → { ok: true, lin, names } or { ok: false, why, eq, part } (why: 'errors', 'noinput', 'affine', 'product',
   *  'division', 'power', 'function', 'logic', 'time', 'matrix'; eq: the line at fault; part: the piece of it). */
  function ssToLin(p) {
    const R = parseSS(p.nl, p.in, p.out);
    if (!R.states.length && !String(p.nl || '').trim()) return { ok: true, lin: '', names: null };
    if (R.errs.length || R.states.some((q) => !q.ast) || R.aux.some((q) => !q.ast)) return { ok: false, why: 'errors' };
    const xs = R.states.map((q) => q.name), us = R.inputs.slice(), vars = new Set([...xs, ...us]), sub = new Map(), keep = [];
    let eq = '';
    try {
      for (const a of R.aux) { eq = a.name; const f = linForm(a.ast, vars, sub); if (f.c.size) sub.set(a.name, f); else keep.push(a); }   // (a value free of states and inputs stays a line of its own)
      const lin0 = (f, node) => { if (f.k && !isN(f.k, 0)) throw ssNL('affine', f.k); return f; };
      const fx = R.states.map((q) => { eq = q.name + "'"; return lin0(linForm(q.ast, vars, sub)); });
      const fy = R.outputs.map((o) => {
        eq = o;
        if (o.endsWith("'")) return fx[xs.indexOf(o.slice(0, -1))];
        if (xs.includes(o)) return { c: new Map([[o, nNum(1)]]), k: null };
        if (sub.has(o)) return lin0(sub.get(o));
        if (us.includes(o)) return { c: new Map([[o, nNum(1)]]), k: null };
        throw ssNL('affine', { k: 'id', n: o });
      });
      if (!us.length) return { ok: false, why: 'noinput' };   // (said only of a system that is linear: « not linear » comes first)
      const row = (f, names) => names.map((v) => f.c.get(v) || nNum(0));
      const A = fx.map((f) => row(f, xs)), B = fx.map((f) => row(f, us)), C = fy.map((f) => row(f, xs)), D = fy.map((f) => row(f, us));
      const x0 = R.states.map((q) => { try { return [E.parse(String(q.x0 == null || !String(q.x0).trim() ? '0' : q.x0))]; } catch (e) { return [nNum(0)]; } });
      const dZero = D.every((r) => r.every((x) => isN(x, 0)));
      const lines = keep.map((a) => a.name + ' = ' + a.src.trim()).concat(['A  = ' + matText(A), 'B  = ' + matText(B), 'C  = ' + matText(C), 'D  = ' + (dZero ? '0' : D.length === 1 && D[0].length === 1 ? elemText(D[0][0]) : matText(D)), 'x0 = ' + matText(x0)]);
      return { ok: true, lin: lines.join('\n'), names: { x: xs, u: us, y: R.outputs.slice() } };
    } catch (e) {
      if (!e.nl) throw e;
      return { ok: false, why: e.nl, eq, part: e.node ? exprText(e.node, true) : '', arg: e.arg };
    }
  }
  const RE_LINE = /^\s*([A-Za-zα-ωΑ-Ωµ_][\wα-ωΑ-Ωµ]*)\s*=\s*(.+?)\s*$/;
  /** The equations of the system written by its four matrices. → { ok: true, nl, in, out } or { ok: false, why: 'errors' }. */
  function ssFromLin(p) {
    const text = String(p.lin || '');
    if (!text.trim()) return { ok: true, nl: '', in: '', out: '' };
    const M = {}, aux = [];
    try {
      for (const raw of text.split('\n')) {
        const [code] = BQ.params.splitComment(raw);
        if (!code.trim()) continue;
        const m = RE_LINE.exec(code);
        if (!m) return { ok: false, why: 'errors' };
        if (['A', 'B', 'C', 'D', 'x0'].includes(m[1])) { const n = E.parse(m[2]); M[m[1]] = n.k === 'mat' ? n.rows : [[n]]; } else aux.push(m[1] + ' = ' + m[2]);
      }
    } catch (e) { return { ok: false, why: 'errors' }; }
    const { A, B, C } = M;
    if (!A || !B || !C) return { ok: false, why: 'errors' };
    const n = A.length, m = B[0] ? B[0].length : 0, q = C.length, rect = (X, r, c) => X.length === r && X.every((row) => row.length === c);
    if (!n || !m || !q || !rect(A, n, n) || !rect(B, n, m) || !rect(C, q, n)) return { ok: false, why: 'errors' };
    let D = M.D, x0 = M.x0;
    if (!D || (D.length === 1 && D[0].length === 1 && isN(D[0][0], 0))) D = Array.from({ length: q }, () => Array.from({ length: m }, () => nNum(0)));
    if (!rect(D, q, m)) return { ok: false, why: 'errors' };
    if (!x0) x0 = Array.from({ length: n }, () => [nNum(0)]);
    if (x0.length === 1 && x0[0].length === n && n > 1) x0 = x0[0].map((v) => [v]);
    if (!rect(x0, n, 1)) return { ok: false, why: 'errors' };
    // the names the system had when it was written by equations, if it still has the same sizes
    const L = p.lnames || {}, isId = (v) => /^[A-Za-zα-ωΑ-Ωµ_][\wα-ωΑ-Ωµ]*$/.test(v), gen = (c, k) => Array.from({ length: k }, (_, i) => (k === 1 ? c : c + (i + 1)));
    const okN = (a, k) => Array.isArray(a) && a.length === k && a.every(isId) && new Set(a).size === k;
    const xs = okN(L.x, n) ? L.x : gen('x', n), us = okN(L.u, m) ? L.u : gen('u', m), id = (v) => ({ k: 'id', n: v });
    const sum = (ra, rb) => { let acc = null; ra.forEach((c, j) => { acc = nAdd(acc, nMul(c, id(xs[j]))); }); rb.forEach((c, j) => { acc = nAdd(acc, nMul(c, id(us[j]))); }); return exprText(acc || nNum(0), true); };
    const lines = aux.slice(), outs = [], used = new Set([...xs, ...us]);
    A.forEach((r, i) => lines.push(xs[i] + "' = " + sum(r, B[i])));
    C.forEach((r, j) => {
      const one = r.filter((c) => !isN(c, 0)), k = r.findIndex((c) => isN(c, 1));
      if (one.length === 1 && k >= 0 && D[j].every((c) => isN(c, 0))) { outs.push(xs[k]); return; }   // the output is a state: no line for it
      let nm = L.y && L.y.length === q && isId(L.y[j] || '') && !used.has(L.y[j]) ? L.y[j] : (q === 1 ? 'y' : 'y' + (j + 1));
      while (used.has(nm)) nm += '_';
      used.add(nm); outs.push(nm); lines.push(nm + ' = ' + sum(r, D[j]));
    });
    x0.forEach((r, i) => lines.push(xs[i] + '(0) = ' + exprText(r[0], true)));
    return { ok: true, nl: lines.join('\n'), in: us.join(', '), out: outs.join(', ') };
  }
  /** Rewrites the system of a block in the other way (to: 'lin' or 'nl'). → { ok: true, patch } with what to put
   *  in b.p, or { ok: false, why, … }. While the writing shown has not been changed since the last passage, the
   *  other one is given back as it was typed (`twin`), not rebuilt: going to look at the matrices and coming
   *  back leaves the equations as the user wrote them. */
  function ssSwitch(p, to) {
    const tw = p.twin, sameNl = !!tw && tw.nl === p.nl && tw.in === p.in && tw.out === p.out, sameLin = !!tw && tw.lin === p.lin;
    if (to === 'lin') {
      if (sameNl) return { ok: true, patch: { mode: 'lin', lin: tw.lin } };
      const r = ssToLin(p);
      if (!r.ok) return r;
      return { ok: true, patch: { mode: 'lin', lin: r.lin, lnames: r.names, twin: { nl: p.nl, in: p.in, out: p.out, lin: r.lin } } };
    }
    if (sameLin) return { ok: true, patch: { mode: 'nl', nl: tw.nl, in: tw.in, out: tw.out } };
    const r = ssFromLin(p);
    if (!r.ok) return r;
    return { ok: true, patch: { mode: 'nl', nl: r.nl, in: r.in, out: r.out, twin: { nl: r.nl, in: r.in, out: r.out, lin: p.lin } } };
  }
  // ---------------------------------------------------------------------------------------------------
  // Transfer function / differential equation of order n: one list of coefficients for each side
  // ---------------------------------------------------------------------------------------------------
  /** « 1, 0.4, 1 », « [m, c, k] », « m c k »: coefficients, highest order first. → { asts, v (numbers, with vals), err } */
  function coefList(text, vals) {
    let s = String(text == null ? '' : text).trim();
    if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1);
    s = s.replace(/;/g, ',').trim();                       // (one row; the commas stay: « m, a - b, k », « max(a, b) c »)
    if (!s.replace(/,/g, '').trim()) s = '';
    if (!s) return { asts: [], v: [], err: { code: 'tfempty', args: [] } };
    let ast;
    try { ast = E.parse('[' + s + ']'); } catch (ex) { return { asts: [], v: [], err: { code: ex.code || 'syntax', args: ex.args || [] } }; }
    const asts = ast.k === 'mat' ? ast.rows[0] : [ast];
    if (!vals) return { asts, v: null };
    const v = [];
    for (const a of asts) {
      try { const r = E.evalStatic(a, (name) => { if (!vals.has(name)) throw { code: E.nameErr(name, 'undef'), args: [name] }; return vals.get(name); }, () => {}); if (r.m) throw { code: 'needscalar', args: [] }; v.push(r.s); }
      catch (ex) { return { asts, v: [], err: { code: ex.code || 'syntax', args: ex.args || [] } }; }
    }
    return { asts, v };
  }
  /** What a transfer-function block holds: orders, coefficient trees by order (num, den), numbers (a, b) with vals. */
  function tfInfo(p, vals) {
    const N = coefList(p.num, vals), Dn = coefList(p.den, vals);
    if (Dn.err) return { err: Dn.err, key: 'den' };
    if (N.err) return { err: N.err, key: 'num' };
    const terms = (asts) => asts.map((a, i) => ({ a, k: asts.length - 1 - i }));
    const info = { n: Dn.asts.length - 1, m: N.asts.length - 1, num: terms(N.asts), den: terms(Dn.asts) };
    if (info.m > info.n) return Object.assign(info, { err: { code: 'tfimproper', args: [info.m, info.n] }, key: 'num' });
    if (vals) { if (Dn.v[0] === 0) return Object.assign(info, { err: { code: 'tfden0', args: [] }, key: 'den' }); info.a = Dn.v; info.b = N.v; }
    return info;
  }
  const SUPD = '⁰¹²³⁴⁵⁶⁷⁸⁹', sup = (k) => String(k).replace(/\d/g, (c) => SUPD[c]);
  /** The terms of a polynomial, zero ones left out: [{ neg, coef (text, '' when it is 1), k }] */
  function polyTerms(terms) {
    const out = [];
    for (const { a, k } of terms) { if (isN(a, 0)) continue; const q = pull(a); out.push({ neg: q.neg, coef: isN(q.n, 1) ? '' : q.n.k === 'bin' ? '(' + exprText(q.n, true) + ')' : exprText(q.n, true), k }); }
    return out;
  }
  /** « m·s² + c·s + k »: sym(k) writes the symbol of order k ('' when the term has none). */
  function polyText(terms, sym) {
    const T = polyTerms(terms);
    if (!T.length) return '0';
    return T.map((q, i) => { const sy = sym(q.k), body = q.coef && sy ? q.coef + '·' + sy : q.coef || sy || '1'; return (i ? (q.neg ? ' − ' : ' + ') : q.neg ? '−' : '') + body; }).join('');
  }
  const symS = (k) => (k === 0 ? '' : k === 1 ? 's' : 's' + sup(k));
  const symD = (name) => (k) => name + (k <= 3 ? "'".repeat(k) : '⁽' + sup(k) + '⁾');
  /** The two writings of the block as plain text: { num, den } of H(s), and the equation « lhs = rhs ». */
  function tfText(p, yName, uName) {
    const I = tfInfo(p, null);
    if (I.err && !I.den) return { err: I.err };
    return { n: I.n, m: I.m, num: polyText(I.num, symS), den: polyText(I.den, symS), lhs: polyText(I.den, symD(yName || 'y')), rhs: polyText(I.num, symD(uName || 'u')), err: I.err || null };
  }
  // ---- the same, as LaTeX (the page renders it with KaTeX)
  /** A name of the app in LaTeX: what follows the first underscore, or the digits at the end, is an index
   *  (the rule of draw.js nameParts); a name of several letters is kept together. */
  function nameTeX(name) {
    const n = String(name == null ? '' : name);
    let base = n, idx = '';
    const m = /^([^_]+)_+(.*[^_])$/.exec(n), d = m ? null : /^(.*?\D)(\d+)$/.exec(n);
    if (m) { base = m[1]; idx = m[2].replace(/_+/g, ','); } else if (d) { base = d[1]; idx = d[2]; }
    const safe = (x) => x.replace(/[\\{}$&#%^~]/g, '').replace(/_/g, '\\_');
    const one = (x) => ([...x].length === 1 ? safe(x) : '\\mathit{' + safe(x) + '}');
    return one(base) + (idx ? '_{' + (/^[\d,]+$/.test(idx) || [...idx].length === 1 ? safe(idx) : '\\mathrm{' + safe(idx) + '}') + '}' : '');
  }
  const TEXFN = { sin: '\\sin', cos: '\\cos', tan: '\\tan', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', ln: '\\ln', log: '\\ln', log10: '\\log_{10}', min: '\\min', max: '\\max' };
  /** The logical operators are written with words, in the language shown (the signs when there is no text, in the tests). */
  const logTeX = (k, sign) => (BQ.t ? '\\ \\text{' + BQ.t(k) + '}\\ ' : sign);
  /** An expression tree in LaTeX: fractions as fractions, products by a thin space, functions by their names. */
  function exprTeX(n) {
    const par = (x) => '\\left(' + exprTeX(x) + '\\right)', w = (x, min) => (precOf(x) < min ? par(x) : exprTeX(x));
    switch (n.k) {
      case 'num': { const t = String(+(+n.v).toPrecision(12)), e = /^(-?[\d.]+)e([+-]?\d+)$/.exec(t); return e ? e[1] + '\\times 10^{' + (+e[2]) + '}' : t; }
      case 'id': return n.n === 'pi' ? '\\pi' : nameTeX(n.n);
      case 'neg': return '-' + w(n.a, 5);
      case 'not': return '\\text{NOT}\\ ' + w(n.a, 6);      // (translated, « si non (u > 3) » would read as the « sinon » of the block)
      case 'call': {
        const a = n.args;
        if (n.f === 'sqrt' && a.length === 1) return '\\sqrt{' + exprTeX(a[0]) + '}';
        if (n.f === 'abs' && a.length === 1) return '\\left|' + exprTeX(a[0]) + '\\right|';
        if (n.f === 'exp' && a.length === 1) return '\\mathrm{e}^{' + exprTeX(a[0]) + '}';
        return (TEXFN[n.f] || '\\operatorname{' + n.f.replace(/_/g, '\\_') + '}') + '\\left(' + a.map(exprTeX).join(',\\,') + '\\right)';
      }
      case 'bin': {
        const o = n.op;
        if (o === '/') return '\\frac{' + exprTeX(n.a) + '}{' + exprTeX(n.b) + '}';
        if (o === '^') return (n.a.k === 'id' || isN(n.a) && n.a.v >= 0 ? exprTeX(n.a) : '{' + w(n.a, 8) + '}') + '^{' + exprTeX(n.b) + '}';
        if (o === '*') return w(n.a, 5) + (isN(n.a) && isN(n.b) ? '\\cdot ' : '\\,') + w(n.b, 5);
        if (o === '+') return w(n.a, 4) + ' + ' + w(n.b, 4);
        if (o === '-') return w(n.a, 4) + ' - ' + w(n.b, 5);
        const rel = { '<=': '\\le', '>=': '\\ge', '==': '=', '!=': '\\ne', '&&': logTeX('if_and', '\\land'), '||': logTeX('if_or', '\\lor'), xor: logTeX('if_xor', '\\oplus') }[o] || o;
        return w(n.a, 4) + ' ' + rel + ' ' + w(n.b, 4);
      }
      default: return '?';
    }
  }
  /** A polynomial in LaTeX; sym(k) writes the symbol of order k ('' when the term has none). */
  function polyTeX(terms, sym) {
    const out = [];
    for (const { a, k } of terms) {
      if (isN(a, 0)) continue;
      const q = pull(a), sy = sym(k), one = isN(q.n, 1), c = one ? '' : precOf(q.n) <= 4 ? '\\left(' + exprTeX(q.n) + '\\right)' : exprTeX(q.n);
      out.push((out.length ? (q.neg ? ' - ' : ' + ') : q.neg ? '-' : '') + (c && sy ? c + '\\,' + sy : c || sy || '1'));
    }
    return out.length ? out.join('') : '0';
  }
  const texS = (k) => (k === 0 ? '' : k === 1 ? 's' : 's^{' + k + '}');
  /** dᵏ(name)/dtᵏ, written in full: the student who does not know H(s) reads the derivatives. */
  const texD = (name) => (k) => (k === 0 ? nameTeX(name) : '\\dfrac{\\mathrm{d}' + (k > 1 ? '^{' + k + '}' : '') + nameTeX(name) + '}{\\mathrm{d}t' + (k > 1 ? '^{' + k + '}' : '') + '}');
  /** The two writings of a transfer-function block in LaTeX: { h: « H(s) = N/D », ode: « … = … » }. */
  function tfTeX(p, yName, uName) {
    const I = tfInfo(p, null);
    if (!I.num || !I.den) return null;
    return { h: 'H(s) = \\dfrac{' + polyTeX(I.num, texS) + '}{' + polyTeX(I.den, texS) + '}', ode: polyTeX(I.den, texD(yName || 'y')) + ' = ' + polyTeX(I.num, texD(uName || 'u')) };
  }
  function tfSim(b, cx) {
    const I = tfInfo(b.p, cx.vals), y = cx.y;
    if (I.err) { cx.err(I.err.code, I.err.args, I.key); return { out: () => {} }; }
    const n = I.n, an = I.a[0], al = [], be = [];                  // al[i], be[i]: coefficients of order i, divided by aₙ
    for (let i = 0; i <= n; i++) { al[i] = I.a[n - i] / an; be[i] = (I.b[I.m - i] === undefined ? 0 : I.b[I.m - i]) / an; }
    if (n === 0) { const g = be[0], i = cx.inp(0), o = cx.outp(0); return { direct: true, rng: [lin([[g, cx.u(0)]])], out: () => { y[o] = g * y[i]; }, dif: (k, Dd) => { const d = Dd(0); return { f: (c) => g * d.f(c), deps: d.deps }; } }; }
    // controllable form: z₁' = z₂ … zₙ' = u − Σ αᵢ·zᵢ₊₁ ; y = Σ (βᵢ − βₙ·αᵢ)·zᵢ₊₁ + βₙ·u
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i < n - 1 ? (j === i + 1 ? 1 : 0) : -al[j])));
    const B = Array.from({ length: n }, (_, i) => [i === n - 1 ? 1 : 0]), C = [Array.from({ length: n }, (_, i) => be[i] - be[n] * al[i])], D = [[be[n]]];
    // initial conditions y(0), y'(0)…: they are states only when the right-hand side has no derivative of the input
    let x0 = new Array(n).fill(0);
    const ic = String(b.p.ic || '').trim();
    if (ic) {
      const L = coefList(ic, cx.vals);
      if (L.err) cx.err(L.err.code, L.err.args, 'ic');
      else if (I.m > 0) cx.err('tficnum', [], 'ic');
      else if (L.v.length > n) cx.err('tficlen', [n], 'ic');
      else if (be[0] === 0) cx.err('tficnum', [], 'ic');
      else x0 = x0.map((_, i) => (L.v[i] || 0) * (L.asts[i] ? cx.sc('ic', L.asts[i]) : 1) / be[0]);
    }
    return linSim(cx, { A, B, C, D, n, nin: 1, nout: 1, x0 }, false);
  }
  const linCache = new Map();
  function ssShape(b) {
    if (b.p.mode === 'lin') {
      // number of ports from the text alone (parameters not needed: only the shapes matter when they are literal)
      const key = b.p.lin;
      if (!linCache.has(key)) {
        const count = (name, rows) => {
          const m = new RegExp('^\\s*' + name + '\\s*=\\s*\\[([^\\]]*)\\]', 'm').exec(key);
          if (!m) return 1;
          const r = m[1].split(';').map((x) => x.trim()).filter(Boolean);
          return rows ? r.length : (r[0] || '').split(/[\s,]+/).filter(Boolean).length;
        };
        linCache.set(key, { nin: Math.max(1, count('B', false)), nout: Math.max(1, count('C', true)) });
        if (linCache.size > 60) linCache.delete(linCache.keys().next().value);
      }
      return linCache.get(key);
    }
    const R = ssOf(b);
    return { nin: R.inputs.length, nout: Math.max(1, R.outputs.length), R };
  }
  /** ẋ = A·x + B·u, y = C·x + D·u with numeric matrices: states, outputs, and the exact derivative of an output. */
  function linSim(cx, R, hidden) {
    const y = cx.y, { A, B, C, D, n } = R, m = R.nin, p = R.nout;
    const xi = R.x0.map((v, i) => cx.state(v, 'x' + (i + 1)));
    const ins = Array.from({ length: m }, (_, j) => cx.inp(j)), outs = Array.from({ length: p }, (_, k) => cx.outp(k));
    const hid = hidden ? xi.map((_, i) => cx.hidden('x' + (i + 1), '')) : [];
    const direct = D.some((r) => r.some((v) => v !== 0));
    const dxi = (c, i) => { let s = 0; for (let j = 0; j < n; j++) s += A[i][j] * c.x[xi[j]]; for (let j = 0; j < m; j++) s += B[i][j] * y[ins[j]]; return s; };
    const X = xi.map((i) => cx.st(i)), U = ins.map((_, j) => cx.u(j)), of = (P, Q) => lin(P.map((v, i) => [v, X[i]]).concat(Q.map((v, j) => [v, U[j]])));
    for (let i = 0; i < n; i++) { const r = of(A[i], B[i]); if (B[i].some((v) => v !== 0)) cx.drive(r, xi[i]); else cx.rate(r, xi[i]); }
    return {
      direct, xi, rng: outs.map((_, k) => of(C[k], D[k])),
      out: (c) => {
        for (let i = 0; i < hid.length; i++) y[hid[i]] = c.x[xi[i]];
        for (let k = 0; k < p; k++) { let s = 0; for (let i = 0; i < n; i++) s += C[k][i] * c.x[xi[i]]; if (direct) for (let j = 0; j < m; j++) s += D[k][j] * y[ins[j]]; y[outs[k]] = s; }
      },
      der: (c, dx) => { for (let i = 0; i < n; i++) dx[xi[i]] = dxi(c, i); },
      // d/dt of output k = C·ẋ + D·u̇: ẋ is known (it is the equation), u̇ is asked upstream only where D is not zero
      dif: (k, Dd) => {
        const du = D[k].map((v, j) => (v !== 0 ? Dd(j) : null)), deps = ins.slice();
        for (const q of du) if (q) deps.push(...q.deps);
        return { f: (c) => { let s = 0; for (let i = 0; i < n; i++) if (C[k][i] !== 0) s += C[k][i] * dxi(c, i); for (let j = 0; j < m; j++) if (du[j]) s += D[k][j] * du[j].f(c); return s; }, deps };
      },
    };
  }
  function ssSim(b, cx) {
    const y = cx.y;
    if (b.p.mode === 'lin') {
      const R = ssLin(b.p.lin, cx.vals);
      if (R.errs.length) { const e = R.errs[0]; cx.err(e.code, e.args, 'lin', e); return { out: () => {} }; }
      return linSim(cx, R, true);
    }
    const R = ssOf(b);
    if (R.errs.length) { const e = R.errs[0]; cx.err(e.code, e.args, 'nl', e); return { out: () => {} }; }
    const xi = new Map(), vars = { t: cx.time };
    const fail = (code, args, line, ex) => { cx.err(code, args, 'nl', { line, s: ex && ex.s, e: ex && ex.e }); };
    for (const S of R.states) {
      let x0 = 0;
      if (S.x0 != null) { const r = BQ.params.evalExpr(S.x0, cx.vals); if (r.err) fail(r.err.code, r.err.args, S.x0line); else if (r.v.m) fail('needscalar', [], S.x0line); else x0 = r.v.s; }
      const i = cx.state(x0, S.name);
      xi.set(S.name, i);
      vars[S.name] = cx.st(i);
    }
    R.inputs.forEach((n, j) => { vars[n] = cx.u(j); });
    // auxiliaries: compiled when first needed; a cycle between them is an algebraic loop inside the block
    const auxDef = new Map(R.aux.map((a) => [a.name, a])), auxFn = new Map(), busy = new Set(), usesInput = new Map();
    const inSet = new Set(R.inputs);
    let ok = true;
    function compileAst(ast, line, track) {
      try {
        return E.compile(ast, (name, node) => {
          if (inSet.has(name) && track) track.dep = true;
          if (name in vars) return vars[name];
          if (auxDef.has(name)) {
            if (busy.has(name)) throw { code: 'ssloop', args: [name], s: node.s, e: node.e };
            if (!auxFn.has(name)) { busy.add(name); const tr = { dep: false }; const f = compileAst(auxDef.get(name).ast, auxDef.get(name).line, tr); busy.delete(name); auxFn.set(name, f || (() => NaN)); usesInput.set(name, tr.dep); }
            if (track && usesInput.get(name)) track.dep = true;
            return auxFn.get(name);
          }
          const v = cx.vals.get(name);
          if (!v) throw { code: E.nameErr(name, 'undef'), args: [name], s: node.s, e: node.e };
          if (v.m) throw { code: 'needscalar', args: [name], s: node.s, e: node.e };
          return v.s;
        }, { zc: (g) => cx.zc(g) });
      } catch (ex) { ok = false; fail(ex.code || 'syntax', ex.args || [], line, ex); return null; }
    }
    const eqDep = R.states.map(() => ({ dep: false })), eqs = R.states.map((S, i) => (S.ast ? compileAst(S.ast, S.line, eqDep[i]) : null));
    let direct = false;
    const outs = R.outputs.map((n, k) => {
      // « x' »: the derivative of the state x, that is its equation (it follows the inputs at once when the equation uses them)
      const d = n.endsWith("'") ? R.states.findIndex((S) => S.name === n.slice(0, -1)) : -1, tr = d >= 0 ? eqDep[d] : { dep: false };
      const f = d >= 0 ? eqs[d] : compileAst({ k: 'id', n, s: 0, e: 1 }, R.outAt[k] == null ? 0 : R.outAt[k], tr);
      if (tr.dep) direct = true;
      return [cx.outp(k), f];
    });
    const hid = R.states.map((S) => [cx.hidden(S.name, R.unit[S.name] || ''), xi.get(S.name)]);
    if (!ok || eqs.some((f) => !f) || outs.some((o) => !o[1])) return { out: () => {} };
    const idx = R.states.map((S) => xi.get(S.name));
    eqs.forEach((f, i) => cx.drive(f, idx[i]));
    return {
      direct, rng: outs.map((o) => o[1]),
      out: (c) => { for (const [h, i] of hid) y[h] = c.x[i]; for (const [o, f] of outs) y[o] = f(c); },
      der: (c, dx) => { for (let i = 0; i < eqs.length; i++) dx[idx[i]] = eqs[i](c); },
      // an output that is a state: its derivative is its equation. Any other output is not derived here.
      dif: (k) => { const d = R.states.findIndex((S) => S.name === R.outputs[k]); if (d < 0) throw { code: 'dernot' }; return { f: (c) => eqs[d](c), deps: R.inputs.map((_, j) => cx.inp(j)) }; },
    };
  }

  // ---------------------------------------------------------------------------------------------------
  // Table 1D
  // ---------------------------------------------------------------------------------------------------
  /** The points of a table. sc(key, ast): what the number of a cell (key: 'x' or 'y') is multiplied by to be in SI */
  function tablePoints(b, vals, sc) {
    const r = BQ.params.evalExpr('[' + b.p.pts + ']', vals);
    if (r.err) return { err: r.err };
    const M = r.v.m ? r.v : null;
    if (!M || M.c !== 2 || M.r < 2) return { err: { code: 'tablefmt', args: [] } };
    const cells = sc ? E.parse('[' + b.p.pts + ']').rows : null;
    const pts = M.m.map((x, i) => (cells && cells[i] && cells[i].length === 2 ? [x[0] * sc('x', cells[i][0]), x[1] * sc('y', cells[i][1])] : [x[0], x[1]])).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < pts.length; i++) if (pts[i][0] === pts[i - 1][0]) return { err: { code: 'tabledup', args: [pts[i][0]] } };
    return { pts };
  }
  function tableFn(pts, extrap) {
    const n = pts.length;
    return (u) => {
      if (u <= pts[0][0]) return extrap === 'slope' ? pts[0][1] + (u - pts[0][0]) * (pts[1][1] - pts[0][1]) / (pts[1][0] - pts[0][0]) : pts[0][1];
      if (u >= pts[n - 1][0]) return extrap === 'slope' ? pts[n - 1][1] + (u - pts[n - 1][0]) * (pts[n - 1][1] - pts[n - 2][1]) / (pts[n - 1][0] - pts[n - 2][0]) : pts[n - 1][1];
      let i = 1;
      while (pts[i][0] < u) i++;
      const a = pts[i - 1], q = pts[i];
      return a[1] + (u - a[0]) * (q[1] - a[1]) / (q[0] - a[0]);
    };
  }

  /** The slope of a table at u (at one of its points, the mean of both sides), and its range on ranges of u. */
  function tableSlope(pts, extrap) {
    const n = pts.length, sl = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0])), end = (k) => (extrap === 'slope' ? sl[k] : 0);
    const S = [end(0), ...sl, end(n - 2)];                        // S[i]: the slope before the point i
    const seg = (u) => { let i = 0; while (i < n && pts[i][0] < u) i++; return i; };
    const f = tableFn(pts, extrap);
    return {
      slopes: (R, A) => { let s0 = Infinity, s1 = -Infinity; for (let i = seg(A[0]); ; i++) { s0 = Math.min(s0, S[i]); s1 = Math.max(s1, S[i]); if (!(i < n && pts[i][0] <= A[1])) break; } R[0] = s0; R[1] = s1; R[2] = s0 === s1 ? 0 : -Infinity; R[3] = s0 === s1 ? 0 : Infinity; return R; },
      at: (u) => { const i = seg(u); return i < n && pts[i][0] === u ? (S[i] + S[i + 1]) / 2 : S[i]; },
      range: (R, A) => {
        let i = seg(A[0]), lo = Math.min(f(A[0]), f(A[1])), hi = Math.max(f(A[0]), f(A[1])), s0 = S[i], s1 = S[i];
        for (; i < n && pts[i][0] <= A[1]; i++) { lo = Math.min(lo, pts[i][1]); hi = Math.max(hi, pts[i][1]); s0 = Math.min(s0, S[i + 1]); s1 = Math.max(s1, S[i + 1]); }
        const q = [s0 * A[2], s0 * A[3], s1 * A[2], s1 * A[3]].map((v) => (v === v ? v : 0));
        R[0] = lo; R[1] = hi; R[2] = Math.min(...q); R[3] = Math.max(...q);
        return R;
      },
    };
  }

  // ---------------------------------------------------------------------------------------------------
  // Catalogue
  // ---------------------------------------------------------------------------------------------------
  const one = () => 1, zero = () => 0;
  const stat = (f) => (b, cx) => { const g = f(b, cx), i = cx.inp(0), o = cx.outp(0), y = cx.y; return { direct: true, out: () => { y[o] = g(y[i]); } }; };
  const satLim = (b, cx) => {
    const hi = cx.P('hi'), lo = b.p.sym ? -hi : cx.P('lo');
    if (!(lo < hi)) cx.err('order', [], b.p.sym ? 'hi' : 'lo');
    return [lo, hi];
  };
  /** Pure delay in continuous time, y(t) = u(t − τ) (transfer e^(−τ·s)). The block keeps what its input was at
   *  every point the solver keeps, and reads it back τ earlier, by interpolation. No step is longer than τ, so
   *  what is read is always already known; a jump of the input is planned to come out τ later, and the solver
   *  stops there. Before t = τ the output is y0. */
  function tdelaySim(b, cx) {
    const i = cx.inp(0), o = cx.outp(0), y = cx.y, tau = cx.P('tau'), y0 = cx.P('y0');
    if (!(tau >= 0)) { cx.err('positive0', [], 'tau'); return { out: () => {} }; }
    if (tau === 0) return { direct: true, rng: [cx.u(0)], out: () => { y[o] = y[i]; }, dif: (k, Dd) => Dd(0) };      // (a wire)
    if (cx.tEnd / tau > 200000) { cx.err('tdsmall', [], 'tau'); return { out: () => {} }; }
    cx.hcap(tau);
    // An input that depends on the time alone is not kept but computed again τ earlier. Any other is kept with its slope on both sides of
    // each point (A: before, B: after; NaN when it has none that is known), and points are added inside a step until a cubic
    // between two of them is the signal, to the tolerance of the run: what the solver steps over, the delay must not lose.
    const P = cx.past(0);
    let T = [], V = [], A = [], B = [], brk = [tau], vmax = 0, mode = null, tired = 0, turns = 0;
    const put = (t, v) => { T.push(t); V.push(v); A.push(NaN); B.push(NaN); };
    cx.tev((t) => BQ.ranges.after(brk, t * (1 + 1e-12) + 1e-300));
    /** Something at the instant s of the input will come out τ later, later than t: the solver is to stop there. */
    const plan = (s, t) => { const tb = s + tau; if (tb > t * (1 + 1e-12) && tb <= cx.tEnd * (1 + 1e-12) && (!brk.length || tb > brk[brk.length - 1] * (1 + 1e-12))) { brk.push(tb); cx.tevNew(); } };
    /** A corner: the slopes on both sides of a point differ, beside what the signal does around it (c: its mean slope). Two delays in
     *  a loop make more of them at each turn: beyond a number, the error of the step alone deals with them, as with any curve. */
    const corner = (a, b, c) => turns < 20000 && Math.abs(a) < Infinity && Math.abs(b) < Infinity && Math.abs(b - a) > 1e-3 * Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
    const slopeOn = (look, s) => { const R = look.range(P.q, s, s); return R[3] - R[2] <= 1e-6 * Math.max(Math.abs(R[2]), Math.abs(R[3])) ? (R[2] + R[3]) / 2 : NaN; };
    cx.hist((c, t, look) => {
      const v = y[i], n = T.length;
      if (Math.abs(v) > vmax) vmax = Math.abs(v);
      if (n && T[n - 1] === t) {
        // a second value at the same instant, and a different one: the input has jumped; the jump comes out τ
        // later. (The two sides of an instant where the solver merely stopped differ by a rounding: not a jump.)
        if (Math.abs(v - V[n - 1]) > 1e-7 * vmax) { plan(t, t); fill.was = NaN; }
        else return;                                                  // (the same point twice: kept once)
      } else if (n && timed()) {
        // (a signal known in advance that turns here, as the corner of a triangle: without a stop τ later, a step would go over the corner, or over a whole short triangle)
        const d = 1e-6 * (t - T[n - 1]); if (corner(slopeOn(look, t - d), slopeOn(look, t + d), (v - V[n - 1]) / (t - T[n - 1]))) { turns++; plan(t, t); }
      } else if (n && P.ranged()) fill(t, v, look);
      put(t, v);
      if (fill.end === t) A[T.length - 1] = fill.slope;
    });
    const timed = () => { if (mode === null) mode = P.timed(); return mode; };
    /** The points to add between the last one kept and (t, v). */
    function fill(t, v, look) {
      const slope = (s) => slopeOn(look, s);
      const t0 = T[T.length - 1], d = 1e-6 * (t - t0), todo = [[t, v, slope(t - d)]];      // (an end may be a corner: the slope is taken just inside)
      let p = t0, vp = V[V.length - 1], sp = slope(t0 + d), work = tired > 5 ? 40 : 3000;                 // (after a few failures: as well as can be)
      while (todo.length) {
        const [q, vq, sq] = todo[todo.length - 1], w = q - p, m = p + w / 2;
        let ok = w <= look.tiny || work < 0;
        if (!ok) {
          const vm = look.at(P.q, m), tol = look.atol + look.rtol * vmax;
          if (Math.abs(vm) > vmax) vmax = Math.abs(vm);
          // (at the middle, and at a point beside it: an error that changes sign there, as that of a sine around one of its zeros, is nothing at the middle)
          ok = Math.abs(vm - ((vp + vq) / 2 + w / 8 * (sp - sq))) <= tol && Math.abs(look.at(P.q, p + 0.276 * w) - (0.813521152 * vp + 0.186478848 * vq + w * (0.144672576 * sp - 0.055151424 * sq))) <= tol;
          if (ok) { const R = look.range(P.q, p, q), lo = Math.min(vp, vm, vq), hi = Math.max(vp, vm, vq), e = 0.35 * (hi - lo) + tol * Math.max(30, 0.1 * cx.tEnd / w); ok = R[0] >= lo - e && R[1] <= hi + e; }
          if (!ok) { if (--work < 0 && ++tired === 5) look.warn(b.id); todo.push([m, vm, slope(m)]); continue; }
        }
        todo.pop(); B[B.length - 1] = sp;
        // (a corner is between two points next to nothing apart, one on each side of the crossing that makes it: the slopes compared are those
        // of the last stretch before them and of the first one after)
        if (w > 1e-9 * cx.tEnd) { if (corner(fill.was, sp, (vq - vp) / w)) { turns++; plan(p, t); } fill.was = sq; }
        if (todo.length) { put(q, vq); A[A.length - 1] = sq; } else { fill.end = q; fill.slope = sq; }
        p = q; vp = vq; sp = sq;
      }
    }
    const cellAt = (s) => { let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= s) lo = m; else hi = m; } return lo; };      // the last point at or before s (after a jump: its new side)
    const cubic = (a, Q) => { const w = T[a + 1] - T[a], d = V[a + 1] - V[a], p = w * B[a], q = w * A[a + 1]; Q[0] = V[a]; Q[1] = p; Q[2] = 3 * d - 2 * p - q; Q[3] = p + q - 2 * d; return w; };
    const C4 = new Float64Array(5), R4 = new Float64Array(4), RR = new Float64Array(4);
    const at = (s) => {
      const n = T.length;
      if (!n) return y0;
      if (s >= T[n - 1]) return V[n - 1];
      const a = cellAt(s), z = a + 1, t0 = T[a], t1 = T[z];
      if (B[a] === B[a] && A[z] === A[z]) { const th = (s - t0) / cubic(a, C4); return C4[0] + th * (C4[1] + th * (C4[2] + th * C4[3])); }
      // through the neighbours too when they are on the same smooth piece (not across a jump)
      // (a neighbour almost on top of an end of the interval adds nothing: the next one is taken instead)
      const near = 0.2 * (t1 - t0), P = [];
      let pre = a > 0 && T[a - 1] < t0 ? a - 1 : -1, post = z < n - 1 && T[z + 1] > t1 ? z + 1 : -1;
      if (pre > 0 && t0 - T[pre] < near && T[pre - 1] < T[pre]) pre--;
      if (post >= 0 && post < n - 1 && T[post] - t1 < near && T[post + 1] > T[post]) post++;
      if (pre >= 0) P.push(pre); P.push(a, z); if (post >= 0) P.push(post);
      if (P.every((q) => V[q] === V[a])) return V[a];           // (a flat piece is given back as it is, to the last digit)
      let r = 0;
      for (let p = 0; p < P.length; p++) { let w = 1; for (let q = 0; q < P.length; q++) if (q !== p) w *= (s - T[P[q]]) / (T[P[p]] - T[P[q]]); r += w * V[P[p]]; }
      return r;
    };
    const out = (t) => { const s = t - tau; return s < 0 ? y0 : timed() ? P.at(s) : at(s); };
    /** The range of the output from ta to tb: that of the input τ earlier. */
    const range = (ta, tb) => {
      let a = ta - tau, b = tb - tau;
      if (b < 0 || (b === 0 && a < b)) { RR[0] = RR[1] = y0; RR[2] = RR[3] = 0; return RR; }
      { const e = 2e-15 * (Math.abs(ta) + tau); if (b - a > 10 * e) { a += e; b -= e; } }       // (not the other side of a jump, for the rounding of t − τ)
      const early = a < 0; if (early) a = 0;
      if (timed()) RR.set(P.range(a, b)); else {
        const n = T.length;
        if (!n) return BQ.ranges.INF4;
        RR[0] = RR[2] = Infinity; RR[1] = RR[3] = -Infinity;
        const join = (lo, hi, c, d) => { if (lo < RR[0]) RR[0] = lo; if (hi > RR[1]) RR[1] = hi; if (c < RR[2]) RR[2] = c; if (d > RR[3]) RR[3] = d; };
        if (b >= T[n - 1] || n < 2) join(V[n - 1], V[n - 1], 0, 0);
        if (a < T[n - 1]) for (let k = cellAt(a); k < n - 1 && (T[k] < b || a === b); k++) {
          const w = T[k + 1] - T[k];
          if (!(w > 0)) { join(V[k], V[k], -Infinity, Infinity); continue; }
          if (B[k] === B[k] && A[k + 1] === A[k + 1]) { cubic(k, C4); const p = Math.max(0, (a - T[k]) / w), q = Math.min(1, (b - T[k]) / w); BQ.ranges.poly4(R4, C4, 0, (p + q) / 2, (q - p) / 2, w); join(R4[0], R4[1], R4[2], R4[3]); } else { const d = Math.abs(V[k + 1] - V[k]); join(Math.min(V[k], V[k + 1]) - d, Math.max(V[k], V[k + 1]) + d, -Infinity, Infinity); }
          if (a === b) break;
        }
      }
      if (early) { RR[0] = Math.min(RR[0], y0); RR[1] = Math.max(RR[1], y0); RR[2] = -Infinity; RR[3] = Infinity; }
      return RR;
    };
    return {
      nodif: 'dernot', rng: [Object.assign((c) => (c.scan ? out(c.t) : y[o]), { iv: range, deps: P.deps, bend: true })],
      out: (c) => { y[o] = out(c.t); },
      init: () => { T = []; V = []; A = []; B = []; brk = [tau]; vmax = 0; tired = 0; turns = 0; fill.end = fill.was = NaN; },
    };
  }
  /* Two blocks that remember what their own output was: the rate limiter and the backlash. The memory is the output at the
   * last point the solver has kept (cx.hist), from which the next one follows, so nothing has to be integrated and the
   * result does not depend on the step: on a stretch where the input goes one way only (backlash), or stays on one side of
   * the limit by its slope (limiter), the formula below is exact. The solver therefore stops where the slope of the input
   * goes through the limit (or through zero), and where the output catches the input up again. */
  /** The slope of the input at a point, from its range there (js/ranges.js); NaN where it is not known. A switching function
   *  that compares it with r: a source alone gives all its instants before the run, a state is read at the points of a step. */
  function slopeCross(cx, r) {
    const u = cx.u(0), du = (c) => { const R = u.iv(c.t, c.t); return (R[2] + R[3]) / 2; }, still = cx.tEnd / 100;
    const low = (c) => (1e-9 + 1e-6 * Math.abs(u(c))) / still + 1e-9 * Math.abs(r);          // (slower than that, it is the rounding that moves)
    const R4 = new Float64Array(4);
    const g = (c) => { const v = du(c) - r; return Math.abs(v) < Infinity && Math.abs(v) > low(c) ? v : 0; };
    g.iv = (a, b) => {
      const R = u.iv(a, b), eps = (1e-9 + 1e-6 * Math.min(Math.abs(R[0]), Math.abs(R[1]))) / still + 1e-9 * Math.abs(r), lo = R[2] - r, hi = R[3] - r, no = lo >= -eps && hi <= eps;
      R4[0] = no ? 0 : lo; R4[1] = no ? 0 : hi; R4[2] = no || lo === hi ? 0 : -Infinity; R4[3] = no || lo === hi ? 0 : Infinity;
      return R4;
    };
    g.deps = u.deps; g.bend = true; g.slope = true;
    cx.zc(g);
    return du;
  }
  /** The range of a block that is now one signal, now another: L[which(a, b)] when it is known that it is that one from a to b,
   *  otherwise that of `all`, which holds them all. The same for its derivative. */
  const moded = (all, L, which) => {
    const k = (f, D) => Object.assign((c) => f(c), { deps: f.deps, bend: true, iv: (a, b) => { const q = which(a, b), g = q == null ? null : D[q]; return (g ? g : f).iv(a, b); } });
    const f = k(all, L);
    f.dd = () => { const d = all.dd() || K(0); return k(d, L.map((g) => g.dd() || K(0))); };
    return f;
  };
  /** The derivative of the input of one of these two blocks: a signal of the time alone that jumps has one between its jumps. */
  const slopeOf = (cx, Dd, du) => { try { return Dd(0); } catch (ex) { if (!ex || !ex.code || !cx.timed(cx.u(0))) throw ex; return { f: (c) => { const v = du(c); return Math.abs(v) < Infinity ? v : 0; }, deps: [cx.inp(0)] }; } };
  /** The output follows the input without ever rising by more than `up` per second, nor going down by more than `dn`. */
  function rateSim(b, cx) {
    const i = cx.inp(0), o = cx.outp(0), y = cx.y, up = cx.P('up'), dn = cx.P('dn');
    if (!(up >= 0)) cx.err('positive0', [], 'up');
    if (!(dn >= 0)) cx.err('positive0', [], 'dn');
    const u = cx.u(0), d0 = cx.disc(0), dt = cx.disc(-1), dm = cx.disc(0);                  // the output and the instant of the last point (-1: none yet), 1 or −1 while it is limited
    /** The line the output cannot go beyond, drawn from the last point. */
    const line = (k) => { const R = new Float64Array(4), at = (c) => c.d[d0] + k * Math.max(0, c.t - c.d[dt]); return Object.assign(at, { deps: new Set([-1]), dd: () => K(k), iv: (a, z) => { const d = cx.c.d, p = d[d0] + k * Math.max(0, a - d[dt]), q = d[d0] + k * Math.max(0, z - d[dt]); R[0] = Math.min(p, q); R[1] = Math.max(p, q); R[2] = R[3] = k; return R; } }); };
    const hi = line(up), lo = line(-dn), f = (c, v) => { if (c.d[dt] < 0) return v; const a = hi(c), z = lo(c); return v > a ? a : v < z ? z : v; };
    const du = slopeCross(cx, up); slopeCross(cx, -dn);
    cx.zc(gate(cx, (c) => c.d[dm] === 1, on((c) => u(c) - hi(c), '-', [u, hi]), -1), -1);
    cx.zc(gate(cx, (c) => c.d[dm] === -1, on((c) => lo(c) - u(c), '-', [lo, u]), -1), -1);
    cx.keep((c) => { const v = y[o]; c.d[dm] = Math.abs(y[i] - v) <= 1e-12 * Math.abs(v) ? 0 : y[i] > v ? 1 : -1; c.d[d0] = v; c.d[dt] = c.t; });
    const m = on((c) => Math.max(lo(c), u(c)), 'max', [lo, u]), e1 = 1e-6 * Math.abs(up), e2 = 1e-6 * Math.abs(dn);
    // (from the last point on: behind its line as long as the input is beyond it; otherwise on its input, or leaving it by a line)
    const which = (a, b) => {
      const d = cx.c.d, s = d[dm]; if (d[dt] < 0 || a < d[dt] - 1e-12 * cx.tEnd) return null;
      const U = u.iv(a, b), s0 = U[2], s1 = U[3];
      if (s === 0) return s0 >= -dn - e2 && s1 <= up + e1 ? 0 : s0 >= up - e1 ? 1 : s1 <= -dn + e2 ? 2 : null;
      const A = (s > 0 ? hi : lo).iv(a, b); return s > 0 ? (U[0] >= A[1] || s0 >= up - e1 ? 1 : null) : U[1] <= A[0] || s1 <= -dn + e2 ? 2 : null;
    };
    return {
      direct: true, mem: true, rng: [moded(on((c) => Math.min(hi(c), m(c)), 'min', [hi, m]), [u, hi, lo], which)],
      // (c.lin: the solver asks how the output moves with the input, and not what it is)
      out: (c) => { y[o] = c.lin ? (c.d[dm] ? c.d[d0] : y[i]) : f(c, y[i]); },
      dif: (q, Dd) => { const d = slopeOf(cx, Dd, du); return { f: (c) => (c.d[dt] >= 0 && (c.d[dm] === 1 || y[i] > hi(c)) && y[i] > y[o] ? up : c.d[dt] >= 0 && y[i] < y[o] ? -dn : Math.max(-dn, Math.min(up, d.f(c)))), deps: [i, o, ...d.deps] }; },
    };
  }
  /** Backlash: the input pushes the output once it has crossed the gap; going back, it must cross the gap again first. */
  function playSim(b, cx) {
    const i = cx.inp(0), o = cx.outp(0), y = cx.y, h = cx.P('gap') / 2, y0 = cx.P('y0');
    if (!(h >= 0)) cx.err('positive0', [], 'gap');
    const u = cx.u(0);
    if (h === 0) return { direct: true, alg: true, rng: [u], out: () => { y[o] = y[i]; }, dif: (q, Dd) => Dd(0) };
    const d0 = cx.disc(y0), dm = cx.disc(0), R = new Float64Array(4);                    // the output at the last point; 1: pushed upwards, −1: downwards, 0: in the gap
    const mem = Object.assign((c) => c.d[d0], { deps: new Set([-1]), dd: () => null, iv: () => { R[0] = R[1] = cx.c.d[d0]; return R; } });
    const du = slopeCross(cx, 0), bot = on((c) => u(c) - h, '-', [u, K(h)]), top = on((c) => u(c) + h, '+', [u, K(h)]);
    cx.zc(gate(cx, (c) => c.d[dm] !== 1, on((c) => bot(c) - mem(c), '-', [bot, mem]), 0), 1);
    cx.zc(gate(cx, (c) => c.d[dm] !== -1, on((c) => mem(c) - top(c), '-', [mem, top]), 0), 1);
    cx.keep((c) => { const v = y[o], e = 1e-12 * (Math.abs(v) + h); c.d[dm] = y[i] - h >= v - e ? 1 : y[i] + h <= v + e ? -1 : 0; c.d[d0] = v; });
    const m = on((c) => Math.max(mem(c), bot(c)), 'max', [mem, bot]);
    // (pushed as long as the input goes on the same way; at rest as long as it stays in the gap)
    const which = (a, b) => {
      const d = cx.c.d, s = d[dm], k = d[d0], U = u.iv(a, b), e = 1e-9 * (Math.abs(k) + h), sl = 1e-9 * h / cx.tEnd;
      if (s > 0 && U[2] >= -sl) return 0;
      if (s < 0 && U[3] <= sl) return 1;
      return U[0] >= k - h - e && U[1] <= k + h + e ? 2 : null;
    };
    return {
      direct: true, mem: true, rng: [moded(on((c) => Math.min(m(c), top(c)), 'min', [m, top]), [bot, top, mem], which)],
      out: (c) => { const v = y[i], k = c.d[d0]; y[o] = c.lin && c.d[dm] ? v - c.d[dm] * h : Math.min(v + h, Math.max(v - h, k)); },
      dif: (q, Dd) => { const d = slopeOf(cx, Dd, du); return { f: (c) => { const v = d.f(c), e = 1e-12 * (Math.abs(y[o]) + h); return (v > 0 && y[i] - h >= y[o] - e) || (v < 0 && y[i] + h <= y[o] + e) ? v : 0; }, deps: [i, o, ...d.deps] }; },
    };
  }
  /* What a sensor with steps of q gives: the nearest step, or the one just below (quantFn). The steps are decimal numbers for the person who writes them, and not for the machine: 0.3/0.1 gives 2.9999999999999996, one step too
   * low downwards. So a quotient that is within 10⁻¹² of an edge is on it, and belongs to the step above (0.15 by steps of 0.1: 0.2). */
  const edge = (s) => { const n = Math.round(s); return Math.abs(s - n) <= Math.min(1e-6, 1e-12 * Math.max(1, Math.abs(s))) ? n : s; };
  const quantFn = (q, how) => { const h = how === 'floor' ? 0 : 0.5, m = Math.round(1 / q), whole = Math.abs(1 / q - m) <= 1e-12 * m; return (u) => { const n = Math.floor(edge(u / q + h)); return (whole ? n / m : n * q) || 0; }; };      // (3/10 is 0.3, 3·0.1 is not)
  function quantSim(b, cx) {
    const i = cx.inp(0), o = cx.outp(0), y = cx.y, q = cx.P('q'), u = cx.u(0);
    if (!(q > 0)) { cx.err('positive', [], 'q'); return { out: () => {} }; }
    const val = quantFn(q, b.p.how), h = b.p.how === 'floor' ? 0 : 0.5;
    // (the quotient, put on its edge as above; its switching function is zero at each whole number)
    const s = on((c) => edge(u(c) / q + h), (R, A) => { R[0] = edge(A[0] / q + h); R[1] = edge(A[1] / q + h); R[2] = A[2] / q; R[3] = A[3] / q; return R; }, [u]);
    cx.zc(on((c) => E.stair(s(c), 1), 'sin', [on(() => 0, '*', [s, K(Math.PI)])]));
    const f = on((c) => val(u(c)), (R, A) => { const lo = val(A[0]), hi = val(A[1]); R[0] = lo; R[1] = hi; R[2] = lo === hi ? 0 : -Infinity; R[3] = lo === hi ? 0 : Infinity; return R; }, [u]);
    f.dd = () => null;
    return { direct: true, alg: true, nodif: 'derjump', rng: [f], out: () => { y[o] = val(y[i]); } };
  }
  /** y[k] = u[k − N]: a line of N values, one read and one written at each sampling instant. */
  function delaySim(b, cx, fixed) {
    const i = cx.inp(0), o = cx.outp(0), y = cx.y, y0 = cx.P('y0'), N = fixed || cx.P('n');
    if (!(Number.isInteger(N) && N >= 1 && N <= 10000)) { cx.err('delayn', [], 'n'); return { out: () => {} }; }
    cx.Ts();
    const cur = cx.disc(y0), head = cx.disc(0), line = Array.from({ length: N }, () => cx.disc(y0));
    cx.smp({ shift: (c) => { c.d[cur] = c.d[line[c.d[head]]]; }, grab: (c) => { const h = c.d[head]; c.d[line[h]] = y[i]; c.d[head] = (h + 1) % N; } });
    return { pc: true, nodif: 'derdisc', rng: [cx.held(0)], out: (c) => { y[o] = c.d[cur]; } };
  }
  // --- « Si / Sinon »: a list of cases read from top to bottom, the first condition that holds gives the output
  /** What the block holds: { n, m, pre: [{ name, src }], cases: [{ c, y }], els }. The intermediate calculations are
   *  one text, a line for each (« Re = rho*u*D/mu »); the lines keep their number, even when half written. */
  const IF_MAX = 3, IF_PRE = 6;
  const ifLine = (l) => { const m = /^([^=]*)=(?!=)([\s\S]*)$/.exec(l); return m ? { name: m[1].trim().replace(/µ/g, 'μ'), src: m[2].trim() } : { name: '', src: l.trim() }; };
  function ifOf(b) {
    const p = b.p, clip = (v, hi) => Math.max(1, Math.min(hi, Math.round(+v) || 1)), m = clip(p.m, IF_MAX), txt = (v) => String(v == null ? '' : v);
    return { n: clip(p.n, 4), m, pre: txt(p.pre) === '' ? [] : txt(p.pre).split('\n').map(ifLine), cases: Array.from({ length: m }, (_, k) => ({ c: txt(p['c' + (k + 1)]), y: txt(p['y' + (k + 1)]) })), els: txt(p.els) };
  }
  const ifPreText = (L) => L.map((x) => x.name + ' = ' + x.src).join('\n');
  /** The block made ready to compute, for the simulation and for its editor.
   *    vars          u, u1…, t: closures of the point c
   *    o.vals        the parameters of the diagram;  o.name: the name of the output
   *    o.fn(src, vars, key, collect)   compiles an expression (its errors go to key; .bad on what it returns then)
   *    o.err(code, args, key)          notes an error;  o.zc(g): notes a switching function
   *  Returns { usesT, which(c): the active case (0, 1… ; m for « Sinon »), val(c), of(k): the value of case k,
   *  used(c): the intermediate values needed at that point }. Only what the active case needs is computed: a
   *  square root kept behind « u > 0 » is never asked for a negative number. */
  function ifMake(b, vars, o) {
    const E = BQ.expr, I = ifOf(b), np = I.pre.length, V = Object.assign({}, vars), zc = o.zc || (() => {});
    const val = new Float64Array(np), at = new Float64Array(np).fill(-1), state = I.pre.map(() => 'later');
    let now = 0;                                              // the number of the evaluation: a value is computed once in each
    const fresh = (f) => Object.assign((c) => { now++; return f(c); }, f);
    const none = (code, args, key) => { o.err(code, args, key); return Object.assign(() => NaN, { bad: true }); };
    /** compiles, after looking for the intermediate values that cannot be used here */
    const comp = (src, key, collect) => {
      if (!src.trim()) return none('ifempty', [], key);
      let ids = null;
      try { ids = E.idsOf(E.parse(src)); } catch (ex) { /* said by the compiler */ }
      for (const id of ids || []) {
        if (id in V) continue;
        const i = I.pre.findIndex((x) => x.name === id);
        if (i >= 0 && state[i] !== 'taken') return state[i] === 'later' ? none('iflater', [id], key) : none('ifbad', [id], key);
      }
      return o.fn(src, V, key, collect);
    };
    if (np > IF_PRE) o.err('ifmany', [IF_PRE]);
    I.pre.forEach((x, i) => {
      const key = 'pre:' + i, n = x.name;
      const taken = n in vars || n === 't' || /^u[1-4]?$/.test(n) || n in E.FN || n in E.CONST || (o.vals && o.vals.has(n)) || (o.name && n === o.name) || I.pre.findIndex((z) => z.name === n) < i;
      if (!n) { state[i] = 'bad'; o.err('ifnoname', [], key + ':n'); } else if (!E.RE_NAME.test(n)) { state[i] = 'bad'; o.err('ifname', [n], key + ':n'); } else if (taken) { state[i] = 'taken'; o.err('iftaken', [n], key + ':n'); }
      const G = [], f = comp(x.src, key, (g) => G.push(g));
      if (state[i] !== 'later') return;
      state[i] = f.bad ? 'bad' : 'ok';
      if (f.bad) return;
      V[n] = Object.assign((c) => { if (c.scan) return f(c); if (at[i] !== now) { val[i] = f(c); at[i] = now; } return val[i]; }, { iv: f.iv, deps: f.deps, bend: f.bend, dd: f.dd });
      for (const g of G) zc(Object.assign(fresh(g), { raw: g }));             // (a value that does not exist at this point has no sign: nothing is crossed)
    });
    const C = [], Y = [];
    const which = (c) => { let k = 0; while (k < I.m && C[k](c) === 0) k++; return k; };
    I.cases.forEach((x, k) => {
      const G = [];
      C[k] = comp(x.c, 'c' + (k + 1), (g) => G.push(g));
      // a condition counts only when those above it do not hold
      const reached = (c) => { for (let j = 0; j < k; j++) if (C[j](c) !== 0) return false; return true; };
      if (!G.length && C[k].k === undefined) G.push((c) => (C[k](c) !== 0 ? 1 : -1));
      for (const g of G) zc(Object.assign(fresh((c) => (reached(c) ? g(c) : 0)), { raw: g }));      // (raw: without its condition. One of t alone is known before the run: the engine stops there, whatever the case)
    });
    for (let k = 0; k <= I.m; k++) {
      const G = [];
      Y[k] = comp(k < I.m ? I.cases[k].y : I.els, k < I.m ? 'y' + (k + 1) : 'els', (g) => G.push(g));
      for (const g of G) zc(Object.assign(fresh((c) => (which(c) === k ? g(c) : 0)), { raw: g }));
    }
    // the cases that may be the active one over a range of time
    const P = pick(which, Y, (a, b) => { const L = []; for (let k = 0; k < I.m; k++) { const v = truth(C[k].iv(a, b)); if (v !== 0) L.push(k); if (v === 1) return L; } L.push(I.m); return L; }, C);
    if (!C.every((f) => f.iv)) delete P.iv;
    const full = Object.assign(fresh(P), { dd: () => { const d = P.dd(); return d && fresh(d); } });
    const texts = [I.els].concat(I.pre.map((x) => x.src), ...I.cases.map((x) => [x.c, x.y])), usesT = texts.some((x) => /(^|[^\w.])t([^\w(]|$)/.test(x));
    return { I, usesT, which: fresh(which), val: full, of: (k) => fresh(Y[k]), used: (c) => { full(c); return I.pre.map((_, i) => (at[i] === now ? val[i] : null)); } };
  }

  // The new value of an integrator that is reset may depend on its own output, called by the name of the block (v1).
  // « x » always stands for it too: it is what a block without a usable name has, and what older diagrams wrote.
  const ownName = (b) => { const n = String(b.name || '').replace(/µ/g, 'μ'); return E.RE_NAME.test(n) && n !== 't' && !(n in E.CONST) && !E.FN[n] ? n : 'x'; };
  const ownVars = (b, x, t) => ({ x, [ownName(b)]: x, t });
  /** The formula with its own output called « to » instead of « from »; « x » where « to » already means something else in it. */
  const ownRename = (src, from, to) => {
    const re = (n) => new RegExp('(^|[^' + E.IDC + '0-9])' + n + '(?![' + E.IDC + '0-9])', 'g');
    if (from === to || !re(from).test(src)) return src;
    return src.replace(re(from), '$1' + (re(to).test(src) ? 'x' : to));
  };

  const DEFS = {
    src: { fam: 'src', p: { kind: 'echelon' }, nin: zero, nout: one, sim: srcSim },
    env: { fam: 'src', p: ENV_DEF, nin: zero, nout: one, sim: envSim },
    sum: {
      fam: 'ops', p: { signs: '+-', shape: 'cercle' }, nin: (b) => Math.max(1, b.p.signs.length), nout: one,
      sim: (b, cx) => {
        const n = b.p.signs.length, y = cx.y, o = cx.outp(0), idx = [], sg = [];
        for (let i = 0; i < n; i++) { idx.push(cx.inp(i)); sg.push(b.p.signs[i] === '-' ? -1 : 1); }
        return { direct: true, alg: true, rng: [lin(sg.map((v, i) => [v, cx.u(i)]))], out: () => { let s = 0; for (let i = 0; i < n; i++) s += sg[i] * y[idx[i]]; y[o] = s; }, dif: (k, Dd) => { const d = sg.map((_, i) => Dd(i)); return { f: (c) => { let s = 0; for (let i = 0; i < n; i++) s += sg[i] * d[i].f(c); return s; }, deps: [].concat(...d.map((q) => q.deps)) }; } };
      },
    },
    gain: { fam: 'ops', p: { k: '1' }, nin: one, nout: one, sim: (b, cx) => { const k = cx.P('k'), i = cx.inp(0), o = cx.outp(0), y = cx.y; return { direct: true, alg: true, rng: [lin([[k, cx.u(0)]])], out: () => { y[o] = k * y[i]; }, dif: (q, Dd) => { const d = Dd(0); return { f: (c) => k * d.f(c), deps: d.deps }; } }; } },
    prod: { fam: 'ops', p: {}, nin: () => 2, nout: one, sim: (b, cx) => { const a = cx.inp(0), c2 = cx.inp(1), o = cx.outp(0), y = cx.y; const u = cx.u(0), v = cx.u(1); return { direct: true, alg: true, rng: [on((c) => u(c) * v(c), '*', [u, v])], out: () => { y[o] = y[a] * y[c2]; }, dif: (q, Dd) => { const d1 = Dd(0), d2 = Dd(1); return { f: (c) => d1.f(c) * y[c2] + y[a] * d2.f(c), deps: [a, c2, ...d1.deps, ...d2.deps] }; } }; } },
    div: { fam: 'ops', p: {}, nin: () => 2, nout: one, ins: () => ['×', '÷'], sim: (b, cx) => { const a = cx.inp(0), c2 = cx.inp(1), o = cx.outp(0), y = cx.y; const u = cx.u(0), v = cx.u(1); return { direct: true, alg: true, rng: [on((c) => u(c) / v(c), '/', [u, v])], out: () => { y[o] = y[a] / y[c2]; }, dif: (q, Dd) => { const d1 = Dd(0), d2 = Dd(1); return { f: (c) => (d1.f(c) * y[c2] - y[a] * d2.f(c)) / (y[c2] * y[c2]), deps: [a, c2, ...d1.deps, ...d2.deps] }; } }; } },
    fn: {
      fam: 'ops', p: { f: 'sin(u)', n: '1' }, nin: (b) => Math.max(1, Math.min(4, +b.p.n || 1)), nout: one,
      ins: (b) => (+b.p.n > 1 ? Array.from({ length: +b.p.n }, (_, i) => 'u' + (i + 1)) : ['']),
      sim: (b, cx) => {
        const n = Math.max(1, Math.min(4, +b.p.n || 1)), y = cx.y, o = cx.outp(0), In = formulaInputs(cx, n);
        const f = cx.fn(b.p.f, In.vars, 'f'), usesT = /(^|[^\w.])t([^\w(]|$)/.test(String(b.p.f));
        return { direct: true, alg: !usesT, rng: [f], out: (c) => { y[o] = f(c); }, dif: (q, Dd) => In.derive(Dd, () => f.dd()) };
      },
    },
    ifelse: {
      fam: 'ops', p: { n: '1', pre: '', m: '1', c1: 'u > 0', y1: 'u', c2: '', y2: '', c3: '', y3: '', els: '0' }, nin: (b) => ifOf(b).n, nout: one,
      ins: (b) => { const n = ifOf(b).n; return n > 1 ? Array.from({ length: n }, (_, i) => 'u' + (i + 1)) : ['']; },
      sim: (b, cx) => {
        const I = ifOf(b), n = I.n, y = cx.y, o = cx.outp(0), In = formulaInputs(cx, n);
        const F = ifMake(b, In.vars, { vals: cx.vals, name: b.name, fn: cx.fn, err: cx.err, zc: cx.zc });
        // the derivative: that of the active case
        const dif = (q, Dd) => In.derive(Dd, () => F.val.dd());
        return { direct: true, alg: !F.usesT, rng: [F.val], out: (c) => { y[o] = F.val(c); }, dif };
      },
    },
    seuil: {
      fam: 'ops', p: { s: '0', op: '>' }, nin: one, nout: one,
      sim: (b, cx) => { const s = cx.P('s'), i = cx.inp(0), o = cx.outp(0), y = cx.y, gt = b.p.op !== '<', u = cx.u(0); cx.zc(on((c) => u(c) - s, '-', [u, K(s)])); return { direct: true, alg: true, nodif: 'derjump', rng: [on((c) => ((gt ? u(c) > s : u(c) < s) ? 1 : 0), gt ? '>' : '<', [u, K(s)])], out: () => { y[o] = (gt ? y[i] > s : y[i] < s) ? 1 : 0; } }; },
    },
    // ends the run at the instant its input goes beyond (or below) the limit; it has no output
    stop: {
      fam: 'ops', p: { s: '0', op: '>' }, nin: one, nout: zero,
      sim: (b, cx) => {
        const s = cx.P('s'), i = cx.inp(0), y = cx.y, gt = b.p.op !== '<', g = () => (gt ? y[i] - s : s - y[i]), u = cx.u(0);
        cx.zc(on(g, '-', gt ? [u, K(s)] : [K(s), u]), 1, (c) => { c.halt = b.id; });
        return { direct: true, out: () => {}, init: (c) => { if (g() > 0) c.halt = b.id; } };     // (already true at t = 0: nothing is simulated)
      },
    },
    commut: {
      fam: 'ops', p: { s: '0.5' }, nin: () => 3, nout: one, ins: () => ['1', 'c', '0'],
      sim: (b, cx) => { const s = cx.P('s'), a = cx.inp(0), cc = cx.inp(1), d = cx.inp(2), o = cx.outp(0), y = cx.y; const u = cx.u(0), v = cx.u(1), w = cx.u(2), C = on((c) => (v(c) > s ? 1 : 0), '>', [v, K(s)]); cx.zc(on((c) => v(c) - s, '-', [v, K(s)])); return { direct: true, alg: true, nodif: 'derjump', rng: [pick((c) => (v(c) > s ? 0 : 1), [u, w], (p, q) => { const k = truth(C.iv(p, q)); return k < 0 ? [0, 1] : k ? [0] : [1]; }, [C])], out: () => { y[o] = y[cc] > s ? y[a] : y[d]; } }; },
    },
    integ: {
      fam: 'cont', p: { x0: '0', lim: false, lo: '0', hi: '1', reset: false, rby: 'f', rv: '0', rest: false, reps: '1e-3' }, nout: one,
      // the reset adds the input that triggers it and, if the new value comes by a wire (rby: 'in'), a third one
      nin: (b) => (b.p.reset ? (b.p.rby === 'in' ? 3 : 2) : 1), ins: (b) => (b.p.reset ? (b.p.rby === 'in' ? ['', '↺', 'val'] : ['', '↺']) : ['']),
      sim: (b, cx) => {
        const y = cx.y, u = cx.inp(0), o = cx.outp(0);
        let x0 = cx.P('x0'), lo = -Infinity, hi = Infinity;
        if (b.p.lim) { lo = cx.P('lo'); hi = cx.P('hi'); if (!(lo < hi)) cx.err('order', [], 'lo'); x0 = Math.min(hi, Math.max(lo, x0)); }
        const xi = cx.state(x0, b.name || ''), di = b.p.lim ? cx.disc(0) : -1;
        let ri = -1, fresh = null;
        cx.integ(xi);
        if (b.p.lim) {
          const X = cx.st(xi), U = cx.u(0);
          cx.zc(gate(cx, (c) => c.d[di] === 0, on((c) => X(c) - hi, '-', [X, K(hi)]), -1), 1, (c) => { c.d[di] = 1; c.x[xi] = hi; });
          cx.zc(gate(cx, (c) => c.d[di] === 0, on((c) => lo - X(c), '-', [K(lo), X]), -1), 1, (c) => { c.d[di] = -1; c.x[xi] = lo; });
          cx.zc(gate(cx, (c) => c.d[di] === 1, on((c) => -U(c), 'neg', [U]), -1), 1, (c) => { c.d[di] = 0; });
          cx.zc(gate(cx, (c) => c.d[di] === -1, U, -1), 1, (c) => { c.d[di] = 0; });
        }
        if (b.p.reset) {
          // the value on the wire is read as it was just before the event: y is computed again only once every
          // integrator reset at this instant has its new value (two masses that hit each other)
          const vi = b.p.rby === 'in' ? cx.inp(2) : -1, rv = vi >= 0 ? () => y[vi] : cx.fn(b.p.rv, ownVars(b, (c) => c.x[xi], (c) => c.t), 'rv');
          // « rest »: resets that come closer and closer have a limit. Once one of them changes the output by less than
          // reps, the output is held at that limit, until the input changes sign (d: 0 free, else the sign of the input
          // while held). The limit is read on the last two resets, as if the new value were a straight line of the old
          // one (-0.8*v: 0): it needs no formula, the value may come by a wire. Asked by the engine (cx.rest), once the
          // event is over.
          const eps = b.p.rest ? cx.P('reps') : 0;
          if (b.p.rest && !(eps > 0) && isFinite(eps)) cx.err('positive', [], 'reps');
          if (b.p.rest) ri = cx.disc(0);
          let p1 = null, p2 = null, just = false;         // just: a reset has happened in this event (and not only the end of a hold)
          cx.zc(cx.u(1), 1, (c) => {
            const old = c.x[xi], now = rv(c);
            c.x[xi] = now; c.jump = now - old; if (di >= 0) c.d[di] = 0;
            if (ri >= 0) { c.d[ri] = 0; p1 = p2; p2 = [old, now]; just = true; }
          }, 1);
          if (ri >= 0) {
            cx.zc(gate(cx, (c) => c.d[ri] === 1, lin([[-1, cx.u(0)]]), -1), 1, (c) => { c.d[ri] = 0; });
            cx.zc(gate(cx, (c) => c.d[ri] === -1, cx.u(0), -1), 1, (c) => { c.d[ri] = 0; });
            fresh = () => { p1 = p2 = null; just = false; };
            cx.rest((c) => {
              if (!just) return false;
              just = false;
              if (!p1 || !(Math.abs(p2[1] - p2[0]) < eps) || !y[u]) return false;
              const r = p2[1] === p1[1] ? 0 : (p2[1] - p1[1]) / (p2[0] - p1[0]);
              let lim = (p2[1] - r * p2[0]) / (1 - r);
              if (!(Math.abs(r) < 1) || !(Math.abs(lim - p2[1]) <= eps)) return false;       // (they lead nowhere)
              if (Math.abs(lim) < 1e-6 * Math.max(Math.abs(p1[0]), Math.abs(p2[0]))) lim = 0;
              c.x[xi] = lim; c.d[ri] = y[u] > 0 ? 1 : -1;
              return true;
            });
          }
        }
        const still = (c) => (di >= 0 && c.d[di] !== 0) || (ri >= 0 && c.d[ri] !== 0), atLim = b.p.lim ? (c) => { if (c.x[xi] >= hi && y[u] > 0) c.d[di] = 1; else if (c.x[xi] <= lo && y[u] < 0) c.d[di] = -1; } : null;
        cx.drive(di >= 0 || ri >= 0 ? gate(cx, (c) => !still(c), cx.u(0), 0) : cx.u(0), xi);
        return {
          rng: [cx.st(xi)], out: (c) => { y[o] = c.x[xi]; },
          der: (c, dx) => { dx[xi] = still(c) ? 0 : y[u]; },
          dif: () => ({ f: (c) => (still(c) ? 0 : y[u]), deps: [u] }),      // the derivative of an integral is what is integrated
          init: atLim || fresh ? (c) => { if (atLim) atLim(c); if (fresh) fresh(); } : null,
        };
      },
    },
    ss: {
      fam: 'cont', p: { mode: 'nl', in: 'u', out: 'x', nl: "x' = v\nv' = (u - c*v - k*x)/m\nx(0) = 0\nv(0) = 0", lin: 'A  = [0, 1; -k/m, -c/m]\nB  = [0; 1/m]\nC  = [1, 0]\nD  = 0\nx0 = [0; 0]' },
      nin: (b) => ssShape(b).nin, nout: (b) => ssShape(b).nout,
      ins: (b) => (b.p.mode === 'lin' ? Array.from({ length: ssShape(b).nin }, (_, i) => (ssShape(b).nin > 1 ? 'u' + (i + 1) : 'u')) : ssShape(b).R.inputs),
      outs: (b) => (b.p.mode === 'lin' ? Array.from({ length: ssShape(b).nout }, (_, i) => (ssShape(b).nout > 1 ? 'y' + (i + 1) : 'y')) : ssShape(b).R.outputs),
      sim: ssSim,
    },
    // d/dt. « exact »: the engine derives through the diagram (the derivative of an integrator's output is its
    // input, that of a source is known, sums, gains, products and functions follow the chain rule): nothing is
    // differenced in time, so the result does not depend on the step. « filt »: s/(τ·s + 1), for what has no
    // derivative (noise, sampled signals, jumps). Never the difference over the last step.
    deriv: {
      fam: 'cont', p: { mode: 'exact', tau: '0.01' }, nin: one, nout: one,
      sim: (b, cx) => {
        const i = cx.inp(0), o = cx.outp(0), y = cx.y;
        if (b.p.mode !== 'filt') return { direct: true, exact: { i, o }, nodif: 'dertwice', out: () => {} };
        const tau = cx.P('tau');
        if (!(tau > 0)) cx.err('positive', [], 'tau');
        const xi = cx.state(0, ''), rate = lin([[1 / tau, cx.u(0)], [-1 / tau, cx.st(xi)]]);
        cx.drive(rate, xi);
        return {
          direct: true, rng: [rate], out: (c) => { y[o] = (y[i] - c.x[xi]) / tau; }, der: (c, dx) => { dx[xi] = (y[i] - c.x[xi]) / tau; },
          init: (c) => { c.x[xi] = y[i]; },                       // starts on its input: no kick at t = 0
          dif: (q, Dd) => { const d = Dd(0); return { f: (c) => (d.f(c) - (y[i] - c.x[xi]) / tau) / tau, deps: [i, ...d.deps] }; },
        };
      },
    },
    tf: { fam: 'cont', p: { num: '1', den: '1, 0.4, 1', ic: '' }, nin: one, nout: one, sim: tfSim },
    tdelay: { fam: 'cont', p: { tau: '1', y0: '0' }, nin: one, nout: one, sim: tdelaySim },
    // ---- sampled blocks: they change only at the instants k·Ts (Ts: one period for the whole diagram)
    delay: { fam: 'disc', p: { n: '1', y0: '0' }, nin: one, nout: one, sim: (b, cx) => delaySim(b, cx, 1) },
    delayn: { fam: 'disc', p: { n: '5', y0: '0' }, nin: one, nout: one, sim: (b, cx) => delaySim(b, cx, null) },
    zoh: {
      fam: 'disc', p: {}, nin: one, nout: one,
      sim: (b, cx) => { const i = cx.inp(0), o = cx.outp(0), y = cx.y; cx.Ts(); const dm = cx.disc(0); cx.smp({ hold: (c) => { c.d[dm] = y[i]; } }); return { direct: true, pc: true, nodif: 'derdisc', rng: [cx.held(0)], out: (c) => { y[o] = c.d[dm]; } }; },
    },
    sat: {
      fam: 'nl', p: { hi: '1', lo: '-1', sym: true }, nin: one, nout: one,
      chr: (b, cx) => { const [lo, hi] = satLim(b, cx); return { f: (u) => Math.min(hi, Math.max(lo, u)), kinks: [lo, hi] }; },
      sim: (b, cx) => { const [lo, hi] = satLim(b, cx), i = cx.inp(0), o = cx.outp(0), y = cx.y; const v = cx.u(0), m = on((c) => Math.min(hi, v(c)), 'min', [K(hi), v]); cx.zc(on((c) => v(c) - hi, '-', [v, K(hi)])); cx.zc(on((c) => v(c) - lo, '-', [v, K(lo)])); return { direct: true, alg: true, rng: [on((c) => Math.max(lo, m(c)), 'max', [K(lo), m])], out: () => { const u = y[i]; y[o] = u > hi ? hi : u < lo ? lo : u; }, dif: (q, Dd) => { const d = Dd(0); return { f: (c) => (y[i] > lo && y[i] < hi ? d.f(c) : 0), deps: [i, ...d.deps] }; } }; },
    },
    dz: {
      fam: 'nl', p: { hi: '0.5', lo: '-0.5', sym: true }, nin: one, nout: one,
      chr: (b, cx) => { const [lo, hi] = satLim(b, cx); return { f: (u) => (u > hi ? u - hi : u < lo ? u - lo : 0), kinks: [lo, hi] }; },
      sim: (b, cx) => { const [lo, hi] = satLim(b, cx), i = cx.inp(0), o = cx.outp(0), y = cx.y; const v = cx.u(0), up = on((c) => v(c) - hi, '-', [v, K(hi)]), dn = on((c) => v(c) - lo, '-', [v, K(lo)]), p = on((c) => Math.max(0, up(c)), 'ramp', [up]), q = on((c) => Math.min(0, dn(c)), 'min', [K(0), dn]); cx.zc(up); cx.zc(dn); return { direct: true, alg: true, rng: [on((c) => p(c) + q(c), '+', [p, q])], out: () => { const u = y[i]; y[o] = u > hi ? u - hi : u < lo ? u - lo : 0; }, dif: (q, Dd) => { const d = Dd(0); return { f: (c) => (y[i] > hi || y[i] < lo ? d.f(c) : 0), deps: [i, ...d.deps] }; } }; },
    },
    rate: { fam: 'nl', p: { up: '1', dn: '1' }, nin: one, nout: one, sim: rateSim },
    play: { fam: 'nl', p: { gap: '1', y0: '0' }, nin: one, nout: one, sim: playSim },
    quant: {
      fam: 'nl', p: { q: '0.1', how: 'round' }, nin: one, nout: one, sim: quantSim,
      chr: (b, cx) => { const q = cx.P('q'); if (!(q > 0)) { cx.err('positive', [], 'q'); return { f: () => 0, kinks: [] }; } return { f: quantFn(q, b.p.how), kinks: [], stairs: q, from: b.p.how === 'floor' ? 0 : 0.5 }; },
    },
    sign: { fam: 'nl', p: {}, nin: one, nout: one, chr: () => ({ f: Math.sign, kinks: [0] }), sim: (b, cx) => { const i = cx.inp(0), o = cx.outp(0), y = cx.y; const u = cx.u(0); cx.zc(u); return { direct: true, alg: true, nodif: 'derjump', rng: [on((c) => Math.sign(u(c)), 'sign', [u])], out: () => { y[o] = Math.sign(y[i]); } }; } },
    abs: { fam: 'nl', p: {}, nin: one, nout: one, chr: () => ({ f: Math.abs, kinks: [0] }), sim: (b, cx) => { const i = cx.inp(0), o = cx.outp(0), y = cx.y; const u = cx.u(0); cx.zc(u); return { direct: true, alg: true, rng: [on((c) => Math.abs(u(c)), 'abs', [u])], out: () => { y[o] = Math.abs(y[i]); }, dif: (q, Dd) => { const d = Dd(0); return { f: (c) => Math.sign(y[i]) * d.f(c), deps: [i, ...d.deps] }; } }; } },
    minmax: {
      fam: 'nl', p: { op: 'min' }, nin: () => 2, nout: one,
      sim: (b, cx) => { const a = cx.inp(0), c2 = cx.inp(1), o = cx.outp(0), y = cx.y, mn = b.p.op !== 'max'; const u = cx.u(0), v = cx.u(1); cx.zc(on((c) => u(c) - v(c), '-', [u, v])); return { direct: true, alg: true, rng: [on((c) => (mn ? Math.min(u(c), v(c)) : Math.max(u(c), v(c))), mn ? 'min' : 'max', [u, v])], out: () => { y[o] = mn ? Math.min(y[a], y[c2]) : Math.max(y[a], y[c2]); }, dif: (q, Dd) => { const d1 = Dd(0), d2 = Dd(1); return { f: (c) => ((mn ? y[a] <= y[c2] : y[a] >= y[c2]) ? d1.f(c) : d2.f(c)), deps: [a, c2, ...d1.deps, ...d2.deps] }; } }; },
    },
    relay: {
      fam: 'nl', p: { uh: '1', ul: '-1', yh: '1', yl: '0', init: 'low' }, nin: one, nout: one,
      chr: (b, cx) => { const uh = cx.P('uh'), ul = cx.P('ul'), yh = cx.P('yh'), yl = cx.P('yl'); return { relay: { uh, ul, yh, yl }, kinks: [ul, uh] }; },
      sim: (b, cx) => {
        const uh = cx.P('uh'), ul = cx.P('ul'), yh = cx.P('yh'), yl = cx.P('yl'), i = cx.inp(0), o = cx.outp(0), y = cx.y;
        if (!(ul <= uh)) cx.err('order', [], 'ul');
        const di = cx.disc(b.p.init === 'high' ? 1 : 0);
        const u = cx.u(0);
        cx.zc(gate(cx, (c) => !c.d[di], on((c) => u(c) - uh, '-', [u, K(uh)]), -1), 1, (c) => { c.d[di] = 1; });
        cx.zc(gate(cx, (c) => !!c.d[di], on((c) => ul - u(c), '-', [K(ul), u]), -1), 1, (c) => { c.d[di] = 0; });
        return { direct: true, alg: true, nodif: 'derjump', rng: [gate(cx, (c) => !!c.d[di], K(yh), yl)], mode: (c) => c.d[di], out: (c) => { y[o] = c.d[di] ? yh : yl; }, init: (c) => { if (y[i] > uh) c.d[di] = 1; else if (y[i] < ul) c.d[di] = 0; } };
      },
    },
    table: {
      fam: 'nl', p: { pts: '-2, -1; -1, -0.8; 0, 0; 1, 0.8; 2, 1', extrap: 'const' }, nin: one, nout: one,
      chr: (b, cx) => { const r = tablePoints(b, cx.vals, cx.sc); if (r.err) { cx.err(r.err.code, r.err.args, 'pts'); return { f: () => 0, kinks: [] }; } return { f: tableFn(r.pts, b.p.extrap), kinks: r.pts.map((p) => p[0]), pts: r.pts }; },
      sim: (b, cx) => {
        const i = cx.inp(0), o = cx.outp(0), y = cx.y, r = tablePoints(b, cx.vals, cx.sc);
        if (r.err) { cx.err(r.err.code, r.err.args, 'pts'); return { out: () => {} }; }
        const f = tableFn(r.pts, b.p.extrap);
        const u = cx.u(0), S = tableSlope(r.pts, b.p.extrap), slope = S.at;
        for (const p of r.pts) cx.zc(on((c) => u(c) - p[0], '-', [u, K(p[0])]));
        return { direct: true, alg: true, rng: [Object.assign(on((c) => f(u(c)), S.range, [u]), { dd: () => { const d = u.dd(), s = on((c) => slope(u(c)), S.slopes, [u]); return d && on((c) => s(c) * d(c), '*', [s, d]); } })], out: () => { y[o] = f(y[i]); }, dif: (q, Dd) => { const d = Dd(0); return { f: (c) => slope(y[i]) * d.f(c), deps: [i, ...d.deps] }; } };
      },
    },
    fric: {
      fam: 'nl', p: { Fc: '1', Fs: '1.5', c: '0' }, nin: () => 2, nout: one, ins: () => ['v', 'Fm'],
      chr: (b, cx) => { const Fc = cx.P('Fc'), Fs = cx.P('Fs'), cv = cx.P('c'); return { f: (v) => (v === 0 ? 0 : Fc * Math.sign(v) + cv * v), fric: { Fc, Fs, c: cv }, kinks: [0] }; },
      sim: (b, cx) => {
        const Fc = cx.P('Fc'), Fs = cx.P('Fs'), cv = cx.P('c'), iv = cx.inp(0), iF = cx.inp(1), o = cx.outp(0), y = cx.y;
        if (Fs < Fc) cx.err('fsfc', [], 'Fs');
        const src = cx.srcBlock(0);
        if (src && src.type !== 'integ') cx.err('fricint', [], null);
        const di = cx.disc(0);                               // 0: adhérence; +1 / −1: glissement
        const vx = () => (src ? cx.integOf(src.id) : -1);
        const V = cx.u(0), M = cx.u(1), A = on((c) => Math.abs(M(c)), 'abs', [M]), right = lin([[Fc, K(1)], [cv, V]]), left = lin([[-Fc, K(1)], [cv, V]]);
        cx.zc(gate(cx, (c) => c.d[di] !== 0, V, 1), 0, (c) => {
          const k = vx();
          if (k >= 0) c.x[k] = 0;
          c.d[di] = Math.abs(y[iF]) <= Fs ? 0 : Math.sign(y[iF]);
        });
        cx.zc(gate(cx, (c) => c.d[di] === 0, on((c) => A(c) - Fs, '-', [A, K(Fs)]), -1), 1, (c) => { c.d[di] = Math.sign(y[iF]) || 1; });
        return {
          direct: true, mode: (c) => c.d[di],
          rng: [pick((c) => (c.d[di] === 0 ? 0 : c.d[di] > 0 ? 1 : 2), [M, right, left], () => [cx.c.d[di] === 0 ? 0 : cx.c.d[di] > 0 ? 1 : 2], [cx.held(0)])],
          out: (c) => { const d = c.d[di]; y[o] = d === 0 ? y[iF] : Fc * d + cv * y[iv]; },
          init: (c) => { const v = y[iv]; c.d[di] = v !== 0 ? Math.sign(v) : Math.abs(y[iF]) <= Fs ? 0 : Math.sign(y[iF]); },
        };
      },
    },
  };
  const FAMILIES = ['src', 'ops', 'cont', 'disc', 'nl'];
  // what the palette offers: [type, preset of p]
  const PALETTE = {
    src: SRC_KINDS.map((k) => ['src', { kind: k }]).concat(ENV_Q.map((q) => ['env', { q }])),
    ops: [['sum', {}], ['gain', {}], ['prod', {}], ['div', {}], ['fn', {}], ['ifelse', {}], ['seuil', {}], ['commut', {}], ['stop', {}]],
    cont: [['integ', {}], ['deriv', {}], ['tf', {}], ['sub', { lib: 'std/pid' }], ['tdelay', {}], ['ss', {}]],             // (the PID are boxes: library/std.js)
    disc: [['delay', {}], ['delayn', {}], ['zoh', {}], ['sub', { lib: 'std/pidz' }]],
    nl: [['sat', {}], ['dz', {}], ['rate', {}], ['play', {}], ['quant', {}], ['relay', {}], ['fric', {}], ['table', {}], ['sign', {}], ['abs', {}], ['minmax', {}]],
  };
  function create(type, preset) {
    const def = DEFS[type], p = Object.assign({}, def.p, type === 'ss' ? ssMigrate(Object.assign({}, preset)) : preset || {});
    if (type === 'src') Object.assign(p, JSON.parse(JSON.stringify(SRC_DEF[p.kind])), preset || {});
    return { type, p };
  }
  /** Change the kind of a source in place, keeping its amplitude when it is a named parameter. */
  function setSrcKind(b, kind) {
    const old = b.p, amp = { echelon: old.after, creneau: old.high, trapeze: old.high, impulsion: old.H, constante: old.C, sinus: old.A }[old.kind];
    const keep = b.kinds = b.kinds || {};
    if (old.kind !== 'fichier' || String(old.data).length < 2000) keep[old.kind] = old;          // (a long table is not kept behind another kind: « Undo » brings it back)
    const p = keep[kind] || Object.assign({ kind }, JSON.parse(JSON.stringify(SRC_DEF[kind])));
    if (!keep[kind] && amp != null && !isNum(amp)) { for (const k of ['after', 'high', 'H', 'C', 'A']) if (k in p) p[k] = amp; }
    if (kind === 'formule' && !keep[kind]) p.fx = srcFormula(old.kind, old) || SRC_DEF.formule.fx;
    p.kind = kind;
    b.p = p;
  }
  const nin = (b) => DEFS[b.type].nin(b), nout = (b) => DEFS[b.type].nout(b);
  /** Does the diagram hold a block that lives at the sampling instants (a delay, a hold, a noise)? */
  /** How the curve of a « Fonction » block is looked at (b.view: see bloc.js), made sound: a file may hold
   *  anything, and what was chosen for an input the block no longer has is dropped. Nothing of it is simulated. */
  const fnViewFit = (b) => {
    const v = b.view, n = b.type === 'fn' || b.type === 'ifelse' ? Math.max(1, Math.min(4, +b.p.n || 1)) : 0, num = (q) => typeof q === 'number' && isFinite(q);
    if (!v || typeof v !== 'object' || Array.isArray(v) || !n) { delete b.view; return b; }
    const out = {}, obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
    if (Number.isInteger(v.x) && v.x > 0 && v.x < n) out.x = v.x;
    for (let i = 0; i < n; i++) {
      const r = obj(v.r)[i], q = obj(v.v)[i];
      if (Array.isArray(r) && r.length === 2 && r.every(num)) (out.r = out.r || {})[i] = [r[0], r[1]];
      if (num(q)) (out.v = out.v || {})[i] = q;
    }
    if (Object.keys(out).length) b.view = out; else delete b.view;
    return b;
  };
  const usesTs = (model) => model.blocks.some((b) => DEFS[b.type].fam === 'disc' || (b.type === 'src' && b.p.kind === 'bruit'));

  /** The key of the text that names a block: a source by its kind, a special source by its quantity. */
  const labelKey = (type, p) => (type === 'src' ? 'src_' + p.kind : type === 'env' ? 'env_' + envQ(p) : 'bt_' + type);
  BQ.blocks = { fileShape, tabCells, tabPut, tabRead, tabShape, ownName, ownVars, ownRename, DEFS, FAMILIES, PALETTE, labelKey, ENV_Q, ENV_DEF, ENV_UNITS, ENV_NAME, ENV_SITE, ENV_FIELDS, ENV_OPT, envQ, envUnit, envCity, envSky, envOptions, envFn, envUnitTyped, envFieldUnit, envScale, SRC_KINDS, SRC_DEF, SRC_FIELDS, srcFormula, srcShape, scanEvents, parseSS, ssOf, ssSplit, ssMigrate, ssLin, ssToLin, ssFromLin, ssSwitch, exprText, ssShape, coefList, tfInfo, tfText, tfTeX, exprTeX, nameTeX, polyTerms, polyText, noiseSeq, usesTs, fnViewFit, ifOf, ifMake, ifPreText, IF_MAX, IF_PRE, tablePoints, tableFn, create, setSrcKind, nin, nout, isNum };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
