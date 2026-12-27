/* Digital sheet: its part of the interface. The palette of logic blocks, the panel (properties of a block, the
 * table of a ROM, the truth table), the chips over the circuit (base of the numbers, chronogram, step) and the
 * chronogram window. Built by ui.js: ui.digi = DCS.digiUI(app, ui, helpers). */
(function (root) {
  'use strict';
  const DCS = root.DCS, C = DCS.comp, D = DCS.digital, L = DCS.logic, U = DCS.units;

  const PALETTE = [
    { type: 'din', key: 'din' }, { type: 'din', key: 'dnum', props: { bits: 4 } }, { type: 'dbtn', key: 'dbtn' }, { type: 'dclk', key: 'dclk' },
    { type: 'dconst', key: 'dconst' }, { type: 'dout', key: 'dout' }, { type: 'dout', key: 'ddisp', props: { bits: 4 } },
    { type: 'dnot', key: 'dnot' }, { type: 'dand', key: 'dand' }, { type: 'dor', key: 'dor' }, { type: 'dnand', key: 'dnand' }, { type: 'dnor', key: 'dnor' }, { type: 'dxor', key: 'dxor' },
    { type: 'dsplit', key: 'dsplit' }, { type: 'dmux', key: 'dmux' }, { type: 'dadd', key: 'dadd' }, { type: 'dneg', key: 'dneg' },
    { type: 'dlatch', key: 'dlatch' }, { type: 'dff', key: 'dff' }, { type: 'dreg', key: 'dreg' }, { type: 'dcnt', key: 'dcnt' }, { type: 'drom', key: 'drom' }
  ].map(p => Object.assign(p, { dig: true }));
  const RADIX = ['hex', 'dec', 'sdec', 'bin'];

  function digiUI(app, ui, H) {
    const t = app.t, tp = app.tp;
    const $ = (id) => document.getElementById(id);
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const digi = {};
    const radix = () => app.circuit.radix || 'hex';
    const model = () => app.dig.model;
    const val = (v, w) => D.fmt(v, w, radix());
    // every way of writing a value: 0x3F · 63 · −1 · 0011 1111
    const allForms = (v, w) => (w <= 1 ? String(v & 1) : [D.fmt(v, w, 'hex'), D.fmt(v, w, 'dec')].concat(v & (1 << (w - 1)) ? [D.fmt(v, w, 'sdec')] : [], [D.fmt(v, w, 'bin')]).join(' · '));
    const bitsText = (w) => tp(w === 1 ? 'd_bit1' : 'd_bitsn', { n: w });
    const running = () => app.digRuns();

    /* ---------- the chips over the circuit ---------- */
    const rdx = $('digRadix'), chr = $('digChrono'), stp = $('simStep');
    rdx.addEventListener('click', () => { const k = RADIX.indexOf(radix()); const r = RADIX[(k + 1) % RADIX.length]; app.digSet('radix', r === 'hex' ? null : r); });
    chr.addEventListener('click', () => { app.digSet('chrono', app.circuit.chrono ? null : 1); requestAnimationFrame(() => ui.clampFloats()); });
    stp.addEventListener('click', () => app.digStep());
    let timeText = '';
    function setTitle(b, s) { if (b.title !== s) { b.title = s; b.setAttribute('aria-label', s); } }
    digi.syncBar = function () {
      const d = app.dig, m = d.model, clk = !!m && L.clocks(m).length > 0, chrono = !!app.circuit.chrono;
      const mem = !!m && m.comps.some(q => D.MEMORY[q.type]);
      const b = $('waveBtn');
      if (b.hidden === clk) b.hidden = !clk;
      b.classList.toggle('paused', d.paused);
      setTitle(b, tp(d.paused ? 'wave_play' : 'wave_pause'));
      const bar = $('simbar'), any = clk || chrono || mem;
      if (bar.hidden === any) bar.hidden = !any;
      const rs = $('simReset'), sp = $('simSpeed'), tm = $('simTime'), timed = clk || chrono;
      rs.hidden = false; stp.hidden = !timed; sp.hidden = !clk; tm.hidden = !timed;
      setTitle(rs, tp('d_reset')); setTitle(stp, tp(clk ? 'd_step' : 'd_step_noclk'));
      const v = app.sim.speed(), st = '×' + (v === 0.25 ? '¼' : v === 0.5 ? '½' : v);
      if (sp.textContent !== st) sp.textContent = st;
      setTitle(sp, tp('d_speed'));
      const txt = 't = ' + U.format(d.t, 's', { digits: 3 });
      if (txt !== timeText) { timeText = txt; tm.textContent = txt; }
      const rt = tp('d_radix_' + radix());
      if (rdx.textContent !== rt) rdx.textContent = rt;
      setTitle(rdx, tp('d_radix_tip'));
      chr.classList.toggle('on', chrono);
      setTitle(chr, tp('d_chrono_tip'));
    };

    /* ---------- hover tip ---------- */
    digi.tip = function (h) {
      const m = model();
      if (!m) return '';
      const netHtml = (n) => (!n ? '' : (n.name ? `<b>${esc(n.name)}</b> = ` : '') + (n.drv ? `<b>${esc(val(n.val, n.w))}</b>` + (n.w > 1 ? ` · ${esc(allForms(n.val, n.w))} · ${bitsText(n.w)}` : '') : esc(tp('d_undriven'))));
      if (h.kind === 'wire' || h.kind === 'wend') return netHtml(m.netOf(app.net.wireNode.get(h.wire.id)));
      if (h.kind === 'node') return netHtml(m.netOf(h.node));
      if (h.kind === 'term') {
        const q = m.comps.find(x => x.c === h.comp), p = q && q.pins[h.idx];
        return p ? `${esc(h.comp.name || '')}${p.n ? '.' + esc(p.n) : ''} : ` + netHtml(p.net) : '';
      }
      if (h.kind === 'comp') return `<b>${esc(h.comp.name || tp('c_' + h.comp.type))}</b> · ${esc(tp('c_' + h.comp.type))}`;
      return '';
    };

    /* ---------- the Element tab ---------- */
    function field(card, label, input, unit) {
      const r = el('div', 'field');
      r.appendChild(el('label', null, label));
      if (unit) { const w = el('div', 'unit-in'); w.appendChild(input); w.appendChild(el('span', null, unit)); r.appendChild(w); }
      else r.appendChild(input);
      card.appendChild(r);
      return r;
    }
    function textInput(key, value, mode) {
      const i = el('input');
      i.type = 'text'; i.value = value; i.dataset.prop = key; i.autocomplete = 'off'; i.spellcheck = false;
      if (mode) i.setAttribute('inputmode', mode);
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') i.blur(); });
      return i;
    }
    const liveNote = () => {
      const card = el('div', 'card live-note');
      card.appendChild(el('div', 'hint', t('res_live')));
      const row = el('div', 'btnrow');
      row.appendChild(H.button(t('res_pause_btn'), () => { if (!app.dig.paused) app.toggleWave(); }, 'primary'));
      card.appendChild(row);
      return card;
    };
    let romRadix = 'hex';

    digi.props = function () {
      const pane = $('pane-props');
      pane.innerHTML = '';
      const cs = app.selectedComps(), ws = app.circuit.wires.filter(w => app.sel.has(w.id));
      if (app.sel.size === 0) {
        pane.appendChild(el('div', 'card', `<div class="hint">${t('d_quick_help')}</div>`));
        H.issuesInto(pane);
        return;
      }
      if (app.sel.size > 1) {
        const card = el('div', 'card', `<h3>${t('sel_count', { n: app.sel.size })}</h3>`);
        const row = el('div', 'btnrow');
        row.appendChild(H.button(t('rotate'), () => app.rotateSel()));
        row.appendChild(H.button(t('duplicate'), () => app.duplicateSel()));
        row.appendChild(H.button(t('del'), () => app.deleteSel(), 'warn'));
        card.appendChild(row);
        pane.appendChild(card);
        return;
      }
      if (ws.length) return wireCard(pane, ws[0]);
      const c = cs[0];
      if (!c || !D.is(c.type)) return;
      const T = C.TYPES[c.type];
      const card = el('div', 'card', `<h3>${esc(tp('cs_' + c.type))}</h3>`);
      card.appendChild(el('div', 'hint', esc(tp('c_' + c.type))));
      const nm = textInput('name', c.name || '');
      nm.addEventListener('change', () => { const v = nm.value.trim().slice(0, 16); if (v && v !== c.name) { app.checkpoint(); app.renameComp(c, v); app.commit(); } else nm.value = c.name; });
      field(card, t('p_name'), nm);
      for (const d of T.props) {
        if (d.type === 'rom') continue;
        if (d.type === 'select') {
          const s = el('select');
          s.dataset.prop = d.key;
          d.options.forEach((o, k) => { const opt = el('option', null, esc(o)); opt.value = d.vals[k]; if (+c.props[d.key] === d.vals[k]) opt.selected = true; s.appendChild(opt); });
          s.addEventListener('change', () => { app.checkpoint(); c.props[d.key] = +s.value; app.commit(); });
          field(card, t('p_d_' + d.key), s);
        } else if (d.type === 'text') {
          const i = textInput(d.key, c.props[d.key]);
          i.addEventListener('change', () => {
            const v = i.value.trim();
            if (!/^\s*\d+\s*([:\-.]+\s*\d+)?\s*([,;]\s*\d+\s*([:\-.]+\s*\d+)?\s*)*$/.test(v)) { i.classList.add('bad'); return; }
            app.checkpoint(); c.props[d.key] = D.ranges({ props: { ranges: v } }).map(D.rangeText).join(', '); app.commit();
          });
          field(card, t('p_d_' + d.key), i);
          card.appendChild(el('div', 'hint', t('d_ranges_help')));
        } else if (d.dval) {
          // the value of an input or of a constant: typed in any base (12, 0xC, 0b1100), or bit by bit
          const w = D.bitsOf(c), v = (+c.props.val || 0) & D.mask(w);
          const set = (n) => { if (c.type === 'dconst') app.checkpoint(); c.props.val = n; if (c.type === 'dconst') app.commit(); else app.digTouch(false); };
          const i = textInput('val', val(v, w));
          i.addEventListener('change', () => { const n = D.parse(i.value, w); if (n == null) { i.classList.add('bad'); return; } set(n); });
          field(card, t('p_d_val'), i);
          if (w > 1 && w <= 8) {
            const row = el('div', 'bitrow');
            for (let k = w - 1; k >= 0; k--) {
              const b = el('button', 'bit' + ((v >> k) & 1 ? ' on' : ''), String((v >> k) & 1));
              b.type = 'button'; b.title = tp('d_bit_k', { k });
              b.addEventListener('click', () => set(v ^ (1 << k)));
              row.appendChild(b);
            }
            card.appendChild(row);
          }
        } else {
          const i = textInput(d.key, d.unit ? U.format(c.props[d.key], '', { digits: 6, trim: true }).trim() : String(c.props[d.key]), d.int ? 'numeric' : 'text');
          i.addEventListener('change', () => {
            let v = d.int ? parseInt(i.value, 10) : U.parse(i.value);
            if (!isFinite(v) || v < d.min || v > d.max) { i.classList.add('bad'); return; }
            if (v !== c.props[d.key]) { app.checkpoint(); c.props[d.key] = v; if (d.key === 'bits' && 'val' in c.props) c.props.val = (+c.props.val || 0) & D.mask(v); app.commit(); }
          });
          field(card, t('p_d_' + d.key), i, d.unit || null);
        }
      }
      const row = el('div', 'btnrow');
      row.appendChild(H.button(t('rotate'), () => app.rotateSel()));
      row.appendChild(H.button(t('del'), () => app.deleteSel(), 'warn'));
      card.appendChild(row);
      pane.appendChild(card);
      H.issuesInto(pane, c.id);
      if (c.type === 'drom') romCard(pane, c);
      // what there is on every pin (on pause: while the clock runs the numbers would change under the eyes)
      const q = model() && model().comps.find(x => x.c === c);
      if (q && q.pins.length && !(c.type === 'din' || c.type === 'dconst' || c.type === 'dbtn')) {
        if (running()) pane.appendChild(liveNote());
        else {
          const pc = el('div', 'card', `<h3>${t('d_pins')}</h3>`);
          let html = '<table class="dtab"><tbody>';
          q.pins.forEach((p, k) => {
            const v = p.d === 'i' ? (p.net.drv ? p.net.val & D.mask(p.w) : p.opt || 0) : p.net.val;
            const w = p.w || p.net.w || 1;
            html += `<tr><th>${esc(p.n || tp(p.d === 'i' ? 'd_pin_in' : 'd_pin_out') + (q.pins.filter(x => !x.n && x.d === p.d).length > 1 ? ' ' + (k + 1) : ''))}</th><td class="num">${p.d === 'i' && !p.net.drv && p.opt == null ? '<span class="bad">' + esc(tp('d_undriven')) + '</span>' : esc(val(v, w))}</td><td class="mut">${bitsText(w)}</td></tr>`;
          });
          pc.innerHTML += html + '</tbody></table>';
          pane.appendChild(pc);
        }
      }
    };

    function wireCard(pane, w) {
      const n = model() && model().netOf(app.net.wireNode.get(w.id));
      const card = el('div', 'card', `<h3>${t('wire_sel')}${n && n.name ? ' · ' + esc(n.name) : ''}</h3>`);
      const inp = textInput('nodename', n ? n.name : '');
      inp.addEventListener('change', () => app.setNodeName([w.x1, w.y1], inp.value));
      field(card, t('node_name'), inp);
      card.appendChild(el('div', 'hint', t('d_name_help')));
      if (n && n.drv && !running()) {
        const dl = el('dl', 'kv');
        dl.innerHTML = `<dt>${t('d_value')}</dt><dd>${esc(allForms(n.val, n.w))}</dd><dt>${t('d_width')}</dt><dd>${bitsText(n.w)}</dd>`;
        card.appendChild(dl);
      } else if (n && !n.drv) card.appendChild(el('div', 'hint', esc(tp('d_undriven'))));
      const row = el('div', 'btnrow');
      row.appendChild(H.button(t('del'), () => app.deleteSel(), 'warn'));
      card.appendChild(row);
      pane.appendChild(card);
      if (n && n.drv && running()) pane.appendChild(liveNote());
    }

    // the table of a ROM: one word per address, in hexadecimal or binary; the address read now is highlighted
    function romCard(pane, c) {
      const ab = D.romA(c), db = D.romD(c), data = D.romData(c);
      const card = el('div', 'card romcard', `<h3>${t('d_rom_table')}</h3>`);
      const seg = el('div', 'seg');
      for (const r of ['hex', 'bin']) {
        const b = el('button', romRadix === r ? 'on' : '', tp('d_radix_' + r));
        b.type = 'button';
        b.addEventListener('click', () => { romRadix = r; digi.props(); });
        seg.appendChild(b);
      }
      card.appendChild(seg);
      const base = romRadix === 'hex' ? 16 : 2;
      const show = (v, w) => { let s = v.toString(base).toUpperCase(); const n = romRadix === 'hex' ? Math.ceil(w / 4) : w; while (s.length < n) s = '0' + s; return s; };
      const tab = el('table', 'dtab romtab');
      tab.innerHTML = `<thead><tr><th>${t('d_rom_addr')}</th><th>${t('d_rom_data')}</th></tr></thead>`;
      const tb = el('tbody');
      data.forEach((v, a) => {
        const tr = el('tr');
        tr.dataset.romRow = a;
        tr.appendChild(el('th', null, show(a, ab)));
        const td = el('td'), i = textInput('rom' + a, show(v, db));
        i.addEventListener('change', () => {
          const s = i.value.trim().replace(/[\s_]/g, '').replace(/^0[xb]/i, '');
          const n = parseInt(s, base);
          if (!s || !(romRadix === 'hex' ? /^[0-9a-f]+$/i : /^[01]+$/).test(s) || n > D.mask(db)) { i.classList.add('bad'); return; }
          i.classList.remove('bad');
          app.checkpoint();
          const arr = D.romData(c); arr[a] = n; c.props.data = arr;
          i.value = show(n, db);
          app.digTouch(true);
        });
        // (Enter: the next word)
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const nx = tb.querySelector(`[data-rom-row="${a + 1}"] input`); if (nx) { nx.focus(); nx.select(); } } });
        td.appendChild(i); tr.appendChild(td); tb.appendChild(tr);
      });
      tab.appendChild(tb);
      card.appendChild(tab);
      card.appendChild(el('div', 'hint', t('d_rom_help')));
      pane.appendChild(card);
      romMark();
    }
    function romMark() {
      const c = app.selectedComps()[0];
      if (!c || c.type !== 'drom') return;
      const a = app.dig.cv[c.id] | 0;
      document.querySelectorAll('#pane-props [data-rom-row]').forEach((tr) => tr.classList.toggle('on', +tr.dataset.romRow === a));
    }

    /* ---------- the Results tab: truth table, signals ---------- */
    function signals() {
      const m = model(), out = [];
      if (!m) return out;
      const by = (a, b) => a.c.y - b.c.y || a.c.x - b.c.x;
      const of = (type) => m.comps.filter(q => q.type === type).sort(by);
      const src = (q, kind) => out.push({ key: q.c.id, name: q.c.name || tp('c_' + q.type), w: q.pins[0].w, v: kind === 'out' ? app.dig.cv[q.c.id] | 0 : q.pins[0].net.drv && q.pins[0].net.drv[0] === q ? q.pins[0].net.val : 0, kind });
      of('dclk').forEach(q => src(q, 'clk')); of('din').forEach(q => src(q, 'in')); of('dbtn').forEach(q => src(q, 'in'));
      const seen = new Set();
      for (const n of m.nets) if (n.name && n.drv && !seen.has(n.name)) { seen.add(n.name); out.push({ key: '#' + n.name, name: n.name, w: n.w, v: n.val, kind: 'net' }); }
      of('dout').forEach(q => src(q, 'out'));
      // (a named wire that only repeats an input or an output is not listed twice)
      const names = new Set(out.filter(s => s.kind !== 'net').map(s => s.name));
      return out.filter(s => s.kind !== 'net' || !names.has(s.name));
    }
    digi.results = function () {
      const pane = $('pane-results');
      pane.innerHTML = '';
      H.issuesInto(pane);
      if (!app.circuit.comps.length) { pane.appendChild(el('div', 'card', `<div class="hint">${t('d_quick_help')}</div>`)); return; }
      // truth table
      const tt = L.truthTable(app.circuit, app.net);
      const card = el('div', 'card', `<h3>${t('d_tt')}</h3>`);
      if (tt.rows) {
        const cell = (c, v) => `<td>${esc(val(v, D.bitsOf(c)))}</td>`;
        let html = '<table class="dtab tt"><thead><tr>' + tt.ins.map(c => `<th>${esc(c.name)}</th>`).join('') + tt.outs.map((c, k) => `<th class="${k ? '' : 'sep'}">${esc(c.name)}</th>`).join('') + '</tr></thead><tbody>';
        tt.rows.forEach((r, k) => {
          html += `<tr data-row="${k}" class="${k === tt.now ? 'on' : ''}">` + r.ins.map((v, i) => cell(tt.ins[i], v)).join('') + r.outs.map((v, i) => cell(tt.outs[i], v).replace('<td>', i ? '<td>' : '<td class="sep">')).join('') + '</tr>';
        });
        card.innerHTML += html + '</tbody></table>';
        card.appendChild(el('div', 'hint', t('d_tt_help')));
        // a click on a row puts the inputs in that combination
        card.querySelector('tbody').addEventListener('click', (e) => {
          const tr = e.target.closest('tr[data-row]');
          if (!tr) return;
          const r = tt.rows[+tr.dataset.row];
          tt.ins.forEach((c, i) => { c.props.val = r.ins[i]; });
          app.digTouch(false);
        });
      } else card.appendChild(el('div', 'hint', t(tt.seq ? 'd_tt_seq' : tt.big ? 'd_tt_big' : 'd_tt_empty')));
      pane.appendChild(card);
      // the signals: inputs, named wires, outputs
      const sg = signals();
      if (!sg.length) return;
      if (running()) { pane.appendChild(liveNote()); return; }
      const sc = el('div', 'card', `<h3>${t('d_signals')}</h3>`);
      sc.innerHTML += '<table class="dtab"><tbody>' + sg.map(s => `<tr><th>${esc(s.name)}</th><td class="num">${esc(val(s.v, s.w))}</td><td class="mut">${s.w > 1 ? esc(allForms(s.v, s.w).split(' · ').filter(x => x !== val(s.v, s.w)).join(' · ')) : ''}</td></tr>`).join('') + '</tbody></table>';
      pane.appendChild(sc);
    };

    /* ---------- chronogram: the signals against time ----------
     * What is recorded: the clocks, the inputs, the named wires and the outputs, at every change. */
    const win = el('div', 'monitor chrono');
    win.hidden = true;
    const head = el('div', 'mon-head'), title = el('span', 'mon-title');
    const close = el('button', 'btn', '✕');
    close.type = 'button';
    close.addEventListener('click', () => { app.digSet('chrono', null); requestAnimationFrame(() => ui.clampFloats()); });
    // dock the window on the right edge, in a column of its own (large screens), as the plot of a DC sweep
    const pinB = el('button', 'btn sw-pin', '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M14 4.5v15"/><path class="fill" d="M14 5.5h4.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H14z"/><path d="M5.5 10h2v4h2.5v-4h2"/></svg>');
    pinB.type = 'button';
    pinB.addEventListener('click', () => pin.set(!pin.on()));
    head.appendChild(title); head.appendChild(pinB); head.appendChild(close);
    const box = el('div', 'mon-cv chrono-cv'), cv = el('canvas');
    box.appendChild(cv);
    const grip = el('div', 'mon-grip');
    win.appendChild(head); win.appendChild(box); win.appendChild(grip);
    $('stage').appendChild(win);
    ui.dragByHead(win, head);
    ui.floats.push(win);
    ui.extraWins.push(win);
    const ROW = 26, AXIS = 20;
    let nrows = 3;
    win._pref = () => ({ w: 560, h: Math.min(320, nrows * ROW + AXIS + 6), minH: Math.min(110, nrows * ROW + AXIS + 6) });
    ui.resizable(win, box, grip, { minW: 260, minH: 80, onResize: () => drawChrono() });
    digi.win = win;
    // (docked: every signal shown, as far as the column is tall)
    const sizeDocked = () => {
      if (!win.classList.contains('pinned') || !win.parentNode) return;
      box.style.height = Math.max(80, Math.min(win.parentNode.clientHeight - head.offsetHeight - 14, nrows * ROW + AXIS + 6)) + 'px';
    };
    const pin = ui.pinnable(win, 'dcs.chPin', () => { pinB.classList.toggle('on', pin.on()); sizeDocked(); drawChrono(); });

    let trace = new Map();
    digi.clearTrace = function () { trace = new Map(); };
    digi.record = function (tt) {
      if (!app.digital() || !app.circuit.chrono) return;
      for (const s of signals()) {
        let r = trace.get(s.key);
        if (!r) { r = { pts: [[tt, s.v]] }; trace.set(s.key, r); continue; }
        const last = r.pts[r.pts.length - 1];
        if (last[1] !== s.v) { if (last[0] >= tt) last[1] = s.v; else r.pts.push([tt, s.v]); }
        if (r.pts.length > 4000) r.pts.splice(0, 1000);
      }
    };
    function drawChrono() {
      if (win.hidden) return;
      const sg = signals(), col = DCS.render.colors(), dpr = Math.min(3, window.devicePixelRatio || 1);
      const W = box.clientWidth, Hh = Math.max(box.clientHeight, sg.length * ROW + AXIS + 6);
      if (!W) return;
      cv.style.width = W + 'px'; cv.style.height = Hh + 'px';
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, Hh);
      const m = model(), clks = m ? L.clocks(m) : [];
      const T = clks.length ? 1 / Math.max.apply(null, clks.map(q => D.clockF(q.c))) : 1;
      // 12 periods of the fastest clock on a page (8 on a narrow window), the present on the right
      const span = T * (W < 420 ? 8 : 12), now = app.dig.t, t1 = Math.max(span, now), t0 = t1 - span;
      g.font = '600 11px ui-sans-serif, system-ui, sans-serif';
      const GUT = Math.min(90, Math.max(34, 10 + Math.max(0, ...sg.map(s => g.measureText(s.name).width))));
      const X = (tt) => GUT + (tt - t0) / span * (W - GUT - 6);
      // a line at every rising edge of the fastest clock, the instants under it
      g.strokeStyle = col.grid; g.fillStyle = col.muted; g.lineWidth = 1; g.textAlign = 'center'; g.textBaseline = 'top';
      const every = Math.max(1, Math.ceil(span / T / (W < 420 ? 4 : 6)));
      for (let k = Math.ceil((t0 - T / 2) / T); T / 2 + k * T <= t1 + 1e-9; k++) {
        const te = T / 2 + k * T;
        if (te < t0 - 1e-9 || !clks.length) continue;
        const x = Math.round(X(te)) + 0.5;
        g.beginPath(); g.moveTo(x, 2); g.lineTo(x, Hh - AXIS); g.stroke();
        if (k % every === 0) g.fillText(U.format(te, 's', { digits: 3, trim: true }), x, Hh - AXIS + 4);
      }
      g.textAlign = 'right'; g.fillText('t', W - 4, Hh - AXIS + 4);
      sg.forEach((s, k) => {
        const y0 = 4 + k * ROW, hi = y0 + 4, lo = y0 + ROW - 6, mid = (hi + lo) / 2;
        g.fillStyle = col.fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '600 11px ui-sans-serif, system-ui, sans-serif';
        g.fillText(s.name, 4, mid, GUT - 6);
        const r = trace.get(s.key);
        const pts = r ? r.pts : [[now, s.v]];
        // the pieces of constant value inside the page
        const segs = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i][0], b = i + 1 < pts.length ? pts[i + 1][0] : now;
          if (b < t0 || a > now) continue;
          segs.push([Math.max(t0, a), Math.max(Math.max(t0, a), Math.min(b, now)), pts[i][1]]);
        }
        if (!segs.length) return;
        g.lineWidth = 1.6; g.lineJoin = 'round';
        if (s.w === 1) {
          g.strokeStyle = s.kind === 'clk' ? col.muted : col.dhi;
          g.beginPath();
          segs.forEach((q, i) => { const y = q[2] ? hi : lo; if (i === 0) g.moveTo(X(q[0]), y); else g.lineTo(X(q[0]), y); g.lineTo(X(q[1]), y); });
          g.stroke();
        } else {
          g.strokeStyle = col.wire; g.fillStyle = col.fg; g.textAlign = 'center'; g.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
          segs.forEach((q, i) => {
            const xa = X(q[0]), xb = X(q[1]), c0 = i > 0 ? 3 : 0, c1 = i + 1 < segs.length ? 3 : 0;
            g.beginPath();
            g.moveTo(xa, mid); g.lineTo(xa + c0, hi); g.lineTo(xb - c1, hi); g.lineTo(xb, mid); g.lineTo(xb - c1, lo); g.lineTo(xa + c0, lo); g.closePath();
            if (!c0) { g.moveTo(xa, hi); g.lineTo(xa, lo); }
            g.stroke();
            const txt = val(q[2], s.w);
            if (g.measureText(txt).width < xb - xa - 6) g.fillText(txt, (xa + xb) / 2, mid + 0.5);
          });
        }
      });
    }
    if (window.ResizeObserver) new ResizeObserver(() => drawChrono()).observe(box);
    digi.draw = drawChrono;

    /* ---------- called by ui.js and app.js ---------- */
    // (the whole interface drawn again)
    digi.update = function () {
      const dig = app.digital(), show = dig && !!app.circuit.chrono;
      if (dig) {
        const n = Math.max(1, signals().length);
        if (show && (win.hidden || n !== nrows)) { nrows = n; win.hidden = false; delete win.dataset.placed; requestAnimationFrame(() => { ui.clampFloats(); drawChrono(); }); }
        title.innerHTML = t('d_chrono');
      }
      if (!show && !win.hidden) { win.hidden = true; requestAnimationFrame(() => ui.clampFloats()); }
      // docked: the panel gives it the place while it is shown, and comes back after it
      ui.sweepDock(show && pin.on(), 'ch');
      ui.placeSweep();
      pinB.classList.toggle('on', pin.on()); setTitle(pinB, tp('sw_pin'));
      if (show) { digi.record(app.dig.t); sizeDocked(); drawChrono(); }
    };
    // (a clock edge while the time runs: what shows values, not the fields)
    digi.live = function () { drawChrono(); romMark(); };
    // (the time moved on, nothing changed)
    digi.tick = function () { digi.syncBar(); drawChrono(); };

    // + in the strip of tabs: an analog circuit or a digital sheet
    digi.addMenu = function () {
      const menu = $('tabMenu');
      if (!menu.hidden) { menu.hidden = true; return; }
      menu.innerHTML = '';
      // (each line with the icon of its kind, the one of the palette)
      for (const [key, fn, kind] of [['tab_new_a', () => app.newTab(), 'analog'], ['tab_new_d', () => app.newDigitalTab(), 'digital'], ['tab_new_p', () => app.newPowerTab(), 'power']]) {
        const b = el('button', null, t(key)), ico = document.querySelector('#palKind [data-kind=' + kind + '] svg');
        if (ico) { const c = ico.cloneNode(true); c.setAttribute('aria-hidden', 'true'); b.dataset.newkind = kind; b.insertBefore(c, b.firstChild); }
        b.type = 'button';
        b.addEventListener('click', () => { menu.hidden = true; fn(); });
        menu.appendChild(b);
      }
      const r = $('tabAdd').getBoundingClientRect();
      menu.hidden = false;
      const side = getComputedStyle(document.querySelector('.app-header')).flexDirection === 'column';
      menu.style.top = (side ? r.top : r.bottom + 6) + 'px';
      menu.style.left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, side ? r.left - menu.offsetWidth - 6 : r.left)) + 'px';
    };
    return digi;
  }
  digiUI.PALETTE = PALETTE;
  DCS.digiUI = digiUI;
})(window);
