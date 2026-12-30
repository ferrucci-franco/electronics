/* Cursors A and B on the curves: against time (the oscilloscope), or against a value that varies (the DC sweep).
 *
 * As in Bloquitos and unditas: each cursor is a vertical line at an instant, attached to one curve, with a dot
 * where it meets that curve and a tab at its foot, the size of a finger. A box gives the reading: t and the value
 * at each, Δt, Δy, the slope Δy/Δt and 1/Δt (on a sweep: x and the value, Δx, Δy, Δy/Δx). No line joins the two points (asked by Franco).
 *
 *  - Mouse: a line is taken to within a few pixels, or by its tab; Ctrl + drag moves the two together.
 *  - Finger: the tab, or the line. Held still for a moment, then dragged, it moves the two together. A cursor out
 *    of the plot cannot happen here (the page is always whole).
 *  - ‹ › in the box: to the next instant, maximum, minimum or zero of the curve; they go on while held.
 *
 * Elsewhere on the plot nothing changes: the pointer moves the present instant.
 *
 * DCS.cursors.make(o): o.panes() → [{ el, cv, unit, spec }], the plots against time and what was drawn in each;
 * o.data() → { span, list: [{ key, name, u, color, ts, ys }] }, whole curves (js/sweep.js); on a sweep also
 * axis: { name, unit, x0, x1, log } and ts holds the values of x, increasing. The reading of a curve
 * is worked out here without a page: node tests/cursors.test.js. */
