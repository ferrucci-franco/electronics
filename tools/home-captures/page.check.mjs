/* The home page in a real browser: nothing wider than the screen from 320 to 1920 px in the three languages, the
 * window of the top plays and goes from one app to the next, the cards play only on screen, the pause button, the
 * sections and their backgrounds, the search, the languages, the two themes and their captures, « reduce motion »
 * and a phone.
 * The site must be served (node tools/home-captures/serve.mjs; HOME_BASE says otherwise). Playwright as in
 * record.mjs (PLAYWRIGHT, CHROMIUM):   node tools/home-captures/page.check.mjs */
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(process.env.PLAYWRIGHT ? path.join(process.env.PLAYWRIGHT, 'package.json') : import.meta.url);
const { chromium } = require('playwright'), BASE = process.env.HOME_BASE || 'http://localhost:8765/';
const br = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
let bad = 0; const ok = (name, v, extra) => { if (!v) bad++; console.log((v ? 'ok   ' : 'FAIL ') + name + (v ? '' : ' ' + JSON.stringify(extra))); };
const open = async (vp, opts = {}) => { const cx = await br.newContext({ viewport: vp, serviceWorkers: 'block', locale: opts.locale || 'en-US', reducedMotion: opts.reduced ? 'reduce' : 'no-preference', colorScheme: opts.dark ? 'dark' : 'light', hasTouch: !!opts.touch, isMobile: !!opts.touch });
  await cx.route(/goatcounter|gc\.zgo\.at/, (r) => r.abort()); const pg = await cx.newPage(); pg.errs = []; pg.on('pageerror', (e) => pg.errs.push(String(e))); await pg.goto(BASE); await pg.waitForTimeout(1500); return pg; };
