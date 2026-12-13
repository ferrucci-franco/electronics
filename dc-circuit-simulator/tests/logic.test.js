// Logic engine of the digital sheets.  Run: node tests/logic.test.js
'use strict';
globalThis.DCS = {};
DCS.comp = require('../js/components.js');
DCS.digital = require('../js/digital.js');
const N = require('../js/netlist.js');
const L = require('../js/logic.js');
const D = DCS.digital;
let fails = 0, count = 0;
const ok = (name, c) => { count++; if (!c) { fails++; console.log('FAIL', name); } };
let wid = 0;
const comp = (id, type, x, y, props, rot) => ({ id, type, x, y, rot: rot || 0, flip: false, name: id, props: Object.assign(DCS.comp.defaults(type), props || {}) });
const W = (...p) => { const o = []; for (let i = 0; i + 3 < p.length; i += 2) o.push({ id: 'w' + (++wid), x1: p[i], y1: p[i + 1], x2: p[i + 2], y2: p[i + 3] }); return o; };
const run = (circuit, st, env) => { const net = N.build(circuit), m = L.compile(circuit, net); const cv = L.settle(m, st || L.newState(), env || { t: 0 }); return { net, m, cv }; };
const set = (circuit, id, v) => { circuit.comps.find(c => c.id === id).props.val = v; };

// --- formats
ok('hex', D.fmt(63, 8, 'hex') === '0x3F' && D.fmt(10, 4, 'hex') === '0xA');
ok('signed', D.fmt(15, 4, 'sdec') === '−1' && D.fmt(7, 4, 'sdec') === '7');
ok('bin', D.fmt(0x3f, 8, 'bin') === '0011 1111' && D.fmt(1, 1, 'bin') === '1');
ok('parse', D.parse('0x1F', 8) === 31 && D.parse('0b101') === 5 && D.parse('-1', 4) === 15 && D.parse('zz') === null);
ok('ranges', JSON.stringify(D.ranges({ props: { ranges: '0:3, 4:7' } })) === '[[0,3],[4,7]]' && JSON.stringify(D.ranges({ props: { ranges: '7; 2-1' } })) === '[[7,7],[1,2]]');

// --- one gate, every kind
for (const [type, fn] of [['dand', (a, b) => a & b], ['dor', (a, b) => a | b], ['dnand', (a, b) => 1 - (a & b)], ['dnor', (a, b) => 1 - (a | b)], ['dxor', (a, b) => a ^ b]]) {
  const ck = { comps: [comp('A', 'din', 4, -1), comp('B', 'din', 4, 1), comp('G', type, 10, 0), comp('S', 'dout', 16, 0)], wires: W(6, -1, 8, -1).concat(W(6, 1, 8, 1), W(12, 0, 14, 0)) };
  let good = true;
  for (let k = 0; k < 4; k++) { set(ck, 'A', k >> 1); set(ck, 'B', k & 1); const r = run(ck); if (r.cv.S !== fn(k >> 1, k & 1) || r.m.issues.length) good = false; }
  ok(type, good);
  const tt = L.truthTable(ck, N.build(ck));
  ok(type + ' table', tt.rows.length === 4 && tt.rows.every((r, k) => r.outs[0] === fn(k >> 1, k & 1)) && tt.now === 3);
}
{
  const ck = { comps: [comp('A', 'din', 4, 0, { val: 5, bits: 4 }), comp('G', 'dnot', 10, 0, { bits: 4 }), comp('S', 'dout', 16, 0, { bits: 4 })], wires: W(6, 0, 8, 0).concat(W(12, 0, 14, 0)) };
  ok('not on a bus', run(ck).cv.S === 10);
  // the display is one bit wide: marked at its pin
  ck.comps[2].props.bits = 1;
  const r = run(ck);
  ok('width mismatch', r.m.issues.length === 1 && r.m.issues[0].kind === 'width' && r.m.issues[0].id === 'S' && r.m.issues[0].want === 1 && r.m.issues[0].got === 4);
}
{
  // 4 inputs, one left open
  const ck = { comps: [comp('A', 'din', 4, -2, { val: 1 }), comp('G', 'dand', 10, 0, { n: 4 }), comp('S', 'dout', 16, 0)], wires: W(6, -2, 8, -2).concat(W(12, 0, 14, 0)) };
  const r = run(ck);
  ok('open inputs', r.m.issues.filter(i => i.kind === 'open' && i.id === 'G').length === 3 && r.cv.S === 0);
  // two outputs on the same wire
  const ck2 = { comps: [comp('A', 'din', 4, 0), comp('B', 'din', 4, 4), comp('S', 'dout', 10, 0)], wires: W(6, 0, 8, 0).concat(W(6, 4, 6, 0)) };
  ok('two outputs joined', run(ck2).m.issues.some(i => i.kind === 'multi'));
}

