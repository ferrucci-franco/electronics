'use strict';
// Simulation engine of the Pendulum + IMU app, without any page element: nonlinear pendulum, what the AltIMU-10 v6
// feels, the sensor chain (clocks, filters, noise, registers), the Arduino read and conversion in single-precision
// float, and the estimators of mode 3. META comes from params.js.
const inertial = [12.5, 26, 52, 104, 208, 417, 833, 1667, 3333, 6667],
  opts = {
    odrAccUser: inertial,
    odrGyroUser: inertial,
    odrMag: [0.625, 1.25, 2.5, 5, 10, 20, 40, 80],
    odrPressure: [1, 4, 10, 25, 50, 75, 100, 200],
    accRange_g: [2, 4, 8, 16],
    gyroRange_dps: [125, 250, 500, 1000, 2000],
    magRange_G: [4, 8, 12, 16],
    accHPCF: [0, 1, 2, 3, 4, 5, 6, 7],
    gyroFTYPE: [0, 1, 2, 3, 4, 5, 6, 7],
    pressureAVG: [0, 1, 2, 3, 4, 5, 6, 7],
  };
const D2R = Math.PI / 180,
  G0 = 9.80665,
  TAU = 2 * Math.PI,
  EPS = 1e-10;
const mul = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0))),
  trMul = (a, b) => a[0].map((_, j) => a.reduce((s, r, i) => s + r[j] * b[i], 0)),
  mv = (a, b) => a.map((r) => r.reduce((s, v, i) => s + v * b[i], 0));
const rz = (a) => [
    [Math.cos(a), -Math.sin(a), 0],
    [Math.sin(a), Math.cos(a), 0],
    [0, 0, 1],
  ],
  ry = (a) => [
    [Math.cos(a), 0, Math.sin(a)],
    [0, 1, 0],
    [-Math.sin(a), 0, Math.cos(a)],
  ],
  rx = (a) => [
    [1, 0, 0],
    [0, Math.cos(a), -Math.sin(a)],
    [0, Math.sin(a), Math.cos(a)],
  ];
const baseGyro = [4.2, 8.3, 16.6, 33, 66.8, 135.9, 295.5, 1108.1, 1320.7, 1441.8],
  extraGyro = [
    [4.2, 4.2, 4.2, 4.2, 4.2, 4.2, 4.1, 3.9],
    [8.3, 8.3, 8.3, 8.3, 8.3, 8.3, 7.8, 6.7],
    [16.6, 16.6, 16.6, 16.6, 16.7, 16.8, 13.4, 9.7],
    [33, 33, 33, 33, 33, 31, 19, 11.5],
    [67, 67, 67, 67, 62.4, 43.2, 23.1, 12.2],
    [136.6, 130.5, 120.3, 137.1, 86.7, 48, 24.6, 12.4],
    [239.2, 192.4, 154.2, 281.8, 96.6, 49.4, 25, 12.5],
  ];
const names = ['acc', 'gyro', 'mag', 'pressure'],
  pole = (fc, Ts) => {
    if (fc <= 0) return 0;
    let d = 2 - Math.cos(TAU * fc * Ts);
    return 1 / (d + Math.sqrt(Math.max(0, d * d - 1)));
  };
