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

  // ---- a first-order loop built from nothing: each block is chosen in the palette, then put down with a click
  await ev(() => BQ.app.action('new'));
  ok('« new » opens a tab', await ev(() => BQ.app.tabs.length) === 2);
  const where = [[200, 250], [360, 250], [480, 250], [640, 250]], kinds = [['src', 0], ['ops', 0], ['ops', 1], ['cont', 0]];
  for (let i = 0; i < 4; i++) {
    await pal(kinds[i][0], kinds[i][1]);
    ok('palette: block ' + i + ' is being placed', await ev(() => !!BQ.app.S.place));
    await pg.mouse.move(where[i][0] - 30, where[i][1] - 20); await pg.mouse.move(where[i][0], where[i][1]); await wait(40);
    if (i === 0) ok('it follows the pointer', await pg.locator('.ghostb').count() === 1);
    await pg.mouse.click(where[i][0], where[i][1]); await wait(60);
  }
  const ids = await ev(() => BQ.app.S.model.blocks.map((b) => b.id));
  ok('four blocks put down', ids.length === 4 && !(await ev(() => BQ.app.S.place)));
  for (let i = 0; i < 4; i++) { const c = await center(ids[i]); ok('block ' + i + ' is where the click was', Math.abs(c[0] - where[i][0]) < 12 && Math.abs(c[1] - where[i][1]) < 12, c); }
  // R turns the selected block, F flips it
  await pg.keyboard.press('r'); await wait(40);
  ok('R turns the selected block', await ev((id) => BQ.app.block(id).rot, ids[3]) === 1);
  await pg.keyboard.press('r'); await pg.keyboard.press('r'); await pg.keyboard.press('r'); await pg.keyboard.press('f'); await wait(40);
  ok('three more turns bring it back; F flips it', await ev((id) => (BQ.app.block(id).rot || 0) === 0 && BQ.app.block(id).flip === true, ids[3]));
  await pg.keyboard.press('f'); await wait(40);
  await drag(await port('out', ids[0], 0), await port('in', ids[1], 0));
  await drag(await port('out', ids[1], 0), await port('in', ids[2], 0));
  let p = await port('out', ids[2], 0); await pg.mouse.click(p[0], p[1]); await wait(50);
  ok('a tap on an output starts a wire', await ev(() => !!BQ.app.S.connect));
  p = await center(ids[3]); await pg.mouse.click(p[0], p[1]); await wait(60);
  // the feedback is drawn by hand: from the output, a turn under the blocks, then the sum
  p = await port('out', ids[3], 0);
  await drag(p, [p[0] + 40, p[1] + 90]);
  ok('letting go on the way makes a turn, and the wire goes on', await ev(() => !!(BQ.app.S.connect && BQ.app.S.connect.via.length === 2)));
  p = await center(ids[1]); await pg.mouse.move(p[0] + 60, p[1] + 60); await pg.mouse.click(p[0], p[1]); await wait(100);
  let st = await ev((id) => ({ w: BQ.app.S.model.wires.length, signs: BQ.app.block(id).p.signs, via: BQ.app.S.model.wires[3] && BQ.app.S.model.wires[3].via, errs: BQ.app.run.errors.map((e) => e.code), res: !!BQ.app.run.res }), ids[1]);
  ok('four wires; the one that closes the loop arrives with a minus and keeps its turn; the simulation runs', st.w === 4 && st.signs === '+-' && Array.isArray(st.via) && st.via.length >= 2 && !st.errs.length && st.res, st);
  const last = await ev((id) => { const r = BQ.app.run, s = r.sys.signals.find((q) => q.block === id); return r.res.Y[s.idx][r.res.t.length - 1]; }, ids[3]);
  ok('the loop settles at 1', Math.abs(last - 1) < 1e-3, last);
  // a branch: a second gain, fed by a wire pulled out of the middle of an existing wire
  await pal('ops', 1); await pg.mouse.click(560, 380); await wait(60);
  const g2 = (await ev(() => BQ.app.S.model.blocks.map((b) => b.id))).pop();
  await ev(() => BQ.app.select(null));
  const a = await port('out', ids[2], 0), b = await port('in', ids[3], 0);
  await drag([(a[0] + b[0]) / 2, a[1]], await port('in', g2, 0));
  ok('dragging from a wire draws a branch of the same signal', await ev(([g2, src]) => { const w = BQ.app.S.model.wires.find((q) => q.to[0] === g2); return !!w && w.from[0] === src; }, [g2, ids[2]]));
  ok('still no error', await ev(() => BQ.app.run.errors.length === 0));
  await ev((id) => { BQ.app.edit('test', () => BQ.app.removeBlocks([id])); }, g2);
  p = await ev((id) => { const r = document.querySelector('[data-sign="' + id + ':1"] circle').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, ids[1]);
  await pg.mouse.click(p[0], p[1]); await wait(60);
  const signs = () => ev((id) => BQ.app.block(id).p.signs, ids[1]);
  ok('a tap on a sign changes it', await signs() === '++');
  await pg.keyboard.press('Control+z'); await wait(60); ok('Ctrl+Z', await signs() === '+-');
  await pg.keyboard.press('Control+y'); await wait(60); ok('Ctrl+Y', await signs() === '++');
  await pg.keyboard.press('Control+Shift+z'); await pg.keyboard.press('Control+z'); await wait(60); ok('undo once more', await signs() === '+-');
  // the view: the mouse wheel zooms about the pointer, a touchpad moves it, a double click on the background shows everything
  const v0 = await ev(() => BQ.editor.view());
  const under = () => ev(([v, x, y]) => { const r = document.getElementById('diag').getBoundingClientRect(), w = BQ.editor.view(); return [(x - r.left - w.x) / w.k, (y - r.top - w.y) / w.k]; }, [0, 300, 200]);
  const w0 = await under();
  await pg.mouse.move(300, 200); await pg.mouse.wheel(0, -100); await wait(60);
  const v1 = await ev(() => BQ.editor.view()), w1 = await under();
  ok('the mouse wheel zooms in, the point under the pointer stays', v1.k > v0.k * 1.1 && Math.abs(w1[0] - w0[0]) < 0.5 && Math.abs(w1[1] - w0[1]) < 0.5, [v0, v1, w0, w1]);
  await pg.keyboard.down('Shift'); await pg.mouse.wheel(0, 100); await pg.keyboard.up('Shift'); await wait(60);
  const v1b = await ev(() => BQ.editor.view());
  ok('with Shift too: nothing special, it zooms back', Math.abs(v1b.k - v0.k) < 1e-6 * v0.k + 1e-9, [v0, v1b]);
  await wait(300); await pg.mouse.wheel(12.5, 7.5); await wait(60);
  const v1c = await ev(() => BQ.editor.view());
  ok('a touchpad (small steps, sideways too) moves the view', v1c.k === v1b.k && Math.abs(v1c.x - v1b.x + 12.5) < 0.01 && Math.abs(v1c.y - v1b.y + 7.5) < 0.01, [v1b, v1c]);
  await wait(300);
  await ev(() => BQ.editor.zoom(0.4)); await pg.mouse.dblclick(300, 420); await wait(120);
  const v2 = await ev(() => BQ.editor.view());
  ok('a double click on the background fits the diagram', v2.k > 0.9, v2);

  // ---- a value that is a parameter name
  p = await center(ids[2]); await pg.mouse.click(p[0], p[1]); await wait(80);
  await pg.fill('[data-k="bp-k"]', 'K'); await wait(120);
  ok('an unknown name is reported', await ev(() => BQ.app.run.errors.some((e) => e.code === 'undef')));
  ok('the field keeps the focus while typing', await ev(() => document.activeElement.dataset.k) === 'bp-k');
  await pg.click('[data-addparam="K"]'); await wait(120);
  ok('the proposed fix defines it', await ev(() => BQ.app.run.errors.length === 0 && BQ.app.S.model.params.includes('K = 1')));
  const slide = (v, end) => ev(([v, end]) => { const e = document.querySelector('[data-k="pl-k"]'); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); if (end) e.dispatchEvent(new Event('change', { bubbles: true })); }, [v, end]);
  ok('the slider of the parameter is in the block editor', await pg.locator('[data-k="pl-k"]').count() === 1);
  // (dragged with the mouse: the slider must stay the same element all along)
  const sb = await pg.locator('[data-k="pl-k"]').boundingBox();
  await ev(() => { document.querySelector('[data-k="pl-k"]')._mine = true; });
  await pg.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await pg.mouse.down();
  for (let k = 1; k <= 10; k++) { await pg.mouse.move(sb.x + sb.width / 2 + 5 * k, sb.y + sb.height / 2); await wait(25); }
  await pg.mouse.up(); await wait(80);
  ok('a slider is dragged in one go', await ev(() => document.querySelector('[data-k="pl-k"]')._mine === true && BQ.app.run.pm.vals.get('K').s > 1.2), await ev(() => BQ.app.run.pm.vals.get('K').s));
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
  const hb = await pg.locator('[data-k="hl-card"]').boundingBox(), h0 = await ev(() => BQ.app.S.hi);
  await ev(() => { document.querySelector('[data-k="hl-card"]')._mine = true; });
  await pg.mouse.move(hb.x + 13 + (hb.width - 26) * h0 / 7, hb.y + hb.height / 2); await pg.mouse.down();
  for (let k = 1; k <= 12; k++) { await pg.mouse.move(hb.x + 13 + (hb.width - 26) * (h0 + (7 - h0) * k / 12) / 7 + 4, hb.y + hb.height / 2); await wait(25); }
  await pg.mouse.up(); await wait(100);
  ok('the highlight slider is dragged in one go to the last run', await ev(() => BQ.app.S.hi === 7 && document.querySelector('[data-k="hl-card"]')._mine === true), await ev(() => BQ.app.S.hi));
  await pg.click('[data-pview=liste]'); await wait(100);
  const lb = await pg.locator('[data-k="hl-list"]').boundingBox();
  await ev(() => { document.querySelector('[data-k="hl-list"]')._mine = true; });
  await pg.mouse.move(lb.x + lb.width - 13, lb.y + lb.height / 2); await pg.mouse.down();
  for (let k = 1; k <= 12; k++) { await pg.mouse.move(lb.x + lb.width - 13 - (lb.width - 26) * k / 12 - 4, lb.y + lb.height / 2); await wait(25); }
  await pg.mouse.up(); await wait(100);
  ok('and so is the one of the list', await ev(() => BQ.app.S.hi === 0 && document.querySelector('[data-k="hl-list"]')._mine === true), await ev(() => BQ.app.S.hi));
  await pg.click('[data-pview=texte]'); await wait(100);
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
  ok('a segment of a selected wire is moved by hand', await ev(() => Array.isArray(BQ.app.S.model.wires[3].via)), await ev(() => BQ.app.S.model.wires[3].via));
  await pg.click('#ctx [data-ctx=auto]'); await wait(60);
  ok('↺ gives the automatic route back', await ev(() => BQ.app.S.model.wires[3].via === undefined));
  await pg.keyboard.press('Delete'); await wait(80);
  ok('Delete removes it, and the free input is reported', await ev(() => BQ.app.S.model.wires.length === 3 && BQ.app.run.errors[0].code === 'unconnected'));
  ok('once the diagram changed, the old curves are not shown any more', await ev(() => BQ.app.shown() === null));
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
  // tabs: an example opens in a tab of its own; the first diagram is still there
  const nt = await ev(() => BQ.app.tabs.length);
  await pg.click('.hdr [data-act=examples]'); await wait(120); await pg.click('[data-example="4"]'); await wait(300);
  ok('an example opens in a new tab', await ev(() => BQ.app.S.model.blocks.length === 8 && !BQ.app.run.errors.length) && await ev(() => BQ.app.tabs.length) === nt + 1);
  await pg.click('#tabbar [data-ctab="' + (nt - 1) + '"]'); await wait(200);
  ok('back to the first tab: its diagram and its history', await ev(() => BQ.app.S.model.blocks.length === 4 && BQ.app.hist.undo.length > 5));
  await pg.click('#tabbar [data-ctab="' + nt + '"]'); await wait(200);
  await pg.click('[data-menu=main]'); await wait(80);
  ok('the menu opens', await pg.locator('#menu [data-act=save]').count() === 1);
  await pg.keyboard.press('Escape');
  // plots and panel can be put away
  const box = (q) => ev((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, q);
  await pg.click('[data-dockpos=side]'); await wait(250);
  let cvB = await box('#cv'), dkB = await box('#dock');
  ok('plots beside the diagram', dkB.x >= cvB.r - 1 && dkB.h > cvB.h && dkB.w > 250 && await ev(() => document.querySelector('[data-dockpos=side]').classList.contains('on')), [cvB, dkB]);
  ok('there the time plots stand one under the other', await ev(() => !document.getElementById('pvTime').classList.contains('side')));
  await pg.click('[data-dockpos=max]'); await wait(250);
  cvB = await box('#cv'); dkB = await box('#dock');
  ok('plots enlarged: they cover the diagram', dkB.x <= cvB.x && dkB.r >= cvB.r && dkB.y <= cvB.y && dkB.b >= cvB.b, [cvB, dkB]);
  await pg.keyboard.press('Escape'); await wait(250);
  ok('Esc puts them back where they were', await ev(() => BQ.app.S.lay.dock === 'side'));
  await pg.click('[data-dockpos=bottom]'); await wait(250);
  cvB = await box('#cv'); dkB = await box('#dock');
  ok('plots under the diagram', dkB.y >= cvB.b - 1 && Math.abs(dkB.w - cvB.w) < 2, [cvB, dkB]);
  await pg.click('[data-dockpos=off]'); await wait(250);
  ok('plots hidden: nowhere on the page, the panel keeps its tab, a tab brings them back', await ev(() => !BQ.app.docked() && document.getElementById('plots').offsetParent === null && BQ.app.S.tab !== 'plots' && !document.querySelector('#tabs [data-tab=plots]') && !document.getElementById('dockTab').hidden));
  await pg.click('#dockTab'); await wait(250);
  ok('and brought back under the diagram', await ev(() => BQ.app.docked() && BQ.app.S.lay.dock === 'bottom'));
  // closing every curve leaves no curve (the automatic choice does not come back)
  const nsig = () => ev(() => document.querySelectorAll('#pChips [data-rmsig]').length);
  const n0 = await nsig();
  for (let i = 0; i < n0; i++) { await pg.click('#pChips [data-rmsig]'); await wait(150); }
  ok('every curve closed: none is left, and a note says so', n0 > 0 && await nsig() === 0 && await ev(() => !document.getElementById('pNote').hidden && document.getElementById('pvTime').hidden), n0);
  await pg.click('#pNote [data-addsig]'); await wait(120); await pg.click('#menu [data-sig]'); await wait(250);
  ok('a signal chosen from the note is plotted', await nsig() === 1 && await ev(() => !document.getElementById('pvTime').hidden));
  await pg.click('#panelHide'); await wait(150);
  ok('panel put away', await ev(() => document.getElementById('panel').offsetWidth === 0));
  await pg.click('#panelTab'); await wait(150);
  ok('and brought back', await ev(() => document.getElementById('panel').offsetWidth > 200));
  for (const l of ['en', 'es', 'fr']) { await pg.click('#langs [data-lang=' + l + ']'); await wait(150); ok('language ' + l, await ev(() => document.documentElement.lang) === l); }
  for (const s of ['laplace', 'din', 'temporel']) { await ev((s) => BQ.app.action('style:' + s), s); await wait(100); }
  // the phase plane of the pendulum: a click starts another trajectory
  await pg.goto(URL + '?ex=pendule'); await wait(900);
  const gph = await pg.locator('#gP').boundingBox();
  await pg.mouse.click(gph.x + gph.width * 0.3, gph.y + gph.height * 0.3); await wait(800);
  ok('a click in the phase plane adds a trajectory', await pg.locator('[data-pact=clearextra]').count() === 1);
  // measurements: the response with what is measured drawn on it
  await pg.goto(URL + '?ex=msd'); await wait(900);
  await pg.click('[data-ptab=meas]'); await wait(400);
  const an = await ev(() => { const g = document.getElementById('gM'); return { w: g.getBoundingClientRect().width, a: (g.layout.annotations || []).length, s: (g.layout.shapes || []).length }; });
  ok('measurements: a plot beside the table, with its marks', an.w > 300 && an.s >= 2 && an.a >= 2, an);
  await pg.click('[data-metric=Tp]'); await wait(300);
  ok('the row chosen in the table is the one in colour on the plot', await ev(() => document.getElementById('gM').layout.annotations.some((a) => /T<sub>p/.test(a.text) && a.font.size === 13)));
  ok('every text has its translation', (await ev(() => [...BQ.missing])).length === 0, await ev(() => [...BQ.missing]));
  ok('no error in the page', errors.length === 0, errors.slice(0, 4));
  await browser.close(); server.close();
  console.log(fails ? fails + ' FAILED of ' + count : 'ui: ' + count + ' checks passed');
  process.exit(fails ? 1 : 0);
})();
