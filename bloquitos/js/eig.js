/* Eigenvalues of a real square matrix (balancing, Hessenberg form, QR with double shifts).
 * Same routine as circuit-simulator/js/transient.js (eigenvalues); returns [{re, im}] or null. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  function eigenvalues(A) {
    const n = A.length;
    const a = A.map(r => Array.from(r));
    if (n === 1) return [{ re: a[0][0], im: 0 }];
    for (const r of a) for (const v of r) if (!isFinite(v)) return null;
    // balancing: rows and columns brought to similar sizes by powers of two (no rounding)
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < n; i++) {
        let r = 0, c = 0;
        for (let j = 0; j < n; j++) if (j !== i) { c += Math.abs(a[j][i]); r += Math.abs(a[i][j]); }
        if (!(c > 0) || !(r > 0)) continue;
        const s = c + r;
        let f = 1, g = r / 2;
        while (c < g) { f *= 2; c *= 4; }
        g = r * 2;
        while (c > g) { f /= 2; c /= 4; }
        if ((c + r) / f < 0.95 * s) {
          again = true;
          for (let j = 0; j < n; j++) a[i][j] /= f;
          for (let j = 0; j < n; j++) a[j][i] *= f;
        }
      }
    }
    // Hessenberg form by eliminations with pivoting
    for (let m = 1; m < n - 1; m++) {
      let x = 0, i = m;
      for (let j = m; j < n; j++) if (Math.abs(a[j][m - 1]) > Math.abs(x)) { x = a[j][m - 1]; i = j; }
      if (i !== m) {
        for (let j = m - 1; j < n; j++) { const w = a[i][j]; a[i][j] = a[m][j]; a[m][j] = w; }
        for (let j = 0; j < n; j++) { const w = a[j][i]; a[j][i] = a[j][m]; a[j][m] = w; }
      }
      if (x !== 0) {
        for (i = m + 1; i < n; i++) {
          let y = a[i][m - 1];
          if (y === 0) continue;
          y /= x;
          for (let j = m; j < n; j++) a[i][j] -= y * a[m][j];
          for (let j = 0; j < n; j++) a[j][m] += y * a[j][i];
        }
      }
    }
    for (let i = 2; i < n; i++) for (let j = 0; j < i - 1; j++) a[i][j] = 0;
    // QR with double shifts
    const EPS = 2.220446049250313e-16, sign = (x, y) => (y >= 0 ? Math.abs(x) : -Math.abs(x));
    const out = new Array(n);
    let anorm = 0;
    for (let i = 0; i < n; i++) for (let j = Math.max(i - 1, 0); j < n; j++) anorm += Math.abs(a[i][j]);
    let nn = n - 1, t = 0;
    while (nn >= 0) {
      let its = 0, l;
      do {
        // a negligible element below the diagonal splits the matrix
        for (l = nn; l > 0; l--) {
          let s = Math.abs(a[l - 1][l - 1]) + Math.abs(a[l][l]);
          if (s === 0) s = anorm;
          if (Math.abs(a[l][l - 1]) <= EPS * s) { a[l][l - 1] = 0; break; }
        }
        let x = a[nn][nn];
        if (l === nn) { out[nn--] = { re: x + t, im: 0 }; break; }
        let y = a[nn - 1][nn - 1], w = a[nn][nn - 1] * a[nn - 1][nn];
        if (l === nn - 1) {
          // two roots at once
          const p = 0.5 * (y - x), q = p * p + w;
          let z = Math.sqrt(Math.abs(q));
          x += t;
          if (q >= 0) {
            z = p + sign(z, p);
            out[nn - 1] = { re: x + z, im: 0 };
            out[nn] = { re: z !== 0 ? x - w / z : x + z, im: 0 };
          } else {
            out[nn - 1] = { re: x + p, im: z };
            out[nn] = { re: x + p, im: -z };
          }
          nn -= 2;
          break;
        }
        if (its === 60) return null;
        if (its && its % 10 === 0) {
          // an exceptional shift
          t += x;
          for (let i = 0; i <= nn; i++) a[i][i] -= x;
          const s = Math.abs(a[nn][nn - 1]) + Math.abs(a[nn - 1][nn - 2]);
          y = x = 0.75 * s;
          w = -0.4375 * s * s;
        }
        its++;
        let m, p, q, r, z;
        for (m = nn - 2; m >= l; m--) {
          z = a[m][m];
          r = x - z;
          let s = y - z;
          p = (r * s - w) / a[m + 1][m] + a[m][m + 1];
          q = a[m + 1][m + 1] - z - r - s;
          r = a[m + 2][m + 1];
          s = Math.abs(p) + Math.abs(q) + Math.abs(r);
          p /= s; q /= s; r /= s;
          if (m === l) break;
          const u = Math.abs(a[m][m - 1]) * (Math.abs(q) + Math.abs(r));
          const v = Math.abs(p) * (Math.abs(a[m - 1][m - 1]) + Math.abs(z) + Math.abs(a[m + 1][m + 1]));
          if (u <= EPS * v) break;
        }
        for (let i = m; i < nn - 1; i++) { a[i + 2][i] = 0; if (i !== m) a[i + 2][i - 1] = 0; }
        for (let k = m; k < nn; k++) {
          if (k !== m) {
            p = a[k][k - 1];
            q = a[k + 1][k - 1];
            r = k + 1 !== nn ? a[k + 2][k - 1] : 0;
            x = Math.abs(p) + Math.abs(q) + Math.abs(r);
            if (x !== 0) { p /= x; q /= x; r /= x; }
          }
          const s = sign(Math.sqrt(p * p + q * q + r * r), p);
          if (s === 0) continue;
          if (k === m) { if (l !== m) a[k][k - 1] = -a[k][k - 1]; }
          else a[k][k - 1] = -s * x;
          p += s;
          x = p / s; y = q / s; z = r / s;
          q /= p; r /= p;
          for (let j = k; j <= nn; j++) {
            p = a[k][j] + q * a[k + 1][j];
            if (k + 1 !== nn) { p += r * a[k + 2][j]; a[k + 2][j] -= p * z; }
            a[k + 1][j] -= p * y;
            a[k][j] -= p * x;
          }
          const mmin = nn < k + 3 ? nn : k + 3;
          for (let i = l; i <= mmin; i++) {
            p = x * a[i][k] + y * a[i][k + 1];
            if (k + 1 !== nn) { p += z * a[i][k + 2]; a[i][k + 2] -= p * r; }
            a[i][k + 1] -= p * q;
            a[i][k] -= p;
          }
        }
      } while (true);
    }
    return out;
  }
  BQ.eigenvalues = eigenvalues;
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
