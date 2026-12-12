/* The equation of a quantity (a node voltage, a voltage or current of a component) as a function of the inputs
 * of the circuit, its independent sources:
 *
 *     y = k1·u1 + k2·u2 + … + c
 *
 * A linear circuit (resistors, sources, dependent sources, ideal op-amp in its linear region) gives exactly that,
 * with c = 0 (superposition). A piecewise-linear one (ideal and constant-drop diodes, simple transistor,
 * saturating op-amp or dependent source) gives it too while every device stays in its present state (region):
 * the constant c then comes from the drops of the devices (V_γ, V_BE, V_sat…). The coefficients are found by
 * superposition with the states fixed: c with every input at zero, k_i = y(u_i = 1, the others 0) − c; exact.
 * Where the equation holds: for each input, the others kept at their present value, the interval in which no
 * device changes state (found by the solver itself, by steps and bisection), and which device changes at each
 * end. With exponential models (Shockley diode, Ebers-Moll transistor, square-law MOSFET, real lamp) there is no
 * such equation: the slopes at the operating point are given instead (the tangent, a local linearization).
 *
 * Only the changes that matter are limits: a device changing state where the equation of the quantity stays the
 * same (an op-amp saturating after the point measured) is passed by, the search going on to the next change.
 *
 * compute(circuit, measure, opts) → { y0, c, terms: [{ id, name, unit, k, u }], approx, pwl, ranges, unit }
 *   measure(res, net, circuit) → the quantity in a solution;  opts: { tempC, unit ('V' | 'A'), ranges: bool,
 *   self: the id of the source when the quantity is its own value (V of a voltage source, I of a current
 *   source): y = u, always, nothing more to say }
 *   or { error: 'nosol' | 'nomeas' | 'power' | 'noinput' } */
