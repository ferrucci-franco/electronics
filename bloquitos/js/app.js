/* Bloquitos — application: the model, its history, storage, the simulation runs and the page around the
 * diagram (header, palette, menus, examples, files, share link).
 * model = { app, v, name, nid, blocks, wires, notes (Text blocks: js/notes.js), params (text), sweep, plots, sim, ui,
 *           defs (what is inside the boxes: js/sub.js) } (cahier §12).
 * S.root is the diagram, S.path the ids of the boxes one has entered, S.model what is on the page: the diagram itself or,
 * inside a box, a view of it whose blocks, wires, notes and parameters are those of the box. What concerns the whole
 * diagram (its file, its history, its simulation) uses S.root. The simulation runs on the diagram with its boxes opened
 * (run.flat): its signals are named « box/block:output », and app.locSignals gives those of the blocks on the page. */
(function (root) {
  'use strict';
  const BQ = root.BQ, t = (...a) => BQ.t(...a), $ = (s) => document.querySelector(s);
  const esc = BQ.draw.esc;
  const MEM = root.BQ_DEMO ? new Map() : null;               // (inside the animated guide nothing kept by the browser is read or written: index.html, js/demo.js)
  const LS = MEM ? { get: (k) => (MEM.has(k) ? MEM.get(k) : null), set: (k, v) => { MEM.set(k, String(v)); return true; } } : { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { LS.full = /quota/i.test(e && e.name); return false; /* private mode, or no room left */ } } };

  const app = BQ.app = {
    S: { model: null, root: null, path: [], sel: [], tab: 'bloc', connect: null, place: null, lay: { dock: 'bottom', last: 'bottom', panel: true, dockH: 0, dockW: 0, player: false, ph: { full: true, trace: true, vec: true, dvec: true, zoom: false } }, t: Infinity, playing: false, speed: 1, hi: null, sheet: 'half', family: 'src', paramView: null, ed: {}, plotTab: 0 },
    run: null, lastGood: null, tabs: [], tabIdx: 0,
    hist: { undo: [], redo: [], last: null },
  };
  const S = app.S;

  // ---------------------------------------------------------------------------------------------------
  // Model
  // ---------------------------------------------------------------------------------------------------
  app.blank = () => ({
    app: 'bloquitos', v: 1, name: t('untitled'), nid: 1, blocks: [], wires: [], notes: [], params: '',
    sweep: { on: false, key: '', mode: 'plage', from: 1, to: 10, n: 8, log: false, txt: '' },
    plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '10', method: 'auto', h: '0.01', Ts: '0.1' }, ui: { style: 'temporel', names: true, values: true, units: true, si: true },
  });
  app.normalize = (m) => {
    const b = app.blank(), si = m.ui && m.ui.si;            // (read before the fields of a new diagram fill the gaps: a file may have no ui)
    m = Object.assign(b, m);
    m.sweep = Object.assign(app.blank().sweep, m.sweep || {});
    m.sim = Object.assign(app.blank().sim, m.sim || {});
    m.ui = Object.assign(app.blank().ui, m.ui || {});
    m.defs = m.defs && typeof m.defs === 'object' && !Array.isArray(m.defs) ? m.defs : {};
    m.blocks = (m.blocks || []).filter((x) => !BQ.sub.isPort(x));
    for (const k of Object.keys(m.defs)) { const d = m.defs[k]; if (!d || !Array.isArray(d.blocks)) delete m.defs[k]; else Object.assign(d, { name: String(d.name == null ? k : d.name), params: String(d.params || ''), nid: +d.nid || 1 }); }
    BQ.sub.within(m, () => { for (const d of Object.values(m.defs)) part(d, m); part(m, m); });
    BQ.sub.tidy(m);
    // A diagram from before the numbers of the blocks were converted to SI (js/dims.js): it follows the rule of today
    // when that changes nothing of it; otherwise it goes on giving the results it gave, and says so (app.siBar)
    if (typeof si !== 'boolean') { try { m.ui.si = !BQ.dims.matters(m); } catch (ex) { m.ui.si = false; } }
    if (m.ui.wu !== 'block' && m.ui.wu !== 'si') delete m.ui.wu;                 // the units on the wires (js/wirelab.js): none unless asked
    if (!m.plots || !m.plots.length) m.plots = [{ id: 'p1', type: 'time', sigs: [] }];
    if (BQ.eqtool) { const q = BQ.eqtool.clean(m.eq, m.params); if (q) m.eq = q; else delete m.eq; }   // the sheets of the equation tool (js/eqtool.js)
    if (BQ.paper) m.paper = BQ.paper.clean(m.paper);           // the report as a piece of work to hand in (js/paper.js)
    return m;
  };
  /** The blocks, wires and notes of the diagram m, or of the interior m of one of the boxes of rt. */
  function part(m, rt) {
    m.blocks = m.blocks.filter((x) => x && BQ.blocks.DEFS[x.type] && (x.type !== 'sub' || rt.defs[x.def]));
    for (const x of m.blocks) { BQ.reader.fix(x); x.p = Object.assign({}, BQ.blocks.DEFS[x.type].p, x.type === 'ss' ? BQ.blocks.ssMigrate(x.p || {}) : x.p || {}); if (x.view !== undefined) BQ.blocks.fnViewFit(x); }   // (js/reader.js: the fields of a source, a number given as a number…)
    const ids = new Set(m.blocks.map((x) => x.id));
    m.wires = (m.wires || []).filter((w) => ids.has(w.from[0]) && ids.has(w.to[0]));
    for (const w of m.wires) { delete w.mx; delete w.my; if (w.via && !(Array.isArray(w.via) && w.via.every((v) => typeof v === 'number' && isFinite(v)))) delete w.via; }
    m.notes = root.TextNote.cleanList(m.notes);                 // Text blocks: no part in the simulation (js/notes.js)
  }
  app.block = (id) => S.model.blocks.find((b) => b.id === id);
  /** The block of a signal, wherever it is (« b2/i4 »: inside a box) */
  app.gblock = (id) => { const r = app.shown() || app.run; return (r && r.flat.byId.get(id)) || S.root.blocks.find((b) => b.id === id); };
  /** The name of a block of the page in the whole diagram, and the signal [block, output] of the page as the simulation knows it */
  app.gid = (id) => BQ.sub.pfx(S.path) + id;
  app.gkey = (src) => { const k = app.gid(src[0]) + ':' + src[1], r = app.shown() || app.run, a = r && r.flat.alias.get(k); return a ? a.join(':') : k; };
  /** The block of the page that a block of the whole diagram is, or that holds it; null when it is not in what is seen */
  const loc = app.loc = (id) => { const p = BQ.sub.pfx(S.path); return id && id.startsWith(p) ? id.slice(p.length).split('/')[0] : null; };
  /** The page goes on a diagram, or on the interior of its box at the end of a path */
  app.setRoot = (rt, path) => {
    S.root = rt; S.path = [];
    for (const id of path || []) { if (BQ.sub.at(rt, S.path.concat(id))) S.path.push(id); else break; }
    S.model = S.path.length ? BQ.sub.view(rt, BQ.sub.at(rt, S.path)) : rt;
  };
  /** The key of the original one is in, null on the main diagram */
  app.curDef = () => (S.path.length ? BQ.sub.boxAt(S.root, S.path).def : null);
  app.newId = (p) => (p || 'b') + (S.model.nid++);
  /** A short name for a new signal, unique in the diagram: u, u2…; x, x2…; e, e2…; y, y2… */
  app.autoName = (type, p) => {
    const base = type === 'src' ? 'u' : type === 'env' ? BQ.blocks.ENV_NAME[BQ.blocks.envQ(p || {})] : type === 'integ' ? 'x' : type === 'sum' ? 'e' : 'y';
    const used = new Set(S.model.blocks.map((b) => b.name));
    for (let i = 1; ; i++) { const n = base + (i > 1 ? i : ''); if (!used.has(n)) return n; }
  };
  app.addBlock = (type, preset, x, y) => {
    const b = BQ.blocks.create(type, preset);
    b.id = app.newId();
    b.x = Math.round(x / 10) * 10; b.y = Math.round(y / 10) * 10;
    b.flip = false; b.unit = type === 'env' ? BQ.blocks.envUnit(b.p)[0] : '';
    if (type === 'sub') {
      // (preset: a block of a library { lib }, or one that is already in the diagram { def }: linked to it)
      b.def = S.root.defs[b.p.def] ? b.p.def : BQ.sub.take(S.root, b.p.lib || 'new', app.curDef()); b.p = {};
      b.name = BQ.sub.uniq(S.root.defs[b.def].name || t('bt_sub'), new Set(S.model.blocks.map((q) => q.name)));
    } else if (BQ.sub.isPort(b)) b.name = BQ.sub.uniq(type === 'inp' ? 'u' : 'y', new Set(BQ.sub.portNames(S.model, type)));
    else b.name = type === 'ss' ? '' : app.autoName(type, b.p);
    S.model.blocks.push(b);
    return b;
  };
  app.removeBlocks = (ids) => {
    const m = S.model, set = new Set(ids), k = app.curDef(), gone = (s) => set.has(app.loc(s.split(':')[0]));
    if (k) BQ.sub.dropPorts(S.root, k, set);
    m.blocks = m.blocks.filter((b) => !set.has(b.id));
    m.wires = m.wires.filter((w) => !set.has(w.from[0]) && !set.has(w.to[0]));
    for (const p of m.plots) { for (const k of ['sigs']) if (p[k]) { const n = p[k].length; p[k] = p[k].filter((s) => !gone(s)); if (n && !p[k].length) delete p.manual; } }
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
    pref = BQ.draw.baseAngle(sum, pref);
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
    H.undo.push({ m: JSON.stringify(S.root), label });
    if (H.undo.length > 200) H.undo.shift();
    for (let n = H.undo.reduce((a, q) => a + q.m.length, 0); n > 4e7 && H.undo.length > 1;) n -= H.undo.shift().m.length;     // (a diagram with a long table of data in it: the oldest steps go first)
    H.redo.length = 0;
    H.last = key ? { key, t: now } : null;
  };
  app.endGesture = () => { H.last = null; };
  /** Change the model: app.edit(label, fn, key). `key` groups successive changes into one undo step. */
  app.edit = (label, fn, key, o) => { app.checkpoint(label, key); fn(S.model); app.changed(o); };
  // (`all`: a step that took the whole diagram away, its report and its equations too — they come back with it)
  function restore(snap, label, word, all) {
    const paper = S.root.paper, eq = S.root.eq;              // (what is written for the report, or in the equation tool, is not part of the history of the diagram)
    app.setRoot(app.normalize(JSON.parse(snap)), S.path);
    if (!all) {
      if (paper) S.root.paper = paper;
      if (eq) S.root.eq = eq; else delete S.root.eq;
    }
    S.sel = S.sel.filter((s) => (s.n ? S.model.notes.some((n) => n.id === s.n) : s.w ? S.model.wires.some((w) => w.id === s.w) : !!app.block(s.b)));
    S.connect = null; H.last = null;
    app.changed({ hard: true });
    app.toast(t(word, label));
  }
  app.undo = () => { if (!H.undo.length) return; const s = H.undo.pop(); H.redo.push({ m: JSON.stringify(S.root), label: s.label, all: s.all }); restore(s.m, s.label, 'undone', s.all); };
  app.redo = () => { if (!H.redo.length) return; const s = H.redo.pop(); H.undo.push({ m: JSON.stringify(S.root), label: s.label, all: s.all }); restore(s.m, s.label, 'redone', s.all); };

  // ---------------------------------------------------------------------------------------------------
  // Simulation
  // ---------------------------------------------------------------------------------------------------
  // What is computed is in js/simrun.js; when it runs and where, in js/simjob.js.
  const SR = BQ.simrun, sweepOf = app.sweepOf = SR.sweepOf;
  // (the curves of a sweep are kept and drawn, all of them: half as many where memory is short)
  try { if (root.matchMedia && root.matchMedia('(pointer:coarse)').matches) SR.MAXRUNS = 256; } catch (ex) { /* */ }
  app.recompute = (go) => {
    const t0 = performance.now(), p = BQ.simrun.prepare(S.root), { pm, opt } = p;
    const run = { pm, gpm: pm, opt, errors: p.errors, loops: p.loops, flat: p.flat, units: p.units, gunits: p.gunits, sys: p.sys, res: null, runs: null, sw: null, dyn: null, wait: '', unitWarn: new Map(), blockErr: new Map(), shape: shapeOf(p.flat) };
    if (p.sims.length) {
      const got = BQ.simjob.plan(p, BQ.simrun.keyOf(p), go);
      if (p.sws) { run.sws = p.sws; run.dims = p.dims; run.count = p.count; run.over = !!p.over; }
      if (p.sw) {
        // the combination brought out: for each parameter the value nearest to the one it has in the diagram; and the
        // parameter whose values are the coloured curves (S.fan: the one whose slider was moved last)
        const sig = p.sws.map((w) => w.box + '\n' + w.name + '\n' + w.vs.length).join('|');
        if (S.hi == null || !S.his || S.hsig !== sig) { S.his = p.sws.map((w) => { let bi = 0; w.vs.forEach((v, k) => { if (Math.abs(v - w.at) < Math.abs(w.vs[bi] - w.at)) bi = k; }); return bi; }); if (!(S.fan < p.sws.length) || S.hsig == null || S.hsig.split('|').length !== p.sws.length) S.fan = 0; S.hsig = sig; }
        S.fan = Math.max(0, Math.min(p.sws.length - 1, S.fan || 0));
        run.sw = p.sws[S.fan]; S.hi = S.his[S.fan];
      } else { S.hi = null; S.his = null; S.hsig = null; S.fan = 0; }
      if (got.ask) run.ask = p.sims.filter((q) => !q.base).length;
      if (got.out) {
        withRuns(run, p, got.out);
        if (got.part) { run.part = got.part; if (run.grid) { S.his = run.his.slice(); S.hi = run.hi; } }
        run.ms = got.ms;
        if (run.res && !run.res.error) run.dyn = dynOf(run);
        app.lastGood = run;
      } else { run.wait = got.wait; run.p = p; }
    } else BQ.simjob.stop();
    onPage(run);
    for (const e of run.errors) { if (e.block && !run.blockErr.has(e.block)) run.blockErr.set(e.block, e); if (e.blocks) for (const id of e.blocks) if (!run.blockErr.has(id)) run.blockErr.set(id, e); }
    if (run.res && run.res.error && run.res.error.block) run.blockErr.set(run.res.error.block, { code: 'run_' + run.res.error.code, args: [run.res.error.t], block: run.res.error.block });
    if (run.units) for (const w of run.units.warns) if (!run.unitWarn.has(w.block)) run.unitWarn.set(w.block, w);
    if (run.ms === undefined) run.ms = performance.now() - t0;
    app.run = run; app.live = null;
    { const j = BQ.simjob.job(); if (run.wait === 'busy' && j && j.seen) makeLive(); }
    // without the animation bar, the instant shown is the end of the run, whatever its duration becomes: kept as a
    // number, it would be left in the middle of the curves as soon as the simulation is made longer
    S.t = S.lay.player ? Math.min(S.t, opt.tEnd) : Infinity;
  };
  /** The results out of p (simrun.prepare) put in run: those of a sweep, and the one brought out. When that one has not been
   *  computed (a sweep under way, or stopped), the last that has takes its place: run.hi. */
  function withRuns(run, p, out) {
    const all = p.sims.map((q, i) => Object.assign({}, q, { res: out[i].res, out: out[i] }));
    let h = all[0];
    if (p.sw) {
      run.grid = all.filter((q) => !q.base); run.sws = p.sws; run.dims = p.dims;
      let his = S.his && S.his.length === p.dims.length ? S.his : p.dims.map(() => 0);
      h = run.grid[SR.flatIx(his, p.dims)];
      if (!h.res) { const b = all.find((q) => q.base); if (b && b.res) h = b; else { const k = lastDone(run.grid); if (k >= 0) { his = SR.ixOf(k, p.dims); h = run.grid[k]; } } }
      fanOf(run, his);
    }
    run.sys = h.sys || p.sys; run.res = h.res; run.out = h.out;
  }
  /** Of all the runs of a sweep (run.grid), those drawn in colour: the values of one parameter (run.sw, the one whose
   *  slider was moved last), the others being as the sliders say (run.his). run.runs, run.hi: as with one parameter. */
  function fanOf(run, his) {
    const f = Math.max(0, Math.min(run.sws.length - 1, S.fan || 0)), dims = run.dims;
    run.his = his.slice(); run.fan = f; run.sw = run.sws[f]; run.hi = his[f];
    run.runs = run.sw.vs.map((v, i) => Object.assign({}, run.grid[SR.flatIx(his.map((x, d) => (d === f ? i : x)), dims)], { v }));
  }
  const lastDone = (L) => { let k = L.length - 1; while (k >= 0 && !L[k].res) k--; return k; };
  /** The curves of the simulation under way, as far as they go: app.live, drawn in the place of the old ones */
  function makeLive() {
    const out = BQ.simjob.soFar(); if (!out) return false;
    const run = Object.assign({}, app.run, { live: true }); withRuns(run, run.p, out);
    if (!run.res) return false;
    app.live = run; return true;
  }
  let liveAt = 0;
  /** More points have come: drawn now and then, so that drawing takes a tenth of the time at most. */
  app.simLive = () => { const t1 = performance.now(); if (t1 - liveAt < Math.max(250, 10 * BQ.plots.cost) || !app.run || app.run.wait !== 'busy') return; liveAt = t1; if (makeLive()) BQ.plots.live(); };
  const renderRun = () => { BQ.editor.render(); BQ.panel.render({ soft: true }); BQ.plots.render(); app.renderHeader(); if (BQ.envwin) BQ.envwin.refresh(); };
  // a simulation made beside the page has ended: if it is the one waited for, it is shown
  let waiting = [];
  const settled = () => { const w = waiting; waiting = []; for (const f of w) f(); };
  BQ.simjob.onEnd(() => { app.recompute(); renderRun(); if (!app.run.wait || app.run.wait === 'stale') settled(); });
  /** « Simuler »: the diagram as it is now, however long it takes. */
  app.simulate = () => { app.recompute(true); renderRun(); if (!app.run.wait) settled(); };
  app.stopSim = () => { BQ.simjob.stop(true); app.recompute(); renderRun(); settled(); };
  /** Once the curves are those of the diagram: at once, or after the simulation that is missing. → false when it was stopped */
  app.upToDate = () => {
    if (!app.run.wait) return Promise.resolve(true);
    const p = new Promise((r) => waiting.push(r));
    if (app.run.wait === 'stale') app.simulate();
    return p.then(() => !app.run.wait && !app.run.part);
  };
  /** What is said of the simulation while the curves are not those of the diagram: { kind, text }, or null. A short
   *  one is not announced. */
  app.simSays = () => {
    const w = app.run && app.run.wait, j = BQ.simjob.job();
    if (w === 'stale' && app.run.sws && !app.run.over) return { kind: 'stale', text: t('sj_many', BQ.panel.swCount(app.run) + BQ.panel.swTime(app.run.count)) };        // (a sweep of many simulations waits to be asked for)
    if (w === 'stale') return { kind: 'stale', text: t(app.shown() ? 'sj_stale' : 'sj_none') };
    if (app.run && app.run.part) return { kind: 'part', text: app.partText() };
    return w === 'busy' && j && j.seen ? { kind: 'busy', text: j.free ? t('sj_busy', Math.floor(100 * j.done)) : t('sj_here'), done: j.free ? j.done : null } : null;
  };
  /** Of a simulation that was stopped with the button: as far as it went */
  app.partText = () => { const q = app.run.part, te = app.run.opt.tEnd; return app.run.grid ? t('sj_partsw', q.done, app.run.grid.length) : t('sj_part', app.secs(q.t), app.secs(te)); };
  /** The signals plotted against time whose samples hide something (res.miss, js/engine.js): { key, html, dt: the Δt to take,
   *  0 when it would make too many points }, or null. Put away with its cross, it stays away until something else is hidden. */
  const DTMAX = 1e5; let dtShut = '';
  app.dtSays = () => {
    const r = app.run;
    if (!r || r.wait || !r.res || r.res.error || (S.plotTab || 'time') !== 'time') return null;
    const all = r.grid ? r.grid.map((q) => q.res).filter(Boolean) : [r.res], L = BQ.plots.sigList().map((s) => [s, Math.min(...all.map((q) => (q.miss && q.miss[s.idx]) || Infinity))]).filter((x) => x[1] < Infinity);
    if (!L.length) return null;
    // (a round number just under it: 1, 2 or 5)
    const need = Math.min(...L.map((x) => x[1])) * 1.05, p = Math.pow(10, Math.floor(Math.log10(need))), m = need / p, dt = +((m >= 5 ? 5 : m >= 2 ? 2 : 1) * p).toPrecision(1), many = r.opt.tEnd / dt > DTMAX;
    const key = [app.tabIdx, S.root.sim.dt, r.opt.tEnd, L.map((x) => x[0].key)].join();
    if (dtShut === key) return null;
    const names = L.slice(0, 2).map((x) => BQ.draw.nameHTML((x[0].box || '') + BQ.draw.dispName(x[0].name))).join(', ') + (L.length > 2 ? ' +' + (L.length - 2) : '');
    return { key, dt: many ? 0 : dt, html: esc(t(many ? 'dt_many' : 'dt_big', '\u0001', app.secs(dt))).replace('\u0001', () => names) };
  };
  /** A time as one says it: 0,5 µs */
  app.secs = (v) => { const u = [[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']], q = u.find((x) => v >= 0.1 * x[0]) || u[3]; return BQ.fmt(+(v / q[0]).toPrecision(4), 4) + ' ' + q[1]; };
  app.useDt = () => { const q = app.dtSays(); if (!q || !q.dt) return; app.edit(t('act_simcfg'), () => { S.root.sim.dt = String(q.dt); }); if (app.run.wait === 'stale') app.simulate(); };
  const PLAY = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M7 4.500v15l12.500-7.500z"/></svg>', HALT = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect fill="currentColor" x="5.500" y="5.500" width="13" height="13" rx="1.500"/></svg>';
  const SHUT = () => `<button class="sbx" data-act="dtshut" aria-label="${esc(t('dt_shut'))}" title="${esc(t('dt_shut'))}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>`;
  let partShut = null;                                                   // (the stopped simulation whose notice over the curves was put away)
  /** The state of the simulation beside the diagram and above the plots, and its button. all: also what depends on it there. */
  app.simUI = (all) => {
    const q = app.simSays(), kind = q ? q.kind : '', btn = $('#simBtn'), can = kind === 'stale' || kind === 'part' || (kind === 'busy' && q.done != null);
    const face = `${kind === 'busy' ? HALT : PLAY}<span>${esc(t(kind === 'busy' ? 'sj_stop' : 'sj_run'))}</span>`, act = kind === 'busy' ? 'simstop' : 'simrun';
    const moved = btn && btn.hidden === can;
    if (btn) { btn.hidden = !can; if (btn.dataset.act !== act || !btn.firstChild || btn.dataset.l !== BQ.lang) { btn.innerHTML = face; btn.dataset.act = act; btn.dataset.l = BQ.lang; } btn.className = 'simbtn ' + kind; }
    const d = q ? null : app.dtSays();
    for (const bar of [$('#simBar'), BQ.plotwin.el('#simBar')]) if (bar) {
      if (d) {
        const k = 'dt' + d.key + d.dt + BQ.lang; bar.hidden = false; bar.className = 'simbar dt';
        if (bar.dataset.k !== k) { bar.dataset.k = k; bar.innerHTML = `<div class="sbox"><span class="sbt">${d.html}</span>${d.dt ? `<button class="simbtn" data-act="usedt">${esc(t('dt_use', app.secs(d.dt)))}</button>` : ''}${SHUT()}</div>`; }
        continue;
      }
      bar.hidden = !q || (kind === 'part' && partShut === app.run.part); bar.className = 'simbar ' + kind;
      const key = act + can + (kind === 'part') + BQ.lang;
      if (bar.dataset.k !== key) { bar.dataset.k = key; bar.innerHTML = `<div class="sbox"><span class="sbt"></span><button class="simbtn ${kind}" data-act="${act}"${can ? '' : ' hidden'}>${face}</button>${kind === 'part' ? SHUT() : ''}<i class="sbp"></i></div>`; }
      if (q) { bar.querySelector('.sbt').textContent = q.text; bar.querySelector('.sbp').style.width = q.done != null ? (100 * q.done).toFixed(1) + '%' : '0'; }
    }
    BQ.editor.status();
    if (moved && BQ.notes) BQ.notes.render();                            // (the folded notes stand under the status)
    if (all) BQ.plots.render();
  };
  /** Does an expression written on the page use the parameter that the sweep changes? */
  app.sweptBy = (src) => { const I = BQ.expr.IDC, here = S.path.join('/'); return ((app.run && app.run.sw && app.run.sws) || []).filter((w) => w.box === here && new RegExp('(^|[^' + I + '0-9])' + w.name + '($|[^' + I + '0-9])').test(src)); };
  app.swept = (src) => app.sweptBy(src).length > 0;
  /** The states about the equilibrium; those of a block in a box are named with it. Computed once for a result (by the
   *  worker, when it is the one that ran). */
  const dynOf = (run) => { const o = run.out; if (o.dyn === undefined) o.dyn = BQ.engine.dynamics(run.sys, o.res); return o.dyn && Object.assign({}, o.dyn, { states: run.sys.states.map((z) => (run.flat.boxes ? BQ.sub.full(run.flat, z.block, z.name) : z.name)) }); };
  /** Inside a box, or on a diagram that has some, what the simulation found is told in terms of the blocks of the page:
   *  an error inside a box is on that box. run.pm becomes the parameters of the box one is in, with their values there. */
  function onPage(run) {
    const F = run.flat, p = BQ.sub.pfx(S.path), u = run.gunits, L = app.loc;
    if (!F.boxes) return;
    const sc = F.scopes.get(p);
    if (sc) { run.pm = sc.pm; if (run.grid) for (const q of run.grid.concat(run.runs)) { const z = q.flat.scopes.get(p); if (z) q.vals = z.vals; } }
    run.errors = run.errors.map((e) => Object.assign({}, e, { flat: e.block, block: L(e.block) }, e.via ? { via: null, args: [viaName(F, e.via)] } : {}, e.blocks ? loopHere(e) : {}));
    for (const r of [run.res, ...(run.grid || []).map((q) => q.res)]) for (const e of r ? [r.error, r.stopped].concat(r.warnings) : []) if (e) { if (e.flat === undefined) e.flat = e.block || ''; e.block = L(e.flat); }
    if (!u) return;
    run.units = {
      si: u.si, sig: u.sig, scale: (id, k, ast) => u.scale(p + id, k, ast), unitOf: (id, k) => u.unitOf(p + id, k), inUnit: (id, i) => u.inUnit(p + id, i), bare: (id, k) => u.bare(p + id, k),
      // (a box or a port shows a signal in the unit of the block it comes from)
      of: (id, k) => { const key = p + id + ':' + (k || 0); if (!F.alias.has(key)) return u.of(p + id, k); const a = F.alias.get(key), r = a ? u.of(a[0], a[1]) : { conv: 1, unit: '', auto: '' }; return Object.assign({}, r, { unit: '', auto: r.unit || r.auto }); },
      warns: u.warns.map((w) => Object.assign({}, w, { flat: w.block, block: L(w.block) })).filter((w) => w.block),
    };
  }
  /** The blocks of the page a loop goes through (a box, for those inside it), and its wires that are drawn there */
  const loopHere = (q) => ({ blocks: [...new Set(q.blocks.map(app.loc).filter(Boolean))], wires: (q.wires || []).filter((w) => w.to[0] === app.gid(app.loc(w.to[0]) || '?')).map((w) => ({ from: w.from, to: [app.loc(w.to[0]), w.to[1]] })) });
  const viaName = (F, id) => { const b = F.byId.get(id); return b ? BQ.sub.full(F, id, BQ.panel.blockLabel(b)) : id; };
  /** During a sweep: which of its runs is the one shown in the diagram, the panel and the thick curve. */
  app.setHighlight = (i, d) => {
    const run = app.run, src = app.live && app.live.grid ? app.live : run;
    if (!src || !src.grid || !S.his) return;
    d = d == null || !(d >= 0 && d < src.dims.length) ? S.fan : +d;
    const his = S.his.slice(); his[d] = Math.max(0, Math.min(src.dims[d] - 1, Math.round(i)));
    app.setCombo(his, d);
  };
  /** The same, all the parameters at once (a curve that was clicked). fan: the parameter whose values take the colours. */
  app.setCombo = (his, fan) => {
    const run = app.run;
    if (fan != null) S.fan = fan;
    if (app.live && app.live.grid) { S.his = his.slice(); S.hi = his[S.fan]; if (makeLive()) BQ.plots.live(); BQ.plots.sliders(); return; }
    if (!run || !run.grid) return;
    let k = SR.flatIx(his, run.dims);
    if (run.part && !run.grid[k].res) { k = lastDone(run.grid); his = SR.ixOf(k, run.dims); }           // (stopped before that one)
    S.his = his.slice(); S.hi = his[S.fan];
    const h = run.grid[k]; fanOf(run, his);
    if (h.sys && h.res) { run.sys = h.sys; run.res = h.res; run.out = h.out; run.dyn = h.res.error ? null : dynOf(run); }
    BQ.editor.render(); BQ.panel.render({ soft: true }); BQ.plots.render();
  };
  /** The run whose curves are shown: the current one; or, while a value is being typed and does not make sense
   *  yet, the last valid one of the same diagram. Once blocks or wires changed, old curves are not shown — unless they
   *  only wait for a simulation that takes long: the last ones stay then, and are said to be old (app.simSays). */
  const shapeOf = (m) => m.blocks.map((b) => b.id + b.type).join(',') + '|' + m.wires.map((w) => w.from.join(':') + '>' + w.to.join(':')).join(',');
  app.shown = () => (app.run && app.run.res ? app.run : app.live ? app.live : app.lastGood && (app.run && app.run.wait) ? app.lastGood : app.lastGood && app.lastGood.shape === shapeOf(app.run ? app.run.flat : S.root) ? app.lastGood : null);
  /** Signals of the diagram: [{ key, name, unit, idx, block }] in the order of the blocks. */
  app.signals = () => {
    const r = app.shown();
    if (!r || !r.sys) return [];
    return r.sys.signals.filter((s) => s.block !== '#0').map((s) => {
      const b = r.flat.byId.get(s.block), g = (app.run && app.run.wait ? r : app.run || r).gunits, si = !!(g && g.si), u = s.hidden ? (si ? { conv: 1 / BQ.dims.factor(s.unit), auto: '' } : null) : si ? g.of(s.block, s.k) : s.k === 0 && g ? g.of(s.block) : null, box = b && b._pre ? r.flat.names.get(b._pre) : '';
      // (in SI: the outputs of a block of equations have their own units, and a signal shown in another unit than the SI one always says which)
      if (si && !s.hidden) s = Object.assign({}, s, { unit: u.unit || (u.conv !== 1 ? u.auto : '') });
      // conv: the number computed (SI) × conv is the number shown, in the unit written on the block. auto: the unit found
      const key = s.block + ':' + (s.hidden ? 'h:' + s.name : s.k), pv = app.plotUnit(key, s.unit || (u ? u.auto : '') || '');
      // pu, pk: the unit chosen for this signal in the plots, and the factor from the number shown elsewhere to the one plotted
      return { pu: pv ? pv.unit : '', pk: pv ? pv.k : 1, key: s.block + ':' + (s.hidden ? 'h:' + s.name : s.k), idx: s.idx, block: s.block, hidden: s.hidden, box, name: box + (s.name || (b ? t('bt_' + (b.type === 'src' || b.type === 'env' ? 'src' : b.type)) : '?')), unit: s.unit || '', conv: u ? u.conv : 1, auto: u ? u.auto : '' };
    });
  };
  /** The signals of the blocks of the page, those a box or a port of the page passes on included: [{ block, k, idx, hidden… }] */
  app.locSignals = () => {
    const r = app.shown(); if (!r || !r.sys) return [];
    if (!r.flat.boxes) return r.sys.signals;
    const p = BQ.sub.pfx(S.path), out = [], by = new Map(), here = (id) => id.startsWith(p) && !id.slice(p.length).includes('/');
    for (const q of r.sys.signals) { if (!q.hidden) by.set(q.block + ':' + q.k, q); if (here(q.block)) out.push(Object.assign({}, q, { block: q.block.slice(p.length) })); }
    for (const [key, a] of r.flat.alias) { const i = key.lastIndexOf(':'), id = key.slice(0, i), q = a && here(id) && by.get(a.join(':')); if (q) out.push(Object.assign({}, q, { block: id.slice(p.length), k: +key.slice(i + 1) })); }
    return out;
  };
  /** The unit chosen for a signal in the plots (model.plots[0].du[key]), when it measures the same quantity as the
   *  signal's own unit `base`: { unit, k } with plotted = shown × k. Null otherwise (no choice, or not the same quantity;
   *  °C and K are never converted into each other: the app knows no offset). */
  app.plotUnit = (key, base) => {
    const du = S.root && S.root.plots && S.root.plots[0] && S.root.plots[0].du, u = du && du[key];
    return u ? app.unitRatio(base, u) : null;
  };
  app.unitRatio = (base, u) => {
    if (!u || !base || u === base) return null;
    const a = BQ.units.parse(base), b = BQ.units.parse(u);
    if (/bool/.test(base) !== /bool/.test(u)) return null;                // (0 or 1 is not an angle, nor a percentage)
    if (a.err || b.err || a.d.some((x, i) => Math.abs(x - b.d[i]) > 1e-9) || !(b.f > 0) || /°C/.test(base) !== /°C/.test(u)) return null;
    return { unit: u, k: a.f / b.f };
  };
  /** The units of the diagram as it is now (null when « Check the units » is off): of a block, its findings */
  app.unitInfo = (id) => (app.run && app.run.units ? app.run.units.of(id) : null);
  app.unitWarns = (id) => (app.run && app.run.units ? app.run.units.warns.filter((w) => w.block === id) : []);
  /** What is written on the wires: '' nothing, 'block', 'si'. A diagram from before the SI rule has no signal in SI to show. */
  app.wireMode = () => { const u = S.root.ui, w = u.wu || ''; return w === 'si' && !u.si ? 'block' : w; };
  /** The units of the signal [block of the page, output] (js/dims.js, wire); null when nothing can be said of it (switched off, not read) */
  app.wireUnit = (src) => {
    const run = app.run, F = run && run.flat; if (!F) return null;
    // (« Check the units » off, in a diagram from before: nothing was deduced for the simulation; it is here, for this alone)
    if (!run.gunits && run.wunits === undefined) { try { run.wunits = BQ.dims.infer(F, run.gpm); } catch (ex) { run.wunits = null; } }
    const g = run.gunits || run.wunits, key = app.gid(src[0]) + ':' + src[1];
    if (!g || !g.wire) return null;
    let a = [app.gid(src[0]), src[1]];
    if (F.alias.has(key)) { a = F.alias.get(key); if (!a) return { block: '', si: g.si ? '' : null, bare: false, why: { block: app.gid(src[0]), nowire: true } }; }
    const b = F.byId.get(a[0]);
    return a[0] === '#0' || !b || b.off ? null : g.wire(a[0], a[1]);
  };
  /** Why the unit of a wire is not known, in words */
  app.wireWhy = (q) => {
    const F = app.run.flat, b = F.byId.get(q.why.block), nm = b ? (b.name ? BQ.sub.full(F, q.why.block, b.name) : viaName(F, q.why.block)) : '?';
    return q.why.bad ? t('wu_bad', q.block) : q.why.nowire ? t('wu_nowire', nm) : t('wu_none', nm);
  };
  app.unitText = (w) => BQ.dims.text(w, BQ.lang);
  /** What a number written in a field of a block is multiplied by to be in SI (js/dims.js), and the unit it is written in */
  app.unitScale = (b, key) => (app.run && app.run.units && app.run.units.si ? app.run.units.scale(b.id, key) : 1);
  /** The bar of a diagram from before the SI rule: what differs, and the button that applies the rule. « Leave it »
   *  puts the bar away for good; the menu keeps the way to change. */
  app.siBar = () => {
    const el = $('#siBar'), m = S.model, on = !!m && m.ui.si === false && !m.ui.siKeep && !app.demo;
    el.hidden = !on;
    el.innerHTML = on ? `<span>${esc(t('si_old'))}</span><div><button class="btn sm" data-act="tosi">${esc(t('si_go'))}</button><button class="btn sec sm" data-act="keepsi">${esc(t('si_keep'))}</button></div>` : '';
  };
  /** The blocks without a unit for which one was found: [[block, unit]] */
  app.unitFills = () => (app.run && app.run.units ? S.model.blocks.filter((b) => !BQ.sub.TYPES.includes(b.type)).map((b) => [b, app.run.units.of(b.id).auto]).filter((x) => x[1]) : []);
  /** A result as it is shown: the signals whose block asks for another unit than the SI one (Pa → bar) are
   *  converted, the others are the very arrays of the result. What computes (the engine, the field of the phase
   *  plane, the curve of a block) reads the result itself. */
  app.view = (res, plot) => {
    if (!res || !res.Y) return res;
    const sg = app.signals().map((s) => (plot && s.pu ? Object.assign(s, { conv: s.conv * s.pk }) : s)).filter((s) => s.conv !== 1 && isFinite(s.conv) && res.Y[s.idx]), key = (plot ? 'p ' : '') + sg.map((s) => s.idx + '*' + s.conv).join(' ');
    if (!key) return res;
    if (plot) { if (res._viewP && res._viewP.key === key) return res._viewP.v; const Yp = res.Y.slice(); for (const s of sg) Yp[s.idx] = Float64Array.from(res.Y[s.idx], (v) => v * s.conv); const vp = Object.assign(Object.create(res), { Y: Yp, _amp: null, _view: null }); Object.defineProperty(res, '_viewP', { value: { key, v: vp }, writable: true, enumerable: false, configurable: true }); return vp; }
    if (res._view && res._view.key === key) return res._view.v;
    const Y = res.Y.slice();
    for (const s of sg) Y[s.idx] = Float64Array.from(res.Y[s.idx], (v) => v * s.conv);
    const v = Object.assign(Object.create(res), { Y, _amp: null, _view: null });
    Object.defineProperty(res, '_view', { value: { key, v }, writable: true, enumerable: false, configurable: true });
    return v;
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
    app.siBar();
    if (BQ.envwin) BQ.envwin.refresh();
    if (app.run.wait !== 'busy') settled();
    clearTimeout(saveT);
    saveT = setTimeout(app.store, 300);
  };
  /** How something is looked at changed (the curve of a « Fonction » block): it is kept with the model and can be
   *  undone, but nothing of it is simulated, so the simulation is not run again and the plots stay as they are. */
  app.viewed = (o) => { BQ.panel.render(o && o.hard ? {} : { soft: true }); app.renderHeader(); clearTimeout(saveT); saveT = setTimeout(app.store, 300); };
  /** Selection, tab or view changed: nothing to simulate again. */
  app.refresh = (o) => { BQ.editor.render(); BQ.panel.render(o || {}); BQ.plots.render(); app.renderHeader(); };
  /** Something was selected or put down: the panel shows its settings — unless the tree is open, which marks it (js/tree.js). */
  app.toSel = () => { if (S.tab !== 'tree') S.tab = 'bloc'; };
  app.select = (sel, o) => {
    if (S.outSel && !(sel && sel.b === S.outSel.b && o && o.keepTab)) S.outSel = null;      // (one signal of a block: only the tree selects it)
    S.sel = sel ? [sel] : [];
    if (sel && !(o && o.keepTab)) { if (o && o.open) S.tab = 'bloc'; else app.toSel(); if (S.sheet === 'min' && (o && o.open)) S.sheet = 'half'; }
    app.refresh();
  };
  /** The phone layout, where the panel is a sheet over the diagram (same condition as in css/style.css). There, a
   *  tap on a block only selects it: the sheet stays as it is, and « Réglages » in the bar of the block, or a
   *  double tap, opens it (asked by Franco, 25/12/2026: it used to come up at every tap). */
  const PHONE = window.matchMedia('(max-width:899px) and (orientation:portrait), (max-width:560px)');
  app.phone = () => PHONE.matches;
  /** The heights of the sheet: its bar alone, half, and the whole screen (the header is put away: asked by Franco
   *  from an iPhone, 01/01/2027, and no height between the two last ones). */
  const SHEETS = ['min', 'half', 'full'];
  /** Are the settings of the selected block in view? */
  app.settingsShown = () => S.tab === 'bloc' && (app.phone() ? S.sheet !== 'min' : S.lay.panel);
  /** The sheet that comes up takes the lower part of the diagram: the block whose settings it shows is brought back
   *  into what is left, above the blue bar, if it is not there. */
  app.reveal = reveal;
  function reveal(b) {
    if (!b || S.sheet === 'full') return;
    const r = $('#diag').getBoundingClientRect(), v = BQ.editor.view(), g = BQ.draw.geom(b), c = $('#ctx').getBoundingClientRect(), row = document.querySelector('.statrow').getBoundingClientRect();
    const top = Math.max(0, row.bottom - r.top) + 26, bot = (c.height ? c.top - r.top : r.height) - 24, x0 = v.x + g.x * v.k, x1 = v.x + (g.x + g.w) * v.k, y0 = v.y + g.y * v.k, y1 = v.y + (g.y + g.h) * v.k;
    const dx = x0 < 14 ? 14 - x0 : x1 > r.width - 14 ? r.width - 14 - x1 : 0;
    const dy = bot - top < y1 - y0 ? top - y0 : y1 > bot ? bot - y1 : y0 < top ? top - y0 : 0;
    if (dx || dy) { BQ.editor.view({ k: v.k, x: v.x + dx, y: v.y + dy }); }
  }
  /** Double click (or double tap) on a block: its properties, wherever the panel was. */
  app.openBlock = (id, focus) => {
    S.sel = [{ b: id }]; S.tab = 'bloc';
    if (!S.lay.panel) { S.lay.panel = true; saveLay(); }
    if (S.sheet === 'min') S.sheet = 'half';
    app.refresh(); BQ.editor.resize(); BQ.plots.resize();
    if (app.phone()) reveal(app.block(id));
    if (focus) { const f = document.querySelector('#pbody input.fld:not([disabled]), #pbody textarea'); if (f) { f.focus({ preventScroll: true }); if (f.select && f.tagName === 'INPUT') f.select(); } }
  };
  /** The same for a Text block: its form in the panel (focus: the caret in its text). */
  app.openNote = (id, focus) => {
    S.sel = [{ n: id }]; S.tab = 'bloc';
    if (!S.lay.panel) { S.lay.panel = true; saveLay(); }
    if (S.sheet === 'min') S.sheet = 'half';
    app.refresh(); BQ.editor.resize(); BQ.plots.resize();
    if (focus) { const f = document.querySelector('#pbody textarea.tn-src'); if (f) { f.focus({ preventScroll: true }); f.select(); } }
  };
  app.selBlock = () => (S.sel.length === 1 && S.sel[0].b ? app.block(S.sel[0].b) : null);
  app.selNote = () => (S.sel.length === 1 && S.sel[0].n ? S.model.notes.find((n) => n.id === S.sel[0].n) : null);
  app.selWire = () => (S.sel.length === 1 && S.sel[0].w ? S.model.wires.find((w) => w.id === S.sel[0].w) : null);
  let toastT = 0;
  app.toast = (msg) => { if (BQ.plotwin.active()) { BQ.plotwin.say(msg); return; } const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); };
  /** The algebraic loops of the diagram: those that could not be solved (refused when the diagram is read, or
   *  left without solution during the run) and those that are solved at each evaluation. */
  app.loops = () => {
    const run = app.run, open = [], solved = [];
    if (run) {
      for (const e of run.errors) if (e.code === 'algloop') open.push({ blocks: e.blocks || [], wires: e.wires || [] });
      const ls = run.sys && run.sys.loops ? run.sys.loops : run.loops || [], bad = run.res && run.res.error && run.res.error.loop != null ? run.res.error.loop : -1;
      for (const L of ls) (L.k === bad ? open : solved).push(run.flat.boxes ? loopHere(L) : { blocks: L.blocks, wires: L.wires });
    }
    return { open, solved, n: open.length + solved.length };
  };
  /** Are the loops drawn in orange? One that is not solved: yes, without being asked. Solved ones: when the
   *  user asks (the button beside the state of the simulation). The choice is forgotten when the loops change kind
   *  or when another diagram is shown. */
  app.loopsShown = () => {
    const L = app.loops(), key = app.tabIdx + (L.open.length ? ':open' : L.solved.length ? ':solved' : ':none');
    if (app.loopKey !== key) { app.loopKey = key; app.loopAsk = null; }
    return L.n > 0 && (app.loopAsk != null ? app.loopAsk : L.open.length > 0);
  };
  app.toggleLoops = () => { const on = app.loopsShown(); app.loopAsk = !on; app.refresh(); };
  /** « In Tank 1: », for what happens in a box that is not the one on the page */
  const inBox = (e) => { const i = e.flat ? e.flat.lastIndexOf('/') + 1 : 0, p = e.flat ? e.flat.slice(0, i) : ''; return !e.flat || p === BQ.sub.pfx(S.path) || !app.run ? '' : i ? t('sb_in', String(app.run.flat.names.get(p) || '').replace(/ · $/, '')) + ' ' : t('sb_out') + ' '; };
  // (the block itself, not the box it is seen through from outside)
  const freeAt = (e) => (e && e.code === 'unconnected' ? e.flat ? BQ.sub.boxAt(S.root, e.flat.split('/')) : e.block ? app.block(e.block) : null : null);
  const boxOf = (e) => { const b = freeAt(e); return b && b.type === 'sub' ? b : null; };
  /** What the run says of a result that may be wrong, though it went to its end (res.warnings) */
  app.warnText = (w, lang, key) => { const F = app.run.flat, id = w.flat || w.block, b = F.byId.get(id), T = (k, ...a) => (lang ? BQ.tIn(k, lang, ...a) : t(k, ...a)); return T((key || 'warn_run_') + w.code, b ? BQ.sub.full(F, id, b.name ? BQ.draw.dispName(b.name) : T(BQ.blocks.labelKey(b.type, b.p))) : '?', BQ.fmt(w.t, 3)); };
  /** The signal whose resets pile up, where the run stopped for that */
  app.stopName = (s) => (s.name ? BQ.draw.dispName(s.name) : t('bt_integ'));
  /** The same sentence as markup: the name of the signal with its index */
  app.stopHTML = (txt, s) => (s.name ? esc(txt).replace(esc(app.stopName(s)), () => BQ.draw.nameHTML(s.name)) : esc(txt));
  app.errText = (e) => ((freeAt(e) || {}).type === 'outp' ? inBox(e) + t('sb_outfree', freeAt(e).name || '?') : boxOf(e) ? ((b) => inBox(e) + t('sb_unconn', BQ.sub.within(S.root, () => BQ.blocks.DEFS.sub.ins(b))[e.port] || '?', b.name || t('bt_sub')))(boxOf(e)) : e ? inBox(e) + BQ.t('err_' + e.code + (e.code === 'algloop' && e.why ? '_' + e.why : ''), ...(e.code === 'unconnected' ? [e.args[0] + 1] : e.via && app.block(e.via) ? [BQ.panel.blockLabel(app.block(e.via))] : e.args || [])) : '');

  app.renderHeader = () => {
    const u = $('#btnUndo'), r = $('#btnRedo');
    u.disabled = !H.undo.length; r.disabled = !H.redo.length;
    u.title = H.undo.length ? t('undo_what', H.undo[H.undo.length - 1].label) : t('undo_none');
    r.title = H.redo.length ? t('redo_what', H.redo[H.redo.length - 1].label) : t('redo_none');
    document.title = (S.root.name ? S.root.name + ' — ' : '') + 'Bloquitos';
    const bar = $('#tabbar'), html = app.tabs.map((tb, k) => { const nm = k === app.tabIdx ? S.root.name : tb.model.name; return `<div class="ctab${k === app.tabIdx ? ' on' : ''}" data-ctab="${k}" role="tab" title="${esc((nm || t('untitled')) + '\n' + t('tab_tip'))}"><span class="ctab-name">${esc(nm || t('untitled'))}</span><button class="ctab-x" data-ctabx="${k}" title="${esc(t('tab_close'))}" aria-label="${esc(t('tab_close'))}">${BQ.X}</button></div>`; }).join('');
    if (bar.dataset.html !== html && !bar.querySelector('input')) { bar.dataset.html = html; bar.innerHTML = html; const on = bar.querySelector('.ctab.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    $('#tabAdd').title = t('m_new');
    document.querySelectorAll('#langs button').forEach((b) => b.classList.toggle('on', b.dataset.lang === BQ.lang));
    document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
    $('#tabs').innerHTML = ['bloc', 'params', 'plots', 'sim', 'tree'].filter((k) => !(k === 'plots' && (app.wide() || BQ.plotwin.on()))).map((k) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}">${t('tab_' + k)}</button>`).join('');
    $('#app').dataset.sheet = S.sheet;
    { const pb = $('#plotsBtn'), show = !app.wide() && !BQ.plotwin.on() && !(S.tab === 'plots' && S.sheet !== 'min'); pb.hidden = !show; pb.title = t('plots_show'); $('#app').classList.toggle('haspb', show); }
    { const [dn, up] = document.querySelectorAll('#sheetCtl button'); dn.disabled = S.sheet === 'min'; up.disabled = S.sheet === 'full'; dn.title = t('sheet_down'); up.title = t('sheet_up'); dn.setAttribute('aria-label', t('sheet_down')); up.setAttribute('aria-label', t('sheet_up')); }
    $('#app').dataset.paneltab = S.tab;
    const wide = app.wide();
    $('#app').classList.toggle('nopanel', !S.lay.panel);
    // where the plots stand and whether the panel shows: three buttons of the header, always at the same place
    const lc = $('#layCtl'), cur = S.lay.dock === 'max' ? S.lay.last : S.lay.dock;
    for (const b of lc.children) {
      const k = b.dataset.lay, on = k === 'panel' ? !!S.lay.panel : wide && cur === k && !BQ.plotwin.on();
      b.hidden = k !== 'panel' && !wide;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.title = k === 'panel' ? t(S.lay.panel ? 'panel_hide' : 'panel_show') : t('dock_' + k) + (on ? ' — ' + t('dock_hide_click') : '');
    }
    const mx = document.querySelector('[data-dockpos=max]');
    if (mx) { mx.classList.toggle('on', S.lay.dock === 'max'); mx.title = t(S.lay.dock === 'max' ? 'dock_restore' : 'dock_max'); }
    const cl = document.querySelector('#dockCtl [data-dockpos=off]');
    if (cl) cl.title = t('dock_close');
    { const pc = $('#panelClose'); if (pc) { pc.title = t('panel_close'); pc.setAttribute('aria-label', t('panel_hide')); } }
    document.querySelectorAll('[data-tt]').forEach((e) => { e.title = t(e.dataset.tt); });
    BQ.subui.frame();
    { const b = $('#toolBtn'); if (b) { b.title = t('tools'); b.setAttribute('aria-label', t('tools')); } }
    { const b = $('#aiBtn'); if (b) { if (!b.firstChild) b.innerHTML = aiIcon(21); b.title = t('ai_title'); b.setAttribute('aria-label', t('ai_title')); } }
    BQ.plotwin.sync();
  };
  /** What the strip of the palette shows: the cells of the family, or — the magnifier — the blocks that answer the
   *  text typed, of every family (js/search.js). A cell: { type, preset } or { note } for the Text block. */
  app.palItems = () => (S.family === 'find' ? BQ.search.find(S.findQ || '') : S.family === 'txt' ? [{ note: true }] : !BQ.blocks.PALETTE[S.family] ? BQ.subui.cells(S.family) : BQ.blocks.PALETTE[S.family].map(([type, preset]) => ({ type, preset })));
  /** The palette put away, or back (asked by Franco, 29/12/2026): it leaves a thin line where it stands, with the same
   *  button at the same end. Remembered with the layout. The diagram is fitted again only if it was. */
  app.setPalette = (on) => {
    if (on === !S.lay.palOff) return;
    if (!on && S.family === 'find') app.find(false);
    const fit = BQ.editor.fitted();
    S.lay.palOff = !on; saveLay(); app.renderPalette(); app.refresh();
    if (fit) BQ.editor.fit();
    BQ.plots.resize();
  };
  app.renderPalette = () => {
    { const off = !!S.lay.palOff, b = $('#palTog'), tip = t(off ? 'pal_show' : 'pal_hide');
      $('#pal').classList.toggle('off', off); b.title = tip; b.setAttribute('aria-label', tip); b.setAttribute('aria-expanded', String(!off)); b.firstElementChild.textContent = t('pal_name'); }
    const find = S.family === 'find', items = app.palItems();
    // (the last family holds what is not a block of the simulation: the Text block, js/notes.js; the last cell is
    //  the magnifier: the families give way to a field, and the strip shows the blocks that answer it)
    $('#palFam').innerHTML = BQ.blocks.FAMILIES.map((f) => `<button class="${S.family === f ? 'on' : ''}" data-fam="${f}">${t('fam_' + f)}</button>`).join('')
      + BQ.subui.moreBtn() + `<button class="pfind" data-fam="find" title="${esc(t('find_tip'))}" aria-label="${esc(t('find_tip'))}">${FIND_ICON}</button>`;
    $('#pal').classList.toggle('find', find);
    const q = $('#palQ');
    q.placeholder = t('find_ph'); q.setAttribute('aria-label', t('find_ph')); $('#palQx').title = t('find_close'); $('#palQx').setAttribute('aria-label', t('find_close'));
    if (q.value !== (S.findQ || '') && document.activeElement !== q) q.value = S.findQ || '';
    $('#palQn').textContent = !find ? '' : items.length ? t(items.length > 1 ? 'find_n' : 'find_1', items.length) : t('find_none', (S.findQ || '').trim());
    $('#palStrip').innerHTML = items.map((it, i) => {
      if (it.note) return BQ.notes.paletteHTML();
      if (it.html) return it.html;
      const { type, preset } = it, b = Object.assign(BQ.blocks.create(type, preset), { x: 0, y: 0, id: 'pal' });
      const g = BQ.draw.geom(b), sc = Math.min(1, 44 / g.h, 64 / g.w), why = find ? BQ.search.why(it) : '';   // (found by a function written in it: said)
      return `<button class="pitem${S.place && S.place.type === type && JSON.stringify(S.place.preset) === JSON.stringify(preset) ? ' on' : ''}" data-pal="${i}" title="${esc(BQ.search.label(it, BQ.lang) + (type === 'sub' ? BQ.subui.tip(it) : BQ.keys.tip(it)) + (why ? ' — ' + why : ''))}"><svg viewBox="-3 -3 ${g.w + 6} ${g.h + 6}" width="${(g.w + 6) * sc}" height="${(g.h + 6) * sc}" class="pblk t-${type}">${BQ.draw.shapeSVG(b, g, S.model.ui.style)}${BQ.draw.symbol(b, g, S.model.ui.style)}</svg><span>${esc(BQ.search.label(it, BQ.lang))}</span></button>`;
    }).join('');
    app.fixStrip();
  };
  const FIND_ICON = '<svg class="lico" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>';
  /** The search of the palette, opened (its field takes the keyboard) or closed (the family that was shown is back). */
  app.find = (on) => {
    if (on) app.setPalette(true);
    if (on) { if (S.family !== 'find') S.famBack = S.family; S.family = 'find'; S.findQ = ''; $('#palQ').value = ''; }
    else if (S.family === 'find') { S.family = S.famBack || 'src'; if (document.activeElement === $('#palQ')) $('#palQ').blur(); }
    app.renderPalette();
    $('#palStrip').scrollLeft = 0;
    if (on) $('#palQ').focus();
  };
  /** The quick box (js/search.js): under the pointer when it is over the diagram, else in the middle of what is in
   *  view. The block chosen is put down there. */
  app.pointerSpot = () => {
    const r = $('#diag').getBoundingClientRect(), m = app._mouse;
    const on = m && m.over && m.x > r.left && m.x < r.right && m.y > r.top && m.y < r.bottom;
    const cx = on ? m.x : r.left + r.width / 2, cy = on ? m.y : r.top + Math.min(r.height / 2, 160);
    return { cx, cy, p: BQ.editor.toWorld(cx, cy) };
  };
  app.quickFind = () => { const q = app.pointerSpot(); BQ.search.open(q.cx, q.cy, q.p); };
  /** The scrollbar of the palette (the app's own: see the style sheet): where the strip is, and how much of it shows. */
  app.fixStrip = () => {
    const st = $('#palStrip'), bar = $('#palBar'), th = $('#palThumb'), over = st.scrollWidth - st.clientWidth;
    bar.classList.toggle('off', over <= 1);
    if (over <= 1) return;
    const W = bar.clientWidth, w = Math.max(36, W * st.clientWidth / st.scrollWidth);
    th.style.width = w + 'px'; th.style.left = (W - w) * st.scrollLeft / over + 'px';
  };
  /** Wide screens show the plots beside the diagram, so that the parameters and the curves are seen together:
   *  under it ('bottom'), to its right ('side'), over it ('max') or not at all ('off'). On the other screens
   *  the plots are a tab of the panel. */
  app.wide = () => window.innerWidth >= 1100 && window.innerHeight >= 640;
  app.docked = () => app.wide() && S.lay.dock !== 'off' && !BQ.plotwin.on();         // (in a window of their own: js/plotwin.js)
  app.setDock = (pos) => {
    const L = S.lay;
    if (pos === 'show') pos = L.last || 'bottom';
    if (pos === 'max' && L.dock === 'max') pos = L.last || 'bottom';            // the button of the enlarged plots puts them back
    if (!['bottom', 'side', 'max', 'off'].includes(pos) || pos === L.dock) return;
    if (pos === 'bottom' || pos === 'side') L.last = pos;
    L.dock = pos; saveLay(); app.refresh(); BQ.plots.resize(); BQ.editor.fit();
  };

  // ---------------------------------------------------------------------------------------------------
  // Files, link, CSV
  // ---------------------------------------------------------------------------------------------------
  app.download = download;
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const fileBase = () => (S.model.name || 'bloquitos').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, '_') || 'bloquitos';
  app.fileBase = fileBase;
  app.save = () => download(fileBase() + '.bloquitos.json', JSON.stringify(app.whole(), null, 1));
  /** The diagram as it leaves the app: without what nothing uses any more in it (js/sub.js) */
  app.whole = () => BQ.sub.tidy(BQ.sub.copy(S.root));
  /** A diagram that arrives (a file, a text pasted): opened, and what could not be read in it is said (js/reader.js). */
  app.open = (text) => {
    const m = BQ.reader.parse(text);
    if (!m) { app.toast(t('file_bad')); return false; }
    app.arrive(m);
    return true;
  };
  app.arrive = (m) => { if (BQ.sub.isParcel(m)) { BQ.subui.arrive(m); return { finds: [] }; } const r = BQ.reader.read(m); app.openModel(r.model); if (r.finds.length) readWindow(r.finds); return r; };
  /** A text pasted: a link of the app (« …#m=… ») or the diagram itself, alone or in the middle of a message. */
  app.openText = async (text) => {
    const code = BQ.reader.parse(text) ? null : BQ.reader.linkCode(text);
    if (code) { const m = await app.decode(code); if (m && m.app === 'bloquitos' && Array.isArray(m.blocks)) { app.arrive(m); return true; } app.toast(t('file_bad')); return false; }
    return app.open(text);
  };
  app.load = (m) => {
    app.setRoot(app.normalize(m), []);
    { const tb = app.tabs[app.tabIdx]; if (tb) tb.fold = tb.uid = tb.tree = null; }          // (which Text blocks are folded: as the file says)
    S.sel = []; S.connect = null; S.place = null; S.t = Infinity; S.hi = null; S.fan = 0; S.playing = false; S.plotTab = S.model.ui.plotTab || 'time'; S.msig = null;
    BQ.plots.resetViews();
    app.lastGood = null; BQ.simjob.reset();
    app.renderPalette();
    app.changed({ hard: true });
    BQ.editor.fit();
  };
  /** Into a box of the page, or to any place of the diagram: a path of ids of boxes. Coming out, the box one was in is
   *  selected, and the view is the one that was left. */
  app.enter = (id) => app.go(S.path.concat(id));
  app.go = (path) => {
    const from = S.path, tb = app.tabs[app.tabIdx], vs = tb.views || (tb.views = {});
    if (path.join('/') === from.join('/')) return;
    vs[from.join('/')] = BQ.editor.view();
    app.setRoot(S.root, path); BQ.search.reset();
    const out = S.path.length < from.length && from.slice(0, S.path.length).join('/') === S.path.join('/'), v = out && vs[S.path.join('/')];
    S.sel = out ? [{ b: from[S.path.length] }] : []; S.connect = null; S.place = null; Object.assign(S.ed, { lf: null, lunit: null, typing: null, comp: null, unitOpen: false, caret: 0 }); H.last = null;
    app.renderPalette();
    app.changed({ hard: true });
    if (v) BQ.editor.view(v); else BQ.editor.fit();
  };
  /** A block of the whole diagram (« b2/i4 »), shown and selected where it is */
  app.jump = (id, o) => { const p = String(id).split('/'), b = p.pop(); app.go(p); if (app.block(b)) app.select({ b }, o || { open: true }); };
  // ---------------------------------------------------------------------------------------------------
  // Tabs: several diagrams, each with its own history and view. The active one lives in S.model.
  // ---------------------------------------------------------------------------------------------------
  // What is kept goes with what the other pages of the app have kept (js/tabstore.js). Which diagram is on the page is this
  // page's own (sessionStorage): the browser may close it for want of memory and load it again.
  const SS = { get: () => { try { return sessionStorage.getItem('bq.tab'); } catch (e) { return null; } }, set: (v) => { try { sessionStorage.setItem('bq.tab', v); } catch (e) { /* the last one saved is then shown */ } } };
  const gone = new Map();                                                  // the tabs closed here
  let owned = [], noRoom = false;
  app.store = () => {
    clearTimeout(saveT); saveT = 0;
    if (!S.root || !app.tabs.length) return;
    app.tabs.forEach((tb, k) => { tb.json = JSON.stringify(k === app.tabIdx ? S.root : tb.model); });
    for (const tb of owned) if (!app.tabs.includes(tb)) gone.set(tb.sid, tb.seen);
    const ok = LS.set('bq.tabs', BQ.tabstore.merge(LS.get('bq.tabs'), app.tabs, gone, app.tabIdx));
    owned = app.tabs.slice();
    for (const tb of app.tabs) tb.json = null;
    if (!MEM) SS.set(app.tabs[app.tabIdx].sid);
    if (ok) noRoom = false;
    else if (LS.full && !noRoom) {                                         // said once: what is drawn from here on would be lost with the page
      noRoom = true;
      app.modal(`<div class="mhead"><h2>${esc(t('full_h'))}</h2><button class="hbtn ico" data-act="closemodal">${BQ.X}</button></div><p>${esc(t('full_p'))}</p><div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(t('und_close'))}</button><button class="btn pri" data-act="save">${esc(t('m_save'))}</button></div>`);
    }
  };
  /** The page is put behind another, or left: what was waiting to be saved is saved now (a phone may close it there). */
  const flush = () => { if (saveT) app.store(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  root.addEventListener('pagehide', flush);
  function keepTab() { const tb = app.tabs[app.tabIdx]; if (tb) Object.assign(tb, { model: S.root, path: S.path, undo: H.undo, redo: H.redo, view: BQ.editor.view(), t: S.t, plotTab: S.plotTab }); }
  function showTab(k) {
    const tb = app.tabs[k];
    app.tabIdx = k;
    app.setRoot(tb.model, tb.path); H.undo = tb.undo || []; H.redo = tb.redo || []; H.last = null;
    S.sel = []; S.connect = null; S.place = null; S.hi = null; S.playing = false; S.msig = null;
    S.t = tb.t == null ? Infinity : tb.t; S.plotTab = tb.plotTab || S.model.ui.plotTab || 'time';
    app.lastGood = null; BQ.simjob.reset();
    BQ.plots.resetViews();
    app.renderPalette();
    app.changed({ hard: true });
    if (tb.view) BQ.editor.view(tb.view); else BQ.editor.fit();
  }
  app.switchTab = (k) => { if (k === app.tabIdx || !app.tabs[k]) return; keepTab(); showTab(k); };
  app.newTab = (m) => { keepTab(); app.tabs.push({ model: app.normalize(m || app.blank()) }); showTab(app.tabs.length - 1); };
  /** A diagram that arrives (example, file, link): in the current tab when it is empty, in a new one otherwise. */
  app.openModel = (m) => { const r = S.root; if (r && !r.blocks.length && !r.notes.length && !r.params.trim() && !r.eq) { app.checkpoint(t('act_open')); app.load(m); } else app.newTab(m); };
  app.closeTab = (k) => {
    const tb = app.tabs[k], m = k === app.tabIdx ? S.root : tb.model;
    const go = () => {
      app.closeModal();
      keepTab();
      app.tabs.splice(k, 1);
      if (!app.tabs.length) app.tabs.push({ model: app.normalize(app.blank()) });
      let i = app.tabIdx;
      if (k < i) i--; else if (k === i) i = Math.min(k, app.tabs.length - 1);
      showTab(i);
    };
    if (!m.blocks.length && !(m.notes || []).length) return go();
    app.modal(`<div class="mhead"><h2>${esc(t('tab_close_q', m.name || t('untitled')))}</h2></div><p class="muted">${esc(t('tab_close_note'))}</p><div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(t('cancel'))}</button><button class="btn danger" id="tabCloseOk">${esc(t('tab_close'))}</button></div>`);
    $('#tabCloseOk').onclick = go;
  };
  /** Nothing in the diagram of this tab: no block, no note, no parameter, no equation, nothing written for its report */
  app.tabEmpty = (k) => { const m = k === app.tabIdx ? S.root : app.tabs[k].model; return !m.blocks.length && !(m.notes || []).length && !(m.params || '').trim() && !m.eq && !(m.paper && (m.paper.title || m.paper.names || m.paper.html)); };
  /** « Clear », in the menu of a tab: its diagram left empty, under the same name; the other tabs stay. Asked first; the
   *  tab is then the one shown, and Undo brings everything back. */
  app.emptyTab = (k) => {
    const tb = app.tabs[k];
    if (!tb || app.tabEmpty(k)) return;
    const name = (k === app.tabIdx ? S.root : tb.model).name;
    app.modal(`<div class="mhead"><h2>${esc(t('tab_clear_q', name || t('untitled')))}</h2></div><p class="muted">${esc(t('tab_clear_note'))}</p><div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(t('cancel'))}</button><button class="btn danger" id="tabClearOk">${esc(t('tab_clear'))}</button></div>`);
    $('#tabClearOk').onclick = () => {
      app.closeModal();
      if (!app.tabs.includes(tb)) return;
      app.switchTab(app.tabs.indexOf(tb));
      app.checkpoint(t('act_clear')); H.undo[H.undo.length - 1].all = 1;
      app.load(Object.assign(app.blank(), { name }));
    };
  };
  app.renameTab = (k) => {
    const el = document.querySelector(`#tabbar [data-ctab="${k}"] .ctab-name`), tb = app.tabs[k];
    if (!el || !tb) return;
    const m = k === app.tabIdx ? S.root : tb.model, inp = document.createElement('input');
    inp.className = 'ctab-in'; inp.value = m.name || ''; inp.spellcheck = false;
    el.replaceWith(inp); inp.focus(); inp.select();
    const done = (keep) => { if (!inp.isConnected) return; const v = inp.value.trim().slice(0, 60); inp.remove(); if (keep && v && v !== m.name) { if (k === app.tabIdx) app.checkpoint(t('act_dname')); m.name = v; app.store(); } $('#tabbar').dataset.html = ''; app.renderHeader(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true));
  };

  const b64u = (bytes) => { let s = ''; for (const c of bytes) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function pipe(bytes, stream) { const r = new Response(new Blob([bytes]).stream().pipeThrough(stream)); return new Uint8Array(await r.arrayBuffer()); }
  // (nor the version of a block one may go back to: it is for the person who updated it)
  const light = (m) => { m.paper = undefined; for (const d of Object.values(m.defs)) delete d.prev; if (!Object.keys(m.defs).length) m.defs = undefined; return BQ.sub.has(m) ? BQ.sub.tidy(m) : m; };
  /** The code of anything that goes in a link */
  const pack = app.pack = async (o) => {
    const raw = new TextEncoder().encode(JSON.stringify(o));
    return root.CompressionStream ? 'z' + b64u(await pipe(raw, new CompressionStream('deflate-raw'))) : 'j' + b64u(raw);
  };
  app.shareLink = async () => location.href.split('#')[0] + '#m=' + await pack(light(app.whole()));   // (the names and the answers of a report stay with their author)
  app.fromHash = async () => {
    const m = /[#&]m=([A-Za-z0-9_-]+)/.exec(location.hash);
    return m ? app.decode(m[1]) : null;
  };
  /* « d… »: compressed, written in figures only. A QR code packs figures much tighter than letters: the same diagram
     takes a quarter less of it. Seven bytes make 17 figures; what is left over makes fewer. */
  const DIG = [0, 3, 5, 8, 10, 13, 15, 17];
  const digits = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 7) { const q = u8.subarray(i, i + 7); let v = 0n; for (const x of q) v = v * 256n + BigInt(x); s += String(v).padStart(DIG[q.length], '0'); } return s; };
  const unDigits = (s) => { const out = []; for (let i = 0; i < s.length; i += 17) { const q = s.slice(i, i + 17), n = DIG.indexOf(q.length); let v = BigInt(q); const b = []; for (let k = 0; k < n; k++) { b.unshift(Number(v % 256n)); v /= 256n; } out.push(...b); } return Uint8Array.from(out); };
  /* The diagram written short, for the QR code of the report: lists instead of names, and only what differs from a new
     diagram and from a new block. The notes stay out: they are printed beside it, and would take half of the code. */
  const differ = (o, d) => { const r = {}; for (const k in o) if (JSON.stringify(o[k]) !== JSON.stringify(d[k])) r[k] = o[k]; return r; };
  const blockOf = (type, p) => Object.assign({}, BQ.blocks.DEFS[type].p, BQ.blocks.create(type, type === 'src' && p.kind ? { kind: p.kind } : {}).p);
  const cut = (a) => { while (a.length && (a[a.length - 1] === '' || a[a.length - 1] === 0 || JSON.stringify(a[a.length - 1]) === '{}')) a.pop(); return a; };
  app.shorten = (m) => {
    const z = app.blank(), r = { q: 1, n: m.name, p: m.params, i: m.nid, s: differ(m.sim, z.sim), u: Object.assign(differ(m.ui, z.ui), { si: m.ui.si }) };   // (si: always said, a code without it is from before)
    if (m.sweep.on) r.w = differ(m.sweep, z.sweep);
    r.g = m.plots;
    const part = (r, c) => {
      r.b = c.blocks.map((b) => { const { type, id, x, y, name, unit, p, flip, ...more } = b, q = differ(p, blockOf(type, p)); if (type === 'src') q.kind = p.kind; return cut([type, id, x, y, name, unit, q, flip ? 1 : 0, more]); });
      r.c = c.wires.map((w) => { const { id, from, to, ...more } = w; return cut([from[0], to[0], from[1], to[1], more]); });
      return r;
    };
    // (the boxes: their interiors, js/sub.js — each the same way, its notes left out too)
    if (Object.keys(m.defs || {}).length) r.d = Object.fromEntries(Object.entries(m.defs).map(([k, d]) => { const { name, params, nid, blocks, wires, notes, ...more } = d; return [k, part({ n: name, p: params, i: nid, o: more }, d)]; }));
    return part(r, m);
  };
  app.lengthen = (r) => {
    const z = app.blank(), m = Object.assign(z, { name: r.n, params: r.p, nid: Math.max(r.i, r.c.length + 1), sim: Object.assign(z.sim, r.s), ui: Object.assign(z.ui, { si: undefined }, r.u), sweep: Object.assign(z.sweep, r.w), plots: r.g, notes: [] });
    const part = (m, r) => {
      m.blocks = r.b.map(([type, id, x, y, name, unit, p, flip, more]) => Object.assign({ type, p: Object.assign(blockOf(type, p || {}), p), id, x: x || 0, y: y || 0, flip: !!flip, name: name || '', unit: unit || '' }, more));
      m.wires = r.c.map(([a, b, i, o, more], k) => Object.assign({ id: 'w' + (k + 1), from: [a, i || 0], to: [b, o || 0] }, more));
      return m;
    };
    if (r.d) m.defs = Object.fromEntries(Object.entries(r.d).map(([k, d]) => [k, part(Object.assign({ name: d.n, params: d.p, nid: Math.max(d.i, d.c.length + 1), notes: [] }, d.o), d)]));
    return part(m, r);
  };
  /** The QR code of a diagram, for paper: { svg, n } — n modules on a side — or null when it would be too dense to be read. */
  /** (bare: without the sheets of the equation tool, when they make the code too big to be read) */
  app.paperQR = async (bare) => {
    if (!root.CompressionStream) return null;
    try {
      const m0 = light(app.whole()), eq = m0.eq; if (bare) m0.eq = undefined;
      const d = digits(await pipe(new TextEncoder().encode(JSON.stringify(app.shorten(m0))), new CompressionStream('deflate-raw')));
      await loadQR();
      const q = root.qrcode(0, 'L');
      q.addData(location.href.split(/[?#]/)[0] + '#m=d', 'Byte'); q.addData(d, 'Numeric'); q.make();
      const n = q.getModuleCount();
      if (n > 125) return eq && !bare ? app.paperQR(true) : null;
      let p = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) { let k = c; while (k < n && q.isDark(r, k)) k++; p += `M${c} ${r}h${k - c}v1h${c - k}z`; c = k; }
      return { n, code: 'd' + d, svg: `<svg class="rp-qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path d="${p}" fill="#000000"/></svg>` };
    } catch (e) { return !bare && (S.root.eq) ? app.paperQR(true) : null; }
  };
  /** The diagram of the code of a link (« z… »: compressed; « j… »: as it is), or null. */
  app.decode = async (code) => {
    try {
      const bytes = code[0] === 'd' ? unDigits(code.slice(1)) : unb64u(code.slice(1));
      const raw = code[0] === 'z' || code[0] === 'd' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
      const m = JSON.parse(new TextDecoder().decode(raw));
      return m && m.q ? app.lengthen(m) : m;
    } catch (e) { return null; }
  };
  /** What goes in a CSV file (js/csv.js) — or nothing, and it is said, when there is no result.
   *  pick: « plot », the signals plotted; « one », of a sweep only the run on the page; nothing: all there is. */
  app.csvData = (pick) => {
    const r = app.shown();
    if (!r || !r.res) { app.toast(t('csv_none')); return null; }
    // a sweep: every curve of every run, one object per value of the parameter (js/csv.js)
    const keys = pick === 'plot' ? BQ.plots.onPlots() : null;
    const o = { signals: app.signals().filter((s) => !keys || keys.includes(s.key)).map((s) => (s.box ? Object.assign(s, { name: s.name.replace(/ · /g, '.') }) : s)), res: app.view(r.res) };                // (in the units shown; « Tank 1.h »: an object of unditas for each box)
    // (every combination of a sweep of several parameters: « Kp = 1, Ki = 2 » is the object of one)
    if (r.grid) { o.runs = r.grid.filter((q) => pick !== 'one' || q.res === r.res).map((q) => (q.res ? Object.assign({}, q, { res: app.view(q.res) }) : q)); o.keys = r.sws.map((w) => w.key.replace(/ · /g, ' ')); o.units = r.sws.map((w) => w.L.unitSrc); o.key = o.keys[0]; o.unit = o.units[0]; }
    return o;
  };
  const swKeys = (r) => r.sws.map((w) => w.key).join(', ');
  /** The curves as a CSV file { name, text, note }; light, for unditas: a long one is { name, blob, columns, note } (js/csv.js, file) */
  app.CSV_TEXT = 4e6;                                                      // (characters: up to there, the text is the simplest)
  app.csvFile = (pick, light) => {
    const o = app.csvData(pick), r = app.shown(); if (!o) return null;
    let note = '';
    if (r.grid) { const n = r.grid.filter((q) => q.res).length; note = t(r.sws.length > 1 ? 'csv_sweepn' : 'csv_sweep', n, swKeys(r)) + (n < r.grid.length ? ' ' + t('csv_sweepmiss', r.grid.length - n) : ''); }
    return { name: fileBase() + (r.grid ? '_' + r.sws.map((w) => w.key.replace(/ · |\s/g, '_')).join('_') : '') + '.csv', note, ...(light && BQ.csv.size(o) > app.CSV_TEXT ? BQ.csv.file(o) : { text: '\uFEFF' + BQ.csv.text(o) }) };
  };
  app.csv = () => { if (app.run.wait) { app.upToDate().then((ok) => { if (ok) app.csv(); }); return; } const f = app.csvFile(); if (!f) return; download(f.name, f.text, 'text/csv'); if (f.note) app.toast(f.note); };
  /** The same file, opened in unditas.com without a download (js/unditas.js). */
  app.unditas = (pick) => {
    if (app.run.wait) { app.toast(t('sj_first')); return; }
    app.store();                                                           // (a phone may close this page while unditas is in front)
    const f = app.csvFile(pick === 'all' ? '' : pick, true); if (!f) return;
    if (app.demo) { app.toast(t('und_wait')); return; }                     // (the animated guide opens no tab)
    BQ.unditas.send(f);
  };
  /* All the curves are sent, on a phone too. If unditas had a long file and its tab closed before it opened it
     (js/unditas.js, « heavy »), it was too much for the memory of this device: what to send is chosen, with the size
     of each choice. */
  app.lessWindow = () => {
    const r = app.shown(); if (!r || !r.res) return;
    const mb = (o) => { const v = BQ.csv.size(o) / 1048576; return (v < 9.95 ? v.toFixed(1) : String(Math.round(v))).replace('.', BQ.lang === 'en' ? '.' : ',') + ' ' + (BQ.lang === 'fr' ? 'Mo' : 'MB'); };
    const all = app.csvData(), L = [], plot = app.csvData('plot'), at = r.grid ? r.grid.find((q) => q.res === r.res) : null, nr = r.grid ? r.grid.filter((q) => q.res).length : 0, many = r.grid && r.sws.length > 1;
    if (plot.signals.length && plot.signals.length < all.signals.length) L.push(['plot', t('big_plot', plot.signals.map((s) => s.name).join(', ')), r.grid ? t(many ? 'big_runsn' : 'big_runs', nr, swKeys(r)) : '', plot]);
    if (at) L.push(['one', t('big_onen', r.sws.map((w, d) => w.key + ' = ' + at.vs[d] + (w.L.unitSrc ? ' ' + w.L.unitSrc : '')).join(', ')), '', app.csvData('one')]);
    L.push(['all', r.grid ? t(many ? 'big_alln' : 'big_all', nr, swKeys(r)) : t('big_all1'), t('big_risk'), all]);
    app.modal(`<div class="mhead" data-und="big"><h2>${esc(t('m_unditas'))}</h2><button class="hbtn ico" data-act="closemodal">${BQ.X}</button></div><p>${esc(t('big_died', mb(all)))}</p>
      <div class="biglist">${L.map(([k, a, b, o], i) => `<button class="bigopt${i ? '' : ' first'}" data-act="undsend:${k}"><span><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ''}</span><em>${esc(mb(o))}</em></button>`).join('')}</div>`);
  };

  // ---------------------------------------------------------------------------------------------------
  // Menus and windows
  // ---------------------------------------------------------------------------------------------------
  // The icon of every line of the menus: what the command is about, drawn (24 × 24, strokes)
  const MICON = {
    examples: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    tour: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    keys: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14.500h8"/>',
    new: '<path d="M13.5 3.5H7a1.5 1.5 0 0 0-1.5 1.5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z"/><path d="M13.5 3.5v5h5M12 12v5M9.5 14.5h5"/>',
    openfile: '<path d="M3.5 18V6.5A1.5 1.5 0 0 1 5 5h4l2 2.5h7A1.5 1.5 0 0 1 19.5 9v1.5"/><path d="M3.5 18l2.3-6.5a1.5 1.5 0 0 1 1.4-1h12.3a1 1 0 0 1 .95 1.3L18.5 18a1.5 1.5 0 0 1-1.4 1H4.5a1 1 0 0 1-1-1z"/>',
    save: '<path d="M12 4v10.5M7.5 10.5l4.5 4.5 4.5-4.5M4.5 17v1.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V17"/>',
    rename: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/>',
    share: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    report: '<path d="M13.5 3.5H7a1.5 1.5 0 0 0-1.5 1.5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z"/><path d="M13.5 3.5v5h5M8.5 17l2.3-3.6 2.2 2 2.6-4"/>',
    csv: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.8"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
    'style:temporel': '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M14 8.2c-1.7-.4-2 .8-2 3.8s-.3 4.2-2 3.8"/>',
    'style:laplace': '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M14.6 9.6c-.9-1.2-4.8-1.1-4.8.9 0 2.3 5 1.2 5 3.5 0 2-4.1 2.2-5.2.7"/>',
    'style:din': '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M6.5 16h3.5V9h7.5"/>',
    names: '<path d="M4 12.3V5.5A1.5 1.5 0 0 1 5.5 4h6.8l8 8a1.5 1.5 0 0 1 0 2.1l-6.2 6.2a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8.5" cy="8.5" r="1.3"/>',
    values: '<path d="M4 9.5h7M4 14.5h7"/><path d="M15.5 9l2.5-1.5v9M15.5 16.5h5"/>',
    units: '<path d="M3 15.5L15.5 3l5.5 5.5L8.5 21z"/><path d="M7 11.5l2 2M10 8.5l3 3M13 5.5l2 2"/>',
    wu: '<path d="M3 17.500h18M17.500 14l3.500 3.500-3.500 3.500"/><path d="M6 12V6.500M6 8.500c1-2.500 4-2.500 4 0V12M10 8.500c1-2.500 4-2.500 4 0V12"/>',
    tosi: '<path d="M4 8h13M13.500 4.500L17 8l-3.500 3.500M20 16H7M10.500 12.500L7 16l3.500 3.500"/>',
    unitfill: '<rect x="3.5" y="7" width="17" height="10" rx="2"/><path d="M8 12.2l2.7 2.600 5.3-5.3"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',   // (the one of the circuit simulator)
    physdata: '<path d="M4 5.500a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2ZM4 20.500a2 2 0 0 0 2 2h13M8.500 8h6.500M8.500 12h4.500"/>',   // (the two tools: the icons of their buttons in Paramètres)
    eqtool: '<rect x="5" y="3" width="14" height="18" rx="1.500"/><path d="M8.500 7h7M8.500 12h7M8.500 15.500h7"/>',
    player: '<circle cx="12" cy="12" r="8.5"/><path d="M10 8.3v7.4l6-3.7z"/>',
    tab_rename: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/>',
    tab_dup: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
    tab_clear: '<path d="M14.500 9.500 20 4"/><path d="M10 8.500 15.500 14c-.6 3.200-2.700 5.400-6.500 6.500L3.500 15C4.600 11.200 6.800 9.100 10 8.500z"/><path d="M6.500 18l2-2.500M8.300 11.500l4.200 4.200"/>',   // (the one of the circuit simulator)
    tab_close: '<path d="M6 6l12 12M18 6L6 18"/>',
    tab_others: '<rect x="3.5" y="6" width="7" height="12" rx="1.5"/><path d="M14 9l6 6M20 9l-6 6"/>',
    tab_all: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>',
  };
  // A little colour, one per family of commands: to find one's way (a: discover, b: the file, c: send out, d: the look,
  // e: what is shown, f: close). « Open in unditas » carries the logo of unditas itself, the one of its app.
  const MIHUE = { physdata: 'c', eqtool: 'b', examples: 'a', tour: 'a', keys: 'a', new: 'b', openfile: 'b', save: 'b', rename: 'b', share: 'c', report: 'c', csv: 'c', settings: 'd',
    names: 'e', values: 'e', units: 'e', wu: 'e', unitfill: 'e', tosi: 'e', player: 'e', tab_rename: 'b', tab_dup: 'b', tab_clear: 'f', tab_close: 'f', tab_others: 'f', tab_all: 'f' };
  const mico = (k) => k === 'unditas' ? '<img class="mi milogo" src="unditas.svg" alt="" aria-hidden="true">'
    : `<svg class="mi mi-${MIHUE[k] || 'b'}" viewBox="0 0 24 24" aria-hidden="true">${MICON[k] || ''}</svg>`;
  const repLabel = () => t(BQ.report.shares() ? 'm_reportsh' : 'm_report');
  function menuHTML(phone) {
    const m = S.model;
    const item = (act, label, on) => `<button class="mit${on ? ' on' : ''}" data-act="${act}">${mico(act)}<span class="ml">${esc(label)}</span></button>`;
    // a box that is ticked or not: its icon says what it shows, a switch at the end of the line whether it is on
    const box = (act, label, on) => `<button class="mit${on ? ' tgon' : ''}" data-act="${act}" role="menuitemcheckbox" aria-checked="${on ? 'true' : 'false'}">${mico(act.replace('toggle:', ''))}<span class="ml">${esc(label)}</span><span class="msw" aria-hidden="true"></span></button>`;
    // the units on the wires: one control, three positions (a diagram from before the SI rule has no signal in SI to show)
    const wires = `<div class="mit mwu${app.wireMode() ? ' tgon' : ''}" role="group" aria-label="${esc(t('m_wu'))}">${mico('wu')}<span class="ml">${esc(t('m_wu'))}</span><span class="seg">${['', 'block', 'si'].map((k) => `<button type="button" data-act="wu:${k}" class="${app.wireMode() === k ? 'on' : ''}" aria-pressed="${app.wireMode() === k}"${k === 'si' && !m.ui.si ? ` disabled title="${esc(t('wu_old'))}"` : ''}>${esc(t('wu_' + (k || 'off')))}</button>`).join('')}</span>${m.ui.si ? '' : `<small>${esc(t('wu_old'))}</small>`}</div>`;
    const sep = '<hr>';
    if (phone) return menuSheet(item, box, wires);
    return item('examples', t('examples')) + item('tour', t('m_tour')) + item('keys', t('m_keys')) + sep + item('new', t('m_new')) + item('openfile', t('m_open')) + item('save', t('m_save')) + item('rename', t('m_rename')) + sep
      + item('report', repLabel()) + item('share', t('m_share')) + item('csv', t('m_csv')) + item('unditas', t('m_unditas') + ' ↗') + sep
      + box('toggle:names', t('m_names'), m.ui.names) + box('toggle:values', t('m_values'), m.ui.values) + box('toggle:units', t('m_units'), m.ui.units !== false) + wires + (app.unitFills().length ? item('unitfill', t('m_unitfill', app.unitFills().length)) : '') + (m.ui.si === false ? item('tosi', t('si_menu')) : '') + box('player', t('m_player'), S.lay.player)
      + sep + item('settings', t('m_settings'))
      + `<div class="mrow onlynarrow">${['en', 'fr', 'es'].map((l) => `<button data-lang="${l}" class="${BQ.lang === l ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}<button data-act="theme">🌗</button></div>`;
  }
  /** The menu on a phone: not the list of the desktop in a corner, but a sheet that comes up from the bottom, under
   *  the thumb (asked by Franco, 27/12/2026). What is done once — a diagram, a file, an export — is a grid of large
   *  tiles; what is switched on or off is a group of lines with a switch of the size of a finger, and under them the
   *  settings; the language and the theme are in the head, beside the cross. The same
   *  actions, the same words and the same icons as on the desktop. */
  // (« New diagram » is not among the tiles: the ＋ beside the tabs, always in view, does it — nine tiles, three rows)
  function menuSheet(item, box, wires) {
    const m = S.model, tile = (h) => h.replace('class="mit', 'class="mit mtile');
    return `<span class="msgrab" aria-hidden="true"></span>
      <div class="mshead"><div class="mslangs">${['en', 'fr', 'es'].map((l) => `<button data-lang="${l}" class="${BQ.lang === l ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div><button class="msth" data-act="theme" aria-label="${esc(t('m_theme'))}">🌗</button><button class="msx" data-act="closemenu" aria-label="${esc(t('tab_close'))}">${BQ.X}</button></div>
      <div class="msbody">
        <div class="mtiles">${[['examples', t('examples')], ['tour', t('m_tour')], ['openfile', t('m_open')], ['save', t('m_save')], ['rename', t('m_rename')], ['report', repLabel()], ['share', t('m_share')], ['csv', t('m_csv')], ['unditas', t('m_unditas') + '\u00a0↗']].map(([a, l]) => tile(item(a, l))).join('')}</div>
        <div class="mgroup">${box('toggle:names', t('m_names'), m.ui.names) + box('toggle:values', t('m_values'), m.ui.values) + box('toggle:units', t('m_units'), m.ui.units !== false) + wires + (app.unitFills().length ? item('unitfill', t('m_unitfill', app.unitFills().length)) : '') + (m.ui.si === false ? item('tosi', t('si_menu')) : '') + box('player', t('m_player'), S.lay.player) + item('settings', t('m_settings'))}</div>
      </div>`;
  }
  // What only changes a setting (the boxes, the theme, the language) leaves the menu open,
  // with its marks brought up to date: several can be changed in a row, and the effect is seen behind it.
  const MENU_STAYS = (act) => /^(toggle:|wu:)/.test(act) || act === 'player' || act === 'theme';
  function refillMenu() {
    const el = $('#menu');
    if (el.hidden || !el.querySelector('[data-act="toggle:names"]')) return;
    const sheet = el.classList.contains('msheet'), body = el.querySelector('.msbody'), top = body ? body.scrollTop : 0;
    el.innerHTML = menuHTML(sheet);
    if (sheet) el.querySelector('.msbody').scrollTop = top;               // (the sheet stays where it was read)
  }
  /** The tools (the button with the wrench, asked by Franco, 1/1/2027: « está escondida »): what helps to prepare a
   *  model, each with a line that says what it is for. A small list on a phone too. */
  const toolsHTML = () => [['physdata', BQ.physdata.title(), t('tools_data')], ['eqtool', BQ.eqtool.title(), t('tools_eq')]]
    .map(([a, l, s]) => `<button class="mit" data-act="${a}">${mico(a)}<span class="ml">${esc(l)}<small>${esc(s)}</small></span></button>`).join('');
  function openMenu(kind, anchor) {
    const el = $('#menu'), tools = kind === 'tools', sheet = !tools && app.phone();
    el.classList.toggle('msheet', sheet); el.classList.remove('tabm'); el.classList.toggle('toolm', tools);
    el.innerHTML = tools ? toolsHTML() : menuHTML(sheet);
    el.style.transform = '';
    el.hidden = false;                                                     // (the page behind is dimmed by the style sheet: .msheet + .menuback)
    if (sheet) { el.style.top = el.style.left = ''; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', t('menu')); return; }
    el.removeAttribute('role'); el.removeAttribute('aria-label');
    el.style.left = el.style.top = '0px'; if (BQ.vbar) BQ.vbar.sync();        // (its scrollbar takes its room before the menu is placed)
    const r = anchor.getBoundingClientRect();
    el.style.top = Math.min(r.bottom + 6, window.innerHeight - el.offsetHeight - 8) + 'px';
    el.style.left = Math.max(8, Math.min(r.right - el.offsetWidth, window.innerWidth - el.offsetWidth - 8)) + 'px';
  }
  /** Right click on the tab of a diagram. */
  function tabMenu(k, x, y) {
    const el = $('#menu'), n = app.tabs.length;
    el.classList.remove('msheet', 'toolm'); el.classList.add('tabm'); el.style.transform = '';
    const item = (act, label, off) => `<button class="mit" data-tabact="${act}:${k}"${off ? ' disabled' : ''}>${mico('tab_' + act)}<span class="ml">${esc(label)}</span></button>`;
    el.innerHTML = item('rename', t('tab_rename')) + item('dup', t('tab_dup')) + '<hr>' + item('clear', t('tab_clear'), app.tabEmpty(k)) + item('close', t('tab_close')) + item('others', t('tab_close_others'), n < 2) + item('all', t('tab_close_all'));
    el.hidden = false;
    el.style.top = Math.min(y + 2, window.innerHeight - el.offsetHeight - 8) + 'px';
    el.style.left = Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8)) + 'px';
  }
  /** Several tabs closed at once (all but `keep`, or all of them); asked first when a diagram would be lost. */
  app.closeTabs = (keep) => {
    keepTab();
    const gone = app.tabs.filter((tb, k) => k !== keep), full = gone.filter((tb) => tb.model.blocks.length).length;
    if (!gone.length) return;
    const go = () => {
      app.closeModal();
      app.tabs = keep == null ? [{ model: app.normalize(app.blank()) }] : [app.tabs[keep]];
      showTab(0);
    };
    if (!full) return go();
    app.modal(`<div class="mhead"><h2>${esc(t('tab_close_n', full))}</h2></div><p class="muted">${esc(t('tab_close_note_n'))}</p><div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(t('cancel'))}</button><button class="btn danger" id="tabCloseOk">${esc(t('tab_close'))}</button></div>`);
    $('#tabCloseOk').onclick = go;
  };
  app.dupTab = (k) => { keepTab(); const m = JSON.parse(JSON.stringify(app.tabs[k].model)); m.name = (m.name || t('untitled')) + ' ' + t('tab_copy'); app.newTab(m); };
  // (#menu is also the list of a tab and the list of the signals of a plot, js/plots.js: it does not stay a sheet)
  const closeMenu = () => { const el = $('#menu'); el.hidden = true; el.classList.remove('msheet', 'toolm'); el.style.transform = ''; };
  PHONE.addEventListener('change', closeMenu);                            // (the phone turned: the other menu is the right one)
  // The sheet of a phone is also sent away as it came: pulled down by its head.
  { const el = $('#menu'); let drag = null;
    const end = (e) => { if (!drag) return; const dy = e.type === 'pointerup' ? e.clientY - drag.y : 0; drag = null; el.style.transition = ''; if (dy > 70) closeMenu(); el.style.transform = ''; };
    el.addEventListener('pointerdown', (e) => { if (el.classList.contains('msheet') && e.target.closest('.msgrab, .mshead') && !e.target.closest('button')) { drag = { y: e.clientY }; el.style.transition = 'none'; try { el.setPointerCapture(e.pointerId); } catch (ex) { /* no capture */ } } });
    el.addEventListener('pointermove', (e) => { if (drag) el.style.transform = `translateY(${Math.max(0, e.clientY - drag.y)}px)`; });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }
  // (cls: « blur », what is behind is blurred and not darkened; « sheet », on a phone the window comes up from the bottom)
  app.modal = (html, cls) => { $('#mbox').innerHTML = html; $('#modal').className = 'modal' + (cls ? ' ' + cls : ''); $('#modal').hidden = false; };
  app.closeModal = () => { $('#modal').hidden = true; $('#modal').className = 'modal'; $('#mbox').innerHTML = ''; };
  /** Light, sepia, dark grey (the greys of unditas) or dark blue: one choice. The button 🌗 goes through the four, and
   *  says the name of each. Kept by the browser: bq.theme (light, dark), bq.light (white, sepia), bq.dark (blue, gray);
   *  index.html reads them. */
  const THEMES = ['light', 'sepia', 'gray', 'blue'];
  app.themeOf = () => { const c = document.documentElement.classList; return !c.contains('dark') ? (c.contains('sepia') ? 'sepia' : 'light') : c.contains('gray') ? 'gray' : 'blue'; };
  app.setTheme = (k) => {
    const c = document.documentElement.classList, dark = k === 'gray' || k === 'blue';
    c.toggle('sepia', k === 'sepia'); c.toggle('dark', dark); c.toggle('light', !dark); LS.set('bq.theme', dark ? 'dark' : 'light');
    if (dark) { c.toggle('gray', k === 'gray'); LS.set('bq.dark', k); } else LS.set('bq.light', k === 'sepia' ? 'sepia' : 'white');
    app.refresh();
  };
  app.nextTheme = () => { const k = THEMES[(THEMES.indexOf(app.themeOf()) + 1) % THEMES.length]; app.setTheme(k); app.toast(t('set_theme') + ': ' + t('theme_' + k)); };
  /** The settings: the style of the blocks (of the diagram) and the theme (of the app). Each choice is applied at
   *  once, the window stays open. */
  function settingsWindow() {
    const pic = (type, st) => { const b = Object.assign(BQ.blocks.create(type), { x: 0, y: 0, id: 'pal' }), g = BQ.draw.geom(b), sc = Math.min(1, 46 / g.h, 62 / g.w); return `<svg viewBox="-3 -3 ${g.w + 6} ${g.h + 6}" width="${(g.w + 6) * sc}" height="${(g.h + 6) * sc}" class="pblk t-${type}" aria-hidden="true">${BQ.draw.shapeSVG(b, g, st)}${BQ.draw.symbol(b, g, st)}</svg>`; };
    // (a small screen in the colours of each theme, whatever the one in use: its bar, its diagram, a button)
    const TH = { light: ['#fbfcff', '#ffffff', '#d9e2f1', '#2b3450', '#2f6fde'], sepia: ['#faf4e7', '#fffbf2', '#d8cab0', '#4c3f2d', '#2a5fb0'], blue: ['#0e1321', '#161e33', '#3a4870', '#a9b6d6', '#6d9cff'], gray: ['#1e1e1e', '#2d2d2d', '#5a5a5a', '#b4b4b4', '#1976d2'] };
    const scr = ([bg, blk, line, wire, ac]) => `<svg viewBox="0 0 120 54" aria-hidden="true"><rect x="1" y="1" width="118" height="52" rx="6" fill="${bg}" stroke="${line}" stroke-width="1.5"/><path d="M2 14V7a5 5 0 0 1 5-5h106a5 5 0 0 1 5 5v7z" fill="${blk}"/><path d="M2 14h116" stroke="${line}"/><rect x="7" y="5" width="22" height="6" rx="3" fill="${ac}"/><path d="M14 34h92" stroke="${wire}" stroke-width="1.8"/><rect x="28" y="24" width="24" height="20" rx="3" fill="${blk}" stroke="${wire}" stroke-width="1.5"/><rect x="68" y="24" width="24" height="20" rx="3" fill="${blk}" stroke="${wire}" stroke-width="1.5"/></svg>`;
    const opt = (act, label, on, p, th) => `<button type="button" role="radio" aria-checked="${on}" class="setopt${on ? ' on' : ''}" data-act="${act}"><span class="setpic${th ? ' th' : ''}">${p}</span><span>${esc(label)}</span></button>`;
    const group = (title, opts, note, four) => `<section class="setg"><h3>${esc(title)}</h3><div class="setopts${four ? ' four' : ''}" role="radiogroup" aria-label="${esc(title)}">${opts}</div>${note ? `<p>${esc(note)}</p>` : ''}</section>`;
    app.modal(`<div class="mhead"><h2>${esc(t('m_settings'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('tab_close'))}">${BQ.X}</button></div>`
      + group(t('m_style'), ['temporel', 'laplace', 'din'].map((k) => opt('style:' + k, t('style_' + k), S.model.ui.style === k, pic('integ', k) + pic('gain', k))).join(''), t('set_style_note'))
      + group(t('set_theme'), THEMES.map((k) => opt('theme:' + k, t('theme_' + k), app.themeOf() === k, scr(TH[k]), true)).join(''), '', true), 'lightback');
  }
  // (a choice made in the window: its marks are brought up to date, and the focus stays on it)
  const settingsAgain = (act) => { if (!$('#mbox .setopts')) return; settingsWindow(); const b = $(`#mbox [data-act="${act}"]`); if (b) b.focus({ preventScroll: true }); };
  /** The examples by topic, as in the circuit simulator: a menu of the topics (on a phone, a row that scrolls
   *  sideways), the examples of the chosen one beside it. It opens again on the topic last used. */
  function examplesWindow(id) {
    const E = BQ.examples.list(), T = BQ.examples.topics, last = id || LS.get('bq.exTopic'), cur = T.find((q) => q.id === last) || T[0];
    const keep = document.querySelector('#mbox .extnav'), left = keep ? keep.scrollLeft : 0;
    LS.set('bq.exTopic', cur.id);
    app.modal(`<div class="mhead"><h2>${esc(t('examples'))}</h2><button class="hbtn ico" data-act="closemodal">${BQ.X}</button></div>
      <div class="extwrap"><nav class="extnav" role="tablist">${T.map((q) => `<button type="button" role="tab" data-ext="${q.id}" aria-selected="${q === cur}" class="${q === cur ? 'on' : ''}"><span class="exti">${q.icon}</span><span class="extl">${esc(t('ext_' + q.id))}</span><span class="extn">${q.keys.length}</span></button>`).join('')}</nav>
      <div class="exgrid" role="tabpanel">${cur.keys.map((k) => { const i = E.findIndex((e) => e.id === k), e = E[i]; return `<button class="excard" data-example="${i}"><b>${esc(e.title())}</b><span>${esc(e.desc())}</span></button>`; }).join('')}</div></div>`);
    const nav = $('#mbox .extnav'), on = nav.querySelector('.on');
    nav.scrollLeft = left;
    if (nav.scrollWidth > nav.clientWidth) { const a = on.offsetLeft - nav.offsetLeft, b = a + on.offsetWidth; if (a < nav.scrollLeft + 24 || b > nav.scrollLeft + nav.clientWidth - 24) nav.scrollLeft = a - (nav.clientWidth - on.offsetWidth) / 2; }
  }
  /** The clipboard, with the old way where the new one is refused (a page that is not served over https). */
  /** Copies a text; then(true) once it is in the clipboard, then(false) when the browser refused. Both are said,
   *  unless what called says the first itself (quiet). */
  function copyText(text, then, quiet) {
    const end = (ok) => { if (!ok || !quiet) app.toast(t(ok ? 'copied' : 'copy_no')); if (then) then(ok); };
    const old = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* refused */ } ta.remove(); end(ok); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => end(true), old); else old(); } catch (e) { old(); }
  }
  /** What could not be read in a diagram that arrived: the list, which can be copied back to whoever wrote it. */
  function readWindow(finds) {
    const lines = finds.map((f) => BQ.reader.text(f));
    app._findsText = t('rd_copy_head') + '\n' + lines.map((l) => '- ' + l).join('\n');
    app.modal(`<div class="mhead"><h2>${esc(t(finds.length > 1 ? 'rd_title_n' : 'rd_title_1', finds.length))}</h2><button class="hbtn ico" data-act="closemodal">${BQ.X}</button></div>
      <p class="muted">${esc(t('rd_note'))}</p><ul class="rdlist">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      <div class="mrow2 end"><button class="btn" data-act="copyfinds">${esc(t('rd_copy'))}</button><button class="btn pri" data-act="closemodal">${esc(t('rd_ok'))}</button></div>`);
  }
  /** The guide for assistants (llms.txt, beside the page): read once, when it is first wanted. */
  let guideP = null;
  app.guide = () => guideP || (guideP = fetch('llms.txt').then((r) => (r.ok ? r.text() : '')).catch(() => ''));
  app.guideURL = () => new URL('llms.txt', location.href.split(/[?#]/)[0]).href;
  /** What the app says of the diagram that is open, for an assistant: the errors and the units that do not agree
   *  (in English, as the guide is), one line each. */
  app.aiSays = () => {
    const run = app.run, out = [];
    if (!run) return out;
    const lab = (id) => { const b = app.block(id); return 'block "' + id + '"' + (b && b.name ? ' (' + b.name + ')' : ''); };
    for (const e of run.errors || []) out.push('error' + (e.block ? ', ' + lab(e.block) : '') + ': ' + BQ.tIn('err_' + e.code + (e.code === 'algloop' && e.why ? '_' + e.why : ''), 'en', ...(e.code === 'unconnected' ? [e.args[0] + 1] : e.via && app.block(e.via) ? [BQ.panel.blockLabel(app.block(e.via))] : e.args || [])));
    if (run.pm && run.pm.nErr) out.push('parameters: ' + BQ.tIn('st_perr', 'en', run.pm.nErr));
    if (!out.length && run.res && run.res.error) out.push('the simulation stopped: ' + BQ.tIn('err_run_' + run.res.error.code, 'en', BQ.fmt(run.res.error.t, 3)));
    if (!out.length && run.part) out.push('the user stopped the computation at t = ' + BQ.fmt(run.part.t, 3) + ' s: the curves are not complete');
    if (!out.length && run.res && run.res.stopped && run.res.stopped.why) out.push('the simulation stopped: ' + BQ.tIn('st_resets_by', 'en', BQ.fmt(run.res.stopped.t, 3), run.res.stopped.name || 'the integrator'));
    if (run.res && !run.errors.length) for (const w of run.res.warnings) out.push('warning: ' + app.warnText(w, 'en'));
    if (run.units) for (const w of run.units.warns) out.push('units, ' + lab(w.block) + ': ' + BQ.dims.text(w, 'en'));
    return out;
  };
  /** What is handed to an assistant: how diagrams are written (the guide, or where it is), then either the request
   *  for a new diagram (kind « new ») or the diagram that is open with what the app says of it (« mine »). It ends
   *  with a line in the person's language, where their own words go. */
  const AI_HEAD = '# Bloquitos: guide for AI assistants';
  app.aiTextOf = (kind, guide) => {
    const g = (guide || '').trim() || AI_HEAD + '\n\nBloquitos draws and simulates block diagrams. Read the guide first: ' + app.guideURL();
    if (kind === 'new') return g + '\n\n---\n\n## What I ask\n\nA new diagram for Bloquitos, delivered as the guide says.\n\n' + t('ai_req_new') + ' ';
    const m = app.whole(), says = app.aiSays();
    delete m.paper;
    if (!Object.keys(m.defs).length) delete m.defs;
    for (const c of [m, ...Object.values(m.defs || {})]) for (const b of c.blocks) { delete b.kinds; if (b.type === 'src' && String(b.p.data || '').length > 20000) { const all = b.p.data.split('\n'), cut = b.p.data.slice(0, 20000).split('\n').slice(0, -1); b.p.data = cut.join('\n'); says.push(`${b.name || b.id}: the table of this source is shortened here to its first ${cut.length - 1} rows of ${all.length - 1}`); } }                    // (the kinds of source tried before: of no use to a reader)
    return g + '\n\n---\n\n## The diagram I am working on\n\n```json\n' + JSON.stringify(m) + '\n```\n\n## What the app reports about it\n\n'
      + (says.length ? says.map((l) => '- ' + l).join('\n') : 'No error and no warning: it runs.') + '\n\n## What I ask\n\n' + t('ai_req_mine') + ' ';
  };
  app.aiText = async (kind) => app.aiTextOf(kind || 'mine', await app.guide());
  /** The sign of the AI, the one of unditas (its two sparkles and its colours, src/ui/ai-icon.js there). Each drawing
   *  has a gradient of its own: one that points at another's shows nothing once that other one is hidden. */
  let aiIcons = 0;
  const aiIcon = (px) => {
    const f = (n) => Math.round(n * 100) / 100, at = (x, y) => f(x) + ' ' + f(y);
    const sp = (cx, cy, r) => { const d = 0.3 * r, c = (sx, sy, x, y) => `C${at(cx + sx * d, cy + sy * d)} ${at(cx + sx * d, cy + sy * d)} ${at(x, y)}`; return `M${at(cx, cy - r)}` + c(1, -1, cx + r, cy) + c(1, 1, cx, cy + r) + c(-1, 1, cx - r, cy) + c(-1, -1, cx, cy - r) + 'Z'; };
    const id = 'aiGrad' + (aiIcons++);
    return `<svg class="aiico" viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d7bff"/><stop offset=".5" stop-color="#8a5cff"/><stop offset="1" stop-color="#e2589f"/></linearGradient></defs><path fill="url(#${id})" d="${sp(10, 13.5, 9)}"/><path fill="url(#${id})" d="${sp(19.2, 4.9, 4.3)}"/></svg>`;
  };
  app.aiIcon = aiIcon;
  /** The window of the AI button. Bloquitos has no assistant of its own: it hands the person's assistant what it
   *  needs (step 1, copied) and opens what that assistant gives back (step 2). What happens in between is in the
   *  assistant, wherever the person uses it: it is said once the text is copied, with shortcuts for those who do
   *  not have it open. */
  const AI_SITES = [['Claude', 'https://claude.ai/new'], ['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/app']];
  let aiCopied = null, aiGuide = null;      // what this visit last copied (« new », « mine »); the guide, once read
  function aiWindow() {
    const c = aiCopied, ready = aiGuide !== null;
    const step = (cls, n, h, body) => `<div class="aistp ${cls}"><span class="ain">${n}</span><div class="aibd"><h3>${esc(h)}</h3>${body}</div></div>`;
    const cp = (k) => `<button class="btn${c === k ? ' did' : !c && k === 'new' ? ' pri' : ''}" data-act="aicopy:${k}"${ready ? '' : ' disabled'}>${c === k ? '✓ ' : ''}${esc(t('ai_for_' + k))}</button>`;
    app.modal(`<div class="mhead aihead">${aiIcon(26)}<h2>${esc(t('ai_title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('und_close'))}">${BQ.X}</button></div>
      <p class="aisub">${esc(t('ai_sub'))}</p>
      ${step(c ? 'done' : 'now', c ? '✓' : 1, t('ai_s1'), (c ? `<p class="aiok" id="aiOk">${esc(t('ai_copied'))}</p>` : `<p>${esc(t('ai_s1_note'))}</p>`) + `<div class="airow">${cp('new')}${cp('mine')}</div>`
        + (c ? `<p class="aishort">${esc(t('ai_closed'))} ${AI_SITES.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join('')}</p>` : ''))}
      ${step(c ? 'now' : '', 2, t('ai_s2'), `<p>${esc(t('ai_s2_note'))}</p><div class="airow"><button class="btn${c ? ' pri' : ''}" data-act="aipaste">${esc(t('ai_paste'))}</button><button class="btn" data-act="aifile">${esc(t('ai_file'))}</button></div>`)}`, 'blur sheet');
    if (!ready) app.guide().then((g) => { aiGuide = g || ''; if ($('#mbox .aistp')) aiWindow(); });
  }
  /** What an assistant answered, read from the clipboard and opened. Where the browser does not let the clipboard be
   *  read, or it holds nothing that can be opened, the window where a text is pasted by hand takes over. */
  function aiPaste() {
    const hand = (v, why) => { pasteWindow(v); if (why) app.toast(t(why)); };
    const got = (v) => {
      if (!v || !v.trim()) return hand('', 'paste_noclip');
      if (v.trimStart().startsWith(AI_HEAD)) return app.toast(t('ai_still'));            // (the instructions themselves: nothing was copied since)
      app.openText(v).then((ok) => { if (!ok) return hand(v); aiCopied = null; if ($('#mbox .aistp')) app.closeModal(); });
    };
    try { if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(got, () => hand('', 'paste_noclip')); else hand('', 'paste_noclip'); } catch (e) { hand('', 'paste_noclip'); }
  }
  function pasteWindow(text) {
    app.modal(`<div class="mhead"><h2>${esc(t('m_paste'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('und_close'))}">${BQ.X}</button></div>
      <p class="muted">${esc(t('paste_note'))}</p><textarea class="sharebox pastebox" id="pasteBox" rows="7" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(t('paste_ph'))}"></textarea>
      <div class="mrow2 end"><button class="btn" data-act="ai">${esc(t('back'))}</button><button class="btn pri" data-act="pasteopen">${esc(t('paste_open'))}</button></div>`, 'blur');
    const b = $('#pasteBox'); if (b) { if (text) b.value = text; if (!app.phone()) b.focus(); }
  }
  const loadQR = () => (root.qrcode ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }));
  /** The link itself is not shown: the button copies it. Where the browser refuses, it appears, selected, to copy by hand.
   *  o: { url, title, note } for a link that is not the one of the diagram (blocks: js/subui.js) */
  app.shareWindow = shareWindow;
  async function shareWindow(o) {
    const url = o ? o.url : await app.shareLink();
    // (the table of a source that reads a file is in the diagram: it does not go in a link, and the file is what to share)
    const data = !o && [S.root, ...Object.values(S.root.defs)].some((c) => c.blocks.some((b) => b.type === 'src' && b.p.kind === 'fichier'));
    if (!o && url.length > (data ? 8000 : 32000)) {
      app.modal(`<div class="mhead"><h2>${esc(t('m_share'))}</h2><button class="hbtn ico" data-act="closemodal">${BQ.X}</button></div><p>${esc(t(data ? 'share_bigdata' : 'share_big'))}</p><div class="mrow2"><button class="btn pri" data-act="save">${esc(t('m_save'))}</button></div>`);
      return;
    }
    app.modal(`<div class="mhead"><h2>${esc(o ? o.title : t('m_share'))}</h2><button class="hbtn ico" data-act="closemodal">${BQ.X}</button></div>
      <p class="muted">${esc(o ? o.note : t('share_note'))}</p><div class="mrow2"><button class="btn pri" data-act="copylink">${esc(t('share_copy'))}</button></div>
      <textarea class="sharebox" id="shareUrl" readonly rows="3" hidden>${esc(url)}</textarea><div id="qr"></div>`);
    app._shareUrl = url;
    try {
      await loadQR();
      const q = root.qrcode(0, 'L'); q.addData(url, 'Byte'); q.make();
      $('#qr').innerHTML = `<div class="qr">${q.createSvgTag({ cellSize: 3, margin: 4, scalable: true })}</div>`;
    } catch (e) { $('#qr').innerHTML = `<span class="muted">${esc(t('share_noqr'))}</span>`; }
  }
  app.action = (act, el) => {
    const m = S.model;
    if (act === 'closemenu') { /* the cross of the sheet: the click handler closes the menu */ }
    else if (act === 'undo') app.undo();
    else if (act === 'redo') app.redo();
    else if (act === 'examples') examplesWindow();
    else if (act === 'physdata') BQ.physdata.open();
    else if (act === 'eqtool') BQ.eqtool.open();
    else if (act === 'closemodal') app.closeModal();
    else if (act === 'tour') BQ.demo.open();
    else if (act === 'keys') BQ.keys.help();
    else if (act === 'new') app.newTab(app.blank());
    else if (act === 'rename') app.renameTab(app.tabIdx);
    else if (act === 'dock') app.setDock(S.lay.dock === 'off' ? 'show' : 'off');
    else if (act === 'palette') app.setPalette(!!S.lay.palOff);
    else if (act === 'panel') { S.lay.panel = !S.lay.panel; saveLay(); app.refresh(); BQ.plots.resize(); BQ.editor.fit(); }
    else if (act === 'openfile') $('#fileIn').click();
    else if (act === 'save') app.save();
    else if (act === 'share') shareWindow();
    else if (act === 'ai') aiWindow();
    else if (act === 'paste') pasteWindow();
    else if (act.startsWith('aicopy:')) { const k = act.slice(7); app._aiText = app.aiTextOf(k, aiGuide); copyText(app._aiText, (ok) => { if (ok) { aiCopied = k; if ($('#mbox .aistp')) aiWindow(); } }, true); }
    else if (act === 'aipaste') aiPaste();
    else if (act === 'aifile') { app.closeModal(); app.action('openfile'); }
    else if (act === 'copyfinds') copyText(app._findsText);
    else if (act === 'pasteopen') { const v = $('#pasteBox').value; if (!v.trim()) return true; app.openText(v).then((ok) => { if (ok) { aiCopied = null; if ($('#pasteBox')) app.closeModal(); } }); }   // (not understood: the window stays, the text can be put right)
    else if (act === 'copylink') copyText(app._shareUrl, (ok) => { const b = $('#shareUrl'); if (b) { b.hidden = ok; if (!ok) { b.focus(); b.select(); } } });
    else if (act === 'csv') app.csv();
    else if (/^report(go|dl)?$/.test(act)) BQ.report.action(act);
    else if (act === 'unditas') app.unditas();
    else if (act.startsWith('undsend:')) { app.closeModal(); app.unditas(act.slice(8)); }
    else if (act === 'undcsv') { app.closeModal(); app.csv(); }
    else if (act === 'settings') settingsWindow();
    else if (act === 'theme') app.nextTheme();
    else if (act.startsWith('theme:')) { app.setTheme(act.slice(6)); settingsAgain(act); }
    else if (act.startsWith('style:')) app.edit(t('m_style'), () => { m.ui.style = act.slice(6); }, null, { hard: true }), app.renderPalette(), settingsAgain(act);
    else if (act === 'player') app.setPlayer(!S.lay.player);
    // where the plots are a tab of the panel (phone, tablet): one button on the diagram brings them up
    else if (act === 'toggleloops') app.toggleLoops();
    else if (act === 'simrun') app.simulate();
    else if (act === 'usedt') app.useDt();
    else if (act === 'dtshut') { if (app.run.part) partShut = app.run.part; const q = app.dtSays(); if (q) dtShut = q.key; app.simUI(); }
    else if (act === 'simstop') app.stopSim();
    else if (act === 'showplots') { S.tab = 'plots'; if (S.sheet === 'min') S.sheet = 'half'; app.refresh(); BQ.plots.resize(); }
    else if (act.startsWith('toggle:')) app.edit(t('m_display'), () => { const k = act.slice(7); m.ui[k] = k === 'units' ? m.ui.units === false : !m.ui[k]; });
    else if (act.startsWith('wu:')) app.edit(t('m_wu'), () => { if (act === 'wu:') delete S.root.ui.wu; else S.root.ui.wu = act.slice(3); });
    else if (act === 'tosi') { app.edit(t('si_menu'), () => { m.ui.si = true; delete m.ui.siKeep; }, null, { hard: true }); app.toast(t('si_done')); }
    else if (act === 'keepsi') app.edit(t('si_keep'), () => { m.ui.siKeep = true; });
    else if (act === 'unitfill') { const L = app.unitFills(); if (L.length) { app.edit(t('act_unit'), () => { for (const [b, u] of L) b.unit = u; }, null, { hard: true }); app.toast(L.length === 1 ? t('un_filled1') : t('un_filled', L.length)); } }
    else if (act === 'zoomin') BQ.editor.zoom(1.25);
    else if (act === 'zoomout') BQ.editor.zoom(0.8);
    else if (act === 'zoomfit') BQ.editor.fit();
    // the sheet of the phone has three sizes: one button makes it smaller (down to its tabs alone), the other larger
    else if (act === 'sheetdown' || act === 'sheetup') { const o = SHEETS, i = Math.max(0, o.indexOf(S.sheet)); S.sheet = o[Math.max(0, Math.min(2, i + (act === 'sheetup' ? 1 : -1)))]; app.refresh(); BQ.plots.resize(); }
    else return false;
    return true;
  };
  const saveLay = () => LS.set('bq.lay', JSON.stringify(S.lay));
  app.saveLay = saveLay;
  /** The animation bar (⟲ ▶, the instant shown) is put away by default: without it the diagram and the plots show the end of the run. */
  app.setPlayer = (on) => {
    S.lay.player = !!on; saveLay();
    BQ.plots.stop();
    if (!on) S.t = Infinity;
    app.refresh(); BQ.plots.resize();
  };
  app.saveLay = saveLay;
  app.setLang = (l) => { BQ.lang = l; BQ.search.reset(); LS.set('bq.lang', l); document.documentElement.lang = l; if (S.root.name === BQ.tIn('untitled', app._lang0)) S.root.name = t('untitled'); app._lang0 = l; $('#tabbar').dataset.html = ''; app.renderPalette(); app.refresh(); BQ.plots.refreshTexts(); BQ.plots.render(true); if (app.fs) app.fs.refresh && app.fs.refresh(); if (BQ.demo) BQ.demo.langChanged(); };

  // ---------------------------------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------------------------------
  app.init = async () => {
    const q = new URLSearchParams(location.search);
    app.demo = !!root.BQ_DEMO;
    BQ.lang = q.get('lang') || LS.get('bq.lang') || 'fr';
    if (!['fr', 'en', 'es'].includes(BQ.lang)) BQ.lang = 'fr';
    app._lang0 = BQ.lang;
    document.documentElement.lang = BQ.lang;
    try { Object.assign(S.lay, JSON.parse(LS.get('bq.lay')) || {}); } catch (e) { /* first visit */ }
    delete S.lay.meas;
    S.lay.ph = Object.assign({ full: true, trace: true, vec: true, dvec: true, zoom: false }, S.lay.ph || {});
    if (S.lay.dock === true) S.lay.dock = 'bottom'; else if (S.lay.dock === false) S.lay.dock = 'off';                // the first version kept yes / no
    if (!['bottom', 'side', 'max', 'off'].includes(S.lay.dock)) S.lay.dock = 'bottom';
    if (S.lay.dock === 'max') S.lay.dock = S.lay.last === 'side' ? 'side' : 'bottom';                               // a visit never starts with the diagram covered
    // the diagrams of the last visit (one tab each); a diagram that comes by link or by ?ex= opens in a tab of its own
    { const o = BQ.tabstore.read(LS.get('bq.tabs')), cur = SS.get(); let at = null;
      o.items.forEach((q, i) => { let model; try { model = app.normalize(JSON.parse(q.json)); } catch (e) { return; /* not read: the others are, and it stays in the list */ } const tb = { model, sid: q.id, seen: q.json, saved: JSON.stringify(model) }; app.tabs.push(tb); if (at === null && i === o.active) at = tb; });
      app.tabIdx = Math.max(0, app.tabs.findIndex((tb) => tb.sid === cur)); if (!app.tabs.some((tb) => tb.sid === cur) && at) app.tabIdx = app.tabs.indexOf(at);
      owned = app.tabs.slice(); }
    if (app.demo) app.tabs = [{ model: app.normalize(app.blank()) }];
    if (!app.tabs.length) { let old = null; try { old = JSON.parse(LS.get('bq.model')); } catch (e) { /* none */ } app.tabs = [{ model: app.normalize(old && old.app === 'bloquitos' ? old : BQ.examples.list()[0].build()) }]; app.tabIdx = 0; }
    const linked = await app.fromHash(), exq = BQ.examples.list().find((e) => e.id === q.get('ex'));
    if (linked) history.replaceState(null, '', location.pathname + location.search);
    const parcel = BQ.sub.isParcel(linked) ? linked : null;                 // (blocks that arrive alone: said once the page is there)
    BQ.subui.init(LS);
    const lread = linked && !parcel && linked.app === 'bloquitos' && Array.isArray(linked.blocks) ? BQ.reader.read(linked) : null;      // (what a link holds is read as a file is)
    const arrive = lread ? lread.model : exq ? exq.build() : null;
    if (arrive) { const cur = app.tabs[app.tabIdx].model; if (cur.blocks.length || (cur.notes || []).length || cur.params.trim() || cur.eq) { app.tabs.push({ model: app.normalize(arrive) }); app.tabIdx = app.tabs.length - 1; } else app.tabs[app.tabIdx].model = app.normalize(arrive); }
    app.setRoot(app.tabs[app.tabIdx].model, []);
    S.plotTab = S.model.ui.plotTab || 'time';
    S.sheet = 'half';
    if (['bloc', 'params', 'plots', 'sim', 'tree'].includes(q.get('tab'))) S.tab = q.get('tab');
    if (['time', 'phase'].includes(q.get('plot'))) S.plotTab = q.get('plot');
    BQ.editor.init();
    BQ.notes.init();
    BQ.panel.init();
    BQ.plots.init();
    app.renderPalette();
    app.changed({ hard: true });
    BQ.editor.fit();
    BQ.plotwin.ready = true;
    // the very first visit: the animated guide is offered; ?tour=1 (a link for students) starts it
    const first = !app.demo && !LS.get('bq.tabs') && !LS.get('bq.model') && !arrive;
    if (q.get('tour') === '1' && !app.demo) { history.replaceState(null, '', location.pathname); setTimeout(() => BQ.demo.open(), 60); }
    else if (first && !parcel && !q.get('bib') && !LS.get('bq.tour')) BQ.demo.invite();
    if (lread && lread.finds.length) readWindow(lread.finds);
    if (parcel) BQ.subui.arrive(parcel);
    BQ.subui.library(q.get('bib'));                                         // (?bib=ds46: the link of a library)

    document.addEventListener('click', (e) => {
      const mb = e.target.closest('[data-menu]');
      if (mb) { const el = $('#menu'); if (!el.hidden && el.dataset.kind === mb.dataset.menu) { closeMenu(); return; } el.dataset.kind = mb.dataset.menu; openMenu(mb.dataset.menu, mb); return; }
      const inMenu = e.target.closest('#menu');
      const lg = e.target.closest('[data-lang]');
      if (lg) { app.setLang(lg.dataset.lang); if (inMenu) refillMenu(); else closeMenu(); return; }
      const ex = e.target.closest('[data-example]');
      const ext = e.target.closest('[data-ext]');
      if (ext) { examplesWindow(ext.dataset.ext); return; }
      if (ex) { app.closeModal(); app.openModel(BQ.examples.list()[+ex.dataset.example].build()); return; }
      const ta = e.target.closest('[data-tabact]');
      if (ta) {
        const [act, ks] = ta.dataset.tabact.split(':'), k = +ks; closeMenu();
        if (act === 'rename') { if (k !== app.tabIdx) app.switchTab(k); app.renameTab(k); }
        else if (act === 'dup') app.dupTab(k);
        else if (act === 'clear') app.emptyTab(k);
        else if (act === 'close') app.closeTab(k);
        else if (act === 'others') app.closeTabs(k);
        else if (act === 'all') app.closeTabs(null);
        return;
      }
      const cx = e.target.closest('[data-ctabx]');
      if (cx) { app.closeTab(+cx.dataset.ctabx); return; }
      const ct = e.target.closest('[data-ctab]');
      if (ct && !e.target.closest('input')) { app.switchTab(+ct.dataset.ctab); return; }
      const tab = e.target.closest('#tabs [data-tab]');
      if (tab) { S.tab = tab.dataset.tab; if (S.sheet === 'min') S.sheet = 'half'; app.refresh(); return; }
      const fam = e.target.closest('[data-fam]');
      if (fam && fam.dataset.fam === 'find') { app.find(true); return; }
      if (e.target.closest('#palQx')) { app.find(false); return; }
      if (fam) { S.family = fam.dataset.fam; if (S.family === 'txt' && S.place) { S.place = null; app.refresh(); } app.renderPalette(); return; }
      if (e.target.closest('[data-palnote]')) { BQ.notes.add(); return; }
      const a = e.target.closest('.hdr [data-act], #menu [data-act], #modal [data-act], .zoomb [data-act], .ptabs [data-act], .grabrow [data-act], .pbar [data-act], #siBar [data-act], #plotsBtn, #loopBtn, #simBtn, #simBar [data-act], #palTog');
      if (a && app.action(a.dataset.act, a)) { if (inMenu) { if (MENU_STAYS(a.dataset.act)) refillMenu(); else closeMenu(); } return; }
      const dp = e.target.closest('[data-dockpos]');
      if (dp) { app.setDock(dp.dataset.dockpos); return; }
      const pw = e.target.closest('[data-plotwin]');
      if (pw) { BQ.plotwin[pw.dataset.plotwin](); return; }
      const lb = e.target.closest('#layCtl [data-lay]');
      if (lb) { const k = lb.dataset.lay; if (k === 'panel') app.action('panel'); else if (BQ.plotwin.on()) BQ.plotwin.back(k); else app.setDock(S.lay.dock === k ? 'off' : k); return; }
      if (!inMenu) closeMenu();
      if (e.target.id === 'modal') app.closeModal();
    });
    $('#tabbar').addEventListener('dblclick', (e) => { const ct = e.target.closest('[data-ctab]'); if (ct && !e.target.closest('.ctab-x, input')) app.renameTab(+ct.dataset.ctab); });
    $('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) f.text().then((txt) => app.open(txt)); e.target.value = ''; });
    $('#stat').addEventListener('click', () => { const e = app.run && app.run.errors[0]; const q = e || (app.run && app.run.res && (app.run.res.error || (app.run.res.stopped && app.run.res.stopped.why && app.run.res.stopped) || app.run.res.warnings[0])) || {}, id = q.block; if (q.flat) app.jump(q.flat); else if (id) app.select({ b: id }, { open: true }); else if (app.run && app.run.pm.nErr) { S.tab = 'params'; app.refresh(); } else if (app.run && app.run.units && app.run.units.warns.length) app[app.run.units.warns[0].flat ? 'jump' : 'select'](app.run.units.warns[0].flat || { b: app.run.units.warns[0].block }, { open: true }); else if (app.loops().n) app.toggleLoops(); });
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      const inField = e.target.closest && e.target.closest('input, textarea, select, [contenteditable], math-field, .spring');
      if (mod && (k === 'z' || k === 'y') && $('#modal').hidden) { e.preventDefault(); if (k === 'y' || e.shiftKey) app.redo(); else app.undo(); return; }
      if (e.key === 'Escape') { if (BQ.search.isOpen()) BQ.search.close(); else if (!$('#modal').hidden) app.closeModal(); else if (!$('#menu').hidden) closeMenu(); else if (BQ.editor.cancel()) { /* placing or wiring stopped */ } else if (e.target.id === 'palQ') app.find(false); else if (inField) e.target.blur(); else if (S.family === 'find') app.find(false); else if (S.sel.length) app.select(null); else if (app.wide() && S.lay.dock === 'max') app.setDock('max'); else if (S.path.length) app.go(S.path.slice(0, -1)); return; }
      // (a box or a slider clicked in the panel keeps the keyboard; back over the diagram, the keys are for the diagram)
      const quiet = inField && e.target.matches('input[type=checkbox], input[type=range]') && !/^(Arrow|Home|End|Page|Tab)/.test(e.key) && BQ.keys.onDiagram();
      // F: full screen, wherever the mouse is, but never while one writes (asked by Franco, 1/1/2027; Shift + F flips a block)
      if (k === 'f' && !mod && !e.altKey && !e.shiftKey && (!inField || e.target.matches('input[type=checkbox], input[type=range]'))) { e.preventDefault(); if (!e.repeat) $('#fsBtn').click(); return; }
      if (inField && !quiet) return;
      // « / » (or Ctrl + F): the quick search of a block, under the pointer (js/search.js)
      if (((e.key === '/' && !mod && !e.altKey) || (mod && k === 'f' && !e.shiftKey && !e.altKey)) && $('#modal').hidden && $('#menu').hidden) { e.preventDefault(); app.quickFind(); return; }
      if ($('#modal').hidden && $('#menu').hidden && !BQ.search.isOpen() && BQ.keys.press(e, mod, k)) { e.preventDefault(); return; }
      if (BQ.editor.key(e, mod, k)) e.preventDefault();
    }, true);
    BQ.keys.init();
    document.addEventListener('beforeinput', (e) => { if (e.inputType === 'historyUndo') { e.preventDefault(); app.undo(); } else if (e.inputType === 'historyRedo') { e.preventDefault(); app.redo(); } }, true);
    let wasDocked = app.wide();
    window.addEventListener('resize', () => { const d = app.wide(); if (d !== wasDocked) { wasDocked = d; if (d && S.tab === 'plots') S.tab = 'bloc'; app.refresh(); } BQ.editor.resize(); BQ.plots.resize(); app.fixStrip(); if (BQ.notes) BQ.notes.render(); });
    if (root.ResizeObserver) new ResizeObserver(() => app.fixStrip()).observe($('#palStrip'));
    $('#palStrip').addEventListener('scroll', () => app.fixStrip(), { passive: true });
    {
      // the thumb is dragged; a press on the track brings the strip there
      const bar = $('#palBar'), st = $('#palStrip');
      let g = null;
      const to = (x) => { const r = bar.getBoundingClientRect(), w = $('#palThumb').offsetWidth, over = st.scrollWidth - st.clientWidth; st.scrollLeft = over * Math.max(0, Math.min(1, (x - r.left - g.off) / Math.max(1, r.width - w))); };
      bar.addEventListener('pointerdown', (e) => {
        const tr = $('#palThumb').getBoundingClientRect(), on = e.target.id === 'palThumb';
        g = { id: e.pointerId, off: on ? e.clientX - tr.left : tr.width / 2 };
        bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); e.preventDefault();
        if (!on) to(e.clientX);
      });
      bar.addEventListener('pointermove', (e) => { if (g && g.id === e.pointerId) to(e.clientX); });
      const end = (e) => { if (g && g.id === e.pointerId) { g = null; bar.classList.remove('drag'); } };
      bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
    }
    // The menu of a tab with the finger: held still on it for half a second (an iPhone sends no « contextmenu »). The
    // click that may follow when the finger is lifted is not one: it would close the menu, or change of diagram.
    let holdT = 0, hold0 = null, held = false;
    document.addEventListener('pointerdown', (e) => {
      clearTimeout(holdT); held = false; hold0 = null;
      const ct = e.pointerType !== 'mouse' && e.isPrimary && e.target.closest && e.target.closest('#tabbar [data-ctab]');
      if (!ct || e.target.closest('input')) return;
      hold0 = { x: e.clientX, y: e.clientY };
      holdT = setTimeout(() => { if (!ct.isConnected) return; const q = ct.getBoundingClientRect(); held = true; tabMenu(+ct.dataset.ctab, Math.max(q.left, 8), q.bottom + 2); }, 500);
    }, true);
    document.addEventListener('pointermove', (e) => { if (hold0 && Math.hypot(e.clientX - hold0.x, e.clientY - hold0.y) > 9) { clearTimeout(holdT); hold0 = null; } }, { passive: true, capture: true });
    for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { clearTimeout(holdT); hold0 = null; }, true);
    document.addEventListener('click', (e) => { if (held && e.target.closest('#tabbar')) { e.stopPropagation(); e.preventDefault(); } held = false; }, true);
    // The right button belongs to the app: no browser menu (reload, « view source »…) over the diagram, the plots
    // or the panel. Text fields keep theirs, for copy and paste. The tabs of the diagrams have a menu of their own.
    document.addEventListener('contextmenu', (e) => {
      const ct = e.target.closest && e.target.closest('#tabbar [data-ctab]');
      if (ct && !e.target.closest('input')) { e.preventDefault(); clearTimeout(holdT); if (!held) tabMenu(+ct.dataset.ctab, e.clientX, e.clientY); return; }
      if (!(e.target.closest && e.target.closest('input:not([type=range]):not([type=checkbox]), textarea, [contenteditable], math-field'))) e.preventDefault();
    });
    if (root.AppFullscreen) app.fs = root.AppFullscreen.install({ holdEscape: () => !!(S.place || S.connect), onEscape: () => BQ.editor.cancel(), button: $('#fsBtn'), texts: () => ({ fullscreen: t('fullscreen') + ' (F)', exitFullscreen: t('exit_fullscreen') + ' (F)', exitPill: t('exit_pill') }) });
    // palette: a tap adds the block in the middle of the view; dragging it out of the palette places it
    $('#pal').addEventListener('pointerdown', (e) => {
      const it = e.target.closest('[data-pal]');
      if (!it) return;
      const { type, preset } = app.palItems()[+it.dataset.pal], x0 = e.clientX, y0 = e.clientY;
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
        if (made) { app.toSel(); app.changed({ hard: true }); if (made.type === 'env') BQ.envwin.open(made.id); return; }
        // (the finger scrolled the palette, or slid away: nothing is added)
        if (ev.type === 'pointercancel' || Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12) return;
        // a tap: the block is chosen; it is put down where the user clicks on the diagram (a second tap lets it go)
        const same = S.place && S.place.type === type && JSON.stringify(S.place.preset) === JSON.stringify(preset);
        S.place = same ? null : { type, preset, rot: 0, flip: false };
        S.connect = null; S.sel = [];
        if (S.place && S.sheet !== 'min' && window.innerWidth < 900) S.sheet = 'min';
        if (S.place && document.activeElement === $('#palQ')) $('#palQ').blur();      // (a result of the search: the keyboard of a phone goes away, the diagram is there to be touched)
        app.renderPalette(); app.refresh();
      };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') app._mouse = { x: e.clientX, y: e.clientY, over: !!(e.target.closest && e.target.closest('#diag')) }; }, { passive: true, capture: true });
    $('#palQ').addEventListener('input', (e) => { S.findQ = e.target.value; app.renderPalette(); $('#palStrip').scrollLeft = 0; });
    // Enter: the first block found is chosen, as by a tap on it — it is put down by a click on the diagram
    $('#palQ').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const it = app.palItems()[0];
      if (!it) return;
      e.target.blur();
      if (it.note) { BQ.notes.add(); return; }
      S.place = { type: it.type, preset: it.preset, rot: 0, flip: false }; S.connect = null; S.sel = [];
      if (S.sheet !== 'min' && window.innerWidth < 900) S.sheet = 'min';
      app.renderPalette(); app.refresh();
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
    const dock = $('#dock'), dsplit = $('#dockSplit');
    const setH = (h) => { if (h) dock.style.height = Math.round(h) + 'px'; else dock.style.removeProperty('height'); };
    const setDW = (w) => { if (w) $('#app').style.setProperty('--dock-w', Math.round(w) + 'px'); else $('#app').style.removeProperty('--dock-w'); };
    setH(S.lay.dockH); setDW(S.lay.dockW);
    // the bar between the diagram and the plots: their height when they are under it, their width when beside it
    dsplit.addEventListener('pointerdown', (e) => {
      dsplit.setPointerCapture(e.pointerId); dsplit.classList.add('on');
      const work = dock.parentNode.getBoundingClientRect(), side = S.lay.dock === 'side';
      const mv = (ev) => {
        if (side) { S.lay.dockW = Math.max(280, Math.min(work.width - 260, dock.getBoundingClientRect().right - ev.clientX)); setDW(S.lay.dockW); }
        else { S.lay.dockH = Math.max(150, Math.min(work.height - 190, dock.getBoundingClientRect().bottom - ev.clientY)); setH(S.lay.dockH); }
        BQ.editor.resize(); BQ.plots.resize();
      };
      const up = () => { dsplit.classList.remove('on'); dsplit.removeEventListener('pointermove', mv); dsplit.removeEventListener('pointerup', up); saveLay(); };
      dsplit.addEventListener('pointermove', mv); dsplit.addEventListener('pointerup', up);
    });
    dsplit.addEventListener('dblclick', () => { if (S.lay.dock === 'side') { S.lay.dockW = 0; setDW(0); } else { S.lay.dockH = 0; setH(0); } saveLay(); BQ.editor.resize(); BQ.plots.resize(); });
    // the sheet of the phone: its bar is dragged up and down. Past 24 px it goes one height further, and then to the
    // height nearest to the finger: one long drag goes from one end to the other.
    const grab = $('#grab');
    grab.addEventListener('pointerdown', (e) => {
      const y0 = e.clientY, i0 = Math.max(0, SHEETS.indexOf(S.sheet)); let moved = false;
      const H = $('#app').clientHeight, h = document.querySelector('.hdr').offsetHeight, tops = [H - 80, (H + h) / 2, 0];   // (the top of the sheet at each height)
      const near = (y) => tops.reduce((b, v, i) => (Math.abs(v - y) < Math.abs(tops[b] - y) ? i : b), 0);
      const to = (i) => { if (S.sheet === SHEETS[i]) return; S.sheet = SHEETS[i]; app.refresh(); BQ.plots.resize(); };
      grab.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        const dy = ev.clientY - y0;
        if (Math.abs(dy) <= 24) { if (moved) to(i0); return; }
        moved = true;
        const n = near(ev.clientY - 17);                                     // (17: the middle of the bar)
        to(dy < 0 ? Math.min(2, Math.max(i0 + 1, n)) : Math.max(0, Math.min(i0 - 1, n)));
      };
      const end = () => { grab.removeEventListener('pointermove', mv); grab.removeEventListener('pointerup', up); grab.removeEventListener('pointercancel', end); };
      const up = () => { end(); if (!moved) to(S.sheet === 'half' ? 0 : 1); };   // a tap: put away / bring back
      grab.addEventListener('pointermove', mv); grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', end);
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => app.init());
  else app.init();
})(window);
