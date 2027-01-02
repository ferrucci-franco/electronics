/* « Outil équations »: a window opened from Paramètres, beside « Données physiques ». One writes data, equations and
 * inequalities; what has no value is worked out (js/eqsolve.js) and put in Paramètres as a line. Asked by Franco,
 * 29/12/2026: « una super calculadora », to use before the model; never called « solveur » (that word is the one of the
 * simulation). The sheet belongs to the diagram: model.eq = { text, start, unit, units, free }, saved and shared with
 * it, and out of its undo history as the report is.
 * The circuit simulator opens this very file (../circuit-simulator/js/eqhost.js): what differs there is given in
 * BQ.eqhost = { TX, EX, how, model(), lines(units), put: { html(v, attribute), go(v, chosen) }, pretty(value, unit) }. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !BQ.eqsolve) { require('./params.js'); require('./eqsolve.js'); }
  const E = BQ.expr, Q = BQ.eqsolve, F = Q.fmt;
  const li = () => ({ fr: 0, en: 1, es: 2 })[BQ.lang] || 0, tr = (x) => (Array.isArray(x) ? x[li()] : x);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const TX = {
    title: ['Outil équations', 'Equation tool', 'Herramienta de ecuaciones'],
    sub: ['Pour calculer une valeur avant de simuler : ce qui n\'a pas de valeur est calculé.', 'To work out a value before simulating: whatever has no value is worked out.', 'Para calcular un valor antes de simular: lo que no tiene valor se calcula.'],
    close: ['Fermer', 'Close', 'Cerrar'],
    sheet: ['Données, équations et inéquations', 'Data, equations and inequalities', 'Datos, ecuaciones e inecuaciones'],
    res: ['Résultat', 'Result', 'Resultado'],
    exs: ['Exemples…', 'Examples…', 'Ejemplos…'],
    units: ['Unités', 'Units', 'Unidades'],
    units_tip: ['Convertir et vérifier les unités entre crochets', 'Convert and check the units in brackets', 'Convertir y comprobar las unidades entre corchetes'],
    put: ['Mettre dans Paramètres', 'Put in Parameters', 'Llevar a Parámetros'],
    from: ['Estimation initiale', 'Initial guess', 'Estimación inicial'],
    from_tip: ['Le calcul donne la solution la plus proche de cette valeur.', 'The solution nearest to this value is given.', 'Se da la solución más cercana a este valor.'],
    unitof: ['Unité de {0}', 'Unit of {0}', 'Unidad de {0}'],
    choose: ['Choisir une valeur', 'Choose a value', 'Elegir un valor'],
    use: ['Utiliser', 'Use', 'Usar'],
    chosen: ['choisi', 'chosen', 'elegido'],
    outside: ['{0} est en dehors de l\'intervalle.', '{0} is outside the range.', '{0} está fuera del rango.'],
    none: ['aucune valeur', 'no value', 'ningún valor'],
    any: ['toutes les valeurs', 'any value', 'cualquier valor'],
    all: ['Chercher d\'autres solutions', 'Look for other solutions', 'Buscar otras soluciones'],
    allno: ['Une seule solution', 'One solution only', 'Una sola solución'],
    line: ['Ligne {0} : {1}', 'Line {0}: {1}', 'Línea {0}: {1}'],
    holds: ['vrai', 'true', 'se cumple'], fails: ['faux', 'false', 'no se cumple'], err: ['erreur', 'error', 'error'],
    empty: ['Écrire les équations, ou partir d\'un exemple :', 'Write the equations, or start from an example:', 'Escribir las ecuaciones, o partir de un ejemplo:'],
    nothing: ['Rien à calculer : tout a une valeur.', 'Nothing to work out: everything has a value.', 'No queda nada por calcular: todo tiene un valor.'],
    few: ['Il manque des équations pour trouver {0} (inconnues : {1}, équations : {2}).', 'Equations are missing to find {0} (unknowns: {1}, equations: {2}).', 'Faltan ecuaciones para hallar {0} (incógnitas: {1}, ecuaciones: {2}).'],
    free: ['{1} valeurs restent libres parmi {0}. Un intervalle est donné quand il n\'en reste qu\'une : il faut en fixer.', '{1} values are left free among {0}. A range is given when only one is left: some must be set.', 'Quedan {1} valores libres entre {0}. Se da un rango cuando queda uno solo: hay que fijar alguno.'],
    many: ['Il y a trop d\'équations pour {0} (inconnues : {1}, équations : {2}).', 'There are too many equations for {0} (unknowns: {1}, equations: {2}).', 'Sobran ecuaciones para {0} (incógnitas: {1}, ecuaciones: {2}).'],
    nosol: ['Aucune solution trouvée pour {0} ({1} points essayés). Cela ne prouve pas qu\'il n\'y en a pas.', 'No solution found for {0} ({1} points tried). This does not prove that there is none.', 'No se encontró solución para {0} ({1} puntos probados). Eso no demuestra que no exista.'],
    viol: ['La solution trouvée ne respecte pas toutes les inéquations, et aucune autre n\'a été trouvée.', 'The solution found breaks an inequality, and no other was found.', 'La solución encontrada no cumple todas las inecuaciones, y no se encontró otra.'],
    nearer: ['{0} est plus proche de l\'estimation, mais ne convient pas à toutes les lignes.', '{0} is nearer to the guess, but does not suit every line.', '{0} está más cerca de la estimación, pero no sirve para todas las líneas.'],
    void: ['Aucune valeur trouvée de {0} qui respecte toutes les inéquations.', 'No value of {0} was found that satisfies all the inequalities.', 'No se encontró ningún valor de {0} que cumpla todas las inecuaciones.'],
    late: ['Le calcul de l\'intervalle de {0} est trop long.', 'Working out the range of {0} takes too long.', 'El cálculo del rango de {0} es demasiado largo.'],
    sols: ['{0} solutions trouvées. En toucher une pour la choisir.', '{0} solutions found. Touch one to choose it.', '{0} soluciones encontradas. Tocar una para elegirla.'],
    added: ['Ajouté dans Paramètres : {0}', 'Added to Parameters: {0}', 'Agregado a Parámetros: {0}'],
    replaced: ['Remplacé dans Paramètres : {0} (avant : {1})', 'Replaced in Parameters: {0} (before: {1})', 'Reemplazado en Parámetros: {0} (antes: {1})'],
    si: ['Sans unité, le modèle le lira en unités SI.', 'Without a unit, the model reads it in SI units.', 'Sin unidad, el modelo lo leerá en unidades SI.'],
    tname: ['t est le temps dans le modèle : le nom devient {0}.', 't is the time in the model: the name becomes {0}.', 't es el tiempo en el modelo: el nombre pasa a ser {0}.'],
    act: ['outil équations', 'equation tool', 'herramienta de ecuaciones'],
    which: ['Feuille ou exemple', 'Sheet or example', 'Hoja o ejemplo'],
    sheets: ['Feuilles de cet onglet', 'Sheets of this tab', 'Hojas de esta pestaña'],
    newsheet: ['+ Nouvelle feuille', '+ New sheet', '+ Nueva hoja'],
    exsno: ['Exemples (non enregistrés)', 'Examples (not saved)', 'Ejemplos (no se guardan)'],
    ren: ['Renommer la feuille', 'Rename the sheet', 'Renombrar la hoja'],
    del: ['Supprimer la feuille', 'Delete the sheet', 'Borrar la hoja'],
    gone: ['Feuille supprimée : {0}', 'Sheet deleted: {0}', 'Hoja borrada: {0}'],
    undo: ['Annuler', 'Undo', 'Deshacer'],
    load: ['Charger des paramètres', 'Load parameters', 'Cargar parámetros'],
    loadof: ['Paramètres de « {0} » à écrire dans la feuille', 'Parameters of “{0}” to write in the sheet', 'Parámetros de «{0}» para escribir en la hoja'],
    loadno: ['Cet onglet n\'a pas de paramètres.', 'This tab has no parameters.', 'Esta pestaña no tiene parámetros.'],
    loadall: ['Tous', 'All', 'Todos'],
    loadgo: ['Charger', 'Load', 'Cargar'],
    isin: ['déjà dans la feuille', 'already in the sheet', 'ya está en la hoja'],
    nonum: ['n\'est pas un nombre', 'not a number', 'no es un número'],
    how: ['Comment écrire', 'How to write', 'Cómo se escribe'],
    how1: ['Donnée : {0}. L\'unité est facultative.', 'Data: {0}. The unit is optional.', 'Dato: {0}. La unidad es opcional.'],
    how2: ['Équation : {0}, sans isoler l\'inconnue, dans n\'importe quel ordre.', 'Equation: {0}, without isolating the unknown, in any order.', 'Ecuación: {0}, sin despejar, en cualquier orden.'],
    how3: ['Inéquation : {0} ou {1}.', 'Inequality: {0} or {1}.', 'Inecuación: {0} o {1}.'],
    how4: ['Commentaire : après {0}.', 'Comment: after {0}.', 'Comentario: después de {0}.'],
  };
  const H = () => BQ.eqhost || null;
  const t = (k, ...a) => tr((H() && H().TX[k]) || TX[k]).replace(/\{(\d)\}/g, (m, i) => a[i]);

  // [name, text, starting values, units]
  const L = (fr, en, es) => [fr, en, es], ln = (x) => (Array.isArray(x) ? '% ' + tr(x) : x);
  // (one idea each, a few lines; the lines of comment say it. Only the last one has units)
  const EX = [
    { id: 'cos', n: L('Impossible à isoler', 'Cannot be isolated', 'Imposible de despejar'), x: [L('x est des deux côtés', 'x is on both sides', 'x está de los dos lados'), 'cos(x) = x'] },
    { id: 'cubic', n: L('Trois solutions', 'Three solutions', 'Tres soluciones'), start: { x: 3 }, x: [L('Estimation initiale : essayer 3, 0 et -3', 'Initial guess: try 3, 0 and -3', 'Estimación inicial: probar 3, 0 y -3'), 'x^3 - 4*x + 1 = 0'] },
    { id: 'curves', n: L('Un cercle et une exponentielle', 'A circle and an exponential', 'Un círculo y una exponencial'), x: [L('Où les deux courbes se coupent', 'Where the two curves meet', 'Dónde se cortan las dos curvas'), 'x^2 + y^2 = 4', 'y = exp(x)'] },
    { id: 'three', n: L('Trois inconnues', 'Three unknowns', 'Tres incógnitas'), x: [L('Trois équations, dans n\'importe quel ordre', 'Three equations, in any order', 'Tres ecuaciones, en cualquier orden'), 'x + y + z = 10', 'x*y = z', 'x^2 + y^2 = z^2'] },
    { id: 'between', n: L('La solution entre 5 et 8', 'The solution between 5 and 8', 'La solución entre 5 y 8'), x: [L('L\'inéquation choisit la solution', 'The inequality picks the solution', 'La inecuación elige la solución'), 'x = 10*sin(x)', '5 < x < 8'] },
    { id: 'ineq', n: L('Une inéquation', 'An inequality', 'Una inecuación'), x: [L('La solution a deux intervalles', 'The solution has two ranges', 'La solución tiene dos tramos'), 'x^3 - 4*x > 0'] },
    { id: 'both', n: L('Équation et inéquation', 'Equation and inequality', 'Ecuación e inecuación'), x: [L('Pour quels x la courbe dépasse 0.2', 'For which x the curve is above 0.2', 'Para qué x la curva supera 0.2'), 'y = x*exp(-x)', 'y > 0.2'] },
    { id: 'can', n: L('Boîte d\'un litre, avec unités', 'One-litre can, with units', 'Lata de un litro, con unidades'), unit: { r: 'cm', h: 'cm' }, x: [L('Rayon et hauteur : volume et surface connus', 'Radius and height: volume and area known', 'Radio y altura: volumen y superficie dados'), 'V = 1 [L]', 'S = 600 [cm²]', 'V = pi*r^2*h', 'S = 2*pi*r^2 + 2*pi*r*h', 'r > 0 [cm]'] },
  ];
  const EXS = () => (H() ? H().EX : EX);
  const exText = (x) => x.x.map(ln).join('\n');

  // ---- the sheet of a diagram
  const RE_N = E.RE_NAME, isO = (o) => o && typeof o === 'object' && !Array.isArray(o);
  const names = (o, f) => { const r = {}; if (isO(o)) for (const k of Object.keys(o).slice(0, 200)) if (RE_N.test(k) && (typeof o[k] === 'string' || typeof o[k] === 'number')) r[k] = f(String(o[k]).slice(0, 40)); return r; };
  const fresh = (no) => ({ no: no || 1, text: '', start: {}, unit: {}, units: true });
  /** The line of a parameter of the model, as the sheet can read it: as it was written when it is a number, else its
   *  value, with the formula as a comment. null: it has none the sheet can use (a matrix, an error). */
  function paramLine(L, v, units) {
    if (!v || v.m || !isFinite(v.s)) return null;
    const ok = (code) => { const R1 = Q.run({ text: code, params: '', units }), d = R1.Ls[0].def; return !R1.problems.length && d && R1.Ls[0].a.n === L.name && Math.abs(d.s - v.s) <= 1e-9 * Math.abs(v.s); };
    const num = (x) => { for (const p of [5, 8, 12]) if (Math.abs(+x.toPrecision(p) - x) <= 1e-9 * Math.abs(x)) return String(+x.toPrecision(p)); return String(x); };
    const q = BQ.params.dispVal(L, v), u = (x) => (x ? ` [${x}]` : ''), com = [L.isNum ? '' : L.exprSrc, L.comment].filter(Boolean).join(' · ');
    const c = [L.isNum ? L.raw.slice(L.nameS, L.cs > 0 ? L.cs : undefined).trim().replace(/\s+/g, ' ') : '', `${L.name} = ${num(q.x)}${u(q.u)}`, `${L.name} = ${num(v.s)}${units === false ? '' : u(BQ.units.dimStr(v.d))}`].find((x) => x && ok(x));
    return c ? { code: c, com } : null;
  }
  const paramLines = (src, units) => { const pm = BQ.params.build(src || ''); return [...pm.defs.values()].map((L) => ({ n: L.name, l: paramLine(L, pm.vals.get(L.name), units) })); };
  /** What a file or a link gives, made safe: { sheets: [{ no, name, text, start, unit, units }], at }; undefined when there
   *  is nothing. Before 01/01/2027 there was one sheet, with others « kept », and it took the values of Paramètres by
   *  their names: these values are written in it, and every one of them becomes a sheet. */
  function clean(q, params) {
    if (!isO(q)) return undefined;
    const old = !Array.isArray(q.sheets), from = old ? [q].concat(Array.isArray(q.kept) ? q.kept : []) : q.sheets, sheets = [], seenNo = new Set();
    let at = 0;
    from.slice(0, 100).forEach((x, i) => {
      if (!isO(x) || typeof x.text !== 'string') return;
      const name = typeof x.name === 'string' ? x.name.trim().slice(0, 60) : ''; if (!x.text.trim() && !name) return;
      let no = Number.isInteger(x.no) && x.no > 0 && x.no < 1e6 ? x.no : 1; while (seenNo.has(no)) no++; seenNo.add(no);
      const s = { no, text: x.text.slice(0, 20000), start: names(x.start, (v) => v), unit: names(x.unit, (v) => v), units: x.units !== false };
      if (name) s.name = name;
      if (old && params) try {
        const free = (Array.isArray(x.free) ? x.free : []).filter((k) => typeof k === 'string'), use = new Set(Q.run({ text: s.text, params, free, units: s.units, limit: 1 }).fromParams.filter((p) => !p.free).map((p) => p.n));
        const add = use.size ? paramLines(params, s.units).filter((p) => p.l && use.has(p.n)).map((p) => p.l.code) : []; if (add.length) s.text = add.join('\n') + '\n' + s.text;
      } catch (e) { /* the sheet as it is */ }
      if (!old && q.at === i) at = sheets.length;
      sheets.push(s);
    });
    return sheets.length ? { sheets, at } : undefined;
  }

  // ---- what the sheet takes from the tab and gives back to it: the parameters, or the components of a circuit
  const linesOf = (units) => (H() ? H().lines(units) : paramLines(M.params, units));
  const putBtn = (v, a) => (H() ? H().put.html(v, a) : `<button class="btn" ${a}>${esc(t('put'))}</button>`);
  const pretty = (x, u) => { const s = H() && S.units && isFinite(x) ? H().pretty(x, u) : ''; return s ? `<small>${esc(s)}</small>` : ''; };

  // ---- the window
  // S: the sheet on show, one of `sheets` (ex < 0), or the copy of an example, which nothing saves
  let sheets = [], cur = 0, ex = -1, gone = [], said = 0, load = null, box = null, S = null, M = null, R = null, D = [], all = false, note = null, timer = 0;
  const el = (id) => document.getElementById(id), us = (u) => (u ? ' ' + u : ''), app = () => BQ.app;
  const solve = () => { R = Q.run(Object.assign({}, S, { params: '', all, start: names(S.start, (s) => s.replace(',', '.')) })); };
  function keep() {
    const out = sheets.filter((s) => s.text.trim() || s.name), at = out.indexOf(sheets[cur]);
    if (out.length) M.eq = { sheets: out.map((s) => Object.assign({}, s, { start: Object.assign({}, s.start), unit: Object.assign({}, s.unit) })), at: Math.max(0, at) }; else if (H()) M.eq = undefined; else delete M.eq;
    app().store();
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(show, 120); };
  function flush() { if (timer) { clearTimeout(timer); show(); } }

  const TOK = new RegExp('\\[[^\\]]*\\]?|\\d+\\.?\\d*(?:[eE][+-]?\\d+)?|[' + E.IDC + '][' + E.IDC + '0-9]*|[\\s\\S]', 'g'), ID1 = new RegExp('^[' + E.IDC + ']');
  function paint() {
    const unk = new Set(R ? R.unknowns.map((v) => v.n) : []);
    el('eqHl').innerHTML = S.text.split('\n').map((raw) => {
      const p = raw.indexOf('%'), code = p < 0 ? raw : raw.slice(0, p);
      return (code.match(TOK) || []).map((x) => (x[0] === '[' ? `<span class="${S.units ? 'u' : 'c'}">${esc(x)}</span>` : /^\d/.test(x) ? `<span class="n">${x}</span>` : ID1.test(x) ? `<span class="${unk.has(x.replace(/µ/g, 'μ')) ? 'i k' : 'i'}">${esc(x)}</span>` : esc(x))).join('') + (p < 0 ? '' : `<span class="c">${esc(raw.slice(p))}</span>`);
    }).join('\n') + '\n';
  }
  /** A number as it is, 5 or -5: nothing was worked out (20/200e-6 or -(2 + 3) is). */
  const plain = (n) => n.k === 'num' || (n.k === 'neg' && n.a.k === 'num');
  const gut = (l) => {
    if ((l.msgs || []).some((m) => !m.warn)) return `<b class="no">${esc(t('err'))}</b>`;
    if (l.def) return !plain(l.b) ? '= ' + F(l.def.s) + esc(us(S.units ? BQ.units.dimStr(l.def.d) : '')) : '';
    if (l.kind === 'cond') return l.holds == null ? '' : l.holds ? `<b class="ok">${esc(t('holds'))}</b>` : `<b class="no">${esc(t('fails'))}</b>`;
    return l.kind === 'eq' && l.holds ? '<b class="ok">✓</b>' : '';
  };
  const rg = (r, n) => { const m = (q) => (q ? ' ≤ ' : ' < '), g = (q) => (q ? ' ≥ ' : ' > '), a = isFinite(r.lo), b = isFinite(r.hi); return r.lo === r.hi ? `${n} = ${F(r.lo)}` : a && b ? F(r.lo) + m(r.il) + n + m(r.ih) + F(r.hi) : b ? n + m(r.ih) + F(r.hi) : a ? n + g(r.il) + F(r.lo) : `${n} : ${t('any')}`; };
  const msg = (s, c) => `<div class="eqm${c ? ' ' + c : ''}">${s}</div>`;

  /** The solutions of a group, for the buttons: in the order of their values and kept while the sheet is the same, so
   *  that choosing one (which changes the initial guess) neither moves nor loses another. */
  let seen = { k: '', m: new Map() };
  function solsOf(b) {
    const k = JSON.stringify([S.text, S.units]), n = b.names.join(); if (seen.k !== k) seen = { k, m: new Map() };
    const L = (seen.m.get(n) || []).slice(), same = (y, z) => y.every((v, j) => Math.abs(v - z[j]) <= 1e-6 * Math.max(Math.abs(v), Math.abs(z[j]), 1e-12));
    for (const y of b.sols) if (!L.some((z) => same(y, z))) L.push(y);
    L.sort((y, z) => { const j = y.findIndex((v, i) => Math.abs(v - z[i]) > 1e-6 * Math.max(Math.abs(v), Math.abs(z[i]))); return j < 0 ? 0 : y[j] - z[j]; });
    seen.m.set(n, L); return L;
  }

  /** Everything but the field being written in. */
  function show() {
    timer = 0; if (!box) return; if (!el('eqTx')) { keep(); return; }   // (closed just after a key: what was written is kept)
    solve(); paint(); keep(); lists();
    el('eqVa').innerHTML = R.Ls.map((l) => `<div>${gut(l)}</div>`).join('');
    el('eqMs').innerHTML = R.problems.map((q) => msg(esc(t('line', q.i + 1, q.msg)), q.warn ? 'w' : 'e')).join('');
    D = R.Ls.filter((l) => l.def && (!plain(l.b) || /%\s*(choisi|chosen|elegido)\s*$/.test(l.raw))).map((l) => { const f = S.units && l.unit && E.dimEq(l.unit.d, l.def.d); return { n: l.a.n, x: l.def.s, d: l.def.d, shown: l.def.s / (f ? l.unit.f : 1), u: !S.units ? '' : f ? l.unitSrc : BQ.units.dimStr(l.def.d) }; });
    const list = el('eqUs'), key = JSON.stringify([S.units, R.unknowns.map((v) => [v.n, v.ranges ? v.ranges.length : -1, v.echo]), D.map((d) => d.n), H() ? R.unknowns.concat(D).map((v) => v.d) : 0, R.problems.some((q) => !q.warn)]), blank = !S.text.trim();
    if (list.dataset.k !== key + blank) {
      list.dataset.k = key + blank;
      list.innerHTML = blank ? `<p class="muted">${esc(t('empty'))}</p><div class="eqx">${EXS().map((x, i) => `<button class="btn" data-eqx="${i}">${esc(tr(x.n))}</button>`).join('')}</div>`
        : R.unknowns.map((v, i) => `<div class="eqr"><div class="eqo"><output id="eqO${i}"></output>${S.units ? `<input class="fld" id="eqU${i}" data-eu="${esc(v.n)}" aria-label="${esc(t('unitof', v.n))}" title="${esc(t('unitof', v.n))}" autocomplete="off" autocapitalize="off" spellcheck="false">` : ''}</div>
          ${v.ranges ? '' : putBtn(v, `data-ep="${i}"`)}
          ${v.ranges && v.ranges.length && !v.echo ? `<div class="eqf"><label for="eqP${i}">${esc(t('choose'))}</label><input class="fld" id="eqP${i}" data-ec="${i}" autocomplete="off" inputmode="decimal"><button class="btn" data-eg="${i}">${esc(t('use'))}</button></div>` : ''}
          <div class="eqf" id="eqF${i}"><label for="eqS${i}" title="${esc(t('from_tip'))}">${esc(t('from'))}</label><input class="fld" id="eqS${i}" data-es="${esc(v.n)}" autocomplete="off"></div></div>`).join('')
        + D.map((d, i) => `<div class="eqr"><div class="eqo"><output id="eqC${i}"></output></div>${putBtn(d, `data-ed="${i}"`)}</div>`).join('')
        || (R.problems.some((q) => !q.warn) ? '' : `<p class="muted">${esc(t('nothing'))}</p>`);
    }
    const act = document.activeElement;
    if (!blank) R.unknowns.forEach((v, i) => {
      const b = R.blocks.find((q) => q.names.includes(v.n)), o = el('eqO' + i), u = el('eqU' + i), s = el('eqS' + i), p = box.querySelector(`[data-ep="${i}"]`);
      o.innerHTML = v.ranges ? v.ranges.map((r) => `<span>${esc(rg(r, v.n))}</span>`).join('') || `<span>${esc(v.n + ' : ' + t('none'))}</span>` : `<span>${esc(v.n)} = ${F(v.shown)}${pretty(v.x, S.unit[v.n] || v.auto)}</span>`;
      o.className = b.state === 'viol' ? 'no' : '';
      if (u) { if (act !== u) u.value = S.unit[v.n] || v.auto; u.hidden = !v.auto && !S.unit[v.n]; u.classList.toggle('bad', !!v.uerr); }
      if (act !== s) s.value = S.start[v.n] === undefined ? v.start : S.start[v.n];
      el('eqF' + i).hidden = !!b.linear || !/^(ok|viol|none)$/.test(b.state);
      if (p) p.disabled = b.state !== 'ok';
    });
    D.forEach((d, i) => { const o = el('eqC' + i); if (o) o.innerHTML = `<span>${esc(d.n)} = ${F(d.shown)}${esc(us(d.u))}${pretty(d.x, d.u)}</span>`; });
    let h = '';
    R.blocks.forEach((b, bi) => {
      const n = esc(b.names.join(', ')), V = b.names.map((k) => R.unknowns.find((v) => v.n === k)), k = b.names.length, conds = R.conds.some((c) => b.names.some((q) => c.ids.has(q)));
      V.forEach((v) => { if (v.uerr) h += msg(esc(t('unitof', v.n) + ' : ' + v.uerr), 'e'); });
      if (b.state === 'few') h += msg(conds && k - b.eq > 1 ? t('free', n, k - b.eq) : t('few', n, k, b.eq), 'w');
      else if (b.state === 'many') h += msg(t('many', n, k, b.eq), 'w');
      else if (b.state === 'none') h += msg(t('nosol', n, b.tried), 'e');
      else if (b.state === 'viol') h += msg(t('viol'), 'e');
      else if (b.state === 'empty') h += msg(t('void', n), 'e');
      else if (b.state === 'late') h += msg(t('late', n), 'w');
      if (b.nearer) h += msg(t('nearer', esc(V.map((v, j) => `${v.n} = ${F(b.nearer[j] / v.f)}${us(S.units ? v.u : '')}`).join(', '))));
      if (all && b.state === 'ok' && !b.linear) { const L = solsOf(b); h += L.length > 1 ? msg(t('sols', L.length)) + `<div class="eqx">${L.map((y, q) => `<button class="btn${y.every((w, j) => Math.abs(w - b.x[j]) <= 1e-6 * Math.max(Math.abs(w), 1e-12)) ? ' pri' : ''}" data-eo="${bi},${q}">${V.map((v, j) => esc(v.n) + ' = ' + F(y[j] / v.f) + esc(us(S.units ? v.u : ''))).join('<br>')}</button>`).join('')}</div>` : msg(t('allno')); }
    });
    if (!all && R.blocks.some((b) => b.linear === false && b.state === 'ok')) h += `<button class="btn" data-ea="1">${esc(t('all'))}</button>`;
    if (note) h += msg(note, 'g');
    el('eqBs').innerHTML = h;
  }
  function open() {
    M = H() ? H().model() : app().S.root; const q = clean(M.eq, M.params); sheets = q ? q.sheets : [fresh()]; cur = q ? q.at : 0; S = sheets[cur]; ex = -1; gone = []; hush(); load = null; all = false; note = null; R = null;
    const c = (x) => `<code>${esc(x)}</code>`, how = H() ? H().how : ['q = 12 [L/min]', 'V = q*t', 'T > 0', '0.5 < v < 2 [m/s]'];
    app().modal(`<div class="mhead"><h2>${esc(t('title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('close'))}">${BQ.X}</button></div>
      <p class="muted eqsub">${esc(t('sub'))}</p>
      <div class="eqw"><div class="eql"><div class="eqh"><h3>${esc(t('sheet'))}</h3><label class="chk" title="${esc(t('units_tip'))}"><input type="checkbox" id="eqOn"${S.units ? ' checked' : ''}><span>${esc(t('units'))}</span></label></div>
        <div class="eqh"><div class="eqk"><select class="fld" id="eqEx" aria-label="${esc(t('which'))}"></select><button class="hbtn ico" data-ern="1" title="${esc(t('ren'))}" aria-label="${esc(t('ren'))}">${ICO.ren}</button><button class="hbtn ico" data-edl="1" title="${esc(t('del'))}" aria-label="${esc(t('del'))}">${ICO.del}</button></div><button class="btn" id="eqLb" data-elo="1" aria-controls="eqLo">${esc(t('load'))}</button></div><div id="eqLo"></div><div id="eqNo" aria-live="polite"></div>
        <div class="eqe"><div class="eqp"><div class="eqi"><pre id="eqHl" aria-hidden="true"></pre><textarea id="eqTx" wrap="off" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="${esc(t('sheet'))}"></textarea></div></div><div class="eqv" id="eqVa"></div></div>
        <div id="eqMs" aria-live="polite"></div>
        <details class="eqd"><summary>${esc(t('how'))}</summary><ul><li>${t('how1', c(how[0]))}</li><li>${t('how2', c(how[1]))}</li><li>${t('how3', c(how[2]), c(how[3]))}</li><li>${t('how4', c('%'))}</li></ul></details></div>
      <div class="eqs"><h3>${esc(t('res'))}</h3><div id="eqUs"></div><div id="eqBs" aria-live="polite"></div></div></div>`, 'eqt');
    box = el('mbox'); el('eqTx').value = S.text; show();
    if (matchMedia('(pointer:fine)').matches) el('eqTx').focus();
  }
  // ---- Ctrl+Z, Ctrl+Y: the browser loses its own history at each redraw of the window, so each sheet has one here
  const past = new WeakMap();
  const hist = () => { let h = past.get(S); if (!h) past.set(S, h = { u: [], r: [], t: S.text, a: S.text.length, k: '', at: 0 }); return h; };
  /** The text is now s (kind: of typing, or '' for a new step, then: what goes on with it). What is typed in one go is one step, line by line. */
  function record(s, kind, then) {
    const h = hist(), now = Date.now(), caret = el('eqTx').selectionStart; if (s === h.t) { h.a = caret; return; }
    if (!kind || kind !== h.k || now - h.at > 1000) { h.u.push({ t: h.t, a: h.a, at: now }); if (h.u.length > 300) h.u.shift(); }
    h.r = []; h.t = s; h.a = caret; h.k = kind || then || ''; h.at = now;
  }
  function step(back) {
    const h = hist(), top = h.u[h.u.length - 1], g = gone[gone.length - 1];
    if (back && g && (!top || top.at <= g.at)) { restore(); return; }     // (the last thing done was to delete a sheet)
    const q = (back ? h.u : h.r).pop(); if (!q) return;
    (back ? h.r : h.u).push({ t: h.t, a: h.a, at: q.at }); h.t = S.text = q.t; h.a = q.a; h.k = '';
    const f = el('eqTx'); f.value = q.t; f.setSelectionRange(q.a, q.a); all = false; note = null; paint(); later();
  }
  function setText(s) { hist(); S.text = s; el('eqTx').value = s; record(s, ''); all = false; }
  // ---- the sheets of the tab, and the examples
  const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICO = { ren: svg('<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/>'), del: svg('<path d="M4.5 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10.300 10.500v6M13.700 10.500v6"/>') };
  const tab = () => M.name || BQ.t('untitled');
  /** The first sheet has the name of its tab, until it is given one of its own. */
  const nameOf = (s) => s.name || tab() + (s.no > 1 ? ` (${s.no})` : '');
  function on(s, i) { S = s; ex = i; load = null; hush(); note = null; setText(S.text); el('eqOn').checked = S.units; show(); }
  const go = (i) => { if (sheets[i]) { cur = i; on(sheets[i], -1); } };
  function add() {
    let i = sheets.findIndex((s) => !s.text.trim() && !s.name);      // (an empty one is there already)
    if (i < 0) { let no = 1; while (sheets.some((s) => s.no === no)) no++; i = sheets.push(fresh(no)) - 1; }
    go(i); el('eqTx').focus();
  }
  function example(i) { const x = EXS()[i]; on(Object.assign(fresh(), { text: exText(x), start: Object.assign({}, x.start), unit: Object.assign({}, x.unit) }), i); }
  // (« Sheet deleted » goes by itself, or as soon as one writes; Ctrl+Z brings the sheet back all the same while the window is open)
  function hush() { clearTimeout(said); said = 0; }
  function quiet() {
    if (!el('eqTx')) { hush(); return; }
    if (el('eqNo').contains(document.activeElement) || (matchMedia('(hover:hover)').matches && el('eqNo').matches(':hover'))) { said = setTimeout(quiet, 2000); return; }
    hush(); lists();
  }
  function remove() {
    const i = cur, s = sheets[i]; sheets.splice(i, 1); if (!sheets.some((k) => k.text.trim() || k.name)) sheets = [fresh()];
    go(Math.min(i, sheets.length - 1)); gone.push({ s, i, at: Date.now() }); said = setTimeout(quiet, 8000); show();
    if (matchMedia('(pointer:fine)').matches) el('eqTx').focus();
  }
  function restore() {
    const g = gone.pop(); if (!g) return;
    if (sheets.length === 1 && !sheets[0].text.trim() && !sheets[0].name) sheets = [];
    if (sheets.some((s) => s.no === g.s.no)) { let no = 1; while (sheets.some((s) => s.no === no)) no++; g.s.no = no; }
    const i = Math.min(g.i, sheets.length); sheets.splice(i, 0, g.s); go(i);
  }
  let renamed = null;
  function rename() {
    const s = S, sel = el('eqEx'), f = document.createElement('input');
    f.className = 'fld'; f.id = 'eqNm'; f.value = nameOf(s); f.maxLength = 60; f.spellcheck = false; f.setAttribute('aria-label', t('ren')); f.dataset.ownesc = '1';
    sel.hidden = true; sel.after(f); f.focus(); f.select();
    let over = false;     // (taken out, it loses the focus: that is not a second answer)
    const done = (yes) => { if (over) return; over = true; const v = f.value.trim(); f.remove(); sel.hidden = false; if (yes && v !== nameOf(s)) { if (v) s.name = v; else delete s.name; } if (el('eqTx')) show(); };
    renamed = (yes) => { done(yes); sel.focus(); };
    f.addEventListener('blur', () => done(true));
  }
  function lists() {
    const s = el('eqEx'), own = ex < 0;
    const h = `<optgroup label="${esc(t('sheets'))}">${sheets.map((k, i) => `<option value="s${i}">${esc(nameOf(k))}</option>`).join('')}<option value="new">${esc(t('newsheet'))}</option></optgroup><optgroup label="${esc(t('exsno'))}">${EXS().map((x, i) => `<option value="e${i}">${esc(tr(x.n))}</option>`).join('')}</optgroup>`;
    if (s.dataset.h !== h) { s.dataset.h = h; s.innerHTML = h; }
    s.value = own ? 's' + cur : 'e' + ex;
    box.querySelector('[data-ern]').hidden = !own; box.querySelector('[data-edl]').hidden = !own || (sheets.length === 1 && !S.text.trim() && !S.name);
    const g = said ? gone[gone.length - 1] : null, n = g ? msg(`<span>${esc(t('gone', nameOf(g.s)))}</span> <button class="btn sm" data-eb="1">${esc(t('undo'))}</button>`, 'g') : ''; if (el('eqNo').innerHTML !== n) el('eqNo').innerHTML = n;
    loader();
  }

  // ---- « Load parameters »: the sheet knows nothing of the model; what is ticked is written in it
  function loader() {
    const b = el('eqLb'), o = el('eqLo'); b.setAttribute('aria-expanded', !!load); b.classList.toggle('on', !!load);
    if (!load) { if (o.innerHTML) o.innerHTML = ''; o.dataset.h = ''; return; }
    const here = new Set(R.Ls.filter((l) => l.kind === 'eq' && l.a.k === 'id').map((l) => l.a.n)), P = load.P;
    for (const p of P) p.no = here.has(p.n) ? t('isin') : p.l ? '' : t('nonum');
    const can = P.filter((p) => !p.no), sel = can.filter((p) => load.on.has(p.n));
    const h = P.length ? `<div class="eqlh"><b>${esc(t('loadof', tab()))}</b>${can.length > 1 ? `<label class="chk"><input type="checkbox" data-ela="1"${sel.length === can.length ? ' checked' : ''}><span>${esc(t('loadall'))}</span></label>` : ''}</div>
      <div class="eqll">${P.map((p, i) => `<label class="chk${p.no ? ' off' : ''}"><input type="checkbox" data-elp="${i}"${p.no ? ' disabled' : load.on.has(p.n) ? ' checked' : ''}><code>${esc(p.l ? p.l.code : p.n)}</code><span>${esc(p.no || p.l.com)}</span></label>`).join('')}</div>
      <button class="btn pri" data-elg="1"${sel.length ? '' : ' disabled'}>${esc(t('loadgo'))}</button>` : `<p class="muted">${esc(t('loadno'))}</p>`;
    if (o.dataset.h === h) return; o.dataset.h = h;
    const top = o.querySelector('.eqll') ? o.querySelector('.eqll').scrollTop : 0, f = document.activeElement && o.contains(document.activeElement) ? document.activeElement.dataset : null;
    o.innerHTML = `<div class="eqlo">${h}</div>`; if (o.querySelector('.eqll')) o.querySelector('.eqll').scrollTop = top;
    const g = f && o.querySelector(f.elp != null ? `[data-elp="${f.elp}"]` : f.ela ? '[data-ela]' : '[data-elg]'); if (g) g.focus();
  }
  function loadNow() {
    const add = load.P.filter((p) => !p.no && load.on.has(p.n)).map((p) => p.l.code + (p.l.com ? '  % ' + p.l.com : '')); if (!add.length) return;
    // after the data that open the sheet, before its first empty line or equation
    const ls = S.text.trim() ? S.text.split('\n') : []; let i = 0; while (i < ls.length && (/^\s*%/.test(ls[i]) || (R.Ls[i] && R.Ls[i].def && !E.idsOf(R.Ls[i].b).size))) i++;
    ls.splice(i, 0, ...add); load = null; setText(ls.join('\n') + (ls.length === add.length ? '\n' : '')); show(); if (matchMedia('(pointer:fine)').matches) el('eqTx').focus();
  }

  const TAG = /Outil équations|Equation tool|Herramienta de ecuaciones/;
  /** A value put in Paramètres: its line is added, or takes the place of the one that has its name. */
  function put(v, chosen) {
    if (H()) { note = H().put.go(v, chosen); if (note) { note = esc(note); el('eqUs').dataset.k = ''; } show(); return; }
    let n = v.n; const pm = BQ.params.build(M.params), res = !!BQ.params.RESERVED[n];
    if (res) for (let k = 1; ; k++) { n = v.n + k; const o = pm.defs.get(n); if (!o || TAG.test(o.comment)) break; }
    const u = S.units ? v.u : '', body = `${n} = ${+v.shown.toPrecision(6)}${u ? ` [${u}]` : ''}`, old = pm.defs.get(n), ls = M.params.replace(/\s+$/, '').split('\n');
    app().edit(t('act'), (m) => { if (old) ls[old.i] = body + (old.cs > 0 ? '  ' + old.raw.slice(old.cs) : ''); else { if (ls.length === 1 && !ls[0]) ls.pop(); ls.push(body + '  % ' + t('title')); } m.params = ls.join('\n'); }, null, { hard: true });
    note = esc([old ? t('replaced', body, old.raw.slice(old.nameS, old.cs > 0 ? old.cs : undefined).trim()) : t('added', body), res ? t('tname', n) : '', !S.units ? t('si') : ''].filter(Boolean).join('\n')).replace(/\n/g, '<br>');
    show();
  }
  function choose(i) {
    const v = R.unknowns[i], f = el('eqP' + i), x = parseFloat(f.value.replace(',', '.')); if (!isFinite(x)) { f.focus(); return; }
    const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
    if (!v.ranges.some((r) => (x > r.lo || (r.il && near(x, r.lo))) && (x < r.hi || (r.ih && near(x, r.hi))))) { f.classList.add('bad'); note = esc(t('outside', v.n + ' = ' + x)); show(); return; }
    const u = S.units ? v.u : ''; note = null; setText(S.text.replace(/\s+$/, '') + `\n\n${v.n} = ${x}${u ? ` [${u}]` : ''}  % ${t('chosen')}`); show();
  }

  if (typeof document !== 'undefined') listen();
  function listen() {
    const here = (e) => box && e.target.closest && e.target.closest('.eqt');
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-eqtool]')) { open(); return; }
      if (!here(e)) return;
      const b = e.target.closest('button'), d = b && b.dataset; if (!d) return;
      flush();
      if (d.eqx) example(+d.eqx);
      else if (d.ep) put(R.unknowns[+d.ep]);
      else if (d.ed) put(D[+d.ed]);
      else if (d.eg) choose(+d.eg);
      else if (d.ea) { all = true; note = null; show(); }
      else if (d.eo) { const [i, k] = d.eo.split(',').map(Number), B = R.blocks[i], L = solsOf(B);
        const at = (y, p) => B.names.map((n, j) => String(+(y[j] / R.unknowns.find((v) => v.n === n).f).toPrecision(p))), p = [5, 8, 12].find((q) => !L.some((y, m) => m !== k && at(y, q).join() === at(L[k], q).join())) || 15;   // (short, unless two solutions then read the same)
        at(L[k], p).forEach((s, j) => { S.start[B.names[j]] = s; }); show(); }
      else if (d.eb) restore();
      else if (d.ern) rename();
      else if (d.edl) remove();
      else if (d.elo) { load = load ? null : { P: linesOf(S.units), on: new Set() }; loader(); }
      else if (d.elg) loadNow();
    });
    document.addEventListener('input', (e) => {
      if (!here(e)) return; const d = e.target.dataset;
      if (e.target.id === 'eqTx') { hist(); S.text = e.target.value; if (said) { hush(); lists(); } record(S.text, /^(insertText|insertCompositionText|deleteContentBackward|deleteContentForward)$/.test(e.inputType) ? e.inputType : '', e.inputType === 'insertLineBreak' ? 'insertText' : ''); all = false; note = null; paint(); later(); }
      else if (d.es) { S.start[d.es] = e.target.value; all = false; later(); }
      else if (d.eu) { const v = e.target.value.trim(); if (v) S.unit[d.eu] = v; else delete S.unit[d.eu]; later(); }
      else if (d.ec) e.target.classList.remove('bad');
    });
    document.addEventListener('change', (e) => {
      if (!here(e)) return;
      const d = e.target.dataset;
      if (e.target.tagName === 'SELECT' && (d.ep || d.ed)) { const c = e.target.value; flush(); put(d.ep ? R.unknowns[+d.ep] : D[+d.ed], c); return; }
      if (e.target.id === 'eqOn') { S.units = e.target.checked; all = false; note = null; if (load) load.P = linesOf(S.units); show(); }
      else if (d.ela) { load.on = new Set(e.target.checked ? load.P.filter((p) => !p.no).map((p) => p.n) : []); loader(); }
      else if (d.elp) { const n = load.P[+d.elp].n; if (e.target.checked) load.on.add(n); else load.on.delete(n); loader(); }
      else if (e.target.id === 'eqEx' && e.target.value !== '') { const v = e.target.value; flush(); if (v === 'new') add(); else if (v[0] === 's') go(+v.slice(1)); else example(+v.slice(1)); }
    });
    document.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y') || !el('eqTx') || !here(e) && e.target !== document.body || (e.target.id !== 'eqTx' && e.target.closest('input, textarea'))) return; e.preventDefault(); step(k === 'z' && !e.shiftKey); }, true);   // (caught on the way in: the window of the simulator keeps its keys to itself)
    document.addEventListener('beforeinput', (e) => { if (e.target.id === 'eqTx' && /^history/.test(e.inputType)) { e.preventDefault(); step(e.inputType === 'historyUndo'); } });     // (from the menu of the browser)
    // (caught before the app, for which Escape closes the window)
    document.addEventListener('keydown', (e) => { if (e.target.id !== 'eqNm') return; e.stopImmediatePropagation(); if (e.key === 'Enter' && !e.isComposing) renamed(true); else if (e.key === 'Escape') { e.preventDefault(); renamed(false); } }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && here(e) && e.target.dataset.ec) { e.preventDefault(); choose(+e.target.dataset.ec); } }, true);
  }
  BQ.eqtool = { open, title: () => t('title'), clean, EX, exText, TX, flush, state: () => S, button: () => `<button class="tbtn dbtn" data-eqtool="1"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6.500 3h11A1.500 1.500 0 0 1 19 4.500v15a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19.500v-15A1.500 1.500 0 0 1 6.500 3ZM8.500 7h7M8.500 12h7M8.500 15.500h7" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(t('title'))}</button>` };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
