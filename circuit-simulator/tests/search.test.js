// Looking for a component by its name (js/search.js): what the index holds, what a text finds on each kind of
// sheet and in which order, and what it says of a component that lives on another kind of sheet.
// Run: node tests/search.test.js
'use strict';
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
globalThis.DCS = {};
require('../js/i18n.js');
const C = DCS.comp = require('../js/components.js');
DCS.digital = require('../js/digital.js');                       // (the types of the digital sheets, and of the AC power ones)
DCS.power = require('../js/power.js');
const SE = require('../js/search.js'), T = DCS.i18n.T, LANGS = ['en', 'fr', 'es'], KINDS = ['analog', 'digital', 'power'];
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const src = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
// the palettes are written in the files of the page (js/ui.js, js/dui.js, js/pui.js), which Node does not load:
// their lists are read from the source, as they are
const lit = (f, name) => { const m = new RegExp('\\n  const ' + name + ' = ([\\s\\S]*?);\\n').exec(src(f)); if (!m) throw new Error(name + ' not found in ' + f); return new Function('return ' + m[1])(); };
const pal = { analog: lit('js/ui.js', 'PALETTE'), digital: lit('js/dui.js', 'PALETTE'), power: lit('js/pui.js', 'PALETTE'), order: lit('js/pui.js', 'ORDER') };
const ctx = SE.context(T, pal, C.sheetOK), all = ctx.entries, comps = all.filter((e) => !e.tool), tools = all.filter((e) => e.tool);
const find = (q, lang, kind) => SE.find(ctx, q, lang || 'en', kind || 'analog');
const keys = (q, lang, kind) => find(q, lang, kind).here.map((e) => e.key);
const first = (q, lang, kind) => keys(q, lang, kind)[0];
const there = (q, lang, kind) => { const r = find(q, lang, kind).there, o = {}; for (const k in r) o[k] = r[k].map((e) => e.key); return o; };
const far = (where, q, lang, kind) => there(q, lang, kind)[where] || [];   // (what is said to be on that other kind of sheet)
const plain = (h) => String(h).replace(/<[^>]+>/g, '');

// --- the index: every cell of every palette, every type of component, the tools
ok('the three palettes are read', pal.analog.length >= 27 && pal.digital.length >= 22 && pal.power.length >= 9, [pal.analog.length, pal.digital.length, pal.power.length]);
ok('every cell of the three palettes can be found, and the five tools', comps.length === pal.analog.length + pal.digital.length + pal.power.length && tools.length === 5, [comps.length, tools.length]);
ok('no key twice', new Set(all.map((e) => e.key)).size === all.length);
{
  const types = new Set(comps.map((e) => e.type));
  ok('every type of component of the app has a cell, and so can be found', Object.keys(C.TYPES).every((k) => types.has(k)), Object.keys(C.TYPES).filter((k) => !types.has(k)));
  ok('every cell is a type that exists', comps.every((e) => C.TYPES[e.type]), comps.filter((e) => !C.TYPES[e.type]).map((e) => e.key));
}
ok('every entry has other names, and no other name is left for one that is gone', all.every((e) => SE.ALIAS[e.key]) && Object.keys(SE.ALIAS).every((k) => all.some((e) => e.key === k)), [all.filter((e) => !SE.ALIAS[e.key]).map((e) => e.key), Object.keys(SE.ALIAS).filter((k) => !all.some((e) => e.key === k))]);
ok('the other names are written as they are compared: small letters, no accent', Object.values(SE.ALIAS).every((a) => a === SE.norm(a)), Object.entries(SE.ALIAS).filter(([, a]) => a !== SE.norm(a)).map((x) => x[0]));
ok('every name, and every short name of a component, exists in the three languages', all.every((e) => LANGS.every((l) => T[l][e.tool ? 'tool_' + e.tool : 'c_' + e.key] && (e.tool || T[l]['cs_' + e.key]))), all.filter((e) => !LANGS.every((l) => T[l][e.tool ? 'tool_' + e.tool : 'c_' + e.key] && (e.tool || T[l]['cs_' + e.key]))).map((e) => e.key));
ok('the texts of the box exist in the three languages', LANGS.every((l) => ['find_btn', 'find_tip', 'find_ph', 'find_close', 'find_none', 'find_there_analog', 'find_there_digital', 'find_there_power', 'find_go'].every((k) => T[l][k])) && LANGS.every((l) => T[l].find_none.includes('{q}')));

