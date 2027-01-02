/* The diagram: drawing (SVG) and editing with a mouse or a finger (cahier §5.4, §8.2).
 *   - a block chosen in the palette follows the pointer and is put down where the user clicks (R turns it,
 *     Shift + F flips it); or it is dragged out of the palette;
 *   - a wire is drawn: drag from an output (or from any point of a wire, to branch) to an input; letting go
 *     on the way makes a turn there and the wire goes on, click by click. A tap on an output then on a block
 *     connects them too, and the app chooses the turns;
 *   - a selected wire: its segments can be dragged; ↺ gives the automatic route back;
 *   - mouse: drag on the background = selection rectangle, wheel = zoom about the pointer (touchpad: two fingers move, pinch zooms), right or middle button = move the view,
 *     double click on the background = whole diagram, double click on a block = its properties; finger: drag = move the view, two fingers = zoom,
 *     double tap = whole diagram. */
(function (root) {
  'use strict';
  const BQ = root.BQ, D = BQ.draw, t = (...a) => BQ.t(...a), esc = D.esc;
  const app = () => BQ.app, S = () => BQ.app.S;
  const V = { x: 40, y: 40, k: 1 };
  let svg, world, lw, lb, lo, G = new Map(), R = new Map(), gest = null, pointers = new Map(), clip = null, ptr = null, over = {}, lastBg = null, lastBlk = null, hoverRaf = 0;
  const snap = (v) => Math.round(v / 10) * 10;
  const ed = BQ.editor = {};

  ed.toWorld = (cx, cy) => { const r = svg.getBoundingClientRect(); return { x: (cx - r.left - V.x) / V.k, y: (cy - r.top - V.y) / V.k }; };
  const applyView = () => { world.setAttribute('transform', `translate(${V.x.toFixed(1)} ${V.y.toFixed(1)}) scale(${V.k.toFixed(4)})`); if (BQ.notes) BQ.notes.place(); };
  ed.zoom = (f, cx, cy) => {
    const r = svg.getBoundingClientRect();
    if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const k = Math.min(3, Math.max(0.25, V.k * f)), px = cx - r.left, py = cy - r.top;
    V.x = px - (px - V.x) * k / V.k; V.y = py - (py - V.y) * k / V.k; V.k = k;
    applyView();
  };
  ed.fit = () => {
    const m = S().model, r = svg.getBoundingClientRect();
    if (!r.width) return;
    // (the Text blocks count: as they are drawn, card or icon — a folded one is never drawn small, so its size in
    // the units of the diagram depends on the zoom: the fitting is done again with the zoom it found)
    for (let pass = 0; pass < 4; pass++) { const k0 = V.k; if (fitOnce(m, r) || Math.abs(V.k - k0) < 0.004) break; }
    fitV = [V.x, V.y, V.k];
    applyView();
  };
  // (true while the view is the one the last fitting left: it was not moved or zoomed by hand since)
  let fitV = null;
  ed.fitted = () => !!fitV && fitV[0] === V.x && fitV[1] === V.y && fitV[2] === V.k;
  /** The room of the name written above a block: its top, and half its width (of a box: its words, on as many lines as they are) */
  const nameTop = (b, g) => g.y - 22 - (b.type === 'sub' ? 16 * (BQ.sub.lines(b).length - 1) : 0);
  const nameHalf = (b) => (b.type === 'sub' ? Math.max(36, 4 * Math.max(...BQ.sub.lines(b).map((l) => l.length))) : 36);
  function fitOnce(m, r) {
    const nb = BQ.notes ? BQ.notes.boxes() : [];
    if (!m.blocks.length && !nb.length) { V.k = 1; V.x = 40; V.y = 40; return true; }
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const q of nb) { x1 = Math.min(x1, q[0] - 10); y1 = Math.min(y1, q[1] - 10); x2 = Math.max(x2, q[2] + 10); y2 = Math.max(y2, q[3] + 10); }
    for (const b of m.blocks) { const g = D.geom(b); x1 = Math.min(x1, g.x - 14); y1 = Math.min(y1, nameTop(b, g)); x2 = Math.max(x2, g.x + g.w + 14); y2 = Math.max(y2, g.y + g.h + 20); if (b.type === 'sub') { const h = nameHalf(b), c = g.x + g.w / 2; x1 = Math.min(x1, c - h); x2 = Math.max(x2, c + h); } }
    for (const rr of R.values()) for (const p of rr.pts) { x1 = Math.min(x1, p[0]); y1 = Math.min(y1, p[1]); x2 = Math.max(x2, p[0]); y2 = Math.max(y2, p[1]); }
    for (const l of labs) { x1 = Math.min(x1, l.r[0]); y1 = Math.min(y1, l.r[1]); x2 = Math.max(x2, l.r[2]); y2 = Math.max(y2, l.r[3]); }
    // (room at the top for the state of the simulation, two lines high on a phone when a loop button is under it)
    const row = document.querySelector('.statrow'), rowH = row ? row.getBoundingClientRect().height : 0;
    // (with Text blocks, the column of zoom buttons on the right is left clear: a card is not read under a button)
    const padX = 30, padR = nb.length ? 62 : padX, padT = Math.max(46, rowH > 40 ? rowH + 18 : 0, BQ.notes ? BQ.notes.topClear() : 0), padB = 58;
    V.k = Math.min(1.6, Math.max(0.3, Math.min((r.width - padX - padR) / Math.max(60, x2 - x1), (r.height - padT - padB) / Math.max(40, y2 - y1))));
    V.x = (r.width + padX - padR - (x1 + x2) * V.k) / 2;
    V.y = (r.height + padT - padB) / 2 - (y1 + y2) / 2 * V.k;
    return !nb.length;
  }
  ed.resize = () => {};
  /** The view (offset and scale): read it, or give one back. */
  ed.route = (id) => R.get(id);   // the route of a wire as drawn (tests)
  ed.pointer = () => (ptr ? { x: ptr.x, y: ptr.y } : null);   // where the pointer is, in the diagram (tests)
  ed.view = (v) => { if (v) { V.x = v.x; V.y = v.y; V.k = v.k; applyView(); } return { x: V.x, y: V.y, k: V.k }; };
  ed.freeSpot = () => {
    const r = svg.getBoundingClientRect(), c = ed.toWorld(r.left + r.width / 2, r.top + r.height / 2);
    let x = snap(c.x - 30), y = snap(c.y - 20);
    const taken = () => S().model.blocks.some((b) => Math.abs(b.x - x) < 50 && Math.abs(b.y - y) < 40);
    for (let i = 0; i < 20 && taken(); i++) { x += 20; y += 20; }
    return { x, y };
  };

  // ---------------------------------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------------------------------
  function blockNote(b, run) {
    if (!run) return '';
    const vals = run.pm.vals;
    const num = (src) => { const r = BQ.params.evalExpr(src, vals); return r.err || r.v.m ? null : r.v; };
    if (b.type === 'gain' && !BQ.blocks.isNum(b.p.k)) {
      let v = num(b.p.k), rng = '';
      if (!v) return '';
      if (run.sw && run.grid) {
        const ev = (q) => { const r = BQ.params.evalExpr(b.p.k, q.vals); return r.err || r.v.m ? NaN : r.v.s; }, xs = run.grid.map(ev), at = run.runs[run.hi] ? ev(run.runs[run.hi]) : NaN;
        let a = xs[0], z = xs[xs.length - 1];
        if (run.sws.length > 1) { a = Math.min(...xs); z = Math.max(...xs); }
        if (Math.abs(a - z) > 1e-12 * Math.abs(a)) { v = { s: at, d: v.d }; rng = ` (${BQ.fmt(a)} … ${BQ.fmt(z)})`; }
      }
      const u = BQ.units.dimStr(v.d);
      return '= ' + BQ.fmt(v.s) + (u ? ' ' + u : '') + rng;
    }
    if (b.type === 'integ' && !(BQ.blocks.isNum(b.p.x0) && +b.p.x0 === 0)) { const v = num(b.p.x0), si = run.units && run.units.si ? run.units.of(b.id).conv * app().unitScale(b, 'x0') : 1; return v ? { svg: D.nameSVG(b.name || 'x') + esc('(0) = ' + BQ.fmt(v.s * si)) } : ''; }
    if (b.type === 'src') return t('src_' + b.p.kind) + (b.p.one ? ' ×1' : '');
    if (b.type === 'env') return t('env_' + BQ.blocks.envQ(b.p));
    return '';
  }
  /** What a wire from → to must go around, or better not touch (js/draw.js, wirePath). id: the wire itself. */
  let labelBoxes = null;
  function obstacles(from, to, id) {
    const m = S().model, others = [], mine = [], busy = [];
    for (const [bid, g] of G) if (bid !== from[0] && bid !== to[0]) others.push(D.hitBox(g));
    if (!labelBoxes) {
      labelBoxes = [];
      for (const b of m.blocks) {
        const g = G.get(b.id), cx = g.x + g.w / 2;
        if ((m.ui.names || b.type === 'sub') && b.name) { const h = nameHalf(b); labelBoxes.push([cx - h, nameTop(b, g), cx + h, g.y - 4]); }
        if (blockNote(b, app().run)) labelBoxes.push([cx - 36, g.y + g.h + 4, cx + 36, g.y + g.h + 18]);
      }
    }
    for (const w of m.wires) {
      if (w.id === id || !R.has(w.id)) continue;
      const pts = R.get(w.id).pts, l = w.from[0] === from[0] && w.from[1] === from[1] ? mine : busy;
      for (let j = 0; j < pts.length - 1; j++) l.push([pts[j], pts[j + 1]]);
    }
    return { others, own: [D.hitBox(G.get(from[0])), D.hitBox(G.get(to[0]))], soft: labelBoxes, mine, busy };
  }
  /** The route of w around the blocks, or null when the plain one runs under none of them. */
  function around(w) {
    const gs = G.get(w.from[0]), gt = G.get(w.to[0]), box = (g) => [g.x, g.y, g.x + g.w, g.y + g.h], pts = R.get(w.id).pts, others = [];
    for (const [bid, g] of G) if (bid !== w.from[0] && bid !== w.to[0]) others.push(D.hitBox(g));
    if (!BQ.router.crosses(pts, others, [D.hitBox(gs), D.hitBox(gt)])) return null;
    const r = D.wirePath(gs.outs[w.from[1]], gt.ins[w.to[1]], box(gs), box(gt), w, false, obstacles(w.from, w.to, w.id));
    return r.around ? r : null;
  }
  // --- the units on the wires (js/wirelab.js)
  let pen = null, labs = [];
  const textW = (s, font) => { pen = pen || document.createElement('canvas').getContext('2d'); pen.font = font; return pen.measureText(s).width; };
  /** What a label must leave readable: the blocks, what is written around them, the signs of the sums, the Text blocks */
  function covered(m, run) {
    const out = BQ.notes ? BQ.notes.boxes().slice() : [], F = '600 13px system-ui,sans-serif';
    for (const b of m.blocks) {
      const g = G.get(b.id), cx = g.x + g.w / 2, h = D.hitBox(g);
      out.push([h[0] - 2, h[1] - 2, h[2] + 2, h[3] + 2]);
      if (b.type === 'sub') { const n = nameHalf(b); out.push([cx - n, nameTop(b, g), cx + n, g.y - 3]); }
      else if (m.ui.names && b.name && (BQ.blocks.nout(b) === 1 || b.type === 'outp') && b.type !== 'ss') {
        // (the value beside the name changes while the animation runs: the room of a long one, so that no label moves)
        const w = textW(D.dispName(b.name), F) + (m.ui.values ? 52 + textW(b.unit || '', F) : 0), o = g.outs[0] || g.ins[0], top = g.ins.concat(g.outs).some((p) => p.dy < -0.5);
        if (!top) out.push([cx - w / 2, b.y - 18, cx + w / 2, b.y - 2]);
        else if (BQ.sub.isPort(b) || Math.abs(o.dx) <= 0.5) { const x = BQ.sub.isPort(b) ? b.x + g.w + 6 : o.x + 9, y = BQ.sub.isPort(b) ? b.y + g.h / 2 : o.y + o.dy * 16; out.push([x, y - 8, x + w, y + 8]); }
        else out.push(o.dx > 0 ? [o.x + 8, o.y - 20, o.x + 8 + w, o.y - 5] : [o.x - 8 - w, o.y - 20, o.x - 8, o.y - 5]);
      }
      const note = blockNote(b, run);
      if (note) { const w = textW(note.svg ? note.svg.replace(/<[^>]*>/g, '') : note, '500 11px system-ui,sans-serif') / 2 + 2; out.push([cx - w, g.y + g.h + 4, cx + w, g.y + g.h + 18]); }
      if (b.type === 'sum' && g.shape === 'circle') for (const p of g.ins) { const x = p.x + 10 * p.ux - 10 * p.uy, y = p.y + 10 * p.uy + 10 * p.ux; out.push([x - 6, y - 6, x + 6, y + 6]); }
    }
    return out;
  }
  function wireLabels(m, run, bySrc, off) {
    const A = app(), mode = A.wireMode(), sigs = [], lines = [];
    labs = [];
    if (!mode) return '';
    for (const [key, ws] of bySrc) {
      if (off(ws[0].from[0])) continue;
      const q = A.wireUnit(ws[0].from); if (!q) continue;
      const u = mode === 'si' ? q.si : q.block, txt = u || (q.bare ? '–' : '?');
      sigs.push({ key, q, u, txt, id: ws[0].id, w: Math.max(7, textW(txt, '700 11.5px system-ui,sans-serif')), min: u ? 0 : 25, routes: ws.map((w) => R.get(w.id).pts) });
    }
    for (const r of R.values()) for (let j = 0; j < r.pts.length - 1; j++) lines.push([r.pts[j], r.pts[j + 1]]);
    // (the longest first would be tidier; the order of the diagram keeps each label where it was when another changes)
    const at = BQ.wirelab.place(sigs, covered(m, run), lines);
    let h = '';
    for (const s of sigs) {
      const p = at.get(s.key); if (!p) continue;
      const x = (p.r[0] + p.r[2]) / 2, y = p.r[3] - 2.5;
      labs.push({ key: s.key, text: s.txt, r: p.r, bad: p.bad });
      // a unit that is not known, or a signal that has none, can be pressed: it says why
      h += `<text class="wunit${s.u ? '' : ' q'}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${esc(s.txt)}</text>`
        + (s.u ? '' : `<circle class="wuhit" data-w="${s.id}" data-wu="${s.key}" cx="${x.toFixed(1)}" cy="${(y - 3).toFixed(1)}" r="10"><title>${esc(s.q.why ? A.wireWhy(s.q) : t('wu_bare'))}</title></circle>`);
    }
    return h;
  }
  ed.wireLabels = () => labs;      // where they stand, and what they still cover (tests)
  ed.render = () => {
    const A = app(), s = S(), m = s.model, run = A.run, style = m.ui.style, oSel = s.outSel;     // (oSel: one signal of a block, selected in the tree)
    const selB = new Set(s.sel.filter((x) => x.b).map((x) => x.b)), selW = new Set(s.sel.filter((x) => x.w).map((x) => x.w));
    G = new Map(m.blocks.map((b) => [b.id, D.geom(b)]));
    R = new Map();
    const box = (g) => [g.x, g.y, g.x + g.w, g.y + g.h];
    const shown = A.shown(), sigIdx = new Map();
    if (shown && shown.sys) for (const q of A.locSignals()) if (!q.hidden) sigIdx.set(q.block + ':' + q.k, q.idx);
    const swBlocks = new Set();
    if (run && run.sw) for (const b of m.blocks) { if (b.type === 'sub' && run.sws.some((w) => (w.box + '/').startsWith(A.gid(b.id) + '/'))) swBlocks.add(b.id); for (const k in b.p) if (typeof b.p[k] === 'string' && A.swept(b.p[k])) swBlocks.add(b.id); }
    // an algebraic loop is shown whole, in orange: its blocks and the wires that close it
    const loopB = new Set(), loopW = new Set();
    if (A.loopsShown()) { const Ls = A.loops(); for (const L of Ls.open.concat(Ls.solved)) { for (const id of L.blocks) loopB.add(id); for (const w of L.wires) loopW.add(w.to[0] + ':' + w.to[1]); } }
    const inOff = s.path.some((id, i) => (BQ.sub.boxAt(s.root, s.path.slice(0, i + 1)) || {}).off);          // (inside a box that is switched off)
    const offB = (id) => inOff || !!(A.block(id) || {}).off, dead = (w) => offB(w.from[0]) || offB(w.to[0]);
    // wires
    let hw = '', hl = '';
    const bySrc = new Map(), inUse = new Set();
    for (const w of m.wires) {
      const gs = G.get(w.from[0]), gt = G.get(w.to[0]);
      if (!gs || !gt || !gs.outs[w.from[1]] || !gt.ins[w.to[1]]) continue;
      R.set(w.id, D.wirePath(gs.outs[w.from[1]], gt.ins[w.to[1]], box(gs), box(gt), w));
      inUse.add(w.to[0] + ':' + w.to[1]);
      const key = w.from[0] + ':' + w.from[1];
      if (!bySrc.has(key)) bySrc.set(key, []);
      bySrc.get(key).push(w);
    }
    // no wire runs under a block: those that would are taken around it, one after the other (each one sees where
    // the others stand, so that two signals do not end up on the same line)
    labelBoxes = null;
    for (const w of m.wires) if (R.has(w.id)) { const r = around(w); if (r) R.set(w.id, r); }
    for (const w of m.wires) {
      const r = R.get(w.id);
      if (!r) continue;
      const d = D.pathD(r.pts);
      const lp = loopW.has(w.to[0] + ':' + w.to[1]);
      if (lp) hl += `<path class="wloop" d="${d}"/>`;          // (a wide pale band under the wire: it stays visible when the wire is selected)
      hw += `<path class="wire${dead(w) ? ' off' : ''}${lp ? ' loop' : ''}${selW.has(w.id) ? ' sel' : ''}" d="${d}" marker-end="url(#${lp ? 'arwl' : 'arw'})"/><path class="whit${selW.has(w.id) ? ' sel' : ''}" data-w="${w.id}" d="${d}"/>`;
    }
    // the turns of the selected wire show a handle: a turn is dragged as a segment is
    let hh = '';
    for (const w of m.wires) if (selW.has(w.id) && R.get(w.id)) for (const c of corners(R.get(w.id).raw)) hh += `<circle class="wh" cx="${c.x}" cy="${c.y}" r="4.2"/>`;
    for (const [key, ws] of bySrc) {
      for (let i = 1; i < ws.length; i++) {
        let best = null;
        for (let j = 0; j < i; j++) { const p = D.divergence(R.get(ws[j].id).pts, R.get(ws[i].id).pts); if (p) best = p; }
        if (best) hw += `<circle class="jdot${ws.every(dead) ? ' off' : ''}" cx="${best[0]}" cy="${best[1]}" r="3.4"/>`;
      }
    }
    lw.innerHTML = hl + hw + wireLabels(m, run, bySrc, offB) + hh;
    // blocks
    let hb = '', ho = '';
    for (const b of m.blocks) {
      const g = G.get(b.id), err = run && run.blockErr.get(b.id), uw = run && run.unitWarn && run.unitWarn.has(b.id);
      const off = b.off || inOff, cls = 'blk' + (off ? ' off' : '') + (selB.has(b.id) ? ' sel' : '') + (loopB.has(b.id) ? ' loop' : err ? ' err' : uw ? ' uw' : '') + (swBlocks.has(b.id) ? ' sw' : '') + (run && run.res && run.res.stopped && !run.res.stopped.why && run.res.stopped.block === b.id ? ' halt' : '') + ' t-' + b.type;   // (halt: the Stop block that ended the run)
      hb += `<g class="${cls}" data-b="${b.id}" transform="translate(${b.x} ${b.y})"><rect class="bhit" x="-6" y="-6" width="${g.w + 12}" height="${g.h + 12}" rx="8"/>${D.shapeSVG(b, g, style)}${D.symbol(b, g, style, b.type === 'ifelse' && BQ.panel.ifNow ? BQ.panel.ifNow(b) : null)}</g>`;
      hb += off ? `<g class="plabs off">${D.portLabels(b, g)}</g>` : D.portLabels(b, g);
      // name of the signal (and its value at the instant shown), above the block
      if (b.type === 'sub') hb += ((L) => `<text class="subname${off ? ' off' : ''}" y="${b.y - 9 - 16 * (L.length - 1)}" text-anchor="middle">${L.map((l, i) => `<tspan x="${b.x + g.w / 2}"${i ? ' dy="16"' : ''}>${esc(l)}</tspan>`).join('')}</text>`)(BQ.sub.lines(b));
      else if (m.ui.names && b.name && (BQ.blocks.nout(b) === 1 || b.type === 'outp') && b.type !== 'ss') {
        const key = b.id + ':0';
        let txt = D.nameSVG(b.name);
        if (m.ui.values && shown && shown.res && sigIdx.has(key)) { const v = A.cleanAt(A.view(shown.res), sigIdx.get(key), s.t), ui = b.unit ? null : A.unitInfo(b.id); if (isFinite(v)) txt += `<tspan class="wval"> = ${esc(BQ.fmt(v, 3))}${b.unit ? ' ' + esc(b.unit) : ui && ui.auto ? `<tspan class="wauto"> ${esc(ui.auto)}</tspan>` : ''}</tspan>`; }   // (a unit that was found, not written: paler)
        // above the block, centred — unless a wire arrives or leaves by the top (a summer fed from above, a block
        // turned): the name would sit on that wire. It then goes beside the output, whose signal it names.
        const o = g.outs[0] || g.ins[0], topBusy = g.ins.concat(g.outs).some((p) => p.dy < -0.5);
        if (BQ.sub.isPort(b) && Math.abs(o.dy) > 0.5) hb += `<text class="wname side${off ? ' off' : ''}" x="${b.x + g.w + 6}" y="${b.y + g.h / 2 + 4}" text-anchor="start">${txt}</text>`;      // (a port turned: its wire takes the top or the bottom, what is wrong is said below)
        else if (!topBusy) hb += `<text class="wname${off ? ' off' : ''}" x="${b.x + g.w / 2}" y="${b.y - (g.shape === 'circle' ? 3 : 7)}" text-anchor="middle">${txt}</text>`;
        else if (Math.abs(o.dx) > 0.5) hb += `<text class="wname side${off ? ' off' : ''}" x="${o.x + o.dx * 8}" y="${o.y - 8}" text-anchor="${o.dx > 0 ? 'start' : 'end'}">${txt}</text>`;
        else hb += `<text class="wname side${off ? ' off' : ''}" x="${o.x + 9}" y="${o.y + o.dy * 16 + 4}" text-anchor="start">${txt}</text>`;
      }
      const note = blockNote(b, run);
      if (note || err) hb += `<text class="vtxt${err ? ' err' : ''}${off ? ' off' : ''}" x="${b.x + g.w / 2}" y="${b.y + g.h + 14}">${err ? esc(t('err_short')) : note.svg || esc(note)}</text>`;
      g.outs.forEach((p, k) => { ho += `<circle class="port out${off ? ' off' : ''}${oSel && oSel.b === b.id && oSel.k === k && s.sel.length === 1 && s.sel[0].b === b.id ? ' pick' : ''}" data-out="${b.id}:${k}" cx="${p.x}" cy="${p.y}" r="3.1"/><circle class="phit" data-out="${b.id}:${k}" cx="${p.x + p.dx * 4}" cy="${p.y + p.dy * 4}" r="13"/>`; });
      g.ins.forEach((p, i) => {
        const used = inUse.has(b.id + ':' + i);
        if (!used) ho += `<circle class="port in${off ? ' off' : ''}" data-in="${b.id}:${i}" cx="${p.x}" cy="${p.y}" r="3.1"/>`;
        ho += `<circle class="phit${used ? ' used' : ''}" data-in="${b.id}:${i}" cx="${p.x + p.dx * 6}" cy="${p.y + p.dy * 6}" r="${used ? 9 : 13}"/>`;
        if (b.type === 'sum' && g.shape === 'circle' && selB.has(b.id) && s.sel.length === 1) ho += `<circle class="sumport" data-sumport="${b.id}:${i}" cx="${p.x + p.dx * 3}" cy="${p.y + p.dy * 3}" r="6"/>`;
      });
    }
    lb.innerHTML = hb;
    if (gest && gest.held && Math.hypot(gest.rub.x1 - gest.rub.x0, gest.rub.y1 - gest.rub.y0) < 14 / V.k) ho += `<circle class="holdring" cx="${gest.rub.x0}" cy="${gest.rub.y0}" r="${26 / V.k}" style="stroke-width:${2.5 / V.k}px"/>`;
    if (gest && gest.rub) ho += `<rect class="rubber" x="${Math.min(gest.rub.x0, gest.rub.x1)}" y="${Math.min(gest.rub.y0, gest.rub.y1)}" width="${Math.abs(gest.rub.x1 - gest.rub.x0)}" height="${Math.abs(gest.rub.y1 - gest.rub.y0)}"/>`;
    if (gest && gest.guide) ho += gest.guide.o === 'v' ? `<path class="guide" d="M${gest.guide.v} -5000V5000"/>` : `<path class="guide" d="M-5000 ${gest.guide.v}H5000"/>`;
    // the wire being drawn: from its output, through the turns already made, to the pointer (or to the input under it)
    const c = s.connect;
    if (c && ptr) {
      if (c.from && G.get(c.from[0])) {
        const gs = G.get(c.from[0]), Sp = gs.outs[c.from[1]], tin = over.in && G.get(over.in[0]) ? G.get(over.in[0]).ins[over.in[1]] : null;
        const r = tin ? D.wirePath(Sp, tin, box(gs), box(G.get(over.in[0])), { via: c.via.length ? c.via : null }, false, obstacles(c.from, over.in, null)) : D.wirePath(Sp, { x: snap(ptr.x), y: snap(ptr.y), dx: 0, dy: 0 }, box(gs), null, { via: c.via }, true);
        ho += `<path class="wire ghost" d="${D.pathD(r.pts)}"/>` + (tin ? `<circle class="snapdot" cx="${tin.x}" cy="${tin.y}" r="7"/>` : '');
      } else if (c.to && G.get(c.to[0])) {
        const P = G.get(c.to[0]).ins[c.to[1]];
        if (P) ho += `<path class="wire ghost" d="M${P.x} ${P.y}L${ptr.x.toFixed(1)} ${ptr.y.toFixed(1)}"/>`;
      }
    }
    // the block being placed
    if (s.place && ptr) {
      const gb = ghostBlock();
      ho += `<g class="blk ghostb" transform="translate(${gb.b.x} ${gb.b.y})">${D.shapeSVG(gb.b, gb.g, style)}${D.symbol(gb.b, gb.g, style)}</g>`;
    }
    lo.innerHTML = ho;
    svg.classList.toggle('conn-from', !!(s.connect && s.connect.from));
    svg.classList.toggle('conn-to', !!(s.connect && s.connect.to));
    svg.classList.toggle('placing', !!s.place);
    document.getElementById('empty').innerHTML = m.blocks.length || m.notes.length ? '' : `<div>${esc(t('empty_hint'))}</div>`;
    A.simUI();
    renderCtx();
    if (BQ.notes) BQ.notes.render();
  };
  ed.status = renderStatus;
  function renderStatus() {
    const A = app(), run = A.run, el = document.getElementById('stat');
    let cls = '', txt = t('st_ok');
    if (!run) return;
    const res = run.res, says = A.simSays();
    svg.classList.toggle('old', !!says && says.kind !== 'part');                                // (the values written on the diagram are those of the curves)
    if (run.wait && !says) return;                                      // (a simulation that has just begun: nothing is said yet)
    if (run.errors.length) { const e = run.errors[0]; cls = 'err'; txt = (run.errors.length > 1 ? t('st_errors', run.errors.length) + ' · ' : '') + A.errText(e); }
    else if (res && res.error) { cls = 'err'; txt = t('err_run_' + res.error.code, BQ.fmt(res.error.t, 3)); }
    else if (res && res.warnings.length) { cls = 'warn'; txt = A.warnText(res.warnings[0], null, 'st_w_'); }
    else if (run.pm.nErr) { cls = 'warn'; txt = t('st_perr', run.pm.nErr); }
    else if (res && unstable(res)) { cls = 'warn'; txt = t('st_unstable'); }
    else if (res && res.stopped && res.stopped.why) { cls = 'warn'; txt = t('st_resets', BQ.fmt(res.stopped.t, 3), A.stopName(res.stopped)); }
    else if (says) { cls = says.kind === 'busy' ? 'busy' : 'warn'; txt = says.text; }
    else if (run.over) { cls = 'warn'; txt = BQ.panel.swCount(run) + ' — ' + t('sw_over', BQ.fmtC(BQ.simrun.MAXRUNS)); }
    else if (run.sw) txt = t('st_sweep', run.dims.length > 1 ? run.dims.join(' × ') + ' = ' + run.count : run.count);
    else if (res && res.stopped) txt = t('st_stopped', BQ.fmt(res.stopped.t, 4));
    // units that do not agree: said, in yellow — the simulation runs all the same
    const uw = run.units ? run.units.warns : [];
    if (!cls && uw.length) { cls = 'warn'; txt = (uw.length > 1 ? t('st_unitsn', uw.length) : t('st_units1')) + ' · ' + A.unitText(uw[0]); }
    // algebraic loops: said in the pill when they are solved, and a button beside it shows them on the diagram
    const Ls = A.loops(), lb = document.getElementById('loopBtn');
    if (!cls && Ls.solved.length) txt += ' · ' + (Ls.solved.length === 1 ? t('st_loop1') : t('st_loopn', Ls.solved.length));
    { const n = cls === 'err' ? 0 : [S().root, ...Object.values(S().root.defs || {})].reduce((n, c) => n + c.blocks.filter((b) => b.off).length, 0); if (n) txt += ' · ' + t(n > 1 ? 'st_offn' : 'st_off1', n); }
    lb.hidden = !Ls.n;
    if (Ls.n) { const on = A.loopsShown(), lt = t((on ? 'loop_hide' : 'loop_show') + (Ls.n > 1 ? 's' : '')); lb.textContent = lt; lb.title = lt; lb.classList.toggle('on', on); lb.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    el.className = 'stat ' + cls;
    if (cls === 'warn' && res && !res.warnings.length && res.stopped && res.stopped.why) el.querySelector('.tx').innerHTML = A.stopHTML(txt, res.stopped); else el.querySelector('.tx').textContent = txt;
    el.title = txt;
  }
  /** The amplitude grows: the largest excursion of the last quarter is much larger than that of the first half. */
  function unstable(res) {
    const n = res.t.length, tE = res.t[n - 1];
    if (app().S.model.sim.method === 'auto' || n < 20) return false;
    for (const Y of res.Y) {
      let a = 0, b2 = 0;
      for (let i = 0; i < n; i++) { const v = Math.abs(Y[i] - Y[n - 1 > 0 ? 0 : 0]); if (res.t[i] < tE / 2) a = Math.max(a, v); else if (res.t[i] > 0.75 * tE) b2 = Math.max(b2, v); }
      if (a > 0 && b2 > 20 * a) return true;
    }
    return false;
  }
  function renderCtx() {
    const A = app(), s = S(), el = document.getElementById('ctx');
    let h = '';
    const btn = (act, label, title) => `<button data-ctx="${act}" title="${esc(title || label)}">${label}</button>`;
    // a sign and a word; on a phone the sign alone, so that the whole bar is in view (title, aria-label: the word)
    const ib = (act, sign, key, tip) => `<button data-ctx="${act}" title="${esc(t(key) + (tip || ''))}" aria-label="${esc(t(key))}">${sign}<i class="lb"> ${esc(t(key))}</i></button>`;
    const turn = ib('rot', '⟳', 'ctx_rot', ' (R)') + ib('flip', '⇋', 'ctx_flip', ' (' + t('key_shift') + ' + F)'), cp = ib('copy', BQ.subui.ico('copy'), 'ctx_copy', ' (Ctrl + C)'), dup = ib('dup', BQ.subui.ico('dup'), 'ctx_dup', ' (Ctrl + D)'), del = ib('del', '🗑', 'ctx_del');
    const sb = s.sel.map((x) => x.b && A.block(x.b)).filter(Boolean), onoff = ib('off', BQ.subui.ico('power'), sb.length && sb.every((b) => b.off) ? 'ctx_on' : 'ctx_off', ' (Ctrl + ' + t('key_shift') + ' + X)');
    const set = A.settingsShown() ? '' : btn('set', '⚙<i class="ls"> ' + esc(t('ctx_set')) + '</i>', t('ctx_set'));
    if (s.place) h = `<span>${esc(t('ctx_place', BQ.search.label(s.place, BQ.lang)))}</span>` + turn + btn('cancel', BQ.X, t('cancel'));
    else if (s.connect) h = `<span>${esc(t(s.connect.from ? 'ctx_conn_from' : 'ctx_conn_to'))}</span>` + btn('cancel', esc(t('cancel')));
    else if (s.sel.length > 1) h = `<span>${esc(t('ctx_multi', s.sel.length))}</span>` + (s.sel.filter((x) => x.b).length > 1 ? BQ.subui.ctx('group') : '') + (s.sel.some((x) => x.b) ? turn + cp : '') + dup + (sb.length ? onoff : '') + del;
    else if (A.selBlock()) h = (A.selBlock().type === 'sub' ? BQ.subui.ctx('enter') + BQ.subui.ctx('expand') : '') + set + turn + cp + dup + onoff + del;
    else if (A.selNote()) h = set + dup + del;                           // a Text block: no ports, nothing to turn
    else if (A.selWire()) {
      const w = A.selWire(), man = Array.isArray(w.via), simp = man && R.get(w.id) && !(gest && gest.mode === 'seg') && simplerVia(w).length < routeOf(w).via.length;
      // (« Simplifier » only when it would take turns out; « Automatique » gives the route of the app back)
      h = `<span class="tag ${man ? 'man' : ''}">${esc(t(man ? 'ctx_manual' : 'ctx_autoroute'))}</span>` + (simp ? btn('simp', '∟ ' + esc(t('ctx_simplify')), t('ctx_simplify_tip')) : '') + (man ? btn('auto', '↺<i class="lb"> ' + esc(t('ctx_reroute')) + '</i>', t('ctx_reroute_tip')) : '') + btn('plot', '📈 ' + esc(t('ctx_plot')), t('ctx_plot')) + del;
    }
    // nothing is selected and something was copied: where to paste it, which has no other way with a finger
    else if (offer && !A.demo) h = `<span class="cpd">${esc(t('ctx_copied', offer))}</span><button data-ctx="paste" title="${esc(t('ctx_paste_tip'))}">${BQ.subui.ico('paste')} ${esc(t('ctx_paste'))}</button>` + btn('nopaste', BQ.X, t('und_close'));
    if (el.innerHTML !== h) el.innerHTML = h;
    el.classList.toggle('on', !!h);
  }
  /** The block that follows the pointer while one is being placed: { b, g } */
  function ghostBlock() {
    const pl = S().place, b = Object.assign(BQ.blocks.create(pl.type, pl.preset), { id: 'ghost', x: 0, y: 0, rot: pl.rot, flip: pl.flip });
    let g = D.geom(b);
    b.x = snap(ptr.x - g.w / 2); b.y = snap(ptr.y - g.h / 2);
    g = D.geom(b);
    return { b, g };
  }

  // ---------------------------------------------------------------------------------------------------
  // Editing
  // ---------------------------------------------------------------------------------------------------
  const firstFree = (b) => { const n = BQ.blocks.nin(b), m = S().model; for (let i = 0; i < n; i++) if (!m.wires.some((w) => w.to[0] === b.id && w.to[1] === i)) return i; return -1; };
  function finishConnect(from, to, via) {
    const A = app();
    if (from[0] === to[0] && BQ.blocks.DEFS[A.block(to[0]).type].fam !== 'cont') { A.toast(t('conn_self')); return; }
    A.edit(t('act_connect'), () => { const w = A.connect(from, to); if (via && via.length) w.via = via.slice(); S().connect = null; });
  }
  /** A click (or the end of a drag) on something while a connection is being made. */
  function connectTo(hit) {
    const A = app(), s = S(), c = s.connect;
    if (c.from) {
      if (hit.in) return finishConnect(c.from, hit.in, c.via), true;
      if (hit.b && hit.b !== c.from[0]) {
        const b = A.block(hit.b);
        let i = firstFree(b);
        if (i < 0 && b.type === 'sum') { A.checkpoint(t('act_connect')); i = A.sumAddInput(b, A.block(c.from[0])); const w = A.connect(c.from, [b.id, i]); if (c.via.length) w.via = c.via.slice(); s.connect = null; A.changed({ hard: true }); return true; }
        if (i < 0 && BQ.blocks.nin(b) === 1) i = 0;
        if (i >= 0) return finishConnect(c.from, [b.id, i], c.via), true;
        A.toast(t('conn_full'));
        return true;
      }
    } else if (c.to) {
      if (hit.out) return finishConnect(hit.out, c.to), true;
      if (hit.b && BQ.blocks.nout(A.block(hit.b)) >= 1) return finishConnect([hit.b, 0], c.to), true;
      if (hit.w) { const w = s.model.wires.find((x) => x.id === hit.w); return finishConnect(w.from, c.to), true; }
    }
    return false;
  }
  /** A turn of the wire being drawn, where the pointer is (two values: along, then across). */
  function addTurn(p) {
    const s = S(), c = s.connect, Sp = G.get(c.from[0]).outs[c.from[1]], q = Sp.dy !== 0 ? [snap(p.y), snap(p.x)] : [snap(p.x), snap(p.y)];
    if (c.via.length % 2 === 0) c.via.push(q[0], q[1]); else c.via.push(q[1], q[0]);
    if (c.via.length > 16) c.via.length = 16;
  }
  /** The turns of a new wire that leaves wire w at point p: the same way up to there, then its own. */
  // (its plain route: what the user or the app shaped, before it is taken around the blocks)
  const routeOf = (w) => { const gs = G.get(w.from[0]), gt = G.get(w.to[0]), box = (g) => [g.x, g.y, g.x + g.w, g.y + g.h]; return D.wirePath(gs.outs[w.from[1]], gt.ins[w.to[1]], box(gs), box(gt), w); };
  const segLen = (raw, j) => Math.hypot(raw[j + 1][0] - raw[j][0], raw[j + 1][1] - raw[j][1]);
  /** The turns of a route: the points where two segments that both have a length meet at a right angle. */
  function corners(raw) {
    const out = [];
    for (let i = 1; i < raw.length - 1; i++) if (segLen(raw, i - 1) > 0.5 && segLen(raw, i) > 0.5 && (Math.abs(raw[i - 1][0] - raw[i][0]) < 0.5) !== (Math.abs(raw[i][0] - raw[i + 1][0]) < 0.5)) out.push({ i, x: raw[i][0], y: raw[i][1] });
    return out;
  }
  /** Turns that no longer turn anything are taken out: a segment brought back to zero length leaves the two
   *  segments around it in line, and the two values that made it go. `w.via` must be a list. */
  function tidyVia(w) {
    for (let guard = 0; guard < 24; guard++) {
      const r = routeOf(w), raw = r.raw, n = r.via.length;
      let j = 1; while (j <= n && j < raw.length - 1 && segLen(raw, j) > 0.5) j++;
      if (j > n || j >= raw.length - 1) { w.via = r.via.slice(); return; }
      const via = r.via.slice();
      if (n === 1) { w.via = []; return; }
      via.splice(j <= n - 1 ? j - 1 : j - 2, 2);
      w.via = via;
    }
  }
  /** Take hold of segment j of the route r of w (w.via = the turns of r). A segment between two turns is moved
   *  by its own value. The first and the last one stand on their port and cannot move: pulling one makes a
   *  step, two turns more, a short stub staying on the port. Returns which value of w.via moves the segment. */
  function grabSeg(w, r, j, n) {
    const raw = r.raw, m = raw.length - 1, a = raw[j], b = raw[j + 1], vert = Math.abs(a[0] - b[0]) < 0.5, len = segLen(raw, j), stub = Math.min(D.ST, len / 2);
    if (j >= 1 && j <= n) return j - 1;
    const cur = vert ? a[0] : a[1], dir = Math.sign(vert ? b[1] - a[1] : b[0] - a[0]) || 1;
    if (j === 0) {
      w.via.unshift((vert ? a[1] : a[0]) + dir * stub, cur);
      if (m === 1) w.via.push((vert ? b[1] : b[0]) - dir * stub);   // one straight segment: its two ends each keep a stub
      return 1;
    }
    w.via.push(cur, (vert ? b[1] : b[0]) - dir * stub);
    return w.via.length - 2;
  }
  /** Fewer turns for a wire shaped by hand. The shortest segment between two turns is taken out (the two
   *  segments around it become one, standing where the longer one stood), again and again, as long as the wire
   *  does not come to cross a block that it went around: a step made on purpose to pass a block stays, the
   *  steps left by trial and error go. Returns the list of turns (the same one when nothing can go). */
  function simplerVia(w) {
    const hits = (r) => {
      let n = 0;
      for (const [id, g] of G) {
        const own = id === w.from[0] || id === w.to[0], d = own ? 3 : 0, x1 = g.x + d, y1 = g.y + d, x2 = g.x + g.w - d, y2 = g.y + g.h - d;
        for (let j = 0; j < r.raw.length - 1; j++) { const a = r.raw[j], b = r.raw[j + 1]; if (Math.max(a[0], b[0]) >= x1 && Math.min(a[0], b[0]) <= x2 && Math.max(a[1], b[1]) >= y1 && Math.min(a[1], b[1]) <= y2) n++; }
      }
      return n;
    };
    let r = routeOf(w), cost = hits(r);
    for (let guard = 0; guard < 40; guard++) {
      const n = r.via.length, raw = r.raw, cand = [];
      for (let j = 1; j <= n && j < raw.length - 1; j++) cand.push({ j, len: segLen(raw, j) });
      cand.sort((p, q) => p.len - q.len);
      let better = null;
      for (const { j } of cand) {
        const v = r.via.slice();
        if (n === 1) v.length = 0;
        else if (j === 1) v.splice(0, 2);
        else if (j === n) v.splice(n - 2, 2);
        else if (segLen(raw, j - 1) >= segLen(raw, j + 1)) v.splice(j - 1, 2); else v.splice(j - 2, 2);
        const r2 = routeOf(Object.assign({}, w, { via: v }));
        if (r2.via.length >= n) continue;                 // (the two ends ask for that turn: nothing gained)
        const c2 = hits(r2);
        if (c2 <= cost) { better = r2; cost = c2; break; }
      }
      if (!better) break;
      r = better;
    }
    return r.via.slice();
  }
  ed.simplerVia = simplerVia;
  function branchVia(w, p) {
    const r = R.get(w.id), sg = r && D.segAt(r.raw, p.x, p.y);
    if (!sg) return [];
    const f = (q) => (r.T ? [q[1], q[0]] : q), via = [];
    for (let i = 1; i <= sg.j; i++) { const c = f(r.raw[i]); via.push(i % 2 === 1 ? c[0] : c[1]); }
    const q = f([snap(p.x), snap(p.y)]);
    via.push(sg.j % 2 === 0 ? q[0] : q[1]);
    return via;
  }
  /** Wires that touch the blocks `ids` go back to the automatic route (the block was turned). */
  const autoWires = (ids) => { for (const w of S().model.wires) if (ids.has(w.from[0]) || ids.has(w.to[0])) delete w.via; };
  function turnSel(flip) {
    const A = app(), s = S();
    if (s.place) { if (flip) s.place.flip = !s.place.flip; else s.place.rot = (s.place.rot + 1) % 4; ed.render(); return; }
    const bs = s.sel.filter((x) => x.b).map((x) => A.block(x.b));
    if (!bs.length) return;
    A.edit(t(flip ? 'ctx_flip' : 'ctx_rot'), () => {
      for (const b of bs) {
        const g0 = D.geom(b), cx = b.x + g0.w / 2, cy = b.y + g0.h / 2;
        if (flip) b.flip = !b.flip; else b.rot = ((b.rot || 0) + 1) % 4;
        const g1 = D.geom(b);
        b.x = snap(cx - g1.w / 2); b.y = snap(cy - g1.h / 2);
      }
      autoWires(new Set(bs.map((b) => b.id)));
    });
  }
  function placeAt(p, keep) {
    const A = app(), s = S();
    ptr = p;
    const gb = ghostBlock(), pl = s.place;
    A.checkpoint(t('act_add'));
    const b = A.addBlock(pl.type, pl.preset, gb.b.x, gb.b.y);
    b.rot = pl.rot; b.flip = pl.flip;
    s.sel = [{ b: b.id }]; A.toSel();
    if (!keep) s.place = null;
    A.renderPalette();
    A.changed({ hard: true });
    if (b.type === 'env' && !keep) BQ.envwin.open(b.id);          // (a special source is set in its window)
  }
  const hitOf = (el) => {
    if (!el || !el.closest) return {};
    let q;
    if ((q = el.closest('[data-sign]'))) { const [b, i] = q.dataset.sign.split(':'); return { sign: [b, +i] }; }
    if ((q = el.closest('[data-sumport]'))) { const [b, i] = q.dataset.sumport.split(':'); return { sumport: [b, +i] }; }
    if ((q = el.closest('[data-out]'))) { const [b, k] = q.dataset.out.split(':'); return { out: [b, +k] }; }
    if ((q = el.closest('[data-in]'))) { const [b, i] = q.dataset.in.split(':'); return { in: [b, +i] }; }
    if ((q = el.closest('[data-b]'))) return { b: q.dataset.b };
    if ((q = el.closest('[data-w]'))) return { w: q.dataset.w, wu: q.dataset.wu };
    return {};
  };
  function deleteSel() {
    const A = app(), s = S();
    if (!s.sel.length) return;
    A.edit(t('ctx_del'), (m) => {
      const ws = new Set(s.sel.filter((x) => x.w).map((x) => x.w));
      m.wires = m.wires.filter((w) => !ws.has(w.id));
      A.removeBlocks(s.sel.filter((x) => x.b).map((x) => x.b));
      const ns = new Set(s.sel.filter((x) => x.n).map((x) => x.n));
      m.notes = m.notes.filter((n) => !ns.has(n.id));
      s.sel = [];
    }, null, { hard: true });
  }
  // --- clipboard: blocks, the wires between them and the parameter lines they use
  function clipOf(ids) {
    const A = app(), m = S().model, set = new Set(ids), pm = A.run ? A.run.pm : BQ.params.build(m.params);
    const blocks = m.blocks.filter((b) => set.has(b.id)), lines = [], seen = new Set();
    const need = (name) => { if (seen.has(name)) return; seen.add(name); const L = pm.defs.get(name); if (!L) return; for (const d of L.deps || []) need(d); lines.push(L.raw); };
    for (const b of blocks) for (const k in b.p) if (typeof b.p[k] === 'string') { try { for (const n of BQ.expr.idsOf(BQ.expr.parse(b.p[k]))) if (!(k === 'rv' && n === BQ.blocks.ownName(b))) need(n); } catch (e) { for (const mm of b.p[k].matchAll(new RegExp('[' + BQ.expr.IDC + '][' + BQ.expr.IDC + '0-9]*', 'g'))) need(mm[0]); } }
    return { from: BQ.subui.from(blocks), bq: 'clip', blocks: JSON.parse(JSON.stringify(blocks)), wires: JSON.parse(JSON.stringify(m.wires.filter((w) => set.has(w.from[0]) && set.has(w.to[0])))), lines };
  }
  // (what the bar under the diagram offers to paste, in words; where the background was touched last)
  let offer = '', tap = null;
  const here = () => app().tabIdx + '|' + S().path.join('/');
  /** at: where it goes (its middle); else dx beside where it was copied */
  function pasteClip(c, dx, at) {
    const A = app(), s = S();
    if (!c || c.bq !== 'clip' || !c.blocks.length || !BQ.subui.canPaste(c)) return;
    A.edit(t('act_paste'), (m) => {
      c = BQ.subui.landing(c);
      let dy = dx;
      if (at) {
        const gs = c.blocks.map((b) => D.geom(b)), mid = (a, z) => (Math.min(...gs.map(a)) + Math.max(...gs.map(z))) / 2;
        dx = snap(at.x - mid((g) => g.x, (g) => g.x + g.w)); dy = snap(at.y - mid((g) => g.y, (g) => g.y + g.h));
        if (dx !== dy) for (const w of c.wires) delete w.via;
      }
      const map = new Map(), used = new Set(m.blocks.map((b) => b.name));
      for (const b of c.blocks) {
        const nb = JSON.parse(JSON.stringify(b));
        nb.id = A.newId(); map.set(b.id, nb.id); nb.x += dx; nb.y += dy;
        if (nb.name) { let n = nb.name, i = 2; if (nb.type === 'sub') n = BQ.sub.uniq(n, used); else { const base = nb.name.replace(/\d+$/, ''); while (used.has(n)) n = base + (i++); } nb.name = n; used.add(n); if (nb.type === 'integ') nb.p.rv = BQ.blocks.ownRename(nb.p.rv, BQ.blocks.ownName(b), BQ.blocks.ownName(nb)); }
        m.blocks.push(nb);
      }
      for (const w of c.wires) m.wires.push(Object.assign({ id: A.newId('w'), from: [map.get(w.from[0]), w.from[1]], to: [map.get(w.to[0]), w.to[1]] }, Array.isArray(w.via) ? { via: w.via.map((v) => v + dx) } : {}));
      const pm = BQ.params.build(m.params);
      let kept = 0;
      for (const raw of c.lines || []) {
        const L = BQ.params.analyzeLine(raw, 0);
        if (L.kind !== 'assign') continue;
        if (!pm.defs.has(L.name)) m.params = m.params.replace(/\s*$/, '') + (m.params.trim() ? '\n' : '') + raw;
        else if (pm.defs.get(L.name).raw.replace(/\s+/g, '') !== raw.replace(/\s+/g, '')) kept++;
      }
      if (kept) A.toast(t('paste_kept', kept));
      s.sel = [...map.values()].map((id) => ({ b: id }));
      BQ.subui.pasted(c, map);
    }, null, { hard: true });
  }
  async function copySel(cut) {
    const s = S(), ids = s.sel.filter((x) => x.b).map((x) => x.b);
    if (!ids.length) return;
    clip = clipOf(ids);
    offer = ids.length === 1 ? BQ.panel.blockLabel(app().block(ids[0])) : t('ctx_multi', ids.length);
    try { await navigator.clipboard.writeText(JSON.stringify(clip)); } catch (e) { /* kept in memory */ }
    if (cut) deleteSel(); else app().toast(t(matchMedia('(pointer: coarse)').matches ? 'copied_touch' : 'copied_keys'));
    renderCtx();
  }
  async function paste(at) {
    let c = clip;
    try { const txt = await navigator.clipboard.readText(); const j = JSON.parse(txt); if (j && j.bq === 'clip') c = j; } catch (e) { /* not ours, or no permission */ }
    offer = '';
    pasteClip(c, 30, at);
    renderCtx();
  }
  ed.key = (e, mod, k) => {
    const A = app(), s = S();
    if (e.key === 'Delete' || e.key === 'Backspace') { deleteSel(); return true; }
    if (mod && k === 'c') { copySel(false); return true; }
    if (mod && e.shiftKey && k === 'x') { offSel(); return true; }
    if (mod && k === 'x') { copySel(true); return true; }
    if (mod && k === 'v') { paste(); return true; }
    if (mod && k === 'd' && A.selNote()) { BQ.notes.dup(A.selNote().id); return true; }
    if (mod && k === 'd') { pasteClip(clipOf(s.sel.filter((x) => x.b).map((x) => x.b)), 30); return true; }
    if (mod && k === 'a') { s.sel = s.model.blocks.map((b) => ({ b: b.id })); A.refresh(); return true; }
    if (!mod && k === 'r' && (s.place || s.sel.some((x) => x.b))) { turnSel(false); return true; }
    if (!mod && k === 'f' && e.shiftKey && (s.place || s.sel.some((x) => x.b))) { turnSel(true); return true; }
    if (/^Arrow/.test(e.key) && s.sel.some((x) => x.b || x.n)) {
      const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
      A.edit(t('act_move'), (m) => { for (const x of s.sel) { const b = x.b ? A.block(x.b) : x.n ? m.notes.find((n) => n.id === x.n) : null; if (b) { b.x += d[0]; b.y += d[1]; } } }, 'arrows');
      return true;
    }
    return false;
  };
  /** What is selected, switched off: not computed, drawn in grey; or on again, when all of it is off */
  const offSel = ed.offSel = () => {
    const bl = S().sel.map((x) => x.b && app().block(x.b)).filter(Boolean), on = bl.every((b) => b.off);
    if (bl.length) app().edit(t(on ? 'ctx_on' : 'ctx_off'), () => { for (const b of bl) if (on) delete b.off; else b.off = true; }, null, { hard: true });
  };
  /** The space bar held: the view follows the pointer, no button pressed (on a touchpad, one finger, in every direction —
   *  Windows holds a movement of two fingers to the direction it began with). Let go without moving: the whole diagram. */
  let hand = null;
  ed.hand = (on) => {
    if (on) { if (!hand && !gest) { hand = { p: null, moved: false }; svg.classList.add('hand'); } return; }
    const h = hand; hand = null; svg.classList.remove('hand');
    return !!h && !h.moved;
  };
  /** Stop placing a block or drawing a wire. */
  ed.cancel = () => { const s = S(); if (!s.place && !s.connect) return false; s.place = null; s.connect = null; app().renderPalette(); app().refresh(); return true; };
  function ctxAction(act) {
    const A = app(), s = S();
    if (act === 'cancel') ed.cancel();
    else if (act === 'copy') copySel(false);
    else if (act === 'off') offSel();
    else if (act === 'paste') { const r = svg.getBoundingClientRect(); paste(tap && tap.k === here() ? tap : ed.toWorld(r.left + r.width / 2, r.top + r.height / 2)); }
    else if (act === 'nopaste') { offer = ''; renderCtx(); }
    else if (act === 'del') deleteSel();
    else if (act === 'set' && s.sel[0].n) A.openNote(s.sel[0].n, !A.phone());
    else if (act === 'set') A.openBlock(s.sel[0].b);
    else if (act === 'dup' && A.selNote()) BQ.notes.dup(A.selNote().id);
    else if (act === 'dup') pasteClip(clipOf(s.sel.filter((x) => x.b).map((x) => x.b)), 30);
    else if (act === 'flip') turnSel(true);
    else if (act === 'rot') turnSel(false);
    else if (act === 'auto') A.edit(t('ctx_reroute'), () => { delete A.selWire().via; });
    else if (act === 'simp') A.edit(t('ctx_simplify'), () => { const w = A.selWire(); w.via = simplerVia(w); });
    else if (act === 'plot') BQ.plots.addSignal(A.gkey(A.selWire().from), true);
  }

  // ---------------------------------------------------------------------------------------------------
  // Pointer
  // ---------------------------------------------------------------------------------------------------
  const under = (e) => hitOf(document.elementFromPoint(e.clientX, e.clientY));
  function onDown(e) {
    if (e.target.closest('.ctx, .zoomb, .stat')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {                                    // two fingers: zoom and move
      const [a, b] = [...pointers.values()];
      gest = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y), k0: V.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: V.x, vy: V.y };
      return;
    }
    const hit = hitOf(e.target), p = ed.toWorld(e.clientX, e.clientY);
    ptr = p;
    gest = { mode: null, hit, x0: e.clientX, y0: e.clientY, p0: p, touch: e.pointerType === 'touch', btn: e.button, shift: e.shiftKey, id: e.pointerId };
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
    if (e.button === 1 || e.button === 2) { gest.mode = 'pan'; gest.vx = V.x; gest.vy = V.y; e.preventDefault(); }
    /* A finger held still on the background, then dragged, draws the selection rectangle — what a mouse does by
       click and drag (asked by Franco for his touch-screen computer, 23/12/2026). A finger dragged at once moves
       the view, as before. A ring under the finger says that the rectangle is armed. */
    const S0 = S(), g = gest, bg = !hit.b && !hit.w && !hit.out && !hit.in && !hit.sumport && !hit.sign;
    if (g.touch && bg && !S0.place && !S0.connect) {
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        if (gest !== g || g.mode || pointers.size !== 1) return;
        g.mode = 'rub'; g.held = true; g.rub = { x0: g.p0.x, y0: g.p0.y, x1: g.p0.x, y1: g.p0.y };
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) { /* not allowed */ }
        ed.render();
      }, HOLD_MS);
    }
  }
  const HOLD_MS = 380;
  let holdTimer = 0;
  function startMode() {
    const A = app(), s = S(), g = gest, h = g.hit;
    const pan = () => { g.mode = 'pan'; g.vx = V.x; g.vy = V.y; };
    if (s.place) return pan();
    if (s.connect && s.connect.from && !h.out) { g.mode = 'draw'; return; }           // the wire goes on from its last turn
    if (h.out) { g.mode = 'draw'; s.connect = { from: h.out, via: [] }; }
    else if (h.in) { g.mode = 'draw'; s.connect = { to: h.in }; }
    else if (h.sumport) { g.mode = 'sumport'; A.checkpoint(t('act_port')); }
    else if (h.b && !h.sign) {
      if (!s.sel.some((x) => x.b === h.b)) s.sel = g.shift ? s.sel.concat([{ b: h.b }]) : [{ b: h.b }];
      g.mode = 'move'; A.checkpoint(t('act_move'));
      const ids = new Set(s.sel.filter((x) => x.b).map((x) => x.b));
      g.start = [...ids].map((id) => { const b = A.block(id); return { b, x: b.x, y: b.y }; });
      // (a wire between two of the blocks that move keeps its shape: its turns move with them)
      g.wires = s.model.wires.filter((w) => Array.isArray(w.via) && ids.has(w.from[0]) && ids.has(w.to[0])).map((w) => ({ w, via: w.via.slice(), T: !!(R.get(w.id) && R.get(w.id).T) }));
    } else if (h.w) {
      const w = s.model.wires.find((x) => x.id === h.w), r = R.get(h.w);
      if (s.sel.some((x) => x.w === h.w)) {
        // a selected wire: the turn under the pointer is moved (its two segments), or else the segment under it
        if (!r) return pan();
        A.checkpoint(t('act_wire'));
        w.via = r.via.slice(); tidyVia(w);
        const r2 = routeOf(w), raw = r2.raw, n = r2.via.length, near = (g.touch ? 16 : 9) / V.k;
        w.via = r2.via.slice();
        let c = null; for (const q of corners(raw)) { const d = Math.hypot(q.x - g.p0.x, q.y - g.p0.y); if (d <= near && (!c || d < c.d)) c = { i: q.i, d }; }
        const sg = c ? null : D.segAt(raw, g.p0.x, g.p0.y);
        if (!c && !sg) return pan();
        const js = c ? [c.i, c.i - 1] : [sg.j];                    // (the later segment first: a step added at the end moves no index)
        g.parts = [];
        for (const j of js) {
          const vertical = Math.abs(raw[j][0] - raw[j + 1][0]) < 0.5, before = w.via.length, k = grabSeg(w, r2, j, n);
          if (j === 0 && w.via.length > before) for (const q of g.parts) q.k += 2;   // a step added at the start moves the others by two
          g.parts.push({ k, vertical });
        }
        g.mode = 'seg'; g.w = w;
      } else { g.mode = 'draw'; s.sel = []; s.connect = { from: w.from.slice(), via: branchVia(w, g.p0) }; }     // any other wire: a branch leaves from here
    } else if (g.touch) pan();
    else { g.mode = 'rub'; g.rub = { x0: g.p0.x, y0: g.p0.y, x1: g.p0.x, y1: g.p0.y }; }
  }
  function hover() { if (hoverRaf) return; hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; ed.render(); }); }
  function onMove(e) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = S(), g = gest;
    last = { x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' };
    if (!g) {
      // the mouse without a button: the block being placed, or the wire being drawn, follows it
      if (e.pointerType === 'mouse' && (s.place || s.connect)) { ptr = ed.toWorld(e.clientX, e.clientY); over = s.connect ? hitOf(e.target) : {}; hover(); edgeWatch(); }
      return;
    }
    if (g.mode === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, r = svg.getBoundingClientRect();
      const k = Math.min(3, Math.max(0.25, g.k0 * d / g.d0));
      V.x = (cx - r.left) - ((g.cx - r.left) - g.vx) * k / g.k0; V.y = (cy - r.top) - ((g.cy - r.top) - g.vy) * k / g.k0; V.k = k;
      applyView();
      return;
    }
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.mode) { if (Math.hypot(dx, dy) < (g.touch ? 9 : 4)) return; startMode(); }
    if (g.mode === 'pan') { ptr = ed.toWorld(e.clientX, e.clientY); V.x = g.vx + dx; V.y = g.vy + dy; applyView(); return; }
    track(e.clientX, e.clientY);
    edgeWatch();
  }
  /* What is being dragged follows the pointer, given where it is on the screen. Everything is counted in the
     coordinates of the diagram, so that it stays right when the view moves under a still pointer (edgeTick). */
  function track(cx, cy) {
    const A = app(), s = S(), g = gest, e = { clientX: cx, clientY: cy };
    const p = ed.toWorld(cx, cy);
    ptr = p;
    if (!g) { over = s.connect ? under(e) : {}; hover(); return; }
    if (g.mode === 'move') {
      const mx = snap(p.x - g.p0.x), my = snap(p.y - g.p0.y);
      for (const q of g.start) { q.b.x = q.x + mx; q.b.y = q.y + my; }
      for (const q of g.wires) q.w.via = q.via.map((v, i) => v + ((i % 2 === 0) !== q.T ? mx : my));
      ed.render();
      return;
    }
    if (g.mode === 'rub') { g.rub.x1 = p.x; g.rub.y1 = p.y; ed.render(); return; }
    if (g.mode === 'draw') { over = under(e); ed.render(); return; }
    if (g.mode === 'seg') {
      // magnetic: the grid, and (for one segment) the lines of the two ports
      const w = g.w, gs = G.get(w.from[0]).outs[w.from[1]], gt = G.get(w.to[0]).ins[w.to[1]];
      g.guide = null;
      for (const q of g.parts) {
        const raw = q.vertical ? p.x : p.y, cands = q.vertical ? [gs.x + gs.dx * D.ST, gt.x + gt.dx * D.ST, gs.x, gt.x] : [gs.y + gs.dy * D.ST, gt.y + gt.dy * D.ST, gs.y, gt.y];
        let v = snap(raw);
        if (g.parts.length === 1) for (const c of cands) if (Math.abs(raw - c) < 6) { v = c; g.guide = { o: q.vertical ? 'v' : 'h', v: c }; }
        w.via[q.k] = v;
      }
      ed.render();
      return;
    }
    if (g.mode === 'sumport') {
      const [bid, i] = g.hit.sumport, b = A.block(bid);
      const a = D.baseAngle(b, Math.round(Math.atan2((b.y + 20) - p.y, p.x - (b.x + 20)) * 180 / Math.PI / 45) * 45);
      const pos = D.sumPos(b);
      if (a !== 0 && a !== pos[i] && !pos.some((x, k) => k !== i && x === a)) { pos[i] = a; b.pos = pos; if (navigator.vibrate) navigator.vibrate(8); ed.render(); }
    }
  }
  /* A drag that reaches an edge of the canvas moves the view that way, so that a wire can be taken to a block
     that is out of sight (asked by Franco, 23/12/2026) — as a text scrolls when a selection reaches its edge.
     For a wire being drawn, a block or a segment being moved, the selection rectangle, and for the wire or the
     block that follows the mouse without a button. The nearer the edge, the faster; nothing before the pointer
     has stayed there a moment, so that crossing the edge on the way to the palette does not move anything. */
  const EDGE = 36, EDGE_WAIT = 180, EDGE_SPEED = 900;   // px from the edge; ms before it starts; px per second at the edge itself
  let last = null, edgeRaf = 0, edgeSince = 0, edgeAt = 0;
  function edgeVel() {
    const g = gest, s = S();
    if (!last || !(g ? ['draw', 'move', 'rub', 'seg'].includes(g.mode) : last.mouse && (s.place || s.connect))) return null;
    const r = svg.getBoundingClientRect(), f = (d) => Math.max(0, Math.min(1, (EDGE - d) / EDGE));
    const vx = f(last.x - r.left) - f(r.right - last.x), vy = f(last.y - r.top) - f(r.bottom - last.y);
    return vx || vy ? { vx, vy } : null;
  }
  function edgeTick(now) {
    edgeRaf = 0;
    const v = edgeVel();
    if (!v) { edgeSince = 0; return; }
    if (!edgeSince) { edgeSince = now; edgeAt = now; }
    const dt = Math.min(50, now - edgeAt); edgeAt = now;
    if (now - edgeSince >= EDGE_WAIT) {
      V.x += v.vx * EDGE_SPEED * dt / 1000; V.y += v.vy * EDGE_SPEED * dt / 1000;
      applyView();
      track(last.x, last.y);
    }
    edgeRaf = requestAnimationFrame(edgeTick);
  }
  function edgeWatch() { if (!edgeRaf && edgeVel()) edgeRaf = requestAnimationFrame(edgeTick); }
  function onUp(e) {
    pointers.delete(e.pointerId);
    const A = app(), s = S(), g = gest;
    if (!g) return;
    if (g.mode === 'pinch') { if (pointers.size === 0) gest = null; return; }
    gest = null;
    const p = ed.toWorld(e.clientX, e.clientY);
    ptr = p;
    if (!g.mode) return click(g, e, p);
    if (g.mode === 'seg') tidyVia(g.w);   // a step pulled back onto its line is no step any more
    if (g.mode === 'move' || g.mode === 'seg' || g.mode === 'sumport') { A.changed(); return; }
    if (g.mode === 'rub') {
      const x1 = Math.min(g.rub.x0, g.rub.x1), x2 = Math.max(g.rub.x0, g.rub.x1), y1 = Math.min(g.rub.y0, g.rub.y1), y2 = Math.max(g.rub.y0, g.rub.y1);
      s.sel = s.model.blocks.filter((b) => { const q = G.get(b.id); return q.x < x2 && q.x + q.w > x1 && q.y < y2 && q.y + q.h > y1; }).map((b) => ({ b: b.id }));
      A.refresh();
      return;
    }
    if (g.mode === 'draw') {
      over = {};
      if (!s.connect) { ed.render(); return; }
      if (connectTo(under(e))) return;
      // let go on the way: a turn there, and the wire goes on (a tap on an input ends it)
      if (s.connect.from) addTurn(p); else s.connect = null;
      A.refresh();
      return;
    }
    ed.render();
  }
  function click(g, e, p) {
    const A = app(), s = S(), h = g.hit;
    if (g.btn === 2) { ed.cancel(); return; }
    if (s.place) { placeAt(p, !g.touch && g.shift); return; }
    if (h.sign && !s.connect) {
      A.edit(t('act_sign'), () => { const b = A.block(h.sign[0]), a = b.p.signs.split(''); a[h.sign[1]] = a[h.sign[1]] === '-' ? '+' : '-'; b.p.signs = a.join(''); if (b.autoNeg) delete b.autoNeg[h.sign[1]]; });
      return;
    }
    if (s.connect) {
      if (connectTo(h.sign ? { in: h.sign } : h)) return;
      if (s.connect.from && h.out) s.connect = { from: h.out, via: [] };
      else if (s.connect.from && !h.b) addTurn(p);
      else if (!s.connect.from) s.connect = null;
      A.refresh();
      return;
    }
    if (h.out) { s.connect = { from: h.out, via: [] }; s.sel = []; A.refresh(); return; }
    if (h.in) { s.connect = { to: h.in }; s.sel = []; A.refresh(); return; }
    if (h.sumport) return;
    if (h.b) {
      if (g.shift) { const k = s.sel.findIndex((x) => x.b === h.b); if (k >= 0) s.sel.splice(k, 1); else s.sel.push({ b: h.b }); A.refresh(); }
      else {
        // a second click on the same block within a moment: its properties (the panel comes back if it was put away)
        // (the instants of the touches themselves: on a slow phone the redraw after the first one delays the second)
        const now = e && e.timeStamp ? e.timeStamp : performance.now(), dbl = lastBlk && lastBlk.id === h.b && now - lastBlk.t < 420;
        lastBlk = dbl ? null : { id: h.b, t: now };
        if (dbl && A.block(h.b).type === 'sub') A.enter(h.b);
        else if (dbl) { A.openBlock(h.b, !g.touch); if (A.block(h.b).type === 'env') BQ.envwin.open(h.b); } else A.select({ b: h.b }, { keepTab: A.phone() });              // (on a phone the panel does not come up by itself)
      }
      return;
    }
    if (h.w) {
      A.select({ w: h.w }, { open: false, keepTab: true });
      if (h.wu) { const i = h.wu.lastIndexOf(':'), q = A.wireUnit([h.wu.slice(0, i), +h.wu.slice(i + 1)]); if (q) A.toast(q.why ? A.wireWhy(q) : t('wu_bare')); }
      return;
    }
    // the background: a second click or tap at the same place shows the whole diagram
    const now = Date.now();
    if (lastBg && now - lastBg.t < 380 && Math.hypot(e.clientX - lastBg.x, e.clientY - lastBg.y) < 30) { lastBg = null; ed.fit(); return; }
    lastBg = { t: now, x: e.clientX, y: e.clientY };
    tap = { x: p.x, y: p.y, k: here() };
    if (s.sel.length) A.select(null);
  }
  ed.init = () => {
    svg = document.getElementById('diag'); world = document.getElementById('world');
    lw = document.getElementById('lw'); lb = document.getElementById('lb'); lo = document.getElementById('lo');
    applyView();
    svg.addEventListener('pointerdown', onDown);
    ed.down = onDown;                                             // (a press that a Text block hands over: the view moves)
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); if (gest && gest.mode && gest.mode !== 'pan' && gest.mode !== 'pinch') { gest = null; app().changed(); } else gest = null; });
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !gest) { last = null; if (S().place) { ptr = null; ed.render(); } } });
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    svg.addEventListener('dblclick', (e) => e.preventDefault());
    document.addEventListener('pointermove', (e) => {
      if (!hand || gest || e.pointerType !== 'mouse') return;
      if (hand.p) { const dx = e.clientX - hand.p.x, dy = e.clientY - hand.p.y; if (hand.moved || Math.hypot(dx, dy) > 3) { hand.moved = true; V.x += dx; V.y += dy; hand.p = { x: e.clientX, y: e.clientY }; applyView(); } } else hand.p = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('blur', () => ed.hand(false));
    let wheelG = null;
    svg.addEventListener('wheel', ed.wheel = (e) => {
      e.preventDefault();
      // As in the circuit simulator: a mouse wheel zooms about the pointer; on a touchpad two fingers move the
      // view and a pinch (it arrives as Ctrl + wheel, in small steps) zooms. A touchpad gesture keeps its kind
      // until a pause; each notch of a mouse wheel is decided on its own.
      let dx = e.deltaX, dy = e.deltaY;
      if (e.deltaMode === 1) { dx *= 16; dy *= 16; } else if (e.deltaMode === 2) { dx *= 400; dy *= 400; }
      const pinch = e.ctrlKey || e.metaKey, now = performance.now(), going = wheelG && now - wheelG.t <= 250 && wheelG.kind === 'pan';
      // (two fingers that are moving the view go on moving it: a quick stretch straight up or down is not a mouse wheel)
      const mouse = !going && (e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY)));
      if (!wheelG || now - wheelG.t > 250 || mouse) wheelG = { kind: pinch || mouse ? 'zoom' : 'pan' };
      wheelG.t = now;
      if (pinch) wheelG.kind = 'zoom';
      if (wheelG.kind === 'pan') { V.x -= dx; V.y -= dy; applyView(); return; }
      if (dy) ed.zoom(Math.exp(-Math.max(-240, Math.min(240, dy)) * (pinch ? 0.01 : 0.0018)), e.clientX, e.clientY);
    }, { passive: false });
    document.getElementById('ctx').addEventListener('click', (e) => { const b = e.target.closest('[data-ctx]'); if (b) ctxAction(b.dataset.ctx); });
  };
})(window);
