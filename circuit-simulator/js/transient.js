/* Time-domain simulation: circuits with capacitors and inductors.
 *
 * The netlist is the solver's (solver.js), with the elements that store energy:
 *   { type:'C', id, n:[a,b], C, v0 }   capacitor, v0: its voltage at t = 0 (default 0)
 *   { type:'L', id, n:[a,b], L, i0 }   inductor, i0: its current at t = 0, from a to b (default 0)
 * and sources that vary: a V or I element with at(t) (its value at the instant t), and optionally T (its period)
 * and edges (the fractions of the period where the wave jumps or bends, e.g. [0, 0.5] for a square wave).
 *
 * Each time step is one solution of the DC solver, with every capacitor and inductor replaced by its companion
 * model (a conductance and a current source; a resistance and a voltage source): the piecewise-linear devices
 * (diodes, transistors, saturating op-amps…) keep their search of a consistent set of states, at every step.
 * Nothing of this is seen by the user: the step is chosen here.
 *
 *  - TR-BDF2 (each step: the trapezoidal rule up to an intermediate instant, then second-order backward
 *    differences): second order, with next to no numerical damping at the steps in use (an LC circuit keeps
 *    oscillating) and none of the ringing of the trapezoidal rule alone: the currents of the capacitors and the
 *    voltages of the inductors of every step come from the states, not from those of the step before. The step
 *    follows the local error (estimated from the slopes at the three instants of the step).
 *  - Steps end exactly on the edges of the sources (a square wave). A change of state of a device inside a step
 *    (a diode that stops conducting) is located by shortening the step.
 *  - After every discontinuity (an edge, a change of state, a change made by the user) the circuit is solved
 *    again at the same instant with the states held (two backward-Euler steps of negligible length: the first
 *    one takes the jump, the second one gives consistent currents in the capacitors and voltages across the
 *    inductors).
 *  - Periodic steady state: the state at the start of a period that comes back after one period, found by
 *    Newton's method on the period map (shooting), with the map differentiated on a frozen time grid; simulating
 *    period after period is the fallback.
 *
 * The state of a simulation (st), kept by element id so that it survives a change of the circuit:
 *   { x: { id: { v, i } }, states: {...}, v: [...], h, sc }
 *   x: voltage and current of every capacitor and inductor (the capacitor's v and the inductor's i are the
 *   states proper, the other value gives their slope); states, v: the states of the devices and
 *   the node voltages of the last solution (starting point of the next one); h: the step in use; sc: scales. */