// --- the kinds of sheet: an entry is offered where the palette offers it
ok('an analog component is on the analog sheet', pal.analog.every((it) => all.find((e) => e.key === it.key).sheets.includes('analog')));
ok('the passive components, the switches, the diode, the meters and the ground are on the AC power sheet too — and the transistors are not',
  JSON.stringify(comps.filter((e) => e.sheets.length === 2).map((e) => e.key).sort()) === JSON.stringify([...C.POWER_TOO].sort()) && comps.filter((e) => e.sheets.length === 2).every((e) => e.sheets.join() === 'analog,power'), comps.filter((e) => e.sheets.length === 2).map((e) => e.key));
ok('a digital block is on the digital sheet only, a power one on the AC power sheet only', pal.digital.every((it) => all.find((e) => e.key === it.key).sheets.join() === 'digital') && pal.power.every((it) => all.find((e) => e.key === it.key).sheets.join() === 'power'));
ok('the tools are on every kind of sheet, but A–B: not on a digital one', tools.every((e) => e.tool === 'port' ? e.sheets.join() === 'analog,power' : e.sheets.length === 3));
for (const k of KINDS) ok(`no text on a ${k} sheet: what its palette offers, then the tools`, (() => {
  const got = keys('', 'en', k), want = all.filter((e) => e.sheets.includes(k)).map((e) => e.key);
  return got.length === want.length && want.every((x) => got.includes(x)) && got.slice(-4).every((x) => /^tool:/.test(x)) && Object.keys(there('', 'en', k)).length === 0 && keys('   ', 'en', k).length === got.length;
})(), keys('', 'en', k));
ok('the analog sheet: the order of its palette', JSON.stringify(keys('').filter((k) => !/^tool:/.test(k))) === JSON.stringify(pal.analog.map((it) => it.key)));
ok('the digital sheet: the order of its palette', JSON.stringify(keys('', 'en', 'digital').filter((k) => !/^tool:/.test(k))) === JSON.stringify(pal.digital.map((it) => it.key)));
ok('the AC power sheet: its own order (the source first)', JSON.stringify(keys('', 'en', 'power').filter((k) => !/^tool:/.test(k))) === JSON.stringify(pal.order), keys('', 'en', 'power'));
ok('the order of the AC power sheet names what its palette offers', pal.order.every((k) => all.some((e) => e.key === k && e.sheets.includes('power'))) && all.filter((e) => !e.tool && e.sheets.includes('power')).every((e) => pal.order.includes(e.key)));

// --- an entry answers by its own name and by its short name, in the three languages, whatever the language of the
// page — on a sheet that has it, it is found there; on a sheet that does not, it is said to be elsewhere
for (const e of all) for (const l of LANGS) for (const which of ['name', 'short']) {
  const home = e.sheets[0], name = plain(which === 'name' ? SE.label(T, e, l, home) : SE.short(T, e, l));
  if (!name) continue;                                           // (a tool has no short name)
  const same = all.filter((x) => x.sheets.includes(home) && [SE.label(T, x, l, home), SE.short(T, x, l)].some((s) => SE.norm(s) === SE.norm(name))).map((x) => x.key);
  if (which === 'name') ok(`« ${name} » (${l}) finds its entry first`, same.includes(first(name, l, home)), [e.key, keys(name, l, home).slice(0, 3)]);
  for (const page of LANGS) for (const k of KINDS) {
    const r = find(name, page, k);
    if (e.sheets.includes(k)) ok(`« ${name} » typed on a ${k} sheet in ${page} finds ${e.key}`, r.here.some((x) => x.key === e.key), r.here.map((x) => x.key).slice(0, 4));
    else ok(`« ${name} » typed on a ${k} sheet in ${page}: ${e.key} is found or said to be on a ${e.sheets[0]} sheet`, r.here.length > 0 || (r.there[e.sheets[0]] || []).some((x) => x.key === e.key), [r.here.map((x) => x.key).slice(0, 3), Object.keys(r.there)]);
  }
}
ok('the A–B tool is the wattmeter on an AC power sheet', SE.label(T, tools.find((e) => e.tool === 'port'), 'en', 'power') === T.en.tool_port_p && SE.label(T, tools.find((e) => e.tool === 'port'), 'en', 'analog') === T.en.tool_port && first('wattmeter', 'en', 'power') === 'tool:port' && first('thevenin', 'en', 'analog') === 'tool:port');

