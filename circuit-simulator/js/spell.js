/* Bloquitos — the spelling of the notes: Hunspell (the checker of LibreOffice and Firefox) compiled to WebAssembly,
 * with one dictionary per language. Nothing is loaded before the notes are opened; the files are in js/vendor/hunspell.
 * The browser's own checker is not used: it follows the languages set in the browser, not the one chosen here. */
(function () {
  'use strict';
  const BQ = (window.BQ = window.BQ || {});
  const DIR = (BQ.vendor || 'js/vendor/') + 'hunspell/', LANGS = ['fr', 'en', 'es'], KEY = 'bq.spell.ok';
  const dic = {}, known = {}, asked = {};
  let factory = null, own = null;
  const skipped = new Set();   // words ignored until the page is closed

  const script = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src)); document.head.appendChild(s); });
  const bytes = (f) => fetch(DIR + f).then((r) => { if (!r.ok) throw new Error(f); return r.arrayBuffer(); }).then((b) => new Uint8Array(b));
  const engine = () => factory || (factory = script(DIR + 'hunspell.js').then(() => window.HunspellAsm.loadModule()).catch((e) => { factory = null; throw e; }));

  /** The words the user said are right (any language), kept by the browser. */
  function mine() {
    if (!own) { own = new Set(); try { JSON.parse(localStorage.getItem(KEY) || '[]').forEach((w) => own.add(String(w))); } catch (e) { /* none */ } }
    return own;
  }
  const norm = (w) => String(w).replace(/\u2019/g, '\'').normalize('NFC');

  BQ.spell = {
    langs: LANGS,
    ready: (l) => !!dic[l],
    /** Loads the checker and the dictionary of a language; the same promise for every caller. */
    use(l) {
      if (!LANGS.includes(l)) return Promise.reject(new Error('language'));
      return asked[l] || (asked[l] = Promise.all([engine(), bytes(l + '.aff'), bytes(l + '.dic')]).then(([f, a, d]) => {
        dic[l] = f.create(f.mountBuffer(a, l + '.aff'), f.mountBuffer(d, l + '.dic')); known[l] = new Map();
      }).catch((e) => { asked[l] = null; throw e; }));
    },
    /** Is this word right? (true as long as the dictionary is not there) */
    ok(l, word) {
      const h = dic[l]; if (!h) return true;
      const w = norm(word), k = known[l];
      if (k.has(w)) return k.get(w);
      let r = mine().has(w.toLowerCase()) || skipped.has(w.toLowerCase()) || h.spell(w);
      if (!r && /['-]/.test(w)) r = w.split(/['-]/).every((p) => p.length < 2 || mine().has(p.toLowerCase()) || h.spell(p));   // « l'amortisseur », « masa-resorte »
      k.set(w, r); return r;
    },
    suggest(l, word) { const h = dic[l]; if (!h) return []; return h.suggest(norm(word)).filter((s) => !/\s/.test(s)).slice(0, 5); },
    /** Not marked again during this visit; nothing is kept. */
    skip(word) { skipped.add(norm(word).toLowerCase()); LANGS.forEach((l) => known[l] && known[l].clear()); },
    /** The user says this word is right: kept in the browser. */
    learn(word) {
      const w = norm(word).toLowerCase(); mine().add(w); LANGS.forEach((l) => known[l] && known[l].clear());
      try { localStorage.setItem(KEY, JSON.stringify([...own].slice(-2000))); } catch (e) { /* kept for this visit only */ }
    }
  };
})();
