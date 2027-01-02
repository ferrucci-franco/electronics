// Looking for a block by its name (js/search.js): what the index holds, what a text finds and in which order.
// Run: node tests/search.test.js
'use strict';
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n']) require('../js/' + f + '.js');
require('../library/ds46.js'); require('../library/std.js');
globalThis.TextNote = require('../js/textnote.js');
const SE = require('../js/search.js'), BQ = globalThis.BQ;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const own = (e) => e.key !== 'sub' || e.preset.lib === 'new';      // (not a block of a library: they are tried apart)
const keys = (q, lang) => SE.find(q, lang).filter(own).map((e) => e.key);
const first = (q, lang) => keys(q, lang)[0];

// --- the index
// (a library put away, « away » in its file, is not found; then taken out, for the checks of those that are shown)
ok('a library put away is not found', BQ.library.ds46.away !== true || (!SE.entries().some((e) => e.preset && /^ds46/.test(e.preset.lib || '')) && !SE.find('hidraulica', 'es').length));
delete BQ.library.ds46.away; SE.reset();
const whole = SE.entries(), libs = whole.filter((e) => e.key === 'sub' && e.preset.lib !== 'new'), all = whole.filter((e) => !libs.includes(e)), n = BQ.blocks.FAMILIES.reduce((s, f) => s + BQ.blocks.PALETTE[f].length, 0);
ok('every cell of the palette can be found, the Text block and the empty box', all.length === n + 2 && all[n].note === true && all[n + 1].type === 'sub', [all.length, n]);
ok('and every block of the libraries, by its name in the three languages and by the name of its group', libs.length >= 5 && libs.every((e) => ['fr', 'en', 'es'].every((l) => SE.find(SE.label(e, l), 'fr').some((x) => x.preset === undefined ? false : JSON.stringify(x.preset) === JSON.stringify(e.preset)))) && SE.find('hidraulica', 'es').length === 2, libs.map((e) => SE.label(e, 'es')));
ok('the ports of a box are found only inside one', !all.some((e) => e.type === 'inp'));
ok('no key twice', new Set(all.map((e) => e.key)).size === all.length);
ok('every block has other names, and no other name is left for a block that is gone', all.every((e) => SE.ALIAS[e.key]) && Object.keys(SE.ALIAS).every((k) => k === 'inp' || k === 'outp' || all.some((e) => e.key === k)), [all.filter((e) => !SE.ALIAS[e.key]).map((e) => e.key), Object.keys(SE.ALIAS).filter((k) => !all.some((e) => e.key === k))]);
ok('the other names are written as they are compared: small letters, no accent', Object.values(SE.ALIAS).every((a) => a === SE.norm(a)), Object.entries(SE.ALIAS).filter(([, a]) => a !== SE.norm(a)).map((x) => x[0]));
ok('no text: every block, in the order of the palette', JSON.stringify(SE.find('').map((e) => e.key)) === JSON.stringify(whole.map((e) => e.key)) && keys('   ').length === all.length);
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
for (const [q, k] of [['1/s', 'integ'], ['if', 'ifelse'], ['sinon', 'ifelse'], ['piecewise', 'ifelse'], ['rate limiter', 'rate'], ['backlash', 'play'], ['adc', 'quant'], ['csv', 'src:fichier'], ['stairs', 'src:tableau'], ['signal builder', 'src:tableau'], ['controller', 'std/pid'], ['windup', 'std/pid'], ['pwm', 'src:creneau'], ['dirac', 'src:impulsion'], ['zoh', 'zoh'], ['z^-1', 'delay'], ['lookup', 'table'], ['clamp', 'sat'], ['schmitt', 'relay'], ['coulomb', 'fric'], ['mux', 'commut'], ['d/dt', 'deriv'], ['latex', 'note'], ['nota', 'note'], ['+', 'sum'], ['abcd', 'ss'], ['tiempo muerto', 'tdelay'], ['dead time', 'tdelay'], ['temps mort', 'tdelay'], ['random', 'src:bruit'], ['setpoint', 'src:echelon']])
  ok(`« ${q} » finds ${k} first`, first(q, 'en') === k, keys(q, 'en').slice(0, 4));
