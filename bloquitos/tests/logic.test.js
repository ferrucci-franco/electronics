/* AND, OR, XOR, NOT in the expressions (js/expr.js): their order, the signs that mean the same, and the diagrams that
 * have a parameter or a signal with one of these names, which are read as before.
 *   node tests/logic.test.js */
'use strict';
globalThis.BQ = globalThis.BQ || {};
const BQ = require('../js/expr.js');
require('../js/units.js'); require('../js/params.js');
const B = globalThis.BQ, E = BQ.expr;
let n = 0, bad = 0;
const ok = (name, cond, info) => { n++; if (!cond) { bad++; console.log('FAIL ' + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); } };
const shape = (x) => JSON.stringify(x, (k, v) => (k === 's' || k === 'e' ? undefined : v));
const both = (src, vals) => {
  const ast = E.parse(src), st = E.evalStatic(ast, (k) => { if (!(k in vals)) throw { code: E.nameErr(k, 'undef') }; return { s: vals[k], d: E.D0 }; }).s;
  const f = E.compile(ast, (k) => (c) => c[k])(vals);
  return st === f ? st : 'static ' + st + ', compiled ' + f;
};
const code = (src, vals) => { try { both(src, vals || {}); return ''; } catch (e) { return e.code; } };
const same = (a, b) => ok(a + '  is  ' + b, shape(E.parse(a)) === shape(E.parse(b)), [shape(E.parse(a)), shape(E.parse(b))]);

// ---- the four tables
for (const a of [0, 1]) for (const b of [0, 1]) {
  const v = { a, b };
  ok('AND ' + a + b, both('a AND b', v) === (a & b)); ok('OR ' + a + b, both('a OR b', v) === (a | b));
  ok('XOR ' + a + b, both('a XOR b', v) === (a ^ b)); ok('NOT ' + a, both('NOT a', v) === 1 - a);
}
ok('a value that is not 0 is true', both('a XOR b', { a: 2, b: 5 }) === 0 && both('a AND b', { a: 2, b: 5 }) === 1);

// ---- the same as the signs, capitals or not; the order
same('u > 0 AND u < 3', 'u > 0 && u < 3'); same('u > 0 and u < 3', 'u > 0 && u < 3'); same('u < 0 Or u > 3', 'u < 0 || u > 3');
same('NOT (u > 3)', '!(u > 3)'); same('NOT u > 3', '!(u > 3)'); same('NOT a AND b', '(!a) && b'); same('NOT NOT a', '!(!a)'); same('NOT(a)', '!a');
same('a OR b AND c', 'a || (b && c)'); same('a XOR b AND c', 'a XOR (b && c)'); same('a OR b XOR c', 'a || (b XOR c)'); same('a XOR b OR c', '(a XOR b) || c');
same('(a>1)AND(b>1)', 'a > 1 && b > 1'); same('a == 1 AND NOT b == 1', 'a == 1 && !(b == 1)'); same('2*NOT (a > 3)', '2*(!(a > 3))');
same('[(a AND b), c]', '[a && b, c]'); same('max(a OR b, c)', 'max(a || b, c)');
// (the signs themselves: as they were)
ok('« ! » is still tighter than a comparison', both('!u > 3', { u: 5 }) === 0 && both('NOT u > 3', { u: 2 }) === 1);

// ---- diagrams that have these names
const V = { or: 2, and: 3, not: 4, NOT: 5, xor: 6, a: 1 };
for (const [src, v] of [['or + 1', 3], ['2*and', 6], ['not*2', 8], ['not - 1', 3], ['not -1', 3], ['-NOT', -5], ['xor > 5', 1], ['(or)', 2], ['not', 4], ['or^2 + and', 7], ['or && not', 1], ['max(or, and)', 3], ['or OR and', 1], ['a AND or > 1', 1]]) ok('a name: ' + src, both(src, V) === v, both(src, V));
ok('a matrix row without commas keeps its elements', E.parse('[a or b]').rows[0].length === 3 && E.parse('[not (a)]').rows[0].length === 2 && E.parse('[a or b; 1 2 3]').rows[0].length === 3);
const P = B.params.build('or = 2\nx = or*3\ny = (x > 1) AND (or > 1)'), L = P.Ls[0];
ok('a parameter with such a name: it works, and it is said', P.nErr === 0 && P.vals.get('x').s === 6 && P.vals.get('y').s === 1 && L.warns.length === 1 && L.warns[0].code === 'wordname', [P.nErr, L.warns]);

// ---- the errors say where the word goes
for (const [src, c] of [['OR(a, a)', 'wordop'], ['AND a', 'wordop'], ['a + OR', 'wordop'], ['2*NOT a', 'wordnot'], ['a NOT a', 'wordnot'], ['NOT', 'wordnot'], ['a AND', 'incomplete'], ['NOT ()', 'incomplete']]) ok('error: ' + src, code(src, { a: 1 }) === c, code(src, { a: 1 }));
ok('the names used are not the operators', [...E.idsOf(E.parse('NOT a OR b AND c XOR d'))].join() === 'a,b,c,d');

// ---- the instants where the solver stops
{ const G = []; E.compile(E.parse('t > 1 XOR NOT (t < 3)'), (k) => (c) => c[k], { zc: (g) => G.push(g) }); const at = (t) => G.map((g) => Math.sign(g({ t }))); ok('a comparison inside XOR and NOT stops the solver', at(0.9).join() !== at(1.1).join() && at(2.9).join() !== at(3.1).join()); }

console.log(bad ? bad + ' FAILED of ' + n : 'AND, OR, XOR, NOT: ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
