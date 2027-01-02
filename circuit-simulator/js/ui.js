/* DOM side of the application: palette, header, side panel / bottom sheet, menus and dialogs. */
(function (root) {
  'use strict';
  const DCS = root.DCS;
  const C = DCS.comp, U = DCS.units, I = DCS.i18n, R = DCS.render;

  const PALETTE = [
    { type: 'resistor', key: 'resistor' }, { type: 'capacitor', key: 'capacitor' }, { type: 'inductor', key: 'inductor' }, { type: 'pot', key: 'pot' }, { type: 'vsource', key: 'vsource' }, { type: 'isource', key: 'isource' },
    { type: 'ground', key: 'ground' }, { type: 'ammeter', key: 'ammeter' }, { type: 'voltmeter', key: 'voltmeter' },
    { type: 'switch', key: 'switch' }, { type: 'spdt', key: 'spdt' }, { type: 'button', key: 'button' },
    { type: 'depv', key: 'depv' }, { type: 'depi', key: 'depi' }, { type: 'isense', key: 'isense' }, { type: 'vsense', key: 'vsense' },
    { type: 'diode', key: 'diode' }, { type: 'zener', key: 'zener' }, { type: 'schottky', key: 'schottky' }, { type: 'led', key: 'led' }, { type: 'lamp', key: 'lamp' }, { type: 'rgbled', key: 'rgbled' }, { type: 'opamp', key: 'opamp' },
    { type: 'bjt', key: 'npn', props: { pol: 'npn' } }, { type: 'bjt', key: 'pnp', props: { pol: 'pnp' } },
    { type: 'mosfet', key: 'nmos', props: { pol: 'nmos' } }, { type: 'mosfet', key: 'pmos', props: { pol: 'pmos' } }
  ];

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, attrs, html) => {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); }
    if (html != null) e.innerHTML = html;
    return e;
  };

  function UI(app) {
    const t = app.t;
    // one layout for every screen; what depends on the device: a mouse or a trackpad (hover tips) and the
    // width (the header actions in a ⋯ menu, or in the header itself on a wide screen)
    const HOVER = window.matchMedia('(hover: hover) and (pointer: fine)');
    // a touch screen without a mouse: values are typed on the keypad of the app, not the system keyboard
    const TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)');
    const fmt = (v, u, d) => U.format(v, u, { digits: d || app.settings.digits });
    let tab = 'props';
    const ui = {};

    /* ---------- palette ---------- */
    const palComps = $('palComps');
    const palButtons = [];
    for (const it of PALETTE.concat(DCS.digiUI ? DCS.digiUI.PALETTE : [], DCS.powerUI ? DCS.powerUI.PALETTE : [])) {
      const b = el('button', { type: 'button', class: 'comp', 'data-key': it.key });
      if (it.dig || it.pw) b.hidden = true;
      const cv = el('canvas');
      const span = el('span');
      b.appendChild(cv); b.appendChild(span);
      palComps.appendChild(b);
      palButtons.push({ b, cv, span, it });
      app.editor.bindPaletteButton(b, it.type, it.props || null);
    }
    // faded edges on the phone strip when there is more to scroll
    function syncPalFade() {
      const p = $('palette'), mob = getComputedStyle(p).flexDirection === 'row';
      p.classList.toggle('more-l', mob && p.scrollLeft > 4);
      p.classList.toggle('more-r', mob && p.scrollLeft + p.clientWidth < p.scrollWidth - 4);
      // the scrollbar of the strip, always there when components are out of sight
      const bar = $('palBar'), th = $('palThumb'), over = p.scrollWidth - p.clientWidth, on = mob && over > 1;
      p.classList.toggle('own', on); bar.hidden = !on;
      if (!on) return;
      bar.style.left = p.offsetLeft + 8 + 'px'; bar.style.width = p.clientWidth - 16 + 'px';
      const W = p.clientWidth - 16, w = Math.max(40, W * p.clientWidth / p.scrollWidth);
      th.style.width = w + 'px'; th.style.left = (W - w) * p.scrollLeft / over + 'px';
    }
    {
      // its thumb is dragged; a press beside it brings the strip there
      const bar = $('palBar'), th = $('palThumb'), p = $('palette');
      let g = null;
      const to = (x) => { const r = bar.getBoundingClientRect(); p.scrollLeft = (p.scrollWidth - p.clientWidth) * Math.max(0, Math.min(1, (x - r.left - g.off) / Math.max(1, r.width - th.offsetWidth))); };
      bar.addEventListener('pointerdown', (e) => {
        const r = th.getBoundingClientRect(), on = e.clientX >= r.left && e.clientX <= r.right;
        g = { id: e.pointerId, off: on ? e.clientX - r.left : r.width / 2 };
        try { bar.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is gone */ }
        bar.classList.add('drag'); e.preventDefault(); if (!on) to(e.clientX);
      });
      bar.addEventListener('pointermove', (e) => { if (g && g.id === e.pointerId) to(e.clientX); });
      const end = (e) => { if (g && g.id === e.pointerId) { g = null; bar.classList.remove('drag'); } };
      bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
      if (root.ResizeObserver) { const ro = new ResizeObserver(() => syncPalFade()); ro.observe(p); ro.observe($('palComps')); }
    }
    $('palette').addEventListener('scroll', syncPalFade, { passive: true });
    // the mouse wheel (or a two-finger swipe on a trackpad, up / down as well as sideways) scrolls the strip of
    // components; when the strip is a column (phone held sideways) the browser scrolls it by itself
    $('palette').addEventListener('wheel', (e) => {
      const p = $('palette');
      if (e.ctrlKey || getComputedStyle(p).flexDirection !== 'row' || p.scrollWidth <= p.clientWidth + 1) return;
      const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? p.clientWidth : 1;
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * k;
      if (!d) return;
      e.preventDefault();
      p.scrollLeft += d;
    }, { passive: false });
    window.addEventListener('resize', syncPalFade);
    ui.syncPalFade = syncPalFade;
    // an analog circuit, a digital sheet or an electrotechnics one: each has its palette, and its own controls
    // over the circuit
    let kindNow = null;
    const PW_ORDER = DCS.powerUI ? DCS.powerUI.ORDER : [];
    const inKind = (it, kind) => (kind === 'digital' ? !!it.dig : kind === 'power' ? !!it.pw || (!it.dig && !it.props && C.sheetOK(it.type, 'power')) : !it.dig && !it.pw);
    ui.syncKind = function () {
      const kind = app.kind(), dig = kind === 'digital';
      if (kind === kindNow) return;
      kindNow = kind;
      { const fb = document.querySelector('#viewbar [data-show=animate]'); if (fb) fb.title = t(kind === 'power' ? 'animate_pw' : 'animate'); }
      document.body.classList.toggle('digital', dig);
      document.body.classList.toggle('power', kind === 'power');
      document.querySelectorAll('#palKind button').forEach((b) => b.classList.toggle('active', b.dataset.kind === kind));
      for (const p of palButtons) {
        p.b.hidden = !inKind(p.it, kind);
        // (the order of the palette of the electrotechnics sheets: the source, then the loads)
        p.b.style.order = kind === 'power' && PW_ORDER.indexOf(p.it.key) >= 0 ? String(PW_ORDER.indexOf(p.it.key)) : '';
      }
      // the third tab, Thévenin and R_eq: not on an electrotechnics sheet (its triangles and its phasors are views of
      // the window of the plots, js/sweep.js)
      const tb = document.querySelector('.tabs [data-tab=thev]');
      if (tb.hidden !== (kind === 'power')) tb.hidden = kind === 'power';
      const pt = document.querySelector('#palTools [data-tool=port] span'), pk = kind === 'power' ? 'tool_port_p' : 'tool_port';
      if (pt && pt.dataset.i18n !== pk) { pt.dataset.i18n = pk; pt.innerHTML = t(pk); }
      const ptb = document.querySelector('#palTools [data-tool=port]');
      if (ptb) ptb.title = app.tp(pk + '_tip');
      const sb = $('selbar').querySelector('[data-act=thev]'), sk = kind === 'power' ? 'tri_seen' : 'thev_seen';
      if (sb.dataset.i18nTitle !== sk) { sb.dataset.i18nTitle = sk; sb.title = plainText(t(sk)); }
      $('palette').scrollLeft = 0; $('palette').scrollTop = 0;
      drawPalette();
      syncPalFade();
      if ((dig || kind === 'power') && tab === 'thev') ui.showTab('props', false);
    };
    function drawPalette() {
      const col = R.colors().fg;
      for (const p of palButtons) {
        if (p.b.hidden) continue;
        p.span.innerHTML = t('cs_' + p.it.key);
        const sc = { ground: 'G', resistor: 'R', capacitor: 'C', inductor: 'L', vsource: 'V', isource: 'I', opamp: 'A', diode: 'D', zener: 'Z', npn: 'T', pnp: 'T T', switch: 'S' }[p.it.key];
        p.b.title = app.tp('c_' + p.it.key) + (sc ? ` (${sc})` : '');
        const props = Object.assign(C.defaults(p.it.type), p.it.props || {});
        R.drawIcon(p.cv, p.it.type, props, app.settings.style, col);
      }
    }
    // analog or digital: the kind of sheet, chosen with the first thing of the palette
    document.querySelectorAll('#palKind button').forEach((b) => b.addEventListener('click', () => app.setKind(b.dataset.kind)));
    document.querySelectorAll('#palTools .tool[data-tool]').forEach((b) => {
      b.addEventListener('click', () => {
        const tool = b.dataset.tool;
        if (tool === 'text') { app.setTool('select'); DCS.notes.add(); return; }   // (not a tool that stays on: a Text block is added)
        app.setTool(tool === app.tool && tool !== 'select' ? 'select' : tool);
      });
    });
    // the magnifier: a component looked for by its name (js/search.js; « / » does the same from the keyboard)
    $('palFind').addEventListener('click', () => DCS.search.toggle($('palFind')));
    /* The bar of components put away, or back (asked by Franco, 30/12/2026, as in Bloquitos): it leaves a thin line
     * where it stands, with the same button at the same end. Remembered. The circuit is fitted again only if it was. */
    const palOff = () => app.LS.get('dcs.palOff') === '1';
    ui.syncPal = function () {
      const off = palOff(), tip = app.tp(off ? 'pal_show' : 'pal_hide');
      $('palWrap').classList.toggle('off', off);
      const b = $('palTog');
      b.title = tip; b.setAttribute('aria-label', tip); b.setAttribute('aria-expanded', String(!off));
    };
    ui.setPalette = function (on) {
      if (on === !palOff()) return;
      const fit = app.isFitted();
      if (!on) { DCS.search.close(); if (app.tool !== 'select') app.setTool('select'); }
      app.LS.set('dcs.palOff', on ? '0' : '1');
      ui.syncPal();
      requestAnimationFrame(() => { app.renderer.resize(); if (fit) app.fit(); else app.requestRender(); syncPalFade(); });
    };
    $('palTog').addEventListener('click', () => ui.setPalette(palOff()));
    function syncTools() {
      document.querySelectorAll('#palTools .tool[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === app.tool));
      for (const p of palButtons) {
        const on = app.tool === 'place' && app.place && app.place.type === p.it.type && (p.it.dig ? (app.place.props.bits > 1) === !!(p.it.props && p.it.props.bits > 1) || !('bits' in app.place.props) || !/^(din|dout)$/.test(p.it.type) : !p.it.props || app.place.props.pol === p.it.props.pol);
        p.b.classList.toggle('active', !!on);
      }
    }

    /* ---------- header ---------- */
    $('undoBtn2').addEventListener('click', () => app.undo());
    $('redoBtn2').addEventListener('click', () => app.redo());
    $('tidyBtn').addEventListener('click', () => {
      const r = DCS.tidy.prettify(app);
      app.toast(t(!r.ok ? 'tidy_fail' : r.changed ? 'tidy_done' : 'tidy_none', { a: r.before, b: r.after }));
    });
    ui.updateHistory = function () {
      $('undoBtn2').disabled = !app.undoStack.length;
      $('redoBtn2').disabled = !app.redoStack.length;
    };
    document.querySelectorAll('.app-header [data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
    function setLang(l) {
      I.setLang(l);
      U.setDecimalComma(l !== 'en');
      app.LS.set('dcs.lang', l);
      translate();
      app.circuitChanged();
    }
    function translate() {
      const l = I.getLang();
      document.documentElement.lang = l;
      if (DCS.search) DCS.search.close();
      document.title = app.tp('title');
      document.querySelectorAll('[data-i18n]').forEach((e) => { e.innerHTML = t(e.dataset.i18n); });
      document.querySelectorAll('[data-i18n-title]').forEach((e) => { const s = app.tp(e.dataset.i18nTitle); e.title = s; e.setAttribute('aria-label', s); });
      document.querySelectorAll('#palTools .tool[data-tool]').forEach((b) => { b.title = app.tp('tool_' + b.dataset.tool + (app.power() && b.dataset.tool === 'port' ? '_p' : '') + '_tip'); });
      document.querySelectorAll('#palKind button').forEach((b) => { const s = app.tp({ digital: 'kind_d_tip', power: 'kind_p_tip' }[b.dataset.kind] || 'kind_a_tip'); b.title = s; b.setAttribute('aria-label', s); });
      if (ui.updateTabs) ui.updateTabs();
      document.querySelectorAll('.app-header [data-lang]').forEach((b) => b.classList.toggle('active', b.dataset.lang === l));
      drawPalette();
      if (ui.syncWaveChip) ui.syncWaveChip();
      if (ui.quiz) ui.quiz.render();   // the quiz pane is drawn by the quiz itself
      if (ui.fullscreen) ui.fullscreen.refresh();
      ui.syncPal();
      if (ui.syncLayout) ui.syncLayout();
      if (ui.menu) ui.menu.refresh();
    }
    ui.setLang = setLang;
    // Light, sepia, dark grey (the greys of unditas) or dark blue: one choice, as in Bloquitos. The button 🌗 goes through
    // the four, and says the name of each. Kept by the browser: dcs.theme (light, dark), dcs.light (white, sepia) and dcs.dark (blue, gray);
    // index.html reads them (with no choice made, the hour decides between light and dark).
    const THEMES = ['light', 'sepia', 'gray', 'blue'];
    ui.themeOf = () => { const c = document.documentElement.classList; return !c.contains('dark') ? (c.contains('sepia') ? 'sepia' : 'light') : c.contains('gray') ? 'gray' : 'blue'; };
    ui.setTheme = function (k) {
      const c = document.documentElement.classList, dark = k === 'gray' || k === 'blue';
      c.toggle('sepia', k === 'sepia'); c.toggle('dark', dark); c.toggle('light', !dark); app.LS.set('dcs.theme', dark ? 'dark' : 'light');
      if (dark) { c.toggle('gray', k === 'gray'); app.LS.set('dcs.dark', k); } else app.LS.set('dcs.light', k === 'sepia' ? 'sepia' : 'white');
      R.readColors(); drawPalette(); app.requestRender(); ui.update();
    };
    ui.toggleTheme = () => { const k = THEMES[(THEMES.indexOf(ui.themeOf()) + 1) % THEMES.length]; ui.setTheme(k); app.toast(t('set_theme') + ': ' + t('theme_' + k)); };
    $('themeBtn').addEventListener('click', ui.toggleTheme);
    // full screen (button, F11) with an exit pill on the top edge instead of the browser's bar (fullscreen.js);
    // hidden where the page cannot go full screen (iPhone, the guide's demo frame)
    // Escape first cancels what is under way (a wire, a component to place, a window, a plot at full size), and the
    // page stays full screen
    const busyEsc = () => app.tool !== 'select' || !!(app.editor && (app.editor.chain || app.editor.g)) || !!app.sweepPicking || app.modalOpen() || !!document.querySelector('.swmon.max:not([hidden])');
    ui.fullscreen = AppFullscreen.install({ holdEscape: busyEsc, onEscape: () => { if (busyEsc()) document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); }, button: $('fsBtn'), texts: () => ({ fullscreen: app.tp('fullscreen'), exitFullscreen: app.tp('fs_exit'), exitPill: app.tp('fs_exit_pill') }) });
    /* The header is a single row: the tabs, what is used all the time (Prettify; Examples on a wide screen), where
     * the plots and the panel stand, the AI button and ☰, the menu of everything else (js/menu.js). */
    const copyLink = async () => {
      const url = await app.shareLink();
      try { await navigator.clipboard.writeText(url); app.toast(t('link_copied')); }
      catch (err) { openModal(t('file_link'), `<p>${t('link_failed')}</p><textarea style="width:100%;height:120px" readonly>${esc(url)}</textarea>`); }
    };
    const act = {
      examples: () => ui.examples(), quiz: () => ui.quiz.chooser(), tour: () => ui.help(), keys: () => DCS.keys.help(),
      new: () => app.newTab(), clear: () => app.emptyTab(app.tabIdx), open: () => $('fileInput').click(), save: () => app.saveFile(), rename: () => ui.renameTab(app.tabIdx),
      qr: () => DCS.share.showQR(app, ui), scan: () => DCS.share.scan(app, ui), link: copyLink, png: () => app.exportPNG(),
      settings: () => openModal(t('set_title'), settingsForm())
    };
    act.report = () => root.BQ.paper.open();
    act.eqtool = () => root.BQ.eqtool.open();     // (the button of the header has data-eqtool, which js/eqtool.js listens to)
    DCS.export.init(app, ui);
    act.csv = () => ui.exportCurves();
    // « Open in unditas »: the same curves, sent to a tab of unditas (js/unditas.js); those of a sweep are one signal
    // each, the value that varies among them: unditas draws one against the other,
    // and a small window says how BEFORE its tab opens (what this page says after that is not seen)
    act.unditas = () => {
      const f = ui.curvesFile(true); if (!f) return;
      if (app.demo) return void app.toast(app.tp('und_wait'));
      const send = () => root.BQ.unditas.send({ name: f.name, text: f.text });
      if (f.time) return void send();
      const B = root.BQ, esc = B.draw.esc;
      undGo = send;
      B.app.modal(`<div class="mhead"><h2>${esc(B.t('m_unditas'))}</h2><button class="hbtn ico" data-act="closemodal">${DCS.X}</button></div>
        <p>${esc(app.tp('und_sweep', { x: f.x }))}</p>
        <div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(B.t('und_close'))}</button><button class="btn pri" data-act="undgo">${esc(B.t('m_unditas'))}</button></div>`);
    };
    let undGo = null;
    root.BQ.app.on('undgo', () => { root.BQ.app.closeModal(); if (undGo) undGo(); });
    root.BQ.app.on('undcsv', () => { root.BQ.app.closeModal(); ui.exportCSV(); });
    ui.menuAct = act;
    ui.settingChanged = () => changed();
    $('fileInput').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) app.openFile(f); e.target.value = ''; });

    /* ---------- modal ---------- */
    const modal = $('modal');
    let modalCleanup = null;
    function openModal(title, html, onClose) {
      if (modalCleanup) { const f = modalCleanup; modalCleanup = null; f(); }
      modalCleanup = onClose || null;
      $('modalTitle').innerHTML = title;
      const body = $('modalBody');
      body.innerHTML = '';
      if (typeof html === 'string') body.innerHTML = html; else body.appendChild(html);
      modal.classList.add('open');
      requestAnimationFrame(() => body.querySelectorAll('select').forEach((s) => { const o = s.options[s.selectedIndex]; s.title = o ? o.textContent : ''; }));
    }
    function closeModal() {
      modal.classList.remove('open');
      if (modalCleanup) { const f = modalCleanup; modalCleanup = null; f(); }
    }
    ui.openModal = openModal;
    app.modalOpen = () => modal.classList.contains('open') || root.BQ.app.modalOpen();
    app.closeModal = closeModal;
    $('modalClose').addEventListener('click', closeModal);
    modal.addEventListener('pointerdown', (e) => { if (e.target === modal) closeModal(); });

    /* ---------- dialogs of the app (instead of the browser's confirm / prompt): a small card over everything;
     * Enter = OK, Esc or a tap outside = cancel. They return a promise. ---------- */
    function dialog(opts) {
      return new Promise((resolve) => {
        const back = el('div', { class: 'dlg-backdrop' });
        const card = el('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true' });
        if (opts.title) card.appendChild(el('h3', null, opts.title));
        if (opts.message) card.appendChild(el('p', null, opts.message));
        let inp = null;
        if (opts.input != null) {
          inp = el('input', { type: 'text', class: 'dlg-in', spellcheck: 'false', maxlength: String(opts.maxlength || 40) });
          inp.value = opts.input;
          card.appendChild(inp);
        }
        const row = el('div', { class: 'dlg-btns' });
        const done = (ok) => {
          document.removeEventListener('keydown', key, true);
          back.remove();
          resolve(ok ? (inp ? inp.value : true) : (inp ? null : false));
        };
        const cancel = button(opts.cancel || t('dlg_cancel'), () => done(false));
        const okB = button(opts.ok || t('dlg_ok'), () => done(true), opts.danger ? 'danger-solid' : 'primary');
        row.appendChild(cancel); row.appendChild(okB);
        card.appendChild(row);
        back.appendChild(card);
        document.body.appendChild(back);
        back.addEventListener('pointerdown', (e) => { if (e.target === back) done(false); });
        const key = (e) => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
          else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(true); }
          else e.stopPropagation();   // (no shortcut of the editor while the dialog is open)
        };
        document.addEventListener('keydown', key, true);
        requestAnimationFrame(() => { if (inp) { inp.focus(); inp.select(); } else okB.focus(); });
      });
    }
    ui.confirm = (message, opts) => dialog(Object.assign({ message }, opts || {}));
    ui.prompt = (title, value, opts) => dialog(Object.assign({ title, input: value || '' }, opts || {}));

    /* ---------- circuit tabs ---------- */
    ui.renameTab = (k) => ui.prompt(esc(app.tp('tab_rename')), app.tabs[k].name).then((n) => { if (n && n.trim()) app.renameTab(k, n.trim().slice(0, 40)); });
    ui.updateTabs = function () {
      const bar = $('tabbar');
      bar.innerHTML = '';
      app.tabs.forEach((tb, k) => {
        const b = el('div', { class: 'ctab' + (k === app.tabIdx ? ' on' : ''), role: 'tab', 'data-ctab': k, title: tb.name + '\n' + app.tp('tab_tip') });
        const nm = el('span', { class: 'ctab-name' });
        nm.textContent = tb.name;
        const x = el('button', { type: 'button', class: 'ctab-x', title: app.tp('tab_close'), 'aria-label': app.tp('tab_close') }, DCS.X);
        b.appendChild(nm); b.appendChild(x);
        b.addEventListener('click', (e) => { if (!x.contains(e.target)) app.switchTab(k); });
        b.addEventListener('dblclick', (e) => { if (!x.contains(e.target)) ui.renameTab(k); });
        x.addEventListener('click', (e) => { e.stopPropagation(); app.closeTab(k); });
        bar.appendChild(b);
      });
      $('tabAdd').title = app.tp('tab_new'); $('tabAdd').setAttribute('aria-label', app.tp('tab_new'));
      $('tabList').title = app.tp('tab_list'); $('tabList').setAttribute('aria-label', app.tp('tab_list'));
      syncTabList();
      showActiveTab();
    };
    // the active tab in full view, clear of the faded edges
    function showActiveTab() {
      const bar = $('tabbar'), on = bar.querySelector('.ctab.on');
      if (!on) return;
      const x0 = on.getBoundingClientRect().left - bar.getBoundingClientRect().left + bar.scrollLeft, x1 = x0 + on.offsetWidth, pad = 50;
      if (x1 > bar.scrollLeft + bar.clientWidth - pad) bar.scrollLeft = x1 - bar.clientWidth + pad;
      if (x0 < bar.scrollLeft + pad) bar.scrollLeft = Math.max(0, x0 - pad);
      syncTabFade();
    }
    // the list button ▾ only when the tabs do not all fit (looked at without it: it takes room itself)
    function syncTabList() {
      const bar = $('tabbar'), b = $('tabList'), x = bar.scrollLeft;
      b.hidden = true;
      if (bar.scrollWidth > bar.clientWidth + 2 || !bar.clientWidth) b.hidden = false;
      bar.scrollLeft = x;
      syncTabFade();
    }
    // faded edges where the strip has more tabs to scroll
    function syncTabFade() {
      const bar = $('tabbar');
      bar.classList.toggle('more-l', bar.scrollLeft > 2);
      bar.classList.toggle('more-r', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2);
    }
    $('tabbar').addEventListener('scroll', syncTabFade, { passive: true });
    window.addEventListener('resize', () => { syncTabList(); showActiveTab(); });
    // the mouse wheel scrolls the strip sideways
    $('tabbar').addEventListener('wheel', (e) => { const b = $('tabbar'); if (b.scrollWidth > b.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { b.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    $('tabAdd').addEventListener('click', () => (ui.digi ? ui.digi.addMenu() : app.newTab()));
    const tabMenu = $('tabMenu');
    $('tabList').addEventListener('click', () => {
      if (!tabMenu.hidden) { tabMenu.hidden = true; return; }
      tabMenu.innerHTML = '';
      app.tabs.forEach((tb, k) => {
        const b = el('button', { type: 'button', 'data-ctab': k, class: k === app.tabIdx ? 'on' : '' });
        b.textContent = tb.name;
        b.addEventListener('click', () => { tabMenu.hidden = true; app.switchTab(k); });
        tabMenu.appendChild(b);
      });
      const r = $('tabList').getBoundingClientRect();
      tabMenu.hidden = false;
      // under the ▾ button, or to its left when the header is a column (phone held sideways)
      const side = getComputedStyle(document.querySelector('.app-header')).flexDirection === 'column';
      tabMenu.style.top = (side ? r.top : r.bottom + 6) + 'px';
      tabMenu.style.left = Math.max(8, Math.min(window.innerWidth - tabMenu.offsetWidth - 8, side ? r.left - tabMenu.offsetWidth - 6 : r.right - tabMenu.offsetWidth)) + 'px';
    });
    document.addEventListener('pointerdown', (e) => { if (!tabMenu.hidden && !tabMenu.contains(e.target) && !$('tabList').contains(e.target) && !$('tabAdd').contains(e.target)) tabMenu.hidden = true; });

    // Help: the guide with animated demos (the text reference is a button in it)
    ui.tour = DCS.tour ? DCS.tour.create(app) : null;
    ui.help = () => {
      document.documentElement.classList.remove('tour-new');
      app.LS.set('dcs.tourSeen', '1');
      if (ui.tour && DCS.tourChapters) ui.tour.open(); else openModal(t('help_title'), t('help_html'));
    };
    // until the guide has been opened once, a small dot on ☰ and on its line
    if (!app.demo && !app.LS.get('dcs.tourSeen')) document.documentElement.classList.add('tour-new');
    /* Examples: by topic. A menu of the topics on the left (on a narrow screen, a row of pills that scrolls
     * sideways, above), the cards of the topic chosen beside it. It opens on the topic of the sheet in use
     * (digital, electrotechnics), or on the last analog topic chosen. */
    ui.examples = () => {
      const all = DCS.examples.list(I.getLang()), topics = DCS.examples.topics.filter(q => all.some(e => e.topic === q.id));
      const kind = app.kind(), last = app.LS.get('dcs.exTopic');
      let cur = kind === 'digital' ? 'digital' : kind === 'power' ? 'power' : topics.some(q => q.id === last && q.id !== 'digital' && q.id !== 'power') ? last : topics[0].id;
      const wrap = el('div', { class: 'ex-wrap' });
      const nav = el('nav', { class: 'ex-nav', role: 'tablist' });
      const pane = el('div', { class: 'ex-pane' });
      const head = el('div', { class: 'ex-head' });
      const g = el('div', { class: 'ex-grid' });
      pane.appendChild(head); pane.appendChild(g);
      const show = (id) => {
        cur = id;
        if (id !== 'digital' && id !== 'power') app.LS.set('dcs.exTopic', id);
        nav.querySelectorAll('button').forEach(b => { const on = b.dataset.exg === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
        const q = topics.find(x => x.id === id), list = all.filter(e => e.topic === id);
        head.innerHTML = `<span class="ex-ico">${q.icon}</span><b>${esc(t('exg_' + id))}</b><span class="ex-n">${list.length}</span>`;
        g.innerHTML = '';
        for (const ex of list) {
          const b = el('button', { type: 'button', class: 'ex-card' }, `<b>${esc(ex.short)}</b><span>${esc(ex.desc)}</span>`);
          b.addEventListener('click', () => {
            closeModal();
            app.openInTab(DCS.examples.get(ex.key), ex.title);
            if (app.thev) ui.showTab('thev', false);
          });
          g.appendChild(b);
        }
        pane.scrollTop = 0;
        const on = nav.querySelector('button.on');
        if (on && on.scrollIntoView && nav.scrollWidth > nav.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center' });
      };
      for (const q of topics) {
        const n = all.filter(e => e.topic === q.id).length;
        const b = el('button', { type: 'button', role: 'tab', 'data-exg': q.id }, `<span class="ex-ico">${q.icon}</span><span class="ex-lbl">${esc(t('exg_' + q.id))}</span><span class="ex-n">${n}</span>`);
        b.addEventListener('click', () => show(q.id));
        nav.appendChild(b);
      }
      wrap.appendChild(nav); wrap.appendChild(pane);
      const box = modal.querySelector('.modal');
      openModal(t('ex_title'), wrap, () => box.classList.remove('ex-modal'));
      box.classList.add('ex-modal');
      show(cur);
    };
    // quiz: the decks, and the quiz itself (a tab of the panel)
    ui.quiz = DCS.quiz.create(app);
    ui.menu = DCS.menu(app, ui, act);

    /** The theme: four small screens in the colours of each, whatever the one in use. Applied at once, the window stays. */
    function themeChoice() {
      const TH = { light: ['#fbfcff', '#ffffff', '#d9e2f1', '#2b3450', '#2f6fde'], sepia: ['#faf4e7', '#f9f3e6', '#d8cab0', '#4c3f2d', '#2a5fb0'], blue: ['#0e1321', '#151d30', '#3a4870', '#a9b6d6', '#6d9cff'], gray: ['#1e1e1e', '#2d2d2d', '#5a5a5a', '#b4b4b4', '#1976d2'] };
      const scr = ([bg, bar, line, wire, ac]) => `<svg viewBox="0 0 120 54" aria-hidden="true"><rect x="1" y="1" width="118" height="52" rx="6" fill="${bg}" stroke="${line}" stroke-width="1.5"/><path d="M2 14V7a5 5 0 0 1 5-5h106a5 5 0 0 1 5 5v7z" fill="${bar}"/><path d="M2 14h116" stroke="${line}"/><rect x="7" y="5" width="22" height="6" rx="3" fill="${ac}"/><path d="M36 46V22h15l2-4 4 8 4-8 4 8 4-8 2 4h13v24M36 46h48" fill="none" stroke="${wire}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="36" cy="34" r="6" fill="${bg}" stroke="${wire}" stroke-width="1.6"/><path d="M84 46v3M79 49h10" stroke="${wire}" stroke-width="1.6"/></svg>`;
      const box = el('div', { class: 'setg' }), g = el('div', { class: 'setopts four', role: 'radiogroup', 'aria-label': t('set_theme') });
      box.appendChild(el('h4', null, t('set_theme'))); box.appendChild(g);
      const mark = () => g.querySelectorAll('.setopt').forEach((b) => { const on = b.dataset.theme === ui.themeOf(); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      for (const k of THEMES) {
        const b = el('button', { type: 'button', role: 'radio', class: 'setopt', 'data-theme': k }, scr(TH[k]) + `<span>${t('theme_' + k)}</span>`);
        b.addEventListener('click', () => { ui.setTheme(k); mark(); });
        g.appendChild(b);
      }
      mark();
      return box;
    }
    function settingsForm() {
      const s = app.settings;
      const f = el('div', { class: 'card set-form' });
      // (wide: a list or a box, put under its label on a narrow screen; a checkbox stays beside it)
      const row = (label, input) => { const r = el('div', { class: 'field' + (input.type === 'checkbox' ? '' : ' wide') }); const l = el('label', null, label); r.appendChild(l); r.appendChild(input); f.appendChild(r); return input; };
      const select = (opts, val) => { const e = el('select'); for (const [v, l] of opts) { const o = el('option', { value: v }, l); if (String(v) === String(val)) o.selected = true; e.appendChild(o); } return e; };
      const check = (val) => { const e = el('input', { type: 'checkbox' }); e.checked = !!val; return e; };
      f.appendChild(themeChoice());
      const sym = row(t('symbols'), select([['us', t('sym_us')], ['iec', t('sym_iec')]], s.style));
      sym.addEventListener('change', () => { s.style = sym.value; changed(); });
      const wd = row(t('wheel_dir'), select([['auto', t('wheel_auto')], ['normal', t('wheel_normal')], ['inverted', t('wheel_inverted')]], s.wheelDir || 'auto'));
      wd.addEventListener('change', () => { s.wheelDir = wd.value; app.saveSettings(); });
      const fs = row(t('flow_scale'), select([['lin', t('flow_lin')], ['log', t('flow_log')]], s.flowScale));
      fs.addEventListener('change', () => { s.flowScale = fs.value; changed(true); });
      const dg = row(t('set_digits'), select([[3, '3'], [4, '4'], [5, '5']], s.digits));
      dg.addEventListener('change', () => { s.digits = +dg.value; changed(); });
      for (const [k, lab] of [['ivLoad', 'set_ivload'], ['showWireI', 'set_wirei'], ['rubber', 'set_rubber'], ['realDir', 'set_realdir'], ['showNames', 'set_names'], ['showValues', 'set_values'], ['showState', 'set_state'], ['opSupplies', 'set_opsup'], ['grid', 'set_grid'], ['colorV', 'colorV']]) {
        const c = row(t(lab), check(s[k]));
        c.addEventListener('change', () => { s[k] = c.checked; changed(); });
      }
      // the temperature: a number in the box, the unit fixed beside it
      const tmp = el('input', { type: 'text', value: String(s.tempC), inputmode: 'decimal' });
      const tw = el('div', { class: 'unit-in' }); tw.appendChild(tmp); tw.appendChild(el('span', null, '°C'));
      row(t('set_temp'), tw);
      tmp.addEventListener('change', () => { const v = parseFloat(tmp.value.replace(',', '.')); if (isFinite(v) && v > -100 && v < 300) { s.tempC = v; changed(true); } tmp.value = String(s.tempC); });
      // (the convention of the phasors of an electrotechnics sheet: it is the circuit's, and travels with it)
      const phr = row(t('set_phref'), select([['cos', t('set_phref_cos')], ['sin', t('set_phref_sin')]], app.power() ? app.phaseRef() : app.LS.get('dcs.sinref') === '1' ? 'sin' : 'cos'));
      phr.title = app.tp('set_phref_tip'); phr.id = 'set_phref';
      // (on an electrotechnics sheet it is the first line: that is where it is looked for)
      if (app.power()) f.insertBefore(phr.parentNode, f.firstChild);
      phr.addEventListener('change', () => app.setPhaseRef(phr.value));
      const qsm = row(t('set_qs'), select([['stack', t('set_qs_stack')], ['one', t('set_qs_one')]], s.qsStack === false ? 'one' : 'stack'));
      qsm.addEventListener('change', () => { s.qsStack = qsm.value === 'stack'; app.saveSettings(); ui.hideQuick(); });
      const dm = row(t('set_defmodel'), select([['ideal', t('model_ideal')], ['cvd', t('model_cvd')], ['exact', t('model_exact')]], s.defModel));
      dm.addEventListener('change', () => { s.defModel = dm.value; app.saveSettings(); });
      const all = el('div', { class: 'btnrow' });
      const sel = select([['ideal', t('model_ideal')], ['cvd', t('model_cvd')], ['exact', t('model_exact')]], s.defModel);
      const ap = el('button', { type: 'button', class: 'btn primary' }, t('apply'));
      ap.addEventListener('click', () => {
        app.checkpoint();
        for (const c of app.circuit.comps) {
          if (c.type === 'diode' || c.type === 'schottky' || c.type === 'zener') c.props.model = sel.value;
          else if ((c.type === 'led' || c.type === 'rgbled') && sel.value !== 'ideal') c.props.model = sel.value;
        }
        app.commit();
      });
      all.appendChild(sel); all.appendChild(ap);
      row(t('set_diodes'), all);
      return f;
    }
    function changed(resolve) {
      app.saveSettings();
      ui.syncControls();
      if (resolve) app.circuitChanged(); else { ui.update(); app.requestRender(); }
    }

    /* ---------- view chips and symbols ---------- */
    document.querySelectorAll('#viewbar [data-show]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.show;
      app.settings[k] = !app.settings[k];
      app.saveSettings();
      ui.syncControls();
      if (k === 'animate') app.circuitChanged();
      app.requestRender();
    }));
    ui.syncControls = function () {
      document.querySelectorAll('#viewbar [data-show]').forEach((b) => b.classList.toggle('on', !!app.settings[b.dataset.show]));
      // (the flow: of the current; on an electrotechnics sheet it comes and goes, in slow motion)
      const fb = document.querySelector('#viewbar [data-show=animate]');
      if (fb) fb.title = t(app.power() ? 'animate_pw' : 'animate');
      drawPalette();
    };

    /* ---------- typing a value: in place with a keyboard, on the keypad of the app on a touch screen ----------
     * o = { title, value, unit, min, max, apply(v) → false if refused } */
    // a value being typed (box in place or keypad) follows a change made elsewhere, e.g. by its slider
    ui.syncEdit = function (anchor, v) {
      if (anchor._editSync) anchor._editSync(v);
      if (DCS.keypad && DCS.keypad.sync) DCS.keypad.sync(anchor, v);
    };
    ui.editValue = function (anchor, o) {
      if (TOUCH.matches) { DCS.keypad.open(Object.assign({ anchor }, o)); return; }
      const inp = el('input', { type: 'text', class: 'qs-edit', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false' });
      const txt = (v) => U.format(v, '', { digits: 6, trim: true, zero: 1e-30 }).replace(/\s+/g, '');
      inp.value = txt(o.value);
      inp.title = o.unit || '';
      anchor.hidden = true;
      anchor.after(inp);
      inp.focus(); inp.select();
      let done = false, last = o.value;
      // the value changed elsewhere meanwhile (its slider moved): the box shows it, selected (typing replaces it)
      anchor._editSync = (v) => {
        if (done || !isFinite(v) || v === last) return;
        last = v; inp.value = txt(v); inp.classList.remove('bad');
        if (document.activeElement === inp) inp.select();
      };
      const end = () => { done = true; inp.remove(); anchor.hidden = false; delete anchor._editSync; };
      const accept = () => {
        if (done) return;
        const v = U.parse(inp.value.replace(/%$/, ''));
        if (!isFinite(v) || (o.min != null && v < o.min) || (o.max != null && v > o.max) || o.apply(v) === false) { inp.classList.add('bad'); return false; }
        end();
        return true;
      };
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); accept(); }
        else if (e.key === 'Escape') { e.preventDefault(); end(); }
        else inp.classList.remove('bad');
      });
      inp.addEventListener('blur', () => { if (!done && !accept()) end(); });
      inp.addEventListener('pointerdown', (e) => e.stopPropagation());
    };

    /* ---------- the time: pause / play; with capacitors or inductors, from t = 0 again, transient or steady
     * state; the speed of the slow motion; the instant shown ---------- */
    $('waveBtn').addEventListener('click', () => app.toggleWave());
    $('simReset').addEventListener('click', () => app.simReset());
    $('simMode').addEventListener('click', (e) => { const b = e.target.closest('button[data-m]'); if (b) app.simMode(b.dataset.m === 'ss'); });
    $('simSpeed').addEventListener('click', () => { const S = app.sim.SPEEDS, k = S.indexOf(app.sim.speed()); app.simSpeed(S[(k + 1) % S.length]); });
    const speedText = (v) => '×' + (v === 0.25 ? '¼' : v === 0.5 ? '½' : v);
    let simTimeText = '';
    ui.syncWaveChip = function () {
      if (app.digital()) { if (ui.digi) ui.digi.syncBar(); return; }
      if (app.power() && ui.pw) ui.pw.syncBar();
      if ($('simSpeed').hidden) $('simSpeed').hidden = false;
      // (an electrotechnics sheet with no diode: no time to show)
      if (!app.instants()) { if (!$('waveBtn').hidden) $('waveBtn').hidden = true; if (!$('simbar').hidden) $('simbar').hidden = true; return; }
      const b = $('waveBtn'), sim = app.sim, dyn = sim.active, on = dyn ? sim.runs() || (sim.mode() === 'tr') : app.waving();
      if (b.hidden === on) b.hidden = !on;
      const p = C.wave.paused;
      b.classList.toggle('paused', p);
      const s = app.tp(p ? 'wave_play' : 'wave_pause');
      if (b.title !== s) { b.title = s; b.setAttribute('aria-label', s); }
      // the simulation bar
      const bar = $('simbar'), timed = app.timed();
      if (bar.hidden === timed) bar.hidden = !timed;
      if (!timed) return;
      const rs = $('simReset'), md = $('simMode'), sp = $('simSpeed'), tm = $('simTime');
      // (an electrotechnics sheet: always the steady state, nothing to start again)
      const fixed = dyn && !app.power();
      if (rs.hidden === fixed) rs.hidden = !fixed;
      if (md.hidden === fixed) md.hidden = !fixed;
      const ss = sim.mode() === 'ss';
      // (the steady state dimmed when the circuit is known to have none: its button then says why)
      const why = dyn && !ss ? sim.ssWhy() : null;
      md.querySelectorAll('button').forEach((q) => {
        const isSS = q.dataset.m === 'ss', act = isSS === ss, na = isSS && !!why;
        if (q.classList.contains('on') !== act) q.classList.toggle('on', act);
        if (q.classList.contains('na') !== na) q.classList.toggle('na', na);
        const tt = na ? app.ssText(why) : app.tp(isSS ? 'sim_ss_tip' : 'sim_tr_tip');
        if (q.title !== tt) q.title = tt;
      });
      const rt = app.tp(ss ? 'sim_reset_ss' : 'sim_reset');
      if (rs.title !== rt) { rs.title = rt; rs.setAttribute('aria-label', rt); }
      const st = speedText(sim.speed());
      if (sp.textContent !== st) sp.textContent = st;
      const spt = app.tp('sim_speed', { t: U.format(sim.viewSpan(), 's', { trim: true }), s: U.format(16 / sim.speed(), 's', { trim: true, digits: 2 }) });
      if (sp.title !== spt) sp.title = spt;
      // the instant: in the transient, the time since t = 0; in steady state, the time inside the period
      const still = dyn && ss && !(sim.ss && sim.ss.table);
      if (tm.hidden !== still) tm.hidden = still;
      if (!still) {
        let tv = C.wave.t;
        if (dyn && ss && sim.ss && sim.ss.T) tv = ((tv % sim.ss.T) + sim.ss.T) % sim.ss.T;
        else if (!dyn) { const vs = sim.viewSpan() / 2 / Math.pow(2, sim.zoomOf()); if (vs > 0) tv = tv % vs; }   // (within the period)
        const txt = 't = ' + U.format(tv, 's', { digits: 3 });
        if (txt !== simTimeText) { simTimeText = txt; tm.textContent = txt; }
      }
    };
    // the panel follows the varying sources a few times a second, unless something in it is in use (a field
    // being typed in, a drop-down open, a slider held): it would be drawn again under the finger
    let sideHeld = false;
    $('side').addEventListener('pointerdown', () => { sideHeld = true; });
    window.addEventListener('pointerup', () => { sideHeld = false; }, true);
    window.addEventListener('pointercancel', () => { sideHeld = false; }, true);
    // (a field being typed in or a drop-down open: a button that keeps the focus after a click does not count)
    const paneBusy = () => { const a = document.activeElement; return sideHeld || !!(a && $('side').contains(a) && a.matches('input, select, textarea')); };
    let waveRefresh = false;   // the panel drawn again for the varying sources only (see eqCard)
    ui.refreshPane = function () {
      // (an electrotechnics sheet: RMS values and powers, the same as the time runs)
      if (paneBusy() || (tab !== 'props' && tab !== 'results') || app.power()) return;
      const pane = $('pane-' + tab), y = pane.scrollTop;
      waveRefresh = true;
      try { if (tab === 'props') renderProps(); else renderResults(); } finally { waveRefresh = false; }
      pane.scrollTop = y;
    };

    /* ---------- zoom buttons ---------- */
    $('zoomIn').addEventListener('click', () => app.zoomAt(1.25, app.renderer.w / 2, app.renderer.h / 2));
    $('zoomOut').addEventListener('click', () => app.zoomAt(0.8, app.renderer.w / 2, app.renderer.h / 2));
    $('zoomFit').addEventListener('click', () => app.fit());

    /* ---------- selection toolbar ---------- */
    $('selbar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      switch (b.dataset.act) {
        case 'rotate': if (app.tool === 'place') app.rotatePlace(); else app.rotateSel(); break;
        case 'flip': app.mirror('h'); break;
        case 'flipv': app.mirror('v'); break;
        case 'diag': if (app.tool === 'place') app.diagPlace(); else app.diagSel(); syncSelbar(); break;
        case 'cancel': app.setTool('select'); break;
        case 'rubber':
          app.settings.rubber = !app.settings.rubber;
          app.saveSettings();
          app.toast(t(app.settings.rubber ? 'rubber_on' : 'rubber_off'));
          syncSelbar();
          break;
        case 'edit': app.openProps(true); break;
        // the floating slider of the main value (as with a long press); pressed while it is open: closes it
        case 'slider': {
          const c = app.selectedComps()[0];
          if (!c) break;
          if (ui.hasQuick(c)) ui.removeQuick(c); else ui.showQuick(c);
          syncSelbar();
          break;
        }
        case 'dup': app.duplicateSel(); break;
        case 'del': app.deleteSel(); break;
        case 'thev': {
          // (an electrotechnics sheet: the triangles of the selection)
          if (app.power()) { app.thev = null; app.port = null; ui.sweep.openView('r', { tr: app.selectedComps().map(q => q.id) }); app.requestRender(); break; }
          const c = app.selectedComps()[0]; if (c) app.portFromComp(c); break;
        }
        case 'sweep': ui.sweep.fromSelection(b); break;
        case 'tplot': ui.sweep.fromSelection(b, true); break;
        case 'swop': {
          const c = app.selectedComps()[0];
          if (c && C.toggles(c)) { app.checkpoint(); C.throwSwitch(c); app.commit(); }
          break;
        }
      }
    });
    function syncSelbar() {
      syncSelbar0();
      ui.placeSelbar();
    }
    /* the selection toolbar stays clear of the plot windows: at its place (bottom, centred) when it is free;
     * otherwise centred in the free part of the bottom strip beside the windows; otherwise just above them */
    ui.placeSelbar = function () {
      const bar = $('selbar'), st = $('stage');
      Object.assign(bar.style, { left: '', right: '', bottom: '', marginLeft: '', marginRight: '', maxWidth: '' });
      if (bar.hidden) return;
      const wins = Array.from(st.querySelectorAll('.monitor, .qslider')).filter(w => !w.hidden && w.offsetWidth && !w.classList.contains('max') && !w.classList.contains('ghost'));
      if (!wins.length) return;
      const box = (e) => [e.offsetLeft, e.offsetTop, e.offsetLeft + e.offsetWidth, e.offsetTop + e.offsetHeight];
      const hit = (a, q) => a[2] > q[0] && a[0] < q[2] && a[3] > q[1] && a[1] < q[3];
      const b = box(bar);
      const over = wins.map(box).filter(q => hit(b, q));
      if (!over.length) return;
      const W = st.clientWidth, H = st.clientHeight, bw = bar.offsetWidth, bh = bar.offsetHeight;
      // the free stretches of the strip the toolbar is in (the zoom buttons on the right stay clear)
      const inStrip = wins.map(box).filter(q => q[3] > b[1] && q[1] < b[3]).sort((p, q) => p[0] - q[0]);
      let x = 6, best = null, widest = null;
      for (const q of inStrip.concat([[W - 56, 0, W, 0]])) {
        const w = q[0] - 6 - x;
        if (w >= bw && (!best || w > best[1])) best = [x, w];
        if (!widest || w > widest[1]) widest = [x, w];
        x = Math.max(x, q[2] + 6);
      }
      if (best) { Object.assign(bar.style, { left: Math.round(best[0] + (best[1] - bw) / 2) + 'px', right: 'auto', marginLeft: '0', marginRight: '0' }); return; }
      // above the windows it was over (the circuit is fitted with room for it there)
      const top = Math.min(...over.map(q => q[1]));
      if (top - bh - 8 >= 46) { bar.style.bottom = (H - top + 8) + 'px'; return; }
      // no room for all of it (a phone held sideways, a column of plots): narrower, in the widest free stretch;
      // its buttons scroll sideways under the finger
      if (widest && widest[1] >= 120) Object.assign(bar.style, { left: Math.round(widest[0]) + 'px', right: 'auto', marginLeft: '0', marginRight: '0', maxWidth: Math.round(widest[1]) + 'px' });
    };
    function syncSelbar0() {
      const bar = $('selbar'), was = bar.hidden;
      syncSelbar1(bar);
      // separators only between groups that have a button shown
      let seen = false, pend = null;
      for (const e of bar.children) {
        if (e.classList.contains('sel-sep')) { e.hidden = true; if (seen) pend = e; continue; }
        if (e.hidden) continue;
        if (pend) { pend.hidden = false; pend = null; }
        seen = true;
      }
      // it appears: a short entrance (rises, its edge lights up)
      if (was && !bar.hidden) { bar.classList.remove('enter'); void bar.offsetWidth; bar.classList.add('enter'); }
    }
    $('selbar').addEventListener('animationend', () => $('selbar').classList.remove('enter'));
    function syncSelbar1(bar) {
      const cs = app.selectedComps();
      const placing = app.tool === 'place';
      // (not while the component that varies in a DC sweep is being chosen: a tap there is not a selection)
      bar.hidden = !((app.tool === 'select' && app.sel.size) || placing) || !!app.sweepPicking;
      // a switch that is being opened and closed: the toolbar gets out of the way (a long press brings it back)
      if (!placing && app.selbarQuiet && app.sel.size === 1 && app.sel.has(app.selbarQuiet)) bar.hidden = true;
      bar.querySelector('[data-act=cancel]').hidden = !placing;
      for (const a of ['edit', 'slider', 'thev', 'dup', 'del', 'rubber']) bar.querySelector(`[data-act=${a}]`).hidden = placing;
      bar.querySelector('[data-act=rubber]').classList.toggle('off', !app.settings.rubber);
      bar.querySelector('[data-act=sweep]').hidden = placing || app.digital() || app.power() || !(ui.sweep && ui.sweep.canMeasure());
      // the oscilloscope: against time, in one tap, while a source varies
      bar.querySelector('[data-act=tplot]').hidden = placing || app.digital() || !app.timed() || !(ui.sweep && ui.sweep.canMeasure());
      // (an electrotechnics sheet: 45°, for the two-terminal elements)
      const dg = bar.querySelector('[data-act=diag]');
      dg.hidden = !(placing ? app.place && app.canDiag(app.place.type) : cs.some(c => app.canDiag(c.type)));
      dg.classList.toggle('on', placing ? !!(app.place && app.place.diag) : cs.some(c => c.diag));
      if (placing) {
        bar.querySelector('[data-act=rotate]').hidden = false;
        bar.querySelector('[data-act=flip]').hidden = false;
        bar.querySelector('[data-act=flipv]').hidden = false;
        return;
      }
      bar.querySelector('[data-act=dup]').hidden = false;
      bar.querySelector('[data-act=del]').hidden = false;
      const one = cs.length === 1 && app.sel.size === 1 ? cs[0] : null;
      bar.querySelector('[data-act=rotate]').hidden = !cs.length;
      bar.querySelector('[data-act=flip]').hidden = !cs.length;
      bar.querySelector('[data-act=flipv]').hidden = !cs.length;
      bar.querySelector('[data-act=edit]').hidden = app.sel.size !== 1;
      bar.querySelector('[data-act=thev]').hidden = app.power() ? !cs.some(c => c.type !== 'ground') : !(one && C.TYPES[one.type].terms.length === 2) || app.digital();
      const slb = bar.querySelector('[data-act=slider]');
      slb.hidden = !(one && !app.digital() && app.valueKey(one) && !(app.quizHidden && app.quizHidden()));
      slb.classList.toggle('on', !!(one && ui.hasQuick && ui.hasQuick(one)));
      // a selected switch: open / close it (push button: held while the button is pressed)
      const sw = bar.querySelector('[data-act=swop]');
      const hand = one && (C.toggles(one) || one.type === 'button' || one.type === 'dbtn');
      sw.hidden = !hand;
      if (hand) {
        const s = app.tp(one.type === 'spdt' ? 'sw_do_throw' : one.type === 'switch' ? (one.props.closed ? 'sw_do_open' : 'sw_do_close') : 'pb_do_press');
        sw.title = s; sw.setAttribute('aria-label', s);
        sw.classList.toggle('on', one.type === 'spdt' ? C.spdtPos(one) === 1 : one.type === 'dbtn' ? C.pressed.has(one.id) : C.isClosed(one));
      }
    }
    {
      // the push button stays pressed while the toolbar button is held
      const b = $('selbar').querySelector('[data-act=swop]');
      let held = null;
      const up = () => { if (held) { C.pressed.delete(held); held = null; app.circuitChanged(false); } };
      b.addEventListener('pointerdown', (e) => {
        const c = app.selectedComps()[0];
        if (!c || (c.type !== 'button' && c.type !== 'dbtn')) return;
        held = c.id; C.pressed.add(c.id); app.circuitChanged(true);
        try { b.setPointerCapture(e.pointerId); } catch (_) {}
      });
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    }

    /* ---------- hints, tips, toasts ---------- */
    app.hint = function (text) { const h = $('hintbar'); h.hidden = !text; h.textContent = text || ''; };
    let toastTimer = 0;
    app.toast = function (text, ms) {
      const e = $('toast');
      e.textContent = text; e.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { e.hidden = true; }, ms || 2200);
    };
    let lastTip = null;
    app.tip = function (h, p) {
      const tip = $('tip');
      lastTip = h && p ? [h, p] : null;
      // (an open quiz question: the simulated values stay hidden, also here)
      const res = app.result && app.result.ok && !(app.quizHidden && app.quizHidden()) ? app.result : null;
      if (!h || !p || (!res && h.kind !== 'mark') || !HOVER.matches) { tip.hidden = true; return; }
      let html = '';
      if (h.kind === 'mark') html = esc(app.tp(h.probe ? 'tip_flip_i' : 'tip_flip'));
      else if (res.digital) html = ui.digi ? ui.digi.tip(h) : '';
      else if (app.power() && ui.pw) { html = ui.pw.tip(h); if (!html) { tip.hidden = true; return; } }
      else if (h.kind === 'node') html = `${t('node')} ${esc(app.net.nodes[h.node].name)}: <b>${fmt(res.v[h.node], 'V')}</b>`;
      else if (h.kind === 'wire' || h.kind === 'wend') {
        const nd = app.net.wireNode.get(h.wire.id);
        html = `${t('node')} ${esc(app.net.nodes[nd].name)}: <b>${fmt(res.v[nd], 'V')}</b>`;
        const pieces = (app.wireCur && app.wireCur.get(h.wire.id)) || [];
        if (pieces.length === 1) html += ` · I ${pieces[0].loop ? '?' : fmt(Math.abs(pieces[0].i), 'A')}`;
      } else if (h.kind === 'term') {
        const nd = app.net.compNodes.get(h.comp.id)[h.idx];
        html = `${esc(h.comp.name || '')} ${C.TYPES[h.comp.type].termNames ? C.TYPES[h.comp.type].termNames[h.idx] : ''} : <b>${fmt(res.v[nd], 'V')}</b>`;
      } else if (h.kind === 'comp') {
        const r = res.el[h.comp.id];
        if (!r) { tip.hidden = true; return; }
        html = `<b>${esc(h.comp.name || app.tp('c_' + h.comp.type))}</b>`;
        // over a supply stub of an op-amp: what it is (it cannot be wired)
        if (h.comp.type === 'opamp' && app.settings.opSupplies !== false && p && p.x !== undefined) {
          const [lx, ly] = C.toLocal(h.comp, p.x, p.y), cp = h.comp.props;
          if (Math.abs(lx - C.SUP_X) < 0.6 && Math.abs(ly) > C.SUP_Y0 - 0.1) {
            const upper = Math.sign(ly) === C.opampUp(h.comp);
            const rv = cp.sat ? (upper ? Math.max(cp.Vpos, cp.Vneg) : Math.min(cp.Vpos, cp.Vneg)) : null;
            html += ' · ' + t('op_sup_tip', { r: rv == null ? (upper ? 'V+' : 'V−') : (rv > 0 ? '+' : '') + fmt(rv, 'V') });
            tip.innerHTML = html; tip.hidden = false;
          }
        }
        if (r.v !== undefined) html += ` · V ${fmt(r.v, 'V')} · I ${fmt(r.i, 'A')} · P ${fmt(r.p, 'W')}`;
        if (h.comp.type === 'opamp') html += ` · Vo ${fmt(r.vout, 'V')}`;
        if (h.comp.type === 'bjt') html += ` · I<sub>C</sub> ${fmt(r.ic, 'A')} · V<sub>CE</sub> ${fmt(r.vce, 'V')}`;
        if (h.comp.type === 'mosfet') html += ` · I<sub>D</sub> ${fmt(r.id, 'A')} · V<sub>DS</sub> ${fmt(r.vds, 'V')} · ${t('mos_' + r.state)}`;
      }
      if (!html) { tip.hidden = true; return; }
      tip.innerHTML = html;
      tip.hidden = false;
      const st = $('stage').getBoundingClientRect();
      let x = p.sx + 14, y = p.sy + 16;
      if (x + tip.offsetWidth > st.width - 6) x = p.sx - tip.offsetWidth - 10;
      if (y + tip.offsetHeight > st.height - 6) y = p.sy - tip.offsetHeight - 10;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    };

    /* ---------- side panel / bottom sheet ---------- */
    document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => ui.showTab(b.dataset.tab, false)));
    ui.currentTab = () => tab;
    ui.showTab = function (name, open) {
      // (an electrotechnics sheet has no third tab: its triangles and its phasors are views of the plots; a name
      // kept from an older version is not a tab any more)
      if (!['props', 'results', 'thev', 'quiz'].includes(name) || (name === 'thev' && app.power())) name = 'props';
      tab = name;
      if (name !== 'thev' && app.overlay.hl) { app.overlay.hl = null; app.requestRender(); }
      document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
      for (const n of ['props', 'results', 'thev', 'quiz']) $('pane-' + n).hidden = n !== name;
      if (open && !$('side').classList.contains('open')) { $('side').classList.add('open'); if (ui.isDocked && ui.isDocked()) app.LS.set('dcs.dockOpen', '1'); }
      ui.update();
    };
    /* touch layout on a large screen (tablet, touch monitor): the panel is docked on the right of the circuit
     * instead of a sheet from the bottom; its width is dragged on its left edge (kept), ⌃ widens it, ⌄ hides it */
    const DOCK = window.matchMedia('(min-width: 900px) and (min-height: 521px)');
    ui.isDocked = () => DOCK.matches;
    $('sheetBtn').addEventListener('click', () => { $('side').classList.toggle('open'); if (ui.isDocked()) app.LS.set('dcs.dockOpen', $('side').classList.contains('open') ? '1' : '0'); });
    // phone: close the bottom sheet (button, tap on the grip, drag it down, tap on the empty circuit);
    // auto (a tap on the circuit, a tool chosen): not the docked panel, which covers nothing
    ui.closeSheet = function (auto) {
      if (auto && ui.isDocked()) return;
      const s = $('side');
      s.classList.remove('open', 'dragging'); s.style.transform = '';
      if (ui.isDocked()) app.LS.set('dcs.dockOpen', '0');
    };
    {
      const side = $('side'), MINW = 300;
      const maxW = () => Math.round(window.innerWidth * 0.62);
      let w = parseFloat(app.LS.get('dcs.dockW')) || 0;
      const setW = (x) => { if (x) side.style.setProperty('--dock-w', Math.round(x) + 'px'); else side.style.removeProperty('--dock-w'); };
      setW(w ? Math.min(maxW(), w) : 0);
      // docked: open at start unless it was hidden
      const syncDock = () => {
        if (ui.isDocked() && app.LS.get('dcs.dockOpen') !== '0') side.classList.add('open');
      };
      syncDock();
      ui.syncDock = syncDock;
      (DOCK.addEventListener ? DOCK.addEventListener('change', syncDock) : DOCK.addListener(syncDock));
      let d = null;
      const h = $('dockHandle');
      h.addEventListener('pointerdown', (e) => {
        if (!ui.isDocked()) return;
        e.preventDefault();
        d = { id: e.pointerId, x0: e.clientX, w0: side.offsetWidth };
        side.classList.add('dragging');
        try { h.setPointerCapture(e.pointerId); } catch (_) {}
      });
      h.addEventListener('pointermove', (e) => {
        if (!d || d.id !== e.pointerId) return;
        side.classList.remove('maxed');
        setW(Math.max(MINW, Math.min(maxW(), d.w0 - (e.clientX - d.x0))));
      });
      const end = (e) => {
        if (!d || d.id !== e.pointerId) return;
        const nw = d.w0 - (e.clientX - d.x0);
        d = null;
        side.classList.remove('dragging');
        // dragged far to the right: hidden
        if (nw < MINW - 80) { setW(w ? Math.min(maxW(), w) : 0); ui.closeSheet(); return; }
        w = Math.max(MINW, Math.min(maxW(), nw)); app.LS.set('dcs.dockW', String(w));
      };
      h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    }
    /* The plots on a large screen (oscilloscope, DC sweep, chronogram of a digital sheet) are attached to the window,
     * under the circuit or beside it, as in Bloquitos; or detached, windows over the circuit (both asked by Franco,
     * 30/12/2026). Four buttons of the header, always in the same place, say where they stand and whether the panel shows: the plots
     * under the circuit, beside it, detached, and the panel; one that is on puts its part away, and brings it back.
     * Kept: the place (dcs.plotPos), the width and the height. Not kept: plots put away — a new curve shows them.
     * On a smaller screen the plots have their fixed place over the circuit (ui.arrange). */
    {
      const pdock = $('plotDock'), side = $('side'), appEl = $('app'), MINW = 300, MINH = 170, STAGE = 380;
      const maxW = () => Math.round(window.innerWidth * 0.62), maxH = () => Math.round(window.innerHeight * 0.68);
      let w = parseFloat(app.LS.get('dcs.plotW')) || 0, h = parseFloat(app.LS.get('dcs.plotH')) || 0, off = false;
      const setVar = (k, x) => { if (x) pdock.style.setProperty(k, Math.round(x) + 'px'); else pdock.style.removeProperty(k); };
      const apply = () => { setVar('--plot-w', w ? Math.max(MINW, Math.min(maxW(), w)) : 0); setVar('--plot-h', h ? Math.max(MINH, Math.min(maxH(), h)) : 0); };
      apply();
      ui.plotPos = () => app.LS.get('dcs.plotPos') || (app.demo || window.innerWidth >= 1200 ? 'side' : 'bottom');   // (until one is chosen: where the circuit keeps most room)
      const pins = [];
      /** A window that is attached there. redraw: the window drawn again once it has its place. */
      ui.pinnable = function (win, redraw) {
        pins.push({ win, redraw });
        // (in its title bar: detach it from there, attach it again)
        const b = win._pop = document.createElement('button');
        b.type = 'button'; b.className = 'btn sw-pop sw-w'; b.hidden = true;
        b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M10 4.500H6A1.500 1.500 0 0 0 4.500 6v12A1.500 1.500 0 0 0 6 19.500h12a1.500 1.500 0 0 0 1.500-1.500v-4"/><path d="M14 4.500h5.500V10M19.500 4.500 11.500 12.500"/></svg>';
        b.addEventListener('click', () => ui.setLayout('float'));
        const hd = win.querySelector('.mon-head'); hd.insertBefore(b, hd.lastElementChild);
      };
      const live = () => pins.filter((p) => !p.win.hidden);
      ui.hasPlots = () => live().length > 0;
      let was = '', wasLive = 0;
      ui.placePlots = function () {
        const open = side.classList.contains('open'), dock = ui.isDocked(), pos = ui.plotPos(), loose = pos === 'float';
        // (a curve where there was none: the plots show)
        const n = live().length;
        if (n && !wasLive) off = false;
        wasLive = n;
        let any = false, moved = false;
        for (const p of pins) {
          const q = p.win, want = dock && !loose && !q.hidden && !q.classList.contains('max');
          if (want && q.parentNode !== pdock) { pdock.appendChild(q); moved = true; }
          if (!want && q.parentNode !== $('stage')) {
            $('stage').appendChild(q); moved = true;
            delete q.dataset.placed;
            for (const k of ['left', 'top', 'right', 'bottom', 'width']) q.style[k] = '';
          }
          q.classList.toggle('pinned', want);
          if (q._pop) { q._pop.hidden = !dock || q.classList.contains('max'); q._pop.classList.toggle('on', loose); q._pop.title = app.tp(loose ? 'pop_in' : 'pop_out'); q._pop.setAttribute('aria-label', q._pop.title); }
          any = any || want;
        }
        const shown = any && !off;
        // beside the circuit, with the panel: only where all three hold; else the last one shown keeps the place
        if (shown && pos === 'side' && open && window.innerWidth - side.offsetWidth - (w ? Math.min(maxW(), w) : Math.min(440, 0.34 * window.innerWidth)) < STAGE + 24) {
          if (was.startsWith('side')) { off = true; return ui.placePlots(); }      // (the panel has just been opened)
          side.classList.remove('open');                                            // (the plots have; the panel comes back with its button)
          return ui.placePlots();
        }
        appEl.classList.toggle('plot-pinned', shown);
        appEl.classList.toggle('plot-bottom', shown && pos === 'bottom');
        const now = shown ? pos : '';
        // (moved: detached while the plots were put away, `now` is '' before and after; not arranged, the window kept
        // the height of its column and the whole width, its title bar above the circuit area, out of reach)
        if (now !== was || moved) {
          was = now;
          requestAnimationFrame(() => { app.renderer.resize(); app.fit(); ui.clampFloats(); for (const p of pins) if (!p.win.hidden) p.redraw(); });
        }
        ui.syncLayout();
      };
      /** The three buttons: what each stands for, whether it shows */
      ui.syncLayout = function () {
        const shown = appEl.classList.contains('plot-pinned'), pos = ui.plotPos();
        document.querySelectorAll('#layCtl [data-lay]').forEach((b) => {
          const k = b.dataset.lay, on = k === 'panel' ? side.classList.contains('open') : k === 'float' ? pos === k && ui.hasPlots() : shown && pos === k;
          b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
          const name = app.tp('lay_' + k), tip = on ? k === 'float' ? app.tp('pop_in') : app.tp('lay_hide', { what: name }) : name;
          b.title = tip; b.setAttribute('aria-label', tip);
        });
        const hd = $('plotHandle'); hd.title = app.tp(pos === 'bottom' ? 'dock_resize_h' : 'dock_resize');
      };
      ui.setLayout = function (k) {
        if (k === 'panel') { if (side.classList.contains('open')) ui.closeSheet(); else { side.classList.add('open'); app.LS.set('dcs.dockOpen', '1'); } return; }
        const shown = appEl.classList.contains('plot-pinned'), was0 = ui.plotPos();
        if (was0 !== 'float') app.LS.set('dcs.plotBack', was0);
        // (detached already: attached again, where the plots were)
        if (k === 'float' && was0 === 'float') k = app.LS.get('dcs.plotBack') || 'side';
        if (!ui.hasPlots()) {
          app.LS.set('dcs.plotPos', k);
          // (a plot that was closed comes back, there)
          if (app.digital()) { if (!app.circuit.chrono) { app.digSet('chrono', 1); return; } }
          else if (ui.plotBack && ui.plotBack()) return;
          // (an electrotechnics sheet: its curves, its phasors and its triangles, of the source to begin with)
          else if (app.power() && app.circuit.comps.length && ui.sweep.openView()) return;
          ui.syncLayout();
          app.toast(app.tp(app.digital() ? 'lay_noplot_d' : 'lay_noplot'));
          return;
        }
        if (shown && ui.plotPos() === k) off = true; else { off = false; app.LS.set('dcs.plotPos', k); if (k === 'side') was = ''; }
        ui.placePlots();
      };
      $('layCtl').addEventListener('click', (e) => { const b = e.target.closest('[data-lay]'); if (b) ui.setLayout(b.dataset.lay); });
      // the panel shown or hidden, the screen turned
      new MutationObserver(() => ui.placePlots()).observe(side, { attributes: true, attributeFilter: ['class'] });
      (DOCK.addEventListener ? DOCK.addEventListener('change', () => ui.placePlots()) : DOCK.addListener(() => ui.placePlots()));
      window.addEventListener('resize', apply);
      // the height of the plots in their place: beside the circuit they take all of it (asked by Franco); the equations
      // under them stay in sight, up to a third of the column
      ui.sizePinned = function () {
        const swin = ui.sweep && ui.sweep.win;
        if (!swin || !swin.classList.contains('pinned') || !appEl.classList.contains('plot-pinned')) return false;
        if (ui.plotPos() === 'bottom') return false;      // (all the height there is: the style sheet does it)
        const pc = swin.querySelector('.mon-cv'), eq = swin.querySelector('.sw-eq'), before = pc.style.height;
        // (the views of an electrotechnics sheet scroll in their box when they do not fit: the box takes what is
        // left of the column whatever they would like)
        const views = swin.classList.contains('pviews'), minH = views ? 150 : swin._pref(pdock.clientWidth).minH;
        // (what is around the plots, measured with the plots small and cut: content that overflows their box, or a
        // least height of the style sheet, counted as « around » left them a part of the column and a blank under it)
        const ov = pc.style.overflow, top = pc.scrollTop;
        // (nor the bar of that box, laid over it: it is as tall as the box was)
        const sb = Array.from(swin.children).filter((e) => e.classList.contains('sbar'));
        sb.forEach((e) => { e.style.display = 'none'; });
        pc.style.overflow = 'hidden'; pc.style.height = minH + 'px';
        const eqH = eq && !eq.hidden ? eq.offsetHeight : 0, chrome = swin.scrollHeight - pc.offsetHeight - eqH;
        pc.style.overflow = ov;
        sb.forEach((e) => { e.style.display = ''; });
        pc.style.height = Math.round(Math.max(minH, pdock.clientHeight - chrome - Math.min(eqH, pdock.clientHeight / 3) - 8)) + 'px';
        if (top) pc.scrollTop = top;
        return pc.style.height !== before;
      };
      // the edge on the side of the circuit changes the width, or the height (kept)
      let d = null;
      const hd = $('plotHandle');
      const size = (e) => (d.bottom ? Math.max(MINH, Math.min(maxH(), d.s0 - (e.clientY - d.p0))) : Math.max(MINW, Math.min(maxW(), d.s0 - (e.clientX - d.p0))));
      hd.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const bottom = ui.plotPos() === 'bottom';
        d = { id: e.pointerId, bottom, p0: bottom ? e.clientY : e.clientX, s0: bottom ? pdock.offsetHeight : pdock.offsetWidth };
        pdock.classList.add('dragging');
        try { hd.setPointerCapture(e.pointerId); } catch (_) {}
      });
      hd.addEventListener('pointermove', (e) => { if (d && d.id === e.pointerId) setVar(d.bottom ? '--plot-h' : '--plot-w', size(e)); });
      const end = (e) => {
        if (!d || d.id !== e.pointerId) return;
        const x = size(e), b = d.bottom;
        d = null;
        pdock.classList.remove('dragging');
        if (b) { h = x; app.LS.set('dcs.plotH', String(h)); } else { w = x; app.LS.set('dcs.plotW', String(w)); }
        apply();
        requestAnimationFrame(() => { app.renderer.resize(); app.fit(); });
      };
      hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
      // (its size changes: the plots follow)
      if (typeof ResizeObserver !== 'undefined') { let raf = 0; new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!appEl.classList.contains('plot-pinned')) return; ui.sizePinned(); for (const p of live()) p.redraw(); }); }).observe(pdock); }
    }
    $('sheetClose').addEventListener('click', (e) => { e.stopPropagation(); ui.closeSheet(); });
    {
      // the height of the sheet: dragging its grip or its tab bar up or down resizes it (kept, as a fraction of
      // the screen height); dragged very low it closes; ⌃ fills the screen and brings it back; a short tap on
      // the grip closes it
      const side = $('side');
      const MINH = 150;
      const maxH = () => window.innerHeight - 6;
      let frac = parseFloat(app.LS.get('dcs.sheetFrac')) || 0, before = 0;
      const setH = (h) => { if (h) side.style.setProperty('--sheet-h', Math.round(h) + 'px'); else side.style.removeProperty('--sheet-h'); side.classList.toggle('maxed', !!h && h >= maxH() - 2); };
      const applyFrac = () => setH(frac ? Math.max(MINH, Math.min(maxH(), frac * window.innerHeight)) : 0);
      applyFrac();
      window.addEventListener('resize', applyFrac);
      const keep = (h) => { frac = h / window.innerHeight; app.LS.set('dcs.sheetFrac', String(frac)); };
      $('sheetMax').addEventListener('click', (e) => {
        e.stopPropagation();
        if (side.classList.contains('maxed')) { setH(before > 0 ? before : 0); if (before > 0) keep(before); else { frac = 0; app.LS.set('dcs.sheetFrac', ''); } }
        else { before = frac ? side.offsetHeight : 0; setH(maxH()); keep(maxH()); }
      });
      let d = null;
      const start = (e, el, isGrip) => {
        if (ui.isDocked() || e.target.closest('.sheet-close')) return;
        d = { id: e.pointerId, y0: e.clientY, dy: 0, el, isGrip, drag: false, h0: side.offsetHeight };
      };
      const move = (e) => {
        if (!d || d.id !== e.pointerId) return;
        d.dy = e.clientY - d.y0;
        if (!d.drag && Math.abs(d.dy) > 8) { d.drag = true; side.classList.add('dragging'); try { d.el.setPointerCapture(e.pointerId); } catch (_) {} }
        if (!d.drag) return;
        const h = d.h0 - d.dy;
        // above the minimum the sheet changes height; below it, it slides down (about to close)
        if (h >= MINH) { setH(Math.min(maxH(), h)); side.style.transform = ''; }
        else { setH(MINH); side.style.transform = `translateY(${MINH - h}px)`; }
      };
      const end = (e) => {
        if (!d || d.id !== e.pointerId) return;
        const h = d.h0 - d.dy;
        const close = d.drag ? h < MINH - 40 : d.isGrip;
        const dragged = d.drag, h0 = d.h0;
        d = null;
        side.classList.remove('dragging'); side.style.transform = '';
        if (dragged) {
          if (close) setH(h0);
          else { const hh = Math.max(MINH, Math.min(maxH(), h)); setH(hh); keep(hh); }
        }
        if (close) ui.closeSheet();
        // a drag on the tab bar must not also switch tabs
        if (dragged) { const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, true), 50); }
      };
      for (const [el, isGrip] of [[$('sheetGrip'), true], [side.querySelector('.tabs'), false]]) {
        el.addEventListener('pointerdown', (e) => start(e, el, isGrip));
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
      }
    }
    app.openProps = function (focus) {
      ui.showTab('props', true);
      // (with a mouse and a keyboard, the panel docked beside the circuit: the value is ready to be typed; on
      // a touch screen no on-screen keyboard pops up)
      if (focus && HOVER.matches && ui.isDocked()) {
        const inp = $('pane-props').querySelector('input[data-prop], select[data-prop]');
        if (inp) { inp.focus(); if (inp.select) inp.select(); }
      }
    };

    /* status chip */
    // a click opens the panel on the Results tab; a second click (the panel open on Results) hides it again
    $('status').addEventListener('click', () => {
      if ($('side').classList.contains('open') && tab === 'results') ui.closeSheet();
      else ui.showTab('results', true);
    });
    function syncStatus() {
      const s = $('status');
      const res = app.result;
      let cls = 'ok', txt = '';
      const issues = app.issues();
      if (!app.circuit.comps.length) { cls = 'empty'; txt = t('st_empty'); }
      else if (!res || !res.ok) { cls = 'err'; const e = issues.find(i => i.level === 'error'); txt = e ? plainText(e.text) : t('st_err'); }
      else if (res.digital) { cls = issues.length ? 'err' : 'ok'; txt = issues.length ? plainText(issues[0].text) : t('d_st_ok'); }
      else {
        const w = issues.filter(i => i.level === 'warn');
        cls = w.length ? 'warn' : 'ok';
        txt = w.length ? plainText(w[0].text) : t('st_ok');
      }
      if (s.className !== 'status ' + cls) s.className = 'status ' + cls;
      if (s.dataset.txt !== txt) { s.dataset.txt = txt; s.innerHTML = `<span class="ic"></span><span class="txt">${esc(txt)}</span>`; s.title = txt; }
    }
    const plainText = (h) => String(h).replace(/<sub>(.*?)<\/sub>/g, '$1').replace(/<[^>]+>/g, '');

    /* ---------- properties pane ---------- */
    function propLabel(c, d) {
      if (d.key === 'k') { const k = C.depKind(c, app.circuit); return t('p_gain') + ' ' + k.sym; }
      if (d.key === 'model' || d.key === 'pol' || d.key === 'sat') return t('p_' + d.key);
      // limits of a saturating dependent source: v_max / v_min, i_max / i_min
      if (d.key === 'smax' || d.key === 'smin') return t('p_' + d.key) + ' ' + (c.type === 'depv' ? 'v' : 'i') + '<sub>' + d.key.slice(1) + '</sub>';
      // a varying source: its main value is the offset (the middle of the sine)
      if ((d.key === 'V' || d.key === 'I') && C.waving(c)) return t('p_' + d.key + (c.props.wave === 'square' ? 'max' : '0'));
      // a switch worked by a clock: the part of the period it is closed (a changeover switch: on contact A)
      // (the sequence turned over: the part it is open, on contact B)
      // a switch worked by a voltage: closed (on A) when the voltage is high, or low
      if (d.key === 'when') return t(c.type === 'spdt' ? 'p_when_a' : 'p_when');
      if (d.key === 'ctrl' && !C.isDep(c)) return t('p_vctrl');
      if (d.key === 'duty' && C.clocked(c)) return t(c.type === 'spdt' ? (C.clkInv(c) ? 'p_duty_b' : 'p_duty_a') : (C.clkInv(c) ? 'p_duty_swo' : 'p_duty_sw'));
      if (d.key === 'lo') return t('p_' + (c.type === 'vsource' ? 'V' : 'I') + 'min');
      if (d.key === 'amp') return t('p_amp') + ' ' + (c.type === 'vsource' ? 'V' : 'I') + '<sub>p</sub>';
      // capacitor, inductor: the voltage, the current at t = 0
      if (c.type === 'capacitor' && d.key === 'V0') return t('p_ic_v');
      if (c.type === 'inductor' && d.key === 'I0') return t('p_ic_i');
      // (a motor: its rated power is the one on its shaft)
      if (c.type === 'motor' && d.key === 'Pn') return t('p_Pmot');
      return t('p_' + d.key);
    }
    let propIcon = null;   // the symbol in the title of the Element tab: { key, cv, done }
    function renderProps() {
      const pane = $('pane-props');
      if (DCS.notes && DCS.notes.props(pane)) return;   // a Text block is selected: its form
      pane.innerHTML = '';
      const cs = app.selectedComps();
      const ws = app.circuit.wires.filter(w => app.sel.has(w.id));
      const res = app.result && app.result.ok ? app.result : null;
      if (app.sel.size === 0) {
        // (an electrotechnics sheet: where its curves, its phasors and its triangles are)
        if (app.power()) pane.appendChild(el('div', { class: 'card' }, `<div class="hint">${t('pv_quick')}</div>`));
        pane.appendChild(el('div', { class: 'card' }, `<div class="hint">${t('quick_help')}</div>`));
        issuesInto(pane);
        return;
      }
      if (app.sel.size > 1) {
        const card = el('div', { class: 'card' }, `<h3>${t('sel_count', { n: app.sel.size })}</h3>`);
        const row = el('div', { class: 'btnrow' });
        row.appendChild(button(t('rotate'), () => app.rotateSel()));
        row.appendChild(button(t('duplicate'), () => app.duplicateSel()));
        row.appendChild(button(t('del'), () => app.deleteSel(), 'warn'));
        card.appendChild(row);
        pane.appendChild(card);
        if (app.power() && ui.pw) { card.appendChild(el('div', { class: 'btnrow' })).appendChild(button(t('tri_show'), () => ui.sweep.openView('r', { tr: app.selectedComps().map(q => q.id) }), 'primary')); return; }
        ivCard(pane);
        return;
      }
      if (ws.length) {
        const w = ws[0];
        const nd = app.net.wireNode.get(w.id);
        const node = app.net.nodes[nd];
        const card = el('div', { class: 'card' }, `<h3>${t('wire_sel')} · ${t('node')} ${esc(node.name)}</h3>`);
        if (nd !== 0) {
          const r = el('div', { class: 'field' });
          r.appendChild(el('label', null, t('node_name')));
          const inp = el('input', { type: 'text', value: node.name, 'data-prop': 'nodename', autocomplete: 'off', spellcheck: 'false' });
          inp.addEventListener('change', () => app.setNodeName([w.x1, w.y1], inp.value === 'N' + nd ? '' : inp.value));
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
          r.appendChild(inp);
          card.appendChild(r);
        }
        if (res && app.power() && app.pw) {
          // (RMS currents: no direction)
          const pieces = app.pw.wireCur.get(w.id) || [];
          let kv = '';
          pieces.forEach((p, k) => { kv += `<dt>${t('wire_i')}${pieces.length > 1 ? ' (' + (k + 1) + ')' : ''}</dt><dd class="i">${p.loop ? t('wire_i_loop_s') : fmt(p.i, 'A') + ' ' + t('pw_rms')}</dd>`; });
          if (kv) card.appendChild(el('dl', { class: 'kv' }, kv));
        } else if (res) {
          const pieces = (app.wireCur && app.wireCur.get(w.id)) || [];
          let kv = `<dt>${t('node_voltage')} V<sub>${esc(node.name)}</sub></dt><dd class="v">${fmt(res.v[nd], 'V')}</dd>`;
          pieces.forEach((p, k) => {
            const dir = Math.abs(p.i) < 1e-12 ? '' : arrowOf(p.i >= 0 ? p.x2 - p.x1 : p.x1 - p.x2, p.i >= 0 ? p.y2 - p.y1 : p.y1 - p.y2);
            kv += `<dt>${t('wire_i')}${pieces.length > 1 ? ' (' + (k + 1) + ')' : ''}</dt><dd class="i">${p.loop ? t('wire_i_loop_s') : fmt(Math.abs(p.i), 'A') + ' ' + dir}</dd>`;
          });
          card.appendChild(el('dl', { class: 'kv' }, kv));
          if (pieces.some(p => p.loop)) card.appendChild(el('div', { class: 'hint' }, t('wire_i_loop')));
        }
        card.appendChild(el('div', { class: 'hint' }, t('node_hint')));
        const row = el('div', { class: 'btnrow' });
        row.appendChild(button(t('del'), () => app.deleteSel(), 'warn'));
        card.appendChild(row);
        pane.appendChild(card);
        // the node voltage in terms of the inputs
        if (nd !== 0 && !quizHidden() && !app.power()) eqCard(pane, [{ y: { n: [w.x1, w.y1] }, name: 'V_' + node.name, u: 'V' }]);
        return;
      }
      const c = cs[0];
      const T = C.TYPES[c.type];
      const typeKey = c.type === 'bjt' ? (c.props.pol === 'pnp' ? 'pnp' : 'npn') : c.type === 'mosfet' ? (c.props.pol === 'pmos' ? 'pmos' : 'nmos') : c.type;
      const card = el('div', { class: 'card' });
      const h3 = el('h3');
      // (the panel is drawn again a few times a second while the time runs: the symbol already drawn is kept,
      // or it would blink, empty until the next frame)
      const iconKey = [c.id, c.type, JSON.stringify(c.props), app.settings.style, R.colors().fg, window.devicePixelRatio || 1].join('|');
      const kept = propIcon && propIcon.key === iconKey && propIcon.done;
      const icon = kept ? propIcon.cv : el('canvas');
      h3.appendChild(icon);
      h3.appendChild(el('span', null, esc(c.name ? c.name + ' · ' : '') + t('c_' + typeKey)));
      card.appendChild(h3);
      if (!kept) {
        const mine = propIcon = { key: iconKey, cv: icon, done: false };
        requestAnimationFrame(() => { if (!icon.isConnected) return; R.drawIcon(icon, c.type, c.props, app.settings.style, R.colors().fg); mine.done = true; });
      }

      // a ? next to the label of the last field opens an explanation
      const helpQ = (d) => {
        const lab = card.lastChild.querySelector('label');
        if (!lab) return;
        const q = el('button', { type: 'button', class: 'help-q', title: plainText(t('help')), 'aria-label': plainText(t('help')) }, '?');
        q.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openModal(t(d.help + '_title'), `<div class="help-text">${t(d.help)}</div>`); });
        lab.appendChild(q);
      };
      const field = (label, input, unit) => {
        const r = el('div', { class: 'field' });
        r.appendChild(el('label', null, label));
        if (unit != null) { const w = el('div', { class: 'unit-in' }); w.appendChild(input); w.appendChild(el('span', null, unit)); r.appendChild(w); }
        else r.appendChild(input);
        card.appendChild(r);
      };
      if (c.type !== 'ground') {
        const nm = el('input', { type: 'text', value: c.name || '', 'data-prop': 'name', autocomplete: 'off', spellcheck: 'false' });
        nm.addEventListener('change', () => { const v = nm.value.trim().slice(0, 16); if (v && v !== c.name) { app.checkpoint(); app.renameComp(c, v); app.commit(); } else nm.value = c.name; });
        nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') nm.blur(); });
        field(t('p_name'), nm);
      }
      for (const d of T.props) {
        if (d.show && !d.show(c)) continue;
        if (d.type === 'select') {
          const s = el('select', { 'data-prop': d.key });
          if (d.key === 'ctrl') {
            // the control of a dependent source: any sensor or meter of the circuit, by name
            // (a switch worked by a voltage: the voltage sensors and voltmeters only)
            const sw = !C.isDep(c), ms = app.circuit.comps.filter(m => (sw ? C.meterKind(m) === 'V' : C.meterKind(m)) && m.name);
            if (!(sw ? C.vctrlOf(c, app.circuit) : C.ctrlOf(c, app.circuit))) s.appendChild(el('option', { value: '' }, esc(t('ctrl_none'))));
            for (const m of ms) {
              const opt = el('option', { value: m.name }, esc((C.meterKind(m) === 'A' ? 'i' : 'v') + ' · ' + m.name));
              if (c.props.ctrl === m.name) opt.selected = true;
              s.appendChild(opt);
            }
          } else if (d.key === 'link') {
            // the switch to follow: any other switch worked by its own clock, by name
            const ms = app.circuit.comps.filter(m => m !== c && C.ownClock(m) && m.name);
            if (!C.leaderOf(c, app.circuit)) s.appendChild(el('option', { value: '' }, esc(t('link_none'))));
            for (const m of ms) {
              const opt = el('option', { value: m.name }, esc(m.name));
              if (c.props.link === m.name) opt.selected = true;
              s.appendChild(opt);
            }
          } else d.options.forEach((o, k) => {
            // (d.vals: the stored values, when they differ from the names of the options)
            const v = d.vals ? d.vals[k] : o;
            const opt = el('option', { value: v }, d.key === 'model' ? plainText(t('model_' + o)) : t(o));
            if (c.props[d.key] === v) opt.selected = true;
            s.appendChild(opt);
          });
          s.addEventListener('change', () => {
            app.checkpoint();
            c.props[d.key] = s.value;
            if (d.key === 'pol') c.flip = !c.flip;
            // following another switch: the first one worked by its own clock, until another is chosen
            if (d.key === 'drive' && C.follows(c) && !C.leaderOf(c, app.circuit)) { const m = app.circuit.comps.find(x => x !== c && C.ownClock(x) && x.name); if (m) c.props.link = m.name; }
            // worked by a voltage: the last voltage sensor placed (or the last voltmeter), until another is chosen
            if (d.key === 'drive' && C.vdriven(c) && !C.vctrlOf(c, app.circuit)) {
              const ms = app.circuit.comps.filter(m => C.meterKind(m) === 'V' && m.name);
              const m = ms.filter(x => x.type === 'vsense').pop() || ms.pop();
              if (m) c.props.ctrl = m.name;
            }
            if (d.onChange) d.onChange(c);
            app.commit();
          });
          field(propLabel(c, d), s);
          if (d.help) helpQ(d);
        } else if (d.type === 'slider') {
          // potentiometer position: the circuit follows the slider while it moves
          const w = el('div', { class: 'slider-row' });
          const sl = el('input', { type: 'range', min: '0', max: '100', step: '1', 'data-prop': d.key });
          sl.value = String(Math.round(c.props[d.key] * 100));
          const out = el('span', { class: 'slider-val' }, sl.value + ' %');
          let cp = false;
          sl.addEventListener('input', () => {
            if (!cp) { app.checkpoint(); cp = true; }
            c.props[d.key] = (+sl.value) / 100;
            out.textContent = sl.value + ' %';
            app.circuitChanged(true);
          });
          sl.addEventListener('change', () => { cp = false; app.commit(); });
          w.appendChild(sl); w.appendChild(out);
          field(propLabel(c, d), w);
        } else if (d.type === 'bool') {
          const b = el('input', { type: 'checkbox', 'data-prop': d.key });
          b.checked = !!c.props[d.key];
          b.addEventListener('change', () => { app.checkpoint(); c.props[d.key] = b.checked; app.commit(); });
          field(propLabel(c, d), b);
        } else {
          const inp = el('input', { type: 'text', 'data-prop': d.key, inputmode: 'text', autocomplete: 'off', spellcheck: 'false' });
          inp.value = d.unit ? U.format(c.props[d.key], '', { digits: 6, trim: true, zero: 1e-30 }).trim() : String(c.props[d.key]).replace('.', I.getLang() === 'en' ? '.' : ',');
          const apply = () => {
            const v = U.parse(inp.value);
            if (!isFinite(v) || v < d.min || v > d.max) { inp.classList.add('bad'); return false; }
            inp.classList.remove('bad');
            if (v !== c.props[d.key]) { app.checkpoint(); c.props[d.key] = v; app.commit(); }
            return true;
          };
          inp.addEventListener('change', apply);
          if (TOUCH.matches && d.unit) {
            // touch screen: the keypad of the app (units with prefixes) instead of the system keyboard
            inp.readOnly = true; inp.setAttribute('inputmode', 'none'); inp.classList.add('kp-field');
            inp.addEventListener('click', () => {
              const unit = typeof d.unit === 'function' ? d.unit(c, app.circuit) : d.unit;
              ui.editValue(inp, { title: esc(c.name || '') + ' · ' + propLabel(c, d), unit, value: c.props[d.key], min: d.min, max: d.max,
                apply: (v) => { inp.value = U.format(v, '', { digits: 6, trim: true, zero: 1e-30 }).replace(/\s+/g, ''); return apply(); } });
            });
          }
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { if (apply()) inp.blur(); }
            if (e.key === 'Escape') { inp.blur(); }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              // step through the E12-like 1-2-5 values for resistances, ±1 % otherwise
              e.preventDefault();
              const v0 = U.parse(inp.value);
              if (!isFinite(v0)) return;
              const up = e.key === 'ArrowUp';
              let v = d.key === 'R' || d.key === 'C' || d.key === 'L' || d.key === 'f' ? step125(v0, up) : (Math.abs(v0) < 1e-12 ? (up ? 0.1 : -0.1) : v0 + (up ? 1 : -1) * stepOf(v0));
              v = Math.max(d.min, Math.min(d.max, v));
              inp.value = U.format(v, '', { digits: 6, trim: true, zero: 1e-30 }).trim();
              apply();
              requestAnimationFrame(() => { const i2 = $('pane-props').querySelector(`input[data-prop="${d.key}"]`); if (i2) { i2.focus(); i2.setSelectionRange(i2.value.length, i2.value.length); } });
            }
          });
          field(propLabel(c, d), inp, typeof d.unit === 'function' ? d.unit(c, app.circuit) : d.unit);
          if (d.help) helpQ(d);
          if (LIVE_KEYS.has(d.key) || (C.TYPES[c.type].block && LIVE_PW.has(d.key))) liveSlider(c, d, inp);
        }
      }
      if (C.isDep(c)) {
        // control variable: i_x1 for a sensor named ix1, i_AM1 for an ammeter AM1
        const k = C.depKind(c, app.circuit), nm = String(c.props.ctrl || 'x');
        const x = nm[0].toLowerCase() === k.x && nm.length > 1 ? k.x + '<sub>' + esc(nm.slice(1)) + '</sub>' : k.x + '<sub>' + esc(nm) + '</sub>';
        card.appendChild(el('div', { class: 'hint' }, `${t('dep_' + k.code)}: ${c.type === 'depv' ? 'v' : 'i'} = ${k.sym} · ${x}`));
        if (c.props.sat) card.appendChild(el('div', { class: 'hint' }, t('dep_sat_hint', { y: c.type === 'depv' ? 'v' : 'i' })));
      }
      if (C.vdriven(c)) {
        // the threshold in use, and the two levels it was found from
        const o = C.vthOf.get(c.id), s = C.vctrlOf(c, app.circuit), f = (v) => U.format(v, 'V', { digits: 3, trim: true });
        const x = s ? 'v<sub>' + esc(s.name.replace(/^v/, '') || s.name) + '</sub>' : 'v<sub>x</sub>';
        const th = c.props.th === 'set' ? +c.props.vth || 0 : o ? o.th : 0;
        const key = (c.type === 'spdt' ? 'vsw_a_' : 'vsw_') + (c.props.when === 'lo' ? 'lo' : 'hi');
        card.appendChild(el('div', { class: 'hint' }, t(key, { x, th: f(th) }) + (c.props.th === 'set' ? '' : ' ' + (o && o.found ? t('vsw_found', { lo: f(o.lo), hi: f(o.hi) }) : t('vsw_nofound')))));
      }
      if (C.flippable(c) && !app.settings.realDir) {
        const f = C.refs(c);
        // its own section: the title with its buttons on one line, the convention in use below it
        const rr = el('div', { class: 'refbox' });
        const fixed = C.passiveOnly(c);
        const head = el('div', { class: 'ref-head' });
        head.appendChild(el('span', { class: 'ref-title' }, t('ref_title')));
        const bw = el('div', { class: 'btnrow' });
        if (fixed) bw.appendChild(button('⇅ ' + t('ref_flip_both'), () => app.flipRef(c.id, 'v')));
        else {
          bw.appendChild(button('⇅ V', () => app.flipRef(c.id, 'v')));
          bw.appendChild(button('⇄ I', () => app.flipRef(c.id, 'i')));
        }
        head.appendChild(bw);
        rr.appendChild(head);
        rr.appendChild(el('div', { class: 'hint' }, t(fixed ? 'ref_passive_fixed' : f.refV === f.refI ? 'ref_passive_s' : 'ref_active_s')));
        card.appendChild(rr);
      }
      const row = el('div', { class: 'btnrow card-actions' });
      if (c.type !== 'ground') row.appendChild(button('⟳ ' + plainText(t('rotate')).replace(/ \(.*\)/, ''), () => app.rotateSel()));
      row.appendChild(button(t('del'), () => app.deleteSel(), 'warn'));
      card.appendChild(row);
      pane.appendChild(card);

      if (quizHidden()) return;
      // an electrotechnics sheet: RMS values, powers, triangles (the same as the time runs)
      if (app.power() && ui.pw) { ui.pw.elementCard(pane, c); issuesInto(pane, c.id); return; }
      // results of this element
      if (res && res.el[c.id] && c.type !== 'ground') pane.appendChild(app.varying() ? liveCard() : resultsCard(c, res.el[c.id], res));
      eqCard(pane, eqItems(c));
      ivCard(pane);
      issuesInto(pane, c.id);
    }
    /* the equation of the main quantities of the selection in terms of the inputs (the independent sources):
     * superposition in the present region, where it holds (DCS.equation); a card that folds (kept) */
    function eqItems(c) {
      const qs = DCS.sweep.quantities(c).filter(q => q.u !== 'W');
      const pick = { bjt: ['ic', 'vce'], mosfet: ['id', 'vds'], opamp: ['vout'], vsource: ['i'], isource: ['v'] }[c.type];
      return qs.filter(q => !pick || pick.includes(q.q)).map(q => ({ y: { id: c.id, q: q.q }, name: q.name, u: q.u }));
    }
    // While Play runs the panel is drawn again a few times a second, but the equation stays as it is (its numbers
    // would change all the time): it is taken again when the circuit or the selection changes, or on pause.
    let eqLast = { key: null, node: null };
    function eqCard(pane, items) {
      const res = app.result && app.result.ok ? app.result : null;
      // (the equations are those of a DC circuit: none with capacitors or inductors)
      if (!res || !items.length || !DCS.equation || app.sim.active) return;
      // (while Play runs: no equation, the devices change region as the sources vary; they come on pause)
      const playing = app.waving() && !C.wave.paused;
      const key = JSON.stringify([items, app.circuit.comps, app.circuit.wires, playing]);
      if ((waveRefresh || playing) && eqLast.key === key) { pane.appendChild(eqLast.node); return; }
      const det = el('details', { class: 'card eq-card' });
      det.open = app.LS.get('dcs.eqOpen') !== '0';
      det.addEventListener('toggle', () => app.LS.set('dcs.eqOpen', det.open ? '1' : '0'));
      det.appendChild(el('summary', null, `<h3>${t('eq_title')}</h3>`));
      const rs = [];
      const body = playing ? `<div class="eq-note">${t('eq_play')}</div>` : items.map((it) => {
        let r;
        try { r = DCS.equation.compute(app.circuit, DCS.sweep.measureOf(it.y), { unit: it.u, tempC: app.settings.tempC, prevStates: res.states, prevV: res.v }); }
        catch (e) { console.error(e); r = { error: 'nosol' }; }
        rs.push(r);
        return '<div class="eqn">' + DCS.equation.html(r, DCS.iv.subHtml(it.name), t, (id, st) => DCS.sweep.stateName(app.circuit, id, st)) + '</div>';
      }).join('') + DCS.equation.othersNote(rs, t);
      det.appendChild(el('div', null, body));
      pane.appendChild(det);
      eqLast = { key, node: det };
    }
    // I–V characteristic of the selection, with its operating point and load line
    /* a slider under the main value of a component: dragging it solves the circuit at every step (the pinned
     * plot and the drawing follow); a logarithmic range ×1/10 … ×10 for positive values, linear ±2× for the
     * signed ones (sources). The range is centred again on the value each time the panel is drawn. */
    const LIVE_KEYS = new Set(['R', 'C', 'L', 'f', 'V', 'I', 'amp', 'lo', 'duty', 'beta', 'Vf', 'k', 'Vrms']);
    // (the blocks of the electrotechnics sheets: their main values too)
    const LIVE_PW = new Set(['U', 'Pn', 'load', 'Qc']);
    // Spring slider (0…1000, centre 500 = the value v0 when the drag starts): logarithmic ×1/10…×10 for positive
    // values, linear v0 ± |v0| when the value may be negative. On release the thumb springs back to the centre and
    // the scale is taken again around the new value, so repeated drags reach any value. The potentiometer
    // position is an absolute slider (0…100 %).
    function sliderMap(d, v0) {
      // three significant digits, exactly (no 205.00000000001 from multiplying by powers of ten)
      const nice = (v) => (v === 0 || !isFinite(v) ? 0 : Number(v.toPrecision(3)));
      if (d.key === 'alpha') return { toV: (s) => s / 1000, toS: (v) => Math.round(v * 1000), nice: (v) => Math.round(v * 100) / 100 };
      if (d.key === 'duty') return { toV: (s) => s / 10, toS: (v) => Math.round(v * 10), nice: (v) => Math.round(v) };
      // (the load of a motor, 0 … 125 %: a plain slider too)
      if (d.key === 'load') return { toV: (s) => s / 8, toS: (v) => Math.round(v * 8), nice: (v) => Math.round(v) };
      if (d.min < 0) {
        const span = Math.abs(v0) > 0 ? Math.abs(v0) : ({ I: 1e-3, V: 1 }[d.key] || 1);
        return { toV: (s) => v0 + (s - 500) / 500 * span, toS: (v) => Math.round(500 + (v - v0) / span * 500), nice };
      }
      const base = v0 > 0 ? v0 : (d.key === 'R' ? 1000 : d.unit === 'A' ? 1e-3 : 1);
      return { toV: (s) => base * Math.pow(10, (s - 500) / 500), toS: (v) => Math.round(500 + 500 * Math.log10(v / base)), nice };
    }
    // The spring control is a wide strip, not a native range: a finger can press anywhere on it (no thumb to
    // catch) and the value follows the displacement from where it pressed; the knob shows the offset from the
    // centre and comes back to it on release.
    // c: the component, or a function giving it (it is found again by id after an undo)
    function springSlider(c, d, onValue) {
      const comp = typeof c === 'function' ? c : () => c;
      const spring = d.key !== 'alpha' && d.key !== 'duty' && d.key !== 'load';   // (0 … 100 %: a plain slider)
      let map = sliderMap(d, comp().props[d.key]), anim = 0, cp = false;
      const lo = d.min != null ? d.min : -Infinity, hi = d.max != null ? d.max : Infinity;
      const setS = (s) => {
        if (!cp) { app.checkpoint(); cp = true; }
        comp().props[d.key] = Math.max(lo, Math.min(hi, map.nice(map.toV(s))));
        onValue(comp().props[d.key]);
        app.circuitChanged(true);
      };
      const done = () => {
        if (!cp) return;
        cp = false;
        app.commit();
        if (spring) map = sliderMap(d, comp().props[d.key]);
      };
      if (!spring) {
        const sl = el('input', { type: 'range', min: '0', max: '1000', step: '1', class: 'live-slider', title: plainText(t('live_tip')) });
        sl.value = String(Math.max(0, Math.min(1000, map.toS(comp().props[d.key]))));
        sl.addEventListener('input', () => { app.liveMark(comp().id, 0); setS(+sl.value); });
        sl.addEventListener('change', () => { done(); app.liveMark(comp().id, 700); });
        return sl;
      }
      const w = el('div', { class: 'spring', tabindex: '0', role: 'slider', title: plainText(t('spring_tip')) });
      const fill = el('div', { class: 'sp-fill' }), knob = el('div', { class: 'sp-knob' });
      w.appendChild(el('div', { class: 'sp-trk' })); w.appendChild(el('div', { class: 'sp-mid' })); w.appendChild(fill); w.appendChild(knob);
      const show = (f) => {   // f: −1 … 1, offset from the centre
        knob.style.left = `calc(14px + (100% - 28px) * ${(1 + f) / 2})`;
        fill.style.left = `calc(14px + (100% - 28px) * ${(1 + Math.min(0, f)) / 2})`;
        fill.style.width = `calc((100% - 28px) * ${Math.abs(f) / 2})`;
      };
      show(0);
      let g = null;
      w.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        cancelAnimationFrame(anim); show(0);
        g = { id: e.pointerId, x0: e.clientX, half: Math.max(40, (w.clientWidth - 28) / 2), f: 0 };
        map = sliderMap(d, comp().props[d.key]);   // centred on the value now (it may have changed meanwhile: undo, wheel)
        try { w.setPointerCapture(e.pointerId); } catch (_) {}
        app.liveMark(comp().id, 0);
      });
      w.addEventListener('pointermove', (e) => {
        if (!g || g.id !== e.pointerId) return;
        const f = Math.max(-1, Math.min(1, (e.clientX - g.x0) / g.half));
        if (f === g.f) return;
        g.f = f; show(f); setS(500 + 500 * f);
      });
      const up = (e) => {
        if (!g || g.id !== e.pointerId) return;
        const f0 = g.f; g = null;
        done();
        app.liveMark(comp().id, 700);
        // back to the centre, the new value being the new centre
        const t0 = performance.now();
        const step = (now) => { const k = Math.min(1, (now - t0) / 220); show(f0 * Math.pow(1 - k, 3)); if (k < 1) anim = requestAnimationFrame(step); };
        anim = requestAnimationFrame(step);
      };
      w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
      w.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        map = sliderMap(d, comp().props[d.key]);
        setS(500 + (e.key === 'ArrowRight' ? 50 : -50)); done(); app.liveMark(comp().id, 900);
      });
      return w;
    }
    function liveSlider(c, d, inp) {
      const r = el('div', { class: 'field live-row' });
      r.appendChild(springSlider(c, d, (v) => { inp.value = U.format(v, '', { digits: 6, trim: true, zero: 1e-30 }).trim(); ui.syncEdit(inp, v); }));
      inp.closest('.field').after(r);
    }
    function ivCard(pane) {
      let specs;
      // while a source varies, fixed axes that hold the whole period (otherwise they would follow every instant)
      ivPlots = [];
      try { specs = DCS.iv.build(app, null, { wins: DCS.iv.waveWins(app) }); } catch (e) { console.error(e); return; }
      if (!specs) return;
      (Array.isArray(specs) ? specs : [specs]).forEach((spec, k) => ivCardOne(pane, spec, k));
    }
    const ivHov = [];   // the pointer over each I–V plot of the panel, kept while the panel is built again
    /* While Play runs the panel is built again only a few times a second; its I–V plots follow every solution
     * (like the pinned ones), drawn again on the same canvas, so that Q moves smoothly */
    let ivPlots = [], ivRaf = 0;
    function ivLive() {
      if (ivRaf || !app.timed() || C.wave.paused || !ivPlots.some(p => p && p.alive())) return;
      ivRaf = requestAnimationFrame(() => {
        ivRaf = 0;
        if (!ivPlots.some(p => p && p.alive())) return;
        let specs;
        try { specs = DCS.iv.build(app, null, { wins: DCS.iv.waveWins(app) }); } catch (e) { console.error(e); return; }
        if (!specs) return;
        specs = Array.isArray(specs) ? specs : [specs];
        ivPlots.forEach((p, k) => { if (p && p.alive() && specs[k] && specs[k].series.length) { p.setSpec(specs[k]); p.redraw(); } });
      });
    }
    function ivCardOne(pane, spec, k) {
      const card = el('div', { class: 'card' });
      let plot = null;
      const head = el('div', { class: 'ivhead' });
      const title = spec.titleHtml || DCS.iv.subHtml(spec.title);
      head.appendChild(el('h3', null, `<span>${title}</span>`));   // one flex item: the subscripts stay in the text
      card.appendChild(head);
      if (spec.series.length) {
        const big = el('button', { type: 'button', class: 'btn', title: plainText(t('iv_expand')) }, '⤢');
        big.addEventListener('click', () => {
          const box = el('div', { class: 'card' });
          openModal(title, box);
          DCS.iv.mount(box, spec, { big: true });
          if (spec.note) box.appendChild(el('div', { class: 'hint' }, spec.note));
          if (spec.conv) box.appendChild(el('div', { class: 'hint' }, spec.conv));
        });
        head.appendChild(big);
        // pin: the plot stays over the circuit and follows the changes of any value, live
        if (k !== undefined) {
          // a toggle: pressed while this plot is pinned; a second click takes it away
          const pin = el('button', { type: 'button', class: 'btn iv-pin', 'data-k': String(k), title: plainText(t('iv_pin')) }, '📌');
          pin.addEventListener('click', () => { if (app.isPinned(k)) app.unpinPlot(k); else app.pinPlot(k); syncPins(); });
          head.insertBefore(pin, big);
          requestAnimationFrame(syncPins);
        }
        plot = DCS.iv.mount(card, spec, { hov: ivHov[k || 0] || (ivHov[k || 0] = { p: null }) });
        ivPlots[k || 0] = plot;
      }
      if (spec.note) card.appendChild(el('div', { class: 'hint' }, spec.note));
      if (spec.conv) card.appendChild(el('div', { class: 'hint' }, spec.conv));
      pane.appendChild(card);
      if (plot) plot.now();
    }
    const arrowOf = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑'));
    function step125(v, up) {
      const e = Math.floor(Math.log10(v) + 1e-9), m = v / Math.pow(10, e);
      const seq = [1, 2.2, 4.7, 10];
      if (up) { for (const s of seq) if (s > m + 1e-9) return s * Math.pow(10, e); return 22 * Math.pow(10, e); }
      for (let i = seq.length - 1; i >= 0; i--) if (seq[i] < m - 1e-9) return seq[i] * Math.pow(10, e);
      return 4.7 * Math.pow(10, e - 1);
    }
    function stepOf(v) { const a = Math.abs(v); return Math.pow(10, Math.floor(Math.log10(a)) - 1); }
    function button(label, fn, cls) { const b = el('button', { type: 'button', class: 'btn' + (cls ? ' ' + cls : '') }, label); b.addEventListener('click', fn); return b; }

    // while the time runs the values of the solution are not given (they would change under the eyes): a note
    // and a Pause button in their place
    function liveCard() {
      const card = el('div', { class: 'card live-note' });
      card.appendChild(el('div', { class: 'hint' }, t('res_live')));
      const row = el('div', { class: 'btnrow' });
      row.appendChild(button(t('res_pause_btn'), () => { if (!C.wave.paused) app.toggleWave(); }, 'primary'));
      card.appendChild(row);
      return card;
    }
    function resultsCard(c, r, res) {
      const card = el('div', { class: 'card' });
      let html = '';
      const pRow = (p, label) => {
        const del = p < -1e-15;
        return `<dt>${label || t('res_p')}</dt><dd class="${del ? 'pg' : 'pa'}">${fmt(Math.abs(p), 'W')} ${del ? t('delivers') : t('absorbs')}</dd>`;
      };
      if (C.meterKind(c) === 'A') html = `<dt>${t('reading')}</dt><dd class="i big">${fmt(r.i, 'A', 4)}</dd>`;
      else if (C.meterKind(c) === 'V') html = `<dt>${t('reading')}</dt><dd class="v big">${fmt(r.v, 'V', 4)}</dd>`;
      else if (c.type === 'opamp') {
        html = `<dt>${t('vin_p')}</dt><dd class="v">${fmt(r.vp, 'V')}</dd><dt>${t('vin_m')}</dt><dd class="v">${fmt(r.vm, 'V')}</dd>` +
          `<dt>${t('vout')}</dt><dd class="v">${fmt(r.vout, 'V')}</dd><dt>${t('iout')}</dt><dd class="i">${fmt(r.iout, 'A')}</dd>` +
          `<dt>${t('vdiff')}</dt><dd>${fmt(r.vd, 'V')}</dd><dt>${t('res_state')}</dt><dd>${r.state === 'lin' ? 'linear' : r.state === 'sp' ? 'SAT +' : 'SAT −'}</dd>` +
          `<dt>${t('supply_p')}</dt><dd class="pg">${fmt(-r.p, 'W')}</dd>`;
        // the output current comes from V+ (sourcing) or goes to V− (sinking): that supply's current and power,
        // and what the op-amp itself dissipates
        if (c.props.sat) {
          const io = r.iout, vp = Math.max(c.props.Vpos, c.props.Vneg), vn = Math.min(c.props.Vpos, c.props.Vneg);
          const src = io >= 0, rail = src ? vp : vn, ia = Math.abs(io);
          const railTxt = (rail > 0 ? '+' : '') + fmt(rail, 'V');
          html += `<dt>${t(src ? 'op_from' : 'op_to', { r: railTxt })}</dt><dd class="i">${fmt(ia, 'A')}</dd>` +
            `<dt>${t('op_psup', { r: railTxt })}</dt><dd class="pg">${fmt(Math.abs(rail) * ia, 'W')}</dd>` +
            `<dt>${t('op_pdiss')}</dt><dd class="pa">${fmt(Math.abs(rail - r.vout) * ia, 'W')}</dd>`;
        }
      } else if (c.type === 'pot') {
        const f = C.potFrac(c);
        html = `<dt>R<sub>AW</sub> / R<sub>WB</sub></dt><dd>${fmt(c.props.R * f, 'Ω')} / ${fmt(c.props.R * (1 - f), 'Ω')}</dd>` +
          `<dt>V<sub>AW</sub> · I<sub>AW</sub></dt><dd><span class="v">${fmt(r.aw.v, 'V')}</span> · <span class="i">${fmt(r.aw.i, 'A')}</span></dd>` +
          `<dt>V<sub>WB</sub> · I<sub>WB</sub></dt><dd><span class="v">${fmt(r.wb.v, 'V')}</span> · <span class="i">${fmt(r.wb.i, 'A')}</span></dd>` +
          `<dt>I<sub>W</sub> (${t('wiper')})</dt><dd class="i">${fmt(r.tc[2], 'A')}</dd>` + pRow(r.p);
      } else if (c.type === 'rgbled') {
        html = ['R', 'G', 'B'].map((n, k) => { const q = r.ch[k]; return `<dt>${n}: V / I</dt><dd><span class="v">${fmt(q.v, 'V')}</span> · <span class="i">${fmt(q.i, 'A')}</span> · ${Math.round(100 * Math.max(0, Math.min(1, q.i / c.props.Imax)))} %</dd>`; }).join('') + pRow(r.p);
      } else if (c.type === 'spdt') {
        // changeover switch: where the blade rests, the current entering the common terminal, the voltage
        // between the two contacts (the one across the open contact)
        html = `<dt>${t('p_pos')}</dt><dd>${t(C.spdtPos(c) ? 'spdt_b' : 'spdt_a')}</dd>` +
          `<dt>I (${t('spdt_i')})</dt><dd class="i">${fmt(r.i, 'A')}</dd>` +
          `<dt>V<sub>AB</sub> = V<sub>A</sub> − V<sub>B</sub></dt><dd class="v">${fmt(r.v, 'V')}</dd>`;
      } else if (c.type === 'mosfet') {
        const pm = c.props.pol === 'pmos';
        html = `<dt>${t('res_region')}</dt><dd>${t('mos_' + r.state)}</dd>` +
          `<dt>${t('mos_id')}</dt><dd class="i">${fmt(r.id, 'A')}</dd><dt>${t('mos_ig')}</dt><dd class="i">0 A</dd>` +
          `<dt>${t(pm ? 'mos_vsg' : 'mos_vgs')}</dt><dd class="v">${fmt(r.vgs, 'V')}</dd><dt>${t(pm ? 'mos_vsd' : 'mos_vds')}</dt><dd class="v">${fmt(r.vds, 'V')}</dd>` +
          (c.props.model === 'sq' && r.state === 'ohm' && Math.abs(r.id) > 1e-12 ? `<dt>R<sub>DS</sub> = V<sub>DS</sub>/I<sub>D</sub></dt><dd>${fmt(r.vds / r.id, 'Ω')}</dd>` : '') +
          (c.props.model === 'sq' && r.state === 'sat' ? `<dt>g<sub>m</sub></dt><dd>${fmt(2 * c.props.K * (r.vgs - c.props.Vth) * (1 + c.props.lambda * r.vds), 'S')}</dd>` : '') + pRow(r.p);
      } else if (c.type === 'bjt') {
        const pnp = c.props.pol === 'pnp';
        html = `<dt>${t('res_region')}</dt><dd>${t('region_' + r.state)}</dd>` +
          `<dt>${t('ic')}</dt><dd class="i">${fmt(r.ic, 'A')}</dd><dt>${t('ib')}</dt><dd class="i">${fmt(r.ib, 'A')}</dd><dt>${t('ie')}</dt><dd class="i">${fmt(r.ie, 'A')}</dd>` +
          `<dt>${t(pnp ? 'veb' : 'vbe')}</dt><dd class="v">${fmt(r.vbe, 'V')}</dd><dt>${t(pnp ? 'vec' : 'vce')}</dt><dd class="v">${fmt(r.vce, 'V')}</dd>` +
          (r.state === 'act' && r.ib > 0 ? `<dt>I<sub>C</sub>/I<sub>B</sub></dt><dd>${(r.ic / r.ib).toFixed(1)}</dd>` : '') + pRow(r.p);
      } else {
        const sg = app.settings.realDir ? { v: r.v, i: r.i } : C.signed(c, r);
        const nm = esc(c.name || '');
        html = `<dt>V<sub>${nm}</sub></dt><dd class="v">${fmt(sg.v, 'V')}</dd><dt>I<sub>${nm}</sub></dt><dd class="i">${fmt(sg.i, 'A')}</dd>` + pRow(r.p);
        if (C.isDiode(c) && r.state) html += `<dt>${t('res_state')}</dt><dd>${t('state_' + r.state)}</dd>`;
        // a saturating dependent source: linear or held at a limit, and the output k·x it would give without them
        if (C.isDep(c) && r.free !== undefined) {
          const u = c.type === 'depv' ? 'V' : 'A';
          html += `<dt>${t('res_state')}</dt><dd>${r.state === 'sp' ? 'SAT +' : r.state === 'sn' ? 'SAT −' : t('sat_lin')}</dd>` +
            `<dt>${t('dep_free', { k: C.depKind(c, app.circuit).sym + '·' + C.depKind(c, app.circuit).x + '<sub>x</sub>' })}</dt><dd>${fmt(r.free, u)}</dd>`;
        }
        if (c.type === 'led') html += `<dt>${t('brightness')}</dt><dd>${Math.round(100 * Math.max(0, Math.min(1, r.i / c.props.Imax)))} %</dd>`;
        if (c.type === 'resistor') html += `<dt>V/R</dt><dd>${fmt(r.v / c.props.R, 'A')}</dd>`;
        // what a capacitor, an inductor holds
        if (c.type === 'capacitor') html += `<dt>${t('res_charge')} Q = C·V</dt><dd>${fmt(c.props.C * sg.v, 'C')}</dd><dt>${t('res_energy')} ½·C·V²</dt><dd>${fmt(0.5 * c.props.C * r.v * r.v, 'J')}</dd>`;
        if (c.type === 'inductor') html += `<dt>${t('res_energy')} ½·L·I²</dt><dd>${fmt(0.5 * c.props.L * r.i * r.i, 'J')}</dd>`;
        if (c.type === 'lamp') { const ls = C.lampState(c, r), real = c.props.lmodel === 'real'; html += real ? `<dt>${t('lamp_rvi')}</dt><dd>${Math.abs(r.i) > 1e-12 ? fmt(r.v / r.i, 'Ω') : '—'}</dd><dt>${t('lamp_r')}</dt><dd>${fmt(c.props.Vn * c.props.Vn / c.props.Pn, 'Ω')}</dd>` : `<dt>${t('lamp_r')}</dt><dd>${fmt(c.props.Vn * c.props.Vn / c.props.Pn, 'Ω')}</dd>`; html += `<dt>${t('lamp_bright')}</dt><dd>${Math.round(ls.b * 100)} %</dd><dt>${t('res_state')}</dt><dd>${t('lamp_' + ls.state)}</dd>`; }
      }
      card.appendChild(el('dl', { class: 'kv' }, html));
      if (c.type === 'mosfet') card.appendChild(el('div', { class: 'hint' }, t('mos_region_note')));
      return card;
    }

    function issuesInto(pane, onlyId) {
      for (const iss of app.issues()) {
        if (onlyId && !iss.ids.includes(onlyId)) continue;
        if (iss.level === 'info' && onlyId) continue;
        const card = el('div', { class: 'issue ' + iss.level }, iss.text);
        // (a fault the app can put right by itself: one button)
        if (iss.fix) { const row = el('div', { class: 'issue-fix' }); row.appendChild(button(iss.fix.label, iss.fix.run, 'primary')); card.appendChild(row); }
        pane.appendChild(card);
      }
    }

    /* ---------- results pane ---------- */
    // during a quiz question the simulated values stay hidden
    const quizHidden = () => !!(app.quizHidden && app.quizHidden());
    const hiddenNote = (pane) => { pane.innerHTML = ''; pane.appendChild(el('div', { class: 'card' }, `<div class="hint">${t('quiz_hidden')}</div>`)); };
    // (into: another place than the panel, the report: the values of the instant shown, even while the time runs)
    function renderResults(into) {
      if (quizHidden()) { hiddenNote(into || $('pane-results')); return; }
      const pane = into || $('pane-results');
      pane.innerHTML = '';
      issuesInto(pane);
      const res = app.result && app.result.ok ? app.result : null;
      if (!res) return;
      if (app.power() && ui.pw && ui.pw.results(pane)) return;
      // the time runs: no values (see liveCard); on pause, the instant they belong to
      const live = !into && app.varying();
      if (live) pane.appendChild(liveCard());
      else if (app.running() && C.wave.paused && simTimeText) pane.appendChild(el('div', { class: 'issue info' }, t('res_at', { t: esc(simTimeText) })));
      // capacitors, inductors: the time constants and the oscillations of the circuit as it is now
      const nat = app.sim.active ? app.sim.natural() : null;
      if (nat && (nat.taus.length || nat.osc.length)) {
        let h = '';
        const sub = (k, n) => (n > 1 ? '<sub>' + (k + 1) + '</sub>' : '');
        nat.taus.slice(0, 8).forEach((tau, k) => { h += `<dt>${t('dyn_tau')} τ${sub(k, nat.taus.length)}</dt><dd>${tau > 0 ? fmt(tau, 's') : fmt(-tau, 's') + ' (' + t('dyn_grow') + ')'}</dd>`; });
        nat.osc.slice(0, 6).forEach((o, k) => { h += `<dt>${t('dyn_osc')} f${sub(k, nat.osc.length)}</dt><dd>${fmt(o.f, 'Hz')} · ${isFinite(o.tau) && o.tau > 0 ? t('dyn_damp', { t: fmt(o.tau, 's') }) : o.tau < 0 ? t('dyn_grow') : t('dyn_undamped')}</dd>`; });
        const dc = el('div', { class: 'card' }, `<h3>${t('dyn_title')}</h3>`);
        dc.appendChild(el('dl', { class: 'kv' }, h));
        const more = Math.max(0, nat.taus.length - 8) + Math.max(0, nat.osc.length - 6);
        if (more) dc.appendChild(el('div', { class: 'hint' }, t('dyn_more', { n: more })));
        dc.appendChild(el('div', { class: 'hint' }, t('dyn_hint')));
        pane.appendChild(dc);
      }
      // node voltages
      const nd = el('div', { class: 'card' }, `<h3>${t('nodes_title')}</h3>`);
      const nt = el('table', { class: 'res' });
      let nr = `<tr><th>${t('node')}</th>${live ? '' : '<th>V</th>'}</tr>`;
      for (const n of app.net.nodes) {
        if (n.id === 0 || !n.points.length) continue;
        const names = [];
        for (const p of n.points) for (const [cc, j] of p.terms) if (cc.type !== 'ground') names.push((cc.name || '') + (C.TYPES[cc.type].termNames ? '.' + C.TYPES[cc.type].termNames[j] : ''));
        nr += `<tr data-node="${n.id}"><td>${esc(n.name)} <span class="muted" style="font-weight:400">${esc(Array.from(new Set(names)).slice(0, 4).join(', '))}</span></td>${live ? '' : `<td class="v">${fmt(res.v[n.id], 'V')}</td>`}</tr>`;
      }
      nt.innerHTML = nr;
      nt.addEventListener('pointerover', (e) => { const tr = e.target.closest('tr[data-node]'); app.hiNode = tr ? +tr.dataset.node : null; app.requestRender(); });
      nt.addEventListener('pointerleave', () => { app.hiNode = null; app.requestRender(); });
      nt.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-node]'); if (tr) { app.hiNode = +tr.dataset.node; app.requestRender(); } });
      nd.appendChild(el('div', { class: 'hint' }, t('nodes_hint')));
      nd.appendChild(nt);
      pane.appendChild(nd);
      if (live) { pane.appendChild(kirchhoffCard(res, true)); return; }
      const order = ['vsource', 'isource', 'resistor', 'capacitor', 'inductor', 'pot', 'lamp', 'diode', 'zener', 'schottky', 'led', 'rgbled', 'bjt', 'mosfet', 'opamp', 'depv', 'depi', 'ammeter', 'voltmeter', 'isense', 'vsense'];
      const comps = app.circuit.comps.filter(c => c.type !== 'ground').sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
      const tbl = el('table', { class: 'res' });
      let rows = `<tr><th>${t('tbl_comp')}</th><th>${t('tbl_v')}</th><th>${t('tbl_i')}</th><th>${t('tbl_p')}</th></tr>`;
      let pGen = 0, pAbs = 0;
      for (const c of comps) {
        const r = res.el[c.id];
        if (!r) continue;
        let v = r.v, i = r.i, p = r.p;
        if (!app.settings.realDir && C.flippable(c)) { const sg = C.signed(c, r); v = sg.v; i = sg.i; }
        if (c.type === 'opamp') { v = r.vout; i = r.iout; p = r.p; }
        if (c.type === 'bjt') { v = r.vce; i = r.ic; }
        if (c.type === 'mosfet') { v = r.vds; i = r.id; }
        if (c.type === 'rgbled') { v = NaN; i = r.tc[3]; }
        if (c.type === 'pot') { v = r.aw.v + r.wb.v; i = r.tc[0]; }
        if (c.type === 'opamp') { if (p > 0) pAbs += p; else pGen -= p; }
        else if (p >= 0) pAbs += p; else pGen -= p;
        const meter = C.meterKind(c);
        rows += `<tr data-id="${esc(c.id)}"><td>${esc(c.name || '')}</td><td class="v">${meter === 'A' ? '' : fmt(v, 'V')}</td><td class="i">${meter === 'V' ? '' : fmt(i, 'A')}</td>` +
          `<td class="${p < -1e-15 ? 'pg' : 'pa'}">${meter ? '' : fmt(p, 'W')}</td></tr>`;
      }
      tbl.innerHTML = rows;
      tbl.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) { app.select([tr.dataset.id]); ui.showTab('props', false); } });
      const card = el('div', { class: 'card' });
      card.appendChild(el('div', { class: 'hint' }, (app.settings.realDir ? `V: ${t('v_ref')} · I: ${t('i_ref')}` : t('tbl_refs')) + ` · P &gt; 0: ${t('absorbs')}, P &lt; 0: ${t('delivers')}`));
      card.appendChild(tbl);
      pane.appendChild(card);
      if (!into) pane.appendChild(kirchhoffCard(res));
      const bal = el('div', { class: 'card' }, `<h3>${t('balance')}</h3><dl class="kv"><dt>${t('p_gen')}</dt><dd class="pg">${fmt(pGen, 'W')}</dd><dt>${t('p_abs')}</dt><dd class="pa">${fmt(pAbs, 'W')}</dd><dt>${t('p_sum')}</dt><dd>${fmt(res.pSum, 'W')}</dd></dl>`);
      pane.appendChild(bal);
    }

    /* KCL at every node and KVL around every independent loop, written with the reference directions */
    function kirchhoffCard(res, live) {
      const card = el('div', { class: 'card' }, `<h3>${t('kir_title')}</h3>`);
      const net = app.net;
      const nodeName = (n) => esc(net.nodes[n].name);
      const sub = (s, name) => `${s}<sub>${esc(name)}</sub>`;
      const tolOk = (sum, terms) => Math.abs(sum) <= 1e-9 * Math.max(1e-6, ...terms.map(x => Math.abs(x.val))) + 1e-12;
      const fmtEq = (terms, unit) => {
        if (!terms.length) return '';
        const sym = terms.map((x, k) => (x.sign < 0 ? ' − ' : k ? ' + ' : '') + x.sym).join('');
        const num = terms.map((x, k) => { const v = x.sign * x.val; return (k ? (v < 0 ? ' − ' : ' + ') : (v < 0 ? '−' : '')) + U.format(Math.abs(v), unit, { digits: app.settings.digits }); }).join('');
        const sum = terms.reduce((s, x) => s + x.sign * x.val, 0);
        if (live) return `<div class="eq-line"><span class="eq-sym">${sym} = 0</span></div>`;
        return `<div class="eq-line"><span class="eq-sym">${sym} = 0</span><span class="eq-num">${num} = ${U.format(sum, unit, { digits: 2, zero: 1e-9, trim: true })} ${tolOk(sum, terms) ? '<b class="ok">✓</b>' : '<b class="bad">✗</b>'}</span></div>`;
      };
      // KCL: currents leaving each node through the elements, with their reference arrows
      const kcl = new Map();
      const addI = (node, sign, sym, val) => { if (node === 0) return; if (!kcl.has(node)) kcl.set(node, []); kcl.get(node).push({ sign, sym, val }); };
      let multi = false;
      const branches = [];
      for (const c of app.circuit.comps) {
        const r = res.el[c.id];
        if (!r || c.type === 'ground') continue;
        const n = net.compNodes.get(c.id);
        if (C.TYPES[c.type].terms.length === 2) {
          if (n[0] === n[1]) continue;
          const f = C.refs(c);
          const sg = C.signed(c, r);
          const from = f.refI ? n[1] : n[0], to = f.refI ? n[0] : n[1];
          if (C.meterKind(c) !== 'V') { addI(from, 1, sub('I', c.name), sg.i); addI(to, -1, sub('I', c.name), sg.i); }
          branches.push({ c, plus: f.refV ? n[1] : n[0], minus: f.refV ? n[0] : n[1], v: sg.v });
        } else if (c.type === 'mosfet') {
          multi = true;
          const s = c.props.pol === 'pmos' ? -1 : 1;
          addI(n[1], s, sub('I', 'D,' + c.name), r.id); addI(n[2], -s, sub('I', 'D,' + c.name), r.id);
        } else if (c.type === 'bjt') {
          multi = true;
          const s = c.props.pol === 'pnp' ? -1 : 1;
          addI(n[0], s, sub('I', 'B,' + c.name), r.ib); addI(n[1], s, sub('I', 'C,' + c.name), r.ic); addI(n[2], -s, sub('I', 'E,' + c.name), r.ie);
        } else if (c.type === 'pot') {
          // the two halves are ordinary resistors in KCL and KVL (passive convention A → W → B)
          addI(n[0], 1, sub('I', c.name + '.AW'), r.aw.i); addI(n[2], -1, sub('I', c.name + '.AW'), r.aw.i);
          addI(n[2], 1, sub('I', c.name + '.WB'), r.wb.i); addI(n[1], -1, sub('I', c.name + '.WB'), r.wb.i);
          if (n[0] !== n[2]) branches.push({ c: { name: c.name + '.AW' }, plus: n[0], minus: n[2], v: r.aw.v });
          if (n[2] !== n[1]) branches.push({ c: { name: c.name + '.WB' }, plus: n[2], minus: n[1], v: r.wb.v });
        } else if (c.type === 'rgbled') {
          multi = true;
          ['R', 'G', 'B', 'COM'].forEach((tn, j) => addI(n[j], 1, sub('I', tn + ',' + c.name), r.tc[j]));
        } else if (c.type === 'opamp') {
          multi = true;
          addI(n[2], -1, sub('I', 'o,' + c.name), r.iout);
        } else if (c.type === 'spdt') {
          // the blade joins the common terminal to one contact (by hand: one node, nothing to write; by a clock:
          // a branch with 0 V); V_AB is the voltage across the open contact
          const k = 1 + C.spdtPos(c);
          if (n[0] !== n[k]) { addI(n[0], 1, sub('I', c.name), r.i); addI(n[k], -1, sub('I', c.name), r.i); branches.push({ c, plus: n[0], minus: n[k], v: 0 }); }
          if (n[1] !== n[2]) branches.push({ c: { name: 'AB,' + c.name }, plus: n[1], minus: n[2], v: r.v });
        }
      }
      let html = `<div class="hint">${t('eq_kcl')}</div>`;
      for (const nd of net.nodes) {
        const terms = kcl.get(nd.id);
        if (!terms || nd.id === 0) continue;
        html += `<div class="kq"><b>${t('node')} ${nodeName(nd.id)}</b>${fmtEq(terms, 'A')}</div>`;
      }
      // KVL: fundamental loops of a spanning tree over the two-terminal elements
      const adj = new Map();
      for (const b of branches) for (const [p, q] of [[b.plus, b.minus], [b.minus, b.plus]]) { if (!adj.has(p)) adj.set(p, []); adj.get(p).push([q, b]); }
      const parent = new Map(), depth = new Map(), used = new Set();
      for (const root of [0].concat(Array.from(adj.keys()))) {
        if (parent.has(root) || !adj.has(root)) continue;
        parent.set(root, null); depth.set(root, 0);
        const q = [root];
        while (q.length) {
          const u = q.shift();
          for (const [v, b] of adj.get(u) || []) if (!parent.has(v)) { parent.set(v, [u, b]); depth.set(v, depth.get(u) + 1); used.add(b); q.push(v); }
        }
      }
      const drop = (b, from) => ({ sign: from === b.plus ? 1 : -1, sym: sub('V', b.c.name), val: b.v });
      const loops = [];
      for (const b of branches) {
        if (used.has(b)) continue;
        // loop: through b from plus to minus, then back along the tree from minus to plus
        const terms = [drop(b, b.plus)];
        let x = b.minus, y = b.plus;
        const up = [], down = [];
        while (x !== y) {
          if (depth.get(x) >= depth.get(y)) { const [px, bx] = parent.get(x); up.push(drop(bx, x)); x = px; }
          else { const [py, by] = parent.get(y); down.unshift(drop(by, py)); y = py; }
        }
        loops.push(terms.concat(up, down));
      }
      html += `<div class="hint" style="margin-top:6px">${t('eq_kvl')}</div>`;
      loops.forEach((terms, k) => { html += `<div class="kq"><b>${t('loop')} ${k + 1}</b>${fmtEq(terms, 'V')}</div>`; });
      if (!loops.length) html += `<div class="hint">${t('eq_none')}</div>`;
      if (multi) html += `<div class="hint">${t('eq_skip')}</div>`;
      card.insertAdjacentHTML('beforeend', html);
      return card;
    }

    ui.panes = { results: (d) => (app.digital() ? ui.digi.results(d) : renderResults(d)), thevenin: (d) => renderThev(d) };
    ui.propLabel = propLabel;

    /* ---------- Thévenin pane ---------- */
    function renderThev(into) {
      if (quizHidden()) { hiddenNote(into || $('pane-thev')); return; }
      const pane = into || $('pane-thev');
      pane.innerHTML = '';
      if (app.overlay.hl) { app.overlay.hl = null; app.requestRender(); }
      const intro = el('div', { class: 'card' });
      const row = el('div', { class: 'btnrow' });
      row.appendChild(button(t('thev_pick'), () => app.setTool('port'), 'primary'));
      const one = app.selectedComps().length === 1 ? app.selectedComps()[0] : null;
      if (one && C.TYPES[one.type].terms.length === 2) row.appendChild(button(t('thev_seen_by', { name: esc(one.name || app.tp('c_' + one.type)) }), () => app.portFromComp(one)));
      if (app.thev) row.appendChild(button(t('thev_clear'), () => app.clearThevenin()));
      intro.appendChild(row);
      pane.appendChild(intro);
      // (the equivalent is the one of the DC circuit)
      if (app.sim.active) pane.appendChild(el('div', { class: 'issue info' }, t('thev_dyn')));
      const th = app.thev;
      if (!th) return;
      // A–B cuts the circuit in two: which side to look into
      if (th.cut) {
        const sr = el('div', { class: 'thev-side' });
        sr.appendChild(el('div', { class: 'hint' }, t('thev_side')));
        const br = el('div', { class: 'btnrow' });
        th.cut.sides.forEach((sd, k) => {
          const names = sd.names.length ? sd.names.slice(0, 4).map(esc).join(', ') + (sd.names.length > 4 ? '…' : '') : t('thev_side_empty');
          const b = button('→ ' + names, () => app.setThevSide(k), th.side === k ? 'primary' : '');
          br.appendChild(b);
        });
        sr.appendChild(br);
        intro.appendChild(sr);
      } else if (th.a && th.b && !th.loadId && !th.err) {
        // A and B do not split the circuit: the equivalent is the one of the whole circuit
        intro.appendChild(el('div', { class: 'hint', style: 'margin-top:8px' }, t('thev_whole')));
      }
      if (th.err) { pane.appendChild(el('div', { class: 'issue error' }, t(th.err))); return; }
      if (!th.res) return;
      const r = th.res;
      const load = th.loadId ? app.circuit.comps.find(c => c.id === th.loadId) : null;
      const card = el('div', { class: 'card' });
      {
        // the port line, with the pin that keeps V_Th, R_Th and I_N over the circuit while values change
        const top = el('div', { class: 'ivhead' });
        top.appendChild(el('div', { class: 'hint' }, load ? t('thev_load', { name: `<b>${esc(load.name)}</b>`}) : t('thev_port')));
        // a toggle, like the 📌 of the I–V plots: pressed while the values are pinned over the circuit
        const pin = el('button', { type: 'button', class: 'btn thev-pin', title: plainText(t('thev_pin')) }, '📌');
        pin.addEventListener('click', () => { app.thevPinned = !app.thevPinned; ui.updateThevMon(); });
        top.appendChild(pin);
        card.appendChild(top);
      }
      // a nonlinear circuit has no Thévenin equivalent: say it first, the numbers below are only a tangent
      const fin = (x) => x !== undefined && isFinite(x);
      if (r.nonlinear) {
        // only the open-circuit voltage, the short-circuit current and the real curve make sense
        card.appendChild(el('div', { class: 'issue warn' }, t('thev_nonlinear', { ids: esc(DCS.iv.nlNames(app, r)) })));
        const big = (x) => !fin(x) || Math.abs(x) > 1e3;
        let kv = `<dt>${t('thev_voc')}</dt><dd class="v">${fin(r.voc) ? fmt(r.voc, 'V', 4) : '—'}</dd>`;
        kv += `<dt>${t('thev_isc')}</dt><dd class="i">${big(r.isc) ? '∞' : fmt(r.isc, 'A', 4)}</dd>`;
        card.appendChild(el('dl', { class: 'kv' }, kv));
        pane.appendChild(card);
        try { ivCardOne(pane, DCS.iv.portSpec(app, r, th.loadId)); } catch (e) { console.error(e); }
        return;
      }
      const eq = el('div', { class: 'eq' });
      const isFr = I.getLang() === 'fr';
      const lab = { vth: isFr ? 'Eₜₕ' : 'Vₜₕ', rth: 'Rₜₕ', in: 'Iₙ', rn: 'Rₙ' };
      // Thévenin drawing
      const d1 = el('div');
      d1.appendChild(el('h4', null, t('thevenin')));
      if (r.rth !== Infinity && fin(r.vth)) {
        const cv = el('canvas'); d1.appendChild(cv);
        drawSized(cv, () => drawEquivalent(cv, 'thev', r, lab));
      } else d1.appendChild(el('div', { class: 'hint' }, t('thev_none')));
      eq.appendChild(d1);
      const d2 = el('div');
      d2.appendChild(el('h4', null, t('norton')));
      if (r.rth !== 0 && fin(r.in)) {
        const cv = el('canvas'); d2.appendChild(cv);
        drawSized(cv, () => drawEquivalent(cv, 'norton', r, lab));
      } else d2.appendChild(el('div', { class: 'hint' }, t('thev_nonorton')));
      eq.appendChild(d2);
      card.appendChild(eq);
      const vthKey = isFr ? 'E<sub>Th</sub>' : 'V<sub>Th</sub>';
      let kv = '';
      kv += `<dt>${vthKey}</dt><dd class="v">${fin(r.vth) ? fmt(r.vth, 'V', 4) : '—'}</dd>`;
      kv += `<dt>R<sub>Th</sub> = R<sub>N</sub></dt><dd>${fmt(r.rth, 'Ω', 4)}</dd>`;
      kv += `<dt>I<sub>N</sub></dt><dd class="i">${fin(r.in) ? fmt(r.in, 'A', 4) : (r.in === Infinity ? '∞' : '—')}</dd>`;
      card.appendChild(el('dl', { class: 'kv' }, kv));
      if (r.rth < 0) card.appendChild(el('div', { class: 'issue warn' }, t('thev_negr')));
      // the equivalent resistance, step by step, comes first (right under the choice of A–B), then the equivalents
      try { reqCard(pane, th); } catch (e) { console.error(e); }
      pane.appendChild(card);
      // with the load
      if (load && load.type === 'resistor' && fin(r.vth) && fin(r.rth) && r.rth > 0) {
        const RL = load.props.R;
        const IL = r.vth / (r.rth + RL), VL = IL * RL, PL = VL * IL;
        const c2 = el('div', { class: 'card' });
        c2.appendChild(el('div', { class: 'hint' }, `${t('thev_loadcalc', { name: `<b>${esc(load.name)}</b>` })}I = ${vthKey}/(R<sub>Th</sub> + R<sub>L</sub>) = <b>${fmt(IL, 'A')}</b>, V = <b>${fmt(VL, 'V')}</b>, P = <b>${fmt(PL, 'W')}</b>`));
        c2.appendChild(el('div', { class: 'hint' }, t('thev_maxp', { r: fmt(r.rth, 'Ω'), p: fmt(r.vth * r.vth / (4 * r.rth), 'W') })));
        pane.appendChild(c2);
      }
    }

    /* R_eq between A and B: sources set to zero, reduction steps (a tap highlights the resistors of a step,
     * on the circuit and on the small drawing of the network), check with a test source */
    function reqCard(pane, th) {
      const q = DCS.req.compute(app, th);
      if (q.kind === 'nonlinear') return;
      const R_ = (v) => (v === Infinity ? '∞' : v === undefined || !isFinite(v) ? '—' : fmt(v, 'Ω', 4));
      const card = el('div', { class: 'card' });
      const head = el('div', { class: 'ivhead' });
      head.appendChild(el('h3', null, `<span>${t('req_title')}</span>`));   // one flex item: the subscript stays in the text
      card.appendChild(head);
      if (q.kind === 'dep') { card.appendChild(el('div', { class: 'hint' }, t('req_dep', { v: R_(q.rtest) }))); pane.appendChild(card); return; }
      // the result alone by default; the derivation (sources off, drawing, reduction steps) on demand
      const full = !!app.settings.reqSteps;
      head.appendChild(button(t(full ? 'req_hide' : 'req_show'), () => { app.settings.reqSteps = !full; app.saveSettings(); renderThev(); }));
      const result = () => {
        let res;
        if (q.zero) res = t('req_zero');
        else if (q.open) res = t('req_open');
        else if (q.stuck) res = t('req_stuck');
        else res = `R<sub>eq</sub> = ${full && q.steps.length ? q.last + ' = ' : ''}<b>${R_(q.req)}</b>`;
        card.appendChild(el('div', { class: 'req-result' }, res));
        if (!full) return;   // the test-source check belongs to the derivation
        const same = q.req !== undefined && q.rtest !== undefined && (q.req === q.rtest || (isFinite(q.req) && isFinite(q.rtest) && Math.abs(q.req - q.rtest) <= 1e-6 * Math.max(Math.abs(q.rtest), 1e-9)));
        card.appendChild(el('div', { class: 'hint' }, '<b>3.</b> ' + t('req_verify', { v: R_(q.rtest) }) + (same ? ' <b class="ok">✓</b>' : '')));
      };
      if (!full) { result(); pane.appendChild(card); return; }
      card.appendChild(el('div', { class: 'hint' }, '<b>1.</b> ' + t('req_passive')));
      const cv = el('canvas', { class: 'req-cv' });
      card.appendChild(cv);
      const redraw = (hl) => drawPassive(cv, th, hl);
      drawSized(cv, () => redraw(null));
      card.appendChild(el('div', { class: 'hint' }, '<b>2.</b> ' + t(q.steps.length ? 'req_reduce' : 'req_reduce_none')));
      const list = el('ol', { class: 'req-steps' });
      let on = null;
      const show = (li, st) => {
        if (on) on.classList.remove('on');
        on = li && st ? li : null;
        if (on) on.classList.add('on');
        app.overlay.hl = st ? new Set(st.ids) : null;
        app.requestRender(); redraw(app.overlay.hl);
      };
      for (const st of q.steps) {
        const li = el('li', null, stepHtml(st, R_));
        li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(li, st); });
        li.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && on === li) show(null, null); });
        // mouse: hovering shows the step and a click keeps it; finger: a tap shows it, a second tap hides it
        let ptr = 'mouse';
        li.addEventListener('pointerdown', (e) => { ptr = e.pointerType; });
        li.addEventListener('click', () => { if (ptr === 'mouse' || on !== li) show(li, st); else show(null, null); });
        list.appendChild(li);
      }
      if (q.steps.length) card.appendChild(list);
      result();
      pane.appendChild(card);
    }
    function stepHtml(st, R_) {
      if (st.code === 'req_par') return `${st.r} = ${st.a} ∥ ${st.b} = (${R_(st.va)} · ${R_(st.vb)}) / (${R_(st.va)} + ${R_(st.vb)}) = <b>${R_(st.v)}</b>`;
      if (st.code === 'req_ser') return `${st.r} = ${st.a} + ${st.b} = ${R_(st.va)} + ${R_(st.vb)} = <b>${R_(st.v)}</b>`;
      if (st.code === 'req_dy') return t('req_dy', { a: st.a, b: st.b, c: st.c, s: R_(st.va + st.vb + st.vc) }) + ' ' + st.y.map(y => `${y.name} = <b>${R_(y.v)}</b>`).join(', ');
      return t(st.code, { a: st.a });
    }
    // the network seen from A–B with the sources set to zero and the load removed
    function drawPassive(cv, th, hl) {
      const src = th.circuit || app.circuit;
      const comps = [], wires = src.wires.slice();
      for (const c of src.comps) {
        if (c.id === th.loadId) continue;
        const ts = C.terminals(c);
        if (c.type === 'vsource' || C.meterKind(c) === 'A' || (C.isSwitch(c) && C.isClosed(c))) { wires.push({ id: 'p' + c.id, x1: ts[0][0], y1: ts[0][1], x2: ts[1][0], y2: ts[1][1] }); continue; }
        if (c.type === 'spdt') { const k = 1 + C.spdtPos(c); wires.push({ id: 'p' + c.id, x1: ts[0][0], y1: ts[0][1], x2: ts[k][0], y2: ts[k][1] }); continue; }
        if (c.type === 'isource' || C.meterKind(c) === 'V' || C.isSwitch(c)) continue;
        comps.push(c);
      }
      const circuit = { comps, wires };
      const rd = new R.Renderer(cv);
      rd.resize();
      if (!rd.w || !rd.h) return;
      const view = app.fitView({ comps, wires: wires.concat([{ x1: th.a[0], y1: th.a[1], x2: th.b[0], y2: th.b[1] }]) }, rd.w, rd.h, 1.15, 14);
      rd.draw({
        circuit, view, sel: new Set(), net: DCS.netlist.build(circuit), result: null, overlay: { hl }, port: { a: th.a, b: th.b }, flow: null, fontPx: 11,
        settings: Object.assign({}, app.settings, { grid: false, showNames: true, showValues: true, animate: false, realDir: true }), tr: app.tp
      });
    }

    // a drawing in the panel is made again whenever its canvas gets its size (a panel shown again, docked,
    // resized): drawn while hidden it would stay blank or stretched
    function drawSized(cv, fn) {
      let raf = 0;
      const go = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (cv.isConnected && cv.clientWidth && cv.clientHeight) fn(); }); };
      go();
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => { if (!cv.isConnected) { ro.disconnect(); return; } go(); });
        ro.observe(cv);
      }
    }
    ui.drawSized = drawSized;
    function drawEquivalent(cv, kind, r, lab) {
      const mk = (type, name, x, y, rot, props) => ({ id: name, type, name, x, y, rot, flip: false, props: Object.assign(C.defaults(type), props) });
      let circuit;
      if (kind === 'thev') {
        circuit = {
          comps: [mk('vsource', lab.vth, 0, 3, 1, { V: r.vth }), mk('resistor', lab.rth, 4, -1, 0, { R: r.rth })],
          wires: [{ id: 'a', x1: 0, y1: 1, x2: 0, y2: -1 }, { id: 'b', x1: 0, y1: -1, x2: 2, y2: -1 }, { id: 'c', x1: 6, y1: -1, x2: 9, y2: -1 }, { id: 'd', x1: 0, y1: 5, x2: 0, y2: 7 }, { id: 'e', x1: 0, y1: 7, x2: 9, y2: 7 }]
        };
      } else {
        circuit = {
          comps: [mk('isource', lab.in, 0, 3, 3, { I: r.in }), mk('resistor', lab.rn, 5, 3, 1, { R: r.rth })],
          wires: [{ id: 'a', x1: 0, y1: 1, x2: 0, y2: -1 }, { id: 'b', x1: 0, y1: -1, x2: 9, y2: -1 }, { id: 'c', x1: 5, y1: -1, x2: 5, y2: 1 }, { id: 'd', x1: 0, y1: 5, x2: 0, y2: 7 }, { id: 'e', x1: 0, y1: 7, x2: 9, y2: 7 }, { id: 'f', x1: 5, y1: 5, x2: 5, y2: 7 }]
        };
      }
      const rd = new R.Renderer(cv);
      rd.resize();
      const view = app.fitView({ comps: circuit.comps, wires: circuit.wires.concat([{ x1: -6, y1: 0, x2: -6, y2: 0 }]) }, rd.w, rd.h, 1.2, 18);
      rd.draw({
        circuit, view, sel: new Set(), net: DCS.netlist.build(circuit), result: null, overlay: {}, port: { a: [9, -1], b: [9, 7] }, flow: null, fontPx: 12,
        settings: Object.assign({}, app.settings, { grid: false, showNames: true, showValues: true, animate: false }), tr: app.tp
      });
    }

    /* ---------- refresh ---------- */
    // the full text of the chosen option as the tooltip of each drop-down (it may end in "…")
    const titleSelects = (root) => root.querySelectorAll('select').forEach((s) => { const o = s.options[s.selectedIndex]; s.title = o ? o.textContent : ''; });
    document.addEventListener('change', (e) => { if (e.target && e.target.tagName === 'SELECT') titleSelects(e.target.parentNode || document); });
    ui.titleSelects = titleSelects;
    ui.update = function () {
      requestAnimationFrame(() => titleSelects(document));
      ui.syncKind();
      syncTools();
      syncSelbar();
      syncStatus();
      ui.updateHistory();
      const dig = app.digital() && ui.digi;
      if (tab === 'props') { if (DCS.notes && DCS.notes.props($('pane-props'))) { /* the form of a Text block */ } else if (dig) ui.digi.props(); else renderProps(); }
      else if (tab === 'results') { if (dig) ui.digi.results(); else renderResults(); }
      else if (tab === 'thev') renderThev();
      if (ui.digi) ui.digi.update();
      // (the quiz pane draws itself, so that an answer being typed is not lost)
      ui.updateMonitor();
      ui.updateThevMon();
      ui.sweep.update(false);
      qsCheck();
    };
    // light refresh while dragging: status and pinned plot only, the panel follows on release
    let thevRaf = 0, thevLast = 0;
    ui.updateLive = function () {
      if (app.digital()) { syncStatus(); if (ui.digi) ui.digi.live(); return; }
      syncStatus(); ui.updateMonitor(); ui.updateThevMon(); ui.sweep.update(true); qsCheck(); ivLive();
      // the tip under a still mouse follows the values (a varying source, a value dragged)
      if (lastTip && !$('tip').hidden) { try { app.tip(lastTip[0], lastTip[1]); } catch (e) { $('tip').hidden = true; } }
      // the Thévenin / R_eq tab follows a value being dragged (slider, wheel), once per frame
      // (not under the finger: while something in the panel is held, focused or a varying source runs, a few
      // times a second at most)
      if (tab === 'thev' && app.thev && !thevRaf && !paneBusy()) {
        const now = performance.now();
        if (app.timed() && !C.wave.paused && now - thevLast < 250) return;
        thevLast = now;
        thevRaf = requestAnimationFrame(() => { thevRaf = 0; if (!paneBusy()) { const pane = $('pane-thev'), y = pane.scrollTop; renderThev(); pane.scrollTop = y; } });
      }
    };

    /* ---------- quick sliders: a long press on a component with a main value (R, V, I, β, gain, pot position)
     * opens a small slider over it; the circuit is solved at every step. By default (Settings) the sliders stack
     * up in the same box, each one with its ✕, and stay until closed; otherwise a single slider that a tap
     * elsewhere closes. */
    const qs = el('div', { class: 'qslider' });
    qs.hidden = true;
    $('stage').appendChild(qs);
    let qsRows = [];   // { c, row, refresh }
    const stacked = () => app.settings.qsStack !== false;
    ui.hideQuick = function () { qs.hidden = true; qs.innerHTML = ''; qsRows = []; syncSelbar0(); };
    // a tap on the circuit: closes the single slider, not the stacked ones
    ui.quickOutside = function () { if (!stacked()) ui.hideQuick(); };
    ui.hasQuick = (c) => qsRows.some(r => r.c.id === c.id);
    ui.removeQuick = (c) => { const r = qsRows.find(q => q.c.id === c.id); if (r) removeRow(r); };
    // the components that have a slider open (kept with a circuit tab while another one is shown)
    ui.quickIds = () => qsRows.map(r => r.c.id);
    function removeRow(r) {
      r.row.remove();
      qsRows = qsRows.filter(q => q !== r);
      if (!qsRows.length) ui.hideQuick();
      syncSelbar0();
    }
    ui.showQuick = function (c) {
      requestAnimationFrame(syncSelbar0);   // (the slider button of the selection toolbar: pressed)
      const key = app.sliderKey(c);
      if (!key) return;
      const old = qsRows.find(r => r.c.id === c.id);
      if (old) { old.row.classList.remove('flash'); void old.row.offsetWidth; old.row.classList.add('flash'); return; }
      const wasOpen = !qs.hidden && qsRows.length;
      if (!stacked()) ui.hideQuick();
      const row = el('div', { class: 'qs-row' });
      const id = c.id;
      const cur = () => app.circuit.comps.find(q => q.id === id) || c;
      // one line: name, value (a click types it), spring slider; k: the property it changes
      const lines = [];
      const line = (k, sym) => {
        const d = C.TYPES[c.type].props.find(q => q.key === k);
        const head = el('div', { class: 'qs-head' });
        const unitOf = () => (typeof d.unit === 'function' ? d.unit(cur(), app.circuit) : (d.unit || ''));
        const fmtV = () => { const unit = unitOf(), ratio = unit === 'V/V' || unit === 'A/A'; const p = cur().props; return k === 'alpha' ? Math.round(p.alpha * 100) + ' %' : k === 'duty' ? Math.round(p.duty) + ' %' : k === 'beta' ? String(p.beta) : U.format(p[k], ratio ? '' : unit, { digits: 4, trim: true }).trim() + (ratio ? ' ' + unit : ''); };
        const name = el('span', { class: 'qs-name' });
        const val = el('button', { type: 'button', class: 'qs-val', title: plainText(t('qs_type')) }, fmtV());
        // the value shown, and the one being typed if any (it follows the slider)
        const show = () => { val.innerHTML = fmtV(); const p = cur().props; ui.syncEdit(val, k === 'alpha' ? p.alpha * 100 : p[k]); };
        const L = { head, k, refresh: () => { const c = cur(); name.innerHTML = esc(c.name || '') + ' · ' + sym(c); show(); } };
        // a click on the value: typed (keyboard, or the keypad of the app on a touch screen)
        val.addEventListener('click', () => {
          const c0 = cur(), pct = k === 'alpha', unit = pct ? '%' : unitOf();
          ui.editValue(val, {
            title: name.innerHTML, unit, value: pct ? c0.props.alpha * 100 : c0.props[k],
            min: pct ? 0 : d.min, max: pct ? 100 : d.max,
            apply: (v) => {
              const c = cur();
              app.checkpoint();
              c.props[k] = pct ? v / 100 : v;
              app.commit();
              app.liveMark(c.id, 900);
              r.refresh();
            }
          });
        });
        head.appendChild(name); head.appendChild(val);
        L.slider = springSlider(cur, d, show);
        lines.push(L);
        return L;
      };
      // the lines of the box, each shown while it applies (the shape of a source can change while the box is open):
      //  · a square source, a switch worked by a clock: frequency and duty cycle
      //  · a sine source: its offset and its amplitude
      //  · anything else: its main value
      const src = c.type === 'vsource' || c.type === 'isource', q = c.type === 'vsource' ? 'V' : 'I';
      const sq = (x) => x.props.wave === 'square';
      const mainSym = (c) => {
        if (key === 'k') return C.depKind(c, app.circuit).sym;
        if (key === 'alpha') return 'α';
        if (key === 'beta') return 'β';
        // (a motor: the load on its shaft, in % of its rated power)
        if (key === 'load') return esc(t('qs_load'));
        if (key === 'Vrms') return 'V';
        // a varying source: its offset (the middle of the sine)
        return esc(key) + (C.waving(c) ? '<sub>0</sub>' : '');
      };
      const defs = C.clocked(c) ? [['f', () => 'f', (x) => C.ownClock(x)], ['duty', () => 'D', (x) => C.ownClock(x)]]
        : src ? [[key, mainSym, (x) => !sq(x)], ['amp', () => q + '<sub>p</sub>', (x) => x.props.wave === 'sine'], ['f', () => 'f', sq], ['duty', () => 'D', sq]]
          : [[key, mainSym, () => true]];
      const r = {
        c, row, refresh: () => {
          r.c = cur();
          let first = true;
          for (const L of lines) {
            L.refresh();
            const on = L.when(r.c);
            L.wrap.hidden = !on;
            // (the ✕ on the first line shown; an invisible one on the others: the values line up)
            L.wrap.classList.toggle('qs-first', on && first);
            L.x.style.visibility = on && first ? '' : 'hidden'; L.x.tabIndex = on && first ? 0 : -1;
            if (on) first = false;
          }
          // (nothing left to set: a switch put back to «by hand»)
          if (first) requestAnimationFrame(() => { if (qsRows.includes(r)) removeRow(r); });
        }
      };
      for (const [k, sym, when] of defs) {
        const L = line(k, sym);
        L.when = when;
        L.x = button(DCS.X, () => removeRow(r));
        L.head.appendChild(L.x);
        L.wrap = el('div', { class: 'qs-sub' });
        L.wrap.appendChild(L.head); L.wrap.appendChild(L.slider);
        row.appendChild(L.wrap);
      }
      r.refresh();
      qs.appendChild(row);
      qsRows.push(r);
      // the box can be moved by any of its titles, like the pinned plots
      for (const L of lines) dragByHead(qs, L.head);
      qs.hidden = false;
      const st = $('stage').getBoundingClientRect();
      const w = qs.offsetWidth, h = qs.offsetHeight;
      if (wasOpen) {
        // a new row under the others: the box stays where it is, inside the circuit area
        const top = Math.max(4, Math.min(st.height - h - 4, qs.offsetTop));
        qs.style.top = top + 'px';
        return;
      }
      // next to the component without covering it nor its labels (value, V, I, + / −): above, else below,
      // else on the side with more room; inside the circuit area
      const b = C.bounds(c), v = app.view;
      let x0 = b[0] * v.scale + v.ox, y0 = b[1] * v.scale + v.oy, x1 = b[2] * v.scale + v.ox, y1 = b[3] * v.scale + v.oy;
      for (const rr of (app.renderer.labelRects && app.renderer.labelRects.get(c.id)) || []) {
        x0 = Math.min(x0, rr[0]); y0 = Math.min(y0, rr[1]); x1 = Math.max(x1, rr[2]); y1 = Math.max(y1, rr[3]);
      }
      const gap = 8, topMin = 50, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      let xl = cx - w / 2, y;
      if (y0 - gap - h >= topMin) y = y0 - gap - h;
      else if (y1 + gap + h <= st.height - 4) y = y1 + gap;
      else {
        const left = x0 - gap - w, right = x1 + gap;
        if (left >= 4 || right + w <= st.width - 4) { xl = left >= 4 && (x0 > st.width - x1 || right + w > st.width - 4) ? left : right; y = cy - h / 2; }
        else y = y0 - gap - h;
      }
      y = Math.max(4, Math.min(st.height - h - 4, y));
      xl = Math.max(4, Math.min(st.width - w - 4, xl));
      Object.assign(qs.style, { left: xl + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
    };
    // a slider goes away with its component (deleted, other tab); the others show the current values
    const qsCheck = () => {
      // (by id: after an undo the components are new objects, the sliders stay)
      for (const r of qsRows.slice()) { if (!app.circuit.comps.some(q => q.id === r.c.id)) removeRow(r); else r.refresh(); }
    };

    /* ---------- pinned plots: up to two small windows over the circuit that follow every change live ----------
     * app.monitors[slot] = { ids, idx, win: [], t } or null; each window keeps its slot. The axes stay put while values change (they only grow when Q
     * leaves them), so the motion of Q can be seen. */
    const MAXMON = 2;
    const monWins = [];
    function makeMonWin(slot) {
      const mon = el('div', { class: 'monitor' + (slot ? ' mon2' : '') });
      mon.hidden = true;
      const mhead = el('div', { class: 'mon-head' });
      const mtitle = el('span', { class: 'mon-title' });
      const cur = () => app.monitors[slot];
      const mswap = button('⇄', () => { const m = cur(); if (m) { m.idx = m.idx ? 0 : 1; ui.updateMonitor(); } });
      const mreset = button('⟲', () => { const m = cur(); if (m) { m.win = []; m.wave = null; m.levels = null; ui.updateMonitor(); } });
      const mclose = button(DCS.X, () => { app.monitors[slot] = null; ui.updateMonitor(); });
      // see-through: the circuit behind the window shows (the window comes back while the pointer is over it)
      const mghost = button('◐', () => { const on = mon.classList.toggle('ghost'); mghost.classList.toggle('on', on); });
      mghost.title = plainText(t('mon_ghost'));
      mhead.appendChild(mtitle); mhead.appendChild(mswap); mhead.appendChild(mreset); mhead.appendChild(mghost); mhead.appendChild(mclose);
      const mcv = el('canvas', { class: 'mon-cv' });
      // the corner at the bottom right changes the size of the window (mouse or finger); the size is kept
      const grip = el('div', { class: 'mon-grip', title: plainText(t('mon_resize')) });
      mon.appendChild(mhead); mon.appendChild(mcv); mon.appendChild(grip);
      $('stage').appendChild(mon);
      dragByHead(mon, mhead);
      const W = { mon, mtitle, mswap, mreset, mclose, mcv };
      // the size it would like (kept from the last time it was resized); the arrangement of the windows gives it
      // that, or what there is room for
      mon._pref = () => {
        let z = null;
        try { z = JSON.parse(app.LS.get('dcs.monSize' + slot) || 'null'); } catch (e) { /* none */ }
        const st = $('stage'), small = st.clientWidth < 640 || st.clientHeight < 440;
        return z && z.w > 0 && z.h > 0 ? { w: z.w, h: z.h, minH: 96 } : { w: 380, h: small ? 150 : 220, minH: 96 };
      };
      // resized from any edge or corner; the size is kept
      resizable(mon, mcv, grip, { minW: 220, minH: 110, onResize: () => ui.updateMonitor(),
        onEnd: () => app.LS.set('dcs.monSize' + slot, JSON.stringify({ w: mon.offsetWidth, h: mcv.offsetHeight })) });
      return W;
    }
    /* a floating window is resized from any of its edges and corners (mouse or finger); the corner at the bottom
     * right also shows its grip. The width is the window's, the height that of its plot (cv); the window stays
     * inside the circuit area. o = { minW, minH, onResize(), onEnd() } */
    function resizable(win, cv, grip, o) {
      const DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'sw'];
      const handles = DIRS.map((dir) => { const h = el('div', { class: 'rs-h rs-' + dir }); h.dataset.dir = dir; win.appendChild(h); return h; });
      grip.dataset.dir = 'se';
      let rs = null;
      const down = (e) => {
        if (win.classList.contains('max') || (ui.plotsFixed && ui.plotsFixed())) return;
        e.preventDefault(); e.stopPropagation();
        // (inside the stage's border: offsetLeft / offsetTop, not the screen rectangles)
        const st = $('stage'), left = win.offsetLeft, top = Math.max(0, win.offsetTop);   // (its title bar never above the area: it could not be moved any more)
        Object.assign(win.style, { left: left + 'px', top: top + 'px', right: 'auto', bottom: 'auto' });
        rs = { id: e.pointerId, dir: e.currentTarget.dataset.dir, x0: e.clientX, y0: e.clientY, left, top,
          w0: win.offsetWidth, h0: cv.offsetHeight, chrome: win.offsetHeight - cv.offsetHeight, W: st.clientWidth, H: st.clientHeight };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
        win.classList.add('resizing');
      };
      const move = (e) => {
        if (!rs || rs.id !== e.pointerId) return;
        const dx = e.clientX - rs.x0, dy = e.clientY - rs.y0, d = rs.dir;
        let w = rs.w0, h = rs.h0, left = rs.left, top = rs.top;
        if (d.includes('e')) w = Math.min(rs.W - 4 - rs.left, rs.w0 + dx);
        if (d.includes('w')) { w = Math.min(rs.left + rs.w0 - 4, rs.w0 - dx); }
        if (d.includes('s')) h = Math.min(rs.H - 4 - rs.top - rs.chrome, rs.h0 + dy);
        if (d.includes('n')) { h = Math.min(rs.top + rs.h0 - 4, rs.h0 - dy); }
        w = Math.max(o.minW, w); h = Math.max(o.minH, h);
        // (the opposite edge stays where it is)
        if (d.includes('w')) left = rs.left + rs.w0 - w;
        if (d.includes('n')) top = rs.top + rs.h0 - h;
        win.style.width = w + 'px'; cv.style.height = h + 'px';
        win.style.left = left + 'px'; win.style.top = top + 'px';
        win.dataset.placed = '1';   // (sized by hand: the arrangement leaves it alone)
        o.onResize();
      };
      const end = (e) => {
        if (!rs || rs.id !== e.pointerId) return;
        rs = null; win.classList.remove('resizing');
        o.onEnd();
        ui.placeSelbar();
      };
      for (const h of handles.concat([grip])) {
        h.addEventListener('pointerdown', down); h.addEventListener('pointermove', move);
        h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
      }
    }
    ui.resizable = resizable;
    // a floating window can be moved by its title bar
    function dragByHead(win, head) {
      let d = null;
      head.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || win.classList.contains('max') || win.classList.contains('pinned')) return;
        if (win.querySelector('.mon-cv') && ui.plotsFixed && ui.plotsFixed()) return;   // (a plot docked on a small screen)
        const r = win.getBoundingClientRect(), s = $('stage').getBoundingClientRect();
        d = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, s };
        try { head.setPointerCapture(e.pointerId); } catch (_) { /* (a pointer of the guide's demo) */ }
      });
      head.addEventListener('pointermove', (e) => {
        if (!d || d.id !== e.pointerId) return;
        const x = Math.max(0, Math.min(d.s.width - win.offsetWidth, e.clientX - d.s.left - d.dx));
        const y = Math.max(0, Math.min(d.s.height - win.offsetHeight, e.clientY - d.s.top - d.dy));
        Object.assign(win.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
        win.dataset.placed = '1';   // (put somewhere by hand: the arrangement leaves it alone)
      });
      const up = () => {
        if (!d) return;
        d = null;
        ui.placeSelbar();
      };
      head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
    }
    for (let k = 0; k < MAXMON; k++) monWins.push(makeMonWin(k));
    ui.dragByHead = dragByHead;
    ui.floats = [];   // other floating windows kept inside the circuit area (DC sweep)
    ui.extraWins = [];   // other windows that the arrangement places like the plots (the chronogram of a digital sheet)
    ui.sweep = DCS.sweep.init(app, ui);
    // whatever scrolls up and down has a bar one can see (js/sbar.js)
    if (DCS.sbar) DCS.sbar.watch('.swmon .sw-plots, .swmon .sw-legend, .plot-dock > .monitor, .pane, .modal, #mbox, .eql, .eqs, .eqll, .ex-pane, .ex-nav, .q-list, .rd-list, .sw-eq, .mmenu, #tabMenu, .swmenu-sc');
    // the floating windows stay inside the circuit area when it gets narrower (side panel shown again, window
    // resized): a window that would be covered slides back in
    /* The plot windows (DC sweep, pinned I–V plots) are arranged so that they cover neither each other nor the
     * circuit: in a row along the bottom of a wide circuit area (the sweep on the right), one over the other at
     * the bottom of a narrow one (a phone held upright), in a column on the right of a low one (a phone held
     * sideways). Each gets the size it would like, or what there is room for. When the set of windows changes,
     * the circuit is fitted in the room that is left. A window moved or resized by hand is left where it is
     * (until it is closed); a maximized one covers everything anyway. */
    let arrSig = '', arrFitted = false;
    ui.plotsFixed = function () { const st = $('stage'), W = st.clientWidth, H = st.clientHeight; return !!W && !!H && (!ui.isDocked() || (H < 560 && W > H * 1.25) || W < 640); };
    ui.arrange = function () {
      const st = $('stage'), W = st.clientWidth, H = st.clientHeight;
      let all;
      try { all = [ui.sweep.win].concat(monWins.map(m => m.mon), ui.extraWins); } catch (e) { return; }   // (not all built yet)
      if (!W || !H) return;
      // (the sweep docked in its column: not over the circuit)
      if (ui.sweep.win.classList.contains('pinned')) { all = all.slice(1); if (ui.sizePinned()) requestAnimationFrame(() => ui.sweep.update(false)); }
      all = all.filter(w => !w.classList.contains('pinned'));   // (the chronogram docked in that column)
      // (a small screen, a phone: the plots are docked, under the circuit or beside it; they are not moved or
      // resized by hand there, where a finger on a title would send them over the circuit or the buttons)
      const fixed = ui.plotsFixed();
      st.classList.toggle('plots-fixed', fixed);
      for (const w of all) if (w.hidden || fixed) delete w.dataset.placed;
      const wins = all.filter(w => !w.hidden && !w.classList.contains('max') && !w.dataset.placed);
      const GAP = 8, BOT = 54;
      // (the chips at the top: two rows of them on a narrow screen when the simulation has its own)
      const vbar = $('viewbar'), TOP = Math.max(46, fixed && vbar ? vbar.offsetTop + vbar.offsetHeight + 4 : 0);
      let mode = H < 560 && W > H * 1.25 ? 'side' : W < 640 ? 'stack' : 'row';
      let prefs = wins.map(w => w._pref());
      const pcs = wins.map(w => w.querySelector('.mon-cv'));
      const setW = (w, px) => Object.assign(w.style, { width: px + 'px', right: 'auto' });
      // the heights of the plots: what each would like, reduced together (down to their minimum) to leave
      // `room` pixels for all the windows
      // (true when even their minimum does not fit)
      const fitHeights = (room) => {
        pcs.forEach((pc, k) => { pc.style.height = prefs[k].h + 'px'; });
        const chrome = wins.reduce((a, w, k) => a + w.offsetHeight - pcs[k].offsetHeight, 0);
        const want = prefs.reduce((a, p) => a + p.h, 0), have = room - chrome;
        if (want > have) {
          const f = Math.max(0, have) / want;
          pcs.forEach((pc, k) => { pc.style.height = Math.round(Math.max(prefs[k].minH, prefs[k].h * f)) + 'px'; });
        }
        return prefs.reduce((a, p) => a + p.minH, 0) > have + 24;
      };
      // a small screen with more plots than it can show: the oldest pinned I–V plot is closed (it is pinned
      // again with one tap; the sweep and its settings stay) rather than left over another window
      const dropOne = () => {
        const ms = app.monitors, open = [0, 1].filter(k => ms[k] && wins.includes(monWins[k].mon));
        if (!open.length) return false;
        const k = open.sort((a, b) => ms[a].t - ms[b].t)[0];
        ms[k] = null; monWins[k].mon.hidden = true;
        app.toast(plainText(t('mon_noroom')));
        requestAnimationFrame(() => ui.updateMonitor());
        return true;
      };
      if (mode === 'row' && wins.length) {
        // side by side along the bottom; narrower when they do not fit, one over the other when that is too narrow
        const sum = prefs.reduce((a, p) => a + p.w, 0), avail = W - 16 - GAP * (wins.length - 1);
        const f = Math.min(1, avail / sum);
        if (prefs.some(p => p.w * f < Math.min(p.w, 240))) mode = 'stack';
        else {
          const circuit = Math.max(170, 0.36 * H);
          wins.forEach((w, k) => {
            setW(w, Math.floor(prefs[k].w * f));
            prefs[k] = w._pref(Math.floor(prefs[k].w * f));
            pcs[k].style.height = prefs[k].h + 'px';
            const chrome = w.offsetHeight - pcs[k].offsetHeight;
            pcs[k].style.height = Math.round(Math.max(prefs[k].minH, Math.min(prefs[k].h, H - BOT - TOP - circuit - chrome))) + 'px';
          });
          // the sweep on the right, the pinned plots from the left
          let left = 8, right = W - 8;
          wins.forEach((w) => {
            const ww = w.offsetWidth;
            if (w === ui.sweep.win) { right -= ww; Object.assign(w.style, { left: right + 'px', top: 'auto', bottom: BOT + 'px' }); right -= GAP; }
            else { Object.assign(w.style, { left: left + 'px', top: 'auto', bottom: BOT + 'px' }); left += ww + GAP; }
          });
        }
      }
      if (mode === 'stack' && wins.length) {
        const ww = Math.min(W - 12, 760);
        wins.forEach(w => setW(w, ww));
        prefs = wins.map(w => w._pref(ww));
        if (fitHeights(H - BOT - TOP - Math.max(130, 0.27 * H) - GAP * (wins.length - 1)) && dropOne()) return ui.arrange();
        let bottom = BOT;
        wins.forEach((w) => { Object.assign(w.style, { left: Math.round((W - ww) / 2) + 'px', top: 'auto', bottom: bottom + 'px' }); bottom += w.offsetHeight + GAP; });
      }
      if (mode === 'side' && wins.length) {
        const ww = Math.round(Math.max(Math.min(280, W - 12), Math.min(0.5 * W, 420)));
        wins.forEach(w => setW(w, ww));
        prefs = wins.map(w => w._pref(ww));
        if (fitHeights(H - BOT - 6 - GAP * (wins.length - 1)) && dropOne()) return ui.arrange();
        let top = 6;
        wins.forEach((w) => { Object.assign(w.style, { left: (W - ww - 6) + 'px', top: top + 'px', bottom: 'auto' }); top += w.offsetHeight + GAP; });
      }
      // the chips at the top keep clear of a column of windows on the right
      st.style.setProperty('--plots-w', mode === 'side' && wins.length ? (wins[0].offsetWidth + 12) + 'px' : '0px');
      st.classList.toggle('plots-side', mode === 'side' && wins.length > 0);
      // the circuit: fitted in the room left when the set of windows has changed and it is covered
      const sig = wins.length ? mode + '|' + wins.map(w => all.indexOf(w) + ':' + w.offsetWidth + 'x' + w.offsetHeight).join(',') : '';
      if (sig === arrSig) return;
      arrSig = sig;
      if (!wins.length) { if (arrFitted) { arrFitted = false; app.fit(); } return; }
      const b = app.circuitBounds(app.circuit), v = app.view;
      if (!b) return;
      const x0 = b[0] * v.scale + v.ox, x1 = b[2] * v.scale + v.ox, y0 = b[1] * v.scale + v.oy, y1 = b[3] * v.scale + v.oy;
      const rects = wins.map(w => [w.offsetLeft, w.offsetTop, w.offsetLeft + w.offsetWidth, w.offsetTop + w.offsetHeight]);
      const covered = rects.some(r => x1 > r[0] && x0 < r[2] && y1 > r[1] && y0 < r[3]);
      // (also when it was fitted before: the room may have grown)
      if (!covered && !arrFitted) return;
      arrFitted = true;
      app.renderer.resize();
      if (mode === 'side') app.fit({ right: W - Math.min(...rects.map(r => r[0])) + 6 });
      else app.fit({ bottom: Math.max(0, H - Math.min(...rects.map(r => r[1])) - 20) });
    };
    // the room the plot windows placed by the app take, when they cover the circuit as it is shown (else null)
    // (any: the room they take, even when the circuit as it is now shown is clear of them)
    ui.plotCover = function (any) {
      const st = $('stage'), W = st.clientWidth, H = st.clientHeight;
      let all = [ui.sweep.win].concat(monWins.map(m => m.mon), ui.extraWins);
      if (ui.sweep.win.classList.contains('pinned')) all = all.slice(1);
      all = all.filter(w => !w.classList.contains('pinned'));
      const wins = all.filter(w => !w.hidden && !w.classList.contains('max') && !w.dataset.placed && w.offsetWidth);
      const b = app.boundsAll(app.circuit), v = app.view;
      if (!wins.length || !b || !W || !H) return null;
      let x0 = b[0] * v.scale + v.ox, x1 = b[2] * v.scale + v.ox, y0 = b[1] * v.scale + v.oy, y1 = b[3] * v.scale + v.oy;
      // (with what is written beside the components: a value under a window is covered as much as a wire)
      const LR = app.renderer.labelRects;
      for (const rs of (LR ? LR.values() : [])) for (const r of rs) { x0 = Math.min(x0, r[0]); y0 = Math.min(y0, r[1]); x1 = Math.max(x1, r[2]); y1 = Math.max(y1, r[3]); }
      const rects = wins.map(w => [w.offsetLeft, w.offsetTop, w.offsetLeft + w.offsetWidth, w.offsetTop + w.offsetHeight]);
      if (!any && !rects.some(r => x1 > r[0] && x0 < r[2] && y1 > r[1] && y0 < r[3])) return null;
      const side = st.classList.contains('plots-side');
      const right = W - Math.min(...rects.map(r => r[0])) + 6, bottom = Math.max(0, H - Math.min(...rects.map(r => r[1])) - 20);
      // (a column on the right: the circuit beside it; else under or beside, whichever leaves more room)
      if (side || (W - right) * H >= W * (H - bottom)) return W - right > 160 ? { right } : null;
      return H - bottom > 160 ? { bottom } : null;
    };
    ui.clampFloats = function () {
      ui.arrange();
      requestAnimationFrame(() => ui.placeSelbar());
      const st = $('stage');
      const W = st.clientWidth, H = st.clientHeight;
      let wins;
      try { wins = [qs, tmon].concat(monWins.map(m => m.mon), ui.floats); } catch (e) { return; }   // (not all built yet)
      let resized = false;
      for (const w of wins) {
        if (!w || w.hidden || w.classList.contains('max') || w.classList.contains('pinned')) continue;
        // a window larger than the room there is (a size kept from a bigger screen, the panels shown again)
        // shrinks to fit: narrower, and a shorter plot
        if (w.offsetWidth > W - 8) { Object.assign(w.style, { width: (W - 8) + 'px', right: 'auto' }); resized = true; }
        const pc = w.querySelector('.mon-cv');
        if (pc && w.offsetHeight > H - 8) {
          pc.style.height = Math.max(90, pc.offsetHeight - (w.offsetHeight - (H - 8))) + 'px';
          resized = true;
        }
        const x = w.offsetLeft, y = w.offsetTop, ww = w.offsetWidth, hh = w.offsetHeight;
        const nx = Math.max(4, Math.min(W - ww - 4, x)), ny = Math.max(4, Math.min(H - hh - 4, y));
        if (nx !== x || ny !== y) Object.assign(w.style, { left: nx + 'px', top: ny + 'px', right: 'auto', bottom: 'auto' });
      }
      // the plots are drawn again at their new size
      if (resized) requestAnimationFrame(() => { ui.updateMonitor(); if (ui.sweep) ui.sweep.update(false); });
    };
    window.addEventListener('resize', () => requestAnimationFrame(ui.clampFloats));
    // (whatever makes a window grow past the top of the area, where its title bar cannot be caught: it comes back in)
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((es) => {
        if (es.some(({ target: w }) => !w.hidden && w.offsetTop < 0 && !w.matches('.max, .pinned, .resizing'))) requestAnimationFrame(ui.clampFloats);
      });
      for (const w of monWins.map(m => m.mon).concat(ui.floats)) ro.observe(w);
    }
    // (the circuit area also changes with the side panel: shown, hidden, made wider)
    if (typeof ResizeObserver !== 'undefined') {
      let roRaf = 0, lw = 0, lh = 0, refit = false;
      new ResizeObserver(() => {
        const st = $('stage');
        if (st.clientWidth === lw && st.clientHeight === lh) return;
        lw = st.clientWidth; lh = st.clientHeight;
        // (the whole circuit was in view: it is again, in the room there is now)
        if (ui.isDocked() && app.isFitted()) refit = true;
        if (!roRaf) roRaf = requestAnimationFrame(() => { roRaf = 0; if (refit) { refit = false; app.renderer.resize(); app.fit(); } ui.clampFloats(); });
      }).observe($('stage'));
    }
    /* pinned Thévenin values: a small window over the circuit with V_Th, R_Th = R_eq and I_N (or V_oc and I_sc
     * when the circuit is not linear), updated at every change, also while a value is dragged */
    const tmon = el('div', { class: 'monitor tmon' });
    tmon.hidden = true;
    const thead = el('div', { class: 'mon-head' });
    const ttitle = el('span', { class: 'mon-title' });
    const tclose = button(DCS.X, () => { app.thevPinned = false; ui.updateThevMon(); });
    // A–B cuts the circuit in two: look into the other side, from the window itself
    const tflip = button('⇄', () => { const th = app.thev; if (th && th.cut) app.setThevSide(1 - (th.side || 0)); });
    thead.appendChild(ttitle); thead.appendChild(tflip); thead.appendChild(tclose);
    const tbody = el('dl', { class: 'kv' });
    tmon.appendChild(thead); tmon.appendChild(tbody);
    $('stage').appendChild(tmon);
    // the whole window moves it (not only its title); ✕ closes it
    dragByHead(tmon, tmon);
    ui.updateThevMon = function () {
      requestAnimationFrame(() => document.querySelectorAll('.thev-pin').forEach((b) => {
        const on = !!(app.thevPinned && app.thev);
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.title = plainText(t(on ? 'thev_unpin' : 'thev_pin'));
      }));
      // (an electrotechnics sheet: its triangles are a view of the window of the plots)
      if (quizHidden() || app.power()) { tmon.hidden = true; return; }
      if (!app.thevPinned || !app.thev) { tmon.hidden = true; if (!app.thev) app.thevPinned = false; return; }
      if (tbody.className !== 'kv') { tbody.className = 'kv'; tbody.dataset.h = ''; }
      const r = app.thev.res;
      tmon.hidden = false;
      tclose.title = t('close');
      const load = app.thev.loadId ? app.circuit.comps.find(c => c.id === app.thev.loadId) : null;
      let th = load ? 'Thévenin · ' + esc(load.name) : 'Thévenin A–B';
      // the side looked into, and the button that turns to the other one
      const cut = !load && app.thev.cut;
      const sideNames = (k) => { const sd = cut.sides[k]; return sd.names.length ? sd.names.slice(0, 3).map(esc).join(', ') + (sd.names.length > 3 ? '…' : '') : t('thev_side_empty'); };
      tflip.hidden = !cut;
      if (cut) {
        const k = app.thev.side || 0;
        th += ` <span class="sw-vs">→ ${sideNames(k)}</span>`;
        tflip.title = plainText(t('thev_flip', { to: sideNames(1 - k) }));
      }
      const fin = (x) => x !== undefined && isFinite(x);
      const vth = I.getLang() === 'fr' ? 'E<sub>Th</sub>' : 'V<sub>Th</sub>';
      let kv;
      if (!r) kv = `<dt>—</dt><dd>${app.thev.err ? t(app.thev.err) : '—'}</dd>`;
      else if (r.nonlinear) kv = `<dt>${t('thev_voc')}</dt><dd class="v">${fin(r.voc) ? fmt(r.voc, 'V', 4) : '—'}</dd><dt>${t('thev_isc')}</dt><dd class="i">${fin(r.isc) && Math.abs(r.isc) < 1e3 ? fmt(r.isc, 'A', 4) : '∞'}</dd>`;
      else kv = `<dt>${vth}</dt><dd class="v">${fin(r.vth) ? fmt(r.vth, 'V', 4) : '—'}</dd>` +
        `<dt>R<sub>Th</sub> = R<sub>eq</sub></dt><dd>${r.rth === Infinity ? '∞' : fmt(r.rth, 'Ω', 4)}</dd>` +
        `<dt>I<sub>N</sub></dt><dd class="i">${fin(r.in) ? fmt(r.in, 'A', 4) : (r.in === Infinity ? '∞' : '—')}</dd>`;
      if (ttitle.dataset.h !== th) { ttitle.dataset.h = th; ttitle.innerHTML = th; }
      if (tbody.dataset.h !== kv) { tbody.dataset.h = kv; tbody.innerHTML = kv; }
    };

    // the pinned window of the selection's plot k (same components, same plot), if any
    const pinKey = () => app.selectedComps().map(c => c.id).sort().join(',');
    const pinnedSlot = (k) => app.monitors.findIndex(m => m && m.idx === (k || 0) && m.ids.slice().sort().join(',') === pinKey());
    app.isPinned = (k) => pinnedSlot(k) >= 0;
    app.unpinPlot = function (k) { const s = pinnedSlot(k); if (s >= 0) { app.monitors[s] = null; ui.updateMonitor(); } };
    // the 📌 buttons of the I–V cards show whether their plot is pinned
    function syncPins() {
      document.querySelectorAll('.iv-pin').forEach((b) => {
        const on = app.isPinned(+b.dataset.k);
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.title = plainText(t(on ? 'iv_unpin' : 'iv_pin'));
      });
    }
    app.pinPlot = function (k) {
      const ids = app.selectedComps().map(c => c.id), key = ids.slice().sort().join(','), idx = k || 0;
      // the same plot again: nothing new; otherwise a free window, or the oldest one is reused
      // (so the input and the output curves of a transistor can be watched side by side)
      const ms = app.monitors;
      if (ms.some(m => m && m.idx === idx && m.ids.slice().sort().join(',') === key)) return;
      let slot = ms.findIndex(m => !m);
      if (slot < 0) slot = ms[0].t <= ms[1].t ? 0 : 1;
      ms[slot] = { ids, idx, win: [], t: Date.now() };
      ui.updateMonitor();
    };
    ui.updateMonitor = function () {
      if (quizHidden()) { monWins.forEach(w => { w.mon.hidden = true; }); return; }
      const ms = app.monitors;
      for (let k = 0; k < MAXMON; k++) if (ms[k] && !ms[k].ids.every(id => app.circuit.comps.some(c => c.id === id))) ms[k] = null;
      const was = monWins.map(w => w.mon.hidden).join();
      monWins.forEach((w, k) => updateMonWin(w, app.monitors[k]));
      // (one appeared or went: the windows are arranged again)
      if (was !== monWins.map(w => w.mon.hidden).join()) requestAnimationFrame(() => { ui.clampFloats(); monWins.forEach((w, k) => updateMonWin(w, app.monitors[k])); });
      syncPins();
    };
    function updateMonWin(W, m) {
      const { mon, mtitle, mswap, mreset, mclose, mcv } = W;
      if (!m) { mon.hidden = true; return; }
      // the fixed output curves are traced again around the base current when it has gone far from them, in the
      // active region only (in saturation the base current says nothing about I_C); the axes stay as they are
      const qc = app.circuit.comps.find(c => c.id === m.ids[0]);
      const rq = qc && qc.type === 'bjt' && app.result && app.result.ok ? app.result.el[qc.id] : null;
      if (m.levels && rq && rq.state === 'act' && rq.ib > 0 && (rq.ib < m.levels[0] * 0.5 || rq.ib > m.levels[3] * 1.5)) m.levels = null;
      // traced over the window shown: if Q left it, the window grows and the curves are traced again
      // a varying source: the windows of the whole period, taken again when the circuit changes
      const ww = DCS.iv.waveWins(app, m.ids);
      if (ww && m.wave !== ww) { m.wave = ww; m.win = ww.map(w => Object.assign({}, w)); }
      else if (!ww && m.wave) { m.wave = null; m.win = []; }
      const make = () => { try { return DCS.iv.build(app, m.ids, { levels: m.levels, wins: m.win }); } catch (e) { console.error(e); return null; } };
      let specs = make();
      if (!specs) return;   // no solution right now: keep the last drawing
      specs = Array.isArray(specs) ? specs : [specs];
      // the transistor output curves stay those of the moment the plot was pinned: Q moves among them
      if (!m.levels) { const o = specs.find(s => s.levels); if (o) m.levels = o.levels; }
      let k = Math.min(m.idx, specs.length - 1), spec = specs[k];
      const q = spec.points.find(p => p.label);
      const w = m.win[k] || (m.win[k] = Object.assign({}, spec.win));
      if (q) {
        const dv = w.v1 - w.v0, di = w.i1 - w.i0;
        let grown = false;
        if (q.v < w.v0) { w.v0 = q.v - 0.1 * dv; grown = true; }
        if (q.v > w.v1) { w.v1 = q.v + 0.1 * dv; grown = true; }
        if (q.i < w.i0) { w.i0 = q.i - 0.1 * di; grown = true; }
        if (q.i > w.i1) { w.i1 = q.i + 0.1 * di; grown = true; }
        if (grown) { const again = make(); if (again) { specs = Array.isArray(again) ? again : [again]; spec = specs[k]; } }
      }
      mon.hidden = false;
      mswap.hidden = specs.length < 2;
      mswap.title = t('mon_swap'); mreset.title = t('mon_reset'); mclose.title = t('close');
      const mt = spec.titleHtml || DCS.iv.subHtml(spec.title);
      if (mtitle.dataset.h !== mt) { mtitle.dataset.h = mt; mtitle.innerHTML = mt; }
      spec.win = w;
      DCS.iv.draw(mcv, spec, null);
    }

    translate();
    requestAnimationFrame(syncPalFade);
    ui.syncControls();
    ui.showTab('props', false);
    // the part of the interface of the digital sheets (dui.js)
    if (DCS.digiUI) ui.digi = DCS.digiUI(app, ui, { button, issuesInto });
    if (DCS.powerUI) ui.pw = DCS.powerUI(app, ui, { button, issuesInto, plainText });
    // the elements whose reference marks (+ − and the arrow) are drawn on an electrotechnics sheet: those whose
    // voltage or current is plotted (the sign of the curve and the angle of the phasor depend on them)
    ui.phRefs = () => (app.power() && ui.sweep ? ui.sweep.refIds() : null);
    return ui;
  }

  UI.PALETTE = PALETTE;
  DCS.UI = UI;
})(window);
