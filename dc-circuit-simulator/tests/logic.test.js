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

console.log(fails ? fails + ' of ' + count + ' failed' : 'all ' + count + ' logic checks passed');
process.exit(fails ? 1 : 0);
