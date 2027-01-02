/* What a student does, done in a real browser with the mouse and the keyboard: build a loop from the palette,
 * connect it, change values, write parameters, sweep, read the curves, undo, share.
 *
 *     node tests/ui.check.js
 *     UI_PART=2 node tests/ui.check.js                          one of its nine parts (as the deployment runs them, side by side)
 *     UI_TIMES=1 node tests/ui.check.js                         where the time goes (to keep the parts short and alike)
 *     node tests/all.js ui                                      the nine parts side by side, here
 *     CHROME=/usr/bin/google-chrome node tests/ui.check.js     with a browser already on the machine
 *
 * Needs Playwright (npm i playwright && npx playwright install chromium). Status 1 when a check fails. */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]), file = path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(data); });
});
// The checks are cut in nine parts, each of which starts from a page loaded anew, so that they can run side by
// side (UI_PART=1 … 9; without it, all of them one after the other). How long the publication takes is the
// longest part: a new section goes in the shortest one, and a part that passes a minute is cut again, where a
// page is loaded (UI_TIMES=1). PARTS is read by tests/all.js; the deployment lists the parts in its matrix.
const PARTS = 9, ONLY = +process.env.UI_PART || 0, part = (n) => !ONLY || ONLY === n;
let fails = 0, count = 0;
const ok = (name, v, info) => { count++; if (!v) { fails++; console.log('FAIL ' + name + (info === undefined ? '' : '  ' + JSON.stringify(info))); } };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const URL = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  // (every simulation in the page and at once, however slow the machine: what a long one does has its own checks, part 8)
  { const nc = browser.newContext.bind(browser); browser.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { window.BQ_SIM = window.BQ_SIM || { sync: Infinity }; }); return c; }; }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });      // (the offer of the first visit has its own checks, further on)
  const pg = await ctx.newPage(), errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
  await pg.goto(URL); await pg.waitForTimeout(600);
  const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
  const vp0 = pg.viewportSize();
  // UI_TIMES=1: the seconds gone at each page loaded anew, with its line — where a part can be cut, and how long each is
  if (process.env.UI_TIMES) { const t0 = Date.now(), go = pg.goto.bind(pg); pg.goto = (...a) => { console.log('TIME ' + ((Date.now() - t0) / 1000).toFixed(1).padStart(6) + ' s  line ' + ((new Error().stack.split('\n')[2] || '').match(/ui\.check\.js:(\d+)/) || [])[1]); return go(...a); }; process.on('exit', () => console.log('TIME ' + ((Date.now() - t0) / 1000).toFixed(1).padStart(6) + ' s  end')); }
  const center = (id) => ev((id) => { const r = document.querySelector('[data-b="' + id + '"] .shape').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
  const port = (kind, id, i) => ev(([kind, id, i]) => { const r = document.querySelector('.phit[data-' + kind + '="' + id + ':' + i + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [kind, id, i]);
  const drag = async (a, b) => { await pg.mouse.move(a[0], a[1]); await pg.mouse.down(); await pg.mouse.move(b[0], b[1], { steps: 8 }); await pg.mouse.up(); await wait(70); };
  const pal = async (fam, i) => { await pg.click('#palFam [data-fam=' + fam + ']'); await pg.click('#palStrip [data-pal="' + i + '"]'); await wait(60); };

  if (part(1)) {   // ======== part 1 of 9 (the lines of a part are not indented further: it is cut where the page is loaded anew)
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
  // R turns the selected block, Shift + F flips it
  await pg.keyboard.press('r'); await wait(40);
  ok('R turns the selected block', await ev((id) => BQ.app.block(id).rot, ids[3]) === 1);
  await pg.keyboard.press('r'); await pg.keyboard.press('r'); await pg.keyboard.press('r'); await pg.keyboard.press('Shift+F'); await wait(40);
  ok('three more turns bring it back; Shift + F flips it', await ev((id) => (BQ.app.block(id).rot || 0) === 0 && BQ.app.block(id).flip === true, ids[3]));
  await pg.keyboard.press('Shift+F'); await wait(40);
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
  ok('the slider of the parameter is in the block editor', await pg.locator('.spring[data-k="pl-k"]').count() === 1);
  // a spring slider, as in the circuit simulator: pressed anywhere, the value follows the displacement (×10 at the
  // right end), the element stays the same all along, and the knob comes back to the centre on release
  const K = () => ev(() => BQ.app.run.pm.vals.get('K').s);
  const sb = await pg.locator('[data-k="pl-k"]').boundingBox(), half = Math.max(40, (sb.width - 28) / 2), sy = sb.y + sb.height / 2, sx = sb.x + sb.width * 0.3;
  await ev(() => { document.querySelector('[data-k="pl-k"]')._mine = true; });
  await pg.mouse.move(sx, sy); await pg.mouse.down();
  for (let k = 1; k <= 10; k++) { await pg.mouse.move(sx + 5 * k, sy); await wait(25); }
  const want = Number(Math.pow(10, 50 / half).toPrecision(3));
  ok('spring slider: the value follows the displacement, in one go', await ev(() => document.querySelector('[data-k="pl-k"]')._mine === true) && Math.abs(await K() / want - 1) < 0.02, [await K(), want]);
  ok('the knob shows the displacement', await ev(() => /calc/.test(document.querySelector('[data-k="pl-k"] .sp-knob').style.left)));
  await pg.mouse.up(); await wait(420);
  ok('released: the knob is back at the centre, the scale is taken again around the new value', await ev(() => { const e = document.querySelector('[data-k="pl-k"]'); return !e.querySelector('.sp-knob').getAttribute('style') && e._mine === true; }) && +(await ev(() => document.querySelector('[data-k="pl-k"]').dataset.v)) === await K());
  const hist0 = await ev(() => BQ.app.hist.undo.length), k1 = await K();
  await pg.mouse.move(sx, sy); await pg.mouse.down(); await pg.mouse.move(sx - half * 0.5, sy, { steps: 6 }); await wait(60);
  ok('to the left: ÷√10 at half way', Math.abs(await K() / (k1 / Math.sqrt(10)) - 1) < 0.02, await K());
  await pg.mouse.move(sx - half - 30, sy, { steps: 6 }); await wait(60);
  ok('the left end is 0', await K() === 0);
  await pg.mouse.up(); await wait(420);
  ok('one drag is one step of the history', await ev(() => BQ.app.hist.undo.length) === hist0 + 1);
  await pg.mouse.move(sx, sy); await pg.mouse.down(); await pg.mouse.move(sx + half * 0.47, sy, { steps: 6 }); await pg.mouse.up(); await wait(420);
  ok('from 0 the scale is linear', Math.abs(await K() - 0.47) < 0.011, await K());
  await pg.focus('[data-k="pl-k"]'); await pg.keyboard.press('ArrowRight'); await wait(120);
  ok('→ on the slider: one notch up (×10^0.1)', Math.abs(await K() - Number((0.47 * Math.pow(10, 0.1)).toPrecision(3))) < 0.02 && await ev(() => BQ.app.S.sel.length === 1), await K());
  await pg.fill('[data-k="bp-k"]', 'K'); await ev(() => BQ.app.edit('k', (m) => { m.params = m.params.replace(/K = [-0-9.e]+/, 'K = 1.47'); })); await wait(150);

  // ---- a parameter is deleted from the list
  await pg.click('#tabs [data-tab=params]'); await pg.click('[data-pview=liste]'); await wait(120);
  await ev(() => BQ.app.edit('p', (m) => { m.params += '\nzz = 3 [s]'; })); await wait(200);
  const np = await ev(() => BQ.app.run.pm.Ls.filter((L) => L.kind === 'assign').length);
  ok('each line of the list has its delete button', await ev(() => document.querySelectorAll('.plist .lrow .ldel').length === document.querySelectorAll('.plist .lrow').length && document.querySelectorAll('.plist .ldel').length > 0));
  await pg.click('.plist .lrow:last-of-type .ldel'); await wait(250);
  ok('the button removes the parameter', await ev(() => !BQ.app.S.model.params.includes('zz') && !BQ.app.run.pm.defs.has('zz')) && await ev(() => BQ.app.run.pm.Ls.filter((L) => L.kind === 'assign').length) === np - 1);
  await pg.keyboard.press('Control+z'); await wait(200);
  ok('Ctrl+Z brings it back', await ev(() => BQ.app.run.pm.defs.has('zz')));
  await pg.click('.plist .lrow:last-of-type .ldel'); await wait(250);
  // ---- the list edits every part of a line: name (everywhere it is used), description, unit, value or expression
  const line = (re) => ev((src) => BQ.app.S.model.params.split('\n').find((l) => new RegExp(src).test(l)) || null, re.source);
  const kUse = await ev(() => BQ.app.S.model.blocks.filter((b) => Object.values(b.p).some((v) => v === 'K')).length);
  await pg.click('.plist [data-lfe^="name:"] >> nth=-1'); await wait(100);
  await pg.keyboard.type('Kp'); await pg.keyboard.press('Enter'); await wait(250);
  ok('rename in the list: the line, and the block that used the name', kUse > 0 && !!(await line(/^Kp\s*=/)) && !(await line(/^K\s*=/)) && await ev(() => BQ.app.S.model.blocks.filter((b) => Object.values(b.p).some((v) => v === 'Kp')).length) === kUse && await ev(() => BQ.app.run.errors.length === 0), await ev(() => BQ.app.S.model.params));
  await pg.fill('.plist .lrow:last-of-type .lunit', 'N/m'); await pg.keyboard.press('Enter'); await wait(200);
  ok('a unit is added from the list', /^Kp\s*=\s*[-0-9.]+ \[N\/m\]/.test(await line(/^Kp/)), await line(/^Kp/));
  await pg.fill('.plist .lrow:last-of-type .lcom', 'raideur du ressort'); await pg.keyboard.press('Enter'); await wait(200);
  ok('and a description', /\[N\/m\]\s+% raideur du ressort$/.test(await line(/^Kp/)), await line(/^Kp/));
  await pg.fill('.plist .lrow:last-of-type .lunit', ''); await pg.keyboard.press('Enter'); await wait(200);
  ok('the unit is removed by emptying its field, the description stays', /^Kp\s*=\s*[-0-9.]+\s+% raideur du ressort$/.test(await line(/^Kp/)), await line(/^Kp/));
  await pg.fill('.plist .lrow:last-of-type .num', '2*3'); await pg.keyboard.press('Enter'); await wait(250);
  ok('an expression typed as the value: the line becomes a computed one', /^Kp\s*=\s*2\*3\s+%/.test(await line(/^Kp/)) && await ev(() => BQ.app.run.pm.vals.get('Kp').s === 6) && await pg.locator('.plist .lrow:last-of-type .lexprin').count() === 1, await line(/^Kp/));
  await pg.fill('.plist .lrow:last-of-type .lexprin', '1.47'); await pg.keyboard.press('Enter'); await wait(250);
  ok('and back to a number, with its slider', await ev(() => BQ.app.run.pm.vals.get('Kp').s === 1.47) && await pg.locator('.plist .lrow:last-of-type .spring').count() === 1);
  await pg.click('.ladd'); await wait(200);
  ok('« add a parameter »: the new line asks for its name at once', await ev(() => document.activeElement.classList.contains('lname')));
  await pg.keyboard.type('Kp'); await pg.keyboard.press('Enter'); await wait(250);
  ok('a name already taken is reported in the list, with the line to correct', await pg.locator('.plist .lrow.err .lraw').count() === 1 && await ev(() => BQ.app.run.pm.nErr > 0));
  await pg.click('.plist .lrow.err .ldel'); await wait(200);
  ok('and the line can be removed', await ev(() => BQ.app.run.pm.nErr === 0));
  await ev(() => BQ.app.edit('k', (m) => { m.params = m.params.replace(/Kp/g, 'K'); m.blocks.forEach((b) => { for (const k in b.p) if (b.p[k] === 'Kp') b.p[k] = 'K'; }); })); await wait(200);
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
  const hb = await pg.locator('[data-k="hl-card-0"]').boundingBox(), h0 = await ev(() => BQ.app.S.hi);
  await ev(() => { document.querySelector('[data-k="hl-card-0"]')._mine = true; });
  await pg.mouse.move(hb.x + 13 + (hb.width - 26) * h0 / 7, hb.y + hb.height / 2); await pg.mouse.down();
  for (let k = 1; k <= 12; k++) { await pg.mouse.move(hb.x + 13 + (hb.width - 26) * (h0 + (7 - h0) * k / 12) / 7 + 4, hb.y + hb.height / 2); await wait(25); }
  await pg.mouse.up(); await wait(100);
  ok('the highlight slider is dragged in one go to the last run', await ev(() => BQ.app.S.hi === 7 && document.querySelector('[data-k="hl-card-0"]')._mine === true), await ev(() => BQ.app.S.hi));
  await pg.click('[data-pview=liste]'); await wait(100);
  const lb = await pg.locator('[data-k="hl-list-0"]').boundingBox();
  await ev(() => { document.querySelector('[data-k="hl-list-0"]')._mine = true; });
  await pg.mouse.move(lb.x + lb.width - 13, lb.y + lb.height / 2); await pg.mouse.down();
  for (let k = 1; k <= 12; k++) { await pg.mouse.move(lb.x + lb.width - 13 - (lb.width - 26) * k / 12 - 4, lb.y + lb.height / 2); await wait(25); }
  await pg.mouse.up(); await wait(100);
  ok('and so is the one of the list', await ev(() => BQ.app.S.hi === 0 && document.querySelector('[data-k="hl-list-0"]')._mine === true), await ev(() => BQ.app.S.hi));
  await pg.click('[data-pview=texte]'); await wait(100);
  for (const k of ['phase', 'time']) { await pg.click('[data-ptab=' + k + ']'); await wait(250); ok('plots tab ' + k, await ev(() => BQ.app.S.plotTab) === k); }
  const gd = await pg.locator('#gT0').boundingBox();
  await pg.mouse.click(gd.x + gd.width / 2, gd.y + gd.height / 2); await wait(200);
  ok('a click in a plot does not leave its tab', await ev(() => BQ.app.S.plotTab) === 'time');
  ok('the animation bar is put away at first, and the click in the plot did not move the instant shown', await ev(() => document.getElementById('plPlay').offsetWidth === 0 && !(BQ.app.S.t < BQ.app.run.opt.tEnd)), await ev(() => [document.getElementById('plPlay').offsetWidth, BQ.app.S.t]));
  { // the end of the simulation, changed without the animation: the instant shown stays the end (reported on 31/12: a dashed line left at the former end)
    const LT = await ev(async () => { const A = BQ.app, was = A.S.root.sim.tEnd, nap = () => new Promise((r) => setTimeout(r, 300)), out = [];
      const seen = () => { const q = document.querySelector('#gT0').layout.shapes[0]; out.push([A.S.t < A.shown().opt.tEnd, q.opacity]); };
      for (const te of ['4', '7', was]) { A.S.root.sim.tEnd = te; A.changed({ hard: true }); await nap(); seen(); }
      A.setPlayer(true); await nap(); BQ.plots.setT(2); await nap(); seen(); A.setPlayer(false); await nap(); seen(); return out; });
    ok('without the animation, no dashed line at an instant when the duration changes; with it, there is one', JSON.stringify(LT) === '[[false,0],[false,0],[false,0],[true,0.55],[false,0]]', LT); }
  await pg.click('#plOn'); await wait(200);
  ok('its box in the bar of the plots brings it', await ev(() => !document.getElementById('player').hidden && BQ.app.S.lay.player && document.getElementById('plPlay').offsetWidth > 0));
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
  await pg.click('[data-menu=main]'); await wait(80); await pg.click('#menu [data-act=examples]'); await wait(120); await pg.click('[data-ext=therm]'); await wait(120); await pg.click('[data-example="4"]'); await wait(300);
  ok('an example opens in a new tab', await ev(() => BQ.app.S.model.blocks.length === 8 && !BQ.app.run.errors.length) && await ev(() => BQ.app.tabs.length) === nt + 1);
  await pg.click('#tabbar [data-ctab="' + (nt - 1) + '"]'); await wait(200);
  ok('back to the first tab: its diagram and its history', await ev(() => BQ.app.S.model.blocks.length === 4 && BQ.app.hist.undo.length > 5));
  await pg.click('#tabbar [data-ctab="' + nt + '"]'); await wait(200);
  await pg.click('[data-menu=main]'); await wait(80);
  ok('the menu opens', await pg.locator('#menu [data-act=save]').count() === 1);
  { const mn = await ev(() => { const B = [...document.querySelectorAll('#menu > button')]; return { n: B.length, bare: B.filter((b) => { const g = b.querySelector('.mi'); return !g || (g.tagName === 'IMG' ? !(g.complete && g.naturalWidth > 0) : !g.children.length) || g.getBoundingClientRect().width < 14; }).map((b) => b.dataset.act), hues: new Set(B.map((b) => getComputedStyle(b.querySelector('.mi')).color)).size, logo: (document.querySelector('#menu [data-act=unditas] img.mi') || {}).src || '', words: B.every((b) => b.querySelector('.ml') && b.querySelector('.ml').textContent.trim().length > 2), state: (() => { const u = BQ.app.S.model.ui, q = (a) => document.querySelector('#menu [data-act="' + a + '"]').getAttribute('aria-checked') === 'true'; return q('toggle:names') === !!u.names && q('toggle:values') === !!u.values && q('player') === !!BQ.app.S.lay.player && q('toggle:names') === document.querySelector('#menu [data-act="toggle:names"]').classList.contains('tgon'); })(), boxes: B.filter((b) => b.getAttribute('role') === 'menuitemcheckbox').map((b) => b.dataset.act + '=' + b.getAttribute('aria-checked') + (b.querySelector('.msw') ? '' : '!')).join(' '), icons: new Set(B.map((b) => b.querySelector('.mi').outerHTML.replace(/class="[^"]*"/, ''))).size }; });
    ok('the menu: every line has its icon, drawn, and no two lines the same one', mn.n >= 15 && mn.bare.length === 0 && mn.words && mn.icons === mn.n, mn);
    ok('the menu: the icons have some colour, by family, and « Open in unditas » carries the logo of unditas', mn.hues >= 5 && /\/unditas\.svg$/.test(mn.logo), mn);
    ok('the menu: what is ticked or not shows it with a switch, and says it (aria-checked)', /^toggle:names=(true|false) toggle:values=(true|false) toggle:units=true player=(true|false)$/.test(mn.boxes) && mn.state, mn); }
  await pg.keyboard.press('Escape');
  // plots and panel can be put away
  const box = (q) => ev((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, q);
  await pg.click('#layCtl [data-lay=side]'); await wait(250);
  let cvB = await box('#cv'), dkB = await box('#dock');
  ok('plots beside the diagram', dkB.x >= cvB.r - 1 && dkB.h > cvB.h && dkB.w > 250 && await ev(() => document.querySelector('#layCtl [data-lay=side]').classList.contains('on') && !document.querySelector('#layCtl [data-lay=bottom]').classList.contains('on')), [cvB, dkB]);
  ok('there the time plots stand one under the other', await ev(() => !document.getElementById('pvTime').classList.contains('side')));
  await pg.click('[data-dockpos=max]'); await wait(250);
  cvB = await box('#cv'); dkB = await box('#dock');
  ok('plots enlarged: they cover the diagram', dkB.x <= cvB.x && dkB.r >= cvB.r && dkB.y <= cvB.y && dkB.b >= cvB.b, [cvB, dkB]);
  await pg.keyboard.press('Escape'); await wait(250);
  ok('Esc puts them back where they were', await ev(() => BQ.app.S.lay.dock === 'side'));
  await pg.click('#layCtl [data-lay=bottom]'); await wait(250);
  cvB = await box('#cv'); dkB = await box('#dock');
  ok('plots under the diagram', dkB.y >= cvB.b - 1 && Math.abs(dkB.w - cvB.w) < 2, [cvB, dkB]);
  const lc0 = await box('#layCtl');
  await pg.click('#layCtl [data-lay=bottom]'); await wait(250);
  ok('the button that is pressed hides the plots: they are nowhere on the page, and no tab appears elsewhere', await ev(() => !BQ.app.docked() && document.getElementById('plots').offsetParent === null && BQ.app.S.tab !== 'plots' && !document.querySelector('#tabs [data-tab=plots]') && !document.querySelector('.ftab')));
  await pg.click('#layCtl [data-lay=bottom]'); await wait(250);
  ok('the same button brings them back under the diagram', await ev(() => BQ.app.docked() && BQ.app.S.lay.dock === 'bottom'));
  // closing every curve leaves no curve (the automatic choice does not come back)
  const nsig = () => ev(() => document.querySelectorAll('#pChips [data-rmsig]').length);
  const n0 = await nsig();
  for (let i = 0; i < n0; i++) { await pg.click('#pChips [data-rmsig]'); await wait(150); }
  ok('every curve closed: none is left, and a note says so', n0 > 0 && await nsig() === 0 && await ev(() => !document.getElementById('pNote').hidden && document.getElementById('pvTime').hidden), n0);
  await pg.click('#pNote [data-addsig]'); await wait(120); await pg.click('#menu [data-sig]'); await wait(250);
  ok('the list of signals stays open once one is ticked', await ev(() => !document.getElementById('menu').hidden && document.querySelectorAll('#menu [data-sig].on').length === 1)); await pg.keyboard.press('Escape');
  ok('a signal chosen from the note is plotted', await nsig() === 1 && await ev(() => !document.getElementById('pvTime').hidden));
  await pg.click('#layCtl [data-lay=panel]'); await wait(150);
  ok('panel put away with its button of the header', await ev(() => document.getElementById('panel').offsetWidth === 0));
  const lc1 = await box('#layCtl');
  ok('the three buttons did not move', Math.abs(lc1.x - lc0.x) < 0.5 && Math.abs(lc1.y - lc0.y) < 0.5 && Math.abs(lc1.w - lc0.w) < 0.5, [lc0, lc1]);
  // double click on a block: its properties, the panel coming back
  p = await center(ids[2]); await pg.mouse.dblclick(p[0], p[1]); await wait(250);
  ok('a double click on a block opens its properties (the panel comes back)', await ev((id) => document.getElementById('panel').offsetWidth > 200 && BQ.app.S.tab === 'bloc' && BQ.app.S.sel.length === 1 && BQ.app.S.sel[0].b === id && document.activeElement.classList.contains('fld'), ids[2]), await ev(() => [BQ.app.S.tab, BQ.app.S.lay.panel, document.activeElement.className]));
  await pg.keyboard.press('Escape');
  await ev(() => { BQ.app.S.tab = 'params'; BQ.app.refresh(); }); await pg.mouse.dblclick(p[0], p[1]); await wait(250);
  ok('from another tab too', await ev(() => BQ.app.S.tab === 'bloc'));
  await pg.keyboard.press('Escape');
  await pg.click('#layCtl [data-lay=panel]'); await wait(150); await pg.click('#layCtl [data-lay=panel]'); await wait(150);
  ok('and brought back', await ev(() => document.getElementById('panel').offsetWidth > 200));
  // the panel is put away from its own tabs too: a cross at their right end, as on the bar of the plots
  ok('the tabs of the panel end with « hide the panel », at the right end, and no tab is cut for it', await ev(() => { const b = document.getElementById('panelClose'), r = b.getBoundingClientRect(), q = document.querySelector('.ptabs').getBoundingClientRect(), tb = [...document.querySelectorAll('#tabs button')]; return b.offsetWidth >= 28 && !!b.title && Math.abs(q.right - r.right - 10) <= 2 && tb.every((x) => x.scrollWidth <= x.clientWidth && x.getBoundingClientRect().right <= r.left); }));
  await pg.click('#panelClose'); await wait(150);
  ok('it hides the panel, and the button of the header is no longer pressed', await ev(() => document.getElementById('panel').offsetWidth === 0 && !BQ.app.S.lay.panel && !document.querySelector('#layCtl [data-lay=panel]').classList.contains('on')));
  await pg.click('#layCtl [data-lay=panel]'); await wait(150);
  ok('the button of the header brings it back', await ev(() => document.getElementById('panel').offsetWidth > 200));
  for (const l of ['en', 'es', 'fr']) { await pg.click('#langs [data-lang=' + l + ']'); await wait(150); ok('language ' + l, await ev(() => document.documentElement.lang) === l); }
  for (const s of ['laplace', 'din', 'temporel']) { await ev((s) => BQ.app.action('style:' + s), s); await wait(100); }
  // the phase plane of the pendulum: a click starts another trajectory
  await pg.goto(URL + '?ex=pendule'); await wait(900);
  const gph = await pg.locator('#gP').boundingBox();
  await pg.mouse.click(gph.x + gph.width * 0.3, gph.y + gph.height * 0.3); await wait(800);
  ok('a click in the phase plane adds a trajectory', await pg.locator('[data-pact=clearextra]').count() === 1);
  // phase plane, animated as in unditas: the part to come in grey (or not drawn), the travelled part in colour,
  // the state vector and its derivative, the view that follows the point
  await ev(() => { BQ.app.setPlayer(true); BQ.plots.setT(0.4 * BQ.app.run.opt.tEnd); }); await wait(500);
  const phs = () => ev(() => { const g = document.getElementById('gP'), tr = g.data.filter((d) => d.mode === 'lines' && d.x.length > 50); const n = BQ.app.run.res.t.length; return { opts: document.querySelectorAll('#phOpts [data-pho]').length, grey: g.data.some((d) => d.x.length === n && d.opacity === 0.5), hidden: g.data.some((d) => d.x.length === n && d.opacity === 0), part: g.data[g.data.findIndex((d) => d.text)].x.length, n, arrows: (g.layout.annotations || []).length, xr: g.layout.xaxis.range.slice() }; });
  let ph1 = await phs();
  ok('animated phase plane: five options, the whole trajectory in grey, the travelled part over it', ph1.opts === 5 && ph1.grey && ph1.part > 5 && ph1.part < ph1.n, ph1);
  ok('state vector and derivative vector are drawn', ph1.arrows === 2, ph1);
  await pg.click('[data-pho=full]'); await wait(300);
  let ph2 = await phs();
  ok('« Complet » off: the part to come is not drawn, the axes do not move', ph2.hidden && !ph2.grey && Math.abs(ph2.xr[0] - ph1.xr[0]) < 1e-9 && Math.abs(ph2.xr[1] - ph1.xr[1]) < 1e-9, ph2);
  await pg.click('[data-pho=vec]'); await pg.click('[data-pho=dvec]'); await wait(300);
  ok('vectors off', (await phs()).arrows === 0);
  await pg.click('[data-pho=zoom]'); await wait(300);
  const ph3 = await phs();
  await ev(() => BQ.plots.setT(0.9 * BQ.app.run.opt.tEnd)); await wait(300);
  const ph4 = await phs();
  ok('« Zoom »: the view follows the point and tightens', (ph3.xr[1] - ph3.xr[0]) < (ph1.xr[1] - ph1.xr[0]) && (ph4.xr[1] - ph4.xr[0]) < (ph3.xr[1] - ph3.xr[0]) && ph4.part > ph3.part, [ph1.xr, ph3.xr, ph4.xr]);
  await ev(() => { Object.assign(BQ.app.S.lay.ph, { full: true, trace: true, vec: true, dvec: true, zoom: false }); BQ.app.setPlayer(false); }); await wait(300);
  ok('animation off: the whole trajectory in colour, no vector', await ev(() => { const g = document.getElementById('gP'); return g.data[g.data.findIndex((d) => d.text)].x.length === BQ.app.run.res.t.length && !(g.layout.annotations || []).length && !(g.layout.shapes || []).length; }));
  // constant sampling period, chosen in the Simulation tab
  await pg.click('#tabs [data-tab=sim]'); await wait(150);
  // a button gives way under the finger: without it nothing says that the press was taken
  { const bt = pg.locator('.simtab [data-act="csv"]'); await bt.scrollIntoViewIfNeeded(); const bb = await bt.boundingBox();
    const tf = () => ev(() => getComputedStyle(document.querySelector('.simtab [data-act="csv"]')).transform);
    const rest = await tf(); await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await pg.mouse.down(); await wait(220); const down = await tf();
    await pg.mouse.move(bb.x + bb.width / 2, bb.y - 60); await pg.mouse.up(); await wait(220);            // (released outside: nothing is exported)
    ok('a pressed button shrinks a little, and comes back', rest === 'none' && /^matrix\(0\.9/.test(down) && await tf() === 'none', [rest, down]); }
  ok('Simulation: the Dynamics card is folded at first', await pg.locator('.simtab .fold:not(.open) [data-fold=dyn]').count() === 1 && await pg.locator('.simtab table.mat').count() === 0);
  await pg.click('[data-fold=dyn]'); await wait(120);
  ok('a click unfolds it', await pg.locator('.simtab .fold.open table.mat').count() === 1);
  await pg.click('[data-fold=dyn]'); await wait(120);
  await pg.click('.simtab [data-simhelp] >> nth=0'); await wait(150);
  ok('« ? » opens a window that explains steps, events, algebraic loops and the four methods', await ev(() => !document.getElementById('modal').hidden && document.querySelectorAll('#mbox .shm').length === 4 && document.querySelectorAll('#mbox h3').length === 5));
  await pg.keyboard.press('Escape'); await wait(100);
  // (from the first tab to the cross « hide the panel » that ends them)
  const tw = await ev(() => { const a = document.getElementById('tabs').getBoundingClientRect(), c = document.getElementById('panelClose').getBoundingClientRect(), b = document.getElementById('pbody').getBoundingClientRect(); return [(c.width ? c.right : a.right) - a.left, b.width, c.left - a.right]; });
  ok('the tabs of the panel, with the cross that ends them, take its whole width', tw[0] > tw[1] - 30 && tw[2] < 12, tw);
  ok('results at a constant period: 2001 samples by default', await ev(() => { const r = BQ.app.run.res; return r.t.length === 2001 && r.t[7] === 7 * r.dt; }));
  await pg.fill('[data-sim=dt]', '0.001'); await wait(400);
  ok('Δt typed in the Simulation tab is the one of the results (and of the CSV)', await ev(() => { const r = BQ.app.run.res; return r.dt === 0.001 && r.t[1] === 0.001 && r.t.length === Math.round(BQ.app.run.opt.tEnd / 0.001) + 1; }), await ev(() => [BQ.app.run.res.dt, BQ.app.run.res.t.length]));
  await pg.fill('[data-sim=dt]', ''); await wait(300);
  // only two views of the plots: time and phase plane (the measurements were taken out)
  await pg.goto(URL + '?ex=msd&plot=meas'); await wait(900);
  ok('no measurements view: two tabs, no menu entry, an old link falls back on the time plots', await pg.locator('[data-ptab]').count() === 2 && await pg.locator('[data-ptab=meas]').count() === 0 && await ev(() => BQ.app.S.plotTab === 'time' && !document.getElementById('pvTime').hidden));
  await pg.click('[data-menu=main]'); await wait(80);
  ok('nothing about measurements in the menu', await pg.locator('#menu [data-act=meas]').count() === 0);
  await pg.keyboard.press('Escape');
  ok('Plotly\'s own notices are off', await ev(() => document.getElementById('gT0')._context.showTips === false));
  // text view: a long swept range does not push the button of its line out of the margin
  await pg.goto(URL + '?ex=msd'); await wait(900);
  await ev(() => { BQ.app.edit('p', (m) => { m.params = m.params.replace('k  = 40', 'k  = 0.4071'); }); BQ.panel.toggleSweep('k'); BQ.app.S.tab = 'params'; BQ.app.S.paramView = 'texte'; BQ.app.refresh(); }); await wait(400);
  ok('the highlighted sweep button stays whole in its margin', await ev(() => { const b = document.querySelector('.gut .gsw.on'), g = document.querySelector('.gut'); if (!b) return false; const r = b.getBoundingClientRect(), q = g.getBoundingClientRect(); return r.right <= q.right - 2 && r.left >= q.left && r.top >= q.top && r.width === 26; }), await ev(() => { const b = document.querySelector('.gut .gsw.on'); return b ? [b.getBoundingClientRect().right, document.querySelector('.gut').getBoundingClientRect().right, document.querySelector('.gut .rng').textContent] : null; }));
  // ---- palette: families two by two, a scrollbar of its own that never hides
  await pg.goto(URL + '?ex=msd'); await wait(900);
  const fam = await ev(() => [...document.querySelectorAll('#palFam button')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
  ok('the six families (five of blocks, and « Other », with the Text block) stand two by two, on three rows, the magnifier at the end of the last one', fam.length === 7 && fam[6][1] === fam[5][1] && fam[6][0] > fam[5][0] && fam[0][1] === fam[1][1] && fam[2][1] === fam[3][1] && fam[4][1] === fam[5][1] && fam[2][1] > fam[0][1] && fam[0][0] === fam[2][0] && fam[1][0] === fam[3][0] && fam[4][1] > fam[2][1] && fam[4][0] === fam[0][0] && fam[5][0] === fam[1][0], fam);
  const pbar = () => ev(() => { const b = document.getElementById('palBar'), t = document.getElementById('palThumb'), s = document.getElementById('palStrip'), r = b.getBoundingClientRect(), q = t.getBoundingClientRect(); return { off: b.classList.contains('off'), vis: getComputedStyle(b).visibility, h: r.height, tw: q.width, bw: r.width, tl: q.left - r.left, sl: s.scrollLeft, over: s.scrollWidth - s.clientWidth, y: r.top + r.height / 2, x: q.left + q.width / 2 }; });
  await pg.setViewportSize({ width: 1000, height: 700 }); await wait(300);
  let pb0 = await pbar();
  ok('more blocks than the strip shows: its scrollbar is there, with a thumb', pb0.over > 20 && !pb0.off && pb0.vis === 'visible' && pb0.h >= 6 && pb0.tw > 30 && pb0.tw < pb0.bw && pb0.tl < 1, pb0);
  await pg.mouse.move(pb0.x, pb0.y); await pg.mouse.down(); await pg.mouse.move(pb0.x + 400, pb0.y, { steps: 5 }); await pg.mouse.up(); await wait(100);
  let pb1 = await pbar();
  ok('dragging the thumb scrolls the strip to its end', Math.abs(pb1.sl - pb1.over) < 2 && Math.abs(pb1.tl + pb1.tw - pb1.bw) < 1.5, pb1);
  await pg.mouse.move(pb1.x, pb1.y - 40); await pg.mouse.wheel(0, -2000); await wait(100);
  pb1 = await pbar();
  ok('the wheel over the strip moves it, and the thumb follows', pb1.sl === 0 && pb1.tl < 1, pb1);
  await pg.setViewportSize({ width: 2400, height: 900 }); await wait(300);
  ok('every block in sight: no scrollbar', (await pbar()).off);
  await pg.setViewportSize(vp0); await wait(300);
  // ---- the right button: no browser menu, except in the text fields; the tabs of the diagrams have their own
  const rclick = (sel) => ev((sel) => { const el = document.querySelector(sel), r = el.getBoundingClientRect(); const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 5, clientY: r.top + 5 }); el.dispatchEvent(e); return e.defaultPrevented; }, sel);
  ok('no browser menu on the plots, the panel, the palette or the header', await rclick('#plots') && await rclick('#pbody') && await rclick('#pal') && await rclick('.brand'));
  ok('the logo opens the site in another tab: the diagram stays where it is', await ev(() => { const a = document.querySelector('.brand'); return a.target === '_blank' && /noopener/.test(a.rel) && /\/$/.test(a.getAttribute('href')); }));
  await pg.click('#tabs [data-tab=sim]'); await wait(100);
  ok('a text field keeps its own (copy, paste)', !(await rclick('[data-sim=tEnd]')));
  await ev(() => { BQ.app.newTab(BQ.examples.list()[1].build()); BQ.app.newTab(BQ.examples.list()[3].build()); }); await wait(300);
  const nt0 = await ev(() => BQ.app.tabs.length);
  await pg.click('#tabbar [data-ctab="1"]', { button: 'right' }); await wait(150);
  ok('right click on a tab: every line has its icon', await ev(() => [...document.querySelectorAll('#menu [data-tabact]')].every((b) => b.querySelector('svg.mi') && b.querySelector('svg.mi').children.length)));
  // (a long name is cut on its tab: the whole of it is in what pops up, before « double click: rename »)
  { const r = await ev(async () => { const A = BQ.app, was = A.S.model.name, long = 'Masa – resorte – amortiguador con rozamiento seco y "dos" topes <v2>', tip = () => document.querySelector('#tabbar .ctab.on').title.split('\n'); A.S.model.name = long; A.refresh(); const a = tip(), n = document.querySelector('#tabbar .ctab.on .ctab-name'), cut = n.scrollWidth > n.clientWidth; A.S.model.name = ''; A.refresh(); const b = tip(); A.S.model.name = was; A.refresh(); return { a, b, cut, long, tab: BQ.t('tab_tip'), un: BQ.t('untitled'), back: tip()[0] === (was || BQ.t('untitled')) }; });
    ok('the tooltip of a tab: the whole name of the diagram, then how to rename it', r.cut && r.a.length === 2 && r.a[0] === r.long && r.a[1] === r.tab && r.b[0] === r.un && r.back, r); }
  ok('right click on a tab: rename, duplicate, clear, close, close the others, close all', await ev(() => !document.getElementById('menu').hidden && document.querySelectorAll('#menu [data-tabact]').length === 6));
  await pg.click('#menu [data-tabact^="dup"]'); await wait(250);
  ok('« duplicate » opens a copy in a new tab', await ev((n) => BQ.app.tabs.length === n + 1 && /\(copie\)|\(copy\)|\(copia\)/.test(BQ.app.S.model.name) && BQ.app.S.model.blocks.length > 0, nt0));
  // (« clear », from another tab: that diagram alone, asked first; Undo brings back its blocks, its report, its equations)
  { const look = () => ev(() => { const A = BQ.app, r = A.S.root; return [A.tabs.length, A.tabIdx, r.blocks.length, r.name, r.paper && r.paper.title ? 1 : 0, r.eq ? 1 : 0].join('|'); });
    const was = await ev(() => { const A = BQ.app, m = A.tabs[1].model; m.paper = BQ.paper.clean({ title: 'T' }); m.eq = { text: 'a = 1' }; return [A.tabs.length, 1, m.blocks.length, m.name, m.paper ? 1 : 0, 1].join('|'); });
    await pg.click('#tabbar [data-ctab="1"]', { button: 'right' }); await wait(150); await pg.click('#menu [data-tabact^="clear"]'); await wait(200);
    const asked = await ev(() => !document.getElementById('modal').hidden && BQ.app.tabs[1].model.blocks.length > 0);
    await pg.click('#tabClearOk'); await wait(250);
    const empty = await look(); await ev(() => BQ.app.undo()); const back = await look(); await ev(() => BQ.app.redo()); const again = await look(); await ev(() => BQ.app.undo()); const last = await look();
    const p = was.split('|'), none = [p[0], 1, 0, p[3], 0, 0].join('|');
    ok('« clear » empties that diagram alone, asked first, and Undo brings all of it back', asked && empty === none && back === was && again === none && last === was, { asked, was, empty, back, again, last });
    await ev(() => BQ.app.newTab()); await wait(150); await pg.click('#tabbar .ctab.on', { button: 'right' }); await wait(150);
    ok('« clear » is off on an empty diagram', await ev(() => document.querySelector('#menu [data-tabact^="clear"]').disabled));
    await pg.keyboard.press('Escape'); await ev(() => BQ.app.closeTab(BQ.app.tabIdx)); await wait(200); }
  await pg.click('#tabbar [data-ctab="1"]', { button: 'right' }); await wait(150); await pg.click('#menu [data-tabact^="others"]'); await wait(200);
  ok('« close the others » asks first when diagrams would be lost', await ev(() => !document.getElementById('modal').hidden && !!document.getElementById('tabCloseOk')));
  const keepName = await ev(() => BQ.app.tabs[1].model.name);
  await pg.click('#tabCloseOk'); await wait(250);
  ok('then keeps that tab alone', await ev((nm) => BQ.app.tabs.length === 1 && BQ.app.S.model.name === nm, keepName), [keepName, await ev(() => BQ.app.S.model.name)]);
  await pg.click('#tabbar [data-ctab="0"]', { button: 'right' }); await wait(150); await pg.click('#menu [data-tabact^="all"]'); await wait(200); await pg.click('#tabCloseOk'); await wait(250);
  ok('« close all » leaves one empty diagram', await ev(() => BQ.app.tabs.length === 1 && BQ.app.S.model.blocks.length === 0));
  // ---- function block: a window with everything an expression may hold; a click writes it at the caret
  await pg.goto(URL + '?ex=ressort'); await wait(900);
  await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'fn'); BQ.app.select({ b: b.id }, { open: true }); BQ.app.edit('f', () => { b.p.f = 'k*u'; }); }); await wait(250);
  ok('the function block offers the window instead of a line of examples', await pg.locator('#pbody [data-fxhelp]').count() === 1 && !(await ev(() => /sqrt\(abs\(u\)\)/.test(document.getElementById('pbody').textContent))));
  await pg.click('[data-k="bp-f"]'); await ev(() => { const f = document.querySelector('[data-k="bp-f"]'); f.setSelectionRange(2, 3); });
  await pg.click('#pbody [data-fxhelp]'); await wait(200);
  ok('the window lists variables, operators, constants, every function and examples', await ev(() => { const fn = Object.keys(BQ.expr.FN).filter((k) => k !== 'log'), txt = [...document.querySelectorAll('#mbox .fxi code')].map((c) => c.textContent); return document.querySelectorAll('#mbox .fxw h3').length === 5 && fn.every((k) => txt.some((x) => x.startsWith(k + '('))); }));
  await pg.click('#mbox [data-fxins="tanh()"]'); await wait(250);
  ok('a click on a function wraps what was selected and leaves the caret inside', await ev(() => { const b = BQ.app.selBlock(), f = document.activeElement; return b.p.f === 'k*tanh(u)' && f.dataset.k === 'bp-f' && f.selectionStart === 8; }), await ev(() => [BQ.app.selBlock().p.f, document.activeElement.dataset.k, document.activeElement.selectionStart]));
  await pg.click('#pbody [data-fxhelp]'); await wait(200);
  ok('in the window the examples come right after the variables, before the list of functions', await ev(() => { const h = [...document.querySelectorAll('#mbox .fxw h3')].map((x) => x.textContent); return h[0] === BQ.t('fx_g_var') && h[1] === BQ.t('fx_g_ex'); }));
  await pg.click('#mbox [data-fxins="u^2"]'); await wait(250);
  ok('an example is a whole expression: it replaces what the field holds', await ev(() => BQ.app.selBlock().p.f === 'u^2' && document.querySelector('[data-k="bp-f"]').value === 'u^2'), await ev(() => BQ.app.selBlock().p.f));
  // how the input is called is said under the field, and written by a button; a function comes with it in its parentheses
  { const fld = () => ev(() => { const f = document.querySelector('[data-k="bp-f"]'); return [BQ.app.selBlock().p.f, f.value, document.activeElement === f, f.value.slice(f.selectionStart, f.selectionEnd), f.selectionStart]; });
    const setF = async (v) => { await ev((x) => { const b = BQ.app.selBlock(); BQ.app.edit('f', () => { b.p.f = x; }, null, { hard: true }); }, v); await wait(200); };
    const pick = async (code) => { await pg.click('#pbody [data-fxhelp]'); await wait(200); await pg.click('#mbox [data-fxins="' + code + '"]'); await wait(250); };
    ok('function block: under the field, « the input is written u », with an example, and buttons u and t', await ev(() => { const p = document.querySelector('#pbody .fnin'); return !!p && p.textContent.startsWith(BQ.t('fn_in1')) && / u .*log10\(u\)/.test(BQ.tIn('fn_in1', 'en')) && JSON.stringify([...p.querySelectorAll('[data-fnvar]')].map((b) => b.textContent)) === '["u","t"]'; }), await ev(() => (document.querySelector('#pbody .fnin') || {}).textContent));
    await setF(''); await pick('log10()');
    { const r = await fld(); ok('function block, empty field: « log10 » from the window is written log10(u), the u selected — not « log10() », which is an error', r[0] === 'log10(u)' && r[1] === 'log10(u)' && r[2] && r[3] === 'u' && await ev(() => BQ.app.run.errors.length === 0), r); }
    await pg.keyboard.type('2*u'); await wait(250);
    { const r = await fld(); ok('… and what is typed next replaces it', r[0] === 'log10(2*u)', r); }
    await setF(''); await pick('atan2()');
    { const r = await fld(); ok('a function of two arguments comes with both — atan2(u, 1), the 1 selected', r[0] === 'atan2(u, 1)' && r[3] === '1' && await ev(() => BQ.app.run.errors.length === 0), r); }
    await setF('3*'); await pg.click('[data-k="bp-f"]'); await pg.keyboard.press('End'); await pg.click('#pbody [data-fnvar="u"]'); await wait(250);
    { const r = await fld(); ok('the u button writes u at the caret, which stays in the field after it', r[0] === '3*u' && r[2] && r[4] === 3, r); }
    await ev(() => { const b = BQ.app.selBlock(); BQ.app.edit('n', () => { b.p.n = '2'; b.p.f = ''; }, null, { hard: true }); }); await wait(250);
    ok('with two inputs: « written u1, u2… », buttons u1, u2 and t', await ev(() => { const p = document.querySelector('#pbody .fnin'); return p.textContent.startsWith(BQ.t('fn_inn')) && /u1, u2/.test(BQ.t('fn_inn')) && JSON.stringify([...p.querySelectorAll('[data-fnvar]')].map((b) => b.textContent)) === '["u1","u2","t"]'; }));
    await pick('max()');
    { const r = await fld(); ok('… and max from the window is written max(u1, u2), both selected', r[0] === 'max(u1, u2)' && r[3] === 'u1, u2', r); }
    await ev(() => { const b = BQ.app.selBlock(); BQ.app.edit('n', () => { b.p.n = '1'; b.p.f = 'u^2'; }, null, { hard: true }); }); await wait(250);
    await pg.click('#pbody [data-fxhelp]'); await wait(200); }
  }
  if (part(2)) {   // ======== part 2 of 9
  // ---- every editor in the same order; a formula before its curve; help on the kinds of source and on what a value may be
  await pg.goto(URL + '?ex=frottement&lang=fr'); await wait(900);
  const made = await ev(() => { const A = BQ.app, out = {}; let x = 40; for (const ty of Object.keys(BQ.blocks.DEFS)) { if (ty === 'src') continue; out[ty] = A.addBlock(ty, {}, x, 600).id; x += 90; } out.fx = A.addBlock('src', { kind: 'formule' }, x, 600).id; out.sin = A.addBlock('src', { kind: 'sinus' }, x + 90, 600).id; A.changed({ hard: true }); return out; });
  const openB = async (k) => { await ev((id) => BQ.app.select({ b: id }, { open: true }), made[k]); await wait(220); };
  const orderBad = [];
  for (const k of Object.keys(made)) {
    await openB(k);
    const r = await ev(() => { const top = (q) => { const el = document.querySelector('#pbody ' + q); return el ? el.getBoundingClientRect().top + document.querySelector('#pbody').scrollTop : null; };
      const b = BQ.app.selBlock(), d = top('.bloc > .bdesc'), n = top('.bsig'), c = top('[data-live="chr"]'), f = top('[data-bp], textarea[data-edta]'), typed = ['fn', 'ifelse', 'table'].includes(b.type);
      return { d, n, c, f, typed, ok: d != null && (n == null || d < n) && (c == null || f == null || (typed ? f < c : c < f)) && (c == null || !!document.querySelector('#pbody .fsec + [data-live="chr"]')) }; });
    if (!r.ok) orderBad.push([k, r]);
  }
  ok('every block editor: what the block is, the name of its signal, then its values — a typed expression or table before its curve, a curve tuned with sliders just above them, each curve under a title', orderBad.length === 0, orderBad);
  // the characteristic of a non-linear block: where it worked follows the curve (a step at the input used to draw a
  // diagonal from the origin to the last point), and the operating point is there only with the animation bar
  { const chr = await ev(async () => {
      // (alone in the diagram for the time of the check: the blocks of the list above are not connected, so nothing runs)
      const A = BQ.app, keep = [A.S.model.blocks, A.S.model.wires]; A.S.model.blocks = []; A.S.model.wires = [];
      const st = A.addBlock('src', { kind: 'echelon', t0: '1', before: '0', after: '3' }, 40, 100), sat = A.addBlock('sat', { lo: '-1', hi: '1' }, 300, 100);
      A.S.model.wires.push({ id: 'wchr', from: [st.id, 0], to: [sat.id, 0] }); A.changed({ hard: true }); A.select({ b: sat.id }, { open: true });
      await new Promise((r) => setTimeout(r, 500));
      const q = (s) => [...document.querySelectorAll('#pbody [data-live="chr"] ' + s)];
      const nums = (el) => (el.getAttribute('d').match(/-?[0-9.]+/g) || []).map(Number), band = q('.mseen')[0], curve = q('.mln')[0];
      // every point of the band is a point of the curve: same x, same y
      const C = curve ? nums(curve) : [], onCurve = (x, y) => { for (let k = 0; k + 3 < C.length; k += 2) { const x0 = C[k], y0 = C[k + 1], x1 = C[k + 2], y1 = C[k + 3]; if (x >= Math.min(x0, x1) - 0.2 && x <= Math.max(x0, x1) + 0.2) { const yy = x1 === x0 ? y0 : y0 + (y1 - y0) * (x - x0) / (x1 - x0); if (Math.abs(yy - y) < 0.6 || (y >= Math.min(y0, y1) - 0.2 && y <= Math.max(y0, y1) + 0.2 && Math.abs(x1 - x0) < 0.2)) return true; } } return false; };
      const B = band ? nums(band) : []; let off = 0; for (let k = 0; k + 1 < B.length; k += 2) if (!onCurve(B[k], B[k + 1])) off++;
      await document.fonts.ready;
      const out = { band: q('.mseen').length, pts: B.length / 2, off, stray: q('.mtr').length, dotOff: q('.mpt').length,
        font: getComputedStyle(q('.mlb')[0]).fontFamily, style: getComputedStyle(q('.mlb')[0]).fontStyle, tick: getComputedStyle(q('.mtx')[0]).fontFamily, bold: getComputedStyle(q('.mlb')[0]).fontWeight, tickBold: getComputedStyle(q('.mtx')[0]).fontWeight, app: getComputedStyle(document.body).fontFamily };
      A.setPlayer(true); await new Promise((r) => setTimeout(r, 250)); out.dotOn = q('.mpt').length;
      A.setPlayer(false); await new Promise((r) => setTimeout(r, 250)); out.dotAfter = q('.mpt').length;
      A.S.model.blocks = keep[0]; A.S.model.wires = keep[1]; A.changed({ hard: true }); A.select({ b: keep[0][0].id }, { open: true });
      return out; });
    ok('the part of a characteristic the block worked on follows the curve, with no stroke across it when the input jumps', chr.band === 1 && chr.pts > 20 && chr.off === 0 && chr.stray === 0, chr);
    ok('the operating point of a characteristic is drawn with the animation bar, and goes away with it', chr.dotOff === 0 && chr.dotOn === 1 && chr.dotAfter === 0, chr);
    ok('the names of the axes of a small plot and their numbers are written in the letter of the app, upright, the names in bold, as the plots of the curves', chr.font === chr.app && chr.tick === chr.app && chr.style === 'normal' && +chr.bold >= 700 && +chr.tickBold === 400 && !/KaTeX|Times|serif$/.test(chr.font.replace('sans-serif', '')), chr); }
  // the curve of a « Fonction » block of several inputs (asked by Franco, 27/12/2026): one input along x, the others
  // held at a value; ranges and values come from the simulation unless they are set by hand, which is kept with
  // the block and simulates nothing
  { const cv = await ev(async () => {
      const A = BQ.app, keep = [A.S.model.blocks, A.S.model.wires], nap = (ms) => new Promise((r) => setTimeout(r, ms || 160)); A.S.model.blocks = []; A.S.model.wires = [];
      const s1 = A.addBlock('src', { kind: 'sinus', A: '2', f: '1' }, 40, 100), s2 = A.addBlock('src', { kind: 'echelon', t0: '1', before: '1', after: '3' }, 40, 220), f0 = A.addBlock('fn', { f: 'u1*u1 + u2', n: '2' }, 300, 150), fid = f0.id, F = () => A.block(fid);   // (the block is another object after an undo)
      A.S.model.wires.push({ id: 'wcv1', from: [s1.id, 0], to: [fid, 0] }, { id: 'wcv2', from: [s2.id, 0], to: [fid, 1] }); A.changed({ hard: true }); A.select({ b: fid }, { open: true }); await nap(500);
      let sims = 0; const rc = A.recompute; A.recompute = function () { sims++; return rc.apply(this, arguments); };
      const q = (sel) => document.querySelector('#pbody ' + sel), all = (sel) => [...document.querySelectorAll('#pbody ' + sel)], out = { errs: A.run.errors.length };
      const type = async (sel, v) => { const el = q(sel); el.focus(); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); await nap(); el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); await nap(60); };
      const curve = () => { const p = q('[data-live="chr"] path.mln'); return p ? p.getAttribute('d') : ''; };
      const snap = () => ({ d: curve(), lo: +q('[data-k="cv-lo"]').value, hi: +q('[data-k="cv-hi"]').value, hint: q('[data-live="cv-rh"]').textContent, resets: all('.fcv-z').map((e) => (e.disabled ? 0 : 1)).join(''),
        held: all('[data-cvv]').map((e) => e.dataset.cvv + '=' + e.value).join(' '), sl: all('[data-cvs]').map((e) => [+e.min, +e.max, +e.value]), vh: all('[data-live^="cv-vh"]').map((e) => e.textContent).join('|'),
        axis: all('[data-cvx]').map((e) => (e.classList.contains('on') ? '[' + e.textContent + ']' : e.textContent)).join(' '), view: JSON.stringify(F().view || null), tr: all('[data-live="chr"] path.mtr').length, band: all('[data-live="chr"] path.mseen').length, dot: all('[data-live="chr"] .mpt').length,
        xt: all('[data-live="chr"] text.mtx[text-anchor="middle"]').map((e) => e.textContent.replace('−', '-')).join(' '), lg: all('[data-live="chr"] .fcv-lg li').map((e) => e.querySelector('i').className + ':' + e.textContent).join(' | ') });
      const res = A.run.res; out.auto = snap(); out.note = q('.fcv') && q('.fcv').parentNode.textContent.includes(BQ.t('cv_note'));
      out.T = { byhand: BQ.t('cv_byhand'), bad: BQ.t('cv_badrange'), vt: BQ.t('cv_auto_vt', BQ.fmt(0.125, 3)) };
      await type('[data-k="cv-lo"]', '0'); await type('[data-k="cv-hi"]', '1,5'); out.range = snap();
      { const sv = q('[data-live="chr"] svg'), bg = sv.querySelector('.mbg'), x0 = +bg.getAttribute('x'), xs = (sv.querySelector('.mtr').getAttribute('d').match(/[ML](-?[0-9.]+)/g) || []).map((v) => +v.slice(1));
        out.range.spill = xs.length < 20 || Math.min(...xs) < x0 - 0.2 || Math.max(...xs) > x0 + +bg.getAttribute('width') + 0.2; }
      await type('[data-k="cv-hi"]', '-4'); out.bad = snap();
      q('[data-cvreset="r:0"]').click(); await nap(); out.rangeBack = snap();
      // the two knobs of the range: a drag keeps the scale of the slider, and a knob stops one step short of the other
      { const k0 = q('[data-cvrs="0:0"]'), k1 = q('[data-cvrs="0:1"]'), scale = () => [+k0.min, +k0.max].join('…'), drag = async (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); await nap(); };
        out.knobs = { n: all('[data-cvrs]').length, lo: +k0.value, hi: +k1.value, band: !q('.fcv-tr.two .fcv-seen').hidden && q('.fcv-tr.two .fcv-seen').getBoundingClientRect().width > 20, scale: scale() };
        await drag(k0, 0); out.knobLo = Object.assign(snap(), { scale: scale() });
        await drag(k0, 4); out.knobStop = Object.assign(snap(), { k: +k0.value, step: +k0.step, scale: scale() });
        await drag(k1, 4); k1.dispatchEvent(new Event('change', { bubbles: true })); await nap(); out.knobHi = snap();
        q('[data-cvreset="r:0"]').click(); await nap(); out.knobBack = snap();
        // a knob held against the end of its rail pushes the end further, after a short while; it stops when the knob
        // comes back, and once released the rail goes a little beyond the knob
        const max0 = +k1.max; await drag(k1, max0); await nap(40); const soon = +k1.max; await nap(900);
        out.push = { max0, soon, max1: +k1.max, val: +k1.value, hi: +q('[data-k="cv-hi"]').value, set: (F().view.r || {})[0][1] };
        out.push.cue = q('.fcv-tr.two').classList.contains('push-hi');
        await drag(k1, 0.5 * max0); const m2 = +k1.max; await nap(400); out.push.stopped = +k1.max === m2 && !q('.fcv-tr.two').classList.contains('push-hi');
        k1.dispatchEvent(new Event('change', { bubbles: true })); await nap(); out.push.after = [+k1.value, +k1.max];
        // (brought to the end and let go at once: the rail has not moved under the knob)
        const max3 = +k1.max; await drag(k1, max3); out.push.quick = +k1.max === max3; k1.dispatchEvent(new Event('change', { bubbles: true })); await nap(); await nap(500); out.push.quiet = +k1.max;  await nap(300); out.push.quiet = out.push.quiet === +k1.max;
        q('[data-cvreset="r:0"]').click(); await nap(); out.pushBack = snap().view;
        // the slider of a held input, held at its end by a hand that trembles: one step back and forth, again and
        // again (on a short rail a pixel is a step). The end is pushed all the same.
        const h = q('[data-cvs="1"]'), hm = +h.max, st = +h.step;
        for (let k = 0; k < 9; k++) { h.value = +h.max - (k % 2 ? st : 0); h.dispatchEvent(new Event('input', { bubbles: true })); await nap(100); }
        out.tremble = { max0: hm, max1: +h.max, val: +h.value, set: (F().view.v || {})[1], field: +q('[data-cvv="1"]').value };
        h.dispatchEvent(new Event('change', { bubbles: true })); await nap(); q('[data-cvreset="v:1"]').click(); await nap(); out.trembleBack = snap().view;
        // let go on the end of its rail, a knob does not stay there (the rail goes beyond it): it could not be pushed
        // further, a knob pressed where it stands does not move. Whatever the numbers: the end of the rail is a sum
        // (0.27 + 0.14 is not 0.41), which once left the knob on it.
        const inZone = (el) => +el.value >= +el.max - 0.03 * (+el.max - +el.min);
        h.value = +h.max; h.dispatchEvent(new Event('input', { bubbles: true })); await nap(60); h.dispatchEvent(new Event('change', { bubbles: true })); await nap();
        out.rest = { val: +h.value, max: +h.max, inZone: inZone(h) };
        // and if a knob does stand on the end, pressing it there pushes the end, with no move at all; the pointer going up ends it
        h.setAttribute('max', h.value); const m0 = +h.max;
        h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); await nap(900);
        out.press = { m0, m1: +h.max, val: +h.value, cue: h.parentElement.classList.contains('push-hi') };
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); await nap(); const m9 = +h.max; await nap(400);
        out.press.stopped = +h.max === m9 && !h.parentElement.classList.contains('push-hi'); out.press.inZone = inZone(h);
        q('[data-cvreset="v:1"]').click(); await nap(); out.pressBack = snap().view; }
      await type('[data-k="cv-v1"]', '5'); out.typed = snap();
      { const el = q('[data-cvs="1"]'); el.value = 2; el.dispatchEvent(new Event('input', { bubbles: true })); await nap(); el.dispatchEvent(new Event('change', { bubbles: true })); await nap(60); } out.slid = snap(); out.sims = sims; out.sameRes = A.run.res === res;
      out.saved = JSON.stringify(A.normalize(JSON.parse(JSON.stringify(A.S.model))).blocks.find((b) => b.id === fid).view);
      A.undo(); await nap(); out.undone = snap(); A.redo(); await nap();
      q('[data-cvreset="v:1"]').click(); await nap(); out.valueBack = snap();
      q('[data-cvx="1"]').click(); await nap(); out.axis2 = snap();
      // with the animation bar, a held input follows the instant shown, and the operating point lies on the curve
      A.setPlayer(true); await nap(250); A.S.t = 0.125; A.refresh(); await nap(); out.live = snap();
      { const nums = (d) => (d.match(/-?[0-9.]+/g) || []).map(Number), C = nums(curve()), m = q('[data-live="chr"] .mpt'), x = +m.getAttribute('cx'), y = +m.getAttribute('cy'); let best = Infinity;
        for (let k = 0; k + 3 < C.length; k += 2) { const x0 = C[k], y0 = C[k + 1], x1 = C[k + 2], y1 = C[k + 3]; if (x >= Math.min(x0, x1) - 0.3 && x <= Math.max(x0, x1) + 0.3) best = Math.min(best, Math.abs((x1 === x0 ? y0 : y0 + (y1 - y0) * (x - x0) / (x1 - x0)) - y)); } out.dotOff = best; }
      A.setPlayer(false); await nap(250);
      // what a file may hold is made sound, and what was set for an input that is no more goes with it
      { const m = JSON.parse(JSON.stringify(A.S.model)), g = m.blocks.find((b) => b.id === fid); g.view = { x: 7, r: { 0: [1, 'a'], 1: [0, 2], 9: [0, 1] }, v: { 0: 'x', 1: 3, 5: 2 }, zz: 1 }; m.blocks[0].view = { x: 1 };
        const n = A.normalize(m); out.junk = JSON.stringify(n.blocks.find((b) => b.id === fid).view) + ' ' + (n.blocks[0].view === undefined); }
      A.edit('t', () => { F().view = { x: 1, r: { 1: [0, 2] }, v: { 0: 0.5, 1: 2 } }; }, null, { hard: true }); await nap();
      q('[data-bpo="n:1"]').click(); await nap(); A.edit('t', () => { F().p.f = '2*u'; }, null, { hard: true }); await nap(400); out.one = Object.assign(snap(), { p: F().p.n, wires: A.S.model.wires.filter((w) => w.to[0] === fid).length });
      A.recompute = rc; A.S.model.blocks = keep[0]; A.S.model.wires = keep[1]; A.changed({ hard: true }); A.select({ b: keep[0][0].id }, { open: true });
      return out; });
    const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-6);
    ok('a function of several inputs shows its curve: one input along x over the range it covered, the others at their value at the end of the simulation', cv.errs === 0 && cv.auto.d.length > 200 && cv.auto.axis === '[u1] u2' && near(cv.auto.lo, -2.2) && near(cv.auto.hi, 2.2) && cv.auto.held === '1=3' && cv.auto.resets === '00' && cv.auto.view === 'null' && cv.auto.tr === 1 && cv.auto.dot === 0 && cv.note === true, cv.auto);
    ok('the range along x set by hand (a decimal comma is read): the curve is drawn over it, what the block went through is cut at its ends, the line says so and ↺ is offered', cv.range.view === '{"r":{"0":[0,1.5]}}' && cv.range.d !== cv.auto.d && cv.range.hint === cv.T.byhand && cv.range.resets === '10' && cv.range.spill === false, cv.range);
    ok('a start that is not below the end: said, and the curve is the one of the range of the simulation', cv.bad.hint.includes(cv.T.bad) && cv.bad.d === cv.auto.d, cv.bad);
    ok('↺ on the range: back to the simulation, nothing kept in the block', cv.rangeBack.view === 'null' && cv.rangeBack.d === cv.auto.d && near(cv.rangeBack.lo, -2.2) && cv.rangeBack.resets === '00', cv.rangeBack);
    ok('round graduations on the curve of a function, and round ends of the range taken from the simulation (asked by Franco: 0,482 and −0,0141 at the ends were ugly)', cv.auto.xt === '-2 -1 0 1 2', cv.auto.xt);
    ok('under the curve a legend, each stroke in its colour: the function with the value of the held inputs, what the simulation covered — and the instant shown, with the animation bar', /^lg-ln:.*u2 = 3 \| lg-tr:[^|]+$/.test(cv.auto.lg) && / \| lg-pt:.*0[.,]125/.test(cv.live.lg) && /^lg-ln:[^|]+ \| lg-band:[^|]+$/.test(cv.one.lg), [cv.auto.lg, cv.live.lg, cv.one.lg]);
    ok('the range along x has a slider with two knobs, at the ends of the range, and what the simulation covered is marked on it', cv.knobs.n === 2 && near(cv.knobs.lo, -2.2) && near(cv.knobs.hi, 2.2) && cv.knobs.band === true, cv.knobs);
    ok('a knob dragged: the range follows, its field too, and the scale of the slider stays as it was for the time of the drag', cv.knobLo.view === '{"r":{"0":[0,2.2]}}' && cv.knobLo.lo === 0 && cv.knobLo.scale === cv.knobs.scale && cv.knobLo.d !== cv.auto.d, cv.knobLo);
    ok('a knob stops one step short of the other one', near(cv.knobStop.k, 2.2 - cv.knobStop.step, 1e-9) && cv.knobStop.view === JSON.stringify({ r: { 0: [+(2.2 - cv.knobStop.step).toPrecision(6), 2.2] } }) && cv.knobStop.hint === cv.T.byhand, cv.knobStop);
    ok('the other knob, then ↺: back to the range of the simulation', /^\{"r":\{"0":\[[0-9.]+,4\]\}\}$/.test(cv.knobHi.view) && cv.knobBack.view === 'null' && cv.knobBack.d === cv.auto.d, [cv.knobHi.view, cv.knobBack.view]);
    ok('a knob held against the end of its rail pushes the end further (no number to type), after a short while and not before', cv.push.soon === cv.push.max0 && cv.push.max1 > cv.push.max0 * 1.1 && cv.push.cue === true && near(cv.push.val, cv.push.max1, 1e-9) && near(cv.push.set, cv.push.max1, 1e-4 * cv.push.max1) && near(cv.push.hi, cv.push.max1, 0.01 * cv.push.max1), cv.push);
    ok('the push stops when the knob comes back; released, the rail goes a little beyond the knob; a knob let go at once leaves the rail still', cv.push.stopped === true && cv.push.after[0] < cv.push.after[1] && cv.push.quick === true && cv.push.quiet === true && cv.pushBack === 'null', [cv.push, cv.pushBack]);
    ok('held near the end of its rail by a hand that trembles, the slider of a held input pushes its end too (it used to start over at every tremble)', cv.tremble.max1 > cv.tremble.max0 * 1.05 && cv.tremble.set > cv.tremble.max0 && near(cv.tremble.field, cv.tremble.set, 0.01 * cv.tremble.set) && cv.trembleBack === 'null', [cv.tremble, cv.trembleBack]);
    ok('a knob let go on the end of its rail does not stay on it: the rail goes beyond, so that it can be pushed again', cv.rest.inZone === false && cv.rest.max > cv.rest.val, cv.rest);
    ok('a knob that stands on the end of its rail, pressed there without a move: the end is pushed; the pointer going up stops it and the rail is taken again', cv.press.m1 > cv.press.m0 * 1.03 && near(cv.press.val, cv.press.m1, 1e-9) && cv.press.cue === true && cv.press.stopped === true && cv.press.inZone === false && cv.pressBack === 'null', [cv.press, cv.pressBack]);
    ok('the value of a held input typed outside its range: the curve follows and the slider is widened to it', cv.typed.view === '{"v":{"1":5}}' && cv.typed.d !== cv.auto.d && cv.typed.sl[0][0] <= 1 && cv.typed.sl[0][1] >= 5 && near(cv.typed.sl[0][2], 5, 0.03) && cv.typed.resets === '01', cv.typed);
    ok('the slider of a held input: the field shows the same value, and the whole drag is one step to undo', cv.slid.view === '{"v":{"1":2}}' && cv.slid.held === '1=2' && cv.undone.view === '{"v":{"1":5}}', [cv.slid, cv.undone]);
    ok('how the curve is looked at is kept with the block when the model is saved and opened again', cv.saved === '{"v":{"1":2}}', cv.saved);
    ok('↺ on a held input: back to its value in the simulation', cv.valueBack.view === 'null' && cv.valueBack.held === '1=3' && cv.valueBack.d === cv.auto.d, cv.valueBack);
    ok('another input along x: its own range from the simulation, the first one is now held', cv.axis2.axis === 'u1 [u2]' && cv.axis2.view === '{"x":1}' && near(cv.axis2.lo, 0.9) && near(cv.axis2.hi, 3.1) && /^0=/.test(cv.axis2.held) && cv.axis2.d !== cv.auto.d, cv.axis2);
    ok('with the animation bar a held input has its value at the instant shown, and the operating point lies on the curve', near(+cv.live.held.slice(2), Math.SQRT2, 0.01) && cv.live.dot === 1 && cv.dotOff < 1 && cv.live.vh === cv.T.vt, [cv.live, cv.dotOff]);
    ok('looking at the curve differently simulates nothing: the result is the same one', cv.sims === 0 && cv.sameRes === true, [cv.sims, cv.sameRes]);
    ok('a file with a senseless « view » is opened: what can be read is kept, the rest dropped (and nothing on another kind of block)', cv.junk === '{"r":{"1":[0,2]},"v":{"1":3}} true', cv.junk);
    ok('one input fewer: what was set for the input that is gone goes with it, and a function of one input keeps its band and has a range to set', cv.one.p === '1' && cv.one.view === '{"v":{"0":0.5}}' && cv.one.axis === '' && cv.one.held === '' && cv.one.band === 1 && cv.one.tr === 0 && cv.one.wires === 1 && isFinite(cv.one.lo), cv.one); }
  await openB('fx');
  ok('formula source: the field, its line of help and the functions button come before the curve', await ev(() => { const y = (q) => document.querySelector('#pbody ' + q).getBoundingClientRect().top; return y('textarea[data-edta="fx"]') < y('[data-fxhelp="fx"]') && y('[data-fxhelp="fx"]') < y('[data-live="srcpv"]'); }));
  ok('the curve of a formula is drawn from the formula itself, even while other blocks are in error', await ev(() => BQ.app.run.errors.length > 0 && !!document.querySelector('#pbody [data-live="srcpv"] svg.mini path.mln')), await ev(() => BQ.app.run.errors.length));
  ok('no line about where the solver stops in the editor of a source', await ev(() => !/solveur|solver/i.test(document.querySelector('#pbody').textContent)));
  ok('the names of the axes stand outside the plotting area, clear of the curve', await ev(() => { const sv = document.querySelector('#pbody [data-live="srcpv"] svg.mini'), bg = sv.querySelector('.mbg').getBoundingClientRect(), l = [...sv.querySelectorAll('.mlb')].map((x) => x.getBoundingClientRect()); return l.length === 2 && l.every((r) => r.bottom <= bg.top + 0.5 || r.top >= bg.bottom - 0.5); }));
  await pg.click('#pbody [data-srchelp]'); await wait(200);
  ok('« ? » beside « Type de signal » opens a window with the eleven kinds, what each is and what is set', await ev(() => { const c = document.querySelectorAll('#mbox .srck'); return c.length === 11 && [...c].every((x) => x.querySelector('b').textContent && x.querySelector('p').textContent) && [...c].filter((x) => x.querySelector('p.muted')).length === 10; }));
  await pg.click('#mbox [data-act=closemodal]'); await wait(150);
  await pg.click('#pbody [data-fxhelp="fx"]'); await wait(200);
  ok('the window of a formula source knows only t as a variable and gives examples in t', await ev(() => { const c = [...document.querySelectorAll('#mbox .fxi code')].map((x) => x.textContent); return c.includes('t') && !c.includes('u') && c.includes('2*step(t - 1)') && c.includes('mod(t, 2) < 1'); }));
  await pg.click('#mbox [data-fxins="sin()"]'); await wait(250);
  ok('a function goes to the end of a field the caret was never put in — with t in its parentheses, selected: the next key replaces it', await ev(() => { const b = BQ.app.selBlock(), ta = document.querySelector('#pbody textarea[data-edta="fx"]'); return /sin\(t\)$/.test(b.p.fx) && ta.value === b.p.fx && document.activeElement === ta && ta.selectionStart === ta.value.length - 2 && ta.selectionEnd === ta.value.length - 1; }), await ev(() => BQ.app.selBlock().p.fx));
  await pg.click('#pbody [data-fxhelp="fx"]'); await wait(200);
  await pg.click('#mbox [data-fxins="exp(-t/2)*sin(5*t)"]'); await wait(300);
  ok('an example replaces the formula, and the curve follows', await ev(() => { const b = BQ.app.selBlock(); return b.p.fx === 'exp(-t/2)*sin(5*t)' && document.querySelector('#pbody textarea[data-edta="fx"]').value === b.p.fx && !!document.querySelector('#pbody [data-live="srcpv"] svg.mini path.mln'); }), await ev(() => BQ.app.selBlock().p.fx));
  await ev(() => { const b = BQ.app.selBlock(); BQ.app.edit('f', () => { b.p.fx = '2*('; }, null, { hard: true }); }); await wait(250);
  ok('a formula that cannot be read: a sentence in place of the curve, no stale curve', await ev(() => !!document.querySelector('#pbody [data-live="srcpv"] .mini.none') && document.querySelector('#pbody [data-live="srcpv"] .mini.none').textContent === BQ.t('src_nopreview_fx')));
  await openB('sin');
  ok('a source tuned with sliders: its curve stands above its values, under « Le signal obtenu »', await ev(() => { const y = (q) => document.querySelector('#pbody ' + q).getBoundingClientRect().top, h = [...document.querySelectorAll('#pbody .fsec h4')].map((x) => x.textContent); return y('[data-live="srcpv"]') < y('[data-bp]') && h.join('|') === [BQ.t('src_kind'), BQ.t('src_curve'), BQ.t('src_values')].join('|'); }));
  await openB('gain');
  ok('under the values of a block, one line says what a value may be, with a link to the window', await pg.locator('#pbody .fhint [data-fxhelp=""]').count() === 1);
  await pg.click('#pbody .fhint [data-fxhelp]'); await wait(200);
  ok('opened from there the window only informs: nothing to click, no input variable', await ev(() => document.querySelectorAll('#mbox [data-fxins]').length === 0 && document.querySelectorAll('#mbox .fxi').length > 20 && ![...document.querySelectorAll('#mbox .fxi code')].some((c) => c.textContent === 'u')));
  await pg.click('#mbox [data-act=closemodal]'); await wait(150);
  await openB('commut');
  ok('inputs left unconnected are said in one line, by their names', await ev(() => { const e = document.querySelectorAll('#pbody .berr'); return e.length === 1 && /«1», «c» et «0»/.test(e[0].textContent); }), await ev(() => [...document.querySelectorAll('#pbody .berr')].map((x) => x.textContent)));
  // ---- measurement cursors A and B on the time plots (as in unditas, without the line between the two points)
  await pg.goto(URL + '?ex=msd&lang=fr'); await wait(1000);
  const cst = () => ev(() => Object.assign({}, BQ.cursors.state));
  // pixel (in the page) of an instant on a time plot, at mid-height of its plotting area; and what is drawn there
  const cgeo = (i, x) => ev(([i2, x2]) => { const gd = document.getElementById('gT' + i2), r = gd.getBoundingClientRect(), xa = gd._fullLayout.xaxis, ya = gd._fullLayout.yaxis; return { x: r.left + xa._offset + xa.d2p(x2), y: r.top + ya._offset + ya._length / 2, range: xa.range.slice(), yr: ya.range.slice() }; }, [i, x]);
  ok('a « Curseurs » button stands in the bar of the time plots', await ev(() => { const b = document.getElementById('curBtn'); return !b.hidden && !b.classList.contains('on') && document.getElementById('curBox').hidden; }));
  await pg.click('#curBtn'); await wait(500);
  ok('on: A at a quarter and B at three quarters of the view, both on the first curve', await ev(() => { const c = BQ.cursors.state, cx = BQ.plots.curCtx(); return c.on && Math.abs(c.a - 0.25 * cx.te) < 1e-9 && Math.abs(c.b - 0.75 * cx.te) < 1e-9 && c.ka === cx.list[0].key && c.kb === c.ka && document.getElementById('curBtn').classList.contains('on'); }));
  ok('each time plot shows the two lines and their tabs; the dots are on the plot of the curve; nothing joins the two points', await ev(() => { const cells = [...document.querySelectorAll('#pvTime .cell')].filter((c) => !c.hidden); return cells.length === 2 && cells.every((c) => c.querySelectorAll('.curov .curln').length === 2 && c.querySelectorAll('.curov .curtab').length === 2 && !c.querySelector('.curov svg, .curov line')) && cells[0].querySelectorAll('.curdot').length === 2 && cells[1].querySelectorAll('.curdot').length === 0 && !!cells[0].querySelector('.curln-b.dash'); }));
  ok('the lines stand at their instants and the dots on the curve', await ev(() => { const c = BQ.cursors.state, cx = BQ.plots.curCtx(), gd = cx.groups[0].gd, xa = gd._fullLayout.xaxis, ya = gd._fullLayout.yaxis, cell = cx.groups[0].cell, s = cx.list[0]; return ['a', 'b'].every((w) => { const ln = cell.querySelector('.curln-' + w), dot = cell.querySelector('.curdot-' + w), y = BQ.cursors.valueAt(cx.res.t, cx.res.Y[s.idx], c[w]); return Math.abs(parseFloat(ln.style.left) - (xa._offset + xa.d2p(c[w]))) < 0.2 && Math.abs(parseFloat(dot.style.top) - (ya._offset + ya.d2p(y))) < 0.2; }); }));
  ok('the box reads t and the value at each cursor, Δt, Δy, the slope and 1/Δt', await ev(() => { const c = BQ.cursors.state, cx = BQ.plots.curCtx(), s = cx.list[0], f = (v) => BQ.fmt(v, 5).replace('-', '−'), ya = BQ.cursors.valueAt(cx.res.t, cx.res.Y[s.idx], c.a), yb = BQ.cursors.valueAt(cx.res.t, cx.res.Y[s.idx], c.b), tx = (id) => document.getElementById(id).textContent; return tx('curVa').includes('t = ' + f(c.a) + ' s') && tx('curVa').includes('= ' + f(ya) + ' m') && tx('curVb').includes('= ' + f(yb) + ' m') && tx('curVd').includes('Δt = ' + f(c.b - c.a) + ' s') && tx('curVd').includes('Δy = ' + f(yb - ya) + ' m') && tx('curVd').includes('Δy/Δt = ' + f((yb - ya) / (c.b - c.a)) + ' m/s') && tx('curVd').includes('1/Δt = ' + f(1 / (c.b - c.a)) + ' Hz'); }), await ev(() => document.getElementById('curBox').textContent));
  { const c0 = await cst(), g0 = await cgeo(0, c0.a), g1 = await cgeo(0, 2);
    await pg.mouse.move(g0.x + 2, g0.y); await pg.mouse.down(); await pg.mouse.move((g0.x + g1.x) / 2, g0.y + 10, { steps: 4 }); await pg.mouse.move(g1.x, g0.y + 20, { steps: 4 }); await pg.mouse.up(); await wait(250);
    const c1 = await cst(), g2 = await cgeo(0, 0);
    ok('a line dragged with the mouse follows the pointer; the other stays, and the plot is not zoomed', Math.abs(c1.a - 2) < 0.03 && c1.b === c0.b && g2.range[0] === g0.range[0] && g2.range[1] === g0.range[1] && g2.yr[1] === g0.yr[1], [c1.a, c1.b, g2.range]);
    const gb = await cgeo(1, c1.b), gb2 = await cgeo(1, c1.b + 0.5);
    await pg.mouse.move(gb.x, gb.y); await pg.keyboard.down('Control'); await pg.mouse.down(); await pg.mouse.move(gb2.x, gb.y, { steps: 5 }); await pg.mouse.up(); await pg.keyboard.up('Control'); await wait(250);
    const c2 = await cst();
    ok('Ctrl + drag, on any of the plots, moves the two cursors together', Math.abs(c2.b - c1.b - 0.5) < 0.03 && Math.abs((c2.b - c2.a) - (c1.b - c1.a)) < 1e-9, [c2.a, c2.b]);
    const tabB = await ev(() => { const r = document.querySelector('#cT0 .curtab-b').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), g3 = await cgeo(0, 3);
    await pg.mouse.move(tabB[0], tabB[1]); await pg.mouse.down(); await pg.mouse.move(g3.x, tabB[1], { steps: 5 }); await pg.mouse.up(); await wait(250);
    ok('a cursor is also dragged by its tab', Math.abs((await cst()).b - 3) < 0.03, (await cst()).b);
    await pg.mouse.move(g3.x + 60, g3.y - 30); await pg.mouse.down(); await pg.mouse.move(g3.x + 140, g3.y + 30, { steps: 5 }); await pg.mouse.up(); await wait(400);
    const gz = await cgeo(0, 0);
    ok('away from the lines, a drag still draws the zoom box of the plot — and the lines follow the new view', gz.range[1] - gz.range[0] < g0.range[1] - g0.range[0] - 0.5 && await ev(() => { const c = BQ.cursors.state, cx = BQ.plots.curCtx(), xa = cx.groups[0].gd._fullLayout.xaxis, ln = cx.groups[0].cell.querySelector('.curln-a'); return !ln || Math.abs(parseFloat(ln.style.left) - (xa._offset + xa.d2p(c.a))) < 0.2; }), gz.range);
    ok('a cursor left out of the view keeps its tab at the edge it went past', await ev(() => { const c = BQ.cursors.state, r = BQ.plots.curCtx().groups[0].gd._fullLayout.xaxis.range; const out = ['a', 'b'].filter((w) => c[w] < r[0] || c[w] > r[1]); return out.length > 0 && out.every((w) => { const tb = document.querySelector('#cT0 .curtab-' + w); return tb.classList.contains('edge') && /[‹›]/.test(tb.textContent) && !document.querySelector('#cT0 .curln-' + w); }); }), await ev(() => [BQ.cursors.state.a, BQ.cursors.state.b, BQ.plots.curCtx().groups[0].gd._fullLayout.xaxis.range]));
    const edge = await ev(() => { const tb = document.querySelector('#cT0 .curtab.edge'), r = tb.getBoundingClientRect(); return { w: tb.dataset.cursor, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }), mid = await ev(() => { const gd = document.getElementById('gT0'), r = gd.getBoundingClientRect(), xa = gd._fullLayout.xaxis; return { x: r.left + xa._offset + xa._length / 2, t: (xa.range[0] + xa.range[1]) / 2 }; });
    await pg.mouse.move(edge.x, edge.y); await pg.mouse.down(); await pg.mouse.move(mid.x, edge.y, { steps: 5 }); await pg.mouse.up(); await wait(250);
    ok('grabbing the tab at the edge brings the cursor back into the view', Math.abs((await cst())[edge.w] - mid.t) < 0.03, [(await cst())[edge.w], mid.t]);
    await pg.mouse.dblclick(g3.x + 100, g3.y - 40); await wait(500);
  }
  await ev(() => { BQ.cursors.state.a = 0; BQ.cursors.state.step = 'max'; BQ.cursors.sync(); }); await wait(100);
  await pg.click('#curBox [data-curstep="a:1"]'); await wait(200);
  const pk1 = (await cst()).a;
  ok('› takes A to the next maximum of its curve', await ev(() => { const c = BQ.cursors.state, cx = BQ.plots.curCtx(), s = cx.list.find((q) => q.key === c.ka); return c.a > 0 && c.a === BQ.cursors.findTarget(cx.res.t, cx.res.Y[s.idx], 0, 'max', 1); }), pk1);
  await ev(() => { BQ.cursors.state.b = BQ.cursors.state.a; BQ.cursors.sync(); }); await pg.click('#curBox [data-curstep="b:1"]'); await wait(200);
  ok('B on the following maximum: Δt is the pseudo-period, 1/Δt its frequency', await ev(() => { const c = BQ.cursors.state; return c.b > c.a + 0.1 && document.getElementById('curVd').textContent.includes('1/Δt = ' + BQ.fmt(1 / (c.b - c.a), 5) + ' Hz'); }), await cst());
  await pg.click('#curBox [data-curstep="b:-1"]'); await wait(200);
  ok('‹ goes back to the previous one; the two tabs, at the same place, stand one above the other', (await cst()).b === pk1 && await ev(() => { const a = document.querySelector('#cT0 .curtab-a').getBoundingClientRect(), b = document.querySelector('#cT0 .curtab-b').getBoundingClientRect(); return b.bottom <= a.top; }));
  await pg.click('#curBox [data-curtarget="sample"]'); await wait(150);
  { const r = await ev(() => { const b = document.querySelector('#curBox [data-curstep="a:1"]').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }), a0 = (await cst()).a;
    await pg.mouse.move(r[0], r[1]); await pg.mouse.down(); await wait(900); await pg.mouse.up(); await wait(150);
    const a1 = (await cst()).a, dt = await ev(() => BQ.plots.curCtx().res.t[1] - BQ.plots.curCtx().res.t[0]);
    ok('« point »: an arrow steps sample by sample, and goes on while it is held', (a1 - a0) / dt > 3.5 && Math.abs((a1 - a0) / dt - Math.round((a1 - a0) / dt)) < 1e-6, [(a1 - a0) / dt]);
    await wait(300); ok('released, it stops', (await cst()).a === a1); }
  await ev(() => { const s = document.querySelector('#curBox [data-cursig="b"]'); s.value = BQ.plots.curCtx().list[1].key; s.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(250);
  ok('B put on another curve: its dot goes to the plot of that curve, its line is no longer dashed, Δy has no unit', await ev(() => { const c = BQ.cursors.state, cx = BQ.plots.curCtx(); return c.kb === cx.list[1].key && document.querySelectorAll('#cT1 .curdot-b').length === 1 && document.querySelectorAll('#cT0 .curdot-b').length === 0 && !document.querySelector('.curln-b.dash') && /Δy=[−\d,.e+]+Δy\/Δt/.test(document.getElementById('curVd').textContent.replace(/\s+/g, '')) && /m\/s/.test(document.getElementById('curVb').textContent); }), await ev(() => document.getElementById('curVd').textContent));
  ok('what « copy » puts in the clipboard: six lines, values with their units', await ev(() => { const l = BQ.cursors.readingText().split('\n'); return l.length === 6 && /^A\tt = .* s\tx = .* m$/.test(l[0]) && /^B\t/.test(l[1]) && /^Δt = /.test(l[2]) && /^1\/Δt = .* Hz$/.test(l[5]); }), await ev(() => BQ.cursors.readingText()));
  await ev(() => BQ.plots.addSignal(BQ.plots.curCtx().list[1].key)); await wait(400);
  ok('the curve of a cursor is taken off the plots: the cursor goes to a curve that is left', await ev(() => { const c = BQ.cursors.state, cx = BQ.plots.curCtx(); return cx.list.length === 1 && c.kb === cx.list[0].key && document.querySelectorAll('#cT0 .curdot').length === 2; }));
  await pg.click('[data-ptab="phase"]'); await wait(400);
  ok('no cursors in the phase plane', await ev(() => document.getElementById('curBox').hidden && document.getElementById('curBtn').hidden));
  await pg.click('[data-ptab="time"]'); await wait(400);
  ok('back on the time plots they are where they were', await ev(() => !document.getElementById('curBox').hidden && document.querySelectorAll('#cT0 .curln').length === 2));
  await pg.click('#curBox [data-curact="close"]'); await wait(300);
  ok('✕ in the box removes the cursors, and the plots take the room back', await ev(() => { const pv = document.querySelector('.pviews'); return !BQ.cursors.state.on && document.getElementById('curBox').hidden && !pv.classList.contains('curside') && !pv.classList.contains('curtop') && [...document.querySelectorAll('.curov')].every((o) => o.hidden) && !document.getElementById('curBtn').classList.contains('on'); }));
  // with a finger: the tabs
  {
    const c4 = await browser.newContext({ viewport: { width: 393, height: 800 }, hasTouch: true, isMobile: true }), p4 = await c4.newPage(), cdp4 = await c4.newCDPSession(p4), e4 = [];
    p4.on('pageerror', (e) => e4.push(String(e)));
    await p4.goto(URL + '?ex=msd&lang=fr'); await p4.waitForTimeout(900);
    await p4.evaluate(() => { const A = BQ.app; A.S.tab = 'plots'; A.S.sheet = 'full'; A.refresh(); BQ.plots.resize(); }); await p4.waitForTimeout(500);
    await p4.evaluate(() => document.getElementById('curBtn').click()); await p4.waitForTimeout(600);
    const tch = (type, x, y) => cdp4.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const st4 = () => p4.evaluate(() => Object.assign({}, BQ.cursors.state, { range: document.getElementById('gT0')._fullLayout.xaxis.range.slice(), sy: document.querySelector('#pbody').scrollTop }));
    const tabOf = (w) => p4.evaluate((w2) => { const r = document.querySelector('#cT0 .curtab-' + w2).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; }, w);
    const pxPerS = await p4.evaluate(() => { const xa = document.getElementById('gT0')._fullLayout.xaxis; return xa.d2p(1) - xa.d2p(0); });
    ok('phone: the reading stands above the plots, inside the width; the tabs are the size of a finger', await p4.evaluate(() => { const b = document.getElementById('curBox').getBoundingClientRect(), pv = document.querySelector('.pviews'); return pv.classList.contains('curtop') && b.left >= 0 && b.right <= innerWidth + 0.5 && [...document.querySelectorAll('#curBox *')].every((el) => el.getBoundingClientRect().right <= innerWidth + 0.5) && document.querySelector('#cT0 .curtab-a').getBoundingClientRect().width >= 28; }));
    const s0 = await st4(), ta = await tabOf('a');
    await tch('touchStart', ta[0], ta[1]); await p4.waitForTimeout(60);
    for (let k = 1; k <= 6; k++) { await tch('touchMove', ta[0] + 10 * k, ta[1] - 2 * k); await p4.waitForTimeout(20); }
    await tch('touchEnd'); await p4.waitForTimeout(250);
    const s1 = await st4();
    ok('a tab dragged with a finger moves its cursor; the plot is not panned and the page does not scroll', Math.abs((s1.a - s0.a) - 60 / pxPerS) < 0.06 && s1.b === s0.b && s1.range[0] === s0.range[0] && s1.range[1] === s0.range[1] && s1.sy === s0.sy, [s0.a, s1.a, 60 / pxPerS, s1.range]);
    const tb = await tabOf('b');
    await tch('touchStart', tb[0], tb[1]); await p4.waitForTimeout(600);
    const pairOn = await p4.evaluate(() => document.body.classList.contains('cur-pair'));
    for (let k = 1; k <= 6; k++) { await tch('touchMove', tb[0] - 8 * k, tb[1]); await p4.waitForTimeout(20); }
    await tch('touchEnd'); await p4.waitForTimeout(250);
    const s2 = await st4();
    ok('a tab held still, then dragged, moves the two cursors together', pairOn && Math.abs((s2.b - s1.b) + 48 / pxPerS) < 0.06 && Math.abs((s2.b - s2.a) - (s1.b - s1.a)) < 1e-9 && !(await p4.evaluate(() => document.body.classList.contains('cur-pair'))), [s1.a, s1.b, s2.a, s2.b]);
    const free = await p4.evaluate(() => { const gd = document.getElementById('gT0'), r = gd.getBoundingClientRect(), xa = gd._fullLayout.xaxis, ya = gd._fullLayout.yaxis, c = BQ.cursors.state; const x = xa._offset + xa.d2p((c.a + c.b) / 2); return [r.left + x, r.top + ya._offset + ya._length / 3]; });
    await tch('touchStart', free[0], free[1]); await p4.waitForTimeout(60);
    for (let k = 1; k <= 8; k++) { await tch('touchMove', free[0] - 6 * k, free[1]); await p4.waitForTimeout(40); }
    await tch('touchEnd'); await p4.waitForTimeout(400);
    const s3 = await st4();
    ok('a finger away from the cursors still pans the plot, and the cursors keep their instants', s3.range[0] > s2.range[0] + 0.05 && s3.a === s2.a && s3.b === s2.b, [s2.range, s3.range]);
    ok('phone: no error in the page', e4.length === 0, e4.slice(0, 3));
    await c4.close();
    // ---- the menu on a phone: a sheet from the bottom, not the list of the desktop
    { const cm = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), pm = await cm.newPage(), em = [];
      pm.on('pageerror', (e) => em.push(String(e)));
      await pm.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* private mode */ } });
      await pm.goto(URL + '?ex=msd&lang=fr'); await pm.waitForTimeout(900);
      const open = async () => { await pm.tap('[data-menu=main]'); await pm.waitForTimeout(350); };
      const m = () => pm.evaluate(() => { const el = document.getElementById('menu'), r = el.getBoundingClientRect(), b = el.querySelector('.msbody'); return { open: !el.hidden, sheet: el.classList.contains('msheet'), back: getComputedStyle(document.getElementById('menuBack')).display !== 'none', left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight, scroll: b ? [b.clientHeight, b.scrollHeight, b.scrollTop] : null }; });
      const before = await pm.evaluate(() => JSON.stringify([BQ.app.S.model.blocks.length, BQ.app.S.sel]));
      await open();
      { const v = await m(); ok('phone: the menu is a sheet over the whole width, set on the bottom edge, inside the screen, with the page dimmed behind', v.open && v.sheet && v.back && v.left === 0 && v.right === v.vw && Math.abs(v.bottom - v.vh) < 1 && v.top >= 20, v);
        ok('… and at 390 × 700 the whole of it is seen without scrolling', v.scroll && v.scroll[1] <= v.scroll[0] + 1, v.scroll); }
      // (… whatever the font of the system: with a wider one a label takes two lines, and the sheet must still hold)
      { await pm.tap('#menu [data-act=closemenu]'); await pm.waitForTimeout(150); const st = await pm.addStyleTag({ content: '#menu .mtile .ml{min-height:2.36em}' }); await open();     // (two lines of 1.18 em, without depending on the font here)
        const v = await pm.evaluate(() => { const b = document.querySelector('#menu .msbody'), h = [...document.querySelectorAll('#menu .mtile')].map((x) => Math.round(x.getBoundingClientRect().height)); return { scroll: [b.clientHeight, b.scrollHeight], one: h.filter((x) => x < 66).length }; });
        ok('phone menu: with every label of the tiles on two lines (a wider font), the whole of it is still seen', v.one === 0 && v.scroll[1] <= v.scroll[0] + 1, v);
        await st.evaluate((e) => e.remove()); await pm.tap('#menu [data-act=closemenu]'); await pm.waitForTimeout(150); await open(); }
      { const v = await pm.evaluate(() => { const q = (sel) => [...document.querySelectorAll('#menu ' + sel)], box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
          const tiles = q('.mtile'), rows = q('.mgroup .mit'), all = q('button'), inside = (e) => { const r = e.getBoundingClientRect(), l = e.querySelector('.ml'); return !l || (l.scrollWidth <= l.clientWidth + 1 && l.getBoundingClientRect().bottom <= r.bottom + 0.5); };
          return { tiles: tiles.map((b) => b.dataset.act), rows: rows.map((b) => b.dataset.act), small: all.filter((b) => { const [w, h] = box(b); return w < 40 || h < 40; }).map((b) => (b.dataset.act || b.dataset.lang) + ' ' + box(b)), noicon: tiles.concat(rows).filter((b) => !b.querySelector('.mi')).length, cut: tiles.filter((b) => !inside(b)).map((b) => b.dataset.act),
            cols: new Set(tiles.map((b) => Math.round(b.getBoundingClientRect().left))).size, langs: q('.mslangs [data-lang]').map((b) => b.dataset.lang + (b.classList.contains('on') ? '!' : '')).join(' '), label: document.getElementById('menu').getAttribute('aria-label'), old: q('.mrow, hr').length };
        });
        ok('phone menu: the nine things done once are tiles, three to a row', JSON.stringify(v.tiles) === JSON.stringify(['examples', 'tour', 'openfile', 'save', 'rename', 'report', 'share', 'csv', 'unditas']) && v.cols === 3, v.tiles);
        ok('phone menu: what is switched on or off is a group of lines, the settings under them', ['toggle:names', 'toggle:values', 'toggle:units', 'player'].every((a) => v.rows.includes(a)) && v.rows[v.rows.length - 1] === 'settings', v.rows);
        ok('phone menu: every tile and every line has its icon, no label is cut', v.noicon === 0 && v.cut.length === 0, v);
        ok('phone menu: nothing to press is smaller than 40 px', v.small.length === 0, v.small);
        ok('phone menu: the language (the current one marked) and the theme are in its head; nothing left of the list of the desktop', v.langs === 'en fr! es' && v.old === 0 && !!v.label, v); }
      await pm.tap('#menu [data-act="toggle:names"]'); await pm.waitForTimeout(250);
      ok('phone menu: a switch changes the setting and leaves the sheet open', await pm.evaluate(() => BQ.app.S.model.ui.names === false && document.querySelector('#menu [data-act="toggle:names"]').getAttribute('aria-checked') === 'false') && (await m()).open);
      await pm.tap('#menu [data-act="toggle:names"]'); await pm.waitForTimeout(200);
      await pm.tap('#menu .mslangs [data-lang=es]'); await pm.waitForTimeout(300);
      ok('phone menu: the language changes under the finger, the sheet stays', await pm.evaluate(() => BQ.lang === 'es' && document.querySelector('#menu .mslangs .on').dataset.lang === 'es' && /Ejemplos/.test(document.querySelector('#menu [data-act=examples]').textContent)) && (await m()).sheet);
      await pm.tap('#menu .mslangs [data-lang=fr]'); await pm.waitForTimeout(250);
      await pm.tap('#menu [data-act=closemenu]'); await pm.waitForTimeout(250);
      { const v = await m(); ok('phone menu: the cross closes it, and the page is no longer dimmed', !v.open && !v.back, v); }
      await open(); await pm.tap('#menu [data-act=settings]'); await pm.waitForTimeout(250);
      { const v = await pm.evaluate(() => { const b = document.getElementById('mbox').getBoundingClientRect(), o = [...document.querySelectorAll('#mbox .setopt')].map((e) => { const r = e.getBoundingClientRect(), l = e.lastElementChild; return r.width >= 40 && r.height >= 40 && r.left >= b.left && r.right <= b.right && l.scrollWidth <= l.clientWidth + 1; }); return { menu: document.getElementById('menu').hidden, n: o.length, ok: o.every(Boolean), in: b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; });
        ok('phone: the settings open from the menu, seven choices a finger can press, no word cut', v.menu && v.n === 7 && v.ok && v.in, v); }
      await pm.evaluate(() => BQ.app.closeModal());
      await open(); await pm.touchscreen.tap(195, 30); await pm.waitForTimeout(300);
      { const v = await m(); ok('phone menu: a tap beside it closes it — and does nothing else to the diagram', !v.open && !v.back && await pm.evaluate(() => JSON.stringify([BQ.app.S.model.blocks.length, BQ.app.S.sel])) === before && await pm.evaluate(() => document.getElementById('modal').hidden), v); }
      await open();
      { const cdp = await cm.newCDPSession(pm), y0 = Math.round((await m()).top) + 6, tp = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] });
        await tp('touchStart', y0); for (let k = 1; k <= 6; k++) { await tp('touchMove', y0 + 20 * k); await pm.waitForTimeout(30); }
        const moved = await pm.evaluate(() => document.getElementById('menu').getBoundingClientRect().top); await tp('touchEnd'); await pm.waitForTimeout(300);
        const v = await m(); ok('phone menu: pulled down by its head, it follows the finger and closes', moved > y0 + 80 && !v.open && !v.back, [y0, moved, v.open]); }
      await open(); await pm.tap('#menu [data-act=examples]'); await pm.waitForTimeout(350);
      ok('phone menu: a tile does what its line did — the examples open, the sheet is gone', await pm.evaluate(() => !document.getElementById('modal').hidden && document.getElementById('menu').hidden && getComputedStyle(document.getElementById('menuBack')).display === 'none'));
      await pm.evaluate(() => BQ.app.closeModal());
      // (the menu of a tab stays a small list where the finger is)
      await pm.evaluate(() => { const el = document.querySelector('#tabbar [data-ctab]'), r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10 })); }); await pm.waitForTimeout(250);
      { const v = await m(); ok('phone: the menu of a tab is still a small list beside it, not a sheet', v.open && !v.sheet && !v.back && v.right - v.left < v.vw - 40, v); }
      await pm.keyboard.press('Escape'); await open(); await pm.tap('#menu [data-act=closemenu]'); await pm.waitForTimeout(200);
      { const has = await pm.evaluate(() => { const b = document.querySelector('[data-addsig]'); if (b) b.click(); return !!b; }); await pm.waitForTimeout(250);
        const v = await m(); ok('phone: the list of the signals of a plot, opened after the sheet, is a list too', has && v.open && !v.sheet && !v.back && await pm.evaluate(() => !!document.querySelector('#menu [data-sig]')), [has, v]); }
      await pm.keyboard.press('Escape');
      // the tabs with the finger: names never cut, and the menu of the right button by holding still
      { const cdp = await cm.newCDPSession(pm), tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), LONG = 'Masa – resorte – amortiguador con rozamiento seco y dos topes';
        await pm.evaluate((n) => { BQ.app.newTab(BQ.app.blank()); BQ.app.S.model.name = n; BQ.app.refresh(); }, LONG); await pm.waitForTimeout(250);
        const seen = () => pm.evaluate(() => { const n = document.querySelector('#tabbar .ctab.on .ctab-name'), r = n.getBoundingClientRect(), b = document.getElementById('tabbar').getBoundingClientRect(); return { txt: n.textContent, whole: n.scrollWidth <= n.clientWidth + 1 && r.left >= b.left && r.right <= b.right + 1 && b.right <= innerWidth, lines: Math.round(r.height / 16), x: r.left + 20, y: r.top + r.height / 2 }; });
        const vp = pm.viewportSize(), out = []; for (const [w, h] of [[320, 568], [844, 390], [820, 1180], [1180, 820], [vp.width, vp.height]]) { await pm.setViewportSize({ width: w, height: h }); await pm.waitForTimeout(250); await pm.evaluate(() => { document.getElementById('tabbar').dataset.html = ''; BQ.app.renderHeader(); }); out.push(Object.assign(await seen(), { w })); }
        ok('touch screens: the name of the diagram is whole on its tab, in two lines at most (more on the narrowest phone, with a wide font)', out.every((q) => q.txt === LONG && q.whole && q.lines <= (q.w < 360 ? 4 : 2)), out);
        const s = await seen(), n = await pm.evaluate(() => BQ.app.tabs.length), menu = () => pm.evaluate(() => !document.getElementById('menu').hidden && [...document.querySelectorAll('#menu [data-tabact]')].map((b) => b.dataset.tabact.split(':')[0]).join());
        await tp('touchStart', s.x, s.y); await pm.waitForTimeout(150); await tp('touchEnd'); await pm.waitForTimeout(600); const short = await menu();
        await tp('touchStart', s.x, s.y); await pm.waitForTimeout(100); await tp('touchMove', s.x + 30, s.y); await pm.waitForTimeout(600); const slid = await menu(); await tp('touchEnd'); await pm.waitForTimeout(400);
        await tp('touchStart', s.x, s.y); await pm.waitForTimeout(700); const held = await menu(); await tp('touchEnd'); await pm.waitForTimeout(400); const after = await menu();
        ok('touch: a finger held on a tab opens the menu of the right button, which stays when it is lifted; a tap or a slide does not', short === false && slid === false && held === 'rename,dup,clear,close,others,all' && after === held, { short, slid, held, after });
        await pm.tap('#menu [data-tabact^=dup]'); await pm.waitForTimeout(250); ok('touch: … and its lines work', await pm.evaluate(() => BQ.app.tabs.length) === n + 1 && await menu() === false);
        await pm.evaluate((n) => { while (BQ.app.tabs.length >= n) { BQ.app.S.model.blocks = []; BQ.app.S.model.notes = []; BQ.app.closeTab(BQ.app.tabIdx); } }, n); await pm.waitForTimeout(200); }
      await pm.setViewportSize({ width: 700, height: 390 }); await pm.waitForTimeout(300); await open();
      { const v = await m(); ok('the phone on its side: the list under the button, as on a desktop', v.open && !v.sheet && !v.back && v.bottom <= v.vh, v); }
      ok('phone menu: no error in the page', em.length === 0, em.slice(0, 3));
      await cm.close(); }
  }
  // ---------------------------------------------------------------- a sweep of up to four parameters
  {
    const cs = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }); await cs.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    const ps = await cs.newPage(), es = []; ps.on('pageerror', (e) => es.push(e.message)); await ps.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort()); await ps.goto(URL); await ps.waitForTimeout(600);
    const nap = (ms) => ps.waitForTimeout(ms || 300);
    await ps.evaluate(() => { const A = BQ.app; A.setLang('en'); A.load(BQ.examples.list().find((e) => e.id === 'msd').build()); A.edit('x', (m) => { m.plots[0].sigs = m.plots[0].sigs.slice(0, 1); m.plots[0].manual = true; }); A.S.tab = 'params'; A.S.paramView = 'texte'; BQ.panel.render(); }); await nap(500);
    const st = () => ps.evaluate(() => { const r = BQ.app.run, hl = document.querySelector('#plHl'); return { dims: (r.dims || []).join('x'), n: r.grid ? r.grid.length : 0, his: (r.his || []).join(), fan: r.fan, wait: r.wait, cls: hl ? hl.className : '', rows: hl ? [...new Set([...hl.children].map((c) => Math.round(c.getBoundingClientRect().top)))].length : 0, cols: hl ? [...new Set([...hl.children].map((c) => Math.round(c.getBoundingClientRect().left)))].length : 0, sl: hl ? hl.querySelectorAll('input[type=range]').length : 0, lab: hl ? [...hl.querySelectorAll('.hlv')].map((e) => e.textContent.trim()) : [], stat: document.querySelector('#stat').textContent, cards: document.querySelectorAll('#pbody .swbox').length, tot: (document.querySelector('#pbody .swtot') || {}).textContent || '' }; });
    const sweep = async (k) => { await ps.click('#pbody .gut [data-sweep="' + k + '"]'); await nap(400); };
    await sweep('k'); let v = await st();
    ok('sweep: one parameter, 8 values and one slider, as before', v.dims === '8' && v.n === 8 && v.sl === 1 && v.cards === 1 && v.tot === '', v);
    await sweep('c'); v = await st();
    ok('a second parameter: 5 × 5 simulations, said before the curves, and two sliders on one line', v.dims === '5x5' && v.n === 25 && v.sl === 2 && v.rows === 1 && v.cols === 2 && /n2/.test(v.cls) && v.cards === 2 && /5 × 5 = 25 simulations/.test(v.tot) && /5 × 5 = 25/.test(v.stat), v);
    // the second slider is moved: the other stays, and the coloured curves are now those of c
    await ps.focus('#plHl .plc:nth-child(2) input'); await ps.keyboard.press('ArrowRight'); await nap(); const v2 = await st();
    ok('each slider moves its own parameter; the one moved last is marked', v2.his === '2,3' && v2.fan === 1 && v2.lab[0] === v.lab[0] && v2.lab[1] !== v.lab[1] && await ps.evaluate(() => [...document.querySelectorAll('#plHl .plc')].map((c) => c.classList.contains('fan')).join()) === 'false,true', v2);
    // a curve that is pointed at says the values of its parameters; clicked, it is brought out
    const pt = await ps.evaluate(() => { const r = BQ.app.run, gd = document.querySelector('#cT0 .js-plotly-plot'), q = r.grid.find((g) => g.ix.join() === '0,4'), i = q.res.t.findIndex((t) => t >= 2.5), L = gd._fullLayout, b = gd.getBoundingClientRect(), idx = BQ.plots.sigList()[0].idx; return { x: b.left + L.xaxis._offset + L.xaxis.l2p(q.res.t[i]), y: b.top + L.yaxis._offset + L.yaxis.l2p(BQ.app.view(q.res, true).Y[idx][i]), n: gd.data.length }; });
    await ps.mouse.move(pt.x - 25, pt.y - 25); await ps.mouse.move(pt.x, pt.y, { steps: 5 }); await nap(400);
    const tip = await ps.evaluate(() => [...document.querySelectorAll('.hoverlayer .hovertext')].map((e) => e.textContent).join('|'));
    ok('pointing at a curve says the values of its parameters', /k = 10 N\/m/.test(tip) && /c = 8 N·s\/m/.test(tip) && !/%\{/.test(tip), tip);
    ok('the 25 curves are a few lines for the plot', pt.n <= 12, pt.n);
    await ps.mouse.click(pt.x, pt.y); await nap(400); v = await st();
    ok('clicking it brings it out: the sliders go to its values', v.his === '0,4' && /k = 10 N\/m/.test(v.lab[0]) && /c = 8/.test(v.lab[1]), v);
    await sweep('m'); v = await st();
    ok('a third: 3 × 3 × 3, three sliders on one line', v.dims === '3x3x3' && v.n === 27 && v.sl === 3 && v.rows === 1 && v.cols === 3, v);
    await sweep('F'); v = await st();
    ok('a fourth: 3 × 3 × 3 × 3, four sliders on two lines of two', v.dims === '3x3x3x3' && v.n === 81 && v.sl === 4 && v.rows === 2 && v.cols === 2 && v.cards === 4, v);
    await sweep('x0'); v = await st();
    ok('a fifth is refused, and it is said', v.dims === '3x3x3x3' && await ps.evaluate(() => /four|4/.test((document.querySelector('.toast') || document.querySelector('#toast') || {}).textContent || '')), v);
    // a number of values written by the user stays, and past a hundred simulations nothing starts by itself
    await ps.fill('#pbody [data-k="sw-n-0"]', '6'); await ps.keyboard.press('Enter'); await nap(500); v = await st();
    const bar = await ps.evaluate(() => ({ bar: document.querySelector('#simBar').hidden ? '' : document.querySelector('#simBar').textContent, tot: document.querySelector('#pbody .swtot').className, ask: BQ.app.run.ask }));
    ok('162 simulations: they wait for « Simulate », and their number is said', v.wait === 'stale' && bar.ask === 162 && /6 × 3 × 3 × 3 = 162 simulations/.test(bar.bar) && /warn/.test(bar.tot), { v, bar });
    await ps.click('#pbody .swtot [data-pact=swgo]'); await ps.waitForFunction(() => !BQ.app.run.wait, null, { timeout: 60000 }); await nap(400); v = await st();
    ok('asked for: they are made', v.dims === '6x3x3x3' && v.n === 162 && v.sl === 4, v);
    await ps.fill('#pbody [data-k="sw-n-1"]', '20'); await ps.keyboard.press('Enter'); await nap(300); await ps.fill('#pbody [data-k="sw-n-2"]', '20'); await ps.keyboard.press('Enter'); await nap(500);
    const over = await ps.evaluate(() => ({ over: BQ.app.run.over, n: BQ.app.run.count, grid: !!BQ.app.run.grid, tot: document.querySelector('#pbody .swtot').textContent, cls: document.querySelector('#pbody .swtot').className }));
    ok('7200 simulations: refused, with the most there can be', over.over === true && over.n === 7200 && !over.grid && /too many \(512 at most\)/.test(over.tot) && /err/.test(over.cls), over);
    // the file of the curves, and taking parameters out one by one
    await ps.evaluate(() => { BQ.app.undo(); BQ.app.undo(); }); await ps.waitForFunction(() => !BQ.app.run.wait || BQ.app.run.wait === 'stale', null, { timeout: 60000 }); await ps.evaluate(() => { if (BQ.app.run.wait) BQ.app.simulate(); }); await ps.waitForFunction(() => !BQ.app.run.wait, null, { timeout: 60000 });
    const csv = await ps.evaluate(() => { const f = BQ.app.csvFile(), h = f.text.split('\r\n')[0]; return { name: f.name, cols: h.split('","').length, h: h.slice(0, 130), note: f.note }; });
    ok('CSV: every combination, named by its four values', /_k_c_m_F\.csv$/.test(csv.name) && csv.cols > 162 && /"k = 10 N\/m, c = 1 N·s\/m, m = 0\.5 kg, F = 2\.5 N\.F \[N\]"/.test(csv.h) && /162 combinations of k, c, m, F/.test(csv.note), csv);
    await ps.click('#pbody .swbox [data-pact=swoff][data-swi="0"]'); await nap(500); v = await st();
    ok('the first parameter taken out: the three others go on', v.dims === '3x3x3' && v.sl === 3 && v.cards === 3 && /^c = /.test(v.lab[0]), v);
    await ps.click('#pbody .swtot [data-pact=swoffall]'); await nap(500); v = await st();
    ok('« Stop the sweep » ends it whole', v.dims === '' && v.sl === 0 && v.cards === 0 && await ps.evaluate(() => BQ.app.S.root.sweep.on === false && !BQ.app.S.root.sweep.more), v);
    ok('sweep of several parameters: no error in the page', es.length === 0, es.slice(0, 3));
    await cs.close();
  }
  }
  if (part(3)) {   // ======== part 3 of 9
  // ---- state-space block: equations and matrices are two writings of one system
  await pg.goto(URL + '?ex=ss&lang=fr'); await wait(900);
  await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'nl'); BQ.app.select({ b: b.id }, { open: true }); }); await wait(300);
  const ssP = () => ev(() => Object.assign({}, BQ.app.selBlock().p)), ssEnd = () => ev(() => { const A = BQ.app, r = A.run.res, b = A.selBlock(); return r && !r.error ? A.run.sys.signals.filter((q) => q.block === b.id && !q.hidden).map((q) => +r.Y[q.idx][r.t.length - 1].toFixed(9)) : null; });
  const ss0 = await ssP(), end0 = await ssEnd();
  await pg.click('#pbody [data-bpo="mode:lin"]'); await wait(400);
  const ss1 = await ssP();
  ok('« Système linéaire » on linear equations shows the matrices of THOSE equations, parameters by name', ss1.mode === 'lin' && ss1.lin === 'A  = [0, 1; -k/m, -c/m]\nB  = [0; 1/m]\nC  = [1, 0; 0, 1]\nD  = 0\nx0 = [0; 0]' && await pg.locator('#pbody .ssask').count() === 0, ss1.lin);
  ok('the block still gives the same curves, and keeps its wires', JSON.stringify(await ssEnd()) === JSON.stringify(end0) && end0.length === 2 && await ev(() => { const b = BQ.app.selBlock(); return BQ.app.S.model.wires.filter((w) => w.to[0] === b.id || w.from[0] === b.id).length > 0 && BQ.app.run.errors.length === 0; }), [end0, await ssEnd()]);
  await pg.click('#pbody [data-bpo="mode:nl"]'); await wait(400);
  ok('back to « Équations » without touching the matrices: the equations as they were typed', await ev((p0) => { const p = BQ.app.selBlock().p; return p.mode === 'nl' && p.nl === p0.nl && p.in === p0.in && p.out === p0.out; }, ss0));
  await pg.click('#pbody [data-bpo="mode:lin"]'); await wait(300);
  await ev(() => { const b = BQ.app.selBlock(); BQ.app.edit('m', () => { b.p.lin = b.p.lin.replace('-c/m', '-3*c/m'); }, null, { hard: true }); }); await wait(300);
  await pg.click('#pbody [data-bpo="mode:nl"]'); await wait(400);
  ok('matrices changed, then « Équations »: the equations of the changed system, with the names it had', await ev(() => { const p = BQ.app.selBlock().p; return p.mode === 'nl' && p.nl.split('\n')[1] === "v' = -k/m*x - 3*c/m*v + F/m" && p.in === 'F' && p.out === 'x, v'; }), (await ssP()).nl);
  await ev(() => { const b = BQ.app.selBlock(); BQ.app.edit('m', () => { b.p.nl = "x' = v\nv' = (F - c*v - k*sin(x))/m"; }, null, { hard: true }); }); await wait(300);
  const endNL = await ssEnd();
  await pg.click('#pbody [data-bpo="mode:lin"]'); await wait(300);
  ok('equations that are not linear: no matrices are shown; a card says the system is not linear, and why', await ev(() => { const c = document.querySelector('#pbody .ssask'), p = BQ.app.selBlock().p; return !!c && p.mode === 'nl' && c.querySelector('h4').textContent === BQ.t('ssq_t_nl') && c.textContent.includes("v'") && c.textContent.includes('sin(x)') && c.textContent.includes('A, B, C, D') && !document.querySelector('#pbody textarea[data-edta="ss"]') && document.querySelector('#pbody [data-bpo="mode:lin"]').classList.contains('on'); }), await ev(() => (document.querySelector('#pbody .ssask') || {}).textContent));
  ok('meanwhile the block is still its equations: the simulation has not changed', JSON.stringify(await ssEnd()) === JSON.stringify(endNL) && endNL !== null);
  await pg.click('#pbody [data-ssask="back"]'); await wait(250);
  ok('« Revenir aux équations »: the equations, untouched', await ev(() => !document.querySelector('#pbody .ssask') && BQ.app.selBlock().p.mode === 'nl' && BQ.app.selBlock().p.nl.includes('sin(x)') && document.querySelector('#pbody [data-bpo="mode:nl"]').classList.contains('on')));
  await pg.click('#pbody [data-bpo="mode:lin"]'); await wait(250);
  await pg.click('#pbody [data-ssask="clear"]'); await wait(400);
  ok('« Effacer le système et écrire des matrices »: an empty linear system, ready to be written — nothing left of the equations', await ev(() => { const p = BQ.app.selBlock().p; return p.mode === 'lin' && p.lin === '' && p.nl === '' && p.in === '' && p.out === '' && !p.twin && !document.querySelector('#pbody .ssask') && !!document.querySelector('#pbody .hguide.start [data-ssex]'); }), await ssP());
  await pg.click('#pbody [data-bpo="mode:nl"]'); await wait(300);
  ok('an empty system is empty both ways', await ev(() => { const p = BQ.app.selBlock().p; return p.mode === 'nl' && p.nl === '' && !document.querySelector('#pbody .ssask'); }));
  await pg.keyboard.press('Control+z'); await wait(200); await pg.keyboard.press('Control+z'); await wait(400);
  ok('undo brings the erased equations back', await ev(() => BQ.app.selBlock() && BQ.app.selBlock().p.nl.includes('sin(x)') && BQ.app.selBlock().p.mode === 'nl'), (await ssP()).nl);
  await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'lin'); BQ.app.select({ b: b.id }, { open: true }); }); await wait(300);
  await pg.click('#pbody [data-bpo="mode:nl"]'); await wait(400);
  ok('a block written by matrices, then « Équations »: the equations of those matrices, not an unrelated default', await ev(() => { const p = BQ.app.selBlock().p; return p.mode === 'nl' && p.nl === "x1' = x2\nx2' = -k/m*x1 - c/m*x2 + u/m\nx1(0) = 0\nx2(0) = 0" && p.in === 'u' && p.out === 'x1' && BQ.app.run.errors.length === 0; }), await ssP());
  await pg.click('#pbody [data-bpo="mode:lin"]'); await wait(300);
  await ev(() => { const b = BQ.app.selBlock(); BQ.app.edit('m', () => { b.p.lin = 'A = [0 1; -1 0]\nB = [0; 1]'; }, null, { hard: true }); }); await wait(300);
  await pg.click('#pbody [data-bpo="mode:nl"]'); await wait(300);
  ok('matrices that are not complete: no equations are made up; a card says to correct them, or to erase', await ev(() => { const c = document.querySelector('#pbody .ssask'); return !!c && BQ.app.selBlock().p.mode === 'lin' && c.querySelector('h4').textContent === BQ.t('ssq_t_lin') && !!c.querySelector('[data-ssask="back"]') && !!c.querySelector('[data-ssask="clear"]'); }));
  await ev(() => { const o = BQ.app.S.model.blocks.find((x) => x.type !== 'ss'); BQ.app.select({ b: o.id }, { open: true }); }); await wait(200);
  await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'lin'); BQ.app.select({ b: b.id }, { open: true }); }); await wait(250);
  ok('the card does not stay when another block was looked at in between', await pg.locator('#pbody .ssask').count() === 0 && await pg.locator('#pbody textarea[data-edta="ss"]').count() === 1);
  // ---- transfer function, sampled blocks, noise, derivative
  await pg.goto(URL + '?ex=transfert&lang=fr'); await wait(1000);
  const selT = async (ty, pred) => { await ev(([t2, p2]) => { const b = BQ.app.S.model.blocks.find((x) => x.type === t2 && (!p2 || x.p.mode === p2 || x.p.kind === p2)); BQ.app.select({ b: b.id }, { open: true }); }, [ty, pred || null]); await wait(300); };
  ok('the example opens without error, and the exact derivative of the position is plotted with it', await ev(() => BQ.app.run.errors.length === 0 && !BQ.app.run.res.error && BQ.plots.sigList().length === 2));
  await selT('tf');
  ok('KaTeX is loaded from the app\'s own folder (no network), with its fonts', await ev(async () => { const l = [...document.querySelectorAll('link[rel=stylesheet]')].map((x) => x.getAttribute('href')), sc = [...document.scripts].map((x) => x.getAttribute('src')); await document.fonts.ready; return !!window.katex && l.some((h) => /^js\/vendor\/katex\/katex\.min\.css/.test(h)) && sc.some((h) => /^js\/vendor\/katex\/katex\.min\.js/.test(h || '')) && [...document.fonts].some((f) => /KaTeX_Math/.test(f.family) && f.status === 'loaded'); }));
  ok('transfer function: H(s) and the differential equation are typeset by KaTeX, with the names of the signals', await ev(() => { const m = document.querySelectorAll('#pbody .tfcard .bmath .katex-display'); if (m.length !== 2) return false; const fr = m[0].querySelector('.mfrac'), txt = (el) => el.textContent.replace(/[\s\u200b]+/g, ''); return !!fr && txt(m[0]) === 'H(s)=ms2+cs+k1' && m[1].querySelectorAll('.mfrac').length === 2 && txt(m[1]) === 'mdt2d2x+cdtdx+kx=F'; }), await ev(() => [...document.querySelectorAll('#pbody .tfcard .bmath')].map((x) => x.textContent)));
  ok('the bar of the fraction is as wide as its longer side, and the denominator sits under the numerator, on one line', await ev(() => { const fr = document.querySelector('#pbody .tfcard .mfrac'), line = fr.querySelector('.frac-line').getBoundingClientRect(), parts = [...fr.querySelectorAll('.vlist-r:first-child .vlist > span > .mord')].map((x) => x.getBoundingClientRect()), den = parts.reduce((a, q) => (q.width > a.width ? q : a)), num = parts.reduce((a, q) => (q.width < a.width ? q : a)); return parts.length === 2 && line.width >= den.width - 0.5 && den.top > line.bottom - 1 && num.bottom < line.top + 1 && Math.abs((num.left + num.right) / 2 - (line.left + line.right) / 2) < 1 && den.height < 30; }), await ev(() => { const fr = document.querySelector('#pbody .tfcard .mfrac'); return fr ? [fr.querySelector('.frac-line').getBoundingClientRect().width, [...fr.querySelectorAll('.vlist-r:first-child .vlist > span > .mord')].map((x) => [x.getBoundingClientRect().width, x.getBoundingClientRect().top])] : 'no fraction'; }));
  ok('the card does not overflow the panel; a formula wider than it scrolls inside its own line', await ev(() => { const c = document.querySelector('#pbody .tfcard').getBoundingClientRect(), pb = document.querySelector('#pbody').getBoundingClientRect(); return c.right <= pb.right + 0.5 && [...document.querySelectorAll('#pbody .tfcard .bmath')].every((x) => getComputedStyle(x).overflowX === 'auto'); }));
  ok('on the diagram the block writes its differential equation (style « Temporel »)', await ev(() => { const g = document.querySelector('g[data-b="' + BQ.app.selBlock().id + '"]'); return !!g && /m·y'' \+ c·y' \+ k·y/.test(g.textContent) && /= u/.test(g.textContent); }), await ev(() => { const g = document.querySelector('g[data-b="' + BQ.app.selBlock().id + '"]'); return g ? g.textContent : 'no group'; }));
  await ev(() => BQ.app.edit('s', (m) => { m.ui.style = 'laplace'; })); await wait(300);
  ok('… and its fraction in style « Laplace »', await ev(() => { const g = document.querySelector('g[data-b="' + BQ.app.selBlock().id + '"]'); return /m·s² \+ c·s \+ k/.test(g.textContent) && !/y''/.test(g.textContent); }));
  await ev(() => BQ.app.edit('s', (m) => { m.ui.style = 'temporel'; })); await wait(200);
  await pg.fill('#pbody [data-bp="num"]', 'k 0 0 0'); await wait(400);
  ok('a numerator of higher degree: said under its field, the simulation waits, and the two writings stay shown', await ev(() => { const r = document.querySelector('#pbody [data-bp="num"]').closest('.row'); return r.classList.contains('err') && /degré 3/.test(r.textContent) && !!document.querySelector('#pbody .tfcard') && BQ.app.run.errors.some((e) => e.code === 'tfimproper'); }));
  await pg.fill('#pbody [data-bp="num"]', 'c k'); await wait(400);
  ok('a derivative of the input on the right-hand side: written in the equation; no initial conditions offered', await ev(() => { const m = document.querySelectorAll('#pbody .tfcard .bmath .katex-display')[1]; return /=cdtdF\+kF$/.test(m.textContent.replace(/[\s\u200b]+/g, '')) && !document.querySelector('#pbody [data-bp="ic"]') && BQ.app.run.errors.length === 0; }), await ev(() => document.querySelectorAll('#pbody .tfcard .bmath')[1].textContent));
  await pg.fill('#pbody [data-bp="num"]', '1'); await wait(300);
  await pg.fill('#pbody [data-bp="ic"]', '0.2 0'); await wait(400);
  ok('initial conditions y(0), y′(0): the response starts from them', await ev(() => { const A = BQ.app, b = A.selBlock(), q = A.run.sys.signals.find((z) => z.block === b.id); return A.run.errors.length === 0 && Math.abs(A.run.res.Y[q.idx][0] - 0.2) < 1e-9; }));
  await selT('deriv');
  ok('derivative: « Exacte » by default; its curve is the slope of the position', await ev(() => { const A = BQ.app, d = A.selBlock(), h = A.S.model.blocks.find((x) => x.type === 'tf'), r = A.run.res, yd = r.Y[A.run.sys.signals.find((z) => z.block === d.id).idx], yh = r.Y[A.run.sys.signals.find((z) => z.block === h.id).idx]; let worst = 0; for (let i = 300; i < r.t.length - 1; i += 37) worst = Math.max(worst, Math.abs(yd[i] - (yh[i + 1] - yh[i - 1]) / (2 * r.dt))); return d.p.mode === 'exact' && document.querySelector('#pbody [data-bpo="mode:exact"]').classList.contains('on') && worst < 2e-3; }));
  { const id = await ev(() => { const A = BQ.app, st = A.S.model.blocks.find((x) => x.type === 'src'), d = A.addBlock('deriv', {}, 200, 300); A.S.model.wires.push({ id: 'wq', from: [st.id, 0], to: [d.id, 0] }); A.changed({ hard: true }); A.select({ b: d.id }, { open: true }); return d.id; }); await wait(400);
    ok('the exact derivative of a step is refused: the message names the source, and a button offers « Filtrée »', await ev(() => { const e = document.querySelector('#pbody .berr'); return !!e && /chelon/.test(e.textContent) && /saute/.test(e.textContent) && !!document.querySelector('#pbody [data-bact="tofilt"]'); }), await ev(() => (document.querySelector('#pbody .berr') || {}).textContent));
    ok('the source itself is not marked as wrong', await ev(() => { const st = BQ.app.S.model.blocks.find((x) => x.type === 'src'); return !document.querySelector('g[data-b="' + st.id + '"].err, g[data-b="' + st.id + '"] .err') && BQ.app.run.errors.every((e) => e.block !== st.id); }));
    await pg.click('#pbody [data-bact="tofilt"]'); await wait(400);
    ok('« Passer en Filtrée »: the block becomes s/(τ·s + 1), with its τ, and the simulation runs', await ev((id2) => { const A = BQ.app, b = A.block(id2); return b.p.mode === 'filt' && A.run.errors.length === 0 && !!document.querySelector('#pbody [data-bp="tau"]') && !document.querySelector('#pbody .berr'); }, id)); }
  // sampled blocks: one Ts for the diagram, stairs on the plots
  await pg.goto(URL + '?ex=echantillonne&lang=fr'); await wait(1000);
  await selT('zoh');
  ok('the editor of a hold shows the sampling period of the diagram', await ev(() => document.querySelector('#pbody [data-sim="Ts"]').value === '0.5' && BQ.app.run.sys.Ts === 0.5));
  ok('the held signal is drawn as stairs, the continuous ones are not', await ev(() => { const gd = document.getElementById('gT0'), by = (n) => gd.data.find((d) => d.name === n); return by('u').line.shape === 'hv' && by('y').line.shape === 'linear' && by('r').line.shape === 'linear'; }), await ev(() => document.getElementById('gT0').data.map((d) => [d.name, d.line.shape])));
  await pg.fill('#pbody [data-sim="Ts"]', '1'); await wait(500);
  ok('changing Ts there changes it for the whole diagram, and the Simulation tab shows the same', await ev(async () => { const A = BQ.app; if (A.S.model.sim.Ts !== '1' || A.run.sys.Ts !== 1) return false; A.S.tab = 'sim'; A.refresh(); await new Promise((f) => setTimeout(f, 200)); const f2 = document.querySelector('#pbody [data-sim="Ts"]'); return !!f2 && f2.value === '1' && !!document.querySelector('#pbody [data-simxk="1"]'); }));
  ok('with Kp = 3 and Ts = 1 the loop still settles on r·Kp/(1 + Kp)', await ev(() => { const A = BQ.app, h = A.S.model.blocks.find((x) => x.type === 'tf'), r = A.run.res, Y = r.Y[A.run.sys.signals.find((z) => z.block === h.id).idx]; return Math.abs(Y[Y.length - 1] - 0.75) < 0.01; }));
  await pg.goto(URL + '?ex=msd&lang=fr'); await wait(800);
  ok('a diagram without sampled block: no Ts nor axis choice in the Simulation tab', await ev(async () => { BQ.app.S.tab = 'sim'; BQ.app.refresh(); await new Promise((f) => setTimeout(f, 200)); return !document.querySelector('#pbody [data-sim="Ts"]') && !document.querySelector('#pbody [data-simxk]') && !BQ.app.run.sys.sampled; }));
  // a purely discrete diagram on the axis of sample numbers
  await pg.goto(URL + '?ex=recurrence&lang=fr'); await wait(1000);
  ok('recurrence: the axis reads k, one point per sample, stairs', await ev(() => { const gd = document.getElementById('gT0'), d = gd.data[0]; return gd.layout.xaxis.title.text === 'k' && d.line.shape === 'hv' && d.x.length === 26 && d.x[7] === 7 && Math.abs(d.y[7] - (1 - Math.pow(0.8, 7))) < 1e-12 && gd.layout.xaxis.range[1] === 25 && BQ.app.run.sys.nx === 0; }), await ev(() => { const gd = document.getElementById('gT0'); return [gd.layout.xaxis.title.text, gd.data[0].x.length, gd.data[0].x[7], gd.data[0].y[7]]; }));
  await pg.click('#curBtn'); await wait(500);
  ok('the cursors read k and Δk there, without slope nor frequency', await ev(() => { const a = document.getElementById('curVa').textContent, d = document.getElementById('curVd').textContent; return /^k = /.test(a) && !/ s/.test(a.split('y')[0]) && /Δk = /.test(d) && !/Hz/.test(d) && !/Δy\/Δt/.test(d); }), await ev(() => document.getElementById('curBox').textContent));
  await ev(() => { BQ.cursors.state.a = 3.4; BQ.cursors.state.step = 'sample'; BQ.cursors.sync(); }); await pg.click('#curBox [data-curstep="a:1"]'); await wait(200);
  ok('… and step from one sample to the next', await ev(() => BQ.cursors.state.a === 4 && /k = 4/.test(document.getElementById('curVa').textContent)));
  await pg.click('#curBox [data-curact="close"]'); await wait(200);
  await ev(() => { BQ.app.S.tab = 'sim'; BQ.app.refresh(); }); await wait(250);
  await pg.click('#pbody [data-simxk="0"]'); await wait(500);
  ok('« temps t » in the Simulation tab: the axis is the time again', await ev(() => document.getElementById('gT0').layout.xaxis.title.text === 't [s]' && BQ.app.S.model.sim.xk === false));
  // noise
  await pg.goto(URL + '?ex=bruit&lang=fr'); await wait(1200);
  await selT('src', 'bruit');
  const pv0 = await ev(() => document.querySelector('#pbody [data-live="srcpv"] path.mln').getAttribute('d'));
  ok('noise source: law, mean, σ, seed and Ts; its preview is drawn', await ev(() => ['mean', 'sigma', 'seed'].every((k) => !!document.querySelector('#pbody [data-bp="' + k + '"]')) && !!document.querySelector('#pbody [data-sim="Ts"]') && !document.querySelector('#pbody [data-bact="toformula"]') && document.querySelector('#pbody [data-bpo="law:gauss"]').classList.contains('on')) && pv0.length > 200);
  await pg.fill('#pbody [data-bp="seed"]', '2'); await wait(400);
  const pv1 = await ev(() => document.querySelector('#pbody [data-live="srcpv"] path.mln').getAttribute('d'));
  ok('another seed: another sequence, in the preview and in the simulation', pv1 !== pv0 && pv1.length > 200);
  await pg.click('#pbody [data-bpo="law:unif"]'); await wait(400);
  ok('« Uniforme »: minimum and maximum take the place of mean and σ, and every value stays between them', await ev(() => { const A = BQ.app, b = A.selBlock(), Y = A.run.res.Y[A.run.sys.signals.find((z) => z.block === b.id).idx]; return !!document.querySelector('#pbody [data-bp="lo"]') && !!document.querySelector('#pbody [data-bp="hi"]') && !document.querySelector('#pbody [data-bp="sigma"]') && Array.from(Y).every((v) => v >= -1 && v < 1) && A.run.errors.length === 0; }));
  ok('the new families of the palette: « Dynamique » has the derivative and the transfer function, « Discret » the delays and the hold', await ev(() => { const A = BQ.app, names = (f) => { A.S.family = f; A.renderPalette(); return [...document.querySelectorAll('#palStrip .pitem')].map((x) => x.title.replace(/ — .*/s, '').replace(/ \([^()]*: [A-Z]\)/, '')); }; const c = names('cont'), d = names('disc'); A.S.family = 'src'; A.renderPalette(); return c.join('|') === [BQ.t('bt_integ'), BQ.t('bt_deriv'), BQ.t('bt_tf'), 'PID', BQ.t('bt_tdelay'), BQ.t('bt_ss')].join('|') && d.join('|') === [BQ.t('bt_delay'), BQ.t('bt_delayn'), BQ.t('bt_zoh'), 'PID numérique'].join('|'); }));
  // --- the PID box and the source read from a file, in a diagram of their own
  const nt0 = await ev(() => ({ tab: BQ.app.tabIdx, sel: JSON.parse(JSON.stringify(BQ.app.S.sel)), view: BQ.app.S.tab }));
  await ev(() => { const A = BQ.app, r = BQ.reader.read({ app: 'bloquitos', v: 1, name: 'pid', params: '', sim: { tEnd: '8', method: 'auto', Ts: '0.1' }, ui: { si: true }, blocks: [{ id: 'b1', type: 'src', x: 40, y: 160, name: 'r', p: { kind: 'echelon', t0: '0', before: '0', after: '1' } }, { id: 'b2', type: 'sum', x: 180, y: 160, name: 'e', p: { signs: '+-' } }, { id: 'b3', type: 'sub', lib: 'std/pid', x: 280, y: 160, name: 'PID', p: { Kp: '3', Ki: '4', Kd: '0.5' } }, { id: 'b4', type: 'tf', x: 460, y: 160, name: 'y', p: { num: '2', den: '1, 1' } }], wires: [['b1', 'b2', 0], ['b2', 'b3', 0], ['b3', 'b4', 0], ['b4', 'b2', 1]].map(([a, z, i]) => ({ from: [a, 0], to: [z, i] })), plots: [{ id: 'p1', type: 'time', sigs: ['b1:0', 'b4:0'] }] }); A.newTab(A.normalize(r.model)); A.S.sel = [{ b: 'b3' }]; A.S.tab = 'bloc'; A.toSel(); A.refresh(); });
  await wait(500);
  const pidY = () => ev(() => { const A = BQ.app, R = A.run.res, k = A.run.sys.signals.find((z) => z.block === 'b4').idx; return { err: A.run.errors.length, end: R.Y[k][R.Y[k].length - 1], max: Math.max(...R.Y[k]), body: document.querySelector('#pbody').textContent }; });
  const p0 = await pidY();
  await pg.click('#pbody [data-pidt="1"]'); await wait(400);
  const p1 = await pidY();
  ok('PID box: Ki, Kd become Ti, Td on the panel, and the result is the same', p0.err === 0 && p1.err === 0 && Math.abs(p0.end - p1.end) < 1e-9 && Math.abs(p0.max - p1.max) < 1e-9 && /temps d.intégration/.test(p1.body) && !/temps d.intégration/.test(p0.body), [p0.end, p1.end, p0.max, p1.max]);
  await pg.click('#pbody [data-k="pid-lim"]'); await wait(400);
  ok('« Limiter la sortie » shows the two limits and the anti-windup', /umin/.test((await pidY()).body) && /Anti-windup/i.test((await pidY()).body), (await pidY()).body.slice(0, 900));
  await ev(() => BQ.app.enter('b3')); await wait(400);
  ok('« Entrer » shows the blocks the PID is made of', await ev(() => BQ.app.S.model.blocks.filter((b) => b.type === 'integ').length === 2));
  await ev(() => { const A = BQ.app; A.go([]); const b = A.S.model.blocks.find((z) => z.id === 'b1'); b.p.kind = 'fichier'; A.S.sel = [{ b: 'b1' }]; A.toSel(); A.refresh(); }); await wait(300);
  const [fch] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('#pbody [data-filepick]')]);
  await fch.setFiles({ name: 'mesure.csv', mimeType: 'text/csv', buffer: Buffer.from('t [min];T [°C];P [kW]\n0;20,5;1\n1;22,5;2\n2;21,5;3\n') }); await wait(600);
  ok('source read from a file: the CSV is read (« ; » and decimal commas), its name, its points and its unit are shown, and it is simulated', await ev(() => { const A = BQ.app, b = A.S.model.blocks.find((z) => z.id === 'b1'), R = A.run.res, k = A.run.sys.signals.find((z) => z.block === 'b1').idx, t = document.querySelector('#pbody').textContent; return A.run.errors.length === 0 && /mesure\.csv/.test(t) && b.unit === '°C' && Math.abs(R.Y[k][0] - 20.5) < 1e-9; }), await ev(() => [BQ.app.run.errors, BQ.app.S.model.blocks[0].unit]));
  // ---- the source « Tableau »: points typed one by one (asked by Franco, 2/1/2027)
  { await ev(() => { const A = BQ.app, b = A.S.model.blocks.find((z) => z.id === 'b1'); b.unit = ''; A.S.tab = 'bloc'; A.refresh(); }); await pg.click('#pbody [data-kind=tableau]'); await wait(200);
    const p = () => ev(() => { const A = BQ.app, b = A.selBlock(); return [b.p.t, b.p.y, b.p.how, A.run.errors.length, document.activeElement.dataset.bp || '', document.querySelectorAll('#pbody .tabr').length - 1]; });
    await pg.fill('#pbody [data-bp="pt:0:1"]', '0,5'); await pg.click('#pbody [data-bp="pt:3:1"]'); await pg.keyboard.press('Enter'); await wait(150);
    ok('table: a decimal comma is read; Enter after the last cell adds a point, its t selected', JSON.stringify(await p()) === JSON.stringify(['0; 1; 2; 3; 4', '0.5; 1; 1; 0; 0', 'lin', 0, 'pt:4:0', 5]), await p());
    await pg.keyboard.type('5'); await pg.keyboard.press('Enter'); await pg.keyboard.type('max(1, '); await wait(150);
    const q = await p(); await pg.keyboard.type('7)'); await wait(150); const q2 = await p();
    ok('table: a value half written is said and spoils no other', q[3] > 0 && q[0] === '0; 1; 2; 3; 5' && q2[1] === '0.5; 1; 1; 0; max(1, 7)' && q2[3] === 0, [q, q2]);
    await pg.click('#pbody [data-bpo="how:hold"]'); await pg.click('#pbody [data-tabdel="1"]'); await wait(150);
    ok('table: stairs, and a point deleted', (await p()).slice(0, 4).join('|') === '0; 2; 3; 5|0.5; 1; 0; max(1, 7)|hold|0', await p());
    await ev(() => { const f = document.querySelector('#pbody [data-bp="pt:0:0"]'), d = new DataTransfer(); f.focus(); d.setData('text/plain', 't\tT\n0\t20,5\n10\t30\n5\t22'); f.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); await wait(200);
    ok('table: two columns pasted from a spreadsheet are the whole table', (await p()).slice(0, 2).join('|') === '0; 10; 5|20.5; 30; 22', await p());
    await pg.click('#pbody [data-tabsort]'); await wait(150); ok('table: put in the order of time', (await p())[0] === '0; 5; 10', await p()); }
  await ev((o) => { const A = BQ.app; A.S.model.blocks = []; A.S.model.notes = []; A.closeTab(A.tabIdx); A.switchTab(o.tab); A.S.sel = o.sel; A.S.tab = o.view; A.refresh(); }, nt0); await wait(300);
  // ---- the report (PDF): its pages, whatever the diagram; the print dialog of a computer
  { await pg.goto(URL + '?lang=es'); await pg.waitForTimeout(600);
    const r = await ev(async () => {
      const A = BQ.app, R = BQ.report, H = document.getElementById('report'), out = { bad: [], n: 0 };
      A.setLang('es'); await R.fonts();
      out.fonts = ['12px RpText', 'italic 12px RpMath', '12px RpKx'].every((q) => document.fonts.check(q, 'a'));
      const look = (id) => {
        const P = R.build(); H.className = 'rp-render'; out.n += P.length;
        P.forEach((p, i) => { const B = p.querySelector('.rp-body'), last = B.lastElementChild; if (B.scrollHeight > B.clientHeight + 1) out.bad.push(id + ' page ' + (i + 1) + ' too full'); if (!last || last.dataset.keep) out.bad.push(id + ' page ' + (i + 1) + ' ends on a title'); });
        if (H.querySelector('.katex-error, .texplain') || /undefined|NaN|\brp_/.test(H.textContent)) out.bad.push(id + ' text');
        H.className = ''; return P;
      };
      const ex = (id) => A.load(BQ.examples.list().find((e) => e.id === id).build());
      for (const id of ['choc', 'chocmur', 'pendule', 'chauffage', 'ss', 'recurrence', 'passebande', 'transfert']) { ex(id); look(id); }
      // every signal that has a name is on a curve, or among those that do not move
      ex('chocmur'); look('chocmur'); out.figs = H.querySelectorAll('.rp-cap').length; out.flat = H.querySelector('.rp-still').textContent;
      const drawn = [...H.querySelectorAll('.rp-cap, .rp-still')].map((e) => e.textContent).join(' ');
      out.miss = A.signals().filter((s) => !s.hidden && A.block(s.block).name).filter((s) => !drawn.includes(BQ.draw.nameParts(s.name).join(''))).map((s) => s.name);
      // the phase plane is there when its axes were chosen, not otherwise (the app cannot know which pair makes sense)
      const phase = (id) => { ex(id); look(id); return [...H.querySelectorAll('h2')].some((h) => h.textContent.includes(BQ.t('rp_phase'))); };
      out.phase = [phase('pendule'), phase('msd')]; ex('chocmur');
      // the link behind one word, and the QR code: short enough to be read on paper, it gives the same diagram back
      const plain = (m) => { const c = JSON.parse(JSON.stringify(A.normalize(m))); c.notes = []; delete c.nid; for (const q of [c].concat(Object.values(c.defs || {}))) q.wires.forEach((w) => delete w.id); if (!c.sweep.on) delete c.sweep; const so = (x) => (Array.isArray(x) ? x.map(so) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, so(x[k])])) : x); return JSON.stringify(so(c)); };
      out.qrBad = [];
      // (the buck holds the interior of a PID: too dense a code to be read on paper, so the report has none, only its link)
      for (const e of BQ.examples.list()) { A.load(e.build()); const q = await A.paperQR(), back = q && await A.decode(q.code); if (e.id === 'buck' ? q : !q || q.n > 105 || plain(back) !== plain(A.S.model)) out.qrBad.push(e.id + ' ' + (q && q.n)); }
      ex('chocmur'); const L = await R.links(); R.build(L); { const a = H.querySelector('.rp-link'), u = new URL(a.href), m = await A.decode(u.hash.slice(3)); out.link = [a.textContent, u.search, plain(m) === plain(A.S.model), m.notes.length, !!H.querySelector('.rp-qr path'), H.textContent.includes('#m=')]; }
      // the dark theme and the selection stay out of it; the diagram of the page is left as it was
      A.select({ b: A.S.model.blocks[0].id }); document.documentElement.classList.add('dark');
      look('dark'); H.className = 'rp-render'; out.fill = getComputedStyle(H.querySelector('.rp-svg .shape')).fill; out.sel = H.querySelectorAll('.rp-svg .sel').length; out.selApp = document.querySelectorAll('#lb .sel').length; H.className = '';
      document.documentElement.classList.remove('dark');
      // a long list of parameters goes on over the pages, with its heading each time
      ex('msd'); A.edit('x', (m) => { m.params += '\n' + Array.from({ length: 90 }, (_, i) => 'q_' + i + ' = ' + i + ' [m]  # valor ' + i).join('\n'); }); look('long');
      out.heads = H.querySelectorAll('.rp-tp thead').length; out.rows = H.querySelectorAll('.rp-tp tbody tr:not(.rp-sec)').length;
      // an error: a report without curves, that says why
      ex('msd'); A.edit('x', (m) => { m.params = m.params.replace(/^m .*$/m, ''); }); await new Promise((q) => setTimeout(q, 300)); look('error'); out.err = !!H.querySelector('.rp-err'); out.curves = H.querySelectorAll('.rp-plot').length;
      // printed: the page shows the report alone, takes the name of the diagram, then comes back
      ex('msd'); const title = document.title; let at = null; const real = window.print;
      window.print = () => { at = { cls: document.body.classList.contains('rp-printing'), title: document.title, pages: H.querySelectorAll('.rp-page').length }; };
      A.action('report'); out.win = [document.getElementById('modal').className, [...document.querySelectorAll('#mbox .pp-opt > label input')].map((e) => e.id + e.checked).join(), [...document.querySelectorAll('#mbox .pp-in')].every((e) => e.hidden)];
      document.querySelector('#ppMake').click(); for (let i = 0; i < 40 && !at; i++) await new Promise((q) => setTimeout(q, 50));
      out.plain = [H.querySelectorAll('.rp-name, .rp-names, .rp-ans').length, H.querySelector('.rp-head h1').textContent];
      window.print = real; out.print = at; window.dispatchEvent(new Event('afterprint')); out.after = [document.title === title, H.children.length, document.body.classList.contains('rp-printing')];
      // a phone: the pages, their drawings turned into pictures, go to the share menu as one file
      const SE = window.ShareExport, keep = Object.assign({}, SE); let got = null;
      SE.wantsShare = () => true;
      SE.pagesToPdf = async (P) => { got = { pages: P.length, svg: P.reduce((n, p) => n + p.querySelectorAll('svg.rp-plot, svg.rp-svg').length, 0), pics: P.reduce((n, p) => n + p.querySelectorAll('canvas').length, 0) }; const c = P[0].querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; got.ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) got.ink++; return new Blob(['x']); };
      SE.deliver = async (file, o) => { got.name = file.name; o.askTap(() => { got.shared = true; }); };
      await R.run(); const go = document.querySelector('#mbox [data-act="reportgo"]'); if (go) go.click();
      Object.assign(SE, keep); out.phone = got; out.closed = document.getElementById('modal').hidden && H.children.length === 0;
      return out;
    });
    ok('report: on a phone, one file for the share menu, asked again once it is ready', r.phone && r.phone.pages >= 2 && r.phone.svg === 0 && r.phone.pics >= 4 && r.phone.ink > 5000 && /^Masa.*\.pdf$/.test(r.phone.name) && r.phone.shared && r.closed, [r.phone, r.closed]);
    ok('report: pages that are filled and not overfull, no title alone at the foot, for eight examples', r.bad.length === 0 && r.n >= 16, r.bad.concat(r.n));
    ok('report: the phase plane only when its axes were chosen', r.phase.join() === 'true,false', r.phase);
    ok('report: the QR code of every example is short enough for paper and gives the same diagram back', r.qrBad.length === 0, r.qrBad);
    ok('report: the link stands behind one word, and opens the diagram with its notes', r.link.join() === 'Enlace,?report,true,2,true,false', r.link);
    ok('report: the letters of the handouts are there', r.fonts, r);
    ok('report: every named signal is drawn, or written when it does not move', r.miss.length === 0 && r.figs >= 5 && /a1/.test(r.flat), r);
    ok('report: always light, without the selection, which stays in the diagram', r.fill === 'rgb(255, 255, 255)' && r.sel === 0 && r.selApp > 0, r);
    ok('report: a long list of parameters goes on over the pages under its heading', r.heads >= 3 && r.rows === 98, [r.heads, r.rows]);
    ok('report: with an error, it says why and has no curve', r.err && r.curves === 0, r);
    ok('report: it first opens a window with two boxes to tick, none ticked (a third when other tabs are open); with none, the plain report', /blur rpm/.test(r.win[0]) && /^ppHeadfalse,ppAnsfalse(,ppMultifalse)?$/.test(r.win[1]) && r.win[2] && r.plain[0] === 0 && /^Masa/.test(r.plain[1]), [r.win, r.plain]);
    ok('report: printed alone, under the name of the diagram, then the app is back', r.print && r.print.cls && /^Masa/.test(r.print.title) && r.print.pages >= 2 && r.after.join() === 'true,0,false', r);
  }
  // ---- the report as a piece of work to hand in (js/paper.js): title and names, answers written in an editor, several diagrams
  // (the diagrams are saved 300 ms after a change: on a slow machine that fell after the removal, and the tabs of the check before came back)
  { await wait(400); await ev(() => localStorage.removeItem('bq.tabs')); await pg.goto(URL + '?lang=es'); await pg.waitForTimeout(600);
    await ev(() => { const A = BQ.app; A.setLang('es'); for (const id of ['pendule', 'chocmur']) A.newTab(BQ.examples.list().find((e) => e.id === id).build()); A.action('report'); });
    await pg.check('#ppHead'); await pg.fill('#ppTitle', 'Devoir 2'); await pg.fill('#ppNames', 'Ana y Luis');
    await pg.check('#ppAns'); await pg.check('#ppMulti'); await pg.check('[data-pptab="1"]');
    ok('work: ticking a box shows its fields, and the open tabs can be chosen (this one always)', await ev(() => [...document.querySelectorAll('#mbox .pp-in')].every((e) => !e.hidden) && document.querySelectorAll('[data-pptab]').length === 3 && document.querySelector('[data-pptab="2"]').disabled && document.querySelector('#ppSum').textContent === BQ.t('pp_none')));
    await pg.click('#ppWrite'); await pg.waitForTimeout(300); await pg.click('#ppDoc');
    await pg.click('[data-ppb=h2]'); await pg.keyboard.type('Pregunta 1'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('El contador $N$ termina en 12.'); await pg.keyboard.press('Enter');
    await pg.click('#ppBox'); await pg.click('.pp-sw[data-ppx=am]'); await pg.keyboard.type('Resultado: $$E=\\frac{1}{2}mv^2$$'); await pg.waitForTimeout(100);
    await pg.keyboard.press('Enter'); await pg.keyboard.type('Fuera. g');                   // (« g » would add a Gain, were the keys of the diagram listening)
    const d1 = await ev(() => { const d = document.querySelector('#ppDoc'); return { kids: [...d.children].map((e) => e.nodeName + (e.dataset.c || '')).join(), box: [...d.querySelector('.pp-bx').children].map((e) => e.nodeName + '.' + e.className).join(), eq: [...d.querySelectorAll('.pp-eq')].map((e) => e.dataset.tex + (e.classList.contains('c') ? '|c' : '') + (e.querySelector('.katex') ? '' : '!')).join(' ; '), blocks: BQ.app.S.model.blocks.length, n0: BQ.examples.list().find((e) => e.id === 'chocmur').build().blocks.length }; });
    ok('work, editor: a title, a text, a coloured box that Enter on an empty line leaves; typing does not reach the diagram', d1.kids === 'H2,P,DIVam,P,P' && d1.blocks === d1.n0, d1);
    ok('work, editor: $…$ becomes an equation in the line, $$…$$ a centred one, inside the box', d1.eq === 'N ; E=\\frac{1}{2}mv^2|c' && /P\.,SPAN\.pp-eq c/.test(d1.box), d1);
    await pg.click('#ppEq'); await pg.waitForFunction(() => !document.querySelector('#ppEqp').hidden && !!window.MathfieldElement); await pg.waitForTimeout(250);
    const m0 = await ev(() => [document.querySelector('#ppMode .on').dataset.ppm, document.querySelectorAll('#ppPal .hbtn').length, document.querySelectorAll('#ppPal .katex').length, document.querySelector('#ppTexw').hidden]);
    await pg.click('[data-ppq=d]'); await pg.click('[data-ppi="0"]'); await pg.waitForTimeout(150); await pg.keyboard.type('x_1'); await pg.waitForTimeout(100);
    await pg.check('#ppTex'); const tx = await ev(() => [document.querySelector('#ppTexIn').value, document.querySelector('#ppTip').textContent === BQ.t('pp_tip_der')]);
    await pg.click('#ppOk'); await pg.waitForTimeout(100);
    ok('work, equation: after some text it is proposed in the line; a button leaves a box to fill, with its advice, and the LaTeX is shown beside on demand', m0[0] === '' && m0[1] === 11 && m0[2] === 11 && m0[3] && tx[0] === '\\frac{dx_1}{dt}' && tx[1], [m0, tx]);
    // an equation that is clicked opens again; it can be made centred, and « From my diagram » writes the names of the diagram
    await pg.click('#ppDoc .pp-eq:not(.c) >> nth=1'); await pg.waitForTimeout(250);
    const e1 = await ev(() => [document.querySelector('#ppMf').getValue('latex'), !document.querySelector('#ppDel').hidden, document.querySelector('#ppOk').textContent]);
    await pg.click('[data-ppm="1"]'); await pg.click('[data-ppq=m]'); const mine = await ev(() => [...document.querySelectorAll('#ppPal .hbtn')].length); await pg.click('#ppOk'); await pg.waitForTimeout(400);
    const d2 = await ev(() => ({ html: BQ.app.S.model.paper.html, c: document.querySelectorAll('#ppDoc .pp-eq.c').length, closed: document.querySelector('#ppEqp').hidden }));
    ok('work, equation: clicked, it opens again and can be centred; the names of the diagram are offered', e1[0] === '\\frac{dx_1}{dt}' && e1[1] && e1[2] === 'Listo' && mine >= 10 && d2.c === 2 && d2.closed, [e1, mine, d2]);
    ok('work: what is written is kept as a small, plain text (no drawing of the equations, no style)', /^<h2>Pregunta 1<\/h2><p>El contador <span class="pp-eq" data-tex="N"><\/span>/.test(d2.html) && /<div class="pp-bx" data-c="am"><p>Resultado: <\/p><span class="pp-eq c" data-tex="E=\\frac\{1\}\{2\}mv\^2"><\/span><\/div>/.test(d2.html) && !/katex|style=|contenteditable/.test(d2.html), d2.html);
    await pg.click('#ppDone'); await pg.waitForTimeout(100);
    const r = await ev(async () => {
      const A = BQ.app, H = document.getElementById('report'), out = {};
      out.sum = document.querySelector('#ppSum').textContent; out.again = document.querySelector('#ppWrite').textContent;
      let at = null; const real = window.print; window.print = () => { at = true; };
      document.querySelector('#ppMake').click(); for (let i = 0; i < 80 && !at; i++) await new Promise((q) => setTimeout(q, 50));
      window.print = real; H.className = 'rp-render';
      const P = [...H.querySelectorAll('.rp-page')], last = P[P.length - 1];
      out.n = P.length; out.foot = P.map((p) => p.querySelector('.rp-foot').textContent).join(); out.full = P.filter((p) => { const B = p.querySelector('.rp-body'); return B.scrollHeight > B.clientHeight + 1; }).length;
      out.first = [P[0].querySelector('.rp-head h1').textContent, P[0].querySelector('.rp-names').textContent, P[0].querySelector('.rp-name').textContent, !!P[0].querySelector('.rp-qrb svg')];
      out.heads = [...H.querySelectorAll('.rp-head h1')].map((e) => e.textContent); out.qrs = H.querySelectorAll('.rp-head .rp-qr').length;
      out.figs = [...H.querySelectorAll('.rp-cap b')].map((e) => +e.textContent.replace(/\D/g, '')); out.tab = A.tabIdx;
      out.last = [last.querySelector('.rp-rn').textContent, last.querySelector('.rp-name').textContent, last.querySelector('.rp-a1').textContent, getComputedStyle(last.querySelector('.pp-bx')).backgroundColor, last.querySelectorAll('.rp-ans .katex').length, !!last.querySelector('.pp-bx .katex-display'), last.querySelectorAll('[contenteditable]').length];
      window.dispatchEvent(new Event('afterprint'));
      // kept by the browser and in the file; never in the link nor in the QR code; not undone with the diagram
      await new Promise((q) => setTimeout(q, 400));
      const st = JSON.parse(localStorage.getItem('bq.tabs')).tabs[2].paper, link = await A.decode((await A.shareLink()).split('#m=')[1]), qr = await A.decode((await A.paperQR()).code);
      out.kept = [st.title, st.names, st.head, st.ans, /Pregunta 1/.test(st.html), /Devoir 2/.test(JSON.stringify(A.S.model)), JSON.stringify(A.normalize(link).paper) === JSON.stringify(BQ.paper.blank()), JSON.stringify(A.normalize(qr).paper) === JSON.stringify(BQ.paper.blank()), /Ana y Luis|Pregunta 1/.test(A.aiTextOf('mine', ''))];
      A.edit('x', (m) => { m.name = 'Otro'; }); A.undo(); out.undo = [A.S.model.name !== 'Otro', A.S.model.paper.title];
      // a text that comes from a file is rebuilt from what is allowed
      out.sane = BQ.paper.clean({ head: 1, title: 'T', html: '<h2 onclick="x()">A<script>bad()</script></h2><img src=x onerror="bad()"><p style="color:red">b <a href="javascript:bad()">c</a> <span class="pp-eq c" data-tex="x&lt;1" onmouseover="bad()">junk</span></p><div class="pp-bx" data-c="zz"><p>d</p><div class="pp-bx" data-c="ve"><p>e</p></div></div><ul><li>f</li></ul>' }).html;
      return out;
    });
    ok('work: back in the window, the answers are counted', /^[5-9] palabras, 3 ecuaciones$/.test(r.sum) && r.again === 'Seguir escribiendo', [r.sum, r.again]);
    ok('work, PDF: the title and the names in the box of the first page, with the QR code inside it and the name of the diagram under it', r.first.join('|') === 'Devoir 2|Ana y Luis|Péndulo|true', r.first);
    ok('work, PDF: each diagram starts a page with its own box and QR code; pages and figures are numbered through; the app is back on its tab', r.heads.join('|') === 'Devoir 2|Dos masas y una pared: ¿cuántos choques?' && r.qrs === 2 && r.n >= 6 && r.foot.split(',').every((f, i) => f === (i + 1) + ' / ' + r.n) && r.full === 0 && r.figs.every((f, i) => f === i + 1) && r.figs.length >= 8 && r.tab === 2, r);
    ok('work, PDF: the answers come last, on pages of their own, with the title, the coloured box and the equations', r.last.join('|') === 'Devoir 2|Notas|Pregunta 1|rgb(255, 245, 209)|3|true|0', r.last);
    ok('work: kept by the browser and in the file, but neither in the link, nor in the QR code, nor in the text for an AI; an undo of the diagram leaves it', r.kept.join() === 'Devoir 2,Ana y Luis,true,true,true,true,true,true,false' && r.undo.join() === 'true,Devoir 2', [r.kept, r.undo]);
    ok('work: a text from a file keeps titles, paragraphs, lists, boxes and equations, and nothing else', r.sane === '<h2>A</h2><p>b c <span class="pp-eq c" data-tex="x&lt;1"></span></p><div class="pp-bx" data-c="az"><p>d</p><p>e</p></div><ul><li>f</li></ul>', r.sane);
    // one diagram: the answers are its last numbered section; a phone shows the editor full screen
    const one = await ev(async () => { const A = BQ.app, H = document.getElementById('report'); await BQ.report.fonts(); const P = BQ.report.build({ ans: A.S.model.paper.html }); const h = [...H.querySelectorAll('h2')].pop(); const o = [h.textContent.replace(/^\d+/, ''), /^\d+/.test(h.textContent), !!P[P.length - 1].querySelector('.pp-bx'), H.querySelectorAll('.rp-name').length]; H.innerHTML = ''; H.className = ''; return o; });
    ok('work, PDF of one diagram: the answers are its last numbered section', one.join('|') === 'Notas|true|true|0', one);
    await pg.setViewportSize({ width: 390, height: 780 }); await ev(() => { BQ.app.closeModal(); BQ.paper.edit(); }); await pg.waitForTimeout(250);
    const ph = await ev(() => { const b = document.querySelector('#mbox').getBoundingClientRect(), d = document.querySelector('#ppDoc'); return [Math.round(b.width), Math.round(b.height), document.documentElement.scrollWidth <= 390, d.querySelectorAll('.katex').length, [...document.querySelectorAll('.pp-bar > .hbtn, .pp-bar > .btn, .pp-bar .pp-seg .hbtn')].every((e) => { const q = e.getBoundingClientRect(); return q.right <= 390.5 && q.height >= 36; })]; });
    ok('work, phone: the editor takes the whole screen, its buttons fit and the text is there again', ph.join() === '390,780,true,3,true', ph);
    // pictures (picked, pasted; place and width; in the PDF) and the language of the spelling
    const pic = await ev(async () => {
      const A = BQ.app, d = document.querySelector('#ppDoc'), o = {}, wait = (f) => new Promise((ok) => { let n = 0; const q = () => (f() || ++n > 80 ? ok() : setTimeout(q, 50)); q(); });
      const c = document.createElement('canvas'); c.width = 2800; c.height = 1000; c.getContext('2d').fillRect(0, 0, 900, 500);
      const file = await new Promise((ok) => c.toBlob((b) => ok(new File([b], 'foto.png', { type: 'image/png' })), 'image/png'));
      const dt = new DataTransfer(); dt.items.add(file);
      d.focus(); d.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      await wait(() => d.querySelector('img.pp-img.sel'));
      const g = d.querySelector('img.pp-img'), bar = document.querySelector('#ppImb').getBoundingClientRect();
      o.in = [g.naturalWidth, g.dataset.a, !document.querySelector('#ppImb').hidden, bar.left >= 0 && bar.right <= 390];
      document.querySelector('[data-ppa=r]').click(); const w = document.querySelector('#ppImw'); w.value = 40; w.dispatchEvent(new Event('input', { bubbles: true }));
      const q = g.getBoundingClientRect(), dq = d.getBoundingClientRect(), cs = getComputedStyle(d);
      o.set = [g.dataset.w, g.dataset.a, Math.abs(q.width / (dq.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) - 0.4) < 0.02, Math.abs(dq.right - parseFloat(cs.paddingRight) - q.right) < 1.5];
      o.sp0 = [d.dataset.sp, d.lang, document.querySelector('#ppSpl').textContent];
      document.querySelector('#ppSp').click(); o.menu = !document.querySelector('#ppSpm').hidden; document.querySelector('[data-ppsp=fr]').click();
      o.sp1 = [d.dataset.sp, d.lang, A.S.model.paper.spell, document.querySelector('#ppSpm').hidden];
      document.querySelector('#ppSp').click(); document.querySelector('[data-ppsp=off]').click(); o.sp2 = [d.dataset.sp, A.S.model.paper.spell]; document.querySelector('#ppSp').click(); document.querySelector('[data-ppsp=fr]').click();
      document.querySelector('#ppDone').click(); await new Promise((r2) => setTimeout(r2, 450));
      const st = JSON.parse(localStorage.getItem('bq.tabs')).tabs[A.tabIdx].paper;
      o.kept = [(st.html.match(/<img class="pp-img" data-w="40" data-a="r" style="width:40%" alt="" src="data:image\/(png|jpeg);base64,/g) || []).length, st.spell, /imágenes$/.test(document.querySelector('#ppSum').textContent)];
      await BQ.report.fonts(); const H = document.getElementById('report'), P = BQ.report.build({ ans: A.S.model.paper.html }); H.className = 'rp-render';
      const im = H.querySelector('.rp-ans .pp-img'); if (im) await im.decode().catch(() => {});
      o.pdf = im ? [Math.abs(im.getBoundingClientRect().width / im.parentNode.getBoundingClientRect().width - 0.4) < 0.02, P.filter((p2) => { const B = p2.querySelector('.rp-body'); return B.scrollHeight > B.clientHeight + 1; }).length] : null;
      H.innerHTML = ''; H.className = '';
      o.sane = BQ.paper.sane('<p>a<img class="pp-img" data-w="500" data-a="x" src="data:image/png;base64,AAAA" onerror="bad()"></p><img src="https://x.org/a.png"><img src="data:image/svg+xml;base64,AAAA"><img src="data:text/html;base64,AAAA">');
      A.S.model.paper.html = A.S.model.paper.html.replace(/<img[^>]*>/g, ''); A.store();
      return o;
    });
    ok('work, picture: pasted, it is made smaller (1400 px at most), put centred, and its bar opens within the screen', pic.in.join() === '1400,c,true,true', pic.in);
    ok('work, picture: put on the right at 40 % of the line; kept so by the browser and counted in the window', pic.set.join() === '40,r,true,true' && pic.kept.join() === '1,fr,true', [pic.set, pic.kept]);
    ok('work, picture: in the PDF at the same width, and no page overflows', pic.pdf && pic.pdf.join() === 'true,0', pic.pdf);
    ok('work, picture: from a file, only a bitmap held in the text itself is kept, without its script', pic.sane === '<p>a</p><img class="pp-img" data-w="100" data-a="c" style="width:100%" alt="" src="data:image/png;base64,AAAA">', pic.sane);
    ok('work, spelling: checked in the language of the app at first; the button chooses another language or turns it off, and it is kept', pic.sp0.join() === 'es,es,ES' && pic.menu && pic.sp1.join() === 'fr,fr,fr,true' && pic.sp2.join() === 'off,off', [pic.sp0, pic.sp1, pic.sp2]);
    // our own spelling checker: marks by language, corrections, « this word is right »
    const marked = () => ev(() => [...CSS.highlights.get('bq-spell')].map((r) => r.toString()).join());
    await ev(() => { const A = BQ.app; A.S.model.paper.spell = 'es'; A.S.model.paper.html = '<p>La masa se detiene con un herror y una palabrra, con x2 y PID.</p><p>The spring stops.</p><p><span class="pp-eq" data-tex="zzqq"></span></p>'; BQ.paper.edit(); });
    await pg.waitForFunction(() => BQ.spell.ready('es'), null, { timeout: 20000 }); await pg.waitForTimeout(200);
    const sp = { es: await marked() };
    const at = await ev(() => { const q = [...CSS.highlights.get('bq-spell')][0].getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    await pg.mouse.click(at[0], at[1]); await pg.waitForTimeout(150);
    sp.list = await ev(() => { const w = document.querySelector('#ppSpw'), q = w.getBoundingClientRect(); return [!w.hidden, [...w.querySelectorAll('[data-ppfix]')].map((b) => b.dataset.ppfix).includes('error'), q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight]; });
    await pg.click('#ppSpw [data-ppfix="error"]'); await pg.waitForTimeout(500);
    sp.fixed = [await marked(), await ev(() => /un error y/.test(BQ.app.S.model.paper.html) && !/herror/.test(BQ.app.S.model.paper.html))];
    const at2 = await ev(() => { const q = [...CSS.highlights.get('bq-spell')][0].getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    await pg.mouse.click(at2[0], at2[1]); await pg.waitForTimeout(150); await pg.click('#ppSpw [data-ppw=add]'); await pg.waitForTimeout(150);
    sp.learnt = [await marked(), await ev(() => localStorage.getItem('bq.spell.ok'))];
    const at3 = await ev(() => { const q = [...CSS.highlights.get('bq-spell')][0].getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
    await pg.mouse.click(at3[0], at3[1]); await pg.waitForTimeout(150); await pg.click('#ppSpw [data-ppw=ign]'); await pg.waitForTimeout(150);
    sp.ign = [await marked(), await ev(() => localStorage.getItem('bq.spell.ok'))];
    await pg.click('#ppSp'); await pg.click('[data-ppsp=en]'); await pg.waitForFunction(() => BQ.spell.ready('en'), null, { timeout: 20000 }); await pg.waitForTimeout(200);
    sp.en = await marked();
    await pg.click('#ppSp'); await pg.click('[data-ppsp=off]'); await pg.waitForTimeout(100); sp.off = await marked();
    await ev(() => { localStorage.removeItem('bq.spell.ok'); document.querySelector('#ppDone').click(); BQ.app.S.model.paper.html = ''; BQ.app.S.model.paper.spell = ''; BQ.app.store(); });
    // undo and redo in the notes: buttons and shortcuts, with equations and boxes; the diagram behind is not touched
    const nb0 = await ev(() => { const A = BQ.app; A.S.model.paper.spell = 'off'; A.S.model.paper.html = '<p>Hola</p>'; BQ.paper.edit(); return JSON.stringify(A.S.model.blocks).length; });
    const dh = () => ev(() => BQ.paper.sane(document.querySelector('#ppDoc').innerHTML)), un = { b: await ev(() => [document.querySelector('[data-ppc=undo]').disabled, document.querySelector('[data-ppc=redo]').disabled].join()) };
    await pg.click('#ppDoc p'); await pg.keyboard.press('End'); await pg.keyboard.type(' mundo'); await pg.waitForTimeout(600); await pg.keyboard.type(' $x^2$ '); await pg.waitForTimeout(700);
    un.free = await ev(() => [...document.querySelectorAll('.pp-bar > button, .pp-bar > .pp-seg > button')].filter((x) => { const q = x.getBoundingClientRect(); return !x.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); }).map((x) => x.id || x.dataset.ppc || x.textContent).join());
    un.typed = await dh(); await pg.keyboard.press('Control+z'); un.z1 = await dh(); await pg.keyboard.press('Control+z'); un.z2 = await dh();
    await pg.keyboard.press('Control+y'); un.y1 = await dh(); await pg.keyboard.press('Control+Shift+z'); un.y2 = await dh();
    await pg.click('[data-ppc=undo]'); await pg.click('[data-ppc=undo]'); un.b2 = await dh(); await pg.click('[data-ppc=redo]'); un.b3 = await dh();
    await pg.keyboard.type('!'); await pg.waitForTimeout(600); un.after = [await dh(), await ev(() => document.querySelector('[data-ppc=redo]').disabled)];
    un.kept = await ev(async () => { await new Promise((r2) => setTimeout(r2, 450)); return BQ.app.S.model.paper.html; });
    un.blocks = (await ev(() => JSON.stringify(BQ.app.S.model.blocks).length)) === nb0;
    await ev(() => { document.querySelector('#ppDone').click(); BQ.app.S.model.paper.html = ''; BQ.app.S.model.paper.spell = ''; BQ.app.store(); });
    ok('work, undo: Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) go back and forth over the text typed and an equation', /mundo/.test(un.typed) && /data-tex="x\^2"/.test(un.typed) && /mundo/.test(un.z1) && !/data-tex/.test(un.z1) && un.z2 === '<p>Hola</p>' && un.y1 === un.z1 && un.y2 === un.typed, un);
    ok('work, undo: the two buttons do the same, are greyed when there is nothing to do, and typing after an undo drops the redo', un.b === 'true,true' && un.b2 === '<p>Hola</p>' && un.b3 === un.z1 && /mundo!/.test(un.after[0]) && un.after[1] === true && un.kept === un.after[0], un);
    ok('work, undo: the diagram behind the notes is not touched', un.blocks, un.blocks);
    ok('work, notes on a phone: no button of the bar is covered by another one', un.free === '', un.free);
    ok('work, spelling: the words unknown in the language chosen are underlined (not names like x2, PID, nor equations)', sp.es === 'herror,palabrra,The,spring,stops', sp.es);
    ok('work, spelling: a tap on an underlined word lists corrections within the screen; the one chosen replaces the word and is kept', sp.list.join() === 'true,true,true' && sp.fixed.join() === 'palabrra,The,spring,stops,true', [sp.list, sp.fixed]);
    ok('work, spelling: « add to dictionary » is remembered, « ignore » is not kept; another language marks other words; « do not check » marks none', sp.learnt.join() === 'The,spring,stops,["palabrra"]' && sp.ign.join() === 'spring,stops,["palabrra"]' && /^masa,se,detiene/.test(sp.en) && !/spring/.test(sp.en) && sp.off === '', [sp.learnt, sp.ign, sp.en, sp.off]);
    await ev(() => BQ.app.closeModal()); await pg.setViewportSize({ width: 1280, height: 800 });
    // the Stop block: the run ends when its input passes the limit, and the app says so
    const stp = await ev(async () => {
      const A = BQ.app; A.newTab(BQ.examples.list().find((e) => e.id === 'msd').build()); await new Promise((r2) => setTimeout(r2, 500));
      const m = A.S.model, xb = m.blocks.find((b) => b.name === 'x'), full = A.run.res.t.length, s = A.addBlock('stop', { s: '0.2' }, xb.x + 60, xb.y + 250);
      A.edit('t', () => { m.wires.push({ from: [xb.id, 0], to: [s.id, 0], pts: [] }); }); await new Promise((r2) => setTimeout(r2, 700));
      const R = A.run.res, o = { pal: !!document.querySelector('[data-pal="stop"], [data-type="stop"]') || BQ.blocks.PALETTE.ops.some((q) => q[0] === 'stop'), t: R.stopped && R.stopped.t, n: [R.t.length < full / 3, !R.error, A.run.errors.length], stat: document.querySelector('#stat').textContent };
      o.red = [document.querySelector(`.blk[data-b="${s.id}"]`).classList.contains('halt'), document.querySelectorAll('.blk.halt').length]; s.p.s = '5'; A.edit('t', () => {}); await new Promise((r2) => setTimeout(r2, 700)); o.red.push(document.querySelectorAll('.blk.halt').length, !A.run.res.stopped); s.p.s = '0.2'; A.edit('t', () => {}); await new Promise((r2) => setTimeout(r2, 700));
      A.select({ b: s.id }, { open: true }); await new Promise((r2) => setTimeout(r2, 200)); o.seg = [...document.querySelectorAll('#panel [data-bpo]')].map((x) => x.textContent).join('|');
      A.closeTab ? 0 : 0; return o;
    });
    // a step too long for a signal: the run goes to its end, and the app says that its result may be wrong
    const coarse = await ev(async () => {
      const A = BQ.app, nap = () => new Promise((r2) => setTimeout(r2, 700)), k0 = A.tabIdx, stat = () => { const e = document.querySelector('#stat'); return e.className.trim() + '|' + e.textContent.trim(); };
      A.newTab(); await nap(); const s = A.addBlock('src', { kind: 'formule', fx: 'exp(-(sin(2*pi*100*t+0.1)/0.01)^2)' }, 0, 0), i = A.addBlock('integ', {}, 200, 0); s.name = 'p_1';
      A.edit('t', () => { const m = A.S.model; m.wires.push({ id: 'zc', from: [s.id, 0], to: [i.id, 0], pts: [] }); m.sim.tEnd = '1'; m.sim.method = 'rk4'; m.sim.h = '0.001'; }); await nap();
      const o = { stat: stat(), ai: A.aiSays().join() }; A.S.tab = 'sim'; A.refresh(); await nap(); o.row = [...document.querySelectorAll('#panel .errrow')].map((e) => e.className + '|' + e.textContent).join('/');
      document.querySelector('#stat').click(); await nap(); o.sel = A.S.sel.some((q) => q.b === s.id);
      A.edit('t', () => { A.S.model.sim.method = 'auto'; }); await nap(); o.auto = stat() + '|' + A.run.res.warnings.length;
      A.closeTab(A.tabIdx); document.querySelector('#tabCloseOk').click(); await nap(); A.switchTab(k0); await nap(); return o;
    });
    ok('a step too long for a signal: an orange notice that names it, and a line in Simulation; none with the automatic method', /^stat warn\|.*p₁/.test(coarse.stat) && /^errrow warn\|⚠ .*p₁/.test(coarse.row) && /warning: The time step is too long/.test(coarse.ai) && coarse.sel && /^stat\|.*\|0$/.test(coarse.auto), coarse);
    // resets that pile up: a notice and not an error; the option of the integrator lets the run go to its end
    const pile = await ev(async () => {
      const A = BQ.app, W = (a, i, b, j) => ({ id: 'z' + a.id + b.id + j, from: [a.id, i], to: [b.id, j], pts: [] }), k0 = A.tabIdx, nap = () => new Promise((r2) => setTimeout(r2, 700));
      A.newTab(); await nap(); const g = A.addBlock('src', { kind: 'constante', C: '-9.81' }, 0, 0), v = A.addBlock('integ', { reset: true, rv: '-0.8*x' }, 160, 0), p = A.addBlock('integ', { x0: '0.5' }, 320, 0), c = A.addBlock('ifelse', { c1: 'u<=0', y1: '1', els: '0' }, 320, 160);
      v.name = 'v_y'; p.name = 'p_y'; A.edit('t', () => { A.S.model.wires.push(W(g, 0, v, 0), W(v, 0, p, 0), W(p, 0, c, 0), W(c, 0, v, 1)); }); await nap();
      const st = document.querySelector('#stat'), o = { stat: st.textContent, cls: st.className.trim(), red: document.querySelectorAll('.blk.err, .blk.halt').length, err: A.run.errors.length + (A.run.res.error ? 1 : 0) };
      st.click(); await nap(); o.sel = A.selBlock() === v; document.querySelector('[data-bpc="rest"]').click(); await nap();
      o.eps = (document.querySelector('[data-k="bp-reps"]') || {}).value; o.end = [!A.run.res.stopped, A.run.res.t[A.run.res.t.length - 1] === +A.S.model.sim.tEnd, st.className.trim()].join();
      A.closeTab(A.tabIdx); document.querySelector('#tabCloseOk').click(); await nap(); A.switchTab(k0); await nap();
      return o;
    });
    ok('resets that pile up: an orange notice with the name of the signal, nothing red; a click leads to the integrator', /vy/.test(pile.stat) && pile.cls === 'stat warn' && pile.red === 0 && pile.err === 0 && pile.sel, pile);
    ok('resets that pile up: with the option, the tolerance is shown and the run reaches its end', pile.eps === '1e-3' && pile.end === 'true,true,stat', pile);
    // full screen: Escape cancels what is being placed and the page stays full screen; where the browser leaves anyway, the next click comes back; a print leaves first
    {
      const fst = () => ev(() => [!!document.fullscreenElement, !!(BQ.app.S.place || BQ.app.S.connect)].join());
      const placing = () => ev(() => { BQ.app.S.place = { type: 'gain', preset: {}, rot: 0, flip: false }; BQ.app.refresh(); document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });
      // F, out of a field: in and out of full screen, with a block selected too, which it does not flip (Franco, 1/1/2027)
      {
        const press = async (key) => { await pg.keyboard.press(key); await pg.waitForTimeout(400); return ev(() => !!document.fullscreenElement); };
        await ev(() => { document.activeElement.blur(); BQ.app.closeModal(); BQ.app.select({ b: BQ.app.S.model.blocks[0].id }, { open: true }); }); await pg.waitForTimeout(300);
        const flip = () => ev(() => !!BQ.app.S.model.blocks[0].flip), f0 = await flip(), r = [await press('f'), await press('f')], f1 = await flip();
        await pg.click('#panel [data-bname]'); r.push(await press('f')); await ev(() => document.activeElement.blur()); await pg.waitForTimeout(200); await ev(() => BQ.app.undo());
        ok('keys: F enters full screen and leaves it, flips nothing, and is a letter in a field', r.join() === 'true,false,false' && f0 === f1, [r, f0, f1]);
      }
      await pg.click('#fsBtn'); await pg.waitForTimeout(400); const f = [await fst()];
      if (f[0] === 'true,false') {
        await placing(); await pg.waitForTimeout(100); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); f.push(await fst());
        await placing(); await pg.waitForTimeout(100); await ev(() => document.exitFullscreen()); await pg.waitForTimeout(400); f.push(await fst());
        await pg.mouse.click(700, 420); await pg.waitForTimeout(500); f.push(await fst());
        f.push(await ev(async () => { const pr = window.print; let at = null; window.print = () => { at = !!document.fullscreenElement; }; BQ.app.action('report'); await new Promise((r2) => setTimeout(r2, 600)); document.querySelector('#ppMake').click(); for (let i = 0; i < 80 && at === null; i++) await new Promise((r2) => setTimeout(r2, 100)); window.print = pr; BQ.report.clear(); return String(at); }));
        ok('full screen: Escape cancels the block being placed and stays; left by the browser, the next click comes back; the report is printed out of full screen', f.join('|') === 'true,false|true,false|false,false|true,false|false', f);
        await ev(() => { BQ.app.closeModal(); return document.fullscreenElement ? document.exitFullscreen() : null; });
      } else ok('full screen: not available in this browser — skipped', true);
    }
    // « Plot » on a wire: a signal already drawn stays (the button used to take it away), another one is added, hidden plots come back
    const tw = await ev(async () => {
      const A = BQ.app, m = A.S.model, keys = () => BQ.plots.sigList().map((q) => q.name).join(), wait2 = () => new Promise((r2) => setTimeout(r2, 250));
      const xb = m.blocks.find((b) => b.name === 'x'), ab = m.blocks.find((b) => b.name === 'a'), wx = m.wires.find((w) => w.from[0] === xb.id), wa = m.wires.find((w) => w.from[0] === ab.id), o = [keys()];
      const press = async (w) => { A.select({ w: w.id }, { open: false, keepTab: true }); await wait2(); document.querySelector('#ctxbar [data-ctx=plot], [data-ctx=plot]').click(); await wait2(); };
      await press(wx); o.push(keys()); A.setDock('off'); await wait2(); await press(wx); o.push(keys(), A.S.lay.dock !== 'off'); await press(wa); o.push(keys()); await press(wa); o.push(keys());
      return o;
    });
    // Unit of a signal in the plots: x [m] shown in cm (curve, axis, chip, cursors), the diagram keeps metres; a unit of another quantity is refused; undo brings m back
    const pu = await ev(async () => {
      const A = BQ.app, wait2 = () => new Promise((r2) => setTimeout(r2, 350)), q = () => BQ.plots.sigList().find((s) => s.name === 'x'), o = {};
      const top = () => { const res = A.view(A.run.res, true), s = q(); return Math.max(...res.Y[s.idx]); };
      const raw = () => { const res = A.view(A.run.res), s = q(); return Math.max(...res.Y[s.idx]); };
      const chip = () => [...document.querySelectorAll('.chip')].map((c) => c.textContent.replace('✕', '').trim()).find((x) => /^x /.test(x));
      const axis = () => [...document.querySelectorAll('.js-plotly-plot')].map((g) => g.layout && g.layout.yaxis && g.layout.yaxis.title && g.layout.yaxis.title.text).filter(Boolean).join('|');
      o.m = top(); o.chip0 = chip();
      document.querySelector('[data-punit="' + q().key + '"]').click(); await wait2();
      o.menu = !document.querySelector('#menu').hidden && [...document.querySelectorAll('#menu [data-pu]')].map((b) => b.dataset.pu).join();
      const inp = document.querySelector('#puIn'); inp.value = 'kg'; document.querySelector('#puOk').click(); await wait2();
      o.bad = document.querySelector('#puErr').textContent; o.badOpen = !document.querySelector('#menu').hidden; o.chipBad = chip();
      document.querySelector('#menu [data-pu=cm]').click(); await wait2();
      o.cm = top(); o.raw = raw(); o.chip1 = chip(); o.axis = axis(); o.closed = document.querySelector('#menu').hidden; o.unit = q().unit; o.saved = JSON.stringify(A.S.model.plots[0].du);
      o.ratio = [A.unitRatio('m3/h', 'L/min').k, A.unitRatio('°C', 'K'), A.unitRatio('m', 's')];
      BQ.plots.setUnit(q().key, ''); await wait2(); o.back = [chip(), top(), A.S.model.plots[0].du === undefined];
      return o;
    });
    ok('unit in the plots: x [m] drawn in cm (×100), chip and axis say cm, the diagram keeps metres; kg is refused with a sentence; m³/h → L/min is ×16.667; °C ↔ K is not offered',
      Math.abs(pu.cm / pu.m - 100) < 1e-9 && Math.abs(pu.raw - pu.m) < 1e-12 && pu.chip0 === 'x [m]' && pu.chip1 === 'x [cm]' && /x \[cm\]/.test(pu.axis) && /mm,cm,km/.test(pu.menu) && /kg/.test(pu.bad) && pu.badOpen && pu.chipBad === 'x [m]' && pu.closed && pu.saved === JSON.stringify({ [Object.keys(JSON.parse(pu.saved))[0]]: 'cm' }) && Math.abs(pu.ratio[0] - 1000 / 60) < 1e-9 && pu.ratio[1] === null && pu.ratio[2] === null && pu.back[0] === 'x [m]' && Math.abs(pu.back[1] - pu.m) < 1e-12 && pu.back[2], pu);
    ok('plot on a wire: x, already drawn, stays; with the plots hidden they come back; a is added once and stays', tw.join('|') === 'x,v|x,v|x,v|true|x,v,a|x,v,a', tw);
    ok('stop block: mass-spring stops when x passes 0.2 m (t ≈ 1.348 s); the pill says it and the panel names the signal', Math.abs(stp.t - 1.348) < 0.002 && stp.n.join() === 'true,true,0' && /Detenida en t = 1,348 s/.test(stp.stat) && /Detener si x > límite\|Detener si x < límite/.test(stp.seg) && stp.pal, stp);
    ok('stop block: the one that ended the run is drawn in red, and only while it does', stp.red.join() === 'true,1,0,true', stp.red);
  }
  }
  if (part(4)) {   // ======== part 4 of 9
  // ---- phone and tablet: two fingers never zoom the page itself (js/nozoom.js), they still zoom the diagram
  for (const [dev, vw, vh] of [['phone', 393, 800], ['tablet', 820, 1180]]) {
    const cz = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), pz = await cz.newPage(), cdz = await cz.newCDPSession(pz);
    await pz.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pz.goto(URL + '?ex=msd'); await pz.waitForTimeout(1000);
    // raw touch points: Chrome's compositor turns them into a real page zoom when nothing forbids it
    const pinch = async (x, y, from, to) => { const pts = (d) => [{ x: x - d, y, id: 0 }, { x: x + d, y, id: 1 }], n = 12; await cdz.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(from) }); for (let i = 1; i <= n; i++) { await cdz.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(from + (to - from) * i / n) }); await pz.waitForTimeout(16); } await cdz.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await pz.waitForTimeout(350); };
    const mid = (sel) => pz.evaluate((sel) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }, sel);
    const scale = () => pz.evaluate(() => visualViewport.scale);
    for (const [name, sel, tab] of [['the header', '.brand', null], ['the families of the palette', '#palFam', null], ['the panel', '#pbody', 'params'], ['a window', '#mbox', 'help']]) {
      if (tab) { await pz.evaluate((tab) => { const A = BQ.app; A.S.tab = tab === 'help' ? 'sim' : tab; A.S.sheet = 'half'; A.refresh(); if (tab === 'help') document.querySelector('#pbody [data-simhelp], #pbody .qm').click(); }, tab); await pz.waitForTimeout(400); }
      const at = await mid(sel); await pinch(at[0], at[1], 14, 90);
      const sc = await scale(); ok(dev + ': two fingers spread on ' + name + ' do not zoom the page', sc === 1, sc);
      if (tab === 'help') { await pz.keyboard.press('Escape'); await pz.waitForTimeout(200); }
    }
    await pz.evaluate(() => { BQ.app.S.sheet = 'min'; BQ.app.refresh(); }); await pz.waitForTimeout(300);
    { const v0 = await pz.evaluate(() => JSON.stringify(BQ.editor.view())), at = await mid('#cv'); await pinch(at[0], at[1], 14, 90);
      const r = await pz.evaluate(() => ({ s: visualViewport.scale, v: JSON.stringify(BQ.editor.view()) })); ok(dev + ': on the diagram they zoom the diagram, not the page', r.s === 1 && r.v !== v0, r); }
    { const v = await pz.evaluate(() => { const ta = getComputedStyle(document.documentElement).touchAction, ev = (type, o) => { const e = new Event(type, { bubbles: true, cancelable: true }); Object.assign(e, o || {}); document.querySelector('#palFam').dispatchEvent(e); return e.defaultPrevented; }; const two = ev('touchmove', { touches: [{}, {}] }), one = ev('touchmove', { touches: [{}] }), gs = ev('gesturestart'), gc = ev('gesturechange'); return (ta === 'pan-x pan-y' && two && !one && gs && gc) || [ta, two, one, gs, gc]; });
      ok(dev + ': the three guards are in place (style, Safari gesture events, two-finger move); one finger is left alone', v === true, v); }
    await cz.close();
  }
  // ---- phone: a tap on a block selects it and leaves the panel as it is; « Réglages » or a double tap opens it
  {
    const cz = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await cz.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message)); await p.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await p.goto(URL + '?ex=msd'); await p.waitForTimeout(1000);
    const st = () => p.evaluate(() => ({ sheet: BQ.app.S.sheet, tab: BQ.app.S.tab, sel: BQ.app.S.sel.map((x) => (x.b ? BQ.app.block(x.b).name || BQ.app.block(x.b).type : 'wire')).join(), set: !!document.querySelector('#ctx [data-ctx=set]') }));
    const pos = (nm) => p.evaluate((nm) => { const b = BQ.app.S.model.blocks.find((x) => x.name === nm || (x.type === 'gain' && x.p.k === nm)), g = BQ.draw.geom(b), v = BQ.editor.view(), r = document.getElementById('diag').getBoundingClientRect(); return [r.left + v.x + (g.x + g.w / 2) * v.k, r.top + v.y + (g.y + g.h / 2) * v.k]; }, nm);
    const tap = async (nm) => { await p.touchscreen.tap(...await pos(nm)); await p.waitForTimeout(550); };
    await p.tap('#sheetCtl [data-act=sheetdown]'); await p.waitForTimeout(300);
    await tap('x'); let a = await st(); await tap('v'); let b = await st();
    ok('phone: with the panel put away, a tap on a block selects it and the panel does not come up', a.sheet === 'min' && a.sel === 'x' && a.set === true && b.sheet === 'min' && b.sel === 'v', [a, b]);
    const fit = await p.evaluate(() => { const c = document.getElementById('ctx'), r = c.getBoundingClientRect(); return c.scrollWidth <= c.clientWidth && r.left >= 0 && r.right <= innerWidth && [...c.querySelectorAll('button')].every((q) => q.getAttribute('title')); });
    ok('phone: the whole bar of the block is in view, each sign with its name', fit === true, fit);
    // the block k, low in the diagram: still in view once the panel has come up
    await p.evaluate(() => { const v = BQ.editor.view(), r = document.getElementById('diag').getBoundingClientRect(), b = BQ.app.S.model.blocks.find((x) => x.type === 'gain' && x.p.k === 'k'), g = BQ.draw.geom(b); BQ.editor.view({ k: 1, x: r.width / 2 - g.x - g.w / 2, y: r.height - 130 - g.y }); }); await p.waitForTimeout(150);
    await tap('k'); await p.tap('#ctx [data-ctx=set]'); await p.waitForTimeout(400); a = await st();
    const vis = await p.evaluate(() => { const g = document.querySelector('.blk[data-b="' + BQ.app.S.sel[0].b + '"]').getBoundingClientRect(), d = document.getElementById('diag').getBoundingClientRect(), c = document.getElementById('ctx').getBoundingClientRect(); return g.top >= d.top && g.bottom <= c.top + 1; });
    ok('phone: « Réglages » opens the settings of the block, which stays in view above the bar', a.sheet === 'half' && a.tab === 'bloc' && a.set === false && vis === true, [a, vis]);
    await p.tap('#tabs [data-tab=plots]'); await p.waitForTimeout(400); await p.evaluate(() => BQ.editor.fit()); await p.waitForTimeout(150); await tap('x'); a = await st();
    ok('phone: with the plots open, a tap on a block keeps the plots', a.tab === 'plots' && a.sheet === 'half' && a.sel === 'x' && a.set === true, a);
    await p.tap('#sheetCtl [data-act=sheetdown]'); await p.waitForTimeout(300); { const q = await pos('v'); await p.touchscreen.tap(...q); await p.waitForTimeout(80); await p.touchscreen.tap(...q); await p.waitForTimeout(400); } a = await st();
    ok('phone: a double tap opens the settings too', a.sheet === 'half' && a.tab === 'bloc' && a.sel === 'v' && errs.length === 0, [a, errs]);
    // the bar of the plots: one line for the view, the cursors and the animation, in the three languages
    {
      const bad = [], was = await p.evaluate(() => [BQ.app.S.tab, BQ.lang]);
      for (const font of ['', 'DejaVu Sans, Verdana']) for (const w of [430, 393, 390, 375, 360, 320]) { if (font && w === 430) await p.addStyleTag({ content: `.pbar *{font-family:${font} !important}` }); await p.setViewportSize({ width: w, height: 700 }); for (const l of ['fr', 'en', 'es']) { await p.evaluate((l) => { document.querySelector('[data-lang=' + l + ']').click(); BQ.app.S.tab = 'plots'; BQ.app.refresh(); BQ.plots.resize(); }, l); await p.waitForTimeout(150);
        const r = await p.evaluate(() => { const R = ['#pTabs', '#curBtn', '.animck'].map((q) => document.querySelector(q).getBoundingClientRect()), mid = (e) => e.top + e.height / 2; return { line: R.every((e) => e.width > 0 && Math.abs(mid(e) - mid(R[0])) < 4), apart: R[0].right <= R[1].left && R[1].right <= R[2].left, room: Math.round(innerWidth - R[2].right) }; });
        if (!r.line || !r.apart || r.room < 5) bad.push([font, w, l, r]); } }
      ok('phone: « Animation » is on the line of « Temps / Plan de phase » and « Curseurs », from 320 to 430 px, with a wider font too', !bad.length, bad);
      await p.setViewportSize({ width: 390, height: 700 }); await p.evaluate(([tab, l]) => { document.querySelector('[data-lang=' + l + ']').click(); BQ.app.S.tab = tab; BQ.app.refresh(); }, was); await p.waitForTimeout(200);
    }
    // the heights of the sheet: the last one takes the whole screen, over the header
    {
      const g = () => p.evaluate(() => { const r = document.getElementById('panel').getBoundingClientRect(), h = document.querySelector('.hdr'), [dn, up] = document.querySelectorAll('#sheetCtl button'), q = dn.getBoundingClientRect(); return { s: BQ.app.S.sheet, top: r.top, bottom: r.bottom, vh: innerHeight, hdr: getComputedStyle(h).visibility, dn: dn.disabled, up: up.disabled, seen: dn.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)) }; });
      const press = async (w) => { await p.tap('#sheetCtl [data-act=sheet' + w + ']'); await p.waitForTimeout(300); return g(); };
      const cdp = await cz.newCDPSession(p), T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const drag = async (y1) => { const r = await p.evaluate(() => { const q = document.getElementById('grab').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await T('touchStart', r[0], r[1]); for (let k = 1; k <= 10; k++) { await T('touchMove', r[0], r[1] + (y1 - r[1]) * k / 10); await p.waitForTimeout(20); } await T('touchEnd'); await p.waitForTimeout(300); return g(); };
      await p.evaluate(() => { BQ.app.S.sheet = 'half'; BQ.app.refresh(); }); await p.waitForTimeout(200);
      const h0 = await g(), x = await press('up');
      ok('phone: from half, the arrow goes to the top of the screen, the header put away', h0.hdr === 'visible' && !h0.up && x.s === 'full' && x.top === 0 && x.bottom === x.vh && x.hdr === 'hidden' && x.up && !x.dn && x.seen, [h0, x]);
      const d = await press('down'); ok('phone: and back down to half, the header is there again', d.s === 'half' && d.top === h0.top && d.hdr === 'visible', d);
      const w = await drag(690), u = await drag(4);
      ok('phone: one long drag of the bar goes to the bottom, one to the top', w.s === 'min' && u.s === 'full', [w, u]);
      await p.tap('#grab'); await p.waitForTimeout(300); const z = await g(), k = await drag(z.top - 20);
      ok('phone: a tap on the bar brings the header back, and a short drag goes one height up', z.s === 'half' && z.hdr === 'visible' && k.s === 'full' && errs.length === 0, [z, k, errs]);
    }
    await cz.close();
  }
  // ---- the examples by topic
  await pg.goto(URL); await wait(800);
  await ev(() => { localStorage.removeItem('bq.exTopic'); BQ.app.action('examples'); }); await wait(200);
  {
    const st = () => ev(() => ({ topics: document.querySelectorAll('#mbox [data-ext]').length, on: document.querySelector('#mbox [data-ext].on').dataset.ext, cards: [...document.querySelectorAll('#mbox .excard')].map((c) => BQ.examples.list()[+c.dataset.example].id).join() }));
    const a = await st(); await pg.click('#mbox [data-ext=fluid]'); await wait(150); const b = await st();
    ok('the examples are shown by topic: eight topics, the first one open', a.topics === 8 && a.on === 'meca' && a.cards === 'msd,ressort,pendule,frottement,deuxblocs,deuxmasses,choc,chocmur', a);
    ok('a topic chosen shows its own examples', b.on === 'fluid' && b.cards === 'communicants,reservoir,niveau,cascade', b);
    await pg.click('#mbox .excard:nth-child(2)'); await wait(700);
    const v = await ev(() => ({ shut: document.getElementById('modal').hidden, name: BQ.app.S.model.name, ok: BQ.app.run.errors.length === 0 && !BQ.app.run.res.error })); ok('an example chosen there opens and runs', v.shut && v.name === 'Réservoir qui se vide' && v.ok, v);
    await ev(() => BQ.app.action('examples')); await wait(150); ok('the window opens again on the topic last used', (await st()).on === 'fluid'); await pg.keyboard.press('Escape'); await wait(150);
  }
  // ---- the pure delay in continuous time
  await pg.goto(URL + '?ex=tempsmort'); await wait(1200);
  { const v = await ev(() => { const A = BQ.app, m = A.S.model, d = m.blocks.find((x) => x.type === 'tdelay'), h = m.blocks.find((x) => x.type === 'tf'), r = A.run.res, sg = A.run.sys.signals, Y = r.Y[sg.find((z) => z.block === d.id).idx], X = r.Y[sg.find((z) => z.block === h.id).idx], k = Math.round(1 / r.dt); if (A.run.errors.length || Math.abs(k * r.dt - 1) > 1e-9) return [A.run.errors, k, r.dt]; let w = 0; for (let i = k; i < Y.length; i++) w = Math.max(w, Math.abs(Y[i] - X[i - k])); return w < 1e-6 || w; }); ok('example « Régulation avec temps mort »: it runs, the measured output is the process output 1 s later', v === true, v); }
  { const v = await ev(() => { const A = BQ.app, d = A.S.model.blocks.find((x) => x.type === 'tdelay'), g = () => document.querySelector('#cv [data-b="' + d.id + '"]'), ui = A.S.model.ui, st = ui.style; ui.style = 'laplace'; A.refresh(); const a = g().textContent.replace(/\s/g, ''); ui.style = 'temporel'; A.refresh(); const b = !!g().querySelector('path.ico') && !g().textContent.trim(); ui.style = st; A.refresh(); return (a.includes('e') && a.includes('−τs') && b) || [a, b]; }); ok('its block shows e^(−τs) in Laplace style and a drawing in the others', v === true, v); }
  await ev(() => { const A = BQ.app, d = A.S.model.blocks.find((x) => x.type === 'tdelay'); A.select({ b: d.id }, { open: true }); A.S.sheet = 'full'; A.refresh(); }); await wait(300);
  { const v = await ev(() => { const p = document.querySelector('#pbody'), k = p.querySelector('.bmath .katex'), tx = k ? k.textContent.replace(/[\s\u200b]/g, '') : ''; return (!!k && tx.includes('y(t)=x(t−τ)') && !!p.querySelector('[data-bp="tau"]') && !!p.querySelector('[data-bp="y0"]')) || tx; }); ok('its editor: the relation typeset, the delay with its unit, the output before t = τ', v === true, v); }
  await ev(() => BQ.app.edit('p', (m) => { m.params = m.params.replace('Kp = 2', 'Kp = 5'); })); await wait(900);
  { const v = await ev(() => { const A = BQ.app, d = A.S.model.blocks.find((x) => x.type === 'tdelay'), r = A.run.res, Y = r.Y[A.run.sys.signals.find((z) => z.block === d.id).idx]; let m = 0; for (const v of Y) m = Math.max(m, Math.abs(v)); return m > 20 || m; }); ok('raising the gain above the limit: the loop oscillates and grows', v === true, v); }
  await ev(() => BQ.app.edit('p', (m) => { m.blocks.find((x) => x.type === 'tdelay').p.tau = '1e-7'; })); await wait(700);
  { const v = await ev(() => { const A = BQ.app, d = A.S.model.blocks.find((x) => x.type === 'tdelay'), e = A.run.errors || []; return (e.length === 1 && e[0].code === 'tdsmall' && !!document.querySelector('.blk.err[data-b="' + d.id + '"]') && /200.000/.test((document.querySelector('#pbody .row.err .e') || {}).textContent || '')) || JSON.stringify(e); }); ok('a delay far too short for the duration: refused with a sentence, the block marked', v === true, v); }
  // ---- algebraic loops: solved when they can be, always shown in orange on request (or at once when not solved)
  await pg.goto(URL + '?ex=contrereaction'); await wait(1200);
  const loopState = () => ev(() => { const A = BQ.app, lb = document.getElementById('loopBtn'), st = document.getElementById('stat'), ws = [...document.querySelectorAll('#lw .wire')]; const src = A.S.model.blocks.find((x) => x.type === 'src');
    return { btn: !lb.hidden, label: lb.textContent, on: lb.classList.contains('on'), pill: st.textContent.trim(), cls: st.className, loopW: ws.filter((w) => w.classList.contains('loop')).length, wires: ws.length, bands: document.querySelectorAll('#lw .wloop').length, loopB: [...document.querySelectorAll('.blk.loop')].map((g) => g.dataset.b).sort().join(), errB: document.querySelectorAll('.blk.err').length, srcMarked: !!document.querySelector('.blk.loop[data-b="' + src.id + '"]'),
      col: ws.filter((w) => w.classList.contains('loop')).map((w) => getComputedStyle(w).stroke)[0] || '', plain: ws.filter((w) => !w.classList.contains('loop')).map((w) => getComputedStyle(w).stroke)[0] || '', arrows: ws.filter((w) => w.classList.contains('loop')).every((w) => w.getAttribute('marker-end') === 'url(#arwl)'), errors: A.run.errors.map((e) => e.code + (e.why ? ':' + e.why : '')).join(), rerr: A.run.res && A.run.res.error ? A.run.res.error.code : '' }; });
  { const v = await ev(() => { const A = BQ.app, m = A.S.model, st = m.blocks.find((x) => x.type === 'sat'), u = m.blocks.find((x) => x.type === 'src'), r = A.run.res, sg = A.run.sys.signals, Y = r.Y[sg.find((z) => z.block === st.id).idx], U = r.Y[sg.find((z) => z.block === u.id).idx]; if (A.run.errors.length || r.error) return [A.run.errors, r.error]; let w = 0; for (let i = 0; i < Y.length; i++) w = Math.max(w, Math.abs(Y[i] - 1000 * U[i] / 101)); return (w < 1e-9 && Y.length > 1000 && A.run.sys.loops.length === 1) || w; });
    ok('example « Amplificateur à contre-réaction »: a loop with no integrator, simulated; the output is A·u/(1 + β·A) at every sample', v === true, v); }
  let ls = await loopState();
  ok('a solved loop: the pill says so, a button beside it offers to show the loop, nothing is orange yet', ls.btn === true && ls.on === false && ls.label === 'Montrer la boucle' && /boucle algébrique résolue/.test(ls.pill) && !/err|warn/.test(ls.cls) && ls.loopW === 0 && ls.bands === 0 && ls.loopB === '' && ls.errB === 0, ls);
  { const v = await ev(() => { const a = document.getElementById('stat').getBoundingClientRect(), b = document.getElementById('loopBtn').getBoundingClientRect(), c = document.getElementById('cv').getBoundingClientRect(); return (b.left >= a.right && Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 3 && b.right <= c.right) || [a.right, b.left, a.top, b.top]; });
    ok('on a wide screen the button stands beside the pill, on the same line', v === true, v); }
  await pg.click('#loopBtn'); await wait(250); ls = await loopState();
  { const ids = await ev(() => BQ.app.S.model.blocks.filter((x) => x.type !== 'src').map((x) => x.id).sort().join());
    ok('« Montrer la boucle »: the four blocks of the loop and its four wires turn orange, with their band and arrow; the source and its wire do not', ls.on === true && ls.label === 'Masquer la boucle' && ls.loopW === 4 && ls.wires === 5 && ls.bands === 4 && ls.loopB === ids && ls.srcMarked === false && ls.arrows === true, ls);
    ok('the orange of the loop is not the colour of the other wires', ls.col === 'rgb(247, 103, 7)' && ls.plain !== ls.col && ls.plain !== '', [ls.col, ls.plain]); }
  { const v = await ev(() => { const A = BQ.app, w = A.S.model.wires.find((q) => q.to[1] === 1); A.S.sel = [{ w: w.id }]; A.refresh(); const el = [...document.querySelectorAll('#lw .wire.loop.sel')]; const r = el.length === 1 && getComputedStyle(el[0]).stroke !== 'rgb(247, 103, 7)' && document.querySelectorAll('#lw .wloop').length === 4; A.S.sel = []; A.refresh(); return r; });
    ok('a wire of the loop that is selected shows as selected, on its orange band', v === true, v); }
  await pg.click('#stat'); await wait(250); ls = await loopState();
  ok('a click on the pill does the same as the button: the loop is hidden again', ls.on === false && ls.loopW === 0 && ls.loopB === '' && ls.label === 'Montrer la boucle', ls);
  await ev(() => { BQ.app.S.tab = 'sim'; BQ.app.refresh(); }); await wait(250);
  { const v = await ev(() => { const k = document.querySelector('#pbody [data-live="simloops"]'); const tx = k ? k.textContent : ''; document.querySelector('#pbody [data-simhelp]').click(); const h = document.querySelector('#mbox') ? document.querySelector('#mbox').textContent : ''; BQ.app.action('closemodal'); return (/Boucles algébriques/.test(tx) && /1 résolue/.test(tx) && /Les boucles algébriques/.test(h) && /Montrer la boucle/.test(h)) || [tx, h.slice(0, 80)]; });
    ok('Simulation tab: a line counts the loops solved and their iterations; the « ? » window explains what is solved and what is not', v === true, v); }
  // a block that jumps in the loop: not solved, and shown in orange without being asked
  await ev(() => BQ.app.edit('loop', (m) => { const st = m.blocks.find((x) => x.type === 'sat'), rl = BQ.blocks.create('relay', {}); Object.assign(rl, { id: st.id, x: st.x, y: st.y, flip: false, name: 'y', unit: 'V' }); m.blocks[m.blocks.indexOf(st)] = rl; })); await wait(500); ls = await loopState();
  ok('a relay in the loop: refused (« saute »), the pill is an error that names the relay, and the loop is orange at once', ls.errors === 'algloop:jump' && /err/.test(ls.cls) && /orange/.test(ls.pill) && /saute/.test(ls.pill) && /Relais/i.test(ls.pill) && ls.btn === true && ls.on === true && ls.label === 'Masquer la boucle' && ls.loopW === 4 && ls.bands === 4 && ls.loopB.split(',').length === 4 && ls.srcMarked === false && ls.errB === 0, ls);
  await pg.click('#loopBtn'); await wait(200); ls = await loopState();
  ok('… and the button hides it', ls.on === false && ls.loopW === 0 && ls.label === 'Montrer la boucle', ls);
  // an integrator in the loop: no loop any more, no button
  await ev(() => BQ.app.edit('loop', (m) => { const rl = m.blocks.find((x) => x.type === 'relay'), ig = BQ.blocks.create('integ', {}); Object.assign(ig, { id: rl.id, x: rl.x, y: rl.y, flip: false, name: 'y', unit: '' }); m.blocks[m.blocks.indexOf(rl)] = ig; })); await wait(500); ls = await loopState();
  ok('an integrator in its place: no algebraic loop, no button, nothing orange, the simulation runs', ls.errors === '' && ls.rerr === '' && ls.btn === false && ls.loopW === 0 && ls.bands === 0 && ls.loopB === '' && !/boucle/.test(ls.pill), ls);
  // a loop of gain 1 (y = u + y): no single solution, said at the instant, the loop orange at once
  await ev(() => BQ.app.edit('loop', (m) => { const ig = m.blocks.find((x) => x.type === 'integ'), g = BQ.blocks.create('gain', { k: '1' }); Object.assign(g, { id: ig.id, x: ig.x, y: ig.y, flip: false, name: 'y', unit: '' }); m.blocks[m.blocks.indexOf(ig)] = g; m.blocks.find((x) => x.type === 'sum').p.signs = '++'; m.params = m.params.replace(/A\s*=\s*1000/, 'A = 1').replace(/β\s*=\s*0.1/, 'β = 1'); })); await wait(500); ls = await loopState();
  ok('a loop of gain 1: the run stops at t = 0 with « pas une solution unique », and the loop is orange at once', ls.errors === '' && ls.rerr === 'algsing' && /err/.test(ls.cls) && /solution unique/.test(ls.pill) && /t = 0 s/.test(ls.pill) && ls.btn === true && ls.on === true && ls.loopW === 4 && ls.loopB.split(',').length === 4, ls);
  // a phone: the pill and the button fit, one under the other if need be, in the three languages
  { const ph = await browser.newContext({ viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p2 = await ph.newPage(); await p2.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    for (const lang of ['fr', 'en', 'es']) {
      await p2.goto(URL + '?ex=contrereaction&lang=' + lang); await p2.waitForTimeout(900);
      await p2.evaluate((lang) => { if (BQ.lang !== lang && BQ.app.setLang) BQ.app.setLang(lang); }, lang); await p2.waitForTimeout(200);
      const fit = () => p2.evaluate(() => { const a = document.getElementById('stat').getBoundingClientRect(), b = document.getElementById('loopBtn').getBoundingClientRect(), pb = document.getElementById('plotsBtn'), c = pb.hidden ? null : pb.getBoundingClientRect(), lb = document.getElementById('loopBtn'); const hit = (r, q) => !(r.right <= q.left || q.right <= r.left || r.bottom <= q.top || q.bottom <= r.top); return { lang: BQ.lang, in: a.left >= 0 && b.left >= 0 && a.right <= innerWidth && b.right <= innerWidth, apart: !hit(a, b) && (!c || (!hit(a, c) && !hit(b, c))), whole: lb.scrollWidth <= lb.clientWidth + 1, h: Math.round(b.height), label: lb.textContent }; });
      let f = await fit();
      ok('phone 360 px, ' + lang + ': the pill, the loop button and « Tracés » do not overlap and stay on screen; the button shows its whole label', f.lang === lang && f.in === true && f.apart === true && f.whole === true && f.h >= 28, f);
      await p2.tap('#loopBtn'); await p2.waitForTimeout(250);
      const n = await p2.evaluate(() => document.querySelectorAll('#lw .wire.loop').length); f = await fit();
      ok('phone, ' + lang + ': a tap on the button shows the loop, and the longer label still fits', n === 4 && f.in === true && f.apart === true && f.whole === true, [n, f]);
    }
    await ph.close(); }
  // ---- a non-linear algebraic loop: the diode and its series resistor
  await pg.goto(URL + '?ex=diode'); await wait(1200);
  { const v = await ev(() => { const A = BQ.app, r = A.run.res, sg = A.run.sys.signals, Y = (nm) => r.Y[sg.find((z) => z.name === nm).idx], ve = Y('ve'), vd = Y('vd'), i = Y('i'), vR = Y('vR'); if (A.run.errors.length || r.error) return [A.run.errors, r.error];
      let w = 0, wd = 0, imax = 0; for (let k = 0; k < i.length; k++) { w = Math.max(w, Math.abs(ve[k] - vd[k] - vR[k])); const id = 1e-12 * (Math.exp(vd[k] / 0.02585) - 1); wd = Math.max(wd, Math.abs(i[k] - id) / (Math.abs(id) + 1e-9)); imax = Math.max(imax, i[k]); }
      return (w < 1e-12 && wd < 1e-8 && Math.abs(imax - 4.4259e-3) < 2e-7 && A.run.sys.loops.length === 1 && i.length > 1000) || [w, wd, imax]; });
    ok('example « Diode et résistance en série »: simulated; the loop law and the law of the diode hold at every sample, 4.43 mA at the peak', v === true, v); }
  { const a = await loopState(); await pg.click('#loopBtn'); await wait(250); const b = await loopState();
    ok('its loop is solved and said so; « Montrer la boucle » turns the three blocks and the three wires of the loop orange, not the wire of the source', a.btn === true && a.on === false && /boucle algébrique résolue/.test(a.pill) && a.loopW === 0 && b.on === true && b.loopW === 3 && b.wires === 4 && b.loopB.split(',').length === 3 && b.srcMarked === false && b.errB === 0, [a, b]);
    await pg.click('#loopBtn'); await wait(200); }
  { const v = await ev(() => { const L = BQ.examples.list(), k = L.findIndex((q) => q.id === 'diode'); const out = []; for (const lang of ['fr', 'en', 'es']) { BQ.lang = lang; out.push(L[k].title() + ' | ' + L[k].desc().length); } BQ.lang = 'fr'; return (L[k - 1].id === 'contrereaction' && out.every((q) => q.length > 20)) || out; });
    ok('it comes right after the feedback amplifier in the list of examples, with a title and a description in the three languages', v === true, v); }
  // ---- no wire runs under a block (js/router.js)
  await pg.goto(URL + '?ex=msd'); await wait(900);
  {
    const under = () => ev(() => { const m = BQ.app.S.model, out = []; for (const w of m.wires) { const r = BQ.editor.route(w.id), bx = (b) => BQ.draw.hitBox(BQ.draw.geom(b)), oth = m.blocks.filter((b) => b.id !== w.from[0] && b.id !== w.to[0]).map(bx); if (BQ.router.crosses(r.pts, oth, [])) out.push(w.id); } return out; });
    const at = (x, y) => ev(([x, y]) => { const v = BQ.editor.view(), r = document.getElementById('diag').getBoundingClientRect(); return [r.left + v.x + x * v.k, r.top + v.y + y * v.k]; }, [x, y]);
    const before = await ev(() => BQ.app.S.model.wires.map((w) => BQ.editor.route(w.id).pts));
    // the gain c is dragged with the mouse down onto the wire that comes back from x
    const [c0, w0] = await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'gain' && x.p.k === 'c'), g = BQ.draw.geom(b); return [[b.x + g.w / 2, b.y + g.h / 2 + 6], [b.x, b.y]]; });
    const p0 = await at(...c0), p1 = await at(520 + 30, 200 + 26);
    await pg.mouse.move(...p0); await pg.mouse.down(); await pg.mouse.move((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, { steps: 6 }); await pg.mouse.move(...p1, { steps: 6 });
    const during = await under(); await pg.mouse.up(); await wait(250);
    const v = await ev(() => { const m = BQ.app.S.model; return { around: m.wires.filter((w) => BQ.editor.route(w.id).around).length, stored: m.wires.filter((w) => w.via).length, err: BQ.app.run.errors.length }; });
    ok('a block dragged onto a wire: the wire goes around it, while it is dragged too; nothing is stored', during.length === 0 && (await under()).length === 0 && v.around >= 1 && v.stored === 0 && v.err === 0, [during, await under(), v]);
    await pg.keyboard.press('Control+z'); await wait(250);
    ok('the block put back: every wire is as it was', JSON.stringify(await ev(() => BQ.app.S.model.wires.map((w) => BQ.editor.route(w.id).pts))) === JSON.stringify(before) && w0.length === 2, null);
    // a wire that goes around a block can still be taken by hand: what is dragged becomes the user's own shape
    await ev(() => { const A = BQ.app; A.edit('x', () => { A.addBlock('sat', null, 210, 160); }, null, { hard: true }); }); await wait(200);
    const q = await ev(() => { const m = BQ.app.S.model, w = m.wires.find((x) => BQ.editor.route(x.id).around); if (!w) return null; const r = BQ.editor.route(w.id).raw; let best = 1; for (let j = 1; j < r.length - 1; j++) { const L = (k) => Math.hypot(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]); if (L(j) > L(best)) best = j; } return { id: w.id, x: (r[best][0] + r[best + 1][0]) / 2, y: (r[best][1] + r[best + 1][1]) / 2, hor: Math.abs(r[best][1] - r[best + 1][1]) < 1 }; });
    if (q) { const a = await at(q.x, q.y), b = await at(q.x + (q.hor ? 0 : 20), q.y + (q.hor ? 20 : 0)); await pg.mouse.click(...a); await wait(150); await pg.mouse.move(...a); await pg.mouse.down(); await pg.mouse.move(...b, { steps: 5 }); await pg.mouse.up(); await wait(250); }
    const v2 = q && await ev((id) => { const w = BQ.app.S.model.wires.find((x) => x.id === id); return Array.isArray(w.via) && w.via.length > 0; }, q.id);
    ok('a wire taken around a block can be dragged: it keeps the shape given, and still runs under no block', !!q && v2 === true && (await under()).length === 0, [q, v2, await under()]);
  }
  // ---- stiff systems: « Automatique » goes over to the implicit method and says so
  await pg.goto(URL + '?ex=moteur&tab=sim'); await wait(1100);
  { const v = await ev(() => { const A = BQ.app, r = A.run.res, sg = A.run.sys.signals, Y = (nm) => r.Y[sg.find((z) => z.name === nm).idx], K = 0.1, f = 0.001, w = Y('Ω'), k6 = Math.round(5.99 / r.dt), tx = document.querySelector('[data-live=simh]').textContent; const w1 = K * 24 / (K * K + f) * (1 - Math.exp(-(5.49) * (K * K + f) / 0.01)); return (!A.run.errors.length && !r.error && r.stats.implicit > 50 && r.stats.steps < 600 && Math.abs(w[k6] - w1) < 0.3 && /méthode implicite/.test(tx)) || [A.run.errors, r.error, r.stats, w[k6], w1, tx]; });
    ok('example « Moteur à courant continu »: simulated in a few hundred steps with the implicit method, said in the Simulation tab; the speed is the expected one', v === true, v); }
  await pg.click('[data-method=radau]'); await wait(300);
  { const v = await ev(() => { const A = BQ.app, r = A.run.res, tx = document.querySelector('[data-live=simh]').textContent; return (A.S.model.sim.method === 'radau' && !r.error && r.stats.implicit === r.stats.steps && !document.querySelector('[data-sim=h]') && document.querySelectorAll('[data-method]').length === 4) || [r.stats, tx]; });
    ok('« Implicite » can be chosen: every step is implicit, no step size to give', v === true, v); }
  await pg.click('[data-simhelp]'); await wait(200);
  ok('the window on the computation explains the four methods', await ev(() => document.querySelectorAll('#mbox .shm').length === 4 && /raides/.test(document.querySelector('#mbox').textContent)) === true);
  await pg.keyboard.press('Escape'); await wait(150);
  // ---- the tree of the diagram (js/tree.js): it follows the diagram, the diagram follows it; its two buttons
  {
    const ct = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }), pt = await ct.newPage(), et = [];
    pt.on('pageerror', (e) => et.push(e.message)); await pt.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pt.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    const te = (f, a) => pt.evaluate(f, a), nap = (ms) => pt.waitForTimeout(ms || 150), key = (k) => pt.keyboard.press(k);
    const on = () => te(() => [BQ.app.S.tab, BQ.app.S.path.join('/'), [...document.querySelectorAll('.trr.on')].map((e) => e.dataset.tr).join()].join('|')), rowsN = () => pt.locator('.trr').count();
    await pt.goto(URL + '?lang=es'); await nap(600);
    await te(() => { const A = BQ.app, X = BQ.sub, m = A.blank(); m.defs = {}; m.nid = 10; A.load(m); const r = A.S.root, d = X.take(r, 'ds46/tank', null);
      r.blocks.push({ id: 'b1', type: 'src', x: 40, y: 90, name: 'qe', unit: 'm³/s', p: Object.assign({ kind: 'echelon' }, BQ.blocks.SRC_DEF.echelon) }, { id: 'b2', type: 'sub', def: d, x: 190, y: 80, name: 'Tanque 1', unit: '', p: {} }, { id: 'b3', type: 'sub', def: d, x: 410, y: 80, name: 'Tanque 2', unit: '', p: {} }, { id: 'b4', type: 'stop', x: 600, y: 300, name: 'y', unit: '', p: { s: '9', op: '>' } });
      r.wires.push({ id: 'w1', from: ['b1', 0], to: ['b2', 0] }, { id: 'w2', from: ['b1', 0], to: ['b3', 0] }, { id: 'w3', from: ['b3', 0], to: ['b4', 0] });
      A.setRoot(r, []); A.changed({ hard: true }); BQ.editor.fit(); });
    await pt.click('#tabs [data-tab=tree]'); await nap();
    ok('tree: the blocks, the boxes closed; it says that nothing is selected', await rowsN() === 5 && await pt.innerText('.trbar p') === 'No hay nada seleccionado' && await pt.locator('.trbar .btn:disabled').count() === 2, await rowsN());
    await te(() => { const r = document.querySelector('[data-b="b1"] .shape').getBoundingClientRect(); window.__c = [r.left + r.width / 2, r.top + r.height / 2]; }); { const c = await te(() => window.__c); await pt.mouse.click(c[0], c[1]); } await nap();
    ok('tree: a block clicked on the diagram is marked, the tree stays', await on() === 'tree||b1', await on());
    await pt.click('[data-trt="b3"]'); await nap(); const n1 = await rowsN();
    ok('tree: the arrow opens a branch and goes nowhere', n1 > 8 && await on() === 'tree||b1', [n1, await on()]);
    const id = await te(() => 'b3/' + BQ.app.S.root.defs[BQ.app.S.root.blocks[2].def].blocks.find((b) => b.type === 'integ').id);
    await te(() => { const v = BQ.editor.view(); BQ.editor.view({ x: v.x - 3000, y: v.y, k: v.k }); }); await pt.click(`[data-trp="${id}"]`); await nap(300);
    ok('tree: a row takes the diagram into the box, to the block', await on() === `tree|b3|${id}` && await te((i) => { const r = document.querySelector('[data-b="' + i + '"] .shape').getBoundingClientRect(), d = document.getElementById('cv').getBoundingClientRect(); return r.left >= d.left && r.right <= d.right && r.top >= d.top && r.bottom <= d.bottom; }, id.split('/')[1]), await on());
    // the name, in the row; inside a linked box, where else it changes
    const nm = () => te((i) => BQ.app.block(i).name, id.split('/')[1]), nm0 = await nm();
    ok('tree: on a common block the button renames its signal, and says so', /Renombrar la señal de salida/.test(await pt.innerText('[data-tract="rename"]')), await pt.innerText('[data-tract="rename"]'));
    await pt.click('[data-tract="rename"]'); ok('tree: « Renombrar » opens the name in the row, and says which linked box changes too', await te(() => document.activeElement.dataset.trname === '1' && document.activeElement.value === BQ.app.selBlock().name) && /Tanque 1/.test(await pt.innerText('.trbar small')));
    await pt.keyboard.type('nivel_a'); await key('Escape'); await nap(); ok('… Escape leaves it as it was', await nm() === nm0 && await pt.locator('[data-trname]').count() === 0 && (await on()).endsWith(id));
    await key('F2'); await pt.keyboard.type('nivel_a'); await key('Enter'); await nap(); ok('… Enter takes it, in both boxes', await nm() === 'nivel_a' && /^nivel/.test(await pt.innerText(`[data-trp="${id}"] b`)) && await te(() => BQ.app.signals().filter((s) => /nivel_a$/.test(s.name)).length) === 2, await nm());
    await key('Control+z'); await nap(); ok('… undone in one step', await nm() === nm0);
    await pt.click('[data-trp="b2"]'); await nap(300); ok('tree: a box of the main diagram: out of the other one; its branch stays open', await on() === 'tree||b2' && await rowsN() === n1 && /Renombrar$/.test((await pt.innerText('[data-tract="rename"]')).trim()), [await on(), await rowsN()]);
    await pt.click('[data-tract="rename"]'); await pt.keyboard.type('Tanque 2'); await pt.click('[data-trp="b1"]'); await nap(300);
    ok('tree: a name left for another row is kept, with a number when it is taken; the linked box keeps its own', await te(() => BQ.app.S.root.blocks.slice(1, 3).map((b) => b.name).join()) === 'Tanque 3,Tanque 2' && await on() === 'tree||b1', await te(() => BQ.app.S.root.blocks.map((b) => b.name)));
    await pt.click('[data-trp="b4"]'); await nap(); ok('tree: a block that shows no name cannot be renamed, and it is said', await pt.locator('[data-tract="rename"]').isDisabled() && /no lleva nombre/.test(await pt.innerText('.trbar small')));
    await pt.click('[data-tract="props"]'); await nap(); ok('tree: « Ir a las propiedades »', await te(() => BQ.app.S.tab) === 'bloc' && await pt.locator('#pbody [data-bp="s"]').count() === 1);
    // many blocks: the bar of the app, and the row brought into view
    await te(() => { const A = BQ.app; A.edit('x', () => { for (let i = 0; i < 40; i++) A.addBlock('gain', {}, 100 + 80 * (i % 8), 400 + 60 * Math.floor(i / 8)); }, null, { hard: true }); A.S.tab = 'tree'; A.select({ b: A.S.model.blocks[43].id }); }); await nap(300);
    const seen = () => te(() => { const l = document.querySelector('.trl').getBoundingClientRect(), r = document.querySelector('.trr.on').getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1; });
    ok('tree: the row of what is selected is brought into view', await seen());
    { const r = await pt.locator('.trsb').boundingBox(); await pt.mouse.click(r.x + 8, r.y + 3); await nap(); ok('tree: its scrollbar is wide and works', r.width >= 14 && await te(() => document.querySelector('.trl').scrollTop) < 5 && !await seen()); }
    await te(() => BQ.app.edit('n', () => { BQ.app.block('b1').name = 'q'; })); await nap(); ok('… a change does not move the list', await te(() => document.querySelector('.trl').scrollTop) < 5);
    // a block with several output signals: one row each, renamed in its equations; with one, a single row with its name
    await te(() => { const A = BQ.app, m = A.blank(); m.nid = 10; A.load(m); A.edit('x', () => { const a = A.addBlock('ss', {}, 100, 100), b = A.addBlock('ss', {}, 100, 300), c = A.addBlock('ss', {}, 300, 300); Object.assign(a.p, { mode: 'nl', in: '', out: 'x, v', nl: "x' = v\nv' = -x\nx(0) = 1\nv(0) = 0" }); Object.assign(b.p, { mode: 'nl', in: '', out: 'z', nl: "z' = -z\nz(0) = 1" }); Object.assign(c.p, { mode: 'lin', lin: 'A = [0, 1; -1, 0]\nB = [0; 1]\nC = [1, 0; 0, 1]' }); window.__ss = [a.id, b.id, c.id]; }, null, { hard: true }); A.S.tab = 'tree'; A.refresh(); }); await nap(300);
    const [sa, sb, sc] = await te(() => window.__ss), txt = (p) => pt.innerText(`[data-trp="${p}"]`), off = () => pt.locator('[data-tract="rename"]').isDisabled();
    ok('tree: two signals under their block, none under a block that has one', await rowsN() === 8 && /^x\s/.test(await txt(sa + ':0')) && /^v\s+señal de salida/.test(await txt(sa + ':1')) && await pt.innerText(`[data-trp="${sb}"] b`) === 'z' && /^y/.test(await txt(sc + ':1')), await pt.innerText('.trl'));
    await pt.click(`[data-trp="${sa}"]`); await nap(); ok('… the block itself: which signal to rename is asked', await off() && /elija una/.test(await pt.innerText('.trbar small')));
    await pt.click(`[data-trp="${sa}:1"]`); await nap(); ok('… a signal: marked alone, its dot stands out on the diagram', await on() === `tree||${sa}:1` && await te(() => [...document.querySelectorAll('#diag .port.pick')].map((e) => e.dataset.out).join()) === sa + ':1', await on());
    await pt.click('[data-tract="rename"]'); await pt.keyboard.type('vel'); await key('Enter'); await nap();
    ok('… renamed in the equations and in the curves', await te((i) => { const p = BQ.app.block(i).p; return p.out + '|' + p.nl; }, sa) === "x, vel|x' = vel\nvel' = -x\nx(0) = 1\nvel(0) = 0" && await te(() => !BQ.app.run.errors.filter((e) => e.block === window.__ss[0]).length) && /^vel/.test(await txt(sa + ':1')), await te((i) => BQ.app.block(i).p, sa));
    await pt.click('[data-tract="rename"]'); await pt.keyboard.type('x'); await key('Enter'); await nap(); ok('… a name that is taken is refused, and said', /^vel/.test(await txt(sa + ':1')) && /ya está en uso/.test(await pt.innerText('#toast')));
    await pt.click(`[data-trp="${sb}"]`); await pt.click('[data-tract="rename"]'); await pt.keyboard.type('T'); await key('Enter'); await nap(); ok('… the only signal of a block, from the row of the block', await te((i) => BQ.app.block(i).p.out, sb) === 'T');
    await pt.click(`[data-trp="${sc}:0"]`); await nap(); ok('… of matrices: not renamed here, and it is said', await off() && /matrices/.test(await pt.innerText('.trbar small')));
    await pt.click(`[data-trt="!${sa}"]`); await nap(); ok('… put away with the arrow', await rowsN() === 6);
    ok('tree: no error in the page, every text translated', !et.length && !(await te(() => [...BQ.missing])).length, et.slice(0, 3));
    await ct.close();
  }
  }
  if (part(5)) {   // ======== part 5 of 9
  // ---- the curves of a sweep as a CSV file: one object per value, all the curves
  await pg.goto(URL + '?ex=msd'); await wait(900);
  {
    const take = async () => { const [d] = await Promise.all([pg.waitForEvent('download'), ev(() => BQ.app.action('csv'))]); return { name: d.suggestedFilename(), txt: require('fs').readFileSync(await d.path(), 'utf8').replace(/^\uFEFF/, '') }; };
    const one = await take(), n = await ev(() => BQ.app.signals().length);
    ok('without a sweep: t and one column per signal', one.txt.split('\r\n')[0].split(',').length === 1 + n && !/ = /.test(one.txt.split('\r\n')[0]), one.txt.slice(0, 200));
    await ev(() => BQ.app.edit('x', (m) => { Object.assign(m.sweep, { on: true, key: 'k', mode: 'liste', txt: '10; 20.5; 40' }); }, null, { hard: true })); await wait(500);
    const sw = await take(), L = sw.txt.split('\r\n'), H = L[0].split(',').map((h) => h.slice(1, -1));
    ok('with a sweep of k: every signal for each of the 3 values, on one time column', H[0] === 't [s]' && H.length === 1 + 3 * n && L.length === 2002 && ['k = 10 N/m.x [m]', 'k = 20.5 N/m.x [m]', 'k = 40 N/m.x [m]'].every((h) => H.includes(h)) && /_k\.csv$/.test(sw.name), [sw.name, H.length, H.slice(0, 3)]);
    const v = await ev(() => { const r = BQ.app.run, i = BQ.app.signals().find((s) => s.name === 'x').idx; return r.runs.map((q) => q.res.Y[i][700]); }), row = L[701].split(',');
    ok('… each column holds the curve of its own run', [10, 20.5, 40].every((k, j) => Math.abs(+row[H.indexOf('k = ' + k + ' N/m.x [m]')] - v[j]) <= 1e-9 * Math.abs(v[j])), [v]);
    ok('… and it is said what the file holds', await ev(() => /3 valeurs de k/.test(document.body.textContent)) === true);
  }
  // ---- « Ouvrir dans unditas »: the same file, handed to a tab of unditas (js/unditas.js). unditas.com is played
  //      here by a page that answers as it does (timeseries-explorer, docs/open-from-another-app.md)
  {
    const FAKE = `<!doctype html><title>unditas</title><script>
      window.got = []; window.mode = '';
      const say = (e, m) => e.source.postMessage(m, e.origin);
      addEventListener('message', (e) => { const d = e.data; window.got.push({ origin: e.origin, type: d.type, v: d.v, id: d.id, name: d.name, text: d.text });
        if (window.mode === 'deaf') return;
        if (d.type === 'unditas:ping') say(e, { type: 'unditas:ready', v: 1 });
        if (d.type === 'unditas:open') { say(e, { type: 'unditas:received', id: d.id }); say(e, window.mode === 'refuse' ? { type: 'unditas:error', id: d.id, reason: 'failed' } : { type: 'unditas:loaded', id: d.id, name: window.mode === 'second' ? d.name.replace('.csv', ' (2).csv') : d.name }); } });
      if (opener) opener.postMessage({ type: 'unditas:ready', v: 1 }, '*');
    <\/script>`;
    await ctx.route('https://www.unditas.com/**', (r) => r.fulfill({ contentType: 'text/html', body: FAKE }));
    await ev(() => { BQ.app.S.tab = 'sim'; BQ.app.refresh(); }); await wait(150);
    const file = await ev(() => BQ.app.csvFile()), toast = () => ev(() => document.querySelector('#toast').textContent), box = () => ev(() => { const m = document.querySelector('#modal'); return m.hidden ? '' : document.querySelector('#mbox').textContent.replace(/\s+/g, ' ').trim(); });
    ok('the Simulation tab and the menu offer « Ouvrir dans unditas »', await ev(() => { document.querySelector('[data-menu=main]').click(); const n = document.querySelectorAll('.simtab [data-act=unditas]').length + document.querySelectorAll('#menu [data-act=unditas]').length; document.querySelector('[data-menu=main]').click(); return n; }) === 2);
    const [un] = await Promise.all([ctx.waitForEvent('page'), pg.click('.simtab [data-act=unditas]')]);
    await pg.waitForFunction(() => /ouvertes dans unditas/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }).catch(() => {});
    const got = await un.evaluate(() => window.got);
    ok('one click: a tab of unditas.com, opened to receive', un.url() === 'https://www.unditas.com/#receive', un.url());
    ok('… it is sent the file « Exporter les courbes » writes, under the same name, and nothing else', got.length === 1 && got[0].type === 'unditas:open' && got[0].v === 1 && got[0].name === file.name && got[0].text === file.text && /_k\.csv$/.test(got[0].name) && got[0].text.charCodeAt(0) === 0xFEFF && got[0].origin === URL.slice(0, -1), got.map((g) => [g.type, g.name, g.origin]));
    ok('… and it is said that the curves are open there', (await toast()) === 'Courbes ouvertes dans unditas : ' + file.name && await ev(() => BQ.unditas.pending()) === null, await toast());
    // again: the same tab, its page not loaded again; unditas says under which name it opened the second file
    await un.evaluate(() => { window.mark = 1; window.mode = 'second'; });
    await pg.click('.simtab [data-act=unditas]'); await wait(400);
    const got2 = await un.evaluate(() => window.got);
    ok('pressed again: the same tab, whose page is not loaded again', ctx.pages().length === 2 && await un.evaluate(() => window.mark) === 1 && got2.length === 3 && got2[1].type === 'unditas:ping' && got2[2].type === 'unditas:open' && got2[2].id !== got2[0].id, got2.map((g) => g.type));
    ok('… the name unditas gave it is the one shown', (await toast()) === 'Courbes ouvertes dans unditas : ' + file.name.replace('.csv', ' (2).csv'), await toast());
    // unditas cannot open it: said, and the CSV offered as before
    await un.evaluate(() => { window.mode = 'refuse'; });
    await pg.click('.simtab [data-act=unditas]'); await wait(400);
    ok('unditas could not open the curves: a window says so and offers the CSV', /unditas n'a pas pu ouvrir les courbes\./.test(await box()) && /Télécharger le CSV/.test(await box()), await box());
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#mbox [data-act=undcsv]')]);
    ok('… « Télécharger le CSV » gives the file and closes the window', dl.suggestedFilename() === file.name && (await box()) === '');
    // unditas does not answer: said after the time limit; when it answers after all, the file goes and the window closes
    await un.evaluate(() => { window.mode = 'deaf'; });
    await ev(() => { BQ.unditas.SILENT_MS = 500; });
    await pg.click('.simtab [data-act=unditas]'); await wait(900);
    ok('no answer: a window says so, and the file is kept', /unditas n'a pas répondu\./.test(await box()) && await ev(() => BQ.unditas.pending().phase) === 'silent', await box());
    await un.evaluate(() => { window.mode = ''; opener.postMessage({ type: 'unditas:ready', v: 1 }, '*'); }); await wait(400);
    ok('… it answers at last: the file is sent, the window closes', (await box()) === '' && await ev(() => BQ.unditas.pending()) === null && (await un.evaluate(() => window.got.filter((g) => g.type === 'unditas:open').length)) === 4, await un.evaluate(() => window.got.map((g) => g.type)));
    // a message that does not come from unditas changes nothing
    await ev(() => { BQ.unditas.SILENT_MS = 20000; });
    await un.evaluate(() => { window.mode = 'deaf'; }); await pg.click('.simtab [data-act=unditas]'); await wait(300);
    await ev(() => { const p = BQ.unditas.pending(); window.postMessage({ type: 'unditas:loaded', id: p.id, name: 'x.csv' }, '*'); }); await wait(200);
    ok('an answer that does not come from the tab of unditas is not listened to', await ev(() => BQ.unditas.pending().phase) === 'wait');
    // the circuit simulator, in a tab of its own: its curves go to the tab of unditas that Bloquitos opened
    {
      await un.evaluate(() => { window.mode = ''; opener.postMessage({ type: 'unditas:ready', v: 1 }, '*'); }); await wait(300);     // (what was still to be sent goes)
      await un.evaluate(() => { window.got = []; });
      const DCS = path.join(ROOT, '..', 'circuit-simulator');
      await ctx.route(URL + 'circuit-simulator/**', (r) => { const f = path.join(DCS, new globalThis.URL(r.request().url()).pathname.slice(19) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404 }); });
      const sim = await ctx.newPage(), said = () => sim.evaluate(() => { const m = document.querySelector('#mbox [data-und]'); return m ? m.dataset.und : ''; });
      sim.on('pageerror', (e) => errors.push('simulator: ' + e.message));
      await sim.goto(URL + 'circuit-simulator/'); await sim.waitForFunction(() => window.BQ && BQ.unditas && DCS.app && DCS.app.toast);
      // (a real click: a browser opens a tab only then, and it must still do so once the other page did not answer)
      const send = async (name, p = sim) => {
        await p.evaluate((name) => { BQ.app.closeModal(); const b = document.createElement('button'); b.id = 'tsend'; b.style.cssText = 'position:fixed;left:0;top:0;width:60px;height:60px;z-index:99999'; b.onclick = () => { b.remove(); BQ.unditas.send({ name, text: 't\r\n0' }); }; document.body.appendChild(b); }, name);
        await p.click('#tsend');
      };
      const files = () => un.evaluate(() => window.got.filter((g) => g.type === 'unditas:open').map((g) => g.name));
      const n0 = ctx.pages().length;
      await send('one.csv'); await sim.waitForSelector('#mbox [data-und=there]', { timeout: 5000 }).catch(() => {});
      ok('from the circuit simulator: the tab of unditas opened by Bloquitos gets the file, no other tab opens', (await files()).join() === 'one.csv' && ctx.pages().length === n0 && await un.evaluate(() => window.mark) === 1, await files());
      ok('… and a window says where the curves are', (await said()) === 'there' && /one\.csv/.test(await sim.evaluate(() => document.querySelector('#mbox').textContent)), await said());
      ok('… Bloquitos says nothing of a file that is not its own', !/one\.csv/.test(await toast()), await toast());
      await un.evaluate(() => { window.mode = 'refuse'; }); await send('bad.csv'); await wait(500);
      ok('… unditas cannot open it: said in the simulator', (await said()) === 'error', await said());
      // Bloquitos loaded again: its tab of unditas is found again by its name
      await un.evaluate(() => { window.mode = ''; window.got = []; });
      await pg.reload(); await pg.waitForFunction(() => window.BQ && BQ.unditas && BQ.app && BQ.app.S); await wait(300);
      await send('two.csv'); await wait(900);
      ok('Bloquitos loaded again: its tab of unditas still gets the file', (await files()).join() === 'two.csv' && ctx.pages().length === n0, [await files(), ctx.pages().length - n0]);
      // the tab of unditas is closed: the simulator opens one, and it is then the one that Bloquitos goes through
      await un.close();
      const [un2] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }), send('three.csv')]); await wait(700);
      ok('unditas closed: the simulator opens a tab, once', ctx.pages().length === n0 && un2.url() === 'https://www.unditas.com/#receive' && (await un2.evaluate(() => window.got.map((g) => g.name))).join() === 'three.csv');
      await send('four.csv', pg); await wait(700);
      ok('… and Bloquitos uses that one', ctx.pages().length === n0 && (await un2.evaluate(() => window.got.map((g) => g.name).filter(Boolean))).join() === 'three.csv,four.csv' && /four\.csv/.test(await box()), await box());
      // the simulator is closed: nobody answers, and Bloquitos opens its own tab
      await sim.close(); await ev(() => BQ.app.closeModal());
      const [un3] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }), send('five.csv', pg)]); await wait(700);
      ok('nobody answers: a tab is opened as usual', (await un3.evaluate(() => window.got.map((g) => g.name))).join() === 'five.csv');
      await un2.close(); await un3.close();
    }
    // the browser refuses the tab
    await ev(() => { const o = window.open; window.open = () => null; BQ.app.action('unditas'); window.open = o; }); await wait(150);
    ok('the browser refuses the tab: said, with the CSV', /Le navigateur a refusé d'ouvrir unditas\./.test(await box()) && await ev(() => BQ.unditas.pending()) === null, await box());
    await ev(() => BQ.app.closeModal());
    await ctx.unroute('https://www.unditas.com/**');
  }
  // ---- animated guide (js/demo.js): the real app in a frame, driven by a script
  for (const [dev, vw, vh, touch] of [['computer', 1366, 768, false], ['phone', 390, 700, true]]) {
    const ct = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' }), pt = await ct.newPage(), errs = [];
    pt.on('pageerror', (e) => errs.push(e.message));
    await pt.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pt.goto(URL + '?lang=es'); await pt.waitForTimeout(900);
    const state = () => pt.evaluate(() => BQ.demo.state()), done = async (ms) => { for (let i = 0; i < ms / 200; i++) { if ((await state()).done) return true; await pt.waitForTimeout(200); } return false; };
    const inside = () => pt.evaluate(() => { const r = document.querySelector('.dm-win').getBoundingClientRect(), f = document.querySelector('.dm-fit').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && f.width > 200 && f.left >= r.left - 0.5 && f.right <= r.right + 0.5 && document.documentElement.scrollWidth <= innerWidth; });
    ok(dev + ': the very first visit offers the animated guide', await pt.evaluate(() => !!document.getElementById('tourInvite')) === true);
    await pt.click('[data-tour=start]'); await pt.waitForTimeout(500);
    ok(dev + ': « Ver la guía » opens it, within the screen, and the offer is gone', (await state()).open === true && await inside() === true && await pt.evaluate(() => !document.getElementById('tourInvite')) === true, await state());
    await pt.keyboard.press('Escape'); await pt.waitForTimeout(200);
    ok(dev + ': Escape closes it and leaves nothing behind', await pt.evaluate(() => !BQ.demo.isOpen() && !document.querySelector('.dm, iframe')) === true);
    await pt.waitForTimeout(500); await pt.reload(); await pt.waitForTimeout(800);
    ok(dev + ': the next visit does not offer it again', await pt.evaluate(() => !document.getElementById('tourInvite')) === true);
    await pt.click('.menub'); await pt.click('#menu [data-act=tour]'); await pt.waitForTimeout(300);
    ok(dev + ': it is in the menu', (await state()).open === true);
    await pt.waitForTimeout(600);
    const kept = await pt.evaluate(() => JSON.stringify(localStorage));
    if (!touch) {
      await pt.evaluate(() => BQ.demo.open({ speed: 8 }));
      const end = await done(90000), s = await state();
      const got = await pt.evaluate(() => { const W = BQ.demo.frame().contentWindow, m = W.BQ.app.S.model, p = m.paper; return [m.blocks.length >= 5, /^c\s*=\s*1\b/m.test(m.params), W.BQ.app.S.plotTab, p.head, p.title, /<h2>Posición final<\/h2>/.test(p.html), /class="pp-bx" data-c="az"/.test(p.html), /\\frac\{F\}\{k\}/.test(p.html), W.BQ.app.tabs.length, p.multi, W.BQ.app.S.lay.dock, W.BQ.app.S.lay.panel, !W.BQ.app.S.lay.palOff]; });
      ok('animated guide: played from the first chapter to the last without a fault', end && s.err === null && s.chapter === 'c7' && errs.length === 0, [s, errs]);
      ok('animated guide: it really did the work in the app of the frame: example opened, c set to 1, phase plane, title, notes with a title, an equation built with the buttons and a blue box, the other tab in the same PDF', got.join('|') === 'true|true|phase|true|Trabajo 1: masa y resorte|true|true|true|2|true|bottom|true|true', got);
      ok('animated guide: the end offers to watch again, the examples, or to start', await pt.evaluate(() => !document.querySelector('.dm-end').hidden && [...document.querySelectorAll('.dm-end [data-dm]')].map((b) => b.dataset.dm).join()) === 'again,examples,close');
      // a chapter is jumped to; a pause holds everything
      await pt.click('[data-dmch="4"]'); for (let i = 0; i < 60 && !(await state()).cap; i++) await pt.waitForTimeout(100);
      const j = await state(), fr = await pt.evaluate(() => { const A = BQ.demo.frame().contentWindow.BQ.app; return [/^c\s*=\s*1\b/m.test(A.S.model.params), A.S.model.blocks.length >= 5]; });
      ok('animated guide: a chapter is jumped to, the app of the frame set as that chapter needs it', j.chapter === 'c4' && !j.done && /plano de fase/i.test(j.cap) && fr.join() === 'true,true', [j, fr]);
      // a slow line (a phone): the page of the frame arrives a second and a half after it is asked for; the guide waits for it
      await pt.route(/index\.html\?demo=1/, async (r) => { await new Promise((q) => setTimeout(q, 1500)); r.continue(); });
      for (const k of [3, 5]) {
        await pt.click(`[data-dmch="${k}"]`); await pt.waitForTimeout(300); for (let i = 0; i < 100 && !(await state()).cap && !(await state()).err; i++) await pt.waitForTimeout(100);
        await pt.waitForTimeout(1500);
        const sl = await state(), fs = await pt.evaluate(() => BQ.demo.frame().contentWindow.BQ.app.S.model.blocks.length);
        ok('animated guide, slow line: chapter ' + k + ' jumped to starts once the frame has loaded anew, on the example', sl.err === null && !sl.done && sl.chapter === 'c' + k && fs >= 5, [sl, fs]);
      }
      await pt.unroute(/index\.html\?demo=1/);
      await pt.click('[data-dmch="4"]'); for (let i = 0; i < 60 && !(await state()).cap; i++) await pt.waitForTimeout(100);
      await pt.evaluate(() => BQ.demo.pause(true)); const c0 = (await state()).cap; await pt.waitForTimeout(2500); const c1 = await state();
      ok('animated guide: paused, it stays on its sentence', c1.paused && c1.cap === c0 && c1.chapter === 'c4', c1);
      await pt.evaluate(() => BQ.demo.pause(false)); await pt.click('#demo [data-dm=close]');
    } else {
      await pt.evaluate(() => BQ.demo.open({ speed: 8, from: 6 }));
      const end = await done(40000), s = await state();
      ok('phone: the last chapters play to the end, the window within the screen', end && s.err === null && errs.length === 0 && await inside() === true, [s, errs]);
      await pt.click('.dm-end [data-dm=close]');
    }
    await pt.waitForTimeout(500);
    ok(dev + ': nothing the browser keeps was read into the guide nor changed by it', await pt.evaluate(() => JSON.stringify(localStorage)) === kept && await pt.evaluate(() => !BQ.demo.isOpen() && BQ.app.S.model.blocks.length > 0) === true);
    await ct.close();
  }
  { const ct = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' }), pt = await ct.newPage(); await pt.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pt.goto(URL + '?ex=rc'); await pt.waitForTimeout(700); ok('a page opened on an example does not offer the guide', await pt.evaluate(() => !document.getElementById('tourInvite') && !BQ.demo.isOpen()) === true);
    await pt.goto(URL + '?tour=1&lang=en'); for (let i = 0; i < 80 && !(await pt.evaluate(() => BQ.demo.state().cap)); i++) await pt.waitForTimeout(100);
    ok('the address …?tour=1 starts it, in the language and the theme of the app', await pt.evaluate(() => { const W = BQ.demo.frame().contentWindow; return /^Bloquitos simulates/.test(BQ.demo.state().cap) && location.search === '' && W.BQ.lang === 'en' && W.BQ.app.demo === true && W.document.documentElement.classList.contains('light') && !W.document.getElementById('tourInvite'); }) === true);
    const voice = await pt.evaluate(async () => { const m = await (await fetch('audio/demo/manifest.json')).json(), o = []; for (const l of ['fr', 'en', 'es']) { if (!Array.isArray(m[l]) || m[l].some((k) => !BQ.demo.STEPS.includes(k))) o.push(l + ': list'); for (const k of m[l] || []) { const r = await fetch(`audio/demo/${l}/${k}.mp3`); if (!r.ok || (await r.blob()).size < 5000) o.push(l + '/' + k); } } return o.join(); });
    ok('animated guide, voice: every recording listed for a language is a step of the guide and is there', voice === '', voice);
    await ct.close(); }
  // ---- the special sources (weather and energy of a site, js/weather.js and js/envwin.js): six cells of the
  // palette, a window that opens when one is put down, and what it sets
  await pg.setViewportSize(vp0); await pg.goto(URL + '?lang=es'); await wait(700);
  {
    await ev(() => BQ.app.load(BQ.app.blank())); await wait(200);
    const st = () => ev(() => { const A = BQ.app, b = A.S.model.blocks.find((x) => x.type === 'env'); return { n: A.S.model.blocks.length, open: !document.getElementById('modal').hidden && !!document.querySelector('#mbox .envw'), p: b && b.p, name: b && b.name, unit: b && b.unit, tEnd: A.S.model.sim.tEnd, errs: A.run.errors.length }; });
    const cells = await ev(() => { BQ.app.S.family = 'src'; BQ.app.renderPalette(); return BQ.app.palItems().map((x, i) => [i, x.type, x.preset && x.preset.q]).filter((x) => x[1] === 'env'); });
    ok('weather sources: six cells in the palette of the sources, each with its name', cells.length === 6 && await ev((c) => c.every(([i]) => { const el = document.querySelector('#palStrip [data-pal="' + i + '"]'); return el && el.title.length > 3 && el.querySelector('svg path'); }), cells), cells);
    await pg.locator('#palStrip [data-pal="' + cells[2][0] + '"]').scrollIntoViewIfNeeded(); await pg.click('#palStrip [data-pal="' + cells[2][0] + '"]');
    const dr = await ev(() => { const r = document.getElementById('diag').getBoundingClientRect(); return [r.left + 260, r.top + 160]; });
    await pg.mouse.click(dr[0], dr[1]); await wait(250);
    let s = await st();
    ok('weather sources: put down, the PV production opens its window, named and in kW', s.n === 1 && s.open && s.p.q === 'pv' && s.name === 'P_pv' && s.unit === 'kW', s);
    ok('weather sources: the window shows a curve and what it spans, in days', await ev(() => { const w = document.querySelector('#mbox .envw'), d = w.querySelector('.envplot .mln').getAttribute('d'); return d.length > 800 && /1 día/.test(w.querySelector('[data-el="cap"]').textContent) && w.querySelectorAll('.envq button').length === 6 && w.querySelectorAll('.ewchips button').length === 8; }) === true);
    ok('weather sources: a simulation of a few seconds is said to be too short, with the days to choose', await ev(() => { const r = document.querySelector('#mbox .envsim'); return r.classList.contains('short') && r.querySelectorAll('[data-esim]').length === 4; }) === true);
    await pg.click('#mbox [data-esim="7"]'); s = await st();
    ok('weather sources: « 7 días » sets the duration of the simulation, in seconds', s.tEnd === '604800' && await ev(() => !document.querySelector('#mbox .envsim').classList.contains('short') && /7 días \(604800 s\)/.test(document.querySelector('#mbox .envsim').textContent)), s.tEnd);
    await pg.click('#mbox [data-eq="temp"]'); s = await st();
    ok('weather sources: another quantity renames the signal and changes its unit', s.p.q === 'temp' && s.name === 'T_ext' && s.unit === '°C', s);
    await pg.click('#mbox [data-eunit="K"]'); s = await st();
    ok('weather sources: in kelvin, the numbers follow', s.unit === 'K' && s.p.unit === 'K' && /2[5-9]\d K/.test(await ev(() => document.querySelector('#mbox [data-el="st"]').textContent)));
    await pg.click('#mbox [data-eq="pv"]'); await pg.click('#mbox [data-ecity="papeete"]'); s = await st();
    ok('weather sources: a city sets the latitude and the sky', s.name === 'P_pv' && s.unit === 'kW' && s.p.city === 'papeete' && s.p.lat === '-17.5' && s.p.cloud === '35', s.p);
    await pg.click('#ew-lat'); await pg.keyboard.press('Control+A'); await pg.keyboard.type('-30'); s = await st();
    ok('weather sources: a latitude typed is no longer the city; the field keeps the caret while the window is redrawn', s.p.lat === '-30' && s.p.city === '' && await ev(() => document.activeElement.id === 'ew-lat' && document.activeElement.value === '-30' && document.querySelector('#mbox [data-ecity=""]').classList.contains('on')) === true, s.p);
    await pg.keyboard.press('Control+A'); await pg.keyboard.type('80'); s = await st();
    ok('weather sources: a latitude beyond the polar circle is said under its field', s.errs === 1 && /entre -66 y 66/.test(await ev(() => document.querySelector('#mbox [data-el="h-lat"]').textContent)));
    await pg.keyboard.press('Control+A'); await pg.keyboard.type('49'); s = await st();
    await ev(() => BQ.app.edit('p', (m) => { m.params = 'Pc = 8 [kW]'; }, null, { hard: true }));
    await pg.click('#ew-peak'); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Pc'); s = await st();
    ok('weather sources: a parameter with a unit as the peak power is read in the unit of the field', s.errs === 0 && s.p.peak === 'Pc' && /= 8 kW/.test(await ev(() => document.querySelector('#mbox [data-el="h-peak"]').textContent)), s);
    const mx = () => ev(() => { const A = BQ.app, b = A.S.model.blocks.find((x) => x.type === 'env'), Y = A.run.res.Y[A.run.sys.signals.find((q) => q.block === b.id).idx]; let m = -1; for (const v of Y) if (v > m) m = v; return m / 1000; });   // (the signal is in W, whatever the unit shown)
    const m8 = await mx();
    ok('weather sources: simulated over the week — 8 kW of panels give between 2 and 7.2 kW at best', m8 > 2 && m8 <= 7.2 + 1e-9, m8);
    await pg.click('#mbox [data-emore]');
    const seed0 = (await st()).p.seed; await pg.click('#mbox [data-eseed]'); s = await st();
    ok('weather sources: « more settings » shows the tilt and the seed; « other weather » draws another seed', s.p.seed !== seed0 && await ev(() => !!document.getElementById('ew-tilt') && !!document.getElementById('ew-seed') && document.getElementById('ew-seed').value === BQ.app.S.model.blocks[0].p.seed) === true);
    await pg.locator('#mbox [data-efr="cloud"]').fill('10'); s = await st();
    ok('weather sources: the slider of a field writes it', s.p.cloud === '10' && await pg.inputValue('#ew-cloud') === '10');
    await pg.keyboard.press('Escape'); await wait(120); s = await st();
    ok('weather sources: Escape closes the window; the panel says the site and offers to open it again', !s.open && await ev(() => { const p = document.getElementById('pbody'); return /lat\. 49°/.test(p.textContent) && !!p.querySelector('[data-envopen]') && !!p.querySelector('.envplot .mln'); }) === true);
    await pg.fill('#pbody [data-bunit]', 'MW'); s = await st();
    const mMW = await mx();
    ok('weather sources: a unit of its list typed on the block — the numbers follow', s.unit === 'MW' && s.p.unit === 'MW' && Math.abs(mMW / (await ev(() => { const A = BQ.app, b = A.S.model.blocks[0], f = BQ.blocks.envFn(Object.assign({}, b.p, { unit: '' }), (k) => (k === 'peak' ? 8 : +b.p[k])); let m = -1; for (const t of A.run.res.t) { const v = f(t); if (v > m) m = v; } return m; })) - 1) < 1e-9, [s.unit, mMW]);
    await pg.click('#pbody [data-envopen]'); s = await st();
    ok('weather sources: the button of the panel opens the window', s.open);
    await pg.click('#mbox .mrow2 [data-act="closemodal"]');
    const c0 = await center(await ev(() => BQ.app.S.model.blocks[0].id));
    await pg.mouse.dblclick(c0[0], c0[1]); await wait(250); s = await st();
    ok('weather sources: a double click on the block too', s.open); await pg.keyboard.press('Escape');
    for (let i = 0; i < 40 && (await st()).n; i++) await ev(() => BQ.app.undo());
    ok('weather sources: every step is undone, back to the empty diagram', (await st()).n === 0);
    // found by the search, and put down from it with its window
    await ev(() => { const r = document.getElementById('diag').getBoundingClientRect(); BQ.search.open(r.left + 200, r.top + 120, BQ.editor.toWorld(r.left + 200, r.top + 120)); });
    await pg.keyboard.type('viento'); await wait(120); await pg.keyboard.press('Enter'); await wait(250); s = await st();
    ok('weather sources: « viento » in the search puts the wind speed down and opens its window', s.n === 1 && s.p.q === 'wind' && s.name === 'v' && s.unit === 'm/s' && s.open && await ev(() => !document.querySelector('#mbox #ew-cloud') && !!document.querySelector('#mbox #ew-mean')) === true, s);
    await pg.keyboard.press('Escape');
    // the three examples of the topic « Energía »
    for (const id of ['batterie', 'chauffage', 'eolien']) {
      await pg.goto(URL + '?lang=es&ex=' + id); await wait(900);
      const r = await ev(() => { const A = BQ.app, env = A.S.model.blocks.filter((b) => b.type === 'env'); return { env: env.length, errs: A.run.errors.length, err: A.run.res && A.run.res.error, warns: A.run.dims ? A.run.dims.warns.length : 0, icons: document.querySelectorAll('#diag [data-b] path').length, modal: !document.getElementById('modal').hidden }; });
      ok('example ' + id + ': opens with its weather sources, simulated, nothing to complain about, no window', r.env >= 1 && r.errs === 0 && !r.err && r.warns === 0 && !r.modal, r);
    }
  }
  // ---- several pages of the app at once, and a phone that closes one for want of memory (js/tabstore.js): nothing is lost
  {
    const c2 = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await c2.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    const errs = [], opened = async (u) => { const p = await c2.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(u); await p.waitForFunction(() => window.BQ && BQ.app && BQ.app.S.root && localStorage.getItem('bq.tabs')); await p.waitForTimeout(400); return p; };
    const tabs = (p) => p.evaluate(() => { const A = BQ.app; return A.tabs.map((q, k) => (k === A.tabIdx ? '*' + A.S.root.name : q.model.name)); });
    const P1 = await opened(URL + '?lang=fr'), a0 = (await tabs(P1))[0].slice(1);
    const P2 = await opened(URL + '?lang=fr&ex=pendule'); await P2.evaluate(() => { history.replaceState(null, '', location.pathname); BQ.app.edit('n', (m) => { m.name = 'Mine'; }); BQ.app.store(); });
    await P1.evaluate(() => { BQ.app.changed(); BQ.app.store(); });
    await P2.reload(); await P2.waitForFunction(() => window.BQ && BQ.app && BQ.app.S.root); await P2.waitForTimeout(400);
    ok('a page left open behind saves: the diagram opened in another one is still there when it is loaded again, and on the page', (await tabs(P2)).join() === a0 + ',*Mine', await tabs(P2));
    await P1.evaluate(() => { BQ.app.edit('n', (m) => { m.name = 'First'; }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    ok('a page put behind another saves at once', await P1.evaluate(() => JSON.parse(localStorage.getItem('bq.tabs')).tabs.map((m) => m.name).sort().join()) === 'First,Mine');
    await P1.evaluate(() => { const A = BQ.app, set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'bq.tabs') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; A.edit('n', (m) => { m.name = 'Second'; }); A.store(); });
    ok('no room left in the browser: said, with the way to save the diagram', await P1.evaluate(() => /plus de place/.test(document.querySelector('#mbox').textContent) && !!document.querySelector('#mbox [data-act=save]')));
    await P1.close();
    // « Ouvrir dans unditas » of a long sweep, on a phone: everything is sent, with its numbers; unditas closes: less is offered
    await c2.route('https://www.unditas.com/**', (r) => r.fulfill({ contentType: 'text/html', body: `<script>window.got = []; window.ready = (accepts) => opener.postMessage({ type: 'unditas:ready', v: 1, accepts }, '*'); addEventListener('message', async (e) => { const d = e.data; if (d.type !== 'unditas:open') return; got.push({ id: d.id, how: d.blob ? 'columns' : 'text', text: d.blob ? '\\uFEFF' + await d.blob.text() : d.text, columns: d.columns }); e.source.postMessage({ type: 'unditas:received', id: d.id }, e.origin); }); ready(['blob', 'columns']);<\/script>` }));
    await P2.evaluate(() => { const A = BQ.app; A.newTab(BQ.examples.list().find((e) => e.id === 'msd').build()); A.edit('x', (m) => { Object.assign(m.sweep, { on: true, key: 'k', mode: 'liste', txt: '10; 20; 40' }); m.plots[0].sigs = m.plots[0].sigs.slice(0, 1); m.plots[0].manual = true; }, null, { hard: true }); });
    await P2.waitForFunction(() => !BQ.app.run.wait && BQ.app.shown().runs); const H = (p) => p.evaluate(() => got.map((g) => g.how + ' ' + (g.text.slice(1).split('\r\n')[0].split(',').length - 1)).join());
    const n = await P2.evaluate(() => BQ.app.signals().length), N = 3 * n, again = async (p, a) => { await p.evaluate((a) => ready(a), a); await P2.waitForTimeout(400); }, NEW = ['blob', 'columns'];
    let [un] = await Promise.all([c2.waitForEvent('page'), P2.evaluate(() => BQ.app.action('unditas'))]); await P2.waitForTimeout(400);
    ok('a short file: its text, as before', await H(un) === 'text ' + N, await H(un));
    await un.close(); await P2.evaluate(() => { BQ.app.CSV_TEXT = BQ.unditas.BIG = 1000; });
    [un] = await Promise.all([c2.waitForEvent('page'), P2.evaluate(() => BQ.app.action('unditas'))]); await P2.waitForTimeout(400);
    ok('a long one: every signal of every value is sent, with no question', await H(un) === 'columns ' + N && await P2.evaluate(() => document.querySelector('#modal').hidden), await H(un));
    const whole = await P2.evaluate(() => BQ.app.csvFile().text), bits = await un.evaluate((whole) => { const g = got[0], L = whole.split('\r\n').slice(1).map((l) => l.split(',')); let bad = g.text === whole ? 0 : 1e9; g.columns.forEach((c, j) => { if (!(c instanceof Float64Array) || c.length !== L.length) bad++; else L.forEach((l, i) => { if (!Object.is(c[i], +l[j])) bad++; }); }); return [bad, g.columns.length]; }, whole);
    ok('… the very file « Exporter les courbes » writes, and its numbers to the last bit', bits.join() === '0,' + (N + 1), bits);
    await again(un, NEW);
    const ask = await P2.evaluate(() => [...document.querySelectorAll('#mbox .bigopt')].map((b) => b.dataset.act + ' ' + parseFloat(b.querySelector('em').textContent.replace(',', '.'))));
    ok('unditas closed before it opened it: not sent again, said, and less is offered, each choice with its size', await H(un) === 'columns ' + N && await P2.evaluate(() => /fermé avant/.test(document.querySelector('#mbox').textContent) && !BQ.unditas.pending()) && ask.map((a) => a.split(' ')[0]).join() === 'undsend:plot,undsend:one,undsend:all' && +ask[0].split(' ')[1] < +ask[2].split(' ')[1], ask);
    await P2.evaluate(() => document.querySelector('#mbox [data-act="undsend:plot"]').click()); await P2.waitForTimeout(300); await again(un, NEW);
    ok('… the plotted one, for each value', (await H(un)).endsWith(',columns 3'), await H(un));
    await un.evaluate(() => opener.postMessage({ type: 'unditas:loaded', id: got.at(-1).id, name: 'a.csv' }, '*')); await P2.waitForTimeout(200);
    // a page of unditas from before, still open: the text; its tab closes, and the one that comes back takes the numbers
    await un.evaluate(() => { got = []; }); await P2.evaluate(() => BQ.app.action('unditas')); await P2.waitForTimeout(200); await again(un);
    ok('a page of unditas that does not take the numbers: the same file as text', await H(un) === 'text ' + N && await un.evaluate((w) => got[0].text === w, whole), await H(un));
    await again(un, NEW);
    ok('… it closed, and the new one takes them: sent again, with no question', await H(un) === 'text ' + N + ',columns ' + N && await P2.evaluate(() => document.querySelector('#modal').hidden), await H(un));
    ok('several pages, phone: no error, every text translated', !errs.length && await P2.evaluate(() => !BQ.missing.size), errs);
    await c2.close();
  }
  }
  if (part(6)) {   // ======== part 6 of 9
  // ---- the Text block: a note with formatting and equations, to explain a diagram (js/textnote.js, js/notes.js)
  {
    await pg.setViewportSize(vp0); await pg.goto(URL); await wait(700);
    await ev(() => BQ.app.action('new')); await wait(200);
    const notes = () => ev(() => JSON.parse(JSON.stringify(BQ.app.S.model.notes))), card = (q) => ev((q) => { const e = document.querySelector('#cv .tn' + (q || '')); if (!e) return null; const r = e.getBoundingClientRect(); return { cls: e.className, x: r.left, y: r.top, w: r.width, h: r.height, html: e.innerHTML }; }, q);
    await pg.click('#palMoreBtn'); await wait(80); await pg.click('#palMore [data-grp=txt]'); await wait(80);
    ok('Text: its family shows one thing to add', await pg.locator('#palStrip [data-palnote]').count() === 1 && await pg.locator('#palStrip [data-pal]').count() === 0);
    await pg.click('#palStrip [data-palnote]'); await wait(250);
    let ns = await notes();
    ok('Text: a click adds a note, unfolded and selected, its form in the panel with the caret in its text', ns.length === 1 && (await card()).cls === 'tn open sel' && await ev(() => BQ.app.S.sel.length === 1 && BQ.app.S.sel[0].n === BQ.app.S.model.notes[0].id && document.activeElement.matches('.tnbloc textarea.tn-src') && !BQ.app.S.place), [ns, await card()]);
    ok('Text: it is not a block — nothing to simulate, no fault', await ev(() => BQ.app.S.model.blocks.length === 0 && !document.querySelector('#cv [data-b]')));
    const st0 = await ev(() => document.querySelector('#stat').className + '|' + document.querySelector('#stat .tx').textContent);
    await pg.fill('.tnbloc [data-tn-f=title]', 'Le modèle'); await wait(60);
    await pg.fill('.tnbloc textarea.tn-src', 'Un **ressort** : <b>x</b>\n\n$$ m\\,\\ddot{x} = -k\\,x $$\n\n- voir [le site](https://ferrucci-lab.com)\n- et [ceci](javascript:alert(1))'); await wait(150);
    let c = await card();
    ok('Text: what is typed shows on the card at once — bold, a centred equation, a list', /<b class="tn-t">Le modèle<\/b>/.test(c.html) && /<b>ressort<\/b>/.test(c.html) && /class="tn-eq"><span class="katex-display">/.test(c.html) && /<ul><li>/.test(c.html), c.html.slice(0, 300));
    ok('Text: HTML typed in a note is text, a link goes to https only and opens apart', /&lt;b&gt;x&lt;\/b&gt;/.test(c.html) && await ev(() => { const a = [...document.querySelectorAll('#cv .tn a')]; return a.length === 1 && a[0].href === 'https://ferrucci-lab.com/' && a[0].target === '_blank' && /noopener/.test(a[0].rel); }));
    ok('Text: typing computes nothing, and reports nothing', await ev(() => document.querySelector('#stat').className + '|' + document.querySelector('#stat .tx').textContent) === st0);
    // one text per language
    await pg.click('.tnbloc [data-tn-lang=en]'); await wait(100);
    ok('Text: another language starts empty, and the card shows the text of the first until it is written', await pg.inputValue('.tnbloc textarea.tn-src') === '' && /ressort/.test((await card()).html));
    await pg.fill('.tnbloc textarea.tn-src', 'A **spring**.'); await wait(120);
    ns = await notes();
    ok('Text: each language keeps its own text', ns[0].text.en === 'A **spring**.' && /ressort/.test(ns[0].text.fr) && /<b>spring<\/b>/.test((await card()).html), ns[0].text);
    await pg.click('.tnbloc [data-tn-lang=fr]'); await wait(100);
    // the buttons of the form
    await pg.fill('.tnbloc textarea.tn-src', 'abc'); await ev(() => { const t = document.querySelector('.tnbloc textarea.tn-src'); t.focus(); t.setSelectionRange(0, 3); });
    await pg.click('.tnbloc [data-tn-tool=b]'); await wait(80);
    ok('Text: the button « bold » wraps the selection, which stays selected', await pg.inputValue('.tnbloc textarea.tn-src') === '**abc**' && await ev(() => { const t = document.querySelector('.tnbloc textarea.tn-src'); return document.activeElement === t && t.selectionStart === 2 && t.selectionEnd === 5; }));
    await pg.fill('.tnbloc textarea.tn-src', ''); await pg.click('.tnbloc [data-tn-tool=eq]'); await wait(80);
    ok('Text: the button « equation » on an empty line writes a centred one', /^\$\$ .+ \$\$$/.test(await pg.inputValue('.tnbloc textarea.tn-src')) && /katex-display/.test((await card()).html));
    await pg.fill('.tnbloc textarea.tn-src', 'Un **ressort** de raideur $k$.'); await wait(100);
    // undo: what is typed in a row is one step
    await ev(() => BQ.app.action('undo')); await wait(120);
    ok('Text: undo takes back what was typed last, in one step', (await notes())[0].text.fr !== 'Un **ressort** de raideur $k$.' && (await notes()).length === 1);
    await ev(() => BQ.app.action('redo')); await wait(120);
    ok('Text: and redo brings it back', (await notes())[0].text.fr === 'Un **ressort** de raideur $k$.');
    // moved with the mouse, on the grid; its width by its right edge
    c = await card(); const n0 = (await notes())[0];
    await drag([c.x + 60, c.y + 16], [c.x + 60 + 83, c.y + 16 + 47]);
    let n1 = (await notes())[0], c1 = await card();
    ok('Text: dragged by its title, it moves on the grid of the diagram', n1.x % 10 === 0 && n1.y % 10 === 0 && Math.abs(c1.x - c.x - 83) < 8 && Math.abs(c1.y - c.y - 47) < 8 && (n1.x !== n0.x || n1.y !== n0.y), [n0, n1]);
    const edge = await ev(() => { const r = document.querySelector('#cv .tn [data-tn-act=resize]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await drag(edge, [edge[0] + 90, edge[1]]);
    const n2 = (await notes())[0];
    ok('Text: its right edge sets its width', n2.w > n1.w + 60 && n2.w % 10 === 0 && Math.abs((await card()).w - c1.w - 90) < 14, [n1.w, n2.w]);
    await ev(() => BQ.app.action('undo')); await wait(100);
    ok('Text: a change of width is undone', (await notes())[0].w === n1.w);
    // it follows the view
    const v0 = await ev(() => BQ.editor.view()), p0 = await card();
    await pg.mouse.move(p0.x + 40, p0.y + 60); await pg.mouse.wheel(0, -240); await wait(200);
    const v1 = await ev(() => BQ.editor.view()), p1 = await card();
    ok('Text: the wheel over a note zooms the diagram, and the note with it', v1.k > v0.k * 1.05 && Math.abs(p1.w / p0.w - v1.k / v0.k) < 0.02, [v0.k, v1.k, p0.w, p1.w]);
    await ev(() => BQ.editor.fit()); await wait(200);
    ok('Text: a diagram of notes only is brought into view whole', await ev(() => { const r = document.querySelector('#cv .tn').getBoundingClientRect(), c = document.querySelector('#cv').getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom; }));
    // folded into an icon, and back
    await pg.click('#cv .tn [data-tn-act=fold]'); await wait(120);
    c = await card();
    ok('Text: its button folds it into an icon with its title', c.cls === 'tn min sel' && c.w < 80 && Math.abs(c.w - c.h) < 1 && /tn-lab[^>]*>Le modèle</.test(c.html) && (await notes())[0].open === undefined, c);
    await pg.click('#cv .tn [data-tn-act=unfold]'); await wait(120);
    ok('Text: a click on the icon unfolds it', (await card()).cls === 'tn open sel' && /ressort/.test((await card()).html));
    await pg.click('#cv .tn [data-tn-act=fold]'); await wait(100);
    c = await card(); await drag([c.x + 14, c.y + 14], [c.x + 14 + 60, c.y + 14 + 30]);
    ok('Text: the icon is dragged too, and a drag does not unfold it', (await card()).cls === 'tn min sel' && (await notes())[0].x !== n1.x);
    await pg.click('#cv .tn [data-tn-act=unfold]'); await wait(100);
    // the title bar: a click folds, a press that drags or is held does not (asked by Franco, 1/1/2027)
    const bar = async () => { const r = await ev(() => { const r = document.querySelector('#cv .tn .tn-t').getBoundingClientRect(); return [r.left + 25, r.top + r.height / 2]; }); return r; };
    const cls = async () => (await card()).cls;
    await wait(450); await pg.mouse.click(...await bar()); await wait(120);
    ok('Text: a click on the title bar folds the note', await cls() === 'tn min sel', await cls());
    await wait(450); await pg.click('#cv .tn .tn-lab'); await wait(120);
    ok('Text: a click on the title of the icon unfolds it', await cls() === 'tn open sel', await cls());
    await wait(450); let b = await bar(); const nb = (await notes())[0];
    await drag(b, [b[0] + 60, b[1] + 40]);
    ok('Text: a drag by the title bar moves the note and leaves it unfolded', await cls() === 'tn open sel' && (await notes())[0].x !== nb.x, await cls());
    b = await bar(); await pg.mouse.move(...b); await pg.mouse.down(); await wait(650); await pg.mouse.up(); await wait(100);
    ok('Text: the title bar held without moving does not fold it', await cls() === 'tn open sel', await cls());
    await pg.mouse.dblclick(...await bar()); await wait(120);
    ok('Text: a double click on the title bar folds it once', /^tn min/.test(await cls()), await cls());
    await wait(450); await pg.dblclick('#cv .tn [data-tn-act=unfold]'); await wait(120);
    ok('Text: a double click on the icon unfolds it once', await cls() === 'tn open sel', await cls());
    await pg.click('#cv .tn [data-tn-act=edit]'); await wait(100);
    ok('Text: the pencil in the title bar still edits', await cls() === 'tn open sel' && await ev(() => document.activeElement.matches('.tnbloc textarea.tn-src')));
    // « unfolded when the file is opened »
    await ev(() => BQ.app.openNote(BQ.app.S.model.notes[0].id)); await wait(100);
    ok('Text: the box « unfolded when the file is opened » is ticked for a new note', await pg.isChecked('.tnbloc [data-tn-f=open]'));
    await pg.uncheck('.tnbloc [data-tn-f=open]'); await wait(100);
    ok('Text: unticked, the note is saved as one that opens folded — and stays as it is on screen', (await notes())[0].open === false && (await card()).cls === 'tn open sel');
    // a block added beside it: the note takes no part in the diagram
    await pal('src', 0);
    ok('Text: while a block is being put down, the notes let the pointer through', await ev(() => document.querySelector('#cv .tn-layer').classList.contains('pass') && getComputedStyle(document.querySelector('#cv .tn')).pointerEvents === 'none'));
    await pg.keyboard.press('Escape'); await wait(80);
    ok('Text: and take it again after', await ev(() => { BQ.editor.render(); return !document.querySelector('#cv .tn-layer').classList.contains('pass'); }));
    // saved with the diagram: the file, the share link, another tab
    const link = await ev(() => BQ.app.shareLink());
    const back = await ev(async (link) => { location.hash = link.split('#')[1]; const m = await BQ.app.fromHash(); history.replaceState(null, '', location.href.split('#')[0]); return BQ.app.normalize(m).notes; }, link);
    ok('Text: the share link carries the notes', JSON.stringify(back) === JSON.stringify(await notes()), back);
    ok('Text: a note read from a file keeps only what a note may hold', await ev(() => { const m = BQ.app.normalize({ blocks: [], wires: [], notes: [{ id: 'n1', x: 12.4, y: 7, w: 5000, title: { fr: 'a', zz: 'b' }, text: 'c', open: false, onclick: 'x' }, 'junk'] }); return JSON.stringify(m.notes) === JSON.stringify([{ id: 'n1', x: 12, y: 7, w: 720, title: { fr: 'a' }, text: 'c', open: false }]); }));
    // duplicate, delete, with the keys
    await ev(() => { document.activeElement.blur(); BQ.app.select({ n: BQ.app.S.model.notes[0].id }); }); await wait(60);
    await pg.keyboard.press('Control+d'); await wait(120);
    ns = await notes();
    ok('Text: Ctrl+D duplicates the selected note, beside it', ns.length === 2 && ns[1].id !== ns[0].id && ns[1].text.fr === ns[0].text.fr && (ns[1].x !== ns[0].x || ns[1].y !== ns[0].y) && await ev(() => BQ.app.S.sel[0].n === BQ.app.S.model.notes[1].id));
    await pg.keyboard.press('Delete'); await wait(120);
    ok('Text: Delete removes it', (await notes()).length === 1);
    await ev(() => BQ.app.action('undo')); await wait(100);
    ok('Text: and undo brings it back', (await notes()).length === 2);
    await ev(() => BQ.app.action('undo')); await wait(100);
    // the language of the page: the card follows
    await pg.click('[data-lang=en]'); await wait(200);
    ok('Text: in English the card shows the English text, and the title of the language that has one', /<b>spring<\/b>/.test((await card()).html) && /Le modèle/.test((await card()).html));
    await pg.click('[data-lang=es]'); await wait(200);
    ok('Text: in a language without a text of its own, the first one written', /spring|ressort/.test((await card()).html));
    await pg.click('[data-lang=fr]'); await wait(200);
    // the examples: explained by notes
    await pg.goto(URL + '?ex=msd'); await wait(900);
    ok('Text: the first example opens with its explanation unfolded and « À essayer » folded', await ev(() => { const n = BQ.app.S.model.notes, c = [...document.querySelectorAll('#cv .tn')]; return n.length === 2 && c.length === 2 && c[0].classList.contains('open') && c[1].classList.contains('min') && !!c[0].querySelector('.katex-display') && /À essayer/.test(c[1].textContent); }));
    ok('Text: the notes of an example are inside the view, clear of the blocks', await ev(() => { const cv = document.querySelector('#cv').getBoundingClientRect(), bs = [...document.querySelectorAll('#diag [data-b] .shape')].map((e) => e.getBoundingClientRect()); return [...document.querySelectorAll('#cv .tn')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= cv.left && r.right <= cv.right && r.top >= cv.top && r.bottom <= cv.bottom && !bs.some((b) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top); }); }));
    ok('Text: the simulation of the example is what it was', await ev(() => { const r = BQ.app.shown(); return !!(r && r.res && r.res.t.length > 10) && !/err|bad|warn/.test(document.querySelector('#stat').className); }), await ev(() => document.querySelector('#stat').className));
    await pg.click('#cv .tn.min [data-tn-act=unfold]'); await wait(150);
    ok('Text: « À essayer » unfolds over the diagram at a click', await ev(() => document.querySelectorAll('#cv .tn.open').length === 2));
    await pg.goto(URL + '?ex=msd'); await wait(700);
    ok('Text: what was unfolded is not saved — opened again, the example is as it was written', await ev(() => document.querySelectorAll('#cv .tn.open').length === 1));
    // a phone: the notes are a row of chips over the top of the diagram — which keeps all its room — and a note is
    // read as a sheet under them
    await pg.setViewportSize({ width: 393, height: 760 }); await pg.goto(URL + '?ex=msd'); await wait(900);
    ok('Text, phone: the notes of an example are chips with their titles, big enough for a finger, none on the diagram', await ev(() => { const c = [...document.querySelectorAll('#cv .tn-sheet .tn-chip')]; return c.length === 2 && c.every((e) => e.getBoundingClientRect().height >= 30 && e.getBoundingClientRect().width >= 60) && /Le modèle/.test(c[0].textContent) && /À essayer/.test(c[1].textContent) && !document.querySelector('#cv .tn-layer .tn') && !document.querySelector('#cv .tn-sheet .tn-b'); }), await ev(() => [...document.querySelectorAll('#cv .tn-sheet .tn-chip')].map((e) => e.textContent)));
    ok('Text, phone: the chips are clear of the state of the simulation, of the button « Tracés » and of the blocks', await ev(() => { const R = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; const cs = [...document.querySelectorAll('#cv .tn-sheet .tn-chip')].map(R), others = [...document.querySelectorAll('#cv .statrow button, #cv #plotsBtn, #cv .zoomb button, #diag [data-b] .shape')].filter((e) => e.getBoundingClientRect().width).map(R); return cs.every((c) => !others.some((q) => hit(c, q))); }));
    // (the most it may lose: the height of that row, on what the canvas has — see fitOnce in js/editor.js)
    const kPhone = await ev(() => BQ.editor.view().k), kRow = await ev(() => { const h = document.getElementById('diag').getBoundingClientRect().height - 58; return (h - Math.max(46, BQ.notes.topClear())) / (h - 46); });
    await ev(() => { const m = JSON.parse(JSON.stringify(BQ.app.S.model)); m.notes = []; BQ.app.S.model.notes = []; BQ.editor.render(); BQ.editor.fit(); }); await wait(150);
    ok('Text, phone: the diagram is as large as without its notes, but for the height of the row of chips', await ev(([k, q]) => { const k0 = BQ.editor.view().k; return k <= k0 + 1e-6 && k >= q * k0 - 0.004; }, [kPhone, kRow]) && kRow > 0.75, [kPhone, kRow, await ev(() => BQ.editor.view().k)]);
    await pg.goto(URL + '?ex=msd'); await wait(900);
    await pg.click('#cv .tn-sheet .tn-chip >> nth=0'); await wait(200);
    ok('Text, phone: a tap on a chip shows the note over the top of the diagram, as wide as the screen but for the zoom buttons', await ev(() => { const s = document.querySelector('#cv .tn-sheet'), card = s && s.querySelector('.tn.open'), cv = document.querySelector('#cv').getBoundingClientRect(); if (!card) return false; const r = card.getBoundingClientRect(), d = s.querySelector('.tn-dock').getBoundingClientRect(), z = document.querySelector('#cv .zoomb').getBoundingClientRect(); return r.width > cv.width - 80 && r.right <= z.left && r.top >= d.bottom && r.bottom <= cv.bottom && !!card.querySelector('.katex') && s.querySelectorAll('.tn-chip[data-tn-on]').length === 1; }));
    ok('Text, phone: the panel goes down to leave it room, and the diagram is brought into view under the note', await ev(() => { const card = document.querySelector('#cv .tn-sheet .tn.open').getBoundingClientRect(), cv = document.querySelector('#cv').getBoundingClientRect(), bs = [...document.querySelectorAll('#diag [data-b] .shape')].map((e) => e.getBoundingClientRect()); return BQ.app.S.sheet === 'min' && bs.length > 3 && bs.every((b) => b.top >= card.bottom && b.bottom <= cv.bottom && b.left >= cv.left && b.right <= cv.right); }), await ev(() => BQ.app.S.sheet));
    await pg.click('#cv .tn-sheet .tn-chip >> nth=1'); await wait(200);
    ok('Text, phone: another chip shows the other note — one at a time', await ev(() => { const s = document.querySelector('#cv .tn-sheet'); return s.querySelectorAll('.tn.open').length === 1 && /À essayer/.test(s.querySelector('.tn.open .tn-t').textContent) && s.querySelector('.tn-chip[data-tn-on]') === s.querySelectorAll('.tn-chip')[1]; }));
    await pg.click('#cv .tn-sheet .tn-chip >> nth=1'); await wait(200);
    ok('Text, phone: the chip of the note that is read puts it away', await ev(() => !document.querySelector('#cv .tn-sheet .tn.open') && !document.querySelector('#cv .tn-sheet .tn-chip[data-tn-on]')));
    await pg.click('#cv .tn-sheet .tn-chip >> nth=0'); await wait(150);
    await pg.click('#cv .tn-sheet .tn.open [data-tn-act=fold]'); await wait(150);
    ok('Text, phone: and so does the button of the note', await ev(() => !document.querySelector('#cv .tn-sheet .tn.open') && document.querySelectorAll('#cv .tn-sheet .tn-chip').length === 2));
    await pg.click('#cv .tn-sheet .tn-chip >> nth=0'); await wait(500);
    await pg.click('#cv .tn-sheet .tn.open .tn-t'); await wait(150);
    ok('Text, phone: and a tap on its title bar', await ev(() => !document.querySelector('#cv .tn-sheet .tn.open')));
    ok('Text, phone: the note put away, the diagram takes the whole height again', await ev(() => { const d = document.querySelector('#cv .tn-dock').getBoundingClientRect(), cv = document.querySelector('#cv').getBoundingClientRect(), bs = [...document.querySelectorAll('#diag [data-b] .shape')].map((e) => e.getBoundingClientRect()), top = Math.min(...bs.map((b) => b.top)), bot = Math.max(...bs.map((b) => b.bottom)); return top >= d.bottom && Math.abs((top + bot) / 2 - (d.bottom + cv.bottom - 58) / 2) < 60; }));
    // (the panel half-way up with the plots: the diagram is too low for the row and the blocks under it)
    await ev(() => { const S = BQ.app.S; S.tab = 'plots'; S.sheet = 'half'; BQ.app.refresh(); BQ.editor.fit(); }); await wait(300);
    ok('Text, phone: with too little height for the diagram under them, the chips are put away — none lies over a block', await ev(() => { const cv = document.getElementById('cv'), s = document.querySelector('#cv .tn-sheet'), R = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; const cs = [...s.querySelectorAll('.tn-chip')].filter((e) => e.offsetWidth).map(R), bs = [...document.querySelectorAll('#diag [data-b] .shape')].map(R); return cv.clientHeight < 240 ? cs.length === 0 : cs.every((c) => !bs.some((b) => hit(c, b))); }), await ev(() => document.getElementById('cv').clientHeight));
    await ev(() => { BQ.app.S.sheet = 'min'; BQ.app.refresh(); BQ.editor.fit(); }); await wait(300);
    ok('Text, phone: and they are back with the panel down', await ev(() => [...document.querySelectorAll('#cv .tn-sheet .tn-chip')].filter((e) => e.offsetWidth).length === 2));
    await pg.setViewportSize(vp0);
  }
  // ---- a diagram written elsewhere, by hand or by an AI assistant (js/reader.js, llms.txt): the text handed to
  //      an assistant, a text pasted, what could not be read
  {
    await pg.goto(URL + '?ex=rc&lang=en'); await wait(900);
    const menu = async (act) => { await ev((a) => BQ.app.action(a), act); await wait(150); };
    // the clipboard of the test: what the page copies is kept, and given back when it reads
    await ev(() => { window._clip = ''; window._clipNo = false; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { window._clip = x; }, readText: async () => { if (window._clipNo) throw new Error('no'); return window._clip; } } }); });
    const aiOpen = async () => { await ev(() => BQ.app.closeModal()); await pg.click('#aiBtn'); await pg.waitForFunction(() => { const b = document.querySelector('#mbox [data-act="aicopy:new"]'); return b && !b.disabled; }, null, { timeout: 5000 }).catch(() => {}); };
    ok('AI: not in the menu, but a button of its own in the bar, with the two sparkles of unditas', await (async () => { await pg.click('[data-menu=main]'); await wait(80); const r = await ev(() => { const acts = [...document.querySelectorAll('#menu [data-act]')].map((b) => b.dataset.act), b = document.querySelector('#aiBtn'), g = b.querySelector('svg'), q = b.getBoundingClientRect(), mb = document.querySelector('.menub').getBoundingClientRect(); return !acts.includes('ai') && !acts.includes('paste') && acts.includes('share') && g.querySelectorAll('path').length === 2 && g.querySelectorAll('stop').length === 3 && /^url\(#aiGrad\d+\)$/.test(g.querySelector('path').getAttribute('fill')) && q.width >= 34 && q.right <= mb.left && b.getAttribute('aria-label') === 'Use your AI with Bloquitos'; }); await pg.keyboard.press('Escape'); return r; })());
    await aiOpen();
    const w0 = await ev(() => { const M = document.getElementById('modal'), S = [...document.querySelectorAll('#mbox .aistp')]; return { open: !M.hidden, blur: M.classList.contains('blur') && /blur/.test(getComputedStyle(M).backdropFilter || getComputedStyle(M).webkitBackdropFilter || ''), title: document.querySelector('#mbox h2').textContent, sub: document.querySelector('#mbox .aisub').textContent, steps: S.map((x) => x.querySelector('h3').textContent), now: S.map((x) => x.classList.contains('now')), copy: [...document.querySelectorAll('#mbox [data-act^="aicopy:"]')].map((b) => b.textContent + (b.disabled ? '!' : '')), back: [...S[1].querySelectorAll('button')].map((b) => b.textContent), links: document.querySelectorAll('#mbox .aishort a').length, box: !!document.querySelector('#mbox textarea, #mbox input') }; });
    ok('AI: the window, over the diagram blurred — it says that the AI is the person\'s own, and has two steps: copy the instructions, bring back the answer', w0.open && w0.blur && w0.title === 'Use your AI with Bloquitos' && /^Bloquitos has no AI of its own, but it gives yours the instructions/.test(w0.sub) && JSON.stringify(w0.steps) === '["Copy the instructions","Bring back its answer"]' && w0.now[0] && !w0.now[1], w0);
    ok('AI: step 1 offers the instructions for a new diagram or with the one that is open; step 2, to paste the answer or to open a file; nothing to type in, no link out yet', JSON.stringify(w0.copy) === '["For a new one","With my diagram"]' && JSON.stringify(w0.back) === '["Paste the answer","Open a file…"]' && w0.links === 0 && !w0.box, w0);
    ok('AI, dark theme: the window stands out from what is behind — an edge, and a ground that is not the panels\' own', await ev(() => { const H = document.documentElement, was = H.classList.contains('dark'); H.classList.add('dark'); const b = getComputedStyle(document.querySelector('#mbox')), r = b.borderTopWidth === '1px' && b.borderTopColor !== b.backgroundColor && b.backgroundColor !== 'rgb(17, 22, 36)' && getComputedStyle(H).getPropertyValue('--panel').trim() === '#111624'; if (!was) H.classList.remove('dark'); return r; }));
    ok('AI: the guide served beside the page is the one of the repository', await ev(async () => (await (await fetch('llms.txt')).text()).length) === require('fs').readFileSync(require('path').join(__dirname, '../llms.txt'), 'utf8').length);
    await pg.click('#mbox [data-act="aicopy:new"]'); await wait(250);
    const w1 = await ev(() => { const S = [...document.querySelectorAll('#mbox .aistp')], tx = window._clip; return { guide: /^# Bloquitos: guide for AI assistants/.test(tx) && /\| `integ` \|/.test(tx) && /## Before you answer/.test(tx), end: tx.slice(-80), noDiagram: !/## The diagram I am working on/.test(tx), done: S[0].classList.contains('done') && S[0].querySelector('.ain').textContent === '✓', said: (document.querySelector('#aiOk') || {}).textContent, did: [...document.querySelectorAll('#mbox [data-act^="aicopy:"]')].map((b) => b.classList.contains('did')), now2: S[1].classList.contains('now') && S[1].querySelector('[data-act=aipaste]').classList.contains('pri'), links: [...document.querySelectorAll('#mbox .aishort a')].map((a) => a.textContent + ' ' + a.href + ' ' + a.target + ' ' + a.rel), toast: document.querySelector('#toast').classList.contains('on') }; });
    ok('AI, « For a new one »: the guide is copied, ending with the line where the person writes what they want', w1.guide && w1.noDiagram && /What I want to model: $/.test(w1.end), w1);
    ok('AI: once copied, step 1 is ticked and says what to do next (paste it in the AI, and ask), in the window and not in a passing notice', w1.done && /^Copied\. Paste it in your AI/.test(w1.said) && w1.did[0] && !w1.did[1] && !w1.toast, w1);
    ok('AI: … step 2 becomes the one to do, and three shortcuts open an AI in another tab for who has none open', w1.now2 && JSON.stringify(w1.links) === JSON.stringify(['Claude https://claude.ai/new _blank noopener', 'ChatGPT https://chatgpt.com/ _blank noopener', 'Gemini https://gemini.google.com/app _blank noopener']), w1.links);
    const tabsA = await ev(() => BQ.app.tabs.length);
    await pg.click('#mbox [data-act=aipaste]'); await wait(300);
    ok('AI, « Paste the answer » while the clipboard still holds the instructions: said, and nothing opens (not the example of the guide)', await ev((n) => BQ.app.tabs.length === n && !!document.querySelector('#mbox .aistp') && document.querySelector('#toast').textContent === 'The clipboard still holds the instructions: copy the answer of your AI first.', tabsA));
    await pg.click('#mbox [data-act="aicopy:mine"]'); await wait(250);
    const ai = await ev(() => { const A = BQ.app, tx = window._clip, at = tx.lastIndexOf('```json\n'); let m = null; try { m = JSON.parse(tx.slice(at + 8, tx.indexOf('\n```', at))); } catch (e) { /* */ } return { guide: /^# Bloquitos: guide for AI assistants/.test(tx) && /\| `integ` \|/.test(tx), same: !!m && m.app === 'bloquitos' && m.blocks.length === A.S.model.blocks.length && m.wires.length === A.S.model.wires.length && m.params === A.S.model.params, says: /## What the app reports about it\n\nNo error and no warning: it runs\.\n/.test(tx), end: tx.slice(-60), did: [...document.querySelectorAll('#mbox [data-act^="aicopy:"]')].map((b) => b.classList.contains('did')) }; });
    ok('AI, « With my diagram »: the guide, then the diagram that is open as JSON, what the app reports about it, and the line for the question', ai.guide && ai.same && ai.says && /My question, or what I want changed: $/.test(ai.end) && !ai.did[0] && ai.did[1], ai);
    // a diagram with an error and units that do not agree: the app's own words go with it
    ok('AI: what the app reports goes with the diagram — an error with its block, the units that do not agree', await ev(() => { const A = BQ.app, keep = JSON.stringify(A.S.model); const m = JSON.parse(keep); m.params = 'm = 2 [kg]\nv0 = 3 [m/s]'; m.blocks = [{ id: 'a', type: 'src', x: 40, y: 40, p: { kind: 'constante', C: 'm' } }, { id: 'b', type: 'src', x: 40, y: 140, p: { kind: 'constante', C: 'v0' } }, { id: 's', type: 'sum', x: 200, y: 80, p: {} }, { id: 'g', type: 'gain', x: 330, y: 80, p: { k: 'nope' } }]; m.wires = [{ id: 'w1', from: ['a', 0], to: ['s', 0] }, { id: 'w2', from: ['b', 0], to: ['s', 1] }, { id: 'w3', from: ['s', 0], to: ['g', 0] }]; m.plots = []; A.load(m); const tx = A.aiTextOf('mine', ''), says = A.aiSays(); A.load(JSON.parse(keep)); return says.some((l) => /^error, block "g"/.test(l)) && says.some((l) => /^units, block "s"/.test(l) && /kg/.test(l)) && says.every((l) => tx.includes('- ' + l)) && !/No error and no warning/.test(tx) && { says }; }));
    await aiOpen();
    ok('AI: the window comes back as it was left — copied, step 2 to do — for who returns from their AI', await ev(() => { const S = [...document.querySelectorAll('#mbox .aistp')]; return S[0].classList.contains('done') && S[1].classList.contains('now') && !!document.querySelector('#aiOk'); }));
    ok('AI, « Open a file… »: the window closes and the file is asked for', await ev(() => new Promise((res) => { const f = document.getElementById('fileIn'); let hit = false; const h = (e) => { hit = true; e.preventDefault(); }; f.addEventListener('click', h, { once: true }); document.querySelector('#mbox [data-act=aifile]').click(); setTimeout(() => { f.removeEventListener('click', h); res(hit && document.getElementById('modal').hidden); }, 150); })));
    await aiOpen();
    // what an assistant answers: words, a code block, and mistakes in the diagram
    const tabs0 = await ev(() => BQ.app.tabs.length);
    const answer = 'Here is the diagram you asked for:\n```json\n' + JSON.stringify({ app: 'bloquitos', v: 1, name: 'From an assistant', nid: 50, params: 'k = 2 [N/m]', blocks: [
      { id: 'u', type: 'src', x: 40, y: 80, p: { kind: 'sinus', A: 2 } }, { id: 'st', type: 'step', x: 40, y: 200, p: {} }, { id: 'g', type: 'gain', x: 170, y: 80, p: { k: 'k', gain: '3' } },
      { id: 'sa', type: 'sat', x: 290, y: 80, p: { hi: 1.5, lo: 0 } }, { id: 'i', type: 'integ', x: 410, y: 80 }],
    wires: [{ id: 'w1', from: ['u', 0], to: ['g', 0] }, { id: 'w2', from: ['g', 0], to: ['sa', 0] }, { id: 'w3', from: ['sa', 0], to: ['i', 0] }, { id: 'w4', from: ['st', 0], to: ['i', 0] }, { id: 'w5', from: ['zz', 0], to: ['g', 0] }],
    plots: [{ id: 'p1', type: 'time', sigs: ['u:0', 'sa:0', 'i:0', 'nope:0'] }], sim: { tEnd: 3 } }, null, 1) + '\n```\nTell me if {something} is wrong.';
    await ev((a) => { window._clip = a; }, answer); await pg.click('#mbox [data-act=aipaste]'); await wait(900);
    const rd = await ev(() => { const A = BQ.app, r = A.shown(), sg = A.signals(), sa = sg.find((q) => q.block === 'sa'); const Y = r && r.res && sa ? r.res.Y[sa.idx] : null; return { tabs: A.tabs.length, name: A.S.model.name, blocks: A.S.model.blocks.map((b) => b.id), wires: A.S.model.wires.map((w) => w.id), items: [...document.querySelectorAll('.rdlist li')].map((x) => x.textContent), title: (document.querySelector('#mbox h2') || {}).textContent, simulated: !!(r && r.res), satMin: Y ? Math.min(...Y) : null, satMax: Y ? Math.max(...Y) : null, sigs: A.S.model.plots[0].sigs, copy: A._findsText }; });
    ok('« Paste the answer »: the diagram in the middle of the message, read from the clipboard, opens in a tab of its own', rd.tabs === tabs0 + 1 && rd.name === 'From an assistant', rd);
    ok('pasted text: what could not be read is left out — the unknown block and its wire, the wire from nowhere, the signal that does not exist', JSON.stringify(rd.blocks) === '["u","g","sa","i"]' && JSON.stringify(rd.wires) === '["w1","w2","w3"]' && JSON.stringify(rd.sigs) === '["u:0","sa:0","i:0"]', rd);
    ok('pasted text: … and said, one line each, in the language of the page', rd.title === 'Opened — 5 things could not be read' && rd.items.length === 5 && /type “step” does not exist/.test(rd.items[0]) && rd.items.some((x) => /parameter “gain” does not exist/.test(x)) && rd.items.some((x) => /block “st” does not exist/.test(x)) && rd.items.some((x) => /block “zz” does not exist/.test(x)) && rd.items.some((x) => /signal “nope:0” does not exist/.test(x)), rd.items);
    ok('pasted text: the list can be copied back to whoever wrote the diagram', /^Bloquitos opened the diagram, but could not read this:\n- /.test(rd.copy) && rd.copy.split('\n').length === 6);
    ok('pasted text: what was left out of the file is completed — the source with one field runs, the saturation keeps its two limits (0 and 1.5)', rd.simulated && Math.abs(rd.satMin) < 1e-6 && Math.abs(rd.satMax - 1.5) < 1e-6, [rd.simulated, rd.satMin, rd.satMax]);
    await pg.click('#mbox [data-act=closemodal]'); await wait(100);
    // a link pasted; a text that is nothing
    const link = await ev(async () => { BQ.app.switchTab(0); return BQ.app.shareLink(); }); await wait(200);
    const tabs1 = await ev(() => BQ.app.tabs.length);
    await aiOpen();
    ok('AI: after an answer was opened, the window starts again at step 1', await ev(() => { const S = [...document.querySelectorAll('#mbox .aistp')]; return S[0].classList.contains('now') && !S[1].classList.contains('now') && !document.querySelector('#aiOk'); }));
    await ev((l) => { window._clip = 'look at this: ' + l + ' (my circuit)'; }, link); await pg.click('#mbox [data-act=aipaste]'); await wait(800);
    ok('« Paste the answer »: a link of the app opens too, without a word when all of it is read', await ev((n) => BQ.app.tabs.length === n + 1 && document.getElementById('modal').hidden && BQ.app.S.model.blocks.length === BQ.app.tabs[0].model.blocks.length, tabs1));
    await aiOpen(); await ev(() => { window._clip = 'hello, this is not a diagram'; }); await pg.click('#mbox [data-act=aipaste]'); await wait(300);
    ok('« Paste the answer », nothing to open in the clipboard — it is said, and the window where a text is pasted by hand opens with that text', await ev((n) => BQ.app.tabs.length === n + 1 && !!document.querySelector('#pasteBox') && document.querySelector('#pasteBox').value.startsWith('hello') && document.querySelector('#toast').textContent === 'This file is not a Bloquitos diagram.', tabs1));
    await pg.fill('#pasteBox', ''); await pg.click('#mbox [data-act=pasteopen]'); await wait(150);
    ok('pasted text: an empty box does nothing', await ev(() => !!document.querySelector('#pasteBox')));
    await pg.fill('#pasteBox', 'see ' + link); await pg.click('#mbox [data-act=pasteopen]'); await wait(800);
    ok('pasted by hand: what is put right in the box opens', await ev((n) => BQ.app.tabs.length === n + 2 && document.getElementById('modal').hidden, tabs1));
    await aiOpen(); await ev(() => { window._clipNo = true; }); await pg.click('#mbox [data-act=aipaste]'); await wait(300);
    ok('« Paste the answer » where the browser does not let the clipboard be read: said, and the box to paste by hand opens, empty', await ev(() => { const b = document.querySelector('#pasteBox'); return !!b && b.value === '' && document.getElementById('modal').classList.contains('blur') && document.querySelector('#toast').textContent === 'The browser does not let the clipboard be read: paste by hand.'; }));
    await pg.click('#mbox [data-act=ai]'); await wait(200);
    ok('… and « Back » returns to the window of the AI', await ev(() => !document.querySelector('#pasteBox') && document.querySelectorAll('#mbox .aistp').length === 2));
    await ev(() => BQ.app.closeModal());
    // share by link: the button copies, the link is not shown; where the browser refuses, it appears, selected
    const shareSt = () => ev(() => { const b = document.querySelector('#shareUrl'), w = document.querySelector('#mbox'); return { shown: b.offsetHeight > 0, link: b.value, sel: document.activeElement === b && b.selectionEnd - b.selectionStart === b.value.length, text: w.innerText, qr: !!w.querySelector('.qr svg'), white: w.querySelectorAll('.qr').length, toast: document.querySelector('#toast').textContent }; });
    await ev(() => BQ.app.action('share')); await pg.waitForFunction(() => (document.querySelector('#qr') || {}).childElementCount, null, { timeout: 5000 }).catch(() => {});
    const sh0 = await shareSt(); await pg.click('#mbox [data-act=copylink]'); await wait(100); const sh1 = await shareSt();
    ok('share: no text of the link, no count of characters; the QR code, and the button that copies', !sh0.shown && !/http|characters/.test(sh0.text) && sh0.qr && !sh1.shown && sh1.toast === 'Copied' && /#m=/.test(sh1.link) && await ev(() => window._clip) === sh1.link, [sh0, sh1]);
    await ev(() => { window._wt = navigator.clipboard.writeText; window._ec = document.execCommand; navigator.clipboard.writeText = async () => { throw new Error('no'); }; document.execCommand = () => false; });
    await pg.click('#mbox [data-act=copylink]'); await wait(100); const sh2 = await shareSt();
    ok('share, the browser refuses to copy: said, and the link appears, selected', sh2.shown && sh2.sel && sh2.toast === 'The browser refused to copy.', sh2);
    await ev(() => { navigator.clipboard.writeText = window._wt; document.execCommand = window._ec; BQ.app.shareWindow({ url: 'https://x.y/#m=' + 'a'.repeat(3300), title: 'T', note: 'N' }); }); await wait(200);
    const sh3 = await shareSt(); ok('share, a link too long for a QR code: a line of text, no white band', !sh3.qr && !sh3.white && /Link too long for a QR code/.test(sh3.text), sh3);
    await ev(() => BQ.app.closeModal());
    // a link that holds a diagram with a mistake: opened, and the list is shown as the page starts
    const code = 'j' + Buffer.from(JSON.stringify({ app: 'bloquitos', v: 1, name: 'By link', blocks: [{ id: 'a', type: 'src', x: 40, y: 80, p: { kind: 'constante' } }, { id: 'b', type: 'integrator', x: 160, y: 80 }, { id: 'c', type: 'integ', x: 160, y: 160 }], wires: [{ from: ['a', 0], to: ['c', 0] }] })).toString('base64url');
    await pg.goto('about:blank'); await pg.goto(URL + '?lang=en#m=' + code); await wait(1000);
    ok('a link whose diagram has a mistake: it opens, and what was left out is listed', await ev(() => BQ.app.S.model.name === 'By link' && BQ.app.S.model.blocks.length === 2 && document.querySelectorAll('.rdlist li').length === 1 && /type “integrator” does not exist/.test(document.querySelector('.rdlist li').textContent) && !!BQ.app.shown().res));
    await ev(() => BQ.app.closeModal());
    // a file
    await ev(() => BQ.app.open(JSON.stringify({ app: 'bloquitos', blocks: [{ id: 'q', type: 'gain', x: 0, y: 0, p: { K: '2' } }], wires: [] }))); await wait(300);
    ok('a file: the same reading (a parameter that does not exist is said)', await ev(() => document.querySelectorAll('.rdlist li').length === 1 && /parameter “K” does not exist — ignored\. Parameters: k\./.test(document.querySelector('.rdlist li').textContent)));
    await ev(() => BQ.app.closeModal());
  }
  // ---- the units of the signals (js/dims.js): found, proposed, checked, and shown in the unit written
  {
    const M = { app: 'bloquitos', v: 1, name: 'units', nid: 50, params: 'p0 = 2 [bar]\nA = 10 [cm²]\nm = 2 [kg]\nk = 40 [N/m]\nv0 = 3 [m/s]',
      blocks: [{ id: 'p', type: 'src', x: 40, y: 80, p: { kind: 'constante', C: 'p0' }, name: 'p', unit: 'bar' }, { id: 'g', type: 'gain', x: 170, y: 80, p: { k: 'A' }, name: 'F', unit: '' },
        { id: 'a', type: 'gain', x: 300, y: 80, p: { k: '1/m' }, name: 'a', unit: 'm/s' }, { id: 'v', type: 'integ', x: 430, y: 80, p: { x0: 'v0' }, name: 'v', unit: 'km/h' },
        { id: 'x', type: 'integ', x: 560, y: 80, p: { x0: '0' }, name: 'x', unit: '' }, { id: 's', type: 'sum', x: 690, y: 80, p: { signs: '++' }, name: 'bad', unit: '' }],
      wires: [{ id: 'w1', from: ['p', 0], to: ['g', 0] }, { id: 'w2', from: ['g', 0], to: ['a', 0] }, { id: 'w3', from: ['a', 0], to: ['v', 0] }, { id: 'w4', from: ['v', 0], to: ['x', 0] }, { id: 'w6', from: ['x', 0], to: ['s', 0] }, { id: 'w7', from: ['v', 0], to: ['s', 1] }],
      plots: [{ id: 'p1', type: 'time', sigs: ['p:0', 'v:0', 'g:0'], px: 'x:0', py: 'v:0' }], sim: { tEnd: '2' } };
    await pg.goto(URL + '?lang=en'); await wait(800);
    await ev((m) => BQ.app.open(JSON.stringify(m)), M); await wait(900);
    const raw = (id, at) => ev(([id, at]) => { const A = BQ.app, r = A.shown(), q = A.signals().find((z) => z.block === id); const Y = r.res.Y[q.idx]; return at === 'end' ? Y[Y.length - 1] : at === 'max' ? Math.max(...Y) : Y[0]; }, [id, at]);
    const labels = () => ev(() => Object.fromEntries([...document.querySelectorAll('#cv .wname')].map((e) => e.textContent.split(' = '))));
    const close = (a, b) => Math.abs(a - b) <= 2e-3 * Math.max(Math.abs(a), Math.abs(b), 1e-9);
    await ev(() => { BQ.app.S.t = BQ.app.shown().opt.tEnd; BQ.app.refresh(); }); await wait(200);
    const u1 = await ev(() => { const A = BQ.app, st = document.querySelector('#stat'); return { read: document.getElementById('modal').hidden, ran: !!(A.run.res && !A.run.errors.length), cls: st.className, txt: st.textContent, uw: [...document.querySelectorAll('#cv .blk.uw')].map((e) => e.dataset.b), err: document.querySelectorAll('#cv .blk.err').length, sig: Object.fromEntries(A.signals().map((q) => [q.block, [q.unit, q.conv, q.auto]])) }; });
    ok('units: two that do not agree — said in yellow, on their blocks, and the simulation runs all the same', u1.read && u1.ran && /warn/.test(u1.cls) && /^Units: 2 notices · the unit written is m\/s, but this block computes m\/s²\.$/.test(u1.txt) && JSON.stringify(u1.uw) === '["a","s"]' && u1.err === 0, u1);
    ok('units: found where none is written (N, m), and the factor of what is written in another unit (bar, km/h)', u1.sig.g[2] === 'N' && u1.sig.x[2] === 'm' && close(u1.sig.p[1], 1e-5) && close(u1.sig.v[1], 3.6) && u1.sig.a[1] === 1 && u1.sig.g[1] === 1, u1.sig);
    const L1 = await labels(), vEnd = await raw('v', 'end');
    ok('units, diagram: 2 bar is shown as 2 bar (computed 200 000 Pa), the force it gives as 200 N', L1.p === '2 bar' && L1.F === '200 N' && close(await raw('p', 'end'), 2e5), L1);
    ok('units, diagram: the speed, computed in m/s, is shown in km/h', close(parseFloat(L1.v), vEnd * 3.6) && / km\/h$/.test(L1.v) && vEnd > 100, [L1.v, vEnd]);
    ok('units, diagram: a unit that was found, not written, is paler', await ev(() => [...document.querySelectorAll('#cv .wname .wauto')].map((e) => e.textContent.trim()).join(',')) === 'N,m,m');
    const pl = await ev(() => { const out = {}; for (const g of document.querySelectorAll('#pvTime .js-plotly-plot')) if (g.offsetWidth && g.data) for (const d of g.data) if (d.name) out[d.name.replace(/<[^>]+>/g, '')] = [d.y[d.y.length - 1], g.layout.yaxis.title.text.replace(/<[^>]+>/g, '')]; return out; });
    ok('units, plots: the curves are in the units of their axes (bar, km/h); a signal without unit as it is computed', close(pl['p [bar]'][0], 2) && close(pl['v [km/h]'][0], vEnd * 3.6) && close(pl.F[0], 200), pl);
    const csv = await ev(() => { const f = BQ.app.csvFile().text.replace(/^\uFEFF/, '').trim().split('\n'); const h = f[0].split(/[;,]/), r = f[f.length - 1].split(/[;,]/); return Object.fromEntries(h.map((k, i) => [k.replace(/"/g, ''), parseFloat(r[i])])); });
    ok('units, CSV: the same numbers, under the same units', close(csv['p [bar]'], 2) && close(csv['v [km/h]'], vEnd * 3.6) && close(csv.F, 200) && close(csv.x, await raw('x', 'end')), csv);
    // the phase plane: its axes in the units shown, the field and a click in the same
    await pg.click('[data-ptab="phase"]'); await wait(500);
    const ph = await ev(() => { const g = document.getElementById('gP'), tr = g.data.find((d) => d.text && d.x.length > 5); return { x: tr.x[tr.x.length - 1], y: tr.y[tr.y.length - 1], ty: g.layout.yaxis.title.text.replace(/<[^>]+>/g, ''), field: g.data.some((d) => d.hoverinfo === 'skip' && d.x.length > 100 && d.x.includes(null)) }; });
    ok('units, phase plane: the trajectory in the units of the axes (m ; km/h), with its field', close(ph.x, await raw('x', 'end')) && close(ph.y, vEnd * 3.6) && ph.ty === 'v [km/h]' && ph.field, ph);
    const gb = await pg.locator('#gP').boundingBox();
    const ck = await ev(([fx, fy]) => { const g = document.getElementById('gP'), fl = g._fullLayout, r = g.getBoundingClientRect(); return { want: [fl.xaxis.p2d(r.width * fx - fl._size.l), fl.yaxis.p2d(r.height * fy - fl._size.t)], span: [Math.abs(fl.xaxis.range[1] - fl.xaxis.range[0]), Math.abs(fl.yaxis.range[1] - fl.yaxis.range[0])] }; }, [0.45, 0.4]);
    await pg.mouse.click(gb.x + gb.width * 0.45, gb.y + gb.height * 0.4); await wait(900);
    ck.got = await ev(() => { const st = document.getElementById('gP').data.find((d) => d.marker && d.marker.symbol === 'circle-open'); return st ? [st.x[0], st.y[0]] : null; });
    ok('units, phase plane: a click starts a trajectory where it was made', !!ck.got && Math.abs(ck.got[0] - ck.want[0]) < 0.03 * ck.span[0] && Math.abs(ck.got[1] - ck.want[1]) < 0.03 * ck.span[1], ck);
    await pg.click('[data-ptab="time"]'); await wait(300);
    // the panel of a block
    const hint = async (id) => { await ev((id) => BQ.app.select({ b: id }, { open: true }), id); await wait(250); return ev(() => { const h = document.querySelector('#panel [data-live="uh"]'), f = document.querySelector('#panel [data-bunit]'); return { txt: h ? h.textContent.replace(/\s+/g, ' ').trim() : null, ph: f.placeholder, val: f.value, btn: !!document.querySelector('#panel [data-ufill]'), rows: [...document.querySelectorAll('#panel .row .rf')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()) }; }); };
    const hg = await hint('g'), hv = await hint('v'), ha = await hint('a'), hs = await hint('s'), hp = await hint('p');
    ok('units, panel: the unit found is proposed, in the empty field and under it, with « Fill in »', hg.ph === 'N' && hg.val === '' && /^Unit found: N ?Fill in$/.test(hg.txt) && hg.btn, hg);
    ok('units, panel: « shown in km/h; computed in m/s » — no unit beside an initial value that brings its own (v0, in m/s)', hv.txt === 'Shown in km/h; computed in m/s.' && hv.rows.length === 1 && hv.rows[0] === '' && !hv.btn, hv);
    ok('units, panel: what does not agree is said on its block', /^⚠ the unit written is m\/s, but this block computes m\/s²\.$/.test(ha.txt) && /^⚠ different quantities are added or compared: m and m\/s\./.test(hs.txt), [ha.txt, hs.txt]);
    ok('units, panel: bar on a pressure computed in Pa', hp.txt === 'Shown in bar; computed in Pa.', hp);
    await ev(() => BQ.app.select({ b: 'g' }, { open: true })); await wait(200);
    await pg.click('#panel [data-ufill]'); await wait(300);
    ok('units, « Fill in »: the unit is written on the block, and no longer pale', await ev(() => BQ.app.block('g').unit === 'N' && document.querySelector('#panel [data-bunit]').value === 'N' && !document.querySelector('#panel [data-ufill]') && [...document.querySelectorAll('#cv .wname .wauto')].length === 2));
    // a unit chosen in the list under the field, with a real click: the field shows it (it kept the focus, and
    // stayed empty with the unit on the block all the same), in a field that was empty and in one that held a unit
    for (const [was, pick] of [['', 'cm'], ['N', 'km']]) {
      await ev((was) => { const A = BQ.app; A.edit('test', () => { A.block('g').unit = was; }, null, { hard: true }); }, was); await wait(200);
      await pg.click('#panel [data-bunit]'); await wait(250);
      await pg.locator(`#panel .upop.on [data-usym="${pick}"]`).first().scrollIntoViewIfNeeded(); await pg.click(`#panel .upop.on [data-usym="${pick}"]`); await wait(350);
      ok(`units: « ${pick} » clicked in the list, in a field that held « ${was} » — the field shows it, the block has it, the list is closed`, await ev((pick) => { const f = document.querySelector('#panel [data-bunit]'); return BQ.app.block('g').unit === pick && f.value === pick && !document.querySelector('#panel .upop.on') && document.activeElement !== f; }, pick), await ev(() => { const f = document.querySelector('#panel [data-bunit]'); return [BQ.app.block('g').unit, f.value, !!document.querySelector('#panel .upop.on')]; }));
    }
    for (let k = 0; k < 4; k++) { await ev(() => BQ.app.undo()); await wait(120); }   // (the four steps of these two picks: back to « Fill in »)
    ok('units: the picks undone, the block is as « Fill in » left it', await ev(() => BQ.app.block('g').unit === 'N' && document.querySelector('#panel [data-bunit]').value === 'N'));
    await ev(() => BQ.app.undo()); await wait(250);
    ok('units, « Fill in »: undone in one step', await ev(() => BQ.app.block('g').unit === '' && document.querySelectorAll('#cv .wname .wauto').length === 3));
    // the menu: all at once, and the switch
    const menuItems = async () => { await pg.click('[data-menu=main]'); await wait(100); const r = await ev(() => [...document.querySelectorAll('#menu button')].map((b) => b.textContent)); return r; };
    const mi = await menuItems();
    ok('units, menu: « ☑ Check the units » and « Fill in the units (3) »', mi.includes('Check the units') && mi.includes('Fill in the units (3)') && await ev(() => document.querySelector('#menu [data-act="toggle:units"]').getAttribute('aria-checked')) === 'true', mi);
    await pg.click('#menu [data-act="unitfill"]'); await wait(350);
    ok('units, menu: the three are filled in, and it is said', await ev(() => ['g', 'x', 's'].map((id) => BQ.app.block(id).unit).join() === 'N,m,m' && document.querySelector('#toast').textContent === '3 units filled in' && !document.querySelector('#cv .wname .wauto')));
    ok('units, menu: nothing left to fill in — the entry is gone', !(await menuItems()).some((x) => /^Fill in/.test(x)));
    await pg.click('#menu [data-act="toggle:units"]'); await wait(350);
    const off = await ev(() => { const A = BQ.app, st = document.querySelector('#stat'); return { ui: A.S.model.ui.units, box: document.querySelector('#menu [data-act="toggle:units"]').getAttribute('aria-checked'), menu: [...document.querySelectorAll('#menu button')].map((b) => b.textContent), open: !document.getElementById('menu').hidden, cls: st.className, uw: document.querySelectorAll('#cv .blk.uw').length, conv: A.signals().find((q) => q.block === 'v').conv }; });
    ok('units, switched off: the menu stays open with its box emptied; no yellow, nothing proposed — and the conversions stay', off.ui === false && off.open && off.menu.includes('Check the units') && off.box === 'false' && !/warn/.test(off.cls) && off.uw === 0 && close(off.conv, 3.6), off);
    await pg.keyboard.press('Escape'); await wait(150);
    const L2 = await labels();
    ok('units, switched off: no number changes', L2.v === L1.v && L2.p === L1.p, [L1, L2]);
    await ev(() => BQ.app.select({ b: 'v' }, { open: true })); await wait(250);
    ok('units, switched off: the panel still says what is shown and what is computed', await ev(() => { const h = document.querySelector('#panel [data-live="uh"]'); return !!h && h.textContent.trim() === 'Shown in km/h; computed in m/s.'; }));
    ok('units, switched off: kept with the diagram (file, link)', await ev(() => JSON.parse(JSON.stringify(BQ.app.S.model)).ui.units === false));
    await ev(() => BQ.app.action('toggle:units')); await wait(350);
    ok('units, switched on again', await ev(() => BQ.app.S.model.ui.units === true && document.querySelectorAll('#cv .blk.uw').length === 2 && Math.abs(BQ.app.signals().find((q) => q.block === 'v').conv - 3.6) < 1e-9));
    // every example: nothing in yellow
    const exs = await ev(async () => { const bad = []; for (const e of BQ.examples.list()) { BQ.app.openModel(e.build()); await new Promise((r) => setTimeout(r, 40)); if (!BQ.app.run.units || BQ.app.run.units.warns.length || document.querySelector('#cv .blk.uw') || /warn|err/.test(document.querySelector('#stat').className)) bad.push(e.id); } return bad; });
    ok('units: no example has anything in yellow', exs.length === 0, exs);
  }
  // ---- physical data (js/physdata.js): properties, ranges and constants, put in Paramètres as lines
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=msd&lang=es'); await wait(700);
  await ev(() => { BQ.app.S.tab = 'params'; BQ.app.S.paramView = 'texte'; BQ.app.refresh(); });
  { const lines = () => ev(() => [...document.querySelectorAll('#mbox .dln')].map((l) => l.querySelector('input').value + l.querySelector('code').textContent)), n0 = await ev(() => BQ.app.run.pm.defs.size);
    await pg.click('[data-datos]');
    ok('data: the button opens the window, on water, with nothing chosen', await pg.locator('#modal.datos:not([hidden])').count() === 1 && await pg.locator('.dc h3').textContent() === 'Agua' && await pg.locator('[data-dgo]').isDisabled());
    await pg.click('label[for=dc-cp]'); await pg.click('label[for=dc-dif]');
    ok('data: each property ticked opens its own curve', (await ev(() => [...document.querySelectorAll('.dplot')].map((e) => e.dataset.pl + ':' + !!e.querySelector('svg .mln')).join())) === 'cp:true,dif:true');
    { await pg.focus('#dTa'); await pg.keyboard.press('ArrowUp'); const f = await ev(() => { const e = document.getElementById('dTa'), h = document.documentElement, was = h.className; h.classList.remove('light'); h.classList.add('dark'); const o = [e.value, getComputedStyle(e).appearance, getComputedStyle(e).colorScheme]; h.className = was; return o.concat(getComputedStyle(e).colorScheme); });
      ok('data: no arrows of the browser in the temperature, the keys change it; in the dark theme the browser draws its own parts dark', f[0] === '21' && f[1] === 'textfield' && f[2] === 'dark' && f[3] !== 'dark', f); }
    await pg.fill('#dTa', '60'); const c1 = await lines(); await pg.click('[data-dm=avg]'); await pg.fill('#dTa', '20'); await pg.fill('#dTb', '80'); const c2 = await lines();
    ok('data: the value at a temperature, then the mean between two', /^cp_agua= 4185.*60 °C$/.test(c1[0].replace(' =', '=')) && /valor medio de 20 a 80 °C$/.test(c2[0]) && c2.length === 2, [c1, c2]);
    { const bx = await pg.locator('.dplot[data-pl=cp] .dpt').first().boundingBox(); await drag([bx.x + 8, bx.y + 8], [bx.x + 90, bx.y + 8]); const T = await ev(() => [+document.getElementById('dTa').value, [...document.querySelectorAll('.dplot')].map((e) => e.querySelector('.dpt').getAttribute('cx'))]); ok('data: a point dragged on a curve moves on all of them', T[0] > 25 && T[1][0] === T[1][1], T); }
    await pg.fill('#dq', 'orificio'); await pg.click('[data-di=cd]'); await pg.click('label[for=dc-v]');
    await pg.fill('#dq', 'rugosidad'); await pg.click('[data-di=rug]'); await pg.click('[data-dz="rug:e:1"]');
    const l3 = await lines(); ok('data: typical values: ticked in a list, or by touching a zone of a range', /^Cd_vivo ?= 0.61 % .*borde vivo$/.test(l3[2]) && /^ε_tubo ?= 0.045 \[mm\] % .*acero nuevo$/.test(l3[3]), l3);
    await pg.fill('#dq', 'μ'); ok('data: the search by symbol', await pg.locator('.dlist [data-di=mu]').count() === 1);
    await pg.fill('#dq', ''); await pg.click('[data-dgo]'); await wait(150);
    let r = await ev(() => ({ closed: document.getElementById('modal').hidden, n: BQ.app.run.pm.defs.size, err: BQ.app.run.pm.nErr + BQ.app.run.pm.nWarn, e: BQ.app.run.pm.vals.get('ε_tubo').s, last: BQ.app.S.model.params.split('\n').pop() }));
    ok('data: the four lines are in Paramètres, without error, in the units of the calculation', r.closed && r.n === n0 + 4 && r.err === 0 && Math.abs(r.e - 4.5e-5) < 1e-12, r);
    await pg.click('[data-datos]'); await pg.click('[data-di=cd]'); await pg.click('label[for=dc-v]');
    ok('data: a name already taken gets a number, and its line can be replaced', (await lines())[0].startsWith('Cd_vivo_2') || (await lines())[0].startsWith('Cd_vivo2'), await lines());
    await pg.click('[data-dr]'); await pg.click('[data-dgo]'); await wait(150);
    ok('data: replaced, no line more', await ev(() => BQ.app.run.pm.defs.size) === n0 + 4);
    await ev(() => BQ.app.undo()); await ev(() => BQ.app.undo()); await wait(100); ok('data: undone as one step', await ev(() => BQ.app.run.pm.defs.size) === n0);
    await pg.click('[data-datos]'); await pg.keyboard.press('Escape'); ok('data: Escape closes', await ev(() => document.getElementById('modal').hidden)); }
  // ---- the tools, from the bar (the button with the wrench): both open from any tab, whatever the panel
  { const shown = () => ev(() => { const m = document.getElementById('modal'); return m.hidden ? '' : m.className; }), menu = () => ev(() => { const el = document.getElementById('menu'); return el.hidden ? null : [...el.querySelectorAll('.mit')].map((b) => b.dataset.act + (b.querySelector('.mi').children.length && b.querySelector('small').textContent ? '' : '!')).join(); });
    await ev(() => { BQ.app.S.tab = 'bloc'; BQ.app.refresh(); });
    await pg.click('#toolBtn'); await wait(80);
    ok('tools: the button of the bar lists the two tools, each with its icon and what it is for', await menu() === 'physdata,eqtool', await menu());
    await pg.click('[data-menu=main]'); await wait(80); ok('tools: the main menu takes its place, with the examples, which have no button in the bar any more', await ev(() => !!document.querySelector('#menu [data-act=examples]') && !document.querySelector('.hdr [data-act=examples]') && !document.querySelector('#menu.toolm')));
    await pg.click('#toolBtn'); await wait(80); await pg.click('#toolBtn'); await wait(80); ok('tools: pressed again, it closes', await menu() === null);
    await pg.click('#toolBtn'); await wait(80); await pg.click('#menu [data-act=eqtool]'); await wait(150);
    ok('tools: the equation tool opens, the list is gone', /eqt/.test(await shown()) && await menu() === null); await pg.keyboard.press('Escape');
    await ev(() => { if (BQ.app.S.lay.panel) BQ.app.action('panel'); });
    await pg.click('#toolBtn'); await wait(80); await pg.click('#menu [data-act=physdata]'); await wait(150); ok('tools: the physical data open', /datos/.test(await shown()));
    await ev(() => document.querySelector('[data-di=cd]').click()); await pg.click('label[for=dc-v]'); await pg.click('[data-dgo]'); await wait(200);
    ok('tools: data inserted with the panel put away: it comes back on Paramètres, where the line is', await ev(() => BQ.app.S.lay.panel && BQ.app.S.tab === 'params' && document.getElementById('panel').offsetWidth > 0 && /Cd_vivo/.test(BQ.app.S.model.params)));
    await ev(() => BQ.app.undo()); await wait(100); }
  // ---- the equation tool (js/eqtool.js): a sheet solved for what has no value, put in Paramètres
  { const res = () => ev(() => { BQ.eqtool.flush(); return [...document.querySelectorAll('#eqUs output')].map((o) => o.innerText.replace(/\s+/g, ' ').trim()); }), par = () => ev(() => BQ.app.S.model.params), n0 = await ev(() => BQ.app.run.pm.defs.size), P0 = await par();
    await pg.click('[data-eqtool]');
    ok('equations: the button opens the window, empty, with examples', await pg.locator('#modal.eqt:not([hidden])').count() === 1 && await pg.inputValue('#eqTx') === '' && await pg.locator('#eqUs [data-eqx]').count() === 8);
    await pg.fill('#eqTx', 'V = 500 [L]\nq = 12 [L/min]\nV = q*t'); let r = await res();
    ok('equations: what has no value is worked out, nothing to declare; linear, so no starting value is asked', r.join() === 't = 2500' && await pg.inputValue('#eqU0') === 's' && await pg.locator('#eqS0').isHidden(), r);
    // a single line: a calculation is a result too; typed key by key, as the line goes through faults
    for (const [x, w] of [['x = 20/200e-6', 'x = 100000'], ['3*x + 2 = 8', 'x = 2'], ['x = -(2+3) [m]', 'x = -5 m'], ['10 = 2*x', 'x = 5']]) { await pg.fill('#eqTx', ''); await res(); await pg.locator('#eqTx').pressSequentially(x); r = await res(); ok('equations: one line alone is worked out: ' + x, r.join() === w && await pg.locator('#eqUs button:not([disabled])').count() === 1, r); }
    await pg.fill('#eqTx', 'x ='); await res(); await pg.fill('#eqTx', 'x = 5'); r = await res(); ok('equations: a number alone: nothing to work out, and it is said', !r.length && /No queda nada/.test(await pg.textContent('#eqUs')));
    // Ctrl+Z and Ctrl+Y in the text: with the real keyboard, while the window redraws itself
    { const tx = () => pg.inputValue('#eqTx'), K = (k) => pg.keyboard.press(k); await pg.click('#eqTx'); await K('Control+A'); await K('Delete'); await wait(1100);
      await pg.keyboard.type('x = 20/2'); await K('Enter'); await pg.keyboard.type('y = 3*x'); await wait(300); const full = await tx(); await K('Control+Z'); const a = await tx(); await K('Control+Z'); const b = await tx(); await K('Control+Z'); const c = await tx(); await K('Control+Y'); await K('Control+Shift+Z'); const d = await tx(); await K('Control+y'); const e = await tx(); r = await res();
      ok('equations: Ctrl+Z takes back what was typed, line by line, and Ctrl+Y gives it back, with the result', full === 'x = 20/2\ny = 3*x' && a === 'x = 20/2' && b === '' && c === 'x = 5' && d === 'x = 20/2' && e === full, [full, a, b, c, d, e]);
      ok('equations: … and the results follow', r.join() === 'x = 10,y = 30', r);
      await K('Control+Z'); await K('Enter'); await pg.keyboard.type('z = 1'); await K('Control+y'); ok('equations: nothing to give back after something new is typed', await tx() === 'x = 20/2\nz = 1', await tx());
      await pg.selectOption('#eqEx', 'e0'); await pg.click('#eqTx'); await K('Control+Z'); ok('equations: Ctrl+Z stays in its sheet', /cos/.test(await tx())); await pg.selectOption('#eqEx', 's0'); await pg.click('#eqTx'); await K('Control+Z'); ok('equations: … and each sheet keeps its own', await tx() === 'x = 20/2', await tx()); }
    await pg.fill('#eqTx', 'V = 500 [L]\nq = 12 [L/min]\nV = q*t'); await res();
    await pg.fill('#eqU0', 'min'); r = await res(); ok('equations: the unit of the result can be changed', r.join() === 't = 41.667', r);
    await pg.click('#eqOn'); r = await res(); ok('equations: units switched off, the numbers as written', r.join() === 't = 41.667' && await pg.locator('#eqU0').count() === 0, r); await pg.click('#eqOn');
    await pg.click('[data-ep="0"]'); await wait(100);
    ok('equations: t is the time of the model, so it goes in as t1', /\nt1 = 41.6667 \[min\]  % Herramienta de ecuaciones$/.test(await par()) && await ev(() => Math.abs(BQ.app.run.pm.vals.get('t1').s - 2500) < 0.01 && !BQ.app.run.pm.nErr) && /t1/.test(await pg.textContent('#eqBs')), await par());
    await pg.click('[data-ep="0"]'); await wait(100); ok('equations: put again, the line is replaced', await ev(() => BQ.app.run.pm.defs.size) === n0 + 1);
    await pg.fill('#eqTx', 'm = 1 [kg]\nL = 1 [m]\nC = 5 [N·m]\ng = 9.81 [m/s²]\nC = m*g*L*sin(θ)\n0 < θ < pi'); await res(); await pg.fill('#eqS0', '0.2'); r = await res(); ok('equations: a name of the sheet comes before the one of the diagram (m)', r.join() === 'θ = 0.53482' && await pg.locator('#eqS0').isVisible(), r);
    await pg.fill('#eqS0', '2.5'); r = await res(); ok('equations: another starting value, another solution', r.join() === 'θ = 2.6068', r);
    await pg.fill('#eqS0', '50'); r = await res(); ok('equations: a nearer solution that breaks an inequality is not kept, and it is said', r.join() === 'θ = 2.6068' && await pg.locator('#eqBs .eqm:not(.g)').count() === 1 && await pg.locator('#eqBs .eqm.w').count() === 0, r);
    await pg.fill('#eqS0', '0'); await res(); ok('equations: a guess where the solver has to look around: no notice', await pg.locator('#eqBs .eqm:not(.g)').count() === 0 && /Estimación inicial/.test(await pg.textContent('#eqF0'))); await pg.fill('#eqS0', '50'); await res();
    await pg.click('[data-ea]'); ok('equations: the two solutions', await pg.locator('[data-eo]').count() === 2); { const T = () => pg.$$eval('[data-eo]', (l) => l.map((b) => [b.textContent, b.classList.contains('pri')])), a = await T(); await pg.click('[data-eo="0,0"]'); const b = await T(); await pg.click('[data-eo="0,1"]'); const c = await T(), n = (l) => l.map((q) => q[0]).join('|');
      ok('equations: choosing a solution moves no button, only which one is lit', n(a) === n(b) && n(b) === n(c) && b.map((q) => +q[1]).join() === '1,0' && c.map((q) => +q[1]).join() === '0,1' && (await pg.inputValue('#eqS0')) === '2.6068', [a, b, c]); } r = await res(); ok('equations: one of them chosen', await pg.locator('[data-eo].pri').count() === 1 && r.length === 1, r);
    await pg.fill('#eqTx', 'H0 = 8.5 [m]\na = 0.2917 [m/(m³/h)]\nb = 0.02083 [m/(m³/h)^2]\nz = 3 [m]\nr = 0.05 [m/(m³/h)^2]\nCd = 0.6\ng = 9.81 [m/s²]\nH = H0 - a*q - b*q^2\nH = z + r*q^2\nq = Cd*pi*D^2/4*sqrt(2*g*h)\n0.5 < h < 1 [m]\nq > 0\nD > 0'); await res(); await ev(() => { for (const [n, u] of [['q', 'm³/h'], ['D', 'mm']]) { const e = document.querySelector(`[data-eu="${n}"]`); e.value = u; e.dispatchEvent(new Event('input', { bubbles: true })); } }); r = await res();
    ok('equations: pump, tank and orifice: values, and a range', r.join(' | ') === 'H = 5.4431 | q = 6.9902 | 30.5 < D < 36.271 | 0.5 < h < 1', r);
    const f = await ev(() => document.querySelector('[data-ec]').id); await pg.fill('#' + f, '50'); await pg.keyboard.press('Enter'); ok('equations: a value outside the range is refused', await pg.locator('#' + f + '.bad').count() === 1 && !/D = 50/.test(await pg.inputValue('#eqTx')));
    await pg.fill('#' + f, '32'); await pg.keyboard.press('Enter'); r = await res(); ok('equations: a value chosen in the range becomes a line of the sheet', /D = 32 \[mm\]  % elegido$/.test(await pg.inputValue('#eqTx')) && r.join(' | ') === 'H = 5.4431 | q = 6.9902 | h = 0.82526 | D = 32 mm', r);
    await pg.click('[data-ed="0"]'); await wait(100); ok('equations: the value chosen goes in Paramètres', await ev(() => Math.abs(BQ.app.run.pm.vals.get('D').s - 0.032) < 1e-12), await par());
    // the sheets of the tab and the examples: an example can be changed, nothing of it is saved, the sheet is as it was left
    { const tx = () => pg.inputValue('#eqTx'), opts = (c) => pg.$$eval(`#eqEx option[value^=${c}]`, (l) => l.map((o) => o.textContent)), cur = () => ev(() => document.getElementById('eqEx').selectedOptions[0].textContent), sel = (v) => pg.selectOption('#eqEx', v), eq = () => ev(() => BQ.app.S.root.eq), tab = await ev(() => BQ.app.S.root.name);
      ok('equations: the sheet has the name of the tab', (await opts('s')).join() === tab && await cur() === tab, await opts('s'));
      await sel('e0'); await res(); await pg.fill('#eqTx', 'cos(x) = 2*x'); r = await res(); ok('equations: an example can be changed, and is not saved; it cannot be renamed or deleted', r.join() === 'x = 0.45018' && (await eq()).sheets.length === 1 && /D = 32/.test((await eq()).sheets[0].text) && await pg.locator('[data-ern]').isHidden() && await pg.locator('[data-edl]').isHidden(), [r, await eq()]);
      await sel('s0'); await res(); ok('equations: back to the sheet, as it was left', /D = 32/.test(await tx()) && await pg.inputValue('[data-eu="q"]') === 'm³/h' && await cur() === tab);
      await sel('new'); await pg.fill('#eqTx', 'x^2 = 9'); r = await res(); ok('equations: a new sheet, empty', r.join() === 'x = 3' && await cur() === tab + ' (2)', [r, await cur()]);
      await pg.click('[data-ern]'); await pg.fill('#eqNm', 'Raíz <b>'); await pg.keyboard.press('Enter'); ok('equations: a sheet is renamed', (await opts('s')).join('|') === tab + '|Raíz <b>' && (await eq()).sheets[1].name === 'Raíz <b>', await opts('s'));
      await pg.click('[data-ern]'); await pg.fill('#eqNm', 'no'); await pg.keyboard.press('Escape'); ok('equations: Escape leaves the name, and the window open', await cur() === 'Raíz <b>' && await pg.locator('#modal.eqt:not([hidden])').count() === 1);
      await pg.keyboard.press('Escape'); await pg.click('[data-eqtool]'); ok('equations: opened again on the sheet it was left on', await tx() === 'x^2 = 9' && await cur() === 'Raíz <b>');
      await pg.click('[data-edl]'); ok('equations: a sheet is deleted, and it is said', (await opts('s')).join() === tab && /Hoja borrada: Raíz <b>/.test(await pg.textContent('#eqNo')) && (await eq()).sheets.length === 1); await pg.click('[data-eb]'); ok('equations: and comes back', await tx() === 'x^2 = 9' && (await opts('s')).length === 2 && await pg.textContent('#eqNo') === '');
      { const no = () => pg.textContent('#eqNo'), del = () => pg.click('[data-edl]'); await del(); await pg.mouse.move(5, 5); await wait(8400); ok('equations: « sheet deleted » goes by itself', await no() === ''); await pg.keyboard.press('Control+z'); ok('equations: … and Ctrl+Z still brings the sheet back', await tx() === 'x^2 = 9' && (await opts('s')).length === 2);
        await del(); const t0 = await tx(); await pg.keyboard.press('End'); await pg.keyboard.type(' '); ok('equations: « sheet deleted » goes when one writes', await no() === ''); await pg.keyboard.press('Control+z'); const a = await tx(), n1 = (await opts('s')).length; await pg.keyboard.press('Control+z'); ok('equations: Ctrl+Z: what was typed first, then the sheet deleted before', a === t0 && n1 === 1 && await tx() === 'x^2 = 9' && (await opts('s')).length === 2, [t0, a, n1]); }
      await ev(() => { BQ.app.closeModal(); BQ.app.newTab(); }); await wait(150); await ev(() => BQ.eqtool.open()); ok('equations: another tab has its own sheets, none here', (await opts('s')).length === 1 && await tx() === '' && await pg.locator('#eqUs [data-eqx]').count() === 8);
      await pg.click('[data-elo]'); ok('equations: a tab without parameters says so', /no tiene parámetros/.test(await pg.textContent('#eqLo')));
      await ev(() => { BQ.app.closeModal(); const A = BQ.app, k = A.tabIdx; A.switchTab(k - 1); A.tabs.splice(k, 1); A.refresh(); A.renderHeader(); }); await wait(150); await pg.click('[data-eqtool]'); ok('equations: and the first tab has kept the two of its own', (await opts('s')).length === 2);
      // nothing comes from the model by itself: the parameters are loaded, those that are ticked
      await sel('new'); await pg.fill('#eqTx', 'y = 2*k'); await res(); ok('equations: a parameter is not known by its name', /Faltan ecuaciones/.test(await pg.textContent('#eqBs')));
      await ev(() => { BQ.app.S.root.params += '\nA = [1, 2; 3, 4]\npc = 50 [%]\ny = 3'; }); const pick = (n) => pg.locator('.eqll label', { has: pg.locator('code', { hasText: new RegExp('^' + n + '( =|$)') }) });
      await pg.click('[data-elo]'); ok('equations: load parameters: nothing ticked; a name already in the sheet, and a matrix, cannot be', await pg.locator('.eqll input:checked').count() === 0 && await pg.locator('[data-elg]').isDisabled() && /ya está en la hoja/.test(await pick('y').textContent()) && await pick('y').locator('input').isDisabled() && await pick('A').locator('input').isDisabled(), await pg.textContent('#eqLo'));
      await pick('k').locator('input').check(); await pick('ω0').locator('input').check(); await pg.click('[data-elg]'); r = await res();
      ok('equations: a number goes in as it is written, a formula as its value', /^k = 40 \[N\/m\]  % .+\nω0 = 4\.472\d* \[rad\/s\]  % sqrt\(k\/m\).*\ny = 2\*k$/.test(await tx()) && r.some((q) => /^y = 80/.test(q)) && await pg.locator('.eqlo').count() === 0, [await tx(), r]);
      await pg.click('[data-elo]'); ok('equations: loaded once, it is not written again', await pick('k').locator('input').isDisabled()); await pg.check('[data-ela]'); await pg.click('[data-elg]'); await res(); ok('equations: all of them: no fault in the sheet', await pg.locator('#eqMs .eqm').count() === 0 && /\nm = 2 \[kg\]/.test(await tx()) && /\npc = /.test(await tx()), [await tx(), await pg.textContent('#eqMs')]);
      await ev(() => { BQ.app.S.root.params = BQ.app.S.root.params.replace(/\nA = [^]*$/, ''); });
      await pg.fill('#eqTx', 'x = <b>'); await res(); ok('equations: nothing written is read as HTML', await pg.locator('#eqHl b').count() === 0);
      await pg.fill('#eqTx', 'k*2 = 10 [N/m]'); r = await res(); ok('equations: the name of a parameter is free in the sheet', r.join() === 'k = 5', r); }
    await pg.click('[data-ep="0"]'); await wait(100); ok('equations: its line keeps its place and its comment, and what it was is said', await ev(() => { const l = BQ.app.run.pm.defs.get('k'); return BQ.app.run.pm.vals.get('k').s === 5 && !!l.comment && !/ecuaciones/.test(l.comment); }) && /40/.test(await pg.textContent('#eqBs')), await par());
    await pg.keyboard.press('Escape'); await ev(() => { BQ.app.undo(); }); await wait(100);
    ok('equations: undone in Paramètres, the sheet stays', await ev(() => BQ.app.run.pm.vals.get('k').s !== 5 && BQ.app.S.model.eq.sheets[2].text === 'k*2 = 10 [N/m]'));
    ok('equations: the sheets go with the link', await ev(async () => { const l = await BQ.app.shareLink(), m = await BQ.app.decode(l.split('#m=')[1]); return m.eq.sheets.length === 3 && m.eq.at === 2 && m.eq.sheets[2].text === 'k*2 = 10 [N/m]' && m.eq.sheets[1].name === 'Raíz <b>'; }));
    await pg.goto(URL + '?lang=es'); await wait(700); ok('equations: the sheet is there after the page is loaded again', await ev(() => { const q = BQ.app.S.root.eq; return q && q.sheets.length === 3 && q.sheets[2].text === 'k*2 = 10 [N/m]'; }));
    ok('equations: a file with a bad sheet opens', await ev(() => { const g = (q) => BQ.app.normalize(Object.assign(BQ.app.blank(), { eq: q })).eq; return g(5) === undefined && g({ text: 3 }) === undefined && g({ sheets: 'x' }) === undefined && g({ sheets: [null, { text: 4 }, { text: 'x = 1', no: -3, name: 7, start: { '<b>': 1, x: {} } }], at: 9 }).sheets.length === 1 && Object.keys(g({ sheets: [{ text: 'x = 1', start: { '<b>': 1, x: {} } }] }).sheets[0].start).length === 0; })); }
  ok('equations: a diagram saved with one sheet, and others kept, opens with all of them; the values it took from Paramètres are written in it', await ev(() => { const q = BQ.app.normalize(Object.assign(BQ.app.blank(), { params: 'k = 40 [N/m]\nm = 2 [kg]\nw = sqrt(k/m)', eq: { text: 'w*y = k + m2', free: ['m'], start: { y: 2 }, kept: [{ text: 'x = 2*m' }, { text: '' }, { text: 'm*2 = 8 [kg]', free: ['m'] }] } })).eq; return q.sheets.map((s) => s.text).join('|') === 'k = 40 [N/m]\nw = 4.472135955 [s⁻¹]\nw*y = k + m2|m = 2 [kg]\nx = 2*m|m*2 = 8 [kg]' && q.sheets.map((s) => s.no).join() === '1,2,3' && q.sheets[0].start.y === '2' && JSON.stringify(BQ.eqtool.clean(q, 'k = 1')) === JSON.stringify(q) ? 1 : 0; }) === 1, await ev(() => BQ.app.normalize(Object.assign(BQ.app.blank(), { params: 'k = 40 [N/m]\nm = 2 [kg]\nw = sqrt(k/m)', eq: { text: 'w*y = k + m2', kept: [{ text: 'x = 2*m' }] } })).eq));
  // ---- the plots in a window of their own (js/plotwin.js): a page beside the app, with the app's diagram
  { const cw = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    await cw.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    await cw.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    cw.on('page', (p) => p.on('pageerror', (e) => errors.push('plot window: ' + e.message)));
    const P = await cw.newPage(); await P.goto(URL + '?ex=msd&lang=en'); await P.waitForFunction(() => BQ.plotwin.ready && document.getElementById('gT0')._fullLayout);
    const open = async () => { const [w] = await Promise.all([cw.waitForEvent('page'), P.click('#dockCtl [data-plotwin=open]')]); await w.waitForFunction(() => window.BQ_PAGE && BQ.plotwin.on() && document.getElementById('gT0')._fullLayout); await w.waitForTimeout(250); return w; };
    const range = (p) => p.evaluate(() => [0, 1].map((i) => document.getElementById('gT' + i)._fullLayout.xaxis.range.map((v) => +v.toFixed(6)).join()).join(' ')), home = () => P.evaluate(() => [BQ.plotwin.on(), BQ.app.docked(), document.getElementById('outBar').hidden, document.getElementById('plots').offsetHeight > 100].join());
    ok('plot window: its button is between « enlarge » and the cross', await P.evaluate(() => [...document.querySelectorAll('#dockCtl button')].map((b) => b.dataset.dockpos || b.dataset.plotwin).join()) === 'max,open,off');
    await P.evaluate(() => { Plotly.relayout('gT0', { 'xaxis.range[0]': 2, 'xaxis.range[1]': 6 }); BQ.cursors.toggle(true); }); await P.waitForTimeout(250);
    let w = await open();
    ok('plot window: the plots are there, with the zoom and the cursors; here, a line says so and the diagram has the room', await range(w) === '2,6 2,6' && await w.evaluate(() => BQ.cursors.state.on && BQ.cursors.state.a === 3 && !document.getElementById('curBox').hidden) && await home() === 'true,false,false,false', [await range(w), await home()]);
    ok('plot window: every text, in the language of the app', await w.evaluate(() => /^Plots/.test(document.title) && [...document.querySelectorAll('[data-t]')].every((e) => e.textContent) && document.querySelector('[data-plotwin=back]').title !== ''));
    { const g = await w.evaluate(() => { const gd = document.getElementById('gT0'), r = gd.getBoundingClientRect(), z = gd._fullLayout._size, h = gd._bqHandles[0]; return { h: [r.left + h.x, r.top + h.y], a: [r.left + z.l, r.top + z.t, z.w, z.h] }; });
      await w.mouse.move(...g.h); await w.mouse.down(); await w.mouse.move(g.h[0] + 60, g.h[1], { steps: 4 }); await w.mouse.up();
      const c = await w.evaluate(() => BQ.cursors.state.a), at = (x, y) => [g.a[0] + x * g.a[2], g.a[1] + y * g.a[3]];
      await w.mouse.move(...at(0.55, 0.4)); await w.mouse.down(); await w.mouse.move(...at(0.8, 0.41), { steps: 5 }); await w.mouse.up(); await w.waitForTimeout(350);
      const r = (await range(w)).split(' '), x = r[0].split(',').map(Number);
      ok('plot window: a cursor dragged, a zoom drawn with the mouse, which the other plot follows', c > 3.05 && Math.abs(x[0] - 4.2) < 0.05 && Math.abs(x[1] - 5.2) < 0.05 && r[0] === r[1], [c, r]); }
    const end = () => w.evaluate(() => { const y = document.getElementById('gT0').data[0].y; return y[y.length - 1]; }), e0 = await end();
    await P.evaluate(() => { const A = BQ.app, s = A.S.model.blocks.find((b) => b.type === 'src'); A.edit('test', () => { for (const k of ['A', 'b', 'after', 'C']) if (k in s.p) s.p[k] = '33'; }); }); await w.waitForTimeout(250);
    const e1 = await end(); await w.bringToFront(); await w.keyboard.press('Control+z'); await w.waitForTimeout(250); const e2 = await end(); await w.keyboard.press('Control+y'); await w.waitForTimeout(250);
    ok('plot window: a value changed in the diagram changes the curve; Ctrl + Z and Ctrl + Y from there', Math.abs(e1 - e0) > 0.1 && e2 === e0 && await end() === e1 && await w.evaluate(() => document.getElementById('toast').classList.contains('on')), [e0, e1, e2]);
    await w.click('[data-addsig]'); await w.click('#menu [data-sig]:not(.on)'); await w.waitForTimeout(350);
    ok('plot window: a signal added; its plot has the time axis of the others', await w.evaluate(() => [0, 1, 2].map((i) => document.getElementById('gT' + i)._fullLayout.xaxis.range.map((v) => v.toFixed(6)).join()).every((r, i, a) => r === a[0])) && await P.evaluate(() => BQ.app.S.root.plots[0].sigs.length) === 3);
    await w.keyboard.press('Escape'); await w.click('label.animck'); await w.click('#plPlay'); await w.waitForTimeout(300);
    const T = () => P.evaluate(() => BQ.app.S.t), t1 = await T(); await P.bringToFront(); await P.waitForTimeout(300); const t2 = await T(); await P.waitForTimeout(300);
    ok('plot window: the animation moves the diagram, whichever window is in front', t1 > 0 && t2 > t1 && await T() > t2, [t1, t2]);
    await P.evaluate(() => BQ.app.setTheme('gray')); ok('plot window: it follows the theme', await w.evaluate(() => document.documentElement.classList.contains('gray')));
    await P.reload(); await P.waitForFunction(() => window.BQ && BQ.plotwin && BQ.plotwin.on(), null, { timeout: 8000 }); ok('plot window: the app reloaded finds its window again', cw.pages().length === 2);
    await w.waitForFunction(() => window.BQ_PAGE && document.getElementById('gT0')._fullLayout); await P.setViewportSize({ width: 820, height: 900 }); await P.waitForTimeout(200);
    ok('plot window: the app made narrow has no tab for the plots', await P.evaluate(() => !document.querySelector('#tabs [data-tab=plots]') && document.getElementById('plotsBtn').hidden)); await P.setViewportSize({ width: 1440, height: 900 });
    await w.evaluate(() => { Plotly.relayout('gT0', { 'xaxis.range[0]': 1, 'xaxis.range[1]': 3 }); }); await w.waitForTimeout(200); await w.close({ runBeforeUnload: true }); await P.waitForTimeout(700);
    ok('plot window: closed, the plots are back in their place, with the zoom they had', await home() === 'false,true,true,true' && await range(P) === '1,3 1,3', [await home(), await range(P)]);
    w = await open(); await w.click('[data-plotwin=back]'); await P.waitForTimeout(400); ok('plot window: « Bring back »', await home() === 'false,true,true,true' && cw.pages().length === 1);
    w = await open(); ok('plot window: what says so is small, over the diagram, off its buttons, and the actions of a block stand above it', await P.evaluate(() => { const A = BQ.app, R = (q) => document.querySelector(q).getBoundingClientRect(); A.select({ b: A.S.model.blocks[0].id }); const o = R('#outBar'), z = R('.zoomb'), c = R('#ctx'), v = R('#cv'), p = R('#pal'); A.select(null); return o.height <= 32 && o.width < 340 && o.right < z.left && c.height > 0 && c.bottom <= o.top && Math.abs(v.bottom - p.top) < 2; }));
    await P.click('#outBar [data-plotwin=back]'); await P.waitForTimeout(400); ok('… from what is said over the diagram too', await home() === 'false,true,true,true' && cw.pages().length === 1);
    w = await open(); await P.click('#layCtl [data-lay=side]'); await P.waitForTimeout(400); ok('… and from the buttons of the header, where they say', await home() === 'false,true,true,true' && await P.evaluate(() => BQ.app.S.lay.dock) === 'side');
    await P.evaluate(() => { const o = window.open; window.open = () => null; BQ.plotwin.open(); window.open = o; }); ok('plot window: blocked by the browser, it is said', /pop-ups/.test(await P.textContent('#toast')));
    // a simulation that waits for « Simulate »: said there, and started from there
    w = await open(); await P.evaluate(() => { BQ.simjob.limits.sync = 0; BQ.simjob.limits.manual = -1; const A = BQ.app, s = A.S.model.blocks.find((b) => b.type === 'src'); A.edit('test', () => { for (const k of ['A', 'b', 'after', 'C']) if (k in s.p) s.p[k] = '44'; }); }); await w.waitForTimeout(200);
    const said = await w.evaluate(() => { const b = document.querySelector('#simBar [data-act=simrun]'); return !!b && b.offsetParent !== null && document.getElementById('plots').classList.contains('stale'); }); if (said) await w.click('#simBar [data-act=simrun]');
    await P.waitForFunction(() => !BQ.app.run.wait, null, { timeout: 5000 }).catch(() => {}); await w.waitForTimeout(200);
    ok('plot window: « Simulate » is there too', said && await w.evaluate(() => document.getElementById('simBar').hidden && !document.getElementById('plots').classList.contains('stale')), said);
    await P.close(); await new Promise((r) => setTimeout(r, 900)); ok('plot window: it closes with the app', cw.pages().length === 0, cw.pages().length);
    await cw.close();
  }
  }
  if (part(7)) {   // ======== part 7 of 9
  // ---- the list of the signals of the plots: its order, its field (js/plots.js, sigMenu)
  {
    const cs = await browser.newContext({ viewport: { width: 1440, height: 800 }, serviceWorkers: 'block' }), ps = await cs.newPage(), es = [];
    ps.on('pageerror', (e) => es.push(e.message)); await ps.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await ps.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    await ps.goto(URL + '?ex=cascade&lang=es'); await ps.waitForTimeout(800);
    const list = () => ps.evaluate(() => [...document.querySelectorAll('#menu section')].filter((e) => e.offsetParent).map((e) => e.querySelector('.mh').textContent + ': ' + [...e.querySelectorAll('[data-sig] span')].filter((b) => b.offsetParent).map((b) => b.textContent.replace(/ \[.*/, '')).join(', ')).join(' | '));
    const on = () => ps.locator('#menu [data-sig].on').count(), nap = () => ps.waitForTimeout(200);
    await ps.click('[data-addsig]'); await nap(); const l0 = await list();
    ok('signals: those plotted first, then the others by name, those of a box together', l0 === 'Señales trazadas: Tanque 1 · h, Tanque 2 · h, Tanque 3 · h | Otras señales: qe | Tanque 1: Ganancia, qs, Sumador | Tanque 2: Ganancia, qs, Sumador | Tanque 3: Ganancia, q1, q2, qs, Sumador', l0);
    await ps.click('#menu [data-sig]:not(.on)'); await nap(); ok('signals: one ticked, the list stays open and no line moves', await on() === 4 && await list() === l0, await list());
    await ps.keyboard.press('Control+z'); await nap(); ok('signals: undone, its mark goes', await on() === 3);
    await ps.keyboard.type('tanque 2 SUM'); await nap(); const l1 = await list(); await ps.keyboard.press('Enter'); await nap();
    ok('signals: the field has the keyboard; every word counts; Enter ticks', l1 === 'Tanque 2: Sumador' && await on() === 4, l1);
    await ps.fill('#sigQ', 'zzz'); await nap(); ok('signals: nothing found, it is said', /zzz/.test(await ps.innerText('.signone')));
    await ps.fill('#sigQ', ''); await nap(); ok('signals: the field emptied, all are back; the bar is there', await list() === l0 && await ps.locator('#menu .vsb').count() === 1);
    await ps.keyboard.press('Escape'); ok('signals: Escape closes the list', !(await ps.isVisible('#menu')) && !es.length, es);
    await cs.close();
  }
  // ---- subsystems (js/sub.js, js/subui.js): group, enter, link, copy into another tab, open out, a library, an update and the way back
  {
    const cb = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }), pb = await cb.newPage(), eb = [];
    pb.on('pageerror', (e) => eb.push(e.message)); await pb.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pb.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    const be = (f, a) => pb.evaluate(f, a), nap = (ms) => pb.waitForTimeout(ms || 200), key = (k) => pb.keyboard.press(k);
    const end = (n) => be((n) => { const A = BQ.app, s = A.signals().find((q) => !q.hidden && q.name === n), Y = s && A.run.res && A.run.res.Y[s.idx]; return Y ? Y[Y.length - 1] : null; }, n);
    const boxes = () => be(() => BQ.app.S.model.blocks.filter((b) => b.type === 'sub').map((b) => ({ id: b.id, name: b.name, def: b.def, p: b.p })));
    const pick = (i) => be((i) => { const A = BQ.app; A.select({ b: A.S.model.blocks.filter((b) => b.type === 'sub')[i].id }, { open: true }); }, i);
    await pb.goto(URL + '?ex=reservoir&lang=es'); await nap(800);
    const h0 = await end('h'), p0 = await be(() => BQ.app.S.root.params);
    await be(() => { const A = BQ.app; A.S.sel = A.S.model.blocks.filter((b) => b.type !== 'src').map((b) => ({ b: b.id })); A.refresh(); }); await nap();
    ok('boxes: « Agrupar » is offered for several blocks', await pb.locator('[data-sub="group"]:visible').count() === 1);
    await key('Control+g'); await nap();
    ok('boxes: Ctrl+G shows what goes in and out, and its parameters', await be(() => { const m = document.getElementById('mbox'); return !!m.querySelector('#sgName') && /qe/.test([...m.querySelectorAll('input')].map((e) => e.value).join()) && /h0/.test(m.innerText.replace(/\s/g, '')); }));
    await pb.fill('#sgName', 'Tanque'); await key('Enter'); await nap(300);
    ok('boxes: the box gives the same curve', (await boxes()).length === 1 && Math.abs(await end('Tanque · h') - h0) < 1e-12, [await end('Tanque · h'), h0]);
    ok('… its values follow the parameters of the diagram, which stay', JSON.stringify((await boxes())[0].p) === '{"h0":"h0","S":"S","a":"a","g":"g"}' && await be(() => BQ.app.S.root.params) === p0, await boxes());
    // copy and paste in the same diagram: independent as it was, linked with one click
    await pick(0); await key('Control+c'); await key('Control+v'); await nap(300);
    ok('boxes: pasted next to it, with what was chosen shown', (await boxes()).length === 2 && await pb.locator('#pasteChip').isVisible() && (await boxes())[0].def !== (await boxes())[1].def);
    await pb.click('#pasteChip [data-sub="plink"]'); await nap();
    ok('… linked: one interior, a mark on both', (await boxes())[0].def === (await boxes())[1].def && await pb.locator('#diag .lkb').count() >= 2, [await boxes(), await pb.locator('#diag .lkb').count()]);
    await pb.fill('#pbody [data-bp="a"]', '2*a'); await key('Tab'); await nap();
    await be(() => { const A = BQ.app, m = A.S.model, b = m.blocks.filter((q) => q.type === 'sub'), s = m.blocks.find((q) => q.type === 'src'); A.edit('w', (m) => { m.wires.push({ id: 'wz', from: [s.id, 0], to: [b[1].id, 0] }); }, null, { hard: true }); }); await nap(300);
    const h2 = await end('Tanque 2 · h'); ok('… each with its values', Math.abs(await end('Tanque · h') - h0) < 1e-4 * h0 && h2 > 0 && Math.abs(h2 - h0 / 4) < 0.01 * h0, [h2, h0 / 4]);
    // inside
    await pick(1); await pb.click('#pbody [data-sub="enter"]'); await nap(300);
    ok('boxes: inside, the way out, and a word about the other box', await pb.locator('#crumb').isVisible() && /Tanque/.test(await pb.innerText('#crumb')) && await pb.locator('#crumb [data-sub="breakin"]').count() === 1, await pb.innerText('#crumb'));
    await be(() => { const A = BQ.app; A.edit('x', (m) => { m.blocks.find((b) => b.type === 'gain').p.k = '1/(2*S)'; }, null, { hard: true }); A.select(null); });
    await key('Escape'); await nap(300);
    ok('… Escape leaves it; the change is in both boxes', await be(() => BQ.app.S.path.length) === 0 && await be(() => { const A = BQ.app; return A.S.root.defs[A.S.model.blocks.filter((b) => b.type === 'sub')[0].def].blocks.find((b) => b.type === 'gain').p.k; }) === '1/(2*S)');
    await be(() => BQ.app.undo()); await nap(); ok('… undone', await be(() => { const A = BQ.app; return A.S.root.defs[A.S.model.blocks.filter((b) => b.type === 'sub')[0].def].blocks.find((b) => b.type === 'gain').p.k; }) === '1/S' && Math.abs(await end('Tanque · h') - h0) < 1e-4 * h0);
    // a sweep of one box
    await pick(1); await pb.click('#pbody [data-swbox][data-sweep="a"]'); await nap(500);
    ok('boxes: a value of one box is swept, the other box keeps one curve', await be(() => { const r = BQ.app.run, e = (n) => { const s = BQ.app.signals().find((q) => q.name === n); return new Set(r.runs.map((q) => { const Y = q.res.Y[s.idx]; return Y[Y.length - 1].toPrecision(5); })).size; }; return !!r.runs && e('Tanque · h') === 1 && e('Tanque 2 · h') === r.runs.length; }));
    await pb.click('#pbody [data-swbox][data-sweep="a"]'); await nap();
    // opened out: the names that are taken get the name of the box
    await key('Control+Shift+G'); await nap(); await pb.click('[data-sub="doexpand"]'); await nap(300);
    ok('boxes: opened out, the same curve, « a » of the box under another name', (await boxes()).length === 1 && Math.abs(await end('h') - h2) < 1e-9 && /a_Tanque2 = 2\*a \[cm²\]/.test(await be(() => BQ.app.S.root.params)), [await end('h'), h2, await be(() => BQ.app.S.root.params)]);
    // another tab: alone, with its numbers
    await pick(0); await key('Control+c'); await be(() => BQ.app.newTab()); await nap(); await key('Control+v'); await nap(300);
    ok('boxes: pasted in another tab, with its values as numbers', JSON.stringify((await boxes()).map((b) => b.p)) === '[{"h0":"1","S":"0.5","a":"5","g":"9.81"}]' && await be(() => Object.keys(BQ.app.S.root.defs).length) === 1, await boxes());
    // the same without a keyboard: « Copiar », a tap on the background, « Pegar aquí » there
    await pb.click('#ctx [data-ctx="copy"]'); await be(() => BQ.app.newTab()); await nap(); { const r = await pb.locator('#diag').boundingBox(); await pb.mouse.click(r.x + 200, r.y + 200); } await nap();
    ok('boxes: « Pegar aquí » is offered in the other tab', await pb.locator('#ctx [data-ctx="paste"]').isVisible() && /Tanque/.test(await pb.innerText('#ctx')), await pb.innerText('#ctx'));
    const at = await be(() => { const r = document.getElementById('diag').getBoundingClientRect(); return BQ.editor.toWorld(r.left + 200, r.top + 200); });
    await pb.click('#ctx [data-ctx="paste"]'); await nap(300);
    ok('… it goes where the background was touched, and the offer goes away', (await boxes()).length === 1 && await be((at) => { const g = BQ.draw.geom(BQ.app.S.model.blocks[0]); return Math.abs(g.x + g.w / 2 - at.x) <= 10 && Math.abs(g.y + g.h / 2 - at.y - 100) <= 110; }, at) && await pb.locator('#ctx [data-ctx="paste"]').count() === 0, [await boxes(), at]);
    // a name over two lines: read on one line everywhere else, kept by the file
    await pb.click('[data-subname]'); await key('End'); await key('Enter'); await nap(); ok('boxes: a name on one line, Enter does not cut it', await pb.locator('input[data-subname]').count() === 1 && await be(() => !BQ.app.S.model.blocks[0].nl) && await pb.locator('#diag .subname tspan').count() === 1);
    await pb.click('[data-submulti]'); await nap(); await key('Enter'); await pb.keyboard.type('de agua'); await key('Tab'); await nap();
    ok('boxes: a name over two lines', (await boxes())[0].name === 'Tanque de agua' && await pb.locator('#diag .subname tspan').count() === 2 && await be(() => { const A = BQ.app, m = A.normalize(BQ.reader.read(JSON.parse(JSON.stringify(A.whole()))).model); return BQ.sub.lines(m.blocks[0]).join('|'); }) === 'Tanque|de agua', await boxes());
    await pb.click('[data-submulti]'); await nap(); ok('… unticked: on one line again, with the same words', (await boxes())[0].name === 'Tanque de agua' && await pb.locator('input[data-subname]').inputValue() === 'Tanque de agua' && await pb.locator('#diag .subname tspan').count() === 1);
    await key('Control+z'); await nap(); ok('… undone: the lines are back, and the tick', await pb.locator('#diag .subname tspan').count() === 2 && await pb.locator('[data-submulti]').isChecked());
    // the plots beside the diagram: the way out stays above the diagram, over its width alone
    await be(() => { const A = BQ.app; A.S.lay.dock = 'side'; A.enter(A.S.model.blocks[0].id); A.refresh(); }); await nap(300);
    { const q = await be(() => ['crumb', 'cv', 'dock'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })); ok('boxes: with the plots beside, the way out is above the diagram', q[0][3] <= q[1][1] && q[0][2] === q[1][2] && q[2][1] <= q[0][1], q); }
    // the ports, seen from inside: in and out in two colours, each with its number, which follows the order of the box
    { const P = () => be(() => [...document.querySelectorAll('#diag .t-inp, #diag .t-outp')].map((g) => [g.querySelector('.btxt').textContent, getComputedStyle(g.querySelector('.shape')).stroke, g.querySelectorAll('path').length]));
      await be(() => { const A = BQ.app; A.edit('p', (m) => { A.addBlock('inp', {}, 0, 400); const o = A.addBlock('outp', {}, 400, 400); o.rot = 1; }, null, { hard: true }); }); await nap();
      const q = await P(), inn = q.filter((x) => /^Entrada/.test(x[0])), out = q.filter((x) => /^Salida/.test(x[0]));
      ok('ports: « Entrada 1 », « Entrada 2 », « Salida 1 », « Salida 2 », two colours, and nothing on the free side that looks like a wire to connect', inn.map((x) => x[0]).join() === 'Entrada 1,Entrada 2' && out.map((x) => x[0]).join() === 'Salida 1,Salida 2' && new Set(inn.map((x) => x[1])).size === 1 && !out.some((x) => x[1] === inn[0][1]) && q.every((x) => x[2] === 0), q);
      const said = await be(() => { const A = BQ.app, id = A.S.path[0]; A.go([]); A.select({ b: id }, { open: true }); return [...document.querySelectorAll('#pbody .berr')].map((e) => e.textContent); });
      ok('… an output left alone inside is said as an output, not as an input of the box', said.some((x) => /La salida «y» no está conectada/.test(x)) && !said.some((x) => /«qe».*«qe»/.test(x)), said);
      await key('Control+z'); await be(() => BQ.app.enter(BQ.app.S.model.blocks[0].id)); await nap(); }
    // a gain that is a number: the unit it must have
    { const say = (k) => be((k) => { const A = BQ.app, g = A.S.model.blocks.find((b) => b.type === 'gain'); A.edit('g', (m) => { g.p.k = '3'; if (k) g.unit = 'N'; if (k === 2) m.wires = m.wires.filter((w) => w.to[0] !== g.id); }, null, { hard: true }); A.select({ b: g.id }, { open: true }); return document.querySelector('[data-live="rh-k"]').innerText; }, k);
      ok('gain: its unit from what goes in and what comes out', / \(sale N, entra m³/.test(await say(1)), await say(1)); ok('… not known: the input is not connected', /no está conectada/.test(await say(2)), await say(2)); }
    await be(() => { BQ.app.S.lay.dock = 'bottom'; BQ.app.go([]); BQ.app.refresh(); }); await nap();
    // switched off: in grey, the rest runs; the bar puts it on again
    await be(() => BQ.app.newTab()); await be(() => { const A = BQ.app; A.edit('x', () => { const s = A.addBlock('src', { kind: 'constante' }, 100, 100), i = A.addBlock('integ', {}, 300, 100), g = A.addBlock('gain', {}, 300, 250); s.name = 'u'; g.p.k = 'nope'; A.S.model.wires.push({ id: 'w91', from: [s.id, 0], to: [i.id, 0] }); }, null, { hard: true }); A.select({ b: A.S.model.blocks[2].id }, { open: true }); }); await nap(300);
    ok('off: a half-done block stops the simulation', await be(() => !BQ.app.run.res)); await pb.click('#ctx [data-ctx="off"]'); await nap(300);
    ok('… switched off: in grey, the rest runs, and it is said', await be(() => !!BQ.app.run.res) && await pb.locator('#diag .blk.off').count() === 1 && /1 bloque desactivado/.test(await pb.innerText('#stat')) && await pb.locator('.boff').isVisible(), await pb.innerText('#stat'));
    ok('… its free points too', await be(() => { const id = BQ.app.S.model.blocks.find((b) => b.off).id, c = (e) => getComputedStyle(e).stroke, all = [...document.querySelectorAll('#diag .port')], off = all.filter((e) => (e.dataset.in || e.dataset.out).startsWith(id + ':')), on = all.filter((e) => !off.includes(e)); return off.length === 2 && on.length > 0 && new Set(off.map(c)).size === 1 && !on.some((e) => c(e) === c(off[0])); }));
    await key('Control+Shift+X'); await nap(); ok('… and on again from the keyboard', await be(() => !BQ.app.run.res && !BQ.app.S.model.blocks.some((b) => b.off)));
    // the view: two fingers keep moving it when they go straight down; the space bar held moves it with the pointer
    { const V = () => be(() => BQ.editor.view()), wh = (x, y) => be(([x, y]) => { const d = document.getElementById('diag'), r = d.getBoundingClientRect(); d.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: x, deltaY: y, clientX: r.left + 200, clientY: r.top + 200 })); }, [x, y]);
      const v0 = await V(); await wh(3, 4); await wh(0, 60); await wh(5, 0); const v1 = await V(); ok('touchpad: begun as a move, it stays one in every direction', v1.k === v0.k && Math.abs(v0.x - v1.x - 8) < 1e-6 && Math.abs(v0.y - v1.y - 64) < 1e-6, [v0, v1]);
      const r = await pb.locator('#diag').boundingBox(); await pb.mouse.move(r.x + 300, r.y + 60); await pb.keyboard.down(' '); await pb.mouse.move(r.x + 320, r.y + 70, { steps: 4 }); await pb.mouse.move(r.x + 340, r.y + 100, { steps: 4 }); await pb.keyboard.up(' '); const v2 = await V(); ok('space bar held: the view follows the pointer', v2.k === v1.k && v2.x - v1.x > 25 && v2.y - v1.y > 25, [v1, v2]);
      await key(' '); const v3 = await V(); ok('… pressed alone: the whole diagram', await be(() => BQ.editor.fitted()), v3); }
    // « Más », a library, Mis bloques, a link
    // (the library of the course is put away for now, « away » in library/ds46.js: nowhere to be seen; then taken out, for the checks that follow)
    await be(() => BQ.app.newTab()); await pb.click('#palMoreBtn'); await nap();
    ok('a library put away: not in « Más », not in the search', await pb.locator('#palMore [data-grp]').count() === 2 && await pb.locator('#palMore [data-grp^="lib:"]').count() === 0 && await be(() => !BQ.search.entries().some((e) => e.preset && /^ds46/.test(e.preset.lib || ''))), await pb.innerText('#palMore'));
    await pb.click('#palMoreBtn'); await be(() => { delete BQ.library.ds46.away; BQ.search.reset(); BQ.app.renderPalette(); }); await pb.click('#palMoreBtn'); await nap();
    ok('palette: « Más » lists the other groups; no button was added', await pb.locator('#palFam button').count() === 7 && await pb.locator('#palMore [data-grp]').count() >= 6);
    await pb.click('#palMore [data-grp="lib:ds46:hidr"]'); await nap();
    await pb.click('#palStrip [data-pal="1"]'); await pb.mouse.click(500, 300); await nap(300);
    ok('palette: a block of the library is placed; the button has the name of its group', (await boxes()).length === 1 && (await boxes())[0].name === 'Pérdida de carga' && /Hidr/.test(await pb.innerText('#palMoreBtn')), await boxes());
    await be(() => { const A = BQ.app, h = A.S.model.blocks[0], s = A.addBlock('src', { kind: 'constante' }, 100, 200); s.p[Object.keys(BQ.blocks.SRC_DEF.constante)[0]] = '0.001'; s.unit = 'm³/s'; A.edit('w', (m) => { m.wires.push({ id: 'wq', from: [s.id, 0], to: [h.id, 0] }); }, null, { hard: true }); A.select({ b: h.id }, { open: true }); }); await nap(300);
    const dp = await end('Pérdida de carga · Δp'); ok('… it computes', dp > 4e4 && dp < 5e4, dp);
    await be(() => { const L = BQ.library.ds46.blocks, h = L.headloss, n = JSON.parse(JSON.stringify(h)); window.__h = h; n.v = '99'; n.blocks.push(Object.assign({}, n.blocks.find((b) => b.type === 'inp'), { id: 'zz9', name: 'T', y: 300 })); L.headloss = n; BQ.app.changed({ hard: true }); }); await nap();
    ok('update: said, with what changes; nothing done', /«T»/.test(await pb.innerText('#newVer')) && await end('Pérdida de carga · Δp') === dp, await pb.innerText('#newVer'));
    await pb.click('#newVer [data-sub="upgo"]'); await nap(300);
    ok('update: the simulation stopped, and the way back is there', await be(() => !BQ.app.run.res) && await pb.locator('#newVer [data-sub="uprevert"]').isVisible());
    await pb.click('#newVer [data-sub="uprevert"]'); await nap(300);
    ok('update: back, the same curve', await end('Pérdida de carga · Δp') === dp && await pb.locator('#newVer').isHidden()); await be(() => { BQ.library.ds46.blocks.headloss = window.__h; });
    await be(() => { const A = BQ.app; A.enter(A.S.model.blocks[0].id); A.edit('x', (m) => { m.blocks[0].y += 10; }); A.go([]); A.select({ b: A.S.model.blocks[0].id }, { open: true }); }); await nap(300);
    await pb.click('#pbody [data-sub="tolib"]'); await nap(); await pb.fill('#svName', 'Mi tubo'); await pb.click('[data-sub="dosave"]'); await nap(300);
    ok('Mis bloques: kept by the browser, in the palette', /Mi tubo/.test(await pb.innerText('#palStrip')) && await be(() => Object.keys(JSON.parse(localStorage.getItem('bq.myblocks') || '{}')).length) === 1, await pb.innerText('#palStrip'));
    await pb.click('#pbody [data-sub="sharebox"]'); await nap(); await pb.click('[data-sub="sharelink"]'); await nap(500);
    const link = await be(() => [...document.querySelectorAll('#mbox input, #mbox textarea')].map((e) => e.value).find((v) => /#m=/.test(v)) || document.getElementById('mbox').textContent.match(/http\S+#m=[\w-]+/)[0]);
    { const co = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }), po = await co.newPage(); po.on('pageerror', (e) => eb.push(e.message)); await po.goto(link + ''); await po.waitForTimeout(900);
      ok('a block by link: what arrived is shown, nothing is done', /Mi tubo/.test(await po.innerText('#mbox').catch(() => '')) && await po.evaluate(() => !BQ.app.S.model.blocks.some((b) => b.type === 'sub')));
      await po.click('[data-sub="putcome"]'); await po.waitForTimeout(300); ok('… put in the diagram', await po.evaluate(() => BQ.app.S.model.blocks.filter((b) => b.type === 'sub').map((b) => b.name).join()) === 'Mi tubo');
      await po.goto(URL + '?bib=ds46'); await po.waitForTimeout(700); ok('the link of a library put away opens the app as usual', await po.evaluate(() => !/^lib:/.test(BQ.app.S.family) && !/bib=/.test(location.href)));
      await po.evaluate(() => { delete BQ.library.ds46.away; BQ.subui.library('ds46'); }); ok('the link of the library opens its blocks', await po.evaluate(() => /^lib:ds46:/.test(BQ.app.S.family)));
      await co.close(); }
    ok('the QR code of the report holds the boxes', await be(() => { const A = BQ.app, w = A.whole(), m = A.normalize(A.lengthen(JSON.parse(JSON.stringify(A.shorten(BQ.sub.copy(w)))))), k = (q) => JSON.stringify([q.blocks.map((b) => [b.id, b.type, b.def, b.p]), Object.entries(q.defs).map(([n, d]) => [n, d.name, d.params, d.lib, d.blocks.map((b) => [b.id, b.type, b.name, b.p]), d.wires.map((z) => [z.from, z.to])])]); return Object.keys(m.defs).length === 1 && k(m) === k(A.normalize(w)); }));
    ok('the report opens the boxes and leaves the page where it was', await be(async () => { const A = BQ.app; A.closeModal(); A.enter(A.S.model.blocks[0].id); await BQ.report.fonts(); BQ.report.build({}); const h = document.getElementById('report'), s = [...h.querySelectorAll('h2')].map((e) => e.textContent).join('|'); BQ.report.clear(); return A.S.path.length === 1 && s.includes(BQ.t('rp_box', 'Mi tubo')); }));
    ok('boxes: every text exists, no error', (await be(() => [...BQ.missing])).length === 0 && eb.length === 0, [await be(() => [...BQ.missing]), eb]);
    await cb.close();
  }
  // ---- a pinch on a plot (Ctrl + wheel) zooms that plot about the pointer, and the page is left alone
  await pg.goto(URL + '?ex=msd'); await wait(900);
  const pz = (id, dy) => ev(([id, dy]) => { const g = document.getElementById(id), r = g.getBoundingClientRect(), z = g._fullLayout._size, x0 = g._fullLayout.xaxis.range.slice(), y0 = g._fullLayout.yaxis.range.slice(); const px = r.left + z.l + 0.25 * z.w, py = r.top + z.t + 0.5 * z.h; const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: dy, clientX: px, clientY: py }); g.dispatchEvent(e); return { stopped: e.defaultPrevented, x0, y0, x1: g._fullLayout.xaxis.range.slice(), y1: g._fullLayout.yaxis.range.slice() }; }, [id, dy]);
  const z1 = await pz('gT0', -30); await wait(200);
  const xAt = (r) => r[0] + 0.25 * (r[1] - r[0]);
  ok('pinch on a time plot: it zooms in about the pointer, the browser does not zoom the page', z1.stopped && (z1.x1[1] - z1.x1[0]) < 0.8 * (z1.x0[1] - z1.x0[0]) && (z1.y1[1] - z1.y1[0]) < 0.8 * (z1.y0[1] - z1.y0[0]) && Math.abs(xAt(z1.x1) - xAt(z1.x0)) < 0.02, z1);
  ok('the other time plot follows in x', await ev(() => { const a = document.getElementById('gT0')._fullLayout.xaxis.range, b = document.getElementById('gT1')._fullLayout.xaxis.range; return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9; }));
  ok('an ordinary wheel over a plot is left to the page', await ev(() => { const g = document.getElementById('gT0'), e = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 }); g.dispatchEvent(e); return !e.defaultPrevented; }));
  // ---- the plots are closed from their own bar too
  ok('the bar of the plots has « enlarge » and « close »', await pg.locator('#dockCtl [data-dockpos]').count() === 2);
  { // (with no curve yet the cursors are hidden: the box of the animation then leads the group to the right end)
    const ends = await ev(async () => { const A = BQ.app, out = {}, cur = document.getElementById('curBtn'), was = cur.hidden;
      const gap = () => { const bar = document.querySelector('.dock .pbar'), b = bar.getBoundingClientRect(), q = document.getElementById('dockCtl').getBoundingClientRect(); return Math.round(b.right - parseFloat(getComputedStyle(bar).paddingRight) - q.right); };
      for (const pos of ['side', 'bottom']) { A.setDock(pos); await new Promise((r) => setTimeout(r, 300)); cur.hidden = false; out[pos] = gap(); cur.hidden = true; out[pos + '0'] = gap(); cur.hidden = was; }
      return out; });
    ok('« enlarge » and « close » keep to the right end of the bar of the plots, at the side and under the diagram, with curves and with none', [ends.side, ends.side0, ends.bottom, ends.bottom0].every((g) => Math.abs(g) <= 1), ends); await wait(200); }
  await pg.click('#dockCtl [data-dockpos=off]'); await wait(250);
  ok('« close » hides the plots; the header button is no longer pressed', await ev(() => !BQ.app.docked() && document.getElementById('plots').offsetParent === null && !document.querySelector('#layCtl [data-lay=bottom]').classList.contains('on')));
  await pg.click('#layCtl [data-lay=bottom]'); await wait(250);
  // ---- header icons are drawn (a typed glyph sits a little low in its button)
  const off = await ev(() => ['#tabAdd', '#btnUndo', '#btnRedo'].map((q) => { const b = document.querySelector(q), g = b.querySelector('svg'); if (!g) return 99; const r = b.getBoundingClientRect(), k = g.getBoundingClientRect(); return Math.max(Math.abs((r.top + r.bottom) / 2 - (k.top + k.bottom) / 2), Math.abs((r.left + r.right) / 2 - (k.left + k.right) / 2)); }));
  ok('« + », undo and redo are centred in their buttons', off.every((d) => d <= 0.6), off);
  // ---- output dots of the blocks are small
  ok('the output dot of a block is small beside the block', await ev(() => { const c = document.querySelector('#diag circle.port.out'); return +c.getAttribute('r') <= 3.5; }));
  // ---- state equations: inputs, states and outputs each have their field; the text stays what is stored
  await pg.goto(URL + '?ex=ss'); await wait(900);
  await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'nl'); BQ.app.select({ b: b.id }, { open: true }); }); await wait(300);
  const nl = () => ev(() => BQ.app.selBlock().p.nl), pp = () => ev(() => { const q = BQ.app.selBlock().p; return [q.in, q.nl, q.out]; }), berr = () => ev(() => BQ.app.run.errors.filter((e) => e.block === BQ.app.selBlock().id).length);
  const nl0 = await nl();
  ok('state equations open as fields: inputs, one card per state, outputs', await ev(() => { const q = (s) => document.querySelector('#pbody ' + s); return q('[data-ssf="in"]').value === 'F' && document.querySelectorAll('#pbody .ssst').length === 2 && q('[data-ssn="s:0"]').value === 'x' && q('[data-ssf="sd:1"]').value === '(F - c*v - k*x)/m' && q('[data-ssf="s0:0"]').value === '0' && q('[data-ssf="su:1"]').value === 'm/s' && q('[data-ssf="out"]').value === 'x, v' && !q('.ta'); }));
  ok('the two modes say what they are (general case / linear system)', await ev(() => /lin/i.test(document.querySelector('#pbody [data-bpo="mode:lin"]').textContent) && !!document.querySelector('#pbody .ssmode').textContent.trim()));
  await pg.setViewportSize({ width: 375, height: 760 }); await wait(350);
  ok('on a phone every field of the form is there, wide enough to type in', await ev(() => [...document.querySelectorAll('#pbody [data-ssf], #pbody [data-ssn]')].every((f) => f.offsetParent !== null && f.getBoundingClientRect().width >= 60) && document.querySelector('#pbody [data-ssf="sd:0"]').getBoundingClientRect().width > 150), await ev(() => [...document.querySelectorAll('#pbody [data-ssf], #pbody [data-ssn]')].map((f) => [f.dataset.ssf || f.dataset.ssn, Math.round(f.getBoundingClientRect().width)])));
  await pg.setViewportSize(vp0); await wait(350);
  await ev(() => { BQ.app.select({ b: BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'nl').id }, { open: true }); }); await wait(250);
  await pg.fill('#pbody [data-ssf="sd:1"]', '(F - c*v - k*x)/m - g'); await wait(250);
  ok('a derivative typed in its field rewrites its line only; an unknown name is said under that field', (await nl()) === nl0.replace('(F - c*v - k*x)/m', '(F - c*v - k*x)/m - g') && await ev(() => { const st = document.querySelectorAll('#pbody .ssst')[1]; return !!st.querySelector('.berr') && st.querySelector('[data-ssf="sd:1"]').classList.contains('bad') && document.querySelectorAll('#pbody .berr').length === 1; }), await nl());
  await pg.click('#pbody [data-ssact="adda"]'); await wait(250);
  await pg.fill('#pbody [data-ssn="a:0"]', 'g'); await pg.keyboard.press('Enter'); await wait(250);
  await pg.fill('#pbody [data-ssf="ae:0"]', '9.81'); await wait(250);
  ok('an intermediate computation is added, named and used', /\ng = 9\.81$/.test(await nl()) && (await berr()) === 0, await nl());
  await pg.fill('#pbody [data-ssf="sd:0"]', ''); await wait(250);
  ok('an emptied derivative keeps its state and says what is missing', await ev(() => document.querySelectorAll('#pbody .ssst').length === 2 && document.activeElement.dataset.ssf === 'sd:0' && /=/.test(document.querySelector('#pbody .ssst .berr').textContent)) && /^x' = \n/.test(await nl()), await nl());
  await pg.fill('#pbody [data-ssf="sd:0"]', 'v'); await wait(200);
  await pg.fill('#pbody [data-ssn="s:0"]', 'pos'); await pg.keyboard.press('Enter'); await wait(250);
  ok('a state renamed in its field is renamed in every equation and in the outputs', await ev(() => { const q = BQ.app.selBlock().p, s = q.nl; return /pos' = v/.test(s) && /k\*pos\)/.test(s) && /pos\(0\) = 0 \[m\]/.test(s) && q.out === 'pos, v' && document.querySelector('#pbody [data-ssf="out"]').value === 'pos, v' && !/\bx\b/.test(s); }) && (await berr()) === 0, await pp());
  await pg.fill('#pbody [data-ssn="s:0"]', 'v'); await pg.keyboard.press('Enter'); await wait(250);
  ok('a name already taken is refused and the field shows the name again', await ev(() => document.querySelector('#pbody [data-ssn="s:0"]').value === 'pos' && /pos' = v/.test(BQ.app.selBlock().p.nl)));
  await pg.fill('#pbody [data-ssf="s0:0"]', '0.2'); await pg.fill('#pbody [data-ssf="su:0"]', 'mm'); await pg.fill('#pbody [data-ssf="out"]', 'pos'); await pg.fill('#pbody [data-ssf="in"]', 'F [N]'); await wait(250);
  ok('initial value and unit go to their line; inputs and outputs are kept apart from the equations', await ev(() => { const b = BQ.app.selBlock(), s = b.p.nl, P = BQ.blocks.ssOf(b); return /pos\(0\) = 0\.2 \[mm\]/.test(s) && b.p.in === 'F [N]' && b.p.out === 'pos' && !/:/.test(s) && P.outputs.join() === 'pos' && P.inputs.join() === 'F' && P.unit.F === 'N' && P.errs.length === 0; }), await pp());
  await pg.fill('#pbody [data-ssf="out"]', ''); await wait(200);
  ok('outputs left empty: every state comes out', await ev(() => { const b = BQ.app.selBlock(), P = BQ.blocks.ssOf(b); return b.p.out === '' && P.outputs.join() === 'pos,v'; }));
  await pg.fill('#pbody [data-ssf="out"]', 'pos, v'); await wait(200);
  await pg.click('#pbody [data-ssact="adds"]'); await wait(250);
  ok('« add a state » adds a card with a free name', await ev(() => document.querySelectorAll('#pbody .ssst').length === 3 && document.querySelector('#pbody [data-ssn="s:2"]').value === 'x') && (await berr()) === 0, await nl());
  await pg.click('#pbody [data-ssact="dels:1"]'); await wait(250);
  ok('deleting a state removes its lines and takes it out of the outputs', await ev(() => { const b = BQ.app.selBlock(), s = b.p.nl, P = BQ.blocks.ssOf(b); return P.states.map((q) => q.name).join() === 'pos,x' && !/v\(0\)/.test(s) && b.p.out === 'pos' && P.outputs.join() === 'pos'; }), await pp());
  await ev(() => BQ.app.action('undo')); await wait(250);
  ok('undo brings the state back', await ev(() => BQ.blocks.ssOf(BQ.app.selBlock()).states.length === 3 && BQ.app.selBlock().p.out === 'pos, v'));
  await pg.click('#pbody [data-ssview="text"]'); await wait(300);
  ok('« Text »: a field for the inputs, the equations alone as lines, a field for the outputs', await ev(() => { const b = BQ.app.selBlock(), ta = document.querySelector('#pbody .ta'), q = (k) => document.querySelector('#pbody [data-ssf="' + k + '"]'), top = (el) => el.getBoundingClientRect().top; return !!ta && ta.value === b.p.nl && !/entr|sort|salid|input|output/i.test(ta.value) && q('in').value === b.p.in && q('out').value === b.p.out && top(q('in')) < top(ta) && top(ta) < top(q('out')) && document.querySelectorAll('#pbody .hguide .gi').length === 3 && !document.querySelector('#pbody .ssst') && !/entr[ée]es\s*:|sorties\s*:|entradas\s*:|salidas\s*:/i.test(document.querySelector('#pbody').textContent); }));
  ok('the states found in the equations are said under the text', await ev(() => { const kv = [...document.querySelectorAll('#pbody [data-live="ssinfo"] .kv')]; return kv.length === 1 && /pos, v, x/.test(kv[0].textContent); }));
  await pg.fill('#pbody [data-ssf="in"]', 'F [N], w'); await wait(250);
  ok('an input added in its field is one more input of the block, and a name known to the equations', await ev(() => { const b = BQ.app.selBlock(), es = BQ.app.run.errors.filter((e) => e.block === b.id); return b.p.in === 'F [N], w' && BQ.blocks.ssOf(b).inputs.join() === 'F,w' && es.length === 1 && es[0].code === 'unconnected' && es[0].port === 1; }), await ev(() => JSON.stringify(BQ.app.run.errors)));
  await pg.fill('#pbody [data-ssf="in"]', 'F [N]'); await pg.fill('#pbody [data-ssf="out"]', 'pos, nada'); await wait(250);
  ok('an output that is not a state is said under the outputs field, not as a line of the text', await ev(() => { const f = document.querySelector('#pbody [data-ssf="out"]'), sec = f.closest('section'); return !!sec.querySelector('.berr') && f.classList.contains('bad') && document.querySelectorAll('#pbody .berr').length === 1; }), await ev(() => JSON.stringify(BQ.app.run.errors)));
  await pg.fill('#pbody [data-ssf="out"]', 'pos'); await pg.fill('#pbody [data-ssf="in"]', 'F [N]'); await wait(250);
  await pg.click('#pbody .ta'); await pg.keyboard.press('Control+End'); await pg.keyboard.type('\nE = k*pos^2/2'); await wait(300);
  ok('typing in the text changes the equations only', await ev(() => { const b = BQ.app.selBlock(); return /\nE = k\*pos\^2\/2$/.test(b.p.nl) && b.p.in === 'F [N]' && b.p.out === 'pos' && document.activeElement.classList.contains('ta'); }) && (await berr()) === 0, await pp());
  // a diagram saved before the fields existed: its « entrées: » and « sorties: » lines become the fields
  ok('an older diagram is opened with its inputs and outputs in the fields', await ev(() => { const m = JSON.parse(JSON.stringify(BQ.app.S.model)), b = m.blocks.find((x) => x.id === BQ.app.selBlock().id); b.p = { mode: 'nl', nl: "% un commentaire\nentrées: u  % la force\nx' = -x + u  % premier ordre\nsorties: x" }; const n = BQ.app.normalize(m).blocks.find((x) => x.id === b.id).p; return n.in === 'u' && n.out === 'x' && n.nl === "% un commentaire\n% la force\nx' = -x + u  % premier ordre"; }));
  await ev(() => BQ.app.edit('e', () => { Object.assign(BQ.app.selBlock().p, { in: 'u', out: '', nl: "% un commentaire\nx' = -x + u  % premier ordre\n" }); })); await wait(200);
  await pg.click('#pbody [data-ssview="form"]'); await wait(300);
  await pg.fill('#pbody [data-ssf="sd:0"]', '-2*x + u'); await pg.fill('#pbody [data-ssf="in"]', 'w'); await wait(250);
  ok('comments written in the text survive an edit made in the fields', (await nl()) === "% un commentaire\nx' = -2*x + u  % premier ordre\n" && (await pp())[0] === 'w', await pp());
  // an empty block says how to start
  await ev(() => BQ.app.edit('e', () => { BQ.app.selBlock().p.nl = ''; })); await wait(300);
  ok('empty state-space block: no red error, a card that says where to start, the fields ready', await pg.locator('#pbody .hguide.start [data-ssex]').count() === 1 && await pg.locator('#pbody .berr').count() === 0 && await pg.locator('#pbody [data-ssact="adds"]').count() === 1);
  await pg.click('#pbody [data-ssact="adds"]'); await wait(250);
  await ev(() => BQ.app.edit('e', () => { Object.assign(BQ.app.selBlock().p, { in: '', out: '' }); })); await wait(200);
  ok('from nothing, « add a state » starts the system', /^x' = 0$/.test(await nl()) && (await berr()) === 0 && await pg.locator('#pbody .hguide.start').count() === 0, await nl());
  await ev(() => BQ.app.edit('e', () => { BQ.app.selBlock().p.nl = ''; })); await wait(300);
  await pg.click('#pbody [data-ssex]'); await wait(400);
  ok('« write an example » gives equations that run', await ev(() => { const b = BQ.app.selBlock(); return /^x' = v/.test(b.p.nl) && b.p.in === 'u' && b.p.out === 'x' && BQ.app.run.errors.filter((e) => e.block === b.id).length === 0 && !document.querySelector('#pbody .hguide.start') && document.querySelectorAll('#pbody .ssst').length === 2; }), await ev(() => [BQ.app.selBlock().p.nl, JSON.stringify(BQ.app.run.errors)]));
  await ev(() => { const b = BQ.app.selBlock(); BQ.app.edit('m', () => { b.p.mode = 'lin'; b.p.lin = ''; }); }); await wait(300);
  ok('empty linear system: the card, and a guide with one line per matrix', await pg.locator('#pbody .hguide.start [data-ssex]').count() === 1 && await pg.locator('#pbody .berr').count() === 0 && await pg.locator('#pbody .hguide:not(.start) .gi').count() === 5);
  await pg.click('#pbody [data-ssex]'); await wait(400);
  ok('the same for the matrices', await ev(() => { const b = BQ.app.selBlock(); return /^A\s+=/.test(b.p.lin) && BQ.app.run.errors.filter((e) => e.block === b.id).length === 0; }));
  // ---- parameters as a text: an empty line shows how a line is made, in the language shown
  await ev(() => { BQ.app.S.tab = 'params'; BQ.app.S.paramView = 'texte'; BQ.app.edit('p', (m) => { m.params = '\n' + m.params; }); BQ.app.refresh(); }); await wait(250);
  await pg.click('#pbody .ta'); await pg.keyboard.press('Control+Home'); await wait(250);
  ok('an empty line shows no help of its own', await pg.locator('#pbody .synl').count() === 0 && !(await pg.locator('#pbody .info').isVisible()));
  await pg.click('#pbody [data-pact="help"]'); await wait(250);
  ok('the button « ? » takes a line apart (name, value, unit, comment), then says what else can be written', await pg.locator('#pbody .help .synl').count() === 1 && await pg.locator('#pbody .help .synx').first().locator('code').count() === 4 && await pg.locator('#pbody .help .synx').nth(1).locator('code').count() === 6 && await pg.getAttribute('#pbody [data-pact="help"]', 'aria-expanded') === 'true');
  await pg.click('#pbody [data-pact="help"]'); await wait(250); ok('… and closes it', await pg.locator('#pbody .synl').count() === 0);
  // ---- a drag that reaches an edge of the canvas moves the view that way
  await pg.goto(URL + '?ex=msd'); await wait(900);
  const eview = () => ev(() => BQ.editor.view()), ecv = await ev(() => { const r = document.querySelector('#diag').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const eport = await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'src'), c = document.querySelector('#diag [data-out^="' + b.id + ':"], #diag circle.port.out'), r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const emx = (ecv.l + ecv.r) / 2, emy = (ecv.t + ecv.b) / 2;
  let ev0 = await eview();
  await pg.mouse.move(eport.x, eport.y); await pg.mouse.down(); await pg.mouse.move(eport.x + 30, eport.y + 30, { steps: 3 }); await pg.mouse.move(emx, emy, { steps: 4 }); await wait(500);
  let ev1 = await eview();
  ok('a wire dragged in the middle of the canvas leaves the view alone', !!(await ev(() => BQ.app.S.connect)) && ev1.x === ev0.x && ev1.y === ev0.y, [ev0, ev1]);
  await pg.mouse.move(emx, ecv.b - 6, { steps: 4 }); await wait(60); await pg.mouse.move(emx, emy, { steps: 2 }); await wait(300);
  ev1 = await eview();
  ok('crossing the edge for an instant moves nothing', ev1.y === ev0.y, [ev0, ev1]);
  await pg.mouse.move(emx, ecv.b - 6, { steps: 4 }); await wait(700);
  ev1 = await eview();
  ok('held near the bottom edge, the diagram goes up and the end of the wire stays under the pointer', ev1.y < ev0.y - 150 && ev1.x === ev0.x && await ev(([x, y]) => { const p = BQ.editor.toWorld(x, y), q = BQ.editor.pointer(); return Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1; }, [emx, ecv.b - 6]), [ev0, ev1]);
  // (measured from the moment the pointer is back: before, the diagram rightly goes on, for as long as the machine takes to move the pointer)
  await pg.mouse.move(emx, emy, { steps: 2 }); await wait(120);
  { const y1 = (await eview()).y; await wait(400); const y2 = (await eview()).y; ok('back in the middle, it stops', y1 === y2, { atEdge: ev1.y, back: y1, later: y2 }); ev1 = await eview(); }
  await pg.mouse.move(ecv.l + 4, ecv.t + 4, { steps: 3 }); await wait(600);
  let ev2 = await eview();
  ok('in a corner it goes both ways (left and top: the diagram goes right and down)', ev2.x > ev1.x + 100 && ev2.y > ev1.y + 100, [ev1, ev2]);
  await pg.mouse.move(emx, emy, { steps: 2 }); await pg.mouse.up(); await pg.keyboard.press('Escape'); await wait(200);
  // a block
  await ev(() => BQ.editor.fit()); await wait(200);
  const eblk = await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'gain'), el = document.querySelector('#diag [data-b="' + b.id + '"]'), r = el.getBoundingClientRect(); return { id: b.id, x: r.left + r.width / 2, y: r.top + r.height / 2, bx: b.x }; });
  ev0 = await eview();
  await pg.mouse.move(eblk.x, eblk.y); await pg.mouse.down(); await pg.mouse.move(eblk.x + 20, eblk.y, { steps: 2 }); await pg.mouse.move(ecv.r - 5, eblk.y, { steps: 5 }); await wait(700);
  ev1 = await eview();
  const efar = await ev((id) => BQ.app.block(id).x, eblk.id);
  ok('a block dragged to the right edge goes on moving with the view', ev1.x < ev0.x - 150 && efar - eblk.bx > (ecv.r - 5 - eblk.x) / ev0.k + 100, [ev0, ev1, eblk.bx, efar]);
  await pg.mouse.up(); await wait(200);
  ok('and it is dropped where the pointer is', await ev(([id, x, y]) => { const b = BQ.app.block(id), el = document.querySelector('#diag [data-b="' + id + '"]').getBoundingClientRect(); return Math.abs((el.left + el.right) / 2 - x) < 12 && Math.abs((el.top + el.bottom) / 2 - y) < 12; }, [eblk.id, ecv.r - 5, eblk.y]));
  await ev(() => BQ.app.action('undo')); await wait(200);
  // moving the view itself (middle button) near an edge is not followed
  ev0 = await eview();
  await pg.mouse.move(emx, emy); await pg.mouse.down({ button: 'middle' }); await pg.mouse.move(emx, ecv.b - 5, { steps: 4 }); await wait(500);
  ev1 = await eview();
  ok('moving the view by hand to an edge does not run away', Math.abs((ev1.y - ev0.y) - (ecv.b - 5 - emy)) < 2, [ev0, ev1]);
  await pg.mouse.up({ button: 'middle' }); await wait(100);
  // ---- a selected wire: every segment and every turn can be dragged; the first and the last one make a step
  await pg.goto(URL); await wait(700);
  const wid = await ev(() => { const A = BQ.app; A.load(A.blank()); const a = A.addBlock('gain', {}, 100, 100), b = A.addBlock('gain', {}, 420, 300), c = A.addBlock('abs', {}, 100, 420); A.connect([a.id, 0], [b.id, 0]); A.changed({ hard: true }); BQ.editor.view({ x: 40, y: 40, k: 1 }); const w = A.S.model.wires[0]; A.S.sel = [{ w: w.id }]; A.refresh(); return w.id; });
  await wait(250);
  const wv = () => ev((id) => { const w = BQ.app.S.model.wires.find((x) => x.id === id), r = BQ.editor.route(id); return { via: w.via || null, raw: r.raw, pts: r.pts }; }, wid);
  const cl = (x, y) => ev(([x, y]) => { const r = document.querySelector('#diag').getBoundingClientRect(), v = BQ.editor.view(); return { x: r.left + v.x + x * v.k, y: r.top + v.y + y * v.k }; }, [x, y]);
  const dragW = async (x0, y0, x1, y1) => { const a = await cl(x0, y0), b = await cl(x1, y1); await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 }); await pg.mouse.move(b.x, b.y, { steps: 3 }); await pg.mouse.up(); await wait(200); };
  let W0 = await wv();
  ok('the selected wire shows a handle on each of its turns', W0.via === null && W0.raw.length === 4 && await pg.locator('#diag circle.wh').count() === 2, W0);
  const [Ws, Wa, Wb, We] = W0.raw;   // out → (x, ys) → (x, ye) → in
  await dragW((Wb[0] + We[0]) / 2, We[1], (Wb[0] + We[0]) / 2, We[1] - 60);
  let W1 = await wv();
  ok('the last segment pulled up makes a step: the wire passes above, a stub stays on the input', W1.via && W1.via.length === 3 && W1.via[0] === Wa[0] && W1.via[1] === We[1] - 60 && W1.via[2] !== We[0] && Math.abs(W1.via[2] - We[0]) <= 20 && W1.pts.length === 6 && W1.pts[W1.pts.length - 1][1] === We[1], W1);
  ok('undo gives the wire its automatic route back', await ev((id) => { BQ.app.action('undo'); return !BQ.app.S.model.wires.find((x) => x.id === id).via; }, wid));
  await ev((id) => { BQ.app.S.sel = [{ w: id }]; BQ.app.refresh(); }, wid); await wait(150);
  await dragW((Wb[0] + We[0]) / 2, We[1], (Wb[0] + We[0]) / 2, We[1] - 60);
  await dragW((Wb[0] + We[0]) / 2, We[1] - 60, (Wb[0] + We[0]) / 2, We[1]);
  W1 = await wv();
  ok('the step pulled back onto its line is taken out', W1.via.length === 1 && W1.pts.length === 4, W1);
  await dragW(Wb[0], Wb[1], Wb[0] + 40, Wb[1] - 80);
  W1 = await wv();
  ok('a turn dragged moves its two segments (here the vertical one, and a step for the last one)', W1.via.length === 3 && W1.via[0] === Wb[0] + 40 && W1.via[1] === Wb[1] - 80, W1);
  await ev((id) => { const w = BQ.app.S.model.wires.find((x) => x.id === id); BQ.app.edit('t', () => { delete w.via; }); BQ.app.S.sel = [{ w: id }]; BQ.app.refresh(); }, wid); await wait(150);
  await dragW((Ws[0] + Wa[0]) / 2, Ws[1], (Ws[0] + Wa[0]) / 2, Ws[1] - 40);
  W1 = await wv();
  ok('the first segment pulled makes a step at the output', W1.via.length === 3 && W1.via[0] > Ws[0] && W1.via[0] <= Ws[0] + 20 && W1.via[1] === Ws[1] - 40 && W1.via[2] === Wa[0] && W1.pts[0][1] === Ws[1], W1);
  await dragW(Wa[0], (Wa[1] + Wb[1]) / 2, Wa[0] + 40, (Wa[1] + Wb[1]) / 2);
  W1 = await wv();
  ok('a segment between two turns still moves by itself', W1.via.length === 3 && W1.via[2] === Wa[0] + 40 && W1.via[1] === Ws[1] - 40, W1);
  // a straight wire, and a wire that arrives from below (one turn, no value of its own)
  const w2 = await ev(() => { const A = BQ.app; A.load(A.blank()); const a = A.addBlock('gain', {}, 100, 40), b = A.addBlock('gain', {}, 400, 40), s = A.addBlock('sum', {}, 400, 140), c = A.addBlock('gain', {}, 100, 220); A.connect([a.id, 0], [b.id, 0]); A.connect([c.id, 0], [s.id, 1]); A.changed({ hard: true }); BQ.editor.view({ x: 40, y: 0, k: 1 }); const ws = A.S.model.wires; A.S.sel = [{ w: ws[0].id }]; A.refresh(); return ws.map((w) => ({ id: w.id, raw: BQ.editor.route(w.id).raw })); });
  await wait(200);
  await dragW((w2[0].raw[0][0] + w2[0].raw[1][0]) / 2, w2[0].raw[0][1], (w2[0].raw[0][0] + w2[0].raw[1][0]) / 2, w2[0].raw[0][1] + 40);
  ok('a straight wire pulled aside keeps a stub at each end', await ev(([id, y]) => { const w = BQ.app.S.model.wires.find((x) => x.id === id), r = BQ.editor.route(id); return w.via.length === 3 && w.via[1] === y + 40 && r.pts.length === 6 && r.pts[0][1] === y && r.pts[5][1] === y; }, [w2[0].id, w2[0].raw[0][1]]), await ev((id) => BQ.app.S.model.wires.find((x) => x.id === id).via, w2[0].id));
  const L = w2[1].raw;
  ok('(the second wire has one turn and arrives vertically)', L.length === 3 && Math.abs(L[1][0] - L[2][0]) < 0.5, L);
  await ev((id) => { BQ.app.S.sel = [{ w: id }]; BQ.app.refresh(); }, w2[1].id); await wait(150);
  await dragW(L[1][0], L[1][1], L[1][0] - 60, L[1][1] + 40);
  ok('its turn dragged: a step at each end, the two ends still on their ports', await ev(([id, L]) => { const w = BQ.app.S.model.wires.find((x) => x.id === id), r = BQ.editor.route(id), p = r.pts; return w.via.length === 4 && w.via[1] === L[1][1] + 40 && w.via[2] === L[1][0] - 60 && p[0][0] === L[0][0] && p[0][1] === L[0][1] && p[p.length - 1][0] === L[2][0] && p[p.length - 1][1] === L[2][1] && p.length === 7; }, [w2[1].id, L]), await ev((id) => BQ.app.S.model.wires.find((x) => x.id === id).via, w2[1].id));
  // ---- « Simplify »: the steps left by trial and error go, a step that passes a block stays
  const sw = await ev(() => { const A = BQ.app; A.load(A.blank()); const a = A.addBlock('gain', {}, 100, 60), b = A.addBlock('gain', {}, 500, 260); A.connect([a.id, 0], [b.id, 0]); A.changed({ hard: true }); BQ.editor.view({ x: 40, y: 0, k: 1 }); const w = A.S.model.wires[0]; A.edit('mess', () => { w.via = [220, 160, 180, 220, 300, 190, 360]; }); A.S.sel = [{ w: w.id }]; A.refresh(); return w.id; });
  await wait(250);
  const sv = () => ev((id) => { const w = BQ.app.S.model.wires.find((x) => x.id === id); return { via: w.via || null, pts: BQ.editor.route(id).pts.length, btn: !!document.querySelector('.ctx [data-ctx=simp]'), auto: !!document.querySelector('.ctx [data-ctx=auto]') }; }, sw);
  let S0 = await sv();
  ok('a wire with needless steps offers « Simplify », beside « Automatic »', S0.btn && S0.auto && S0.pts === 10, S0);
  await pg.click('.ctx [data-ctx=simp]'); await wait(250);
  let S1 = await sv();
  ok('« Simplify » leaves one turn, where one of the segments already stood, and the button goes', S1.via.length === 1 && [220, 180, 300, 360].includes(S1.via[0]) && S1.pts === 4 && !S1.btn && S1.auto, S1);
  ok('undo brings the steps back', await ev((id) => { BQ.app.action('undo'); return BQ.app.S.model.wires.find((x) => x.id === id).via.length === 7; }, sw));
  // two blocks in the way of both one-turn routes: the step that goes between them is kept, the small one goes
  await ev((id) => { const A = BQ.app; A.addBlock('gain', {}, 300, 248); A.addBlock('gain', {}, 400, 40); const w = A.S.model.wires.find((x) => x.id === id); A.edit('mess', () => { w.via = [220, 140, 260, 180, 480]; }); A.S.sel = [{ w: id }]; A.changed({ hard: true }); A.refresh(); }, sw); await wait(250);
  S0 = await sv();
  ok('(the wire goes between the two blocks, with one step too many)', S0.btn && S0.pts === 8, S0);
  await pg.click('.ctx [data-ctx=simp]'); await wait(250);
  S1 = await sv();
  ok('the needless step goes; the one that passes between the blocks stays (no block is crossed)', S1.via.length === 3 && S1.via[0] === 220 && S1.via[2] === 480 && !S1.btn && await ev((id) => { const r = BQ.editor.route(id), w = BQ.app.S.model.wires.find((x) => x.id === id); return BQ.app.S.model.blocks.every((b) => { const own = b.id === w.from[0] || b.id === w.to[0], d = own ? 3 : 0; return r.raw.every((p, j) => { if (j === r.raw.length - 1) return true; const q = r.raw[j + 1]; return !(Math.max(p[0], q[0]) >= b.x + d && Math.min(p[0], q[0]) <= b.x + 60 - d && Math.max(p[1], q[1]) >= b.y + d && Math.min(p[1], q[1]) <= b.y + 40 - d); }); }); }, sw), S1);
  ok('a wire on its automatic route offers neither', await ev((id) => { const w = BQ.app.S.model.wires.find((x) => x.id === id); BQ.app.edit('t', () => { delete w.via; }); BQ.app.S.sel = [{ w: id }]; BQ.app.refresh(); return !document.querySelector('.ctx [data-ctx=simp]') && !document.querySelector('.ctx [data-ctx=auto]'); }, sw));
  // ---- parameters as a list: the slider has room to be used (under its line unless the panel is wide)
  await pg.goto(URL + '?ex=msd'); await wait(900);
  await ev(() => { BQ.app.S.tab = 'params'; BQ.app.S.paramView = 'liste'; BQ.app.refresh(); }); await wait(250);
  const sl = () => ev(() => { const row = document.querySelector('#pbody .lrow.lnum'), s = row.querySelector('.slw').getBoundingClientRect(), v = row.querySelector('.num').getBoundingClientRect(), n = row.querySelector('.lnameb, .lname').getBoundingClientRect(); return { panel: document.querySelector('#pbody').clientWidth, w: Math.round(s.width), under: s.top >= v.bottom - 1, sameLine: Math.abs((s.top + s.bottom) / 2 - (v.top + v.bottom) / 2) < 12, nameLeft: n.left }; });
  let SL = await sl();
  ok('in the panel at its usual width the slider is under its line, as wide as the panel', SL.panel < 600 && SL.under && SL.w > SL.panel - 40, SL);
  await ev(() => { document.querySelector('#panel').style.width = '660px'; document.querySelector('#panel').style.flexBasis = '660px'; BQ.app.refresh(); }); await wait(300);
  SL = await sl();
  ok('in a wide panel it is on the line, and still wide enough to be aimed at', SL.panel >= 600 ? SL.sameLine && SL.w >= 140 : SL.under, SL);
  await ev(() => { document.querySelector('#panel').style.width = ''; document.querySelector('#panel').style.flexBasis = ''; BQ.app.refresh(); }); await wait(200);
  // ---- parameters as a list: the unit field has the same search as the unit of a block
  await pg.goto(URL + '?ex=msd'); await wait(900);
  await ev(() => { BQ.app.S.tab = 'params'; BQ.app.S.paramView = 'liste'; BQ.app.edit('p', (m) => { m.params += '\nq = 3'; }); BQ.app.refresh(); }); await wait(250);
  const qi = await ev(() => BQ.app.run.pm.Ls.find((L) => L.name === 'q').i), qline = () => ev((i) => BQ.app.S.model.params.split('\n')[i], qi);
  await pg.click(`#pbody [data-lf="unit:${qi}"]`); await wait(300);
  ok('the unit field of a parameter opens the search of units under its line', await ev((i) => { const f = document.querySelector(`#pbody [data-lf="unit:${i}"]`), pop = f.closest('.lrow').querySelector('.lupop.on'); return document.activeElement === f && !!pop && pop.querySelectorAll('[data-udom]').length >= 5 && pop.querySelectorAll('[data-usym]').length >= 4 && pop.getBoundingClientRect().top >= f.getBoundingClientRect().bottom - 2 && document.querySelectorAll('#pbody .lupop.on').length === 1; }, qi));
  await pg.keyboard.type('pres'); await wait(300);
  ok('typing searches by name (« pres » finds the pascal) and the field keeps what is typed', await ev((i) => { const f = document.querySelector(`#pbody [data-lf="unit:${i}"]`), syms = [...document.querySelectorAll('#pbody .lupop.on [data-usym]')].map((b) => b.dataset.usym); return document.activeElement === f && f.value === 'pres' && syms.includes('Pa'); }, qi), await ev(() => [...document.querySelectorAll('#pbody .lupop.on [data-usym]')].map((b) => b.dataset.usym)));
  await pg.click('#pbody .lupop.on [data-usym="Pa"]'); await wait(300);
  ok('a unit chosen in the list is written on the line of the parameter, and the search closes', /^q\s*=\s*3\s*\[Pa\]/.test(await qline()) && await ev((i) => document.querySelector(`#pbody [data-lf="unit:${i}"]`).value === 'Pa' && !document.querySelector('#pbody .lupop.on'), qi), await qline());
  await pg.click(`#pbody [data-lf="unit:${qi}"]`); await pg.keyboard.press('Control+A'); await pg.keyboard.type('N·m'); await pg.keyboard.press('Enter'); await wait(400);
  ok('a unit typed in full and Enter does the same', /\[N·m\]/.test(await qline()) && await ev(() => !document.querySelector('#pbody .lupop.on')), await qline());
  await pg.click(`#pbody [data-lf="unit:${qi}"]`); await wait(250); await pg.click('#pbody .lupop.on [data-udom="therm"], #pbody .lupop.on [data-udom]:nth-child(4)'); await wait(250);
  ok('a domain narrows the list without leaving the field', await ev((i) => document.activeElement === document.querySelector(`#pbody [data-lf="unit:${i}"]`) && document.querySelectorAll('#pbody .lupop.on [data-udom].on').length === 1 && !!document.querySelector('#pbody .lupop.on [data-usym]'), qi));
  await pg.keyboard.press('Escape'); await wait(300);
  ok('Escape leaves the unit as it was', /\[N·m\]/.test(await qline()) && await ev(() => !document.querySelector('#pbody .lupop.on')));
  await ev(() => { BQ.app.S.ed.unitDom = null; });
  for (const [typed, sym] of [['uF', 'µF'], ['logic', 'bool']]) {      // (Franco, 1/1/2027)
    await pg.click(`#pbody [data-lf="unit:${qi}"]`); await pg.keyboard.press('Control+A'); await pg.keyboard.type(typed); await wait(300);
    const first = await ev(() => { const b = document.querySelector('#pbody .lupop.on [data-usym]'); return b && b.dataset.usym; });
    ok(`« ${typed} » typed: ${sym} is the first proposed`, first === sym, first);
    await pg.keyboard.press('Escape'); await wait(300);
  }
  // ---- the derivative of a state as an output of the state-space block: it can be plotted and wired
  await pg.goto(URL + '?ex=ss'); await wait(900);
  await ev(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'nl'); BQ.app.S.ed.ssView = 'form'; BQ.app.select({ b: b.id }, { open: true }); }); await wait(300);
  await pg.fill('#pbody [data-ssf="out"]', "x, v, v'"); await wait(400);
  ok("« v' » written among the outputs gives the block a third output, named v', that can be plotted", await ev(() => { const b = BQ.app.selBlock(), sg = BQ.app.signals().filter((q) => q.block === b.id && !q.hidden); return BQ.app.run.errors.filter((e) => e.block === b.id).length === 0 && sg.length === 3 && sg[2].name === "v'" && document.querySelectorAll('#diag [data-out^="' + b.id + ':"].port').length === 3 && !document.querySelector('#pbody .berr'); }), await ev(() => JSON.stringify([BQ.app.run.errors, BQ.app.signals().map((q) => q.name)])));
  ok("its values are those of the equation (v' = (F − c·v − k·x)/m)", await ev(() => { const A = BQ.app, b = A.selBlock(), r = A.run.res, sg = A.signals().filter((q) => q.block === b.id && !q.hidden), V = A.run.pm.vals, n = (k) => V.get(k).s; let worst = 0; for (const i of [200, 700, 1500]) { const t = r.t[i], F = t >= 1 ? n('F0') : 0; worst = Math.max(worst, Math.abs(r.Y[sg[2].idx][i] - (F - n('c') * r.Y[sg[1].idx][i] - n('k') * r.Y[sg[0].idx][i]) / n('m'))); } return worst < 1e-6; }));
  await pg.fill('#pbody [data-ssf="out"]', "x, F'"); await wait(400);
  ok('the derivative of something that is not a state is refused under the outputs field', await ev(() => { const f = document.querySelector('#pbody [data-ssf="out"]'); return f.classList.contains('bad') && !!f.closest('section').querySelector('.berr'); }));
  await pg.fill('#pbody [data-ssf="out"]', "x, v, v'"); await wait(300);
  await pg.click('#pbody [data-ssact="dels:1"]'); await wait(300);
  ok("deleting the state v takes v and v' out of the outputs", await ev(() => BQ.app.selBlock().p.out === 'x'), await ev(() => BQ.app.selBlock().p.out));
  await ev(() => BQ.app.action('undo')); await wait(200);
  // ---- names: what follows an underscore is an index, below the line; digits at the end need no underscore
  ok('P_thermal is P with index thermal; x1 and x_1 are x with index 1; the name itself is unchanged', await ev(() => { const H = BQ.draw.nameHTML, T = BQ.draw.dispName; return H('P_thermal') === 'P<sub>thermal</sub>' && H('x1') === 'x<sub>1</sub>' && H('x_1') === 'x<sub>1</sub>' && H('T_amb2') === 'T<sub>amb2</sub>' && H('x_i_j') === 'x<sub>i,j</sub>' && H('P__th') === 'P<sub>th</sub>' && H("v_1'") === "v<sub>1</sub>'" && H('ω0') === 'ω<sub>0</sub>' && H('m') === 'm' && H('_x') === '_x' && H('x_') === 'x_' && H('k12') === 'k<sub>12</sub>' && T('P_thermal') === 'P_thermal' && T('x1') === 'x₁' && T('x_1') === 'x₁' && /<tspan[^>]*dy=/.test(BQ.draw.nameSVG('P_thermal')) && BQ.draw.nameSVG('m') === 'm'; }));
  // ---- every signal in SI (js/dims.js): a diagram made before that rule keeps its results until it is converted
  await pg.setViewportSize(vp0); await pg.goto(URL + '?lang=en'); await wait(700);
  {
    const B = (id, type, p, x, y, unit) => ({ id, type, x, y, p, name: id, unit });
    const M = { app: 'bloquitos', v: 1, name: 'minutes', params: 'V0 = 20 [l]', blocks: [B('V', 'src', { kind: 'constante', C: 'V0' }, 40, 60, 'l'), B('T', 'src', { kind: 'constante', C: '5' }, 40, 160, 'min'), B('q', 'div', {}, 200, 90, 'l/min'), B('i', 'fn', { f: '1/u', n: '1' }, 200, 200, '')],
      wires: [{ id: 'w1', from: ['V', 0], to: ['q', 0] }, { id: 'w2', from: ['T', 0], to: ['q', 1] }, { id: 'w3', from: ['T', 0], to: ['i', 0] }], plots: [{ id: 'p1', type: 'time', sigs: ['T:0', 'q:0'] }], sim: { tEnd: '6' } };
    const st = () => ev(() => { const A = BQ.app, r = A.run.res, S = A.signals(), last = (id) => { const Y = r.Y[S.find((q) => q.block === id).idx]; return Y[Y.length - 1]; }; const el = document.getElementById('siBar'), pl = {}; for (const g of document.querySelectorAll('#pvTime .js-plotly-plot')) if (g.offsetWidth && g.data) for (const d of g.data) if (d.name) pl[d.name.replace(/<[^>]+>/g, '')] = d.y[d.y.length - 1]; return { si: A.S.model.ui.si, bar: !el.hidden && el.offsetHeight > 0, T: last('T'), q: last('q'), i: last('i'), pl }; });
    const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.abs(b);
    await ev((m) => BQ.app.open(JSON.stringify(m)), M); await wait(700);
    const a = await st();
    ok('SI, a diagram from before: same results (5 on the wire, 1/T = 0.2), and a bar says so', a.si === false && a.bar && a.T === 5 && near(a.i, 0.2), a);
    const qr = await ev((m) => { const A = BQ.app, r = A.shorten(A.normalize(JSON.parse(JSON.stringify(m)))), now = A.shorten(A.normalize(Object.assign(JSON.parse(JSON.stringify(m)), { ui: { si: true } }))), si = (x) => A.normalize(A.lengthen(JSON.parse(JSON.stringify(x)))).ui.si; const old = JSON.parse(JSON.stringify(r)); delete old.u.si; return [si(r), si(now), si(old)]; }, M);
    ok('SI, the QR code of a report: it says the rule of its diagram; one printed before the rule keeps its results', qr.join() === 'false,true,false', qr);
    await pg.click('#siBar [data-act="keepsi"]'); await wait(300);
    const k = await st();
    ok('SI, « Leave it as it is »: the bar goes, nothing is converted, the menu still offers it', !k.bar && k.T === 5 && await ev(() => BQ.app.S.model.ui.siKeep === true), k);
    await pg.click('[data-menu=main]'); await pg.click('#menu [data-act="tosi"]'); await wait(500); await pg.keyboard.press('Escape');
    const b = await st();
    ok('SI, converted: 5 min are 300 s on the wire, 1/T = 1/300, V/T is in m³/s; the plots show 5 min and 4 l/min', b.si === true && !b.bar && near(b.T, 300) && near(b.i, 1 / 300) && near(b.q, 0.02 / 300) && near(b.pl['T [min]'], 5) && near(b.pl['q [l/min]'], 4), b);
    await ev(() => BQ.plots.setUnit('q:0', 'm³/h')); await wait(400);
    const c = await st();
    ok('SI: another unit chosen for the plots (m³/h): the curve follows, the signal does not', near(c.pl['q [m³/h]'], 0.24) && near(c.q, 0.02 / 300), c);
    await ev(() => { BQ.app.undo(); BQ.app.undo(); BQ.app.undo(); }); await wait(400);
    const d = await st();
    ok('SI: undone, the diagram is as it was opened, bar included', d.si === false && d.bar && d.T === 5, d);
    ok('SI: a new diagram, and every example, follow the rule from the start', await ev(() => { BQ.app.action('new'); return BQ.app.S.model.ui.si === true && BQ.examples.list().every((e) => e.build().ui.si === true); }));
  }
  }
  if (part(8)) {   // ======== part 8 of 9
  await pg.goto(URL + '?ex=msd'); await wait(900);
  await ev(() => { const A = BQ.app, g = A.S.model.blocks.find((x) => x.type === 'gain'); A.edit('n', (m) => { m.params += '\nP_thermal = 44 [W]\nx_max = 2*P_thermal'; g.name = 'a_cc'; g.p.k = '1/m'; m.ui.names = true; }); A.S.tab = 'params'; A.S.paramView = 'liste'; A.changed({ hard: true }); A.refresh(); }); await wait(500);
  ok('in the list of parameters the index is written below the line', await ev(() => { const bs = [...document.querySelectorAll('#pbody .lnameb b')].map((b) => b.innerHTML); return bs.includes('P<sub>thermal</sub>') && bs.includes('x<sub>max</sub>') && BQ.app.run.pm.nErr === 0 && Math.abs(BQ.app.run.pm.vals.get('x_max').s - 88) < 1e-9; }), await ev(() => [...document.querySelectorAll('#pbody .lnameb b')].map((b) => b.innerHTML)));
  ok('renaming shows the name as it is written, underscore included', await ev(async () => { const b = [...document.querySelectorAll('#pbody .lnameb')].find((x) => /thermal/.test(x.textContent)); b.click(); await new Promise((f) => setTimeout(f, 150)); const i = document.querySelector('#pbody input.lname'); const v = i && i.value; i.blur(); return v === 'P_thermal'; }));
  await wait(200);
  ok('on the diagram the name of a signal has its index as a shifted, smaller part of the same text', await ev(() => { const el = [...document.querySelectorAll('#diag text.wname')].find((x) => /^a/.test(x.textContent) && /cc/.test(x.textContent)); if (!el) return false; const sub = el.querySelector('tspan.nsub'); return !!sub && sub.textContent === 'cc' && sub.getBoundingClientRect().height < el.getBoundingClientRect().height && sub.getBoundingClientRect().bottom >= el.firstChild.parentNode.getBoundingClientRect().top; }));
  ok('in the plots the legend and the chips show it the same way', await ev(() => { const A = BQ.app, g = A.S.model.blocks.find((x) => x.type === 'gain'); A.S.model.plots[0].sigs = [g.id + ':0']; A.S.model.plots[0].manual = true; A.changed({ hard: true }); return true; }) && await (async () => { await wait(700); return ev(() => { const chip = document.querySelector('#pChips .chip'); const gd = document.getElementById('gT0'); const ax = gd && gd.layout && gd.layout.yaxis && gd.layout.yaxis.title && gd.layout.yaxis.title.text; return !!chip && /a<sub>cc<\/sub>/.test(chip.innerHTML) && /a<sub>cc<\/sub>/.test(String(ax || '')) && gd.querySelectorAll('.ytitle tspan, .g-ytitle tspan').length >= 1; }); })(), await ev(() => [document.querySelector('#pChips') && document.querySelector('#pChips').innerHTML.slice(0, 200), document.getElementById('gT0').layout.yaxis.title]));
  // ---- phone: the controls of the animation answer a finger at once, and once (also while it plays)
  {
    const c2 = await browser.newContext({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true }), p2 = await c2.newPage();
    await p2.goto(URL + '?ex=msd&tab=plots'); await p2.waitForTimeout(1000);
    const st2 = () => p2.evaluate(() => ({ player: BQ.app.S.lay.player, playing: BQ.app.S.playing, checked: document.querySelector('#plOn').checked }));
    await p2.tap('label.animck'); await p2.waitForTimeout(400);
    const a1 = await st2();
    await p2.tap('#plPlay'); await p2.waitForTimeout(500);
    const a2 = await st2();
    await p2.tap('#plPlay'); await p2.waitForTimeout(400);
    const a3 = await st2();
    await p2.tap('#plPlay'); await p2.waitForTimeout(400);
    await p2.tap('label.animck'); await p2.waitForTimeout(900);
    const a4 = await st2();
    ok('a tap turns « Animation » on, plays, pauses — each once', a1.player && a1.checked && !a1.playing && a2.playing && !a3.playing && a3.player, [a1, a2, a3]);
    ok('while the animation plays, a tap on « Animation » unticks it and stops it, and it stays so', !a4.player && !a4.playing && !a4.checked, a4);
    ok('the box is large enough for a finger', await p2.evaluate(() => { const r = document.querySelector('label.animck').getBoundingClientRect(); return r.height >= 36 && r.width >= 34; }));
    await c2.close();
  }
  // ---- the help window on the simulation is a text to be read: a little larger than the rest, more so under a finger
  {
    const sizes = [];
    for (const touch of [false, true]) {
      const c2 = await browser.newContext({ viewport: { width: 393, height: 760 }, hasTouch: touch, isMobile: touch }), p2 = await c2.newPage();
      await p2.goto(URL + '?ex=msd&tab=sim'); await p2.waitForTimeout(800);
      await p2.evaluate(() => document.querySelector('.simtab [data-simhelp]').click()); await p2.waitForTimeout(300);
      sizes.push(await p2.evaluate(() => { const q = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize); const m = document.querySelector('.shelp').closest('.mcard, .modal > *').getBoundingClientRect(); return { p: q('.shelp p'), h: q('.shelp h3'), body: parseFloat(getComputedStyle(document.body).fontSize), fits: m.left >= 0 && m.right <= innerWidth && document.querySelector('.shelp').scrollWidth <= document.querySelector('.shelp').clientWidth + 1 }; }));
      await c2.close();
    }
    ok('its text is larger than the text of the app (15 px; 16 px on a touch screen), and still fits the window', sizes[0].p === 15 && sizes[1].p === 16 && sizes.every((z) => z.p > z.body && z.h > z.p && z.fits), sizes);
  }
  // ---- Laplace style: the text of a gain stands at the centre of gravity of its triangle, whichever way it points
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=msd'); await wait(900);
  ok('in a triangle the text is a third of the way from the base, on the axis, for the four directions and flipped', await ev(async () => {
    const A = BQ.app, gs = A.S.model.blocks.filter((x) => x.type === 'gain'); A.edit('s', (m) => { m.ui.style = 'laplace'; gs[0].rot = 0; gs[0].flip = false; gs[1].rot = 0; gs[1].flip = true; if (gs[2]) { gs[2].rot = 1; gs[2].flip = false; } }); A.changed({ hard: true });
    await new Promise((f) => setTimeout(f, 300));
    return gs.slice(0, 3).every((b) => { const el = document.querySelector('#diag [data-b="' + b.id + '"]'), sh = el.querySelector('.shape').getBoundingClientRect(), tx = el.querySelector('text.btxt').getBoundingClientRect(), g = BQ.draw.geom(b), tip = g.outs[0], v = BQ.editor.view(), horiz = Math.abs(tip.dx) > 0.5;
      const c = { x: (tx.left + tx.right) / 2, y: (tx.top + tx.bottom) / 2 }, box = { x: (sh.left + sh.right) / 2, y: (sh.top + sh.bottom) / 2 }, len = (horiz ? sh.width : sh.height), off = horiz ? (c.x - box.x) * -tip.dx : (c.y - box.y) * -tip.dy, across = horiz ? Math.abs(c.y - box.y) : Math.abs(c.x - box.x);
      return Math.abs(off - len / 6) < 2.5 * v.k && across < 2.5 * v.k; });
  }));
  await ev(() => { BQ.app.action('undo'); }); await wait(200);
  // ---- sources: the constant comes right after the step, in the palette and in the kinds of the editor
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=msd&lang=fr'); await wait(900);
  ok('the constant is the second source, after the step, in the palette and in the editor of a source; the six weather sources follow the eleven kinds, each under its own name', await ev(async () => { const A = BQ.app; A.S.family = 'src'; A.renderPalette(); const pal = [...document.querySelectorAll('#palStrip .pitem')].map((b) => b.textContent.trim()); A.select({ b: A.S.model.blocks.find((x) => x.type === 'src').id }, { open: true }); await new Promise((f) => setTimeout(f, 250)); const kinds = [...document.querySelectorAll('#pbody .kinds [data-kind]')].map((b) => b.dataset.kind); return /chelon/.test(pal[0]) && /Constante/.test(pal[1]) && kinds[0] === 'echelon' && kinds[1] === 'constante' && kinds.length === 11 && pal.length === 17 && new Set(pal).size === 17 && /Temp/.test(pal[11]) && /PV/.test(pal[13]) && kinds[7] === 'bruit' && kinds[8] === 'tableau' && kinds[9] === 'fichier' && kinds[10] === 'formule'; }), await ev(() => [...document.querySelectorAll('#palStrip .pitem')].map((b) => b.textContent.trim())));
  // ---- computer: the four families are one rectangle cut in four, flush with the edges of the palette
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=msd'); await wait(900);
  ok('the families fill the left end of the palette, from its top edge to its bottom edge, in two columns: six cells for the families, the last one, the other groups, giving some of its place to the magnifier', await ev(() => { const pal = document.querySelector('#pal').getBoundingClientRect(), f = document.querySelector('#palFam').getBoundingClientRect(), bs = [...document.querySelectorAll('#palFam button')].map((b) => b.getBoundingClientRect()), near = (a, b) => Math.abs(a - b) <= 1.5; return bs.length === 7 && near(f.left, pal.left) && near(f.top, pal.top) && near(f.bottom, pal.bottom) && near(bs[0].width, bs[1].width) && near(bs[0].height, bs[2].height) && near(bs[0].height, bs[4].height) && near(bs[0].height * 3, f.height) && near(bs[0].width * 2, f.width - 1) && near(bs[4].width, bs[0].width) && near(bs[5].width + bs[6].width, bs[0].width) && bs[6].width >= 30 && bs[5].width > 2 * bs[6].width && document.querySelectorAll('#palFam button')[5].id === 'palMoreBtn' && near(bs[6].top, bs[4].top) && near(bs[6].height, bs[4].height) && near(bs[6].right, f.right - 1) && document.querySelector('#palFam button:last-child').dataset.fam === 'find' && getComputedStyle(document.querySelector('#palFam')).borderTopLeftRadius === '0px' && document.querySelector('#palStrip').getBoundingClientRect().left >= f.right; }), await ev(() => { const pal = document.querySelector('#pal').getBoundingClientRect(), f = document.querySelector('#palFam').getBoundingClientRect(); return [pal.left, pal.top, pal.bottom, f.left, f.top, f.bottom, f.width, [...document.querySelectorAll('#palFam button')].map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height])]; }));
  await pg.setViewportSize({ width: 393, height: 760 }); await wait(300);
  ok('on a phone too: one rectangle cut in cells, flush with the edges of the palette, square corners, no name cut', await ev(() => { const pal = document.querySelector('#pal').getBoundingClientRect(), f = document.querySelector('#palFam').getBoundingClientRect(), bs = [...document.querySelectorAll('#palFam button')]; return Math.abs(f.left - pal.left) < 0.6 && f.top - pal.top < 1.6 && Math.abs(pal.bottom - f.bottom) < 0.6 && getComputedStyle(document.querySelector('#palFam')).borderTopLeftRadius === '0px' && bs.length === 7 && bs.every((b) => b.scrollWidth <= b.clientWidth + 1) && Math.abs(bs[0].getBoundingClientRect().height - bs[2].getBoundingClientRect().height) < 1.5 && Math.abs(bs[4].getBoundingClientRect().width + bs[5].getBoundingClientRect().width + bs[6].getBoundingClientRect().width - f.width) < 2 && bs[6].getBoundingClientRect().width >= 26 && bs[6].getBoundingClientRect().height >= 26; }));
  await pg.setViewportSize(vp0); await wait(200);

  // ---- the keyboard of the diagram (js/keys.js): the space bar, a letter for a block, the list
  {
    const lang0 = await ev(() => BQ.lang);
    await pg.goto(URL + '?ex=msd&lang=es'); await wait(900);
    const nb = () => ev(() => BQ.app.S.model.blocks.length), view = () => ev(() => document.getElementById('world').getAttribute('transform'));
    const at = await ev(() => { const r = document.getElementById('diag').getBoundingClientRect(); return [r.left + 70, r.bottom - 100]; }), press = async (k) => { await pg.keyboard.press(k); await wait(150); };
    const mid = (sel) => ev((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    const fit = await view(), n0 = await nb(), zoom = async () => { await ev(() => { BQ.app.action('zoomin'); BQ.app.action('zoomin'); }); await wait(60); };
    await pg.mouse.move(...at); await zoom(); const z = await view(); await press(' ');
    ok('keys: the space bar shows the whole diagram', z !== fit && await view() === fit, [fit, z, await view()]);
    await press('i');
    const r1 = await ev(([x, y]) => { const A = BQ.app, b = A.S.model.blocks[A.S.model.blocks.length - 1], g = BQ.draw.geom(b), p = BQ.editor.toWorld(x, y); return { type: b.type, sel: A.S.sel.length === 1 && A.S.sel[0].b === b.id, d: Math.hypot(b.x + g.w / 2 - p.x, b.y + g.h / 2 - p.y) }; }, at);
    ok('keys: I puts an integrator down under the pointer, selected', await nb() === n0 + 1 && r1.type === 'integ' && r1.sel && r1.d < 12, r1);
    await press('r'); await press('Shift+F'); ok('keys: R and Shift + F turn and flip it', await nb() === n0 + 1 && await ev(() => { const b = BQ.app.S.model.blocks.slice(-1)[0]; return b.rot === 1 && b.flip === true; }));
    await ev(() => { BQ.app.undo(); BQ.app.undo(); BQ.app.undo(); }); await wait(150); ok('keys: undone', await nb() === n0);
    const got = []; for (const [k] of await ev(() => BQ.keys.BLOCKS.filter((q) => q[1]).map((q) => [q[0]]))) { await press(k); got.push(await ev((k) => { const b = BQ.app.S.model.blocks.slice(-1)[0], e = BQ.keys.BLOCKS.find((q) => q[0] === k); return b.type === e[1] && (b.type !== 'src' || b.p.kind === e[2].kind); }, k)); await ev(() => BQ.app.undo()); }
    ok('keys: every letter gives its block; none is R or F, none is there twice', got.length === 12 && got.every(Boolean) && await nb() === n0 && await ev(() => { const L = BQ.keys.BLOCKS.map((q) => q[0]); return new Set(L).size === L.length && !L.includes('r') && !L.includes('f'); }), got);
    await pg.keyboard.down('g'); await pg.keyboard.down('g'); await pg.keyboard.down('g'); await pg.keyboard.up('g'); await wait(150); ok('keys: held down, one block only', await nb() === n0 + 1); await ev(() => BQ.app.undo()); await wait(100);
    // elsewhere: nothing
    await zoom(); const z2 = await view();
    await pg.mouse.move(...await mid('#pbody')); await press('i'); await press(' '); const a = [await nb() === n0, await view() === z2];
    await pg.mouse.move(...await mid('#plots')); await press('i'); await press(' '); a.push(await nb() === n0, await view() === z2);
    ok('keys: over the panel or the plots, neither the letters nor the space bar touch the diagram', a.every(Boolean), a);
    await pg.click('#palFam [data-fam=find]'); await pg.mouse.move(...at); await pg.keyboard.type('i g'); await wait(150); ok('keys: in a field they are text, even with the pointer over the diagram', await nb() === n0 && await view() === z2 && await ev(() => document.getElementById('palQ').value) === 'i g'); await press('Escape'); await press('Escape');
    // a button clicked last is not pressed again by the space bar; one reached with Tab is
    await pg.click('#palFam [data-fam=cont]'); await pg.click('#palStrip [data-pal="0"]'); await wait(100); await pg.mouse.move(...at); await press(' ');
    ok('keys: after a click on the palette, the space bar fits the diagram and leaves the choice alone', await view() === fit && await ev(() => !!BQ.app.S.place), [fit, await view()]); await press('Escape');
    await ev(() => document.getElementById('tabAdd').previousElementSibling); const t0 = await ev(() => BQ.app.tabs.length); await pg.keyboard.press('Tab'); await ev(() => document.getElementById('tabAdd').focus()); await press(' '); ok('keys: a button reached with Tab is still pressed by the space bar', await ev(() => BQ.app.tabs.length) === t0 + 1);
    await pg.goto(URL + '?ex=msd&lang=es'); await wait(900); await pg.mouse.move(...at);
    await press('?'); const h = await ev(() => ({ open: !document.getElementById('modal').hidden, txt: document.getElementById('mbox').textContent, n: document.querySelectorAll('#mbox .kblk li').length, tip: BQ.keys.of({ type: 'integ', preset: {} }) }));
    await press('i'); ok('keys: « ? » lists them, and nothing is put down behind the list', h.open && /Integrador/.test(h.txt) && /Texto/.test(h.txt) && h.n === 13 && h.tip === 'I' && await nb() === n0, h); await press('Escape');
    await pg.click('.menub'); await pg.click('#menu [data-act=keys]'); await wait(100); ok('keys: the list from the menu too', await ev(() => !!document.querySelector('.modal.keysm .keys'))); await press('Escape');
    await pg.click('#palFam [data-fam=cont]'); ok('keys: the palette says the letter', await ev(() => /\(atajo: I\)$/.test(document.querySelector('#palStrip [data-pal="0"]').title)));
    await ev((l) => BQ.app.setLang(l), lang0);
  }
  // ---- the palette put away and back
  {
    await pg.goto(URL + '?ex=msd&lang=es'); await wait(900);
    const st = () => ev(() => { const R = (s) => document.querySelector(s).getBoundingClientRect(), b = R('#palTog svg'); return { off: document.getElementById('pal').classList.contains('off'), h: R('#pal').height, cv: R('#diag').height, bottom: R('#pal').bottom, x: b.left + b.width / 2, cells: [...document.querySelectorAll('#palStrip .pitem, #palFam button')].filter((e) => e.offsetParent).length, tip: document.getElementById('palTog').title, k: BQ.editor.view().k, fitted: BQ.editor.fitted() }; });
    const a = await st(); await pg.click('#palTog'); await wait(300); const b = await st();
    ok('palette: a button puts it away — a thin line is left where it stood, the diagram takes the room', !a.off && a.cells > 5 && /Ocultar/.test(a.tip) && b.off && b.cells === 0 && b.h < 32 && b.bottom === a.bottom && b.cv > a.cv + 20 && b.k >= a.k && b.fitted && /Mostrar/.test(b.tip), [a, b]);
    ok('palette: the button that brings it back is at the same end of that line', Math.abs(a.x - b.x) < 12, [a.x, b.x]);
    await pg.reload(); await wait(900); ok('palette: still away when the app is opened again', (await st()).off);
    { const at = await ev(() => { const r = document.getElementById('diag').getBoundingClientRect(); return [r.left + 70, r.bottom - 100]; }), n = await ev(() => BQ.app.S.model.blocks.length); await pg.mouse.move(...at); await pg.keyboard.press('g'); await wait(150); ok('palette: away, the letters still put a block down', await ev(() => BQ.app.S.model.blocks.length) === n + 1 && (await st()).off); await ev(() => BQ.app.undo()); await wait(100); }
    await ev(() => BQ.app.action('zoomin')); const k1 = (await st()).k; await pg.click('#palTog'); await wait(300); const c = await st();
    ok('palette: back as it was; a view zoomed by hand is left alone', !c.off && c.cells === a.cells && Math.abs(c.h - a.h) < 1 && c.k === k1, [a, c]);
  }
  // ---- looking for a block (js/search.js): the magnifier of the palette, and the quick box of the keyboard
  {
    const lang0 = await ev(() => BQ.lang);
    await pg.goto(URL + '?ex=msd&lang=es'); await wait(900);
    const st = () => ev(() => { const A = BQ.app; return { fam: A.S.family, find: document.querySelector('#pal').classList.contains('find'), focus: document.activeElement.id, names: [...document.querySelectorAll('#palStrip .pitem span')].map((x) => x.textContent), fams: getComputedStyle(document.querySelector('#palFam')).display !== 'none', box: getComputedStyle(document.querySelector('#palFind')).display !== 'none', n: document.querySelector('#palQn').textContent, place: A.S.place && A.S.place.type, q: document.querySelector('#palQ').value, nb: A.S.model.blocks.length, nn: A.S.model.notes.length }; });
    const s0 = await st();
    ok('search: closed, the palette shows its families and no field', s0.fams && !s0.box && !s0.find);
    await pg.click('#palFam [data-fam=cont]'); await pg.click('#palFam [data-fam=find]'); await wait(80);
    const s1 = await st();
    ok('search: the magnifier puts a field in the place of the families, with the keyboard in it, and the strip shows every block', s1.find && !s1.fams && s1.box && s1.focus === 'palQ' && s1.names.length === await ev(() => BQ.search.entries().length) && s1.names[0] === 'Escalón', s1);
    await pg.keyboard.type('Retar'); await wait(80);
    const s2 = await st();
    ok('search: typing keeps the blocks that answer, of every family, and says how many', JSON.stringify(s2.names) === JSON.stringify(['Retardo puro', 'Retardo unitario', 'Retardo de N períodos']) && s2.n === '3 bloques' && s2.focus === 'palQ' && s2.q === 'Retar', s2);
    ok('search: the names of the results are whole', await ev(() => [...document.querySelectorAll('#palStrip .pitem span')].every((x) => x.scrollWidth <= x.clientWidth + 1)));
    await pg.fill('#palQ', 'xyzzy'); await wait(80);
    const s3 = await st();
    ok('search: nothing found is said', s3.names.length === 0 && s3.n === 'Ningún bloque para «xyzzy»', s3);
    await pg.fill('#palQ', '1/s'); await wait(80);
    await pg.click('#palStrip [data-pal="0"]'); await wait(120);
    const s4 = await st();
    ok('search: a result is a cell of the palette — a click chooses the block to put down, and the search stays', s4.place === 'integ' && s4.find && JSON.stringify(s4.names) === JSON.stringify(['Integrador']) && await ev(() => document.querySelector('#palStrip .pitem').classList.contains('on')), s4);
    { const r = await ev(() => { const d = document.getElementById('diag').getBoundingClientRect(); return [d.left + 60, d.bottom - 90]; }); await pg.mouse.click(r[0], r[1]); await wait(200); }
    const s5 = await st();
    ok('search: the block chosen is put down by a click on the diagram', s5.nb === s0.nb + 1 && await ev(() => { const A = BQ.app, b = A.S.model.blocks[A.S.model.blocks.length - 1]; return b.type === 'integ' && A.S.sel.length === 1 && A.S.sel[0].b === b.id; }), s5);
    await ev(() => BQ.app.undo()); await wait(150);
    await pg.click('#palQ'); await pg.fill('#palQ', 'gan'); await pg.keyboard.press('Enter'); await wait(120);
    const s6 = await st();
    ok('search: Enter chooses the first block found and leaves the field', s6.place === 'gain' && s6.focus !== 'palQ' && s6.find, s6);
    await pg.keyboard.press('Escape'); await wait(80);
    const s7 = await st();
    ok('search: Escape lets the block go first…', s7.place === null && s7.find, s7);
    await pg.keyboard.press('Escape'); await wait(80);
    const s8 = await st();
    ok('search: … then closes the search: the family that was shown is back', !s8.find && s8.fam === 'cont' && s8.fams && !s8.box && s8.names[0] === 'Integrador', s8);
    await pg.click('#palFam [data-fam=find]'); await pg.keyboard.type('nota'); await wait(80);
    ok('search: the Text block is found too', await pg.locator('#palStrip [data-palnote]').count() === 1 && await pg.locator('#palStrip [data-pal]').count() === 0);
    await pg.keyboard.press('Escape'); await wait(80);
    ok('search: Escape in the field closes it', !(await st()).find);
    await pg.click('#palFam [data-fam=find]'); await pg.click('#palQx'); await wait(80);
    ok('search: its cross closes it', !(await st()).find && (await st()).fam === 'cont');
    await pg.click('#langs [data-lang=fr]'); await wait(200); await pg.click('#palFam [data-fam=find]'); await wait(80);
    ok('search: the field and its button are in the language of the page', await ev(() => document.querySelector('#palQ').placeholder === 'Chercher un bloc' && document.querySelector('#palQx').title === 'Fermer la recherche' && /^Chercher un bloc/.test(document.querySelector('#palFam [data-fam=find]').title)));
    await pg.keyboard.type('integrator'); await wait(80);
    ok('search: a name of another language is found all the same', JSON.stringify((await st()).names) === JSON.stringify(['Intégrateur']));
    await pg.click('#palQx'); await pg.click('#langs [data-lang=es]'); await wait(200);
    // (a function of the expressions is no block: its name leads to the blocks in which it is written)
    await pg.click('#palFam [data-fam=find]'); await pg.keyboard.type('log'); await wait(80);
    { const sf = await st(), tt = await ev(() => [...document.querySelectorAll('#palStrip .pitem')].map((x) => x.title.replace(/ \([^()]*: [A-Z]\)/, '')));
      ok('search: the name of a function — « log » — finds the blocks in which it is written, the Function block first; each one says why', JSON.stringify(sf.names) === JSON.stringify(['Función', 'Si / Si no', 'Fórmula', 'Ecuaciones de estado']) && sf.n === '4 bloques' && JSON.stringify(tt) === JSON.stringify(sf.names.map((x) => x + ' — se escribe aquí: log(…)')), [sf, tt]); }
    await pg.keyboard.press('Enter'); await wait(120);
    ok('search: … and Enter chooses the Function block, as for any other result', (await st()).place === 'fn', await st());
    await pg.keyboard.press('Escape'); await wait(80); await pg.click('#palQx'); await wait(80);

    // the quick box
    const qs = () => ev(() => { const q = document.getElementById('quick'); if (!q) return null; const r = q.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, focus: document.activeElement === q.querySelector('input'), items: [...q.querySelectorAll('.q-it b')].map((x) => x.textContent), on: [...q.querySelectorAll('.q-it')].findIndex((x) => x.classList.contains('on')), none: (q.querySelector('.q-none') || {}).textContent || '' }; });
    const P = await ev(() => { const d = document.getElementById('diag').getBoundingClientRect(); return [Math.round(d.left + 140), Math.round(d.bottom - 120)]; });
    await pg.mouse.move(P[0] - 30, P[1] - 30); await pg.mouse.move(P[0], P[1]); await pg.keyboard.press('/'); await wait(120);
    const q1 = await qs();
    ok('quick box: « / » opens it under the pointer, the keyboard in its field, every block listed, the first one marked', q1 && q1.focus && q1.x <= P[0] && q1.r > P[0] && q1.y <= P[1] && q1.y > P[1] - 60 && q1.items.length === await ev(() => BQ.search.entries().length) && q1.on === 0, [q1, P]);
    await pg.keyboard.type('retardo'); await wait(80);
    await pg.keyboard.press('ArrowDown'); await wait(50);
    const q2 = await qs();
    ok('quick box: typing keeps what answers; the arrows move the mark', q2 && JSON.stringify(q2.items) === JSON.stringify(['Retardo puro', 'Retardo unitario', 'Retardo de N períodos']) && q2.on === 1, q2);
    await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('ArrowUp'); await wait(50);
    ok('quick box: the mark goes round', (await qs()).on === 2);
    const nb0 = await ev(() => BQ.app.S.model.blocks.length);
    await pg.keyboard.press('Enter'); await wait(250);
    ok('quick box: Enter puts the marked block down, its middle under the pointer, selected — and the box is gone', await ev(([P, nb0]) => { const A = BQ.app, b = A.S.model.blocks[A.S.model.blocks.length - 1], g = BQ.draw.geom(b), d = document.getElementById('diag').getBoundingClientRect(), v = BQ.editor.view(); const cx = d.left + v.x + (g.x + g.w / 2) * v.k, cy = d.top + v.y + (g.y + g.h / 2) * v.k; return A.S.model.blocks.length === nb0 + 1 && b.type === 'delayn' && Math.abs(cx - P[0]) <= 6 * v.k + 1 && Math.abs(cy - P[1]) <= 6 * v.k + 1 && A.S.sel.length === 1 && A.S.sel[0].b === b.id && !document.getElementById('quick') && b.x % 10 === 0 && b.y % 10 === 0; }, [P, nb0]));
    await pg.keyboard.press('Control+z'); await wait(150);
    ok('quick box: one undo takes the block away', await ev((nb0) => BQ.app.S.model.blocks.length === nb0, nb0));
    await pg.keyboard.press('Control+f'); await wait(120);
    ok('quick box: Ctrl + F opens it too', !!(await qs()));
    await pg.keyboard.type('zzz'); await wait(60);
    ok('quick box: nothing found is said, and Enter does nothing', (await qs()).none === 'Ningún bloque para «zzz»' && (await pg.keyboard.press('Enter'), await wait(80), !!(await qs())) && await ev((nb0) => BQ.app.S.model.blocks.length === nb0, nb0));
    await pg.keyboard.press('Escape'); await wait(60);
    ok('quick box: Escape closes it and nothing else (the selection stays)', !(await qs()));
    await pg.keyboard.press('/'); await wait(100); await pg.keyboard.type('seno'); await wait(60);
    await pg.click('#quick .q-it'); await wait(250);
    ok('quick box: a click on a line puts that block down', await ev((nb0) => { const A = BQ.app, b = A.S.model.blocks[A.S.model.blocks.length - 1]; return A.S.model.blocks.length === nb0 + 1 && b.type === 'src' && b.p.kind === 'sinus' && !document.getElementById('quick'); }, nb0));
    await pg.keyboard.press('Control+z'); await wait(150);
    await pg.keyboard.press('/'); await wait(100); await pg.keyboard.type('abs'); await wait(60);
    ok('quick box: the name of a function — « abs » —: the block of that name first, then the blocks in which it is written, which say so on a second line, whole', await ev(() => { const it = [...document.querySelectorAll('#quick .q-it')], why = it.map((x) => (x.querySelector('em') || {}).textContent || ''); return JSON.stringify(it.map((x) => x.querySelector('b').textContent)) === JSON.stringify(['Valor absoluto', 'Función', 'Si / Si no', 'Fórmula', 'Ecuaciones de estado']) && JSON.stringify(why) === JSON.stringify(['', 'se escribe aquí: abs(…)', 'se escribe aquí: abs(…)', 'se escribe aquí: abs(…)', 'se escribe aquí: abs(…)']) && it.every((x) => [...x.querySelectorAll('em')].every((q) => q.scrollWidth <= q.clientWidth + 1))   /* (the name itself may be cut short where the font is wide, as for any line of the box) */ && it[1].getBoundingClientRect().height > it[0].getBoundingClientRect().height; }), await ev(() => [...document.querySelectorAll('#quick .q-it')].map((x) => x.textContent)));
    await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter'); await wait(250);
    ok('quick box: Enter on such a line puts the Function block down, selected', await ev((nb0) => { const A = BQ.app, b = A.S.model.blocks[A.S.model.blocks.length - 1]; return A.S.model.blocks.length === nb0 + 1 && b.type === 'fn' && Object.keys(b).every((k) => k !== 'wr') && A.S.sel.length === 1 && A.S.sel[0].b === b.id && !document.getElementById('quick'); }, nb0));
    await pg.keyboard.press('Control+z'); await wait(150);
    await pg.keyboard.press('/'); await wait(100);
    await pg.mouse.click(P[0] - 120, P[1] - 150); await wait(100);
    ok('quick box: a click beside it closes it', !(await qs()));
    { const nn0 = await ev(() => BQ.app.S.model.notes.length); await pg.mouse.move(P[0], P[1]); await pg.keyboard.press('/'); await wait(100); await pg.keyboard.type('texto'); await pg.keyboard.press('Enter'); await wait(300);
      ok('quick box: the Text block is put down where the pointer is, its form open', await ev(([P, nn0]) => { const A = BQ.app, n = A.S.model.notes[A.S.model.notes.length - 1], p = BQ.editor.toWorld(P[0], P[1]); return A.S.model.notes.length === nn0 + 1 && Math.abs(n.x - p.x) <= 5 && Math.abs(n.y - p.y) <= 5; }, [P, nn0]));
      await ev(() => { BQ.app.closeModal && BQ.app.closeModal(); BQ.app.undo(); }); await wait(200); }
    await pg.keyboard.press('Escape'); await ev(() => BQ.app.select(null)); await wait(80);
    // (not over the diagram: the middle of what is in view)
    await pg.mouse.move(40, 20); await pg.keyboard.press('/'); await wait(120);
    ok('quick box: the pointer elsewhere — it opens over the diagram all the same', await ev(() => { const q = document.getElementById('quick'), d = document.getElementById('diag').getBoundingClientRect(); if (!q) return false; const r = q.getBoundingClientRect(); return r.left >= d.left && r.right <= d.right && r.top >= d.top; }));
    await pg.keyboard.press('Escape'); await wait(60);
    // (a « / » typed in a field is a character)
    await ev(() => { BQ.app.S.tab = 'params'; BQ.app.refresh(); }); await wait(150);
    const pf = await ev(() => { const el = document.querySelector('#pbody textarea, #pbody [contenteditable], #pbody input'); if (!el) return false; el.focus(); return true; });
    await pg.keyboard.press('/'); await wait(100);
    ok('quick box: « / » typed in a field stays a character', pf && !(await qs()));
    await pg.keyboard.press('Control+z'); await ev(() => { document.activeElement.blur(); BQ.app.S.tab = 'bloc'; BQ.app.refresh(); }); await wait(100);
    await ev(() => BQ.app.action('examples')); await wait(150); await pg.keyboard.press('/'); await wait(100);
    ok('quick box: not over a window', !(await qs()));
    await ev(() => BQ.app.closeModal()); await wait(80);
    // on a phone: the search of the palette, with a finger
    const cp = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await cp.addInitScript(() => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    const pp = await cp.newPage(); await pp.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pp.goto(URL + '?lang=es'); await pp.waitForTimeout(800);
    await pp.tap('#palFam [data-fam=find]'); await pp.waitForTimeout(150);
    ok('phone: the magnifier opens the field, as wide as the families were, and the strip keeps its place', await pp.evaluate(() => { const b = document.querySelector('#palFind').getBoundingClientRect(), s = document.querySelector('#palStrip').getBoundingClientRect(), p = document.querySelector('#pal').getBoundingClientRect(), i = document.querySelector('#palQ'); return document.activeElement === i && Math.abs(b.left - p.left) < 1 && b.width > 150 && b.width < 180 && s.left >= b.right && s.right <= p.right + 1 && parseFloat(getComputedStyle(i).fontSize) >= 16; }));
    await pp.fill('#palQ', 'satur'); await pp.waitForTimeout(100);
    await pp.tap('#palStrip [data-pal="0"]'); await pp.waitForTimeout(200);
    ok('phone: a tap on a result chooses the block and lets the keyboard go (the field loses it)', await pp.evaluate(() => BQ.app.S.place && BQ.app.S.place.type === 'sat' && document.activeElement !== document.querySelector('#palQ')));
    { const d = await pp.evaluate(() => { const r = document.getElementById('diag').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await pp.touchscreen.tap(d[0], d[1]); await pp.waitForTimeout(250); }
    ok('phone: a tap on the diagram puts it down', await pp.evaluate(() => BQ.app.S.model.blocks.some((b) => b.type === 'sat')));
    await pp.tap('#palQx'); await pp.waitForTimeout(100);
    ok('phone: the cross brings the families back', await pp.evaluate(() => !document.querySelector('#pal').classList.contains('find') && BQ.app.S.family !== 'find'));
    await cp.close();
    await ev((l) => BQ.app.setLang(l), lang0);                               // (the language of the page: as it was, and remembered so)
    await pg.goto(URL + '?ex=msd'); await wait(900);
  }
  // ---- Laplace style: in 1/s the bar is as far from the 1 as from the s
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=msd'); await wait(900);
  ok('the bar of 1/s stands midway between the foot of the 1 and the top of the s, clear of both', await ev(async () => {
    const A = BQ.app; A.edit('s', (m) => { m.ui.style = 'laplace'; }); await new Promise((f) => setTimeout(f, 300));
    const b = A.S.model.blocks.find((x) => x.type === 'integ'), el = document.querySelector('#diag [data-b="' + b.id + '"]'), [t1, ts] = el.querySelectorAll('text.frac'), bar = el.querySelector('path.thin');
    const cs = getComputedStyle(t1), cv = document.createElement('canvas').getContext('2d'); cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m1 = cv.measureText('1'), ms = cv.measureText('s'), y1 = +t1.getAttribute('y'), ys = +ts.getAttribute('y'), yb = +/M[\d.]+ ([\d.]+)/.exec(bar.getAttribute('d'))[1], hw = parseFloat(getComputedStyle(bar).strokeWidth) / 2;
    const above = (yb - hw) - (y1 + m1.actualBoundingBoxDescent), below = (ys - ms.actualBoundingBoxAscent) - (yb + hw);
    window._frac = [above, below, cs.dominantBaseline];
    return cs.dominantBaseline === 'alphabetic' && above >= 2.2 && below >= 2.2 && Math.abs(above - below) <= 0.9;
  }), await ev(() => window._frac));
  await ev(() => { BQ.app.action('undo'); }); await wait(200);
  // ---- a finger held on the background, then dragged, draws the selection rectangle; dragged at once it moves the view
  {
    const c3 = await browser.newContext({ viewport: { width: 1366, height: 800 }, hasTouch: true }), p3 = await c3.newPage(), cdp = await c3.newCDPSession(p3);
    await p3.goto(URL + '?ex=msd'); await p3.waitForTimeout(900);
    // (the fitted diagram can reach up to the status line: the view is moved down, so that the finger starts on the background)
    await p3.evaluate(() => { const v = BQ.editor.view(); BQ.editor.view({ x: v.x, y: v.y + 40, k: v.k }); }); await p3.waitForTimeout(100);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const G0 = await p3.evaluate(() => { const r = document.querySelector('#diag').getBoundingClientRect(), bs = BQ.app.S.model.blocks, v = BQ.editor.view(), cl = (x, y) => [r.left + v.x + x * v.k, r.top + v.y + y * v.k]; const xs = bs.map((b) => b.x), ys = bs.map((b) => b.y); return { a: cl(Math.min(...xs) - 30, Math.min(...ys) - 30), b: cl(Math.max(...xs) + 90, Math.max(...ys) + 70), n: bs.length, view: v }; });
    // held, then dragged across the whole diagram
    await touch('touchStart', G0.a[0], G0.a[1]); await p3.waitForTimeout(550);
    const armed = await p3.evaluate(() => !!document.querySelector('#diag .holdring'));
    for (let i = 1; i <= 6; i++) { await touch('touchMove', G0.a[0] + (G0.b[0] - G0.a[0]) * i / 6, G0.a[1] + (G0.b[1] - G0.a[1]) * i / 6); await p3.waitForTimeout(30); }
    const drawing = await p3.evaluate(() => !!document.querySelector('#diag .rubber') && !document.querySelector('#diag .holdring'));
    await touch('touchEnd'); await p3.waitForTimeout(300);
    const R1 = await p3.evaluate(() => ({ sel: BQ.app.S.sel.filter((x) => x.b).length, view: BQ.editor.view() }));
    ok('a finger held on the background shows a ring; dragged then, it draws the rectangle and selects the blocks inside, without moving the view', armed && drawing && R1.sel === G0.n && R1.view.x === G0.view.x && R1.view.y === G0.view.y, [armed, drawing, R1, G0.n]);
    // dragged at once: the view moves, nothing is selected
    await p3.evaluate(() => { BQ.app.S.sel = []; BQ.app.refresh(); });
    await touch('touchStart', G0.a[0], G0.a[1]); await p3.waitForTimeout(40);
    for (let i = 1; i <= 5; i++) { await touch('touchMove', G0.a[0] + 16 * i, G0.a[1] + 10 * i); await p3.waitForTimeout(20); }
    await p3.waitForTimeout(500);
    const mid = await p3.evaluate(() => !document.querySelector('#diag .rubber') && !document.querySelector('#diag .holdring'));
    await touch('touchEnd'); await p3.waitForTimeout(250);
    const R2 = await p3.evaluate(() => ({ sel: BQ.app.S.sel.length, view: BQ.editor.view() }));
    ok('a finger dragged at once moves the view as before, and no rectangle comes later', mid && R2.sel === 0 && Math.abs(R2.view.x - G0.view.x - 80) < 3 && Math.abs(R2.view.y - G0.view.y - 50) < 3, [mid, R2, G0.view]);
    // held and lifted without moving: nothing happens; held on a block: no rectangle (the block is selected)
    await touch('touchStart', G0.a[0] + 80, G0.a[1] + 50); await p3.waitForTimeout(550); await touch('touchEnd'); await p3.waitForTimeout(250);
    const R3 = await p3.evaluate(() => ({ sel: BQ.app.S.sel.length, ring: !!document.querySelector('#diag .holdring, #diag .rubber') }));
    const bc = await p3.evaluate(() => { const b = BQ.app.S.model.blocks[0], r = document.querySelector('#diag [data-b="' + b.id + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await touch('touchStart', bc[0], bc[1]); await p3.waitForTimeout(550);
    const onBlock = await p3.evaluate(() => !!document.querySelector('#diag .holdring'));
    await touch('touchEnd'); await p3.waitForTimeout(250);
    ok('held and lifted, nothing is left behind; held on a block, no rectangle is armed', R3.sel === 0 && !R3.ring && !onBlock, [R3, onBlock]);
    await c3.close();
  }
  // ---- a simulation that takes long (js/simjob.js): beside the page, with a button. The limits are lowered, so that a short model does for a long one
  {
    const nap = (f) => pl.waitForFunction(f, null, { timeout: 30000 });
    const cl = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }), pl = await cl.newPage(), el = [];
    await cl.addInitScript(() => { window.BQ_SIM = { sync: 20, manual: 60, show: 0 }; try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* */ } });
    pl.on('pageerror', (e) => el.push(e.message)); await pl.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pl.goto(URL); await pl.waitForTimeout(500);
    // a loop switched 2000 times a second, for 1.5 s: about a second of computation
    const M = { app: 'bloquitos', v: 1, name: 'long', nid: 99, params: 'k = 50 [1/s]', ui: { si: true }, sim: { tEnd: '1.5' }, plots: [{ id: 'p1', type: 'time', sigs: ['y:0'] }],
      blocks: [{ id: 'r', type: 'src', x: 40, y: 80, name: 'r', p: { kind: 'creneau', low: '0', high: '1', T: '5e-4', r: '50', t0: '0' } }, { id: 's', type: 'sum', x: 160, y: 80, pos: [180, 270], p: { signs: '+-' } }, { id: 'g', type: 'gain', x: 260, y: 80, p: { k: 'k' } }, { id: 'y', type: 'integ', x: 370, y: 80, name: 'y', p: { x0: '0' } }, { id: 'a', type: 'abs', x: 500, y: 80, name: 'a', p: {} }],
      wires: [['r', 's', 0], ['s', 'g', 0], ['g', 'y', 0], ['y', 's', 1], ['y', 'a', 0]].map(([a, b, i], n) => ({ id: 'w' + n, from: [a, 0], to: [b, i] })) };
    const st = () => pl.evaluate(() => ({ w: BQ.app.run.wait, pill: document.querySelector('#stat').textContent, btn: document.querySelector('#simBtn').hidden ? '' : document.querySelector('#simBtn').textContent, bar: !document.querySelector('#simBar').hidden, old: document.querySelector('#diag').classList.contains('old'), stale: document.querySelector('#plots').classList.contains('stale') }));
    const edit = (f) => pl.evaluate((f) => { const t0 = performance.now(); BQ.app.edit('t', new Function('m', f)); return performance.now() - t0; }, f);
    await pl.evaluate((m) => { BQ.app.setLang('en'); BQ.app.open(JSON.stringify(m)); }, M);
    await nap(() => BQ.app.run.wait === 'busy' && !document.querySelector('#simBtn').hidden); let s0 = await st();
    ok('a long simulation: it runs beside the page, which says so, with a button to stop it', s0.w === 'busy' && /^Simulating… \d+ %$/.test(s0.pill) && s0.btn === 'Stop' && s0.bar, s0);
    await nap(() => !BQ.app.run.wait); s0 = await st();
    ok('… then its curves are shown, and there is no button any more', s0.pill === 'Simulation up to date' && !s0.btn && !s0.bar && !s0.stale && await pl.evaluate(() => { const r = BQ.app.run; return r.res.t.length > 2000 && r.ms > 60 && r.sys.signals.length === 5 && document.querySelector('#gT0').data[0].x.length > 1000; }), s0);
    ok('… the same numbers as in the page', await pl.evaluate(() => { const o = BQ.simrun.compute(BQ.simrun.prepare(BQ.app.S.root))[0].res; return JSON.stringify(o.Y) === JSON.stringify(BQ.app.run.res.Y); }));
    for (const [what, f] of [['a block moved', 'm.blocks[0].y += 20'], ['a signal plotted', "m.plots[0].sigs.push('r:0')"], ['a signal renamed', "m.blocks[3].name = 'z'"], ['a comment', "m.params += '  % gain'"]]) { await edit(f); ok('… nothing to compute again: ' + what, (await st()).w === ''); }
    await edit("m.params = m.params.replace('50', '60')"); await nap(() => document.querySelector('#plots').classList.contains('stale')); s0 = await st();      // (the plots are drawn at the next frame)
    ok('a change that matters: nothing runs by itself, the curves stay and are said to be old, and « Simulate » is there', s0.w === 'stale' && s0.pill === 'Curves from before the last change' && s0.btn === 'Simulate' && s0.bar && s0.old && s0.stale, s0);
    await edit("m.blocks.push(Object.assign(BQ.blocks.create('gain', { k: '2' }), { id: 'n', x: 500, y: 200, name: 'n' })); m.wires.push({ id: 'wn', from: ['y', 0], to: ['n', 0] }); m.blocks = m.blocks.filter((b) => b.id !== 'a'); m.wires = m.wires.filter((w) => w.to[0] !== 'a')");
    ok('… also when blocks come and go', (await st()).w === 'stale' && await pl.evaluate(() => document.querySelector('#gT0').data[0].x.length > 1000));
    await pl.click('#simBtn'); await nap(() => document.querySelector('#simBtn').textContent === 'Stop'); 
    // (looked at and stopped in the same breath: the run may end at any time)
    await nap(() => { const gd = document.querySelector('#gT0'), L = BQ.app.live, n = gd.data[0].x.length; if (!L || n >= 2000) return false; window.__live = { n, stale: document.querySelector('#plots').classList.contains('stale'), sig: BQ.app.signals().some((q) => q.block === 'n') }; document.querySelector('#simBtn').click(); return true; });
    s0 = await st(); { const v = await pl.evaluate(() => window.__live); ok('its curves are drawn while it runs, and are not said to be old', v.n > 2 && !v.stale && v.sig, v); }
    ok('« Stop »: its curves stay, as far as they go, and it is said', s0.w === '' && s0.btn === 'Simulate' && /^Stopped at t = .* of 1.5 s$/.test(s0.pill) && s0.bar && !s0.old && !s0.stale, s0);
    const pt = await pl.evaluate(() => { const A = BQ.app, r = A.run, o = BQ.simrun.compute(BQ.simrun.prepare(A.S.root))[0].res, n = r.res.t.length, te = document.querySelector('#gT0')._fullLayout.xaxis.range[1]; return { n, all: o.t.length, t: r.part.t, same: r.res.t[n - 1] <= r.part.t && r.res.Y.every((Y, k) => Y.every((v, i) => Object.is(v, o.Y[k][i]))) && r.res.t.every((v, i) => v === o.t[i]), te, csv: A.csvFile().text.trim().split('\n').length, rep: BQ.report.build({}).map((p) => p.textContent).join(' ').includes('Incomplete simulation.'), ai: A.aiSays().join(' ') }; });
    ok('… the very points of the whole simulation, the time axis whole, the CSV with them, the report says it', pt.n > 2 && pt.n < pt.all && pt.same && pt.te === 1.5 && pt.csv >= pt.n && pt.csv < pt.n + 5 && pt.rep && /stopped the computation/.test(pt.ai), pt);
    await edit('m.blocks[0].y += 20'); ok('… a block moved: still there', /^Stopped/.test((await st()).pill));
    await pl.click('#simBar [data-act=dtshut]'); s0 = await st(); ok('… the notice over the curves put away: it is still said beside the diagram', !s0.bar && /^Stopped/.test(s0.pill) && s0.btn === 'Simulate', s0); await pl.click('#simBtn');
    await nap(() => !BQ.app.run.wait); ok('« Simulate »: the whole of it again', (await st()).pill === 'Simulation up to date' && await pl.evaluate(() => BQ.app.run.sys.signals.some((q) => q.block === 'n')));
    ok('undone, twice: the curves of then come back at once', await pl.evaluate(() => { BQ.app.undo(); BQ.app.undo(); const w = BQ.app.run.wait; BQ.app.undo(); return w === 'stale' && BQ.app.run.wait === ''; }));
    // a sweep stopped: the runs that ended, and the one under way as far as it went
    await edit("m.sweep = { on: true, key: 'k', mode: 'plage', from: 40, to: 60, n: 4 }"); await pl.evaluate(() => { BQ.app.S.hi = 3; BQ.app.simulate(); }); await nap(() => { const j = BQ.simjob.job(); if (!j || !j.out[0] || !BQ.app.live) return false; document.querySelector('#simBtn').click(); return true; }); s0 = await st();
    ok('a sweep stopped: the runs that ended stay, the one brought out is one of them', /^Sweep stopped: [1-3] of 4 simulations ended$/.test(s0.pill) && await pl.evaluate(() => { const A = BQ.app, R = A.run.runs; A.setHighlight(3); return R.length === 4 && !!R[0].res && !R[3].res && !!R[A.S.hi].res && A.run.res === R[A.S.hi].res; }), s0);
    await pl.evaluate(() => { BQ.app.undo(); });
    await edit("m.params = m.params.replace('50', '70')");
    ok('a CSV asked while the curves are old: the simulation is made first', await pl.evaluate(async () => { const A = BQ.app, w = A.run.wait; const up = await A.upToDate(); return w === 'stale' && up && !A.run.wait && !!A.csvFile(); }));
    await edit("m.sim.tEnd = '0.001'"); await pl.click('#simBtn'); await nap(() => !BQ.app.run.wait); await pl.evaluate(() => { BQ.simjob.limits.sync = 1e9; }); await edit("m.params = m.params.replace('70', '80')");
    ok('once it is short again, everything is automatic again', (await st()).w === '' && !(await st()).btn);
    // a Δt that hides a signal: said over the curves, with the Δt to take; which method « Automatic » has taken
    const dt = () => pl.evaluate(() => { const b = document.querySelector('#simBar'), u = b.querySelector('[data-act=usedt]'); return [b.hidden ? '' : b.querySelector('.sbt').textContent, u && !b.hidden ? u.textContent : '', BQ.app.S.root.sim.dt || '']; });
    await pl.evaluate(() => { const A = BQ.app; A.load(A.blank()); const u = A.addBlock('src', { kind: 'creneau', low: '0', high: '1', T: '1e-3', r: '50', t0: '0' }, 40, 40), v = A.addBlock('src', { kind: 'constante' }, 40, 140); u.name = 'V_sq'; v.name = 'c'; A.edit('t', (m) => { m.sim.tEnd = '0.1'; m.sim.dt = '1e-3'; m.plots[0].sigs = [v.id + ':0']; }); window.__u = u.id; });
    ok('Δt: nothing said for a signal that is not plotted', (await dt())[0] === '', await dt());
    await edit("m.plots[0].sigs.push(window.__u + ':0')"); let q1 = await dt(); ok('… plotted: it is said, with its name and a round Δt', q1[0] === 'Δt too large to see Vsq' && q1[1] === 'Use Δt = 50 µs' && await pl.evaluate(() => !!document.querySelector('#simBar sub')), q1);
    await pl.evaluate(() => document.querySelector('[data-ptab=phase]').click()); ok('… not over the phase plane', (await dt())[0] === ''); await pl.evaluate(() => document.querySelector('[data-ptab=time]').click()); ok('… and back', (await dt())[0] !== '');
    await pl.click('#simBar [data-act=dtshut]'); ok('… put away with its cross', (await dt())[0] === ''); await edit("m.sim.dt = '2e-3'"); ok('… said again once Δt is another', (await dt())[0] !== '');
    await pl.click('#simBar [data-act=usedt]'); q1 = await dt(); ok('« Use »: Δt is changed, the signal is there', q1[0] === '' && q1[2] === '0.00005' && await pl.evaluate(() => Math.abs(BQ.app.run.res.dt - 5e-5) < 1e-12 && Math.max(...BQ.app.run.res.Y[BQ.app.run.sys.signals.find((z) => z.name === 'V_sq').idx]) === 1), q1);
    await pl.evaluate(() => BQ.app.undo()); ok('… and it can be undone', (await dt())[2] === '2e-3');
    await edit("m.sim.tEnd = '20'; m.sim.dt = '1e-2'"); q1 = await dt(); ok('too many points: no button, the duration is to be shortened', /shorten the duration/.test(q1[0]) && !q1[1], q1);
    const meth = () => pl.evaluate(() => { document.querySelector('[data-tab=sim]').click(); return document.querySelector('[data-live=simh]').textContent; });
    ok('the method used: none without states', /Method usednone/.test(await meth()), await meth());
    await pl.evaluate(() => BQ.app.load(BQ.examples.list().find((q) => q.id === 'msd').build())); ok('… Dormand–Prince', /Method usedDormand–Prince 5\(4\)/.test(await meth()), await meth());
    await pl.evaluate(() => BQ.app.load(BQ.examples.list().find((q) => q.id === 'moteur').build())); ok('… both, with their steps', /Method usedDormand–Prince \(explicit\): \d+ steps · Radau IIA \(implicit\): \d+ steps/.test(await meth()), await meth());
    await edit("m.sim.method = 'radau'"); ok('… not said when it was chosen', !/Method used/.test(await meth()));
    await pl.evaluate(() => { BQ.simjob.limits.sync = 20; BQ.app.action('new'); }); ok('another diagram: nothing is left of it', (await st()).btn === '');
    // no worker to be had (the page opened as a file): in the page, and said
    await pl.evaluate((m) => { window.Worker = undefined; m.params = 'k = 55 [1/s]'; BQ.app.open(JSON.stringify(m)); }, M); await nap(() => BQ.app.run.res && !BQ.app.run.wait); ok('without a worker: computed in the page', (await st()).pill === 'Simulation up to date');
    ok('a long simulation: every text has its translation, no error', (await pl.evaluate(() => [...BQ.missing])).length === 0 && el.length === 0, el.slice(0, 3));
    await cl.close();
  }
  }
  if (part(9)) {   // ======== part 9 of 9
  // ---- a block that is moved pushes the line in front of it: a wire shaped by hand never runs under its own block
  await pg.setViewportSize(vp0); await pg.goto(URL); await wait(700);
  const kc = await ev(() => { const A = BQ.app; A.load(A.blank()); const a = A.addBlock('integ', {}, 100, 200), b = A.addBlock('gain', {}, 500, 60); A.connect([a.id, 0], [b.id, 0]); A.changed({ hard: true }); BQ.editor.view({ x: 40, y: 0, k: 1 }); const w = A.S.model.wires[0]; A.edit('v', () => { w.via = [260]; }); return { a: a.id, b: b.id, w: w.id }; });
  await wait(200);
  const kcUnder = (ids) => ev(([ids, wid]) => { const r = BQ.editor.route(wid).raw; return ids.some((id) => { const g = BQ.draw.geom(BQ.app.block(id)), x1 = g.x + 2, y1 = g.y + 2, x2 = g.x + g.w - 2, y2 = g.y + g.h - 2; return r.some((p, j) => { if (j === r.length - 1) return false; const q = r[j + 1]; return Math.max(p[0], q[0]) >= x1 && Math.min(p[0], q[0]) <= x2 && Math.max(p[1], q[1]) >= y1 && Math.min(p[1], q[1]) <= y2; }); }); }, [ids, kc.w]);
  const kcLine = () => ev((wid) => BQ.editor.route(wid).raw[1][0], kc.w);
  ok('(the wire turns 100 px ahead of the output, where it was put)', (await kcLine()) === 260 && !(await kcUnder([kc.a, kc.b])));
  const kcC = await ev((id) => { const r = document.querySelector('#diag [data-b="' + id + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, kc.a);
  await pg.mouse.move(kcC[0], kcC[1]); await pg.mouse.down(); await pg.mouse.move(kcC[0] + 40, kcC[1], { steps: 3 }); await pg.mouse.move(kcC[0] + 160, kcC[1], { steps: 6 }); await wait(150);
  const kcPushed = await ev(([id, wid]) => { const g = BQ.draw.geom(BQ.app.block(id)); return { out: g.outs[0].x, line: BQ.editor.route(wid).raw[1][0], stored: BQ.app.S.model.wires.find((x) => x.id === wid).via[0] }; }, [kc.a, kc.w]);
  ok('dragged past that turn, the block pushes the line: it stays a stub ahead of the output, and the wire does not run kcUnder the block', kcPushed.line === kcPushed.out + 20 && kcPushed.line > 260 && !(await kcUnder([kc.a, kc.b])), kcPushed);
  await pg.mouse.move(kcC[0], kcC[1], { steps: 6 }); await pg.mouse.up(); await wait(200);
  ok('brought back, the block leaves the line where it had been put', (await kcLine()) === 260 && await ev((wid) => BQ.app.S.model.wires.find((x) => x.id === wid).via[0] === 260, kc.w));
  // the same at the input, and when a segment is dragged towards its own block
  await ev(([b, wid]) => { const A = BQ.app, blk = A.block(b), w = A.S.model.wires.find((x) => x.id === wid); A.edit('m', () => { blk.x = 200; blk.y = 60; }); A.changed({ hard: true }); }, [kc.b, kc.w]); await wait(200);
  ok('the target moved before the turn: the line stays a stub before its input (or the route becomes the automatic one)', !(await kcUnder([kc.a, kc.b])), await ev((wid) => BQ.editor.route(wid).raw, kc.w));
  await ev(([b, wid]) => { const A = BQ.app; A.edit('m', () => { A.block(b).x = 500; }); A.S.sel = [{ w: wid }]; A.changed({ hard: true }); A.refresh(); }, [kc.b, kc.w]); await wait(200);
  { const r0 = await ev((wid) => BQ.editor.route(wid).raw, kc.w), c = await ev(([x, y]) => { const r = document.querySelector('#diag').getBoundingClientRect(), v = BQ.editor.view(); return [r.left + v.x + x * v.k, r.top + v.y + y * v.k]; }, [r0[1][0], (r0[1][1] + r0[2][1]) / 2]);
    await pg.mouse.move(c[0], c[1]); await pg.mouse.down(); await pg.mouse.move(c[0] - 30, c[1], { steps: 3 }); await pg.mouse.move(c[0] - 200, c[1], { steps: 6 }); await pg.mouse.up(); await wait(200); }
  ok('a segment dragged back over its own block stops a stub ahead of the output', await ev(([a, wid]) => { const g = BQ.draw.geom(BQ.app.block(a)); return BQ.editor.route(wid).raw[1][0] === g.outs[0].x + 20; }, [kc.a, kc.w]) && !(await kcUnder([kc.a, kc.b])), await ev((wid) => [BQ.editor.route(wid).raw, BQ.app.S.model.wires.find((x) => x.id === wid).via], kc.w));
  // ---- the name of a signal does not sit on a wire that arrives by the top of its block: it goes beside the output
  await pg.setViewportSize(vp0); await pg.goto(URL); await wait(700);
  ok('a summer fed from above has its name beside its output, clear of that wire; other blocks keep theirs above, centred', await ev(async () => {
    const A = BQ.app; A.load(A.blank());
    const u = A.addBlock('src', {}, 40, 160), sm = A.addBlock('sum', { signs: '+--' }, 240, 160), g = A.addBlock('gain', { k: '2' }, 400, 160), c = A.addBlock('src', { kind: 'constante', C: '1' }, 120, 30);
    sm.name = 'e'; A.edit('n', (m) => { m.ui.names = true; m.ui.values = true; });
    const ins = BQ.draw.geom(sm).ins, top = ins.findIndex((p) => p.dy < -0.5);
    A.connect([u.id, 0], [sm.id, 0]); A.connect([c.id, 0], [sm.id, top]); A.connect([sm.id, 0], [g.id, 0]); A.changed({ hard: true }); BQ.editor.view({ x: 40, y: 20, k: 1 });
    await new Promise((f) => setTimeout(f, 400));
    const box = (id) => document.querySelector('#diag [data-b="' + id + '"] .shape').getBoundingClientRect(), names = [...document.querySelectorAll('#diag text.wname')];
    const ne = names.find((x) => /^e/.test(x.textContent)).getBoundingClientRect(), ng = names.find((x) => x.textContent.trim().startsWith(g.name)).getBoundingClientRect(), bs = box(sm.id), bg = box(g.id);
    const wireX = (bs.left + bs.right) / 2;   // the wire from above comes down on the axis of the circle
    window._nm = [ne.left, ne.right, wireX, bs.right, ng.left, ng.right, bg.left, bg.right];
    return top >= 0 && ne.left > wireX + 4 && ne.left >= bs.right && ne.bottom <= (bs.top + bs.bottom) / 2 && Math.abs((ng.left + ng.right) / 2 - (bg.left + bg.right) / 2) < 2 && ng.bottom <= bg.top + 1;
  }), await ev(() => window._nm));
  // ---- the menu stays open when a setting is changed in it (boxes, language, theme); an action closes it
  await pg.setViewportSize({ width: 393, height: 760 }); await pg.goto(URL + '?ex=msd'); await wait(900);
  await pg.click('[data-menu=main]'); await wait(250);
  const mn = () => ev(() => { const el = document.querySelector('#menu'), q = (a) => el.querySelector(`[data-act="${a}"]`); return { open: !el.hidden, top: Math.round(el.getBoundingClientRect().top), names: q('toggle:names') && q('toggle:names').getAttribute('aria-checked'), player: q('player') && q('player').getAttribute('aria-checked'), ui: JSON.stringify([BQ.app.S.model.ui.names, BQ.app.S.lay.player, BQ.app.S.model.ui.style]), lang: BQ.lang, first: el.querySelector('.mit .ml').textContent }; });   // (the first action: on a phone the first button of the sheet is a language)
  const M0 = await mn();
  await pg.click('#menu [data-act="toggle:names"]'); await wait(250);
  const M1 = await mn();
  await pg.click('#menu [data-act="player"]'); await wait(250);
  const M2 = await mn();
  ok('ticking a box of the menu changes it and leaves the menu open, where it was, with its mark up to date', M0.open && M1.open && M2.open && M1.names !== M0.names && M2.player !== M0.player && M1.ui !== M0.ui && M2.ui !== M1.ui && M1.top === M0.top && M2.top === M0.top, [M0, M1, M2]);
  await pg.click('#menu [data-lang="es"]'); await wait(300);
  const M4 = await mn();
  ok('so does the language (the menu is rewritten in that language)', M4.open && M4.lang === 'es' && M4.first !== M0.first, M4);
  await pg.click('#menu [data-act="examples"]'); await wait(300);
  ok('an action (here the examples) closes it', await ev(() => document.querySelector('#menu').hidden));
  await ev(() => { BQ.app.closeModal(); BQ.app.setLang('fr'); BQ.app.setPlayer(false); BQ.app.edit('t', (m) => { m.ui.names = true; }); }); await wait(200);
  // ---- the settings: the style of the blocks, and the theme (light, sepia, dark grey as in unditas, dark blue)
  await pg.click('[data-menu=main]'); await wait(200); await pg.click('#menu [data-act="settings"]'); await wait(200);
  const st = () => ev(() => { const c = document.documentElement.classList, v = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return { open: !document.querySelector('#modal').hidden, on: [...document.querySelectorAll('#mbox .setopt.on')].map((b) => b.dataset.act + '/' + b.getAttribute('aria-checked')).join(' '), ui: BQ.app.S.model.ui.style, th: BQ.app.themeOf(), cls: c.contains('dark') !== c.contains('light'), bg: getComputedStyle(document.body).backgroundColor, plot: v('--card'), kept: [localStorage.getItem('bq.theme'), localStorage.getItem('bq.dark')].join() }; });
  const s0 = await st(); await pg.click('#mbox [data-act="style:din"]'); await wait(200); const s1 = await st();
  ok('the settings: a style of blocks is applied at once, marked, and the window stays', s0.open && /^style:temporel/.test(s0.on) && s1.open && s1.ui === 'din' && /^style:din\/true/.test(s1.on), [s0, s1]);
  await pg.click('#mbox [data-act="style:temporel"]'); await wait(150); await pg.click('#mbox [data-act="theme:blue"]'); await wait(200); const s2 = await st();
  await pg.click('#mbox [data-act="theme:gray"]'); await wait(200); const s3 = await st();
  ok('the settings: dark blue (as before) or dark grey (the greys of unditas), kept by the browser', s2.th === 'blue' && s2.bg === 'rgb(11, 14, 21)' && s2.kept === 'dark,blue' && s3.th === 'gray' && s3.cls && s3.bg === 'rgb(30, 30, 30)' && s3.plot === '#2d2d2d' && s3.kept === 'dark,gray' && /theme:gray\/true$/.test(s3.on), [s2, s3]);
  await pg.goto(URL + '?ex=msd'); await wait(700); const s4 = await st(); const go = async () => { await ev(() => BQ.app.action('theme')); const s = await st(); s.say = await ev(() => document.querySelector('#toast.on').textContent); return s; }; const s5 = [await go(), await go(), await go(), await go()];
  ok('… found again when the app is opened; the button of the theme goes through the four and says the name of each', s4.th === 'gray' && s5.map((s) => s.th).join() === 'blue,light,sepia,gray' && s5[1].bg === s0.bg && s5[2].cls && s5[2].bg === 'rgb(237, 227, 208)' && /Sépia/.test(s5[2].say) && new Set(s5.map((s) => s.say)).size === 4, [s4, s5]);
  await ev(() => BQ.app.setTheme('sepia')); await pg.goto(URL + '?ex=msd'); await wait(700); const s6 = await st();
  ok('… the sepia too is found again', s6.th === 'sepia' && s6.plot === '#fcf7ec' && s6.cls, s6);
  await ev(() => { localStorage.removeItem('bq.dark'); localStorage.setItem('bq.theme', 'dark'); }); await pg.goto(URL + '?ex=msd'); await wait(500);
  ok('… who had the dark theme before the grey one existed keeps the blue', (await st()).th === 'blue');
  await ev(() => { BQ.app.setTheme('light'); localStorage.removeItem('bq.dark'); localStorage.removeItem('bq.light'); });
  // ---- phone: the plots are found at once (a button on the diagram), and their signals are not behind a scrollbar
  await pg.setViewportSize({ width: 393, height: 760 }); await pg.goto(URL + '?ex=msd'); await wait(900);
  ok('on a phone a button « Plots » stands on the diagram, clear of the status and of the zoom buttons', await ev(() => { const b = document.querySelector('#plotsBtn'), r = b.getBoundingClientRect(), s = document.querySelector('#stat').getBoundingClientRect(), z = document.querySelector('.zoomb').getBoundingClientRect(), c = document.querySelector('.cv').getBoundingClientRect(); const apart = (p, q) => p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top; return !b.hidden && r.width > 60 && r.height >= 32 && r.right <= c.right && r.top >= c.top && /\S/.test(b.textContent) && apart(r, s) && apart(r, z) && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('#plotsBtn') === b; }));
  await pg.click('#plotsBtn'); await wait(500);
  ok('it opens the plots, and is put away while they are shown', await ev(() => BQ.app.S.tab === 'plots' && BQ.app.S.sheet === 'half' && document.querySelector('#plotsBtn').hidden && document.querySelector('#gT0').offsetParent !== null));
  await ev(() => { const A = BQ.app, sg = A.signals().filter((q) => !q.hidden).slice(0, 5); A.S.model.plots[0].sigs = sg.map((q) => q.key || (q.block + ':' + (q.out || 0))); A.S.model.plots[0].manual = true; A.changed({ hard: true }); }); await wait(600);
  ok('the signals are all there, on lines of their own under the tabs, with no scrollbar across them', await ev(() => { const c = document.querySelector('#pChips'), bar = document.querySelector('.pbar').getBoundingClientRect(), tabs = document.querySelector('#pTabs').getBoundingClientRect(), chips = [...c.querySelectorAll('.chip')]; return chips.length >= 4 && c.scrollWidth <= c.clientWidth + 1 && getComputedStyle(c).overflowX === 'visible' && chips.every((k) => { const r = k.getBoundingClientRect(); return r.left >= bar.left - 1 && r.right <= bar.right + 1 && r.top >= tabs.bottom - 1; }) && /\S/.test(document.querySelector('.animck .lg').textContent) && getComputedStyle(document.querySelector('.animck .lg')).display !== 'none'; }), await ev(() => { const c = document.querySelector('#pChips'); return [c.scrollWidth, c.clientWidth, c.querySelectorAll('.chip').length]; }));
  await pg.click('#sheetCtl [data-act=sheetdown]'); await wait(300);
  ok('with the panel put away the button is back; it brings the plots up again', await ev(() => !document.querySelector('#plotsBtn').hidden) && await (async () => { await pg.click('#plotsBtn'); await wait(300); return ev(() => BQ.app.S.sheet === 'half' && BQ.app.S.tab === 'plots'); })());
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=msd'); await wait(700);
  ok('on a wide screen (plots under the diagram) there is no such button', await ev(() => document.querySelector('#plotsBtn').hidden));
  // ---- phone: the panel is put away in one touch (its tabs stay), and brought back or enlarged the same way
  await pg.setViewportSize({ width: 393, height: 760 }); await pg.goto(URL + '?ex=msd'); await wait(900);
  const sheet = () => ev(() => { const p = document.querySelector('#panel').getBoundingClientRect(), c = document.querySelector('#diag').getBoundingClientRect(), [dn, up] = document.querySelectorAll('#sheetCtl button'), tabs = [...document.querySelectorAll('#tabs button')]; return { st: BQ.app.S.sheet, ph: Math.round(p.height), ch: Math.round(c.height), dn: !dn.disabled, up: !up.disabled, w: [dn, up].map((b) => Math.round(b.getBoundingClientRect().width)), vis: dn.getBoundingClientRect().right <= innerWidth && dn.getBoundingClientRect().width > 0, cut: tabs.filter((b) => b.scrollWidth > b.clientWidth + 1).length, body: getComputedStyle(document.querySelector('#pbody')).display !== 'none' }; });
  let SH = await sheet();
  ok('the panel of the phone has two buttons, smaller and larger, both there and wide enough for a finger; no tab is cut', SH.st === 'half' && SH.dn && SH.up && SH.vis && SH.w.every((w) => w >= 36) && SH.cut === 0, SH);
  for (const [w, font] of [[393, ''], [320, ''], [393, 'DejaVu Sans'], [320, 'DejaVu Sans']]) {
    await pg.setViewportSize({ width: w, height: 700 });
    const cuts = [];
    for (const lg of ['fr', 'en', 'es']) { await pg.goto(URL + '?ex=msd&lang=' + lg); await wait(500); if (font) { await pg.addStyleTag({ content: `*{font-family:"${font}" !important}` }); await wait(150); } const c = await ev(() => [...document.querySelectorAll('#tabs button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)); if (c.length) cuts.push(lg + ': ' + c.join(' ')); }
    ok(`no tab of the panel is cut at ${w} px, in the three languages${font ? ', with a wider font (' + font + ')' : ''}`, cuts.length === 0, cuts);
  }
  await pg.setViewportSize({ width: 393, height: 760 }); await pg.goto(URL + '?ex=msd'); await wait(900);
  const ch0 = (await sheet()).ch;
  await pg.click('#sheetCtl [data-act=sheetdown]'); await wait(300);
  SH = await sheet();
  ok('« smaller » puts the panel away: its tabs alone stay, the diagram takes the room; it cannot go lower', SH.st === 'min' && SH.ph <= 84 && !SH.body && SH.ch > ch0 + 150 && !SH.dn && SH.up, SH);
  await pg.click('#sheetCtl [data-act=sheetup]'); await wait(300);
  ok('« larger » brings it back', (await sheet()).st === 'half' && (await sheet()).body);
  await pg.click('#sheetCtl [data-act=sheetup]'); await wait(300);
  SH = await sheet();
  ok('« larger » again: the whole screen; it cannot go higher', SH.st === 'full' && !SH.up && SH.dn && SH.ph === 760, SH);
  await pg.click('#sheetCtl [data-act=sheetdown]'); await pg.click('#sheetCtl [data-act=sheetdown]'); await wait(300);
  await pg.click('#tabs [data-tab=params]'); await wait(300);
  ok('put away, a tab opens it again on that tab', await ev(() => BQ.app.S.sheet === 'half' && BQ.app.S.tab === 'params'));
  const gb = await ev(() => { const r = document.querySelector('#grab').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; });
  await pg.mouse.click(gb.x, gb.y); await wait(300);
  const afterTap = (await sheet()).st;
  await pg.mouse.click(gb.x, (await ev(() => { const r = document.querySelector('#grab').getBoundingClientRect(); return r.top + r.height / 2; }))); await wait(300);
  ok('the bar on top is tall enough to be hit; a tap on it puts the panel away, another brings it back', gb.h >= 18 && afterTap === 'min' && (await sheet()).st === 'half', [gb, afterTap]);
  await pg.setViewportSize(vp0); await wait(300);
  // ---- the name and the unit of the output signal come first in the editor of a block, before its settings and its curve
  await pg.goto(URL + '?ex=ressort'); await wait(900);
  const order = await ev(() => BQ.app.S.model.blocks.filter((b) => b.type !== 'ss' && BQ.blocks.DEFS[b.type].nout(b) === 1).map((b) => {
    BQ.app.select({ b: b.id }, { open: true });
    const top = (q) => { const el = document.querySelector('#pbody ' + q); return el ? el.getBoundingClientRect().top : null; };
    const nm = top('[data-bname]'), un = top('[data-bunit]'), head = top('.bhead'), rest = [...document.querySelectorAll('#pbody .bloc > *')].filter((el) => !el.matches('.bhead, .bdesc, .bsig, [data-live="berr"]') && el.getBoundingClientRect().height > 0).map((el) => el.getBoundingClientRect().top);
    return [b.type, nm != null && nm === un && nm > head && rest.length > 0 && rest.every((y) => y > nm)];
  }));
  ok('name and unit of the signal are the first fields of every block editor', order.length >= 5 && order.every((o) => o[1]), order);
  // ---- a newer version has been published: a notice offers to reload (js/update.js)
  await pg.goto(URL + '?ex=msd&lang=fr'); await wait(900);
  ok('from the source (no version written, file://) nothing is looked for and nothing is shown', await ev(async () => BQ.update.build() === '' && !BQ.update.supported() && (await BQ.update.check({ force: true })) === null && !document.getElementById('upd')));
  await ev(() => {
    const W = window; W._pub = 'abc1234'; W._asked = []; W._went = null;
    document.documentElement.dataset.build = 'abc1234';
    BQ.update.supported = () => true; BQ.update.go = (u) => { W._went = u; };
    W.fetch = (u, o) => { W._asked.push([String(u), o && o.cache]); return Promise.resolve({ ok: true, json: () => Promise.resolve({ build: W._pub, date: '' }), arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) }); };
  });
  ok('the published version is the one running: nothing', await ev(async () => (await BQ.update.check({ force: true })) === 'none' && !document.getElementById('upd') && /version\.json\?t=\d+$/.test(_asked[0][0]) && _asked[0][1] === 'no-store'), await ev(() => _asked));
  ok('a second look right after the first is not made', await ev(async () => (await BQ.update.check()) === null && _asked.length === 1));
  await ev(() => { _pub = 'def5678'; }); 
  ok('another version is published: the notice, with « Recharger » and « Plus tard »', await ev(async () => { const r = await BQ.update.check({ force: true }); await new Promise((f) => setTimeout(f, 300)); const el = document.getElementById('upd'), b = el && el.getBoundingClientRect(); return r === 'notice' && !!el && b.width > 200 && b.right <= innerWidth && b.top >= 0 && getComputedStyle(el).opacity === '1' && /nouvelle version/.test(el.textContent) && el.querySelector('[data-upd=reload]').textContent === 'Recharger' && el.querySelectorAll('.upda [data-upd=later]').length === 1 && document.elementFromPoint(b.left + 20, b.top + 14).closest('#upd') === el; }));
  await ev(() => document.querySelector('[data-lang=es]').click()); await wait(300);
  ok('the notice follows the language', await ev(() => /nueva versión/.test(document.getElementById('upd').textContent) && document.querySelector('#upd [data-upd=reload]').textContent === 'Recargar'));
  await ev(() => document.querySelector('[data-lang=fr]').click()); await wait(200);
  await pg.click('#upd .upda [data-upd=later]'); await wait(200);
  ok('« Plus tard » puts it away, and it is not offered again for that version', await ev(async () => !document.getElementById('upd') && (await BQ.update.check({ force: true })) === 'none' && !document.getElementById('upd')));
  await ev(() => { _pub = '1111111'; });
  ok('a still newer version is offered anew', await ev(async () => (await BQ.update.check({ force: true })) === 'notice' && document.getElementById('upd').dataset.build === '1111111'));
  // coming back to the window (another window was in front: the tab stayed « visible ») is when a look is made
  ok('coming back to the window looks again, and shows the notice of a version published meanwhile', await ev(async () => { BQ.update.hide(); BQ.update.init(); _pub = '2222222'; const n0 = _asked.length; window.dispatchEvent(new Event('focus')); await new Promise((f) => setTimeout(f, 250)); const none = _asked.length === n0 && !document.getElementById('upd'); BQ.update.LOOK_MS = 0; window.dispatchEvent(new Event('focus')); await new Promise((f) => setTimeout(f, 300)); const el = document.getElementById('upd'); BQ.update.LOOK_MS = 20000; _pub = '1111111'; const ok = none && _asked.length === n0 + 1 && !!el && el.dataset.build === '2222222'; await BQ.update.check({ force: true }); return ok && document.getElementById('upd').dataset.build === '1111111'; }));
  await ev(() => { BQ.app.edit('n', (m) => { m.name = 'avant rechargement'; }); try { localStorage.removeItem('bq.tabs'); } catch (e) { /* none */ } });
  await pg.click('#upd [data-upd=reload]'); await wait(500);
  ok('« Recharger » stores the diagrams, then opens the page at its address plus the version', await ev(() => { const u = new URL(_went), kept = JSON.parse(localStorage.getItem('bq.tabs')); return u.searchParams.get('build') === '1111111' && u.searchParams.get('ex') === 'msd' && u.pathname === location.pathname && kept.tabs.some((m) => m.name === 'avant rechargement') && JSON.parse(sessionStorage.getItem('bq.reload')).build === '1111111' && _asked.some((a) => a[1] === 'reload'); }), await ev(() => [_went, sessionStorage.getItem('bq.reload')]));
  ok('if the page that comes back is still the old one, no loop and no notice for now', await ev(async () => { BQ.update.hide(); return (await BQ.update.check({ force: true })) === 'none' && !document.getElementById('upd'); }));
  ok('once the running version is the published one, the trace of the reload is cleared', await ev(async () => { document.documentElement.dataset.build = '1111111'; return (await BQ.update.check({ force: true })) === 'none' && sessionStorage.getItem('bq.reload') === null; }));
  ok('an answer that cannot be read (offline, a 404 page) is not an error', await ev(async () => { document.documentElement.dataset.build = 'abc1234'; window.fetch = () => Promise.reject(new Error('offline')); const a = await BQ.update.check({ force: true }); window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.reject(new Error('html')) }); const b = await BQ.update.check({ force: true }); window.fetch = () => Promise.resolve({ ok: false }); const c = await BQ.update.check({ force: true }); return a === 'none' && b === 'none' && c === 'none' && !document.getElementById('upd'); }));
  await pg.goto(URL + '?ex=msd&build=def5678&lang=fr'); await wait(900);
  ok('the version in the address of a reloaded page is taken out of it', await ev(() => !/build=/.test(location.search) && /ex=msd/.test(location.search) && /lang=fr/.test(location.search)), await ev(() => location.search));
  // ---- every example is explained by its Text blocks, which lie clear of the diagram: as the example opens, and with
  // all of them unfolded — over no block (with its name and its value), no wire, no other note —, and they do not
  // make the diagram small (it keeps 0.6 of the zoom it has alone, or 0.8: a small diagram alone is drawn at 1.6, and
  // the notes are placed for 0.9 or so, the fonts of another machine making their cards a little taller)
  {
    await pg.setViewportSize({ width: 1280, height: 800 });
    const bad = [];
    for (const lang of ['fr', 'en', 'es']) {
    await pg.goto(URL + '?lang=' + lang); await wait(700);
    const n = await ev(() => BQ.examples.list().length);
    for (let i = 0; i < n; i++) {
      const r = await ev(async (i) => {
        const A = BQ.app, ex = BQ.examples.list()[i], m = ex.build(), out = [];
        const R = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        A.load(Object.assign(JSON.parse(JSON.stringify(m)), { notes: [] })); BQ.editor.fit(); const k0 = BQ.editor.view().k;
        A.load(m); BQ.editor.fit(); const k1 = BQ.editor.view().k;
        if (!(k1 >= Math.min(0.6 * k0, 0.8))) out.push('the notes make the diagram small: zoom ' + k1.toFixed(2) + ' for ' + k0.toFixed(2) + ' without them');
        const look = (when) => {
          const cv = R(document.getElementById('cv')), notes = [...document.querySelectorAll('#cv .tn-layer .tn')], blocks = [...document.querySelectorAll('#diag .blk')].map(R), wires = [...document.querySelectorAll('#diag path.wire')];
          notes.forEach((e, a) => {
            const r = R(e), name = (e.querySelector('.tn-t, .tn-lab') || e).textContent.trim();
            if (r.left < cv.left || r.right > cv.right || r.top < cv.top || r.bottom > cv.bottom) out.push(when + ', « ' + name + ' » is out of view');
            if (blocks.some((b) => hit(r, b))) out.push(when + ', « ' + name + ' » lies over a block');
            for (const w of wires) { const L = w.getTotalLength(), M = w.getScreenCTM(); let over = false; for (let d = 0; d <= L && !over; d += 4) { const q = w.getPointAtLength(d), X = q.x * M.a + q.y * M.c + M.e, Y = q.x * M.b + q.y * M.d + M.f; over = X > r.left && X < r.right && Y > r.top && Y < r.bottom; } if (over) { out.push(when + ', « ' + name + ' » lies over a wire'); break; } }
            notes.forEach((f, c) => { if (c > a && hit(r, R(f))) out.push(when + ', « ' + name + ' » lies over another note'); });
          });
          return notes.length;
        };
        const shown = look('as it opens');
        if (shown < 2) out.push('notes on the diagram: ' + shown);
        // (unfolded, a note takes more room than its icon: the fitted diagram is fitted again, and the note is read whole)
        for (const q of m.notes) BQ.notes.setOpen(q.id, true);
        look('all unfolded');
        if (!BQ.editor.fitted()) out.push('all unfolded, the diagram is no longer fitted to the view');
        // (a view chosen by hand is left as it is)
        for (const q of m.notes) BQ.notes.setOpen(q.id, false);
        const v = BQ.editor.view(); BQ.editor.view({ x: v.x + 13, y: v.y - 7, k: v.k * 0.9 }); const mine = JSON.stringify(BQ.editor.view());
        for (const q of m.notes) BQ.notes.setOpen(q.id, true);
        if (JSON.stringify(BQ.editor.view()) !== mine) out.push('unfolding a note moved a view chosen by hand');
        return out.map((x) => ex.id + ': ' + x);
      }, i);
      bad.push(...r.map((x) => lang + ' ' + x));
    }
    }
    ok('the Text blocks of every example are in view and lie clear of its blocks, of its wires and of each other, as it opens and all unfolded (the fitted diagram is fitted again, a view chosen by hand is not touched), and leave the diagram its size', bad.length === 0, bad.slice(0, 12));
  }
  // ---- the names written at the ports of a block (« 1 », « c », « 0 » of a switch…) are not drawn over by its symbol
  {
    const bad = await ev(() => {
      const A = BQ.app; A.load(A.blank());
      let x = 40;
      for (const [rot, flip] of [[0, false], [1, false], [2, false], [3, false], [0, true], [1, true]]) { const r = A.addBlock('commut', {}, x, 60), bl = A.block(r.id || r); bl.rot = rot; bl.flip = flip; x += 110; }
      x = 40;
      for (const [type, preset] of [['div', {}], ['integ', { reset: true }], ['integ', { reset: true, rby: 'in' }], ['fn', { n: '3' }], ['ifelse', { n: '3', m: '3' }], ['fric', {}]]) { A.addBlock(type, preset, x, 220); x += 130; }
      A.changed(); BQ.editor.render(); BQ.editor.view({ k: 2, x: 20, y: -60 });
      // (the names are drawn in a layer of their own, over the blocks: each against every stroke of every symbol)
      const bad = [], labs = [...document.querySelectorAll('#diag .plab')], names = labs.length;
      for (const e of labs) {
        const l = e.getBoundingClientRect();
        for (const m of document.querySelectorAll('#diag .blk .dotf, #diag .blk .ico, #diag .blk .thin, #diag .blk .intg, #diag .blk .ifbr')) {
          const type = BQ.app.block(m.closest('[data-b]').dataset.b).type;
          if (m.tagName === 'circle') { const r = m.getBoundingClientRect(); if (r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top) bad.push(type + ' « ' + e.textContent + ' »: a contact'); continue; }
          // (along the stroke: the box of a path is larger than what it draws)
          const L = m.getTotalLength(), M = m.getScreenCTM();
          for (let d = 0; d <= L; d += 0.5) { const q = m.getPointAtLength(d), X = q.x * M.a + q.y * M.c + M.e, Y = q.x * M.b + q.y * M.d + M.f; if (X > l.left && X < l.right && Y > l.top && Y < l.bottom) { bad.push(type + ' « ' + e.textContent + ' »: a stroke'); break; } }
        }
      }
      return { bad, names };
    });
    ok('no symbol is drawn over the name of a port (the switch in its four turns and flipped, the division, the integrator with a reset, a function of three inputs, the friction)', bad.bad.length === 0 && bad.names >= 6 * 3 + 2 + 1 + 2 + 3 + 3 + 2, bad);
  }
  // --- two plots one under the other: the first one has its height from its first drawing on
  await pg.goto(URL + '?ex=ss&lang=fr'); await wait(700);
  { const r = await ev(async () => { const A = BQ.app, o = []; A.load(BQ.examples.list().find((q) => q.id === 'msd').build()); BQ.plots.resize(); for (let i = 0; i < 25; i++) { await new Promise((q) => requestAnimationFrame(q)); const e = document.querySelector('#cT0 .main-svg'), c = document.getElementById('cT0'); if (e && !document.getElementById('cT1').hidden) o.push(Math.round(e.getBoundingClientRect().height - c.clientHeight)); } return o; });
    ok('two plots: the first one is never drawn over the second', r.length > 5 && r.every((d) => d <= 1), r); }
  { const r = await ev(async () => { const c = document.getElementById('pvTime'), nap = (ms) => new Promise((q) => setTimeout(q, ms)), d = () => ['gT0', 'gT1'].map((i) => { const g = document.getElementById(i); return Math.round(g.querySelector('.main-svg').getBoundingClientRect().height - g.clientHeight); }); await nap(300); c.style.maxHeight = c.clientHeight - 60 + 'px'; await nap(400); const a = d(); c.style.maxHeight = ''; await nap(400); return a.concat(d()); });
    ok('… and when the place they have changes after they are drawn, they follow', r.length === 4 && r.every((v) => Math.abs(v) <= 1), r); }
  // --- the integrator reset by an event: its new value from a formula or from a third input
  { const r = await ev(async () => {
      const A = BQ.app, nap = (ms) => new Promise((q) => setTimeout(q, ms || 200)), out = {}, q = (x) => document.querySelector('#pbody ' + x);
      A.S.model.blocks = []; A.S.model.wires = []; A.S.model.params = ''; A.S.model.sim.tEnd = '2';
      const c = A.addBlock('src', { kind: 'constante', C: '1' }, 60, 100), g = A.addBlock('src', { kind: 'formule', fx: 't - 1' }, 60, 200), v = A.addBlock('src', { kind: 'constante', C: '7' }, 60, 300), i = A.addBlock('integ', {}, 260, 100), id = i.id;
      A.S.model.wires.push({ id: 'wa', from: [c.id, 0], to: [id, 0] }); A.changed({ hard: true }); A.select({ b: id }, { open: true }); await nap(400);
      const names = () => [...document.querySelectorAll('#diag .plab')].map((e) => e.textContent).join(' '), wires = () => A.S.model.wires.map((w) => w.id).join();
      q('[data-bpc="reset"]').click(); await nap(); out.formula = !!q('[data-k="bp-rv"]') && !q('[data-bpo="rby:in"].on'); out.n2 = BQ.blocks.DEFS.integ.nin(A.block(id));
      A.S.model.wires.push({ id: 'wb', from: [g.id, 0], to: [id, 1] }); A.changed({ hard: true }); await nap(400);
      out.help = (q('.rvhelp') || {}).textContent || ''; q('[data-rvex="x + 1"]').click(); await nap(); out.rv = A.block(id).p.rv + '|' + q('[data-k="bp-rv"]').value;
      q('[data-bpo="rby:in"]').click(); await nap(); out.input = !q('[data-k="bp-rv"]') && !!q('[data-bpo="rby:in"].on'); out.names = names(); out.missing = A.run.errors.map((e) => e.code + ':' + e.port).join();
      A.S.model.wires.push({ id: 'wc', from: [v.id, 0], to: [id, 2] }); A.changed({ hard: true }); await nap(500); out.errs = A.run.errors.length; out.max = A.run.res ? Math.max(...A.run.res.Y.map((y) => y[y.length - 1])) : null;
      q('[data-bpo="rby:f"]').click(); await nap(); out.w2 = wires(); q('[data-bpc="reset"]').click(); await nap(); out.w1 = wires();
      return out; });
    ok('integrator reset: the new value from a formula, or from a third input named « val », asked for while it is not connected; 7 at t = 1, then 8 at the end', r.formula && r.n2 === 2 && r.input && /↺/.test(r.names) && /val/.test(r.names) && r.missing === 'unconnected:2' && r.errs === 0 && Math.abs(r.max - 8) < 1e-6, r);
    ok('… under « New value »: a number, a parameter, or a formula of x, with examples to click', /x/.test(r.help) && /-0\.8\*x/.test(r.help) && /Exemples|Examples|Ejemplos/.test(r.help) && r.rv === 'x + 1|x + 1', r);
    const nm = await ev(async () => {
      const A = BQ.app, nap = (ms) => new Promise((q) => setTimeout(q, ms || 200)), q = (x) => document.querySelector('#pbody ' + x), out = {};
      A.S.model.blocks = []; A.S.model.wires = []; A.S.model.params = 'k = 0.8';
      const c = A.addBlock('src', { kind: 'constante', C: '1' }, 60, 100), g = A.addBlock('src', { kind: 'formule', fx: 't - 1' }, 60, 200), i = A.addBlock('integ', { reset: true, rv: '-k*x' }, 260, 100), id = i.id;
      A.S.model.wires.push({ id: 'wa', from: [c.id, 0], to: [id, 0] }, { id: 'wb', from: [g.id, 0], to: [id, 1] }); A.changed({ hard: true }); A.select({ b: id }, { open: true }); await nap(400);
      const type = async (v) => { const e = q('[data-bname]'); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); await nap(); return A.block(id).p.rv; };
      out.seq = []; for (const v of ['', 'k', 'k_', 'k_v', 'v', 'v1']) out.seq.push(await type(v));
      document.activeElement.blur(); await nap(); out.field = q('[data-k="bp-rv"]').value; out.help = q('.rvhelp').textContent; out.label = q('[data-k="bp-rv"]').closest('.row').querySelector('label').textContent;
      const end = () => { const R = A.run.res, k = A.run.sys.signals.find((z) => z.name === 'v1').idx; return Math.min(...R.Y[k]); };
      out.errs = A.run.errors.length; out.min = end(); A.block(id).p.rv = '-k*x'; A.changed({ hard: true }); await nap(400); out.old = end();
      A.select({ b: id }, { open: true }); await nap(); q('[data-rvex="v1 + 1"]').click(); await nap(); out.ex = A.block(id).p.rv; return out; });
    ok('… the formula calls the output by the name of the block, and follows it when it is renamed, a parameter met on the way untouched', nm.seq.join('|') === '-k*x|-k*x|-k*k_|-k*k_v|-k*v|-k*v1' && nm.field === '-k*v1', nm);
    ok('… v1 in the label, the note and the examples; « x » from older diagrams gives the same', /^v1/.test(nm.label) && /-0\.8\*v1/.test(nm.help) && !/x/.test(nm.help.replace(/[a-z]x|x[a-z]/gi, '')) && nm.errs === 0 && Math.abs(nm.min + 0.8) < 1e-6 && Math.abs(nm.old + 0.8) < 1e-6 && nm.ex === 'v1 + 1', nm);
    ok('… going back to the formula, then to no reset, takes away the wires that have no input left', r.w2 === 'wa,wb' && r.w1 === 'wa', r);
  }
  // --- the list of the parameters, where a value is typed (js/parampick.js): with a real keyboard and a real mouse
  { const F = (k) => '#pbody [data-k="' + k + '"]', B = (k) => F(k) + ' + .ppb', val = (k) => pg.inputValue(F(k)), open = () => ev(() => BQ.parampick.isOpen());
    const names = () => ev(() => [...document.querySelectorAll('#paramPop .ppi')].map((e) => e.dataset.name).join()), row = (n) => pg.click('#paramPop [data-name="' + n + '"]');
    const put = (type, p) => ev(([type, p]) => { const A = BQ.app; document.activeElement.blur(); A.S.model.blocks = []; A.S.model.wires = []; const b = A.addBlock(type, p, 100, 100); if (p.kind) b.unit = 'V'; A.changed({ hard: true }); A.select({ b: b.id }, { open: true }); }, [type, p]);
    await ev(() => { BQ.app.S.model.params = 'm = 2 [kg]  % masa\nVm = 5 [V]  % amplitud\nω0 = sqrt(1/m)\numax = 30 [mV]  % límite\ntau = 0.5 [s]'; });
    await put('src', { kind: 'sinus', A: '1', f: '50', mode: 'f', phi: '0', off: '0', t0: '0' }); await wait(250);
    await pg.click(B('bp-A')); await wait(60);
    ok('parameters list: the button opens it, those of the unit of the field first', await names() === 'Vm,umax,m,ω0,tau' && await pg.locator('#paramPop .pph').count() === 2, await names());
    ok('… with the value and the description', /amplitud/.test(await pg.innerText('#paramPop [data-name=Vm]')) && /5 V/.test(await pg.innerText('#paramPop [data-name=Vm]')));
    await row('Vm'); await wait(120);
    ok('… a click takes the place of the number; the field keeps the caret', await val('bp-A') === 'Vm' && !(await open()) && await ev(() => document.activeElement.dataset.bp) === 'A' && await ev(() => BQ.app.selBlock().p.A) === 'Vm');
    await pg.keyboard.type('*2/'); await wait(120); ok('… no name typed, no list', !(await open()));
    await pg.keyboard.type('ta'); await wait(120); ok('… a letter opens it, on what begins like it', await names() === 'tau', await names());
    await pg.keyboard.press('Enter'); await wait(120); ok('… Enter writes the name in the expression', await val('bp-A') === 'Vm*2/tau', await val('bp-A'));
    await pg.fill(F('bp-A'), ''); await pg.keyboard.type('ampl'); await wait(120); ok('… found by its description too', await names() === 'Vm', await names());
    await pg.keyboard.press('Escape'); await wait(120); ok('… Escape closes the list only', !(await open()) && await val('bp-A') === 'ampl' && await ev(() => !!BQ.app.selBlock()));
    await pg.fill(F('bp-A'), ''); await pg.keyboard.type('omeg'); await wait(120); ok('… a Greek letter by its name', await names() === 'ω0', await names());
    await pg.keyboard.press('Escape'); await pg.fill(F('bp-A'), ''); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Tab'); await wait(120);
    ok('… with the arrows alone', await val('bp-A') === 'umax', await val('bp-A'));
    await pg.click(B('bp-A')); await wait(60); await pg.mouse.click(300, 200); await wait(60); ok('… a click elsewhere closes it', !(await open()));
    await put('fn', { f: '1', n: '1' }); await wait(250); await pg.fill(F('bp-f'), ''); await pg.keyboard.type('u'); await wait(120); const sug = await names(); await pg.keyboard.press('Enter'); await wait(120);
    ok('… « u », the input of a function, stays « u » after Enter', sug === 'umax' && await val('bp-f') === 'u', [sug, await val('bp-f')]);
    // added to a formula, never in its place: by the button, with or without the caret in the field (a phone)
    const fx = async (f, p, n, away) => { await put('fn', { f, n: '1' }); await wait(200); if (p != null) { await pg.click(F('bp-f')); await ev((p) => document.activeElement.setSelectionRange(p, p), p); if (away) await ev(() => document.activeElement.blur()); } await pg.click(B('bp-f')); await wait(60); await row(n); await wait(120); return val('bp-f'); };
    const ad = [await fx('m*sqrt(2*max(u, 0))', null, 'tau'), await fx('m*sqrt(2*u)', 11, 'tau', true), await fx('m*sqrt(2*)', 9, 'tau'), await fx('m*u', 0, 'tau'), await fx('m', null, 'tau'), await fx('3*(u + )', 7, 'tau'), await fx('2*m + u', 3, 'tau'), await fx('1', null, 'tau')];
    await fx('m*u', null, 'tau'); await ev(() => document.querySelector('#pbody [data-k="bp-f"]').select()); await pg.click(B('bp-f')); await wait(60); await row('m'); await wait(120); ad.push(await val('bp-f'));
    ok('… added to a formula, not in its place', ad.join(' ; ') === 'm*sqrt(2*max(u, 0))*tau ; m*sqrt(2*u)*tau ; m*sqrt(2*tau) ; tau*m*u ; m*tau ; 3*(u + tau) ; 2*m*tau + u ; tau ; m*u*tau*m', ad);
    { const tc = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), tp = await tc.newPage(); await tp.goto(pg.url()); await tp.waitForTimeout(400);
      await tp.evaluate(() => { const A = BQ.app, m = A.blank(); m.params = 'a = 2\ng = 9.81'; A.load(m); const q = A.addBlock('fn', { f: 'a*sqrt(2*max(u, 0))', n: '1' }, 100, 100); A.changed({ hard: true }); A.select({ b: q.id }, { open: true }); }); await tp.waitForTimeout(300);
      await tp.tap(F('bp-f') + ' + .ppb'); await tp.waitForTimeout(100); await tp.tap('#paramPop [data-name="g"]'); await tp.waitForTimeout(150);
      const r = await tp.inputValue(F('bp-f')); ok('… with a finger too', r === 'a*sqrt(2*max(u, 0))*g', r); await tc.close(); }
    await put('src', { kind: 'formule', fx: 't' }); await wait(250); await pg.click('#pbody .edwrap .ta'); await pg.keyboard.press('End'); await pg.keyboard.type('*'); await pg.keyboard.press('Escape'); await pg.click('#pbody .ppt'); await wait(60); await row('tau'); await wait(120);
    ok('… in a formula, at the caret', await ev(() => BQ.app.selBlock().p.fx) === 't*tau', await ev(() => BQ.app.selBlock().p.fx));
    await ev(() => { document.activeElement.blur(); BQ.app.S.tab = 'sim'; BQ.app.refresh(); }); await wait(120); await pg.click(B('sim-tEnd')); await wait(60); await row('tau'); await wait(120);
    ok('… in Simulation', await ev(() => BQ.app.S.model.sim.tEnd) === 'tau' && await ev(() => BQ.app.run.opt.tEnd) === 0.5);
    await ev(() => { document.activeElement.blur(); BQ.app.S.model.sim.tEnd = '10'; BQ.app.S.paramView = 'liste'; BQ.app.S.tab = 'params'; BQ.app.changed({ hard: true }); }); await wait(120);
    await pg.click('#pbody [data-lf="expr:2"]'); await pg.keyboard.press('End'); await pg.keyboard.type('*ta'); await wait(120); const own = await names(); await pg.keyboard.press('Enter'); await wait(120); await pg.keyboard.press('Enter'); await wait(200);
    ok('… in an expression of the list of Paramètres, read when it is left', own === 'tau' && await ev(() => BQ.app.S.model.params.split('\n')[2]) === 'ω0 = sqrt(1/m)*tau', await ev(() => BQ.app.S.model.params));
    await put('env', {}); await ev(() => BQ.envwin.open(BQ.app.selBlock().id)); await wait(200); await pg.click('#ew-hour + .ppb'); await wait(60); await row('tau'); await wait(120);
    ok('… in the window of the weather block', await ev(() => BQ.app.selBlock().p.hour) === 'tau'); await ev(() => BQ.app.closeModal());
    await ev(() => { BQ.app.S.model.params = Array.from({ length: 30 }, (_, i) => 'p' + i + ' = ' + i).join('\n'); }); await put('gain', { k: '1' }); await wait(250); await pg.click(B('bp-k')); await wait(60);
    const lg = await ev(() => { const l = document.querySelector('.ppl'), b = document.querySelector('.ppsb'), r = document.getElementById('paramPop').getBoundingClientRect(); return { bar: !b.hidden && b.offsetWidth, thumb: b.firstChild.offsetHeight, over: l.scrollHeight > l.clientHeight, inside: r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth }; });
    ok('… a long list scrolls, its scrollbar in sight, inside the window', lg.bar >= 12 && lg.thumb >= 28 && lg.over && lg.inside, lg);
    await ev(() => { BQ.parampick.close(); document.activeElement.blur(); });
  }
  // --- « Si / Sinon »
  { const r = await ev(async () => {
      const A = BQ.app, nap = (ms) => new Promise((q) => setTimeout(q, ms || 160)), lang0 = BQ.lang, out = {};
      A.S.model.blocks = []; A.S.model.wires = []; A.S.model.params = 'h_max = 1.2\nk = 2'; A.S.model.sim.tEnd = '10'; A.S.lay.player = false;
      const s = A.addBlock('src', { kind: 'formule', fx: 't/5' }, 60, 100), b0 = A.addBlock('ifelse', {}, 240, 100), id = b0.id, P = () => A.block(id).p;
      A.S.model.wires.push({ id: 'wif', from: [s.id, 0], to: [id, 0] }); A.changed({ hard: true }); A.select({ b: id }, { open: true }); await nap(400);
      const q = (x) => document.querySelector('#pbody ' + x), all = (x) => [...document.querySelectorAll('#pbody ' + x)], f = (k) => q('[data-k="bp-' + k + '"]');
      const type = async (k, v) => { const e = f(k); e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); await nap(); return document.activeElement === e || document.activeElement === f(k); };
      const ins = (v) => q('[data-ifins="' + v + '"]').click(), shown = () => [...document.querySelectorAll('#diag [data-b="' + id + '"] .ifw')].map((e) => e.textContent + (e.classList.contains('on') ? '*' : '')).join('|');
      out.kept = await type('c1', 'u'); ins(' > '); await nap(); ins('h_max'); await nap(); out.c1 = P().c1; out.caret = document.activeElement === f('c1');
      await type('y1', 'k*(u - h_max)'); out.runs = A.run.errors.length; if (!A.run.res) return Object.assign(out, { errs: A.run.errors, p: P() }); out.end = A.run.res.Y[1][A.run.res.t.length - 1];
      out.pieces = all('[data-live="chr"] path.mln').map((e) => e.getAttribute('class')).join(' / '); out.jump0 = !!q('.ifjump'); out.noinst = !q('.ifcase.on') && shown();
      await type('y1', 'k*u'); out.jump = (q('.ifjump') || {}).textContent; out.strip = all('.ifstrip rect').length;
      out.tex = !!q('[data-live="iftex"] .katex');
      q('[data-bact="ifpadd"]').click(); await nap(); out.preFocus = document.activeElement === f('pre:0:n');
      out.keptN = await type('pre:0:n', 'd'); await type('pre:0', 'sqrt(u - h_max)'); await type('y1', 'd'); out.pre = P().pre; out.preOk = A.run.errors.length === 0 && !A.run.res.error;
      A.S.lay.player = true; BQ.plots.setT(1); await nap(); out.at1 = [shown(), all('.ifcase.on').length, q('[data-live="ifp-0"]').textContent, q('.ifcase.on [data-live]').textContent];
      BQ.plots.setT(9); await nap(); out.at9 = [shown(), q('[data-live="ifp-0"]').textContent];
      q('[data-bact="ifadd"]').click(); await nap(); out.addFocus = document.activeElement === f('c2'); out.addErr = A.run.errors.map((e) => e.code + ':' + e.param).join();
      await type('c2', 'u = 1'); out.eq = q('[data-live="ifs-1"]').textContent; await type('c2', 'u > 5'); await type('y2', '7'); out.never = q('[data-live="ifs-1"]').textContent; out.rows = shown(); out.h = BQ.draw.geom(A.block(id)).h;
      q('[data-ifdel="1"]').click(); await nap(); out.del = [P().m, P().c2, A.run.errors.length];
      q('[data-ifpdel="0"]').click(); await nap(); out.undef = q('[data-live="ifs-0"]').textContent; A.undo(); await nap(); out.undo = [P().pre, A.run.errors.length];
      q('[data-bpo="n:2"]').click(); await nap(); out.n2 = [BQ.draw.geom(A.block(id)).ins.length, all('[data-cvx]').length, !!q('[data-ifins="u2"]')];
      out.T = { on: BQ.t('if_on'), never: BQ.t('if_never'), eq: BQ.t('err_ifeq'), unused: BQ.t('if_unused') };
      A.S.lay.player = false; return out;
    });
    ok('Si / Sinon: typed and inserted in the field, which keeps the caret', r.kept && r.c1 === 'u > h_max' && r.caret && r.runs === 0 && Math.abs(r.end - 1.6) < 1e-6, r);
    ok('Si / Sinon: its curve in two pieces, in the colours of the cases, without a jump; no active case without the animation bar', r.pieces === 'mln ife / mln if0' && !r.jump0 && r.noinst && !r.noinst.includes('*'), r);
    ok('Si / Sinon: a jump is said, with its values; the strip has a piece for each case; the formula is composed', /1.2.*0.*2.4/.test(r.jump || '') && r.strip === 2 && r.tex, r);
    ok('Si / Sinon: an intermediate calculation, computed only when the case needs it', r.preFocus && r.keptN && r.pre === 'd = sqrt(u - h_max)' && r.preOk && r.at1[2] === r.T.unused && /0.77/.test(r.at9[1]), r);
    ok('Si / Sinon: the active case, on the block and on its card, at the instant shown', /^[^*]+\|[^*]+\*$/.test(r.at1[0]) && r.at1[1] === 1 && r.at1[3] === r.T.on && /^[^*]+\*\|[^*]+$/.test(r.at9[0]), r);
    ok('Si / Sinon: a case more, its errors under it, the block one row higher; a case and a calculation removed, undone', r.addFocus && r.addErr === 'ifempty:c2,ifempty:y2' && r.eq.includes(r.T.eq) && r.never === r.T.never && r.rows.split('|').length === 3 && r.h === 60 && r.del.join() === '1,,0' && r.undef.length > 5 && r.undo[1] === 0 && r.undo[0] === r.pre, r);
    ok('Si / Sinon: two inputs', r.n2.join() === '2,2,true', r.n2);
    // AND, OR, XOR, NOT in the list of a condition, with a real mouse and a real keyboard
    const C = '#pbody [data-k="bp-c1"]', op = async (w) => { await pg.click(C + ' + .ppb'); await wait(80); await pg.click('#paramPop .ppop[data-name="' + w + '"]'); await wait(150); };
    await ev(() => { document.querySelector('#pbody [data-bpo="n:1"]').click(); }); await wait(200);
    await pg.fill(C, 'u > 1'); await pg.press(C, 'End'); await op('AND'); await pg.keyboard.type('u < 3'); await wait(150);
    const c1 = await pg.inputValue(C);
    await op('OR'); await op('NOT'); await pg.keyboard.type('t < 9'); await wait(250);
    const c2 = await pg.inputValue(C), e = await ev(() => ({ n: BQ.app.run.errors.length, c: BQ.app.selBlock().p.c1, tex: (document.querySelector('#pbody [data-live="iftex"]') || {}).textContent }));
    await pg.click('#pbody [data-k="bp-y1"] + .ppb'); await wait(80);
    const inY = await pg.locator('#paramPop .ppop').count(); await ev(() => BQ.parampick.close());
    ok('Si / Sinon: the operators are in the list of a condition, written with their spaces, the caret where one goes on', c1 === 'u > 1 AND u < 3' && c2 === 'u > 1 AND u < 3 OR NOT (t < 9)' && e.c === c2 && e.n === 0 && inY === 0, [c1, c2, e, inY]);
  }
  // ---- a signal hidden with its name in the legend: « fit all » looks only at the ones in view (js/plots.js, fitView)
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=reservoir&tab=plots&lang=en'); await wait(700);
  { await ev(() => { const A = BQ.app; A.edit('test', () => { const r = A.S.model; for (const b of r.blocks) b.unit = ''; r.plots[0].manual = true; r.plots[0].sigs = ['b1:0', 'b3:0']; }); BQ.app.S.sheet = 'full'; BQ.app.refresh(); }); await wait(500);
    const keys = await ev(() => BQ.plots.sigList().map((q) => q.key));
    const st = () => ev(() => { const gd = document.getElementById('gT0'), d = gd.data.filter((q) => q.meta), m = (l) => { let lo = Infinity, hi = -Infinity; for (const q of l) for (const v of q.y) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const e = 0.08 * (hi - lo); return [lo - e, hi + e]; };
      return { y: gd._fullLayout.yaxis.range.slice(), x: gd._fullLayout.xaxis.range.slice(), vis: d.map((q) => q.visible !== 'legendonly').join(), all: m(gd.data), seen: m(gd.data.filter((q) => q.visible !== 'legendonly')) }; });
    const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-6 * (b[1] - b[0]);
    const press = async (i) => { if (await ev(() => document.getElementById('gT0').classList.contains('pi-legend-collapsed'))) await pg.click('#cT0 .pi-legend-btn'); const r = await ev((i) => { const q = document.querySelectorAll('#gT0 .legendtoggle')[i].getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }, i); await pg.mouse.click(r[0], r[1]); await wait(600); };
    const dbl = async () => { const r = await ev(() => { const gd = document.getElementById('gT0'), b = gd.getBoundingClientRect(), z = gd._fullLayout._size; return [b.left + z.l + z.w * 0.5, b.top + z.t + z.h * 0.5]; }); await pg.mouse.dblclick(r[0], r[1]); await wait(500); };
    const a = await st(); await press(1); const b = await st();
    ok('hidden signal: hiding it does not move the axes', keys.length === 2 && a.vis === 'true,true' && b.vis === 'true,false' && near(a.y, a.all) && near(b.y, a.y), [keys, a, b]);
    await dbl(); const c = await st(); ok('hidden signal: the double click fits the one in view, over the whole duration', near(c.y, c.seen) && !near(c.y, c.all) && near(c.x, a.x), c);
    await ev(() => BQ.app.edit('test', () => { BQ.app.block('b1').p.after = '0.004'; })); await wait(400); const d = await st();
    ok('hidden signal: after a new simulation it is still hidden, and the axis follows the one in view', d.vis === 'true,false' && near(d.y, d.seen) && !near(d.y, c.y), d);
    await ev(() => { const gd = document.getElementById('gT0'); return Plotly.relayout(gd, { 'yaxis.range[0]': 0, 'yaxis.range[1]': 0.001 }); }); await pg.click('#cT0 [data-fit=all]'); await wait(300); ok('hidden signal: the button « Fit all » does the same', near((await st()).y, d.seen));
    await press(1); await dbl(); const e = await st(); ok('hidden signal: shown again, the double click counts it', e.vis === 'true,true' && near(e.y, e.all), e);
    // a sweep: the faint curves of a signal go with it
    await ev(() => { const A = BQ.app; A.edit('test', () => { Object.assign(A.S.model.sweep, { on: true, key: 'S', from: 0.3, to: 1, n: 3 }); }); }); await wait(600);
    const f = await ev(() => document.getElementById('gT0').data.length); await press(1); await dbl(); const g = await st();
    ok('hidden signal, in a sweep: its faint curves go with it', f === 6 && await ev(() => document.getElementById('gT0').data.filter((q) => q.visible === 'legendonly').length) === 3 && near(g.y, g.seen) && !near(g.y, g.all), [f, g]);
  }
  // ---- the units on the wires (js/wirelab.js): a control with three positions, one label for each signal
  await pg.setViewportSize(vp0); await pg.goto(URL + '?ex=reservoir&lang=en'); await wait(700);
  { const labs = () => ev(() => BQ.editor.wireLabels().map((l) => l.text).join(' ')), pos = async (k) => { await pg.click('#menu [data-act="wu:' + k + '"]'); await wait(250); };
    await ev(() => BQ.app.edit('test', () => { BQ.app.block('b1').unit = 'l/min'; BQ.app.block('b1').p.after = '30'; })); await wait(200);
    ok('units on the wires: nothing at first', (await labs()) === '' && await pg.locator('#cv .wunit').count() === 0);
    await pg.click('[data-menu=main]'); await pos('block');
    ok('units on the wires, « Block »: as on the blocks, one for each signal; the menu stays open', (await labs()) === 'l/min l/min m/s m m³/s' && await pg.locator('#cv .wunit').count() === 5 && await ev(() => !document.getElementById('menu').hidden && document.querySelector('#menu [data-act="wu:block"]').getAttribute('aria-pressed') === 'true'), await labs());
    await pos('si'); ok('units on the wires, « SI »: what travels', (await labs()) === 'm³/s m³/s m/s m m³/s', await labs());
    ok('units on the wires: kept in a link and in the code of the report', await ev(async () => { const A = BQ.app, m = await A.decode((await A.shareLink()).split('#m=')[1]); return m.ui.wu === 'si' && A.lengthen(A.shorten(A.S.root)).ui.wu === 'si'; }));
    await pos(''); ok('units on the wires, « Off »: nothing left, neither in the file', (await labs()) === '' && await ev(() => !('wu' in BQ.app.S.root.ui)));
    await pg.keyboard.press('Escape');
    ok('units on the wires: no label covers a block, a name or a wire, in any example', (await ev(async () => { const bad = []; for (const e of BQ.examples.list()) { const m = e.build(); m.ui.wu = 'block'; BQ.app.openModel(m); await new Promise((r) => setTimeout(r, 40)); for (const l of BQ.editor.wireLabels()) if (l.bad) bad.push(e.id + ' ' + l.key); } return bad; })).length === 0);
    // one that is not known: pressed, it says which block to look at, and starts no wire
    await ev(() => { const m = BQ.examples.list().find((e) => e.id === 'tempsmort').build(); m.ui.wu = 'si'; BQ.app.openModel(m); }); await wait(300);
    const c = await ev(() => { const r = document.querySelector('.wuhit[data-wu="b3:0"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await pg.mouse.click(c[0], c[1]); await wait(150);
    ok('units on the wires: « ? » pressed', await ev(() => /“r” has no unit/.test(document.querySelector('#toast').textContent) && !BQ.app.S.connect && !!BQ.app.S.sel[0].w), await ev(() => document.querySelector('#toast').textContent));
    // inside a box and on it
    await ev(() => BQ.app.open(JSON.stringify({ app: 'bloquitos', v: 1, name: 'box', params: '', nid: 90, ui: { si: true, wu: 'block' }, sim: { tEnd: '10' }, plots: [{ id: 'p1', type: 'time', sigs: [] }],
      defs: { d1: { name: 'Tank', params: 'S = 2 [m²]', nid: 9, blocks: [{ id: 'i1', type: 'inp', x: 40, y: 80, name: 'q' }, { id: 'i2', type: 'gain', x: 200, y: 80, p: { k: '1/S' } }, { id: 'i3', type: 'integ', x: 320, y: 80, name: 'h', unit: 'cm' }, { id: 'i4', type: 'outp', x: 460, y: 80, name: 'y' }], wires: [{ id: 'w1', from: ['i1', 0], to: ['i2', 0] }, { id: 'w2', from: ['i2', 0], to: ['i3', 0] }, { id: 'w3', from: ['i3', 0], to: ['i4', 0] }] } },
      blocks: [{ id: 'a', type: 'src', x: 40, y: 80, name: 'qe', unit: 'l/min', p: { kind: 'constante', C: '30' } }, { id: 'b', type: 'sub', def: 'd1', x: 200, y: 70, name: 'T1' }, { id: 'c', type: 'gain', x: 340, y: 80, p: { k: '2' } }], wires: [{ id: 'w1', from: ['a', 0], to: ['b', 0] }, { id: 'w2', from: ['b', 0], to: ['c', 0] }] }))); await wait(300);
    const o = [await labs()]; await ev(() => BQ.app.enter('b')); await wait(250); o.push(await labs()); await ev(() => BQ.app.action('wu:si')); await wait(200); o.push(await labs());
    ok('units on the wires: a box shows those of its interior, and the other way round', o.join(' / ') === 'l/min cm / l/min m/s cm / m³/s m/s m', o);
    // the scrollbars the app draws (js/vbar.js), and the order of the menu
    await pg.setViewportSize({ width: 1366, height: 650 }); await pg.click('[data-menu=main]'); await wait(200);
    { const sb = () => ev(() => { const m = document.getElementById('menu'), b = BQ.vbar.of(m), r = b && b.getBoundingClientRect(), q = m.getBoundingClientRect(), i = b && b.firstChild.getBoundingClientRect(); return b && { x: r.left + r.width / 2, y: i.top + i.height / 2, w: r.width, thumb: i.height, in: r.right <= q.right + 1 && r.top >= q.top && r.bottom <= q.bottom, end: i.bottom - r.bottom, top: m.scrollTop, over: m.scrollHeight - m.clientHeight, open: !m.hidden, one: document.querySelector('#menu .mwu .ml').getBoundingClientRect().height < 30 }; });
      const a = await sb(); ok('the menu on a low screen: a wide scrollbar, inside it, always there', a && a.w >= 14 && a.thumb >= 32 && a.in && a.over > 0 && a.one, a);
      await pg.mouse.move(a.x, a.y); await pg.mouse.down(); await pg.mouse.move(a.x, a.y + 600, { steps: 4 }); await pg.mouse.up(); await wait(100);
      const z = await sb(); ok('… dragged to its end: the last line of the menu, which stays open', z.open && Math.abs(z.top - z.over) < 2 && Math.abs(z.end) < 2, z);
      ok('the menu: the settings are last', await ev(() => [...document.querySelectorAll('#menu > button[data-act]')].pop().dataset.act === 'settings')); }
    await pg.keyboard.press('Escape'); await wait(100); await pg.setViewportSize(vp0);
    // a diagram from before: its signals are not in SI, and it is not said that they are
    await ev(() => { const m = BQ.examples.list().find((e) => e.id === 'reservoir').build(); m.ui.si = false; m.ui.wu = 'si'; m.blocks.find((b) => b.id === 'b1').unit = 'l/min'; BQ.app.openModel(m); }); await wait(300); await pg.click('[data-menu=main]'); await wait(100);
    ok('units on the wires, a diagram from before: « SI » cannot be chosen, and why is said', /^l\/min/.test(await labs()) && await ev(() => document.querySelector('#menu [data-act="wu:si"]').disabled && /Older diagram/.test(document.querySelector('#menu .mwu small').textContent)), await labs());
    await pg.keyboard.press('Escape');
  }
  }
  ok('every text has its translation', (await ev(() => [...BQ.missing])).length === 0, await ev(() => [...BQ.missing]));
  ok('no error in the page', errors.length === 0, errors.slice(0, 4));
  await browser.close(); server.close();
  console.log(fails ? fails + ' FAILED of ' + count : 'ui' + (ONLY ? ', part ' + ONLY + ' of ' + PARTS : '') + ': ' + count + ' checks passed');
  process.exit(fails ? 1 : 0);
})();
