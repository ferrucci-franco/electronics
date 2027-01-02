/* Units of the signals: what every wire carries, deduced from the parameters and the blocks.
 *
 *   BQ.dims.infer(model, pm) -> { si, sig: Map('block:k' -> value), warns: [{ block, code, args, param }], of(blockId, k),
 *                                wire(blockId, k), scale(blockId, key, ast), unitOf(blockId, key), inUnit(blockId, i), bare(ast) }
 *
 * TWO RULES, by model.ui.si:
 *   true (every diagram made since 31/12/2026)   EVERY SIGNAL IS IN SI. A number written in a block that shows a unit
 *        is in that unit, and is converted as it is read: « 5 » in a block in min is 300 s on the wire, shown 5 min.
 *        So k is always 1; u is the unit the signal is shown in (written on the block, or passed on by a block that
 *        does not change the quantity: a sum, a saturation, a delay, a gain without unit).
 *        scale(id, key, ast) is what the engine multiplies a value by. What is converted: a value made of numbers
 *        and of parameters without unit (bare). What holds a parameter with a unit is in SI already, and so is
 *        every formula that reads a signal: a number added there to a signal shown in another unit is said (lit).
 *   not true (a diagram from before)   the numbers of a block go on the wire as they are written, and its unit only
 *        says what they are (k). Kept so that a saved diagram gives the results it gave: see matters() and
 *        app.normalize. The rest of this header describes that rule; what is deduced and said is the same in both.
 *

 * A value is { d, k, w, s, u }:
 *   d  its SI dimension (7 exponents)                     k  its scale: number × k = the SI value
 *   w  a pure number: written without a unit, it takes the unit of what it is added to or compared with
 *   s  a guess: a number without unit multiplied a signal (a gain « 3 » may well be 3 A/V) — a guess gives way
 *      to anything written, without a word
 *   u  the unit the numbers are written in, when it is not the SI one (k ≠ 1)
 * and null when nothing can be said. Inside an expression two more: n, a number without unit is among the
 * factors, and p, a parameter with a unit is — beside one, a number is only a number (1/m, 2·k·u); alone
 * beside a signal (3·u, 50·t) it may hide a unit: a guess, whatever the order of the factors. A signal that is
 * only numbers (a source without unit) is not a number written in an expression: its unit is not known, and what
 * it is multiplied or divided by does not make it known — k·u with k in N/m and u without unit is a guess (N/m),
 * which gives way to the unit written on the block.
 *
 * Where the numbers come from decides what is checked. A parameter with a unit is known, in SI: the sum of a
 * force and a speed is a mistake, and is said. A number without unit is never one: it adopts. The unit written
 * on a block is the user's word: on a signal that is only numbers it says what they are (« 2 », bar: the numbers
 * are bars, k = 1e5, shown as they are); on a signal that is known it is checked, and when it is another unit of
 * the same quantity the signal is shown in it (Pa → bar): of(block).conv is what the SI number is multiplied by.
 * Not looked into: the equations of a state-space block (its outputs carry the units written beside them) and
 * the points of a table.
 * °C is K: no offset is ever added, a number in °C stays one. c says how many times the offset of °C is in the number: 1 for a
 * temperature in °C, 0 for one in K and for a difference of two in °C. It follows the sums and the numbers that multiply
 * (the mean of two, (T1 + T2)/2, has 1). Only how the signal is named depends on it: never a result, never a warning. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const E = BQ.expr, U = BQ.units, D0 = E.D0;
  const SEC = [0, 0, 1, 0, 0, 0, 0], KEL = [0, 0, 0, 0, 1, 0, 0];
  const isC = (us) => /^°\s*C$/.test(String(us == null ? '' : us).trim());
  const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1e-300);
  const W = () => ({ d: D0, k: 1, w: true, s: false, p: false, n: false });
  const soft = (v) => v.s || (v.n && !v.p);
  const plain = (v) => E.isDimless(v.d) && near(v.k, 1);
  const T = { d: SEC, k: 1, w: false, s: false, p: false, n: false };                  // the time, in an expression
  /** The SI unit of a value; a temperature in °C is said as it is */
  const unitStr = (v) => (v.c && Math.abs(v.c) > 1e-9 ? '°C' : U.dimStr(v.d));
  /** How a value is named in a message: its unit, '' for a number without unit */
  const name = (v) => (!v || v.w ? '' : v.u && !near(v.k, 1) ? v.u : near(v.k, 1) ? unitStr(v) : (+v.k.toPrecision(4)) + (U.dimStr(v.d) ? '·' + U.dimStr(v.d) : ''));
  /** a·b (sg = 1) or a/b (sg = −1) */
  function mul(a, b, sg, x, y) {
    const r = mul0(a, b, sg);
    // (°C: times a number, which x or y gives when it is known; divided by a temperature, or times anything else, it is gone)
    if (r && !r.w) { const f = (n) => (n === undefined || !isFinite(n) ? 1 : n); if (a.c && E.isDimless(b.d)) r.c = sg > 0 ? a.c * f(y) : f(y) ? a.c / f(y) : 0; else if (sg > 0 && b.c && E.isDimless(a.d)) r.c = b.c * f(x); }
    // (twice a pressure shown in bar is shown in bar)
    if (r && !r.w && near(r.k, 1)) { if (b.w && !b.q && a.u) r.u = a.u; else if (sg > 0 && a.w && !a.q && b.u) r.u = b.u; }
    return r;
  }
  function mul0(a, b, sg) {
    if (!a || !b) return null;
    if (a.w && b.w) return W();
    if ((a.w && plain(b)) || (b.w && plain(a))) return W();
    // (q: one factor is a signal whose unit is not known — what comes out is a guess, whatever is beside it)
    return { d: a.d.map((x, i) => x + sg * b.d[i]), k: sg > 0 ? a.k * b.k : a.k / b.k, w: false, s: a.s || b.s || !!(a.q || b.q), p: a.p || b.p, n: a.n || b.n || a.w || b.w };
  }
  /** v·sⁿ: an integration (n = 1), a derivative (−1), the coefficient of sʲ (n = −j). Numbers stay numbers. */
  const sec = (v, n) => (!v ? null : v.w || !n ? v : { d: v.d.map((x, i) => (i === 2 ? x + n : x)), k: v.k, w: false, s: v.s, p: v.p, n: v.n });
  const pow = (v, n) => (!v ? null : v.w ? W() : { d: v.d.map((x) => x * n), k: Math.pow(v.k, n), w: false, s: v.s, p: v.p, n: v.n });

  /** The fields of a block whose number is in the unit its output is shown in, and those in the unit of an input */
  const OUT = { src: ['before', 'after', 'C', 'v0', 'slope', 'A', 'off', 'low', 'high', 'H', 'lo', 'hi', 'mean', 'sigma', 'fx', 'data', 'y'], integ: ['x0', 'lo', 'hi', 'rv', 'reps'], tdelay: ['y0'], delay: ['y0'], delayn: ['y0'], sat: ['hi', 'lo'], dz: ['hi', 'lo'], rate: ['up', 'dn'], play: ['gap', 'y0'], quant: ['q'], relay: ['yh', 'yl'], fric: ['Fs', 'Fc'], table: ['y'], tf: ['ic'], fn: ['f'], ifelse: ['y1', 'y2', 'y3', 'els'] };
  const IN = { seuil: { s: 0 }, stop: { s: 0 }, commut: { s: 1 }, relay: { uh: 0, ul: 0 }, table: { x: 0 } };
  const isSI = (model) => !!(model.ui && model.ui.si === true);
  const factor = (us) => { const u = us ? U.parse(us) : null; return u && !u.err && u.f > 0 ? u.f : 1; };

  function infer(model, pm) {
    pm = pm || BQ.params.build(model.params || '');
    const SI = isSI(model);
    const BL = BQ.blocks, VALS = pm.vals, DEFN = pm.defs || new Map(), memos = new Map(), cMemo = new Map();
    // the parameters a block sees: those of the diagram, or those of the box it was taken out of (js/sub.js: _v, _d)
    let vals = VALS, defs = DEFN, wildMemo = new Map();
    const scope = (b) => { vals = (b && b._v) || VALS; defs = (b && b._d) || DEFN; if (!memos.has(defs)) memos.set(defs, new Map()); wildMemo = memos.get(defs); };
    const warns = [], seen = new Set();
    let quiet = true, cur = null;
    const warn = (code, args, param) => { if (quiet) return; const key = cur.id + '|' + code + '|' + (param || ''); if (seen.has(key)) return; seen.add(key); warns.push({ block: cur.id, code, args, param: param || null }); };
    /** the same quantity on both sides: a sum, a comparison, a limit, an initial value */
    function uni(a, b, param) {
      if (!a) return b;
      if (!b) return a;
      if (a.w) return b;
      if (b.w) return a;
      const dimOk = E.dimEq(a.d, b.d), ok = dimOk && near(a.k, b.k);
      const sa = soft(a), sb = soft(b);
      if (ok) return { d: a.d, k: a.k, w: false, s: sa && sb, p: a.p || b.p, n: false, u: a.u || b.u, c: a.c || b.c };
      if (SI && dimOk) return Object.assign({}, sa ? b : a, { u: a.u || b.u, c: a.c || b.c });
      if (sa !== sb) return sa ? b : a;
      if (!sa) warn(dimOk ? 'scale' : 'dim', [name(a), name(b)], param);
      return a;
    }
    /** a + b (sg = 1) or a − b: the same quantity, and the offset of °C added or taken away */
    const add = (a, b, sg) => { const v = uni(a, b), c = ((a && a.c) || 0) + sg * ((b && b.c) || 0); return v && !v.w && (v.c || 0) !== c ? Object.assign({}, v, { c }) : v; };
    // --- a parameter: known when a unit is written on its line, or when what it is computed from is
    const wild = (n) => {
      if (wildMemo.has(n)) return wildMemo.get(n);
      wildMemo.set(n, true);                                             // (a cycle: an error of the parameters)
      const L = defs.get(n), r = !L || (!L.unit && [...(L.deps || [])].every(wild));
      wildMemo.set(n, r);
      return r;
    };
    /** a parameter in °C: its line says so, or what it is computed from is */
    const celsius = (n) => {
      if (!cMemo.has(defs)) cMemo.set(defs, new Map());
      const M = cMemo.get(defs); if (M.has(n)) return M.get(n);
      M.set(n, 0);                                                       // (a cycle: an error of the parameters)
      const L = defs.get(n); let c = 0;
      if (L && L.unitSrc) c = isC(L.unitSrc) ? 1 : 0;
      else if (L && L.exprSrc) { const a = parse(L.exprSrc), q = quiet; quiet = true; try { const v = a && ev(a, {}); c = (v && v.c) || 0; } catch (ex) { /* said by the parameters */ } quiet = q; }
      M.set(n, c);
      return c;
    };
    const param = (n) => { const v = vals.get(n); if (!v || v.m) return null; if ((defs.get(n) || {}).guess) return { d: v.d, k: 1, w: false, s: true, p: false, n: true }; return wild(n) ? W() : { d: v.d, k: 1, w: false, s: false, p: true, n: false, c: E.dimEq(v.d, KEL) ? celsius(n) : 0 }; };
    const number = (ast) => { try { const v = E.evalStatic(ast, (n) => { if (!vals.has(n)) throw { code: 'undef' }; return vals.get(n); }); return v.m ? NaN : v.s; } catch (ex) { return NaN; } };
    /** In a formula the signals are in SI: a number added to one, or compared with it, is in SI too — said when the
     *  signal is shown in another unit (u in bar: « u > 3 » is 3 Pa) */
    const lit = (n, a, b) => {
      if (!SI || !a || !b || a.w === b.w) return;
      const s = a.w ? b : a, w = a.w ? a : b, x = number(a.w ? n.a : n.b);
      if (s.u && !w.q && isFinite(x) && x !== 0) warn('lit', [String(+x.toPrecision(6)), U.dimStr(s.d) || '1', s.u]);
    };
    // --- an expression
    function ev(n, vars) {
      switch (n.k) {
        case 'num': return W();
        case 'id': return n.n in vars ? vars[n.n] : n.n in E.CONST || (n.n in E.SOFT && !vals.has(n.n)) ? W() : param(n.n);
        case 'neg': { const a = ev(n.a, vars); return a && a.c ? Object.assign({}, a, { c: -a.c }) : a; }
        case 'not': ev(n.a, vars); return W();
        case 'bin': {
          const a = ev(n.a, vars), b = ev(n.b, vars);
          switch (n.op) {
            case '+': case '-': lit(n, a, b); return add(a, b, n.op === '+' ? 1 : -1);
            case '*': return mul(a, b, 1, a && a.w && b && b.c ? number(n.a) : undefined, b && b.w && a && a.c ? number(n.b) : undefined);
            case '/': return mul(a, b, -1, undefined, b && b.w && a && a.c ? number(n.b) : undefined);
            case '^': { if (!a) return null; if (a.w) return W(); const x = number(n.b); return isFinite(x) ? pow(a, x) : plain(a) ? a : null; }
            case '&&': case '||': case 'xor': return W();
            default: lit(n, a, b); uni(a, b); return W();                              // a comparison: 0 or 1
          }
        }
        case 'call': {
          const F = E.FN[n.f], a = n.args.map((x) => ev(x, vars));
          if (!F || a.some((x) => !x)) return null;
          if (F[2] === 'half') return pow(a[0], 0.5);
          if (F[2] === 'same') return a[0];
          if (F[2] === 'same2' && n.f !== 'atan2') lit({ a: n.args[0], b: n.args[1] }, a[0], a[1]);
          if (F[2] === 'same2') { const r = uni(a[0], a[1]); return n.f === 'atan2' ? W() : r; }
          if (F[2] === 'sign') return W();
          if (!a[0].w && !soft(a[0]) && !plain(a[0])) warn('fn', [n.f, name(a[0])]);
          return W();                                                    // (a sine, an exponential: a number)
        }
      }
      return null;
    }
    const asts = new Map();
    const parse = (src) => { src = String(src == null ? '' : src); if (!asts.has(src)) { let a = null; try { a = E.parse(src); } catch (ex) { /* said by the engine */ } asts.set(src, a); } return asts.get(src); };
    const evs = (src, vars) => { const a = parse(src); return a ? ev(a, vars || {}) : null; };

    /** An expression made of numbers, of the time and of parameters without unit: its value has no unit of its own */
    const bare = (ast, b) => !!ast && [...E.idsOf(ast)].every((n) => n === 't' || n in E.CONST || (n in E.SOFT && !vals.has(n)) || (vals.has(n) && wild(n) && !own(b, n)));
    /** A name that stands for a signal in the formulas of this block, even when a parameter has the same one */
    const own = (b, n) => !!b && (((b.type === 'fn' || b.type === 'ifelse') && /^u[1-4]?$/.test(n)) || (b.type === 'integ' && (n === 'x' || n === BL.ownName(b))));

    // --- the blocks
    const sig = new Map(), inSrc = new Map();
    for (const w of model.wires) inSrc.set(w.to[0] + ':' + w.to[1], w.from[0] + ':' + w.from[1]);
    const cxOf = (b) => {
      const cx = {
        b, uni, evs,
        // (a signal that is only numbers is not a number written in an expression: its unit is not known — q)
        in: (i) => { const s = inSrc.get(b.id + ':' + i), v = (s && sig.get(s)) || null; return v && v.w ? Object.assign(W(), { q: true }) : v; },
        P: (key) => evs(b.p[key]),
        /** a parameter that is a time (n = 1) or a frequency (n = −1): said when it is known to be something else */
        time: (key, n) => { const v = cx.P(key), d = SEC.map((x) => x * (n || 1)); if (v && !v.w && !soft(v) && !(E.dimEq(v.d, d) && near(v.k, 1))) warn(n === -1 ? 'freq' : 'time', [name(v)], key); },
      };
      return cx;
    };
    const flip = (v, minus) => (minus && v && v.c ? Object.assign({}, v, { c: -v.c }) : v);
    const RULES = {
      src: (b, cx) => {
        if (b.id === '#0') return W();                                    // (the zero read in place of a block that is switched off: of any unit)
        const P = cx.P, p = b.p;
        switch (p.kind) {
          case 'echelon': cx.time('t0'); return uni(P('before'), P('after'), 'after');
          case 'constante': return P('C');
          case 'rampe': cx.time('t0'); return uni(P('v0'), sec(P('slope'), 1), 'slope');
          case 'sinus': cx.time('t0'); if (p.mode === 'T') cx.time('T'); else cx.time('f', -1); return uni(P('A'), P('off'), 'off');
          case 'creneau': cx.time('t0'); if (!p.one) cx.time('T'); return uni(P('low'), P('high'), 'high');
          case 'trapeze': for (const q of ['t0', 'tr', 'pw', 'tf']) cx.time(q); if (!p.one) cx.time('T'); return uni(P('low'), P('high'), 'high');
          case 'impulsion': cx.time('t0'); cx.time('d'); return P('H');
          case 'bruit': return p.law === 'unif' ? uni(P('lo'), P('hi'), 'hi') : uni(P('mean'), P('sigma'), 'sigma');
          case 'fichier': return W();
          case 'tableau': {
            let v = W();
            for (const [a, y] of BL.tabCells(p)) {
              const q = a && !BL.isNum(a) ? evs(a) : null; if (q && !q.w && !soft(q) && !(E.dimEq(q.d, SEC) && near(q.k, 1))) warn('time', [name(q)], 't');
              if (y && !BL.isNum(y)) v = uni(v, evs(y), 'y');
            }
            return v;
          }
          case 'formule': return evs(p.fx, { t: T });
        }
        return null;
      },
      // a special source gives numbers: the unit written on the block (set with its quantity) says what they are
      env: (b) => { if (!SI) return W(); const us = BL.envUnit(b.p)[0], u = U.parse(us); return { d: u.d, k: 1, w: false, s: false, p: false, n: false, u: near(u.f, 1) ? undefined : us, c: isC(us) ? 1 : 0 }; },
      sum: (b, cx) => { let v = null; for (let i = 0; i < BL.nin(b); i++) v = i ? add(v, cx.in(i), b.p.signs[i] === '-' ? -1 : 1) : flip(cx.in(0), b.p.signs[0] === '-'); return v; },
      gain: (b, cx) => mul(cx.P('k'), cx.in(0), 1, number(parse(b.p.k))),
      prod: (b, cx) => mul(cx.in(0), cx.in(1), 1),
      div: (b, cx) => mul(cx.in(0), cx.in(1), -1),
      fn: (b, cx) => { const vars = { t: T }; for (let i = 0; i < BL.nin(b); i++) { vars['u' + (i + 1)] = cx.in(i); if (!i) vars.u = vars.u1; } return evs(b.p.f, vars); },
      // (every condition is read for the comparisons in it; the values of the cases are one quantity)
      ifelse: (b, cx) => {
        const I = BL.ifOf(b), vars = { t: T };
        for (let i = 0; i < I.n; i++) { vars['u' + (i + 1)] = cx.in(i); if (!i) vars.u = vars.u1; }
        for (const x of I.pre) if (x.name && !(x.name in vars)) vars[x.name] = evs(x.src, vars);
        let v = null;
        I.cases.forEach((x, k) => { evs(x.c, vars); v = uni(v, evs(x.y, vars), 'if_elif'); });
        return uni(v, evs(I.els, vars), 'if_else');
      },
      stop: (b, cx) => { uni(cx.in(0), cx.P('s'), 's'); return W(); },
      seuil: (b, cx) => { uni(cx.in(0), cx.P('s'), 's'); return W(); },
      commut: (b, cx) => { uni(cx.in(1), cx.P('s'), 's'); return uni(cx.in(0), cx.in(2)); },
      integ: (b, cx) => {
        let v = uni(sec(cx.in(0), 1), cx.P('x0'), 'x0');
        if (b.p.lim) { v = uni(v, cx.P('lo'), 'lo'); v = uni(v, cx.P('hi'), 'hi'); }
        if (b.p.reset) v = b.p.rby === 'in' ? uni(v, cx.in(2)) : uni(v, evs(b.p.rv, BL.ownVars(b, fin(v), T)), 'rv');
        if (b.p.reset && b.p.rest) v = uni(v, cx.P('reps'), 'reps');
        return v;
      },
      deriv: (b, cx) => { if (b.p.mode === 'filt') cx.time('tau'); return sec(cx.in(0), -1); },
      tf: (b, cx) => {
        const side = (key) => { const L = BL.coefList(b.p[key]); if (L.err) return null; let v = null; const n = L.asts.length; for (let i = 0; i < n; i++) { const c = ev(L.asts[i], {}); if (!c) return null; v = uni(v, sec(c, -(n - 1 - i)), key); } return v; };
        return mul(cx.in(0), mul(side('num'), side('den'), -1), 1);
      },
      tdelay: (b, cx) => { cx.time('tau'); return uni(cx.in(0), cx.P('y0'), 'y0'); },
      delay: (b, cx) => uni(cx.in(0), cx.P('y0'), 'y0'),
      delayn: (b, cx) => uni(cx.in(0), cx.P('y0'), 'y0'),
      zoh: (b, cx) => cx.in(0),
      sat: (b, cx) => { let v = uni(cx.in(0), cx.P('hi'), 'hi'); if (!b.p.sym) v = uni(v, cx.P('lo'), 'lo'); return v; },
      dz: (b, cx) => { let v = uni(cx.in(0), cx.P('hi'), 'hi'); if (!b.p.sym) v = uni(v, cx.P('lo'), 'lo'); return v; },
      rate: (b, cx) => uni(uni(cx.in(0), sec(cx.P('up'), 1), 'up'), sec(cx.P('dn'), 1), 'dn'),
      play: (b, cx) => uni(uni(cx.in(0), cx.P('gap'), 'gap'), cx.P('y0'), 'y0'),
      quant: (b, cx) => uni(cx.in(0), cx.P('q'), 'q'),
      sign: () => W(),
      abs: (b, cx) => cx.in(0),
      minmax: (b, cx) => uni(cx.in(0), cx.in(1)),
      relay: (b, cx) => { uni(uni(cx.in(0), cx.P('uh'), 'uh'), cx.P('ul'), 'ul'); return uni(cx.P('yh'), cx.P('yl'), 'yl'); },
      table: () => W(),
      fric: (b, cx) => { let v = uni(cx.in(1), cx.P('Fc'), 'Fc'); v = uni(v, cx.P('Fs'), 'Fs'); return uni(v, mul(cx.P('c'), cx.in(0), 1), 'c'); },
    };
    /** a value as a signal: what the next block reads (the guess is made up, the marks of the expression dropped) */
    const fin = (v) => (!v ? null : v.w ? W() : { d: v.d, k: v.k, w: false, s: soft(v), p: false, n: false, u: v.u, c: Math.abs(v.c || 0) > 1e-9 ? v.c : 0 });
    /** Is the output made of numbers written in the block (converted as they are read)? */
    const told = (b) => b.type === 'src' || b.type === 'relay' || b.type === 'table' || (b.type === 'fn' && bare(parse(b.p.f), b))
      || (b.type === 'ifelse' && (() => { const I = BL.ifOf(b); return I.cases.map((x) => x.y).concat(I.els).every((y) => bare(parse(y), b)); })());
    /** what is written on the block, set against what was found */
    const label = (us) => { const u = us ? U.parse(us) : null; return !u || u.err ? null : { d: u.d, k: SI ? 1 : u.f, w: false, s: false, p: false, n: false, u: near(u.f, 1) ? undefined : us, c: isC(us) ? 1 : 0 }; };
    function settle(b, v) {
      const lab = label(String(b.unit || '').trim());
      if (!lab) return v;
      if (!v || v.w) { if (SI && v && lab.u && !told(b)) warn('si', [U.dimStr(lab.d) || '1', lab.u]); return lab; }
      const dimOk = E.dimEq(v.d, lab.d);
      if (SI && v.s && !dimOk && lab.u) warn('si', [U.dimStr(lab.d) || '1', lab.u]);
      if (SI && dimOk) return Object.assign({}, v, { s: false, u: lab.u, c: lab.c });
      if (v.s) return dimOk && near(v.k, lab.k) ? Object.assign({}, v, { s: false, c: lab.c }) : lab;
      // (what is computed from parameters with units is kept: one wrong label is one finding, not one per block after it)
      if (!dimOk) warn('decl', [name(v), String(b.unit).trim()]);
      return dimOk && (v.c || 0) !== lab.c ? Object.assign({}, v, { c: lab.c }) : v;
    }
    function pass() {
      let moved = false;
      for (const b of model.blocks) {
        if (!BL.DEFS[b.type]) continue;
        cur = b; scope(b);
        let outs;
        if (b.type === 'ss') { let R = null; try { R = BL.ssOf({ p: BL.ssMigrate(b.p) }); } catch (ex) { /* said by the engine */ } const n = BL.nout(b); outs = Array.from({ length: n }, (_, k) => (R && R.outputs && R.outputs[k] ? label(String(R.unit[R.outputs[k]] || (SI ? b.unit : '') || '').trim()) : null)); }
        else { let v = null; try { v = RULES[b.type] ? RULES[b.type](b, cxOf(b)) : null; } catch (ex) { v = null; } outs = [settle(b, fin(v))]; }
        outs.forEach((v, k) => {
          const key = b.id + ':' + k, old = sig.get(key) || null;
          const same = (!old && !v) || (old && v && old.w === v.w && old.s === v.s && old.u === v.u && (old.c || 0) === (v.c || 0) && E.dimEq(old.d, v.d) && near(old.k, v.k));
          if (!same) { moved = true; sig.set(key, v); }
        });
      }
      return moved;
    }
    for (let i = 0, n = Math.min(model.blocks.length + 3, 60); i < n; i++) if (!pass()) break;
    quiet = false; pass();
    /** How the output of a block is shown. unit: what is written on it. conv: the SI number × conv is the number
     *  shown. auto: the unit found, for a block where none is written ('' when there is nothing to propose). */
    const ofMemo = new Map(), checks = !model.ui || model.ui.units !== false;
    const of = (id, k) => { if (SI) { const key = id + ':' + (k || 0); if (!ofMemo.has(key)) ofMemo.set(key, ofSI(id, k || 0)); return ofMemo.get(key); } if (!ofMemo.has(id)) ofMemo.set(id, of1(id)); return ofMemo.get(id); };
    const of1 = (id) => {
      const b = model.blocks.find((x) => x.id === id), v = sig.get(id + ':0') || null, us = b ? String(b.unit || '').trim() : '';
      const lab = b && b.type !== 'ss' ? label(us) : null;
      const r = { unit: us, conv: 1, auto: '', value: v };
      if (!b || b.type === 'ss' || BL.nout(b) !== 1) return r;
      if (lab) { if (v && E.dimEq(v.d, lab.d) && !near(v.k, lab.k)) r.conv = v.k / lab.k; return r; }
      if (us || !v || v.w || plain(v)) return r;
      const a = near(v.k, 1) ? unitStr(v) : v.u || '', back = a ? U.parse(a) : null;
      if (back && !back.err && E.dimEq(back.d, v.d) && near(back.f, v.k)) r.auto = a;
      return r;
    };
    const block = (id) => { const b = model.blocks.find((x) => x.id === id); scope(b); return b; };
    /** In SI. The switch « Check the units » turns off what is said and proposed, never a conversion. */
    function ofSI(id, k) {
      const b = block(id), v = sig.get(id + ':' + k) || null;
      let us = b ? String(b.unit || '').trim() : '';
      if (b && b.type === 'ss') { try { const R = BL.ssOf({ p: BL.ssMigrate(b.p) }); us = String((b.p.mode !== 'lin' && R.outputs && R.unit[R.outputs[k]]) || us).trim(); } catch (ex) { /* said by the engine */ } }
      const r = { unit: us, conv: 1, auto: '', value: v }, lab = label(us);
      if (!b || !BL.DEFS[b.type]) return r;
      if (lab) { if (v && E.dimEq(v.d, lab.d)) r.conv = 1 / factor(us); return r; }
      if (us || !checks || !v || v.w || (plain(v) && !v.u) || b.type === 'ss' || BL.nout(b) !== 1) return r;
      const a = v.u || unitStr(v), back = a ? U.parse(a) : null;
      if (back && !back.err && E.dimEq(back.d, v.d)) { r.auto = a; r.conv = 1 / back.f; }
      return r;
    }
    const inSig = (id, i) => { const q = inSrc.get(id + ':' + i); return (q && sig.get(q)) || null; };
    // --- what is written on a wire (js/wirelab.js)
    /** A number without unit by nature, not for want of one: 0 or 1, a sine, a comparison */
    const pureAst = (n) => {
      const num = (x) => x.k === 'num' || (x.k === 'neg' && num(x.a));
      if (n.k === 'neg' || n.k === 'not') return n.k === 'not' || pureAst(n.a);
      if (n.k === 'call') { const F = E.FN[n.f], k = F && F[2]; return k === 'same' || k === 'half' ? pureAst(n.args[0]) : k === 'same2' && n.f !== 'atan2' ? n.args.every(pureAst) : !!F; }
      if (n.k !== 'bin') return false;
      if (n.op === '+' || n.op === '-') return (pureAst(n.a) && (pureAst(n.b) || num(n.b))) || (num(n.a) && pureAst(n.b));
      if (n.op === '*' || n.op === '/') return pureAst(n.a) && pureAst(n.b);
      return n.op === '^' ? pureAst(n.a) : true;
    };
    const PASS = { sum: 1, minmax: 1, prod: 1, div: 1, sat: 1, dz: 1, abs: 1, tdelay: 1, delay: 1, delayn: 1, zoh: 1, commut: 1 };
    const pure = (id, seen) => {
      const b = block(id);
      if (!b || b.unit || seen.has(id)) return false;
      seen.add(id);
      if (b.type === 'sign' || b.type === 'seuil' || b.type === 'stop') return true;
      if (b.type === 'fn') { const a = parse(b.p.f); return !!a && pureAst(a); }
      if (b.type === 'ifelse') { const I = BL.ifOf(b); return I.cases.map((x) => x.y).concat(I.els).every((y) => { const a = parse(y); return !!a && pureAst(a); }); }
      return !!PASS[b.type] && Array.from({ length: BL.nin(b) }, (_, i) => i).filter((i) => !(b.type === 'commut' && i === 1)).every((i) => { const q = inSrc.get(id + ':' + i); return !!q && pure(q.slice(0, q.lastIndexOf(':')), seen); });
    };
    /** Is nothing known of the unit of this signal? */
    const unknown = (id, k) => { const v = sig.get(id + ':' + k) || null; return !v || (v.w && !pure(id, new Set())) || (plain(v) && v.s && !v.w); };
    /** The first block, going up the wires, that leaves the unit unknown: { block, nowire: it has an input without wire } */
    const culprit = (id, k, seen) => {
      const b = block(id), n = b ? BL.nin(b) : 0, key = id + ':' + k;
      if (!b || seen.has(key)) return null;
      seen.add(key);
      let lost = null;
      if (b.type !== 'ss' && b.type !== 'table' && b.type !== 'relay') for (let i = 0; i < n; i++) {
        const q = inSrc.get(id + ':' + i);
        if (!q) { lost = lost || { block: id, nowire: true }; continue; }
        const at = q.lastIndexOf(':'), z = q.slice(0, at), kz = +q.slice(at + 1);
        if (b.type === 'commut' && i === 1) continue;
        if (unknown(z, kz)) { const c = culprit(z, kz, seen); if (c) return c; }
      }
      return lost || { block: id, nowire: false };
    };
    /** The SI unit of a signal, said as the unit written on it is: rad/s for tr/min, N·m for kN·m; °C has no other */
    const siName = (us, d) => {
      const u = us ? U.parse(us) : null;
      if (u && !u.err && E.dimEq(u.d, d)) {
        if (near(u.f, 1)) return us;
        const s = U.dimStr(d);
        if (/rpm|tr|rev|rad|deg|°(?!C)/.test(us) && (s === '' || s === 's⁻¹' || s === 's⁻²')) return s === '' ? 'rad' : s === 's⁻¹' ? 'rad/s' : 'rad/s²';
        if (s === 's⁻¹' && /Hz/.test(us)) return 'Hz';
        if (s === 'J' && /N[·.*×]?[a-zµ]?m/.test(us)) return 'N·m';
        return s;
      }
      return U.dimStr(d);
    };
    /** What a wire says of its signal: { block: the unit the block shows it in, si: the one it travels in, bare: it has
     *  none (a ratio, 0 or 1), why: when it is not known, the block to look at }. In a diagram from before the SI rule
     *  the number travels as it is written: si is then null. */
    const wire = (id, k) => {
      k = k || 0;
      const v = sig.get(id + ':' + k) || null, one = /^[1-]$/.test(of(id, k).unit), us = one ? '' : of(id, k).unit, lab = label(us);   // (« 1 » written: no unit, on purpose)
      const bad = !!us && !lab, nil = !one && unknown(id, k);
      const shown = us || (nil || one ? '' : SI ? (checks && v.u) || siName(v.c ? '°C' : '', v.d) : name(v));
      if (nil && !us) return { block: '', si: SI ? '' : null, bare: false, why: culprit(id, k, new Set()) || { block: id, nowire: false } };
      if (nil) return { block: us, si: SI ? '' : null, bare: false, why: { block: id, nowire: false, bad } };
      const si = SI ? (v.w || one ? '' : siName(us || v.u || (v.c ? '°C' : ''), v.d)) : null;
      return { block: shown, si, bare: one || v.w || plain(v), why: null };
    };
    /** The unit a signal is shown in when it is not the SI one, '' otherwise */
    const shownU = (v) => (v && v.u) || '';
    const inUnit = (id, i) => { const v = inSig(id, i); return shownU(v) || (v && !v.w ? unitStr(v) : ''); };
    /** The value of a field that the unit goes with: the output of the block, or one of its inputs */
    const fieldSig = (id, key) => { const b = block(id); if (!b) return null; const i = (IN[b.type] || {})[key]; return i != null ? inSig(id, i) : (OUT[b.type] || []).includes(key) ? sig.get(id + ':0') || null : null; };
    /** What a number written in this field is multiplied by to be in SI. ast: the expression, when it is not the whole field */
    const scale = (id, key, ast) => {
      if (!SI) return 1;
      const f = factor(shownU(fieldSig(id, key)));
      if (near(f, 1)) return 1;
      const b = block(id);
      return bare(ast || parse(b.p[key]), key === 'rv' || b.type !== 'integ' ? b : null) ? f : 1;
    };
    /** The unit in which the number of this field is written, '' when it has none (or when it is in SI and nothing is known) */
    const unitOf = (id, key) => { const v = fieldSig(id, key); return shownU(v) || (v && !v.w ? unitStr(v) : ''); };
    return { si: SI, sig, warns: SI && !checks ? [] : warns, of, wire, scale, unitOf, inUnit, bare: (id, key) => { const b = block(id); return !!b && bare(parse(b.p[key]), key === 'rv' || b.type !== 'integ' ? b : null); } };
  }

  /** Is this field read? A limit left there by an integrator without limits, the high level of a source that is now a constant are not */
  const inUse = (b, key) => (b.type === 'integ' ? key === 'x0' || (key === 'rv' ? !!b.p.reset && b.p.rby !== 'in' : key === 'reps' ? !!b.p.reset && !!b.p.rest : !!b.p.lim) : b.type === 'src' ? (BQ.blocks.SRC_FIELDS[b.p.kind] || []).some(([k]) => k === key) || key === 'fx' && b.p.kind === 'formule' || key === 'data' && b.p.kind === 'fichier' || key === 'y' && b.p.kind === 'tableau' || b.p.kind === 'bruit' && ['lo', 'hi', 'mean', 'sigma'].includes(key) : !(key === 'lo' && b.p.sym));

  /** A diagram from before the SI rule: would its results, or what is shown of them, be other ones under it? */
  function matters(model) {
    const BL = BQ.blocks, ui = model.ui || {}, off = ui.units === false, pm = BQ.params.build(model.params || '');
    if (BQ.sub && BQ.sub.has(model)) model = BQ.sub.flat(model, pm.vals, pm.defs);
    const as = (o) => Object.assign({}, model, { ui: Object.assign({}, ui, { units: true }, o) });
    const a = infer(as({ si: false }), pm), z = infer(as({ si: true }), pm);
    for (const v of a.sig.values()) if (v && !near(v.k, 1)) return true;
    const zero = (x) => /^\s*[-+]?0*\.?0*\s*$/.test(String(x));
    for (const b of model.blocks) {
      if (!BL.DEFS[b.type]) continue;
      if (b.type === 'ss') {
        let R = null; try { R = b.p.mode === 'lin' ? null : BL.ssOf({ p: BL.ssMigrate(b.p) }); } catch (ex) { /* said by the engine */ }
        if (near(factor(b.unit), 1) && !(R && Object.values(R.unit).some((u) => !near(factor(u), 1)))) continue;
        return true;
      }
      if (b.type === 'env' && !near(factor(BL.envUnit(b.p)[0]), 1)) return true;
      // (a block without a unit may now be shown in the unit of what it passes on: the same value, with its unit)
      if (b.unit && BL.nout(b) === 1 && !near(off ? 1 : a.of(b.id).conv, z.of(b.id).conv)) return true;
      const keys = (OUT[b.type] || []).concat(Object.keys(IN[b.type] || {}));
      for (const key of keys) {
        if (b.type === 'table') { if (!near(factor(z.unitOf(b.id, key)), 1)) return true; continue; }
        if (b.p[key] == null || zero(b.p[key]) || !inUse(b, key)) continue;
        if (key === 'y' && b.type === 'src') { if (!near(factor(z.unitOf(b.id, key)), 1) && BL.tabCells(b.p).some((c) => !zero(c[1]))) return true; continue; }
        if (b.type === 'tf' ? !near(factor(z.unitOf(b.id, key)), 1) && String(b.p.ic).trim() : z.scale(b.id, key) !== 1) return true;
      }
    }
    return false;
  }

  /** A finding, in words (i18n.js: un_*) */
  function text(w, lang) {
    const none = BQ.tIn('un_none', lang), a = (w.args || []).map((x) => (x === '' ? none : x));
    return (w.param ? BQ.tIn('un_param', lang, /^if_/.test(w.param) ? BQ.tIn(w.param, lang) : w.param) + ' ' : '') + BQ.tIn('un_' + w.code, lang, ...a);
  }
  BQ.dims = { infer, name, text, isSI, matters, factor };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
