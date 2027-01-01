#!/usr/bin/env node
/* Bloquitos — write the version of the app in the copy that is published.
 *
 *   node tools/stamp.js <folder of the published copy> <build>
 *
 * <build> is the commit of the last change to the app (7 to 40 hex digits). Three things are written:
 *   - version.json            {"build": …, "date": …}: what a running page reads to know what is published;
 *   - index.html              <html data-build="…">: what the page is, and ?v=… after each of its own scripts
 *                             and styles, so that a new page never runs with files kept by a cache;
 *   - plots.html              the same: the plots in a window of their own (js/plotwin.js);
 *   - sw.js                   the name of its cache, so that the offline copy follows the version.
 * The source in the repository is never stamped (data-build="" there: the check for a new version is off).
 * Everything is verified before anything is written; a page that does not look as expected is an error. */
'use strict';
const fs = require('fs'), path = require('path');

function stamp(dir, build, date) {
  if (!/^[0-9a-f]{7,40}$/.test(String(build))) throw new Error('stamp: « ' + build + ' » is not a commit (7 to 40 hex digits)');
  const fIndex = path.join(dir, 'index.html'), fSw = path.join(dir, 'sw.js');
  let html = fs.readFileSync(fIndex, 'utf8'), sw = fs.readFileSync(fSw, 'utf8');
  const count = (s, re) => (s.match(re) || []).length;
  if (count(html, /<html lang="fr" data-build="">/g) !== 1) throw new Error('stamp: index.html has no <html lang="fr" data-build=""> (already stamped?)');
  if (count(sw, /const CACHE = 'bloquitos-dev';/g) !== 1) throw new Error("stamp: sw.js has no « const CACHE = 'bloquitos-dev'; »");
  const RE = /(<script src="|<link rel="stylesheet" href=")((?:js|css)\/[^"?#]+)"/g;
  const files = []; html.replace(RE, (m, a, f) => { files.push(f); return m; });
  if (files.length < 10) throw new Error('stamp: only ' + files.length + ' scripts and styles found in index.html');
  for (const f of files) if (!fs.existsSync(path.join(dir, f))) throw new Error('stamp: index.html names ' + f + ', which is not in the folder');
  const fPlots = path.join(dir, 'plots.html');
  let plots = fs.readFileSync(fPlots, 'utf8');
  if (count(plots, /<html lang="fr" data-build="">/g) !== 1) throw new Error('stamp: plots.html has no <html lang="fr" data-build=""> (already stamped?)');
  plots.replace(RE, (m, a, f) => { if (!fs.existsSync(path.join(dir, f))) throw new Error('stamp: plots.html names ' + f + ', which is not in the folder'); return m; });
  plots = plots.replace('<html lang="fr" data-build="">', '<html lang="fr" data-build="' + build + '">').replace(RE, (m, a, f) => a + f + '?v=' + build + '"');
  html = html.replace('<html lang="fr" data-build="">', '<html lang="fr" data-build="' + build + '">').replace(RE, (m, a, f) => a + f + '?v=' + build + '"');
  sw = sw.replace("const CACHE = 'bloquitos-dev';", "const CACHE = 'bloquitos-" + build + "';");
  fs.writeFileSync(fIndex, html); fs.writeFileSync(fPlots, plots); fs.writeFileSync(fSw, sw);
  fs.writeFileSync(path.join(dir, 'version.json'), JSON.stringify({ build, date: date || new Date().toISOString() }) + '\n');
  return { build, files };
}

if (require.main === module) {
  const [dir, build] = process.argv.slice(2);
  if (!dir || !build) { console.error('usage: node tools/stamp.js <folder> <build>'); process.exit(2); }
  try { const r = stamp(dir, build); console.log('bloquitos: version ' + r.build + ' written in ' + dir + ' (' + r.files.length + ' files named with ?v=)'); }
  catch (e) { console.error(String(e.message || e)); process.exit(1); }
}
module.exports = { stamp };
