/* Bloquitos — the report (PDF): the diagram, the parameters and their values, the settings of the blocks, the notes
 * and every curve, on A4 pages, in light colours whatever the theme. It looks like the handouts of the course
 * (asked by Franco): Palatino for the text and the equations (js/vendor/pagella), navy titles, plain tables.
 *
 * The pages are built in #report, outside the app: each one is a box of 210 × 297 mm that is filled until it is
 * full (a table goes on, with its heading, on the next page). On a computer the browser prints them (« Save as
 * PDF »: text and curves stay sharp at any zoom). On a phone or a tablet that can share files, js/share-export.js
 * turns them into a PDF file for the share menu, as in the other apps of the site.
 *
 * The curves are drawn here in SVG, not by Plotly: no buttons, sizes in print units, and what is drawn does not
 * depend on the plots being in view. */
(function (root) {
  'use strict';
  const BQ = root.BQ, D = BQ.draw, esc = D.esc, t = (...a) => BQ.t(...a), $ = (q) => document.querySelector(q);
  const app = () => BQ.app, report = BQ.report = {};
  const W = 688;                                            // width of the text of a page (px: 182 mm)
  const FONT = 'RpText, RpSym, Palatino, "Palatino Linotype", serif';
  const num = (v, n) => String(BQ.fmt(Math.abs(v) < 1e-12 ? 0 : v, n || 4)).replace('-', '−');
  /** « m/s^2 » as it is written by hand: m/s² */
  const unit = (u) => esc(u || '').replace(/\^(-?\d+)/g, (m, e) => '<sup>' + e.replace('-', '−') + '</sup>').replace(/\*/g, '·');
  const unitH = (u) => (u ? ' <span class="rp-u">[' + unit(u) + ']</span>' : ''), unitS = (u) => ' [' + esc(u).replace(/\^(-?\d+)/g, (m, e) => e.replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c])).replace(/\*/g, '·') + ']';
  const BL = BQ.blocks, comma = (x) => (BQ.lang === 'en' ? x : x.replace(/(\d)\.(\d)/g, '$1{,}$2'));
  const texH = (x, plain) => BQ.panel.tex(comma(x), false, plain);
  /** A name and an expression as equations are written. */
  const nameH = (n) => { const i = String(n).lastIndexOf(' · ') + 3; return i > 2 ? esc(n.slice(0, i)) + nameH(n.slice(i)) : texH(BL.nameTeX(n), n); }, exprH = (src) => { try { return texH('\\displaystyle ' + BL.exprTeX(BQ.expr.parse(String(src))), src); } catch (ex) { return '<code>' + esc(src) + '</code>'; } };

  // ---------------------------------------------------------------------------------------------------
  // A curve
  // ---------------------------------------------------------------------------------------------------
  /** Graduations of an axis: { vs, dec, k } — k: power of ten taken out of the numbers (written beside the axis). */
  function ticks(lo, hi, n) {
    const raw = (hi - lo) / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p, vs = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9 * step; v += step) vs.push(Math.abs(v) < 1e-9 * step ? 0 : +v.toPrecision(12));
    const big = Math.max(Math.abs(lo), Math.abs(hi)), k = big >= 1e4 || big < 1e-2 ? 3 * Math.floor(Math.log10(big) / 3 + 1e-9) : 0;
    return { vs, k, dec: Math.max(0, Math.min(6, Math.ceil(-Math.log10(step) + k - 1e-9))) };
  }
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', pow = (k) => (k ? '×10' + String(k).replace('-', '⁻').replace(/\d/g, (c) => SUP[c]) : '');
  const tickTxt = (v, T) => { const s = (v / Math.pow(10, T.k)).toFixed(T.dec).replace('-', '−'); return BQ.lang === 'en' ? s : s.replace('.', ','); };
  /** The points of a curve, at most two per pixel or so: in each slice of time, the least and the greatest value. */
  function path(xs, ys, X, Y, hv, order) {
    const n = xs.length, out = [], M = 700;
    if (order || n <= 2 * M) for (let i = 0; i < n; i++) out.push(i);
    else for (let c = 0; c < M; c++) {
      const a = Math.floor(c * n / M), b = Math.floor((c + 1) * n / M);
      let i0 = a, i1 = a;
      for (let i = a; i < b; i++) { if (ys[i] < ys[i0]) i0 = i; if (ys[i] > ys[i1]) i1 = i; }
      out.push(Math.min(i0, i1)); if (i0 !== i1) out.push(Math.max(i0, i1));
    }
    if (out[out.length - 1] !== n - 1) out.push(n - 1);
    let d = '', pen = false, ly = 0;
    for (const i of out) {
      const x = xs[i], y = ys[i];
      if (!isFinite(x) || !isFinite(y)) { pen = false; continue; }
      const py = Y(y).toFixed(1), px = X(x).toFixed(1);
      d += !pen ? 'M' + px + ' ' + py : (hv && py !== ly ? 'H' + px : 'L' + px + ' ' + py) + (hv && py !== ly ? 'V' + py : '');
      pen = true; ly = py;
    }
    return d;
  }
  /** o: { w, h, xr, yr, xt: SVG title of the x axis, yt, curves: [{ x, y, color, width, hv, dot }] } */
  function plot(o) {
    const { w, h, xr, yr } = o, Ty = ticks(yr[0], yr[1], Math.max(2, Math.round(h / 38))), Tx = ticks(xr[0], xr[1], Math.max(3, Math.round(w / 85)));
    const ylab = Ty.vs.map((v) => tickTxt(v, Ty)), l = 14 + 6 * Math.max(...ylab.map((s) => s.length), 1), r = 14, top = o.yt || Ty.k ? 20 : 8, bot = 34;
    const X = (x) => l + (x - xr[0]) / (xr[1] - xr[0]) * (w - l - r), Y = (y) => h - bot - (y - yr[0]) / (yr[1] - yr[0]) * (h - top - bot), f = (v) => v.toFixed(1);
    const txt = (x, y, s, a, extra) => `<text x="${f(x)}" y="${f(y)}" text-anchor="${a}" ${extra || ''}>${s}</text>`;
    let s = `<svg class="rp-plot" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family='${FONT}' font-size="10.5" fill="#333333">`;
    s += `<rect x="${f(l)}" y="${top}" width="${f(w - l - r)}" height="${f(h - top - bot)}" fill="#ffffff" stroke="none"/>`;
    s += `<path d="${Ty.vs.map((v) => `M${f(l)} ${f(Y(v))}H${f(w - r)}`).join('') + Tx.vs.map((v) => `M${f(X(v))} ${top}V${f(h - bot)}`).join('')}" stroke="#e6ebf3" stroke-width="1" fill="none"/>`;
    if (yr[0] < 0 && yr[1] > 0) s += `<path d="M${f(l)} ${f(Y(0))}H${f(w - r)}" stroke="#8a94a8" stroke-width="1" fill="none"/>`;
    if (xr[0] < 0 && xr[1] > 0) s += `<path d="M${f(X(0))} ${top}V${f(h - bot)}" stroke="#8a94a8" stroke-width="1" fill="none"/>`;
    s += `<path d="M${f(l)} ${top}V${f(h - bot)}H${f(w - r)}" stroke="#8a94a8" stroke-width="1" fill="none"/>`;
    Ty.vs.forEach((v, i) => { s += txt(l - 6, Y(v) + 3.5, ylab[i], 'end'); });
    Tx.vs.forEach((v) => { s += txt(X(v), h - bot + 14, tickTxt(v, Tx), 'middle'); });
    const B = 'font-size="12" font-weight="700" fill="#000000"';
    s += txt(w - r, h - 5, o.xt + (Tx.k ? ' ' + pow(Tx.k) : ''), 'end', B);
    if (o.yt || Ty.k) s += txt(4, 11, (o.yt || '') + (Ty.k ? (o.yt ? ' ' : '') + pow(Ty.k) : ''), 'start', B);
    for (const c of o.curves) {
      s += `<path d="${path(c.x, c.y, X, Y, c.hv, c.order)}" fill="none" stroke="${c.color}" stroke-width="${c.width || 1.7}" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (c.dot) s += `<circle cx="${f(X(c.x[0]))}" cy="${f(Y(c.y[0]))}" r="3.4" fill="#ffffff" stroke="${c.color}" stroke-width="1.8"/>`;
    }
    return s + '</svg>';
  }
  function range(arrs, pad) {
    let lo = Infinity, hi = -Infinity;
    for (const a of arrs) for (let i = 0; i < a.length; i++) { const v = a[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    return BQ.plots.span(lo, hi, pad);
  }
  const constant = (ys) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < ys.length; i++) { if (ys[i] < lo) lo = ys[i]; if (ys[i] > hi) hi = ys[i]; } return !(hi - lo > 1e-9 * Math.max(1e-300, Math.abs(lo), Math.abs(hi))); };

  // ---------------------------------------------------------------------------------------------------
  // The parts of the report: lists of pieces { html } — or { table, rows } — put on the pages one by one
  // ---------------------------------------------------------------------------------------------------
  const H2 = (s) => ({ sec: s });

  /** The diagram, as the editor draws it, without what is only for the hand (selection, grips, dots of the grid). */
  function diagram() {
    BQ.editor.render();
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'diag rp-svg'); svg.setAttribute('xmlns', ns);
    svg.innerHTML = `<defs><marker id="rpArw" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0 0.8L10 5L0 9.2z" class="arwh"/></marker><marker id="rpArwl" viewBox="0 0 10 10" refX="9.2" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0 0.8L10 5L0 9.2z" class="arwh loop"/></marker></defs><g>${['lw', 'lb', 'lo'].map((i) => $('#' + i).innerHTML).join('')}</g>`;
    svg.querySelectorAll('.whit, .wuhit, .phit, .bhit, .wh, .sumport, .rubber, .guide, .holdring, .ghost, .wval, .sgn circle').forEach((e) => e.remove());
    svg.querySelectorAll('.sel, .on').forEach((e) => e.classList.remove('sel', 'on'));
    svg.querySelectorAll('.blk.sw').forEach((e) => e.classList.remove('sw'));
    svg.querySelectorAll('[marker-end]').forEach((e) => e.setAttribute('marker-end', e.classList.contains('loop') ? 'url(#rpArwl)' : 'url(#rpArw)'));
    [...svg.querySelectorAll('g > *')].forEach((e) => { if (e.closest('g').parentNode === svg && !e.matches('path.wire, path.wloop, circle.jdot, circle.port, g.blk, text')) e.remove(); });
    return svg;
  }
  const CSSP = ['fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-dasharray', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'vector-effect'];
  /** Once on its page: cut to what is drawn, and the look of each part written on it (the PDF of a phone is made
   *  from the drawing alone, without the style sheet). */
  function settle(svg, maxH) {
    const bb = svg.lastElementChild.getBBox(), m = 8, w = bb.width + 2 * m, h = bb.height + 2 * m, k = Math.min(1.35, (W - 24) / w, maxH / h);
    svg.setAttribute('viewBox', [bb.x - m, bb.y - m, w, h].map((v) => v.toFixed(1)).join(' '));
    svg.setAttribute('width', (w * k).toFixed(1)); svg.setAttribute('height', (h * k).toFixed(1));
    const todo = [...svg.querySelectorAll('path, rect, circle, text, tspan, line, polygon, polyline')].map((e) => {
      const cs = getComputedStyle(e), tx = /^(text|tspan)$/.test(e.tagName);
      return [e, CSSP.filter((p) => tx || !/^(font|text|dominant)/.test(p)).map((p) => (e.tagName === 'tspan' && p === 'dominant-baseline' ? '' : p + ':' + cs.getPropertyValue(p))).filter(Boolean).join(';')];
    });
    for (const [e, st] of todo) e.setAttribute('style', st);
  }

  const panelH = (key, ...h) => BQ.panel.tH(key, ...h);
  const inRun = (q) => (q.grid ? q.grid.filter((r) => r.vals) : null);
  /** The parameters: name, value, unit, how it is computed, what it is. */
  function params(run) {
    const Ls = run.pm.Ls, defs = Ls.filter((L) => L.kind === 'assign' && L.name);
    if (!defs.length) return [];
    const calc = defs.some((L) => !L.isNum), note = defs.some((L) => L.comment), rs = inRun(run);
    const cell = (L) => {
      const v = run.pm.vals.get(L.name);
      if (!v || L.errs.length) return ['—', L.unitSrc || ''];
      if (v.m) return [exprH(L.exprSrc), L.unitSrc || ''];
      const q = BQ.params.dispVal(L, v);
      const sw = run.sw ? run.sws.find((w) => w.name === L.name && w.box === app().S.path.join('/')) : null;
      if (sw) return [`<b class="rp-sw">${num(sw.vs[0])} … ${num(sw.vs[sw.vs.length - 1])}</b><br><small>${esc(t('rp_nvals', sw.vs.length))}</small>`, L.unitSrc || q.u];
      if (rs && !L.isNum) {
        // (with several parameters swept: the smallest and the largest of all the combinations)
        let a = rs[0].vals.get(L.name), b = rs[rs.length - 1].vals.get(L.name);
        if (run.sws.length > 1 && a && b && !a.m) for (const r of rs) { const x = r.vals.get(L.name); if (x && !x.m) { if (x.s < a.s) a = x; if (x.s > b.s) b = x; } }
        if (a && b && !a.m && !b.m && Math.abs(a.s - b.s) > 1e-12 * Math.abs(a.s)) return [`${num(BQ.params.dispVal(L, a).x)} … ${num(BQ.params.dispVal(L, b).x)}`, q.u];
      }
      return [num(q.x, 5), q.u];
    };
    const rows = [], cols = 3 + (calc ? 1 : 0) + (note ? 1 : 0);
    let sec = null;
    for (const L of Ls) {
      if (L.kind === 'section') { sec = L.comment; continue; }
      if (L.kind !== 'assign' || !L.name) continue;
      if (sec) { rows.push(`<tr class="rp-sec"><td colspan="${cols}">${esc(sec)}</td></tr>`); sec = null; }
      const [v, u] = cell(L);
      rows.push(`<tr><td class="rp-n">${nameH(L.name)}</td><td class="rp-v">${v}</td><td>${unit(u)}</td>${calc ? `<td>${L.isNum || (run.pm.vals.get(L.name) || {}).m ? '' : exprH(L.exprSrc)}</td>` : ''}${note ? `<td class="rp-c">${esc(L.comment || '')}</td>` : ''}</tr>`);
    }
    return [H2(t('rp_params')), { cls: 'rp-t rp-tp', head: `<tr><th>${esc(t('rp_name'))}</th><th class="rp-v">${esc(t('rp_value'))}</th><th>${esc(t('rp_unit'))}</th>${calc ? `<th>${esc(t('rp_calc'))}</th>` : ''}${note ? `<th>${esc(t('rp_what'))}</th>` : ''}</tr>`, rows }];
  }

  /** What is set in each block that has something to set. */
  function blocks(run, m) {
    const rows = m.blocks.map((b) => {
      const F = BQ.panel.blockFields(b);
      if (!F.length) return '';
      const one = (f) => (f.html ? f.html : f.tex ? texH(f.tex, f.plain) : `${f.label ? f.label + (/[=:]$/.test(f.text) ? ' ' : BQ.lang === 'fr' ? ' : ' : ': ') : ''}${f.expr ? (BL.isNum(f.value) ? num(+f.value, 6) : exprH(f.value)) : esc(f.value)}${f.unit ? ' ' + unit(f.unit) : ''}${f.calc ? ` <i>${unit(f.calc).replace(/^= -/, '= −')}</i>` : ''}`);
      const box = b.type === 'sub';
      return `<tr><td class="rp-n">${!b.name ? '—' : box ? esc(b.name) : nameH(b.name)}</td><td class="rp-c">${esc(box ? BQ.sub.defOf(b).name : t(BL.labelKey(b.type, b.p)))}${b.off ? ` <i>(${esc(t('rp_off'))})</i>` : ''}</td><td>${F.map((f) => (f.html || f.tex ? `<div class="rp-f">${one(f)}</div>` : `<span class="rp-kv">${one(f)}</span>`)).join('')}</td></tr>`;
    }).filter(Boolean);
    return rows.length ? [H2(t('rp_blocks')), { cls: 'rp-t rp-tb', head: `<tr><th>${esc(t('rp_signal'))}</th><th>${esc(t('rp_block'))}</th><th>${esc(t('rp_set'))}</th></tr>`, rows }] : [];
  }

  function notes(m) {
    const TN = root.TextNote, out = [];
    for (const n of m.notes || []) {
      const title = TN.pick(n.title, BQ.lang), text = TN.pick(n.text, BQ.lang);
      if (!String(text).trim() && !String(title).trim()) continue;
      const box = document.createElement('div');
      box.innerHTML = TN.md(text);
      out.push({ cls: 'rp-box', open: `${String(title).trim() ? `<div class="rp-bt">${TN.mdInline(title)}</div>` : ''}<div class="rp-bb rp-note tn-b"></div>`, into: '.rp-bb', rows: [...box.children].map((e) => e.outerHTML) });
    }
    return out.length ? [H2(t('rp_notes'))].concat(out) : [];
  }

  /** The text written in the editor (js/paper.js), cut into pieces that the pages can take one by one. */
  function answers(html) {
    const box = document.createElement('div'), out = [];
    box.innerHTML = BQ.paper.sane(html);
    BQ.paper.paint(box);
    const bare = (e) => e.nodeName === 'P' && !e.textContent.trim() && !e.querySelector('.pp-eq');
    while (box.lastElementChild && bare(box.lastElementChild)) box.lastElementChild.remove();
    const piece = (e) => (e.nodeName === 'H2' ? `<h3 class="rp-a1">${e.innerHTML}</h3>` : e.nodeName === 'H3' ? `<h4 class="rp-a2">${e.innerHTML}</h4>` : e.outerHTML);
    for (const e of box.children) {
      if (e.classList.contains('pp-bx')) { while (e.lastElementChild && bare(e.lastElementChild)) e.lastElementChild.remove(); }
      if (e.classList.contains('pp-bx')) out.push({ cls: 'rp-ans', open: `<div class="pp-bx" data-c="${esc(e.dataset.c)}"></div>`, into: '.pp-bx', rows: [...e.children].map(piece) });
      else out.push({ html: `<div class="rp-ans">${piece(e)}</div>`, keep: /^H[23]$/.test(e.nodeName) });
    }
    return out;
  }

  function curves(run, m) {
    const A = app(), P = BQ.plots, C = P.COL.light, res = A.view(run.res, true), out = [], all = A.signals().map(P.inPlot), sg = all.filter((s) => !s.hidden && res.Y[s.idx]);
    // (a signal without a unit written on it takes the one that was found: by the units of the diagram, or of the state it is)
    for (const s of sg) if (!s.unit) { const u = m.ui.units === false || (A.gblock(s.block) || {}).type === 'ss' ? null : s.box ? s : A.block(s.block) ? A.unitInfo(s.block) : null, h = all.find((q) => q.hidden && q.block === s.block && q.name === s.name); s.unit = (h && h.unit) || (u && u.auto) || ''; }
    const by = new Map(sg.map((s) => [s.key, s])), nm = (s) => '<tspan font-style="italic">' + D.nameSVG(s.name) + '</tspan>' + (s.unit ? unitS(s.unit) : '');
    const km = !!(m.sim.xk && run.sys.sampled), kx = km ? 1 / run.sys.Ts : 1, xr = [0, run.opt.tEnd * kx], xt = km ? '<tspan font-style="italic">k</tspan>' : '<tspan font-style="italic">t</tspan> [s]';
    const disc = new Map(run.sys.signals.map((z) => [z.idx, !!z.disc])), X = (r) => (kx === 1 ? r.t : Float64Array.from(r.t, (v) => v * kx));
    const runs = run.runs ? run.runs.map((r, k) => ({ res: r.res && A.view(r.res, true), color: P.swColor(k, run.runs.length, false), v: run.sw.vs[k] })).filter((r) => r.res) : null;
    const list = P.sigList().map((q) => by.get(q.key)).filter(Boolean), chosen = new Set(list.map((q) => q.key));
    const one = (q, w, h, color) => {
      const S = runs || [{ res, color }];
      return plot({ w, h, xr, yr: range(S.map((r) => r.res.Y[q.idx]), 0.08), xt, yt: nm(q), curves: S.map((r) => ({ x: X(r.res), y: r.res.Y[q.idx], color: r.color, hv: disc.get(q.idx), width: runs ? 1.4 : 1.8 })) });
    };
    // (a sweep of several parameters: the curves of the one whose slider was moved last, the others as their sliders say)
    const fixed = runs && run.sws.length > 1 ? run.sws.map((w, d) => (d === run.fan ? '' : `${nameH(w.key)} = ${num(w.vs[run.his[d]])}${unitH(w.L.unitSrc)}`)).filter(Boolean).join(', ') : '';
    const cap = runs ? `<div class="rp-leg"><span>${nameH(run.sw.key)}${unitH(run.sw.L.unitSrc)} =</span>${runs.map((r) => `<span><i style="background:${r.color}"></i>${num(r.v)}</span>`).join('')}${fixed ? `<span class="rp-fix">${panelH('rp_with', fixed)}</span>` : ''}</div>` : '';
    const figT = (L) => panelH('rp_figev', L.map((q) => nameH(q.name)).join(', ') + (runs ? ' (' + esc(t('rp_figsw')) + ' ' + nameH(run.sw.key) + ')' : ''));
    // the curves that are on the plots of the app, wide: one plot per unit (with a sweep, one per signal)
    out.push(H2(t('rp_curves')));
    if (cap) out.push({ html: cap, keep: true });
    if (runs) list.forEach((q) => out.push({ html: `<div class="rp-pl">${one(q, W, 200)}</div>`, fig: figT([q]) }));
    else {
      const G = [];
      list.forEach((q, i) => { const s = Object.assign({ color: C[i % C.length] }, q); let g = G.find((x) => x.unit === q.unit); if (!g) G.push(g = { unit: q.unit, sigs: [] }); g.sigs.push(s); });
      for (const g of G) {
        const n = g.sigs.length;
        const leg = n > 1 ? `<div class="rp-leg">${g.sigs.map((q) => `<span><i style="background:${q.color}"></i>${nameH(q.name)}</span>`).join('')}</div>` : '';
        out.push({ html: `<div class="rp-pl">${leg}${n > 1 ? plot({ w: W, h: 200, xr, yr: range(g.sigs.map((q) => res.Y[q.idx]), 0.08), xt, yt: g.unit ? unitS(g.unit).trim() : '', curves: g.sigs.map((q) => ({ x: X(res), y: res.Y[q.idx], color: q.color, hv: disc.get(q.idx) })) }) : one(g.sigs[0], W, 200, g.sigs[0].color)}</div>`, fig: figT(g.sigs) });
      }
    }
    // what they are worth at the start, at the end, and at their extremes
    const rows = [], ext = (Y, T) => { let a = 0, b = 0; for (let i = 1; i < Y.length; i++) { if (Y[i] < Y[a]) a = i; if (Y[i] > Y[b]) b = i; } const at = (i) => `${num(Y[i])} <small>(${km ? 'k = ' + num(T[i] * kx) : 't = ' + num(T[i], 3) + ' s'})</small>`; return `<td>${num(Y[0])}</td><td>${at(a)}</td><td>${at(b)}</td><td>${num(Y[Y.length - 1])}</td>`; };
    for (const q of list) for (const r of runs || [{ res }]) if (r.res.Y[q.idx].length) rows.push(`<tr><td class="rp-n">${nameH(q.name)}${unitH(q.unit)}</td>${runs ? `<td><i class="rp-dot" style="background:${r.color}"></i>${num(r.v)}</td>` : ''}${ext(r.res.Y[q.idx], r.res.t)}</tr>`);
    if (rows.length) out.push({ html: `<h3>${esc(t('rp_worth'))}</h3>`, keep: true }, { cls: 'rp-t rp-tv', head: `<tr><th>${esc(t('rp_signal'))}</th>${runs ? `<th>${nameH(run.sw.key)}${unitH(run.sw.L.unitSrc)}</th>` : ''}<th>${esc(t('rp_start'))}</th><th>${esc(t('rp_min'))}</th><th>${esc(t('rp_max'))}</th><th>${esc(t('rp_end'))}</th></tr>`, rows });
    // the phase plane, when its axes were chosen: the app cannot know which two signals make sense together
    const ph = P.phaseSigs(run), free = m.plots[0].px && m.plots[0].py;
    if (free && ph.x && ph.y && ph.x !== ph.y && res.Y[ph.x.idx] && res.Y[ph.y.idx]) {
      const S = runs || [{ res, color: C[0] }], gx = range(S.map((r) => r.res.Y[ph.x.idx]), 0.08), gy = range(S.map((r) => r.res.Y[ph.y.idx]), 0.08);
      out.push(H2(t('rp_phase')));
      out.push({ html: `${cap}<div class="rp-pl rp-mid">${plot({ w: 440, h: 285, xr: gx, yr: gy, xt: nm(ph.x), yt: nm(ph.y), curves: S.map((r) => ({ x: r.res.Y[ph.x.idx], y: r.res.Y[ph.y.idx], color: r.color, order: true, dot: true, width: 1.6 })) })}</div>`, fig: panelH('rp_figph', nameH(ph.x.name), nameH(ph.y.name)) + ' ' + esc(t('rp_phasecap')) });
    }
    // every other signal that has a name, two by two; those that do not move are written, not drawn
    // (of what is inside a box, only what comes out of it)
    const outs = new Set([...run.flat.alias].filter(([k, a]) => a && !k.includes('/')).map(([, a]) => a.join(':')));
    const rest = sg.filter((q) => { const b = A.gblock(q.block); return !chosen.has(q.key) && b && (!q.box || outs.has(q.key)) && (b.name || b.type === 'ss'); });
    const flat = (q) => (runs || [{ res }]).every((r) => constant(r.res.Y[q.idx])), moving = rest.filter((q) => !flat(q)), still = rest.filter(flat);
    if (moving.length || still.length) out.push(H2(t('rp_others')));
    if (moving.length && cap) out.push({ html: cap, keep: true });
    for (let i = 0; i < moving.length; i += 2) out.push({ html: `<div class="rp-two">${moving.slice(i, i + 2).map((q) => one(q, (W - 16) / 2, 155, C[0])).join('')}</div>`, fig: figT(moving.slice(i, i + 2)) });
    if (still.length) out.push({ html: `<p class="rp-still">${esc(t('rp_still'))} ${still.map((q) => { const v = (r) => num(r.res.Y[q.idx][0]); return `<span>${nameH(q.name)} = ${runs && v(runs[0]) !== v(runs[runs.length - 1]) ? v(runs[0]) + ' … ' + v(runs[runs.length - 1]) : v({ res })}${q.unit ? ' ' + unit(q.unit) : ''}</span>`; }).join(', ')}.</p>` });
    return out;
  }

  // ---------------------------------------------------------------------------------------------------
  // The pages
  // ---------------------------------------------------------------------------------------------------
  /** o: { url, qr } — the link of the diagram, behind one word, and its QR code (report.links). */
  report.links = async () => {
    // (?report: a link that differs from the address of the page by its « # » alone is taken by the browser, when it
    //  prints, for a jump inside the document, and is not written in the PDF)
    const [at, code] = (await app().shareLink()).split('#');
    return { url: at.split('?')[0] + '?report#' + code, qr: await app().paperQR() };
  };
  /** The originals used by the boxes of the diagram, each where it is first met: [{ path, names: of its boxes }] */
  function originals(rt) {
    const out = new Map();
    const walk = (c, path, pre) => { for (const b of c.blocks) if (b.type === 'sub') { const at = path.concat(b.id), nm = pre + (b.name || rt.defs[b.def].name), q = out.get(b.def); if (q) q.names.push(nm); else out.set(b.def, { path: at, names: [nm], d: rt.defs[b.def] }); walk(rt.defs[b.def], at, nm + ' · '); } };
    walk(rt, [], '');
    return [...out.values()];
  }
  /** (always of the whole diagram: from inside a box, the page goes out of it, and comes back) */
  report.build = (o) => {
    const A = app(), S = A.S, path = S.path, sel = S.sel;
    A.go([]);
    try { return pagesOf(o); } finally { if (S.path.join('/') !== path.join('/')) { A.go(path); S.sel = sel; A.renderAll ? A.renderAll() : BQ.editor.render(); } }
  };
  const pagesOf = (o) => {
    o = o || {};
    const A = app(), m = A.S.model, run = A.run, host = $('#report'), name = m.name || 'Bloquitos';
    if (!o.more) host.innerHTML = '';
    const pages = [...host.querySelectorAll('.rp-page')], n0 = pages.length, head = o.head || null;
    let title = name;
    host.lang = BQ.lang;
    const date = new Date().toLocaleDateString({ fr: 'fr-FR', en: 'en-GB', es: 'es-ES' }[BQ.lang], { day: 'numeric', month: 'long', year: 'numeric' });
    let body;
    const link = o.url ? `<a class="rp-link" href="${esc(o.url)}">${esc(t('rp_link'))}</a>` : '';
    const page = () => {
      const p = document.createElement('section'), first = pages.length === n0 && !tail;
      p.className = 'rp-page' + (first ? ' rp-first' : '');
      p.innerHTML = (first ? `<header class="rp-head${o.qr ? ' rp-wqr' : ''}"><div class="rp-tt"><p>${esc(t('rp_sub'))}</p><h1></h1>${head && head.names ? '<p class="rp-names"></p>' : ''}<p class="rp-date">${esc(date)}</p>${o.url && !o.qr ? link : ''}</div>${o.qr ? `<div class="rp-qrb" style="width:${Math.min(50, Math.max(32, o.qr.n * 0.44)).toFixed(1)}mm">${o.qr.svg}${link}</div>` : ''}</header>` : '<header class="rp-run"><span class="rp-rn"></span><span>Bloquitos – ferrucci-lab.com/bloquitos</span></header>')
        + '<div class="rp-body"></div><footer class="rp-foot">1</footer>';
      p.querySelector('h1, .rp-rn').textContent = first && head && head.title ? head.title : title;
      if (first && head && head.names) p.querySelector('.rp-names').textContent = head.names;
      host.appendChild(p); pages.push(p);
      body = p.querySelector('.rp-body');
    };
    const full = () => body.scrollHeight > body.clientHeight + 1;
    const el = (html) => { const d = document.createElement('div'); d.className = 'rp-it'; d.innerHTML = html; return d; };
    /** A new page; the headings left alone at the foot of the last one come along. */
    const turn = () => {
      const old = body, take = [];
      while (old.lastElementChild && old.lastElementChild.dataset.keep && old.children.length > 1) { take.unshift(old.lastElementChild); old.lastElementChild.remove(); }
      page();
      take.forEach((e) => body.appendChild(e));
    };
    const put = (e, keep) => { if (keep) e.dataset.keep = '1'; body.appendChild(e); if (full() && body.children.length > 1) { e.remove(); turn(); body.appendChild(e); } };
    let nsec = 0, nfig = o.fig || 0, tail = false;
    /** One piece: a heading, a figure or a text { html, fig, keep }, or something that may go on over the page —
     *  a table { cls, head, rows } or a box { cls, open, into, rows }. */
    const add = (q) => {
      if (q.sec) { put(el(`<h2><span>${++nsec}</span>${esc(q.sec)}</h2>`), true); return; }
      if (!q.rows) { put(el(q.html + (q.fig ? `<p class="rp-cap"><b>${esc(t('rp_fig', ++nfig))}</b> – ${q.fig}</p>` : '')), q.keep); return; }
      let tb = null;
      const open = () => { const e = el(q.open ? `<div class="${q.cls}">${q.open}</div>` : `<table class="${q.cls}"><thead>${q.head}</thead><tbody></tbody></table>`); body.appendChild(e); tb = e.querySelector(q.into || 'tbody'); };
      open();
      if (q.open) {                                          // (a box is not cut when it fits on a page of its own)
        q.rows.forEach((r) => tb.insertAdjacentHTML('beforeend', r));
        if (!full()) return;
        const e = tb.closest('.rp-it');
        if (body.children.length > 1) { e.remove(); turn(); body.appendChild(e); if (!full()) return; }
        tb.innerHTML = '';
      }
      q.rows.forEach((r) => {
        tb.insertAdjacentHTML('beforeend', r);
        if (!full()) return;
        const row = tb.lastElementChild, prev = row.previousElementSibling, sec = prev && prev.classList.contains('rp-sec') ? prev : null;
        row.remove(); if (sec) sec.remove();
        if (!tb.children.length) { const e = tb.closest('.rp-it'), alone = body.children.length === 1; e.remove(); if (alone) { open(); tb.appendChild(row); return; } }
        turn(); open();
        if (sec) tb.appendChild(sec);
        tb.appendChild(row);
      });
    };
    host.classList.add('rp-measure');
    page();
    if (head && head.title) put(el(`<h2 class="rp-name">${esc(name)}</h2>`), true);
    const draw = (caption, max) => {
      const svg = diagram(), box = el('<div class="rp-diag"></div>');
      box.firstChild.appendChild(svg); body.appendChild(box);
      settle(svg, max);
      box.insertAdjacentHTML('beforeend', `<p class="rp-cap"><b>${esc(t('rp_fig', ++nfig))}</b> – ${esc(caption)}</p>`);
      if (full() && body.children.length > 1) { box.remove(); turn(); body.appendChild(box); }
    };
    if (m.blocks.length) { add(H2(t('rp_diag'))); draw(t('rp_figdiag'), 460); }
    const res = run.res, ok = !!(res && res.t && res.t.length > 1 && run.sys);
    const errs = run.errors.map((e) => (e.block && A.block(e.block) ? BQ.panel.blockLabel(A.block(e.block)) + ' : ' : '') + A.errText(e)).concat(res && res.error ? [t('err_run_' + res.error.code, BQ.fmt(res.error.t, 4))] : res && res.stopped && res.stopped.why ? [t('st_resets_by', BQ.fmt(res.stopped.t, 4), A.stopName(res.stopped))] : []);
    const doubts = res && !run.errors.length ? res.warnings.map((w) => A.warnText(w)) : [];
    if (errs.length || !ok) add({ html: `<div class="rp-err"><b>${esc(t(ok ? 'rp_stopped' : 'rp_nores'))}</b>${errs.slice(0, 5).map((e) => `<br>${esc(e)}`).join('')}</div>` });
    if (run.part) add({ html: `<div class="rp-err"><b>${esc(t('rp_part'))}</b><br>${esc(A.partText())}</div>` });
    if (doubts.length) add({ html: `<div class="rp-err">${doubts.slice(0, 5).map(esc).join('<br>')}</div>` });
    params(run).forEach(add);
    if (m.blocks.length) {
      blocks(run, m).forEach(add);
      const S = [[t('sim_tend'), num(run.opt.tEnd) + ' s'], [t('sim_method'), t('meth_' + m.sim.method) + (m.sim.method === 'auto' && ok ? ' (' + BQ.panel.methodUsed(run) + ')' : '') + (/^(rk4|euler)$/.test(m.sim.method) ? ', ' + t('sim_h') + ' ' + num(run.opt.h) + ' s' : '')]];
      if (res && res.dt) S.push([t('sim_dt'), num(res.dt) + ' s']);
      if (run.sys && run.sys.sampled) S.push([t('ts_lab'), num(run.sys.Ts) + ' s']);
      add(H2(t('rp_sim')));
      add({ html: `<p class="rp-sim">${S.map(([k, v]) => `<span class="rp-kv">${esc(k)}${BQ.lang === 'fr' ? ' : ' : ': '}${esc(v)}</span>`).join('')}</p>` });
    }
    notes(m).forEach(add);
    // what is inside the boxes: once for each original, with the values of the first of its boxes
    for (const q of originals(m)) {
      A.go(q.path);
      const inn = A.S.model, small = (L) => L.map((z) => (z.sec ? { html: `<h3>${esc(z.sec)}</h3>`, keep: true } : z));
      add(H2(t('rp_box', q.d.name)));
      add({ html: `<p class="rp-what">${esc((q.d.desc ? q.d.desc.replace(/\.?\s*$/, '. ') : '') + t('rp_subin', q.names.join(', ')) + (q.names.length > 1 && BQ.sub.fields(q.d).length ? ' ' + t('rp_subvals', q.names[0]) : ''))}</p>`, keep: true });
      if (inn.blocks.length) draw(t('rp_figbox', q.d.name), 300);
      small(params(A.run)).forEach(add);
      small(blocks(A.run, inn)).forEach(add);
      small(notes(inn)).forEach(add);
    }
    A.go([]);
    if (ok) curves(A.run, A.S.model).forEach(add);
    if (o.ans) {
      // the answers: a section of this diagram, or pages of their own when several diagrams come before them
      const A2 = answers(o.ans);
      if (A2.length && o.parts > 1) { tail = true; title = o.over || t('rp_answers'); page(); put(el(`<h2 class="rp-name">${esc(t('rp_answers'))}</h2>`), true); }
      else if (A2.length) add(H2(t('rp_answers')));
      A2.forEach(add);
    }
    pages.fig = nfig;
    pages.forEach((p, i) => { p.querySelector('.rp-foot').textContent = (i + 1) + ' / ' + pages.length; });
    host.classList.remove('rp-measure');
    return pages;
  };

  // ---------------------------------------------------------------------------------------------------
  // Out: the print dialog of a computer, the share menu of a phone
  // ---------------------------------------------------------------------------------------------------
  const clear = () => { document.body.classList.remove('rp-printing'); const h = $('#report'); h.className = ''; h.innerHTML = ''; if (docTitle != null) { document.title = docTitle; docTitle = null; } };
  let docTitle = null, busy = false, pending = null;
  report.clear = clear;
  report.shares = () => !app().demo && !!(root.ShareExport && root.ShareExport.wantsShare('application/pdf'));
  function print() {
    docTitle = document.title;
    document.title = app().fileBase();                      // (the name the browser proposes for the file)
    if (app().demo) { $('#report').className = 'rp-show'; return; }   // (the animated guide shows the pages instead of the print dialog)
    // (out of full screen first: in Firefox the print dialog of a page in full screen is cut off in a corner)
    const go = () => { document.body.classList.add('rp-printing'); root.print(); };
    if (app().fs && app().fs.isFullscreen()) app().fs.leave().then(go); else go();
  }
  const FACES = ['12px RpText', 'bold 12px RpText', 'italic 12px RpText', 'italic bold 12px RpText', '12px RpSym', 'italic 12px RpMath', '12px RpKx', 'italic 12px RpKx', '12px KaTeX_Main', 'italic 12px KaTeX_Math', '12px KaTeX_Size1', '12px KaTeX_Size2', '12px KaTeX_Size3', '12px KaTeX_Size4'];
  /** For the file made on a phone, each drawing becomes a picture. A drawing turned into an image has no access to
   *  the letters of the page: its lines are drawn that way, and its texts are then written over them. */
  async function flatten(pages) {
    const K = 3;
    for (const p of pages) for (const svg of p.querySelectorAll('svg.rp-svg, svg.rp-plot, svg.rp-qr')) {
      const box = svg.getBoundingClientRect(), cv = document.createElement('canvas'), g = cv.getContext('2d');
      cv.width = Math.round(box.width * K); cv.height = Math.round(box.height * K);
      cv.style.cssText = `display:block; flex:none; width:${box.width}px; height:${box.height}px`;
      const bare = svg.cloneNode(true);
      bare.querySelectorAll('text').forEach((e) => e.remove());
      bare.removeAttribute('class');
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(bare));
      await img.decode();
      g.drawImage(img, 0, 0, cv.width, cv.height);
      for (const tx of svg.querySelectorAll('text')) {
        const walk = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT);
        let at = 0;
        while (walk.nextNode()) {
          const s = walk.currentNode.data, n = s.length, i0 = at;
          at += n;
          if (!s.replace(/[\u200b\s]/g, '')) continue;
          const cs = getComputedStyle(walk.currentNode.parentNode), M = tx.getScreenCTM(), r = tx.getExtentOfChar(i0);
          g.save();
          g.setTransform(M.a * K, M.b * K, M.c * K, M.d * K, (M.e - box.left) * K, (M.f - box.top) * K);
          g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          g.fillStyle = cs.fill; g.globalAlpha = +cs.opacity || 1;
          const m = g.measureText(s), asc = m.fontBoundingBoxAscent, dsc = m.fontBoundingBoxDescent;
          g.fillText(s, r.x, r.y + r.height * asc / (asc + dsc));
          g.restore();
        }
      }
      svg.replaceWith(cv);
    }
  }
  /** o: what the window of js/paper.js asked — { head: { title, names }, ans: the text of the answers, tabs: the diagrams to print }. */
  report.run = async (o) => {
    o = o || {};
    if (busy) return;
    const A = app(), SE = root.ShareExport, name = A.fileBase() + '.pdf';
    if (!A.S.root.blocks.length && !A.run.gpm.defs.size) { A.toast(t('rp_empty')); return; }
    busy = true;
    try {
      const share = report.shares();
      if (share) { A.modal(`<div class="mhead"><h2>${esc(t('rp_busy'))}</h2></div><p class="rp-wait"><i class="rp-spin"></i>${esc(t('rp_busyp'))}</p>`, 'narrow'); await new Promise((r) => setTimeout(r, 60)); }
      // (the letters first: the pages are filled by measuring them)
      if (document.fonts) await Promise.all(FACES.map((q) => document.fonts.load(q, 'aωA=').catch(() => {})));
      const home = A.tabIdx, list = o.tabs && o.tabs.length > 1 ? o.tabs : [home];
      let pages = [], fig = 0;
      for (let i = 0; i < list.length; i++) {               // (each diagram is shown in turn: its curves are those of the app)
        A.switchTab(list[i]);
        await A.upToDate();                                  // (a simulation that takes long: its curves are waited for)
        const L = await report.links().catch(() => ({}));
        pages = report.build(Object.assign(L, { more: i > 0, parts: list.length, head: i === 0 ? o.head : null, ans: i === list.length - 1 ? o.ans : '', over: o.head && o.head.title, fig }));
        fig = pages.fig;
      }
      A.switchTab(home);

      if (!share) { print(); return; }
      let blob;
      try {
        $('#report').className = 'rp-render';
        await flatten(pages);
        blob = await SE.pagesToPdf(pages, { marginTop: 0, marginSide: 0, scale: 2.5 });
      } catch (err) { console.error('pdf', err); A.closeModal(); $('#report').className = ''; print(); return; }   // (no network: the print dialog still makes a PDF)
      clear(); A.closeModal();
      const file = new File([blob], name, { type: 'application/pdf' });
      await SE.deliver(file, { title: A.S.root.name || 'Bloquitos', askTap: (go) => {
        pending = { file, go };
        A.modal(`<div class="mhead"><h2>${esc(t('rp_ready'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="✕">${BQ.X}</button></div><p class="muted">${esc(name)}</p><div class="btnrow"><button class="btn" data-act="reportdl">${esc(t('rp_dl'))}</button><button class="btn pri" data-act="reportgo">${esc(t('rp_go'))}</button></div>`, 'narrow');
      } });
    } catch (err) { console.error('report', err); clear(); A.closeModal(); A.toast(t('rp_fail')); }
    finally { busy = false; }
  };
  report.action = (act) => {
    if (act === 'report') { BQ.paper.open(); return true; }
    const p = pending; pending = null; app().closeModal();
    if (p) { if (act === 'reportgo') p.go(); else root.ShareExport.download(p.file); }
    return true;
  };
  root.addEventListener('afterprint', () => { if (document.body.classList.contains('rp-printing')) clear(); });
  report.plot = plot; report.ticks = ticks; report.flatten = flatten; report.fonts = () => Promise.all(FACES.map((q) => document.fonts.load(q, 'aωA=').catch(() => {})));
})(window);
