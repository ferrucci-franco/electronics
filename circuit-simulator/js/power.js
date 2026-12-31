/* Electrotechnics: the quantities of an AC circuit, from one period of its waveforms.
 *
 * The app has a single engine, in time (transient.js finds the periodic steady state directly). Everything an
 * electrotechnics course needs is computed here from one period T of v(t) and i(t) of that regime, as a power
 * analyser does (the formulas are those of the C.A 8333 manual, §16.1.4 and §16.1.5, in its "decomposed
 * non-active quantities" mode):
 *
 *   RMS value          X = √(mean of x²)
 *   active power       P = mean of v·i
 *   apparent power     S = V·I
 *   fundamental        V₁, I₁, φ₁ by DFT at the frequency 1/T
 *   reactive power     Q = Q₁ = V₁·I₁·sin φ₁     (> 0 inductive, < 0 capacitive)
 *   distortion power   D = √(S² − P² − Q₁²)       (shown as 0 below 0.5 % of S)
 *   non-active power   N = √(S² − P²)
 *   power factor       PF = P/S;  displacement factor cos φ₁, "ind." or "cap."
 *   distortion         THD = √(X² − X₁²)/X₁, and the harmonics 1…25
 *   impedance          Z = V₁/I₁ = R + jX = |Z|∠φ
 *
 * Phasors are RMS and referred to the wave of the sources, so that a source of phase 0° has the angle 0°: a
 * cosine, x(t) = √2·X·cos(ωt + φ), on a sheet whose sources are cosines (the convention by default, C.wave.cos),
 * a sine otherwise. Every angle is in degrees. The waveforms are first resampled on a uniform grid of the period (the steps of
 * the integration are not uniform): RMS values, powers and the DFT all come from the same samples, so that a
 * linear circuit gives D = 0 to many digits (D is the square root of a difference: any inconsistency between S,
 * P and Q₁ would show up enlarged).
 *
 * Pure functions, no DOM: used by the app and by tests/power.test.js. */
