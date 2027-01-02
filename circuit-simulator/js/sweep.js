/* DC sweep (transfer characteristic): the chosen quantities (node voltages, the V, I or P of components) plotted
 * against one value of a component (a source voltage, a resistance, β…) that goes from a value to another.
 * First what is measured: a wire (its node voltage, the node gets a letter A, B… if it has no name, or its
 * current) or a component (one of its quantities), from the selection toolbar; then what varies: a tap on a
 * component.
 * Optionally a family (one curve for each of a few values of a second value) and the regions of a nonlinear
 * component (cut-off / active / saturation, on / off…) shaded under the curves.
 * The sweep is part of the circuit (circuit.sweep, kept with the tab, the file and the share link):
 *   { x: { id, key, from, to, log } | null, ys: [{ n: [x, y], c } | { id, q, c } | { wi: [x1, y1, x2, y2], nm, c }],
 *     (c: colour slot; wi: the current of a wire, read from (x1, y1) to (x2, y2), named nm: W1, W2…)
 *     f: { id, key, vals: [..] } (family, optional), z: id | '' (regions: a component, none; absent: automatic),
 *     t: 1 (the same quantities against time, over two periods of the varying sources; x may then be null) }
 * Every point is solved from the solution of the previous one (continuation), there and back (hysteresis).
 * A dashed line marks the value the circuit has now; dragging on the plot sets that value in the circuit. */
