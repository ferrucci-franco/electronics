/* Layout check: the screens of the app, opened in a real browser at the sizes of a phone, a tablet and a
 * desktop, in the three languages, and looked at for the faults a person sees at once:
 *
 *   squeezed   a text with one word on each line (its box has no width left: a column that collapsed)
 *   overlap    a control (button, checkbox, select…) drawn over a text, or over another control
 *   offscreen  a text or a control that sticks out of the screen sideways and cannot be scrolled to
 *   tight      a button or a field stuck to the text above or below it (less than 5 px)
 *   clipped    a text cut by its box (no ellipsis, no scrolling)
 *   hscroll    the page itself scrolls sideways
 *   cross      the cross (or the +) of a button off its middle, or typed as a letter, whose place depends on the font
 *   error      an exception in the page
 *
 * To run (Playwright with Chromium must be installed: npm i playwright && npx playwright install chromium):
 *
 *     node tests/layout.check.js              every size, every language
 *     node tests/layout.check.js phone es     only the sizes and languages named (phone, se, land, tablet, desk; en, fr, es)
 *     node tests/layout.check.js --shots DIR  a screenshot of every screen with a fault, in DIR
 *     node tests/layout.check.js https://…    the published site instead of the files here
 *     node tests/layout.check.js --jobs 1     one size and language at a time (4 at a time otherwise)
 *     node tests/layout.check.js desk --split 3 --jobs 9   the screens of each language cut in 3 runs, 9 pages at a
 *                                             time (a page mostly waits for a screen to settle: more of them than
 *                                             processors is fine)
 *     node tests/layout.check.js --only AI    only the screens whose name holds these letters (while working on one)
 *
 * It ends with status 1 when a fault is found. Run it before publishing any change to the interface (HTML,
 * CSS, a new control, a new text or translation). A new dialog, menu or panel gets a line in SCREENS below. */
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright');

/* the app is served over HTTP, as on the site, by a small server that lives as long as the check */
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]), shared = rel.startsWith('/bloquitos/'), base = shared ? path.resolve(ROOT, '../bloquitos') : ROOT,   // (the fonts, the formula keyboard and the dictionaries are read from Bloquitos)
    file = shared ? path.join(ROOT, '..', rel) : path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
  if (!file.startsWith(base)) { res.writeHead(403); res.end(); return; }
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
    // the cross of a button: drawn (DCS.X), its middle on the middle of the button
    if (/^[✕✖×+＋−]$/.test((e.textContent || '').trim()) && !e.closest('.kp-keys')) add('cross', e, 'typed as a letter: ' + e.textContent.trim());
    const xg = e.querySelector('svg.xg, svg.i-x');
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
      if (loose(widget(k.e, o.e)) || !onTop(k.e, o.e, k.r, o.r)) continue;
      add('overlap', k.e, (k.e.textContent || k.e.type || '').trim().slice(0, 20) + ' over ' + (o.e.textContent || o.e.type || '').trim().slice(0, 20));
    }
  }
  // in a window, a menu or the panel: a button or a field stuck to the text above or below it (not its own label)
  for (const k of ctrls) {
    const s = css(k.e), boxed = /^(BUTTON|SELECT|TEXTAREA|INPUT)$/.test(k.e.tagName) && !/^(checkbox|radio|range)$/.test(k.e.type || '') && (parseFloat(s.borderTopWidth) > 0 && !/, 0\)|transparent/.test(s.borderTopColor));
    if (!boxed || !k.e.closest('.modal, #mbox, .menu, #side')) continue;
    for (const tx of texts) {
      if (k.e.contains(tx.e) || tx.e.closest('button, select, a') || (tx.e.closest('label') && tx.e.closest('label').contains(k.e)) || Math.min(k.r.right, tx.r.right) - Math.max(k.r.left, tx.r.left) < 8) continue;
      const gap = Math.max(k.r.top - tx.r.bottom, tx.r.top - k.r.bottom);
      if (gap < 0 || gap >= 5 || loose(widget(k.e, tx.e))) continue;
      { let x = tx.e; while (x && !x.contains(k.e) && x.scrollHeight <= x.clientHeight + 1) x = x.parentElement; if (x && !x.contains(k.e)) continue; }   // (what scrolls beside it)
      add('tight', k.e, gap.toFixed(1) + ' px between «' + tx.str.slice(0, 34) + '» and ' + (k.e.textContent || k.e.type || '').trim().slice(0, 16));
    }
  }
  // (a screen with nothing to read was not opened: the check must not pass for having looked at nothing)
  if (!texts.length && !ctrls.length) add('missing', root, 'nothing is shown in ' + rootSel);
  if (rootSel === 'body' && document.documentElement.scrollWidth > VW + 2) {
    // (and what sticks out, so that the report says where to look)
    const out = Array.from(document.querySelectorAll('body *')).filter((e) => { const b = e.getBoundingClientRect(); if (!(b.width > 0 && b.height > 0 && b.right > VW + 2) || getComputedStyle(e).position === 'fixed') return false;
        for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible' || getComputedStyle(p).position === 'fixed') return false;
        return true; })
      .slice(0, 4).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal != null ? e.className.baseVal : e.className).trim().split(/\s+/).slice(0, 2).join('.') + ' → ' + Math.round(e.getBoundingClientRect().right));
    add('hscroll', document.documentElement, 'page ' + document.documentElement.scrollWidth + ' px wide, screen ' + VW + (out.length ? ' (' + out.join(', ') + ')' : ''));
  }
  return out;
}

/* ---- the circuits the screens are opened on ---- */
const W = [[[0, 3], [0, 2], [2, 2]], [[14, 2], [16, 2], [16, 3]], [[0, 7], [0, 9], [16, 9], [16, 7]], [[6, 2], [10, 2]]];
const RLC = { c: [['vsource', 'V1', 0, 5, 1, { V: 5, wave: 'square', lo: 0, duty: 50, f: 6.56 }], ['resistor', 'R1', 4, 2, 0, { R: 204 }],
  ['inductor', 'L1', 12, 2, 0, { L: 1.52 }], ['capacitor', 'C1', 16, 5, 1, { C: 8.11e-6 }], ['ground', '', 8, 9, 0]], w: W };
/** A curve against a value (DC sweep): RC on a logarithmic axis with a family (alone), or the input and the output together. */
const sweepOf = async (pg, alone) => {
  await example(pg, 'bjtclip');
  if (alone) await pg.evaluate(() => { const a = DCS.app, c = a.circuit, id = (n) => c.comps.find((q) => q.name === n).id, w = c.sweep; delete w.t; w.x = { id: id('RC'), key: 'R', from: 100, to: 10000, log: true }; w.f = { id: id('VBB'), key: 'V', vals: [2, 3.5, 5] }; a.circuitChanged(); });
  await pg.waitForTimeout(500);
};
const scope = (ys) => Object.assign({}, RLC, { sw: { y: ys, t: 1 } });
const load = (pg, c) => pg.evaluate((c) => { const a = DCS.app; a.loadCircuit(DCS.examples.make(c), { fit: true }); a.ui.syncControls(); }, c);
const example = (pg, k) => pg.evaluate((k) => { const a = DCS.app; a.loadCircuit(DCS.examples.get(k), { fit: true }); a.ui.syncControls(); }, k);
const select = (pg, name) => pg.evaluate((name) => { const a = DCS.app, c = a.circuit.comps.find(x => x.name === name); if (!c) throw new Error('no component ' + name); a.select([c.id]); }, name);
const click = (pg, sel) => pg.evaluate((sel) => document.querySelector(sel).click(), sel);
const closeAll = (pg) => pg.evaluate(() => { const a = DCS.app; if (window.BQ) BQ.app.closeModal(); if (a.modalOpen()) a.closeModal(); document.querySelectorAll('.dlg-backdrop').forEach(d => d.remove()); document.querySelectorAll('.menu').forEach(m => { m.hidden = true; }); a.ui.menu.close(); a.ui.hideQuick && a.ui.hideQuick(); const w = document.querySelector('.swmon.max'); if (w) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });

/* The AI window (js/ai.js) copies and reads the clipboard: a clipboard of the test's own (window._clip; no: one that
 * refuses to be read, as a browser that was not given the permission). */
const aiClip = (pg, no) => pg.evaluate((no) => {
  window._clip = ''; window._clipNo = !!no;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window._clip = String(t); return Promise.resolve(); }, readText: () => (window._clipNo ? Promise.reject(new Error('not allowed')) : Promise.resolve(window._clip)) } });
}, no);
// (the tabs an answer opened are closed again: the screens that follow start from one tab)
const aiTabs = (pg) => pg.evaluate(async () => { const a = DCS.app; if (a.modalOpen()) a.closeModal(); while (a.tabs.length > 1) { a.switchTab(a.tabs.length - 1); a.loadCircuit({ comps: [], wires: [] }); await a.closeTab(a.tabIdx); } });
// (what is written for the report of the circuit shown; each screen starts by itself: --split cuts the list anywhere)
const notes = (pg) => pg.evaluate(() => { const m = BQ.app.S.model; m.paper = Object.assign(BQ.paper.blank(), { head: true, title: 'Work 1', names: 'A, B', ans: true, html: '<h2>Part one</h2><p>Text <span class="pp-eq" data-tex="V_{C}=\\frac{Q}{C}"></span></p><div class="pp-bx" data-c="ve"><p>In a box</p></div><p><br></p>' }); DCS.app.saveTabs(); });
/* two answers of an assistant, written by nodes as the guide says: one with nothing wrong, one with four things
 * to say (a value that is no number, a type that does not exist, a value it has not, two terminals alone on a
 * node whose name is misspelt) */
const AI_OK = { app: 'circuit-simulator', version: 1, kind: 'analog', title: 'Inverting amplifier', parts: [
  { type: 'vsource', name: 'Vin', V: 1, pins: { '+': 'in', '-': 'GND' } }, { type: 'resistor', name: 'R1', R: 1000, pins: { 1: 'in', 2: 'inv' } },
  { type: 'resistor', name: 'Rf', R: 10000, pins: { 1: 'inv', 2: 'out' } }, { type: 'opamp', name: 'U1', pins: { '+': 'GND', '-': 'inv', out: 'out' } },
  { type: 'resistor', name: 'RL', R: 2000, pins: { 1: 'out', 2: 'GND' } }], tags: ['out'] };
const AI_BAD = { app: 'circuit-simulator', version: 1, parts: [
  { type: 'vsource', name: 'V1', V: 5, pins: { '+': 'in', '-': 'GND' } }, { type: 'resistor', name: 'R1', R: 'abc', pins: { 1: 'in', 2: 'outt' } },
  { type: 'capacitator', name: 'C1', pins: { 1: 'out', 2: 'GND' } }, { type: 'led', name: 'D1', colour: 'red', pins: { A: 'out', K: 'GND' } }] };

