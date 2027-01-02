/* Application state: circuit, view, selection, undo history, solving, persistence. */
(function (root) {
  'use strict';
  const DCS = root.DCS;
  const C = DCS.comp, N = DCS.netlist, S = DCS.solver, U = DCS.units, I = DCS.i18n;

  const DEMO = root.DCS_DEMO || null;   // inside the guide: nothing is read from or kept in this browser
  const mem = {};
  const LS = DEMO ? {
    get(k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    set(k, v) { mem[k] = String(v); }
  } : {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; /* private mode, or no room left */ } }
  };
  const plain = (s) => String(s).replace(/<sub>(.*?)<\/sub>/g, '$1').replace(/<[^>]+>/g, '');

  const DEFAULT_SETTINGS = {
    style: 'us', ivLoad: false, reqSteps: false, wheelDir: 'auto', flowScale: 'lin', realDir: false, rubber: true, showWireI: false, showV: true, showI: true, showP: false, showNodes: false, animate: false, colorV: false,
    showNames: true, showValues: true, showState: true, grid: true, digits: 3, tempC: 27, defModel: 'cvd', opSupplies: true, simSpeed: 1
  };

  const app = {
    circuit: { comps: [], wires: [] },
    view: { scale: 22, ox: 60, oy: 60 },
    minScale: 6, maxScale: 80,
    settings: Object.assign({}, DEFAULT_SETTINGS),
    sel: new Set(),
    noteSel: null, noteFold: new Map(),   // Text blocks (js/notes.js): the one selected, which are folded
    hover: null,
    overlay: {},
    tool: 'select',
    place: null,
    port: null,
    thev: null,       // {a, b, loadId, res}
    hiNode: null,
    undoStack: [], redoStack: [],
    prevStates: {}, prevV: null,
    net: null, result: null, flow: null,
    t: (k, v) => I.t(k, v),
    tp: (k, v) => plain(I.t(k, v))
  };
  // the simulation in time of a circuit with capacitors or inductors (sim.js)
  app.sim = DCS.sim.create(app);

  /* ---------- ids and names ---------- */
  let idCounter = 1;
  function syncIds() {
    let m = 0;
    for (const o of app.circuit.comps.concat(app.circuit.wires, app.circuit.notes || [])) {
      const n = parseInt(String(o.id).replace(/\D/g, ''), 10);
      if (n > m) m = n;
    }
    idCounter = m + 1;
  }
  const newId = (p) => p + (idCounter++);
  app.newWireId = () => newId('w');
  app.newNoteId = () => newId('n');   // (a Text block: js/notes.js)
  // (inputs of a digital sheet: A, B, C… as in a truth table; its first clock: CLK)
  function nameFor(type) {
    const used = new Set(app.circuit.comps.map(c => c.name));
    if (type === 'din') for (const ch of 'ABCDEFGH') if (!used.has(ch)) return ch;
    if (type === 'dclk' && !used.has('CLK')) return 'CLK';
    return nextName(C.TYPES[type].prefix);
  }
  function nextName(prefix) {
    let m = 0;
    const re = new RegExp('^' + prefix + '(\\d+)$');
    for (const c of app.circuit.comps) { const r = re.exec(c.name || ''); if (r) m = Math.max(m, +r[1]); }
    return prefix + (m + 1);
  }

  /* ---------- history ---------- */
  const snap = () => JSON.stringify(app.circuit);
  let redoSaved = null;
  app.checkpoint = function () {
    app.undoStack.push(snap());
    if (app.undoStack.length > 200) app.undoStack.shift();
    redoSaved = app.redoStack.slice();
    app.redoStack.length = 0;
    app.ui && app.ui.updateHistory();
  };
  app.dropCheckpoint = function () {
    app.undoStack.pop();
    if (redoSaved) app.redoStack = redoSaved;
    redoSaved = null;
    app.ui && app.ui.updateHistory();
  };
  // (a snapshot that starts with WHOLE: another circuit was loaded over this one; it comes back as it was)
  const WHOLE = '~';
  const mark = (json) => (json[0] === WHOLE ? WHOLE : '');
  app.undo = function (silent) {
    if (!app.undoStack.length) return;
    const j = app.undoStack.pop();
    if (!silent) app.redoStack.push(mark(j) + snap());
    clearedStep(j, 'c', app.redoStack);
    restore(j);
    afterLoad();
  };
  app.redo = function () {
    if (!app.redoStack.length) return;
    const j = app.redoStack.pop();
    app.undoStack.push(mark(j) + snap());
    clearedStep(j, 'r', app.undoStack);
    restore(j);
    afterLoad();
  };
  /* The step of « Clear » (app.emptyTab), undone ('c') or done again ('r'): what was written for the report of the
   * circuit and in the equation tool comes back, or goes, with it. */
  function clearedStep(j, way, other) {
    const t = app.tabs && app.tabs[app.tabIdx], q = t && t.cleared;
    if (!q || q[way] !== j) return;
    if (way === 'c') { q.r = other[other.length - 1]; for (const f of ['paper', 'eq']) if (!t[f]) t[f] = q[f]; }
    else { q.c = other[other.length - 1]; for (const f of ['paper', 'eq']) { if (t[f]) q[f] = t[f]; delete t[f]; } }
  }
  // (the way the circuit is looked at, transient or steady state and the time scale, is not undone: it is that
  // of the circuit, and comes back only with a whole circuit)
  function restore(json) {
    if (json[0] === WHOLE) { app.circuit = JSON.parse(json.slice(1)); return; }
    const sim = app.circuit.sim;
    app.circuit = JSON.parse(json);
    if (sim) app.circuit.sim = sim; else delete app.circuit.sim;
  }
  function afterLoad() {
    const ids = new Set(app.circuit.comps.map(c => c.id).concat(app.circuit.wires.map(w => w.id)));
    for (const id of Array.from(app.sel)) if (!ids.has(id)) app.sel.delete(id);
    if (app.noteSel && !(app.circuit.notes || []).some(n => n.id === app.noteSel)) app.noteSel = null;
    syncIds();
    nameByKind();   // (an undo may bring back a sheet of the other kind)
    joinQuiet = true;   // (and what an undo brings back is left as it was)
    try { app.commit(); } finally { joinQuiet = false; }
  }

  /* ---------- solving ---------- */
  /* The circuit solved at the instant t of the varying sources, touching nothing of the app's state (for the
   * axes of the I–V plots while Play runs). prev: { states, v } of the previous instant, updated in place. */
  app.solveAt = function (t, prev) {
    // (a circuit with capacitors or inductors: the solution kept for that instant)
    if (app.sim.active) { const r = app.sim.at(t); return { net: app.net, res: r && r.ok ? r : { ok: false, issues: [] } }; }
    const t0 = C.wave.t;
    C.wave.t = t;
    try {
      const net = N.build(app.circuit);
      const res = S.solve(net.ckt, { prevStates: prev.states, tempC: app.settings.tempC, prevV: prev.v && prev.v.length === net.ckt.nodeCount ? prev.v : null });
      if (res.ok) {
        prev.states = Object.assign({}, prev.states, res.states); prev.v = res.v;
        mergeRGB(res, net);
        const wc = N.wireCurrents(net, res, S);
        for (const [id, s] of wc.sw) res.el[id] = { v: 0, i: s.i, tc: [s.i, -s.i], p: 0, state: null, loop: s.loop };
      }
      return { net, res };
    } finally { C.wave.t = t0; }
  };
  /* ---------- digital sheets ----------
   * A tab is analog or digital (circuit.kind === 'digital'), never both. A digital sheet is not solved: its
   * blocks are evaluated by logic.js. app.dig keeps what the sheet remembers between two evaluations (the
   * content of the flip-flops, the last values), its time (clocks) and whether the time runs. */
  const DG = DCS.digital, LG = DCS.logic;
  app.digital = () => !!(app.circuit && app.circuit.kind === 'digital');
  // an electrotechnics sheet (circuit.kind === 'power'): the analog engine, always in the periodic steady state,
  // read in RMS values and powers (pui.js), with the network of the sheet (circuit.ac: f, V phase, U line)
  app.power = () => !!(app.circuit && app.circuit.kind === 'power');
  /* the instants: an electrotechnics sheet is in steady state and shows RMS values and mean powers, so neither
   * the time (its pill, its speed, play / pause) nor the cursor of the oscilloscope; unless a diode is in the
   * circuit: then the instant tells when it conducts (its colour with the flow, the cursor on the curves) */
  app.instants = () => !app.power() || app.circuit.comps.some(C.isDiode);
  app.kind = () => (app.digital() ? 'digital' : app.power() ? 'power' : 'analog');
  app.pw = null;
  app.dig = { st: LG.newState(), t: 0, paused: true, model: null, cv: {} };
  app.digReset = function () {
    app.dig.st = LG.newState(); app.dig.t = 0; app.dig.model = null; app.dig.cv = {};
    if (app.ui && app.ui.digi) app.ui.digi.clearTrace();
  };
  const digEnv = () => ({ t: app.dig.t, pressed: C.pressed });
  function digitalChanged(live) {
    const net = N.build(app.circuit);
    app.net = net;
    app.sim.sync(net, false);
    const d = app.dig;
    d.model = LG.compile(app.circuit, net);
    d.cv = LG.settle(d.model, d.st, digEnv());
    presentDigital(live, false);
  }
  function presentDigital(live, tick) {
    const d = app.dig;
    DG.live.cv = d.cv; DG.live.radix = app.circuit.radix || 'hex';
    app.result = { ok: true, digital: true, v: [], el: {}, issues: [], states: {} };
    app.badIds = new Set(d.model.issues.map(i => i.id));
    app.wireCur = new Map(); app.pw = null; app.flow = null; app.thev = null; app.port = null;
    if (app.ui && app.ui.digi) app.ui.digi.record(d.t);
    if (app.ui) {
      if (tick) app.ui.digi.live(); else if (live) app.ui.updateLive(); else app.ui.update();
      if (app.ui.syncWaveChip) app.ui.syncWaveChip();
    }
    app.requestRender();
    digSync();
  }
  // the time of a digital sheet: it runs only when there is a clock and Play is on
  let digRaf = 0, digLast = 0;
  const digRuns = () => app.digital() && !app.dig.paused && !!app.dig.model && LG.clocks(app.dig.model).length > 0;
  app.digRuns = digRuns;
  function digAdvance(t1) {
    const d = app.dig, env = digEnv();
    const cv = LG.advance(d.model, d.st, env, t1, (t, v) => { d.cv = v; d.t = t; if (app.ui && app.ui.digi) app.ui.digi.record(t); });
    d.t = env.t;
    if (cv) presentDigital(true, true);
    else if (app.ui && app.ui.digi) app.ui.digi.tick();
  }
  function digFrame(ts) {
    digRaf = 0;
    if (!digRuns()) { digLast = 0; return; }
    digRaf = requestAnimationFrame(digFrame);
    const dt = digLast ? Math.min(0.1, (ts - digLast) / 1000) : 0;
    digLast = ts;
    if (dt > 0) digAdvance(app.dig.t + dt * app.sim.speed());
  }
  function digSync() { if (!digRaf && digRuns()) { digLast = 0; digRaf = requestAnimationFrame(digFrame); } }
  // one click = one rising edge of the clock (without a clock: one unit of time)
  app.digStep = function () {
    if (!app.digital() || !app.dig.model) return;
    app.dig.paused = true;
    digAdvance(LG.stepTarget(app.dig.model, app.dig.t));
    app.ui.update();
  };
  // a click on an input: the next value (0 ↔ 1; a number: + 1)
  app.digPoke = function (c) {
    c.props.val = ((+c.props.val || 0) + 1) & DG.mask(DG.bitsOf(c));
    app.circuitChanged(false);
    save();
  };
  // what is not an edit of the circuit (the base of the numbers, the chronogram shown; a value typed in a table)
  app.digSet = function (k, v) { if (v) app.circuit[k] = v; else delete app.circuit[k]; app.circuitChanged(false); save(); };
  app.digTouch = function (live) { app.circuitChanged(!!live); save(); };
  // a block dropped on a bus takes the width of the bus
  // (and the blocks after it in turn; also when a wire is drawn: the width follows the data. Inputs and
  // constants keep theirs, and so does a block that receives two different widths: that is a fault to show)
  function digAdopt() {
    for (let k = 0; k < 20; k++) {
      const m = LG.compile(app.circuit, N.build(app.circuit));
      let changed = false;
      for (const q of m.comps) {
        const c = q.c;
        if (!('bits' in c.props) || c.type === 'din' || c.type === 'dconst') continue;
        const sc = DG.scaling(c), want = new Set();
        q.pins.forEach((p, j) => { if (sc[j] && p.d === 'i' && p.net.drv) want.add(p.net.w); });
        if (want.size === 1 && !want.has(DG.bitsOf(c))) { c.props.bits = Array.from(want)[0]; changed = true; }
      }
      if (!changed) break;
    }
  }
  function digIssues() {
    const m = app.dig.model, out = [];
    const name = (id) => { const c = app.circuit.comps.find(x => x.id === id); return c ? (c.name || app.tp('c_' + c.type)) : id; };
    const pin = (i) => name(i.id) + (i.name ? '.' + i.name : '');
    const of = (kind) => m.issues.filter(i => i.kind === kind);
    const uniq = (a) => Array.from(new Set(a));
    if (m.osc) out.push({ level: 'error', text: app.t('iss_d_osc'), ids: [] });
    if (of('open').length) out.push({ level: 'error', text: app.t('iss_d_open', { ids: uniq(of('open').map(pin)).join(', ') }), ids: uniq(of('open').map(i => i.id)) });
    // a wire that carries fewer bits than the input it goes to: a splitter is missing, and the app can put it in
    // (the button on the card of the outputs joined, when there are several; else on that of the width)
    const offered = new Set();
    const fix = (iss, i, several) => {
      const j = (m.joins || []).find(q => q.net === i.net);
      if (!j || offered.has(j.net) || (j.outs.length > 1) !== several) return iss;
      offered.add(j.net);
      const key = DCS.djoin.keyOf(j);
      iss.fix = { label: app.t(several ? 'join_btn' : 'join_btn1', { n: j.w }), run: () => app.digJoin(key) };
      return iss;
    };
    for (const i of of('width')) out.push(fix({ level: 'error', text: app.t('iss_d_width', { ids: pin(i), want: i.want, got: i.got }), ids: [i.id] }, i, false));
    for (const i of of('multi')) out.push(fix({ level: 'error', text: app.t('iss_d_multi', { ids: uniq([name(i.id), name(i.other)]).join(', ') }), ids: [i.id, i.other] }, i, true));
    for (const i of of('range')) out.push({ level: 'error', text: app.t('iss_d_range', { ids: name(i.id), r: i.name, w: i.w }), ids: [i.id] });
    return out;
  }

  /* An output drawn to a wider input, or several drawn onto one wire that goes to it: the splitter that is
   * missing is put in (DCS.djoin), from the first wire on, so that the drawing can go on without a fault.
   * It is done by itself on the edit that makes the fault, as a step of its own (one undo takes it away, and it
   * does not come back by itself), and it is offered on the fault card whenever the fault is there. */
  let joinSeen = null, joinQuiet = false, joinBusy = false;
  app.digJoin = function (key, auto) {
    const p = app.digital() ? DCS.djoin.plan(app.circuit, key) : null;
    if (!p) { if (!auto) app.toast(app.t('join_fail'), 6000); return false; }
    app.checkpoint();
    const gone = new Set(p.remove);
    app.circuit.wires = app.circuit.wires.filter(w => !gone.has(w.id));
    for (const id of gone) app.sel.delete(id);
    const names = p.order.map(id => { const c = app.circuit.comps.find(x => x.id === id); return c ? (c.name || app.tp('c_' + c.type)) : id; });
    app.circuit.comps.push(Object.assign({ id: newId('c'), name: nameFor('dsplit') }, p.comp));
    for (const [x1, y1, x2, y2] of p.wires) app.circuit.wires.push({ id: newId('w'), x1, y1, x2, y2 });
    joinBusy = true;
    try { app.commit(); } finally { joinBusy = false; }
    app.toast(app.t(p.free ? 'join_part' : 'join_done', { ids: names.join(', '), n: p.w, a: names[0] }), 8000);
    app.requestRender();
    return true;
  };
  // (by itself only on an edit of the drawing, a wire drawn or a block moved: not while a number of bits is
  // being typed in the panel, where the fault card offers it)
  let joinDrawn = '';
  function autoJoin() {
    const keys = ((app.dig.model && app.dig.model.joins) || []).map(DCS.djoin.keyOf);
    const fresh = joinSeen ? keys.filter(k => !joinSeen.has(k)) : [];
    const drawn = app.circuit.wires.map(w => [w.x1, w.y1, w.x2, w.y2].join()).join(';') + '|' + app.circuit.comps.map(c => [c.id, c.x, c.y, c.rot, c.flip ? 1 : 0, c.diag ? 1 : 0].join()).join(';');
    const edited = drawn !== joinDrawn;
    joinSeen = new Set(keys); joinDrawn = drawn;
    if (fresh.length && edited && !joinQuiet && !joinBusy) app.digJoin(fresh[0], true);
  }

  let ssKeyTold = null;
  app.compName = (id) => { const base = String(id).split('#')[0]; const c = app.circuit.comps.find(x => x.id === base); return c ? (c.name || app.tp('c_' + c.type)) : id; };
  /* What is pinned to the wires by a point follows the wires when they move: the names of the nodes, the
   * nodes and the wires read by the oscilloscope. The geometry of the last change is kept; a point that lay on
   * a wire now moved goes to the same place on that wire (an end to that end, a point inside it to the same
   * fraction of its length); on a wire that is gone, to a terminal of a component of the same node. */
  let geo = null;   // { circuit, wires: Map id -> wire, old: a copy of the circuit then }
  const onSeg = (x, y, w) => Math.abs((w.x2 - w.x1) * (y - w.y1) - (w.y2 - w.y1) * (x - w.x1)) < 1e-9 && (x - w.x1) * (x - w.x2) <= 1e-9 && (y - w.y1) * (y - w.y2) <= 1e-9;
  const same = (a, b) => a.x1 === b.x1 && a.y1 === b.y1 && a.x2 === b.x2 && a.y2 === b.y2;
  function along(x, y, o, w) {
    if (x === o.x1 && y === o.y1) return [w.x1, w.y1];
    if (x === o.x2 && y === o.y2) return [w.x2, w.y2];
    const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1), f = L ? Math.hypot(x - o.x1, y - o.y1) / L : 0;
    let nx = w.x1 + f * (w.x2 - w.x1), ny = w.y1 + f * (w.y2 - w.y1);
    // (on a wire along the grid, a point of the grid)
    if (w.y1 === w.y2) nx = Math.round(nx); else if (w.x1 === w.x2) ny = Math.round(ny);
    return [nx, ny];
  }
  function followWires() {
    const c = app.circuit;
    if (!geo || geo.circuit !== c) return;
    const now = new Map(c.wires.map(w => [w.id, w]));
    if (c.wires.length === geo.wires.size && c.wires.every(w => geo.wires.has(w.id) && same(geo.wires.get(w.id), w))) return;
    let oldNet = null;
    // (a terminal of the node of the point, in the circuit as it was, where it is now)
    const byTerm = (x, y) => {
      try { oldNet = oldNet || N.build(geo.old); } catch (e) { return null; }
      const nd = oldNet.nodeOf(x, y);
      if (nd == null || !oldNet.nodes[nd]) return null;
      for (const p of oldNet.nodes[nd].points) for (const [k, j] of p.terms) {
        const cc = c.comps.find(q => q.id === k.id);
        if (cc && cc.type !== 'ground') { const t = C.terminals(cc)[j]; if (t) return [t[0], t[1]]; }
      }
      return null;
    };
    // (a point still on a wire along the same line as one it was on: it stays, the wire was cut in two at a
    // component dropped on it, joined to another, or slid along itself)
    const par = (a, b) => Math.abs((a.x2 - a.x1) * (b.y2 - b.y1) - (a.y2 - a.y1) * (b.x2 - b.x1)) < 1e-9;
    const stays = (x, y, on) => on.some(o => now.has(o.id) && same(o, now.get(o.id))) || c.wires.some(w => onSeg(x, y, w) && on.some(o => par(o, w)));
    // (and whatever the move, the point stays in its node: a node with components keeps one of them)
    let newNet = null;
    const sameNode = (x, y, m) => {
      try { oldNet = oldNet || N.build(geo.old); newNet = newNet || N.build({ comps: c.comps, wires: c.wires }); } catch (e) { return true; }
      const a = oldNet.nodeOf(x, y);
      if (a == null || !oldNet.nodes[a]) return true;
      const key = (k, j) => k.id + ':' + j;
      const had = new Set();
      for (const p of oldNet.nodes[a].points) for (const [k, j] of p.terms) had.add(key(k, j));
      if (!had.size) return true;
      const b = newNet.nodeOf(m[0], m[1]);
      if (b == null || !newNet.nodes[b]) return false;
      return newNet.nodes[b].points.some(p => p.terms.some(([k, j]) => had.has(key(k, j))));
    };
    const move = (x, y) => {
      const on = Array.from(geo.wires.values()).filter(o => onSeg(x, y, o));
      if (!on.length) return null;
      const o = on.find(q => now.has(q.id));
      const m = stays(x, y, on) ? [x, y] : o ? along(x, y, o, now.get(o.id)) : null;
      if (m && sameNode(x, y, m)) return m[0] === x && m[1] === y ? null : m;
      return byTerm(x, y);
    };
    for (const nn of c.nodeNames || []) { const m = move(nn.x, nn.y); if (m) { nn.x = m[0]; nn.y = m[1]; } }
    const sw = c.sweep;
    if (sw && Array.isArray(sw.ys)) for (const y of sw.ys) {
      if (Array.isArray(y.n)) { const m = move(y.n[0], y.n[1]); if (m) y.n = m; }
      else if (Array.isArray(y.wi)) {
        // (a wire read: both ends of the piece with the wire under its middle)
        const mx = (y.wi[0] + y.wi[2]) / 2, my = (y.wi[1] + y.wi[3]) / 2;
        const on = Array.from(geo.wires.values()).filter(o => onSeg(mx, my, o));
        // (the same wire, moved or stretched: the same place along it; a wire cut in two or joined to another
        // leaves the piece read where it was)
        const o = on.find(q => now.has(q.id) && !same(q, now.get(q.id)));
        if (!o) continue;
        const w = now.get(o.id);
        if (!onSeg(mx, my, w) && c.wires.some(q => q !== w && onSeg(mx, my, q) && par(o, q))) continue;   // (cut in two: on the other piece)
        y.wi = along(y.wi[0], y.wi[1], o, w).concat(along(y.wi[2], y.wi[3], o, w));
      }
    }
  }
  function keepGeo() {
    const c = app.circuit;
    geo = { circuit: c, wires: new Map(c.wires.map(w => [w.id, Object.assign({}, w)])),
      old: { comps: c.comps.map(q => Object.assign({}, q, { props: Object.assign({}, q.props) })), wires: c.wires.map(w => Object.assign({}, w)) } };
  }
  let motorIter = 0, motorPass = false;
  function motorAgain() {
    if (motorIter > 15) return;
    if (++motorIter > 15) {
      // (it does not settle: the motors at their rated voltage, and the generic word)
      for (const c of app.circuit.comps) if (c.type === 'motor') N.motorU.set(c.id, +c.props.Un);
      if (app.toast) app.toast(app.t('pw_motor_fail'), 6000);
    }
    setTimeout(() => { motorPass = true; try { app.circuitChanged(false); } finally { motorPass = false; } }, 0);
  }
  app.circuitChanged = function (live) {
    // (an electrotechnics sheet: cosines, unless the circuit keeps the convention of the sine)
    C.wave.cos = app.power() && !app.circuit.sinref;
    if (!motorPass) motorIter = 0;
    followWires(); keepGeo();
    if (app.digital()) return digitalChanged(live);
    if (app.power()) syncNet();
    const net = N.build(app.circuit);
    app.net = net;
    // with capacitors or inductors the solution comes from the simulation in time
    let res = app.sim.sync(net, live);
    // asked for its steady state, a circuit that has none is shown in time again, with a word on why (and the
    // button of the steady state is dimmed as long as the circuit stays the same)
    if (!live && app.sim.active && app.sim.mode() === 'ss' && app.sim.ssWhy() && !app.power()) {
      const why = app.sim.ssWhy();
      const o = Object.assign({}, app.circuit.sim);
      delete o.ss;
      if (Object.keys(o).length) app.circuit.sim = o; else delete app.circuit.sim;
      res = app.sim.sync(net, live);
      if (app.toast) app.toast(app.ssText(why), 8000);
    }
    // (independent parts of the circuit, one of which has no steady state: said once, when it is worked out)
    const ssx = app.sim.active && app.sim.mode() === 'ss' ? app.sim.ss : null;
    if (!live && ssx && ssx.failed && ssx.full && ssKeyTold !== ssx.key && app.toast) {
      ssKeyTold = ssx.key;
      app.toast(ssx.failed.map(f => app.t('iss_ss_part', { ids: f.dyn.map(app.compName).join(', ') })).join(' '), 8000);
    }
    if (!res && app.sim.active) res = { ok: false, issues: [{ level: 'error', code: 'noconv', ids: [] }] };
    if (!res) {
      res = S.solve(net.ckt, { prevStates: app.prevStates, tempC: app.settings.tempC, prevV: app.prevV && app.prevV.length === net.ckt.nodeCount ? app.prevV : null });
      if (res.ok) { app.prevStates = Object.assign({}, app.prevStates, res.states); app.prevV = res.v; }
    }
    present(res, live, false);
  };
  // a solution becomes what the app shows (tick: the time moved on, nothing else changed)
  function present(res, live, tick) {
    const net = app.net;
    // (the bar of the simulation first: it takes room over the circuit, which may be fitted below)
    if (!tick && app.ui && app.ui.syncWaveChip) app.ui.syncWaveChip();
    if (res.ok) mergeRGB(res, net);
    app.result = res;
    const bad = new Set();
    for (const iss of res.issues || []) if (iss.level === 'error') for (const id of iss.ids) bad.add(String(id).split('#')[0]);
    app.badIds = bad;
    // A and B stay while the circuit changes: the analysis follows it (it goes only with the wires under A
    // and B, or with the load element)
    if (app.thev && !tick && !app.power()) computeThevenin();
    app.wireCur = res.ok ? N.wireCurrents(net, res, S) : new Map();
    if (res.ok) closedSwitches(res, app.wireCur);
    // (an electrotechnics sheet: the RMS values and the powers of one period of the steady state)
    app.pw = app.power() && res.ok && DCS.pwcalc ? DCS.pwcalc(app) : null;
    if (app.power() && app.thev) powerPort();
    // (the motors take constant power: solved again with the voltage they really have, until it holds)
    if (app.pw && !live && !tick && DCS.pwcalc.motorStep(app)) motorAgain();
    if (!live) app.flowPeak = 0;
    buildFlow();
    if (!live) app.ui && app.ui.update();
    else app.ui && app.ui.updateLive();
    app.requestRender();
    if (!tick) app.syncWave();
    else if (app.ui && app.ui.syncWaveChip) app.ui.syncWaveChip();
  }
  // closed switches: 0 V, and the current that the wire graph gives them (indeterminate inside a loop).
  // A changeover switch: i is the current that enters its common terminal, v the voltage across the open
  // contact (common → that contact); tc: the currents that enter at the common terminal, at A and at B
  function closedSwitches(res, wc) {
    for (const [id, s] of wc.sw) {
      if (s.sw && s.sw.type === 'spdt') {
        // (the contact the wire graph went through: where its piece ends)
        const tb = C.terminals(s.sw)[2], onB = Math.abs(tb[0] - s.x2) < 1e-6 && Math.abs(tb[1] - s.y2) < 1e-6;
        const open = res.el[id];
        res.el[id] = { v: open ? open.v : 0, i: s.i, tc: onB ? [s.i, 0, -s.i] : [s.i, -s.i, 0], p: 0, state: null, loop: s.loop };
      } else res.el[id] = { v: 0, i: s.i, tc: [s.i, -s.i], p: 0, state: null, loop: s.loop };
    }
  }
  // a solution of the simulation dressed like the one shown (the oscilloscope reads the switches and the
  // potentiometers from it)
  app.dress = function (res, net, wires) {
    if (!res || !res.ok) return res;
    if (!res.dressed) { mergeRGB(res, net); res.dressed = 1; }
    if (wires && res.dressed < 2) {
      try { closedSwitches(res, N.wireCurrents(net || app.net, res, S)); } catch (e) { /* (not that netlist) */ }
      res.dressed = 2;
    }
    return res;
  };

  /* ---------- the time: sources that vary, capacitors and inductors. The shared time runs in slow motion (a
   * page of the oscilloscope always takes the same seconds on screen), the circuit is solved again about 30
   * times a second (without capacitors or inductors each instant is a DC operating point; with them the
   * simulation moves on); the panel follows a few times a second ---------- */
  // (a varying source or a switch worked by a clock)
  app.waving = () => !!(app.circuit && app.circuit.comps.some(C.varying));
  // something moves with the time (the Play button, the oscilloscope)
  app.timed = () => app.waving() || app.sim.active;
  const running = () => (app.sim.active ? app.sim.runs() : app.waving());
  app.running = running;
  // the values of the solution change as the time runs: the panel gives them on pause only
  app.varying = () => !app.digital() && running() && !C.wave.paused;
  // (the time moves on only when the circuit is solved: C.wave.t is always the instant of app.result, so that
  // whatever is computed from the time between two solutions, a curve of a DC sweep, matches the point shown)
  let waveRaf = 0, waveLast = 0, waveSolved = 0, wavePane = 0, wavePend = 0;
  function waveFrame(ts) {
    waveRaf = 0;
    if (!running() || C.wave.paused) { waveLast = 0; wavePend = 0; return; }
    waveRaf = requestAnimationFrame(waveFrame);
    wavePend += waveLast && !C.wave.scrub ? Math.min(0.1, (ts - waveLast) / 1000) : 0;
    waveLast = ts;
    if (ts - waveSolved < 30) return;
    waveSolved = ts;
    const dt = Math.min(0.1, wavePend);
    wavePend = 0;
    if (app.sim.active) {
      const res = app.sim.tick(dt);
      if (res) present(res, true, true);
    } else {
      C.wave.t += dt * app.sim.rate();
      app.circuitChanged(true);
    }
    if (ts - wavePane > 250) { wavePane = ts; if (app.ui && app.ui.refreshPane) app.ui.refreshPane(); }
  }
  app.syncWave = function () {
    if (!waveRaf && running() && !C.wave.paused) { waveLast = 0; waveRaf = requestAnimationFrame(waveFrame); }
    if (app.ui && app.ui.syncWaveChip) app.ui.syncWaveChip();
  };
  app.toggleWave = function () {
    if (app.digital()) { app.dig.paused = !app.dig.paused; digSync(); app.ui.update(); return; }
    C.wave.paused = !C.wave.paused;
    app.syncWave();
    // on pause the panel shows the instant reached in full (the equation, kept still while Play runs)
    if (C.wave.paused && app.ui) app.ui.update();
  };
  /* the simulation: from t = 0 again; transient ↔ steady state; the length of time of a page (×2, ÷2); speed */
  /* ---------- the network of an electrotechnics sheet ----------
   * Every source of the sheet works at the frequency of the sheet; a new source takes its voltage. When the
   * voltage of the network changes, the sources that were at the voltage of the network follow it (not those
   * given another value by hand); the loads given by their plate (rated voltage) do not. */
  app.net0 = () => (DCS.powerUI ? DCS.powerUI.netOf(app.circuit) : { f: 50, V: 230, U: 400 });
  function syncNet() {
    const n = app.net0();
    for (const c of app.circuit.comps) if (C.TYPES[c.type].power && 'f' in c.props) c.props.f = n.f;
  }
  app.setNet = function (v) {
    const old = app.net0();
    const n = { f: +v.f, V: +v.V, U: +v.U };
    if (n.f === old.f && n.V === old.V && n.U === old.U) return;
    app.checkpoint();
    app.circuit.ac = n;
    const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
    for (const c of app.circuit.comps) {
      if (c.type === 'acv' && near(+c.props.Vrms, old.V)) c.props.Vrms = n.V;
      if (c.type === 'src3' && near(+c.props.U, old.U)) c.props.U = n.U;
    }
    LS.set('dcs.acnet', JSON.stringify(n));
    app.commit();
  };

  app.simReset = function () {
    if (app.digital()) { app.digReset(); app.circuitChanged(false); return; }
    app.sim.reset();
    if (!app.sim.active) C.wave.t = 0;
    app.circuitChanged(false);
  };
  app.ssText = (why) => app.t('iss_ss_' + (why === 'slow' || why === 'noperiodic' || why === 'drift' ? 'slow' : why === 'nocommon' ? 'np' : why === 'dc' ? 'dc' : 'none'));
  app.simMode = function (ss) {
    if (!!(app.circuit.sim && app.circuit.sim.ss) === !!ss) return;
    // (known to have none: said again, not tried again — unless it only ran out of time)
    if (ss && app.sim.ssWhy()) {
      if (app.sim.ssWhy() !== 'slow') { app.toast(app.ssText(app.sim.ssWhy()), 8000); return; }
      app.sim.ssBad = null;
    }
    const o = Object.assign({}, app.circuit.sim);
    if (ss) o.ss = 1; else delete o.ss;
    if (Object.keys(o).length) app.circuit.sim = o; else delete app.circuit.sim;
    app.commit();
  };
  app.simZoom = function (d) {
    const z = Math.max(-8, Math.min(14, app.sim.zoomOf() + d));
    if (z === app.sim.zoomOf()) return;
    const o = Object.assign({}, app.circuit.sim);
    const zk = app.sim.zoomKey();
    if (z) o[zk] = z; else delete o[zk];
    if (Object.keys(o).length) app.circuit.sim = o; else delete app.circuit.sim;
    // (the page of the plot against time keeps the instant shown; whole periods only: the sources keep their phase)
    if (!app.sim.active && z >= 0) { const sp = app.sim.viewSpan(); if (sp > 0) C.wave.t = C.wave.t % sp; }
    const span0 = app.sim.span, was = app.sim.active;
    app.commit();
    // (no further: a page of far too many periods of the fastest source)
    if (was && app.sim.active && d > 0 && app.sim.span === span0) { app.circuit.sim = Object.assign({}, app.circuit.sim, { [zk]: z - d }); if (!app.circuit.sim[zk]) delete app.circuit.sim[zk]; if (!Object.keys(app.circuit.sim).length) delete app.circuit.sim; app.commit(); }
  };
  app.simSpeed = function (v) {
    app.settings.simSpeed = v;
    app.saveSettings();
    app.syncWave();
  };
  app.commit = function () {
    splitWires();
    insertIntoWires();
    // collinear pieces join; a selected piece hands its selection over to the wire it became part of
    const selW = app.circuit.wires.filter(w => app.sel.has(w.id)).map(w => [w.x1, w.y1, w.x2, w.y2]);
    if (DCS.tidy.joinLines(app).changed && selW.length) {
      const on = (x, y, w) => (x - w.x1) * (w.y2 - w.y1) === (y - w.y1) * (w.x2 - w.x1) && (x - w.x1) * (x - w.x2) <= 0 && (y - w.y1) * (y - w.y2) <= 0;
      for (const w of app.circuit.wires) if (selW.some(([x1, y1, x2, y2]) => on(x1, y1, w) && on(x2, y2, w))) app.sel.add(w.id);
      const live = new Set(app.circuit.wires.map(w => w.id).concat(app.circuit.comps.map(c => c.id)));
      for (const id of Array.from(app.sel)) if (!live.has(id)) app.sel.delete(id);
    }
    app.circuitChanged(false);
    save();
    if (app.digital()) autoJoin(); else joinSeen = null;
  };

  // A wire that has a branch on it (the end of another wire, or a component terminal, in its middle) is cut
  // in two at that point, so that every piece can be selected, moved or deleted on its own.
  function splitWires() {
    const wires = app.circuit.wires;
    const pts = new Map();
    const add = (x, y) => pts.set(x + ',' + y, [x, y]);
    for (const w of wires) { add(w.x1, w.y1); add(w.x2, w.y2); }
    for (const c of app.circuit.comps) for (const [x, y] of C.terminals(c)) add(x, y);
    const all = Array.from(pts.values());
    const out = [];
    let changed = false;
    for (const w of wires) {
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy;
      const cuts = [];
      if (L2 > 0) for (const [x, y] of all) {
        if ((x - w.x1) * dy - (y - w.y1) * dx !== 0) continue;
        const t = (x - w.x1) * dx + (y - w.y1) * dy;
        if (t > 0 && t < L2) cuts.push([t, x, y]);
      }
      if (!cuts.length) { out.push(w); continue; }
      changed = true;
      cuts.sort((a, b) => a[0] - b[0]);
      let px = w.x1, py = w.y1;
      const sel = app.sel.has(w.id);
      cuts.concat([[L2, w.x2, w.y2]]).forEach(([, x, y], k) => {
        const piece = k === 0 ? Object.assign(w, { x1: px, y1: py, x2: x, y2: y }) : { id: newId('w'), x1: px, y1: py, x2: x, y2: y };
        if (k > 0 && sel) app.sel.add(piece.id);
        out.push(piece);
        px = x; py = y;
      });
    }
    if (changed) app.circuit.wires = out;
  }
  app.splitWires = splitWires;

  app.monitors = [null, null];   // pinned I–V plots (two floating windows)

  // A two-terminal component dropped on a wire is inserted in it: the piece of wire that would join its two
  // terminals (and short it) is removed. Only for the components just placed, moved, pasted or rotated.
  app.inserted = new Set();
  function insertIntoWires() {
    if (!app.inserted.size) return;
    const ids = app.inserted;
    app.inserted = new Set();
    const joins = (w, a, b) => (w.x1 === a[0] && w.y1 === a[1] && w.x2 === b[0] && w.y2 === b[1]) || (w.x1 === b[0] && w.y1 === b[1] && w.x2 === a[0] && w.y2 === a[1]);
    for (const c of app.circuit.comps) {
      if (!ids.has(c.id)) continue;
      let short;
      if (C.TYPES[c.type].digital) {
        // a logic block dropped on a wire: the piece left between one of its inputs and one of its outputs goes
        // (a NOT, a two's complement or a ROM put in the middle of a wire; a splitter between its bus and a piece)
        const pins = C.TYPES[c.type].pins(c), at = C.terminals(c);
        const side = (p) => (p.d === 'x' ? (p.bus ? 'i' : 'o') : p.d);
        short = app.circuit.wires.filter(w => pins.some((p, i) => pins.some((q, j) => j > i && side(p) !== side(q) && joins(w, at[i], at[j]))));
      } else {
        // two-terminal components, and the potentiometer between its ends A and B (the wiper stays free)
        if (c.type === 'ground' || (C.TYPES[c.type].terms.length !== 2 && c.type !== 'pot')) continue;
        const [a, b] = C.terminals(c);
        short = app.circuit.wires.filter(w => joins(w, a, b));
      }
      if (!short.length) continue;
      const gone = new Set(short.map(w => w.id));
      app.circuit.wires = app.circuit.wires.filter(w => !gone.has(w.id));
      for (const id of gone) app.sel.delete(id);
    }
  }

  // the three junctions of an RGB LED become one result with four terminal currents
  function mergeRGB(res, net) {
    // the blocks of an electrotechnics sheet: the currents at their terminals, their power (and across two
    // terminals, the voltage and the current of a two-terminal element)
    const blocks = (net || app.net || {}).blocks;
    if (blocks) for (const [id, b] of blocks) {
      if (b.ids.some(e => !res.el[e])) continue;
      const tc = b.terms.map(list => list.reduce((s, [e, k]) => s + res.el[e].tc[k], 0));
      const o = { tc, p: b.ids.reduce((s, e) => s + res.el[e].p, 0), state: null, block: true };
      if (tc.length === 2) { const cn = (net || app.net).compNodes.get(id); o.v = (res.v[cn[0]] || 0) - (res.v[cn[1]] || 0); o.i = tc[0]; }
      res.el[id] = o;
    }
    for (const c of app.circuit.comps) {
      if (c.type === 'pot') {
        const a = res.el[c.id + '#a'], b = res.el[c.id + '#b'];
        if (!a || !b) continue;
        // terminals A, B, W; halves AW and WB in the passive convention A → W → B
        res.el[c.id] = { tc: [a.tc[0], b.tc[1], a.tc[1] + b.tc[0]], p: a.p + b.p, aw: { v: a.v, i: a.i }, wb: { v: b.v, i: b.i }, state: null };
        continue;
      }
      // a changeover switch worked by a clock: its two contacts (one closed, the other open)
      if (c.type === 'spdt') {
        const a = res.el[c.id + '#a'], b = res.el[c.id + '#b'];
        if (!a || !b) continue;
        // (the closed one has 0 V across it, the open one carries no current; v is V_AB = V(A) − V(B))
        // (worked by a voltage: state 'on' while it rests on A)
        res.el[c.id] = { v: b.v - a.v, i: a.tc[0] + b.tc[0], tc: [a.tc[0] + b.tc[0], a.tc[1], b.tc[1]], p: 0, state: C.vdriven(c) ? a.state : null };
        continue;
      }
      if (c.type !== 'rgbled') continue;
      const ch = [0, 1, 2].map(k => res.el[c.id + '#' + k]);
      if (ch.some(x => !x)) continue;
      const ca = c.props.common === 'ca';
      const tc = ch.map(x => (ca ? x.tc[1] : x.tc[0]));
      tc.push(-tc.reduce((a, b) => a + b, 0));
      res.el[c.id] = { tc, p: ch.reduce((a, x) => a + x.p, 0), ch: ch.map(x => ({ v: x.v, i: x.i, state: x.state })), state: null };
      if (res.states) ch.forEach((x, k) => { if (x.state) res.states[c.id + '#' + k] = x.state; });
    }
  }

  app.issues = function () {
    const res = app.result, out = [];
    if (!res) return out;
    if (res.digital) return app.dig.model ? digIssues() : out;
    const name = (id) => { const base = String(id).split('#')[0]; const c = app.circuit.comps.find(x => x.id === base); return c ? (c.name || app.tp('c_' + c.type)) : id; };
    for (const iss of res.issues) out.push({ level: iss.level, text: app.t('iss_' + iss.code, { ids: iss.ids.map(name).join(', ') }), ids: iss.ids });
    // (a network of resistors only, e.g. for its equivalent resistance, needs no reference)
    const resOnly = app.circuit.comps.every(c => c.type === 'resistor' || c.type === 'pot');
    if (app.net && app.net.noGround && !resOnly && !app.power()) out.push({ level: 'warn', text: app.t('iss_noground'), ids: [] });
    for (const c of app.circuit.comps) if (C.isDep(c) && !C.ctrlOf(c, app.circuit)) out.push({ level: 'warn', text: app.t('iss_noctrl', { ids: c.name }), ids: [c.id] });
    for (const c of app.circuit.comps) if (C.follows(c) && !C.leaderOf(c, app.circuit)) out.push({ level: 'warn', text: app.t('iss_nolink', { ids: c.name }), ids: [c.id] });
    for (const c of app.circuit.comps) if (C.vdriven(c) && !C.vctrlOf(c, app.circuit)) out.push({ level: 'warn', text: app.t('iss_novctrl', { ids: c.name }), ids: [c.id] });
    if (res.ok) for (const c of app.circuit.comps) {
      const r = res.el[c.id];
      if (!r) continue;
      const imax = c.props.Imax;
      const i = c.type === 'led' ? r.i : c.type === 'rgbled' ? Math.max(...r.ch.map(q => q.i)) : null;
      if (c.type === 'lamp') { const ls = C.lampState(c, r); if (ls.state === 'hot') out.push({ level: 'warn', text: app.t('iss_lamphot', { ids: c.name, v: U.format(Math.abs(r.v), 'V'), vn: U.format(c.props.Vn, 'V', { trim: true }), p: Math.round(ls.b * 100) }), ids: [c.id] }); }
      if (i != null && i > imax * 1.0001) out.push({ level: 'warn', text: app.t('iss_ledmax', { ids: c.name, i: U.format(i, 'A'), imax: U.format(imax, 'A', { trim: true }) }), ids: [c.id] });
    }
    // (an electrotechnics sheet without any source: nothing drives it, and nothing gives it its reference —
    // the star point of the source, wired to N or not, is the reference of the sheet)
    const noSrc = app.power() && app.circuit.comps.length && !app.circuit.comps.some(c => ['acv', 'src3', 'vsource', 'isource'].includes(c.type));
    if (noSrc) out.push({ level: 'warn', text: app.t('iss_nosrc'), ids: [] });
    else if (res.ok && res.floating && res.floating.length) out.push({ level: 'warn', text: app.t('iss_floating'), ids: [] });
    // the simulation in time: it stopped, it found no steady state, something jumped
    const sim = app.sim;
    if (sim.active) {
      if (sim.mode() === 'tr' && sim.err && !sim.stuck) out.push({ level: 'error', text: app.t('iss_sim_stop', { t: U.format(sim.err.t || 0, 's') }), ids: [] });
      if (sim.mode() === 'ss' && sim.ss && sim.ss.fail) out.push({ level: 'info', text: app.ssText(sim.ss.fail), ids: [] });
      // (independent parts of the circuit: the one that has no steady state is shown without values)
      if (sim.mode() === 'ss' && sim.ss && sim.ss.failed) for (const f of sim.ss.failed) out.push({ level: 'info', text: app.t('iss_ss_part', { ids: f.dyn.map(name).join(', ') }), ids: f.ids });
      if (sim.mode() === 'ss' && sim.ss && sim.ss.dc && !res.ok) out.push({ level: 'info', text: app.t('iss_ss_dc'), ids: [] });
      if (sim.note) for (const j of sim.note.jumps) out.push({ level: 'info', text: app.t(j.kind === 'L' ? 'iss_jump_l' : 'iss_jump_c', { ids: name(j.id), a: U.format(j.from, j.kind === 'L' ? 'A' : 'V'), b: U.format(j.to, j.kind === 'L' ? 'A' : 'V') }), ids: [j.id] });
    }
    // (the inputs of an analyser not wired: a use of it, single-phase or without neutral, not a loose end; nor
    // the N of a three-phase source or load: a network of three wires)
    const loose = (o) => {
      const c = app.circuit.comps.find(q => q.id === o[2]);
      if (!c) return true;
      if (c.type === 'analyzer') return false;
      if (c.type === 'src3' || c.type === 'load3') { const t = C.terminals(c)[3]; return !(t && Math.abs(t[0] - o[0]) < 1e-9 && Math.abs(t[1] - o[1]) < 1e-9); }
      return true;
    };
    if (app.net && app.net.openTerms.some(loose)) out.push({ level: 'info', text: app.t('iss_openterm'), ids: [] });
    return out;
  };

  /* ---------- Thévenin ---------- */
  // node of a grid point: a terminal or wire end, or a point inside a wire
  function nodeAt(p, net, circuit) {
    net = net || app.net; circuit = circuit || app.circuit;
    const n = net.pointNode.get(N.key(p[0], p[1]));
    if (n != null) return n;
    for (const w of circuit.wires) {
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
      if (!dx && !dy) continue;   // a zero-length wire is not in the netlist
      if ((p[0] - w.x1) * dy - (p[1] - w.y1) * dx !== 0) continue;
      const t = (p[0] - w.x1) * dx + (p[1] - w.y1) * dy;
      if (t >= 0 && t <= dx * dx + dy * dy && net.wireNode.has(w.id)) return net.wireNode.get(w.id);
    }
    return null;
  }

  /* ---------- the port A–B cuts the circuit ----------
   * A and B picked on wires: the wires are cut at A and at B. When that splits the circuit in two, the
   * equivalent is the one of the side the user looks into, and the other side is left out. */
  // the two sides of the point X: two wire pieces (inside a wire, or the corner of two wires), or a component
  // terminal and the one wire that reaches it ({ term: true }: the cut separates the component from the wire)
  function halvesAt(net, wires, X) {
    const pt = net.points.get(N.key(X[0], X[1]));
    const terms = pt ? pt.terms : [];
    const out = [];
    for (const w of wires) {
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
      if ((X[0] - w.x1) * dy - (X[1] - w.y1) * dx !== 0) continue;
      const tt = (p) => (p[0] - w.x1) * dx + (p[1] - w.y1) * dy, t = tt(X);
      if (t < 0 || t > dx * dx + dy * dy) continue;
      const pts = [[w.x1, w.y1]].concat((net.inner.get(w.id) || []).map(p => [p.x, p.y]), [[w.x2, w.y2]]);
      let before = null, after = null;
      for (const p of pts) {
        const tp = tt(p);
        if (tp < t && (!before || tp > tt(before))) before = p;
        if (tp > t && (!after || tp < tt(after))) after = p;
      }
      if (before) out.push({ w, a: X, b: before });
      if (after) out.push({ w, a: X, b: after });
    }
    if (!terms.length) return out.length === 2 ? out : null;
    return terms.length === 1 && out.length === 1 ? [out[0], { term: true, comp: terms[0][0], a: X }] : null;
  }
  // the wires with the given pieces taken out
  function cutWires(wires, pieces) {
    const out = [];
    for (const w of wires) {
      const mine = pieces.filter(pc => pc.w.id === w.id);
      if (!mine.length) { out.push(w); continue; }
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy;
      const u = (p) => ((p[0] - w.x1) * dx + (p[1] - w.y1) * dy) / L2, at = (s) => [w.x1 + dx * s, w.y1 + dy * s];
      const gaps = mine.map(pc => [Math.min(u(pc.a), u(pc.b)), Math.max(u(pc.a), u(pc.b))]).sort((a, b) => a[0] - b[0]);
      let s = 0, k = 0;
      const keep = (s0, s1) => { const p = at(s0), q = at(s1); out.push({ id: w.id + '~' + (k++), x1: p[0], y1: p[1], x2: q[0], y2: q[1] }); };
      for (const [g0, g1] of gaps) { if (g0 > s) keep(s, g0); s = Math.max(s, g1); }
      if (s < 1) keep(s, 1);
    }
    return out;
  }
  // the two sides of the cut A–B: for each, its components, its wires and the pieces cut away from it
  function portCut(A, B) {
    const net = app.net, wires = app.circuit.wires;
    const hA = halvesAt(net, wires, A), hB = halvesAt(net, wires, B);
    if (!hA || !hB) return null;
    const c0 = { comps: app.circuit.comps, wires: cutWires(wires, hA.concat(hB).filter(h => !h.term)) };
    const n0 = N.build(c0);
    // groups of nodes joined through components (the ground symbols already share node 0)
    const par = Array.from({ length: n0.ckt.nodeCount }, (_, i) => i);
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (const c of c0.comps) { const ns = n0.compNodes.get(c.id); for (const n of ns) par[find(n)] = find(ns[0]); }
    const grp = (p) => { const n = n0.pointNode.get(N.key(p[0], p[1])); return n == null ? null : find(n); };
    // a wire piece belongs to the side of its far end; a terminal to the side of its component
    const side = (h) => grp(h.term ? h.a : h.b);
    const [a1, a2] = hA.map(side), [b1, b2] = hB.map(side);
    let pairs;
    if (a1 != null && a2 != null && a1 !== a2 && a1 === b1 && a2 === b2) pairs = [[hA[0], hB[0]], [hA[1], hB[1]]];
    else if (a1 != null && a2 != null && a1 !== a2 && a1 === b2 && a2 === b1) pairs = [[hA[0], hB[1]], [hA[1], hB[0]]];
    else return null;
    const sides = pairs.map(([ha, hb], k) => {
      const g = side(ha);
      const comps = c0.comps.filter(c => find(n0.compNodes.get(c.id)[0]) === g);
      const ws = c0.wires.filter(w => find(n0.wireNode.get(w.id)) === g)
        .concat([ha, hb].filter(h => !h.term).map((h, j) => ({ id: 'cut' + k + j, x1: h.a[0], y1: h.a[1], x2: h.b[0], y2: h.b[1] })));
      // which way A and B look into this side: along the kept wire piece, or towards the kept component
      const look = [ha, hb].map(h => {
        const to = h.term ? [h.comp.x, h.comp.y] : h.b, dx = to[0] - h.a[0], dy = to[1] - h.a[1];
        return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      });
      return { comps, wires: ws, names: comps.filter(c => c.type !== 'ground').map(c => c.name || app.tp('c_' + c.type)), cut: pairs[1 - k].filter(h => !h.term), look };
    });
    // by default the side that has an equivalent (no diode, transistor or saturating op-amp), else the larger one
    const lin = sides.map(s => !s.comps.some(c => C.isDiode(c) || (c.type === 'lamp' && c.props.lmodel === 'real') || c.type === 'rgbled' || c.type === 'bjt' || c.type === 'mosfet' || (c.type === 'opamp' && c.props.sat)));
    const n = sides.map(s => s.names.length);
    return { sides, def: lin[0] !== lin[1] ? (lin[1] ? 1 : 0) : n[1] > n[0] ? 1 : 0 };
  }

  function computeThevenin() {
    const th = app.thev;
    let net = app.net;
    th.res = null; th.err = null; th.net = null; th.circuit = null; th.cut = null;
    let na, nb, exclude = [];
    if (th.loadId) {
      const c = app.circuit.comps.find(x => x.id === th.loadId);
      if (!c) { app.thev = null; app.port = null; return; }
      const ts = C.terminals(c);
      th.a = ts[0]; th.b = ts[1];
      [na, nb] = net.compNodes.get(c.id);
      exclude = [c.id];
    } else {
      if (!th.a || !th.b) return;
      // the terminals are gone with their wires (circuit erased, wires deleted): no port any more
      if (nodeAt(th.a) == null || nodeAt(th.b) == null) { app.thev = null; app.port = null; return; }
      th.cut = portCut(th.a, th.b);
      if (th.cut) {
        // look into one side only: the circuit of that side, with the port at the cut
        if (th.side !== 0 && th.side !== 1) th.side = th.cut.def;
        const sd = th.cut.sides[th.side];
        th.circuit = { comps: sd.comps, wires: sd.wires, nodeNames: app.circuit.nodeNames };
        net = th.net = N.build(th.circuit);
      }
      na = nodeAt(th.a, net, th.circuit); nb = nodeAt(th.b, net, th.circuit);
      if (na == null || nb == null) { th.err = 'thev_err'; app.port = { a: th.a, b: th.b }; return; }
    }
    const sd = th.cut ? th.cut.sides[th.side] : null;
    // what the equivalent replaces, drawn in the port colour: the side looked into, or (no cut) the whole
    // circuit seen from the two nodes, without the load
    const side = sd ? { comps: new Set(sd.comps.map(c => c.id)), wires: sd.wires }
      : { comps: new Set(app.circuit.comps.filter(c => c.id !== th.loadId).map(c => c.id)), wires: app.circuit.wires.slice() };
    app.port = { a: th.a, b: th.b, cut: sd ? sd.cut : null, side, look: sd ? sd.look : null };
    if (na === nb) { th.err = 'thev_same'; return; }
    const r = S.thevenin(net.ckt, na, nb, { exclude, prevStates: app.prevStates, tempC: app.settings.tempC });
    if (r.error) { th.err = r.error === 'samenode' ? 'thev_same' : 'thev_err'; return; }
    th.res = r;
  }
  // an electrotechnics sheet: A on a conductor, B on the reference one, an arrow at A towards what is measured
  function powerPort() {
    const th = app.thev;
    if (th.loadId || !th.a) { app.thev = null; app.port = null; return; }
    if (nodeAt(th.a) == null || (th.b && nodeAt(th.b) == null)) { app.thev = null; app.port = null; return; }
    // (A picked, B not yet: A stays, marked)
    if (!th.b) { app.port = { a: th.a, b: null }; return; }
    const ar = app.ui && app.ui.pw ? app.ui.pw.abArrow() : null;
    app.port = { a: th.a, b: th.b, look: ar ? [[ar.dx, ar.dy], null] : null };
  }
  app.powerPort = powerPort;
  app.setThevSide = function (k) {
    if (!app.thev || !app.thev.cut) return;
    app.thev.side = k;
    app.circuitChanged();
  };
  app.portFromComp = function (c) {
    // (an electrotechnics sheet: the triangles of that element)
    if (app.power()) { app.thev = null; app.port = null; app.select([c.id]); app.setTool('select'); app.ui.sweep.openView('r', { tr: [c.id] }); app.requestRender(); return; }
    app.thev = { loadId: c.id };
    app.circuitChanged();
    app.setTool('select');
    app.ui.showTab('thev', true);
  };
  app.portPick = function (pt) {
    if (!app.thev || app.thev.loadId || (app.thev.a && app.thev.b)) app.thev = { a: pt, b: null };
    else app.thev.b = pt;
    app.port = { a: app.thev.a, b: app.thev.b };
    if (app.thev.b) {
      app.circuitChanged();
      app.setTool('select');
      // (an electrotechnics sheet: the wattmeter A–B, in the Triangles view of the plots)
      if (app.power()) app.ui.sweep.openView('r', { tr: 'ab' }); else app.ui.showTab('thev', true);
    } else {
      app.hint(app.t(app.power() ? 'tri_pickB' : 'thev_pickB'));
      app.ui.update();
      app.requestRender();
    }
  };
  app.clearThevenin = function () { app.thev = null; app.port = null; app.ui.update(); app.requestRender(); };

  /* ---------- current flow animation ---------- */
  // the pieces the dots run along, each with its current from (x1, y1) to (x2, y2), for one solution and the
  // currents of its wires
  function flowSegs(res, wireCur) {
    const segs = [];
    for (const pieces of wireCur.values()) for (const p of pieces) segs.push({ x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2, i: p.i });
    const inner = { opamp: [[-2, 1], [-2, -1], [2, 0]], bjt: [[-0.45, 0], [1, -1.15], [1, 1.15]], mosfet: [[-0.8, 0], [1, -0.78], [1, 0.78]], rgbled: [[-1.25, -1.1], [-1.25, 0], [-1.25, 1.1], [0.95, 0]] };
    for (const c of app.circuit.comps) {
      const r = res.el[c.id];
      if (!r) continue;
      const ts = C.terminals(c);
      if (ts.length === 2) segs.push({ x1: ts[0][0], y1: ts[0][1], x2: ts[1][0], y2: ts[1][1], i: r.i });
      else if (c.type === 'spdt') {
        // from the common terminal along the blade to the contact that carries the current
        for (const [j, y] of [[1, -1], [2, 1]]) {
          if (!r.tc[j]) continue;
          const path = [[-2, 0], [-0.9, 0], [0.9, y], [2, y]];
          let off = 0;
          for (let k = 0; k + 1 < path.length; k++) {
            const a = C.toWorld(c, path[k][0], path[k][1]), b = C.toWorld(c, path[k + 1][0], path[k + 1][1]);
            segs.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], i: -r.tc[j], off });
            off += Math.hypot(b[0] - a[0], b[1] - a[1]);
          }
        }
      }
      else if (c.type === 'pot') {
        // the dots follow the real path: along the track from A to the wiper contact and out through the wiper
        // arrow to W; the rest of the track carries the W–B current to B
        // the pieces of one path share the dot pattern (off = distance from the start of the path)
        const seg = (path, i) => {
          let off = 0;
          for (let k = 0; k + 1 < path.length; k++) {
            const a = C.toWorld(c, path[k][0], path[k][1]), b = C.toWorld(c, path[k + 1][0], path[k + 1][1]);
            segs.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], i, off });
            off += Math.hypot(b[0] - a[0], b[1] - a[1]);
          }
        };
        const iOut = -r.tc[2];   // from the track out through the wiper to W
        if (c.props.ctl === 'knob') {
          const R = C.ROT.R, rad = Math.PI / 180, d = C.ROT.a0 + (C.ROT.a1 - C.ROT.a0) * Math.max(0, Math.min(1, c.props.alpha));
          const arc = (from, to) => { const n = Math.max(1, Math.round(Math.abs(to - from) / 12)), pts = []; for (let k = 0; k <= n; k++) { const t = (from + (to - from) * k / n) * rad; pts.push([Math.cos(t) * R, Math.sin(t) * R]); } return pts; };
          seg([[-2, 0]].concat(arc(C.ROT.a0, d)), r.aw.i);
          seg(arc(d, C.ROT.a1).concat([[2, 0]]), r.wb.i);
          seg([[Math.cos(d * rad) * R, Math.sin(d * rad) * R], [0, 0], [0, -2]], iOut);
        } else {
          const x = C.potX(c);
          seg([[-2, 0], [x, 0]], r.aw.i);
          seg([[x, 0], [2, 0]], r.wb.i);
          seg([[x, 0], [x, -1.3], [0, -1.3], [0, -2]], iOut);
        }
      } else if (inner[c.type]) ts.forEach((t, j) => { const q = C.toWorld(c, inner[c.type][j][0], inner[c.type][j][1]); segs.push({ x1: t[0], y1: t[1], x2: q[0], y2: q[1], i: r.tc[j] }); });
      // the op-amp output current comes from V+ (sourcing) or goes to V− (sinking): along the drawn stub and
      // through the body to the output
      if (c.type === 'opamp' && app.settings.opSupplies !== false && r.iout != null) {
        const io = r.iout, side = (io >= 0 ? 1 : -1) * C.opampUp(c);
        const e = C.toWorld(c, C.SUP_X, side * C.SUP_END), b = C.toWorld(c, C.SUP_X, side * C.SUP_Y0), o = C.toWorld(c, 2, 0);
        const ia = Math.abs(io);
        if (io >= 0) { segs.push({ x1: e[0], y1: e[1], x2: b[0], y2: b[1], i: ia }, { x1: b[0], y1: b[1], x2: o[0], y2: o[1], i: ia }); }
        else { segs.push({ x1: o[0], y1: o[1], x2: b[0], y2: b[1], i: ia }, { x1: b[0], y1: b[1], x2: e[0], y2: e[1], i: ia }); }
      }
    }
    return segs;
  }
  /* An electrotechnics sheet without diodes shows no instant (RMS values, mean powers): there the dots follow the
   * current of one period of the steady state, in slow motion. Each dot sits where the charge that went by puts
   * it, ∫ i dt: it comes and goes, the farther the larger the current, and two branches out of phase are seen
   * out of phase (a coil against a capacitor: one goes while the other comes back). A direct component (a
   * rectifier) makes the dots drift on top of that. The way of the largest current is AC_WAY squares to each
   * side; the instant is the one of « Rotate » of the phasors when it is on (the dots follow the phasors, stand
   * still on pause), else a clock of its own, one period every AC_CYCLE seconds.
   * Kept with the period it comes from (pw.cflow). */
  const AC_WAY = 3, AC_CYCLE = 3, AC_SPIN = 6;
  function acFlow() {
    const pw = app.pw, net = app.net;
    if (pw.cflow) return pw.cflow;
    const maps = pw.tab.map((s, k) => {
      const m = new Map(), wc = pw.wcs[k];
      if (!wc) return m;
      if (!(s.res.dressed >= 2)) { closedSwitches(s.res, wc); s.res.dressed = 2; }
      for (const q of flowSegs(s.res, wc)) {
        const key = q.x1 + ',' + q.y1 + ',' + q.x2 + ',' + q.y2 + ',' + (q.off || 0);
        const o = m.get(key);
        if (o) o.i += q.i; else m.set(key, q);
      }
      return m;
    });
    const all = new Map();
    for (const m of maps) for (const [key, q] of m) if (!all.has(key)) all.set(key, q);
    const P = DCS.power, T = pw.T;
    const segs = [];
    let imax = 0, vmax = 0;
    for (const id in pw.el) vmax = Math.max(vmax, pw.el[id].V || 0);
    for (const [key, q] of all) {
      const w = pw.series((r, k) => { const x = maps[k].get(key); return x ? x.i : 0; });
      const f = { x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2, off: q.off, len: Math.hypot(q.x2 - q.x1, q.y2 - q.y1), wave: w, rms: P.rms(w), mean: P.mean(w), phase: 0 };
      imax = Math.max(imax, f.rms);
      segs.push(f);
    }
    // (below a hundred times what the leakages of the netlist carry, 1 GΩ from each node to the reference, nothing
    // moves: an open circuit shows no dots)
    const floor = Math.max(100 * vmax / P.RG, 1e-7);
    const log = app.settings.flowScale === 'log';
    for (const f of segs) {
      const a = f.rms;
      let n = 0;
      // (nor below 1/1000 of the largest current: the small loss that keeps the steady state of an ideal coil or
      // capacitor defined leaves that much in the wire to the ground)
      if (imax > floor && a >= floor && a >= imax * 1e-3) n = log ? (1.2 + 4.8 * (Math.log10(a / imax) + 3) / 3) / 6 : Math.max(0.1, a / imax);
      f.speed = n ? 1 : 0;
      if (!n) continue;
      // the way of a sine of that RMS value is √2·I·T / 2π to each side: AC_WAY squares for the largest one
      const g = AC_WAY * 2 * Math.PI / (Math.SQRT2 * T) * n / a, N = f.wave.length, q = new Float64Array(N);
      let acc = 0, sum = 0;
      for (let k = 0; k < N; k++) { q[k] = acc; sum += acc; acc += (f.wave[k] - f.mean) * g * T / N; }
      for (let k = 0; k < N; k++) q[k] -= sum / N;
      f.q = q; f.drift = f.mean * g * T;   // (drift: squares in one period)
    }
    pw.cflow = { segs, imax, ac: true, scale: log ? 'log' : 'lin' };
    return pw.cflow;
  }
  // the instant of that period the dots are shown at (a fraction of the period) and the periods gone by
  const acClock = { x: 0, n: 0 };
  function acStep(dt) {
    const F = app.flow, sp = app.ui && app.ui.sweep && app.ui.sweep.spinState ? app.ui.sweep.spinState() : null;
    if (sp && sp.on) {
      const x = ((sp.angle / (2 * Math.PI)) % 1 + 1) % 1;
      if (sp.run) acClock.n += dt / AC_SPIN;
      acClock.x = x;
    } else { acClock.x = (acClock.x + dt / AC_CYCLE) % 1; acClock.n += dt / AC_CYCLE; }
    for (const s of F.segs) {
      if (!s.q) continue;
      const N = s.q.length, u = acClock.x * N, k = Math.floor(u) % N, e = u - Math.floor(u);
      s.phase = s.q[k] + (s.q[(k + 1) % N] - s.q[k]) * e + s.drift * acClock.n;
    }
  }
  app.flowClock = () => ({ x: acClock.x, n: acClock.n });
  function buildFlow() {
    const res = app.result;
    if (!res || !res.ok || !app.settings.animate) { app.flow = null; return; }
    if (app.power() && app.pw && app.pw.tab && !app.instants()) {
      if (app.pw.cflow && app.pw.cflow.scale !== (app.settings.flowScale === 'log' ? 'log' : 'lin')) app.pw.cflow = null;
      app.flow = acFlow(); acStep(0); return;
    }
    const segs = flowSegs(res, app.wireCur);
    // the reference for the speed is the largest current, but never below 10 µA: a circuit where everything is
    // off and only leakage flows (nanoamperes in a cut-off transistor, a reverse-biased junction) shows (almost)
    // still dots, not a full-speed flow
    let imax = 0;
    for (const s of segs) imax = Math.max(imax, Math.abs(s.i));
    imax = Math.max(imax, 1e-5);
    // a varying source: the reference is the largest current seen since the circuit last changed, so that the
    // dots slow down and speed up with the currents instead of always running at full speed
    if (app.timed()) { imax = Math.max(imax, app.flowPeak || 0); app.flowPeak = imax; }
    const old = app.flow && !app.flow.ac ? app.flow.segs : [];
    segs.forEach((s, k) => {
      s.len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      const a = Math.abs(s.i);
      // proportional: the dot speed follows the current, so a junction shows KCL (what comes in fast leaves
      // through slower branches); logarithmic: currents down to 1/10000 of the largest one still move
      // no dots where there is practically no current: an open branch (diode off, open switch) keeps only the
      // solver's leakage (picoamperes), which must not leave frozen dots behind
      if (a < 1e-10) s.speed = 0;
      else if (app.settings.flowScale === 'log') s.speed = a < imax * 1e-4 ? 0 : Math.sign(s.i) * (1.2 + 4.8 * (Math.log10(a / imax) + 4) / 4);
      // (a small current that is still real, e.g. a base current 1/250 of the collector's, gets a minimum speed
      // so that it visibly flows; leakage below 100 nA stays still)
      else s.speed = a < Math.max(1e-7, imax * 1e-5) ? 0 : Math.sign(s.i) * Math.max(0.6, 6 * a / imax);
      s.phase = old[k] ? old[k].phase : 0;
    });
    app.flow = { segs, imax };
  }

  /* ---------- editing operations ---------- */
  app.select = function (ids) {
    // a switch being operated hides the selection toolbar until the selection changes
    if (app.selbarQuiet && !(ids.length === 1 && ids[0] === app.selbarQuiet)) app.selbarQuiet = null;
    app.noteSel = null;   // (a Text block is selected alone: js/notes.js)
    app.sel = new Set(ids);
    app.ui.update();
    app.requestRender();
  };
  app.toggleSel = function (id) {
    if (app.sel.has(id)) app.sel.delete(id); else app.sel.add(id);
    app.noteSel = null;
    app.ui.update(); app.requestRender();
  };
  app.selectedComps = () => app.circuit.comps.filter(c => app.sel.has(c.id));

  app.addWirePath = function (pts) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      if (x1 === x2 && y1 === y2) continue;
      const dup = app.circuit.wires.some(w => (w.x1 === x1 && w.y1 === y1 && w.x2 === x2 && w.y2 === y2) || (w.x1 === x2 && w.y1 === y2 && w.x2 === x1 && w.y2 === y1));
      if (!dup) app.circuit.wires.push({ id: newId('w'), x1, y1, x2, y2 });
    }
    if (app.digital()) digAdopt();
  };
  app.cleanWires = function () {
    const seen = new Set();
    app.circuit.wires = app.circuit.wires.filter(w => {
      if (w.x1 === w.x2 && w.y1 === w.y2) return false;
      const k = [w.x1, w.y1, w.x2, w.y2].join(','), k2 = [w.x2, w.y2, w.x1, w.y1].join(',');
      if (seen.has(k) || seen.has(k2)) return false;
      seen.add(k); return true;
    });
  };
  app.removeIds = function (ids) {
    const s = new Set(ids);
    app.circuit.comps = app.circuit.comps.filter(c => !s.has(c.id));
    app.circuit.wires = app.circuit.wires.filter(w => !s.has(w.id));
    for (const id of ids) app.sel.delete(id);
    if (app.thev && app.thev.loadId && s.has(app.thev.loadId)) { app.thev = null; app.port = null; }
  };
  app.deleteSel = function () {
    if (app.noteSel && !app.sel.size) { DCS.notes.remove(app.noteSel); return; }
    if (!app.sel.size) return;
    app.checkpoint();
    app.removeIds(Array.from(app.sel));
    app.commit();
  };
  app.rotateSel = function () {
    const cs = app.selectedComps();
    if (!cs.length) return;
    app.checkpoint();
    if (cs.length === 1 && !app.circuit.wires.some(w => app.sel.has(w.id))) cs[0].rot = ((cs[0].rot || 0) + 1) % 4;
    else rotateGroup(cs);
    for (const c of cs) app.inserted.add(c.id);
    app.commit();
  };
  function rotateGroup(cs) {
    // quarter turn of the whole selection around its centre (grid aligned)
    const ws = app.circuit.wires.filter(w => app.sel.has(w.id));
    const xs = cs.map(c => c.x).concat(ws.flatMap(w => [w.x1, w.x2]));
    const ys = cs.map(c => c.y).concat(ws.flatMap(w => [w.y1, w.y2]));
    const cx = Math.round((Math.min(...xs) + Math.max(...xs)) / 2), cy = Math.round((Math.min(...ys) + Math.max(...ys)) / 2);
    const r = (x, y) => [cx - (y - cy), cy + (x - cx)];
    for (const c of cs) { [c.x, c.y] = r(c.x, c.y); c.rot = ((c.rot || 0) + 1) % 4; }
    for (const w of ws) { [w.x1, w.y1] = r(w.x1, w.y1); [w.x2, w.y2] = r(w.x2, w.y2); }
  }
  // Step the main value of a component up or down (mouse wheel, two fingers): E12 series for a resistance,
  // one tenth of the decade for sources and β, 2 % for a potentiometer. One undo step per burst of steps.
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
  function e12(v, up) {
    const e = Math.floor(Math.log10(v) + 1e-9), m = v / Math.pow(10, e);
    if (up) { for (const x of E12) if (x > m * (1 + 1e-6)) return x * Math.pow(10, e); return 10 * Math.pow(10, e); }
    for (let k = E12.length - 1; k >= 0; k--) if (E12[k] < m * (1 - 1e-6)) return E12[k] * Math.pow(10, e);
    return 8.2 * Math.pow(10, e - 1);
  }
  const decStep = (v) => Math.pow(10, Math.floor(Math.log10(Math.max(Math.abs(v), 1e-12)) + 1e-9) - 1);
  // direction of the wheel for values: +1 classic (wheel up = dy < 0), −1 "natural" scrolling (macOS default)
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '') || /Mac OS X/.test(navigator.userAgent || '');
  app.wheelSign = () => (app.settings.wheelDir === 'normal' ? 1 : app.settings.wheelDir === 'inverted' ? -1 : (isMac ? -1 : 1));
  // (a switch worked by a clock: its duty cycle)
  // (a logic block: only the value of an input or a constant and the frequency of a clock are stepped by the wheel
  // or two fingers; never the number of bits, which a gesture meant to zoom would change by accident)
  app.valueKey = (c) => (C.TYPES[c.type].digital ? (c.type === 'din' || c.type === 'dconst' ? 'val' : c.type === 'dclk' ? 'f' : null) : C.ownClock(c) ? 'duty' : C.clocked(c) ? null : { resistor: 'R', capacitor: 'C', inductor: 'L', vsource: 'V', isource: 'I', acv: 'Vrms', src3: 'U', plate1: 'Pn', motor: 'load', pot: 'alpha', bjt: 'beta', mosfet: 'Vth', depv: 'k', depi: 'k' }[c.type] || null);
  // the value that the floating slider moves: none on a digital sheet (a 0 or a 1 is changed by a click, a number
  // by its bits or its field; a slider between the two means nothing)
  app.sliderKey = (c) => (C.TYPES[c.type].digital ? null : app.valueKey(c));
  let adjustT = 0;
  app.adjustValue = function (c, up) {
    const key = app.valueKey(c);
    if (!key) return false;
    const d = C.TYPES[c.type].props.find(q => q.key === key);
    const v = c.props[key];
    let n;
    if (key === 'R' || key === 'C' || key === 'L') n = e12(v, up);
    else if (key === 'alpha') n = Math.round(100 * (v + (up ? 0.02 : -0.02))) / 100;
    else if (key === 'beta') n = Math.max(1, Math.round(v + (up ? 1 : -1) * Math.max(1, decStep(v))));
    else if (key === 'duty') n = Math.round(v + (up ? 1 : -1));
    else if (d.dval) { const m = DG.mask(DG.bitsOf(c)) + 1; n = ((Math.round(v) + (up ? 1 : -1)) % m + m) % m; }
    else if (d.int) n = Math.round(v) + (up ? 1 : -1);
    else {
      // sources: 0.1 of the current decade (5 V → 0.1 V steps), crossing zero cleanly
      const st = Math.abs(v) < 1e-12 ? (key === 'V' ? 0.1 : 1e-4) : decStep(v);
      n = Math.round((v + (up ? st : -st)) / st) * st;
      if (Math.abs(n) < st * 1e-6) n = 0;
    }
    if (d.min != null) n = Math.max(d.min, n);
    if (d.max != null) n = Math.min(d.max, n);
    if (d.dval) n = n & DG.mask(DG.bitsOf(c));
    if (key === 'alpha') n = Math.max(0, Math.min(1, n));
    if (n === v) return true;
    const now = performance.now();
    if (now - adjustT > 900) app.checkpoint();
    adjustT = now;
    c.props[key] = Number(n.toPrecision(12));
    app.liveMark(c.id, 900);
    app.commit();
    return true;
  };
  // the component whose value is being changed (slider, wheel) is highlighted, with its value label;
  // ms: for how long after the last change (0: until called again with null)
  let liveT = 0;
  app.liveMark = function (id, ms) {
    clearTimeout(liveT);
    if (app.overlay.live !== id) { app.overlay.live = id; app.requestRender(); }
    if (id && ms) liveT = setTimeout(() => { app.overlay.live = null; app.requestRender(); }, ms);
  };

  // flip the reference direction of V ('v') or I ('i') of an element
  app.flipRef = function (id, kind) {
    const c = app.circuit.comps.find(x => x.id === id);
    if (!c || !C.flippable(c)) return;
    const f = C.refs(c);
    app.checkpoint();
    c.refV = f.refV; c.refI = f.refI;
    if (C.passiveOnly(c)) { c.refV = c.refI = 1 - f.refV; }
    else if (kind === 'v') c.refV = 1 - f.refV; else c.refI = 1 - f.refI;
    app.commit();
  };
  app.setNodeName = function (pt, name) {
    const nd = nodeAt(pt);
    if (nd == null || (nd === 0 && !app.digital())) return;
    app.checkpoint();
    app.circuit.nodeNames = (app.circuit.nodeNames || []).filter(nn => nodeAt([nn.x, nn.y]) !== nd);
    name = String(name || '').trim().slice(0, 12);
    if (name) app.circuit.nodeNames.push(Object.assign({ x: pt[0], y: pt[1], name }, app.digital() ? { tag: true } : {}));   // (digital: the name is always shown)
    app.commit();
  };
  app.nodeAt = (p) => nodeAt(p);
  // mirror on the screen: 'h' left ↔ right, 'v' up ↔ down. Each element takes the orientation (rot, flip, in
  // diagonal or not) whose matrix is the mirrored one; several elements (or with wires) are mirrored as a
  // whole, about the middle of the selection.
  function mirrored(o, ax) {
    const [a, b, cc, d] = C.matrix(o);
    const t = ax === 'h' ? [-a, b, -cc, d] : [a, -b, cc, -d];
    for (let r = 0; r < 4; r++) for (const f of [false, true]) {
      const m = C.matrix({ rot: r, flip: f, diag: o.diag });
      if (m.every((v, k) => Math.abs(v - t[k]) < 1e-9)) return { rot: r, flip: f };
    }
    return { rot: o.rot || 0, flip: !o.flip };
  }
  app.mirrorSel = function (ax) {
    const cs = app.selectedComps();
    if (!cs.length) return;
    app.checkpoint();
    const ws = app.circuit.wires.filter(w => app.sel.has(w.id)), h = ax === 'h';
    if (cs.length > 1 || ws.length) {
      const vs = h ? cs.map(c => c.x).concat(ws.flatMap(w => [w.x1, w.x2])) : cs.map(c => c.y).concat(ws.flatMap(w => [w.y1, w.y2]));
      const s = Math.min(...vs) + Math.max(...vs);
      for (const c of cs) { if (h) c.x = s - c.x; else c.y = s - c.y; }
      for (const w of ws) { if (h) { w.x1 = s - w.x1; w.x2 = s - w.x2; } else { w.y1 = s - w.y1; w.y2 = s - w.y2; } }
    }
    for (const c of cs) { const o = mirrored(c, ax); c.rot = o.rot; c.flip = o.flip; app.inserted.add(c.id); }
    app.commit();
  };
  app.mirrorPlace = function (ax) {
    if (!app.place) return;
    const o = mirrored(app.place, ax);
    app.place.rot = o.rot; app.place.flip = o.flip;
    if (app.overlay.ghost) { app.overlay.ghost.rot = o.rot; app.overlay.ghost.flip = o.flip; }
    app.requestRender();
  };
  app.mirror = (ax) => (app.tool === 'place' ? app.mirrorPlace(ax) : app.mirrorSel(ax));
  app.flipSel = function () {
    const cs = app.selectedComps();
    if (!cs.length) return;
    app.checkpoint();
    for (const c of cs) c.flip = !c.flip;
    app.commit();
  };
  app.nudgeSel = function (dx, dy) {
    app.checkpoint();
    for (const c of app.selectedComps()) { c.x += dx; c.y += dy; app.inserted.add(c.id); }
    for (const w of app.circuit.wires) if (app.sel.has(w.id)) { w.x1 += dx; w.x2 += dx; w.y1 += dy; w.y2 += dy; }
    app.commit();
  };

  let clipboard = null;
  app.copySel = function () {
    if (!app.sel.size) return;
    clipboard = JSON.stringify({ comps: app.selectedComps(), wires: app.circuit.wires.filter(w => app.sel.has(w.id)) });
    app.toast(app.t('copy_hint'));
  };
  app.paste = function (data, offset) {
    data = data || clipboard;
    if (!data) return;
    const d = JSON.parse(data);
    const off = offset || 3;
    app.checkpoint();
    const ids = [], renamed = new Map(), added = [];
    for (const c of d.comps) {
      if (!C.sheetOK(c.type, app.kind())) continue;   // (copied from another kind of sheet)
      const n = Object.assign({}, c, { id: newId('c'), x: c.x + off, y: c.y + off, props: Object.assign({}, c.props) });
      if (n.diag && !app.power()) delete n.diag;   // (in diagonal: only on an electrotechnics sheet)
      if (c.type !== 'ground') { n.name = nameFor(c.type); renamed.set(c.name, n.name); }
      app.circuit.comps.push(n); ids.push(n.id); added.push(n);
    }
    // a dependent source copied together with its sensor follows the copy of the sensor
    // (and a switch worked by a voltage, copied with its sensor)
    for (const n of added) if ((C.isDep(n) || C.isSwitch(n) || n.type === 'spdt') && n.props.ctrl && d.comps.some(c => C.meterKind(c) && c.name === n.props.ctrl)) n.props.ctrl = renamed.get(n.props.ctrl);
    // (and a switch that follows another, copied with it: follows the copy)
    for (const n of added) if (C.follows(n) && n.props.link && d.comps.some(c => C.ownClock(c) && c.name === n.props.link)) n.props.link = renamed.get(n.props.link);
    for (const w of d.wires) { const n = Object.assign({}, w, { id: newId('w'), x1: w.x1 + off, y1: w.y1 + off, x2: w.x2 + off, y2: w.y2 + off }); app.circuit.wires.push(n); ids.push(n.id); }
    app.sel = new Set(ids);
    for (const id of ids) app.inserted.add(id);
    app.commit();
  };
  app.duplicateSel = function () {
    if (app.noteSel && !app.sel.size) { DCS.notes.dup(app.noteSel); return; }
    if (!app.sel.size) return;
    app.paste(JSON.stringify({ comps: app.selectedComps(), wires: app.circuit.wires.filter(w => app.sel.has(w.id)) }), 3);
  };

  /* ---------- tools and placing ---------- */
  // renaming a sensor keeps the dependent sources that read it
  app.renameComp = function (c, name) {
    // (and the switches worked by its voltage)
    if (C.meterKind(c)) for (const d of app.circuit.comps) if ((C.isDep(d) || C.isSwitch(d) || d.type === 'spdt') && d.props.ctrl === c.name) d.props.ctrl = name;
    // (and a switch worked by its clock, the switches that follow it)
    if (C.ownClock(c)) for (const d of app.circuit.comps) if (C.follows(d) && d.props.link === c.name) d.props.link = name;
    c.name = name;
  };
  app.setTool = function (tool, opts) {
    app.tool = tool;
    app.overlay.ghost = null; app.overlay.wirePath = null; app.overlay.snap = null;
    if (app.editor) app.editor.chain = null;
    if (tool === 'place') {
      const type = opts.type;
      const dm = app.settings.defModel;
      const props = Object.assign(C.defaults(type), app.power() && type === 'acv' ? { Vrms: app.net0().V } : app.power() && type === 'src3' ? { U: app.net0().U } : {}, (type === 'diode' || type === 'schottky' || type === 'zener') ? { model: dm } : (type === 'led' || type === 'rgbled') && dm === 'exact' ? { model: 'exact' } : {}, opts.props || {});
      app.place = { type, props, rot: C.TYPES[type].defRot || 0, flip: (type === 'bjt' && props.pol === 'pnp') || (type === 'mosfet' && props.pol === 'pmos') };
    } else app.place = null;
    if (tool !== 'select') app.sel.clear();
    // phone: get the bottom sheet out of the way while placing, wiring or picking the Thévenin terminals
    if (tool !== 'select' && app.ui && app.ui.closeSheet) app.ui.closeSheet(true);
    app.hint(tool === 'port' ? app.t(((app.thev && app.thev.a && !app.thev.b && !app.thev.loadId) ? 'thev_pickB' : 'thev_pickA').replace('thev', app.power() ? 'tri' : 'thev')) : null);
    if (tool === 'port') { app.thev = null; app.port = null; }
    app.ui.update();
    app.requestRender();
  };
  /* An eighth of a turn (electrotechnics sheets, two-terminal elements): the 45° button and Shift+R put the
   * element in diagonal or take it out; the rotation keeps giving quarter turns. */
  app.canDiag = (type) => app.power() && C.diagOK(type);
  app.diagSel = function () {
    const cs = app.selectedComps().filter(c => app.canDiag(c.type));
    if (!cs.length) return false;
    app.checkpoint();
    const on = !cs.every(c => c.diag);
    for (const c of cs) { if (on) c.diag = true; else delete c.diag; app.inserted.add(c.id); }
    app.commit();
    return true;
  };
  app.diagPlace = function () {
    if (!app.place || !app.canDiag(app.place.type)) return false;
    app.place.diag = !app.place.diag;
    if (app.overlay.ghost) app.overlay.ghost.diag = app.place.diag;
    app.requestRender();
    if (app.ui) app.ui.update();
    return true;
  };
  app.rotatePlace = function () { if (app.place) { app.place.rot = (app.place.rot + 1) % 4; if (app.overlay.ghost) app.overlay.ghost.rot = app.place.rot; app.requestRender(); } };
  app.flipPlace = function () { if (app.place) { app.place.flip = !app.place.flip; if (app.overlay.ghost) app.overlay.ghost.flip = app.place.flip; app.requestRender(); } };
  app.placeGhostNow = function (backToSelect) {
    const gh = app.overlay.ghost;
    if (!gh || !app.place) return;
    app.checkpoint();
    const c = { id: newId('c'), type: gh.type, name: gh.type === 'ground' ? '' : nameFor(gh.type), x: gh.x, y: gh.y, rot: gh.rot, flip: gh.flip, props: Object.assign({}, app.place.props) };
    if (gh.diag && app.canDiag(gh.type)) c.diag = true;
    // a new dependent source takes the last sensor placed (or the last meter) as its control
    if (C.isDep(c) && !c.props.ctrl) {
      const ms = app.circuit.comps.filter(s => C.meterKind(s) && s.name);
      const s = ms.filter(s => s.type === 'isense' || s.type === 'vsense').pop() || ms.pop();
      if (s) c.props.ctrl = s.name;
    }
    app.circuit.comps.push(c);
    if (app.digital()) digAdopt();
    app.inserted.add(c.id);
    if (backToSelect) { app.setTool('select'); app.sel = new Set([c.id]); }
    app.commit();
  };

  /* ---------- view ---------- */
  app.viewChanged = function () { app.tip(null); app.requestRender(); };
  app.zoomAt = function (k, sx, sy) {
    const v = app.view;
    const s = Math.max(app.minScale, Math.min(app.maxScale, v.scale * k));
    const wx = (sx - v.ox) / v.scale, wy = (sy - v.oy) / v.scale;
    v.scale = s; v.ox = sx - wx * s; v.oy = sy - wy * s;
    app.viewChanged();
  };
  app.circuitBounds = function (circuit) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of circuit.comps) { const b = C.bounds(c); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    for (const w of circuit.wires) { x0 = Math.min(x0, w.x1, w.x2); y0 = Math.min(y0, w.y1, w.y2); x1 = Math.max(x1, w.x1, w.x2); y1 = Math.max(y1, w.y1, w.y2); }
    if (!isFinite(x0)) return null;
    return [x0, y0, x1, y1];
  };
  // (the whole circuit in view: with its Text blocks, as they are drawn — card or icon)
  function withNotes(b, circuit) {
    if (circuit !== app.circuit || !DCS.notes) return b;
    for (const q of DCS.notes.boxes()) b = b ? [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])] : q.slice();
    return b;
  }
  app.boundsAll = (circuit) => withNotes(app.circuitBounds(circuit), circuit);
  app.fitView = function (circuit, w, h, margin, maxScale) {
    const b = withNotes(app.circuitBounds(circuit), circuit);
    if (!b) return { scale: 22, ox: w / 2, oy: h / 2 };
    const m = margin == null ? 3 : margin;
    const bw = b[2] - b[0] + 2 * m, bh = b[3] - b[1] + 2 * m;
    const s = Math.max(app.minScale, Math.min(maxScale || 34, w / bw, h / bh));
    return { scale: s, ox: w / 2 - (b[0] + b[2]) / 2 * s, oy: h / 2 - (b[1] + b[3]) / 2 * s };
  };
  // (without opts: when the plot windows placed by the app then cover the circuit, in the room they leave)
  // (a plot window just opened takes its final size a moment later: the circuit is then fitted again, unless the
  // view was moved by hand meanwhile)
  let fitSeq = 0;
  app.fit = function (opts) {
    const seq = ++fitSeq;
    fitIn(opts);
    if (opts || !(app.ui && app.ui.plotCover)) return;
    const cover = (any) => { try { return app.ui.plotCover(any); } catch (e) { return null; } };
    const key = (o) => o ? (o.right ? 'r' + Math.round(o.right) : 'b' + Math.round(o.bottom)) : '';
    let used = cover();
    if (used) fitIn(used);
    const v0 = app.view, snap = [v0.scale, v0.ox, v0.oy];
    const again = () => {
      if (seq !== fitSeq || app.view !== v0 || v0.scale !== snap[0] || v0.ox !== snap[1] || v0.oy !== snap[2]) return;
      const now = cover(true);
      if (!used ? !cover() : key(now) === key(used)) return;
      fitIn(null);
      used = cover();
      if (used) fitIn(used);
      app.requestRender();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(again));
  };
  /** Is the view the one « see the whole circuit » gives? (the circuit area may change size: it is then fitted again) */
  app.isFitted = () => !!app.fitted && app.fitted[0] === app.view.scale && app.fitted[1] === app.view.ox && app.fitted[2] === app.view.oy;
  function fitIn(opts) {
    const R = app.renderer;
    // inset: pixels hidden at the bottom of the circuit area (phone: the panel sheet over it, in a quiz)
    // (right: pixels hidden on the right, the plot windows of a phone held sideways)
    // (a phone, with a Text block being read over the top of the circuit: the circuit is fitted in what is left under
    // it, beside the column of zoom buttons)
    const inset = (opts && opts.bottom) || 0, insetR = Math.max((opts && opts.right) || 0, DCS.notes && DCS.notes.reading() ? 50 : 0);
    // leave room for the chips at the top and the buttons at the bottom
    const v = app.fitView(app.circuit, Math.max(80, R.w - insetR), Math.max(80, R.h - 70 - inset), 3.5);
    v.oy += 30;
    app.view = v;
    // the labels (values, readings) have a fixed size on screen: once drawn, the view is reduced and centred
    // so that they fit too (a few rounds, as their placement depends on the zoom)
    // (with the Text blocks as they are drawn: a folded one is never drawn small, so its size on the grid depends on
    // the zoom, and is read again at each round)
    const b0 = app.circuitBounds(app.circuit);
    for (let k = 0; R.w > 0 && k < 7; k++) {
      const b = withNotes(b0, app.circuit);
      if (!b) break;
      try { R.draw(stateForRender()); } catch (e) { break; }
      let x0 = b[0] * v.scale + v.ox, y0 = b[1] * v.scale + v.oy, x1 = b[2] * v.scale + v.ox, y1 = b[3] * v.scale + v.oy;
      for (const rs of (R.labelRects ? R.labelRects.values() : [])) for (const r of rs) {
        x0 = Math.min(x0, r[0]); y0 = Math.min(y0, r[1]); x1 = Math.max(x1, r[2]); y1 = Math.max(y1, r[3]);
      }
      const side = 8;
      // (the bar of chips takes two rows when the simulation controls are there and the screen is narrow)
      const vb = document.getElementById('viewbar'), barH = vb ? vb.offsetTop + vb.offsetHeight : 0;
      const left = side, right = Math.max(left + 60, R.w - side - insetR), top = Math.max(52, Math.min(barH + 8, R.h / 3), DCS.notes ? DCS.notes.topClear(inset) : 0), bottom = Math.max(top + 60, R.h - 64 - inset);
      const f = Math.min(1, (right - left) / Math.max(1, x1 - x0), (bottom - top) / Math.max(1, y1 - y0));
      const wcx = ((x0 + x1) / 2 - v.ox) / v.scale, wcy = ((y0 + y1) / 2 - v.oy) / v.scale;
      const s2 = Math.max(app.minScale, v.scale * (f < 1 ? f * 0.98 : 1));
      const ox = (left + right) / 2 - wcx * s2, oy = (top + bottom) / 2 - wcy * s2;
      const same = Math.abs(s2 - v.scale) < 0.01 && Math.abs(ox - v.ox) < 1 && Math.abs(oy - v.oy) < 1;
      v.scale = s2; v.ox = ox; v.oy = oy;
      if (same) break;
    }
    app.fitted = [v.scale, v.ox, v.oy];
    app.viewChanged();
  }

  /* ---------- rendering ---------- */
  let raf = 0, lastT = 0;
  app.requestRender = function () { if (!raf) raf = requestAnimationFrame(frame); };
  function frame(ts) {
    raf = 0;
    const dt = lastT ? Math.min(0.1, (ts - lastT) / 1000) : 0;
    lastT = ts;
    if (app.flow && app.settings.animate) { if (app.flow.ac) acStep(dt); else for (const s of app.flow.segs) s.phase += s.speed * dt; }
    app.renderer.draw(stateForRender());
    if (DCS.notes) DCS.notes.frame();   // (the Text blocks, drawn over the circuit, follow its view)
    if (app.flow && app.settings.animate) app.requestRender();
    else lastT = 0;
  }
  function stateForRender() {
    return {
      circuit: app.circuit, view: app.view, settings: app.settings, sel: app.sel, hover: app.hover, net: app.net,
      result: app.quizHidden && app.quizHidden() ? null : app.result, overlay: app.overlay, port: app.port, flow: app.flow,
      pw: app.quizHidden && app.quizHidden() ? null : app.pw,
      wireCur: app.pw ? app.pw.wireCur : app.wireCur, hiNode: app.hiNode, badIds: app.badIds, tr: app.tp,
      probes: app.ui && app.ui.sweep ? app.ui.sweep.probes() : null, dig: app.digital() ? app.dig : null,
      phRefs: app.ui && app.ui.phRefs ? app.ui.phRefs() : null
    };
  }
  app.stateForRender = stateForRender;

  /* ---------- tabs: several circuits open at once ----------
   * app.tabs[k] = { name, circuit (JSON), view, undo, redo }: the active one lives in app.circuit; the others
   * keep their circuit, view and history. The circuits and names are saved in the browser. */
  app.tabs = [];
  app.tabIdx = 0;
  const EMPTY = '{"comps":[],"wires":[]}';
  // (paper: what is written for the report of that circuit, js/paper.js; it is no part of the circuit, so that it
  // is in no link and no QR code; eq: the sheets of the equation tool, in the same way)
  function storeTabs() {
    return LS.set('dcs.tabs', JSON.stringify({ active: app.tabIdx, tabs: app.tabs.map(t => Object.assign({ name: t.name, circuit: t.circuit }, t.paper ? { paper: t.paper } : null, t.eq ? { eq: t.eq } : null)) }));
  }
  app.saveTabs = () => { const t = app.tabs[app.tabIdx]; if (t) t.circuit = snap(); return storeTabs(); };
  const paperOf = (p) => { const P = root.BQ && root.BQ.paper; return p && P ? P.clean(p) : undefined; };
  const eqOf = (q) => { const T = root.BQ && root.BQ.eqtool; return q && T ? T.clean(q) : undefined; };
  function keepCurrent() {
    const t = app.tabs[app.tabIdx];
    if (t) {
      t.circuit = snap(); t.view = Object.assign({}, app.view); t.undo = app.undoStack; t.redo = app.redoStack; t.sliders = app.ui && app.ui.quickIds ? app.ui.quickIds() : [];
      // what is open on this circuit comes back with it: pinned plots, the Thévenin analysis (and its pinned
      // window), the selection
      t.monitors = app.monitors.map(m => (m ? { ids: m.ids.slice(), idx: m.idx, win: (m.win || []).map(w => w && Object.assign({}, w)), levels: m.levels, t: m.t } : null));
      t.thev = app.thev ? { loadId: app.thev.loadId, a: app.thev.a, b: app.thev.b, side: app.thev.side } : null;
      t.thevPinned = !!app.thevPinned;
      t.sel = Array.from(app.sel);
      t.fold = app.noteFold;   // (which Text blocks are folded)
    }
  }
  let seenN = 0;
  function showTab(k) {
    const t = app.tabs[k];
    app.tabIdx = k;
    t.seen = ++seenN;   // (which sheet of a kind was looked at last)
    app.monitors = [null, null];
    if (app.ui && app.ui.hideQuick) app.ui.hideQuick();   // the value sliders belong to the circuit left
    let c;
    try { c = JSON.parse(t.circuit || EMPTY); } catch (e) { c = JSON.parse(EMPTY); }
    app.loadCircuit(c);
    if (t.fold) app.noteFold = t.fold;
    app.undoStack = t.undo || []; app.redoStack = t.redo || [];
    if (t.view) { app.view = Object.assign({}, t.view); app.viewChanged(); } else app.fit();
    // the analyses and windows that were open on this circuit
    if (t.monitors) app.monitors = t.monitors.map(m => m && Object.assign({}, m, { win: (m.win || []).map(w => w && Object.assign({}, w)) }));
    if (t.thev) { app.thev = Object.assign({}, t.thev); if (!app.thev.loadId && !(app.thev.a && app.thev.b)) app.port = { a: app.thev.a, b: app.thev.b }; }
    app.thevPinned = !!t.thevPinned;
    if (t.sel) { const live = new Set(app.circuit.comps.map(c => c.id).concat(app.circuit.wires.map(w => w.id))); app.sel.clear(); for (const id of t.sel) if (live.has(id)) app.sel.add(id); }
    if (t.thev || t.sel) app.circuitChanged();
    app.ui.updateTabs(); app.ui.update(); app.requestRender();
    // the value sliders that were open in this tab come back
    for (const id of t.sliders || []) { const c = app.circuit.comps.find(q => q.id === id); if (c) app.ui.showQuick(c); }
    // the Quiz tab of the panel only on the quiz's own circuit tab
    if (app.ui.quiz && app.ui.quiz.syncTab) app.ui.quiz.syncTab();
    storeTabs();
  }
  function tabName(key) {
    const names = new Set(app.tabs.map(t => t.name));
    let n = key ? 1 : app.tabs.length + 1;
    while (names.has(app.tp(key || 'tab_name', { n }))) n++;
    return app.tp(key || 'tab_name', { n });
  }
  // a new, empty digital sheet
  app.newDigitalTab = function () { app.newTab({ comps: [], wires: [], kind: 'digital' }, tabName('tab_name_d')); };
  // a new, empty electrotechnics sheet (the network of the last one, or 230/400 V · 50 Hz)
  // (a new sheet takes the convention last chosen on this device: cosines by default)
  const sinDef = () => (LS.get('dcs.sinref') === '1' ? { sinref: 1 } : {});
  app.newPowerTab = function () { app.newTab(Object.assign({ comps: [], wires: [], kind: 'power', ac: lastNet() }, sinDef()), tabName('tab_name_p')); };
  /** The convention of the phasors of an electrotechnics sheet: cosines (the phasor is the real part, by default) or
   *  sines. Kept with the circuit; the choice is the one of the next new sheets on this device. */
  app.phaseRef = () => (app.circuit && app.circuit.sinref ? 'sin' : 'cos');
  app.setPhaseRef = function (v) {
    const sin = v === 'sin';
    LS.set('dcs.sinref', sin ? '1' : '0');
    if (!app.power() || !!app.circuit.sinref === sin) return;
    app.checkpoint();
    if (sin) app.circuit.sinref = 1; else delete app.circuit.sinref;
    app.sim.clear(); C.wave.t = 0;
    app.commit();
  };
  function lastNet() {
    if (app.power() && app.circuit.ac) return Object.assign({}, app.circuit.ac);
    try { const n = JSON.parse(LS.get('dcs.acnet') || 'null'); if (n && n.f > 0 && n.V > 0 && n.U > 0) return { f: +n.f, V: +n.V, U: +n.U }; } catch (e) { /* (none) */ }
    return undefined;
  }
  const KIND_NAME = { analog: 'tab_name', digital: 'tab_name_d', power: 'tab_name_p' };
  // a name the app gave to a tab ("Circuit 2", "Digital 1", in any language) follows the kind of the sheet
  function autoName(name) {
    for (const l in I.T) for (const key of ['tab_name', 'tab_name_d', 'tab_name_p']) {
      const pat = I.T[l][key];
      if (pat && new RegExp('^' + pat.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{n}', '\\d+') + '$').test(name)) return key;
    }
    return null;
  }
  function nameByKind() {
    const t = app.tabs && app.tabs[app.tabIdx];
    const key = KIND_NAME[app.kind()];
    const was = t && autoName(t.name);
    if (was && was !== key) app.renameTab(app.tabIdx, tabName(key));
  }
  /* The kind of sheet chosen in the palette (analog or digital). It goes to the sheet of that kind looked at
   * last; with none, the sheet shown changes kind when it is empty, and otherwise a new one opens. Nothing is
   * lost either way, and choosing the other kind comes back. */
  app.setKind = function (kind) {
    kind = KIND_NAME[kind] ? kind : 'analog';
    if (app.kind() === kind) return;
    let best = -1;
    app.tabs.forEach((t, k) => {
      if (k === app.tabIdx) return;
      let c;
      try { c = JSON.parse(t.circuit || EMPTY); } catch (e) { return; }
      if ((KIND_NAME[c.kind] ? c.kind : 'analog') === kind && (best < 0 || (t.seen || 0) > (app.tabs[best].seen || 0))) best = k;
    });
    if (best >= 0) { app.switchTab(best); return; }
    if (app.circuit.comps.length || app.circuit.wires.length) { if (kind === 'digital') app.newDigitalTab(); else if (kind === 'power') app.newPowerTab(); else app.newTab(); return; }
    app.loadCircuit(kind === 'analog' ? { comps: [], wires: [] } : kind === 'power' ? Object.assign({ comps: [], wires: [], kind, ac: lastNet() }, sinDef()) : { comps: [], wires: [], kind }, { checkpoint: true });
    nameByKind();
    app.commit();
    app.ui.update(); app.requestRender();
  };
  app.switchTab = function (k) {
    if (k === app.tabIdx || !app.tabs[k]) return;
    keepCurrent();
    showTab(k);
  };
  app.newTab = function (circuit, name) {
    keepCurrent();
    app.tabs.push({ name: name || tabName(), circuit: JSON.stringify(circuit || JSON.parse(EMPTY)) });
    showTab(app.tabs.length - 1);
  };
  app.closeTab = async function (k) {
    const t = app.tabs[k];
    let c = null;
    try { c = k === app.tabIdx ? app.circuit : JSON.parse(t.circuit || EMPTY); } catch (e) { /* ignore */ }
    if (c && c.comps && (c.comps.length || (c.notes || []).length || t.eq)) {
      const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      const ok = await app.ui.confirm(esc(app.tp('tab_close_confirm', { name: t.name })), { ok: app.tp('dlg_close'), danger: true });
      if (!ok || app.tabs[k] !== t) return;
    }
    keepCurrent();
    app.tabs.splice(k, 1);
    if (!app.tabs.length) app.tabs.push({ name: tabName(), circuit: EMPTY });
    let i = app.tabIdx;
    if (k < i) i--; else if (k === i) i = Math.min(k, app.tabs.length - 1);
    showTab(i);
  };
  /** Several tabs closed at once (all but `keep`, or all of them: null); asked first when circuits would be lost. */
  app.closeTabs = async function (keep) {
    keepCurrent();
    const full = (t) => { try { const c = JSON.parse(t.circuit || EMPTY); return !!(c.comps && (c.comps.length || (c.notes || []).length || t.eq)); } catch (e) { return false; } };
    const kept = keep == null ? null : app.tabs[keep], n = app.tabs.filter((t) => t !== kept && full(t)).length;
    if (app.tabs.length === (kept ? 1 : 0)) return;
    if (n && !(await app.ui.confirm(app.tp('tab_close_n', { n }), { ok: app.tp('dlg_close'), danger: true }))) return;
    keepCurrent();
    if (kept && !app.tabs.includes(kept)) return;
    app.tabs = kept ? [kept] : [{ name: app.tp('tab_name', { n: 1 }), circuit: EMPTY }];
    showTab(0);
  };
  /** Nothing in the sheet of this tab: no circuit, no note, nothing written for its report or in the equation tool */
  app.tabEmpty = function (k) {
    const t = app.tabs[k];
    let c = null;
    try { c = k === app.tabIdx ? app.circuit : JSON.parse(t.circuit || EMPTY); } catch (e) { return false; }
    return !(c.comps || []).length && !(c.wires || []).length && !(c.notes || []).length && !(t.paper && (t.paper.title || t.paper.names || t.paper.html)) && !t.eq;
  };
  /** « Clear », in the menu of a tab: its sheet left empty, of the same kind and under the same name; the other tabs
   *  stay. Asked first; the tab is then the one shown, and Undo brings everything back. */
  app.emptyTab = async function (k) {
    const t = app.tabs[k];
    if (!t) return;
    if (app.tabEmpty(k)) { app.toast(app.tp('clear_none')); return; }
    const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    if (!(await app.ui.confirm(esc(app.tp('clear_q', { name: t.name })), { ok: app.tp('clear'), danger: true }))) return;
    if (!app.tabs.includes(t)) return;
    app.switchTab(app.tabs.indexOf(t));
    const was = app.circuit, c = { comps: [], wires: [] };
    for (const key of ['kind', 'ac', 'sinref']) if (was[key]) c[key] = was[key];
    app.loadCircuit(c, { fit: true, checkpoint: true });
    // (the text of the report and the sheets of equations are no part of the circuit: they go, and come back, with this very step of the history)
    if (t.paper || t.eq) { t.cleared = { c: app.undoStack[app.undoStack.length - 1], paper: t.paper, eq: t.eq }; delete t.paper; delete t.eq; }
    save();
    app.ui.update(); app.requestRender();
  };
  /** The circuit of a tab, again in a tab of its own */
  app.dupTab = function (k) {
    keepCurrent();
    const t = app.tabs[k];
    if (!t) return;
    app.newTab(JSON.parse(t.circuit || EMPTY), app.tp('tab_copy', { name: t.name }).slice(0, 40));
    if (t.eq) { app.tabs[app.tabIdx].eq = eqOf(t.eq); storeTabs(); }
  };
  app.renameTab = function (k, name) {
    if (!app.tabs[k] || !name) return;
    app.tabs[k].name = name;
    app.ui.updateTabs();
    storeTabs();
  };
  // a circuit from the examples, a file or a link: in the current tab when it is empty, else in a new one
  app.openInTab = function (circuit, name) {
    if (!app.circuit.comps.length && !app.circuit.wires.length && !(app.circuit.notes || []).length) {
      app.loadCircuit(circuit, { fit: true, checkpoint: true });
      if (name) app.renameTab(app.tabIdx, name);
    } else {
      app.newTab(circuit, name);
      app.fit();
    }
  };

  /* ---------- persistence ---------- */
  function save() {
    const t = app.tabs[app.tabIdx];
    if (t) { t.circuit = snap(); storeTabs(); }
  }
  /** A Text block changed: nothing to solve again; it is kept, and the history buttons follow. */
  app.notesChanged = function () { save(); if (app.ui) app.ui.updateHistory(); app.requestRender(); };
  app.saveSettings = function () { LS.set('dcs.settings', JSON.stringify(app.settings)); };
  /* An older file, or an older link, of an electrotechnics sheet: its phasor diagram had a tab of its own, with its
   * own list (circuit.phasor = { it: [{ id, q: ['V', 'I', 'V1', 'U12'…] } | { n: [x, y] }], m: 't', nophi, ref }).
   * Now a view of the window of the plots: its quantities join the list of the curves. */
  function phasorToSweep(sw, ph, comps) {
    const s = sw && Array.isArray(sw.ys) ? Object.assign({}, sw, { ys: sw.ys.filter(y => y).map(y => Object.assign({}, y)) }) : { x: null, ys: [], t: 1, fresh: 1 };
    if (s.x || s.pv) return sw;
    const by = new Map(comps.map(c => [c.id, c])), start = s.ys.length;
    const used = new Set(s.ys.map(y => y.c));
    const add = (y) => {
      let o = s.ys.find(q => (y.n && Array.isArray(q.n) && q.n[0] === y.n[0] && q.n[1] === y.n[1]) || (y.id && q.id === y.id && q.q === y.q));
      if (!o) { let c = 0; while (used.has(c)) c++; used.add(c); y.c = c % 8; s.ys.push(o = y); }
      return o;
    };
    const qOf = (q) => (q === 'V' ? 'v' : q === 'I' ? 'i' : q);
    const three = (c) => c.type === 'src3' || c.type === 'load3' || c.type === 'bank3' || c.type === 'motor';
    for (const it of Array.isArray(ph.it) ? ph.it : []) {
      if (!it) continue;
      if (Array.isArray(it.n)) { if (isFinite(it.n[0]) && isFinite(it.n[1])) add({ n: [Math.round(it.n[0]), Math.round(it.n[1])] }); continue; }
      const c = by.get(String(it.id));
      if (!c) continue;
      const qs = Array.isArray(it.q) ? it.q.filter(q => typeof q === 'string')
        : three(c) ? (c.props && c.props.conn === 'D' ? ['U12', 'U23', 'U31'] : ['V1', 'V2', 'V3']).concat(['I1', 'I2', 'I3'])
        : c.type === 'voltmeter' ? ['V'] : c.type === 'ammeter' ? ['I'] : ['V', 'I'];
      for (const q of qs) add({ id: c.id, q: qOf(q) });
    }
    if (s.ys.length === start && s.fresh) return sw;   // (nothing was pinned: no window to open)
    delete s.fresh;
    s.t = 1; s.pv = start ? 'tp' : 'p';
    if (ph.m === 't') s.pm = 't';
    if (ph.nophi) s.pn = 1;
    if (Array.isArray(ph.ref) && typeof ph.ref[0] === 'string') {
      const m = /^n:(-?\d+),(-?\d+)$/.exec(ph.ref[0]);
      const r = s.ys.find(y => (m ? Array.isArray(y.n) && y.n[0] === +m[1] && y.n[1] === +m[2] : y.id === ph.ref[0] && y.q === qOf(String(ph.ref[1]))));
      if (r) r.r = 1;
    }
    return s;
  }
  /* What was pointed at, lit up or being drawn belongs to the drawing left (the ids and the nodes of the next one
   * are others with the same names): nothing of it goes to the next. A component being placed goes along only to
   * a sheet that takes it. */
  function leaveDrawing(kind) {
    app.hover = null; app.hiNode = null;
    for (const k of ['hl', 'live', 'snap', 'wirePath', 'band']) app.overlay[k] = null;
    if (app.editor && app.editor.chain) { app.editor.chain = null; app.editor.wireOrient = null; app.hint(null); }
    if (app.place && !C.sheetOK(app.place.type, kind)) app.setTool('select');
  }
  app.loadCircuit = function (circuit, opts) {
    opts = opts || {};
    if (!circuit || !Array.isArray(circuit.comps) || !Array.isArray(circuit.wires)) throw new Error('bad');
    joinSeen = null;   // (another drawing: what is wrong in it is not put right by itself)
    if (opts.checkpoint) { app.checkpoint(); const k = app.undoStack.length - 1; if (k >= 0 && app.undoStack[k][0] !== WHOLE) app.undoStack[k] = WHOLE + app.undoStack[k]; }
    const clean = { comps: [], wires: [] };
    // a digital sheet keeps only digital blocks, an analog one only analog components
    const digital = circuit.kind === 'digital', power = circuit.kind === 'power';
    if (digital) { clean.kind = 'digital'; if (['dec', 'sdec', 'bin'].indexOf(circuit.radix) >= 0) clean.radix = circuit.radix; if (circuit.chrono) clean.chrono = 1; }
    if (power) {
      clean.kind = 'power';
      // the network of the sheet: frequency, phase and line voltages
      const n = circuit.ac || {}, ok = (x, lo, hi) => isFinite(x) && +x >= lo && +x <= hi;
      if (ok(n.f, 1, 1e4) && ok(n.V, 0.1, 1e6) && ok(n.U, 0.1, 1e6)) clean.ac = { f: +n.f, V: +n.V, U: +n.U };
      // (the convention of the phasors: cosines unless said otherwise; kept with the circuit, asked by Franco)
      if (circuit.sinref) clean.sinref = 1;
    }
    const kindOf = digital ? 'digital' : power ? 'power' : 'analog';
    for (const c of circuit.comps) {
      if (!C.TYPES[c.type] || !C.sheetOK(c.type, kindOf)) continue;
      const n = { id: String(c.id), type: c.type, name: String(c.name || ''), x: Math.round(+c.x || 0), y: Math.round(+c.y || 0), rot: ((+c.rot || 0) % 4 + 4) % 4, flip: !!c.flip, props: Object.assign(C.defaults(c.type), c.props || {}) };
      // (in diagonal: c.diag, or rot 4…7 in a link; only on an electrotechnics sheet, for two-terminal elements)
      if ((c.diag || +c.rot >= 4) && circuit.kind === 'power' && C.diagOK(c.type)) n.diag = true;
      if (c.refV === 0 || c.refV === 1) n.refV = c.refV;
      if (c.refI === 0 || c.refI === 1) n.refI = c.refI;
      // (a source of an older version: one of three speeds instead of a frequency; its period is kept)
      if ((n.type === 'vsource' || n.type === 'isource') && n.props.speed !== undefined) {
        if (!(c.props && c.props.f > 0) && C.WAVE_T[n.props.speed]) n.props.f = 1 / C.WAVE_T[n.props.speed];
        delete n.props.speed;
      }
      clean.comps.push(n);
    }
    clean.nodeNames = (circuit.nodeNames || []).filter(nn => nn && isFinite(nn.x) && isFinite(nn.y) && nn.name).map(nn => Object.assign({ x: Math.round(nn.x), y: Math.round(nn.y), name: String(nn.name).slice(0, 12) }, nn.tag ? { tag: true } : {}));
    for (const w of circuit.wires) clean.wires.push({ id: String(w.id), x1: Math.round(+w.x1), y1: Math.round(+w.y1), x2: Math.round(+w.x2), y2: Math.round(+w.y2) });
    // Text blocks (js/notes.js): notes that explain the circuit; the solver never sees them. On half a grid step.
    { const ns = root.TextNote ? root.TextNote.cleanList(circuit.notes, (v) => Math.round(v * 2) / 2) : []; if (ns.length) clean.notes = ns; }
    // the DC sweep (what is plotted against what)
    // (older files of an electrotechnics sheet: the phasors had a tab and a list of their own, circuit.phasor)
    const pow = clean.kind === 'power';
    const sw = pow && circuit.phasor && typeof circuit.phasor === 'object' ? phasorToSweep(circuit.sweep, circuit.phasor, clean.comps) : circuit.sweep;
    if (sw && Array.isArray(sw.ys)) {
      const ids = new Set(clean.comps.map(c => c.id));
      // (a node: a point of it; a component: one of its quantities; a wire: its current, wi = the piece read)
      const isWi = (y) => Array.isArray(y.wi) && y.wi.length === 4 && y.wi.every(v => isFinite(v));
      const ys = sw.ys.filter(y => y && ((Array.isArray(y.n) && isFinite(y.n[0]) && isFinite(y.n[1])) || isWi(y) || (ids.has(String(y.id)) && typeof y.q === 'string'))).slice(0, pow ? 18 : 8)
        .map((y, k) => Object.assign(y.n ? { n: [Math.round(y.n[0]), Math.round(y.n[1])] } : isWi(y) ? Object.assign({ wi: y.wi.map(v => Math.round(v)), nm: /^W\d{1,2}$/.test(y.nm) ? y.nm : 'W' + (k + 1) }, y.q === 'p' ? { q: 'p' } : {}) : { id: String(y.id), q: y.q }, { c: isFinite(y.c) ? Math.abs(Math.round(y.c)) % 8 : k % 8 }));
      // the views of an electrotechnics sheet (js/sweep.js): which of them (t, p, r), the phasors chained or not, with
      // their arcs φ or not, the one that gives the reference of the angles, the triangles of what
      const pv = pow && typeof sw.pv === 'string' && /^([tpr]{1,3}|n)$/.test(sw.pv) ? sw.pv : '';   // ('n': none of the views)
      if (pv) { const k = sw.ys.findIndex(y => y && y.r); const y = k >= 0 && ys.find(o => (o.id && o.id === String(sw.ys[k].id) && o.q === sw.ys[k].q) || (o.n && Array.isArray(sw.ys[k].n) && o.n[0] === Math.round(sw.ys[k].n[0]) && o.n[1] === Math.round(sw.ys[k].n[1]))); if (y) y.r = 1; }
      const x = sw.x && ids.has(String(sw.x.id)) && typeof sw.x.key === 'string' && isFinite(sw.x.from) && isFinite(sw.x.to) ? { id: String(sw.x.id), key: sw.x.key, from: +sw.x.from, to: +sw.x.to, log: !!sw.x.log } : null;
      if (ys.length || pv) clean.sweep = { x: ys.length ? x : null, ys };
      if (pv) {
        clean.sweep.pv = pv; clean.sweep.t = 1;
        if (sw.pm === 't') clean.sweep.pm = 't';
        if (sw.pn) clean.sweep.pn = 1;
        if (sw.rs != null && ids.has(String(sw.rs))) clean.sweep.rs = String(sw.rs);   // (the source whose voltage is at 0°)
        if (sw.tb) clean.sweep.tb = 1;
        if (sw.tk === 'p' || sw.tk === 'z') clean.sweep.tk = sw.tk;   // (the triangle of the powers alone, or of the impedances)
        if (sw.tr === 'ab') clean.sweep.tr = 'ab';
        else if (Array.isArray(sw.tr)) { const a = sw.tr.map(String).filter(id => ids.has(id)).slice(0, 24); if (a.length) clean.sweep.tr = a; }
        if (sw.off) clean.sweep.off = 1;
      }
      if (ys.length && sw.off) clean.sweep.off = 1;   // (closed: kept, not shown)
      if (ys.length && sw.t) clean.sweep.t = 1;   // the plot against time
      if (ys.length && (sw.lv === true || sw.lv === false)) clean.sweep.lv = sw.lv;   // (its levels shown or not)
      const f = sw.f;
      if (ys.length && f && ids.has(String(f.id)) && typeof f.key === 'string' && Array.isArray(f.vals)) {
        const vals = f.vals.map(Number).filter(isFinite).slice(0, 6);
        if (vals.length) clean.sweep.f = { id: String(f.id), key: f.key, vals };
      }
      if (ys.length && (sw.z === '' || ids.has(String(sw.z)))) clean.sweep.z = String(sw.z);
    }
    // the simulation in time: steady state instead of the transient, the length of time of a page
    if (circuit.sim && typeof circuit.sim === 'object') {
      const o = {};
      if (circuit.sim.ss) o.ss = 1;
      for (const k of ['tz', 'tzs']) if (isFinite(circuit.sim[k]) && Math.round(circuit.sim[k])) o[k] = Math.max(-8, Math.min(14, Math.round(circuit.sim[k])));
      if (Object.keys(o).length) clean.sim = o;
    }
    app.circuit = clean;
    app.sel.clear(); app.noteSel = null; app.noteFold = new Map();
    app.prevStates = {}; app.prevV = null;
    app.sim.clear(); C.wave.t = 0;
    app.digReset(); app.dig.paused = true;
    app.thev = null; app.port = null;
    leaveDrawing(kindOf);
    syncIds();
    if (circuit.thevLoad) app.thev = { loadId: circuit.thevLoad };
    if (circuit.show) {
      if (circuit.show.p) app.settings.showP = true;
      app.ui.syncControls();
    }
    app.commit();
    if (opts.fit) app.fit();
  };

  // share links: #c=<base64url of deflated JSON>
  const b64u = {
    enc(bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  };
  function compact() {
    // short form: comps as arrays, wires as flat arrays
    // (a constant source leaves out the settings of the sine: shorter links)
    const props = (c) => { if (!(c.type === 'vsource' || c.type === 'isource') || C.waving(c)) return c.props; const p = Object.assign({}, c.props); delete p.wave; delete p.amp; delete p.speed; delete p.f; delete p.lo; delete p.duty; return p; };
    const o = { v: 1, c: app.circuit.comps.map(c => [c.type, c.name, c.x, c.y, (c.rot || 0) + (c.diag ? 4 : 0), c.flip ? 1 : 0, props(c), c.refV, c.refI]), w: app.circuit.wires.map(w => [w.x1, w.y1, w.x2, w.y2]), n: (app.circuit.nodeNames || []).map(nn => (nn.tag ? [nn.x, nn.y, nn.name, 1] : [nn.x, nn.y, nn.name])) };
    // the DC sweep, with the components by their place in the list
    const sw = app.circuit.sweep;
    if (sw && !sw.off) {   // (a plot that is closed stays out of the link)
      const ix = (id) => app.circuit.comps.findIndex(c => c.id === id);
      o.s = { x: sw.x ? [ix(sw.x.id), sw.x.key, sw.x.from, sw.x.to, sw.x.log ? 1 : 0] : null, y: sw.ys.map(y => (y.n ? [y.n[0], y.n[1], y.c] : y.wi ? ['w'].concat(y.wi, [y.nm, y.c], y.q === 'p' ? [1] : []) : [ix(y.id), y.q, y.c])) };
      // the views of an electrotechnics sheet: [which, 1 = chained, 1 = no arc φ, the curve of the reference, the triangles of what, 1 = the part of each element, 'p' | 'z' = one triangle only]
      if (sw.pv) { const r = sw.ys.findIndex(y => y.r); o.s.v = [sw.pv, sw.pm === 't' ? 1 : 0, sw.pn ? 1 : 0, r, sw.tr === 'ab' ? 'ab' : Array.isArray(sw.tr) ? sw.tr.map(ix).filter(k => k >= 0) : 0, sw.tb ? 1 : 0, sw.tk === 'p' || sw.tk === 'z' ? sw.tk : 0, sw.rs != null && ix(sw.rs) >= 0 ? ix(sw.rs) + 1 : 0]; }
      if (sw.f) o.s.f = [ix(sw.f.id), sw.f.key, sw.f.vals];
      if (sw.z !== undefined) o.s.z = sw.z === '' ? -1 : ix(sw.z);
      if (sw.t) o.s.t = 1;
      if (sw.lv === true || sw.lv === false) o.s.l = sw.lv ? 1 : 0;
    }
    if (app.circuit.sim) o.m = app.circuit.sim;
    // the Text blocks: [x, y, width, title, text, 0 when the circuit opens with the block folded]
    if (app.circuit.notes && app.circuit.notes.length) o.t = app.circuit.notes.map(n => [n.x, n.y, n.w, n.title, n.text].concat(n.open === false ? [0] : []));
    if (app.circuit.kind) { o.k = app.circuit.kind; if (app.circuit.radix) o.x = app.circuit.radix; if (app.circuit.chrono) o.h = 1; }
    if (app.circuit.ac) o.a = [app.circuit.ac.f, app.circuit.ac.V, app.circuit.ac.U];
    if (app.circuit.sinref) o.j = 1;
    return JSON.stringify(o);
  }
  function expand(o) {
    let k = 0;
    const out = { comps: o.c.map(a => ({ id: 'c' + (++k), type: a[0], name: a[1], x: a[2], y: a[3], rot: a[4], flip: !!a[5], props: a[6], refV: a[7], refI: a[8] })), wires: o.w.map(a => ({ id: 'w' + (++k), x1: a[0], y1: a[1], x2: a[2], y2: a[3] })), nodeNames: (o.n || []).map(a => Object.assign({ x: a[0], y: a[1], name: a[2] }, a[3] ? { tag: true } : {})) };
    if (o.s && Array.isArray(o.s.y)) {
      const id = (i) => (out.comps[i] ? out.comps[i].id : null);
      out.sweep = {
        x: o.s.x ? { id: id(o.s.x[0]), key: o.s.x[1], from: o.s.x[2], to: o.s.x[3], log: !!o.s.x[4] } : null,
        ys: o.s.y.map(a => (a[0] === 'w' ? Object.assign({ wi: a.slice(1, 5), nm: a[5], c: a[6] }, a[7] ? { q: 'p' } : {}) : typeof a[1] === 'string' ? { id: id(a[0]), q: a[1], c: a[2] } : { n: [a[0], a[1]], c: a[2] }))
      };
      if (o.s.f) out.sweep.f = { id: id(o.s.f[0]), key: o.s.f[1], vals: o.s.f[2] };
      if (o.s.z !== undefined) out.sweep.z = o.s.z < 0 ? '' : id(o.s.z);
      if (o.s.t) out.sweep.t = 1;
      if (o.s.l === 0 || o.s.l === 1) out.sweep.lv = !!o.s.l;
      if (Array.isArray(o.s.v) && typeof o.s.v[0] === 'string') {
        const v = o.s.v;
        out.sweep.pv = v[0];
        if (v[1]) out.sweep.pm = 't';
        if (v[2]) out.sweep.pn = 1;
        if (v[3] >= 0 && out.sweep.ys[v[3]]) out.sweep.ys[v[3]].r = 1;
        if (v[4] === 'ab') out.sweep.tr = 'ab'; else if (Array.isArray(v[4])) out.sweep.tr = v[4].map(id).filter(x => x);
        if (v[5]) out.sweep.tb = 1;
        if (v[6] === 'p' || v[6] === 'z') out.sweep.tk = v[6];
        if (v[7] > 0 && id(v[7] - 1)) out.sweep.rs = id(v[7] - 1);
      }
    }
    if (o.m) out.sim = o.m;
    if (Array.isArray(o.t)) out.notes = o.t.filter(a => Array.isArray(a)).map((a, i) => Object.assign({ id: 'n' + (k + 1 + i), x: a[0], y: a[1], w: a[2], title: a[3], text: a[4] }, a[5] === 0 ? { open: false } : {}));
    // (an older link: the phasor diagram of the tab there was; loadCircuit makes a view of the plots of it)
    if (Array.isArray(o.p)) {
      const id = (i) => (out.comps[i] ? out.comps[i].id : null);
      const q = (a) => (Array.isArray(a) ? { q: a } : {});
      out.phasor = { it: (o.p[0] || []).map(a => (a[0] === 'n' ? Object.assign({ n: [a[1], a[2]] }, q(a[3])) : Object.assign({ id: id(a[0]) }, q(a[1])))).filter(x => x.n || x.id) };
      if (o.p[1]) out.phasor.m = 't';
      if (o.p[2]) out.phasor.nophi = 1;
      if (Array.isArray(o.p[3])) { const k = typeof o.p[3][0] === 'string' ? o.p[3][0] : id(o.p[3][0]); if (k) out.phasor.ref = [k, o.p[3][1]]; }
    }
    if (o.k) { out.kind = o.k; if (o.x) out.radix = o.x; if (o.h) out.chrono = 1; }
    if (Array.isArray(o.a)) out.ac = { f: o.a[0], V: o.a[1], U: o.a[2] };
    if (o.j) out.sinref = 1;
    return out;
  }
  async function streamBytes(bytes, stream) {
    const s = new Blob([bytes]).stream().pipeThrough(stream);
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  app.shareLink = async function (opts) {
    const all = JSON.parse(compact());
    if (opts && opts.notes === false) delete all.t;
    const json = new TextEncoder().encode(JSON.stringify(all));
    let code;
    if (typeof CompressionStream !== 'undefined') code = 'z' + b64u.enc(await streamBytes(json, new CompressionStream('deflate-raw')));
    else code = 'j' + b64u.enc(json);
    return (app.demo ? location.origin + location.pathname : location.href.split('#')[0]) + '#c=' + code;
  };
  // a shared circuit (#c=… of a share link, from the address bar or from a scanned QR code) opens in a new tab
  app.openShared = async function (text) {
    const m = /#c=([zj])([A-Za-z0-9_-]+)/.exec(String(text || ''));
    if (!m) return false;
    try {
      let bytes = b64u.dec(m[2]);
      if (m[1] === 'z') bytes = await streamBytes(bytes, new DecompressionStream('deflate-raw'));
      app.openInTab(expand(JSON.parse(new TextDecoder().decode(bytes))), app.tp('tab_shared'));
      return true;
    } catch (e) { return false; }
  };
  async function loadFromHash() {
    // a quiz deck: #quiz=<id>
    const mq = /#quiz=([\w-]+)/.exec(location.hash);
    if (mq) { history.replaceState(null, '', location.href.split('#')[0]); return app.ui.quiz.start(mq[1]); }
    const ok = await app.openShared(location.hash);
    if (ok) history.replaceState(null, '', location.href.split('#')[0]);
    return ok;
  }
  app.exportPNG = function () {
    const b = app.circuitBounds(app.circuit);
    if (!b) return;
    const scale = 32, m = 3;
    const w = Math.min(4000, (b[2] - b[0] + 2 * m) * scale), h = Math.min(4000, (b[3] - b[1] + 2 * m) * scale);
    const cv = document.createElement('canvas');
    const R = new DCS.render.Renderer(cv);
    R.dpr = 2; R.w = w; R.h = h; cv.width = w * 2; cv.height = h * 2;
    const st = stateForRender();
    st.view = app.fitView(app.circuit, w, h, m, scale);
    st.sel = new Set(); st.hover = null; st.overlay = {}; st.hiNode = null;
    st.settings = Object.assign({}, app.settings, { grid: false, animate: false });
    R.draw(st);
    cv.toBlob((blob) => app.deliver(new File([blob], app.fileName('png'), { type: 'image/png' })));
  };
  /** The name of a file of this circuit: the one of its tab (« RC low-pass.csv ») */
  app.fileName = function (ext, what) {
    const t = app.tabs[app.tabIdx], n = String((t && t.name) || 'circuit').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim() || 'circuit';
    return n + (what ? ' - ' + what : '') + '.' + ext;
  };
  /** A file made by the app: the share menu on a phone or a tablet, a download on a computer (js/share-export.js).
   *  When the file took so long to make that the tap is spent, a small window asks for another one. */
  app.deliver = function (file) {
    return root.ShareExport.deliver(file, { title: file.name, askTap: (share) => app.ui.confirm(app.tp('share_ready', { name: file.name }), { ok: app.tp('share_go') }).then((ok) => { if (ok) share(); }) });
  };
  app.saveFile = function () {
    const tab = app.tabs[app.tabIdx], paper = tab && tab.paper && (tab.paper.html || tab.paper.title || tab.paper.names) ? { paper: tab.paper } : null;
    const data = JSON.stringify(Object.assign({ app: 'circuit-simulator', version: 1, circuit: app.circuit }, paper, tab && tab.eq ? { eq: tab.eq } : null), null, 1);
    app.deliver(new File([data], app.fileName('json'), { type: 'application/json' }));
  };
  app.openFile = function (file) {
    const rd = new FileReader();
    rd.onload = () => {
      // (what was written for the report and in the equation tool, in a file of this app)
      let paper, eq;
      try { const o = JSON.parse(rd.result); paper = paperOf(o.paper); eq = eqOf(o.eq); } catch (e) { /* a text for the reader */ }
      const withPaper = () => { const t = app.tabs[app.tabIdx]; if (!t) return; if (paper && !t.paper) t.paper = paper; if (eq && !t.eq) t.eq = eq; if (paper || eq) storeTabs(); };
      const name = String(file.name || '').replace(/\.(json|txt|md)$/i, '').slice(0, 40);
      // (a file the app did not write — an assistant's, one written by hand — is read by reader.js: js/ai.js)
      if (app.openText) return void app.openText(String(rd.result), name).then((ok) => { if (!ok) app.toast(app.t('load_err')); else withPaper(); }, () => app.toast(app.t('load_err')));
      try {
        const o = JSON.parse(rd.result);
        const c = o.circuit || o;
        if (!c || !Array.isArray(c.comps) || !Array.isArray(c.wires)) throw new Error('bad');
        app.openInTab(c, String(file.name || '').replace(/\.json$/i, '').slice(0, 40));
        withPaper();
        app.toast(app.t('loaded'));
      } catch (e) { app.toast(app.t('load_err')); }
    };
    rd.readAsText(file);
  };

  /* ---------- start ---------- */
  async function start() {
    const saved = LS.get('dcs.settings');
    if (saved) { try { Object.assign(app.settings, JSON.parse(saved)); } catch (e) { /* ignore */ } }
    app.settings.animate = false;
    if (DEMO) { app.demo = true; app.settings.style = DEMO.sym === 'iec' ? 'iec' : 'us'; LS.set('dcs.lang', DEMO.lang); }
    let lang = LS.get('dcs.lang');
    if (!lang) { const n = (navigator.language || 'en').slice(0, 2).toLowerCase(); lang = ['en', 'fr', 'es'].includes(n) ? n : 'en'; }
    I.setLang(lang);
    U.setDecimalComma(lang !== 'en');

    const cv = document.getElementById('cv');
    app.renderer = new DCS.render.Renderer(cv);
    DCS.render.readColors();
    app.editor = new DCS.Editor(app, cv);
    // the browser's own right-click menu is of no use in the app (the right button pans the circuit): it is
    // kept only in the text fields, for copy and paste
    document.addEventListener('contextmenu', (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, [contenteditable=""], [contenteditable="true"]')) return;
      e.preventDefault();
    });
    app.ui = DCS.UI(app);
    app.renderer.resize();

    // the saved tabs (or the single circuit saved by earlier versions, or the first example)
    let active = 0;
    try {
      const o = JSON.parse(LS.get('dcs.tabs') || 'null');
      if (o && Array.isArray(o.tabs)) {
        app.tabs = o.tabs.filter(t => t && typeof t.circuit === 'string').map(t => ({ name: String(t.name || '').slice(0, 40) || '?', circuit: t.circuit, paper: paperOf(t.paper), eq: eqOf(t.eq) }));
        active = Math.max(0, Math.min(app.tabs.length - 1, +o.active || 0));
      }
    } catch (e) { app.tabs = []; }
    if (DEMO) app.tabs = [{ name: app.tp('tab_name', { n: 1 }), circuit: EMPTY }];
    if (!app.tabs.length) {
      let c = LS.get('dcs.circuit');
      try { const o = JSON.parse(c || 'null'); if (!o || !o.comps || !o.comps.length) c = null; } catch (e) { c = null; }
      app.tabs = [{ name: app.tp('tab_name', { n: 1 }), circuit: c || JSON.stringify(DCS.examples.get('divider')) }];
    }
    showTab(active);
    if (!DEMO) {
      // a shared circuit opens in its own tab
      await loadFromHash();
      // a share link opened while the simulator is already open in this tab
      window.addEventListener('hashchange', () => { loadFromHash(); });
    }
    app.fit();
    app.ready = true;
    new ResizeObserver(() => { const w = app.renderer.w, h = app.renderer.h; app.renderer.resize(); if (!w || !h) app.fit(); app.requestRender(); }).observe(cv);
  }

  app.LS = LS;
  DCS.app = app;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