// --- a latch made of two NOR gates: always the same state from rest, then it remembers
{
  // G1 = NOR(R, Q̄) = Q ; G2 = NOR(S, Q) = Q̄ ; joined by names
  const ck = {
    comps: [comp('R', 'din', 0, -1), comp('S', 'din', 0, 9), comp('G1', 'dnor', 10, 0), comp('G2', 'dnor', 10, 8), comp('Q', 'dout', 18, 0), comp('Qn', 'dout', 18, 8)],
    wires: W(2, -1, 8, -1).concat(W(2, 9, 8, 9), W(12, 0, 16, 0), W(12, 8, 16, 8), W(8, 1, 6, 1), W(8, 7, 6, 7)),
    nodeNames: [{ x: 14, y: 0, name: 'Q' }, { x: 6, y: 7, name: 'Q' }, { x: 14, y: 8, name: 'Qn' }, { x: 6, y: 1, name: 'Qn' }]
  };
  const st = L.newState();
  let r = run(ck, st);
  ok('latch: rest state defined', !r.m.issues.length && !r.m.osc && r.cv.Q + r.cv.Qn === 1);
  const first = r.cv.Q;
  ok('latch: same state every time', run(ck).cv.Q === first);
  set(ck, 'S', 1); r = run(ck, st); ok('latch set', r.cv.Q === 1 && r.cv.Qn === 0);
  set(ck, 'S', 0); r = run(ck, st); ok('latch holds 1', r.cv.Q === 1 && r.cv.Qn === 0);
  set(ck, 'R', 1); r = run(ck, st); ok('latch reset', r.cv.Q === 0 && r.cv.Qn === 1);
  set(ck, 'R', 0); r = run(ck, st); ok('latch holds 0', r.cv.Q === 0 && r.cv.Qn === 1);
  ok('names join the nets', r.m.nets.filter(n => n.name === 'Q').length === 1);
}
{
  // a NOT gate on itself never settles
  const ck = { comps: [comp('G', 'dnot', 10, 0), comp('S', 'dout', 16, 0)], wires: W(12, 0, 14, 0).concat(W(12, 0, 12, 3, 8, 3, 8, 0)) };
  ok('oscillation', run(ck).m.osc === true);
}

