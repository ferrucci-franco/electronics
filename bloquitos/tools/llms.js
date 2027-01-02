#!/usr/bin/env node
/* Bloquitos — writes llms.txt, the guide for AI assistants that is published beside the app.
 *
 *   node tools/llms.js            writes ../llms.txt
 *   node tools/llms.js --check    exit code 1 if ../llms.txt is not what would be written
 *
 * The prose is tools/llms.template.md. The tables come from the code: the blocks, their ports and the defaults of
 * their parameters (js/blocks.js), the kinds of source, the functions of an expression (js/expr.js). What a block
 * does is said here, in NOTES — one line for every type: tests/llms.test.js fails for a block that has none, for a
 * note left for a block that is gone, and when llms.txt is not up to date. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine']) require(path.join(ROOT, 'js', f + '.js'));
const BQ = globalThis.BQ, BL = BQ.blocks;
const SITE = 'https://ferrucci-lab.com/bloquitos/';

/** type -> [ports, when they are not simply those of the default block ; what it does] */
const NOTES = {
  src: ['0 > 1', 'source: see the kinds below'],
  env: ['0 > 1', 'weather or energy of a site, as a function of time: the quantity is `q`; see the quantities below'],
  sum: ['n > 1', 'one sign per input: `"signs": "+-"` has two inputs, `"++-"` three'],
  gain: [null, 'y = k·u'],
  prod: [null, 'y = in0 · in1'],
  div: [null, 'y = in0 / in1'],
  fn: ['n > 1, n = 1 to 4', 'expression of `u` (with `"n": "2"` or more: `u1`, `u2`…), of `t` and of the parameters'],
  ifelse: ['n > 1, n = 1 to 4', 'a function by cases: `m` conditions (1 to 3), read from top to bottom; the first one that holds gives the output: `c1` ? `y1` : `c2` ? `y2` : `c3` ? `y3` : `els`. Expressions of `u` (or `u1`, `u2`…), of `t` and of the parameters; comparisons `<  <=  >  >=  ==  !=`, AND, OR, XOR, NOT. `pre`: up to 6 intermediate values, one line each (`"pre": "Re = rho*u*D/mu\\nf0 = 64/Re"`), each may use those above it, computed only when the case that holds needs them; their names must differ from the parameters and from the name of the output. Prefer it to products of comparisons'],
  stop: [null, 'no output: ends the run at the instant u > s (with `"op": "<"`: u < s)'],
  seuil: [null, '1 if u > s (with `"op": "<"`: if u < s), else 0'],
  commut: [null, 'switch: in1 > s ? in0 : in2 (in1 is the control)'],
  integ: ['1 > 1; 2 > 1 with `reset`; 3 > 1 with `reset` and `"rby": "in"`', 'integrator, initial value `x0`. `lim: true` stops the state at `lo` and `hi`. `reset: true` adds an input 1: when it crosses zero upwards the state goes to `rv`, a formula of `x` (its own value just before), `t` and the parameters. With `"rby": "in"` the new value is read on input 2 instead, as it was just before the event: this is how two masses that collide exchange their speeds. Resets that come closer and closer (-0.8*x, again and again) pile up at one instant and the run stops there; with `rest: true` the output is held instead at the value they tend to, once a reset changes it by less than `reps` (`1e-3`), until the input changes sign'],
  ss: ['by its text', 'state equations: see below'],
  deriv: [null, 'derivative; `"mode": "filt"` = s/(τs + 1) (avoid: rule 5)'],
  tf: [null, 'transfer function, coefficients by decreasing power of s, separated by commas; parameters allowed. `ic`: initial values y(0), y′(0)… (only when the numerator is a constant; empty = zero)'],
  tdelay: [null, 'pure delay: y(t) = u(t − tau); `y0` before'],
  delay: [null, 'z⁻¹: one period `Ts` late; `y0` first'],
  delayn: [null, 'z⁻ⁿ: n periods `Ts` late'],
  zoh: [null, 'sample and hold, every `Ts`'],
  sat: [null, 'saturation between `lo` and `hi` (see `sym` below)'],
  dz: [null, 'dead zone between `lo` and `hi` (see `sym` below)'],
  sign: [null, '−1, 0 or 1'],
  abs: [null, 'absolute value'],
  minmax: [null, 'the smaller of its two inputs (`"op": "max"`: the larger)'],
  rate: [null, 'rate limiter: the output follows the input but rises at most at `up` and falls at most at `dn` (both positive, per second)'],
  play: [null, 'backlash of total width `gap`: when the input reverses, the output waits until the gap is taken up; `y0`: output at the start'],
  quant: [null, 'quantizer: rounds to multiples of `q`; `how`: "round" or "floor"'],
  relay: [null, 'hysteresis: the output is `yh` once u > `uh`, `yl` once u < `ul`; `init`: `low` or `high`'],
  table: [null, 'linear interpolation between points `x, y; x, y; …`; outside: `const` (last value) or `slope`'],
  sub: ['those of its interior', 'a box: it holds the diagram `defs[def]`; see « Boxes » below'],
  inp: [null, 'only inside a box: one of its inputs, called by its `name`'],
  outp: [null, 'only inside a box: one of its outputs, called by its `name`'],
  fric: [null, 'dry friction: in0 = speed (straight from an `integ`), in1 = applied force; the output is the friction force'],
};
const SRC_NOTES = {
  echelon: 'step: `before` until `t0`, `after` from then on',
  constante: 'constant',
  rampe: '`v0` until `t0`, then rising by `slope` per second',
  sinus: '`off` + `A`·sin(2π·`f`·(t − `t0`) + `phi`), `phi` in degrees; `"mode": "T"` to give the period `T` instead of `f`; `one: true`: one period only',
  creneau: 'square wave from `t0`: period `T`, duty `r` in %; `one: true`: one period only',
  trapeze: 'rise `tr`, plateau `pw`, fall `tf`, period `T`; `one: true`: one only',
  impulsion: 'pulse of height `H` from `t0`, lasting `d`',
  bruit: 'noise, one value per period `Ts`; `law`: `gauss` (`mean`, `sigma`) or `unif` (`lo`, `hi`)',
  tableau: 'points typed one by one: `t` and `y` are two lists of the same length, separated by semicolons (`"t": "0; 10; 30"`, `"y": "0; Q; Q/2"`); each item is a number, a parameter or an expression. `how`: "lin" (straight lines between the points) or "hold" (stairs: each value is kept until the next point). `tu`: the unit of the numbers of `t` ("ms", "s", "min", "h", "d"; `sim.tEnd` stays in seconds). Two points at the same `t` make a jump. Before the first point and after the last one the value is held. Use it for a profile given by a few points; for a long measurement, the kind below',
  fichier: 'a table of data: `data` holds the text of a CSV (a line of names, then `time,value` rows, numbers with a point), `ct` and `cv` the columns of the time and of the value (from 1), `tu` the unit of the times ("ms", "s", "min", "h", "d"), `how`: "lin" or "hold" between two points, `zero`: true to start at t = 0',
  formule: 'any expression of `t`',
};
const val = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));
const defs = (p, skip) => Object.keys(p).filter((k) => !(skip || []).includes(k)).map((k) => '`' + k + ': ' + val(p[k]).replace(/\|/g, '\\|') + '`').join(', ');

