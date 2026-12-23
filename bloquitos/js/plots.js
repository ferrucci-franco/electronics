/* The curves (cahier §7): Temps (one plot per unit, same time axis), Plan de phase (trajectory, vector
 * field when the system has two states, moving point) and Mesures / Balayage (overshoot, settling time…
 * measured on the curves and compared with the second-order formulas; against the swept parameter when a
 * sweep is on). Below them, the player: ⟲ ▶ and the instant shown in the diagram.
 * Plot behaviour (mouse, trackpad, fingers, Fit buttons, legend) comes from plot-interactions.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ, D = BQ.draw, esc = D.esc, t = (...a) => BQ.t(...a);
  const app = () => BQ.app, S = () => BQ.app.S, $ = (s) => document.querySelector(s);
  const plots = BQ.plots = {};
  const CFG = { displaylogo: false, displayModeBar: false, responsive: true, scrollZoom: false, doubleClick: false, showTips: false };   // showTips: no « Double-click to zoom back out » notice
  const COL = { light: ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#be185d', '#4d7c0f'], dark: ['#6ea8fe', '#ff8a80', '#4ade80', '#fbbf24', '#b79cff', '#38d6ee', '#f783ac', '#b5e853'] };
  const METRICS = ['overshoot', 'tr5', 'final', 'Tp', 'max'];
  const SPEEDS = [0.25, 0.5, 1, 2, 4];
  let host, gT = [], gP, gS, gM, piT, piP, piS, piM, raf = 0, drawn = { tab: null }, extra = [], extraRun = null, extraRes = [], lastTick = 0, playT0 = 0, lastSize = '';

  const theme = () => { const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim(); return { paper: v('--card') || '#fff', grid: v('--grid') || '#e6ebf3', fg: v('--fg') || '#111', muted: v('--muted') || '#667', dark: document.documentElement.classList.contains('dark') }; };
  const colors = () => COL[document.documentElement.classList.contains('dark') ? 'dark' : 'light'];
  const texts = () => ({ fitX: t('fit_x'), fitY: t('fit_y'), fitAll: t('fit_all'), legendShow: t('legend_show'), legendHide: t('legend_hide'), zoomHint: t('zoom_hint') });
  const label = (s) => D.dispName(s.name) + (s.unit ? ' [' + s.unit + ']' : '');
  const tab = () => { const s = S(); if (!['time', 'phase', 'meas'].includes(s.plotTab) || (s.plotTab === 'meas' && !s.lay.meas)) s.plotTab = 'time'; return s.plotTab; };
  const P0 = () => S().model.plots[0];

  // ---------------------------------------------------------------------------------------------------
  // Which signals
  // ---------------------------------------------------------------------------------------------------
  function autoSigs() {
    const A = app(), all = A.signals().filter((s) => !s.hidden);
    const st = all.filter((s) => { const b = A.block(s.block); return b && (b.type === 'integ' || b.type === 'ss'); });
    return (st.length ? st : all).slice(0, 6).map((s) => s.key);
  }
  /** The reader's own list of signals (possibly empty: closing every curve leaves no curve); the automatic choice otherwise. */
  const chosen = () => { const p = P0(); return !!(p.sigs && (p.sigs.length || p.manual)); };
  /** Signals of the time plot: [{ key, idx, name, unit, color }] */
  plots.sigList = () => {
    const A = app(), by = new Map(A.signals().map((s) => [s.key, s])), c = colors();
    const keys = chosen() ? P0().sigs : autoSigs();
    return keys.map((k) => by.get(k)).filter(Boolean).map((s, i) => Object.assign({}, s, { color: c[i % c.length] }));
  };
  plots.addSignal = (key) => {
    const A = app(), s = S();
    A.edit(t('act_plot'), () => {
      const cur = chosen() ? P0().sigs.slice() : autoSigs(), i = cur.indexOf(key);
      if (i >= 0) cur.splice(i, 1); else cur.push(key);
      P0().sigs = cur; P0().manual = true;
    });
    s.plotTab = 'time';
    if (A.wide()) { if (s.lay.dock === 'off') A.setDock('show'); }
    else if (s.tab !== 'plots') { s.tab = 'plots'; A.refresh(); }
  };
  function phaseSigs(run) {
    const A = app(), all = A.signals(), by = new Map(all.map((s) => [s.key, s]));
    let x = by.get(P0().px), y = by.get(P0().py);
    if (!x || !y) {
      const st = all.filter((s) => stateOf(run.sys, s) >= 0 && (s.hidden || A.block(s.block).type === 'integ'));
      // position first, speed second: the state fed by the other one goes on the x axis
      const cand = st.length >= 2 ? st.slice(0, 2).reverse() : all.filter((s) => !s.hidden).slice(0, 2);
      if (st.length >= 2) {
        const m = S().model, feeds = (a, b) => m.wires.some((w) => w.from[0] === a.block && w.to[0] === b.block);
        if (feeds(st[0], st[1])) { cand[0] = st[1]; cand[1] = st[0]; } else if (feeds(st[1], st[0])) { cand[0] = st[0]; cand[1] = st[1]; }
        if (st[0].hidden) { cand[0] = st[0]; cand[1] = st[1]; }
      }
      x = x || cand[0]; y = y || cand[1];
    }
    return { x, y, all };
  }
  function stateOf(sys, s) {
    if (!sys || !s) return -1;
    const q = s.hidden ? sys.states.find((z) => z.block === s.block && z.name === s.name) : sys.states.find((z) => z.block === s.block && app().block(s.block) && app().block(s.block).type === 'integ');
    return q ? q.idx : -1;
  }

  // ---------------------------------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------------------------------
  plots.init = () => {
    host = $('#plots');
    host.innerHTML = `<div class="pbar"><div class="seg sm" id="pTabs"></div><div class="pchips" id="pChips"></div><label class="animck" data-tt="pl_anim_tip"><input type="checkbox" id="plOn"><span class="lg" data-t="pl_anim"></span><span class="sm" aria-hidden="true">▶</span></label><div class="dockctl" id="dockCtl"><button data-dockpos="max"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M14 4.500h5.500V10M10 19.500H4.500V14M19.500 4.500l-6 6M4.500 19.500l6-6"/></svg></button></div></div>
      <div class="pviews">
        <div class="pview" id="pvTime">${[0, 1, 2].map((i) => `<div class="cell" id="cT${i}"${i ? ' hidden' : ''}><div class="gd" id="gT${i}"></div></div>`).join('')}</div>
        <div class="pview" id="pvPhase" hidden><div class="cell"><div class="gd" id="gP"></div></div></div>
        <div class="pview" id="pvMeas" hidden><div class="meas" id="measBox"></div><div class="cell" id="cM"><div class="gd" id="gM"></div></div><div class="cell" id="cS"><div class="gd" id="gS"></div></div></div>
        <div class="pnote" id="pNote" hidden></div>
      </div>
      <div class="player" id="player"><button class="plb" data-pl="reset" id="plReset">⟲</button><button class="plb pri" data-pl="play" id="plPlay">▶</button>
        <input type="range" id="plT" min="0" max="1000" step="1" value="1000"><span class="plv" id="plV"></span><button class="plb sp" data-pl="speed" id="plSpeed"></button><span class="phopts" id="phOpts" hidden></span></div>`;
    gT = [0, 1, 2].map((i) => $('#gT' + i)); gP = $('#gP'); gS = $('#gS'); gM = $('#gM');
    host.addEventListener('click', (e) => {
      const A = app(), s = S();
      let el;
      if ((el = e.target.closest('[data-ptab]'))) { s.plotTab = el.dataset.ptab; plots.render(true); return; }
      if ((el = e.target.closest('[data-rmsig]'))) { plots.addSignal(el.dataset.rmsig); return; }
      if ((el = e.target.closest('[data-addsig]'))) { e.stopPropagation(); sigMenu(el); return; }
      if ((el = e.target.closest('[data-metric]'))) { s.metric = el.dataset.metric; plots.render(true); return; }
      if ((el = e.target.closest('[data-pact]'))) {
        if (el.dataset.pact === 'clearextra') { extra = []; extraRes = []; plots.render(true); }
        else if (el.dataset.pact === 'field') { s.noField = !s.noField; plots.render(true); }
        else if (el.dataset.pact === 'gosweep') { s.tab = 'params'; A.refresh(); }
        return;
      }
      if ((el = e.target.closest('[data-pho]'))) { const o = s.lay.ph; o[el.dataset.pho] = !o[el.dataset.pho]; A.saveLay(); resetView(gP); plots.render(true); return; }
      if ((el = e.target.closest('[data-pl]'))) {
        const a = el.dataset.pl;
        if (a === 'reset') { stop(); setT(0); }
        else if (a === 'play') { if (s.playing) stop(); else play(); }
        else if (a === 'speed') { s.speed = SPEEDS[(SPEEDS.indexOf(s.speed) + 1) % SPEEDS.length] || 1; renderPlayer(); }
      }
    });
    host.addEventListener('change', (e) => {
      const A = app(), el = e.target;
      if (el.id === 'plOn') { A.setPlayer(el.checked); return; }
      if (el.dataset.axis) { A.edit(t('act_axes'), () => { P0()['p' + el.dataset.axis] = el.value; }); extra = []; extraRes = []; resetView(gP); }
      else if (el.dataset.msig) { S().msig = el.value; plots.render(true); }
    });
    host.addEventListener('input', (e) => {
      const el = e.target;
      if (el.id === 'plT') { stop(); setT(+el.value / 1000 * tEnd()); }
      else if (el.dataset.hl) { app().setHighlight(+el.value); }
    });
    $('#menu').addEventListener('click', (e) => { const el = e.target.closest('[data-sig]'); if (el) { plots.addSignal(el.dataset.sig); sigMenu(null); } });
    // a click in the phase plane starts a trajectory from that point
    let down = null, clickT = 0;
    // (Plotly covers the page while a button is down, so the release is listened for on the window)
    gP.addEventListener('pointerdown', (e) => { down = e.target.closest('button, .legend') ? null : { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
    window.addEventListener('pointerup', (e) => {
      const d = down; down = null;
      if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || Date.now() - d.t > 450 || gP.offsetParent === null) return;
      const fl = gP._fullLayout, r = gP.getBoundingClientRect();
      if (!fl || !fl.xaxis || !drawn.fieldOK) return;
      const px = e.clientX - r.left - fl._size.l, py = e.clientY - r.top - fl._size.t;
      if (px < 0 || py < 0 || px > fl._size.w || py > fl._size.h) return;
      const pt = [fl.xaxis.p2d(px), fl.yaxis.p2d(py)];
      if (clickT) { clearTimeout(clickT); clickT = 0; return; }                 // double click: the view is reset, nothing is added
      clickT = setTimeout(() => { clickT = 0; extra.push(pt); if (extra.length > 6) extra.shift(); extraRun = null; plots.render(true); }, 320);
    }, true);
  };
  function sigMenu(anchor) {
    const el = $('#menu'), cur = new Set(plots.sigList().map((s) => s.key)), A = app();
    const sig = A.signals().filter((s) => s.name);
    el.innerHTML = `<div class="mh">${esc(t('pl_signals'))}</div>` + (sig.length ? sig.map((s) => `<button data-sig="${esc(s.key)}" class="${cur.has(s.key) ? 'on' : ''}">${cur.has(s.key) ? '☑' : '☐'} ${esc(label(s))}${s.hidden ? ' <i class="muted">(' + esc(t('pl_state')) + ')</i>' : ''}</button>`).join('') : `<div class="mh">${esc(t('pl_nosignal'))}</div>`);
    if (anchor) {
      el.hidden = false; el.dataset.kind = 'sigs';
      const r = anchor.getBoundingClientRect();
      el.style.top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - el.offsetHeight - 8)) + 'px';
      el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - el.offsetWidth - 8)) + 'px';
    }
  }
  const tEnd = () => { const r = app().shown(); return r ? r.opt.tEnd : 10; };
  function renderBars(run) {
    const s = S(), tb = tab();
    $('#pTabs').innerHTML = [['time', t('pt_time')], ['phase', t('pt_phase')]].concat(s.lay.meas ? [['meas', t('pt_meas')]] : []).map(([k, l]) => `<button data-ptab="${k}" class="${tb === k ? 'on' : ''}">${esc(l)}</button>`).join('');
    let h = '';
    if (run && run.sys) {
      if (tb === 'time') h = plots.sigList().map((q) => `<span class="chip"><i style="background:${q.color}"></i>${esc(label(q))}<button data-rmsig="${esc(q.key)}" aria-label="${esc(t('pl_remove'))}">✕</button></span>`).join('') + `<button class="chip add" data-addsig="1">＋ ${esc(t('pl_signal'))}</button>`;
      else if (tb === 'phase') {
        const ph = phaseSigs(run), opt = (sel) => ph.all.filter((q) => q.name).map((q) => `<option value="${esc(q.key)}"${sel && sel.key === q.key ? ' selected' : ''}>${esc(label(q))}</option>`).join('');
        h = `<label class="axl">x <select data-axis="x">${opt(ph.x)}</select></label><label class="axl">y <select data-axis="y">${opt(ph.y)}</select></label>`
          + (drawn.fieldPossible ? `<button class="chip${s.noField ? '' : ' on'}" data-pact="field">${esc(t('ph_field'))}</button>` : '')
          + (extra.length ? `<button class="chip" data-pact="clearextra">✕ ${esc(t('ph_clear'))}</button>` : '');
      } else {
        const sig = app().signals().filter((q) => q.name), cur = measSig();
        h = `<label class="axl">${esc(t('ms_signal'))} <select data-msig="1">${sig.map((q) => `<option value="${esc(q.key)}"${cur && cur.key === q.key ? ' selected' : ''}>${esc(label(q))}</option>`).join('')}</select></label>`;
      }
    }
    $('#pChips').innerHTML = h;
    renderPlayer();
  }
  const PHO = [['full', 'ph_o_full'], ['trace', 'ph_o_trace'], ['vec', 'ph_o_vec'], ['dvec', 'ph_o_dvec'], ['zoom', 'ph_o_zoom']];
  function renderPlayer() {
    const s = S(), run = app().shown(), te = tEnd(), rate = te / 8 * (s.speed || 1), on = !!s.lay.player, pl = $('#player');
    // the bar is put away unless asked for; a sweep keeps the slider of the curve brought out
    $('#plOn').checked = on;
    pl.classList.toggle('noanim', !on);
    pl.hidden = !on && !(run && run.sw);
    $('#plPlay').textContent = s.playing ? '⏸' : '▶';
    $('#plPlay').title = t(s.playing ? 'pl_pause' : 'pl_play');
    $('#plReset').title = t('pl_reset');
    $('#plSpeed').textContent = '×' + (s.speed || 1);
    $('#plSpeed').title = t('pl_speed', BQ.fmt(rate, 2));
    const sl = $('#plT');
    if (document.activeElement !== sl || s.playing) sl.value = te > 0 ? Math.round(1000 * Math.min(1, s.t / te)) : 0;
    $('#plV').textContent = 't = ' + BQ.fmt(Math.min(s.t, te), 3) + ' s';
    // phase plane: what the animation draws (as in unditas)
    const po = $('#phOpts'), showO = on && tab() === 'phase' && !!(run && run.res);
    po.hidden = !showO;
    if (showO) { const h = PHO.map(([k, tx]) => `<button class="pho${s.lay.ph[k] ? ' on' : ''}" data-pho="${k}" title="${esc(t(tx + '_tip'))}">${esc(t(tx))}</button>`).join(''); if (po.dataset.h !== h) { po.dataset.h = h; po.innerHTML = h; } }
    let hl = $('#plHl');
    if (run && run.sw) {
      if (!hl) { hl = document.createElement('div'); hl.id = 'plHl'; hl.className = 'plhl'; $('#player').appendChild(hl); }
      const key = run.sw.vs.join(',') + '|' + run.sw.key + '|' + BQ.lang;
      if (hl.dataset.key !== key) { hl.dataset.key = key; hl.innerHTML = BQ.panel.hlSlider(run, 'hl-player', false); }
      else { const i = hl.querySelector('input'); if (document.activeElement !== i) i.value = s.hi || 0; hl.querySelector('.hlv').textContent = D.dispName(run.sw.key) + ' = ' + BQ.fmt(run.sw.vs[s.hi || 0]) + ' ' + (run.sw.L.unitSrc || ''); }
    } else if (hl) hl.remove();
  }

  // ---------------------------------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------------------------------
  const visible = () => host && host.offsetParent !== null && host.clientWidth > 40 && host.clientHeight > 40;
  plots.render = (force) => {
    if (!host) return;
    if (force) drawn.force = true;
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; drawNow(); });
  };
  plots.resize = () => { if (!host) return; plots.render(true); };
  function resetView(gd) { if (gd) gd._bqFit = null; }
  plots.resetViews = () => { [...gT, gP, gS, gM].forEach(resetView); extra = []; extraRes = []; };
  const same = (a, b) => a && b && Math.abs(a[0] - b[0]) <= 1e-9 * (1 + Math.abs(b[0]) + Math.abs(b[1])) && Math.abs(a[1] - b[1]) <= 1e-9 * (1 + Math.abs(b[0]) + Math.abs(b[1]));
  /** Keep the view the reader zoomed to: the new layout takes the current ranges when they are not the last fit. */
  function keepView(gd, lay, fit) {
    const prev = gd._bqFit, fl = gd._fullLayout;
    if (prev && fl && fl.xaxis && fl.yaxis && fl.xaxis.type === (lay.xaxis.type || 'linear')) {
      if (!same(fl.xaxis.range, prev.x)) lay.xaxis.range = fl.xaxis.range.slice();
      if (!same(fl.yaxis.range, prev.y)) lay.yaxis.range = fl.yaxis.range.slice();
    }
    gd._bqFit = { x: fit.x.slice(), y: fit.y.slice() };
  }
  function span(lo, hi, pad) {
    if (!isFinite(lo) || !isFinite(hi)) return [-1, 1];
    let d = hi - lo;
    if (d < 1e-9 * Math.max(1, Math.abs(lo), Math.abs(hi))) { d = Math.max(Math.abs(hi) * 0.2, 1e-3); return [lo - d, hi + d]; }
    return [lo - d * pad, hi + d * pad];
  }
  function baseLayout(th, narrow) {
    const ax = { gridcolor: th.grid, zerolinecolor: th.muted, zerolinewidth: 1, linecolor: th.grid, tickfont: { size: 11, color: th.muted }, automargin: false, fixedrange: false };
    return {
      paper_bgcolor: th.paper, plot_bgcolor: th.paper, font: { color: th.fg, size: 12, family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
      margin: narrow ? { l: 50, r: 8, t: 8, b: 34 } : { l: 58, r: 14, t: 10, b: 38 }, xaxis: Object.assign({}, ax), yaxis: Object.assign({}, ax), showlegend: true, hovermode: 'closest', dragmode: 'zoom',
      hoverlabel: { font: { size: 12 } },
    };
  }
  const axTitle = (txt, th) => ({ text: txt, font: { size: 12, color: th.muted }, standoff: 6 });
  const cursor = (tt, th, on) => ({ type: 'line', x0: tt, x1: tt, xref: 'x', yref: 'paper', y0: 0, y1: 1, line: { color: th.fg, width: 1, dash: 'dot' }, opacity: on ? 0.55 : 0 });
  const swColor = (k, n, dark) => `hsl(${Math.round(215 - 195 * (n > 1 ? k / (n - 1) : 0))}, 78%, ${dark ? 64 : 44}%)`;
  /** Legend in the emptiest corner; the top right one holds the Fit buttons, so it is the last choice. */
  function legend(xr, yr, series, log, th, cell) {
    const top = log ? Math.pow(10, xr[1]) : xr[1];
    const corner = root.PlotInteractions.emptiestCorner(xr, yr, series.concat([{ x: [top], y: [yr[1]], w: 4 }]), log);
    const lg = root.PlotInteractions.overlayLegend(corner, { paper: th.paper, grid: th.grid, fontSize: 12 });
    if (!corner.left && corner.top) lg.y = 1 - 40 / Math.max(120, cell.clientHeight - 50);
    return lg;
  }
  const thin = (X, Y, step) => { const x = [], y = []; for (let i = 0; i < X.length; i += step) { x.push(X[i]); y.push(Y[i]); } return { x, y }; };

  function drawNow() {
    const A = app(), s = S(), run = A.shown(), tb = tab();
    renderBars(run);
    if (!visible()) { drawn.force = true; return; }
    const ok = !!(run && run.res && run.sys);
    $('#pvTime').hidden = !(ok && tb === 'time'); $('#pvPhase').hidden = !(ok && tb === 'phase'); $('#pvMeas').hidden = !(ok && tb === 'meas');
    const note = $('#pNote');
    note.hidden = ok;
    if (!ok) { note.innerHTML = `<div>${esc(t('pl_nothing'))}</div>`; return; }
    host.classList.toggle('stale', A.run !== run);
    const th = theme();
    if (tb === 'time') drawTime(run, th);
    else if (tb === 'phase') drawPhase(run, th);
    else drawMeas(run, th);
    const size = host.clientWidth + 'x' + host.clientHeight + tb + (tb === 'time' ? drawn.ng : '') + (tb === 'meas' ? !$('#cS').hidden : '');
    if (size !== lastSize || drawn.force) { lastSize = size; [...gT, gP, gS, gM].forEach((gd) => { if (gd.offsetParent !== null && gd.data) root.Plotly.Plots.resize(gd); }); }
    drawn.force = false; drawn.tab = tb;
    if (drawn.barsStale) { drawn.barsStale = false; renderBars(run); }
  }
  function drawTime(run, th) {
    const s = S(), list = plots.sigList(), te = run.opt.tEnd, dark = th.dark;
    const groups = [];
    for (const q of list) { let g = groups.find((x) => x.unit === q.unit); if (!g) { if (groups.length === 3) g = groups[2]; else { g = { unit: q.unit, sigs: [] }; groups.push(g); } } g.sigs.push(q); }
    if (!groups.length) { drawn.ng = 0; $('#pvTime').hidden = true; $('#pNote').hidden = false; $('#pNote').innerHTML = `<div>${esc(t('pl_none'))}<br><button class="chip add" data-addsig="1">＋ ${esc(t('pl_signal'))}</button></div>`; return; }
    // one under the other, the time axes aligned, when there is height for it; side by side on a flat strip
    const row = groups.length > 1 && host.clientWidth >= 330 * groups.length && $('#pvTime').parentNode.clientHeight / groups.length < 165;
    drawn.ng = groups.length + (row ? 'r' : '');
    $('#pvTime').classList.toggle('side', row);
    const runs = run.runs ? run.runs.filter((r) => r.res) : null, hi = run.runs ? run.runs[s.hi || 0] : null, one = list.length === 1;
    groups.forEach((g, gi) => {
      const gd = gT[gi], cell = $('#cT' + gi);
      cell.hidden = false;
      const narrow = cell.clientWidth < 520, lay = baseLayout(th, narrow), data = [];
      let lo = Infinity, hiV = -Infinity;
      const ext = (Y) => { for (let i = 0; i < Y.length; i++) { const v = Y[i]; if (v < lo) lo = v; if (v > hiV) hiV = v; } };
      const corner = [];
      for (const q of g.sigs) {
        const unit = q.unit ? ' ' + q.unit : '', nm = label(q);
        if (runs) {
          runs.forEach((r, k) => {
            if (r === hi) return;
            const Y = r.res.Y[q.idx]; ext(Y);
            data.push({ x: r.res.t, y: Y, type: 'scatter', mode: 'lines', line: { color: one ? swColor(run.runs.indexOf(r), run.runs.length, dark) : q.color, width: 1.2 }, opacity: one ? 0.85 : 0.3, showlegend: false, hoverinfo: 'skip' });
          });
        }
        const res = run.res, Y = res.Y[q.idx]; ext(Y);
        const name = runs && one ? nm + ' · ' + D.dispName(run.sw.key) + ' = ' + BQ.fmt(run.sw.vs[s.hi || 0]) : nm;
        data.push({ x: res.t, y: Y, type: 'scatter', mode: 'lines', name, line: { color: runs && one ? swColor(s.hi || 0, run.runs.length, dark) : q.color, width: runs ? 3 : 2.2 }, hovertemplate: '<b>' + esc(D.dispName(q.name)) + '</b><br>t = %{x:.4g} s<br>%{y:.4g}' + esc(unit) + '<extra></extra>' });
        corner.push(Object.assign(thin(res.t, Y, 12), { w: 1 }));
      }
      const last = row || gi === groups.length - 1, yr = span(lo, hiV, 0.08), xr = [0, te];
      lay.xaxis.range = xr.slice(); lay.yaxis.range = yr.slice();
      lay.xaxis.showticklabels = last; lay.margin.b = last ? lay.margin.b : 10;
      if (last) lay.xaxis.title = axTitle('t [s]', th);
      lay.yaxis.title = axTitle(g.sigs.length === 1 ? label(g.sigs[0]) : g.unit ? '[' + g.unit + ']' : '', th);
      lay.shapes = [cursor(s.t, th, s.t < te - 1e-9 || s.playing)];
      lay.legend = legend(xr, yr, corner, false, th, cell);
      lay.showlegend = g.sigs.length > 1 || !!runs;
      keepView(gd, lay, { x: xr, y: yr });
      root.Plotly.react(gd, data, lay, CFG);
      if (!piT) { piT = root.PlotInteractions.install([gd], { linkX: true, texts }); gd._bqIn = true; hookClick(gd); }
      else if (!gd._bqIn) { piT.add(gd); gd._bqIn = true; hookClick(gd); }
      piT.setFitView(gd, { x: xr, y: yr });
    });
    for (let gi = groups.length; gi < 3; gi++) { const cell = $('#cT' + gi); if (!cell.hidden) { cell.hidden = true; } }
  }
  function hookClick(gd) { gd.on('plotly_click', (ev) => { if (S().lay.player && ev && ev.points && ev.points[0] && isFinite(ev.points[0].x)) { stop(); setT(+ev.points[0].x); } }); }

  function fieldData(run, ix, iy, xr, yr, th) {
    const sys = run.sys, X = new Float64Array(2), dx = new Float64Array(2), xs = [], ys = [], NX = 17, NY = 12;
    sys.c.d = []; sys.c.tlo = 0; sys.c.thi = Infinity;
    const hx = (xr[1] - xr[0]) / NX, hy = (yr[1] - yr[0]) / NY, tt = Math.min(S().t, run.opt.tEnd);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      const gx = xr[0] + hx * (i + 0.5), gy = yr[0] + hy * (j + 0.5);
      X[ix] = gx; X[iy] = gy;
      sys.rhs(tt, X, dx);
      const u = dx[ix] / hx, v = dx[iy] / hy, L = Math.hypot(u, v);
      if (!(L > 0) || !isFinite(L)) continue;
      const ax = u / L * hx * 0.36, ay = v / L * hy * 0.36, x1 = gx + ax, y1 = gy + ay;
      // shaft and head (two short strokes), in units of the cell so that it looks the same on both axes
      const bx = -u / L, by = -v / L, c = 0.8, sn = 0.6, hl = 0.3;
      xs.push(gx - ax, x1, null, x1, x1 + (bx * c - by * sn) * hx * hl * 0.5, null, x1, x1 + (bx * c + by * sn) * hx * hl * 0.5, null);
      ys.push(gy - ay, y1, null, y1, y1 + (by * c + bx * sn) * hy * hl * 0.5, null, y1, y1 + (by * c - bx * sn) * hy * hl * 0.5, null);
    }
    return { x: xs, y: ys, type: 'scatter', mode: 'lines', line: { color: th.muted, width: 1 }, opacity: 0.55, showlegend: false, hoverinfo: 'skip' };
  }
  function drawPhase(run, th) {
    const s = S(), ph = phaseSigs(run), cell = gP.parentNode, narrow = cell.clientWidth < 520, dark = th.dark;
    if (!ph.x || !ph.y) { $('#pvPhase').hidden = true; $('#pNote').hidden = false; $('#pNote').innerHTML = `<div>${esc(t('ph_need2'))}</div>`; return; }
    const ix = stateOf(run.sys, ph.x), iy = stateOf(run.sys, ph.y);
    const possible = run.sys.nx === 2 && run.sys.d0.length === 0 && ix >= 0 && iy >= 0 && ix !== iy;
    if (possible !== drawn.fieldPossible) { drawn.fieldPossible = possible; drawn.barsStale = true; }
    drawn.fieldOK = possible;
    const runs = run.runs ? run.runs.filter((r) => r.res) : null, hi = run.runs ? run.runs[s.hi || 0] : null, data = [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const ext = (X, Y) => { for (let i = 0; i < X.length; i++) { if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; } };
    if (runs) for (const r of runs) ext(r.res.Y[ph.x.idx], r.res.Y[ph.y.idx]); else ext(run.res.Y[ph.x.idx], run.res.Y[ph.y.idx]);
    // extra trajectories (started by a click)
    if (!possible) { extra = []; extraRes = []; }
    else if (extraRun !== run) {
      extraRun = run; extraRes = [];
      const sys = run.sys, keep = Float64Array.from(sys.x0);
      for (const p of extra) { sys.x0[ix] = p[0]; sys.x0[iy] = p[1]; const r = BQ.engine.simulate(sys, run.opt); extraRes.push(r); }
      sys.x0.set(keep);
    }
    for (const r of extraRes) ext(r.Y[ph.x.idx], r.Y[ph.y.idx]);
    const xr = span(x0, x1, 0.12), yr = span(y0, y1, 0.12);
    const lay = baseLayout(th, narrow), anim = !!s.lay.player, o = s.lay.ph, X = run.res.Y[ph.x.idx], Y = run.res.Y[ph.y.idx];
    drawn.phV = 0;
    lay.xaxis.range = xr.slice(); lay.yaxis.range = yr.slice();
    lay.xaxis.title = axTitle(label(ph.x), th); lay.yaxis.title = axTitle(label(ph.y), th);
    // where the view is centred when it follows the point: the equilibrium if there is one, the origin otherwise
    drawn.ph = { x: ph.x, y: ph.y, ref: run.dyn && run.dyn.eq && ix >= 0 && iy >= 0 ? [run.dyn.x[ix], run.dyn.x[iy]] : [0, 0], half: [Math.max(Math.abs(x1 - x0), 1e-9) / 2, Math.max(Math.abs(y1 - y0), 1e-9) / 2] };
    const follow = anim && o.zoom;
    if (follow) { const z = zoomRange(run); if (z) { lay.xaxis.range = z.x; lay.yaxis.range = z.y; } gP._bqFit = null; }
    else keepView(gP, lay, { x: xr, y: yr });
    if (possible && !s.noField && !follow) data.push(fieldData(run, ix, iy, lay.xaxis.range, lay.yaxis.range, th));
    const c = colors();
    if (runs) runs.forEach((r) => { if (r !== hi) data.push({ x: r.res.Y[ph.x.idx], y: r.res.Y[ph.y.idx], type: 'scatter', mode: 'lines', line: { color: swColor(run.runs.indexOf(r), run.runs.length, dark), width: 1.2 }, opacity: 0.85, showlegend: false, hoverinfo: 'skip' }); });
    extraRes.forEach((r, k) => data.push({ x: r.Y[ph.x.idx], y: r.Y[ph.y.idx], type: 'scatter', mode: 'lines', name: t('ph_extra'), legendgroup: 'ex', showlegend: k === 0, line: { color: c[4], width: 1.6, dash: 'dash' }, hoverinfo: 'skip' }));
    extraRes.forEach((r) => data.push({ x: [r.Y[ph.x.idx][0]], y: [r.Y[ph.y.idx][0]], type: 'scatter', mode: 'markers', marker: { color: c[4], size: 7, symbol: 'circle-open', line: { width: 2 } }, showlegend: false, hoverinfo: 'skip' }));
    const col = runs ? swColor(s.hi || 0, run.runs.length, dark) : c[0];
    // animated: the whole trajectory in grey (or not drawn at all: its opacity, so that the axes do not move),
    // and over it, in colour, the part already travelled
    if (anim) data.push({ x: X, y: Y, type: 'scatter', mode: 'lines', line: { color: th.muted, width: 1.2 }, opacity: o.full ? 0.5 : 0, showlegend: false, hoverinfo: 'skip' });
    const part = anim ? travelled(run.res, ph.x.idx, ph.y.idx, o.trace ? s.t : -1) : { x: X, y: Y, tx: Array.from(run.res.t, (v) => BQ.fmt(v, 3)) };
    drawn.phTrace = data.length;
    data.push({ x: part.x, y: part.y, type: 'scatter', mode: 'lines', name: t('ph_traj') + (runs ? ' · ' + D.dispName(run.sw.key) + ' = ' + BQ.fmt(run.sw.vs[s.hi || 0]) : ''), line: { color: col, width: runs ? 3 : 2.4 }, text: part.tx, hovertemplate: 't = %{text} s<br>' + esc(D.dispName(ph.x.name)) + ' = %{x:.4g}<br>' + esc(D.dispName(ph.y.name)) + ' = %{y:.4g}<extra></extra>' });
    data.push({ x: [X[0]], y: [Y[0]], type: 'scatter', mode: 'markers', name: 't = 0', marker: { color: th.paper, size: 9, line: { color: col, width: 2.4 } }, hoverinfo: 'skip' });
    if (run.dyn && run.dyn.eq && ix >= 0 && iy >= 0) data.push({ x: [run.dyn.x[ix]], y: [run.dyn.x[iy]], type: 'scatter', mode: 'markers', name: t('ph_eq'), marker: { color: th.fg, size: 10, symbol: 'x-thin', line: { width: 2.4, color: th.fg } }, hovertemplate: esc(t('ph_eq')) + '<br>%{x:.4g} ; %{y:.4g}<extra></extra>' });
    const fr = anim ? phaseFrame(run, th, lay.xaxis.range, lay.yaxis.range, cell) : { shapes: [], annotations: [] };
    lay.shapes = fr.shapes; lay.annotations = fr.annotations;
    lay.showlegend = false;                                                    // (trajectory, start, equilibrium: plain to see; their names are in the tooltips)
    root.Plotly.react(gP, data, lay, CFG);
    if (!piP) piP = root.PlotInteractions.install([gP], { linkX: false, texts });
    piP.setFitView(gP, { x: xr, y: yr });
  }
  /** The part of the trajectory already travelled at instant tt (its last point interpolated). */
  function travelled(res, ix, iy, tt) {
    const T = res.t, X = res.Y[ix], Y = res.Y[iy], n = T.length;
    if (!(tt >= T[0])) return { x: [], y: [], tx: [] };
    if (tt >= T[n - 1]) return { x: X, y: Y, tx: Array.from(T, (v) => BQ.fmt(v, 3)) };
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= tt) lo = m; else hi = m; }
    const x = Array.prototype.slice.call(X, 0, lo + 1), y = Array.prototype.slice.call(Y, 0, lo + 1), tx = Array.from(T.subarray ? T.subarray(0, lo + 1) : T.slice(0, lo + 1), (v) => BQ.fmt(v, 3));
    x.push(app().valueAt(res, ix, tt)); y.push(app().valueAt(res, iy, tt)); tx.push(BQ.fmt(tt, 3));
    return { x, y, tx };
  }
  /** The view that follows the point (« Zoom », as in unditas): centred on it, the wider the farther it is
   *  from the equilibrium (or from the origin), never tighter than a tenth of the whole trajectory. */
  function zoomRange(run) {
    const A = app(), s = S(), p = drawn.ph;
    if (!p) return null;
    const x = A.valueAt(run.res, p.x.idx, s.t), y = A.valueAt(run.res, p.y.idx, s.t);
    if (!isFinite(x) || !isFinite(y)) return null;
    const hx = Math.max(Math.abs(x - p.ref[0]) * 1.8, p.half[0] * 0.2), hy = Math.max(Math.abs(y - p.ref[1]) * 1.8, p.half[1] * 0.2);
    return { x: [x - hx, x + hx], y: [y - hy, y + hy] };
  }
  /** What moves with the instant shown: the point, the state vector from the origin, the direction it goes. */
  function phaseFrame(run, th, xr, yr, cell) {
    const A = app(), s = S(), p = drawn.ph, o = s.lay.ph, res = run.res, te = run.opt.tEnd, tt = Math.min(s.t, te);
    const x = A.valueAt(res, p.x.idx, tt), y = A.valueAt(res, p.y.idx, tt), out = { shapes: [], annotations: [] };
    if (!isFinite(x) || !isFinite(y)) return out;
    const hot = th.dark ? '#fbbf24' : '#f59e0b';
    out.shapes.push({ type: 'circle', xref: 'x', yref: 'y', xsizemode: 'pixel', ysizemode: 'pixel', xanchor: x, yanchor: y, x0: -6.5, x1: 6.5, y0: -6.5, y1: 6.5, fillcolor: hot, line: { color: th.paper, width: 2 } });
    const inside = (v, r) => v >= Math.min(r[0], r[1]) && v <= Math.max(r[0], r[1]);
    // state vector: from the origin, when the origin is in the view
    if (o.vec && inside(0, xr) && inside(0, yr) && (x !== 0 || y !== 0)) out.annotations.push({ x, y, ax: 0, ay: 0, xref: 'x', yref: 'y', axref: 'x', ayref: 'y', text: '', showarrow: true, arrowhead: 3, arrowsize: 1.2, arrowwidth: 2.4, arrowcolor: hot });
    // its derivative: the direction of the trajectory, drawn with a fixed length on the screen
    if (o.dvec) {
      const h = te / 4000, ta = Math.max(0, tt - h), tb = Math.min(te, tt + h);
      const dx = (A.valueAt(res, p.x.idx, tb) - A.valueAt(res, p.x.idx, ta)) / (tb - ta), dy = (A.valueAt(res, p.y.idx, tb) - A.valueAt(res, p.y.idx, ta)) / (tb - ta);
      const W = Math.max(60, cell.clientWidth - 72), H = Math.max(60, cell.clientHeight - 48);
      const ux = dx / Math.abs(xr[1] - xr[0]) * W, uy = dy / Math.abs(yr[1] - yr[0]) * H, mag = Math.hypot(ux, uy);
      // (shorter when the point slows down near its rest, so that the arrow does not flicker there)
      const vmax = drawn.phV || (drawn.phV = maxSpeed(res, p, xr, yr, W, H));
      if (mag > 1e-9 * (vmax || 1) && isFinite(mag)) {
        const len = Math.min(W, H) * 0.16 * Math.min(1, 0.35 + 0.65 * mag / (0.25 * vmax || mag));
        out.annotations.push({ x: x + ux / mag * len / W * Math.abs(xr[1] - xr[0]), y: y + uy / mag * len / H * Math.abs(yr[1] - yr[0]), ax: x, ay: y, xref: 'x', yref: 'y', axref: 'x', ayref: 'y', text: '', showarrow: true, arrowhead: 3, arrowsize: 1.2, arrowwidth: 2, arrowcolor: th.dark ? '#d8a8ff' : '#9c27b0' });
      }
    }
    return out;
  }
  function maxSpeed(res, p, xr, yr, W, H) {
    const T = res.t, X = res.Y[p.x.idx], Y = res.Y[p.y.idx];
    let m = 0;
    for (let i = 1; i < T.length; i++) { const dt = T[i] - T[i - 1]; if (dt > 0) { const v = Math.hypot((X[i] - X[i - 1]) / dt / Math.abs(xr[1] - xr[0]) * W, (Y[i] - Y[i - 1]) / dt / Math.abs(yr[1] - yr[0]) * H); if (v > m && isFinite(v)) m = v; } }
    return m;
  }

  // ---------------------------------------------------------------------------------------------------
  // Mesures / Balayage
  // ---------------------------------------------------------------------------------------------------
  function measSig() {
    const A = app(), all = A.signals().filter((q) => q.name), cur = all.find((q) => q.key === S().msig);
    if (cur) return cur;
    const list = plots.sigList();
    if (list[0]) return list[0];
    const st = all.filter((q) => { const bl = A.block(q.block); return !q.hidden && bl && (bl.type === 'integ' || bl.type === 'ss'); });
    return st[st.length - 1] || all[all.length - 1] || null;
  }
  /** What the model says for a run: second-order formulas when it has one oscillating (or two real) modes. */
  /** What the formulas of the second order say for a run. They hold for a linear system with two states and
   *  nothing discrete; elsewhere there is no « theory » to show. */
  function theoryOf(r) {
    if (!r || !r.sys || !r.res || r.res.error) return null;
    if (r._th === undefined) {
      r._th = null;
      const dyn = BQ.engine.dynamics(r.sys, r.res);
      if (dyn && dyn.eig && dyn.linear && dyn.eq && r.sys.nx === 2 && r.sys.d0.length === 0) {
        const md = BQ.engine.modes(dyn.eig);
        if (md.length === 1 && md[0].kind === 'pair' && md[0].re < 0) r._th = Object.assign({ xi: md[0].xi, w0: md[0].w0 }, BQ.engine.theory2(md[0].xi, md[0].w0));
        else if (md.length === 2 && md.every((q) => q.kind === 'real' && q.re < 0)) { const w0 = Math.sqrt(md[0].re * md[1].re), xi = -(md[0].re + md[1].re) / (2 * w0); r._th = { xi, w0, overshoot: 0, Tp: NaN, tr5: NaN }; }
      }
    }
    return r._th;
  }
  function measure(r, q) {
    if (!r || !r.res || r.res.error) return null;
    const Y = r.res.Y[q.idx], m = BQ.engine.metrics(r.res.t, Y) || { final: NaN, overshoot: NaN, tr5: NaN, Tp: NaN, settled: false, peaks: [] };
    let mx = -Infinity, im = 0;
    for (let i = 0; i < Y.length; i++) if (Y[i] > mx) { mx = Y[i]; im = i; }
    return Object.assign({ max: mx, tMax: r.res.t[im] }, m);
  }
  const mUnit = (k, q) => (k === 'overshoot' ? '%' : k === 'tr5' || k === 'Tp' ? 's' : q.unit || '');
  function drawMeas(run, th) {
    const s = S(), q = measSig(), box = $('#measBox'), cell = $('#cS'), cellM = $('#cM');
    if (!q) { box.innerHTML = ''; cell.hidden = true; cellM.hidden = true; return; }
    if (!METRICS.includes(s.metric)) s.metric = 'overshoot';
    const cur = run.runs ? run.runs[s.hi || 0] : run, m = measure(cur, q), th2 = theoryOf(cur);
    const row = (k) => {
      const ok = m && (m.settled || k === 'max'), v = ok ? m[k] : NaN, tv = th2 && k in th2 && isFinite(v) ? th2[k] : NaN, u = mUnit(k, q);
      const f = (x) => (isFinite(x) ? BQ.fmt(x, k === 'overshoot' ? 3 : 4) + (u ? ' ' + u : '') : '—');
      return `<button class="mrowb${s.metric === k ? ' on' : ''}" data-metric="${k}"><span>${esc(t('ms_' + k))}</span><b>${esc(f(v))}</b><em>${isFinite(tv) ? esc(f(tv)) : ''}</em></button>`;
    };
    box.innerHTML = `<div class="mhead2"><span></span><b>${esc(t('ms_measured'))}</b><em>${th2 ? esc(t('ms_theory')) : ''}</em></div>` + METRICS.map(row).join('')
      + (m && !m.settled ? `<p class="warnp small">${esc(t('ms_notsettled'))}</p>` : `<p class="muted small">${esc(th2 ? t('ms_th2', BQ.fmt(th2.xi, 3), BQ.fmt(th2.w0, 4)) : t('ms_noth'))}</p>`)
      + (run.runs ? '' : `<p class="muted small">${esc(t('ms_sweephint'))} <button class="fix sec" data-pact="gosweep">${esc(t('tab_params'))}</button></p>`);
    const kk = s.metric, nMeas = run.runs ? run.runs.filter((r) => { const mm = measure(r, q); return mm && (mm.settled || kk === 'max') && isFinite(mm[kk]); }).length : 0;
    cell.hidden = !(run.runs && nMeas >= 2);
    cellM.hidden = !(cur && cur.res && !cur.res.error);
    if (!cellM.hidden) drawMeasCurve(run, cur, q, m, th);
    if (cell.hidden) return;
    const k = s.metric, xs = run.sw.vs, runs = run.runs, ys = runs.map((r) => { const mm = measure(r, q); return mm && (mm.settled || k === 'max') && isFinite(mm[k]) ? mm[k] : null; });
    const tys = runs.map((r, i) => { const tt = theoryOf(r); return ys[i] != null && tt && k in tt && isFinite(tt[k]) ? tt[k] : null; });
    const narrow = cell.clientWidth < 520, lay = baseLayout(th, narrow), c = colors(), log = S().model.sweep.mode === 'plage' && S().model.sweep.log && xs[0] > 0;
    const data = [];
    if (tys.some((v) => v != null)) data.push({ x: xs, y: tys, type: 'scatter', mode: 'lines', name: t('ms_theory'), line: { color: th.muted, width: 1.6, dash: 'dash' }, connectgaps: false, hoverinfo: 'skip' });
    data.push({ x: xs, y: ys, type: 'scatter', mode: 'lines+markers', name: t('ms_measured'), line: { color: c[0], width: 2 }, connectgaps: false, marker: { color: xs.map((_, i) => swColor(i, xs.length, th.dark)), size: xs.map((_, i) => (i === (s.hi || 0) ? 14 : 8)), line: { color: th.paper, width: 1.5 } }, hovertemplate: esc(D.dispName(run.sw.key)) + ' = %{x:.4g}<br>%{y:.4g} ' + esc(mUnit(k, q)) + '<extra></extra>' });
    const all = ys.concat(tys).filter((v) => v != null);
    const yr = span(all.length ? Math.min(...all) : 0, all.length ? Math.max(...all) : 1, 0.12);
    const xr = log ? span(Math.log10(xs[0]), Math.log10(xs[xs.length - 1]), 0.06) : span(xs[0], xs[xs.length - 1], 0.06);
    lay.xaxis.type = log ? 'log' : 'linear';
    lay.xaxis.range = xr.slice(); lay.yaxis.range = yr.slice();
    lay.xaxis.title = axTitle(D.dispName(run.sw.key) + (run.sw.L.unitSrc ? ' [' + run.sw.L.unitSrc + ']' : ''), th);
    lay.yaxis.title = axTitle(t('ms_' + k) + ' · ' + D.dispName(q.name) + (mUnit(k, q) ? ' [' + mUnit(k, q) + ']' : ''), th);
    lay.legend = legend(xr, yr, [{ x: xs, y: ys, w: 1 }, { x: xs, y: tys, w: 1 }], log, th, cell);
    keepView(gS, lay, { x: xr, y: yr });
    root.Plotly.react(gS, data, lay, CFG);
    if (!piS) { piS = root.PlotInteractions.install([gS], { linkX: false, texts }); gS.on('plotly_click', (ev) => { const p = ev && ev.points && ev.points[0]; if (p && p.data.mode === 'lines+markers') app().setHighlight(p.pointNumber); }); }
    piS.setFitView(gS, { x: xr, y: yr });
  }
  /** The measured response with what the table says drawn on it: final value, ±5 % band and the instant the
   *  curve enters it for good, overshoot, pseudo-period, maximum. The row chosen in the table is the one in colour. */
  function drawMeasCurve(run, cur, q, m, th) {
    const s = S(), res = cur.res, T = res.t, Y = res.Y[q.idx], te = run.opt.tEnd, c = colors(), narrow = $('#cM').clientWidth < 520, lay = baseLayout(th, narrow);
    const hot = th.dark ? '#ffa94d' : '#e8710a', u = q.unit ? ' ' + q.unit : '', sel = s.metric;
    const col = (k) => (sel === k ? hot : th.muted), wid = (k) => (sel === k ? 2.2 : 1.2), fs = (k) => ({ size: sel === k ? 13 : 11.5, color: sel === k ? hot : th.muted });
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < Y.length; i++) { if (Y[i] < lo) lo = Y[i]; if (Y[i] > hi) hi = Y[i]; }
    const d = hi - lo || Math.max(Math.abs(hi), 1e-3), up = !(m.final < m.y0);
    const data = [{ x: T, y: Y, type: 'scatter', mode: 'lines', name: label(q), line: { color: run.runs ? swColor(s.hi || 0, run.runs.length, th.dark) : c[0], width: 2.4 }, hovertemplate: '<b>' + esc(D.dispName(q.name)) + '</b><br>t = %{x:.4g} s<br>%{y:.4g}' + esc(u) + '<extra></extra>' }];
    const shapes = [], ann = [];
    const small = $('#cM').clientWidth < 430 || $('#cM').clientHeight < 150;        // little room: only the chosen row is named
    const text = (x, y, txt, k, o) => (small && sel !== k) || ann.push(Object.assign({ x, y, xref: 'x', yref: 'y', text: txt, showarrow: false, font: fs(k), bgcolor: th.paper, opacity: 0.94, borderpad: 1 }, o));
    const arrow = (x0, y0, x1, y1, k) => ann.push({ x: x1, y: y1, ax: x0, ay: y0, xref: 'x', yref: 'y', axref: 'x', ayref: 'y', text: '', showarrow: true, arrowhead: 2, arrowsize: 1, arrowside: 'end+start', arrowwidth: sel === k ? 1.8 : 1.2, arrowcolor: col(k) });
    let top = hi, bot = lo;
    const done = m.settled && isFinite(m.overshoot);
    if (done) {
      const yf = m.final, band = 0.05 * Math.abs(yf - m.y0);
      // ±5 % band and the settling time
      shapes.push({ type: 'rect', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0: yf - band, y1: yf + band, fillcolor: col('tr5'), opacity: sel === 'tr5' ? 0.2 : 0.1, line: { width: 0 }, layer: 'below' });
      if (isFinite(m.tr5) && m.tr5 > 0) {
        shapes.push({ type: 'line', xref: 'x', x0: m.tr5, x1: m.tr5, yref: 'paper', y0: 0, y1: 1, line: { color: col('tr5'), width: wid('tr5'), dash: 'dash' } });
        text(m.tr5, 0, 't<sub>r 5 %</sub> = ' + BQ.fmt(m.tr5, 3) + ' s', 'tr5', { yref: 'paper', xanchor: m.tr5 > 0.75 * te ? 'right' : 'left', yanchor: 'bottom', xshift: m.tr5 > 0.75 * te ? -5 : 5, yshift: 3 });
      }
      // final value
      shapes.push({ type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y', y0: yf, y1: yf, line: { color: col('final'), width: wid('final'), dash: 'dot' } });
      text(1, yf, t('ms_final') + ' = ' + BQ.fmt(yf, 4) + u, 'final', { xref: 'paper', xanchor: 'right', yanchor: up ? 'top' : 'bottom', yshift: up ? -6 : 6, xshift: -4 });
      // overshoot
      if (m.overshoot > 0.05 && isFinite(m.tPeak)) {
        arrow(m.tPeak, yf, m.tPeak, m.yPeak, 'overshoot');
        text(m.tPeak, (yf + m.yPeak) / 2, 'D = ' + BQ.fmt(m.overshoot, 3) + ' %', 'overshoot', { xanchor: 'left', xshift: 7 });
      }
      // pseudo-period, between the first two crests
      if (m.peaks && m.peaks.length >= 2 && isFinite(m.Tp)) {
        const p0 = m.peaks[0], p1 = m.peaks[1], y0 = app().valueAt(res, q.idx, p0), y1 = app().valueAt(res, q.idx, p1);
        const ya = up ? Math.max(y0, y1) + 0.09 * d : Math.min(y0, y1) - 0.09 * d;
        if (up) top = Math.max(top, ya + 0.1 * d); else bot = Math.min(bot, ya - 0.1 * d);
        shapes.push({ type: 'line', xref: 'x', yref: 'y', x0: p0, x1: p0, y0: y0, y1: ya, line: { color: col('Tp'), width: 1, dash: 'dot' } }, { type: 'line', xref: 'x', yref: 'y', x0: p1, x1: p1, y0: y1, y1: ya, line: { color: col('Tp'), width: 1, dash: 'dot' } });
        arrow(p0, ya, p1, ya, 'Tp');
        text((p0 + p1) / 2, ya, 'T<sub>p</sub> = ' + BQ.fmt(m.Tp, 3) + ' s', 'Tp', { yanchor: up ? 'bottom' : 'top', yshift: up ? 4 : -4 });
      }
    }
    // maximum: named when it is the row chosen, or when nothing else can be measured
    if (isFinite(m.max)) {
      data.push({ x: [m.tMax], y: [m.max], type: 'scatter', mode: 'markers', marker: { color: th.paper, size: sel === 'max' ? 11 : 8, line: { color: col('max'), width: 2.2 } }, showlegend: false, hoverinfo: 'skip' });
      if (sel === 'max' || !done) text(m.tMax, m.max, t('ms_max') + ' = ' + BQ.fmt(m.max, 4) + u, 'max', { yanchor: 'bottom', yshift: 8, xanchor: m.tMax > 0.7 * te ? 'right' : m.tMax < 0.15 * te ? 'left' : 'center' });
      top = Math.max(top, hi + 0.1 * d);
    }
    const xr = [0, te], yr = span(bot, top, 0.08);
    lay.xaxis.range = xr.slice(); lay.yaxis.range = yr.slice();
    lay.xaxis.title = axTitle('t [s]', th); lay.yaxis.title = axTitle(label(q), th);
    lay.shapes = shapes; lay.annotations = ann; lay.showlegend = false;
    keepView(gM, lay, { x: xr, y: yr });
    root.Plotly.react(gM, data, lay, CFG);
    if (!piM) piM = root.PlotInteractions.install([gM], { linkX: false, texts });
    piM.setFitView(gM, { x: xr, y: yr });
  }

  // ---------------------------------------------------------------------------------------------------
  // Player
  // ---------------------------------------------------------------------------------------------------
  /** The instant shown changed: move the cursors and the point, refresh the values of the diagram. */
  function setT(tt, light) {
    const A = app(), s = S(), run = A.shown(), te = tEnd();
    s.t = Math.max(0, Math.min(te, tt));
    renderPlayer();
    if (run && run.res && visible()) {
      const th = theme(), tb = tab();
      try {
        if (tb === 'time') gT.forEach((gd) => { if (gd.offsetParent !== null && gd.layout && gd.layout.shapes && gd.layout.shapes.length) root.Plotly.relayout(gd, { 'shapes[0].x0': s.t, 'shapes[0].x1': s.t, 'shapes[0].opacity': s.t < te - 1e-9 || s.playing ? 0.55 : 0 }); });
        else if (tb === 'phase' && drawn.ph && gP.layout && s.lay.player) {
          const o = s.lay.ph, z = o.zoom ? zoomRange(run) : null, fl = gP._fullLayout;
          const xr = z ? z.x : fl.xaxis.range, yr = z ? z.y : fl.yaxis.range, fr = phaseFrame(run, th, xr, yr, gP.parentNode);
          const part = travelled(run.res, drawn.ph.x.idx, drawn.ph.y.idx, o.trace ? s.t : -1);
          root.Plotly.restyle(gP, { x: [part.x], y: [part.y], text: [part.tx] }, [drawn.phTrace]);
          root.Plotly.relayout(gP, Object.assign({ shapes: fr.shapes, annotations: fr.annotations }, z ? { 'xaxis.range': z.x, 'yaxis.range': z.y } : {}));
        }
      } catch (e) { /* the plot is being rebuilt */ }
    }
    const now = performance.now();
    if (!light || now - lastTick > 70) { lastTick = now; BQ.editor.render(); if (s.tab === 'bloc') BQ.panel.render({ soft: true }); }
  }
  plots.setT = setT;
  function play() {
    const s = S(), te = tEnd();
    if (s.t >= te - 1e-9) s.t = 0;
    s.playing = true; playT0 = performance.now();
    renderPlayer();
    const step = (now) => {
      if (!s.playing) return;
      const dt = (now - playT0) / 1000; playT0 = now;
      const nt = s.t + dt * te / 8 * (s.speed || 1);
      if (nt >= te) { s.playing = false; setT(te); plots.render(true); return; }
      setT(nt, true);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function stop() { const s = S(); if (s.playing) { s.playing = false; renderPlayer(); BQ.editor.render(); if (tab() === 'phase') plots.render(true); } }
  plots.stop = stop;
  plots.refreshTexts = () => { [piT, piP, piS, piM].forEach((p) => p && p.refresh && p.refresh()); };
})(window);
