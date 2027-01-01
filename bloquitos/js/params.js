/* Named parameters: the text of the Paramètres tab is the model (cahier §6).
 *     nom = valeur [unité]   % commentaire          A = [0, 1; -k/m, -c/m]          % titre de section
 * Lines may come in any order (as in a spreadsheet); a cycle is an error. A unit after a number gives its
 * magnitude (the value is kept in SI); after a computed value it is checked against the deduced dimension.
 * build(text) -> { Ls: lines, defs: Map name -> line, vals: Map name -> value, nErr, nWarn } where a value is
 * { s, d } (scalar in SI, dimension) or { m, r, c } (matrix). Errors and warnings: { code, args, s, e, fix }. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !BQ.expr) { require('./expr.js'); require('./units.js'); }
  const E = BQ.expr, U = BQ.units;
  const RE_ASSIGN = new RegExp('^(\\s*)([' + E.IDC + '][' + E.IDC + '0-9]*)(\\s*)=(?!=)\\s*');
  const RE_OPEND = new RegExp('[0-9.)\\]\'' + E.IDC + ']$');
  const RESERVED = { t: 1, pi: 1, 'π': 1, e: 1 };
  const LOOK = { 'ν': 'v', 'κ': 'k', 'ρ': 'p', 'χ': 'x', 'ο': 'o', 'ι': 'i', 'υ': 'u' };

  function splitComment(line) {
    let d = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '[') d++;
      else if (ch === ']') d = Math.max(0, d - 1);
      else if (ch === '%' && (d === 0 || line.indexOf(']', i) < 0)) return [line.slice(0, i), line.slice(i), i];
    }
    return [line, '', -1];
  }
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function suggest(name, names) {
    if (name.length <= 1) return names.find((n) => n !== name && n.toLowerCase() === name.toLowerCase()) || null;
    let best = null, bd = 9;
    for (const n of names) { const d = lev(name, n); if (d < bd && d <= (name.length >= 5 ? 2 : 1)) { bd = d; best = n; } }
    return best;
  }

  function analyzeLine(raw, i) {
    const L = { i, raw, errs: [], warns: [], kind: 'blank', cs: -1, comment: '' };
    const [code, com, cs] = splitComment(raw);
    L.cs = cs;
    L.comment = com ? com.replace(/^%+\s?/, '').trim() : '';
    if (!code.trim()) { L.kind = com ? 'section' : 'blank'; return L; }
    const m = RE_ASSIGN.exec(code);
    const st = code.search(/\S/), en = code.trimEnd().length;
    if (!m) {
      L.kind = 'bad';
      const m2 = /^\s*([^=]+?)\s*=/.exec(code);
      if (m2 && /^\d/.test(m2[1])) L.errs.push({ code: 'namedigit', args: [], s: st, e: code.indexOf('=') });
      else if (m2) L.errs.push({ code: 'name', args: [], s: st, e: code.indexOf('=') });
      else L.errs.push({ code: 'line', args: [], s: st, e: en });
      return L;
    }
    L.kind = 'assign';
    L.name = m[2].replace(/µ/g, 'μ');
    L.nameS = m[1].length; L.nameE = L.nameS + m[2].length;
    if (RESERVED[L.name] || E.FN[L.name]) L.errs.push({ code: 'reserved', args: [L.name], s: L.nameS, e: L.nameE });
    else if (E.wordOf(L.name)) L.warns.push({ code: 'wordname', args: [L.name, E.wordOf(L.name)], s: L.nameS, e: L.nameE });   // (it works: see expr.js)
    const restS = m[0].length, restT = code.slice(restS).replace(/\s+$/, ''), restE = restS + restT.length;
    L.exprS = restS; L.exprE = restE;
    if (!restT) { L.errs.push({ code: 'novalue', args: [L.name], s: Math.max(0, restS - 2), e: restS }); return L; }
    // [ ] groups at the first level: the last one, after a complete value, is a unit
    const groups = [];
    let depth = 0, open = -1;
    for (let j = 0; j < restT.length; j++) {
      const ch = restT[j];
      if (ch === '[') { if (depth === 0) open = j; depth++; }
      else if (ch === ']') {
        if (depth === 0) { L.errs.push({ code: 'bracketextra', args: [], s: restS + j, e: restS + j + 1 }); return L; }
        depth--;
        if (depth === 0) groups.push([open, j]);
      }
    }
    if (depth > 0) groups.push([open, -1]);
    let exprSrc = restT;
    const last = groups[groups.length - 1];
    if (last) {
      const before = restT.slice(0, last[0]).trimEnd();
      if (before && RE_OPEND.test(before)) {
        L.unitS = restS + last[0];
        if (last[1] < 0) {
          L.unitE = restE; L.unitSrc = restT.slice(last[0] + 1).trim();
          L.errs.push({ code: 'unitbracket', args: [], s: L.unitS, e: L.unitE, ghost: cs < 0 ? ']' : null, fix: { kind: 'line', label: ']', newLine: raw.slice(0, restE) + ']' + raw.slice(raw[restE] === ' ' ? restE + 1 : restE) } });
        } else if (last[1] === restT.length - 1) {
          L.unitE = restS + last[1] + 1; L.unitSrc = restT.slice(last[0] + 1, last[1]).trim();
        } else L.errs.push({ code: 'afterunit', args: [restT.slice(last[1] + 1).trim()], s: restS + last[1] + 1, e: restE });
        exprSrc = before; L.exprE = restS + before.length;
      } else if (last[1] < 0) {
        L.errs.push({ code: 'bracket', args: [], s: restS + last[0], e: restE, ghost: cs < 0 ? ']' : null });
        return L;
      }
    }
    if (L.unitSrc != null && !L.errs.length) {
      if (!L.unitSrc) L.warns.push({ code: 'unitempty', args: [], s: L.unitS, e: L.unitE });
      else { const u = U.parse(L.unitSrc); if (u.err) L.warns.push({ code: 'unitunknown', args: [u.bad || L.unitSrc], s: L.unitS, e: L.unitE }); else L.unit = u; }
    }
    L.exprSrc = exprSrc;
    // decimal comma (outside parentheses and brackets)
    let dp = 0, db = 0;
    for (let j = 0; j < exprSrc.length; j++) {
      const ch = exprSrc[j];
      if (ch === '(') dp++; else if (ch === ')') dp--; else if (ch === '[') db++; else if (ch === ']') db--;
      else if (ch === ',' && dp === 0 && db === 0 && /\d/.test(exprSrc[j - 1] || '') && /\d/.test(exprSrc[j + 1] || '')) {
        const a = restS + j, num = (exprSrc.slice(0, j).match(/[\d.]+$/) || [''])[0] + '.' + (exprSrc.slice(j + 1).match(/^\d+/) || [''])[0];
        L.errs.push({ code: 'comma', args: [num], s: a - 1, e: a + 2, fix: { kind: 'line', label: num, newLine: raw.slice(0, a) + '.' + raw.slice(a + 1) } });
        return L;
      }
    }
    if (L.errs.length) return L;
    try { L.ast = E.parse(exprSrc, restS); }
    catch (ex) {
      if (ex.extra) {
        const tok = ex.extra, tail = raw.slice(tok.s, L.exprE).trim(), u = U.parse(tail);
        if (!u.err && tok.t === 'id') {
          const head = raw.slice(0, tok.s).trimEnd();
          L.errs.push({ code: 'unitnobracket', args: [raw.slice(restS, tok.s).trim(), tail], s: tok.s, e: L.exprE, fix: { kind: 'line', label: '[' + tail + ']', newLine: head + ' [' + tail + ']' + raw.slice(L.exprE) } });
        } else L.errs.push({ code: ex.code, args: ex.args, s: ex.s, e: ex.e });
      } else L.errs.push({ code: ex.code || 'syntax', args: ex.args || [], s: ex.s == null ? restS : ex.s, e: ex.e == null ? restE : ex.e });
      L.ast = null;
      return L;
    }
    const a = L.ast;
    if (a.k === 'num') { L.isNum = true; L.numS = a.s; L.numE = a.e; L.numVal = a.v; }
    else if (a.k === 'neg' && a.a.k === 'num') { L.isNum = true; L.numS = a.s; L.numE = a.a.e; L.numVal = -a.a.v; }
    L.deps = E.idsOf(a);
    L.constant = L.deps.size === 0;
    return L;
  }

  /** Evaluate every definition. ov: { name: value in the unit written on its line } (sweep).
   *  parent: Map of values visible from outside (a block's own text sees the diagram's parameters). */
  function evaluate(defs, ov, quiet, parent) {
    const st = new Map(), stack = [];
    function get(name, node) {
      if (name === 't') throw { code: 'tparam', args: [], s: node.s, e: node.e };
      const L = defs.get(name);
      // « x0 = [x0; v0] » in a block's own text: the x0 on the right is the diagram's parameter
      if (L && stack[stack.length - 1] === name && parent && parent.has(name)) return parent.get(name);
      if (!L) {
        if (parent && parent.has(name)) return parent.get(name);
        throw { undef: name, node };
      }
      let r = st.get(name);
      if (r && r.state === 'busy') { const k = stack.indexOf(name); throw { cycle: stack.slice(k).concat(name) }; }
      if (!r) { run(L); r = st.get(name); }
      if (r.failed) throw { dep: name };
      return r.val;
    }
    function run(L) {
      const r = { state: 'busy' };
      st.set(L.name, r); stack.push(L.name);
      const warn = (code, n, ...args) => { if (!quiet) L.warns.push({ code, args, s: n.s, e: n.e }); };
      try {
        if (!L.ast || L.preErr) throw { pre: true };
        let v = E.evalStatic(L.ast, get, warn);
        if (ov && ov[L.name] != null && L.isNum) v = { s: ov[L.name], d: E.D0 };
        if (L.unit) {
          if (v.m) v = { m: v.m.map((row) => row.map((x) => x * L.unit.f)), r: v.r, c: v.c };
          else if (L.constant) v = { s: v.s * L.unit.f, d: L.unit.d };
          else if (!E.dimEq(v.d, L.unit.d) && !quiet) {
            const got = U.dimStr(v.d);
            L.warns.push({ code: 'unitmismatch', args: [L.unitSrc, L.exprSrc, got], s: L.unitS, e: L.unitE, fix: got ? { kind: 'line', label: '[' + got + ']', newLine: L.raw.slice(0, L.unitS) + '[' + got + ']' + L.raw.slice(L.unitE) } : null });
          }
        }
        r.val = v;
      } catch (ex) {
        r.failed = true;
        if (ex.cycle) {
          for (const nm of new Set(ex.cycle)) {
            const C = defs.get(nm), rc = st.get(nm);
            if (rc) { rc.failed = true; rc.state = 'done'; }
            if (!quiet && C && !C.errs.some((e) => e.code === 'cycle')) C.errs.push({ code: 'cycle', args: [ex.cycle.join(' → ')], s: C.exprS, e: C.exprE });
          }
        } else if (ex.undef) {
          if (!quiet) {
            const names = [...defs.keys()].concat(parent ? [...parent.keys()] : []);
            const sg = suggest(ex.undef, names);
            L.errs.push({ code: sg ? 'undefsug' : E.nameErr(ex.undef, 'undef'), args: [ex.undef, sg], s: ex.node.s, e: ex.node.e,
              fix: sg ? { kind: 'line', label: sg, newLine: L.raw.slice(0, ex.node.s) + sg + L.raw.slice(ex.node.e) } : { kind: 'insert', label: ex.undef + ' = 1', line: ex.undef + ' = 1' } });
          }
        } else if (ex.dep) { if (!quiet) L.pending = ex.dep; }
        else if (!ex.pre && !quiet) L.errs.push({ code: ex.code || 'syntax', args: ex.args || [], s: ex.s == null ? L.exprS : ex.s, e: ex.e == null ? L.exprE : ex.e });
      }
      stack.pop();
      r.state = 'done';
    }
    for (const L of defs.values()) if (!st.has(L.name)) run(L);
    const vals = new Map();
    for (const [n, r] of st) if (!r.failed) vals.set(n, r.val);
    return vals;
  }

  function build(text, o) {
    o = o || {};
    const Ls = String(text || '').split('\n').map(analyzeLine);
    const defs = new Map();
    for (const L of Ls) {
      if (L.kind !== 'assign') continue;
      if (defs.has(L.name)) { const f = defs.get(L.name); L.errs.push({ code: 'duplicate', args: [L.name, f.i + 1], s: L.nameS, e: L.nameE, fix: { kind: 'del', label: '' } }); L.preErr = true; }
      else { if (L.errs.length) L.preErr = true; defs.set(L.name, L); }
    }
    const seen = new Map();
    for (const L of defs.values()) {
      const key = [...L.name].map((c) => LOOK[c] || c).join('');
      if (seen.has(key)) { const P = seen.get(key); L.warns.push({ code: 'lookalike', args: [L.name, P.name, P.i + 1], s: L.nameS, e: L.nameE }); }
      else seen.set(key, L);
    }
    const vals = evaluate(defs, o.override || null, false, o.parent || null);
    const nErr = Ls.reduce((a, L) => a + L.errs.length, 0), nWarn = Ls.reduce((a, L) => a + L.warns.length, 0);
    return { Ls, defs, vals, nErr, nWarn, text: String(text || '') };
  }
  /** The same definitions with other values for some numbers (sweep); no messages. */
  function revalue(model, override, parent) { return evaluate(model.defs, override, true, parent || null); }

  /** How to show a value on its line: in the unit written there when it fits, else in SI. */
  function dispVal(L, v) {
    if (L && L.unit && (L.constant || E.dimEq(v.d, L.unit.d))) return { x: v.s / L.unit.f, u: L.unitSrc, chk: !L.constant };
    return { x: v.s, u: U.dimStr(v.d), chk: false };
  }
  function fmtLit(v, step) {
    const dec = step ? Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) : 4;
    let s = (+v.toFixed(Math.min(6, dec))).toString();
    if (dec > 6 || /e/.test(s)) s = String(+v.toPrecision(4));
    return s;
  }
  /** The text with the number of line i replaced by v (alignment and comment kept). */
  function setLiteral(model, i, v, step) {
    const L = model.Ls[i];
    if (!L || !L.isNum) return model.text;
    const raw = L.raw, s = fmtLit(v, step), oldLen = L.numE - L.numS;
    let after = raw.slice(L.numE);
    const diff = s.length - oldLen;
    if (diff < 0) after = ' '.repeat(-diff) + after;
    else if (diff > 0) { const sp = /^ */.exec(after)[0].length; after = after.slice(Math.min(diff, Math.max(0, sp - 1))); }
    const ls = model.text.split('\n');
    ls[i] = raw.slice(0, L.numS) + s + after;
    return ls.join('\n');
  }
  /** Evaluate a block's expression with the parameter values: { v } or { err: {code, args, s, e} }. */
  function evalExpr(src, vals, extra) {
    try {
      const ast = E.parse(String(src));
      const v = E.evalStatic(ast, (name, node) => {
        if (extra && name in extra) return extra[name];
        if (!vals.has(name)) throw { code: E.nameErr(name, 'undef'), args: [name], s: node.s, e: node.e };
        return vals.get(name);
      });
      return { v, ast };
    } catch (ex) { return { err: { code: ex.code || 'syntax', args: ex.args || [], s: ex.s, e: ex.e } }; }
  }

  BQ.params = { build, revalue, analyzeLine, splitComment, dispVal, setLiteral, fmtLit, evalExpr, suggest, RESERVED };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
