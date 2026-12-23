/* Bloquitos — application: the model, its history, storage, the simulation runs and the page around the
 * diagram (header, palette, menus, examples, files, share link).
 * model = { app, v, name, nid, blocks, wires, params (text), sweep, plots, sim, ui } (cahier §12). */
(function (root) {
  'use strict';
  const BQ = root.BQ, t = (...a) => BQ.t(...a), $ = (s) => document.querySelector(s);
  const esc = BQ.draw.esc;
  const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };

  const app = BQ.app = {
    S: { model: null, sel: [], tab: 'bloc', connect: null, t: Infinity, playing: false, speed: 1, hi: null, sheet: 'half', family: 'src', paramView: null, ed: {}, plotTab: 0 },
    run: null, lastGood: null,
    hist: { undo: [], redo: [], last: null },
  };
  const S = app.S;

  // ---------------------------------------------------------------------------------------------------
  // Model
  // ---------------------------------------------------------------------------------------------------
  app.blank = () => ({
    app: 'bloquitos', v: 1, name: t('untitled'), nid: 1, blocks: [], wires: [], params: '',
    sweep: { on: false, key: '', mode: 'plage', from: 1, to: 10, n: 8, log: false, txt: '' },
    plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '10', method: 'auto', h: '0.01' }, ui: { style: 'temporel', names: true, values: true },
  });
  app.normalize = (m) => {
    const b = app.blank();
    m = Object.assign(b, m);
    m.sweep = Object.assign(app.blank().sweep, m.sweep || {});
    m.sim = Object.assign(app.blank().sim, m.sim || {});
    m.ui = Object.assign(app.blank().ui, m.ui || {});
    m.blocks = (m.blocks || []).filter((x) => BQ.blocks.DEFS[x.type]);
    for (const x of m.blocks) x.p = Object.assign({}, BQ.blocks.DEFS[x.type].p, x.p || {});
    const ids = new Set(m.blocks.map((x) => x.id));
    m.wires = (m.wires || []).filter((w) => ids.has(w.from[0]) && ids.has(w.to[0]));
    if (!m.plots || !m.plots.length) m.plots = [{ id: 'p1', type: 'time', sigs: [] }];
    return m;
  };
  app.block = (id) => S.model.blocks.find((b) => b.id === id);
  app.newId = (p) => (p || 'b') + (S.model.nid++);
  /** A short name for a new signal, unique in the diagram: u, u2…; x, x2…; e, e2…; y, y2… */
  app.autoName = (type) => {
    const base = type === 'src' ? 'u' : type === 'integ' ? 'x' : type === 'sum' ? 'e' : 'y';
    const used = new Set(S.model.blocks.map((b) => b.name));
    for (let i = 1; ; i++) { const n = base + (i > 1 ? i : ''); if (!used.has(n)) return n; }
  };
  app.addBlock = (type, preset, x, y) => {
    const b = BQ.blocks.create(type, preset);
    b.id = app.newId();
    b.x = Math.round(x / 10) * 10; b.y = Math.round(y / 10) * 10;
    b.flip = false; b.unit = '';
    b.name = type === 'ss' ? '' : app.autoName(type);
    S.model.blocks.push(b);
    return b;
  };
  app.removeBlocks = (ids) => {
    const m = S.model, set = new Set(ids);
    m.blocks = m.blocks.filter((b) => !set.has(b.id));
    m.wires = m.wires.filter((w) => !set.has(w.from[0]) && !set.has(w.to[0]));
    for (const p of m.plots) { for (const k of ['sigs']) if (p[k]) p[k] = p[k].filter((s) => !set.has(s.split(':')[0])); }
  };
  /** Does the output of block `from` come after block `to` (so that a wire from → to closes a loop)? */
  app.closesLoop = (from, to) => {
    const m = S.model, seen = new Set([to]), q = [to];
    while (q.length) { const id = q.pop(); if (id === from) return true; for (const w of m.wires) if (w.from[0] === id && !seen.has(w.to[0])) { seen.add(w.to[0]); q.push(w.to[0]); } }
    return false;
  };
  app.connect = (from, to) => {
    const m = S.model;
    m.wires = m.wires.filter((w) => !(w.to[0] === to[0] && w.to[1] === to[1]));
    const w = { id: app.newId('w'), from: from.slice(), to: to.slice() };
    m.wires.push(w);
    const tb = app.block(to[0]);
    if (tb.type === 'sum') {
      const loop = app.closesLoop(from[0], to[0]);
      const s = tb.p.signs.split('');
      if (loop && s[to[1]] !== '-') { s[to[1]] = '-'; tb.p.signs = s.join(''); tb.autoNeg = Object.assign({}, tb.autoNeg, { [to[1]]: true }); app.toast(t('sum_autoneg')); }
    }
    return w;
  };
  /** Add an input to a sum for a wire coming from block `from`: on the side the wire comes from. */
  app.sumAddInput = (sum, fromBlock) => {
    const g = BQ.draw.geom(sum), gs = BQ.draw.geom(fromBlock), pos = BQ.draw.sumPos(sum);
    const dx = (gs.x + gs.w / 2) - (g.x + 20), dy = (gs.y + gs.h / 2) - (g.y + 20);
    let pref = Math.abs(dy) <= 30 ? (dx < 0 ? 180 : dy >= 0 ? 270 : 90) : (dy < 0 ? 90 : 270);
    if (sum.flip) pref = (540 - pref) % 360;
    const order = [0, 45, -45, 90, -90, 135, -135, 180].map((d) => (((pref + d) % 360) + 360) % 360);
    const a = order.find((x) => x !== 0 && !pos.includes(x));
    sum.p.signs += '+';
    sum.pos = pos.concat([a == null ? 180 : a]);
    return sum.p.signs.length - 1;
  };
  app.sumRemoveInput = (sum, i) => {
    const m = S.model, s = sum.p.signs.split(''), pos = BQ.draw.sumPos(sum);
    if (s.length <= 1) return;
    s.splice(i, 1); pos.splice(i, 1);
    sum.p.signs = s.join(''); sum.pos = pos;
    m.wires = m.wires.filter((w) => !(w.to[0] === sum.id && w.to[1] === i));
    for (const w of m.wires) if (w.to[0] === sum.id && w.to[1] > i) w.to[1]--;
  };

  // ---------------------------------------------------------------------------------------------------
  // History: one for the diagram, the parameters and the sweep (cahier §5.4). One step per gesture.
  // ---------------------------------------------------------------------------------------------------
  const H = app.hist;
  app.checkpoint = (label, key) => {
    const now = Date.now();
    if (key && H.last && H.last.key === key && now - H.last.t < 1500) { H.last.t = now; return; }
    H.undo.push({ m: JSON.stringify(S.model), label });
    if (H.undo.length > 200) H.undo.shift();
    H.redo.length = 0;
    H.last = key ? { key, t: now } : null;
  };
  app.endGesture = () => { H.last = null; };
  /** Change the model: app.edit(label, fn, key). `key` groups successive changes into one undo step. */
  app.edit = (label, fn, key, o) => { app.checkpoint(label, key); fn(S.model); app.changed(o); };
  function restore(snap, label, word) {
    S.model = app.normalize(JSON.parse(snap));
    S.sel = S.sel.filter((s) => (s.w ? S.model.wires.some((w) => w.id === s.w) : !!app.block(s.b)));
    S.connect = null; H.last = null;
    app.changed({ hard: true });
    app.toast(t(word, label));
  }
  app.undo = () => { if (!H.undo.length) return; const s = H.undo.pop(); H.redo.push({ m: JSON.stringify(S.model), label: s.label }); restore(s.m, s.label, 'undone'); };
  app.redo = () => { if (!H.redo.length) return; const s = H.redo.pop(); H.undo.push({ m: JSON.stringify(S.model), label: s.label }); restore(s.m, s.label, 'redone'); };

  // ---------------------------------------------------------------------------------------------------
  // Simulation
  // ---------------------------------------------------------------------------------------------------
  app.sweepValues = (sw) => {
    if (sw.mode === 'liste') return [...new Set(String(sw.txt).split(';').map((x) => parseFloat(x.replace(',', '.'))).filter(isFinite))].sort((a, b) => a - b).slice(0, 20);
    const n = Math.max(2, Math.min(20, Math.round(+sw.n) || 2)), lg = sw.log && sw.from > 0 && sw.to > 0;
    return Array.from({ length: n }, (_, i) => +(lg ? sw.from * Math.pow(sw.to / sw.from, i / (n - 1)) : sw.from + (sw.to - sw.from) * i / (n - 1)).toPrecision(4));
  };
  app.simOptions = (pm) => {
    const m = S.model, num = (s, d) => { const r = BQ.params.evalExpr(s, pm.vals); return r.err || r.v.m || !(r.v.s > 0) ? d : r.v.s; };
    return { tEnd: num(m.sim.tEnd, 10), method: m.sim.method, h: num(m.sim.h, 0.01) };
  };
  app.recompute = () => {
    const m = S.model, t0 = performance.now();
    const pm = BQ.params.build(m.params);
    const opt = app.simOptions(pm);
    const run = { pm, opt, errors: [], sys: null, res: null, runs: null, sw: null, dyn: null, blockErr: new Map() };
    const c = BQ.engine.compile(m, { pm, tEnd: opt.tEnd });
    run.errors = c.errors;
    for (const e of c.errors) { if (e.block && !run.blockErr.has(e.block)) run.blockErr.set(e.block, e); if (e.blocks) for (const id of e.blocks) if (!run.blockErr.has(id)) run.blockErr.set(id, e); }
    if (c.sys) {
      run.sys = c.sys;
      const sw = m.sweep, L = sw.on ? pm.defs.get(sw.key) : null;
      if (L && L.isNum && !L.errs.length) {
        const vs = app.sweepValues(sw);
        if (vs.length >= 2) {
          run.sw = { key: sw.key, L, vs };
          run.runs = vs.map((v) => {
            const vals = BQ.params.revalue(pm, { [sw.key]: v });
            const cc = BQ.engine.compile(m, { pm, vals, tEnd: opt.tEnd });
            return cc.sys ? { v, vals, sys: cc.sys, res: BQ.engine.simulate(cc.sys, opt) } : { v, vals, sys: null, res: null };
          });
          if (S.hi == null || S.hi >= vs.length) { let bi = 0; vs.forEach((v, k) => { if (Math.abs(v - L.numVal) < Math.abs(vs[bi] - L.numVal)) bi = k; }); S.hi = bi; }
          const h = run.runs[S.hi];
          run.sys = h.sys || c.sys; run.res = h.res;
        }
      }
      if (!run.res) { run.res = BQ.engine.simulate(c.sys, opt); if (!run.sw) S.hi = null; }
      if (run.res && !run.res.error) run.dyn = BQ.engine.dynamics(run.sys, run.res);
      if (run.res && run.res.error && run.res.error.block) run.blockErr.set(run.res.error.block, { code: 'run_' + run.res.error.code, args: [run.res.error.t], block: run.res.error.block });
      app.lastGood = run;
    }
    run.ms = performance.now() - t0;
    app.run = run;
    if (S.t > opt.tEnd) S.t = opt.tEnd;
  };
  /** During a sweep: which of its runs is the one shown in the diagram, the panel and the thick curve. */
  app.setHighlight = (i) => {
    const run = app.run;
    if (!run || !run.runs) return;
    S.hi = Math.max(0, Math.min(run.runs.length - 1, Math.round(i)));
    const h = run.runs[S.hi];
    if (h.sys && h.res) { run.sys = h.sys; run.res = h.res; run.dyn = h.res.error ? null : BQ.engine.dynamics(h.sys, h.res); }
    BQ.editor.render(); BQ.panel.render({ soft: true }); BQ.plots.render();
  };
  /** The run whose curves are shown: the current one, or the last valid one while there is an error. */
  app.shown = () => (app.run && app.run.res ? app.run : app.lastGood);
  /** Signals of the diagram: [{ key, name, unit, idx, block }] in the order of the blocks. */
  app.signals = () => {
    const r = app.shown();
    if (!r || !r.sys) return [];
    return r.sys.signals.map((s) => {
      const b = app.block(s.block);
      return { key: s.block + ':' + (s.hidden ? 'h:' + s.name : s.k), idx: s.idx, block: s.block, hidden: s.hidden, name: s.name || (b ? t('bt_' + (b.type === 'src' ? 'src' : b.type)) : '?'), unit: s.unit || '' };
    });
  };
  app.signalOf = (key) => app.signals().find((s) => s.key === key);
  /** Value of signal idx at time tt in a result (linear interpolation). */
  app.valueAt = (res, idx, tt) => {
    const T = res.t, Y = res.Y[idx];
    if (!T.length) return NaN;
    let lo = 0, hi = T.length - 1;
    if (tt >= T[hi]) return Y[hi];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T[mid] <= tt) lo = mid; else hi = mid; }
    return T[hi] === T[lo] ? Y[hi] : Y[lo] + (Y[hi] - Y[lo]) * (tt - T[lo]) / (T[hi] - T[lo]);
  };

  /** The same, for display: a value that is only rounding noise next to the size of its signal is shown as 0. */
  app.cleanAt = (res, idx, tt) => {
    const v = app.valueAt(res, idx, tt);
    if (!res._amp) res._amp = new Map();
    if (!res._amp.has(idx)) { let a = 0; const Y = res.Y[idx]; for (let i = 0; i < Y.length; i++) { const q = Math.abs(Y[i]); if (q > a) a = q; } res._amp.set(idx, a); }
    return Math.abs(v) < 1e-9 * res._amp.get(idx) ? 0 : v;
  };

  // ---------------------------------------------------------------------------------------------------
  // Rendering and saving
  // ---------------------------------------------------------------------------------------------------
  let saveT = 0;
  app.changed = (o) => {
    o = o || {};
    app.recompute();
    BQ.editor.render();
    BQ.panel.render(o.hard ? {} : { soft: true });
    BQ.plots.render();
    app.renderHeader();
    clearTimeout(saveT);
    saveT = setTimeout(() => LS.set('bq.model', JSON.stringify(S.model)), 300);
  };
  /** Selection, tab or view changed: nothing to simulate again. */
  app.refresh = (o) => { BQ.editor.render(); BQ.panel.render(o || {}); BQ.plots.render(); app.renderHeader(); };
  app.select = (sel, o) => {
    S.sel = sel ? [sel] : [];
    if (sel && !(o && o.keepTab)) { S.tab = 'bloc'; if (S.sheet === 'min' && (o && o.open)) S.sheet = 'half'; }
    app.refresh();
  };
  app.selBlock = () => (S.sel.length === 1 && S.sel[0].b ? app.block(S.sel[0].b) : null);
  app.selWire = () => (S.sel.length === 1 && S.sel[0].w ? S.model.wires.find((w) => w.id === S.sel[0].w) : null);
  let toastT = 0;
  app.toast = (msg) => { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); };
  app.errText = (e) => (e ? BQ.t('err_' + e.code, ...(e.code === 'unconnected' ? [e.args[0] + 1] : e.args || [])) : '');

  app.renderHeader = () => {
    const u = $('#btnUndo'), r = $('#btnRedo');
    u.disabled = !H.undo.length; r.disabled = !H.redo.length;
    u.title = H.undo.length ? t('undo_what', H.undo[H.undo.length - 1].label) : t('undo_none');
    r.title = H.redo.length ? t('redo_what', H.redo[H.redo.length - 1].label) : t('redo_none');
    const dn = $('#docName');
    if (document.activeElement !== dn) dn.value = S.model.name;
    document.title = (S.model.name ? S.model.name + ' — ' : '') + 'Bloquitos';
    document.querySelectorAll('#langs button').forEach((b) => b.classList.toggle('on', b.dataset.lang === BQ.lang));
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
    $('#tabs').innerHTML = ['bloc', 'params', 'plots', 'sim'].filter((k) => !(k === 'plots' && app.docked())).map((k) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}">${t('tab_' + k)}</button>`).join('');
    $('#app').dataset.sheet = S.sheet;
    $('#app').dataset.paneltab = S.tab;
  };
  app.renderPalette = () => {
    $('#palFam').innerHTML = BQ.blocks.FAMILIES.map((f) => `<button class="${S.family === f ? 'on' : ''}" data-fam="${f}">${t('fam_' + f)}</button>`).join('');
    $('#palStrip').innerHTML = BQ.blocks.PALETTE[S.family].map(([type, preset], i) => {
      const b = Object.assign(BQ.blocks.create(type, preset), { x: 0, y: 0, id: 'pal' });
      const g = BQ.draw.geom(b), sc = Math.min(1, 44 / g.h, 64 / g.w);
      return `<button class="pitem" data-pal="${i}" title="${esc(t(type === 'src' ? 'src_' + preset.kind : 'bt_' + type))}"><svg viewBox="-3 -3 ${g.w + 6} ${g.h + 6}" width="${(g.w + 6) * sc}" height="${(g.h + 6) * sc}" class="pblk">${BQ.draw.shapeSVG(b, g, S.model.ui.style)}${BQ.draw.symbol(b, g, S.model.ui.style)}</svg><span>${esc(t(type === 'src' ? 'src_' + preset.kind : 'bt_' + type))}</span></button>`;
    }).join('');
  };
  /** Wide screens show the plots under the diagram, so that the parameters and the curves are seen together. */
  app.docked = () => window.innerWidth >= 1100 && window.innerHeight >= 640;

  // ---------------------------------------------------------------------------------------------------
  // Files, link, CSV
  // ---------------------------------------------------------------------------------------------------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const fileBase = () => (S.model.name || 'bloquitos').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, '_') || 'bloquitos';
  app.save = () => download(fileBase() + '.bloquitos.json', JSON.stringify(S.model, null, 1));
  app.open = (text, label) => {
    let m;
    try { m = JSON.parse(text); } catch (e) { app.toast(t('file_bad')); return false; }
    if (!m || m.app !== 'bloquitos' || !Array.isArray(m.blocks)) { app.toast(t('file_bad')); return false; }
    app.checkpoint(label || t('act_open'));
    app.load(m);
    return true;
  };
  app.load = (m) => {
    S.model = app.normalize(m);
    S.sel = []; S.connect = null; S.t = Infinity; S.hi = null; S.playing = false; S.plotTab = S.model.ui.plotTab || 'time'; S.msig = null;
    BQ.plots.resetViews();
    app.lastGood = null;
    app.renderPalette();
    app.changed({ hard: true });
    BQ.editor.fit();
  };
  const b64u = (bytes) => { let s = ''; for (const c of bytes) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pipe(bytes, stream) { const r = new Response(new Blob([bytes]).stream().pipeThrough(stream)); return new Uint8Array(await r.arrayBuffer()); }
  app.shareLink = async () => {
    const raw = new TextEncoder().encode(JSON.stringify(S.model));
    let code;
    if (root.CompressionStream) code = 'z' + b64u(await pipe(raw, new CompressionStream('deflate-raw')));
    else code = 'j' + b64u(raw);
    return location.href.split('#')[0] + '#m=' + code;
  };
  app.fromHash = async () => {
    const m = /[#&]m=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return null;
    try {
      const code = m[1], bytes = unb64u(code.slice(1));
      const raw = code[0] === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
      return JSON.parse(new TextDecoder().decode(raw));
    } catch (e) { return null; }
  };
  app.csv = () => {
    const r = app.shown();
    if (!r || !r.res) { app.toast(t('csv_none')); return; }
    const sig = app.signals(), q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    const head = (extra) => extra.concat(['t [s]'], sig.map((s) => s.name + (s.unit ? ' [' + s.unit + ']' : ''))).map(q).join(',');
    const rows = [];
    const body = (res, pre) => { for (let i = 0; i < res.t.length; i++) rows.push(pre.concat([res.t[i]], sig.map((s) => res.Y[s.idx][i])).map((v) => (typeof v === 'number' ? +v.toPrecision(10) : v)).join(',')); };
    if (r.runs) { rows.push(head([r.sw.key])); for (const run of r.runs) if (run.res) body(run.res, [run.v]); }
    else { rows.push(head([])); body(r.res, []); }
    download(fileBase() + '.csv', '\uFEFF' + rows.join('\r\n'), 'text/csv');
  };

  // ---------------------------------------------------------------------------------------------------
  // Menus and windows
  // ---------------------------------------------------------------------------------------------------
  function openMenu(kind, anchor) {
    const el = $('#menu'), m = S.model;
    const item = (act, label, on) => `<button data-act="${act}" class="${on ? 'on' : ''}">${esc(label)}</button>`;
    const sep = '<hr>';
    const fileItems = item('new', t('m_new')) + item('openfile', t('m_open')) + item('save', t('m_save')) + sep + item('share', t('m_share')) + item('csv', t('m_csv'));
    const setItems = `<div class="mh">${esc(t('m_style'))}</div>` + ['temporel', 'laplace', 'din'].map((s) => item('style:' + s, t('style_' + s), m.ui.style === s)).join('') + sep
      + item('toggle:names', (m.ui.names ? '☑ ' : '☐ ') + t('m_names')) + item('toggle:values', (m.ui.values ? '☑ ' : '☐ ') + t('m_values'));
    let html = kind === 'file' ? fileItems : kind === 'settings' ? setItems
      : item('examples', t('examples')) + sep + fileItems + sep + setItems + sep
        + `<div class="mrow">${['en', 'fr', 'es'].map((l) => `<button data-lang="${l}" class="${BQ.lang === l ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}<button data-act="theme">🌗</button></div>`;
    el.innerHTML = html;
    el.hidden = false;
    const r = anchor.getBoundingClientRect();
    el.style.top = Math.min(r.bottom + 6, window.innerHeight - el.offsetHeight - 8) + 'px';
    el.style.left = Math.max(8, Math.min(r.right - el.offsetWidth, window.innerWidth - el.offsetWidth - 8)) + 'px';
  }
  const closeMenu = () => { $('#menu').hidden = true; };
  app.modal = (html) => { $('#mbox').innerHTML = html; $('#modal').hidden = false; };
  app.closeModal = () => { $('#modal').hidden = true; $('#mbox').innerHTML = ''; };
  function examplesWindow() {
    const E = BQ.examples.list();
    app.modal(`<div class="mhead"><h2>${esc(t('examples'))}</h2><button class="hbtn ico" data-act="closemodal">✕</button></div>
      <div class="exgrid">${E.map((e, i) => `<button class="excard" data-example="${i}"><b>${esc(e.title())}</b><span>${esc(e.desc())}</span></button>`).join('')}</div>`);
  }
  async function shareWindow() {
    const url = await app.shareLink();
    app.modal(`<div class="mhead"><h2>${esc(t('m_share'))}</h2><button class="hbtn ico" data-act="closemodal">✕</button></div>
      <p class="muted">${esc(t('share_note'))}</p><textarea class="sharebox" readonly rows="3">${esc(url)}</textarea>
      <div class="mrow2"><button class="btn pri" data-act="copylink">${esc(t('share_copy'))}</button><span class="muted">${url.length} ${esc(t('chars'))}</span></div><div class="qr" id="qr"></div>`);
    app._shareUrl = url;
    try {
      if (!root.qrcode) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const q = root.qrcode(0, 'L'); q.addData(url, 'Byte'); q.make();
      $('#qr').innerHTML = q.createSvgTag({ cellSize: 3, margin: 4, scalable: true });
    } catch (e) { $('#qr').innerHTML = `<span class="muted">${esc(t('share_noqr'))}</span>`; }
  }
  app.action = (act, el) => {
    const m = S.model;
    if (act === 'undo') app.undo();
    else if (act === 'redo') app.redo();
    else if (act === 'examples') examplesWindow();
    else if (act === 'closemodal') app.closeModal();
    else if (act === 'new') { app.checkpoint(t('m_new')); app.load(app.blank()); }
    else if (act === 'openfile') $('#fileIn').click();
    else if (act === 'save') app.save();
    else if (act === 'share') shareWindow();
    else if (act === 'copylink') { try { navigator.clipboard.writeText(app._shareUrl); app.toast(t('copied')); } catch (e) { /* no clipboard */ } }
    else if (act === 'csv') app.csv();
    else if (act === 'theme') { const h = document.documentElement, dark = !h.classList.contains('dark'); h.classList.toggle('dark', dark); h.classList.toggle('light', !dark); LS.set('bq.theme', dark ? 'dark' : 'light'); app.refresh(); }
    else if (act.startsWith('style:')) app.edit(t('m_style'), () => { m.ui.style = act.slice(6); }, null, { hard: true }), app.renderPalette();
    else if (act.startsWith('toggle:')) app.edit(t('m_display'), () => { const k = act.slice(7); m.ui[k] = !m.ui[k]; });
    else if (act === 'zoomin') BQ.editor.zoom(1.25);
    else if (act === 'zoomout') BQ.editor.zoom(0.8);
    else if (act === 'zoomfit') BQ.editor.fit();
    else if (act === 'sheet') { S.sheet = S.sheet === 'full' ? 'half' : S.sheet === 'half' ? 'full' : 'half'; app.refresh(); BQ.plots.resize(); }
    else return false;
    return true;
  };
  app.setLang = (l) => { BQ.lang = l; LS.set('bq.lang', l); document.documentElement.lang = l; if (S.model.name === BQ.tIn('untitled', app._lang0)) S.model.name = t('untitled'); app._lang0 = l; app.renderPalette(); app.refresh(); BQ.plots.refreshTexts(); BQ.plots.render(true); if (app.fs) app.fs.refresh && app.fs.refresh(); };

  // ---------------------------------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------------------------------
  app.init = async () => {
    const q = new URLSearchParams(location.search);
    BQ.lang = q.get('lang') || LS.get('bq.lang') || 'fr';
    if (!['fr', 'en', 'es'].includes(BQ.lang)) BQ.lang = 'fr';
    app._lang0 = BQ.lang;
    document.documentElement.lang = BQ.lang;
    let m = await app.fromHash();
    if (m) history.replaceState(null, '', location.pathname + location.search);
    if (!m) { try { m = JSON.parse(LS.get('bq.model')); } catch (e) { m = null; } }
    // ?ex=pendule opens an example; ?tab=plots opens a tab of the panel
    const exq = BQ.examples.list().find((e) => e.id === q.get('ex'));
    if (exq) m = exq.build();
    if (!m || m.app !== 'bloquitos') m = BQ.examples.list()[0].build();
    S.model = app.normalize(m);
    S.plotTab = S.model.ui.plotTab || 'time';
    S.sheet = 'half';
    if (['bloc', 'params', 'plots', 'sim'].includes(q.get('tab'))) S.tab = q.get('tab');
    BQ.editor.init();
    BQ.panel.init();
    BQ.plots.init();
    app.renderPalette();
    app.changed({ hard: true });
    BQ.editor.fit();

    document.addEventListener('click', (e) => {
      const mb = e.target.closest('[data-menu]');
      if (mb) { const el = $('#menu'); if (!el.hidden && el.dataset.kind === mb.dataset.menu) { closeMenu(); return; } el.dataset.kind = mb.dataset.menu; openMenu(mb.dataset.menu, mb); return; }
      const inMenu = e.target.closest('#menu');
      const lg = e.target.closest('[data-lang]');
      if (lg) { app.setLang(lg.dataset.lang); closeMenu(); return; }
      const ex = e.target.closest('[data-example]');
      if (ex) { app.checkpoint(t('examples')); app.load(BQ.examples.list()[+ex.dataset.example].build()); app.closeModal(); return; }
      const tab = e.target.closest('#tabs [data-tab]');
      if (tab) { S.tab = tab.dataset.tab; if (S.sheet === 'min') S.sheet = 'half'; app.refresh(); return; }
      const fam = e.target.closest('[data-fam]');
      if (fam) { S.family = fam.dataset.fam; app.renderPalette(); return; }
      const a = e.target.closest('.hdr [data-act], #menu [data-act], #modal [data-act], .zoomb [data-act], .ptabs [data-act]');
      if (a && app.action(a.dataset.act, a)) { if (inMenu) closeMenu(); return; }
      if (!inMenu) closeMenu();
      if (e.target.id === 'modal') app.closeModal();
    });
    $('#docName').addEventListener('input', (e) => { app.checkpoint(t('act_rename'), 'docname'); S.model.name = e.target.value; document.title = S.model.name + ' — Bloquitos'; clearTimeout(saveT); saveT = setTimeout(() => LS.set('bq.model', JSON.stringify(S.model)), 300); });
    $('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) f.text().then((txt) => app.open(txt)); e.target.value = ''; });
    $('#stat').addEventListener('click', () => { const e = app.run && app.run.errors[0]; const id = e ? e.block : app.run && app.run.res && app.run.res.error ? app.run.res.error.block : null; if (id) app.select({ b: id }, { open: true }); else if (app.run && app.run.pm.nErr) { S.tab = 'params'; app.refresh(); } });
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      const inField = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
      if (mod && (k === 'z' || k === 'y')) { e.preventDefault(); if (k === 'y' || e.shiftKey) app.redo(); else app.undo(); return; }
      if (e.key === 'Escape') { if (!$('#modal').hidden) app.closeModal(); else if (!$('#menu').hidden) closeMenu(); else if (S.connect) { S.connect = null; app.refresh(); } else if (inField) e.target.blur(); else if (S.sel.length) app.select(null); return; }
      if (inField) return;
      if (BQ.editor.key(e, mod, k)) e.preventDefault();
    }, true);
    document.addEventListener('beforeinput', (e) => { if (e.inputType === 'historyUndo') { e.preventDefault(); app.undo(); } else if (e.inputType === 'historyRedo') { e.preventDefault(); app.redo(); } }, true);
    let wasDocked = app.docked();
    window.addEventListener('resize', () => { const d = app.docked(); if (d !== wasDocked) { wasDocked = d; if (d && S.tab === 'plots') S.tab = 'bloc'; app.refresh(); } BQ.editor.resize(); BQ.plots.resize(); });
    if (root.AppFullscreen) app.fs = root.AppFullscreen.install({ button: $('#fsBtn'), texts: () => ({ fullscreen: t('fullscreen'), exitFullscreen: t('exit_fullscreen'), exitPill: t('exit_pill') }) });
    // palette: a tap adds the block in the middle of the view; dragging it out of the palette places it
    $('#pal').addEventListener('pointerdown', (e) => {
      const it = e.target.closest('[data-pal]');
      if (!it) return;
      const [type, preset] = BQ.blocks.PALETTE[S.family][+it.dataset.pal], x0 = e.clientX, y0 = e.clientY;
      let made = null;
      const mv = (ev) => {
        if (!made && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12 && ev.clientY < $('#pal').getBoundingClientRect().top) {
          app.checkpoint(t('act_add'));
          const p = BQ.editor.toWorld(ev.clientX, ev.clientY);
          made = app.addBlock(type, preset, p.x - 30, p.y - 20);
          S.sel = [{ b: made.id }];
        }
        if (made) { const p = BQ.editor.toWorld(ev.clientX, ev.clientY), g = BQ.draw.geom(made); made.x = Math.round((p.x - g.w / 2) / 10) * 10; made.y = Math.round((p.y - g.h / 2) / 10) * 10; BQ.editor.render(); }
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        if (made) { S.tab = 'bloc'; app.changed({ hard: true }); return; }
        // (the finger scrolled the palette, or slid away: nothing is added)
        if (ev.type === 'pointercancel' || Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12) return;
        app.checkpoint(t('act_add'));
        const c = BQ.editor.freeSpot();
        const b = app.addBlock(type, preset, c.x, c.y);
        S.sel = [{ b: b.id }]; S.tab = 'bloc';
        app.changed({ hard: true });
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    $('#palStrip').addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.currentTarget.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    // the panel is as wide as its content needs; the bar between it and the diagram is dragged to change that
    const split = $('#split'), panelEl = $('#panel');
    const setW = (w) => { if (w) panelEl.style.setProperty('--panel-w', Math.round(w) + 'px'); else panelEl.style.removeProperty('--panel-w'); };
    setW(+LS.get('bq.panelw') || 0);
    split.addEventListener('pointerdown', (e) => {
      split.setPointerCapture(e.pointerId); split.classList.add('on');
      const mv = (ev) => { setW(Math.max(300, Math.min(window.innerWidth * 0.6, window.innerWidth - ev.clientX))); BQ.plots.resize(); };
      const up = () => { split.classList.remove('on'); split.removeEventListener('pointermove', mv); split.removeEventListener('pointerup', up); LS.set('bq.panelw', String(panelEl.getBoundingClientRect().width)); app.refresh(); };
      split.addEventListener('pointermove', mv); split.addEventListener('pointerup', up);
    });
    split.addEventListener('dblclick', () => { setW(0); LS.set('bq.panelw', ''); app.refresh(); });
    // the sheet of the phone: its bar is dragged up and down
    const grab = $('#grab');
    grab.addEventListener('pointerdown', (e) => {
      const y0 = e.clientY; let moved = false;
      grab.setPointerCapture(e.pointerId);
      const mv = (ev) => { const dy = ev.clientY - y0; if (Math.abs(dy) > 24) { moved = true; S.sheet = dy < 0 ? (S.sheet === 'min' ? 'half' : 'full') : (S.sheet === 'full' ? 'half' : 'min'); app.refresh(); BQ.plots.resize(); grab.removeEventListener('pointermove', mv); } };
      const up = () => { grab.removeEventListener('pointermove', mv); grab.removeEventListener('pointerup', up); if (!moved) { S.sheet = S.sheet === 'min' ? 'half' : S.sheet === 'half' ? 'full' : 'min'; app.refresh(); BQ.plots.resize(); } };
      grab.addEventListener('pointermove', mv); grab.addEventListener('pointerup', up);
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => app.init());
  else app.init();
})(window);
