/* « Ouvrir dans unditas » (js/unditas.js): what is sent, and what each answer of unditas asks for.
 * node tests/unditas.test.js      (the exchange itself, in a browser: tests/ui.check.js) */
'use strict';
const U = require('../js/unditas.js');
let count = 0, fails = 0;
const ok = (name, c, info) => { count++; if (c !== true) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok('unditas is the published site, and nothing else', U.ORIGIN === 'https://www.unditas.com');
ok('the message unditas reads (its docs/open-from-another-app.md)', same(U.message('a1', 'Masse_k.csv', 't\r\n0'), { type: 'unditas:open', v: 1, id: 'a1', name: 'Masse_k.csv', text: 't\r\n0' }));

const wait = { id: 'a1', phase: 'wait' }, step = (p, ev) => U.next(p, ev);
// nothing is being sent: nothing to do, whatever arrives
for (const type of ['unditas:ready', 'unditas:received', 'unditas:loaded', 'unditas:error', 'timeout']) ok('nothing pending, ' + type + ': nothing', same(step(null, { type, id: 'a1' }), { p: null, do: [] }));
// the ordinary course: ready → the file is sent; received; loaded
{
  let r = step(wait, { type: 'unditas:ready', v: 1 });
  ok('ready: the file is sent, and is still pending', same(r, { p: wait, do: ['post'] }));
  r = step(r.p, { type: 'unditas:received', id: 'a1' });
  ok('received: it arrived', same(r, { p: { id: 'a1', phase: 'received' }, do: ['sent'] }));
  ok('received twice: said once', same(step(r.p, { type: 'unditas:received', id: 'a1' }).do, []));
  ok('the time limit no longer counts', same(step(r.p, { type: 'timeout' }), { p: r.p, do: [] }));
  // the page of unditas reloaded itself after it had the file: it says ready again, and gets the file again
  ok('ready again before « loaded »: sent again', same(step(r.p, { type: 'unditas:ready' }), { p: r.p, do: ['post'] }));
  r = step(r.p, { type: 'unditas:loaded', id: 'a1', name: 'Masse_k (2).csv' });
  ok('loaded: done, nothing pending', same(r, { p: null, do: ['loaded'] }));
}
ok('loaded with no « received » before it (the answer was lost): both are said', same(step(wait, { type: 'unditas:loaded', id: 'a1' }), { p: null, do: ['sent', 'loaded'] }));
{ // a big file: unditas had it and starts again, its tab ran out of memory. Sent again, it would close again
  const big = { id: 'a1', phase: 'wait', big: true };
  ok('a big file is sent like any other', same(step(big, { type: 'unditas:ready' }).do, ['post']));
  ok('unditas closed while it opened a big file: not sent again, and said', same(step(step(big, { type: 'unditas:received', id: 'a1' }).p, { type: 'unditas:ready' }), { p: null, do: ['fail:heavy'] }));
}
{ // a file with its numbers, and an unditas that takes them or not
  const A = { type: 'unditas:ready', v: 1, accepts: ['blob', 'columns'] }, old = { type: 'unditas:ready', v: 1 }, was = (light) => ({ id: 'a1', phase: 'received', big: true, columns: true, light });
  ok('« ready » says whether it takes them', U.takes(A) && !U.takes(old) && !U.takes({ accepts: ['blob'] }) && !U.takes({ accepts: 'blob columns' }));
  ok('an old page closed on the text, the new one takes the numbers: sent again', same(step(was(false), A).do, ['post']));
  ok('… still the old one: said', same(step(was(false), old).do, ['fail:heavy']));
  ok('closed on the numbers: not sent again, said', same(step(was(true), A), { p: null, do: ['fail:heavy'] }));
}
// unditas does not answer: said, the file stays pending, and what comes late is still taken
{
  let r = step(wait, { type: 'timeout' });
  ok('no answer in time: said, and the file is kept', same(r, { p: { id: 'a1', phase: 'silent' }, do: ['fail:silent'] }));
  ok('… said once', same(step(r.p, { type: 'timeout' }).do, []));
  ok('… a late ready still gets the file', same(step(r.p, { type: 'unditas:ready' }).do, ['post']));
  r = step(r.p, { type: 'unditas:received', id: 'a1' });
  ok('… and a late « received » takes the notice back', same(r, { p: { id: 'a1', phase: 'received' }, do: ['sent'] }));
}
// unditas could not open it
ok('error: said, nothing pending', same(step(wait, { type: 'unditas:error', id: 'a1', reason: 'failed' }), { p: null, do: ['fail:error'] }));
ok('error after « received »', same(step({ id: 'a1', phase: 'received' }, { type: 'unditas:error', id: 'a1', reason: 'failed' }), { p: null, do: ['fail:error'] }));
// answers about a file sent before do not touch the one being sent
for (const type of ['unditas:received', 'unditas:loaded', 'unditas:error']) ok('an answer about another file (' + type + '): nothing', same(step(wait, { type, id: 'old' }), { p: wait, do: [] }));
ok('a message of a kind not known: nothing', same(step(wait, { type: 'unditas:later', id: 'a1' }), { p: wait, do: [] }));
ok('twenty seconds before saying that unditas does not answer', U.SILENT_MS === 20000);

// where a file goes: the tab this page opened, or the page that opened unditas last is asked
ok('no unditas anywhere: a tab is opened', U.route(false, null, 'me') === 'open');
ok('this page has its tab: used, whoever else has one', U.route(true, 'other', 'me') === 'open' && U.route(true, 'me', 'me') === 'open');
ok('another page has it: asked first', U.route(false, 'other', 'me') === 'ask');
ok('this page had it, and was loaded again: found by its name', U.route(false, 'me', 'me') === 'open');
ok('asked for less than a second: the click still allows a new tab after that', U.ASK_MS < 1000);

console.log(fails ? fails + ' FAILED of ' + count : 'unditas: ' + count + ' checks passed');
process.exit(fails ? 1 : 0);
