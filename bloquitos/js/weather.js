/* Bloquitos — the weather and the energy of a site, as functions of the instant: what the « special sources »
 * give (air temperature, solar irradiance, production of a PV array, wind speed, production of a wind turbine,
 * electricity demand of a city).
 *
 *   BQ.weather.make(quantity, options) -> f(t)        t: seconds since the start instant; one number
 *
 * SYNTHETIC DATA, FOR LEARNING. Not measured, not a typical meteorological year: nothing to size an
 * installation with. The models are those of unditas (timeseries-explorer, src/generator/energy/ and
 * docs/data-generator.md, where the references are): the same seed, the same site and the same start give the
 * same numbers here and in its « Create data » page (tests/weather.test.js holds values computed there).
 *
 * Why it suits a simulator: nothing here walks from one sample to the next. Every random part is a FIELD —
 * independent standard normals at knots τ seconds apart, each a function of (seed, stream, number of the knot)
 * only, joined between two knots with the weights cos(πu/2) and sin(πu/2) — so a value depends on its instant
 * and on nothing else: a solver may ask for any instant, in any order, as often as it likes.
 *
 * Local solar time: no longitude, no time zone, no equation of time. The sun is highest at 12:00 every day.
 *
 * The models, in a line each (the constants are in the code):
 *   temperature   mean + seasons + the day (warmest at 14:30; a clear day swings more) + weather of the days
 *                 (bounded) + a breeze of hours
 *   irradiance    clear sky of Haurwitz (1945) × a clearness that depends on the type of the day (clear, partly
 *                 cloudy, overcast: a Markov chain of days) and on a field of minutes to hours
 *   PV            plane tilted towards the equator (Erbs 1982 for the diffuse share, isotropic sky), cell
 *                 temperature from NOCT, power coefficient γ, losses, clipped at the inverter's rating
 *   wind          a field with memory from 2 min to 4 days, mapped onto a Weibull(k, c); daily and seasonal cycle
 *   turbine       the cubic power curve between cut-in and rated speed, flat up to cut-out
 *   demand        the shape of a day (working day, weekend) × season × (1 + noise) + heating and cooling terms
 *                 per kelvin (degree-days), growing by a rate a year */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const DAY = 86400, RAD = Math.PI / 180, HALF_PI = Math.PI / 2, TWO32 = 4294967296;

  // ---------------------------------------------------------------------------------------------------
  // Random numbers that are functions of (seed, stream, index): integer hashes and the five exact operations
  // (unditas, src/expr/noise.js)
  // ---------------------------------------------------------------------------------------------------
  const LOGC = Array.from({ length: 16 }, (_, k) => 2 / (2 * k + 1));
  const COSC = (() => { const out = []; let f = 1; for (let k = 1; k <= 11; k++) { f *= (2 * k - 1) * (2 * k); out.push((k % 2 ? -1 : 1) / f); } return out; })();
  function mix32(x) { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; }
  const rowHash = (i) => mix32(i >>> 0);
  function noiseKey(seed, stream, word) {
    const lo = seed >>> 0, hi = Math.floor(seed / TWO32) >>> 0;
    let k = mix32(lo ^ 0x9e3779b9);
    k = mix32((k ^ hi) + 0x7f4a7c15);
    k = mix32((k + Math.imul(stream + 1, 0x85ebca6b)) >>> 0);
    k = mix32((k + Math.imul(word + 1, 0xc2b2ae35)) >>> 0);
    return k >>> 0;
  }
  const keys = (n, seed, stream) => Array.from({ length: n }, (_, w) => noiseKey(seed, stream, w));
  function randAt(a, k0, k1) { const w0 = mix32(a ^ k0), w1 = mix32(a ^ k1); return ((w0 >>> 5) * 67108864 + (w1 >>> 6)) / 9007199254740992; }
  function randnAt(a, k0, k1, k2) {
    const w0 = mix32(a ^ k0), w1 = mix32(a ^ k1), w2 = mix32(a ^ k2);
    const g = w0 === 0 ? 32 : 31 - Math.clz32(w0 & -w0), m = (TWO32 + w1 + 0.5) / 8589934592, t = (1 - m) / (1 + m), t2 = t * t;
    let s = LOGC[15];
    for (let k = 14; k >= 0; k--) s = LOGC[k] + t2 * s;
    const e = g * Math.LN2 + t * s, p = (((w2 >>> 1) + 0.5) / 2147483648) * HALF_PI, p2 = p * p;
    let c = COSC[10];
    for (let k = 9; k >= 0; k--) c = COSC[k] + p2 * c;
    c = 1 + p2 * c;
    const r = Math.sqrt(2 * e) * c;
    return (w2 & 1) ? -r : r;
  }

  // ---------------------------------------------------------------------------------------------------
  // Fields (unditas, src/generator/energy/field.js)
  // ---------------------------------------------------------------------------------------------------
  /** A field of correlation time tau: a function of t (s), standard normal at every instant. */
  function field(tau, seed, stream) {
    const K = keys(3, seed, stream);
    let knot = NaN, a = 0, b = 0;
    return (t) => {
      const pos = t / tau, k = Math.floor(pos);
      if (k !== knot) { a = randnAt(rowHash(k), K[0], K[1], K[2]); b = randnAt(rowHash(k + 1), K[0], K[1], K[2]); knot = k; }
      const u = (pos - k) * HALF_PI;
      return Math.cos(u) * a + Math.sin(u) * b;
    };
  }
  /** Several fields added, [tau, weight] each: the weights are scaled so that the sum is standard normal. */
  function mixed(octaves, seed, stream) {
    const norm = Math.sqrt(octaves.reduce((s, o) => s + o[1] * o[1], 0)) || 1;
    const fs = octaves.map((o, i) => field(o[0], seed, stream * 16 + i)), ws = octaves.map((o) => o[1] / norm);
    return (t) => { let s = 0; for (let i = 0; i < fs.length; i++) s += ws[i] * fs[i](t); return s; };
  }
  const uniformAt = (index, seed, stream) => { const K = keys(2, seed, stream); return randAt(rowHash(index), K[0], K[1]); };
  /** Φ, to about 1e-7 (Abramowitz & Stegun 26.2.17) */
  function normalCdf(z) {
    const x = Math.abs(z), k = 1 / (1 + 0.2316419 * x);
    const tail = 0.3989422804014327 * Math.exp(-0.5 * x * x) * k * (0.319381530 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429))));
    return z >= 0 ? 1 - tail : tail;
  }
  /** Γ(x), x > 0 (Lanczos, g = 7) */
  function gamma(x) {
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    const y = x - 1, t = y + 7.5;
    let a = c[0];
    for (let i = 1; i < 9; i++) a += c[i] / (y + i);
    return Math.sqrt(2 * Math.PI) * Math.pow(t, y + 0.5) * Math.exp(-t) * a;
  }

  // ---------------------------------------------------------------------------------------------------
  // The calendar and the sun (unditas, src/generator/energy/solar.js)
  // ---------------------------------------------------------------------------------------------------
  function dayOfYear(epochDay) { const d = new Date(epochDay * 86400000); return Math.floor((epochDay * 86400000 - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000) + 1; }
  const weekdayOf = (epochDay) => (((epochDay + 3) % 7) + 7) % 7;                                    // 0 Monday … 6 Sunday
  const declination = (n) => 23.45 * RAD * Math.sin((2 * Math.PI * (284 + n)) / 365);                 // Cooper (1969)
  const cosZenith = (lat, delta, hour) => Math.sin(lat) * Math.sin(delta) + Math.cos(lat) * Math.cos(delta) * Math.cos(15 * RAD * (hour - 12));
  const clearSkyGhi = (cosZ) => (cosZ > 0 ? 1098 * cosZ * Math.exp(-0.057 / cosZ) : 0);                // Haurwitz (1945)
  const OVER_IRRADIANCE = 1.1;
  // the shares of clear, partly cloudy and overcast days for a cloudiness (0…1); a day repeats the one before
  // with probability 0.6
  const CLOUDS = [[0, [0.86, 0.11, 0.03]], [0.2, [0.66, 0.24, 0.10]], [0.5, [0.36, 0.36, 0.28]], [0.8, [0.14, 0.31, 0.55]], [1, [0.04, 0.22, 0.74]]];
  function dayTypeShares(cloud) {
    const c = Math.min(1, Math.max(0, Number(cloud) || 0));
    for (let i = 1; i < CLOUDS.length; i++) if (c <= CLOUDS[i][0]) { const [c0, a] = CLOUDS[i - 1], [c1, b] = CLOUDS[i], u = (c - c0) / (c1 - c0); return a.map((s, k) => s + u * (b[k] - s)); }
    return CLOUDS[CLOUDS.length - 1][1];
  }
  const DAY_TYPES = [
    { base: 0.93, swing: 0.07, bias: 2.2, width: 0.6, octaves: [[3 * 3600, 1]] },
    { base: 0.32, swing: 0.76, bias: 0.15, width: 0.22, octaves: [[5 * 60, 0.75], [40 * 60, 0.65], [3 * 3600, 0.35]] },
    { base: 0.16, swing: 0.3, bias: -0.6, width: 0.7, octaves: [[20 * 60, 0.45], [2 * 3600, 0.9]] },
  ];
  /** The type of day number i from the first day (0 clear, 1 partly cloudy, 2 overcast): a chain, kept as it grows. */
  function dayTyper(cloud, seed) {
    const shares = dayTypeShares(cloud), draw = (u) => (u < shares[0] ? 0 : u < shares[0] + shares[1] ? 1 : 2), got = [];
    return (i) => {
      if (!(i >= 0)) i = 0;
      for (let d = got.length; d <= i; d++) got.push(d > 0 && uniformAt(d, seed, 1) < 0.6 ? got[d - 1] : draw(uniformAt(d, seed, 2)));
      return got[i];
    };
  }
  const defaultTilt = (lat) => Math.min(60, Math.max(10, Math.round(Math.abs(lat))));
  function diffuseFraction(kt) { return kt <= 0.22 ? 1 - 0.09 * kt : kt > 0.8 ? 0.165 : 0.9511 + kt * (-0.1604 + kt * (4.388 + kt * (-16.638 + kt * 12.336))); }   // Erbs, Klein & Duffie (1982)
  function planeOfArray(ghi, cosZ, cosTheta, n, tilt) {
    if (!(ghi > 0) || !(cosZ > 0)) return 0;
    if (tilt === 0) return ghi;
    const extra = 1361 * (1 + 0.033 * Math.cos((2 * Math.PI * n) / 365)) * cosZ, diffuse = ghi * diffuseFraction(Math.min(1, ghi / extra)), beam = ghi - diffuse, ct = Math.cos(tilt);
    return (cosTheta > 0 ? (beam * cosTheta) / Math.max(cosZ, 0.052) : 0) + (diffuse * (1 + ct)) / 2 + (ghi * 0.2 * (1 - ct)) / 2;
  }

  // ---------------------------------------------------------------------------------------------------
  // The climate of a site (unditas, src/generator/energy/climate.js): annual mean (°C), half the gap between
  // the warmest and the coldest month (K), mean daily range (K). Typical normals, rounded: orders of magnitude.
  // ---------------------------------------------------------------------------------------------------
  const CITIES = [
    { id: 'papeete', lat: -17.5, cloud: 35, tMean: 26.5, tSwing: 1.5, tRange: 6 },
    { id: 'singapore', lat: 1.5, cloud: 65, tMean: 27.5, tSwing: 1, tRange: 6.5 },
    { id: 'capeTown', lat: -34, cloud: 25, tMean: 17, tSwing: 4.5, tRange: 9 },
    { id: 'buenosAires', lat: -34.5, cloud: 40, tMean: 18, tSwing: 7, tRange: 9.5 },
    { id: 'montreal', lat: 45.5, cloud: 50, tMean: 7, tSwing: 15.5, tRange: 9 },
    { id: 'paris', lat: 49, cloud: 60, tMean: 12, tSwing: 7.5, tRange: 8 },
    { id: 'stockholm', lat: 59.5, cloud: 60, tMean: 7.5, tSwing: 10.5, tRange: 7 },
  ];
  const half = (v) => Math.round(v * 2) / 2;
  /** The climate of a latitude with no city: halfway between a maritime and a continental curve. */
  function climateRule(lat) { const g = 1 - Math.exp(-Math.pow(lat / 42, 2)); return { tMean: half(27.5 - 0.0058 * lat * lat), tSwing: half(((0.6 + 7 * g) + (1 + 19 * g)) / 2), tRange: 8 }; }
  const DAY_SWING = [1.15, 1, 0.7], DAY_OFFSET = [0.5, 0, -0.5];
  const weatherSigma = (cl) => 0.5 + 0.2 * cl.tSwing;
  const hinge = (x) => (x > 30 ? x : 1.5 * Math.log1p(Math.exp(x / 1.5)));                             // a smooth max(0, x), in K
  const logistic = (x) => 1 / (1 + Math.exp(-x));
  const bump = (hour, mu, sigma) => Math.exp(-0.5 * Math.pow((hour - mu) / sigma, 2));

  // the demand of a city (unditas, src/generator/energy/city.js)
  const SENS = { heating: { heat: 0.022, cool: 0.003 }, cooling: { heat: 0.003, cool: 0.028 }, both: { heat: 0.016, cool: 0.022 }, mild: { heat: 0.004, cool: 0.004 } };
  const HEAT_BELOW = 15, COOL_ABOVE = 22, DAY_LEVEL = [1, 1, 1, 1, 1, 0.93, 0.88], SEASON = 0.04, HOLIDAYS = [[1, 1], [5, 1], [12, 25]];
  function dayShape(hour, late) {
    late = late || 0;
    const up = logistic((hour - (6.5 + 2 * late)) / 0.9), down = 1 - logistic((hour - 21.8) / 0.75), night = 0.6 + 0.04 * Math.cos((2 * Math.PI * (hour - 22)) / 24);
    return night + (0.94 - night) * up * down - 0.05 * up * down * (1 - bump(hour, 9.5, 2.2) * (1 - late)) + 0.07 * bump(hour, 19.3, 1.4) - 0.03 * bump(hour, 14.5, 1.6);
  }
  const isHoliday = (epochDay) => { const d = new Date(epochDay * 86400000); return HOLIDAYS.some(([m, day]) => d.getUTCMonth() + 1 === m && d.getUTCDate() === day); };
  function referenceFactor(sens, cl) {
    const s = SENS[sens], spread = weatherSigma(cl), cold = cl.tMean - cl.tSwing - 0.2 * cl.tRange - spread, hot = cl.tMean + cl.tSwing + 0.45 * cl.tRange + spread;
    const winter = (1 + SEASON) * dayShape(19.3) + s.heat * hinge(HEAT_BELOW - cold) + s.cool * hinge(cold - COOL_ABOVE);
    const summer = (1 - SEASON) * dayShape(15) + s.cool * hinge(hot - COOL_ABOVE) + s.heat * hinge(HEAT_BELOW - hot);
    const evening = (1 - SEASON) * dayShape(19.3) + s.cool * hinge(hot - 0.25 * cl.tRange - COOL_ABOVE);
    return 1 / Math.max(winter, summer, evening);
  }

  // ---------------------------------------------------------------------------------------------------
  // What is asked for, made sound: every number present and in range
  // ---------------------------------------------------------------------------------------------------
  const num = (v, fallback, lo, hi) => { const x = Number(v); return v !== undefined && v !== null && v !== '' && isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback; };
  const QUANT = ['temp', 'ghi', 'pv', 'wind', 'pwind', 'demand'];
  /** The start instant: a date « YYYY-MM-DD » and an hour (local solar time), as milliseconds since the epoch. */
  function startMs(date, hour) {
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(date == null ? '' : date).trim());
    const ms = m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
    return (isFinite(ms) ? ms : Date.UTC(2026, 0, 1)) + Math.round(num(hour, 0, 0, 24) * 3600) * 1000;
  }
  function options(o) {
    o = o || {};
    const lat = num(o.lat, 48.9, -66, 66), rule = climateRule(lat);
    const cutIn = num(o.cutIn, 3, 0, 20), vRated = Math.max(cutIn + 0.5, num(o.vRated, 12, 1, 40));
    return {
      startMs: isFinite(+o.startMs) ? +o.startMs : Date.UTC(2026, 0, 1), seed: Math.floor(num(o.seed, 1, 0, 9007199254740991)),
      lat, cloud: num(o.cloud, 0.5, 0, 1),
      tMean: num(o.tMean, rule.tMean, -15, 32), tSwing: num(o.tSwing, rule.tSwing, 0, 25), tRange: num(o.tRange, rule.tRange, 2, 18),
      peak: num(o.peak, 5, 0, 1e6), tilt: num(o.tilt, defaultTilt(lat), 0, 90), inverter: num(o.inverter, 0.9, 0.1, 2), gamma: num(o.gamma, -0.4, -1, 0), noct: num(o.noct, 45, 20, 80), losses: num(o.losses, 14, 0, 50),
      mean: num(o.mean, 7, 0.5, 30), k: num(o.k, 2, 1, 4), rated: num(o.rated, 2000, 0, 1e7), cutIn, vRated, cutOut: Math.max(vRated + 0.5, num(o.cutOut, 25, 2, 60)),
      demand: num(o.demand, 1500, 0.001, 1e7), sens: SENS[o.sens] ? o.sens : 'heating', growth: num(o.growth, 1, -5, 10), holidays: !!o.holidays,
    };
  }

  /** f(t) of a quantity: 'temp' °C · 'ghi' W/m² · 'pv' in the unit of `peak` · 'wind' m/s · 'pwind' in the unit of
   *  `rated` · 'demand' in the unit of `demand`. Options: see options() above; `cloud` is a share (0…1). */
  function make(q, oIn) {
    const p = options(oIn), seed = p.seed, s0 = p.startMs / 1000, firstDay = Math.floor(s0 / DAY), south = p.lat < 0, lat = p.lat * RAD;
    const typeOf = dayTyper(p.cloud, seed);
    // ---- the air temperature
    const weather = field(3 * DAY, seed, 5), breeze = field(3 * 3600, seed, 6), sigma = weatherSigma(p), halfRange = p.tRange / 2;
    let tDay = NaN, seasonal = 0, swT = 1, ofT = 0, swB = 1, ofB = 0;
    const temp = (t) => {
      const sec = s0 + t, d = Math.floor(sec / DAY);
      if (d !== tDay) {
        tDay = d;
        seasonal = p.tSwing * Math.cos((2 * Math.PI * (dayOfYear(d) - (south ? 20 : 201))) / 365);
        const ty = typeOf(d - firstDay), bf = d > firstDay ? typeOf(d - firstDay - 1) : ty;
        swT = DAY_SWING[ty]; ofT = DAY_OFFSET[ty]; swB = DAY_SWING[bf]; ofB = DAY_OFFSET[bf];
      }
      const hour = (sec - d * DAY) / 3600;
      let sw = swT, of = ofT;
      if (hour < 9 && swT !== swB) { const taken = 1 / (1 + Math.exp(-(hour - 4) / 0.8)); sw = taken * swT + (1 - taken) * swB; of = taken * ofT + (1 - taken) * ofB; }   // (a day takes over around 04:00, smoothly)
      return p.tMean + seasonal + halfRange * sw * Math.cos((2 * Math.PI * (hour - 14.5)) / 24) + sigma * 2 * Math.tanh(weather(t) / 2) + 0.5 * Math.tanh(breeze(t) / 2) + of;
    };
    if (q === 'temp') return temp;
    // ---- the sun
    if (q === 'ghi' || q === 'pv') {
      const sky = DAY_TYPES.map((ty, i) => mixed(ty.octaves, seed, 10 + i));
      const tilt = p.tilt * RAD, planeLat = lat + (south ? tilt : -tilt), cellRise = (p.noct - 20) / 800, gam = p.gamma / 100, derate = 1 - p.losses / 100, rating = p.inverter * p.peak;
      let sDay = NaN, delta = 0, ti = 0, nYear = 1;
      const sun = (t, power) => {
        const sec = s0 + t, d = Math.floor(sec / DAY);
        if (d !== sDay) { sDay = d; nYear = dayOfYear(d); delta = declination(nYear); ti = typeOf(d - firstDay); }
        const hour = (sec - d * DAY) / 3600, cosZ = cosZenith(lat, delta, hour), clear = clearSkyGhi(cosZ);
        if (!(clear > 0)) return 0;
        const ty = DAY_TYPES[ti], out = 1 / (1 + Math.exp(-(sky[ti](t) + ty.bias) / ty.width)), ghi = clear * Math.min(OVER_IRRADIANCE, ty.base + ty.swing * out);
        if (!power) return ghi;
        const poa = ghi > 0 ? planeOfArray(ghi, cosZ, cosZenith(planeLat, delta, hour), nYear, tilt) : 0, cell = temp(t) + cellRise * poa;
        const pw = p.peak * (poa / 1000) * (1 + gam * (cell - 25)) * derate;
        return pw <= 0 ? 0 : pw > rating ? rating : pw;
      };
      return q === 'ghi' ? (t) => sun(t, false) : (t) => sun(t, true);
    }
    // ---- the wind
    if (q === 'wind' || q === 'pwind') {
      const z = mixed([[4 * DAY, 0.62], [DAY, 0.5], [3 * 3600, 0.45], [20 * 60, 0.3], [2 * 60, 0.22]], seed, 1), scale = p.mean / gamma(1 + 1 / p.k), inv = 1 / p.k, in3 = Math.pow(p.cutIn, 3), r3 = Math.pow(p.vRated, 3);
      let wDay = NaN, seas = 0;
      const wind = (t) => {
        const sec = s0 + t, d = Math.floor(sec / DAY);
        if (d !== wDay) { wDay = d; seas = 0.12 * Math.cos((2 * Math.PI * (dayOfYear(d) - (south ? 197 : 15))) / 365); }
        const hour = (sec - d * DAY) / 3600, c = scale * (1 + seas + 0.1 * Math.cos((2 * Math.PI * (hour - 15)) / 24));
        return c * Math.pow(-Math.log(Math.max(1e-12, 1 - normalCdf(z(t)))), inv);
      };
      if (q === 'wind') return wind;
      return (t) => { const v = wind(t); return !(v >= p.cutIn) || v >= p.cutOut ? 0 : v >= p.vRated ? p.rated : p.rated * (v * v * v - in3) / (r3 - in3); };
    }
    // ---- the demand of a city
    if (q === 'demand') {
      const s = SENS[p.sens], ref = p.demand * referenceFactor(p.sens, p), noise = mixed([[6 * 3600, 0.6], [2 * DAY, 0.8]], seed, 40), rate = Math.log(1 + p.growth / 100) / (365 * DAY);
      const kindOf = (d) => (p.holidays && isHoliday(d) ? 6 : weekdayOf(d));
      let cDay = NaN, level = 1, late = 0, levelB = 1, lateB = 0, season = 1;
      return (t) => {
        const sec = s0 + t, d = Math.floor(sec / DAY);
        if (d !== cDay) { cDay = d; const k = kindOf(d), kb = kindOf(d - 1); level = DAY_LEVEL[k]; late = k >= 5 ? 1 : 0; levelB = DAY_LEVEL[kb]; lateB = kb >= 5 ? 1 : 0; season = 1 + SEASON * Math.cos((2 * Math.PI * (dayOfYear(d) - (south ? 172 : 355))) / 365); }
        const hour = (sec - d * DAY) / 3600, T = temp(t);
        let shape = dayShape(hour, late) * level;
        if (hour < 8 && (level !== levelB || late !== lateB)) { const taken = logistic((hour - 3) / 0.6); shape = taken * shape + (1 - taken) * dayShape(hour, lateB) * levelB; }
        return ref * Math.exp(rate * t) * (shape * season * (1 + 0.015 * 2 * Math.tanh(noise(t) / 2)) + s.heat * hinge(HEAT_BELOW - T) + s.cool * hinge(T - COOL_ABOVE));
      };
    }
    return () => NaN;
  }
  /** The shortest time over which a quantity changes by itself (s): a solver must not step over it. */
  const TAU = { temp: 3 * 3600, ghi: 5 * 60, pv: 5 * 60, wind: 2 * 60, pwind: 2 * 60, demand: 1800 };

  BQ.weather = { QUANT, CITIES, SENS: Object.keys(SENS), TAU, make, options, startMs, climateRule, defaultTilt, dayOfYear, dayTypeShares, field, mixed, normalCdf, gamma };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
