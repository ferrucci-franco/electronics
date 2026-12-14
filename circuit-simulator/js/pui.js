/* Electrotechnics sheet (circuit.kind === 'power'): its part of the interface.
 *
 * The engine is the analog one: the periodic steady state of the circuit (sim.js, always in steady state on
 * such a sheet). Here, from one period of that regime (power.js):
 *  - DCS.pwcalc(app): the RMS values and the powers of every element and of every wire, computed once per
 *    steady state (they do not change while the time runs: they are shown with the time running too);
 *  - the palette of the sheet, the network of the sheet (frequency and voltage: a short label over the circuit
 *    that opens a dialog), the cards of the panel (Element: V, I, φ, Z, P, Q, S, PF, cos φ and the two
 *    triangles; Results: the balance of the powers) and the Triangles tab, which takes the place of Thévenin:
 *    the triangles of the selection, of what a source feeds, or of what lies past A on the side of the arrow
 *    (a virtual wattmeter between a conductor A and a reference conductor B).
 * Built by ui.js: ui.pw = DCS.powerUI(app, ui, helpers). */
(function (root) {
  'use strict';
  const DCS = root.DCS, C = DCS.comp, U = DCS.units, P = DCS.power, N = DCS.netlist;

  // the items of the palette that belong to these sheets only (the resistor, the coil… come from the analog one)
  const PALETTE = ['acv', 'src3', 'load3', 'plate1', 'bank3', 'motor'].map(k => ({ type: k, key: k })).map(p => Object.assign(p, { pw: true }));
  // their order in the palette of the sheet
  const ORDER = ['acv', 'src3', 'resistor', 'inductor', 'capacitor', 'plate1', 'load3', 'bank3', 'motor', 'switch', 'button', 'diode', 'ammeter', 'voltmeter', 'ground'];
  // the networks offered: phase / line voltage, frequency
  const NETS = [{ V: 230, U: 400, f: 50 }, { V: 220, U: 380, f: 60 }, { V: 127, U: 220, f: 60 }];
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
      if (first) {
        v = series((r) => (r.el[c.id] ? r.el[c.id].v : 0));
        i = series((r) => (r.el[c.id] ? r.el[c.id].i : 0));
      } else if (wcs[0] && wcs[0].sw.has(c.id)) {
        // a closed switch: a piece of wire, 0 V, the current that the wire graph gives it
        v = new Float64Array(P.N_DEF);
        i = series((r, k) => { const p = wcs[k] && wcs[k].sw.get(c.id); return p ? p.i : 0; });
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
    const pw = { ver: ++ver, T: Tp, el, wireCur, wcs, tab, series, pq: (a) => pqText(a) };
    cache = { ss, net, circuit: app.circuit, pw };
    return pw;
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
    pwui.elementCard = function (pane, c) {
      const pw = app.pw;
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
      card.appendChild(quantities(a));
      extrasCard(card, c, a);
      if (a.src) card.appendChild(el('div', 'hint', t('pw_src_hint')));
      const tri = el('div', 'tri-row');
      if (a.S > 0) tri.appendChild(triBox(t('pw_tri_pow'), powerTriangle([{ P: a.P, Q: a.Q }], a)));
      if (a.Z && !a.src && c.type !== 'diode' && isFinite(a.Z.mag) && a.Z.mag < 1e9) tri.appendChild(triBox(t('pw_tri_imp'), impedanceTriangle([{ R: a.Z.R, X: a.Z.X }])));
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
      return chainSVG(vecs, { col: sc, lab: 'S ' + fmt(parts.length === 1 && tot.S != null && !(tot.D > 0) ? tot.S : S1, 'VA') }, 'φ ' + deg(Math.atan2(tot.Q, tot.P) * 180 / Math.PI));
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

    /* ---------- the Triangles tab ----------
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
        if (!a || C.meterKind(c)) continue;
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
      // (what lies past A delivers power: shown as what it delivers, generator convention, without impedance)
      if (a.P < -1e-9 * Math.max(a.S, 1e-12)) { a = P.analyze(v, i.map(x => -x)); a.src = true; }
      return { a, piece: pick.p, dir, nA, nB };
    }
    pwui.abArrow = function () {
      // for the drawing: where the arrow of A points
      const r = app.pw && app.thev && !app.thev.loadId ? ofAB() : null;
      if (!r || r.err) return null;
      const p = r.piece, d = r.dir;
      return { at: app.thev.a, dx: Math.sign(p.x2 - p.x1) * d, dy: Math.sign(p.y2 - p.y1) * d };
    };
    pwui.flipAB = function () { if (app.thev) { app.thev.dir = -(app.thev.dir || 1); app.powerPort(); app.ui.update(); app.requestRender(); } };

    function triCard(title, tri, extra) {
      const card = el('div', 'card');
      const top = el('div', 'ivhead');
      top.appendChild(el('div', 'hint', title));
      const pin = el('button', 'btn thev-pin', '📌');
      pin.type = 'button'; pin.title = H.plainText(t('thev_pin'));
      pin.addEventListener('click', () => { app.thevPinned = !app.thevPinned; ui.updateThevMon(); });
      top.appendChild(pin);
      card.appendChild(top);
      if (extra) card.appendChild(extra);
      card.appendChild(tri.kv);
      const row = el('div', 'tri-row');
      for (const b of tri.boxes) row.appendChild(b);
      if (row.childNodes.length) card.appendChild(row);
      return card;
    }
    // a three-phase block: the power triangle of each branch, after the total
    function phaseBoxes(a, boxes) {
      if (!a.three) return;
      for (const b of a.br) if (b.S > 0) boxes.push(triBox(t('pw_tri_pow') + ' · ' + esc(b.name.length === 3 ? b.name.slice(0, 2) + '–L' + b.name[2] : b.name), powerTriangle([{ P: b.P, Q: b.Q }], b)));
    }
    // what is shown: { title, kv, boxes } for the selection, a source, or A–B
    function current() {
      const pw = app.pw;
      if (!pw) return null;
      const th = app.thev;
      if (th && th.a && th.b && !th.loadId) {
        const r = ofAB();
        if (!r) return null;
        if (r.err) return { title: t('tri_AB'), err: t(r.err) };
        const a = r.a;
        const boxes = [];
        if (a.S > 0) boxes.push(triBox(t('pw_tri_pow'), powerTriangle([{ P: a.P, Q: a.Q }], a)));
        // (an impedance only for what absorbs: R ≥ 0)
        if (a.Z && !a.src) boxes.push(triBox(t('pw_tri_imp'), impedanceTriangle([{ R: a.Z.R, X: a.Z.X }])));
        return { title: t('tri_AB') + (a.src ? ' · ' + t('tri_ab_src') : ''), kv: quantities(a, a.src ? { Z: false } : {}), boxes, ab: true, a };
      }
      const cs = app.selectedComps().filter(c => c.type !== 'ground');
      if (!cs.length) return null;
      if (cs.length === 1 && pw.el[cs[0].id] && pw.el[cs[0].id].src) {
        const a = pw.el[cs[0].id];
        const boxes = [];
        if (a.S > 0) boxes.push(triBox(t('pw_tri_pow'), powerTriangle([{ P: a.P, Q: a.Q }], a)));
        phaseBoxes(a, boxes);
        return { title: t('tri_src', { name: esc(name(cs[0])) }), kv: quantities(a, { Z: false, phi: true }), boxes, a };
      }
      const sel = ofSelection(cs);
      if (!sel.parts.length) return null;
      const tot = { P: sel.P, Q: sel.Q, S: sel.S };
      const boxes = [];
      if (Math.hypot(sel.P, sel.Q) > 0) boxes.push(triBox(t('pw_tri_pow'), powerTriangle(sel.parts.length === 1 ? [{ P: sel.P, Q: sel.Q }] : sel.parts, sel.parts.length === 1 ? sel.parts[0].a : tot)));
      if (sel.Z) {
        const parts = sel.series ? sel.parts.filter(p => p.a.Z).map(p => ({ name: p.name, R: p.a.Z.R, X: p.a.Z.X })) : [{ R: sel.Z.Z.R, X: sel.Z.Z.X }];
        boxes.push(triBox(t('pw_tri_imp'), impedanceTriangle(parts)));
      }
      let kv;
      let a1 = null;
      if (sel.parts.length === 1) { a1 = sel.parts[0].a; kv = quantities(a1, a1.three ? { phi: false, Z: false } : {}); phaseBoxes(a1, boxes); }
      else {
        let h = kvRow(t('pw_P') + ' = ΣP', fmt(sel.P, 'W'), 'pa') + kvRow(t('pw_Q') + ' = ΣQ', fmt(sel.Q, 'var')) + kvRow('√(P² + Q²)', fmt(Math.hypot(sel.P, sel.Q), 'VA'));
        if (sel.Z) h += kvRow(t('pw_S') + ' = V·I', fmt(sel.Z.S, 'VA')) + kvRow('Z', fmt(sel.Z.Z.mag, 'Ω') + ' ∠' + deg(sel.Z.Z.ang)) + kvRow('cos φ', num(sel.Z.cosphi) + kindText(sel.Z));
        kv = el('dl', 'kv', h);
      }
      const names = sel.parts.map(p => esc(p.name));
      const title = t(sel.parts.length === 1 ? 'tri_one' : 'tri_sel', { names: names.slice(0, 5).join(', ') + (names.length > 5 ? '…' : '') }) + (sel.parts.length > 1 && !sel.Z ? ' · ' + t('tri_notdipole') : '');
      return { title, kv, boxes, a: a1 || { P: sel.P, Q: sel.Q, S: sel.Z ? sel.Z.S : Math.hypot(sel.P, sel.Q), cosphi: sel.Z ? sel.Z.cosphi : null, kind: sel.Z ? sel.Z.kind : '' } };
    }
    // (what the tab and the pinned window show depends on these only: drawn again when one of them changes)
    const showKey = () => [app.pw ? app.pw.ver : 0, [...app.sel].sort().join(','), app.thev ? JSON.stringify([app.thev.a, app.thev.b, app.thev.dir]) : '',
      DCS.i18n ? DCS.i18n.getLang() : '', app.settings.digits, U.isComma(), document.documentElement.className].join('|');
    pwui.has = () => !!(app.thev || app.selectedComps().some(c => c.type !== 'ground'));
    let triKey = null;
    pwui.triangles = function (pane, force) {
      const key = showKey();
      if (!force && key === triKey && pane.childNodes.length) return;
      triKey = key;
      pane.innerHTML = '';
      const intro = el('div', 'card');
      intro.appendChild(el('div', 'hint', t('tri_intro')));
      const row = el('div', 'btnrow');
      row.appendChild(H.button(t('tri_pickAB'), () => app.setTool('port'), 'primary'));
      if (app.thev) row.appendChild(H.button(t('thev_clear'), () => app.clearThevenin()));
      intro.appendChild(row);
      pane.appendChild(intro);
      if (!app.pw) { pane.appendChild(el('div', 'issue info', t('pw_none'))); return; }
      const cur = current();
      if (!cur) return;
      if (cur.err) { pane.appendChild(el('div', 'issue error', cur.err)); return; }
      let extra = null;
      if (cur.ab) {
        extra = el('div', 'btnrow');
        extra.appendChild(H.button('⇄ ' + t('tri_flip'), () => pwui.flipAB()));
        extra.appendChild(el('span', 'hint', t('tri_ab_hint')));
      }
      pane.appendChild(triCard(cur.title, cur, extra));
    };
    // the pinned window: the same triangles, small, over the circuit
    let monKey = null;
    pwui.monitor = function (title, body) {
      const key = showKey();
      if (key === monKey && body.childNodes.length) return;
      monKey = key;
      title.dataset.h = ''; body.dataset.h = ''; body.className = 'pwmon';
      const cur = app.pw ? current() : null;
      if (!cur) { title.innerHTML = t('tab_tri'); body.innerHTML = '—'; return; }
      title.innerHTML = cur.title;
      body.innerHTML = '';
      if (cur.err) { body.textContent = cur.err; return; }
      // (small: P, Q, S, cos φ and the power triangle)
      const a = cur.a;
      if (a) body.appendChild(el('dl', 'kv', kvRow('P', fmt(a.P, 'W'), a.src ? 'pg' : 'pa') + kvRow('Q', fmt(a.Q, 'var')) + kvRow('S', fmt(a.S, 'VA')) + (a.cosphi != null ? kvRow('cos φ', num(a.cosphi) + kindText(a)) : '')));
      if (cur.boxes[0]) { const row = el('div', 'tri-row'); row.appendChild(cur.boxes[0]); body.appendChild(row); }
    };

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