// --- splitter: split and join
{
  const ck = {
    comps: [comp('A', 'din', 0, 0, { bits: 8, val: 0xA5 }), comp('SP', 'dsplit', 5, 0, { ranges: '0:3, 4:7' }), comp('LO', 'dout', 11, 0, { bits: 4 }), comp('HI', 'dout', 11, 1, { bits: 4 })],
    wires: W(2, 0, 4, 0).concat(W(7, 0, 9, 0), W(7, 1, 9, 1))
  };
  let r = run(ck);
  ok('split', !r.m.issues.length && r.cv.LO === 5 && r.cv.HI === 10 && r.m.comps[1].mode === 'split');
  ck.comps[1].props.ranges = '0:3, 4:9';
  r = run(ck);
  ok('split out of range', r.m.issues.some(i => i.kind === 'range'));
  // join: two 4-bit numbers into 8 bits (the splitter turned round: pieces driven, bus read)
  const jn = {
    comps: [comp('LO', 'din', 0, 0, { bits: 4, val: 3 }), comp('HI', 'din', 0, 2, { bits: 4, val: 12 }), comp('SP', 'dsplit', 6, 0, { ranges: '0:3, 4:7' }, 2), comp('S', 'dout', 11, 0, { bits: 8 })],
    wires: W(2, 0, 4, 0).concat(W(2, 2, 3, 2, 3, -1, 4, -1), W(7, 0, 9, 0))
  };
  r = run(jn);
  ok('join', !r.m.issues.length && r.m.comps[2].mode === 'join' && (r.cv.S === 0xC3 || r.cv.S === 0x3C));
  // chain: join then split again
  const ch = {
    comps: [comp('A', 'din', 0, 0, { val: 1 }), comp('B', 'din', 0, 2, { val: 0 }), comp('J', 'dsplit', 6, 0, { ranges: '0, 1' }, 2), comp('SP', 'dsplit', 10, 0, { ranges: '1, 0' }), comp('S1', 'dout', 16, 0), comp('S2', 'dout', 16, 1)],
    wires: W(2, 0, 4, 0).concat(W(2, 2, 3, 2, 3, -1, 4, -1), W(7, 0, 9, 0), W(12, 0, 14, 0), W(12, 1, 14, 1))
  };
  r = run(ch);
  ok('join then split', !r.m.issues.length && r.cv.S1 + r.cv.S2 === 1);
}

// --- arithmetic and mux
{
  const ck = {
    comps: [comp('A', 'din', 0, -1, { bits: 4, val: 9 }), comp('B', 'din', 0, 1, { bits: 4, val: 8 }), comp('ADD', 'dadd', 7, 0), comp('S', 'dout', 14, -1, { bits: 4 }), comp('C', 'dout', 14, 1)],
    wires: W(2, -1, 4, -1).concat(W(2, 1, 4, 1), W(10, -1, 12, -1), W(10, 1, 12, 1))
  };
  const r = run(ck);
  ok('adder with carry', !r.m.issues.length && r.cv.S === 1 && r.cv.C === 1);
  const ng = { comps: [comp('A', 'din', 0, 0, { bits: 4, val: 3 }), comp('NEG', 'dneg', 7, 0), comp('S', 'dout', 14, 0, { bits: 4 })], wires: W(2, 0, 4, 0).concat(W(10, 0, 12, 0)) };
  ok('two\'s complement', run(ng).cv.S === 13);
  const mx = {
    comps: [comp('K0', 'dconst', 3, -3, { bits: 4, val: 1 }), comp('K1', 'dconst', 3, -1, { bits: 4, val: 2 }), comp('K2', 'dconst', 3, 1, { bits: 4, val: 4 }), comp('K3', 'dconst', 3, 3, { bits: 4, val: 8 }),
      comp('SEL', 'din', 4, 8, { bits: 2, val: 2 }), comp('M', 'dmux', 8, 0, { sel: 2, bits: 4 }), comp('S', 'dout', 14, 0, { bits: 4 })],
    wires: W(4, -3, 6, -3).concat(W(4, -1, 6, -1), W(4, 1, 6, 1), W(4, 3, 6, 3), W(6, 8, 8, 8, 8, 5), W(10, 0, 12, 0))
  };
  let good = true;
  for (let s = 0; s < 4; s++) { set(mx, 'SEL', s); const r2 = run(mx); if (r2.m.issues.length || r2.cv.S !== (1 << s)) good = false; }
  ok('mux 4:1', good);
}

