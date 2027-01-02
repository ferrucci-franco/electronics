/* Reading a diagram that was not written by the app: by hand, or by an AI assistant (llms.txt).
 *
 * A file saved by the app holds every field. One written elsewhere may leave some out, name a block that does not
 * exist, wire an input twice… The app used to drop what it did not understand without a word: the person saw a
 * diagram with pieces missing and no reason. Now:
 *   - fix(block)   completes what may be left out (the fields of a source, a number given as a number), and reads
 *                  what was meant (a saturation given its two limits is not symmetric). Harmless on a block of the
 *                  app: every diagram goes through it (app.normalize).
 *   - read(model)  for a diagram that arrives (a file, a link, a text pasted): the same, and the list of what
 *                  could not be read — { code, args }, said by BQ.reader.text in the language of the page, shown
 *                  in a window that can be copied back to whoever wrote the file. What is wrong is left out, so
 *                  that the rest opens.
 * Pure (Node: tools/check.js, tests/reader.test.js). */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const reader = {};
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

  /** The parameters a block of this type may hold. */
  function known(b) {
    const BL = BQ.blocks;
    if (b.type === 'sub') return Object.fromEntries(BQ.sub.fields(BQ.sub.defOf(b)).map((L) => [L.name, 1]));
    if (b.type === 'src') return Object.assign({ kind: 1 }, BL.SRC_DEF[b.p.kind] || {});
    return BL.DEFS[b.type].p;
  }
  /** Completes a block in place. Returns the kind of source that was not understood, if any. */
  reader.fix = (b) => {
    const BL = BQ.blocks;
    let badKind = null;
    if (!isObj(b.p)) b.p = {};
    const p = b.p, given = Object.keys(p);
    for (const k of given) if (typeof p[k] === 'number' && isFinite(p[k])) p[k] = String(p[k]);     // (a value is a text: « 2 », « k/m »)
    if (b.type === 'src') {
      if (!BL.SRC_DEF[p.kind]) { badKind = p.kind == null ? '' : String(p.kind); p.kind = 'echelon'; }
      const d = BL.SRC_DEF[p.kind];
      // (a table of points: its two lists may come as lists of numbers, or separated by commas)
      if (p.kind === 'tableau') for (const k of ['t', 'y']) { if (Array.isArray(p[k])) p[k] = p[k].join('; '); else if (typeof p[k] === 'string' && !/[;\n(]/.test(p[k]) && p[k].includes(',')) p[k] = p[k].split(',').map((x) => x.trim()).join('; '); }
      for (const k of Object.keys(d)) if (p[k] == null) p[k] = d[k];
    }
    // a saturation or a dead zone is symmetric unless told otherwise (its lower limit is then −hi); one that is
    // given a lower limit and not told means that limit
    if ((b.type === 'sat' || b.type === 'dz') && !given.includes('sym') && given.includes('lo')) p.sym = false;
    // a special source: a quantity that does not exist is said by read(). The unit written on the block, when it
    // is one its quantity can be given in, is the unit of its numbers (and the other way round when none is written)
    if (b.type === 'env') { for (const k of Object.keys(BL.ENV_DEF)) if (p[k] == null) p[k] = BL.ENV_DEF[k]; p.hol = p.hol === true || p.hol === 'true'; if (!b.unit) b.unit = BL.envUnit(p)[0]; else if (!given.includes('unit')) BL.envUnitTyped(b); }
    // « Si / Sinon »: the calculations may come as a list of lines, and the number of cases is that of the cases given
    if (b.type === 'ifelse') { if (Array.isArray(p.pre)) p.pre = p.pre.map(String).join('\n'); if (!given.includes('m')) p.m = given.includes('c3') && p.c3 !== '' ? '3' : given.includes('c2') && p.c2 !== '' ? '2' : '1'; }
    if (b.name == null) b.name = '';
    if (b.type !== 'sub' || typeof b.nl !== 'string') delete b.nl; else b.nl = b.nl.slice(0, 200);   // (the name of a box, cut into lines)
    if (b.unit == null) b.unit = '';
    if (b.pid !== undefined) { const q = {}; if (b.type === 'sub' && isObj(b.pid)) for (const k of ['T', 'P', 'I', 'D', 'lim', 'aw']) if (typeof b.pid[k] === 'boolean') q[k] = b.pid[k]; if (Object.keys(q).length) b.pid = q; else delete b.pid; }   // (the choices of the box of a PID: js/sub.js)
    b.flip = !!b.flip;
    if (b.off === true) b.off = true; else delete b.off;                                        // (switched off: not computed)
    return badKind;
  };

  /** A diagram that arrives: { model, finds } — the model with what is wrong left out, and what was found. */
  reader.read = (m) => {
    const F = [], add = (code, ...args) => F.push({ code, args: args.map(String) });
    if (!BQ.sub) { part(m, m, '', add, 1); part(m, m, '', add, 2); } else {
      // the interiors of the boxes first: the ports and the values of a box are those of its interior
      const D = m.defs = isObj(m.defs) ? m.defs : {};
      // (a box may name a block of a library of the app instead of an original of its own: { type: 'sub', lib: 'std/pid' })
      const got = {};
      for (const c of [m, ...Object.values(D)]) for (const b of isObj(c) && Array.isArray(c.blocks) ? c.blocks : []) {
        if (!isObj(b) || b.type !== 'sub' || D[b.def] || typeof b.lib !== 'string' || b.lib === 'new' || !BQ.sub.item(b.lib)) continue;
        b.def = got[b.lib] || (got[b.lib] = BQ.sub.unpack(m, BQ.sub.item(b.lib), b.lib));
        if (!b.name) b.name = D[b.def].name;
        delete b.lib;
      }
      for (const k of Object.keys(D)) if (!isObj(D[k]) || !Array.isArray(D[k].blocks)) { add('rd_def', k); delete D[k]; }
      for (const k of Object.keys(D)) { if (D[k].params != null && typeof D[k].params !== 'string') { add('rd_params'); D[k].params = ''; } D[k].params = D[k].params || ''; if (typeof D[k].name !== 'string') D[k].name = D[k].name == null ? k : String(D[k].name); D[k].blocks = D[k].blocks.filter(isObj); }
      const all = [[m, ''], ...Object.keys(D).map((k) => [D[k], k])];
      BQ.sub.within(m, () => {
        // (a box inside itself, through as many others as it may be)
        const into = (k, seen) => D[k].blocks.some((b) => b.type === 'sub' && D[b.def] && (seen.has(b.def) || into(b.def, new Set(seen).add(b.def))));
        for (const k of Object.keys(D)) if (into(k, new Set([k]))) { add('rd_loop', k); D[k].blocks = D[k].blocks.filter((b) => b.type !== 'sub'); }
        for (const [c, k] of all) part(m, c, k && k + '/', add, 1);
        for (const [c, k] of all) part(m, c, k && k + '/', add, 2);
      });
    }
    const blocks = m.blocks;
    // the signals of the plots: « block:output » (or « block:h:name » for a state of a block of equations); inside a
    // box, « box/block:output »
    const sigOk = (s) => typeof s === 'string' && blocks.some((b) => s.startsWith(b.id + ':') || (b.type === 'sub' && s.startsWith(b.id + '/')));
    for (const P of Array.isArray(m.plots) ? m.plots : []) {
      if (!isObj(P)) continue;
      if (Array.isArray(P.sigs)) P.sigs = P.sigs.filter((s) => sigOk(s) || (add('rd_sig', s), false));
      for (const ax of ['px', 'py']) if (P[ax] != null && P[ax] !== '' && !sigOk(P[ax])) { add('rd_sig', P[ax]); delete P[ax]; }
    }
    if (isObj(m.sim)) for (const k of ['tEnd', 'h', 'Ts']) if (typeof m.sim[k] === 'number') m.sim[k] = String(m.sim[k]);
    // the sweep: its limits are numbers, its list a text « 1; 2; 5 »
    if (m.sweep !== undefined && !isObj(m.sweep)) delete m.sweep;
    if (m.sweep) {
      // (m.sweep.more: the other parameters of a sweep of several, three at most — js/simrun.js)
      if (m.sweep.more !== undefined) { m.sweep.more = (Array.isArray(m.sweep.more) ? m.sweep.more : []).filter((q) => isObj(q) && typeof q.key === 'string').slice(0, 3); if (!m.sweep.more.length) delete m.sweep.more; }
      for (const w of [m.sweep].concat(m.sweep.more || [])) {
        for (const k of ['from', 'to', 'n']) if (typeof w[k] === 'string') { const v = w[k].trim() === '' ? NaN : Number(w[k]); if (isFinite(v)) w[k] = v; else delete w[k]; }
        if (Array.isArray(w.txt)) w.txt = w.txt.join('; ');
        if (w !== m.sweep) { if (w.mode !== 'liste') w.mode = 'plage'; if (typeof w.txt !== 'string') w.txt = ''; for (const k of ['from', 'to']) if (!isFinite(w[k])) w[k] = k === 'from' ? 1 : 10; if (!isFinite(w.n)) w.n = 8; }
      }
    }
    if (m.params != null && typeof m.params !== 'string') { add('rd_params'); m.params = ''; }
    return { model: m, finds: F };
  };
  /** The blocks (step 1), then the wires (step 2) of the diagram m, or of the interior c of one of its boxes.
   *  pre: what is put before the name of a block in a message, « d1/ » inside the original d1. */
  function part(m, c, pre, add0, step) {
    const BL = BQ.blocks, add = (code, id, ...more) => add0(code, typeof id === 'string' ? pre + id : id, ...more), blocks = step === 1 ? [] : c.blocks, byId = new Map();
    let lost = 0;
    if (step === 2) for (const b of blocks) byId.set(b.id, b);
    else (Array.isArray(c.blocks) ? c.blocks : []).forEach((b, k) => {
      if (!isObj(b)) { add('rd_block', k + 1); return; }
      if (b.id == null || b.id === '') { add0('rd_noid', k + 1, String(b.type)); return; }
      b.id = String(b.id);
      if (!BL.DEFS[b.type]) { add('rd_type', b.id, b.type, Object.keys(BL.DEFS).join(', ')); return; }
      if (byId.has(b.id)) { add('rd_dup', b.id); return; }
      if (b.type === 'env' && isObj(b.p) && b.p.q != null && !BL.ENV_Q.includes(b.p.q)) { add('rd_envq', b.id, b.p.q, BL.ENV_Q.join(', ')); b.p.q = 'temp'; }
      if (b.type === 'sub' && !(m.defs && m.defs[b.def])) { add('rd_nodef', b.id, b.def == null ? '' : b.def, Object.keys(m.defs || {}).join(', ') || '—'); return; }
      if (pre === '' && BQ.sub && BQ.sub.isPort(b)) { add('rd_port', b.id, b.type); return; }
      const bad = reader.fix(b);
      if (bad != null) add('rd_kind', b.id, bad, BL.SRC_KINDS.join(', '));
      if (b.type !== 'ss' && bad == null) { const K = known(b); for (const key of Object.keys(b.p)) if (!(key in K)) add('rd_param', b.id, b.type === 'src' ? 'src ' + b.p.kind : b.type === 'env' ? 'env ' + b.p.q : b.type, key, Object.keys(K).filter((x) => x !== 'kind').join(', ') || '—'); }
      if (!isFinite(b.x) || !isFinite(b.y) || b.x === null || b.y === null) { add('rd_xy', b.id); b.x = 40 + 130 * (lost % 6); b.y = 40 + 100 * Math.floor(lost / 6); lost++; }
      b.x = Math.round(+b.x / 10) * 10; b.y = Math.round(+b.y / 10) * 10;
      byId.set(b.id, b); blocks.push(b);
    });
    if (step === 1) { c.blocks = blocks; return; }
    // (the ports of a block: counted with its parameters completed, as the app will see it)
    const full = (b) => Object.assign({}, b, { p: Object.assign({}, BL.DEFS[b.type].p, b.type === 'ss' ? BL.ssMigrate(Object.assign({}, b.p)) : b.p) });
    const ports = new Map();
    const np = (b) => { if (!ports.has(b.id)) { let n; try { const f = full(b); n = [BL.nin(f), BL.nout(f)]; } catch (e) { n = [Infinity, Infinity]; } ports.set(b.id, n); } return ports.get(b.id); };
    const wires = [], wid = new Set(), fed = new Set();
    (Array.isArray(c.wires) ? c.wires : []).forEach((w, k) => {
      const name = isObj(w) && w.id != null && w.id !== '' ? String(w.id) : '#' + (k + 1);
      if (!isObj(w) || !Array.isArray(w.from) || !Array.isArray(w.to)) { add('rd_wire', name); return; }
      const a = byId.get(String(w.from[0])), z = byId.get(String(w.to[0])), o = +w.from[1] || 0, i = +w.to[1] || 0;
      if (!a) { add('rd_wblock', name, w.from[0]); return; }
      if (!z) { add('rd_wblock', name, w.to[0]); return; }
      // (state equations: their ports come from their text, which may be half written — left to the app)
      if (a.type !== 'ss' && !(o >= 0 && o < np(a)[1])) { add('rd_wout', name, a.id, o, np(a)[1]); return; }
      if (z.type !== 'ss' && !(i >= 0 && i < np(z)[0])) { add('rd_win', name, z.id, i, np(z)[0]); return; }
      if (fed.has(z.id + ':' + i)) { add('rd_wtwice', name, z.id, i); return; }
      fed.add(z.id + ':' + i);
      w.from = [a.id, o]; w.to = [z.id, i];
      let id = isObj(w) && w.id != null && w.id !== '' ? String(w.id) : 'w' + (k + 1);
      while (wid.has(id)) id += '_';
      wid.add(id); w.id = id;
      wires.push(w);
    });
    // (the next id the app gives must not be one of the file's)
    const nums = blocks.concat(wires).map((x) => +(/(\d+)$/.exec(x.id) || [0, 0])[1]).filter(isFinite);
    c.nid = Math.max(isFinite(c.nid) ? +c.nid : 1, 1 + Math.max(0, ...nums));
    c.wires = wires;
  }
  /** One finding, as a sentence in a language. */
  reader.text = (f, lang) => BQ.tIn(f.code, lang || BQ.lang, ...f.args);
  /** The diagram of a text: the JSON itself, the JSON somewhere in a message (an assistant wraps it in words and
   *  in a ``` block), or null. A link is the business of the page (it may be compressed). */
  reader.parse = (text) => {
    const s = String(text == null ? '' : text).replace(/^\uFEFF/, '').trim();
    const tryJ = (x) => { try { const m = JSON.parse(x); return isObj(m) && m.app === 'bloquitos' && Array.isArray(m.blocks) ? m : null; } catch (e) { return null; } };
    let m = tryJ(s);
    if (m) return m;
    // every « { » that opens a « {"app" … » or the first one, up to the brace that closes it
    for (let i = s.indexOf('{'); i >= 0 && !m; i = s.indexOf('{', i + 1)) {
      let d = 0, str = false, esc = false;
      for (let j = i; j < s.length; j++) {
        const c = s[j];
        if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
        if (c === '"') str = true; else if (c === '{') d++; else if (c === '}' && --d === 0) { m = tryJ(s.slice(i, j + 1)); break; }
      }
    }
    return m;
  };
  /** The code of a share link in a text (« …#m=zABC… »), or null. */
  reader.linkCode = (text) => { const m = /[#&?]m=([A-Za-z0-9_-]{8,})/.exec(String(text || '')); return m ? m[1] : null; };

  BQ.reader = reader;
  if (typeof module !== 'undefined' && module.exports) module.exports = reader;
})(typeof window !== 'undefined' ? window : globalThis);
