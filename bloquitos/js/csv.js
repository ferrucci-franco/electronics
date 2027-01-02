/* Bloquitos — the curves as a CSV file.
 *
 * One run: t, then one column per signal, « x [m] ».
 * A sweep: one time column, then every curve of every run. A column is named « k = 10 N/m.x [m] »: unditas.com
 * reads the part before the last dot as an object (src/parsers/csv-tree-grouping.js there: a dot separates when a
 * letter, a digit, « _ », « ) » or « ] » stands before it and a letter or « _ » after it), so that each value of
 * the parameter is one object holding its signals under their own names, « x », « v »… and the decimal point of
 * « k = 2.5 » separates nothing. Any other program just sees columns with explicit names.
 *
 * Works in node too: node tests/csv.test.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const cell = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const num = (v) => (v === undefined ? '' : isFinite(v) ? String(+v.toPrecision(10)) : 'NaN');

  /** Names that are all different: two blocks without a name are « Gain » and « Gain_2 ». */
  function unique(names) {
    const seen = new Set();
    return names.map((n) => { let q = n, k = 2; while (seen.has(q)) q = n + '_' + k++; seen.add(q); return q; });
  }
  /** Name of the object of each run: « k = 10 N/m ». */
  function objects(key, vs, unit) {
    // as few digits as tell the values apart, and never a dot that would cut the name
    let txt = [];
    for (let d = 4; d <= 15; d++) { txt = vs.map((v) => String(+(+v).toPrecision(d))); if (new Set(txt).size === new Set(vs.map(Number)).size) break; }
    const u = String(unit || '').trim().replace(/\./g, '·');
    return unique(txt.map((v) => { const n = key + ' = ' + v + (u ? ' ' + u : ''); return /[\p{L}\p{N}_\])]$/u.test(n) ? n : key + ' = ' + v + ' (' + u + ')'; }));
  }
  /** The same for a sweep of several parameters: « Kp = 1, Ki = 2 1/s », one object for each combination. */
  function combos(keys, vss, units) {
    const parts = keys.map((k, d) => { const vs = vss.map((v) => v[d]), uniq = [...new Set(vs)], names = objects(k, uniq, units[d]); return vs.map((v) => names[uniq.indexOf(v)]); });
    return unique(vss.map((_, i) => parts.map((p) => p[i]).join(', ')));
  }
  /** Name of a signal inside its object: it has to begin with a letter for the dot before it to separate. */
  const leaf = (n) => (/^[\p{L}_]/u.test(n) ? n : '_' + n);

  /** o: { signals: [{ name, unit, idx }], res } for one run,
   *     { signals, runs: [{ v, res }], key, unit } for a sweep (a run without a result is left out);
   *     { signals, runs: [{ vs, res }], keys, units } for a sweep of several parameters, one run for each combination.
   *  → { head, n: how many instants, row(i): the cells of one, as written }. */
  function table(o) {
    const names = unique(o.signals.map((s) => s.name)), unit = (s) => (s.unit ? ' [' + s.unit + ']' : '');
    const head = ['t [s]'], cols = [];                                  // cols: { res, y }
    if (o.runs) {
      const ob = o.keys && o.keys.length > 1 ? combos(o.keys, o.runs.map((r) => r.vs), o.units || []) : objects(o.key, o.runs.map((r) => r.v), o.unit);
      o.runs.forEach((r, i) => { if (r.res) o.signals.forEach((s, j) => { head.push(ob[i] + '.' + leaf(names[j]) + unit(s)); cols.push({ res: r.res, y: r.res.Y[s.idx] }); }); });
    } else o.signals.forEach((s, j) => { head.push(names[j] + unit(s)); cols.push({ res: o.res, y: o.res.Y[s.idx] }); });
    // The runs share their instants. Two exceptions: a run that stopped before the end (its cells are then empty),
    // and a sweep that changes the sampling period (all the instants are written, a run fills only its own).
    const all = [...new Set(cols.map((c) => c.res))], T = all.reduce((a, r) => (r.t.length > a.length ? r.t : a), []);
    const same = (r) => { for (let i = 0; i < r.t.length; i++) if (num(r.t[i]) !== num(T[i])) return false; return true; };
    if (all.every(same)) return { head, n: T.length, row: (i) => { const q = [num(T[i])]; for (const c of cols) q.push(num(c.y[i])); return q; } };
    const at = new Map(all.map((r) => [r, new Map(r.t.map((t, i) => [num(t), i]))]));
    const ts = [...new Set(all.flatMap((r) => r.t.map(num)))].sort((a, b) => a - b);
    return { head, n: ts.length, row: (k) => { const q = [ts[k]]; for (const c of cols) { const i = at.get(c.res).get(ts[k]); q.push(i === undefined ? '' : num(c.y[i])); } return q; } };
  }
  /** The file, as one text. */
  function text(o) {
    const T = table(o), rows = [T.head.map(cell).join(',')];
    for (let i = 0; i < T.n; i++) rows.push(T.row(i).join(','));
    return rows.join('\r\n');
  }
  /** The same file (BOM first) as a Blob, written piece by piece so that a phone never holds all its text at once, with
   *  its columns: the numbers that are in it, one Float64Array for each (NaN: an empty cell). js/unditas.js sends both. */
  function file(o) {
    const T = table(o), columns = T.head.map(() => new Float64Array(T.n)), blobs = [], STEP = Math.max(1, Math.ceil(50000 / T.head.length));
    let part = ['\uFEFF' + T.head.map(cell).join(',')];
    for (let i = 0; i < T.n; i++) {
      const q = T.row(i);
      for (let c = 0; c < q.length; c++) columns[c][i] = q[c] === '' ? NaN : +q[c];
      part.push(q.join(','));
      if (part.length >= STEP && i < T.n - 1) { blobs.push(new Blob([part.join('\r\n') + '\r\n'])); part = []; }
    }
    blobs.push(new Blob([part.join('\r\n')]));
    return { blob: new Blob(blobs, { type: 'text/csv' }), columns };
  }

  /** About how long that text is, without writing it: some hundred instants are measured, the others are taken to be alike. */
  function size(o) {
    const cols = (o.runs ? o.runs.filter((r) => r.res) : [{ res: o.res }]).flatMap((r) => o.signals.map((s) => r.res.Y[s.idx]).concat([null]).map((y) => ({ y, t: r.res.t })));
    let n = 0, time = 0;
    for (const { y, t } of cols) { const a = y || t, step = Math.max(1, Math.floor(a.length / 97)); let c = 0, k = 0; for (let i = 0; i < a.length; i += step) { c += num(a[i]).length + 1; k++; } const q = k ? c / k * a.length : 0; if (y) n += q; else time = Math.max(time, q); }
    return Math.round(n + time);
  }

  BQ.csv = { text, file, size, objects, combos };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
