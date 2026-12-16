/* The circuit of the editor simulated in time, when it has capacitors or inductors (the numerical work is in
 * transient.js; nothing of it is asked of the user: the time scale and the steps are chosen here).
 *
 * Two ways of looking at such a circuit (kept with it, circuit.sim.ss):
 *  - transient: the circuit lives from t = 0, from the initial voltages of the capacitors and currents of the
 *    inductors. The time runs (in slow motion: a page of the oscilloscope takes the same seconds on screen
 *    whatever its length), a switch thrown or a value changed acts at the instant shown, ⟲ starts again;
 *  - steady state: what the circuit settles to. With constant sources, the DC operating point (capacitors open,
 *    inductors shorted); with sources that vary, the periodic regime, found directly (no waiting for the
 *    transient to die out) and computed again at every change.
 *
 * What the rest of the app sees: at every instant an ordinary result of the solver (app.result), and for the
 * oscilloscope the solutions kept along the way (the page being drawn and the one before it). */
(function (root) {
  'use strict';
  const DCS = root.DCS;
  const C = DCS.comp, N = DCS.netlist, T = DCS.transient;
  const PAGE_S = 16;                       // a page of the oscilloscope: seconds on screen at speed × 1
  const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
  const nice = (x) => { if (!(x > 0)) return 0; const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m <= 1.0001 ? 1 : m <= 2.0001 ? 2 : m <= 5.0001 ? 5 : 10) * e; };

  /* The natural behaviour of a circuit around a state: time constants and oscillations, from the eigenvalues
   * of the circuit linearised there. { taus: [τ…] (s, slowest first), osc: [{ f, tau }…], span: a length of
   * time that shows it all (0: nothing to go by) } or null. */
  function natural(ckt, st, tempC, t) {
    let m = null;
    try { m = T.modes(ckt, st || T.initial(ckt), t || 0, { tempC }); } catch (e) { m = null; }
    if (!m) return null;
    let lmax = 0;
    for (const z of m.eig) lmax = Math.max(lmax, Math.hypot(z.re, z.im));
    const taus = [], osc = [];
    let span = 0, idle = 0;
    for (const z of m.eig) {
      const a = Math.hypot(z.re, z.im);
      // (a state that nothing drives back: a capacitor held only by the leakages, an ideal integrator)
      if (!(a > 1e-9 * lmax) || a < 1e-4) { idle++; continue; }
      if (z.im < 0) continue;
      const tau = z.re < 0 ? -1 / z.re : Infinity;
      if (Math.abs(z.im) > 1e-6 * Math.abs(z.re) && z.im > 0) {
        const f = z.im / (2 * Math.PI);
        // (tau < 0: an oscillation that grows)
        osc.push({ f, tau: z.re > 1e-6 * z.im ? -1 / z.re : tau });
        span = Math.max(span, Math.max(3 / f, Math.min(5 * tau, 8 / f)));
      } else if (tau < 1e4) { taus.push(tau); span = Math.max(span, 5 * tau); }
      else if (z.re > 0) { taus.push(-1 / z.re); span = Math.max(span, 5 / z.re); }   // (unstable: it runs away)
    }
    taus.sort((p, q) => Math.abs(q) - Math.abs(p));
    return { taus, osc, span: nice(span), idle, d0: m.d0, x0: m.x0, ids: m.ids };
  }

  function Sim(app) {
    const sim = {
      active: false,          // the circuit has a capacitor or an inductor
      span: 0.01, hmax: 2.5e-5,
      t0: 0,                  // start of the page of the oscilloscope
      tf: 0,                  // how far the transient has been computed
      st: null, rec: [], ghost: null,   // state at tf; solutions of the page [{ t, res, st }]; the page before
      ss: null,               // steady state: { dc, res } | { T, table } | { fail }
      err: null, stuck: false, note: null, ver: 0, ckt: null, ssBad: null, key: '',
      epoch: 0                // counts the fresh starts (t = 0 again, another time scale)
    };
    let sig = '', icSig = '', swSig = '', topoSig = '', spanKey = '', wasMode = '', natKey = '', natVal = null, preKey = '';
    const tempC = () => app.settings.tempC;
    const cfg = () => app.circuit.sim || {};
    // (an electrotechnics sheet is always looked at in steady state: RMS values and powers are those of the
    // periodic regime)
    const pw = () => !!(app.circuit && app.circuit.kind === 'power');
    sim.mode = () => (cfg().ss || pw() ? 'ss' : 'tr');
    sim.speed = () => { const v = +app.settings.simSpeed; return SPEEDS.includes(v) ? v : 1; };
    sim.SPEEDS = SPEEDS;
    // the length of time a page shows; without capacitors or inductors: two periods of the slowest source
    // (kept with the circuit: tz for the transient, tzs for the steady state)
    sim.zoomKey = () => (sim.active && sim.mode() === 'ss' ? 'tzs' : 'tz');
    sim.zoomOf = () => Math.max(-8, Math.min(14, cfg()[sim.zoomKey()] | 0));
    sim.viewSpan = function () {
      if (sim.active) return sim.span;
      let Ts = 0;
      for (const c of app.circuit.comps) if (C.varying(c)) Ts = Math.max(Ts, C.wavePeriod(c));
      return 2 * Ts * Math.pow(2, sim.zoomOf());
    };
    // seconds of the circuit per second on screen
    sim.rate = () => sim.viewSpan() / PAGE_S * sim.speed();
    // (is there something that moves with the time?)
    sim.runs = () => sim.active && !sim.stuck && (sim.mode() === 'tr' || !!(sim.ss && sim.ss.table));

    // (a contact worked by a clock is the same element open or closed)
    const sigOf = (net) => JSON.stringify([net.ckt.nodeCount, net.ckt.elements.map(el => (el.sw ? Object.assign({}, el, { type: 'SW' }) : el.at ? Object.assign({}, el, { V: 0, I: 0 }) : T.isDyn(el) ? Object.assign({}, el, { v0: 0, i0: 0 }) : el)),
      app.circuit.comps.filter(C.varying).map(c => c.props), tempC()]);
    const icOf = (net) => JSON.stringify(net.ckt.elements.filter(T.isDyn).map(el => [el.id, el.v0 || 0, el.i0 || 0]));
    // (the switches thrown by hand: those worked by a clock are part of the circuit)
    const hand = (c) => (C.isSwitch(c) || c.type === 'spdt') && !C.driven(c);
    const swOf = () => JSON.stringify(app.circuit.comps.filter(hand).map(c => [c.id, c.type === 'spdt' ? C.spdtPos(c) : C.isClosed(c)]));
    // (which element is between which nodes: when it changes, the solutions kept no longer read with this netlist)
    const topoOf = (net) => net.ckt.nodeCount + '|' + net.ckt.elements.map(el => el.id + ':' + (el.n || []).join('.')).join(',');

    function clear() {
      sim.st = null; sim.rec = []; sim.ghost = null; sim.ss = null; sim.err = null; sim.stuck = false; sim.note = null; sim.ckt = null;
      sig = icSig = swSig = topoSig = spanKey = wasMode = ''; natKey = ''; natVal = null; preKey = ''; sim.ssBad = null; sim.key = '';
    }
    // why this circuit has no steady state to show ('slow', 'noperiodic', 'drift', 'nocommon', 'nosol', 'dc'), when that
    // is known; null otherwise
    sim.ssWhy = () => (sim.active && sim.ssBad && sim.ssBad.key === sim.key ? sim.ssBad.why : null);
    sim.clear = clear;
    const push = (s) => {
      sim.rec.push(s);
      if (sim.rec.length > 60000) sim.rec = sim.rec.slice(20000);   // (a page of far too many steps: its start goes)
      sim.ver++;
    };

    /* ---------- the time scale ---------- */
    // the circuits obtained by throwing one switch (the time constants of a circuit whose switch is still open)
    function variants(net) {
      const out = [net.ckt];
      const sws = app.circuit.comps.filter(c => hand(c) || C.clocked(c)).slice(0, 5);
      const withProps = (sw, props) => N.build({ comps: app.circuit.comps.map(c => (c === sw ? Object.assign({}, c, { props: Object.assign({}, c.props, props) }) : c)), wires: app.circuit.wires, nodeNames: app.circuit.nodeNames }).ckt;
      for (const sw of sws) {
        try {
          // (a clock: the circuit with the switch held in its other state)
          if (C.clocked(sw)) out.push(withProps(sw, { hold: !C.clkOn(sw, 0) }));
          else if (sw.type === 'spdt') out.push(withProps(sw, { pos: sw.props.pos === 'b' ? 'a' : 'b' }));
          else if (sw.type === 'button') {
            const had = C.pressed.has(sw.id);
            if (had) C.pressed.delete(sw.id); else C.pressed.add(sw.id);
            try { out.push(N.build(app.circuit).ckt); } finally { if (had) C.pressed.add(sw.id); else C.pressed.delete(sw.id); }
          } else {
            const comps = app.circuit.comps.map(c => (c === sw ? Object.assign({}, c, { props: Object.assign({}, c.props, { closed: !c.props.closed }) }) : c));
            out.push(N.build({ comps, wires: app.circuit.wires, nodeNames: app.circuit.nodeNames }).ckt);
          }
        } catch (e) { /* (that variant has no netlist) */ }
      }
      return out;
    }
    function timeScale(net, key) {
      key += '|' + sim.mode() + '|' + sim.zoomOf();
      if (key === spanKey) return;
      spanKey = key;
      const ckt = net.ckt;
      const Ts = ckt.elements.filter(el => el.at && el.T > 0).map(el => el.T);
      const Tslow = Ts.length ? Math.max(...Ts) : 0, Tfast = Ts.length ? Math.min(...Ts) : 0;
      let span = 0;
      if (Tslow) {
        // sources that vary: two periods of the slowest (in steady state, of the period of them all)
        const Tc = sim.mode() === 'ss' ? T.periodOf(ckt) : 0;
        span = 2 * (Tc > 0 ? Tc : Tslow);
      } else {
        // constant sources: about five times the slowest time constant, with the switches as they are or thrown
        let rate = 0;
        for (const v of variants(net)) {
          const nat = natural(v, T.initial(v), tempC());
          if (!nat) continue;
          span = Math.max(span, nat.span);
          // (nothing that decays or oscillates: the time a state takes to change by a few volts, a few mA)
          if (!nat.span && nat.d0) nat.d0.forEach((d, j) => { const cap = /^C/.test(v.elements.find(el => el.id === nat.ids[j]).type); const ref = Math.max(Math.abs(nat.x0[j]), cap ? 5 : 0.01); if (Math.abs(d) > 0) rate = Math.max(rate, Math.abs(d) / ref); });
        }
        if (!span && rate > 0) span = nice(2 / rate);
        if (!span) span = 0.01;
      }
      // (zoomed out: not beyond some hundreds of periods of the fastest source, each of which takes its steps)
      const base = span;
      span *= Math.pow(2, sim.zoomOf());
      if (Tfast && span > base) span = Math.max(base, Math.min(span, nice(600 * Tfast)));
      let h = span / 400;
      if (Tfast) h = Math.min(h, Tfast / 50);
      sim.hmax = Tfast ? h : Math.max(h, span / 20000);
      if (span !== sim.span) {
        sim.span = span; sim.ghost = null; sim.epoch++;
        // (the page keeps its start; the instant shown stays inside it)
        if (C.wave.t >= sim.t0 + span) sim.t0 += Math.floor((C.wave.t - sim.t0) / span) * span;
        sim.ver++;
      }
    }

    /* ---------- transient ---------- */
    function restart(ckt) {
      sim.st = T.initial(ckt); sim.tf = 0; sim.t0 = 0; sim.rec = []; sim.ghost = null; sim.err = null; sim.stuck = false; sim.note = null;
      C.wave.t = 0;
      sim.ver++; sim.epoch++;
    }
    // back to the instant shown (the circuit is changed while an earlier instant of the page is looked at)
    function truncate(t) {
      const rec = sim.rec;
      let k = rec.length - 1;
      while (k > 0 && rec[k].t > t) k--;
      if (k < 0) return;
      rec.length = k + 1;
      sim.st = rec[k].st; sim.tf = rec[k].t; C.wave.t = sim.tf;
      sim.err = null;
      sim.ver++;
    }
    function settleNow(ckt, anchor) {
      sim.err = null; sim.stuck = false;
      const before = sim.st;
      const r = T.settle(ckt, sim.st, sim.tf, sim.hmax * T.HS, { tempC: tempC(), budget: 400 });
      if (!r.ok) { sim.err = r.res; sim.stuck = true; return; }
      // what jumped: the voltage of a capacitor, the current of an inductor (a switch that leaves it no way)
      // (at t = 0 too: initial conditions that cannot hold together. Nothing gives the size of things yet, so
      // the same instant is taken again with a much shorter time: what jumps is there all the same, what only
      // starts to move has moved that much less)
      const jumps = [];
      let fine = null;
      if (!before.sc) { try { const r2 = T.settle(ckt, before, sim.tf, sim.hmax * T.HS / 32, { tempC: tempC(), budget: 400 }); fine = r2.ok ? r2.st : null; } catch (e) { fine = null; } }
      for (const el of ckt.elements) {
        if (!T.isDyn(el) || !before.x[el.id]) continue;
        const k = el.type === 'C' ? 'v' : 'i', a = before.x[el.id][k], b = r.st.x[el.id][k];
        if (!before.sc) {
          if (!fine || !fine.x[el.id]) continue;
          const b2 = fine.x[el.id][k];
          if (Math.abs(b - a) > 0.02 * Math.max(Math.abs(a), Math.abs(b), el.type === 'C' ? 1e-3 : 1e-6) && Math.abs(b2 - a) > 0.5 * Math.abs(b - a)) jumps.push({ id: el.id, kind: el.type, from: a, to: b });
          continue;
        }
        const sc = Math.max(before.sc.x[el.id] || 0, Math.abs(a), el.type === 'C' ? 1e-3 : 1e-6);
        if (Math.abs(b - a) > 0.02 * sc) jumps.push({ id: el.id, kind: el.type, from: a, to: b });
      }
      sim.note = jumps.length ? { t: sim.tf, jumps } : null;
      if (anchor && sim.rec.length > 1) { sim.ghost = { t0: sim.t0, rec: sim.rec }; sim.rec = []; sim.t0 = sim.tf; }
      else if (anchor) { sim.rec = []; sim.t0 = sim.tf; }
      // (the solution is the one a negligible time later: it is kept at that instant)
      sim.st = r.st;
      sim.tf += r.dt;
      push({ t: sim.tf, res: r.res, st: r.st, net: sim.net });
    }
    function turnPage() {
      if (!(C.wave.t >= sim.t0 + sim.span * (1 + 1e-9))) return;
      const nt0 = sim.t0 + Math.floor((C.wave.t - sim.t0) / sim.span + 1e-9) * sim.span, p0 = nt0 - sim.span;
      const rec = sim.rec;
      let i = rec.findIndex(s => s.t >= nt0);
      if (i < 0) i = rec.length;
      let g = rec.findIndex(s => s.t >= p0);
      if (g < 0) g = rec.length;
      sim.ghost = { t0: p0, rec: rec.slice(Math.max(0, g - 1), Math.min(rec.length, i + 1)) };
      sim.rec = rec.slice(Math.max(0, i - 1));
      sim.t0 = nt0;
      sim.ver++;
    }
    // the transient brought up to the instant shown (as far as a frame allows), and the solution there
    function seekTransient() {
      if (sim.stuck) return sim.err;
      if (C.wave.t < sim.t0) C.wave.t = sim.t0;
      if (C.wave.t > sim.tf) {
        if (!sim.err) {
          let r;
          try {
            r = T.advance(sim.ckt, sim.st, sim.tf, C.wave.t, { hmax: sim.hmax, tempC: tempC(), until: Date.now() + 14, maxSteps: 4000, onStep: (t, res, st, ev, pre) => push({ t, res, st, net: sim.net }) });
          } catch (e) { console.error(e); r = { ok: false, st: sim.st, t: sim.tf, issues: [{ level: 'error', code: 'noconv', ids: [] }] }; }
          sim.st = r.st; sim.tf = r.t;
          if (!r.ok) sim.err = { ok: false, issues: r.issues || [], t: r.t };
        }
        if (C.wave.t > sim.tf) C.wave.t = sim.tf;
      }
      turnPage();
      return lookup(sim.rec, C.wave.t, sim.tf);
    }
    function lookup(rec, t, tf) {
      if (!rec.length) return null;
      let k = rec.length - 1;
      if (t < tf) {
        let a = 0, b = rec.length - 1;
        while (a < b) { const m = (a + b + 1) >> 1; if (rec[m].t <= t) a = m; else b = m - 1; }
        k = a;
      }
      return rec[k].res;
    }

    /* ---------- steady state ---------- */
    // (electrotechnics: the solutions of the slightly lossy circuit put back in the terms of the circuit drawn —
    // see power.js, damp: the voltage of an inductor includes that of its series resistance)
    function undamp(res, n0) {
      if (!res || !res.el) return res;
      for (const id in res.el) {
        if (id[0] !== '~') continue;
        if (id.startsWith('~rs:')) { const L = res.el[id.slice(4)]; if (L) L.v += res.el[id].v; }
        delete res.el[id];
      }
      if (res.v && res.v.length > n0) res.v.length = n0;
      return res;
    }
    function steadyCalc(net, live, key) {
      if (sim.ss && sim.ss.key === key && (sim.ss.full || live)) return;
      let ckt = net.ckt;
      const Tc = T.periodOf(ckt);
      const power = pw() && Tc > 0;
      if (power) ckt = DCS.power.damp(ckt, 1 / Tc);
      let ss;
      if (Tc === null) {
        // (independent parts of the circuit: each its own operating point, or none — see T.parts)
        const d = T.dcParts(ckt, 0, { tempC: tempC(), prevStates: sim.ss && sim.ss.dc && sim.ss.res.ok ? sim.ss.res.states : app.prevStates });
        ss = { dc: true, res: d.res, st: d.ok ? d.st : null, failed: d.failed || null };
      } else if (Tc === 0) ss = { fail: 'nocommon' };
      else {
        // (from the steady state before the change, when there is one: a value dragged moves it little)
        const guess = sim.ss && sim.ss.st && sim.ss.T ? sim.ss.st : null;
        let r;
        // (electrotechnics: a finer grid, the period is resampled for the RMS values and the harmonics)
        const hm = Tc / (power ? (live ? 128 : 256) : (live ? 100 : 200));
        // (the time allowed: an electrotechnics sheet has finer periods and loads with bridges of diodes (a star of
        // LED lamps without its neutral takes a couple of seconds on a fast computer): more than an analog one)
        const budget = live ? 90 : power ? 9000 : 3000;
        try { r = T.steadyParts(ckt, Tc, { tempC: tempC(), guess, table: true, hmax: hm, until: Date.now() + budget }); }
        catch (e) { console.error(e); r = { ok: false, reason: 'nosol' }; }
        if (!r.ok && guess) {
          try { r = T.steadyParts(ckt, Tc, { tempC: tempC(), table: true, hmax: hm, until: Date.now() + budget }); } catch (e) { r = { ok: false, reason: 'nosol' }; }
        }
        if (power) { for (const e of r.table || []) undamp(e.res, net.ckt.nodeCount); if (r.res) undamp(r.res, net.ckt.nodeCount); }
        // (failed: the independent parts that have none, shown without values)
        if (r.ok) ss = { T: Tc, table: r.table, st: r.st, failed: r.failed && r.failed.length ? r.failed : null };
        else if (live && sim.ss && sim.ss.table) { sim.ss.full = false; return; }   // (kept while the value is dragged)
        else ss = { fail: r.reason || 'nosol', res: r.res };
      }
      ss.key = key; ss.full = !live;
      sim.ss = ss; sim.ver++;
    }
    function seekSteady() {
      const ss = sim.ss;
      if (!ss) return null;
      if (ss.dc) return ss.res;
      if (ss.fail) return ss.res && ss.res.ok === false && ss.res.issues && ss.res.issues.some(i => i.level === 'error') ? ss.res : { ok: false, issues: [{ level: 'error', code: 'nosteady', ids: [] }] };
      const tt = ((C.wave.t % ss.T) + ss.T) % ss.T;
      return lookup(ss.table, tt, Infinity);
    }

    /* ---------- the circuit changed (or may have): the simulation follows. Returns the solution to show, or
     * null when the circuit has no capacitor and no inductor (the DC solver does it all) ---------- */
    sim.sync = function (net, live) {
      const ckt = net.ckt;
      // (an electrotechnics sheet: a periodic regime as soon as a source varies, even with resistors only)
      sim.active = ckt.elements.some(T.isDyn) || (pw() && ckt.elements.some(el => el.at && el.T > 0));
      if (!sim.active) { if (sim.st || sim.ss) clear(); return null; }
      sim.ckt = ckt; sim.net = net;
      const mode = sim.mode();
      const s2 = sigOf(net), ic2 = icOf(net), sw2 = swOf(), tp2 = topoOf(net);
      const changed = s2 !== sig, icChanged = ic2 !== icSig, swChanged = sw2 !== swSig || tp2 !== topoSig;
      if (!live || !spanKey) timeScale(net, s2);
      const key = s2 + ic2;
      sim.key = key;
      if (mode === 'ss') {
        sig = s2; icSig = ic2; swSig = sw2; topoSig = tp2; wasMode = mode;
        sim.st = null; sim.rec = []; sim.ghost = null; sim.err = null; sim.stuck = false; sim.note = null;
        steadyCalc(net, live, key);
        // (worked out in full: this circuit has a steady state, or has none and why)
        const ss = sim.ss;
        if (ss && ss.full && ss.key === key) {
          const why = ss.fail ? ss.fail : ss.dc && !(ss.res && ss.res.ok) ? 'dc' : null;
          sim.ssBad = why ? { key, why } : null;
        }
        return seekSteady();
      }
      // what is known at once, without working the steady state out: sources with no common period, constant
      // sources and no DC operating point
      if (!live && preKey !== key) {
        preKey = key;
        let why = null;
        try {
          const Tc = T.periodOf(ckt);
          if (Tc === 0) why = 'nocommon';
          else if (Tc === null && !T.dcParts(ckt, 0, { tempC: tempC(), prevStates: app.prevStates }).ok) why = 'dc';
        } catch (e) { why = null; }
        if (why || !(sim.ssBad && sim.ssBad.key === key)) sim.ssBad = why ? { key, why } : null;
      }
      sim.ss = null;
      if (!sim.st || icChanged || wasMode !== 'tr') { restart(ckt); settleNow(ckt, true); }
      else if (changed) {
        if (C.wave.t < sim.tf) truncate(C.wave.t);
        sim.st = T.adopt(ckt, sim.st);
        settleNow(ckt, swChanged);   // (a switch thrown: the page of the oscilloscope starts there)
      }
      sig = s2; icSig = ic2; swSig = sw2; topoSig = tp2; wasMode = mode;
      return seekTransient();
    };
    // the time moves on by dt seconds of the screen (unless a finger holds it on the time plot)
    sim.tick = function (dt) {
      if (!sim.active) return null;
      if (!C.wave.scrub) C.wave.t += dt * sim.rate();
      return sim.mode() === 'ss' ? seekSteady() : seekTransient();
    };
    // from t = 0 again (steady state: computed afresh)
    sim.reset = function () { sim.st = null; sim.ss = null; sim.ghost = null; sim.rec = []; C.wave.t = 0; };
    // the solution at another instant (the plots that look over a period), without moving anything
    sim.at = function (t) {
      if (sim.mode() === 'ss') { const ss = sim.ss; if (!ss || !ss.table) return ss && ss.dc ? ss.res : null; const tt = ((t % ss.T) + ss.T) % ss.T; return lookup(ss.table, tt, Infinity); }
      return lookup(sim.rec, t, sim.tf);
    };
    // instants that cover what has been simulated (a period, or the page so far)
    sim.times = function (n) {
      const src = sim.mode() === 'ss' ? (sim.ss && sim.ss.table) || [] : sim.rec;
      const out = [], step = Math.max(1, Math.ceil(src.length / (n || 60)));
      for (let k = 0; k < src.length; k += step) out.push(src[k].t);
      return out;
    };

    /* ---------- for the oscilloscope: the curves of the page. pick(res) → the values of the curves, zid: the
     * component whose state is noted. { t0, span, ts, ys, zs, imps, ghost: { ts, ys } | null } ----------
     * imps: the impulses of the page (pickImp(imp, net) → the area of the impulse of each curve, 0 for none):
     * [{ t, a: [areas], base: [the value of each curve just before it] }] */
    // (key: what the curves are — the values already worked out are kept while it stays the same, and only the
    // solutions added since are read: a page can hold tens of thousands of them)
    const memo = {};
    let tile = null;
    sim.series = function (m, pick, zid, key, pickImp) {
      const span = sim.span;
      key = (key == null ? Math.random() : key) + '|' + m + '|' + (zid || '');
      const make = (slot, list, t0, pre) => {
        const n = list.length;
        let c = memo[slot];
        if (!c || c.list !== list || c.key !== key || c.t0 !== t0 || c.n > n || (c.n && list[c.n - 1] !== c.last)) c = memo[slot] = { list, key, t0, n: 0, cap: 0, last: null, ts: null, ys: [], zs: [], imps: [] };
        if (n > c.cap) {
          const cap = Math.max(256, Math.ceil(n * 1.5)), grow = (a) => { const b = new Float64Array(cap); if (a) b.set(a.subarray(0, c.n)); return b; };
          c.ts = grow(c.ts);
          for (let j = 0; j < m; j++) c.ys[j] = grow(c.ys[j]);
          c.cap = cap;
        }
        for (let k = c.n; k < n; k++) {
          const s = list[k];
          c.ts[k] = s.t - t0;
          const v = s.res && s.res.ok ? pick(s.res, s.net) : null;
          for (let j = 0; j < m; j++) c.ys[j][k] = v ? v[j] : NaN;
          c.zs[k] = zid && s.res && s.res.el && s.res.el[zid] ? s.res.el[zid].state || null : null;
          if (!pickImp || !v || !s.res.imp) continue;
          // (the same instant twice, the end of a period and the start of the next: once)
          const lastI = c.imps[c.imps.length - 1];
          if (lastI && Math.abs(lastI.t - c.ts[k]) <= 1e-9 * span) continue;
          let a = null;
          try { a = pickImp(s.res.imp, s.net); } catch (e) { a = null; }
          if (!a || !a.some(x => x)) continue;
          // (the value before it: the solution just before; at the start of the page, the one given)
          let b = null;
          if (!k && pre && pre.res && pre.res.ok) { try { b = pick(pre.res, pre.net); } catch (e) { b = null; } }
          c.imps.push({ t: c.ts[k], a, base: a.map((_, j) => (k ? c.ys[j][k - 1] : b && isFinite(b[j]) ? b[j] : c.ys[j][k])) });
        }
        c.zs.length = n; c.n = n; c.last = n ? list[n - 1] : null;
        return { ts: c.ts.subarray(0, n), ys: c.ys.map(y => y.subarray(0, n)), zs: c.zs, imps: c.imps };
      };
      if (sim.mode() === 'ss') {
        const ss = sim.ss, t0 = Math.floor(C.wave.t / span + 1e-9) * span;
        if (!ss || ss.fail || (ss.dc && !ss.res.ok)) return null;
        // (the period repeated over the page: the same list as long as the page is the same)
        if (!tile || tile.ss !== ss || tile.t0 !== t0 || tile.span !== span || tile.net !== sim.net) {
          let list;
          if (ss.dc) list = [{ t: t0, res: ss.res, net: sim.net }, { t: t0 + span, res: ss.res, net: sim.net }];
          else {
            list = [];
            const eps = 1e-9 * span;
            for (let p = Math.floor(t0 / ss.T + 1e-9); p * ss.T < t0 + span - eps; p++) {
              for (const s of ss.table) { const t = p * ss.T + s.t; if (t >= t0 - eps && t <= t0 + span + eps) list.push({ t, res: s.res, net: sim.net }); }
            }
          }
          tile = { ss, t0, span, net: sim.net, list };
        }
        // (before the first instant of the page: the end of the period, before its jump)
        let pre = null;
        if (!ss.dc && ss.table.length > 1) { const tb = ss.table, e = tb[tb.length - 1]; pre = { res: (e.res && e.res.imp ? tb[tb.length - 2] : e).res, net: sim.net }; }
        return Object.assign(make('ss', tile.list, t0, pre), { t0, span, ghost: null });
      }
      const gr = sim.ghost && sim.ghost.rec.length ? sim.ghost.rec[sim.ghost.rec.length - 1] : null;
      const out = Object.assign(make('rec', sim.rec, sim.t0, gr && gr !== sim.rec[0] ? gr : null), { t0: sim.t0, span, ghost: null });
      if (sim.ghost && sim.ghost.rec.length > 1) out.ghost = make('ghost', sim.ghost.rec, sim.ghost.t0);
      return out;
    };

    /* ---------- for the panel: the time constants of the circuit as it is now ---------- */
    sim.natural = function () {
      if (!sim.active || !sim.ckt) return null;
      const st = sim.mode() === 'ss' ? (sim.ss && sim.ss.st) || null : sim.st;
      // (with a switch worked by a clock: as it is at this instant)
      const now = C.wave.t, clk = sim.ckt.elements.filter(el => el.sw).map(el => el.at(now)).join('');
      const key = sig + '|' + (st && st.eff ? JSON.stringify(st.eff) : '') + '|' + clk;
      if (key !== natKey) { natKey = key; natVal = natural(sim.ckt, st, tempC(), now); }
      return natVal;
    };
    return sim;
  }

  DCS.sim = { create: Sim, natural, nice, PAGE_S, SPEEDS };
})(window);
