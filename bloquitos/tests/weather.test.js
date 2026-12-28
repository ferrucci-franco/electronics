// The special sources (js/weather.js): the weather and the energy of a site as functions of the instant.
// Run: node tests/weather.test.js
//
// The models are those of unditas' data generator (timeseries-explorer, src/generator/energy/), carried here so
// that a value depends on its instant only. REF holds values computed there, by unditas' own code, for four
// sites and starts: the port must give the same numbers, to the last bit, whatever the order it is asked in.
'use strict';
require('../js/expr.js'); require('../js/units.js'); require('../js/params.js'); require('../js/weather.js'); require('../js/blocks.js'); require('../js/eig.js'); require('../js/engine.js');
const BQ = globalThis.BQ, W = BQ.weather, BL = BQ.blocks, EN = BQ.engine;
let fails = 0, count = 0;
const ok = (name, v, x) => { count++; if (!v) { fails++; console.log('FAIL', name, x === undefined ? '' : JSON.stringify(x)); } };

const REF = [
  {"name":"Paris, 1 March, 6 days","o":{"date":"2026-03-01","hour":0,"seed":7,"lat":49,"cloud":0.6,"tMean":12,"tSwing":7.5,"tRange":8,"peak":5,"mean":7,"rated":2000,"demand":1500,"sens":"both","growth":2,"holidays":true},"t":[0,1728,12096,43200,98496,172800,226368,259200,312768,416448,516672],"v":{"temp":[4.782070857384381,4.556573146052418,4.057717827774852,9.579230104967623,5.480880744600856,5.941619623402718,13.682223285686781,5.949807758973256,14.807740614036721,12.066095240745899,7.716693547272598],"ghi":[0,0,0,131.55986134051312,0,0,353.5684592743909,0,357.52978860505203,0,0],"pv":[0,0,0,0.5203376983828563,0,0,2.4520354439330045,0,2.4354826857861007,0,0],"wind":[1.868927766571942,2.5450106634584992,2.1737842053092997,14.814944602092387,3.1640023097215235,2.9179139686819275,7.687852805211856,8.649269216924054,4.910623837754772,6.890416991346147,3.2191696688000433],"pwind":[0,0,0,2000,5.496230818573216,0,502.4994534696575,729.042447745972,107.48488578682725,352.9008335789055,7.478456250996687],"demand":[951.5169607059752,953.3693174873674,914.4929840374771,1094.083468007311,935.09560569167,962.4971537659742,1113.3727273362258,975.6827509581286,1115.9840746485982,1257.485955457826,967.6247974599088]}},
  {"name":"Papeete, 15 July 06:00, 3 days","o":{"date":"2026-07-15","hour":6,"seed":1,"lat":-17.5,"cloud":0.35,"tMean":26.5,"tSwing":1.5,"tRange":6,"peak":5,"mean":7,"rated":2000,"demand":1500,"sens":"both","growth":2,"holidays":true},"t":[0,864,6048,21600,49248,86400,113184,129600,156384,208224,258336],"v":{"temp":[22.10767463285353,22.19518627386018,22.877559740269152,25.30483695150699,23.773435231900375,22.395538221795693,25.804684657602465,25.193788215617886,21.969951288551496,26.211623364275667,22.844737364442096],"ghi":[0,0,42.84492504534382,157.5923971764787,0,0,279.2306095548406,0,0,58.754954964201325,0],"pv":[0,0,0.18225221493777233,0.6527760851424,0,0,1.1459865778738092,0,0,0.2457737942413969,0],"wind":[5.363216855768701,4.23108868411182,6.836374500747327,14.786151716814585,4.95459606459749,3.8016938456255946,4.422164086507173,4.3101478141912954,3.519817390067447,5.206078153527193,7.956757297688105],"pwind":[149.63912918306337,57.31384031714461,343.9211172236825,2000,111.25871135104249,32.85762505026318,69.93272838238315,62.40003376379544,19.526655522406646,134.15830260352922,560.5434434409302],"demand":[1014.5676553150994,1045.5001222757087,1246.7675875447264,1395.6752629880841,1388.995034344955,1021.5196962061976,1356.4940743261539,1416.4136860640563,921.8372087729718,1378.595553325321,825.2900164147718]}},
  {"name":"latitude 30, new year, 40 days","o":{"date":"2025-12-25","hour":0,"seed":123456789,"lat":30,"cloud":0.2,"peak":5,"mean":7,"rated":2000,"demand":1500,"sens":"both","growth":2,"holidays":true},"t":[0,8640,60480,216000,492480,1149120,1131840,1728000,1563840,2082240,3447360],"v":{"temp":[12.232098940796055,11.605655808674687,18.854144706436205,21.317770700460784,22.80647609562226,16.510107352628747,12.759059194512458,13.656118864681826,13.73918228620825,12.534272483710012,16.605152684416428],"ghi":[0,0,5.407190300913256,596.0641941857581,17.152299655156096,22.732627700622274,0,0,0,0,0],"pv":[0,0,0.023321521457276447,3.2914917893665443,0.07883710493996339,0.11284412426406142,0,0,0,0,0],"wind":[3.3947335394410567,4.627091505898341,9.945229699359224,13.137942847531177,18.238163290118454,7.929666576418174,3.276437977258908,4.455037810158845,10.165262531523128,5.914939375352745,6.714091019729574],"pwind":[14.252371434376157,84.73358869368192,1124.8192111505748,2000,2000,554.5142360010881,9.609302537814061,72.21722240048244,1203.2952665350952,211.57327769041342,324.1206718604046],"demand":[938.6839413597013,902.7071200257615,1095.984382399638,1147.2430687497215,1295.815763058173,1104.8144556115672,897.2127876714899,912.4071276950248,799.7058487197992,845.4209990259443,1090.1988375605129]}},
  {"name":"Montréal, a minute step","o":{"date":"2026-06-20","hour":10,"seed":42,"lat":45.5,"cloud":0.5,"tMean":7,"tSwing":15.5,"tRange":9,"peak":5,"mean":7,"rated":2000,"demand":1500,"sens":"both","growth":2,"holidays":true},"t":[0,60,420,1500,3420,2400,3600,7140],"v":{"temp":[21.311761385467097,21.3219272332382,21.38227893935719,21.556679736961215,21.842142417948562,21.694386867197853,21.867306492554622,22.30620863950947],"ghi":[229.21127476074236,231.43792054817942,245.04027379566853,282.4545712105629,322.43389089300433,290.5158431405326,314.59343815984226,232.87733602809487],"pv":[0.8578901132175417,0.8660020534890422,0.9154698563575482,1.0511033464362476,1.1952103742589049,1.0798741851616065,1.1665863736290307,0.8683660725359752],"wind":[1.671247625214158,1.8620968660001662,2.186728270153592,3.371741094820638,2.5408083591762556,3.6909708198192805,1.9389452557430251,2.782710623728686],"pwind":[0,0,0,13.324049349971151,0,27.375750468566277,0,0],"demand":[803.2018170711456,804.0298166907335,808.791207343217,821.0375401794323,836.1634169180899,829.0965609005127,837.2048503501583,847.7418675292231]}},
];
for (const r of REF) {
  const o = Object.assign({}, r.o, { startMs: W.startMs(r.o.date, r.o.hour) });
  for (const q of W.QUANT) {
    const f = W.make(q, o), back = r.t.map((_, i) => r.t.length - 1 - i), got = [];
    for (const i of back) got[i] = f(r.t[i]);                  // (asked from the last instant to the first)
    const again = r.t.map((t) => f(t));
    ok(r.name + ', ' + q + ': the numbers of unditas, bit for bit', got.every((v, i) => v === r.v[q][i]), got.map((v, i) => v - r.v[q][i]));
    ok(r.name + ', ' + q + ': the same when asked again, in the other order', again.every((v, i) => v === got[i]));
  }
}

