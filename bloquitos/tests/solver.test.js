/* What five audits of the solver found on 1 January 2027 (sections 1 to 9: the first; 10 to 15: the second; 18: the third; 19: the fourth; 20: the fifth; docs/CAHIER_BLOQUITOS.md, §11.2), and around each fault the
 * cases next to it: results that were wrong and given as good. Every expected value is exact, known without the
 * solver.  Run: node tests/solver.test.js */
'use strict';
for (const f of ['expr', 'units', 'params', 'blocks', 'eig', 'engine', 'sub', 'i18n', 'examples']) require('../js/' + f + '.js');
const BQ = globalThis.BQ, EN = BQ.engine;
BQ.lang = 'es';
let fails = 0, count = 0, id = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const near = (name, got, want, tol) => ok(name, Number.isFinite(got) && Math.abs(got - want) <= tol, { got, want });
const B = (type, p, name) => Object.assign(BQ.blocks.create(type, p), { id: 'b' + (++id), name: name || '' });
const W = (a, b, i) => ({ from: [a.id, 0], to: [b.id, i || 0] });
function run(blocks, wires, o) {
  o = Object.assign({ tEnd: 1, method: 'auto' }, o);
  const c = EN.compile({ blocks, wires, params: o.params || '', sim: { tEnd: o.tEnd, Ts: o.Ts } }, { tEnd: o.tEnd });
  if (!c.sys) return { errors: c.errors, code: c.errors[0].code };
  const r = EN.simulate(c.sys, o), sig = (b) => r.Y[c.sys.signals.find((q) => q.block === b.id && q.k === 0).idx];
  // x(b): the state of an integrator at the end, not its last sample
  return { r, sys: c.sys, sig, end: (b) => sig(b)[sig(b).length - 1], x: (b) => r.xEnd[c.sys.states.find((s) => s.block === b.id).idx], code: r.error && r.error.code, good: !r.error && !r.stopped && Math.abs(r.tEndReached - o.tEnd) < 1e-9 * o.tEnd };
}
const K = (v) => B('src', { kind: 'constante', C: String(v) }), F = (fx) => B('src', { kind: 'formule', fx }), fn = (f, n) => B('fn', { f, n: String(n || 1) });
const step = (t0, before, after) => B('src', { kind: 'echelon', t0: String(t0), before: String(before), after: String(after) });
const sine = (f, phi, off) => B('src', { kind: 'sinus', A: '1', f: String(f), mode: 'f', phi: String(phi == null ? -90 : phi), off: String(off || 0), t0: '0' });

