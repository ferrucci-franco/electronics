// The Text block (js/textnote.js): its Markdown and what it lets through, one text per language, the notes read from
// a file, the buttons of the form, the notes of the examples — and the copy of the circuit simulator.
// Run: node tests/textnote.test.js
'use strict';
const fs = require('fs'), path = require('path');
globalThis.katex = require('../js/vendor/katex/katex.min.js');
const TN = require('../js/textnote.js');
for (const f of ['expr', 'units', 'params', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'examples']) require('../js/' + f + '.js');
const BQ = globalThis.BQ;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), [a, b]);

// --- Markdown
eq('paragraph, bold, italic', TN.md('Un **gras** et *ital* et _ital_.'), '<p>Un <b>gras</b> et <i>ital</i> et <i>ital</i>.</p>');
eq('a line break is kept', TN.md('a\nb\n\nc'), '<p>a<br>b</p><p>c</p>');
eq('headings', TN.md('# A\n## B\n### C'), '<h4>A</h4><h5>B</h5><h6>C</h6>');
eq('bullet list', TN.md('- a\n- b\n\nfin'), '<ul><li>a</li><li>b</li></ul><p>fin</p>');
eq('numbered list keeps its first number', TN.md('3. a\n4. b'), '<ol start="3"><li>a</li><li>b</li></ol>');
eq('rule', TN.md('a\n\n---\n\nb'), '<p>a</p><hr><p>b</p>');
eq('code keeps its marks', TN.md('`a*b*c $x$`'), '<p><code>a*b*c $x$</code></p>');
eq('a link goes to https', TN.md('[site](https://a.b/c_d_e?x=1&y=2)'), '<p><a href="https://a.b/c_d_e?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">site</a></p>');
eq('snake_case is not italic', TN.md('a_b_c'), '<p>a_b_c</p>');
// --- what a note from anyone cannot do
ok('HTML is text', TN.md('<img src=x onerror=alert(1)><script>x</script>') === '<p>&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;x&lt;/script&gt;</p>', TN.md('<img src=x onerror=alert(1)><script>x</script>'));
for (const bad of ['[x](javascript:alert(1))', '[x](data:text/html,<b>)', '[x](//evil.example)', '[x](vbscript:x)']) ok('no link to ' + bad, !/<a /.test(TN.md(bad)), TN.md(bad));
ok('a quote cannot leave the address', !/"\s*on\w+=/.test(TN.md('[x](https://a.b/"onmouseover="alert(1))')) && TN.md('[x](https://a.b/"onclick="1)').includes('&quot;'));
ok('KaTeX without trust: no \\href', !/<a /.test(TN.md('$\\href{javascript:alert(1)}{x}$')));
ok('no \\htmlData', !/data-x/.test(TN.md('$\\htmlData{x=1}{y}$')));
ok('a title is a line', TN.mdInline('Le **modèle** <b>\nfin') === 'Le <b>modèle</b> &lt;b&gt; fin', TN.mdInline('Le **modèle** <b>\nfin'));
// --- equations
ok('inline equation', /class="katex"/.test(TN.md('soit $x_1 = 2$ ici')) && !/\$/.test(TN.md('soit $x_1 = 2$ ici')));
ok('centred equation is a block of its own', /^<p>a<\/p><div class="tn-eq"><span class="katex-display">/.test(TN.md('a\n$$ m\\ddot{x} = F $$\nb')) && /<\/div><p>b<\/p>$/.test(TN.md('a\n$$ m\\ddot{x} = F $$\nb')));
eq('prices are not equations', TN.md('5$ et 10$, ou $5 et $10'), '<p>5$ et 10$, ou $5 et $10</p>');
eq('an escaped dollar', TN.md('\\$x\\$'), '<p>$x$</p>');
ok('a wrong equation is shown, not thrown', typeof TN.md('$\\frac{1$') === 'string' && TN.md('$\\frac{1$').length > 10);
{
  const k = globalThis.katex; globalThis.katex = undefined;
  eq('without KaTeX the source shows', TN.md('$a<b$ zz'), '<p><code class="tn-tex">a&lt;b</code> zz</p>');
  globalThis.katex = k;
  ok('and is not kept once KaTeX is there', /class="katex"/.test(TN.md('$a<b$ zz')));
}
// --- one text per language
eq('pick: its own language', TN.pick({ fr: 'a', en: 'b' }, 'fr'), 'a');
eq('pick: failing that, the first written', [TN.pick({ fr: 'a' }, 'es'), TN.pick({ es: 'c', fr: 'a' }, 'en'), TN.pick('same', 'es'), TN.pick(undefined, 'fr')], ['a', 'a', 'same', '']);
eq('own: no fallback', [TN.own({ fr: 'a' }, 'en'), TN.own('same', 'en')], ['', 'same']);
eq('put', [TN.put({ fr: 'a' }, 'en', 'b'), TN.put({ fr: 'a', en: 'b' }, 'en', ''), TN.put('same', 'es', 'c')], [{ fr: 'a', en: 'b' }, { fr: 'a' }, { es: 'c' }]);
// --- notes read from a file
eq('clean', TN.cleanList([{ id: 1, x: '3.4', y: null, w: 9999, title: '<x>', text: { fr: 'a', zz: 'b', en: 5 }, open: false, evil: 1 }, { id: 1 }, 'x', null]),
  [{ id: '1', x: 3, y: 0, w: TN.WMAX, title: '<x>', text: { fr: 'a' }, open: false }, { id: '1_', x: 0, y: 0, w: TN.W0, title: {}, text: {} }]);
eq('not a list', TN.cleanList({ length: 3 }), []);
ok('bounded', TN.cleanList([{ text: 'x'.repeat(20000), title: { fr: 'y'.repeat(500) } }])[0].text.length === 8000 && TN.cleanList([{ title: { fr: 'y'.repeat(500) } }])[0].title.fr.length === 80 && TN.cleanList(new Array(200).fill({})).length === 60);
// --- the buttons of the form
eq('bold around the selection', TN.applyTool('b', 'abc', 1, 2, 'fr'), { v: 'a**b**c', a: 3, b: 4 });
eq('bold without a selection', TN.applyTool('b', 'ab', 1, 1, 'es'), { v: 'a**texto**b', a: 3, b: 8 });
eq('list on the selected lines', TN.applyTool('ul', 'a\nb\nc', 0, 3, 'fr').v, '- a\n- b\nc');
eq('list taken away', TN.applyTool('ul', '- a\n- b', 0, 7, 'fr').v, 'a\nb');
eq('numbered', TN.applyTool('ol', 'a\nb', 0, 3, 'fr').v, '1. a\n2. b');
eq('heading on the line of the caret', TN.applyTool('h', 'abc\ndef', 5, 5, 'fr').v, 'abc\n## def');
eq('equation on an empty line is centred', TN.applyTool('eq', 'abc\n', 4, 4, 'fr').v, 'abc\n$$ y = \\frac{a}{b} $$');
eq('equation in a line', TN.applyTool('eq', 'abc', 1, 2, 'fr'), { v: 'a$b$c', a: 2, b: 3 });
eq('link', TN.applyTool('link', 'voir ici', 5, 8, 'fr'), { v: 'voir [ici](https://)', a: 11, b: 19 });
// --- the card
{
  const n = { id: 'n1', x: 0, y: 0, w: 260, title: { fr: 'Le modèle' }, text: { fr: 'a **b**', en: 'c' } };
  const open = TN.cardHTML(n, { lang: 'en', ui: 'en', open: true }), min = TN.cardHTML(n, { lang: 'fr', ui: 'fr', open: false });
  ok('card: title of another language when its own is missing, text of its language', /<b class="tn-t">Le modèle<\/b>/.test(open) && /<div class="tn-b"><p>c<\/p><\/div>/.test(open) && /data-tn-act="edit"/.test(open) && /data-tn-act="fold"/.test(open) && /data-tn-act="resize"/.test(open));
  ok('icon: a button and the title', /^<button type="button" class="tn-ico" data-tn-act="unfold"/.test(min) && /<span class="tn-lab">Le modèle<\/span>$/.test(min));
  ok('locked: nothing to edit', !/data-tn-act="(edit|resize)"/.test(TN.cardHTML(n, { lang: 'fr', ui: 'fr', open: true, locked: true })));
  const ed = TN.editorHTML(n, { lang: 'fr' });
  ok('form: the text of the language, the three languages, the box « unfolded »', /<textarea[^>]*data-tn-f="text"[^>]*>a \*\*b\*\*<\/textarea>/.test(ed) && (ed.match(/data-tn-lang=/g) || []).length === 3 && /data-tn-f="open" checked/.test(ed));
}
// --- words in the three languages
for (const l of TN.LANGS) for (const k of Object.keys(TN.STR.fr)) ok('word ' + k + ' in ' + l, typeof TN.STR[l][k] === 'string' && TN.STR[l][k].length > 0);
for (const l of TN.LANGS) eq('no word of ' + l + ' alone', Object.keys(TN.STR[l]).sort(), Object.keys(TN.STR.fr).sort());
// --- the notes of the examples: the three languages, equations that KaTeX reads, a model the app keeps
{
  let withNotes = 0;
  for (const ex of BQ.examples.list()) {
    const m = ex.build();
    ok(ex.id + ' has a list of notes', Array.isArray(m.notes));
    if (m.notes.length) withNotes++;
    // every example is explained: a note shown unfolded, and « to try », folded when the example opens
    ok(ex.id + ' is explained by a note, shown unfolded, and has things to try, folded', m.notes.length >= 2 && m.notes[0].open !== false && m.notes[m.notes.length - 1].open === false, m.notes.map((n) => n.open));
    eq(ex.id + ' notes are kept as they are when read', TN.cleanList(m.notes), m.notes);
    ok(ex.id + ' distinct ids', new Set(m.notes.map((n) => n.id).concat(m.blocks.map((b) => b.id), m.wires.map((w) => w.id))).size === m.notes.length + m.blocks.length + m.wires.length);
    for (const n of m.notes) for (const l of TN.LANGS) {
      ok(ex.id + ' ' + n.id + ' ' + l + ' title and text', !!(n.title[l] && n.text[l] && n.text[l].length > 20), n.title);
      const h = TN.md(n.text[l]);
      ok(ex.id + ' ' + n.id + ' ' + l + ' equations read', !/katex-error/.test(h) && !/\$/.test(h.replace(/<annotation[\s\S]*?<\/annotation>/g, '')), n.text[l]);
      ok(ex.id + ' ' + n.id + ' ' + l + ' no HTML in the text (it would be shown as text)', !/&lt;\/?[a-z]/.test(h));
      // (French and Spanish write the decimals of an equation with a comma, English with a point)
      ok(ex.id + ' ' + n.id + ' ' + l + ' decimals as the language writes them', l === 'en' ? !/\d\{,\}\d/.test(n.text[l]) : !/\$[^$]*\d\.\d[^$]*\$/.test(n.text[l]), n.text[l]);
    }
    // the simulation does not see them
    const flat = (q) => { const pm = BQ.params.build(q.params); return BQ.sub.flat(q, pm.vals, pm.defs); }, c1 = BQ.engine.compile(flat(m), {}), c2 = BQ.engine.compile(flat(Object.assign({}, m, { notes: [] })), {});
    ok(ex.id + ' compiles the same with and without its notes', !!c1.sys && !!c2.sys && c1.sys.signals.length === c2.sys.signals.length);
  }
  ok('every example is explained by a note', withNotes === BQ.examples.list().length, withNotes);
}
// --- the style sheet: every rule closed before the next one opens (a rule written inside another is lost, silently)
{
  const css = fs.readFileSync(path.join(__dirname, '..', 'css/textnote.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0, max = 0, bad = '';
  for (let i = 0; i < css.length; i++) { if (css[i] === '{') { depth++; max = Math.max(max, depth); } else if (css[i] === '}') { depth--; if (depth < 0) bad = css.slice(Math.max(0, i - 40), i + 1); } }
  ok('css: braces in pairs', depth === 0 && !bad, bad);
  // (a selector inside a block of declarations, outside @media and @supports: a rule that swallowed the next one)
  const flat = css.replace(/@(media|supports)[^{]*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g, '$2');
  const nested = flat.match(/\{[^{}]*\{/);
  ok('css: no rule inside another', !nested, nested && nested[0].slice(0, 120));
}
// --- the same file in the circuit simulator
{
  const other = path.join(__dirname, '..', '..', 'circuit-simulator');
  for (const f of ['js/textnote.js', 'css/textnote.css']) {
    const a = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), b = fs.existsSync(path.join(other, f)) ? fs.readFileSync(path.join(other, f), 'utf8') : null;
    ok(f + ' is the same in the circuit simulator', a === b);
  }
}
console.log(fails ? `${fails} FAILED of ${count}` : `textnote: ${count} checks passed`);
process.exit(fails ? 1 : 0);
