/* A source that reads its signal in a file: a measurement, the output of another program (asked by Franco, 01/01/2027).
 *
 *   read(text)     what a CSV file holds: { names, rows, nr, dates } or { err }. The separator (comma, semicolon, tab, spaces), the
 *                  decimal comma, the lines before the table, its header, dates and hours in the first column: all found by itself.
 *   pack(text)     the same, written the way the block keeps it: { data, ncol, nr, cut, dates } or { err }
 *   cols(data)     the names of the columns kept: [{ name, unit }]
 *   points(p)      the points (t, v) of the two columns chosen, t in the unit of the file, in their order: { T, V } or { err, args }
 *   shape(p, kt, kv)   the signal as a function of time: { f, df, next, jump, iv, t0, t1, n } (kt, kv: to SI)
 *   through(T, V, hold)   the same from points already read, in SI (the source « Tableau »: js/blocks.js)
 *
 * The table is kept in the block (p.data), as a plain CSV text: a line of names, commas, decimal points. It goes with the diagram
 * to any machine, and a person or an assistant can read it. MAX: what is kept at most, so that the browser can still save the
 * diagram and go back in its history.
 *
 * Works in node too: node tests/filesrc.test.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const MAX = 600000, MAXROWS = 50000;
  const NUM = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
  const DAY = 86400;
  /** « 2026-01-31 12:30:05 », « 31/01/2026 12:30 », « 12:30:05 » → seconds (from a fixed day), or NaN */
  function clock(s) {
    let m = /^(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}))(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}(?:[.,]\d+)?))?)?\s*(?:Z|[-+]\d{2}:?\d{2})?$/.exec(s);
    if (m) {
      const y = +(m[1] || m[6]); let mo = +(m[1] ? m[2] : m[5]), d = +(m[1] ? m[3] : m[4]);
      if (mo > 12 && d <= 12) { const q = mo; mo = d; d = q; }                     // (month first)
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return NaN;
      return Date.UTC(y, mo - 1, d) / 1000 + (+(m[7] || 0)) * 3600 + (+(m[8] || 0)) * 60 + +String(m[9] || 0).replace(',', '.');
    }
    m = /^(\d{1,3}):(\d{2})(?::(\d{2}(?:[.,]\d+)?))?$/.exec(s);
    return m ? +m[1] * 3600 + +m[2] * 60 + +String(m[3] || 0).replace(',', '.') : NaN;
  }
  function split(line, sep) {
    if (sep === ' ') return line.trim().split(/\s+/).map((c) => c.replace(/^"(.*)"$/, '$1'));
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"' && !cur.trim()) { q = true; cur = ''; } else if (ch === sep) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }
  const short = (v) => String(+v.toPrecision(10));
  function read(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter((l) => l.trim() && !/^\s*sep=.$/i.test(l));
    if (!lines.length) return { err: 'empty' };
    // The separator: the one that cuts most lines into the same number of cells, numbers for the most part. With a decimal comma it cannot be the comma.
    let best = null;
    for (const sep of [';', '\t', ',', ' ']) for (const dec of sep === ',' ? ['.'] : ['.', ',']) {
      const val = (c) => { const s = dec === ',' ? c.replace(',', '.') : c; return NUM.test(s) ? +s : NaN; };
      const some = lines.length > 400 ? lines.slice(0, 200).concat(lines.slice(-200)) : lines, count = new Map();
      for (const l of some) { const c = split(l, sep), n = c.filter((x) => isFinite(val(x)) || isFinite(clock(x))).length; if (c.length > 1 && n > 1) { const k = count.get(c.length) || [0, 0]; k[0]++; k[1] += n; count.set(c.length, k); } }
      for (const [n, [rows, cells]] of count) { const s = cells + rows * 0.01; if (!best || s > best.s * (1 + 1e-9)) best = { sep, dec, n, s, val }; }
    }
    if (!best) return { err: 'notable' };
    const { sep, n, val } = best, rows = [];
    let head = null, dates = false, first = NaN;
    const isRow = (c) => c.length >= 2 && (isFinite(val(c[0])) || isFinite(clock(c[0]))) && c.slice(1).some((x) => isFinite(val(x)));
    for (const l of lines) {
      const c = split(l, sep);
      if (!isRow(c)) {
        // (the last line of words before the numbers; a line of units under it goes with the names)
        if (rows.length || c.length < (/^\s*(#|%|\/\/)/.test(l) ? n : Math.max(2, n - 1)) || c.some((x) => isFinite(val(x)))) continue;
        const un = (x) => { x = x.replace(/^[[(]|[\])]$/g, ''); return !x || x === '-' || !BQ.units || !BQ.units.parse(x).err ? x : null; };
        head = head && head.length === c.length && c.every((x) => un(x) !== null) && head.some((x) => un(x) === null) ? head.map((h, i) => h + (un(c[i]) && un(c[i]) !== '-' ? ' [' + un(c[i]) + ']' : '')) : c;
        continue;
      }
      let t0 = val(c[0]);
      if (!isFinite(t0)) { t0 = clock(c[0]); if (!isFinite(first)) { first = t0; dates = true; } if (!/[-/]/.test(c[0]) && rows.length && t0 - first < rows[rows.length - 1][0] - DAY / 2) t0 += DAY * Math.ceil((rows[rows.length - 1][0] + first - t0) / DAY); t0 -= first; }      // (hours alone: after midnight, the next day)
      rows.push([t0].concat(c.slice(1, n).map(val)));
    }
    const names = Array.from({ length: n }, (_, i) => String((head && head[i]) || '').replace(/^\s*(#|%|\/\/)\s*/, '').replace(/[,"\n]+/g, ' ').trim() || (i ? 'y' + (n > 2 ? i : '') : 't'));
    if (dates) names[0] = names[0].replace(/\s*[[(][^\])]*[\])]\s*$/, '') + ' [s]';
    return { names, rows, nr: rows.length, dates };
  }
  /** « T_ext (°C) » → { name: 'T_ext', unit: '°C' } (a parenthesis that holds no unit stays in the name) */
  function label(h) {
    const m = /^(.*?)\s*(?:\[([^\]]*)\]|\(([^()]*)\))\s*$/.exec(h), u = m ? String(m[2] != null ? m[2] : m[3]).trim() : '';
    if (!m || (m[3] != null && (!BQ.units || !u || BQ.units.parse(u).err))) return { name: h.trim(), unit: '' };
    return { name: m[1].trim(), unit: u === '-' || u === '1' ? '' : u };
  }
  function pack(text) {
    const R = read(text);
    if (R.err) return R;
    if (R.nr < 2) return { err: 'notable' };
    if (R.nr > MAXROWS) return { err: 'big', args: [R.nr, MAXROWS] };
    // (a column without a single number is of no use; a cell without a number stays empty)
    let keep = R.names.map((_, i) => i).filter((i) => !i || R.rows.some((r) => isFinite(r[i])));
    const all = keep.length, size = (i) => R.rows.reduce((a, r) => a + (isFinite(r[i]) ? short(r[i]).length : 0) + 1, 0);
    let tot = 0; const fits = [];
    for (const i of keep) { tot += size(i); if (tot > MAX) break; fits.push(i); }
    if (fits.length < 2) return { err: 'big', args: [R.nr, MAXROWS] };
    keep = fits;
    const data = keep.map((i) => R.names[i]).join(',') + '\n' + R.rows.map((r) => keep.map((i) => (isFinite(r[i]) ? short(r[i]) : '')).join(',')).join('\n');
    return { data, ncol: keep.length, nr: R.nr, cut: all - keep.length, dates: R.dates };
  }
  // the tables already read (a text is long: it is read once)
  const memo = new Map();
  function table(data) {
    data = String(data == null ? '' : data);
    let M = memo.get(data);
    if (!M) {
      const lines = data.split(/\r\n|\r|\n/).filter((l) => l.trim());
      const num = (s) => { s = (s || '').trim(); return NUM.test(s) ? +s : NaN; };
      const first = lines.length ? lines[0].split(',') : [], bare = first.length > 1 && first.every((c) => isFinite(num(c)));      // (written without its line of names)
      M = { head: bare ? first.map((_, i) => (i ? 'y' + (first.length > 2 ? i : '') : 't')) : first.map((c) => c.trim()), rows: (bare ? lines : lines.slice(1)).map((l) => l.split(',').map(num)) };
      memo.set(data, M);
      if (memo.size > 12) memo.delete(memo.keys().next().value);
    }
    return M;
  }
  const cols = (data) => table(data).head.map(label);
  const colOf = (v, n, d) => { const k = Math.round(+v); return k >= 1 && k <= n ? k - 1 : d; };
  /** The two columns in use (0, 1…): the time and the value */
  const chosen = (p) => { const n = table(p.data).head.length; return [colOf(p.ct, n, 0), colOf(p.cv, n, Math.min(1, n - 1))]; };
  function points(p) {
    const M = table(p.data), T = [], V = [];
    if (!M.rows.length) return { err: 'filenone', args: [] };
    const [a, b] = chosen(p);
    for (const r of M.rows) { if (!isFinite(r[a]) || !isFinite(r[b])) continue; if (T.length && r[a] < T[T.length - 1]) return { err: 'filetime', args: [T.length + 1, r[a]] }; T.push(r[a]); V.push(r[b]); }
    if (!T.length) return { err: 'filecol', args: [] };
    if (p.zero) { const z = T[0]; for (let i = 0; i < T.length; i++) T[i] -= z; }
    return { T, V };
  }
  /** Smallest and largest of L[i…j], quickly */
  function extremes(L) {
    const n = L.length, lo = new Float64Array(2 * n), hi = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) lo[n + i] = hi[n + i] = L[i];
    for (let i = n - 1; i > 0; i--) { lo[i] = Math.min(lo[2 * i], lo[2 * i + 1]); hi[i] = Math.max(hi[2 * i], hi[2 * i + 1]); }
    const out = [0, 0];
    return (i, j) => { let a = Infinity, b = -Infinity; for (i += n, j += n + 1; i < j; i >>= 1, j >>= 1) { if (i & 1) { a = Math.min(a, lo[i]); b = Math.max(b, hi[i]); i++; } if (j & 1) { j--; a = Math.min(a, lo[j]); b = Math.max(b, hi[j]); } } out[0] = a; out[1] = b; return out; };
  }
  function shape(p, kt, kv) {
    const P = points(p);
    return P.err ? P : through(P.T.map((v) => v * kt), P.V.map((v) => v * kv), p.how === 'hold');
  }
  /** The signal through the points (T, V), T in order: straight lines between them, or stairs (hold) */
  function through(T, V, hold) {
    const n = T.length;
    // the last point at or before t (-1: none); at an instant given twice, the second one
    const last = (t) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m + 1; else hi = m; } return lo - 1; };
    const sl = (i) => (i < 0 || i >= n - 1 || hold ? 0 : (V[i + 1] - V[i]) / (T[i + 1] - T[i]));          // the slope after the point i
    const f = (t) => { const i = last(t); return i < 0 ? V[0] : i >= n - 1 || hold ? V[Math.min(i, n - 1)] : V[i] + (t - T[i]) * sl(i); };
    // where the signal jumps or turns: points on one straight line are not stopped at
    const stops = [], S = [];
    let jump = false, top = 0;
    for (const v of V) top = Math.max(top, Math.abs(v));
    for (let i = 0; i < n; i++) {
      const w = i < n - 1 ? T[i + 1] - T[i] : 0;
      S.push(w > 0 ? sl(i) : 0);
      if (T[i] <= 0 || (i && T[i] === T[i - 1] && stops[stops.length - 1] === T[i])) continue;
      const j = (i && T[i] === T[i - 1]) || (hold && i && V[i] !== V[i - 1]), a = i ? sl(i - 1) : 0, b = sl(i);
      if (j && V[i] !== V[i - 1]) jump = true;
      if (j || (!hold && !(Math.abs(b - a) * Math.max(w, i ? T[i] - T[i - 1] : 0) <= 1e-12 * top))) stops.push(T[i]);
    }
    const ev = extremes(V), es = extremes(S), J = [0], R = new Float64Array(4);
    for (let i = 1; i < n; i++) J.push(J[i - 1] + (V[i] !== V[i - 1] && (hold || T[i] === T[i - 1]) ? 1 : 0));          // (how many jumps up to the point i)
    /** Its range over a stretch of time (js/ranges.js) */
    const iv = (a, b) => {
      const i = last(a), j = last(b), u = f(a), v = f(b);
      R[0] = Math.min(u, v); R[1] = Math.max(u, v); R[2] = R[3] = sl(i);
      if (i === j) return R;
      const q = ev(i + 1, j); R[0] = Math.min(R[0], q[0]); R[1] = Math.max(R[1], q[1]);
      if (J[j] > J[Math.max(0, i)]) { R[2] = -Infinity; R[3] = Infinity; return R; }
      const z = es(Math.max(0, i), j); R[2] = Math.min(i < 0 ? 0 : z[0], z[0]); R[3] = Math.max(i < 0 ? 0 : z[1], z[1]);
      return R;
    };
    return { f, df: (t) => sl(last(t)), next: (t) => BQ.ranges.after(stops, t), jump, iv, t0: T[0], t1: T[n - 1], n };
  }
  BQ.filesrc = { read, pack, cols, chosen, points, shape, through, clock, MAX, MAXROWS, UNITS: { ms: 1e-3, s: 1, min: 60, h: 3600, d: DAY } };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