// --- what the quantities are
const DAY = 86400, opt = (o) => Object.assign({ startMs: W.startMs('2026-06-21', 0), seed: 3, lat: 45, cloud: 0.3 }, o);
const scan = (f, t0, t1, n) => { let lo = Infinity, hi = -Infinity, sum = 0; for (let i = 0; i < n; i++) { const v = f(t0 + (t1 - t0) * (i + 0.5) / n); if (v < lo) lo = v; if (v > hi) hi = v; sum += v; } return { lo, hi, mean: sum / n }; };
{
  const g = W.make('ghi', opt()), pv = W.make('pv', opt({ peak: 5 })), T = W.make('temp', opt());
  ok('no sun at midnight, some at noon', g(0) === 0 && g(12 * 3600) > 50 && pv(0) === 0 && pv(12 * 3600) > 0, [g(0), g(12 * 3600)]);
  const s = scan(g, 0, 30 * DAY, 20000), p = scan(pv, 0, 30 * DAY, 20000);
  ok('irradiance: never negative, never above the sun outside the atmosphere', s.lo === 0 && s.hi < 1367 && s.hi > 600, s);
  ok('a PV of 5 kW: between 0 and the inverter (90 %)', p.lo === 0 && p.hi <= 4.5 + 1e-9 && p.hi > 2.5, p);
  ok('twice the panels, twice the power', Math.abs(W.make('pv', opt({ peak: 10 }))(11 * 3600) - 2 * pv(11 * 3600)) < 1e-9);
  const sum = scan(T, 0, 30 * DAY, 5000), win = scan(W.make('temp', opt({ startMs: W.startMs('2026-12-21', 0) })), 0, 30 * DAY, 5000);
  ok('at 45° north: warmer in June than in December', sum.mean > win.mean + 8, [sum.mean, win.mean]);
  const south = scan(W.make('temp', opt({ lat: -45 })), 0, 30 * DAY, 5000);
  ok('…and the other way round at 45° south', south.mean < sum.mean - 8, [south.mean, sum.mean]);
  ok('warmer in the afternoon than at the end of the night', scan(T, 14 * 3600, 16 * 3600, 20).mean > scan(T, 4 * 3600, 6 * 3600, 20).mean);
  ok('a clear sky gives more than a cloudy one', scan(W.make('ghi', opt({ cloud: 0.05 })), 0, 30 * DAY, 8000).mean > 1.3 * scan(W.make('ghi', opt({ cloud: 0.9 })), 0, 30 * DAY, 8000).mean);
}
{
  const v = W.make('wind', opt({ mean: 7 })), P = W.make('pwind', opt({ mean: 7, rated: 2000 }));
  const s = scan(v, 0, 365 * DAY, 60000), p = scan(P, 0, 365 * DAY, 60000);
  ok('wind: positive, of the mean asked over a year', s.lo >= 0 && Math.abs(s.mean - 7) < 0.9, s);
  ok('turbine: between 0 and its rated power, a plausible load factor', p.lo === 0 && p.hi === 2000 && p.mean / 2000 > 0.15 && p.mean / 2000 < 0.6, p);
  ok('more wind, more power', scan(W.make('pwind', opt({ mean: 9 })), 0, 365 * DAY, 30000).mean > p.mean);
  const d = W.make('demand', opt({ demand: 1500 })), sd = scan(d, 0, 365 * DAY, 40000);
  ok('demand: under its peak, never far below', sd.hi <= 1500 * 1.12 && sd.lo > 1500 * 0.25 && sd.hi > 1500 * 0.7, sd);
  // 2026-06-21 is a Sunday: the Wednesday after it asks for more at the same hour
  ok('a working day asks for more than a Sunday', d(3 * DAY + 11 * 3600) > d(11 * 3600), [d(11 * 3600), d(3 * DAY + 11 * 3600)]);
}
{
  const a = W.make('temp', opt()), b = W.make('temp', opt()), c = W.make('temp', opt({ seed: 4 }));
  ok('same seed, same weather; another seed, another one', a(5e5) === b(5e5) && a(5e5) !== c(5e5));
  // (the random weather is counted from the start, as in unditas: another start is another draw, of the same season)
  ok('another start: another draw of the same season', Math.abs(scan(W.make('temp', opt({ startMs: W.startMs('2026-06-24', 0) })), 0, 20 * DAY, 4000).mean - scan(a, 3 * DAY, 23 * DAY, 4000).mean) < 4);
  ok('the hour of the start counts', W.startMs('2026-06-21', 6) - W.startMs('2026-06-21', 0) === 6 * 3600e3);
  ok('a date that is not one: the default start', W.startMs('hello', 0) === W.startMs('2026-01-01', 0) && isFinite(W.startMs('', NaN)));
  ok('seven cities, each with its climate', W.CITIES.length === 7 && W.CITIES.every((x) => isFinite(x.lat) && x.cloud >= 0 && x.cloud <= 100 && isFinite(x.tMean)));
  ok('values out of range are brought back', isFinite(W.make('pv', opt({ lat: 500, cloud: 9, peak: -3 }))(4e4)));
  ok('an instant before the start still has a value', isFinite(a(-5 * DAY)) && isFinite(W.make('pv', opt())(-3 * DAY)) && isFinite(W.make('demand', opt())(-3 * DAY)) && isFinite(W.make('pwind', opt())(-3 * DAY)));
}

