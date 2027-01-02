/* Bloquitos — measurement cursors on the time plots.
 *
 * Two cursors, A and B, as in unditas (timeseries-explorer, plots/methods/interaction-methods.js): each is a
 * vertical line at an instant, attached to one curve, with a dot where it meets that curve. A box gives the
 * reading: t and the value at each cursor, Δt, Δy, the slope Δy/Δt and 1/Δt. No line is drawn between the two
 * points (asked by the owner).
 *
 *  - Mouse: a line is grabbed to within a few pixels, or by its tab; Ctrl + drag moves the two together.
 *  - Finger: each line has a tab at its foot, the size of a finger (rules of unditas' utils/cursor-handles.js:
 *    a cursor out of view leaves its tab at the edge it went past; a tab does not cover the dot of its curve;
 *    two tabs too close stand one above the other). A tab held still, then dragged, moves the two together.
 *  - The arrows ‹ › of the box step a cursor to the next point, maximum, minimum or zero of its curve, and go
 *    on stepping while held: the fine adjustment a finger cannot make by dragging.
 *
 * The time plots share their time axis, so the two lines cross every plot; a dot is drawn only on the plot
 * that holds the cursor's curve. The plots module gives the context (plots.curCtx) and calls sync() after
 * each drawing. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {}, cur = BQ.cursors = {};
  const t = (...a) => BQ.t(...a), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GRAB = 5, TOUCH_GRAB = 18, PAIR_HOLD_MS = 450, HOLD_MS = 420, REPEAT_MS = 70, ROW_GAP = 6, EDGE_INSET = 4, DOT_R = 8;
  const TARGETS = ['sample', 'max', 'min', 'zero'];
  const C = cur.state = { on: false, a: null, b: null, ka: null, kb: null, step: 'max' };
  const coarse = () => !!(root.matchMedia && root.matchMedia('(any-pointer: coarse)').matches);
  const tabSize = () => (coarse() ? 28 : 20), tabReach = () => (coarse() ? 22 : 12);
  const ctx = () => (BQ.plots && BQ.plots.curCtx ? BQ.plots.curCtx() : null);

  // ---------------------------------------------------------------- reading a curve
  /** The value of a sampled curve at x: between two samples, on the segment that joins them; at a jump (two
   *  samples at the same instant), the value after the jump. */
  cur.valueAt = (T, Y, x) => {
    const n = T.length;
    if (!n || !isFinite(x)) return NaN;
    if (x <= T[0]) return Y[0];
    if (x >= T[n - 1]) return Y[n - 1];
    let lo = 0, hi = n - 1;                                   // the last index with T[i] <= x
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= x) lo = m; else hi = m; }
    if (T[hi] <= x) lo = hi;
    const i = lo, d = T[i + 1] - T[i];
    return d > 0 ? Y[i] + (Y[i + 1] - Y[i]) * (x - T[i]) / d : Y[i + 1];
  };
  /** The next (dir = 1) or previous (dir = -1) point, maximum, minimum or zero of a sampled curve from x.
   *  Returns its instant, or null when there is none on that side. */
  cur.findTarget = (T, Y, x, target, dir) => {
    const n = T.length, eps = 1e-9 * (Math.abs(T[n - 1] - T[0]) || 1);
    if (n < 2) return null;
    const ahead = (v) => (dir > 0 ? v > x + eps : v < x - eps);
    if (target === 'sample') {
      if (dir > 0) { for (let i = 0; i < n; i++) if (ahead(T[i])) return T[i]; } else { for (let i = n - 1; i >= 0; i--) if (ahead(T[i])) return T[i]; }
      return null;
    }
    if (target === 'zero') {
      const at = (i) => { const a = Y[i], b = Y[i + 1]; if (a === 0) return T[i]; if (b === 0 && i + 1 === n - 1) return T[i + 1]; if ((a < 0 && b > 0) || (a > 0 && b < 0)) return T[i] + (T[i + 1] - T[i]) * (-a) / (b - a); return null; };
      if (dir > 0) { for (let i = 0; i < n - 1; i++) { const z = at(i); if (z != null && ahead(z)) return z; } } else { for (let i = n - 2; i >= 0; i--) { const z = at(i); if (z != null && ahead(z)) return z; } }
      return null;
    }
    // a maximum (minimum): higher (lower) than what comes before, not lower (higher) than what comes after;
    // a flat top counts once, at its first sample
    const s = target === 'max' ? 1 : -1, is = (i) => { if (i <= 0 || i >= n - 1) return false; let k = i + 1; while (k < n - 1 && Y[k] === Y[i]) k++; return s * (Y[i] - Y[i - 1]) > 0 && s * (Y[i] - Y[k]) > 0; };
    if (dir > 0) { for (let i = 1; i < n - 1; i++) if (is(i) && ahead(T[i])) return T[i]; } else { for (let i = n - 2; i >= 1; i--) if (is(i) && ahead(T[i])) return T[i]; }
    return null;
  };
  /** Where the tabs A and B stand (pixels in the frame of the plot). Same rules as unditas. */
  cur.handleLayout = ({ left, right, top, bottom, a, b, dotA, dotB, size }) => {
    if (![left, right, bottom].every(isFinite) || right <= left) return [];
    const half = size / 2;
    const place = (which, px) => (!isFinite(px) ? null : px < left ? { which, x: left + half + EDGE_INSET, side: 'left' } : px > right ? { which, x: right - half - EDGE_INSET, side: 'right' } : { which, x: px, side: null });
    const hs = [place('a', a), place('b', b)].filter(Boolean), row = bottom - half - ROW_GAP, dots = { a: dotA, b: dotB };
    for (const h of hs) { h.y = row; const dot = h.side ? NaN : dots[h.which]; if (isFinite(dot) && Math.abs(dot - row) < half + DOT_R) h.y = Math.max(top + half, dot - DOT_R - ROW_GAP - half); }
    if (hs.length === 2 && Math.abs(hs[0].x - hs[1].x) < size + ROW_GAP && Math.abs(hs[0].y - hs[1].y) < size + ROW_GAP) hs[1].y = Math.max(top + half, Math.min(hs[1].y, hs[0].y) - size - ROW_GAP);
    return hs;
  };
  if (typeof document === 'undefined') return;                 // (the functions above are tested without a page)

  // ---------------------------------------------------------------- state
  const sigOf = (cx, which) => { const k = which === 'a' ? C.ka : C.kb; return cx.list.find((q) => q.key === k) || null; };
  const kxOf = (cx) => cx.kx || 1, clampX = (cx, x) => Math.max(0, Math.min(cx.te * kxOf(cx), x));
  /** Brings the state in line with what is plotted: curves that still exist, instants inside the simulation. */
  function settle(cx) {
    if (!cx.list.length) return false;
    if (C.kx !== kxOf(cx) || C.km !== !!cx.km) { C.kx = kxOf(cx); C.km = !!cx.km; C.a = C.b = null; }        // (the axis changed between t and k: the cursors start again)
    if (!sigOf(cx, 'a')) C.ka = cx.list[0].key;
    if (!sigOf(cx, 'b')) C.kb = C.ka;
    const g = cx.groups[0], xa = g && g.gd._fullLayout && g.gd._fullLayout.xaxis, r = xa && xa.range ? [Math.max(0, +xa.range[0]), Math.min(cx.te * kxOf(cx), +xa.range[1])] : [0, cx.te * kxOf(cx)];
    const span = r[1] > r[0] ? r : [0, cx.te * kxOf(cx)];
    if (!Number.isFinite(C.a)) C.a = span[0] + 0.25 * (span[1] - span[0]);
    if (!Number.isFinite(C.b)) C.b = span[0] + 0.75 * (span[1] - span[0]);
    C.a = clampX(cx, C.a); C.b = clampX(cx, C.b);
    return true;
  }
  cur.toggle = (on) => { C.on = on == null ? !C.on : !!on; if (!C.on) drag = null; if (BQ.plots) BQ.plots.render(true); };
  cur.reset = () => { C.a = C.b = null; };

  // ---------------------------------------------------------------- overlay on each plot
  const frameOf = (gd) => { const fl = gd._fullLayout, xa = fl && fl.xaxis, ya = fl && fl.yaxis; return xa && ya && isFinite(xa._offset) ? { xa, ya, left: xa._offset, right: xa._offset + xa._length, top: ya._offset, bottom: ya._offset + ya._length } : null; };
  const pxOf = (f, x) => f.left + f.xa.d2p(x), xOf = (f, px) => f.xa.p2d(px - f.left);
  function drawOverlay(cx, g) {
    let ov = g.cell.querySelector('.curov');
    const f = C.on ? frameOf(g.gd) : null;
    if (!f) { if (ov) ov.hidden = true; g.gd._bqHandles = []; return; }
    if (!ov) { ov = document.createElement('div'); ov.className = 'curov'; g.cell.appendChild(ov); }
    const sa = sigOf(cx, 'a'), sb = sigOf(cx, 'b'), same = sa && sb && sa.key === sb.key;
    const items = [{ k: 'a', s: sa, x: C.a }, { k: 'b', s: sb, x: C.b }], parts = [], dots = [], pix = {}, dotY = {};
    for (const it of items) {
      if (!it.s || !isFinite(it.x)) continue;
      const px = pxOf(f, it.x); pix[it.k] = px;
      if (px < f.left - 0.5 || px > f.right + 0.5) continue;
      parts.push(`<div class="curln curln-${it.k}${it.k === 'b' && same ? ' dash' : ''}" style="left:${px.toFixed(1)}px;top:${f.top.toFixed(1)}px;height:${Math.max(0, f.bottom - f.top).toFixed(1)}px;border-left-color:${it.s.color}"></div>`);
      if (g.sigs.some((q) => q.key === it.s.key) && !(cx.hid && cx.hid.has(it.s.key))) {
        const y = f.top + f.ya.d2p(cur.valueAt(cx.res.t, cx.res.Y[it.s.idx], it.x / kxOf(cx)));
        if (isFinite(y) && y >= f.top - 0.5 && y <= f.bottom + 0.5) { dotY[it.k] = y; dots.push(`<div class="curdot curdot-${it.k}" style="left:${px.toFixed(1)}px;top:${y.toFixed(1)}px;background:${it.s.color}"></div>`); }
      }
    }
    const size = tabSize(), hs = cur.handleLayout({ left: f.left, right: f.right, top: f.top, bottom: f.bottom, a: pix.a, b: pix.b, dotA: dotY.a, dotB: dotY.b, size });
    g.gd._bqHandles = hs;
    for (const h of hs) {
      const it = items.find((q) => q.k === h.which), L = h.which.toUpperCase(), lab = h.side === 'left' ? '‹' + L : h.side === 'right' ? L + '›' : L;
      parts.push(`<div class="curtab curtab-${h.which}${h.side ? ' edge' : ''}" data-cursor="${h.which}" style="left:${h.x.toFixed(1)}px;top:${h.y.toFixed(1)}px;width:${size}px;height:${size}px;background:${it.s.color}">${lab}</div>`);
    }
    ov.innerHTML = parts.join('') + dots.join('');
    ov.hidden = false;
  }

  // ---------------------------------------------------------------- the box with the reading
  const unitOf = (s) => (s && s.unit ? ' ' + esc(s.unit) : '');
  const num = (v) => (v === Infinity ? '∞' : v === -Infinity ? '−∞' : isFinite(v) ? esc(BQ.fmt(v, 5)).replace('-', '−') : '—');
  function reading(cx) {
    const sa = sigOf(cx, 'a'), sb = sigOf(cx, 'b'), T = cx.res.t;
    const kx = kxOf(cx), ya = sa ? cur.valueAt(T, cx.res.Y[sa.idx], C.a / kx) : NaN, yb = sb ? cur.valueAt(T, cx.res.Y[sb.idx], C.b / kx) : NaN;
    const dt = C.b - C.a, dy = yb - ya, sameUnit = !!sa && !!sb && (sa.unit || '') === (sb.unit || '');
    return { sa, sb, ya, yb, dt, dy, sameUnit, k: !!cx.km, slope: dt !== 0 ? dy / dt : NaN, inv: dt !== 0 ? 1 / Math.abs(dt) : Infinity };
  }
  function fillValues(cx) {
    const box = document.getElementById('curBox'); if (!box) return;
    const r = reading(cx), D = BQ.draw, nm = (s) => (s ? D.nameHTML(s.name) : 'y');
    const row = (s, x, y) => `<span>${r.k ? 'k = ' + num(x) : 't = ' + num(x) + ' s'}</span><span>${nm(s)} = ${num(y)}${unitOf(s)}</span>`;
    const du = r.sameUnit ? unitOf(r.sa) : '', su = r.sameUnit ? ' ' + esc((r.sa.unit || '') + '/s') : '';
    // on the axis of sample numbers: the gap in samples and the change of value; no slope nor frequency
    if (r.k) { const put2 = (id, h) => { const el = box.querySelector('#' + id); if (el) el.innerHTML = h; }; put2('curVa', row(r.sa, C.a, r.ya)); put2('curVb', row(r.sb, C.b, r.yb)); put2('curVd', `<span><b>Δk</b> = ${num(r.dt)}</span><span><b>Δy</b> = ${num(r.dy)}${du}</span>`); return; }
    const put = (id, h) => { const el = box.querySelector('#' + id); if (el) el.innerHTML = h; };
    put('curVa', row(r.sa, C.a, r.ya)); put('curVb', row(r.sb, C.b, r.yb));
    put('curVd', `<span><b>Δt</b> = ${num(r.dt)} s</span><span><b>Δy</b> = ${num(r.dy)}${du}</span><span><b>Δy/Δt</b> = ${num(r.slope)}${su}</span><span><b>1/Δt</b> = ${num(r.inv)} Hz</span>`);
  }
  cur.readingText = () => {
    const cx = ctx(); if (!cx || !settle(cx)) return '';
    const r = reading(cx), f = (v) => (isFinite(v) ? BQ.fmt(v, 6) : String(v)), u = (s) => (s && s.unit ? ' ' + s.unit : ''), n = (s) => (s ? s.name : 'y');
    if (r.k) return [`A\tk = ${f(C.a)}\t${n(r.sa)} = ${f(r.ya)}${u(r.sa)}`, `B\tk = ${f(C.b)}\t${n(r.sb)} = ${f(r.yb)}${u(r.sb)}`, `Δk = ${f(r.dt)}`, `Δy = ${f(r.dy)}${r.sameUnit ? u(r.sa) : ''}`].join('\n');
    return [`A\tt = ${f(C.a)} s\t${n(r.sa)} = ${f(r.ya)}${u(r.sa)}`, `B\tt = ${f(C.b)} s\t${n(r.sb)} = ${f(r.yb)}${u(r.sb)}`,
      `Δt = ${f(r.dt)} s`, `Δy = ${f(r.dy)}${r.sameUnit ? u(r.sa) : ''}`, `Δy/Δt = ${f(r.slope)}${r.sameUnit ? ' ' + (r.sa.unit || '') + '/s' : ''}`, `1/Δt = ${f(r.inv)} Hz`].join('\n');
  };
  function drawBox(cx) {
    const box = document.getElementById('curBox'); if (!box) return;
    const show = C.on && !!cx;
    box.hidden = !show;
    if (!show) return;
    const D = BQ.draw, text = (q) => D.dispName(q.name) + (q.unit ? ' [' + q.unit + ']' : '');
    const sig = [BQ.lang, C.ka, C.kb, C.step, coarse() ? 'c' : 'm', cx.list.map((q) => q.key + q.color + text(q)).join('|')].join('\u0001');
    if (box.dataset.sig !== sig) {
      box.dataset.sig = sig;
      const opts = (k) => cx.list.map((q) => `<option value="${esc(q.key)}"${q.key === k ? ' selected' : ''}>${esc(text(q))}</option>`).join('');
      const line = (w, k) => { const s = cx.list.find((q) => q.key === k), L = w.toUpperCase(); return `<div class="currow"><b class="curl" style="background:${s ? s.color : 'var(--muted)'}">${L}</b><select data-cursig="${w}" aria-label="${esc(t('cur_sig', L))}">${opts(k)}</select><button class="curstep" data-curstep="${w}:-1" title="${esc(t('cur_prev', L))}" aria-label="${esc(t('cur_prev', L))}">‹</button><button class="curstep" data-curstep="${w}:1" title="${esc(t('cur_next', L))}" aria-label="${esc(t('cur_next', L))}">›</button><div class="curv" id="curV${w}"></div></div>`; };
      box.innerHTML = `<div class="curhead"><b>${esc(t('cur_btn'))}</b><div class="curtg"><span>${esc(t('cur_step'))}</span><div class="seg sm">${TARGETS.map((k) => `<button data-curtarget="${k}" class="${C.step === k ? 'on' : ''}">${esc(t('cur_t_' + k))}</button>`).join('')}</div></div><button class="curcopy" data-curact="copy" title="${esc(t('cur_copy'))}" aria-label="${esc(t('cur_copy'))}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 5.5V5A1.5 1.5 0 0 0 14 3.5H6A1.5 1.5 0 0 0 4.5 5v8A1.5 1.5 0 0 0 6 14.5h.5"/></svg></button><button class="curx" data-curact="close" title="${esc(t('cur_close'))}" aria-label="${esc(t('cur_close'))}">${BQ.X}</button></div>`
        + line('a', C.ka) + line('b', C.kb)
        + `<div class="curd" id="curVd"></div><p class="curhint">${esc(t(coarse() ? 'cur_hint_touch' : 'cur_hint_mouse'))}</p>`;
    }
    fillValues(cx);
  }

  /** Draws the lines, the tabs and the reading. Called by the plots module after each drawing of the time plots. */
  cur.sync = () => {
    const cx = ctx(), ok = C.on && !!cx && settle(cx);
    for (const cell of document.querySelectorAll('#pvTime .cell')) { const ov = cell.querySelector('.curov'); if (ov && (!ok || !cx.groups.some((g) => g.cell === cell))) ov.hidden = true; }
    if (ok) for (const g of cx.groups) { attach(g.gd); drawOverlay(cx, g); }
    drawBox(ok ? cx : null);
    const btn = document.getElementById('curBtn'); if (btn) btn.classList.toggle('on', C.on);
  };
  const refresh = () => { const cx = ctx(); if (!C.on || !cx || !settle(cx)) return; for (const g of cx.groups) drawOverlay(cx, g); fillValues(cx); };

  // ---------------------------------------------------------------- grabbing and dragging
  let drag = null, holdTimer = 0;
  const pt = (e) => (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
  function hit(gd, e, reach) {
    const cx = ctx(), f = C.on && cx ? frameOf(gd) : null; if (!f) return null;
    const p = pt(e), r = gd.getBoundingClientRect(), x = p.clientX - r.left, y = p.clientY - r.top;
    let best = null, bd = Infinity;
    for (const h of gd._bqHandles || []) { const dx = Math.abs(x - h.x), dy = Math.abs(y - h.y), R = tabReach(); if (dx <= R && dy <= R && Math.hypot(dx, dy) < bd) { best = h; bd = Math.hypot(dx, dy); } }
    if (best) return { which: best.which, side: best.side, x };
    if (y < f.top || y > f.bottom || x < f.left - reach || x > f.right + reach) return null;
    const da = Math.abs(x - pxOf(f, C.a)), db = Math.abs(x - pxOf(f, C.b));
    return Math.min(da, db) > reach ? null : { which: da <= db ? 'a' : 'b', side: null, x };
  }
  /** Said to the shared plot module: this pointer or touch is on a cursor, no gesture of the plot acts on it. */
  cur.claim = (gd, e) => !!drag || !!hit(gd, e, e.pointerType === 'touch' || e.touches ? TOUCH_GRAB : GRAB);
  function begin(gd, e, h, pair) {
    const cx = ctx(), f = frameOf(gd), p = pt(e), x = xOf(f, p.clientX - gd.getBoundingClientRect().left);
    if (h.side && isFinite(x)) C[h.which] = clampX(cx, x);        // a tab waiting at an edge: the cursor comes to the pointer
    drag = { gd, which: h.which, pair: !!pair, x0: x, a0: C.a, b0: C.b };
    document.body.classList.add('cur-dragging');
    refresh();
  }
  function move(e) {
    if (!drag) return;
    const cx = ctx(), f = cx && frameOf(drag.gd); if (!f) return;
    const x = xOf(f, pt(e).clientX - drag.gd.getBoundingClientRect().left); if (!isFinite(x)) return;
    drag.x = x;
    if (drag.pair) { let d = x - drag.x0; d = Math.max(-Math.min(drag.a0, drag.b0), Math.min(cx.te * kxOf(cx) - Math.max(drag.a0, drag.b0), d)); C.a = drag.a0 + d; C.b = drag.b0 + d; }
    else C[drag.which] = clampX(cx, x);
    refresh();
  }
  function end() { clearTimeout(holdTimer); holdTimer = 0; if (!drag) return; drag = null; document.body.classList.remove('cur-dragging', 'cur-pair'); refresh(); }
  function attach(gd) {
    if (gd._bqCur) return; gd._bqCur = true;
    if (gd.on) gd.on('plotly_afterplot', () => { if (C.on) refresh(); });
    gd.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const h = hit(gd, e, GRAB); if (!h) return;
      begin(gd, e, h, e.ctrlKey || e.metaKey);
      e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }, true);
    gd.addEventListener('mousemove', (e) => { if (!drag) gd.classList.toggle('cur-near', !!hit(gd, e, GRAB)); }, true);
    gd.addEventListener('mouseleave', () => gd.classList.remove('cur-near'));
    gd.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      const h = hit(gd, e, TOUCH_GRAB); if (!h) return;
      begin(gd, e, h, false);
      clearTimeout(holdTimer);
      const p0 = { x: pt(e).clientX, y: pt(e).clientY }; drag.p0 = p0;
      // held still on a cursor: the two move together, which is what Ctrl + drag does for a mouse
      holdTimer = setTimeout(() => { holdTimer = 0; if (!drag || drag.pair) return; drag.pair = true; drag.x0 = isFinite(drag.x) ? drag.x : drag.x0; drag.a0 = C.a; drag.b0 = C.b; document.body.classList.add('cur-pair'); try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) { /* no vibrator */ } }, PAIR_HOLD_MS);
      e.preventDefault(); e.stopPropagation();
    }, { capture: true, passive: false });
  }
  document.addEventListener('mousemove', (e) => { if (drag && !e.touches) move(e); }, true);
  document.addEventListener('mouseup', end, true);
  document.addEventListener('touchmove', (e) => {
    if (!drag) return;
    const p = pt(e);
    if (holdTimer && drag.p0 && Math.hypot(p.clientX - drag.p0.x, p.clientY - drag.p0.y) > 8) { clearTimeout(holdTimer); holdTimer = 0; }
    move(e); e.preventDefault();
  }, { capture: true, passive: false });
  document.addEventListener('touchend', end, true);
  document.addEventListener('touchcancel', end, true);
  root.addEventListener('blur', end);

  // ---------------------------------------------------------------- the controls of the box
  function step(which, dir) {
    const cx = ctx(); if (!cx || !settle(cx)) return false;
    const s = sigOf(cx, which); if (!s) return false;
    const xt = cur.findTarget(cx.res.t, cx.res.Y[s.idx], C[which] / kxOf(cx), C.step, dir);
    if (xt == null) return false;
    const x = xt * kxOf(cx);
    C[which] = clampX(cx, x);
    // a cursor stepped out of the view brings the view with it
    const g = cx.groups[0], f = g && frameOf(g.gd);
    if (f && f.xa.range && (C[which] < f.xa.range[0] || C[which] > f.xa.range[1]) && root.Plotly) { const w = f.xa.range[1] - f.xa.range[0], lo = Math.max(0, Math.min(cx.te * kxOf(cx) - w, C[which] - w / 2)); root.Plotly.relayout(g.gd, { 'xaxis.range': [lo, lo + w] }); }
    refresh();
    return true;
  }
  cur.step = step;
  cur.init = (host) => {
    let rep = 0, wait = 0, held = false;
    const stopRep = () => { clearTimeout(wait); clearInterval(rep); wait = rep = 0; };
    host.addEventListener('pointerdown', (e) => {
      const el = e.target.closest && e.target.closest('[data-curstep]'); if (!el) return;
      const [w, d] = el.dataset.curstep.split(':'); held = true;
      step(w, +d); stopRep();
      wait = setTimeout(() => { rep = setInterval(() => { if (!step(w, +d)) stopRep(); }, REPEAT_MS); }, HOLD_MS);
      e.preventDefault();
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) host.addEventListener(ev, stopRep);
    root.addEventListener('pointerup', stopRep);
    host.addEventListener('click', (e) => {
      let el;
      if ((el = e.target.closest('[data-curstep]'))) { if (!held) { const [w, d] = el.dataset.curstep.split(':'); step(w, +d); } held = false; return; }   // (keyboard: no pointerdown came before)
      if ((el = e.target.closest('[data-curtarget]'))) { C.step = el.dataset.curtarget; cur.sync(); return; }
      if ((el = e.target.closest('[data-curact]'))) {
        if (el.dataset.curact === 'close') cur.toggle(false);
        else if (el.dataset.curact === 'copy') { const txt = cur.readingText(), done = () => { el.classList.add('ok'); setTimeout(() => el.classList.remove('ok'), 1200); }; try { navigator.clipboard.writeText(txt).then(done, () => {}); } catch (err) { /* no clipboard */ } }
        return;
      }
      if (e.target.closest('#curBtn')) cur.toggle();
    });
    host.addEventListener('change', (e) => { const el = e.target; if (el.dataset && el.dataset.cursig) { C['k' + el.dataset.cursig] = el.value; cur.sync(); } });
  };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.BQ.cursors;
