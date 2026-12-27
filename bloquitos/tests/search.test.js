// Looking for a block by its name (js/search.js): what the index holds, what a text finds and in which order.
// Run: node tests/search.test.js
'use strict';
for (const f of ['expr', 'units', 'params', 'blocks', 'eig', 'engine', 'i18n']) require('../js/' + f + '.js');
globalThis.TextNote = require('../js/textnote.js');
const SE = require('../js/search.js'), BQ = globalThis.BQ;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const keys = (q, lang) => SE.find(q, lang).map((e) => e.key);
const first = (q, lang) => keys(q, lang)[0];

// --- the index
const all = SE.entries(), n = BQ.blocks.FAMILIES.reduce((s, f) => s + BQ.blocks.PALETTE[f].length, 0);
ok('every cell of the palette can be found, and the Text block', all.length === n + 1 && all[all.length - 1].note === true, [all.length, n]);
ok('no key twice', new Set(all.map((e) => e.key)).size === all.length);
ok('every block has other names, and no other name is left for a block that is gone', all.every((e) => SE.ALIAS[e.key]) && Object.keys(SE.ALIAS).every((k) => all.some((e) => e.key === k)), [all.filter((e) => !SE.ALIAS[e.key]).map((e) => e.key), Object.keys(SE.ALIAS).filter((k) => !all.some((e) => e.key === k))]);
ok('the other names are written as they are compared: small letters, no accent', Object.values(SE.ALIAS).every((a) => a === SE.norm(a)), Object.entries(SE.ALIAS).filter(([, a]) => a !== SE.norm(a)).map((x) => x[0]));
ok('no text: every block, in the order of the palette', JSON.stringify(keys('')) === JSON.stringify(all.map((e) => e.key)) && keys('   ').length === all.length);
BQ.missing.clear();
for (const e of all) for (const l of ['fr', 'en', 'es']) SE.label(e, l);
ok('every name exists in the three languages', BQ.missing.size === 0, [...BQ.missing]);

// --- a block answers by its own name, in the three languages, whatever the language of the page
for (const e of all) for (const l of ['fr', 'en', 'es']) {
  const name = SE.label(e, l), same = all.filter((x) => SE.norm(SE.label(x, l)) === SE.norm(name)).map((x) => x.key);
  ok(`« ${name} » (${l}) finds its block first`, same.includes(first(name, l)), [e.key, keys(name, l).slice(0, 3)]);
  for (const page of ['fr', 'en', 'es']) ok(`« ${name} » typed on a page in ${page} finds its block`, keys(name, page).includes(e.key), e.key);
}
// --- accents, capitals, beginnings of words
ok('no accent needed', first('echelon', 'fr') === 'src:echelon' && first('integrateur', 'fr') === 'integ' && first('saturacion', 'es') === 'sat');
ok('capitals do not count', first('INTEGR', 'en') === 'integ' && first('ÉCHELON', 'fr') === 'src:echelon');
ok('the beginning of a name is enough', first('integ', 'es') === 'integ' && first('satu', 'en') === 'sat' && first('gan', 'es') === 'gain');
ok('the beginning of a word inside a name', keys('transf', 'es').includes('tf') && keys('hyst', 'en')[0] === 'relay' && keys('umbral', 'es')[0] === 'seuil');
ok('« retard »: the three delays, the pure one first', JSON.stringify(keys('retard', 'fr').slice(0, 3)) === JSON.stringify(['tdelay', 'delay', 'delayn']), keys('retard', 'fr'));
ok('« delay » on a page in Spanish finds them too', ['tdelay', 'delay', 'delayn'].every((k) => keys('delay', 'es').includes(k)), keys('delay', 'es'));
// --- the other names
for (const [q, k] of [['1/s', 'integ'], ['if', 'commut'], ['limit', 'sat'], ['pwm', 'src:creneau'], ['dirac', 'src:impulsion'], ['zoh', 'zoh'], ['z^-1', 'delay'], ['lookup', 'table'], ['clamp', 'sat'], ['schmitt', 'relay'], ['coulomb', 'fric'], ['mux', 'commut'], ['d/dt', 'deriv'], ['latex', 'note'], ['nota', 'note'], ['+', 'sum'], ['abcd', 'ss'], ['tiempo muerto', 'tdelay'], ['dead time', 'tdelay'], ['temps mort', 'tdelay'], ['random', 'src:bruit'], ['setpoint', 'src:echelon']])
  ok(`« ${q} » finds ${k} first`, first(q, 'en') === k, keys(q, 'en').slice(0, 4));
ok('there is no PID block: its name leads to what it is made of', ['gain', 'integ', 'deriv'].every((k) => keys('pid', 'es').includes(k)), keys('pid', 'es'));
ok('the name of a family lists its blocks', JSON.stringify(keys('fuentes', 'es')) === JSON.stringify(all.filter((e) => e.fam === 'src').map((e) => e.key)) && keys('discret', 'fr').length === BQ.blocks.PALETTE.disc.length, [keys('fuentes', 'es'), keys('discret', 'fr')]);
ok('the name of the page comes before the same word of another language', first('constante', 'es') === 'src:constante' && first('sign', 'en') === 'sign');
// --- every word must be found; nothing found is said
ok('two words: both must be found', JSON.stringify(keys('retardo puro', 'es')) === JSON.stringify(['tdelay']) && keys('retardo zzz', 'es').length === 0, keys('retardo puro', 'es'));
ok('nothing answers nonsense', keys('xyzzy', 'en').length === 0 && keys('q', 'en').length === 0);
ok('one letter finds only what begins with it or is called so', keys('k', 'en')[0] === 'gain' && keys('s', 'es').every((k) => /^s/.test(SE.norm(SE.label(all.find((e) => e.key === k), 'es'))) || ['fr', 'en'].some((l) => SE.norm(SE.label(all.find((e) => e.key === k), l)).split(/[\s/]+/).some((w) => w.startsWith('s')))), keys('s', 'es'));

console.log(fails ? `${fails} FAILED of ${count}` : `search: ${count} checks passed`);
process.exit(fails ? 1 : 0);
