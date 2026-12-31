/* From the drawn schematic (components + wires on a grid) to the solver netlist.
 * Wires connect at their end points and wherever an end point or a terminal lies on another wire. */
(function (root) {
  'use strict';
  const C = root.DCS ? root.DCS.comp : require('./components.js');
  const PW = (root.DCS && root.DCS.power) || require('./power.js');
  // the voltage measured across each motor (line to line), for its impedance at constant power (see blocks)
  const motorU = new Map();
  const key = (x, y) => x + ',' + y;

  function onSegment(px, py, w) {
    // strictly inside the segment (end points excluded), integer grid coordinates
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
    if ((px - w.x1) * dy - (py - w.y1) * dx !== 0) return false;
    const t = (px - w.x1) * dx + (py - w.y1) * dy;
    return t > 0 && t < dx * dx + dy * dy;
  }

  function build(circuit) {
    C.syncLinks(circuit);   // the switches that follow the clock of another one
    const P = new Map();
    const point = (x, y) => {
      const k = key(x, y);
      let p = P.get(k);
      if (!p) { p = { x, y, k, idx: P.size, ends: 0, through: 0, terms: [] }; P.set(k, p); }
      return p;
    };
    const wires = circuit.wires.filter(w => w.x1 !== w.x2 || w.y1 !== w.y2);
    for (const w of wires) { point(w.x1, w.y1).ends++; point(w.x2, w.y2).ends++; }
    const compTerms = new Map();
    for (const c of circuit.comps) {
      const ts = C.terminals(c).map(([x, y], j) => { const p = point(x, y); p.terms.push([c, j]); return p; });
      compTerms.set(c.id, ts);
    }
    const pts = Array.from(P.values());
    const parent = pts.map((_, i) => i);
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };

    // index the points by row and column for the axis-aligned wires
    const byX = new Map(), byY = new Map();
    for (const p of pts) {
      if (!byX.has(p.x)) byX.set(p.x, []);
      if (!byY.has(p.y)) byY.set(p.y, []);
      byX.get(p.x).push(p); byY.get(p.y).push(p);
    }
    const inner = new Map(); // wire id -> points strictly inside, sorted along the wire
    for (const w of wires) {
      const a = P.get(key(w.x1, w.y1)), b = P.get(key(w.x2, w.y2));
      union(a.idx, b.idx);
      let cand = w.x1 === w.x2 ? byX.get(w.x1) : w.y1 === w.y2 ? byY.get(w.y1) : pts;
      const ins = [];
      for (const p of cand) if (onSegment(p.x, p.y, w)) { ins.push(p); union(p.idx, a.idx); p.through++; }
      const len2 = (p) => (p.x - w.x1) ** 2 + (p.y - w.y1) ** 2;
      ins.sort((p, q) => len2(p) - len2(q));
      inner.set(w.id, ins);
    }

    // a closed switch is an ideal wire between its terminals (a changeover switch: between its common terminal
    // and the contact it rests on). Not the switches worked by a clock or a voltage: they are elements (see below)
    const closedSw = [], swPair = new Map();
    for (const c of circuit.comps) {
      if (C.driven(c)) continue;
      const ts = compTerms.get(c.id);
      if (C.isSwitch(c) && C.isClosed(c)) swPair.set(c.id, [ts[0], ts[1]]);
      else if (c.type === 'spdt') swPair.set(c.id, [ts[0], ts[1 + C.spdtPos(c)]]);
      else continue;
      closedSw.push(c);
      const [a, b] = swPair.get(c.id);
      union(a.idx, b.idx);
    }

    // node numbering: ground first (0), then by first appearance
    const rootNode = new Map();
    let groundRoot = null;
    for (const c of circuit.comps) if (c.type === 'ground') { const r = find(compTerms.get(c.id)[0].idx); if (groundRoot === null) groundRoot = r; else union(r, groundRoot); }
    if (groundRoot !== null) groundRoot = find(groundRoot);
    let noGround = false;
    if (groundRoot === null) {
      // no ground symbol: take the negative terminal of the first voltage source, else any terminal
      noGround = circuit.comps.some(c => c.type !== 'ground');
      const vs = circuit.comps.find(c => c.type === 'vsource' || c.type === 'acv' || c.type === 'src3');
      const any = circuit.comps.find(c => c.type !== 'ground');
      if (vs) groundRoot = find(compTerms.get(vs.id)[vs.type === 'src3' ? compTerms.get(vs.id).length - 1 : 1].idx);
      else if (any) groundRoot = find(compTerms.get(any.id)[compTerms.get(any.id).length - 1].idx);
    }
    if (groundRoot !== null) rootNode.set(groundRoot, 0);
    let nodeCount = 1;
    const nodeOfPoint = (p) => {
      const r = find(p.idx);
      if (!rootNode.has(r)) rootNode.set(r, nodeCount++);
      return rootNode.get(r);
    };
    const compNodes = new Map();
    for (const c of circuit.comps) compNodes.set(c.id, compTerms.get(c.id).map(nodeOfPoint));
    const pointNode = new Map();
    for (const p of pts) pointNode.set(p.k, nodeOfPoint(p));

    const elements = [];
    /* The blocks of the electrotechnics sheets (three-phase source and loads, loads given by their plate, the
     * capacitor bank, the motor) are made of primitive elements, ids '<id>#<k>', with internal nodes after
     * those of the drawing. blocks: id -> { br: the branches [{ n: [a, b], cur: the element whose current is that
     * of the branch (from a to b), name, src }], terms: for each terminal the [element id, its terminal] that
     * meet there, ids: every element } */
    const nPts = nodeCount, blocks = new Map();
    const newNode = () => nodeCount++;
    const fAC = circuit.ac && circuit.ac.f > 0 ? +circuit.ac.f : 50, wAC = 2 * Math.PI * fAC;
    const addBlock = (c, n) => { const b = { br: [], terms: n.map(() => []), ids: [] }; blocks.set(c.id, b); return b; };
    const touch = (b, n, node, id, k) => { n.forEach((m, j) => { if (m === node) b.terms[j].push([id, k]); }); };
    // a branch R + jX (series) from node a to node b
    const branch = (b, n, id, a, z, nb, name) => {
      const R = Math.max(0, +z.R || 0), X = +z.X || 0, els = [];
      if (R > 1e-9 || Math.abs(X) < 1e-12) els.push({ type: 'R', R: Math.max(1e-6, R) });
      if (X > 1e-12) els.push({ type: 'L', L: z.L || X / wAC, i0: 0 });
      else if (X < -1e-12) els.push({ type: 'C', C: z.C || -1 / (wAC * X), v0: 0 });
      let from = a;
      els.forEach((e, k) => {
        const to = k === els.length - 1 ? nb : newNode();
        Object.assign(e, { id: id + (els.length > 1 ? '.' + k : ''), n: [from, to] });
        elements.push(e); b.ids.push(e.id);
        if (k === 0) touch(b, n, a, e.id, 0);
        if (k === els.length - 1) touch(b, n, nb, e.id, 1);
        from = to;
      });
      b.br.push({ n: [a, nb], cur: els[0].id, name });
    };
    const LN = ['L1', 'L2', 'L3'];
    const delta = (b, n, c, zOf) => { for (let k = 0; k < 3; k++) branch(b, n, c.id + '#' + k, n[k], zOf(k), n[(k + 1) % 3], LN[k] + LN[(k + 1) % 3].slice(1)); };
    const star = (b, n, c, zOf, s) => { for (let k = 0; k < 3; k++) branch(b, n, c.id + '#' + k, n[k], zOf(k), s, LN[k]); };
    // a contact worked by a clock: a short circuit (an ammeter, for the solver) while it is closed, an open
    // circuit (a voltmeter) while it is open; at(t), T, edges: for the simulation in time, which throws it
    // (inv: the contact closed during the second part of the period)
    const clk = (c, id, n, inv) => {
      const at = (t) => (C.clkOn(c, t) !== inv ? 1 : 0);
      return { type: at() ? 'AM' : 'VM', id, n, sw: true, at, T: C.wavePeriod(c), edges: C.waveEdges(c) };
    };
    // a contact worked by a voltage: the voltage of its sensor (cn; none: 0) against a threshold (set below)
    const vsw = (c, id, n, inv) => { const s = C.vctrlOf(c, circuit); return { type: 'SW', id, n, cn: s ? compNodes.get(s.id) : [0, 0], vth: 0, inv: (c.props.when === 'lo') !== inv, vc: c.id }; };
    for (const c of circuit.comps) {
      const n = compNodes.get(c.id), pr = c.props;
      switch (c.type) {
        case 'resistor': elements.push({ type: 'R', id: c.id, n, R: pr.R }); break;
        // lamp: its hot resistance V_n² / P_n (a constant, for the cut-off / saturation exercises)
        case 'lamp':
          if (pr.lmodel === 'real') elements.push({ type: 'LMP', id: c.id, n, Vn: pr.Vn, Pn: pr.Pn });
          else elements.push({ type: 'R', id: c.id, n, R: Math.max(1e-6, pr.Vn * pr.Vn / pr.Pn) });
          break;
        // (a varying source: its value at the present instant; at(t), T, edges: for the simulation in time)
        case 'vsource': case 'isource': case 'acv': {
          const el = c.type !== 'isource' ? { type: 'V', id: c.id, n, V: C.srcValue(c) } : { type: 'I', id: c.id, n, I: C.srcValue(c) };
          if (C.waving(c)) { el.at = (t) => C.srcValue(c, t); el.T = C.wavePeriod(c); el.edges = C.waveEdges(c); }
          elements.push(el);
          break;
        }
        // capacitor, inductor: open and short in DC; v0, i0 (at t = 0) in the solver's direction (terminal 1 → 2)
        case 'capacitor': elements.push({ type: 'C', id: c.id, n, C: Math.max(1e-18, +pr.C || 0), v0: (C.refs(c).refV ? -1 : 1) * (+pr.V0 || 0) }); break;
        case 'inductor': elements.push({ type: 'L', id: c.id, n, L: Math.max(1e-15, +pr.L || 0), i0: (C.refs(c).refI ? -1 : 1) * (+pr.I0 || 0) }); break;
        case 'ammeter': case 'isense': elements.push({ type: 'AM', id: c.id, n }); break;
        case 'voltmeter': case 'vsense': elements.push({ type: 'VM', id: c.id, n }); break;
        case 'depv': case 'depi': {
          // controlled by the current of an ammeter-like sensor or by the voltage across a voltmeter-like one;
          // without a control the source is zero
          const s = C.ctrlOf(c, circuit), cur = s && C.meterKind(s) === 'A', k = s ? pr.k : 0;
          const vt = c.type === 'depv';
          // optional output saturation: the output stays between the two limits (V or A)
          const lim = pr.sat ? [Math.min(pr.smin, pr.smax), Math.max(pr.smin, pr.smax)] : undefined;
          if (cur) elements.push({ type: vt ? 'H' : 'F', id: c.id, n, ctrl: s.id, k, lim });
          else elements.push({ type: vt ? 'E' : 'G', id: c.id, n, cn: s ? compNodes.get(s.id) : [0, 0], k, lim });
          break;
        }
        // an open switch is an open circuit: a voltmeter gives the voltage across its contacts
        case 'switch': case 'button':
          if (C.clocked(c)) elements.push(clk(c, c.id, n, false));
          else if (C.vdriven(c)) elements.push(vsw(c, c.id, n, false));
          else if (!C.isClosed(c)) elements.push({ type: 'VM', id: c.id, n });
          break;
        // changeover switch: the voltage across the open contact (common → that contact); by a clock, two
        // contacts that take turns
        case 'spdt':
          if (C.clocked(c)) { elements.push(clk(c, c.id + '#a', [n[0], n[1]], false)); elements.push(clk(c, c.id + '#b', [n[0], n[2]], true)); }
          else if (C.vdriven(c)) { elements.push(vsw(c, c.id + '#a', [n[0], n[1]], false)); elements.push(vsw(c, c.id + '#b', [n[0], n[2]], true)); }
          else elements.push({ type: 'VM', id: c.id, n: C.spdtPos(c) ? [n[1], n[0]] : [n[0], n[2]] });   // V_AB = V(A) − V(B), whatever the position
          break;
        case 'pot': {
          // two resistors A–W and W–B; a tiny minimum keeps the end positions solvable
          const f = C.potFrac(c), rmin = Math.max(1e-3, pr.R * 1e-6);
          elements.push({ type: 'R', id: c.id + '#a', n: [n[0], n[2]], R: Math.max(rmin, pr.R * f) });
          elements.push({ type: 'R', id: c.id + '#b', n: [n[2], n[1]], R: Math.max(rmin, pr.R * (1 - f)) });
          break;
        }
        case 'led': {
          // exact model: emission coefficient 2 and I_S chosen so that V = Vf at 10 mA
          const N = 2, Is = 0.01 / (Math.exp(pr.Vf / (N * 0.025865)) - 1);
          elements.push({ type: 'D', id: c.id, n, model: pr.model === 'exact' ? 'exact' : 'cvd', Vf: pr.Vf, rd: pr.rd, Is, N, bv: pr.bd ? pr.Vbr : 0, rz: pr.rd });
          break;
        }
        case 'rgbled': {
          // three junctions sharing the common terminal (cathode or anode)
          const ca = pr.common === 'ca';
          ['R', 'G', 'B'].forEach((ch, k) => {
            const vf = pr['Vf' + ch], N = 2, Is = 0.01 / (Math.exp(vf / (N * 0.025865)) - 1);
            elements.push({ type: 'D', id: c.id + '#' + k, n: ca ? [n[3], n[k]] : [n[k], n[3]], model: pr.model === 'exact' ? 'exact' : 'cvd', Vf: vf, rd: 0, Is, N });
          });
          break;
        }
        case 'diode': case 'schottky':
          // reverse breakdown (avalanche) only when asked for, with the same series resistance
          elements.push({ type: 'D', id: c.id, n, model: pr.model, Vf: pr.Vf, rd: pr.rd, Is: pr.Is, N: pr.N, bv: pr.bd ? pr.Vbr : 0, rz: pr.rd }); break;
        case 'zener':
          elements.push({ type: 'D', id: c.id, n, model: pr.model, Vf: pr.Vf, rd: pr.rd, Is: pr.Is, N: pr.N, bv: pr.Vz, rz: pr.rz }); break;
        case 'opamp': elements.push({ type: 'OA', id: c.id, n, sat: !!pr.sat, Vpos: Math.max(pr.Vpos, pr.Vneg), Vneg: Math.min(pr.Vpos, pr.Vneg) }); break;
        case 'mosfet': elements.push({ type: 'M', id: c.id, n, pmos: pr.pol === 'pmos', model: pr.model === 'sq' ? 'sq' : 'sw', Vth: pr.Vth, Ron: pr.Ron, K: pr.K, lambda: pr.lambda }); break;
        case 'bjt': elements.push({ type: 'Q', id: c.id, n, pnp: pr.pol === 'pnp', model: pr.model === 'em' ? 'em' : 'simple', beta: pr.beta, Vbe: pr.Vbe, Vcesat: pr.Vcesat, Is: pr.Is, betaR: pr.betaR, VA: pr.VA }); break;
        // a three-phase source: three sources from the lines to a star point (the N terminal in Y; for Δ the
        // equivalent star, its point hidden: three ideal sources in a loop would make a singular matrix)
        case 'src3': {
          const b = addBlock(c, n), Y = pr.conn !== 'D', s = Y ? n[3] : newNode();
          const Vph = (+pr.U || 0) / Math.sqrt(3), sg = pr.seq === 'inv' ? -1 : 1, w = 2 * Math.PI * C.waveFreq(c);
          // (Δ: the phase of V₁ is that of the star equivalent, as for Y: the line voltages lead it by 30°)
          for (let k = 0; k < 3; k++) {
            const phk = ((+pr.ph || 0) - sg * 120 * k + (C.wave.cos ? 90 : 0)) * Math.PI / 180, id = c.id + '#' + k;
            const at = (t) => Math.SQRT2 * Vph * Math.sin(w * (t === undefined ? C.wave.t : t) + phk);
            elements.push({ type: 'V', id, n: [n[k], s], V: at(), at, T: 1 / C.waveFreq(c), edges: null });
            b.ids.push(id);
            touch(b, n, n[k], id, 0); touch(b, n, s, id, 1);
            b.br.push({ n: [n[k], s], cur: id, name: LN[k], src: true });
          }
          b.src = true;
          break;
        }
        case 'load3': {
          const b = addBlock(c, n), Y = pr.conn !== 'D';
          let z;
          if (pr.def === 'plate') z = PW.plateZ(+pr.Un, +pr.Pn, +pr.cos, pr.qk === 'cap', Y ? 'Y' : 'D', fAC) || { R: 1e9, X: 0 };
          else z = pr.zt === 'RL' ? { R: +pr.R, X: wAC * pr.L, L: +pr.L } : pr.zt === 'RC' ? { R: +pr.R, X: -1 / (wAC * pr.C), C: +pr.C } : { R: +pr.R, X: 0 };
          if (Y) star(b, n, c, () => z, n[3]); else delta(b, n, c, () => z);
          b.z = z;
          break;
        }
        case 'plate1': {
          const b = addBlock(c, n);
          const z = PW.plateZ(+pr.Un, +pr.Pn, +pr.cos, pr.qk === 'cap', '1', fAC) || { R: 1e9, X: 0 };
          branch(b, n, c.id + '#0', n[0], z, n[1], '');
          b.z = z;
          break;
        }
        case 'bank3': {
          const b = addBlock(c, n), Y = pr.conn === 'Y';
          const Cb = pr.mode === 'C' ? +pr.C : PW.bankC(+pr.Qc, +pr.Un, Y ? 'Y' : 'D', fAC);
          const z = Cb > 0 ? { R: 0, X: -1 / (wAC * Cb), C: Cb } : { R: 1e9, X: 0 };
          if (Y) star(b, n, c, () => z, newNode()); else delta(b, n, c, () => z);
          b.z = z; b.C = Cb;
          break;
        }
        // the motor: constant power for its mechanical load. Its branches (a triangle, or one branch in single
        // phase) are the impedance that draws P(x), Q(x) at the voltage it has across it (motorU, measured on
        // the steady state and given back until it holds: an outer iteration done by the app)
        case 'motor': {
          const b = addBlock(c, n), one = pr.phs === '1';
          const Uk = motorU.get(c.id);
          const U = Uk > 0 ? Uk : (circuit.ac ? (one ? +circuit.ac.V : +circuit.ac.U) : +pr.Un) || +pr.Un;
          const z = PW.motorZ(+pr.Pn, (+pr.eta) / 100, +pr.cosn, Math.max(0, +pr.load) / 100, +pr.Un, U, one ? '1' : 'D', fAC) || { R: 1e9, X: 0 };
          if (one) branch(b, n, c.id + '#0', n[0], z, n[1], ''); else delta(b, n, c, () => z);
          b.z = z; b.U = U;
          break;
        }
        // a load that deforms the current: a series resistance, a diode bridge, C ∥ R on its DC side (P.nlParts);
        // an incandescent lamp: a resistance
        case 'nlload': {
          const b = addBlock(c, n), q = PW.nlParts(pr.preset, +pr.Un, +pr.Pn, fAC);
          if (!q) { branch(b, n, c.id + '#0', n[0], { R: 1e12, X: 0 }, n[1], ''); break; }
          if (!q.C) { branch(b, n, c.id + '#0', n[0], { R: q.R, X: 0 }, n[1], ''); b.z = { R: q.R, X: 0 }; break; }
          const p = newNode(), hi = newNode(), lo = newNode(), id = c.id + '#';
          const D = (k, a, kk) => ({ type: 'D', id: id + 'D' + k, n: [a, kk], model: 'cvd', Vf: 0.8, rd: 0.05, Is: 1e-14, N: 1, bv: 0, rz: 0.05 });
          const els = [{ type: 'R', id: id + 'Rs', n: [n[0], p], R: q.Rs }, D(1, p, hi), D(2, n[1], hi), D(3, lo, p), D(4, lo, n[1]),
            // (the capacitor starts charged near the peak of its rated voltage, where its steady state is: the
            // search for the periodic regime starts close to it)
            { type: 'C', id: id + 'C', n: [hi, lo], C: q.C, v0: 0.9 * Math.SQRT2 * (+pr.Un || 0) }, { type: 'R', id: id + 'R', n: [hi, lo], R: q.R }];
          for (const e of els) { elements.push(e); b.ids.push(e.id); e.n.forEach((m, k) => touch(b, n, m, e.id, k)); }
          b.br.push({ n: [n[0], n[1]], cur: id + 'Rs', name: '' });
          b.nl = q;
          break;
        }
        // the power analyser: its inputs of voltage are ideal (no element; the nodes are those of its terminals);
        // its clamps read the current of the wire they sit on (no element either)
        default: break;
      }
    }

    // drawing aids: junction dots, open terminals, a label point per node
    const junctions = [], openTerms = [];
    for (const p of pts) {
      const deg = p.ends + 2 * p.through + p.terms.length;
      if (deg >= 3 && (p.ends + p.through > 0)) junctions.push([p.x, p.y]);
      if (p.terms.length === 1 && p.ends === 0 && p.through === 0) openTerms.push([p.x, p.y, p.terms[0][0].id]);
    }
    const nodes = [];
    for (let i = 0; i < nPts; i++) nodes.push({ id: i, points: [], best: null, score: -1 });
    for (const p of pts) {
      const nd = nodes[pointNode.get(p.k)];
      nd.points.push(p);
      // prefer a wire corner or junction for the label, then a terminal
      const score = (p.ends + p.through) * 2 + (p.terms.length ? 1 : 0) - (p.terms.some(t => t[0].type === 'ground') ? 10 : 0);
      if (score > nd.score || (score === nd.score && (p.y < nd.best.y || (p.y === nd.best.y && p.x < nd.best.x)))) { nd.score = score; nd.best = p; }
    }
    const wireNode = new Map();
    for (const w of wires) wireNode.set(w.id, pointNode.get(key(w.x1, w.y1)));
    // node names given by the user (a point of the node and a name), N1, N2... otherwise
    const nodeOf = (x, y) => {
      const n = pointNode.get(key(x, y));
      if (n != null) return n;
      for (const w of wires) if (onSegment(x, y, w)) return wireNode.get(w.id);
      return null;
    };
    const given = new Array(nPts).fill(null);
    for (const nn of circuit.nodeNames || []) {
      const n = nodeOf(nn.x, nn.y);
      if (n != null && n !== 0 && !given[n] && nn.name) given[n] = String(nn.name);
    }
    for (const nd of nodes) nd.name = nd.id === 0 ? '0' : (given[nd.id] || 'N' + nd.id);

    thresholds(circuit, elements);

    return {
      ckt: { nodeCount, elements }, compNodes, compTerms, pointNode, wireNode, nodes, junctions, openTerms,
      noGround, wires, inner, points: P, nodeOf, closedSw, swPair, blocks
    };
  }

  /* The threshold of the switches worked by a voltage. Set by hand (props.th 'set'), or the middle of the two
   * levels its sensor can read: the levels of the nodes held by the circuit, followed from the reference node
   * through the voltage sources (their lowest and highest value over a period), the saturating dependent
   * sources (their limits) and the outputs of the saturating op-amps (their two saturation voltages). A
   * sensor whose two levels are not found: threshold 0 V (found: false). Kept in C.vthOf for the panel. */
  function thresholds(circuit, elements) {
    const sws = elements.filter(e => e.type === 'SW');
    if (!sws.length) return;
    const L = new Map([[0, [0, 0]]]), rel = [];
    const range = (el) => {
      if (!el.at) return [el.V, el.V];
      const T = el.T || 1, ts = [];
      for (let k = 0; k < 96; k++) ts.push(T * k / 96);
      for (const f of el.edges || []) ts.push(T * (f + 1e-7), T * (f + 1 - 1e-7));
      let lo = Infinity, hi = -Infinity;
      for (const t of ts) { const v = el.at(t); if (isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      return lo <= hi ? [lo, hi] : null;
    };
    for (const el of elements) {
      if (el.type === 'V') { const r = range(el); if (r) rel.push([el.n[0], el.n[1], r]); }
      else if (el.type === 'E' && el.lim) rel.push([el.n[0], el.n[1], el.lim]);
      else if (el.type === 'OA' && el.sat && !L.has(el.n[2])) L.set(el.n[2], [el.Vneg, el.Vpos]);
    }
    for (let pass = 0; pass < 8; pass++) {
      let more = false;
      for (const [a, b, [lo, hi]] of rel) {
        if (L.has(b) && !L.has(a)) { const q = L.get(b); L.set(a, [q[0] + lo, q[1] + hi]); more = true; }
        else if (L.has(a) && !L.has(b)) { const q = L.get(a); L.set(b, [q[0] - hi, q[1] - lo]); more = true; }
      }
      if (!more) break;
    }
    const comps = new Map(circuit.comps.map(c => [c.id, c]));
    for (const e of sws) {
      const c = comps.get(e.vc), a = L.get(e.cn[0]), b = L.get(e.cn[1]);
      const lo = a && b ? a[0] - b[1] : null, hi = a && b ? a[1] - b[0] : null;
      const found = lo != null && hi - lo > 1e-9;
      e.vth = c && c.props.th === 'set' ? +c.props.vth || 0 : found ? (lo + hi) / 2 : 0;
      if (c) C.vthOf.set(c.id, { th: e.vth, lo: found ? lo : null, hi: found ? hi : null, found, set: c.props.th === 'set' });
    }
  }

  /* Current in every wire piece. Inside a node the terminal currents must spread over the wire graph:
   * where the wires form a tree, KCL alone fixes the current of every piece (exact result); a piece that
   * belongs to a loop of ideal wires carries an indeterminate circulating current, marked `loop` (the value
   * given then is the share of a resistance proportional to the length, used only by the animation).
   * The ground symbols of the reference node are joined through a hidden "earth" vertex. */
  // (only: the currents of the wires of that node alone, for a curve against time)
  /* The piece of wire a clamp of the analyser sits on, among the pieces of wireCurrents (a Map id -> pieces):
   * the one through its point along its arrow (rot), and the sign that turns the current of the piece (from
   * (x1, y1) to (x2, y2)) into the current in the direction of the arrow. null: not on a wire. */
  function clampPiece(wc, c) {
    const o = C.toWorld(c, 0, 0), e = C.toWorld(c, 1, 0), dx = e[0] - o[0], dy = e[1] - o[1];
    let best = null;
    for (const [id, pieces] of wc) pieces.forEach((p, j) => {
      const ux = p.x2 - p.x1, uy = p.y2 - p.y1;
      if (Math.abs(ux * dy - uy * dx) > 1e-9 * Math.hypot(ux, uy)) return;   // (not along the arrow)
      const cr = (o[0] - p.x1) * uy - (o[1] - p.y1) * ux, t = (o[0] - p.x1) * ux + (o[1] - p.y1) * uy, L2 = ux * ux + uy * uy;
      if (Math.abs(cr) > 1e-9 || t < 0 || t > L2) return;
      // (inside a piece rather than at its end, where two pieces meet)
      const inner = t > 0 && t < L2 ? 1 : 0;
      if (!best || inner > best.inner) best = { id, j, s: ux * dx + uy * dy > 0 ? 1 : -1, inner };
    });
    return best;
  }
  function wireCurrents(net, res, solver, only) {
    const out = new Map(); // wire id -> array of {x1, y1, x2, y2, i, loop}; i > 0 from (x1, y1) to (x2, y2)
    out.sw = new Map();    // closed switch id -> its piece (a wire from terminal 1 to terminal 2)
    if (!res || !res.ok) return out;
    const byNode = new Map();
    const closed = new Set((net.closedSw || []).map(c => c.id));
    for (const c of net.closedSw || []) {
      const [a, b] = (net.swPair && net.swPair.get(c.id)) || net.compTerms.get(c.id);
      if (only != null && net.pointNode.get(a.k) !== only) continue;
      const piece = { sw: c, x1: a.x, y1: a.y, x2: b.x, y2: b.y, i: 0, loop: false };
      out.sw.set(c.id, piece);
      const nd = net.pointNode.get(a.k);
      if (!byNode.has(nd)) byNode.set(nd, []);
      byNode.get(nd).push(piece);
    }
    for (const w of net.wires) {
      if (only != null && net.wireNode.get(w.id) !== only) continue;
      const pts = [[w.x1, w.y1]].concat(net.inner.get(w.id).map(p => [p.x, p.y]), [[w.x2, w.y2]]);
      const pieces = [];
      for (let i = 0; i + 1 < pts.length; i++) pieces.push({ w, x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1], i: 0, loop: false });
      out.set(w.id, pieces);
      const nd = net.wireNode.get(w.id);
      if (!byNode.has(nd)) byNode.set(nd, []);
      byNode.get(nd).push(...pieces);
    }
    for (const [nd, pieces] of byNode) {
      const idx = new Map();
      const vid = (k) => { if (!idx.has(k)) idx.set(k, idx.size); return idx.get(k); };
      const edges = pieces.map(s => ({ a: vid(key(s.x1, s.y1)), b: vid(key(s.x2, s.y2)), g: 1 / Math.max(1e-9, Math.hypot(s.x2 - s.x1, s.y2 - s.y1)), piece: s }));
      const inj = new Map();
      let earth = -1;
      for (const [k, v] of Array.from(idx.entries())) {
        const p = net.points.get(k);
        if (!p) continue;
        for (const [c, j] of p.terms) {
          if (closed.has(c.id)) continue;
          if (c.type === 'ground') {
            if (earth < 0) earth = vid('earth');
            edges.push({ a: v, b: earth, g: 1 });
            continue;
          }
          const r = res.el[c.id];
          if (r) inj.set(v, (inj.get(v) || 0) - r.tc[j]); // tc enters the component, so it leaves the node
        }
      }
      const n = idx.size;
      if (n < 2) continue;
      // branches: pieces joined at corners where nothing else connects carry the same current
      const deg = new Int32Array(n), hasTerm = new Uint8Array(n);
      for (const e of edges) { deg[e.a]++; deg[e.b]++; if (!e.piece) { hasTerm[e.a] = 1; hasTerm[e.b] = 1; } }
      for (const v of inj.keys()) hasTerm[v] = 1;
      for (const [k, v] of idx) { const p = net.points.get(k); if (p && p.terms.length) hasTerm[v] = 1; }
      const pe = edges.filter(e => e.piece);
      const par = pe.map((_, i) => i);
      const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
      const atV = new Map();
      pe.forEach((e, i) => { for (const v of [e.a, e.b]) { if (!atV.has(v)) atV.set(v, []); atV.get(v).push(i); } });
      for (const [v, list] of atV) if (list.length === 2 && deg[v] === 2 && !hasTerm[v]) { const a = find(list[0]), b = find(list[1]); if (a !== b) par[a] = b; }
      // what never carries a current: a wire with a free end, or that only goes to the one ground symbol there is.
      // The current on both sides of its junction is the same: one branch
      const keyOf = [];
      for (const [k, v] of idx) keyOf[v] = k;
      const oneEarth = edges.filter(e => !e.piece).length === 1;
      const termsAt = (v) => { const p = net.points.get(keyOf[v]); return p ? p.terms.filter(([c]) => !closed.has(c.id) && !(oneEarth && c.type === 'ground')) : []; };
      const dead = new Set(), live = (v) => (atV.get(v) || []).filter(i => !dead.has(i));
      const ends = [...atV.keys()].filter(v => atV.get(v).length === 1);
      while (ends.length) {
        const v = ends.pop(), l = live(v);
        if (l.length !== 1 || termsAt(v).length) continue;
        dead.add(l[0]); ends.push(pe[l[0]].a === v ? pe[l[0]].b : pe[l[0]].a);
      }
      if (dead.size || oneEarth) for (const v of atV.keys()) { const l = live(v); if (l.length === 2 && !termsAt(v).length) { const a = find(l[0]), b = find(l[1]); if (a !== b) par[a] = b; } }
      pe.forEach((e, i) => { e.piece.chain = nd + ':' + find(i); });
      // a branch that ends on the lead of a single component (nothing else there) carries that component's
      // current: it is a "lead"; a branch between two junctions carries a current that is read nowhere else
      const leadChains = new Set();
      for (const v of atV.keys()) {
        const l = live(v), terms = termsAt(v);
        if (l.length === 1 && terms.length === 1 && terms[0][0].type !== 'ground') leadChains.add(find(l[0]));
      }
      pe.forEach((e, i) => { e.piece.lead = leadChains.has(find(i)); });
      // pieces in a cycle (not a bridge of the node graph) carry an indeterminate current
      const adj = Array.from({ length: n }, () => []);
      edges.forEach((e, k) => { adj[e.a].push([e.b, k]); adj[e.b].push([e.a, k]); });
      for (let k = 0; k < edges.length; k++) {
        const e = edges[k];
        if (!e.piece) continue;
        const seen = new Uint8Array(n); seen[e.a] = 1;
        const q = [e.a];
        let found = false;
        while (q.length && !found) {
          const u = q.pop();
          for (const [v, kk] of adj[u]) { if (kk === k || seen[v]) continue; if (v === e.b) { found = true; break; } seen[v] = 1; q.push(v); }
        }
        e.piece.loop = found;
      }
      // potentials of a resistive network with the injections; the earth (or one vertex) is the reference
      const ref = earth >= 0 ? earth : 0;
      const map = new Int32Array(n).fill(-1), free = [];
      for (let v = 0; v < n; v++) if (v !== ref) { map[v] = free.length; free.push(v); }
      const m = free.length;
      const A = []; for (let i = 0; i < m; i++) A.push(new Float64Array(m));
      const b = new Float64Array(m);
      for (const e of edges) {
        const ia = map[e.a], ib = map[e.b];
        if (ia >= 0) A[ia][ia] += e.g;
        if (ib >= 0) A[ib][ib] += e.g;
        if (ia >= 0 && ib >= 0) { A[ia][ib] -= e.g; A[ib][ia] -= e.g; }
      }
      for (let i = 0; i < m; i++) { b[i] = inj.get(free[i]) || 0; A[i][i] += 1e-12; }
      const x = solver.luSolve(A, b);
      if (!x) continue;
      const pot = (v) => (map[v] >= 0 ? x[map[v]] : 0);
      for (const e of edges) if (e.piece) e.piece.i = (pot(e.a) - pot(e.b)) * e.g;
    }
    return out;
  }

  /* Is what lies past a piece of wire a two-terminal part between that wire and the node nB? The piece is cut:
   * its node falls in two, what hangs on its end (x2, y2) and what hangs on its end (x1, y1). It is one when
   * nothing joins the two sides but through nB: then all the current that goes through the piece comes back
   * through nB, and the voltage from the wire to nB with that current are the voltage and the current of one
   * same part (either side). Another way round (a second phase, a neutral) and they are not: their quotient is
   * no impedance, their product is what a wattmeter reads and not the power of a part.
   * What carries no current joins nothing: a voltmeter, an open switch, the inputs of the analyser.
   * → { one, loop, srcFar, srcNear } (loop: the piece belongs to a loop of wires, its current is not defined;
   * srcFar, srcNear: a source on the side of (x2, y2), of (x1, y1): what holds one is no impedance. A source
   * that hangs on nB alone, its other terminal in the air, is on neither side).
   * detail: also { nA, NEAR, far, near (the nodes of each side), side(e, k) (the node of the terminal k of the
   * element e once the node of A is cut in two) }, for N.passive. */
  function onePort(net, pc, nB, detail) {
    const k1 = key(pc.x1, pc.y1), k2 = key(pc.x2, pc.y2), nA = net.pointNode.get(k1);
    if (nA == null) return { one: false, loop: false };
    // the wires of the node of A without that piece: what is on the side of its end (x2, y2)
    const adj = new Map();
    const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); };
    const closed = new Set((net.closedSw || []).map(c => c.id));
    for (const c of net.closedSw || []) {
      const [a, b] = (net.swPair && net.swPair.get(c.id)) || net.compTerms.get(c.id);
      if (net.pointNode.get(key(a.x, a.y)) === nA) link(key(a.x, a.y), key(b.x, b.y));
    }
    for (const w of net.wires) {
      if (net.wireNode.get(w.id) !== nA) continue;
      const pts = [[w.x1, w.y1]].concat(net.inner.get(w.id).map(p => [p.x, p.y]), [[w.x2, w.y2]]);
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = key(pts[i][0], pts[i][1]), b = key(pts[i + 1][0], pts[i + 1][1]);
        if ((a === k1 && b === k2) || (a === k2 && b === k1)) continue;   // (the cut)
        link(a, b);
      }
    }
    const here = (net.nodes[nA] && net.nodes[nA].points) || [];
    for (const p of here) if (p.terms.some(([c]) => c.type === 'ground')) link(p.k, 'earth');
    const far = new Set([k2]), q = [k2];
    while (q.length) { const u = q.pop(); for (const v of adj.get(u) || []) if (!far.has(v)) { far.add(v); q.push(v); } }
    if (far.has(k1)) return { one: false, loop: true };
    const farTerm = new Set();   // « component id:terminal » on the far side
    for (const p of here) if (far.has(p.k)) for (const [c, j] of p.terms) if (!closed.has(c.id) && c.type !== 'ground') farTerm.add(c.id + ':' + j);
    // the elements between the nodes; the node of A is two: nA (far side) and NEAR
    const NEAR = -1, g = new Map();
    const join = (a, b) => { if (a === b) return; if (!g.has(a)) g.set(a, []); if (!g.has(b)) g.set(b, []); g.get(a).push(b); g.get(b).push(a); };
    // the side an element is on, where it touches the node of A: that of the terminal of its component there
    const sideNode = (e, k) => {
      const n = e.n[k];
      if (n !== nA) return n;
      const cid = String(e.id).split('#')[0], blk = net.blocks && net.blocks.get(cid), ns = net.compNodes.get(cid) || [];
      let js = [];
      if (blk) blk.terms.forEach((l, j) => { if (l.some(([id, kk]) => id === e.id && kk === k)) js.push(j); });
      else if (e.id === cid && ns.length === e.n.length && ns[k] === nA) js = [k];
      else ns.forEach((m, j) => { if (m === nA) js.push(j); });
      const f = js.filter(j => farTerm.has(cid + ':' + j)).length;
      return js.length && f === js.length ? nA : f ? null : NEAR;
    };
    const srcs = [];
    for (const e of net.ckt.elements) {
      if (e.type === 'VM' && !e.sw) continue;
      // (an op-amp: its output, back through the reference; a MOSFET: no current in its gate)
      const ends = e.type === 'OA' ? [sideNode(e, 2), nA === 0 ? null : 0] : (e.type === 'M' ? [1, 2] : e.n.map((_, k) => k)).map(k => sideNode(e, k));
      const raw = e.type === 'OA' ? [e.n[2], 0] : e.type === 'M' ? [e.n[1], e.n[2]] : e.n;
      for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
        if (raw[i] === raw[j]) continue;   // (both ends on one node: it carries nothing)
        // (null: the element holds to both sides of the cut at once)
        const a = ends[i], b = ends[j];
        if (a === null || b === null) { join(nA, NEAR); join(a === null ? nA : a, b === null ? nA : b); } else join(a, b);
      }
      if ('VIEGHF'.includes(e.type) || e.type === 'OA') srcs.push(ends.map(x => (x === null ? nA : x)));
    }
    const seen = new Set([nA]), st = [nA];
    while (st.length) { const u = st.pop(); for (const v of g.get(u) || []) if (v !== nB && !seen.has(v)) { seen.add(v); st.push(v); } }
    // (a source belongs to the side one of its ends is on; both its ends on nB: to none)
    const one = !seen.has(NEAR), isFar = srcs.map(en => en.some(n => n !== nB && seen.has(n)));
    // (the other side, when the cut makes two: what is reached from the near end of the piece without nB)
    const near = new Set([NEAR]);
    if (one) { const sn = [NEAR]; while (sn.length) { const u = sn.pop(); for (const v of g.get(u) || []) if (v !== nB && !near.has(v)) { near.add(v); sn.push(v); } } }
    const out = { one, loop: false, srcFar: isFar.some(x => x), srcNear: srcs.some((en, k) => !isFar[k] && en.some(n => n !== nB && (!one || near.has(n)))) };
    if (detail) Object.assign(out, { nA, NEAR, far: seen, near, side: sideNode });
    return out;
  }

  /* What lies past a piece of wire, between that wire and the node nB, alone and with its sources put out: the
   * circuit that gives the impedance seen from there (Thévenin's: a voltage source becomes a wire, a current
   * source an open circuit). far: the side of the end (x2, y2) of the piece, or that of (x1, y1). A test current
   * source « ~zt » (at(t), of period T) goes from nB to the wire: the voltage from port to nB over that current
   * is the impedance. → { ckt, port, nB, srcs (the sources put out) }, or null when A and B cut no part off. */
  function passive(net, pc, nB, far, at, T) {
    const d = onePort(net, pc, nB, true);
    if (!d.one || d.loop) return null;
    const set = far ? d.far : d.near, N2 = net.ckt.nodeCount, port = far ? d.nA : N2;
    const elements = [];
    let srcs = 0;
    for (const e of net.ckt.elements) {
      if (e.type === 'VM' && !e.sw) continue;   // (a voltmeter carries nothing)
      const n = e.n.map((_, k) => d.side(e, k));
      if (n.some(x => x === null) || !n.some(x => x !== nB && set.has(x))) continue;
      const c = Object.assign({}, e, { n: n.map(x => (x === d.NEAR ? N2 : x)) });
      if (e.type === 'V') { c.V = 0; if (e.at) { c.at = () => 0; c.edges = null; } srcs++; }
      if (e.type === 'I') { c.I = 0; if (e.at) { c.at = () => 0; c.edges = null; } srcs++; }
      elements.push(c);
    }
    if (!elements.length) return { open: true, srcs: 0 };
    elements.push({ type: 'I', id: '~zt', n: [nB, port], I: at(0), at, T, edges: null });
    return { ckt: Object.assign({}, net.ckt, { nodeCount: N2 + 1, elements }), port, nB, srcs };
  }

  const api = { build, wireCurrents, clampPiece, onePort, passive, key, motorU };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.DCS = root.DCS || {}).netlist = api;
})(typeof window !== 'undefined' ? window : globalThis);
