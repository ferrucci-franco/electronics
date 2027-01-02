/* The report (PDF): the circuit, the values of its components, the results, the curves and the texts of the sheet, on
 * A4 pages, in light colours whatever the theme, with the letters and the look of the handouts of the course (the
 * report of Bloquitos, js/report.js there: the same pages, css/report.css). What goes in follows the kind of sheet:
 *
 *   analog            the circuit, its components, the values at the instant shown (nodes, V, I, P, the balance, the
 *                     time constants, the Thévenin equivalent when one is asked for), every plot that is open;
 *   digital           the circuit, its parts, the truth table, the signals, the chronogram;
 *   electrotechnics   the circuit, its parts, P Q S per element and per phase, the plots shown (curves, phasors, triangles).
 *
 * The drawings are those of the app, on a canvas of their own at four pixels per point: what is on the screen is
 * what is printed. The tables are those of the panel (ui.panes), rewritten as the tables of a handout.
 *
 * The pages are built in #report, outside the app. On a computer the browser prints them (« Save as PDF »); on a phone
 * or a tablet js/share-export.js makes a PDF file for the share menu. js/paper.js opens the window that comes first
 * (title and names, notes, several circuits). */
(function (root) {
  'use strict';
  const DCS = root.DCS, BQ = root.BQ, C = DCS.comp, U = DCS.units, A = () => DCS.app, ui = () => DCS.app.ui;
  const report = BQ.report = {}, t = (k, ...a) => BQ.t(k, ...a), esc = BQ.draw.esc, $ = (q) => document.querySelector(q);
  const W = 688, PX = 4;                                    // the width of the text (px: 182 mm); pixels per point of a drawing
  const FONT = 'RpText, RpSym, Palatino, "Palatino Linotype", serif';
  const H2 = (s) => ({ sec: s }), sub = (n) => DCS.iv.subHtml(n), wrapT = (h) => String(h).replace(/\n/g, ', ');
  const name = () => { const tb = A().tabs[A().tabIdx]; return (tb && tb.name) || A().tp('title'); };

  // ---------------------------------------------------------------------------------------------------
  // The drawings
  // ---------------------------------------------------------------------------------------------------
  /** A canvas whose texts are written with the letters of the handouts, whatever letters are asked for. */
  function sheet() {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), P = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
    Object.defineProperty(g, 'font', { get() { return P.get.call(g); }, set(v) { P.set.call(g, String(v).replace(/(\d(?:\.\d+)?px)\s.*$/, '$1 ' + FONT).replace(/^600/, '700')); } });
    return cv;
  }
  const img = (cv, w, h) => `<img class="rp-img" alt="" src="${cv.toDataURL('image/png')}" style="width:${Math.round(w)}px;height:${Math.round(h)}px">`;
  function circuit() {
    const app = A(), b = app.circuitBounds(app.circuit); if (!b) return '';
    const m = 4, bw = b[2] - b[0] + 2 * m, bh = b[3] - b[1] + 2 * m, k = Math.min(24, (W + 60) / bw, 470 / bh), w = bw * k, h = bh * k;
    // (drawn at the size the circuit has in the app, then made smaller: the values keep their place beside the symbols)
    const z = Math.max(1, 20 / k), cv = sheet(), R = new DCS.render.Renderer(cv), dpr = Math.min(PX, 7000 / Math.max(w, h) / z) ;
    R.dpr = dpr / (z > 1 ? Math.sqrt(z) : 1); R.w = w * z; R.h = h * z;
    cv.width = Math.round(R.w * R.dpr); cv.height = Math.round(R.h * R.dpr);
    const st = app.stateForRender();
    const s = k * z;
    st.view = Object.assign({}, app.view, { scale: s, ox: (m - b[0]) * s, oy: (m - b[1]) * s });   // (the circuit alone: the texts of the sheet have their own section)
    st.sel = new Set(); st.hover = null; st.overlay = {}; st.hiNode = null; st.flow = null;
    st.settings = Object.assign({}, app.settings, { grid: false, animate: false });
    R.draw(st);
    return trimmed(cv, w / cv.width);
  }
  /** A picture cut to what is drawn on it: the values written around the symbols reach farther than the symbols. */
  function trimmed(cv, k) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height, D = g.getImageData(0, 0, w, h), d = D.data;
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (d[i] < 246 || d[i + 1] < 246 || d[i + 2] < 246) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    else d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 255;      // (the paper is white)
    if (x1 < 0) return '';
    g.putImageData(D, 0, 0);
    const c = document.createElement('canvas'), e = 4;
    c.width = x1 - x0 + 1 + 2 * e; c.height = y1 - y0 + 1 + 2 * e;
    const q = c.getContext('2d'); q.fillStyle = '#ffffff'; q.fillRect(0, 0, c.width, c.height); q.drawImage(cv, e - x0, e - y0);
    k *= Math.min(1, W / (c.width * k), 430 / (c.height * k));
    return img(c, c.width * k, c.height * k);
  }
  function plot(spec, w, h) {
    const cv = sheet();
    // (DCS.iv.draw takes its size from the page: here it is given)
    const px = { paper: PX, clientWidth: w, clientHeight: h, getContext: (k) => cv.getContext(k), get width() { return cv.width; }, set width(v) { cv.width = v; }, get height() { return cv.height; }, set height(v) { cv.height = v; } };
    DCS.iv.draw(px, Object.assign({}, spec, { tight: false }), null);
    return img(cv, w, h);
  }

  // ---------------------------------------------------------------------------------------------------
  // The parts: lists of pieces, put on the pages one by one
  // ---------------------------------------------------------------------------------------------------
  const table = (cls, head, rows) => ({ cls: 'rp-t ' + cls, head, rows });
  /** What is set in each component, as it is written beside its symbol, and the parameters of its model. */
  function components() {
    const app = A(), T = app.t, f = (v, u) => {
      if (v && Math.abs(v) < 1e-12) { const e = Math.floor(Math.log10(Math.abs(v)) + 1e-9), m = +(v / 10 ** e).toPrecision(3); return (m === 1 ? '' : String(m).replace('.', U.isComma() ? ',' : '.') + ' · ') + `10<sup>−${-e}</sup> ${esc(u)}`; }   // (the saturation current of a diode)
      return esc(U.format(v, u, { digits: 4, trim: true }));
    };
    const cs = app.circuit.comps.filter((c) => c.type !== 'ground' && c.type !== 'dtext').sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true }));
    const rows = cs.map((c) => {
      const Y = C.TYPES[c.type]; let v = [];
      const device = Y.props.some((p) => p.key === 'model' || p.key === 'sat');
      if (Y.valueText && !device) { try { const x = Y.valueText(c, f, T); if (x) v.push(wrapT(x)); } catch (e) { /* no value to write */ } }
      if (device || !v.length) for (const p of Y.props) {
        if (p.show && !p.show(c)) continue;
        const x = c.props[p.key], dl = 'p_d_' + p.key, lab = app.digital() && T(dl) !== dl ? T(dl) : ui().propLabel(c, p);
        if (p.key === 'model') { const k = 'model_' + x + '_short', s = T(k); v.push(s === k ? T('model_' + x) : s); }
        else if (p.key === 'pol') v.push(String(x).toUpperCase());
        else if (typeof x === 'number' && p.unit !== undefined && isFinite(x)) v.push(lab + (BQ.lang === 'fr' ? ' : ' : ': ') + (typeof p.unit === 'string' && p.unit ? f(x, p.unit) : esc(String(x).replace('.', U.isComma() ? ',' : '.'))));
      }
      return `<tr><td class="rp-n">${sub(c.name || '—')}</td><td>${T('c_' + c.type)}</td><td>${v.map((q) => `<span class="rp-kv">${q}</span>`).join('')}</td></tr>`;
    });
    return rows.length ? [H2(t('rp_comps')), table('', `<tr><th>${esc(t('rp_name'))}</th><th>${esc(t('rp_type'))}</th><th>${esc(t('rp_value'))}</th></tr>`, rows)] : [];
  }

  /** The cards of the panel as pieces of a handout: their titles, their tables, their lines « name: value ». The help
   *  texts, the buttons and the notices stay in the app; what is wrong with the circuit is kept. */
  function fromPanel(fill, skipTitle) {
    const box = document.createElement('div'), out = [];
    try { fill(box); } catch (e) { console.error('report', e); return out; }
    for (const e of box.querySelectorAll('.issue.error, .issue.warn')) out.push({ html: `<div class="rp-err">${e.firstChild ? e.firstChild.textContent : ''}</div>` });
    for (const card of box.querySelectorAll('.card')) {
      const got = [], h = card.querySelector('h3, .tri-title');
      for (const q of card.querySelectorAll('table, dl.kv')) {
        if (q.tagName === 'DL') {
          const kv = [...q.querySelectorAll('dt')].map((d) => `<span class="rp-kv">${d.innerHTML}${BQ.lang === 'fr' ? ' : ' : ': '}${d.nextElementSibling ? d.nextElementSibling.textContent : ''}</span>`);
          if (kv.length) got.push({ html: `<p class="rp-sim">${kv.join('')}</p>` });
          continue;
        }
        const clean = (tr) => { const c = tr.cloneNode(true); c.removeAttribute('class'); [...c.attributes].forEach((x) => c.removeAttribute(x.name)); c.querySelectorAll('[class], [style], [title]').forEach((e) => { const mut = e.classList.contains('muted'); e.removeAttribute('class'); e.removeAttribute('style'); e.removeAttribute('title'); if (mut) e.outerHTML = '<small>' + e.innerHTML + '</small>'; }); return c.outerHTML; };
        const trs = [...q.querySelectorAll('tr')]; if (!trs.length) continue;
        const top = q.tHead || (![...trs[0].children].some((c) => c.tagName === 'TD')) ? trs.shift() : null;
        if (trs.length) got.push(table('rp-tn', top ? clean(top) : '', trs.map(clean)));
      }
      if (!got.length) continue;
      if (h && !skipTitle) out.push({ html: `<h3>${h.innerHTML}</h3>`, keep: true });
      out.push(...got);
    }
    return out;
  }
  const timed = () => { const a = A(); return (a.sim.active && a.sim.mode() === 'tr') || (a.running() && a.instants()); };
  const instant = () => U.format(C.wave.t, 's', { digits: 3, trim: true });
  function results() {
    const app = A();
    if (app.quizHidden && app.quizHidden()) return [H2(t('rp_res')), { html: `<p>${esc(t('rp_quiz'))}</p>` }];
    const L = fromPanel((d) => ui().panes.results(d));
    if (!app.digital() && !app.power() && app.thev && !app.sim.active) L.push(...fromPanel((d) => ui().panes.thevenin(d)));
    if (!L.length) return [];
    if (!app.digital() && !app.power() && timed()) L.unshift({ html: `<p class="rp-sm">${esc(t('rp_at', instant()))}</p>`, keep: true });
    return [H2(t('rp_res'))].concat(L);
  }
  function curves() {
    const app = A(), out = [];
    for (const q of ui().plotSpecs ? ui().plotSpecs() : []) {
      // (the phasors and the triangles of an electrotechnics sheet: they draw themselves, js/pview.js)
      if (q.draw) {
        const ph = q.kind === 'ph', w = ph ? 430 : W, h = ph ? 330 : 250, cv = sheet();
        q.draw({ paper: PX, clientWidth: w, clientHeight: h, getContext: (k) => cv.getContext(k), get width() { return cv.width; }, set width(v) { cv.width = v; }, get height() { return cv.height; }, set height(v) { cv.height = v; } });
        const leg = q.names.length ? `<div class="rp-leg">${q.names.map((n) => `<span><i style="background:${n.color}"></i>${sub(n.name)}</span>`).join('')}</div>` : '';
        out.push({ html: `<div class="rp-pl">${leg}<div class="rp-diag">${img(cv, w, h)}</div></div>`, fig: esc(t(ph ? 'rp_figph' : 'rp_figtri')) });
        continue;
      }
      const nm = q.names.map((n) => sub(n.name)).join(', '), vs = q.vs === 't' ? '<i>t</i>' : sub(q.vs);
      const leg = q.names.length > 1 && !q.fam ? `<div class="rp-leg">${q.names.map((n) => `<span><i style="background:${n.color}"></i>${sub(n.name)}</span>`).join('')}</div>` : '';
      out.push({ html: `<div class="rp-pl">${leg}${plot(q.spec, W, 215)}</div>`, fig: t('rp_figvs', nm, vs) });
    }
    // the characteristics pinned over the circuit
    if (!app.digital() && !app.power() && !(app.quizHidden && app.quizHidden())) for (const m of app.monitors || []) {
      if (!m) continue;
      let S = null; try { S = DCS.iv.build(app, m.ids, { levels: m.levels, wins: m.win }); } catch (e) { S = null; }
      const q = S && S[m.idx]; if (!q || !q.series || !q.series.length) continue;
      out.push({ html: `<div class="rp-pl">${plot(q, 460, 260)}</div>`, fig: t('rp_figiv', q.titleHtml || sub(q.title || '')) });
    }
    if (app.digital() && app.circuit.chrono && app.dig.t > 0 && ui().digi.draw && !(app.quizHidden && app.quizHidden())) {
      const cv = sheet(), h = ui().digi.draw({ cv, w: W });
      if (h) out.push({ html: `<div class="rp-pl">${img(cv, W, h)}</div>`, fig: esc(t('rp_figchr')) });
    }
    return out.length ? [H2(t('rp_curves'))].concat(out) : [];
  }

  /** The texts written on the sheet. */
  function texts() {
    const TN = root.TextNote, out = [H2(t('rp_texts'))];
    for (const n of A().circuit.notes || []) {
      const title = TN.pick(n.title, BQ.lang), text = TN.pick(n.text, BQ.lang);
      if (!String(text).trim() && !String(title).trim()) continue;
      const box = document.createElement('div');
      box.innerHTML = TN.md(text);
      out.push({ cls: 'rp-box', open: `${String(title).trim() ? `<div class="rp-bt">${TN.mdInline(title)}</div>` : ''}<div class="rp-bb rp-note tn-b"></div>`, into: '.rp-bb', rows: [...box.children].map((e) => e.outerHTML) });
    }
    return out.length > 1 ? out : [];
  }

  /** The text written in the editor (js/paper.js), cut into pieces that the pages can take one by one. */
  function answers(html) {
    const box = document.createElement('div'), out = [];
    box.innerHTML = BQ.paper.sane(html);
    BQ.paper.paint(box);
    const bare = (e) => e.nodeName === 'P' && !e.textContent.trim() && !e.querySelector('.pp-eq');
    while (box.lastElementChild && bare(box.lastElementChild)) box.lastElementChild.remove();
    const piece = (e) => (e.nodeName === 'H2' ? `<h3 class="rp-a1">${e.innerHTML}</h3>` : e.nodeName === 'H3' ? `<h4 class="rp-a2">${e.innerHTML}</h4>` : e.outerHTML);
    for (const e of box.children) {
      if (e.classList.contains('pp-bx')) { while (e.lastElementChild && bare(e.lastElementChild)) e.lastElementChild.remove(); }
      if (e.classList.contains('pp-bx')) out.push({ cls: 'rp-ans', open: `<div class="pp-bx" data-c="${esc(e.dataset.c)}"></div>`, into: '.pp-bx', rows: [...e.children].map(piece) });
      else out.push({ html: `<div class="rp-ans">${piece(e)}</div>`, keep: /^H[23]$/.test(e.nodeName) });
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------------
  // The pages
  // ---------------------------------------------------------------------------------------------------
  /** o: { url, qr } — the link of the circuit, behind one word, and its QR code (report.links). */
  report.links = async () => {
    // (?report: a link that differs from the address of the page by its « # » alone is taken by the browser, when it
    //  prints, for a jump inside the document, and is not written in the PDF)
    const url = await A().shareLink(), [at, code] = url.split('#');
    // (the texts of the sheet, printed in full, may make the code too dense for a phone: it is then without them)
    const qr = await qrOf(url, 101) || await qrOf(await A().shareLink({ notes: false }), 125);
    return { url: at.split('?')[0] + '?report#' + code, qr };
  };
  async function qrOf(url, max) {
    try {
      if (!root.qrcode) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const q = root.qrcode(0, 'L'); q.addData(url, 'Byte'); q.make();
      const n = q.getModuleCount();
      if (n <= max) {                                       // (denser than that, a phone cannot read it on paper)
        let p = '';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) { let k = c; while (k < n && q.isDark(r, k)) k++; p += `M${c} ${r}h${k - c}v1h${c - k}z`; c = k; }
        return { n, svg: `<svg class="rp-qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path d="${p}" fill="#000000"/></svg>` };
      }
    } catch (e) { /* no code: the link is there */ }
    return null;
  }
  report.build = (o) => {
    o = o || {};
    const app = A(), host = $('#report'), title0 = name();
    if (!o.more) host.innerHTML = '';
    const pages = [...host.querySelectorAll('.rp-page')], n0 = pages.length, head = o.head || null;
    let title = title0;
    host.lang = BQ.lang;
    const date = new Date().toLocaleDateString({ fr: 'fr-FR', en: 'en-GB', es: 'es-ES' }[BQ.lang], { day: 'numeric', month: 'long', year: 'numeric' });
    let body;
    const link = o.url ? `<a class="rp-link" href="${esc(o.url)}">${esc(t('rp_link'))}</a>` : '';
    const page = () => {
      const p = document.createElement('section'), first = pages.length === n0 && !tail;
      p.className = 'rp-page' + (first ? ' rp-first' : '');
      p.innerHTML = (first ? `<header class="rp-head${o.qr ? ' rp-wqr' : ''}"><div class="rp-tt"><p>${esc(t('rp_sub'))}</p><h1></h1>${head && head.names ? '<p class="rp-names"></p>' : ''}<p class="rp-date">${esc(date)}</p>${o.url && !o.qr ? link : ''}</div>${o.qr ? `<div class="rp-qrb" style="width:${Math.min(50, Math.max(32, o.qr.n * 0.44)).toFixed(1)}mm">${o.qr.svg}${link}</div>` : ''}</header>` : `<header class="rp-run"><span class="rp-rn"></span><span>${esc(app.tp('title'))} – ferrucci-lab.com/circuit-simulator</span></header>`)
        + '<div class="rp-body"></div><footer class="rp-foot">1</footer>';
      p.querySelector('h1, .rp-rn').textContent = first && head && head.title ? head.title : title;
      if (first && head && head.names) p.querySelector('.rp-names').textContent = head.names;
      host.appendChild(p); pages.push(p);
      body = p.querySelector('.rp-body');
    };
    const full = () => body.scrollHeight > body.clientHeight + 1;
    const el = (html) => { const d = document.createElement('div'); d.className = 'rp-it'; d.innerHTML = html; return d; };
    /** A new page; the headings left alone at the foot of the last one come along. */
    const turn = () => {
      const old = body, take = [];
      while (old.lastElementChild && old.lastElementChild.dataset.keep && old.children.length > 1) { take.unshift(old.lastElementChild); old.lastElementChild.remove(); }
      page();
      take.forEach((e) => body.appendChild(e));
    };
    const put = (e, keep) => { if (keep) e.dataset.keep = '1'; body.appendChild(e); if (full() && body.children.length > 1) { e.remove(); turn(); body.appendChild(e); } };
    let nsec = 0, nfig = o.fig || 0, tail = false;
    /** One piece: a heading, a figure or a text { html, fig, keep }, or something that may go on over the page —
     *  a table { cls, head, rows } or a box { cls, open, into, rows }. */
    const add = (q) => {
      if (q.sec) { put(el(`<h2><span>${++nsec}</span>${esc(q.sec)}</h2>`), true); return; }
      if (!q.rows) { put(el(q.html + (q.fig ? `<p class="rp-cap"><b>${esc(t('rp_fig', ++nfig))}</b> – ${q.fig}</p>` : '')), q.keep); return; }
      let tb = null;
      const open = () => { const e = el(q.open ? `<div class="${q.cls}">${q.open}</div>` : `<table class="${q.cls}"><thead>${q.head || ''}</thead><tbody></tbody></table>`); body.appendChild(e); tb = e.querySelector(q.into || 'tbody'); };
      open();
      if (q.open || q.rows.length <= 16) {                   // (a box, or a short table, is not cut when it fits on a page of its own)
        q.rows.forEach((r) => tb.insertAdjacentHTML('beforeend', r));
        if (!full()) return;
        const e = tb.closest('.rp-it');
        if (body.children.length > 1) { e.remove(); turn(); body.appendChild(e); if (!full()) return; }
        tb.innerHTML = '';
      }
      q.rows.forEach((r) => {
        tb.insertAdjacentHTML('beforeend', r);
        if (!full()) return;
        const row = tb.lastElementChild, prev = row.previousElementSibling, sec = prev && prev.classList.contains('rp-sec') ? prev : null;
        row.remove(); if (sec) sec.remove();
        if (!tb.children.length) { const e = tb.closest('.rp-it'), alone = body.children.length === 1; e.remove(); if (alone) { open(); tb.appendChild(row); return; } }
        turn(); open();
        if (sec) tb.appendChild(sec);
        tb.appendChild(row);
      });
    };
    host.classList.add('rp-measure');
    page();
    if (head && head.title) put(el(`<h2 class="rp-name">${esc(title0)}</h2>`), true);
    const pic = circuit();
    if (pic) { add(H2(t('rp_circ'))); add({ html: `<div class="rp-diag">${pic}</div>`, fig: esc(timed() && !app.power() ? t('rp_figct', title0, instant()) : t('rp_figc', title0)) }); }
    [components, results, curves, texts].forEach((f) => { let L = []; try { L = f(); } catch (e) { console.error('report', e); } L.forEach(add); });
    if (o.ans) {
      // the answers: a section of this diagram, or pages of their own when several diagrams come before them
      const A2 = answers(o.ans);
      if (A2.length && o.parts > 1) { tail = true; title = o.over || t('rp_answers'); page(); put(el(`<h2 class="rp-name">${esc(t('rp_answers'))}</h2>`), true); }
      else if (A2.length) add(H2(t('rp_answers')));
      A2.forEach(add);
    }
    pages.fig = nfig;
    pages.forEach((p, i) => { p.querySelector('.rp-foot').textContent = (i + 1) + ' / ' + pages.length; });
    host.classList.remove('rp-measure');
    return pages;
  };

  // ---------------------------------------------------------------------------------------------------
  // Out: the print dialog of a computer, the share menu of a phone
  // ---------------------------------------------------------------------------------------------------
  const clear = () => { document.body.classList.remove('rp-printing'); const h = $('#report'); h.className = ''; h.innerHTML = ''; if (docTitle != null) { document.title = docTitle; docTitle = null; } };
  let docTitle = null, busy = false, pending = null;
  report.clear = clear;
  report.shares = () => !A().demo && !!(root.ShareExport && root.ShareExport.wantsShare('application/pdf'));
  function print() {
    docTitle = document.title;
    document.title = A().fileName('pdf').replace(/\.pdf$/, '');                      // (the name the browser proposes for the file)
    if (A().demo) { $('#report').className = 'rp-show'; return; }   // (the animated guide shows the pages instead of the print dialog)
    // (out of full screen first: in Firefox the print dialog of a page in full screen is cut off in a corner)
    const go = () => { document.body.classList.add('rp-printing'); root.print(); }, fs = A().ui && A().ui.fullscreen;
    if (fs && fs.isFullscreen()) fs.leave().then(go); else go();
  }
  const FACES = ['12px RpText', 'bold 12px RpText', 'italic 12px RpText', 'italic bold 12px RpText', '12px RpSym', 'italic 12px RpMath', '12px RpKx', 'italic 12px RpKx', '12px KaTeX_Main', 'italic 12px KaTeX_Math', '12px KaTeX_Size1', '12px KaTeX_Size2', '12px KaTeX_Size3', '12px KaTeX_Size4'];
  /** For the file made on a phone, each drawing becomes a picture. A drawing turned into an image has no access to
   *  the letters of the page: its lines are drawn that way, and its texts are then written over them. */
  async function flatten(pages) {
    const K = 3;
    for (const p of pages) for (const svg of p.querySelectorAll('svg.tri-svg, svg.rp-qr, .rp-t svg')) {
      const box = svg.getBoundingClientRect(), cv = document.createElement('canvas'), g = cv.getContext('2d');
      cv.width = Math.round(box.width * K); cv.height = Math.round(box.height * K);
      cv.style.cssText = `display:block; flex:none; width:${box.width}px; height:${box.height}px`;
      const bare = svg.cloneNode(true);
      bare.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); bare.setAttribute('color', '#111111');
      bare.setAttribute('width', box.width); bare.setAttribute('height', box.height);
      bare.querySelectorAll('text').forEach((e) => e.remove());
      bare.removeAttribute('class');
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(bare));
      await img.decode();
      g.drawImage(img, 0, 0, cv.width, cv.height);
      for (const tx of svg.querySelectorAll('text')) {
        const walk = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT);
        let at = 0;
        while (walk.nextNode()) {
          const s = walk.currentNode.data, n = s.length, i0 = at;
          at += n;
          if (!s.replace(/[\u200b\s]/g, '')) continue;
          const cs = getComputedStyle(walk.currentNode.parentNode), M = tx.getScreenCTM(), r = tx.getExtentOfChar(i0);
          g.save();
          g.setTransform(M.a * K, M.b * K, M.c * K, M.d * K, (M.e - box.left) * K, (M.f - box.top) * K);
          g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          g.fillStyle = cs.fill; g.globalAlpha = +cs.opacity || 1;
          const m = g.measureText(s), asc = m.fontBoundingBoxAscent, dsc = m.fontBoundingBoxDescent;
          g.fillText(s, r.x, r.y + r.height * asc / (asc + dsc));
          g.restore();
        }
      }
      svg.replaceWith(cv);
    }
  }
  /** The app in its light colours, on white, for the time of a drawing (nothing of it is seen). */
  function onWhite(f) {
    const h = document.documentElement, dark = h.classList.contains('dark'), sepia = h.classList.contains('sepia');
    h.classList.remove('dark', 'sepia'); h.classList.add('light');
    DCS.render.readColors(); DCS.render.colors().bg = '#ffffff';
    try { return f(); } finally { if (dark) { h.classList.remove('light'); h.classList.add('dark'); } if (sepia) h.classList.add('sepia'); DCS.render.readColors(); ui().update(); A().requestRender(); }
  }
  /** A circuit that lives in time: the page of the oscilloscope is computed to its end, so that the curves are whole.
   *  The instant shown does not move (one that has just been shown, at t = 0, goes to the end of the page). */
  async function wholePage(moved) {
    const app = A(), end = Date.now() + 4000, t0 = C.wave.t;
    if (app.sim.active && app.sim.mode() === 'tr') {
      const target = app.sim.t0 + app.sim.span * (1 - 1e-6);
      while (app.sim.tf < target && !app.sim.stuck && Date.now() < end) { const was = app.sim.tf; C.wave.t = target; app.circuitChanged(true); if (!(app.sim.tf > was)) break; await new Promise((r) => setTimeout(r, 0)); }
      if (!moved) { C.wave.t = t0; app.circuitChanged(true); }
    }
    ui().update();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  /** o: what the window of js/paper.js asked — { head: { title, names }, ans: the text of the answers, tabs: the diagrams to print }. */
  report.run = async (o) => {
    o = o || {};
    if (busy) return;
    const app = A(), W2 = BQ.app, SE = root.ShareExport, name = app.fileName('pdf');
    if (!app.circuit.comps.length) { W2.toast(t('rp_empty')); return; }
    busy = true;
    try {
      const share = report.shares();
      if (share) { W2.modal(`<div class="mhead"><h2>${esc(t('rp_busy'))}</h2></div><p class="rp-wait"><i class="rp-spin"></i>${esc(t('rp_busyp'))}</p>`, 'narrow'); await new Promise((r) => setTimeout(r, 60)); }
      // (the letters first: the pages are filled by measuring them)
      if (document.fonts) await Promise.all(FACES.map((q) => document.fonts.load(q, 'aωA=').catch(() => {})));
      const home = app.tabIdx, list = o.tabs && o.tabs.length > 1 ? o.tabs : [home];
      let pages = [], fig = 0;
      for (let i = 0; i < list.length; i++) {               // (each circuit is shown in turn: its values and its curves are those of the app)
        const moved = list[i] !== app.tabIdx;
        if (moved) app.switchTab(list[i]);
        await wholePage(moved);
        const L = await report.links().catch(() => ({}));
        pages = onWhite(() => report.build(Object.assign(L, { more: i > 0, parts: list.length, head: i === 0 ? o.head : null, ans: i === list.length - 1 ? o.ans : '', over: o.head && o.head.title, fig })));
        fig = pages.fig;
      }
      app.switchTab(home);
      await Promise.all([...$('#report').querySelectorAll('img')].map((e) => e.decode().catch(() => {})));

      if (!share) { print(); return; }
      let blob;
      try {
        $('#report').className = 'rp-render';
        await flatten(pages);
        blob = await SE.pagesToPdf(pages, { marginTop: 0, marginSide: 0, scale: 2.5 });
      } catch (err) { console.error('pdf', err); W2.closeModal(); $('#report').className = ''; print(); return; }   // (no network: the print dialog still makes a PDF)
      clear(); W2.closeModal();
      const file = new File([blob], name, { type: 'application/pdf' });
      await SE.deliver(file, { title: name, askTap: (go) => {
        pending = { file, go };
        W2.modal(`<div class="mhead"><h2>${esc(t('rp_ready'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="✕">${DCS.X}</button></div><p class="muted">${esc(name)}</p><div class="btnrow"><button class="btn" data-act="reportdl">${esc(t('rp_dl'))}</button><button class="btn pri" data-act="reportgo">${esc(t('rp_go'))}</button></div>`, 'narrow');
      } });
    } catch (err) { console.error('report', err); clear(); W2.closeModal(); W2.toast(t('rp_fail')); }
    finally { busy = false; }
  };
  const answer = (go) => { const p = pending; pending = null; BQ.app.closeModal(); if (p) { if (go) p.go(); else root.ShareExport.download(p.file); } };
  BQ.app.on('reportgo', () => answer(true)); BQ.app.on('reportdl', () => answer(false));
  root.addEventListener('afterprint', () => { if (document.body.classList.contains('rp-printing')) clear(); });
  report.flatten = flatten;
})(window);