(function (root) {
  'use strict';
  const DCS = root.DCS;
  const C = DCS.comp, N = DCS.netlist, S = DCS.solver, U = DCS.units;
  const NPTS = 201, NLIVE = 61, NFAM = 121, MAXFAM = 6, NT = 241, NTLIVE = 97;

  // the names of the values, written for the axis (the part after _ is a subscript)
  const PNAME = {
    R: 'R', V: 'V', I: 'I', beta: 'β', alpha: 'α', k: 'k', Vf: 'V_γ', rd: 'r_d', Is: 'I_S', N: 'n', Vbr: 'V_BR', Vz: 'V_Z', rz: 'r_z',
    Imax: 'I_max', Vn: 'V_n', Pn: 'P_n', Vth: 'V_th', Ron: 'R_on', K: 'K', lambda: 'λ', Vbe: 'V_BE', Vcesat: 'V_CEsat', betaR: 'β_R', VA: 'V_A', Vpos: '+V_sat', Vneg: '−V_sat',
    VfR: 'V_γR', VfG: 'V_γG', VfB: 'V_γB'
  };
  // the values of a component that can be swept: its numeric properties shown now (the main one first)
  function params(c, circuit) {
    const T = C.TYPES[c.type];
    if (!T) return [];
    const out = [];
    for (const d of T.props) {
      if (d.key === 'alpha') { out.push({ key: 'alpha', unit: '', min: 0, max: 1 }); continue; }
      if (d.type || (d.show && !d.show(c))) continue;
      const unit = typeof d.unit === 'function' ? d.unit(c, circuit) : (d.unit || '');
      out.push({ key: d.key, unit, min: d.min, max: d.max });
    }
    const main = DCS.app && DCS.app.valueKey ? DCS.app.valueKey(c) : null;
    out.sort((a, b) => (b.key === main) - (a.key === main));
    return out;
  }
  // "V1" for the main value of a source or a resistor, "β (Q1)" otherwise
  function paramName(c, key) {
    const main = { resistor: 'R', vsource: 'V', isource: 'I' }[c.type];
    return key === main ? c.name : (PNAME[key] || key) + ' (' + c.name + ')';
  }
  // a component with one of its values set to x (a varying source swept by its main value: that value, fixed)
  const withVal = (c, key, x) => {
    const p = Object.assign({}, c.props, { [key]: x });
    if (C.waving(c) && key === C.srcKey(c)) p.wave = 'dc';
    return Object.assign({}, c, { props: p });
  };
  // a switch worked by a clock, held as it is at the instant t (now, without t)
  const held = (c, t) => Object.assign({}, c, { props: Object.assign({}, c.props, { hold: C.clkOn(c, t) }) });
  // the value of a component now (a varying source: its value at this instant)
  const valNow = (c, key) => (C.waving(c) && key === C.srcKey(c) ? C.srcValue(c) : +c.props[key]);
  const clampP = (p, v) => Math.max(p.min != null ? p.min : -Infinity, Math.min(p.max != null ? p.max : Infinity, v));
  // the default range: a source from −2|value| to +2|value|, any other value from 0 to twice its value
  function defRange(c, p) {
    if (p.key === 'alpha') return [0, 1];
    const v = +c.props[p.key] || 0;
    let a, b;
    if (p.key === 'V' || p.key === 'I') {
      const m = 2 * Math.abs(v) || (p.key === 'V' ? 10 : 0.01); a = -m; b = m;
      // a varying source: its swing, with a margin (what the circuit goes through)
      const A = C.waving(c) && c.props.wave !== 'square' ? Math.abs(+c.props.amp || 0) : 0;
      if (A > 0) { a = Number((v - 1.25 * A).toPrecision(3)); b = Number((v + 1.25 * A).toPrecision(3)); }
      // a square wave: from its low to its high value, with a margin
      if (C.waving(c) && c.props.wave === 'square') {
        const lo = Math.min(v, +c.props.lo || 0), hi = Math.max(v, +c.props.lo || 0), m = 0.25 * (hi - lo) || 1;
        a = Number((lo - m).toPrecision(3)); b = Number((hi + m).toPrecision(3));
      }
    }
    // a resistance: not from 0 (a short circuit, seldom what is asked, and often a current without limit)
    else if (v > 0 && p.unit === 'Ω') { a = Number((v / 10).toPrecision(3)); b = 2 * v; }
    else if (v > 0) { a = 0; b = 2 * v; }
    else if (v < 0) { a = 2 * v; b = 0; }
    else { a = 0; b = 1; }
    return [clampP(p, a), clampP(p, b)];
  }
  // the default values of a family: half, the value, twice (α: 25, 50, 75 %)
  function defFamily(c, p) {
    if (p.key === 'alpha') return [0.25, 0.5, 0.75];
    const v = +c.props[p.key] || 0;
    const vals = v ? [v / 2, v, 2 * v] : [0, 1, 2];
    return Array.from(new Set(vals.map(x => clampP(p, Number(x.toPrecision(3))))));
  }

  /* A block of an electrotechnics sheet (a three-phase source or load, a capacitor bank, a motor, a load given by
   * its plate…): the netlist makes it of elements, and what is read is what it shows at its terminals. Three
   * branches: the simple voltages V1 V2 V3 of a star (each line to its star point), the compound ones U12 U23 U31,
   * the line currents I1 I2 I3 (a source: those it delivers), the currents J12 J23 J31 of the branches of a Δ, the
   * current of the neutral; one branch: v and i, in the reference directions of the element. */
  const blockOf = (c, net) => (net && net.blocks && net.blocks.get(c.id)) || null;
  const starOf = (blk) => blk.br[0].name.length === 2;
  function blockQs(c, net) {
    const blk = blockOf(c, net), n = c.name;
    if (!blk || blk.br.length !== 3) return null;
    const cn = net.compNodes.get(c.id) || [], out = [], q = (k, lab, u, g) => out.push({ q: k, name: lab + ' (' + n + ')', u, g });
    if (cn.length < 3) return null;
    const pair = (k) => String(k + 1) + ((k + 1) % 3 + 1);
    if (starOf(blk)) for (let k = 0; k < 3; k++) q('V' + (k + 1), 'V_' + (k + 1), 'V', 'V');
    for (let k = 0; k < 3; k++) q('U' + pair(k), 'U_' + pair(k), 'V', 'U');
    for (let k = 0; k < 3; k++) q('I' + (k + 1), 'I_' + (k + 1), 'A', 'I');
    if (!starOf(blk)) blk.br.forEach((b) => q('J' + b.name.slice(1), 'J_' + b.name.slice(1), 'A', 'J'));
    if (cn.length > 3) q('IN', 'I_N', 'A', 'IN');
    out.push({ q: 'p', name: 'P_' + n, u: 'W' });
    return out;
  }
  // how such a quantity is read in a solution (res.el[id].tc: the currents of the terminals of the block)
  function blockGet(c, q, net) {
    const blk = blockOf(c, net);
    if (!blk || q === 'p') return null;
    const cn = net.compNodes.get(c.id) || [], sg = blk.src ? -1 : 1;
    const v = (res, n) => (n ? res.v[n] || 0 : 0);
    const tc = (res, k) => { const r = res.el[c.id]; return r && r.tc ? (r.tc[k] || 0) : NaN; };
    if (blk.br.length === 3) {
      const k = +q[1] - 1;
      if (/^V[123]$/.test(q)) { const b = blk.br[k]; return (res) => v(res, b.n[0]) - v(res, b.n[1]); }
      if (/^U[123][123]$/.test(q)) return (res) => v(res, cn[k]) - v(res, cn[(k + 1) % 3]);
      if (/^I[123]$/.test(q)) return (res) => tc(res, k) * sg;
      if (q === 'IN') return (res) => tc(res, 3) * -sg;
      if (/^J[123][123]$/.test(q)) { const b = blk.br.find((x) => x.name.slice(1) === q.slice(1)); return b ? (res) => (res.el[b.cur] ? res.el[b.cur].i * sg : NaN) : null; }
      return null;
    }
    if (cn.length !== 2) return null;
    const f = C.refs(c);
    if (q === 'v') return (res) => (v(res, cn[0]) - v(res, cn[1])) * (f.refV ? -1 : 1);
    if (q === 'i') return (res) => tc(res, 0) * (f.refI ? -1 : 1);
    return null;
  }
  // the two nodes such a voltage is read between, + first (the phasors chained: js/pview.js)
  function blockNodes(c, q, net) {
    const blk = blockOf(c, net), cn = net.compNodes.get(c.id) || [];
    if (!blk) return null;
    if (blk.br.length === 3) {
      const k = +q[1] - 1;
      if (/^V[123]$/.test(q)) return blk.br[k].n.slice();
      if (/^U[123][123]$/.test(q)) return [cn[k], cn[(k + 1) % 3]];
      return null;
    }
    if (q !== 'v' || cn.length !== 2) return null;
    return C.refs(c).refV ? [cn[1], cn[0]] : [cn[0], cn[1]];
  }
  // the phase of a quantity of a three-phase block (0, 1, 2, 'N'), which gives it its colour; null: none
  const phaseOf = (y) => { const m = y && typeof y.q === 'string' ? /^(?:[VIUJ]([123])[123]?|I(N))$/.exec(y.q) : null; return m ? (m[2] ? 'N' : +m[1] - 1) : null; };
  // (the compound voltages and the currents of the branches of a Δ: a thinner line)
  const thinOf = (y) => !!(y && typeof y.q === 'string' && /^[UJ][123][123]$/.test(y.q));

  // what can be measured on a component (net: the netlist, for the blocks of an electrotechnics sheet)
  function quantities(c, net) {
    const n = c.name, q = (k, lab, u) => ({ q: k, name: lab, u });
    const bq = blockQs(c, net);
    if (bq) return bq;
    switch (c.type) {
      // (the analyser and its clamps: instruments, nothing of their own to plot)
      case 'ground': case 'analyzer': case 'clamp': return [];
      case 'bjt': {
        const p = c.props.pol === 'pnp';
        return [q('vbe', (p ? 'V_EB' : 'V_BE') + ' (' + n + ')', 'V'), q('vce', (p ? 'V_EC' : 'V_CE') + ' (' + n + ')', 'V'),
          q('ib', 'I_B (' + n + ')', 'A'), q('ic', 'I_C (' + n + ')', 'A'), q('p', 'P_' + n, 'W')];
      }
      case 'mosfet': {
        const p = c.props.pol === 'pmos';
        return [q('vgs', (p ? 'V_SG' : 'V_GS') + ' (' + n + ')', 'V'), q('vds', (p ? 'V_SD' : 'V_DS') + ' (' + n + ')', 'V'),
          q('id', 'I_D (' + n + ')', 'A'), q('p', 'P_' + n, 'W')];
      }
      case 'opamp': return [q('vout', 'V_o (' + n + ')', 'V'), q('iout', 'I_o (' + n + ')', 'A'), q('vp', 'V_+ (' + n + ')', 'V'), q('vm', 'V_− (' + n + ')', 'V'), q('vd', 'V_d (' + n + ')', 'V')];
      case 'voltmeter': case 'vsense': return [q('v', 'V_' + n, 'V')];
      case 'ammeter': case 'isense': return [q('i', 'I_' + n, 'A')];
      case 'pot': case 'rgbled': return [q('p', 'P_' + n, 'W')];
      // (a closed switch is a wire: no current of its own to read, unless a clock works it)
      case 'switch': case 'button': return C.driven(c) ? [q('v', 'V_' + n, 'V'), q('i', 'I_' + n, 'A')] : [q('v', 'V_' + n, 'V')];
      // (changeover switch: the voltage between its two contacts, the current entering its common terminal)
      case 'spdt': return C.driven(c) ? [q('v', 'V_AB (' + n + ')', 'V'), q('i', 'I_' + n, 'A')] : [q('v', 'V_AB (' + n + ')', 'V')];
      default: return [q('v', 'V_' + n, 'V'), q('i', 'I_' + n, 'A'), q('p', 'P_' + n, 'W')];
    }
  }
  // a quantity in a solution (v, i in the reference directions the user chose, as on the circuit)
  function qval(res, c, q) {
    const r = res.el[c.id];
    if (c.type === 'spdt') {
      // (its two contacts, when a clock works it and the solution has not been put together)
      const a = res.el[c.id + '#a'], b = res.el[c.id + '#b'];
      const rr = r || (a && b ? { v: b.v - a.v, i: a.tc[0] + b.tc[0] } : null);
      return rr && (q === 'v' || q === 'i') && rr[q] !== undefined ? rr[q] : NaN;
    }
    if (!r) {
      if (q === 'p') { let p = 0, ok = false; for (const k in res.el) if (k.startsWith(c.id + '#')) { p += res.el[k].p; ok = true; } return ok ? p : NaN; }
      return C.isSwitch(c) && q === 'v' ? 0 : NaN;   // a closed switch is a wire
    }
    if (q === 'v' || q === 'i') return r.v === undefined ? NaN : C.signed(c, r)[q];
    if (q === 'p') return r.p;
    return r[q] === undefined ? NaN : r[q];
  }
  /* the current of a wire: y.wi = [x1, y1, x2, y2], a piece of wire and the direction of the current read
   * (positive from (x1, y1) to (x2, y2)); the piece of the drawn wires through its middle, now */
  function wirePiece(net, wi) {
    const mx = (wi[0] + wi[2]) / 2, my = (wi[1] + wi[3]) / 2, dx = wi[2] - wi[0], dy = wi[3] - wi[1];
    for (const w of net.wires) {
      const pts = [[w.x1, w.y1]].concat(net.inner.get(w.id).map(p => [p.x, p.y]), [[w.x2, w.y2]]);
      for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, ay] = pts[k], [bx, by] = pts[k + 1], ux = bx - ax, uy = by - ay;
        if (Math.abs(ux * (my - ay) - uy * (mx - ax)) > 1e-9) continue;
        const d = (mx - ax) * ux + (my - ay) * uy;
        if (d < 0 || d > ux * ux + uy * uy) continue;
        const sg = ux * dx + uy * dy;
        if (!sg) continue;
        return { wid: w.id, k, nd: net.wireNode.get(w.id), sg: sg > 0 ? 1 : -1 };
      }
    }
    return null;
  }
  // its value in a solution (NaN where the wires make a loop: the current is not set by the circuit)
  function wireI(cv, res) {
    if (!res.dressed && DCS.app && DCS.app.dress) DCS.app.dress(res, cv.net);
    const ps = N.wireCurrents(cv.net, res, S, cv.nd).get(cv.wid), p = ps && ps[cv.k];
    return !p || p.loop ? NaN : cv.sg * p.i;
  }
  // (q 'p': the power the wire carries, V·I, its node voltage times its current: the power that goes from one
  // side of the wire to the other, when the current comes back through the ground)
  // the value of a curve in a solution
  function cval(cv, res) {
    if (!cv) return NaN;
    if (cv.get) { if (!res.dressed && DCS.app && DCS.app.dress) DCS.app.dress(res, cv.net); return cv.get(res); }
    if (cv.wid) return cv.q === 'p' ? (cv.nd ? res.v[cv.nd] : 0) * wireI(cv, res) : wireI(cv, res);
    if (cv.node != null) return cv.node ? res.v[cv.node] : 0;
    return qval(res, cv.c, cv.q);
  }
  // a curve: its component (or node, or wire), name and unit; null when it is gone from the circuit
  function curve(y, circuit, net) {
    if (y.wi) {
      const f = net ? wirePiece(net, y.wi) : null;
      return f ? Object.assign(f, { net, q: y.q, name: (y.q === 'p' ? 'P_' : 'I_') + (y.nm || 'W'), u: y.q === 'p' ? 'W' : 'A' }) : null;
    }
    if (y.n) {
      const nd = net ? net.nodeOf(y.n[0], y.n[1]) : null;
      if (nd == null) return null;
      return { node: nd, name: 'V_' + net.nodes[nd].name, u: 'V' };
    }
    const c = circuit.comps.find(k => k.id === y.id);
    const qq = c && quantities(c, net).find(k => k.q === y.q);
    if (!qq) return null;
    const get = net ? blockGet(c, y.q, net) : null;
    return get ? { c, q: y.q, name: qq.name, u: qq.u, get, net, nodes: blockNodes(c, y.q, net) } : { c, q: y.q, name: qq.name, u: qq.u };
  }

  // what a curve measures, as a function of a solution (for the equation of the curve, DCS.equation)
  function measureOf(y) {
    return (res, net, ckt) => {
      return cval(curve(y, ckt, net), res);
    };
  }
  // the name of the region of a device: "U1 saturation +" (an element of the solver: the id of its component,
  // before #); escaped HTML
  function stateName(circuit, id, st) {
    const c = circuit.comps.find(q => q.id === String(id).split('#')[0]);
    const tt = DCS.i18n.t, esc = (x) => String(x).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    if (!c) return esc(st || '');
    const z = zoneable(c) || c.type === 'mosfet' ? zoneSet(c)[st] : null;
    const name = z ? tt(z[0]) : st === 'on' ? tt('sw_z_on') : st === 'off' ? tt('sw_z_off') : (st || '');
    return esc(c.name) + ' ' + esc(name);
  }

  // the components whose regions can be shown, and the regions they go through
  const zoneable = (c) => !!c && (c.type === 'bjt' || c.type === 'mosfet' || c.type === 'opamp' || C.isDiode(c) || (C.isDep(c) && !!c.props.sat));
  const ZONES = {
    bjt: { off: ['region_off', 'muted'], act: ['region_act', 2], sat: ['region_sat', 'err'] },
    mosfet: { off: ['mos_off', 'muted'], ohm: ['mos_ohm', 'err'], sat: ['mos_sat', 2] },
    opamp: { lin: ['sw_z_lin', 2], sp: ['sw_z_sp', 'err'], sn: ['sw_z_sn', 6] },
    diode: { off: ['sw_z_off', 'muted'], on: ['sw_z_on', 2], bd: ['sw_z_bd', 3] }
  };
  // (a saturating dependent source: the same regions as the op-amp)
  const zoneSet = (c) => (C.isDep(c) ? ZONES.opamp : ZONES[c.type] || ZONES.diode);

  function grid(x, n) {
    const out = new Float64Array(n);
    const lg = x.log && x.from > 0 && x.to > 0;
    for (let k = 0; k < n; k++) {
      const f = n > 1 ? k / (n - 1) : 0;
      out[k] = lg ? Math.exp(Math.log(x.from) + f * (Math.log(x.to) - Math.log(x.from))) : x.from + f * (x.to - x.from);
    }
    return out;
  }
  /* The sweep: every point solved from the previous one. It goes there and back: a circuit with memory
   * (positive feedback, a Schmitt trigger) gives two different curves, the hysteresis loop. The way there is
   * swept a second time, starting from the end of the way back, so that both ways have the same history.
   * zid: the component whose state (region) is noted at every point of the way there. */
  function run(circuit, sw, n, tempC, zid) {
    const c = circuit.comps.find(q => q.id === sw.x.id);
    const xs = grid(sw.x, n);
    function pass(order, st) {
      const ys = sw.ys.map(() => new Float64Array(n).fill(NaN));
      const zs = new Array(n).fill(null);
      let prevStates = st ? st.states : {}, prevV = st ? st.v : null;
      for (const k of order) {
        const cx = withVal(c, sw.x.key, xs[k]);
        const ckt = { comps: circuit.comps.map(q => (q === c ? cx : q)), wires: circuit.wires, nodeNames: circuit.nodeNames };
        const net = N.build(ckt);
        const res = S.solve(net.ckt, { prevStates, prevV: prevV && prevV.length === net.ckt.nodeCount ? prevV : null, tempC, budget: 400 });
        if (!res.ok) { prevStates = {}; prevV = null; continue; }
        prevStates = Object.assign({}, prevStates, res.states); prevV = res.v;
        sw.ys.forEach((y, j) => {
          const cv = curve(y, ckt, net);
          if (!cv) return;
          ys[j][k] = cval(cv, res);
        });
        if (zid && res.el[zid]) zs[k] = res.el[zid].state || null;
      }
      return { ys, zs, states: prevStates, v: prevV };
    }
    const up = [...Array(n).keys()], down = up.slice().reverse();
    let fwd = pass(up, null);
    const back = pass(down, fwd);
    // the same curve both ways (up to the solver's rounding): no memory
    const same = (a, b) => a.ys.every((ys, j) => {
      let m = 0;
      for (let k = 0; k < n; k++) if (isFinite(ys[k])) m = Math.max(m, Math.abs(ys[k]));
      const tol = 1e-6 * Math.max(m, 1e-12);
      for (let k = 0; k < n; k++) { const p = ys[k], q = b.ys[j][k]; if (isFinite(p) !== isFinite(q) || (isFinite(p) && Math.abs(p - q) > tol)) return false; }
      return true;
    });
    if (same(fwd, back)) return { xs, ys: fwd.ys, back: null, zs: fwd.zs };
    fwd = pass(up, back);
    return { xs, ys: fwd.ys, back: same(fwd, back) ? null : back.ys, zs: fwd.zs };
  }
  // the whole sweep: one run, or one for each value of the family
  function runAll(circuit, sw, n, tempC, zid) {
    const f = sw.f && sw.f.vals && sw.f.vals.length && circuit.comps.some(c => c.id === sw.f.id) ? sw.f : null;
    if (!f) return { runs: [Object.assign({ fv: null }, run(circuit, sw, n, tempC, zid))] };
    const runs = f.vals.map(fv => {
      const ckt = { comps: circuit.comps.map(q => (q.id === f.id ? withVal(q, f.key, fv) : q)), wires: circuit.wires, nodeNames: circuit.nodeNames };
      return Object.assign({ fv }, run(ckt, sw, n, tempC, null));
    });
    return { runs };
  }

  /* The evolution in time. The sources that vary are slow sines: the plot shows two periods of the slowest one
   * (span), from t0. The circuit is solved at n instants, each from the solution of the previous one; a circuit
   * with memory (Schmitt trigger) is run a second time from the end of the first, so that the picture is the
   * one it settles to. xid: a source whose own value is also noted (the input, for the comparison). */
  function timeSpan(circuit) {
    let T = 0;
    for (const c of circuit.comps) if (C.varying(c)) T = Math.max(T, C.wavePeriod(c));
    return 2 * T;
  }
  function runTime(circuit, ys, t0, span, n, tempC, zid, xid) {
    const ts = new Float64Array(n);
    for (let k = 0; k < n; k++) ts[k] = span * k / (n - 1);
    const xc = xid ? circuit.comps.find(q => q.id === xid) : null;
    const at = (k, st) => {
      const t = t0 + ts[k];
      const ckt = { comps: circuit.comps.map(q => (C.waving(q) ? withVal(q, C.srcKey(q), C.srcValue(q, t)) : C.clocked(q) ? held(q, t) : q)), wires: circuit.wires, nodeNames: circuit.nodeNames };
      const net = N.build(ckt);
      const res = S.solve(net.ckt, { prevStates: st.states, prevV: st.v && st.v.length === net.ckt.nodeCount ? st.v : null, tempC, budget: 400 });
      if (!res.ok) return { st: { states: {}, v: null }, vals: null, z: null };
      const vals = ys.map((y) => {
        return cval(curve(y, ckt, net), res);
      });
      return { st: { states: Object.assign({}, st.states, res.states), v: res.v }, vals, z: zid && res.el[zid] ? res.el[zid].state || null : null };
    };
    function pass(st) {
      const out = ys.map(() => new Float64Array(n).fill(NaN)), zs = new Array(n).fill(null);
      for (let k = 0; k < n; k++) {
        const r = at(k, st);
        st = r.st;
        if (!r.vals) continue;
        r.vals.forEach((v, j) => { out[j][k] = v; });
        zs[k] = r.z;
      }
      return { ys: out, zs, st };
    }
    let a = pass({ states: {}, v: null });
    // the first instant again, coming from the end: another value means memory
    const again = at(0, a.st).vals;
    const differs = !again || again.some((v, j) => {
      const w = a.ys[j][0];
      return isFinite(v) !== isFinite(w) || (isFinite(v) && Math.abs(v - w) > 1e-6 * Math.max(Math.abs(v), Math.abs(w), 1e-9));
    });
    if (differs) a = pass(a.st);
    const xv = xc && C.waving(xc) ? Float64Array.from(ts, (t) => C.srcValue(xc, t0 + t)) : null;
    return { t0, span, ts, ys: a.ys, zs: a.zs, xv };
  }

  function niceStep(span) {
    if (!(span > 0)) return 1;
    const e = Math.pow(10, Math.floor(Math.log10(span))), m = span / e;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
  }

  /* ---------- the window ---------- */
  /* The mean (or the RMS value) of a curve over the whole periods T at the end of its samples (ts, ys):
   * trapezoids; null when the samples cover less than one period. */
  function levelOf(ts, ys, T, rms) {
    const n = ts.length;
    if (n < 2) return null;
    const np = Math.floor((ts[n - 1] - ts[0]) / T + 1e-6);
    if (np < 1) return null;
    const t0 = ts[n - 1] - np * T;
    let k = n - 1;
    while (k > 0 && ts[k - 1] >= t0 - 1e-9 * T) k--;
    let s = 0, w = 0;
    for (; k < n - 1; k++) {
      const a = ys[k], b = ys[k + 1], dt = ts[k + 1] - ts[k];
      if (!isFinite(a) || !isFinite(b) || !(dt > 0)) continue;
      s += (rms ? a * a + b * b : a + b) * dt / 2; w += dt;
    }
    if (!(w > 0)) return null;
    return rms ? Math.sqrt(s / w) : s / w;
  }
  function init(app, ui) {
    const t = (k, p) => app.t(k, p), tp = (k, p) => app.tp(k, p);
    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const sub = (s) => DCS.iv.subHtml(s);
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const btn = (html, fn, cls) => { const b = el('button', 'btn' + (cls ? ' ' + cls : ''), html); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const fmt = (v, u, d) => U.format(v, u, { digits: d || 3 });
    // a value in a text field: the number with its prefix, the unit is written after the field ("4.7k", "−2")
    const fmtNum = (v) => U.format(v, '', { digits: 4, trim: true }).replace(/\s+/g, '');
    const colOf = (k) => { const col = DCS.render.colors(); return k === 'muted' ? col.muted : k === 'err' ? col.err : DCS.iv.slot(k); };
    // the colour of a curve: its slot; a quantity of a three-phase block: the colour of its phase (L1 L2 L3, N)
    const PHC = ['--c-L1', '--c-L2', '--c-L3'];
    const cssVar = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#888';
    const yCol = (y) => { const ph = phaseOf(y); return ph == null ? DCS.iv.slot(y.c) : ph === 'N' ? DCS.render.colors().muted : cssVar(PHC[ph]); };
    const stage = document.getElementById('stage');

    const win = el('div', 'monitor swmon');
    win.hidden = true;
    const head = el('div', 'mon-head');
    const title = el('span', 'mon-title');
    // the curves as a file: CSV, PNG or SVG (js/export.js); always in the header
    const csvB = btn('<svg viewBox="0 0 24 24"><path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M4.500 15.500V18a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.500"/></svg>', () => ui.exportCurves(), 'sw-csv');
    // the same quantities against time (two periods), next to the transfer plot or under it
    const timeB = btn('<span class="sw-ti">∿</span> t', () => { const s = sw(); if (!s || !s.x) return; app.checkpoint(); if (s.t) delete s.t; else s.t = 1; app.commit(); }, 'sw-time');
    // the rows of settings (what varies, range, family, regions) are put away: more room for the plots
    const compactOn = () => { const v = app.LS.get('dcs.swCompact'); return v === '1' || v === '0' ? v === '1' : stage.clientWidth < 640 || stage.clientHeight < 440; };
    const setB = btn('<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>', () => { app.LS.set('dcs.swCompact', compactOn() ? '0' : '1'); update(false); rearrange(); }, 'sw-set');
    // (closed, the plot is only put away, with all its settings: ui.plotBack shows it again; asked by Franco, 30/12/2026)
    const closeB = btn(DCS.X, () => { const s = sw(); if (!s) return; app.checkpoint(); if (s.x || s.t) s.off = 1; else delete app.circuit.sweep; stopPick(); setMax(false); app.commit(); });
    // maximize: the window over the whole circuit area (everything keeps working: cursor, limits, family)
    const maxB = btn('⤢', () => setMax(!win.classList.contains('max')));
    function setMax(on) {
      win.classList.toggle('max', on);
      maxB.textContent = on ? '⤡' : '⤢';
      maxB.title = tp(on ? 'sw_restore' : 'iv_expand');
      ui.placePlots();
      requestAnimationFrame(() => { layoutPlots(); heading(); draw(); if (!on) rearrange(); });
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && win.classList.contains('max') && !win.hidden) { e.stopPropagation(); setMax(false); } }, true);
    const ghostB = btn('◐', () => { const on = win.classList.toggle('ghost'); ghostB.classList.toggle('on', on); }, 'sw-ghost');
    // the equation of each curve in terms of the inputs (shown / hidden, kept; by default shown, not in a
    // compact window)
    const eqOn = () => { const v = app.LS.get('dcs.swEq'); return v === '1' || v === '0' ? v === '1' : !compactOn(); };
    const eqB = btn('<i>y</i>=', () => { app.LS.set('dcs.swEq', eqOn() ? '0' : '1'); eqKey = ''; equations(false); rearrange(); }, 'sw-eqb');
    // the length of time the plot against time shows: twice as much, half as much
    const tzOut = btn('<svg viewBox="0 0 24 24"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/></svg>', () => app.simZoom(1), 'sw-tz');
    const tzIn = btn('<svg viewBox="0 0 24 24"><path d="M3 12h6M21 12h-6M6 8l4 4-4 4M18 8l-4 4 4 4"/></svg>', () => app.simZoom(-1), 'sw-tz');
    // « ＋ Signal » (an electrotechnics sheet): a quantity more without going to the circuit, the voltage and the
    // current of an element, in a menu; in the header, at the same place whatever the views shown
    const addB = btn(DCS.PLw + ' <span></span>', () => addMenu(addB), 'sw-add');
    addB.hidden = true;
    for (const b of [maxB, ghostB, closeB]) b.classList.add('sw-w');
    ghostB.title = tp('mon_ghost');
    /* the levels of the curves in the periodic steady state: a dashed line at the mean of a power (P) and at the
     * RMS value of a voltage or a current, one per curve in its colour (by default on the electrotechnics
     * sheets; kept with the plot) */
    const levelT = () => (app.sim.active && app.sim.mode() === 'ss' && app.sim.ss && app.sim.ss.T > 0 ? app.sim.ss.T : 0);
    const levelsOn = (s) => (s && s.lv != null ? !!s.lv : app.power());
    // (its picture: a wave and the level line across it; its name beside it in the strip of an electrotechnics sheet,
    // where there is room. Franco, 30/12/2026, of the « x̄ » it was: « no se entiende que es un valor RMS o medio »)
    const lvB = btn('<svg viewBox="0 0 24 24"><path d="M2 14c2.200-10 4.500-10 6.700 0s4.500 10 6.700 0 4.300-10 6.600 0"/><path class="lv" d="M2 8.500h20"/></svg><span class="sw-lvt"></span>', () => { const s = sw(); if (!s) return; s.lv = !levelsOn(s); lvB.classList.toggle('on', s.lv); draw(); }, 'sw-lvb');
    // the cursors A and B on the curves (js/cursors.js): against time when there is a plot against time, else on the sweep
    const curB = btn('<b class="ab">A|B</b>', () => cursors.toggle(), 'sw-cur');
    head.appendChild(title); head.appendChild(curB); head.appendChild(lvB); head.appendChild(timeB); head.appendChild(tzIn); head.appendChild(tzOut); head.appendChild(eqB); head.appendChild(setB); head.appendChild(addB); head.appendChild(csvB); head.appendChild(maxB); head.appendChild(ghostB); head.appendChild(closeB);
    const xrow = el('div', 'sw-x');
    const orow = el('div', 'sw-x sw-opt');
    const legend = el('div', 'sw-legend');
    // the plots: the transfer characteristic alone, the evolution in time alone (the oscilloscope), or, when the
    // value that varies on the transfer plot is the source that varies in time (∿ t), the graphical construction:
    // the input x(t) under the transfer curve (same x axis, the time going down) and the output y(t) beside it
    // (same y axis). In a narrow window the three are one over the other: transfer, input, output.
    const plots = el('div', 'mon-cv sw-plots');
    const cpane = el('div', 'sw-pane sw-c'), tpane = el('div', 'sw-pane sw-t'), ipane = el('div', 'sw-pane sw-i');
    const cv = el('canvas', 'sw-cv'), tcv = el('canvas', 'sw-cv sw-tcv'), icv = el('canvas', 'sw-cv sw-icv');
    cpane.appendChild(cv); tpane.appendChild(tcv); ipane.appendChild(icv);
    plots.appendChild(cpane); plots.appendChild(tpane); plots.appendChild(ipane);
    tpane.hidden = true; ipane.hidden = true;
    /* An electrotechnics sheet: three views of the same list of quantities, chosen in a row of the window (asked by
     * Franco, 30/12/2026: the phasors and the triangles were tabs of the panel, away from the curves). Against time
     * (the curves), the phasors (each voltage and each current of the list, in the colour of its curve) and the
     * triangles of the powers and of the impedances (js/pview.js draws both). Where there is room they show side by
     * side, each button puts its view in or away; on a small screen, one at a time. Kept with the plot:
     * sweep.pv (the views: letters of « tpr »), pm ('t': the voltages chained), pn (1: no arc φ), y.r (1: the phasor
     * the angles are counted from), tr (the triangles of what: ids, 'ab', or nothing for every load). */
    const VIEWS = ['t', 'p', 'r'], VNAME = { t: 'pv_time', p: 'pv_ph', r: 'pv_tri' };
    const VICON = {
      t: '<svg viewBox="0 0 24 24"><path d="M2 12c2.500-9 5-9 7.500 0s5 9 7.500 0 2.500-6 5-6"/></svg>',
      p: '<svg viewBox="0 0 24 24"><path d="M5 19 19 8"/><path d="m13.500 7.500 5.500.500-1 5.500"/><path d="M5 19 9 5"/><path d="M6.200 8.300 9 5l1.800 4"/></svg>',
      r: '<svg viewBox="0 0 24 24"><path d="M3 19h17V6z"/><path d="M16 19v-3h4"/></svg>'
    };
    const vrow = el('div', 'sw-views');
    vrow.hidden = true;
    const vbtn = {};
    for (const v of VIEWS) { const b = btn('<i class="sw-ck"></i>' + VICON[v] + '<span></span>', () => toggleView(v)); b.dataset.pv = v; vbtn[v] = b; vrow.appendChild(b); }
    const ppane = el('div', 'sw-pane sw-p'), rpane = el('div', 'sw-pane sw-r');
    const pcv = el('canvas', 'sw-cv sw-vcv'), rcv = el('canvas', 'sw-cv sw-vcv');
    // (each of these two views has its settings over its drawing: how the phasors are drawn, the triangles of what)
    const prow = el('div', 'sw-popt'), trow = el('div', 'sw-tri');
    const pbox = el('div', 'sw-vbox'), rbox = el('div', 'sw-vbox');
    pbox.appendChild(pcv); rbox.appendChild(rcv);
    ppane.appendChild(prow); ppane.appendChild(pbox); rpane.appendChild(trow); rpane.appendChild(rbox);
    ppane.hidden = true; rpane.hidden = true;
    plots.appendChild(ppane); plots.appendChild(rpane);
    /* Each view has its own strip over its drawing, with its name and its tools (asked by Franco, 31/12/2026: the
     * header changed with the views shown, « la forma de los botones cambia según qué está activado »). The header
     * of an electrotechnics sheet keeps the same buttons whatever is shown: the tools of the curves against time
     * (cursors, levels, length of time, voltages / currents / powers) are in the strip of that view. */
    const viewTag = (v, txt) => el('span', 'sw-vt', VICON[v] + '<span>' + esc(txt) + '</span>');
    const tstrip = el('div', 'sw-tstrip'), tlab = el('span', 'sw-vt'), useg = el('span', 'sw-useg'), ttools = el('span', 'sw-tools');
    tstrip.hidden = true;
    tstrip.appendChild(tlab); tstrip.appendChild(useg); tstrip.appendChild(ttools);
    plots.insertBefore(tstrip, cpane);
    // (the cursors A | B stay out of an electrotechnics sheet: Franco, 30/12/2026, « no veo que sea necesario »)
    function placeTools(von) {
      curB.hidden = von;
      if (von && cursors.state.on) cursors.toggle();
      // (and the mark « the pointer is near a cursor » does not stay on a plot whose cursors are gone: it kept
      // the pointer of two arrows over the curves until the mouse moved)
      if (von) for (const e of [cpane, ...tps.map((q) => q.pane)]) e.classList.remove('cur-near');
      const lab = esc(t('sw_lv_lab'));
      if (lvB.lastChild.innerHTML !== lab) lvB.lastChild.innerHTML = lab;
      if (von === (lvB.parentNode === ttools)) return;
      if (von) for (const b of [lvB, tzIn, tzOut]) ttools.appendChild(b);
      else { head.insertBefore(lvB, timeB); head.insertBefore(tzIn, eqB); head.insertBefore(tzOut, eqB); }
    }
    const noview = el('div', 'sw-noview');
    noview.hidden = true;
    plots.appendChild(noview);
    const read = el('div', 'sw-read');
    const eqrow = el('div', 'sw-eq');
    const grip = el('div', 'mon-grip');
    const cursors = DCS.cursors.make({
      panes: () => (tpane.hidden ? (cpane.hidden || !data ? [] : [{ el: cpane, cv, unit: axisU, spec }]) : tps.filter((q) => !q.pane.hidden).map((q) => ({ el: q.pane, cv: q.cv, unit: q.unit, spec: q.spec }))),
      data: () => {
        const s = sw(); if (s && tpane.hidden) return sweepCurves(s);
        if (!s || !tdata || noRoom(s)) return null;
        const D = tdata.full || tdata, cvs = s.ys.map((y) => curve(y, app.circuit, app.net)), us = stack || [axisU];
        return { span: tdata.span, list: s.ys.map((y, j) => (cvs[j] && us.includes(cvs[j].u) && D.ys[j] ? { key: [y.n, y.id, y.q, y.wi].join('/'), name: cvs[j].name, u: cvs[j].u, color: yCol(y), ts: D.ts, ys: D.ys[j] } : null)).filter(Boolean) };
      },
      moved: () => rearrange()
    });
    ui.cursors = cursors;
    const noRoom = (s) => !!s.t && !!xcomp() && !tpane.hidden && !cpane.hidden && !ui.isDocked();
    /** The curves of the sweep for the cursors: one per quantity, and per value of the family; the way back too, when it
     *  is another curve (hysteresis). */
    function sweepCurves(s) {
      const c = xcomp(), p = xparam();
      if (!c || !p || !data || !spec) return null;
      const cvs = s.ys.map((y) => curve(y, app.circuit, app.net)), fam = !!fcomp(), fp = fam ? fparam() : null, list = [];
      data.runs.forEach((r, fi) => {
        const turn = r.xs.length > 1 && r.xs[0] > r.xs[r.xs.length - 1], up = (a) => (turn ? Array.from(a).reverse() : a), xs = up(r.xs);   // (from a high value to a low one)
        s.ys.forEach((y, j) => {
          if (!cvs[j] || cvs[j].u !== axisU || !r.ys[j]) return;
          const key = [y.n, y.id, y.q, y.wi, fi].join('/'), name = cvs[j].name + (fam && r.fv !== null ? ' (' + fmt(r.fv, fp.unit) + ')' : ''), color = DCS.iv.slot(fam ? fi : y.c);
          list.push({ key, name, u: cvs[j].u, color, ts: xs, ys: up(r.ys[j]) });
          if (r.back && r.back[j]) list.push({ key: key + '/b', name: name + ' ←', u: cvs[j].u, color, ts: xs, ys: up(r.back[j]) });
        });
      });
      return { span: 1, axis: { name: paramName(c, s.x.key), unit: p.unit, x0: spec.win.v0, x1: spec.win.v1, log: !!spec.xlog }, list };
    }
    for (const e of [head, vrow, xrow, orow, legend, cursors.box, plots, read, eqrow, grip]) win.appendChild(e);
    stage.appendChild(win);
    ui.dragByHead(win, head);
    ui.pinnable(win, () => update(false));   // (on a large screen: attached under the circuit, or beside it)
    ui.floats.push(win);

    /* size: the width of the window and the height of one plot; kept, one size with a single plot and another
     * with the construction (rows: 2 in a wide window, 3 one over the other) */
    const GAP = 6;
    let rows = 1, both = false;
    const small = () => stage.clientWidth < 640 || stage.clientHeight < 440;
    const sizeKey = () => { const ex = extraOn(sw()); return both ? 'dcs.swSize2' : ex ? 'dcs.swSizeV' + (ex + (pvOf(sw()).includes('t') ? 1 : 0)) : 'dcs.swSize'; };
    const saved = () => { try { const z = JSON.parse(app.LS.get(sizeKey()) || 'null'); return z && z.w > 0 && z.h > 0 ? z : null; } catch (e) { return null; } };
    // what the window would like to be (the arrangement of the windows gives it that, or what there is room for)
    // (given: the width it is given, which decides whether the two plots are side by side)
    win._pref = (given) => {
      // (the phasors, the triangles: a taller plot than a curve needs; beside the curves in a wide window)
      const ex = extraOn(sw());
      if (ex) {
        const tv = pvOf(sw()).includes('t'), zv = saved() || { w: tv + ex === 3 ? 940 : tv + ex === 2 ? 700 : 440, h: phone() ? (window.innerHeight >= 700 ? 240 : 210) : 340 };
        const r = tv + ex > 1 && (given || zv.w) >= WIDE ? 1 : tv + ex;
        // (one under the other: each view keeps a height at which it can be read; the column scrolls if it must)
        // (a phone: the rows of the options of the view take some 100 px of it — they wrap there — and the drawing needs
        // a hundred more to be read; 150 left it a band of 54 px on a screen under 700 px high)
        const minH = r === 1 ? (phone() ? 210 : tv + ex > 1 ? 230 : 190) : (tv ? VMIN.t : 0) + ex * VMIN.p + (r - 1) * GAP;
        return { w: zv.w, h: Math.max(minH, r * zv.h + (r - 1) * GAP), minH };
      }
      const z = saved() || { w: both ? 720 : 440, h: small() ? 120 : both ? 170 : 200 };
      const wide = both && (given || z.w) >= WIDE;
      const r = !both ? 1 : wide ? 2 : 3;
      return { w: z.w, h: r * z.h + (r - 1) * GAP, minH: r > 1 ? r * 80 + (r - 1) * GAP : 96 };
    };
    const WIDE = 520, VMIN = { t: 110, p: 250 };   // (VMIN: the least heights of the views in a column, as in css/style.css)
    win._nplots = () => (both ? 3 : 1);
    // resized from any edge or corner (kept)
    ui.resizable(win, plots, grip, { minW: 260, minH: 110, onResize: () => { layoutPlots(); draw(); },
      onEnd: () => app.LS.set(sizeKey(), JSON.stringify({ w: win.offsetWidth, h: Math.round((plots.offsetHeight - (rows - 1) * GAP) / rows) })) });
    const rearrange = () => requestAnimationFrame(() => { ui.clampFloats(); layoutPlots(); draw(); });
    const UORD = ['V', 'A', 'W'], UNAME = { V: 'sw_u_v', A: 'sw_u_a', W: 'sw_u_w' };
    const unitsOf = (cvs) => { const us = []; for (const q of cvs) if (q && !us.includes(q.u)) us.push(q.u); return us.sort((a, b) => UORD.indexOf(a) - UORD.indexOf(b)); };
    /* the oscilloscope with room for them (maximised, docked in its column on the right, or a window made tall
     * enough): voltages, currents and powers each have a plot of their own, one under the other, on the same
     * time axis (stack: their units, in that order; null: one plot, the unit chosen) */
    const STACK_H = 120;   // (the least height of each of them in a window)
    const timeUnits = () => {
      const s = sw();
      if (!s || !s.t || (s.x && xcomp())) return [];
      return unitsOf(s.ys.map(y => curve(y, app.circuit, app.net)));
    };
    // (how many plots the docked column is to make room for)
    win._nstack = () => Math.max(1, timeUnits().length) + extraOn(sw());
    const tps = [{ pane: tpane, cv: tcv }];
    let stack = null;
    function timePanes(n) {
      while (tps.length < n) {
        const pn = el('div', 'sw-pane sw-t'), c = el('canvas', 'sw-cv sw-tcv');
        pn.appendChild(c); pn.hidden = true;
        tps[tps.length - 1].pane.after(pn);
        scrubOn(c);
        tps.push({ pane: pn, cv: c });
        zoomOn(tps[tps.length - 1]);
      }
    }
    // which plots are shown, and how: side by side when the window is wide enough
    function layoutPlots() {
      const s = sw(), hasX = !!(s && s.x && xcomp());
      // (against time beside a transfer plot only when its value is the source that varies)
      const tOn = !!(s && s.t) && (!hasX || !!inputComp(s));
      both = tOn && hasX;
      cpane.hidden = tOn && !hasX;
      // (an electrotechnics sheet: the views chosen)
      const von = viewsOn(), pv = von ? pvOf(s) : 't', showT = tOn && pv.includes('t'), ex = von ? extraOn(s) : 0;
      vrow.hidden = !von;
      vrow.classList.toggle('solo', von && !multi());
      placeTools(von);
      setB.hidden = von;
      // (the triangles alone: they are not those of the signals, nothing to add)
      addB.hidden = !von; addB.disabled = von && pv === 'r';
      if (von) { const lab = esc(t('pv_add')); if (addB.lastChild.innerHTML !== lab) addB.lastChild.innerHTML = lab; addB.title = tp('pv_add_t'); }
      for (const v of VIEWS) { vbtn[v].classList.toggle('on', pv.includes(v)); vbtn[v].setAttribute('aria-pressed', String(pv.includes(v))); const lab = t(VNAME[v]); if (vbtn[v].lastChild.innerHTML !== lab) vbtn[v].lastChild.innerHTML = lab; }
      ppane.hidden = !(von && pv.includes('p')); rpane.hidden = !(von && pv.includes('r'));
      noview.hidden = !(von && !pv);
      if (!noview.hidden) { const h = esc(t(s && s.ys && s.ys.length ? 'pv_noview_sig' : 'pv_noview')); if (noview.innerHTML !== h) noview.innerHTML = h; }
      tpane.hidden = !showT;
      tstrip.hidden = !(von && showT);
      plots.classList.toggle('ts', !tstrip.hidden);
      if (!tstrip.hidden) { const h = VICON.t + '<span>' + esc(t('pv_time')) + '</span>'; if (tlab.innerHTML !== h) tlab.innerHTML = h; }
      ipane.hidden = !both;
      const loose = !win.classList.contains('max') && !win.classList.contains('pinned');
      // (side by side: in a window that is wide enough; attached under the circuit the style sheet does it)
      const docked = win.classList.contains('pinned') && !win.classList.contains('max');
      const sideBy = ex > 0 && showT + ex > 1 && (docked ? !!ui.plotPos && ui.plotPos() === 'bottom' : win.offsetWidth >= WIDE);
      let us = showT && !hasX ? timeUnits() : [];
      if (us.length > 1 && loose && plots.clientHeight < (us.length + (sideBy ? 0 : ex)) * STACK_H + (us.length - 1) * GAP) us = [];
      // (in its column beside the circuit, with the phasors or the triangles under them: one plot against time,
      // the unit chosen, when a plot for each unit would leave them a strip)
      if (us.length > 1 && ex && !loose && !win.classList.contains('max') && ui.plotPos && ui.plotPos() !== 'bottom' && plots.clientHeight / (us.length + ex * Math.max(1.2, us.length)) < 116) us = [];
      // (beside the other views, under their strip: the same when each plot would be a strip)
      if (us.length > 1 && ex && sideBy && (plots.clientHeight - 30) / us.length < 92) us = [];
      stack = us.length > 1 ? us : null;
      timePanes(stack ? stack.length : 1);
      tps.forEach((q, k) => { if (k) q.pane.hidden = !showT || !stack || k >= stack.length; });
      plots.classList.toggle('pv-row', sideBy);
      plots.style.setProperty('--pv-nt', String(stack ? stack.length : 1));
      // (the construction: two columns, transfer and output above, input under the transfer plot, as soon as
      // the window is wide enough; three rows otherwise)
      const wide = both && win.offsetWidth >= WIDE;
      plots.classList.toggle('g3', wide);
      rows = ex ? (sideBy ? 1 : showT + ex) : !both ? 1 : wide ? 2 : 3;
      win.classList.toggle('compact', compactOn() && !von);
      win.classList.toggle('pviews', von);
      // (compact, a single curve: the title names it; the legend leaves its room to the plots)
      win.classList.toggle('one', !!(s && s.ys.length === 1 && !s.f));
      setB.classList.toggle('on', !compactOn());
    }

    let data = null, dataKey = '', dataFull = false, axisU = null, spec = null;
    let tdata = null, tKey = '', tFull = false, tspec = null, tRaf = 0, tIdle = 0, yWin = null;
    let yHold = {};   // (the vertical range of each plot against time, by unit, kept during a transient)
    const span = () => app.sim.viewSpan();
    // (sweep.off: a plot that was closed, kept with the circuit; a new curve takes its place)
    const sw = () => (app.circuit.sweep && !app.circuit.sweep.off ? app.circuit.sweep : null);
    // the views of an electrotechnics sheet: only without a transfer plot
    const viewsOn = () => { const s = sw(); return !!(s && app.power() && !(s.x && compById(s.x.id))); };
    // (on a phone one view at a time: of several kept with the circuit, the phasors, or else the triangles)
    // ('n': none of them, the three buttons off, asked by Franco on 30/12/2026: « no forzar a que quede uno activo »)
    const pvOf = (s) => { if (s && s.pv === 'n' && viewsOn()) return ''; const pv = s && viewsOn() && typeof s.pv === 'string' && /^[tpr]+$/.test(s.pv) ? s.pv : 't'; return pv.length === 1 || multi() ? pv : pv.includes('p') ? 'p' : 'r'; };
    const extraOn = (s) => { if (!s || !viewsOn()) return 0; const pv = pvOf(s); return (pv.includes('p') ? 1 : 0) + (pv.includes('r') ? 1 : 0); };
    // (room for several views at once: not on a small screen, where the window has its fixed place)
    // (a phone, upright or on its side: one view at a time)
    const phone = () => window.innerWidth < 700 || window.innerHeight < 560;
    const multi = () => win.classList.contains('max') || !phone();
    // a setting of the views: kept with the circuit, not a step of the history
    function setView(fn) {
      const s = sw();
      if (!s) return;
      fn(s);
      if (app.saveTabs) app.saveTabs();
      update(false); rearrange();
    }
    function toggleView(v) {
      const s = sw();
      if (!s || !viewsOn()) return;
      let pv = pvOf(s);
      if (!multi()) pv = pv === v ? '' : v;
      else if (pv.includes(v)) pv = pv.replace(v, '');
      else pv = VIEWS.filter(k => pv.includes(k) || k === v).join('');
      if (pv !== pvOf(s)) setView((q) => { q.pv = pv || 'n'; q.t = 1; });
    }
    /** The window of the plots of an electrotechnics sheet opened on a view (o.tr: the triangles of what), with or
     *  without curves; with nothing to show yet, the voltage and the current of the first source. */
    function openView(v, o) {
      if (!app.power()) return false;
      o = o || {};
      app.checkpoint();
      let s = app.circuit.sweep;
      if (!s || !Array.isArray(s.ys)) s = app.circuit.sweep = { x: null, ys: [] };
      delete s.off; s.x = null; delete s.f; s.t = 1;
      const had = typeof s.pv === 'string' && /^[tpr]+$/.test(s.pv) ? s.pv : '';
      s.pv = !v ? (had || (multi() ? 'tp' : 'p')) : multi() && had ? VIEWS.filter(k => had.includes(k) || k === v).join('') : v;
      if (o.tr !== undefined) { if (o.tr && o.tr.length) s.tr = o.tr; else delete s.tr; }
      if (!v && !s.ys.length && app.net) {
        const src = app.circuit.comps.find(c => c.type === 'acv' || c.type === 'src3');
        const qs = src ? quantities(src, app.net) : [], want = (q) => (qs.some(k => k.q === 'V1') ? /^[VI][123]$/ : /^(v|i|U[123][123]|I[123])$/).test(q.q);
        qs.filter(want).forEach((q, k) => s.ys.push({ id: src.id, q: q.q, c: k % 8 }));
        if (!s.ys.length) s.pv = 'r';
      }
      stopPick();
      app.commit();
      return true;
    }
    // the elements whose reference directions (+ − and the arrow) are drawn on the circuit: those of the curves
    function refIds() {
      const s = sw();
      if (!s || win.hidden || !app.power()) return null;
      const ids = new Set();
      for (const y of s.ys) if (y.id && (y.q === 'v' || y.q === 'i')) ids.add(y.id);
      return ids;
    }
    let kept = null;
    ui.plotKept = () => { const s = app.circuit.sweep; return !!(s && s.off && s.ys.some(y => !y.id || app.circuit.comps.some(c => c.id === y.id))); };
    // on a smaller screen, without the buttons for the place of the plots: a button over the circuit shows it again
    const showB = document.getElementById('plotShow');
    showB.addEventListener('click', () => ui.plotBack());
    ui.plotBack = () => { if (!ui.plotKept()) return false; app.checkpoint(); delete app.circuit.sweep.off; app.commit(); return !win.hidden; };
    const compById = (id) => app.circuit.comps.find(c => c.id === id) || null;
    const xcomp = () => { const s = sw(); return s && s.x ? compById(s.x.id) : null; };
    const xparam = () => { const s = sw(), c = xcomp(); return c ? params(c, app.circuit).find(p => p.key === s.x.key) || null : null; };
    const fcomp = () => { const s = sw(); return s && s.f ? compById(s.f.id) : null; };
    const fparam = () => { const s = sw(), c = fcomp(); return c ? params(c, app.circuit).find(p => p.key === s.f.key) || null : null; };
    // the component whose regions are shaded: the one chosen; automatically, the component measured, else the
    // one that varies, else the only nonlinear one; none with a family (each curve has its own)
    function zcomp() {
      const s = sw();
      if (!s || fcomp()) return null;
      if (s.z === '') return null;
      if (s.z) { const c = compById(s.z); if (zoneable(c)) return c; }
      for (const y of s.ys) { const c = y.id && compById(y.id); if (zoneable(c)) return c; }
      if (zoneable(xcomp())) return xcomp();
      const nl = app.circuit.comps.filter(zoneable);
      return nl.length === 1 ? nl[0] : null;
    }

    // what the curves depend on: everything but the swept value itself (and the window, the colours)
    function keyOf(s) {
      // (the other varying sources: their value now, so that the curves follow them; the swept one is fixed by
      // the sweep. Its offset and amplitude only matter for the default range, which is set once)
      const comps = app.circuit.comps.map(c => (c.id === s.x.id ? withVal(c, s.x.key, null) : C.waving(c) ? withVal(c, C.srcKey(c), C.srcValue(c)) : c));
      const z = zcomp();
      return JSON.stringify([comps, app.circuit.wires, app.circuit.nodeNames, s.x, s.ys.map(y => [y.n, y.id, y.q, y.wi]), s.f || null, z && z.id, app.settings.tempC, Array.from(C.pressed)]);
    }

    /* ---------- what is measured: from the selection toolbar ---------- */
    const letters = () => {
      const used = new Set((app.net ? app.net.nodes : []).map(nd => nd.name));
      for (let k = 0; k < 26; k++) { const L = String.fromCharCode(65 + k); if (!used.has(L)) return L; }
      return 'P' + Date.now() % 100;
    };
    // time: against time directly (the oscilloscope button), no value to choose
    function addY(y, time, many) {
      const s = sw() || { x: null, ys: [] };
      const piece = (o) => { const f = app.net && wirePiece(app.net, o.wi); return f ? f.wid + ':' + f.k : null; };
      const same = s.ys.find(o => (y.n && o.n && app.nodeAt(o.n) === app.nodeAt(y.n)) || (y.id && o.id === y.id && o.q === y.q) || (y.wi && o.wi && piece(o) === piece(y) && o.q === y.q));
      // (the oscilloscope asked for in a circuit simulated in time, where a sweep of a constant value is shown:
      // the plot against time takes its place)
      const timeFirst = () => { if (time && app.sim.active && s.x && !inputComp(s)) { s.x = null; delete s.f; } };
      if (same) {
        if (many) return;
        if (time && !s.t) { app.checkpoint(); timeFirst(); s.t = 1; stopPick(); app.commit(); return; }
        if (!time && !s.x) { startPick('x'); return; }
        app.toast(t('sw_already')); return;
      }
      if (!many) app.checkpoint();
      if (y.n) {
        // the node gets a letter, so that it can be found on the circuit and in the tables
        const nd = app.nodeAt(y.n);
        if (nd == null || nd === 0) { if (!many) app.dropCheckpoint(); app.toast(t('sw_ground')); return; }
        if (/^N\d+$/.test(app.net.nodes[nd].name)) (app.circuit.nodeNames = app.circuit.nodeNames || []).push({ x: y.n[0], y: y.n[1], name: letters() });
      }
      // a wire: its current gets a name, W1, W2… (drawn on the circuit, by the wire)
      // (the current and the power of the same wire: the same name)
      if (y.wi) {
        const twin = s.ys.find(o => o.wi && piece(o) === piece(y));
        if (twin) { y.nm = twin.nm; y.wi = twin.wi.slice(); }   // (and the same direction)
        else { const used = new Set(s.ys.map(o => o.nm)); let k = 1; while (used.has('W' + k)) k++; y.nm = 'W' + k; }
      }
      const usedC = new Set(s.ys.map(o => o.c));
      let ci = 0;
      while (usedC.has(ci)) ci++;
      y.c = ci;
      s.ys.push(y);
      timeFirst();
      const fresh = !sw();
      if (fresh) kept = app.circuit.sweep || null;   // (a closed plot, back if this one is given up)
      // (an electrotechnics sheet, with room for it: the phasors beside the curves from the start)
      if (fresh && time && app.power()) s.pv = roomy() ? 'tp' : 't';
      app.circuit.sweep = s;
      // the axis takes the unit of the curve just added, so that it is seen (the others wait in the legend)
      const cv = curve(y, app.circuit, app.net);
      if (cv) axisU = cv.u;
      if (time) { s.t = 1; stopPick(); app.sel.clear(); }
      if (many) return;
      if (!s.x && (!s.t || !time)) startPick('x'); else if (!fresh) app.toast(t('sw_added'));
      app.commit();
    }
    /* every signal off the list at once (Franco, 30/12/2026: « necesitamos un botón para "clear all" »): one step,
     * that Undo brings back; the window stays, with the hint of how to add one */
    function clearAll() {
      const s = sw();
      if (!s || !s.ys.length) return;
      app.checkpoint();
      s.ys.length = 0;
      if (!s.pv) s.pv = 't';
      app.commit();
    }
    // several quantities at once (V and I of an element, the three voltages of a three-phase block): one step
    function addMany(ys, time) {
      if (ys.length === 1) { addY(ys[0], time); return; }
      const had = sw() ? sw().ys.length : 0;
      app.checkpoint();
      for (const y of ys) addY(Object.assign({}, y), time, true);
      const s = sw();
      if (!s || s.ys.length === had) { app.dropCheckpoint(); app.toast(t('sw_already')); return; }
      if (!s.x && !s.t) startPick('x'); else if (had) app.toast(t('sw_added'));
      app.commit();
    }
    // (room for two plots side by side or one over the other: the plots attached to the window of a large screen)
    const roomy = () => !phone();
    /* What a component offers. On an electrotechnics sheet the quantities that go together come first, in one
     * tap: the voltage and the current of an element (the angle φ between them), the three of a three-phase block. */
    function compChoices(c) {
      const all = quantities(c, app.net), one = (q) => ({ html: sub(q.name), ys: [{ id: c.id, q: q.q }] });
      if (!app.power()) return all.map(one);
      const out = [], groups = new Map();
      for (const q of all) {
        if (!q.g || q.g === 'IN') { out.push(one(q)); continue; }
        let g = groups.get(q.g);
        if (!g) { g = { names: [], ys: [] }; groups.set(q.g, g); out.push(g); }
        g.names.push(q.name.replace(' (' + c.name + ')', '')); g.ys.push({ id: c.id, q: q.q });
      }
      for (const g of groups.values()) g.html = g.names.map(sub).join(' ') + ' (' + esc(c.name) + ')';
      const v = all.find(q => q.q === 'v'), i = all.find(q => q.q === 'i');
      if (v && i) out.unshift({ html: sub(v.name) + ' ' + esc(t('pv_and')) + ' ' + sub(i.name), ys: [{ id: c.id, q: 'v' }, { id: c.id, q: 'i' }] });
      return out;
    }
    // the selection toolbar: a wire gives its node voltage; a component, the quantity chosen in a small menu
    const menu = el('div', 'swmenu');
    menu.hidden = true;
    // (on the page, not on the circuit: a menu opened from the window of the plots, which may be beside the circuit
    // or under it, was held inside the circuit, far from its button)
    document.body.appendChild(menu);
    let menuOf = null;
    const closeMenu = () => { menu.hidden = true; if (menuOf) menuOf.setAttribute('aria-expanded', 'false'); menuOf = null; };
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !e.target.closest('[data-act=sweep], .sw-add, .sw-refb')) closeMenu(); }, true);
    document.addEventListener('keydown', (e) => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { const a = menuOf; e.stopPropagation(); closeMenu(); if (a && a.focus) a.focus(); return; }
      // (a list: the arrows go from one line to the next)
      if (!menu.classList.contains('list') || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      const bs = Array.from(menu.querySelectorAll('button')), k = bs.indexOf(document.activeElement);
      e.preventDefault(); e.stopPropagation();
      bs[(k + (e.key === 'ArrowDown' ? 1 : bs.length - 1) + (k < 0 && e.key === 'ArrowUp' ? 1 : 0)) % bs.length].focus();
    }, true);
    window.addEventListener('resize', () => { if (!menu.hidden) closeMenu(); });
    // (a wire: the voltage of its node, the current in each piece of it whose current the circuit sets; the
    // direction read is the one of the current now, so that it starts positive, as the arrow on the circuit)
    function wireChoices(w) {
      const nd = app.net && app.net.wireNode.get(w.id);
      const out = nd ? [{ html: sub('V_' + app.net.nodes[nd].name), y: { n: [w.x1, w.y1] } }] : [];
      const pieces = (app.wireCur && app.wireCur.get(w.id)) || [];
      pieces.forEach((p, k) => {
        if (p.loop) return;
        const fw = !(p.i < -1e-12);
        const wi = fw ? [p.x1, p.y1, p.x2, p.y2] : [p.x2, p.y2, p.x1, p.y1], nb = pieces.length > 1 ? ' (' + (k + 1) + ')' : '';
        out.push({ html: esc(tp('sw_wire_i')) + nb, y: { wi } });
        // (the power it carries: none on the ground, at 0 V)
        if (nd) out.push({ html: esc(tp('sw_wire_p')) + nb, y: { wi: wi.slice(), q: 'p' } });
      });
      // (nothing to read: the toast of the node of the ground)
      return out.length ? out : [{ y: { n: [w.x1, w.y1] } }];
    }
    /* over the element of the circuit it was asked from (the selection toolbar), in the middle; from a button of
     * the window of the plots, a menu that drops from that button: under it, its left edge on the button's (the
     * right ones when there is no room), above when there is none below. list: one choice a line, as wide as the
     * button at least — a drop-down list (Franco, 30/12/2026: « queda raro que el dropdown genere unos botones
     * lejos del dropdown. no es mejor un buen drop down? ») */
    function placeMenu(anchor, list) {
      menu.classList.toggle('list', !!list);
      menu.style.minWidth = ''; menu.style.maxHeight = '';
      menu.hidden = false;
      menuOf = anchor;
      const b = anchor.getBoundingClientRect(), VW = window.innerWidth, VH = window.innerHeight;
      const drop = win.contains(anchor);
      if (list) menu.style.minWidth = Math.ceil(b.width) + 'px';
      if (drop) { const below = VH - b.bottom - 8, above = b.top - 8; menu.style.maxHeight = Math.max(120, Math.floor(Math.max(below, above))) + 'px'; }
      const mw = menu.offsetWidth, mh = menu.offsetHeight;
      let x, y;
      if (drop) {
        x = b.left; if (x + mw > VW - 4) x = b.right - mw;
        y = b.bottom + (list ? 2 : 6); if (y + mh > VH - 4 && b.top - mh - 2 >= 4) y = b.top - mh - (list ? 2 : 6);
      } else {
        const st = stage.getBoundingClientRect();
        x = b.left + b.width / 2 - mw / 2; y = b.top - mh - 8;
        if (y < st.top + 4) y = b.bottom + 8;
        x = Math.max(st.left + 4, Math.min(st.right - mw - 4, x));
      }
      x = Math.max(4, Math.min(VW - mw - 4, x)); y = Math.max(4, Math.min(VH - mh - 4, y));
      Object.assign(menu.style, { left: Math.round(x) + 'px', top: Math.round(y) + 'px' });
      anchor.setAttribute('aria-expanded', 'true');
    }
    // « ＋ Add » of the list of the signals: the voltage and the current of each element (the three of a three-phase one)
    function addMenu(anchor) {
      if (!menu.hidden) { closeMenu(); return; }
      menu.innerHTML = '';
      menu.appendChild(el('div', 'swmenu-t', esc(tp('pv_add_t'))));
      for (const c of app.circuit.comps) {
        if (!quantities(c, app.net).length) continue;
        const q = compChoices(c)[0];
        if (q) menu.appendChild(btn('<span>' + q.html + '</span>', () => { closeMenu(); addMany(q.ys, true); }));
      }
      menu.appendChild(el('div', 'swmenu-t', esc(tp('pv_add_more'))));
      // (and the way back, here too: on a phone the title « Signals » and its button are not shown, for the room)
      if (sw() && sw().ys.length) { const cb = btn('<span>' + DCS.Xw + ' ' + esc(t('pv_clear')) + '</span>', () => { closeMenu(); clearAll(); }, 'sw-clr'); cb.title = tp('pv_clear_t'); menu.appendChild(cb); }
      placeMenu(anchor);
    }
    function fromSelection(anchor, time) {
      const id = Array.from(app.sel)[0];
      const w = app.circuit.wires.find(q => q.id === id);
      const c = !w && app.circuit.comps.find(q => q.id === id);
      const qs = w ? wireChoices(w).map(q => ({ html: q.html, ys: [q.y] })) : c ? compChoices(c) : [];
      if (!qs.length) return;
      if (qs.length === 1) { addMany(qs[0].ys, time); return; }
      if (!menu.hidden) { closeMenu(); return; }
      menu.innerHTML = '';
      menu.appendChild(el('div', 'swmenu-t', esc(tp('sw_measure'))));
      for (const q of qs) menu.appendChild(btn('<span>' + q.html + '</span>', () => { closeMenu(); addMany(q.ys, time); }));
      placeMenu(anchor);
    }
    const canMeasure = () => {
      if (app.sel.size !== 1) return false;
      const id = Array.from(app.sel)[0];
      if (app.circuit.wires.some(w => w.id === id)) return true;
      const c = app.circuit.comps.find(q => q.id === id);
      return !!(c && quantities(c, app.net).length);
    };

    /* ---------- what varies (x), the family (f): a tap on a component ---------- */
    // while a component is being chosen the plot is put away: only a small banner with the question and ✕, so
    // that the whole circuit is there to tap on; the plot comes (back) once the component is chosen
    let picking = null, inUpdate = false;
    const banner = el('div', 'swpick');
    banner.hidden = true;
    stage.appendChild(banner);
    function startPick(what) { picking = what; app.sweepPicking = true; app.sel.clear(); app.requestRender(); if (!inUpdate) update(false); }
    function stopPick() { picking = null; app.sweepPicking = false; banner.hidden = true; }
    function cancelPick() {
      const s = sw();
      if (s && !s.x && !s.t) { stopPick(); app.checkpoint(); if (kept && kept.off) app.circuit.sweep = kept; else delete app.circuit.sweep; app.commit(); return; }   // nothing to plot yet: no sweep
      stopPick(); update(false);
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && picking && !banner.hidden) { e.stopPropagation(); cancelPick(); } }, true);
    function showBanner(cvs) {
      banner.innerHTML = '';
      const names = cvs.filter(Boolean).map(q => sub(q.name)).join(', ');
      if (names) banner.appendChild(el('div', 'swpick-what', esc(tp('sw_title')) + ' · ' + names));
      banner.appendChild(el('div', 'swpick-q', esc(t(picking === 'f' ? 'sw_pick_f' : 'sw_pick'))));
      const x = btn(DCS.X, cancelPick, 'swpick-x');
      x.title = tp('cancel_esc');
      banner.appendChild(x);
      // a source varies: the quantities can also be plotted against time
      const s = sw();
      if (picking === 'x' && s && !s.t && app.timed()) {
        banner.appendChild(btn('<span class="sw-ti">∿</span> ' + esc(t('sw_time_pick')), () => { const s2 = sw(); if (!s2) return; app.checkpoint(); s2.t = 1; stopPick(); app.sel.clear(); app.commit(); }, 'swpick-t'));
      }
      banner.hidden = false;
    }
    // the editor hands over the component tapped while picking; true when it was taken
    function pick(c) {
      const s = sw();
      if (!s) { stopPick(); return false; }
      let ps = params(c, app.circuit);
      // the family: another value than the one swept
      if (picking === 'f' && s.x && c.id === s.x.id) ps = ps.filter(p => p.key !== s.x.key);
      if (!ps.length) { app.toast(tp('sw_noparam', { name: c.name })); return true; }
      const p = ps[0];
      app.checkpoint();
      if (picking === 'f') s.f = { id: c.id, key: p.key, vals: defFamily(c, p) };
      else {
        const [a, b] = defRange(c, p);
        s.x = { id: c.id, key: p.key, from: a, to: b, log: false };
        // (against time beside it only when that value is the source that varies: otherwise a plain transfer plot)
        if (s.t && !(C.waving(c) && p.key === C.srcKey(c))) delete s.t;
        if (s.f && s.f.id === c.id && s.f.key === p.key) delete s.f;
      }
      stopPick();
      app.sel.clear();   // the tap chose the component; it does not select it
      app.commit();
      return true;
    }

    /* ---------- the limits: typed, or changed with the wheel (two fingers on a trackpad) over the field ---------- */
    let wheel = null;
    function onWheel(e, k) {
      const s = sw(), p = xparam();
      if (!s || !s.x || !p) return;
      e.preventDefault();
      if (!wheel) {
        wheel = { acc: 0, step: niceStep(Math.abs(s.x.to - s.x.from) / 40 || Math.abs(s.x[k]) / 20 || 1), timer: 0, started: false };
      }
      wheel.acc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const n = Math.trunc(wheel.acc / 40);
      clearTimeout(wheel.timer);
      wheel.timer = setTimeout(() => { const w = wheel; wheel = null; if (w && w.started) app.commit(); }, 450);
      if (!n) return;
      wheel.acc -= n * 40;
      let v = s.x[k];
      const dir = n < 0 ? 1 : -1;   // wheel up, fingers up: larger
      for (let i = 0; i < Math.abs(n); i++) {
        if (s.x.log) v = Number((v * Math.pow(10, dir * 0.05)).toPrecision(3));
        else v = Number((Math.round(v / wheel.step + dir) * wheel.step).toPrecision(6));
      }
      v = clampP(p, v);
      if (s.x.log && !(v > 0)) return;
      if (v === s.x[k]) return;
      if (!wheel.started) { wheel.started = true; app.checkpoint(); }
      s.x[k] = v;
      e.target.value = fmtNum(v);
      update(true);
    }
    // a text field for a value, with its unit after it
    function numField(value, unit, title, onSet, wheelKey) {
      const wrap = el('span', 'sw-field');
      const inp = el('input', 'sw-in');
      inp.type = 'text'; inp.value = fmtNum(value); inp.title = title;
      if (wheelKey) inp.dataset.k = wheelKey;
      inp.setAttribute('inputmode', 'decimal'); inp.spellcheck = false;
      inp.addEventListener('change', () => {
        const v = U.parse(inp.value);
        if (!isFinite(v)) { inp.value = fmtNum(value); return; }
        // (applied once the focus has moved: Tab goes on to the next field, which keeps the focus after the redraw)
        setTimeout(() => onSet(v), 0);
      });
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
      if (wheelKey) inp.addEventListener('wheel', (e) => onWheel(e, wheelKey), { passive: false });
      wrap.appendChild(inp);
      if (unit) wrap.appendChild(el('span', 'sw-unit', esc(unit)));
      return wrap;
    }
    function paramSelect(c, key, skip, onPick) {
      const ps = params(c, app.circuit).filter(p => p.key === key || !skip || p.key !== skip);
      if (ps.length < 2) return null;
      const sel = el('select', 'sw-key');
      for (const p of ps) { const o = el('option', null, sub(PNAME[p.key] || p.key)); o.value = p.key; sel.appendChild(o); }
      sel.value = key;
      sel.addEventListener('change', () => onPick(ps.find(q => q.key === sel.value)));
      return sel;
    }

    /* ---------- the rows: what varies (component, value, range, scale); family and regions ---------- */
    // the rows are drawn again after every change: the control that has the focus (Tab from a field to the next
    // one) gets it back in the new rows, found by its key (data-k)
    function render() {
      const a = document.activeElement, fk = a && win.contains(a) && a.dataset ? a.dataset.k : null;
      render0();
      if (fk) { const e = win.querySelector('[data-k="' + fk + '"]'); if (e && e !== a) { e.focus({ preventScroll: true }); if (e.select && e.tagName === 'INPUT') e.select(); } }
    }
    const K = (e, k) => { e.dataset.k = k; return e; };
    function render0() {
      const s = sw(), c = xcomp();
      xrow.innerHTML = ''; orow.innerHTML = ''; prow.innerHTML = ''; trow.innerHTML = '';
      if (!s) return;
      if (viewsOn()) viewRows(s);
      if (!c || picking === 'x') {
        if (s.t) {
          // (the oscilloscope shows time only: a transfer plot is opened from its own button, «Plot against a value»)
          zonesSel(xrow);
          return;
        }
        xrow.appendChild(el('span', 'sw-ask', esc(t('sw_pick'))));
        if (c) xrow.appendChild(btn(DCS.X, () => { stopPick(); render(); }, 'sw-cancel'));
        return;
      }
      const cb = K(btn(esc(c.name), () => startPick('x'), 'sw-comp'), 'xc');
      cb.title = tp('sw_change');
      xrow.appendChild(cb);
      const sel = paramSelect(c, s.x.key, s.f && s.f.id === c.id ? s.f.key : null, (p) => {
        const [a, b] = defRange(c, p);
        app.checkpoint(); Object.assign(s.x, { key: p.key, from: a, to: b, log: false }); app.commit();
      });
      if (sel) xrow.appendChild(K(sel, 'xk'));
      const p = xparam() || params(c, app.circuit)[0];
      // (equal limits: no range, refused)
      const setLim = (k) => (v) => {
        v = clampP(p, v);
        if (v === s.x[k === 'from' ? 'to' : 'from']) { app.toast(t('sw_same')); render(); return; }
        app.checkpoint(); s.x[k] = v; if (s.x.log && !(s.x.from > 0 && s.x.to > 0)) s.x.log = false; app.commit();
      };
      xrow.appendChild(numField(s.x.from, p.unit, tp('sw_from') + ' · ' + tp('sw_wheel'), setLim('from'), 'from'));
      xrow.appendChild(el('span', 'sw-arrow', '→'));
      xrow.appendChild(numField(s.x.to, p.unit, tp('sw_to') + ' · ' + tp('sw_wheel'), setLim('to'), 'to'));
      // automatic range: the swing of a varying source (with a margin), else the default range of the value
      const [ra, rb] = defRange(c, p);
      const isAuto = ra === s.x.from && rb === s.x.to;
      const au = K(btn('auto', () => { const [a, b] = defRange(c, p); if (a === b) return; app.checkpoint(); Object.assign(s.x, { from: a, to: b, log: false }); app.commit(); }, 'sw-log' + (isAuto ? ' on' : '')), 'auto');
      au.title = tp(C.waving(c) && s.x.key === C.srcKey(c) ? 'sw_auto_wave' : 'sw_auto');
      xrow.appendChild(au);
      if (s.x.from > 0 && s.x.to > 0) {
        const lb = K(btn('log', () => { app.checkpoint(); s.x.log = !s.x.log; app.commit(); }, 'sw-log' + (s.x.log ? ' on' : '')), 'log');
        lb.title = tp('sw_log');
        xrow.appendChild(lb);
      }
      if (s.t) {
        // with the plot against time: the transfer plot can go
        const xx = K(btn(DCS.X, () => { app.checkpoint(); s.x = null; delete s.f; app.commit(); }, 'sw-cancel'), 'xdel');
        xx.title = tp('sw_x_del');
        xrow.appendChild(xx);
      }
      // family
      const fc = fcomp(), fp = fparam();
      if (picking === 'f') {
        orow.appendChild(el('span', 'sw-ask', esc(t('sw_pick_f'))));
        orow.appendChild(btn(DCS.X, () => { stopPick(); render(); }, 'sw-cancel'));
      } else if (fc && fp) {
        orow.appendChild(el('span', 'sw-lab', esc(t('sw_family'))));
        const fb = K(btn(esc(fc.name), () => startPick('f'), 'sw-comp'), 'fc');
        fb.title = tp('sw_change');
        orow.appendChild(fb);
        const fsel = paramSelect(fc, s.f.key, s.x.id === fc.id ? s.x.key : null, (q) => { app.checkpoint(); s.f.key = q.key; s.f.vals = defFamily(fc, q); app.commit(); });
        if (fsel) orow.appendChild(K(fsel, 'fk'));
        // the values, separated by ";" or spaces ("1k; 2.2k; 4.7k")
        const vals = el('span', 'sw-field');
        const inp = K(el('input', 'sw-in wide'), 'fv');
        inp.type = 'text'; inp.spellcheck = false; inp.title = tp('sw_family_vals');
        inp.value = s.f.vals.map(fmtNum).join('; ');
        inp.addEventListener('change', () => {
          const vs = inp.value.split(/[;\s]+/).filter(Boolean).map(x => U.parse(x)).filter(isFinite).map(v => clampP(fp, v)).slice(0, MAXFAM);
          if (!vs.length) { inp.value = s.f.vals.map(fmtNum).join('; '); return; }
          // (after the focus has moved: Tab goes on to the next control)
          setTimeout(() => { app.checkpoint(); s.f.vals = vs; app.commit(); }, 0);
        });
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); });
        vals.appendChild(inp);
        if (fp.unit) vals.appendChild(el('span', 'sw-unit', esc(fp.unit)));
        orow.appendChild(vals);
        const fx = K(btn(DCS.X, () => { app.checkpoint(); delete s.f; app.commit(); }, 'sw-cancel'), 'fdel');
        fx.title = tp('sw_family_del');
        orow.appendChild(fx);
      } else {
        const fb = K(btn('+ ' + esc(t('sw_family')), () => startPick('f'), 'sw-fam'), 'fam');
        fb.title = tp('sw_family_tip');
        orow.appendChild(fb);
      }
      // regions
      if (!(fc && fp) && picking !== 'f') zonesSel(orow);
    }
    /* the settings of the phasors (how they are drawn, the reference of the angles, « Turn ») and what the triangles
     * are those of: a chip for each element that has powers, the loads then the sources */
    function viewRows(s) {
      const pv = pvOf(s);
      if (pv.includes('p')) {
        prow.appendChild(viewTag('p', t('pv_ph')));
        const seg = el('span', 'seg sw-units');
        for (const [m, lab] of [['', 'pv_origin'], ['t', 'pv_chain']]) {
          const b = btn(esc(t(lab)), () => { if ((sw().pm || '') !== m) setView((q) => { if (m) q.pm = m; else delete q.pm; }); }, (s.pm || '') === m ? 'active' : '');
          b.dataset.phm = m || 'o'; b.title = tp(m ? 'pv_chain_tip' : 'pv_origin_tip');
          seg.appendChild(K(b, 'pm' + m));
        }
        prow.appendChild(seg);
        const M = app.pw ? phModel(s) : null;
        if (M && M.items.length) {
          // (play and pause in one button, then stop: paused, the phasors, the dots and the line of the instant stay
          // where they are, to be read; stopped, the drawing at rest comes back)
          const sb = K(btn(spinLabel(), () => spinSet(spin.run ? 'pause' : 'play'), 'sw-log sw-spin' + (spin.run ? ' on' : '')), 'spin');
          sb.title = tp(spin.run ? 'pv_pause_tip' : 'pv_spin_tip'); sb.hidden = s.pm === 't';
          prow.appendChild(sb);
          const st = K(btn('■ ' + esc(t('pv_stop')), () => spinSet('stop'), 'sw-log sw-spin sw-stop'), 'stop');
          // (always in its place, off while nothing turns: the row does not change under the pointer)
          st.title = tp('pv_stop_tip'); st.hidden = s.pm === 't'; st.disabled = !spin.on;
          prow.appendChild(st);
        }
        // (the angles: shown or not — the arcs φ and the angle of each phasor in the list — and, when they are, counted
        // from what. Franco, 30/12/2026, of « Ángulos φ · 0° en »: « no se entiende »; his words are on the controls)
        prow.appendChild(el('i', 'sw-brk'));
        const phi = el('label', 'sw-chk');
        const cb = K(el('input'), 'pn'); cb.type = 'checkbox'; cb.checked = !s.pn;
        cb.addEventListener('change', () => setView((q) => { if (cb.checked) delete q.pn; else q.pn = 1; }));
        phi.appendChild(cb); phi.appendChild(document.createTextNode(' ' + tp('pv_angles')));
        phi.title = tp('pv_angles_tip');
        prow.appendChild(phi);
        if (M && M.items.length && !s.pn) {
          const rf = el('span', 'sw-chk sw-ref');
          rf.appendChild(document.createTextNode(tp('pv_ref') + ' '));
          // (a menu of the app, not the list of the browser: the names keep their subscripts)
          const cur = M.ref == null ? null : M.items.find((it) => it.idx === M.ref);
          const rb = K(btn('<span class="sw-refn">' + (cur ? sub(cur.name) : M.src ? sub(M.src.name) : '—') + '</span> <span class="sw-car">▾</span>', () => refMenu(rb), 'sw-refb'), 'pr');
          rb.title = tp('pv_ref_tip'); rb.setAttribute('aria-haspopup', 'listbox');
          rf.appendChild(rb);
          prow.appendChild(rf);
        }
      }
      if (pv.includes('r') && ui.pw) {
        const parts = ui.pw.triParts(), ab = !!(app.thev && app.thev.a && app.thev.b && !app.thev.loadId);
        const cur = triOf(s), isSrc = (id) => parts.some(q => q.id === id && q.src);
        const chip = (html, on, fn, key) => { const b = K(btn(html, fn, 'sw-chip' + (on ? ' on' : '')), key); b.setAttribute('aria-pressed', String(!!on)); trow.appendChild(b); return b; };
        trow.appendChild(viewTag('r', t('pv_tri_of')));
        chip(esc(t('pv_tri_all')), cur === null, () => setView((q) => { delete q.tr; }), 'tr*').title = tp('pv_tri_all_tip');
        parts.forEach((p, k) => {
          if (p.src && (!k || !parts[k - 1].src)) trow.appendChild(el('i', 'sw-sep'));
          chip(sub(p.name), Array.isArray(cur) && cur.includes(p.id), () => setView((q) => {
            let a = Array.isArray(triOf(q)) ? triOf(q).slice() : [];
            // (the loads together, or the sources together: what is absorbed, or what is delivered)
            if (a.length && a.every(isSrc) !== p.src) a = [];
            a = a.includes(p.id) ? a.filter(id => id !== p.id) : a.concat([p.id]);
            if (a.length) q.tr = a; else delete q.tr;
          }), 'tr' + p.id).dataset.tri = p.id;
        });
        trow.appendChild(el('i', 'sw-sep'));
        if (ab) chip('A–B', cur === 'ab', () => setView((q) => { q.tr = 'ab'; }), 'trab').title = tp('tri_AB');
        const pk = K(btn(esc(t('tri_pickAB')), () => app.setTool('port'), 'sw-chip sw-ab'), 'trpick');
        pk.title = tp('tool_port_p_tip');
        trow.appendChild(pk);
        if (cur === 'ab') { const fb = K(btn('⇄ ' + esc(t('tri_flip')), () => ui.pw.flipAB(), 'sw-chip sw-ab'), 'trflip'); fb.title = tp('tri_ab_hint'); trow.appendChild(fb); }
        // (A and B are taken away as they were put: Franco, 30/12/2026, « después no lo podemos limpiar »)
        if (ab) { const xb = K(btn(DCS.Xw + ' ' + esc(t('pv_ab_clear')), () => { const q = sw(); if (q && q.tr === 'ab') delete q.tr; app.clearThevenin(); if (app.saveTabs) app.saveTabs(); update(false); rearrange(); }, 'sw-chip sw-ab sw-abx'), 'trabx'); xb.title = tp('pv_ab_clear_tip'); trow.appendChild(xb); }
        // which triangles: of the powers, of the impedances, or both (asked by Franco, 30/12/2026); one at least
        trow.appendChild(el('i', 'sw-brk'));
        const tk = s.tk === 'p' || s.tk === 'z' ? s.tk : '';
        for (const [k, lab] of [['p', 'pv_tri_kp'], ['z', 'pv_tri_kz']]) {
          const lb = el('label', 'sw-chk sw-kind');
          const cb = K(el('input'), 'tk' + k); cb.type = 'checkbox'; cb.checked = !tk || tk === k;
          cb.addEventListener('change', () => setView((q) => {
            const was = q.tk === 'p' || q.tk === 'z' ? q.tk : '', other = k === 'p' ? 'z' : 'p';
            if (cb.checked) delete q.tk;                 // (the one that was off comes back: both)
            else if (!was) q.tk = other;                  // (both were on: the other alone)
            else q.tk = other;                            // (the only one on, taken away: the other takes its place)
          }));
          lb.appendChild(cb); lb.appendChild(document.createTextNode(' ' + tp(lab)));
          trow.appendChild(lb);
        }
        // (several elements: what each one brings to P and to Q, drawn beside the legs when asked for)
        if (ui.pw.triBoxes(cur, false).many) {
          const lb = el('label', 'sw-chk sw-each');
          const cb = K(el('input'), 'tb'); cb.type = 'checkbox'; cb.checked = !!s.tb;
          cb.addEventListener('change', () => setView((q) => { if (cb.checked) q.tb = 1; else delete q.tb; }));
          lb.appendChild(cb); lb.appendChild(document.createTextNode(' ' + tp('pv_tri_each')));
          lb.title = tp('pv_tri_each_tip');
          trow.appendChild(lb);
        }
      }
    }
    // the phasor the angles are counted from, chosen in a menu: the sources as they are, or one of the phasors
    function refMenu(anchor) {
      const s = sw();
      if (!s || !app.pw) return;
      const M = phModel(s);
      if (!M) return;
      if (!menu.hidden && menuOf === anchor) { closeMenu(); return; }
      const pick = (k, src) => () => { closeMenu(); setView((q) => { q.ys.forEach((y, j) => { if (k != null && j === k) y.r = 1; else delete y.r; }); if (src) q.rs = src; else delete q.rs; }); };
      menu.innerHTML = '';
      // (a list that drops from its button: one choice a line, the present one ticked; the sources of the sheet
      // first, each by its name, then the other phasors of the plot)
      const line = (html, fn, on, color) => { const b = btn('<i class="sw-tick">' + (on ? '✓' : '') + '</i>' + '<span>' + html + '</span>' + (color ? '<i class="sw" style="background:' + color + '"></i>' : ''), fn, on ? 'on' : ''); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(!!on)); return b; };
      const sc = el('div', 'swmenu-sc'); sc.setAttribute('role', 'listbox');
      const srcs = refSources(), cur = M.ref == null ? null : M.items.find((it) => it.idx === M.ref);
      const colOf = (name) => { const it = M.items.find((q) => q.name === name); return it && s.ys[it.idx] ? yCol(s.ys[it.idx]) : ''; };
      if (srcs.length) sc.appendChild(el('div', 'swmenu-t', esc(tp('pv_ref_srcs'))));
      for (const q of srcs) sc.appendChild(line(sub(q.name), pick(null, q.id), cur ? cur.name === q.name : !!(M.src && M.src.id === q.id), colOf(q.name)));
      const others = M.items.filter((it) => it.rms > 1e-12 && !srcs.some((q) => q.name === it.name));
      if (others.length) sc.appendChild(el('div', 'swmenu-t', esc(tp('pv_ref_sigs'))));
      for (const it of others) sc.appendChild(line(sub(it.name), pick(it.idx), M.ref === it.idx, s.ys[it.idx] ? yCol(s.ys[it.idx]) : ''));
      menu.appendChild(sc);
      placeMenu(anchor, true);
      const first = menu.querySelector('.on') || menu.querySelector('button');
      if (first && !matchMedia('(pointer:coarse)').matches) first.focus({ preventScroll: true });
    }
    // the triangles of what: null (every load), ids of elements that are still there, or 'ab'
    function triOf(s) {
      if (s.tr === 'ab') return app.thev && app.thev.a && app.thev.b && !app.thev.loadId ? 'ab' : null;
      if (!Array.isArray(s.tr)) return null;
      const a = s.tr.filter(id => app.circuit.comps.some(c => c.id === id));
      return a.length ? a : null;
    }
    // the component whose regions are shaded, chosen in a list
    function zonesSel(row) {
      const s = sw(), nl = app.circuit.comps.filter(zoneable);
      if (!nl.length) return;
      row.appendChild(el('span', 'sw-lab sw-zl', esc(t('sw_zones'))));
      const zs = K(el('select', 'sw-key'), 'z');
      const z = zcomp();
      zs.appendChild(Object.assign(el('option', null, '—'), { value: '' }));
      for (const q of nl) zs.appendChild(Object.assign(el('option', null, esc(q.name)), { value: q.id }));
      zs.value = z ? z.id : '';
      zs.title = tp('sw_zones_tip');
      zs.addEventListener('change', () => { app.checkpoint(); s.z = zs.value; app.commit(); });
      row.appendChild(zs);
    }

    // (drawn into a box aside and put in place only when it changed: a live refresh, 30 times a second while a
    // source varies, must not replace the item under the pointer between press and release; the handlers read
    // the sweep as it is when clicked)
    let legHTML = '', segHTML = '';
    function renderLegend(cvs) {
      const out = legend;
      const legendBox = document.createElement('div'), segBox = document.createElement('span');
      fillLegend(legendBox, cvs, segBox);
      // (compared with what was put, not with what is there: the grid of the signals has its width written on it
      // afterwards, and a list that never looks the same is replaced at each refresh, its ✕ lost under the finger)
      const h = legendBox.innerHTML, hs = segBox.innerHTML;
      if (h !== legHTML || (h && !out.firstChild)) { out.replaceChildren(...legendBox.childNodes); legHTML = h; sigKey = ''; }
      if (hs !== segHTML || (hs && !useg.firstChild)) { useg.replaceChildren(...segBox.childNodes); segHTML = hs; }
      legend.classList.toggle('sigs', viewsOn());
      sizeSignals();
    }
    /* the signals in columns that line up (asked by Franco, 31/12/2026: « ¿no se puede alinear en dos columnas bien
     * alineadas? »): a grid whose columns all have the width of the widest signal, as many as the window has room
     * for; in each cell the name on the left, the value and the angle against the ✕ on the right */
    let sigKey = '';
    function sizeSignals() {
      const g = legend.querySelector('.sw-sgrid');
      if (!g || !g.offsetWidth) { sigKey = ''; return; }
      const key = g.textContent + '|' + getComputedStyle(g).fontSize;
      if (key === sigKey && g.style.getPropertyValue('--sgw')) return;
      let w = 0;
      for (const it of g.querySelectorAll('.sw-item.sig')) { let x = 2; for (const e of it.children) x += e.getBoundingClientRect().width; w = Math.max(w, x); }
      sigKey = key;
      g.style.setProperty('--sgw', Math.ceil(w || 80) + 'px');
    }
    // (an electrotechnics sheet: the list of the quantities is that of the curves and of the phasors, « Signals »,
    // each one a chip; the choice of the unit of the plot against time goes to the strip of that view, segBox)
    function fillLegend(legend, cvs, segBox) {
      const s = sw(), fam = data && data.runs.length > 1 ? data.runs : null;
      // (the triangles alone: they are not those of the curves, no list over them)
      if (viewsOn() && pvOf(s) === 'r') return;
      // voltages and currents (and powers) are not on the same axis: with several units, a selector says which
      // the plot shows, and the legend lists only those curves
      // (one plot for each unit: every curve is shown, nothing to choose)
      const units = unitsOf(cvs);
      const von = viewsOn(), pv = pvOf(s), every = von;
      const M = von && pv.includes('p') && app.pw ? phModel(s) : null;
      const top = legend;
      if (von) {
        const head = el('span', 'sw-vt sw-sig', '<span>' + esc(t('pv_signals')) + '</span>');
        if (s.ys.length) { const cb = btn(DCS.Xw + ' ' + esc(t('pv_clear')), clearAll, 'sw-clr'); cb.title = tp('pv_clear_t'); head.appendChild(cb); }
        top.appendChild(head); legend = el('div', 'sw-sgrid'); top.appendChild(legend);
      }
      if (units.length > 1 && !stack && pv.includes('t')) {
        const seg = el('span', 'seg sw-units');
        for (const u of units) {
          const n = cvs.filter(q => q && q.u === u).length;
          const b = btn((UNAME[u] ? t(UNAME[u]) : u) + (von ? '' : ' (' + n + ')'), () => { if (axisU === u) return; axisU = u; update(false); }, u === axisU ? 'active' : '');
          b.title = tp('sw_axis');
          seg.appendChild(b);
        }
        (von && segBox ? segBox : legend).appendChild(seg);
      }
      s.ys.forEach((y, j) => {
        const cvv = cvs[j];
        if (!cvv || (!stack && !every && cvv.u !== axisU)) return;
        const it = el('span', 'sw-item' + (von ? ' sig' : ''));
        // with a family the colours are the values of the family, the curves differ by their line
        // (the phasors: the RMS value and the angle of each, beside its name; a current is drawn dashed there)
        const pz = M ? M.items.find((q) => q.idx === j) : null;
        const swatch = fam ? `<i class="sw ln${dashIdx(s, y)}" style="border-color:var(--fg)"></i>` : `<i class="sw" style="background:${yCol(y)}"></i>`;
        const pzH = pz ? '<span class="sw-pz">' + esc(fmt(pz.rms, cvv.u)) + (pz.deg == null || s.pn ? '' : ' ∠' + esc(C.fmtDeg(pz.deg))) + '</span>' : '';
        const nm = el('span', 'sw-name', swatch + sub(cvv.name) + (von ? '' : (pzH ? ' ' : '') + pzH));
        if (M && cvv.u === 'A') nm.classList.add('cur');
        it.appendChild(nm);
        // (in the grid of the signals the value is a cell of its own: against the ✕, so that the values line up)
        if (von && pzH) it.insertAdjacentHTML('beforeend', pzH);
        const x = btn(DCS.X, () => { const s2 = sw(); if (!s2 || !s2.ys[j]) return; app.checkpoint(); if (s2.ys.length > 1 || (app.power() && s2.pv)) s2.ys.splice(j, 1); else if (s2.x || s2.t) s2.off = 1; else delete app.circuit.sweep; app.commit(); }, 'sw-del');
        x.title = tp('sw_remove');
        it.appendChild(x);
        legend.appendChild(it);
      });
      if (von) {
        if (!s.ys.length) top.appendChild(el('span', 'sw-none', esc(t('pv_sig_hint'))));
        legend = top;
      }
      if (fam) {
        const fc = fcomp(), fp = fparam();
        // a tap on a value of the family puts it in the circuit: the operating point moves to that curve
        const act = activeFam();
        fam.forEach((r, k) => {
          const it = el('span', 'sw-item sw-fv' + (k === act ? ' on' : ''), `<i class="sw" style="background:${DCS.iv.slot(k)}"></i>` + sub(paramName(fc, s.f.key)) + ' = ' + esc(fmt(r.fv, fp.unit)));
          it.title = tp('sw_fam_use');
          const fv = r.fv;
          it.addEventListener('click', () => { const s2 = sw(), fc2 = fcomp(); if (!s2 || !s2.f || !fc2 || k === activeFam()) return; app.checkpoint(); fc2.props[s2.f.key] = fv; app.liveMark(fc2.id, 900); app.commit(); });
          legend.appendChild(it);
        });
      }
      // the regions shaded
      const zc = zcomp();
      if (zc && data && data.runs[0] && data.runs[0].zs) {
        const seen = new Set(data.runs[0].zs.filter(Boolean));
        const zset = zoneSet(zc);
        for (const st of Object.keys(zset)) if (seen.has(st)) legend.appendChild(el('span', 'sw-item', `<i class="sw reg" style="background:${colOf(zset[st][1])}"></i>` + esc(zc.name) + ' ' + esc(t(zset[st][0]))));
      }
    }
    // the line of a curve inside a family: solid, dashed, dotted…
    const DASHES = [null, [7, 4], [2, 3], [9, 3, 2, 3]];
    const dashIdx = (s, y) => s.ys.indexOf(y) % DASHES.length;

    /* ---------- refresh: after every change (live: while a value is dragged) ---------- */
    let liveRaf = 0;
    function update(live) {
      const shown = !win.hidden;
      update0(live);
      equations(live);
      // (on a large screen the window has its place under the circuit, or beside it)
      ui.placePlots();
      if (shown && win.hidden) rearrange();   // (gone: the other windows and the circuit take the room)
    }
    // a title that the buttons would cut takes the first row, with the buttons of the window; the tools go under it
    let rowsKey = '', headW = 0;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { const w = head.clientWidth; if (w) { headW = w; headRows(); } }).observe(head);
    // (docked beside the circuit, the plots take what the header and the list of the signals leave of the column:
    // when that list gains or loses a row, the plots are sized again — a row less left a blank under the window)
    if (typeof ResizeObserver !== 'undefined') {
      let lh = -1, raf = 0;
      new ResizeObserver(() => {
        const h = legend.offsetHeight + head.offsetHeight;
        if (h === lh) return;
        lh = h;
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (win.classList.contains('pinned') && ui.sizePinned && ui.sizePinned()) update(false); });
      }).observe(legend);
    }
    // (a button that comes or goes changes the room of the title)
    new MutationObserver(() => headRows()).observe(head, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    function headRows() {
      const what = title.dataset.h + ' ' + Array.from(head.children, b => (b.hidden ? 0 : 1)).join('');
      if (headW + ' ' + what === rowsKey) return;
      const w = head.clientWidth;
      if (!w) return;                    // (not shown yet: measured when it is)
      headW = w; rowsKey = w + ' ' + what;   // (the width it was measured at: the window may be about to change places)
      head.classList.remove('two');
      if (title.scrollWidth > title.clientWidth + 1) head.classList.add('two');
    }
    function titleOf(s, cvs) {
      const c = xcomp();
      const names = cvs.filter(q => q && (stack || q.u === axisU)).map(q => sub(q.name));
      // (an electrotechnics sheet: the views that are not against time name the window)
      // (an electrotechnics sheet: the same title whatever the views shown; each view is named over its drawing)
      const von = viewsOn();
      const th = von ? esc(t('pv_win'))
        : (names.length ? names.join(', ') : esc(t('sw_title'))) + ' <span class="sw-vs">' + esc(t('sw_vs')) + '</span> ' + (c ? sub(paramName(c, s.x.key)) : '<i>t</i>');
      if (title.dataset.h !== th) { title.dataset.h = th; title.innerHTML = th; }
      headRows();
    }
    // the title and the legend again (the window maximised or restored: one plot for each unit, or one plot)
    function heading() {
      const s = sw();
      if (!s || win.hidden) return;
      const cvs = s.ys.map(y => curve(y, app.circuit, app.net));
      titleOf(s, cvs); renderLegend(cvs);
    }
    function update0(live) {
      const s = sw();
      const hidden = (app.quizHidden && app.quizHidden());
      if (!s || hidden) {
        // (a live refresh, e.g. a varying source running, leaves the menu of what to measure open)
        win.hidden = true; banner.hidden = true;
        showB.hidden = hidden || !ui.plotKept() || ui.isDocked();
        if (!live || hidden) closeMenu();
        if (!s && app.sweepPicking) stopPick();
        return;
      }
      // curves of components that are gone are dropped; a swept component that is gone: pick another one
      const net = app.net;
      s.ys = s.ys.filter(y => y.n || (y.wi ? !net || wirePiece(net, y.wi) : app.circuit.comps.some(c => c.id === y.id)));
      if (!s.ys.length && !(app.power() && s.pv)) { delete app.circuit.sweep; win.hidden = true; stopPick(); return; }
      if (!s.ys.length) { s.x = null; s.t = 1; }
      if (s.x && !xcomp()) s.x = null;
      // (a range with equal limits shows nothing: the default one instead)
      if (s.x && s.x.from === s.x.to && xparam()) { const [a, b] = defRange(xcomp(), xparam()); if (a !== b) Object.assign(s.x, { from: a, to: b, log: false }); }
      if (s.f && (!fcomp() || !fparam())) delete s.f;
      if (!s.x && !s.t && picking !== 'x') { inUpdate = true; startPick('x'); inUpdate = false; }
      if (picking) {
        win.hidden = true; closeMenu(); document.getElementById('selbar').hidden = true;
        // (drawn again only when it changes: not under the finger at every live refresh)
        if (!live || banner.hidden) showBanner(s.ys.map(y => curve(y, app.circuit, net)));
        return;
      }
      banner.hidden = true;
      const wasHidden = win.hidden, was = rows + '|' + both + '|' + win.classList.contains('compact');
      win.hidden = false; showB.hidden = true;
      layoutPlots();
      // (shown, or its plots changed: the windows are arranged again, clear of each other and of the circuit)
      if (wasHidden || was !== rows + '|' + both + '|' + win.classList.contains('compact')) rearrange();
      closeB.title = tp('close'); maxB.title = tp(win.classList.contains('max') ? 'sw_restore' : 'iv_expand');
      setB.title = tp('sw_settings');
      csvB.title = tp('exp_title'); csvB.setAttribute('aria-label', csvB.title);
      // (∿ t: only when the value that varies on the plot is a source that varies in time)
      timeB.hidden = !(s.x && inputComp(s));
      timeB.classList.toggle('on', !!s.t); timeB.title = tp('sw_time_tip');
      const noT = viewsOn() && !pvOf(s).includes('t');
      tzIn.hidden = tzOut.hidden = !s.t || !span() || noT;
      curB.hidden = viewsOn() || noRoom(s) || noT;   // (the sweep, its input and its output together: a phone has no room for the reading)
      curB.title = tp('cur_tip');
      lvB.hidden = !s.t || !levelT() || noT;
      lvB.classList.toggle('on', levelsOn(s)); lvB.title = tp('sw_lv_tip');
      if (!tzIn.hidden) { const sp = U.format(span(), 's', { trim: true }); tzIn.title = tp('sw_tz_in', { t: sp }); tzOut.title = tp('sw_tz_out', { t: sp }); }
      // (the equations are those of the DC circuit: not for a circuit with capacitors or inductors)
      eqB.hidden = app.sim.active || viewsOn();
      const cvs = s.ys.map(y => curve(y, app.circuit, net));
      // the unit of the y axis: the one chosen, else that of the first curve
      const units = cvs.filter(Boolean).map(q => q.u);
      if (!units.includes(axisU)) axisU = units[0] || 'V';
      const c = xcomp();
      titleOf(s, cvs);
      if (!live) render();
      if (s.t) timeData(s, live); else { tdata = null; tKey = ''; }
      if (!c) { data = null; dataKey = ''; spec = null; renderLegend(cvs); draw(); readout(cvs); return; }
      const key = keyOf(s);
      let later = false;
      if (key !== dataKey || (!live && !dataFull)) {
        if (live) {
          // while a value is dragged or a source varies: fewer points, once per frame. The plot is drawn then,
          // curves and points together (drawn now, the points would be ahead of the curves by one frame)
          later = !!data;
          if (!liveRaf) liveRaf = requestAnimationFrame(() => {
            liveRaf = 0;
            const s2 = sw();
            if (!s2 || !s2.x) return;
            data = safeRun(s2, NLIVE); dataKey = keyOf(s2); dataFull = false;
            const cvs2 = s2.ys.map(y => curve(y, app.circuit, app.net));
            renderLegend(cvs2); draw(); readout(cvs2);
          });
        } else { data = safeRun(s, s.f ? NFAM : NPTS); dataKey = key; dataFull = true; }
      }
      renderLegend(cvs);
      if (!later) { draw(); readout(cvs); }
    }
    /* ---------- the equation of each curve: y = k1·u1 + k2·u2 + … + c, in the region the circuit is in now
     * (DCS.equation). Worked out again when the circuit changes; while a value is dragged or a source varies,
     * a few times a second at most ---------- */
    let eqKey = '', eqTimer = 0;
    function equations(live) {
      const s = sw();
      eqB.classList.toggle('on', eqOn());
      eqB.title = tp('sw_eq');
      if (!s || !eqOn() || win.hidden || app.sim.active) { eqrow.hidden = true; return; }
      const res = app.result && app.result.ok ? app.result : null;
      // while Play runs there are no equations (the devices change region as the sources vary): a line says
      // they come on pause, and they are worked out for the instant reached
      const playing = app.waving() && !C.wave.paused;
      const key = JSON.stringify([playing ? app.circuit.comps : app.circuit.comps.map(c => (C.waving(c) ? withVal(c, C.srcKey(c), C.srcValue(c)) : C.clocked(c) ? held(c) : c)), app.circuit.wires, app.circuit.nodeNames,
        s.ys.map(y => [y.n, y.id, y.q, y.wi, y.c]), playing ? 'play' : res && res.states, app.settings.tempC, Array.from(C.pressed), DCS.i18n.getLang(), axisU]);
      if (key === eqKey && !eqrow.hidden) return;
      if (playing) {
        eqKey = key;
        const h1 = eqrow.hidden ? 0 : eqrow.offsetHeight;
        eqrow.hidden = false;
        eqrow.innerHTML = `<div class="eq-note">${t('eq_play')}</div>`;
        if (Math.abs(eqrow.offsetHeight - h1) > 2) rearrange();
        return;
      }
      if (live) { if (!eqTimer) eqTimer = setTimeout(() => { eqTimer = 0; equations(false); }, 200); return; }
      eqKey = key;
      const h0 = eqrow.hidden ? 0 : eqrow.offsetHeight;
      eqrow.hidden = false;
      // (the curves on the axis only: those the plot shows, voltages or currents)
      const rs = [];
      eqrow.innerHTML = s.ys.map((y) => {
        const cv = curve(y, app.circuit, app.net);
        if (!cv || cv.u !== axisU) return '';
        // (the voltage of a voltage source, the current of a current source: its own value)
        const c = y.id ? app.circuit.comps.find(q => q.id === y.id) : null;
        const self = c && ((c.type === 'vsource' && y.q === 'v') || (c.type === 'isource' && y.q === 'i')) ? c.id : null;
        let r;
        try { r = DCS.equation.compute(app.circuit, measureOf(y), { unit: cv.u, tempC: app.settings.tempC, prevStates: res && res.states, prevV: res && res.v, self }); }
        catch (e) { console.error(e); r = { error: 'nosol' }; }
        rs.push(r);
        return '<div class="eqn">' + DCS.equation.html(r, `<span style="color:${yCol(y)}">${sub(cv.name)}</span>`, t, (id, st) => stateName(app.circuit, id, st)) + '</div>';
      }).join('') + DCS.equation.othersNote(rs, t);
      // (taller or shorter: the windows are arranged again)
      if (Math.abs(eqrow.offsetHeight - h0) > 2) rearrange();
    }
    /* ---------- against time: two periods of the slowest source, the page the present instant is in ---------- */
    const page = () => { const sp = span(); return sp ? Math.floor(C.wave.t / sp + 1e-9) : 0; };
    // the input drawn with the curves against time: the source that varies in the transfer plot; without a
    // transfer plot, the only source that varies
    function inputComp(s) {
      const xc = xcomp();
      if (xc) return C.waving(xc) && s.x.key === C.srcKey(xc) ? xc : null;
      const ws = app.circuit.comps.filter(C.waving);
      return ws.length === 1 ? ws[0] : null;
    }
    function timeKey(s) {
      const z = zcomp();
      return JSON.stringify([app.circuit.comps, app.circuit.wires, app.circuit.nodeNames, s.ys.map(y => [y.n, y.id, y.q, y.wi]), s.x && s.x.id, z && z.id, app.settings.tempC, Array.from(C.pressed), page()]);
    }
    function safeTime(s, n) {
      const sp = span(), z = zcomp();
      if (!sp) return null;
      const ic = inputComp(s);
      try { return runTime(app.circuit, s.ys, page() * sp, sp, n, app.settings.tempC, z && z.id, ic && ic.id); } catch (e) { console.error(e); return null; }
    }
    /* A circuit with capacitors or inductors: the curves come from the simulation (the page so far, and the
     * page before it, drawn faint; in steady state, the periods of the page). Each solution is read with the
     * netlist it was computed with (a switch thrown since renumbers the nodes). */
    const cvMemo = new WeakMap();
    function simData(s) {
      const z = zcomp();
      const wires = s.ys.some(y => { const c = y.id && compById(y.id); return c && C.isSwitch(c); });
      const cvsOf = (net) => { let v = cvMemo.get(net); if (!v || v.key !== s.ys.length + '|' + s.ys.map(y => y.id + y.q + y.n + y.wi).join()) { v = { key: s.ys.length + '|' + s.ys.map(y => y.id + y.q + y.n + y.wi).join(), cvs: s.ys.map(y => curve(y, app.circuit, net)) }; cvMemo.set(net, v); } return v.cvs; };
      let d = null;
      try {
        d = app.sim.series(s.ys.length, (res, net) => {
          net = net || app.net;
          if (wires || !res.dressed) app.dress(res, net, wires);
          return cvsOf(net).map(cv => cval(cv, res));
        }, z && z.id, JSON.stringify([s.ys.map(y => [y.n, y.id, y.q, y.wi]), wires]), (imp, net) => {
          // (the impulses of an instant: areas, read as the values are, with the same signs)
          net = net || app.net;
          if (wires || !imp.dressed) app.dress(imp, net, wires);
          return cvsOf(net).map(cv => { const a = !cv ? 0 : cv.wid ? (cv.q === 'p' ? 0 : wireI(cv, imp)) : cv.node != null ? (cv.node ? imp.v[cv.node] : 0) : cv.q === 'v' || cv.q === 'i' ? qval(imp, cv.c, cv.q) : 0; return isFinite(a) ? a : 0; });
        });
      } catch (e) { console.error(e); d = null; }
      if (!d) return null;
      // a page of very many instants: what is drawn keeps, in each sliver of time, the lowest and the highest
      // of every curve (the whole of it stays for the CSV file)
      const thin = thinned(d, d.span);
      if (thin) { d.full = { ts: d.ts, ys: d.ys }; d.ts = thin.ts; d.ys = thin.ys; d.zs = thin.zs; }
      if (d.ghost) { const g = thinned(d.ghost, d.span); if (g) d.ghost = g; }
      const ic = inputComp(s);
      d.xv = ic ? Float64Array.from(d.ts, (t) => C.srcValue(ic, d.t0 + t)) : null;
      return d;
    }
    function thinned(d, span) {
      const n = d.ts.length, NB = 700;
      if (n <= 4 * NB || !(span > 0)) return null;
      const m = d.ys.length, keep = [], w = span / NB;
      const lo = new Int32Array(m), hi = new Int32Array(m);
      let k = 0;
      while (k < n) {
        const b = Math.floor(d.ts[k] / w), k0 = k;
        for (let j = 0; j < m; j++) { lo[j] = -1; hi[j] = -1; }
        while (k < n && Math.floor(d.ts[k] / w) === b) {
          for (let j = 0; j < m; j++) {
            const v = d.ys[j][k];
            if (v !== v) continue;
            if (lo[j] < 0 || v < d.ys[j][lo[j]]) lo[j] = k;
            if (hi[j] < 0 || v > d.ys[j][hi[j]]) hi[j] = k;
          }
          k++;
        }
        const pick = [k0, k - 1];
        for (let j = 0; j < m; j++) if (lo[j] >= 0) pick.push(lo[j], hi[j]);
        pick.sort((p, q) => p - q);
        for (let q = 0; q < pick.length; q++) if (!q || pick[q] !== pick[q - 1]) keep.push(pick[q]);
      }
      const ts = new Float64Array(keep.length), ys = d.ys.map(() => new Float64Array(keep.length)), zs = new Array(keep.length);
      for (let q = 0; q < keep.length; q++) { const i = keep[q]; ts[q] = d.ts[i]; for (let j = 0; j < m; j++) ys[j][q] = d.ys[j][i]; zs[q] = d.zs ? d.zs[i] : null; }
      return { ts, ys, zs };
    }
    function timeData(s, live) {
      if (app.sim.active) { tdata = simData(s); tKey = ''; tFull = true; clearTimeout(tIdle); return; }
      const key = timeKey(s);
      if (key === tKey) return;
      if (!live || !tdata) { tdata = safeTime(s, NT); tKey = key; tFull = true; clearTimeout(tIdle); return; }
      // while a value is dragged: fewer instants, once per frame; all of them once it rests
      if (!tRaf) tRaf = requestAnimationFrame(() => {
        tRaf = 0;
        const s2 = sw();
        if (!s2 || !s2.t) return;
        tdata = safeTime(s2, NTLIVE); tKey = timeKey(s2); tFull = false;
        draw();
      });
      clearTimeout(tIdle);
      tIdle = setTimeout(() => {
        const s2 = sw();
        if (!s2 || !s2.t || tFull) return;
        tdata = safeTime(s2, NT); tKey = timeKey(s2); tFull = true;
        draw();
      }, 220);
    }
    /* Another source varies (not the swept one): the curves move with it, and the vertical axis must not follow
     * every instant. The sweep is run beforehand at instants over a whole period and the axis takes the range of
     * all of them; computed again only when something else than the time changes. */
    let prKey = '', prVal = null;
    function periodRange(s, cvs) {
      if (!app.circuit.comps.some(c => C.varying(c) && c.id !== s.x.id)) return null;
      const key = JSON.stringify([app.circuit.comps, app.circuit.wires, app.circuit.nodeNames, s.x, s.ys.map(y => [y.n, y.id, y.q, y.wi]), s.f || null, axisU, app.settings.tempC, Array.from(C.pressed)]);
      if (key === prKey) return prVal;
      const vs = [];
      const t0 = C.wave.t;
      try {
        const all = DCS.iv.waveTimes(app), step = Math.max(1, Math.ceil(all.length / 48));
        for (let k = 0; k < all.length; k += step) {
          C.wave.t = all[k];
          const d = safeRun(s, NLIVE);
          if (!d) continue;
          for (const r of d.runs) s.ys.forEach((y, j) => {
            if (!cvs[j] || cvs[j].u !== axisU) return;
            for (const arr of [r.ys[j], r.back && r.back[j]]) if (arr) for (const v of arr) if (isFinite(v)) vs.push(v);
          });
        }
      } finally { C.wave.t = t0; }
      prKey = key; prVal = vs.length ? { win: robustRange(vs) } : null;
      return prVal;
    }
    /* The range of the vertical axis: all the values, unless a few of them shoot far away (a curve that goes off
     * near one end of the sweep, as a current with nothing to limit it): then that side is cut a little beyond
     * the bulk of the curve (5 % to 95 % of the points), and the curve leaves the plot with a mark (offMarks). */
    function robustRange(v) {
      const a = v.filter(isFinite).sort((p, q) => p - q), n = a.length;
      if (!n) return null;
      const lo = a[0], hi = a[n - 1];
      const qa = a[Math.floor(0.05 * (n - 1))], qb = a[Math.ceil(0.95 * (n - 1))], core = qb - qa;
      if (!(core > 0)) return { lo, hi };
      return { lo: qa - lo > 1.5 * core ? qa - 0.5 * core : lo, hi: hi - qb > 1.5 * core ? qb + 0.5 * core : hi };
    }
    function safeRun(s, n) {
      const z = zcomp();
      try { return runAll(app.circuit, s, n, app.settings.tempC, z && z.id); } catch (e) { console.error(e); return null; }
    }

    // the values now, in the circuit as it is (they follow the cursor)
    function now(cvs) {
      const res = app.result && app.result.ok ? app.result : null;
      return cvs.map(cvv => {
        if (!cvv || !res) return NaN;
        return cval(cvv, res);
      });
    }
    // the values now on the curves against a swept value. With capacitors or inductors these curves are those of
    // the DC operating point (capacitors open, inductors like wires): so is the point on them, whatever the
    // instant of the simulation shown
    let dcMemo = null;
    function nowX(cvs) {
      if (!app.sim.active) return now(cvs);
      const c = xcomp(), s = sw();
      if (!c || !s || !app.net) return now(cvs);
      const key = valNow(c, s.x.key) + '|' + C.wave.t * (app.circuit.comps.some(C.varying) ? 1 : 0) + '|' + JSON.stringify(s.ys.map(y => [y.n, y.id, y.q, y.wi]));
      if (!dcMemo || dcMemo.net !== app.net || dcMemo.key !== key) {
        let vals = null;
        try { vals = valuesAt(valNow(c, s.x.key), cvs); } catch (e) { vals = null; }
        dcMemo = { net: app.net, key, vals: vals || cvs.map(() => NaN) };
      }
      return dcMemo.vals;
    }
    // the curve of the family that the circuit is on now (its value is the one of the component), or −1
    function activeFam() {
      const s = sw(), fc = fcomp();
      if (!fc || !data || data.runs.length < 1 || data.runs[0].fv === null) return -1;
      const v = valNow(fc, s.f.key);
      return data.runs.findIndex(r => Math.abs(r.fv - v) <= 1e-9 * Math.max(Math.abs(v), 1e-12));
    }
    // the circuit solved with the swept value x, from the solution now (same branch of a hysteresis loop)
    function valuesAt(x, cvs) {
      const s = sw(), c = xcomp();
      const cx = withVal(c, s.x.key, x);
      const ckt = { comps: app.circuit.comps.map(q => (q === c ? cx : q)), wires: app.circuit.wires, nodeNames: app.circuit.nodeNames };
      const net = N.build(ckt);
      const res = S.solve(net.ckt, { prevStates: app.prevStates, prevV: app.prevV && app.prevV.length === net.ckt.nodeCount ? app.prevV : null, tempC: app.settings.tempC, budget: 400 });
      if (!res.ok) return null;
      return s.ys.map((y, j) => {
        if (!cvs[j]) return NaN;
        const cv2 = curve(y, ckt, net);
        if (!cv2) return NaN;
        return cval(cv2, res);
      });
    }
    // the slope of every curve at the present value: dY/dX by a small step on each side
    function slopes(cvs) {
      const s = sw(), c = xcomp(), p = xparam();
      if (!c || !p || !app.result || !app.result.ok) return null;
      const xv = valNow(c, s.x.key);
      const h = 1e-4 * Math.max(Math.abs(s.x.to - s.x.from), Math.abs(xv), 1e-12);
      let a = xv - h, b = xv + h;
      if (p.min != null && a < p.min) a = xv;
      if (p.max != null && b > p.max) b = xv;
      if (a === b) return null;
      try {
        const ya = a === xv ? nowX(cvs) : valuesAt(a, cvs), yb = b === xv ? nowX(cvs) : valuesAt(b, cvs);
        if (!ya || !yb) return null;
        return cvs.map((q, j) => {
          const d = yb[j] - ya[j];
          if (!isFinite(d)) return NaN;
          return Math.abs(d) <= 1e-9 * Math.max(Math.abs(ya[j]), Math.abs(yb[j]), 1e-12) ? 0 : d / (b - a);
        });
      } catch (e) { return null; }
    }
    const slopeUnit = (yu, xu) => (xu ? yu + '/' + xu : yu);
    const slot = (text) => '<span class="sw-val">' + esc(text) + '</span>';
    function readout(cvs) {
      const s = sw(), c = xcomp(), p = xparam();
      if (!c || !p) {
        if (!s || !s.t) { read.innerHTML = ''; return; }
        // against time only: the instant (the values are on the circuit, next to each component)
        const sp = span();
        const parts = sp && app.instants() ? ['<b class="sw-it"><i>t</i> = ' + slot(U.format(Math.max(0, C.wave.t - (tdata ? tdata.t0 : page() * sp)), 's', { digits: 3 })) + '</b>'] : [];
        const zc = zcomp(), res = app.result && app.result.ok ? app.result : null;
        if (zc && res && res.el[zc.id] && zoneSet(zc)[res.el[zc.id].state]) parts.push(esc(zc.name) + ' ' + esc(t(zoneSet(zc)[res.el[zc.id].state][0])));
        read.innerHTML = parts.map((x) => '<span class="sw-p">' + x + '</span>').join('');
        return;
      }
      const vals = nowX(cvs);
      const parts = ['<b>' + sub(paramName(c, s.x.key)) + ' = ' + esc(fmt(valNow(c, s.x.key), p.unit, 4)) + '</b>'];
      const fam = !!fcomp();
      if (fam) { const fc = fcomp(), fp = fparam(); parts.push(sub(paramName(fc, s.f.key)) + ' = ' + esc(fmt(valNow(fc, s.f.key), fp.unit))); }
      // each value with its slope (a gain V/V, a transconductance A/V, a resistance V/A…)
      const sl = slopes(cvs);
      const act = activeFam();
      s.ys.forEach((y, j) => {
        if (!cvs[j]) return;
        const k = sl ? sl[j] : NaN;
        const slope = isFinite(k) && !win.classList.contains('compact') ? ` <span class="sw-slope">(${esc(t('sw_slope'))} ${esc(U.format(k, slopeUnit(cvs[j].u, p.unit), { digits: 3, zero: 1e-300 }))})</span>` : '';
        const color = fam ? (act >= 0 ? DCS.iv.slot(act) : 'var(--fg)') : yCol(y);
        parts.push(`<span class="sw-it" style="color:${color}">${sub(cvs[j].name)} = ${slot(fmt(vals[j], cvs[j].u))}</span>${slope}`);
      });
      const zc = zcomp(), res = app.result && app.result.ok ? app.result : null;
      if (app.sim.active) parts.push('<span class="sw-slope">' + esc(t('sw_dc_note')) + '</span>');
      else if (zc && res && res.el[zc.id] && zoneSet(zc)[res.el[zc.id].state]) parts.push(esc(zc.name) + ' ' + esc(t(zoneSet(zc)[res.el[zc.id].state][0])));
      read.innerHTML = parts.map((x) => '<span class="sw-p">' + x + '</span>').join('');
    }

    // low plots (a phone): the name of the y axis, which is in the title and the legend, leaves its room
    const tight = () => (cpane.hidden ? tpane : cpane).clientHeight < 150;
    function draw() {
      if (win.hidden) return;
      yWin = null;
      if (!cpane.hidden) { drawX(); if (tpane.hidden) { curB.classList.toggle('on', cursors.state.on); if (cursors.sync()) rearrange(); } }
      if (!tpane.hidden) drawTime();
      if (!ipane.hidden) drawInput();
      if (!ppane.hidden) drawPh();
      if (!rpane.hidden) drawTri();
    }
    /* ---------- the phasors and the triangles of an electrotechnics sheet (js/pview.js) ---------- */
    const phEntries = (s) => s.ys.map((y) => ({ cv: curve(y, app.circuit, app.net), color: yCol(y), thin: thinOf(y), id: [y.n, y.id, y.q, y.wi].join('/') }));
    // (the sources of the sheet, each with the voltage that can be the reference 0°: its own, the first of a
    // three-phase one)
    const refSources = () => app.circuit.comps.filter((c) => c.type === 'acv' || c.type === 'src3').map((c) => { const cv = curve({ id: c.id, q: c.type === 'src3' ? 'V1' : 'v' }, app.circuit, app.net); return cv ? { id: c.id, name: cv.name, cv } : null; }).filter(Boolean);
    const refSource = (s) => { const L = refSources(); return L.find((q) => q.id === s.rs) || L[0] || null; };
    const phModel = (s) => { const k = s.ys.findIndex(y => y.r); return DCS.pview.model(app, phEntries(s), { ref: k < 0 ? null : k, src: k < 0 ? refSource(s) : null }); };
    let phDrawn = null;
    function drawPh(on) {
      const s = sw(), to = on || pcv;
      if (!s) return null;
      if (!app.pw) { DCS.pview.message(to, tp('pw_none')); return null; }
      const M = phModel(s);
      if (!M || !M.items.some(it => it.rms > 1e-12)) { DCS.pview.message(to, tp(s.ys.length ? 'pv_ph_none' : 'pv_empty_p')); return null; }
      const d = DCS.pview.drawPhasors(to, M, { topo: s.pm === 't', phi: !s.pn, cos: !!C.wave.cos, spin: spin.on && !on && s.pm !== 't' ? spinAngle() : null, tr: { circle: tp('pv_circle'), div: tp('pv_div') } });
      if (!on) phDrawn = d;
      return M;
    }
    function drawTri(on) {
      const s = sw(), to = on || rcv;
      if (!s || !ui.pw) return false;
      const r = ui.pw.triBoxes(triOf(s), !!s.tb);
      if (r.err) { DCS.pview.message(to, r.err, r.warn); return false; }
      const kb = s.tk === 'p' || s.tk === 'z' ? r.boxes.filter((b) => b.k === s.tk) : r.boxes;
      // (the one asked for is not there, a source has no triangle of impedances: said, rather than an empty box)
      if (!kb.length) { DCS.pview.message(to, tp(s.tk === 'z' ? 'pv_tri_noz' : 'pv_tri_nop')); return false; }
      DCS.pview.drawTriangles(to, kb);
      if (to === rcv) rcv.dataset.kinds = kb.map((b) => b.k).join('');   // (for the checks of the screens)
      return true;
    }
    /* « Turn »: the phasors turn at ω, slowed down (a turn in six seconds), and a line on the curves marks the
     * instant: the height of a phasor is the value of its curve there. */
    // (on: an instant is shown — the phasors turned to it, a dot on each tip and on each curve, a line on the curves;
    // run: it moves. Paused is on without run: the picture is frozen, to compare the curves and the phasors.
    // Franco, 30/12/2026: « se debería poder hacer pause, y play y stop. de este modo, el usuario puede congelar la
    // imagen y analizar la relación entre las señales temporales y los fasores »)
    const spin = { on: false, run: false, x: 0, raf: 0, last: 0 };
    const spinSpan = () => { const T = app.pw ? app.pw.T : 0; return tdata && tdata.span > 0 ? tdata.span : 2 * T; };
    const spinAngle = () => { const T = app.pw ? app.pw.T : 0; return T > 0 ? 2 * Math.PI * ((tdata ? tdata.t0 : 0) + spin.x - app.pw.tab[0].t) / T : 0; };
    // (the two names of the button, one over the other, the one in use seen: it is as wide for « Rotate » as for
    // « Pause », and the row does not move when it changes)
    const spinLabel = () => '<span class="sw-two"><span' + (spin.run ? ' hidden' : '') + '>▶ ' + esc(t('pv_spin')) + '</span><span' + (spin.run ? '' : ' hidden') + '>❚❚ ' + esc(t('pv_pause')) + '</span></span>';
    function spinStep(ts) {
      spin.raf = 0;
      const s = sw(), T = app.pw ? app.pw.T : 0;
      if (!spin.run) return;
      if (!spin.on || !s || win.hidden || ppane.hidden || !(T > 0) || s.pm === 't') { spinSet('stop'); return; }
      const dt = spin.last ? Math.min(0.1, (ts - spin.last) / 1000) : 0;
      spin.last = ts;
      spin.x = (spin.x + dt * T / 6) % spinSpan();
      drawPh();
      if (!tpane.hidden) drawTime();
      spin.raf = requestAnimationFrame(spinStep);
    }
    // 'play' (on from where it was), 'pause' (the instant stays), 'stop' (back to the drawing at rest)
    function spinSet(mode) {
      if (mode === true) mode = 'play'; else if (!mode) mode = 'stop';
      const was = spin.on;
      spin.on = mode !== 'stop'; spin.run = mode === 'play'; spin.last = 0;
      if (!spin.on) spin.x = 0;
      // (from rest: from the instant of the drawing at rest, where the phasor of the reference lies at 0°)
      else if (!was) {
        const s0 = sw(), M = s0 && app.pw ? phModel(s0) : null, T = app.pw ? app.pw.T : 0;
        if (M && T > 0) { const f = (-M.rot / 360 - ((tdata ? tdata.t0 : 0) - app.pw.tab[0].t) / T) % 1; spin.x = ((f + 1) % 1) * T; }
      }
      const b = prow.querySelector('.sw-spin:not(.sw-stop)'), st = prow.querySelector('.sw-stop');
      if (b) { b.classList.toggle('on', spin.run); b.innerHTML = spinLabel(); b.title = tp(spin.run ? 'pv_pause_tip' : 'pv_spin_tip'); }
      if (st) st.disabled = !spin.on;
      if (spin.raf) cancelAnimationFrame(spin.raf);
      spin.raf = 0;
      if (spin.run) spin.raf = requestAnimationFrame(spinStep); else draw();
    }
    // (an instant pointed at on the curves while the phasors turn or wait: they go there and wait)
    function spinAt(x) {
      if (!spin.on || !(x >= 0)) return false;
      spin.x = Math.max(0, Math.min(spinSpan() * 0.999999, x));
      spinSet('pause');
      return true;
    }
    // nothing to plot: a few words in the middle
    function message(cv, text) {
      const ctx = cv.getContext('2d'), col = DCS.render.colors();
      const dpr = Math.min(3, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = col.muted; ctx.font = '13px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // (two lines when it does not fit)
      const words = text.split(' '), lines = [''];
      for (const w of words) { const k = lines.length - 1, tr = lines[k] ? lines[k] + ' ' + w : w; if (ctx.measureText(tr).width > W - 24 && lines[k]) lines.push(w); else lines[k] = tr; }
      lines.forEach((ln, k) => ctx.fillText(ln, W / 2, H / 2 + (k - (lines.length - 1) / 2) * 17));
    }
    // a single curve on the axis: a line at its present value, across both plots (the point of the transfer
    // curve and the point of the wave are at the same height)
    function guide(s, cvs, vals) {
      if (!s.t || !tdata) return null;
      const on = s.ys.map((y, j) => j).filter(j => cvs[j] && cvs[j].u === axisU);
      return on.length === 1 && isFinite(vals[on[0]]) ? vals[on[0]] : null;
    }
    function drawX() {
      const s = sw(), c = xcomp(), p = xparam();
      const ctx = cv.getContext('2d');
      const col = DCS.render.colors();
      if (!s || !c || !p || !data) {
        message(cv, tp(data === null && c ? 'sw_none' : 'sw_pick_short'));
        spec = null;
        return;
      }
      const cvs = s.ys.map(y => curve(y, app.circuit, app.net));
      const vals = nowX(cvs);
      const fam = data.runs.length > 1 || data.runs[0].fv !== null;
      const fc = fam ? fcomp() : null, fp = fam ? fparam() : null;
      const series = [], points = [], jumps = [];
      let lo = Infinity, hi = -Infinity;
      const allv = [];   // every value on the axis, for its range
      const xs = data.runs[0].xs;
      const xv = valNow(c, s.x.key);
      const inRange = xv >= Math.min(s.x.from, s.x.to) && xv <= Math.max(s.x.from, s.x.to);
      const act = activeFam();
      const addRuns = (ys, name, color, dash, inline, dim) => {
        let pts = [];
        const flush = () => { if (pts.length > 1) series.push({ name, color, pts, dash, inline, dim, width: dim === false ? 2.6 : 2 }); pts = []; inline = false; };
        for (let k = 0; k < xs.length; k++) {
          const v = ys[k];
          if (!isFinite(v)) { flush(); continue; }
          pts.push([xs[k], v]);
          allv.push(v);
        }
        flush();
      };
      data.runs.forEach((r, fi) => {
        s.ys.forEach((y, j) => {
          const cvv = cvs[j];
          if (!cvv || cvv.u !== axisU || !r.ys[j]) return;
          const color = fam ? DCS.iv.slot(fi) : yCol(y);
          const dash = fam ? DASHES[dashIdx(s, y)] : null;
          // a family: the value of each curve written at its end (on the first quantity only)
          const nm = fam ? fmt(r.fv, fp.unit) : cvv.name;
          // with a family, the curve the circuit is on now stands out (the others lighter)
          const dim = fam && act >= 0 ? fi !== act : undefined;
          addRuns(r.ys[j], nm, color, dash, fam && j === s.ys.findIndex((q, i) => cvs[i] && cvs[i].u === axisU), dim);
          // the way back, when it is another curve (hysteresis)
          if (r.back && r.back[j]) {
            addRuns(r.back[j], nm, color, dash, false, dim);
            jumps.push({ ys: r.ys[j], up: true, color }, { ys: r.back[j], up: false, color });
          }
          if (!fam && isFinite(vals[j]) && inRange) points.push({ v: xv, i: vals[j], small: true, color });
        });
      });
      // with a family, the point of the circuit now (between the curves when its value is not one of them)
      if (fam && inRange) s.ys.forEach((y, j) => { if (cvs[j] && cvs[j].u === axisU && isFinite(vals[j])) points.push({ v: xv, i: vals[j], small: true, color: act >= 0 ? DCS.iv.slot(act) : col.fg }); });
      // the curves against time are on the same vertical axis
      if (!tpane.hidden && tdata) {
        const ext = (ys) => { for (let k = 0; k < ys.length; k++) { const v = ys[k]; if (isFinite(v)) allv.push(v); } };
        s.ys.forEach((y, j) => { if (cvs[j] && cvs[j].u === axisU && tdata.ys[j]) ext(tdata.ys[j]); });
      }
      const pr = periodRange(s, cvs), cur = robustRange(allv);
      // another source varies: the range of the whole period (an instant beyond the sampled ones, a peak
      // between two samples: it grows once and stays)
      const rng = pr && pr.win ? pr.win : cur;
      if (pr && pr.win && cur) { rng.lo = Math.min(rng.lo, cur.lo); rng.hi = Math.max(rng.hi, cur.hi); }
      if (rng) { lo = rng.lo; hi = rng.hi; }
      // the operating point is always in view
      s.ys.forEach((y, j) => { if (cvs[j] && cvs[j].u === axisU && isFinite(vals[j])) { lo = Math.min(lo, vals[j]); hi = Math.max(hi, vals[j]); } });
      if (!isFinite(lo)) { lo = -1; hi = 1; }
      let span = hi - lo;
      if (span < 1e-12 * Math.max(1, Math.abs(hi))) { const m = Math.abs(hi) * 0.1 || 1; lo -= m; hi += m; span = hi - lo; }
      const x0 = Math.min(s.x.from, s.x.to), x1 = Math.max(s.x.from, s.x.to);
      const lg = !!s.x.log && x0 > 0;
      const pw = { v0: x0, v1: x1 > x0 ? x1 : x0 + 1, i0: lo - 0.08 * span, i1: hi + 0.08 * span };
      yWin = { i0: pw.i0, i1: pw.i1 };
      const gv = guide(s, cvs, vals);
      // the regions of the chosen component, as bands from one point to the next
      const regions = [];
      const zc = zcomp(), zs = !fam && data.runs[0].zs;
      if (zc && zs) {
        const zset = zoneSet(zc);
        let k0 = 0;
        for (let k = 1; k <= xs.length; k++) {
          if (k < xs.length && zs[k] === zs[k0]) continue;
          const st = zs[k0];
          if (st && zset[st]) {
            const a = k0 === 0 ? pw.v0 : (lg ? Math.sqrt(xs[k0 - 1] * xs[k0]) : (xs[k0 - 1] + xs[k0]) / 2);
            const b = k === xs.length ? pw.v1 : (lg ? Math.sqrt(xs[k - 1] * xs[k]) : (xs[k - 1] + xs[k]) / 2);
            regions.push({ v0: Math.min(a, b), v1: Math.max(a, b), i0: pw.i0, i1: pw.i1, color: colOf(zset[st][1]), label: zc.name + ' ' + t(zset[st][0]) });
          }
          k0 = k;
        }
      }
      const yn = cvs.filter(q => q && q.u === axisU);
      spec = {
        win: pw, xlab: paramName(c, s.x.key), ylab: yn.length === 1 ? yn[0].name : axisU, xu: p.unit, yu: axisU, xlog: lg,
        series, points, lines: gv == null ? [{ vt: xv, thin: 1 }] : [{ vt: xv, thin: 1 }, { hz: gv, thin: 1 }], regions, tight: tight(), offMarks: true
      };
      DCS.iv.draw(cv, spec, null);
      // hysteresis: an arrow on the jump of each way (up on the way there, down on the way back)
      if (jumps.length) {
        const W = cv.clientWidth, H = cv.clientHeight, P = Object.assign({}, DCS.iv.PAD, spec.tight ? { T: DCS.iv.TIGHT_T } : null), w = spec.win;
        const lgx = (v) => (lg ? Math.log10(v) : v);
        const X = (v) => P.L + (lgx(v) - lgx(w.v0)) / (lgx(w.v1) - lgx(w.v0)) * (W - P.L - P.R);
        const Y = (v) => H - P.B - (v - w.i0) / (w.i1 - w.i0) * (H - P.T - P.B);
        for (const jm of jumps) {
          let kb = -1, db = 0;
          for (let k = 0; k + 1 < xs.length; k++) { const d = Math.abs(jm.ys[k + 1] - jm.ys[k]); if (isFinite(d) && d > db) { db = d; kb = k; } }
          if (kb < 0 || db < 0.3 * span) continue;
          const [a, b] = jm.up ? [kb, kb + 1] : [kb + 1, kb];
          const x1 = X(xs[a]), y1 = Y(jm.ys[a]), x2 = X(xs[b]), y2 = Y(jm.ys[b]);
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
          ctx.fillStyle = jm.color;
          ctx.beginPath(); ctx.moveTo(mx + ux * 7, my + uy * 7); ctx.lineTo(mx - ux * 5 - uy * 6, my - uy * 5 + ux * 6); ctx.lineTo(mx - ux * 5 + uy * 6, my - uy * 5 - ux * 6); ctx.closePath(); ctx.fill();
        }
      }
    }

    // the curves against time: two periods, the present instant marked (dashed line, a point on each curve)
    function drawTime() {
      (stack || [axisU]).forEach((u, k) => { tps[k].unit = u; tps[k].spec = drawTimeOn(tps[k].cv, u, k === 0) || null; });
      const von = viewsOn();
      for (const q of tps) if (q.fit) {
        // (a low plot, on a phone: the buttons would cover a good part of it, they come with the zoom they undo)
        q.pane.classList.toggle('low', !!(q.spec && q.spec.tight));
        q.fit.hidden = !von || !q.spec || (!!q.spec.tight && !tz.x && !tz.y[q.unit]);
        if (!q.fit.hidden) for (const b of q.fit.children) { const tt = tp('fit_' + b.dataset.k); if (b.title !== tt) { b.title = tt; b.setAttribute('aria-label', tt); } }
      }
      if (!tzTip.hidden && (!von || tz.hover == null || win.hidden || tpane.hidden)) tzTip.hidden = true;
      curB.classList.toggle('on', cursors.state.on);
      if (cursors.sync()) rearrange();
    }
    // (main: the plot the cursor is read on; the others have the same time axis)
    // (the value of a curve at an instant of its page, between two of its points)
    function curveAt(ts, ys, x) {
      if (!ts || !ys || !ts.length) return null;
      let a = 0, b = ts.length - 1;
      if (x <= ts[0]) return isFinite(ys[0]) ? ys[0] : null;
      if (x >= ts[b]) return isFinite(ys[b]) ? ys[b] : null;
      while (b - a > 1) { const m = (a + b) >> 1; if (ts[m] <= x) a = m; else b = m; }
      const v = ys[a] + (ys[b] - ys[a]) * (x - ts[a]) / Math.max(1e-300, ts[b] - ts[a]);
      return isFinite(v) ? v : null;
    }
    function drawTimeOn(tcv, axisU, main) {
      const s = sw(), sp = span(), col = DCS.render.colors();
      if (s && !s.ys.length && viewsOn()) { message(tcv, tp('pv_empty_t')); if (main) tspec = null; return; }
      if (!s || !sp || !tdata) { message(tcv, tp(sp ? 'sw_none' : 'sw_t_none')); if (main) tspec = null; return; }
      const cvs = s.ys.map(y => curve(y, app.circuit, app.net));
      const vals = now(cvs);
      const fam = !!fcomp(), act = fam ? activeFam() : -1;
      const ts = tdata.ts, series = [], points = [];
      // (the page of the data: while a new page is being computed the instant is kept inside the old one)
      const tnow = Math.max(0, Math.min(tdata.span, C.wave.t - tdata.t0));
      let lo = Infinity, hi = -Infinity;
      const add = (ys, o, tx) => {
        tx = tx || ts;
        let pts = [];
        const flush = () => { if (pts.length > 1) series.push(Object.assign({ pts }, o)); pts = []; };
        for (let k = 0; k < tx.length; k++) {
          const v = ys[k];
          if (!isFinite(v)) { flush(); continue; }
          pts.push([tx[k], v]);
          if (v < lo) lo = v; if (v > hi) hi = v;
        }
        flush();
      };
      const xc = xcomp();
      // (the page before this one, faint: what the curves were doing)
      const gh = tdata.ghost;
      if (gh) s.ys.forEach((y, j) => { if (cvs[j] && cvs[j].u === axisU && gh.ys[j]) add(gh.ys[j], { color: yCol(y), width: 1.2, alpha: 0.3 }, gh.ts); });
      s.ys.forEach((y, j) => {
        if (!cvs[j] || cvs[j].u !== axisU || !tdata.ys[j]) return;
        const color = fam ? (act >= 0 ? DCS.iv.slot(act) : col.fg) : yCol(y);
        add(tdata.ys[j], { name: cvs[j].name, color, dash: fam ? DASHES[dashIdx(s, y)] : null, width: thinOf(y) ? 1.3 : 2 });
        if (isFinite(vals[j]) && app.instants()) points.push({ v: tnow, i: vals[j], small: true, color });
        // (« Turn »: the point of the curve at the instant of the phasors, the same dot as on their axis: Franco,
        // 30/12/2026, « así el usuario hace la conexión mental »)
        if (spin.on && !ppane.hidden && !fam) { const v = curveAt(ts, tdata.ys[j], Math.min(spin.x, tdata.span)); if (v != null) points.push({ v: Math.min(spin.x, tdata.span), i: v, small: true, color, ring: true }); }
      });
      // (steady state, and every curve of this plot is in a part of the circuit that has none: said here, rather
      // than an empty plot)
      if (!series.length && app.sim.active && app.sim.mode() === 'ss' && app.sim.ss && app.sim.ss.failed) { message(tcv, tp('sw_ss_none')); if (main) tspec = null; return; }
      // a transient: the vertical scale covers what was seen since it started (it only grows: the curves do not
      // swell and shrink as the pages go by, and a small ripple is not blown up to the whole plot)
      if (app.sim.active && app.sim.mode() === 'tr' && isFinite(lo)) {
        const hk = app.sim.epoch + '|' + axisU + '|' + s.ys.map(y => y.id + y.q + (y.n || '') + (y.wi || '')).join();
        const h = yHold[axisU];
        if (h && h.key === hk) { lo = Math.min(lo, h.lo); hi = Math.max(hi, h.hi); }
        yHold[axisU] = { key: hk, lo, hi };
      } else if (!app.sim.active || app.sim.mode() !== 'tr') delete yHold[axisU];
      if (!isFinite(lo)) { lo = -1; hi = 1; }
      let dy = hi - lo;
      // (a constant: the wobble of the arithmetic, some hundred-thousandths of its value around the edges of a
      // source, is not a ripple to blow up to the whole plot — the voltage of an inductor whose current rises
      // in a straight line)
      if (dy < Math.max(1e-12 * Math.max(1, Math.abs(hi)), 1e-4 * Math.max(Math.abs(hi), Math.abs(lo)))) { const m = Math.max(Math.abs(hi), Math.abs(lo)) * 0.1 || 1; lo -= m; hi += m; dy = hi - lo; }
      // (next to the transfer plot: its vertical axis)
      const yw = yWin || { i0: lo - 0.08 * dy, i1: hi + 0.08 * dy };
      // the impulses (Dirac): an arrow from the value just before, its area written beside it; the largest of
      // the plot is the longest arrow, and the plot leaves each one the room it needs
      const impulses = [];
      const AU = { V: 'V·s', A: 'A·s' };
      if (tdata.imps && AU[axisU]) {
        let amax = 0;
        for (const im of tdata.imps) s.ys.forEach((y, j) => { if (cvs[j] && cvs[j].u === axisU && im.a[j] && isFinite(im.base[j])) amax = Math.max(amax, Math.abs(im.a[j])); });
        for (const im of tdata.imps) {
          if (im.t < -1e-9 * tdata.span || im.t > tdata.span * (1 + 1e-9)) continue;
          s.ys.forEach((y, j) => {
            const a = im.a[j];
            if (!cvs[j] || cvs[j].u !== axisU || !a || !isFinite(im.base[j]) || Math.abs(a) < 1e-3 * amax) return;
            impulses.push({ v: Math.max(0, Math.min(tdata.span, im.t)), i: im.base[j], up: a > 0, rel: Math.abs(a) / amax, label: U.format(a, AU[axisU], { digits: 3, trim: true }),
              color: fam ? (act >= 0 ? DCS.iv.slot(act) : col.fg) : yCol(y) });
          });
        }
        if (!yWin) for (let pass = 0; pass < 3; pass++) for (const im of impulses) {
          const room = 0.34 * (yw.i1 - yw.i0);
          if (im.up && yw.i1 - im.i < room) yw.i1 = (im.i - 0.34 * yw.i0) / 0.66;
          if (!im.up && im.i - yw.i0 < room) yw.i0 = (im.i - 0.34 * yw.i1) / 0.66;
        }
      }
      const regions = [];
      const zc = zcomp(), zs = tdata.zs;
      if (zc && zs) {
        const zset = zoneSet(zc);
        let k0 = 0;
        for (let k = 1; k <= ts.length; k++) {
          if (k < ts.length && zs[k] === zs[k0]) continue;
          const st = zs[k0];
          if (st && zset[st]) regions.push({ v0: k0 === 0 ? 0 : (ts[k0 - 1] + ts[k0]) / 2, v1: k === ts.length ? tdata.span : (ts[k - 1] + ts[k]) / 2, i0: yw.i0, i1: yw.i1, color: colOf(zset[st][1]), label: zc.name + ' ' + t(zset[st][0]) });
          k0 = k;
        }
      }
      const yn = cvs.filter(q => q && q.u === axisU);
      const gv = xc ? guide(s, cvs, vals) : null;
      // the levels: over the whole periods of the page (mean of a power, RMS value of a voltage or a current)
      const lv = [], Tl = levelT();
      if (Tl && !fam && levelsOn(s)) {
        const D = tdata.full || tdata;
        s.ys.forEach((y, j) => {
          if (!cvs[j] || cvs[j].u !== axisU || !D.ys[j]) return;
          const u = cvs[j].u, v = levelOf(D.ts, D.ys[j], Tl, u !== 'W');
          if (v == null) return;
          lv.push({ hz: v, level: true, color: yCol(y), label: (u === 'W' ? 'P' : tp(u === 'V' ? 'sw_vrms' : 'sw_irms')) + ' ' + U.format(v, u, { digits: 3, trim: true }) });
        });
      }
      // (an electrotechnics sheet: the part of the page and of the vertical axis asked for with the mouse or the
      // fingers, and the instant under the pointer — a line on every plot, a dot on every curve)
      let zx = null, zy = null;
      if (viewsOn()) {
        const live = tps.some((q) => q.cv === tcv);
        const key = tdata.span + '|' + s.ys.map(y => y.id + y.q + (y.n || '') + (y.wi || '')).join();
        if (tz.key !== key) { tz.key = key; tz.x = null; tz.y = {}; tz.hover = null; }
        zx = tz.x; zy = tz.y[axisU] || null;
        if (live && tz.hover != null && !fam) s.ys.forEach((y, j) => {
          if (!cvs[j] || cvs[j].u !== axisU || !tdata.ys[j]) return;
          const v = curveAt(ts, tdata.ys[j], tz.hover);
          if (v != null) points.push({ v: tz.hover, i: v, small: true, color: yCol(y) });
        });
      }
      const sp1 = {
        win: { v0: zx ? zx[0] : 0, v1: zx ? zx[1] : tdata.span, i0: zy ? zy[0] : yw.i0, i1: zy ? zy[1] : yw.i1 }, xlab: 't', ylab: yn.length === 1 ? yn[0].name : axisU, xu: 's', yu: axisU,
        // (the instant: not on an electrotechnics sheet with no diode, where only the RMS values count)
        series, points, lines: (app.instants() ? [{ vt: tnow, thin: 1 }] : []).concat(gv == null ? [] : [{ hz: gv, thin: 1 }], lv, spin.on && !ppane.hidden ? [{ vt: Math.min(spin.x, tdata.span), thin: 1 }] : [], viewsOn() && tz.hover != null && tps.some((q) => q.cv === tcv) ? [{ vt: tz.hover, thin: 1 }] : []), regions, tight: tight(), offMarks: true, impulses
      };
      if (main) tspec = sp1;
      DCS.iv.draw(tcv, sp1, null);
      return sp1;
    }
    /* the input against time, under the transfer plot: the same x axis (the value of the source), the time
     * going down; its point and the cursor of the transfer plot are on the same vertical line */
    function drawInput() {
      const s = sw(), xc = xcomp(), p = xparam(), sp = span();
      if (!s || !xc || !p || !tdata || !tdata.xv || !spec || !sp) { message(icv, tp('sw_t_none')); return; }
      const ts = tdata.ts, xv = tdata.xv, pts = [];
      for (let k = 0; k < ts.length; k++) if (isFinite(xv[k])) pts.push([xv[k], ts[k]]);
      const tnow = Math.max(0, Math.min(tdata.span, C.wave.t - tdata.t0)), xnow = C.srcValue(xc);
      DCS.iv.draw(icv, {
        win: { v0: spec.win.v0, v1: spec.win.v1, i0: 0, i1: tdata.span }, yflip: true, xlog: spec.xlog,
        xlab: paramName(xc, s.x.key), ylab: 't', xu: p.unit, yu: 's',
        series: [{ name: xc.name, color: 'fg', pts, width: 2 }], points: [{ v: xnow, i: tnow, small: true, color: DCS.render.colors().fg }],
        lines: [{ vt: xnow, thin: 1 }, { hz: tnow, thin: 1 }], tight: tight(), offMarks: true
      }, null);
    }
    /* dragging on the plot against time moves the time itself (it is held meanwhile): the circuit is seen at
     * that instant, running or paused */
    let scrub = null;
    const scrubTo = (e) => {
      if (!tspec || !tdata) return;
      const on = e.currentTarget, b = on.getBoundingClientRect();
      const x = DCS.iv.xInv(tspec, on.clientWidth, e.clientX - b.left);
      C.wave.t = tdata.t0 + Math.max(0, Math.min(tdata.span * (1 - 1e-6), x));
      app.circuitChanged(true);
    };
    const endScrub = (e) => { if (scrub !== e.pointerId) return; scrub = null; C.wave.scrub = false; };
    function scrubOn(on) {
      on.addEventListener('pointerdown', (e) => {
        if (!tspec || viewsOn()) return;   // (an electrotechnics sheet: the pointer reads and zooms, zoomOn below)
        e.preventDefault();
        scrub = e.pointerId; C.wave.scrub = true;
        try { on.setPointerCapture(e.pointerId); } catch (_) {}
        scrubTo(e);
      });
      on.addEventListener('pointermove', (e) => { if (scrub === e.pointerId) scrubTo(e); });
      on.addEventListener('pointerup', endScrub); on.addEventListener('pointercancel', endScrub);
    }
    scrubOn(tcv);

    /* ---------- an electrotechnics sheet: the curves against time are read and zoomed as in the other apps ----------
     * Asked by Franco, 30/12/2026: « cuando se pasa el mouse sobre la curva, se muestra el puntero de dos flechas
     * horizontales. no tiene sentido. y no entiendo por qué no se puede hacer zoom, y ver los valores de hover,
     * como bloquitos ». The behaviour is the one agreed for the plots of every app (skill plot-interactions):
     *   - the pointer over a plot: a line at that instant on every plot, a dot on every curve, and a box with the
     *     value of each curve of the plot;
     *   - left drag: zoom — sideways the time, up or down the vertical axis, diagonally a window;
     *   - right or middle drag: moves both axes; the wheel does nothing (the page scrolls);
     *   - double click: every plot back to the whole page; three buttons in the corner: fit X, fit Y (to what is
     *     drawn in the time shown), fit all;
     *   - a finger: a tap shows the values and they stay; a drag moves; held still 350 ms then dragged, zooms;
     *     two fingers pinch each axis by their spread along it; a quick double tap comes back.
     * The time zoom is common to the plots (one time axis), the vertical one is each plot's. Neither is saved. */
    const tz = { x: null, y: {}, key: '', hover: null, raf: 0 };
    const tzTip = el('div', 'sw-tip'); tzTip.hidden = true;
    const tzRedraw = () => { if (!tz.raf) tz.raf = requestAnimationFrame(() => { tz.raf = 0; if (!win.hidden && !tpane.hidden) drawTime(); }); };
    const FIT = {
      x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18M3 12l4-4M3 12l4 4M21 12l-4-4M21 12l-4 4"/></svg>',
      y: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M12 3l-4 4M12 3l4 4M12 21l-4-4M12 21l4-4"/></svg>',
      all: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>'
    };
    // the plotting area of a pane and its window: pixels to values
    function tzGeo(q, w) {
      if (!q.spec) return null;
      w = w || q.spec.win;
      const P = DCS.iv.PAD, W = q.cv.clientWidth, H = q.cv.clientHeight, T = q.spec.tight ? DCS.iv.TIGHT_T : P.T;
      const pw = W - P.L - P.R, ph = H - T - P.B;
      if (pw < 10 || ph < 10) return null;
      return { L: P.L, T, W, H, pw, ph, R: W - P.R, B: H - P.B, x: (px) => w.v0 + (px - P.L) / pw * (w.v1 - w.v0), y: (py) => w.i0 + (H - P.B - py) / ph * (w.i1 - w.i0),
        inside: (p) => p[0] >= P.L - 1 && p[0] <= W - P.R + 1 && p[1] >= T - 1 && p[1] <= H - P.B + 1 };
    }
    // (the time shown stays inside the page, and is never thinner than a two-thousandth of it)
    function tzSetX(a, b, keep) {
      const sp = tdata ? tdata.span : 0;
      if (!sp) return;
      if (a > b) { const c = a; a = b; b = c; }
      if (keep) { const wd = b - a; if (a < 0) { a = 0; b = wd; } if (b > sp) { b = sp; a = sp - wd; } }
      a = Math.max(0, a); b = Math.min(sp, b);
      if (b - a < sp / 2000) { const m = (a + b) / 2; a = Math.max(0, m - sp / 4000); b = Math.min(sp, a + sp / 2000); }
      tz.x = a <= 1e-9 * sp && b >= sp * (1 - 1e-9) ? null : [a, b];
    }
    function tzSetY(q, a, b) {
      if (a > b) { const c = a; a = b; b = c; }
      if (!(b - a > 1e-12 * Math.max(1, Math.abs(a), Math.abs(b)))) return;
      tz.y[q.unit] = [a, b];
    }
    // « Fit Y »: the vertical axis on what is drawn in the time shown, with a margin
    function tzFitY(q) {
      const s = sw();
      delete tz.y[q.unit];
      if (!s || !tdata || !tz.x) return;        // (the whole page: the axis the plot chooses by itself)
      let lo = Infinity, hi = -Infinity;
      s.ys.forEach((y, j) => {
        const cvj = curve(y, app.circuit, app.net), ys = tdata.ys[j];
        if (!cvj || cvj.u !== q.unit || !ys) return;
        for (const t of [tz.x[0], tz.x[1]]) { const v = curveAt(tdata.ts, ys, t); if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
        for (let k = 0; k < tdata.ts.length; k++) if (tdata.ts[k] >= tz.x[0] && tdata.ts[k] <= tz.x[1] && isFinite(ys[k])) { lo = Math.min(lo, ys[k]); hi = Math.max(hi, ys[k]); }
      });
      if (!isFinite(lo)) return;
      let d = hi - lo;
      if (!(d > 1e-9 * Math.max(1, Math.abs(hi), Math.abs(lo)))) d = Math.max(Math.abs(hi), Math.abs(lo)) * 0.2 || 1;
      tz.y[q.unit] = [lo - 0.08 * d, hi + 0.08 * d];
    }
    const tzReset = () => { tz.x = null; tz.y = {}; };
    // the instant under the pointer: its line and dots (drawTimeOn), and the box of the values of this plot
    function tzHover(q, p) {
      const m = tzGeo(q), s = sw();
      if (!m || !s || !tdata || !m.inside(p)) { tzNoHover(); return; }
      const t = Math.max(0, Math.min(tdata.span, m.x(p[0])));
      tz.hover = t;
      let h = '<div class="sw-tip-t">t = ' + esc(U.format(t, 's', { digits: 4, trim: true })) + '</div>';
      let n = 0;
      s.ys.forEach((y, j) => {
        const cvj = curve(y, app.circuit, app.net);
        if (!cvj || cvj.u !== q.unit || !tdata.ys[j]) return;
        const v = curveAt(tdata.ts, tdata.ys[j], t);
        if (v == null) return;
        n++;
        h += '<div class="sw-tip-r"><i style="background:' + yCol(y) + '"></i><span>' + sub(cvj.name) + '</span><b>' + esc(U.format(v, cvj.u, { digits: 4, trim: true })) + '</b></div>';
      });
      if (!n) { tzTip.hidden = true; tzRedraw(); return; }
      if (tzTip.innerHTML !== h) tzTip.innerHTML = h;
      if (!tzTip.isConnected) document.body.appendChild(tzTip);
      tzTip.hidden = false;
      // (beside the pointer, on the side where there is room; on the page, not in the plot: a low plot, on a phone,
      // would cut it)
      const b = q.cv.getBoundingClientRect(), tw = tzTip.offsetWidth, th = tzTip.offsetHeight, VW = window.innerWidth, VH = window.innerHeight;
      const cx = b.left + p[0], cy = b.top + p[1];
      // (inside its plot while it fits there, so that it does not cover the buttons over the plots; a low plot lets
      // it out, over the page)
      const inX = tw + 34 < b.width, inY = th + 34 < b.height;
      const L0 = inX ? Math.max(4, b.left + 2) : 4, R0 = inX ? Math.min(VW - 4, b.right - 2) : VW - 4;
      const T0 = inY ? Math.max(4, b.top + 2) : 4, B0 = inY ? Math.min(VH - 4, b.bottom - 2) : VH - 4;
      let x = cx + 14, yy = cy - th - 12;
      if (x + tw > R0) x = cx - 14 - tw;
      if (x < L0) x = L0;
      if (yy < T0) yy = cy + 16;
      if (yy + th > B0) yy = Math.max(T0, B0 - th);
      tzTip.style.left = Math.round(x) + 'px'; tzTip.style.top = Math.round(yy) + 'px';
      tzRedraw();
    }
    function tzNoHover() {
      if (tz.hover == null && tzTip.hidden) return;
      tz.hover = null;
      tzTip.hidden = true;
      tzRedraw();
    }
    function zoomOn(q) {
      const cv = q.cv, pane = q.pane;
      const fit = el('div', 'sw-fit'); fit.hidden = true;
      for (const [k, fn] of [['x', () => { tz.x = null; }], ['y', () => tzFitY(q)], ['all', () => { tz.x = null; delete tz.y[q.unit]; }]]) {
        const b = el('button', '', FIT[k]); b.type = 'button'; b.dataset.k = k;
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); tzNoHover(); tzRedraw(); });
        fit.appendChild(b);
      }
      const sel = el('div', 'sw-zsel'); sel.hidden = true;
      pane.appendChild(sel); pane.appendChild(fit);
      q.fit = fit;
      const pts = new Map();
      let g = null, lastTap = 0, hold = 0;
      const pos = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
      const done = () => { clearTimeout(hold); pane.classList.remove('panning', 'zarm'); sel.hidden = true; };
      cv.addEventListener('contextmenu', (e) => { if (viewsOn()) e.preventDefault(); });
      cv.addEventListener('dblclick', (e) => { if (!viewsOn()) return; e.preventDefault(); tzReset(); tzRedraw(); });
      cv.addEventListener('pointerdown', (e) => {
        if (!viewsOn() || !q.spec) return;
        const m = tzGeo(q);
        if (!m) return;
        e.preventDefault();
        const p = pos(e), touch = e.pointerType === 'touch';
        pts.set(e.pointerId, p);
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        if (touch && pts.size === 2) {
          // two fingers: the values under them at the start stay under them
          done();
          const ids = Array.from(pts.keys()), a = pts.get(ids[0]), b = pts.get(ids[1]);
          g = { mode: 'pinch', ids, win: Object.assign({}, q.spec.win), a, b, xa: m.x(a[0]), xb: m.x(b[0]), ya: m.y(a[1]), yb: m.y(b[1]) };
          tzNoHover();
          return;
        }
        if (pts.size > 1) return;
        const pan = !touch && e.button !== 0;
        g = { id: e.pointerId, mode: pan ? 'pan' : touch ? 'wait' : 'zoom', p0: p, win: Object.assign({}, q.spec.win), moved: false, touch, dir: 'x' };
        if (pan) pane.classList.add('panning');
        // (a finger held still: the next move draws the zoom)
        if (touch) hold = setTimeout(() => { if (g && g.mode === 'wait' && !g.moved) { g.mode = 'zoom'; pane.classList.add('zarm'); } }, 350);
      });
      cv.addEventListener('pointermove', (e) => {
        if (!viewsOn() || !q.spec) return;
        const p = pos(e);
        if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
        if (!g) { if (e.pointerType !== 'touch') tzHover(q, p); return; }
        if (g.mode === 'pinch') {
          const a = pts.get(g.ids[0]), b = pts.get(g.ids[1]), m = tzGeo(q, g.win);
          if (!a || !b || !m) return;
          // (each axis by the spread of the fingers along it; fingers too close along an axis only move it)
          const axis = (pa0, pb0, pa, pb, va, vb, lo, hi, size, flip) => {
            const k0 = (hi - lo) / size;                         // values per pixel at the start
            let k = k0;
            if (Math.abs(pb0 - pa0) > 40 && Math.abs(pb - pa) > 12) k = Math.abs(vb - va) / Math.abs(pb - pa);
            k = Math.max(k0 / 400, Math.min(k0 * 400, k));
            const vm = (va + vb) / 2, pm = (pa + pb) / 2;       // the middle value stays under the middle of the fingers
            return flip ? [vm - (m.B - pm) * k, vm + (pm - m.T) * k] : [vm - (pm - m.L) * k, vm + (m.R - pm) * k];
          };
          const nx = axis(g.a[0], g.b[0], a[0], b[0], g.xa, g.xb, g.win.v0, g.win.v1, m.pw, false);
          const ny = axis(g.a[1], g.b[1], a[1], b[1], g.ya, g.yb, g.win.i0, g.win.i1, m.ph, true);
          tzSetX(nx[0], nx[1]); tzSetY(q, ny[0], ny[1]);
          tzRedraw();
          return;
        }
        if (g.id !== e.pointerId) return;
        const dx = p[0] - g.p0[0], dy = p[1] - g.p0[1];
        if (!g.moved && Math.hypot(dx, dy) < 8) return;
        g.moved = true;
        if (g.mode === 'wait') { g.mode = 'pan'; clearTimeout(hold); }
        const m = tzGeo(q, g.win);
        if (!m) return;
        if (g.mode === 'pan') {
          const ddx = -dx / m.pw * (g.win.v1 - g.win.v0), ddy = dy / m.ph * (g.win.i1 - g.win.i0);
          tzSetX(g.win.v0 + ddx, g.win.v1 + ddx, true); tzSetY(q, g.win.i0 + ddy, g.win.i1 + ddy);
          if (tz.hover != null) tzNoHover(); else tzRedraw();
          return;
        }
        // the zoom: a band of time, a band of the vertical axis, or a window, by the direction of the drag
        const ax = Math.abs(dx), ay = Math.abs(dy);
        g.dir = ax > 2.5 * ay ? 'x' : ay > 2.5 * ax ? 'y' : 'xy';
        const cl = (v, a, b) => Math.max(a, Math.min(b, v));
        const x0 = g.dir === 'y' ? m.L : cl(Math.min(g.p0[0], p[0]), m.L, m.R), x1 = g.dir === 'y' ? m.R : cl(Math.max(g.p0[0], p[0]), m.L, m.R);
        const y0 = g.dir === 'x' ? m.T : cl(Math.min(g.p0[1], p[1]), m.T, m.B), y1 = g.dir === 'x' ? m.B : cl(Math.max(g.p0[1], p[1]), m.T, m.B);
        g.box = [x0, y0, x1, y1];
        sel.className = 'sw-zsel is-' + g.dir;
        sel.style.left = (cv.offsetLeft + x0) + 'px'; sel.style.top = (cv.offsetTop + y0) + 'px'; sel.style.width = (x1 - x0) + 'px'; sel.style.height = (y1 - y0) + 'px';
        sel.hidden = false;
        if (tz.hover != null) tzNoHover();
      });
      const end = (e) => {
        const p = pts.has(e.pointerId) ? pos(e) : null;
        pts.delete(e.pointerId);
        if (!g) return;
        if (g.mode === 'pinch') { g = null; return; }
        if (g.id !== e.pointerId) return;
        const G = g;
        g = null; done();
        if (e.type === 'pointercancel' || !viewsOn()) return;
        if (G.mode === 'zoom' && G.moved && G.box) {
          const m = tzGeo(q, G.win), [x0, y0, x1, y1] = G.box;
          if (m && G.dir !== 'y' && x1 - x0 >= 8) tzSetX(m.x(x0), m.x(x1));
          if (m && G.dir !== 'x' && y1 - y0 >= 8) tzSetY(q, m.y(y1), m.y(y0));
          tzRedraw();
        } else if (!G.moved && G.touch) {
          // a tap: the values under the finger, which stay; a second one at once: back to the whole page
          const t = performance.now();
          if (t - lastTap < 300) { lastTap = 0; tzReset(); tzNoHover(); tzRedraw(); }
          else { lastTap = t; const m = tzGeo(q, G.win); if (m && spin.on && !ppane.hidden) spinAt(m.x(G.p0[0])); tzHover(q, G.p0); }
        } else if (!G.touch && p) {
          // (a click, the phasors turning or paused: the instant goes there, and waits)
          const m = tzGeo(q, G.win);
          if (m && !G.moved && G.mode === 'zoom' && spin.on && !ppane.hidden) spinAt(m.x(G.p0[0]));
          tzHover(q, p);
        }
      };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      cv.addEventListener('pointerleave', (e) => { if (!g && e.pointerType !== 'touch' && viewsOn()) tzNoHover(); });
    }
    zoomOn(tps[0]);

    /* ---------- the cursor: dragging on the plot sets the value in the circuit ---------- */
    let drag = null;
    const valueAt = (e) => {
      const b = cv.getBoundingClientRect();
      const s = sw(), p = xparam();
      let v = DCS.iv.xInv(spec, cv.clientWidth, e.clientX - b.left);
      v = Number(v.toPrecision(3));
      if (s.x.key === 'alpha') v = Math.round(v * 100) / 100;
      return clampP(p, v);
    };
    cv.addEventListener('pointerdown', (e) => {
      if (!spec || !xcomp()) return;
      e.preventDefault();
      drag = { id: e.pointerId, c: xcomp(), key: sw().x.key, moved: false };
      app.checkpoint();
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      // with a family, a press on (or near) another curve puts its value in the circuit
      const k = nearFam(e);
      const fc = fcomp(), s = sw();
      if (k >= 0 && k !== activeFam()) { fc.props[s.f.key] = data.runs[k].fv; drag.moved = true; }
      if (!setVal(valueAt(e)) && drag.moved) app.circuitChanged(true);
    });
    cv.addEventListener('pointermove', (e) => { if (drag && drag.id === e.pointerId) setVal(valueAt(e)); });
    const endDrag = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const moved = drag.moved;
      drag = null; app.liveMark(null);
      if (moved) app.commit(); else app.dropCheckpoint();
    };
    cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
    function setVal(v) {
      if (!drag || drag.c.props[drag.key] === v) return false;
      drag.c.props[drag.key] = v; drag.moved = true;
      app.liveMark(drag.c.id, 0);
      app.circuitChanged(true);
      return true;
    }
    // the curve of the family under the pointer (within 14 px), or −1
    function nearFam(e) {
      const s = sw();
      if (!spec || !data || data.runs.length < 2 || data.runs[0].fv === null) return -1;
      const b = cv.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top;
      const xs = data.runs[0].xs, x = DCS.iv.xInv(spec, cv.clientWidth, px);
      let kx = 0;
      for (let k = 1; k < xs.length; k++) if (Math.abs(xs[k] - x) < Math.abs(xs[kx] - x)) kx = k;
      const P = Object.assign({}, DCS.iv.PAD, spec.tight ? { T: DCS.iv.TIGHT_T } : null), w = spec.win, H = cv.clientHeight;
      const Y = (v) => H - P.B - (v - w.i0) / (w.i1 - w.i0) * (H - P.T - P.B);
      const cvs = s.ys.map(y => curve(y, app.circuit, app.net));
      let best = -1, bd = 14;
      data.runs.forEach((r, fi) => s.ys.forEach((y, j) => {
        if (!cvs[j] || cvs[j].u !== axisU) return;
        for (const ys of [r.ys[j], r.back && r.back[j]]) {
          if (!ys || !isFinite(ys[kx])) continue;
          const d = Math.abs(Y(ys[kx]) - py);
          if (d < bd) { bd = d; best = fi; }
        }
      }));
      return best;
    }

    /* The files (CSV, unditas) hold every quantity of the circuit, not only those plotted (asked by Franco). A column is
     * « C1.V [V] », « C1.I [A] »: unditas reads what stands before the dot as an object, and shows each component with
     * its own signals; the voltages of the nodes are together in the object « Nodes ». */
    const plainName = (n) => String(n).replace(/_/g, '').replace(/\./g, '·');
    const objectName = (n) => { const q = plainName(n).trim() || '?'; return /[\p{L}\p{N}_\])]$/u.test(q) ? q : q + '_'; };   // (a dot separates only after a letter, a digit or a bracket)
    function allCurves() {
      const list = [];
      for (const c of app.circuit.comps) for (const q of quantities(c, app.net)) list.push({ y: { id: c.id, q: q.q }, u: q.u, name: objectName(c.name || c.type) + '.' + plainName(q.name.replace(' (' + c.name + ')', '').replace('_' + c.name, '')) });
      if (app.net) app.net.nodes.forEach((nd, k) => { const p = k && nd.points[0]; if (p) list.push({ y: { n: [p.x, p.y] }, u: 'V', name: objectName(tp('exp_nodes')) + '.' + plainName('V' + nd.name) }); });
      // (the current of a wire has no component: only those plotted)
      const s = sw();
      for (const y of (s && s.ys) || []) if (y.wi) { const q = curve(y, app.circuit, app.net); if (q) list.push({ y, u: q.u, name: plainName(q.name) }); }
      return list;
    }
    const some = (ys) => { for (let k = 0; k < ys.length; k++) if (isFinite(ys[k])) return true; return false; };
    /** Against time, at a constant step. */
    function timeCSV() {
      const L = allCurves(), q = Object.assign({}, sw() || {}, { ys: L.map((o) => o.y), t: 1 }), d = app.sim.active ? simData(q) : safeTime(q, NT);
      if (!d) return null;
      const D = d.full || d, on = L.map((o, j) => ({ o, y: D.ys[j] })).filter((e) => e.y && some(e.y));
      if (!on.length || D.ts.length < 2) return null;
      const e = DCS.cursors.even(D.ts, on.map((o) => o.y), d.span);
      return root.BQ.csv.text({ signals: on.map(({ o }, k) => ({ name: o.name, unit: o.u, idx: k })), res: { t: e.t, Y: e.Y } });
    }
    /** Against a value (DC sweep): this value, then every quantity; with a family, one object per value of it, « RC = 1000 Ω ». */
    function sweepCSV() {
      const s = sw(), c = xcomp(), p = xparam(), fc = fcomp(), fp = fparam(), L = allCurves();
      const full = safeRun(Object.assign({}, s, { ys: L.map((o) => o.y) }), s.f ? NFAM : NPTS);
      if (!full) return null;
      const head = (n, u) => '"' + (n + (u ? ' [' + u + ']' : '')).replace(/"/g, '') + '"';
      const num = (v) => (isFinite(v) ? String(Number(v.toPrecision(8))) : '');
      const obj = fc && full.runs[0].fv !== null ? root.BQ.csv.objects(plainName(paramName(fc, s.f.key)), full.runs.map((r) => r.fv), fp.unit) : null;
      const names = new Map(), cols = [], ys = [], xs = full.runs[0].xs;
      const put = (n, u, y) => { const k = (names.get(n) || 0) + 1; names.set(n, k); cols.push(head(k > 1 ? n + '_' + k : n, u)); ys.push(y); };
      full.runs.forEach((r, i) => L.forEach((o, j) => {
        if (!some(r.ys[j])) return;
        const n = (obj ? obj[i] + '.' : '') + o.name;
        put(n, o.u, r.ys[j]);
        if (r.back && r.back[j]) put(n + ' ←', o.u, r.back[j]);
      }));
      if (!cols.length) return null;
      const lines = [[head(plainName(paramName(c, s.x.key)), p.unit)].concat(cols).join(',')];
      for (let k = 0; k < xs.length; k++) lines.push(num(xs[k]) + ',' + ys.map((y) => num(y[k])).join(','));
      return lines.join('\r\n');
    }
    /** Is there something to write: a sweep, or a circuit that lives in time (plotted or not). */
    ui.hasCurves = () => !app.digital() && !(app.quizHidden && app.quizHidden()) && (!!(xcomp() && xparam()) || !!(app.timed() && span()));
    /** { name, text, time, x } of the file of the curves, or null (said, when `say`). */
    ui.curvesFile = (say) => {
      const x = !!(xcomp() && xparam()), text = !ui.hasCurves() ? null : x ? sweepCSV() : timeCSV();
      if (!text) { if (say) app.toast(tp(app.digital() ? 'exp_no_d' : 'exp_no'), 4200); return null; }
      return { name: app.fileName('csv', x ? 'sweep' : ''), text, time: !x, x: x ? plainName(paramName(xcomp(), sw().x.key)) : 't' };
    };
    // (« both »: the transfer plot and the curves against time; the file is the one of the sweep, as before)
    function exportCSV() {
      const f = ui.curvesFile(true); if (!f) return;
      app.deliver(new File([f.text + '\r\n'], f.name, { type: 'text/csv' }));
    }
    ui.exportCSV = exportCSV;

    /** What is plotted, for the report (js/report.js): one entry per plot, against time (every unit has its own) and
     *  against the value that varies: { spec: what DCS.iv.draw takes, names, vs, time, fam }. */
    ui.plotSpecs = () => {
      const s = sw(); if (!s || win.hidden || (app.quizHidden && app.quizHidden())) return [];
      const cvs = s.ys.map((y) => curve(y, app.circuit, app.net)), out = [], c = xcomp(), u0 = axisU;
      const von = viewsOn(), pv = pvOf(s);
      const legendOf = (u) => s.ys.map((y, j) => (cvs[j] && cvs[j].u === u ? { name: cvs[j].name, color: yCol(y) } : null)).filter(Boolean);
      for (const u of von && !pv.includes('t') ? [] : unitsOf(cvs)) {
        axisU = u; yWin = null;
        if (c && data) { drawX(); if (spec && spec.series.length) out.push({ spec, names: legendOf(u), vs: paramName(c, s.x.key), fam: !!fcomp() }); }
        if (s.t && tdata && (!c || inputComp(s))) { yWin = null; const q = drawTimeOn(tpane.hidden ? paperless : tps[0].cv, u, true); if (q && q.series.length) out.push({ spec: q, names: legendOf(u), vs: 't', time: true, fam: !!fcomp() }); }
      }
      // (the phasors and the triangles: drawn by their own function, on the page it is given)
      if (von && pv.includes('p') && app.pw) {
        const M = phModel(s);
        if (M && M.items.some(it => it.rms > 1e-12)) out.push({ draw: (to) => drawPh(to), h: 400, kind: 'ph',
          names: M.items.map((it) => ({ name: it.name + ' = ' + fmt(it.rms, it.kind === 'V' ? 'V' : 'A') + (it.deg == null ? '' : ' ∠' + C.fmtDeg(it.deg)), color: it.color })) });
      }
      if (von && pv.includes('r') && ui.pw && !ui.pw.triBoxes(triOf(s)).err) out.push({ draw: (to) => drawTri(to), h: 330, kind: 'tri', names: [] });
      axisU = u0; draw();
      return out;
    };
    const paperless = document.createElement('canvas');

    // the probes drawn on the circuit: the nodes measured, with their letter in the colour of the curve
    function probes() {
      const s = sw();
      if (!s || (win.hidden && banner.hidden) || !app.net) return null;
      const out = [];
      const fam = !!fcomp();
      for (const y of s.ys) {
        // (a wire: an arrow in the middle of the piece, in the direction read, and its name I_W1…)
        if (y.wi) {
          if (!wirePiece(app.net, y.wi)) continue;
          // (the current and the power of the same wire: one flag above the other)
          const pt = [(y.wi[0] + y.wi[2]) / 2, (y.wi[1] + y.wi[3]) / 2];
          const k = out.filter(o => o.dir && o.pt[0] === pt[0] && o.pt[1] === pt[1]).length;
          out.push({ pt, k, yi: s.ys.indexOf(y), dir: [y.wi[2] - y.wi[0], y.wi[3] - y.wi[1]], name: y.q === 'p' ? 'P' : 'I', sub: y.nm || 'W', color: fam ? DCS.render.colors().fg : yCol(y) });
          continue;
        }
        if (!y.n) continue;
        const nd = app.net.nodeOf(y.n[0], y.n[1]);
        if (nd == null) continue;
        out.push({ pt: y.n, name: app.net.nodes[nd].name, color: fam ? DCS.render.colors().fg : yCol(y) });
      }
      return out;
    }

    // the direction read in a wire turned over (its current and its power together)
    function flipWire(yi) {
      const s = sw(), y = s && s.ys[yi];
      if (!y || !y.wi || !app.net) return;
      const f = wirePiece(app.net, y.wi), key = f ? f.wid + ':' + f.k : null;
      app.checkpoint();
      for (const o of s.ys) {
        if (!o.wi) continue;
        const g = wirePiece(app.net, o.wi);
        if (o === y || (g && key && g.wid + ':' + g.k === key)) o.wi = [o.wi[2], o.wi[3], o.wi[0], o.wi[1]];
      }
      app.commit();
    }

    return { update, fromSelection, canMeasure, pick, probes, stopPick, flipWire, win, openView, refIds, phHits: () => (phDrawn && phDrawn.hits) || [], spinState: () => ({ on: spin.on, run: spin.run, x: spin.x, t: (tdata ? tdata.t0 : 0) + spin.x, angle: spinAngle() }), timeWins: () => tps.filter((q) => !q.pane.hidden && q.spec).map((q) => ({ unit: q.unit, win: q.spec.win, hover: tz.hover })), get spec() { return spec; }, get phasors() { const s = sw(); return s && app.pw ? phModel(s) : null; }, get views() { return pvOf(sw()); } };   // (spec: the transfer plot drawn, for the tests)
  }

  DCS.sweep = { init, params, quantities, cval, curve, phaseOf, run, runAll, runTime, timeSpan, defRange, defFamily, paramName, measureOf, stateName };
})(window);
