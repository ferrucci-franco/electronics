/* The version written in the published copy (tools/stamp.js) and what a page does with it (js/update.js).
 *   node tests/stamp.test.js */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { stamp } = require('../tools/stamp.js'), U = require('../js/update.js');
const ROOT = path.join(__dirname, '..');
let n = 0, bad = 0;
const ok = (name, cond, info) => { n++; if (!cond) { bad++; console.log('FAIL ' + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); } };
const copy = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bq-stamp-')); for (const f of ['index.html', 'plots.html', 'sw.js', 'css', 'js']) fs.cpSync(path.join(ROOT, f), path.join(d, f), { recursive: true }); return d; };
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');

// ---- the source is not stamped: the check is off there
const src = read(ROOT, 'index.html'), swSrc = read(ROOT, 'sw.js');
ok('the source page carries an empty version', /<html lang="fr" data-build="">/.test(src) && !/\?v=/.test(src));
ok('the source service worker has its development cache name', /const CACHE = 'bloquitos-dev';/.test(swSrc));
const scripts = [...src.matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => m[1]), styles = [...src.matchAll(/<link rel="stylesheet" href="((?:js|css)\/[^"]+)"/g)].map((m) => m[1]);   // (the style sheet of KaTeX is under js/vendor)
ok('the page loads update.js last', scripts[scripts.length - 1] === 'js/update.js', scripts.slice(-2));
const cached = [...swSrc.matchAll(/'((?:js|css)\/[^']+)'/g)].map((m) => m[1]);
ok('every script and style of the page is in the offline copy', scripts.concat(styles).every((f) => cached.includes(f)), scripts.concat(styles).filter((f) => !cached.includes(f)));
{ const own = [...read(ROOT, 'plots.html').matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map((m) => m[1]); ok('the window of the plots: its page and its files too', own.length > 7 && swSrc.includes("'plots.html'") && own.every((f) => cached.includes(f)), own.filter((f) => !cached.includes(f))); }
ok('version.json is never kept by the service worker', /version\\\.json/.test(swSrc));

// ---- stamping a copy
const d = copy(), r = stamp(d, 'abc1234', '2026-12-23T00:00:00Z'), html = read(d, 'index.html');
{ const w = read(d, 'plots.html'); ok('the window of the plots carries the same version, and so do its files', w.includes('data-build="abc1234"') && w.includes('js/plots.js?v=abc1234"') && !/(src|href)="(js|css)\/[^"?]+"/.test(w)); }
ok('the page says which version it is', /<html lang="fr" data-build="abc1234">/.test(html));
ok('each of its scripts and styles is named with that version', scripts.concat(styles).every((f) => html.includes('"' + f + '?v=abc1234"')) && r.files.length === scripts.length + styles.length, r.files.length);
ok('nothing from elsewhere is touched (counter, icons)', html.includes('src="//gc.zgo.at/count.js"') && html.includes('href="icon.svg"'));
ok('version.json says the same version', JSON.parse(read(d, 'version.json')).build === 'abc1234' && JSON.parse(read(d, 'version.json')).date === '2026-12-23T00:00:00Z');
ok('the offline cache is named after the version', /const CACHE = 'bloquitos-abc1234';/.test(read(d, 'sw.js')));
const thrown = (f) => { try { f(); return false; } catch (e) { return true; } };
ok('stamping twice is refused', thrown(() => stamp(d, 'abc1234')));
const d2 = copy();
ok('a version that is not a commit is refused, and nothing is written', thrown(() => stamp(d2, 'v9')) && thrown(() => stamp(d2, '')) && read(d2, 'index.html') === src && !fs.existsSync(path.join(d2, 'version.json')));
fs.rmSync(path.join(d2, 'js', 'eig.js'));
ok('a page that names a missing file is refused, and nothing is written', thrown(() => stamp(d2, 'abc1234')) && read(d2, 'index.html') === src && !fs.existsSync(path.join(d2, 'version.json')));

// ---- what a page decides
const dec = (o) => U.decide(o).action + ':' + U.decide(o).reason;
ok('same version: nothing', dec({ running: 'abc1234', remote: 'abc1234' }) === 'none:current');
ok('a longer or shorter writing of the same commit is the same version', dec({ running: 'abc1234', remote: 'abc1234def' }) === 'none:current' && dec({ running: 'ABC1234DEF', remote: 'abc1234' }) === 'none:current');
ok('another version: the notice', dec({ running: 'abc1234', remote: 'def5678' }) === 'notice:newer');
ok('no version on one side (source, file://, unreadable answer): nothing', dec({ running: '', remote: 'def5678' }) === 'none:unknown' && dec({ running: 'abc1234', remote: '' }) === 'none:unknown' && dec({ running: 'abc1234', remote: '<!doctype html>' }) === 'none:unknown');
ok('« Later » for that version: not offered again; a newer one is', dec({ running: 'abc1234', remote: 'def5678', dismissed: 'def5678' }) === 'none:dismissed' && dec({ running: 'abc1234', remote: '1111111', dismissed: 'def5678' }) === 'notice:newer');
ok('a reload already tried to that version and still the old page: no loop, no notice', dec({ running: 'abc1234', remote: 'def5678', attempted: 'def5678' }) === 'none:already-tried');
const ru = U.reloadUrl('https://ferrucci-lab.com/bloquitos/?ex=pendule&lang=es#x', 'DEF5678');
ok('the reload keeps the address and adds the version', ru === 'https://ferrucci-lab.com/bloquitos/?ex=pendule&lang=es&build=def5678#x', ru);
const cu = U.cleanUrl(ru);
ok('on arrival the version is read and taken out of the address', cu.changed && cu.arrived === 'def5678' && cu.url === 'https://ferrucci-lab.com/bloquitos/?ex=pendule&lang=es#x' && !U.cleanUrl(cu.url).changed, cu);
const mem = (v) => ({ getItem: () => v });
ok('a tried reload counts for ten minutes, then the notice may come back', U.readAttempt(mem(JSON.stringify({ build: 'def5678', at: 1000 })), 1000 + U.RETRY_MS - 1) === 'def5678' && U.readAttempt(mem(JSON.stringify({ build: 'def5678', at: 1000 })), 1000 + U.RETRY_MS) === '' && U.readAttempt(mem('not json'), 5) === '' && U.readAttempt(null, 5) === '');

for (const x of [d, d2]) fs.rmSync(x, { recursive: true, force: true });
console.log(bad ? bad + ' of ' + n + ' checks FAILED' : 'version stamp and update notice: ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