// --- memory: counter, register, flip-flops
{
  const ck = {
    comps: [comp('CLK', 'dclk', 0, 6, { f: 1 }), comp('LD', 'din', 0, -1), comp('V', 'din', 0, 1, { bits: 4, val: 9 }), comp('RST', 'dbtn', 0, 9), comp('CNT', 'dcnt', 10, 0), comp('S', 'dout', 18, -1, { bits: 4 })],
    wires: W(2, -1, 6, -1).concat(W(2, 1, 6, 1), W(14, -1, 16, -1), W(2, 6, 10, 6, 10, 4), W(2, 9, 12, 9, 12, 4))
  };
  const net = N.build(ck), m = L.compile(ck, net), st = L.newState(), env = { t: 0, pressed: new Set() };
  let cv = L.settle(m, st, env);
  ok('counter starts at 0', !m.issues.length && cv.S === 0);
  ok('next edge', L.nextEdge(m, 0).t === 0.5 && L.nextEdge(m, 0).rising && L.stepTarget(m, 0) === 0.5 && L.stepTarget(m, 0.5) === 1.5);
  let seen = 0;
  cv = L.advance(m, st, env, 3.2, () => seen++);
  ok('counter counts rising edges', cv.S === 3 && seen === 6 && env.t === 3.2);
  set(ck, 'LD', 1);
  L.settle(m, st, env);
  cv = L.advance(m, st, env, L.stepTarget(m, env.t));
  ok('counter loads', cv.S === 9 && env.t === 3.5);
  set(ck, 'LD', 0);
  L.settle(m, st, env);
  for (let k = 0; k < 7; k++) cv = L.advance(m, st, env, L.stepTarget(m, env.t));
  ok('counter wraps', cv.S === 0);
  cv = L.advance(m, st, env, L.stepTarget(m, env.t));
  env.pressed.add('RST'); cv = L.settle(m, st, env);
  ok('reset at once', cv.S === 0 && cv.CNT === 0);
  cv = L.advance(m, st, env, L.stepTarget(m, env.t));
  ok('held in reset', cv.S === 0);
}
{
  // two flip-flops in a row on one clock (a switch): a shift register, both sample before the edge
  const ck = {
    comps: [comp('D', 'din', 0, -1, { val: 1 }), comp('CK', 'din', 0, 5), comp('F1', 'dff', 8, 0), comp('F2', 'dff', 16, 0), comp('Q1', 'dout', 14, -5, {}, 3), comp('Q2', 'dout', 24, -1)],
    wires: W(2, -1, 5, -1).concat(W(11, -1, 13, -1), W(19, -1, 22, -1), W(2, 5, 4, 5, 4, 1, 5, 1), W(4, 5, 12, 5, 12, 1, 13, 1))
  };
  ck.comps[4] = comp('Q1', 'dout', 12, -5); ck.wires.push(...W(12, -1, 12, -3, 9, -3, 9, -5, 10, -5));
  const st = L.newState();
  let r = run(ck, st);
  ok('flip-flops at rest', !r.m.issues.length && r.cv.Q1 === 0 && r.cv.Q2 === 0);
  set(ck, 'CK', 1); r = run(ck, st); ok('first edge', r.cv.Q1 === 1 && r.cv.Q2 === 0);
  set(ck, 'CK', 0); r = run(ck, st); ok('falling edge does nothing', r.cv.Q1 === 1 && r.cv.Q2 === 0);
  set(ck, 'CK', 1); r = run(ck, st); ok('second edge shifts', r.cv.Q1 === 1 && r.cv.Q2 === 1);
}
{
  // register with enable; a clock already high when the block appears is not an edge
  const ck = {
    comps: [comp('D', 'din', 0, -1, { bits: 4, val: 7 }), comp('EN', 'din', 0, 1, { val: 0 }), comp('CK', 'din', 0, 6, { val: 1 }), comp('R', 'dreg', 10, 0), comp('S', 'dout', 18, -1, { bits: 4 })],
    wires: W(2, -1, 6, -1).concat(W(2, 1, 6, 1), W(14, -1, 16, -1), W(2, 6, 10, 6, 10, 4))
  };
  const st = L.newState();
  let r = run(ck, st);
  ok('no edge at the start', r.cv.S === 0);
  set(ck, 'CK', 0); run(ck, st); set(ck, 'CK', 1); r = run(ck, st);
  ok('enable off: keeps', r.cv.S === 0);
  set(ck, 'EN', 1); set(ck, 'CK', 0); run(ck, st); set(ck, 'CK', 1); r = run(ck, st);
  ok('enable on: loads', r.cv.S === 7);
  // enable left unwired = always enabled, reset unwired = never
  ck.comps.splice(1, 1); ck.wires.splice(1, 1);
  set(ck, 'D', 3); set(ck, 'CK', 0); run(ck, st); set(ck, 'CK', 1); r = run(ck, st);
  ok('unwired enable', !r.m.issues.length && r.cv.S === 3);
}
{
  // D latch: transparent while EN = 1
  const ck = { comps: [comp('D', 'din', 0, -1, { val: 1 }), comp('EN', 'din', 0, 1), comp('L', 'dlatch', 8, 0), comp('Q', 'dout', 14, -1)], wires: W(2, -1, 5, -1).concat(W(2, 1, 5, 1), W(11, -1, 12, -1)) };
  const st = L.newState();
  ok('latch closed', run(ck, st).cv.Q === 0);
  set(ck, 'EN', 1); ok('latch open', run(ck, st).cv.Q === 1);
  set(ck, 'EN', 0); set(ck, 'D', 0); ok('latch keeps', run(ck, st).cv.Q === 1);
  ok('no truth table with memory', L.truthTable(ck, N.build(ck)).seq === true);
}

