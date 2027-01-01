/* What an expression of the time alone does over a whole interval of time, and not only at the points where somebody looks.
 *
 * An expression that reads nothing but t (a source given by a formula, « t > 2 » in a function) is known in advance: the
 * instants where it switches can be found before the simulation. Looked at on a grid, a pulse shorter than one cell is
 * not seen at all. Here each operation is computed on intervals instead: from a ≤ t ≤ b comes a range that holds
 * every value of the expression, and another that holds every value of its derivative. Where the range does not hold zero
 * nothing switches there, whatever happens between two points; where the derivative keeps its sign there is one
 * crossing at most, and the two ends say if there is one. Anything else is cut in two (interval branch and bound).
 *
 * The same is done during the run, over one step: a state is then known by the polynomial of the step, and a signal
 * computed from states and from the time has its range as well (js/engine.js). What a step has gone over without seeing it, a
 * short pulse or a crossing and its return, is found there.
 *
 * js/expr.js gives each closure it compiles its range function, f.iv(a, b) → [lowest, highest, lowest and highest
 * derivative], when all that it reads has one; the variable t gets TIME. The array returned belongs to the closure:
 * read it before calling again. Beside it (on(), below): f.deps, the signals read (-1: a state; none: the time alone), and
 * f.bend: it is more than a sum of states, each times a constant (only then can something short hide in it).
 * f.who(a, b): the signal that it is, as it stands, from a to b, whatever switches and limits are on the way (null: none). The
 * difference of a signal and itself is 0, which no range can tell: [0, 1] − [0, 1] is [−1, 1]. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const INF = Infinity, HPI = Math.PI / 2, TPI = 2 * Math.PI;
  let p0 = 0, p1 = 0;                                          // the last product of two ranges
  const m1 = (a, b) => (a === 0 || b === 0 ? 0 : a * b);      // (0·∞ is 0 here: the bound is never reached)
  const mul = (a, b, c, d) => { const q = m1(a, c), r = m1(a, d), s = m1(b, c), u = m1(b, d); p0 = Math.min(q, r, s, u); p1 = Math.max(q, r, s, u); };
  const set = (R, a, b, c, d) => {
    if (!(a <= b)) { a = -INF; b = INF; }                     // (no value there, as sqrt(−1): nothing is known)
    if (!(c <= d)) { c = -INF; d = INF; }
    R[0] = a; R[1] = b; R[2] = c; R[3] = d; return R;
  };
  const any = (R) => set(R, -INF, INF, -INF, INF);
  /** f(A), f increasing or decreasing over A, its derivative between k0 and k1 */
  const mono = (R, A, f, k0, k1) => { const u = f(A[0]), v = f(A[1]); mul(Math.min(k0, k1), Math.max(k0, k1), A[2], A[3]); return set(R, Math.min(u, v), Math.max(u, v), p0, p1); };
  const S = [0, 0];
  const sinOn = (a, b) => {
    if (!(b - a < TPI)) { S[0] = -1; S[1] = 1; return; }
    const u = Math.sin(a), v = Math.sin(b), has = (c) => Math.ceil((a - c) / TPI) * TPI + c <= b;
    S[0] = has(-HPI) ? -1 : Math.min(u, v); S[1] = has(HPI) ? 1 : Math.max(u, v);
  };
  /** a function that is constant but for its jumps */
  const stairs = (R, A, f, lo, hi) => { const u = f(A[0]), v = f(A[1]); return u === v ? set(R, u, u, 0, 0) : set(R, lo == null ? Math.min(u, v) : lo, hi == null ? Math.max(u, v) : hi, -INF, INF); };
  const truth = (A) => (A[0] > 0 || A[1] < 0 ? 1 : A[0] === 0 && A[1] === 0 ? 0 : -1);          // (−1: it depends)
  const bool = (R, v) => (v < 0 ? set(R, 0, 1, -INF, INF) : set(R, v, v, 0, 0));
  const cmp = (lt, le) => (R, A, B) => bool(R, lt(A, B) ? 1 : le(A, B) ? 0 : -1);
  const div = (R, A, B) => {
    if (!(B[0] > 0 || B[1] < 0)) return any(R);
    mul(A[0], A[1], 1 / B[1], 1 / B[0]); const lo = p0, hi = p1;
    mul(lo, hi, B[2], B[3]); const a = A[2] - p1, b = A[3] - p0;            // (a/b)' = (a' − (a/b)·b')/b
    mul(a, b, 1 / B[1], 1 / B[0]);
    return set(R, lo, hi, p0, p1);
  };
  const powK = (R, A, n) => {
    if (n === 0) return set(R, 1, 1, 0, 0);
    if (n === 1) return set(R, A[0], A[1], A[2], A[3]);
    let a = A[0]; const b = A[1];
    if (!Number.isInteger(n)) { if (b < 0) return any(R); a = Math.max(a, 0); }
    if (n < 0 && a <= 0 && b >= 0) return any(R);
    const f = (x) => Math.pow(x, n), d = (x) => n * Math.pow(x, n - 1), u = f(a), v = f(b), in0 = a < 0 && b > 0;
    let k0 = Math.min(d(a), d(b)), k1 = Math.max(d(a), d(b));
    if (in0 && n % 2 !== 0) k0 = Math.min(k0, 0);               // (x³ has its smallest slope inside)
    mul(k0, k1, A[2], A[3]);
    return set(R, in0 && n % 2 === 0 ? 0 : Math.min(u, v), Math.max(u, v), p0, p1);
  };
  const OPS = {
    neg: (R, A) => set(R, -A[1], -A[0], -A[3], -A[2]),
    not: (R, A) => { const a = truth(A); return bool(R, a < 0 ? -1 : 1 - a); },
    '+': (R, A, B) => set(R, A[0] + B[0], A[1] + B[1], A[2] + B[2], A[3] + B[3]),
    '-': (R, A, B) => set(R, A[0] - B[1], A[1] - B[0], A[2] - B[3], A[3] - B[2]),
    '*': (R, A, B) => { mul(A[0], A[1], B[2], B[3]); const a = p0, b = p1; mul(A[2], A[3], B[0], B[1]); const c = a + p0, d = b + p1; mul(A[0], A[1], B[0], B[1]); return set(R, p0, p1, c, d); },
    '/': div,
    '^': (R, A, B) => {
      if (B[0] === B[1] && B[2] === 0 && B[3] === 0) return powK(R, A, B[0]);
      if (!(A[0] > 0)) return any(R);
      mul(Math.log(A[0]), Math.log(A[1]), B[0], B[1]); const lo = Math.exp(p0), hi = Math.exp(p1);          // a^b = e^(b·ln a)
      mul(Math.log(A[0]), Math.log(A[1]), B[2], B[3]); const a = p0, b = p1;
      mul(A[2], A[3], 1 / A[1], 1 / A[0]); mul(p0, p1, B[0], B[1]); mul(a + p0, b + p1, lo, hi);
      return set(R, lo, hi, p0, p1);
    },
    '<': cmp((a, b) => a[1] < b[0], (a, b) => a[0] >= b[1]), '>': cmp((a, b) => a[0] > b[1], (a, b) => a[1] <= b[0]),
    '<=': cmp((a, b) => a[1] <= b[0], (a, b) => a[0] > b[1]), '>=': cmp((a, b) => a[0] >= b[1], (a, b) => a[1] < b[0]),
    '==': (R, A, B) => bool(R, A[0] === A[1] && B[0] === B[1] && A[0] === B[0] ? 1 : A[1] < B[0] || A[0] > B[1] ? 0 : -1),
    '!=': (R, A, B) => bool(R, A[0] === A[1] && B[0] === B[1] && A[0] === B[0] ? 0 : A[1] < B[0] || A[0] > B[1] ? 1 : -1),
    '&&': (R, A, B) => { const a = truth(A), b = truth(B); return bool(R, a === 0 || b === 0 ? 0 : a < 0 || b < 0 ? -1 : 1); },
    '||': (R, A, B) => { const a = truth(A), b = truth(B); return bool(R, a === 1 || b === 1 ? 1 : a < 0 || b < 0 ? -1 : 0); },
    xor: (R, A, B) => { const a = truth(A), b = truth(B); return bool(R, a < 0 || b < 0 ? -1 : a !== b ? 1 : 0); },
    sqrt: (R, A) => powK(R, A, 0.5),
    abs: (R, A) => (A[0] >= 0 ? set(R, A[0], A[1], A[2], A[3]) : A[1] <= 0 ? set(R, -A[1], -A[0], -A[3], -A[2]) : set(R, 0, Math.max(-A[0], A[1]), Math.min(A[2], -A[3]), Math.max(A[3], -A[2]))),
    exp: (R, A) => mono(R, A, Math.exp, Math.exp(A[0]), Math.exp(A[1])),
    log: (R, A) => (A[0] > 0 ? mono(R, A, Math.log, 1 / A[0], 1 / A[1]) : any(R)),
    log10: (R, A) => (A[0] > 0 ? mono(R, A, Math.log10, 1 / (A[0] * Math.LN10), 1 / (A[1] * Math.LN10)) : any(R)),
    sin: (R, A) => { sinOn(A[0] + HPI, A[1] + HPI); mul(S[0], S[1], A[2], A[3]); const a = p0, b = p1; sinOn(A[0], A[1]); return set(R, S[0], S[1], a, b); },
    cos: (R, A) => { sinOn(A[0], A[1]); mul(-S[1], -S[0], A[2], A[3]); const a = p0, b = p1; sinOn(A[0] + HPI, A[1] + HPI); return set(R, S[0], S[1], a, b); },
    tan: (R, A) => {
      if (!(A[1] - A[0] < Math.PI) || Math.ceil((A[0] - HPI) / Math.PI) * Math.PI + HPI <= A[1]) return any(R);      // (it goes through infinity)
      const u = Math.tan(A[0]), v = Math.tan(A[1]), k = (x) => 1 + x * x;
      return mono(R, A, Math.tan, u < 0 && v > 0 ? 1 : Math.min(k(u), k(v)), Math.max(k(u), k(v)));
    },
    asin: (R, A) => mono(R, A, Math.asin, 1, INF), acos: (R, A) => mono(R, A, Math.acos, -INF, -1),
    atan: (R, A) => { const k = (x) => 1 / (1 + x * x), u = k(A[0]), v = k(A[1]); return mono(R, A, Math.atan, Math.min(u, v), A[0] < 0 && A[1] > 0 ? 1 : Math.max(u, v)); },
    atan2: (R, A, B) => {
      const a0 = A[0], a1 = A[1], b0 = B[0], b1 = B[1];
      if (a0 === a1 && b0 === b1 && !A[2] && !A[3] && !B[2] && !B[3]) return set(R, Math.atan2(a0, b0), Math.atan2(a0, b0), 0, 0);
      if (!(b0 > 0 || a0 > 0 || a1 < 0)) return set(R, -Math.PI, Math.PI, -INF, INF);        // (the origin may be in it, or the jump from π to −π)
      const q = [Math.atan2(a0, b0), Math.atan2(a0, b1), Math.atan2(a1, b0), Math.atan2(a1, b1)], lo = Math.min(...q), hi = Math.max(...q);
      mul(b0, b1, A[2], A[3]); const c = p0, d = p1; mul(a0, a1, B[2], B[3]); const e = c - p1, f = d - p0;             // (b·a' − a·b')/(a² + b²)
      const sq = (x, y) => (x <= 0 && y >= 0 ? 0 : Math.min(x * x, y * y)), n = sq(a0, a1) + sq(b0, b1), N = Math.max(a0 * a0, a1 * a1) + Math.max(b0 * b0, b1 * b1);
      mul(e, f, 1 / N, 1 / n); return set(R, lo, hi, p0, p1);
    },
    sinh: (R, A) => { const u = Math.cosh(A[0]), v = Math.cosh(A[1]); return mono(R, A, Math.sinh, A[0] < 0 && A[1] > 0 ? 1 : Math.min(u, v), Math.max(u, v)); },
    cosh: (R, A) => { const u = Math.cosh(A[0]), v = Math.cosh(A[1]); mul(Math.sinh(A[0]), Math.sinh(A[1]), A[2], A[3]); return set(R, A[0] < 0 && A[1] > 0 ? 1 : Math.min(u, v), Math.max(u, v), p0, p1); },
    tanh: (R, A) => { const k = (x) => { const q = Math.tanh(x); return 1 - q * q; }, u = k(A[0]), v = k(A[1]); return mono(R, A, Math.tanh, Math.min(u, v), A[0] < 0 && A[1] > 0 ? 1 : Math.max(u, v)); },
    sign: (R, A) => stairs(R, A, Math.sign), step: (R, A) => stairs(R, A, (x) => (x >= 0 ? 1 : 0)),
    floor: (R, A) => stairs(R, A, Math.floor), ceil: (R, A) => stairs(R, A, Math.ceil), round: (R, A) => stairs(R, A, Math.round),
    ramp: (R, A) => (A[0] > 0 ? set(R, A[0], A[1], A[2], A[3]) : A[1] <= 0 ? set(R, 0, 0, 0, 0) : set(R, 0, A[1], Math.min(0, A[2]), Math.max(0, A[3]))),
    min: (R, A, B) => (A[1] < B[0] ? set(R, A[0], A[1], A[2], A[3]) : B[1] < A[0] ? set(R, B[0], B[1], B[2], B[3]) : set(R, Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.min(A[2], B[2]), Math.max(A[3], B[3]))),
    max: (R, A, B) => (A[0] > B[1] ? set(R, A[0], A[1], A[2], A[3]) : B[0] > A[1] ? set(R, B[0], B[1], B[2], B[3]) : set(R, Math.max(A[0], B[0]), Math.max(A[1], B[1]), Math.min(A[2], B[2]), Math.max(A[3], B[3]))),
    mod: (R, A, B) => {
      const b = B[0];
      if (!(b === B[1] && b > 0)) return any(R);
      const k = Math.floor(A[0] / b);
      return k === Math.floor(A[1] / b) ? set(R, A[0] - k * b, A[1] - k * b, A[2], A[3]) : set(R, 0, b, -INF, INF);
    },
  };
  OPS.ln = OPS.log;
  /** The range function of an operation (an operator or a function of js/expr.js) on expressions that have theirs. */
  function make(op, parts) {
    const F = typeof op === 'function' ? op : OPS[op], R = new Float64Array(4), [a, b] = parts;
    if (!F) return undefined;
    // (the two operands may share an array: u·u)
    if (!b) return (t0, t1) => F(R, a(t0, t1));
    const A = new Float64Array(4);
    return (t0, t1) => { A.set(a(t0, t1)); return F(R, A, b(t0, t1)); };
  }
  const whoOf = (p, a, b) => (p.who ? p.who(a, b) : null);
  /** What a comparison of a signal with itself gives. */
  const SAME = { '-': 0, '>': 0, '<': 0, '!=': 0, '>=': 1, '<=': 1, '==': 1 };
  /** f, a closure that does the operation op on `parts` (closures too), with its range function and what it reads. */
  function on(f, op, parts) {
    let ok = true, line = op === '+' || op === '-' || op === 'neg' || (op === '*' && parts.some((p) => p.k !== undefined)) || (op === '/' && parts[1].k !== undefined);
    for (const p of parts) { if (!p.iv) ok = false; if (p.bend) line = false; if (p.deps) f.deps = f.deps ? new Set([...f.deps, ...p.deps]) : p.deps; }
    if (!line) f.bend = true;
    if (ok) f.iv = make(op, parts.map((p) => p.iv));
    const [p, q] = parts;
    if (ok && SAME[op] !== undefined && p.who && q && q.who) {
      const iv = f.iv, v = constant(SAME[op])();
      f.iv = (a, b) => { const R = iv(a, b); if (R[0] === R[1] || R[0] > 0 || R[1] < 0) return R; const w = p.who(a, b); return w != null && w === q.who(a, b) ? v : R; };
    }
    if (ok && (op === 'abs' || op === 'ramp') && p.who) f.who = (a, b) => (p.iv(a, b)[0] >= 0 ? p.who(a, b) : null);
    // (the smaller of two, the larger: one of them as it stands, where they do not cross)
    if (ok && (op === 'min' || op === 'max') && q && (p.who || q.who)) f.who = (a, b) => {
      const A = p.iv(a, b), a0 = A[0], a1 = A[1], B = q.iv(a, b), s = op === 'min' ? 1 : -1;
      if (s > 0 ? a1 <= B[0] : a0 >= B[1]) return whoOf(p, a, b);
      if (s > 0 ? B[1] <= a0 : B[0] >= a1) return whoOf(q, a, b);
      const w = whoOf(p, a, b); return w === whoOf(q, a, b) ? w : null;
    };
    return f;
  }
  /** The constant v, as a closure. */
  const K = (v) => { const f = () => v; f.k = v; f.iv = constant(v); f.dd = () => null; return f; };
  /** One of several closures, L[which(c)]: R0(a, b) gives the numbers of those that may be the one from a to b. */
  function pick(f, L, may, deps) {
    const R = new Float64Array(4);
    for (const p of L.concat(deps || [])) if (p.deps) f.deps = f.deps ? new Set([...f.deps, ...p.deps]) : p.deps;
    f.bend = true;
    if (L.every((p) => p.iv)) f.iv = (a, b) => {
      const W = may(a, b);
      if (W.length === 1) { R.set(L[W[0]].iv(a, b)); return R; }
      let lo = INF, hi = -INF;
      for (const k of W) { const q = L[k].iv(a, b); if (!(q[0] >= lo)) lo = q[0]; if (!(q[1] <= hi)) hi = q[1]; }
      return set(R, lo, hi, -INF, INF);
    };
    if (f.iv && L.some((p) => p.who)) f.who = (a, b) => { const W = may(a, b), w = whoOf(L[W[0]], a, b); return W.every((k) => whoOf(L[k], a, b) === w) ? w : null; };
    return f;
  }
  const constant = (v) => { const R = Float64Array.of(v, v, 0, 0); return () => R; };
  const TIME = () => { const R = new Float64Array(4); return (t0, t1) => { R[0] = t0; R[1] = t1; R[2] = R[3] = 1; return R; }; };

  const sgn = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
  /** The instant written as short as it can be without leaving its last digits: 0.5001 and not 0.50009999999999999. */
  const short = (t) => { for (let p = 1; p < 16; p++) { const q = +t.toPrecision(p); if (Math.abs(q - t) <= 4.5e-16 * Math.abs(t)) return q; } return t; };
  /** The instants in ]0, T] where f(t) changes sign (or reaches zero). iv: its range function (without one, it is looked at on a grid).
   *  → { t, sure, many }. sure: nothing longer than T·10⁻¹² was missed. It is false when the work it would take to
   *  prove it is out of proportion (a formula written so that nothing can be concluded from it): what was left is
   *  looked at on a grid. many: there are more than `max` of them, the list is cut. */
  function roots(f, iv, T, o) {
    const tEnd = T, max = (o && o.max) || 20000, wmin = ((o && o.width) || 1e-12) * T, out = [], near = 1e-12 * Math.max(T, 1e-300);
    T *= 1 + 1e-9;                                            // (what happens at the very end is an event too: it is looked at from both sides)
    let work = (o && o.work) || 20000, a = 0, last = sgn(f(0)), lastT = 0, sure = !!iv;
    const reach = (b) => {
      const s = sgn(f(b));
      if (last && s !== last) {
        let lo = lastT, hi = b;
        for (let k = 0; k < 1100; k++) { const mid = lo + (hi - lo) / 2; if (!(mid > lo && mid < hi)) break; if (sgn(f(mid)) === last) lo = mid; else hi = mid; }
        let te = short(hi); if (Math.abs(te - tEnd) <= near) te = tEnd;
        if (te > near && te <= tEnd && !(out.length && te - out[out.length - 1] <= near)) { out.push(te); work += 30; }
      }
      if (s) { last = s; lastT = b; }
      a = b;
    };
    if (iv) {
      const todo = [T];
      while (todo.length && out.length <= max) {
        const b = todo[todo.length - 1], w = b - a, R = iv(a, b);
        let one = R[0] > 0 || R[1] < 0 || R[2] >= 0 || R[3] <= 0 || w <= wmin;
        if (!one) { const k = Math.max(-R[2], R[3]); one = k < INF && Math.abs(f(a + w / 2)) > k * w / 2 * (1 + 1e-9); }      // (too far from zero to get there)
        if (one) { reach(b); todo.pop(); continue; }
        if (--work < 0) { sure = false; break; }
        todo.push(a + w / 2);
      }
    }
    if (!sure) { const t0 = a, N = Math.max(50, Math.ceil(4000 * (T - t0) / T)); for (let i = 1; i <= N && out.length <= max; i++) reach(i === N ? T : t0 + (T - t0) * i / N); }
    return { t: out.slice(0, max), sure, many: out.length > max };
  }
  /** The first of the sorted instants ts that is after t (Infinity: none). */
  function after(ts, t) { let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] > t) hi = m; else lo = m + 1; } return lo < ts.length ? ts[lo] : INF; }

  BQ.ranges = { make, on, K, pick, truth, constant, TIME, roots, after, INF4: [-INF, INF, -INF, INF] };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
