/* The vertical scrollbars, drawn by the app (asked by Franco more than once; 31/12/2026: « impercreptible, hacerla un
 * poco mas gruesa, y mas oscura »): wide, dark, there as long as something is out of sight. Those of the browsers are
 * not: Firefox and Edge on Windows 11 draw a line of 3 px and put it away.
 *
 * Every place of SEL that scrolls gets one, whoever writes it and whenever. The bar is laid beside it (after it, in
 * the same parent), over a transparent border that takes its room (class vson, css/style.css): what is inside the
 * place is not touched. The lists that have their own (tree.js, parampick.js) are not in SEL. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {}, $ = (q) => document.querySelector(q);
  const SEL = '#menu:not(.msheet), #menu.msheet .msbody, .siglist, #pbody, #mbox, #mbox .eql, #mbox .eqs, #mbox .dlist, #mbox .dc, #mbox .dlines, #mbox .rdlist, #mbox .pp-mid, #mbox .pp-sc, #mbox .sgsc, .pview, .curbox, .q-list, .palmore, .tn-sheet .tn-b';
  const bars = new Map();                                      // the place -> its bar
  const px = (v) => v + 'px';
  function drop(el, b) { b.remove(); el.classList.remove('vson'); bars.delete(el); }
  function make(el) {
    const b = document.createElement('div'); b.className = 'vsb'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<i></i>';
    const go = (e) => { const r = b.getBoundingClientRect(), h = b.firstChild.offsetHeight, k = r.height / (b.offsetHeight || 1) || 1; el.scrollTop = ((e.clientY - r.top) / k - b._grab) / Math.max(1, b.offsetHeight - h) * (el.scrollHeight - el.clientHeight); };
    b.addEventListener('pointerdown', (e) => {
      // (a menu closes when something outside it is pressed: its bar is not outside; nor does a field lose the keyboard)
      e.preventDefault(); e.stopPropagation(); b.setPointerCapture(e.pointerId);
      const i = b.firstChild.getBoundingClientRect(), on = e.clientY >= i.top && e.clientY <= i.bottom;
      b._grab = on ? e.clientY - i.top : b.firstChild.offsetHeight / 2; b.classList.add('drag'); if (!on) go(e);
    });
    b.addEventListener('pointermove', (e) => { if (b.classList.contains('drag')) go(e); });
    for (const k of ['pointerup', 'pointercancel']) b.addEventListener(k, () => b.classList.remove('drag'));
    b.addEventListener('click', (e) => e.stopPropagation());
    b.addEventListener('wheel', (e) => { el.scrollTop += e.deltaY; }, { passive: true });
    bars.set(el, b);
    if (ro) ro.observe(el);
    return b;
  }
  function lay(el) {
    let b = bars.get(el);
    const cs = getComputedStyle(el), auto = cs.overflowY === 'auto' || cs.overflowY === 'scroll';
    if (!auto || !el.clientHeight || el.scrollHeight - el.clientHeight <= 1) { if (b) drop(el, b); return; }
    if (!b) b = make(el);
    if (el.nextSibling !== b) el.after(b);
    el.classList.add('vson');
    const fixed = cs.position === 'fixed', r = fixed ? el.getBoundingClientRect() : null, W = b.offsetWidth;
    const x = fixed ? r.left : el.offsetLeft, y = fixed ? r.top : el.offsetTop, rad = parseFloat(cs.borderTopRightRadius) || 0, radB = parseFloat(cs.borderBottomRightRadius) || 0;
    const t = Math.max(parseFloat(cs.borderTopWidth) || 0, rad * 0.6), m = Math.max(parseFloat(cs.borderBottomWidth) || 0, radB * 0.6), H = el.offsetHeight - t - m;
    b.style.position = fixed ? 'fixed' : 'absolute'; b.style.zIndex = cs.zIndex;
    b.style.left = px(x + el.offsetWidth - W - (rad ? 1 : 0)); b.style.top = px(y + t); b.style.height = px(H);
    thumb(el, b, H);
  }
  function thumb(el, b, H) {
    H = H || b.offsetHeight;
    const over = el.scrollHeight - el.clientHeight, h = Math.min(H, Math.max(32, H * el.clientHeight / el.scrollHeight)), i = b.firstChild;
    i.style.height = px(h); i.style.top = px(over > 0 ? (H - h) * Math.min(1, el.scrollTop / over) : 0);
  }
  let due = 0;
  function sync() {
    due = 0;
    for (const [el, b] of [...bars]) if (!el.isConnected || !el.matches(SEL)) drop(el, b);
    document.querySelectorAll(SEL).forEach(lay);
  }
  const soon = () => { if (!due) due = requestAnimationFrame(sync); };
  const ro = root.ResizeObserver ? new ResizeObserver(soon) : null;
  BQ.vbar = { sync, of: (el) => bars.get(el) || null };
  root.addEventListener('DOMContentLoaded', () => {
    const own = (n) => n.nodeType === 1 && n.classList.contains('vsb');
    const mo = new MutationObserver((L) => { if (L.some((q) => !(q.target.nodeType === 1 && q.target.closest('.vsb')) && !(q.type === 'childList' && [...q.addedNodes, ...q.removedNodes].every(own)))) soon(); });
    // (the diagram is not watched: nothing scrolls in it, and it is drawn again at each step of the animation)
    for (const q of ['#menu', '#panel', '#modal']) if ($(q)) mo.observe($(q), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'open'] });
    mo.observe(document.body, { childList: true });
    document.addEventListener('scroll', (e) => { const b = bars.get(e.target); if (b) thumb(e.target, b); else if (e.target.matches && e.target.matches(SEL)) soon(); }, true);
    root.addEventListener('resize', soon);
    document.addEventListener('click', soon, true); document.addEventListener('input', soon, true);
    soon();
  });
})(window);
