/* Records the animated captures of the home page: one short loop for each demo (assets/home/<name>.mp4 and its
 * still image <name>.webp).
 *
 *   node tools/home-captures/record.mjs [name …] [--hero] [--light | --dark] [--keep]     (both themes unless one is asked)
 *
 * The site must be served (node tools/home-captures/serve.mjs; HOME_BASE says otherwise).
 * Needs Playwright (PLAYWRIGHT says where its package is, when it is not installed here), ffmpeg with libx264, and
 * Python with Pillow for the still image and the join of the loop.
 *
 * How a capture is made: the clock of the page is stopped and moved by hand, one frame at a time (so an animation
 * is recorded at its real speed however long a screenshot takes), a pointer is drawn on the page (a headless
 * browser shows none), and each demo has a short script (apps.mjs) written with the helpers below. The last frames
 * are blended into the first one, so the loop has no jump.
 * Libraries a demo asks a CDN for can be served from a folder (HOME_CDN: node_modules with plotly.js-dist-min,
 * mathjax, katex), for a machine that does not reach the CDN. */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS } from './apps.mjs';
import { setTheme } from './theme.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..');
const require = createRequire(process.env.PLAYWRIGHT ? path.join(process.env.PLAYWRIGHT, 'package.json') : import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.HOME_BASE || 'http://localhost:8765/', CDN = process.env.HOME_CDN || '';
const OUT = path.join(REPO, 'assets/home'), FPS = 24;
const args = process.argv.slice(2), HERO = args.includes('--hero'), KEEP = args.includes('--keep');
const THEMES = ['light', 'dark'].filter((t) => args.includes('--' + t) || !(args.includes('--light') || args.includes('--dark')));   // (both, unless one is asked)
const names = args.filter((a) => !a.startsWith('--'));
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const serve = (route, f) => fs.existsSync(f) ? route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: '' });
async function routes(cx) {
  await cx.route(/goatcounter|gc\.zgo\.at/, (r) => r.abort());
  if (!CDN) return;
  const tail = (r, re) => new URL(r.request().url()).pathname.replace(re, '');
  await cx.route(/^https:\/\/cdn\.plot\.ly\/plotly-latest\.min\.js/, (r) => serve(r, CDN + '/plotly.js-dist-min/plotly.min.js'));
  await cx.route(/^https:\/\/(cdn\.plot\.ly\/plotly-2|cdnjs\.cloudflare\.com\/ajax\/libs\/plotly\.js\/2)/, (r) => serve(r, REPO + '/dsp-with-arduino-and-esp32/lib/plotly-2.32.0.min.js'));
  await cx.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/katex@[^/]+\//, (r) => serve(r, CDN + '/katex/' + tail(r, /^\/npm\/katex@[^/]+\//)));
  await cx.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/mathjax@3\//, (r) => serve(r, CDN + '/mathjax/' + tail(r, /^\/npm\/mathjax@3\//)));
}

const POINTER = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 26 26"><path d="M5 3l15.500 9.200-6.900 1.500-3.300 6.700z" fill="#fff" stroke="#10131c" stroke-width="1.700" stroke-linejoin="round"/></svg>`;
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) * (2 - 2 * t) / 2;

