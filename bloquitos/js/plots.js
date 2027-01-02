/* The curves (cahier §7): Temps (one plot per unit, same time axis) and Plan de phase (trajectory, vector
 * field when the system has two states, moving point). Below them, on demand, the player: ⟲ ▶ and the
 * instant shown in the diagram.
 * Plot behaviour (mouse, trackpad, fingers, Fit buttons, legend) comes from plot-interactions.js. */
(function (root) {
  'use strict';
  const BQ = root.BQ, D = BQ.draw, esc = D.esc, t = (...a) => BQ.t(...a);
  const app = () => BQ.app, S = () => BQ.app.S, $ = (s) => document.querySelector(s);
  const plots = BQ.plots = {};
  const CFG = { displaylogo: false, displayModeBar: false, responsive: true, scrollZoom: false, doubleClick: false, showTips: false };   // showTips: no « Double-click to zoom back out » notice
  // (sepia: darker than on white, so that no curve fades into the cream; the amber is an ochre, far from the red)
  const COL = { sepia: ['#1f56c9', '#c81e1e', '#04785a', '#a16207', '#6d28d9', '#0b7189', '#ad1457', '#436b0c'], light: ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#be185d', '#4d7c0f'], dark: ['#6ea8fe', '#ff8a80', '#4ade80', '#fbbf24', '#b79cff', '#38d6ee', '#f783ac', '#b5e853'] };
  const SPEEDS = [0.25, 0.5, 1, 2, 4];
  let host, gT = [], gP, piT, piP, raf = 0, drawn = { tab: null }, extra = [], extraRun = null, extraRes = [], lastTick = 0, playT0 = 0, lastSize = '';

  const theme = () => { const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim(); return { paper: v('--card') || '#fff', grid: v('--grid') || '#e6ebf3', fg: v('--fg') || '#111', muted: v('--muted') || '#667', dark: document.documentElement.classList.contains('dark') }; };
  const colors = () => { const c = document.documentElement.classList; return COL[c.contains('dark') ? 'dark' : c.contains('sepia') ? 'sepia' : 'light']; };
  const texts = () => ({ fitX: t('fit_x'), fitY: t('fit_y'), fitAll: t('fit_all'), legendShow: t('legend_show'), legendHide: t('legend_hide'), zoomHint: t('zoom_hint') });
  // (markup: <sub> for the index of a name, read by the page and by Plotly alike; the plain text is for an <option>)
  const label = (s) => D.nameHTML(s.name) + (s.unit ? ' [' + esc(s.unit) + ']' : ''), labelText = (s) => D.dispName(s.name) + (s.unit ? ' [' + s.unit + ']' : '');
  const tab = () => { const s = S(); if (!['time', 'phase'].includes(s.plotTab)) s.plotTab = 'time'; return s.plotTab; };
  const P0 = () => S().model.plots[0];
  /** A signal as the plots show it: in the unit chosen for the plots, when there is one (unit0: its own unit). */
  const inPlot = (q) => (q && q.pu ? Object.assign({}, q, { unit: q.pu, unit0: q.unit || q.auto, conv: q.conv * q.pk }) : q);
  plots.inPlot = inPlot;
  const sigs = () => app().signals().map(inPlot);

  // ---------------------------------------------------------------------------------------------------
  // Which signals
  // ---------------------------------------------------------------------------------------------------
  function autoSigs() {
    // (of what is inside a box, only what comes out of it)
    const A = app(), r = A.shown(), outs = new Set(r ? [...r.flat.alias].filter(([k, a]) => a && !k.includes('/')).map(([, a]) => a.join(':')) : []), all = sigs().filter((s) => !s.hidden && (!s.block.includes('/') || outs.has(s.key)));
    const st = all.filter((s) => { const b = A.gblock(s.block); return b && (b.type === 'integ' || b.type === 'ss'); });
    return (st.length ? st : all).slice(0, 6).map((s) => s.key);
  }
  /** The reader's own list of signals (possibly empty: closing every curve leaves no curve); the automatic choice otherwise. */
  const chosen = () => { const p = P0(); return !!(p.sigs && (p.sigs.length || p.manual)); };
  /** Signals of the time plot: [{ key, idx, name, unit, color }] */
  plots.sigList = () => {
    const A = app(), by = new Map(sigs().map((s) => [s.key, s])), c = colors();
    const keys = chosen() ? P0().sigs : autoSigs();
    return keys.map((k) => by.get(k)).filter(Boolean).map((s, i) => Object.assign({}, s, { color: c[i % c.length] }));
  };
  /** Adds a signal to the time plot, or takes it away when it is there. With `keep` (« Plot » on a wire) a
   *  signal already drawn stays: the button must never make its curve vanish; the plots are only shown. */
  plots.addSignal = (key, keep) => {
    const A = app(), s = S();
    const cur0 = chosen() ? P0().sigs.slice() : autoSigs();
    if (!(keep && cur0.includes(key))) A.edit(t('act_plot'), () => {
      const cur = cur0, i = cur.indexOf(key);
      if (i >= 0) cur.splice(i, 1); else cur.push(key);
      P0().sigs = cur; P0().manual = true;
    });
    const tab0 = s.plotTab; s.plotTab = 'time';
    if (BQ.plotwin && BQ.plotwin.on()) { plots.render(true); if (keep) BQ.plotwin.focus(); return; }
    if (A.wide()) { if (s.lay.dock === 'off') A.setDock('show'); else if (tab0 !== 'time') A.refresh(); }
    else if (s.tab !== 'plots') { s.tab = 'plots'; A.refresh(); }
  };
  function phaseSigs(run) {
    const A = app(), all = sigs(), by = new Map(all.map((s) => [s.key, s]));
    let x = by.get(P0().px), y = by.get(P0().py);
    if (!x || !y) {
      const st = all.filter((s) => stateOf(run.sys, s) >= 0 && (s.hidden || A.gblock(s.block).type === 'integ'));
      // position first, speed second: the state fed by the other one goes on the x axis
      const cand = st.length >= 2 ? st.slice(0, 2).reverse() : all.filter((s) => !s.hidden).slice(0, 2);
      if (st.length >= 2) {
        const m = A.shown().flat, feeds = (a, b) => m.wires.some((w) => w.from[0] === a.block && w.to[0] === b.block);
        if (feeds(st[0], st[1])) { cand[0] = st[1]; cand[1] = st[0]; } else if (feeds(st[1], st[0])) { cand[0] = st[0]; cand[1] = st[1]; }
        if (st[0].hidden) { cand[0] = st[0]; cand[1] = st[1]; }
      }
      x = x || cand[0]; y = y || cand[1];
    }
    return { x, y, all };
  }
  /** The keys of the signals on the plots: those against time, and the two of the phase plane when it is the one shown */
  plots.onPlots = () => { const r = app().shown(), q = r && r.sys && tab() === 'phase' ? phaseSigs(r) : null; return [...new Set(plots.sigList().map((s) => s.key).concat(q ? [q.x, q.y].filter(Boolean).map((s) => s.key) : []))]; };
  // (for the report, js/report.js)
  Object.assign(plots, { COL, phaseSigs, stateOf, span: (...a) => span(...a), swColor: (...a) => swColor(...a) });
  function stateOf(sys, s) {
    if (!sys || !s) return -1;
    const q = s.hidden ? sys.states.find((z) => z.block === s.block && z.name === s.name) : sys.states.find((z) => z.block === s.block && app().gblock(s.block) && app().gblock(s.block).type === 'integ');
    return q ? q.idx : -1;
  }

  // ---------------------------------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------------------------------
  // the right end of the bar: larger, in another window (js/plotwin.js), put away; in that window, full screen and back
  const DOCK = root.BQ_PLOTWIN ? '<button id="fsBtn"></button><button data-plotwin="back" data-tt="pw_back_tip"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M10 5H4.500v14.500H19V14M17.500 12.500h-6V6.500M11.500 12.500l8-8"/></svg><span class="pwl" data-t="pw_back"></span></button>'
    : '<button data-dockpos="max"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M14 4.500h5.500V10M10 19.500H4.500V14M19.500 4.500l-6 6M4.500 19.500l6-6"/></svg></button><button data-plotwin="open" data-tt="pw_open_tip"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M10 5H4.500v14.500H19V14M13.500 4.500h6V10.500M19.500 4.500l-8 8"/></svg><span class="pwl" data-t="pw_open"></span></button><button data-dockpos="off"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>';
  plots.init = () => {
    host = $('#plots');
    host.addEventListener('pointerdown', () => { held = true; });
    for (const ev of ['pointerup', 'pointercancel', 'blur']) root.addEventListener(ev, () => { held = false; }, true);
    host.innerHTML = `<div class="pbar"><div class="seg sm" id="pTabs"></div><div class="pchips" id="pChips"></div><button class="chip curbtn" id="curBtn" data-tt="cur_tip" hidden><b class="ab" aria-hidden="true">A|B</b><span class="lg" data-t="cur_btn"></span></button><label class="animck" data-tt="pl_anim_tip"><input type="checkbox" id="plOn"><span class="lg" data-t="pl_anim"></span><span class="sm" aria-hidden="true">▶</span></label><div class="dockctl" id="dockCtl">${DOCK}</div></div>
      <div class="simbar" id="simBar" role="status" hidden></div>
      <div class="pviews">
        <div class="curbox" id="curBox" hidden></div>
        <div class="pview" id="pvTime">${[0, 1, 2].map((i) => `<div class="cell" id="cT${i}"${i ? ' hidden' : ''}><div class="gd" id="gT${i}"></div></div>`).join('')}</div>
        <div class="pview" id="pvPhase" hidden><div class="cell"><div class="gd" id="gP"></div></div></div>
        <div class="pnote" id="pNote" hidden></div>
      </div>
      <div class="player" id="player"><button class="plb" data-pl="reset" id="plReset">⟲</button><button class="plb pri" data-pl="play" id="plPlay">▶</button>
        <input type="range" id="plT" min="0" max="1000" step="1" value="1000"><span class="plv" id="plV"></span><button class="plb sp" data-pl="speed" id="plSpeed"></button><span class="phopts" id="phOpts" hidden></span></div>`;
    gT = [0, 1, 2].map((i) => $('#gT' + i)); gP = $('#gP');
    // a cell can change size after its plot is drawn (a row of buttons that appears above, another plot beside it):
    // the plot follows, or its buttons would stay over those of the next one
    if (root.ResizeObserver) { const ro = new ResizeObserver((L) => requestAnimationFrame(() => { for (const { target: gd } of L) if (gd.data && gd._fullLayout && gd.offsetParent !== null && (Math.abs(gd._fullLayout.height - gd.clientHeight) > 1 || Math.abs(gd._fullLayout.width - gd.clientWidth) > 1)) root.Plotly.Plots.resize(gd); })); [...gT, gP].forEach((gd) => ro.observe(gd)); }
    BQ.cursors.init(host);
    [...gT, gP].forEach(pinchZoom);
    /* With a finger, the controls of the animation answer the finger itself, when it lifts. A phone turns a tap
       into a click late, and may drop it when the page changes under the finger meanwhile — which it does all
       the time while the animation runs (reported from an iPhone: « Animation » could not be unticked while it
       played). The click the browser may still send afterwards for the same control is ignored. */
    const TAPS = 'label.animck, [data-pl], [data-pho]', keyOf = (el) => el.id || el.dataset.pl || el.dataset.pho || 'animck';
    let tap = null, tapped = { key: '', at: 0 }, own = false;
    host.addEventListener('pointerdown', (e) => { const el = e.pointerType === 'touch' && e.target.closest && e.target.closest(TAPS); tap = el ? { el, x: e.clientX, y: e.clientY, t: performance.now() } : null; });
    host.addEventListener('pointercancel', () => { tap = null; });
    host.addEventListener('pointerup', (e) => {
      const q = tap; tap = null;
      if (!q || e.pointerType !== 'touch' || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 12 || performance.now() - q.t > 800 || !host.contains(q.el)) return;
      tapped = { key: keyOf(q.el), at: performance.now() };
      own = true; try { (q.el.matches('label') ? q.el.querySelector('input') : q.el).click(); } finally { own = false; }
    });
    host.addEventListener('click', (e) => { const el = !own && e.target.closest && e.target.closest(TAPS); if (el && keyOf(el) === tapped.key && performance.now() - tapped.at < 700) { e.preventDefault(); e.stopPropagation(); } }, true);
    host.addEventListener('click', (e) => {
      const A = app(), s = S();
      let el;
      if ((el = e.target.closest('[data-ptab]'))) { s.plotTab = el.dataset.ptab; plots.render(true); app().simUI(); return; }
      if ((el = e.target.closest('[data-rmsig]'))) { plots.addSignal(el.dataset.rmsig); return; }
      if ((el = e.target.closest('[data-punit]'))) { e.stopPropagation(); unitMenu(el, el.dataset.punit); return; }
      if ((el = e.target.closest('[data-addsig]'))) { e.stopPropagation(); sigMenu(el); return; }
      if ((el = e.target.closest('[data-pact]'))) {
        if (el.dataset.pact === 'clearextra') { extra = []; extraRes = []; plots.render(true); }
        else if (el.dataset.pact === 'field') { s.noField = !s.noField; plots.render(true); }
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
    });
    host.addEventListener('input', (e) => {
      const el = e.target;
      if (el.id === 'plT') { stop(); setT(+el.value / 1000 * tEnd()); }
      else if (el.dataset.hl) { app().setHighlight(+el.value, el.dataset.hd == null ? null : +el.dataset.hd); }
    });
    $('#menu').addEventListener('click', (e) => { const el = e.target.closest('[data-sig]'); if (el) { plots.addSignal(el.dataset.sig); } const u = e.target.closest('[data-pu]'); if (u) plots.setUnit($('#menu').dataset.pkey, u.dataset.pu); else if (e.target.closest('#puOk')) plots.setUnit($('#menu').dataset.pkey, $('#puIn').value.trim()); });
    $('#menu').addEventListener('keydown', (e) => { if (e.target.id === 'puIn' && e.key === 'Enter') { e.preventDefault(); plots.setUnit($('#menu').dataset.pkey, e.target.value.trim()); } });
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
      clickT = setTimeout(() => { clickT = 0; extra.push(drawn.ph ? [pt[0] / (drawn.ph.kx || 1), pt[1] / (drawn.ph.ky || 1)] : pt); if (extra.length > 6) extra.shift(); extraRun = null; plots.render(true); }, 320);
    }, true);
  };
  /** The unit of a signal in the plots: another unit of the same quantity (m³/h → L/min). Only what is drawn changes
   *  (curves, axes, cursors, phase plane, report); the diagram and the simulation keep the unit of the block. */
  plots.setUnit = (key, u) => {
    const A = app(), s = A.signals().find((q) => q.key === key); if (!s) return false;
    const base = s.unit || s.auto, clear = !u || u === base;
    if (!clear && !A.unitRatio(base, u)) { const er = $('#puErr'); if (er) { er.textContent = t('pu_bad', u, base); er.hidden = false; } return false; }
    A.edit(t('act_punit'), () => { const p = P0(); p.du = p.du || {}; if (clear) delete p.du[key]; else p.du[key] = u; if (!Object.keys(p.du).length) delete p.du; });
    const el = $('#menu'); if (el.dataset.kind === 'punit') el.hidden = true;
    return true;
  };
  function unitMenu(anchor, key) {
    const el = $('#menu'), A = app(), s = A.signals().find((q) => q.key === key); if (!s) return;
    if (!el.hidden && el.dataset.kind === 'punit' && el.dataset.pkey === key) { el.hidden = true; return; }
    const base = s.unit || s.auto, cur = s.pu || base, U = BQ.units, b0 = U.parse(base);
    const same = b0.err ? [] : U.CAT.map((c) => c.sym).filter((sym, i, a) => a.indexOf(sym) === i && Math.abs((A.unitRatio(base, sym) || { k: 1 }).k - 1) > 1e-9).slice(0, 10);
    el.innerHTML = `<div class="mh">${esc(t('pu_head'))} · <span style="text-transform:none">${D.nameHTML(s.name)}</span></div><div class="purow"><input id="puIn" type="text" value="${esc(cur)}" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(t('pu_head'))}"><button class="btn sm pri" id="puOk">OK</button></div><div id="puErr" class="puerr" hidden></div>`
      + (same.length ? `<div class="pusug">${same.map((u) => `<button data-pu="${esc(u)}" class="${u === cur ? 'on' : ''}">${esc(u)}</button>`).join('')}</div>` : '')
      + `<button data-pu="" class="${s.pu ? '' : 'on'}">${esc(t('pu_block', base))}</button><div class="punote">${esc(t('pu_note'))}</div>`;
    el.classList.remove('msheet'); el.style.transform = ''; el.hidden = false; el.dataset.kind = 'punit'; el.dataset.pkey = key;
    const r = anchor.getBoundingClientRect();
    el.style.top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - el.offsetHeight - 8)) + 'px';
    el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - el.offsetWidth - 8)) + 'px';
  }
  /** By name, as a dictionary does: accents and capitals do not count, and x2 comes before x10. */
  const byName = (a, b) => D.dispName(a.name).localeCompare(D.dispName(b.name), BQ.lang, { numeric: true, sensitivity: 'base' });
  /** The signals in the order of the list (Franco, 1/1/2027: « no entiendo el orden que le das a las señales » — it was
   *  the one in which the blocks had been created): those plotted, as their curves are; then the others by name, those of
   *  the page first, then those of each box together. [{ head, mark, L: [signal] }] */
  plots.sigGroups = () => {
    const on = plots.sigList(), has = new Set(on.map((s) => s.key)), rest = sigs().filter((s) => s.name && !has.has(s.key)).sort(byName);
    const boxes = [...new Set(rest.map((s) => s.box))].filter(Boolean).sort((a, b) => byName({ name: a }, { name: b })), out = [];
    if (on.length) out.push({ head: esc(t('pl_signals')), L: on });
    const page = rest.filter((s) => !s.box);
    if (page.length) out.push({ head: esc(t('pl_others')), L: page });
    for (const x of boxes) out.push({ head: esc(x.replace(/ · $/, '')), name: true, L: rest.filter((s) => s.box === x).map((s) => Object.assign({}, s, { short: s.name.slice(x.length) })) });
    return out;
  };
  /** Does a signal answer what is typed? Every word, anywhere in its name (with that of its box); V_R1 answers « vr1 » too. */
  const answers = (s, q) => { const N = BQ.search.norm, n = N(s.name) + ' ' + N(D.dispName(s.name)) + ' ' + N(s.name).replace(/[_{}]/g, ''); return N(q).split(' ').every((w) => n.includes(w)); };
  const sigOpen = () => { const el = $('#menu'); return !el.hidden && !!el.querySelector('.siglist'); };
  /** The list: a field to look for a signal, and the signals. It stays open while several are ticked, and no line changes
   *  place meanwhile: the order is the one of the moment it was opened. */
  function sigMenu(anchor) {
    const el = $('#menu');
    if (sigOpen()) { el.hidden = true; return; }
    const G = plots.sigGroups(), row = (s) => `<button data-sig="${esc(s.key)}" role="checkbox"><i class="ck" aria-hidden="true"></i> <span>${label(s.short ? Object.assign({}, s, { name: s.short }) : s)}</span>${s.hidden ? ' <i class="muted">(' + esc(t('pl_state')) + ')</i>' : ''}</button>`;
    el.innerHTML = !G.length ? `<div class="mh">${esc(t('pl_nosignal'))}</div>`
      : `<div class="q-top sigq"><svg class="lico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg><input type="search" id="sigQ" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${esc(t('pl_find'))}" aria-label="${esc(t('pl_find'))}"></div>`
      + `<div class="siglist">${G.map((g) => `<section><div class="mh${g.name ? ' sigbox' : ''}">${g.head}</div>${g.L.map(row).join('')}</section>`).join('')}<p class="signone" hidden></p></div>`;
    el.classList.remove('msheet', 'tabm', 'toolm'); el.style.transform = '';             // (never the sheet of the main menu of a phone)
    el.hidden = false; el.dataset.kind = 'sigs';
    const list = el.querySelector('.siglist'), inp = $('#sigQ'), r = anchor.getBoundingClientRect(), vv = root.visualViewport;
    // (the keyboard of a phone takes half of the screen: the list fits in what is left)
    const place = () => {
      const H = Math.min(window.innerHeight, vv ? vv.height : Infinity);
      if (list) list.style.maxHeight = Math.max(90, Math.min(window.innerHeight - 70, H - 16) - el.querySelector('.sigq').offsetHeight - 14) + 'px';
      el.style.top = Math.max(8, Math.min(r.bottom + 6, H - el.offsetHeight - 8)) + 'px';
      el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - el.offsetWidth - 8)) + 'px';
    };
    if (!list) { place(); return; }
    sigMarks(); place(); if (BQ.vbar) BQ.vbar.sync();
    list.style.minWidth = list.offsetWidth + 'px'; place();                 // (as wide whatever is typed)
    const rows = [...list.querySelectorAll('[data-sig]')], by = new Map(G.flatMap((g) => g.L).map((s) => [s.key, s])), none = list.querySelector('.signone');
    const shown = () => rows.filter((b) => !b.hidden), cur = (b) => { rows.forEach((x) => x.classList.toggle('cur', x === b)); if (b) b.scrollIntoView({ block: 'nearest' }); };
    inp.addEventListener('input', () => {
      const q = inp.value.trim();
      for (const b of rows) b.hidden = !!q && !answers(by.get(b.dataset.sig), q);
      for (const sec of list.querySelectorAll('section')) sec.hidden = !sec.querySelector('[data-sig]:not([hidden])');
      none.hidden = shown().length > 0; none.textContent = t('pl_nofind', q);
      list.scrollTop = 0; cur(q ? shown()[0] : null);
    });
    inp.addEventListener('keydown', (e) => {
      const L = shown(), i = L.findIndex((b) => b.classList.contains('cur'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (L.length) cur(L[i < 0 ? (e.key === 'ArrowDown' ? 0 : L.length - 1) : (i + (e.key === 'ArrowDown' ? 1 : L.length - 1)) % L.length]); }
      else if (e.key === 'Enter') { e.preventDefault(); if (i >= 0) { plots.addSignal(L[i].dataset.sig); inp.select(); } }
    });
    list.addEventListener('mousedown', (e) => { if (e.target.closest('[data-sig]')) e.preventDefault(); });     // (the field keeps the keyboard)
    if (vv) { const f = () => { if (!list.isConnected || el.hidden) vv.removeEventListener('resize', f); else place(); }; vv.addEventListener('resize', f); }
    if (root.matchMedia('(pointer:fine)').matches) inp.focus({ preventScroll: true });       // (on a phone the keyboard would hide the list)
  }
  /** What is ticked in the list, when it is open: it follows the curves, whatever changed them (a click, an undo). */
  function sigMarks() {
    if (!sigOpen()) return;
    const on = new Set(plots.sigList().map((s) => s.key));
    for (const b of $('#menu').querySelectorAll('[data-sig]')) { const v = on.has(b.dataset.sig); b.classList.toggle('on', v); b.setAttribute('aria-checked', v); b.querySelector('.ck').textContent = v ? '☑' : '☐'; }
  }
  const tEnd = () => { const r = app().shown(); return r ? r.opt.tEnd : 10; };
  function renderBars(run) {
    const s = S(), tb = tab();
    $('#pTabs').innerHTML = [['time', t('pt_time')], ['phase', t('pt_phase')]].map(([k, l]) => `<button data-ptab="${k}" class="${tb === k ? 'on' : ''}">${esc(l)}</button>`).join('');
    let h = '';
    if (run && run.sys) {
      if (tb === 'time') h = plots.sigList().map((q) => `<span class="chip"><i style="background:${q.color}"></i>${q.unit ? `<button class="cunit${q.pu ? ' on' : ''}" data-punit="${esc(q.key)}" title="${esc(t('pu_title'))}">${label(q)}</button>` : `<span>${label(q)}</span>`}<button data-rmsig="${esc(q.key)}" aria-label="${esc(t('pl_remove'))}">${BQ.X}</button></span>`).join('') + `<button class="chip add" data-addsig="1">${BQ.PLw} ${esc(t('pl_signal'))}</button>`;
      else if (tb === 'phase') {
        const ph = phaseSigs(run), opt = (sel) => ph.all.filter((q) => q.name).sort((a, b) => (a.box ? 1 : 0) - (b.box ? 1 : 0) || byName(a, b)).map((q) => `<option value="${esc(q.key)}"${sel && sel.key === q.key ? ' selected' : ''}>${esc(labelText(q))}</option>`).join('');
        h = `<label class="axl">x <select data-axis="x">${opt(ph.x)}</select></label><label class="axl">y <select data-axis="y">${opt(ph.y)}</select></label>`
          + (drawn.fieldPossible ? `<button class="chip${s.noField ? '' : ' on'}" data-pact="field">${esc(t('ph_field'))}</button>` : '')
          + (extra.length ? `<button class="chip" data-pact="clearextra">${BQ.Xw} ${esc(t('ph_clear'))}</button>` : '');
      }
    }
    $('#pChips').innerHTML = h;
    sigMarks();
    $('#curBtn').hidden = !(run && run.res && run.sys && tb === 'time');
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
      // one slider for each parameter of the sweep: up to three on one line, four on two lines of two
      const P = BQ.panel, n = run.sws.length, his = run.his || [], key = run.sws.map((w) => w.vs.join(',') + '|' + w.key + '|' + (w.L.unitSrc || '')).join('||') + BQ.lang;
      hl.className = 'plhl n' + n;
      if (hl.dataset.key !== key) { hl.dataset.key = key; hl.innerHTML = run.sws.map((w, d) => `<div class="plc" data-hc="${d}">${P.hlInput(run, 'hl-player-' + d, d)}<b class="hlv" data-hv="${d}">${P.hlValue(run, d)}</b></div>`).join(''); }
      else run.sws.forEach((w, d) => { const c = hl.children[d], i = c.querySelector('input'); if (document.activeElement !== i) i.value = his[d] || 0; c.querySelector('.hlv').innerHTML = P.hlValue(run, d); });
      // (the one whose values are the coloured curves: the slider moved last)
      for (const c of hl.children) c.classList.toggle('fan', n > 1 && +c.dataset.hc === (run.fan || 0));
      hl.classList.toggle('tight', n > 1 && hl.clientWidth > 0 && hl.clientWidth / (n === 3 ? 3 : 2) < 250);
    } else if (hl) hl.remove();
  }

  // ---------------------------------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------------------------------
  const visible = () => host && host.offsetParent !== null && host.clientWidth > 40 && host.clientHeight > 40;
  /** The curve of a sweep that is brought out */
  const hiOf = (run) => run.hi || 0;
  plots.sliders = () => { if (host) renderPlayer(); };
  // A sweep of several parameters: every combination is a curve. Those of the parameter whose slider was moved last
  // (the others being as their sliders say) keep the colours of a sweep of one; the rest stand behind, faint. Each one
  // says its values when it is pointed at, and is brought out by a click.
  const MANY = 40; let SLIM = 400;                                        // (past MANY curves, those behind are drawn with SLIM points at most: the more curves, the fewer)
  const inFan = (run, r) => r.ix.every((i, d) => d === run.fan || i === run.his[d]);
  const swLines = (run, r) => run.sws.map((w, d) => D.nameHTML(w.key) + ' = ' + esc(BQ.fmt(w.vs[r.ix[d]]) + (w.L.unitSrc ? ' ' + w.L.unitSrc : ''))).join('<br>');
  const swName = (run) => run.sws.map((w, d) => D.nameHTML(w.key) + ' = ' + BQ.fmt(w.vs[run.his[d]])).join(', ');
  const flatOf = (run, r) => BQ.simrun.flatIx(r.ix, run.dims);
  const hiRun = (run) => (run.grid ? run.grid.find((r) => r.res && r.res === run.res) || null : null);
  const slimMemo = new WeakMap();
  /** x, y with SLIM points at most: of each stretch, its lowest and its highest, in their order (a peak stays a peak) */
  function slim(X, Y) {
    const n = Y.length;
    if (n <= SLIM) return { x: X, y: Y };
    let m = slimMemo.get(Y); if (m && m.X === X && m.n === SLIM) return m;
    const nb = SLIM >> 1, x = [], y = [];
    for (let b = 0; b < nb; b++) {
      const a = Math.floor(b * n / nb), z = Math.floor((b + 1) * n / nb); let lo = a, hi = a;
      for (let i = a + 1; i < z; i++) { if (Y[i] < Y[lo]) lo = i; if (Y[i] > Y[hi]) hi = i; }
      const i0 = Math.min(lo, hi), i1 = Math.max(lo, hi);
      x.push(X[i0]); y.push(Y[i0]); if (i1 !== i0) { x.push(X[i1]); y.push(Y[i1]); }
    }
    x.push(X[n - 1]); y.push(Y[n - 1]);
    m = { X, x, y, n: SLIM }; slimMemo.set(Y, m); return m;
  }
  let all = false, held = false;
  /** More of the curves of a simulation under way: they alone are drawn again, and not while the reader holds something */
  plots.cost = 0;
  plots.live = () => { if (!host || raf || held) return; raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); };
  plots.render = (force) => {
    all = true;
    if (!host) return;
    if (force) drawn.force = true;
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; drawNow(); });
  };
  plots.resize = () => { if (!host) return; plots.render(true); };
  function resetView(gd) { if (gd) gd._bqFit = gd._bqKeep = gd._bqOut = null; }
  /** The signals hidden with a click in the legend (their keys): they stay hidden when the plots are drawn again. They are
   *  not in the diagram. gd._bqOut: those that were hidden at the last « fit all », which its y axis leaves out. Hiding a
   *  signal does not move the axes: the double click (or the button) does. */
  const hid = new Set();
  function readHidden(gd) {
    for (const d of gd.data) if (d.meta) { if (d.visible === 'legendonly') hid.add(d.meta); else hid.delete(d.meta); }
    BQ.cursors.sync();
  }
  /** What « fit all » goes back to: the whole duration, and in y the curves that are not hidden. */
  function fitView(gd) {
    const v = gd._piFitView || {};
    let lo = Infinity, hi = -Infinity;
    for (const d of gd.data) if (d.visible !== 'legendonly') for (let i = 0; i < d.y.length; i++) { const q = d.y[i]; if (q < lo) lo = q; if (q > hi) hi = q; }
    return { x: v.x, y: isFinite(lo) && isFinite(hi) ? span(lo, hi, 0.08) : v.y };
  }
  /** After a « fit all » the view is no zoom of the reader's: a new result is fitted again, to the same signals. */
  function afterMove(gd, ev) {
    if (!ev || !('yaxis.range' in ev)) return;
    const fl = gd._fullLayout, y = fitView(gd).y;
    if (gd._bqFit && y && same(fl.yaxis.range, y)) { gd._bqFit.y = y.slice(); gd._bqOut = new Set(gd.data.filter((d) => d.visible === 'legendonly').map((d) => d.meta)); }
  }
  /** What the reader set on the plots and that is not in the diagram: the zoom of each one, the trajectories added. It goes
   *  with them to another window and back (js/plotwin.js). */
  plots.handover = () => ({
    views: [...gT, gP].map((gd) => { const f = gd._bqFit, fl = gd._fullLayout; return gd._bqKeep || (f && fl && fl.xaxis && fl.yaxis ? { fit: f, x: fl.xaxis.range, y: fl.yaxis.range, out: [...(gd._bqOut || [])] } : null); }),
    hid: [...hid], extra, kx: drawn.kx, km: drawn.km,
  });
  plots.take = (q) => {
    [...gT, gP].forEach((gd, i) => { resetView(gd); gd._bqKeep = (q && q.views[i]) || null; if (gd._bqKeep && gd._bqKeep.out) gd._bqOut = new Set(gd._bqKeep.out); });
    hid.clear(); for (const k of (q && q.hid) || []) hid.add(k);
    extra = (q && q.extra) || []; extraRes = []; extraRun = null; drawn.kx = q ? q.kx : undefined; drawn.km = q ? q.km : undefined;
  };
  /** Two fingers spread on a trackpad arrive as Ctrl + wheel, which the browser takes for a zoom of the whole
   *  page: over a plot they zoom that plot, about the pointer (the time plots follow each other in x). */
  function pinchZoom(gd) {
    gd.addEventListener('wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const fl = gd._fullLayout;
      if (!fl || !fl.xaxis || !fl.yaxis || !fl._size) return;
      let dy = e.deltaY; if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 400;
      const f = Math.exp(Math.max(-60, Math.min(60, dy)) * 0.01), r = gd.getBoundingClientRect(), z = fl._size;
      const fx = Math.max(0, Math.min(1, (e.clientX - r.left - z.l) / z.w)), fy = Math.max(0, Math.min(1, 1 - (e.clientY - r.top - z.t) / z.h));
      const about = (rg, q) => { const c = rg[0] + q * (rg[1] - rg[0]); return [c + (rg[0] - c) * f, c + (rg[1] - c) * f]; };
      const xr = about(fl.xaxis.range, fx), yr = about(fl.yaxis.range, fy);
      root.Plotly.relayout(gd, { 'xaxis.range[0]': xr[0], 'xaxis.range[1]': xr[1], 'yaxis.range[0]': yr[0], 'yaxis.range[1]': yr[1] });
    }, { passive: false });
  }
  plots.resetViews = () => { [...gT, gP].forEach(resetView); hid.clear(); extra = []; extraRes = []; };
  const same = (a, b) => a && b && Math.abs(a[0] - b[0]) <= 1e-9 * (1 + Math.abs(b[0]) + Math.abs(b[1])) && Math.abs(a[1] - b[1]) <= 1e-9 * (1 + Math.abs(b[0]) + Math.abs(b[1]));
  /** Keep the view the reader zoomed to: the new layout takes the current ranges when they are not the last fit. */
  function keepView(gd, lay, fit) {
    const prev = gd._bqFit, fl = gd._fullLayout, was = gd._bqKeep;
    gd._bqKeep = null;
    if (was) {                                                                 // (the view the same plot had in the other window)
      if (!same(was.x, was.fit.x)) lay.xaxis.range = was.x;
      if (!same(was.y, was.fit.y)) lay.yaxis.range = was.y;
    } else if (prev && fl && fl.xaxis && fl.yaxis && fl.xaxis.type === (lay.xaxis.type || 'linear')) {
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
    const far = plots.sigList().some((q) => q.box) ? 14 : 0;        // (« Tank 1 · qs [L/s] » is long: beside the numbers of the axis, not on them)
    return {
      paper_bgcolor: th.paper, plot_bgcolor: th.paper, font: { color: th.fg, size: 12, family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
      margin: narrow ? { l: 50 + far, r: 8, t: 8, b: 34 } : { l: 58 + far, r: 14, t: 10, b: 38 }, xaxis: Object.assign({}, ax), yaxis: Object.assign({}, ax), showlegend: true, hovermode: 'closest', dragmode: 'zoom',
      hoverlabel: { font: { size: 12 } },
    };
  }
  const axTitle = (txt, th) => ({ text: txt, font: { size: 12, color: th.muted }, standoff: 6 });
  const cursor = (tt, th, on) => ({ type: 'line', x0: tt, x1: tt, xref: 'x', yref: 'paper', y0: 0, y1: 1, line: { color: th.fg, width: 1, dash: 'dot' }, opacity: on ? 0.55 : 0 });
  const tone = () => { const c = document.documentElement.classList; return c.contains('dark') || (c.contains('sepia') && 'sepia'); };
  const swColor = (k, n, dark) => `hsl(${Math.round(215 - 195 * (n > 1 ? k / (n - 1) : 0))}, 78%, ${dark === true ? 64 : dark === 'sepia' ? 36 : 44}%)`;
  /** Legend in the emptiest corner; the top right one holds the Fit buttons, so it is the last choice. */
  function legend(xr, yr, series, log, th, cell) {
    const top = log ? Math.pow(10, xr[1]) : xr[1];
    const corner = root.PlotInteractions.emptiestCorner(xr, yr, series.concat([{ x: [top], y: [yr[1]], w: 4 }]), log);
    const lg = root.PlotInteractions.overlayLegend(corner, { paper: th.paper, grid: th.grid, fontSize: 12 });
    if (!corner.left && corner.top) lg.y = 1 - 40 / Math.max(120, cell.clientHeight - 50);
    return lg;
  }
  const thin = (X, Y, step) => { const x = [], y = []; for (let i = 0; i < X.length; i += step) { x.push(X[i]); y.push(Y[i]); } return { x, y }; };

  function drawNow() { const t0 = performance.now(); drawAll(); plots.cost = performance.now() - t0; }
  function drawAll() {
    const A = app(), s = S(), run = A.shown(), tb = tab();
    if (all || drawn.live !== !!(run && run.live)) renderBars(run); else renderPlayer();
    all = false; drawn.live = !!(run && run.live);
    drawn.cur = null;
    if (!visible()) { drawn.force = true; return; }
    const ok = !!(run && run.res && run.sys);
    // the reading of the cursors stands beside the plots when there is width for it, above them otherwise
    { const pv = $('#pvTime').parentNode, on = BQ.cursors.state.on && ok && tb === 'time', side = on && host.clientWidth >= 760; pv.classList.toggle('curside', side); pv.classList.toggle('curtop', on && !side); pv.classList.toggle('curflat', side && pv.clientHeight < 300); if (!on) $('#curBox').hidden = true; }
    $('#pvTime').hidden = !(ok && tb === 'time'); $('#pvPhase').hidden = !(ok && tb === 'phase');
    const note = $('#pNote');
    note.hidden = ok;
    if (!ok) { note.innerHTML = `<div>${esc(t(A.run && A.run.wait ? 'sj_empty' : 'pl_nothing'))}</div>`; BQ.cursors.sync(); return; }
    host.classList.toggle('stale', A.run !== run && !run.live && !(A.run.wait && !A.simSays()));      // (not for the blink of a simulation that ends at once)
    const th = theme();
    if (tb === 'time') drawTime(run, th);
    else drawPhase(run, th);
    BQ.cursors.sync();
    const size = host.clientWidth + 'x' + host.clientHeight + tb + (tb === 'time' ? drawn.ng : '') + (drawn.cur && BQ.cursors.state.on ? 'c' + $('#curBox').offsetWidth + 'x' + $('#curBox').offsetHeight : '');
    if (size !== lastSize || drawn.force) { lastSize = size; [...gT, gP].forEach((gd) => { if (gd.offsetParent !== null && gd.data) root.Plotly.Plots.resize(gd); }); }
    drawn.force = false; drawn.tab = tb;
    if (drawn.barsStale) { drawn.barsStale = false; renderBars(run); }
  }
  function drawTime(run, th) {
    const s = S(), list = plots.sigList(), te = run.opt.tEnd, dark = th.dark;
    const groups = [];
    for (const q of list) { let g = groups.find((x) => x.unit === q.unit); if (!g) { if (groups.length === 3) g = groups[2]; else { g = { unit: q.unit, sigs: [] }; groups.push(g); } } g.sigs.push(q); }
    if (!groups.length) { drawn.ng = 0; $('#pvTime').hidden = true; $('#pNote').hidden = false; $('#pNote').innerHTML = `<div>${esc(t('pl_none'))}<br><button class="chip add" data-addsig="1">${BQ.PLw} ${esc(t('pl_signal'))}</button></div>`; return; }
    for (const k of hid) if (!list.some((q) => q.key === k)) hid.delete(k);          // (taken off the plots: shown if it is added again)
    // one under the other, the time axes aligned, when there is height for it; side by side on a flat strip
    const row = groups.length > 1 && host.clientWidth >= 330 * groups.length && $('#pvTime').parentNode.clientHeight / groups.length < 165;
    drawn.ng = groups.length + (row ? 'r' : '');
    $('#pvTime').classList.toggle('side', row);
    const runs = run.grid ? run.grid.filter((r) => r.res) : null, hi = hiRun(run), one = list.length === 1;
    const few = runs ? runs.length * list.length <= MANY : true, nf = runs ? run.dims[run.fan] : 0;
    if (runs) SLIM = Math.max(160, Math.min(400, 2 * Math.round(40000 / runs.length)));
    // sampled signals are drawn as stairs; with « n° d'échantillon k » the axis reads k = t / Ts
    const disc = new Map(run.sys.signals.map((z) => [z.idx, !!z.disc])), km = !!(s.model.sim.xk && run.sys.sampled), kx = km ? 1 / run.sys.Ts : 1;
    const xMemo = new Map(), X = (T) => { if (kx === 1) return T; if (!xMemo.has(T)) xMemo.set(T, Float64Array.from(T, (v) => Math.round(v * kx * 1e9) / 1e9)); return xMemo.get(T); };
    const kxChanged = drawn.kx !== undefined && (drawn.kx !== kx || drawn.km !== km);
    drawn.kx = kx; drawn.km = km;
    // (the cells first, all of them: a plot drawn before the next one has its place would take the whole height, then shrink)
    for (let gi = 0; gi < 3; gi++) $('#cT' + gi).hidden = gi >= groups.length;
    groups.forEach((g, gi) => {
      const gd = gT[gi], cell = $('#cT' + gi);
      const narrow = cell.clientWidth < 520, lay = baseLayout(th, narrow), data = [];
      let lo = Infinity, hiV = -Infinity, loIn = Infinity, hiIn = -Infinity;          // (…In: without the signals the last fit left out)
      const ext = (Y, out) => { for (let i = 0; i < Y.length; i++) { const v = Y[i]; if (v < lo) lo = v; if (v > hiV) hiV = v; if (!out) { if (v < loIn) loIn = v; if (v > hiIn) hiIn = v; } } };
      const corner = [];
      for (const q of g.sigs) {
        const unit = q.unit ? ' ' + q.unit : '', nm = label(q), off = hid.has(q.key), out = off && !!gd._bqOut && gd._bqOut.has(q.key);
        // (in a sweep the curves of one signal go together: its name in the legend hides them all; alone, only the one in front)
        const grp = runs && !one ? { legendgroup: q.key } : {}, vis = off ? 'legendonly' : true;
        if (runs) {
          // Those of the coloured parameter, one by one; behind them the others, all those of one colour in a single
          // line with gaps (hundreds of lines would make each move of a slider slow), each point saying whose it is.
          const st = disc.get(q.idx), tip = '<b>' + D.nameHTML(q.name) + '</b><br>%{text}<br>' + (km ? 'k = %{x:.6g}' : 't = %{x:.4g} s') + '<br>%{y:.4g}' + esc(unit) + '<extra></extra>';
          const back = new Map(), frontT = [];
          for (const r of runs) {
            if (r === hi) continue;
            const front = inFan(run, r), Y = app().view(r.res, true).Y[q.idx]; ext(Y, out && !one);
            const xy = few || st ? { x: X(r.res.t), y: Y } : slim(X(r.res.t), Y), col = one ? swColor(r.ix[run.fan], nf, tone()) : q.color, txt = swLines(run, r), k = flatOf(run, r);
            if (front) { frontT.push({ ...grp, visible: one ? true : vis, x: xy.x, y: xy.y, text: Array(xy.x.length).fill(txt), customdata: Array(xy.x.length).fill(k), type: 'scatter', mode: 'lines', line: { color: col, width: 1.2, shape: st ? 'hv' : 'linear' }, opacity: one ? 0.85 : 0.4, showlegend: false, hovertemplate: tip }); continue; }
            let g = back.get(col); if (!g) back.set(col, g = { x: [], y: [], text: [], customdata: [] });
            for (let i = 0; i < xy.x.length; i++) { g.x.push(xy.x[i]); g.y.push(xy.y[i]); g.text.push(txt); g.customdata.push(k); }
            g.x.push(null); g.y.push(null); g.text.push(''); g.customdata.push(-1);
          }
          const behind = [...back].map(([col, g]) => ({ ...grp, visible: one ? true : vis, ...g, type: 'scatter', mode: 'lines', connectgaps: false, line: { color: col, width: 1, shape: st ? 'hv' : 'linear' }, opacity: one ? 0.25 : 0.16, showlegend: false, hovertemplate: tip }));
          data.push(...behind, ...frontT);
        }
        const res = app().view(run.res, true), Y = res.Y[q.idx]; ext(Y, out);
        const name = runs && one ? nm + ' · ' + swName(run) : nm;
        data.push({ ...grp, meta: q.key, visible: vis, x: X(res.t), y: Y, type: 'scatter', mode: 'lines', name, line: { color: runs && one ? swColor(hiOf(run), run.runs.length, tone()) : q.color, width: runs ? 3 : 2.2, shape: disc.get(q.idx) ? 'hv' : 'linear' }, hovertemplate: '<b>' + D.nameHTML(q.name) + '</b><br>' + (hi ? swLines(run, hi) + '<br>' : '') + (km ? 'k = %{x:.6g}' : 't = %{x:.4g} s') + '<br>%{y:.4g}' + esc(unit) + '<extra></extra>' });
        if (!off) corner.push(Object.assign(thin(X(res.t), Y, 12), { w: 1 }));
      }
      const last = row || gi === groups.length - 1, yAll = span(lo, hiV, 0.08), yr = isFinite(loIn) ? span(loIn, hiIn, 0.08) : yAll, xr = [0, te * kx];
      lay.xaxis.range = xr.slice(); lay.yaxis.range = yr.slice();
      lay.xaxis.showticklabels = last; lay.margin.b = last ? lay.margin.b : 10;
      if (last) lay.xaxis.title = axTitle(km ? 'k' : 't [s]', th);
      lay.yaxis.title = axTitle(g.sigs.length === 1 ? label(g.sigs[0]) : g.unit ? '[' + g.unit + ']' : '', th);
      lay.shapes = [cursor(s.t * kx, th, s.t < te - 1e-9 || s.playing)];
      lay.legend = Object.assign(legend(xr, yr, corner, false, th, cell), { tracegroupgap: 0 });
      if (kxChanged) resetView(gd);                       // (another axis: a zoom kept from the old one would mean nothing)
      lay.showlegend = g.sigs.length > 1 || !!runs;
      keepView(gd, lay, { x: xr, y: yr });
      if (gi) lay.xaxis.range = gT[0]._fullLayout.xaxis.range.slice();               // (one time axis for all: a plot added while the others are zoomed is zoomed as they are)
      root.Plotly.react(gd, data, lay, CFG);
      if (!piT) { piT = root.PlotInteractions.install([gd], { linkX: true, texts, getFitView: fitView, claim: (g2, e) => BQ.cursors.claim(g2, e) }); gd._bqIn = true; hookClick(gd); }
      else if (!gd._bqIn) { piT.add(gd); gd._bqIn = true; hookClick(gd); }
      piT.setFitView(gd, { x: xr, y: yAll });
    });
    drawn.cur = { hid, res: app().view(run.res, true), te, kx, km, list, groups: groups.map((g, gi) => ({ gd: gT[gi], cell: $('#cT' + gi), sigs: g.sigs })) };
  }
  /** What the cursors need: the result shown, its duration, the curves plotted and the plot each one is on. */
  plots.curCtx = () => drawn.cur || null;
  function hookClick(gd) { gd.on('plotly_restyle', () => readHidden(gd)); gd.on('plotly_relayout', (ev) => afterMove(gd, ev)); gd.on('plotly_click', (ev) => {
    const pt = ev && ev.points && ev.points[0], run = app().run, k = pt && run && run.grid && typeof pt.customdata === 'number' ? pt.customdata : -1, ix = k >= 0 && k < run.grid.length ? run.grid[k].ix : null;
    // a curve of a sweep that is clicked is brought out: the sliders go to its values
    if (ix && run && run.grid && !run.wait && ix.length === run.dims.length) { app().setCombo(ix.slice()); return; }
    if (S().lay.player && pt && isFinite(pt.x) && gd !== gP) { stop(); setT(+pt.x / (drawn.kx || 1)); }
  }); }

  /** (kx, ky: the axes are in the units shown, the states in SI — shown = SI × k) */
  function fieldData(run, ix, iy, xr, yr, th, kx, ky) {
    const sys = run.sys, X = new Float64Array(2), dx = new Float64Array(2), xs = [], ys = [], NX = 17, NY = 12;
    sys.c.d = sys.d0.slice(); sys.c.tlo = 0; sys.c.thi = Infinity;
    const hx = (xr[1] - xr[0]) / NX, hy = (yr[1] - yr[0]) / NY, tt = Math.min(S().t, run.opt.tEnd);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      const gx = xr[0] + hx * (i + 0.5), gy = yr[0] + hy * (j + 0.5);
      X[ix] = gx / kx; X[iy] = gy / ky;
      sys.rhs(tt, X, dx);
      const u = dx[ix] * kx / hx, v = dx[iy] * ky / hy, L = Math.hypot(u, v);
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
    const runs = run.grid ? run.grid.filter((r) => r.res) : null, hi = hiRun(run), data = [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const ext = (X, Y) => { for (let i = 0; i < X.length; i++) { if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; } };
    // (what is drawn is in the units shown: V(res); the states and the clicks kept for the other trajectories are in SI)
    const V = (r) => app().view(r, true), kx = ph.x.conv || 1, ky = ph.y.conv || 1;
    if (runs) for (const r of runs) ext(V(r.res).Y[ph.x.idx], V(r.res).Y[ph.y.idx]); else ext(V(run.res).Y[ph.x.idx], V(run.res).Y[ph.y.idx]);
    // extra trajectories (started by a click)
    if (!possible) { extra = []; extraRes = []; }
    else if (run.live) extraRes = [];
    else if (extraRun !== run) {
      extraRun = run; extraRes = [];
      const sys = run.sys, keep = Float64Array.from(sys.x0);
      const t0 = performance.now(), o = Object.assign({ tick: () => performance.now() - t0 > 1500 }, run.opt);      // (made in the page: given up when they take long)
      for (const p of extra) { sys.x0[ix] = p[0]; sys.x0[iy] = p[1]; const r = BQ.engine.simulate(sys, o); if (r.cut) { extra = []; extraRes = []; app().toast(t('sj_extra')); break; } extraRes.push(r); }
      sys.x0.set(keep);
    }
    for (const r of extraRes) ext(V(r).Y[ph.x.idx], V(r).Y[ph.y.idx]);
    const xr = span(x0, x1, 0.12), yr = span(y0, y1, 0.12);
    const lay = baseLayout(th, narrow), anim = !!s.lay.player, o = s.lay.ph, X = V(run.res).Y[ph.x.idx], Y = V(run.res).Y[ph.y.idx];
    drawn.phV = 0;
    lay.xaxis.range = xr.slice(); lay.yaxis.range = yr.slice();
    lay.xaxis.title = axTitle(label(ph.x), th); lay.yaxis.title = axTitle(label(ph.y), th);
    // where the view is centred when it follows the point: the equilibrium if there is one, the origin otherwise
    drawn.ph = { x: ph.x, y: ph.y, kx, ky, ref: run.dyn && run.dyn.eq && ix >= 0 && iy >= 0 ? [run.dyn.x[ix] * kx, run.dyn.x[iy] * ky] : [0, 0], half: [Math.max(Math.abs(x1 - x0), 1e-9) / 2, Math.max(Math.abs(y1 - y0), 1e-9) / 2] };
    const follow = anim && o.zoom;
    if (follow) { const z = zoomRange(run); if (z) { lay.xaxis.range = z.x; lay.yaxis.range = z.y; } gP._bqFit = null; }
    else keepView(gP, lay, { x: xr, y: yr });
    if (possible && !s.noField && !follow) data.push(fieldData(run, ix, iy, lay.xaxis.range, lay.yaxis.range, th, kx, ky));
    const c = colors();
    if (runs) {
      // (as against time: those of the coloured parameter one by one, the others behind, one line with gaps for each colour)
      const tip = '%{customdata}<br>' + esc(D.dispName(ph.x.name)) + ' = %{x:.4g}<br>' + esc(D.dispName(ph.y.name)) + ' = %{y:.4g}<extra></extra>', back = new Map(), front = [];
      for (const r of runs) {
        if (r === hi) continue;
        const x = V(r.res).Y[ph.x.idx], y = V(r.res).Y[ph.y.idx], col = swColor(r.ix[run.fan], run.dims[run.fan], tone()), txt = swLines(run, r);
        if (inFan(run, r)) { front.push({ x, y, customdata: Array(x.length).fill(txt), type: 'scatter', mode: 'lines', line: { color: col, width: 1.2 }, opacity: 0.85, showlegend: false, hovertemplate: tip }); continue; }
        let g = back.get(col); if (!g) back.set(col, g = { x: [], y: [], customdata: [] });
        const step = Math.max(1, Math.ceil(x.length / SLIM));
        for (let i = 0; i < x.length; i += step) { g.x.push(x[i]); g.y.push(y[i]); g.customdata.push(txt); }
        g.x.push(null); g.y.push(null); g.customdata.push('');
      }
      for (const [col, g] of back) data.push({ ...g, type: 'scatter', mode: 'lines', line: { color: col, width: 1 }, opacity: 0.25, showlegend: false, hovertemplate: tip });
      data.push(...front);
    }
    extraRes.forEach((r, k) => data.push({ x: V(r).Y[ph.x.idx], y: V(r).Y[ph.y.idx], type: 'scatter', mode: 'lines', name: t('ph_extra'), legendgroup: 'ex', showlegend: k === 0, line: { color: c[4], width: 1.6, dash: 'dash' }, hoverinfo: 'skip' }));
    extraRes.forEach((r) => data.push({ x: [V(r).Y[ph.x.idx][0]], y: [V(r).Y[ph.y.idx][0]], type: 'scatter', mode: 'markers', marker: { color: c[4], size: 7, symbol: 'circle-open', line: { width: 2 } }, showlegend: false, hoverinfo: 'skip' }));
    const col = runs ? swColor(hiOf(run), run.runs.length, tone()) : c[0];
    // animated: the whole trajectory in grey (or not drawn at all: its opacity, so that the axes do not move),
    // and over it, in colour, the part already travelled
    if (anim) data.push({ x: X, y: Y, type: 'scatter', mode: 'lines', line: { color: th.muted, width: 1.2 }, opacity: o.full ? 0.5 : 0, showlegend: false, hoverinfo: 'skip' });
    const part = anim ? travelled(V(run.res), ph.x.idx, ph.y.idx, o.trace ? s.t : -1) : { x: X, y: Y, tx: Array.from(run.res.t, (v) => BQ.fmt(v, 3)) };
    drawn.phTrace = data.length;
    data.push({ x: part.x, y: part.y, type: 'scatter', mode: 'lines', name: esc(t('ph_traj')) + (runs ? ' · ' + swName(run) : ''), line: { color: col, width: runs ? 3 : 2.4 }, text: part.tx, hovertemplate: (hi ? swLines(run, hi) + '<br>' : '') + 't = %{text} s<br>' + esc(D.dispName(ph.x.name)) + ' = %{x:.4g}<br>' + esc(D.dispName(ph.y.name)) + ' = %{y:.4g}<extra></extra>' });
    data.push({ x: [X[0]], y: [Y[0]], type: 'scatter', mode: 'markers', name: 't = 0', marker: { color: th.paper, size: 9, line: { color: col, width: 2.4 } }, hoverinfo: 'skip' });
    if (run.dyn && run.dyn.eq && ix >= 0 && iy >= 0) data.push({ x: [run.dyn.x[ix] * kx], y: [run.dyn.x[iy] * ky], type: 'scatter', mode: 'markers', name: t('ph_eq'), marker: { color: th.fg, size: 10, symbol: 'x-thin', line: { width: 2.4, color: th.fg } }, hovertemplate: esc(t('ph_eq')) + '<br>%{x:.4g} ; %{y:.4g}<extra></extra>' });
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
    const res = A.view(run.res, true), x = A.valueAt(res, p.x.idx, s.t), y = A.valueAt(res, p.y.idx, s.t);
    if (!isFinite(x) || !isFinite(y)) return null;
    const hx = Math.max(Math.abs(x - p.ref[0]) * 1.8, p.half[0] * 0.2), hy = Math.max(Math.abs(y - p.ref[1]) * 1.8, p.half[1] * 0.2);
    return { x: [x - hx, x + hx], y: [y - hy, y + hy] };
  }
  /** What moves with the instant shown: the point, the state vector from the origin, the direction it goes. */
  function phaseFrame(run, th, xr, yr, cell) {
    const A = app(), s = S(), p = drawn.ph, o = s.lay.ph, res = A.view(run.res, true), te = run.opt.tEnd, tt = Math.min(s.t, te);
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
        if (tb === 'time') gT.forEach((gd) => { if (gd.offsetParent !== null && gd.layout && gd.layout.shapes && gd.layout.shapes.length) root.Plotly.relayout(gd, { 'shapes[0].x0': s.t * (drawn.kx || 1), 'shapes[0].x1': s.t * (drawn.kx || 1), 'shapes[0].opacity': s.t < te - 1e-9 || s.playing ? 0.55 : 0 }); });
        else if (tb === 'phase' && drawn.ph && gP.layout && s.lay.player) {
          const o = s.lay.ph, z = o.zoom ? zoomRange(run) : null, fl = gP._fullLayout;
          const xr = z ? z.x : fl.xaxis.range, yr = z ? z.y : fl.yaxis.range, fr = phaseFrame(run, th, xr, yr, gP.parentNode);
          const part = travelled(app().view(run.res, true), drawn.ph.x.idx, drawn.ph.y.idx, o.trace ? s.t : -1);
          root.Plotly.restyle(gP, { x: [part.x], y: [part.y], text: [part.tx] }, [drawn.phTrace]);
          root.Plotly.relayout(gP, Object.assign({ shapes: fr.shapes, annotations: fr.annotations }, z ? { 'xaxis.range': z.x, 'yaxis.range': z.y } : {}));
        }
      } catch (e) { /* the plot is being rebuilt */ }
    }
    const now = performance.now();
    if (!light || now - lastTick > 70) { lastTick = now; BQ.editor.render(); if (s.tab === 'bloc') BQ.panel.render({ soft: true }); }
  }
  plots.setT = setT;
  /** The next image of this window or of the one of the diagram, whichever comes first: a window that is covered has none,
   *  and the animation goes on in the other. */
  function frame(f) {
    const ws = [root]; try { if (root.BQ_PLOTWIN && !root.opener.closed) ws.push(root.opener); } catch (e) { /* this one alone */ }
    const ids = ws.map((w, i) => w.requestAnimationFrame(() => { ws.forEach((q, k) => { if (k !== i) q.cancelAnimationFrame(ids[k]); }); f(); }));
  }
  function play() {
    const s = S(), te = tEnd();
    if (s.t >= te - 1e-9) s.t = 0;
    s.playing = true; playT0 = performance.now();
    renderPlayer();
    const step = () => {
      if (!s.playing) return;
      const now = performance.now(), dt = (now - playT0) / 1000; playT0 = now;
      const nt = s.t + dt * te / 8 * (s.speed || 1);
      if (nt >= te) { s.playing = false; setT(te); plots.render(true); return; }
      setT(nt, true);
      frame(step);
    };
    frame(step);
  }
  function stop() { const s = S(); if (s.playing) { s.playing = false; renderPlayer(); BQ.editor.render(); if (tab() === 'phase') plots.render(true); } }
  plots.stop = stop;
  plots.refreshTexts = () => { [piT, piP].forEach((p) => p && p.refresh && p.refresh()); };
})(window);