// --- ROM
{
  const ck = { comps: [comp('A', 'din', 0, 0, { bits: 4, val: 2 }), comp('ROM', 'drom', 8, 0, { data: [0x11, 0x22, 0x1ff, 0x44] }), comp('S', 'dout', 16, 0, { bits: 8 })], wires: W(2, 0, 4, 0).concat(W(12, 0, 14, 0)) };
  let r = run(ck);
  ok('rom', !r.m.issues.length && r.cv.S === 0xff && r.cv.ROM === 2);
  set(ck, 'A', 9); ok('rom: empty words are 0', run(ck).cv.S === 0);
}

// --- the digital examples of the app: no fault, and the minimal microcontroller runs its program
{
  globalThis.window = globalThis;
  require('../js/examples.js');
  const E = DCS.examples;
  for (const key of ['dfulladd', 'dsrlatch', 'dcounter', 'dmicro']) {
    const ck = E.get(key), r = run(ck);
    ok(key + ': no fault', ck.kind === 'digital' && !r.m.issues.length && !r.m.osc);
    if (r.m.issues.length) console.log(key, JSON.stringify(r.m.issues.map(i => [i.kind, i.id, i.name, i.at, i.want, i.got])));
  }
  const fa = E.get('dfulladd'), tt = L.truthTable(fa, N.build(fa));
  ok('full adder', tt.rows.length === 8 && tt.rows.every(r => r.outs[0] + 2 * r.outs[1] === r.ins[0] + r.ins[1] + r.ins[2]));
  const ck = E.get('dmicro'), net = N.build(ck), m = L.compile(ck, net), st = L.newState(), env = { t: 0, pressed: new Set() };
  const acc = ck.comps.find(c => c.name === 'ACC' && c.type === 'dout').id, pc = ck.comps.find(c => c.name === 'PC').id;
  let cv = L.settle(m, st, env);
  const seen = [];
  for (let k = 0; k < 22; k++) { cv = L.advance(m, st, env, L.stepTarget(m, env.t)); seen.push(cv[acc]); }
  // LDI 5; DEC until 0 (DEC, JNZ); IN (DI = 6); ADD 3; JMP itself
  ok('microcontroller program', seen.join(',') === '5,4,4,3,3,2,2,1,1,0,0,6,9,9,9,9,9,9,9,9,9,9' && cv[pc] === 5);
  if (seen.join(',') !== '5,4,4,3,3,2,2,1,1,0,0,6,9,9,9,9,9,9,9,9,9,9') console.log('ACC:', seen.join(','), 'PC', cv[pc]);
  env.pressed.add(ck.comps.find(c => c.name === 'RST').id);
  cv = L.settle(m, st, env);
  ok('microcontroller reset', cv[acc] === 0 && cv[pc] === 0);
}