(function (root) {
  'use strict';
  const S = root.DCS && root.DCS.solver ? root.DCS.solver : require('./solver.js');

  const isDyn = (el) => el.type === 'C' || el.type === 'L';
  const dynOf = (ckt) => ckt.elements.filter(isDyn);
  const TOL = 5e-5;          // allowed local error of a step, relative to the size of the state
  const HS = 1e-3;           // the "same instant" steps: this fraction of the largest step (their time is counted)

  function initial(ckt) {
    const x = {};
    for (const el of ckt.elements) {
      if (el.type === 'C') x[el.id] = { v: +el.v0 || 0, i: 0 };
      else if (el.type === 'L') x[el.id] = { v: 0, i: +el.i0 || 0 };
    }
    return { x, states: {}, v: null, h: 0, sc: null };
  }
  // the state completed for a circuit that changed: new elements start from their initial value
  function adopt(ckt, st) {
    const x = {};
    for (const el of ckt.elements) {
      if (!isDyn(el)) continue;
      const p = st && st.x && st.x[el.id];
      x[el.id] = p ? { v: p.v, i: p.i } : el.type === 'C' ? { v: +el.v0 || 0, i: 0 } : { v: 0, i: +el.i0 || 0 };
    }
    return { x, states: (st && st.states) || {}, eff: (st && st.eff) || null, v: (st && st.v) || null, h: (st && st.h) || 0, sc: (st && st.sc) || null };
  }

  function setSources(ckt, t) {
    // (el.sw: a contact worked by a clock, a short circuit or an open circuit by the instant)
    for (const el of ckt.elements) if (el.at) { if (el.sw) el.type = el.at(t) ? 'AM' : 'VM'; else if (el.type === 'V') el.V = el.at(t); else if (el.type === 'I') el.I = el.at(t); }
  }
  function clearStep(ckt) { for (const el of ckt.elements) if (el.tr) delete el.tr; }

  /* One solution of the circuit a step later. From the state st, the sources taken at the instant ts.
   * mode: BE (backward Euler over h), TR (trapezoidal rule over h), or BDF (second-order backward differences:
   * the second half of a TR-BDF2 step of total length h, st being the state at the intermediate instant and st0
   * the state at the start). Returns { ok, res, st } (st: the new state). */
  const BE = 0, TR = 1, BDF = 2;
  const GAM = 2 - Math.SQRT2;                       // the intermediate instant of TR-BDF2: t + GAM·h
  const B1 = 1 / (GAM * (2 - GAM)), B0 = (1 - GAM) * (1 - GAM) / (GAM * (2 - GAM)), BH = (1 - GAM) / (2 - GAM);
  function step(ckt, st, ts, h, mode, opts, st0) {
    for (const el of ckt.elements) {
      if (el.type === 'C') {
        const s = st.x[el.id];
        if (mode === BDF) { const g = el.C / (BH * h); el.tr = { g, j: -g * (B1 * s.v - B0 * st0.x[el.id].v) }; }
        else { const g = (mode === TR ? 2 : 1) * el.C / h; el.tr = { g, j: -g * s.v - (mode === TR ? s.i : 0) }; }
      } else if (el.type === 'L') {
        const s = st.x[el.id];
        if (mode === BDF) { const r = el.L / (BH * h); el.tr = { r, e: -r * (B1 * s.i - B0 * st0.x[el.id].i) }; }
        else { const r = (mode === TR ? 2 : 1) * el.L / h; el.tr = { r, e: -r * s.i - (mode === TR ? s.v : 0) }; }
      }
    }
    setSources(ckt, ts);
    const so = { prevStates: st.states, prevV: st.v && st.v.length === ckt.nodeCount ? st.v : null, tempC: opts && opts.tempC, budget: (opts && opts.budget) || 120, huge: 1e12, raw: true, itol: ckt.itol };
    let res;
    try {
      res = S.solve(ckt, so);
      // a junction found conducting that carries nothing is as good as open (a rectifier whose source floats
      // while no diode conducts): the solution with it open is the one kept, so that such a part of the
      // circuit is held by the leakages and not by whichever junction the search tried first
      if (res.ok) {
        let alt = null;
        for (const id in res.states) { const r = res.el[id]; if (r.state !== undefined && r.state !== res.states[id] && r.state === 'off') (alt = alt || Object.assign({}, st.states, res.states))[id] = 'off'; }
        if (alt) {
          const r2 = S.solve(ckt, Object.assign({}, so, { prevStates: alt, prevV: res.v }));
          if (r2.ok) { let same = true; for (const id in alt) if (r2.states[id] !== undefined && r2.states[id] !== alt[id]) { same = false; break; } if (same) res = r2; }
        }
      }
    } finally { clearStep(ckt); }
    if (!res.ok) return { ok: false, res };
    const x = {};
    for (const el of ckt.elements) if (isDyn(el)) { const r = res.el[el.id]; x[el.id] = { v: r.v, i: r.i }; }
    const vraw = res.v.slice();
    S.tidy(res);                // (the states keep every digit; what is shown loses the numerical dust)
    // eff: the states as they count for the events (a conducting junction with no current is open)
    const eff = {};
    for (const id in res.states) { const r = res.el[id]; eff[id] = r.state === 'off' ? 'off' : res.states[id]; }
    return { ok: true, res, st: { x, states: Object.assign({}, st.states, res.states), eff, v: vraw, h: st.h, sc: st.sc } };
  }
  const changed = (a, b) => { if (!a || !b) return false; for (const id in b) if (a[id] !== undefined && a[id] !== b[id]) return true; return false; };

  /* The circuit at the instant t with its states held: what every voltage and current is right now (after a
   * jump of a source, a switch thrown, a value changed, or at t = 0). hs: the negligible length of the steps.
   * The result carries dt: the (negligible) time that went by, to be added to t by whoever goes on from there. */
  function settle(ckt, st, t, hs, opts) {
    let a = step(ckt, st, t + hs, hs, BE, opts);
    if (!a.ok) return a;
    a.dt = hs;
    const taken = [a.res];
    // (the sources move on from one to the next: a capacitor held by a source gets its current C·dv/dt; again
    // while a device changes its state)
    for (let k = 2; k <= 5; k++) {
      const b = step(ckt, a.st, t + k * hs, hs, BE, opts);
      if (!b.ok) break;
      b.dt = k * hs;
      taken.push(b.res);
      const more = changed(a.st.eff, b.st.eff);
      a = b;
      if (!more) break;
    }
    const imp = impulses(ckt, st, a.st, taken, hs, a.dt);
    if (imp) a.res.imp = imp;
    scales(ckt, a.st, a.res);
    return a;
  }

  /* The impulses of an instant (Dirac): a current forced through an inductor that jumps (a square current
   * source, a switch that opens) asks for a voltage v = L·di/dt that is infinite for no time, of area L·Δi;
   * a voltage forced across a capacitor that jumps asks for a current of area C·Δv. The steps of negligible
   * length taken at that instant carry them: the first one is A/hs high, so the area A of every voltage and
   * current of the circuit is the sum of (value − value once settled)·hs, whatever hs.
   * Returns null when no state jumped; else an object read as a solution (v: nodes, el: { id: { v, i, tc } }),
   * its values being areas: V·s for the voltages, A·s for the currents (0 where there is no impulse). */
  function impulses(ckt, st, st1, taken, hs, dt) {
    // (mv, mi: the largest area there can be: a voltage impulse comes from the flux L·Δi of an inductor whose
    // current jumps, a current impulse from the charge C·Δv of a capacitor whose voltage jumps)
    let mv = 0, mi = 0;
    for (const el of ckt.elements) {
      if (!isDyn(el) || !st.x[el.id] || !st1.x[el.id]) continue;
      const cap = el.type === 'C', k = cap ? 'v' : 'i';
      const x0 = st.x[el.id][k], x1 = st1.x[el.id][k], d = Math.abs(x1 - x0);
      const sc = Math.max((st.sc && st.sc.x[el.id]) || 0, Math.abs(x0), Math.abs(x1), cap ? 1e-6 : 1e-9);
      // (what it moves by in that time anyway, at its slope once settled, is no jump)
      const slope = Math.abs(cap ? st1.x[el.id].i / el.C : st1.x[el.id].v / el.L);
      if (!(d > 1e-4 * sc && d > 20 * slope * dt)) continue;
      if (cap) mi = Math.max(mi, el.C * d); else mv = Math.max(mv, el.L * d);
    }
    if (!mv && !mi) return null;
    const last = taken[taken.length - 1];
    const out = { ok: true, imp: true, v: new Array(last.v.length).fill(0), el: {}, states: last.states || {} };
    for (const id in last.el) {
      const f = last.el[id], o = {};
      for (const key of ['v', 'i']) {
        if (typeof f[key] !== 'number') continue;
        let s = 0;
        for (const r of taken) { const q = r.el[id]; if (q && typeof q[key] === 'number') s += (q[key] - f[key]) * hs; }
        o[key] = isFinite(s) ? s : 0;
      }
      if (Array.isArray(f.tc)) o.tc = f.tc.map((x, j) => { let s = 0; for (const r of taken) { const q = r.el[id]; if (q && q.tc) s += (q.tc[j] - x) * hs; } return isFinite(s) ? s : 0; });
      o.p = 0;
      out.el[id] = o;
    }
    for (let n = 1; n < out.v.length; n++) { let s = 0; for (const r of taken) s += (r.v[n] - last.v[n]) * hs; out.v[n] = isFinite(s) ? s : 0; }
    // (what is left of an ordinary step, or of the arithmetic, next to a true impulse, is nothing)
    const keep = (x, m) => (m > 0 && Math.abs(x) > 1e-2 * m ? x : 0);
    for (const id in out.el) {
      const o = out.el[id];
      if (o.v !== undefined) o.v = keep(o.v, mv);
      if (o.i !== undefined) o.i = keep(o.i, mi);
      if (o.tc) o.tc = o.tc.map(x => keep(x, mi));
    }
    for (let n = 1; n < out.v.length; n++) out.v[n] = keep(out.v[n], mv);
    // (none left: an inductor that jumps with no voltage to show for it, a current that finds another way)
    let some = false;
    for (const id in out.el) if (out.el[id].v || out.el[id].i) some = true;
    if (!some) return null;
    return out;
  }

  // the next instant after t where a source jumps or bends
  function nextBreak(ckt, t) {
    let tb = Infinity;
    for (const el of ckt.elements) {
      if (!el.at || !(el.T > 0) || !el.edges) continue;
      for (const e of el.edges) {
        let k = Math.floor(t / el.T - e + 1e-9) + 1;
        let x = (k + e) * el.T;
        if (x - t < 1e-9 * el.T) x += el.T;
        if (x < tb) tb = x;
      }
    }
    return tb;
  }

  // scales of the states (for the step control): the largest values seen
  function scales(ckt, st, res) {
    const sc = st.sc || { x: {}, vg: 1e-3, ig: 1e-6 };
    for (const el of ckt.elements) {
      if (!isDyn(el)) continue;
      const s = st.x[el.id], a = Math.abs(el.type === 'C' ? s.v : s.i);
      if (!(sc.x[el.id] >= a)) sc.x[el.id] = a;
    }
    if (res) {
      for (let k = 1; k < res.v.length; k++) { const a = Math.abs(res.v[k]); if (a > sc.vg) sc.vg = a; }
      for (const id in res.el) { const i = res.el[id].i; if (i !== undefined) { const a = Math.abs(i); if (a > sc.ig && a < 1e9) sc.ig = a; } }
    }
    st.sc = sc;
    return sc;
  }
  // how far the step is from what is allowed (> 1: too long): the local error of TR-BDF2 on each state, from
  // the slopes at the start (a), at the intermediate instant (m) and at the end (b) of the step
  const KE = 2 * Math.abs((-3 * GAM * GAM + 4 * GAM - 2) / (12 * (2 - GAM)));
  function errRatio(ckt, a, m, b, h, sc) {
    let e = 0;
    for (const el of ckt.elements) {
      if (!isDyn(el)) continue;
      const cap = el.type === 'C', k = cap ? 'i' : 'v';
      const d = Math.abs(a.x[el.id][k] / GAM - m.x[el.id][k] / (GAM * (1 - GAM)) + b.x[el.id][k] / (1 - GAM)) / (cap ? el.C : el.L);
      const scale = Math.max(sc.x[el.id] || 0, 0.1 * (cap ? sc.vg : sc.ig), cap ? 1e-9 : 1e-12);
      const r = KE * h * d / (TOL * scale);
      if (r > e) e = r;
    }
    return e;
  }

  /* From t0 to t1. opts: { hmax, tempC, maxSteps, until (wall-clock limit, Date.now() ms), grid (a frozen list of
   * instants: no step control, used to differentiate the period map), onStep(t, res, st, ev, pre) (ev: a jump
   * or a change of state at t; pre: the solution just before it, the one after follows) }.
   * Returns { ok, st, t, res, issues, part (stopped before t1: out of steps or time) }. */
  function advance(ckt, st, t0, t1, opts) {
    opts = opts || {};
    const hmax = opts.hmax > 0 ? opts.hmax : (t1 - t0) / 50;
    const hmin = hmax * 1e-7, hs = hmax * HS, hev = hmax * 2e-4;   // hev: how finely an event is located
    const maxSteps = opts.maxSteps || 20000;
    const grid = opts.grid || null;
    let t = t0, h = st.h > 0 ? Math.min(st.h, hmax) : hmax / 16, n = 0, ev = 0, evRun = 0, gi = 0, res = null;
    let rej = null;                                  // the last refused attempt of the step under way: { e, h }
    let leaps = 0;                                   // times in a row the circuit had to be solved afresh
    if (!st.sc) scales(ckt, st, null);
    const eps = 1e-12 * Math.max(Math.abs(t1), t1 - t0);
    while (t < t1 - eps) {
      if (++n > maxSteps || (opts.until && (n & 15) === 0 && Date.now() > opts.until)) { st.h = h; return { ok: true, part: true, st, t, res }; }
      let hh, atBreak = false;
      if (grid) {
        while (gi < grid.length && grid[gi].t <= t + eps) gi++;
        const tn = gi < grid.length ? Math.min(grid[gi].t, t1) : t1;
        hh = tn - t; atBreak = gi < grid.length && grid[gi].s;
      } else {
        hh = Math.min(h, hmax, t1 - t);
        const tb = nextBreak(ckt, t);
        if (tb - t <= hh * (1 + 1e-9)) { hh = tb - t; atBreak = true; }
        else if (t1 - t - hh < 1e-3 * hh) hh = t1 - t;
      }
      const tn = t + hh;
      // TR-BDF2: the trapezoidal rule up to the intermediate instant, backward differences from there to the end
      // (a step that ends on an edge of a source: the value of the source just before the edge)
      const m = step(ckt, st, t + GAM * hh, GAM * hh, TR, opts);
      const r = m.ok ? step(ckt, m.st, atBreak ? tn - Math.min(hmax * 1e-7, 0.25 * hh) : tn, hh, BDF, opts, st) : m;
      if (!r.ok) {
        if (!grid && hh > hmin * 4) { h = hh / 4; rej = null; continue; }
        if (grid && hh > hmin * 64) {
          // (a step of the frozen grid with no solution: an event fell differently; this stretch with its own steps)
          const sub = advance(ckt, Object.assign({}, st, { h: hh / 4 }), t, tn, { hmax: opts.hmax, tempC: opts.tempC, until: opts.until, maxSteps: 400, budget: opts.budget });
          if (sub.ok && !sub.part) {
            st = sub.st; res = sub.res; scales(ckt, st, res);
            if (opts.onStep) opts.onStep(tn, res, st, true);
            t = tn;
            continue;
          }
        }
        // no solution however short the step: the circuit cannot go on as it was (two transistors that drive each
        // other, a comparator with positive feedback: it tips over at once). The capacitors and the inductors
        // keep their voltages and currents, and everything else is found again from nothing
        if (!grid && leaps < 3) {
          const o2 = Object.assign({}, opts, { budget: 400 });
          let s2 = settle(ckt, Object.assign({}, st, { v: null }), t, hs, o2);
          if (!s2.ok) s2 = settle(ckt, Object.assign({}, st, { v: null, states: {} }), t, hs, o2);
          if (s2.ok) {
            leaps++;
            st = s2.st; res = s2.res; scales(ckt, st, res);
            t += s2.dt; h = hmax / 64; rej = null; ev = 0; evRun = 0;
            if (opts.onStep) opts.onStep(t, res, st, true);
            continue;
          }
        }
        st.h = h;
        return { ok: false, st, t, res: r.res, issues: r.res.issues };
      }
      leaps = 0;
      const flip = changed(st.eff, m.st.eff) || changed(st.eff, r.st.eff);
      if (!grid) {
        if (flip && ev < 4 && evRun < 4 && hh > hev) { ev++; h = Math.max(hh / 4, 0.5 * hev); rej = null; continue; }   // locate the event
        if (!flip) {
          const e = errRatio(ckt, st, m.st, r.st, hh, st.sc);
          // too long: shorter. (Unless the error does not fall as it should with the step: the slopes at the
          // start are not those of the state (a jump nobody announced); the step itself puts that right.)
          const jump = rej && hh < rej.h && e > 0.5 * rej.e * (hh / rej.h);
          if (e > 1 && hh > hmin * 4 && !(jump && hh <= hmax / 64)) { rej = { e, h: hh }; h = hh * Math.max(0.25, 0.9 / Math.cbrt(e)); continue; }
          const grow = hh * Math.min(2, 0.9 / Math.cbrt(Math.max(e, 0.01)));
          h = hh < h ? Math.max(h, grow) : grow;   // (a step cut short by t1 or by an edge does not shrink the next one)
        }
      }
      rej = null;
      let cur = r, dt = 0;
      if (flip || atBreak) {
        const s2 = settle(ckt, r.st, tn, hs, opts);
        // (the solution just before the jump too: the curves drawn from these go straight up or down there)
        if (s2.ok) { if (opts.onStep) opts.onStep(tn, r.res, r.st, false, true); cur = s2; dt = s2.dt; }
        evRun = flip ? evRun + 1 : 0;
      } else evRun = 0;
      ev = 0;
      st = cur.st; res = cur.res;
      scales(ckt, st, res);
      if (opts.onStep) opts.onStep(tn, res, st, flip || atBreak);
      t = tn + dt;
    }
    st.h = h;
    return { ok: true, st, t: t1, res };
  }

  /* ---------- DC operating point as a state: capacitors open, inductors shorted ---------- */
  function dcState(ckt, t, opts) {
    clearStep(ckt);
    setSources(ckt, t || 0);
    const res = S.solve(ckt, { tempC: opts && opts.tempC, prevStates: opts && opts.prevStates, budget: 400 });
    if (!res.ok) return { ok: false, res };
    const x = {};
    for (const el of ckt.elements) {
      if (el.type === 'C') x[el.id] = { v: res.el[el.id].v, i: 0 };
      else if (el.type === 'L') x[el.id] = { v: 0, i: res.el[el.id].i };
    }
    return { ok: true, res, st: { x, states: Object.assign({}, res.states), v: res.v, h: 0, sc: null } };
  }

  /* ---------- common period of the sources (null: no source varies; 0: no common period) ---------- */
  function commonPeriod(periods) {
    const Ts = Array.from(new Set(periods.filter(T => T > 0)));
    if (!Ts.length) return null;
    const base = Math.max(...Ts);
    for (let m = 1; m <= 240; m++) {
      const Tc = m * base;
      if (Ts.every(T => { const q = Tc / T; return Math.abs(q - Math.round(q)) < 1e-6 * q && Math.round(q) <= 2000; })) return Tc;
    }
    return 0;
  }
  const periodOf = (ckt) => commonPeriod(ckt.elements.filter(el => el.at && el.T > 0).map(el => el.T));

  /* ---------- periodic steady state ----------
   * The state x0 at the start of a period T such that the circuit is back at x0 one period later: Newton's
   * method on the period map (shooting), each step tried in full, then shortened, and replaced by one more
   * period of plain simulation when it does not bring the two ends closer (a circuit of piecewise-linear
   * devices can send Newton back and forth; simulating always goes the right way, only slowly).
   * opts: { tempC, guess (a state to start from), hmax, until, table (keep the solutions of the period),
   * maxPeriods }. Returns { ok, st, iters, periods, table: [{ t, res, st }], err, reason }
   * (reason: 'nosol' no solution at some instant, 'slow' out of time, 'noperiodic' it never repeats, 'drift' a
   * state moves by the same amount every period, without end: drift [{ id, type, d (per period), mean (the mean
   * current of a capacitor C·d/T, the mean voltage of an inductor L·d/T) }]). */
  function steady(ckt, T, opts) {
    opts = opts || {};
    const els = dynOf(ckt), n = els.length;
    const hmax = opts.hmax || T / 128;
    // (a period of very many steps, a circuit that rings fast between two edges of a slow source: the time allowed
    // is what stops it, when one is given)
    const base = { hmax, tempC: opts.tempC, until: opts.until, maxSteps: opts.maxSteps || (opts.until ? 400000 : 6000) };
    const key = (el) => (el.type === 'C' ? 'v' : 'i');
    const vec = (st) => els.map(el => st.x[el.id][key(el)]);
    const withVec = (st, x) => {
      const o = { x: {}, states: st.states, eff: st.eff, v: st.v, h: st.h, sc: null };
      els.forEach((el, j) => { const p = st.x[el.id]; o.x[el.id] = el.type === 'C' ? { v: x[j], i: p.i } : { v: p.v, i: x[j] }; });
      return o;
    };
    const hs = hmax * HS;
    const late = () => opts.until && Date.now() > opts.until;
    // one period from the state st (made consistent first); grid: replayed; rec, table: recorded
    // (from: st itself, the state as the period finds it; end: the state as the period leaves it, that is
    // before the jump of a source that falls on its last instant, which belongs to the next period. The two
    // are compared like with like: the negligible time taken at a jump is not counted twice.)
    const period = (st, grid, rec, table) => {
      const s0 = settle(ckt, Object.assign({}, st, { sc: null }), 0, hs, base);
      if (!s0.ok) return { ok: false, res: s0.res };
      const start = s0.st;
      start.h = st.h;
      if (table) table.push({ t: 0, res: s0.res, st: start });
      let before = null;
      const r = advance(ckt, start, s0.dt, T, Object.assign({}, base, {
        grid,
        onStep: (t, res, s, evn, pre) => { if (pre) before = { t, s }; if (rec && !pre) rec.push({ t, s: !!evn }); if (table) table.push({ t, res, st: s }); }
      }));
      if (!r.ok || r.part) return { ok: false, res: r.res, part: r.part };
      const end = before && before.t >= T * (1 - 1e-9) ? Object.assign({}, before.s, { h: r.st.h, sc: r.st.sc }) : r.st;
      return { ok: true, from: st, start, end };
    };
    const RTOL = 2e-4;
    // a period, and how far its end is from its start (e, relative to the size of each state over the period)
    const trial = (st) => {
      const grid = [];
      const p = period(st, null, grid, null);
      if (!p.ok) return p;
      p.grid = grid;
      p.x0 = vec(p.from); p.x1 = vec(p.end);
      const sc = p.end.sc;
      p.scale = els.map((el, j) => Math.max(sc.x[el.id] || 0, Math.abs(p.x0[j]), 1e-3 * (el.type === 'C' ? sc.vg : sc.ig), el.type === 'C' ? 1e-9 : 1e-12));
      p.e = n ? Math.max(...p.x1.map((v, j) => Math.abs(v - p.x0[j]) / p.scale[j])) : 0;
      return p;
    };
    const done = (p, iters, periods) => {
      const table = opts.table ? [] : null;
      if (table) { const pf = period(p.from, null, null, table); if (!pf.ok) return { ok: false, reason: pf.part ? 'slow' : 'nosol', res: pf.res, st: p.start }; }
      return { ok: true, st: p.start, iters, periods, table, err: p.e };
    };
    const fail = (p, st) => ({ ok: false, reason: p.part || late() ? 'slow' : 'nosol', res: p.res, st });
    // Newton's step from the trial p: the period map differentiated on the frozen time grid of p
    const newton = (p) => {
      const f0 = period(p.from, p.grid, null, null);
      if (!f0.ok) return null;
      const y0 = vec(f0.end), x0 = p.x0, scale = p.scale;
      const J = [];
      for (let i = 0; i < n; i++) J.push(new Float64Array(n));
      for (let j = 0; j < n; j++) {
        const d = 1e-3 * scale[j];
        const xp = x0.slice(); xp[j] += d;
        const pj = period(withVec(p.from, xp), p.grid, null, null);
        if (!pj.ok) return null;
        const yj = vec(pj.end);
        for (let i = 0; i < n; i++) J[i][j] = (yj[i] - y0[i]) / d - (i === j ? 1 : 0);
      }
      // (Φ − I)·Δ = −(F(x0) − x0), in scaled variables
      const A = J.map((row, i) => Float64Array.from(row, (v, j) => v * scale[j] / scale[i]));
      const b = Float64Array.from(y0, (v, i) => -(v - x0[i]) / scale[i]);
      const dx = S.luSolve(A, b);
      if (!dx || dx.some(v => !isFinite(v) || Math.abs(v) > 1e4)) return null;
      return Array.from(dx, (v, j) => v * scale[j]);
    };
    // the increments of the last plain periods, and the states that drift: each moves by the same amount d over
    // each of them (to a few parts per million), and that amount is not negligible
    const hist = [];
    const drifting = (h, scale) => {
      const [a, b, c] = h, out = [];
      for (let j = 0; j < n; j++) {
        const d = c[j], tol = 1e-5 * Math.abs(d) + 1e-9 * scale[j];
        if (Math.abs(d - b[j]) > tol || Math.abs(b[j] - a[j]) > tol) return null;   // (still settling)
        if (Math.abs(d) > 10 * RTOL * scale[j]) out.push({ id: els[j].id, type: els[j].type, d, mean: (els[j].type === 'C' ? els[j].C : els[j].L) * d / T });
      }
      return out.length ? out : null;
    };
    let cur = trial(adopt(ckt, opts.guess || initial(ckt)));
    if (!cur.ok) return fail(cur, null);
    let iters = 0, periods = 0;
    const maxPeriods = opts.maxPeriods || 80;
    while (n) {
      if (cur.e <= RTOL) break;
      if (late()) return { ok: false, reason: 'slow', st: cur.end };
      let next = null;
      const dx = iters < 14 ? newton(cur) : null;
      if (dx) {
        iters++;
        for (const lam of [1, 0.5, 0.2]) {
          const st = withVec(cur.from, cur.x0.map((v, j) => v + lam * dx[j]));
          st.states = cur.end.states; st.eff = cur.end.eff; st.v = cur.end.v;
          const t = trial(st);
          if (t.ok && (t.e <= RTOL || t.e < cur.e * (1 - 0.3 * lam))) { next = t; break; }
          if (late()) break;
        }
      }
      if (!next) {
        // one more period, as it is
        if (++periods > maxPeriods) return { ok: false, reason: 'noperiodic', st: cur.end };
        next = trial(cur.end);
        if (!next.ok) return fail(next, cur.end);
        // (a state that moves by the same amount every period, for good: a capacitor fed by a mean current that
        // nothing takes away, an inductor across a mean voltage. Such a circuit has no periodic regime at all.)
        hist.push(next.x1.map((v, j) => v - next.x0[j]));
        if (hist.length > 3) hist.shift();
        const dr = hist.length === 3 ? drifting(hist, next.scale) : null;
        if (dr) return { ok: false, reason: 'drift', drift: dr, st: next.end };
      } else hist.length = 0;
      cur = next;
    }
    return done(cur, iters, periods);
  }

  /* ---------- the independent parts of a circuit ----------
   * Parts that meet at the reference node only (or not at all) carry no current from one to the other: each has
   * its own periodic regime, or none, whatever the others do. Joined by a node other than the reference, by the
   * control of a dependent source (cn, ctrl), they are one part. Returns [{ elements, nodes: Set }] (one part:
   * the circuit as it is); a part with no capacitor and no inductor goes with the first part that has one. */
  function parts(ckt) {
    const N = ckt.nodeCount, p = Array.from({ length: N }, (_, i) => i);
    const find = (a) => { while (p[a] !== a) { p[a] = p[p[a]]; a = p[a]; } return a; };
    const join = (a, b) => { if (a > 0 && b > 0) { a = find(a); b = find(b); if (a !== b) p[a] = b; } };
    const byId = new Map(ckt.elements.map(el => [el.id, el]));
    const nodesOf = (el) => { const ns = (el.n || []).concat(el.cn || []); const c = el.ctrl != null && byId.get(el.ctrl); return c ? ns.concat(c.n || []) : ns; };
    for (const el of ckt.elements) { const ns = nodesOf(el).filter(n => n > 0); for (let k = 1; k < ns.length; k++) join(ns[0], ns[k]); }
    const groups = new Map(), loose = [];
    for (const el of ckt.elements) {
      const n = nodesOf(el).find(n => n > 0);
      if (n == null) { loose.push(el); continue; }
      const r = find(n);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(el);
    }
    const dyn = [], rest = [];
    for (const els of groups.values()) (els.some(isDyn) ? dyn : rest).push(els);
    if (dyn.length <= 1) return [{ elements: ckt.elements, nodes: null }];
    for (const els of rest) dyn[0].push(...els);
    dyn[0].push(...loose);
    return dyn.map(els => {
      const nodes = new Set();
      for (const el of els) for (const n of nodesOf(el)) if (n > 0) nodes.add(n);
      return { elements: els, nodes };
    });
  }

  /* The periodic steady state of each independent part (see parts), put together in one table. A part that has
   * none is left out: its voltages and currents are not in the table (NaN at its nodes), and failed lists it.
   * Same result as steady, plus failed: [{ ids, dyn (its capacitors and inductors), reason }]; ok as soon as one
   * part has a steady state. */
  function steadyParts(ckt, T, opts) {
    const ps = parts(ckt);
    if (ps.length === 1) return steady(ckt, T, opts);
    opts = opts || {};
    const done = [], failed = [];
    for (const pt of ps) {
      const sub = { nodeCount: ckt.nodeCount, elements: pt.elements, itol: ckt.itol };
      const g = opts.guess && pt.elements.filter(isDyn).every(el => opts.guess.x[el.id]) ? opts.guess : null;
      let r = steady(sub, T, Object.assign({}, opts, { guess: g }));
      if (!r.ok && g) r = steady(sub, T, Object.assign({}, opts, { guess: null }));
      if (r.ok) done.push({ pt, r });
      else {
        if (r.reason === 'nosol' && r.res && r.res.issues && r.res.issues.some(i => i.level === 'error')) return r;   // (an error of the circuit itself: said as it is)
        failed.push({ ids: pt.elements.map(el => el.id), dyn: pt.elements.filter(isDyn).map(el => el.id), reason: r.reason, nodes: pt.nodes });
      }
    }
    if (!done.length) return { ok: false, reason: failed[0].reason };
    // the solutions of every part at each instant one of them has (the others: interpolated between their two
    // solutions around that instant, linearly as everything between two steps; held over a jump)
    const none = noneOf(failed);
    let table = null;
    if (opts.table) {
      const ev = [];
      done.forEach((d, k) => d.r.table.forEach((e, j) => ev.push({ t: e.t, k, j })));
      ev.sort((a, b) => a.t - b.t || a.k - b.k || a.j - b.j);
      const at = done.map(() => 0);
      table = [];
      for (const e of ev) {
        at[e.k] = e.j;
        const list = done.map((d, k) => {
          const tb = d.r.table, a = tb[at[k]], b = tb[at[k] + 1];
          if (k === e.k || !b || !(b.t > a.t) || !(e.t > a.t)) return { pt: d.pt, res: a.res };
          return { pt: d.pt, res: lerpRes(a.res, b.res, Math.min(1, (e.t - a.t) / (b.t - a.t)), d.pt) };
        });
        table.push({ t: e.t, res: mergeRes(ckt, list, none, done[e.k].r.table[e.j].res.imp), st: mergeSt(done.map((d, k) => d.r.table[at[k]].st)) });
      }
    }
    return { ok: true, st: mergeSt(done.map(d => d.r.st)), table, failed: failed.map(f => ({ ids: f.ids, dyn: f.dyn, reason: f.reason })), err: Math.max(...done.map(d => d.r.err || 0)) };
  }
  // the same with constant sources: the DC operating point of each part (capacitors open, inductors as wires)
  function dcParts(ckt, t, opts) {
    const ps = parts(ckt);
    if (ps.length === 1) return dcState(ckt, t, opts);
    const done = [], failed = [];
    for (const pt of ps) {
      const d = dcState({ nodeCount: ckt.nodeCount, elements: pt.elements }, t, opts);
      if (d.ok) done.push({ pt, d });
      else failed.push({ ids: pt.elements.map(el => el.id), dyn: pt.elements.filter(isDyn).map(el => el.id), reason: 'dc', nodes: pt.nodes, res: d.res });
    }
    if (!done.length) return dcState(ckt, t, opts);
    const res = mergeRes(ckt, done.map(q => ({ pt: q.pt, res: q.d.res })), noneOf(failed), null);
    return { ok: true, res, st: Object.assign(mergeSt(done.map(q => q.d.st)), { v: res.v }), failed: failed.map(f => ({ ids: f.ids, dyn: f.dyn, reason: f.reason })) };
  }
  // (the nodes of the parts that have no steady state; the solutions of several parts as one; their states as one)
  const noneOf = (failed) => { const s = new Set(); for (const f of failed) for (const n of f.nodes) s.add(n); return s; };
  function mergeRes(ckt, list, none, imp) {
    const v = new Array(ckt.nodeCount).fill(0), el = {}, states = {};
    for (const n of none) v[n] = NaN;
    for (const { pt, res } of list) {
      for (const n of pt.nodes) v[n] = res.v[n];
      Object.assign(el, res.el); Object.assign(states, res.states || {});
    }
    const out = Object.assign({}, list[0].res, { ok: true, v, el, states, issues: [].concat(...list.map(q => q.res.issues || [])) });
    if (imp) out.imp = imp; else delete out.imp;
    // (a part solved alone leaves the nodes of the others floating: only its own count)
    const fl = [].concat(...list.map(({ pt, res }) => (res.floating || []).filter(n => pt.nodes.has(n))));
    if (fl.length) out.floating = fl; else delete out.floating;
    return out;
  }
  // a part's solution between two of its steps: its node voltages and the numbers of its elements, linear in
  // between (the states, the words: those of the first)
  function lerpRes(a, b, f, pt) {
    const mix = (x, y) => (typeof x === 'number' && typeof y === 'number' ? x + (y - x) * f : x);
    const v = a.v.slice();
    for (const n of pt.nodes) v[n] = mix(a.v[n], b.v[n]);
    const el = {};
    for (const id in a.el) {
      const p = a.el[id], q = b.el[id];
      if (!q || typeof p !== 'object') { el[id] = p; continue; }
      const o = Object.assign({}, p);
      for (const k in p) {
        if (typeof p[k] === 'number') o[k] = mix(p[k], q[k]);
        else if (Array.isArray(p[k]) && Array.isArray(q[k]) && p[k].every(x => typeof x === 'number')) o[k] = p[k].map((x, j) => mix(x, q[k][j]));
      }
      el[id] = o;
    }
    return Object.assign({}, a, { v, el });
  }
  function mergeSt(sts) {
    const o = Object.assign({}, sts[0], { x: {}, states: {}, eff: {} });
    for (const st of sts) { Object.assign(o.x, st.x); Object.assign(o.states, st.states); Object.assign(o.eff, st.eff || {}); }
    return o;
  }

  /* ---------- natural modes: the eigenvalues of the circuit linearised around the state st ----------
   * dx/dt = A·x + …, A found by nudging each state (the circuit solved at the same instant). Returns
   * { n, A, eig: [{ re, im }] } or null (no capacitor or inductor, more than 16, or no solution). */
  function modes(ckt, st, t, opts) {
    const els = dynOf(ckt), n = els.length;
    if (!n || n > 16) return null;
    st = adopt(ckt, st);
    setSources(ckt, t || 0);
    // the circuit with every capacitor held as a voltage source and every inductor as a current source: the
    // current of the first and the voltage of the second are the derivatives of the states
    const sh = { nodeCount: ckt.nodeCount, elements: ckt.elements.map(el => (el.type === 'C' ? { type: 'V', id: el.id, n: el.n, V: 0 } : el.type === 'L' ? { type: 'I', id: el.id, n: el.n, I: 0 } : el)) };
    const src = els.map(el => sh.elements.find(e => e.id === el.id && e !== el));
    let states = st.states, vprev = null;
    const f = (x) => {
      src.forEach((e, j) => { if (e.type === 'V') e.V = x[j]; else e.I = x[j]; });
      const r = S.solve(sh, { prevStates: states, prevV: vprev, tempC: opts && opts.tempC, budget: 120, huge: 1e12, itol: ckt.itol });
      if (!r.ok) return null;
      states = Object.assign({}, states, r.states); vprev = r.v;
      return els.map((el, j) => (el.type === 'C' ? r.el[el.id].i / el.C : r.el[el.id].v / el.L));
    };
    const x0 = els.map(el => st.x[el.id][el.type === 'C' ? 'v' : 'i']);
    const f0 = f(x0);
    if (!f0) return null;       // (capacitors in a loop with sources, inductors in series with one: no such form)
    const A = [];
    for (let i = 0; i < n; i++) A.push(new Float64Array(n));
    for (let j = 0; j < n; j++) {
      const d = Math.max(1e-3 * Math.abs(x0[j]), els[j].type === 'C' ? 1e-3 : 1e-6);
      const x = x0.slice(); x[j] += d;
      const fj = f(x);
      if (!fj) return null;
      for (let i = 0; i < n; i++) A[i][j] = (fj[i] - f0[i]) / d;
    }
    const eig = eigenvalues(A);
    return eig ? { n, A, eig, ids: els.map(el => el.id), x0, d0: f0 } : null;
  }
  /* eigenvalues of a small real matrix: balancing, reduction to Hessenberg form and the shifted QR algorithm
   * (the classic EISPACK chain balanc – elmhes – hqr). The characteristic polynomial would be shorter, but its
   * roots are lost as soon as the time constants of a circuit are a few decades apart. Returns [{ re, im }],
   * or null when the iteration does not end. */
  function eigenvalues(A) {
    const n = A.length;
    const a = A.map(r => Array.from(r));
    if (n === 1) return [{ re: a[0][0], im: 0 }];
    for (const r of a) for (const v of r) if (!isFinite(v)) return null;
    // balancing: rows and columns brought to similar sizes by powers of two (no rounding)
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < n; i++) {
        let r = 0, c = 0;
        for (let j = 0; j < n; j++) if (j !== i) { c += Math.abs(a[j][i]); r += Math.abs(a[i][j]); }
        if (!(c > 0) || !(r > 0)) continue;
        const s = c + r;
        let f = 1, g = r / 2;
        while (c < g) { f *= 2; c *= 4; }
        g = r * 2;
        while (c > g) { f /= 2; c /= 4; }
        if ((c + r) / f < 0.95 * s) {
          again = true;
          for (let j = 0; j < n; j++) a[i][j] /= f;
          for (let j = 0; j < n; j++) a[j][i] *= f;
        }
      }
    }
    // Hessenberg form by eliminations with pivoting
    for (let m = 1; m < n - 1; m++) {
      let x = 0, i = m;
      for (let j = m; j < n; j++) if (Math.abs(a[j][m - 1]) > Math.abs(x)) { x = a[j][m - 1]; i = j; }
      if (i !== m) {
        for (let j = m - 1; j < n; j++) { const w = a[i][j]; a[i][j] = a[m][j]; a[m][j] = w; }
        for (let j = 0; j < n; j++) { const w = a[j][i]; a[j][i] = a[j][m]; a[j][m] = w; }
      }
      if (x !== 0) {
        for (i = m + 1; i < n; i++) {
          let y = a[i][m - 1];
          if (y === 0) continue;
          y /= x;
          for (let j = m; j < n; j++) a[i][j] -= y * a[m][j];
          for (let j = 0; j < n; j++) a[j][m] += y * a[j][i];
        }
      }
    }
    for (let i = 2; i < n; i++) for (let j = 0; j < i - 1; j++) a[i][j] = 0;
    // QR with double shifts
    const EPS = 2.220446049250313e-16, sign = (x, y) => (y >= 0 ? Math.abs(x) : -Math.abs(x));
    const out = new Array(n);
    let anorm = 0;
    for (let i = 0; i < n; i++) for (let j = Math.max(i - 1, 0); j < n; j++) anorm += Math.abs(a[i][j]);
    let nn = n - 1, t = 0;
    while (nn >= 0) {
      let its = 0, l;
      do {
        // a negligible element below the diagonal splits the matrix
        for (l = nn; l > 0; l--) {
          let s = Math.abs(a[l - 1][l - 1]) + Math.abs(a[l][l]);
          if (s === 0) s = anorm;
          if (Math.abs(a[l][l - 1]) <= EPS * s) { a[l][l - 1] = 0; break; }
        }
        let x = a[nn][nn];
        if (l === nn) { out[nn--] = { re: x + t, im: 0 }; break; }
        let y = a[nn - 1][nn - 1], w = a[nn][nn - 1] * a[nn - 1][nn];
        if (l === nn - 1) {
          // two roots at once
          const p = 0.5 * (y - x), q = p * p + w;
          let z = Math.sqrt(Math.abs(q));
          x += t;
          if (q >= 0) {
            z = p + sign(z, p);
            out[nn - 1] = { re: x + z, im: 0 };
            out[nn] = { re: z !== 0 ? x - w / z : x + z, im: 0 };
          } else {
            out[nn - 1] = { re: x + p, im: z };
            out[nn] = { re: x + p, im: -z };
          }
          nn -= 2;
          break;
        }
        if (its === 60) return null;
        if (its && its % 10 === 0) {
          // an exceptional shift
          t += x;
          for (let i = 0; i <= nn; i++) a[i][i] -= x;
          const s = Math.abs(a[nn][nn - 1]) + Math.abs(a[nn - 1][nn - 2]);
          y = x = 0.75 * s;
          w = -0.4375 * s * s;
        }
        its++;
        let m, p, q, r, z;
        for (m = nn - 2; m >= l; m--) {
          z = a[m][m];
          r = x - z;
          let s = y - z;
          p = (r * s - w) / a[m + 1][m] + a[m][m + 1];
          q = a[m + 1][m + 1] - z - r - s;
          r = a[m + 2][m + 1];
          s = Math.abs(p) + Math.abs(q) + Math.abs(r);
          p /= s; q /= s; r /= s;
          if (m === l) break;
          const u = Math.abs(a[m][m - 1]) * (Math.abs(q) + Math.abs(r));
          const v = Math.abs(p) * (Math.abs(a[m - 1][m - 1]) + Math.abs(z) + Math.abs(a[m + 1][m + 1]));
          if (u <= EPS * v) break;
        }
        for (let i = m; i < nn - 1; i++) { a[i + 2][i] = 0; if (i !== m) a[i + 2][i - 1] = 0; }
        for (let k = m; k < nn; k++) {
          if (k !== m) {
            p = a[k][k - 1];
            q = a[k + 1][k - 1];
            r = k + 1 !== nn ? a[k + 2][k - 1] : 0;
            x = Math.abs(p) + Math.abs(q) + Math.abs(r);
            if (x !== 0) { p /= x; q /= x; r /= x; }
          }
          const s = sign(Math.sqrt(p * p + q * q + r * r), p);
          if (s === 0) continue;
          if (k === m) { if (l !== m) a[k][k - 1] = -a[k][k - 1]; }
          else a[k][k - 1] = -s * x;
          p += s;
          x = p / s; y = q / s; z = r / s;
          q /= p; r /= p;
          for (let j = k; j <= nn; j++) {
            p = a[k][j] + q * a[k + 1][j];
            if (k + 1 !== nn) { p += r * a[k + 2][j]; a[k + 2][j] -= p * z; }
            a[k + 1][j] -= p * y;
            a[k][j] -= p * x;
          }
          const mmin = nn < k + 3 ? nn : k + 3;
          for (let i = l; i <= mmin; i++) {
            p = x * a[i][k] + y * a[i][k + 1];
            if (k + 1 !== nn) { p += z * a[i][k + 2]; a[i][k + 2] -= p * r; }
            a[i][k + 1] -= p * q;
            a[i][k] -= p;
          }
        }
      } while (true);
    }
    return out;
  }

  const api = { initial, adopt, step, settle, advance, dcState, steady, steadyParts, dcParts, parts, modes, eigenvalues, commonPeriod, periodOf, nextBreak, dynOf, isDyn, HS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.DCS = root.DCS || {}).transient = api;
})(typeof window !== 'undefined' ? window : globalThis);