(function (root) {
  'use strict';

  const N_DEF = 512;              // samples of a period (≥ 256)
  const NH = 25;                  // harmonics shown
  const D_ZERO = 0.005;           // D below this fraction of S is shown as 0
  const DEG = 180 / Math.PI;

  const wrap = (a) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a <= -180 + 1e-9 ? 180 : a; };

  /* The values of a quantity at N uniform instants k·T/N (k = 0…N−1) of one period, linear between the samples.
   * samples: [{ t, x }] in increasing t over [0, T] (two samples at the same instant: a jump, the later one
   * counts from that instant on). get(sample) instead of .x when given. */
  function uniform(samples, T, N, get) {
    N = N || N_DEF;
    const val = get || ((s) => s.x);
    const out = new Float64Array(N);
    const n = samples.length;
    if (!n) return out;
    let j = 0;
    for (let k = 0; k < N; k++) {
      const t = k * T / N;
      while (j + 1 < n && samples[j + 1].t <= t) j++;
      const a = samples[j], b = samples[Math.min(j + 1, n - 1)];
      if (b === a || b.t <= a.t || t <= a.t) out[k] = val(a);
      else out[k] = val(a) + (val(b) - val(a)) * (t - a.t) / (b.t - a.t);
    }
    return out;
  }

  const mean = (x) => { let s = 0; for (let k = 0; k < x.length; k++) s += x[k]; return x.length ? s / x.length : 0; };
  const rms = (x) => { let s = 0; for (let k = 0; k < x.length; k++) s += x[k] * x[k]; return x.length ? Math.sqrt(s / x.length) : 0; };
  const meanProd = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += a[k] * b[k]; return a.length ? s / a.length : 0; };

  /* Harmonic h of a period of uniform samples: its RMS phasor { re, im, X (RMS), ph (deg) }. The angle is counted
   * from a sine, x = √2·X·sin(hωt + φ), or from a cosine on a sheet whose sources are cosines (C.wave.cos: the
   * phasor is then the one whose real part, turning, is the curve). */
  function harmonic(x, h) {
    const N = x.length;
    let c = 0, s = 0;
    const w = 2 * Math.PI * h / N;
    for (let k = 0; k < N; k++) { c += x[k] * Math.cos(w * k); s += x[k] * Math.sin(w * k); }
    // x(t) ⊃ a·cos(hωt) + b·sin(hωt) with a = 2c/N, b = 2s/N; = A·sin(hωt + φ) with A = √(a²+b²), φ = atan2(a, b)
    const a = 2 * c / N, b = 2 * s / N;
    const D = root.DCS, cosRef = !!(D && D.comp && D.comp.wave && D.comp.wave.cos);
    const X = Math.hypot(a, b) / Math.SQRT2, ph = X > 0 ? (cosRef ? Math.atan2(-b, a) : Math.atan2(a, b)) * DEG : 0;
    return { X, ph, re: X * Math.cos(ph / DEG), im: X * Math.sin(ph / DEG) };
  }
  function harmonics(x, nh) {
    const out = [];
    for (let h = 1; h <= (nh || NH); h++) out.push(harmonic(x, h));
    return out;
  }
  const thd = (X, X1) => (X1 > 0 ? Math.sqrt(Math.max(0, X * X - X1 * X1)) / X1 : 0);

  /* Everything about one pair v(t), i(t) (uniform samples of one period; receiver convention: i enters at the
   * + of v, P > 0 absorbed). opts.harm: also the harmonics 1…25 of both. */
  function analyze(v, i, opts) {
    opts = opts || {};
    const V = rms(v), I = rms(i), P = meanProd(v, i), S = V * I;
    const v1 = harmonic(v, 1), i1 = harmonic(i, 1);
    const tiny = 1e-9 * Math.max(1, S);
    const has = v1.X > 1e-12 && i1.X > 1e-15;
    const phi = has ? wrap(v1.ph - i1.ph) : 0;
    const P1 = v1.X * i1.X * Math.cos(phi / DEG), Q = v1.X * i1.X * Math.sin(phi / DEG);
    const Draw = Math.sqrt(Math.max(0, S * S - P * P - Q * Q));
    const D = Draw < D_ZERO * S ? 0 : Draw;
    const Nn = Math.sqrt(Math.max(0, S * S - P * P));
    const PF = S > tiny ? P / S : 0;
    const cosphi = has ? Math.cos(phi / DEG) : 1;
    const kind = !has || Math.abs(Q) < 1e-6 * Math.max(S, 1e-30) ? '' : Q > 0 ? 'ind' : 'cap';
    const thdV = thd(V, v1.X), thdI = thd(I, i1.X);
    const out = { V, I, P, Q, S, D, Draw, N: Nn, PF, cosphi, phi, kind, P1, V1: v1.X, I1: i1.X, phV: v1.ph, phI: i1.ph, v1, i1,
      thdV: thdV < 1e-3 ? 0 : thdV, thdI: thdI < 1e-3 ? 0 : thdI, Vdc: mean(v), Idc: mean(i) };
    if (has) {
      const Zm = v1.X / i1.X;
      out.Z = { mag: Zm, ang: phi, R: Zm * Math.cos(phi / DEG), X: Zm * Math.sin(phi / DEG) };
    } else out.Z = null;
    if (opts.harm) { out.harmV = harmonics(v); out.harmI = harmonics(i); }
    return out;
  }

  /* A three-phase system with a neutral: the three phases (each { v, i }: phase-to-neutral voltage, line
   * current) analysed one by one, and the totals P = ΣP, Q = ΣQ₁, S = ΣS (arithmetic), D = √(S² − P² − Q²). */
  function threePhaseN(ph, opts) {
    const per = ph.map((p) => analyze(p.v, p.i, opts));
    const P = per.reduce((s, a) => s + a.P, 0), Q = per.reduce((s, a) => s + a.Q, 0), S = per.reduce((s, a) => s + a.S, 0);
    return { per, total: totals(P, Q, S) };
  }
  function totals(P, Q, S) {
    const Draw = Math.sqrt(Math.max(0, S * S - P * P - Q * Q));
    const D = Draw < D_ZERO * S ? 0 : Draw;
    return { P, Q, S, D, Draw, N: Math.sqrt(Math.max(0, S * S - P * P)), PF: S > 0 ? P / S : 0,
      cosphi: (P || Q) ? P / Math.hypot(P, Q) : 1, kind: Math.abs(Q) < 1e-6 * Math.max(S, 1e-30) ? '' : Q > 0 ? 'ind' : 'cap' };
  }
  /* Without a neutral (three wires): no power per phase, only the totals. u12, u23, u31: line-to-line voltages,
   * i1, i2, i3: line currents (uniform samples). P and Q₁ by the two-wattmeter (Aron) method, referred to
   * line 3, which is exact for three wires whatever the balance: S = U₁₃·I₁* + U₂₃·I₂*; the apparent power is the
   * effective one (IEEE 1459): S = (1/√3)·√(U₁₂² + U₂₃² + U₃₁²)·√(I₁² + I₂² + I₃²). */
  function threePhase3W(u12, u23, u31, i1, i2, i3) {
    const N = u12.length, u13 = new Float64Array(N);
    for (let k = 0; k < N; k++) u13[k] = -u31[k];
    const P = meanProd(u13, i1) + meanProd(u23, i2);
    const a = harmonic(u13, 1), b = harmonic(i1, 1), c = harmonic(u23, 1), d = harmonic(i2, 1);
    // Im(U·I*) = U·I·sin(φu − φi)
    const Q = a.X * b.X * Math.sin((a.ph - b.ph) / DEG) + c.X * d.X * Math.sin((c.ph - d.ph) / DEG);
    const U12 = rms(u12), U23 = rms(u23), U31 = rms(u31), I1 = rms(i1), I2 = rms(i2), I3 = rms(i3);
    const S = Math.sqrt(U12 * U12 + U23 * U23 + U31 * U31) * Math.sqrt(I1 * I1 + I2 * I2 + I3 * I3) / Math.sqrt(3);
    return { U: [U12, U23, U31], I: [I1, I2, I3], total: totals(P, Q, S) };
  }

  /* Several { P, Q, S } together (Boucherot): P and Q add up; S = √(P² + Q²) for the fundamentals, and the
   * arithmetic sum of the apparent powers is kept as Ssum (it is ≥ S). */
  function boucherot(list) {
    let P = 0, Q = 0, Ssum = 0;
    for (const a of list) { P += a.P; Q += a.Q; Ssum += a.S || 0; }
    return { P, Q, S: Math.hypot(P, Q), Ssum };
  }

  /* ---------- the loads given by their rated values ----------
   * A load given by its plate (Uₙ, Pₙ, cos φ) is a constant impedance computed at the frequency of the sheet.
   * conn: 'Y' (Uₙ is the line-to-line voltage of a three-phase load, each branch sees Uₙ/√3), 'D' (each branch
   * sees Uₙ) or '1' (single phase, Uₙ across it). Returns the impedance of one branch { R, X, mag } (X > 0
   * inductive) and the series element that makes it: { R, L } or { R, C } (L, C may be 0 / Infinity). */
  function plateZ(Un, Pn, cosphi, cap, conn, f) {
    const w = 2 * Math.PI * f;
    const c = Math.min(1, Math.max(1e-3, Math.abs(cosphi)));
    const Sn = Math.abs(Pn) / c;
    const Ub = conn === 'Y' ? Un / Math.sqrt(3) : Un;
    const Sb = conn === '1' ? Sn : Sn / 3;
    if (!(Sb > 0) || !(Ub > 0)) return null;
    const mag = Ub * Ub / Sb, R = mag * c, X = mag * Math.sqrt(1 - c * c) * (cap ? -1 : 1);
    return series(R, X, w, mag);
  }
  // the series element (R with L or C) of an impedance R + jX at ω
  function series(R, X, w, mag) {
    const o = { R, X, mag: mag == null ? Math.hypot(R, X) : mag };
    if (X > 1e-12) o.L = X / w; else if (X < -1e-12) o.C = -1 / (w * X);
    return o;
  }
  /* A load given by its plate (Uₙ, Pₙ, Qₙ): the same, with the reactive power (Q > 0 inductive). */
  function plateZQ(Un, Pn, Qn, conn, f) {
    const Sn = Math.hypot(Pn, Qn);
    if (!(Sn > 0)) return null;
    return plateZ(Un, Pn, Pn / Sn, Qn < 0, conn, f);
  }
  /* A capacitor bank of total reactive power Qc (var, > 0) at the line-to-line voltage Un: the capacitance of
   * each branch (Y: each sees Un/√3, Δ: each sees Un; single phase: Un across one capacitor). */
  function bankC(Qc, Un, conn, f) {
    const w = 2 * Math.PI * f, Ub = conn === 'Y' ? Un / Math.sqrt(3) : Un, Qb = conn === '1' ? Qc : Qc / 3;
    return Qb > 0 && Ub > 0 ? Qb / (w * Ub * Ub) : 0;
  }

  /* ---------- the motor seen as a load (introductory model) ----------
   * Plate: Pₙ (mechanical, W), ηₙ, cos φₙ; x = P_mec/Pₙ (the load slider, 0…1.25).
   * Losses pₙ = Pₙ/ηₙ − Pₙ, half fixed and half in the copper: P(x) = x·Pₙ + pₙ/2 + (pₙ/2)·x²;
   * magnetising reactive power, nearly independent of the load: Q(x) = Q₀ + (Qₙ − Q₀)·x², Qₙ = (Pₙ/ηₙ)·tan φₙ,
   * Q₀ = 0.75·Qₙ. Returns the electric P and Q drawn at the rated voltage, η and cos φ. */
  const Q0_FRAC = 0.75;
  function motorPQ(Pn, eta, cosn, x) {
    const e = Math.min(0.999, Math.max(0.05, eta)), c = Math.min(0.999, Math.max(0.05, cosn));
    const pn = Pn / e - Pn;
    const P = x * Pn + pn / 2 + (pn / 2) * x * x;
    const Qn = (Pn / e) * Math.tan(Math.acos(c)), Q0 = Q0_FRAC * Qn;
    const Q = Q0 + (Qn - Q0) * x * x;
    return { P, Q, S: Math.hypot(P, Q), eta: P > 0 ? x * Pn / P : 0, cosphi: P / Math.hypot(P, Q) };
  }
  /* The impedance of one branch of the motor at the voltage U it actually has across its terminals (line to
   * line in three-phase, conn 'Y' or 'D' for the equivalent branch; '1' single phase). The mechanical load fixes
   * P; the magnetising part Q₀ follows U²: at a lower voltage the motor draws more current for the same power.
   * Un: rated voltage. Returns { R, X, ... } like plateZ, or null. */
  function motorZ(Pn, eta, cosn, x, Un, U, conn, f) {
    const pq = motorPQ(Pn, eta, cosn, x);
    const k = (U > 0 && Un > 0) ? (U / Un) * (U / Un) : 1;
    const Qn = (Pn / Math.min(0.999, Math.max(0.05, eta))) * Math.tan(Math.acos(Math.min(0.999, Math.max(0.05, cosn))));
    const Q0 = Q0_FRAC * Qn;
    const P = pq.P, Q = Q0 * k + (pq.Q - Q0);
    // the branch impedance that draws P, Q at the voltage U: |Z| = U_b²/S_b
    const Ub = conn === 'Y' ? U / Math.sqrt(3) : U, nb = conn === '1' ? 1 : 3;
    const Sb = Math.hypot(P, Q) / nb;
    if (!(Sb > 0) || !(Ub > 0)) return null;
    const mag = Ub * Ub / Sb, c = P / Math.hypot(P, Q);
    return Object.assign(series(mag * c, mag * Math.sqrt(Math.max(0, 1 - c * c)), 2 * Math.PI * f, mag), { P, Q });
  }

  /* ---------- ideal reactive elements made slightly lossy ----------
   * An ideal inductor straight across an ideal source (or capacitors in series with nothing but capacitors)
   * has a periodic regime for any DC offset of its current (its voltage): the period map has an eigenvalue 1
   * and the regime found would keep whatever offset the start gave. A real coil has some resistance, a real
   * capacitor some leakage: each inductor gets a series resistance and each capacitor a parallel one, of
   * LOSS = 10⁻⁴ of its reactance at the frequency of the sheet (Q = 10 000). The powers move by 10⁻⁴ of Q, far
   * below what is shown, and the regime is the one with no offset, as in a real circuit.
   * Besides, every node gets a leakage of RG = 1 GΩ to the reference (0.2 µA at 230 V): a part of the circuit that
   * floats while no diode conducts (the DC side of a bridge rectifier whose source is grounded on the AC side)
   * is held there, instead of by whatever junction the search tried first, and the engine keeps its steps long.
   * Returns a new netlist (the elements of ckt are kept, the added ones have ids '~rs:<id>', '~rp:<id>', '~rg:<node>'). */
  const LOSS = 1e-4, RG = 1e9;
  function damp(ckt, f) {
    const w = 2 * Math.PI * f, el = [];
    let nodes = ckt.nodeCount;
    for (const e of ckt.elements) {
      if (e.type === 'L' && e.L > 0) {
        const m = nodes++;
        el.push(Object.assign({}, e, { n: [e.n[0], m] }), { type: 'R', id: '~rs:' + e.id, n: [m, e.n[1]], R: Math.max(1e-9, LOSS * w * e.L), aux: e.id });
      } else if (e.type === 'C' && e.C > 0) {
        el.push(e, { type: 'R', id: '~rp:' + e.id, n: [e.n[0], e.n[1]], R: 1 / (LOSS * w * e.C), aux: e.id });
      } else el.push(e);
    }
    for (let k = 1; k < ckt.nodeCount; k++) el.push({ type: 'R', id: '~rg:' + k, n: [k, 0], R: RG });
    // (itol: the current below which a junction is not taken to conduct backwards, for the parts held by RG)
    return Object.assign({}, ckt, { nodeCount: nodes, elements: el, itol: ITOL_RG });
  }
  const ITOL_RG = 1e-8;

  /* ---------- formatting helpers (no language: the units W, var, VA are the same in the three) ---------- */
  function fmtPow(x, unit, digits) {
    const a = Math.abs(x);
    let s, p = '';
    if (a >= 1e6) { s = x / 1e6; p = 'M'; } else if (a >= 1e3) { s = x / 1e3; p = 'k'; } else s = x;
    const d = digits || 3;
    const as = Math.abs(s);
    const str = as === 0 ? '0' : as >= 100 ? s.toFixed(Math.max(0, d - 3)) : as >= 10 ? s.toFixed(Math.max(0, d - 2)) : s.toFixed(Math.max(0, d - 1));
    return str + ' ' + p + unit;
  }

  /* ---------- the power analyser (a Qualistar-like instrument wired by the student) ----------
   * vL: the potentials of its inputs L1, L2, L3 (null: not connected), vN: that of N (null: not connected),
   * iL: the currents of its clamps 1, 2, 3 (null: no clamp; arrow = positive direction). What it shows depends on
   * how it is wired, as the real one:
   *   '1'  single phase (L1, N, clamp 1): one phase;
   *   '3N' three phase with neutral: each phase (V to N, its clamp), the totals (P = ΣP, Q = ΣQ₁, S = ΣS);
   *   '3'  three phase without neutral: line-to-line voltages and the totals only (two-wattmeter method).
   * The connection errors are not corrected: a clamp turned over gives a negative P on its phase. Each phase also
   * carries its harmonics 1…25 (V to N, or to the middle of the three lines without N) and its fundamentals. */
  function meter(vL, vN, iL) {
    const n = (vL[0] || vN || iL[0] || []).length || N_DEF;
    const zero = new Float64Array(n), sub = (a, b) => a.map((x, k) => x - b[k]);
    const has = vL.map(v => !!v), I = iL.map(i => i || zero);
    let mode;
    if (has[0] && has[1] && has[2]) mode = vN ? '3N' : '3';
    else if ((has[0] || has[1] || has[2]) && vN) mode = '1';
    else return { mode: null };
    if (mode === '1') {
      const k = has.indexOf(true), a = analyze(sub(vL[k], vN), I[k], { harm: true });
      return { mode, k, ph: [a], total: a, U: null };
    }
    const v = vL.map(x => x);
    const U = [0, 1, 2].map(k => rms(sub(v[k], v[(k + 1) % 3])));
    // (without N: the voltages of the phases to the middle of the three lines, for the phasors and the spectrum)
    const ref = vN || v[0].map((x, k) => (x + v[1][k] + v[2][k]) / 3);
    const ph = [0, 1, 2].map(k => analyze(sub(v[k], ref), I[k], { harm: true }));
    let total;
    if (mode === '3N') total = totals(ph.reduce((s, a) => s + a.P, 0), ph.reduce((s, a) => s + a.Q, 0), ph.reduce((s, a) => s + a.S, 0));
    else total = threePhase3W(sub(v[0], v[1]), sub(v[1], v[2]), sub(v[2], v[0]), I[0], I[1], I[2]).total;
    return { mode, ph, total, U };
  }

  /* ---------- the loads that deform the current ----------
   * A non-linear load of two terminals: a small series resistance, a bridge of four diodes, a capacitor and a
   * resistance on the DC side (an LED lamp, a compact fluorescent lamp, the supply of a PC without power factor
   * correction), or an incandescent lamp (a resistance). Everything scales with the resistance level R: at the
   * rated voltage the power is κ·Uₙ²/R, so R = κ·Uₙ²/Pₙ; k = ωRC and rs = Rs/R set the shape of the current
   * (calibrated on the steady state of the engine: PF and THD of the current at 230 V 50 Hz in the comments). */
  const NLOAD = {
    led: { kappa: 1.7893, k: 20, rs: 0.005, Pn: 10 },    // PF 0.56, THD 143 %
    cfl: { kappa: 1.4204, k: 5, rs: 0.002, Pn: 15 },     // PF 0.62, THD 100 %
    psu: { kappa: 1.7251, k: 20, rs: 0.02, Pn: 200 },    // PF 0.67, THD 108 %
    inc: { Pn: 60 }                                      // PF 1, D = 0
  };
  // the parts of a non-linear load: { R } (a resistance) or { Rs, R, C }
  function nlParts(preset, Un, Pn, f) {
    const q = NLOAD[preset] || NLOAD.led;
    if (!(Un > 0) || !(Pn > 0)) return null;
    if (!q.kappa) return { R: Un * Un / Pn };
    const R = q.kappa * Un * Un / Pn;
    return { R, Rs: q.rs * R, C: q.k / (2 * Math.PI * f * R) };
  }

  const api = { uniform, mean, rms, meanProd, harmonic, harmonics, thd, analyze, threePhaseN, threePhase3W, totals, boucherot,
    plateZ, plateZQ, bankC, series, damp, LOSS, RG, motorPQ, motorZ, fmtPow, wrap, meter, NLOAD, nlParts, N_DEF, NH, D_ZERO, Q0_FRAC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.DCS = root.DCS || {}).power = api;
})(typeof window !== 'undefined' ? window : globalThis);