ok('« limit »: the two blocks that limit', JSON.stringify(keys('limit', 'en').slice(0, 2).sort()) === JSON.stringify(['rate', 'sat']), keys('limit', 'en'));
ok('« pid »: the two PID first, then what one is made of', JSON.stringify(keys('pid', 'es').slice(0, 2)) === JSON.stringify(['std/pid', 'std/pidz']) && ['gain', 'integ', 'deriv'].every((k) => keys('pid', 'es').includes(k)), keys('pid', 'es'));
ok('the name of a family lists its blocks', JSON.stringify(keys('fuentes', 'es')) === JSON.stringify(all.filter((e) => e.fam === 'src').map((e) => e.key)) && keys('discret', 'fr').length === BQ.blocks.PALETTE.disc.length, [keys('fuentes', 'es'), keys('discret', 'fr')]);
ok('the name of the page comes before the same word of another language', first('constante', 'es') === 'src:constante' && first('sign', 'en') === 'sign');
// --- a function of the expressions (js/expr.js) is no block: its name leads to the blocks in which it is written
const FN = Object.keys(BQ.expr.FN), W = SE.WRITTEN, why = (q, lang) => SE.find(q, lang).filter(own).map((e) => SE.why(e, lang));
ok('the blocks in which an expression is written exist, the Function block first', W[0] === 'fn' && W.length === new Set(W).size && W.every((k) => all.some((e) => e.key === k)), W);
{ // (each of them does take every function: a diagram of the three, written with it, is accepted by the engine)
  const call = (f, x) => f + '(' + (BQ.expr.FN[f][0] === 2 ? x + ', 2' : x) + ')';
  const WRITE = { fn: (f) => ['fn', { f: call(f, 'u') }], ifelse: (f) => ['ifelse', { c1: 'u > 0', y1: call(f, 'u'), els: '0' }], 'src:formule': (f) => ['src', { kind: 'formule', fx: call(f, 't') }], ss: (f) => ['ss', { mode: 'nl', in: 'u', out: 'x', nl: "x' = -x + " + call(f, 'u') + '\nx(0) = 0' }] };
  ok('each of them has its proof here', W.every((k) => WRITE[k]) && Object.keys(WRITE).length === W.length, W);
  for (const k of W.filter((q) => WRITE[q])) {
    const bad = FN.filter((f) => {
      const src = Object.assign(BQ.blocks.create('src', k === 'src:formule' ? WRITE[k](f)[1] : { kind: 'sinus' }), { id: 'a' }), blocks = [src], wires = [];
      if (k !== 'src:formule') { blocks.push(Object.assign(BQ.blocks.create(...WRITE[k](f)), { id: 'b' })); wires.push({ from: ['a', 0], to: ['b', 0] }); }
      const r = BQ.engine.compile({ blocks, wires, params: '', sim: { tEnd: 1 } });
      return !r.sys || (r.errors || []).length > 0;
    });
    ok(`every function of the language is accepted in ${k}`, bad.length === 0, bad);
  }
}
for (const f of ['log', 'log10', 'exp', 'tan', 'atan', 'cos', 'sqrt', 'ln', 'atan2', 'floor'])
  ok(`« ${f} » leads to the blocks in which it is written, in their order, and says so`, ['fr', 'en', 'es'].every((l) => JSON.stringify(keys(f, l).filter((k) => W.includes(k))) === JSON.stringify(W) && SE.find(f, l).filter((e) => W.includes(e.key)).every((e) => SE.why(e, l).endsWith(': ' + f + '(…)'))), [keys(f, 'es'), why(f, 'es')]);
