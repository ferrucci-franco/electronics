/* What an audit of the solver found on 1 January 2027 (docs/CAHIER_BLOQUITOS.md, §11.2), and around each fault the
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
  ok('a source too fast for the run is said, not simulated anyhow', counter(sine(1e6), null, { tEnd: 10 }) === 'toofast');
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
console.log(fails ? fails + ' FAILED of ' + count : 'solver: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
