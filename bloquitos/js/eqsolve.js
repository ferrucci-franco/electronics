/* « Outil équations » (window: js/eqtool.js): data, equations and inequalities written in any order, solved for
 * every name without a value. It works out values BEFORE a simulation and has no part in the engine.
 *   BQ.eqsolve.run({ text, params, units, start, unit, free, all }) -> { Ls, unknowns, fromParams, blocks, conds, problems }
 *     text     the sheet: « name = expr [unit] », an equation « a = b », an inequality « 0 < x < 5 [m] », « % comment »
 *     params   the text of Paramètres: its names are known here (a name of the sheet comes first)
 *     free     names of Paramètres to work out all the same;   units  false: brackets ignored, numbers as written
 *     start    { name: number, in the unit shown };            unit   { name: unit wanted }
 *     all      look for several solutions
 * As many equations as unknowns: damped Newton from the initial guess, then from points around it and
 * from others; the solution kept is the nearest to the guess that satisfies the inequalities. One equation short, with inequalities: the ranges of each unknown. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !BQ.expr) { require('./expr.js'); require('./units.js'); }
  const E = BQ.expr, U = BQ.units, D0 = E.D0;
  const W = (...a) => a[({ fr: 0, en: 1, es: 2 })[BQ.lang] || 0];
  const CMP = { '<': 1, '>': 1, '<=': 1, '>=': 1 };
  const MSG = {
    char: (a) => W(`Le caractère « ${a[0]} » n'est pas compris.`, `The character “${a[0]}” is not understood.`, `El carácter «${a[0]}» no se entiende.`),
    incomplete: () => W("L'expression est incomplète.", 'The expression is incomplete.', 'La expresión está incompleta.'),
    paren: () => W('Il manque une parenthèse.', 'A parenthesis is missing.', 'Falta un paréntesis.'),
    bracket: () => W('Il manque un crochet.', 'A bracket is missing.', 'Falta un corchete.'),
    fn: (a) => W(`La fonction « ${a[0]} » n'existe pas.`, `There is no function “${a[0]}”.`, `La función «${a[0]}» no existe.`),
    arity: (a) => W(`La fonction « ${a[0]} » attend ${a[1]} valeur(s).`, `The function “${a[0]}” takes ${a[1]} value(s).`, `La función «${a[0]}» lleva ${a[1]} valor(es).`),
    unexpected: (a) => W(`« ${a[0]} » n'est pas attendu ici.`, `“${a[0]}” is not expected here.`, `No se esperaba «${a[0]}» aquí.`),
    div0: () => W('Division par zéro.', 'Division by zero.', 'División por cero.'),
  };
  const say = (ex) => (ex.msg || (MSG[ex.code] || (() => W('Cette ligne n\'est pas comprise.', 'This line is not understood.', 'No se entiende esta línea.')))(ex.args || []));
  const bad = (msg) => ({ msg });

  /** One line: { kind: blank | eq | cond | bad, a, b (trees), parts (of an inequality), unit, ids } */
  function line(raw, i) {
    const L = { i, raw, kind: 'blank' };
    const p = raw.indexOf('%');
    let code = (p < 0 ? raw : raw.slice(0, p)).trim();
    if (!code) return L;
    try {
      const m = /^(.*[^\s])\s*\[([^\[\]]*)\]$/.exec(code);
      if (m && /[=<>]/.test(m[1])) {
        code = m[1];
        L.unitSrc = m[2].trim();
        const u = U.parse(L.unitSrc);
        if (u.err) L.badUnit = W(`L'unité « ${L.unitSrc} » n'est pas reconnue.`, `The unit “${L.unitSrc}” is not recognised.`, `La unidad «${L.unitSrc}» no se reconoce.`); else L.unit = u;
      }
      if (/\d,\d/.test(code) && !/\(/.test(code)) throw bad(W('Les décimales s\'écrivent avec un point.', 'Decimals are written with a point.', 'Los decimales se escriben con punto.'));
      const eq = [...code.matchAll(/(^|[^<>=!~])=(?!=)/g)].map((q) => q.index + q[1].length);
      if (eq.length > 1) throw bad(W('Il y a plus d\'un signe = dans la ligne.', 'There is more than one = sign in the line.', 'Hay más de un signo = en la línea.'));
      if (eq.length) {
        L.kind = 'eq'; L.a = E.parse(code.slice(0, eq[0])); L.b = E.parse(code.slice(eq[0] + 1));
      } else {
        const parts = [], walk = (n) => { if (n.k === 'bin' && n.op === '&&') { walk(n.a); walk(n.b); return; } chain(n); };
        // 0 < x < 5 is read as two conditions
        const chain = (n) => { if (n.k !== 'bin' || !CMP[n.op]) throw bad(W('Il manque un signe = , < ou >.', 'A sign = , < or > is missing.', 'Falta un signo = , < o >.')); let left = n.a; if (left.k === 'bin' && CMP[left.op]) { chain(left); left = left.b; } parts.push({ op: n.op, a: left, b: n.b }); };
        walk(E.parse(code));
        L.kind = 'cond'; L.parts = parts;
      }
      L.ids = new Set();
      (L.parts || [L]).forEach((q) => { E.idsOf(q.a, L.ids); E.idsOf(q.b, L.ids); });
      if (L.unit) {                                             // the unit goes to the last side when it is a number
        const q = L.parts ? L.parts[L.parts.length - 1] : L;
        L.unitOn = E.idsOf(q.b).size ? 'check' : 'value';
        if (L.parts) L.parts.forEach((w) => { w.unit = L.unit; }); else q.unit = L.unit;
      }
    } catch (ex) { L.kind = 'bad'; L.err = say(ex); }
    return L;
  }
  const isId = (n) => n.k === 'id' && !(n.n in E.CONST);

  // ---- units of the unknowns: each sum, comparison or equality is a relation between exponents ----
  function dimSolver(known) {
    const rows = [];                                             // reduced: { p: pivot, u: {name: coefficient}, d: [7] }
    const lin = (f, a, g, b) => { const u = {}; for (const [q, c] of [[a, f], [b, g]]) for (const k in q.u) { u[k] = (u[k] || 0) + c * q.u[k]; if (Math.abs(u[k]) < 1e-9) delete u[k]; } return { u, d: a.d.map((x, i) => f * x + g * b.d[i]) }; };
    const Z = { u: {}, d: D0 };
    const reduce = (q) => { for (const r of rows) if (q.u[r.p]) q = lin(1, q, -q.u[r.p], r); return q; };
    /** false: they contradict each other */
    const same = (a, b) => {
      if (a.any || b.any) return true;
      let q = reduce(lin(1, a, -1, b));
      const p = Object.keys(q.u)[0];
      if (!p) return E.isDimless(q.d);
      q = lin(1 / q.u[p], q, 0, Z); q.p = p;
      for (let i = 0; i < rows.length; i++) if (rows[i].u[p]) { const o = rows[i]; rows[i] = Object.assign(lin(1, o, -o.u[p], q), { p: o.p }); }
      rows.push(q); return true;
    };
    const need = (a, b, msg) => { if (!same(a, b)) throw bad(msg(str(a), str(b))); };
    const str = (a) => { const q = reduce(a); return Object.keys(q.u).length ? '?' : U.dimStr(q.d) || W('sans unité', 'no unit', 'sin unidad'); };
    const num = (n) => { try { return E.compile(n, (k) => { if (known.has(k)) return known.get(k).s; throw 0; })(); } catch (x) { return null; } };
    function of(n) {
      switch (n.k) {
        case 'num': return n.v === 0 ? { u: {}, d: D0, any: true } : Z;
        case 'id': return n.n in E.CONST ? Z : known.has(n.n) ? { u: {}, d: known.get(n.n).d } : { u: { [n.n]: 1 }, d: D0 };
        case 'neg': return of(n.a);
        case 'not': return Z;
        case 'bin': {
          const a = of(n.a), b = of(n.b);
          if (n.op === '*') return lin(1, a, 1, b);
          if (n.op === '/') return lin(1, a, -1, b);
          if (n.op === '^') { need(b, Z, (x) => W(`L'exposant a une unité (${x}).`, `The exponent has a unit (${x}).`, `El exponente tiene unidad (${x}).`)); const e = num(n.b); if (e === null) { need(a, Z, () => W('Avec un exposant inconnu, la base ne peut pas avoir d\'unité.', 'With an unknown exponent, the base cannot have a unit.', 'Con un exponente desconocido, la base no puede tener unidad.')); return Z; } return lin(e, a, 0, Z); }
          need(a, b, (x, y) => W(`${x} et ${y} : ce n'est pas la même unité.`, `${x} and ${y}: these are not the same unit.`, `${x} y ${y}: no es la misma unidad.`));
          return n.op === '+' || n.op === '-' ? (a.any ? b : a) : Z;
        }
        case 'call': {
          const F = E.FN[n.f]; if (!F) throw E.err('fn', 0, 0, n.f);
          const a = n.args.map(of);
          if (F[2] === 'half') return lin(0.5, a[0], 0, Z);
          if (F[2] === 'same') return a[0];
          if (F[2] === 'same2') { need(a[0], a[1], (x, y) => W(`${n.f} compare ${x} et ${y}.`, `${n.f} compares ${x} and ${y}.`, `${n.f} compara ${x} y ${y}.`)); return n.f === 'atan2' ? Z : a[0]; }
          if (F[2] === 'none') need(a[0], Z, (x) => W(`${n.f}(…) reçoit ${x} : il faut un nombre sans unité.`, `${n.f}(…) is given ${x}: it needs a number without a unit.`, `${n.f}(…) recibe ${x}: hace falta un número sin unidad.`));
          return Z;
        }
      }
      return Z;
    }
    return { of, same, str, get: (k) => { const q = reduce({ u: { [k]: 1 }, d: D0 }); return Object.keys(q.u).length ? null : q.d.map((x) => Math.round(x * 1e6) / 1e6); } };
  }

  // ---- damped Newton, the derivatives taken by differences ----
  function gauss(M, n) {
    for (let c = 0; c < n; c++) {
      let p = c; for (let i = c; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      if (!(Math.abs(M[p][c]) > 1e-13)) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let i = 0; i < n; i++) if (i !== c) { const f = M[i][c] / M[c][c]; for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  function newton(eqs, x0, sc) {
    const n = x0.length, R = (x) => eqs.map((q) => q.r(x)), T = (x) => eqs.map((q) => q.size(x));
    const okv = (v) => v.every(isFinite), done = (r, t) => r.every((v, i) => Math.abs(v) <= 1e-11 * t[i] || v === 0);
    let x = x0.slice(), r = R(x);
    if (!okv(r)) return null;
    for (let k = 0; k < 80; k++) {
      const t = T(x);
      if (done(r, t)) return x;
      const S = t.map((v) => v || 1), w = x.map((v, j) => Math.max(Math.abs(v), 1e-3 * sc[j]));
      const M = r.map((v, i) => [...Array(n).fill(0), -v / S[i]]);
      for (let j = 0; j < n; j++) {
        const h = 1e-6 * w[j], a = x.slice(), b = x.slice(); a[j] += h; b[j] -= h;
        let p = R(a), q = R(b), d = 2 * h;
        if (!okv(p)) { p = r; d = h; } if (!okv(q)) { q = r; d = h; }
        for (let i = 0; i < n; i++) M[i][j] = (p[i] - q[i]) / d * w[j] / S[i];
      }
      if (!M.every(okv)) return null;
      const dx = gauss(M, n); if (!dx || !okv(dx)) return null;
      const full = x.map((v, j) => v + dx[j] * w[j]), rf = R(full);
      if (okv(rf) && dx.every((d, j) => Math.abs(d) <= 1e-13 && Math.abs(x[j]) > 1e-3 * sc[j])) return full;     // (sin x = 0 at π: nothing to compare the residual with, but x no longer moves)
      if (okv(rf) && done(rf, T(full))) return full;
      const big = Math.max(...dx.map((d, j) => Math.abs(d * w[j]) / (6 * Math.max(Math.abs(x[j]), sc[j]))), 1);
      const N = (v) => Math.hypot(...v.map((q, i) => q / S[i])), n0 = N(r);
      let a = 1 / big, moved = false;
      for (let s = 0; s < 40; s++, a /= 2) {
        const y = x.map((v, j) => v + a * dx[j] * w[j]), q = R(y);
        if (okv(q) && N(q) < n0) { x = y; r = q; moved = true; break; }
      }
      if (!moved) return r.every((v, i) => Math.abs(v) <= 1e-8 * t[i]) ? x : null;
    }
    return null;
  }
  /** Ranges: with one free value, the inequalities leave intervals. For each unknown j: [{ lo, hi, il, ih }] (il, ih: the end is included).
   *  The ends are where an inequality becomes an equality; between them points are tried, and an interval that changes
   *  inside is cut there by bisection (the end of a square root, the top of a circle). late(): too long, it throws. */
  function ranges(loc, parts, fine, sc, late) {
    const n = sc.length, rnd = rng(11), rand = () => sc.map((s) => (rnd() < 0.3 ? -1 : 1) * s * Math.pow(10, (rnd() * 2 - 1) * (rnd() < 0.4 ? 4 : 1)));
    const cand = [];                                             // { y, p }: a solution with the inequality p at its limit
    for (const p of parts) {
      const g = { r: p.r, size: p.size }, mine = [];
      const add = (y) => { if (y && !mine.some((c) => c.every((v, j) => Math.abs(v - y[j]) <= 1e-7 * Math.max(Math.abs(v), Math.abs(y[j]), 1e-9 * sc[j])))) { mine.push(y); cand.push({ y, p }); } };
      const from = (z) => { late(); add(newton(loc.concat(g), z, sc)); };
      for (let k = 0; k < (n > 1 ? 90 : 60); k++) from(rand());
      // then evenly, over the size of what was found; and with one unknown, wherever the sign changes
      const M = sc.map((s, j) => 2 * Math.max(...mine.map((c) => Math.abs(c[j])), s));
      if (mine.length) for (let k = 0; k < 60; k++) from(M.map((m) => m * (2 * rnd() - 1)));
      if (n === 1) {
        const G = []; for (let k = -400; k <= 400; k++) G.push(M[0] * k / 400); for (let k = -120; k <= 120; k++) { const v = sc[0] * Math.pow(10, k / 20); G.push(v, -v); }
        G.sort((a, b) => a - b);
        for (let k = 1; k < G.length; k++) { let a = G[k - 1], b = G[k], fa = p.r([a]); const fb = p.r([b]); if (!(fa * fb < 0)) continue; for (let i = 0; i < 80; i++) { const m = (a + b) / 2, f = p.r([m]); if (f === 0) { a = b = m; break; } if (f * fa > 0) { a = m; fa = f; } else b = m; } const y = [(a + b) / 2]; if (Math.abs(p.r(y)) <= 1e-6 * p.size(y)) add(newton([g], y, [Math.abs(y[0]) || sc[0]]) || y); }
      }
    }
    return sc.map((_, j) => {
      let last = null;
      const rest = sc.filter((_, i) => i !== j), full = (v, z) => { const y = z.slice(); y.splice(j, 0, v); return y; };
      const ok = (v) => {
        late();
        if (n === 1) return fine([v]);
        const lo = loc.map((q) => ({ r: (z) => q.r(full(v, z)), size: (z) => q.size(full(v, z)) }));
        for (let k = 0; k < 14; k++) { const z0 = k === 0 && last ? last : rand().filter((_, i) => i !== j), z = newton(lo, z0, rest); if (z && fine(full(v, z))) { last = z; return true; } }
        return false;
      };
      const cs = [];
      const push = (v) => { if (isFinite(v) && !cs.some((c) => Math.abs(c - v) <= 1e-7 * Math.max(Math.abs(c), Math.abs(v), 1e-9 * sc[j]))) cs.push(v); };
      cand.forEach((c) => push(c.y[j]));
      parts.forEach((p) => { if (p.j === j) push(p.v); });
      cs.sort((a, b) => a - b);
      const s0 = Math.max(sc[j], ...cs.map(Math.abs)), far = []; for (let k = -6; k <= 5; k++) far.push(s0 * Math.pow(10, k));
      const pts = (a, b) => (a === -Infinity && b === Infinity ? far.map((d) => -d).reverse().concat(0, far) : b === Infinity ? far.map((d) => a + d) : a === -Infinity ? far.map((d) => b - d).reverse() : [1e-6, 1e-3, 0.03, 0.15, 0.35, 0.5, 0.65, 0.85, 0.97, 1 - 1e-3, 1 - 1e-6].map((f) => a + f * (b - a)));
      const edge = (g, b) => { for (let k = 0; k < 60; k++) { const m = (g + b) / 2; if (ok(m)) g = m; else b = m; } return Math.abs(g) < 1e-9 * s0 ? 0 : g; }, inc0 = (v) => v !== 0 || ok(0);
      const E0 = [-Infinity, ...cs, Infinity], out = [];
      for (let k = 0; k + 1 < E0.length; k++) {
        const a = E0[k], b = E0[k + 1], P = pts(a, b), F = P.map(ok);
        let open = F[0] ? { lo: a, il: false } : null;
        for (let i = 1; i < P.length; i++) {
          if (F[i] && !F[i - 1]) { const v = edge(P[i], P[i - 1]); open = { lo: v, il: inc0(v) }; }
          if (!F[i] && F[i - 1]) { const v = edge(P[i - 1], P[i]); out.push(Object.assign(open, { hi: v, ih: inc0(v) })); open = null; }
        }
        if (open) out.push(Object.assign(open, { hi: b, ih: false }));
      }
      // at each end: does the point itself belong?
      for (const v of cs) {
        const at = cand.filter((c) => Math.abs(c.y[j] - v) <= 1e-7 * Math.max(Math.abs(v), 1e-2 * sc[j])).map((c) => c.y);
        const inc = (n === 1 ? [[v]] : at).some((y) => parts.every((p) => p.edgeOk(y)));
        if (!inc) continue;
        const l = out.find((r) => r.hi === v), r = out.find((q) => q.lo === v);
        if (l && r) { l.hi = r.hi; l.ih = r.ih; out.splice(out.indexOf(r), 1); } else if (l) l.ih = true; else if (r) r.il = true; else out.push({ lo: v, hi: v, il: true, ih: true });
      }
      return out.sort((a, b) => a.lo - b.lo);
    });
  }
  const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  function run(st) {
    const T0 = Date.now(), LIMIT = st.limit || 1500, late = () => { if (Date.now() - T0 > LIMIT) throw { late: true }; };
    const Ls = st.text.split('\n').map(line), on = st.units !== false, start = st.start || {}, uSel = st.unit || {};
    const out = { Ls, unknowns: [], fromParams: [], blocks: [], conds: [], problems: [], note: '' };
    const prob = (L, msg, warn) => { (L.msgs = L.msgs || []).push({ msg, warn }); out.problems.push({ i: L.i, msg, warn }); };
    for (const L of Ls) { if (L.kind === 'bad') prob(L, L.err); if (on && L.badUnit) prob(L, L.badUnit); }

    // the values that need nothing worked out: here, then in Paramètres
    const defsOf = (lines, known, into) => {
      for (let again = true; again;) {
        again = false;
        for (const L of lines) {
          if (L.kind !== 'eq' || L.def || !isId(L.a) || into.has(L.a.n)) continue;
          if ([...E.idsOf(L.b)].some((k) => !known(k))) continue;
          if (!E.idsOf(L.b).size || !lines.some((q) => q !== L && !q.def && q.kind === 'eq' && isId(q.a) && q.a.n === L.a.n && !E.idsOf(q.b).size)) {
            try {
              const warn = (c, n, ...a) => { if (on && L.i !== undefined && c.startsWith('dim')) L.dimw = c === 'dimsum' ? `${U.dimStr(a[0]) || W('un nombre', 'a number', 'un número')} + ${U.dimStr(a[1]) || W('un nombre', 'a number', 'un número')} : ${W('ce n\'est pas la même unité', 'not the same unit', 'no es la misma unidad')}.` : W('Les unités ne sont pas cohérentes.', 'The units do not agree.', 'Las unidades no son coherentes.'); };
              const v = E.evalStatic(L.b, (k) => known(k), warn);
              if (v.m) throw bad(W('Ici on calcule des nombres, pas des matrices.', 'Numbers only here, no matrices.', 'Aquí se calculan números, no matrices.'));
              if (!isFinite(v.s)) throw bad(W('Le résultat n\'est pas un nombre.', 'The result is not a number.', 'El resultado no es un número.'));
              let val = { s: v.s, d: on ? v.d : D0 };
              if (on && L.unit) { if (L.unitOn === 'value') val = { s: v.s * L.unit.f, d: L.unit.d }; else if (!E.dimEq(v.d, L.unit.d)) L.dimw = W(`Le résultat est en ${U.dimStr(v.d) || '(sans unité)'}, pas en ${L.unitSrc}.`, `The result is in ${U.dimStr(v.d) || '(no unit)'}, not in ${L.unitSrc}.`, `El resultado está en ${U.dimStr(v.d) || '(sin unidad)'}, no en ${L.unitSrc}.`); }
              L.def = val; into.set(L.a.n, val); again = true;
            } catch (ex) { L.kind = 'bad'; L.err = say(ex); L.late = true; again = true; }
          }
        }
      }
    };
    const PL = st.params.split('\n').map(line), pv = new Map();
    defsOf(PL, (k) => pv.get(k), pv);
    const free = new Set(st.free || []), known = new Map();
    const look = (k) => known.get(k) || (free.has(k) ? undefined : pv.get(k));
    defsOf(Ls, look, known);
    for (const L of Ls) { if (L.late) prob(L, L.err); if (L.dimw) prob(L, L.dimw, true); }

    const eqL = Ls.filter((L) => L.kind === 'eq' && !L.def), coL = Ls.filter((L) => L.kind === 'cond');
    const names = [], used = new Set();
    for (const L of Ls) if (L.ids) for (const k of L.ids) { if (known.has(k)) continue; if (pv.has(k)) used.add(k); if (look(k) === undefined && !names.includes(k)) names.push(k); }
    for (const k of used) { const v = pv.get(k); out.fromParams.push({ n: k, s: v.s, d: v.d, free: free.has(k) }); if (!free.has(k)) known.set(k, v); }

    // units
    const DS = on ? dimSolver(known) : null, udim = (q) => (q ? { u: {}, d: q.d } : null);
    if (on) for (const L of eqL.concat(coL)) for (const q of L.parts || [L]) {
      try {
        let a = DS.of(q.a), b = DS.of(q.b);
        const both = L.parts && q.unit && !E.idsOf(q.a).size;
        if (both) a = udim(q.unit);
        if (q.unit && !(both && E.idsOf(q.b).size)) { if (E.idsOf(q.b).size) { if (!L.parts || q === L.parts[L.parts.length - 1]) if (!DS.same(b, udim(q.unit))) throw bad(W(`Le côté droit est en ${DS.str(b)}, pas en ${L.unitSrc}.`, `The right side is in ${DS.str(b)}, not in ${L.unitSrc}.`, `El lado derecho está en ${DS.str(b)}, no en ${L.unitSrc}.`)); } else b = udim(q.unit); }
        if (!DS.same(a, b)) throw bad(W(`Les deux côtés n'ont pas la même unité : ${DS.str(a)} et ${DS.str(b)}.`, `The two sides do not have the same unit: ${DS.str(a)} and ${DS.str(b)}.`, `Los dos lados no tienen la misma unidad: ${DS.str(a)} y ${DS.str(b)}.`));
      } catch (ex) { prob(L, say(ex), true); }
    }
    const idx = new Map(names.map((k, i) => [k, i]));
    const V = names.map((k) => {
      const d = on ? DS.get(k) : D0, v = { n: k, d, auto: d ? U.dimStr(d) : '', f: 1 };
      v.u = v.auto;
      if (on && uSel[k]) { const u = U.parse(uSel[k]); if (u.err) v.uerr = W('unité inconnue', 'unknown unit', 'unidad desconocida'); else if (d && !E.dimEq(u.d, d)) v.uerr = (v.auto ? W(`il faut une unité comme ${v.auto}`, `it must be a unit like ${v.auto}`, `debe ser una unidad como ${v.auto}`) : W('cette valeur n\'a pas d\'unité', 'this value has no unit', 'este valor no tiene unidad')); else { v.u = uSel[k]; v.f = u.f; if (!d) v.d = u.d; } }
      const s = start[k]; v.start = s === undefined || s === '' || !isFinite(+s) ? 1 : +s; v.given = !(s === undefined || s === '' || !isFinite(+s)); v.x0 = v.start * v.f; return v;
    });
    out.unknowns = V;

    // from the text to functions
    const res = (k) => (idx.has(k) ? ((i) => (c) => c[i])(idx.get(k)) : known.get(k).s);
    const C = (n) => E.compile(n, res);
    const terms = (n) => (n.k === 'bin' && (n.op === '+' || n.op === '-') ? terms(n.a).concat(terms(n.b)) : n.k === 'neg' ? terms(n.a) : [C(n)]);
    const fac = (q) => (on && q.unit && !E.idsOf(q.b).size ? q.unit.f : 1);
    const eqs = [];
    for (const L of eqL) try {
      const a = C(L.a), b = C(L.b), f = fac(L), ta = terms(L.a), tb = terms(L.b);
      const q = { L, us: [...L.ids].filter((k) => idx.has(k)).map((k) => idx.get(k)), r: (c) => a(c) - f * b(c), size: (c) => ta.reduce((s, g) => s + Math.abs(g(c)), 0) + tb.reduce((s, g) => s + Math.abs(f * g(c)), 0) };
      if (q.us.length) eqs.push(q); else { L.holds = Math.abs(q.r([])) <= 1e-6 * q.size([]); if (!L.holds) { const pn = [...L.ids].filter((k) => used.has(k)); prob(L, W('Il n\'y a rien à calculer dans cette ligne, et ses deux côtés sont différents.', 'Nothing is left to work out in this line, and its two sides differ.', 'No queda nada por calcular en esta línea, y sus dos lados son distintos.') + (pn.length ? ' ' + W(`${pn.join(', ')} : valeur prise dans Paramètres. La toucher dans la liste pour la calculer.`, `${pn.join(', ')}: taken from Parameters. Touch it in the list to work it out.`, `${pn.join(', ')}: valor tomado de Parámetros. Tocarlo en la lista para calcularlo.`) : '')); }; }
    } catch (ex) { prob(L, say(ex)); }
    const conds = [];
    for (const L of coL) try { const ps = L.parts.map((q) => { const ca = C(q.a), fa = on && q.unit && !E.idsOf(q.a).size ? q.unit.f : 1; return { op: q.op, a: (c) => fa * ca(c), b: C(q.b), f: fac(q), q }; }); conds.push({ L, us: [...L.ids].filter((k) => idx.has(k)).map((k) => idx.get(k)), ps, ok: (c) => ps.every((p) => { const a = p.a(c), b = p.f * p.b(c), e = 1e-9 * (Math.abs(a) + Math.abs(b)); return p.op === '<' ? a < b : p.op === '>' ? a > b : p.op === '<=' ? a <= b + e : a >= b - e; }) }); } catch (ex) { prob(L, say(ex)); }

    // groups that do not touch each other
    const g = names.map((_, i) => i), find = (i) => (g[i] === i ? i : (g[i] = find(g[i])));
    for (const q of eqs) q.us.forEach((i) => { g[find(i)] = find(q.us[0]); });
    const X = names.map(() => NaN), groups = new Map();
    names.forEach((_, i) => { const k = find(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    // the groups with free values are joined when an inequality links them, and come last
    let GL = [...groups.values()].flatMap((us) => {
      let Q = eqs.filter((q) => us.includes(q.us[0])), rest = us.slice();
      if (Q.length >= us.length) return [{ us, Q, q: Q.length }];
      // equations are missing, but a part may stand on its own (the pump and its pipe, without the orifice)
      const du = new Set(), left = (q) => q.us.filter((i) => !du.has(i));
      const subset = () => { let hit = null; const go = (i, sel, set) => { if (hit || sel.length > 6) return; if (sel.length && set.size <= sel.length) { hit = set; return; } for (let k = i; k < Q.length && !hit; k++) { const l = left(Q[k]); if (l.length) go(k + 1, sel.concat(Q[k]), new Set([...set, ...l])); } }; go(0, [], new Set()); return hit; };
      for (let h; Q.length < 16 && (h = subset());) h.forEach((i) => du.add(i));
      const out2 = [];
      if (du.size) { const D2 = Q.filter((q) => !left(q).length); out2.push({ us: us.filter((i) => du.has(i)), Q: D2, q: D2.length }); Q = Q.filter((q) => left(q).length); rest = us.filter((i) => !du.has(i)); }
      while (rest.length) {                                       // what is left, in parts that do not touch each other
        const part = new Set([rest[0]]); for (let n = 0; n !== part.size;) { n = part.size; Q.forEach((q) => { const l = left(q); if (l.some((i) => part.has(i))) l.forEach((i) => part.add(i)); }); }
        const q2 = Q.filter((q) => left(q).some((i) => part.has(i))); out2.push({ us: [...part].sort((a, b) => a - b), Q: q2, q: q2.length }); rest = rest.filter((i) => !part.has(i));
      }
      return out2;
    });
    for (const c of conds) { const h = GL.filter((x) => x.q < x.us.length && c.us.some((i) => x.us.includes(i))); if (h.length > 1) { GL = GL.filter((x) => !h.includes(x)); GL.push({ us: h.flatMap((x) => x.us).sort((a, b) => a - b), Q: h.flatMap((x) => x.Q), q: h.reduce((s, x) => s + x.q, 0) }); } }
    GL.sort((a, b) => (a.q < a.us.length) - (b.q < b.us.length));
    for (const { us, Q } of GL) {
      const nm = us.map((i) => names[i]), B = { names: nm, sols: [] };
      out.blocks.push(B);
      const mine = conds.filter((c) => c.us.some((i) => us.includes(i)));
      if (Q.length === us.length - 1 && mine.length && !us.some((i) => V[i].uerr)) {
        const put = (y) => { const c = X.slice(); us.forEach((i, j) => { c[i] = y[j]; }); return c; };
        const loc = Q.map((q) => ({ r: (y) => q.r(put(y)), size: (y) => q.size(put(y)) }));
        const parts = mine.flatMap((c) => c.ps.map((p) => {
          const l = isId(p.q.a) ? us.indexOf(idx.get(p.q.a.n)) : -1, r = isId(p.q.b) ? us.indexOf(idx.get(p.q.b.n)) : -1, S = (c2) => Math.abs(p.a(c2)) + Math.abs(p.f * p.b(c2));
          const j = l >= 0 && !E.idsOf(p.q.b).size ? l : r >= 0 && !E.idsOf(p.q.a).size ? r : -1;
          const t0 = S(put(us.map((i) => Math.abs(V[i].x0) || V[i].f)));
          const edgeOk = (y) => { const c2 = put(y), d = p.a(c2) - p.f * p.b(c2); if (Math.abs(d) <= 1e-6 * S(c2) + 1e-10 * (isFinite(t0) ? t0 : 0)) return p.op.length === 2; return p.op[0] === '<' ? d < 0 : d > 0; };
          return { edgeOk, r: (y) => p.a(put(y)) - p.f * p.b(put(y)), size: (y) => S(put(y)), j, v: j < 0 ? NaN : j === l ? p.f * p.b(X) : p.a(X) };
        }));
        try { B.ranges = ranges(loc, parts, (y) => mine.every((c) => c.ok(put(y))), us.map((i) => Math.abs(V[i].x0) || V[i].f), late); } catch (ex) { if (!ex.late) throw ex; B.state = 'late'; continue; }
        B.state = B.ranges.every((r) => r.length) ? 'range' : 'empty';
        us.forEach((i, j) => { V[i].ranges = B.ranges[j].map((r) => ({ lo: r.lo / V[i].f, hi: r.hi / V[i].f, il: r.il, ih: r.ih }));
          // a range that only repeats what was written: shown, but the choice is made on another unknown
          const own = parts.filter((p) => p.j === j).map((p) => p.v), rep = (v) => !isFinite(v) || own.some((w) => Math.abs(w - v) <= 1e-9 * Math.abs(v));
          V[i].echo = us.length > 1 && own.length > 0 && B.ranges[j].every((r) => rep(r.lo) && rep(r.hi)); });
        if (us.every((i) => V[i].echo)) us.forEach((i) => { V[i].echo = false; });
        continue;
      }
      if (Q.length !== us.length) { B.state = Q.length < us.length ? 'few' : 'many'; B.eq = Q.length; continue; }
      if (us.some((i) => V[i].uerr)) { B.state = 'unit'; continue; }
      const put = (y) => { const c = X.slice(); us.forEach((i, j) => { c[i] = y[j]; }); return c; };
      const loc = Q.map((q) => ({ r: (y) => q.r(put(y)), size: (y) => q.size(put(y)) }));
      const cs = conds.filter((c) => c.us.length && c.us.every((i) => us.includes(i))), 
        // a side of another line that these values settle must be a number: z < sqrt(x + y) leaves out x + y < 0
        sides = conds.filter((c) => !cs.includes(c)).flatMap((c) => c.ps.flatMap((p) => [[p.q.a, p.a], [p.q.b, p.b]])).concat(eqs.filter((q) => !Q.includes(q)).flatMap((q) => [[q.L.a, C(q.L.a)], [q.L.b, C(q.L.b)]]))
          .filter(([n]) => { const k = [...E.idsOf(n)].filter((m) => idx.has(m)).map((m) => idx.get(m)); return k.some((m) => us.includes(m)) && k.every((m) => us.includes(m) || isFinite(X[m])); }),
        fine = (y) => { const c = put(y); return cs.every((q) => q.ok(c)) && sides.every((q) => isFinite(q[1](c))); };
      const x0 = us.map((i) => V[i].x0), sc = us.map((i) => Math.abs(V[i].x0) || V[i].f);
      // plain limits (x < number), to choose the starting points in
      const box = us.map((i) => { let lo = -Infinity, hi = Infinity; for (const c of cs) for (const p of c.ps) { const lft = isId(p.q.a) && p.q.a.n === names[i], rgt = isId(p.q.b) && p.q.b.n === names[i]; if (!lft && !rgt) continue; const v = lft ? p.f * p.b(X) : p.a(X); if (!isFinite(v)) continue; if ((p.op[0] === '<') === lft) hi = Math.min(hi, v); else lo = Math.max(lo, v); } return [lo, hi]; });
      // a linear system: one solution, the starting value does not matter
      const rl = rng(3), pt = () => sc.map((s) => s * (0.3 + 3 * rl())), mid = (a, b) => a.map((v, j) => (v + b[j]) / 2);
      B.linear = [0, 1, 2].every(() => { const a = pt(), b = pt(), m = mid(a, b); return loc.every((q) => Math.abs(q.r(a) + q.r(b) - 2 * q.r(m)) <= 1e-9 * (q.size(a) + q.size(b))); });
      // What is wanted is the solution nearest to the initial guess: Newton from there, then from points around it (a
      // guess can fall where the slope is zero, or be thrown far away), and from others farther away.
      const own = us.map((i) => V[i].given), some = own.some(Boolean);     // (a guess nobody wrote does not count)
      const dist = (y) => y.reduce((s, v, j) => s + (some && !own[j] ? 0 : Math.abs(v - x0[j]) / sc[j]), 0);
      // (at the same distance, the greater one: from 0, x² = 4 gives 2)
      const order = (a, b) => { const p = dist(a), q = dist(b); return Math.abs(p - q) > 1e-6 * (p + q) ? p - q : b.reduce((s, v, j) => s + v / sc[j], 0) - a.reduce((s, v, j) => s + v / sc[j], 0); };
      const out1 = [], put1 = (L, y) => { if (!L.some((z) => z.every((v, j) => Math.abs(v - y[j]) <= 1e-6 * Math.max(Math.abs(v), Math.abs(y[j]), 1e-9 * sc[j])))) L.push(y); };
      const from = (p) => { const y = newton(loc, p, p.map((v, j) => Math.abs(v) || sc[j])); if (y) put1(fine(y) ? B.sols : out1, y); };
      const rnd = rng(7), time = () => Date.now() - T0 < LIMIT;
      from(x0); B.tried = 0;
      if (!B.linear) for (const r of [0.001, 0.01, 0.03, 0.1, 0.3, 1, 3]) for (let k = 0; k < 4 && time(); k++) { B.tried++; from(x0.map((v, j) => v + sc[j] * r * (us.length === 1 ? [1, -1, 0.5, -0.5][k] : 2 * rnd() - 1))); }
      const near1 = B.sols.length;
      for (let k = 0, stop = near1 && !st.all ? 30 : Infinity; !(B.linear && (near1 || out1.length)) && k < Math.min(st.all ? 400 : 250, stop) && B.sols.length < 12 && time(); k++) {
        B.tried++;
        from(us.map((_, j) => { const [lo, hi] = box[j]; if (isFinite(lo) && isFinite(hi)) return lo + (hi - lo) * rnd(); const mag = sc[j] * Math.pow(10, (rnd() * 2 - 1) * (k % 3 === 0 ? 4 : 1)); return isFinite(lo) ? lo + mag : isFinite(hi) ? hi - mag : rnd() < 0.3 ? -mag : mag; }));
        if (!st.all && B.sols.length && stop === Infinity) stop = k + 30;     // (a few more: another can be nearer)
      }
      B.sols.sort(order); out1.sort(order);
      if (B.sols.length) { B.state = 'ok'; B.x = B.sols[0]; if (some && out1.length && order(out1[0], B.x) < 0) B.nearer = out1[0]; }
      else if (out1.length) { B.state = 'viol'; B.x = out1[0]; }
      else B.state = 'none';
      if (B.x) us.forEach((i, j) => { X[i] = B.x[j]; });
      B.us = us;
    }
    V.forEach((v, i) => { v.x = X[i]; v.shown = X[i] / v.f; });
    for (const c of conds) { const has = c.us.every((i) => isFinite(X[i])); c.L.holds = has ? c.ok(X) : null; out.conds.push(c.L); }
    for (const q of eqs) q.L.holds = q.us.every((i) => isFinite(X[i])) ? true : null;
    return out;
  }
  const fmt = (v, p) => { if (!isFinite(v)) return '—'; if (v === 0) return '0'; const a = Math.abs(v), q = +v.toPrecision(p || 5); return a >= 1e6 || a < 1e-4 ? q.toExponential().replace('e+', 'e') : String(q); };
  BQ.eqsolve = { run, fmt, line };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