ok('« log », « log10 », « atan », « sqrt »: those blocks and nothing else', ['log', 'log10', 'atan', 'sqrt'].every((f) => JSON.stringify(keys(f, 'es')) === JSON.stringify(W)), keys('log', 'es'));
for (const f of FN) ok(`the function « ${f} » of the language finds a block, and the Function block is among them`, keys(f, 'es').includes('fn') && keys(f.toUpperCase(), 'fr').includes('fn'), keys(f, 'es'));
ok('the list is the language\'s own: a function added to it is found with nothing else to change', (() => {
  BQ.expr.FN.sech = [1, (x) => 1 / Math.cosh(x), 'none'];
  const got = keys('sech', 'es'), said = why('sech', 'es')[0];
  delete BQ.expr.FN.sech;
  return JSON.stringify(got) === JSON.stringify(W) && said === 'se escribe aquí: sech(…)' && keys('sech', 'es').length === 0;
})());
// (a block of that very name comes first; the blocks of the expressions follow)
for (const [q, k, lang] of [['abs', 'abs', 'es'], ['sign', 'sign', 'en'], ['min', 'minmax', 'es'], ['max', 'minmax', 'fr'], ['step', 'src:echelon', 'es'], ['ramp', 'src:rampe', 'fr'], ['sin', 'src:sinus', 'es'], ['cos', 'src:sinus', 'en']]) {
  const r = keys(q, lang);
  ok(`« ${q} »: the block of that name first, then the blocks in which the function is written`, r[0] === k && JSON.stringify(r.slice(1, 1 + W.length)) === JSON.stringify(W) && SE.why(SE.find(q, lang)[0], lang) === '', r);
}
ok('what a result says of a function is in the three languages', BQ.missing.size === 0 && new Set(['fr', 'en', 'es'].map((l) => why('log', l)[0])).size === 3 && why('log', 'es')[0] === 'se escribe aquí: log(…)', [[...BQ.missing], why('log', 'es')]);
ok('a block found by its own name says nothing more', why('funcion', 'es').every((x) => x === '') && why('retardo', 'es').every((x) => x === '') && SE.find('', 'es').every((e) => SE.why(e, 'es') === ''));
ok('« exp »: the function before what merely begins so (« explicación »)', JSON.stringify(keys('exp', 'es').slice(0, W.length)) === JSON.stringify(W) && keys('exp', 'es').includes('note'), keys('exp', 'es'));
ok('the beginning of the name of a function, from two letters, after every block that answers otherwise', JSON.stringify(keys('lo', 'es')) === JSON.stringify(['env:demand', 'table'].concat(W)) && why('lo', 'es')[2] === 'se escribe aquí: log(…), log10(…)' && JSON.stringify(keys('sqr', 'en')) === JSON.stringify(W) && (() => { const r = keys('ta', 'es'), n = r.length - W.length; return n > 0 && JSON.stringify(r.slice(n)) === JSON.stringify(W) && why('ta', 'es').slice(0, n).every((x) => x === ''); })(), [keys('lo', 'es'), keys('ta', 'es')]);
ok('one letter is not the beginning of a function', ['l', 'a', 'c', 't', 'f', 'r', 'm'].every((q) => SE.find(q, 'es').every((e) => SE.why(e, 'es') === '')) && !keys('l', 'es').some((k) => W.includes(k)));
ok('typed as it is written — « log( », « sqrt(u) », « LOG10(U) » — it is the same word', ['log(', 'log()', 'atan2(u,1)', 'LOG10(U)', 'sqrt(u)'].every((q) => JSON.stringify(keys(q, 'es')) === JSON.stringify(W)) && keys('f(u)', 'es')[0] === 'fn' && why('f(u)', 'es')[0] === '' && keys('zz(u)', 'es').length === 0, ['log(', 'atan2(u,1)', 'f(u)'].map((q) => keys(q, 'es')));
ok('a function with another word: both must be found', JSON.stringify(keys('log funcion', 'es')) === JSON.stringify(['fn']) && why('log funcion', 'es')[0] === 'se escribe aquí: log(…)' && keys('log zzz', 'es').length === 0, keys('log funcion', 'es'));
ok('« pi », a constant of the language, leads there too; « e », one letter, is not looked for', JSON.stringify(keys('pi', 'es').filter((k) => W.includes(k))) === JSON.stringify(W) && why('pi', 'es').find(Boolean) === 'se escribe aquí: pi' && JSON.stringify(keys('π', 'es')) === JSON.stringify(W) && ['gain', 'integ', 'deriv'].every((k) => keys('pi', 'es').includes(k)) && SE.find('e', 'es').every((e) => SE.why(e, 'es') === '') && Object.keys(BQ.expr.CONST).includes('e'), [keys('pi', 'es'), keys('e', 'es')]);
ok('a word that is no function and no block still finds nothing', ['logx', 'tangente', 'arctan', 'foo', 'sqrtt', 'log100'].every((q) => keys(q, 'es').length === 0), ['logx', 'tangente', 'arctan', 'foo', 'sqrtt', 'log100'].map((q) => keys(q, 'es')));
// --- every word must be found; nothing found is said
ok('two words: both must be found', JSON.stringify(keys('retardo puro', 'es')) === JSON.stringify(['tdelay']) && keys('retardo zzz', 'es').length === 0, keys('retardo puro', 'es'));
ok('nothing answers nonsense', keys('xyzzy', 'en').length === 0 && keys('qq', 'en').length === 0);
ok('one letter finds only what begins with it or is called so', keys('k', 'en')[0] === 'gain' && keys('s', 'es').every((k) => /^s/.test(SE.norm(SE.label(all.find((e) => e.key === k), 'es'))) || ['fr', 'en'].some((l) => SE.norm(SE.label(all.find((e) => e.key === k), l)).split(/[\s/]+/).some((w) => w.startsWith('s')))), keys('s', 'es'));

// --- the special sources (weather and energy)
for (const [q, k, lang] of [['temperatura', 'env:temp', 'es'], ['solar', 'env:ghi', 'es'], ['pv', 'env:pv', 'en'], ['fotovoltaica', 'env:pv', 'es'], ['viento', 'env:wind', 'es'], ['vent', 'env:wind', 'fr'], ['eolienne', 'env:pwind', 'fr'], ['éolienne', 'env:pwind', 'fr'], ['turbine', 'env:pwind', 'en'], ['demanda', 'env:demand', 'es'], ['clima', 'env:temp', 'es'], ['meteo', 'env:temp', 'fr']])
  ok(`« ${q} » (${lang}) finds ${k}, first`, keys(q, lang)[0] === k, keys(q, lang));
ok('« energia » finds the three productions and uses', ['env:pv', 'env:pwind'].every((k) => keys('energia', 'es').includes(k)), keys('energia', 'es'));

console.log(fails ? `${fails} FAILED of ${count}` : `search: ${count} checks passed`);
process.exit(fails ? 1 : 0);
