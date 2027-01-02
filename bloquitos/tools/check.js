#!/usr/bin/env node
/* Bloquitos — checks a diagram with the app's own code, and prints its share link.
 *
 *   node tools/check.js diagram.json            (the JSON alone, or a message that holds it)
 *   node tools/check.js diagram.json --json     the same findings as JSON, for a program
 *
 * For whoever writes a diagram outside the app — an AI assistant following llms.txt, above all: what the app would
 * not read (js/reader.js), what its parameters and its blocks refuse (the engine), the units that do not agree
 * (js/dims.js, as warnings), then one simulation and the
 * range of every signal, in SI. Exit code 1 when something is wrong. No npm: Node 18 or later.
 * Beside the app (this repository, or a copy of the site) it uses ../js. Alone, it downloads those files from
 * the site into a temporary folder (BLOQUITOS_URL to take them elsewhere). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const NEED = ['ranges', 'expr', 'units', 'params', 'weather', 'filesrc', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'reader', 'dims', 'simrun', '../library/std'];
const SITE = (process.env.BLOQUITOS_URL || 'https://ferrucci-lab.com/bloquitos/').replace(/\/?$/, '/');

async function appFolder() {
  const here = path.join(__dirname, '..', 'js');
  if (NEED.every((f) => fs.existsSync(path.join(here, f + '.js')))) return here;
  const dir = path.join(os.tmpdir(), 'bloquitos-check', 'js');
  for (const d of [dir, path.join(dir, '..', 'library')]) fs.mkdirSync(d, { recursive: true });
  for (const f of NEED) {
    const r = await fetch(SITE + 'js/' + f + '.js');
    if (!r.ok) throw new Error('cannot download ' + SITE + 'js/' + f + '.js (' + r.status + ')');
    fs.writeFileSync(path.join(dir, f + '.js'), await r.text());
  }
  return dir;
}

/** Everything the app would say of a diagram: { ok, errors, warnings, signals, link }. `BQ`: the app's modules. */
function check(BQ, text) {
  const errors = [], warnings = [], en = (code, args) => { BQ.missing.clear(); const s = BQ.tIn(code, 'en', ...(args || [])); const miss = BQ.missing.size; BQ.missing.clear(); return miss ? code + (args && args.length ? ' ' + JSON.stringify(args) : '') : s; };
  const raw = BQ.reader.parse(text);
  if (!raw) return { ok: false, errors: ['not a Bloquitos diagram: the JSON must be an object with "app": "bloquitos" and a "blocks" list'], warnings, signals: [], link: null };
  const { model: m, finds } = BQ.reader.read(raw);
  for (const f of finds) errors.push(BQ.reader.text(f, 'en'));
  const whole = [m, ...Object.values(m.defs || {})];                       // the diagram, and what is inside its boxes (js/sub.js)
  for (const c of whole) for (const b of c.blocks) b.p = Object.assign({}, BQ.blocks.DEFS[b.type].p, b.type === 'ss' ? BQ.blocks.ssMigrate(b.p) : b.p);
  // (a block inside a box: « b2/i4 »)
  const label = (id) => { const p = String(id).split('/'), c = BQ.sub.at(m, p.slice(0, -1)), b = c && c.blocks.find((x) => x.id === p[p.length - 1]); return b ? `block "${id}" (${b.type === 'src' ? 'src ' + b.p.kind : b.type}${b.name ? ', ' + b.name : ''})` : 'the diagram'; };
  const pm = BQ.params.build(m.params || '');
  for (const [k, d] of Object.entries(m.defs || {})) for (const L of BQ.params.build(d.params || '').Ls) for (const [list, out] of [[L.errs, errors], [L.warns || [], warnings]]) for (const e of list) out.push(`defs "${k}", parameters, line ${L.i + 1} «${L.raw.trim()}»: ${en('err_' + e.code, e.args)}`);
  for (const L of pm.Ls) for (const [list, out] of [[L.errs, errors], [L.warns || [], warnings]]) for (const e of list) out.push(`parameters, line ${L.i + 1} «${L.raw.trim()}»: ${en('err_' + e.code, e.args)}`);
  // (as app.normalize: a file that does not say « si » follows the rule of today only when that changes nothing of it)
  m.ui = Object.assign({}, m.ui);
  if (typeof m.ui.si !== 'boolean') { try { m.ui.si = !BQ.dims.matters(m); } catch (ex) { m.ui.si = false; } if (!m.ui.si) warnings.push('units: "ui" has no "si": true. The numbers written in the blocks are then computed as they are, not converted from the unit of their block. Add "si": true to "ui", and remove any factor written to convert units by hand'); }
  // the units (js/dims.js): what the app shows in yellow — unless the diagram turns the checking off
  const F = BQ.sub.flat(m, pm.vals, pm.defs), U = BQ.dims.infer(F, pm);      // the boxes opened: what is simulated
  if (!(m.ui && m.ui.units === false)) for (const w of F.warns.concat(U.warns)) warnings.push(`units, ${label(w.block)}: ${BQ.dims.text(w, 'en')}`);
  // the sweep and the units of the plots: the app says nothing when it cannot follow them, it goes on without
  if (m.sweep && m.sweep.on && m.sweep.more !== undefined && !(Array.isArray(m.sweep.more) && m.sweep.more.length <= 3)) errors.push('sweep.more must be a list of one to three other parameters, each {"key", "mode", "from", "to", "n"}: a sweep changes four parameters at most');
  const sws = m.sweep && m.sweep.on ? [m.sweep].concat(Array.isArray(m.sweep.more) ? m.sweep.more.slice(0, 3) : []) : [];
  if (!BQ.simrun) require(path.join(__dirname, '..', 'js', 'simrun.js'));       // (a test that loads the app its own way)
  { const n = sws.length ? BQ.simrun.sweepList(m).map((q) => BQ.simrun.sweepValues(q, sws.length).length).reduce((a, b) => a * b, 1) : 0;
    if (n > BQ.simrun.MAXRUNS) errors.push(`sweep: ${n} simulations (one for each combination of the values), the app makes ${BQ.simrun.MAXRUNS} at most: give fewer values ("n")`);
    else if (n > BQ.simrun.ASK) warnings.push(`sweep: ${n} simulations (one for each combination of the values): past ${BQ.simrun.ASK} the app waits for the user to press « Simuler »`); }
  if (new Set(sws.map((q) => (q.box || '') + '/' + q.key)).size < sws.length) errors.push('sweep: the same parameter is given twice');
  for (const sw of sws) {
    const nums = pm.Ls.filter((L) => L.isNum && !L.errs.length).map((L) => L.name);
    if (!sw.box && !nums.includes(sw.key)) errors.push(`sweep.key "${sw.key == null ? '' : sw.key}" is not a parameter given by a number: ${nums.join(', ') || '—'}`);
    if (sw.mode === 'liste') { if (new Set(String(sw.txt).split(';').map((x) => parseFloat(x.replace(',', '.'))).filter(isFinite)).size < 2) errors.push('sweep.txt must hold two values or more, separated by semicolons: "1; 2; 5"'); }
    else if (sw.mode !== undefined && sw.mode !== 'plage') errors.push(`sweep.mode "${sw.mode}" does not exist: plage or liste`);
    else if (!isFinite(sw.from) || !isFinite(sw.to) || sw.from === sw.to) errors.push('sweep.from and sweep.to must be two different numbers');
  }
  for (const [key, u] of Object.entries((m.plots && m.plots[0] && m.plots[0].du) || {})) {
    const [id, k] = (F.alias && F.alias.get(key)) || [key.slice(0, key.lastIndexOf(':')), +key.slice(key.lastIndexOf(':') + 1)], q = F.blocks.some((b) => b.id === id) ? U.of(id, k) : null;
    const to = BQ.units.parse(String(u)), base = q && (q.unit || q.auto), from = base ? BQ.units.parse(base) : null;
    if (!q) warnings.push(`plots[0].du: no signal "${key}"`);
    else if (to.err) warnings.push(`plots[0].du: the unit "${u}" is not known`);
    else if (from && !from.err && from.d.some((x, i) => Math.abs(x - to.d[i]) > 1e-9)) warnings.push(`plots[0].du: ${key} is in ${base}, it cannot be shown in ${u}`);
  }
  const sim = Object.assign({ tEnd: '10', method: 'auto', h: '0.01', Ts: '0.1' }, m.sim), tEnd = Number(sim.tEnd);
  if (!(tEnd > 0) || !isFinite(tEnd)) errors.push('sim.tEnd must be a positive number of seconds, as text: "tEnd": "20"');
  if (!['auto', 'radau', 'rk4', 'euler'].includes(sim.method)) errors.push(`sim.method "${sim.method}" does not exist: auto, radau, rk4 or euler`);
  const signals = [];
  let stats = null;
  if (tEnd > 0 && isFinite(tEnd)) {
    const c = BQ.engine.compile(F, { pm, tEnd, units: U });
    c.errors = BQ.sub.errors(F, c.errors);
    for (const e of c.errors) errors.push(`${label(e.block)}${e.param ? ', parameter "' + e.param + '"' : ''}: ${en('err_' + e.code + (e.code === 'algloop' && e.why ? '_' + e.why : ''), e.code === 'unconnected' ? [e.args[0] + 1] : e.via ? [label(e.via)] : e.args)}${e.code === 'unconnected' ? ' (input ' + e.args[0] + ', counted from 0)' : ''}${e.blocks ? ' — loop: ' + e.blocks.join(', ') : ''}`);
    if (c.sys && !c.errors.length) {
      const r = BQ.engine.simulate(c.sys, { tEnd, method: sim.method, h: Number(sim.h) });
      if (r.stopped && r.stopped.why) warnings.push(en('st_resets_by', [r.stopped.t, r.stopped.name || 'the integrator']));
      if (r.error) errors.push(`simulation stopped at t = ${r.error.t}: ${en('err_run_' + r.error.code, [r.error.t])}${r.error.block ? ' — ' + label(r.error.block) : ''}`);
      for (const w of r.warnings || []) warnings.push('simulation: ' + en('warn_' + w.code, w.args));
      stats = { tEnd: r.t[r.t.length - 1], steps: r.stats.steps, events: r.events.length };
      for (const s of c.sys.signals) {
        const Y = r.Y[s.idx]; let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < Y.length; i++) { const v = Y[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
        signals.push({ key: s.block + ':' + (s.hidden ? 'h:' + s.name : s.k), name: BQ.sub.full(F, s.block, s.name || ''), unit: s.unit || '', min: lo, max: hi, end: Y[Y.length - 1] });
        if (!isFinite(lo) || !isFinite(hi)) warnings.push(`signal ${s.block}:${s.k} is not finite at some instant`);
      }
    }
  }
  const link = SITE + '#m=z' + zlib.deflateRawSync(Buffer.from(JSON.stringify(m))).toString('base64url');
  return { ok: !errors.length, errors, warnings, signals, stats, link };
}

async function main() {
  const args = process.argv.slice(2), file = args.find((a) => !a.startsWith('--'));
  if (!file) { console.error('usage: node check.js diagram.json [--json]'); process.exit(2); }
  const dir = await appFolder();
  for (const f of NEED) require(path.join(dir, f + '.js'));
  const R = check(globalThis.BQ, fs.readFileSync(file, 'utf8'));
  if (args.includes('--json')) { console.log(JSON.stringify(R, null, 1)); process.exit(R.ok ? 0 : 1); }
  for (const w of R.warnings) console.log('warning  ' + w);
  for (const e of R.errors) console.log('ERROR    ' + e);
  if (R.stats) {
    console.log(`simulated 0 … ${R.stats.tEnd} s: ${R.stats.steps} steps, ${R.stats.events} events. Signals, in SI:`);
    const f = (v) => (isFinite(v) ? v.toPrecision(4) : String(v)).padStart(11);
    for (const s of R.signals) console.log(`  ${s.key.padEnd(12)} ${(s.name + (s.unit ? ' [' + s.unit + ']' : '')).padEnd(16)} min ${f(s.min)}  max ${f(s.max)}  end ${f(s.end)}`);
  }
  if (!R.ok) { console.log(`${R.errors.length} error(s): fix them and run again.`); process.exit(1); }
  console.log('OK\n' + R.link);
}
if (require.main === module) main().catch((e) => { console.error(String(e && e.message || e)); process.exit(2); });
module.exports = { check, NEED };