// --- outputs joined on a wire that goes to a wider input: the splitter that is missing (DCS.djoin)
{
  DCS.netlist = N; DCS.logic = L;
  const J = require('../js/djoin.js');
  const T = (c) => DCS.comp.terminals(c);
  const apply = (ck, p) => ({ kind: 'digital', nodeNames: ck.nodeNames || [], comps: ck.comps.concat([Object.assign({ id: 'SPX', name: '' }, p.comp)]),
    wires: ck.wires.filter(w => !p.remove.includes(w.id)).concat(p.wires.map((s, i) => ({ id: 'nw' + i, x1: s[0], y1: s[1], x2: s[2], y2: s[3] }))) });
  const straight = (p) => p.wires.every(s => s[0] === s[2] || s[1] === s[3]);
  // two 1-bit signals drawn onto the wire of a 2-bit AND (the drawing of a student)
  const base = () => { const A = comp('A', 'din', 0, 0, { bits: 2, val: 3 }), B = comp('B', 'din', 0, 4, { val: 1 }), K1 = comp('K', 'dbtn', 0, 8), G = comp('G', 'dand', 12, 2, { bits: 2 }), Y = comp('Y', 'dout', 18, 2, { bits: 2 });
    return { kind: 'digital', comps: [A, B, K1, G, Y], wires: [].concat(W(2, 0, 10, 0, 10, 1), W(2, 4, 6, 4, 6, 3, 10, 3), W(2, 8, 6, 8, 6, 4), W(14, 2, 16, 2)) }; };
  let ck = base(), r = run(ck);
  const asDrawn = JSON.stringify(ck);
  ok('join: seen', r.m.joins.length === 1 && r.m.joins[0].w === 2 && r.m.issues.some(i => i.kind === 'multi') && r.m.issues.some(i => i.kind === 'width'));
  let p = J.plan(ck);
  ok('join: planned', !!p && p.comp.props.ranges === '0, 1' && p.order.join() === 'B,K' && straight(p));
  ok('join: the plan touches nothing', JSON.stringify(ck) === asDrawn);
  if (p) {
    const ck2 = apply(ck, p), env = { t: 0, pressed: new Set() };
    let r2 = run(ck2, null, env);
    ok('join: no fault left', !r2.m.issues.length && !r2.m.joins.length && r2.cv.Y === 1);
    env.pressed.add('K'); r2 = run(ck2, null, env);
    ok('join: the second output is bit 1', r2.cv.Y === 3);
    set(ck2, 'B', 0); ok('join: the first output is bit 0', run(ck2, null, env).cv.Y === 2);
    ok('join: nothing else touched', ck2.wires.filter(w => /^w/.test(w.id)).length === 3);
  }
  // their bits do not add up to those of the input: an error it stays
  ck = base(); ck.comps[3].props.bits = 1; ck.comps[0].props.bits = 1; ck.comps[4].props.bits = 1;
  ok('join: two outputs on a 1-bit input stay a fault', !run(ck).m.joins.length && J.plan(ck) === null);
  // fewer bits than the input has: the rest of the bus gets free pieces
  ck = base(); ck.comps[3].props.bits = 3; ck.comps[0].props.bits = 3; ck.comps[4].props.bits = 3;
  p = J.plan(ck);
  ok('join: 1 + 1 of 3 bits', run(ck).m.joins[0].rest === 1 && !!p && p.comp.props.ranges === '0, 1, 2' && p.free === 1 && !run(apply(ck, p)).m.issues.length);
  // the first wire of a bus: one 1-bit output drawn to the 2-bit input (nobody draws the second one over a fault)
  {
    const first = () => { const c = base(); c.wires = c.wires.filter(w => !(w.x1 === 2 && w.y1 === 8) && !(w.x1 === 6 && w.y1 === 8)); return c; };
    ck = first(); r = run(ck);
    ok('first wire: seen', r.m.joins.length === 1 && r.m.joins[0].outs.length === 1 && r.m.joins[0].rest === 1 && r.m.issues.length === 1 && r.m.issues[0].kind === 'width' && r.m.issues[0].net === r.m.joins[0].net);
    p = J.plan(ck);
    ok('first wire: planned', !!p && p.comp.props.ranges === '0, 1' && p.order.join() === 'B' && p.free === 1 && straight(p));
    if (p) {
      const ck2 = apply(ck, p), sp = ck2.comps.find(c => c.id === 'SPX'), t = T(sp), env = { t: 0, pressed: new Set() };
      let r2 = run(ck2, null, env);
      ok('first wire: no fault, the free piece reads 0', !r2.m.issues.length && !r2.m.joins.length && r2.cv.Y === 1);
      // then the push button, drawn to the free piece: bit 1
      ck2.wires = ck2.wires.concat(W(2, 8, 4, 8, 4, t[2][1], t[2][0], t[2][1]));
      r2 = run(ck2, null, env);
      ok('first wire: then the second', !r2.m.issues.length && !r2.m.joins.length && r2.cv.Y === 1);
      env.pressed.add('K'); ok('first wire: the second is bit 1', run(ck2, null, env).cv.Y === 3);
    }
    // a 1-bit output to a 4-bit input: four pieces; a 2-bit one: two pieces of 2 bits
    ck = first(); ck.comps[0].props.bits = 4; ck.comps[3].props.bits = 4; ck.comps[4].props.bits = 4;
    p = J.plan(ck); ok('first wire: 1 of 4 bits', !!p && p.comp.props.ranges === '0, 1, 2, 3' && p.free === 3 && !run(apply(ck, p)).m.issues.length);
    ck.comps[1].props.bits = 2;
    p = J.plan(ck); ok('first wire: 2 of 4 bits', !!p && p.comp.props.ranges === '0:1, 2:3' && p.free === 1 && !run(apply(ck, p)).m.issues.length);
    // an output wider than the input is another fault: no splitter
    ck.comps[1].props.bits = 8;
    ok('first wire: not for a wire wider than the input', !run(ck).m.joins.length && J.plan(ck) === null);
  }
  // a named wire is left alone
  ck = base(); ck.nodeNames = [{ x: 6, y: 6, name: 'S' }];
  ok('join: not on a named wire', !run(ck).m.joins.length);
  // three outputs, one of 2 bits, into a 4-bit adder input; another wire runs across the place
  {
    const A = comp('A', 'din', 0, 0, { bits: 2, val: 2 }), B = comp('B', 'din', 0, 4, { val: 1 }), Cc = comp('C', 'din', 0, 8, { val: 1 }), X = comp('X', 'din', 0, 14, { bits: 4, val: 1 }),
      S = comp('S', 'dadd', 16, 6, { bits: 4 }), Y = comp('Y', 'dout', 24, 5, { bits: 4 }), Z = comp('Z', 'dout', 8, -6, { bits: 4 });
    const s = T(S), a = T(A)[0], b = T(B)[0], c = T(Cc)[0], x = T(X)[0];
    ck = { kind: 'digital', comps: [A, B, Cc, X, S, Y, Z], wires: [].concat(W(a[0], a[1], 5, a[1], 5, s[0][1], s[0][0], s[0][1]), W(b[0], b[1], 5, b[1]), W(c[0], c[1], 5, c[1], 5, b[1], 5, s[0][1]),
      W(x[0], x[1], s[1][0] - 1, x[1], s[1][0] - 1, s[1][1], s[1][0], s[1][1]), W(s[3][0], s[3][1], T(Y)[0][0], T(Y)[0][1]), W(x[0] + 2, x[1], x[0] + 2, T(Z)[0][1], T(Z)[0][0], T(Z)[0][1])) };
    r = run(ck);
    ok('join 3: seen', r.m.joins.length === 1 && r.m.joins[0].w === 4);
    p = J.plan(ck);
    ok('join 3: planned', !!p && p.comp.props.ranges === '0:1, 2, 3' && straight(p));
    if (p) { const r2 = run(apply(ck, p)); ok('join 3: value', !r2.m.issues.length && r2.cv.Y === ((2 | 1 << 2 | 1 << 3) + 1) % 16 && r2.cv.Z === 1); if (r2.m.issues.length) console.log(JSON.stringify(r2.m.issues)); }
  }
  // the gate turned (its other input left open: it reads 0), then the bus going to two gates
  for (const rot of [1, 2, 3]) {
    const G = comp('G', 'dor', 0, 0, { bits: 2 }, rot), g = T(G),  B = comp('B', 'din', -14, 6, { val: 1 }), K1 = comp('K', 'din', 14, 12, { val: 1 }), Y = comp('Y', 'dout', g[2][0] + 6, g[2][1] + 9, { bits: 2 });
    const far = [g[1][0] + 7, g[1][1] - 9];
    ck = { kind: 'digital', comps: [G, B, K1, Y], wires: [].concat(W(T(B)[0][0], T(B)[0][1], far[0], T(B)[0][1], far[0], far[1], g[1][0], far[1], g[1][0], g[1][1]),
      W(T(K1)[0][0], T(K1)[0][1], T(K1)[0][0] + 2, T(K1)[0][1], T(K1)[0][0] + 2, far[1], far[0], far[1]), W(g[2][0], g[2][1], g[2][0], T(Y)[0][1], T(Y)[0][0], T(Y)[0][1])) };
    r = run(ck);
    p = r.m.joins.length === 1 ? J.plan(ck) : null;
    const r2 = p && run(apply(ck, p));
    ok('join: gate turned ' + rot, !!p && straight(p) && r2.m.issues.filter(i => i.kind !== 'open').length === 0 && !r2.m.joins.length && (r2.cv.Y === 3));
    if (!p || r2.cv.Y !== 3) console.log(rot, r.m.joins.length, JSON.stringify(r.m.issues), JSON.stringify(ck.comps.map(c => [c.id, T(c)])), JSON.stringify(ck.wires.map(w => [w.x1, w.y1, w.x2, w.y2])), p && JSON.stringify(r2.m.issues), p && r2.cv);
  }
  {
    ck = base();
    const G2 = comp('G2', 'dor', 12, 9, { bits: 2 }), Y2 = comp('Y2', 'dout', 18, 9, { bits: 2 }), g2 = T(G2);
    ck.comps.push(G2, Y2);
    ck.wires = ck.wires.concat(W(8, 3, 8, g2[1][1], g2[1][0], g2[1][1]), W(10, 0, 9, 0), W(9, 1, 9, g2[0][1], g2[0][0], g2[0][1]), W(9, 1, 10, 1), W(g2[2][0], g2[2][1], T(Y2)[0][0], T(Y2)[0][1]));
    r = run(ck);
    p = r.m.joins.length === 1 && r.m.joins[0].sinks.length === 2 ? J.plan(ck) : null;
    const r2 = p && run(apply(ck, p));
    ok('join: the bus goes to two inputs', !!p && straight(p) && !r2.m.issues.length && r2.cv.Y === 1 && r2.cv.Y2 === 3);
    if (p && r2.m.issues.length) console.log(JSON.stringify(r2.m.issues));
  }
  // no room in front of the input: nothing is proposed
  {
    const A = comp('A', 'din', 0, 0, { bits: 2, val: 3 }), G = comp('G', 'dand', 12, 2, { bits: 2 });
    const walls = []; for (let k = 0; k < 9; k++) walls.push(comp('N' + k, 'dnot', 6, -6 + 2 * k)); 
    const B = comp('B', 'din', 7, 6, { val: 1 }, 3), K1 = comp('K', 'din', 9, 6, { val: 1 }, 3);
    ck = { kind: 'digital', comps: [A, G, B, K1], wires: [].concat(W(2, 0, 10, 0, 10, 1), W(T(B)[0][0], T(B)[0][1], T(B)[0][0], 3, 10, 3), W(T(K1)[0][0], T(K1)[0][1], T(K1)[0][0], 3)) };
    r = run(ck);
    p = J.plan(ck);
    ok('join: tight place', r.m.joins.length === 1 && (p === null || (straight(p) && !run(apply(ck, p)).m.issues.length)));
  }
  // the examples of the app need none
  for (const key of ['dfulladd', 'dsrlatch', 'dcounter', 'dmicro']) ok(key + ': no splitter missing', !run(DCS.examples.get(key)).m.joins.length);
}

console.log(fails ? fails + ' of ' + count + ' failed' : 'all ' + count + ' logic checks passed');
process.exit(fails ? 1 : 0);
