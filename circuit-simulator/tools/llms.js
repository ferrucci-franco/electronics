#!/usr/bin/env node
/* Circuit simulator — writes llms.txt, the guide for AI assistants that is published beside the app.
 *
 *   node tools/llms.js            writes ../llms.txt
 *   node tools/llms.js --check    exit code 1 if ../llms.txt is not what would be written
 *
 * The prose is tools/llms.template.md. The tables come from the code: the parts, their terminals (js/reader.js gives
 * their names), their values with unit and default (js/components.js, js/digital.js), where their terminals are on
 * the grid at each rotation. What a part is, is said here, in NOTES — one line for every type: tests/llms.test.js
 * fails for a type that has none, for a note left for a type that is gone, and when llms.txt is not up to date. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const D = require('./check.js').load(), C = D.comp, R = D.reader;
const SITE = 'https://ferrucci-lab.com/circuit-simulator/';

/** type -> what it is (the names between back quotes are its values, or its terminals) */
const NOTES = {
  resistor: 'resistance `R`',
  capacitor: 'capacitance `C`; `V0`: its voltage at t = 0, + on terminal `1`',
  inductor: 'inductance `L`; `I0`: its current at t = 0, entering by terminal `1`',
  vsource: 'voltage source, `V` between `+` and `-`. `wave`: `dc` constant; `sine`, `tri`, `saw`: `V` ± `amp` at the frequency `f`; `square`: `V` during `duty` % of each period, `lo` for the rest',
  isource: 'current source: `I` flows inside it from `in` to `out` (it leaves by `out`). `wave`, `amp`, `lo`, `duty`, `f`: as for `vsource`',
  lamp: 'incandescent lamp that takes `Pn` at `Vn`; `lmodel: "real"`: its resistance rises as it heats; `look`: how it is drawn',
  depv: 'dependent voltage source: `k` times what the sensor named by `ctrl` reads (a `vsense`: V/V; an `isense`: Ω). `sat: true`: its output stays between `smin` and `smax`',
  depi: 'dependent current source, from `in` to `out` inside: `k` times what the sensor named by `ctrl` reads (a `vsense`: S; an `isense`: A/A). `sat`, `smin`, `smax`: as for `depv`',
  isense: 'current sensor: a wire that reads the current entering by `+`. A dependent source or a switch reads it: they give its name',
  vsense: 'voltage sensor: reads V(`+`) − V(`-`) and takes no current. A dependent source or a switch reads it: they give its name',
  ammeter: 'ammeter: a wire that shows the current entering by `+`. In series',
  voltmeter: 'voltmeter: takes no current, shows V(`+`) − V(`-`). In parallel',
  switch: 'switch, `closed` or not. `drive`: `man` (by hand); `clk`: closed during `duty` % of each period 1/`f` (`start: "off"`: open first); `sync`: follows the switch named by `link` (`rel`: `same` or `inv`); `volt`: closed while the `vsense` named by `ctrl` reads above its threshold (`when: "lo"`: below; `th: "set"`: the threshold is `vth`)',
  spdt: 'changeover switch: `C` is joined to `A` (`pos: "a"`) or to `B`. `drive` and the rest: as for `switch` (closed = on `A`)',
  button: 'push button: closed while it is held (`nc: "nc"`: open while it is held)',
  diode: 'diode, conducts from `A` to `K`. `model`: `ideal`; `cvd` (drop `Vf`, then `rd` in series); `exact` (Shockley: `Is`, `N`). `bd: true`: it breaks down in reverse at `Vbr`',
  schottky: 'Schottky diode: as `diode`, with a lower drop',
  zener: 'Zener diode: in reverse (`K` positive) it holds `Vz` (`rz` in series); forward as a diode. `model`: `ideal`, `cvd`, `exact`',
  led: 'LED, lights from `A` to `K`: drop `Vf`; a warning above `Imax`. `color` sets its light and, when `Vf` is not given, its drop',
  rgbled: 'RGB LED: three LEDs `R`, `G`, `B` with one common terminal `COM` (`common: "cc"`: their cathodes; `ca`: their anodes)',
  pot: 'potentiometer: `R` between `A` and `B`, the wiper `W` at the fraction `alpha` of the way from `A` (`taper: "log"`: audio taper); `ctl`: how it is drawn',
  ground: 'ground, the reference of the voltages. By nodes: no part, the node `GND`',
  opamp: 'ideal op-amp (no supply terminals). `sat: true`: its output stays between `Vneg` and `Vpos`',
  bjt: 'bipolar transistor, `pol`: `npn` or `pnp`. `model`: `simple` (`beta`, `Vbe`, `Vcesat`) or `em` (Ebers-Moll: `Is`, `betaR`, `VA`)',
  mosfet: 'MOSFET, `pol`: `nmos` or `pmos`. `model`: `sw` (a switch: on beyond `Vth`, then `Ron`) or `sq` (square law: `K`, `lambda`)',
  acv: 'AC source: `Vrms` between `+` and `-`, phase `ph` in degrees, at the frequency of the sheet',
  src3: 'three-phase source: line voltage `U` (RMS). `conn`: `Y` (star, with its neutral `N`) or `D` (delta: no terminal `N`); `seq`: `dir` or `inv`; `ph` in degrees',
  load3: 'three-phase load, `conn`: `Y` (with `N`) or `D` (no `N`). `def: "Z"`: each phase is `R` (`zt: "R"`), `R` and `L` in series (`RL`) or `R` and `C` in series (`RC`); `def: "plate"`: it takes `Pn` at `Un` with the power factor `cos` (`qk`: `ind` or `cap`)',
  plate1: 'single-phase load given by its plate: `Pn` at `Un`, power factor `cos` (`qk`: `ind` or `cap`)',
  bank3: 'bank of capacitors, `conn`: `Y` or `D`. `mode: "Q"`: `Qc` at `Un`; `mode: "C"`: `C` in each phase',
  motor: 'induction motor given by its plate: `Pn` on the shaft, efficiency `eta`, power factor `cosn`, at `Un`; `load`: how loaded it is. `phs: "1"`: single-phase (terminals `L1` and `L2`)',
  nlload: 'appliance that distorts the current, `Pn` at `Un`. `preset`: `led`, `cfl`, `psu` (a power supply) or `inc` (an incandescent lamp, which does not)',
  analyzer: 'power analyser: reads the voltages on `L1`, `L2`, `L3`, `N`; `I1`, `I2`, `I3` take the leads of its clamps',
  clamp: 'current clamp of the analyser. It sits on a wire of the drawing: it cannot be written by nodes',
  din: 'input the person sets: a switch (`bits: 1`) or a number of `bits` bits; `val`: its value',
  dbtn: 'push button: 1 while it is held',
  dclk: 'clock of frequency `f`',
  dconst: 'constant: `val`, on `bits` bits',
  dout: 'output: a lamp (`bits: 1`) or a display',
  dnot: 'NOT, bit by bit',
  dmux: 'multiplexer: `out` is `d0` when `sel` is 0, `d1` when it is 1. With the value `sel: 2`: four inputs `d0` to `d3` and a terminal `sel` of 2 bits',
  dadd: 'adder: `S` = `A` + `B` + `C0`, `C` is the carry. `C0` may be left unconnected (0)',
  dneg: 'the opposite (two\'s complement)',
  dsplit: 'splitter: joins the wires of its pieces into the bus `bus`, or splits the bus. `ranges: "0:3, 4:7"` makes two pieces, whose terminals are named `0:3` and `4:7` (bit 0 is the lowest)',
  dlatch: 'D latch: `Q` follows `D` while `EN` is 1',
  dff: 'D flip-flop: `Q` takes `D` at each rising edge of `CLK`',
  dreg: 'register: at each rising edge of `CLK`, `Q` takes `D` if `EN` is 1. `EN` (1) and `RST` (0) may be left unconnected; `RST` at 1 clears it',
  dcnt: 'counter: one more at each rising edge of `CLK`; with `LOAD` at 1 it takes `VALUE` instead; `RST` at 1 clears it. `LOAD`, `VALUE` and `RST` may be left unconnected',
  drom: 'memory that is only read: `DATA` is the word number `ADDR` of the list `data` (`abits` bits of address, `dbits` bits a word)',
  dand: 'AND gate of `n` inputs (`in1`, `in2`…), bit by bit',
  dor: 'OR gate of `n` inputs, bit by bit',
  dnand: 'NAND gate of `n` inputs, bit by bit',
  dnor: 'NOR gate of `n` inputs, bit by bit',
  dxor: 'XOR gate of `n` inputs, bit by bit',
};

