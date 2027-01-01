// The keyboard shortcuts of the diagram (js/keys.js): which letter gives which block, and when they do nothing.
// The same keys in a real page, with the pointer and the panel: tests/ui.check.js, « keys: ».
// Run: node tests/keys.test.js
'use strict';
for (const f of ['expr', 'units', 'params', 'blocks', 'eig', 'engine', 'i18n']) require('../js/' + f + '.js');
globalThis.TextNote = require('../js/textnote.js');
const SE = require('../js/search.js'), BQ = globalThis.BQ;
// a page reduced to what the module looks at: its listeners, the element that has the keyboard
const on = {}, body = {};
globalThis.document = { body, activeElement: body, addEventListener: (type, f) => (on[type] = on[type] || []).push(f) };
require('../js/keys.js');
const K = BQ.keys;
let fails = 0, count = 0, log = [];
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
BQ.app = { pointerSpot: () => ({ p: { x: 12, y: 34 } }) };
// (held, the space bar moves the view: hand(false) says whether it was let go without moving)
let held = false, moved = false;
BQ.editor = { fit: () => log.push('fit'), hand: (on) => { const h = held; held = on; return h && !on && !moved; } };
SE.put = (e, p) => log.push((e.note ? 'note' : e.type + (e.preset.kind ? ':' + e.preset.kind : '')) + '@' + p.x + ',' + p.y);
K.help = () => log.push('help');
K.init();
const key = (k, o) => { log = []; const e = Object.assign({ key: k, shiftKey: false, altKey: false, repeat: false }, o); const used = K.press(e, !!(o && o.mod), k.toLowerCase()); (on.keyup || []).forEach((f) => f({ key: k })); return (used ? 'used ' : 'free ') + log.join(' '); };
const el = (zone) => ({ closest: (sel) => (sel.split(', ').includes(zone) ? {} : null) });
const go = (type, zone, pointerType) => on[type].forEach((f) => f({ target: el(zone), pointerType: pointerType || 'mouse' }));

// --- the letters: these ones, in every language (Franco, 29/12/2026: the same in the three)
const WANT = { I: 'integ', G: 'gain', S: 'sum', P: 'prod', C: 'src:constante', E: 'src:echelon', U: 'fn', B: 'ifelse', D: 'deriv', L: 'sat', T: 'tf', Q: 'ss', N: 'note' };
go('pointermove', '#cv');
for (const lang of ['fr', 'en', 'es']) {
  BQ.lang = lang;
  for (const [k, b] of Object.entries(WANT)) {
    ok(`${lang}: ${k} puts ${b} down where the pointer is`, key(k.toLowerCase()) === `used ${b}@12,34`, key(k.toLowerCase()));
    ok(`${lang}: ${k} with Caps Lock too`, key(k) === `used ${b}@12,34`, key(k));
  }
}
ok('no letter more, none twice', K.BLOCKS.length === Object.keys(WANT).length && new Set(K.BLOCKS.map((q) => q[0])).size === K.BLOCKS.length);
const all = SE.entries();
ok('every letter gives a block of the palette', K.BLOCKS.every(([, ty, p]) => all.some((e) => (ty ? e.type === ty && (ty !== 'src' || e.preset.kind === p.kind) : e.note))));
for (const e of all) { const w = Object.keys(WANT).find((k) => WANT[k] === (e.note ? 'note' : e.type === 'src' ? 'src:' + e.preset.kind : e.type)) || ''; ok(`the palette says « ${w} » for ${e.key}`, K.of(e) === w, K.of(e)); }
for (const k of 'rfahjkmovwxyz0123456789'.split('')) ok(`« ${k} » is left alone (R turns a block, F is the full screen)`, key(k) === 'free ', key(k));

// --- the space bar and the list
ok('the space bar shows the whole diagram', key(' ') === 'used fit');
moved = true; ok('… not when it was held to move the view', key(' ') === 'used '); moved = false;
ok('held down, once', key(' ', { repeat: true }) === 'used ' && key('i', { repeat: true }) === 'used ');
ok('« ? » opens the list (Shift is part of it on many keyboards)', key('?', { shiftKey: true }) === 'used help');
ok('Ctrl, Alt or Shift with a letter is not a shortcut of a block', ['s', 'c', 'd'].every((k) => key(k, { mod: true }) === 'free ' && key(k, { altKey: true }) === 'free ' && key(k, { shiftKey: true }) === 'free '));

// --- only while one works on the diagram
for (const z of ['#panel', '#plots', '#dock']) { go('pointermove', z); ok(`pointer over ${z}: nothing`, key('i') === 'free ' && key(' ') === 'free ', [key('i'), key(' ')]); }
go('pointerdown', '#panel'); go('pointermove', '#pal'); ok('over the palette after a click in the panel: nothing', key('i') === 'free ' && key(' ') === 'free ');
go('pointermove', '#cv'); go('pointerdown', '#cv'); go('pointermove', '#pal'); ok('over the palette after a click on the diagram: they work', key('i') === 'used integ@12,34');
go('pointerdown', '#plots', 'touch'); ok('a tablet with a keyboard, the plots touched last: nothing', key('g') === 'free ');
go('pointerdown', '#cv', 'touch'); ok('… the diagram touched last: they work', key('g') === 'used gain@12,34');

// --- the space bar and the button that has the keyboard
let blurred = 0; document.activeElement = { blur: () => { blurred++; } };
ok('a button clicked last lets the keyboard go, and is not pressed again', key(' ') === 'used fit' && blurred === 1);
on.keydown.forEach((f) => f({ key: 'Tab' })); ok('a button reached with Tab: the space bar is for it', key(' ') === 'free ' && blurred === 1);
go('pointerdown', '#cv'); ok('… until the next click', key(' ') === 'used fit');

// --- the texts of the list
BQ.missing.clear();
for (const l of ['fr', 'en', 'es']) { BQ.lang = l; for (const k of ['m_keys', 'k_note', 'k_blocks', 'k_diag', 'k_tip', 'key_space', 'key_del', 'key_esc', 'k_fit', 'k_find', 'k_rot', 'k_flip', 'k_full', 'k_del', 'k_move', 'k_dup', 'k_copy', 'k_all', 'k_undo', 'k_esc', 'k_help']) BQ.t(k, 'I'); }
ok('every text exists in the three languages', BQ.missing.size === 0, [...BQ.missing]);
BQ.lang = 'es'; ok('« atajo: I » in the palette', K.tip({ type: 'integ', preset: {} }) === ' (atajo: I)' && K.tip({ type: 'abs', preset: {} }) === '');

console.log(fails ? `${fails} FAILED of ${count}` : `keyboard shortcuts: ${count} checks passed`);
process.exit(fails ? 1 : 0);
