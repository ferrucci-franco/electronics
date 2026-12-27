/* The home page and its captures agree: every demo of the list has its capture (a film and a still image, in the
 * light theme and in the dark one — or the page is named as having one theme) or is named as having none, the three apps of the top have their large one, no file is left that no card shows, and
 * none is heavy. Run by the publication (deploy-pages.yml): node tools/home-captures/check.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), DIR = path.join(REPO, 'assets/home');
const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
const between = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('index.html: not found: ' + a); return html.slice(i, j); };
const urls = [...between('const PAGES = [', '// --------- Sections').matchAll(/^\s*url:\s*"([^"]+)"/gm)].map((m) => m[1]);
const featured = [...between('const FEATURED = [', '// --------- Translations').matchAll(/cap:\s*"([^"]+)"/g)].map((m) => m[1]);
const names = (a) => new Set([...between(a, '])').matchAll(/"([^"]+)"/g)].map((m) => m[1]));
const none = names('const NO_CAPTURE = new Set(['), lightOnly = names('const LIGHT_ONLY = new Set([');
const themes = (cap) => lightOnly.has(cap) ? [''] : ['', '-dark'];
const capOf = (u) => /^https?:/.test(u) ? (/timeseries-explorer|unditas/.test(u) ? 'unditas' : null) : u.replace(/\/+$/, '');

let bad = 0; const fault = (m) => { bad++; console.log('FAULT ' + m); };
const size = (f) => fs.existsSync(path.join(DIR, f)) ? fs.statSync(path.join(DIR, f)).size : 0;
const want = new Set();
if (urls.length < 20) fault(`only ${urls.length} demos read from index.html`);
for (const u of urls) {
  const cap = capOf(u);
  if (!/^https?:/.test(u) && !fs.existsSync(path.join(REPO, u, 'index.html'))) fault(`${u}: the card leads to a page that is not in the repository`);
  if (!cap || none.has(cap)) continue;
  for (const th of themes(cap)) for (const [e, max] of [['.mp4', 450e3], ['.webp', 80e3]]) { const ext = th + e; want.add(cap + ext); const s = size(cap + ext); if (!s) fault(`${cap}${ext} is missing (record it: tools/home-captures/record.mjs ${cap}${th ? ' --dark' : ''})`); else if (s > max) fault(`${cap}${ext} weighs ${Math.round(s / 1e3)} kB (more than ${max / 1e3})`); }
}
if (featured.length !== 3) fault(`the top shows ${featured.length} apps, not 3`);
for (const cap of featured) for (const th of themes(cap)) for (const [e, max] of [['.mp4', 1500e3], ['.webp', 200e3]]) { const ext = '-hero' + th + e; want.add(cap + ext); const s = size(cap + ext); if (!s) fault(`${cap}${ext} is missing (record.mjs ${cap} --hero)`); else if (s > max) fault(`${cap}${ext} weighs ${Math.round(s / 1e3)} kB (more than ${max / 1e3})`); }
for (const cap of lightOnly) if (!urls.some((u) => capOf(u) === cap)) fault(`LIGHT_ONLY names ${cap}, which is no card`);
for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) if (!want.has(f)) fault(`assets/home/${f}: no card shows it`);
const total = [...want].reduce((a, f) => a + size(f), 0);
console.log(bad ? `${bad} fault(s)` : `home page: ${urls.length} demos, ${want.size} files of captures (${(total / 1e6).toFixed(1)} MB): all there`);
process.exit(bad ? 1 : 0);
