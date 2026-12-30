#!/usr/bin/env node
/* Bloquitos — the voice of the animated guide (js/demo.js).
 *
 *   node tools/demo-voice.js
 *
 * 1. writes docs/DEMO_VOZ.md: the sentences to record, per language, in the order they are said (they are the
 *    dm_<step> texts of js/i18n.js: the subtitle and the voice are the same sentence);
 * 2. looks at audio/demo/<fr|en|es>/<step>.mp3 and writes audio/demo/manifest.json, the list of the recordings
 *    that exist. A sentence without a recording is only shown, for the time it takes to read it.
 *
 * Run it again after adding or replacing a recording, or after changing a sentence. */
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), LANGS = ['fr', 'en', 'es'], NAMES = { fr: 'Français', en: 'English', es: 'Español' };
const i18n = fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8'), demo = fs.readFileSync(path.join(root, 'js/demo.js'), 'utf8');
const text = (key) => { const m = i18n.match(new RegExp('^\\s*' + key + ': (\\[.*\\]),\\s*$', 'm')); if (!m) throw new Error('no text for ' + key); return new Function('return ' + m[1])(); };
const STEPS = new Function('return ' + demo.match(/G\.STEPS = (\[[^\]]*\]);/)[1])();
const CH = { a: 'c1', b: 'c2', p: 'c3', f: 'c4', r: 'c5', u: 'c6', g: 'c7' };

const manifest = {}, missing = {};
for (const l of LANGS) {
  const dir = path.join(root, 'audio/demo', l), have = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  manifest[l] = STEPS.filter((s) => have.includes(s + '.mp3'));
  missing[l] = STEPS.filter((s) => !have.includes(s + '.mp3'));
  for (const f of have) if (!STEPS.includes(f.replace(/\.mp3$/, ''))) console.warn(`audio/demo/${l}/${f}: no step has this name`);
}
fs.writeFileSync(path.join(root, 'audio/demo/manifest.json'), JSON.stringify(manifest) + '\n');

let md = `# Voz de la guía animada\n\nArchivo hecho por \`node tools/demo-voice.js\` (no editarlo a mano: las frases están en \`js/i18n.js\`, claves \`dm_…\`).\n\n`
  + `Cada frase es un archivo MP3 con el nombre del paso, en la carpeta de su idioma:\n\n\`\`\`\nbloquitos/audio/demo/fr/a1.mp3\nbloquitos/audio/demo/en/a1.mp3\nbloquitos/audio/demo/es/a1.mp3\n\`\`\`\n\n`
  + `Después de agregar o cambiar grabaciones: \`node tools/demo-voice.js\` (rehace \`audio/demo/manifest.json\`) y publicar. `
  + `Una frase sin grabación se muestra como subtítulo durante el tiempo de lectura; con grabación, el paso dura lo que dura la voz. `
  + `Conviene grabar sin silencio largo al principio ni al final, voz sola, MP3 mono de 64 a 96 kbit/s.\n`;
for (const l of LANGS) {
  md += `\n## ${NAMES[l]} — ${manifest[l].length} de ${STEPS.length} grabadas\n`;
  let ch = '';
  for (const s of STEPS) {
    const c = CH[s[0]];
    if (c !== ch) { ch = c; md += `\n**${c.slice(1)}. ${text('dm_ch_' + c)[LANGS.indexOf(l)]}**\n\n`; }
    md += `- \`${s}.mp3\`${manifest[l].includes(s) ? ' ✓' : ''} — ${text('dm_' + s)[LANGS.indexOf(l)]}\n`;
  }
}
fs.writeFileSync(path.join(root, 'docs/DEMO_VOZ.md'), md);
for (const l of LANGS) console.log(`${l}: ${manifest[l].length} / ${STEPS.length} recorded` + (missing[l].length && manifest[l].length ? ' — missing: ' + missing[l].join(' ') : ''));