(function (root) {
  'use strict';
  const DCS = root.DCS = root.DCS || {}, cur = DCS.cursors = {};
  const GRAB = 6, TOUCH_GRAB = 18, PAIR_HOLD_MS = 450, HOLD_MS = 420, REPEAT_MS = 70, GAP = 6, DOT = 8;
  const TARGETS = ['sample', 'max', 'min', 'zero'];

  /** The value of a curve at t: between two instants, on the segment that joins them; at a jump (two values at the
   *  same instant), the one after it. NaN where the curve does not exist (a transient not there yet). */
  cur.valueAt = (T, Y, t) => {
    const n = T.length, eps = n ? 1e-9 * Math.abs(T[n - 1] - T[0]) : 0;
    if (!n || !isFinite(t) || t < T[0] - eps || t > T[n - 1] + eps) return NaN;
    if (t >= T[n - 1]) return Y[n - 1];
    if (t < T[0]) return Y[0];
    let lo = 0, hi = n - 1;                                   // the last one with T <= t
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    const d = T[lo + 1] - T[lo];
    return d > 0 ? Y[lo] + (Y[lo + 1] - Y[lo]) * (t - T[lo]) / d : Y[lo + 1];
  };
  /** The maxima (s = 1) or the minima (s = -1) of a curve, as indices. A summit counts when the curve comes down
   *  from it by more than a ten-thousandth of its height on both sides: the wobble of the last digits of a level
   *  makes none. A flat top counts at its first instant; the two ends of the page never do. */
  cur.extrema = (Y, s) => {
    const n = Y.length, out = [];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const v = Y[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    const d = Math.max(1e-4 * (hi - lo), 1e-9 * Math.max(Math.abs(lo), Math.abs(hi)));
    if (!(hi - lo > d)) return out;
    let up = false, top = -Infinity, at = -1, low = Infinity;
    for (let i = 0; i < n; i++) {
      const v = s * Y[i];
      if (v !== v) { up = false; low = Infinity; continue; }  // (a hole in the curve: it starts again after it)
      if (!up) { if (v < low) low = v; if (v > low + d) { up = true; top = v; at = i; } }
      else if (v > top + 1e-3 * d) { top = v; at = i; }
      else if (v < top - d) { out.push(at); up = false; low = v; }
    }
    return out;
  };
  /** The instants at which a curve passes through zero. */
  cur.zeros = (T, Y) => {
    const out = [], n = T.length;
    let last = 0;                                             // the sign it had
    let hi = 0; for (let i = 0; i < n; i++) if (Math.abs(Y[i]) > hi) hi = Math.abs(Y[i]);
    const z = 1e-9 * hi;
    for (let i = 0, i0 = -1; i < n; i++) {
      const v = Y[i], g = v > z ? 1 : v < -z ? -1 : 0;
      if (v !== v) { last = 0; continue; }
      if (g && last && g !== last) out.push(i0 === i - 1 ? T[i0] + (T[i] - T[i0]) * -Y[i0] / (v - Y[i0]) : T[i0 + 1]);
      if (g) { last = g; i0 = i; }
    }
    return out;
  };
  /** The next (dir = 1) or previous (dir = -1) instant, maximum, minimum or zero from t; null when there is none. */
  cur.find = (T, Y, t, target, dir) => {
    const n = T.length, eps = 1e-7 * (Math.abs(T[n - 1] - T[0]) || 1);
    if (n < 2) return null;
    const L = target === 'sample' ? T : target === 'zero' ? cur.zeros(T, Y) : cur.extrema(Y, target === 'max' ? 1 : -1).map((i) => T[i]);
    if (dir > 0) { for (let i = 0; i < L.length; i++) if (L[i] > t + eps) return L[i]; } else for (let i = L.length - 1; i >= 0; i--) if (L[i] < t - eps) return L[i];
    return null;
  };
  /** The curves at a constant step, as a Fourier transform or a table wants them: the solver chooses its own instants,
   *  closer together where things move. The whole page is cut into 2000 steps, or more when there are more instants
   *  than that; what is not computed yet (a transient) is left out. → { t, Y } */
  cur.even = (T, Ys, span) => {
    const n = T.length;
    if (!n || !(span > 0)) return { t: [], Y: Ys.map(() => []) };
    let N = 2000; for (const m of [5000, 10000, 20000, 50000]) if (n > N) N = m;
    const t = [], Y = Ys.map(() => []), end = T[n - 1] + 1e-9 * span;
    for (let k = 0; k <= N; k++) {
      const x = span * k / N; if (x < T[0] - 1e-9 * span) continue; if (x > end) break;
      t.push(x); Ys.forEach((y, j) => Y[j].push(cur.valueAt(T, y, Math.max(T[0], x))));
    }
    return { t, Y };
  };
  /** The value of x at a part (0 to 1) of the axis, and back: seconds from the start of the page, or the value that
   *  varies on a sweep, on a linear or a logarithmic axis. */
  cur.xOf = (d, k) => { const q = d.axis; return !q ? k * d.span : q.log ? q.x0 * Math.pow(q.x1 / q.x0, k) : q.x0 + k * (q.x1 - q.x0); };
  cur.partOf = (d, x) => { const q = d.axis; return !q ? x / d.span : q.log ? Math.log(x / q.x0) / Math.log(q.x1 / q.x0) : (x - q.x0) / (q.x1 - q.x0); };
  /** Where the tabs stand (pixels of the plot): at the foot of their line, inside the plot; over the dot of the
   *  curve when they would cover it; one above the other when they are too close. */
  cur.tabs = ({ left, right, top, bottom, a, b, dotA, dotB, size }) => {
    const h = size / 2, row = bottom - h - GAP;
    const one = (which, x, dot) => {
      if (!isFinite(x)) return null;
      const y = isFinite(dot) && Math.abs(dot - row) < h + DOT ? Math.max(top + h, dot - DOT - GAP - h) : row;
      return { which, x: Math.max(left + h, Math.min(right - h, x)), y };
    };
    const hs = [one('a', a, dotA), one('b', b, dotB)].filter(Boolean);
    if (hs.length === 2 && Math.abs(hs[0].x - hs[1].x) < size + GAP && Math.abs(hs[0].y - hs[1].y) < size + GAP) hs[1].y = Math.max(top + h, Math.min(hs[0].y, hs[1].y) - size - GAP);
    return hs;
  };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined') module.exports = cur; return; }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const coarse = () => root.matchMedia('(any-pointer: coarse)').matches;

  cur.make = function (o) {
    const app = DCS.app, t = (k, v) => app.tp(k, v), U = DCS.units;
    const C = { on: false, a: 0.25, b: 0.75, ka: null, kb: null, step: 'max' };   // (a, b: parts of the page)
    const box = document.createElement('div');
    box.className = 'curbox'; box.hidden = true;
    const api = { box, state: C };
    const F = (v, u) => (isFinite(v) ? esc(U.format(v, u, { digits: 4 })) : '—');
    const sig = (d, w) => d.list.find((q) => q.key === C['k' + w]) || null;

    /** The curves still there, each cursor on one of them. */
    function settle() {
      const d = C.on ? o.data() : null;
      if (!d || !(d.span > 0) || !d.list.length) return null;
      if (!sig(d, 'a')) C.ka = d.list[0].key;
      if (!sig(d, 'b')) C.kb = C.ka;
      return d;
    }
    const taken = [];                                          // (the plots that have had cursors)
    const at = (d, w) => { const s = sig(d, w); return s ? cur.valueAt(s.ts, s.ys, cur.xOf(d, C[w])) : NaN; };
    function frame(p) {
      if (!p.spec || p.el.hidden) return null;
      const P = DCS.iv.PAD, W = p.cv.clientWidth, H = p.cv.clientHeight, w = p.spec.win;
      const f = { left: P.L, right: W - P.R, top: p.spec.tight ? DCS.iv.TIGHT_T : P.T, bottom: H - P.B };
      if (f.right <= f.left || f.bottom <= f.top) return null;
      f.x = (k) => f.left + k * (f.right - f.left);
      f.y = (v) => f.bottom - (v - w.i0) / (w.i1 - w.i0) * (f.bottom - f.top);
      return f;
    }
    /** The lines, the dots and the tabs over one plot. */
    function over(p, d) {
      let ov = p.el.querySelector('.curov');
      const f = d && frame(p);
      p.el._tabs = null;
      if (!f) { if (ov) ov.hidden = true; return; }
      if (!ov) { ov = document.createElement('div'); ov.className = 'curov'; p.el.appendChild(ov); taken.push(p.el); take(p.el); }
      const size = coarse() ? 28 : 20, same = C.ka === C.kb, dot = {}, h = [];
      for (const w of ['a', 'b']) {
        const s = sig(d, w), x = f.x(C[w]);
        h.push(`<i class="curln${w === 'b' && same ? ' dash' : ''}" style="left:${x.toFixed(1)}px;top:${f.top}px;height:${f.bottom - f.top}px;border-color:${s.color}"></i>`);
        if (s.u !== p.unit) continue;
        const y = f.y(at(d, w));
        if (isFinite(y) && y >= f.top - 1 && y <= f.bottom + 1) { dot[w] = y; h.push(`<i class="curdot" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;background:${s.color}"></i>`); }
      }
      const hs = cur.tabs({ left: f.left, right: f.right, top: f.top, bottom: f.bottom, a: f.x(C.a), b: f.x(C.b), dotA: dot.a, dotB: dot.b, size });
      for (const q of hs) h.push(`<b class="curtab" data-cursor="${q.which}" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px;width:${size}px;height:${size}px;background:${sig(d, q.which).color}">${q.which.toUpperCase()}</b>`);
      p.el._tabs = hs;
      ov.innerHTML = h.join('');
      ov.hidden = false;
    }

    /* ---- the reading ---- */
    const nm = (s) => DCS.iv.subHtml(s.name);
    function read(d) {
      const sa = sig(d, 'a'), sb = sig(d, 'b'), ta = cur.xOf(d, C.a), tb = cur.xOf(d, C.b), ya = at(d, 'a'), yb = at(d, 'b');
      return { sa, sb, ta, tb, ya, yb, dt: tb - ta, dy: yb - ya, same: sa.u === sb.u, axis: d.axis, xu: d.axis ? d.axis.unit : 's' };
    }
    const PER = { V: 'V/s', A: 'A/s', W: 'W/s' };
    function lines(r) {
      if (r.axis) {
        const L = [['Δx', F(r.dt, r.xu)]];
        if (r.same) L.push(['Δy', F(r.dy, r.sa.u)], ['Δy/Δx', F(r.dt ? r.dy / r.dt : NaN, r.sa.u + (r.xu ? '/' + r.xu : ''))]);
        return L;
      }
      const L = [['Δt', F(r.dt, 's')]];
      if (r.same) L.push(['Δy', F(r.dy, r.sa.u)], ['Δy/Δt', F(r.dt ? r.dy / r.dt : NaN, PER[r.sa.u] || '')]);
      L.push(['1/Δt', F(r.dt ? 1 / Math.abs(r.dt) : NaN, 'Hz')]);
      return L;
    }
    function values(d) {
      const r = read(d), xn = d.axis ? nm(d.axis) : '<i>t</i>', put = (c, h) => { const e = box.querySelector(c); if (e.innerHTML !== h) e.innerHTML = h; };
      put('.curva', `<span>${xn} = ${F(r.ta, r.xu)}</span><span>${nm(r.sa)} = ${F(r.ya, r.sa.u)}</span>`);
      put('.curvb', `<span>${xn} = ${F(r.tb, r.xu)}</span><span>${nm(r.sb)} = ${F(r.yb, r.sb.u)}</span>`);
      put('.curd', lines(r).map(([k, v]) => `<span><b>${k}</b> = ${v}</span>`).join(''));
    }
    api.text = () => {
      const d = settle(); if (!d) return '';
      const r = read(d), xn = d.axis ? d.axis.name.replace(/_/g, '') : 't', T = (h) => { const e = document.createElement('i'); e.innerHTML = h; return e.textContent; };
      return [`A\t${xn} = ${T(F(r.ta, r.xu))}\t${r.sa.name} = ${T(F(r.ya, r.sa.u))}`, `B\t${xn} = ${T(F(r.tb, r.xu))}\t${r.sb.name} = ${T(F(r.yb, r.sb.u))}`].concat(lines(r).map(([k, v]) => k + ' = ' + T(v))).join('\n');
    };
    function fill(d) {
      const key = [DCS.i18n.getLang(), C.ka, C.kb, C.step, coarse(), d.list.map((q) => q.key + q.color + q.name + q.u).join('|')].join('\u0001');
      if (box.dataset.key !== key) {
        box.dataset.key = key;
        const row = (w) => {
          const L = w.toUpperCase(), s = sig(d, w), st = (dir, k, c) => `<button type="button" class="curstep" data-curstep="${w}:${dir}" title="${esc(t(k, { c: L }))}" aria-label="${esc(t(k, { c: L }))}">${c}</button>`;
          return `<div class="currow"><b class="curl" style="background:${s.color}">${L}</b>${d.list.length < 2 ? '' : `<select data-cursig="${w}" aria-label="${esc(t('cur_sig', { c: L }))}">${d.list.map((q) => `<option value="${esc(q.key)}"${q === s ? ' selected' : ''}>${esc(q.name.replace(/_/g, ''))}</option>`).join('')}</select>`}${st(-1, 'cur_prev', '‹')}${st(1, 'cur_next', '›')}<div class="curv curv${w}"></div></div>`;
        };
        box.classList.toggle('one', d.list.length < 2);
        box.innerHTML = `<div class="curhead"><span>${esc(t('cur_step'))}</span><div class="seg">${TARGETS.map((k) => `<button type="button" data-curtarget="${k}" class="${C.step === k ? 'active' : ''}">${esc(t('cur_t_' + k))}</button>`).join('')}</div><button type="button" class="btn curcopy" data-curact="copy" title="${esc(t('cur_copy'))}" aria-label="${esc(t('cur_copy'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 5.5V5A1.5 1.5 0 0 0 14 3.5H6A1.5 1.5 0 0 0 4.5 5v8A1.5 1.5 0 0 0 6 14.5h.5"/></svg></button></div>`
          + row('a') + row('b') + `<div class="curd"></div><p class="curhint">${esc(t(coarse() ? 'cur_hint_touch' : 'cur_hint_mouse'))}</p>`;
      }
      values(d);
    }

    /** After each drawing of the plots. Returns whether the box has just come or gone (the room of the plots changes). */
    api.sync = () => {
      const d = settle(), was = box.hidden;
      const ps = o.panes();
      for (const e of taken) if (!ps.some((p) => p.el === e)) { e._tabs = null; e.querySelector('.curov').hidden = true; }
      for (const p of ps) over(p, d);
      box.hidden = !d;
      if (d) fill(d);
      return was !== box.hidden;
    };
    const again = () => { const d = settle(); if (!d) return; for (const p of o.panes()) over(p, d); values(d); };
    api.toggle = (on) => { C.on = on == null ? !C.on : !!on; drag = null; if (api.sync()) o.moved(); if (C.on && box.querySelector('.curhint') && !box.querySelector('.curhint').offsetHeight) app.toast(t(coarse() ? 'cur_hint_touch' : 'cur_hint_mouse'), 4500); };

    /* ---- taking a cursor and moving it ---- */
    let drag = null, hold = 0;
    const pane = (el) => o.panes().find((p) => p.el === el);
    function hit(el, e) {
      const p = C.on && pane(el), f = p && frame(p); if (!f || !el._tabs) return null;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, finger = e.pointerType !== 'mouse', R = finger ? 22 : 12;
      let best = null, bd = Infinity;
      for (const h of el._tabs) { const d = Math.hypot(x - h.x, y - h.y); if (Math.abs(x - h.x) <= R && Math.abs(y - h.y) <= R && d < bd) { best = h.which; bd = d; } }
      if (best) return best;
      if (y < f.top || y > f.bottom) return null;
      const da = Math.abs(x - f.x(C.a)), db = Math.abs(x - f.x(C.b));
      return Math.min(da, db) > (finger ? TOUCH_GRAB : GRAB) ? null : da <= db ? 'a' : 'b';
    }
    const part = (el, e) => { const f = frame(pane(el)); return f ? (e.clientX - el.getBoundingClientRect().left - f.left) / (f.right - f.left) : NaN; };
    const pair = (on) => { drag.pair = on; drag.x0 = drag.x; drag.a0 = C.a; drag.b0 = C.b; };
    function end(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      clearTimeout(hold); drag = null; document.body.classList.remove('cur-dragging', 'cur-pair');
    }
    function take(el) {
      // (on the way down, before the plot takes the pointer for the present instant)
      el.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || drag) return;
        const w = hit(el, e); if (!w) return;
        e.preventDefault(); e.stopPropagation();
        const x = part(el, e);
        drag = { id: e.pointerId, el, w, x, off: C[w] - x, px: e.clientX };
        pair(e.ctrlKey || e.metaKey);
        document.body.classList.add('cur-dragging');
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* gone already */ }
        clearTimeout(hold);
        if (e.pointerType !== 'mouse') hold = setTimeout(() => { if (!drag || drag.pair) return; pair(true); document.body.classList.add('cur-pair'); try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) { /* no vibrator */ } }, PAIR_HOLD_MS);
      }, true);
      el.addEventListener('pointermove', (e) => {
        if (!drag) { if (e.pointerType === 'mouse') el.classList.toggle('cur-near', !!hit(el, e)); return; }
        if (drag.id !== e.pointerId) return;
        e.stopPropagation();
        if (Math.abs(e.clientX - drag.px) > 8) clearTimeout(hold);
        const x = part(el, e); if (!isFinite(x)) return;
        drag.x = x;
        if (drag.pair) { const m = Math.max(-Math.min(drag.a0, drag.b0), Math.min(1 - Math.max(drag.a0, drag.b0), x - drag.x0)); C.a = drag.a0 + m; C.b = drag.b0 + m; }
        else C[drag.w] = Math.max(0, Math.min(1, x + drag.off));
        again();
      }, true);
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end, true);
    }

    /* ---- the buttons of the box ---- */
    api.step = (w, dir) => {
      const d = settle(), s = d && sig(d, w); if (!s) return false;
      const x = cur.find(s.ts, s.ys, cur.xOf(d, C[w]), C.step, dir);
      if (x == null) return false;
      C[w] = Math.max(0, Math.min(1, cur.partOf(d, x))); again();
      return true;
    };
    let wait = 0, rep = 0, held = false;
    const stop = () => { clearTimeout(wait); clearInterval(rep); };
    box.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-curstep]'); if (!b) return;
      const [w, dir] = b.dataset.curstep.split(':');
      held = true; api.step(w, +dir); stop();
      wait = setTimeout(() => { rep = setInterval(() => { if (!api.step(w, +dir)) stop(); }, REPEAT_MS); }, HOLD_MS);
      e.preventDefault();
    });
    for (const ev of ['pointerup', 'pointercancel']) root.addEventListener(ev, stop);
    box.addEventListener('pointerleave', stop);
    box.addEventListener('click', (e) => {
      let b = e.target.closest('[data-curstep]');
      if (b) { if (!held) { const [w, dir] = b.dataset.curstep.split(':'); api.step(w, +dir); } held = false; return; }   // (the keyboard: nothing pressed it before)
      if ((b = e.target.closest('[data-curtarget]'))) { C.step = b.dataset.curtarget; api.sync(); return; }
      if ((b = e.target.closest('[data-curact]'))) { const ok = () => { b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 1200); }; try { navigator.clipboard.writeText(api.text()).then(ok, () => {}); } catch (err) { /* no clipboard */ } }
    });
    box.addEventListener('change', (e) => { const w = e.target.dataset && e.target.dataset.cursig; if (w) { C['k' + w] = e.target.value; api.sync(); } });
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
