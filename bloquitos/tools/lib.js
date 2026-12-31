#!/usr/bin/env node
/* Bloquitos — the libraries published with the app (library/*.js, js/sub.js).
 *
 *   node tools/lib.js                                       checks every library: exit code 1 when something is wrong
 *   node tools/lib.js add file.bloquitos.json --group hidr  puts the blocks of a file into the library ds46: a new
 *                                                           block, or a new version of the one of the same key
 *        --lib ds46   the library          --key pump   the key of the block (default: made from its name)
 *        --author "…" who made it          --lang fr    the language of its texts (one text serves for all until
 *                                                       the other two are written, by hand, in the library)
 *
 * The file is the one that the app writes with « Mes blocs » › « Fichier », or with « Partager ce bloc ».
 * A block that is already there and whose interior is the same is left alone: its version (v) does not move, and no
 * diagram is told that there is a newer one. Otherwise v goes up by one. Nothing else to do: a push publishes it. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, 'library');
for (const f of ['expr', 'units', 'params', 'weather', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'reader', 'dims']) require(path.join(ROOT, 'js', f + '.js'));
const BQ = globalThis.BQ, X = BQ.sub, LANGS = ['fr', 'en', 'es'];
const HEAD = (id, L) => `// Library « ${L.name.fr} » of Bloquitos, published with the app (js/sub.js). Add or update a block: node tools/lib.js\n(function (BQ) { BQ.library = BQ.library || {}; BQ.library.${id} = `, TAIL = `; })(typeof window !== 'undefined' ? (window.BQ = window.BQ || {}) : globalThis.BQ);\n`;
const load = () => { for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.js'))) require(path.join(DIR, f)); return BQ.library; };
/** The file of a library: readable, one line for each block, wire or text */
const text = (id, L) => HEAD(id, L) + JSON.stringify(L, null, 1).replace(/\{\n\s+"type"[^]*?\n {4,6}\}(?=,?\n)/g, (s) => s.replace(/\n\s*/g, ' ')).replace(/\{\n\s+"id"[^]*?\n {4,6}\}(?=,?\n)/g, (s) => s.replace(/\n\s*/g, ' ')) + TAIL;
const save = (id, L) => fs.writeFileSync(path.join(DIR, id + '.js'), text(id, L));

/** What is wrong with a block of a library: texts, reading, parameters, the simulation of a box alone fed with 1 */
function check(id, key) {
  const it = BQ.library[id].blocks[key], bad = [], rt = { app: 'bloquitos', v: 1, name: '', nid: 1, params: '', blocks: [], wires: [], notes: [], plots: [], sim: {}, ui: { si: true, units: true }, defs: {} };
  if (!it.v) bad.push('no version');
  if (!BQ.library[id].groups.some(([g]) => g === it.grp)) bad.push('unknown group « ' + it.grp + ' »');
  for (const l of LANGS) {
    BQ.lang = l;
    for (const q of ['name', 'desc', 'params']) if (it[q] && typeof it[q] === 'object' && !it[q][l]) bad.push(`${q}: no text in ${l}`);
    const r = JSON.parse(JSON.stringify(rt)), k = X.unpack(r, it, id + '/' + key), pm = BQ.params.build(r.defs[k].params);
    if (pm.nErr) bad.push(`parameters (${l}): ${pm.nErr} error(s)`);
    const vals = [...pm.vals].map(([n, v]) => [n, v.s]).join(); if (check.last && l !== LANGS[0] && vals !== check.last) bad.push(`parameters: not the same values in ${l}`); check.last = vals;
    r.blocks.push(X.mk('sub', 'b1', 200, 0, {}, { def: k, name: 'A' }));
    X.portNames(r.defs[k], 'inp').forEach((n, i) => { r.blocks.push(X.mk('src', 's' + i, 0, 80 * i, { kind: 'constante', C: '1' })); r.wires.push(X.wire('w' + i, 's' + i, 'b1', i)); });
    const { finds, model } = BQ.reader.read(r); for (const f of finds) bad.push(BQ.reader.text(f, 'en'));
    const pm0 = BQ.params.build(''), F = X.flat(model, pm0.vals, pm0.defs), u = BQ.dims.infer(F, pm0), c = BQ.engine.compile(F, { pm: pm0, tEnd: 10, units: u });
    for (const e of X.errors(F, c.errors)) bad.push(`${e.block}: ${BQ.tIn('err_' + e.code, 'en', ...(e.args || []))}`);
    if (c.sys && BQ.engine.simulate(c.sys, { tEnd: 10, method: 'auto' }).error) bad.push('its simulation stops');
  }
  return [...new Set(bad)];
}

function add(file, o) {
  const id = o.lib || 'ds46', L = BQ.library[id], m = BQ.reader.parse(fs.readFileSync(file, 'utf8'));
  if (!L) throw new Error('no library « ' + id + ' »');
  if (!X.isParcel(m)) throw new Error('this file holds no block: in the app, « Mes blocs », then « Fichier »');
  const items = Object.values(m.share.items);
  if (o.key && items.length > 1) throw new Error('--key: only for a file with one block');
  for (const it of items) {
    const key = o.key || X.pick(it.name).normalize('NFD').replace(/[^A-Za-z0-9]+/g, '').toLowerCase(), old = L.blocks[key], n = Object.assign({}, it);
    if (!old && !o.group) throw new Error('--group: one of ' + L.groups.map(([g]) => g).join(', '));
    for (const q of ['lib', 'libv', 'base', 'v']) delete n[q];
    n.grp = o.group || old.grp;
    if (o.author) n.author = o.author; else if (old && old.author && !n.author) n.author = old.author;
    if (old) for (const q of ['name', 'desc']) if (old[q] && typeof old[q] === 'object') { if (Object.values(old[q]).includes(n[q])) n[q] = old[q]; else if (o.lang) n[q] = Object.assign({}, old[q], { [o.lang]: n[q] }); }
    if (old && X.ver(Object.assign({}, old, { params: X.pick(old.params, o.lang) }), old.defs) === X.ver(n, n.defs)) { console.log(`${id}/${key}: the same, version ${old.v} stays`); continue; }
    n.v = old ? String(+old.v + 1) : '1';
    L.blocks[key] = n;
    console.log(`${id}/${key}: version ${n.v}`);
  }
  save(id, L);
}

if (require.main === module) {
  const a = process.argv.slice(2), o = {}, files = [];
  for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[++i]; else files.push(a[i]);
  load();
  let n = 0;
  if (files[0] === 'add') { try { for (const f of files.slice(1)) add(f, o); } catch (e) { console.error(e.message); process.exit(1); } }
  for (const [id, L] of Object.entries(BQ.library)) for (const key of Object.keys(L.blocks)) for (const e of check(id, key)) { n++; console.error(`${id}/${key}: ${e}`); }
  if (n) process.exit(1);
  console.log('the libraries are fine');
}
module.exports = { load, check, text, save };
