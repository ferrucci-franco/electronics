/* The panel: Bloc · Paramètres · Tracés · Simulation (cahier §5.5).
 * A tab is rendered as HTML. While the user types in one of its fields the panel is only patched: the
 * regions marked data-live are replaced, the other fields get their new value, and the field being typed in
 * is left alone. This file holds the frame, the Paramètres tab (Texte and Liste: two views of the same
 * text, §6) and the Simulation tab; bloc.js holds the editors of the blocks. */
(function (root) {
  'use strict';
  const BQ = root.BQ, TE = BQ.textedit, P = BQ.params, D = BQ.draw, esc = D.esc, t = (...a) => BQ.t(...a);
  const app = () => BQ.app, S = () => BQ.app.S;
  const panel = BQ.panel = { tabs: {}, handlers: [] };
  let body;

  // ---------------------------------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------------------------------
  /** Make element a look like element b, keeping the nodes that are already there: a field or a slider in use
   *  is never replaced (its value is left alone), only what differs around it is touched. */
  function morph(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    if (a._busy) return;                                                       // a spring slider being dragged, or on its way back
    const act = document.activeElement;
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value && !(a === act && at.name === 'value')) a.setAttribute(at.name, at.value);
    const tag = a.tagName;
    if (tag === 'INPUT') {
      if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');       // (in focus too: « undo » right after a tick)
      else if (a !== act) { const v = b.getAttribute('value'); if (v != null && a.value !== v) a.value = v; }
      return;
    }
    if (tag === 'TEXTAREA') { if (!a.dataset.edta && a !== act && a.value !== b.value) a.value = b.value; return; }
    const ac = a.childNodes, bc = b.childNodes;
    let same = ac.length === bc.length;
    for (let i = 0; same && i < ac.length; i++) { const x = ac[i], y = bc[i]; if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && x.dataset && y.dataset && (x.dataset.k !== y.dataset.k || x.dataset.ed !== y.dataset.ed))) same = false; }
    if (same) for (let i = 0; i < ac.length; i++) morph(ac[i], bc[i]);
    else a.innerHTML = b.innerHTML;
  }
  panel.render = (o) => {
    o = o || {};
    const A = app(), s = S(), wide = A.wide(), docked = A.docked(), plots = document.getElementById('plots'), root = document.getElementById('app');
    root.classList.toggle('docked', docked);
    root.classList.toggle('dock-side', docked && s.lay.dock === 'side');
    root.classList.toggle('dock-max', docked && s.lay.dock === 'max');
    const dock = document.getElementById('dock');
    if (docked) { if (plots.parentNode !== dock) dock.appendChild(plots); plots.hidden = false; }
    if (s.tab === 'plots' && (wide || BQ.plotwin.on())) s.tab = 'bloc';
    if (s.tab === 'plots') {
      if (plots.parentNode !== body) { body.innerHTML = ''; body.appendChild(plots); }
      plots.hidden = false; body.dataset.tab = 'plots';
      return;
    }
    if (!docked) { if (plots.parentNode !== document.getElementById('app')) document.getElementById('app').appendChild(plots); plots.hidden = true; }
    const html = panel.tabs[s.tab]();
    const ae = document.activeElement, focusIn = body.contains(ae) && ae.matches('input, textarea, select');
    const key = focusIn ? ae.dataset.k : null, sel = key && ae.type !== 'range' && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
    if (body.dataset.tab === s.tab && body.firstChild && !body.contains(plots)) {
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      const keep = body.getAttribute('data-tab');
      morph(body, Object.assign(tmp, { id: 'pbody', className: body.className }));
      body.setAttribute('data-tab', keep);
    } else { body.innerHTML = html; body.dataset.tab = s.tab; body.scrollTop = 0; }
    // (a field that was rebuilt while it had the focus gets it back)
    if (key && !body.contains(document.activeElement)) { const el = body.querySelector(`[data-k="${CSS.escape(key)}"]`); if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ } } } }
    TE.sync(body, panel.texts ? panel.texts() : null);
    if (panel.after[s.tab]) panel.after[s.tab]();
  };
  panel.after = {};
  panel.on = (type, fn) => panel.handlers.push([type, fn]);
  panel.init = () => {
    body = document.getElementById('pbody');
    for (const type of ['click', 'input', 'change', 'keydown', 'keyup', 'pointerdown', 'focusin', 'focusout', 'mousedown', 'mousemove']) {
      body.addEventListener(type, (e) => { for (const [ty, fn] of panel.handlers) if (ty === type && fn(e) === true) return; });
    }
    body.addEventListener('scroll', (e) => { if (e.target.classList && e.target.classList.contains('ta')) { TE.sync(body); placePop(); } }, true);
    springInit(body);
  };

  // ---------------------------------------------------------------------------------------------------
  // Spring sliders, as in the circuit simulator: a strip pressed anywhere; the value follows the displacement
  // from where it was pressed (÷10 … ×10 for a positive value, the left end being 0; v ± |v| otherwise; ±90°
  // for an angle); on release the knob goes back to the centre and the scale is taken again around the new
  // value, so that repeated drags reach any value.
  // ---------------------------------------------------------------------------------------------------
  const nice3 = (v) => (v === 0 || !isFinite(v) ? 0 : Number(v.toPrecision(3)));
  function springMap(v0, unit) {
    if (unit === '°') return (f) => Math.round(v0 + 90 * f);
    if (v0 > 0) return (f) => (f <= -0.995 ? 0 : nice3(v0 * Math.pow(10, f)));
    const sp = v0 < 0 ? -v0 : 1;
    return (f) => nice3(v0 + f * sp);
  }
  const stepOf = (v, unit) => (unit === '°' ? 1 : v === 0 ? 0.001 : Math.pow(10, Math.floor(Math.log10(Math.abs(v)) + 1e-9) - 2));
  panel.sliderHTML = (k, v, unit, dis) => `<span class="slw"><span class="spring${dis ? ' dis' : ''}" data-k="${k}" data-sl="1" data-v="${v}" data-u="${esc(unit || '')}" tabindex="${dis ? -1 : 0}" role="slider" aria-valuenow="${v}" title="${esc(t('spring_tip'))}"><i class="sp-trk"></i><i class="sp-mid"></i><i class="sp-fill"></i><i class="sp-knob"></i></span></span>`;
  /** The value chosen with a spring slider goes where the slider says: a line of Paramètres or a value of the block. */
  function springSet(el, v) {
    const A = app(), st = stepOf(v, el.dataset.u);
    el._v = v; el.setAttribute('aria-valuenow', v);
    if (el.dataset.lit != null) { const i = +el.dataset.lit, L = A.run.pm.Ls[i]; if (L) A.edit(t('act_slider', L.name), (m) => { m.params = P.setLiteral(A.run.pm, i, v, st); }, 'lit:' + i); }
    else if (el.dataset.bps) { const b = A.selBlock(), key = el.dataset.bps; if (b) A.edit(t('act_slider', key), () => { b.p[key] = P.fmtLit(v, st); }, 'bps:' + b.id + ':' + key); }
  }
  function springShow(el, f) {
    const knob = el.querySelector('.sp-knob'), fill = el.querySelector('.sp-fill');
    if (f == null) { knob.removeAttribute('style'); fill.removeAttribute('style'); return; }
    knob.style.left = `calc(14px + (100% - 28px) * ${(1 + f) / 2})`;
    fill.style.left = `calc(14px + (100% - 28px) * ${(1 + Math.min(0, f)) / 2})`;
    fill.style.width = `calc((100% - 28px) * ${Math.abs(f) / 2})`;
  }
  function springInit(host) {
    let g = null;
    host.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.spring');
      if (!el || el.classList.contains('dis') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.pointerType === 'mouse') e.preventDefault();
      cancelAnimationFrame(el._anim); springShow(el, 0);
      el._busy = true;
      g = { el, id: e.pointerId, x0: e.clientX, half: Math.max(40, (el.clientWidth - 28) / 2), f: 0, map: springMap(+el.dataset.v, el.dataset.u) };
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
      const ae = document.activeElement;                                         // a field left in focus would not follow the value
      if (ae && ae !== el && host.contains(ae)) ae.blur();
    });
    host.addEventListener('pointermove', (e) => {
      if (!g || g.id !== e.pointerId) return;
      const f = Math.max(-1, Math.min(1, (e.clientX - g.x0) / g.half));
      if (f === g.f) return;
      g.f = f; springShow(g.el, f); springSet(g.el, g.map(f));
    });
    const up = (e) => {
      if (!g || g.id !== e.pointerId) return;
      const el = g.el, f0 = g.f; g = null;
      app().endGesture();                                                        // one drag, one step of the history
      if (el._v != null) el.dataset.v = el._v;                                  // the new centre
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 220);
        if (k < 1 && el.isConnected) { springShow(el, f0 * Math.pow(1 - k, 3)); el._anim = requestAnimationFrame(step); }
        else { springShow(el, null); el._busy = false; panel.render({ soft: true }); }
      };
      el._anim = requestAnimationFrame(step);
    };
    host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
    host.addEventListener('keydown', (e) => {
      const el = e.target.closest && e.target.closest('.spring');
      if (!el || el.classList.contains('dis') || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); e.stopPropagation();
      const v = springMap(+el.dataset.v, el.dataset.u)(e.key === 'ArrowRight' ? 0.1 : -0.1);
      el.dataset.v = v; springSet(el, v);
    });
  }
  panel.fmtNum = (v, st) => P.fmtLit(v, st);

  // ---------------------------------------------------------------------------------------------------
  // Paramètres
  // ---------------------------------------------------------------------------------------------------
  const typingOn = (L) => { const ty = S().ed.typing; return !!ty && ty.line === L.i && Date.now() < ty.until; };
  panel.paramView = () => { const s = S(); if (!s.paramView) { let v = null; try { v = localStorage.getItem('bq.pview'); } catch (e) { /* */ } s.paramView = v === 'texte' || v === 'liste' ? v : (window.innerWidth < 900 ? 'liste' : 'texte'); } return s.paramView; };
  /** name -> { blocks: [block], params: [names] } : who uses each parameter */
  panel.users = (pm) => {
    const u = new Map(), use = (n) => { if (!u.has(n)) u.set(n, { blocks: [], params: [] }); return u.get(n); };
    for (const L of pm.defs.values()) for (const d of L.deps || []) use(d).params.push(L.name);
    for (const b of S().model.blocks) {
      const seen = new Set();
      for (const k in b.p) { if (typeof b.p[k] !== 'string' || !b.p[k]) continue; const re = new RegExp('[' + BQ.expr.IDC + '][' + BQ.expr.IDC + '0-9]*', 'g'); let m; while ((m = re.exec(b.p[k]))) { const n = m[0].replace(/µ/g, 'μ'); if (pm.defs.has(n) && !seen.has(n)) { seen.add(n); use(n).blocks.push(b); } } }
    }
    return u;
  };
  // (the name of a box is said as it is written: « Tank 1 », no index)
  panel.blockLabel = (b) => (b.name ? (b.type === 'sub' ? b.name : D.dispName(b.name)) + ' · ' : '') + t(BQ.blocks.labelKey(b.type, b.p));
  panel.blockLabelHTML = (b) => (b.name ? (b.type === 'sub' ? esc(b.name) : D.nameHTML(b.name)) + ' · ' : '') + esc(t(BQ.blocks.labelKey(b.type, b.p)));
  /** A translated sentence with a name in it, as markup: the sentence is escaped, the name comes with its index. */
  /** A formula in LaTeX, rendered by KaTeX (js/vendor/katex, the copy the other apps of the site use). display:
   *  on its own line. plain: what to show if KaTeX is not there. */
  panel.tex = (src, display, plain) => {
    try { if (root.katex) return root.katex.renderToString(src, { displayMode: !!display, throwOnError: false, strict: 'ignore', output: 'html' }); } catch (e) { /* falls back to the plain text */ }
    return `<span class="texplain">${esc(plain == null ? src : plain)}</span>`;
  };
  /** A formula on its own line in an editor (scrolls sideways if it is wider than the panel). */
  panel.math = (src, plain) => `<div class="bmath">${panel.tex(src, true, plain)}</div>`;
  panel.tH = (key, ...html) => esc(t(key, ...html.map((_, i) => String.fromCharCode(1 + i)))).replace(/[\u0001-\u0008]/g, (c) => html[c.charCodeAt(0) - 1]);
  const eig2 = (m) => {
    const [a, b] = m[0], [c, d] = m[1], tr = a + d, det = a * d - b * c, disc = tr * tr / 4 - det;
    return disc < 0 ? `${BQ.fmtC(tr / 2)} ± ${BQ.fmtC(Math.sqrt(-disc))}j` : `${BQ.fmtC(tr / 2 + Math.sqrt(disc))} ; ${BQ.fmtC(tr / 2 - Math.sqrt(disc))}`;
  };
  /** The line L of the page, when the sweep changes it: its parameter among those of the sweep (inside a box: its value in that box) */
  const SR = BQ.simrun;
  const swAt = (run, L) => (run.sws || []).find((w) => w.name === L.name && w.box === S().path.join('/')) || null;
  const swOn = (run, L) => !!swAt(run, L);
  /** Where the settings of that parameter are among those of the diagram (m.sweep, m.sweep.more) */
  const cfgIx = (w) => SR.sweepList(S().root).findIndex((q) => q === w.cfg || (q.key === w.name && (q.box || '') === w.box));
  const swFull = (run) => SR.sweepList(S().root).length >= SR.MAXP;
  function sweepRange(run, name) {
    if (!run.sw || !run.grid) return null;
    const xs = run.grid.map((r) => r.vals.get(name));
    if (xs.some((x) => !x)) return null;
    if (xs[0].m) return xs.some((x) => JSON.stringify(x.m) !== JSON.stringify(xs[0].m)) ? 'mat' : null;
    let a = xs[0].s, b = xs[xs.length - 1].s;
    if (run.sws.length > 1) { a = Infinity; b = -Infinity; for (const x of xs) { if (x.s < a) a = x.s; if (x.s > b) b = x.s; } }
    return Math.abs(a - b) > 1e-12 * Math.max(1, Math.abs(a)) ? [a, b] : null;
  }
  function gutterRow(L, run, users, phone) {
    const pm = run.pm;
    if (L.kind !== 'assign' && L.kind !== 'bad') return '<div class="g"></div>';
    if (L.errs.length && typingOn(L)) return `<div class="g pend">… ${esc(t('ed_typing'))}</div>`;
    if (L.errs.length) return `<div class="g err" title="${esc(app().errText(L.errs[0]))}">✕ ${esc(BQ.errShort(L.errs[0].code))}</div>`;
    if (L.pending) return `<div class="g pend">⋯ ${esc(t('ed_waits', L.pending))}</div>`;
    const v = pm.vals.get(L.name);
    if (!v) return '<div class="g"></div>';
    const rng = sweepRange(run, L.name), w = L.warns.length ? '<span class="gw">⚠</span>' : '';
    if (L.isNum) {
      const sw = swAt(run, L);
      if (sw) return `<div class="g"><span class="gbar"></span><span class="rng">${BQ.fmtC(sw.vs[0])} … ${BQ.fmtC(sw.vs[sw.vs.length - 1])}</span><button class="gsw on" data-sweep="${esc(L.name)}" title="${esc(t(run.sws.length > 1 ? 'sw_drop' : 'sw_stop'))}">${panel.SW}</button></div>`;
      const u = users.get(L.name);
      const parts = u ? [...u.blocks.map((b) => `<b>${esc(panel.blockLabel(b))}</b>`), ...u.params.map((p) => `<i>${esc(p)}</i>`)] : [];
      return `<div class="g">${w}${phone ? '' : `<span class="use">${parts.length ? '→ ' + parts.slice(0, 3).join(' · ') + (parts.length > 3 ? ' …' : '') : '<em>' + esc(t('ed_unused')) + '</em>'}</span>`}<button class="gsw${swFull(run) ? ' full' : ''}" data-sweep="${esc(L.name)}" title="${esc(swFull(run) ? t('sw_max', SR.MAXP) : t(run.sws ? 'sw_add' : 'sw_sweep', L.name))}">${panel.SW}</button></div>`;
    }
    if (v.m) return rng === 'mat' ? `<div class="g"><span class="gbar"></span><span class="v">${v.r}×${v.c}</span></div>` : `<div class="g">${w}<span class="v">${v.r}×${v.c}</span>${!phone && v.r === 2 && v.c === 2 ? `<span class="u">λ = ${eig2(v.m)}</span>` : ''}</div>`;
    if (rng) { const a = P.dispVal(L, { s: rng[0], d: v.d }), b = P.dispVal(L, { s: rng[1], d: v.d }); return `<div class="g"><span class="gbar"></span><span class="rng">${BQ.fmtC(a.x)} … ${BQ.fmtC(b.x)}</span>${phone ? '' : `<span class="u">${esc(a.u)}</span>`}</div>`; }
    const d = P.dispVal(L, v);
    return `<div class="g">${w}<span class="v">= ${BQ.fmtC(d.x)}</span><span class="u">${esc(d.u)}</span>${d.chk && !L.warns.length ? '<span class="ok">✓</span>' : ''}</div>`;
  }
  const fixBtn = (L, e, w) => (e.fix ? `<button class="fix" data-fix="${L.i}:${w}">${esc(e.fix.kind === 'del' ? t('fix_del') : e.fix.kind === 'insert' ? t('fix_add', e.fix.label) : t('fix_write', e.fix.label))}</button>` : '');
  /** The help of the button « ? »: one line taken apart, then what else can be written. */
  function helpHTML(touch) {
    const com = '% ' + t('syn_ex_com'), row = (code, html) => `<code>${code}</code><span>${html}</span>`, c = (cls, x) => `<i class="${cls}">${esc(x)}</i>`;
    return `<div>${esc(t('ed_syntax'))}</div>
      <div class="synl">${c('n', 'm')} = 2 ${c('u', '[kg]')}  ${c('c', com)}</div>
      <div class="synx">${row(c('n', 'm'), esc(t('syn_name')))}${row('2', esc(t('syn_value')))}${row(c('u', '[kg]'), esc(t('syn_unit')))}${row(c('c', com), esc(t('syn_com')))}</div>
      <div class="synh">${esc(t('syn_also'))}</div>
      <div class="synx">${row(c('n', 'ω0') + ' = sqrt(k/m)', esc(t('h_calc')))}${row(c('n', 'A') + ' = [0, 1; 2, 3]', esc(t('h_matrix')))}${row(c('c', '% ' + t('syn_ex_title')), esc(t('h_title')))}${row(c('n', 'T_amb') + ', ' + c('n', 'x1'), panel.tH('syn_sub', D.nameHTML('T_amb'), D.nameHTML('x1')))}${row('αβ', esc(t('h_greek')))}${row('sqrt, sin…', esc(t('h_fun')))}</div>
      <div>${esc(t('h_order'))}${touch ? '' : ' ' + esc(t('h_drag'))}</div>`;
  }
  function infoHTML(run, users, caretLine) {
    const pm = run.pm, L = pm.Ls[caretLine];
    if (!L) return ['info', ''];
    if (L.errs.length && typingOn(L)) return ['info', `<div class="irow"><b>${esc(t('ed_line', L.i + 1))}</b><span class="muted">${esc(t('ed_typing_long'))}</span></div>`];
    if (L.errs.length) return ['info err', `<div class="irow"><b>${esc(t('ed_line', L.i + 1))}</b><span>${esc(app().errText(L.errs[0]))}</span></div><div class="irow">${fixBtn(L, L.errs[0], 'e')}</div>`];
    if (L.pending) { const Q = pm.defs.get(L.pending); return ['info', `<div class="irow"><b>${esc(t('ed_line', L.i + 1))}</b><span>${esc(t('ed_pending', L.pending))}</span></div>${Q ? `<div class="irow"><button class="fix sec" data-goto="${Q.i}">${esc(t('ed_goto', Q.i + 1))}</button></div>` : ''}`]; }
    if (L.warns.length) return ['info warn', `<div class="irow"><b>${esc(t('ed_line', L.i + 1))}</b><span>${esc(app().errText(L.warns[0]))}</span></div><div class="irow">${fixBtn(L, L.warns[0], 'w')}<span class="muted">${esc(t('ed_warnonly'))}</span></div>`];
    if (L.kind === 'assign') {
      const v = pm.vals.get(L.name), u = users.get(L.name) || { blocks: [], params: [] };
      let val = '';
      if (v && !v.m) { const d = P.dispVal(L, v); val = '= ' + BQ.fmtC(d.x) + ' ' + d.u; } else if (v) val = v.r + '×' + v.c;
      const chips = [...u.blocks.map((b) => `<span class="bchip" data-selblock="${b.id}">▭ ${panel.blockLabelHTML(b)}</span>`), ...u.params.map((p) => `<span class="pchip">${D.nameHTML(p)}</span>`)].join('');
      return ['info', `<div class="irow"><b class="big">${D.nameHTML(L.name)}</b>${TE.hasGreek(L.name) ? `<span class="muted">(${esc(TE.spell(L.name))})</span>` : ''}${L.comment ? `<span class="muted">· ${esc(L.comment)}</span>` : ''}<span class="grow"></span><b class="mono">${esc(val)}</b></div>
        <div class="irow">${chips ? `<span class="muted">${esc(t('ed_usedby'))}</span>${chips}` : `<span class="muted">${esc(t('ed_usedbynone'))}</span>`}</div>`];
    }
    return ['info none', ''];                                // (an empty line, a heading: the button « ? » says how a line is written)
  }
  /** The sign of a sweep: a family of curves. */
  panel.SW = '<svg class="swi" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M1.5 14V2M1.5 14H14.5" style="stroke-width:1.2;opacity:.5"/><path d="M1.5 14Q3 3.5 14.5 3M1.5 14Q4.5 7.5 14.5 7M1.5 14Q6.5 11 14.5 10.8"/></svg>';
  /** The card of one parameter of the sweep: between which values it varies and (withSlider) which of them is brought out. */
  panel.swCard = (run, w, withSlider) => {
    if (w === true || w === false || w == null) { withSlider = !!w; w = run.sw || (run.sws || [])[0]; }
    const ci = cfgIx(w), many = run.sws.length > 1, d = run.sws.indexOf(w);
    return `<div class="swbox"><div class="swhead">${panel.SW}<b>${panel.tH('sw_title', D.nameHTML(w.key))}</b><span class="grow"></span><button class="tbtn" data-pact="swoff" data-swi="${ci}">${BQ.Xw} ${esc(t(many ? 'sw_drop' : 'sw_stop'))}</button></div>
    <div class="swctl">${panel.swControls(run, w)}</div>${!run.sw ? '' : withSlider ? `<div class="hlrow">${panel.hlSlider(run, 'hl-card-' + d, true, d)}</div>` : `<div class="hlhint">${esc(t('sw_listhint'))}</div>`}${withSlider === 'box' ? panel.swTotal(run) : ''}</div>`;
  };
  /** How many simulations the sweep makes: said as soon as there are several parameters, or many simulations. */
  panel.swCount = (run) => (run.dims.length > 1 ? run.dims.join(' × ') + ' = ' : '') + t('sw_nsims', BQ.fmtC(run.count));
  panel.swTime = (n) => { const per = BQ.simjob ? BQ.simjob.per() : null, ms = per ? per * n : 0; return ms > 2000 ? ' · ≈ ' + (ms < 90000 ? Math.round(ms / 1000) + ' s' : Math.round(ms / 60000) + ' min') : ''; };
  panel.swTotal = (run) => {
    if (!run.sws || !(run.sws.length > 1 || run.count > SR.ASK)) return '';
    const ask = run.wait === 'stale' && !run.over;
    const txt = panel.swCount(run) + (run.over ? ' — ' + t('sw_over', BQ.fmtC(SR.MAXRUNS)) : ask ? panel.swTime(run.count) + ' — ' + t('sw_ask') : '');
    return `<div class="swtot box${run.over ? ' err' : ask ? ' warn' : ''}" data-live="swtot">${panel.SW}<span>${esc(txt)}</span>${ask ? `<button class="simbtn stale" data-pact="swgo">${esc(t('sj_run'))}</button>` : ''}${run.sws.length > 1 ? `<button class="tbtn" data-pact="swoffall">${BQ.Xw} ${esc(t('sw_stop'))}</button>` : ''}</div>`;
  };
  panel.swControls = (run, w) => {
    w = w || run.sw || run.sws[0];
    const sw = w.cfg, u = w.L.unitSrc || '', ci = cfgIx(w), count = run.sws.length, auto = sw.mode !== 'liste' && !(sw.nu || +sw.n !== 8) && count > 1;
    const seg = `<div class="seg sm"><button data-swmode="plage" data-swi="${ci}" class="${sw.mode === 'plage' ? 'on' : ''}">${esc(t('sw_range'))}</button><button data-swmode="liste" data-swi="${ci}" class="${sw.mode === 'liste' ? 'on' : ''}">${esc(t('sw_list'))}</button></div>`;
    if (sw.mode === 'liste') return `${seg}<input class="num wide" data-k="sw-txt-${ci}" data-swf="txt" data-swi="${ci}" value="${esc(sw.txt)}"><span class="muted mono">${esc(u)}</span><span class="muted">${esc(t('sw_sep'))}</span>`;
    const lg = sw.from > 0 && sw.to > 0;
    return `${seg}<span class="muted">${esc(t('sw_from'))}</span><input class="num" data-k="sw-from-${ci}" data-swf="from" data-swi="${ci}" value="${esc(BQ.fmt(sw.from))}"><span class="muted">${esc(t('sw_to'))}</span><input class="num" data-k="sw-to-${ci}" data-swf="to" data-swi="${ci}" value="${esc(BQ.fmt(sw.to))}"><span class="muted mono">${esc(u)}</span><span class="muted">·</span><input class="num n" data-k="sw-n-${ci}" data-swf="n" data-swi="${ci}" value="${SR.nOf(sw, count)}"${auto ? ` title="${esc(t('sw_auto_tip'))}"` : ''}><span class="muted">${esc(t('sw_values'))}${auto ? ' <i class="swauto">' + esc(t('sw_auto')) + '</i>' : ''}</span><label class="chk"><input type="checkbox" data-k="sw-log-${ci}" data-swlog="1" data-swi="${ci}" ${sw.log ? 'checked' : ''} ${lg ? '' : 'disabled'}>log</label>`;
  };
  /** The slider of one parameter of the sweep (d: which; the one whose curves are coloured otherwise) */
  panel.hlValue = (run, d) => { const w = run.sws[d], his = run.his || S().his || []; return `${D.nameHTML(w.key)} = ${esc(BQ.fmt(w.vs[his[d] || 0]))} ${esc(w.L.unitSrc || '')}`; };
  panel.hlInput = (run, k, d) => {
    const w = run.sws[d], n = w.vs.length, his = run.his || S().his || [];
    return `<span class="hlwrap"><input type="range" class="hlsl" data-k="${k}" data-hl="1" data-hd="${d}" min="0" max="${n - 1}" step="1" value="${his[d] || 0}" aria-label="${esc(D.dispName(w.key))}"><span class="hlticks">${w.vs.map((_, q) => `<i style="left:${(100 * q / (n - 1)).toFixed(2)}%"></i>`).join('')}</span></span>`;
  };
  panel.hlSlider = (run, k, label, d) => {
    if (!run.sw) return '';
    d = d == null ? run.fan || 0 : d;
    return `${label ? `<span class="muted">${esc(t('sw_highlight'))}</span>` : ''}${panel.hlInput(run, k, d)}<b class="hlv" data-hv="${d}">${panel.hlValue(run, d)}</b>`;
  };
  // The list is another way of writing the same text: every part of a line is edited in place — its name (a
  // click on it; the new name replaces the old one wherever it is used), its description, its value or its
  // expression, its unit — and a line is removed with its ✕.
  function listHTML(run, phone) {
    const pm = run.pm, rows = [], ed = S().ed.lf || '';
    const at = 'spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"';
    const del = (L) => `<button class="ldel" data-pdel="${L.i}" title="${esc(t('p_del', L.name ? D.dispName(L.name) : t('ed_line', L.i + 1)))}" aria-label="${esc(t('p_del', L.name || ''))}">${BQ.X}</button>`;
    const unit = (L) => `<input class="lunit ghost" data-k="lu-${L.i}" data-lf="unit:${L.i}" value="${esc(L.unitSrc || '')}" placeholder="${esc(t('p_unit'))}" title="${esc(t('p_unit_tip'))}" ${at}>`;
    // the search of units, under the line whose unit is being written (always there, so that showing it rebuilds nothing around the field)
    const upop = (L) => { const open = S().ed.lunit === L.i; return `<div class="upop lupop${open ? ' on' : ''}" data-live="lupop">${open ? panel.unitList() : ''}</div>`; };
    const name = (L) => `<div class="lnm">${ed === 'name:' + L.i
      ? `<input class="lname" data-k="ln-${L.i}" data-lf="name:${L.i}" value="${esc(L.name)}" ${at}>`
      : `<button class="lnameb" data-lfe="name:${L.i}" title="${esc(t('p_rename_tip', TE.spell(L.name)))}"><b>${D.nameHTML(L.name)}</b></button>`}<input class="lcom ghost" data-k="lc-${L.i}" data-lf="com:${L.i}" value="${esc(L.comment || '')}" placeholder="${esc(t('p_desc'))}" ${at}></div>`;
    const raw = (L, msg) => `<div class="lrow err"><input class="lraw mono" data-k="lr-${L.i}" data-lf="raw:${L.i}" value="${esc(L.raw)}" ${at}>${del(L)}<span class="lmsg">${esc(msg)}</span></div>`;
    for (const L of pm.Ls) {
      if (L.kind === 'section') { rows.push(`<div class="lsec"><input class="lsecin ghost" data-k="ls-${L.i}" data-lf="sec:${L.i}" value="${esc(L.comment)}" ${at}>${del(L)}</div>`); continue; }
      if (L.kind === 'blank') continue;
      if (L.kind === 'bad') { rows.push(raw(L, t('ed_line', L.i + 1) + ' : ' + app().errText(L.errs[0]))); continue; }
      if (L.errs.length) { rows.push(raw(L, app().errText(L.errs[0]))); continue; }
      const warn = L.warns && L.warns.length ? `<div class="lwarn">⚠ ${esc(app().errText(L.warns[0]))}</div>` : '';
      if (L.isNum) {
        const sw = swAt(run, L), on = !!sw, d = on ? run.sws.indexOf(sw) : -1, his = run.his || S().his || [];
        const slider = on ? (run.sw ? panel.hlInput(run, 'hl-list-' + d, d) : '<span class="hlwrap"></span>')
          : panel.sliderHTML('lit-' + L.i, L.numVal, L.unitSrc || '').replace('data-sl="1"', `data-sl="1" data-lit="${L.i}"`);
        const field = on ? `<input class="num" data-k="hlnum-${d}" value="${esc(BQ.fmt(sw.vs[his[d] || 0]))}" disabled>` : `<input class="num" data-k="litn-${L.i}" data-litn="${L.i}" value="${esc(BQ.fmt(L.numVal))}" title="${esc(t('p_value_tip'))}" ${at}>`;
        rows.push(`<div class="lrow lnum${on ? ' on' : ''}">${name(L)}${slider}${field}${unit(L)}<button class="swbtn${on ? ' on' : !on && swFull(run) ? ' full' : ''}" data-sweep="${esc(L.name)}" title="${esc(on ? t(run.sws.length > 1 ? 'sw_drop' : 'sw_stop') : swFull(run) ? t('sw_max', SR.MAXP) : t(run.sws ? 'sw_add' : 'sw_sweep', L.name))}">${panel.SW}</button>${del(L)}${upop(L)}</div>${warn}`);
        if (on) rows.push(panel.swCard(run, sw, false));
        continue;
      }
      const v = pm.vals.get(L.name), rng = sweepRange(run, L.name);
      let vs = '';
      if (L.pending) vs = `<span class="muted">${esc(t('ed_waits', L.pending))}</span>`;
      else if (v && v.m) vs = `${v.r}×${v.c}${rng === 'mat' ? '' : v.r === 2 && v.c === 2 && !phone ? ` <span class="muted">λ = ${esc(eig2(v.m))}</span>` : ''}`;
      else if (v) { if (rng) { const a = P.dispVal(L, { s: rng[0], d: v.d }), b = P.dispVal(L, { s: rng[1], d: v.d }); vs = `${esc(BQ.fmt(a.x))} … ${esc(BQ.fmt(b.x))}`; } else { const d = P.dispVal(L, v); vs = `= ${esc(BQ.fmt(d.x))}${L.unitSrc ? '' : ` <span class="muted">${esc(d.u)}</span>`}`; } }
      rows.push(`<div class="lrow der">${name(L)}<input class="lexprin mono ghost" data-k="le-${L.i}" data-lf="expr:${L.i}" value="${esc(L.exprSrc || '')}" title="${esc(t('p_expr_tip'))}" ${at}><span class="lval">${vs}</span>${unit(L)}${del(L)}${upop(L)}</div>${warn}`);
    }
    // on one line the slider only has room in a wide panel (600 px: some 160 px of slider); below that it goes
    // under its line, at full width — a slider of 50 px cannot be aimed at
    return `<div class="plist${body.clientWidth < 600 ? ' ph' : ''}">${rows.join('')}</div>${panel.swTotal(run)}<button class="ladd" data-pact="add">${BQ.PLw} ${esc(t('p_add'))}</button>`;
  }
  /** Line i of Paramètres with one of its parts written again; the description stays in its column when it can. */
  function lineWith(L, part, val) {
    const raw = L.raw;
    if (part === 'raw') return val;
    if (part === 'sec') return val.trim() ? '% ' + val.trim() : '';
    let code = raw.slice(0, L.unitE != null && L.unitS != null ? L.unitE : L.exprE), tail = L.cs >= 0 ? '% ' + L.comment : '';
    const curUnit = L.unitSrc != null ? L.unitSrc : null, head = raw.slice(0, L.exprE);
    const withUnit = (h, u) => h + (u ? ' [' + u + ']' : '');
    if (part === 'name') code = withUnit(raw.slice(0, L.nameS) + val + raw.slice(L.nameE, L.exprE), curUnit);
    else if (part === 'expr') code = withUnit(raw.slice(0, L.exprS) + val.trim(), curUnit);
    else if (part === 'unit') code = withUnit(head, val.replace(/^\s*\[|\]\s*$/g, '').trim());
    else if (part === 'com') tail = val.trim() ? '% ' + val.trim() : '';
    if (!tail) return code.trimEnd();
    return (L.cs > 0 && code.length + 2 <= L.cs ? code.padEnd(L.cs) : code.trimEnd() + '  ') + tail;
  }
  const NOT_EXPR = new Set(['kind', 'signs', 'shape', 'op', 'mode', 'init', 'extrap', 'n']);     // options of the blocks, not expressions
  /** A part of a line edited in the list. A new name replaces the old one in the other lines, in the blocks and in the sweep. */
  function editLine(i, part, val) {
    const A = app(), s = S(), pm = A.run.pm, L = pm.Ls[i];
    if (!L) return;
    const ls = m_text().split('\n');
    if (part === 'name') {
      const nn = val.trim().replace(/µ/g, 'μ'), old = L.name;
      if (!nn || nn === old) return;
      const everywhere = BQ.expr.RE_NAME.test(nn) && !pm.defs.has(nn) && !P.RESERVED[nn] && !BQ.expr.FN[nn] && pm.defs.get(old) === L;
      const IDC = BQ.expr.IDC, re = new RegExp('(^|[^' + IDC + '0-9])' + old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![' + IDC + '0-9])', 'g'), rep = (x) => x.replace(/µ/g, 'μ').replace(re, '$1' + nn);
      A.edit(t('act_rename', old, nn), (m) => {
        if (everywhere) {
          pm.Ls.forEach((Q, j) => { if (j !== i && Q.kind === 'assign' && Q.exprS != null && Q.exprE != null && re.test(Q.raw.slice(Q.exprS, Q.exprE).replace(/µ/g, 'μ'))) ls[j] = Q.raw.slice(0, Q.exprS) + rep(Q.raw.slice(Q.exprS, Q.exprE)) + Q.raw.slice(Q.exprE); re.lastIndex = 0; });
          for (const b of m.blocks) for (const k in b.p) if (typeof b.p[k] === 'string' && (b.type === 'sub' || !NOT_EXPR.has(k)) && !(k === 'rv' && BQ.blocks.ownName(b) === old)) { re.lastIndex = 0; if (re.test(b.p[k].replace(/µ/g, 'μ'))) b.p[k] = rep(b.p[k]); re.lastIndex = 0; }
          const k = A.curDef();
          for (const w of m.sweep ? [m.sweep].concat(m.sweep.more || []) : []) { const box = w.box ? BQ.sub.boxAt(s.root, w.box.split('/')) : null; if (w.key === old && (box ? box.def : null) === k) w.key = nn; }
          if (k) BQ.sub.renameValue(s.root, k, old, nn);           // (the boxes keep the value they had for it)
        }
        ls[i] = lineWith(L, 'name', nn);
        m.params = ls.join('\n');
      }, null, { hard: true });
      return;
    }
    const nl = lineWith(L, part, val);
    if (nl === L.raw) return;
    if (part === 'sec' && !nl) ls.splice(i, 1); else ls[i] = nl;
    A.edit(t('act_editparam', L.name || t('ed_line', i + 1)), (m) => { m.params = ls.join('\n'); }, null, { hard: true });
  }
  panel.tabs.params = () => {
    const A = app(), s = S(), run = A.run, pm = run.pm, view = panel.paramView(), users = panel.users(pm), edS = s.ed;
    const phone = body.clientWidth < 600;
    const tools = `<div class="ptool"><div class="seg sm"><button data-pview="liste" class="${view === 'liste' ? 'on' : ''}">${esc(t('p_list'))}</button><button data-pview="texte" class="${view === 'texte' ? 'on' : ''}">${esc(t('p_text'))}</button></div><span class="grow"></span>
      ${view === 'texte' ? `<button class="tbtn${edS.greek ? ' on' : ''}" data-pact="greek" title="${esc(t('p_greek'))}">αβ</button><button class="tbtn${edS.help ? ' on' : ''}" data-pact="help" title="${esc(t('p_help'))}" aria-label="${esc(t('p_help'))}" aria-expanded="${!!edS.help}">?</button>` : ''}${BQ.physdata.button()}${BQ.eqtool.button()}<button class="tbtn" data-pact="copy" title="${esc(t('copy'))}" aria-label="${esc(t('copy'))}">⧉</button></div>`;
    const missing = run.errors.filter((e) => e.code === 'undef' && e.param && !pm.defs.has(e.args[0]));
    const banners = `<div data-live="banners">${[...new Map(missing.map((e) => [e.args[0], e])).values()].map((e) => `<div class="banner"><span>${esc(t('p_missing', panel.blockLabel(A.block(e.block)), e.args[0]))}</span><button class="fix" data-addparam="${esc(e.args[0])}">${esc(t('fix_add', e.args[0] + ' = 1'))}</button></div>`).join('')}</div>`;
    const status = pm.nErr ? ['err', '✕ ' + t('st_nerr', pm.nErr)] : pm.nWarn ? ['warn', '⚠ ' + t('st_nwarn', pm.nWarn)] : ['', '✓ ' + t('st_nparams', pm.defs.size)];
    const stat = `<div class="pstat ${status[0]}" data-live="pstat"><span class="d"></span><span>${esc(status[1])}</span></div>`;
    const swcard = (run.sws || []).filter((w) => w.box === s.path.join('/')).map((w) => panel.swCard(run, w, true)).join('') + panel.swTotal(run);
    if (view === 'liste') return tools + banners + `<div class="lview">${listHTML(run, phone)}</div>` + (run.sw ? '' : '') + stat;
    const caret = TE.lineCol(m_text(), Math.min(edS.caret || 0, m_text().length));
    const cur = pm.Ls[caret.line], focusName = cur && cur.kind === 'assign' ? cur.name : null, names = new Set(pm.defs.keys());
    const rows = pm.Ls.map((L) => ({ html: TE.paramLineHTML(L, names, typingOn(L)), gut: gutterRow(L, run, users, phone), err: L.errs.length > 0 && !typingOn(L), cur: L.i === caret.line, dep: !!(focusName && L.deps && L.deps.has(focusName) && L.name !== focusName) }));
    const [icls, ihtml] = infoHTML(run, users, caret.line);
    const greek = `<div class="gstrip${edS.greek ? ' on' : ''}" data-live="gstrip">${edS.greek ? TE.GREEK.map((g) => `<button class="gk" data-greek="${g[0]}" title="${g[1]}"><b>${g[0]}</b><span>${g[1]}</span></button>`).join('') + `<span class="ghint">${esc(t('p_greekhint'))}</span>` : ''}</div>`;
    const touch = window.innerWidth < 900 || (window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
    const help = `<div class="help${edS.help ? ' on' : ''}" data-live="phelp">${edS.help ? helpHTML(touch) : ''}</div>`;
    const keys = touch ? `<div class="acc" data-live="acc">${edS.greekRow ? `<button class="key w on" data-pact="accsym">=[ ]</button>` + TE.GREEK.map((g) => `<button class="key g" data-greek="${g[0]}"><b>${g[0]}</b><span>${g[1]}</span></button>`).join('') : `<button class="key w" data-pact="accgr">αβ</button>` + ['=', '[ ]', '( )', ';', '*', '/', '^', '.', '%', '-', '+'].map((k) => `<button class="key" data-key="${k}">${k}</button>`).join('')}</div>` : '';
    const comp = edS.comp && edS.compFor === 'params' ? edS.comp : null;
    return tools + greek + help + `<div class="tview">${TE.html({ id: 'params', text: m_text(), rows, label: t('tab_params') })}${keys}</div>`
      + banners + `<div class="${icls}" data-live="pinfo">${ihtml}</div>` + swcard + stat
      + `<div class="pop${comp ? ' on' : ''}" data-live="pop">${comp ? TE.popupHTML(comp, edS.compSel || 0, t) : ''}</div>`;
  };
  const m_text = () => S().model.params;
  panel.texts = () => { const o = { params: m_text() }; const b = app().selBlock(); if (b && b.type === 'ss') o.ss = b.p.mode === 'lin' ? b.p.lin : b.p.nl; if (b && b.type === 'src' && b.p.kind === 'formule') o.fx = b.p.fx; return o; };
  function placePop() {
    const pop = body.querySelector('.pop.on'), edS = S().ed;
    if (!pop || !edS.comp) return;
    const w = body.querySelector(`.edwrap[data-ed="${edS.compFor}"]`);
    if (w) TE.placePopup(pop, w, body, w.querySelector('.ta').value, edS.comp.from);
  }
  panel.placePop = placePop;
  panel.after.params = placePop;
  /** names offered by the completion in the parameters text */
  panel.compNames = () => { const pm = app().run.pm; return [...pm.defs.values()].map((L) => { const v = pm.vals.get(L.name); let val = ''; if (v && !v.m) { const d = P.dispVal(L, v); val = BQ.fmtC(d.x) + ' ' + d.u; } else if (v) val = v.r + '×' + v.c; return { name: L.name, desc: L.comment || '', val }; }); };
  function updateComp(ta, id) {
    const edS = S().ed;
    const names = id === 'params' ? panel.compNames() : panel.compNames().concat((panel.extraNames ? panel.extraNames(id) : []));
    edS.comp = document.activeElement === ta ? TE.complete(ta.value, ta.selectionStart, names, { lang: BQ.langIndex(), recent: edS.recentUnits, units: id !== 'fx', anywhere: id === 'fx' }) : null;
    edS.compFor = id;
    if (!edS.comp || (edS.compSel || 0) >= edS.comp.items.length) edS.compSel = 0;
  }
  panel.updateComp = updateComp;
  function setParams(text, label, key, caret) {
    const A = app(), s = S();
    A.edit(label, (m) => { m.params = text; }, key);
    if (caret != null) { s.ed.caret = caret; const ta = body.querySelector('[data-edta="params"]'); if (ta && document.activeElement === ta) ta.setSelectionRange(caret, caret); panel.render({ soft: true }); }
  }
  panel.setParams = setParams;
  function insertAtCaret(ins, back) {
    const s = S(), ta = body.querySelector('[data-edta="params"]');
    const p = ta ? ta.selectionStart : (s.ed.caret || 0), p2 = ta ? ta.selectionEnd : p, txt = m_text();
    const nt = txt.slice(0, p) + ins + txt.slice(p2);
    if (ta) { ta.value = nt; ta.focus(); ta.setSelectionRange(p + ins.length - (back || 0), p + ins.length - (back || 0)); }
    s.ed.caret = p + ins.length - (back || 0);
    setParams(nt, t('act_type'), 'type:params');
  }
  /** box: the ids of the boxes that lead to the one whose value is swept, joined by « / » ('' on the diagram itself) */
  function toggleSweep(name, box) {
    box = box == null ? S().path.join('/') : box;
    const A = app(), m = S().root, list = SR.sweepList(m), at = list.findIndex((q) => q.key === name && (q.box || '') === box), q = A.sweepOf(A.run, { key: name, box }), L = q && q.L;
    if (at < 0 && list.length >= SR.MAXP) { A.toast(t('sw_max', SR.MAXP)); return; }
    A.edit(t('act_sweep'), () => {
      if (at >= 0) { SR.sweepDrop(m, at); S().hi = null; return; }
      if (!L || !L.isNum) return;
      // (its number of values is not written: 8 alone, fewer with other parameters — js/simrun.js, autoN)
      const v = q.at, sw = { key: name, mode: 'plage', n: 8, log: false };
      if (box) sw.box = box;
      if (v > 0) { sw.from = +(v / 4).toPrecision(3); sw.to = +(v * 2).toPrecision(3); } else if (v < 0) { sw.from = +(v * 2).toPrecision(3); sw.to = +(v / 4).toPrecision(3); } else { sw.from = -1; sw.to = 1; }
      sw.txt = [v / 2, v, 2 * v].map((x) => BQ.fmt(x)).join(' ; ');
      if (!list.length) { for (const k of ['box', 'nu', 'more']) delete m.sweep[k]; Object.assign(m.sweep, sw, { on: true }); } else m.sweep.more = (m.sweep.more || []).concat([sw]);
      S().hi = null;
    }, null, { hard: true });
  }
  panel.toggleSweep = toggleSweep;
  panel.on('click', (e) => {
    const A = app(), s = S(), q = (sel) => e.target.closest(sel);
    let el;
    if ((el = q('.lupop [data-udom]'))) { s.ed.unitDom = el.dataset.udom || null; panel.render({ soft: true }); return true; }
    if ((el = q('.lupop [data-usym]'))) {
      // the unit chosen goes into the field, then into the line (the field keeps the focus until then: its own text must not come back)
      const u = el.dataset.usym, i = s.ed.lunit, f = body.querySelector(`[data-lf="unit:${i}"]`);
      s.ed.recentUnits = [u].concat((s.ed.recentUnits || []).filter((x) => x !== u)).slice(0, 6); s.ed.lunit = null;
      if (f) { f.value = u; f.blur(); }
      if (i != null) editLine(i, 'unit', u);
      panel.render();
      return true;
    }
    if ((el = q('[data-pview]'))) { s.paramView = el.dataset.pview; try { localStorage.setItem('bq.pview', s.paramView); } catch (err) { /* */ } panel.render(); return true; }
    if ((el = q('[data-sweep]'))) { toggleSweep(el.dataset.sweep, el.dataset.swbox); return true; }
    if ((el = q('[data-swmode]'))) { A.edit(t('act_sweepcfg'), () => { const sw = SR.sweepList(s.root)[+el.dataset.swi || 0]; if (sw) sw.mode = el.dataset.swmode; s.hi = null; }, null, { hard: true }); return true; }
    if ((el = q('[data-fix]'))) {
      const [i, w] = el.dataset.fix.split(':'), L = A.run.pm.Ls[+i], f = (w === 'w' ? L.warns[0] : L.errs[0]).fix, ls = m_text().split('\n');
      if (f.kind === 'del') ls.splice(+i, 1); else if (f.kind === 'insert') ls.splice(Math.max(0, A.run.pm.Ls.findIndex((x) => x.kind === 'assign')), 0, f.line); else ls[+i] = f.newLine;
      s.ed.typing = null;
      setParams(ls.join('\n'), t('act_fix'));
      return true;
    }
    if ((el = q('[data-lfe]'))) { s.ed.lf = el.dataset.lfe; panel.render(); const f = body.querySelector('input.lname'); if (f) { f.focus(); f.select(); } return true; }
    if ((el = q('[data-pdel]'))) {
      // the line goes away (Ctrl+Z brings it back); a sweep of that parameter stops with it
      const i = +el.dataset.pdel, L = A.run.pm.Ls[i], ls = m_text().split('\n');
      if (!L || i >= ls.length) return true;
      ls.splice(i, 1); s.ed.typing = null;
      A.edit(t('act_delparam', L.name || '?'), (m) => { m.params = ls.join('\n'); const k = SR.sweepList(s.root).findIndex((q) => q.key === L.name && (q.box || '') === s.path.join('/')); if (k >= 0) { SR.sweepDrop(s.root, k); s.hi = null; } }, null, { hard: true });
      A.toast(t('p_deleted', L.name ? D.dispName(L.name) : t('ed_line', i + 1)));
      return true;
    }
    if ((el = q('[data-addparam]'))) { setParams((m_text().replace(/\s*$/, '') + '\n' + el.dataset.addparam + ' = 1').trimStart(), t('fix_add', el.dataset.addparam)); return true; }
    if ((el = q('[data-goto]'))) { const p = TE.posOf(m_text(), +el.dataset.goto, 0); s.ed.caret = p; const ta = body.querySelector('[data-edta="params"]'); if (ta) { ta.focus(); ta.setSelectionRange(p, p); } panel.render({ soft: true }); return true; }
    if ((el = q('[data-selflat]'))) { A.jump(el.dataset.selflat); return true; }
    if ((el = q('[data-selblock]'))) { A.select({ b: el.dataset.selblock }); return true; }
    if ((el = q('[data-greek]'))) { if (s.tab === 'params') { insertAtCaret(el.dataset.greek); return true; } }
    if ((el = q('[data-key]'))) { const k = el.dataset.key; insertAtCaret(k === '[ ]' ? '[]' : k === '( )' ? '()' : k === '=' ? ' = ' : k, k === '[ ]' || k === '( )' ? 1 : 0); return true; }
    if ((el = q('.pop [data-ci]'))) { acceptComp(+el.dataset.ci); return true; }
    if ((el = q('[data-pact]'))) {
      const a = el.dataset.pact;
      if (a === 'greek') s.ed.greek = !s.ed.greek;
      else if (a === 'help') s.ed.help = !s.ed.help;
      else if (a === 'accgr' || a === 'accsym') s.ed.greekRow = a === 'accgr';
      else if (a === 'copy') { try { navigator.clipboard.writeText(m_text()); } catch (err) { /* */ } A.toast(t('copied')); }
      else if (a === 'swoff') { A.edit(t('act_sweep'), () => { SR.sweepDrop(s.root, +el.dataset.swi || 0); s.hi = null; }, null, { hard: true }); return true; }
      else if (a === 'swoffall') { A.edit(t('act_sweep'), () => { while (SR.sweepList(s.root).length) SR.sweepDrop(s.root, 0); s.hi = null; }, null, { hard: true }); return true; }
      else if (a === 'swgo') { A.simulate(); return true; }
      else if (a === 'add') {
        let k = 1; while (A.run.pm.defs.has('p' + k)) k++;
        const txt = (m_text().replace(/\s*$/, '') + '\np' + k + ' = 1').trimStart();
        if (panel.paramView() === 'liste') s.ed.lf = 'name:' + (txt.split('\n').length - 1);                // its name is asked for at once
        setParams(txt, t('p_add'));
        const f = body.querySelector('input.lname'); if (f) { f.focus(); f.select(); f.scrollIntoView({ block: 'nearest' }); }
        return true;
      }
      panel.render();
      return true;
    }
  });
  function acceptComp(k) {
    const s = S(), edS = s.ed, id = edS.compFor, ta = body.querySelector(`[data-edta="${id}"]`);
    if (!edS.comp || !ta) return;
    const it = edS.comp.items[k == null ? edS.compSel || 0 : k], r = TE.accept(ta.value, edS.comp, k == null ? edS.compSel || 0 : k);
    if (!r) return;
    if (edS.comp.kind === 'unit') edS.recentUnits = [it.ins].concat((edS.recentUnits || []).filter((x) => x !== it.ins)).slice(0, 6);
    ta.value = r.text; ta.focus(); ta.setSelectionRange(r.caret, r.caret);
    edS.comp = null; edS.caret = r.caret;
    ta.dispatchEvent(new CustomEvent('bq-accept', { bubbles: true }));
    if (id === 'params') app().edit(t('act_complete'), (m) => { m.params = r.text; });
    else if (panel.setText) panel.setText(id, r.text, t('act_complete'));
  }
  panel.on('mousedown', (e) => { if (e.target.closest('.pop .it, .gk, .key')) { e.preventDefault(); return true; } });
  /** The list of units that answer what is being typed (domains on top), for the block editor and the list of parameters. */
  panel.unitList = () => {
    const edS = S().ed, li = BQ.langIndex(), list = BQ.units.search(edS.unitQ == null ? '' : edS.unitQ, { lang: li, dom: edS.unitDom || null, recent: edS.recentUnits, limit: 8 });
    return `<div class="udoms">${[null, ...BQ.units.DOMAINS].map((d) => `<button data-udom="${d || ''}" class="${(edS.unitDom || null) === d ? 'on' : ''}">${esc(t('dom_' + (d || 'all')))}</button>`).join('')}</div>`
      + (list.length ? list.map((u) => `<button class="uit" data-usym="${esc(u.sym)}"><b>${esc(u.sym)}</b><span>${esc(u.name[li])} · ${esc(u.mag[li])}</span><em>${u.ds && u.ds !== u.sym ? '= ' + esc(u.ds) : ''}</em></button>`).join('') : `<div class="muted small">${esc(t('unit_none'))}</div>`);
  };
  const lunitOf = (el) => { const m = el && el.dataset && /^unit:(\d+)$/.exec(el.dataset.lf || ''); return m ? +m[1] : null; };
  panel.on('focusin', (e) => { const i = lunitOf(e.target); if (i == null || S().tab !== 'params') return; const s = S(); s.ed.lunit = i; s.ed.unitQ = ''; panel.render({ soft: true }); return true; });
  panel.on('focusout', (e) => { if (lunitOf(e.target) == null) return; setTimeout(() => { const s = S(); if (s.ed.lunit != null && lunitOf(document.activeElement) == null) { s.ed.lunit = null; panel.render({ soft: true }); } }, 160); });
  panel.on('input', (e) => {
    const A = app(), s = S(), el = e.target;
    if (lunitOf(el) != null) { s.ed.lunit = lunitOf(el); s.ed.unitQ = el.value; panel.render({ soft: true }); return true; }
    if (el.dataset.edta === 'params') {
      const line = TE.lineCol(el.value, el.selectionStart).line;
      s.ed.caret = el.selectionStart; s.ed.compSel = 0;
      s.ed.typing = { line, until: Date.now() + 1000 };
      clearTimeout(s.ed.typingT);
      s.ed.typingT = setTimeout(() => { s.ed.typing = null; panel.render({ soft: true }); }, 1040);
      updateComp(el, 'params');
      A.edit(t('act_type'), (m) => { m.params = el.value; }, 'type:params:' + line);
      return true;
    }
    if (el.dataset.hl) {
      A.setHighlight(+el.value, el.dataset.hd == null ? null : +el.dataset.hd);
      return true;
    }
  });
  panel.on('change', (e) => {
    const A = app(), s = S(), el = e.target;
    if (el.dataset.lit) { A.endGesture(); return true; }
    if (el.dataset.litn) {
      const txt = el.value.trim(), i = +el.dataset.litn, num = /^[-+]?(\d+([.,]\d*)?|[.,]\d+)(e[-+]?\d+)?$/i.test(txt), v = parseFloat(txt.replace(',', '.'));
      el.blur();
      if (num && isFinite(v)) A.edit(t('act_value', A.run.pm.Ls[i].name), (m) => { m.params = P.setLiteral(A.run.pm, i, v, null); }, null, { hard: true });
      else if (txt) editLine(i, 'expr', txt);                                    // an expression: the line becomes a computed one
      else panel.render();
      return true;
    }
    if (el.dataset.lf) { const [part, i] = el.dataset.lf.split(':'); s.ed.lf = null; editLine(+i, part, el.value); panel.render(); return true; }
    if (el.dataset.swlog) { A.edit(t('act_sweepcfg'), () => { const sw = SR.sweepList(s.root)[+el.dataset.swi || 0]; if (sw) sw.log = el.checked; s.hi = null; }, null, { hard: true }); return true; }
    if (el.dataset.swf) {
      A.edit(t('act_sweepcfg'), () => {
        const sw = SR.sweepList(s.root)[+el.dataset.swi || 0], f = el.dataset.swf;
        if (!sw) return;
        if (f === 'txt') sw.txt = el.value;
        else { const v = parseFloat(el.value.replace(',', '.')); if (isFinite(v)) { if (f === 'n') { sw.n = Math.max(2, Math.min(20, Math.round(v))); sw.nu = true; } else sw[f] = v; } }
        s.hi = null;
      }, null, { hard: true });
      el.blur();
      return true;
    }
  });
  const caretMoved = (el, id) => {
    const s = S(), ty = s.ed.typing;
    s.ed.caret = el.selectionStart;
    if (ty && id === 'params' && TE.lineCol(el.value, el.selectionStart).line !== ty.line) s.ed.typing = null;
    updateComp(el, id);
    panel.render({ soft: true });
  };
  panel.on('keyup', (e) => { const id = e.target.dataset && e.target.dataset.edta; if (id && !['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key) || (id && !S().ed.comp)) { caretMoved(e.target, id); return true; } });
  panel.on('click', (e) => { const id = e.target.dataset && e.target.dataset.edta; if (id) { caretMoved(e.target, id); return true; } });
  panel.on('focusout', (e) => { if (e.target.dataset && e.target.dataset.edta) setTimeout(() => { if (!body.contains(document.activeElement) || !document.activeElement.dataset.edta) { S().ed.comp = null; panel.render({ soft: true }); } }, 160); });
  panel.on('keydown', (e) => {
    const lf = e.target.dataset && (e.target.dataset.lf || e.target.dataset.litn != null && 'litn');
    if (lf && e.key === 'Enter') { e.preventDefault(); e.target.blur(); return true; }
    if (lf && e.key === 'Escape') { e.stopPropagation(); e.target.value = e.target.defaultValue; S().ed.lf = null; e.target.blur(); panel.render(); return true; }
    return false;
  });
  panel.on('focusout', (e) => { if (e.target.classList && e.target.classList.contains('lname')) setTimeout(() => { if (S().ed.lf && !body.querySelector('input.lname:focus')) { S().ed.lf = null; panel.render(); } }, 0); });
  panel.on('keydown', (e) => {
    const edS = S().ed, id = e.target.dataset && e.target.dataset.edta;
    if (!id) return;
    if (edS.comp && edS.compFor === id) {
      const n = edS.comp.items.length;
      if (e.key === 'ArrowDown') { e.preventDefault(); edS.compSel = ((edS.compSel || 0) + 1) % n; panel.render({ soft: true }); return true; }
      if (e.key === 'ArrowUp') { e.preventDefault(); edS.compSel = ((edS.compSel || 0) + n - 1) % n; panel.render({ soft: true }); return true; }
      if ((e.key === 'Enter' || e.key === 'Tab') && n) { e.preventDefault(); acceptComp(); return true; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); edS.comp = null; panel.render({ soft: true }); return true; }
    }
    if (e.key === 'Tab') { e.preventDefault(); const ta = e.target, p = ta.selectionStart; ta.setRangeText('  ', p, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); return true; }
  });
  // Alt + drag on a number of the text: the value follows the mouse
  panel.on('mousedown', (e) => {
    const ta = e.target;
    if (!e.altKey || ta.dataset.edta !== 'params') return;
    const A = app(), w = ta.closest('.edwrap'), { cw, lh } = TE.metrics(w), r = ta.getBoundingClientRect();
    const col = Math.floor((e.clientX - r.left + ta.scrollLeft - 10) / cw), L = A.run.pm.Ls[Math.floor((e.clientY - r.top + ta.scrollTop - 8) / lh)];
    if (!L || !L.isNum || col < L.numS - 1 || col > L.numE) return;
    e.preventDefault();
    const decs = (L.raw.slice(L.numS, L.numE).split('.')[1] || '').length, step = decs ? Math.pow(10, -decs) : Math.abs(L.numVal) >= 10 ? 1 : 0.1, x0 = e.clientX, v0 = L.numVal, i = L.i;
    A.checkpoint(t('act_scrub', L.name));
    document.body.style.cursor = 'ew-resize';
    const mv = (ev) => { let nv = v0 + Math.round((ev.clientX - x0) / 4) * step; if (v0 > 0 && nv <= 0) nv = step; nv = +nv.toFixed(6); if (nv !== A.run.pm.Ls[i].numVal) { S().model.params = P.setLiteral(A.run.pm, i, nv, step); A.changed(); } };
    const up = () => { document.body.style.cursor = ''; document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    return true;
  });

  // ---------------------------------------------------------------------------------------------------
  // Simulation
  // ---------------------------------------------------------------------------------------------------
  /** What « steps », « events » and the four methods mean, for a student who meets them for the first time. */
  function simHelp() {
    const sec = (k, body) => `<h3>${esc(t('sh_' + k))}</h3>${body}`, p = (k) => `<p>${esc(t(k))}</p>`;
    const meth = (k) => `<div class="shm"><b>${esc(t('meth_' + k))}</b><p>${esc(t('sh_' + k))}</p><p class="pro"><i>+</i> ${esc(t('sh_' + k + '_pro'))}</p><p class="con"><i>−</i> ${esc(t('sh_' + k + '_con'))}</p></div>`;
    app().modal(`<div class="mhead"><h2>${esc(t('sh_title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="✕">${BQ.X}</button></div>
      <div class="shelp">${sec('steps', p('sh_steps_1') + p('sh_steps_2'))}${sec('events', p('sh_events_1') + p('sh_events_2'))}${sec('loops', p('sh_loops_1') + p('sh_loops_2'))}
      ${sec('methods', meth('auto') + meth('radau') + meth('rk4') + meth('euler') + p('sh_methods_tip'))}${sec('dt', p('sh_dt_1'))}</div>`);
  }
  /** The method « Automatic » has taken: one, or both with their steps */
  panel.methodUsed = (run) => {
    const q = run.res.stats, im = q.implicit || 0, ex = q.steps - im;
    return !run.sys.nx ? t('sim_used0') : !im ? t('sim_usedx') : ex <= 0 ? t('sim_usedi') : t('sim_used2', ex, im);
  };
  panel.tabs.sim = () => {
    const A = app(), m = S().model, run = A.run, res = run.res, opt = run.opt;
    const meth = ['auto', 'radau', 'rk4', 'euler'].map((k) => `<button data-method="${k}" class="${m.sim.method === k ? 'on' : ''}">${esc(t('meth_' + k))}</button>`).join('');
    let dyn = '';
    if (run.dyn && run.dyn.eig) {
      const d = run.dyn, md = BQ.engine.modes(d.eig), n = d.A.length;
      const mat = n <= 6 ? `<table class="mat"><tr><th></th>${d.states.map((x) => `<th>${D.nameHTML(x || '·')}</th>`).join('')}</tr>${d.A.map((r, i) => `<tr><th>${D.nameHTML(d.states[i] || '·')}′</th>${r.map((v) => `<td>${esc(BQ.fmt(Math.abs(v) < 1e-12 ? 0 : v, 4))}</td>`).join('')}</tr>`).join('')}</table>` : `<p class="muted">${n} × ${n}</p>`;
      const open = !!S().ed.dynOpen;
      // (folded at first: eigenvalues and the matrix A are for who asks for them)
      dyn = `<div class="card fold${open ? ' open' : ''}"><button class="foldh" data-fold="dyn" aria-expanded="${open}"><i>▸</i><b>${esc(t('dyn_title'))}</b><span class="muted">${esc(t('dyn_sub'))}</span></button>${!open ? '</div>' : `<p class="muted">${esc(t(d.eq ? 'dyn_eq' : 'dyn_noeq'))}</p>
        <div class="kv"><span>${esc(t('dyn_states'))}</span><b>${d.states.map((x, i) => D.nameHTML(x || 'x' + (i + 1)) + ' = ' + esc(BQ.fmt(Math.abs(d.x[i]) < 1e-9 * (1 + Math.max(...d.x.map(Math.abs))) ? 0 : d.x[i], 4))).join(' · ')}</b></div>
        <h4>${esc(t('dyn_A'))}</h4>${mat}<h4>${esc(t('dyn_eig'))}</h4>
        ${md.map((q) => (q.kind === 'pair' ? `<div class="eig"><b>λ = ${esc(BQ.fmt(q.re, 4))} ± ${esc(BQ.fmt(q.im, 4))} j</b><span>${esc(t('dyn_pair', BQ.fmt(q.w0, 4), BQ.fmt(q.xi, 3), BQ.fmt(q.f, 3)))}${q.re < 0 ? ' · τ = ' + esc(BQ.fmt(q.tau, 3)) + ' s' : ''}</span></div>`
          : `<div class="eig"><b>λ = ${esc(BQ.fmt(q.re, 4))}</b><span>${q.re < 0 ? 'τ = ' + esc(BQ.fmt(q.tau, 3)) + ' s' : q.re > 0 ? esc(t('dyn_unstable')) : esc(t('dyn_integr'))}</span></div>`)).join('')}
        ${md.some((q) => q.re > 1e-9) ? `<p class="warnp">${esc(t('dyn_unstable_long'))}</p>` : ''}</div>`}`;
    }
    const errs = run.errors.map((e) => `<button class="errrow" data-sel${e.flat ? 'flat' : 'block'}="${esc(e.flat || e.block || '')}">✕ ${e.block && A.block(e.block) ? '<b>' + esc(panel.blockLabel(A.block(e.block))) + '</b> : ' : ''}${esc(A.errText(e))}</button>`).join('')
      + (res && res.error ? `<button class="errrow" data-sel${res.error.flat ? 'flat' : 'block'}="${esc(res.error.flat || res.error.block || '')}">✕ ${esc(t('err_run_' + res.error.code, BQ.fmt(res.error.t, 4)))}</button>` : '')
      + (res && res.stopped ? `<button class="errrow info" data-sel${res.stopped.flat ? 'flat' : 'block'}="${esc(res.stopped.flat || res.stopped.block)}">■ ${res.stopped.why ? A.stopHTML(t('st_resets_by', BQ.fmt(res.stopped.t, 4), A.stopName(res.stopped)), res.stopped) : esc(t('st_stopped_by', BQ.fmt(res.stopped.t, 4)))}</button>` : '')
      + (res && !run.errors.length ? res.warnings.map((w) => `<button class="errrow warn" data-sel${w.flat ? 'flat' : 'block'}="${esc(w.flat || w.block || '')}">⚠ ${esc(A.warnText(w))}</button>`).join('') : '');
    return `<div class="simtab">
      <div data-live="simerr">${errs}</div>
      <div class="row3"><label>${esc(t('sim_tend'))}</label>${BQ.parampick.wrap(`<input class="fld" data-k="sim-tEnd" data-sim="tEnd" value="${esc(m.sim.tEnd)}">`, 's')}<span class="un">s</span></div>
      <div class="row3"><label>${esc(t('sim_dt'))}</label>${BQ.parampick.wrap(`<input class="fld" data-k="sim-dt" data-sim="dt" value="${esc(m.sim.dt || '')}" placeholder="${esc(t('sim_dtauto'))}" inputmode="decimal">`, 's')}<span class="un">s</span></div>
      <p class="muted small" data-live="simdt">${res && res.dt ? esc(t('sim_dtnote', BQ.fmt(res.dt, 4), res.t.length)) + (opt.dt > 0 && Math.abs(res.dt - opt.dt) > 1e-9 * opt.dt ? ' ' + esc(t('sim_dtclamp')) : '') : esc(t('sim_dtwhy'))}</p>
      <div data-live="simts">${BQ.blocks.usesTs(run.flat) ? `<div class="row3"><label>${esc(t('ts_lab'))}</label>${BQ.parampick.wrap(`<input class="fld" data-k="sim-Ts" data-sim="Ts" value="${esc(m.sim.Ts == null ? '' : m.sim.Ts)}" placeholder="0.1">`, 's')}<span class="un">s</span></div>
        <div class="row3"><label>${esc(t('sim_xk'))}</label><div class="seg sm"><button data-simxk="0" class="${m.sim.xk ? '' : 'on'}">${esc(t('sim_xk_t'))}</button><button data-simxk="1" class="${m.sim.xk ? 'on' : ''}">${esc(t('sim_xk_k'))}</button></div><span></span></div>${m.sim.xk ? `<p class="muted small">${esc(t('sim_xk_note'))}</p>` : ''}` : ''}</div>
      <div class="row3"><label>${esc(t('sim_method'))} <button class="qm" data-simhelp="1" title="${esc(t('sh_title'))}" aria-label="${esc(t('sh_title'))}">?</button></label><div class="seg sm" data-live="meth">${meth}</div><span></span></div>
      <div data-live="simh">${m.sim.method === 'rk4' || m.sim.method === 'euler' ? `<div class="row3"><label>${esc(t('sim_h'))}</label>${BQ.parampick.wrap(`<input class="fld" data-k="sim-h" data-sim="h" value="${esc(m.sim.h)}">`, 's')}<span class="un">s</span></div><p class="muted small">${esc(t('sim_hnote'))}</p>` : `${m.sim.method === 'auto' && res ? `<div class="kv"><span>${esc(t('sim_used'))}</span><b>${esc(panel.methodUsed(run))}</b></div>` : ''}<p class="muted small">${esc(m.sim.method === 'radau' ? t('sim_radaunote') : res && res.stats.implicit ? t('sim_stiff') : t('sim_autonote'))}</p>`}</div>
      <div class="kv" data-live="simstats">${res ? `<span>${esc(t('sim_stats'))}</span><b>${esc(t('sim_statsv', res.stats.steps, t(res.events.length === 1 ? 'sim_ev1' : 'sim_evn', res.events.length), BQ.fmt(run.ms, 2)))}</b>` : ''}</div>
      <div class="kv" data-live="simloops">${res && res.stats.loopSolves ? `<span>${esc(t('sim_loops'))}</span><b>${esc(t(run.sys.loops.length === 1 ? 'sim_loopv1' : 'sim_loopvn', run.sys.loops.length, BQ.fmt(res.stats.loopIters / res.stats.loopSolves, 2)))}</b>` : ''}</div>
      <div data-live="dyn">${dyn}</div>
      <div class="card"><h3>${esc(t('sim_export'))}</h3><div class="btnrow"><button class="btn" data-act="report">${esc(t(BQ.report.shares() ? 'm_reportsh' : 'm_report'))}</button><button class="btn" data-act="csv">${esc(t('m_csv'))}</button><button class="btn" data-act="unditas"><img class="ulogo" src="unditas.svg" alt="" aria-hidden="true">${esc(t('m_unditas'))} ↗</button><button class="btn" data-act="save">${esc(t('m_save'))}</button><button class="btn" data-act="share">${esc(t('m_share'))}</button></div></div>
    </div>`;
  };
  panel.on('click', (e) => {
    const A = app(), el = e.target.closest('[data-method]');
    if (el) { A.edit(t('sim_method'), (m) => { m.sim.method = el.dataset.method; }); return true; }
    { const xk = e.target.closest('[data-simxk]'); if (xk) { A.edit(t('act_simcfg'), (m) => { m.sim.xk = xk.dataset.simxk === '1'; }); return true; } }
    if (e.target.closest('[data-fold=dyn]')) { S().ed.dynOpen = !S().ed.dynOpen; panel.render(); return true; }
    if (e.target.closest('[data-simhelp]')) { simHelp(); return true; }
    const a = e.target.closest('.simtab [data-act]');
    if (a) { A.action(a.dataset.act); return true; }
  });
  panel.on('input', (e) => { const el = e.target; if (el.dataset.sim) { app().edit(t('act_simcfg'), (m) => { m.sim[el.dataset.sim] = el.value; }, 'sim:' + el.dataset.sim); return true; } });
})(window);