// widths: nothing wider than the screen, in the three languages
for (const w of [320, 360, 390, 600, 768, 820, 1024, 1280, 1440, 1920]) {
  const pg = await open({ width: w, height: 800 });
  for (const lang of ['en', 'fr', 'es']) {
    await pg.click(`#btn-${lang}`); await pg.waitForTimeout(150);
    const r = await pg.evaluate(() => { const W = document.documentElement.clientWidth; const out = [...document.querySelectorAll('.top *, .hero *, .navrow > *, .card, .sec-head, footer *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > W + 0.5 || b.left < -0.5) && !e.closest('.nav'); }).slice(0, 4).map((e) => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right)); return { sw: document.documentElement.scrollWidth, W, out }; });
    ok(`${w}px ${lang}: nothing wider than the screen`, r.sw <= r.W && !r.out.length, r);
  }
  ok(`${w}px: no error`, !pg.errs.length, pg.errs); await pg.context().close();
}
let pg = await open({ width: 1440, height: 900 });
await pg.waitForTimeout(1500);
ok('the window of the top plays its film', await pg.evaluate(() => document.getElementById('showScreen').classList.contains('playing') && !document.getElementById('showVideo').paused && /bloquitos-hero\.mp4$/.test(document.getElementById('showVideo').src)));
await pg.waitForTimeout(9000);
ok('…and goes on to the next app by itself', await pg.evaluate(() => /circuit-simulator-hero/.test(document.getElementById('showVideo').src) && document.getElementById('showLink').getAttribute('href') === 'circuit-simulator/' && document.querySelectorAll('#showTabs button')[1].classList.contains('active')), await pg.evaluate(() => document.getElementById('showVideo').src));
await pg.click('#showTabs button:nth-child(3)'); await pg.waitForTimeout(1200);
ok('a tab of the window shows its app', await pg.evaluate(() => /unditas-hero/.test(document.getElementById('showVideo').src) && document.getElementById('showLink').href === 'https://www.unditas.com/' && document.getElementById('showUrl').textContent === 'unditas.com'));
ok('the theme button shows the 🌗 of the apps', await pg.evaluate(() => document.getElementById('themeBtn').textContent.trim() === '🌗' && !document.querySelector('#themeBtn svg')));
ok('32 cards, 31 with a capture, each leading somewhere', await pg.evaluate(() => { const c = [...document.querySelectorAll('.card')]; return c.length === 32 && c.filter((a) => a.querySelector('video')).length === 31 && c.every((a) => a.getAttribute('href')) && c.every((a) => a.querySelector('h3 span').textContent && a.querySelector('p').textContent); }));
await pg.evaluate(() => window.scrollTo(0, 900)); await pg.waitForTimeout(2000);
const play = () => pg.evaluate(() => { const vs = [...document.querySelectorAll('.card video')]; const inView = (v) => { const b = v.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; }; return { playing: vs.filter((v) => !v.paused).length, off: vs.filter((v) => !v.paused && !inView(v)).length, loaded: vs.filter((v) => v.getAttribute('src')).length, seen: vs.filter(inView).length }; });
let p = await play();
ok('the cards on screen play, the others neither play nor load', p.playing >= 3 && p.off === 0 && p.loaded <= p.seen + 3 && p.loaded < 14, p);
await pg.click('#motionBtn'); await pg.waitForTimeout(400); p = await play();
ok('the pause button stops every film', p.playing === 0 && await pg.evaluate(() => document.getElementById('showVideo').paused && document.getElementById('motionBtn').getAttribute('aria-pressed') === 'false' && localStorage.getItem('home.motion') === 'off'), p);
await pg.hover('.card:not([hidden]) >> nth=4'); await pg.waitForTimeout(700); p = await play();
ok('…and a card under the pointer still plays', p.playing === 1, p);
await pg.mouse.move(5, 5); await pg.click('#motionBtn'); await pg.waitForTimeout(600); p = await play();
ok('…and it starts them again', p.playing >= 3, p);
// sections
await pg.click('#nav button[data-id=control]'); await pg.waitForTimeout(300);
ok('a section alone: its cards only, the address says it', await pg.evaluate(() => [...document.querySelectorAll('.sec:not([hidden])')].map((s) => s.id).join() === 'sec-control' && location.hash === '#control' && document.querySelectorAll('.sec:not([hidden]) .card').length === 5 && document.querySelector('#nav button[data-id=control]').classList.contains('active')));
await pg.click('#nav button[data-id=all]'); await pg.waitForTimeout(200);
ok('All: every section back', await pg.evaluate(() => document.querySelectorAll('.sec:not([hidden])').length === 5 && location.hash === ''));
// search
await pg.keyboard.press('/'); await pg.keyboard.type('fourier'); await pg.waitForTimeout(300);
const found = await pg.evaluate(() => ({ n: document.querySelectorAll('.card:not([hidden])').length, secs: [...document.querySelectorAll('.sec:not([hidden])')].map((s) => s.id + ':' + s.querySelector('.count').textContent), focus: document.activeElement.id }));
ok('« / » goes to the search; « fourier » finds its demos', found.focus === 'find' && found.n >= 4 && found.n <= 8, found);
await pg.fill('#find', 'péndulo'); await pg.waitForTimeout(200);
ok('a word of another language, with its accent, finds too', await pg.evaluate(() => document.querySelectorAll('.card:not([hidden])').length >= 2));
await pg.fill('#find', 'zzzz'); await pg.waitForTimeout(200);
ok('nothing found: said', await pg.evaluate(() => !document.getElementById('empty').hidden && /zzzz/.test(document.getElementById('empty').textContent) && document.querySelectorAll('.sec:not([hidden])').length === 0));
await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
ok('Esc empties the search', await pg.evaluate(() => document.querySelectorAll('.card:not([hidden])').length === 32 && document.getElementById('empty').hidden));
// languages
await pg.evaluate(() => { window.scrollTo(0, 900); document.querySelector('.card').__same = true; }); await pg.waitForTimeout(1500); await pg.click('#btn-fr'); await pg.waitForTimeout(300);
ok('French: the words change, the films keep playing (the cards are not rebuilt)', await pg.evaluate(() => document.documentElement.lang === 'fr' && /Démos interactives/.test(document.getElementById('hero-title').textContent) && /Signaux/.test(document.querySelector('.sec h2').textContent) && document.querySelector('.card h3 span').textContent.includes('Complexes') && !document.getElementById('showVideo').paused && document.querySelector('.card').__same === true && localStorage.getItem('lang') === 'fr'));
// each section on a band of its own colour, as wide as the window; the cards are the only boxes
const bands = () => pg.evaluate(() => [...document.querySelectorAll('.sec')].map((s) => { const b = getComputedStyle(s, '::before'), box = getComputedStyle(s); return { bg: b.backgroundImage, w: parseFloat(b.width), radius: box.borderRadius, border: box.borderTopWidth, shadow: box.boxShadow, own: box.backgroundColor }; }));
const light = await bands();
ok('each section has a background of its own, as wide as the window, and is not a box', new Set(light.map((b) => b.bg)).size === 5 && light.every((b) => /gradient/.test(b.bg) && b.w >= 1440 && b.radius === '0px' && b.border === '0px' && b.shadow === 'none' && b.own === 'rgba(0, 0, 0, 0)'), light);
const files = () => pg.evaluate(() => ({ imgs: [...document.querySelectorAll('.card .media img')].map((i) => i.getAttribute('src')), vids: [...document.querySelectorAll('.card video')].map((v) => v.getAttribute('src')).filter(Boolean), top: document.getElementById('showVideo').dataset.src, topImg: document.getElementById('showImg').getAttribute('src') }));
let f = await files();
ok('light theme: every small window shows its page in its light theme', f.imgs.length === 31 && f.imgs.every((x) => !/-dark/.test(x)) && f.vids.every((x) => !/-dark/.test(x)) && !/-dark/.test(f.top), f);
await pg.evaluate(() => window.scrollTo(0, 900)); await pg.waitForTimeout(1500);
const before = await pg.evaluate(() => { const v = [...document.querySelectorAll('.card video')].find((v) => !v.paused); v.__mark = true; return v.currentTime; });
await pg.evaluate(() => document.getElementById('themeBtn').click()); await pg.waitForTimeout(1500);
f = await files();
ok('dark theme: every small window turns dark (a page with one theme keeps its capture)', f.imgs.filter((x) => /-dark\.webp$/.test(x)).length === 30 && f.imgs.filter((x) => !/-dark/.test(x)).join() === 'assets/home/shower-control.webp' && f.vids.length >= 3 && f.vids.every((x) => /-dark\.mp4$/.test(x) || /shower-control/.test(x)) && /-hero-dark\.mp4$/.test(f.top) && /-hero-dark\.webp$/.test(f.topImg), f);
ok('…the dark pictures are there, and a film that was playing goes on from where it was', await pg.evaluate((t0) => { const v = [...document.querySelectorAll('.card video')].find((v) => v.__mark); const went = (v.currentTime - t0 + v.duration) % v.duration;   /* (a loop: the film may have gone round) */ return !v.paused && went > 0.2 && went < 3 && [...document.querySelectorAll('.card .media')].every((m) => !m.classList.contains('none') || !m.dataset.cap) && [...document.querySelectorAll('.card .media img')].filter((i) => i.complete && i.naturalWidth).length >= 3; }, before), before);
const dark = await bands();
ok('…and each section keeps a background of its own, another than in the light theme', new Set(dark.map((b) => b.bg)).size === 5 && dark.every((b, i) => b.bg !== light[i].bg), dark);
await pg.evaluate(() => document.getElementById('themeBtn').click()); await pg.waitForTimeout(600); f = await files();
ok('back to light: the small windows too', f.imgs.every((x) => !/-dark/.test(x)) && f.vids.every((x) => !/-dark/.test(x)) && !/-dark/.test(f.top), f);
await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(300);
await pg.click('#themeBtn'); ok('theme: dark, and kept', await pg.evaluate(() => document.documentElement.classList.contains('dark') && localStorage.getItem('theme') === 'dark' && getComputedStyle(document.body).backgroundColor === 'rgb(9, 12, 20)'));
await pg.reload(); await pg.waitForTimeout(1000);
ok('after a reload: French and dark still', await pg.evaluate(() => document.documentElement.lang === 'fr' && document.documentElement.classList.contains('dark')));
ok('no error', !pg.errs.length, pg.errs); await pg.context().close();
// reduced motion: nothing plays by itself
pg = await open({ width: 1280, height: 800 }, { reduced: true }); await pg.evaluate(() => window.scrollTo(0, 900)); await pg.waitForTimeout(1500);
ok('« reduce motion »: nothing plays by itself, the still images are there', await pg.evaluate(() => [...document.querySelectorAll('video')].every((v) => v.paused) && document.getElementById('motionBtn').getAttribute('aria-pressed') === 'false' && [...document.querySelectorAll('.card img')].filter((i) => i.complete && i.naturalWidth).length >= 3));
await pg.context().close();
// the system in dark, nothing chosen here: dark from the first picture
pg = await open({ width: 1280, height: 800 }, { dark: true }); await pg.waitForTimeout(800);
ok('a system in dark: the page and its small windows are dark from the start', await pg.evaluate(() => [...document.querySelectorAll('.card .media img')].filter((i) => /-dark\.webp$/.test(i.getAttribute('src'))).length === 30 && /-hero-dark/.test(document.getElementById('showImg').getAttribute('src'))));
await pg.context().close();
// a phone: the smaller film at the top
pg = await open({ width: 390, height: 780 }, { touch: true }); await pg.waitForTimeout(1200);
ok('phone: the window of the top uses the small film', await pg.evaluate(() => /assets\/home\/bloquitos\.mp4$/.test(document.getElementById('showVideo').src)), await pg.evaluate(() => document.getElementById('showVideo').src));
await pg.context().close();
console.log(bad ? bad + ' FAILED' : 'all passed'); await br.close(); process.exit(bad ? 1 : 0);