// --- accents, capitals, beginnings of words, pieces of names
ok('no accent needed', first('resistance', 'fr') === 'resistor' && first('amperimetro', 'es') === 'ammeter' && first('lampara', 'es') === 'lamp' && first('potentiometre', 'fr') === 'pot');
ok('capitals do not count', first('RESISTOR') === 'resistor' && first('Diodo ZENER', 'es') === 'zener' && first('ÉLECTRO', 'fr', 'power') !== undefined);
ok('the beginning of a name is enough', first('resi', 'es') === 'resistor' && first('capa') === 'capacitor' && first('volt', 'es') === 'voltmeter' && first('trans') === 'npn');
ok('the beginning of a word inside a name', keys('zener').includes('zener') && keys('tension', 'fr').includes('vsource') && keys('channel').join() === 'nmos,pmos' && keys('amp').includes('opamp'));
ok('a piece in the middle of a name, from four letters', keys('meter').includes('ammeter') && keys('meter').includes('voltmeter') && !keys('and', 'fr').includes('depv'), [keys('meter'), keys('and', 'fr')]);
ok('names with HTML in them are read without it', first('ix') === 'isense' && first('sensor ix', 'es') === 'isense' && first('vx') === 'vsense');
ok('the name of the page comes before the same word of another language', first('diode', 'en') === 'diode' && first('masse', 'fr') === 'ground' && first('masa', 'es') === 'ground');

