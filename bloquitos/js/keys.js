// The keyboard of the diagram: the space bar shows it whole, a letter puts a block down under the pointer, « ? » lists
// them all (asked by Franco, 29/12/2026). Only while one works on the diagram: over the plots or the panel, or in a
// field, the keys keep their usual meaning. R and Shift + F (turn, flip), Delete, Ctrl + C… are in js/editor.js.
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const keys = {};
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const t = (...a) => BQ.t(...a);

  // one letter for the blocks used most, the same in the three languages; « / » finds all the others by name.
  // Never R (it turns the block that has just been put down) nor F (full screen, js/app.js).
  const BLOCKS = keys.BLOCKS = [
    ['i', 'integ', {}], ['g', 'gain', {}], ['s', 'sum', {}], ['p', 'prod', {}], ['c', 'src', { kind: 'constante' }], ['e', 'src', { kind: 'echelon' }],
    ['u', 'fn', {}], ['b', 'ifelse', {}], ['d', 'deriv', {}], ['l', 'sat', {}], ['t', 'tf', {}], ['q', 'ss', {}], ['n', null],
  ];
  /** The letter of a cell of the palette ({ type, preset } or { note }), or ''. */
  keys.of = (it) => { const e = BLOCKS.find(([, ty, p]) => (it.note ? ty === null : ty === it.type && (ty !== 'src' || p.kind === it.preset.kind))); return e ? e[0].toUpperCase() : ''; };

  /** What the name that pops up over the palette adds: « (atajo: I) ». */
  keys.tip = (it) => { const k = keys.of(it); return k ? ' (' + t('k_tip', k) + ')' : ''; };

  // where one works: what the mouse is over, else (it is over the palette or the bar, or there is none) the last press
  const OTHER = '#panel, #plots, #dock', DIAG = '#cv';
  const area = (el) => (!el || !el.closest ? null : el.closest(OTHER) ? 'other' : el.closest(DIAG) ? 'diag' : null);
  let over = null, last = 'diag', tabbing = false;
  keys.onDiagram = () => (over || last) === 'diag';

  /** A key pressed out of the text fields. True when it was for here. */
  keys.press = (e, mod, k) => {
    const A = BQ.app;
    if (mod || e.altKey) return false;
    if (e.key === '?') { keys.help(); return true; }
    if (!keys.onDiagram() || e.shiftKey) return false;
    const act = document.activeElement;
    if (e.key === ' ') {
      if (tabbing && act && act !== document.body) return false;        // (a button reached with Tab: the space bar presses it)
      if (act && act.blur) act.blur();                                  // (else the button clicked last would be pressed again)
      if (!e.repeat) BQ.editor.hand(true);                             // (held: the view follows the pointer; let go at once: the whole diagram)
      return true;
    }
    const b = BLOCKS.find((q) => q[0] === k);
    if (!b) return false;
    if (e.repeat) return true;                                          // (the key held down: one block, not twenty)
    const { p } = A.pointerSpot();
    BQ.search.put(b[1] ? { type: b[1], preset: b[2] } : { note: true }, p);
    return true;
  };

  // ---------------------------------------------------------------------------------------------------
  // The help
  // ---------------------------------------------------------------------------------------------------
  keys.help = () => {
    const kb = (s) => s.split(' ').map((x) => (x === '+' || x === '/.' || x === ',' ? `<i>${x === '/.' ? '/' : x}</i>` : `<kbd>${esc(x)}</kbd>`)).join('');
    const ctrl = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl', del = t('key_del');
    const blk = BLOCKS.map(([k, ty, p]) => `<li>${kb(k.toUpperCase())}<span class="kic">${BQ.search.icon(ty ? { type: ty, preset: p } : { note: true }, 40, 24)}</span><span>${esc(ty ? t(BQ.blocks.labelKey(ty, p)) : BQ.search.label(BQ.search.entries().find((q) => q.note), BQ.lang))}</span></li>`).join('');
    const rows = [[t('key_space'), 'k_fit'], [t('key_space'), 'k_hand'], ['/', 'k_find'], ['R', 'k_rot'], [t('key_shift') + ' + F', 'k_flip'], [del, 'k_del'], ['← ↑ ↓ →', 'k_move'], [ctrl + ' + D', 'k_dup'], [ctrl + ' + C , ' + ctrl + ' + V', 'k_copy'], [ctrl + ' + ' + t('key_shift') + ' + X', 'k_off'], [ctrl + ' + A', 'k_all'], [ctrl + ' + G', 'k_group'], [ctrl + ' + ' + t('key_shift') + ' + G', 'k_expand'], [ctrl + ' + Z , ' + ctrl + ' + Y', 'k_undo'], [t('key_esc'), 'k_esc'], ['F', 'k_full'], ['?', 'k_help']];
    BQ.app.modal(`<div class="mhead"><h2>${esc(t('m_keys'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('tab_close'))}">${BQ.X}</button></div>
      <p class="muted">${esc(t('k_note'))}</p>
      <h3>${esc(t('k_blocks'))}</h3><ul class="keys kblk">${blk}</ul>
      <h3>${esc(t('k_diag'))}</h3><ul class="keys">${rows.map(([k, d]) => `<li><span class="kk">${kb(k)}</span><span>${esc(t(d))}</span></li>`).join('')}</ul>`, 'keysm');
  };

  keys.init = () => {
    document.addEventListener('keyup', (e) => { if (e.key === ' ' && BQ.editor.hand(false)) BQ.editor.fit(); }, true);
    document.addEventListener('pointermove', (e) => { over = e.pointerType === 'mouse' ? area(e.target) : null; }, { passive: true, capture: true });
    document.addEventListener('pointerdown', (e) => { tabbing = false; const a = area(e.target); if (a) last = a; if (e.pointerType !== 'mouse') over = null; }, true);
    document.addEventListener('mouseleave', () => { over = null; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Tab') tabbing = true; }, true);
  };
  BQ.keys = keys;
})(typeof window !== 'undefined' ? window : globalThis);