function config(P) {
  const firmware = P.Ts >= 0.02 ? 104 : P.Ts >= 0.01 ? 208 : 417,
    a = P.followFirmware ? firmware : P.odrAccUser,
    g = P.followFirmware ? firmware : P.odrGyroUser,
    i = inertial.indexOf(g);
  let gb = P.gyroBandwidthOverride || (!P.gyroLPF1 ? baseGyro[i] : extraGyro[i]?.[P.gyroFTYPE]);
  let rates = [a, g, P.odrMag, P.odrPressure],
    fc = [
      a / (P.accLPF2 ? [4, 10, 20, 45, 100, 200, 400, 800][P.accHPCF] : 2),
      gb,
      P.magBandwidth,
      P.odrPressure / (P.pressureLPF1 ? (P.pressureLPF9 ? 9 : 4) : 2),
    ];
  if (P.pressureExplicitAverage && !P.pressureLPF1) fc[3] = 0;
  if (!P.enableInternalFilters) fc = fc.map(() => 0);
  return {
    rates,
    fc,
    gb,
    phases: [P.phaseAcc, P.phaseGyro, P.phaseMag, P.phasePressure],
    host: [P.hostFcAcc, P.hostFcGyro, P.hostFcMag, P.hostFcPressure],
    q: [(0.000061 * P.accRange_g) / 2, (0.00875 * P.gyroRange_dps) / 250, 100 / { 4: 6842, 8: 3421, 12: 2281, 16: 1711 }[P.magRange_G], 1 / 4096],
    limits: [
      [-P.accRange_g, P.accRange_g],
      [-P.gyroRange_dps, P.gyroRange_dps],
      [-100 * P.magRange_G, 100 * P.magRange_G],
      [260, 1260],
    ],
    gain: [P.accGain, P.gyroGain, P.magGain, [P.pressureGain]],
    bias: [P.accBias_g, P.gyroBias_dps, P.magBias_uT, [P.pressureBias_hPa]],
    sigma: [P.sigmaAcc_g, P.sigmaGyro_dps, P.sigmaMag_uT, [P.sigmaPressure_hPa]],
    drift: [[0, 0, 0], P.gyroDrift_dps_s, [0, 0, 0], [0]],
  };
}
function validate(P, d) {
  for (const m of META) {
    let v = P[m.name];
    if (m.type === 'Boolean') continue;
    for (const x of Array.isArray(v) ? v : [v]) if (!Number.isFinite(x) || (m.type === 'Integer' && !Number.isInteger(x))) throw Error(m.name);
  }
  if (
    P.L <= 0 ||
    P.m <= 0 ||
    P.g < 0 ||
    P.b < 0 ||
    P.rIMU < 0 ||
    P.Ts < 0.0001 ||
    P.Tair_K <= 0 ||
    P.Rair <= 0 ||
    P.pPivot_hPa <= 0 ||
    P.encoderPPR < 1 ||
    P.seed < 1 ||
    P.seed > 2147300000 ||
    d < 0.1 ||
    d > 120 ||
    !Number.isFinite(d)
  )
    throw Error('L, m, g, b, rIMU, Ts, Tair_K, Rair, pPivot_hPa, encoderPPR, seed, duration');
  for (const [k, vs] of Object.entries(opts)) if (!vs.includes(P[k])) throw Error(k);
  const c = config(P);
  if (!(c.gb > 0)) throw Error('gyroLPF1 / gyroBandwidthOverride');
  if (c.fc.some((x) => !Number.isFinite(x) || x < 0) || P.gyroBandwidthOverride < 0 || P.magBandwidth < 0) throw Error('internal bandwidth');
  if (c.phases.some((x, i) => x < 0 || x >= 1 / c.rates[i])) throw Error('phase ≥ 0 and < Ts_sensor');
  if (c.host.some((x) => x < 0 || x >= 0.5 / P.Ts)) throw Error('Arduino LPF: 0 ≤ fc < Nyquist');
  if (c.sigma.flat().some((x) => x < 0)) throw Error('σ ≥ 0');
  if (d * (c.rates.reduce((a, b) => a + b, 0) + 1 / P.Ts) > 400000) throw Error('Too many clock events (400 000 max)');
  return c;
}
const clip = (x, a, b) => Math.max(a, Math.min(b, x)),
  rand = (s) => {
    let t = 16807 * (s % 127773) - 2836 * Math.floor(s / 127773);
    return t > 0 ? t : t + 2147483647;
  };
