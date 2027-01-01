/* Text block (« bloc Texte »): a note written in Markdown, with LaTeX equations, put on a diagram to explain it.
 * It shows as a card (title bar, text) that folds into an icon with its title; a click on the
 * title bar folds it, a click on the icon or its title unfolds it, and a press that drags moves it.
 *
 * This file is the same in Bloquitos and in the circuit simulator (bloquitos/tests/textnote.test.js compares the
 * two copies): what is written here knows nothing of either app. An app keeps the notes in its document,
 *   note = { id, x, y, w, title, text, open }
 *     x, y   where its top left corner is, in the units of the diagram
 *     w      width of the unfolded card, in pixels at zoom 1
 *     title, text   one per language: { fr, en, es } (a plain string: the same in every language)
 *     open   false: the file opens with the note folded (left out: unfolded)
 * and gives this module a place to draw them (TextNote.layer) and to edit one (TextNote.editorHTML,
 * TextNote.editorEvent).
 *
 * What a note holds comes from files and share links written by anyone: its text is escaped before the Markdown
 * marks are read, a link only goes to http(s), and KaTeX runs without `trust`. */
(function (root) {
  'use strict';
  const LANGS = ['fr', 'en', 'es'];
  const HOLD_MS = 500, DBL_MS = 420;   // a press held longer than this is not a click on the title bar; two clicks closer than this are a double click
  const W0 = 260, WMIN = 150, WMAX = 720, MAXTITLE = 80, MAXTEXT = 8000, ICON_MIN = 0.8;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------------------------------------------
  // Words (the two apps speak the same three languages)
  // ---------------------------------------------------------------------------------------------------
  const STR = {
    fr: {
      block: 'Texte', untitled: 'Note', new_title: 'Note', new_text: 'Écrivez ici : **gras**, *italique*, une équation $y = k\\,u$.',
      f_title: 'Titre', f_text: 'Contenu', lang_tip: 'Le texte du bloc dans cette langue (celle de l\'interface est affichée ; à défaut, la première écrite)',
      t_b: 'Gras', t_i: 'Italique', t_h: 'Titre', t_ul: 'Liste à puces', t_ol: 'Liste numérotée', t_eq: 'Équation (LaTeX)', t_link: 'Lien', w_eq: 'équation', l_b: 'G',
      ph_text: 'texte', ph_link: 'lien',
      hint_md: 'Markdown · équations LaTeX entre $…$ (dans la ligne) ou $$…$$ (centrée). Le bloc se met à jour pendant la frappe.',
      open_at_load: 'Déplié à l\'ouverture du fichier', hint_open: 'Sur un téléphone, les blocs Texte sont des étiquettes en haut du schéma, repliées à l\'ouverture.',
      hint_drag: 'Sur le schéma : glissez le bloc pour le déplacer, son bord droit pour la largeur ; un clic sur sa barre de titre (ou ⤡) le réduit en icône.',
      edit: 'Modifier', fold: 'Réduire en icône', unfold: 'Déplier le texte', dup: 'Dupliquer', del: 'Supprimer',
      act_add: 'ajout d\'un bloc Texte', act_move: 'déplacement d\'un bloc Texte', act_resize: 'largeur d\'un bloc Texte', act_edit: 'texte d\'un bloc', act_del: 'suppression d\'un bloc Texte', act_dup: 'copie d\'un bloc Texte', act_open: 'ouverture d\'un bloc Texte',
      pal_tip: 'Bloc Texte : une note avec mise en forme et équations, pour expliquer le schéma', empty: 'Bloc vide : écrivez son texte dans le panneau.',
    },
    en: {
      block: 'Text', untitled: 'Note', new_title: 'Note', new_text: 'Write here: **bold**, *italic*, an equation $y = k\\,u$.',
      f_title: 'Title', f_text: 'Content', lang_tip: 'The text of the block in this language (the language of the interface is shown; failing that, the first one written)',
      t_b: 'Bold', t_i: 'Italic', t_h: 'Heading', t_ul: 'Bullet list', t_ol: 'Numbered list', t_eq: 'Equation (LaTeX)', t_link: 'Link', w_eq: 'equation', l_b: 'B',
      ph_text: 'text', ph_link: 'link',
      hint_md: 'Markdown · LaTeX equations between $…$ (in the line) or $$…$$ (centred). The block follows what you type.',
      open_at_load: 'Unfolded when the file opens', hint_open: 'On a phone, Text blocks are labels along the top of the diagram, folded when the file opens.',
      hint_drag: 'On the diagram: drag the block to move it, its right edge for the width; a click on its title bar (or ⤡) folds it into an icon.',
      edit: 'Edit', fold: 'Fold into an icon', unfold: 'Unfold the text', dup: 'Duplicate', del: 'Delete',
      act_add: 'adding a Text block', act_move: 'moving a Text block', act_resize: 'width of a Text block', act_edit: 'text of a block', act_del: 'deleting a Text block', act_dup: 'copy of a Text block', act_open: 'opening of a Text block',
      pal_tip: 'Text block: a note with formatting and equations, to explain the diagram', empty: 'Empty block: write its text in the panel.',
    },
    es: {
      block: 'Texto', untitled: 'Nota', new_title: 'Nota', new_text: 'Escriba aquí: **negrita**, *cursiva*, una ecuación $y = k\\,u$.',
      f_title: 'Título', f_text: 'Contenido', lang_tip: 'El texto del bloque en este idioma (se muestra el de la interfaz; si falta, el primero escrito)',
      t_b: 'Negrita', t_i: 'Cursiva', t_h: 'Título', t_ul: 'Lista con viñetas', t_ol: 'Lista numerada', t_eq: 'Ecuación (LaTeX)', t_link: 'Enlace', w_eq: 'ecuación', l_b: 'N',
      ph_text: 'texto', ph_link: 'enlace',
      hint_md: 'Markdown · ecuaciones LaTeX entre $…$ (en la línea) o $$…$$ (centrada). El bloque se actualiza mientras escribe.',
      open_at_load: 'Desplegado al abrir el archivo', hint_open: 'En un teléfono, los bloques Texto son etiquetas arriba del esquema, plegadas al abrir el archivo.',
      hint_drag: 'En el esquema: arrastre el bloque para moverlo, su borde derecho para el ancho; un clic en su barra de título (o ⤡) lo reduce a un icono.',
      edit: 'Editar', fold: 'Reducir a un icono', unfold: 'Desplegar el texto', dup: 'Duplicar', del: 'Eliminar',
      act_add: 'agregar un bloque Texto', act_move: 'mover un bloque Texto', act_resize: 'ancho de un bloque Texto', act_edit: 'texto de un bloque', act_del: 'eliminar un bloque Texto', act_dup: 'copia de un bloque Texto', act_open: 'apertura de un bloque Texto',
      pal_tip: 'Bloque Texto: una nota con formato y ecuaciones, para explicar el esquema', empty: 'Bloque vacío: escriba su texto en el panel.',
    },
  };
  const tr = (k, lang) => { const s = (STR[lang] || STR.en)[k]; return s == null ? STR.en[k] || k : s; };

  // ---------------------------------------------------------------------------------------------------
  // One text per language
  // ---------------------------------------------------------------------------------------------------
  /** What is shown in `lang`: its own text, or failing that the first one written. */
  const pick = (v, lang) => {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (v[lang]) return v[lang];
    for (const l of ['en', 'fr', 'es']) if (v[l]) return v[l];
    return '';
  };
  /** What was written for `lang` itself (the editor shows that). */
  const own = (v, lang) => (typeof v === 'string' ? v : (v && v[lang]) || '');
  const put = (v, lang, s) => {
    const o = {};
    if (v && typeof v === 'object') for (const l of LANGS) if (v[l]) o[l] = v[l];
    if (s) o[lang] = s; else delete o[lang];
    return o;
  };
  const hasLang = (n, lang) => !!((n.text && typeof n.text === 'object' && n.text[lang]) || (n.title && typeof n.title === 'object' && n.title[lang]));
  /** A note read from a file or a link, made safe to keep: known fields, bounded sizes. num: how a coordinate is rounded. */
  function clean(n, k, num) {
    num = num || Math.round;
    const val = (v, max) => {
      if (typeof v === 'string') return v.slice(0, max);
      const o = {};
      if (v && typeof v === 'object') for (const l of LANGS) if (typeof v[l] === 'string' && v[l]) o[l] = v[l].slice(0, max);
      return o;
    };
    const fin = (x) => (isFinite(+x) ? num(+x) : 0);
    const o = { id: String(n && n.id != null ? n.id : 'n' + (k + 1)).slice(0, 24), x: fin(n && n.x), y: fin(n && n.y), w: clamp(Math.round(+(n && n.w) || W0), WMIN, WMAX), title: val(n && n.title, MAXTITLE), text: val(n && n.text, MAXTEXT) };
    if (n && n.open === false) o.open = false;
    return o;
  }
  /** The notes of a document, as read: a list of clean notes with distinct ids. */
  function cleanList(list, num) {
    const out = [], ids = new Set();
    if (!Array.isArray(list)) return out;
    list.slice(0, 60).forEach((n, k) => {
      if (!n || typeof n !== 'object') return;
      const c = clean(n, k, num);
      while (ids.has(c.id)) c.id += '_';
      ids.add(c.id); out.push(c);
    });
    return out;
  }
  const make = (id, x, y, lang) => ({ id, x, y, w: W0, title: { [lang]: tr('new_title', lang) }, text: { [lang]: tr('new_text', lang) } });

  // ---------------------------------------------------------------------------------------------------
  // Markdown (a small part of it) and LaTeX
  // ---------------------------------------------------------------------------------------------------
  const TN = {};
  /** KaTeX is loaded only when an equation is met, where the page did not load it itself: TextNote.katex = { js, css }. */
  let katexAsked = false;
  const waiting = [];
  function needKatex() {
    if (root.katex || katexAsked || !TN.katex || typeof document === 'undefined') return;
    katexAsked = true;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = TN.katex.css; document.head.appendChild(l);
    const s = document.createElement('script'); s.src = TN.katex.js;
    s.onload = () => { cache.clear(); for (const f of waiting) { try { f(); } catch (e) { /* a layer that is gone */ } } };
    s.onerror = () => { katexAsked = false; };
    document.head.appendChild(s);
  }
  function tex(x, display) {
    const K = root.katex;
    if (!K) { needKatex(); return '<code class="tn-tex">' + esc(x) + '</code>'; }
    try { return K.renderToString(x, { displayMode: !!display, throwOnError: false, strict: 'ignore', trust: false, maxExpand: 300, output: 'html' }); } catch (e) { return '<code class="tn-tex">' + esc(x) + '</code>'; }
  }
  const cache = new Map();
  const A = '\u0001', Z = '\u0002';
  /** src → { s: the text, escaped, where code and equations are replaced by marks; keep: what the marks stand for }. */
  function protect(src) {
    const keep = [];
    const hold = (html, block) => { keep.push(html); const m = A + (keep.length - 1) + Z; return block ? '\n' + m + '\n' : m; };
    let s = String(src == null ? '' : src).replace(/\r\n?/g, '\n').replace(/[\u0001\u0002]/g, '');
    s = s.replace(/`([^`\n]+)`/g, (m, c) => hold('<code>' + esc(c) + '</code>'));
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, (m, x) => hold('<div class="tn-eq">' + tex(x.trim(), true) + '</div>', true));
    s = s.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?[^\s$\\])?)\$(?!\d)/g, (m, a, x) => a + hold(tex(x, false)));
    s = esc(s.replace(/\\\$/g, '$'));
    return { s, keep, hold };
  }
  function inline(x, P) {
    x = x.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, a, u) => P.hold('<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + inline(a, P) + '</a>'));
    return x.replace(/\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w\\])\*([^\s*](?:[^*]*?[^\s*])?)\*(?!\*)/g, '$1<i>$2</i>')
      .replace(/(^|[^\w\\])_([^\s_](?:[^_]*?[^\s_])?)_(?!\w)/g, '$1<i>$2</i>');
  }
  const restore = (h, keep) => { for (let i = 0; i < 4 && h.indexOf(A) >= 0; i++) h = h.replace(/\u0001(\d+)\u0002/g, (m, k) => keep[+k] || ''); return h; };
  /** A line of text with its marks (a title): bold, italic, code, equations — no blocks. */
  function mdInline(src) {
    const P = protect(String(src == null ? '' : src).replace(/\n/g, ' '));
    return restore(inline(P.s.replace(/\n/g, ' '), P), P.keep);
  }
  /** Markdown → HTML. Paragraphs (a line break is kept), #, ##, ### headings, - and 1. lists, ---, **bold**,
   *  *italic*, `code`, [text](https://…), $…$ and $$…$$. */
  function md(src) {
    src = String(src == null ? '' : src);
    const had = cache.get(src);
    if (had != null) return had;
    const P = protect(src), out = [];
    let par = [], list = null;
    const flushP = () => { if (par.length) { out.push('<p>' + par.map((l) => inline(l, P)).join('<br>') + '</p>'); par = []; } };
    const flushL = () => { if (list) { out.push('<' + list.tag + (list.start > 1 ? ' start="' + list.start + '"' : '') + '>' + list.items.map((i) => '<li>' + inline(i, P) + '</li>').join('') + '</' + list.tag + '>'); list = null; } };
    for (const line of P.s.split('\n')) {
      let m;
      if (!line.trim()) { flushP(); flushL(); continue; }
      if ((m = /^\s*\u0001(\d+)\u0002\s*$/.exec(line)) && /^<div class="tn-eq"/.test(P.keep[+m[1]])) { flushP(); flushL(); out.push(line.trim()); continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushP(); flushL(); out.push('<hr>'); continue; }
      if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) { flushP(); flushL(); const h = 'h' + (m[1].length + 3); out.push('<' + h + '>' + inline(m[2], P) + '</' + h + '>'); continue; }
      if ((m = /^\s*[-*•]\s+(.*)$/.exec(line))) { flushP(); if (!list || list.tag !== 'ul') { flushL(); list = { tag: 'ul', items: [] }; } list.items.push(m[1]); continue; }
      if ((m = /^\s*(\d{1,3})[.)]\s+(.*)$/.exec(line))) { flushP(); if (!list || list.tag !== 'ol') { flushL(); list = { tag: 'ol', items: [], start: +m[1] }; } list.items.push(m[2]); continue; }
      flushL(); par.push(line);
    }
    flushP(); flushL();
    const html = restore(out.join(''), P.keep);
    if (root.katex || !/\$/.test(src)) { if (cache.size > 300) cache.clear(); cache.set(src, html); }
    return html;
  }

  // ---------------------------------------------------------------------------------------------------
  // The card and its icon
  // ---------------------------------------------------------------------------------------------------
  const svg = (d, extra) => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + d + '</svg>';
  const ICON = {
    doc: svg('<path d="M6 3.5h8.500L19 8v11a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 19V5a1.500 1.500 0 0 1 1-1.500Z"/><path d="M14.500 3.500V8H19"/><path d="M8.500 12.500h7M8.500 16h5"/>'),
    pen: svg('<path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8 18.500 4 20Z"/>'),
    fold: svg('<path d="M9 4v5H4M15 20v-5h5M9 9L4 4M15 15l5 5"/>'),
  };
  /** The inside of a note as drawn: the card (o.open) or the icon. o: { lang, ui (language of the buttons), open, locked } */
  function cardHTML(n, o) {
    const title = pick(n.title, o.lang) || tr('untitled', o.ui);
    if (!o.open) return '<button type="button" class="tn-ico" data-tn-act="unfold" title="' + esc(tr('unfold', o.ui)) + '" aria-label="' + esc(tr('unfold', o.ui) + ' — ' + title) + '">' + ICON.doc + '</button><span class="tn-lab">' + mdInline(title) + '</span>';
    const text = pick(n.text, o.lang);
    return '<div class="tn-h" data-tn-act="bar">' + ICON.doc + '<b class="tn-t">' + mdInline(title) + '</b>'
      + (o.locked ? '' : '<button type="button" data-tn-act="edit" title="' + esc(tr('edit', o.ui)) + '" aria-label="' + esc(tr('edit', o.ui)) + '">' + ICON.pen + '</button>')
      + '<button type="button" data-tn-act="fold" title="' + esc(tr('fold', o.ui)) + '" aria-label="' + esc(tr('fold', o.ui)) + '">' + ICON.fold + '</button></div>'
      + '<div class="tn-b">' + (text.trim() ? md(text) : '<p class="tn-none">' + esc(tr('empty', o.ui)) + '</p>') + '</div>'
      + (o.locked ? '' : '<i class="tn-rs" data-tn-act="resize"></i>');
  }

  /** The notes of a diagram, drawn over it. o:
   *    host       element that covers the diagram (positioned); the notes are drawn in it
   *    notes()    the list (may change at any time: call render() after)
   *    view()     { x, y, k }: where the origin of the diagram is in the host (pixels), and the zoom
   *    unit       pixels of one unit of the diagram at zoom 1
   *    fold()     Map id → unfolded? : what the user did since the document was opened (not saved)
   *    lang()     language shown;  phone(): is the screen a phone (an unfolded note then covers the top of the diagram)
   *    selected() id of the selected note, or null;  locked(): nothing can be changed (a guide, a quiz)
   *    snap(v)    a coordinate put on the grid
   *    select(id | null), edit(id), begin(what), change(what), end(what)   what: 'move' | 'resize'
   *    wheel(e)   a wheel turned over a note (the diagram zooms)
   *    passDown(e) a press of the middle or the right button on a note (the diagram moves its view)
   *    pass()     true while the notes let the pointer through (a block is being put down, a wire drawn)
   *    toggled(id, open) a note was just unfolded or folded (a phone: the app makes room for it) */
  function layer(o) {
    const el = document.createElement('div'), sheet = document.createElement('div');
    el.className = 'tn-layer'; sheet.className = 'tn-sheet'; sheet.hidden = true;
    o.host.appendChild(el); o.host.appendChild(sheet);
    const nodes = new Map();
    let g = null, lastTap = null, flip = null, sheetHTML = '';
    const list = () => o.notes() || [];
    const byId = (id) => list().find((n) => n.id === id);
    const isOpen = (n) => { const f = o.fold(); return f.has(n.id) ? !!f.get(n.id) : !o.phone() && n.open !== false; };
    /** A folded note stays large enough to be pressed when the diagram is zoomed out: its icon is never drawn
     *  smaller than ICON_MIN of its size. */
    const iconScale = () => { const k = o.view().k; return k < ICON_MIN ? ICON_MIN / k : 1; };
    let passing = false;
    function place() {
      const v = o.view(), s = iconScale(), tf = s === 1 ? '' : 'scale(' + s.toFixed(4) + ')';
      el.style.transform = 'translate(' + v.x.toFixed(2) + 'px,' + v.y.toFixed(2) + 'px) scale(' + v.k.toFixed(4) + ')';
      // (while something is being put down or wired on the diagram, the notes let the pointer through)
      const pass = !!(o.pass && o.pass());
      if (pass !== passing) { passing = pass; el.classList.toggle('pass', pass); }
      for (const q of nodes.values()) { const t = q.min ? tf : ''; if (q.tf !== t) { q.tf = t; q.el.style.transform = t; } }
    }
    function render() {
      const phone = !!o.phone(), sel = o.selected(), locked = !!o.locked(), ui = o.lang(), seen = new Set();
      let top = null, dock = '';
      for (const n of list()) {
        const open = isOpen(n), lang = sel === n.id && TN.edLang ? TN.edLang : ui;
        if (phone) {
          // a phone: the notes are not on the diagram, which keeps all its room — a row of chips (icon and title)
          // over its top, and the note that is read under them
          if (open && (!top || sel === n.id)) top = n;
          const title = pick(n.title, lang) || tr('untitled', ui);
          dock += '<button type="button" class="tn-chip' + (sel === n.id ? ' sel' : '') + '" data-tn="' + esc(n.id) + '" data-tn-act="toggle" data-tn-open="' + (open ? 1 : 0) + '" title="' + esc(tr('unfold', ui)) + '">' + ICON.doc + '<span>' + mdInline(title) + '</span></button>';
          continue;
        }
        seen.add(n.id);
        const html = cardHTML(n, { lang, ui, open, locked });
        let q = nodes.get(n.id);
        if (!q) { q = { el: document.createElement('div'), html: null }; q.el.dataset.tn = n.id; el.appendChild(q.el); nodes.set(n.id, q); }
        const cls = 'tn ' + (open ? 'open' : 'min') + (sel === n.id ? ' sel' : '') + (locked ? ' locked' : '');
        if (q.el.className !== cls) q.el.className = cls;
        if (q.html !== html) { q.html = html; q.el.innerHTML = html; }
        const st = 'left:' + (n.x * o.unit) + 'px;top:' + (n.y * o.unit) + 'px;' + (open ? 'width:' + (n.w || W0) + 'px' : '');
        if (q.st !== st) { q.st = st; q.tf = null; q.el.style.cssText = st; }
        q.min = !open;
      }
      place();
      for (const [id, q] of nodes) if (!seen.has(id)) { q.el.remove(); nodes.delete(id); }
      // (one note read at a time: the selected one, else the first that is unfolded)
      if (top) dock = dock.replace('data-tn="' + esc(top.id) + '" data-tn-act="toggle" data-tn-open="1"', 'data-tn="' + esc(top.id) + '" data-tn-act="toggle" data-tn-open="1" data-tn-on="1"');
      const h = !dock ? '' : '<div class="tn-dock">' + dock + '</div>' + (top ? '<div class="tn open' + (sel === top.id ? ' sel' : '') + (locked ? ' locked' : '') + '" data-tn="' + esc(top.id) + '">' + cardHTML(top, { lang: sel === top.id && TN.edLang ? TN.edLang : ui, ui, open: true, locked }) + '</div>' : '');
      if (h !== sheetHTML) {
        const d0 = sheet.querySelector('.tn-dock'), sl = d0 ? d0.scrollLeft : 0;
        sheetHTML = h; sheet.innerHTML = h;
        const d1 = sheet.querySelector('.tn-dock'); if (d1 && sl) d1.scrollLeft = sl;
      }
      sheet.hidden = !h;
    }
    function setOpen(id, open) {
      const f = o.fold();
      if (open && o.phone()) for (const n of list()) if (isOpen(n)) f.set(n.id, false);
      f.set(id, !!open);
      render();
      if (o.toggled) o.toggled(id, !!open);
    }
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); };
    function down(e) {
      const q = e.target.closest && e.target.closest('[data-tn]'), n = q && byId(q.dataset.tn);
      if (!n || g) return;
      if (e.button > 0) { if (o.passDown) o.passDown(e); return; }     // (the other buttons move the view: the diagram's business)
      const a = e.target.closest('[data-tn-act]'), inSheet = sheet.contains(e.target);
      const act = a ? a.dataset.tnAct : e.target.closest('a') ? 'link' : e.target.closest('.tn-lab') ? 'unfold' : 'body';
      e.stopPropagation();
      if (act === 'link') return;
      if (!(inSheet && (act === 'body' || act === 'bar' || act === 'toggle'))) e.preventDefault();   // (the text of the sheet, the row of chips: they scroll under the finger)
      g = { id: n.id, act, x0: e.clientX, y0: e.clientY, nx: n.x, ny: n.y, w: n.w || W0, mode: null, touch: e.pointerType === 'touch', inSheet, pid: e.pointerId, t0: e.timeStamp };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel);
    }
    function move(e) {
      if (!g || e.pointerId !== g.pid) return;
      const dx = e.clientX - g.x0, dy = e.clientY - g.y0, k = o.view().k, n = byId(g.id);
      if (!n) return;
      if (!g.mode) {
        if (Math.hypot(dx, dy) < (g.touch ? 9 : 4)) return;
        if (o.locked() || g.inSheet || g.act === 'edit' || g.act === 'fold' || g.act === 'toggle') { g.mode = 'none'; return; }
        g.mode = g.act === 'resize' ? 'resize' : 'move';
        if (o.selected() !== g.id) o.select(g.id);
        o.begin(g.mode);
      }
      if (g.mode === 'none') return;
      if (g.mode === 'move') { n.x = o.snap(g.nx + dx / k / o.unit); n.y = o.snap(g.ny + dy / k / o.unit); }
      else n.w = clamp(Math.round((g.w + dx / k) / 10) * 10, WMIN, WMAX);
      o.change(g.mode);
      render();
    }
    function up(e) {
      if (!g || e.pointerId !== g.pid) return;
      const q = g; g = null; stop();
      if (q.mode === 'move' || q.mode === 'resize') { o.end(q.mode); return; }
      if (q.mode === 'none') return;
      // (the title bar held without moving: a drag that did not start, not a click)
      act(q.id, q.act === 'bar' && e.timeStamp - q.t0 > HOLD_MS ? 'body' : q.act, e.timeStamp || Date.now());
    }
    function cancel(e) { if (!g || e.pointerId !== g.pid) return; const q = g; g = null; stop(); if (q.mode === 'move' || q.mode === 'resize') o.end(q.mode); }
    /** A click (or a key) on a part of a note. */
    function act(id, what, now) {
      const locked = !!o.locked();
      if (what === 'toggle') { const n = byId(id); what = n && isOpen(n) && sheet.querySelector('.tn.open[data-tn]') && sheet.querySelector('.tn.open[data-tn]').dataset.tn === id ? 'fold' : 'unfold'; }
      // (the second click of a double click falls on what the first one has just put under the pointer: it does not undo it)
      const again = flip && flip.id === id && now - flip.t < DBL_MS;
      if (again && (what === 'bar' || (what === 'unfold' && flip.bar))) return;
      if (what === 'bar' || what === 'fold' || what === 'unfold') flip = { id, t: now, bar: what === 'bar' };
      if (what === 'bar' || what === 'fold') { setOpen(id, false); return; }
      if (what === 'unfold') { if (!locked && o.selected() !== id) o.select(id); setOpen(id, true); return; }
      if (locked) return;
      if (what === 'edit') { o.select(id); o.edit(id); return; }
      const dbl = lastTap && lastTap.id === id && now - lastTap.t < 420;
      lastTap = dbl ? null : { id, t: now };
      if (dbl) o.edit(id); else if (o.selected() !== id) o.select(id);
    }
    for (const h of [el, sheet]) {
      h.addEventListener('pointerdown', down);
      // (a button reached with the keyboard: its click comes without a pointer)
      h.addEventListener('click', (e) => { const a = e.target.closest('[data-tn-act]'), q = e.target.closest('[data-tn]'); if (a && q && e.detail === 0) act(q.dataset.tn, a.dataset.tnAct, Date.now()); });
      h.addEventListener('contextmenu', (e) => { if (!e.target.closest('a')) e.preventDefault(); });
      h.addEventListener('dblclick', (e) => e.preventDefault());
    }
    el.addEventListener('wheel', (e) => { if (o.wheel) o.wheel(e); }, { passive: false });
    waiting.push(render);
    return {
      el, sheet, render, place, setOpen, isOpen,
      /** A phone: how far down from the top of the host the notes reach — the row of chips and, where the host is
       *  high enough to show the diagram under it (`room` pixels at least, of the `height` of the host), the note
       *  that is read. 0 when there is no row of chips. */
      topClear(height, room) {
        const d = sheet.hidden ? null : sheet.querySelector('.tn-dock'), c = d && sheet.querySelector('.tn.open');
        if (!d || !sheet.offsetWidth) return 0;   // (none, or put away by the app for want of room)
        const dock = sheet.offsetTop + d.offsetHeight + 6, all = c ? sheet.offsetTop + c.offsetTop + c.offsetHeight + 8 : dock;
        return c && height - all >= room ? all : dock;
      },
      /** The box of a note as drawn, in the units of the diagram: [x0, y0, x1, y1] (its icon and title when folded).
       *  Nothing on a phone, where the notes are not on the diagram. */
      box(id) {
        const q = nodes.get(id), n = byId(id);
        if (!q || !n) return null;
        const s = q.min ? iconScale() : 1, w = (q.el.offsetWidth || 40) * s, h = ((q.el.offsetHeight || 40) + (q.min ? 20 : 0)) * s;
        // (the title of an icon is centred under it, and may be wider than it)
        const lab = q.min ? q.el.querySelector('.tn-lab') : null, over = lab ? Math.max(0, (lab.offsetWidth * s - w) / 2) : 0;
        return [n.x - over / o.unit, n.y, n.x + (w + over) / o.unit, n.y + h / o.unit];
      },
      busy: () => !!g,
    };
  }

  // ---------------------------------------------------------------------------------------------------
  // The editor (a form: the app puts it in its panel)
  // ---------------------------------------------------------------------------------------------------
  /** o: { lang: language of the interface, extra: HTML put under the form (buttons of the app) } */
  function editorHTML(n, o) {
    const L = o.lang, E = TN.edLang || L, id = esc(n.id);
    const tabs = LANGS.map((l) => '<button type="button" class="' + (l === E ? 'on' : '') + (hasLang(n, l) ? ' has' : '') + '" data-tn-lang="' + l + '" title="' + esc(tr('lang_tip', L)) + '" aria-pressed="' + (l === E) + '">' + l.toUpperCase() + '</button>').join('');
    const tool = (k, label, cls) => '<button type="button" data-tn-tool="' + k + '" title="' + esc(tr('t_' + k, L)) + '" aria-label="' + esc(tr('t_' + k, L)) + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + label + '</button>';
    const tools = tool('b', '<b>' + esc(tr('l_b', L)) + '</b>') + tool('i', '<i>I</i>') + tool('h', 'H') + tool('ul', '•—') + tool('ol', '1.') + tool('eq', '∑ ' + esc(tr('w_eq', L)), 'w') + tool('link', '🔗');
    return '<div class="tn-ed" data-tn-ed="' + id + '">'
      + '<div class="tn-edh">' + ICON.doc + '<h3>' + esc(tr('block', L)) + '</h3><span class="tn-langs" role="group">' + tabs + '</span></div>'
      + '<label class="tn-fl">' + esc(tr('f_title', L)) + '</label>'
      + '<input class="tn-in" type="text" data-k="tn-title-' + E + '" data-tn-f="title" maxlength="' + MAXTITLE + '" value="' + esc(own(n.title, E)) + '" placeholder="' + esc(pick(n.title, E)) + '" autocomplete="off">'
      + '<label class="tn-fl">' + esc(tr('f_text', L)) + '</label>'
      + '<div class="tn-tools" role="toolbar">' + tools + '</div>'
      + '<textarea class="tn-in tn-src" data-k="tn-text-' + E + '" data-tn-f="text" rows="11" maxlength="' + MAXTEXT + '" spellcheck="true" lang="' + E + '" placeholder="' + esc(pick(n.text, E)) + '">' + esc(own(n.text, E)) + '</textarea>'
      + '<p class="tn-hint">' + esc(tr('hint_md', L)) + '</p>'
      + '<label class="tn-chk"><input type="checkbox" data-k="tn-open" data-tn-f="open"' + (n.open !== false ? ' checked' : '') + '> <span>' + esc(tr('open_at_load', L)) + '</span></label>'
      + '<p class="tn-hint">' + esc(tr('hint_open', L)) + '</p><p class="tn-hint">' + esc(tr('hint_drag', L)) + '</p>'
      + (o.extra || '') + '</div>';
  }
  /** A button of the tool bar, applied to what is selected in the text: { v: the new text, a, b: the new selection }. */
  function applyTool(kind, v, a, b, lang) {
    const sel = v.slice(a, b), wrap = (l, r, ph) => { const s = sel || ph; return { v: v.slice(0, a) + l + s + r + v.slice(b), a: a + l.length, b: a + l.length + s.length }; };
    if (kind === 'b') return wrap('**', '**', tr('ph_text', lang));
    if (kind === 'i') return wrap('*', '*', tr('ph_text', lang));
    if (kind === 'link') { const s = sel || tr('ph_link', lang), u = 'https://'; return { v: v.slice(0, a) + '[' + s + '](' + u + ')' + v.slice(b), a: a + s.length + 3, b: a + s.length + 3 + u.length }; }
    if (kind === 'eq') {
      if (sel) return wrap('$', '$', '');
      const before = v.slice(0, a), ph = 'y = \\frac{a}{b}', alone = /(^|\n)[ \t]*$/.test(before) && /^[ \t]*(\n|$)/.test(v.slice(b));
      return alone ? { v: before + '$$ ' + ph + ' $$' + v.slice(b), a: a + 3, b: a + 3 + ph.length } : { v: before + '$' + ph + '$' + v.slice(b), a: a + 1, b: a + 1 + ph.length };
    }
    // what follows works on whole lines
    const s0 = v.lastIndexOf('\n', a - 1) + 1, e1 = v.indexOf('\n', Math.max(a, b - (b > a && v[b - 1] === '\n' ? 1 : 0))), s1 = e1 < 0 ? v.length : e1;
    const lines = v.slice(s0, s1).split('\n'), bare = (l) => l.replace(/^\s*(#{1,3}\s+|[-*•]\s+|\d{1,3}[.)]\s+)/, '');
    let out;
    if (kind === 'h') out = lines.map((l) => (/^#{1,3}\s/.test(l) ? bare(l) : '## ' + bare(l)));
    else if (kind === 'ul') out = lines.every((l) => /^\s*[-*•]\s/.test(l)) ? lines.map(bare) : lines.map((l) => '- ' + bare(l));
    else out = lines.every((l) => /^\s*\d{1,3}[.)]\s/.test(l)) ? lines.map(bare) : lines.map((l, i) => (i + 1) + '. ' + bare(l));
    const txt = out.join('\n');
    return { v: v.slice(0, s0) + txt + v.slice(s1), a: s0 + txt.length, b: s0 + txt.length };
  }
  /** An event of the form (click, input, change). cx: { note(): the note edited, lang(), edit(label, fn(note), key),
   *  rerender() }. Returns true when the event was for the form. */
  function editorEvent(e, cx) {
    const tgt = e.target, ed = tgt.closest && tgt.closest('.tn-ed');
    if (!ed) return false;
    const n = cx.note();
    if (!n || n.id !== ed.dataset.tnEd) return false;
    const L = cx.lang(), E = TN.edLang || L;
    if (e.type === 'click') {
      let q;
      if ((q = tgt.closest('[data-tn-lang]'))) { TN.edLang = q.dataset.tnLang; cx.rerender(); return true; }
      if ((q = tgt.closest('[data-tn-tool]'))) {
        const ta = ed.querySelector('textarea[data-tn-f="text"]');
        const r = applyTool(q.dataset.tnTool, ta.value, ta.selectionStart == null ? ta.value.length : ta.selectionStart, ta.selectionEnd == null ? ta.value.length : ta.selectionEnd, E);
        ta.value = r.v.slice(0, MAXTEXT);
        ta.focus({ preventScroll: true });
        try { ta.setSelectionRange(r.a, r.b); } catch (err) { /* not shown */ }
        cx.edit(tr('act_edit', L), (x) => { x.text = put(x.text, E, ta.value); }, 'tn-text-' + n.id);
        return true;
      }
      return false;
    }
    const f = tgt.dataset && tgt.dataset.tnF;
    if (!f) return false;
    if (e.type === 'input' && (f === 'title' || f === 'text')) {
      const v = tgt.value;
      cx.edit(tr('act_edit', L), (x) => { x[f] = put(x[f], E, v); }, 'tn-' + f + '-' + n.id);
      return true;
    }
    if (e.type === 'change' && f === 'open') {
      const on = tgt.checked;
      cx.edit(tr('act_open', L), (x) => { if (on) delete x.open; else x.open = false; });
      return true;
    }
    return false;
  }

  /** Where a new note goes: the free place of the area in view nearest to its top middle — clear of what is
   *  drawn there (boxes [x0, y0, x1, y1]) when there is such a place, else where it covers the least.
   *  area [x0, y0, x1, y1] and the size w, h are in diagram units; the answer is the top left corner. */
  function spot(area, w, h, boxes) {
    const x0 = area[0], y0 = area[1], x1 = Math.max(x0, area[2] - w), y1 = Math.max(y0, area[3] - h), NX = 12, NY = 8;
    const px = (x0 + x1) / 2, py = y0;
    let best = null;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const x = x0 + (x1 - x0) * i / NX, y = y0 + (y1 - y0) * j / NY;
      let cover = 0;
      for (const b of boxes) cover += Math.max(0, Math.min(x + w, b[2]) - Math.max(x, b[0])) * Math.max(0, Math.min(y + h, b[3]) - Math.max(y, b[1]));
      const far = Math.abs(x - px) + 1.5 * Math.abs(y - py);
      if (!best || cover < best.cover - 1e-9 || (Math.abs(cover - best.cover) <= 1e-9 && far < best.far)) best = { x, y, cover, far };
    }
    return { x: best.x, y: best.y };
  }

  Object.assign(TN, { spot, LANGS, W0, WMIN, WMAX, ICON, STR, tr, pick, own, put, clean, cleanList, make, md, mdInline, cardHTML, layer, editorHTML, editorEvent, applyTool, edLang: null, katex: null, esc });
  root.TextNote = TN;
  if (typeof module !== 'undefined' && module.exports) module.exports = TN;
})(typeof window !== 'undefined' ? window : globalThis);
