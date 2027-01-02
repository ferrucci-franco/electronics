/* Layout check: the screens of Bloquitos, opened in a real browser at the sizes of a phone, a tablet and a
 * desktop, in the three languages, and looked at for the faults a person sees at once:
 *
 *   squeezed   a text with one word on each line (its box has no width left: a column that collapsed)
 *   overlap    a control (button, checkbox, select…) drawn over a text, or over another control
 *   offscreen  a text or a control that sticks out of the screen sideways and cannot be scrolled to
 *   clipped    a text cut by its box (no ellipsis, no scrolling)
 *   hscroll    the page itself scrolls sideways
 *   missing    a text of the interface that has no translation
 *   cross      the cross (or the +, the −) of a button off its middle, or typed as a letter, whose place depends on the font
 *   error      an exception in the page
 *
 * (The audit function is the one of circuit-simulator/tests/layout.check.js.)
 * To run (Playwright with Chromium must be installed: npm i playwright && npx playwright install chromium):
 *
 *     node tests/layout.check.js              every size, every language
 *     node tests/layout.check.js phone es     only the sizes and languages named (se, phone, land, tablet, desk; en, fr, es)
 *     node tests/layout.check.js --shots DIR  a screenshot of every screen with a fault, in DIR
 *     node tests/layout.check.js desk --split 2 --jobs 6   the screens of each language cut in 2 runs, 6 pages at a
 *                                             time (a page mostly waits for a screen to settle: more of them than
 *                                             processors is fine). --jobs alone: 4. tests/all.js runs everything.
 *     CHROME=/usr/bin/google-chrome node tests/layout.check.js     with a browser already on the machine
 *
 * It ends with status 1 when a fault is found. Run it before publishing any change to the interface. A new
 * window, menu, tab or block gets a line in SCREENS below. */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]), file = path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(data); });
});
const SIZES = {
  se: { width: 320, height: 568, phone: true },      // the narrowest phone still in use
  phone: { width: 390, height: 844, phone: true },   // an iPhone
  land: { width: 844, height: 390, phone: true },    // the same, on its side
  tablet: { width: 820, height: 1180, phone: true },
  desk: { width: 1400, height: 850, phone: false }
};
const LANGS = ['en', 'fr', 'es'];

/* ---- runs in the page: the faults under `rootSel` ---- */
function audit(rootSel) {
  const root = document.querySelector(rootSel);
  if (!root || !root.checkVisibility()) return [{ kind: 'missing', where: rootSel, text: 'the screen did not open' }];
  const VW = window.innerWidth, out = [], seen = new Set();
  const css = (e) => getComputedStyle(e);
  const where = (e) => { const p = []; for (let x = e, k = 0; x && x.nodeType === 1 && k < 4; x = x.parentElement, k++) p.unshift(x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + (typeof x.className === 'string' && x.className.trim() ? '.' + x.className.trim().split(/\s+/).slice(0, 2).join('.') : '')); return p.join(' > '); };
  const add = (kind, e, text) => { const k = kind + '|' + where(e) + '|' + text; if (seen.has(k)) return; seen.add(k); out.push({ kind, where: where(e), text: String(text).replace(/\s+/g, ' ').trim().slice(0, 70) }); };
  const shown = (e) => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const scrolls = (v) => v === 'auto' || v === 'scroll';
  /* what is left of a rectangle once every box that clips it has (r: left, right, top, bottom).
   * A box that scrolls on an axis does not cut on that axis: its content can be brought into view. */
  const clipOf = (e) => {
    const c = { l: -1e9, r: 1e9, t: -1e9, b: 1e9, sx: false, sy: false, by: null };
    // (e: an element, cut by the boxes around it, or a text, cut by its own box too)
    for (let x = e.parentElement; x && x !== document.documentElement; x = x.parentElement) {
      const s = css(x), b = x.getBoundingClientRect();
      if (scrolls(s.overflowX)) c.sx = true; else if (s.overflowX !== 'visible' && !c.sx) { if (b.left > c.l) { c.l = b.left; } if (b.right < c.r) { c.r = b.right; c.by = x; } }
      if (scrolls(s.overflowY)) c.sy = true; else if (s.overflowY !== 'visible' && !c.sy) { c.t = Math.max(c.t, b.top); c.b = Math.min(c.b, b.bottom); }
      if (s.position === 'fixed') break;
    }
    return c;
  };
  const texts = [], ctrls = [];
  // the texts, line by line
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const str = n.nodeValue.replace(/\s+/g, ' ').trim(), p = n.parentElement;
    if (!str || !p || /^(SCRIPT|STYLE|OPTION|TITLE|TEXTAREA)$/.test(p.tagName) || p.closest('svg, [hidden], [aria-hidden=true]') || !shown(p)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    const rects = [...rg.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    const c = clipOf(n);
    // (cut away entirely by a box that is closed, or out of the screen in a panel that is put away)
    const vis = rects.filter(r => r.right > c.l + 1 && r.left < c.r - 1 && r.bottom > c.t + 1 && r.top < c.b - 1);
    if (!vis.length) continue;
    const box = rg.getBoundingClientRect();
    if (!c.sy && (box.bottom < 0 || box.top > window.innerHeight)) continue;
    const lines = new Set(rects.map(r => Math.round(r.top))).size, words = str.split(' ').length;
    // (one word on each line in a box narrower than six letters high: a column that collapsed. Long words in a
    // narrow but usable column, a label on three lines on the smallest phone, are not a fault)
    const ps = css(p);
    if (words >= 4 && lines >= words - 1 && p.getBoundingClientRect().width < 6 * parseFloat(ps.fontSize)) add('squeezed', p, str);
    const ell = ps.textOverflow === 'ellipsis' || (c.by && css(c.by).textOverflow === 'ellipsis');
    for (const r of vis) {
      if (!c.sx && (r.right > VW + 2 || r.left < -2) && r.right > c.l && r.left < c.r && c.r > VW + 2) { add('offscreen', p, str); break; }
      if (!c.sx && !ell && (r.right > c.r + 3 || r.left < c.l - 3)) { add('clipped', p, str); break; }
    }
    // (only the part of each line that is not cut away)
    for (const r of vis) texts.push({ e: p, r: { left: Math.max(r.left, c.l), right: Math.min(r.right, c.r), top: Math.max(r.top, c.t), bottom: Math.min(r.bottom, c.b) }, str });
  }
  // the controls
  for (const e of root.querySelectorAll('button, input, select, textarea, a[href], [role=button], [role=switch]')) {
    if (e.closest('[hidden], [aria-hidden=true]') || !shown(e) || e.type === 'hidden' || e.type === 'file') continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const c = clipOf(e);
    if (!(r.right > c.l + 1 && r.left < c.r - 1 && r.bottom > c.t + 1 && r.top < c.b - 1)) continue;
    if (!c.sy && (r.bottom < 0 || r.top > window.innerHeight)) continue;
    if (!c.sx && (r.right > Math.min(VW, c.r) + 3 || r.left < Math.max(0, c.l) - 3)) add('offscreen', e, e.textContent || e.title || e.type || e.tagName);
    ctrls.push({ e, r });
    // the cross of a button: drawn (BQ.X), its middle on the middle of the button
    if (/^[✕✖×+＋−]$/.test((e.textContent || '').trim()) && !e.closest('.acc, .sk')) add('cross', e, 'typed as a letter: ' + e.textContent.trim());
    const xg = e.querySelector('svg.xg');
    if (xg && shown(xg) && !(e.textContent || '').trim()) {
      const q = xg.getBoundingClientRect(), b = (k) => parseFloat(css(e)['border' + k + 'Width']) || 0;   // (the middle of what is inside its borders)
      const dx = (q.left + q.right - r.left - b('Left') - r.right + b('Right')) / 2, dy = (q.top + q.bottom - r.top - b('Top') - r.bottom + b('Bottom')) / 2;
      if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3 || q.width < 6) add('cross', e, 'off the middle by ' + dx.toFixed(2) + ', ' + dy.toFixed(2) + ' px, ' + q.width.toFixed(1) + ' px wide');
    }
  }
  // a control over a text or over another control (in the same part of the screen: a window that floats over
  // the rest is not a fault)
  const hit = (a, b) => { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return w > 3 && h > 3 ? w * h : 0; };
  const widget = (a, b) => { let x = a; while (x && !x.contains(b)) x = x.parentElement; return x; };
  // the part of an element that the boxes around it let through, as seen from another one outside those boxes:
  // what is scrolled out of a strip is not over what stands beside the strip
  const part = (e, r, other) => {
    const v = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    for (let x = e.parentElement; x && !x.contains(other); x = x.parentElement) {
      const s = css(x);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const q = x.getBoundingClientRect();
      if (s.overflowX !== 'visible') { v.left = Math.max(v.left, q.left); v.right = Math.min(v.right, q.right); }
      if (s.overflowY !== 'visible') { v.top = Math.max(v.top, q.top); v.bottom = Math.min(v.bottom, q.bottom); }
    }
    return v;
  };
  const meet = (a, ra, b, rb) => hit(ra, rb) && hit(part(a, ra, b), part(b, rb, a));
  const loose = (x) => !x || x === document.body || x === root || /^(app|stage)$/.test(x.id) || /(^|\s)(workspace|main|modal-backdrop)(\s|$)/.test(x.className || '');
  // (what is on top where the two meet must be one of them: otherwise both are under something else)
  const onTop = (a, b, ra, rb) => {
    const x = (Math.max(ra.left, rb.left) + Math.min(ra.right, rb.right)) / 2, y = (Math.max(ra.top, rb.top) + Math.min(ra.bottom, rb.bottom)) / 2;
    if (x < 0 || y < 0 || x > VW || y > window.innerHeight) return true;
    const top = document.elementFromPoint(x, y);
    return !top || a.contains(top) || b.contains(top) || top.contains(a) || top.contains(b);
  };
  for (const k of ctrls) {
    for (const tx of texts) {
      if (k.e.contains(tx.e) || tx.e.contains(k.e) || !meet(k.e, k.r, tx.e, tx.r)) continue;
      // (a text placed on purpose inside the box of its field: a unit, a mark)
      if (tx.e.closest('label') && tx.e.closest('label').contains(k.e) && css(k.e).position === 'absolute') continue;
      if (loose(widget(k.e, tx.e)) || !onTop(k.e, tx.e, k.r, tx.r)) continue;
      add('overlap', k.e, '«' + tx.str.slice(0, 30) + '» under ' + (k.e.type || k.e.tagName.toLowerCase()) + ' ' + (k.e.textContent || '').trim().slice(0, 16));
    }
    for (const o of ctrls) {
      if (o === k || k.e.contains(o.e) || o.e.contains(k.e) || !meet(k.e, k.r, o.e, o.r)) continue;
      if (ctrls.indexOf(o) < ctrls.indexOf(k)) continue;
      // (the two knobs of a range slider are two sliders laid on one rail, on purpose: allowed only while the
      // sliders themselves let the pointer through, so that each knob is reached and not the slider above it)
      if (k.e.type === 'range' && o.e.type === 'range' && k.e.parentElement === o.e.parentElement && k.e.parentElement.classList.contains('two') && css(k.e).pointerEvents === 'none' && css(o.e).pointerEvents === 'none') continue;
      if (loose(widget(k.e, o.e)) || !onTop(k.e, o.e, k.r, o.r)) continue;
      add('overlap', k.e, (k.e.textContent || k.e.type || '').trim().slice(0, 20) + ' over ' + (o.e.textContent || o.e.type || '').trim().slice(0, 20));
    }
  }
  // (a screen with nothing to read was not opened: the check must not pass for having looked at nothing)
  if (!texts.length && !ctrls.length) add('missing', root, 'nothing is shown in ' + rootSel);
  if (rootSel === 'body' && document.documentElement.scrollWidth > VW + 2) add('hscroll', document.documentElement, 'page ' + document.documentElement.scrollWidth + ' px wide, screen ' + VW);
  return out;
}