// --- the other names
for (const [q, k, kind] of [
  ['R', 'resistor'], ['resistencia', 'resistor'], ['ohm', 'resistor'], ['C', 'capacitor'], ['condensador', 'capacitor'], ['condo', 'capacitor'], ['L', 'inductor'], ['bobina', 'inductor'], ['self', 'inductor'], ['coil', 'inductor'], ['choke', 'inductor'],
  ['pila', 'vsource'], ['batería', 'vsource'], ['battery', 'vsource'], ['batterie', 'vsource'], ['V', 'vsource'], ['I', 'isource'], ['tierra', 'ground'], ['masa', 'ground'], ['terre', 'ground'], ['earth', 'ground'], ['gnd', 'ground'], ['G', 'ground'],
  ['AOP', 'opamp'], ['ampli op', 'opamp'], ['opamp', 'opamp'], ['amplificador operacional', 'opamp'], ['741', 'opamp'], ['LED', 'led'], ['del', 'led'], ['rgb', 'rgbled'], ['bombilla', 'lamp'], ['ampoule', 'lamp'], ['bulb', 'lamp'],
  ['MOSFET', 'nmos'], ['nmos', 'nmos'], ['pmos', 'pmos'], ['bjt', 'npn'], ['npn', 'npn'], ['pnp', 'pnp'], ['T', 'npn'], ['D', 'diode'], ['Z', 'zener'], ['S', 'switch'], ['A', 'opamp'], ['M', 'nmos'], ['llave', 'switch'], ['interruptor', 'switch'], ['inverseur', 'spdt'], ['pulsador', 'button'], ['poussoir', 'button'],
  ['rheostat', 'pot'], ['vcvs', 'depv'], ['cccs', 'depi'], ['rectifier', 'diode'],
  ['puerta AND', 'dand', 'digital'], ['compuerta and', 'dand', 'digital'], ['porte et', 'dand', 'digital'], ['NAND', 'dnand', 'digital'], ['non-et', 'dnand', 'digital'], ['nor', 'dnor', 'digital'], ['xor', 'dxor', 'digital'], ['inverter', 'dnot', 'digital'], ['inversor', 'dnot', 'digital'],
  ['flip-flop', 'dff', 'digital'], ['flipflop', 'dff', 'digital'], ['bascule', 'dff', 'digital'], ['biestable', 'dff', 'digital'], ['verrou', 'dlatch', 'digital'], ['latch', 'dlatch', 'digital'], ['horloge', 'dclk', 'digital'], ['reloj', 'dclk', 'digital'], ['clk', 'dclk', 'digital'],
  ['mux', 'dmux', 'digital'], ['sumador', 'dadd', 'digital'], ['additionneur', 'dadd', 'digital'], ['compteur', 'dcnt', 'digital'], ['contador', 'dcnt', 'digital'], ['registro', 'dreg', 'digital'], ['memoria', 'dlatch', 'digital'], ['rom', 'drom', 'digital'], ['afficheur', 'ddisp', 'digital'], ['7-segment', 'ddisp', 'digital'],
  ['secteur', 'acv', 'power'], ['red', 'acv', 'power'], ['mains', 'acv', 'power'], ['triphasé', 'src3', 'power'], ['trifásica', 'src3', 'power'], ['moteur', 'motor', 'power'], ['induction', 'motor', 'power'], ['pinza', 'clamp', 'power'], ['pince', 'clamp', 'power'], ['harmoniques', 'nlload', 'power'], ['armónicos', 'nlload', 'power'], ['cos phi', 'bank3', 'power'], ['compensation', 'bank3', 'power'], ['placa', 'plate1', 'power'], ['qualistar', 'analyzer', 'power'],
  ['fil', 'tool:wire'], ['cable', 'tool:wire'], ['W', 'tool:wire'], ['gomme', 'tool:erase'], ['borrar', 'tool:erase'], ['delete', 'tool:erase'], ['texto', 'tool:text'], ['note', 'tool:text'], ['nota', 'tool:text'], ['comentario', 'tool:text'], ['Thévenin', 'tool:port'], ['norton', 'tool:port'], ['puntero', 'tool:select'],
]) ok(`« ${q} » finds ${k} first${kind ? ' on a ' + kind + ' sheet' : ''}`, LANGS.every((l) => first(q, l, kind) === k), LANGS.map((l) => keys(q, l, kind).slice(0, 3)));
// (the letters of the keyboard: R, C, L, V, I, G, A, D, Z, T, M, S put their component down — js/editor.js)
ok('a letter of the keyboard finds its component before what merely begins with it', first('v', 'es') === 'vsource' && keys('v', 'es')[1] === 'voltmeter' && first('i', 'en') === 'isource' && first('d', 'en') === 'diode');

// --- several words: every one of them must be found
ok('every word typed must be found', keys('fuente tension', 'es').join() === 'vsource,depv' && keys('fuente corriente', 'es').join() === 'isource,depi' && keys('source courant commandee', 'fr').join() === 'depi' && keys('resistor zzz').length === 0);
ok('the small words do not keep a component out', first('fuente de tensión', 'es') === 'vsource' && first('la bobina', 'es') === 'inductor' && first('the resistor') === 'resistor' && first('puerta de and', 'es', 'digital') === 'dand' && keys('de zzz', 'es').length === 0);
ok('« transistor »: the four of them, in the order of the palette', keys('transistor').join() === 'npn,pnp,nmos,pmos' && keys('transistor npn', 'fr').join() === 'npn' && keys('mosfet p', 'es')[0] === 'pmos');
ok('« diodo »: the diodes', ['diode', 'zener', 'schottky', 'led'].every((k) => keys('diodo', 'es').includes(k)) && first('diodo', 'es') === 'diode');
ok('« gate » on a digital sheet: the six gates', keys('gate', 'en', 'digital').join() === 'dnot,dand,dor,dnand,dnor,dxor', keys('gate', 'en', 'digital'));
ok('nothing answers nonsense, here or elsewhere', KINDS.every((k) => keys('xyzzy', 'en', k).length === 0 && Object.keys(there('xyzzy', 'en', k)).length === 0));
ok('a sign alone is no search: the whole list', keys('/').length === keys('').length && keys(' ( ) ').length === keys('').length);

