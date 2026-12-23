/* What a student does, done in a real browser with the mouse and the keyboard: build a loop from the palette,
 * connect it, change values, write parameters, sweep, read the curves, undo, share.
 *
 *     node tests/ui.check.js
 *     CHROME=/usr/bin/google-chrome node tests/ui.check.js     with a browser already on the machine
 *
 * Needs Playwright (npm i playwright && npx playwright install chromium). Status 1 when a check fails. */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]), file = path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(data); });
});
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const URL = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const pg = await ctx.newPage(), errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
  await pg.goto(URL); await pg.waitForTimeout(600);
  const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
  const center = (id) => ev((id) => { const r = document.querySelector('[data-b="' + id + '"] .shape').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
  const port = (kind, id, i) => ev(([kind, id, i]) => { const r = document.querySelector('.phit[data-' + kind + '="' + id + ':' + i + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [kind, id, i]);
  const drag = async (a, b) => { await pg.mouse.move(a[0], a[1]); await pg.mouse.down(); await pg.mouse.move(b[0], b[1], { steps: 8 }); await pg.mouse.up(); await wait(70); };
  const pal = async (fam, i) => { await pg.click('#palFam [data-fam=' + fam + ']'); await pg.click('#palStrip [data-pal="' + i + '"]'); await wait(60); };

  // ---- a first-order loop built from nothing
  await ev(() => BQ.app.action('new'));
  await pal('src', 0); await pal('ops', 0); await pal('ops', 1); await pal('cont', 0);
  const ids = await ev(() => BQ.app.S.model.blocks.map((b) => b.id));
  ok('four blocks added from the palette', ids.length === 4);
  const where = [[200, 250], [360, 250], [480, 250], [640, 250]];
  for (let i = 0; i < 4; i++) await drag(await center(ids[i]), where[i]);
  ok('blocks dragged apart', new Set((await ev(() => BQ.app.S.model.blocks.map((b) => b.x + ',' + b.y)))).size === 4);
  await drag(await port('out', ids[0], 0), await port('in', ids[1], 0));
  await drag(await port('out', ids[1], 0), await port('in', ids[2], 0));
  let p = await port('out', ids[2], 0); await pg.mouse.click(p[0], p[1]); await wait(50);
  ok('a tap on an output starts a connection', await ev(() => !!BQ.app.S.connect));
  p = await center(ids[3]); await pg.mouse.click(p[0], p[1]); await wait(60);
  p = await port('out', ids[3], 0); await pg.mouse.click(p[0], p[1]); p = await center(ids[1]); await pg.mouse.click(p[0], p[1]); await wait(100);
  let st = await ev((id) => ({ w: BQ.app.S.model.wires.length, signs: BQ.app.block(id).p.signs, errs: BQ.app.run.errors.map((e) => e.code), res: !!BQ.app.run.res }), ids[1]);
  ok('four wires; the wire that closes the loop arrives with a minus; the simulation runs', st.w === 4 && st.signs === '+-' && !st.errs.length && st.res, st);
  const last = await ev((id) => { const r = BQ.app.run, s = r.sys.signals.find((q) => q.block === id); return r.res.Y[s.idx][r.res.t.length - 1]; }, ids[3]);
  ok('the loop settles at 1', Math.abs(last - 1) < 1e-3, last);
  p = await ev((id) => { const r = document.querySelector('[data-sign="' + id + ':1"] circle').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, ids[1]);
  await pg.mouse.click(p[0], p[1]); await wait(60);
  const signs = () => ev((id) => BQ.app.block(id).p.signs, ids[1]);
  ok('a tap on a sign changes it', await signs() === '++');
  await pg.keyboard.press('Control+z'); await wait(60); ok('Ctrl+Z', await signs() === '+-');
  await pg.keyboard.press('Control+y'); await wait(60); ok('Ctrl+Y', await signs() === '++');
  await pg.keyboard.press('Control+Shift+z'); await pg.keyboard.press('Control+z'); await wait(60); ok('undo once more', await signs() === '+-');

  // ---- a value that is a parameter name
  p = await center(ids[2]); await pg.mouse.click(p[0], p[1]); await wait(80);
  await pg.fill('[data-k="bp-k"]', 'K'); await wait(120);
  ok('an unknown name is reported', await ev(() => BQ.app.run.errors.some((e) => e.code === 'undef')));
  ok('the field keeps the focus while typing', await ev(() => document.activeElement.dataset.k) === 'bp-k');
  await pg.click('[data-addparam="K"]'); await wait(120);
  ok('the proposed fix defines it', await ev(() => BQ.app.run.errors.length === 0 && BQ.app.S.model.params.includes('K = 1')));
  const slide = (v, end) => ev(([v, end]) => { const e = document.querySelector('[data-k="pl-k"]'); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); if (end) e.dispatchEvent(new Event('change', { bubbles: true })); }, [v, end]);
  ok('the slider of the parameter is in the block editor', await pg.locator('[data-k="pl-k"]').count() === 1);
  await slide(1.63); await wait(80); ok('magnetic slider: 1.63 sticks to 1.6', Math.abs(await ev(() => BQ.app.run.pm.vals.get('K').s) - 1.6) < 1e-9);
  await slide(1.47, true); await wait(80); ok('free between the marks: 1.47 stays', Math.abs(await ev(() => BQ.app.run.pm.vals.get('K').s) - 1.47) < 0.011);

  // ---- parameters as a text
  await pg.click('#tabs [data-tab=params]'); await pg.click('[data-pview=texte]'); await wait(80);
  await pg.locator('[data-edta=params]').click(); await pg.keyboard.press('Control+End');
  await pg.keyboard.type('\nτ = 1/K [s]'); await wait(1250);
  st = await ev(() => ({ n: BQ.app.run.pm.nErr, tau: BQ.app.run.pm.vals.has('τ'), focus: document.activeElement.dataset.edta }));
  ok('a line with a Greek name and a unit', st.n === 0 && st.tau && st.focus === 'params', st);
  await pg.keyboard.type('\nw0 = sqrt(K) [ra'); await wait(200);
  ok('units are proposed after « [ »', await pg.locator('.pop.on .it').count() > 0);
  await pg.keyboard.press('Enter'); await wait(200);
  ok('Enter takes the unit', /\[rad/.test(await ev(() => BQ.app.S.model.params.split('\n').pop())));
  await pg.keyboard.type('\nxi'); await wait(200);
  ok('a Greek letter is proposed from its name', await pg.locator('.pop.on .it').count() > 0);
  await pg.keyboard.press('Enter'); await pg.keyboard.type(' = 0.5'); await wait(1250);
  ok('ξ = 0.5 is defined', await ev(() => BQ.app.run.pm.vals.has('ξ')));

  // ---- sweep
  await ev(() => document.querySelector('.gut [data-sweep="K"]').click()); await wait(250);
  ok('⇄ in the margin starts a sweep of 8 runs', await ev(() => !!(BQ.app.run.sw && BQ.app.run.runs.length === 8)));
  await ev(() => { const e = document.querySelector('[data-k="hl-card"]'); e.value = 7; e.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(150);
  ok('the slider picks the highlighted run', await ev(() => BQ.app.S.hi) === 7);
  for (const k of ['meas', 'phase', 'time']) { await pg.click('[data-ptab=' + k + ']'); await wait(250); ok('plots tab ' + k, await ev(() => BQ.app.S.plotTab) === k); }
  const gd = await pg.locator('#gT0').boundingBox();
  await pg.mouse.click(gd.x + gd.width / 2, gd.y + gd.height / 2); await wait(200);
  ok('a click in a plot does not leave its tab', await ev(() => BQ.app.S.plotTab) === 'time');
  await pg.click('#plPlay'); await wait(600);
  const tt = await ev(() => BQ.app.S.t); ok('▶ moves the instant shown', tt > 0 && tt < 10, tt);
  await pg.click('#plPlay'); await wait(80);

  // ---- wires by hand
  const w = await ev(() => { const id = BQ.app.S.model.wires[3].id, q = document.querySelector('.whit[data-w="' + id + '"]'), L = q.getTotalLength(), z = q.getPointAtLength(L / 2), m = q.getScreenCTM(); return [z.x * m.a + m.e, z.y * m.d + m.f]; });
  await pg.mouse.click(w[0], w[1]); await wait(80); ok('a wire can be selected', await ev(() => !!BQ.app.selWire()));
  await drag(w, [w[0], w[1] + 60]);
  ok('its free segment is moved by hand', await ev(() => { const q = BQ.app.S.model.wires[3]; return q.my != null || q.mx != null; }));
  await pg.click('#ctx [data-ctx=auto]'); await wait(60);
  ok('↺ gives the automatic route back', await ev(() => { const q = BQ.app.S.model.wires[3]; return q.my == null && q.mx == null; }));
  await pg.keyboard.press('Delete'); await wait(80);
  ok('Delete removes it, and the free input is reported', await ev(() => BQ.app.S.model.wires.length === 3 && BQ.app.run.errors[0].code === 'unconnected'));
  await pg.keyboard.press('Control+z'); await wait(80);
  await ev(() => { BQ.app.S.sel = BQ.app.S.model.blocks.map((b) => ({ b: b.id })); BQ.app.refresh(); });
  await pg.keyboard.press('Control+d'); await wait(120);
  ok('Ctrl+D duplicates blocks and wires', await ev(() => BQ.app.S.model.blocks.length === 8 && BQ.app.S.model.wires.length === 8));
  await pg.keyboard.press('Control+z'); await wait(80);

  // ---- link, examples, languages, styles
  const url = await ev(() => BQ.app.shareLink()), pg2 = await ctx.newPage();
  await pg2.goto(url); await pg2.waitForTimeout(600);
  ok('the share link opens the same diagram', await pg2.evaluate(() => BQ.app.S.model.blocks.length === 4 && BQ.app.S.model.params.includes('ξ')));
  await pg2.close();
  await pg.click('.hdr [data-act=examples]'); await wait(120); await pg.click('[data-example="4"]'); await wait(300);
  ok('an example opens', await ev(() => BQ.app.S.model.blocks.length === 8 && !BQ.app.run.errors.length));
  for (const l of ['en', 'es', 'fr']) { await pg.click('#langs [data-lang=' + l + ']'); await wait(150); ok('language ' + l, await ev(() => document.documentElement.lang) === l); }
  for (const s of ['laplace', 'din', 'temporel']) { await ev((s) => BQ.app.action('style:' + s), s); await wait(100); }
  // the phase plane of the pendulum: a click starts another trajectory
  await pg.goto(URL + '?ex=pendule'); await wait(900);
  const g2 = await pg.locator('#gP').boundingBox();
  await pg.mouse.click(g2.x + g2.width * 0.3, g2.y + g2.height * 0.3); await wait(800);
  ok('a click in the phase plane adds a trajectory', await pg.locator('[data-pact=clearextra]').count() === 1);
  ok('every text has its translation', (await ev(() => [...BQ.missing])).length === 0, await ev(() => [...BQ.missing]));
  ok('no error in the page', errors.length === 0, errors.slice(0, 4));
  await browser.close(); server.close();
  console.log(fails ? fails + ' FAILED of ' + count : 'ui: ' + count + ' checks passed');
  process.exit(fails ? 1 : 0);
})();
