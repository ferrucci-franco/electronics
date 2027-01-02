/* The ☰ menu of the header and the menu of a circuit tab.
 *
 * One button for everything that is not done all the time: learning (examples, quiz, guide, shortcuts), the file,
 * what is sent out (report, sharing, exports), the look and the settings. The same menu as in Bloquitos (asked by
 * Franco, 30/12/2026: « el menú es más lindo en Bloquitos », with the quiz, the help and the settings in it): a list
 * whose lines have an icon coloured by family and, for what is on or off, a switch; on a phone held upright a sheet
 * that comes up from the bottom, under the thumb, with large tiles, the language and the theme in its head.
 *
 * On a tab: right click, or half a second with the finger (an iPhone sends no « contextmenu »). */
(function (root) {
  'use strict';
  const DCS = root.DCS = root.DCS || {};
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // The icon of every line: what the command is about, drawn (24 × 24, strokes)
  const DOC = '<path d="M13.5 3.5H7a1.5 1.5 0 0 0-1.5 1.5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z"/>';
  const PEN = '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/>';
  const BROOM = '<path d="M14.500 9.500 20 4"/><path d="M10 8.500 15.500 14c-.6 3.200-2.700 5.400-6.500 6.500L3.500 15C4.600 11.200 6.800 9.100 10 8.500z"/><path d="M6.500 18l2-2.500M8.300 11.500l4.200 4.200"/>';
  const ICON = {
    examples: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    quiz: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/><path d="M22 9v6"/>',
    tour: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    keys: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14.5h8"/>',
    eqtool: '<rect x="5" y="3" width="14" height="18" rx="1.500"/><path d="M8.500 7h7M8.500 12h7M8.500 15.500h7"/>',
    new: DOC + '<path d="M13.5 3.5v5h5M12 12v5M9.5 14.5h5"/>',
    clear: BROOM,
    open: '<path d="M3.5 18V6.5A1.5 1.5 0 0 1 5 5h4l2 2.5h7A1.5 1.5 0 0 1 19.5 9v1.5"/><path d="M3.5 18l2.3-6.5a1.5 1.5 0 0 1 1.4-1h12.3a1 1 0 0 1 .95 1.3L18.5 18a1.5 1.5 0 0 1-1.4 1H4.5a1 1 0 0 1-1-1z"/>',
    save: '<path d="M12 4v10.5M7.5 10.5l4.5 4.5 4.5-4.5M4.5 17v1.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V17"/>',
    rename: PEN,
    report: DOC + '<path d="M13.5 3.5v5h5M8.5 17l2.3-3.6 2.2 2 2.6-4"/>',
    qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.2"/><path d="M6.5 6.5h1v1h-1zM16.5 6.5h1v1h-1zM6.5 16.5h1v1h-1zM14 14h2.5v2.5M20 14v2M14 20h2.5M19.5 19.5h.5v.5"/>',
    scan: '<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M3 12h18"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    png: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l4.5-4.5 3.5 3.5 2.5-2.5L20 19"/>',
    csv: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.8"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
    'sym:us': '<path d="M2 12h3l1.500-4 3 8 3-8 3 8 1.500-4h5"/>',
    'sym:iec': '<path d="M2 12h4M18 12h4"/><rect x="6" y="8.5" width="12" height="7" rx=".5"/>',
    'tg:showNames': '<path d="M4 12.3V5.5A1.5 1.5 0 0 1 5.5 4h6.8l8 8a1.5 1.5 0 0 1 0 2.1l-6.2 6.2a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8.5" cy="8.5" r="1.3"/>',
    'tg:showValues': '<path d="M4 9.5h7M4 14.5h7"/><path d="M15.5 9l2.5-1.5v9M15.5 16.5h5"/>',
    'tg:grid': '<path d="M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01" stroke-width="2.6"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    tab_rename: PEN,
    tab_dup: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
    tab_clear: BROOM,
    tab_close: '<path d="M6 6l12 12M18 6L6 18"/>',
    tab_others: '<rect x="3.5" y="6" width="7" height="12" rx="1.5"/><path d="M14 9l6 6M20 9l-6 6"/>',
    tab_all: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>'
  };
  // the colour of a family (a: learning, b: the file, c: what is sent out, d: the look and the settings, e: what is shown, f: closing)
  const HUE = { examples: 'a', quiz: 'a', tour: 'a', keys: 'a', report: 'c', qr: 'c', scan: 'c', link: 'c', png: 'c', csv: 'c', 'sym:us': 'd', 'sym:iec': 'd', settings: 'd',
    'tg:showNames': 'e', 'tg:showValues': 'e', 'tg:grid': 'e', tab_clear: 'f', tab_close: 'f', tab_others: 'f', tab_all: 'f', clear: 'f' };
  // (« Open in unditas » carries the logo of unditas)
  const ico = (k) => (k === 'unditas' ? '<img class="mi milogo" src="unditas.svg" alt="" aria-hidden="true">' : `<svg class="mi mi-${HUE[k] || 'b'}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k] || ''}</svg>`);

  /** `act`: { examples(), quiz(), … }, one function for each command; `ui`: the user interface (js/ui.js). */
  DCS.menu = function (app, ui, act) {
    const el = $('mainMenu'), back = $('menuBack'), btn = $('menuBtn'), t = app.tp;
    const SHEET = root.matchMedia('(max-width:899px) and (orientation:portrait), (max-width:560px)');   // (the same condition as in css/style.css)
    const menu = {};
    menu.isSheet = () => SHEET.matches;
    menu.isOpen = () => !el.hidden && !el.classList.contains('tabm');

    const item = (a, label, on) => `<button type="button" class="mit${on ? ' on' : ''}" data-act="${a}">${ico(a)}<span class="ml">${esc(label)}</span></button>`;
    const tick = (k, label) => { const on = app.settings[k] !== false && !!app.settings[k]; return `<button type="button" class="mit${on ? ' tgon' : ''}" data-act="tg:${k}" role="menuitemcheckbox" aria-checked="${on}">${ico('tg:' + k)}<span class="ml">${esc(label)}</span><span class="msw" aria-hidden="true"></span></button>`; };
    const langs = () => ['en', 'fr', 'es'].map((l) => `<button type="button" data-lang="${l}" class="${DCS.i18n.getLang() === l ? 'on' : ''}">${l.toUpperCase()}</button>`).join('');
    const canFs = () => !$('fsBtn').hidden && getComputedStyle($('fsBtn')).display !== 'none' || (ui.fullscreen && document.fullscreenEnabled);
    const syms = () => [['us', t('sym_us')], ['iec', t('sym_iec')]].map(([k, l]) => item('sym:' + k, l, app.settings.style === k).replace('<button ', `<button role="menuitemradio" aria-checked="${app.settings.style === k}" `)).join('');
    const ticks = () => tick('showNames', t('m_names')) + tick('showValues', t('m_values')) + tick('grid', t('m_grid'));
    const NBSP = '\u00a0';
    // (what an entry needs to exist: the report and the file of unditas have their own scripts)
    const has = (k) => !!act[k];
    const lines = () => {
      const sep = '<hr>', L = (ks) => ks.filter(has).map((k) => item(k, t(LABEL[k]) + (k === 'unditas' ? NBSP + '↗' : ''))).join('');
      return L(['examples', 'quiz', 'tour', 'keys']) + sep + L(['eqtool']) + sep + L(['new', 'open', 'save', 'rename', 'clear']) + sep + L(['report', 'qr', 'scan', 'link', 'png', 'csv', 'unditas']) + sep
        + `<div class="mh">${esc(t('m_sym'))}</div><div class="mpair" role="group">${syms()}</div>` + ticks() + sep + L(['settings'])
        + `<div class="mrow onlynarrow">${langs()}<button type="button" data-act="theme" aria-label="${esc(t('theme'))}">🌗</button>${document.fullscreenEnabled ? `<button type="button" data-act="full" aria-label="${esc(t('fullscreen'))}">⛶</button>` : ''}</div>`;
    };
    const LABEL = { examples: 'examples', quiz: 'quiz', tour: 'm_tour', keys: 'm_keys', eqtool: 'eqtool', new: 'm_new', open: 'm_open', save: 'm_save', clear: 'clear', rename: 'm_rename', report: 'm_report', qr: 'm_qr', scan: 'm_scan', link: 'm_link', png: 'm_png', csv: 'm_csv', unditas: 'm_unditas', settings: 'settings' };
    // (the list of the keys is not among the tiles either: a phone has no keyboard, and « ? » opens it on one that has)
    // (« New circuit » is not among the tiles: the + beside the tabs, always in view, does it; nor « Clear », in the menu of the tab)
    const sheet = () => {
      const tile = (h) => h.replace(/class="mit/g, 'class="mit mtile');
      return `<span class="msgrab" aria-hidden="true"></span>
      <div class="mshead"><div class="mslangs">${langs()}</div><button type="button" class="msth" data-act="theme" aria-label="${esc(t('theme'))}">🌗</button>${document.fullscreenEnabled ? `<button type="button" class="msth" data-act="full" aria-label="${esc(t('fullscreen'))}">⛶</button>` : ''}<button type="button" class="msx" data-act="closemenu" aria-label="${esc(t('close'))}">${DCS.X}</button></div>
      <div class="msbody">
        <div class="mtiles">${['examples', 'quiz', 'tour', 'eqtool', 'open', 'save', 'rename', 'report', 'qr', 'scan', 'link', 'png', 'csv', 'unditas', 'settings'].filter(has).map((k) => tile(item(k, t(k === 'eqtool' ? 'eqtool_s' : LABEL[k]) + (k === 'unditas' ? NBSP + '↗' : '')))).join('')}</div>
        <div class="mh">${esc(t('m_sym'))}</div>
        <div class="mtiles two" role="group" aria-label="${esc(t('m_sym'))}">${tile(syms())}</div>
        <div class="mgroup">${ticks()}</div>
      </div>`;
    };
    function fill() { el.innerHTML = menu.isSheet() ? sheet() : lines(); }
    // what only changes a setting leaves the menu open, its marks brought up to date: the effect is seen behind it
    menu.refresh = () => { if (!menu.isOpen()) return; const b = el.querySelector('.msbody'), top = b ? b.scrollTop : el.scrollTop; fill(); const c = el.querySelector('.msbody'); (c || el).scrollTop = top; };
    menu.close = () => {
      if (el.hidden) return;
      el.hidden = true; el.classList.remove('msheet', 'tabm'); el.style.transform = '';
      btn.classList.remove('on'); btn.setAttribute('aria-expanded', 'false');
    };
    const beside = () => getComputedStyle(document.querySelector('.app-header')).flexDirection === 'column';   // (a phone held sideways: the header is a column on the right)
    menu.open = () => {
      const sh = menu.isSheet();
      el.classList.remove('tabm'); el.classList.toggle('msheet', sh);
      el.style.transform = '';
      fill();
      el.hidden = false; el.scrollTop = 0;
      btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true');
      el.setAttribute('role', sh ? 'dialog' : 'menu'); el.setAttribute('aria-label', t('menu'));
      if (sh) { el.style.top = el.style.left = ''; return; }
      const r = btn.getBoundingClientRect(), side = beside();
      el.style.top = Math.max(8, Math.min(side ? r.top : r.bottom + 6, root.innerHeight - el.offsetHeight - 8)) + 'px';
      el.style.left = Math.max(8, Math.min((side ? r.left - 6 : r.right) - el.offsetWidth, root.innerWidth - el.offsetWidth - 8)) + 'px';
    };
    btn.addEventListener('click', () => { document.documentElement.classList.remove('menu-hint'); if (menu.isOpen()) menu.close(); else { menu.close(); menu.open(); } });

    /* ---------- the menu of a tab ---------- */
    menu.tab = (k, x, y) => {
      const n = app.tabs.length;
      menu.close();
      const it = (a, label, off) => `<button type="button" class="mit" data-tabact="${a}:${k}"${off ? ' disabled' : ''}>${ico('tab_' + a)}<span class="ml">${esc(label)}</span></button>`;
      el.classList.add('tabm');
      el.innerHTML = it('rename', t('tab_m_rename')) + it('dup', t('tab_m_dup')) + '<hr>' + it('clear', t('clear'), app.tabEmpty(k)) + it('close', t('tab_m_close')) + it('others', t('tab_m_others'), n < 2) + it('all', t('tab_m_all'));
      el.setAttribute('role', 'menu'); el.setAttribute('aria-label', app.tabs[k].name);
      el.hidden = false; el.scrollTop = 0;
      el.style.top = Math.max(8, Math.min(y + 2, root.innerHeight - el.offsetHeight - 8)) + 'px';
      el.style.left = Math.max(8, Math.min(x, root.innerWidth - el.offsetWidth - 8)) + 'px';
    };
    const tabAct = { rename: (k) => ui.renameTab(k), dup: (k) => app.dupTab(k), clear: (k) => app.emptyTab(k), close: (k) => app.closeTab(k), others: (k) => app.closeTabs(k), all: () => app.closeTabs(null) };

    el.addEventListener('click', (e) => {
      const lb = e.target.closest('[data-lang]');
      if (lb) { ui.setLang(lb.dataset.lang); return; }                     // (the menu is written again by the translation)
      const tb = e.target.closest('[data-tabact]');
      if (tb) { const [a, k] = tb.dataset.tabact.split(':'); menu.close(); tabAct[a](+k); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const a = b.dataset.act;
      if (a === 'closemenu') { menu.close(); return; }
      if (a === 'theme') { ui.toggleTheme(); return; }
      if (a === 'full') { menu.close(); $('fsBtn').click(); return; }
      if (a.startsWith('tg:')) { const k = a.slice(3); app.settings[k] = !app.settings[k]; ui.settingChanged(); menu.refresh(); return; }
      if (a.startsWith('sym:')) { app.settings.style = a.slice(4); ui.settingChanged(); menu.refresh(); return; }
      menu.close();
      if (act[a]) act[a]();
    });
    // a press beside it closes it; beside the sheet that is the dimmed page, which takes the whole tap (closed at the
    // press, the menu would let the end of the tap through to the circuit under it)
    document.addEventListener('pointerdown', (e) => { if (!el.hidden && !el.contains(e.target) && !btn.contains(e.target) && e.target !== back) menu.close(); }, true);
    back.addEventListener('click', () => menu.close());
    SHEET.addEventListener('change', () => menu.close());                 // (the phone turned: the other menu is the right one)
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) { e.stopPropagation(); menu.close(); } }, true);
    // the sheet is also sent away as it came: pulled down by its head
    { let drag = null;
      const end = (e) => { if (!drag) return; const dy = e.type === 'pointerup' ? e.clientY - drag.y : 0; drag = null; el.style.transition = ''; if (dy > 70) menu.close(); el.style.transform = ''; };
      el.addEventListener('pointerdown', (e) => { if (el.classList.contains('msheet') && e.target.closest('.msgrab, .mshead') && !e.target.closest('button')) { drag = { y: e.clientY }; el.style.transition = 'none'; try { el.setPointerCapture(e.pointerId); } catch (err) { /* no capture */ } } });
      el.addEventListener('pointermove', (e) => { if (drag) el.style.transform = `translateY(${Math.max(0, e.clientY - drag.y)}px)`; });
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); }

    /* ---------- a tab held with the finger, or right-clicked ---------- */
    // The click that may follow when the finger is lifted is not one: it would close the menu, or change of circuit.
    // (the same on the lines of the list of all the tabs, where the header is too narrow for them)
    const TAB = '#tabbar [data-ctab], #tabMenu [data-ctab]';
    let holdT = 0, hold0 = null, held = false;
    const openAt = (ct, x, y) => { const k = +ct.dataset.ctab; $('tabMenu').hidden = true; menu.tab(k, x, y); };
    document.addEventListener('pointerdown', (e) => {
      clearTimeout(holdT); held = false; hold0 = null;
      const ct = e.pointerType !== 'mouse' && e.isPrimary && e.target.closest && e.target.closest(TAB);
      if (!ct) return;
      hold0 = { x: e.clientX, y: e.clientY };
      holdT = setTimeout(() => { if (!ct.isConnected) return; const q = ct.getBoundingClientRect(); held = true; openAt(ct, Math.max(q.left, 8), q.bottom + 2); }, 500);
    }, true);
    document.addEventListener('pointermove', (e) => { if (hold0 && Math.hypot(e.clientX - hold0.x, e.clientY - hold0.y) > 9) { clearTimeout(holdT); hold0 = null; } }, { passive: true, capture: true });
    for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { clearTimeout(holdT); hold0 = null; }, true);
    // (scrolled sideways, the strip takes the pointer: « pointercancel » comes, and the menu does not open)
    document.addEventListener('click', (e) => { if (held) { held = false; if (!el.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } } }, true);
    document.addEventListener('contextmenu', (e) => {
      const ct = e.target.closest && e.target.closest(TAB);
      if (!ct) return;
      e.preventDefault(); clearTimeout(holdT);
      if (!held) openAt(ct, e.clientX, e.clientY);
    }, true);
    return menu;
  };
})(window);
