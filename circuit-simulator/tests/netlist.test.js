// Schematic -> netlist checks.  Run: node tests/netlist.test.js
'use strict';
globalThis.DCS = {};
DCS.comp = require('../js/components.js');
const N = require('../js/netlist.js');
const S = require('../js/solver.js');
let fails = 0, count = 0;
const ok = (name, c) => { count++; if (!c) { fails++; console.log('FAIL', name); } };
const comp = (id, type, x, y, rot, props) => ({ id, type, x, y, rot: rot || 0, flip: false, name: id, props: Object.assign(DCS.comp.defaults(type), props || {}) });

// divider: V1 vertical at (0,0) (+ at top, (0,-2)), R1 horizontal from (2,-4) to (6,-4), R2 vertical (8,0)
const circuit = {
  comps: [
    comp('V1', 'vsource', 0, 0, 1, { V: 10 }),
    comp('R1', 'resistor', 4, -4, 0, { R: 1000 }),
    comp('R2', 'resistor', 8, 0, 1, { R: 1000 }),
    comp('G', 'ground', 0, 4, 0)
  ],
  wires: [
    { id: 'w1', x1: 0, y1: -2, x2: 0, y2: -4 }, { id: 'w2', x1: 0, y1: -4, x2: 2, y2: -4 },
    { id: 'w3', x1: 6, y1: -4, x2: 8, y2: -4 }, { id: 'w4', x1: 8, y1: -4, x2: 8, y2: -2 },
    { id: 'w5', x1: 8, y1: 2, x2: 8, y2: 4 }, { id: 'w6', x1: 0, y1: 4, x2: 8, y2: 4 },
    { id: 'w7', x1: 0, y1: 2, x2: 0, y2: 4 }
  ]
};
const net = N.build(circuit);
ok('node count', net.ckt.nodeCount === 3);
const r = S.solve(net.ckt);
ok('solve', r.ok);
ok('v R2', Math.abs(r.el.R2.v - 5) < 1e-9);
ok('ground node', net.compNodes.get('V1')[1] === 0);
const wc = N.wireCurrents(net, r, S);
const w6 = wc.get('w6');
ok('wire current w6', w6 && Math.abs(Math.abs(w6[0].i) - 5e-3) < 1e-9);
// T junction: a wire end lying in the middle of another wire connects; a crossing does not
const c2 = {
  comps: [comp('V1', 'vsource', 0, 0, 1, { V: 1 }), comp('G', 'ground', 0, 2, 0), comp('R1', 'resistor', 4, 4, 1, { R: 1 }), comp('G2', 'ground', 4, 6, 0)],
  wires: [{ id: 'a', x1: 0, y1: -2, x2: 8, y2: -2 }, { id: 'b', x1: 4, y1: -2, x2: 4, y2: 2 }, { id: 'c', x1: 2, y1: -4, x2: 2, y2: 0 }]
};
const n2 = N.build(c2);
const r2 = S.solve(n2.ckt);
ok('T junction current', r2.ok && Math.abs(r2.el.R1.i - 1) < 1e-9);
ok('crossing not connected', n2.wireNode.get('c') !== n2.wireNode.get('a'));
ok('junction dot', n2.junctions.some(([x, y]) => x === 4 && y === -2));
// a varying source: each instant solved as DC, V = V0 + Vp·sin(2π f t)
{
  const C = DCS.comp, v1 = circuit.comps[0];
  Object.assign(v1.props, { V: 10, wave: 'sine', amp: 4, f: 50 });
  C.wave.t = 1 / 50 / 4;   // a quarter period: the peak
  const rs = S.solve(N.build(circuit).ckt);
  ok('sine source at its peak', rs.ok && Math.abs(rs.el.R2.v - 7) < 1e-9);
  C.wave.t = 0;
  ok('sine source at t = 0', Math.abs(S.solve(N.build(circuit).ckt).el.R2.v - 5) < 1e-9);
  // a triangle: the same peak at a quarter period, back to the middle at half a period
  v1.props.wave = 'tri';
  ok('triangle at its peak', Math.abs(C.srcValue(v1, 1 / 200) - 14) < 1e-9 && Math.abs(C.srcValue(v1, 1 / 100) - 10) < 1e-9 && Math.abs(C.srcValue(v1, 3 / 200) - 6) < 1e-9);
  // a circuit saved by an older version: no frequency, one of three speeds (period 20, 8 or 3 s)
  v1.props.wave = 'sine'; delete v1.props.f; v1.props.speed = 'normal';
  ok('older circuit: period 8 s', Math.abs(C.wavePeriod(v1) - 8) < 1e-12 && Math.abs(C.srcValue(v1, 2) - 14) < 1e-9);
  delete v1.props.speed; v1.props.f = 50;
  // the netlist of a varying source: its value at any instant, its period, where it bends
  const el = N.build(circuit).ckt.elements.find(e => e.id === 'V1');
  ok('source in time', typeof el.at === 'function' && Math.abs(el.at(1 / 200) - 14) < 1e-9 && Math.abs(el.T - 0.02) < 1e-12 && el.edges === null);
  v1.props.wave = 'square'; v1.props.duty = 25;
  const e2 = N.build(circuit).ckt.elements.find(e => e.id === 'V1');
  ok('square wave edges', e2.edges.length === 2 && e2.edges[0] === 0 && e2.edges[1] === 0.25);
  // a sawtooth: from the lowest at the start of each period, in a straight line to the highest at its end
  v1.props.wave = 'saw'; v1.props.amp = 4;
  ok('sawtooth values', Math.abs(C.srcValue(v1, 0) - 6) < 1e-9 && Math.abs(C.srcValue(v1, 1 / 100) - 10) < 1e-9 && Math.abs(C.srcValue(v1, 0.02 * (1 - 1e-9)) - 14) < 1e-6 && Math.abs(C.srcValue(v1, 0.02) - 6) < 1e-6 && Math.abs(C.srcValue(v1, 0.025) - 8) < 1e-9);
  const e3 = N.build(circuit).ckt.elements.find(e => e.id === 'V1');
  ok('sawtooth: one edge, at the start of the period', C.waving(v1) && e3.edges.length === 1 && e3.edges[0] === 0 && Math.abs(e3.T - 0.02) < 1e-12 && Math.abs(e3.at(1 / 100) - 10) < 1e-9);
  ok('sawtooth written on the source', C.TYPES.vsource.valueText(v1, (v, u) => v + ' ' + u).split('\n')[0] === '10 V ± 4 V');
  v1.props.wave = 'dc';
  ok('constant source: no time', !N.build(circuit).ckt.elements.find(e => e.id === 'V1').at);
}
// capacitor and inductor: their elements, and in DC an open circuit and a short circuit
{
  const c3 = {
    comps: [comp('V1', 'vsource', 0, 0, 1, { V: 10 }), comp('R1', 'resistor', 4, -4, 0, { R: 1000 }), comp('C1', 'capacitor', 8, 0, 1, { C: 1e-6, V0: 2 }), comp('L1', 'inductor', 12, 0, 1, { L: 0.1, I0: 0.5 }), comp('G', 'ground', 0, 4, 0)],
    wires: [{ id: 'w1', x1: 0, y1: -2, x2: 0, y2: -4 }, { id: 'w2', x1: 0, y1: -4, x2: 2, y2: -4 }, { id: 'w3', x1: 6, y1: -4, x2: 12, y2: -4 }, { id: 'w4', x1: 8, y1: -4, x2: 8, y2: -2 }, { id: 'w5', x1: 12, y1: -4, x2: 12, y2: -2 },
      { id: 'w6', x1: 0, y1: 2, x2: 0, y2: 4 }, { id: 'w7', x1: 0, y1: 4, x2: 12, y2: 4 }, { id: 'w8', x1: 8, y1: 2, x2: 8, y2: 4 }, { id: 'w9', x1: 12, y1: 2, x2: 12, y2: 4 }]
  };
  const n3 = N.build(c3), ec = n3.ckt.elements.find(e => e.id === 'C1'), el = n3.ckt.elements.find(e => e.id === 'L1');
  ok('capacitor element', ec.type === 'C' && ec.C === 1e-6 && Math.abs(ec.v0) === 2);
  ok('inductor element', el.type === 'L' && el.L === 0.1 && Math.abs(el.i0) === 0.5);
  // + of the capacitor on its upper terminal (as a resistor): v0 has the sign of the solver's direction
  const up = DCS.comp.refs(c3.comps[2]).refV;
  ok('initial voltage: sign', ec.v0 === (up ? -2 : 2));
  const r3 = S.solve(n3.ckt);
  ok('DC: inductor a short circuit', r3.ok && Math.abs(r3.el.R1.i) > 9.99e-3 && Math.abs(r3.el.C1.v) < 1e-9 && Math.abs(Math.abs(r3.el.L1.i) - 0.01) < 1e-9);
}
// changeover switch (SPDT): by hand, the blade is a wire from the common terminal to one contact and the element
// left is a voltmeter that reads V_AB = V(A) − V(B) across the open contact; worked by a clock, two contacts
// that the engine closes and opens in turn
{
  const mk = (props) => ({
    comps: [comp('V1', 'vsource', 0, 0, 1, { V: 10 }), comp('S1', 'spdt', 4, -4, 0, props), comp('R1', 'resistor', 10, -5, 0, { R: 1000 }), comp('R2', 'resistor', 10, -3, 0, { R: 2000 }), comp('G', 'ground', 0, 4, 0)],
    wires: [{ id: 'w1', x1: 0, y1: -2, x2: 0, y2: -4 }, { id: 'w2', x1: 0, y1: -4, x2: 2, y2: -4 }, { id: 'w3', x1: 6, y1: -5, x2: 8, y2: -5 }, { id: 'w4', x1: 6, y1: -3, x2: 8, y2: -3 },
      { id: 'w5', x1: 12, y1: -5, x2: 14, y2: -5 }, { id: 'w6', x1: 12, y1: -3, x2: 14, y2: -3 }, { id: 'w7', x1: 14, y1: -5, x2: 14, y2: 4 }, { id: 'w8', x1: 0, y1: 2, x2: 0, y2: 4 }, { id: 'w9', x1: 0, y1: 4, x2: 14, y2: 4 }]
  });
  const na = N.build(mk({ pos: 'a' })), ra = S.solve(na.ckt);
  ok('spdt on A: nodes', na.ckt.nodeCount === 3 && na.compNodes.get('S1')[0] === na.compNodes.get('S1')[1]);
  ok('spdt on A: solved', ra.ok && Math.abs(Math.abs(ra.el.R1.i) - 0.01) < 1e-9 && Math.abs(ra.el.R2.i) < 1e-12);
  ok('spdt on A: V_AB', Math.abs(ra.el.S1.v - 10) < 1e-9);
  const wa = N.wireCurrents(na, ra, S).sw.get('S1');
  ok('spdt on A: blade current', wa && Math.abs(Math.abs(wa.i) - 0.01) < 1e-9);
  const nb = N.build(mk({ pos: 'b' })), rb = S.solve(nb.ckt);
  ok('spdt on B: solved', rb.ok && Math.abs(Math.abs(rb.el.R2.i) - 0.005) < 1e-9 && Math.abs(rb.el.R1.i) < 1e-12 && nb.compNodes.get('S1')[0] === nb.compNodes.get('S1')[2]);
  ok('spdt on B: V_AB', Math.abs(rb.el.S1.v + 10) < 1e-9);
  // by a clock (100 Hz, on A a quarter of the period)
  const nc = N.build(mk({ drive: 'clk', f: 100, duty: 25 })), ea = nc.ckt.elements.find(e => e.id === 'S1#a'), eb = nc.ckt.elements.find(e => e.id === 'S1#b');
  ok('clocked spdt: two contacts', ea && eb && ea.sw && eb.sw && nc.ckt.nodeCount === 4 && !nc.ckt.elements.some(e => e.id === 'S1'));
  ok('clocked spdt: in time', ea && eb && ea.at(0.001) === 1 && eb.at(0.001) === 0 && ea.at(0.005) === 0 && eb.at(0.005) === 1 && Math.abs(ea.T - 0.01) < 1e-12 && ea.edges[0] === 0 && ea.edges[1] === 0.25);
  ok('clocked spdt: closed is a short, open is open', ea && eb && ea.type === 'AM' && eb.type === 'VM');
  const rc = S.solve(nc.ckt);
  ok('clocked spdt: solved', rc.ok && Math.abs(Math.abs(rc.el.R1.i) - 0.01) < 1e-9 && Math.abs(Math.abs(rc.el['S1#a'].i) - 0.01) < 1e-9 && Math.abs(rc.el['S1#b'].v - 10) < 1e-9);
  ok('clocked spdt is not a hand switch', DCS.comp.clocked(mk({ drive: 'clk' }).comps[1]) && !DCS.comp.toggles(mk({ drive: 'clk' }).comps[1]) && DCS.comp.toggles(mk({}).comps[1]));
}
// a toggle switch worked by a clock: one contact, closed during the duty cycle
{
  const c5 = {
    comps: [comp('V1', 'vsource', 0, 0, 1, { V: 10 }), comp('S1', 'switch', 4, -4, 0, { drive: 'clk', f: 1000, duty: 40 }), comp('R1', 'resistor', 8, 0, 1, { R: 100 }), comp('G', 'ground', 0, 4, 0)],
    wires: [{ id: 'w1', x1: 0, y1: -2, x2: 0, y2: -4 }, { id: 'w2', x1: 0, y1: -4, x2: 2, y2: -4 }, { id: 'w3', x1: 6, y1: -4, x2: 8, y2: -4 }, { id: 'w4', x1: 8, y1: -4, x2: 8, y2: -2 }, { id: 'w5', x1: 8, y1: 2, x2: 8, y2: 4 }, { id: 'w6', x1: 0, y1: 2, x2: 0, y2: 4 }, { id: 'w7', x1: 0, y1: 4, x2: 8, y2: 4 }]
  };
  const n5 = N.build(c5), e5 = n5.ckt.elements.find(e => e.id === 'S1');
  ok('clocked switch: element', e5 && e5.sw && e5.at(0.0003) === 1 && e5.at(0.0005) === 0 && Math.abs(e5.T - 1e-3) < 1e-15 && e5.edges[1] === 0.4);
  ok('clocked switch: its nodes stay apart', n5.compNodes.get('S1')[0] !== n5.compNodes.get('S1')[1]);
  const r5 = S.solve(n5.ckt);
  ok('clocked switch: closed at t = 0', r5.ok && Math.abs(Math.abs(r5.el.R1.i) - 0.1) < 1e-9);
  ok('clocked switch: state in time', DCS.comp.isClosed(c5.comps[1], 0.0003) && !DCS.comp.isClosed(c5.comps[1], 0.0005) && DCS.comp.varying(c5.comps[1]));
  // the sequence turned over (it starts the period open): open during the duty cycle, closed for the rest,
  // the complement of the other
  c5.comps[1].props.start = 'off';
  const e6 = N.build(c5).ckt.elements.find(e => e.id === 'S1');
  ok('clocked switch starting open', e6.type === 'VM' && e6.at(0.0003) === 0 && e6.at(0.0005) === 1 && e6.edges[1] === 0.4 && !DCS.comp.isClosed(c5.comps[1], 0.0003) && DCS.comp.isClosed(c5.comps[1], 0.0005));
  const sp = comp('S2', 'spdt', 0, 0, 0, { drive: 'clk', f: 1000, duty: 40, start: 'off' });
  ok('clocked spdt starting on B', DCS.comp.spdtPos(sp, 0.0003) === 1 && DCS.comp.spdtPos(sp, 0.0005) === 0 && DCS.comp.clkInv(sp));
}

