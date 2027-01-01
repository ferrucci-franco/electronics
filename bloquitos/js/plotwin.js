/* Bloquitos — the plots in a window of their own, for a second screen (asked by Franco, 1/1/2027).
 *
 * plots.html opens from the bar of the plots and runs its own copy of js/plots.js, js/cursors.js and Plotly, in its own
 * document; everything else (the diagram, its simulation, its history) is the one of this page, which it reads through
 * `opener` (js/plotpage.js). There is one model, so nothing has to be kept in step.
 *
 * While that window is there, BQ.plots and BQ.cursors ARE those of that window: whoever calls BQ.plots.render() or
 * BQ.plots.setT() reaches it without knowing. When it goes, by whatever way (« bring back », its cross, a reload), the
 * ones of this page take their place again. The zoom, the cursors and the added trajectories go along both ways. */
(function (root) {
  'use strict';
  const BQ = root.BQ, W = BQ.plotwin = { ready: false }, $ = (s) => document.querySelector(s), t = (...a) => BQ.t(...a);
  const own = { plots: BQ.plots, cursors: BQ.cursors }, KEY = 'bq.plotwin';
  let win = null, watch = 0;

  W.on = () => !!win;
  /** Something of the page of the plots, null when they are here */
  W.el = (sel) => (win ? win.document.querySelector(sel) : null);
  /** Is the one who works over there? */
  W.active = () => { try { return !!win && win.document.hasFocus(); } catch (e) { return false; } };
  W.say = (msg) => win.BQ_PAGE.toast(msg);
  W.focus = () => { if (win) win.focus(); };
  W.sync = () => { $('#outBar').hidden = !win; if (win) win.BQ_PAGE.sync(); };

  /** A name for this tab, kept through a reload: the window already open is found again, not doubled. */
  function name() {
    let n = ''; try { n = sessionStorage.getItem(KEY) || ''; } catch (e) { /* none */ }
    if (!n) { n = 'bq-plots-' + Math.random().toString(36).slice(2); try { sessionStorage.setItem(KEY, n); } catch (e) { /* none */ } }
    return n;
  }
  /** Where it was the last time; else a good part of the screen. */
  function place() {
    let p = null; try { p = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* none */ }
    const s = root.screen, w = Math.min(1200, Math.round(s.availWidth * 0.7)), h = Math.round(s.availHeight * 0.75), L = s.availLeft || 0, T = s.availTop || 0;
    if (!p || ![p.x, p.y, p.w, p.h].every(Number.isFinite) || p.w < 300 || p.h < 200) p = { x: L + s.availWidth - w - 20, y: T + 60, w, h };
    return `popup=yes,width=${p.w},height=${p.h},left=${p.x},top=${p.y}`;
  }
  W.open = () => {
    if (win) { win.focus(); return; }
    // (a page opened as a file cannot read the one that opened it)
    if (location.protocol === 'file:') { BQ.app.toast(t('pw_file')); return; }
    const v = document.documentElement.dataset.build, w = root.open('plots.html' + (v ? '?v=' + v : ''), name(), place());
    if (!w) BQ.app.toast(t('pw_blocked')); else w.focus();
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  function give(to, st) { BQ.plots = to.plots; BQ.cursors = to.cursors; to.plots.take(st.plots); Object.assign(to.cursors.state, st.cur); }
  const state = (of) => clone({ plots: of.plots.handover(), cur: of.cursors.state });
  function relay() {
    const A = BQ.app;
    A.refresh(); A.simUI(); BQ.editor.resize(); BQ.plots.refreshTexts(); BQ.plots.resize(); BQ.editor.fit();
  }
  /** The window is there and its plots are ready (js/plotpage.js) */
  W.attach = (w) => {
    if (win === w) return;
    if (win) W.detach(win);
    const S = BQ.app.S;
    own.plots.stop();
    const st = state(own);
    win = w; give(w.BQ, st);
    if (S.lay.dock === 'max') S.lay.dock = S.lay.last || 'bottom';
    if (S.tab === 'plots') S.tab = 'bloc';
    clearInterval(watch); watch = setInterval(() => { if (win && win.closed) W.detach(win); }, 500);
    relay();
  };
  /** It goes: the plots are back here */
  W.detach = (w) => {
    if (!win || win !== w) return;
    const S = BQ.app.S;
    let st = null;
    try { w.BQ.plots.stop(); st = state(w.BQ); } catch (e) { S.playing = false; }
    try { const p = { x: w.screenX, y: w.screenY, w: w.innerWidth, h: w.innerHeight }; if (!w.document.fullscreenElement && p.w > 0) localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* not kept */ }
    clearInterval(watch); win = null;
    give(own, st || { plots: null, cur: {} });
    if (S.lay.dock === 'off') S.lay.dock = S.lay.last || 'bottom';
    if (!BQ.app.wide()) { S.tab = 'plots'; if (S.sheet === 'min') S.sheet = 'half'; }
    relay();
  };
  /** « Bring back »; pos: where (a button of the header) */
  W.back = (pos) => {
    const w = win; if (!w) return;
    W.detach(w); w.close();
    if (pos) BQ.app.setDock(pos);
  };
})(window);