// --- the block « env »
let nid = 0;
const B = (type, p, extra) => { const b = BL.create(type, p); b.id = 'b' + (++nid); return Object.assign(b, extra || {}); };
const Wr = (a, ao, b, bi) => ({ from: [a.id, ao], to: [b.id, bi] });
function run(blocks, wires, tEnd, params, o) {
  const model = { blocks, wires, params: params || '', sim: { tEnd: String(tEnd), method: 'auto' } };
  const pm = BQ.params.build(model.params), r = EN.compile(model, Object.assign({ vals: pm.vals }, o || {}));
  if (!r.sys) return { errors: r.errors };
  const res = EN.simulate(r.sys, Object.assign({ tEnd }, o || {}));
  return { sys: r.sys, res, errors: r.errors, Y: (b) => res.Y[r.sys.signals.find((s) => s.block === b.id).idx] };
}
ok('the palette offers the six quantities, after the sources', JSON.stringify(BL.PALETTE.src.filter((x) => x[0] === 'env').map((x) => x[1].q)) === JSON.stringify(BL.ENV_Q) && BL.PALETTE.src[BL.SRC_KINDS.length][0] === 'env');
ok('each has a name, its units and its fields', BL.ENV_Q.every((q) => BL.ENV_NAME[q] && BL.ENV_UNITS[q].length && BL.ENV_UNITS[q][0][1] === 1 && BL.ENV_UNITS[q][0][2] === 0 && Array.isArray(BL.ENV_FIELDS[q]) && W.TAU[q] > 0));
ok('every field has a default and a unit of the app', BL.ENV_Q.every((q) => BL.ENV_SITE.concat(BL.ENV_FIELDS[q]).every(([k]) => k in BL.ENV_DEF && (BL.envFieldUnit(q, k) === '' || !BQ.units.parse(BL.envFieldUnit(q, k)).err))));
ok('the units a quantity can be given in are known to the app, of one kind', BL.ENV_Q.every((q) => BL.ENV_UNITS[q].every((u) => { const a = BQ.units.parse(u[0]), z = BQ.units.parse(BL.ENV_UNITS[q][0][0]); return !a.err && a.d.every((x, i) => x === z.d[i]) && Math.abs(u[1] * a.f / z.f - 1) < 1e-12; })));
for (const [q, days] of [['temp', 3], ['ghi', 2], ['pv', 7], ['wind', 2], ['pwind', 30], ['demand', 14]]) {
  const s = B('env', { q }), g = B('gain', { k: '1/3600' }), i = B('integ', { x0: '0' });
  const r = run([s, g, i], [Wr(s, 0, g, 0), Wr(g, 0, i, 0)], days * DAY);
  ok(q + ': simulates', !!r.sys && !r.res.error && !r.errors.length, r.errors || r.res.error);
  if (!r.sys) continue;
  const f = BL.envFn(s.p, (k) => +s.p[k]), T = r.res.t, Y = r.Y(s), yi = r.Y(i);
  ok(q + ': the output is the model at each instant kept', T.every((t, k) => Math.abs(Y[k] - f(t)) <= 1e-9 * Math.max(1, Math.abs(Y[k]))));
  let sum = 0; const n = days * 8640; for (let k = 0; k < n; k++) sum += f((k + 0.5) * 10) * 10 / 3600;
  ok(q + ': its integral over ' + days + ' days, within 0.3 % of a fine sum (no cloud, no gust stepped over)', Math.abs(yi[yi.length - 1] - sum) <= 3e-3 * Math.abs(sum), [yi[yi.length - 1], sum]);
}
{
  // units: the numbers follow; a parameter with a unit of the kind is read in that unit
  const k = B('env', { q: 'temp', unit: 'K' }), c = B('env', { q: 'temp' }), w = B('env', { q: 'pv', unit: 'W' }), kw = B('env', { q: 'pv' }), par = B('env', { q: 'pv', peak: 'Pc', hour: 'h0' }), ref = B('env', { q: 'pv', peak: '8', hour: '6' });
  const r = run([k, c, w, kw, par, ref], [], DAY, 'Pc = 8000 [W]\nh0 = 6 [h]');
  ok('kelvin = °C + 273.15', !!r.sys && r.Y(k).every((v, i) => Math.abs(v - r.Y(c)[i] - 273.15) < 1e-9));
  ok('W = 1000 × kW', r.Y(w).every((v, i) => Math.abs(v - 1000 * r.Y(kw)[i]) < 1e-9));
  ok('Pc = 8000 [W] as the peak power is 8 kW; h0 = 6 [h] is six o\'clock', r.Y(par).every((v, i) => v === r.Y(ref)[i]) && Math.max(...r.Y(par)) > 1);
  const b = B('env', { q: 'pv' }); b.unit = 'MW'; BL.envUnitTyped(b);
  ok('a unit of the list typed on the block: the numbers follow', b.p.unit === 'MW' && BL.envUnit(b.p)[1] === 1e-3);
  b.unit = 'kW'; BL.envUnitTyped(b); ok('…back to the first: nothing kept', b.p.unit === '');
  b.unit = 'apples'; BL.envUnitTyped(b); ok('any other text is only a label', b.p.unit === '');
}
{
  // what is wrong is said on its field
  const e = (p) => run([B('env', p)], [], DAY).errors.map((x) => x.code + ':' + x.param);
  ok('a latitude beyond the polar circles', e({ q: 'pv', lat: '80' }).includes('between:lat'), e({ q: 'pv', lat: '80' }));
  ok('a name that is not defined', e({ q: 'pv', peak: 'nope' }).some((x) => /:peak$/.test(x)), e({ q: 'pv', peak: 'nope' }));
  ok('a date that is not one', e({ q: 'temp', date: 'tomorrow' }).includes('envdate:date'));
  ok('a field the quantity does not read is not checked', e({ q: 'temp', peak: 'nope', mean: '-4' }).length === 0, e({ q: 'temp', peak: 'nope', mean: '-4' }));
  ok('the wind does not read the sky', e({ q: 'wind', cloud: '900', tMean: 'x' }).length === 0);
  ok('an empty optional field is its default; an empty required one is said', e({ q: 'pv', tilt: '', tMean: '' }).length === 0 && e({ q: 'pv', peak: '' }).length > 0);
}
{
  // two blocks, one weather; the eigenvalues of a model stay available with such a source
  const g = B('env', { q: 'ghi', lat: '-17.5', cloud: '35' }), p = B('env', { q: 'pv', lat: '-17.5', cloud: '35', peak: '1' });
  const r = run([g, p], [], 2 * DAY);
  const G = r.Y(g), Pv = r.Y(p);
  ok('same site and seed: the PV produces when the sun shines, and only then', G.every((v, i) => (v > 5) === (Pv[i] > 0) || v <= 5 && Pv[i] < 0.01));
  const s = B('env', { q: 'temp' }), sm = B('sum', { signs: '+-' }), gn = B('gain', { k: '1/3600' }), it = B('integ', { x0: '20' });
  const m = run([s, sm, gn, it], [Wr(s, 0, sm, 0), Wr(it, 0, sm, 1), Wr(sm, 0, gn, 0), Wr(gn, 0, it, 0)], 2 * DAY);
  ok('a room that follows the outdoor temperature with a time constant of an hour', !!m.sys && !m.res.error && Math.abs(m.Y(it)[m.Y(it).length - 1] - m.Y(s)[m.Y(s).length - 1]) < 3);
  ok('the solver is told not to step over the weather, and the model keeps its eigenvalues', m.sys.hstep <= W.TAU.temp / 2 && m.sys.hcap === Infinity);
}

console.log(fails ? fails + ' FAILED of ' + count : 'weather and energy sources: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
