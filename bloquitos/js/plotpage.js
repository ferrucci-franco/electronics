/* Bloquitos — the page of plots.html: the plots, in a window beside the app (js/plotwin.js says how the two share them).
 * BQ is here the one of the app, seen through the page that opened this one, with the plots and the cursors of this page
 * laid over it (plots.html, its first script). */
(function (root) {
  'use strict';
  const BQ = root.BQ, op = root.opener, $ = (s) => document.querySelector(s);
  const bye = () => root.close();
  if (root.BQ_LONE) {                                          // (opened by itself, or the app is still loading)
    $('#lone').hidden = false;
    if (op) setInterval(() => { try { if (op.closed) bye(); else if (op.BQ && op.BQ.plotwin && op.BQ.plotwin.ready) location.reload(); } catch (e) { bye(); } }, 500);
    return;
  }
  const home = Object.getPrototypeOf(BQ), A = BQ.app, t = (...a) => BQ.t(...a), html = document.documentElement, H = op.document.documentElement;
  // the app runs an older version than the one just published: these files may not fit it. It is told to reload
  if (html.dataset.build && H.dataset.build && html.dataset.build !== H.dataset.build) { home.update.show(html.dataset.build); op.focus(); bye(); return; }

  const look = () => { for (const c of ['dark', 'light', 'gray', 'sepia']) html.classList.toggle(c, H.classList.contains(c)); html.lang = H.lang; };
  look(); new MutationObserver(look).observe(H, { attributes: true, attributeFilter: ['class', 'lang'] });
  BQ.plots.init();
  const fs = root.AppFullscreen.install({ button: $('#fsBtn'), texts: () => ({ fullscreen: t('fullscreen') + ' (F)', exitFullscreen: t('exit_fullscreen') + ' (F)', exitPill: t('exit_pill') }) });
  let lang = '';
  root.BQ_PAGE = {
    /** The texts of the frame, and the name of the diagram */
    sync() {
      const n = A.S.root.name;
      document.title = t('tab_plots') + (n ? ' · ' + n : '') + ' — Bloquitos';
      document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
      document.querySelectorAll('[data-tt]').forEach((e) => { e.title = t(e.dataset.tt); });
      if (lang !== BQ.lang) { lang = BQ.lang; fs.refresh(); }
    },
  };

  const menu = $('#menu'), close = () => { menu.hidden = true; };
  let toastT = 0;
  root.BQ_PAGE.toast = (msg) => { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); };
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-plotwin]')) { home.plotwin.back(); return; }
    const a = e.target.closest('#simBar [data-act]');
    if (a) { A.action(a.dataset.act, a); return; }
    if (!e.target.closest('#menu')) close();
  });
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), f = e.target.closest && e.target.closest('input:not([type=checkbox]):not([type=range]), textarea, select');
    if (mod && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) A.redo(); else A.undo(); return; }
    if (e.key === 'Escape') { if (!menu.hidden) close(); else if (f) f.blur(); return; }
    if (k === 'f' && !mod && !e.altKey && !e.shiftKey && !f) { e.preventDefault(); if (!e.repeat) $('#fsBtn').click(); }
  }, true);
  document.addEventListener('beforeinput', (e) => { if (e.inputType === 'historyUndo') { e.preventDefault(); A.undo(); } else if (e.inputType === 'historyRedo') { e.preventDefault(); A.redo(); } }, true);
  document.addEventListener('contextmenu', (e) => { if (!(e.target.closest && e.target.closest('input[type=text]'))) e.preventDefault(); });
  root.addEventListener('resize', () => BQ.plots.resize());

  // this window goes, or is reloaded: the plots are back in the app
  root.addEventListener('pagehide', () => { try { home.plotwin.detach(root); } catch (e) { /* the app went first */ } });
  // the app closed: this window too. The app reloaded: this window joins the new page
  let lost = 0;
  setInterval(() => {
    try {
      if (op.closed) { bye(); return; }
      const b = op.BQ;
      if (b === home) return;
      if (b && b.plotwin && b.plotwin.ready) { const v = op.document.documentElement.dataset.build; location.replace('plots.html' + (v ? '?v=' + v : '')); } else if (++lost > 60) bye();
    } catch (e) { bye(); }                                     // (the app's tab went to another site)
  }, 500);
  home.plotwin.attach(root);
})(window);
