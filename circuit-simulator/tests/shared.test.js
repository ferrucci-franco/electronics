/* The files the simulator shares with Bloquitos are the same in both: a change to one is made to the other. */
'use strict';
const fs = require('fs'), path = require('path'), here = path.join(__dirname, '..');
let n = 0, bad = 0;
for (const f of ['js/nozoom.js', 'js/share-export.js', 'js/textnote.js', 'js/csv.js', 'js/unditas.js', 'js/paper.js', 'js/spell.js', 'unditas.svg', 'css/textnote.css']) {
  n++;
  const a = fs.readFileSync(path.join(here, f)), b = fs.readFileSync(path.join(here, '..', 'bloquitos', f));
  if (!a.equals(b)) { bad++; console.log('FAIL ' + f + ' differs from the one of bloquitos'); }
}
console.log('shared: ' + (n - bad) + ' of ' + n + ' files the same as in bloquitos');
process.exit(bad ? 1 : 0);
