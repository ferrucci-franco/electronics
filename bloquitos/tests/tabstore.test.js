/* The diagrams the browser keeps, when several pages are open (js/tabstore.js): node tests/tabstore.test.js */
'use strict';
const T = require('../js/tabstore.js');
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };
const M = (name, x) => ({ app: 'bloquitos', name, blocks: [{ id: 'b1', x: x || 0 }] });
/** A page of the app: it reads the list when it opens, and saves. */
let store = null;
const page = () => {
  const r = T.read(store), p = { gone: new Map(), at: r.active, tabs: r.items.map((q) => ({ sid: q.id, seen: q.json, saved: q.json, m: JSON.parse(q.json) })) };
  p.save = () => { for (const t of p.tabs) t.json = JSON.stringify(t.m); store = T.merge(store, p.tabs, p.gone, p.at); };
  p.add = (m) => { p.tabs.push({ m }); p.at = p.tabs.length - 1; };
  p.close = (k) => { const t = p.tabs.splice(k, 1)[0]; p.gone.set(t.sid, t.seen); p.at = 0; };
  return p;
};
const names = () => JSON.parse(store).tabs.map((m) => m.name + (m.blocks[0].x ? m.blocks[0].x : '')).join(' ');

// what happened on the phone: a page left open behind saves after the buck was opened in another one
store = JSON.stringify({ active: 0, tabs: [M('masse')] });                // (a list of the version before)
const A = page(), B = page(); A.save();
B.add(M('buck')); B.save();
ok('a diagram opened in a second page', names() === 'masse buck', names());
A.save();
ok('the first page saves: the diagram of the second is kept', names() === 'masse buck', names());
A.tabs[0].m.blocks[0].x = 5; A.save();
ok('… also when it has changed its own', names() === 'masse5 buck', names());
B.tabs[1].m.blocks[0].x = 7; B.save();
ok('the second page saves its own, and does not put back the old version of the other', names() === 'masse5 buck7', names());
ok('opened anew: all of it', page().tabs.length === 2);
B.tabs[0].m.blocks[0].x = 9; B.save();
ok('the same diagram changed in both pages: both are kept', names() === 'masse9 buck7 masse5', names());
A.tabs[0].m.blocks[0].x = 6; A.save(); B.save();
ok('… and each page goes on with its own, without more copies', names() === 'masse9 buck7 masse6', names());
// closing
B.close(1); B.save();
ok('a diagram closed here goes', names() === 'masse9 masse6', names());
B.save(); ok('… and stays closed', names() === 'masse9 masse6', names());
{ store = null; const P = page(); P.add(M('a')); P.add(M('b')); P.save(); const Q = page(); Q.tabs[1].m.blocks[0].x = 3; Q.save(); P.close(1); P.save(); ok('closed here, but changed since in another page: kept', names() === 'a b3', names()); }
// a list written by a page that still runs the version before: no ids
{ store = null; const P = page(); P.add(M('a')); P.save(); const o = JSON.parse(store); store = JSON.stringify({ active: 0, tabs: [...o.tabs, M('c')] }); P.save(); ok('a list without ids: nothing twice, nothing lost', names() === 'a c', names()); }
{ store = 'not a list'; const P = page(); P.add(M('a')); P.save(); ok('a list that cannot be read: written anew', names() === 'a'); }
{ store = JSON.stringify({ active: 1, tabs: [{ app: 'bloquitos', name: 'x', blocks: [] }, M('a')] }); const P = page(); ok('the one on the page', P.at === 1); P.close(0); P.at = 0; P.save(); ok('an empty diagram is not kept for another page', names() === 'a'); }
ok('the ids are beside the diagrams, never in them', JSON.parse(store).tabs.every((m) => !('sid' in m) && !('id' in m)) && JSON.parse(store).ids.length === 1);
console.log(fails ? fails + ' FAILED of ' + count : 'tabstore: ' + count + ' checks passed');
process.exitCode = fails ? 1 : 0;