/* ---- how the screens are opened ---- */
const ex = (pg, i) => pg.evaluate((i) => { BQ.app.load(BQ.examples.list()[i].build()); }, i);
const tab = (pg, t, more) => pg.evaluate(([t, more]) => { const S = BQ.app.S; S.tab = t === 'plots' && BQ.app.docked() ? S.tab : t; if (S.sheet === 'min') S.sheet = 'half'; Object.assign(S, more || {}); BQ.app.refresh(); }, [t, more]);
const sel = (pg, id) => pg.evaluate((id) => BQ.app.select({ b: id }, { open: true }), id);
/* a diagram with one block of each kind of the palette, so that each editor can be looked at */
const allBlocks = (pg) => pg.evaluate(() => {
  const A = BQ.app; A.load(Object.assign(A.blank(), { params: 'k = 2 [N/m]\nm = 1 [kg]\nc = 0.5 [N·s/m]' }));
  let x = 40, y = 40; const ids = [];
  for (const f of BQ.blocks.FAMILIES) for (const [type, preset] of BQ.blocks.PALETTE[f]) { const b = A.addBlock(type, preset, x, y); ids.push(b.id); x += 160; if (x > 700) { x = 40; y += 120; } }
  const lin = A.addBlock('ss', { mode: 'lin' }, x, y); ids.push(lin.id);
  A.changed({ hard: true }); BQ.editor.fit();
  return ids;
});
const closeAll = (pg) => pg.evaluate(() => { BQ.app.closeModal(); document.getElementById('menu').hidden = true; BQ.plots.stop(); BQ.editor.cancel(); });
const panelRoot = '#panel', plotsRoot = '#plots';
/* The animated guide (js/demo.js), played fast up to the first sentence of a chapter, then held. */
const guideAt = async (pg, from) => {
  await pg.evaluate((from) => BQ.demo.open({ speed: 8, from }), from);
  await pg.waitForFunction(() => { const s = BQ.demo.state(); if (s.err) throw new Error(s.err); return !!s.cap; }, null, { polling: 90, timeout: 20000 });
  await pg.evaluate(() => BQ.demo.pause(true));
  await pg.waitForTimeout(150);
};

