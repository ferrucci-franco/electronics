/* A vertical scrollbar drawn by the app, for whatever scrolls up and down.
 *
 * The browser's own is a hairline on Windows 11, and in Firefox it is not there at all until the content moves,
 * then fades away: one cannot tell that there is more below (Franco, 30/12/2026: « la barra de scroll vertical es
 * imperceptible … además la barra de scroll no debe desaparecer »). This one is wide, has contrast, and stays for
 * as long as there is something out of sight. Its thumb is dragged; a press beside it brings the content there.
 *
 * DCS.sbar.watch(selectors): every element that matches, now or later, gets its bar (looked for again when the
 * page changes). The bar is a child of the parent of what scrolls, laid over its right edge: css/style.css hides
 * the browser's bar (.own-v) and leaves the room (.has-v). */
(function (root) {
  'use strict';
  const DCS = root.DCS = root.DCS || {};
  if (typeof document === 'undefined') return;
  const bars = new Map();
  let sel = '', raf = 0;

  function attach(sc) {
    if (bars.has(sc) || !sc.parentNode) return;
    const bar = document.createElement('div'), th = document.createElement('i');
    bar.className = 'sbar v'; bar.hidden = true; bar.appendChild(th);
    sc.classList.add('own-v');
    const o = { sc, bar, th, g: null };
    const to = (y) => {
      const r = bar.getBoundingClientRect();
      sc.scrollTop = (sc.scrollHeight - sc.clientHeight) * Math.max(0, Math.min(1, (y - r.top - o.g.off) / Math.max(1, r.height - th.offsetHeight)));
    };
    bar.addEventListener('pointerdown', (e) => {
      const r = th.getBoundingClientRect(), on = e.clientY >= r.top && e.clientY <= r.bottom;
      o.g = { id: e.pointerId, off: on ? e.clientY - r.top : r.height / 2 };
      try { bar.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is gone */ }
      bar.classList.add('drag'); e.preventDefault(); e.stopPropagation(); if (!on) to(e.clientY);
    });
    bar.addEventListener('pointermove', (e) => { if (o.g && o.g.id === e.pointerId) to(e.clientY); });
    const end = (e) => { if (o.g && o.g.id === e.pointerId) { o.g = null; bar.classList.remove('drag'); } };
    bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
    sc.addEventListener('scroll', () => sync(o), { passive: true });
    if (root.ResizeObserver) { o.ro = new ResizeObserver(later); o.ro.observe(sc); }
    bars.set(sc, o);
  }

  function sync(o) {
    const sc = o.sc, bar = o.bar, host = sc.parentNode;
    if (!host || !sc.isConnected) { bar.remove(); if (o.ro) o.ro.disconnect(); bars.delete(sc); return; }
    const over = sc.scrollHeight - sc.clientHeight, on = over > 1 && sc.clientHeight > 40 && !!sc.offsetParent && /auto|scroll/.test(getComputedStyle(sc).overflowY);
    if (bar.hidden !== !on) bar.hidden = !on;
    sc.classList.toggle('has-v', on);
    if (!on) return;
    if (bar.parentNode !== host) { if (getComputedStyle(host).position === 'static') host.classList.add('sbar-host'); host.appendChild(bar); }
    // (over the right edge of what scrolls, wherever that is in its parent)
    const a = sc.getBoundingClientRect(), b = host.getBoundingClientRect();
    const top = a.top - b.top - host.clientTop + host.scrollTop + 3, H = Math.max(20, sc.clientHeight - 6);
    const left = a.right - b.left - host.clientLeft + host.scrollLeft - bar.offsetWidth - 2;
    const st = bar.style, set = (k, v) => { v = Math.round(v) + 'px'; if (st[k] !== v) st[k] = v; };
    set('top', top); set('left', left); set('height', H);
    const h = Math.max(32, H * sc.clientHeight / sc.scrollHeight);
    set('height', H); o.th.style.height = Math.round(h) + 'px'; o.th.style.top = Math.round((H - h) * sc.scrollTop / over) + 'px';
  }

  function scan() {
    raf = 0;
    if (sel) for (const e of document.querySelectorAll(sel)) attach(e);
    for (const o of Array.from(bars.values())) sync(o);
  }
  function later() { if (!raf) raf = requestAnimationFrame(scan); }

  DCS.sbar = {
    watch(selectors) {
      sel = sel ? sel + ', ' + selectors : selectors;
      if (!DCS.sbar._on) {
        DCS.sbar._on = true;
        // (the page changes: a window opens, a list grows; the bars follow, once a frame at most)
        new MutationObserver((ms) => { for (const m of ms) if (!(m.target.classList && m.target.classList.contains('sbar')) && !(m.target.parentNode && m.target.parentNode.classList && m.target.parentNode.classList.contains('sbar'))) { later(); return; } })
          .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
        root.addEventListener('resize', later);
      }
      later();
    },
    sync: later,
  };
}(typeof window !== 'undefined' ? window : globalThis));