function blocksTable() {
  const rows = ['| type | in > out | p (defaults) | meaning |', '|---|---|---|---|'];
  for (const type of Object.keys(BL.DEFS)) {
    const n = NOTES[type] || [null, '?'], b = BL.create(type, type === 'src' ? { kind: 'echelon' } : {});
    const ports = n[0] || BL.nin(b) + ' > ' + BL.nout(b);
    const p = type === 'src' ? '`kind` + its fields' : type === 'ss' ? '`mode`, `in`, `out`, `nl`, `lin`' : defs(BL.DEFS[type].p) || '—';
    rows.push(`| \`${type}\` | ${ports} | ${p} | ${n[1]} |`);
  }
  return rows.join('\n');
}
function sourcesTable() {
  const rows = ['| kind | fields (defaults) | meaning |', '|---|---|---|'];
  for (const k of BL.SRC_KINDS) rows.push(`| \`${k}\` | ${defs(BL.SRC_DEF[k])} | ${SRC_NOTES[k] || '?'} |`);
  return rows.join('\n');
}
// what a special source gives, by quantity, and what each of its fields is
const ENV_NOTES = {
  temp: 'outdoor air temperature: the season, day and night, the weather from one day to the next',
  ghi: 'solar irradiance on a horizontal plane: the path of the sun for the latitude and the date, and the clouds',
  pv: 'power of a photovoltaic installation of `peak` kW: tilted panels, their heating, the losses, the limit of the inverter',
  wind: 'wind speed at hub height: calm and windy days, gusts, a windier season (winter of the hemisphere of `lat`)',
  pwind: 'power of a wind turbine of `rated` kW: the wind speed through its power curve',
  demand: 'electricity demand of a city or a country, of peak `dem` MW: hours of the day, week and weekend, heating and cooling with the temperature',
};
const ENV_FIELD_NOTES = {
  lat: 'latitude of the site (south: negative)', cloud: 'share of cloudy sky', hour: 'hour of the start (local solar time)', seed: 'seed of the random weather: same seed, same weather',
  tMean: 'mean temperature of the year (empty: from the latitude)', tSwing: 'summer – winter swing, ± (empty: from the latitude)', tRange: 'day – night range (empty: from the latitude)',
  peak: 'peak power of the panels', tilt: 'tilt of the panels, facing the equator (empty: from the latitude)', inv: 'power of the inverter, in % of the peak power', loss: 'losses of the installation', gam: 'effect of the temperature of the cells on the power', noct: 'temperature of the cells in normal operation (NOCT)',
  mean: 'mean wind speed of the year', k: 'Weibull shape of the wind speeds', rated: 'rated power of the turbine', vin: 'cut-in wind speed', vr: 'rated wind speed', vout: 'cut-out wind speed',
  dem: 'peak of the demand', growth: 'growth of the demand per year',
};
function envTable() {
  const rows = ['| q | output | fields it reads, beside the site | default name | meaning |', '|---|---|---|---|---|'];
  for (const q of BL.ENV_Q) {
    const U = BL.ENV_UNITS[q], own = BL.ENV_FIELDS[q].map((f) => '`' + f[0] + '`').concat(q === 'demand' ? ['`sens`', '`hol`'] : []).join(', ') || '—';
    rows.push(`| \`${q}\` | ${U[0][0]}${U.length > 1 ? ' (or, with `unit`: ' + U.slice(1).map((u) => u[0]).join(', ') + ')' : ''} | ${own} | \`${BL.ENV_NAME[q]}\` | ${ENV_NOTES[q]} |`);
  }
  rows.push('', '| field | default | allowed | in | meaning |', '|---|---|---|---|---|');
  const seen = new Set();
  for (const q of BL.ENV_Q) for (const [k, lo, hi] of BL.ENV_SITE.concat(BL.ENV_FIELDS[q])) {
    if (seen.has(k)) continue; seen.add(k);
    const size = k === 'peak' || k === 'rated' || k === 'dem';
    rows.push(`| \`${k}\` | ${val(BL.ENV_DEF[k])} | ${lo} to ${hi} | ${size ? BL.envFieldUnit(k === 'peak' ? 'pv' : k === 'rated' ? 'pwind' : 'demand', k) : BL.envFieldUnit(q, k) || '—'} | ${ENV_FIELD_NOTES[k] || '?'} |`);
  }
  return rows.join('\n');
}
function build(date) {
  const tpl = fs.readFileSync(path.join(__dirname, 'llms.template.md'), 'utf8');
  const parts = { SITE, DATE: date, BLOCKS: blocksTable(), SOURCES: sourcesTable(), ENV: envTable(), FUNCTIONS: '`' + Object.keys(BQ.expr.FN).join(' ') + '`' };
  return tpl.replace(/\{\{([A-Z]+)\}\}/g, (m, k) => { if (!(k in parts)) throw new Error('llms: no part « ' + k + ' »'); return parts[k]; });
}
/** The date written in the guide is that of its last change: the one already there is kept while nothing else moves. */
function current() {
  const file = path.join(ROOT, 'llms.txt'), old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const d = (/of the app \((\d{4}-\d{2}-\d{2})\)/.exec(old) || [])[1];
  if (d && build(d) === old) return { text: old, old, file };
  return { text: build(new Date().toISOString().slice(0, 10)), old, file };
}
if (require.main === module) {
  const c = current();
  if (process.argv.includes('--check')) { if (c.text !== c.old) { console.error('llms.txt is not up to date: run node tools/llms.js'); process.exit(1); } console.log('llms.txt is up to date'); }
  else { fs.writeFileSync(c.file, c.text); console.log('llms.txt written: ' + c.text.length + ' characters'); }
}
module.exports = { build, current, NOTES, SRC_NOTES, ENV_NOTES, ENV_FIELD_NOTES, SITE };