/* ---- the screens: [name, how to open it, what to look at] ---- */
/** Two tanks of the course library in series, linked */
const boxes = (pg) => pg.evaluate(() => {
  const A = BQ.app, X = BQ.sub; A.closeModal();
  const m = A.blank(); m.name = 'x'; m.params = 'Qe = 1.5 [L/s]  % caudal'; m.defs = {}; m.nid = 10; m.sim.tEnd = '3600';
  A.load(m); const r = A.S.root, d = X.take(r, 'ds46/tank', null), w = (id, a, i, b) => ({ id, from: [a, i], to: [b, 0] });
  r.blocks.push({ id: 'b1', type: 'src', x: 40, y: 90, name: 'qe', unit: 'm³/s', p: Object.assign({ kind: 'echelon' }, BQ.blocks.SRC_DEF.echelon, { after: 'Qe' }) },
    { id: 'b2', type: 'sub', def: d, x: 190, y: 80, name: BQ.t('bt_sub') + ' 1', unit: '', p: { a: '8' } }, { id: 'b3', type: 'sub', def: d, x: 410, y: 80, name: BQ.t('bt_sub') + ' 2', unit: '', p: {} });
  r.wires.push(w('w1', 'b1', 0, 'b2'), w('w2', 'b2', 1, 'b3')); A.setRoot(r, []); A.changed({ hard: true }); BQ.editor.fit();
});
const SCREENS = [
  ['first visit: the animated guide is offered', async (pg) => { await pg.evaluate(() => { if (!document.getElementById('tourInvite')) throw new Error('not offered'); }); }, '#tourInvite', async (pg) => pg.evaluate(() => { BQ.demo.close(); BQ.demo.invite(false); })],
  ['main', async () => {}, 'body'],
  // a diagram written elsewhere (js/reader.js): the text for an assistant, a text pasted, what could not be read
  ['window: the AI button, as it opens', async (pg) => { await pg.evaluate(() => BQ.app.action('ai')); await pg.waitForFunction(() => { const b = document.querySelector('#mbox [data-act="aicopy:new"]'); return b && !b.disabled; }, null, { timeout: 4000 }).catch(() => {}); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())],
  ['window: the AI button, once the instructions are copied', async (pg) => { await pg.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {}, readText: async () => '' } }); BQ.app.action('ai'); }); await pg.waitForFunction(() => { const b = document.querySelector('#mbox [data-act="aicopy:mine"]'); return b && !b.disabled; }, null, { timeout: 4000 }).catch(() => {}); await pg.evaluate(() => document.querySelector('#mbox [data-act="aicopy:mine"]').click()); await pg.waitForFunction(() => !!document.querySelector('#aiOk'), null, { timeout: 2000 }).catch(() => {}); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())],
  ['window: open a pasted text', async (pg) => { await pg.evaluate(() => { BQ.app.action('paste'); document.getElementById('pasteBox').value = '{"app":"bloquitos","v":1,"name":"x","blocks":[{"id":"a","type":"gain","x":40,"y":80,"p":{"k":"2"}}],"wires":[]}'; }); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())],
  ['window: what could not be read in a diagram', async (pg) => { await pg.evaluate(() => { const n0 = BQ.app.tabs.length; BQ.app.open(JSON.stringify({ app: 'bloquitos', v: 1, name: 'x', blocks: [{ id: 'u', type: 'step', x: 40, y: 80 }, { id: 'un_identifiant_vraiment_tres_long_pour_voir', type: 'src', x: 40, y: 80, p: { kind: 'sine' } }, { id: 'g', type: 'gain', y: 80, p: { gain: '3' } }, { id: 'i', type: 'integ', x: 200, y: 80 }], wires: [{ id: 'w1', from: ['u', 0], to: ['g', 0] }, { id: 'w2', from: ['g', 0], to: ['i', 3] }, { id: 'w3', from: ['g', 0], to: ['i', 0] }, { id: 'w4', from: ['g', 0], to: ['i', 0] }], plots: [{ id: 'p1', type: 'time', sigs: ['nope:0'] }] })); window.__n0 = n0; }); }, '#mbox', async (pg) => pg.evaluate(() => { BQ.app.closeModal(); while (BQ.app.tabs.length > window.__n0) { BQ.app.S.model.blocks = []; BQ.app.S.model.notes = []; BQ.app.closeTab(BQ.app.tabIdx); } })],
  // a simulation that takes long (js/simjob.js): waiting for the button, and running
  ['long simulation: curves from before the change', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.lastGood = A.run; A.run.wait = 'stale'; A.run.res = null; BQ.plots.render(); A.simUI(true); }); await pg.waitForTimeout(250); }, 'body', null],
  ['long simulation: running', async (pg) => { await pg.evaluate(() => { const A = BQ.app, J = BQ.simjob; window.__job = J.job; J.job = () => ({ seen: true, free: true, done: 0.42 }); A.run.wait = 'busy'; A.simUI(true); }); await pg.waitForTimeout(250); }, 'body', async (pg) => pg.evaluate(() => { BQ.simjob.job = window.__job; BQ.app.changed({ hard: true }); })],
  // the units of the signals (js/dims.js): the pill and the panel of a block with what does not agree, the unit found and « Fill in »
  ['units: what does not agree, on the pill and in the panel', async (pg) => { await pg.evaluate(() => { window.__n0 = BQ.app.tabs.length; BQ.app.open(JSON.stringify({ app: 'bloquitos', v: 1, name: 'u', params: 'p0 = 2 [bar]\nA = 10 [cm²]\nm = 2 [kg]\nv0 = 3 [m/s]', blocks: [{ id: 'p', type: 'src', x: 40, y: 80, p: { kind: 'constante', C: 'p0' }, name: 'p', unit: 'bar' }, { id: 'g', type: 'gain', x: 170, y: 80, p: { k: 'A' }, name: 'F', unit: '' }, { id: 'a', type: 'gain', x: 300, y: 80, p: { k: '1/m' }, name: 'a', unit: 'm/s' }, { id: 'v', type: 'integ', x: 430, y: 80, p: { x0: 'v0' }, name: 'v', unit: 'km/h' }, { id: 's', type: 'sum', x: 560, y: 80, p: { signs: '++' }, name: 's', unit: '' }], wires: [{ from: ['p', 0], to: ['g', 0] }, { from: ['g', 0], to: ['a', 0] }, { from: ['a', 0], to: ['v', 0] }, { from: ['v', 0], to: ['s', 0] }, { from: ['g', 0], to: ['s', 1] }], plots: [{ id: 'p1', type: 'time', sigs: ['v:0'] }], sim: { tEnd: '2' } })); BQ.app.select({ b: 's' }, { open: true }); }); await pg.waitForTimeout(250); }, '#panel', null],
  ['units: the unit found and « Fill in »', async (pg) => { await pg.evaluate(() => BQ.app.select({ b: 'g' }, { open: true })); await pg.waitForTimeout(200); }, '#panel', null],
  ['units: shown in another unit than computed', async (pg) => { await pg.evaluate(() => BQ.app.select({ b: 'v' }, { open: true })); await pg.waitForTimeout(200); }, '#panel', async (pg) => pg.evaluate(() => { BQ.app.select(null); while (BQ.app.tabs.length > window.__n0) { BQ.app.S.model.blocks = []; BQ.app.S.model.notes = []; BQ.app.closeTab(BQ.app.tabIdx); } })],
  // looking for a block (js/search.js): the field of the palette with its results, with none, and the quick box
  ['palette: the search, every block', async (pg) => { await pg.evaluate(() => { BQ.app.find(true); document.activeElement.blur(); }); }, 'body', async (pg) => pg.evaluate(() => BQ.app.find(false))],
  ['palette: the search, some blocks found', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.find(true); const q = document.getElementById('palQ'); q.value = 'ret'; q.dispatchEvent(new Event('input', { bubbles: true })); q.blur(); }); }, 'body', async (pg) => pg.evaluate(() => BQ.app.find(false))],
  ['palette: the search, nothing found', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.find(true); const q = document.getElementById('palQ'); q.value = 'xyzzy'; q.dispatchEvent(new Event('input', { bubbles: true })); q.blur(); }); }, 'body', async (pg) => pg.evaluate(() => BQ.app.find(false))],
  ['quick search box, every block', async (pg) => { await pg.evaluate(() => { const r = document.getElementById('diag').getBoundingClientRect(); BQ.search.open(r.left + 30, r.top + 70, BQ.editor.toWorld(r.left + 30, r.top + 70)); }); }, '#quick', async (pg) => pg.evaluate(() => BQ.search.close())],
  ['quick search box, at the corner of the window, some blocks found', async (pg) => { await pg.evaluate(() => { BQ.search.open(innerWidth - 4, innerHeight - 4, { x: 0, y: 0 }); const q = document.querySelector('#quick input'); q.value = 'de'; q.dispatchEvent(new Event('input', { bubbles: true })); }); }, '#quick', async (pg) => pg.evaluate(() => BQ.search.close())],
  ['quick search box, nothing found', async (pg) => { await pg.evaluate(() => { const r = document.getElementById('diag').getBoundingClientRect(); BQ.search.open(r.left + 30, r.top + 70, { x: 0, y: 0 }); const q = document.querySelector('#quick input'); q.value = 'un nom que personne ne porte'; q.dispatchEvent(new Event('input', { bubbles: true })); }); }, '#quick', async (pg) => pg.evaluate(() => BQ.search.close())],
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ['example ' + i, async (pg) => { await ex(pg, i); }, 'body']),
  ...['cafe', 'maison', 'reservoir', 'communicants', 'niveau', 'cascade', 'passebas', 'passebas2', 'passebande', 'pi', 'proies'].map((id) => ['example ' + id, async (pg) => { await pg.evaluate((id) => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === id).build()); }, id); await pg.waitForTimeout(200); }, 'body']),
  ...['meca', 'filt', 'eq'].map((id) => ['window: examples, topic ' + id, async (pg) => { await pg.evaluate((id) => { BQ.app.action('examples'); document.querySelector('[data-ext="' + id + '"]').click(); }, id); await pg.waitForTimeout(150); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())]),
  ...[0, 3, 4].map((i) => ['example ' + i + ', plots: time', async (pg) => { await ex(pg, i); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body']),
  ['plots: phase plane', async (pg) => { await ex(pg, 3); await tab(pg, 'plots', { plotTab: 'phase' }); }, 'body'],
  ['plots: time with a sweep', async (pg) => { await ex(pg, 0); await pg.evaluate(() => BQ.panel.toggleSweep('c')); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['plots: phase plane with a sweep', async (pg) => { await tab(pg, 'plots', { plotTab: 'phase' }); }, 'body'],
  ['parameters: list with a sweep', async (pg) => { await tab(pg, 'params', { paramView: 'liste' }); }, panelRoot],
  ['parameters: list, search of a unit', async (pg) => { await pg.evaluate(() => { const L = BQ.app.run.pm.Ls.find((x) => x.isNum); BQ.app.S.ed.lunit = L.i; BQ.app.S.ed.unitQ = ''; BQ.panel.render(); }); }, panelRoot, async (pg) => pg.evaluate(() => { BQ.app.S.ed.lunit = null; BQ.panel.render(); })],
  ['parameters: text with a sweep', async (pg) => { await tab(pg, 'params', { paramView: 'texte' }); }, panelRoot],
  ['plots: time with a sweep of three parameters', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { for (const k of ['c', 'k', 'm']) BQ.panel.toggleSweep(k); }); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['parameters: text with a sweep of three parameters', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { for (const k of ['c', 'k', 'm']) BQ.panel.toggleSweep(k); }); await tab(pg, 'params', { paramView: 'texte' }); }, panelRoot],
  ['plots: time with a sweep of four parameters', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { for (const k of ['c', 'k', 'm', 'F']) BQ.panel.toggleSweep(k); }); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['parameters: list with a sweep of four parameters', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { for (const k of ['c', 'k', 'm', 'F']) BQ.panel.toggleSweep(k); }); await tab(pg, 'params', { paramView: 'liste' }); }, panelRoot],
  ['parameters: text, Greek letters and help', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const e = BQ.app.S.ed; e.greek = true; e.help = true; }); await tab(pg, 'params', { paramView: 'texte' }); }, panelRoot, async (pg) => pg.evaluate(() => { const e = BQ.app.S.ed; e.greek = false; e.help = false; })],
  ['parameters: text with errors', async (pg) => { await pg.evaluate(() => BQ.app.edit('test', (m) => { m.params += '\nz = 3,5 [N\nw = q + 1\nm = 4\nk2 = 5 N/m'; })); await tab(pg, 'params', { paramView: 'texte' }); await pg.evaluate(() => { BQ.app.S.ed.caret = BQ.app.S.model.params.length - 3; BQ.app.refresh(); }); }, panelRoot],
  ['parameters: list with errors', async (pg) => { await tab(pg, 'params', { paramView: 'liste' }); }, panelRoot],
  ['simulation', async (pg) => { await ex(pg, 0); await tab(pg, 'sim'); }, panelRoot],
  ['simulation, fixed step', async (pg) => { await pg.evaluate(() => BQ.app.edit('test', (m) => { m.sim.method = 'rk4'; })); await tab(pg, 'sim'); }, panelRoot],
  ['simulation, error at run time', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(A.blank()); const u = A.addBlock('src', { kind: 'constante' }, 40, 40), g = A.addBlock('fn', { f: '1/(u - 1)' }, 200, 40); A.connect([u.id, 0], [g.id, 0]); A.changed({ hard: true }); }); await tab(pg, 'sim'); }, 'body'],
  // (js/parampick.js: the list of the parameters under the first value of a block)
  ['the list of the parameters, in a block', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const A = BQ.app; A.openBlock(A.S.model.blocks.find((b) => b.type === 'gain').id); }); await pg.waitForTimeout(150); await pg.evaluate(() => { const b = document.querySelector('#pbody .ppb'); b.scrollIntoView({ block: 'center' }); b.click(); if (!document.querySelector('#paramPop .ppi')) throw new Error('no list'); }); }, '#paramPop', async (pg) => pg.evaluate(() => BQ.parampick.close())],
  ['nothing selected', async (pg) => { await ex(pg, 0); await pg.evaluate(() => BQ.app.select(null)); await tab(pg, 'bloc'); }, panelRoot],
  // (Text blocks — js/textnote.js: the form of a note in the panel; the notes of an example all unfolded, on the
  // diagram or, on a phone, the one that is read under the row of chips)
  ['a Text block selected: its form', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const A = BQ.app; A.openNote(A.S.model.notes[0].id); if (!document.querySelector('#panel .tnbloc textarea.tn-src')) throw new Error('no form'); }); }, panelRoot],
  ['a Text block: its form in another language', async (pg) => { await pg.evaluate(() => { document.querySelector('#panel .tnbloc [data-tn-lang=es]').click(); if (!/masa/i.test(document.querySelector('#panel .tnbloc textarea.tn-src').value)) throw new Error('not the Spanish text'); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.select(null); })],
  ['Text blocks of an example, unfolded', async (pg) => {
    await ex(pg, 0);
    await pg.evaluate(() => {
      const A = BQ.app, ns = A.S.model.notes;
      for (const n of ns) BQ.notes.setOpen(n.id, true);
      const phone = A.phone(), cards = document.querySelectorAll('#cv .tn-layer .tn.open').length, chips = document.querySelectorAll('#cv .tn-sheet .tn-chip').length, read = document.querySelectorAll('#cv .tn-sheet .tn.open').length;
      if (phone ? cards !== 0 || chips !== ns.length || read !== 1 : cards !== ns.length || chips !== 0) throw new Error('cards ' + cards + ', chips ' + chips + ', read ' + read + (phone ? ' on a phone' : ''));
      if (!document.querySelector('#cv .tn.open .katex')) throw new Error('no equation drawn');
    });
  }, 'body'],
  ['a wire selected', async (pg) => { await pg.evaluate(() => { BQ.app.S.sel = [{ w: BQ.app.S.model.wires[5].id }]; BQ.app.S.tab = 'bloc'; BQ.app.refresh(); }); }, 'body'],
  ['a wire shaped by hand selected (Simplify, Automatic)', async (pg) => { await pg.evaluate(() => { const w = BQ.app.S.model.wires[5], r = BQ.editor.route(w.id), v = r.via.slice(), a = r.raw[0], T = r.T; BQ.app.edit('test', () => { w.via = T ? [a[1] + 10, a[0] + 20, a[1] + 30, a[0] + 40].concat(v) : [a[0] + 10, a[1] + 20, a[0] + 30, a[1] + 40].concat(v); }); BQ.app.S.sel = [{ w: w.id }]; BQ.app.S.tab = 'bloc'; BQ.app.refresh(); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.action('undo'); })],
  ['several blocks selected', async (pg) => { await pg.evaluate(() => { BQ.app.S.sel = BQ.app.S.model.blocks.slice(0, 3).map((b) => ({ b: b.id })); BQ.app.S.tab = 'bloc'; BQ.app.refresh(); }); }, 'body'],
  ['connecting', async (pg) => { await pg.evaluate(() => { BQ.app.S.sel = []; BQ.app.S.connect = { from: ['b5', 0] }; BQ.app.refresh(); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.S.connect = null; BQ.app.refresh(); })],
  ['unit search', async (pg) => { await sel(pg, 'b4'); await pg.evaluate(() => { BQ.app.S.ed.unitOpen = true; BQ.app.S.ed.unitQ = 'pres'; BQ.panel.render(); }); }, panelRoot, async (pg) => pg.evaluate(() => { BQ.app.S.ed.unitOpen = false; })],
  ['the tools', async (pg) => { await pg.evaluate(() => document.getElementById('toolBtn').click()); }, 'body'],
  ['menu', async (pg) => { await pg.evaluate(() => document.querySelector('[data-menu=main]').click()); }, '#menu'],
  ['window: the curves are in the tab of unditas already open', async (pg) => { await ex(pg, 0); await pg.evaluate(() => BQ.unditas.elsewhere('Masse_ressort_amortisseur_k.csv')); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())],
  ['window: what to send to unditas, when it is a lot', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const A = BQ.app; A.edit('x', (m) => { Object.assign(m.sweep, { on: true, key: 'k', mode: 'liste', txt: '10; 20; 40' }); m.plots[0].sigs = m.plots[0].sigs.slice(0, 1); m.plots[0].manual = true; }, null, { hard: true }); A.lessWindow(); }); }, '#mbox', async (pg) => pg.evaluate(() => { BQ.app.closeModal(); BQ.app.action('undo'); })],
  ['window: unditas could not be opened', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const o = window.open; window.open = () => null; BQ.app.action('unditas'); window.open = o; }); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())],
  ['the palette put away', async (pg) => { await ex(pg, 0); await pg.evaluate(() => BQ.app.setPalette(false)); }, 'body', async (pg) => pg.evaluate(() => BQ.app.setPalette(true))],
  ['window: the keyboard shortcuts', async (pg) => { await pg.evaluate(() => BQ.keys.help()); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())],
  ['window: the settings', async (pg) => { await pg.evaluate(() => BQ.app.action('settings')); }, '#mbox', async (pg) => pg.evaluate(() => BQ.app.closeModal())],
  ['menu, with the page behind', async (pg) => { await pg.evaluate(() => document.querySelector('[data-menu=main]').click()); }, 'body'],
  ['three tabs', async (pg) => { await pg.evaluate(() => { BQ.app.newTab(BQ.examples.list()[7].build()); BQ.app.newTab(BQ.examples.list()[6].build()); }); }, 'body'],
  ['closing a tab', async (pg) => { await pg.evaluate(() => BQ.app.closeTab(BQ.app.tabIdx)); }, '#mbox', async (pg) => pg.evaluate(() => { BQ.app.closeModal(); while (BQ.app.tabs.length > 1) { BQ.app.S.model.blocks = []; BQ.app.S.model.notes = []; BQ.app.closeTab(BQ.app.tabIdx); } BQ.app.load(BQ.examples.list()[0].build()); })],
  ['placing a block', async (pg) => { await pg.evaluate(() => { BQ.app.S.place = { type: 'gain', preset: {}, rot: 1, flip: false }; BQ.app.renderPalette(); BQ.app.refresh(); }); }, 'body'],
  ['a turned block selected', async (pg) => { await pg.evaluate(() => { BQ.app.block('b3').rot = 1; BQ.app.changed(); BQ.app.select({ b: 'b3' }, { open: true }); }); }, 'body'],
  ['animation bar: time', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { BQ.app.setPlayer(true); BQ.plots.setT(2); }); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['animation bar: phase plane with its options', async (pg) => { await tab(pg, 'plots', { plotTab: 'phase' }); }, 'body'],
  ['animation bar: phase plane with a sweep', async (pg) => { await pg.evaluate(() => BQ.panel.toggleSweep('c')); await tab(pg, 'plots', { plotTab: 'phase' }); }, 'body', async (pg) => pg.evaluate(() => { BQ.panel.toggleSweep('c'); })],
  ['animation bar: phase plane beside the diagram', async (pg) => { await pg.evaluate(() => BQ.app.setDock('side')); await tab(pg, 'plots', { plotTab: 'phase' }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.setDock('bottom'); BQ.app.setPlayer(false); })],
  ['plots beside the diagram', async (pg) => { await ex(pg, 0); await pg.evaluate(() => BQ.app.setDock('side')); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['plots beside: phase plane', async (pg) => { await tab(pg, 'plots', { plotTab: 'phase' }); }, 'body'],
  ['plots beside: sweep', async (pg) => { await pg.evaluate(() => BQ.panel.toggleSweep('c')); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body', async (pg) => pg.evaluate(() => BQ.panel.toggleSweep('c'))],
  ['plots enlarged: phase plane', async (pg) => { await pg.evaluate(() => BQ.app.setDock('max')); await tab(pg, 'plots', { plotTab: 'phase' }); }, 'body'],
  ['plots enlarged: time', async (pg) => { await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['plots hidden', async (pg) => { await pg.evaluate(() => BQ.app.setDock('off')); await tab(pg, 'bloc', {}); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.setDock('bottom'); BQ.plots.resize(); })],
  ['no signal plotted', async (pg) => { await pg.evaluate(() => { const p = BQ.app.S.model.plots[0]; p.sigs = []; p.manual = true; BQ.app.changed(); }); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.load(BQ.examples.list()[0].build()); })],
  ['panel put away', async (pg) => { await pg.evaluate(() => { BQ.app.S.lay.panel = false; BQ.app.refresh(); BQ.plots.resize(); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.S.lay.panel = true; BQ.app.refresh(); BQ.plots.resize(); })],
  ['hardening spring: the function block', async (pg) => { await ex(pg, 6); await sel(pg, 'b7'); }, 'body'],
  ['simulation: dynamics unfolded', async (pg) => { await ex(pg, 0); await tab(pg, 'sim', {}); await pg.evaluate(() => { BQ.app.S.ed.dynOpen = true; BQ.panel.render(); }); }, panelRoot, async (pg) => pg.evaluate(() => { BQ.app.S.ed.dynOpen = false; })],
  ['simulation, implicit method', async (pg) => { await ex(pg, 0); await pg.evaluate(() => BQ.app.edit('test', (m) => { m.sim.method = 'radau'; })); await tab(pg, 'sim'); }, panelRoot],
  ['simulation, a stiff system', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'moteur').build()); }); await tab(pg, 'sim'); }, panelRoot],
  ['example: DC motor', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'moteur').build()); }); await pg.waitForTimeout(200); }, 'body'],
  ['animated guide, first chapter', (pg) => guideAt(pg, 0), '#demo', async (pg) => pg.evaluate(() => { BQ.demo.close(); BQ.demo.invite(false); })],
  ['animated guide, report chapter', (pg) => guideAt(pg, 5), '#demo', async (pg) => pg.evaluate(() => { BQ.demo.close(); BQ.demo.invite(false); })],
  ['window: how the simulation is computed', async (pg) => { await tab(pg, 'sim', {}); await pg.evaluate(() => document.querySelector('[data-simhelp]').click()); }, '#mbox'],
  ['cursors on the time plots', async (pg) => { await ex(pg, 0); await tab(pg, 'plots', { plotTab: 'time' }); await pg.evaluate(() => { BQ.cursors.toggle(true); BQ.plots.resize(); }); }, 'body', async (pg) => pg.evaluate(() => BQ.cursors.toggle(false))],
  ['cursors, plots beside the diagram', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { BQ.app.setDock('side'); BQ.cursors.toggle(true); BQ.plots.resize(); }); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body', async (pg) => pg.evaluate(() => { BQ.cursors.toggle(false); BQ.app.setDock('bottom'); BQ.plots.resize(); })],
  ['state equations that are not linear, asked as matrices', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'pendule').build()); const b = A.S.model.blocks.find((x) => x.type === 'ss'); A.select({ b: b.id }, { open: true }); A.S.sheet = 'full'; A.refresh(); }); await pg.waitForTimeout(250); await pg.evaluate(() => document.querySelector('#pbody [data-bpo="mode:lin"]').click()); }, panelRoot, async (pg) => pg.evaluate(() => { BQ.app.S.ed.ssAsk = null; })],
  ['example: sampled controller, Simulation tab with Ts', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'echantillonne').build()); }); await pg.waitForTimeout(250); await tab(pg, 'sim'); }, 'body'],
  ['example: control with dead time', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'tempsmort').build()); }); await pg.waitForTimeout(250); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['example: diode and series resistor (a non-linear loop), the loop shown', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'diode').build()); A.loopAsk = true; A.refresh(); }); await pg.waitForTimeout(300); }, 'body'],
  ['algebraic loop solved: the pill and the button « show the loop »', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'contrereaction').build()); A.loopAsk = null; A.refresh(); }); await pg.waitForTimeout(250); }, 'body'],
  ['algebraic loop shown in orange', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'contrereaction').build()); A.refresh(); if (!A.loopsShown()) A.toggleLoops(); }); await pg.waitForTimeout(250); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.loopAsk = null; })],
  ['algebraic loop refused (a relay in it): the error and the button', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'contrereaction').build()); A.edit('loop', (m) => { const st = m.blocks.find((x) => x.type === 'sat'), rl = BQ.blocks.create('relay', {}); Object.assign(rl, { id: st.id, x: st.x, y: st.y, flip: false, name: 'y', unit: 'V' }); m.blocks[m.blocks.indexOf(st)] = rl; }); }); await pg.waitForTimeout(300); }, 'body'],
  ['example: recurrence on the axis of sample numbers', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'recurrence').build()); }); await pg.waitForTimeout(250); await tab(pg, 'plots', { plotTab: 'time' }); }, 'body'],
  ['window: functions and operators', async (pg) => { await ex(pg, 6); await pg.evaluate(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'fn'); BQ.app.select({ b: b.id }, { open: true }); BQ.app.S.sheet = 'full'; BQ.app.refresh(); document.querySelector('#pbody [data-fxhelp]').click(); }); }, '#mbox'],
  ['window: the kinds of source', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'src'); BQ.app.select({ b: b.id }, { open: true }); BQ.app.S.sheet = 'full'; BQ.app.refresh(); document.querySelector('#pbody [data-srchelp]').click(); }); }, '#mbox'],
  ['window: what a value may hold', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'gain'); BQ.app.select({ b: b.id }, { open: true }); BQ.app.S.sheet = 'full'; BQ.app.refresh(); document.querySelector('#pbody .fhint [data-fxhelp]').click(); }); }, '#mbox'],
  ['formula source: its window of functions', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const A = BQ.app, b = A.addBlock('src', { kind: 'formule' }, 40, 400); A.changed({ hard: true }); A.select({ b: b.id }, { open: true }); A.S.sheet = 'full'; A.refresh(); document.querySelector('#pbody [data-fxhelp="fx"]').click(); }); }, '#mbox'],
  ['state equations: fields', async (pg) => { await pg.evaluate(() => { BQ.app.load(BQ.examples.list().find((x) => x.id === 'ss').build()); BQ.app.S.ed.ssView = 'form'; const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'nl'); BQ.app.select({ b: b.id }, { open: true }); BQ.app.S.sheet = 'full'; BQ.app.refresh(); }); }, panelRoot],
  ['state equations: fields, a computation, a long name and an error', async (pg) => { await pg.evaluate(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'nl'); BQ.app.select({ b: b.id }, { open: true }); BQ.app.S.sheet = 'full'; BQ.app.edit('test', () => { Object.assign(b.p, { in: 'F [N], perturbation', out: 'theta_moteur, omega', nl: "theta_moteur' = omega\nomega' = (F - frott)/m + inconnue\ntheta_moteur(0) = 0.25 [rad]\nfrott = c*omega" }); }); }); }, panelRoot],
  ['state equations: text', async (pg) => { await pg.evaluate(() => { BQ.app.S.ed.ssView = 'text'; BQ.panel.render(); }); }, panelRoot],
  ['state equations: text, an output that does not exist', async (pg) => { await pg.evaluate(() => { const b = BQ.app.selBlock(); BQ.app.edit('test', () => { b.p.out = 'theta_moteur, rien'; b.p.nl = b.p.nl.replace(' + inconnue', ''); }); }); }, panelRoot],
  ['state equations: empty, text', async (pg) => { await pg.evaluate(() => { const b = BQ.app.S.model.blocks.find((x) => x.type === 'ss' && x.p.mode === 'nl'); BQ.app.select({ b: b.id }, { open: true }); BQ.app.S.sheet = 'full'; BQ.app.edit('test', () => { b.p.nl = ''; }); }); }, panelRoot],
  ['state equations: empty, fields', async (pg) => { await pg.evaluate(() => { BQ.app.S.ed.ssView = 'form'; BQ.panel.render(); }); }, panelRoot],
  ['linear system: empty', async (pg) => { await pg.evaluate(() => { const b = BQ.app.selBlock(); BQ.app.edit('test', () => { b.p.mode = 'lin'; b.p.lin = ''; }); }); }, panelRoot],
  ['parameters: text, how a line is written', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { BQ.app.edit('test', (m) => { m.params = '\n' + m.params; }); BQ.app.S.ed.caret = 0; }); await tab(pg, 'params', { paramView: 'texte' }); }, panelRoot],
  ['notice: a new version is available', async (pg) => { await ex(pg, 0); await pg.evaluate(() => BQ.update.show('def5678')); await pg.waitForTimeout(300); }, 'body', async (pg) => pg.evaluate(() => BQ.update.hide())],
  ['menu of a tab', async (pg) => { await ex(pg, 0); await pg.evaluate(() => { const el = document.querySelector('#tabbar [data-ctab]'), r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 8, clientY: r.top + 8 })); }); }, '#menu'],
  // the window « Physical data » (js/physdata.js): its list, a card of each kind, lines to insert
  ['data: the list', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'msd').build()); A.S.tab = 'params'; A.refresh(); document.querySelector('[data-datos]').click(); }); }, '#mbox'],
  ['data: a solid', async (pg) => { await pg.evaluate(() => { if (document.getElementById('modal').hidden) BQ.physdata.open(); document.querySelector('[data-di=pse]').click(); document.getElementById('dc-lam').click(); }); await pg.waitForTimeout(80); }, '#mbox'],
  ['data: a fluid with two curves, mean value', async (pg) => { await pg.evaluate(() => { if (document.getElementById('modal').hidden) BQ.physdata.open(); document.querySelector('[data-di=gly]').click(); document.querySelector('[data-dm=avg]').click(); document.getElementById('dc-cp').click(); document.getElementById('dc-mu').click(); }); await pg.waitForTimeout(80); }, '#mbox'],
  ['data: ranges', async (pg) => { await pg.evaluate(() => { if (document.getElementById('modal').hidden) BQ.physdata.open(); document.querySelector('[data-di=h]').click(); document.querySelector('[data-dz="h:fg:1"]').click(); }); await pg.waitForTimeout(80); }, '#mbox'],
  ['data: roughness', async (pg) => { await pg.evaluate(() => { if (document.getElementById('modal').hidden) BQ.physdata.open(); document.querySelector('[data-di=rug]').click();  }); await pg.waitForTimeout(80); }, '#mbox'],
  ['data: minor losses', async (pg) => { await pg.evaluate(() => { if (document.getElementById('modal').hidden) BQ.physdata.open(); document.querySelector('[data-di=ks]').click(); document.getElementById('dc-b2').click(); }); await pg.waitForTimeout(80); }, '#mbox'],
  ['data: friction', async (pg) => { await pg.evaluate(() => { if (document.getElementById('modal').hidden) BQ.physdata.open(); document.querySelector('[data-di=mu]').click(); document.getElementById('dc-ahs').click(); }); await pg.waitForTimeout(80); }, '#mbox'],
  ['data: constants', async (pg) => { await pg.evaluate(() => { if (document.getElementById('modal').hidden) BQ.physdata.open(); document.querySelector('[data-di=cst]').click(); document.getElementById('dc-R').click(); }); await pg.waitForTimeout(80); }, '#mbox', async (pg) => pg.evaluate(() => { document.querySelector('[data-dclear]').click(); BQ.app.closeModal(); })],
  // the window « Equation tool » (js/eqtool.js): empty, values with a range, several solutions, faults
  ['equations: empty', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'msd').build()); A.S.tab = 'params'; A.refresh(); document.querySelector('[data-eqtool]').click(); }); }, '#mbox'],
  ['equations: an example, with sheets of the tab', async (pg) => { await pg.evaluate(() => { BQ.app.closeModal(); BQ.app.S.model.eq = { sheets: [{ text: 'h = 2 [m]' }, { text: 'x = 2', name: 'Hauteur de la cuve, vitesse de sortie et débit du circuit' }], at: 1 }; BQ.eqtool.open(); const s = document.getElementById('eqEx'); s.value = 'e6'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await pg.waitForTimeout(150); }, '#mbox'],
  ['equations: a long name, a sheet deleted, the parameters to load', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(BQ.examples.list().find((q) => q.id === 'msd').build()); A.S.model.eq = { sheets: [{ text: 'h = 2 [m]' }, { text: 'x = 2', name: 'Hauteur de la cuve, vitesse de sortie et débit du circuit' }], at: 1 }; BQ.eqtool.open(); const s = document.getElementById('eqEx'); s.value = 's0'; s.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('[data-edl]').click(); document.querySelector('[data-elo]').click(); document.querySelector('[data-ela]').click(); }); await pg.waitForTimeout(150); }, '#mbox'],
  ['equations: two solutions, a line put', async (pg) => { await pg.evaluate(() => { BQ.app.closeModal(); delete BQ.app.S.model.eq; BQ.eqtool.open(); document.querySelector('[data-eqx="7"]').click(); const s = document.getElementById('eqS0'); s.value = '50'; s.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-ea]').click(); document.querySelector('[data-ep]').click(); document.querySelector('.eqd').open = true; }); await pg.waitForTimeout(150); }, '#mbox'],
  ['equations: faults', async (pg) => { await pg.evaluate(() => { BQ.app.closeModal(); BQ.app.S.model.eq = { text: 'x = 3,5\ny = (2\na = 1 [m]\nb = 2 [s]\nc = a + b\nk*z + w = 3\nz < 2 [m]\nu > 3\nu < 1' }; BQ.eqtool.open(); }); await pg.waitForTimeout(150); }, '#mbox', async (pg) => pg.evaluate(() => { BQ.app.closeModal(); delete BQ.app.S.model.eq; })],
  // subsystems (js/subui.js): the other groups of the palette, a diagram with linked boxes, the inside of one, the windows, a newer version
  ['palette: the other groups', async (pg) => { await pg.evaluate(() => document.getElementById('palMoreBtn').click()); }, 'body', async (pg) => pg.evaluate(() => document.getElementById('palMoreBtn').click())],
  ['palette: my blocks', async (pg) => { await pg.evaluate(() => { BQ.app.S.family = 'sub'; BQ.app.renderPalette(); }); }, 'body'],
  ['palette: a group of the library', async (pg) => { await pg.evaluate(() => { delete BQ.library.ds46.away; BQ.app.S.family = 'lib:ds46:hidr'; BQ.app.renderPalette(); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.S.family = 'src'; BQ.app.renderPalette(); })],
  ['boxes: the diagram, one selected', async (pg) => { await boxes(pg); await pg.evaluate(() => BQ.app.select({ b: 'b2' }, { open: true })); }, 'body'],
  ['boxes: the panel, a value swept', async (pg) => { await boxes(pg); await pg.evaluate(() => { BQ.app.select({ b: 'b2' }, { open: true }); document.querySelector('#pbody [data-swbox]').click(); }); await pg.waitForTimeout(200); }, panelRoot],
  ['boxes: inside a linked one, its parameters', async (pg) => { await boxes(pg); await pg.evaluate(() => { BQ.app.enter('b2'); BQ.app.S.tab = 'params'; BQ.app.refresh(); }); await pg.waitForTimeout(150); }, 'body'],
  ['boxes: a port', async (pg) => { await boxes(pg); await pg.evaluate(() => { BQ.app.enter('b2'); BQ.app.select({ b: BQ.app.S.model.blocks.find((b) => b.type === 'inp').id }, { open: true }); }); await pg.waitForTimeout(150); }, panelRoot],
  ['boxes: an output, in its order', async (pg) => { await boxes(pg); await pg.evaluate(() => { BQ.app.enter('b2'); BQ.app.select({ b: BQ.app.S.model.blocks.find((b) => b.type === 'outp').id }, { open: true }); }); await pg.waitForTimeout(150); }, panelRoot],
  ['boxes: one switched off, a name on two lines', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.edit('x', () => { const b = A.block('b3'); b.off = true; b.name = 'Tanque de abajo'; b.nl = 'Tanque\nde abajo'; }, null, { hard: true }); A.select({ b: 'b3' }, { open: true }); BQ.editor.fit(); }); await pg.waitForTimeout(150); }, 'body'],
  ['copied, nothing selected: where to paste', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.select({ b: 'b3' }, { keepTab: true }); document.querySelector('#ctx [data-ctx="copy"]').click(); }); await pg.waitForTimeout(150); await pg.evaluate(() => { BQ.app.select(null); }); await pg.waitForTimeout(100); }, '#cv', async (pg) => pg.evaluate(() => { const x = document.querySelector('#ctx [data-ctx="nopaste"]'); if (x) x.click(); })],
  ['boxes: what was pasted from another diagram', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.select({ b: 'b3' }); A.S.pasted = { id: 'b3', d0: null, mine: false, from: 'Modelo de los dos tanques', conv: [['h0', 'h0', '1 m'], ['S', '2*S', '1 m²'], ['a', 'a', '5 cm²']] }; BQ.subui.frame(); }); }, 'body'],
  ['boxes: a newer version in the library', async (pg) => { await boxes(pg); await pg.evaluate(() => { const L = BQ.library.ds46.blocks, n = JSON.parse(JSON.stringify(L.tank)); window.__tank = L.tank; n.v = '99'; n.blocks.push(Object.assign({}, n.blocks[0], { id: 'zz', name: 'T', y: 300 })); L.tank = n; BQ.app.changed({ hard: true }); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.library.ds46.blocks.tank = window.__tank; })],
  ['boxes: the newer version stops the simulation', async (pg) => { await boxes(pg); await pg.evaluate(() => { const L = BQ.library.ds46.blocks, n = JSON.parse(JSON.stringify(L.tank)); window.__tank = L.tank; n.v = '99'; n.blocks.push(Object.assign({}, n.blocks[0], { id: 'zz', name: 'T', y: 300 })); L.tank = n; BQ.app.changed({ hard: true }); document.querySelector('#newVer [data-sub="upgo"]').click(); }); await pg.waitForTimeout(150); }, 'body', async (pg) => pg.evaluate(() => { BQ.library.ds46.blocks.tank = window.__tank; })],
  // the tree (js/tree.js): nothing selected, inside a linked box, a name being written, a block without a name
  ['tree: nothing selected, a box open', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.S.sheet = 'half'; A.S.tab = 'tree'; A.refresh(); document.querySelector('[data-trt="b2"]').click(); }); await pg.waitForTimeout(150); }, 'body'],
  ['tree: a name being written in a linked box', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.S.sheet = 'half'; A.S.tab = 'tree'; A.refresh(); document.querySelector('[data-trt="b2"]').click(); document.querySelector('#pbody [data-trp^="b2/"]').click(); document.querySelector('[data-tract="rename"]').click(); }); await pg.waitForTimeout(200); }, 'body'],
  ['tree: a block with two output signals, one selected', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; let id; A.edit('x', () => { const b = A.addBlock('ss', {}, 600, 300); id = b.id; Object.assign(b.p, { mode: 'nl', in: '', out: 'x, v', nl: "x' = v\nv' = -x\nx(0) = 1\nv(0) = 0" }); }, null, { hard: true }); BQ.editor.fit(); A.S.sheet = 'half'; A.S.tab = 'tree'; A.refresh(); document.querySelector('[data-trp="' + id + ':1"]').click(); }); await pg.waitForTimeout(200); }, 'body'],
  ['tree: a block without a name, whole sheet', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.go([]); A.edit('x', () => { const b = A.addBlock('stop', {}, 600, 300); A.S.sel = [{ b: b.id }]; }, null, { hard: true }); A.S.sheet = 'full'; A.refresh(); }); await pg.waitForTimeout(150); }, 'body', async (pg) => pg.evaluate(() => { const S = BQ.app.S; S.sheet = 'half'; S.tab = 'bloc'; BQ.app.refresh(); })],
  ['window: make a box', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.S.sel = A.S.model.blocks.map((b) => ({ b: b.id })); A.refresh(); document.querySelector('[data-sub="group"]').click(); }); }, '#mbox'],
  ['window: open a box out', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.select({ b: 'b2' }); document.querySelector('[data-sub="expand"]').click(); }); }, '#mbox'],
  ['window: keep a block', async (pg) => { await boxes(pg); await pg.evaluate(() => { const A = BQ.app; A.enter('b2'); A.edit('x', (m) => { m.blocks[0].y += 10; }); A.go([]); A.select({ b: 'b2' }, { open: true }); document.querySelector('#pbody [data-sub="tolib"]').click(); }); await pg.waitForTimeout(120); }, '#mbox'],
  ['window: a block arrived, then my blocks', async (pg) => { await boxes(pg); await pg.evaluate(() => { const X = BQ.sub; BQ.app.arrive(X.parcel({ abc1: Object.assign(X.pack(BQ.app.S.root, BQ.app.S.root.blocks[1].def), { v: '5', author: 'Ana' }) })); }); await pg.waitForTimeout(120); }, '#mbox'],
  ['window: my blocks and the libraries', async (pg) => { await pg.evaluate(() => { const X = BQ.sub; BQ.app.closeModal(); X.mine.abc1 = Object.assign(X.pack(BQ.app.S.root, BQ.app.S.root.blocks[1].def), { v: '5', author: 'Ana' }); document.getElementById('palMoreBtn').click(); document.querySelector('[data-sub="manage"]').click(); }); await pg.waitForTimeout(120); }, '#mbox', async (pg) => pg.evaluate(() => { delete BQ.sub.mine.abc1; BQ.app.closeModal(); BQ.app.load(BQ.examples.list().find((q) => q.id === 'msd').build()); })],
  ['window: examples', async (pg) => { await pg.evaluate(() => BQ.app.action('examples')); }, '#mbox'],
  ['window: share', async (pg) => { await pg.evaluate(() => BQ.app.action('share')); await pg.waitForTimeout(400); }, '#mbox'],
  ['style: Laplace', async (pg) => { await pg.evaluate(() => { BQ.app.action('style:laplace'); }); }, 'body'],
  ['style: DIN', async (pg) => { await pg.evaluate(() => { BQ.app.action('style:din'); }); }, 'body', async (pg) => pg.evaluate(() => BQ.app.action('style:temporel'))],
  ['sheet: small', async (pg) => { await pg.evaluate(() => { BQ.app.S.sheet = 'min'; BQ.app.refresh(); }); }, 'body'],
  ['sheet: full', async (pg) => { await pg.evaluate(() => { BQ.app.S.sheet = 'full'; BQ.app.S.tab = 'params'; BQ.app.refresh(); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.S.sheet = 'half'; BQ.app.refresh(); })],
  ['sheet: full, the plots', async (pg) => { await pg.evaluate(() => { BQ.app.S.sheet = 'full'; BQ.app.S.tab = 'plots'; BQ.app.refresh(); }); }, 'body', async (pg) => pg.evaluate(() => { BQ.app.S.sheet = 'half'; BQ.app.refresh(); })],
  ['dark theme', async (pg) => { await ex(pg, 4); await pg.evaluate(() => { document.documentElement.classList.remove('light'); document.documentElement.classList.add('dark'); BQ.app.refresh(); }); }, 'body', async (pg) => pg.evaluate(() => { document.documentElement.classList.remove('dark'); document.documentElement.classList.add('light'); BQ.app.refresh(); })],
  // the special sources (js/envwin.js): the window of one, with every setting, and the word about a short simulation
  ['window: a weather source (PV, a week)', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(A.blank()); const b = A.addBlock('env', { q: 'pv' }, 80, 80); A.S.model.sim.tEnd = '604800'; A.S.sel = [{ b: b.id }]; A.S.ed.envMore = false; A.changed({ hard: true }); BQ.envwin.open(b.id); }); await pg.waitForTimeout(200); }, '#mbox'],
  ['window: a weather source, every setting (demand, a month)', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(A.blank()); const b = A.addBlock('env', { q: 'demand', hol: true }, 80, 80); A.S.model.sim.tEnd = '2592000'; A.S.sel = [{ b: b.id }]; A.S.ed.envMore = true; A.changed({ hard: true }); BQ.envwin.open(b.id); }); await pg.waitForTimeout(200); }, '#mbox'],
  ['window: a weather source, a simulation too short and a value that is wrong (wind turbine)', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(A.blank()); const b = A.addBlock('env', { q: 'pwind', unit: 'MW', mean: '-3', rated: 'undefined_name' }, 80, 80); A.S.sel = [{ b: b.id }]; A.S.ed.envMore = true; A.changed({ hard: true }); BQ.envwin.open(b.id); }); await pg.waitForTimeout(200); }, '#mbox', async (pg) => pg.evaluate(() => { BQ.app.S.ed.envMore = false; })],
  ['a function by cases, all of it', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(Object.assign(A.blank(), { params: 'h_max = 1.2 [m]\nk = 2' })); const s = A.addBlock('src', { kind: 'rampe' }, 40, 80), b = A.addBlock('ifelse', { pre: 'Re = 1000*u\nr = sqrt(u - 5)', m: '3', c1: 'Re < 2300', y1: '64/Re', c2: 'u > 9 && t > 2', y2: 'r', c3: 'u > 5', y3: '1', els: 'k' }, 200, 80); A.S.model.wires.push({ id: 'wl', from: [s.id, 0], to: [b.id, 0] }); A.S.lay.player = true; A.changed({ hard: true }); A.S.t = 1; A.select({ b: b.id }, { open: true }); A.refresh(); }); await pg.waitForTimeout(200); }, panelRoot, (pg) => pg.evaluate(() => { BQ.app.S.lay.player = false; BQ.app.refresh(); })],
  ['a function by cases, badly written', async (pg) => { await pg.evaluate(() => { const A = BQ.app; A.load(Object.assign(A.blank(), { params: 'h_max = 1.2 [m]\nk = 2' })); const s = A.addBlock('src', { kind: 'rampe' }, 40, 80), b = A.addBlock('ifelse', { pre: 'a = b\nb = u\nu = 3', m: '3', c1: 'u = 3', y1: 'something', c2: '', y2: '', c3: 'a > ', y3: '1', els: '' }, 200, 80); A.S.model.wires.push({ id: 'wl', from: [s.id, 0], to: [b.id, 0] }); A.S.lay.player = true; A.changed({ hard: true }); A.S.t = 1; A.select({ b: b.id }, { open: true }); A.refresh(); }); await pg.waitForTimeout(200); }, panelRoot, (pg) => pg.evaluate(() => { BQ.app.S.lay.player = false; BQ.app.refresh(); })],
];
/* the editor of every block of the palette */
const NBLOCKS = 48;
for (let i = 0; i < NBLOCKS; i++) SCREENS.push(['block editor ' + i, async (pg) => {
  if (i === 0 || !pg._ids) pg._ids = await allBlocks(pg);
  if (pg._ids.length !== NBLOCKS) throw new Error('the palette has ' + pg._ids.length + ' blocks: update NBLOCKS');
  await sel(pg, pg._ids[i]);
}, panelRoot]);