// --- what lives on another kind of sheet is said, never mixed with what this one has
ok('« nand » on an analog sheet: nothing here, the gate on a digital sheet', keys('nand', 'es').length === 0 && JSON.stringify(there('nand', 'es')) === JSON.stringify({ digital: ['dnand'] }), there('nand', 'es'));
ok('« puerta and », « flip-flop », « bascule » on an analog sheet: on a digital sheet', ['puerta and', 'flip-flop', 'bascule'].every((q) => keys(q, 'es').length === 0 && (far('digital', q, 'es') || []).length > 0) && far('digital', 'flip-flop', 'es')[0] === 'dff');
ok('« motor » on an analog sheet: on an AC power sheet', keys('motor', 'fr').length === 0 && far('power', 'motor', 'fr').join() === 'motor');
ok('« transistor » on an AC power sheet and on a digital one: in an analog circuit', ['power', 'digital'].every((k) => keys('transistor', 'en', k).length === 0 && far('analog', 'transistor', 'en', k).join() === 'npn,pnp,nmos,pmos'));
ok('« resistor » on a digital sheet: said once, in an analog circuit (where it is first offered)', keys('resistor', 'en', 'digital').length === 0 && JSON.stringify(there('resistor', 'en', 'digital')) === JSON.stringify({ analog: ['resistor'] }));
ok('« resistor » on an AC power sheet is found there: that sheet has it', first('resistor', 'en', 'power') === 'resistor' && Object.keys(there('resistor', 'en', 'power')).length === 0);
ok('« source » on a digital sheet: the sources of the two other kinds', keys('source', 'en', 'digital').length === 0 && far('analog', 'source', 'en', 'digital').join() === 'vsource,isource,depv,depi' && far('power', 'source', 'en', 'digital').join() === 'acv,src3');
ok('what this sheet has is not doubled by a weaker answer from elsewhere', first('pulsador', 'es') === 'button' && Object.keys(there('pulsador', 'es')).length === 0 && first('pulsador', 'es', 'digital') === 'dbtn' && Object.keys(there('pulsador', 'es', 'digital')).length === 0);
ok('… but a better answer from elsewhere is said beside it (« led » on a digital sheet: the output, and the LED of an analog circuit)', first('led', 'es', 'digital') === 'dout' && far('analog', 'led', 'es', 'digital').join() === 'led,rgbled');
ok('the name of a kind of sheet lists what lives there', keys('digital', 'es').length === 0 && far('digital', 'digital', 'es').length === pal.digital.length && far('power', 'electrotecnia', 'es').length === pal.power.length && far('digital', 'numérique', 'fr').length === pal.digital.length
  && keys('analog', 'en', 'analog').length === keys('', 'en', 'analog').length && keys('electrotecnia', 'es', 'power').length === keys('', 'es', 'power').length);
ok('a search never changes what the next one finds (the entries are not touched)', JSON.stringify(SE.context(T, pal, C.sheetOK).entries) === JSON.stringify(all));

// --- the page: the module is loaded once the app is there, the magnifier is in the palette, « / » is in the help
{
  const html = src('index.html'), at = (s) => html.indexOf(s);
  ok('index.html: the search is loaded after the app and its palettes', at('js/search.js') > at('js/app.js') && at('js/app.js') > at('js/pui.js') && at('js/pui.js') > 0);
  ok('index.html: the magnifier is in the palette, after the tools and before the components', at('id="palFind"') > at('data-tool="text"') && at('id="palFind"') < at('id="palComps"') && /id="palFind"[^>]*data-i18n-title="find_tip"/.test(html));
  ok('the magnifier is no tool of the editor', !/id="palFind"[^>]*data-tool/.test(html) && src('js/ui.js').includes("'#palTools .tool[data-tool]'") && !/querySelectorAll\('#palTools \.tool'\)/.test(src('js/ui.js')));
  ok('the help says how to look for a component, in the three languages', LANGS.every((l) => /<b>\/<\/b>/.test(T[l].help_html) && /Ctrl\+F/.test(T[l].help_html)));
}

console.log(fails ? `${fails} FAILED of ${count}` : `search: ${count} checks passed`);
process.exit(fails ? 1 : 0);
