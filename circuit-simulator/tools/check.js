#!/usr/bin/env node
/* Circuit simulator — reads a circuit as the app would, solves it, and says in English what is wrong in it, or its
 * main results. For whoever writes circuits outside the app (an AI assistant with a code tool, a script):
 *
 *   node tools/check.js circuit.json          the file may be the answer of an assistant, the circuit in a ```json block
 *   node tools/check.js circuit.json --json   the same, as JSON
 *
 * Exit code 0: read without a word and solved; 1: something to put right (listed); 2: no circuit in the file.
 * It uses the code of the app itself (js/reader.js, the netlist, the solvers): what it says is what the app does. */
'use strict';
const fs = require('fs'), path = require('path');
const JS = path.join(__dirname, '..', 'js');

function load() {
  const D = globalThis.DCS = globalThis.DCS || {};
  if (!D.i18n) require(path.join(JS, 'i18n.js'));
  for (const [k, f] of [['units', 'units'], ['comp', 'components'], ['digital', 'digital'], ['solver', 'solver'], ['transient', 'transient'], ['power', 'power'], ['netlist', 'netlist'], ['logic', 'logic'], ['reader', 'reader']]) if (!D[k]) D[k] = require(path.join(JS, f + '.js'));
  return D;
}
const plain = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

/** text: a circuit, or a text with one in it. Returns { ok, found, form, kind, parts, problems, notes, results, circuit }. */
function check(text) {
  const D = load(), R = D.reader, C = D.comp, N = D.netlist, S = D.solver, T = D.transient, L = D.logic, U = D.units, I = D.i18n;
  const lang = I.getLang(), comma = U.isComma();
  I.setLang('en'); U.setDecimalComma(false);
  const out = { ok: false, found: false, problems: [], notes: [], results: [] };
  try {
    const ex = R.extract(text);
    if (ex.guide) { out.problems.push('This is the guide itself, not a circuit.'); return out; }
    if (!ex.objs.length) { out.problems.push(ex.link ? 'This is a link of the app: it holds a circuit, but only the app opens it.' : 'No circuit was found: a JSON object with "parts" (or "comps" and "wires") is expected.'); return out; }
    const r = R.read(ex.objs[0]);
    if (!r.ok) { out.problems.push('No circuit was found.'); return out; }
    const c = r.circuit, kind = c.kind || 'analog';
    Object.assign(out, { found: true, form: r.form === 'simple' ? 'by nodes' : 'by position', kind, parts: c.comps.filter(q => q.type !== 'ground').length, circuit: c, finds: r.finds });
    for (const f of r.finds) out.problems.push(R.text(f, 'en'));
    if (!c.comps.length) return out;
    const nameOf = (id) => { const q = c.comps.find(x => x.id === String(id).split('#')[0]); return q ? q.name || q.type : String(id); };
    const net = N.build(c);
    if (kind === 'digital') {
      const tt = L.truthTable(c, net, 6);
      const ins = c.comps.filter(q => q.type === 'din'), outs = c.comps.filter(q => q.type === 'dout');
      if (tt.rows) {
        out.results.push('Truth table: ' + tt.ins.map(q => q.name).join(' ') + ' | ' + tt.outs.map(q => q.name).join(' '));
        for (const row of tt.rows) out.results.push('  ' + row.ins.join(' ') + ' | ' + row.outs.join(' ') + (row.osc ? '  (does not settle)' : ''));
      } else {
        const m = L.compile(c, net), cv = L.settle(m, L.newState(), { t: 0, pressed: C.pressed });
        out.results.push((tt.seq ? 'A sheet with memory or a clock; at t = 0, ' : 'With the inputs as they are set, ') + (outs.length ? outs.map(q => q.name + ' = ' + (cv[q.id] | 0)).join(', ') : 'no output (dout) to read') + (ins.length ? ' (inputs: ' + ins.map(q => q.name + ' = ' + (+q.props.val || 0)).join(', ') + ')' : ''));
      }
    } else {
      const ckt = net.ckt, period = T.periodOf(ckt), dyn = T.dynOf(ckt).length;
      const nodes = net.nodes.filter(n => n.id !== 0).slice(0, 60);
      const two = c.comps.filter(q => C.terminals(q).length === 2 && q.type !== 'ground').slice(0, 80);
      const issues = (res) => { for (const i of res.issues || []) (i.level === 'error' ? out.problems : out.notes).push(plain(I.t('iss_' + i.code, { ids: (i.ids || []).map(nameOf).join(', ') }))); };
      if (c.comps.some(q => q.type === 'motor')) out.notes.push('A motor is in the circuit: the app adjusts its impedance to the voltage it finds; the values below are a first pass.');
      if (!(period > 0)) {
        const s = T.dcState(ckt, 0, {});
        issues(s.res);
        if (s.ok) {
          out.results.push((dyn ? 'DC operating point (capacitors open, inductors shorted)' : 'DC operating point') + (period === 0 ? ', at t = 0 (the sources have no common period)' : '') + ':');
          for (const n of nodes) out.results.push('  V(' + n.name + ') = ' + U.format(s.res.v[n.id], 'V'));
          for (const q of two) { const e = s.res.el[q.id]; if (e && isFinite(e.v) && isFinite(e.i)) out.results.push('  ' + q.name + ': v = ' + U.format(e.v, 'V') + ', i = ' + U.format(e.i, 'A')); }
        } else if (!(s.res.issues || []).length) out.problems.push('The circuit has no solution.');
      } else {
        // sources that vary: one period of the steady state (found directly), or of the circuit instant by instant
        let table = null;
        if (dyn) {
          const s = T.steady(ckt, period, { table: true, until: Date.now() + 8000 });
          if (s.ok) table = s.table; else out.problems.push('No periodic steady state was found (' + (s.reason || '?') + '): the app shows the transient.');
        } else {
          table = [];
          for (let k = 0; k <= 48; k++) { const s = T.dcState(ckt, k * period / 48, {}); if (!s.ok) { issues(s.res); table = null; break; } table.push({ t: k * period / 48, res: s.res }); }
        }
        if (table && table.length > 1) {
          issues(table[table.length - 1].res);
          const span = table[table.length - 1].t - table[0].t || period;
          const stat = (f) => { let lo = Infinity, hi = -Infinity, sq = 0, av = 0; table.forEach((row, k) => { const x = f(row.res); if (x < lo) lo = x; if (x > hi) hi = x; if (k) { const y = f(table[k - 1].res), dt = row.t - table[k - 1].t; sq += (x * x + y * y) / 2 * dt; av += (x + y) / 2 * dt; } }); return { lo, hi, rms: Math.sqrt(sq / span), mean: av / span }; };
          const line = (s, u) => (kind === 'power' ? U.format(s.rms, u) + ' RMS' : 'from ' + U.format(s.lo, u) + ' to ' + U.format(s.hi, u) + ', mean ' + U.format(s.mean, u));
          out.results.push('Over one period (' + U.format(period, 's') + ') of the ' + (dyn ? 'periodic steady state' : 'sources') + ':');
          for (const n of nodes) out.results.push('  V(' + n.name + '): ' + line(stat(res => res.v[n.id]), 'V'));
          for (const q of two) if (table[0].res.el[q.id] && isFinite(table[0].res.el[q.id].i)) out.results.push('  ' + q.name + ': v ' + line(stat(res => res.el[q.id].v), 'V') + '; i ' + line(stat(res => res.el[q.id].i), 'A'));
        }
      }
    }
  } catch (e) { out.problems.push('The simulator failed on this circuit: ' + e.message); }
  finally { I.setLang(lang); U.setDecimalComma(comma); }
  out.ok = out.found && !out.problems.length;
  return out;
}

if (require.main === module) {
  const file = process.argv.slice(2).find(a => !a.startsWith('--'));
  if (!file) { console.error('usage: node tools/check.js circuit.json [--json]'); process.exit(2); }
  const R = check(fs.readFileSync(file, 'utf8'));
  if (process.argv.includes('--json')) { const o = Object.assign({}, R); delete o.circuit; delete o.finds; console.log(JSON.stringify(o, null, 1)); }
  else {
    if (R.found) console.log('Read as a circuit written ' + R.form + ': ' + { analog: 'an analog sheet', digital: 'a digital sheet', power: 'an electrotechnics sheet' }[R.kind] + ', ' + R.parts + ' part' + (R.parts === 1 ? '' : 's') + '.');
    if (R.problems.length) { console.log('\nTo put right:'); for (const l of R.problems) console.log('- ' + l); }
    if (R.notes.length) { console.log('\nNotes:'); for (const l of R.notes) console.log('- ' + l); }
    if (R.results.length) { console.log(''); for (const l of R.results) console.log(l); }
    if (R.ok) console.log('\nNothing to put right.');
  }
  process.exit(R.ok ? 0 : R.found ? 1 : 2);
}
module.exports = { check, load };
