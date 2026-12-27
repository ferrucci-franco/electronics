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
for (const f of ['expr', 'units', 'params', 'blocks', 'eig', 'engine']) require(path.join(ROOT, 'js', f + '.js'));
const BQ = globalThis.BQ, BL = BQ.blocks;
const SITE = 'https://ferrucci-lab.com/bloquitos/';

/** type -> [ports, when they are not simply those of the default block ; what it does] */
const NOTES = {
  src: ['0 > 1', 'source: see the kinds below'],
  sum: ['n > 1', 'one sign per input: `"signs": "+-"` has two inputs, `"++-"` three'],
  gain: [null, 'y = k·u'],
  prod: [null, 'y = in0 · in1'],
  div: [null, 'y = in0 / in1'],
  fn: ['n > 1, n = 1 to 4', 'expression of `u` (with `"n": "2"` or more: `u1`, `u2`…), of `t` and of the parameters'],
  seuil: [null, '1 if u > s (with `"op": "<"`: if u < s), else 0'],
  commut: [null, 'switch: in1 > s ? in0 : in2 (in1 is the control)'],
  integ: ['1 > 1; 2 > 1 with `reset`', 'integrator, initial value `x0`. `lim: true` stops the state at `lo` and `hi`. `reset: true` adds an input 1: when it crosses zero upwards the state goes to `rv`'],
  ss: ['by its text', 'state equations: see below'],
  deriv: [null, 'derivative; `"mode": "filt"` = s/(τs + 1) (avoid: rule 5)'],
  tf: [null, 'transfer function, coefficients by decreasing power of s, separated by spaces; parameters allowed. `ic`: initial values y(0), y′(0)… (only when the numerator is a constant; empty = zero)'],
  tdelay: [null, 'pure delay: y(t) = u(t − tau); `y0` before'],
  delay: [null, 'z⁻¹: one period `Ts` late; `y0` first'],
  delayn: [null, 'z⁻ⁿ: n periods `Ts` late'],
  zoh: [null, 'sample and hold, every `Ts`'],
  sat: [null, 'saturation between `lo` and `hi` (see `sym` below)'],
  dz: [null, 'dead zone between `lo` and `hi` (see `sym` below)'],
  sign: [null, '−1, 0 or 1'],
  abs: [null, 'absolute value'],
  minmax: [null, 'the smaller of its two inputs (`"op": "max"`: the larger)'],
  relay: [null, 'hysteresis: the output is `yh` once u > `uh`, `yl` once u < `ul`; `init`: `low` or `high`'],
  table: [null, 'linear interpolation between points `x y; x y; …`; outside: `const` (last value) or `slope`'],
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
function build(date) {
  const tpl = fs.readFileSync(path.join(__dirname, 'llms.template.md'), 'utf8');
  const parts = { SITE, DATE: date, BLOCKS: blocksTable(), SOURCES: sourcesTable(), FUNCTIONS: '`' + Object.keys(BQ.expr.FN).join(' ') + '`' };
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
module.exports = { build, current, NOTES, SRC_NOTES, SITE };