/* ---- the screens: [name, how to open it, what to look at] ---- */
const SCREENS = [
  ['main, empty circuit', async () => {}, 'body'],
  // (one tab with a short name: on one line, whole)
  ['one tab, a short name', async (pg) => {
    await pg.evaluate(() => DCS.app.renameTab(DCS.app.tabIdx, 'Circuit 1'));
    const bad = await pg.evaluate(() => { const e = document.querySelector('#tabbar .ctab.on .ctab-name'), r = e.getBoundingClientRect(); return e.checkVisibility() && (r.height > 26 || e.scrollWidth > e.clientWidth + 1) ? Math.round(r.width) + ' × ' + Math.round(r.height) : ''; });
    if (bad) throw new Error('the name of the only tab is squeezed: ' + bad);
  }, 'body'],
  ['main, RLC running', async (pg) => { await load(pg, RLC); }, 'body'],
  /* The ☰ menu (js/menu.js), the one of Bloquitos: everything in it, the quiz, the guide, the shortcuts and the settings
   * included; on a phone held upright a sheet from the bottom, with tiles; elsewhere a list under its button. */
  ['menu', async (pg) => {
    await click(pg, '#menuBtn');
    await pg.waitForTimeout(300);
    const bad = await pg.evaluate(() => {
      const ui = DCS.app.ui, m = document.getElementById('mainMenu'), r = m.getBoundingClientRect(), shown = (e) => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
      const want = window.matchMedia('(max-width:899px) and (orientation:portrait), (max-width:560px)').matches;
      if (m.hidden) return 'the menu does not open';
      if (m.classList.contains('msheet') !== want) return 'the sheet is for a phone held upright';
      const lines = [...m.querySelectorAll('[data-act]')].filter(shown), acts = lines.map((b) => b.dataset.act);
      for (const k of ['examples', 'quiz', 'tour', 'eqtool', 'open', 'save', 'rename', 'qr', 'scan', 'link', 'png', 'sym:us', 'sym:iec', 'tg:showNames', 'settings']) if (!acts.includes(k)) return 'no line « ' + k + ' »';
      if (document.querySelector('.app-header [data-act=quiz], #quizBtn, #settingsBtn, #helpBtn')) return 'the quiz, the settings and the help are in the menu, not in the header';
      for (const b of lines.filter((b) => b.classList.contains('mit'))) {
        const sv = b.querySelector('.mi'), sp = b.querySelector('.ml');
        if (!sv || !sp || !sp.textContent.trim()) return 'a line without icon or without words: ' + b.dataset.act;
        if (sp.scrollWidth > sp.clientWidth + 1) return 'words cut: ' + b.dataset.act;
      }
      if (new Set(lines.map((b) => b.querySelector('.mi') && getComputedStyle(b.querySelector('.mi')).color)).size < 4) return 'the icons are not coloured by family';
      const back = shown(document.getElementById('menuBack'));
      if (!want) return back ? 'the page is dimmed behind a list' : r.left < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 ? 'the list is out of the screen' : '';
      if (!back) return 'the page behind the sheet is not dimmed';
      if (Math.abs(r.left) > 0.5 || Math.abs(r.right - innerWidth) > 0.5 || Math.abs(r.bottom - innerHeight) > 1 || r.top < 20) return 'the sheet is not set on the bottom edge, over the whole width: ' + JSON.stringify([r.left, r.right, r.top, r.bottom]);
      const tiles = [...m.querySelectorAll('.mtiles:not(.two) .mtile')];
      if (new Set(tiles.map((b) => Math.round(b.getBoundingClientRect().left))).size !== 3 || tiles.length % 3) return 'the tiles are not three to a row: ' + tiles.length;
      const press = [...m.querySelectorAll('button')].filter(shown).filter((b) => { const q = b.getBoundingClientRect(); return q.width < 40 || q.height < 40; });
      if (press.length) return 'too small for a finger: ' + press.map((b) => b.dataset.act || b.dataset.lang).join(', ');
      return '';
    });
    if (bad) throw new Error(bad);
  }, 'body', async (pg) => { await pg.evaluate(() => DCS.app.ui.menu.close()); }],
  ['menu in use', async (pg) => {
    const open = () => pg.evaluate(() => DCS.app.ui.menu.isOpen()), sheet = await pg.evaluate(() => DCS.app.ui.menu.isSheet());
    const tap = async (sel) => { await click(pg, sel); await pg.waitForTimeout(150); };
    const state = () => pg.evaluate(() => JSON.stringify([DCS.app.circuit.comps.length, DCS.app.circuit.wires.length, [...DCS.app.sel], DCS.app.tabs.length]));
    const before = await state();
    await tap('#menuBtn');
    // (what only changes a setting leaves the menu open)
    const names = () => pg.evaluate(() => DCS.app.settings.showNames), n0 = await names();
    await tap('#mainMenu [data-act="tg:showNames"]');
    if (!await open() || await names() === n0 || await pg.evaluate(() => document.querySelector('#mainMenu [data-act="tg:showNames"]').classList.contains('tgon')) === !!n0) throw new Error('the switch of the names does not follow');
    await tap('#mainMenu [data-act="tg:showNames"]');
    if (sheet) {
      const lang = await pg.evaluate(() => document.documentElement.lang);
      await tap('#mainMenu [data-lang=' + (lang === 'fr' ? 'es' : 'fr') + ']');
      if (!await open() || await pg.evaluate(() => document.documentElement.lang) === lang) throw new Error('the language changes with the sheet left open');
      if (!await pg.evaluate(() => /^(Exemples|Ejemplos)$/.test(document.querySelector('#mainMenu [data-act=examples] .ml').textContent.trim()))) throw new Error('the tiles are not rewritten in the language chosen');
      await tap('#mainMenu [data-lang=' + lang + ']');
      const theme = () => pg.evaluate(() => DCS.app.ui.themeOf()), was = await theme();
      await tap('#mainMenu [data-act=theme]');
      if (!await open() || await theme() === was) throw new Error('the theme changes with the sheet left open');
      for (let i = 0; i < 3; i++) await tap('#mainMenu [data-act=theme]');
      await tap('#mainMenu [data-act=closemenu]');
      if (await open()) throw new Error('the cross does not close the sheet');
      await tap('#menuBtn');
      // (a tap beside the sheet: press, release and click on the dimmed page, as a finger does)
      await pg.evaluate(() => { const b = document.getElementById('menuBack'), o = { bubbles: true, cancelable: true, clientX: 60, clientY: 40, pointerId: 7, pointerType: 'touch', isPrimary: true }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); b.dispatchEvent(new MouseEvent('click', o)); });
      await pg.waitForTimeout(150);
      if (await open()) throw new Error('a tap beside the sheet does not close it');
      if (await state() !== before) throw new Error('a tap beside the sheet changed the circuit: ' + before + ' → ' + await state());
      await tap('#menuBtn');
      // (pulled down by its head)
      const moved = await pg.evaluate(() => { const h = document.querySelector('#mainMenu .mshead'), m = document.getElementById('mainMenu'), r = m.getBoundingClientRect(), o = (y) => ({ bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: y, pointerId: 7, pointerType: 'touch', isPrimary: true });
        h.dispatchEvent(new PointerEvent('pointerdown', o(r.top + 16))); for (let k = 1; k <= 6; k++) h.dispatchEvent(new PointerEvent('pointermove', o(r.top + 16 + 20 * k)));
        const top = m.getBoundingClientRect().top - r.top; h.dispatchEvent(new PointerEvent('pointerup', o(r.top + 136))); return top; });
      await pg.waitForTimeout(150);
      if (moved < 100 || await open()) throw new Error('pulled down by its head, the sheet does not follow the finger and close: ' + moved);
    } else {
      await pg.keyboard.press('Escape');
      if (await open()) throw new Error('Esc does not close the menu');
    }
    for (const k of ['qr', 'examples', 'quiz', 'keys', 'settings']) {
      if (k === 'keys' && !await pg.evaluate(() => { DCS.app.ui.menu.open(); const q = !!document.querySelector('#mainMenu [data-act=keys]'); DCS.app.ui.menu.close(); return q; })) continue;
      await tap('#menuBtn'); await tap('#mainMenu [data-act=' + k + ']'); await pg.waitForFunction(() => DCS.app.modalOpen(), null, { timeout: 6000 }).catch(() => {}); await pg.waitForTimeout(150);   // (the QR code loads its script first)
      if (await open() || !await pg.evaluate(() => DCS.app.modalOpen())) throw new Error('« ' + k + ' » in the menu does not open its window and close the menu');
      await pg.evaluate(() => DCS.app.closeModal());
    }
  }, 'body'],
  // (the strip of components shows how much of it is out of sight, with a bar one can see and drag)
  ['scrollbar of the components', async (pg) => {
    const bad = await pg.evaluate(async () => { const p = document.getElementById('palette'), b = document.getElementById('palBar'), th = document.getElementById('palThumb'); DCS.app.ui.syncPalFade();
      if (getComputedStyle(p).flexDirection !== 'row' || p.scrollWidth <= p.clientWidth + 1) return b.hidden ? '' : 'a bar with nothing to scroll';
      if (b.hidden || th.getBoundingClientRect().height < 6) return 'no bar, or a hairline';
      const r = th.getBoundingClientRect(), o = (x) => ({ bubbles: true, clientX: x, clientY: r.top + 2, pointerId: 5 });
      th.dispatchEvent(new PointerEvent('pointerdown', o(r.left + 5))); b.dispatchEvent(new PointerEvent('pointermove', o(r.left + 3000))); b.dispatchEvent(new PointerEvent('pointerup', o(r.left + 3000)));
      const end = p.scrollLeft; p.scrollLeft = 0; return end > p.scrollWidth - p.clientWidth - 3 ? '' : 'the bar does not bring the last component into view: ' + end; });
    if (bad) throw new Error(bad);
  }, '#palWrap'],
  ['keyboard shortcuts', async (pg) => {
    await pg.evaluate(() => document.activeElement && document.activeElement.blur());
    await pg.keyboard.press('?'); await pg.waitForTimeout(150);
    const bad = await pg.evaluate(() => { const b = document.querySelector('#modal.open .keysbox'); if (!b) return '« ? » does not open the list of the shortcuts';
      const n = b.querySelectorAll('.kcomp li').length, w = Object.keys(DCS.Editor.SHORTCUTS).length; if (!DCS.app.digital() && n !== w + 2) return n + ' lines of components, ' + (w + 2) + ' expected (a line for each letter, T T and M M)';
      // (in each list the texts start one under the other, and the keys of a line are on one line)
      for (const u of b.querySelectorAll('ul.keys')) { const x = new Set([...u.children].map((l) => Math.round(l.lastElementChild.getBoundingClientRect().left - l.getBoundingClientRect().left))); if (x.size > 1) return 'the texts are not aligned: ' + [...x]; }
      for (const q of b.querySelectorAll('.kk')) if (new Set([...q.querySelectorAll('kbd')].map((e) => Math.round(e.getBoundingClientRect().top))).size > 1) return 'keys on two lines: ' + q.textContent;
      return ''; });
    if (bad) throw new Error(bad);
  }, '#modal'],
  // (the space bar: a press shows the whole circuit)
  ['space bar', async (pg) => {
    await example(pg, 'divider'); await pg.waitForTimeout(150);
    await pg.evaluate(() => { document.activeElement && document.activeElement.blur(); DCS.app.zoomAt(2.5, 40, 40); }); 
    if (await pg.evaluate(() => DCS.app.isFitted())) throw new Error('zoomed, the circuit is still said to be fitted');
    await pg.keyboard.press(' '); await pg.waitForTimeout(150);
    if (!await pg.evaluate(() => DCS.app.isFitted())) throw new Error('the space bar does not show the whole circuit');
  }, 'body'],
  /* The menu of a tab: right click, or half a second with the finger (no « contextmenu » on an iPhone) */
  ['menu of a tab', async (pg) => {
    await example(pg, 'divider');
    await pg.evaluate(() => { DCS.app.dupTab(0); DCS.app.dupTab(0); });
    const n = () => pg.evaluate(() => DCS.app.tabs.length);
    if (await n() !== 3) throw new Error('duplicated twice: ' + await n() + ' tabs');
    const list = await pg.evaluate(() => !document.querySelector('#tabbar').checkVisibility());
    if (list) await click(pg, '#tabList');
    const box = list ? '#tabMenu [data-ctab="2"]' : '#tabbar [data-ctab="2"]';
    // (a finger: held; then the click that comes when it is lifted)
    await pg.evaluate((sel) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(); window._o = { bubbles: true, cancelable: true, clientX: r.left + 14, clientY: r.top + 14, pointerId: 9, pointerType: 'touch', isPrimary: true }; e.dispatchEvent(new PointerEvent('pointerdown', window._o)); }, box);
    await pg.waitForTimeout(620);
    await pg.evaluate((sel) => { const e = document.querySelector(sel); e.dispatchEvent(new PointerEvent('pointerup', window._o)); e.dispatchEvent(new MouseEvent('click', window._o)); }, box);
    const lines = await pg.evaluate(() => { const m = document.getElementById('mainMenu'); return m.hidden ? '' : [...m.querySelectorAll('[data-tabact]')].map((b) => b.dataset.tabact).join(' '); });
    if (lines !== 'rename:2 dup:2 clear:2 close:2 others:2 all:2') throw new Error('the menu of a tab held with the finger: « ' + lines + ' »');
    await click(pg, '#mainMenu [data-tabact="rename:2"]'); await pg.waitForTimeout(150);
    if (!await pg.evaluate(() => !!document.querySelector('.dlg-backdrop input'))) throw new Error('« Rename » does not ask for the name');
    await pg.evaluate(() => { const i = document.querySelector('.dlg-backdrop input'); i.value = 'A circuit with a really long name'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    await pg.waitForTimeout(150);
    // (with a finger there is no tooltip: the name is never cut)
    const cut = await pg.evaluate(() => { const e = document.querySelector('#tabbar .ctab.on .ctab-name'); return innerHeight >= 640 && matchMedia('(hover:none), (max-width:820px)').matches && e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2); });
    if (cut) throw new Error('the name of a tab is cut');
    if (!list) await pg.evaluate(() => { const e = document.querySelector('#tabbar .ctab.on'), r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10 })); });
    else await pg.evaluate(() => DCS.app.ui.menu.tab(2, 300, 60));
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.app.ui.menu.close(); const a = DCS.app; a.tabs.forEach((t, k) => { if (k !== a.tabIdx) t.circuit = '{"comps":[],"wires":[]}'; }); return a.closeTabs(a.tabIdx); }); }],
  ['bar of components put away', async (pg) => {
    await pg.evaluate(() => { DCS.app.LS.set('dcs.palOff', '0'); DCS.app.ui.syncPal(); });
    const h0 = await pg.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return r.width * r.height; });
    await click(pg, '#palTog'); await pg.waitForTimeout(200);
    const bad = await pg.evaluate((h0) => { const r = document.getElementById('stage').getBoundingClientRect(), b = document.getElementById('palTog');
      if (document.getElementById('palComps').checkVisibility()) return 'the components still show';
      if (!b.checkVisibility() || !b.textContent.trim()) return 'nothing to bring the bar back';
      return r.width * r.height > h0 * 1.03 ? '' : 'the circuit gets no more room'; }, h0);
    if (bad) throw new Error(bad);
  }, 'body', async (pg) => { await pg.evaluate(() => DCS.app.ui.setPalette(true)); }],
  /* The plots on a large screen: attached under the circuit or beside it, put away and brought back by the buttons of the
   * header; the panel with them */
  ['plots under the circuit, beside it, put away', async (pg) => {
    await load(pg, scope([['C1', 'v'], ['C1', 'i']])); await pg.waitForTimeout(300);
    if (!await pg.evaluate(() => DCS.app.ui.isDocked())) return;
    const look = () => pg.evaluate(() => { const R = (id) => document.getElementById(id).getBoundingClientRect(), s = R('stage'), p = R('plotDock'), on = [...document.querySelectorAll('#layCtl .on')].map((b) => b.dataset.lay).join(' '), w = DCS.app.ui.sweep.win;
      return { on, shown: p.width > 0, under: p.top >= s.bottom - 1, beside: p.left >= s.right - 1, side: document.getElementById('side').classList.contains('open'), stage: Math.round(s.width), clear: w.parentNode.id === 'plotDock', panes: [...w.querySelectorAll('.sw-pane')].filter((q) => q.checkVisibility()).map((q) => [q.clientWidth, q.clientHeight]) }; });
    const press = async (k) => { await click(pg, '#layCtl [data-lay=' + k + ']'); await pg.waitForTimeout(250); return look(); };
    const want = (a, o, what) => { for (const k in o) if (a[k] !== o[k]) throw new Error(what + ': ' + k + ' = ' + a[k] + ' ' + JSON.stringify(a)); };
    let a = await look();
    if (!a.on.split(' ').includes('bottom')) a = await press('bottom');
    want(a, { shown: true, under: true, clear: true }, 'under the circuit');
    if (a.panes.length !== 2 || a.panes.some((q) => q[0] < 200 || q[1] < 80)) throw new Error('under the circuit, a plot for each unit, side by side: ' + JSON.stringify(a.panes));
    if (!a.side) { a = await press('panel'); want(a, { shown: true, under: true, side: true }, 'with the panel'); }
    a = await press('side'); want(a, { shown: true, beside: true, clear: true }, 'beside the circuit');
    if (a.stage < 360) throw new Error('beside the circuit, ' + a.stage + ' px are left for it');
    a = await press('side'); want(a, { shown: false }, 'put away');
    a = await press('bottom'); want(a, { shown: true, under: true }, 'brought back');
  }, 'body', async (pg) => { await pg.evaluate(() => DCS.app.LS.set('dcs.plotPos', '')); }],
  // (detached with the button of their title bar: a window over the circuit; attached again where they were)
  ['plots detached', async (pg) => {
    await load(pg, scope([['C1', 'v']])); await pg.waitForTimeout(300);
    const look = () => pg.evaluate(() => { const w = DCS.app.ui.sweep.win, b = document.querySelector('.swmon .sw-pop'); return [w.parentNode.id, w.classList.contains('pinned'), !!b && b.checkVisibility()].join(); });
    if (!await pg.evaluate(() => DCS.app.ui.isDocked())) { const a = await look(); if (a !== 'stage,false,false') throw new Error('on a small screen: ' + a); return; }
    const out = [await look()];
    await click(pg, '.swmon .sw-pop'); await pg.waitForTimeout(300); out.push(await look());
    await click(pg, '.swmon .sw-pop'); await pg.waitForTimeout(300); out.push(await look());
    await click(pg, '#layCtl [data-lay=float]'); await pg.waitForTimeout(300); out.push(await look());
    if (out.join(' ') !== 'plotDock,true,true stage,false,true plotDock,true,true stage,false,true') throw new Error('detached and attached: ' + out.join(' '));
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.app.LS.set('dcs.plotPos', ''); DCS.app.ui.placePlots(); }); }],
  // « Clear », in the menu of a tab (no more in the header): that sheet alone is emptied, asked first; Undo brings it back
  ['clear a sheet', async (pg) => {
    if (await pg.evaluate(() => !!document.querySelector('#clearBtn, #examplesBtn'))) throw new Error('« Clear » or « Examples » in the header');
    await load(pg, scope([['C1', 'v']]));
    await pg.evaluate(() => { const a = DCS.app; a.tabs[a.tabIdx].paper = { title: 'T' }; a.tabs[a.tabIdx].eq = { sheets: [{ text: 'x = 1' }], at: 0 }; window._k = a.tabIdx; window._n = [a.tabs.length, a.circuit.comps.length]; a.newTab(); a.ui.menu.tab(window._k + 1, 60, 60); });
    if (!await pg.evaluate(() => document.querySelector('#mainMenu [data-tabact^="clear"]').disabled)) throw new Error('an empty sheet can be cleared');
    await pg.evaluate(() => DCS.app.ui.menu.tab(window._k, 60, 60));
    await click(pg, '#mainMenu [data-tabact^="clear"]'); await pg.waitForTimeout(200);
  }, '.dlg-backdrop', async (pg) => {
    await pg.evaluate(() => [...document.querySelectorAll('.dlg-backdrop button')].pop().click()); await pg.waitForTimeout(200);
    const r = await pg.evaluate(() => {
      const a = DCS.app, look = () => [a.tabs.length - window._n[0], a.tabIdx - window._k, a.circuit.comps.length, (a.tabs[a.tabIdx].paper ? 1 : 0) + (a.tabs[a.tabIdx].eq ? 1 : 0)].join(), out = [look()];
      a.undo(); out.push(look()); a.redo(); out.push(look()); a.undo(); out.push(look());
      a.closeTab(window._k + 1);   // (the empty one)
      return [out.join(' '), `1,0,0,0 1,0,${window._n[1]},2 1,0,0,0 1,0,${window._n[1]},2`];
    });
    if (r[0] !== r[1]) throw new Error('cleared, undone, done again, undone: ' + r[0] + ' instead of ' + r[1]);
  }],
  /* The AI button (js/ai.js): always in view in the header, never in the sheet of the menu; its window in two steps
   * (copy the instructions; bring back the answer), which must not look like an AI built into the app. */
  ['AI button and its window', async (pg) => {
    await example(pg, 'divider');
    const bad = await pg.evaluate(() => {
      const b = document.getElementById('aiBtn'), r = b.getBoundingClientRect(), t = DCS.app.t('ai_title');
      if (!b.checkVisibility() || r.width < 30 || r.height < 30) return 'the AI button is not shown: ' + Math.round(r.width) + '×' + Math.round(r.height);
      if (r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight) return 'the AI button is out of the screen: ' + JSON.stringify([r.left, r.right, r.top, r.bottom]);
      if (b.title !== t || !b.querySelector('svg')) return 'the AI button has no sign or no name: « ' + b.title + ' »';
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!b.contains(top)) return 'the AI button is under something: ' + (top && (top.id || top.className));
      const m = document.getElementById('menuBtn');
      if (m.checkVisibility()) { const q = m.getBoundingClientRect(); if (r.right > q.left + 0.5 && q.right > r.left + 0.5 && r.bottom > q.top + 0.5 && q.bottom > r.top + 0.5) return 'the AI button is over the ☰ button'; }
      return '';
    });
    if (bad) throw new Error(bad);
    await aiClip(pg);
    await click(pg, '#aiBtn');
    await pg.waitForSelector('#modal [data-ai="copy:new"]:not([disabled])');
    const bad2 = await pg.evaluate(() => {
      const m = document.querySelector('#modal .modal'), r = m.getBoundingClientRect(), a = DCS.app;
      if (a.ui.menu.isOpen()) return 'the menu stayed open under the window';
      if (m.querySelectorAll('.ai-stp').length !== 2) return 'the window has ' + m.querySelectorAll('.ai-stp').length + ' steps';
      for (const k of ['copy:new', 'copy:mine', 'paste', 'file']) if (!m.querySelector('[data-ai="' + k + '"]') || !m.querySelector('[data-ai="' + k + '"]').checkVisibility()) return 'no button « ' + k + ' »';
      if (m.querySelector('textarea, input:not([type=file])')) return 'a text box: it looks like an AI built into the app';
      if (m.querySelector('.ai-short') && m.querySelector('.ai-short').checkVisibility()) return 'the shortcuts to the AI sites are shown before anything was copied';
      if (!/\b(but|mais|pero)\b/.test(m.querySelector('.ai-sub').textContent)) return 'the first sentence has lost its « but »: ' + m.querySelector('.ai-sub').textContent;
      if (document.querySelector('#modalTitle').textContent.trim() !== a.t('ai_title')) return 'the title: ' + document.querySelector('#modalTitle').textContent;
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) return 'the window is out of the screen: ' + JSON.stringify([r.left, r.right, r.top, r.bottom]);
      // (a phone held upright: a sheet set on the bottom edge)
      if (window.matchMedia('(max-width:640px) and (orientation:portrait)').matches && (Math.abs(r.bottom - innerHeight) > 1 || r.width < innerWidth - 1)) return 'on a phone the window is not a sheet on the bottom edge: ' + JSON.stringify([r.left, r.right, r.bottom, innerHeight]);
      const back = getComputedStyle(document.getElementById('modal'));
      if (!/blur/.test(back.backdropFilter || back.webkitBackdropFilter || '')) return 'the page behind the window is not blurred';
      // (in the dark theme too the edge of the window is seen: a border lighter than what is behind)
      const bw = parseFloat(getComputedStyle(m).borderTopWidth);
      if (!(bw >= 1)) return 'the window has no border';
      return '';
    });
    if (bad2) throw new Error(bad2);
  }, '#modal'],
  ['AI window, after copying', async (pg) => {
    await example(pg, 'divider');
    await aiClip(pg);
    await click(pg, '#aiBtn');
    await pg.waitForSelector('#modal [data-ai="copy:mine"]:not([disabled])');
    await click(pg, '#modal [data-ai="copy:mine"]'); await pg.waitForTimeout(250);
    const mine = await pg.evaluate(() => window._clip);
    for (const part of ['# Circuit simulator: guide for AI assistants\n', '## A circuit, by nodes', '## The circuit I am working on', '"app": "circuit-simulator"', '{"type":"resistor","name":"R2","R":2000,"pins":{"1":', '"at":[', '## What the simulator reports about it', 'R2: v = 8.00 V, i = 4.00 mA', '## What I ask'])
      if (!mine.includes(part)) throw new Error('« With my circuit » does not copy « ' + part.trim() + ' »: ' + mine.slice(mine.indexOf('## The circuit'), mine.indexOf('## The circuit') + 300));
    if (!mine.trimEnd().endsWith(await pg.evaluate(() => DCS.app.t('ai_req_mine')))) throw new Error('what is copied does not end with the line where the person writes: ' + mine.slice(-80));
    await click(pg, '#modal [data-ai="copy:new"]'); await pg.waitForTimeout(250);
    const bad = await pg.evaluate(() => {
      const m = document.querySelector('#modal .modal'), c = window._clip, a = DCS.app;
      if (!c.startsWith('# Circuit simulator: guide for AI assistants\n') || c.includes('## The circuit I am working on') || !c.trimEnd().endsWith(a.t('ai_req_new'))) return '« For a new circuit » copies: ' + c.slice(0, 60) + ' … ' + c.slice(-60);
      if (c.length < 15000) return 'the guide was not read: ' + c.length + ' characters copied';
      if (!m.querySelector('[data-ai="copy:new"]').classList.contains('did') || m.querySelector('[data-ai="copy:mine"]').classList.contains('did')) return 'the button pressed is not marked as done';
      const links = [...m.querySelectorAll('.ai-short a')].filter((e) => e.checkVisibility());
      if (links.map((e) => e.textContent.trim()).join(' ') !== 'Claude ChatGPT Gemini' || links.some((e) => e.target !== '_blank' || !/^https:\/\//.test(e.href))) return 'the shortcuts after copying: ' + links.map((e) => e.textContent.trim() + ' ' + e.href).join(', ');
      if (!m.querySelector('[data-ai="paste"]').classList.contains('primary')) return 'once copied, the next thing to do (paste the answer) is not the marked button';
      if (m.querySelector('textarea, input:not([type=file])')) return 'a text box: it looks like an AI built into the app';
      return '';
    });
    if (bad) throw new Error(bad);
    // (the clipboard still holds the instructions: said, and the window stays)
    const tabs = await pg.evaluate(() => DCS.app.tabs.length);
    await click(pg, '#modal [data-ai="paste"]'); await pg.waitForTimeout(250);
    if (await pg.evaluate(() => DCS.app.tabs.length) !== tabs || !await pg.evaluate(() => !!document.querySelector('#modal.open .ai-stp') && document.getElementById('toast').textContent === DCS.app.t('ai_still'))) throw new Error('the instructions pasted back are not said to be the instructions');
  }, '#modal'],
  ['AI paste window', async (pg) => {
    await example(pg, 'divider');
    await aiClip(pg, true);
    await click(pg, '#aiBtn');
    await pg.waitForSelector('#modal [data-ai="paste"]');
    await click(pg, '#modal [data-ai="paste"]'); await pg.waitForTimeout(250);
    if (!await pg.evaluate(() => !!document.querySelector('#modal.open #aiPasteBox') && document.getElementById('toast').textContent === DCS.app.t('ai_noclip'))) throw new Error('a clipboard that cannot be read does not lead to the box to paste by hand');
    // « Back » goes back to the two steps; a text that is no circuit stays in the box, and is said
    await click(pg, '#modal [data-ai="back"]'); await pg.waitForTimeout(150);
    if (!await pg.evaluate(() => !!document.querySelector('#modal.open [data-ai="copy:new"]'))) throw new Error('« Back » does not go back to the window');
    await pg.evaluate(() => { window._clipNo = false; window._clip = 'Sorry, I cannot draw that.'; });
    await click(pg, '#modal [data-ai="paste"]'); await pg.waitForTimeout(250);
    const bad = await pg.evaluate(() => {
      const b = document.querySelector('#modal.open #aiPasteBox');
      if (!b || b.value !== 'Sorry, I cannot draw that.') return 'a text that is no circuit is not put in the box to be looked at';
      if (document.getElementById('toast').textContent !== DCS.app.t('ai_notckt')) return 'a text that is no circuit is not said: ' + document.getElementById('toast').textContent;
      if (DCS.app.tabs.length !== 1 && DCS.app.tabs[DCS.app.tabIdx].name === DCS.app.t('tab_ai')) return 'a tab was opened for a text that is no circuit';
      for (const k of ['back', 'pasteopen']) if (!document.querySelector('#modal [data-ai="' + k + '"]').checkVisibility()) return 'no button « ' + k + ' »';
      return '';
    });
    if (bad) throw new Error(bad);
  }, '#modal'],
  // the answer of an assistant: opened in a new tab, placed and wired by the app; what is wrong in it, listed
  ['AI answer, opened and its list', async (pg) => {
    await example(pg, 'divider');
    await aiClip(pg);
    const tabs = await pg.evaluate(() => DCS.app.tabs.length);
    const paste = async (text) => { await pg.evaluate((t) => { window._clip = t; if (DCS.app.modalOpen()) DCS.app.closeModal(); }, text); await click(pg, '#aiBtn'); await pg.waitForSelector('#modal [data-ai="paste"]'); await click(pg, '#modal [data-ai="paste"]'); await pg.waitForTimeout(400); };
    await paste('Here it is:\n\n```json\n' + JSON.stringify(AI_OK, null, 1) + '\n```\n\nLook at V(out).');
    const bad = await pg.evaluate((n) => {
      const a = DCS.app, names = a.circuit.comps.map((c) => c.name).filter(Boolean).sort().join(' ');
      if (a.tabs.length !== n + 1 || a.tabs[a.tabIdx].name !== 'Inverting amplifier') return 'the answer is not opened in a new tab with its title: ' + a.tabs.map((t) => t.name).join(' | ');
      if (names !== 'R1 RL Rf U1 Vin' || !a.circuit.wires.length) return 'the circuit opened: ' + names + ', ' + a.circuit.wires.length + ' wires';
      if (a.modalOpen()) return 'a circuit with nothing wrong opens a window: ' + document.getElementById('modalBody').textContent.slice(0, 80);
      if (a.issues().some((i) => i.level === 'error')) return 'the circuit placed by the app has errors: ' + a.issues().map((i) => i.text).join(' / ');
      const r = a.result, rl = a.circuit.comps.find((c) => c.name === 'RL');
      if (!r || !r.ok || Math.abs(r.el[rl.id].v + 10) > 0.01) return 'the inverting amplifier is not solved: ' + (r && r.el[rl.id] && r.el[rl.id].v);
      return '';
    }, tabs);
    if (bad) throw new Error(bad);
    await paste('```json\n' + JSON.stringify(AI_BAD) + '\n```');
    const bad2 = await pg.evaluate((n) => {
      const a = DCS.app, items = [...document.querySelectorAll('#modal.open .rd-list li')];
      if (a.tabs.length !== n + 2 || a.tabs[a.tabIdx].name !== a.t('tab_ai')) return 'an answer without a title is not opened in a tab « ' + a.t('tab_ai') + ' »: ' + a.tabs.map((t) => t.name).join(' | ');
      if (items.length !== 4) return 'the list of what was found has ' + items.length + ' lines: ' + items.map((e) => e.textContent).join(' / ');
      if (document.getElementById('modalTitle').textContent.trim() !== a.t('rd_title_n', { n: 4 })) return 'the title of the list: ' + document.getElementById('modalTitle').textContent;
      if (!/capacitator/.test(items[1].textContent) || !/R1\.2 \(outt\)/.test(items[3].textContent) || items.some((e) => /\{[a-z]+\}|undefined/.test(e.textContent))) return 'the list: ' + items.map((e) => e.textContent).join(' / ');
      document.querySelector('#modal [data-ai="copyfinds"]').click();
      return '';
    }, tabs);
    if (bad2) throw new Error(bad2);
    await pg.waitForTimeout(200);
    const list = await pg.evaluate(() => window._clip);
    // (what is copied for the assistant is in English, whatever the language of the page)
    if (!/^The circuit simulator read the circuit and reports this:\n- R1: the value of R \("abc"\) is not understood/.test(list) || !/has a type that does not exist \("capacitator"\)/.test(list) || list.split('\n- ').length !== 5) throw new Error('« Copy the list for the AI » copies: ' + list);
  }, '#modal', async (pg) => { await aiTabs(pg); }],
  ['settings', async (pg) => { await pg.evaluate(() => DCS.app.ui.menuAct.settings()); }, '#modal'],
  ['settings: the theme (light, sepia, dark grey, dark blue)', async (pg) => {
    const was = await pg.evaluate(() => [DCS.app.ui.themeOf(), DCS.app.LS.get('dcs.theme'), DCS.app.LS.get('dcs.dark'), DCS.app.LS.get('dcs.light')]);
    await pg.evaluate(() => DCS.app.ui.menuAct.settings());
    const st = () => pg.evaluate(() => [DCS.app.ui.themeOf(), getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim(), [...document.querySelectorAll('#modal .setopt.on')].map((b) => b.dataset.theme).join(), DCS.app.LS.get('dcs.theme'), DCS.app.LS.get('dcs.dark'), document.querySelector('#modal').classList.contains('open')].join(' '));
    for (const [k, want] of [['blue', 'blue #0e1321 blue dark blue true'], ['gray', 'gray #1e1e1e gray dark gray true'], ['sepia', 'sepia #faf4e7 sepia light gray true']]) { await click(pg, '#modal [data-theme=' + k + ']'); const v = await st(); if (v !== want) throw new Error('theme ' + k + ': ' + v); }
    const turn = await pg.evaluate(() => [1, 2, 3, 4].map(() => { DCS.app.ui.toggleTheme(); return DCS.app.ui.themeOf(); }).join());
    if (turn !== 'gray,blue,light,sepia') throw new Error('🌗 goes through the four themes: ' + turn);
    await pg.evaluate(([th, t, d, l]) => { DCS.app.ui.setTheme(th === 'light' ? 'blue' : th); DCS.app.ui.setTheme(th); for (const [k, v] of [['dcs.theme', t], ['dcs.dark', d], ['dcs.light', l]]) if (v == null) { try { localStorage.removeItem(k); } catch (e) { /* */ } } else DCS.app.LS.set(k, v); }, was);
  }, '#modal'],
  ['examples', async (pg) => { await pg.evaluate(() => DCS.app.ui.examples()); }, '#modal'],
  // (the examples by topic: every topic has its cards, every example is in a topic; one of them chosen)
  ['examples, a topic', async (pg) => {
    await pg.evaluate(() => DCS.app.ui.examples());
    const bad = await pg.evaluate(() => {
      const tops = [...document.querySelectorAll('#modalBody [data-exg]')];
      if (tops.length < 6) return 'topics: ' + tops.length;
      let n = 0;
      for (const b of tops) { b.click(); const k = document.querySelectorAll('#modalBody .ex-grid .ex-card').length; if (!k) return 'empty topic ' + b.dataset.exg; n += k; }
      if (n !== DCS.examples.keys.length) return n + ' cards for ' + DCS.examples.keys.length + ' examples';
      document.querySelector('#modalBody [data-exg=pwel]').click();
      return '';
    });
    if (bad) throw new Error(bad);
  }, '#modal'],
  ['quiz chooser', async (pg) => { await pg.evaluate(() => DCS.app.ui.quiz.chooser()); }, '#modal'],
  // (Text blocks: notes with formatting and equations that explain a circuit — js/textnote.js, js/notes.js. A new
  // one: written, shown, folded, undone, carried by the share link; the solver never sees it)
  ['text block, a new one and its form', async (pg) => {
    // (an example taken without its own notes: the one that is added is then the only one)
    await pg.evaluate(() => { const a = DCS.app, c = DCS.examples.get('mesh'); delete c.notes; a.loadCircuit(c, { fit: true }); a.ui.syncControls(); });
    const phone = await pg.evaluate(() => matchMedia('(max-width: 899px), (max-height: 520px)').matches);
    const before = await pg.evaluate(() => JSON.stringify([DCS.app.issues().length, DCS.app.circuit.comps.length, DCS.app.circuit.wires.length, JSON.stringify(DCS.app.result && DCS.app.result.v)]));
    await click(pg, '#palTools [data-tool=text]');
    // (the card is drawn with the next picture of the circuit, which a busy machine may give late: it is waited for)
    await pg.waitForFunction(() => document.querySelector('#stage .tn.sel'), null, { timeout: 5000 }).catch(() => {}); await pg.waitForTimeout(100);
    let bad = await pg.evaluate((phone) => {
      const a = DCS.app, ns = a.circuit.notes || [];
      if (ns.length !== 1 || a.noteSel !== ns[0].id || a.sel.size || a.tool !== 'select') return 'not added and selected: ' + JSON.stringify([ns.length, a.noteSel, a.tool]);
      if (ns[0].x * 2 % 1 || ns[0].y * 2 % 1) return 'not on the grid: ' + ns[0].x + ', ' + ns[0].y;
      if (!document.querySelector(phone ? '#stage > .tn-sheet .tn.open.sel' : '#stage > .tn-layer .tn.sel')) return 'no card on the circuit';
      if (phone && (document.querySelector('#stage > .tn-layer .tn') || !document.querySelector('#stage > .tn-sheet .tn-chip[data-tn-on]'))) return 'a phone: the note is a chip over the circuit, not a card on it';
      if (phone) return '';
      // (clear of the circuit: it is put where nothing is drawn)
      const r = document.querySelector('#stage > .tn-layer .tn').getBoundingClientRect(), cv = document.getElementById('cv').getBoundingClientRect(), v = a.view;
      const hit = a.circuit.comps.some(c => { const b = DCS.comp.bounds(c), x0 = cv.left + b[0] * v.scale + v.ox, x1 = cv.left + b[2] * v.scale + v.ox, y0 = cv.top + b[1] * v.scale + v.oy, y1 = cv.top + b[3] * v.scale + v.oy; return x0 < r.right && x1 > r.left && y0 < r.bottom && y1 > r.top; });
      if (hit) return 'the new note is put over a component';
      return '';
    }, phone);
    if (bad) throw new Error(bad);
    if (phone) await pg.evaluate(() => DCS.notes.edit(DCS.app.noteSel));
    await pg.fill('#pane-props [data-tn-f=title]', 'Mailles'); 
    await pg.fill('#pane-props textarea.tn-src', 'Deux **mailles** : <i>x</i>\n\n$$ \\sum_k v_k = 0 $$\n\n- [site](https://ferrucci-lab.com)\n- [non](javascript:alert(1))');
    await pg.waitForFunction(() => [...document.querySelectorAll('#stage .tn')].some((e) => e.querySelector('.katex-display')), null, { timeout: 5000 }).catch(() => {}); await pg.waitForTimeout(100);
    bad = await pg.evaluate(async ([before, phone]) => {
      const a = DCS.app, n = a.circuit.notes[0], box = phone ? document.querySelector('#stage > .tn-sheet') : document.querySelector('#stage > .tn-layer .tn'), h = box.innerHTML;
      if (n.title[DCS.i18n.getLang()] !== 'Mailles' || !/mailles/.test(n.text[DCS.i18n.getLang()])) return 'not stored in the language of the page: ' + JSON.stringify(n);
      if (!/<b>mailles<\/b>/.test(h) || !/katex-display/.test(h) || !/&lt;i&gt;x&lt;\/i&gt;/.test(h)) return 'the card does not show what was typed: ' + h.slice(0, 200);
      const as = [...box.querySelectorAll('a')];
      if (as.length !== 1 || as[0].protocol !== 'https:' || as[0].target !== '_blank') return 'links: ' + as.map(x => x.href).join(' ');
      if (JSON.stringify([a.issues().length, a.circuit.comps.length, a.circuit.wires.length, JSON.stringify(a.result && a.result.v)]) !== before) return 'the circuit, its solution or its faults changed';
      // the share link and the file carry it
      const link = await a.shareLink(), tabs = a.tabs.length, k0 = a.tabIdx;
      if (!(await a.openShared(link)) || a.tabs.length !== tabs + 1) return 'the share link did not open';
      const m = a.circuit.notes;
      if (!m || m.length !== 1 || JSON.stringify([m[0].x, m[0].y, m[0].w, m[0].title, m[0].text]) !== JSON.stringify([n.x, n.y, n.w, n.title, n.text])) return 'the share link lost the note: ' + JSON.stringify(m);
      a.loadCircuit({ comps: [], wires: [] }); await a.closeTab(a.tabIdx); a.switchTab(k0);
      if (a.tabs.length !== tabs || (a.circuit.notes || []).length !== 1) return 'back on its tab, the note is not there';
      return '';
    }, [before, phone]);
    if (bad) throw new Error(bad);
  }, 'body', async (pg) => {
    // (left as it was: the note folded, unfolded, undone)
    const bad = await pg.evaluate(() => {
      const a = DCS.app, id = (a.circuit.notes || [{}])[0].id;
      if (!id) return 'the note is gone (closing the shared tab lost it)';
      const phone = matchMedia('(max-width: 899px), (max-height: 520px)').matches;
      DCS.notes.setOpen(id, false); DCS.notes.frame();
      if (phone ? document.querySelector('#stage > .tn-sheet .tn.open') || !document.querySelector('#stage > .tn-sheet .tn-chip') : !document.querySelector('#stage > .tn-layer .tn.min')) return 'not folded into an icon';
      DCS.notes.setOpen(id, true); DCS.notes.frame();
      a.select([]); if (a.noteSel) return 'still selected after another selection';
      DCS.notes.select(id); a.deleteSel();
      if ((a.circuit.notes || []).length) return 'Delete did not remove it';
      a.undo(); if ((a.circuit.notes || []).length !== 1) return 'undo did not bring it back';
      while (a.undoStack.length) a.undo();
      if ((a.circuit.notes || []).length) return 'undone to the start, the note is still there';
      return '';
    });
    if (bad) throw new Error(bad);
  }],
  // (an example explained by its notes: the explanation unfolded on a wide screen, icons on a phone; everything in
  // view, the note clear of the circuit)
  ['example with its text blocks', async (pg) => {
    await pg.evaluate(() => { if (!DCS.app.ui.isDocked()) DCS.app.ui.closeSheet(); });
    const scale0 = await pg.evaluate(() => { const a = DCS.app, c = DCS.examples.get('divider'); delete c.notes; a.loadCircuit(c, { fit: true }); return null; }).then(() => pg.waitForTimeout(200)).then(() => pg.evaluate(() => DCS.app.view.scale));
    await example(pg, 'divider'); await pg.waitForTimeout(250);
    const bad = await pg.evaluate((scale0) => {
      const a = DCS.app, phone = matchMedia('(max-width: 899px), (max-height: 520px)').matches, cs = [...document.querySelectorAll('#stage > .tn-layer .tn')], chips = [...document.querySelectorAll('#stage > .tn-sheet .tn-chip')];
      const R = (e) => e.getBoundingClientRect(), hit = (p, q) => p.left < q.right - 1 && p.right > q.left + 1 && p.top < q.bottom - 1 && p.bottom > q.top + 1;
      const st = R(document.getElementById('stage')), v = a.view, cv = R(document.getElementById('cv'));
      const comps = a.circuit.comps.map((q) => { const b = DCS.comp.bounds(q); return { name: q.name, left: cv.left + b[0] * v.scale + v.ox, right: cv.left + b[2] * v.scale + v.ox, top: cv.top + b[1] * v.scale + v.oy, bottom: cv.top + b[3] * v.scale + v.oy }; });
      if ((a.circuit.notes || []).length !== 2) return 'notes: ' + (a.circuit.notes || []).length;
      for (const n of a.circuit.notes) for (const l of ['en', 'fr', 'es']) if (!n.title[l] || !n.text[l]) return 'no ' + l + ' text';
      if (!a.result) return 'not solved';
      if (phone) {
        // a phone: two chips over the top of the circuit, nothing on it, the circuit as large as without notes
        if (cs.length || chips.length !== 2 || document.querySelector('#stage > .tn-sheet .tn.open')) return 'a phone: not two chips, folded: ' + cs.length + ', ' + chips.length;
        for (const c of chips.map(R)) {
          if (c.height < 30) return 'a chip too small for a finger: ' + c.height;
          if (c.left < st.left || c.top < st.top || c.bottom > st.bottom) return 'a chip out of view';
          for (const q of comps) if (hit(c, q)) return 'a chip over ' + q.name;
          for (const z of document.querySelectorAll('#viewbar > *, #stage .zoombar button, #stage .histbar button, #stage .status')) if (z.offsetWidth && hit(c, R(z))) return 'a chip under ' + (z.id || z.className);
        }
        if (Math.abs(a.view.scale - scale0) > 0.12 * scale0) return 'the notes make the circuit smaller on a phone: ' + a.view.scale.toFixed(1) + ' for ' + scale0.toFixed(1);
        return '';
      }
      if (cs.length !== 2 || !(cs.some(c => c.classList.contains('open') && c.querySelector('.katex-display')) && cs.some(c => c.classList.contains('min')))) return 'not as it should open: ' + cs.map(c => c.className).join(' | ');
      for (const c of cs) {
        const r = R(c);
        if (r.left < st.left || r.right > st.right || r.top < st.top || r.bottom > st.bottom) return 'a note is out of view: ' + JSON.stringify(r);
        for (const q of comps) if (hit(r, q)) return 'a note over ' + q.name;
      }
      return '';
    }, scale0);
    if (bad) throw new Error(bad);
    // (the folded one unfolds at a click — on a phone: a sheet under the chips, over the top of the circuit)
    const phone = await pg.evaluate(() => matchMedia('(max-width: 899px), (max-height: 520px)').matches);
    await pg.click(phone ? '#stage > .tn-sheet .tn-chip >> nth=1' : '#stage > .tn-layer .tn.min [data-tn-act=unfold]'); await pg.waitForTimeout(200);
    const bad2 = await pg.evaluate((phone) => {
      if (phone) { const s = document.querySelector('#stage > .tn-sheet'), c = s && s.querySelector('.tn.open'); return c && c.querySelector('.tn-b') && s.querySelectorAll('.tn-chip[data-tn-on]').length === 1 ? '' : 'no sheet over the circuit'; }
      return document.querySelectorAll('#stage > .tn-layer .tn.open').length === 2 ? '' : 'not unfolded';
    }, phone);
    if (bad2) throw new Error(bad2);
  }, 'body'],
  // (every example is explained by its Text blocks, under the circuit: on a large screen they lie over no component
  // and not over each other — as the example opens, and with all of them unfolded —, they are in view, and they do
  // not make the circuit small. On a phone they are chips: the screen before.)
  ['every example with its text blocks', async (pg) => {
    if (await pg.evaluate(() => matchMedia('(max-width: 899px), (max-height: 520px)').matches)) return;
    const keys = await pg.evaluate(() => DCS.examples.keys), bad = [];
    for (const key of keys) {
      const s0 = await pg.evaluate((key) => { const a = DCS.app, c = DCS.examples.get(key); delete c.notes; a.loadCircuit(c, { fit: true }); a.ui.syncControls(); return null; }, key).then(() => pg.waitForTimeout(120)).then(() => pg.evaluate(() => DCS.app.view.scale));
      await example(pg, key); await pg.waitForTimeout(160);
      const r = await pg.evaluate(([key, s0]) => {
        const a = DCS.app, out = [], R = (e) => e.getBoundingClientRect(), hit = (p, q) => p.left < q.right - 1 && p.right > q.left + 1 && p.top < q.bottom - 1 && p.bottom > q.top + 1;
        const st = R(document.getElementById('stage')), cv = R(document.getElementById('cv'));
        if (!(a.view.scale >= 0.5 * s0)) out.push('the notes make the circuit small: ' + a.view.scale.toFixed(1) + ' for ' + s0.toFixed(1) + ' without them');
        const look = (when) => {
          DCS.notes.frame();
          const v = a.view, comps = a.circuit.comps.map((q) => { const b = DCS.comp.bounds(q); return { name: q.name || q.type, left: cv.left + b[0] * v.scale + v.ox, right: cv.left + b[2] * v.scale + v.ox, top: cv.top + b[1] * v.scale + v.oy, bottom: cv.top + b[3] * v.scale + v.oy }; });
          const notes = [...document.querySelectorAll('#stage > .tn-layer .tn')];
          notes.forEach((e, i) => {
            const r = R(e), name = (e.querySelector('.tn-t, .tn-lab') || e).textContent.trim();
            if (when === 'as it opens' && (r.left < st.left || r.right > st.right || r.top < st.top || r.bottom > st.bottom)) out.push(when + ', « ' + name + ' » is out of view');
            const c = comps.find((q) => hit(r, q)); if (c) out.push(when + ', « ' + name + ' » lies over ' + c.name);
            notes.forEach((f, j) => { if (j > i && hit(r, R(f))) out.push(when + ', « ' + name + ' » lies over another note'); });
          });
          return notes.length;
        };
        const shown = look('as it opens');
        if (shown < 2) out.push('notes on the circuit: ' + shown);
        for (const n of a.circuit.notes || []) DCS.notes.setOpen(n.id, true);
        look('all unfolded');
        return out.map((x) => key + ': ' + x);
      }, [key, s0]);
      bad.push(...r);
    }
    await example(pg, 'divider'); await pg.waitForTimeout(200);
    if (bad.length) throw new Error(bad.slice(0, 10).join(' | '));
  }, 'body'],
  // (looking for a component by its name — js/search.js: the magnifier of the palette opens a box, « / » opens the
  // same under the pointer. What is found is taken as from the palette; what lives on another kind of sheet is
  // said, never put on this one)
  ['search, the magnifier and its box', async (pg) => {
    await load(pg, RLC);
    let bad = await pg.evaluate(() => {
      const f = document.getElementById('palFind'), p = document.getElementById('palWrap');
      if (!f || getComputedStyle(f).display === 'none') return 'no magnifier in the palette';
      const r = f.getBoundingClientRect(), q = p.getBoundingClientRect();
      if (r.width < 30 || r.height < 30) return 'the magnifier is too small for a finger: ' + r.width + ' × ' + r.height;
      // (in sight without scrolling the palette: at least its first half — the rest does not depend on the font)
      if (r.left + r.width / 2 > q.right || r.top + r.height / 2 > q.bottom || r.left < q.left - 1) return 'the magnifier is out of sight in the palette: ' + JSON.stringify([r.left, r.right, q.left, q.right]);
      if (!f.title || !f.querySelector('svg')) return 'the magnifier has no picture or no tip';
      return '';
    });
    if (bad) throw new Error(bad);
    await click(pg, '#palFind'); await pg.waitForTimeout(200);
    bad = await pg.evaluate(() => {
      const a = DCS.app, box = document.getElementById('quick');
      if (!box || !DCS.search.isOpen()) return 'the magnifier does not open the box';
      const r = box.getBoundingClientRect(), inp = box.querySelector('input'), f = document.getElementById('palFind').getBoundingClientRect(), list = box.querySelector('.q-list');
      if (document.activeElement !== inp) return 'the field does not have the keyboard';
      if (!document.getElementById('palFind').classList.contains('active')) return 'the magnifier is not shown as on';
      if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) return 'the box sticks out of the window: ' + JSON.stringify([r.left, r.top, r.right, r.bottom]);
      if (!(r.right <= f.left || r.left >= f.right || r.bottom <= f.top || r.top >= f.bottom)) return 'the box covers the magnifier that opened it';
      const rows = [...box.querySelectorAll('[data-q]')], want = DCS.search.look('').here;
      if (rows.length !== want.length || rows.length < 20) return rows.length + ' lines for ' + want.length + ' things of this sheet';
      if (!rows[0].classList.contains('on') || box.querySelectorAll('.q-it.on').length !== 1) return 'the first line is not the one Enter takes';
      if (list.scrollHeight <= list.clientHeight + 1) return 'the whole palette in a list that does not scroll';
      for (const b of rows) {
        const pic = b.querySelector('canvas, svg'), name = b.querySelector('b');
        if (!pic || pic.getBoundingClientRect().width < 10 || !name || !name.textContent.trim()) return 'a line without picture or without name: ' + b.textContent;
      }
      // (a symbol is drawn: its canvas is not blank)
      const cv = rows[0].querySelector('canvas'), px = cv && cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      if (!px || !px.some((v, k) => k % 4 === 3 && v > 0)) return 'the symbol of the first line is not drawn';
      if (a.circuit.comps.length !== 5) return 'the circuit changed';
      return '';
    });
    if (bad) throw new Error(bad);
    // a second press closes it; a press outside too, and nothing is put down
    await click(pg, '#palFind'); await pg.waitForTimeout(100);
    if (await pg.evaluate(() => DCS.search.isOpen())) throw new Error('a second press on the magnifier does not close the box');
    await click(pg, '#palFind'); await pg.waitForTimeout(150);
  }, 'body', async (pg) => { await pg.evaluate(() => DCS.search.close()); }],
  ['search, what answers', async (pg) => {
    await load(pg, RLC);
    await click(pg, '#palFind'); await pg.waitForTimeout(150);
    // (« led »: the same word in the three languages; the LED and the RGB LED)
    await pg.keyboard.type('LeD'); await pg.waitForTimeout(150);
    let bad = await pg.evaluate(() => {
      const box = document.getElementById('quick'), rows = [...box.querySelectorAll('[data-q]')], got = DCS.search.look('led').here.map((e) => e.key);
      if (got.join() !== 'led,rgbled' || rows.length !== 2) return '« LeD » finds ' + got.join(', ') + ' (' + rows.length + ' lines)';
      if (box.querySelector('.q-none, .q-there')) return 'something else than the two LEDs is said';
      return '';
    });
    if (bad) throw new Error(bad);
    // Enter takes the first: the component is ready to be put down, as after a press on its cell of the palette
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(150);
    bad = await pg.evaluate(() => { const a = DCS.app; return DCS.search.isOpen() ? 'Enter does not close the box' : a.tool !== 'place' || !a.place || a.place.type !== 'led' ? 'Enter does not take the first component: ' + a.tool + ' ' + (a.place && a.place.type) : !document.querySelector('#palComps [data-key=led]').classList.contains('active') ? 'the cell of the palette does not show the component taken' : a.circuit.comps.length !== 5 ? 'something was put down' : ''; });
    if (bad) throw new Error(bad);
    // a press on a line takes it too — also when that component is already in the hand (a cell of the palette
    // would put it back)
    for (const again of [false, true]) {
      await click(pg, '#palFind'); await pg.waitForTimeout(120);
      await pg.keyboard.type('led'); await pg.waitForTimeout(120);
      const b = await pg.evaluate(() => { const r = document.querySelector('#quick [data-q="0"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await pg.mouse.click(b[0], b[1]); await pg.waitForTimeout(150);
      bad = await pg.evaluate(() => { const a = DCS.app; return DCS.search.isOpen() || a.tool !== 'place' || !a.place || a.place.type !== 'led' ? 'a press on a line does not take it: ' + a.tool + ' ' + (a.place && a.place.type) : ''; });
      if (bad) throw new Error(bad + (again ? ' (the component already in the hand)' : ''));
    }
    // a tool of the palette is found too
    await click(pg, '#palFind'); await pg.waitForTimeout(120);
    await pg.keyboard.type('thevenin norton'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(150);
    if (await pg.evaluate(() => DCS.app.tool) !== 'port') throw new Error('« thevenin norton » + Enter does not take the A–B tool: ' + await pg.evaluate(() => DCS.app.tool));
    await pg.evaluate(() => DCS.app.setTool('select'));
    // what is looked at: several words, names of several lengths
    await click(pg, '#palFind'); await pg.waitForTimeout(120);
    await pg.keyboard.type('d'); await pg.waitForTimeout(150);
    if (await pg.evaluate(() => document.querySelectorAll('#quick [data-q]').length) < 4) throw new Error('« d » finds less than four things');
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.search.close(); DCS.app.setTool('select'); }); }],
  ['search, a component of another kind of sheet', async (pg) => {
    await load(pg, RLC);
    const before = await pg.evaluate(() => [DCS.app.tabs.length, DCS.app.tabIdx]);
    await click(pg, '#palFind'); await pg.waitForTimeout(150);
    await pg.keyboard.type('nand'); await pg.waitForTimeout(150);
    let bad = await pg.evaluate(() => {
      const a = DCS.app, box = document.getElementById('quick'), far = [...box.querySelectorAll('.q-there')];
      if (box.querySelector('[data-q]')) return 'a NAND gate is offered on an analog sheet';
      if (far.length !== 1 || far[0].dataset.there !== 'digital' || !far[0].querySelector('.q-far b') || !far[0].querySelector('[data-go=digital]')) return 'the gate is not said to be on a digital sheet, with the way there';
      if (far[0].querySelector('p span').textContent.trim() !== a.tp('find_there_digital')) return 'the sentence is not the one of the language';
      if (box.querySelector('.q-none')) return '« nothing » is said beside what is found elsewhere';
      const go = far[0].querySelector('[data-go]').getBoundingClientRect();
      if (go.height < 28 || go.width < 28) return 'the button that goes there is too small: ' + go.width + ' × ' + go.height;
      return '';
    });
    if (bad) throw new Error(bad);
    // Enter takes nothing: the sheet is never changed behind the user's back
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(120);
    bad = await pg.evaluate(() => { const a = DCS.app; return a.kind() !== 'analog' || a.tool === 'place' || !DCS.search.isOpen() ? 'Enter did something with a component that is not of this sheet: ' + a.kind() + ' ' + a.tool : ''; });
    if (bad) throw new Error(bad);
    // the button goes there, the search kept; and back, the sheets as they were
    await click(pg, '#quick [data-go=digital]'); await pg.waitForTimeout(350);
    bad = await pg.evaluate(() => {
      const a = DCS.app, box = document.getElementById('quick');
      if (a.kind() !== 'digital') return 'the button does not open a digital sheet';
      if (!box || box.querySelector('input').value !== 'nand' || box.querySelectorAll('[data-q]').length !== 1 || box.querySelector('.q-there')) return 'on the digital sheet the search is not kept, or does not find the gate there';
      return '';
    });
    await pg.evaluate(async ([n, k]) => { const a = DCS.app; DCS.search.close(); if (a.tabs.length > n) await a.closeTab(a.tabIdx); a.switchTab(k); a.ui.syncControls(); }, before);
    await pg.waitForTimeout(250);
    if (bad) throw new Error(bad);
    const now = await pg.evaluate(() => [DCS.app.tabs.length, DCS.app.tabIdx, DCS.app.kind(), DCS.app.circuit.comps.length]);
    if (now[0] !== before[0] || now[1] !== before[1] || now[2] !== 'analog' || now[3] !== 5) throw new Error('the sheets are not as they were: ' + JSON.stringify([before, now]));
    await click(pg, '#palFind'); await pg.waitForTimeout(150);
    await pg.keyboard.type('nand'); await pg.waitForTimeout(150);
  }, 'body', async (pg) => { await pg.evaluate(() => DCS.search.close()); }],
  ['search, nothing found', async (pg) => {
    await click(pg, '#palFind'); await pg.waitForTimeout(150);
    await pg.keyboard.type('xyzzy plugh'); await pg.waitForTimeout(150);
    const bad = await pg.evaluate(() => {
      const box = document.getElementById('quick'), none = box.querySelector('.q-none');
      if (!none || box.querySelector('[data-q], .q-there')) return 'nonsense finds something, or nothing is said';
      if (!none.textContent.includes('xyzzy plugh')) return 'what was typed is not said: ' + none.textContent;
      const r = none.getBoundingClientRect(), q = box.getBoundingClientRect();
      if (r.right > q.right + 0.5 || r.height < 14) return 'the sentence does not fit the box';
      return '';
    });
    if (bad) throw new Error(bad);
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(100);
    if (!await pg.evaluate(() => DCS.search.isOpen() && DCS.app.tool !== 'place')) throw new Error('Enter with nothing found does something');
  }, 'body', async (pg) => { await pg.evaluate(() => DCS.search.close()); }],
  ['search, the quick box of the keyboard', async (pg) => {
    await load(pg, RLC);
    const st = await pg.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
    const wide = await pg.evaluate(() => !matchMedia('(max-width: 899px), (max-height: 520px)').matches);
    const at = [Math.round((st[0] + st[2]) / 2), Math.round((st[1] + st[3]) / 2)];
    // « / » over the circuit: the box, under the pointer on a wide screen
    await pg.mouse.move(at[0], at[1]); await pg.keyboard.press('/'); await pg.waitForTimeout(200);
    let bad = await pg.evaluate(([x, y, wide]) => {
      const box = document.getElementById('quick');
      if (!box) return '« / » does not open the box';
      const r = box.getBoundingClientRect(), inp = box.querySelector('input');
      if (document.activeElement !== inp || inp.value !== '') return 'the field does not have the keyboard, or the « / » was typed in it: ' + JSON.stringify(inp.value);
      if (wide && (x < r.left || x > r.right || y < r.top - 2 || y > r.bottom)) return 'the box is not under the pointer: ' + JSON.stringify([x, y, r.left, r.top, r.right, r.bottom]);
      if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) return 'the box sticks out of the window';
      return '';
    }, [at[0], at[1], wide]);
    if (bad) throw new Error(bad);
    // a « / » typed in the field is a character like another, not a second box; Esc closes, nothing taken
    await pg.keyboard.type('a/c'); await pg.waitForTimeout(100);
    if (await pg.evaluate(() => document.querySelectorAll('.quick').length !== 1 || document.querySelector('#quick input').value !== 'a/c')) throw new Error('« / » typed in the field of the box is not a character of the search');
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
    if (await pg.evaluate(() => DCS.search.isOpen() || DCS.app.tool !== 'select')) throw new Error('Esc does not close the box, or something was taken');
    // the letter of a component, Enter: it is in the hand, its ghost under the pointer
    await pg.keyboard.press('/'); await pg.keyboard.type('r'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(150);
    bad = await pg.evaluate((wide) => { const a = DCS.app; return DCS.search.isOpen() || a.tool !== 'place' || a.place.type !== 'resistor' ? '« / r Enter » does not take the resistor: ' + a.tool + ' ' + (a.place && a.place.type) : wide && !a.overlay.ghost ? 'no ghost under the pointer' : a.circuit.comps.length !== 5 ? 'something was put down' : ''; }, wide);
    if (bad) throw new Error(bad);
    await pg.evaluate(() => DCS.app.setTool('select'));
    // Ctrl + F opens it too; in a corner of the circuit the box stays in the window
    await pg.mouse.move(st[2] - 4, st[3] - 4); await pg.keyboard.press('Control+f'); await pg.waitForTimeout(200);
    bad = await pg.evaluate(() => { const box = document.getElementById('quick'); if (!box) return 'Ctrl + F does not open the box'; const r = box.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 ? 'opened in a corner, the box sticks out of the window: ' + JSON.stringify([r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]) : ''; });
    if (bad) throw new Error(bad);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(80);
    // not while a value is typed in a field of the app, nor over a window
    await pg.evaluate(() => { DCS.app.ui.prompt(DCS.app.t('tab_rename'), 'Circuit 1'); }); await pg.waitForTimeout(150);
    await pg.evaluate(() => { const i = document.querySelector('.dlg-backdrop input'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); });
    await pg.keyboard.press('/'); await pg.waitForTimeout(100);
    bad = await pg.evaluate(() => (DCS.search.isOpen() ? '« / » typed in a field opens the box' : !/\/$/.test(document.querySelector('.dlg-backdrop input').value) ? 'the « / » typed in a field is lost' : ''));
    await pg.evaluate(() => { document.querySelectorAll('.dlg-backdrop').forEach((d) => d.remove()); document.activeElement && document.activeElement.blur(); });
    if (bad) throw new Error(bad);
    await pg.evaluate(() => DCS.app.ui.openModal(DCS.app.t('help_title'), DCS.app.t('help_html'))); await pg.waitForTimeout(100);
    await pg.keyboard.press('/'); await pg.waitForTimeout(100);
    bad = await pg.evaluate(() => (DCS.search.isOpen() ? '« / » opens the box over a window' : ''));
    await pg.evaluate(() => DCS.app.closeModal()); await pg.waitForTimeout(100);
    if (bad) throw new Error(bad);
    // what is looked at: the box under the pointer, with what answers « amp »
    await pg.mouse.move(at[0], at[1]); await pg.keyboard.press('/'); await pg.keyboard.type('amp'); await pg.waitForTimeout(200);
    if (await pg.evaluate(() => document.querySelectorAll('#quick [data-q]').length) < 2) throw new Error('« amp » finds less than two things');
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.search.close(); DCS.app.setTool('select'); }); }],
  ['help reference', async (pg) => { await pg.evaluate(() => DCS.app.ui.openModal(DCS.app.t('help_title'), DCS.app.t('help_html'))); }, '#modal'],
  ['help tour', async (pg) => { await pg.evaluate(() => DCS.app.ui.help()); }, 'body', async (pg) => { await pg.evaluate(() => DCS.app.ui.tour && DCS.app.ui.tour.close && DCS.app.ui.tour.close()); }],
  ['confirm dialog', async (pg) => { await pg.evaluate(() => { DCS.app.ui.confirm(DCS.app.t('ex_replace') || 'Replace the circuit of this tab with the example?'); }); }, '.dlg-backdrop'],
  ['prompt dialog', async (pg) => { await pg.evaluate(() => { DCS.app.ui.prompt(DCS.app.t('tab_rename'), 'Circuit 1'); }); }, '.dlg-backdrop'],
  ['results panel, paused', async (pg) => { await example(pg, 'divider'); await pg.evaluate(() => DCS.app.ui.showTab('results', true)); }, '#side'],
  ['results panel, running', async (pg) => { await load(pg, RLC); await pg.evaluate(() => DCS.app.ui.showTab('results', true)); }, '#side'],
  ['element panel, square source', async (pg) => { await load(pg, RLC); await select(pg, 'V1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  ['element panel, clocked switch', async (pg) => { await example(pg, 'bucksync'); await select(pg, 'S1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  ['element panel, switch that follows another', async (pg) => { await example(pg, 'hbridge'); await select(pg, 'S2'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  // (a switch worked by a voltage: the SPWM inverter; its threshold found from the ±15 V of the comparator, the
  // switches as the comparator says, no fault)
  ['element panel, switch worked by a voltage', async (pg) => {
    await example(pg, 'spwm'); await select(pg, 'S2'); await pg.evaluate(() => DCS.app.ui.showTab('props', true));
    const bad = await pg.evaluate(() => {
      const a = DCS.app, C = DCS.comp, S2 = a.circuit.comps.find(c => c.name === 'S2'), S1 = a.circuit.comps.find(c => c.name === 'S1'), o = C.vthOf.get(S2.id);
      if (!o || !o.found || o.lo !== -15 || o.hi !== 15 || o.th !== 0) return 'threshold ' + JSON.stringify(o);
      if (a.issues().length) return 'issues: ' + a.issues().map(i => i.text).join(' | ');
      const r = a.result, u = r && r.ok && r.el[a.circuit.comps.find(c => c.name === 'U1').id];
      if (!u) return 'no solution';
      if ((r.el[S1.id].state === 'on') !== (u.vout > 0) || (r.el[S2.id].state === 'on') !== (u.vout < 0)) return 'switches against the comparator';
      return '';
    });
    if (bad) throw new Error(bad);
  }, '#side'],
  ['element panel, transistor', async (pg) => { await example(pg, 'bjtclip'); await pg.evaluate(() => { const s = DCS.app.circuit.sweep; if (s) delete DCS.app.circuit.sweep; DCS.app.commit && DCS.app.circuitChanged(); }); await select(pg, 'Q1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  // (one component of every kind, and the variants that change the panel: its fields, lists and sliders)
  ['element panel, every kind of component', async (pg) => {
    const kinds = await pg.evaluate(() => Object.keys(DCS.comp.TYPES).map(k => [k, {}]));
    for (const v of [['vsource', { wave: 'sine' }], ['vsource', { wave: 'square' }], ['isource', { wave: 'tri' }], ['vsource', { wave: 'saw' }], ['switch', { drive: 'clk' }], ['spdt', { drive: 'clk' }], ['switch', { drive: 'volt' }], ['spdt', { drive: 'volt', th: 'set' }]]) kinds.push(v);
    const found = [];
    for (const [k, props] of kinds) {
      const ok = await pg.evaluate(([k, props]) => {
        const a = DCS.app;
        // (a logic block goes on a digital sheet, an AC source on an electrotechnics one)
        const dig = !!DCS.comp.TYPES[k].digital, pw = !!DCS.comp.TYPES[k].power;
        try { a.loadCircuit(Object.assign(DCS.examples.make({ c: [[k, 'X1', 6, 4, 0, props]].concat(dig ? [] : [['ground', '', 6, 9, 0]]), w: [] }), dig ? { kind: 'digital' } : pw ? { kind: 'power' } : {}), { fit: true }); } catch (e) { return false; }
        const c = a.circuit.comps[0];
        if (!c) return false;
        a.select([c.id]); a.ui.showTab('props', true);
        return true;
      }, [k, props]);
      if (!ok) continue;
      await pg.waitForTimeout(120);
      for (const f of await pg.evaluate(audit, '#side')) { f.text = '[' + k + (props.wave || props.drive ? ' ' + (props.wave || props.drive) : '') + '] ' + f.text; found.push(f); }
    }
    return found;
  }, '#side'],
  ['thevenin panel', async (pg) => { await example(pg, 'divider'); await pg.evaluate(() => DCS.app.ui.showTab('thev', true)); }, '#side'],
  ['selection bar', async (pg) => { await load(pg, RLC); await pg.evaluate(() => document.getElementById('side').classList.remove('open')); await select(pg, 'R1'); }, 'body'],
  ['quick slider, square source', async (pg) => { await load(pg, RLC); await pg.evaluate(() => { document.getElementById('side').classList.remove('open'); DCS.app.ui.showQuick(DCS.app.circuit.comps.find(c => c.name === 'V1')); }); }, 'body'],
  ['oscilloscope, 3 curves', async (pg) => { await load(pg, scope([['C1', 'v'], ['V1', 'v'], ['L1', 'v']])); }, 'body'],
  ['oscilloscope, V I P', async (pg) => { await load(pg, scope([['C1', 'v'], ['C1', 'i'], ['C1', 'p']])); }, 'body'],
  // the cursors A and B: taken by their tab they move, and the present instant does not; ‹ › go to the next
  // maximum; the box fits, with one curve and with several
  ['cursors on the oscilloscope', async (pg) => {
    await load(pg, scope([['C1', 'v'], ['C1', 'i']]));
    await pg.waitForTimeout(300);
    await pg.evaluate(() => { DCS.app.sim.setMode && DCS.app.sim.setMode('ss'); DCS.app.ui.cursors.toggle(true); });
    await pg.waitForTimeout(500);
    // (the simulation runs with the clock: on a slow or busy machine it has fewer instants after the same wait, and
    // the file checked below was a few lines short of its hundred; so wait for them before the time is stopped)
    await pg.waitForFunction(() => { const f = DCS.app.ui.curvesFile(); return !!f && f.text.split('\r\n').length >= 120; }, null, { timeout: 10000 }).catch(() => {});
    const at = await pg.evaluate(() => { const e = [...document.querySelectorAll('.swmon .curtab[data-cursor=a]')].find((x) => x.offsetParent); if (!e) return null; const r = e.getBoundingClientRect(); DCS.comp.wave.paused = true; return { x: r.x + r.width / 2, y: r.y + r.height / 2, a: DCS.app.ui.cursors.state.a, t: DCS.comp.wave.t }; });
    if (!at) throw new Error('no tab A on the plot');
    await pg.mouse.move(at.x, at.y); await pg.mouse.down(); await pg.mouse.move(at.x + 30, at.y, { steps: 3 }); await pg.mouse.up();
    const bad = await pg.evaluate((at) => {
      const cu = DCS.app.ui.cursors, w = document.querySelector('.swmon'), b = cu.box, out = [];
      if (!(cu.state.a > at.a + 0.02)) out.push('the tab does not follow the pointer');
      if (DCS.comp.wave.t !== at.t) out.push('the present instant moved with the cursor');
      if (b.scrollWidth > b.clientWidth + 1) out.push('the box of the cursors is too wide');
      for (const e of b.querySelectorAll('.curv, .curd')) if (e.scrollWidth > e.clientWidth + 1) out.push('a reading is cut: ' + e.textContent);
      if (!/^A\tt = /.test(cu.text())) out.push('no reading: ' + cu.text());
      const f = DCS.app.ui.curvesFile(), L = f && f.text.split('\r\n'), T = L && L.slice(1).map((l) => +l.split(',')[0]);
      if (!f || !f.time || L.length < 100 || !/^"t \[s\]"/.test(L[0])) out.push('no file of the curves');
      else if (T.some((t, k) => k > 1 && Math.abs(t - T[k - 1] - (T[1] - T[0])) > 1e-6 * T[T.length - 1])) out.push('the step of the file is not constant');
      return out.join(' · ');
    }, at);
    await pg.evaluate(() => { DCS.comp.wave.paused = false; });
    if (bad) throw new Error(bad);
  }, 'body'],
  ['cursors, one curve', async (pg) => { await load(pg, scope([['C1', 'v']])); await pg.waitForTimeout(400); await pg.evaluate(() => DCS.app.ui.cursors.sync()); }, 'body'],
  // the same on a curve against a value (DC sweep): a family on a logarithmic axis; then its input and its output
  // together, where a phone has no room for the reading; and unditas, which is told how to draw it
  ['cursors on a sweep', async (pg) => {
    await sweepOf(pg, true); await pg.evaluate(() => DCS.app.ui.cursors.toggle(true)); await pg.waitForTimeout(500);
    const at = await pg.evaluate(() => { const e = [...document.querySelectorAll('.swmon .curtab[data-cursor=a]')].find((x) => x.offsetParent); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, a: DCS.app.ui.cursors.state.a }; });
    if (!at) throw new Error('no tab A on the sweep');
    await pg.mouse.move(at.x, at.y); await pg.mouse.down(); await pg.mouse.move(at.x + 30, at.y, { steps: 3 }); await pg.mouse.up();
    const bad = await pg.evaluate((at) => {
      const cu = DCS.app.ui.cursors, b = cu.box, out = [], x = cu.text();
      if (!(cu.state.a > at.a + 0.02)) out.push('the tab does not follow the pointer');
      if (b.scrollWidth > b.clientWidth + 1) out.push('the box of the cursors is too wide');
      for (const e of b.querySelectorAll('.curv, .curd')) if (e.scrollWidth > e.clientWidth + 1) out.push('a reading is cut: ' + e.textContent);
      if (!/^A\tRC = /.test(x) || !/Δy\/Δx = /.test(x) || /1\/Δ/.test(x)) out.push('wrong reading: ' + x);
      return out;
    }, at);
    if (bad.length) throw new Error(bad.join(' · '));
  }, 'body'],
  ['cursors, input and output together', async (pg) => {
    await sweepOf(pg, false); await pg.evaluate(() => DCS.app.ui.cursors.toggle(true)); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => [document.querySelector('.sw-cur').offsetParent !== null, /^A\tt = /.test(DCS.app.ui.cursors.text()), DCS.app.ui.isDocked()]);
    if (r[0] !== r[2] || r[1] !== r[2]) throw new Error('button, reading, room for them: ' + r);
  }, 'body'],
  ['unditas, a sweep', async (pg) => {
    await sweepOf(pg, true);
    const n = await pg.evaluate(() => { DCS.app.ui.cursors.toggle(false); window.__op = 0; const o = window.open; window.open = () => { window.__op++; return null; }; DCS.app.ui.menuAct.unditas(); const before = window.__op, say = document.querySelector('#mbox').textContent; document.querySelector('#mbox [data-act=undgo]').click(); const after = window.__op; window.open = o; const no = !!document.querySelector('#mbox [data-act=undcsv]'); DCS.app.ui.menuAct.unditas(); return [before, after, /RC/.test(say), no]; });
    if (n.join() !== '0,1,true,true') throw new Error('the window, then the tab: ' + n);
  }, '#mbox'],
  ['unditas, already open in another tab', async (pg) => { await load(pg, scope([['C1', 'v']])); await pg.waitForTimeout(300); await pg.evaluate(() => BQ.unditas.elsewhere('Filtre_RC_passe-bas_sweep.csv')); }, '#mbox'],
  ['unditas refused by the browser', async (pg) => {
    await load(pg, scope([['C1', 'v']])); await pg.waitForTimeout(400);
    await pg.evaluate(() => { DCS.app.ui.cursors.toggle(false); const o = window.open; window.open = () => null; DCS.app.ui.menuAct.unditas(); window.open = o; });
    const ok = await pg.evaluate(() => { const b = document.querySelector('#mbox [data-act=undcsv]'); return !!b && DCS.app.modalOpen(); });
    if (!ok) throw new Error('nothing said, and no file offered');
  }, '#mbox'],
  // the curves as a file: the window with CSV, PNG and SVG; the file has every quantity, by component
  ['export window', async (pg) => {
    await sweepOf(pg, true);
    await pg.evaluate(() => DCS.app.ui.cursors.toggle(false));
    await pg.click('.swmon .sw-csv');
    const r = await pg.evaluate(() => {
      const f = DCS.app.ui.curvesFile(() => {}), first = f.text.split(/\r?\n/)[0], names = DCS.app.circuit.comps.filter((c) => c.type !== 'ground').map((c) => c.name);
      return [document.querySelectorAll('#mbox .expk input[type=radio]').length || document.querySelectorAll('#mbox [name]').length, names.filter((n) => !first.includes(n + '.')).join(), /^<svg/.test(DCS.app.ui.plotPicture('svg').text || DCS.app.ui.plotPicture('svg'))];
    });
    if (r[0] < 3 || r[1] || !r[2]) throw new Error('formats, components missing in the file, picture: ' + JSON.stringify(r));
  }, '#mbox'],
  // a plot of a DC sweep that is closed is kept, also when the page is loaded again, and comes back whole
  ['a closed sweep comes back', async (pg) => {
    await sweepOf(pg, true);
    const now = () => pg.evaluate(() => { const s = JSON.parse(JSON.stringify(DCS.app.circuit.sweep)); const off = !!s.off; delete s.off; return [off, !document.querySelector('.swmon').hidden, JSON.stringify([s.x.key, s.x.from, s.x.to, !!s.x.log, s.ys, s.f || null])]; });
    const a = await now();
    await pg.evaluate(() => DCS.app.ui.cursors.toggle(false));
    await pg.evaluate(() => document.querySelector('.swmon .mon-head').lastElementChild.click());
    const b = await now();
    await pg.evaluate(() => { const o = DCS.app.parse ? DCS.app.parse(JSON.stringify(DCS.app.circuit)) : JSON.parse(JSON.stringify(DCS.app.circuit)); DCS.app.loadCircuit(o); });
    const big = await pg.isVisible('#layCtl [data-lay=side]'), hint = await pg.isVisible('#plotShow');
    await pg.click(big ? '#layCtl [data-lay=side]' : '#plotShow');
    await pg.waitForTimeout(400);
    const c = await now();
    const cut = await pg.evaluate(() => { const e = document.querySelector('.swmon .mon-title'); return e.scrollWidth > e.clientWidth + 1 ? e.textContent + ' ' + e.clientWidth + '/' + e.scrollWidth : ''; });
    if (cut) throw new Error('the title of the plot is cut: ' + cut);
    if (a[0] || !a[1] || !b[0] || b[1] || c[0] || !c[1] || c[2] !== a[2] || hint === big) throw new Error('open, closed, back: ' + JSON.stringify([a, b, c, big, hint]));
  }, 'body'],
  // the report (PDF): its window, the editor of the notes, the pages of three kinds of sheet
  ['report window', async (pg) => { await example(pg, 'rlc'); await pg.evaluate(() => { DCS.app.openInTab(DCS.examples.get('divider'), 'two'); DCS.app.ui.menuAct.report(); }); await pg.waitForTimeout(200); if (!await pg.evaluate(() => [...document.querySelectorAll('#mbox .pp-in')].length === 3 && [...document.querySelectorAll('#mbox .pp-in')].every((e) => e.offsetHeight === 0))) throw new Error('the three parts are not folded'); }, '#mbox'],
  ['report window, everything ticked', async (pg) => { await aiTabs(pg); await example(pg, 'rlc'); await pg.evaluate(() => DCS.app.newTab()); await example(pg, 'divider'); await pg.evaluate(() => { DCS.app.ui.menuAct.report(); for (const k of ['ppHead', 'ppAns', 'ppMulti']) document.getElementById(k).click(); }); await pg.waitForTimeout(200); if (!await pg.evaluate(() => [...document.querySelectorAll('#mbox .pp-in')].every((e) => e.offsetHeight > 0))) throw new Error('a ticked part stays folded'); }, '#mbox'],
  ['notes of the report', async (pg) => {
    await notes(pg); await pg.evaluate(() => BQ.paper.edit());
    await pg.waitForTimeout(500);
    const n = await pg.evaluate(() => DCS.app.circuit.comps.length);
    await pg.click('#ppDoc p:last-child'); await pg.keyboard.type('rv dc'); await pg.keyboard.press('Backspace'); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => [DCS.app.circuit.comps.length, /rv d</.test(BQ.app.S.model.paper.html), DCS.app.tool]);
    if (r[0] !== n || !r[1] || r[2] !== 'select') throw new Error('what is typed in the notes reaches the circuit, or is not kept: ' + r);
  }, '#mbox'],
  /* The equation tool (js/eqhost.js; the window is the one of Bloquitos): empty, with its examples; the values of a circuit
   * to load, a result put in a component, undone with the circuit; a range; kept with its tab, in its file and in a copy. */
  ['equations: empty', async (pg) => {
    await example(pg, 'divider'); await pg.evaluate(() => { BQ.app.S.model.eq = undefined; BQ.eqtool.open(); }); await pg.waitForTimeout(200);
    if (await pg.locator('#eqUs [data-eqx]').count() !== 8) throw new Error('not the eight examples of circuits');
  }, '#mbox'],
  ['equations: the values to load', async (pg) => { await example(pg, 'bjtclip'); await pg.evaluate(() => { BQ.app.S.model.eq = { sheets: [{ text: 'RC = 1 [kΩ]', name: 'Polarisation du transistor et choix des résistances' }], at: 0 }; BQ.eqtool.open(); document.getElementById('eqLb').click(); }); await pg.waitForTimeout(200); }, '#mbox', async (pg) => { await pg.evaluate(() => { BQ.app.S.model.eq = undefined; }); }],
  ['equations: results, one put in the circuit', async (pg) => {
    await example(pg, 'divider');
    await pg.evaluate(() => { BQ.app.S.model.eq = { sheets: [{ text: 'k = 11\nk = 1 + R2/R1\nR1 + R2 = 110 [kΩ]\nRx = 3*R1\nC9 = 1/(2*pi*R1*1000) ', unit: { R1: 'kΩ' } }], at: 0 }; BQ.eqtool.open(); }); await pg.waitForTimeout(250);
    const bad = await pg.evaluate(async () => {
      const a = DCS.app, R = (n) => a.circuit.comps.find((c) => c.name === n).props.R, was = R('R2'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const b = [...document.querySelectorAll('#eqUs button')].find((x) => /R2$/.test(x.textContent)); if (!b) return 'no button for R2';
      b.click(); if (Math.abs(R('R2') - 1e5) > 1) return 'R2 was not changed: ' + R('R2');
      if (!/100 kΩ/.test(document.getElementById('eqBs').textContent)) return 'the change is not said';
      a.undo(); if (R('R2') !== was) return 'undo did not bring R2 back';
      const s = document.querySelector('#eqUs select.eqto'); if (!s) return 'no list for Rx';
      s.value = 'R1'; s.dispatchEvent(new Event('change', { bubbles: true })); if (Math.abs(R('R1') - 3e4) > 1) return 'Rx was not put in R1: ' + R('R1');
      // typed, undone with the keyboard; what is written is kept with the tab
      const f = document.getElementById('eqTx'), t0 = f.value; f.focus(); f.value = t0 + '\nz = 2'; f.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' })); await wait(160);
      if (!/z = 2/.test(a.tabs[a.tabIdx].eq.sheets[0].text) || !/z = 2/.test(localStorage.getItem('dcs.tabs'))) return 'the sheet is not kept';
      f.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true })); await wait(160); if (f.value !== t0) return 'Ctrl+Z in the sheet';
      // a copy of the tab has the sheet; the file too
      const k = a.tabIdx, n = a.tabs.length; a.dupTab(k); const e = a.tabs[a.tabIdx].eq; if (!e || e === a.tabs[k].eq || e.sheets[0].text !== t0) return 'the copy of the tab has not the sheet';
      let file = null; const dl = a.deliver; a.deliver = (x) => { file = x; }; a.saveFile(); a.deliver = dl; const o = JSON.parse(await file.text()); if (!o.eq || o.eq.sheets[0].text !== t0) return 'the file has not the sheet';
      a.tabs[a.tabIdx].eq = undefined; a.loadCircuit({ comps: [], wires: [] }); await a.closeTab(a.tabIdx); a.switchTab(k); if (a.tabs.length !== n) return 'the copy is not closed';
      return '';
    });
    if (bad) throw new Error(bad);
  }, '#mbox'],
  ['equations: an example with a range', async (pg) => { await example(pg, 'divider'); await pg.evaluate(() => { BQ.app.S.model.eq = undefined; BQ.eqtool.open(); document.querySelector('[data-eqx="2"]').click(); document.querySelector('.eqd').open = true; }); await pg.waitForTimeout(250); }, '#mbox'],
  ['notes of the report, an equation', async (pg) => { await pg.evaluate(() => BQ.paper.edit()); await pg.waitForTimeout(200); await pg.click('#ppEq'); await pg.waitForFunction(() => !document.querySelector('#ppEqp').hidden && document.querySelector('#ppPal .katex'), null, { timeout: 8000 }); await pg.waitForTimeout(700); }, '#ppEqp'],
  ['report, its pages', async (pg) => {
    await aiTabs(pg); await example(pg, 'rlc'); await notes(pg);
    const r = await pg.evaluate(async () => {
      const A = DCS.app, out = [], html = BQ.app.S.model.paper.html, url = await A.shareLink(), H = document.getElementById('report'), pr = window.print, sh = BQ.report.shares;
      const saved = JSON.parse(localStorage.getItem('dcs.tabs'));
      if (!/Part one/.test(JSON.stringify(saved))) out.push('the notes are not saved with the tab');
      const at = A.tabIdx; await A.openShared(url); if (!A.circuit.comps.length || BQ.app.S.model.paper) out.push('the link does not open, or carries the notes'); A.switchTab(at);
      window.print = () => {}; BQ.report.shares = () => false;
      const home = A.tabIdx, tabs = [home];
      for (const k of ['rcsquare', 'dfulladd', 'pwunbal']) { A.openInTab(DCS.examples.get(k), k); tabs.push(A.tabIdx); await new Promise((q) => setTimeout(q, 300)); }
      A.switchTab(home);
      await BQ.report.run({ head: { title: 'Work 1', names: 'A, B' }, ans: html, tabs });
      const P = [...H.querySelectorAll('.rp-page')], T = H.textContent;
      if (A.tabIdx !== home) out.push('another tab is left open');
      if (P.length < 5) out.push(P.length + ' pages');
      if (!/Work 1/.test(T) || !/Part one/.test(T) || H.querySelectorAll('.pp-bx').length !== 1) out.push('title or notes missing');
      if (H.querySelectorAll('svg.rp-qr').length !== 4) out.push(H.querySelectorAll('svg.rp-qr').length + ' QR codes');
      if (H.querySelectorAll('img').length < 5) out.push(H.querySelectorAll('img').length + ' pictures');
      if (/NaN|undefined|\brp_|\bp_[a-z]/.test(T)) out.push('raw text: ' + T.match(/.{12}(NaN|undefined|\brp_|\bp_[a-z]).{12}/));
      for (const p of P) for (const e of p.querySelectorAll('img, table, svg.tri-svg')) { const a = p.getBoundingClientRect(), b = e.getBoundingClientRect(); if (a.width && (b.right > a.right || b.bottom > a.bottom || b.left < a.left)) out.push('out of the page: ' + e.outerHTML.slice(0, 60)); }
      H.innerHTML = ''; H.className = ''; document.body.classList.remove('rp-printing'); window.print = pr; BQ.report.shares = sh;
      return out;
    });
    if (r.length) throw new Error(r.join('; '));
  }, 'body', async (pg) => { await aiTabs(pg); await pg.evaluate(() => { BQ.app.S.model.paper = BQ.paper.blank(); }); }],
  ['oscilloscope, full screen', async (pg) => { await load(pg, scope([['C1', 'v'], ['C1', 'i'], ['C1', 'p']])); await pg.waitForTimeout(300); await pg.evaluate(() => [...document.querySelectorAll('.swmon .mon-head button')].find(b => b.textContent === '⤢').click()); }, '.swmon'],
  ['sweep window with its settings', async (pg) => { await example(pg, 'bjtclip'); await pg.evaluate(() => { DCS.app.LS.set('dcs.swCompact', '0'); DCS.app.circuitChanged(); }); }, '.swmon', async (pg) => { await pg.evaluate(() => DCS.app.LS.set('dcs.swCompact', '')); }],
  // digital sheets: the microcontroller, the + menu, the panel of a ROM and of a number, the truth table, the
  // timing diagram, a sheet with faults
  ['digital sheet, microcontroller', async (pg) => { await example(pg, 'dmicro'); await pg.evaluate(() => document.getElementById('side').classList.remove('open')); }, 'body'],
  ['digital sheet, + menu', async (pg) => { await click(pg, '#tabAdd'); await pg.waitForTimeout(100);
    if (await pg.evaluate(() => { const L = [...document.querySelectorAll('#tabMenu button')]; return L.length !== 3 || L.some((b) => !b.querySelector('svg')); })) throw new Error('a line of the + menu without the icon of its kind'); }, 'body', async (pg) => { await pg.evaluate(() => { document.getElementById('tabMenu').hidden = true; }); }],
  ['digital element panel, ROM', async (pg) => { await example(pg, 'dmicro'); await select(pg, 'Instructions ROM'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  ['digital element panel, number and splitter', async (pg) => {
    const found = [];
    for (const [ex, name] of [['dcounter', 'V'], ['dmicro', 'SP2'], ['dmicro', 'MUX1'], ['dmicro', 'REG']]) {
      await example(pg, ex); await select(pg, name); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); await pg.waitForTimeout(120);
      for (const f of await pg.evaluate(audit, '#side')) { f.text = '[' + name + '] ' + f.text; found.push(f); }
    }
    return found;
  }, '#side'],
  ['digital wire panel', async (pg) => { await example(pg, 'dmicro'); await pg.evaluate(() => { const a = DCS.app; a.select([a.circuit.wires[5].id]); a.ui.showTab('props', true); }); }, '#side'],
  ['digital results, truth table', async (pg) => { await example(pg, 'dfulladd'); await pg.evaluate(() => DCS.app.ui.showTab('results', true)); }, '#side'],
  ['digital results, memory', async (pg) => { await example(pg, 'dmicro'); await pg.evaluate(() => DCS.app.ui.showTab('results', true)); }, '#side'],
  ['digital timing diagram', async (pg) => { await example(pg, 'dcounter'); await pg.evaluate(() => { document.getElementById('side').classList.remove('open'); for (let k = 0; k < 5; k++) DCS.app.digStep(); }); }, 'body'],
  // (docked on the right edge of a large screen, in a column of its own; a phone gives it a fixed place anyway)
  ['digital timing diagram, docked', async (pg) => {
    await example(pg, 'dcounter');
    await pg.evaluate(() => { const a = DCS.app; if (!a.circuit.chrono) a.digSet('chrono', 1); for (let k = 0; k < 5; k++) a.digStep(); });
    await pg.waitForTimeout(250);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, w = a.ui.digi.win, large = a.ui.isDocked();
      if (w.hidden) return 'the diagram is not shown';
      if (large !== w.classList.contains('pinned')) return large ? 'not docked on a large screen' : 'docked on a small screen';
      if (!large) return '';
      const r = w.getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect();
      return r.width < 200 || (r.left < s.right - 1 && r.top < s.bottom - 1) ? 'the docked diagram is over the circuit area' : '';
    });
    if (bad) throw new Error(bad);
  }, 'body', async () => {}],
  // (no floating value slider on a digital sheet, whichever way it is asked for: a long press, the tab coming back)
  ['digital sheet, no value slider', async (pg) => {
    await example(pg, 'dfulladd');
    const bad = await pg.evaluate(() => {
      const a = DCS.app, T = DCS.comp.TYPES, out = [];
      for (const k in T) if (T[k].digital && a.sliderKey({ type: k, props: DCS.comp.defaults(k) })) out.push(k);
      for (const c of a.circuit.comps) a.ui.showQuick(c);
      const q = document.querySelector('.qslider');
      if (q && !q.hidden && q.checkVisibility()) out.push('slider shown');
      return out.join(', ');
    });
    if (bad) throw new Error('value slider on a digital sheet: ' + bad);
  }, 'body'],
  ['digital sheet with faults', async (pg) => { await pg.evaluate(() => { const a = DCS.app; a.loadCircuit(Object.assign(DCS.examples.make({ c: [['din', 'A', 2, 2, 0, { bits: 4 }], ['dand', 'G1', 10, 3, 0], ['dadd', 'ADD1', 10, 10, 0], ['dout', 'S', 18, 3, 0]], w: [[[4, 2], [8, 2]], [[12, 3], [16, 3]]] }), { kind: 'digital' }), { fit: true }); a.ui.showTab('results', true); }); }, '#side'],
  // (two outputs drawn onto the wire of a 2-bit input: the fault card offers the splitter; pressed, it is put in)
  ['digital fault with its repair', async (pg) => {
    await pg.evaluate((spec) => { const a = DCS.app; a.loadCircuit(Object.assign(DCS.examples.make(spec), { kind: 'digital' }), { fit: true }); a.ui.showTab('results', true); }, JOIN);
    if (!await pg.evaluate(() => { return [...document.querySelectorAll('#side .issue-fix .btn')].some((b) => b.checkVisibility()); })) throw new Error('no repair button on the fault card');
  }, '#side'],
  // (the first wire of a bus, one bit drawn to a 2-bit input: the same offer, on the card of the width)
  ['digital fault, first wire of a bus', async (pg) => {
    const spec = { c: JOIN.c, w: JOIN.w.filter((p, i) => i !== 2) };
    await pg.evaluate((spec) => { const a = DCS.app; a.loadCircuit(Object.assign(DCS.examples.make(spec), { kind: 'digital' }), { fit: true }); a.ui.showTab('results', true); }, spec);
    if (!await pg.evaluate(() => { return [...document.querySelectorAll('#side .issue-fix .btn')].some((b) => b.checkVisibility()); })) throw new Error('no repair button on the fault card');
    const left = await pg.evaluate(() => { const a = DCS.app; a.issues().find(i => i.fix).fix.run(); const c = a.circuit.comps.find(c => c.type === 'dsplit'); return a.issues().map(i => i.text).join(' / ') + (c && c.props.ranges === '0, 1' ? '' : ' (no splitter)'); });
    if (left) throw new Error('splitter not put in: ' + left);
  }, 'body'],
  ['digital sheet, splitter put in', async (pg) => {
    await pg.evaluate((spec) => { const a = DCS.app; a.loadCircuit(Object.assign(DCS.examples.make(spec), { kind: 'digital' }), { fit: true }); document.getElementById('side').classList.remove('open'); }, JOIN);
    const left = await pg.evaluate(() => { const a = DCS.app; a.issues().find(i => i.fix).fix.run(); a.fit(); return a.issues().map(i => i.text).join(' / ') + (a.circuit.comps.some(c => c.type === 'dsplit') ? '' : ' (no splitter)'); });
    if (left) throw new Error('splitter not put in: ' + left);
  }, 'body'],
  // (the oscilloscope docked in its column: voltages and currents each their plot, one under the other; the
  // square current through the inductor gives impulses of voltage, kept with every solution of their instant)
  ['oscilloscope docked, a plot per unit, impulses', async (pg) => {
    await pg.evaluate((spec) => { const a = DCS.app; a.loadCircuit(DCS.examples.make(spec), { fit: true }); a.commit(); }, IMPULSE);
    await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, w = a.ui.sweep.win, large = a.ui.isDocked();
      if (w.hidden) return 'the oscilloscope is not shown';
      const tb = a.sim.ss && a.sim.ss.table;
      if (!tb || !tb.some(s => s.res.imp && Math.abs(Math.abs(s.res.imp.el.c2.v) - 1.64e-3) < 1e-8)) return 'no impulse of 1.64 mV·s in the period';
      if (large !== w.classList.contains('pinned')) return large ? 'not docked on a large screen' : 'docked on a small screen';
      const panes = [...w.querySelectorAll('.sw-pane')].filter(p => !p.hidden);
      if (large && (panes.length !== 2 || panes.some(p => p.clientHeight < 120))) return 'docked: ' + panes.map(p => p.clientHeight).join(' / ') + ' px of plots, two of 120 px at least expected';
      if (panes.length > 1 && panes.some(p => p.clientHeight < 120)) return 'plots one under the other with ' + panes.map(p => p.clientHeight).join(' / ') + ' px';
      return '';
    });
    if (bad) throw new Error(bad);
  }, 'body', async () => {}],
  // electrotechnics sheets: the values worked out by hand for R–L in series at 230 V, then at 60 Hz
  ['power sheet, RL series at 230 V', async (pg) => {
    await power(pg, RLAC); await settle(pg);
    await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
    const bad = await pg.evaluate(() => {
      const a = DCS.app, pw = a.pw, out = [];
      if (!pw) return 'no RMS values';
      const id = (n) => a.circuit.comps.find(c => c.name === n).id, near = (x, y, tol) => Math.abs(x - y) <= tol * Math.abs(y);
      const L = pw.el[id('L1')], R = pw.el[id('R1')], V = pw.el[id('V1')];
      // I = 230 / √(10² + 10²) = 16.26 A; P = R·I² = 2645 W; Q = X·I² = 2645 var; cos φ = 0.707
      if (!near(V.I, 16.263, 0.003)) out.push('I = ' + V.I);
      if (!near(R.P, 2645.0, 0.003) || !near(L.Q, 2645.0, 0.003) || L.P !== 0) out.push('P, Q = ' + R.P + ', ' + L.Q + ', ' + L.P);
      if (!near(V.P, 2645.0, 0.003) || !near(V.cosphi, 0.7071, 0.002)) out.push('source ' + V.P + ' ' + V.cosphi);
      return out.join('; ');
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  ['power sheet, 60 Hz', async (pg) => {
    await power(pg, RLAC); await settle(pg);
    await pg.evaluate(() => DCS.app.setNet({ V: 220, U: 380, f: 60 }));
    await pg.waitForTimeout(200); await settle(pg);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, L = a.pw && a.pw.el[a.circuit.comps.find(c => c.name === 'L1').id], V = a.circuit.comps.find(c => c.name === 'V1');
      if (!L || Math.abs(L.Z.X - 12) > 0.03) return 'X_L at 60 Hz = ' + (L && L.Z.X);
      if (V.props.Vrms !== 220 || V.props.f !== 60) return 'the source did not follow the network: ' + JSON.stringify(V.props);
      return document.getElementById('pwNet').textContent.indexOf('60') < 0 ? 'chip not updated' : '';
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  ['power element panel, inductor', async (pg) => { await power(pg, RLAC); await settle(pg); await select(pg, 'L1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  ['power element panel, source', async (pg) => { await power(pg, RLAC); await settle(pg); await select(pg, 'V1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  ['power results, balance', async (pg) => { await power(pg, RLAC); await settle(pg); await pg.evaluate(() => DCS.app.ui.showTab('results', true)); }, '#side'],
  // the triangles of the powers and of the impedances: a view of the window of the plots; those of the selection,
  // from the bar of the selection (the tab of the panel that held them is gone)
  ['power triangles, selection', async (pg) => {
    await power(pg, RLAC); await settle(pg);
    await pg.evaluate(() => { const a = DCS.app; a.select(a.circuit.comps.filter(c => c.type !== 'acv').map(c => c.id)); a.ui.update(); });
    await click(pg, '#selbar [data-act=thev]'); await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, s = a.circuit.sweep, w = a.ui.sweep.win;
      if (!s || !/r/.test(s.pv || '') || !Array.isArray(s.tr) || s.tr.length !== 2) return 'the view did not open: ' + JSON.stringify(s);
      if (w.hidden || w.querySelector('.sw-r').hidden) return 'the triangles are not shown';
      const r = a.ui.pw.triBoxes(s.tr);
      if (r.err || r.boxes.length !== 2) return 'boxes: ' + JSON.stringify(r).slice(0, 200);
      if (!/2[.,]6[45] kW/.test(r.boxes[0].sum) || !/14[.,]1 Ω/.test(r.boxes[1].sum)) return 'values: ' + r.boxes.map(b => b.sum).join(' | ');
      if (!document.querySelector('.tabs [data-tab=thev]').hidden || document.querySelector('.tabs [data-tab=phasor]')) return 'the tab of the panel is still there';
      return w.querySelectorAll('.sw-tri .sw-chip.on').length === 2 ? '' : 'the chips of the two elements are not on';
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  ['power triangles, wattmeter A–B', async (pg) => {
    await power(pg, RLAC); await settle(pg);
    // (as the person does it: the tool, A, a redraw, then B — A must survive the redraw)
    await pg.evaluate(() => { const a = DCS.app; a.select([]); a.setTool('port'); a.portPick([1, -4]); });
    await pg.waitForTimeout(200);
    const lostA = await pg.evaluate(() => { const a = DCS.app; a.circuitChanged(); return !(a.thev && a.thev.a && a.tool === 'port'); });
    if (lostA) throw new Error('A lost before B was picked');
    await pg.evaluate(() => { const a = DCS.app; a.portPick([4, 4]); document.getElementById('side').classList.remove('open'); });
    await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, s = a.circuit.sweep, w = a.ui.sweep.win;
      if (!s || s.tr !== 'ab' || !/r/.test(s.pv || '')) return 'the view did not open: ' + JSON.stringify(s);
      if (w.hidden || w.querySelector('.sw-r').hidden) return 'the triangles are not shown';
      if (!a.port || !a.port.look) return 'no arrow at A';
      const r = a.ui.pw.triBoxes('ab');
      if (r.err || !r.boxes.length) return 'A–B: ' + JSON.stringify(r).slice(0, 200);
      const fb = w.querySelector('.sw-tri [data-k=trflip]');
      if (!fb) return 'no button for the other side';
      fb.click();
      const r2 = a.ui.pw.triBoxes('ab');
      return r2.err || !r2.boxes.length ? 'the other side: ' + JSON.stringify(r2).slice(0, 200) : '';
    });
    if (bad) throw new Error(bad);
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.app.clearThevenin(); }); }],
  // the wattmeter A–B on two phases of a star of three 100 Ω: with the third phase connected it cuts no part off:
  // the reading (U·I·cos 30° = 800 W) and why, no triangles (they would show √3·R at −30°, the impedance of nothing).
  // The third phase taken away: R1 + R3 = 200 Ω. From a phase to the neutral, which is open: one phase of the
  // balanced star, 100 Ω; unbalanced, no impedance
  /* the window of the views keeps its shape (asked by Franco, 31/12/2026): the same header whatever the views shown,
   * one look for « on », the tools of the curves against time over them, the list of the signals in chips with
   * « + Add », one hint only when it is empty; and the triangles are right triangles (a leg at zero: said in words) */
  ['power views, one window whatever is shown', async (pg) => {
    await power(pg, RLAC); await settle(pg);
    const set = (pv, ys, tr) => pg.evaluate(([pv, ys, tr]) => { const a = DCS.app, id = (n) => a.circuit.comps.find(c => c.name === n).id;
      a.circuit.sweep = { x: null, t: 1, pv, ys: ys.map(([n, q], k) => ({ id: id(n), q, c: k })) }; if (tr) a.circuit.sweep.tr = tr.map(id); a.circuitChanged(); }, [pv, ys, tr || null]).then(() => pg.waitForTimeout(350));
    const look = () => pg.evaluate(() => {
      const w = DCS.app.ui.sweep.win, vis = (e) => !!e && e.checkVisibility();
      const head = w.querySelector('.mon-head');
      return { head: Array.from(head.children).filter(vis).map(e => e.className).join('|'), two: head.classList.contains('two'), title: w.querySelector('.mon-title').textContent,
        on: Array.from(w.querySelectorAll('.sw-views button.on'), b => b.dataset.pv + '=' + getComputedStyle(b).backgroundColor).join('|'),
        solo: w.querySelector('.sw-views').classList.contains('solo'),
        strip: vis(w.querySelector('.sw-tstrip')), tools: w.querySelectorAll('.sw-tstrip .sw-cur, .sw-tstrip .sw-lvb, .sw-tstrip .sw-tz').length,
        chips: Array.from(w.querySelectorAll('.sw-legend .sw-item.sig')).filter(vis).map(e => e.offsetHeight), add: vis(w.querySelector('.mon-head .sw-add')) && !w.querySelector('.mon-head .sw-add').disabled, none: Array.from(w.querySelectorAll('.sw-none')).filter(vis).length,
        accent: (() => { const c = w.querySelector('.sw-chip.on'); return c ? getComputedStyle(c).backgroundColor : ''; })() };
    });
    const VI = [['R1', 'v'], ['R1', 'i'], ['R1', 'p']], out = [];
    const multi = await pg.evaluate(() => !(window.innerWidth < 700 || window.innerHeight < 560));
    await set(multi ? 'tpr' : 'r', VI);
    const a = await look();
    for (const pv of multi ? ['t', 'tp', 'pr', 'r'] : ['t', 'p']) {
      await set(pv, VI);
      const b = await look();
      if (b.head !== a.head || b.two || b.title !== a.title) out.push('the header changes with the views (' + pv + '): ' + b.title + ' [' + b.head + '] / ' + a.title + ' [' + a.head + ']');
      if (b.strip !== pv.includes('t') || (b.strip && b.tools < 3)) out.push('the tools of the curves are not over them (' + pv + '): ' + b.strip + ' ' + b.tools);
      if (b.on.split('|').map(x => x.split('=')[0]).join('') !== pv) out.push('views on: ' + b.on + ' for ' + pv);
      if (pv !== 'r' && (b.chips.length !== 3 || b.chips.some(h => h > 34) || !b.add)) out.push('the list of the signals (' + pv + '): ' + JSON.stringify(b.chips) + ' add ' + b.add);
    }
    if (a.accent && a.on.split('|').some(x => x.split('=')[1] !== a.accent)) out.push('a view that is on does not look like a chip that is on: ' + a.on + ' / ' + a.accent);
    if (multi === a.solo) out.push('one view at a time: ' + a.solo + ' on a screen of ' + (multi ? 'several' : 'one'));
    // nothing plotted: one hint, and « + Add » puts the voltage and the current of an element
    await set(multi ? 'tp' : 'p', []);
    const e = await look();
    if (e.none !== 1 || !e.add) out.push('empty: ' + e.none + ' hints, add ' + e.add);
    await click(pg, '.swmon .mon-head .sw-add'); await pg.waitForTimeout(250);
    const menu = await pg.evaluate(() => Array.from(document.querySelectorAll('.swmenu:not([hidden]) .btn'), b => b.textContent));
    if (menu.length !== 3 || !menu.every(x => /^V\S+ (and|et|e) I\S+$/.test(x))) out.push('the menu of « + Add »: ' + menu.join(' | '));
    else { await click(pg, '.swmenu:not([hidden]) .btn'); await pg.waitForTimeout(350); const n = await pg.evaluate(() => DCS.app.circuit.sweep.ys.length); if (n !== 2) out.push('« + Add » put ' + n + ' curves'); }
    // the triangles: every load (R1 and L1 in series: P = Q), then the coil alone (no P: no triangle, in words)
    const tri = await pg.evaluate(() => {
      const a = DCS.app, id = (n) => a.circuit.comps.find(c => c.name === n).id, all = a.ui.pw.triBoxes(null), coil = a.ui.pw.triBoxes([id('L1')]), each = a.ui.pw.triBoxes(null, true);
      const T = all.boxes[0].tri, Z = all.boxes[1].tri, L = coil.boxes[0];
      return { ok: !!T && T.x > 0 && Math.abs(T.y / T.x - 1) < 0.01 && /^P /.test(T.xl) && /^Q /.test(T.yl) && /^S /.test(T.hl) && /45/.test(T.angle) && !!Z && /^Z /.test(Z.hl) && !all.boxes[0].vecs,
        coil: L.tri.x === 0 && L.tri.y > 0 && !!L.note && !L.tri.angle, many: all.many === false && each.boxes[0].tri.cx.length === 0 };
    });
    if (!tri.ok || !tri.coil || !tri.many) out.push('the triangles: ' + JSON.stringify(tri));
    if (out.length) throw new Error(out.join('; '));
  }, 'body'],
  /* the corrections of 30/12/2026 (Franco, a batch of captures): the crosses of the list take a signal away under a
   * real mouse; no cursors A | B on this sheet and a button « RMS · mean » that says what it is; the three views can
   * all be off; « Show the angles » and « Choose the reference 0° » with a menu that keeps the subscripts; the
   * triangles of the powers, of the impedances or both; A and B can be taken away; the phasors count from a cosine
   * (or a sine, a setting that travels with the circuit); no dashed line in the pictures; beside the circuit the
   * window takes the whole column and what does not fit scrolls under a bar that is seen */
  ['power views, the corrections of 30/12', async (pg) => {
    await pg.evaluate(() => DCS.app.LS.set('dcs.plotPos', 'side'));
    await power(pg, RLAC); await settle(pg);
    const out = [];
    const multi = await pg.evaluate(() => !(window.innerWidth < 700 || window.innerHeight < 560));
    const ALL = [['V1', 'v'], ['R1', 'v'], ['L1', 'v'], ['V1', 'i'], ['R1', 'i'], ['L1', 'i'], ['L1', 'p']];
    const set = (sw, n) => pg.evaluate(([sw, ys]) => { const a = DCS.app, id = (x) => a.circuit.comps.find(c => c.name === x).id;
      a.circuit.sweep = Object.assign({ x: null, t: 1, ys: ys.map(([m, q], k) => ({ id: id(m), q, c: k })) }, sw); a.circuitChanged(); }, [sw, ALL.slice(0, n || 4)]).then(() => pg.waitForTimeout(400));
    // the cross of the second signal, pressed with the mouse as a person does (the list was built again at every
    // refresh, and the click fell on a cross that was no longer there)
    for (const pv of multi ? ['t', 'tp', 'p'] : ['t', 'p']) {
      await set({ pv }, 3);
      const b = await pg.evaluate(() => { const e = document.querySelectorAll('.swmon .sw-item.sig .sw-del')[1]; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, at = document.elementFromPoint(x, y); return [x, y, !!at && (at === e || e.contains(at))]; });
      if (!b || !b[2]) { out.push('the cross of a signal is not reachable (' + pv + '): ' + JSON.stringify(b)); continue; }
      await pg.mouse.move(b[0], b[1]); await pg.waitForTimeout(60); await pg.mouse.down(); await pg.waitForTimeout(90); await pg.mouse.up(); await pg.waitForTimeout(350);
      const n = await pg.evaluate(() => DCS.app.circuit.sweep.ys.length);
      if (n !== 2) out.push('the cross of a signal, with the mouse (' + pv + '): ' + n + ' signals left of 3');
    }
    // the tools over the curves
    await set({ pv: 't' }, 3);
    const tools = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win, vis = (e) => !!e && e.checkVisibility(), lv = w.querySelector('.sw-lvb');
      return { cur: vis(w.querySelector('.sw-cur')), lv: vis(lv), txt: lv ? lv.textContent.trim() : '', svg: !!(lv && lv.querySelector('svg')) }; });
    if (tools.cur) out.push('the cursors A | B are offered on an electrotechnics sheet');
    if (!tools.lv || !tools.svg || !/RMS|Efficace/.test(tools.txt)) out.push('the button of the RMS and mean values: ' + JSON.stringify(tools));
    // the three views off: a line says so, a view comes back with its button
    await set({ pv: multi ? 'tpr' : 'p' }, 3);
    await pg.evaluate(() => { for (const b of Array.from(DCS.app.ui.sweep.win.querySelectorAll('.sw-views button.on'))) b.click(); });
    await pg.waitForTimeout(350);
    const none = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win, vis = (e) => !!e && e.checkVisibility(), nv = w.querySelector('.sw-noview');
      return { pv: DCS.app.circuit.sweep.pv, on: w.querySelectorAll('.sw-views button.on').length, hint: vis(nv) && nv.textContent.trim().length > 10, panes: Array.from(w.querySelectorAll('.sw-pane, .sw-tstrip, .sw-popt, .sw-tri')).filter(vis).length, shown: !w.hidden }; });
    if (none.pv !== 'n' || none.on || !none.hint || none.panes || !none.shown) out.push('the three views off: ' + JSON.stringify(none));
    await click(pg, '.swmon .sw-views button[data-pv="p"]'); await pg.waitForTimeout(350);
    const back = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win; return DCS.app.circuit.sweep.pv + '|' + (w.querySelector('.sw-p').checkVisibility() ? 1 : 0) + '|' + (w.querySelector('.sw-noview').checkVisibility() ? 1 : 0); });
    if (back !== 'p|1|0') out.push('a view put back after none: ' + back);
    // the options of the phasors: one height, the angles and their reference in words, a menu with subscripts
    await set({ pv: 'p' }, 4);
    const row = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win, vis = (e) => !!e && e.checkVisibility(), r = w.querySelector('.sw-popt');
      const hs = Array.from(r.querySelectorAll('.seg button, .btn')).filter(vis).map((e) => e.offsetHeight), cb = r.querySelector('input[data-k="pn"]'), rf = r.querySelector('.sw-ref'), rb = r.querySelector('.sw-refb');
      const fits = Array.from(r.children).filter(vis).every((e) => { const a = e.getBoundingClientRect(), b = r.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; });
      return { hs, cb: !!cb && cb.checked, lab: cb ? cb.parentNode.textContent.trim() : '', ref: vis(rf) ? rf.textContent.trim() : '', rb: vis(rb), fits, list: /∠/.test(w.querySelector('.sw-legend').textContent) }; });
    if (row.hs.length < 4 || new Set(row.hs).size !== 1) out.push('the controls of the phasors are not of one height: ' + row.hs.join(' '));
    if (!row.cb || row.lab.length < 8 || !/0\s?°/.test(row.ref) || !row.rb || !row.list) out.push('« Show the angles » and the reference: ' + JSON.stringify(row));
    if (!row.fits) out.push('an option of the phasors is out of its row (it must wrap, not hide)');
    // (the same with wider letters, as on the machine that publishes: the button of the reference stuck out of a
    // narrow column there, and nothing here said so)
    for (const pvw of multi ? ['tpr', 'p'] : ['p']) {
      await set({ pv: pvw }, 4);
      const wide = await pg.evaluate(async () => { const st = document.createElement('style'); st.textContent = '*{letter-spacing:.8px}'; document.head.appendChild(st);
        DCS.app.circuitChanged(); await new Promise((r) => setTimeout(r, 450));
        const w = DCS.app.ui.sweep.win, bad = [];
        for (const r of w.querySelectorAll('.sw-popt, .sw-tri')) { if (!r.checkVisibility()) continue; const b = r.getBoundingClientRect();
          for (const e of r.querySelectorAll('.btn, .seg, label, .sw-ref')) { if (!e.checkVisibility()) continue; const a = e.getBoundingClientRect(); if (a.left < b.left - 1 || a.right > b.right + 1 || a.right > innerWidth + 1) bad.push(e.className + ' ' + Math.round(a.left) + '–' + Math.round(a.right) + ' in ' + Math.round(b.left) + '–' + Math.round(b.right)); } }
        st.remove(); DCS.app.circuitChanged(); await new Promise((r) => setTimeout(r, 250));
        return bad; });
      if (wide.length) out.push('with wider letters (' + pvw + '), out of its row: ' + wide.slice(0, 3).join(' · '));
    }
    await click(pg, '.swmon .sw-popt .sw-refb'); await pg.waitForTimeout(250);
    const menu = await pg.evaluate(() => Array.from(document.querySelectorAll('.swmenu:not([hidden]) .btn'), (b) => b.innerHTML));
    /* a list that drops from its button (Franco, 30/12/2026: « queda raro que el dropdown genere unos botones lejos
     * del dropdown. no es mejor un buen drop down? »): under the button or over it, against it, one choice a line;
     * the source by its name, not « the sources » (« tenemos que explicitarlas »), the one in use ticked */
    const dd = await pg.evaluate(() => { const m = document.querySelector('.swmenu:not([hidden])'), b = Array.from(document.querySelectorAll('.swmon .sw-popt .sw-refb')).find((e) => e.checkVisibility()); if (!m || !b) return null;
      const r = m.getBoundingClientRect(), q = b.getBoundingClientRect(), bs = Array.from(m.querySelectorAll('button'), (e) => e.getBoundingClientRect());
      return { gap: Math.round(r.top >= q.bottom - 1 ? r.top - q.bottom : q.top - r.bottom), side: Math.round(Math.min(Math.abs(r.left - q.left), Math.abs(r.right - q.right))), lines: bs.every((a, k) => !k || a.top >= bs[k - 1].bottom - 1), inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
        on: Array.from(m.querySelectorAll('button.on'), (e) => e.textContent).join('|'), text: m.textContent, sub: (() => { const e = b.querySelector('sub'); return e ? getComputedStyle(e.parentNode).display : ''; })(), exp: b.getAttribute('aria-expanded') }; });
    if (!dd || dd.gap < 0 || dd.gap > 8 || dd.side > 2 || !dd.lines || !dd.inside) out.push('the list of the reference is not against its button, one choice a line: ' + JSON.stringify(dd));
    else if (!/^✓V\s?V1$/.test(dd.on.replace(/\s+/g, '')) || /sources|fuentes/i.test(dd.text.replace(/^(Sources|Fuentes)/i, '')) || dd.exp !== 'true') out.push('the list of the reference names the source in use: ' + JSON.stringify(dd));
    if (dd && /flex/.test(dd.sub)) out.push('the name on the button of the reference loses its subscript (it is laid out as boxes in a row)');
    if (menu.length !== 4 || !menu.every((h) => /<sub>/.test(h))) out.push('the menu of the reference: ' + menu.join(' | '));
    else {
      await pg.evaluate(() => Array.from(document.querySelectorAll('.swmenu:not([hidden]) .btn')).find((b) => /R1/.test(b.textContent)).click()); await pg.waitForTimeout(350);
      const r = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win, s = DCS.app.circuit.sweep; return { r: s.ys.map((y) => y.r || 0).join(''), b: w.querySelector('.sw-popt .sw-refb').innerHTML, li: w.querySelectorAll('.sw-legend .sw-item.sig')[1].textContent.replace(/\s+/g, ' '), open: !document.querySelector('.swmenu').hidden }; });
      if (r.r !== '0100' || !/<sub>R1<\/sub>/.test(r.b) || !/∠\s?0\s?°/.test(r.li) || r.open) out.push('the reference chosen in the menu: ' + JSON.stringify(r));
      // (and back to the source, by its name; Escape closes the list)
      await click(pg, '.swmon .sw-popt .sw-refb'); await pg.waitForTimeout(250);
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
      if (await pg.evaluate(() => !document.querySelector('.swmenu').hidden)) out.push('Escape does not close the list of the reference');
      await click(pg, '.swmon .sw-popt .sw-refb'); await pg.waitForTimeout(250);
      await pg.evaluate(() => Array.from(document.querySelectorAll('.swmenu:not([hidden]) .btn')).find((b) => /V1/.test(b.textContent)).click()); await pg.waitForTimeout(350);
      const r2 = await pg.evaluate(() => { const a = DCS.app, w = a.ui.sweep.win, s = a.circuit.sweep; return { r: s.ys.map((y) => y.r || 0).join(''), rs: s.rs === a.circuit.comps.find((c) => c.name === 'V1').id, b: w.querySelector('.sw-popt .sw-refb').innerHTML, li: w.querySelectorAll('.sw-legend .sw-item.sig')[0].textContent.replace(/\s+/g, ' ') }; });
      if (r2.r !== '0000' || !r2.rs || !/<sub>V1<\/sub>/.test(r2.b) || !/∠\s?0\s?°/.test(r2.li)) out.push('the source chosen as the reference: ' + JSON.stringify(r2));
    }
    await click(pg, '.swmon .sw-popt input[data-k="pn"]'); await pg.waitForTimeout(350);
    const hid = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win, rf = w.querySelector('.sw-popt .sw-ref'); return { pn: DCS.app.circuit.sweep.pn || 0, ref: !!rf && rf.checkVisibility(), list: /∠/.test(w.querySelector('.sw-legend').textContent) }; });
    if (hid.pn !== 1 || hid.ref || hid.list) out.push('the angles hidden: ' + JSON.stringify(hid));
    // no dashed line in the pictures of this sheet (the currents have an open arrowhead)
    if (multi) {
      await set({ pv: 'tp' }, 6);
      const svg = await pg.evaluate(() => { const p = DCS.app.ui.plotPicture('svg'); return p.text || p; });
      if (/stroke-dasharray="[^"0n]/.test(svg)) out.push('a dashed line in the picture of the curves and the phasors');
    }
    // the triangles: of the powers, of the impedances, or both; one at least
    await set({ pv: 'r' }, 3);
    const kinds = () => pg.evaluate(() => { const w = DCS.app.ui.sweep.win, s = DCS.app.circuit.sweep, cv = w.querySelector('.sw-r canvas');
      return (s.tk || '') + '|' + Array.from(w.querySelectorAll('.sw-tri .sw-kind input'), (c) => (c.checked ? 1 : 0)).join('') + '|' + (cv.dataset.kinds || '?'); });
    const k0 = await kinds();
    await click(pg, '.swmon .sw-tri input[data-k="tkz"]'); await pg.waitForTimeout(350);
    const k1 = await kinds();
    await click(pg, '.swmon .sw-tri input[data-k="tkp"]'); await pg.waitForTimeout(350);
    const k2 = await kinds();
    await click(pg, '.swmon .sw-tri input[data-k="tkp"]'); await pg.waitForTimeout(350);
    const k3 = await kinds();
    if (!/^\|11\|/.test(k0) || !/^p\|10\|/.test(k1) || !/^z\|01\|/.test(k2) || !/^\|11\|/.test(k3)) out.push('the kinds of triangles (both, powers, impedances, both): ' + [k0, k1, k2, k3].join('  '));
    if (!/\|pz$/.test(k0) || !/\|p$/.test(k1) || !/\|z$/.test(k2)) out.push('the triangles drawn do not follow the boxes: ' + [k0, k1, k2].join('  '));
    // A and B, then taken away from the same row
    await pg.evaluate(() => { const a = DCS.app; a.select([]); a.setTool('port'); a.portPick([1, -4]); a.portPick([4, 4]); document.getElementById('side').classList.remove('open'); });
    await pg.waitForTimeout(450);
    const ab1 = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win, x = w.querySelector('.sw-tri .sw-abx'); return (DCS.app.circuit.sweep.tr === 'ab' ? 1 : 0) + '|' + (x && x.checkVisibility() ? 1 : 0); });
    if (ab1 !== '1|1') out.push('A and B chosen, the button that takes them away: ' + ab1);
    else {
      await click(pg, '.swmon .sw-tri .sw-abx'); await pg.waitForTimeout(400);
      const ab2 = await pg.evaluate(() => { const a = DCS.app, w = a.ui.sweep.win; return (a.thev ? 1 : 0) + '|' + (a.port ? 1 : 0) + '|' + (a.circuit.sweep.tr === 'ab' ? 1 : 0) + '|' + (w.querySelector('.sw-tri .sw-abx') ? 1 : 0) + '|' + (w.querySelector('.sw-tri [data-k="trab"]') ? 1 : 0); });
      if (ab2 !== '0|0|0|0|0') out.push('A and B taken away: ' + ab2);
    }
    await pg.evaluate(() => DCS.app.setTool('select'));
    // the convention: a cosine (the source at 0° is at its peak at t = 0), or a sine; kept by a link
    const conv = () => pg.evaluate(() => { const a = DCS.app, id = a.circuit.comps.find((c) => c.name === 'V1').id, e = a.pw.el[id];
      return { ref: a.phaseRef(), ph: e.v1.ph, v0: DCS.power.uniform(a.pw.tab, a.pw.T, 0, (s) => s.res.el[id].v)[0], phi: e.phi }; });
    const c1 = await conv();
    if (c1.ref !== 'cos' || Math.abs(c1.ph) > 0.01 || Math.abs(c1.v0 - 230 * Math.SQRT2) > 0.5) out.push('the convention of a new sheet (a cosine, the source at its peak at t = 0): ' + JSON.stringify(c1));
    await pg.evaluate(() => DCS.app.setPhaseRef('sin')); await pg.waitForTimeout(200); await settle(pg); await pg.waitForTimeout(300);
    const c2 = await conv();
    if (c2.ref !== 'sin' || Math.abs(c2.ph) > 0.01 || Math.abs(c2.v0) > 0.5 || Math.abs(c2.phi - c1.phi) > 0.01) out.push('the sine convention: ' + JSON.stringify(c2));
    await set({ pv: 'n', tk: 'z' }, 3);
    const kept = await pg.evaluate(async () => { const a = DCS.app; await a.openShared(await a.shareLink()); return a.phaseRef() + '|' + a.circuit.sweep.pv + '|' + a.circuit.sweep.tk + '|' + (DCS.comp.wave.cos ? 1 : 0); });
    if (kept !== 'sin|n|z|0') out.push('kept by a link (sine, no view, impedances): ' + kept);
    await pg.evaluate(() => DCS.app.setPhaseRef('cos')); await pg.waitForTimeout(200); await settle(pg);
    const c3 = await conv();
    if (c3.ref !== 'cos' || Math.abs(c3.v0 - 230 * Math.SQRT2) > 0.5) out.push('back to the cosine: ' + JSON.stringify(c3));
    // beside the circuit: the whole column, and a bar that is seen over what scrolls
    const side = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win; return DCS.app.ui.plotPos() === 'side' && !!w.closest('.plot-dock'); });
    if (multi && side) {
      for (const [pv, n] of [['t', 7], ['pr', 7], ['tp', 3], ['tpr', 7]]) {
        await set({ pv }, n); await pg.waitForTimeout(300);
        const g = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win, d = w.closest('.plot-dock'), pl = w.querySelector('.sw-plots'), bar = Array.from(w.querySelectorAll('.sbar.v')).find((b) => !b.hidden);
          const br = bar ? bar.getBoundingClientRect() : null, th = bar ? getComputedStyle(bar.firstChild) : null;
          return { gap: Math.round(d.getBoundingClientRect().bottom - w.getBoundingClientRect().bottom), over: pl.scrollHeight - pl.clientHeight, bar: br ? [Math.round(br.width), Math.round(br.height)] : null, thumb: th ? th.backgroundColor : '', cut: Array.from(pl.querySelectorAll('.sw-pane')).filter((e) => e.checkVisibility()).map((e) => e.offsetHeight) }; });
        if (g.gap > 12) out.push('beside the circuit, ' + pv + ' with ' + n + ' signals: ' + g.gap + ' px of the column left empty under the window');
        if (g.cut.some((h) => h < 100)) out.push('beside the circuit, ' + pv + ': a view of ' + Math.min(...g.cut) + ' px');
        if (g.over > 1 && (!g.bar || g.bar[0] < 8 || g.bar[1] < 60 || /rgba\(0, 0, 0, 0\)|transparent/.test(g.thumb))) out.push('beside the circuit, ' + pv + ': ' + g.over + ' px to scroll and no bar that is seen: ' + JSON.stringify(g));
      }
    }
    if (out.length) throw new Error(out.join(' · '));
  }, 'body', async (pg) => { await pg.evaluate(() => { const a = DCS.app; if (a.power() && a.phaseRef() !== 'cos') a.setPhaseRef('cos'); a.LS.set('dcs.sinref', '0'); localStorage.removeItem('dcs.sinref'); a.LS.set('dcs.plotPos', ''); localStorage.removeItem('dcs.plotPos'); }); }],
  /* a large screen: the panel and the plots beside the circuit go down to the bottom of the window; the bar of
   * components stops at them (Franco, 30/12/2026: « que la barra lateral tenga precedencia », more room for the plots) */
  ['the panel and the plots over the bar of components', async (pg) => {
    await power(pg, RCRL, { f: 60, V: 230, U: 400 }); await settle(pg);
    const out = [];
    for (const pos of ['side', 'bottom']) {
      await pg.evaluate((pos) => { const a = DCS.app; a.LS.set('dcs.plotPos', pos); document.getElementById('side').classList.add('open');
        a.circuit.sweep = { x: null, t: 1, pv: 't', ys: [{ id: a.circuit.comps.find((c) => c.name === 'R1').id, q: 'v', c: 0 }] }; a.circuitChanged(); a.ui.placePlots(); }, pos);
      await pg.waitForTimeout(400);
      const g = await pg.evaluate(() => { if (!DCS.app.ui.isDocked()) return null; const r = (q) => { const e = document.querySelector(q), b = e.getBoundingClientRect(); return e.checkVisibility() ? { l: Math.round(b.left), r: Math.round(b.right), b: Math.round(b.bottom) } : null; };
        return { H: innerHeight, side: r('#side'), plot: r('#plotDock'), pal: r('.pal-wrap') }; });
      if (!g) return;                                                             // (a phone: the panel is a sheet)
      const next = pos === 'side' ? g.plot : g.side;
      if (!g.side || !g.plot || !g.pal || Math.abs(g.side.b - g.H) > 1 || Math.abs(g.pal.b - g.H) > 1 || Math.abs(g.pal.r - next.l) > 1 || (pos === 'side' && Math.abs(g.plot.b - g.H) > 1)) out.push(pos + ': ' + JSON.stringify(g));
    }
    if (out.length) throw new Error(out.join(' · '));
  }, 'body', async (pg) => { await pg.evaluate(() => { localStorage.removeItem('dcs.plotPos'); }); }],
  /* the plots put away in their column, then detached: the window is arranged like any other (it kept the height of the
   * column and the whole width, its title bar above the circuit area: Franco, 30/12/2026, « queda atascada y no la
   * puedo desplazar, además nace maximizada »), and it is moved by its title */
  ['plots put away, then detached: a window that can be moved', async (pg) => {
    await power(pg, RCRL, { f: 60, V: 230, U: 400 }); await settle(pg);
    if (!(await pg.evaluate(() => DCS.app.ui.isDocked() && !DCS.app.ui.plotsFixed()))) return;      // (a phone: the plots have their fixed place)
    const out = [];
    const geo = () => pg.evaluate(() => { const w = DCS.app.ui.sweep.win, st = document.getElementById('stage'); return { t: w.offsetTop, l: w.offsetLeft, w: w.offsetWidth, h: w.offsetHeight, W: st.clientWidth, H: st.clientHeight }; });
    const bad = (g) => g.t < 0 || g.l < 0 || g.t + g.h > g.H || g.l + g.w > g.W;
    for (const pos of ['side', 'bottom']) {
      await pg.evaluate((pos) => { const a = DCS.app; document.getElementById('side').classList.remove('open'); a.circuit.sweep = null; a.circuitChanged(); a.LS.set('dcs.plotPos', pos); a.ui.placePlots();
        a.circuit.sweep = { x: null, t: 1, pv: 't', ys: ['V1', 'R1'].map((m, k) => ({ id: a.circuit.comps.find((c) => c.name === m).id, q: 'v', c: k })) }; a.circuitChanged(); }, pos);
      await pg.waitForTimeout(400);
      await pg.evaluate((pos) => DCS.app.ui.setLayout(pos), pos); await pg.waitForTimeout(200);     // (put away)
      await pg.evaluate(() => DCS.app.ui.setLayout('float')); await pg.waitForTimeout(400);
      const g = await geo();
      if (bad(g) || g.w > 0.8 * g.W) out.push(pos + ', detached: ' + JSON.stringify(g));
      const p = await pg.evaluate(() => { const r = DCS.app.ui.sweep.win.querySelector('.mon-title').getBoundingClientRect(); return [r.left + 8, r.top + r.height / 2]; });
      await pg.mouse.move(p[0], p[1]); await pg.mouse.down(); await pg.mouse.move(p[0] - 60, p[1] - 40, { steps: 3 }); await pg.mouse.up();
      const m = await geo();
      if (Math.abs(m.l - g.l + 60) > 2 || Math.abs(m.t - g.t + 40) > 2) out.push(pos + ', moved by its title: ' + JSON.stringify([g, m]));
    }
    // (made too tall by whatever it is: its title bar comes back)
    await pg.evaluate(() => { const w = DCS.app.ui.sweep.win; Object.assign(w.style, { top: 'auto', bottom: '54px' }); w.querySelector('.mon-cv').style.height = '1500px'; });
    await pg.waitForFunction(() => DCS.app.ui.sweep.win.offsetTop >= 0, null, { timeout: 5000 }).catch(() => {});   // (a slow machine: when it has come back)
    const z = await geo();
    if (z.t < 0) out.push('made too tall: ' + JSON.stringify(z));
    if (out.length) throw new Error(out.join(' · '));
  }, 'body', async (pg) => { await pg.evaluate(() => { localStorage.removeItem('dcs.plotPos'); }); }],
  /* chained phasors: voltages that do not touch (the one between them is not plotted) are still one chain, each
   * group at the tip of the one before; voltages that all touch keep their true potentials (the mesh closes).
   * Franco, 30/12/2026: « en encadenados, estas tensiones deberían estar encadenadas, no? … no queda bien así » */
  ['power phasors, chained with a voltage missing', async (pg) => {
    await power(pg, RCRL, { f: 60, V: 230, U: 400 }); await settle(pg);
    const chain = async (names) => {
      await pg.evaluate((names) => { const a = DCS.app, id = (x) => a.circuit.comps.find(c => c.name === x).id;
        a.circuit.sweep = { x: null, t: 1, pv: 'p', pm: 't', ys: names.map((m, k) => ({ id: id(m), q: 'v', c: k })) }; a.circuitChanged(); }, names);
      await pg.waitForTimeout(450);
      return pg.evaluate(() => DCS.app.ui.sweep.phHits().map((h) => [h.x0, h.y0, h.x, h.y].map((v) => Math.round(v * 10) / 10)));
    };
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), out = [];
    // R1 and L1 only (R2, between them, is not plotted): L1 from the reference, R1 from its tip — in either order
    for (const names of [['R1', 'L1'], ['L1', 'R1']]) {
      const h = await chain(names), R = h[names.indexOf('R1')], Lh = h[names.indexOf('L1')];
      if (!R || !Lh) { out.push('not drawn: ' + JSON.stringify(h)); continue; }
      if (d([R[0], R[1]], [Lh[2], Lh[3]]) > 1.5) out.push(names.join(', ') + ': V_R1 does not start at the tip of V_L1 (' + JSON.stringify(h) + ')');
      if (Math.hypot(R[2] - R[0], R[3] - R[1]) < 20 || Math.hypot(Lh[2] - Lh[0], Lh[3] - Lh[1]) < 4) out.push(names.join(', ') + ': a vector too short to be read ' + JSON.stringify(h));
    }
    // the whole mesh: V1 = R1 + R2 + L1, at its true potentials (V1 and L1 leave the reference, V1 and R1 end together)
    const m = await chain(['R1', 'L1', 'R2', 'V1']);
    if (m.length !== 4 || d([m[1][0], m[1][1]], [m[3][0], m[3][1]]) > 1.5 || d([m[0][2], m[0][3]], [m[3][2], m[3][3]]) > 1.5 || d([m[2][0], m[2][1]], [m[1][2], m[1][3]]) > 1.5 || d([m[0][0], m[0][1]], [m[2][2], m[2][3]]) > 1.5)
      out.push('the whole mesh does not close on its potentials: ' + JSON.stringify(m));
    if (out.length) throw new Error(out.join(' · '));
  }, 'body'],
  /* every signal goes at once with « Remove all », by the title of the list or, on a phone, at the end of the menu
   * « ＋ Signal ». Franco, 30/12/2026: « necesitamos un botón para "clear all" ». With the three views off, the
   * signals stay listed and nothing is drawn (« está correcto que no se muestre nada, porque no hay ninguna pestaña
   * activada »): the notice says that it is the views that are off */
  ['power views, remove all the signals', async (pg) => {
    await power(pg, RCRL, { f: 60, V: 230, U: 400 }); await settle(pg);
    await pg.evaluate(() => { const a = DCS.app, id = (x) => a.circuit.comps.find(c => c.name === x).id;
      a.circuit.sweep = { x: null, t: 1, pv: 'n', ys: [{ id: id('R1'), q: 'v', c: 0 }] }; a.circuitChanged(); document.getElementById('side').classList.remove('open'); });
    await pg.waitForTimeout(450);
    const out = [], touch = await pg.evaluate(() => matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0);
    const press = async (sel, txt) => {
      const b = await pg.evaluate(([sel, txt]) => { const e = Array.from(document.querySelectorAll(sel)).filter((x) => x.checkVisibility() && (!txt || x.textContent.includes(txt)))[0]; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.right <= innerWidth + 1 && r.left >= -1]; }, [sel, txt]);
      if (!b) return false;
      if (!b[2]) out.push(sel + ' is out of the screen');
      if (touch) await pg.touchscreen.tap(b[0], b[1]); else await pg.mouse.click(b[0], b[1]);
      await pg.waitForTimeout(350); return true;
    };
    const st = () => pg.evaluate(() => { const s = DCS.app.circuit.sweep, nv = Array.from(document.querySelectorAll('.swmon .sw-noview')).find((e) => e.checkVisibility()); return { pv: s && s.pv, n: s ? s.ys.length : -1, noview: nv ? nv.textContent : '', plots: DCS.app.ui.sweep.timeWins().length, items: document.querySelectorAll('.swmon .sw-item.sig').length }; });
    // the three views off: a signal added is listed, nothing is drawn, and the notice names the views
    if (!(await press('.swmon .sw-add')) || !(await press('.swmenu .btn', 'C1'))) out.push('no « ＋ Signal », or no C1 in its menu');
    const s1 = await st();
    if (s1.pv !== 'n' || s1.n !== 3 || s1.items !== 3 || !s1.noview || s1.plots) out.push('a signal added with the views off: ' + JSON.stringify(s1));
    // remove all: by the title of the list where it is shown, in the menu anywhere
    const head = await pg.evaluate(() => { const e = Array.from(document.querySelectorAll('.swmon .sw-legend .sw-clr')).find((x) => x.checkVisibility()); return e ? e.title + '|' + (e.querySelector('svg.xg') ? 'svg ' : '') + e.textContent.trim() : ''; });
    const phone = await pg.evaluate(() => innerWidth < 700 || innerHeight < 560);
    if (!phone && !/\S+\|svg \S+/.test(head)) out.push('no « Remove all » by the title of the signals: ' + head);
    if (head) await press('.swmon .sw-legend .sw-clr'); else { await press('.swmon .sw-add'); if (!(await press('.swmenu .sw-clr'))) out.push('no « Remove all » in the menu'); }
    const s3 = await st();
    if (s3.n !== 0 || s3.items) out.push('« Remove all » leaves signals: ' + JSON.stringify(s3));
    // (the notice of the views off: one text with signals chosen, another with none)
    if (!s3.noview || s3.noview === s1.noview) out.push('the notice of the views off is the same with signals and with none: ' + s3.noview);
    if (!(await pg.evaluate(() => !!Array.from(document.querySelectorAll('.swmon .sw-none')).find((e) => e.checkVisibility())))) out.push('no hint of how to add a signal once the list is empty');
    if (await pg.evaluate(() => !!Array.from(document.querySelectorAll('.swmon .sw-legend .sw-clr')).find((e) => e.checkVisibility()))) out.push('« Remove all » is offered with no signal');
    await pg.evaluate(() => DCS.app.undo()); await pg.waitForTimeout(350);
    const s4 = await st();
    if (s4.n !== 3) out.push('Undo does not bring the signals back: ' + JSON.stringify(s4));
    // (the menu has it too, on every screen; and with a view on, the list is emptied the same way)
    await pg.evaluate(() => { DCS.app.circuit.sweep.pv = 't'; DCS.app.circuitChanged(); }); await pg.waitForTimeout(350);
    await press('.swmon .sw-add');
    if (!(await press('.swmenu .sw-clr'))) out.push('no « Remove all » at the end of the menu « ＋ Signal »');
    const s5 = await st();
    if (s5.n !== 0 || s5.pv !== 't' || s5.plots) out.push('« Remove all » of the menu, with the curves shown: ' + JSON.stringify(s5));
    if (out.length) throw new Error(out.join(' · '));
  }, 'body'],
  /* the curves against time of an electrotechnics sheet are read and zoomed as the plots of the other apps (Franco,
   * 30/12/2026: « se muestra el puntero de dos flechas horizontales. no tiene sentido. y no entiendo por qué no se
   * puede hacer zoom, y ver los valores de hover, como bloquitos »): the pointer shows the values; left drag zooms
   * the time, the vertical axis or a window; right drag moves; the wheel does nothing; a double click and the three
   * buttons come back */
  ['power views, the curves against time read and zoomed', async (pg) => {
    await pg.evaluate(() => DCS.app.LS.set('dcs.plotPos', 'side'));
    await power(pg, RLAC); await settle(pg);
    await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
    await pg.evaluate(() => { const a = DCS.app, id = (x) => a.circuit.comps.find(c => c.name === x).id;
      a.circuit.sweep = { x: null, t: 1, pv: 't', ys: [['V1', 'v'], ['R1', 'v'], ['L1', 'v'], ['V1', 'i']].map(([m, q], k) => ({ id: id(m), q, c: k })) }; a.circuitChanged(); });
    await pg.waitForTimeout(500);
    const out = [];
    const box = (k) => pg.evaluate((k) => { const e = Array.from(document.querySelectorAll('.swmon .sw-t .sw-cv')).filter((c) => c.checkVisibility())[k]; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }, k);
    const wins = () => pg.evaluate(() => DCS.app.ui.sweep.timeWins().map((q) => ({ u: q.unit, x0: q.win.v0, x1: q.win.v1, y0: q.win.i0, y1: q.win.i1, h: q.hover })));
    const b = await box(0), w0 = await wins();
    if (!b || !w0.length) throw new Error('the plots against time are not shown: ' + JSON.stringify(w0));
    const two = w0.length > 1;   // (a phone shows one plot at a time)
    // (the plotting area, as the app lays it out: a low plot, on a phone, has a thinner top margin)
    const top = await pg.evaluate(() => { const P = DCS.iv.PAD, e = Array.from(document.querySelectorAll('.swmon .sw-t')).filter((c) => c.checkVisibility())[0]; return [P.L, e.clientHeight < 150 ? DCS.iv.TIGHT_T : P.T, P.R, P.B]; });
    const pw = b[2] - top[0] - top[2], ph = b[3] - top[1] - top[3];
    const at = (fx, fy) => [b[0] + top[0] + pw * fx, b[1] + top[1] + ph * fy];
    const px = (x, y) => [b[0] + top[0] + x, b[1] + top[1] + y];
    const cursor = await pg.evaluate(() => getComputedStyle(Array.from(document.querySelectorAll('.swmon .sw-t .sw-cv')).filter((c) => c.checkVisibility())[0]).cursor);
    if (/resize/.test(cursor)) out.push('the pointer over the curves is ' + cursor);
    // the pointer: a box with the instant and the value of each curve of that plot, a line on every plot
    await pg.mouse.move(...at(0.4, 0.5)); await pg.waitForTimeout(60); await pg.mouse.move(...at(0.42, 0.5)); await pg.waitForTimeout(300);
    const tip = await pg.evaluate(() => { const t = Array.from(document.querySelectorAll('.sw-tip')).filter((e) => !e.hidden), e = t[0]; if (!e) return null; const r = e.getBoundingClientRect();
      return { n: t.length, rows: e.querySelectorAll('.sw-tip-r').length, sub: e.querySelectorAll('sub').length, text: e.textContent, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width > 60 }; });
    const wh = await wins();
    if (!tip || tip.n !== 1 || tip.rows !== 3 || tip.sub !== 3 || !/t = .*s/.test(tip.text) || !/\dV/.test(tip.text.replace(/\s/g, ''))) out.push('the box of the values under the pointer: ' + JSON.stringify(tip));
    else if (!tip.inside) out.push('the box of the values is out of the screen');
    if (!wh.every((q) => q.h != null && Math.abs(q.h - (w0[0].x0 + 0.42 * (w0[0].x1 - w0[0].x0))) < 0.03 * (w0[0].x1 - w0[0].x0))) out.push('the instant under the pointer: ' + JSON.stringify(wh.map((q) => q.h)) + ' of ' + w0[0].x1);
    // left drag sideways: the time, on every plot; the vertical axes are left alone
    await pg.mouse.down(); await pg.mouse.move(...at(0.55, 0.51), { steps: 3 }); await pg.mouse.move(...at(0.7, 0.52), { steps: 3 });
    const band = await pg.evaluate(() => { const e = Array.from(document.querySelectorAll('.swmon .sw-zsel')).find((x) => !x.hidden); return e ? e.className + ' ' + Math.round(e.getBoundingClientRect().width) : ''; });
    await pg.mouse.up(); await pg.waitForTimeout(300);
    const w1 = await wins(), span = w0[0].x1 - w0[0].x0;
    if (!/is-x/.test(band)) out.push('no band of time while the mouse is dragged: ' + band);
    if (!w1.every((q, k) => Math.abs(q.x0 - (w0[0].x0 + 0.42 * span)) < 0.03 * span && Math.abs(q.x1 - (w0[0].x0 + 0.7 * span)) < 0.03 * span && q.y0 === w0[k].y0 && q.y1 === w0[k].y1)) out.push('zoom of the time by a drag sideways: ' + JSON.stringify(w1));
    // left drag up and down: the vertical axis of that plot only
    await pg.mouse.move(...at(0.3, 0.1)); await pg.mouse.down(); await pg.mouse.move(...at(0.305, 0.4), { steps: 3 }); await pg.mouse.move(...at(0.31, 0.7), { steps: 3 }); await pg.mouse.up(); await pg.waitForTimeout(300);
    const w2 = await wins();
    if (!(w2[0].y1 - w2[0].y0 < 0.75 * (w1[0].y1 - w1[0].y0)) || w2[0].x0 !== w1[0].x0 || (two && w2[1].y0 !== w1[1].y0)) out.push('zoom of the vertical axis by a drag up and down: ' + JSON.stringify(w2));
    // right drag: moves; the wheel: nothing, and the page may scroll
    await pg.mouse.move(...at(0.45, 0.7)); await pg.mouse.down({ button: 'right' }); await pg.mouse.move(...at(0.35, 0.7), { steps: 4 }); await pg.mouse.move(...at(0.25, 0.7), { steps: 4 }); await pg.mouse.up({ button: 'right' }); await pg.waitForTimeout(300);
    const w3 = await wins();
    if (!(w3[0].x0 > w2[0].x0 + 0.1 * (w2[0].x1 - w2[0].x0)) || Math.abs((w3[0].x1 - w3[0].x0) - (w2[0].x1 - w2[0].x0)) > 1e-9) out.push('the right button does not move the time: ' + JSON.stringify([w2[0], w3[0]]));
    const menu = await pg.evaluate(() => { const c = Array.from(document.querySelectorAll('.swmon .sw-t .sw-cv')).filter((x) => x.checkVisibility())[0], e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); c.dispatchEvent(e); const w = new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }); c.dispatchEvent(w); return [e.defaultPrevented, w.defaultPrevented]; });
    await pg.waitForTimeout(200);
    const w4 = await wins();
    if (!menu[0] || menu[1] || w4[0].x0 !== w3[0].x0 || w4[0].x1 !== w3[0].x1) out.push('the menu of the right button is not stopped, or the wheel zooms: ' + JSON.stringify(menu));
    // the three buttons: fit Y (to what is drawn in the time shown), fit X, then a zoom again and a double click
    const fits = await pg.evaluate(() => { const f = Array.from(document.querySelectorAll('.swmon .sw-t .sw-fit')).filter((e) => e.checkVisibility())[0]; if (!f) return null; const r = f.getBoundingClientRect(), p = f.parentNode.getBoundingClientRect();
      return { n: f.children.length, titles: Array.from(f.children, (c) => c.title).filter(Boolean).length, w: Math.round(f.children[0].getBoundingClientRect().width), inside: r.right <= p.right + 1 && r.top >= p.top - 1 }; });
    if (!fits || fits.n !== 3 || fits.titles !== 3 || fits.w < 26 || !fits.inside) out.push('the three buttons of the fit: ' + JSON.stringify(fits));
    else {
      await pg.evaluate(() => Array.from(document.querySelectorAll('.swmon .sw-t .sw-fit')).filter((e) => e.checkVisibility())[0].querySelector('[data-k="y"]').click()); await pg.waitForTimeout(300);
      const w5 = await wins();
      const seen = await pg.evaluate(() => { const a = DCS.app, w = a.ui.sweep.timeWins()[0]; let lo = Infinity, hi = -Infinity; for (const n of ['V1', 'R1', 'L1']) { const id = a.circuit.comps.find((c) => c.name === n).id; const ys = DCS.power.uniform(a.pw.tab, a.pw.T, 0, (s) => s.res.el[id].v), N = ys.length; for (let k = 0; k < 4 * N; k++) { const t = k * a.pw.T / N; if (t >= w.win.v0 && t <= w.win.v1) { lo = Math.min(lo, ys[k % N]); hi = Math.max(hi, ys[k % N]); } } } return [lo, hi]; });
      if (!(w5[0].y0 <= seen[0] + 1 && w5[0].y1 >= seen[1] - 1 && w5[0].y1 - w5[0].y0 < 1.35 * (seen[1] - seen[0]) + 2) || w5[0].x0 !== w4[0].x0) out.push('fit Y: ' + JSON.stringify(w5[0]) + ' for curves between ' + seen.map((v) => Math.round(v)).join(' and '));
      await pg.evaluate(() => Array.from(document.querySelectorAll('.swmon .sw-t .sw-fit')).filter((e) => e.checkVisibility())[0].querySelector('[data-k="x"]').click()); await pg.waitForTimeout(300);
      const w6 = await wins();
      if (w6[0].x0 !== w0[0].x0 || w6[0].x1 !== w0[0].x1 || (two && w6[1].x1 !== w0[1].x1)) out.push('fit X: ' + JSON.stringify(w6));
    }
    // (a diagonal in pixels: as far across as down)
    const dg = Math.min(0.7 * ph, 0.5 * pw);
    await pg.mouse.move(...px(0.05 * pw, 0.15 * ph)); await pg.mouse.down(); await pg.mouse.move(...px(0.05 * pw + dg / 2, 0.15 * ph + dg / 2), { steps: 3 }); await pg.mouse.move(...px(0.05 * pw + dg, 0.15 * ph + dg), { steps: 3 }); await pg.mouse.up(); await pg.waitForTimeout(300);
    const w7 = await wins();
    if (!(w7[0].x1 - w7[0].x0 < 0.95 * dg / pw * span + 1e-9 * span || w7[0].x1 - w7[0].x0 < 0.55 * span) || !(w7[0].x1 - w7[0].x0 < span) || !(w7[0].y1 - w7[0].y0 < 0.8 * (w0[0].y1 - w0[0].y0))) out.push('a window by a diagonal drag: ' + JSON.stringify(w7[0]));
    await pg.mouse.dblclick(...at(0.25, 0.75)); await pg.waitForTimeout(350);
    const w8 = await wins();
    if (!w8.every((q, k) => q.x0 === w0[k].x0 && q.x1 === w0[k].x1 && q.y0 === w0[k].y0 && q.y1 === w0[k].y1)) out.push('a double click does not bring every plot back: ' + JSON.stringify(w8));
    await pg.mouse.move(2, 2); await pg.waitForTimeout(250);
    const left = await pg.evaluate(() => Array.from(document.querySelectorAll('.sw-tip')).filter((e) => !e.hidden).length + '|' + DCS.app.ui.sweep.timeWins().map((q) => q.hover).join());
    if (left !== '0|,' && left !== '0|') out.push('the box stays when the pointer has left: ' + left);
    if (out.length) throw new Error(out.join(' · '));
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.app.LS.set('dcs.plotPos', ''); localStorage.removeItem('dcs.plotPos'); }); }],
  // (a pinch on the trackpad, which a browser sends as a wheel with Ctrl, and Ctrl + wheel do not zoom the page:
  // Franco, 30/12/2026, « desactivar el zoom del navegador, pues queda horrible »; a plain wheel is left alone)
  ['the page is not zoomed by a pinch of the trackpad', async (pg) => {
    const r = await pg.evaluate(() => { const fire = (o) => { const e = new WheelEvent('wheel', Object.assign({ deltaY: -40, cancelable: true, bubbles: true }, o)); document.querySelector('header, .topbar, #app').dispatchEvent(e); return e.defaultPrevented; };
      return [fire({ ctrlKey: true }), fire({})]; });
    if (r[0] !== true || r[1] !== false) throw new Error('wheel with Ctrl stopped: ' + r[0] + ', plain wheel stopped: ' + r[1]);
  }, 'body'],
  ['power triangles, A–B on two phases', async (pg) => {
    const star = (R, l2) => ({ c: [['src3', 'G1', 0, 0, 0], ['resistor', 'R1', 18, 4, 1, { R: R[0] }], ['resistor', 'R2', 22, 4, 1, { R: R[1] }], ['resistor', 'R3', 26, 4, 1, { R: R[2] }], ['switch', 'S1', 12, 9, 0, { closed: false }]],
      w: [[[3, -3], [18, -3], [18, 2]]].concat(l2 ? [[[3, -1], [22, -1], [22, 2]]] : [], [[[3, 1], [26, 1], [26, 2]], [[18, 6], [22, 6], [26, 6]], [[3, 3], [3, 9], [10, 9]], [[14, 9], [18, 9], [18, 6]]]) });
    const ab = async (spec, B) => {
      await power(pg, spec); await settle(pg);
      await pg.evaluate((B) => { const a = DCS.app; a.select([]); a.setTool('port'); a.portPick([10, -3]); a.portPick(B); document.getElementById('side').classList.remove('open'); }, B);
      await pg.waitForTimeout(300);
      return pg.evaluate(() => { const r = DCS.app.ui.pw.triBoxes('ab'); return { err: r.err || '', read: r.read, phase: !!r.phase, t: (r.boxes || []).map((b) => (b.sum || b.note || '')), tt: (r.boxes || []).map((b) => b.title) }; });
    };
    const num = (x) => parseFloat(String(x).replace(/\s/g, '').replace(',', '.'));
    const Z = (r) => { const m = /Z = ([\d\s.,]+)Ω/.exec(r.t[1] || ''); return m ? num(m[1]) : NaN; };
    let r = await ab(star([100, 100, 100], false), [10, 1]);
    if (r.err || Math.abs(Z(r) - 200) > 1) throw new Error('two phases, the third taken away: ' + JSON.stringify(r).slice(0, 300));
    r = await ab(star([100, 100, 100], true), [3, 6]);
    if (r.err || !r.phase || Math.abs(Z(r) - 100) > 0.5) throw new Error('a phase to the neutral, balanced: ' + JSON.stringify(r).slice(0, 300));
    r = await ab(star([50, 100, 200], true), [3, 6]);
    // (what lies past A holds the two other phases of the source: v_AB over the current of A is no impedance; the
    // one seen from there with those sources put out, R1 then R2 and R3 in parallel, and the title says so)
    if (r.err || r.phase || r.t.length !== 2 || !/turned off|passivées|pasivadas/.test(r.tt[1]) || Math.abs(Z(r) - (50 + 200 / 3)) > 0.6) throw new Error('a phase to the neutral, unbalanced: ' + JSON.stringify(r).slice(0, 400));
    r = await ab(star([100, 100, 100], true), [10, 1]);
    if (!r.err || r.t.length || Math.abs(r.read - 800) > 2) throw new Error('two phases, the third connected: ' + JSON.stringify(r).slice(0, 300));
    const shown = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win; return !w.hidden && !w.querySelector('.sw-r').hidden; });
    if (!shown) throw new Error('the triangles view is not shown');
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.app.clearThevenin(); }); }],
  // Franco's two sheets of 30/12: « por qué necesita de una fuente? », « por qué aquí no pasiva la fuente de
  // tensión? ». Past A towards the source, and with the source left unconnected, the impedance is the one seen
  // from A and B with the sources put out (a wire for a voltage source); the title of the triangle says so.
  ['power triangles, the impedance seen from A–B with the sources put out', async (pg) => {
    const mk = (open) => ({ c: [['acv', 'V1', 0, 0, 1, { Vrms: 230 }], ['resistor', 'R1', 4, -4, 0, { R: 1000 }], ['capacitor', 'C1', 8, 0, 1, { C: 1e-6 }], ['resistor', 'R3', 14, -4, 0, { R: 1000 }], ['resistor', 'R2', 18, 0, 1, { R: 1000 }],
      ['ground', '', 0, 6, 0], ['ground', '', 8, 6, 0], ['ground', '', 18, 6, 0]],
      w: [open ? [[0, -2], [0, -4]] : [[0, -2], [0, -4], [2, -4]], [[6, -4], [8, -4], [8, -2]], [[8, -4], [12, -4]], [[16, -4], [18, -4], [18, -2]], [[0, 2], [0, 6]], [[8, 2], [8, 6]], [[18, 2], [18, 6]]] });
    const read = () => pg.evaluate(() => { const a = DCS.app, r = a.ui.pw.triBoxes('ab'), ar = a.ui.pw.abArrow(); return { err: r.err || '', dx: ar ? ar.dx + ',' + ar.dy : '', b: (r.boxes || []).map((b) => [b.k, b.title, b.sum || b.note || '']) }; });
    const ab = async (spec, A, B) => {
      await power(pg, spec, { f: 60, V: 230, U: 400 }); await settle(pg);
      await pg.evaluate(([A, B]) => { const a = DCS.app; a.select([]); a.setTool('port'); a.portPick(A); a.portPick(B); document.getElementById('side').classList.remove('open'); }, [A, B]);
      await pg.waitForTimeout(300);
      return read();
    };
    // (the button of the other side, with the mouse as a student does)
    const flip = async () => {
      const b = await pg.evaluate(() => { const e = DCS.app.ui.sweep.win.querySelector('.sw-tri [data-k=trflip]'); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      if (!b) throw new Error('no button for the other side');
      await pg.mouse.click(b[0], b[1]); await pg.waitForTimeout(300);
      return read();
    };
    const num = (x) => parseFloat(String(x).replace(/\s/g, '').replace(',', '.').replace('−', '-'));
    const Z = (t) => { const m = /Z = ([\d\s.,]+)(k?)Ω ∠([−\d.,]+)°/.exec(t || ''); return m ? [num(m[1]) * (m[2] ? 1000 : 1), num(m[3])] : [NaN, NaN]; };
    const imp = (r) => r.b.find((b) => b[0] === 'z') || ['', '', ''];
    const PASS = /turned off|passivées|pasivadas/, CALC = /no current flows|aucun courant ne circule|no circula corriente/;
    const J = (r) => JSON.stringify(r).slice(0, 400);
    // the source connected. Past A the two resistors, fed: what is read there, as before
    let r = await ab(mk(false), [10, -4], [18, 4]);
    if (r.err || r.dx !== '1,0' || r.b.length !== 2 || PASS.test(imp(r)[1]) || CALC.test(imp(r)[1]) || Math.abs(Z(imp(r)[2])[0] - 2000) > 5) throw new Error('past A, the load: ' + J(r));
    // the other side holds the source: R1 in parallel with C1 (936 Ω at −20,7° at 60 Hz), the source a wire
    r = await flip();
    let z = Z(imp(r)[2]);
    if (r.err || r.dx !== '-1,0' || r.b.length !== 2 || !PASS.test(imp(r)[1]) || Math.abs(z[0] - 935.7) > 2 || Math.abs(z[1] + 20.7) > 0.2) throw new Error('the side of the source, the source put out: ' + J(r));
    const shown = await pg.evaluate(() => { const w = DCS.app.ui.sweep.win; return !w.hidden && !w.querySelector('.sw-r').hidden; });
    if (!shown) throw new Error('the triangles view is not shown');
    // the source left unconnected: no current anywhere, the impedance all the same (and no power of 52 µW drawn);
    // the source is on neither side
    r = await ab(mk(true), [10, -4], [18, 4]);
    z = Z(imp(r)[2]);
    if (r.err || r.b.length !== 1 || !CALC.test(imp(r)[1]) || PASS.test(imp(r)[1]) || Math.abs(z[0] - 2000) > 5) throw new Error('the source unconnected, past A: ' + J(r));
    r = await flip();
    z = Z(imp(r)[2]);
    if (r.err || r.b.length !== 1 || !CALC.test(imp(r)[1]) || PASS.test(imp(r)[1]) || Math.abs(z[0] - 2653) > 8 || Math.abs(z[1] + 90) > 0.2) throw new Error('the source unconnected, the other side (C1 alone): ' + J(r));
    // A at the terminal of an ideal source, towards it: a short circuit once the source is a wire, said in words
    r = await ab(RLAC, [0, -3], [4, 4]);
    if (r.dx === '0,-1') r = await flip();
    if (r.err || !PASS.test(imp(r)[1]) || !/Z = 0/.test(imp(r)[2])) throw new Error('an ideal source alone past A: ' + J(r));
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.app.clearThevenin(); }); }],
  // the examples of the star and of the delta open with their phasors drawn (no curve to add first), still
  ['power examples open with their phasors', async (pg) => {
    for (const [key, n] of [['pwstar', 6], ['pwdelta', 9]]) {
      await pg.evaluate((key) => { DCS.app.loadCircuit(DCS.examples.get(key), { fit: true }); document.getElementById('side').classList.remove('open'); }, key);
      await settle(pg); await pg.waitForTimeout(300);
      const bad = await pg.evaluate((n) => {
        const a = DCS.app, w = a.ui.sweep.win, s = a.circuit.sweep;
        if (!s || s.pv !== 'p' || s.ys.length !== n) return 'not kept: ' + JSON.stringify(s).slice(0, 160);
        if (w.hidden || w.querySelector('.sw-p').hidden) return 'the phasors are not shown';
        const ph = a.ui.sweep.phasors;
        if (!ph || !ph.items || ph.items.length !== n || ph.items.some((q) => !(Math.hypot(q.z.re, q.z.im) > 1))) return 'phasors: ' + JSON.stringify(ph).slice(0, 200);
        return w.querySelector('.sw-spin.on') ? 'the phasors turn' : '';
      }, n);
      if (bad) throw new Error(key + ': ' + bad);
    }
  }, 'body'],
  ['power network dialog', async (pg) => { await power(pg, RLAC); await click(pg, '#pwNet'); }, '#modal'],
  // three-phase: a Y load R = 40 Ω + X = 30 Ω (P = √3·U·I·cos φ = 2560 W), a motor 4 kW η 85 % cos φ 0.82, a bank
  // of 2 kvar; a network of 220/380 V 60 Hz then: the source follows, the plate of the motor does not
  ['power three-phase sheet', async (pg) => {
    await power(pg, THREE); await settle(pg);
    await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
    const bad = await pg.evaluate(() => {
      const a = DCS.app, pw = a.pw, out = [];
      if (!pw) return 'no RMS values';
      const id = (n) => a.circuit.comps.find(c => c.name === n).id, near = (x, y, tol) => Math.abs(x - y) <= tol * Math.abs(y);
      const Z = pw.el[id('Z1')], M = pw.el[id('M1')], B = pw.el[id('B1')], G = pw.el[id('G1')];
      if (!near(Z.P, 2560, 0.003) || !near(Z.P, Math.sqrt(3) * Z.V * Z.I * 0.8, 0.003)) out.push('load P = ' + Z.P + ', √3·U·I·cos φ = ' + Math.sqrt(3) * Z.V * Z.I * 0.8);
      if (!near(M.P, 4000 / 0.85, 0.003) || !near(M.cosphi, 0.82, 0.003)) out.push('motor P = ' + M.P + ', cos φ = ' + M.cosphi);
      if (!near(B.Q, -2000, 0.003)) out.push('bank Q = ' + B.Q);
      if (!near(G.P, Z.P + M.P, 0.003) || !near(G.Q, Z.Q + M.Q + B.Q, 0.003)) out.push('balance: ' + G.P + ' ' + G.Q);
      return out.join('; ');
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  ['power three-phase, 220/380 V 60 Hz', async (pg) => {
    await power(pg, THREE); await settle(pg);
    await pg.evaluate(() => DCS.app.setNet({ V: 220, U: 380, f: 60 }));
    await pg.waitForTimeout(300); await settle(pg);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, c = (n) => a.circuit.comps.find(q => q.name === n);
      if (c('G1').props.U !== 380) return 'the source did not follow the network: ' + c('G1').props.U;
      if (c('M1').props.Un !== 400) return 'the plate of the motor changed: ' + c('M1').props.Un;
      const M = a.pw && a.pw.el[c('M1').id];
      return !M || Math.abs(M.P - 4000 / 0.85) > 0.005 * 4000 / 0.85 ? 'the motor at 380 V draws ' + (M && M.P) : '';
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  ['power element panel, three-phase load', async (pg) => { await power(pg, THREE); await settle(pg); await select(pg, 'Z1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  ['power element panel, motor', async (pg) => { await power(pg, THREE); await settle(pg); await select(pg, 'M1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true)); }, '#side'],
  ['power results, three-phase balance', async (pg) => { await power(pg, THREE); await settle(pg); await pg.evaluate(() => DCS.app.ui.showTab('results', true)); }, '#side'],
  ['power triangles, three-phase load', async (pg) => {
    await power(pg, THREE); await settle(pg); await select(pg, 'Z1');
    await pg.evaluate(() => { const a = DCS.app; a.ui.sweep.openView('r', { tr: a.selectedComps().map(c => c.id) }); });
    await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, s = a.circuit.sweep, r = a.ui.pw.triBoxes(s && s.tr);
      if (!s || r.err || r.boxes.length !== 2) return 'boxes: ' + JSON.stringify(r).slice(0, 200);
      return /2[.,]56 kW/.test(r.boxes[0].sum) && /50[.,]0 Ω/.test(r.boxes[1].sum) ? '' : 'values: ' + r.boxes.map(b => b.sum).join(' | ');
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  // the phasor diagram: a three-phase load (its simple voltages at 0°, −120°, 120°, its currents φ behind them)
  // (the flow of an electrotechnics sheet: the current, which comes and goes in slow motion. R, L and C in parallel:
  // there are dots wherever there is current (the coil, the capacitor, the wire back to the source), the way of
  // the dots follows the current, and the coil and the capacitor are seen in opposition)
  ['current flow on an electrotechnics sheet', async (pg) => {
    await power(pg, { c: [['acv', 'V1', 0, 1, 1, { Vrms: 230 }], ['resistor', 'R1', 8, 1, 1, { R: 200 }], ['inductor', 'L1', 14, 1, 1, { L: 0.3 }], ['capacitor', 'C1', 20, 1, 1, { C: 33e-6 }], ['ground', '', 0, 5, 0]],
      w: [[[0, -1], [0, -4], [20, -4], [20, -1]], [[8, -4], [8, -1]], [[14, -4], [14, -1]], [[0, 3], [0, 5]], [[0, 4], [20, 4], [20, 3]], [[8, 3], [8, 4]], [[14, 3], [14, 4]]] });
    await settle(pg);
    await pg.evaluate(() => { DCS.app.settings.animate = true; DCS.app.settings.flowScale = 'lin'; DCS.app.ui.syncControls(); DCS.app.circuitChanged(); });
    await pg.waitForTimeout(400);
    const state = () => pg.evaluate(() => DCS.app.flow.segs.map(s => s.phase));
    const bad = await pg.evaluate(() => {
      const a = DCS.app, f = a.flow, pw = a.pw;
      if (!f || !f.ac) return 'no current flow';
      const I = (n) => pw.el[a.circuit.comps.find(c => c.name === n).id].I;
      const seg = (x1, y1, x2, y2) => f.segs.find(s => s.x1 === x1 && s.y1 === y1 && s.x2 === x2 && s.y2 === y2);
      const R = seg(8, -1, 8, 3), L = seg(14, -1, 14, 3), Cc = seg(20, -1, 20, 3), back = seg(0, 4, 8, 4), gnd = seg(0, 4, 0, 5);
      if (!R || !L || !Cc || !back || !gnd) return 'a segment is missing';
      for (const [n, s] of [['R1', R], ['L1', L], ['C1', Cc], ['the wire back', back]]) if (!s.speed || !s.q) return 'no dots in ' + n;
      if (gnd.speed) return 'dots in the wire to the ground, which carries nothing';
      const way = (s) => { let m = 0; for (const x of s.q) m = Math.max(m, Math.abs(x)); return m; };
      const top = Math.max(I('R1'), I('L1'), I('C1'));
      for (const [n, s] of [['R1', R], ['L1', L], ['C1', Cc]]) if (Math.abs(way(s) - 3 * I(n) / top) > 0.06) return 'way of ' + n + ': ' + way(s) + ' squares for ' + I(n) + ' A of ' + top;
      let lc = 0, ll = 0, cc = 0, rl = 0, rr = 0;
      for (let k = 0; k < L.q.length; k++) { lc += L.q[k] * Cc.q[k]; ll += L.q[k] * L.q[k]; cc += Cc.q[k] * Cc.q[k]; rl += R.q[k] * L.q[k]; rr += R.q[k] * R.q[k]; }
      if (lc / Math.sqrt(ll * cc) > -0.99) return 'the coil and the capacitor are not in opposition: ' + lc / Math.sqrt(ll * cc);
      if (Math.abs(rl / Math.sqrt(rr * ll)) > 0.05) return 'the resistor and the coil are not a quarter of a period apart: ' + rl / Math.sqrt(rr * ll);
      if (document.querySelector('#viewbar [data-show=animate]').title !== a.t('animate_pw')) return 'title of the chip';
      return '';
    });
    if (bad) throw new Error(bad);
    // (the dots move, and come back: the largest way seen over a period and a half is not the drift of a flow)
    const p0 = await state();
    await pg.waitForTimeout(700);
    const p1 = await state();
    if (!p0.some((x, k) => Math.abs(x - p1[k]) > 0.2)) throw new Error('the dots stand still');
    if (p1.some((x) => Math.abs(x) > 3.05)) throw new Error('a dot went farther than its way: ' + Math.max(...p1.map(Math.abs)));
  }, '#stage'],
  // (nothing of a sheet stays on the next one: an empty sheet of any kind, opened from a full one of any kind with a
  // wire selected, a wire under the pointer, a node lit up and a wire half drawn, is drawn as an empty sheet)
  ['nothing stays from the sheet left', async (pg) => {
    const bad = await pg.evaluate(async () => {
      const a = DCS.app, rest = () => new Promise((r) => setTimeout(r, 60)), cv = a.renderer.ctx.canvas;
      const empty = (k) => Object.assign({ comps: [], wires: [] }, k === 'analog' ? null : { kind: k }, k === 'power' ? { ac: { f: 50, V: 230, U: 400 } } : null);
      const shot = () => { a.view = { scale: 20, ox: 300, oy: 300 }; a.renderer.draw(a.stateForRender()); return cv.toDataURL(); };
      const full = { power: () => DCS.examples.get('pwunbal'),
        analog: () => DCS.examples.make({ c: [['vsource', 'V1', 0, 0, 1, { V: 5 }], ['resistor', 'R1', 12, 0, 1, { R: 100 }], ['resistor', 'R2', 18, 0, 1, { R: 100 }], ['ground', '', 0, 5, 0]], w: [[[0, -2], [0, -4], [12, -4], [18, -4], [18, -2]], [[12, -4], [12, -2]], [[0, 2], [0, 5], [12, 5], [18, 5], [18, 2]], [[12, 2], [12, 5]]] }),
        digital: () => Object.assign(DCS.examples.make({ c: [['din', 'A', 0, 0, 0], ['din', 'B', 0, 4, 0], ['dand', '', 12, 2, 0]], w: [[[2, 0], [8, 0], [8, 1], [10, 1]], [[2, 4], [8, 4], [8, 3], [10, 3]]] }), { kind: 'digital' }) };
      const kinds = Object.keys(full), ref = {}, out = [], n0 = a.tabs.length, was = a.settings.animate;
      try {
        for (const k of kinds) { a.newTab(empty(k), 'ref'); await rest(); ref[k] = shot(); }
        a.settings.animate = true;
        for (const from of kinds) for (const to of kinds) {
          a.newTab(full[from](), 'full'); await rest();
          a.setTool('wire');
          a.sel = new Set(a.circuit.wires.map((w) => w.id)); a.hover = { id: a.circuit.wires[0].id }; a.hiNode = 0;
          a.editor.chain = { pt: [0, 0], first: true }; a.overlay.wirePath = [[0, 0], [6, 0]]; a.overlay.hl = new Set(a.circuit.comps.map((c) => c.id));
          a.newTab(empty(to), 'empty'); await rest();
          if (shot() !== ref[to]) out.push(from + ' to ' + to + ': something is drawn on the empty sheet');
          if (a.hover || a.hiNode != null || a.overlay.hl || a.editor.chain || (to !== 'power' && a.pw)) out.push(from + ' to ' + to + ': something of the sheet left is kept');
        }
        a.newTab(empty('analog'), 'place'); a.setTool('place', { type: 'resistor' }); a.newTab(empty('digital'), 'place');
        if (a.place) out.push('a resistor is being placed on a digital sheet');
      } finally {
        a.settings.animate = was; a.setTool('select');
        a.switchTab(0); a.tabs.length = n0; a.ui.updateTabs();
      }
      return out.join('; ');
    });
    if (bad) throw new Error(bad);
  }, '#stage'],
  // (the neutral of an unbalanced star carries a current: it has dots; the same circuit read with « Rotate » of the
  // phasors: the dots show the instant of the phasors, and stand still on pause)
  ['current flow, neutral and Rotate', async (pg) => {
    await example(pg, 'pwunbal');
    await settle(pg);
    await pg.evaluate(() => { DCS.app.settings.animate = true; DCS.app.ui.syncControls(); DCS.app.circuitChanged(); });
    await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, f = a.flow;
      if (!f || !f.ac) return 'no current flow';
      const n = f.segs.find(s => s.x1 === 3 && s.y1 === 3);
      if (!n || !n.speed) return 'no dots in the neutral';
      return '';
    });
    if (bad) throw new Error(bad);
    await power(pg, RLAC); await settle(pg); await views(pg, (await multiViews(pg)) ? 'tp' : 'p');
    await pg.evaluate(() => { document.getElementById('side').classList.remove('open'); DCS.app.circuitChanged(); });
    await pg.waitForTimeout(300);
    await click(pg, '.swmon .sw-spin:not(.sw-stop)'); await pg.waitForTimeout(500);
    await click(pg, '.swmon .sw-spin:not(.sw-stop)'); await pg.waitForTimeout(250);
    const read = () => pg.evaluate(() => { const a = DCS.app, sp = a.ui.sweep.spinState(); return { sp, ck: a.flowClock(), ph: a.flow.segs.map(s => s.phase) }; });
    const r0 = await read();
    await pg.waitForTimeout(400);
    const r1 = await read();
    if (!r0.sp.on || r0.sp.run) throw new Error('Rotate is not on pause');
    const x = ((r0.sp.angle / (2 * Math.PI)) % 1 + 1) % 1;
    if (Math.abs(r0.ck.x - x) > 1e-6) throw new Error('the dots are at ' + r0.ck.x + ' of the period, the phasors at ' + x);
    if (r0.ph.some((p, k) => Math.abs(p - r1.ph[k]) > 1e-9)) throw new Error('the dots move while Rotate is on pause');
    if (!r0.ph.some((p) => Math.abs(p) > 0.05)) throw new Error('no dot away from its middle');
    await click(pg, '.swmon .sw-stop');
  }, '#stage'],
  // (a load given as a block (non-linear load) in series with a resistor: dots through it; the same circuit left
  // open: nothing moves)
  ['current flow, through a block and open', async (pg) => {
    const base = [['acv', 'V1', 0, 1, 1, { Vrms: 230 }], ['nlload', 'Z1', 12, -4, 0, { preset: 'led', Pn: 10 }], ['ground', '', 0, 5, 0]];
    const flow = async (spec) => {
      await power(pg, spec); await settle(pg);
      await pg.evaluate(() => { DCS.app.settings.animate = true; DCS.app.ui.syncControls(); DCS.app.circuitChanged(); });
      await pg.waitForTimeout(400);
      return pg.evaluate(() => { const a = DCS.app, f = a.flow;
        if (!f || !f.ac) return null;
        const seg = (x1, y1) => f.segs.find(s => s.x1 === x1 && s.y1 === y1 && s.y2 === y1);
        return { inZ: seg(10, -4), outZ: seg(14, -4), moving: f.segs.filter(s => s.speed).length };
      });
    };
    let r = await flow({ c: base.concat([['resistor', 'R1', 20, 1, 1, { R: 1000 }], ['ground', '', 20, 5, 0]]), w: [[[0, -1], [0, -4], [10, -4]], [[14, -4], [20, -4], [20, -1]], [[0, 3], [0, 5]], [[20, 3], [20, 5]]] });
    if (!r || !r.inZ || !r.outZ) throw new Error('no flow through Z1');
    if (!r.inZ.speed || !r.outZ.speed) throw new Error('no dots through Z1');
    r = await flow({ c: base.concat([['ground', '', 20, 5, 0]]), w: [[[0, -1], [0, -4], [10, -4]], [[14, -4], [20, -4]], [[0, 3], [0, 5]]] });
    if (!r || r.moving) throw new Error('open circuit: ' + (r ? r.moving + ' moving segments' : 'no flow'));
  }, '#stage'],
  // the phasors: a view of the window of the plots, one for each curve. As the person does it: the load, the
  // oscilloscope button, its three voltages; again, its three currents
  ['power phasors, three-phase load', async (pg) => {
    await power(pg, THREE); await settle(pg);
    for (const g of ['V1 V2 V3', 'I1 I2 I3']) {
      await select(pg, 'Z1'); await pg.evaluate(() => DCS.app.ui.update());
      await click(pg, '#selbar [data-act=tplot]'); await pg.waitForTimeout(200);
      const ok = await pg.evaluate((g) => { const b = [...document.querySelectorAll('.swmenu button')].find(x => x.textContent.replace(/\s+/g, ' ').trim().startsWith(g)); if (b) b.click(); return !!b; }, g);
      if (!ok) throw new Error('no « ' + g + ' » in the menu of the oscilloscope');
      await pg.waitForTimeout(300);
    }
    await pg.evaluate(() => { const b = DCS.app.ui.sweep.win.querySelector('[data-pv=p]'); if (!b.classList.contains('on')) b.click(); });
    await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, w = a.ui.sweep.win, M = a.ui.sweep.phasors, out = [];
      if (!M || M.items.length !== 6) return 'phasors: ' + (M && M.items.length) + ' ' + JSON.stringify(a.circuit.sweep);
      const want = { V_1: 0, V_2: -120, V_3: 120, I_1: -36.87, I_2: -156.87, I_3: 83.13 };
      for (const k in want) { const x = M.items.find(it => it.short === k); if (!x || Math.abs(((x.deg - want[k] + 540) % 360) - 180) > 0.15) out.push(k + ' ∠' + (x && x.deg)); }
      const cv = w.querySelector('.sw-p canvas');
      if (w.querySelector('.sw-p').hidden || !(cv.width > 0)) out.push('no diagram');
      if (!/∠/.test(w.querySelector('.sw-legend').textContent)) out.push('no angle in the legend');
      return out.join('; ');
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  // chained: three loose resistors in star, the neutral open: their star point leaves the neutral (0)
  ['power phasors, unbalanced star chained', async (pg) => {
    await pg.evaluate(() => DCS.app.loadCircuit(DCS.examples.get('pwunbal'), { fit: true })); await settle(pg);
    await pg.evaluate(() => { const a = DCS.app, s = a.circuit.comps.find(c => c.type === 'switch'); a.checkpoint(); s.props.closed = false; a.commit(); });
    for (let k = 0; k < 40 && !(await pg.evaluate(() => !!DCS.app.pw && DCS.app.pw.ver > 0 && !DCS.app.circuit.comps.find(c => c.type === 'switch').props.closed)); k++) await pg.waitForTimeout(100);
    await pg.waitForTimeout(300);
    await pg.evaluate(() => { const a = DCS.app; a.circuit.sweep = { x: null, t: 1, pv: 'p', ys: a.circuit.comps.filter(c => c.type === 'resistor').map((c, k) => ({ id: c.id, q: 'v', c: k })) }; a.circuitChanged(); });
    await pg.waitForTimeout(400);
    await click(pg, '.swmon [data-phm=t]'); await pg.waitForTimeout(300);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, M = a.ui.sweep.phasors;
      if (a.circuit.sweep.pm !== 't') return 'not chained';
      if (!M || M.items.length !== 3) return (M && M.items.length) + ' voltages drawn';
      // (each voltage from the star point to its line, or the other way: one end common to the three, not 0)
      const ends = M.items.map(it => [it.a, it.b]);
      if (ends.some(e => !e[0] || !e[1])) return 'a voltage without its two ends';
      const same = (p, r) => Math.hypot(p.re - r.re, p.im - r.im) < 1e-6 * 230;
      const star = [0, 1].map(j => ends[0][j]).find(p => ends.every(e => same(e[0], p) || same(e[1], p)));
      if (!star) return 'no common star point';
      return Math.hypot(star.re, star.im) > 10 ? '' : 'star point on the neutral: ' + Math.hypot(star.re, star.im);
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  // the views are kept with the circuit (a share link too); an older file, with the list of the tab there was
  // (circuit.phasor), opens with those phasors in the window of the plots
  ['power phasors, kept in a link', async (pg) => {
    await power(pg, THREE); await settle(pg);
    const bad = await pg.evaluate(async () => {
      const a = DCS.app, id = (n) => a.circuit.comps.find(c => c.name === n).id;
      a.circuit.sweep = { x: null, t: 1, pv: 'pr', pm: 't', pn: 1, tr: [id('Z1')], ys: [{ id: id('Z1'), q: 'U12', c: 0, r: 1 }, { id: id('Z1'), q: 'I1', c: 1 }] };
      a.circuitChanged();
      const ok = await a.openShared(await a.shareLink());
      const s = a.circuit.sweep, z = a.circuit.comps.find(c => c.name === 'Z1');
      if (!ok || !s || s.pv !== 'pr' || s.pm !== 't' || !s.pn || !s.ys[0].r || s.ys[0].q !== 'U12' || s.ys[0].id !== z.id || !s.tr || s.tr[0] !== z.id) return 'link: ' + JSON.stringify(s);
      const c = JSON.parse(JSON.stringify(a.circuit)); delete c.sweep;
      c.phasor = { it: [{ id: z.id, q: ['V1', 'U12'] }, { id: id('G1') }], m: 't', ref: [z.id, 'U12'] };
      a.loadCircuit(c, { fit: true });
      const s2 = a.circuit.sweep;
      return s2 && s2.pv === 'p' && s2.pm === 't' && s2.ys.length === 8 && s2.ys[1].q === 'U12' && s2.ys[1].r && !a.circuit.phasor ? '' : 'older file: ' + JSON.stringify(s2);
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  // the three views of the window of the plots: together where there is room, one at a time on a phone
  ['power views, curves and phasors', async (pg) => { await power(pg, RLAC); await settle(pg); await views(pg, 'tp'); }, 'body'],
  ['power views, phasors chained', async (pg) => { await power(pg, RLAC); await settle(pg); await views(pg, 'p', { pm: 't' }); }, 'body'],
  ['power views, triangles', async (pg) => { await power(pg, RLAC); await settle(pg); await views(pg, 'r'); }, 'body'],
  ['power views, all three', async (pg) => { await power(pg, RLAC); await settle(pg); await views(pg, 'tpr'); }, 'body'],
  ['power views, three-phase', async (pg) => { await power(pg, THREE); await settle(pg); await views(pg, 'tp'); }, 'body'],
  ['power views, under the circuit', async (pg) => {
    await pg.evaluate(() => DCS.app.LS.set('dcs.plotPos', 'bottom'));
    await power(pg, THREE); await settle(pg); await views(pg, 'tpr');
  }, 'body', async (pg) => { await pg.evaluate(() => { DCS.app.LS.set('dcs.plotPos', ''); localStorage.removeItem('dcs.plotPos'); }); }],
  // (no plot yet: a button of the layout opens the views, with the voltage and the current of the source)
  ['power views, opened by a layout button', async (pg) => {
    await power(pg, RLAC); await settle(pg);
    await pg.evaluate(() => DCS.app.ui.setLayout(DCS.app.ui.plotPos() === 'float' ? 'side' : DCS.app.ui.plotPos()));
    await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => { const a = DCS.app, s = a.circuit.sweep, v = a.circuit.comps.find(c => c.name === 'V1'); return s && s.ys.length === 2 && s.ys.every(y => y.id === v.id) && !a.ui.sweep.win.hidden ? '' : 'not opened: ' + JSON.stringify(s); });
    if (bad) throw new Error(bad);
  }, 'body'],
  /* play, pause and stop (Franco, 30/12/2026: « se debería poder hacer pause, y play y stop. de este modo, el
   * usuario puede congelar la imagen y analizar la relación entre las señales temporales y los fasores »): paused,
   * the instant stays, its line and its dots too; a click on the curves moves it; stop: the drawing at rest */
  ['power views, the phasors rotate', async (pg) => {
    await power(pg, RLAC); await settle(pg); await views(pg, (await multiViews(pg)) ? 'tp' : 'p');
    // (the panel of the side, left open by a screen before this one, lies over the plots of a tablet: the click
    // on the curves went to its table)
    await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
    const out = [];
    const st = () => pg.evaluate(() => { const w = DCS.app.ui.sweep.win, b = w.querySelector('.sw-spin:not(.sw-stop)'), s = w.querySelector('.sw-stop'), z = DCS.app.ui.sweep.spinState();
      return { on: b.classList.contains('on'), lab: Array.from(b.querySelectorAll('.sw-two > span')).filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => e.textContent).join('|'), stop: !!s && s.checkVisibility() && !s.disabled, shown: !!s && s.checkVisibility(), box: [b, s].map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width); }).join(' '), x: z.x, act: z.on, run: z.run, tips: DCS.app.ui.sweep.phHits().map((h) => [Math.round(h.x), Math.round(h.y)]).join(' ') }; });
    const rest = await st();
    if (rest.on || rest.stop || !rest.shown || rest.act) out.push('at rest: ' + JSON.stringify(rest));
    await click(pg, '.swmon .sw-spin:not(.sw-stop)'); await pg.waitForTimeout(600);
    const a = await st(); await pg.waitForTimeout(300); const a2 = await st();
    if (!a.on || !a.stop || !a.run || !(a2.x !== a.x) || a2.tips === a.tips) out.push('rotating: ' + JSON.stringify([a, a2]));
    if (a.lab === rest.lab) out.push('the button does not say « Pause » while the phasors turn: ' + a.lab);
    if (a.box !== rest.box) out.push('the buttons move when the phasors start to turn: ' + rest.box + ' then ' + a.box);
    await click(pg, '.swmon .sw-spin:not(.sw-stop)'); await pg.waitForTimeout(250);
    const p = await st(); await pg.waitForTimeout(350); const p2 = await st();
    if (p.on || !p.stop || !p.act || p.run || p2.x !== p.x || p2.tips !== p.tips || p.tips === rest.tips) out.push('paused, the picture does not stay: ' + JSON.stringify([p, p2]));
    // (frozen: each curve at that instant is the projection of its phasor, × √2 — the cosine of the sheet)
    const proj = await pg.evaluate(() => { const a = DCS.app, z = a.ui.sweep.spinState(), M = a.ui.sweep.phasors, T = a.pw.T, w = z.angle;
      // (the voltages: the current of a source is plotted with the sign of its arrow, another story)
      return M.items.filter((it) => a.circuit.sweep.ys[it.idx].q === 'v').map((it) => { const id = a.circuit.sweep.ys[it.idx].id, q = a.circuit.sweep.ys[it.idx].q; const ys = DCS.power.uniform(a.pw.tab, a.pw.T, 0, (s) => s.res.el[id][q]), N = ys.length, k = Math.round(((z.t - a.pw.tab[0].t) / T % 1 + 1) % 1 * N) % N;
        const re = it.z.re * Math.cos(w) - it.z.im * Math.sin(w), im = it.z.re * Math.sin(w) + it.z.im * Math.cos(w); return [ys[k], Math.SQRT2 * (DCS.comp.wave.cos ? re : im), Math.SQRT2 * Math.hypot(it.z.re, it.z.im)]; }); });
    if (proj.length !== 3 || proj.some((q) => Math.abs(q[0] - q[1]) > 0.06 * q[2] + 1e-6)) out.push('paused: the projection of a phasor is not the value of its curve at that instant: ' + JSON.stringify(proj.map((q) => q.map((v) => Math.round(v * 100) / 100))));
    // a click on the curves: the instant goes there, and waits
    if (await multiViews(pg)) {
      const b = await pg.evaluate(() => { const e = Array.from(document.querySelectorAll('.swmon .sw-t .sw-cv')).filter((c) => c.checkVisibility())[0]; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), P = DCS.iv.PAD; return [r.x + P.L, r.y, r.width - P.L - P.R, r.height, DCS.app.ui.sweep.timeWins()[0].win.v1]; });
      await pg.mouse.click(b[0] + 0.25 * b[2], b[1] + b[3] / 2); await pg.waitForTimeout(300);
      const c = await st();
      if (Math.abs(c.x - 0.25 * b[4]) > 0.03 * b[4] || c.run || !c.act || c.tips === p.tips) out.push('a click on the curves does not move the frozen instant: ' + JSON.stringify(c) + ' of ' + b[4]);
    }
    await click(pg, '.swmon .sw-spin:not(.sw-stop)'); await pg.waitForTimeout(300);
    const again = await st();
    if (!again.on || !again.run) out.push('play again after a pause: ' + JSON.stringify(again));
    await click(pg, '.swmon .sw-stop'); await pg.waitForTimeout(300);
    const end = await st();
    if (end.on || end.stop || end.act || end.tips !== rest.tips) out.push('stop does not bring the drawing at rest back: ' + JSON.stringify([rest, end]));
    // (the voltages chained: nothing turns, no button says so)
    await pg.evaluate(() => { DCS.app.circuit.sweep.pm = 't'; DCS.app.circuitChanged(); }); await pg.waitForTimeout(350);
    if (await pg.evaluate(() => Array.from(document.querySelectorAll('.swmon .sw-spin')).some((e) => e.checkVisibility()))) out.push('« Rotate » is offered with the voltages chained');
    if (out.length) throw new Error(out.join(' · '));
  }, 'body'],
  // (the pictures of the plots hold the phasors and the triangles shown)
  ['power views, in the pictures', async (pg) => {
    await power(pg, RLAC); await settle(pg);
    const pic = () => pg.evaluate(() => { const u = DCS.app.ui, p = u.plotPicture('svg'), s = p.text || p; return [u.plotSpecs().map(q => q.kind || 't').join(), /^<svg/.test(s), /∠/.test(s), /cos φ/.test(s)]; });
    await views(pg, 'p'); const a = await pic();
    await views(pg, 'r'); const b = await pic();
    if (!/ph/.test(a[0]) || !a[1] || !a[2] || !/tri/.test(b[0]) || !b[1] || !b[3]) throw new Error('phasors: ' + JSON.stringify(a) + ', triangles: ' + JSON.stringify(b));
  }, 'body'],
  // the motor behind a line R–L: the same power, more current (the app solves again with the voltage it has)
  ['power motor behind a line', async (pg) => {
    await power(pg, MOTLINE); await settle(pg);
    for (let k = 0; k < 60; k++) { await pg.waitForTimeout(100); }
    const bad = await pg.evaluate(() => {
      const a = DCS.app, M = a.pw && a.pw.el[a.circuit.comps.find(q => q.name === 'M1').id];
      if (!M) return 'no RMS values';
      if (Math.abs(M.P - 4000 / 0.85) > 0.005 * 4000 / 0.85) return 'P = ' + M.P;
      if (!(M.V < 395)) return 'U = ' + M.V;
      return M.I > 8.2825 * 1.005 ? '' : 'I = ' + M.I;
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  // components and wires at 45°: a Δ load of loose R and C (400 V across each), a Y one with its neutral (230 V);
  // the same values after a save and after a share link
  ['power diagonal, Δ and Y loads', async (pg) => {
    const bad = [];
    for (const [spec, exp] of [[DIAG_D, { R1: ['P', 4000], C1: ['Q', -2513.3], R2: ['P', 1600] }], [DIAG_Y, { R1: ['P', 1066.7], R2: ['P', 533.3], C1: ['Q', -670.2] }]]) {
      await power(pg, spec); await settle(pg);
      const check = (when) => pg.evaluate(([exp, when]) => {
        const a = DCS.app, out = [];
        for (const n in exp) {
          const c = a.circuit.comps.find(q => q.name === n), e = c && a.pw && a.pw.el[c.id];
          if (!e || Math.abs(e[exp[n][0]] - exp[n][1]) > 0.002 * Math.abs(exp[n][1])) out.push(when + ' ' + n + ' ' + exp[n][0] + ' = ' + (e && e[exp[n][0]]));
          if (n === 'C1' && c && !c.diag) out.push(when + ' ' + n + ' not in diagonal');
        }
        return out.join('; ');
      }, [exp, when]);
      bad.push(await check('drawn'));
      await pg.evaluate(() => { const a = DCS.app; a.loadCircuit(JSON.parse(JSON.stringify(a.circuit)), { fit: true }); });
      await pg.waitForTimeout(100); await settle(pg);
      bad.push(await check('saved'));
      await pg.evaluate(async () => { const a = DCS.app; await a.openShared(await a.shareLink()); });
      await pg.waitForTimeout(200); await settle(pg);
      bad.push(await check('shared'));
    }
    if (bad.filter(Boolean).length) throw new Error(bad.filter(Boolean).join('; '));
  }, 'body'],
  ['power diagonal, 45° button', async (pg) => {
    await power(pg, DIAG_D); await settle(pg); await select(pg, 'C1');
    await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
    const bad = await pg.evaluate(() => {
      const b = document.querySelector('#selbar [data-act=diag]');
      if (!b || !b.checkVisibility() || !b.classList.contains('on')) return 'no 45° button, on, for a component in diagonal';
      b.click();
      const c = DCS.app.circuit.comps.find(q => q.name === 'C1');
      if (c.diag) return 'the 45° button did not take it out of the diagonal';
      DCS.app.undo();
      return '';
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  // (an analog sheet: no diagonal, whatever the file says, and no 45° button)
  ['analog sheet, no diagonal', async (pg) => {
    await pg.evaluate(() => { const a = DCS.app; a.loadCircuit({ comps: [{ id: 'c1', type: 'resistor', name: 'R1', x: 0, y: 0, rot: 5, props: { R: 100 }, diag: true }, { id: 'c2', type: 'ground', name: '', x: 4, y: 2, rot: 0, props: {} }], wires: [{ id: 'w1', x1: 2, y1: 0, x2: 4, y2: 0 }, { id: 'w2', x1: 4, y1: 0, x2: 4, y2: 2 }] }, { fit: true }); a.select(['c1']); });
    await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
    const bad = await pg.evaluate(() => {
      const c = DCS.app.circuit.comps[0], b = document.querySelector('#selbar [data-act=diag]');
      return c.diag || c.rot !== 1 ? 'in diagonal on an analog sheet' : b.checkVisibility() ? 'a 45° button on an analog sheet' : '';
    });
    if (bad) throw new Error(bad);
  }, 'body'],
  // the power analyser wired by the student, three LED lamps in Y with the neutral: it reads what the balance
  // gives, the lamps deform the current (PF 0.5…0.6, THD > 100 %) and the neutral carries more than a line
  ['power analyser, LED lamps and neutral', async (pg) => {
    await power(pg, LEDS); await settle(pg);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, id = (n) => a.circuit.comps.find(q => q.name === n).id, m = a.pw && a.pw.meters[id('W1')];
      if (!m || m.mode !== '3N') return 'analyser: mode ' + (m && m.mode);
      const z = ['Z1', 'Z2', 'Z3'].map(n => a.pw.el[id(n)]), P = z.reduce((s, q) => s + q.P, 0);
      if (Math.abs(m.total.P - P) > 0.005 * P) return 'analyser P = ' + m.total.P + ', balance ' + P;
      if (!(z[0].PF > 0.5 && z[0].PF < 0.6) || !(z[0].thdI > 1)) return 'LED lamp PF ' + z[0].PF + ' THD ' + z[0].thdI;
      const iN = m.i[0].map((x, k) => x + m.i[1][k] + m.i[2][k]);
      return DCS.power.rms(iN) > m.ph[0].I ? '' : 'neutral current not larger than a line current';
    });
    if (bad) throw new Error(bad);
    await select(pg, 'W1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true));
  }, '#side'],
  ['power analyser, phasors', async (pg) => {
    await power(pg, LEDS); await settle(pg); await select(pg, 'W1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true));
    await pg.evaluate(() => document.querySelector('[data-antab=an_tab_phasor]').click());
  }, '#side'],
  ['power analyser, spectrum', async (pg) => {
    await power(pg, LEDS); await settle(pg); await select(pg, 'W1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true));
    await pg.evaluate(() => document.querySelector('[data-antab=an_tab_spec]').click());
    if (!(await pg.evaluate(() => !!document.querySelector('[data-anch=I1]')))) throw new Error('no channels on the spectrum');
  }, '#side'],
  // a clamp turned over: a negative power on its phase (the error shown, not corrected)
  ['power analyser, clamp turned over', async (pg) => {
    const spec = JSON.parse(JSON.stringify(LEDS));
    // (turned over: mirrored left ↔ right, its lead still on the same side)
    { const k2 = spec.c.find(q => q[1] === 'K2'); k2[4] = 2; k2[6] = false; }
    await power(pg, spec); await settle(pg);
    const bad = await pg.evaluate(() => { const a = DCS.app, m = a.pw.meters[a.circuit.comps.find(q => q.name === 'W1').id]; return m.ph[1].P < 0 && m.ph[0].P > 0 ? '' : 'P2 = ' + m.ph[1].P; });
    if (bad) throw new Error(bad);
    await select(pg, 'W1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true));
  }, '#side'],
  // without the neutral input: three wires, the totals only (and they are still those of the balance)
  ['power analyser, three wires', async (pg) => {
    const spec = JSON.parse(JSON.stringify(LEDS));
    spec.w = spec.w.filter(w => !(w[0][0] === 12 && w[0][1] === -9));
    await power(pg, spec); await settle(pg);
    const bad = await pg.evaluate(() => {
      const a = DCS.app, id = (n) => a.circuit.comps.find(q => q.name === n).id, m = a.pw.meters[id('W1')];
      if (m.mode !== '3') return 'mode ' + m.mode;
      const P = ['Z1', 'Z2', 'Z3'].reduce((s, n) => s + a.pw.el[id(n)].P, 0);
      return Math.abs(m.total.P - P) < 0.005 * P ? '' : 'P = ' + m.total.P + ', balance ' + P;
    });
    if (bad) throw new Error(bad);
    // (the same from a source in delta: it has no N; three wires, P read by the two-wattmeter method)
    const sd = JSON.parse(JSON.stringify(spec)); sd.c[0][5] = Object.assign({}, sd.c[0][5], { conn: 'D' });
    await power(pg, sd); await settle(pg);
    const badD = await pg.evaluate(() => {
      const a = DCS.app, id = (n) => a.circuit.comps.find(q => q.name === n).id, m = a.pw.meters[id('W1')];
      if (m.mode !== '3') return 'delta: mode ' + m.mode;
      const P = ['Z1', 'Z2', 'Z3'].reduce((s, n) => s + a.pw.el[id(n)].P, 0);
      return Math.abs(m.total.P - P) < 0.005 * P ? '' : 'delta: P = ' + m.total.P + ', balance ' + P;
    });
    if (badD) throw new Error(badD);
    await select(pg, 'W1'); await pg.evaluate(() => DCS.app.ui.showTab('props', true));
  }, '#side'],
  // the oscilloscope of a power sheet: the RMS values and the mean power as dashed levels (on by default)
  ['power oscilloscope, levels', async (pg) => {
    await power(pg, Object.assign({}, LEDS, { sw: { y: [['Z1', 'v'], ['Z1', 'i'], ['Z1', 'p']], t: 1 } })); await settle(pg);
    await pg.waitForTimeout(600);
    const bad = await pg.evaluate(() => { const b = document.querySelector('.sw-lvb'); return b && b.checkVisibility() && b.classList.contains('on') ? '' : 'no levels button, on'; });
    if (bad) throw new Error(bad);
  }, 'body'],
  // the examples of the electrotechnics sheets: each one solves, and shows what its text says
  ['power examples', async (pg) => {
    const keys = await pg.evaluate(() => DCS.examples.keys.filter(DCS.examples.power));
    if (keys.length < 8) throw new Error('electrotechnics examples: ' + keys.length);
    const out = [];
    const run = async (k, before) => {
      await example(pg, k);
      if (before) await pg.evaluate(before);
      for (let q = 0; q < 60 && !(await pg.evaluate(() => !!DCS.app.pw)); q++) await pg.waitForTimeout(100);
      return pg.evaluate(() => { const a = DCS.app, o = {}; if (!a.pw) return null; for (const c of a.circuit.comps) { const e = a.pw.el[c.id], m = a.pw.meters && a.pw.meters[c.id]; o[c.name] = m ? m : e; } return o; });
    };
    for (const k of keys) if (!(await run(k))) out.push(k + ': no RMS values');
    const flip = (n) => `(() => { const a = DCS.app, c = a.circuit.comps.find(q => q.name === '${n}'); c.props.closed = !c.props.closed; a.circuitChanged(); })()`;
    let r = await run('pwrl', flip('S1'));
    if (!r || !(r.V1.cosphi > 0.93 && r.V1.cosphi < 0.97) || !(r.V1.I < 20)) out.push('pwrl compensated: cos φ ' + (r && r.V1.cosphi));
    r = await run('pwres', `(() => { const a = DCS.app; a.circuit.comps.find(q => q.name === 'C1').props.C = 1 / (Math.pow(100 * Math.PI, 2) * 0.1); a.circuitChanged(); })()`);
    if (!r || Math.abs(r.V1.I - 23) > 0.3 || !(r.C1.V > 700)) out.push('pwres at resonance: I ' + (r && r.V1.I));
    r = await run('pwstar');
    if (!r || Math.abs(r.Z1.P - 2560) > 15) out.push('pwstar P ' + (r && r.Z1.P));
    r = await run('pwdelta');
    if (!r || Math.abs(r.Z1.P - 7680) > 40) out.push('pwdelta P ' + (r && r.Z1.P));
    r = await run('pwunbal', flip('S1'));
    if (!r || !(r.R3.V > 260 && r.R1.V < 200)) out.push('pwunbal without neutral: ' + (r && [r.R1.V, r.R3.V]));
    r = await run('pwcomp3');
    if (!r || !(r.G1.PF > 0.94)) out.push('pwcomp3 PF ' + (r && r.G1.PF));
    r = await run('pwdrop');
    if (!r || !(r.VM1.V < 220 && r.VM1.V > 200)) out.push('pwdrop U ' + (r && r.VM1.V));
    r = await run('pwled');
    if (!r || r.W1.mode !== '3N' || !(r.G1.IN > r.G1.IL[0])) out.push('pwled');
    if (out.length) throw new Error(out.join('; '));
    await example(pg, 'pwled');
  }, 'body'],
  // steady state: RMS values only, no time (pill, speed, play / pause) and no cursor on the oscilloscope; with a
  // diode the instant counts (when it conducts): all of them come back
  // dragging the analyser over a three-phase line: the wires that follow it are re-routed, never along or through
  // a wire of another node (the lines must stay three separate nodes)
  ['move keeps the nodes', async (pg) => {
    const SP = { c: [['src3', 'G1', 0, 0, 0, { conn: 'D' }], ['motor', 'M1', 20, -1, 0], ['analyzer', 'W1', 8, -12, 0]],
      w: [[[3, -3], [17, -3]], [[3, -1], [17, -1]], [[3, 1], [17, 1]], [[5, -9], [5, -3]], [[7, -9], [7, -1]], [[9, -9], [9, 1]]] };
    const wide = await pg.evaluate(() => innerWidth >= 900);
    for (const [dx, dy] of (wide ? [[-2, 0], [-4, 2], [-5, 4], [3, 2]] : [[-2, 0]])) {
      await power(pg, SP); await settle(pg);
      const at = await pg.evaluate(() => { const a = DCS.app, v = a.view, r = document.getElementById('cv').getBoundingClientRect(); a.select([]); return { x: r.left + v.ox + 6 * v.scale, y: r.top + v.oy - 13 * v.scale, s: v.scale }; });
      await pg.mouse.move(at.x, at.y); await pg.mouse.down();
      for (let k = 1; k <= 6; k++) await pg.mouse.move(at.x + dx * at.s * k / 6, at.y + dy * at.s * k / 6);
      await pg.mouse.up(); await pg.waitForTimeout(150);
      const bad = await pg.evaluate(() => {
        const a = DCS.app, n = DCS.netlist.build(a.circuit), id = (nm) => a.circuit.comps.find(c => c.name === nm).id;
        const g = n.compNodes.get(id('G1')), w = n.compNodes.get(id('W1'));
        return new Set(g).size !== 3 || [0, 1, 2].some(k => w[k] !== g[k]) ? 'nodes ' + g.join(',') + ' / ' + w.join(',') : '';
      });
      if (bad) throw new Error(`drag (${dx}, ${dy}): ${bad}`);
    }
  }, 'body'],
  ['power sheet, no time', async (pg) => {
    await power(pg, Object.assign({}, RLAC, { sw: { y: [['R1', 'v']], t: 1 } })); await settle(pg); await pg.waitForTimeout(400);
    const bad = await pg.evaluate(() => ['waveBtn', 'simbar', 'simTime'].filter(id => document.getElementById(id).checkVisibility()).join(', '));
    if (bad) throw new Error('shown: ' + bad);
  }, 'body'],
  ['power sheet with a diode, time', async (pg) => {
    await power(pg, Object.assign({}, RLAC, { c: RLAC.c.map(q => (q[1] === 'R1' ? ['diode', 'D1', 4, -4, 0] : q)), sw: { y: [['L1', 'i']], t: 1 } })); await settle(pg); await pg.waitForTimeout(400);
    // (the pill t = … itself is left out on a narrow screen, on any sheet)
    const bad = await pg.evaluate(() => ['waveBtn', 'simbar'].filter(id => !document.getElementById(id).checkVisibility()).join(', '));
    if (bad) throw new Error('not shown: ' + bad);
  }, 'body'],
  // (what has no meaning on such a sheet is not offered: no transistor in the palette, no DC sweep, no
  // transient, no node names; the value slider of the source is)
  ['power sheet, nothing out of place', async (pg) => {
    await power(pg, RLAC); await settle(pg); await select(pg, 'V1');
    await pg.evaluate(() => document.getElementById('side').classList.remove('open'));
    const bad = await pg.evaluate(() => {
      const shown = (e) => !!e && e.checkVisibility(), out = [];
      for (const b of document.querySelectorAll('#palComps .comp')) if (shown(b) && !['acv', 'src3', 'plate1', 'load3', 'bank3', 'motor', 'nlload', 'analyzer', 'clamp', 'resistor', 'inductor', 'capacitor', 'switch', 'button', 'diode', 'ammeter', 'voltmeter', 'ground'].includes(b.dataset.key)) out.push('palette: ' + b.dataset.key);
      for (const q of ['#selbar [data-act=sweep]', '#viewbar [data-show=showNodes]', '#simMode', '#simReset']) if (shown(document.querySelector(q))) out.push(q);
      if (!shown(document.querySelector('#selbar [data-act=slider]'))) out.push('no value slider for the source');
      return out.join(', ');
    });
    if (bad) throw new Error(bad);
  }, 'body']
];

/* an electrotechnics sheet: R = 10 Ω and L = 31.83 mH (X = 10 Ω at 50 Hz) in series on 230 V */
const RLAC = { c: [['acv', 'V1', 0, 0, 1, { Vrms: 230 }], ['resistor', 'R1', 4, -4, 0, { R: 10 }], ['inductor', 'L1', 8, 0, 1, { L: 0.0318310 }]],
  w: [[[0, -2], [0, -4], [2, -4]], [[6, -4], [8, -4], [8, -2]], [[8, 2], [8, 4], [0, 4], [0, 2]]] };
/* three-phase: a source, a Y load, a motor and a capacitor bank on the same lines */
const THREE = { c: [['src3', 'G1', 0, 0, 0], ['load3', 'Z1', 20, 0, 0, { zt: 'RL', R: 40, L: 0.0954930 }], ['motor', 'M1', 20, 12, 0], ['bank3', 'B1', 30, 0, 0, { Qc: 2000 }]],
  w: [[[3, -3], [17, -3]], [[3, -1], [17, -1]], [[3, 1], [17, 1]], [[3, 3], [17, 3]], [[15, -3], [15, 10], [17, 10]], [[14, -1], [14, 12], [17, 12]], [[13, 1], [13, 14], [17, 14]],
    [[12, -3], [12, -6], [26, -6], [26, -2], [27, -2]], [[11, -1], [11, -7], [25, -7], [25, 0], [27, 0]], [[10, 1], [10, -8], [24, -8], [24, 2], [27, 2]]] };
/* the motor behind a line of 2 Ω + j1 Ω per phase */
const RCRL = { c: [['acv', 'V1', 0, 0, 1, { Vrms: 230 }], ['resistor', 'R1', 6, -4, 0, { R: 1000 }], ['capacitor', 'C1', 12, 0, 1, { C: 1e-6 }], ['resistor', 'R2', 20, -1, 1, { R: 1000 }], ['inductor', 'L1', 20, 5, 1, { L: 0.39 }], ['ground', '', 0, 6, 0], ['ground', '', 12, 6, 0], ['ground', '', 20, 10, 0]],
  w: [[[0, -2], [0, -4], [4, -4]], [[8, -4], [12, -4], [12, -2]], [[12, -4], [20, -4], [20, -3]], [[20, 1], [20, 3]], [[20, 7], [20, 10]], [[12, 2], [12, 6]], [[0, 2], [0, 6]]] };
const MOTLINE = { c: [['src3', 'G1', 0, 0, 0, { conn: 'D' }], ['motor', 'M1', 20, 0, 0]].concat([-3, -1, 1].map((y, q) => ['resistor', 'R' + (q + 1), 7, y, 0, { R: 2 }]), [-3, -1, 1].map((y, q) => ['inductor', 'L' + (q + 1), 11, y, 0, { L: 1 / (100 * Math.PI) }])),
  w: [-3, -1, 1].flatMap((y, q) => [[[3, y], [5, y]], [[13, y], [16 - q, y], [16 - q, [-2, 0, 2][q]], [17, [-2, 0, 2][q]]]]) };
/* loads of loose R and C at 45° (cables at 45° too), Δ on a source in Δ and Y with its neutral */
const DIAG_D = { c: [['src3', 'G1', 0, 0, 0, { conn: 'D' }], ['resistor', 'R1', 17, -3, 1, { R: 40 }, false, true], ['capacitor', 'C1', 23, -3, 0, { C: 50e-6 }, false, true], ['resistor', 'R2', 20, 0, 0, { R: 100 }]],
  w: [[[20, -6], [19, -5]], [[15, -1], [14, 0]], [[20, -6], [21, -5]], [[25, -1], [26, 0]], [[14, 0], [18, 0]], [[22, 0], [26, 0]],
    [[3, -3], [9, -3], [9, -8], [20, -8], [20, -6]], [[3, -1], [12, -1], [12, 0], [14, 0]], [[3, 1], [26, 1], [26, 0]]] };
const DIAG_Y = { c: [['src3', 'G1', 0, 0, 0], ['resistor', 'R1', 20, -3, 1, { R: 50 }], ['resistor', 'R2', 18, 2, 1, { R: 100 }, false, true], ['capacitor', 'C1', 22, 2, 0, { C: 40e-6 }, false, true]],
  w: [[[20, -1], [20, 0]], [[3, -3], [12, -3], [12, -6], [20, -6], [20, -5]], [[3, -1], [10, -1], [10, 6], [16, 6], [16, 4]], [[3, 1], [8, 1], [8, 7], [24, 7], [24, 4]], [[3, 3], [3, 9], [20, 9], [20, 0]]] };
/* three LED lamps of 100 W in Y with the neutral, a power analyser wired on the lines (L1 L2 L3 N), its three
 * clamps on the lines, their arrows toward the lamps */
const LEDS = { c: [['src3', 'G1', 0, 0, 0], ['nlload', 'Z1', 18, 4, 1, { preset: 'led', Pn: 100 }], ['nlload', 'Z2', 22, 4, 1, { preset: 'led', Pn: 100 }], ['nlload', 'Z3', 26, 4, 1, { preset: 'led', Pn: 100 }],
  ['analyzer', 'W1', 9, -12, 0], ['clamp', 'K1', 16, -3, 0, {}, true], ['clamp', 'K2', 20, -1, 0, {}, true], ['clamp', 'K3', 24, 1, 0, {}, true]],
  w: [[[3, -3], [18, -3], [18, 2]], [[3, -1], [22, -1], [22, 2]], [[3, 1], [26, 1], [26, 2]], [[18, 6], [22, 6], [26, 6]], [[3, 3], [3, 8], [14, 8], [14, 6], [18, 6]],
    [[6, -9], [6, -3]], [[8, -9], [8, -1]], [[10, -9], [10, 1]], [[12, -9], [12, 8]],
    [[14, -15], [16, -15], [16, -4]], [[14, -14], [20, -14], [20, -2]], [[14, -13], [24, -13], [24, 0]]] };
const power = (pg, spec, ac) => pg.evaluate(([spec, ac]) => { const a = DCS.app; a.loadCircuit(Object.assign(DCS.examples.make(spec), { kind: 'power', ac: ac || { f: 50, V: 230, U: 400 } }), { fit: true }); a.ui.syncControls(); }, [spec, ac]);
const settle = async (pg) => { for (let k = 0; k < 40 && !(await pg.evaluate(() => !!DCS.app.pw)); k++) await pg.waitForTimeout(100); };
// the window of the plots of an electrotechnics sheet on these views (pv: letters of « tpr »), with the voltages and
// the current of the circuit R–L, or the voltages and the currents of the three-phase load
// (room for several views at a time: not on a phone)
const multiViews = (pg) => pg.evaluate(() => !(window.innerWidth < 700 || window.innerHeight < 560));
const views = async (pg, pv, more) => {
  await pg.evaluate(([pv, more]) => { const a = DCS.app, three = a.circuit.comps.find(c => c.type === 'load3'), id = (n) => a.circuit.comps.find(c => c.name === n).id;
    const ys = three ? ['V1', 'V2', 'V3', 'I1', 'I2', 'I3'].map((q, k) => ({ id: three.id, q, c: k })) : [{ id: id('V1'), q: 'v', c: 0 }, { id: id('R1'), q: 'v', c: 1 }, { id: id('L1'), q: 'v', c: 2 }, { id: id('V1'), q: 'i', c: 3 }];
    a.circuit.sweep = Object.assign({ x: null, t: 1, pv, ys }, more || {}); a.circuitChanged(); }, [pv, more || null]);
  await pg.waitForTimeout(500);
};

const IMPULSE = { c: [['isource', 'I1', 0, 5, 3, { I: 1e-3, wave: 'square', lo: -1e-3, duty: 50, f: 50 }], ['inductor', 'L1', 8, 5, 1, { L: 0.82 }], ['ground', '', 4, 9, 0]],
  w: [[[0, 3], [0, 2], [8, 2], [8, 3]], [[0, 7], [0, 9], [8, 9], [8, 7]]], sw: { y: [['L1', 'v'], ['L1', 'i']], t: 1 }, sim: { ss: 1 } };

const JOIN = { c: [['din', 'A', 0, 0, 0, { bits: 2 }], ['din', 'B', 0, 4, 0], ['dbtn', 'BTN1', 0, 8, 0], ['dand', '', 12, 2, 0, { bits: 2 }], ['dout', 'Y', 18, 2, 0, { bits: 2 }]],
  w: [[[2, 0], [10, 0], [10, 1]], [[2, 4], [6, 4], [6, 3], [10, 3]], [[2, 8], [6, 8], [6, 4]], [[14, 2], [16, 2]]] };

(async () => {
  const args = process.argv.slice(2);
  const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
  const site = args.find(a => /^https?:/.test(a));
  const jobs = args.includes('--jobs') ? +args[args.indexOf('--jobs') + 1] || 1 : 4;
  const only = args.includes('--only') ? String(args[args.indexOf('--only') + 1] || '') : '';
  const pick = args.filter((a, i) => !a.startsWith('--') && !['--shots', '--jobs', '--only', '--split'].includes(args[i - 1]) && a !== site);
  const sizes = Object.keys(SIZES).filter(k => !pick.some(p => SIZES[p]) || pick.includes(k));
  const langs = LANGS.filter(l => !pick.some(p => LANGS.includes(p)) || pick.includes(l));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const URL = site || 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  let faults = 0, looked = 0;
  // one size in one language: its screens one after the other, in a page of its own
  // --split n: the screens of a size and a language are looked at in n runs side by side, each with its own page
  // (a screen opens and closes by itself, so a run can start anywhere in the list)
  const list = SCREENS.filter((q) => !only || q[0].includes(only));
  const split = args.includes('--split') ? Math.max(1, Math.min(list.length || 1, Math.round(+args[args.indexOf('--split') + 1]) || 1)) : 1;
  async function combo(sz, lang, k) {
    const S = SIZES[sz], log = [];
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, hasTouch: S.phone, isMobile: S.phone, deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    const errors = [];
    pg.on('pageerror', (e) => errors.push(e.message));
    await pg.goto(URL); await pg.waitForTimeout(400);
    // (no animation, no transition: a screen is looked at as it ends up, not half-way through its entrance)
    await pg.addStyleTag({ content: '*, *::before, *::after{animation-duration:0s !important; animation-delay:0s !important; transition-duration:0s !important; transition-delay:0s !important}' });
    await pg.evaluate((l) => document.querySelector('button[data-lang=' + l + ']').click(), lang);
    for (const [name, open, root, close] of list.slice(Math.round(list.length * k / split), Math.round(list.length * (k + 1) / split))) {
      let found;
      try {
        const own = await open(pg);
        await pg.waitForTimeout(350);
        found = Array.isArray(own) ? own : await pg.evaluate(audit, root);
      } catch (e) { found = [{ kind: 'error', where: name, text: e.message.split('\n')[0] }]; }
      for (const m of errors.splice(0)) found.push({ kind: 'error', where: 'page', text: m });
      looked++;
      if (found.length) {
        faults += found.length;
        log.push(`\n${sz} ${S.width}×${S.height} · ${lang} · ${name}`);
        for (const f of found) log.push(`  ${f.kind.padEnd(9)} ${f.text}\n            ${f.where}`);
        if (shots) await pg.screenshot({ path: path.join(shots, `${sz}-${lang}-${name.replace(/[^\w]+/g, '_')}.png`) });
      }
      try { if (close) await close(pg); await closeAll(pg); await pg.waitForTimeout(120); } catch (e) { /* the next screen says so */ }
    }
    await ctx.close();
    if (log.length) console.log(log.join('\n'));
  }
  // (a few at a time: most of the time is spent waiting for the screens to settle)
  const todo = [];
  for (const sz of sizes) for (const lang of langs) for (let k = 0; k < split; k++) todo.push([sz, lang, k]);
  const worker = async () => { for (let c = todo.shift(); c; c = todo.shift()) await combo(c[0], c[1], c[2]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, todo.length)) }, worker));
  await browser.close();
  server.close();
  console.log(`\n${looked} screens looked at (${sizes.join(', ')} × ${langs.join(', ')}): ` + (faults ? faults + ' fault(s)' : 'no fault'));
  process.exit(faults ? 1 : 0);
})();