function physical(P, Q, th, w) {
  const a = (-P.g / P.L) * Math.sin(th) - (P.b / (P.m * P.L * P.L)) * w,
    r = P.rIMU,
    R = mul(rz(th), Q),
    aW = mv(rz(th), [r * a, r * w * w, 0]),
    fW = [aW[0], aW[1] + P.g, 0],
    grav = trMul(R, [0, -P.g, 0]),
    acc = trMul(R, fW).map((x) => x / G0),
    gyro = trMul(R, [0, 0, w / D2R]),
    mag = trMul(R, P.Bworld_uT),
    h = -r * Math.cos(th),
    pr = P.pPivot_hPa * Math.exp((-P.g * h) / (P.Rair * P.Tair_K));
  return {
    th,
    w,
    a,
    R,
    acc,
    gyro,
    mag,
    pressure: [pr],
    aW,
    grav,
    fW,
    v: r * w,
    at: r * a,
    ac: r * w * w,
    E: [0.5 * P.m * (P.L * w) ** 2, P.m * P.g * P.L * (1 - Math.cos(th))],
  };
}
function simulate(P, d, c) {
  const Q = mul(mul(rz(P.yaw_deg * D2R), ry(P.pitch_deg * D2R)), rx(P.roll_deg * D2R));
  let t = 0,
    th = P.theta0_deg * D2R,
    w = P.omega0_deg * D2R,
    F = physical(P, Q, th, w);
  const period = c.rates.map((x) => 1 / x),
    phase = c.phases.map((x, i) => (Math.min(999999, Math.floor((x / period[i]) * 1e6 + 0.5)) * period[i]) / 1e6),
    counts = [0, 0, 0, 0],
    next = phase.slice();
  let hCount = 0,
    nextHost = 0;
  const discrete = c.fc.map((fc, i) => P.internalDigitalEquivalent && fc > 0 && fc <= c.rates[i] / 2);
  const cal = (F, t) => names.map((n, i) => F[n].map((x, j) => x * c.gain[i][j] + c.bias[i][j] + t * c.drift[i][j]));
  let u = cal(F, 0),
    y = u.map((x) => x.slice()),
    z = u.map((x) => x.slice());
  const N = 4 * 2 ** P.pressureAVG,
    boxcar = P.enableInternalFilters && P.pressureExplicitAverage;
  const historyT = [0],
    historyP = [u[3][0]];
  let histStart = 0;
  const chans = names.map((n, i) => ({
    truth: [],
    filter: [],
    chip: [],
    host: [],
    out: [],
    raw: [],
    age: [],
    stamp: -1,
    reg: null,
    rawReg: null,
    hostReg: null,
    hostOut: null,
    hostAge: -1,
    hostStamp: -1,
    hostRaw: null,
    rng: c.gain[i].map((_, j) => 1 + ((P.seed + 1000 * i + 7919 * (j + 1)) % 2147483646)),
  }));
  const kin = [],
    hostRows = [],
    clockTicks = [[], [], [], [], []];
  let enc = NaN;
  const dt = Math.min(0.002, Math.max(0.00015, Math.sqrt(P.L / Math.max(P.g, 1e-9)) / 100));
  let gridIndex = 0,
    nextGrid = 0;
  function avgAt(t) {
    if (!boxcar) return u[3][0];
    let sum = 0;
    for (let k = 0; k < N; k++) {
      let target = t - (k * period[3]) / N;
      if (target <= 0) {
        sum += historyP[0];
        continue;
      }
      let lo = histStart,
        hi = historyT.length - 1;
      while (lo + 1 < hi) {
        let m = (lo + hi) >> 1;
        if (historyT[m] <= target) lo = m;
        else hi = m;
      }
      let a = historyT[lo],
        b = historyT[hi];
      sum += b > a ? historyP[lo] + (historyP[hi] - historyP[lo]) * clip((target - a) / (b - a), 0, 1) : historyP[lo];
    }
    return sum / N;
  }
  function step(nt) {
    let h = nt - t;
    if (h <= EPS) return;
    const a = (x, v) => (-P.g / P.L) * Math.sin(x) - (P.b / (P.m * P.L * P.L)) * v;
    let k1 = w,
      l1 = a(th, w),
      k2 = w + (h * l1) / 2,
      l2 = a(th + (h * k1) / 2, w + (h * l1) / 2),
      k3 = w + (h * l2) / 2,
      l3 = a(th + (h * k2) / 2, w + (h * l2) / 2),
      k4 = w + h * l3,
      l4 = a(th + h * k3, w + h * l3);
    th += (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
    w += (h * (l1 + 2 * l2 + 2 * l3 + l4)) / 6;
    F = physical(P, Q, th, w);
    let newU = cal(F, nt);
    if (boxcar) {
      historyT.push(nt);
      historyP.push(newU[3][0]);
      newU[3][0] = avgAt(nt);
      while (histStart + 2 < historyT.length && historyT[histStart + 1] < nt - period[3]) histStart++;
    }
    for (let i = 0; i < 4; i++) {
      let fc = discrete[i] ? 0 : c.fc[i],
        k = TAU * fc * h,
        e = Math.exp(-k),
        ramp = k > 1e-7 ? 1 - (1 - e) / k : k / 2;
      for (let j = 0; j < y[i].length; j++) y[i][j] = fc > 0 ? e * y[i][j] + (1 - e) * u[i][j] + ramp * (newU[i][j] - u[i][j]) : newU[i][j];
    }
    u = newU;
    t = nt;
  }
  function atHost() {
    clockTicks[4].push(t);
    enc = (Math.floor((th / TAU) * P.encoderPPR + 0.5) * 360) / P.encoderPPR;
    let row = [t, th / D2R, w / D2R, F.a / D2R, enc, F.v, F.at, F.ac, ...F.aW, ...F.E, F.E[0] + F.E[1]];
    chans.forEach((ch, i) => {
      let valid = ch.stamp >= 0;
      ch.hostStamp = ch.stamp;
      ch.hostAge = valid ? t - ch.stamp : -1;
      if (valid) {
        ch.hostRaw = ch.rawReg.slice();
        // the Arduino turns the integer registers into units: one product in single-precision float, as on an UNO
        ch.hostReg = P.quantize ? ch.rawReg.map((v) => Math.fround(v * Math.fround(c.q[i]))) : ch.reg.slice();
        let a = Math.fround(pole(c.host[i], P.Ts));
        ch.hostOut = ch.hostOut ? ch.hostOut.map((x, j) => Math.fround(a * x + Math.fround(1 - a) * ch.hostReg[j])) : ch.hostReg.slice();
      }
      let bad = Array(c.gain[i].length).fill(NaN);
      ch.host.push([t, ...(ch.hostReg ?? bad)]);
      ch.out.push([t, ...(ch.hostOut ?? bad)]);
      ch.age.push([t, valid ? ch.hostAge * 1000 : NaN]);
      row.push(
        ...F[names[i]],
        ...(ch.hostReg ?? bad),
        ...(ch.hostOut ?? bad),
        ...(ch.hostRaw ?? bad),
        valid ? ch.hostStamp : NaN,
        valid ? ch.hostAge : NaN,
      );
    });
    hostRows.push(row);
  }
  function atChip(i) {
    const ch = chans[i],
      a = pole(discrete[i] ? c.fc[i] : 0, period[i]);
    z[i] = counts[i] === 0 || !discrete[i] ? y[i].slice() : z[i].map((x, j) => a * x + (1 - a) * y[i][j]);
    let reg = [],
      raw = [];
    for (let j = 0; j < z[i].length; j++) {
      let mid = rand(ch.rng[j]);
      ch.rng[j] = rand(mid);
      let noise = P.enableNoise ? Math.sqrt(-2 * Math.log(mid / 2147483647)) * Math.cos((TAU * ch.rng[j]) / 2147483647) * c.sigma[i][j] : 0;
      let n = clip(z[i][j] + noise, ...c.limits[i]),
        code = clip(Math.floor(n / c.q[i] + 0.5), i === 3 ? -8388608 : -32768, i === 3 ? 8388607 : 32767);
      reg.push(P.quantize ? code * c.q[i] : n);
      raw.push(code);
    }
    ch.reg = reg;
    ch.rawReg = raw;
    ch.stamp = t;
    ch.chip.push([t, ...reg]);
    ch.raw.push([t, ...raw]);
    clockTicks[i].push(t);
    counts[i]++;
    next[i] = phase[i] + counts[i] * period[i];
  }
  while (true) {
    let nt = Math.min(nextGrid, nextHost, ...next, d);
    step(nt);
    if (Math.abs(nextHost - t) < EPS) {
      atHost();
      nextHost = ++hCount * P.Ts;
    }
    for (let i = 0; i < 4; i++) if (Math.abs(next[i] - t) < EPS) atChip(i);
    if (Math.abs(nextGrid - t) < EPS || Math.abs(t - d) < EPS) {
      kin.push([t, th / D2R, w / D2R, F.a / D2R, F.v, F.at, F.ac, F.E[0], F.E[1], F.E[0] + F.E[1], ...F.aW]);
      chans.forEach((ch, i) => {
        ch.truth.push([t, ...F[names[i]]]);
        ch.filter.push([t, ...y[i]]);
      });
      nextGrid = ++gridIndex * dt;
    }
    if (t >= d - EPS) break;
  }
  // Step series end at the simulation horizon, preserving the last register value.
  for (const ch of chans)
    for (const k of ['chip', 'host', 'out', 'raw', 'age']) {
      let a = ch[k];
      if (a.length && a.at(-1)[0] < d - EPS) a.push([d, ...a.at(-1).slice(1)]);
    }
  return { P, d, c, Q, kin, chans, hostRows, clockTicks, period, phase, dt, fullCircle: kin.some((a) => Math.abs(a[1]) > 90) };
}
function floorIndex(a, t) {
  let l = 0,
    r = a.length;
  while (l < r) {
    let m = (l + r) >> 1;
    if (a[m][0] <= t + EPS) l = m + 1;
    else r = m;
  }
  return l - 1;
}
function fmt(x, n = 2) {
  return Number.isFinite(x) ? x.toFixed(n) : '—';
}
// ---------- mode 3: the estimators, as they would run on the Arduino ----------
// One pass over the Arduino samples (every Ts), every operation rounded to single precision (float on an UNO).
// Inputs: accelerometer [g] and gyroscope [°/s] after the Arduino conversion (and Arduino low-pass, if any).
// The mounting rotation Q is supposed known: the readings are turned back to the pendulum axes
// (X tangent, Y towards the axis, Z along the axis). Row: [t, θ true, encoder, θ gyro, θ acc raw, θ acc compensated,
// θ complementary, ω true, ω gyro, ω encoder, then the errors of columns 2-6, 8, 9 against the true values].
function estimate(s) {
  const f = Math.fround,
    P = s.P,
    Ts = f(P.Ts),
    A = s.chans[0].out,
    Gy = s.chans[1].out,
    r = f(est.rKnown ? P.rIMU : est.r),
    a = f(est.tau / (est.tau + P.Ts)),
    kAl = f(P.Ts / (0.015 + P.Ts)),
    DEG = f(D2R),
    G = f(G0),
    rows = [],
    sq = Array(7).fill(0),
    cnt = Array(7).fill(0);
  let thG = NaN,
    thC = NaN,
    wPrev = NaN,
    alF = f(0),
    encPrev = NaN;
  const near = (x, ref) => x + 360 * Math.round((ref - x) / 360);
  for (let k = 0; k < s.hostRows.length; k++) {
    const h = s.hostRows[k],
      thT = h[1],
      wT = h[2],
      enc = h[4];
    const row = [h[0], thT, enc, NaN, NaN, NaN, NaN, wT, NaN, k > 0 ? (enc - encPrev) / P.Ts : NaN];
    encPrev = enc;
    const ar = A[k].slice(1),
      gr = Gy[k].slice(1);
    if (ar.every(Number.isFinite) && gr.every(Number.isFinite)) {
      const an = mv(s.Q, ar).map(f),
        w = f(mv(s.Q, gr)[2]);
      if (Number.isFinite(wPrev)) alF = f(alF + kAl * f(f(w - wPrev) / Ts - alF)); // angular acceleration, low-pass 15 ms
      const wr = f(w * DEG),
        ref = Number.isFinite(thC) ? thC : 0,
        thN = near(f(Math.atan2(an[0], an[1]) / DEG), ref),
        thA = near(f(Math.atan2(f(an[0] - f(r * alF * DEG) / G), f(an[1] - f(r * wr * wr) / G)) / DEG), ref);
      thG = Number.isFinite(thG) ? f(thG + f(0.5) * f(w + wPrev) * Ts) : f(enc); // trapezoid; an integrator needs a starting value: the encoder angle at the first sample
      thC = Number.isFinite(thC) ? f(a * f(thC + w * Ts) + f(1 - a) * thA) : f(enc); // same start: the pendulum is held still before the release
      wPrev = w;
      row[3] = thG;
      row[4] = thN;
      row[5] = thA;
      row[6] = thC;
      row[8] = w;
    }
    [2, 3, 4, 5, 6, 8, 9].forEach((col, j) => {
      const e = row[col] - (col < 7 ? thT : wT);
      row.push(e);
      if (Number.isFinite(e)) {
        sq[j] += e * e;
        cnt[j]++;
      }
    });
    rows.push(row);
  }
  return { rows, rms: sq.map((v, j) => (cnt[j] ? Math.sqrt(v / cnt[j]) : NaN)), r, a };
}
