/* Electrotechnics sheet (circuit.kind === 'power'): its part of the interface.
 *
 * The engine is the analog one: the periodic steady state of the circuit (sim.js, always in steady state on
 * such a sheet). Here, from one period of that regime (power.js):
 *  - DCS.pwcalc(app): the RMS values and the powers of every element and of every wire, computed once per
 *    steady state (they do not change while the time runs: they are shown with the time running too);
 *  - the palette of the sheet, the network of the sheet (frequency and voltage: a short label over the circuit
 *    that opens a dialog), the cards of the panel (Element: V, I, φ, Z, P, Q, S, PF, cos φ and the two
 *    triangles; Results: the balance of the powers) and what the Triangles view of the plot window draws
 *    (js/sweep.js, js/pview.js): the triangles of every load, of the elements chosen, or of what lies past A on the
 *    side of the arrow (a virtual wattmeter between a conductor A and a reference conductor B).
 * Built by ui.js: ui.pw = DCS.powerUI(app, ui, helpers). */
(function (root) {
  'use strict';
  const DCS = root.DCS, C = DCS.comp, U = DCS.units, P = DCS.power, N = DCS.netlist;

  // the items of the palette that belong to these sheets only (the resistor, the coil… come from the analog one)
  const PALETTE = ['acv', 'src3', 'load3', 'plate1', 'bank3', 'motor', 'nlload', 'analyzer', 'clamp'].map(k => ({ type: k, key: k })).map(p => Object.assign(p, { pw: true }));
  // their order in the palette of the sheet
  const ORDER = ['acv', 'src3', 'resistor', 'inductor', 'capacitor', 'plate1', 'load3', 'bank3', 'motor', 'nlload', 'switch', 'button', 'diode', 'ammeter', 'voltmeter', 'analyzer', 'clamp', 'ground'];
  // the networks offered: phase / line voltage, frequency
  // (230/400 V 60 Hz: Tahiti)
  const NETS = [{ V: 230, U: 400, f: 50 }, { V: 230, U: 400, f: 60 }, { V: 220, U: 380, f: 60 }, { V: 127, U: 220, f: 60 }];
  const NET_DEF = NETS[0];
  const netOf = (circuit) => {
    const n = (circuit && circuit.ac) || {};
    return { f: n.f > 0 ? +n.f : NET_DEF.f, V: n.V > 0 ? +n.V : NET_DEF.V, U: n.U > 0 ? +n.U : NET_DEF.U };
  };

  /* ---------- the quantities of one period ---------- */
  let cache = { ss: null, net: null, pw: null }, ver = 0;
  function compute(app) {
    const ss = app.sim && app.sim.ss, net = app.net;
    if (!app.power() || !ss || !ss.table || !(ss.T > 0) || !net) return null;
    if (cache.ss === ss && cache.net === net && cache.circuit === app.circuit) return cache.pw;
    const Tp = ss.T, tab = ss.table.filter(s => s.res && s.res.ok);
    if (tab.length < 2) return null;
    // (the blocks: their terminal currents, from the elements they are made of)
    for (const s of tab) app.dress(s.res, net);
    // (the wire currents of every instant: the wires, and the switches that are closed)
    const wcs = tab.map(s => { try { return N.wireCurrents(net, s.res, DCS.solver); } catch (e) { return null; } });
    const series = (get) => P.uniform(tab.map((s, k) => ({ t: s.t, x: get(s.res, k) })), Tp);
    const el = {};
    for (const c of app.circuit.comps) {
      const blk = net.blocks && net.blocks.get(c.id);
      if (blk) { const a = blockCalc(c, blk, net, series); if (a) el[c.id] = a; continue; }
      if (c.type === 'ground' || C.terminals(c).length !== 2) continue;
      const first = tab[0].res.el[c.id];
      let v, i;
      // (a closed switch first: its two terminals are one node, the current is the one the wire graph gives it)
      if (wcs[0] && wcs[0].sw.has(c.id)) {
        // a closed switch: a piece of wire, 0 V, the current that the wire graph gives it
        v = new Float64Array(P.N_DEF);
        i = series((r, k) => { const p = wcs[k] && wcs[k].sw.get(c.id); return p ? p.i : 0; });
      } else if (first) {
        v = series((r) => (r.el[c.id] ? r.el[c.id].v : 0));
        i = series((r) => (r.el[c.id] ? r.el[c.id].i : 0));
      } else continue;
      const src = c.type === 'acv';
      // (a source: generator convention, the power it delivers)
      const a = P.analyze(v, src ? i.map(x => -x) : i, { harm: false });
      // (an ideal coil or capacitor: the small loss that keeps the steady state defined, P.damp, is not shown)
      if ((c.type === 'inductor' || c.type === 'capacitor') && a.Z && Math.abs(a.P) < 1e-3 * a.S) {
        const sg = a.Q >= 0 ? 1 : -1;
        Object.assign(a, { P: 0, P1: 0, PF: 0, cosphi: 0, phi: 90 * sg, Q: sg * Math.sqrt(Math.max(0, a.S * a.S - a.D * a.D)) });
        a.Z = { mag: a.Z.mag, ang: 90 * sg, R: 0, X: sg * a.Z.mag };
      }
      a.src = src; a.v = v; a.i = src ? i.map(x => -x) : i;
      el[c.id] = a;
    }
    // the RMS current of every piece of wire (no direction: an RMS value has none)
    const wireCur = new Map();
    if (wcs[0]) for (const [id, pieces] of wcs[0]) {
      wireCur.set(id, pieces.map((p, j) => {
        const x = series((r, k) => { const q = wcs[k] && wcs[k].get(id); return q && q[j] ? q[j].i : 0; });
        return Object.assign({}, p, { i: P.rms(x), rms: true, wave: x });
      }));
    }
    const meters = meterCalc(app, net, wireCur, series);
    const pw = { ver: ++ver, T: Tp, el, wireCur, wcs, tab, series, meters, pq: (a) => pqText(a) };
    cache = { ss, net, circuit: app.circuit, pw };
    return pw;
  }
  /* The analysers (power sheets): what each one reads, wired as the student wired it (nothing corrected).
   * Its voltage inputs L1 L2 L3 N: the potentials of the points they are wired to (an input not wired is not
   * read); its clamps: those whose lead is wired to its sockets I1…I3, each the current of the wire it sits on
   * in the direction of its arrow. { id → { mode, ph, total, U, wired, clamps: [{ c, n, on, dup }] } }.
   * Two clamps on one socket: the first one counts. */
  function meterCalc(app, net, wireCur, series) {
    const ans = app.circuit.comps.filter(c => c.type === 'analyzer');
    if (!ans.length) return {};
    const out = {};
    const open = new Set(net.openTerms.map(o => o[0] + ',' + o[1]));
    const isOpen = (p) => open.has(p[0] + ',' + p[1]);
    // each clamp belongs to the analyser whose socket I1, I2 or I3 its lead is wired to (the node of the lead)
    const own = new Map(ans.map(a => [a.id, []]));
    for (const k of app.circuit.comps) {
      if (k.type !== 'clamp') continue;
      const kt = C.terminals(k)[0], kn = (net.compNodes.get(k.id) || [])[0];
      if (!kt || isOpen(kt) || kn == null) continue;
      for (const a of ans) {
        const cn = net.compNodes.get(a.id) || [], ts = C.terminals(a);
        for (let s = 0; s < 3; s++) if (cn[4 + s] === kn && ts[4 + s] && !isOpen(ts[4 + s])) own.get(a.id).push({ k, n: s });
      }
    }
    for (const a of ans) {
      const cn = net.compNodes.get(a.id) || [];
      const wired = C.terminals(a).map(p => !isOpen(p) && cn.length > 0);
      const vOf = (k) => (wired[k] ? series((r) => r.v[cn[k]] || 0) : null);
      const clamps = [], iL = [null, null, null];
      for (const { k, n } of own.get(a.id)) {
        const pc = N.clampPiece(wireCur, k);
        const first = !clamps.some(q => q.n === n && q.on);
        clamps.push({ c: k, n, on: !!pc, dup: !first && !!pc });
        if (pc && first) { const w = wireCur.get(pc.id)[pc.j].wave; iL[n] = pc.s > 0 ? w : w.map(x => -x); }
      }
      const m = P.meter([vOf(0), vOf(1), vOf(2)], vOf(3), iL);
      // (rounding left over from the engine, nvar beside kW: shown as 0)
      if (m.mode) for (const a of [m.total].concat(m.ph)) for (const k of ['P', 'Q', 'D']) if (a[k] != null && Math.abs(a[k]) < 1e-7 * Math.max(a.S || 0, 1e-12)) a[k] = 0;
      m.wired = wired; m.clamps = clamps; m.has = iL.map(x => !!x);
      m.v = [0, 1, 2, 3].map(vOf); m.i = iL;
      out[a.id] = m;
    }
    return out;
  }
  /* A block (power sheets): each branch analysed (v across it, i through it; a source in generator convention),
   * then, for three branches, the totals (P = ΣP, Q = ΣQ₁, S = ΣS: arithmetic, as an analyser does with a
   * neutral), the line currents and voltages, the neutral current. One branch: that of a two-terminal element. */
  function blockCalc(c, blk, net, series) {
    const sg = blk.src ? -1 : 1;
    // (a branch with no resistance, the capacitor bank: the loss that keeps the steady state defined is not shown)
    const pure = blk.z && !(blk.z.R > 1e-9);
    const br = blk.br.map((b) => {
      const v = series((r) => (r.v[b.n[0]] || 0) - (r.v[b.n[1]] || 0));
      const i = series((r) => (r.el[b.cur] ? r.el[b.cur].i : 0) * sg);
      const a = P.analyze(v, i);
      if (pure && a.Z && Math.abs(a.P) < 1e-3 * a.S) {
        const s2 = a.Q >= 0 ? 1 : -1;
        Object.assign(a, { P: 0, P1: 0, PF: 0, cosphi: 0, phi: 90 * s2 });
        a.Z = { mag: a.Z.mag, ang: 90 * s2, R: 0, X: s2 * a.Z.mag };
      }
      return Object.assign(a, { name: b.name, v, i, src: !!blk.src });
    });
    let out;
    if (br.length === 1) out = br[0];
    else {
      const cn = net.compNodes.get(c.id);
      const tot = P.totals(br.reduce((s, a) => s + a.P, 0), br.reduce((s, a) => s + a.Q, 0), br.reduce((s, a) => s + a.S, 0));
      const IL = [0, 1, 2].map((k) => P.rms(series((r) => (r.el[c.id] ? r.el[c.id].tc[k] : 0))));
      const UL = [0, 1, 2].map((k) => P.rms(series((r) => (r.v[cn[k]] || 0) - (r.v[cn[(k + 1) % 3]] || 0))));
      out = Object.assign(tot, { three: true, br, IL, UL, src: !!blk.src, I: (IL[0] + IL[1] + IL[2]) / 3, V: (UL[0] + UL[1] + UL[2]) / 3 });
      if (cn.length > 3) out.IN = P.rms(series((r) => (r.el[c.id] ? r.el[c.id].tc[3] : 0)));
      // per phase: the line current and the voltage of the line to the star point (its own neutral, or the
      // middle of the three lines); the three add up to the totals whatever the point (Σ i = 0, or N counted)
      const star = (r) => (cn.length > 3 ? r.v[cn[3]] || 0 : ((r.v[cn[0]] || 0) + (r.v[cn[1]] || 0) + (r.v[cn[2]] || 0)) / 3);
      out.ph = [0, 1, 2].map((k) => P.analyze(series((r) => (r.v[cn[k]] || 0) - star(r)), series((r) => (r.el[c.id] ? r.el[c.id].tc[k] : 0) * sg), { harm: false }));
      // (a balanced load: the impedance of one branch)
      if (!blk.src && br.every(a => a.Z) && br.every(a => Math.abs(a.Z.mag - br[0].Z.mag) < 1e-3 * br[0].Z.mag)) out.Zb = br[0].Z;
    }
    if (c.type === 'motor') {
      const x = Math.max(0, +c.props.load) / 100;
      out.motor = { x, Pmec: x * c.props.Pn, eta: out.P > 0 ? x * c.props.Pn / out.P : 0, Um: br.length === 1 ? out.V : out.V, Uused: blk.U };
    }
    if (blk.z && c.type !== 'motor') out.zb = blk.z;
    if (c.type === 'bank3') out.Cb = blk.C;
    return out;
  }
  // the motors: the voltage they were given against the one they have; true when one must be solved again
  function motorStep(app) {
    const pw = app.pw;
    let again = false;
    if (!pw) return false;
    for (const c of app.circuit.comps) {
      const a = pw.el[c.id];
      if (c.type !== 'motor' || !a || !a.motor) continue;
      const { Um, Uused } = a.motor;
      if (Um > 1e-6 && Math.abs(Um - Uused) > 2e-3 * Uused) { N.motorU.set(c.id, Um); again = true; }
    }
    return again;
  }
  compute.motorStep = motorStep;

  /* The flow of active power, for the dots of the flow (instead of the current, which comes and goes): along
   * each piece of wire the mean of v·i over a period, v the voltage of its node to a reference, i its current
   * from (x1, y1) to (x2, y2); through a two-terminal element, from each terminal to its middle, the power that
   * goes in there. Each node passes on what it gets (Σ i = 0 at the same v), an element keeps what it absorbs
   * (a resistor: P1 in, P2 = P1 − P out) and a source sends out what it delivers. The reference: the ground,
   * or the neutral of a star source, or the middle of the three lines of a delta source (the power in one wire
   * depends on it; what crosses a whole cut does not): then the neutral and a wire held at 0 V carry none.
   * Returns [{ x1, y1, x2, y2, p }] (kept with the period it comes from). */
  function powerFlow(app) {
    const pw = app.pw, net = app.net;
    if (!pw || !net || !pw.tab) return null;
    if (pw.flow) return pw.flow;
    const series = pw.series, wcs = pw.wcs, comps = app.circuit.comps;
    let vref = () => 0;
    if (!comps.some(c => c.type === 'ground')) {
      const s3 = comps.find(c => c.type === 'src3');
      const cn = s3 && net.compNodes.get(s3.id);
      if (cn && cn.length > 3) vref = (r) => r.v[cn[3]] || 0;
      else if (cn) vref = (r) => ((r.v[cn[0]] || 0) + (r.v[cn[1]] || 0) + (r.v[cn[2]] || 0)) / 3;
    }
    const vcache = new Map();
    const vOf = (n) => { if (!vcache.has(n)) vcache.set(n, series((r) => (r.v[n] || 0) - vref(r))); return vcache.get(n); };
    const out = [];
    if (wcs[0]) for (const [id, pieces] of wcs[0]) {
      const n = net.wireNode.get(id);
      if (n == null) continue;
      const v = vOf(n);
      pieces.forEach((q, j) => {
        const i = series((r, k) => { const x = wcs[k] && wcs[k].get(id); return x && x[j] ? x[j].i : 0; });
        out.push({ x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2, p: P.meanProd(v, i) });
      });
    }
    // each component: from each terminal to its middle, the power that goes in there (a source: out of it). A
    // block (a load by its plate, a non-linear load, a three-phase load, the motor…) too: its terminal currents
    // are the sums of those of its elements; a two-terminal one meets at the middle of its terminals, any other at
    // the middle of its box
    const res0 = pw.tab[0].res;
    for (const c of comps) {
      const ts = C.terminals(c), cn = net.compNodes.get(c.id);
      if (!cn || c.type === 'analyzer' || c.type === 'clamp' || c.type === 'ground') continue;
      const b = net.blocks && net.blocks.get(c.id);
      let iOf;
      if (b && b.terms) {
        if (!b.terms.some(t => t && t.length)) continue;
        iOf = (j) => series((r) => (b.terms[j] || []).reduce((a, [e, q]) => a + (r.el[e] && r.el[e].tc ? r.el[e].tc[q] || 0 : 0), 0));
      } else {
        if (ts.length !== 2 || !res0.el[c.id] || !res0.el[c.id].tc) continue;
        iOf = (j) => series((r) => (r.el[c.id] && r.el[c.id].tc ? r.el[c.id].tc[j] : 0));
      }
      let m;
      if (ts.length === 2) m = [(ts[0][0] + ts[1][0]) / 2, (ts[0][1] + ts[1][1]) / 2];
      else { const bx = C.TYPES[c.type].box; m = C.toWorld(c, (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2); }
      for (let j = 0; j < ts.length; j++) {
        if (cn[j] == null || !ts[j]) continue;
        out.push({ x1: ts[j][0], y1: ts[j][1], x2: m[0], y2: m[1], p: P.meanProd(vOf(cn[j]), iOf(j)) });
      }
    }
    // (below what the leakages of the netlist (P.damp, RG to the reference) would carry a hundred times over,
    // nothing flows: an open circuit shows still dots, not the nanowatts of its leakages at full speed)
    let vmax = 0;
    for (const v of vcache.values()) vmax = Math.max(vmax, P.rms(v));
    out.floor = 100 * vmax * vmax / P.RG;
    pw.flow = out;
    return out;
  }
  compute.powerFlow = powerFlow;

  // "800 W · 600 var" (the reactive power left out when it is nothing)
  const fmtU = (v, u) => U.format(v, u, { digits: 3 });
  function pqText(a) {
    const q = Math.abs(a.Q) > 2e-3 * Math.max(a.S, 1e-12);
    return fmtU(a.P, 'W') + (q ? ' · ' + fmtU(a.Q, 'var') : '');
  }

  function powerUI(app, ui, H) {
    const t = app.t, tp = app.tp;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const fmt = (v, u, d) => U.format(v, u, { digits: d || app.settings.digits || 3 });
    const deg = (x) => C.fmtDeg(x);
    const pwui = {};
    const name = (c) => c.name || tp('c_' + c.type);

    /* ---------- the network of the sheet: a short label over the circuit, a dialog ---------- */
    const chip = $('pwNet');
    const netText = () => { const n = netOf(app.circuit); return U.format(n.V, '', { digits: 4, trim: true }).trim() + '/' + U.format(n.U, '', { digits: 4, trim: true }).trim() + ' V · ' + U.format(n.f, '', { digits: 4, trim: true }).trim() + ' Hz'; };
    pwui.syncBar = function () {
      if (!chip) return;
      const s = netText();
      if (chip.textContent !== s) chip.textContent = s;
      const tip = tp('net_tip');
      if (chip.title !== tip) { chip.title = tip; chip.setAttribute('aria-label', tip); }
    };
    if (chip) chip.addEventListener('click', () => openNet());
    function openNet() {
      const n = netOf(app.circuit);
      const box = el('div', 'netdlg');
      box.appendChild(el('div', 'hint', t('net_hint')));
      const row = el('div', 'btnrow');
      for (const p of NETS) {
        const on = p.V === n.V && p.U === n.U && p.f === n.f;
        row.appendChild(H.button(p.V + '/' + p.U + ' V · ' + p.f + ' Hz', () => { app.setNet(p); app.closeModal(); }, on ? 'primary' : ''));
      }
      box.appendChild(row);
      const fields = {};
      for (const [k, lab, u] of [['V', 'net_V', 'V'], ['U', 'net_U', 'V'], ['f', 'net_f', 'Hz']]) {
        const r = el('div', 'field');
        r.appendChild(el('label', null, t(lab)));
        const w = el('div', 'unit-in');
        const inp = el('input'); inp.type = 'text'; inp.value = U.format(n[k], '', { digits: 6, trim: true }).trim(); inp.setAttribute('autocomplete', 'off'); inp.setAttribute('inputmode', 'decimal'); inp.dataset.net = k;
        w.appendChild(inp); w.appendChild(el('span', null, u));
        r.appendChild(w);
        box.appendChild(r);
        fields[k] = inp;
      }
      // (the line voltage follows the phase voltage typed, and back, as long as the other is not typed too)
      fields.V.addEventListener('input', () => { const v = U.parse(fields.V.value); if (v > 0) fields.U.value = U.format(Math.round(v * Math.sqrt(3)), '', { digits: 6, trim: true }).trim(); });
      fields.U.addEventListener('input', () => { const v = U.parse(fields.U.value); if (v > 0) fields.V.value = U.format(Math.round(v / Math.sqrt(3)), '', { digits: 6, trim: true }).trim(); });
      const ok = el('div', 'btnrow');
      ok.appendChild(H.button(t('dlg_ok'), () => {
        const v = { V: U.parse(fields.V.value), U: U.parse(fields.U.value), f: U.parse(fields.f.value) };
        let bad = false;
        for (const k in v) { const lim = k === 'f' ? [1, 1e4] : [0.1, 1e6]; const b = !(v[k] >= lim[0] && v[k] <= lim[1]); fields[k].classList.toggle('bad', b); bad = bad || b; }
        if (bad) return;
        app.setNet(v); app.closeModal();
      }, 'primary'));
      box.appendChild(ok);
      ui.openModal(t('net_title'), box);
    }

    /* ---------- the Element tab: the quantities of the element and its two triangles ---------- */
    const num = (x) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(3).replace('.', U.isComma() ? ',' : '.');
    const kvRow = (k, v, cls) => `<dt>${k}</dt><dd${cls ? ` class="${cls}"` : ''}>${v}</dd>`;
    const kindText = (a) => (a.kind ? ' ' + t('pw_' + a.kind) : '');
    function quantities(a, opts) {
      opts = opts || {};
      let kv = '';
      // (a three-phase block: the line voltage and current, averaged over the three)
      if (opts.V !== false) kv += kvRow(t(a.three ? 'pw_UL' : 'pw_V'), fmt(a.V, 'V'), 'v');
      if (opts.I !== false) kv += kvRow(t(a.three ? 'pw_IL' : 'pw_I'), fmt(a.I, 'A'), 'i');
      if (a.three && a.IN != null) kv += kvRow(t('pw_IN'), fmt(a.IN, 'A'), 'i');
      if (a.Z && opts.phi !== false) kv += kvRow('φ', deg(a.phi) + kindText(a));
      if (a.Z && opts.Z !== false) kv += kvRow('Z', fmt(a.Z.mag, 'Ω') + ' ∠' + deg(a.Z.ang)) + kvRow('R + jX', fmt(a.Z.R, 'Ω') + ' ' + (a.Z.X < 0 ? '− j' : '+ j') + fmt(Math.abs(a.Z.X), 'Ω'));
      kv += kvRow(t('pw_P'), fmt(a.P, 'W'), a.src ? 'pg' : 'pa');
      kv += kvRow(t('pw_Q'), fmt(a.Q, 'var'));
      kv += kvRow(t('pw_S'), fmt(a.S, 'VA'));
      kv += kvRow(t('pw_PF'), num(a.PF));
      if (a.Z) kv += kvRow('cos φ', num(a.cosphi) + kindText(a));
      if (a.D > 0) kv += kvRow(t('pw_D'), fmt(a.D, 'VA'));
      if (a.thdV > 0) kv += kvRow('THD V', Math.round(a.thdV * 100) + ' %');
      if (a.thdI > 0) kv += kvRow('THD I', Math.round(a.thdI * 100) + ' %');
      return el('dl', 'kv', kv);
    }
    // a three-phase block: a table, one column per branch (Y: the phases, Δ: the pairs of lines)
    function branchTable(a) {
      const cols = a.br.map(b => esc(b.name.length === 3 ? b.name.slice(0, 2) + '–' + 'L' + b.name[2] : b.name + (a.ph && a.br.length === 3 && a.IN != null ? '–N' : '')));
      const row = (lab, f, cls) => `<tr><th>${lab}</th>${a.br.map(b => `<td${cls ? ` class="${cls}"` : ''}>${f(b)}</td>`).join('')}</tr>`;
      const tb = el('table', 'res pwres pwph');
      tb.innerHTML = `<thead><tr><th></th>${cols.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>` +
        row('V', b => fmt(b.V, 'V'), 'v') + row('I', b => fmt(b.I, 'A'), 'i') + row('P', b => fmt(b.P, 'W'), a.src ? 'pg' : 'pa') + row('Q', b => fmt(b.Q, 'var')) +
        row('S', b => fmt(b.S, 'VA')) + row('cos φ', b => (b.Z || b.src ? num(b.cosphi) : '—')) + '</tbody>';
      return tb;
    }
    function blockCard(card, c, a) {
      card.appendChild(el('div', 'tri-title', t('pw_ph_title') + (c.props.conn ? ' · ' + (c.props.conn === 'D' ? t('conn_D') : t('conn_Y')) : ' · Δ')));
      card.appendChild(branchTable(a));
      let h = kvRow(t('pw_UL'), fmt(a.V, 'V'), 'v') + kvRow(t('pw_IL'), fmt(a.I, 'A'), 'i');
      if (a.IN != null) h += kvRow(t('pw_IN'), fmt(a.IN, 'A'), 'i');
      h += kvRow(t('pw_P') + ' = ΣP', fmt(a.P, 'W'), a.src ? 'pg' : 'pa') + kvRow(t('pw_Q') + ' = ΣQ', fmt(a.Q, 'var')) + kvRow(t('pw_S'), fmt(a.S, 'VA')) + kvRow(t('pw_PF'), num(a.PF));
      // (balanced: the formula of the textbook, with the line values)
      const bal = a.IL.every(x => Math.abs(x - a.IL[0]) < 2e-3 * Math.max(a.IL[0], 1e-12)) && a.UL.every(x => Math.abs(x - a.UL[0]) < 2e-3 * Math.max(a.UL[0], 1e-12));
      const cph = a.br[0].cosphi;
      if (bal && a.br[0].Z) h += kvRow('√3·U·I·cos φ', fmt(Math.sqrt(3) * a.V * a.I * cph, 'W'));
      card.appendChild(el('dl', 'kv', h));
      card.appendChild(el('div', 'hint', t(bal ? 'pw_bal' : 'pw_unbal')));
    }
    function extrasCard(card, c, a) {
      let h = '';
      if (a.zb) {
        const X = a.zb.X != null ? a.zb.X : 0;
        h += kvRow(t('pw_zb'), fmt(a.zb.R, 'Ω') + ' ' + (X < 0 ? '− j' : '+ j') + fmt(Math.abs(X), 'Ω'));
      }
      if (a.Cb) h += kvRow(t('pw_Cb'), fmt(a.Cb, 'F'));
      if (a.motor) {
        const m = a.motor;
        h += kvRow(t('pw_mot_x'), Math.round(m.x * 100) + ' %') + kvRow(t('pw_mot_Pmec'), fmt(m.Pmec, 'W')) + kvRow(t('pw_mot_eta'), Math.round(m.eta * 1000) / 10 + ' %') + kvRow(t('pw_mot_U'), fmt(m.Um, 'V'), 'v');
      }
      if (h) card.appendChild(el('dl', 'kv', h));
      if (a.motor) card.appendChild(el('div', 'hint', t('pw_mot_hint')));
    }
    /* ---------- the analyser: its screen, in tabs ---------- */
    const PHC = ['--c-L1', '--c-L2', '--c-L3'];
    const AN_TABS = ['an_tab_table', 'an_tab_tri', 'an_tab_phasor', 'an_tab_spec', 'an_tab_wave'];
    let anTab = 'an_tab_table', anCh = 'I1';
    const pct = (x) => (x * 100 < 9.95 ? (x * 100).toFixed(1).replace('.', U.isComma() ? ',' : '.') : Math.round(x * 100)) + ' %';
    // what is wrong with the way it is wired (shown, not corrected)
    function meterIssues(m) {
      const out = [];
      if (!m.mode) out.push(t('an_unwired'));
      for (const q of m.clamps) {
        if (!q.on) out.push(t('an_clamp_off', { n: q.n + 1 }));
        else if (q.dup) out.push(t('an_clamp_dup', { n: q.n + 1 }));
      }
      const need = m.mode === '1' ? [m.k] : m.mode ? [0, 1, 2] : [];
      for (const k of need) if (!m.has[k]) out.push(t('an_clamp_none', { n: k + 1 }));
      // (a clamp on a phase whose voltage is not wired: its current is not used)
      if (m.mode === '1') m.has.forEach((h, k) => { if (h && k !== m.k) out.push(t('an_clamp_unused', { n: k + 1 })); });
      return out;
    }
    function anTable(m) {
      const tb = el('table', 'res pwres pwph');
      const T = m.total, one = m.mode === '1', three3 = m.mode === '3';
      const cols = one ? ['L' + (m.k + 1)] : ['L1', 'L2', 'L3'];
      const ph = m.ph;
      let h = `<thead><tr><th></th>${cols.map(x => `<th>${x}</th>`).join('')}${one ? '' : '<th>Σ</th>'}</tr></thead><tbody>`;
      const row = (lab, f, tot, cls) => `<tr><th>${lab}</th>${ph.map(a => `<td${cls ? ` class="${cls}"` : ''}>${f(a)}</td>`).join('')}${one ? '' : `<td${cls ? ` class="${cls}"` : ''}>${tot == null ? '' : tot}</td>`}</tr>`;
      const dash = () => '—';
      if (!one) h += `<tr><th>U</th>${m.U.map((u, k) => `<td class="v" title="U${k + 1}${(k + 1) % 3 + 1}">${fmt(u, 'V')}</td>`).join('')}<td></td></tr>`;
      // (three wires: the voltages to the middle of the lines are not those of real phases; nothing per phase)
      if (!three3) h += row('V', a => fmt(a.V, 'V'), null, 'v');
      h += row('I', a => fmt(a.I, 'A'), null, 'i');
      // (the neutral: the sum of the three currents, as the instrument works it out)
      if (m.mode === '3N' && m.i.every(Boolean)) h += `<tr><th>I<sub>N</sub></th><td></td><td></td><td></td><td class="i">${fmt(P.rms(m.i[0].map((x, q) => x + m.i[1][q] + m.i[2][q])), 'A')}</td></tr>`;
      h += row('P', three3 ? dash : a => fmt(a.P, 'W'), fmt(T.P, 'W'), 'pa');
      h += row('Q₁', three3 ? dash : a => fmt(a.Q, 'var'), fmt(T.Q, 'var'));
      h += row('D', three3 ? dash : a => fmt(a.D, 'VA'), three3 ? '' : fmt(T.D, 'VA'));
      h += row('S', three3 ? dash : a => fmt(a.S, 'VA'), fmt(T.S, 'VA'));
      h += row(t('an_PF'), three3 ? dash : a => num(a.PF), num(T.PF));
      h += row('cos φ', three3 ? dash : a => (a.I1 > 0 ? num(a.cosphi) : '—'));
      if (!three3) h += row('THD V', a => pct(a.thdV));
      h += row('THD I', a => pct(a.thdI));
      tb.innerHTML = h + '</tbody>';
      return tb;
    }
    // the fundamentals of the three voltages and the three currents, to their own scales; L1's voltage at 0°
    function phasorSVG(m) {
      const W = 250, H = 230, cx = W / 2, cy = H / 2, R = 88;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'tri-svg' });
      const ks = m.mode === '1' ? [0] : [0, 1, 2];
      const ph = m.mode === '1' ? [m.ph[0]] : m.ph;
      const ref = ph[0].V1 > 0 ? ph[0].phV : 0;
      const vmax = Math.max(...ph.map(a => a.V1), 1e-30), imax = Math.max(...ph.map(a => a.I1), 1e-30);
      svg.appendChild(svgEl('circle', { cx, cy, r: R, fill: 'none', stroke: 'currentColor', 'stroke-opacity': '0.18' }));
      svg.appendChild(svgEl('line', { x1: cx - R - 6, y1: cy, x2: cx + R + 6, y2: cy, stroke: 'currentColor', 'stroke-opacity': '0.18' }));
      svg.appendChild(svgEl('line', { x1: cx, y1: cy - R - 6, x2: cx, y2: cy + R + 6, stroke: 'currentColor', 'stroke-opacity': '0.18' }));
      const defs = svgEl('defs', {}); svg.appendChild(defs);
      const uid = 'ph' + Math.random().toString(36).slice(2, 8);
      ks.forEach((k, j) => {
        const col = css(PHC[k]);
        const mk = svgEl('marker', { id: uid + j, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' });
        mk.appendChild(svgEl('path', { d: 'M0 0L10 5L0 10z', fill: col })); defs.appendChild(mk);
        const a = ph[j];
        const vec = (X, ang, len, dash, lab) => {
          if (!(X > 0)) return;
          const r = (ang - ref) / 180 * Math.PI, x = cx + len * Math.cos(r), y = cy - len * Math.sin(r);
          const ln = svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: col, 'stroke-width': dash ? '1.8' : '2.4', 'marker-end': `url(#${uid + j})` });
          if (dash) ln.setAttribute('stroke-dasharray', '4 3');
          svg.appendChild(ln);
          const tx = svgEl('text', { x: cx + (len + 11) * Math.cos(r), y: cy - (len + 11) * Math.sin(r), fill: col, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': '11' });
          tx.textContent = lab; svg.appendChild(tx);
        };
        vec(a.V1, a.phV, R * a.V1 / vmax, false, 'V' + (k + 1));
        vec(a.I1, a.phI, 0.62 * R * a.I1 / imax, true, 'I' + (k + 1));
      });
      return svg;
    }
    // the harmonics 1…25 of one channel, in % of the fundamental
    function spectrumSVG(hs, col) {
      const W = 300, H = 150, x0 = 30, y0 = 10, w = W - x0 - 6, h = H - y0 - 20;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'tri-svg' });
      const f = hs[0].X || 1e-30, rel = hs.map(q => q.X / f);
      const top = rel.slice(1).some(x => x > 0.5) ? 1 : Math.max(0.1, Math.ceil(Math.max(...rel.slice(1)) * 10) / 10);
      const Y = (r) => y0 + h - Math.min(1, r / top) * h;
      for (const g of [0, 0.5, 1]) {
        svg.appendChild(svgEl('line', { x1: x0, y1: Y(g * top), x2: x0 + w, y2: Y(g * top), stroke: 'currentColor', 'stroke-opacity': '0.15' }));
        const tx = svgEl('text', { x: x0 - 4, y: Y(g * top), fill: 'currentColor', 'text-anchor': 'end', 'dominant-baseline': 'middle', 'font-size': '9.5' });
        tx.textContent = Math.round(g * top * 100) + '%'; svg.appendChild(tx);
      }
      const bw = w / hs.length;
      rel.forEach((r, j) => {
        const y = Y(r);
        if (y0 + h - y > 0.3) svg.appendChild(svgEl('rect', { x: x0 + j * bw + bw * 0.15, y, width: bw * 0.7, height: y0 + h - y, fill: col }));
        if (j % 2 === 0) {
          const tx = svgEl('text', { x: x0 + (j + 0.5) * bw, y: H - 6, fill: 'currentColor', 'text-anchor': 'middle', 'font-size': '9.5' });
          tx.textContent = j + 1; svg.appendChild(tx);
        }
      });
      return svg;
    }
    // one period of the three voltages (top) and of the three currents (bottom)
    function wavesSVG(m) {
      const W = 300, H = 200, x0 = 6, w = W - 12;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'tri-svg' });
      const ks = m.mode === '1' ? [m.k] : [0, 1, 2];
      const plot = (arrs, y0, h, dash, lab) => {
        const mx = Math.max(1e-30, ...arrs.map(a => (a ? Math.max(...a.map(Math.abs)) : 0)));
        svg.appendChild(svgEl('line', { x1: x0, y1: y0 + h / 2, x2: x0 + w, y2: y0 + h / 2, stroke: 'currentColor', 'stroke-opacity': '0.2' }));
        const tx = svgEl('text', { x: x0 + 2, y: y0 + 8, fill: 'currentColor', 'font-size': '10' }); tx.textContent = lab; svg.appendChild(tx);
        arrs.forEach((a, j) => {
          if (!a) return;
          const n = a.length, step = Math.max(1, Math.floor(n / 160));
          let d = '';
          for (let q = 0; q <= n; q += step) { const v = a[q % n]; d += (q ? 'L' : 'M') + (x0 + w * q / n).toFixed(1) + ' ' + (y0 + h / 2 - v / mx * h * 0.45).toFixed(1); }
          const pth = svgEl('path', { d, fill: 'none', stroke: css(PHC[ks[j]]), 'stroke-width': '1.6' });
          svg.appendChild(pth);
        });
      };
      const ref = m.mode === '1' || m.mode === '3N' ? m.v[3] : null;
      const vv = ks.map(k => m.v[k] ? (ref ? m.v[k].map((x, q) => x - ref[q]) : m.v[k].map((x, q) => x - (m.v[0][q] + m.v[1][q] + m.v[2][q]) / 3)) : null);
      plot(vv, 2, 96, false, 'v');
      plot(ks.map(k => m.i[k]), 102, 96, true, 'i');
      return svg;
    }
    function analyzerCard(pane, c, m) {
      const card = el('div', 'card ancard');
      card.appendChild(el('h3', null, m.mode ? t('an_mode_' + m.mode, { k: (m.k || 0) + 1 }) : t('an_mode_none')));
      for (const s of meterIssues(m)) card.appendChild(el('div', 'issue warn', s));
      if (!m.mode) { card.appendChild(el('div', 'hint', t('an_hint'))); pane.appendChild(card); return; }
      const seg = el('div', 'seg');
      for (const k of AN_TABS) {
        const b = el('button', anTab === k ? 'on' : '', t(k)); b.type = 'button'; b.dataset.antab = k;
        b.addEventListener('click', () => { anTab = k; ui.update(); });
        seg.appendChild(b);
      }
      card.appendChild(seg);
      const T = m.total, body = el('div', 'anbody');
      if (anTab === 'an_tab_table') {
        body.appendChild(anTable(m));
        if (m.mode === '3') body.appendChild(el('div', 'hint', t('an_3w_hint')));
      } else if (anTab === 'an_tab_tri') {
        const row = el('div', 'tri-row');
        if (T.S > 0) row.appendChild(triBox(t('pw_tri_pow') + (m.mode === '1' ? '' : ' · Σ'), powerTriangle([{ P: T.P, Q: T.Q }], T)));
        if (m.mode === '3N') m.ph.forEach((a, k) => { if (a.S > 0) row.appendChild(triBox(t('pw_tri_pow') + ' · L' + (k + 1), powerTriangle([{ P: a.P, Q: a.Q }], a))); });
        body.appendChild(row);
        if (T.D > 0) body.appendChild(el('dl', 'kv', kvRow('D', fmt(T.D, 'VA')) + kvRow('S = √(P² + Q² + D²)', fmt(T.S, 'VA'))));
      } else if (anTab === 'an_tab_phasor') {
        const row = el('div', 'tri-row'); row.appendChild(triBox(t('an_phasor_t'), phasorSVG(m))); body.appendChild(row);
        if (m.mode === '3') body.appendChild(el('div', 'hint', t('an_3w_ph')));
      } else if (anTab === 'an_tab_spec') {
        const chs = (m.mode === '1' ? [m.k] : [0, 1, 2]).flatMap(k => ['I' + (k + 1), 'V' + (k + 1)]).sort();
        if (!chs.includes(anCh)) anCh = chs[0];
        const sg = el('div', 'seg');
        for (const ch of chs) { const b = el('button', ch === anCh ? 'on' : '', ch); b.type = 'button'; b.dataset.anch = ch; b.addEventListener('click', () => { anCh = ch; ui.update(); }); sg.appendChild(b); }
        body.appendChild(sg);
        const k = +anCh[1] - 1, a = m.mode === '1' ? m.ph[0] : m.ph[k], hs = anCh[0] === 'I' ? a.harmI : a.harmV;
        const row = el('div', 'tri-row');
        row.appendChild(triBox(t('an_spec_t', { ch: anCh }) + ' · THD ' + pct(anCh[0] === 'I' ? a.thdI : a.thdV), spectrumSVG(hs, css(PHC[k]))));
        body.appendChild(row);
      } else {
        const row = el('div', 'tri-row'); row.appendChild(triBox(t('an_wave_t'), wavesSVG(m))); body.appendChild(row);
      }
      card.appendChild(body);
      pane.appendChild(card);
    }
    function clampCard(pane, c) {
      const pw = app.pw, card = el('div', 'card');
      card.appendChild(el('h3', null, esc(name(c))));
      let q = null, m = null;
      for (const id in pw.meters) { const x = pw.meters[id].clamps.find(z => z.c === c); if (x) { q = x; m = pw.meters[id]; } }
      if (!q) card.appendChild(el('div', 'issue warn', t('an_clamp_alone')));
      else if (!q.on) card.appendChild(el('div', 'issue warn', t('an_clamp_off', { n: q.n + 1 })));
      else if (m.i[q.n] && !q.dup) card.appendChild(el('dl', 'kv', kvRow('I' + (q.n + 1), fmt(P.rms(m.i[q.n]), 'A'), 'i')));
      card.appendChild(el('div', 'hint', t('an_clamp_hint')));
      pane.appendChild(card);
    }
    pwui.elementCard = function (pane, c) {
      const pw = app.pw;
      if (pw && c.type === 'analyzer' && pw.meters && pw.meters[c.id]) { analyzerCard(pane, c, pw.meters[c.id]); return true; }
      if (pw && c.type === 'clamp' && pw.meters) { clampCard(pane, c); return true; }
      const a = pw && pw.el[c.id];
      if (!a) return false;
      if (a.three) {
        const card = el('div', 'card');
        card.appendChild(el('h3', null, t(a.src ? 'pw_src_title' : 'pw_el_title')));
        blockCard(card, c, a);
        extrasCard(card, c, a);
        if (a.src) card.appendChild(el('div', 'hint', t('pw_src_hint')));
        const tri = el('div', 'tri-row');
        if (a.S > 0) tri.appendChild(triBox(t('pw_tri_pow'), powerTriangle([{ P: a.P, Q: a.Q }], a)));
        if (a.Zb && !a.src) tri.appendChild(triBox(t('pw_tri_imp') + ' · ' + t('pw_branch'), impedanceTriangle([{ R: a.Zb.R, X: a.Zb.X }])));
        if (tri.childNodes.length) card.appendChild(tri);
        pane.appendChild(card);
        return true;
      }
      const card = el('div', 'card');
      card.appendChild(el('h3', null, t(a.src ? 'pw_src_title' : 'pw_el_title')));
      const meter = C.meterKind(c);
      if (meter) {
        card.appendChild(el('dl', 'kv', meter === 'A' ? kvRow(t('pw_I'), fmt(a.I, 'A'), 'i') : kvRow(t('pw_V'), fmt(a.V, 'V'), 'v')));
        pane.appendChild(card);
        return true;
      }
      // (a load that deforms the current: no impedance, V/I of the fundamentals would mislead)
      const nl = c.type === 'nlload' && a.thdI > 0.05;
      card.appendChild(quantities(a, nl ? { Z: false } : {}));
      extrasCard(card, c, a);
      if (a.src) card.appendChild(el('div', 'hint', t('pw_src_hint')));
      const tri = el('div', 'tri-row');
      if (a.S > 0) tri.appendChild(triBox(t('pw_tri_pow'), powerTriangle([{ P: a.P, Q: a.Q }], a)));
      if (a.Z && !a.src && !nl && c.type !== 'diode' && isFinite(a.Z.mag) && a.Z.mag < 1e9) tri.appendChild(triBox(t('pw_tri_imp'), impedanceTriangle([{ R: a.Z.R, X: a.Z.X }])));
      if (tri.childNodes.length) card.appendChild(tri);
      pane.appendChild(card);
      return true;
    };

    /* ---------- the Results tab: the balance of the powers (Boucherot) ---------- */
    pwui.results = function (pane) {
      const pw = app.pw;
      if (!pw) return false;
      const card = el('div', 'card');
      card.appendChild(el('h3', null, t('pw_balance')));
      const rows = [], srcs = [];
      for (const c of app.circuit.comps) {
        const a = pw.el[c.id];
        if (!a || C.meterKind(c) || C.isSwitch(c)) continue;
        (a.src ? srcs : rows).push([c, a]);
      }
      const tb = el('table', 'res pwres');
      let h = `<thead><tr><th></th><th>P</th><th>Q</th><th>S</th></tr></thead><tbody>`;
      const line = (nm, a, cls) => `<tr data-id="${a.id || ''}"${cls ? ` class="${cls}"` : ''}><th>${nm}</th><td class="${a.src ? 'pg' : 'pa'}">${fmt(a.P, 'W')}</td><td>${fmt(a.Q, 'var')}</td><td>${a.S != null ? fmt(a.S, 'VA') : ''}</td></tr>`;
      for (const [c, a] of rows) h += line(esc(name(c)), Object.assign({ id: c.id }, a));
      const tot = P.boucherot(rows.map(r => r[1]));
      h += line('<b>' + t('pw_loads') + '</b>', { P: tot.P, Q: tot.Q, S: tot.S }, 'tot');
      for (const [c, a] of srcs) h += line(esc(name(c)) + ' <span class="muted">' + t('pw_delivers') + '</span>', Object.assign({ id: c.id }, a));
      tb.innerHTML = h + '</tbody>';
      tb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr && tr.dataset.id) { app.select([tr.dataset.id]); ui.showTab('props', false); } });
      card.appendChild(tb);
      card.appendChild(el('div', 'hint', t('pw_balance_hint')));
      pane.appendChild(card);
      // per phase: the three-phase blocks (loads, then what the sources deliver), L1 L2 L3 and their sum
      const three = rows.concat(srcs).filter(([, a]) => a.three && a.ph);
      if (three.length) {
        const c2 = el('div', 'card');
        c2.appendChild(el('h3', null, t('pw_bal_ph')));
        const sum = (list, q, k) => list.reduce((s, [, a]) => s + a.ph[k][q], 0);
        const ld = three.filter(([, a]) => !a.src), sr = three.filter(([, a]) => a.src);
        let h2 = `<thead><tr><th></th><th>L1</th><th>L2</th><th>L3</th><th>Σ</th></tr></thead><tbody>`;
        const r2 = (lab, list, q, u, cls) => { const v = [0, 1, 2].map(k => sum(list, q, k)); return `<tr${cls ? ` class="${cls}"` : ''}><th>${lab}</th>${v.concat([v[0] + v[1] + v[2]]).map(x => `<td>${fmt(x, u)}</td>`).join('')}</tr>`; };
        if (ld.length) h2 += r2('P', ld, 'P', 'W', '') + r2('Q', ld, 'Q', 'var', '');
        if (sr.length) h2 += r2('P <span class="muted">' + t('pw_delivers') + '</span>', sr, 'P', 'W', ld.length ? 'sep' : '') + r2('Q <span class="muted">' + t('pw_delivers') + '</span>', sr, 'Q', 'var', '');
        const tb2 = el('table', 'res pwres pwph');
        tb2.innerHTML = h2 + '</tbody>';
        c2.appendChild(tb2);
        c2.appendChild(el('div', 'hint', t('pw_bal_ph_hint')));
        // (no neutral: the split between the phases depends on the point chosen, only the total is physical)
        if (three.some(([, a]) => a.IN == null)) c2.appendChild(el('div', 'hint', t('pw_bal_ph_3w')));
        pane.appendChild(c2);
      }
      return true;
    };

    /* ---------- triangles drawn to scale (SVG) ---------- */
    const NS = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    function triBox(title, svg) {
      const b = el('div', 'tri-box');
      b.appendChild(el('div', 'tri-title', title));
      b.appendChild(svg);
      return b;
    }
    /* A chain of vectors (each { x, y, col, lab }) from the origin, and the resultant from the origin to the
     * end; drawn to scale in a box W × H, y up. res: { col, lab }, angle: the label of the angle at the origin. */
    function chainSVG(vecs, res, angle, W, H) {
      W = W || 240; H = H || 150;
      const pts = [[0, 0]];
      for (const v of vecs) { const p = pts[pts.length - 1]; pts.push([p[0] + v.x, p[1] + v.y]); }
      let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
      for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const span = Math.max(x1 - x0, y1 - y0, 1e-30);
      // (room for the labels: wider on the sides, where they run sideways)
      const px = 52, py = 22, k = Math.min((W - 2 * px) / Math.max(x1 - x0, span * 0.25), (H - 2 * py) / Math.max(y1 - y0, span * 0.25));
      const X = (x) => px + (x - x0) * k + ((W - 2 * px) - (x1 - x0) * k) / 2, Y = (y) => H - py - (y - y0) * k - ((H - 2 * py) - (y1 - y0) * k) / 2;
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'tri-svg' });
      const defs = svgEl('defs', {});
      const marker = (id, col) => { const m = svgEl('marker', { id, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' }); m.appendChild(svgEl('path', { d: 'M0 0L10 5L0 10z', fill: col })); defs.appendChild(m); };
      const uid = 'tm' + Math.random().toString(36).slice(2, 8);
      const cols = new Set(vecs.map(v => v.col).concat([res.col]));
      const mid = {};
      [...cols].forEach((col, j) => { mid[col] = uid + j; marker(uid + j, col); });
      svg.appendChild(defs);
      const label = (x, y, txt, col, anchor, rot) => {
        const tx = svgEl('text', { x, y, fill: col, 'text-anchor': anchor || 'middle', 'dominant-baseline': 'middle', 'font-size': '11.5' });
        if (rot) tx.setAttribute('transform', `rotate(${rot.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`);
        tx.textContent = txt; svg.appendChild(tx);
      };
      // (the label of a segment on its outer side, away from the middle of the figure; the resultant's along it)
      let cx = 0, cy = 0;
      for (const [x, y] of pts) { cx += X(x) / pts.length; cy += Y(y) / pts.length; }
      const segLab = (a, b, txt, col, along) => {
        const mx = (X(a[0]) + X(b[0])) / 2, my = (Y(a[1]) + Y(b[1])) / 2, dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), L = Math.hypot(dx, dy) || 1;
        let nx = -dy / L, ny = dx / L;
        if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }
        if (along) {
          let ang = Math.atan2(dy, dx) * 180 / Math.PI;
          if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
          label(mx + nx * 9, my + ny * 9, txt, col, 'middle', ang);
        } else label(mx + nx * 8, my + ny * 9, txt, col, Math.abs(nx) > 0.5 ? (nx > 0 ? 'start' : 'end') : 'middle');
      };
      vecs.forEach((v, j) => {
        const a = pts[j], b = pts[j + 1];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) * k < 1) return;
        svg.appendChild(svgEl('line', { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: v.col, 'stroke-width': '2.2', 'marker-end': `url(#${mid[v.col]})` }));
        if (v.lab) segLab(a, b, v.lab, v.col, false);
      });
      const e = pts[pts.length - 1];
      if (Math.hypot(e[0], e[1]) * k >= 1) {
        svg.appendChild(svgEl('line', { x1: X(0), y1: Y(0), x2: X(e[0]), y2: Y(e[1]), stroke: res.col, 'stroke-width': '2.4', 'marker-end': `url(#${mid[res.col]})` }));
        if (res.lab) segLab([0, 0], e, res.lab, res.col, true);
        // the angle at the origin
        if (angle && Math.abs(e[1]) > 1e-9 * span && e[0] > 0) {
          const r = 22, a1 = Math.atan2(e[1], e[0]);
          const p1 = [X(0) + r, Y(0)], p2 = [X(0) + r * Math.cos(a1), Y(0) - r * Math.sin(a1)];
          svg.appendChild(svgEl('path', { d: `M${p1[0]} ${p1[1]} A${r} ${r} 0 0 ${a1 > 0 ? 0 : 1} ${p2[0]} ${p2[1]}`, fill: 'none', stroke: 'currentColor', 'stroke-width': '1' }));
          label(X(0) + r + 5, Y(0) - (a1 > 0 ? 8 : -8), angle, 'currentColor', 'start');
        }
      }
      return svg;
    }
    const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#888';
    // power triangle: each part a P along x then a Q along y (inductive up, capacitive down); the resultant S
    function powerTriangle(parts, tot) {
      const vecs = [];
      const pc = css('--c-pabs'), qc = css('--c-cur'), sc = css('--c-port');
      if (parts.length === 1) {
        vecs.push({ x: parts[0].P, y: 0, col: pc, lab: 'P ' + fmt(parts[0].P, 'W') });
        vecs.push({ x: 0, y: parts[0].Q, col: qc, lab: 'Q ' + fmt(parts[0].Q, 'var') });
      } else for (const p of parts) {
        // (a chain: the contribution of each element after the one before)
        if (Math.abs(p.P) > 1e-12) vecs.push({ x: p.P, y: 0, col: pc, lab: p.name ? p.name : '' });
        if (Math.abs(p.Q) > 1e-12) vecs.push({ x: 0, y: p.Q, col: qc, lab: p.name ? p.name : '' });
      }
      const S1 = Math.hypot(tot.P, tot.Q);
      // (with distortion the hypotenuse is not S: S² = P² + Q² + D²)
      return chainSVG(vecs, { col: sc, lab: (tot.D > 0 ? '√(P²+Q²) ' : 'S ') + fmt(parts.length === 1 && tot.S != null && !(tot.D > 0) ? tot.S : S1, 'VA') }, 'φ ' + deg(Math.atan2(tot.Q, tot.P) * 180 / Math.PI));
    }
    function impedanceTriangle(parts) {
      const vecs = [];
      const rc = css('--c-volt'), xc = css('--c-cur'), zc = css('--c-port');
      let R = 0, X = 0;
      if (parts.length === 1) {
        vecs.push({ x: parts[0].R, y: 0, col: rc, lab: 'R ' + fmt(parts[0].R, 'Ω') });
        vecs.push({ x: 0, y: parts[0].X, col: xc, lab: 'X ' + fmt(parts[0].X, 'Ω') });
        R = parts[0].R; X = parts[0].X;
      } else for (const p of parts) {
        if (Math.abs(p.R) > 1e-12) vecs.push({ x: p.R, y: 0, col: rc, lab: p.name || '' });
        if (Math.abs(p.X) > 1e-12) vecs.push({ x: 0, y: p.X, col: xc, lab: p.name || '' });
        R += p.R; X += p.X;
      }
      return chainSVG(vecs, { col: zc, lab: '|Z| ' + fmt(Math.hypot(R, X), 'Ω') }, 'φ ' + deg(Math.atan2(X, R) * 180 / Math.PI));
    }

    /* ---------- the triangles (a view of the window of the plots, js/sweep.js and js/pview.js) ----------
     * Of what: the selection (P = ΣP, Q = ΣQ, Boucherot; drawn as a chain), a source (what it feeds), or what
     * lies past A on the side of the arrow, A on a conductor and B on the reference conductor (a virtual
     * wattmeter: P = mean of v_AB · i_A). */
    // the nodes where a set of components meets the rest of the circuit
    function boundary(ids) {
      const net = app.net, inSel = new Map(), outSel = new Set();
      for (const c of app.circuit.comps) {
        const ns = net.compNodes.get(c.id) || [];
        if (c.type === 'ground') continue;
        for (const n of ns) { if (ids.has(c.id)) inSel.set(n, true); else outSel.add(n); }
      }
      // (a node of the selection that is the reference: ground symbols count as the rest)
      for (const c of app.circuit.comps) if (c.type === 'ground') outSel.add(0);
      return [...inSel.keys()].filter(n => outSel.has(n));
    }
    // the triangles of a set of components (Boucherot), and the impedance when the set is a two-terminal one
    function ofSelection(cs) {
      const pw = app.pw, out = { parts: [], P: 0, Q: 0, S: null, Z: null, series: false };
      for (const c of cs) {
        const a = pw.el[c.id];
        if (!a || C.meterKind(c) || C.isSwitch(c)) continue;
        const sg = a.src ? -1 : 1;   // (the powers absorbed: a source in the selection counts with its sign)
        out.parts.push({ name: name(c), P: sg * a.P, Q: sg * a.Q, a, c });
        out.P += sg * a.P; out.Q += sg * a.Q;
      }
      const ids = new Set(cs.map(c => c.id));
      const bd = boundary(ids);
      if (bd.length === 2 && !cs.some(c => pw.el[c.id] && pw.el[c.id].src)) {
        // a two-terminal part: Z = V₁/I₁ between its two points; I: what enters it at the first one
        const [n1, n2] = bd, net = app.net;
        const v = pw.series((r) => r.v[n1] - r.v[n2]);
        const i = pw.series((r) => {
          let s = 0;
          for (const c of cs) { const ns = net.compNodes.get(c.id), q = r.el[c.id]; if (!q || !q.tc) continue; ns.forEach((n, j) => { if (n === n1) s += q.tc[j]; }); }
          return s;
        });
        const a = P.analyze(v, i);
        if (a.Z && a.I1 > 1e-9) out.Z = a;
        out.S = a.S;
        // all in series: the same current through each (the chain of the impedances)
        const I1 = out.parts.map(p => p.a.i1);
        out.series = out.parts.length > 1 && I1.every(q => Math.hypot(q.re - I1[0].re, q.im - I1[0].im) < 0.01 * Math.max(1e-12, I1[0].X));
      }
      return out;
    }
    // the virtual wattmeter A–B: the current through A (on its wire, in the direction chosen) and v_AB
    function ofAB() {
      const th = app.thev, pw = app.pw, net = app.net;
      if (!th || !th.a || !th.b || th.loadId) return null;
      const nA = app.nodeAt(th.a), nB = app.nodeAt(th.b);
      if (nA == null || nB == null) return { err: 'tri_lost' };
      if (nA === nB) return { err: 'thev_same' };
      // the piece of wire under A, and its direction (a point inside a piece, or the end of one piece only)
      let pick = null;
      for (const [id, pieces] of pw.wireCur) pieces.forEach((p, j) => {
        const on = (th.a[0] - p.x1) * (p.y2 - p.y1) === (th.a[1] - p.y1) * (p.x2 - p.x1) && (th.a[0] - p.x1) * (th.a[0] - p.x2) <= 0 && (th.a[1] - p.y1) * (th.a[1] - p.y2) <= 0;
        if (on && (!pick || p.i > pick.p.i)) pick = { id, j, p };
      });
      if (!pick) return { err: 'tri_noA' };
      const v = pw.series((r) => r.v[nA] - r.v[nB]);
      let i = pick.p.wave;
      // the arrow: from (x1, y1) to (x2, y2) of the piece, or the other way; by default the way the power flows
      let dir = th.dir;
      if (dir !== 1 && dir !== -1) { dir = P.meanProd(v, i) >= 0 ? 1 : -1; th.dir = dir; }
      if (dir < 0) i = i.map(x => -x);
      let a = P.analyze(v, i);
      // what a wattmeter connected so reads (its current coil on the wire of A along the arrow, its voltage coil
      // from A to B): always that, whatever lies past A
      const read = a.P;
      // (what lies past A delivers power: shown as what it delivers, generator convention, without impedance)
      if (a.P < -1e-9 * Math.max(a.S, 1e-12)) { a = P.analyze(v, i.map(x => -x)); a.src = true; }
      // the triangles are those of a part only when A and B cut one off (N.onePort): all the current of A back
      // through B. Otherwise (A and B on two phases with the third connected...) only the reading is given; but
      // from a line to the neutral of a balanced three-phase sheet it is one phase of the equivalent star
      // (what the solver leaves of a reactance that is not there: none)
      if (Math.abs(a.Q) < 1e-6 * a.S) { a.Q = 0; if (a.Z) { a.Z.X = 0; a.Z.R = a.Z.mag; a.Z.ang = 0; } }
      const port = N.onePort(net, pick.p, nB);
      // (a part with sources in it, the two other phases of the source for one: its powers, and no impedance
      // from v_AB and the current of A)
      const active = port.one && (dir > 0 ? port.srcFar : port.srcNear);
      const phase = !port.loop && (!port.one || active) && perPhase(nA, nB);
      // nothing feeds what lies past A (a source left unconnected...): what is read there is what the solver
      // leaves (the 1 GΩ that hold every node), no voltage and no current to divide
      const Vn = netOf(app.circuit).V, dead = a.V1 < 1e-6 * Vn || a.I1 < 5 * Vn / 1e9;
      // then, and for a part with sources: the impedance seen from A and B with the sources put out (Thévenin's)
      const zp = port.one && !port.loop && !phase && (active || dead) ? seenZ(pick.p, nB, dir > 0) : null;
      return { a, piece: pick.p, dir, nA, nB, read, one: port.one, loop: port.loop, phase, active, dead, zp };
    }
    /* The impedance of what lies past the piece of A, between A and B, its sources put out: a voltage source
     * becomes a wire, a current source an open circuit (N.passive), and a test current goes in through A. Solved
     * as the sheet is (the steady state of one period), twice: with 1 A, then with the current that puts the
     * voltage of the network across it. The same quotient both times: a linear part, that is its impedance.
     * → { Z: { R, X, mag, ang }, srcs } | { open } | { short } | { nl } (srcs: the sources put out), or null. */
    let zc = { pw: null, key: '', r: null };
    function seenZ(pc, nB, far) {
      const pw = app.pw, key = [pc.x1, pc.y1, pc.x2, pc.y2, nB, far].join(',');
      if (zc.pw === pw && zc.key === key) return zc.r;
      let r = null;
      try { r = seenZ0(pc, nB, far); } catch (e) { console.error(e); r = null; }
      zc = { pw, key, r };
      return r;
    }
    function seenZ0(pc, nB, far) {
      const Tp = app.pw.T, w = 2 * Math.PI / Tp, Vn = netOf(app.circuit).V;
      const run = (I0) => {
        const at = (t) => Math.SQRT2 * I0 * Math.cos(w * (t || 0));
        const q = N.passive(app.net, pc, nB, far, at, Tp);
        if (!q || q.open) return q;
        const s = DCS.transient.steadyParts(P.damp(q.ckt, 1 / Tp), Tp, { tempC: app.settings.tempC, table: true, hmax: Tp / 256, until: Date.now() + 2500 });
        const tab = s && s.ok && s.table ? s.table.filter(x => x.res && x.res.ok) : [];
        if (tab.length < 2) return null;
        const v = P.uniform(tab.map(x => ({ t: x.t, x: x.res.v[q.port] - x.res.v[q.nB] })), Tp);
        const i = new Float64Array(v.length).map((_, k) => at(k * Tp / v.length));
        return { a: P.analyze(v, i), srcs: q.srcs };
      };
      const r1 = run(1);
      if (!r1) return null;
      if (r1.open) return { open: true, srcs: 0 };
      // (a diode in the way: the voltage for a sine of current is no sine)
      if (r1.a.thdV > 0.01) return { nl: true, srcs: r1.srcs };
      const m1 = r1.a.V1;   // (|Z|: the voltage for 1 A)
      if (m1 > 1e8) return { open: true, srcs: r1.srcs };
      if (m1 < 1e-6) return { short: true, srcs: r1.srcs };
      const r2 = run(Vn / m1);
      if (!r2 || !r2.a.Z) return null;
      const z1 = r1.a.Z, z2 = r2.a.Z;
      if (r2.a.thdV > 0.01 || !z1 || Math.hypot(z1.R - z2.R, z1.X - z2.X) > 0.01 * z2.mag) return { nl: true, srcs: r1.srcs };
      // (what the solver leaves of a part that is not there: the small loss of an ideal coil or capacitor)
      let R = z2.R, X = z2.X;
      if (Math.abs(X) < 1e-6 * z2.mag) X = 0;
      if (Math.abs(R) < 3e-4 * z2.mag) R = 0;
      return { Z: { R, X, mag: Math.hypot(R, X), ang: Math.atan2(X, R) * 180 / Math.PI }, srcs: r1.srcs };
    }
    // a balanced three-phase sheet (three-phase sources alone, their three currents equal and 120° apart), A on a
    // line and B at the potential of the neutral: v_AB and i_A are those of one phase of the equivalent star
    function perPhase(nA, nB) {
      const pw = app.pw, net = app.net;
      const srcs = app.circuit.comps.filter(c => pw.el[c.id] && pw.el[c.id].src);
      if (!srcs.length || srcs.some(c => c.type !== 'src3')) return false;
      const dist = (x, y) => Math.hypot(x.re - y.re, x.im - y.im);
      for (const g of srcs) {
        const n = net.compNodes.get(g.id);
        const I = [0, 1, 2].map(k => P.harmonic(pw.series((r) => { const q = r.el[g.id]; return q && q.tc ? q.tc[k] : 0; }), 1));
        const m = Math.max(I[0].X, I[1].X, I[2].X);
        if (!(m > 1e-9)) continue;
        if (I.some(x => Math.abs(x.X - m) > 0.01 * m) || Math.hypot(I[0].re + I[1].re + I[2].re, I[0].im + I[1].im + I[2].im) > 0.01 * m) return false;
        if (dist(I[0], I[1]) < m || dist(I[1], I[2]) < m) return false;   // (three currents in phase: no three-phase system)
        // the neutral of that source: the mean of its three lines
        const vn = (r) => (r.v[n[0]] + r.v[n[1]] + r.v[n[2]]) / 3;
        const Vph = P.rms(pw.series((r) => r.v[n[0]] - vn(r)));
        if (P.rms(pw.series((r) => r.v[nB] - vn(r))) > 0.01 * Vph || P.rms(pw.series((r) => r.v[nA] - vn(r))) < 0.5 * Vph) return false;
      }
      return true;
    }
    pwui.abArrow = function () {
      // for the drawing: where the arrow of A points
      const r = app.pw && app.thev && !app.thev.loadId ? ofAB() : null;
      if (!r || r.err) return null;
      const p = r.piece, d = r.dir;
      return { at: app.thev.a, dx: Math.sign(p.x2 - p.x1) * d, dy: Math.sign(p.y2 - p.y1) * d };
    };
    pwui.flipAB = function () { if (app.thev) { app.thev.dir = -(app.thev.dir || 1); app.powerPort(); app.ui.update(); app.requestRender(); } };

    /* ---------- the Triangles view of the plot window (put there by js/sweep.js, drawn by js/pview.js) ----------
     * Of what: every load of the sheet (nothing chosen: what the sources feed), the elements chosen (the powers add
     * up, Boucherot: the triangle of their sum, the part of each element beside its legs; sources alone: what they
     * deliver), or what lies past A (« ab »). The impedances when what is chosen is a two-terminal part. */
    const plain = (x) => H.plainText(x);
    // the elements that have powers: the loads, then the sources
    pwui.triParts = function () {
      const pw = app.pw, out = [];
      if (!pw) return out;
      for (const c of app.circuit.comps) {
        const a = pw.el[c.id];
        if (!a || C.meterKind(c) || C.isSwitch(c) || c.type === 'ground') continue;
        out.push({ id: c.id, name: name(c), src: !!a.src });
      }
      return out.sort((x, y) => x.src - y.src);
    };
    /* A box of the Triangles view: a right triangle of the totals (the active part along x, the reactive part up or
     * down, the hypotenuse and the angle φ), and beside each leg what every element brings to it (Boucherot: the P
     * add up, the Q of the coils and of the capacitors make up for each other). A leg that is zero: no triangle,
     * said in words (asked by Franco, 31/12/2026: « eso no es un triángulo »). */
    const FLAT = 2e-3;
    const signed = (v, u) => (v > 0 ? '+' : '') + fmt(v, u);
    function rightBox(o) {
      const h = Math.hypot(o.x, o.y), many = o.parts.length > 1;
      // (what each element brings to a leg: drawn only when several do; one alone is named on the leg)
      const of = (k) => (many ? o.parts.filter(q => Math.abs(q[k]) > FLAT * 1e-3 * Math.max(h, 1e-30) && Math.abs(q[k]) > 1e-12).map(q => ({ name: q.name, v: q[k] })) : []);
      const cx = of('x'), cy = of('y');
      const leg = (nm, v, u, c) => nm + ' ' + fmt(v, u) + (c.length === 1 ? ' (' + c[0].name + ')' : '');
      const flatX = Math.abs(o.x) <= FLAT * h, flatY = Math.abs(o.y) <= FLAT * h;
      return { title: o.title, sum: o.sum, short: o.short, note: flatY ? plain(t(o.onlyX)) : flatX ? plain(t(o.onlyY)) : '', strong: flatX || flatY,
        tri: { x: flatX ? 0 : o.x, y: flatY ? 0 : o.y, xl: leg(o.xn, o.x, o.xu, cx), yl: leg(o.yn, o.y, o.yu, cy), hl: o.hl, xc: o.xc, yc: o.yc, hc: o.hc,
          angle: flatX || flatY ? '' : 'φ ' + deg(Math.atan2(o.y, o.x) * 180 / Math.PI),
          cx: o.each && cx.length > 1 ? cx.map(q => ({ v: q.v, lab: q.name, val: signed(q.v, o.xu) })) : [], cy: o.each && cy.length > 1 ? cy.map(q => ({ v: q.v, lab: q.name, val: signed(q.v, o.yu) })) : [] },
        many: cx.length > 1 || cy.length > 1 };
    }
    function powBox(parts, tot, src, each) {
      const one = parts.length === 1;
      const S1 = Math.hypot(tot.P, tot.Q), D = tot.D > 0, S = one && tot.S != null ? tot.S : S1;
      let sum = 'P = ' + fmt(tot.P, 'W') + ' · Q = ' + fmt(tot.Q, 'var') + ' · S = ' + fmt(S, 'VA');
      const cosT = tot.cosphi != null && S1 > 0 ? 'φ = ' + deg(Math.atan2(tot.Q, tot.P) * 180 / Math.PI) + ' · cos φ = ' + num(tot.cosphi) + (tot.kind ? ' ' + plain(t('pw_' + tot.kind)) : '') : '';
      if (cosT) sum += ' · ' + cosT;
      if (D) sum += ' · D = ' + fmt(tot.D, 'VA');
      // (with distortion the hypotenuse is not S: S² = P² + Q² + D²)
      return Object.assign(rightBox({ title: plain(t('pw_tri_pow')) + (src ? ' · ' + plain(t('pv_tri_src')) : ''), sum, short: cosT + (D ? ' · D = ' + fmt(tot.D, 'VA') : ''), x: tot.P, y: tot.Q, each, parts: parts.map(q => ({ name: q.name, x: q.P, y: q.Q })),
        xn: 'P', yn: 'Q', xu: 'W', yu: 'var', hl: (D ? '√(P²+Q²) ' : 'S ') + fmt(D ? S1 : S, 'VA'), xc: css('--c-pabs'), yc: css('--c-cur'), hc: css('--c-port'), onlyX: 'pv_tri_onlyP', onlyY: 'pv_tri_onlyQ' }), { k: 'p' });
    }
    function impBox(parts, title, each) {
      let R = 0, X = 0;
      for (const q of parts) { R += q.R; X += q.X; }
      const Z = Math.hypot(R, X), a = Math.atan2(X, R) * 180 / Math.PI;
      return rightBox({ title, sum: 'Z = ' + fmt(Z, 'Ω') + ' ∠' + deg(a) + ' · R = ' + fmt(R, 'Ω') + ' · X = ' + fmt(X, 'Ω'), short: 'Z = ' + fmt(Z, 'Ω') + ' ∠' + deg(a), x: R, y: X, each, parts: parts.map(q => ({ name: q.name, x: q.R, y: q.X })),
        xn: 'R', yn: 'X', xu: 'Ω', yu: 'Ω', hl: 'Z ' + fmt(Z, 'Ω'), xc: css('--c-volt'), yc: css('--c-cur'), hc: css('--c-port'), onlyX: 'pv_tri_onlyR', onlyY: 'pv_tri_onlyX' });
    }
    const kindOfQ = (Pq, Qq) => (Math.abs(Qq) <= 2e-3 * Math.hypot(Pq, Qq) ? '' : Qq > 0 ? 'ind' : 'cap');
    /** of: null (every load), an array of ids, or 'ab'; each: with the part of every element beside the legs.
     *  → { boxes, all, many (several elements bring something to a leg) } or { err }. */
    pwui.triBoxes = function (of, each) {
      const r = triBoxes0(of, each);
      // (k: 'p' the triangle of the powers, 'z' that of the impedances or the words in its place: the student
      // chooses which are shown)
      if (r.boxes) { r.many = r.boxes.some(b => b.many); for (const b of r.boxes) if (!b.k) b.k = 'z'; }
      return r;
    };
    function triBoxes0(of, each) {
      const pw = app.pw;
      if (!pw) return { err: plain(t('pw_none')) };
      const impT = plain(t('pw_tri_imp'));
      if (of === 'ab') {
        const r = ofAB();
        if (!r) return { err: plain(t('pv_tri_noab')) };
        if (r.err) return { err: plain(t(r.err)) };
        const a = r.a, boxes = [];
        if (r.loop) return { err: plain(t('pv_tri_loop')), warn: true };
        // (A and B cut no part off: the reading of the wattmeter, and why there are no triangles)
        if (!r.one && !r.phase) return { err: plain(tp('pv_tri_noport', { P: fmt(r.read, 'W') })), warn: true, read: r.read };
        if (a.S > 0 && !r.dead) { const b = powBox([{ P: a.P, Q: a.Q }], a, a.src); if (r.phase) b.title += ' · ' + plain(t('pv_tri_phase')); boxes.push(b); }
        // a part with sources, or one that nothing feeds: the impedance seen from A and B with the sources put
        // out, and the title says so
        const zp = r.zp;
        if (zp) {
          const ttl = impT + ' · ' + plain(t(zp.srcs ? 'pv_tri_pass' : 'pv_tri_calc'));
          if (zp.Z) boxes.push(impBox([{ R: zp.Z.R, X: zp.Z.X }], ttl));
          else boxes.push({ title: ttl, note: plain(t(zp.open ? 'pv_tri_open' : zp.short ? 'pv_tri_short' : 'pv_tri_nl')) });
        }
        // (an impedance only for what absorbs: R ≥ 0)
        else if (r.active && !r.phase) { if (!a.src) boxes.push({ title: impT, note: plain(t('pv_tri_active')) }); }
        else if (a.Z && !a.src) boxes.push(impBox([{ R: a.Z.R, X: a.Z.X }], impT + (r.phase ? ' · ' + plain(t('pv_tri_phase_z')) : '')));
        return boxes.length ? { boxes, ab: true, phase: r.phase } : { err: plain(t('pv_tri_none')) };
      }
      const parts = pwui.triParts();
      let ids = Array.isArray(of) ? of.filter(id => parts.some(q => q.id === id)) : [];
      const all = !ids.length;
      if (all) ids = parts.filter(q => !q.src).map(q => q.id);
      if (!ids.length) return { err: plain(t('pv_tri_none')) };
      const byId = (id) => app.circuit.comps.find(c => c.id === id);
      const cs = ids.map(byId);
      // sources alone: what they deliver
      if (cs.every(c => pw.el[c.id].src)) {
        const ps = cs.map(c => ({ name: name(c), P: pw.el[c.id].P, Q: pw.el[c.id].Q }));
        const Pt = ps.reduce((x, q) => x + q.P, 0), Qt = ps.reduce((x, q) => x + q.Q, 0);
        const tot = ps.length === 1 ? pw.el[cs[0].id] : { P: Pt, Q: Qt, cosphi: Pt / (Math.hypot(Pt, Qt) || 1), kind: kindOfQ(Pt, Qt) };
        return { boxes: [powBox(ps, tot, true, each)], all };
      }
      // (every load: with the switches and the meters between them, so that what the source sees is a two-terminal part)
      const set = all ? app.circuit.comps.filter(c => c.type !== 'ground' && c.type !== 'analyzer' && c.type !== 'clamp' && !(pw.el[c.id] && pw.el[c.id].src)) : cs;
      const sel = ofSelection(set);
      if (!sel.parts.length) return { err: plain(t('pv_tri_none')) };
      const one = sel.parts.length === 1, a1 = one ? sel.parts[0].a : null, c1 = one ? sel.parts[0].c : null;
      const S1 = Math.hypot(sel.P, sel.Q);
      const tot = a1 && !a1.src ? a1 : { P: sel.P, Q: sel.Q, cosphi: S1 > 0 ? sel.P / S1 : null, kind: kindOfQ(sel.P, sel.Q) };
      const boxes = [];
      if (S1 > 0 || one) boxes.push(powBox(sel.parts.map(q => ({ name: q.name, P: q.P, Q: q.Q })), tot, false, each));
      // (a load that deforms the current: no impedance, V/I of the fundamentals would mislead)
      const nl = c1 && ((c1.type === 'nlload' && a1.thdI > 0.05) || c1.type === 'diode');
      if (one && a1.Z && !a1.src && !nl && isFinite(a1.Z.mag) && a1.Z.mag < 1e9) boxes.push(impBox([{ R: a1.Z.R, X: a1.Z.X }], impT));
      else if (one && a1.Zb && !a1.src) boxes.push(impBox([{ R: a1.Zb.R, X: a1.Zb.X }], impT + ' · ' + plain(t('pw_branch'))));
      else if (!one && sel.Z) boxes.push(impBox(sel.series ? sel.parts.filter(q => q.a.Z).map(q => ({ name: q.name, R: q.a.Z.R, X: q.a.Z.X })) : [{ R: sel.Z.Z.R, X: sel.Z.Z.X }], impT, each));
      else if (!nl) boxes.push({ title: impT, note: plain(t('pv_tri_nodipole')) });
      return { boxes, all };
    }

    // the tip under the mouse: RMS values (the instantaneous ones change all the time)
    pwui.tip = function (h) {
      const pw = app.pw;
      if (!pw) return '';
      if (h.kind === 'wire' || h.kind === 'wend') {
        const ps = pw.wireCur.get(h.wire.id) || [];
        return ps.length === 1 && !ps[0].loop ? 'I ' + fmt(ps[0].i, 'A') + ' ' + t('pw_rms') : '';
      }
      if (h.kind === 'comp') {
        const a = pw.el[h.comp.id];
        let s = `<b>${esc(name(h.comp))}</b>`;
        if (a) s += ` · V ${fmt(a.V, 'V')} · I ${fmt(a.I, 'A')}` + (C.meterKind(h.comp) || C.isSwitch(h.comp) ? '' : ' · ' + pqText(a));
        return s;
      }
      return '';
    };

    /* ---------- the palette, the kind of sheet ---------- */
    pwui.ORDER = ORDER;
    return pwui;
  }
  powerUI.PALETTE = PALETTE;
  powerUI.ORDER = ORDER;
  powerUI.NETS = NETS;
  powerUI.netOf = netOf;
  DCS.powerUI = powerUI;
  DCS.pwcalc = compute;
})(window);
