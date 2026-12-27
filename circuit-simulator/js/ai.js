/* The AI button. The simulator has no assistant of its own: it hands the person's one (Claude, ChatGPT, Gemini…,
 * wherever they use it) what it needs to write a circuit, and opens what that assistant gives back.
 *
 *  - step 1, copied: the guide for assistants (llms.txt, written from the code by tools/llms.js), then either the
 *    request for a new circuit, or the circuit of the tab that is open, written by nodes (reader.js), with what
 *    the app says of it — in English, as the guide is;
 *  - step 2: the answer, read from the clipboard (or pasted by hand, or a file) by reader.js: a ```json block in
 *    the middle of a sentence, a link of the app. It opens in a new tab; what could not be read, and what is wrong
 *    in the circuit, is listed in words, and the list can be copied back to the assistant.
 * No text field where one would write to an assistant: nothing here must look like a chat. */
(function (root) {
  'use strict';
  const DCS = root.DCS, app = DCS.app, R = DCS.reader, I = DCS.i18n, U = DCS.units;
  const $ = (id) => document.getElementById(id);
  const t = (k, v) => app.tp(k, v);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };

  /* The sign of the AI: the two sparkles of unditas and of Bloquitos, with their colours. Each drawing has a
   * gradient of its own: one that points at another's shows nothing once that other one is hidden. */
  let icons = 0;
  const aiIcon = (px) => {
    const f = (n) => Math.round(n * 100) / 100, at = (x, y) => f(x) + ' ' + f(y);
    const sp = (cx, cy, r) => { const d = 0.3 * r, c = (sx, sy, x, y) => `C${at(cx + sx * d, cy + sy * d)} ${at(cx + sx * d, cy + sy * d)} ${at(x, y)}`; return `M${at(cx, cy - r)}` + c(1, -1, cx + r, cy) + c(1, 1, cx, cy + r) + c(-1, 1, cx - r, cy) + c(-1, -1, cx, cy - r) + 'Z'; };
    const id = 'aiGrad' + (icons++);
    return `<svg class="aiico" viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d7bff"/><stop offset=".5" stop-color="#8a5cff"/><stop offset="1" stop-color="#e2589f"/></linearGradient></defs><path fill="url(#${id})" d="${sp(10, 13.5, 9)}"/><path fill="url(#${id})" d="${sp(19.2, 4.9, 4.3)}"/></svg>`;
  };

  /* ---------- what is handed to the assistant ---------- */
  /** The guide for assistants (llms.txt, beside the page): read once, when it is first wanted. */
  let guideP = null;
  app.guide = () => guideP || (guideP = fetch('llms.txt').then((r) => (r.ok ? r.text() : '')).catch(() => ''));
  app.guideURL = () => new URL('llms.txt', location.href.split(/[?#]/)[0]).href;
  /** In English, whatever the language of the page (the guide is in English, and so is what goes with it). */
  const inEnglish = (f) => {
    const lang = I.getLang(), comma = U.isComma();
    I.setLang('en'); U.setDecimalComma(false);
    try { return f(); } finally { I.setLang(lang); U.setDecimalComma(comma); }
  };
  /** What the app says of the circuit that is open: its errors and warnings, one line each. */
  app.aiSays = () => inEnglish(() => app.issues().map((i) => (i.level === 'error' ? 'error' : i.level === 'warn' ? 'warning' : 'note') + ': ' + plain(i.text)));
  /** What it computes of an analog circuit: the voltage of each node (under the name it has in what is handed
   *  over) and the voltage and current of each two-terminal part. */
  app.aiValues = (obj) => inEnglish(() => {
    const res = app.result, net = app.net, out = [];
    if (!res || !res.ok || res.digital || app.power() || !net || !Array.isArray(res.v)) return out;
    const comps = app.circuit.comps.filter((c) => c.type !== 'ground'), seen = new Set();
    comps.slice(0, 80).forEach((c, k) => {
      const p = obj.parts[k], nodes = net.compNodes.get(c.id);
      if (!p || !nodes) return;
      R.pinNames(c).forEach((name, j) => { const w = p.pins[name]; if (w && w !== 'GND' && !seen.has(w) && isFinite(res.v[nodes[j]])) { seen.add(w); out.push('V(' + w + ') = ' + U.format(res.v[nodes[j]], 'V')); } });
    });
    comps.slice(0, 80).forEach((c, k) => {
      const r = res.el[c.id], p = obj.parts[k];
      if (p && r && nodesTwo(c) && isFinite(r.v) && isFinite(r.i)) out.push(p.name + ': v = ' + U.format(r.v, 'V') + ', i = ' + U.format(r.i, 'A'));
    });
    return out;
  });
  const nodesTwo = (c) => DCS.comp.terminals(c).length === 2;
  /** A circuit as JSON a person can read too: one part on each line. */
  const pretty = (o) => {
    const lines = [];
    for (const k of Object.keys(o)) lines.push(JSON.stringify(k) + ': ' + (Array.isArray(o[k]) && o[k].length && typeof o[k][0] === 'object' ? '[\n' + o[k].map((x) => '    ' + JSON.stringify(x)).join(',\n') + '\n  ]' : JSON.stringify(o[k])));
    return '{\n  ' + lines.join(',\n  ') + '\n}';
  };
  /** What is handed to an assistant: how circuits are written (the guide, or where it is), then either the
   *  request for a new circuit (kind « new ») or the circuit that is open with what the app says of it (« mine »).
   *  It ends with a line in the person's language, where their own words go. */
  app.aiTextOf = (kind, guide) => {
    const g = (guide || '').trim() || R.HEAD + '\n\nThe circuit simulator draws and simulates electric circuits. Read the guide first: ' + app.guideURL();
    if (kind === 'new') return g + '\n\n---\n\n## What I ask\n\nA new circuit for the circuit simulator, delivered as the guide says.\n\n' + t('ai_req_new') + ' ';
    const tab = app.tabs && app.tabs[app.tabIdx];
    const s = R.simple(app.circuit, tab ? tab.name : '', I.getLang());
    // (a drawing the form by nodes cannot say whole — a clamp sits on a wire — goes as the file of the app)
    const body = s.lossy ? JSON.stringify({ app: 'circuit-simulator', version: 1, circuit: app.circuit }) : pretty(s.object);
    const says = app.aiSays(), vals = s.lossy ? [] : app.aiValues(s.object);
    return g + '\n\n---\n\n## The circuit I am working on\n\n'
      + (s.lossy ? 'It has current clamps, which only the drawing places: here is the file of the app (the format « by position » of the guide).\n\n' : 'Written by nodes, each part with the place it has on my drawing (`at`, `rot`). Keep the places of the parts you do not move; a part you add needs none.\n\n')
      + '```json\n' + body + '\n```\n\n## What the simulator reports about it\n\n'
      + (says.length ? says.map((l) => '- ' + l).join('\n') : 'No error and no warning.')
      + (vals.length ? '\n\nValues it computes' + (app.sim && app.sim.active ? ' (at the instant shown; the circuit is simulated in time)' : '') + ', v = voltage of the first terminal minus that of the second, i = current that enters by the first terminal:\n\n' + vals.map((l) => '- ' + l).join('\n') : '')
      + '\n\n## What I ask\n\n' + t('ai_req_mine') + ' ';
  };
  app.aiText = async (kind) => app.aiTextOf(kind || 'mine', await app.guide());

  /* ---------- what comes back ---------- */
  // what is always said (something was left out or replaced); the rest (what is wrong in the circuit itself) is
  // said of a circuit written by nodes, which the app never writes: one made by an assistant, or by hand
  const CIRCUIT = new Set(['loose', 'alone', 'noground', 'd_open', 'd_width', 'd_multi', 'd_range', 'd_osc']);
  let findsText = '';
  /** A text that may hold a circuit (the answer of an assistant, a file, a link): opened in a new tab, with the
   *  list of what was found in it. false: no circuit in it. */
  app.openText = async function (text, name) {
    const ex = R.extract(text), r = ex.objs.length ? R.read(ex.objs[0]) : null;
    if (r && r.ok) {
      if (!r.circuit.comps.length) { findsWindow(r.finds, true); return true; }
      app.openInTab(r.circuit, (r.title || name || t('tab_ai')).slice(0, 40));
      let finds = r.finds;
      if (r.form === 'native' && !finds.some((f) => !CIRCUIT.has(f.code))) finds = [];
      else if (!app.digital()) {
        // what the app itself says of it, once it is open (its warnings other than the ones already in the list)
        const skip = new Set([plain(app.t('iss_noground')), plain(app.t('iss_openterm'))]);
        const en = inEnglish(() => app.issues());
        app.issues().forEach((i, k) => { const s = plain(i.text); if (i.level !== 'info' && !skip.has(s) && !finds.some((f) => f.text === s)) finds.push({ code: 'app', text: s, en: en[k] ? plain(en[k].text) : s }); });
      }
      if (finds.length) findsWindow(finds, false); else app.toast(app.t('loaded'));
      return true;
    }
    if (ex.link) return app.openShared(ex.link);
    return false;
  };
  const ui = () => app.ui;
  /** A window of the AI: the modal of the app with its own look (css: .ai-modal), a sheet at the bottom of a phone. */
  function open(title, html, sheet) {
    const back = $('modal'), box = back.querySelector('.modal');
    ui().openModal(title, html, () => { box.classList.remove('ai-modal', 'rd-modal'); back.classList.remove('ai-back', 'ai-sheet'); });
    box.classList.add('ai-modal'); back.classList.add('ai-back'); back.classList.toggle('ai-sheet', !!sheet);
  }
  function findsWindow(finds, none) {
    const lines = finds.map((f) => R.text(f));
    // (what is copied for the assistant is in English, as the guide it was given)
    findsText = 'The circuit simulator read the circuit and reports this:\n' + finds.map((f) => '- ' + (f.code === 'app' ? f.en || f.text : R.text(f, 'en'))).join('\n') + '\n\nPut it right and give the whole circuit again.';
    open(esc(none ? t('rd_title_none') : finds.length > 1 ? t('rd_title_n', { n: finds.length }) : t('rd_title_1')),
      `<p class="ai-muted">${esc(t('rd_note'))}</p><ul class="rd-list">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      <div class="ai-end"><button type="button" class="btn" data-ai="copyfinds">${esc(t('rd_copy'))}</button><button type="button" class="btn primary" data-ai="close">${esc(t('rd_ok'))}</button></div>`);
    $('modal').querySelector('.modal').classList.add('rd-modal');
  }
  /** Copies a text; then(true) once it is in the clipboard, then(false) when the browser refused (and it says so). */
  function copyText(text, then, quiet) {
    const end = (ok) => { if (!ok || !quiet) app.toast(t(ok ? 'ai_copied_toast' : 'ai_copy_no')); if (then) then(ok); };
    const old = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* refused */ } ta.remove(); end(ok); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => end(true), old); else old(); } catch (e) { old(); }
  }

  /* ---------- the window ---------- */
  const SITES = [['Claude', 'https://claude.ai/new'], ['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/app']];
  let copied = null, guide = null;      // what this visit last copied (« new », « mine »); the guide, once read
  const inWindow = () => !!document.querySelector('#modal.open .ai-stp');
  function aiWindow() {
    const c = copied, ready = guide !== null;
    const step = (cls, n, h, body) => `<div class="ai-stp ${cls}"><span class="ai-n">${n}</span><div class="ai-bd"><h4>${esc(h)}</h4>${body}</div></div>`;
    const cp = (k) => `<button type="button" class="btn${c === k ? ' did' : !c && k === 'new' ? ' primary' : ''}" data-ai="copy:${k}"${ready ? '' : ' disabled'}>${c === k ? '✓ ' : ''}${esc(t('ai_for_' + k))}</button>`;
    open(aiIcon(26) + `<span>${esc(t('ai_title'))}</span>`, `<p class="ai-sub">${esc(t('ai_sub'))}</p>
      ${step(c ? 'done' : 'now', c ? '✓' : 1, t('ai_s1'), (c ? `<p class="ai-ok" id="aiOk">${esc(t('ai_copied'))}</p>` : `<p>${esc(t('ai_s1_note'))}</p>`) + `<div class="ai-row">${cp('new')}${cp('mine')}</div>`
        + (c ? `<p class="ai-short">${esc(t('ai_closed'))} ${SITES.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join('')}</p>` : ''))}
      ${step(c ? 'now' : '', 2, t('ai_s2'), `<p>${esc(t('ai_s2_note'))}</p><div class="ai-row"><button type="button" class="btn${c ? ' primary' : ''}" data-ai="paste">${esc(t('ai_paste'))}</button><button type="button" class="btn" data-ai="file">${esc(t('ai_file'))}</button></div>`)}`, true);
    if (!ready) app.guide().then((g) => { guide = g || ''; if (inWindow()) aiWindow(); });
  }
  /** What an assistant answered, read from the clipboard and opened. Where the browser does not let the clipboard be
   *  read, or it holds nothing that can be opened, the window where a text is pasted by hand takes over. */
  function aiPaste() {
    const hand = (v, why) => { pasteWindow(v); if (why) app.toast(t(why), 4000); };
    const got = (v) => {
      if (!v || !v.trim()) return hand('', 'ai_noclip');
      if (R.extract(v).guide) return app.toast(t('ai_still'), 5000);            // (the instructions themselves: nothing was copied since)
      const was = inWindow();
      app.openText(v).then((ok) => { if (!ok) return hand(v, 'ai_notckt'); copied = null; if (was && inWindow()) app.closeModal(); });
    };
    try { if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(got, () => hand('', 'ai_noclip')); else hand('', 'ai_noclip'); } catch (e) { hand('', 'ai_noclip'); }
  }
  function pasteWindow(text) {
    open(esc(t('ai_paste_title')), `<p class="ai-muted">${esc(t('ai_paste_note'))}</p><textarea class="ai-box" id="aiPasteBox" rows="7" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(t('ai_paste_ph'))}"></textarea>
      <div class="ai-end"><button type="button" class="btn" data-ai="back">${esc(t('ai_back'))}</button><button type="button" class="btn primary" data-ai="pasteopen">${esc(t('ai_paste_open'))}</button></div>`);
    const b = $('aiPasteBox');
    if (b) { if (text) b.value = text; if (!matchMedia('(pointer:coarse)').matches) b.focus(); }
  }
  $('modalBody').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ai]');
    if (!b) return;
    const act = b.dataset.ai;
    if (act.startsWith('copy:')) { const k = act.slice(5); app._aiText = app.aiTextOf(k, guide); copyText(app._aiText, (ok) => { if (ok) { copied = k; if (inWindow()) aiWindow(); } }, true); }
    else if (act === 'paste') aiPaste();
    else if (act === 'file') { app.closeModal(); $('fileInput').click(); }
    else if (act === 'back') aiWindow();
    else if (act === 'close') app.closeModal();
    else if (act === 'copyfinds') copyText(findsText);
    else if (act === 'pasteopen') {
      const v = $('aiPasteBox').value;
      if (!v.trim()) return;
      if (R.extract(v).guide) return app.toast(t('ai_still'), 5000);
      app.openText(v).then((ok) => { if (!ok) return app.toast(t('ai_notckt'), 4000); copied = null; if ($('aiPasteBox')) app.closeModal(); });
    }
  });
  const btn = $('aiBtn');
  if (btn) btn.addEventListener('click', () => { if (app.ui && app.ui.closeHdrMenu) app.ui.closeHdrMenu(); aiWindow(); });
  // (the guide is asked for once the page is at rest: the offline copy of the app keeps it — sw.js keeps what is read)
  if (!root.DCS_DEMO) setTimeout(() => { app.guide().then((g) => { if (guide === null) guide = g || ''; }); }, 4000);
  DCS.ai = { open: aiWindow, paste: pasteWindow, icon: aiIcon, finds: findsWindow };
})(window);
