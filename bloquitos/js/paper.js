/* Bloquitos — the report as a piece of work to hand in (asked by Franco, 29/12/2026).
 *
 * « Report (PDF) » first opens a window with three boxes to tick, all empty at first — with none of them the
 * report is the plain one:
 *   - title and names, written in the box at the top of the first page;
 *   - answers and notes, a text of its own printed after the curves, written in the editor below;
 *   - several diagrams, chosen among the tabs that are open, in one file.
 *
 * The editor is a sheet with the letters of the report: titles, subtitles, text, lists, boxes with a background
 * colour, and equations — in the line or centred. An equation is built with buttons that leave boxes to fill
 * (js/vendor/mathlive, loaded when the editor opens), or typed in LaTeX; `$…$` and `$$…$$` typed in the text
 * become equations too.
 *
 * What is written lives in the diagram (model.paper): it is kept by the browser with the tabs and goes in the
 * .json file, but never in a link nor in a QR code (app.shareLink, app.shorten), so that names do not travel
 * with a diagram that is passed on. The text is stored as a small, checked HTML (P.sane): a file made by somebody
 * else can only bring titles, paragraphs, lists, boxes and equations. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {}, P = BQ.paper = {};
  const t = (...a) => BQ.t(...a), app = () => BQ.app;
  const $ = (s, e) => (e || document).querySelector(s), $$ = (s, e) => [...(e || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COLORS = ['az', 've', 'am', 'ro', 'gr', 'bl'];

  // ---------------------------------------------------------------------------------------------------
  // What is kept
  // ---------------------------------------------------------------------------------------------------
  P.blank = () => ({ head: false, title: '', names: '', ans: false, html: '', multi: false });
  const isEq = (e) => e.nodeName === 'SPAN' && e.classList.contains('pp-eq') && e.dataset.tex != null;
  const eqHTML = (e) => `<span class="pp-eq${e.classList.contains('c') ? ' c' : ''}" data-tex="${esc(e.dataset.tex)}"></span>`;
  /** The text of the answers, rebuilt from what is allowed in it and nothing else. */
  P.sane = (html) => {
    html = String(html || '');
    if (!html.trim() || typeof DOMParser === 'undefined') return '';
    const src = new DOMParser().parseFromString('<body>' + html, 'text/html').body;
    const one = (c) => {
      if (c.nodeType === 3) return esc(c.data);
      if (c.nodeType !== 1) return '';
      if (isEq(c)) return eqHTML(c);
      const k = c.nodeName;
      if (k === 'BR') return '<br>';
      if (k === 'B' || k === 'STRONG') return '<b>' + inl(c) + '</b>';
      if (k === 'I' || k === 'EM') return '<i>' + inl(c) + '</i>';
      if (/^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|SVG|MATH)$/i.test(k)) return '';
      return inl(c);
    };
    const inl = (n) => [...n.childNodes].map(one).join('');
    const blocks = (n, deep) => {
      let out = '', run = '';
      const flush = () => { if (run.replace(/<br>|\s/g, '')) out += '<p>' + run + '</p>'; run = ''; };
      for (const c of n.childNodes) {
        const k = c.nodeType === 1 ? c.nodeName : '';
        if (k && isEq(c) && c.classList.contains('c')) { flush(); out += eqHTML(c); }
        else if (/^(H2|H3|P)$/.test(k)) { flush(); const q = k.toLowerCase(); out += `<${q}>${inl(c) || '<br>'}</${q}>`; }
        else if (k === 'UL' || k === 'OL') { flush(); const q = k.toLowerCase(), li = [...c.children].filter((e) => e.nodeName === 'LI').map((e) => '<li>' + (inl(e) || '<br>') + '</li>').join(''); if (li) out += `<${q}>${li}</${q}>`; }
        else if (k === 'DIV' && c.classList.contains('pp-bx') && !deep) { flush(); const inner = blocks(c, true); if (inner) out += `<div class="pp-bx" data-c="${COLORS.includes(c.dataset.c) ? c.dataset.c : 'az'}">${inner}</div>`; }
        else if (/^(DIV|H1|H4|H5|H6|BLOCKQUOTE|SECTION|ARTICLE|TABLE|TBODY|TR|PRE|LI)$/.test(k)) { flush(); out += blocks(c, deep); }
        else run += one(c);
      }
      flush();
      return out;
    };
    return blocks(src, false).slice(0, 400000);
  };
  P.clean = (p) => {
    const b = P.blank();
    if (!p || typeof p !== 'object') return b;
    return { head: !!p.head, title: String(p.title || '').slice(0, 160), names: String(p.names || '').slice(0, 300), ans: !!p.ans, html: P.sane(p.html), multi: !!p.multi };
  };
  /** The equations of a text, drawn (editable: they are not typed into, they are opened). */
  const draw = (e, edit) => {
    const tex = String(e.dataset.tex || '').replace(/\\placeholder\{\}/g, '\\square') || '\\square';
    if (edit) e.contentEditable = 'false';
    e.innerHTML = root.katex ? root.katex.renderToString(tex, { throwOnError: false, displayMode: e.classList.contains('c') }) : esc(tex);
  };
  P.paint = (el, edit) => { $$('.pp-eq', el).forEach((e) => draw(e, edit)); return el; };
  const words = (html) => { const d = document.createElement('div'); d.innerHTML = html; $$('.pp-eq', d).forEach((e) => e.remove()); return (d.textContent.match(/\S+/g) || []).length; };

  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => app().store(), 300); };

  // ---------------------------------------------------------------------------------------------------
  // The window: what goes in the report
  // ---------------------------------------------------------------------------------------------------
  let picked = new Set();                                     // the other diagrams to print (their models)
  const tabsOf = () => { const A = app(); return A.tabs.map((tb, k) => ({ k, m: k === A.tabIdx ? A.S.model : tb.model })).filter((q) => q.m.blocks.length || q.k === A.tabIdx); };
  const sumText = (p) => { const n = words(p.html), q = (p.html.match(/class="pp-eq/g) || []).length; return n || q ? t('pp_sum', n, q) : t('pp_none'); };
  P.open = () => {
    const A = app(), m = A.S.model;
    if (!m.blocks.length && !A.run.pm.defs.size) { A.toast(t('rp_empty')); return; }
    if (!m.paper) m.paper = P.blank();
    const p = m.paper, T = tabsOf();
    const opt = (id, on, title, sub, inner) => `<div class="pp-opt"><label><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span><b>${esc(title)}</b><small>${esc(sub)}</small></span></label><div class="pp-in"${on ? '' : ' hidden'}>${inner}</div></div>`;
    bind();
    A.modal(`<div class="pp-top"><div><h2>${esc(t(BQ.report.shares() ? 'm_reportsh' : 'm_report'))}</h2><p>${esc(t('pp_always'))}</p></div><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('pp_close'))}">✕</button></div><div class="pp-mid">`
      + opt('ppHead', p.head, t('pp_head'), t('pp_headp'), `<label class="pp-f">${esc(t('pp_title'))}<input type="text" id="ppTitle" maxlength="160" value="${esc(p.title)}"></label><label class="pp-f">${esc(t('pp_names'))}<input type="text" id="ppNames" maxlength="300" value="${esc(p.names)}"></label>`)
      + opt('ppAns', p.ans, t('pp_ans'), t('pp_ansp'), `<div class="pp-go"><button class="btn pri" id="ppWrite">${esc(t(p.html ? 'pp_goon' : 'pp_write'))}</button><span id="ppSum">${esc(sumText(p))}</span></div>`)
      + (T.length > 1 ? opt('ppMulti', p.multi, t('pp_multi'), t('pp_multip'), T.map((q) => `<label class="pp-t"><input type="checkbox" data-pptab="${q.k}"${q.k === A.tabIdx ? ' checked disabled' : picked.has(q.m) ? ' checked' : ''}><span>${esc(q.m.name || 'Bloquitos')}${q.k === A.tabIdx ? ` <em>${esc(t('pp_this'))}</em>` : ''}</span></label>`).join('')) : '')
      + `</div><div class="pp-bot"><button class="btn pri" id="ppMake">${esc(t('pp_make'))}</button></div>`, 'blur rpm');
  };
  const make = () => {
    const A = app(), p = A.S.model.paper, T = tabsOf();
    const tabs = p.multi ? T.filter((q) => q.k === A.tabIdx || picked.has(q.m)).map((q) => q.k) : [];
    A.closeModal();
    BQ.report.run({ head: p.head ? { title: p.title.trim(), names: p.names.trim() } : null, ans: p.ans ? p.html : '', tabs: tabs.length > 1 ? tabs : null });
  };

  // ---------------------------------------------------------------------------------------------------
  // The editor of the answers
  // ---------------------------------------------------------------------------------------------------
  const BOXT = '{\\color{#4d84e6}\\square}';
  /* [drawn on the button, what is inserted (#@: what is selected, #?: a box to fill, #0: the selection or a box), tip] */
  const PAL = {
    b: [['\\frac{□}{□}', '\\frac{#@}{#?}', 'frac'], ['x^{□}', '#@^{#?}', 'pow'], ['x_{□}', '#@_{#?}', 'sub'], ['\\sqrt{□}', '\\sqrt{#0}', 'sqrt'], ['\\left(□\\right)', '\\left(#0\\right)', 'par'], ['\\left|□\\right|', '\\left|#0\\right|'],
      ['\\sin(□)', '\\sin\\left(#0\\right)'], ['\\cos(□)', '\\cos\\left(#0\\right)'], ['e^{□}', 'e^{#?}'], ['\\mathrm{m/s}', '\\ \\mathrm{#?}', 'unit'], ['\\text{abc}', '\\text{#?}', 'text']],
    d: [['\\frac{d□}{dt}', '\\frac{d#?}{dt}', 'der'], ['\\frac{d^2□}{dt^2}', '\\frac{d^2#?}{dt^2}'], ['\\dot{x}', '\\dot{#?}', 'dot'], ['\\ddot{x}', '\\ddot{#?}', 'ddot'], ['\\frac{\\partial □}{\\partial □}', '\\frac{\\partial #?}{\\partial #?}'],
      ['\\int □\\,dt', '\\int #?\\,dt'], ['\\int_{□}^{□}', '\\int_{#?}^{#?}#?\\,dt', 'lim'], ['\\sum_{□}^{□}', '\\sum_{#?}^{#?}#?'], ['\\lim_{□}', '\\lim_{#?}#?']],
    s: [['\\begin{cases}□\\\\□\\end{cases}', '\\begin{cases}#?\\\\#?\\end{cases}', 'sys'], ['\\begin{bmatrix}□\\\\□\\end{bmatrix}', '\\begin{bmatrix}#?\\\\#?\\end{bmatrix}'], ['\\begin{bmatrix}□&□\\\\□&□\\end{bmatrix}', '\\begin{bmatrix}#?&#?\\\\#?&#?\\end{bmatrix}', 'mat'], ['\\vec{F}', '\\vec{#?}']],
    g: 'alpha beta gamma delta epsilon zeta eta theta lambda mu nu xi pi rho sigma tau varphi omega Gamma Delta Theta Lambda Sigma Phi Omega'.split(' ').map((g) => ['\\' + g, '\\' + g + ' ']),
    y: '\\cdot \\times \\pm \\approx \\neq \\leq \\geq \\ll \\gg \\Rightarrow \\rightarrow \\infty \\propto \\partial \\degree'.split(' ').map((g) => [g, g + ' '])
  };
  const GREEK = new Set(PAL.g.map((q) => q[0].slice(1)));
  const nameTex = (n) => { const [b, i, pr] = BQ.draw.nameParts(n); return (GREEK.has(b) ? '\\' + b : b.length > 1 ? `\\mathrm{${b}}` : b) + (i ? `_{${/^[\d,]+$|^.$/.test(i) ? i : '\\mathrm{' + i + '}'}}` : '') + pr; };
  const mine = () => { const A = app(), out = []; for (const b of A.S.model.blocks) if (b.name) out.push(b.name); for (const L of A.run.pm.Ls || []) if (L.kind === 'assign' && L.name) out.push(L.name); return [...new Set(out)].slice(0, 40).map((n) => { const x = nameTex(n); return [x, x + ' ']; }); };

  let doc = null, model = null, rng = null, cur = null, tab = 'b', ml = false, keepT = 0;
  const mf = () => $('#ppMf'), texEl = () => $('#ppTexIn');
  const val = () => (ml ? mf().getValue('latex') : texEl().value.replace(/□/g, '\\placeholder{}'));
  const centred = () => $('#ppMode .on') && $('#ppMode .on').dataset.ppm === '1';
  const keep = () => { if (!doc || !model) return; clearTimeout(keepT); const d = doc.cloneNode(true); model.paper.html = P.sane(d.innerHTML); save(); };
  const keepSoon = () => { clearTimeout(keepT); keepT = setTimeout(keep, 300); };

  let mlAsked = null;
  /** The equation editor, fetched when it is first needed. Without it (no network at the first visit) equations are typed in LaTeX. */
  const loadML = () => mlAsked || (mlAsked = new Promise((ok) => {
    if (root.MathfieldElement) return ok(true);
    const s = document.createElement('script');
    s.src = 'js/vendor/mathlive/mathlive.min.js';
    s.onload = () => ok(!!root.MathfieldElement); s.onerror = () => { mlAsked = null; ok(false); };
    document.head.appendChild(s);
  }).then((there) => {
    if (!there) return false;
    const M = root.MathfieldElement;
    try { M.fontsDirectory = new URL('js/vendor/katex/fonts', document.baseURI).href; M.soundsDirectory = null; M.locale = BQ.lang; M.decimalSeparator = BQ.lang === 'en' ? '.' : ','; } catch (e) { /* an option this version does not have */ }
    try { root.mathVirtualKeyboard.layouts = ['numeric', 'alphabetic']; root.mathVirtualKeyboard.addEventListener('geometrychange', () => { const k = root.mathVirtualKeyboard, M2 = $('#modal'); M2.style.bottom = !M2.hidden && k.visible ? k.boundingRect.height + 'px' : ''; }); } catch (e) { /* no keyboard of its own */ }
    return true;
  }));

  const seg = (items) => `<div class="pp-seg">${items}</div>`;
  P.edit = () => {
    const A = app();
    model = A.S.model; if (!model.paper) model.paper = P.blank();
    bind();
    const ic = (c, lab, tx) => `<button class="hbtn ico" data-ppc="${c}" title="${esc(lab)}" aria-label="${esc(lab)}">${tx}</button>`;
    A.modal(`<div class="pp-hd"><h2>${esc(t('pp_ans'))}</h2><span>${esc(t('pp_saved'))}</span><button class="btn pri" id="ppDone">${esc(t('pp_done'))}</button></div>
<div class="pp-bar">${seg(`<button class="hbtn pp-s1" data-ppb="h2">${esc(t('pp_h1'))}</button><button class="hbtn pp-s2" data-ppb="h3">${esc(t('pp_h2'))}</button><button class="hbtn" data-ppb="p">${esc(t('pp_tx'))}</button>`)}
${seg(ic('bold', t('pp_bold'), '<b>B</b>') + ic('italic', t('pp_ital'), '<i>I</i>'))}${seg(ic('insertUnorderedList', t('pp_ul'), '•≡') + ic('insertOrderedList', t('pp_ol'), '1.'))}${seg(ic('undo', t('pp_undo'), '↶') + ic('redo', t('pp_redo'), '↷'))}
<button class="hbtn" id="ppBox"><i></i>${esc(t('pp_box'))}</button><div id="ppBxm" hidden><b>${esc(t('pp_boxcol'))}</b><div>${COLORS.map((c, i) => { const n = t('pp_cols').split('|')[i]; return `<button class="pp-sw" data-ppx="${c}" data-c="${c}" title="${esc(n)}" aria-label="${esc(n)}"></button>`; }).join('')}</div><button class="hbtn" data-ppx="">${esc(t('pp_boxoff'))}</button></div>
<button class="btn pri" id="ppEq"><span></span>${esc(t('pp_eq'))}</button></div>
<div class="pp-sc"><div id="ppDoc" class="pp-rt" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="${esc(t('pp_ans'))}"></div></div>
<div class="pp-hint" id="ppHint">${t('pp_hint')}</div>
<div class="pp-eqp" id="ppEqp" hidden><div class="pp-tabs" id="ppTabs"></div><div id="ppPal"></div>
<div class="pp-fld"><div id="ppMfw"><math-field id="ppMf"></math-field></div><div id="ppTexw" hidden><textarea id="ppTexIn" spellcheck="false" autocapitalize="off" aria-label="LaTeX"></textarea></div></div>
<div class="pp-ft"><span id="ppTip"></span><label id="ppTexl"><input type="checkbox" id="ppTex">LaTeX</label><div class="pp-seg" id="ppMode"><button class="hbtn" data-ppm="">${esc(t('pp_inl'))}</button><button class="hbtn" data-ppm="1">${esc(t('pp_cen'))}</button></div><button class="btn" id="ppDel">${esc(t('pp_del'))}</button><button class="btn pri" id="ppOk"></button></div></div>`, 'blur rpe');
    doc = $('#ppDoc'); rng = null; cur = null;
    doc.innerHTML = model.paper.html || '<p><br></p>';
    P.paint(doc, true);
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* the browser keeps its own */ }
    if (root.katex) $('#ppEq span').innerHTML = root.katex.renderToString('\\sqrt{x}');
    new MutationObserver(keepSoon).observe(doc, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-tex', 'data-c', 'class'] });
    loadML();
    setTimeout(() => { if (doc && doc.isConnected && !root.matchMedia('(pointer:coarse)').matches) { doc.focus(); caret(doc.lastElementChild || doc, 1); } }, 30);
  };

  // the place of a node: its block (a child of the sheet or of a box), its box
  const blk = (n) => { while (n && n !== doc && !(n.parentNode === doc || (n.parentNode && n.parentNode.classList && n.parentNode.classList.contains('pp-bx')))) n = n.parentNode; return n === doc ? null : n; };
  const boxOf = (n) => { n = n && (n.nodeType === 1 ? n : n.parentNode); const b = n && n.closest('.pp-bx'); return b && doc.contains(b) ? b : null; };
  const caret = (n, end) => { const s = getSelection(); s.selectAllChildren(n); if (end) s.collapseToEnd(); else s.collapseToStart(); rng = s.getRangeAt(0).cloneRange(); };
  const newP = () => { const p = document.createElement('p'); p.innerHTML = '<br>'; return p; };
  const back = () => { doc.focus(); if (rng) { const s = getSelection(); s.removeAllRanges(); s.addRange(rng); } };
  const bare = (n) => n.nodeName === 'P' && !n.textContent.trim() && !n.querySelector('.pp-eq');
  const mkEq = (tex, c) => { const e = document.createElement('span'); e.className = 'pp-eq' + (c ? ' c' : ''); e.dataset.tex = tex; draw(e, true); return e; };

  function setBox(c) {
    doc.focus();
    const r = rng, b = r && boxOf(r.startContainer);
    if (b) { if (c) b.dataset.c = c; else { const f = b.firstChild; b.replaceWith(...b.childNodes); if (f) caret(f, 1); } return; }
    if (!c) return;
    let a = r && blk(r.startContainer), z = r && blk(r.endContainer);
    if (!a) { a = newP(); doc.append(a); }
    if (!z || z.parentNode !== a.parentNode) z = a;
    const box = document.createElement('div');
    box.className = 'pp-bx'; box.dataset.c = c;
    a.before(box);
    for (let n = a; n;) { const nx = n.nextSibling; box.append(n); if (n === z) break; n = nx; }
    if (!box.nextElementSibling) box.after(newP());
    caret(box.lastChild, 1);
  }
  /** An equation at the caret: in the line, or on a line of its own after the block of the caret. */
  function ins(tex, c) {
    const e = mkEq(tex, c);
    if (!rng || !doc.contains(rng.startContainer)) { rng = document.createRange(); rng.selectNodeContents(doc); rng.collapse(false); }
    rng.collapse(false);
    if (c) {
      const n = blk(rng.startContainer);
      if (!n) doc.append(e); else { n.after(e); if (bare(n)) n.remove(); }
      let p = e.nextElementSibling;
      if (!p || p.nodeName !== 'P') { p = newP(); e.after(p); }
      rng = document.createRange(); rng.setStart(p, 0);
    } else {
      if (rng.startContainer === doc) { const p = document.createElement('p'); doc.append(p); rng.setStart(p, 0); }
      rng.insertNode(e);
      const s = document.createTextNode('\u00a0');
      e.after(s);
      rng = document.createRange(); rng.setStart(s, 1);
    }
  }
  const setMode = (c) => { $$('#ppMode button').forEach((b) => b.classList.toggle('on', !!b.dataset.ppm === !!c)); upd(); };
  function upd() {
    if (!cur) return;
    const c = centred();
    cur.dataset.tex = val();
    cur.classList.toggle('c', c);
    if (!c && (cur.parentNode === doc || cur.parentNode.classList.contains('pp-bx'))) { const p = document.createElement('p'); cur.before(p); p.append(cur); }
    draw(cur, true);
  }
  const palette = () => {
    const names = t('pp_tabs').split('|'), keys = ['b', 'd', 's', 'g', 'y', 'm'], items = tab === 'm' ? mine() : PAL[tab], labs = /^[bds]$/.test(tab) ? t('pp_pal_' + tab).split('|') : null;
    $('#ppTabs').innerHTML = `<h3>${esc(t('pp_eq'))}</h3>` + keys.map((k, i) => `<button class="hbtn${k === tab ? ' on' : ''}" data-ppq="${k}">${esc(names[i])}</button>`).join('');
    const pal = $('#ppPal');
    pal.className = labs ? '' : 'sm';
    pal.innerHTML = items.length ? items.map(([s], i) => `<button class="hbtn" data-ppi="${i}"${labs ? ` title="${esc(labs[i])}"` : ''}><span>${root.katex ? root.katex.renderToString(s.replace(/□/g, BOXT), { throwOnError: false }) : esc(s)}</span>${labs ? `<small>${esc(labs[i])}</small>` : ''}</button>`).join('') : `<p class="muted">${esc(t('pp_nomine'))}</p>`;
    $('#ppTip').textContent = t(tab === 'm' ? 'pp_tip_mine' : 'pp_tip_kb');
  };
  async function openEq(e) {
    if (cur) closeEq();
    ml = await loadML();
    if (!doc || !doc.isConnected) return;
    cur = e;
    if (e) e.classList.add('sel');
    $('#ppEqp').hidden = false; $('#ppHint').hidden = true; $('#ppBxm').hidden = true;
    const tex = e ? e.dataset.tex : '';
    $('#ppMfw').hidden = !ml; $('#ppTabs').hidden = !ml; $('#ppPal').hidden = !ml; $('#ppTexl').hidden = !ml;
    $('#ppTexw').hidden = ml && !$('#ppTex').checked;
    if (ml) {
      const f = mf();
      palette();
      try { f.smartFence = true; f.menuItems = []; f.mathVirtualKeyboardPolicy = root.matchMedia('(pointer:coarse)').matches ? 'auto' : 'manual'; } catch (er) { /* as above */ }
      f.setValue(tex);
    } else $('#ppTip').textContent = t('pp_tip_tex');
    texEl().value = tex.replace(/\\placeholder\{\}/g, '□');
    { const n = !e && rng && doc.contains(rng.startContainer) && blk(rng.startContainer); setMode(e ? e.classList.contains('c') : !n || bare(n)); }
    $('#ppDel').hidden = !e; $('#ppOk').textContent = t(e ? 'pp_done' : 'pp_ins');
    setTimeout(() => { if (!doc || !doc.isConnected) return; (ml ? mf() : texEl()).focus(); const at = e || (rng && rng.startContainer.nodeType === 1 ? rng.startContainer : rng && rng.startContainer.parentElement); if (at && at.scrollIntoView && doc.contains(at)) at.scrollIntoView({ block: 'center' }); }, 60);
  }
  function closeEq() {
    if (cur) cur.classList.remove('sel');
    cur = null;
    if ($('#ppEqp')) { $('#ppEqp').hidden = true; $('#ppHint').hidden = false; }
    try { root.mathVirtualKeyboard.hide(); } catch (e) { /* none */ }
  }
  function okEq() {
    if (!cur) { const v = val().trim(); if (v) ins(v, centred()); }
    else { upd(); if (!cur.dataset.tex.trim()) cur.remove(); else { rng = document.createRange(); rng.setStartAfter(cur); } }
    closeEq(); back();
  }
  /** `$…$` and `$$…$$`, once closed, become an equation. */
  function dollars() {
    const s = getSelection(), n = s.anchorNode;
    if (!s.isCollapsed || !n || n.nodeType !== 3) return;
    const tx = n.data.slice(0, s.anchorOffset), m = tx.match(/\$\$([^$]+)\$\$$/) || tx.match(/(?<!\$)\$([^$\s][^$]*)\$$/);
    if (!m || !m[1].trim()) return;
    const r = document.createRange();
    r.setStart(n, s.anchorOffset - m[0].length); r.setEnd(n, s.anchorOffset);
    r.deleteContents();
    rng = r;
    ins(m[1].trim(), m[0][1] === '$');
    back();
  }

  // ---------------------------------------------------------------------------------------------------
  // What is clicked and typed, in both windows (#mbox is emptied each time: one set of listeners, on it)
  // ---------------------------------------------------------------------------------------------------
  let bound = false;
  const inWin = (c) => { const M = $('#modal'); return !M.hidden && M.classList.contains(c); };
  function bind() {
    if (bound) return;
    bound = true;
    const box = $('#mbox');
    box.addEventListener('change', (e) => {
      const A = app(), p = A.S.model.paper, x = e.target;
      if (inWin('rpm')) {
        const key = { ppHead: 'head', ppAns: 'ans', ppMulti: 'multi' }[x.id];
        if (key) { p[key] = x.checked; x.closest('.pp-opt').querySelector('.pp-in').hidden = !x.checked; save(); }
        else if (x.dataset.pptab) { const m = A.tabs[+x.dataset.pptab].model; if (x.checked) picked.add(m); else picked.delete(m); }
      } else if (inWin('rpe') && x.id === 'ppTex') { $('#ppTexw').hidden = !x.checked; texEl().value = val().replace(/\\placeholder\{\}/g, '□'); if (x.checked) texEl().focus(); }
    });
    box.addEventListener('input', (e) => {
      const x = e.target;
      if (inWin('rpm')) { const p = app().S.model.paper; if (x.id === 'ppTitle') p.title = x.value; else if (x.id === 'ppNames') p.names = x.value; else return; save(); return; }
      if (!inWin('rpe')) return;
      if (x.id === 'ppMf') { if (document.activeElement !== texEl()) texEl().value = val().replace(/\\placeholder\{\}/g, '□'); upd(); }
      else if (x.id === 'ppTexIn') { if (ml) mf().setValue(x.value.replace(/□/g, '\\placeholder{}'), { silenceNotifications: true }); upd(); }
      else if (x === doc) dollars();
    });
    box.addEventListener('mousedown', (e) => { if (inWin('rpe') && e.target.closest('.pp-bar, #ppPal, #ppTabs, #ppMode')) e.preventDefault(); });
    box.addEventListener('paste', (e) => { if (!inWin('rpe') || e.target !== doc && !doc.contains(e.target)) return; e.preventDefault(); const tx = (e.clipboardData || root.clipboardData).getData('text/plain'); if (tx) document.execCommand('insertText', false, tx); });
    box.addEventListener('keydown', (e) => {
      if (!inWin('rpe') || !doc) return;
      if (e.key === 'Enter' && !e.shiftKey && (e.target.id === 'ppMf')) { e.preventDefault(); okEq(); return; }
      if (!doc.contains(e.target) && e.target !== doc) return;
      if (e.altKey && e.key === '=') { e.preventDefault(); openEq(null); return; }
      if (e.key === 'Enter' && !e.shiftKey) {                  // an empty last line of a box: the caret leaves the box
        const s = getSelection(), b = s.isCollapsed && blk(s.anchorNode), bx = b && b.parentNode;
        if (b && bx.classList.contains('pp-bx') && !b.nextSibling && bare(b)) { e.preventDefault(); bx.after(b); if (!bx.firstChild) bx.remove(); caret(b); }
      }
    });
    box.addEventListener('click', (e) => {
      if (inWin('rpm')) { const b = e.target.closest('button'); if (!b) return; if (b.id === 'ppWrite') P.edit(); else if (b.id === 'ppMake') make(); return; }
      if (!inWin('rpe') || !doc) return;
      const b = e.target.closest('button'), menu = $('#ppBxm');
      if (!b) {
        const q = e.target.closest('.pp-eq');
        menu.hidden = true;
        if (q && doc.contains(q)) openEq(q); else if (doc.contains(e.target) && !$('#ppEqp').hidden) closeEq();
        return;
      }
      if (b.id === 'ppBox') { menu.hidden = !menu.hidden; menu.style.left = Math.max(8, Math.min(b.offsetLeft, b.parentNode.clientWidth - menu.offsetWidth - 8)) + 'px'; return; }
      if (b.dataset.ppx !== undefined) { setBox(b.dataset.ppx); menu.hidden = true; return; }
      menu.hidden = true;
      if (b.id === 'ppEq') openEq(null);
      else if (b.dataset.ppb) { back(); document.execCommand('formatBlock', false, b.dataset.ppb); }
      else if (b.dataset.ppc) { back(); document.execCommand(b.dataset.ppc); }
      else if (b.dataset.ppq) { tab = b.dataset.ppq; palette(); }
      else if (b.dataset.ppi) {
        const it = (tab === 'm' ? mine() : PAL[tab])[+b.dataset.ppi], f = mf();
        f.insert(it[1], { focus: true, feedback: false, selectionMode: /#[?0]/.test(it[1]) ? 'placeholder' : 'after' });
        if (it[2]) $('#ppTip').textContent = t('pp_tip_' + it[2]);
        texEl().value = val().replace(/\\placeholder\{\}/g, '□'); upd();
      }
      else if (b.dataset.ppm !== undefined) { setMode(b.dataset.ppm); (ml ? mf() : texEl()).focus(); }
      else if (b.id === 'ppDel') { if (cur) cur.remove(); closeEq(); back(); }
      else if (b.id === 'ppOk') okEq();
      else if (b.id === 'ppDone') { closeEq(); keep(); doc = null; P.open(); }
    });
    document.addEventListener('selectionchange', () => {
      if (!doc || !doc.isConnected) return;
      const s = getSelection();
      if (!s.rangeCount || !doc.contains(s.anchorNode) || s.anchorNode === doc) return;
      rng = s.getRangeAt(0).cloneRange();
      let n = s.anchorNode;
      while (n && !/^(H2|H3|P|LI)$/.test(n.nodeName) && n !== doc) n = n.parentNode;
      const k = n && n.nodeName.toLowerCase(), bx = boxOf(s.anchorNode);
      $$('[data-ppb]').forEach((b) => b.classList.toggle('on', b.dataset.ppb === k));
      $$('[data-ppc=bold], [data-ppc=italic]').forEach((b) => { let on = false; try { on = document.queryCommandState(b.dataset.ppc); } catch (e) { /* not known */ } b.classList.toggle('on', on); });
      $('#ppBox').classList.toggle('on', !!bx);
      $$('.pp-sw').forEach((w) => w.classList.toggle('cur', !!bx && bx.dataset.c === w.dataset.ppx));
    });
    root.addEventListener('pagehide', () => { if (doc && doc.isConnected) keep(); });
  }
  P.COLORS = COLORS; P.nameTex = nameTex;
})(window);
