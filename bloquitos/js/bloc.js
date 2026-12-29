/* The « Bloc » tab of the panel: the editor of the selected block (cahier §8–§10).
 * Every block: what it does in one sentence, its values (a field that accepts a number, a parameter name or an
 * expression; a spring slider when the value is a number), the name and the unit of its output.
 * Sources: type, values, preview, instants where the solver stops, equivalent formula.
 * Non-linear blocks: their characteristic, with the operating point at the instant shown.
 * Équations d'état: a text, in two flavours (equations / matrices). */
(function (root) {
  'use strict';
  const BQ = root.BQ, panel = BQ.panel, TE = BQ.textedit, P = BQ.params, D = BQ.draw, BL = BQ.blocks, esc = D.esc, t = (...a) => BQ.t(...a);
  const app = () => BQ.app, S = () => BQ.app.S;
  const vals = () => { const r = app().run; return r.runs && r.runs[S().hi || 0] ? r.runs[S().hi || 0].vals : r.pm.vals; };
  const errsOf = (b) => app().run.errors.filter((e) => e.block === b.id || (e.blocks && e.blocks.includes(b.id)));
  const numP = (b, key) => { const r = P.evalExpr(b.p[key], vals()); return r.err || r.v.m ? NaN : r.v.s; };
  const fakeCx = (b) => ({ vals: vals(), P: (k) => numP(b, k), err: () => {} });
  const typeName = (b) => t(BL.labelKey(b.type, b.p));

  // ---------------------------------------------------------------------------------------------------
  // Rows
  // ---------------------------------------------------------------------------------------------------
  /** One value of a block. o: { label, unit, range: [min, max, step], expr: true (not a number: no slider, no value) } */
  function row(b, key, o) {
    const A = app(), run = A.run, src = String(b.p[key] == null ? '' : b.p[key]);
    const err = errsOf(b).find((e) => e.param === key);
    let slider = '', hint = '';
    if (!o.expr) {
      const num = BL.isNum(src), name = src.trim().replace(/µ/g, 'μ');
      const L = !num ? run.pm.defs.get(name) : null, via = L && L.isNum && !L.errs.length && !(run.sw && run.sw.key === L.name);
      if (num) slider = panel.sliderHTML('bs-' + key, +src, o.unit || '').replace('data-sl="1"', `data-sl="1" data-bps="${key}"`);
      else if (via) slider = panel.sliderHTML('pl-' + key, L.numVal, L.unitSrc || '').replace('data-sl="1"', `data-sl="1" data-lit="${L.i}"`);
      if (!err && !num) {
        const r = P.evalExpr(src, vals());
        if (r.v && !r.v.m) { const u = BQ.units.dimStr(r.v.d); hint = `<span>= ${esc(BQ.fmt(r.v.s))}${u ? ' ' + esc(u) : ''}</span>` + (via ? `<span class="muted">${esc(t('b_fromparams', L.name))}</span>` : run.sw && new RegExp('(^|[^' + BQ.expr.IDC + '0-9])' + run.sw.key + '($|[^' + BQ.expr.IDC + '0-9])').test(src) ? `<span class="swtag">${panel.SW} ${esc(D.dispName(run.sw.key))}</span>` : ''); }
      }
    }
    if (err) hint = `<span class="e">✕ ${esc(A.errText(err))}</span>` + (err.code === 'undef' && err.args[0] && !run.pm.defs.has(err.args[0]) ? `<button class="fix" data-addparam="${esc(err.args[0])}">${esc(t('fix_add', err.args[0] + ' = 1'))}</button>` : '');
    return `<div class="row${err ? ' err' : ''}"><label>${o.label}</label><div class="rf"><input class="fld mono" data-k="bp-${key}" data-bp="${key}" value="${esc(src)}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"><span class="un">${esc(o.unit || '')}</span></div>${slider}<div class="rhint" data-live="rh-${key}">${hint}</div></div>`;
  }
  const check = (b, key, label, note) => `<label class="chk row"><input type="checkbox" data-k="bc-${key}" data-bpc="${key}" ${b.p[key] ? 'checked' : ''}><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span></label>`;
  const seg = (b, key, opts, label) => `<div class="row seg-row">${label ? `<label>${esc(label)}</label>` : ''}<div class="seg sm" data-live="sg-${key}">${opts.map(([v, l]) => `<button data-bpo="${key}:${v}" class="${String(b.p[key]) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>`;

  // ---------------------------------------------------------------------------------------------------
  // Small plots drawn in SVG (preview of a source, characteristic of a non-linear block)
  // ---------------------------------------------------------------------------------------------------
  function mini(o) {
    const W = 320, H = o.h || 190, l = o.l || 44, r = 12, tp = o.yl ? 24 : 10, bt = o.xl ? 36 : 22, xr = o.xr, yr = o.yr;   // (a row above for the name of y, one below the graduations for the name of x)
    const X = (x) => l + (x - xr[0]) / (xr[1] - xr[0]) * (W - l - r), Y = (y) => H - bt - (y - yr[0]) / (yr[1] - yr[0]) * (H - tp - bt);
    const cl = (v, a, b2) => Math.max(a, Math.min(b2, v));
    const path = (pts) => { let d = '', pen = false; for (const p of pts) { if (!p || !isFinite(p[0]) || !isFinite(p[1])) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + cl(Y(p[1]), -20, H + 20).toFixed(1); pen = true; } return d; };
    let s = `<svg class="mini" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet"><rect class="mbg" x="${l}" y="${tp}" width="${W - l - r}" height="${H - tp - bt}"/>`;
    if (yr[0] < 0 && yr[1] > 0) s += `<path class="max" d="M${l} ${Y(0).toFixed(1)}H${W - r}"/>`;
    if (xr[0] < 0 && xr[1] > 0) s += `<path class="max" d="M${X(0).toFixed(1)} ${tp}V${H - bt}"/>`;
    // (every tick has its mark; a number that would be written over one already there is left out, the first given first:
    //  the thresholds of a relay at −2 and 2 keep theirs, and the 0 between them goes without)
    const seenX = [], seenY = [];
    for (const v of o.xt || []) if (v >= xr[0] && v <= xr[1]) {
      const lab = BQ.fmt(v, 3), x = X(v), half = lab.length * 3.2 + 3, free = seenX.every((q) => Math.abs(q[0] - x) >= q[1] + half);
      if (free) seenX.push([x, half]);
      s += `<path class="mtk" d="M${x.toFixed(1)} ${H - bt}v4"/>` + (free ? `<text class="mtx" x="${x.toFixed(1)}" y="${H - bt + 16}" text-anchor="middle">${esc(lab)}</text>` : '');
    }
    for (const v of o.yt || []) if (v >= yr[0] && v <= yr[1]) {
      const y = Y(v), free = seenY.every((q) => Math.abs(q - y) >= 12);
      if (free) seenY.push(y);
      s += `<path class="mtk" d="M${l - 4} ${y.toFixed(1)}h4"/>` + (free ? `<text class="mtx" x="${l - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${esc(BQ.fmt(v, 3))}</text>` : '');
    }
    for (const g of o.guides || []) s += g.x != null ? `<path class="mgd" d="M${X(g.x).toFixed(1)} ${tp}V${H - bt}"/>` : `<path class="mgd" d="M${l} ${Y(g.y).toFixed(1)}H${W - r}"/>`;
    for (const p of o.paths || []) s += `<path class="${p.cls || 'mln'}" d="${path(p.pts)}"${p.arrow ? ' marker-mid="url(#marw)"' : ''}/>`;
    for (const m of o.marks || []) if (isFinite(m.x) && isFinite(m.y)) s += `<circle class="${m.cls || 'mpt'}" cx="${cl(X(m.x), l, W - r).toFixed(1)}" cy="${cl(Y(m.y), tp, H - bt).toFixed(1)}" r="${m.r || 5}"/>`;
    const lab = (v) => (v && v.svg != null ? v.svg : esc(v));   // (a name comes as drawing markup, with its index)
    if (o.xl) s += `<text class="mlb" x="${W - r}" y="${H - 5}" text-anchor="end">${lab(o.xl)}</text>`;
    if (o.yl) s += `<text class="mlb" x="${l - 4}" y="${tp - 9}">${lab(o.yl)}</text>`;
    return s + '</svg>';
  }
  const pad = (a, b2, f) => { let d = b2 - a; if (!(d > 1e-12 * Math.max(1, Math.abs(a), Math.abs(b2)))) d = Math.max(Math.abs(a) * 0.5, 1); else d *= f; return [a - d, b2 + d]; };
  const sigIdx = (b, k) => { const r = app().shown(); if (!r || !r.sys) return -1; const q = r.sys.signals.find((x) => x.block === b.id && x.k === (k || 0) && !x.hidden); return q ? q.idx : -1; };
  const inIdx = (b, i) => { const w = S().model.wires.find((x) => x.to[0] === b.id && x.to[1] === i), src = w && app().block(w.from[0]); return src ? sigIdx(src, w.from[1]) : -1; };

  function srcPreview(b) {
    const A = app(), run = A.run, te = run.opt.tEnd, pts = [];
    let breaks = [];
    const kind = b.p.kind, i = run.res && !run.res.error ? sigIdx(b, 0) : -1;
    if (kind === 'bruit') {
      // the very sequence the simulation will use (same seed), as stairs of width Ts
      const Ts = tsNum(), un = b.p.law === 'unif', Pn = un ? { lo: numP(b, 'lo'), hi: numP(b, 'hi') } : { mean: numP(b, 'mean'), sigma: numP(b, 'sigma') }, seed = numP(b, 'seed');
      if (isFinite(Ts) && isFinite(seed) && Object.values(Pn).every(isFinite) && (un ? Pn.lo < Pn.hi : Pn.sigma >= 0)) {
        const n = Math.min(600, Math.floor(te / Ts * (1 + 1e-9)) + 1), sq = BL.noiseSeq(un ? 'unif' : 'gauss', Pn, seed, n);
        sq.forEach((v, k) => { pts.push([k * Ts, v]); pts.push([Math.min(te, (k + 1) * Ts), v]); });
      }
    }
    if (kind !== 'formule' && kind !== 'bruit') {
      const Pn = {};
      for (const [k] of BL.SRC_FIELDS[kind]) { if (k === 'one') continue; if (k === 'fT') Pn.per = b.p.mode === 'T' ? numP(b, 'T') : 1 / numP(b, 'f'); else Pn[k] = numP(b, k); }
      const sh = Object.values(Pn).every(isFinite) ? BL.srcShape(kind, Pn, !!b.p.one) : { err: 1 };
      if (!sh.err) {
        let tt = 0;
        for (let n = 0; n < 400 && tt < te; n++) { const nx = sh.next(tt); if (!(nx < te)) break; breaks.push(nx); tt = nx; }
        const ts = new Set();
        for (let k = 0; k <= 480; k++) ts.add(te * k / 480);
        for (const q of breaks.slice(0, 200)) { ts.add(Math.max(0, q - 1e-9 * te)); ts.add(q); }
        for (const x of [...ts].sort((a, c) => a - c)) pts.push([x, sh.f(x)]);
      }
    }
    if (kind === 'formule') {
      const E = BQ.expr, vs = vals();
      try {
        const ast = E.parse(String(b.p.fx)), N = 960;
        for (let k = 0; k <= N; k++) { const x = te * k / N, v = E.evalStatic(ast, (name) => { if (name === 't') return { s: x, d: E.D0 }; if (!vs.has(name)) throw { code: 'undef' }; return vs.get(name); }, () => {}); pts.push([x, v.m ? NaN : v.s]); }
        if (!pts.some((q) => isFinite(q[1]))) pts.length = 0;
      } catch (e) { pts.length = 0; }
    }
    if (!pts.length) return { svg: `<div class="mini none">${esc(t(kind === 'formule' ? 'src_nopreview_fx' : 'src_nopreview'))}</div>`, breaks: [] };
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { if (!isFinite(p[1])) continue; if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
    const yr = pad(Math.min(lo, 0), Math.max(hi, 0), 0.12), now = Math.min(S().t, te);
    const cur = pts.length ? (() => { let k = 0; while (k < pts.length - 1 && pts[k + 1][0] <= now) k++; return pts[k][1]; })() : NaN;
    return { svg: mini({ xr: [0, te], yr, paths: [{ pts, cls: 'mln' }], xt: [0, te / 2, te], yt: [...new Set([lo, hi, 0])], guides: now < te ? [{ x: now }] : [], marks: now < te ? [{ x: now, y: cur }] : [], xl: 't [s]', yl: { svg: D.nameSVG(b.name || 'u') + esc(b.unit ? ' [' + b.unit + ']' : '') } }), breaks };
  }
  // ---------------------------------------------------------------------------------------------------
  // The curve of a « Fonction » block. One input runs along x; the others are held at a value. What is not
  // chosen by hand comes from the simulation: the range of the input along x is the one it covered, an input
  // that is held has the value it had at the instant shown. What is chosen by hand is kept with the block
  // (b.view = { x: input along x, r: { input: [from, to] }, v: { input: value } }) and changes nothing of the
  // simulation: it is only how the curve is looked at.
  // ---------------------------------------------------------------------------------------------------
  const fnN = (b) => Math.max(1, Math.min(4, +b.p.n || 1));
  const cvNum = (v) => String(+(+v).toPrecision(4));
  /** A number typed in a field of the curve (a decimal comma is accepted), or NaN while it is not one yet. */
  const cvParse = (txt) => { const q = String(txt).trim().replace(',', '.').replace(/−/g, '-'); return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(q) ? +q : NaN; };
  /** The round number (1, 2 or 5 × a power of ten) at or above v. */
  const cvNice = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return +((m <= 1 + 1e-9 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p).toPrecision(1); };
  const cvOn = (v, step, how) => +(Math[how](v / step + (how === 'floor' ? 1e-9 : -1e-9)) * step).toPrecision(12);
  /** The scale of a slider over [a, z]: round steps (some 200 of them), ends on a step. */
  const cvScale = (a, z) => { const step = cvNice((z - a) / 200 || 1e-3); return [cvOn(a, step, 'floor'), cvOn(z, step, 'ceil'), step]; };
  /** [a, z] widened to round ends (a fiftieth of its width at most on each side): what is shown in the fields. */
  const cvRound = (a, z) => { const q = cvNice((z - a) / 50); return [cvOn(a, q, 'floor'), cvOn(z, q, 'ceil')]; };
  /** Round graduations within [lo, hi]: as many (up to `most`) as `fits` says there is room for. */
  function cvTicks(lo, hi, most, fits) {
    let out = [];
    for (let n = most; n >= 1; n--) {
      const step = cvNice((hi - lo) / n); out = [];
      for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + 1e-9 * step; k++) out.push(+(k * step).toPrecision(12));
      if (out.length >= 2 && fits(out)) return out;
    }
    return out.length ? out : [lo, hi];
  }
  // A slider keeps its scale for the time of a drag (the scale follows what is set: it would slip under the finger).
  let cvHold = null;
  const CV_DEF = [-2.4, 2.4];                                    // (no simulation to tell where the input goes)
  function fnView(b) {
    const A = app(), n = fnN(b), v = b.view || {}, run = A.shown(), res = run && run.res && run.res.Y && !run.res.error ? run.res : null;
    const x = Number.isInteger(v.x) && v.x >= 0 && v.x < n ? v.x : 0, ins = [];
    for (let i = 0; i < n; i++) {
      const ii = res ? inIdx(b, i) : -1, U = ii >= 0 ? res.Y[ii] : null;
      let lo = Infinity, hi = -Infinity;
      if (U) for (let k = 0; k < U.length; k++) { if (U[k] < lo) lo = U[k]; if (U[k] > hi) hi = U[k]; }
      const seen = U && isFinite(lo) && isFinite(hi) ? [lo, hi] : null;
      const raw = v.r && Array.isArray(v.r[i]) && v.r[i].length === 2 && v.r[i].every((q) => typeof q === 'number' && isFinite(q)) ? v.r[i] : null;
      const auto = !seen ? CV_DEF : cvRound(...(seen[1] > seen[0] ? [seen[0] - 0.03 * (seen[1] - seen[0]), seen[1] + 0.03 * (seen[1] - seen[0])] : pad(seen[0], seen[0], 1)));
      const mv = v.v && typeof v.v[i] === 'number' && isFinite(v.v[i]) ? v.v[i] : null, now = U ? A.cleanAt(res, ii, S().t) : NaN;
      const w = S().model.wires.find((q) => q.to[0] === b.id && q.to[1] === i), sb = w && A.block(w.from[0]);
      ins.push({ i, name: n > 1 ? 'u' + (i + 1) : 'u', from: sb && sb.name ? sb.name : '', ii, U, seen, auto, raw, bad: !!raw && !(raw[0] < raw[1]), range: raw && raw[0] < raw[1] ? raw : auto,
        val: mv != null ? mv : isFinite(now) ? now : 1, byHand: mv != null });
    }
    return { n, x, ins, res };
  }
  /** y = f(input along x), the other inputs held (parameters at their current values). */
  function fnChr(b, V) {
    const vs = vals(), E = BQ.expr;
    let ast;
    try { ast = E.parse(String(b.p.f)); } catch (e) { return null; }
    const tt = isFinite(S().t) ? S().t : 0;
    // (moving: the formula reads the time, so its curve is the one of the instant shown and changes with it)
    const ch = { fn: true, kinks: [], moving: false, f: (u) => { try { const v = E.evalStatic(ast, (name) => {
      const m = /^u([1-4])?$/.exec(name), k = m ? (m[1] ? +m[1] - 1 : 0) : -1;
      if (k >= 0 && k < V.n) return { s: k === V.x ? u : V.ins[k].val, d: E.D0 };
      if (name === 't') { ch.moving = true; return { s: tt, d: E.D0 }; }
      if (!vs.has(name)) throw { code: 'undef' };
      return vs.get(name);
    }, () => {}); return v.m ? NaN : v.s; } catch (e) { return NaN; } } };
    for (const u of [0, 1, -1]) ch.f(u);
    return ch;
  }
  function fnPlot(b) {
    const A = app(), V = fnView(b), ch = fnChr(b, V);
    if (!ch) return '';
    const X = V.ins[V.x], [lo, hi] = X.range, oi = V.res ? sigIdx(b, 0) : -1, Yv = oi >= 0 ? V.res.Y[oi] : null, U = Yv ? X.U : null;
    const pts = [], paths = [], marks = [];
    for (let k = 0; k <= 240; k++) { const u = lo + (hi - lo) * k / 240; pts.push([u, ch.f(u)]); }
    let y0 = Infinity, y1 = -Infinity;
    const ext = (v) => { if (isFinite(v)) { if (v < y0) y0 = v; if (v > y1) y1 = v; } };
    for (const q of pts) ext(q[1]);
    paths.push({ pts, cls: 'mln' });
    if (U) {
      // Where the block worked. With one input and a formula that does not read the time, the samples lie on the
      // curve: it is followed between the smallest and the largest input (straight lines between samples would
      // cut across it whenever the input jumped). Otherwise the curve drawn is the one of an instant, or of a
      // value of the other inputs, and the samples are shown as they came.
      if (V.n === 1 && !ch.moving) {
        const a = Math.max(lo, X.seen[0]), z = Math.min(hi, X.seen[1]);
        if (a <= z) paths.unshift({ pts: [[a, ch.f(a)], ...pts.filter((q) => q[0] > a && q[0] < z), [z, ch.f(z)]], cls: 'mseen' });
      } else {
        // (cut at the ends of the range along x: a range set by hand may be narrower than what the input covered)
        const st = Math.max(1, Math.floor(U.length / 1500)), traj = [], inside = (u) => u >= lo && u <= hi;
        const cut = (p, q, e) => [e, p[1] + (q[1] - p[1]) * (e - p[0]) / (q[0] - p[0])], side = (u) => (u < lo ? lo : hi);
        let prev = null;
        for (let k = 0; k < U.length; k += st) {
          const cur = [U[k], Yv[k]], on = inside(cur[0]);
          if (!prev) { if (on) traj.push(cur); }
          else if (Math.max(prev[0], cur[0]) < lo || Math.min(prev[0], cur[0]) > hi) traj.push(null);      // (all of it outside)
          else {
            if (!inside(prev[0])) traj.push(null, cut(prev, cur, side(prev[0])));
            traj.push(on ? cur : cut(prev, cur, side(cur[0])));
          }
          if (on) ext(cur[1]);
          prev = cur;
        }
        paths.unshift({ pts: traj, cls: 'mtr' });
      }
      // the operating point is the instant the animation bar shows: without the bar there is no instant to show
      if (S().lay.player) { const mx = A.valueAt(V.res, X.ii, S().t); if (mx >= lo && mx <= hi) marks.push({ x: mx, y: A.valueAt(V.res, oi, S().t) }); }
    }
    if (!isFinite(y0)) return `<div class="mini none">${esc(t('cv_nan'))}</div>`;
    // round graduations, as many as there is room for (the margin on the left is as wide as the longest of them)
    const yr = pad(Math.min(y0, 0), Math.max(y1, 0), 0.14), len = (q) => BQ.fmt(q, 3).length;
    const yt = cvTicks(yr[0], yr[1], 5, (l) => l.length * 16 <= 130), left = Math.max(44, 12 + 7 * Math.max(...yt.map(len)));
    const xt = cvTicks(lo, hi, 6, (l) => l.length * (6.5 * Math.max(...l.map(len)) + 12) <= 320 - left - 12);
    // what each stroke is, in its colour
    const held = V.ins.filter((q) => q.i !== V.x).map((q) => `<b class="mono">${esc(q.name)}</b> = ${esc(BQ.fmt(q.val, 3))}`), tNow = BQ.fmt(isFinite(S().t) ? S().t : 0, 3);
    const lg = [`<li><i class="lg-ln"></i><span>${esc(t('cv_lg_fn'))}${held.length ? ', ' + esc(t('cv_lg_with')) + ' ' + held.join(', ') : ''}${ch.moving ? ', ' + esc(t('cv_lg_at', tNow)) : ''}</span></li>`];
    if (paths.length > 1) lg.push(`<li><i class="${paths[0].cls === 'mseen' ? 'lg-band' : 'lg-tr'}"></i><span>${esc(t('cv_lg_seen'))}</span></li>`);
    if (marks.length) lg.push(`<li><i class="lg-pt"></i><span>${esc(t('cv_lg_dot', tNow))}</span></li>`);
    return mini({ h: 190, l: left, xr: [lo, hi], yr, paths, marks, xt, yt, xl: { svg: D.nameSVG(V.n > 1 ? X.name : X.from || 'u') }, yl: { svg: D.nameSVG(b.name || 'y') } })
      + `<ul class="fcv-lg">${lg.join('')}</ul>`;
  }
  /** The scale of the slider(s) of an input: what it covered in the simulation and half as much on each side,
   *  widened to what is set by hand (a value typed further away). */
  function cvTrack(b, q) {
    if (cvHold && cvHold.k === b.id + ':' + q.i) return [cvHold.a, cvHold.z, cvHold.step];
    const w = (q.auto[1] - q.auto[0]) / 2, lo = Math.min(q.range[0], q.val), hi = Math.max(q.range[1], q.val);
    let a = q.auto[0] - w, z = q.auto[1] + w;
    // (what is set beyond that: the rail goes a little further still, so that the knob is not left against its end)
    // A knob that rests in the zone of an end would have nowhere to go: pressed there, it does not move, and
    // nothing would push the end (seen by Franco: a knob let go on the end of its rail stayed on it).
    const full = Math.max(z, hi) - Math.min(a, lo), more = 0.15 * full, zone = 0.05 * full;
    if (lo <= a + zone) a = Math.min(a, lo) - more;
    if (hi >= z - zone) z = Math.max(z, hi) + more;
    return cvScale(a, z);
  }
  // A knob held near an end of its rail pushes that end further, faster and faster (asked by Franco, 27/12/2026:
  // «un poquito magnético», so that the limits are moved without typing a number). It starts after a short
  // while, so that a knob merely brought to the end leaves the rail as it is. « Near »: within cvZone of the end,
  // not on it — a hand that holds a knob trembles by a pixel, and on a short rail a pixel is a step: the push
  // used to start over at every tremble and never came (seen by Franco on the slider of a held input).
  let cvPush = null;
  const cvZone = (el) => Math.max(1.5 * +el.step, 0.03 * (+el.max - +el.min));
  const cvPushing = (el, dir) => !!cvPush && cvPush.el === el && cvPush.dir === dir && cvPush.wait <= 0;
  function cvPushStop() { if (cvPush) { clearInterval(cvPush.timer); if (cvPush.el.parentElement) cvPush.el.parentElement.classList.remove('push-hi', 'push-lo'); cvPush = null; } }
  function cvPushStart(el, dir, k, apply) {
    if (cvPush && cvPush.el === el && cvPush.dir === dir) return;
    cvPushStop();
    const p = cvPush = { el, dir, k, wait: 6, left: 400, rate: 0.008, timer: setInterval(() => {
      if (cvPush !== p) return;
      const v = +el.value;
      if (!cvHold || !document.body.contains(el) || p.left-- <= 0 || (dir > 0 ? v < +el.max - cvZone(el) : v > +el.min + cvZone(el))) { cvPushStop(); return; }
      if (p.wait-- > 0) return;
      const far = (cvHold.z - cvHold.a) * (1 + p.rate), step = cvNice(far / 200), n = Math.ceil(far / step - 1e-9);
      p.rate = Math.min(0.025, p.rate * 1.03);
      if (dir > 0) cvHold.z = +(cvHold.a + n * step).toPrecision(12); else cvHold.a = +(cvHold.z - n * step).toPrecision(12);
      cvHold.step = step;
      apply(dir > 0 ? cvHold.z : cvHold.a);
    }, 50) };
  }
  /** The settings of the curve, under it: which input runs along x and over what range, the value of the others.
   *  Each input has a slider (two knobs for a range) and fields; on its slider, in the colour of the simulation,
   *  what the input covered. */
  function fnCurve(b) {
    const V = fnView(b), X = V.ins[V.x], live = !!(V.res && S().lay.player), rz = (what, i, on, tip) => `<button class="fcv-z" data-cvreset="${what}:${i}" title="${esc(t(tip))}" aria-label="${esc(t(tip))}"${on ? '' : ' disabled'}>↺</button>`;
    const nm = (q) => `<b class="mono">${esc(q.name)}</b>${V.n > 1 && q.from ? ` <span class="fcv-from">(${D.nameHTML(q.from)})</span>` : ''}`;
    const fld = (k, attr, v, label) => `<input class="fld mono" data-k="${k}" ${attr} value="${cvNum(v)}" inputmode="text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(label)}">`;
    const at = (v, a, z) => Math.max(0, Math.min(1, (v - a) / (z - a))).toFixed(4);
    const pushed = (q) => (cvPush && cvPush.wait <= 0 && cvPush.k === b.id + ':' + q.i ? (cvPush.dir > 0 ? ' push-hi' : ' push-lo') : '');   // (the end being pushed shows it)
    const seen = (q, a, z) => `<i class="fcv-seen" style="--p0:${q.seen ? at(q.seen[0], a, z) : 0};--p1:${q.seen ? at(q.seen[1], a, z) : 0}"${q.seen ? '' : ' hidden'}></i>`;
    let s = V.n > 1 ? `<div class="row seg-row"><label>${esc(t('cv_axis'))}</label><div class="seg sm" data-live="cv-x">${V.ins.map((q) => `<button data-cvx="${q.i}" class="${q.i === V.x ? 'on' : ''}">${esc(q.name)}</button>`).join('')}</div></div>` : '';
    { const [a, z, step] = cvTrack(b, X), R = X.range, shown = X.raw || X.auto, sl = (side) => `<input type="range" class="fcv-sl${side === 0 && +at(R[0], a, z) > 0.5 ? ' top' : ''}" data-k="cv-rs${side}" data-cvrs="${X.i}:${side}" min="${a}" max="${z}" step="${step}" value="${R[side]}" aria-label="${esc(X.name + ' ' + t(side ? 'cv_to' : 'cv_from'))}">`;
      s += `<div class="row fcv-row${X.bad ? ' err' : ''}"><label>${esc(t('cv_range'))} ${nm(X)}</label>`
        + `<div class="fcv-tr two${pushed(X)}">${seen(X, a, z)}<i class="fcv-sel" style="--p0:${at(R[0], a, z)};--p1:${at(R[1], a, z)}"></i>${sl(0)}${sl(1)}</div>`
        + `<div class="fcv-f"><span class="muted">${esc(t('cv_from'))}</span>${fld('cv-lo', `data-cvr="${X.i}:0"`, shown[0], t('cv_from'))}<span class="muted">${esc(t('cv_to'))}</span>${fld('cv-hi', `data-cvr="${X.i}:1"`, shown[1], t('cv_to'))}${rz('r', X.i, !!X.raw, 'cv_reset_r')}</div>`
        + `<div class="rhint" data-live="cv-rh">${X.bad ? `<span class="e">✕ ${esc(t('cv_badrange'))}</span>` : `<span class="muted">${esc(t(X.raw ? 'cv_byhand' : X.seen ? 'cv_auto_r' : 'cv_auto_r0'))}</span>`}</div></div>`; }
    for (const q of V.ins) {
      if (q.i === V.x) continue;
      const [a, z, step] = cvTrack(b, q);
      s += `<div class="row fcv-row"><label>${esc(t('cv_held'))} ${nm(q)}</label><div class="fcv-f"><div class="fcv-tr${pushed(q)}">${seen(q, a, z)}<input type="range" class="fcv-sl" data-k="cv-s${q.i}" data-cvs="${q.i}" min="${a}" max="${z}" step="${step}" value="${q.val}" aria-label="${esc(q.name)}"></div>`
        + `${fld('cv-v' + q.i, `data-cvv="${q.i}"`, q.val, q.name)}${rz('v', q.i, q.byHand, 'cv_reset_v')}</div>`
        + `<div class="rhint" data-live="cv-vh${q.i}"><span class="muted">${esc(q.byHand ? t('cv_byhand') : !q.U ? t('cv_auto_v0') : live ? t('cv_auto_vt', BQ.fmt(S().t, 3)) : t('cv_auto_vend'))}</span></div></div>`;
    }
    return `<div class="fcv">${s}</div>`;
  }
  /** A change of how the curve is looked at (kept with the block, one step of the history per gesture). */
  function cvEdit(b, key, fn) {
    const A = app();
    A.checkpoint(t('cv_act'), key ? 'cv:' + b.id + ':' + key : null);
    BL.fnViewFit(b);
    const v = b.view = b.view || {}; v.r = v.r || {}; v.v = v.v || {};
    fn(v);
    BL.fnViewFit(b);
    A.viewed({ hard: !key });
  }
  function charPlot(b) {
    const A = app(), run = A.shown(), def = BL.DEFS[b.type];
    if (b.type === 'fn') return fnPlot(b);
    const ch = def.chr(b, fakeCx(b));
    if (!ch) return '';
    const ks = (ch.kinks || []).filter(isFinite);
    const ii = inIdx(b, 0), oi = sigIdx(b, 0), res = run && run.res;
    let a = ks.length ? Math.min(...ks) : -1, z = ks.length ? Math.max(...ks) : 1;
    const flat = !(z - a > 0), w = flat ? Math.max(Math.abs(a), 1) * 1.5 : Math.max(z - a, Math.abs(a), Math.abs(z)) * 0.7;
    let lo = Math.min(a - w, -w * 0.4), hi = Math.max(z + w, w * 0.4);
    // Where the block worked during the run. A characteristic that does not change is followed along the curve
    // itself: joining the samples with straight lines cut across it whenever the input jumped (a step went from
    // the origin to its last point in one diagonal stroke). Only a formula that reads the time, whose curve moves,
    // keeps the samples as they come.
    const traj = [], seen = [], moving = !!ch.moving;
    let u0 = Infinity, u1 = -Infinity;
    if (res && ii >= 0 && oi >= 0) {
      const U = res.Y[ii], Yv = res.Y[oi], st = Math.max(1, Math.floor(U.length / 500));
      for (let k = 0; k < U.length; k++) { if (U[k] < u0) u0 = U[k]; if (U[k] > u1) u1 = U[k]; }
      if (moving) for (let k = 0; k < U.length; k += st) traj.push([U[k], Yv[k]]);
      const lim = 4 * (hi - lo);
      if (isFinite(u0) && ch.fn && u1 > u0) { lo = u0 - 0.03 * (u1 - u0); hi = u1 + 0.03 * (u1 - u0); }       // (a formula is only drawn where the input went)
      else if (isFinite(u0) && flat && u1 > u0) { const q = Math.max(Math.abs(u0), Math.abs(u1)) * 1.15; lo = -q; hi = q; }
      else if (isFinite(u0)) { lo = Math.min(lo, Math.max(u0 - 0.08 * (u1 - u0), lo - lim)); hi = Math.max(hi, Math.min(u1 + 0.08 * (u1 - u0), hi + lim)); }
    }
    const paths = [], marks = [], guides = [];
    let y0 = Infinity, y1 = -Infinity;
    const ext = (v) => { if (isFinite(v)) { if (v < y0) y0 = v; if (v > y1) y1 = v; } };
    const U = res && ii >= 0 && oi >= 0 ? res.Y[ii] : null, Yv = U ? res.Y[oi] : null;
    if (ch.relay) {
      const { uh, ul, yh, yl } = ch.relay;
      paths.push({ pts: [[lo, yl], [(lo + uh) / 2, yl], [uh, yl], [uh, (yl + yh) / 2], [uh, yh], [hi, yh]], cls: 'mln', arrow: true });
      paths.push({ pts: [[hi, yh], [(hi + ul) / 2, yh], [ul, yh], [ul, (yl + yh) / 2], [ul, yl], [lo, yl]], cls: 'mln b', arrow: true });
      ext(yl); ext(yh);
      if (U) {
        // each branch over the inputs it saw, and the threshold of every switch that happened
        const R = [[Infinity, -Infinity], [Infinity, -Infinity]];
        let was = -1, up = false, down = false;
        for (let k = 0; k < U.length; k++) {
          const st = Math.abs(Yv[k] - yh) <= Math.abs(Yv[k] - yl) ? 1 : 0;
          if (U[k] < R[st][0]) R[st][0] = U[k];
          if (U[k] > R[st][1]) R[st][1] = U[k];
          if (was === 0 && st === 1) up = true;
          if (was === 1 && st === 0) down = true;
          was = st;
        }
        if (up) { R[0][1] = Math.max(R[0][1], uh); R[1][0] = Math.min(R[1][0], uh); seen.push([[uh, yl], [uh, yh]]); }
        if (down) { R[1][0] = Math.min(R[1][0], ul); R[0][1] = Math.max(R[0][1], ul); seen.push([[ul, yh], [ul, yl]]); }
        if (R[0][0] <= R[0][1]) seen.push([[R[0][0], yl], [R[0][1], yl]]);
        if (R[1][0] <= R[1][1]) seen.push([[R[1][0], yh], [R[1][1], yh]]);
      }
    } else {
      const xs = new Set();
      for (let k = 0; k <= 240; k++) xs.add(lo + (hi - lo) * k / 240);
      for (const q of ks) { xs.add(q); xs.add(q - 1e-9 * (hi - lo)); xs.add(q + 1e-9 * (hi - lo)); }
      const pts = [...xs].sort((p, q) => p - q).map((u) => [u, ch.f(u)]);
      if (ch.fric) {
        const { Fs } = ch.fric;
        paths.push({ pts: pts.filter((p) => p[0] < 0), cls: 'mln' }, { pts: pts.filter((p) => p[0] > 0), cls: 'mln' }, { pts: [[0, -Fs], [0, Fs]], cls: 'mln stick' });
        ext(-Fs); ext(Fs);
        for (const p of pts) if (p[0] !== 0) ext(p[1]);
      } else { paths.push({ pts, cls: 'mln' }); for (const p of pts) ext(p[1]); }
      if (U && !moving && u0 <= u1) {
        // the curve between the smallest and the largest input (each side of zero by itself for friction, and
        // at v = 0 the forces it held while stuck)
        const along = (a2, z2) => (a2 <= z2 ? [[a2, ch.f(a2)], ...pts.filter((q) => q[0] > a2 && q[0] < z2), [z2, ch.f(z2)]] : null);
        if (ch.fric) {
          let n1 = -Infinity, p0 = Infinity, s0 = Infinity, s1 = -Infinity;
          for (let k = 0; k < U.length; k++) {
            if (U[k] < 0) { if (U[k] > n1) n1 = U[k]; } else if (U[k] > 0) { if (U[k] < p0) p0 = U[k]; }
            else { if (Yv[k] < s0) s0 = Yv[k]; if (Yv[k] > s1) s1 = Yv[k]; }
          }
          if (u0 < 0) seen.push(along(u0, n1));
          if (u1 > 0) seen.push(along(p0, u1));
          if (s0 <= s1) seen.push([[0, s0], [0, s1]]);
        } else seen.push(along(u0, u1));
      }
    }
    for (const p of traj) ext(p[1]);
    if (traj.length) paths.unshift({ pts: traj, cls: 'mtr' });
    for (const q of seen) if (q) paths.unshift({ pts: q, cls: 'mseen' });
    // the operating point is the instant the animation bar shows: without the bar there is no instant to show
    if (U && S().lay.player) marks.push({ x: A.valueAt(res, ii, S().t), y: A.valueAt(res, oi, S().t) });
    const yr = pad(Math.min(y0, 0), Math.max(y1, 0), 0.14);
    const names = def.ins ? def.ins(b) : [''], src = S().model.wires.find((x) => x.to[0] === b.id && x.to[1] === 0), sb = src && A.block(src.from[0]);
    return mini({ h: 190, xr: [lo, hi], yr, paths, marks, guides, xt: [...new Set(ks.concat([0]))].slice(0, 5), yt: [...new Set((ch.relay ? [ch.relay.yl, ch.relay.yh] : ch.fric ? [ch.fric.Fs, -ch.fric.Fs, ch.fric.Fc] : ks.map((q) => ch.f(q))).concat([0]))].slice(0, 5), xl: { svg: D.nameSVG(names[0] || (sb && sb.name) || 'u') }, yl: { svg: D.nameSVG(b.name || 'y') } });
  }

  // ---------------------------------------------------------------------------------------------------
  // Editors
  // ---------------------------------------------------------------------------------------------------
  const SRC_RANGE = { r: [1, 99, 1], phi: [-180, 180, 1] };
  /** The sampling period of the diagram: its number, or NaN. */
  const tsNum = () => { const m = S().model, r = P.evalExpr(String(m.sim.Ts != null && String(m.sim.Ts).trim() !== '' ? m.sim.Ts : '0.1'), vals()); return r.err || r.v.m || !(r.v.s > 0) ? NaN : r.v.s; };
  /** The row of Ts in the editor of a sampled block: there is one Ts for the whole diagram, set from any of them. */
  function tsRow() {
    const m = S().model, src = m.sim.Ts == null ? '' : String(m.sim.Ts), v = tsNum(), e = app().run.errors.find((x) => x.sim === 'Ts');
    const hint = e || !isFinite(v) ? `<span class="e">✕ ${esc(t(e ? 'err_' + e.code : 'err_tsbad'))}</span>` : !BL.isNum(src || '0.1') ? `<span>= ${esc(BQ.fmt(v))} s</span>` : '';
    return `<div class="row${e || !isFinite(v) ? ' err' : ''}"><label>${esc(t('ts_lab'))}</label><div class="rf"><input class="fld mono" data-k="sim-Ts" data-sim="Ts" value="${esc(src)}" placeholder="0.1" spellcheck="false" autocapitalize="off" autocomplete="off"><span class="un">s</span></div><div class="rhint" data-live="rh-Ts">${hint}</div></div><p class="muted small">${esc(t('ts_note'))}</p>`;
  }
  function srcEditor(b) {
    const kind = b.p.kind, U = pUnit(b);
    const chips = `<div class="kinds">${BL.SRC_KINDS.map((k) => `<button data-kind="${k}" class="${k === kind ? 'on' : ''}" title="${esc(t('src_' + k))}">${k === 'formule' ? '<span class="fx">f(t)</span>' : `<svg viewBox="0 0 26 17" width="30" height="20"><path d="${D.ICON[k]}"/></svg>`}<span>${esc(t('src_' + k))}</span></button>`).join('')}</div>`;
    let rows = '';
    if (kind === 'formule') {
      // what is written comes first: the name of the signal, the expression, what it may hold; its curve follows
      const run = app().run, names = new Set([...run.pm.defs.keys(), 't']), err = errsOf(b).find((e) => e.param === 'fx');
      const lines = String(b.p.fx).split('\n');
      rows = `<div class="row"><label>${D.nameHTML(b.name || 'u')}(t) =</label></div>` + TE.html({ id: 'fx', cls: 'small nogut', text: b.p.fx, noGut: true, label: t('src_formule'), rows: lines.map((raw, i) => ({ html: TE.exprLineHTML(raw, err && err.pos && lines.length === 1 ? err.pos : null, names), err: !!err && i === 0 })) })
        + `<div class="rhint" data-live="rh-fx">${err ? `<span class="e">✕ ${esc(app().errText(err))}</span>` : ''}</div>`
        + `<p class="muted small">${esc(t('fx_help'))}</p><button class="btn sm fxbtn" data-fxhelp="fx">ƒ ${esc(t('fx_open'))}</button>`
        + `<div class="pop${S().ed.comp && S().ed.compFor === 'fx' ? ' on' : ''}" data-live="pop">${S().ed.comp && S().ed.compFor === 'fx' ? TE.popupHTML(S().ed.comp, S().ed.compSel || 0, t) : ''}</div>`;
    } else if (kind === 'bruit') {
      const un = b.p.law === 'unif';
      rows = seg(b, 'law', [['gauss', t('noise_gauss')], ['unif', t('noise_unif')]])
        + (un ? row(b, 'lo', { label: esc(t('sf_lo')), unit: U }) + row(b, 'hi', { label: esc(t('sf_hi')), unit: U }) : row(b, 'mean', { label: esc(t('sf_mean')), unit: U }) + row(b, 'sigma', { label: esc(t('sf_sigma')), unit: U }))
        + row(b, 'seed', { label: esc(t('sf_seed')), expr: true }) + `<p class="muted small">${esc(t('noise_seed_note'))}</p>` + tsRow() + `<p class="muted small">${esc(t('noise_ts_note'))}</p>`;
    } else {
      for (const [k, u] of BL.SRC_FIELDS[kind]) {
        const unit = u === 'U' ? U : u === 'U/s' ? (U ? U + '/s' : '') : u;
        if (k === 'one') rows += check(b, 'one', t('sf_one'), t('sf_one_note'));
        else if (k === 'fT') rows += seg(b, 'mode', [['f', t('sf_f')], ['T', t('sf_T')]]) + (b.p.mode === 'T' ? row(b, 'T', { label: esc(t('sf_T')), unit: 's' }) : row(b, 'f', { label: esc(t('sf_f')), unit: 'Hz' }));
        else if (k === 'T' && b.p.one && kind !== 'creneau') continue;
        else rows += row(b, k, { label: esc(t('sf_' + k)), unit, range: SRC_RANGE[k] });
      }
    }
    const pv = srcPreview(b), fm = kind === 'formule' || kind === 'bruit' ? '' : BL.srcFormula(kind, b.p);
    // the kind of signal and what it is; then what is set; then the curve that results
    const curve = `<div class="fsec"><h4>${esc(t('src_curve'))}</h4></div><div data-live="srcpv">${pv.svg}</div>`;
    // a formula is written, then its curve is read; values tuned with sliders keep the curve just above them, in view while a slider moves
    return `<div class="fsec"><h4>${esc(t('src_kind'))}</h4><button class="qm" data-srchelp="1" title="${esc(t('srch_title'))}" aria-label="${esc(t('srch_title'))}">?</button></div>
      ${chips}<p class="bdesc kd" data-live="srckd">${esc(t('srcd_' + kind))}</p>${kind === 'formule' ? rows + curve : curve + `<div class="fsec"><h4>${esc(t('src_values'))}</h4></div>` + rows}`
      + (fm ? `<div class="formula"><div data-live="srcfm"><span class="muted">${esc(t('src_equiv'))}</span><code>${D.nameHTML(b.name || 'u')}(t) = ${esc(fm)}</code></div><button class="fix sec" data-bact="toformula">${esc(t('src_toformula'))}</button></div>` : '');
  }
  /** The eight kinds of source, each with its drawing, what it is and what is set. */
  function srcHelp() {
    app().modal(`<div class="mhead"><h2>${esc(t('srch_title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="✕">✕</button></div>
      <div class="shelp"><p>${esc(t('srch_intro'))}</p>${BL.SRC_KINDS.map((k) => `<div class="shm srck"><div class="srci">${k === 'formule' ? '<span class="fx">f(t)</span>' : `<svg viewBox="0 0 26 17" width="44" height="29"><path d="${D.ICON[k]}"/></svg>`}</div><div><b>${esc(t('src_' + k))}</b><p>${esc(t('srcd_' + k))}</p>${k === 'formule' ? '' : `<p class="muted">${esc(t('srch_set'))} ${(k === 'bruit' ? ['mean', 'sigma', 'lo', 'hi', 'seed'].map((f) => [f]) : BL.SRC_FIELDS[k]).filter(([f]) => f !== 'one').map(([f]) => esc(f === 'fT' ? t('sf_f') + ' / ' + t('sf_T') : t('sf_' + f))).join(' · ')}${k === 'bruit' ? ' · Ts' : ''}</p>`}</div></div>`).join('')}
      <p>${esc(t('srch_more'))}</p></div>`);
  }
  function sumEditor(b) {
    const A = app(), m = S().model, n = b.p.signs.length;
    const ins = Array.from({ length: n }, (_, i) => {
      const w = m.wires.find((x) => x.to[0] === b.id && x.to[1] === i), sb = w && A.block(w.from[0]);
      const auto = b.autoNeg && b.autoNeg[i] && b.p.signs[i] === '-';
      return `<div class="sumrow"><button class="sgnb ${b.p.signs[i] === '-' ? 'm' : 'p'}" data-sgn="${i}" title="${esc(t('sum_toggle'))}">${b.p.signs[i] === '-' ? '−' : '+'}</button><span class="grow">${sb ? esc(panel.blockLabel(sb)) : `<i class="muted">${esc(t('sum_free'))}</i>`}${auto ? ` <small class="tagauto">${esc(t('sum_auto'))}</small>` : ''}</span>${n > 1 ? `<button class="tbtn" data-rmin="${i}" title="${esc(t('sum_rm'))}">✕</button>` : ''}</div>`;
    }).join('');
    return `${seg(b, 'shape', [['cercle', t('sum_circle')], ['rect', t('sum_rect')]], t('sum_shape'))}
      <div class="row"><label>${esc(t('sum_signs'))}</label><div class="rf"><input class="fld mono" data-k="bp-signs" data-bp="signs" value="${esc(b.p.signs)}" spellcheck="false" autocomplete="off"><span class="un"></span></div><div class="rhint"></div></div>
      <div data-live="sumins">${ins}</div><button class="ladd" data-bact="addin">＋ ${esc(t('sum_add'))}</button>
      <p class="muted small">${esc(t(b.p.shape === 'rect' ? 'sum_hint_rect' : 'sum_hint'))}</p>`;
  }
  const ssDrop = (b) => { const s = S(); s.model.wires = s.model.wires.filter((w) => !(w.to[0] === b.id && w.to[1] >= BL.nin(b)) && !(w.from[0] === b.id && w.from[1] >= BL.nout(b))); };
  /** « Équations » ↔ « Système linéaire »: the block holds one system, so the other writing is that of the same
   *  system. When it has none (equations that are not linear, matrices in error), nothing is switched: a card
   *  says why and offers to erase the system. */
  function ssMode(b, to) {
    const s = S();
    s.ed.ssAsk = null; s.ed.comp = null;
    if (b.p.mode === to) { panel.render(); return; }
    const r = BL.ssSwitch(b.p, to);
    if (!r.ok) { s.ed.ssAsk = Object.assign({ id: b.id, to }, r); panel.render(); return; }
    app().edit(t('act_edit'), () => { Object.assign(b.p, r.patch); ssDrop(b); }, null, { hard: true });
  }
  function ssAsk(b, ask) {
    const toLin = ask.to === 'lin', hard = ['errors', 'noinput'].includes(ask.why);
    const title = toLin ? (hard ? 'ssq_t_no' : 'ssq_t_nl') : 'ssq_t_lin';
    const why = toLin ? t('ssq_w_' + ask.why, ask.eq || '', ask.part || '') : t('ssq_w_linerr');
    return `${seg({ p: { mode: ask.to } }, 'mode', [['nl', t('ss_nl')], ['lin', t('ss_lin')]])}
      <div class="hguide ssask"><h4>${esc(t(title))}</h4>${toLin && !hard ? `<p>${esc(t('ssq_p_nl'))}</p>` : ''}<p>${esc(why)}</p><p class="muted">${esc(t('ssq_one'))}</p>
      <div class="askb"><button class="btn" data-ssask="back">${esc(t(toLin ? 'ssq_back_nl' : 'ssq_back_lin'))}</button><button class="btn danger" data-ssask="clear">${esc(t(toLin ? 'ssq_clear_lin' : 'ssq_clear_nl'))}</button></div></div>`;
  }
  function ssEditor(b) {
    { const ask = S().ed.ssAsk; if (ask && ask.id === b.id && ask.to !== b.p.mode) return ssAsk(b, ask); if (ask) S().ed.ssAsk = null; }
    const A = app(), lin = b.p.mode === 'lin', text = lin ? b.p.lin : b.p.nl, raws = text.split('\n'), pm = A.run.pm;
    const cerr = errsOf(b).filter((e) => e.param === (lin ? 'lin' : 'nl'));
    let rows, info = '', nlErr = null;
    if (lin) {
      const R = BL.ssLin(text, vals()), names = new Set([...pm.defs.keys(), ...R.pm.defs.keys()]);
      rows = R.pm.Ls.map((L) => {
        const v = R.pm.vals.get(L.name);
        return { html: TE.paramLineHTML(L, names, false), err: L.errs.length > 0 || R.errs.some((e) => e.line === L.i), gut: `<div class="g">${L.errs.length ? `<span class="e">✕</span>` : v ? `<span class="v">${v.m ? v.r + '×' + v.c : '= ' + esc(BQ.fmtC(v.s))}</span>` : ''}</div>` };
      });
      if (R.A && !R.errs.length) {
        const md = BQ.engine.modes(BQ.eigenvalues(R.A));
        info = `<div class="kv"><span>${esc(t('ss_sizes'))}</span><b>${esc(t('ss_sizesv', R.n, R.nin, R.nout))}</b></div><h4>${esc(t('ss_eig'))}</h4>`
          + md.map((q) => (q.kind === 'pair' ? `<div class="eig"><b>λ = ${esc(BQ.fmt(q.re, 4))} ± ${esc(BQ.fmt(q.im, 4))} j</b><span>${esc(t('dyn_pair', BQ.fmt(q.w0, 4), BQ.fmt(q.xi, 3), BQ.fmt(q.f, 3)))}</span></div>` : `<div class="eig"><b>λ = ${esc(BQ.fmt(q.re, 4))}</b><span>${q.re < 0 ? 'τ = ' + esc(BQ.fmt(q.tau, 3)) + ' s' : q.re > 0 ? esc(t('dyn_unstable')) : esc(t('dyn_integr'))}</span></div>`)).join('');
      }
      const e = R.errs[0] || cerr[0];
      if (e) info = `<div class="berr">✕ ${e.line != null ? esc(t('ed_line', e.line + 1)) + ' : ' : ''}${esc(A.errText(e))}</div>` + info;
    } else {
      const R = BL.ssOf(b), names = new Set([...pm.defs.keys(), ...R.states.map((s) => s.name), ...R.inputs, ...R.aux.map((a) => a.name), 't']);
      const all = R.errs.concat(cerr.map((e) => Object.assign({ line: e.pos ? e.pos.line : 0, s: e.pos && e.pos.s, e: e.pos && e.pos.e }, { code: e.code, args: e.args })));
      rows = raws.map((raw, i) => { const e = all.find((x) => x.line === i); return { html: TE.ssLineHTML(raw, e ? { s: e.s == null ? 0 : e.s, e: e.e == null ? raw.length : e.e } : null, names), err: !!e }; });
      const e = all[0], xs = R.states.map((s) => D.nameHTML(s.name)).join(', ') || '—';
      nlErr = e || null;
      info = (e && e.line >= 0 ? `<div class="berr">✕ ${esc(t('ed_line', e.line + 1))} : ${esc(A.errText(e))}${e.code === 'undef' && !pm.defs.has(e.args[0]) ? ` <button class="fix" data-addparam="${esc(e.args[0])}">${esc(t('fix_add', e.args[0] + ' = 1'))}</button>` : ''}</div>` : '')
        + `<div class="kv"><span>${esc(t('ss_found'))}</span><b>${xs}</b></div>`;
    }
    const edS = S().ed, comp = edS.comp && edS.compFor === 'ss' ? edS.comp : null, empty = !text.trim(), form = !lin && edS.ssView !== 'text';
    // Nothing written yet: not an error in red, but where to start.
    const start = empty ? `<div class="hguide start"><h4>${esc(t('ss_empty'))}</h4><p>${esc(t(lin ? 'ss_empty_lin' : form ? 'ss_empty_form' : 'ss_empty_nl'))}</p><button class="btn" data-ssex="${lin ? 'lin' : 'nl'}">${esc(t('ss_ex_btn'))}</button></div>` : '';
    const head = `${seg(b, 'mode', [['nl', t('ss_nl')], ['lin', t('ss_lin')]])}<p class="ssmode">${esc(t(lin ? 'ss_mode_lin' : 'ss_mode_nl'))}</p>${lin ? panel.math('\\dot{x} = A\\,x + B\\,u \\qquad y = C\\,x + D\\,u', 'ẋ = A·x + B·u,  y = C·x + D·u') : ''}`;
    if (form) return head + ssForm(b, cerr, start);
    if (empty) info = start;
    const guide = (G, title) => `<div class="hguide"><h4>${esc(t(title))}</h4>${G.map(([c, k]) => `<div class="gi"><code>${esc(c)}</code><span>${esc(t(k))}</span></div>`).join('')}<p>${esc(t('ss_g_params'))}</p></div>`;
    const pop = `<div class="pop${comp ? ' on' : ''}" data-live="pop">${comp ? TE.popupHTML(comp, edS.compSel || 0, t) : ''}</div>`;
    if (lin) return `${head}
      ${TE.html({ id: 'ss', cls: 'ssed', text, rows, noGut: false, label: t('bt_ss') })}
      <div data-live="ssinfo">${info}</div>${guide([['A = [0 1; -20 -2]', 'ss_g_A'], ['B = [0; 0.5]', 'ss_g_B'], ['C = [1 0]', 'ss_g_C'], ['D = 0', 'ss_g_D'], ['x0 = [0; 0]', 'ss_g_x0']], 'ss_g_title_lin')}${pop}`;
    // Text: the inputs and the outputs have their own field, above and below; the text holds the equations only
    // (no word such as « entrées: » to remember, which also changed with the language).
    const fe = (k) => (nlErr && nlErr.line === (k === 'in' ? -1 : -2) ? `<div class="berr">✕ ${esc(A.errText(nlErr))}</div>` : '');
    return `${head}${ssViews(false)}<div class="ssf sst">
      <section>${ssSec('ss_inputs', 'ss_f_in')}${ssFld('in', b.p.in, 'u', fe('in') ? 'bad' : '')}${fe('in')}</section>
      <section>${ssSec('ss_t_eq', 'ss_t_eqh')}
        ${TE.html({ id: 'ss', cls: 'ssed nogut', text, rows, noGut: true, label: t('bt_ss') })}
        <div data-live="ssinfo">${info}</div></section>
      <section>${ssSec('ss_outputs', 'ss_f_out')}${ssFld('out', b.p.out, BL.ssOf(b).states.map((q) => q.name).join(', '), fe('out') ? 'bad' : '')}${fe('out')}</section>
    </div>${guide([["x' = v", 'ss_g_der'], ['x(0) = 0.1', 'ss_g_ic'], ['F = k*x', 'ss_g_aux']], 'ss_g_title')}${pop}`;
  }
  const ssSec = (title, hint, opt) => `<h4>${esc(t(title))}${opt ? ` <small>${esc(t('ss_f_opt'))}</small>` : ''}</h4><p class="hint">${esc(t(hint))}</p>`;
  const ssFld = (k, v, ph, cls) => `<input class="fld mono${cls ? ' ' + cls : ''}" data-k="ssf-${k}" data-ssf="${k}" value="${esc(v == null ? '' : v)}" placeholder="${esc(ph || '')}" spellcheck="false" autocomplete="off" autocapitalize="off">`;
  const ssViews = (form) => `<div class="ssview"><div class="seg sm" data-live="ssview"><button data-ssview="form" class="${form ? 'on' : ''}">${esc(t('ss_v_form'))}</button><button data-ssview="text" class="${form ? '' : 'on'}">${esc(t('ss_v_text'))}</button></div></div>`;
  // The equations as a form: inputs, states and outputs each have their place. What is stored stays the text (the
  // « Texte » view shows it, comments included); a field rewrites its own line and nothing else.
  function ssForm(b, cerr, start) {
    const A = app(), R = BL.ssOf(b), pm = A.run.pm, dn = D.dispName;
    const all = start ? [] : R.errs.concat(cerr.map((e) => ({ line: e.pos ? e.pos.line : 0, code: e.code, args: e.args })));
    const where = (ln) => {
      let i = R.states.findIndex((q) => q.line === ln); if (i >= 0) return ['sd:' + i, 'd' + dn(R.states[i].name) + '/dt'];
      i = R.states.findIndex((q) => q.x0line === ln); if (i >= 0) return ['s0:' + i, dn(R.states[i].name) + '(0)'];
      i = R.aux.findIndex((q) => q.line === ln); if (i >= 0) return ['ae:' + i, dn(R.aux[i].name)];
      if (ln === -1) return ['in', t('ss_inputs')];
      if (ln === -2) return ['out', t('ss_outputs')];
      return [null, t('ed_line', (ln || 0) + 1)];
    };
    const e = all[0], at = e ? where(e.line) : null, bad = (k) => (at && at[0] === k ? ' bad' : '');
    // the message sits under the field it is about; one that belongs to no field goes on top
    const msg = e ? `<div class="berr">✕ ${at[0] ? '' : esc(at[1]) + ' : '}${esc(A.errText(e))}${e.code === 'undef' && !pm.defs.has(e.args[0]) ? ` <button class="fix" data-addparam="${esc(e.args[0])}">${esc(t('fix_add', e.args[0] + ' = 1'))}</button>` : ''}</div>` : '';
    const err = (...ks) => (at && ks.includes(at[0]) ? msg : '');
    const f = (k, v, ph, cls) => ssFld(k, v, ph, (cls || '') + bad(k));
    const nm = (k, v, lab) => `<input class="fld mono ssn" data-k="ssn-${k}" data-ssn="${k}" value="${esc(v)}" aria-label="${esc(lab)}" title="${esc(lab)}" spellcheck="false" autocomplete="off" autocapitalize="off">`;
    const x = (k, lab) => `<button class="ssx" data-ssact="${k}" aria-label="${esc(lab)}" title="${esc(lab)}">✕</button>`;
    const st = R.states.map((q, i) => `<div class="ssst">
        <div class="ssh"><span>${esc(t('ss_f_state'))}</span>${nm('s:' + i, q.name, t('ss_f_name'))}${x('dels:' + i, t('ss_f_dels', dn(q.name)))}</div>
        <div class="ssg"><label>d${D.nameHTML(q.name)}/dt =</label>${f('sd:' + i, q.src.trim(), '', 'ssd')}<label>${D.nameHTML(q.name)}(0) =</label>${f('s0:' + i, q.x0, '0')}${f('su:' + i, R.unit[q.name], t('ss_f_unit'), 'ssu')}</div>${err('sd:' + i, 's0:' + i)}
      </div>`).join('');
    const ax = R.aux.map((q, i) => `<div class="ssr ssa">${nm('a:' + i, q.name, t('ss_f_name'))}<label>=</label>${f('ae:' + i, q.src.trim(), '')}${x('dela:' + i, t('ss_f_dela', dn(q.name)))}</div>${err('ae:' + i)}`).join('');
    const sec = ssSec, text = (k) => b.p[k];
    return `${ssViews(true)}<div data-live="ssinfo">${start}${at && !at[0] ? msg : ''}</div><div class="ssf">
      <section>${sec('ss_inputs', 'ss_f_in')}${f('in', text('in'), 'u')}${err('in')}</section>
      <section>${sec('ss_states', 'ss_f_st')}<div data-live="ssst">${st}</div><button class="ladd" data-ssact="adds">＋ ${esc(t('ss_f_adds'))}</button></section>
      <section>${sec('ss_f_aux', 'ss_f_auxh', true)}<div data-live="ssax">${ax}</div><button class="ladd" data-ssact="adda">＋ ${esc(t('ss_f_adda'))}</button></section>
      <section>${sec('ss_outputs', 'ss_f_out')}${f('out', text('out'), R.states.map((q) => q.name).join(', '))}${err('out')}</section>
      <p class="hint">${esc(t('ss_g_params'))}</p></div>`;
  }
  // One change of the form: what it changes in the block (`nl`, the equations; `in`, `out`), or null. The lines
  // are found again from the parsed text at each change.
  function ssEdit(b, part, val) {
    const R = BL.ssOf(b), ls = String(b.p.nl || '').split('\n'), [k, is] = part.split(':'), i = +is;
    const SC = BQ.params.splitComment, com = (ln) => { const c = SC(ls[ln])[1]; return c ? '  ' + c : ''; };
    const drop = (lines) => lines.filter((n) => n != null).sort((p, q) => q - p).forEach((n) => ls.splice(n, 1));
    const lastOf = (arr) => arr.filter((n) => n != null).reduce((m, n) => Math.max(m, n), -1);
    const stEnd = () => lastOf(R.states.flatMap((q) => [q.line, q.x0line]));
    const IDC = BQ.expr.IDC, clean = (v) => String(v).trim().replace(/µ/g, 'μ');
    const used = new Set([...R.states.map((q) => q.name), ...R.inputs, ...R.aux.map((q) => q.name), ...app().run.pm.defs.keys(), 't', 'pi', 'e']);
    const fresh = (base) => { let n = base, j = 1; while (used.has(n)) n = base + (j++); return n; };
    const text = () => { while (ls.length > 1 && !ls[0].trim()) ls.shift(); return ls.join('\n'); };
    if (k === 'in') return { in: String(val) };
    if (k === 'out') return { out: String(val) };
    if (k === 'sd') { const q = R.states[i]; if (!q) return null; ls[q.line] = /^[^=]*=/.exec(ls[q.line])[0] + ' ' + String(val).trim() + com(q.line); }
    else if (k === 'ae') { const q = R.aux[i]; if (!q) return null; ls[q.line] = /^[^=]*=/.exec(ls[q.line])[0] + ' ' + String(val).trim() + com(q.line); }
    else if (k === 's0' || k === 'su') {
      const q = R.states[i]; if (!q) return null;
      const v0 = String(k === 's0' ? val : q.x0 || '').trim(), u = String(k === 'su' ? val : R.unit[q.name] || '').trim().replace(/^\[|\]$/g, '');
      const line = v0 || u ? q.name + '(0) = ' + (v0 || '0') + (u ? ' [' + u + ']' : '') : null;
      if (q.x0line != null) { if (line) ls[q.x0line] = line + com(q.x0line); else ls.splice(q.x0line, 1); } else if (line) ls.splice(stEnd() + 1, 0, line);
    } else if (k === 'sn' || k === 'an') {
      const q = (k === 'sn' ? R.states : R.aux)[i], nn = clean(val);
      if (!q || nn === q.name || !BQ.expr.RE_NAME.test(nn) || used.has(nn) || BQ.expr.FN[nn]) return null;
      // the new name takes the place of the old one in every equation, and in the outputs
      const re = new RegExp('(^|[^' + IDC + '0-9])' + q.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![' + IDC + '0-9])', 'g'), rep = (x) => String(x || '').replace(/µ/g, 'μ').replace(re, '$1' + nn);
      return { nl: ls.map((raw) => { const [code, c] = SC(raw); return rep(code) + (c || ''); }).join('\n'), out: rep(b.p.out) };
    } else if (k === 'adds') { const at = stEnd(); ls.splice(at < 0 ? ls.length : at + 1, 0, fresh('x') + "' = 0"); }
    else if (k === 'adda') { const at = Math.max(lastOf(R.aux.map((q) => q.line)), stEnd()); ls.splice(at < 0 ? ls.length : at + 1, 0, fresh('z') + ' = 0'); }
    else if (k === 'dels') {
      const q = R.states[i]; if (!q) return null;
      drop([q.line, q.x0line]);
      // the state leaves the outputs too, or the block would ask for a signal that no longer exists
      return { nl: text(), out: String(b.p.out || '').split(',').map((x) => x.trim()).filter((x) => x && ![q.name, q.name + "'", 'd' + q.name + '/dt'].includes(x.replace(/\s*\[.*$/, '').replace(/\s+/g, '').replace(/µ/g, 'μ'))).join(', ') };
    } else if (k === 'dela') { const q = R.aux[i]; if (!q) return null; ls.splice(q.line, 1); }
    else return null;
    return { nl: text() };
  }
  const ssApply = (b, patch, key) => { if (!patch || Object.keys(patch).every((k) => patch[k] === b.p[k])) return false; app().edit(t('act_edit'), () => { Object.assign(b.p, patch); }, key || null, key ? undefined : { hard: true }); return true; };
  /** The name of the signal that enters input i of a block (for the equations written with real names), or a default. */
  const inName = (b, i, dflt) => { const w = S().model.wires.find((x) => x.to[0] === b.id && x.to[1] === i), src = w && app().block(w.from[0]); return src && src.name && BL.nout(src) === 1 ? src.name : dflt; };
  /** [output, input] names to write a formula with: the real ones, or y and u when they would be the same letter. */
  const ioNames = (b) => { const y = b.name || 'y', u = inName(b, 0, null); return !u || u === y ? (b.name && u && u !== y ? [y, u] : !u && y !== 'u' ? [y, 'u'] : ['y', 'u']) : [y, u]; };
  /** Transfer function: the two lists of coefficients, then the two writings of the same system, typeset. */
  function tfEditor(b) {
    const I = BL.tfInfo(b.p, null), ok = I.num && I.den, [yName, uName] = ioNames(b);
    const X = ok ? BL.tfTeX(b.p, yName, uName) : null, T = ok ? BL.tfText(b.p, yName, uName) : null;
    const shown = X ? `<div class="tfcard"><h4>${esc(t('tf_t_h'))}</h4>${panel.math(X.h, 'H(s) = (' + T.num + ') / (' + T.den + ')')}
        <h4>${esc(t('tf_t_ode'))}</h4>${panel.math(X.ode, T.lhs + ' = ' + T.rhs)}<p class="muted small">${esc(t('tf_same'))}</p></div>` : '';
    const n = ok ? I.n : 0, names = Array.from({ length: Math.min(n, 4) }, (_, k) => D.dispName(yName) + '′'.repeat(k) + '(0)').join(', ') + (n > 4 ? '…' : '');
    const ic = !ok || n === 0 ? '' : I.m === 0 ? row(b, 'ic', { label: esc(t('tf_ic')), expr: true }).replace('data-bp="ic"', `data-bp="ic" placeholder="${esc(t('tf_ic_ph'))}"`) + `<p class="muted small">${esc(t('tf_ic_hint', names))}</p>` : `<p class="muted small">${esc(t('tf_ic_no'))}</p>`;
    return row(b, 'num', { label: esc(t('tf_num')), expr: true }) + row(b, 'den', { label: esc(t('tf_den')), expr: true }) + `<p class="muted small">${esc(t('tf_hint'))}</p><div data-live="tfshown">${shown}</div>${ic}`;
  }
  const derEditor = (b) => {
    const filt = b.p.mode === 'filt', e = errsOf(b).find((x) => /^der/.test(x.code) && x.block === b.id);
    const [yN, uN] = ioNames(b).map(BL.nameTeX);
    return seg(b, 'mode', [['exact', t('der_exact')], ['filt', t('der_filt')]])
      + (filt ? panel.math('H(s) = \\dfrac{s}{\\tau\\,s + 1}', 'H(s) = s / (τ·s + 1)') : panel.math(yN + '(t) = \\dfrac{\\mathrm{d}' + uN + '}{\\mathrm{d}t}', 'y = du/dt'))
      + `<p class="bdesc kd">${esc(t(filt ? 'der_filt_d' : 'der_exact_d'))}</p>`
      + (filt ? row(b, 'tau', { label: esc(t('lab_tau')), unit: 's' }) : e ? `<button class="fix sec" data-bact="tofilt">${esc(t('der_tofilt'))}</button>` : '');
  };
  const EDIT = {
    src: srcEditor, env: (b) => BQ.envwin.editor(b), sum: sumEditor, ss: ssEditor, tf: tfEditor, deriv: derEditor,
    tdelay: (b) => { const [yN, uN] = ioNames(b).map(BL.nameTeX); return panel.math(yN + '(t) = ' + uN + '(t - \\tau) \\qquad H(s) = \\mathrm{e}^{-\\tau s}', 'y(t) = u(t − τ),  H(s) = e^(−τ·s)') + row(b, 'tau', { label: esc(t('lab_td')), unit: 's' }) + row(b, 'y0', { label: esc(t('lab_td_y0')), unit: pUnit(b) }) + `<p class="muted small">${esc(t('td_note'))}</p>`; },
    delay: (b) => panel.math(BL.nameTeX(ioNames(b)[0]) + '[k] = ' + BL.nameTeX(ioNames(b)[1]) + '[k-1]', 'y[k] = u[k − 1]') + row(b, 'y0', { label: esc(t('lab_y0')), unit: pUnit(b) }) + tsRow(),
    delayn: (b) => panel.math(BL.nameTeX(ioNames(b)[0]) + '[k] = ' + BL.nameTeX(ioNames(b)[1]) + '[k-N]', 'y[k] = u[k − N]') + row(b, 'n', { label: esc(t('lab_dn')), expr: true }) + row(b, 'y0', { label: esc(t('lab_y0')), unit: pUnit(b) }) + tsRow(),
    zoh: (b) => panel.math(BL.nameTeX(ioNames(b)[0]) + '(t) = ' + BL.nameTeX(ioNames(b)[1]) + '(k\\,T_s) \\qquad k\\,T_s \\le t < (k+1)\\,T_s', 'y(t) = u(k·Ts),  k·Ts ≤ t < (k + 1)·Ts') + tsRow(),
    gain: (b) => row(b, 'k', { label: esc(t('lab_gain')) }),
    prod: () => '', div: () => '',
    fn: (b) => seg(b, 'n', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], t('lab_fn_n')) + row(b, 'f', { label: 'f(' + (+b.p.n > 1 ? Array.from({ length: +b.p.n }, (_, i) => 'u' + '₁₂₃₄'[i]).join(', ') : 'u') + ') =', expr: true })
      // how the input is called is not guessed: it is said under the field, with buttons that write it at the caret
      + `<p class="muted small fnin">${esc(t(+b.p.n > 1 ? 'fn_inn' : 'fn_in1'))} <span class="fnvars">${(+b.p.n > 1 ? Array.from({ length: +b.p.n }, (_, i) => 'u' + (i + 1)) : ['u']).concat('t').map((v) => `<button class="fnv" data-fnvar="${v}" title="${esc(t(v === 't' ? 'fx_t' : 'fx_u'))}">${v}</button>`).join('')}</span></p>`
      + `<button class="btn sm fxbtn" data-fxhelp="f">ƒ ${esc(t('fx_open'))}</button>`,
    seuil: (b) => seg(b, 'op', [['>', t('seuil_gt')], ['<', t('seuil_lt')]]) + row(b, 's', { label: esc(t('lab_seuil')) }),
    commut: (b) => row(b, 's', { label: esc(t('lab_seuil')) }),
    integ: (b) => row(b, 'x0', { label: panel.tH('lab_x0', D.nameHTML(b.name || 'x')), unit: pUnit(b) })
      + check(b, 'lim', t('integ_lim'), t('integ_lim_note')) + (b.p.lim ? row(b, 'lo', { label: esc(t('lab_lo')), unit: pUnit(b) }) + row(b, 'hi', { label: esc(t('lab_hi')), unit: pUnit(b) }) : '')
      + check(b, 'reset', t('integ_reset'), t('integ_reset_note')) + (b.p.reset ? row(b, 'rv', { label: esc(t('lab_rv')), expr: true }) : ''),
    sat: (b) => check(b, 'sym', t('lab_sym')) + row(b, 'hi', { label: esc(t(b.p.sym ? 'lab_lim' : 'lab_hi')) }) + (b.p.sym ? '' : row(b, 'lo', { label: esc(t('lab_lo')) })),
    dz: (b) => check(b, 'sym', t('lab_sym')) + row(b, 'hi', { label: esc(t(b.p.sym ? 'lab_dzw' : 'lab_dzhi')) }) + (b.p.sym ? '' : row(b, 'lo', { label: esc(t('lab_dzlo')) })),
    sign: () => '', abs: () => '',
    minmax: (b) => seg(b, 'op', [['min', 'min'], ['max', 'max']]),
    relay: (b) => row(b, 'uh', { label: esc(t('lab_uh')) }) + row(b, 'ul', { label: esc(t('lab_ul')) }) + row(b, 'yh', { label: esc(t('lab_yh')), unit: pUnit(b) }) + row(b, 'yl', { label: esc(t('lab_yl')), unit: pUnit(b) }) + seg(b, 'init', [['low', t('relay_low')], ['high', t('relay_high')]], t('relay_init')),
    table: (b) => row(b, 'pts', { label: esc(t('lab_pts')), expr: true }) + `<p class="muted small">${esc(t('table_help'))}</p>` + seg(b, 'extrap', [['const', t('table_const')], ['slope', t('table_slope')]], t('table_extrap')),
    fric: (b) => row(b, 'Fs', { label: esc(t('lab_Fs')), unit: pUnit(b) }) + row(b, 'Fc', { label: esc(t('lab_Fc')), unit: pUnit(b) }) + row(b, 'c', { label: esc(t('lab_cv')) }),
  };
  function unitPop(b) {
    const edS = S().ed;
    if (!edS.unitOpen) return '';
    return panel.unitList();
  }
  /** The unit beside a value typed in the block: the one written on it — unless its signal is shown converted
   *  (computed in Pa, shown in bar): what is typed is then in the unit of the computation. */
  function pUnit(b) { const ui = app().unitInfo(b.id); return ui && ui.conv !== 1 && ui.value ? BQ.dims.name({ d: ui.value.d, k: ui.value.k, u: ui.value.u }) : b.unit || ''; }
  /** Under the unit of a block: what does not agree (yellow), the unit that was found when none is written, with
   *  a button that writes it, and the conversion when the signal is shown in another unit than it is computed in */
  function unitHint(b) {
    const A = app(), uerr = b.unit && BQ.units.parse(b.unit).err, ui = A.unitInfo(b.id);
    let h = uerr ? `<span class="w">⚠ ${esc(t('unit_unknown', b.unit))}</span>` : '';
    for (const w of A.unitWarns(b.id)) h += `<span class="w uwarn">⚠ ${esc(A.unitText(w))}</span>`;
    if (ui && ui.auto) h += `<span class="uauto">${esc(t('un_auto'))} <b>${esc(ui.auto)}</b></span><button class="lnk" data-ufill="${esc(ui.auto)}">${esc(t('un_fill'))}</button>`;
    if (ui && ui.conv !== 1 && ui.value) h += `<span class="uconv">${esc(t('un_conv', b.unit, pUnit(b)))}</span>`;
    return h;
  }
  function nameUnit(b) {
    const def = BL.DEFS[b.type];
    if (b.type === 'ss' || def.nout(b) !== 1) return '';
    const ui = app().unitInfo(b.id);
    return `<div class="bsig"><div class="row2"><div class="f"><label>${esc(t('b_name'))}</label><input class="fld" data-k="b-name" data-bname="1" value="${esc(b.name || '')}" spellcheck="false" autocapitalize="off" autocomplete="off"></div>
      <div class="f"><label>${esc(t('b_unit'))}</label><input class="fld" data-k="b-unit" data-bunit="1" value="${esc(b.unit || '')}" placeholder="${esc(ui && ui.auto ? ui.auto : t('b_unit_ph'))}" spellcheck="false" autocapitalize="off" autocomplete="off"></div></div>
      <div class="upop${S().ed.unitOpen ? ' on' : ''}" data-live="upop">${unitPop(b)}</div><div class="rhint" data-live="uh">${unitHint(b)}</div></div>`;
  }
  panel.tabs.bloc = () => {
    const A = app(), s = S(), b = A.selBlock(), w = A.selWire();
    if (s.ed.ssAsk && (!b || s.ed.ssAsk.id !== b.id)) s.ed.ssAsk = null;   // (the question about a state-space block does not outlive a look elsewhere)
    if (b) {
      const def = BL.DEFS[b.type], g = D.geom(Object.assign({}, b, { x: 0, y: 0, flip: false }));
      const es = errsOf(b).filter((e) => !e.param), runErr = A.run.res && A.run.res.error && A.run.res.error.block === b.id ? A.run.res.error : null;
      // (the icon of a transfer function shows the general form: its own coefficients would be unreadable at that size)
      const ib = Object.assign({}, b, { flip: false, rot: 0, icon: b.type === 'tf' }), ig = b.type === 'tf' ? D.geom(ib) : g;
      const head = `<div class="bhead"><svg class="pblk" viewBox="-3 -3 ${ig.w + 6} ${ig.h + 6}" width="${Math.min(b.type === 'tf' ? 110 : 66, ig.w + 6)}" height="${Math.min(46, (ig.h + 6) * Math.min(1, (b.type === 'tf' ? 110 : 66) / (ig.w + 6)))}">${D.shapeSVG(ib.icon ? ib : Object.assign({}, b, { flip: false }), ig, s.model.ui.style)}${D.symbol(ib.icon ? ib : Object.assign({}, b, { flip: false }), ig, s.model.ui.style)}</svg><div><h3>${esc(typeName(b))}</h3><span class="muted">${esc(t('fam_' + def.fam))}</span></div></div>`;
      const un = es.filter((e) => e.code === 'unconnected'), rest = es.filter((e) => e.code !== 'unconnected'), pn = def.ins ? def.ins(b) : [];
      const inName = (e) => (pn[e.port] ? '«' + pn[e.port] + '»' : String(e.port + 1));
      const unTxt = un.length > 1 ? t('err_unconnected_n', un.slice(0, -1).map(inName).join(', '), inName(un[un.length - 1])) : un.length ? t('err_unconnected', inName(un[0])) : '';
      const errs = `<div data-live="berr">${unTxt ? `<div class="berr">✕ ${esc(unTxt)}</div>` : ''}${rest.slice(0, 3).map((e) => `<div class="berr">✕ ${esc(A.errText(e))}</div>`).join('')}${runErr ? `<div class="berr">✕ ${esc(t('err_run_' + runErr.code, BQ.fmt(runErr.t, 4)))}</div>` : ''}</div>`;
      const desc = t('bd_' + b.type).split('\n').map((x) => `<p class="bdesc">${esc(x)}</p>`).join('');
      // (a « Fonction »: its curve, then the settings of the curve, within reach of it, then what the drawing shows)
      const chr = b.type === 'fn' ? `<div data-live="chr">${charPlot(b)}</div>${fnCurve(b)}<p class="muted small">${esc(t('cv_note'))}</p>`
        : def.chr ? `<div data-live="chr">${charPlot(b)}</div><p class="muted small">${esc(t(b.type === 'relay' ? 'chr_relay' : b.type === 'fric' ? 'chr_fric' : 'chr_hint'))}</p>` : '';
      const body = EDIT[b.type](b);
      // every value of a block may be a number, a parameter or an expression: said once, with the window that lists what an expression may hold
      const fh = /data-bp="/.test(body) && b.type !== 'fn' && !(b.type === 'src' && b.p.kind === 'formule') ? `<p class="muted small fhint">${esc(t('fld_hint'))} <button class="lnk" data-fxhelp="">${esc(t('fx_open'))}</button></p>` : '';
      // what the block is, then the name of its signal. What is typed (an expression, points) comes before its curve;
      // what is tuned with sliders keeps its curve just above them, in view while a slider moves.
      const typed = b.type === 'fn' || b.type === 'table', chrT = chr ? `<div class="fsec"><h4>${esc(t(b.type === 'fric' ? 'chr_title_fric' : b.type === 'fn' ? 'cv_title' : 'chr_title'))}</h4></div>` + chr : '';
      return `<div class="bloc">${head}${errs}${desc}${nameUnit(b)}${typed ? body + chrT : chrT + body}${fh}</div>`;
    }
    if (w) {
      const sb = A.block(w.from[0]), run = A.shown(), i = sb ? sigIdx(sb, w.from[1]) : -1;
      let v = '', mm = '';
      const au = sb && !sb.unit && A.unitInfo(sb.id) ? A.unitInfo(sb.id).auto : '', un = sb && (sb.unit || au) ? ' ' + (sb.unit || au) : '';
      if (run && run.res && i >= 0) { const R = A.view(run.res), Y = R.Y[i]; let lo = Infinity, hi = -Infinity; for (let k = 0; k < Y.length; k++) { if (Y[k] < lo) lo = Y[k]; if (Y[k] > hi) hi = Y[k]; } v = BQ.fmt(A.valueAt(R, i, s.t)) + un; mm = BQ.fmt(lo) + ' … ' + BQ.fmt(hi) + un; }
      return `<div class="bloc"><div class="bhead"><div><h3>${esc(t('wire_title'))} ${D.nameHTML(sb && sb.name || '')}</h3><span class="muted">${esc(t('wire_from', sb ? panel.blockLabel(sb) : '?', panel.blockLabel(A.block(w.to[0]))))}</span></div></div>
        <div data-live="winfo"><div class="kv"><span>${esc(t('wire_at', BQ.fmt(s.t, 3)))}</span><b>${esc(v || '—')}</b></div><div class="kv"><span>${esc(t('wire_range'))}</span><b>${esc(mm || '—')}</b></div></div>
        <p class="muted small">${esc(t('wire_hint'))}</p></div>`;
    }
    if (s.sel.length > 1) return `<div class="bloc"><p class="bdesc">${esc(t('ctx_multi', s.sel.length))}</p><p class="muted small">${esc(t('multi_hint'))}</p></div>`;
    return `<div class="bloc none"><h3>${esc(t('none_title'))}</h3><ul class="hints"><li>${esc(t('none_1'))}</li><li>${esc(t('none_6'))}</li><li>${esc(t('none_2'))}</li><li>${esc(t('none_3'))}</li><li>${esc(t('none_5'))}</li><li>${esc(t('none_4'))}</li></ul></div>`;
  };
  panel.after.bloc = () => panel.placePop();
  panel.extraNames = (id) => {
    const b = app().selBlock();
    if (id === 'fx' || !b) return [{ name: 't', desc: t('n_time'), val: '' }];
    if (b.p.mode === 'lin') return [];
    const R = BL.ssOf(b);
    return R.states.map((s) => ({ name: s.name, desc: t('n_state'), val: '' })).concat(R.inputs.map((n) => ({ name: n, desc: t('n_input'), val: '' })), R.aux.map((a) => ({ name: a.name, desc: '', val: '' })), [{ name: 't', desc: t('n_time'), val: '' }]);
  };
  panel.setText = (id, text, label) => {
    const A = app(), b = A.selBlock();
    if (!b) return;
    A.edit(label, () => { if (id === 'fx') b.p.fx = text; else b.p[b.p.mode === 'lin' ? 'lin' : 'nl'] = text; }, 'type:' + id + ':' + b.id);
  };

  // ---------------------------------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------------------------------
  /** The words « inputs » and « outputs » of the equations, in the language shown (the three are understood). */
  const ssExample = (mode) => (mode === 'lin' ? { lin: 'A  = [0 1; -20 -2]\nB  = [0; 0.5]\nC  = [1 0]\nD  = 0\nx0 = [0; 0]' }
    : { in: 'u', out: 'x', nl: "x' = v\nv' = (u - 4*v - 40*x)/2\nx(0) = 0\nv(0) = 0" });
  // Everything an expression may hold, in a window; a click on a line writes it in the field, at the caret.
  const FX = [
    ['fx_g_var', [['u', 'u'], ['u1, u2…', 'u1'], ['t', 't']]],
    ['fx_g_op', [['+  −  *  /', ''], ['^', '^'], ['( )', '()'], ['<  <=  >  >=  ==  !=', ''], ['&&  ||  !', '']]],
    ['fx_g_const', [['pi', 'pi'], ['e', 'e']]],
    ['fx_g_fn', ['sqrt(x)', 'abs(x)', 'sign(x)', 'exp(x)', 'ln(x)', 'log10(x)', 'sin(x)', 'cos(x)', 'tan(x)', 'asin(x)', 'acos(x)', 'atan(x)', 'atan2(y, x)', 'sinh(x)', 'cosh(x)', 'tanh(x)', 'min(a, b)', 'max(a, b)', 'mod(a, b)', 'floor(x)', 'ceil(x)', 'round(x)', 'step(x)', 'ramp(x)'].map((f) => [f, f.replace(/\(.*$/, '()')])],
    ['fx_g_ex', [['u^2', 'u^2'], ['u1*cos(u2)', 'u1*cos(u2)'], ['u*(t > 2)', 'u*(t > 2)'], ['min(max(u, -1), 1)', 'min(max(u, -1), 1)'], ['sign(u)*sqrt(abs(u))', 'sign(u)*sqrt(abs(u))']]],
  ];
  const fxKey = (code) => 'fx_' + (code.replace(/\(.*$/, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'x');
  const FXK = { 'u': 'fx_u', 'u1, u2…': 'fx_un', 't': 'fx_t', '+  −  *  /': 'fx_arith', '^': 'fx_pow', '( )': 'fx_par', '<  <=  >  >=  ==  !=': 'fx_cmp', '&&  ||  !': 'fx_logic', 'pi': 'fx_pi', 'e': 'fx_e', 'u^2': 'fx_ex1', 'u1*cos(u2)': 'fx_ex2', 'u*(t > 2)': 'fx_ex3', 'min(max(u, -1), 1)': 'fx_ex4', 'sign(u)*sqrt(abs(u))': 'fx_ex5' };
  const FX_VAR = { fn: [['u', 'u'], ['u1, u2…', 'u1'], ['t', 't']], fx: [['t', 't']] };
  const FX_EX = {
    fx: [['2*step(t - 1)', 'fx_exs1'], ['ramp(t - 1) - ramp(t - 3)', 'fx_exs2'], ['sin(2*pi*t)', 'fx_exs3'], ['exp(-t/2)*sin(5*t)', 'fx_exs4'], ['(t > 1)*(t < 3)', 'fx_exs5'], ['mod(t, 2) < 1', 'fx_exs6']],
    '': [['1/m', 'fx_exg1'], ['2*pi*f', 'fx_exg2'], ['sqrt(k/m)', 'fx_exg3']],
  };
  // the fields the user has put the caret in: in the others an insertion goes to the end, not to a caret nobody placed
  const fxTouched = new WeakSet();
  if (typeof document !== 'undefined') document.addEventListener('focusin', (e) => { if (e.target && e.target.closest && e.target.closest('#pbody')) fxTouched.add(e.target); });
  const fxField = (key) => document.querySelector(`#pbody [data-k="bp-${key}"], #pbody textarea[data-edta="${key}"]`);
  /** What an expression may hold. key: the field it is opened for ('f': a Fonction block; 'fx': the formula of a
   *  source; '': any value field — then nothing is written, the window only informs). */
  function fxWindow(key) {
    const A = app(), f = key ? fxField(key) : null, ctx = key === 'fx' ? 'fx' : key ? 'fn' : '';
    const car = f && fxTouched.has(f) && f.selectionStart != null;
    S().ed.fx = key ? { key, pos: car ? f.selectionStart : null, end: car ? f.selectionEnd : null } : null;
    // (an example is a whole expression: it replaces what the field holds; the rest is written at the caret)
    const line = ([code, ins, k], rep) => { const tag = ins && key ? 'button' : 'div'; return `<${tag} class="fxi"${ins && key ? ` data-fxins="${esc(ins)}"${rep ? ' data-fxrep="1"' : ''}` : ''}><code>${esc(code)}</code><span>${esc(t(k || FXK[code] || fxKey(code)))}</span></${tag}>`; };
    const all = FX.map(([g, items]) => (g === 'fx_g_var' ? [g, FX_VAR[ctx] || []] : g === 'fx_g_ex' && FX_EX[ctx] ? [g, FX_EX[ctx].map(([c, k]) => [c, c, k])] : [g, items])).filter(([, items]) => items.length);
    // the examples come right after the variables: they answer « what do I write? » before the list of every function
    const ord = ['fx_g_var', 'fx_g_ex'], groups = all.filter(([g]) => ord.includes(g)).sort((x, y) => ord.indexOf(x[0]) - ord.indexOf(y[0])).concat(all.filter(([g]) => !ord.includes(g)));
    A.modal(`<div class="mhead"><h2>${esc(t('fx_title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="✕">✕</button></div>
      <p class="muted">${esc(t(key ? 'fx_intro' : 'fx_intro_ro'))}</p><div class="fxw">${groups.map(([g, items]) => `<h3>${esc(t(g))}</h3><div class="fxg">${items.map((it) => line(it, g === 'fx_g_ex')).join('')}</div>`).join('')}</div>`);
  }
  /** Writes in the field noted in S().ed.fx (key, caret): an example replaces what it holds (rep), the rest goes at
   *  the caret. A function takes what was selected as its argument; with nothing selected it is written with the
   *  variable of the field in its parentheses — u (u1 with several inputs) in a Function block, t in a formula —
   *  selected, so that the next key replaces it: « log10() » alone is an error, and does not say what to put. */
  function fxWrite(ins, isRep) {
    const A = app(), b = A.selBlock(), fx = S().ed.fx;
    if (!b || !fx) return;
    const v = String(b.p[fx.key] == null ? '' : b.p[fx.key]), a = fx.pos == null ? v.length : Math.min(fx.pos, v.length), z = fx.end == null ? a : Math.min(Math.max(fx.end, a), v.length);
    const call = !isRep && /\(\)$/.test(ins) && ins.length > 2, sel = v.slice(a, z);
    // (a function of two arguments is written with both: u1, u2 with several inputs, else the variable and a 1)
    const two = call && (BQ.expr.FN[ins.slice(0, -2)] || [])[0] === 2, v1 = fx.key === 'fx' ? 't' : b.type === 'fn' ? (+b.p.n > 1 ? 'u1' : 'u') : '';
    const arg = !call || sel ? sel + (call && two ? ', 1' : '') : !v1 ? '' : two ? (v1 === 'u1' ? 'u1, u2' : v1 + ', 1') : v1;
    const pick = !call || !arg ? '' : sel || two && v1 !== 'u1' ? (two ? '1' : '') : arg;      // what the next key replaces
    const txt = call ? ins.slice(0, -1) + arg + ')' : ins, end = isRep ? txt.length : a + (call ? txt.length - 1 : txt.length), from = end - pick.length;
    A.edit(t('act_edit'), () => { b.p[fx.key] = isRep ? txt : v.slice(0, a) + txt + v.slice(z); }, null, { hard: true });
    const f = fxField(fx.key);
    if (f) { f.focus(); try { f.setSelectionRange(from, end); } catch (err) { /* not a text field */ } }
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('#mbox [data-fxins]');
    if (el) { const ins = el.dataset.fxins, isRep = !!el.dataset.fxrep; app().closeModal(); fxWrite(ins, isRep); return; }
    // a variable of the Function block (u, u1…, t), written at the caret of its field
    const vb = e.target.closest && e.target.closest('#pbody [data-fnvar]');
    if (vb) { const f = fxField('f'), car = f && fxTouched.has(f) && f.selectionStart != null; S().ed.fx = { key: 'f', pos: car ? f.selectionStart : null, end: car ? f.selectionEnd : null }; fxWrite(vb.dataset.fnvar, false); }
  });
  panel.on('click', (e) => {
    { const fh = e.target.closest('[data-fxhelp]'); if (fh) { fxWindow(fh.dataset.fxhelp); return true; } }
    if (e.target.closest('[data-srchelp]')) { srcHelp(); return true; }
    { const sv = e.target.closest('[data-ssview]'); if (sv) { S().ed.ssView = sv.dataset.ssview; S().ed.comp = null; panel.render(); return true; } }
    { const sa = e.target.closest('[data-ssact]'), b = app().selBlock(); if (sa && b && b.type === 'ss') { ssApply(b, ssEdit(b, sa.dataset.ssact, '')); return true; } }
    { const sx = e.target.closest('[data-ssex]'), b = app().selBlock(); if (sx && b) { const k = sx.dataset.ssex; app().edit(t('act_edit'), () => { Object.assign(b.p, ssExample(k)); }, null, { hard: true }); return true; } }
    const A = app(), s = S(), b = A.selBlock(), q = (sel) => e.target.closest(sel);
    if (!b || s.tab !== 'bloc') return;
    let el;
    if ((el = q('[data-cvx]')) && b.type === 'fn') { const i = +el.dataset.cvx; cvEdit(b, null, (v) => { v.x = i; }); return true; }
    if ((el = q('[data-cvreset]')) && b.type === 'fn') { cvPushStop(); cvHold = null; const [what, i] = el.dataset.cvreset.split(':'); cvEdit(b, null, (v) => { delete v[what][i]; }); return true; }
    if ((el = q('[data-kind]'))) { if (el.dataset.kind !== b.p.kind) A.edit(t('act_kind'), () => BL.setSrcKind(b, el.dataset.kind), null, { hard: true }); return true; }
    if ((el = q('[data-ssask]'))) {
      const ask = s.ed.ssAsk; s.ed.ssAsk = null;
      if (el.dataset.ssask === 'clear' && ask) A.edit(t('act_edit'), () => { Object.assign(b.p, { mode: ask.to, nl: '', in: '', out: '', lin: '' }); delete b.p.twin; delete b.p.lnames; ssDrop(b); }, null, { hard: true });
      else panel.render();
      return true;
    }
    if ((el = q('[data-bpo]')) && b.type === 'ss' && el.dataset.bpo.startsWith('mode:')) { ssMode(b, el.dataset.bpo.slice(5)); return true; }
    if ((el = q('[data-bpo]'))) { const [k, v] = el.dataset.bpo.split(':'); A.edit(t('act_edit'), () => { b.p[k] = v; if (b.type === 'fn' && k === 'n') { s.model.wires = s.model.wires.filter((w) => !(w.to[0] === b.id && w.to[1] >= +v)); BL.fnViewFit(b); } if (b.type === 'ss') s.model.wires = s.model.wires.filter((w) => !(w.to[0] === b.id && w.to[1] >= BL.nin(b)) && !(w.from[0] === b.id && w.from[1] >= BL.nout(b))); }, null, { hard: true }); return true; }
    if ((el = q('[data-sgn]'))) { const i = +el.dataset.sgn; A.edit(t('act_sign'), () => { const a = b.p.signs.split(''); a[i] = a[i] === '-' ? '+' : '-'; b.p.signs = a.join(''); if (b.autoNeg) delete b.autoNeg[i]; }, null, { hard: true }); return true; }
    if ((el = q('[data-rmin]'))) { A.edit(t('sum_rm'), () => A.sumRemoveInput(b, +el.dataset.rmin), null, { hard: true }); return true; }
    if ((el = q('[data-udom]'))) { s.ed.unitDom = el.dataset.udom || null; panel.render({ soft: true }); return true; }
    if ((el = q('[data-ufill]'))) { const u = el.dataset.ufill; A.edit(t('act_unit'), () => { b.unit = u; }, null, { hard: true }); return true; }
    if ((el = q('[data-usym]'))) { const u = el.dataset.usym; s.ed.recentUnits = [u].concat((s.ed.recentUnits || []).filter((x) => x !== u)).slice(0, 6); s.ed.unitOpen = false;
      // (the field has kept the focus, and a field in focus is left alone by the panel: the unit is written in it here,
      // or it would stay as it was — empty, with the unit on the block all the same)
      const f = document.querySelector('#pbody [data-bunit]'); if (f) { f.value = u; f.blur(); }
      A.edit(t('act_unit'), () => { b.unit = u; }, null, { hard: true }); return true; }
    if ((el = q('[data-bact]'))) {
      const a = el.dataset.bact;
      if (a === 'toformula') A.edit(t('src_toformula'), () => BL.setSrcKind(b, 'formule'), null, { hard: true });
      else if (a === 'tofilt') A.edit(t('act_edit'), () => { b.p.mode = 'filt'; }, null, { hard: true });
      else if (a === 'addin') { if (b.p.signs.length < (b.p.shape === 'rect' ? 8 : 7)) A.edit(t('sum_add'), () => { b.p.signs += '+'; b.pos = D.sumPos(b); }, null, { hard: true }); }
      return true;
    }
  });
  panel.on('mousedown', (e) => { if (e.target.closest('.upop button')) { e.preventDefault(); return true; } });
  /** A knob of the curve of a « Fonction » block: of the range along x (it stops one step short of the other
   *  one), or of the value an input is held at. Called when it moves, and when it is pressed where it stands
   *  (moved = false: no value to take, but the end of the rail may have to be pushed). */
  function cvKnob(el, b, moved) {
    const [i, side] = (el.dataset.cvrs || el.dataset.cvs + ':-1').split(':').map(Number), k = b.id + ':' + i;
    if (!cvHold || cvHold.k !== k) cvHold = { k, a: +el.min, z: +el.max, step: +el.step };
    const set = (val) => {
      if (side < 0) cvEdit(b, 'v' + i, (v) => { v.v[i] = +(+val).toPrecision(6); });
      else {
        const cur = fnView(b).ins[i].range.slice(), step = +el.step;
        if (side === 0 ? val > cur[1] - step : val < cur[0] + step) val = side === 0 ? cur[1] - step : cur[0] + step;
        cur[side] = +(+val).toPrecision(6);
        cvEdit(b, 'r' + i, (v) => { v.r[i] = cur; });
      }
      // (the knob and its field say the same value: the one that is not being used follows, even with the focus)
      if (+el.value !== val) el.value = val;
      const f = document.querySelector(`#pbody [${side < 0 ? `data-cvv="${i}"` : `data-cvr="${i}:${side}"`}]`); if (f) f.value = cvNum(val);
      return val;
    };
    // near an end of the rail (the upper knob of a range: its upper end only, and so on), the end is pushed further
    const raw = +el.value, end = side !== 0 && raw >= +el.max - cvZone(el) ? 1 : side !== 1 && raw <= +el.min + cvZone(el) ? -1 : 0;
    if (moved) set(cvPushing(el, end) ? (end > 0 ? +el.max : +el.min) : raw);
    if (end) cvPushStart(el, end, k, set); else cvPushStop();
  }
  // A knob pressed where it stands does not move: only the press tells of it. And a press that changed nothing
  // ends without a « change »: the end of the gesture is the pointer going up.
  panel.on('pointerdown', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-cvs], [data-cvrs]') : null, b = el && S().tab === 'bloc' ? app().selBlock() : null;
    if (b && b.type === 'fn') setTimeout(() => { if (document.body.contains(el) && app().selBlock() === b) cvKnob(el, b, false); }, 0);
  });
  function cvGestureEnd() {
    cvPushStop();
    setTimeout(() => { if (cvHold && !cvPush) { cvHold = null; app().endGesture(); if (S().tab === 'bloc') app().viewed(); } }, 0);
  }
  // (not « pointercancel »: on a touch screen a browser may send it while its own slider goes on being dragged;
  // the finger going up is then told by « touchend »)
  for (const ev of ['pointerup', 'touchend', 'touchcancel']) root.addEventListener(ev, cvGestureEnd, true);
  root.addEventListener('blur', cvPushStop, true);
  panel.on('input', (e) => {
    const A = app(), s = S(), el = e.target, b = A.selBlock();
    if (!b || s.tab !== 'bloc') return;
    if (el.dataset.cvr && b.type === 'fn') {       // a bound of the range along x: the other one keeps what it shows
      const [i, side] = el.dataset.cvr.split(':').map(Number), val = cvParse(el.value);
      if (isFinite(val)) { const q = fnView(b).ins[i], cur = (q.raw || q.auto).map((x) => +cvNum(x)); cur[side] = val; cvEdit(b, 'r' + i, (v) => { v.r[i] = cur; }); }
      return true;
    }
    if ((el.dataset.cvs || el.dataset.cvrs) && b.type === 'fn') { cvKnob(el, b, true); return true; }
    if (el.dataset.cvv && b.type === 'fn') {       // the value an input is held at, typed: its slider follows
      const i = +el.dataset.cvv, val = cvParse(el.value);
      if (isFinite(val)) { cvEdit(b, 'v' + i, (v) => { v.v[i] = +(+val).toPrecision(6); }); const sl = document.querySelector(`#pbody [data-cvs="${i}"]`); if (sl) sl.value = String(val); }
      return true;
    }
    if (el.dataset.bp) {
      const key = el.dataset.bp;
      A.edit(t('act_edit'), (m) => {
        if (b.type === 'sum' && key === 'signs') {
          const sg = el.value.replace(/−/g, '-').replace(/[^+-]/g, '').slice(0, b.p.shape === 'rect' ? 8 : 7);
          if (!sg) return;
          m.wires = m.wires.filter((w) => !(w.to[0] === b.id && w.to[1] >= sg.length));
          b.p.signs = sg; b.pos = D.sumPos(b); b.autoNeg = null;
        } else b.p[key] = el.value;
      }, 'bp:' + b.id + ':' + key);
      return true;
    }
    if (el.dataset.ssf && b.type === 'ss') { ssApply(b, ssEdit(b, el.dataset.ssf, el.value), 'ssf:' + b.id + ':' + el.dataset.ssf); return true; }
    if (el.dataset.bname) { A.edit(t('act_name'), () => { b.name = el.value.trim().replace(/\s+/g, '_'); }, 'bname:' + b.id); return true; }
    if (el.dataset.bunit) { s.ed.unitQ = el.value; s.ed.unitOpen = true; A.edit(t('act_unit'), () => { b.unit = el.value.trim(); BL.envUnitTyped(b); }, 'bunit:' + b.id); return true; }
    if (el.dataset.edta === 'ss' || el.dataset.edta === 'fx') {
      const id = el.dataset.edta;
      s.ed.caret = el.selectionStart; s.ed.compSel = 0;
      panel.updateComp(el, id);
      panel.setText(id, el.value, t('act_type'));
      return true;
    }
  });
  panel.on('change', (e) => {
    const A = app(), s = S(), el = e.target, b = A.selBlock();
    if (!b || s.tab !== 'bloc') return;
    if (el.dataset.cvs || el.dataset.cvrs) { cvPushStop(); A.endGesture(); if (cvHold) { cvHold = null; A.viewed(); } return true; }   // (the drag is over: the scale is taken again)
    if (el.dataset.bps || el.dataset.cvv || el.dataset.cvr) { A.endGesture(); return true; }
    if (el.dataset.ssn && b.type === 'ss') {   // a name is taken when the field is left (or Enter), and changed everywhere in the block
      const [w, i] = el.dataset.ssn.split(':'), patch = ssEdit(b, (w === 's' ? 'sn' : 'an') + ':' + i, el.value);
      if (patch) ssApply(b, patch);
      else { const R = BL.ssOf(b), q = (w === 's' ? R.states : R.aux)[+i]; if (q) el.value = q.name; panel.render(); }
      return true;
    }
    if (el.dataset.bpc) {
      const key = el.dataset.bpc;
      A.edit(t('act_edit'), (m) => { b.p[key] = el.checked; if (b.type === 'integ' && key === 'reset' && !el.checked) m.wires = m.wires.filter((w) => !(w.to[0] === b.id && w.to[1] === 1)); }, null, { hard: true });
      return true;
    }
  });
  panel.on('focusin', (e) => { if (e.target.dataset && e.target.dataset.bunit) { const s = S(); s.ed.unitOpen = true; s.ed.unitQ = ''; panel.render({ soft: true }); return true; } });
  panel.on('focusout', (e) => { if (e.target.dataset && e.target.dataset.bunit) { setTimeout(() => { const s = S(); if (s.ed.unitOpen && !(document.activeElement && document.activeElement.dataset.bunit)) { s.ed.unitOpen = false; BQ.panel.render({ soft: true }); } }, 180); } });
})(window);
