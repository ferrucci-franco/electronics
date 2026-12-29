#!/usr/bin/env node
/* Every check of Bloquitos, side by side: the numerical tests, the texts, the use with mouse and keyboard (the
 * parts of tests/ui.check.js) and the layout (tests/layout.check.js, one run for each size and language).
 *
 *     node tests/all.js                 everything, twice as many runs at a time as the machine has processors
 *     node tests/all.js ui layout       only these groups (unit, ui, layout); « ui:3 » or « layout:phone » narrows more
 *     node tests/all.js --jobs 8        how many at a time
 *     CHROME=/usr/bin/google-chrome node tests/all.js     with a browser already on the machine (as the checks take it)
 *
 * One line for each run as it ends. A run that fails is run once more, alone at the end (a fault found twice
 * is a fault; once only, the machine was busy): its output is then shown. Status 1 when one fails twice.
 * The deployment does the same with one job for each run (.github/workflows/deploy-pages.yml). */
'use strict';
const { spawn } = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
const HERE = __dirname, ROOT = path.resolve(HERE, '..');
const args = process.argv.slice(2);
// (a run in a browser mostly waits for a screen to settle: twice as many runs as processors is what a machine takes)
const jobs = args.includes('--jobs') ? Math.max(1, +args[args.indexOf('--jobs') + 1] || 1) : 2 * (os.availableParallelism ? os.availableParallelism() : os.cpus().length);
const pick = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--jobs');

const PARTS = +(fs.readFileSync(path.join(HERE, 'ui.check.js'), 'utf8').match(/const PARTS = (\d+)/) || [])[1];
if (!PARTS) { console.error('tests/ui.check.js does not say how many parts it has (const PARTS = …)'); process.exit(2); }
const SIZES = ['se', 'phone', 'land', 'tablet', 'desk'], LANGS = ['en', 'fr', 'es'];

// (the longest first: the short ones fill the gaps)
const runs = [];
for (let p = 1; p <= PARTS; p++) runs.push({ group: 'ui', name: 'ui:' + p, cmd: ['tests/ui.check.js'], env: { UI_PART: String(p) } });
for (const sz of SIZES) for (const lang of LANGS) runs.push({ group: 'layout', name: 'layout:' + sz + ':' + lang, cmd: ['tests/layout.check.js', sz, lang, '--jobs', '1'] });
runs.push({ group: 'layout', name: 'layout:alone', cmd: ['tests/layout.check.js', 'tablet', 'en', '--split', '999', '--jobs', '4'] });     // (each screen in a page of its own: none leans on another)
for (const f of fs.readdirSync(HERE).filter((f) => f.endsWith('.test.js')).sort()) runs.push({ group: 'unit', name: 'unit:' + f.replace(/\.test\.js$/, ''), cmd: ['tests/' + f] });
runs.push({ group: 'unit', name: 'unit:llms.txt', cmd: ['tools/llms.js', '--check'] });
const todo = runs.filter((r) => !pick.length || pick.some((p) => r.group === p || r.name === p || r.name.startsWith(p + ':')));
if (!todo.length) { console.error('nothing is named « ' + pick.join(' ') + ' » (unit, ui, layout, ui:3, layout:phone, layout:phone:es…)'); process.exit(2); }

function run(r) {
  return new Promise((done) => {
    const t0 = Date.now(), out = [];
    const ch = spawn(process.execPath, r.cmd, { cwd: ROOT, env: Object.assign({}, process.env, r.env || {}) });
    ch.stdout.on('data', (d) => out.push(d)); ch.stderr.on('data', (d) => out.push(d));
    ch.on('error', (e) => { out.push(Buffer.from(String(e))); done({ code: 1, s: (Date.now() - t0) / 1000, out: Buffer.concat(out).toString() }); });
    ch.on('close', (code) => done({ code: code == null ? 1 : code, s: (Date.now() - t0) / 1000, out: Buffer.concat(out).toString() }));
  });
}
const last = (out) => (out.trim().split('\n').filter((l) => l.trim() && !/^\[agent-proxy\]|^- \S+:443|^If a host|^Use the Read tool/.test(l)).pop() || '').trim().slice(0, 110);
// (what failed the first time is written even if the second try passes: a check that fails now and then has a cause)
const why = (out) => out.trim().split('\n').filter((l) => /^FAIL|^  \w+ {2,}|^\w+ \d+×\d+ ·/.test(l)).slice(0, 12).map((l) => '        ' + l.slice(0, 260)).join('\n');
const line = (mark, r, res) => console.log(mark.padEnd(6) + res.s.toFixed(1).padStart(6) + ' s  ' + r.name.padEnd(22) + last(res.out));

(async () => {
  const t0 = Date.now(), again = [], bad = [];
  console.log(todo.length + ' runs, ' + Math.min(jobs, todo.length) + ' at a time');
  const queue = todo.slice();
  const worker = async () => { for (let r = queue.shift(); r; r = queue.shift()) { const res = await run(r); if (res.code) { again.push(r); line('again', r, res); console.log(why(res.out)); } else line('ok', r, res); } };
  await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, worker));
  for (const r of again) { const res = await run(r); if (res.code) { bad.push(r); line('FAIL', r, res); console.log(res.out.trim().split('\n').map((l) => '        ' + l).join('\n')); } else line('ok', r, res); }
  const s = ((Date.now() - t0) / 1000).toFixed(0);
  console.log(bad.length ? `\n${bad.length} of ${todo.length} runs FAILED (${bad.map((r) => r.name).join(', ')}) — ${s} s` : `\n${todo.length} runs passed — ${s} s` + (again.length ? ` (${again.length} at the second try: ${again.map((r) => r.name).join(', ')})` : ''));
  process.exit(bad.length ? 1 : 0);
})();