/** The helpers a script is written with. Every one of them counts in frames (24 a second). */
function recorder(pg, dir, scale, W, H) {
  let n = 0, cx = W * 0.62, cy = H * 0.62, shown = false;
  const r = {
    pg, frames: () => n,
    /** One frame: the clock of the page goes on by 1/24 s, and the page is photographed. */
    async frame() {
      await pg.clock.runFor(r.step || Math.round(1000 / FPS));
      if (r.settle) await pg.waitForTimeout(r.settle);
      await pg.evaluate(([x, y, s]) => { const c = document.getElementById('__ptr'); if (c) { c.style.transform = `translate(${x - 5}px, ${y - 3}px)`; c.style.opacity = s ? 1 : 0; } }, [cx, cy, shown]);
      await pg.screenshot({ path: path.join(dir, 'f' + String(n++).padStart(4, '0') + '.png'), scale: scale > 1 ? 'device' : 'css' });
    },
    async wait(k) { for (let i = 0; i < k; i++) await r.frame(); },
    /** The pointer glides to a place of the page. */
    async to(x, y, k = 10, each) {
      const x0 = cx, y0 = cy; shown = true;
      for (let i = 1; i <= k; i++) { const t = ease(i / k); cx = x0 + (x - x0) * t; cy = y0 + (y - y0) * t; if (each) await each(cx, cy); await r.frame(); }
    },
    hide() { shown = false; },
    el(sel) { return typeof sel === 'number' ? pg.locator('input[type=range]:visible').nth(sel) : sel.startsWith('text:') ? pg.locator('button:visible, [role=tab]:visible, label:visible, a:visible').filter({ hasText: new RegExp('^\\s*' + sel.slice(5).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first() : pg.locator(sel).first(); },
    async box(sel) { const b = await r.el(sel).boundingBox(); return b && b.y < H && b.y + b.height > 0 && b.x < W ? b : null; },
    /** A slider is moved to a value, over k frames, the pointer on its thumb. */
    async range(sel, to, k = 30) {
      const el = r.el(sel);
      const info = await el.evaluate((e) => ({ v: +e.value, min: +e.min, max: +e.max, step: e.step === 'any' ? 0 : +e.step || 1 }));
      const at = (b, v) => [b.x + 8 + (b.width - 16) * (v - info.min) / (info.max - info.min || 1), b.y + b.height / 2];
      const set = (v) => el.evaluate((e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
      let b = await r.box(sel);
      if (b) { const [x, y] = at(b, info.v); if (Math.hypot(x - cx, y - cy) > 6) await r.to(x, y, 9); } else r.hide();
      for (let i = 1; i <= k; i++) {
        let v = info.v + (to - info.v) * ease(i / k); if (info.step) v = Math.round(v / info.step) * info.step;
        await set(+v.toFixed(6)); b = await r.box(sel); if (b) [cx, cy] = at(b, v); await r.frame();
      }
    },
    /** A click, where the element is: the pointer goes there first. */
    async click(sel, k = 9) {
      const b = await r.box(sel);
      if (b) { await r.to(b.x + b.width / 2, b.y + b.height / 2, k); await pg.mouse.click(cx, cy); await r.ring(); } else { r.hide(); await r.el(sel).evaluate((e) => e.click()); }
      await r.frame();
    },
    /** The middle of an element, on the page. */
    async mid(sel) { const b = await r.el(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
    async clickAt(x, y, k = 9) { await r.to(x, y, k); await pg.mouse.click(x, y); await r.ring(); await r.frame(); },
    async ring() { await pg.evaluate(([x, y]) => { const d = document.createElement('div'); d.className = '__ring'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.documentElement.appendChild(d); setTimeout(() => d.remove(), 420); }, [cx, cy]); },
    /** The mouse is pressed at the first point and taken through the others, k frames for each stretch. */
    async drag(points, k = 18) {
      await r.to(points[0][0], points[0][1], 9); await pg.mouse.move(cx, cy); await pg.mouse.down(); await r.frame();
      for (const [x, y] of points.slice(1)) await r.to(x, y, k, (px, py) => pg.mouse.move(px, py));
      await pg.mouse.up(); await r.frame();
    },
    async select(sel, value) { await r.el(sel).selectOption(value); await r.frame(); },
    async eval(fn, arg) { return pg.evaluate(fn, arg); },
  };
  return r;
}

/** English, where the page offers it (the pages say it in several ways). */
async function english(pg) {
  await pg.evaluate(() => {
    const b = [...document.querySelectorAll('button, [role=tab]')].find((e) => e.textContent.trim() === 'EN' && e.getClientRects().length);
    if (b) { b.click(); return; }
    for (const s of document.querySelectorAll('select')) {
      const o = [...s.options].find((o) => /^en\b/i.test(o.value) || /^english$/i.test(o.textContent.trim()));
      if (o && s.options.length <= 5 && [...s.options].some((x) => /^fr|fran/i.test(x.value + x.textContent))) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return; }
    }
  });
  const trig = pg.locator('#language-trigger');
  if (await trig.count() && await trig.first().isVisible()) {
    await trig.first().click(); await pg.waitForTimeout(150);
    const it = pg.locator('[role=option], [role=menuitem], [role=menuitemradio], li, button').filter({ hasText: /^(EN|English)/ }).filter({ visible: true }).first();
    if (await it.count()) await it.click(); else await pg.keyboard.press('Escape');
  }
}

const br = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
for (const app of APPS.filter((a) => (!names.length || names.includes(a.name)) && a.run && (!HERO || a.hero))) for (const theme of THEMES.filter((t) => !app.themes || app.themes.includes(t))) {
  const dark = theme === 'dark';
  // a card shows its capture small: the page is recorded in a smaller window, so that what it draws is larger
  const scale = HERO ? 2 : 1, t0 = Date.now(), [W, H] = HERO ? [1120, 700] : app.size || [960, 600];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-' + app.name + '-'));
  const cx = await br.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale, serviceWorkers: 'block', locale: 'en-US', colorScheme: theme });
  await routes(cx);
  const pg = await cx.newPage(); const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e).slice(0, 140)));
  if (app.init) await pg.addInitScript(app.init);
  await pg.clock.install();
  await pg.goto(app.url || BASE + app.name + '/' + (app.query || ''), { waitUntil: 'load', timeout: 45000 });
  await pg.waitForTimeout(app.loadWait || 1800);
  if (app.english !== false) { await english(pg); await pg.waitForTimeout(500); }
  // the theme: the page's own switch (theme.mjs); a page that cannot be put in the theme asked is not recorded in it
  const how = await setTheme(pg, dark); if (pg.context().__lum) await pg.context().__lum.close();
  if (!how) { console.log(`${app.name} (${theme}): the page has no switch to this theme — nothing written`); await cx.close(); continue; }
  await pg.waitForTimeout(500);
  await pg.addStyleTag({ content: `#__ptr{position:fixed; left:0; top:0; z-index:2147483647; pointer-events:none; opacity:0; filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
    .__ring{position:fixed; z-index:2147483646; width:34px; height:34px; margin:-17px 0 0 -17px; border-radius:50%; border:2.500px solid rgba(60,110,255,.9); background:rgba(60,110,255,.18); pointer-events:none; animation:__ring .42s ease-out forwards}
    @keyframes __ring{from{transform:scale(.25); opacity:1} to{transform:scale(1.15); opacity:0}}` });
  await pg.evaluate((svg) => { const d = document.createElement('div'); d.id = '__ptr'; d.innerHTML = svg; document.documentElement.appendChild(d); }, POINTER);
  const r = recorder(pg, dir, scale, W, H); r.settle = app.settle || 0; r.step = app.step || 0;   // (step: the time of the page that a frame lasts, for a demo that is slow to watch)
  if (app.before) { try { await app.before(r); } catch (e) { errs.push('before: ' + String(e).slice(0, 200)); } await pg.waitForTimeout(400); }
  await pg.clock.pauseAt(await pg.evaluate(() => Date.now() + 50));
  try { await app.run(r); } catch (e) { errs.push('script: ' + String(e).slice(0, 200)); }
  const n = r.frames(); await cx.close();
  if (n < 12) { console.log(`${app.name} (${theme}): only ${n} frames — nothing written. ${errs.join(' ; ')}`); continue; }
  // the join of the loop, the still image, then the film
  const out = path.join(OUT, app.name + (HERO ? '-hero' : '') + (dark ? '-dark' : '')), ow = HERO ? 1440 : 720, oh = HERO ? 900 : 450;
  execFileSync('python3', [path.join(HERE, 'finish.py'), dir, String(n), String(app.blend === undefined ? 10 : app.blend), String(Math.min(n - 1, app.still === undefined ? Math.round(n * 0.45) : app.still)), out + '.webp', String(ow), String(oh)]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'f%04d.png'), '-vf', `scale=${ow}:${oh}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(app.crf || (HERO ? 22 : 26)), '-g', '240', '-movflags', '+faststart', '-an', out + '.mp4']);
  console.log(`${app.name}${HERO ? ' (hero)' : ''} (${theme}): ${n} frames, ${(n / FPS).toFixed(1)} s, ${Math.round(fs.statSync(out + '.mp4').size / 1024)} kB + ${Math.round(fs.statSync(out + '.webp').size / 1024)} kB, in ${Math.round((Date.now() - t0) / 1000)} s${errs.length ? ' — ' + errs.slice(0, 3).join(' ; ') : ''}`);
  if (KEEP) console.log('  frames kept in ' + dir); else fs.rmSync(dir, { recursive: true, force: true });
}
await br.close();