// switches that follow the clock of another one: an H-bridge where only S1 has a clock
{
  const T = require('../js/transient.js');
  const hb = {
    comps: [
      comp('Vdc', 'vsource', 0, 8, 1, { V: 12 }),
      comp('S1', 'switch', 8, 4, 1, { drive: 'clk', f: 1000, duty: 75 }), comp('S3', 'switch', 8, 12, 1, { drive: 'sync', link: 'S1', rel: 'inv' }),
      comp('S2', 'switch', 22, 4, 1, { drive: 'sync', link: 'S1', rel: 'inv' }), comp('S4', 'switch', 22, 12, 1, { drive: 'sync', link: 'S1', rel: 'same' }),
      comp('R1', 'resistor', 13, 8, 0, { R: 10 }), comp('L1', 'inductor', 17, 8, 0, { L: 0.01 }), comp('G', 'ground', 4, 15, 0)
    ],
    wires: [[0, 6, 0, 2], [0, 2, 22, 2], [0, 10, 0, 15], [0, 15, 22, 15], [22, 15, 22, 14], [8, 14, 8, 15], [8, 6, 8, 10], [22, 6, 22, 10], [8, 8, 11, 8], [19, 8, 22, 8]]
      .map(([x1, y1, x2, y2], k) => ({ id: 'h' + k, x1, y1, x2, y2 }))
  };
  const nh = N.build(hb), el = (id) => nh.ckt.elements.find(e => e.id === id);
  const [s1, s2, s3, s4] = ['S1', 'S2', 'S3', 'S4'].map(el);
  ok('follower: takes the period and the edges of its leading switch', [s2, s3, s4].every(e => e && e.sw && Math.abs(e.T - 1e-3) < 1e-15 && e.edges[1] === 0.75));
  ok('follower: the same way, the opposite way', [0.0002, 0.0009].every(t => s4.at(t) === s1.at(t) && s2.at(t) === 1 - s1.at(t) && s3.at(t) === 1 - s1.at(t)));
  ok('follower: shown as such', DCS.comp.follows(hb.comps[2]) && DCS.comp.clocked(hb.comps[2]) && !DCS.comp.ownClock(hb.comps[2]) && DCS.comp.leaderOf(hb.comps[2], hb) === hb.comps[1]);
  // the average current of the load in steady state: (2D − 1)·V/R
  const r = T.steadyParts(nh.ckt, 1e-3, { table: true, hmax: 5e-6, until: Date.now() + 5000 });
  let q = 0;
  for (let k = 1; k < r.table.length; k++) q += 0.5 * (r.table[k].res.el.L1.i + r.table[k - 1].res.el.L1.i) * (r.table[k].t - r.table[k - 1].t);
  ok('H-bridge: average current (2D − 1)·V/R', r.ok && Math.abs(Math.abs(q / 1e-3) - 0.6) < 0.01);
  // changing the leading switch moves the followers
  hb.comps[1].props.duty = 50; hb.comps[1].props.f = 2000;
  const s2b = N.build(hb).ckt.elements.find(e => e.id === 'S2');
  ok('follower: follows a change of its leading switch', Math.abs(s2b.T - 5e-4) < 1e-15 && s2b.edges[1] === 0.5);
  // without its leading switch (none chosen, or a name that no switch worked by its own clock bears): it does not move
  hb.comps[2].props.link = 'S9';
  const s3b = N.build(hb).ckt.elements.find(e => e.id === 'S3');
  ok('follower without a leading switch: open, no edge', s3b.at(0.0001) === 0 && s3b.at(0.0004) === 0 && s3b.edges.length === 0);
  hb.comps[1].props.drive = 'man';
  ok('follower of a switch by hand: lost', DCS.comp.syncLinks(hb).length === 3);
}
// switches worked by a voltage: elements SW reading their sensor, the threshold halfway between its two levels
{
  globalThis.window = globalThis;
  require('../js/examples.js');
  const ex = DCS.examples.get('spwm');
  const by = (n) => ex.comps.find(c => c.name === n);
  let nt = N.build(ex);
  const sw = nt.ckt.elements.filter(e => e.type === 'SW');
  ok('spwm: four switches worked by a voltage', sw.length === 4 && sw.every(e => e.vth === 0));
  ok('spwm: S2 and S3 close on a low voltage', sw.filter(e => e.inv).map(e => ex.comps.find(c => c.id === e.id).name).sort().join() === 'S2,S3');
  ok('spwm: the sensor of the comparator', sw.every(e => e.cn[0] === nt.compNodes.get(by('U1').id)[2] && e.cn[1] === 0));
  const th = DCS.comp.vthOf.get(by('S1').id);
  ok('spwm: levels ±15 V found', th && th.found && th.lo === -15 && th.hi === 15);
  // (rails 0 and 5 V: threshold 2.5 V; set by hand: that one; no sensor: not found, 0 V)
  Object.assign(by('U1').props, { Vpos: 5, Vneg: 0 });
  nt = N.build(ex);
  ok('spwm: threshold between 0 and 5 V', nt.ckt.elements.filter(e => e.type === 'SW').every(e => Math.abs(e.vth - 2.5) < 1e-12));
  Object.assign(by('S1').props, { th: 'set', vth: 3 });
  nt = N.build(ex);
  ok('spwm: threshold set by hand', nt.ckt.elements.find(e => e.id === by('S1').id).vth === 3);
  by('S4').props.ctrl = 'nothing';
  nt = N.build(ex);
  ok('spwm: no sensor', !DCS.comp.vthOf.get(by('S4').id).found && nt.ckt.elements.find(e => e.id === by('S4').id).vth === 0);
  // a changeover switch worked by a voltage: two contacts that take turns
  const one = { comps: [comp('V1', 'vsource', 0, 0, 1, { V: 2 }), comp('G', 'ground', 0, 4, 0), comp('vx', 'vsense', 6, 0, 1),
    comp('S', 'spdt', 4, -8, 0, { drive: 'volt', ctrl: 'vx', th: 'set', vth: 1 })], wires: [{ id: 'w1', x1: 0, y1: -2, x2: 6, y2: -2 }, { id: 'w5', x1: 6, y1: -2, x2: 6, y2: -1 }, { id: 'w2', x1: 0, y1: 2, x2: 0, y2: 4 }, { id: 'w3', x1: 6, y1: 1, x2: 6, y2: 4 }, { id: 'w4', x1: 0, y1: 4, x2: 6, y2: 4 }] };
  one.comps[2].props = DCS.comp.defaults('vsense');
  const n1 = N.build(one), r1 = S.solve(n1.ckt);
  ok('spdt worked by a voltage: on A above the threshold', r1.ok && r1.el['S#a'].state === 'on' && r1.el['S#b'].state === 'off');
}
// the ground symbol on the wire of a source takes no current: that wire is the lead of the source (its current is read
// there, not repeated); between two junctions with a current of their own it is not; two grounds may carry a current
{
  const mk = (gs) => ({ comps: [comp('V1', 'vsource', 0, 0, 1, { V: 10 }), comp('R1', 'resistor', 10, 0, 1, { R: 1000 }), comp('R2', 'resistor', 14, 0, 1, { R: 1000 }), comp('R3', 'resistor', 20, 0, 1, { R: 500 })]
      .concat(gs.map((x, k) => comp('G' + k, 'ground', x, 4, 0))),
    wires: [{ id: 'top', x1: 0, y1: -2, x2: 20, y2: -2 }, { id: 'bot', x1: 0, y1: 2, x2: 20, y2: 2 }].concat(gs.map((x, k) => ({ id: 'g' + k, x1: x, y1: 2, x2: x, y2: 4 }))) });
  const leads = (gs) => { const nn = N.build(mk(gs)); return N.wireCurrents(nn, S.solve(nn.ckt), S).get('bot').map((p) => [p.lead ? 1 : 0, p.chain]); };
  const a = leads([0]), b = leads([4]), c = leads([4, 12]);
  ok('ground at the source: its wire is a lead', a.map((p) => p[0]).join('') === '101');
  ok('ground on the wire of the source: both sides are one branch, a lead', b.map((p) => p[0]).join('') === '1101' && b[0][1] === b[1][1]);
  ok('two grounds: the branches stay apart', c[0][1] !== c[1][1] && !c[1][0]);
}
// the wattmeter A–B of an electrotechnics sheet: are its voltage and its current those of one same part? (N.onePort)
// A star of three resistors on a three-phase source; the neutral through a switch; the wire of L2 kept or not.
{
  const mk = (neutral, l2) => ({ comps: [comp('G1', 'src3', 0, 0, 0), comp('R1', 'resistor', 18, 4, 1, { R: 50 }), comp('R2', 'resistor', 22, 4, 1, { R: 100 }), comp('R3', 'resistor', 26, 4, 1, { R: 200 }),
    comp('S1', 'switch', 12, 9, 0, { closed: neutral })],
    wires: [{ id: 'l1', x1: 3, y1: -3, x2: 18, y2: -3 }, { id: 'l1b', x1: 18, y1: -3, x2: 18, y2: 2 }].concat(l2 ? [{ id: 'l2', x1: 3, y1: -1, x2: 22, y2: -1 }, { id: 'l2b', x1: 22, y1: -1, x2: 22, y2: 2 }] : [],
      [{ id: 'l3', x1: 3, y1: 1, x2: 26, y2: 1 }, { id: 'l3b', x1: 26, y1: 1, x2: 26, y2: 2 }, { id: 's', x1: 18, y1: 6, x2: 26, y2: 6 },
        { id: 'n', x1: 3, y1: 3, x2: 3, y2: 9 }, { id: 'n2', x1: 3, y1: 9, x2: 10, y2: 9 }, { id: 'n3', x1: 14, y1: 9, x2: 18, y2: 9 }, { id: 'n4', x1: 18, y1: 9, x2: 18, y2: 6 }]) });
  // A: the wire of L1 as it leaves the source (towards the star); B: a point of L3, or of the neutral
  const port = (neutral, l2, B) => { const nn = N.build(mk(neutral, l2)); return N.onePort(nn, { x1: 3, y1: -3, x2: 18, y2: -3 }, nn.nodeOf(B[0], B[1])); };
  const L3 = [10, 1], NN = [3, 6];
  ok('A–B on two phases, the third connected: no two-terminal part', !port(false, true, L3).one && !port(true, true, L3).one);
  ok('A–B on two phases, the third taken away, no neutral: a two-terminal part', port(false, false, L3).one && !port(false, false, L3).srcFar);
  ok('A–B on two phases, the third taken away, the neutral connected: none', !port(true, false, L3).one);
  // (phase to neutral with the neutral connected: R1 alone past A, the source and the two other branches before it)
  const pn = port(true, true, NN);
  ok('A on a phase, B on the neutral that is connected: one resistor past A', pn.one && !pn.srcFar && pn.srcNear);
  // (the neutral open: the cut leaves the phase of the source alone on one side, the rest with two sources on the other)
  const po = port(false, true, NN);
  ok('A on a phase, B on the neutral left open: what lies past A holds sources', po.one && po.srcFar);
  // a single-phase loop: any wire and the other conductor cut one part off
  const loop = N.build({ comps: [comp('V1', 'acv', 0, 0, 1), comp('R1', 'resistor', 4, -4, 0, { R: 10 }), comp('L1', 'inductor', 8, 0, 1, { L: 0.03 })],
    wires: [{ id: 'a', x1: 0, y1: -2, x2: 0, y2: -4 }, { id: 'a2', x1: 0, y1: -4, x2: 2, y2: -4 }, { id: 'b', x1: 6, y1: -4, x2: 8, y2: -4 }, { id: 'b2', x1: 8, y1: -4, x2: 8, y2: -2 }, { id: 'c', x1: 8, y1: 2, x2: 8, y2: 4 }, { id: 'c2', x1: 8, y1: 4, x2: 0, y2: 4 }, { id: 'c3', x1: 0, y1: 4, x2: 0, y2: 2 }] });
  const sp = N.onePort(loop, { x1: 0, y1: -4, x2: 2, y2: -4 }, loop.nodeOf(4, 4));
  ok('single phase: the load past A, the source before it', sp.one && !sp.srcFar && sp.srcNear);
  // a three-phase block: its branches count one by one (a triangle joins the lines two by two; a star, each line
  // to its point, which is the terminal N)
  const blk = (conn, l2, nw, B) => {
    const nn = N.build({ comps: [comp('G1', 'src3', 0, 0, 0), comp('Z1', 'load3', 20, 0, 0, { conn, zt: 'R', R: 90 })],
      wires: [{ id: 'l1', x1: 3, y1: -3, x2: 17, y2: -3 }].concat(l2 ? [{ id: 'l2', x1: 3, y1: -1, x2: 17, y2: -1 }] : [], [{ id: 'l3', x1: 3, y1: 1, x2: 17, y2: 1 }], nw ? [{ id: 'n', x1: 3, y1: 3, x2: 17, y2: 3 }] : []) });
    return N.onePort(nn, { x1: 3, y1: -3, x2: 17, y2: -3 }, nn.nodeOf(B[0], B[1]));
  };
  ok('a triangle, A–B on two lines: a part only with the third line taken away', !blk('D', true, false, L3).one && blk('D', false, false, L3).one);
  ok('a star with its neutral, A on a line and B on the neutral: one branch of it', blk('Y', true, true, [10, 3]).one && !blk('Y', true, true, [10, 3]).srcFar);
  ok('a star, A–B on two lines, the third taken away: a part without the neutral, none with it', blk('Y', false, false, L3).one && !blk('Y', false, true, L3).one);
}
// a source left unconnected (its + in the air, its − on the ground where B is) is on neither side of A; and the
// part past A with its sources put out (N.passive): the circuit that gives the impedance seen from A and B
{
  // V1, R1 in series, RC to the ground, then A, R3 and R2 to the ground (B). open: the wire from V1 to R1 left out
  const mk = (open) => ({ comps: [comp('V1', 'vsource', 0, 0, 1, { V: 10 }), comp('R1', 'resistor', 4, -4, 0, { R: 1000 }), comp('RC', 'resistor', 8, 0, 1, { R: 3000 }), comp('R3', 'resistor', 14, -4, 0, { R: 1000 }),
    comp('R2', 'resistor', 18, 0, 1, { R: 1000 }), comp('G1', 'ground', 0, 6, 0), comp('G2', 'ground', 8, 6, 0), comp('G3', 'ground', 18, 6, 0)],
    wires: [{ id: 'a', x1: 0, y1: -2, x2: 0, y2: -4 }].concat(open ? [] : [{ id: 'a2', x1: 0, y1: -4, x2: 2, y2: -4 }], [{ id: 'b', x1: 6, y1: -4, x2: 8, y2: -4 }, { id: 'b2', x1: 8, y1: -4, x2: 8, y2: -2 }, { id: 'c', x1: 8, y1: -4, x2: 12, y2: -4 },
      { id: 'd', x1: 16, y1: -4, x2: 18, y2: -4 }, { id: 'd2', x1: 18, y1: -4, x2: 18, y2: -2 }, { id: 'e', x1: 0, y1: 2, x2: 0, y2: 6 }, { id: 'f', x1: 8, y1: 2, x2: 8, y2: 6 }, { id: 'g', x1: 18, y1: 2, x2: 18, y2: 6 }]) });
  const pc = { x1: 8, y1: -4, x2: 12, y2: -4 };
  const con = N.build(mk(false)), opn = N.build(mk(true)), nB = (nn) => nn.nodeOf(18, 4);
  const pcn = N.onePort(con, pc, nB(con)), pop = N.onePort(opn, pc, nB(opn));
  ok('the source connected: it is before A, nothing past A', pcn.one && !pcn.srcFar && pcn.srcNear);
  ok('the source left unconnected: on neither side of A', pop.one && !pop.srcFar && !pop.srcNear);
  // (1 A through A into the part, its sources put out: the voltage from A to B is its resistance)
  const seen = (nn, far) => { const q = N.passive(nn, pc, nB(nn), far, () => 1, 1); const r = S.solve(q.ckt); return r.ok ? { z: r.v[q.port] - r.v[q.nB], srcs: q.srcs } : null; };
  const zf = seen(con, true), zn = seen(con, false), zo = seen(opn, false);
  ok('seen past A: R3 + R2, no source there', zf && Math.abs(zf.z - 2000) < 1e-6 && zf.srcs === 0);
  ok('seen before A, the source put out (a wire): R1 in parallel with RC', zn && Math.abs(zn.z - 750) < 1e-6 && zn.srcs === 1);
  ok('seen before A, the source unconnected: RC alone (R1 leads nowhere)', zo && Math.abs(zo.z - 3000) < 1e-6 && zo.srcs === 0);
}
console.log(`${count - fails}/${count} checks passed`);
process.exit(fails ? 1 : 0);