// ---- 1. crossings inside a step: a counter of the upward crossings of a signal that no state follows
{
  const counter = (s, pre, o) => { const z = K(0), n = B('integ', { x0: '0', reset: true, rv: 'x+1' }), bl = [s, z, n], ws = [W(z, n)]; if (pre) { bl.push(pre); ws.push(W(s, pre), W(pre, n, 1)); } else ws.push(W(s, n, 1)); const q = run(bl, ws, o); return q.good ? q.x(n) : q.code; };
  for (const f of [10, 100, 1000]) for (const dt of [undefined, 1e-4, 0.05]) { const c = counter(sine(f), null, { dt }); ok('a sine of ' + f + ' Hz crosses zero upwards ' + f + ' times in 1 s (Δt ' + dt + ')', c === f, c); }
  for (const method of ['radau', 'rk4', 'euler']) { const c = counter(sine(1000), null, { method }); ok('… 1000 Hz with ' + method, c === 1000, c); }
  const c1 = counter(sine(1000), B('gain', { k: '-1' })); ok('downward crossings: 1000', c1 === 1000, c1);
  const c2 = counter(F('sin(2*pi*1000*t - pi/2)')); ok('the same sine as a formula', c2 === 1000, c2);
  const c3 = counter(K(0), fn('sin(2*pi*1000*t - pi/2) + 0*u')); ok('… and written in a function block', c3 === 1000, c3);
  const c4 = counter(sine(300, -90, -0.999999)); ok('peaks that pass the threshold by a millionth: 300', c4 === 300, c4);
  const c5 = counter(F('exp(-((t - 0.377)/1e-5)^2) - 0.5')); ok('one bump of 10 µs above a threshold', c5 === 1, c5);
  { const a = sine(200, 0), b = sine(210, 0), f = fn('u1 + u2 - 1.9', 2), z = K(0), n = B('integ', { reset: true, rv: 'x+1' }), q = run([a, b, f, z, n], [W(a, f), W(b, f, 1), W(f, n, 1), W(z, n)]);
    let w = 0, p = -1; for (let i = 1; i <= 4e5; i++) { const t = i / 4e5, v = Math.sin(2 * Math.PI * 200 * t) + Math.sin(2 * Math.PI * 210 * t) - 1.9; if (p <= 0 && v > 0) w++; p = v; }
    ok('a sum of two sines above 1.9: as many times as a count by hand', q.good && q.x(n) === w && w > 10, [q.x(n), w]); }
  { const w = 2 * Math.PI * 50, x = B('integ', { x0: '0' }), v = B('integ', { x0: String(w) }), g = B('gain', { k: String(-w * w) }), f = fn('u - 0.9999'), z = K(0), n = B('integ', { reset: true, rv: 'x+1' });
    for (const method of ['auto', 'radau']) { const q = run([x, v, g, f, z, n], [W(v, x), W(x, g), W(g, v), W(x, f), W(f, n, 1), W(z, n)], { method }); ok('an oscillator of 50 Hz (its states are integrated) passes 0.9999 once a period, ' + method, q.good && q.x(n) === 50, q.x(n)); } }
  ok('a source that switches millions of times is said, not simulated anyhow', counter(sine(1e6), null, { tEnd: 10 }) === 'toomanyev');
  ok('… and it is no error when it never gets to the threshold', counter(sine(1e6, -90, -1.5), null, { tEnd: 10 }) === 0);
  ok('a formula that switches millions of times too', counter(F('sin(2*pi*1e6*t) > 0'), null, { tEnd: 10 }) === 'fxfast');
}
// ---- 2. a block that jumps, driven by a fast signal: each step ends at the jump, it does not average both sides
{
  for (const method of ['auto', 'radau', 'rk4', 'euler']) {
    const s = sine(200, 0), th = B('seuil', { s: '0.5' }), i = B('integ', {}), q = run([s, th, i], [W(s, th), W(th, i)], { method });
    near('sin > 0.5 for a third of the time, ' + method, q.x(i), 1 / 3, 1e-9);
  }
}
// ---- 3. short pulses given by a formula
{
  const area = (name, fx, want, tol, o) => { const s = F(fx), i = B('integ', {}), q = run([s, i], [W(s, i)], o); ok(name + ': the run is good', q.good, q.code); near(name, q.x(i), want, tol); return [q, s]; };
  for (const dt of [0.0005, 0.00001]) {
    const [q, s] = area('pulse of 100 µs, Δt = ' + dt, '(t-0.5001)*(t-0.5002)<0', 1e-4, 1e-12, { dt }), te = q.r.events.map((e) => e.t);
    ok('… its two sides are events', te.length === 2 && te[0] === 0.5001 && te[1] === 0.5002, te);
    if (dt < 1e-4) ok('… and it is on the curve', q.sig(s).some((v) => v === 1));
  }
  for (const method of ['radau', 'rk4', 'euler']) area('… with ' + method, '(t-0.5001)*(t-0.5002)<0', 1e-4, 1e-12, { method });
  for (const [a, w] of [[0.123456789, 1e-5], [0.9999, 1e-6], [0.3333333, 1e-7], [0.70710678, 1e-8]]) area('pulse of ' + w + ' s at ' + a, `(t-${a})*(t-${a}-${w})<0`, w, 1e-12);
  area('pulse late in a longer run', '(t-7.123)*(t-7.123-1e-5)<0', 1e-5, 1e-12, { tEnd: 10 });
  area('two conditions', 't > 0.5001 && t < 0.5002', 1e-4, 1e-12);
  area('a condition whose two instants nearly touch', 't^2 - t + 0.25 < 1e-9', 2 * Math.sqrt(1e-9), 1e-10);
  area('a train of pulses', 'mod(t, 0.001) < 0.0002', 0.2, 1e-10);
  area('a triangle of 200 µs', 'max(0, 1 - abs(t - 0.5)/1e-4)', 1e-4, 1e-12);
  for (const s of [1e-2, 1e-4, 1e-6]) area('a smooth bump, σ = ' + s, `exp(-((t - 0.377)/${s})^2)`, Math.sqrt(Math.PI) * s, 2e-8);
  area('a formula from which nothing can be proved', 'sin(t)^2 + cos(t)^2', 1, 1e-9);
  area('a slow formula', 'sin(3*t)*exp(-t)', (3 - Math.exp(-1) * (Math.sin(3) + 3 * Math.cos(3))) / 10, 1e-7);
  { const z = K(0), f = B('ifelse', { n: '1', m: '1', c1: '(t-0.5001)*(t-0.5002) < 0', y1: '1', els: '0' }), i = B('integ', {}), q = run([z, f, i], [W(z, f), W(f, i)]); near('the same pulse in « If / Else »', q.x(i), 1e-4, 1e-12); }
  { const z = B('ss', { mode: 'nl', in: '', out: 'x', nl: "x' = (t-0.5001)*(t-0.5002) < 0\nx(0) = 0" }), q = run([z], []); near('… and in state equations', q.end(z), 1e-4, 1e-12); }
}
// ---- 4. the ranges of an expression of t hold all its values, and those of its slope
{
  const E = BQ.expr, names = ['sin(7*t)', 'cos(3*t+1)', 'tan(t)', 'exp(-t^2)', 'sqrt(t+0.2)', 'ln(t+1)', 'log10(t+1)', 'asin(t/3)', 'acos(t/3)', 'atan(5*(t-1))', 'atan2(t-1, t+0.1)', 'sinh(t-1)', 'cosh(t-1)', 'tanh(4*(t-1))', 'abs(t-1)', 'ramp(t-0.5)', 'min(t, 1-t)', 'max(t^2, 1-t)',
    'mod(t, 0.3)', 'floor(3*t)', 'ceil(3*t)', 'round(3*t)', 'step(t-1)', 'sign(t-1)', '1/(t+0.1)', '(t-1)^3', '(t-1)^4', '(t+1)^2.5', '(t+1)^(-2)', '(t+1)^t', '-t*(t-1)', '(t-0.2)*(t-1.3) < 0', 't > 1 || t < 0.3', 't > 1 xor t > 0.5', '!(t > 1)', '(t > 1) == (t > 0.5)', 't*sin(9*t)/(1+t^2)'];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const src of names) {
    const f = E.compile(E.parse(src), () => Object.assign((c) => c.t, { iv: BQ.ranges.TIME() })), at = (t) => f({ t });
    let bad = null;
    for (let k = 0; k < 150 && !bad; k++) {
      const a = 2 * rnd(), b = a + (k % 2 ? 0.02 : 1) * (2 - a) * rnd(), R = Array.from(f.iv(a, b)), e = 1e-9 * (1 + Math.abs(R[0]) + Math.abs(R[1]));
      for (let j = 0; j <= 20; j++) { const t = a + (b - a) * j / 20, v = at(t); if (!(v >= R[0] - e && v <= R[1] + e) && R[0] > -Infinity) bad = [a, b, R, t, v]; }
      for (let j = 0; j < 20; j++) { const t = a + (b - a) * j / 20, h = (b - a) / 20, s = (at(t + h) - at(t)) / h, es = 1e-6 * (1 + Math.abs(s)); if (h > 1e-6 && !(s >= R[2] - es && s <= R[3] + es)) bad = [a, b, R, t, s]; }
    }
    ok('ranges of ' + src, !bad, bad);
  }
}
// ---- 5. resets that set off other resets at the same instant
{
  const chain = (n, mix, src, o) => { const z = K(0), I = Array.from({ length: n }, () => B('integ', { x0: '-1', reset: true, rv: '1' })), ws = [W(src, I[0], 1)]; I.forEach((b, i) => { ws.push(W(z, b)); if (i) ws.push(W(I[i - 1], b, 1)); }); const q = run([...mix(I), src, z], ws, o); return [q, I]; };
  for (const [name, mix] of [['in order', (L) => L], ['the last first', (L) => L.slice().reverse()], ['mixed', (L) => L.slice().sort((a, b) => (a.id.slice(1) * 7) % 5 - (b.id.slice(1) * 7) % 5)]])
    for (const n of [3, 20]) for (const [why, src] of [['a step', step(0.25, -1, 1)], ['a crossing', F('t - 0.25')]]) for (const method of ['auto', 'rk4']) {
      const [q, I] = chain(n, mix, src, { method }), te = q.r.events.filter((e) => e.block).map((e) => e.t);
      ok(`${n} resets in a chain (${name}, ${why}, ${method}): all done, at one instant`, q.good && I.every((b) => q.x(b) === 1) && te.length === n && te.every((t) => Math.abs(t - 0.25) < 1e-9), [I.map((b) => q.x(b)), te, q.code]);
    }
  // two that set each other off for ever: the parity of A + B + S
  const s = step(0.25, 0, 1), z = K(0), a = B('integ', { reset: true, rv: 'x+1' }), b = B('integ', { reset: true, rv: 'x+1' }), f = fn('cos(pi*(u1+u2+u3))', 3), g = B('gain', { k: '-1' }), q = run([s, z, a, b, f, g], [W(z, a), W(z, b), W(a, f), W(b, f, 1), W(s, f, 2), W(f, g), W(f, a, 1), W(g, b, 1)]);
  ok('two resets that set each other off without end: an error at that instant', q.code === 'evloop' && q.r.error.t === 0.25 && [a.id, b.id].includes(q.r.error.block), q.r.error);
}
// ---- 6. the exact derivative of a formula two inputs of which read the same signal
{
  const der = (blocks, wires, last) => { const d = B('deriv', { mode: 'exact' }), q = run(blocks.concat(d), wires.concat(W(last, d))); return q.good ? q.end(d) : q.code; };
  const ramp = () => B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' });
  for (const [src, n, want] of [['u1+u2', 2, 2], ['u1*u2', 2, 2], ['u1+u2+u3+u4', 4, 4], ['u1*u2*u3', 3, 3], ['u+u2', 2, 2], ['u1-u2', 2, 0], ['u1*u2+t', 2, 3], ['3', 2, 0], ['sin(u1)*cos(u2)', 2, Math.cos(2)], ['u1', 2, 1]]) {
    const s = ramp(), f = fn(src, n); near(`d/dt of ${src}, all from one ramp`, der([s, f], Array.from({ length: n }, (_, i) => W(s, f, i)), f), want, 1e-6);
    const S = Array.from({ length: n }, ramp), g = fn(src, n); near('… from one ramp each', der(S.concat(g), S.map((q, i) => W(q, g, i)), g), want, 1e-6);
    const s2 = ramp(), e = B('ifelse', { n: String(n), m: '1', c1: 'u1 > 0.5', y1: src, els: '0' }); near('… in « If / Else »', der([s2, e], Array.from({ length: n }, (_, i) => W(s2, e, i)), e), want, 1e-6);
  }
  const s = ramp(), a = fn('u1+u2', 2), b = fn('u1*u2', 2); near('one after the other: (2t)², at t = 1', der([s, a, b], [W(s, a), W(s, a, 1), W(a, b), W(a, b, 1)], b), 8, 1e-5);
  const p = B('prod', {}), s3 = ramp(); near('a product block', der([s3, p], [W(s3, p), W(s3, p, 1)], p), 2, 1e-9);
}
// ---- 7. algebraic loops that do not settle their own value
{
  const one = (f) => { const a = fn(f), q = run([a], [W(a, a)]); return q.good ? q.end(a) : q.code; };
  { const g = B('gain', { k: '1' }), q = run([g], [W(g, g)]); ok('y = y is not a solution', q.code === 'algsing' && q.r.error.block === g.id && q.r.error.loop === 0, q.r.error); }
  for (const f of ['u', '0.1*10*u', 'abs(u)', 'min(max(u, -1), 1)', 'min(max(u, -0.01), 0.01)', 'u + 1']) ok('y = ' + f + ' has no single solution', one(f) === 'algsing', one(f));
  for (const [f, want] of [['1 + 0.5*u', 2], ['u + u^3', 0], ['u + u^5', 0], ['u + sin(u)', 0], ['u^2', 0], ['(1 + 1e-7)*u', 0], ['-u', 0], ['cos(u)', 0.7390851332151607]]) ok('y = ' + f + ' has one where it is looked for', Math.abs(one(f) - want) < 1e-9, one(f));
  const two = (f1, f2) => { const a = fn(f1, 2), b = fn(f2, 2), q = run([a, b], [W(a, a), W(b, a, 1), W(a, b), W(b, b, 1)]); return q.good ? [q.end(a), q.end(b)] : q.code; };
  for (const [f, g] of [['u1', 'u2'], ['u2', 'u1'], ['0.5*u1+0.5*u2', '0.5*u1+0.5*u2'], ['1+0.5*u1+0.5*u2', '-1+0.5*u1+0.5*u2'], ['1+0.5*u1+0.5*u2', '1+0.5*u1+0.5*u2']]) ok(`a = ${f}, b = ${g}: no single solution`, two(f, g) === 'algsing', two(f, g));
  { const r = two('0.3*u1+0.2*u2+1', '0.1*u1-0.4*u2'); near('two unknowns, well settled: a = 1.4/0.96', r[0], 1.4 / 0.96, 1e-10); near('… b = 0.1/0.96', r[1], 0.1 / 0.96, 1e-10); }
  ok('… at rest: 0, 0', String(two('0.5*u1+0.25*u2', '0.25*u1+0.5*u2')) === '0,0');
}
// ---- 8. bodies that hit each other many times are not a pile of events; resets that do pile up still are
{
  const walls = (ratio, o) => { const m = BQ.examples.list().find((e) => e.id === 'chocmur').build(); m.params = m.params.replace(/(m1\s*=\s*)16\b/, (_, p) => p + ratio); const c = EN.compile(m, { tEnd: o.tEnd }), r = EN.simulate(c.sys, o), st = (n) => r.xEnd[c.sys.states.find((s) => s.block === c.sys.signals.find((q) => q.name === n && q.k === 0).block).idx]; return { r, st }; };
  for (const [ratio, tEnd, dt] of [[16, 20], [10000, 20], [1e6, 20], [1e6, 5], [1e6, 200], [1e6, 20000], [1e6, 20, 0.0005], [1e6, 20, 1]]) {
    const q = walls(ratio, { tEnd, dt, method: 'auto' }), want = Math.ceil(Math.PI / Math.atan(Math.sqrt(1 / ratio))) - 1, N = q.st('N'), e = 0.5 * ratio * q.st('v1') ** 2 + 0.5 * q.st('v2') ** 2;
    ok(`two masses in the ratio ${ratio}, ${tEnd} s, Δt ${dt}: ${want} collisions`, !q.r.error && !q.r.stopped && N === want, [N, q.r.error, q.r.stopped]);
    near('… and the energy is kept', e / (0.5 * ratio), 1, 1e-9);
  }
  const ball = (e, tEnd, o) => { const g = K(-9.81), v = B('integ', { reset: true, rv: `-${e}*x` }, 'v'), x = B('integ', { x0: '1' }), n = B('gain', { k: '-1' }); return run([g, v, x, n], [W(g, v), W(v, x), W(x, n), W(n, v, 1)], Object.assign({ tEnd }, o)); };
  for (const [e, tEnd] of [[0.5, 5], [0.8, 10], [0.8, 1000], [0.99, 120]]) { const q = ball(e, tEnd), tz = Math.sqrt(2 / 9.81) * (1 + 2 * e / (1 - e)); ok(`a ball that keeps ${e} of its speed: stopped where its bounces end`, q.r.stopped && q.r.stopped.why === 'resets' && Math.abs(q.r.stopped.t - tz) < 1e-6 * tz, [q.r.stopped, q.code, tz]); }
  { const i = B('integ', { x0: '1' }), s = B('sign', {}), g = B('gain', { k: '-1' }), q = run([i, s, g], [W(i, s), W(s, g), W(g, i)], { tEnd: 10 }); ok('a sign that switches without the time moving is an error', q.code === 'chatter' && Math.abs(q.r.error.t - 1) < 1e-6, q.r.error); }
  { const i = B('integ', { x0: '1' }), s = B('relay', { uh: '1e-7', ul: '-1e-7', yh: '-1', yl: '1' }), q = run([i, s], [W(i, s), W(s, i)], { tEnd: 10 }); ok('a relay that switches millions of times: the message speaks of the number of events', q.code === 'toomanyev' && q.r.error.block === s.id, q.r.error); }
}
// ---- 9. no run is good with a value that does not exist in it
{
  const bad = (name, blocks, wires, want, o) => { const q = run(blocks, wires, o); ok(name, q.code === want[0] && Math.abs(q.r.error.t - want[1]) < 1e-3 && q.r.error.block === want[2].id && q.r.Y.every((Y) => Array.from(Y).every(Number.isFinite)), [q.r.error, want]); };
  for (const t0 of [1, 0.5]) { const s = step(t0, 1, 0), a = K(1), d = B('div', {}); bad('1/0 by a step at ' + t0, [s, a, d], [W(a, d), W(s, d, 1)], ['diverge', t0, d]); }
  for (const t0 of [1, 0.5]) { const s = step(t0, 1, -1), f = fn('sqrt(u)'); bad('the root of a negative number at ' + t0, [s, f], [W(s, f)], ['nan', t0, f]); }
  { const s = F('1 - (t >= 1)'), f = fn('1/u'); bad('… by a formula, at the last instant', [s, f], [W(s, f)], ['diverge', 1, f]); }
  { const s = F('t - 0.5'), f = fn('1/u'); bad('1/0 at a sample of the curve, between two steps', [s, f], [W(s, f)], ['diverge', 0.5, f]); }
  { const s = step(1, 0, 1), f = fn('u1*u2 + u1', 2); bad('a loop that a step leaves without a solution, at the last instant', [s, f], [W(s, f), W(f, f, 1)], ['algsing', 1, f]); }
  { const s = F('t - 0.5'), z = K(0), i = B('integ', { x0: '1', reset: true, rv: '0' }), f = fn('1/u'); bad('… by a reset', [s, z, i, f], [W(z, i), W(s, i, 1), W(i, f)], ['diverge', 0.5, f]); }
  { const s = F('1 - t'), h = B('zoh', {}), f = fn('1/u'); bad('… by a sampling instant', [s, h, f], [W(s, h), W(h, f)], ['diverge', 1, f], { Ts: '0.25' }); }
}
// ---- 10. the same counts when the time comes through other blocks: a ramp, a chain, an integrated state
const ramp = () => B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' });
// where the u of a formula comes from → [blocks, wires, last block]
const FROM = {
  ramp: () => { const s = ramp(); return [[s], [], s]; },
  'gains and a sum': () => { const s = ramp(), a = B('gain', { k: '3' }), b = B('gain', { k: '-2' }), c = B('sum', { signs: '++' }); return [[c, b, a, s], [W(s, a), W(s, b), W(a, c), W(b, c, 1)], c]; },
  'a state': () => { const k = K(1), x = B('integ', {}); return [[k, x], [W(k, x)], x]; },
  'two states': () => { const k = K(0), v = B('integ', { x0: '1' }), x = B('integ', {}); return [[x, v, k], [W(k, v), W(v, x)], x]; },
};
{
  const count = (from, fx, o) => { const [b, w, u] = FROM[from](), f = fn(fx), z = K(0), n = B('integ', { reset: true, rv: 'x+1' }), q = run([...b, f, z, n], [...w, W(u, f), W(f, n, 1), W(z, n)], o); return q.good && !q.r.warnings.length ? q.x(n) : [q.code, q.r && q.r.warnings]; };
  for (const from in FROM) for (const method of ['auto', 'radau']) for (const f of [100, 1000, 2000]) {
    if (f === 2000 && from !== 'ramp') continue;
    const c = count(from, `sin(2*pi*${f}*u - pi/2)`, { method }); ok(`u from ${from}: ${f} crossings (${method})`, c === f, c);
  }
  for (const [k, ph] of [[1, 0.3], [1, 1], [1, 2.2], [-1, 0.3], [-1, 1.7], [-1, 2.9]]) for (const from of ['ramp', 'a state']) {
    const c = count(from, `${k}*sin(2*pi*1000*u - ${ph})`); ok(`… phase ${ph}, sign ${k}, u from ${from}`, c === 1000, c);
  }
  // what a fixed step goes over is said
  const [b, w, u] = FROM['a state'](), f = fn('sin(2*pi*1000*u - pi/2)'), z = K(0), n = B('integ', { reset: true, rv: 'x+1' }), q = run([...b, f, z, n], [...w, W(u, f), W(f, n, 1), W(z, n)], { method: 'rk4' });
  ok('RK4, one step for each period of a signal made from a state: the result is given with a warning that names it', q.r.warnings.length === 1 && q.r.warnings[0].code === 'coarse' && q.r.warnings[0].block === f.id, q.r.warnings);
}
// ---- 11. pulses that an integral must not miss
{
  const area = (from, fx, o) => { const [b, w, u] = FROM[from](), f = fn(fx), i = B('integ', {}), q = run([...b, f, i], [...w, W(u, f), W(f, i)], o); return q.good && !q.r.warnings.length ? q.x(i) : NaN; };
  for (const from in FROM) for (const method of ['auto', 'radau']) for (const [fx, want, tol] of [
    ['exp(-((u-0.50015)/1e-5)^2)', Math.sqrt(Math.PI) * 1e-5, 1e-8], ['exp(-((u-0.50015)/1e-5)^2) > 0.5', 2 * Math.sqrt(Math.LN2) * 1e-5, 1e-11], ['(u-0.5001)*(u-0.5002) < 0', 1e-4, 1e-10], ['max(0, 1 - abs(u - 0.50015)/0.00005)', 5e-5, 1e-9]]) near(`∫ ${fx}, u from ${from}, ${method}`, area(from, fx, { method }), want, tol);
  // a train of pulses: for a whole frequency the area does not depend on it (the mean of exp(−10⁴·sin²θ), by quadrature)
  const mean = 0.0056420368987445514;
  for (const f of [10, 49, 50, 51, 99, 100]) for (const ph of [0.1, 0.77, 2]) for (const method of ['auto', 'radau']) {
    if (method === 'radau' && ph !== 0.1) continue;
    const s = F(`exp(-(sin(2*pi*${f}*t+${ph})/0.01)^2)`), i = B('integ', {}), q = run([s, i], [W(s, i)], { method }); near(`train of ${2 * f} pulses, phase ${ph}, ${method}`, q.x(i), mean, 1e-6);
  }
  for (const method of ['rk4', 'euler']) { const s = F('exp(-(sin(2*pi*100*t+0.1)/0.01)^2)'), i = B('integ', {}), q = run([s, i], [W(s, i)], { method }); ok(`… with ${method} and its step: a warning`, q.r.warnings.length === 1 && q.r.warnings[0].code === 'coarse' && q.r.warnings[0].block === s.id, q.r.warnings); }
  { const s = F('exp(-(sin(2*pi*100*t+0.1)/0.01)^2)'), i = B('integ', {}), q = run([s, i], [W(s, i)], { method: 'rk4', h: 1e-5 }); near('… none with a step short enough', q.r.warnings.length ? NaN : q.x(i), mean, 1e-8); }
  for (const method of ['rk4', 'euler']) { const s = sine(5), i = B('integ', {}), q = run([s, i], [W(s, i)], { method }); ok('… none for a sine that the step follows, ' + method, !q.r.warnings.length, q.r.warnings); }
  // a formula from which nothing can be proved: the result, and that it was not proved
  { const k = K(1), x = B('integ', {}), f = fn('sin(1e5*u)^2 + cos(1e5*u)^2'), i = B('integ', {}), q = run([k, x, f, i], [W(k, x), W(x, f), W(f, i)]); near('nothing can be proved of sin² + cos² so fast: the right area', q.x(i), 1, 1e-6); ok('… and it is said', q.r.warnings.length === 1 && q.r.warnings[0].code === 'unsure' && q.r.warnings[0].block === f.id, q.r.warnings); }
  for (const e of BQ.examples.list()) { const m = e.build(), c = EN.compile(BQ.sub.flat(m, BQ.params.build(m.params).vals, BQ.params.build(m.params).defs), { tEnd: +m.sim.tEnd }); if (c.sys) for (const method of ['auto', 'rk4']) { const r = EN.simulate(c.sys, { tEnd: +m.sim.tEnd, method }); ok(`example ${e.id}, ${method}: no warning`, r.error || !r.warnings.length, r.warnings); } }
}
// ---- 12. jumps of a formula at the whole numbers, at the jump of an angle, at the very end
{
  const area = (fx, o) => { const [b, w, u] = FROM['a state'](), f = fn(fx), i = B('integ', {}), q = run([...b, f, i], [...w, W(u, f), W(f, i)], o); return q.good ? q.x(i) : NaN; };
  for (const method of ['auto', 'radau', 'rk4']) { near('∫ floor(20u), ' + method, area('floor(20*u)', { method }), 9.5, 1e-9); near('∫ ceil(20u), ' + method, area('ceil(20*u)', { method }), 10.5, 1e-9); near('∫ round(20u), ' + method, area('round(20*u)', { method }), 10, 1e-9); near('∫ mod(u, 0.05), ' + method, area('mod(u, 0.05)', { method }), 0.025, 1e-9); }
  let want = 0; for (let j = 0, N = 2e5; j < N; j++) { const u = (j + 0.5) / N; want += Math.atan2(u - 0.5, u - 0.7) / N; }
  near('∫ atan2, that jumps from −π to π', area('atan2(u-0.5, u-0.7)'), want, 1e-8);
}
// ---- 13. the exact derivative follows the rules of calculus: no digit lost to a constant, no value asked outside the domain
{
  const der = (type, src, n) => { const s = ramp(), f = type === 'fn' ? fn(src, n) : B('ifelse', { n: String(n), m: '1', c1: 'u1 > 0.5', y1: src, els: '0' }), d = B('deriv', { mode: 'exact' }), q = run([s, f, d], [...Array.from({ length: n }, (_, i) => W(s, f, i)), W(f, d)]); return q.good ? q.end(d) : q.code; };
  for (const type of ['fn', 'ifelse']) for (const [src, n, want] of [['u1+u2', 2, 2], ['u1*u2', 2, 2], ['sqrt(1e-9+(u1-u2))', 2, 0], ['sqrt(1e-9+(u1-u2))+u1', 2, 1], ['1e10+u1+u2', 2, 2], ['1e12+u1+u2', 2, 2], ['u1+u2+1e15', 2, 2], ['u1^2-u2^2+u2', 2, 1], ['u1+u2+u3+u4', 4, 4]]) near(`d/dt of ${src} (${type})`, der(type, src, n), want, 1e-14);
  { const s = F('1e12 + sin(3*t)'), d = B('deriv', { mode: 'exact' }), q = run([s, d], [W(s, d)]); near('… of a source given by a formula', q.end(d), 3 * Math.cos(3), 1e-12); }
  { const s = ramp(), g = B('gain', { k: '1e-6' }), tb = B('table', { pts: '0, 0; 4e-7, 1; 2e-6, 3' }), d = B('deriv', { mode: 'exact' }), q = run([s, g, tb, d], [W(s, g), W(g, tb), W(tb, d)]); near('… of a table whose points are 10⁻⁷ apart', q.end(d), 1.25, 1e-9); }
  const E = BQ.expr, one = Object.assign((c) => c.t, { iv: BQ.ranges.TIME(), dd: () => () => 1 });
  for (const src of ['sin(7*t)', 'cos(3*t+1)', 'tan(t)', 'exp(-t^2)', 'sqrt(t+0.2)', 'ln(t+1)', 'log10(t+1)', 'asin(t/3)', 'acos(t/3)', 'atan(5*(t-1))', 'atan2(t-1, t+0.1)', 'sinh(t-1)', 'cosh(t-1)', 'tanh(4*(t-1))', 'abs(t-1)', 'ramp(t-0.5)', 'min(t, 1-t)', 'max(t^2, 1-t)', 'mod(t, 0.3)', 'mod(3, t+1)', 'floor(3*t)', '1/(t+0.1)', '(t-1)^3', '(t+1)^2.5', '(t+1)^t', '2^t', '-t*(t-1)', '(t > 1)*t', 't*sin(9*t)/(1+t^2)']) {
    const f = E.compile(E.parse(src), () => one), d = f.dd() || (() => 0); let bad = null;
    for (const t of [0.123, 0.41, 0.77, 1.234, 1.81]) { const h = 1e-5, v = (f({ t: t + h }) - f({ t: t - h })) / (2 * h); if (!(Math.abs(d({ t }) - v) < 1e-6 * (1 + Math.abs(v)))) bad = [t, d({ t }), v]; }
    ok('derivative of ' + src, !bad, bad);
  }
}
// ---- 14. algebraic loops: a narrow stretch of solutions, a very flat single one, a gain next to 1
{
  const one = (f) => { const a = fn(f), q = run([a], [W(a, a)]); return { v: q.good ? q.end(a) : q.code, w: q.r.warnings.map((x) => x.code).join() }; };
  for (const f of ['min(max(u, -1e-4), 1e-4)', 'min(max(u, -0.001), 0.001)', 'min(max(u, -1e-6), 1e-6)', 'min(max(u, 2), 2.0001)', '(u + 1) - 1', 'max(u, 0)']) ok(`y = ${f}: a whole stretch of solutions`, one(f).v === 'algsing', one(f));
  for (const [f, want, tol] of [['u + u^3', 0, 0], ['u + u^7', 0, 0], ['u + u^9', 0, 0], ['u + 1e-10*u^3', 0, 0], ['u + 1e-12*u', 0, 0], ['u - u^2', 0, 0], ['1e-13 + 0.9999999*u', 1e-6, 1e-13], ['1e-9 + 0.99999*u', 1e-4, 1e-12], ['3 + 0.999*u', 3000, 1e-6]]) ok(`y = ${f}: ${want}`, Math.abs(one(f).v - want) <= tol, one(f));
  { const a = one('1 + (1 - 1e-11)*u'); ok('a gain of 1 − 10⁻¹¹: solved, and said to depend on the last digits', Math.abs(a.v / 1e11 - 1) < 1e-4 && a.w === 'algsens', a); ok('… nothing to say of a gain of 0.999', one('3 + 0.999*u').w === ''); }
  const g = (k) => { const a = B('gain', { k }), q = run([a], [W(a, a)]); return q.good ? q.end(a) : q.code; };
  ok('gains: 1 has no single solution, 0.999999999999 has one', g('1') === 'algsing' && g('0.999999999999') === 0, [g('1'), g('0.999999999999')]);
  const two = (f1, f2) => { const a = fn(f1, 2), b = fn(f2, 2), q = run([a, b], [W(a, a), W(b, a, 1), W(a, b), W(b, b, 1)]); return q.good ? [q.end(a), q.end(b)] : q.code; };
  ok('two unknowns, a narrow stretch of solutions', two('min(max(u1, -1e-4), 1e-4)', '0.5*u2') === 'algsing', two('min(max(u1, -1e-4), 1e-4)', '0.5*u2'));
  { const r = two('1e-13 + 0.9999999*u1', '0.5*u2 + 1'); ok('two unknowns, one next to a gain of 1: both right', Math.abs(r[0] - 1e-6) < 1e-12 && Math.abs(r[1] - 2) < 1e-9, r); }
}
// ---- 15. every reset of a chain is in the list of events; a domain that is left between two samples
{
  const src = step(0.25, -1, 1), z = K(0), I = Array.from({ length: 75 }, () => B('integ', { x0: '-1', reset: true, rv: '1' })), q = run([...I.slice().reverse(), src, z], [W(src, I[0], 1), ...I.map((b) => W(z, b)), ...I.slice(1).map((b, i) => W(I[i], b, 1))]);
  const ev = q.r.events.filter((e) => e.block).map((e) => e.block); ok('75 resets in a chain: 75 events, one for each', q.good && ev.length === 75 && new Set(ev).size === 75 && I.every((b) => q.x(b) === 1), ev.length);
  for (const dt of [0.0005, 1e-5, 0.1]) for (const [from, to] of [['ramp', 0.5002], ['gains and a sum', 0.5002], ['a state', 0.505]]) { const [b, w, u] = FROM[from](), f = fn(`sqrt((u-0.5001)*(u-${to}))`), r = run([...b, f], [...w, W(u, f)], { dt }); ok(`a root without a value between 0.5001 and ${to}, u from ${from}, Δt ${dt}: said at 0.5001`, r.code === 'nan' && Math.abs(r.r.error.t - 0.5001) < 1e-9 && r.r.error.block === f.id, r.r.error); }
  { const [b, w, u] = FROM['a state'](), f = fn('asin(u/0.9)'), i = B('integ', {}), r = run([...b, f, i], [...w, W(u, f), W(f, i)]); ok('an arcsine beyond 1', r.code === 'nan' && Math.abs(r.r.error.t - 0.9) < 1e-8 && r.r.error.block === f.id, r.r.error); }
  { const [b, w, u] = FROM['a state'](), f = B('ifelse', { n: '1', m: '1', c1: 'u < 0.5', y1: 'sqrt(0.5 - u)', els: '0' }), i = B('integ', {}), r = run([...b, f, i], [...w, W(u, f), W(f, i)]); near('a root behind its condition is no error', r.good ? r.x(i) : NaN, 2 / 3 * Math.pow(0.5, 1.5), 2e-6); }
}
// ---- 16. a signal compared with itself, as it is or through a switch or a limit: nothing to prove, and no warning
{
  const sin = B('src', { kind: 'sinus', A: '1.2', f: '1', mode: 'f', phi: '20', off: '0.1', t0: '0' }), up = B('src', { kind: 'sinus', A: '1', f: '1', mode: 'f', phi: '0', off: '2', t0: '0' });
  const mx = () => B('minmax', { op: 'max' }), sat = B('sat', { hi: '5', sym: true }), com = B('commut', { s: '0' }), ab = B('abs', {});
  const CASES = {
    'max(a, a)': () => { const m = mx(); return [[sin, m], [W(sin, m), W(sin, m, 1)], m, sin]; },
    'u1 > u2, the same': () => { const m = fn('u1 > u2', 2); return [[sin, m], [W(sin, m), W(sin, m, 1)], m, K(0)]; },
    'a limit not reached': () => { const m = mx(); return [[sin, sat, m], [W(sin, sat), W(sat, m), W(sin, m, 1)], m, sin]; },
    'through a switch': () => { const m = mx(), one = K(1); return [[sin, com, one, m], [W(sin, com), W(one, com, 1), W(sin, com, 2), W(com, m), W(sin, m, 1)], m, sin]; },
    '|a| and a, a > 0': () => { const m = mx(); return [[up, ab, m], [W(up, ab), W(ab, m), W(up, m, 1)], m, up]; },
    'a − a in a table': () => { const d = B('sum', { signs: '+-' }), m = B('table', { pts: '-1, -1; 0, 0; 1, 2' }); return [[sin, d, m], [W(sin, d), W(sin, d, 1), W(d, m)], m, K(0)]; },
  };
  for (const [name, mk] of Object.entries(CASES)) {
    const [b, w, out, ref] = mk(), i = B('integ', {}), j = B('integ', {}), q = run([...b, i, j, ...(b.includes(ref) ? [] : [ref])], [...w, W(out, i), W(ref, j)]);
    ok(`${name}: right and without a warning`, q.good && Math.abs(q.x(i) - q.x(j)) < 1e-9 && !q.r.warnings.length, q.good ? [q.x(i), q.x(j), q.r.warnings] : q.code);
  }
}
// ---- 17. diagrams drawn at random on which the run went on for ever, or nearly: they end, in few steps
{
  const IF = () => B('ifelse', { n: '1', m: '1', c1: 'u > 0.2', y1: 'u', els: '0.5*u' }), T = B('src', { kind: 'trapeze', low: '0', high: '1', t0: '1', tr: '0.5', pw: '1', tf: '0.5', T: '4' });
  const i3 = B('integ', { x0: '-0.32' }), i4 = B('integ', { x0: '-0.87' }), a = IF(), g = fn('atan2(u1,u2)', 2), r1 = EN.compile({ blocks: [T, i3, i4, a, g], wires: [W(T, a), W(a, g), W(i4, g, 1), W(g, i3), W(g, i4)], params: '', sim: { tEnd: 10 } }, { tEnd: 10 }), q = EN.simulate(r1.sys, { tEnd: 10, method: 'auto' });
  ok('atan2 of a signal that stays at 0, next to its jump: the step is not cut without end', !q.error && Math.abs(q.xEnd[0] - 3.0904135) < 1e-5 && q.stats.steps + q.stats.rejected < 2000, [q.error, q.xEnd, q.stats]);
  // a step that is refused just before a point where it had to end: made shorter, and not stretched up to it again
  const S1 = B('src', { kind: 'sinus', A: '2.31', f: '2.85', mode: 'f', phi: '36.57', off: '0.65', t0: '0' }), x3 = B('integ', { x0: '0.36' }), rel = B('relay', { uh: '0.3', ul: '-0.3', yh: '1', yl: '-1' }), tf = B('tf', { num: '1', den: '0.5, 1' }), cm = B('commut', { s: '0' }), dl = B('tdelay', { tau: '0.3' }), su = B('sum', { signs: '--' });
  const r2 = EN.compile({ blocks: [S1, x3, rel, tf, cm, dl, su], wires: [W(su, x3), W(x3, rel), W(S1, tf), W(tf, cm), W(x3, cm, 1), W(rel, cm, 2), W(rel, dl), W(dl, su), W(cm, su, 1)], params: '', sim: { tEnd: 10 } }, { tEnd: 10 }), q2 = EN.simulate(r2.sys, { tEnd: 10, method: 'auto', rtol: 1e-10, atol: 1e-12 });
  ok('a refused step next to a cut: the run reaches its end', !q2.error && Math.abs(q2.xEnd[0] - 0.2788637) < 1e-6 && q2.stats.rejected < 5000, [q2.error, q2.xEnd, q2.stats]);
}
// ---- 18. third audit: what hides between two points, behind a derivative, a loop or a delay
{
  const ramp = () => B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' }), dv = () => B('deriv', { mode: 'exact' }), dl = (tau) => B('tdelay', { tau: String(tau) }), I = (p) => B('integ', p || {}), area = Math.sqrt(Math.PI) * 1e-5;
  const SRC = {
    'the derivative of t²/2': () => { const a = F('0.5*t^2'), d = dv(); return [[a, d], [W(a, d)], d]; },
    'a loop u = t/2 + u/2': () => { const r = ramp(), a = fn('0.5*u1+0.5*u2', 2); return [[r, a], [W(r, a), W(a, a, 1)], a]; },
    'a ramp delayed by 0.1': () => { const r = ramp(), a = dl(0.1); return [[r, a], [W(r, a)], a]; },
    'a state delayed by 0.1': () => { const o = K(1), x = I(), a = dl(0.1); return [[o, x, a], [W(o, x), W(x, a)], a]; },
  };
  for (const method of ['auto', 'radau']) {
    for (const [name, mk] of Object.entries(SRC)) {
      { const [b, w, u] = mk(), f = fn('exp(-((u-0.50015)/1e-5)^2)'), i = I(), q = run([...b, f, i], [...w, W(u, f), W(f, i)], { method }); near(`a pulse 10⁻⁵ long of ${name}, ${method}`, q.good ? q.x(i) : NaN, area, 1e-8); }
      { const [b, w, u] = mk(), f = fn('sin(2*pi*1000*u-pi/2)'), z = K(0), i = I({ reset: true, rv: 'x+1' }), q = run([...b, f, z, i], [...w, W(u, f), W(z, i), W(f, i, 1)], { method }), want = /delayed/.test(name) ? 900 : 1000; ok(`${want} crossings of ${name}, ${method}`, q.good && q.x(i) === want, q.good ? q.x(i) : q.code); }
    }
    for (const dt of [0.0005, 1e-5]) { const s = F('tanh((t-0.50015)/1e-5)'), d = dv(), i = I(), q = run([s, d, i], [W(s, d), W(d, i)], { method, dt }); near(`∫ of the derivative of a steep step, ${method}, Δt ${dt}`, q.good ? q.x(i) : NaN, 2, 1e-5); }
    { const o = K(1), x = I(), g = fn('tanh((u-0.50015)/1e-5)'), d = dv(), i = I(), q = run([o, x, g, d, i], [W(o, x), W(x, g), W(g, d), W(d, i)], { method }); near(`the same of a state, ${method}`, q.good ? q.x(i) : NaN, 2, 1e-5); }
    { const s = ramp(), g = B('table', { pts: '0, 0; 0.50015, 0; 0.50017, 3; 1, 3' }), d = dv(), i = I(), q = run([s, g, d, i], [W(s, g), W(g, d), W(d, i)], { method }); near(`the same of a table, ${method}`, q.good ? q.x(i) : NaN, 3, 1e-9); }
    { const s = ramp(), g = B('ifelse', { n: '1', m: '1', c1: 'u < 0.2', y1: 'u^2', els: '1.04 + tanh((u-0.50015)/1e-5)' }), d = dv(), i = I(), q = run([s, g, d, i], [W(s, g), W(g, d), W(d, i)], { method }); near(`the same of an « If / Else », ${method}`, q.good ? q.x(i) : NaN, 2.04, 1e-5); }
    // a pulse of a state that enters a delay and that nothing else integrates: the solver has no reason to stop for it
    { const o = K(1), x = I(), g = fn('exp(-((u-0.30015)/1e-5)^2)'), d = dl(0.1), i = I(), q = run([o, x, g, d, i], [W(o, x), W(x, g), W(g, d), W(d, i)], { method }); near(`a pulse that goes through a delay, ${method}`, q.good ? q.x(i) : NaN, area, 1e-8); }
    { const s = F('sin(3*t)'), g = fn('u1+0.5*u2', 2), d = dl(0.25), q = run([s, g, d], [W(s, g), W(g, d), W(d, g, 1)], { method, tEnd: 5 }); let v = 0; for (let k = 0; k <= 20; k++) v += Math.pow(0.5, k) * Math.sin(3 * (5 - 0.25 * k)); near(`an echo, y = u + y(t − τ)/2, ${method}`, q.good ? q.end(g) : NaN, v, 1e-6); }
    { const s = F('sin(t)'), g = fn('cos(0.5*u2)+0.1*u1', 2), f = fn('exp(-((u-0.95)/1e-5)^2)'), i = I(), q = run([s, g, f, i], [W(s, g), W(g, g, 1), W(g, f), W(f, i)], { method, tEnd: 3 }), S = 10 * (0.95 - Math.cos(0.475)), slope = 0.1 * Math.cos(Math.asin(S)) / (1 + 0.5 * Math.sin(0.475)); near(`a pulse of a loop that is not linear, ${method}`, q.good ? q.x(i) : NaN, 2 * area / slope, 1e-7); }
    { const s = F('sin(t)'), a = fn('0.3*u1+u2', 2), b = fn('0.4*u1-0.2*u2', 2), f = fn('sin(200*u)'), z = K(0), i = I({ reset: true, rv: 'x+1' }), q = run([s, a, b, f, z, i], [W(b, a), W(s, a, 1), W(a, b), W(b, b, 1), W(a, f), W(z, i), W(f, i, 1)], { method, tEnd: 1.5 }); ok(`crossings of a loop with two unknowns, ${method}`, q.good && q.x(i) === 35, q.good ? q.x(i) : q.code); }
  }
  // the same stretch of solutions, wherever it is and whatever its width
  for (const [a, b] of [[0, 10], [2, 12], [10, 20], [10, 11], [10, 10.1], [100, 100.1], [1000, 1000.0001], [-20, -10], [1e6, 1e6 + 1], [1e-6, 2e-6]]) { const y = fn(`min(max(u,${a}),${b})`), q = run([y], [W(y, y)]); ok(`y = y between ${a} and ${b}: no single solution`, q.code === 'algsing', q.good ? q.end(y) : q.code); }
  { const y = B('ifelse', { n: '1', m: '1', c1: 'u > 0.2', y1: 'u', els: '0.5*u' }), q = run([y], [W(y, y)]); ok('a solution at 0, and a stretch of them further on', q.code === 'algsing', q.code); }
  for (const f of ['u + u^11', 'u + u^61', '0.999999999999*u', 'u*(1+1e-13)', 'u + sin(u)']) { const y = fn(f), q = run([y], [W(y, y)]); ok(`y = ${f}: 0, and no other next to it`, q.good && q.end(y) === 0, q.good ? q.end(y) : q.code); }
  // a power that is not whole has the edge of a root
  for (const dt of [5e-4, 1e-5]) for (const f of ['((u-0.5001)*(u-0.5002))^0.5', '((u-0.5001)*(u-0.5002))^-1.5']) { const r = ramp(), a = fn(f), q = run([r, a], [W(r, a)], { dt }); ok(`${f}, Δt ${dt}: without a value from 0.5001 on`, !!q.r.error && Math.abs(q.r.error.t - 0.5001) < 1e-9, q.r.error); }
  { const r = ramp(), a = fn('(u-0.5)^3'), q = run([r, a], [W(r, a)]); ok('a whole power has none', q.good && Math.abs(q.end(a) - 0.125) < 1e-15, q.code); }
  // a loop whose solution is 0 and not ±10⁻¹⁷: a threshold at 0 does not see it cross
  { const s = F('-1 - t'), m = B('minmax', { op: 'max' }), g = fn('-1*u'), z = K(1), i = I({ reset: true, rv: 'x+1' }), q = run([s, m, g, z, i], [W(g, m), W(s, m, 1), W(m, g), W(z, i), W(m, i, 1)]); ok('a loop that stays at 0', q.good && Math.abs(q.x(i) - 1) < 1e-12 && q.r.events.length === 0, q.good ? [q.x(i), q.r.events.length] : q.code); }
}
// ---- 19. fourth audit: a block that only passes its input on is a wire; a delayed curve; the slope of what depends on the time alone; loops next to having no solution
{
  const ramp = () => B('src', { kind: 'rampe', t0: '0', v0: '0', slope: '1' }), dv = () => B('deriv', { mode: 'exact' }), dl = (tau) => B('tdelay', { tau: String(tau) }), I = (p) => B('integ', p || {});
  // (a block added to the library that lets its input through unchanged in some setting belongs in this list)
  const PASS = {
    'a wire': null, 'a gain of 1': () => B('gain', { k: '1' }), 'a delay of 0': () => dl(0), 'f(u) = u': () => fn('u'), 'a limit not reached': () => B('sat', { hi: '5', sym: true }),
    'a dead zone of 0 to 0, or nearly': () => B('dz', { hi: '1e-300', sym: true }), 'a transfer function 1/1': () => B('tf', { num: '1', den: '1' }), 'an identity table': () => B('table', { pts: '-9, -9; 9, 9' }),
    'an « If / Else » that gives its input': () => B('ifelse', { n: '1', m: '1', c1: 'u > 99', y1: '0', els: 'u' }), '|u|': () => B('abs', {}), 'a sum of one': () => B('sum', { signs: '+' }),
    'a rate limit not reached': () => B('rate', { up: '9', dn: '9' }), 'a backlash of 0': () => B('play', { gap: '0' }),
  };
  for (const method of ['auto', 'radau']) for (const [name, mk] of Object.entries(PASS)) {
    const mk2 = (f) => { const r = ramp(), p = mk && mk(), g = fn(f); return [[r, ...(p ? [p] : []), g], p ? [W(r, p), W(p, g)] : [W(r, g)], g]; };
    { const [b, w, g] = mk2('exp(-((u-0.34715)/2e-5)^2)'), i = I(), q = run([...b, i], [...w, W(g, i)], { method }); near(`a pulse behind ${name}, ${method}`, q.good ? q.x(i) : NaN, Math.sqrt(Math.PI) * 2e-5, 1e-8); }
    { const [b, w, g] = mk2('sin(2*pi*400*u-pi/2)'), z = K(0), i = I({ reset: true, rv: 'x+1' }), q = run([...b, z, i], [...w, W(z, i), W(g, i, 1)], { method }); ok(`400 crossings behind ${name}, ${method}`, q.good && q.x(i) === 400, q.good ? q.x(i) : q.code); }
  }
  // the history of a delay between two points far apart: the cubic is right at the middle by symmetry, and wrong beside it
  for (const method of ['auto', 'radau']) for (const [freq, phi, tau] of [[1000, 'pi/2', 0.12345], [1000, '0', 0.12345], [500, '0.3', 0.1111]]) {
    const o = K(1), x = I(), g = fn(`sin(2*pi*${freq}*u+${phi})`), d = dl(tau), q = run([o, x, g, d], [W(o, x), W(x, g), W(g, d)], { method }), ph = phi === 'pi/2' ? Math.PI / 2 : +phi;
    let e = q.good ? 0 : NaN; if (q.good) { const Y = q.sig(d); q.r.t.forEach((t, j) => { if (t > tau + 1e-9) e = Math.max(e, Math.abs(Y[j] - Math.sin(2 * Math.PI * freq * (t - tau) + ph))); }); }
    ok(`${freq} Hz of a state, phase ${phi}, delayed by ${tau}, ${method}: right to 10⁻⁶`, e < 1e-6, e);
  }
  // d/dt of a signal made of a state, when that slope depends on the time alone: a dead zone asked for it at other instants, and the run broke off
  for (const [f, want] of [['2*u', (t) => 2 * Math.cos(9 * t)], ['u+t', (t) => Math.cos(9 * t) + 1], ['-u/4', (t) => -Math.cos(9 * t) / 4], ['mod(u,5)', (t) => Math.cos(9 * t)], ['sin(u)', (t) => Math.cos(9 * t) * Math.cos(Math.sin(9 * t) / 9)]]) {
    const s = F('cos(9*t)'), x = I(), g = fn(f), d = dv(), z = B('dz', { hi: '0.1', sym: true }), i = I(); let q; try { q = run([s, x, g, d, z, i], [W(s, x), W(x, g), W(g, d), W(d, z), W(z, i)]); } catch (e) { q = { code: String(e) }; }
    let e = q.good ? 0 : NaN; if (q.good) { const Y = q.sig(z); q.r.t.forEach((t, j) => { const v = want(t); e = Math.max(e, Math.abs(Y[j] - (v > 0.1 ? v - 0.1 : v < -0.1 ? v + 0.1 : 0))); }); }
    ok(`d/dt of ${f}, u the integral of cos 9t, in a dead zone`, e < 1e-8, q.good ? e : q.code);
  }
  // u⁰ is 1, at u = 0 too: its slope is 0
  for (const f of ['(u-0.5)^0', '(u-0.5)^(2-2)']) { const r = ramp(), g = fn(f), d = dv(), q = run([r, g, d], [W(r, g), W(g, d)]); ok(`d/dt of ${f} is 0 everywhere`, q.good && q.sig(d).every((v) => v === 0), q.code); }
  // loops: a solution far from a place where nothing changes; one that only seems to be there
  for (const [f, want] of [['min(u+1,5)', 5], ['max(u-1,-5)', -5], ['min(u+1,5e6)', 5e6]]) { const y = fn(f), q = run([y], [W(y, y)]); ok(`y = ${f}: ${want}`, q.good && Math.abs(q.end(y) - want) < 1e-9 * Math.abs(want) && !q.r.warnings.length, q.good ? q.end(y) : q.code); }
  { const a = fn('min(u1+1,5+0.1*u2)', 2), b = fn('0.5*u1+0.2*u2', 2), q = run([a, b], [W(a, a), W(b, a, 1), W(a, b), W(b, b, 1)]); near('the same with two unknowns', q.good ? q.end(a) : NaN, 16 / 3, 1e-9); }
  { const y = fn('1+0.999999999999*u'), q = run([y], [W(y, y)]); ok('a gain within 10⁻¹² of 1: a value, and the warning', q.good && Math.abs(q.end(y) / 1e12 - 1) < 1e-3 && q.r.warnings.some((w) => w.code === 'algsens'), q.good ? [q.end(y), q.r.warnings] : q.code); }
  for (const f of ['u+1', 'sqrt(1+u^2)', 'u+1/(1+abs(u))', 'u+1/(1+u^2)^0.25', 'u+exp(-u)', 'abs(u)+exp(-abs(u))']) { const y = fn(f), q = run([y], [W(y, y)]); ok(`y = ${f} has no solution: none is given`, q.code === 'algsing' || q.code === 'algconv', q.good ? q.end(y) : q.code); }
}
// ---- 20. fifth audit: steps written as decimals, ranges that hold what is calculated, the corners of a delayed signal
{
  // (the edges, counted in thousandths; half a step belongs to the step above)
  for (const how of ['floor', 'round']) for (const st of [10, 30, 70, 100, 250, 700]) for (const sign of [1, -1]) {
    const S = [], Q = [], ws = [], want = [];
    for (let j = 1; j <= 20; j++) for (const off of [0, 1e-6, -1e-6]) { const k = sign * (st * j - (how === 'round' && st % 20 === 10 ? 0 : how === 'round' ? st / 2 : 0)), s = K(String((k + off) / 1000)), q = B('quant', { how, q: String(st / 1000) }); S.push(s); Q.push(q); ws.push(W(s, q)); want.push(Math.floor((k + off + (how === 'round' ? st / 2 : 0)) / st) * st / 1000); }
    const q = run([...S, ...Q], ws), bad = Q.map((b, i) => [q.end(b), want[i]]).filter(([a, b]) => !(Math.abs(a - b) < 1e-12));
    ok(`steps of ${st / 1000}, ${how}, ${sign > 0 ? 'above' : 'below'} 0: at an edge and a millionth beside it`, !bad.length, bad.slice(0, 4));
  }
  for (const method of ['auto', 'radau', 'rk4']) for (const [u, st, how, want] of [['0.3', '0.1', 'floor', 0.3], ['0.1+0.2', '0.1', 'floor', 0.3], ['-0.07', '0.01', 'floor', -0.07], ['0.15', '0.1', 'round', 0.2], ['0.3-0.1-0.2', '0.1', 'floor', 0]]) {
    const s = F(u), q = B('quant', { q: st, how }), i = B('integ', {}), r = run([s, q, i], [W(s, q), W(q, i)], { method, h: 0.01 });
    ok(`∫ of ${u} by steps of ${st}, ${how}, ${method}: right, in few steps, without a warning`, r.good && Math.abs(r.x(i) - want) < 1e-12 && r.end(q) === want && r.r.stats.steps < 300 && !r.r.warnings.length, r.good ? [r.x(i), r.end(q), r.r.stats.steps, r.r.warnings] : r.code);
  }
  { const s = F('0.3'), f = fn('floor(u/0.1)'), i = B('integ', {}), q = run([s, f, i], [W(s, f), W(f, i)]); ok('floor in a formula is that of the machine, in few steps', q.good && Math.abs(q.x(i) - Math.floor(0.3 / 0.1)) < 1e-12 && q.r.stats.steps < 300, q.good ? [q.x(i), q.r.stats.steps] : q.code); }
  // the range of each operation holds what the operation gives, to the last digit
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, E = BQ.expr, num = () => (rnd() < 0.5 ? Math.round(rnd() * 400 - 200) / 10 : rnd() < 0.5 ? Math.round(rnd() * 400 - 200) / 100 : (rnd() - 0.5) * 1000) + 0;
  const EX = ['u+v', 'u-v', 'u*v', 'u/v', 'u^v', 'u^2', 'u^3', 'u^0.5', 'u^-1', ...Object.keys(E.FN).filter((f) => f !== 'mod').map((f) => f + (E.FN[f][0] === 1 ? '(u)' : '(u,v)'))];
  for (const src of EX) {
    let bad = null;
    for (let k = 0; k < 600 && !bad; k++) {
      const P = [num(), num()], w = k % 2 ? 0.1 * rnd() : 0, at = { th: 0 }, V = (i) => Object.assign((c) => P[i] + (i ? 0 : c.th * w), { iv: () => Float64Array.of(P[i], P[i] + (i ? 0 : w), i ? 0 : w, i ? 0 : w) });
      const f = E.compile(E.parse(src), (n) => V(n === 'u' ? 0 : 1), { zc: () => {} }), R = Array.from(f.iv(0, 1));
      for (const th of [0, 1, rnd()]) { at.th = w ? th : 0; const v = f(at); if (Number.isFinite(v) && !(v >= R[0] && v <= R[1])) bad = [P, w, th, v, R]; }
    }
    ok(`the range of ${src} holds its values`, !bad, bad);
  }
  // the corners of a signal come out of a delay where they are: a triangle shorter than a step is not gone over
  const TRI = 't,y\n0,0\n0.24107,0\n0.24127,2\n0.24137,0\n1,0';
  for (const [method, h] of [['auto'], ['radau'], ['rk4', 0.001], ['euler', 0.0001]]) for (const taus of [[0.125], [0.12345], [0.1, 0.0333]]) {
    const s = B('src', { kind: 'fichier', data: TRI, how: 'lin' }), D = taus.map((v) => B('tdelay', { tau: String(v) })), i = B('integ', {}), ch = [s, ...D, i], q = run(ch, ch.slice(1).map((b, k) => W(ch[k], b)), { method, h });
    near(`∫ of a triangle 0.3 ms long, delayed by ${taus.join(' then ')}, ${method}`, q.good ? q.x(i) : NaN, 3e-4, method === 'euler' ? 2e-4 : 1e-9);
  }
// (the corners of a signal of a state, where two points surround each: whatever the last digits say, which are not the same in every version of the machine)
  {
    const over = []; let worst = 0;
    for (let k = 0; k < 40; k++) {
      const w = 20 * (1 + k * 5e-3) + (k % 7) * 0.37, tau = 0.1234 + k * 5e-4, o = K(1), x = B('integ', {}), a = fn(`abs(sin(${w}*u))`), d = B('tdelay', { tau: String(tau) }), i = B('integ', {}), q = run([o, x, a, d, i], [W(o, x), W(x, a), W(a, d), W(d, i)], { tEnd: 5 });
      const T = w * (5 - tau), n = Math.floor(T / Math.PI), e = q.good ? Math.abs(q.x(i) - (2 * n + 1 - Math.cos(T - n * Math.PI)) / w) : Infinity; worst = Math.max(worst, e); if (!(e < 2e-5)) over.push([w, tau, e]);
    }
    ok('∫ of |sin| of a state, delayed, 40 times', !over.length, [worst, over.slice(0, 4)]);
  }
  { const s = B('src', { kind: 'trapeze', low: '0', high: '1', t0: '0', tr: '0.5', pw: '0', tf: '0.5', T: '1' }), a = fn('u1+0.5*u2+0.5*u3', 3), d = B('tdelay', { tau: '0.137' }), e = B('tdelay', { tau: '0.1531' }), i = B('integ', {}), q = run([s, a, d, e, i], [W(s, a), W(d, a, 1), W(e, a, 2), W(a, d), W(a, e), W(a, i)], { tEnd: 40 }); ok('two echoes that never fade: the corners they make do not hold the run up', q.good && q.r.stats.steps < 60000, q.good ? q.r.stats : q.code); }
}
console.log(fails ? fails + ' FAILED of ' + count : 'solver: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
