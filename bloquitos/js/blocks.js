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
  const E = BQ.expr;
  const TWO_PI = 2 * Math.PI;
  const firstAfter = (a, T, t) => (t < a - 1e-12 * Math.max(1, Math.abs(a)) ? a : a + (Math.floor((t - a) / T + 1e-9) + 1) * T);

  // ---------------------------------------------------------------------------------------------------
  // Sources
  // ---------------------------------------------------------------------------------------------------
  const SRC_KINDS = ['echelon', 'constante', 'rampe', 'sinus', 'creneau', 'trapeze', 'impulsion', 'formule'];
  const SRC_DEF = {
    echelon: { t0: '1', before: '0', after: '1' },
    rampe: { t0: '1', v0: '0', slope: '1' },
    sinus: { A: '1', f: '1', T: '1', mode: 'f', phi: '0', off: '0', t0: '0', one: false },
    creneau: { low: '0', high: '1', T: '2', r: '50', t0: '1', one: false },
    trapeze: { low: '0', high: '1', t0: '1', tr: '0.5', pw: '1', tf: '0.5', T: '4', one: false },
    impulsion: { H: '1', t0: '1', d: '0.5' },
    constante: { C: '1' },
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
      case 'rampe': return { f: (t) => (t >= P.t0 ? P.v0 + P.slope * (t - P.t0) : P.v0), next: (t) => (t < P.t0 ? P.t0 : Infinity) };
      case 'sinus': {
        const T = P.per, w = TWO_PI / T, ph = P.phi * Math.PI / 180, t1 = P.t0 + T;
        if (!(T > 0)) return { err: ['period', []] };
        return { f: (t) => (t < P.t0 || (one && t >= t1) ? P.off : P.off + P.A * Math.sin(w * (t - P.t0) + ph)), next: (t) => (t < P.t0 ? P.t0 : one && t < t1 ? t1 : Infinity) };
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
          next: (t) => {
            const offs = [0, tr, tr + pw, sp];
            if (one) { for (const o of offs) if (t < t0 + o) return t0 + o; return Infinity; }
            return Math.min(...offs.map((o) => firstAfter(t0 + o, T, t)));
          },
        };
      }
      case 'impulsion': return { f: (t) => (t >= P.t0 && t < P.t0 + P.d ? P.H : 0), next: (t) => (t < P.t0 ? P.t0 : t < P.t0 + P.d ? P.t0 + P.d : Infinity) };
      case 'constante': return { f: () => P.C, next: () => Infinity };
    }
    return { err: ['syntax', []] };
  }
  /** Times in ]0, tEnd[ where a function of t alone switches (its switching functions g change sign). */
  function scanEvents(gs, tEnd) {
    const out = [], N = 4000, c = { t: 0 };
    for (const g of gs) {
      c.t = 0;
      let prev = g(c);
      for (let i = 1; i <= N; i++) {
        const t = tEnd * i / N;
        c.t = t;
        const v = g(c);
        if ((prev < 0 && v >= 0) || (prev > 0 && v <= 0) || (prev === 0 && v !== 0 && i === 1)) {
          let a = tEnd * (i - 1) / N, b = t;
          const sa = prev < 0 ? -1 : 1;
          for (let k = 0; k < 50; k++) { const mid = (a + b) / 2; c.t = mid; const vm = g(c); if (vm !== 0 && (vm < 0 ? -1 : 1) === sa) a = mid; else b = mid; }
          const te = +b.toPrecision(13);
          if (te > 1e-12 && te < tEnd && !out.some((x) => Math.abs(x - te) < 1e-9 * Math.max(1, tEnd))) out.push(te);
        }
        if (v !== 0) prev = v;
      }
    }
    return out.sort((a, b) => a - b);
  }
  function srcSim(b, cx) {
    const kind = b.p.kind, o = cx.outp(0), y = cx.y;
    if (kind === 'formule') {
      const gs = [];
      const f = cx.fn(b.p.fx, { t: (c) => c.t }, 'fx', (g) => gs.push(g));
      const times = scanEvents(gs, cx.tEnd);
      cx.tev((t) => { for (const te of times) if (te > t) return te; return Infinity; });
      return { out: (c) => { y[o] = f(c); } };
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
    const f = sh.f;
    return { out: (c) => { y[o] = f(c.t); } };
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
  const PREC = { '||': 1, '&&': 2, '+': 4, '-': 4, '*': 5, '/': 5, '^': 7 };
  const precOf = (n) => (n.k === 'bin' ? PREC[n.op] || 3 : n.k === 'neg' || n.k === 'not' ? 6 : isN(n) && n.v < 0 ? 6 : 9);
  /** An expression tree written back as text. sp: spaces around + and − (an equation); without, it can stand
   *  as one element of a matrix, where a space starts the next element. */
  function exprText(n, sp) {
    const w = (x, min, strict) => { const q = exprText(x, sp), pr = precOf(x); return pr < min || (strict && pr === min) ? '(' + exprText(x, true) + ')' : q; };
    switch (n.k) {
      case 'num': return String(+(+n.v).toPrecision(12));
      case 'id': return n.n;
      case 'neg': return '-' + w(n.a, 5);
      case 'not': return '!' + w(n.a, 6);
      case 'tr': return w(n.a, 9) + "'";
      case 'call': return n.f + '(' + n.args.map((x) => exprText(x, true)).join(', ') + ')';
      case 'bin': { const pr = precOf(n), o = n.op, tight = o === '*' || o === '/' || o === '^' || (!sp && (o === '+' || o === '-')); return w(n.a, pr, o === '^') + (tight ? o : ' ' + o + ' ') + w(n.b, o === '^' ? 6 : pr, o === '-' || o === '/'); }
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
  const matText = (M) => '[' + M.map((r) => r.map(elemText).join(' ')).join('; ') + ']';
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
  function ssSim(b, cx) {
    const y = cx.y;
    if (b.p.mode === 'lin') {
      const R = ssLin(b.p.lin, cx.vals);
      if (R.errs.length) { const e = R.errs[0]; cx.err(e.code, e.args, 'lin', e); return { out: () => {} }; }
      const { A, B, C, D, n } = R, m = R.nin, p = R.nout;
      const xi = R.x0.map((v, i) => cx.state(v, 'x' + (i + 1)));
      const ins = Array.from({ length: m }, (_, j) => cx.inp(j)), outs = Array.from({ length: p }, (_, k) => cx.outp(k));
      const hid = xi.map((_, i) => cx.hidden('x' + (i + 1), ''));
      const direct = D.some((r) => r.some((v) => v !== 0));
      return {
        direct,
        out: (c) => {
          for (let i = 0; i < n; i++) y[hid[i]] = c.x[xi[i]];
          for (let k = 0; k < p; k++) { let s = 0; for (let i = 0; i < n; i++) s += C[k][i] * c.x[xi[i]]; if (direct) for (let j = 0; j < m; j++) s += D[k][j] * y[ins[j]]; y[outs[k]] = s; }
        },
        der: (c, dx) => { for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += A[i][j] * c.x[xi[j]]; for (let j = 0; j < m; j++) s += B[i][j] * y[ins[j]]; dx[xi[i]] = s; } },
      };
    }
    const R = ssOf(b);
    if (R.errs.length) { const e = R.errs[0]; cx.err(e.code, e.args, 'nl', e); return { out: () => {} }; }
    const xi = new Map(), vars = { t: (c) => c.t };
    const fail = (code, args, line, ex) => { cx.err(code, args, 'nl', { line, s: ex && ex.s, e: ex && ex.e }); };
    for (const S of R.states) {
      let x0 = 0;
      if (S.x0 != null) { const r = BQ.params.evalExpr(S.x0, cx.vals); if (r.err) fail(r.err.code, r.err.args, S.x0line); else if (r.v.m) fail('needscalar', [], S.x0line); else x0 = r.v.s; }
      const i = cx.state(x0, S.name);
      xi.set(S.name, i);
      vars[S.name] = (c) => c.x[i];
    }
    R.inputs.forEach((n, j) => { const k = cx.inp(j); vars[n] = () => y[k]; });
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
          if (!v) throw { code: 'undef', args: [name], s: node.s, e: node.e };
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
    return {
      direct,
      out: (c) => { for (const [h, i] of hid) y[h] = c.x[i]; for (const [o, f] of outs) y[o] = f(c); },
      der: (c, dx) => { for (let i = 0; i < eqs.length; i++) dx[idx[i]] = eqs[i](c); },
    };
  }

  // ---------------------------------------------------------------------------------------------------
  // Table 1D
  // ---------------------------------------------------------------------------------------------------
  function tablePoints(b, vals) {
    const r = BQ.params.evalExpr('[' + b.p.pts + ']', vals);
    if (r.err) return { err: r.err };
    const M = r.v.m ? r.v : null;
    if (!M || M.c !== 2 || M.r < 2) return { err: { code: 'tablefmt', args: [] } };
    const pts = M.m.map((x) => [x[0], x[1]]).sort((a, b) => a[0] - b[0]);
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
  const DEFS = {
    src: { fam: 'src', p: { kind: 'echelon' }, nin: zero, nout: one, sim: srcSim },
    sum: {
      fam: 'ops', p: { signs: '+-', shape: 'cercle' }, nin: (b) => Math.max(1, b.p.signs.length), nout: one,
      sim: (b, cx) => {
        const n = b.p.signs.length, y = cx.y, o = cx.outp(0), idx = [], sg = [];
        for (let i = 0; i < n; i++) { idx.push(cx.inp(i)); sg.push(b.p.signs[i] === '-' ? -1 : 1); }
        return { direct: true, out: () => { let s = 0; for (let i = 0; i < n; i++) s += sg[i] * y[idx[i]]; y[o] = s; } };
      },
    },
    gain: { fam: 'ops', p: { k: '1' }, nin: one, nout: one, sim: (b, cx) => { const k = cx.P('k'), i = cx.inp(0), o = cx.outp(0), y = cx.y; return { direct: true, out: () => { y[o] = k * y[i]; } }; } },
    prod: { fam: 'ops', p: {}, nin: () => 2, nout: one, sim: (b, cx) => { const a = cx.inp(0), c2 = cx.inp(1), o = cx.outp(0), y = cx.y; return { direct: true, out: () => { y[o] = y[a] * y[c2]; } }; } },
    div: { fam: 'ops', p: {}, nin: () => 2, nout: one, ins: () => ['×', '÷'], sim: (b, cx) => { const a = cx.inp(0), c2 = cx.inp(1), o = cx.outp(0), y = cx.y; return { direct: true, out: () => { y[o] = y[a] / y[c2]; } }; } },
    fn: {
      fam: 'ops', p: { f: 'sin(u)', n: '1' }, nin: (b) => Math.max(1, Math.min(4, +b.p.n || 1)), nout: one,
      ins: (b) => (+b.p.n > 1 ? Array.from({ length: +b.p.n }, (_, i) => 'u' + (i + 1)) : ['']),
      sim: (b, cx) => {
        const n = Math.max(1, Math.min(4, +b.p.n || 1)), y = cx.y, o = cx.outp(0), vars = { t: (c) => c.t };
        for (let i = 0; i < n; i++) { const k = cx.inp(i); vars['u' + (i + 1)] = () => y[k]; if (i === 0) vars.u = vars.u1; }
        const f = cx.fn(b.p.f, vars, 'f');
        return { direct: true, out: (c) => { y[o] = f(c); } };
      },
    },
    seuil: {
      fam: 'ops', p: { s: '0', op: '>' }, nin: one, nout: one,
      sim: (b, cx) => { const s = cx.P('s'), i = cx.inp(0), o = cx.outp(0), y = cx.y, gt = b.p.op !== '<'; cx.zc(() => y[i] - s); return { direct: true, out: () => { y[o] = (gt ? y[i] > s : y[i] < s) ? 1 : 0; } }; },
    },
    commut: {
      fam: 'ops', p: { s: '0.5' }, nin: () => 3, nout: one, ins: () => ['1', 'c', '0'],
      sim: (b, cx) => { const s = cx.P('s'), a = cx.inp(0), cc = cx.inp(1), d = cx.inp(2), o = cx.outp(0), y = cx.y; cx.zc(() => y[cc] - s); return { direct: true, out: () => { y[o] = y[cc] > s ? y[a] : y[d]; } }; },
    },
    integ: {
      fam: 'cont', p: { x0: '0', lim: false, lo: '0', hi: '1', reset: false, rv: '0' }, nin: (b) => (b.p.reset ? 2 : 1), nout: one, ins: (b) => (b.p.reset ? ['', '↺'] : ['']),
      sim: (b, cx) => {
        const y = cx.y, u = cx.inp(0), o = cx.outp(0);
        let x0 = cx.P('x0'), lo = -Infinity, hi = Infinity;
        if (b.p.lim) { lo = cx.P('lo'); hi = cx.P('hi'); if (!(lo < hi)) cx.err('order', [], 'lo'); x0 = Math.min(hi, Math.max(lo, x0)); }
        const xi = cx.state(x0, b.name || ''), di = b.p.lim ? cx.disc(0) : -1;
        cx.integ(xi);
        if (b.p.lim) {
          cx.zc((c) => (c.d[di] === 0 ? c.x[xi] - hi : -1), 1, (c) => { c.d[di] = 1; c.x[xi] = hi; });
          cx.zc((c) => (c.d[di] === 0 ? lo - c.x[xi] : -1), 1, (c) => { c.d[di] = -1; c.x[xi] = lo; });
          cx.zc((c) => (c.d[di] === 1 ? -y[u] : c.d[di] === -1 ? y[u] : -1), 1, (c) => { c.d[di] = 0; });
        }
        if (b.p.reset) {
          const tr = cx.inp(1), rv = cx.fn(b.p.rv, { x: (c) => c.x[xi], t: (c) => c.t }, 'rv');
          cx.zc(() => y[tr], 1, (c) => { c.x[xi] = rv(c); if (di >= 0) c.d[di] = 0; });
        }
        return {
          out: (c) => { y[o] = c.x[xi]; },
          der: (c, dx) => { dx[xi] = di >= 0 && c.d[di] !== 0 ? 0 : y[u]; },
          init: b.p.lim ? (c) => { if (c.x[xi] >= hi && y[u] > 0) c.d[di] = 1; else if (c.x[xi] <= lo && y[u] < 0) c.d[di] = -1; } : null,
        };
      },
    },
    ss: {
      fam: 'cont', p: { mode: 'nl', in: 'u', out: 'x', nl: "x' = v\nv' = (u - c*v - k*x)/m\nx(0) = 0\nv(0) = 0", lin: 'A  = [0 1; -k/m -c/m]\nB  = [0; 1/m]\nC  = [1 0]\nD  = 0\nx0 = [0; 0]' },
      nin: (b) => ssShape(b).nin, nout: (b) => ssShape(b).nout,
      ins: (b) => (b.p.mode === 'lin' ? Array.from({ length: ssShape(b).nin }, (_, i) => (ssShape(b).nin > 1 ? 'u' + (i + 1) : 'u')) : ssShape(b).R.inputs),
      outs: (b) => (b.p.mode === 'lin' ? Array.from({ length: ssShape(b).nout }, (_, i) => (ssShape(b).nout > 1 ? 'y' + (i + 1) : 'y')) : ssShape(b).R.outputs),
      sim: ssSim,
    },
    sat: {
      fam: 'nl', p: { hi: '1', lo: '-1', sym: true }, nin: one, nout: one,
      chr: (b, cx) => { const [lo, hi] = satLim(b, cx); return { f: (u) => Math.min(hi, Math.max(lo, u)), kinks: [lo, hi] }; },
      sim: (b, cx) => { const [lo, hi] = satLim(b, cx), i = cx.inp(0), o = cx.outp(0), y = cx.y; cx.zc(() => y[i] - hi); cx.zc(() => y[i] - lo); return { direct: true, out: () => { const u = y[i]; y[o] = u > hi ? hi : u < lo ? lo : u; } }; },
    },
    dz: {
      fam: 'nl', p: { hi: '0.5', lo: '-0.5', sym: true }, nin: one, nout: one,
      chr: (b, cx) => { const [lo, hi] = satLim(b, cx); return { f: (u) => (u > hi ? u - hi : u < lo ? u - lo : 0), kinks: [lo, hi] }; },
      sim: (b, cx) => { const [lo, hi] = satLim(b, cx), i = cx.inp(0), o = cx.outp(0), y = cx.y; cx.zc(() => y[i] - hi); cx.zc(() => y[i] - lo); return { direct: true, out: () => { const u = y[i]; y[o] = u > hi ? u - hi : u < lo ? u - lo : 0; } }; },
    },
    sign: { fam: 'nl', p: {}, nin: one, nout: one, chr: () => ({ f: Math.sign, kinks: [0] }), sim: (b, cx) => { const i = cx.inp(0), o = cx.outp(0), y = cx.y; cx.zc(() => y[i]); return { direct: true, out: () => { y[o] = Math.sign(y[i]); } }; } },
    abs: { fam: 'nl', p: {}, nin: one, nout: one, chr: () => ({ f: Math.abs, kinks: [0] }), sim: (b, cx) => { const i = cx.inp(0), o = cx.outp(0), y = cx.y; cx.zc(() => y[i]); return { direct: true, out: () => { y[o] = Math.abs(y[i]); } }; } },
    minmax: {
      fam: 'nl', p: { op: 'min' }, nin: () => 2, nout: one,
      sim: (b, cx) => { const a = cx.inp(0), c2 = cx.inp(1), o = cx.outp(0), y = cx.y, mn = b.p.op !== 'max'; cx.zc(() => y[a] - y[c2]); return { direct: true, out: () => { y[o] = mn ? Math.min(y[a], y[c2]) : Math.max(y[a], y[c2]); } }; },
    },
    relay: {
      fam: 'nl', p: { uh: '1', ul: '-1', yh: '1', yl: '0', init: 'low' }, nin: one, nout: one,
      chr: (b, cx) => { const uh = cx.P('uh'), ul = cx.P('ul'), yh = cx.P('yh'), yl = cx.P('yl'); return { relay: { uh, ul, yh, yl }, kinks: [ul, uh] }; },
      sim: (b, cx) => {
        const uh = cx.P('uh'), ul = cx.P('ul'), yh = cx.P('yh'), yl = cx.P('yl'), i = cx.inp(0), o = cx.outp(0), y = cx.y;
        if (!(ul <= uh)) cx.err('order', [], 'ul');
        const di = cx.disc(b.p.init === 'high' ? 1 : 0);
        cx.zc((c) => (c.d[di] ? -1 : y[i] - uh), 1, (c) => { c.d[di] = 1; });
        cx.zc((c) => (c.d[di] ? ul - y[i] : -1), 1, (c) => { c.d[di] = 0; });
        return { direct: true, mode: (c) => c.d[di], out: (c) => { y[o] = c.d[di] ? yh : yl; }, init: (c) => { if (y[i] > uh) c.d[di] = 1; else if (y[i] < ul) c.d[di] = 0; } };
      },
    },
    table: {
      fam: 'nl', p: { pts: '-2 -1; -1 -0.8; 0 0; 1 0.8; 2 1', extrap: 'const' }, nin: one, nout: one,
      chr: (b, cx) => { const r = tablePoints(b, cx.vals); if (r.err) { cx.err(r.err.code, r.err.args, 'pts'); return { f: () => 0, kinks: [] }; } return { f: tableFn(r.pts, b.p.extrap), kinks: r.pts.map((p) => p[0]), pts: r.pts }; },
      sim: (b, cx) => {
        const i = cx.inp(0), o = cx.outp(0), y = cx.y, r = tablePoints(b, cx.vals);
        if (r.err) { cx.err(r.err.code, r.err.args, 'pts'); return { out: () => {} }; }
        const f = tableFn(r.pts, b.p.extrap);
        for (const p of r.pts) cx.zc(() => y[i] - p[0]);
        return { direct: true, out: () => { y[o] = f(y[i]); } };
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
        cx.zc((c) => (c.d[di] !== 0 ? y[iv] : 1), 0, (c) => {
          const k = vx();
          if (k >= 0) c.x[k] = 0;
          c.d[di] = Math.abs(y[iF]) <= Fs ? 0 : Math.sign(y[iF]);
        });
        cx.zc((c) => (c.d[di] === 0 ? Math.abs(y[iF]) - Fs : -1), 1, (c) => { c.d[di] = Math.sign(y[iF]) || 1; });
        return {
          direct: true, mode: (c) => c.d[di],
          out: (c) => { const d = c.d[di]; y[o] = d === 0 ? y[iF] : Fc * d + cv * y[iv]; },
          init: (c) => { const v = y[iv]; c.d[di] = v !== 0 ? Math.sign(v) : Math.abs(y[iF]) <= Fs ? 0 : Math.sign(y[iF]); },
        };
      },
    },
  };
  const FAMILIES = ['src', 'ops', 'cont', 'nl'];
  // what the palette offers: [type, preset of p]
  const PALETTE = {
    src: SRC_KINDS.map((k) => ['src', { kind: k }]),
    ops: [['sum', {}], ['gain', {}], ['prod', {}], ['div', {}], ['fn', {}], ['seuil', {}], ['commut', {}]],
    cont: [['integ', {}], ['ss', {}]],
    nl: [['sat', {}], ['dz', {}], ['relay', {}], ['fric', {}], ['table', {}], ['sign', {}], ['abs', {}], ['minmax', {}]],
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
    keep[old.kind] = old;
    const p = keep[kind] || Object.assign({ kind }, JSON.parse(JSON.stringify(SRC_DEF[kind])));
    if (!keep[kind] && amp != null && !isNum(amp)) { for (const k of ['after', 'high', 'H', 'C', 'A']) if (k in p) p[k] = amp; }
    if (kind === 'formule' && !keep[kind]) p.fx = srcFormula(old.kind, old);
    p.kind = kind;
    b.p = p;
  }
  const nin = (b) => DEFS[b.type].nin(b), nout = (b) => DEFS[b.type].nout(b);

  BQ.blocks = { DEFS, FAMILIES, PALETTE, SRC_KINDS, SRC_DEF, SRC_FIELDS, srcFormula, srcShape, scanEvents, parseSS, ssOf, ssSplit, ssMigrate, ssLin, ssToLin, ssFromLin, ssSwitch, exprText, ssShape, tablePoints, tableFn, create, setSrcKind, nin, nout, isNum };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
