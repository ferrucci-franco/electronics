/* Expressions: one MATLAB-like syntax for the whole app (parameters, Fonction, sources f(t), state equations).
 *   + - * / ^   comparisons (< > <= >= == !=, worth 0 or 1)   AND OR XOR NOT (&& || !)   [a, b; c, d]   '   functions   pi, π, e
 * Two ways to use a parsed expression:
 *   - evalStatic(ast, get, warn): a value with its dimension, { s, d } (scalar, SI dimension vector) or
 *     { m, r, c } (matrix); used for the parameters;
 *   - compile(ast, resolve, hooks): a closure c => number, for what is computed at every step; the functions
 *     with a corner or a jump (abs, sign, min, max, step, ramp, mod, floor, comparisons) report their
 *     switching function to hooks.zc, so that the integrator stops exactly where they switch.
 * Errors are thrown as { code, args, s, e } (s, e: position in the source); the text is in i18n.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !BQ.ranges) require('./ranges.js');
  const D0 = [0, 0, 0, 0, 0, 0, 0];
  const IDC = 'A-Za-z_\\u0391-\\u03A9\\u03B1-\\u03C9µ';
  const RE_ID = new RegExp('^[' + IDC + '][' + IDC + '0-9]*');
  const RE_NAME = new RegExp('^[' + IDC + '][' + IDC + '0-9]*$');
  const err = (code, s, e, ...args) => ({ code, args, s, e });
  const dimEq = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  const isDimless = (d) => d.every((x) => Math.abs(x) < 1e-9);

  // name -> [arity, function, dimension rule, discontinuity (or the edge of where it has a value: root, logarithm, arcsine)]
  //   dimension rule: 'none' (dimensionless argument), 'same', 'half', 'same2' (two arguments of one dimension)
  const step = (x) => (x >= 0 ? 1 : 0), ramp = (x) => (x > 0 ? x : 0);
  const mod = (a, b) => a - b * Math.floor(a / b);
  const FN = {
    sqrt: [1, Math.sqrt, 'half', 'arg'], abs: [1, Math.abs, 'same', 'arg'], exp: [1, Math.exp, 'none'], log: [1, Math.log, 'none', 'arg'],
    ln: [1, Math.log, 'none', 'arg'], log10: [1, Math.log10, 'none', 'arg'], sin: [1, Math.sin, 'none'], cos: [1, Math.cos, 'none'],
    tan: [1, Math.tan, 'none'], asin: [1, Math.asin, 'none', 'unit'], acos: [1, Math.acos, 'none', 'unit'], atan: [1, Math.atan, 'none'],
    atan2: [2, Math.atan2, 'same2', 'first'], sinh: [1, Math.sinh, 'none'], cosh: [1, Math.cosh, 'none'], tanh: [1, Math.tanh, 'none'],
    sign: [1, Math.sign, 'sign', 'arg'], min: [2, Math.min, 'same2', 'diff'], max: [2, Math.max, 'same2', 'diff'],
    mod: [2, mod, 'same2', 'mod'], floor: [1, Math.floor, 'same', 'int'], ceil: [1, Math.ceil, 'same', 'int'],
    round: [1, Math.round, 'same', 'half'], step: [1, step, 'sign', 'arg'], ramp: [1, ramp, 'same', 'arg'],
  };
  const CONST = { pi: Math.PI, 'π': Math.PI, e: Math.E };
  // eps, as %eps in Scilab: the gap between 1 and the next number. The name is also that of a roughness or an
  // emissivity: a parameter or a signal called eps comes first, the constant is what is left when there is none.
  const SOFT = { eps: Number.EPSILON };
  const softly = (name, get, k) => { if (!(name in SOFT)) return get(); try { return get(); } catch (ex) { if (ex && (ex.code === 'undef' || ex.undef === name)) return k(SOFT[name]); throw ex; } };

  function tokenize(src, off) {
    off = off || 0;
    const T = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      const ws = i > 0 && /\s/.test(src[i - 1]);
      const rest = src.slice(i);
      let m;
      if ((m = /^(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)/.exec(rest))) { T.push({ t: 'num', v: parseFloat(m[1]), s: off + i, e: off + i + m[1].length, ws }); i += m[1].length; }
      else if ((m = RE_ID.exec(rest))) { T.push({ t: 'id', v: m[0].replace(/µ/g, 'μ'), s: off + i, e: off + i + m[0].length, ws }); i += m[0].length; }
      else if ((m = /^(<=|>=|==|!=|~=|&&|\|\||<|>)/.exec(rest))) { T.push({ t: 'op', v: m[1] === '~=' ? '!=' : m[1], s: off + i, e: off + i + m[1].length, ws }); i += m[1].length; }
      else if ("+-*/^(),;[]'!".includes(ch)) { T.push({ t: ch, s: off + i, e: off + i + 1, ws }); i++; }
      else throw err('char', off + i, off + i + 1, ch);
    }
    for (let k = 0; k < T.length; k++) T[k].wa = T[k + 1] ? T[k + 1].ws : false;
    return words(T);
  }
  // AND, OR, XOR, NOT (capitals or not; && || ! are the same). They are operators by their PLACE, not reserved names: between
  // two values for the first three, before a value for NOT — places where a name was an error until then, so a diagram
  // that has a parameter or a signal called « or » is read as before. (Between the spaces of a matrix row without commas,
  // « [a or b] » has always been three elements, and stays so.)
  const WORD = { AND: '&&', OR: '||', XOR: 'xor', NOT: '!' };
  const wordOf = (n) => { const w = String(n).toUpperCase(); return WORD.hasOwnProperty(w) ? w : null; };
  /** The code of the error of a name that means nothing: one of these words, put where it is no operator, has its own. */
  const nameErr = (n, code) => { const w = wordOf(n); return !w ? code : w === 'NOT' ? 'wordnot' : 'wordop'; };
  /** Marks (w) the tokens that are written as names and are operators. */
  function words(T) {
    let val = false;                                           // does a value end just before?
    T.forEach((t, k) => {
      const n = T[k + 1], w = t.t === 'id' ? wordOf(t.v) : null;
      if (w && w !== 'NOT' && val) { t.w = w; val = false; return; }
      if (w === 'NOT' && !val && n && (n.t === 'num' || n.t === '(' || n.t === '[' || n.t === '!' || (n.t === 'id' && (!wordOf(n.v) || wordOf(n.v) === 'NOT')))) { t.w = w; return; }
      val = t.t === 'num' || t.t === 'id' || t.t === ')' || t.t === ']' || t.t === "'";
    });
    return T;
  }
  const tokTxt = (t) => (t.t === 'num' || t.t === 'id' || t.t === 'op' ? String(t.v) : t.t);

  function parse(src, off) {
    const T = tokenize(src, off || 0);
    let p = 0;
    const ctx = ['top'];
    const peek = () => T[p], next = () => T[p++];
    // a row of a matrix that has a comma (« row, »): its spaces do not separate « [a -b, c] » nor « [sin (x), c] »
    const inMat = () => ctx[ctx.length - 1] === 'mat';
    const rowCtx = () => {
      let d = 0;
      for (let q = p; q < T.length; q++) {
        const k = T[q].t;
        if (k === '(' || k === '[') d++;
        else if (d && (k === ')' || k === ']')) d--;
        else if (!d && k === ',') return 'row,';
        else if (!d && (k === ';' || k === ']')) break;
      }
      return 'mat';
    };
    const endPos = () => (T.length ? T[T.length - 1].e : (off || 0));
    const fail = (code, tok, ...a) => { throw err(code, tok ? tok.s : endPos(), tok ? tok.e : endPos() + 1, ...a); };
    const bin = (op, a, b) => ({ k: 'bin', op, a, b, s: a.s, e: b.e });
    // from the loosest to the tightest: OR, XOR, AND, NOT, the comparisons. (« ! » is tighter than all: « !a > b » is « (!a) > b »)
    const isOp = (w) => { const t = peek(); return !!t && (t.t === 'op' ? t.v === WORD[w] : t.w === w && !inMat()); };
    const isNot = () => { const t = peek(); return !!t && t.w === 'NOT' && !(inMat() && T[p + 1].ws); };
    function orx() { let a = xorx(); while (isOp('OR')) { next(); a = bin('||', a, xorx()); } return a; }
    function xorx() { let a = andx(); while (isOp('XOR')) { next(); a = bin('xor', a, andx()); } return a; }
    function andx() { let a = notx(); while (isOp('AND')) { next(); a = bin('&&', a, notx()); } return a; }
    function notx() { if (!isNot()) return cmp(); const t = next(), a = notx(); return { k: 'not', a, s: t.s, e: a.e }; }
    function cmp() {
      let a = add();
      while (peek() && peek().t === 'op' && peek().v !== '&&' && peek().v !== '||') { const op = next().v; a = bin(op, a, add()); }
      return a;
    }
    function add() {
      let a = term();
      for (;;) {
        const t = peek();
        if (!t || (t.t !== '+' && t.t !== '-')) break;
        if (inMat() && t.ws && !t.wa) break;                 // « [a -b] »: a new element (not in « [a -b, c] »)
        next(); a = bin(t.t, a, term());
      }
      return a;
    }
    function term() { let a = unary(); for (;;) { const t = peek(); if (!t || (t.t !== '*' && t.t !== '/')) break; next(); a = bin(t.t, a, unary()); } return a; }
    function unary() {
      const t = peek();
      if (t && (t.t === '-' || t.t === '+')) { next(); const a = unary(); return t.t === '-' ? { k: 'neg', a, s: t.s, e: a.e } : a; }
      // (inside a calculation, « 2*NOT u > 3 » would not say what it negates: parentheses are asked for)
      if (isNot()) { if (T[p + 1].t !== '(') fail('wordnot', t, t.v); next(); const a = primary(); return { k: 'not', a, s: t.s, e: a.e }; }
      if (t && t.t === '!') { next(); const a = unary(); return { k: 'not', a, s: t.s, e: a.e }; }
      return power();
    }
    function power() { const a = postfix(); const t = peek(); if (t && t.t === '^') { next(); const b = unary(); return bin('^', a, b); } return a; }
    function postfix() { let a = primary(); while (peek() && peek().t === "'" && !peek().ws) { const t = next(); a = { k: 'tr', a, s: a.s, e: t.e }; } return a; }
    function primary() {
      const t = next();
      if (!t) fail('incomplete', null);
      if (t.t === 'num') return { k: 'num', v: t.v, s: t.s, e: t.e };
      if (t.t === 'id') {
        const n = peek();
        if (n && n.t === '(' && !(inMat() && n.ws)) {
          next(); ctx.push('par');
          const args = [];
          if (peek() && peek().t !== ')') { args.push(orx()); while (peek() && peek().t === ',') { next(); args.push(orx()); } }
          const c = next(); ctx.pop();
          if (!c || c.t !== ')') fail('paren', c || n);
          return { k: 'call', f: t.v, args, s: t.s, e: c.e };
        }
        return { k: 'id', n: t.v, s: t.s, e: t.e };
      }
      if (t.t === '(') { if (peek() && peek().t === ')') fail('incomplete', peek()); ctx.push('par'); const a = orx(); const c = next(); ctx.pop(); if (!c || c.t !== ')') fail('paren', c || t); a.s = t.s; a.e = c.e; return a; }
      if (t.t === '[') {
        ctx.push(rowCtx());
        const rows = [[]];
        for (;;) {
          const n = peek();
          if (!n) { ctx.pop(); fail('bracket', t); }
          if (n.t === ']') { next(); break; }
          if (n.t === ';') { next(); rows.push([]); ctx[ctx.length - 1] = rowCtx(); continue; }
          if (n.t === ',') { next(); continue; }
          rows[rows.length - 1].push(orx());
          const n2 = peek();
          if (n2 && !(n2.t === ']' || n2.t === ';' || n2.t === ',' || n2.ws)) fail('unexpected', n2, tokTxt(n2));
        }
        ctx.pop();
        if (rows.length > 1 && rows[rows.length - 1].length === 0) rows.pop();
        return { k: 'mat', rows, s: t.s, e: T[p - 1].e };
      }
      fail('unexpected', t, tokTxt(t));
    }
    const a = orx();
    if (p < T.length && p && T[p - 1].t === 'id' && wordOf(T[p - 1].v) && T[p].t !== ')') fail(nameErr(T[p - 1].v), T[p - 1], T[p - 1].v);
    if (p < T.length && wordOf(T[p].v) === 'NOT') fail('wordnot', T[p], T[p].v);
    if (p < T.length) { const e2 = err('unexpected', T[p].s, T[p].e, tokTxt(T[p])); e2.extra = T[p]; throw e2; }
    return a;
  }

  /** Names used by an expression (not the constants pi, π, e; not the function names). */
  function idsOf(n, out) {
    out = out || new Set();
    if (!n) return out;
    if (n.k === 'id' && !(n.n in CONST)) out.add(n.n);
    if (n.a) idsOf(n.a, out);
    if (n.b) idsOf(n.b, out);
    if (n.args) n.args.forEach((x) => idsOf(x, out));
    if (n.rows) n.rows.forEach((r) => r.forEach((x) => idsOf(x, out)));
    return out;
  }

  // ---------------------------------------------------------------------------------------------------
  // Static evaluation, with dimensions and matrices
  // ---------------------------------------------------------------------------------------------------
  const mapM = (a, f) => ({ m: a.m.map((r) => r.map(f)), r: a.r, c: a.c });
  const B01 = (x) => ({ s: x ? 1 : 0, d: D0 });
  function binop(op, a, b, n, warn) {
    if (!a.m && !b.m) {
      switch (op) {
        case '+': case '-':
          if (!dimEq(a.d, b.d) && a.s !== 0 && b.s !== 0) warn('dimsum', n, a.d, b.d, op);
          return { s: op === '+' ? a.s + b.s : a.s - b.s, d: a.s === 0 && !isDimless(b.d) ? b.d : a.d };
        case '*': return { s: a.s * b.s, d: a.d.map((x, i) => x + b.d[i]) };
        case '/': if (b.s === 0) throw err('div0', n.s, n.e); return { s: a.s / b.s, d: a.d.map((x, i) => x - b.d[i]) };
        case '^': if (!isDimless(b.d)) warn('dimexp', n); return { s: Math.pow(a.s, b.s), d: a.d.map((x) => x * b.s) };
        case '<': return B01(a.s < b.s); case '>': return B01(a.s > b.s);
        case '<=': return B01(a.s <= b.s); case '>=': return B01(a.s >= b.s);
        case '==': return B01(a.s === b.s); case '!=': return B01(a.s !== b.s);
        case '&&': return B01(a.s !== 0 && b.s !== 0); case '||': return B01(a.s !== 0 || b.s !== 0);
        case 'xor': return B01((a.s !== 0) !== (b.s !== 0));
      }
    }
    if (op === '*') {
      if (a.m && b.m) {
        if (a.c !== b.r) throw err('matmul', n.s, n.e, a.r, a.c, b.r, b.c);
        return { m: a.m.map((row) => b.m[0].map((_, j) => row.reduce((s, x, k) => s + x * b.m[k][j], 0))), r: a.r, c: b.c };
      }
      return a.m ? mapM(a, (x) => x * b.s) : mapM(b, (x) => a.s * x);
    }
    if (op === '/' && a.m && !b.m) return mapM(a, (x) => x / b.s);
    if (op === '+' || op === '-') {
      const f = op === '+' ? (x, y) => x + y : (x, y) => x - y;
      if (a.m && b.m) {
        if (a.r !== b.r || a.c !== b.c) throw err('matsize', n.s, n.e, a.r, a.c, b.r, b.c);
        return { m: a.m.map((r, i) => r.map((x, j) => f(x, b.m[i][j]))), r: a.r, c: a.c };
      }
      return a.m ? mapM(a, (x) => f(x, b.s)) : mapM(b, (x) => f(a.s, x));
    }
    throw err('matop', n.s, n.e, op);
  }
  /** get(name, node) returns a value or throws; warn(code, node, ...args) records a dimension warning. */
  function evalStatic(n, get, warn) {
    warn = warn || (() => {});
    switch (n.k) {
      case 'num': return { s: n.v, d: D0 };
      case 'id': return n.n in CONST ? { s: CONST[n.n], d: D0 } : softly(n.n, () => get(n.n, n), (v) => ({ s: v, d: D0 }));
      case 'neg': { const a = evalStatic(n.a, get, warn); return a.m ? mapM(a, (x) => -x) : { s: -a.s, d: a.d }; }
      case 'not': { const a = evalStatic(n.a, get, warn); if (a.m) throw err('matop', n.s, n.e, '!'); return B01(a.s === 0); }
      case 'tr': { const a = evalStatic(n.a, get, warn); return a.m ? { m: a.m[0].map((_, j) => a.m.map((r) => r[j])), r: a.c, c: a.r } : a; }
      case 'bin': return binop(n.op, evalStatic(n.a, get, warn), evalStatic(n.b, get, warn), n, warn);
      case 'call': {
        const F = FN[n.f];
        if (!F) throw err(nameErr(n.f, 'fn'), n.s, n.s + n.f.length, n.f);
        if (n.args.length !== F[0]) throw err('arity', n.s, n.e, n.f, F[0]);
        const a = n.args.map((x) => evalStatic(x, get, warn));
        if (a.some((x) => x.m)) throw err('fnmat', n.s, n.e, n.f);
        let d = D0;
        if (F[2] === 'half') d = a[0].d.map((x) => x / 2);
        else if (F[2] === 'same') d = a[0].d;
        else if (F[2] === 'same2') { if (!dimEq(a[0].d, a[1].d)) warn('dimargs', n, n.f); d = n.f === 'atan2' ? D0 : a[0].d; }
        else if (F[2] === 'none' && !isDimless(a[0].d)) warn('dimfn', n, n.f, a[0].d);
        const v = F[1](...a.map((x) => x.s));
        if (!isFinite(v)) throw err('domain', n.s, n.e, n.f, a[0].s);
        return { s: v, d };
      }
      case 'mat': {
        const rows = n.rows.map((r) => r.map((x) => { const v = evalStatic(x, get, warn); if (v.m) throw err('matnest', x.s, x.e); return v.s; }));
        const c0 = rows[0].length;
        if (!c0) throw err('matempty', n.s, n.e);
        for (let i = 1; i < rows.length; i++) if (rows[i].length !== c0) throw err('matrow', n.s, n.e, c0, i + 1, rows[i].length);
        return { m: rows, r: rows.length, c: c0 };
      }
    }
    throw err('syntax', n.s, n.e);
  }

  // ---------------------------------------------------------------------------------------------------
  // Compilation to closures (scalars only)
  // ---------------------------------------------------------------------------------------------------
  // The derivative in time of an operation, by the rules of calculus and not by difference: a term that reads the same signal
  // twice, a large constant beside it or an argument next to the edge of its domain take nothing away from it.
  // Each rule: the partial derivative for each operand, given the values x and y of the operands and v of the result.
  const RULE = {
    neg: [() => -1], '+': [() => 1, () => 1], '-': [() => 1, () => -1], '*': [(x, y) => y, (x) => x], '/': [(x, y) => 1 / y, (x, y, v) => -v / y],
    '^': [(x, y) => y * Math.pow(x, y - 1), (x, y, v) => v * Math.log(x)],
    sqrt: [(x, y, v) => 0.5 / v], abs: [(x) => Math.sign(x)], exp: [(x, y, v) => v], log: [(x) => 1 / x], ln: [(x) => 1 / x], log10: [(x) => 1 / (x * Math.LN10)],
    sin: [(x) => Math.cos(x)], cos: [(x) => -Math.sin(x)], tan: [(x, y, v) => 1 + v * v], asin: [(x) => 1 / Math.sqrt(1 - x * x)], acos: [(x) => -1 / Math.sqrt(1 - x * x)],
    atan: [(x) => 1 / (1 + x * x)], atan2: [(x, y) => y / (x * x + y * y), (x, y) => -x / (x * x + y * y)],
    sinh: [(x) => Math.cosh(x)], cosh: [(x) => Math.sinh(x)], tanh: [(x, y, v) => 1 - v * v],
    min: [(x, y) => (x < y ? 1 : x > y ? 0 : 0.5), (x, y) => (x < y ? 0 : x > y ? 1 : 0.5)], max: [(x, y) => (x > y ? 1 : x < y ? 0 : 0.5), (x, y) => (x > y ? 0 : x < y ? 1 : 0.5)],
    mod: [() => 1, (x, y) => -Math.floor(x / y)], ramp: [(x) => (x > 0 ? 1 : x < 0 ? 0 : 0.5)],
  };
  /** The closure of the derivative of f, which does the operation op on `parts`; null when it is zero (a comparison, a
   *  sign, a floor are constant between their jumps). Throws { code: 'dernot' } when an operand has no derivative. */
  function derive(op, parts, f) {
    const R = RULE[op], D = parts.map((p) => { if (!p.dd) throw { code: 'dernot' }; return p.dd(); });
    if (!R || D.every((d) => !d)) return null;
    const [a, b] = parts, [da, db] = D, ra = R[0], rb = R[1];
    // (what does not move adds nothing, whatever its partial derivative: the root of a constant zero)
    return (c) => { const p = da ? da(c) : 0, q = db ? db(c) : 0; if (p === 0 && q === 0) return 0; const x = a(c), y = b ? b(c) : 0, v = f(c); return (p === 0 ? 0 : p * ra(x, y, v)) + (q === 0 ? 0 : q * rb(x, y, v)); };
  }
  /** The switching function of the steps at the whole numbers: sin(π·v), that changes sign there. On a whole number it has the
   *  sign of the side to which the function gives it (up: 1 for floor, −1 for ceil), where the rounding of π would say either. */
  const stair = (v, up) => { const n = Math.round(v); return v === n ? up * (n % 2 === 0 ? 1e-300 : -1e-300) : Math.sin(Math.PI * v); };
  /** resolve(name, node) -> a number (constant) or a function c => number; throws for an unknown name.
   *  hooks.zc(g): g is a closure whose sign change marks a corner or a jump of the expression.
   *  A closure has its range function, f.iv (js/ranges.js), when those given by resolve have theirs; and f.dd(), which
   *  makes the closure of its exact derivative in time (null: it is zero), when they have theirs. */
  function compile(n, resolve, hooks) {
    const zc = (hooks && hooks.zc) || (() => {}), { on, K } = BQ.ranges;
    const isK = (f) => f.k !== undefined;
    const fold = (f, parts, op) => { if (parts.every(isK)) return K(f()); on(f, op, parts); f.dd = () => derive(op, parts, f); return f; };
    function go(n) {
      switch (n.k) {
        case 'num': return K(n.v);
        case 'id': {
          if (n.n in CONST) return K(CONST[n.n]);
          const r = softly(n.n, () => resolve(n.n, n), (v) => v);
          return typeof r === 'number' ? K(r) : r;
        }
        case 'neg': { const a = go(n.a); return fold((c) => -a(c), [a], 'neg'); }
        case 'not': { const a = go(n.a); if (!isK(a)) zc((c) => (a(c) !== 0 ? 1 : -1)); return fold((c) => (a(c) === 0 ? 1 : 0), [a], 'not'); }
        case 'bin': {
          const a = go(n.a), b = go(n.b), P = [a, b];
          const kink = () => { if (!(isK(a) && isK(b))) zc(on((c) => a(c) - b(c), '-', P)); };
          switch (n.op) {
            case '+': return fold((c) => a(c) + b(c), P, n.op);
            case '-': return fold((c) => a(c) - b(c), P, n.op);
            case '*': return fold((c) => a(c) * b(c), P, n.op);
            case '/': return fold((c) => a(c) / b(c), P, n.op);
            case '^': return fold(isK(b) && b.k === 2 ? (c) => { const x = a(c); return x * x; } : (c) => Math.pow(a(c), b(c)), P, n.op);
            case '<': kink(); return fold((c) => (a(c) < b(c) ? 1 : 0), P, n.op);
            case '>': kink(); return fold((c) => (a(c) > b(c) ? 1 : 0), P, n.op);
            case '<=': kink(); return fold((c) => (a(c) <= b(c) ? 1 : 0), P, n.op);
            case '>=': kink(); return fold((c) => (a(c) >= b(c) ? 1 : 0), P, n.op);
            case '==': return fold((c) => (a(c) === b(c) ? 1 : 0), P, n.op);
            case '!=': return fold((c) => (a(c) !== b(c) ? 1 : 0), P, n.op);
            case '&&': return fold((c) => (a(c) !== 0 && b(c) !== 0 ? 1 : 0), P, n.op);
            case '||': return fold((c) => (a(c) !== 0 || b(c) !== 0 ? 1 : 0), P, n.op);
            case 'xor': return fold((c) => ((a(c) !== 0) !== (b(c) !== 0) ? 1 : 0), P, n.op);
          }
          break;
        }
        case 'call': {
          const F = FN[n.f];
          if (!F) throw err(nameErr(n.f, 'fn'), n.s, n.s + n.f.length, n.f);
          if (n.args.length !== F[0]) throw err('arity', n.s, n.e, n.f, F[0]);
          const A = n.args.map(go), f = F[1], a = A[0], b = A[1];
          if (!A.every(isK)) {
            const turn = (g) => on(() => 0, '*', [g, K(Math.PI)]);                // (π times it, for the ranges)
            if (F[3] === 'arg' || F[3] === 'first') zc(a);
            else if (F[3] === 'unit') zc(on((c) => 1 - Math.abs(a(c)), '-', [K(1), on(() => 0, 'abs', [a])]));
            else if (F[3] === 'diff') zc(on((c) => a(c) - b(c), '-', A));
            else if (F[3] === 'mod') zc(on((c) => stair(a(c) / b(c), 1), 'sin', [turn(on(() => 0, '/', A))]));
            else if (F[3] === 'int') zc(on((c) => stair(a(c), n.f === 'ceil' ? -1 : 1), 'sin', [turn(a)]));
            else if (F[3] === 'half') zc(on((c) => stair(a(c) + 0.5, 1), 'cos', [turn(a)]));
          }
          return fold(F[0] === 1 ? (c) => f(a(c)) : (c) => f(a(c), b(c)), A, n.f);
        }
        case 'tr': return go(n.a);
        case 'mat': throw err('matrun', n.s, n.e);
      }
      throw err('syntax', n.s, n.e);
    }
    return go(n);
  }

  BQ.expr = { parse, tokenize, evalStatic, compile, derive, idsOf, FN, CONST, SOFT, WORD, wordOf, nameErr, D0, IDC, RE_NAME, dimEq, isDimless, err, tokTxt };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
