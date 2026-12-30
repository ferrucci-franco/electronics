/* Units of the signals: what every wire carries, deduced from the parameters and the blocks.
 *
 *   BQ.dims.infer(model, pm) -> { sig: Map('block:k' -> value), warns: [{ block, code, args, param }], of(blockId) }
 *
 * Nothing here computes a signal: the simulation works in SI whatever is found. This says what the numbers are.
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
 * the points of a table. °C is K: no offset. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const E = BQ.expr, U = BQ.units, D0 = E.D0;
  const SEC = [0, 0, 1, 0, 0, 0, 0];
  const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1e-300);
  const W = () => ({ d: D0, k: 1, w: true, s: false, p: false, n: false });
  const soft = (v) => v.s || (v.n && !v.p);
  const plain = (v) => E.isDimless(v.d) && near(v.k, 1);
  const T = { d: SEC, k: 1, w: false, s: false, p: false, n: false };                  // the time, in an expression
  /** How a value is named in a message: its unit, '' for a number without unit */
  const name = (v) => (!v || v.w ? '' : v.u && !near(v.k, 1) ? v.u : near(v.k, 1) ? U.dimStr(v.d) : (+v.k.toPrecision(4)) + (U.dimStr(v.d) ? '·' + U.dimStr(v.d) : ''));
  /** a·b (sg = 1) or a/b (sg = −1) */
  function mul(a, b, sg) {
    if (!a || !b) return null;
    if (a.w && b.w) return W();
    if ((a.w && plain(b)) || (b.w && plain(a))) return W();
    // (q: one factor is a signal whose unit is not known — what comes out is a guess, whatever is beside it)
    return { d: a.d.map((x, i) => x + sg * b.d[i]), k: sg > 0 ? a.k * b.k : a.k / b.k, w: false, s: a.s || b.s || !!(a.q || b.q), p: a.p || b.p, n: a.n || b.n || a.w || b.w };
  }
  /** v·sⁿ: an integration (n = 1), a derivative (−1), the coefficient of sʲ (n = −j). Numbers stay numbers. */
  const sec = (v, n) => (!v ? null : v.w || !n ? v : { d: v.d.map((x, i) => (i === 2 ? x + n : x)), k: v.k, w: false, s: v.s, p: v.p, n: v.n });
  const pow = (v, n) => (!v ? null : v.w ? W() : { d: v.d.map((x) => x * n), k: Math.pow(v.k, n), w: false, s: v.s, p: v.p, n: v.n });

  function infer(model, pm) {
    pm = pm || BQ.params.build(model.params || '');
    const BL = BQ.blocks, vals = pm.vals, defs = pm.defs || new Map();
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
      if (ok) return { d: a.d, k: a.k, w: false, s: sa && sb, p: a.p || b.p, n: false, u: a.u || b.u };
      if (sa !== sb) return sa ? b : a;
      if (!sa) warn(dimOk ? 'scale' : 'dim', [name(a), name(b)], param);
      return a;
    }
    // --- a parameter: known when a unit is written on its line, or when what it is computed from is
    const wildMemo = new Map();
    const wild = (n) => {
      if (wildMemo.has(n)) return wildMemo.get(n);
      wildMemo.set(n, true);                                             // (a cycle: an error of the parameters)
      const L = defs.get(n), r = !L || (!L.unit && [...(L.deps || [])].every(wild));
      wildMemo.set(n, r);
      return r;
    };
    const param = (n) => { const v = vals.get(n); if (!v || v.m) return null; return wild(n) ? W() : { d: v.d, k: 1, w: false, s: false, p: true, n: false }; };
    const number = (ast) => { try { const v = E.evalStatic(ast, (n) => { if (!vals.has(n)) throw { code: 'undef' }; return vals.get(n); }); return v.m ? NaN : v.s; } catch (ex) { return NaN; } };
    // --- an expression
    function ev(n, vars) {
      switch (n.k) {
        case 'num': return W();
        case 'id': return n.n in vars ? vars[n.n] : n.n in E.CONST ? W() : param(n.n);
        case 'neg': return ev(n.a, vars);
        case 'not': ev(n.a, vars); return W();
        case 'bin': {
          const a = ev(n.a, vars), b = ev(n.b, vars);
          switch (n.op) {
            case '+': case '-': return uni(a, b);
            case '*': return mul(a, b, 1);
            case '/': return mul(a, b, -1);
            case '^': { if (!a) return null; if (a.w) return W(); const x = number(n.b); return isFinite(x) ? pow(a, x) : plain(a) ? a : null; }
            case '&&': case '||': return W();
            default: uni(a, b); return W();                              // a comparison: 0 or 1
          }
        }
        case 'call': {
          const F = E.FN[n.f], a = n.args.map((x) => ev(x, vars));
          if (!F || a.some((x) => !x)) return null;
          if (F[2] === 'half') return pow(a[0], 0.5);
          if (F[2] === 'same') return a[0];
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
    const RULES = {
      src: (b, cx) => {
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
          case 'formule': return evs(p.fx, { t: T });
        }
        return null;
      },
      // a special source gives numbers: the unit written on the block (set with its quantity) says what they are
      env: () => W(),
      sum: (b, cx) => { let v = null; for (let i = 0; i < BL.nin(b); i++) v = uni(v, cx.in(i)); return v; },
      gain: (b, cx) => mul(cx.P('k'), cx.in(0), 1),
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
      sign: () => W(),
      abs: (b, cx) => cx.in(0),
      minmax: (b, cx) => uni(cx.in(0), cx.in(1)),
      relay: (b, cx) => { uni(uni(cx.in(0), cx.P('uh'), 'uh'), cx.P('ul'), 'ul'); return uni(cx.P('yh'), cx.P('yl'), 'yl'); },
      table: () => W(),
      fric: (b, cx) => { let v = uni(cx.in(1), cx.P('Fc'), 'Fc'); v = uni(v, cx.P('Fs'), 'Fs'); return uni(v, mul(cx.P('c'), cx.in(0), 1), 'c'); },
    };
    /** a value as a signal: what the next block reads (the guess is made up, the marks of the expression dropped) */
    const fin = (v) => (!v ? null : v.w ? W() : { d: v.d, k: v.k, w: false, s: soft(v), p: false, n: false, u: v.u });
    /** what is written on the block, set against what was found */
    const label = (us) => { const u = us ? U.parse(us) : null; return !u || u.err ? null : { d: u.d, k: u.f, w: false, s: false, p: false, n: false, u: near(u.f, 1) ? undefined : us }; };
    function settle(b, v) {
      const lab = label(String(b.unit || '').trim());
      if (!lab) return v;
      if (!v || v.w) return lab;
      const dimOk = E.dimEq(v.d, lab.d);
      if (v.s) return dimOk && near(v.k, lab.k) ? Object.assign({}, v, { s: false }) : lab;
      // (what is computed from parameters with units is kept: one wrong label is one finding, not one per block after it)
      if (!dimOk) warn('decl', [name(v), String(b.unit).trim()]);
      return v;
    }
    function pass() {
      let moved = false;
      for (const b of model.blocks) {
        if (!BL.DEFS[b.type]) continue;
        cur = b;
        let outs;
        if (b.type === 'ss') { let R = null; try { R = BL.ssOf({ p: BL.ssMigrate(b.p) }); } catch (ex) { /* said by the engine */ } const n = BL.nout(b); outs = Array.from({ length: n }, (_, k) => (R && R.outputs && R.outputs[k] ? label(String(R.unit[R.outputs[k]] || '').trim()) : null)); }
        else { let v = null; try { v = RULES[b.type] ? RULES[b.type](b, cxOf(b)) : null; } catch (ex) { v = null; } outs = [settle(b, fin(v))]; }
        outs.forEach((v, k) => {
          const key = b.id + ':' + k, old = sig.get(key) || null;
          const same = (!old && !v) || (old && v && old.w === v.w && old.s === v.s && E.dimEq(old.d, v.d) && near(old.k, v.k));
          if (!same) { moved = true; sig.set(key, v); }
        });
      }
      return moved;
    }
    for (let i = 0, n = Math.min(model.blocks.length + 3, 60); i < n; i++) if (!pass()) break;
    quiet = false; pass();
    /** How the output of a block is shown. unit: what is written on it. conv: the SI number × conv is the number
     *  shown. auto: the unit found, for a block where none is written ('' when there is nothing to propose). */
    const ofMemo = new Map();
    const of = (id) => { if (!ofMemo.has(id)) ofMemo.set(id, of1(id)); return ofMemo.get(id); };
    const of1 = (id) => {
      const b = model.blocks.find((x) => x.id === id), v = sig.get(id + ':0') || null, us = b ? String(b.unit || '').trim() : '';
      const lab = b && b.type !== 'ss' ? label(us) : null;
      const r = { unit: us, conv: 1, auto: '', value: v };
      if (!b || b.type === 'ss' || BL.nout(b) !== 1) return r;
      if (lab) { if (v && E.dimEq(v.d, lab.d) && !near(v.k, lab.k)) r.conv = v.k / lab.k; return r; }
      if (us || !v || v.w || plain(v)) return r;
      const a = near(v.k, 1) ? U.dimStr(v.d) : v.u || '', back = a ? U.parse(a) : null;
      if (back && !back.err && E.dimEq(back.d, v.d) && near(back.f, v.k)) r.auto = a;
      return r;
    };
    return { sig, warns, of };
  }

  /** A finding, in words (i18n.js: un_*) */
  function text(w, lang) {
    const none = BQ.tIn('un_none', lang), a = (w.args || []).map((x) => (x === '' ? none : x));
    return (w.param ? BQ.tIn('un_param', lang, /^if_/.test(w.param) ? BQ.tIn(w.param, lang) : w.param) + ' ' : '') + BQ.tIn('un_' + w.code, lang, ...a);
  }
  BQ.dims = { infer, name, text };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