(function (root) {
  'use strict';
  const DCS = root.DCS;
  const C = DCS.comp;
  const N = DCS.netlist || (typeof require !== 'undefined' ? require('./netlist.js') : null);
  const S = DCS.solver || (typeof require !== 'undefined' ? require('./solver.js') : null);

  const isInput = (c) => c.type === 'vsource' || c.type === 'isource';
  // the elements with a smooth (exponential, power-law) model: no exact affine equation
  const smooth = (el) => (el.type === 'D' && el.model === 'exact') || (el.type === 'Q' && el.model === 'em') || (el.type === 'M' && el.model === 'sq') || el.type === 'LMP';
  // a typical size of an input, for the steps and the tolerances
  const typ = (u, unit) => Math.max(Math.abs(u), unit === 'A' ? 1e-3 : 1);

  function compute(circuit, measure, opts) {
    opts = opts || {};
    if (opts.unit === 'W') return { error: 'power' };
    const net = N.build(circuit);
    const ckt = net.ckt;
    const sopts = { tempC: opts.tempC };
    const res0 = S.solve(ckt, Object.assign({ prevStates: opts.prevStates, prevV: opts.prevV }, sopts));
    if (!res0.ok) return { error: 'nosol' };
    const y0 = measure(res0, net, circuit);
    if (!isFinite(y0)) return { error: 'nomeas' };
    const ins = circuit.comps.filter(isInput).filter(c => ckt.elements.some(el => el.id === c.id && (el.type === 'V' || el.type === 'I')));
    if (!ins.length) return { error: 'noinput' };
    const states = res0.states || {};
    const pwl = Object.keys(states).length > 0;
    const inputs = ins.map(c => ({ id: c.id, name: c.name, unit: c.type === 'vsource' ? 'V' : 'A', u: C.srcValue(c), key: c.type === 'vsource' ? 'V' : 'I' }));
    // the circuit with some inputs set (the netlist is the same: only the values of the source elements change)
    const withInputs = (vals) => ({ nodeCount: ckt.nodeCount, elements: ckt.elements.map(el => (vals.has(el.id) ? Object.assign({}, el, { [el.type]: vals.get(el.id) }) : el)) });
    const frozen = (vals) => { const r = S.solveStates(withInputs(vals), states, sopts); return r.ok ? measure(r, net, circuit) : NaN; };
    const full = (vals, st, v) => S.solve(withInputs(vals), Object.assign({ prevStates: st, prevV: v, budget: 400 }, sopts));
    const out = { y0, unit: opts.unit || 'V', pwl, approx: false, ranges: null };
    // (the value of a source itself)
    const me = opts.self ? inputs.find(i => i.id === opts.self) : null;
    if (me) return Object.assign(out, { self: true, pwl: false, c: 0, terms: [Object.assign({}, me, { k: 1 })], zeroInputs: [], inputs: [me] });

    let c = NaN, ks = null;
    if (!ckt.elements.some(smooth)) {
      const zero = new Map(inputs.map(i => [i.id, 0]));
      c = frozen(zero);
      ks = inputs.map(i => frozen(new Map(zero).set(i.id, 1)) - c);
      // (the superposition must give back the present value: otherwise not an affine circuit)
      const back = c + ks.reduce((a, k, j) => a + k * inputs[j].u, 0);
      const scale = Math.max(Math.abs(y0), Math.abs(c), ...ks.map((k, j) => Math.abs(k) * typ(inputs[j].u, inputs[j].unit)), 1e-12);
      if (!isFinite(back) || Math.abs(back - y0) > 1e-6 * scale) ks = null;
    }
    if (!ks) {
      // the tangent at the operating point: centred differences with the full (nonlinear) solver
      out.approx = true;
      ks = inputs.map((i) => {
        const h = 1e-4 * typ(i.u, i.unit);
        const at = (u) => { const r = full(new Map([[i.id, u]]), states, res0.v); return r.ok ? measure(r, net, circuit) : NaN; };
        return (at(i.u + h) - at(i.u - h)) / (2 * h);
      });
      if (ks.some(k => !isFinite(k))) return { error: 'nosol' };
      c = y0 - ks.reduce((a, k, j) => a + k * inputs[j].u, 0);
    }
    // the terms that count (a coefficient that is only rounding is zero)
    const size = Math.max(Math.abs(y0), ...ks.map((k, j) => Math.abs(k) * typ(inputs[j].u, inputs[j].unit)), 1e-15);
    // (nor what is below an absolute floor: the leakage of a device that is off, through the tiny conductance the
    // solver keeps across it so that no node floats, about 1 pA per volt: below 1 nA, 1 µV)
    const floor = Math.max(1e-9 * size, out.unit === 'A' ? 1e-9 : 1e-6);
    out.terms = inputs.map((i, j) => Object.assign({}, i, { k: ks[j] })).filter(tm => Math.abs(tm.k) * typ(tm.u, tm.unit) > floor);
    out.c = Math.abs(c) > floor ? c : 0;
    out.zeroInputs = inputs.filter(i => !out.terms.some(tm => tm.id === i.id)).map(i => i.name);
    // (the inputs it does not depend on also decide the region: theirs too, after those of the terms)
    out.inputs = out.terms.concat(inputs.filter(i => !out.terms.some(tm => tm.id === i.id)));
    if (pwl && !out.approx && opts.ranges !== false) {
      // the equation in other states of the devices: the same as this one (c and every k)?
      const tol = Math.max(1e-6 * size, out.unit === 'A' ? 1e-9 : 1e-6);
      const sameEq = (st) => {
        const fz = (vals) => { const r = S.solveStates(withInputs(vals), st, sopts); return r.ok ? measure(r, net, circuit) : NaN; };
        const zero = new Map(inputs.map(i => [i.id, 0]));
        const c2 = fz(zero);
        if (!isFinite(c2) || Math.abs(c2 - c) > tol) return false;
        return inputs.every((i, j) => { const k2 = fz(new Map(zero).set(i.id, 1)) - c2; return isFinite(k2) && Math.abs(k2 - ks[j]) * typ(i.u, i.unit) <= tol; });
      };
      out.ranges = ranges(out.inputs, states, res0, full, sameEq);
    }
    return out;
  }

  /* For each input (the others at their present value): the interval of its values in which every device keeps
   * its present state. Outwards by doubling steps, then bisection at the first change; the device that changes
   * (and its new state) is given for each end. */
  function ranges(terms, states, res0, full, sameEq) {
    const ids = Object.keys(states);
    // (a solution in other states than ref: the first device that changed, and the states it has)
    const changed = (r, ref) => {
      if (!r.ok) return { id: null, st: null };
      for (const id of ids) if (r.states[id] !== ref[id]) return { id, st: r.states[id] || null, states: r.states, v: r.v };
      return null;
    };
    const out = {};
    for (const tm of terms.slice(0, 6)) {
      const u0 = tm.u, T = typ(u0, tm.unit);
      const side = (dir) => {
        let ref = states, refV = res0.v, from = u0;
        // (a change that leaves the equation as it is: from there on, the next one; a few at most)
        for (let hop = 0; hop < 8; hop++) {
          let good = from, d = 0.05 * T, bad = null, who = null;
          // (no further than a thousand times the size of the input: beyond, a "limit" would be the solver
          // giving up at megavolts, not a device of the circuit)
          for (let n = 0; n < 24 && d <= 1e3 * T; n++) {
            const u = from + dir * d;
            const w = changed(full(new Map([[tm.id, u]]), ref, refV), ref);
            if (w) { bad = u; who = w; break; }
            good = u; d *= 2;
          }
          if (bad === null) return { at: null };
          for (let n = 0; n < 40 && Math.abs(bad - good) > 1e-7 * T; n++) {
            const m = (good + bad) / 2;
            const w = changed(full(new Map([[tm.id, m]]), ref, refV), ref);
            if (w) { bad = m; who = w; } else good = m;
          }
          // (a limit at zero within the precision of the search is zero: not "−191 nV")
          let at = (good + bad) / 2;
          if (Math.abs(at) < 1e-6 * T) at = 0;
          if (!who.id) return { at, who: { id: who.id, st: who.st } };
          // (the states just past the change, not at the point found by the bisection: exactly at a boundary a
          // device may be in neither state, e.g. both diodes of a precision rectifier off at 0 V, or in a region
          // too narrow to be seen, e.g. a transistor going from cut-off straight to saturation; the region named
          // is the one past the limit)
          const past = changed(full(new Map([[tm.id, bad + dir * 1e-5 * T]]), ref, refV), ref) || who;
          const named = past.id ? { id: past.id, st: past.st } : { id: who.id, st: who.st };
          if (!sameEq || !past.id || !sameEq(past.states)) return { at, who: named };
          ref = past.states; refV = past.v; from = bad + dir * 1e-5 * T;
        }
        return { at: null };
      };
      const lo = side(-1), hi = side(1);
      out[tm.id] = { lo: lo.at, hi: hi.at, loWho: lo.who, hiWho: hi.who };
    }
    return out;
  }

  /* ---------- the equation written (HTML) ----------
   * yHtml: the name of the quantity; t: the translation function; stateName(id, state): the name of a region
   * (U1 saturation +…). A number with 4 significant digits, the decimal comma of the language (DCS.units). */
  const esc = (x) => String(x).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const nameHtml = (n) => esc(n).replace(/_(\w+)/, '<sub>$1</sub>');
  function coef(k, yu, uu) {
    const U = DCS.units;
    if (yu === uu) {
      // a ratio (V/V, A/A): a plain number
      const a = Math.abs(k);
      let s = a >= 1e-3 && a < 1e5 ? String(Number(a.toPrecision(4))) : a.toExponential(3).replace(/e([+-]?)(\d+)/, (m, sg, e) => '·10<sup>' + (sg === '-' ? '−' : '') + e + '</sup>');
      if (U.format(1.5, '').indexOf(',') >= 0) s = s.replace('.', ',');
      return s;
    }
    // a resistance (V/A), a transconductance (A/V): with its unit, in brackets
    return '(' + esc(U.format(Math.abs(k), yu === 'V' ? 'Ω' : 'A/V', { digits: 4, trim: true })) + ')';
  }
  function html(r, yHtml, t, stateName) {
    const U = DCS.units;
    // (no equation: said with the name of the quantity, the notes of several quantities being one under the other)
    if (r.error) return `<div class="eq-note">${yHtml}: ${t(r.error === 'nosol' ? 'eq_nosol_c' : 'eq_' + r.error)}</div>`;
    const yu = r.unit;
    let f = '';
    r.terms.forEach((tm, j) => {
      const neg = tm.k < 0;
      const one = yu === tm.unit && Math.abs(Math.abs(tm.k) - 1) < 5e-5;
      const sign = j ? (neg ? ' − ' : ' + ') : (neg ? '−' : '');
      f += sign + (one ? '' : coef(tm.k, yu, tm.unit) + '·') + '<i>' + nameHtml(tm.name) + '</i>';
    });
    if (r.c || !r.terms.length) {
      const cs = U.format(Math.abs(r.c), yu, { digits: 4 });
      f += r.terms.length ? (r.c < 0 ? ' − ' : ' + ') + esc(cs) : (r.c < 0 ? '−' : '') + esc(cs);
    }
    let out = `<div class="eq-f">${yHtml} ${r.approx ? '≈' : '='} ${f}</div>`;
    // (the value of a source itself: nothing to add)
    if (r.self) return out;
    const notes = [];
    if (r.approx) notes.push(t('eq_approx'));
    else if (!r.pwl) notes.push(t('eq_linear'));
    else if (r.ranges) {
      const ids = Object.keys(r.ranges);
      const who = (w) => (!w ? '' : w.id ? stateName(w.id, w.st) : t('eq_nosol'));
      // (an input with no limit on either side: no line, nothing to say)
      const lines = ids.filter(id => r.ranges[id].lo != null || r.ranges[id].hi != null).map((id) => {
        const g = r.ranges[id], tm = r.inputs.find(q => q.id === id), x = '<i>' + nameHtml(tm.name) + '</i>';
        const v = (u) => esc(U.format(u, tm.unit, { digits: 3 }));
        let s;
        if (g.lo == null && g.hi == null) s = t('eq_any', { x });
        else if (g.lo == null) s = `${x} &lt; ${v(g.hi)}`;
        else if (g.hi == null) s = `${x} &gt; ${v(g.lo)}`;
        else s = `${v(g.lo)} &lt; ${x} &lt; ${v(g.hi)}`;
        const ends = [];
        if (g.lo != null && g.loWho) ends.push(t('eq_below') + ' ' + who(g.loWho));
        if (g.hi != null && g.hiWho) ends.push(t('eq_above') + ' ' + who(g.hiWho));
        return s + (ends.length ? ` <span class="eq-who">(${ends.join('; ')})</span>` : '');
      });
      if (lines.length === 1) notes.push(t('eq_valid') + ' ' + lines[0]);
      else if (lines.length) notes.push(t('eq_valid_each') + '<br>' + lines.join('<br>'));
      else notes.push(t('eq_anyval'));
    }
    if (r.zeroInputs && r.zeroInputs.length) notes.push(t('eq_nodep') + ' ' + r.zeroInputs.map(n => '<i>' + nameHtml(n) + '</i>').join(', '));
    if (notes.length) out += `<div class="eq-note">${notes.join('<br>')}</div>`;
    return out;
  }

  /* the note said once under the equations of several quantities: the range of an input holds with the other
   * inputs at their present value (only when some equation has a range and the circuit more than one input) */
  function othersNote(rs, t) {
    const need = rs.some(r => r && !r.error && !r.self && r.ranges && (r.inputs || []).length > 1 && Object.keys(r.ranges).some(id => r.ranges[id].lo != null || r.ranges[id].hi != null));
    return need ? `<div class="eq-note eq-others">${t('eq_others')}</div>` : '';
  }

  const api = { compute, isInput, html, othersNote };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else DCS.equation = api;
})(typeof window !== 'undefined' ? window : globalThis);
