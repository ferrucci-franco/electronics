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
// the diode and its series resistor: a non-linear algebraic loop, against the closed form of the circuit
// (Lambert's function W: i = (Vt/R)·W(x) − Is, with x = (Is·R/Vt)·exp((ve + Is·R)/Vt))
{
  BQ.lang = 'fr';
  // W from ln(x), so that a large argument (a source of 50 V gives x = e^1934) does not overflow
  const lambertWln = (Lx) => { if (Lx < 0) { const x = Math.exp(Lx); let w = x; for (let k = 0; k < 60; k++) { const e = Math.exp(w), f = w * e - x; w -= f / (e * (w + 1) - (w + 2) * f / (2 * w + 2)); } return w; } let w = Lx > 1 ? Lx - Math.log(Lx) : 0.6; for (let k = 0; k < 80; k++) w -= (w + Math.log(w) - Lx) / (1 + 1 / w); return w; };
  ok('W(1) = 0.567143…, W(e) = 1, W(10⁻⁹) = 10⁻⁹ − 10⁻¹⁸, W(e^1000) + ln W = 1000', Math.abs(lambertWln(0) - 0.5671432904097838) < 1e-14 && Math.abs(lambertWln(1) - 1) < 1e-14 && Math.abs(lambertWln(Math.log(1e-9)) - (1e-9 - 1e-18)) < 1e-23 && Math.abs(lambertWln(1000) + Math.log(lambertWln(1000)) - 1000) < 1e-11, [lambertWln(0), lambertWln(1), lambertWln(Math.log(1e-9)), lambertWln(1000)]);
  const Is = 1e-12, Vt = 0.02585, R = 1000, exact = (ve) => (Vt / R) * lambertWln(Math.log(Is * R / Vt) + (ve + Is * R) / Vt) - Is;
  for (const method of ['auto', 'rk4']) {
    const m = BQ.examples.list().find((e) => e.id === 'diode').build(), c = BQ.engine.compile(m, { tEnd: 0.04 });
    ok('diode (' + method + '): one loop of one unknown, solved, nothing refused', c.errors.length === 0 && c.loops.length === 1 && c.loops[0].unknowns === 1 && c.loops[0].blocks.length === 3, [c.errors, c.loops.length]);
    const r = BQ.engine.simulate(c.sys, { tEnd: 0.04, method, h: 2e-5 }), Y = (nm) => r.Y[c.sys.signals.find((q) => q.name === nm).idx], ve = Y('ve'), vd = Y('vd'), i = Y('i'), vR = Y('vR');
    let wi = 0, wk = 0, wr = 0, imax = 0, vdmax = 0, imin = 0;
    for (let k = 0; k < r.t.length; k++) { const ie = exact(ve[k]); wi = Math.max(wi, Math.abs(i[k] - ie) / (Math.abs(ie) + 1e-9)); wk = Math.max(wk, Math.abs(ve[k] - vd[k] - vR[k])); wr = Math.max(wr, Math.abs(vR[k] - R * i[k])); imax = Math.max(imax, i[k]); imin = Math.min(imin, i[k]); vdmax = Math.max(vdmax, vd[k]); }
    ok('diode (' + method + '): the current is the exact one at every sample (relative error < 10⁻⁸)', !r.error && wi < 1e-8, [r.error, wi]);
    ok('diode (' + method + '): ve = vd + vR and vR = R·i hold at every sample', wk < 1e-12 && wr < 1e-12, [wk, wr]);
    ok('diode (' + method + '): 4.43 mA and 0.574 V at the peak, −1 pA when blocked', Math.abs(imax - 4.4259e-3) < 2e-7 && Math.abs(vdmax - 0.57415) < 2e-5 && Math.abs(imin + 1e-12) < 1e-15, [imax, vdmax, imin]);
    ok('diode (' + method + '): a few iterations per solution', r.stats.loopIters / r.stats.loopSolves < 6, r.stats.loopIters / r.stats.loopSolves);
  }
  // a source of 50 V and of 0.2 V: same loop, same accuracy
  for (const Vm of ['50', '0.2']) {
    const m = BQ.examples.list().find((e) => e.id === 'diode').build(); m.params = m.params.replace('Vm = 5 [V]', 'Vm = ' + Vm + ' [V]');
    const c = BQ.engine.compile(m, { tEnd: 0.04 }), r = BQ.engine.simulate(c.sys, { tEnd: 0.04, method: 'auto' }), ve = r.Y[c.sys.signals.find((q) => q.name === 've').idx], i = r.Y[c.sys.signals.find((q) => q.name === 'i').idx];
    let wi = 0, vmax = 0; for (let k = 0; k < r.t.length; k++) { const ie = exact(ve[k]); wi = Math.max(wi, Math.abs(i[k] - ie) / (Math.abs(ie) + 1e-9)); vmax = Math.max(vmax, ve[k]); }
    ok('diode with a source of ' + Vm + ' V: exact too', !r.error && Math.abs(vmax - +Vm) < 1e-9 && wi < 1e-8, [r.error, vmax, wi]);
  }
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