const make = (type, props) => ({ id: 'x', type, name: '', x: 0, y: 0, rot: 0, flip: false, props: Object.assign(C.defaults(type), props || {}) });
const val = (v) => (typeof v === 'string' ? JSON.stringify(v) : Array.isArray(v) ? JSON.stringify(v) : String(v));
const cell = (s) => String(s).replace(/\|/g, '\\|');
/** The values of a type, as they are written: `key: default` unit (the choices). */
function values(type) {
  const out = [];
  for (const d of C.TYPES[type].props) {
    if (d.show && d.show.length === 0) continue;                    // (never shown: the app sets it — the frequency of the sheet)
    let s = '`' + d.key + ': ' + val(d.def) + '`';
    if (d.type === 'select') { const o = d.vals || d.options || []; s += o.length ? ' (' + o.join(', ') + ')' : ' (a name)'; }
    else if (d.type === 'slider') s += ' (0 to 1)';
    else if (typeof d.unit === 'string' && d.unit) s += ' ' + d.unit;
    out.push(s);
  }
  return out.join(', ') || '—';
}
const terminals = (type) => R.pinNames(make(type)).map(n => '`' + n + '`').join(' ');
function table(types) {
  const rows = ['| type | terminals | values (defaults) | what it is |', '|---|---|---|---|'];
  for (const t of types) rows.push(`| \`${t}\` | ${cell(terminals(t))} | ${cell(values(t))} | ${cell(NOTES[t] || '?')} |`);
  return rows.join('\n');
}
const TYPES = Object.keys(C.TYPES);
const ANALOG = TYPES.filter(t => C.sheetOK(t, 'analog') && t !== 'ground');
const DIGITAL = TYPES.filter(t => C.sheetOK(t, 'digital'));
const POWER = TYPES.filter(t => C.TYPES[t].power);
const POWER_TOO = TYPES.filter(t => C.POWER_TOO.has(t) && t !== 'ground');
/** Where the terminals are, for a part at (0, 0), at each of the four rotations; the types that share a shape on one line. */
function geometry() {
  const groups = new Map();
  for (const t of TYPES) {
    const names = R.pinNames(make(t));
    const at = (rot) => C.terminals(Object.assign(make(t), { rot })).map(([x, y], j) => names[j] + ' (' + x + ', ' + y + ')').join(' ');
    const key = C.terminals(make(t)).join(';');
    if (!groups.has(key)) groups.set(key, { types: [], names: new Set(), rows: [0, 1, 2, 3].map(at), t });
    const g = groups.get(key);
    g.types.push(t); g.names.add(names.join(' '));
  }
  const rows = ['| types | rot 0 | rot 1 | rot 2 | rot 3 |', '|---|---|---|---|---|'];
  for (const g of groups.values()) {
    // (types of one shape whose terminals have other names: their place in the list is what counts)
    const cells = g.names.size > 1 ? [0, 1, 2, 3].map(rot => C.terminals(Object.assign(make(g.t), { rot })).map(([x, y], j) => (j + 1) + ' (' + x + ', ' + y + ')').join(' ')) : g.rows;
    rows.push('| ' + g.types.map(t => '`' + t + '`').join(' ') + ' | ' + cells.map(cell).join(' | ') + ' |');
  }
  return rows.join('\n');
}
function build(date) {
  const tpl = fs.readFileSync(path.join(__dirname, 'llms.template.md'), 'utf8');
  const parts = { SITE, DATE: date, ANALOG: table(ANALOG), DIGITAL: table(DIGITAL), POWER: table(POWER), POWERTOO: POWER_TOO.map(t => '`' + t + '`').join(', '), GEOMETRY: geometry() };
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
module.exports = { build, current, NOTES, SITE, ANALOG, DIGITAL, POWER, POWER_TOO, values, terminals };
