/* « ? »: the list of the keyboard shortcuts (also in the ☰ menu), and the space bar.
 * The keys themselves are in js/editor.js (Editor.prototype.key) and js/search.js (« / »): a key added there is
 * added here. The letters that take a component come from DCS.Editor.SHORTCUTS, one list for both. */
(function (root) {
  'use strict';
  const DCS = root.DCS, keys = {};
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // « Ctrl + C , Ctrl + V »: the keys in boxes, the signs between them not; words in (…) as they are
  const kb = (s) => s.split(' ').map((x) => (/^(\+|,|…)$/.test(x) ? `<i>${x}</i>` : /^\(.*\)$/.test(x) ? `<i>${esc(x.slice(1, -1).replace(/_/g, ' '))}</i>` : `<kbd>${esc(x)}</kbd>`)).join('');
  keys.help = () => {
    const app = DCS.app, t = app.tp, ctrl = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl';
    const S = DCS.Editor.SHORTCUTS, C = DCS.comp, kind = app.kind();
    const icons = [];
    const comps = Object.keys(S).map((k) => { icons.push(S[k]); return `<li>${kb(k.toUpperCase())}<canvas class="kic"></canvas><span>${esc(t('c_' + ({ bjt: 'npn', mosfet: 'nmos' }[S[k]] || S[k])))}${S[k] === 'bjt' || S[k] === 'mosfet' ? ' &nbsp;' + kb(k.toUpperCase() + ' ' + k.toUpperCase()) + ` ${S[k] === 'bjt' ? 'PNP' : 'PMOS'}` : ''}</span></li>`; }).join('');
    const row = ([k, d]) => `<li><span class="kk">${kb(k)}</span><span>${esc(t(d))}</span></li>`;
    const work = [['/', 'k_find'], ['W', 'k_wire'], ['R', 'k_rot'], ['F', 'k_flip'], [t('key_del'), 'k_del'], ['← ↑ ↓ →', 'k_move'], ['Enter', 'k_edit'], ...(kind === 'analog' ? [['[ ]', 'k_pot']] : []),
      [ctrl + ' + D', 'k_dup'], [`${ctrl} + C , X , V`, 'k_copy'], [ctrl + ' + A', 'k_all'], [`${ctrl} + Z , Y`, 'k_undo'], [t('key_esc'), 'k_esc']];
    const view = [[t('key_space'), 'k_fit'], [`${t('key_space')} + (${t('key_drag')})`, 'k_pan'], ['+ −'.replace('+', '\uFF0B'), 'k_zoom'], ['?', 'k_help']];
    const box = document.createElement('div');
    box.className = 'keysbox';
    box.innerHTML = `<p class="muted">${esc(t('k_note'))}</p>`
      + `<h4>${esc(t('k_view'))}</h4><ul class="keys">${view.map(row).join('')}</ul>`
      + `<h4>${esc(t('k_work'))}</h4><ul class="keys">${work.map(row).join('')}</ul>`
      + (app.digital() ? '' : `<h4>${esc(t('k_take'))}</h4><ul class="keys kcomp">${comps}</ul>`);
    app.ui.openModal(esc(t('m_keys')), box);
    const col = DCS.render.colors().fg;
    box.querySelectorAll('canvas.kic').forEach((cv, i) => DCS.render.drawIcon(cv, icons[i], C.defaults(icons[i]), app.settings.style, col));
  };
  DCS.keys = keys;
})(window);
