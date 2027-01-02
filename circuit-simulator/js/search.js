/* Looking for a component by its name (asked by Franco, 27/12/2026, after the same thing in Bloquitos).
 *
 * Two doors, one box:
 *   - the magnifier of the palette, after its tools: a field, and under it the components that answer. On a phone
 *     the box sits at the top of the circuit, where the keyboard does not cover it (the palette is at the bottom
 *     of the screen: results shown in it would be typed blind);
 *   - the keyboard: « / » — or Ctrl + F — opens the same box under the pointer; Enter takes the first component.
 * A component found behaves as its cell of the palette (the same binding: js/editor.js, bindPaletteButton): a
 * click takes it — the next click on the grid puts it down — and it can be dragged out of the box onto the
 * circuit. A tool of the palette (wire, eraser, Thévenin A–B, Text) is found too.
 *
 * A component answers by its name and by its short name of the palette in the three languages (whatever the
 * language of the page: one types « bobine » or « capacitor » without thinking), by the other names it is known
 * by (ALIAS: « coil », « self », « pila », « tierra », « ampli op », « bascule »…) and by the kind of its sheet.
 * Accents and capitals do not count. Every word typed must be found.
 *
 * Each kind of sheet (analog, digital, AC power) has its own components: the box looks among those of the sheet
 * open. What is found only on another kind of sheet is said — « On a digital sheet: NAND gate » — with a button
 * that goes there, as the selector of the palette does; the sheet is never changed behind the user's back.
 *
 * The index is pure (Node: tests/search.test.js); only init() and what follows it touch the page. */
