/* Looking for a block by its name (asked by Franco, 27/12/2026).
 *
 * Two doors, one index:
 *   - the magnifier of the palette (js/app.js): the families give way to a field, and the strip shows the blocks
 *     that answer it, of every family — on a phone as on a computer; a result is a cell of the palette like any
 *     other (a tap chooses it, dragging it out of the palette places it);
 *   - the quick box (keyboard): « / » — or Ctrl + F — opens a small field under the pointer, over the diagram;
 *     Enter puts the block down there.
 *
 * A block answers by its name in the three languages (whatever the language of the page: one types « integ » or
 * « retard » without thinking), by the name of its family, and by the other names it is known by (ALIAS: « 1/s »,
 * « if », « limit », « dead time »…). Accents and capitals do not count. Every word typed must be found.
 * A function of the language of the expressions (« log », « atan », « sqrt »… — js/expr.js) is no block: its name
 * leads to the blocks in which it is written (WRITTEN), and the result says so.
 * The index is pure (Node: tests/search.test.js); only open() and what follows it touch the page. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const search = {};
  const LANGS = ['fr', 'en', 'es'];
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();

  /** The other names of a block: what somebody who does not know its name here would type. Keys: the type of the
   *  block, « src:kind » for a source, « note » for the Text block. (« std/… »: a box of the library of the app, in the palette.) */
  const ALIAS = {
    'src:echelon': 'step escalon echelon heaviside marche salto consigne consigna setpoint',
    'src:constante': 'constant const dc valeur valor value fixe fijo',
    'src:rampe': 'ramp rampa pente slope pendiente',
    'src:sinus': 'sine seno sin cos cosinus coseno cosine sinusoide sinusoid sinusoidal onde onda wave ac alternatif alterna',
    'src:creneau': 'square carre cuadrada pwm rectangulaire rectangular rectangle train tren',
    'src:trapeze': 'trapezoid trapecio trapezoidal',
    'src:impulsion': 'pulse pulso impulse impulso dirac choc golpe',
    'src:bruit': 'noise ruido random aleatorio aleatoire hasard azar gauss gaussien perturbation perturbacion disturbance',
    'src:formule': 'formula f(t) expression expresion equation ecuacion signal senal',
    'env:temp': 'temperature temperatura exterieure exterior outdoor ambient ambiante ambiente air aire meteo weather clima climat climate tiempo',
    'env:ghi': 'sun soleil sol solar solaire irradiance irradiancia eclairement ensoleillement radiation rayonnement radiacion ghi meteo weather clima',
    'env:pv': 'pv photovoltaic photovoltaique fotovoltaico fotovoltaica solar solaire panel panneau paneles production produccion sun soleil sol energy energie energia',
    'env:wind': 'wind vent viento speed vitesse velocidad weibull meteo weather clima',
    'env:pwind': 'wind vent viento turbine eolienne eolica aerogenerador aerogenerateur production produccion energy energie energia',
    'env:demand': 'demand demande demanda load charge carga consumption consommation consumo electricity electricite electricidad city ville ciudad country pays pais grid reseau red',
    'std/pid': 'pid pi pd p.i.d. controller controlador control correcteur corrector regulateur regulator regulador ki kd ti td anti-windup antiwindup windup continu continuo continuous analog analogico analogique',
    'std/pidz': 'pid pi pd controller controlador control correcteur corrector regulateur regulator regulador ki kd ti td anti-windup antiwindup windup digital numerique discret discreto discrete sampled muestreado arduino',
    rate: 'rate limiter slew pente slope pendiente vitesse speed velocidad limit limitador limiteur limite',
    play: 'backlash play jeu juego huelgo holgura engranaje engrenage gear hysteresis histeresis mecanico mecanique',
    quant: 'quantizer quantize cuantificador cuantizador quantificateur adc can convertisseur conversor escalon palier resolution resolucion arrondi round redondeo digital numerique capteur sensor',
    'src:tableau': 'table tabla tableau points puntos list lista liste values valores valeurs stairs staircase escalones escalera escalier steps interpolation interpolacion profile perfil profil linear lineal lineaire repeating sequence signal builder',
    'src:fichier': 'file fichier archivo csv data datos donnees table tabla mesure medicion medida measurement excel import importar importer arduino releve registro',
    sum: 'sum suma somme add adder addition adicion + - soustraction resta subtract comparateur comparador comparator erreur error sigma',
    gain: 'gain k multiplier multiplicador multiplicateur amplificateur amplificador amplifier coefficient coeficiente proportionnel proporcional pid',
    prod: 'product multiplication multiplicar multiplier multiply x * times',
    div: 'divide dividir diviser / quotient cociente ratio',
    fn: 'function f(u) expression expresion formula formule math racine raiz carre cuadrado',
    stop: 'stop arret arreter parar detener terminar terminate halt',
    seuil: 'threshold umbral comparator comparador comparateur > < detector detecteur zero',
    ifelse: 'and or xor if else elseif si sinon sino condition condicion case cases cas casos piecewise tramos morceaux seuil threshold umbral',
    commut: 'switch if si selector selecteur selection multiplexer mux llave interrupteur interruptor conmutar',
    integ: 'integrator 1/s integral integrale accumulateur acumulador pid',
    deriv: 'derivative d/dt du/dt derivar deriver differentiate pid',
    tf: 'transfer h(s) g(s) laplace filtre filtro filter premier primer first ordre orden order pid pole polo zero',
    tdelay: 'delay retardo dead time temps mort tiempo muerto transport transporte e^-s',
    ss: 'state space espace etat espacio estado abcd matrices matrix ode edo differential differentiel diferencial equations ecuaciones systeme sistema',
    delay: 'unit delay z^-1 z-1 1/z memoire memoria memory',
    delayn: 'delay z^-n z-n',
    zoh: 'zoh hold sample sampler muestreo muestreador echantillonneur echantillonnage dac',
    sat: 'saturation limit limite limiter limitador limiteur clamp ecreteur tope butee',
    dz: 'dead zone deadband banda muerta seuil umbral',
    relay: 'relay rele hysteresis histeresis on off tout ou rien todo nada schmitt thermostat termostato',
    fric: 'friction rozamiento friccion coulomb stick slip adherence adherencia',
    table: 'table tabla lookup interpolation interpolacion courbe curva caracteristique caracteristica',
    sign: 'sign sgn',
    abs: 'abs absolute absoluto absolue |u| module modulo',
    minmax: 'min max minimum maximum minimo maximo',
    sub: 'subsystem subsistema sous-systeme box boite caja group grouper agrupar submodel sous-modele submodelo simulink',
    inp: 'input entree entrada port puerto in',
    outp: 'output sortie salida port puerto out',
    note: 'text texto texte note nota comment comentario commentaire label etiqueta explication explicacion latex markdown',
  };

  /** The blocks in which one writes an expression (js/expr.js), the one made for it first. They answer the name of
   *  every function of that language — « log », « atan », « sqrt »… — and of its constants (« pi »): the list is the
   *  language's own (BQ.expr.FN, BQ.expr.CONST), so a function added there is found here with nothing to change.
   *  A constant of one letter (« e ») is not looked for: it is the beginning of too many words. */
  const WRITTEN = ['fn', 'ifelse', 'src:formule', 'ss'];
  const language = () => Object.keys(BQ.expr.FN).map((n) => [norm(n), n + '(…)'])   // [the name as it is compared, as it is shown]
    .concat(Object.keys(Object.assign({}, BQ.expr.CONST, BQ.expr.SOFT)).filter((n) => !/^[a-z]$/i.test(n)).map((n) => [norm(n), n]));
  /** What a word typed finds of the language, in a block where it is written (`rank`: its place in WRITTEN):
   *  { s: the score, names }. The whole name counts less than another name of a block (70) — « abs », « sign »,
   *  « step » have a block of their own, which comes first — and more than the beginning of one; the beginning
   *  of a name, from two letters as for the other names, counts less than anything else. (« log( », « log(u) »:
   *  typed as it is written, it is the same word.) */
  function written(rank, w) {
    if (rank < 0) return { s: 0, names: [] };
    w = w.replace(/\(.*$/, '');
    const L = language(), same = L.filter((x) => x[0] === w), begin = same.length || w.length < 2 ? [] : L.filter((x) => x[0].startsWith(w));
    return same.length ? { s: 65 - rank, names: same.map((x) => x[1]) } : begin.length ? { s: 20 - rank, names: begin.map((x) => x[1]) } : { s: 0, names: [] };
  }

  /** What can be found: every cell of the palette, in its order, then the Text block, then what makes a subsystem and
   *  the blocks of the libraries (js/sub.js; a port, only inside a box). */
  search.entries = () => {
    const out = [];
    for (const fam of BQ.blocks.FAMILIES) for (const [type, preset] of BQ.blocks.PALETTE[fam]) out.push({ key: type === 'src' ? 'src:' + preset.kind : type === 'env' ? 'env:' + preset.q : type === 'sub' ? preset.lib : type, type, preset, fam, name: BQ.blocks.labelKey(type, preset) });
    out.push({ key: 'note', note: true, fam: 'txt' });
    if (BQ.sub) {
      const cell = (type, preset, fam) => out.push({ key: type, type, preset, fam });
      cell('sub', { lib: 'new' }, 'sub');
      if (BQ.app && BQ.app.S.path.length) { cell('inp', {}, 'sub'); cell('outp', {}, 'sub'); }
      for (const lib of BQ.sub.all()) cell('sub', { lib }, BQ.sub.family(lib));
    }
    return out;
  };
  /** The name of an entry in a language (the Text block has its own strings: js/textnote.js). */
  search.label = (e, lang) => (e.note ? (root.TextNote ? root.TextNote.tr('block', lang) : 'Text') : e.type === 'sub' && e.preset.lib !== 'new' && BQ.sub.defOf({ p: e.preset }) ? BQ.sub.pick(BQ.sub.defOf({ p: e.preset }).name, lang) : BQ.tIn(e.name || BQ.blocks.labelKey(e.type, e.preset), lang));
  /** The name of the group of an entry */
  search.famOf = (e, lang) => (/^lib:/.test(e.fam) ? BQ.sub.groupName(e.fam, lang) : BQ.tIn('fam_' + e.fam, lang));
  const words = (s) => norm(s).split(/[\s/·,;:()«»"]+/).filter(Boolean);
  let INDEX = null;
  search.reset = () => { INDEX = null; };                         // (a block saved in « Mes blocs », a box one enters)
  const index = () => INDEX || (INDEX = search.entries().map((e) => ({
    e, names: LANGS.map((l) => norm(search.label(e, l))), fams: LANGS.map((l) => norm(search.famOf(e, l))),
    alias: norm(e.key === 'sub' && e.preset.lib !== 'new' ? '' : ALIAS[e.key] || '').split(' ').filter(Boolean), rank: WRITTEN.indexOf(e.key),
  })));
  /** How well a word typed answers an entry: 0 = not at all. The name in the language of the page counts most. */
  function score(ix, w, li) {
    let s = 0;
    ix.names.forEach((n, k) => {
      const mine = k === li ? 20 : 0;
      if (n === w) s = Math.max(s, 100 + mine);
      else if (n.startsWith(w)) s = Math.max(s, 80 + mine);
      else if (words(n).some((x) => x.startsWith(w))) s = Math.max(s, 60 + mine);
      else if (w.length >= 3 && n.includes(w)) s = Math.max(s, 30 + mine);
    });
    for (const a of ix.alias) { if (a === w) s = Math.max(s, 70); else if (w.length >= 2 && a.startsWith(w)) s = Math.max(s, 45); }
    if (w.length >= 3 && ix.fams.some((f) => f.startsWith(w))) s = Math.max(s, 25);
    return s;
  }
  /** The entries that answer a text, the best first (the order of the palette between equals). No text: all.
   *  An entry that is there for a function written in it carries its name(s) in `wr` (search.why says it). */
  search.find = (q, lang) => {
    let ws = norm(q).split(' ').filter(Boolean);
    const li = Math.max(0, LANGS.indexOf(lang || BQ.lang)), plain = ws.filter((w) => /[a-z0-9]/.test(w));
    if (plain.length && ws.length > 1) ws = plain;               // (« Min / Max »: a sign between words is not looked for; alone, « / » is the division)
    if (!ws.length) return search.entries();
    const out = [];
    index().forEach((ix, k) => {
      let tot = 0;
      const wr = [];
      for (const w of ws) {
        const s = score(ix, w, li), f = written(ix.rank, w);
        if (!s && !f.s) return;
        if (f.s > s) for (const n of f.names) if (!wr.includes(n)) wr.push(n);
        tot += Math.max(s, f.s);
      }
      out.push([tot, k, wr.length ? Object.assign({}, ix.e, { wr }) : ix.e]);
    });
    return out.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[2]);
  };
  /** Why an entry found is there, when its name does not say it: the function typed is written in that block. */
  search.why = (e, lang) => (e.wr && e.wr.length ? BQ.tIn('find_fn', lang || BQ.lang, e.wr.join(', ')) : '');
  search.ALIAS = ALIAS;
  search.WRITTEN = WRITTEN;
  search.norm = norm;

  // ---------------------------------------------------------------------------------------------------
  // The quick box: a field under the pointer, the blocks that answer it in a list, Enter puts one down there
  // ---------------------------------------------------------------------------------------------------
  const t = (...a) => BQ.t(...a), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let Q = null;                                                   // { el, at: point of the diagram, list, sel }
  search.isOpen = () => !!Q;
  /** The picture of a block, as the palette draws it, in a box of w × h. */
  search.icon = (e, w, h) => {
    if (e.note) return `<i class="q-note">${root.TextNote.ICON.doc}</i>`;
    const b = Object.assign(BQ.blocks.create(e.type, e.preset), { x: 0, y: 0, id: 'pal' }), g = BQ.draw.geom(b), sc = Math.min(1, h / g.h, w / g.w), st = BQ.app.S.model.ui.style;
    return `<svg viewBox="-3 -3 ${g.w + 6} ${g.h + 6}" width="${(g.w + 6) * sc}" height="${(g.h + 6) * sc}" class="pblk t-${b.type}">${BQ.draw.shapeSVG(b, g, st)}${BQ.draw.symbol(b, g, st)}</svg>`;
  };
  function fill() {
    const inp = Q.el.querySelector('input');
    Q.list = search.find(inp.value);
    Q.sel = Math.max(0, Math.min(Q.sel, Q.list.length - 1));
    Q.el.querySelector('.q-list').innerHTML = Q.list.length
      ? Q.list.map((e, i) => { const why = search.why(e); return `<button type="button" class="q-it${why ? ' q-why' : ''}${i === Q.sel ? ' on' : ''}" data-q="${i}"><span class="q-ic">${search.icon(e, 40, 24)}</span><b>${esc(search.label(e, BQ.lang))}</b><i>${esc(search.famOf(e, BQ.lang))}</i>${why ? `<em>${esc(why)}</em>` : ''}</button>`; }).join('')
      : `<p class="q-none">${esc(t('find_none', inp.value.trim()))}</p>`;
    const on = Q.el.querySelector('.q-it.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  /** Puts the block of an entry down, its middle at a point of the diagram (the Text block: its top left corner). */
  search.put = (e, p) => {
    const A = BQ.app, s = A.S;
    if (e.note) return BQ.notes.add({ x: p.x, y: p.y });
    const g = BQ.draw.geom(Object.assign(BQ.blocks.create(e.type, e.preset), { x: 0, y: 0, id: 'pal' }));
    let x = Math.round((p.x - g.w / 2) / 10) * 10, y = Math.round((p.y - g.h / 2) / 10) * 10;
    for (let i = 0; i < 30 && s.model.blocks.some((b) => b.x === x && b.y === y); i++) { x += 20; y += 20; }   // (never exactly on another one)
    A.checkpoint(t('act_add'));
    const b = A.addBlock(e.type, e.preset, x, y);
    s.sel = [{ b: b.id }]; A.toSel(); s.place = null; s.connect = null;
    A.renderPalette();
    A.changed({ hard: true });
    if (b.type === 'env') BQ.envwin.open(b.id);          // (a special source is set in its window)
    return b;
  };
  search.close = () => {
    if (!Q) return;
    document.removeEventListener('pointerdown', Q.out, true);
    Q.el.remove(); Q = null;
  };
  /** Opens the box at a place of the window (cx, cy); the block will be put down at `at`, a point of the diagram. */
  search.open = (cx, cy, at) => {
    search.close();
    const el = document.createElement('div');
    el.className = 'quick'; el.id = 'quick';
    el.innerHTML = `<div class="q-top"><svg class="lico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg><input type="search" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${esc(t('find_ph'))}" aria-label="${esc(t('find_ph'))}"></div><div class="q-list" role="listbox"></div><p class="q-foot">${esc(t('find_keys'))}</p>`;
    document.body.appendChild(el);
    Q = { el, at, list: [], sel: 0, out: (ev) => { if (!el.contains(ev.target)) search.close(); } };
    const W = el.offsetWidth, H = 330;
    el.style.left = Math.max(8, Math.min(cx - 18, window.innerWidth - W - 8)) + 'px';
    el.style.top = Math.max(8, Math.min(cy - 20, window.innerHeight - H - 8)) + 'px';
    const inp = el.querySelector('input');
    const choose = (i) => { const e = Q && Q.list[i], p = Q && Q.at; if (!e) return; search.close(); search.put(e, p); };
    inp.addEventListener('input', () => { Q.sel = 0; fill(); });
    inp.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (Q.list.length) { Q.sel = (Q.sel + (ev.key === 'ArrowDown' ? 1 : Q.list.length - 1)) % Q.list.length; fill(); } }
      else if (ev.key === 'Enter') { ev.preventDefault(); choose(Q.sel); }
    });
    el.addEventListener('click', (ev) => { const it = ev.target.closest('[data-q]'); if (it) choose(+it.dataset.q); });
    document.addEventListener('pointerdown', Q.out, true);
    fill();
    inp.focus();
  };

  BQ.search = search;
  if (typeof module !== 'undefined' && module.exports) module.exports = search;
})(typeof window !== 'undefined' ? window : globalThis);
