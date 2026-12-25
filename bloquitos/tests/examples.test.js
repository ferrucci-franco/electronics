// Every example compiles and runs without error or warning, in the three languages; and the interface
// texts exist in the three languages.  Run: node tests/examples.test.js
'use strict';
const fs = require('fs'), path = require('path');
for (const f of ['expr', 'units', 'params', 'blocks', 'eig', 'engine', 'i18n', 'examples']) require('../js/' + f + '.js');
const BQ = globalThis.BQ;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };

for (const lang of ['fr', 'en', 'es']) {
  BQ.lang = lang;
  for (const ex of BQ.examples.list()) {
    const m = ex.build(), id = lang + ':' + ex.id;
    ok(id + ' title', ex.title().length > 3 && ex.desc().length > 10);
    const pm = BQ.params.build(m.params);
    ok(id + ' params without error', pm.nErr === 0, pm.Ls.filter((L) => L.errs.length).map((L) => [L.raw, L.errs[0].code]));
    ok(id + ' params without warning', pm.nWarn === 0, pm.Ls.filter((L) => L.warns.length).map((L) => [L.raw, L.warns[0].code, L.warns[0].args]));
    const tEnd = +m.sim.tEnd, c = BQ.engine.compile(m, { pm, tEnd });
    ok(id + ' compiles', !!c.sys, c.errors);
    if (!c.sys) continue;
    const res = BQ.engine.simulate(c.sys, { tEnd, method: 'auto', h: 0.01 });
    ok(id + ' runs', !res.error && Math.abs(res.t[res.t.length - 1] - tEnd) < 1e-9, res.error);
    ok(id + ' finite', res.Y.every((Y) => Y.every(isFinite)));
    for (const k of m.plots[0].sigs.concat([m.plots[0].px, m.plots[0].py].filter(Boolean))) {
      const [b, a, n] = k.split(':');
      ok(id + ' plotted signal ' + k, c.sys.signals.some((s) => s.block === b && (a === 'h' ? s.hidden && s.name === n : !s.hidden && s.k === +a)));
    }
    if (m.sweep && m.sweep.on) {
      const L = pm.defs.get(m.sweep.key);
      ok(id + ' sweep key is a number', !!(L && L.isNum));
      for (const v of String(m.sweep.txt).split(';').map(Number)) {
        const vals = BQ.params.revalue(pm, { [m.sweep.key]: v }), cc = BQ.engine.compile(m, { pm, vals, tEnd });
        ok(id + ' sweep ' + v, !!cc.sys && !BQ.engine.simulate(cc.sys, { tEnd, method: 'auto' }).error);
      }
    }
  }
}
// the two writings of the state equations give the same curve
{
  BQ.lang = 'fr';
  const m = BQ.examples.list().find((e) => e.id === 'ss').build(), c = BQ.engine.compile(m, { tEnd: 6 }), r = BQ.engine.simulate(c.sys, { tEnd: 6, method: 'auto' });
  const a = r.Y[c.sys.signals.find((s) => s.block === 'b2' && s.k === 0).idx], b = r.Y[c.sys.signals.find((s) => s.block === 'b3' && s.k === 0).idx];
  let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  ok('equations ≡ matrices', d < 1e-5, d);
}
// texts: three languages for every key, same placeholders; every key used by the code exists
const K = BQ.i18n.K;
for (const k in K) {
  ok('i18n ' + k + ' has 3 languages', Array.isArray(K[k]) && K[k].length === 3 && K[k].every((s) => typeof s === 'string' && s.length > 0));
  const ph = (s) => (s.match(/\{\d\}/g) || []).sort().join('');
  ok('i18n ' + k + ' placeholders', ph(K[k][0]) === ph(K[k][1]) && ph(K[k][0]) === ph(K[k][2]), K[k]);
}
const used = new Set();
for (const f of ['app', 'editor', 'panel', 'bloc', 'plots', 'textedit']) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
  // every string literal inside a call t( … ), including both branches of a condition
  const re = /\bt\(/g; let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1, s = '';
    while (i < src.length && depth > 0) { const ch = src[i]; if (ch === '(') depth++; else if (ch === ')') depth--; if (depth > 0) s += ch; i++; }
    for (const q of s.matchAll(/'([a-zA-Z0-9]+(?:_[A-Za-z0-9]+)*_?)'\s*(\+)?/g)) { if (q[2] || q[1].endsWith('_')) used.add(q[1] + '*'); else if (q[1].includes('_') || K[q[1]]) used.add(q[1]); }
  }
}
const D = BQ.blocks.DEFS, fam = {
  'bt_*': Object.keys(D), 'bd_*': Object.keys(D).filter((x) => x !== 'src'), 'src_*': BQ.blocks.SRC_KINDS, 'srcd_*': BQ.blocks.SRC_KINDS, 'fam_*': BQ.blocks.FAMILIES,
  'tab_*': ['bloc', 'params', 'plots', 'sim'], 'style_*': ['temporel', 'laplace', 'din'], 'meth_*': ['auto', 'rk4', 'euler'], 'dom_*': ['all'].concat(BQ.units.DOMAINS),
  'sf_*': [...new Set(Object.values(BQ.blocks.SRC_FIELDS).flat().map((x) => x[0]).filter((x) => x !== 'fT'))].concat(['f', 'T']),
  'dock_*': ['bottom', 'side'],
  'fx_*': ['sqrt', 'abs', 'sign', 'exp', 'ln', 'log10', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'min', 'max', 'mod', 'floor', 'ceil', 'round', 'step', 'ramp', 'u', 'un', 't', 'arith', 'pow', 'par', 'cmp', 'logic', 'pi', 'e', 'ex1', 'ex2', 'ex3', 'ex4', 'ex5', 'g_var', 'g_op', 'g_const', 'g_fn', 'g_ex'],
  'sh_*': ['steps', 'events', 'loops', 'methods', 'dt', 'auto', 'rk4', 'euler', 'auto_pro', 'rk4_pro', 'euler_pro', 'auto_con', 'rk4_con', 'euler_con'],
  'errs_*': ['undef', 'cycle', 'dup', 'unit', 'novalue', 'comma', 'syntax'],
  'err_run_*': ['nan', 'diverge', 'toomany', 'stepsmall', 'zeno', 'chatter', 'algsing', 'algconv'],
  'ssq_w_*': ['product', 'division', 'power', 'function', 'logic', 'time', 'affine', 'matrix', 'noinput', 'errors'],
  'err_*': ['char', 'incomplete', 'paren', 'bracket', 'unexpected', 'div0', 'matmul', 'matsize', 'matop', 'fn', 'arity', 'fnmat', 'domain', 'matnest', 'matempty', 'matrow', 'syntax', 'matrun', 'dimsum', 'dimexp', 'dimargs', 'dimfn',
    'namedigit', 'name', 'line', 'reserved', 'novalue', 'bracketextra', 'unitbracket', 'afterunit', 'comma', 'unitnobracket', 'cycle', 'undef', 'undefsug', 'duplicate', 'tparam', 'unitempty', 'unitunknown', 'unitmismatch', 'lookalike',
    'period', 'duty', 'trise', 'tfall', 'tflat', 'tperiod', 'order', 'fsfc', 'fricint', 'tablefmt', 'tabledup', 'needscalar', 'ssname', 'ssdup', 'ssline', 'ssnostate', 'ssempty', 'ssloop', 'ssabc', 'sssize', 'unconnected', 'algloop', 'algloop_jump', 'algloop_smp', 'algloop_der', 'empty', 'internal'],
};
for (const u of used) {
  if (u.endsWith('*')) { ok('i18n family ' + u + ' is known to the test', !!fam[u], u); for (const x of fam[u] || []) ok('i18n ' + u.slice(0, -1) + x, !!K[u.slice(0, -1) + x]); }
  else ok('i18n key ' + u, !!K[u]);
}
// every error code that the engine can produce has its message
for (const f of ['expr', 'params', 'blocks', 'engine']) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
  for (const q of src.matchAll(/(?:\berr|fail|warn|bad)\((?:'[A-Za-z0-9]+', )?'([a-z0-9]+)'|code: '([a-zA-Z0-9]+)'/g)) { const code = q[1] || q[2]; ok('message for error ' + code + ' (' + f + ')', !!K['err_' + code] || !!K['err_run_' + code], code); }
}
console.log(fails ? fails + ' FAILED of ' + count : 'examples and texts: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