(function (root) {
  'use strict';
  const DCS = root.DCS = root.DCS || {};
  const search = {};
  const LANGS = ['en', 'fr', 'es'], KINDS = ['analog', 'digital', 'power'], KIND_KEY = { analog: 'kind_a', digital: 'kind_d', power: 'kind_p' };
  const norm = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
  /** The words of a name: « Op-amp (ideal) » is op-amp, op, amp, ideal. */
  const SEP = /[\s/·,;:()«»"=]+/;
  const words = (s) => { const out = []; for (const w of norm(s).split(SEP).filter(Boolean)) { out.push(w); if (w.includes('-')) for (const p of w.split('-')) if (p) out.push(p); } return out; };

  /** The other names of a component: what somebody who does not know its name here would type. Keys: the key of
   *  its cell of the palette (js/ui.js, js/dui.js, js/pui.js), « tool:… » for a tool of the palette. A single
   *  letter is the key of the keyboard that puts the component down (js/editor.js): it comes first for it. */
  const ALIAS = {
    resistor: 'r res resistance resistencia resistor ohm ohms ohmio ohmios ω charge carga load',
    capacitor: 'c cap capacitor capacitance capacite capacidad condensateur condensador condo farad faradio',
    inductor: 'l coil choke bobine bobina inductance inductancia inductor self solenoid solenoide henry henrio',
    pot: 'pot potentiometer potentiometre potenciometro rheostat reostato variable trimmer divider diviseur divisor curseur cursor wiper',
    vsource: 'v battery batterie bateria pile pila cell generateur generador generator dc ac sine sinus seno square carre cuadrada supply alimentation alimentacion fem emf tension voltage voltaje',
    isource: 'i current courant corriente generateur generador generator dc ac',
    ground: 'g gnd ground earth terre tierra masse masa reference referencia 0v zero',
    ammeter: 'amperemetre amperimetro ammeter ampere amperio amp courant corriente current meter mesure medida medidor',
    voltmeter: 'voltmetre voltimetro voltmeter volt voltio tension voltage voltaje meter mesure medida medidor',
    switch: 's switch interrupteur interruptor llave contact contacto spst on off',
    spdt: 'spdt inverseur conmutador changeover va-et-vient selector selecteur llave two-way commutateur',
    button: 'button bouton boton poussoir pulsador push momentary',
    depv: 'dependent controlled commandee dependiente controlada vcvs ccvs e h gain ganancia amplifier amplificateur amplificador',
    depi: 'dependent controlled commandee dependiente controlada vccs cccs g f gain ganancia',
    isense: 'ix sensor capteur sense control commande courant corriente current',
    vsense: 'vx sensor capteur sense control commande tension voltage voltaje',
    diode: 'd diode diodo rectifier redresseur rectificador 1n4148 1n4007 pn',
    zener: 'z zener diode diodo regulateur regulador regulator reference referencia',
    schottky: 'schottky diode diodo 1n5819',
    led: 'led del diode diodo light lumiere luz voyant indicador indicator',
    lamp: 'lamp lampe lampara bulb ampoule bombilla foco bombita light lumiere luz incandescent incandescente',
    rgbled: 'rgb rvb led del color couleur',
    opamp: 'a aop ao aoi opamp op-amp ampli amplifier amplificateur amplificador operational operationnel operacional 741 comparator comparateur comparador',
    npn: 't npn bjt transistor bipolar bipolaire 2n2222 bc547',
    pnp: 'pnp bjt transistor bipolar bipolaire 2n2907 bc557',
    nmos: 'm nmos mosfet mos fet transistor n-channel canal 2n7000 irf',
    pmos: 'pmos mosfet mos fet transistor p-channel canal',
    din: 'input entree entrada switch interrupteur llave interruptor bit 0 1 in',
    dnum: 'input entree entrada number nombre numero bus bits value valeur valor',
    dbtn: 'button bouton boton poussoir pulsador push',
    dclk: 'clock horloge reloj clk oscillator oscillateur oscilador square carre cuadrada',
    dconst: 'constant constante const 0 1 value valeur valor vcc gnd high low haut bas alto bajo',
    dout: 'output sortie salida led probe sonde sonda out',
    ddisp: 'display afficheur visualizador number nombre numero 7-segment segments segmentos hex',
    dnot: 'not non no inverter inverseur inversor gate porte compuerta puerta 7404',
    dand: 'and et y gate porte compuerta puerta 7408',
    dor: 'or ou o gate porte compuerta puerta 7432',
    dnand: 'nand non-et gate porte compuerta puerta 7400',
    dnor: 'nor non-ou gate porte compuerta puerta 7402',
    dxor: 'xor exclusive exclusif exclusiva gate porte compuerta puerta 7486 parity parite paridad',
    dsplit: 'splitter separateur divisor bus join merge reunir juntar bits tap',
    dmux: 'mux multiplexer multiplexeur multiplexor selector selecteur',
    dadd: 'adder additionneur sumador add sum suma somme addition carry retenue acarreo arithmetic',
    dneg: 'negate negative negatif negativo complement complemento two 2 minus moins menos',
    dlatch: 'latch verrou d memory memoire memoria enable',
    dff: 'flip-flop flipflop ff bascule biestable d edge front flanco memory memoire memoria 7474',
    dreg: 'register registre registro memory memoire memoria',
    dcnt: 'counter compteur contador count load',
    drom: 'rom memory memoire memoria table tabla lookup',
    acv: 'ac alternating alternative alterna source fuente mains secteur red grid monophase monofasica single-phase 230v sinus seno sine generator generateur generador',
    src3: 'three-phase triphase trifasica 3 phases fases source fuente red secteur grid 400v',
    load3: 'three-phase triphase trifasica load charge carga star etoile estrella delta triangle triangulo',
    plate1: 'plate plaque placa nameplate load charge carga recepteur receptor rated nominal power puissance potencia',
    bank3: 'capacitor condensateur condensador bank batterie bateria compensation compensacion reactive reactive reactiva power factor cos phi',
    motor: 'motor moteur asynchronous asynchrone asincrono asincronico induction induccion machine maquina',
    nlload: 'non-linear nonlinear non lineaire lineal load charge carga harmonics harmoniques armonicos rectifier redresseur rectificador deformante thd',
    analyzer: 'analyser analyzer analyseur analizador wattmeter wattmetre vatimetro power puissance potencia qualistar meter mesure medidor',
    clamp: 'clamp pince pinza current courant corriente amperemetrique amperimetrica',
    'tool:select': 'select selection seleccionar pointer puntero pointeur move mover deplacer arrow fleche flecha',
    'tool:wire': 'w wire fil cable cables conductor conducteur connect conectar connecter relier unir link',
    'tool:erase': 'erase eraser gomme borrar goma delete supprimer eliminar effacer remove',
    'tool:port': 'thevenin norton equivalent equivalente a-b terminals bornes bornas req wattmeter wattmetre vatimetro',
    'tool:text': 'text texte texto note nota comment commentaire comentario label etiquette etiqueta equation ecuacion latex title titre titulo',
  };

  /** What can be found: every cell of the three palettes, then the tools of the palette, each with the kinds of
   *  sheet it is offered on and its place in their palettes. `pal`: { analog, digital, power: the lists of the
   *  palettes, order: the order of the AC power palette }, `sheetOK`: DCS.comp.sheetOK. */
  search.entries = (pal, sheetOK) => {
    const out = [], ord = pal.order || [];
    for (const it of pal.analog || []) out.push({ key: it.key, type: it.type, props: it.props || null, sheets: ['analog'].concat(!it.props && sheetOK(it.type, 'power') ? ['power'] : []), pos: {} });
    for (const it of pal.digital || []) out.push({ key: it.key, type: it.type, props: it.props || null, sheets: ['digital'], pos: {} });
    for (const it of pal.power || []) out.push({ key: it.key, type: it.type, props: it.props || null, sheets: ['power'], pos: {} });
    // (the tools come after the components: they are in sight in the palette, one looks for them less)
    for (const tool of ['select', 'wire', 'erase', 'port', 'text']) out.push({ key: 'tool:' + tool, tool, sheets: tool === 'port' ? ['analog', 'power'] : KINDS.slice(), pos: {} });
    out.forEach((e, k) => { for (const s of e.sheets) e.pos[s] = 1000 + k; });
    // (the AC power palette has its own order: the source, then the loads)
    for (const e of out) if (!e.tool && e.sheets.includes('power')) { const k = ord.indexOf(e.key); if (k >= 0) e.pos.power = k; }
    return out;
  };
  /** The name of an entry in a language, as the tips of the palette give it; `kind`: the kind of the sheet (the
   *  A–B tool is the wattmeter on an AC power sheet). Names may carry HTML (i<sub>x</sub>). */
  search.label = (T, e, lang, kind) => { const D = T[lang] || T.en, k = e.tool ? 'tool_' + e.tool + (e.tool === 'port' && kind === 'power' ? '_p' : '') : 'c_' + e.key; return D[k] != null ? D[k] : T.en[k] != null ? T.en[k] : e.key; };
  /** … and its short name, the one written under its cell ('' for a tool) */
  search.short = (T, e, lang) => { if (e.tool) return ''; const D = T[lang] || T.en, k = 'cs_' + e.key; return D[k] != null ? D[k] : T.en[k] || ''; };

  /** The index of a set of entries for a kind of sheet: for each, its names in the three languages. */
  function build(T, entries, kind) {
    return entries.map((e) => ({
      e,
      names: LANGS.map((l) => [norm(search.label(T, e, l, e.sheets.includes(kind) ? kind : e.sheets[0])), norm(search.short(T, e, l))].filter(Boolean)),
      // (the name of a kind of sheet finds what lives there: « digital » typed on an analog sheet is the digital
      // components, and not the resistor because an AC power sheet has it too)
      kinds: [].concat(...(e.sheets.includes(kind) ? [kind] : e.sheets).map((s) => LANGS.map((l) => norm((T[l] || T.en)[KIND_KEY[s]])))),
      alias: norm(ALIAS[e.key] || '').split(' ').filter(Boolean),
    }));
  }
  /** How well a word typed answers an entry: 0 = not at all. The name in the language of the page counts most;
   *  a single letter that is one of its other names — the letters of the keyboard: R, C, L, V, I, D… — puts it
   *  before everything that merely begins with that letter (« v »: the voltage source, then the voltmeter). A
   *  piece in the middle of a name counts from four letters (« meter » finds the ammeter; « and » does not find
   *  « commandée »). */
  function score(ix, w, li) {
    let s = 0, also = 0;
    ix.names.forEach((ns, k) => {
      const mine = k === li ? 20 : 0;
      for (const n of ns) {
        if (n === w) s = Math.max(s, 100 + mine);
        else if (n.startsWith(w)) s = Math.max(s, 80 + mine);
        else if (words(n).some((x) => x.startsWith(w))) s = Math.max(s, 60 + mine);
        else if (w.length >= 4 && n.includes(w)) s = Math.max(s, 30 + mine);
      }
    });
    for (const a of ix.alias) { if (a === w) { also = s && w.length === 1 ? 30 : 0; s = Math.max(s, 85); } else if (w.length >= 2 && a.startsWith(w)) s = Math.max(s, 45); }
    if (w.length >= 3 && ix.kinds.some((f) => f.startsWith(w))) s = Math.max(s, 25);
    return s + also;
  }
  /** The small words that are typed without thinking (« fuente de tensión », « puerta and »… « the »): one that an
   *  entry does not have never keeps it out. */
  const SMALL = new Set(['de', 'del', 'du', 'des', 'la', 'le', 'les', 'el', 'los', 'las', 'the', 'of', 'un', 'une', 'una']);
  /** The entries that answer a text on a kind of sheet:
   *    { here: those of that kind, the best first (the order of the palette between equals),
   *      there: { kind: [entries] } — those of the other kinds, that this kind does not have: given only when
   *             nothing answers here, or when what answers elsewhere answers better }.
   *  No text: every entry of the kind, in the order of the palette, and nothing elsewhere. */
  search.find = (ctx, q, lang, kind) => {
    kind = KINDS.includes(kind) ? kind : 'analog';
    const ents = ctx.entries, byPos = (k) => (a, b) => a.pos[k] - b.pos[k];
    let ws = norm(q).split(SEP).filter(Boolean);               // (« Push button (1 while it is held) »: the signs are not looked for)
    const li = Math.max(0, LANGS.indexOf(lang)), alnum = ws.filter((w) => /[a-z0-9]/.test(w));
    if (alnum.length && ws.length > 1) ws = alnum;               // (« 3 ~ »: a sign between words is not looked for)
    if (!ws.length) return { here: ents.filter((e) => e.sheets.includes(kind)).sort(byPos(kind)), there: {} };
    const ix = ctx.index[kind] || (ctx.index[kind] = build(ctx.T, ents, kind));
    const here = [], there = {};
    let bestHere = 0, bestThere = 0;
    for (const x of ix) {
      let tot = 0, ok = true;
      for (const w of ws) { const s = score(x, w, li); if (!s && !(ws.length > 1 && SMALL.has(w))) { ok = false; break; } tot += s; }
      if (!tot) ok = false;
      if (!ok) continue;
      if (x.e.sheets.includes(kind)) { here.push([tot, x.e]); bestHere = Math.max(bestHere, tot); }
      else { const k = x.e.sheets[0]; (there[k] = there[k] || []).push([tot, x.e]); bestThere = Math.max(bestThere, tot); }
    }
    const out = { here: here.sort((a, b) => b[0] - a[0] || a[1].pos[kind] - b[1].pos[kind]).map((x) => x[1]), there: {} };
    if (!here.length || bestThere > bestHere) for (const k of KINDS) if (there[k]) out.there[k] = there[k].sort((a, b) => b[0] - a[0] || a[1].pos[k] - b[1].pos[k]).map((x) => x[1]);
    return out;
  };
  /** What a search needs: the texts of the app, the palettes, the rule of the sheets. */
  search.context = (T, pal, sheetOK) => ({ T, entries: search.entries(pal, sheetOK), index: {} });
  search.ALIAS = ALIAS; search.norm = norm; search.KINDS = KINDS; search.LANGS = LANGS;

  // ---------------------------------------------------------------------------------------------------
  // The box: a field, the components that answer it in a list — under the pointer, over the palette, or at the
  // top of the circuit on a phone
  // ---------------------------------------------------------------------------------------------------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LENS = '<svg class="q-lens" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>';
  let CTX = null, Q = null, last = null;                          // Q: the box open; last: where the pointer was over the circuit
  const app = () => DCS.app;
  search.isOpen = () => !!Q;
  /** The context of the page (made at the first search: the palettes are known once the page is built) */
  search.ctx = () => CTX || (CTX = search.context(DCS.i18n.T, { analog: DCS.UI.PALETTE, digital: DCS.digiUI ? DCS.digiUI.PALETTE : [], power: DCS.powerUI ? DCS.powerUI.PALETTE : [], order: DCS.powerUI ? DCS.powerUI.ORDER : [] }, DCS.comp.sheetOK));
  /** What the box shows for a text: the entries of this sheet, and what is only on another kind of sheet */
  search.look = (q) => search.find(search.ctx(), q, DCS.i18n.getLang(), app().kind());

  function row(e, i, on, kind, lang) {
    const T = DCS.i18n.T, name = search.label(T, e, lang, kind), sh = search.short(T, e, lang);
    const pic = e.tool ? `<span class="q-ic q-tool">${(document.querySelector('#palTools [data-tool=' + e.tool + '] svg') || { outerHTML: '' }).outerHTML}</span>` : '<span class="q-ic"><canvas></canvas></span>';
    // a name that is a sentence (« D flip-flop (takes D on the rising edge of CLK) »): the short name of the palette
    // is the name, the sentence is written under it; otherwise the short name follows the name when it says
    // something more and there is room for it (« L », « NMOS »)
    const len = (h) => String(h).replace(/<[^>]+>/g, '').length, long = !!sh && (/:/.test(name) || (len(name) > 28 && /\(/.test(name)));
    const text = long ? `<b>${sh}</b><em>${name}</em>` : `<b>${name}</b>${sh && !norm(name).includes(norm(sh)) && len(name) + len(sh) <= 26 ? `<i>${sh}</i>` : ''}`;
    return i == null
      ? `<div class="q-it q-far${long ? ' q-two' : ''}">${pic}${text}</div>`
      : `<button type="button" class="q-it${long ? ' q-two' : ''}${on ? ' on' : ''}" data-q="${i}">${pic}${text}</button>`;
  }
  function fill() {
    const A = app(), inp = Q.el.querySelector('input'), kind = A.kind(), lang = DCS.i18n.getLang(), t = A.t;
    const r = search.look(inp.value);
    Q.list = r.here;
    Q.sel = Math.max(0, Math.min(Q.sel, Q.list.length - 1));
    const far = KINDS.filter((k) => r.there[k]);
    let html = Q.list.map((e, i) => row(e, i, i === Q.sel, kind, lang)).join('');
    if (!Q.list.length && !far.length) html = `<p class="q-none">${t('find_none', { q: esc(inp.value.trim()) })}</p>`;
    // what is only on another kind of sheet: said, with the way there — never put on this sheet
    for (const k of far) html += `<div class="q-there" data-there="${k}"><p><span>${t('find_there_' + k)}</span><button type="button" class="q-go" data-go="${k}">${t('find_go')}</button></p>${r.there[k].slice(0, 4).map((e) => row(e, null, false, k, lang)).join('')}</div>`;
    const list = Q.el.querySelector('.q-list');
    list.innerHTML = html;
    // the pictures: the symbols as the palette draws them; the binding of a cell of the palette (click, drag)
    const col = DCS.render.colors().fg, C = DCS.comp;
    const draw = (node, e) => { const cv = node.querySelector('canvas'); if (cv) DCS.render.drawIcon(cv, e.type, Object.assign(C.defaults(e.type), e.props || {}), A.settings.style, col); };
    list.querySelectorAll('[data-q]').forEach((b) => { const e = Q.list[+b.dataset.q]; draw(b, e); if (!e.tool) bind(b, e); });
    far.forEach((k) => { const box = list.querySelector(`[data-there="${k}"]`); [...box.querySelectorAll('.q-far')].forEach((n, i) => draw(n, r.there[k][i])); });
    const on = list.querySelector('.q-it.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
  }
  /** A component of the list is a cell of the palette: a click takes it, a drag carries it onto the circuit —
   *  the box gets out of the way while it is carried (hidden, not removed: it holds the pointer) and goes then. */
  function bind(b, e) {
    const A = app();
    A.editor.bindPaletteButton(b, e.type, e.props);
    let at = null;
    b.addEventListener('pointerdown', (ev) => { at = [ev.clientX, ev.clientY]; });
    b.addEventListener('pointermove', (ev) => { if (at && Q && Math.hypot(ev.clientX - at[0], ev.clientY - at[1]) >= 10 && A.tool === 'place' && A.place && A.place.type === e.type) Q.el.classList.add('carried'); });
    const end = () => { const was = at && Q && Q.el.classList.contains('carried'); at = null; if (was) search.close(); };
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
  }
  /** Takes an entry: a component is ready to be put down (its ghost under the pointer, when the box was opened
   *  there), a tool is the tool of the palette. */
  search.take = (e, at) => {
    const A = app();
    if (e.tool === 'text') { A.setTool('select'); DCS.notes.add(); return; }
    if (e.tool) { A.setTool(e.tool); return; }
    A.setTool('place', { type: e.type, props: e.props });
    if (at && A.editor) { const r = A.editor.cv.getBoundingClientRect(); if (at.x >= r.left && at.x <= r.right && at.y >= r.top && at.y <= r.bottom) { A.editor.placeGhost(A.editor.world({ clientX: at.x, clientY: at.y })); A.requestRender(); } }
  };
  search.close = () => {
    if (!Q) return;
    document.removeEventListener('pointerdown', Q.out, true);
    if (root.visualViewport) root.visualViewport.removeEventListener('resize', Q.fit);
    root.removeEventListener('resize', Q.fit);
    Q.el.remove(); Q = null;
    const b = document.getElementById('palFind'); if (b) b.classList.remove('active');
  };
  /** Where the box goes. `o`: { x, y } — a place of the window (the pointer) — or { from: the magnifier }. */
  function place(o) {
    const el = Q.el, st = document.getElementById('stage').getBoundingClientRect(), pal = document.getElementById('palette'), pr = pal.getBoundingClientRect();
    const vv = root.visualViewport, vh = vv ? vv.height : root.innerHeight, vw = root.innerWidth;
    const small = root.matchMedia('(max-width: 899px), (max-height: 520px)').matches, strip = getComputedStyle(pal).flexDirection === 'row';
    el.classList.remove('up');
    el.style.left = el.style.top = el.style.bottom = '';
    const W = el.offsetWidth;
    let top;
    if (o && o.x != null && !small) {                             // under the pointer
      el.style.left = Math.max(8, Math.min(o.x - 18, vw - W - 8)) + 'px';
      top = Math.max(8, Math.min(o.y - 20, vh - 338));
      el.style.top = top + 'px';
    } else if (!small && strip && pr.top > vh / 2) {               // over the palette, the field against it: the list grows upwards
      const fr = (o && o.from ? o.from : pal).getBoundingClientRect();
      el.classList.add('up');
      el.style.left = Math.max(8, Math.min(fr.left, vw - W - 8)) + 'px';
      el.style.bottom = Math.max(8, root.innerHeight - pr.top + 6) + 'px';
      el.querySelector('.q-list').style.maxHeight = Math.max(120, Math.min(300, pr.top - 90)) + 'px';
      return;
    } else {                                                      // a phone: at the top of the circuit, clear of the keyboard
      el.style.left = Math.max(8, Math.min(st.left + 8, vw - W - 8)) + 'px';
      top = Math.max(8, st.top + 8);
      el.style.top = top + 'px';
    }
    el.querySelector('.q-list').style.maxHeight = Math.max(96, Math.min(300, vh - top - 64)) + 'px';
  }
  search.open = (o) => {
    const A = app();
    search.close();
    if (A.quizHidden && A.quizHidden()) return;                   // (a question of a quiz: the circuit is not to be changed)
    const el = document.createElement('div');
    el.className = 'quick'; el.id = 'quick';
    el.innerHTML = `<div class="q-top">${LENS}<input type="search" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${esc(A.tp('find_ph'))}" aria-label="${esc(A.tp('find_ph'))}"><button type="button" class="q-x" aria-label="${esc(A.tp('find_close'))}">${DCS.X}</button></div><div class="q-list"></div>`;
    document.body.appendChild(el);
    Q = { el, list: [], sel: 0, at: o && o.x != null ? { x: o.x, y: o.y } : null, o, out: (ev) => { if (!el.contains(ev.target) && !(ev.target.closest && ev.target.closest('#palFind'))) search.close(); }, fit: () => { if (Q) place(Q.o); } };
    const inp = el.querySelector('input');
    const choose = (i) => { const e = Q && Q.list[i], at = Q && Q.at; if (!e) return; search.close(); search.take(e, at); };
    inp.addEventListener('input', () => { Q.sel = 0; fill(); });
    inp.addEventListener('keydown', (ev) => {
      ev.stopPropagation();                                       // (the keys of the editor — R, Delete… — are not for a field)
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (Q.list.length) { Q.sel = (Q.sel + (ev.key === 'ArrowUp' ? Q.list.length - 1 : 1)) % Q.list.length; fill(); } }
      else if (ev.key === 'Enter') { ev.preventDefault(); choose(Q.sel); }
      else if (ev.key === 'Escape') { ev.preventDefault(); search.close(); }
    });
    el.addEventListener('click', (ev) => {
      if (!Q) return;                                             // (the end of a drag out of the box: it is closed already)
      if (ev.target.closest('.q-x')) { search.close(); return; }
      const go = ev.target.closest('[data-go]');
      // (the other kind of sheet: opened as the selector of the palette opens it, the search kept)
      if (go) { const v = inp.value; A.setKind(go.dataset.go); if (Q) { Q.sel = 0; fill(); inp.value = v; inp.focus(); } return; }
      // (a click always takes what it is on: the binding of a cell alone would put back, at a second click, the
      // component that is already in the hand)
      const it = ev.target.closest('[data-q]');
      if (it) choose(+it.dataset.q);
    });
    document.addEventListener('pointerdown', Q.out, true);
    if (root.visualViewport) root.visualViewport.addEventListener('resize', Q.fit);
    root.addEventListener('resize', Q.fit);
    fill();
    place(o);
    const b = document.getElementById('palFind'); if (b && o && o.from) b.classList.add('active');
    inp.focus();
  };
  /** The magnifier of the palette: opens the box, or closes it */
  search.toggle = (btn) => { if (Q) search.close(); else search.open({ from: btn }); };

  /** The keyboard: « / » and Ctrl + F — not while something is typed, a window is open or a quiz hides the rest */
  search.init = () => {
    const A = app(), stage = document.getElementById('stage');
    stage.addEventListener('pointermove', (e) => { last = { x: e.clientX, y: e.clientY }; }, { passive: true });
    stage.addEventListener('pointerleave', () => { last = null; });
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey, k = e.key;
      if (!((k === '/' && !mod && !e.altKey) || (mod && !e.shiftKey && !e.altKey && (k === 'f' || k === 'F')))) return;
      const tg = e.target, tag = (tg && tg.tagName) || '';
      if (Q) { if (mod) e.preventDefault(); return; }
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (tg && tg.isContentEditable)) return;
      if (A.modalOpen() || (A.quizHidden && A.quizHidden()) || document.querySelector('.tour-back.open, .kpad:not([hidden]), .qrfull')) return;
      e.preventDefault(); e.stopPropagation();
      const r = stage.getBoundingClientRect();
      search.open(last || { x: r.left + Math.min(240, r.width / 2), y: r.top + Math.min(160, r.height / 3) });
    }, true);
  };

  DCS.search = search;
  if (typeof module !== 'undefined' && module.exports) module.exports = search;
  else if (typeof document !== 'undefined' && DCS.app) search.init();
})(typeof window !== 'undefined' ? window : globalThis);