/* The screens that go on from the one before them in the list. A run that starts at one of them (--split) first opens
 * those it needs, without looking at them: a run can start anywhere, and « --split 999 » (each screen alone in its own
 * page) shows any screen that leans on another without being named here. */
const GOES_ON = new Set(['long simulation: running', 'window: my blocks and the libraries', 'a Text block: its form in another language', 'state equations: fields, a computation, a long name and an error',
  'state equations: text', 'state equations: text, an output that does not exist', 'state equations: empty, text', 'state equations: empty, fields', 'linear system: empty']);
for (const n of GOES_ON) if (!SCREENS.some((q) => q[0] === n)) throw new Error('GOES_ON names a screen that does not exist: ' + n);

(async () => {
  const args = process.argv.slice(2);
  const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
  const site = args.find(a => /^https?:/.test(a));
  const jobs = args.includes('--jobs') ? +args[args.indexOf('--jobs') + 1] || 1 : 4;
  // --split n: the screens of a size and a language are looked at in n runs side by side, each with its own page
  // (a run can start anywhere in the list: see GOES_ON)
  const split = args.includes('--split') ? Math.max(1, Math.min(SCREENS.length, Math.round(+args[args.indexOf('--split') + 1]) || 1)) : 1;
  const pick = args.filter((a, i) => !a.startsWith('--') && !['--shots', '--jobs', '--split'].includes(args[i - 1]) && a !== site);
  const sizes = Object.keys(SIZES).filter(k => !pick.some(p => SIZES[p]) || pick.includes(k));
  const langs = LANGS.filter(l => !pick.some(p => LANGS.includes(p)) || pick.includes(l));
  if (shots) fs.mkdirSync(shots, { recursive: true });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const URL = site || 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  let faults = 0, looked = 0;
  async function combo(sz, lang, k) {
    const S = SIZES[sz], log = [];
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, hasTouch: S.phone, isMobile: S.phone, deviceScaleFactor: 1, serviceWorkers: 'block' });
    const pg = await ctx.newPage();
    const errors = [];
    pg.on('pageerror', (e) => errors.push(e.message));
    await pg.route(/gc\.zgo\.at|goatcounter/, (r) => r.abort());
    await pg.addInitScript(() => { window.BQ_SIM = { sync: Infinity }; try { localStorage.setItem('bq.theme', 'light'); } catch (e) { /* */ } });
    await pg.goto(URL + '?lang=' + lang); await pg.waitForFunction(() => window.BQ && BQ.app && BQ.app.S && BQ.app.S.model); await pg.waitForTimeout(500);
    // (no animation, no transition: a screen is looked at as it ends up, not half-way through its entrance)
    await pg.addStyleTag({ content: '*, *::before, *::after{animation-duration:0s !important; animation-delay:0s !important; transition-duration:0s !important; transition-delay:0s !important}' });
    const from = Math.round(SCREENS.length * k / split);
    if (from > 0) await pg.evaluate(() => BQ.demo.invite(false));       // (the offer of the first visit: the first screen looks at it, and puts it away)
    let j = from; while (j > 0 && GOES_ON.has(SCREENS[j][0])) j--;
    for (; j < from; j++) { await SCREENS[j][1](pg); await pg.waitForTimeout(260); if (SCREENS[j][3]) await SCREENS[j][3](pg); await closeAll(pg); await pg.waitForTimeout(60); }
    for (const [name, open, root, close] of SCREENS.slice(Math.round(SCREENS.length * k / split), Math.round(SCREENS.length * (k + 1) / split))) {
      let found;
      try {
        await open(pg);
        await pg.waitForTimeout(260);
        found = await pg.evaluate(audit, root);
        // (what is still settling on a busy machine is not a fault: one that is there a moment later is)
        if (found.length) { await pg.waitForTimeout(700); found = await pg.evaluate(audit, root); }
        const miss = await pg.evaluate(() => { const m = [...BQ.missing]; BQ.missing.clear(); return m; });
        for (const k of miss) found.push({ kind: 'missing', where: 'i18n', text: k });
      } catch (e) { found = [{ kind: 'error', where: name, text: e.message.split('\n')[0] }]; }
      for (const m of errors.splice(0)) found.push({ kind: 'error', where: 'page', text: m });
      looked++;
      if (found.length) {
        faults += found.length;
        log.push(`\n${sz} ${S.width}×${S.height} · ${lang} · ${name}`);
        for (const f of found) log.push(`  ${f.kind.padEnd(9)} ${f.text}\n            ${f.where}`);
        if (shots) await pg.screenshot({ path: path.join(shots, `${sz}-${lang}-${name.replace(/[^\w]+/g, '_')}.png`) });
      }
      try { if (close) await close(pg); await closeAll(pg); await pg.waitForTimeout(60); } catch (e) { /* the next screen says so */ }
    }
    await ctx.close();
    if (log.length) console.log(log.join('\n'));
  }
  const todo = [];
  for (const sz of sizes) for (const lang of langs) for (let k = 0; k < split; k++) todo.push([sz, lang, k]);
  const worker = async () => { for (let c = todo.shift(); c; c = todo.shift()) await combo(c[0], c[1], c[2]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, todo.length)) }, worker));
  await browser.close();
  server.close();
  console.log(`\n${looked} screens looked at (${sizes.join(', ')} × ${langs.join(', ')}): ` + (faults ? faults + ' fault(s)' : 'no fault'));
  process.exit(faults ? 1 : 0);
})();
